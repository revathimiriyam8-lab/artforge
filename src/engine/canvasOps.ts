// PR #026: `createOffscreenCanvas`, `cloneCanvas`
import {
  BackgroundConfig,
  FloatingTransform,
  GradientConfig,
  LayerNode,
  SelectionState,
  ShapeToolSettings,
  VectorPrimitive,
} from '../types/studio';
import { clamp, createCanvasGradient, hexToRgb } from '../utils/color';

export function createOffscreenCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

export function cloneCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const copy = createOffscreenCanvas(source.width, source.height);
  const ctx = copy.getContext('2d');
  if (ctx) {
    ctx.drawImage(source, 0, 0);
  }
  return copy;
}

export function getEffectiveLayerProps(
  layer: LayerNode,
  layerMap: Map<string, LayerNode>
): { visible: boolean; opacity: number; locked: boolean } {
  let visible = layer.visible;
  let opacity = layer.opacity;
  let locked = layer.locked;
  let parentId = layer.parentId;
  let guard = 0;

  while (parentId && guard < 16) {
    const parent = layerMap.get(parentId);
    if (!parent) break;
    if (!parent.visible) visible = false;
    if (parent.locked) locked = true;
    opacity *= parent.opacity;
    parentId = parent.parentId;
    guard++;
  }

  return { visible, opacity: clamp(opacity, 0, 1), locked };
}

export function drawDocumentBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  background: BackgroundConfig,
  drawCheckerForTransparent: boolean
) {
  if (background.type === 'transparent') {
    if (!drawCheckerForTransparent) return;
    const size = 16;
    ctx.fillStyle = '#2A282C';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#3A373E';
    for (let y = 0; y < height; y += size) {
      for (let x = 0; x < width; x += size) {
        if (((x / size) + (y / size)) % 2 === 0) {
          ctx.fillRect(x, y, size, size);
        }
      }
    }
    return;
  }

  ctx.fillStyle = background.color;
  ctx.fillRect(0, 0, width, height);

  if (background.type === 'paper') {
    // Subtle warm paper tooth overlay
    ctx.save();
    ctx.fillStyle = 'rgba(130, 114, 96, 0.035)';
    for (let y = 0; y < height; y += 6) {
      ctx.fillRect(0, y, width, 1);
    }
    ctx.restore();
  }
}

export interface StrokeOverlay {
  layerId: string;
  canvas: HTMLCanvasElement;
  opacity: number;
}

export function compositeDocument(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  background: BackgroundConfig,
  layers: LayerNode[],
  layerCanvases: Map<string, HTMLCanvasElement>,
  options?: {
    drawCheckerForTransparent?: boolean;
    transparentExport?: boolean;
    strokeOverlay?: StrokeOverlay | null;
    shapePreviewCanvas?: HTMLCanvasElement | null;
    shapePreviewLayerId?: string | null;
    floatingTransform?: FloatingTransform | null;
  }
) {
  ctx.clearRect(0, 0, width, height);

  if (!options?.transparentExport) {
    drawDocumentBackground(
      ctx,
      width,
      height,
      background,
      options?.drawCheckerForTransparent ?? true
    );
  }

  const layerMap = new Map<string, LayerNode>();
  for (const l of layers) layerMap.set(l.id, l);

  // Layers array is stored top-to-bottom (index 0 = topmost layer) for UI convenience;
  // draw bottom-to-top when compositing.
  for (let i = layers.length - 1; i >= 0; i--) {
    const node = layers[i];
    if (node.type !== 'layer') continue;

    const eff = getEffectiveLayerProps(node, layerMap);
    if (!eff.visible || eff.opacity <= 0) continue;

    const layerCanvas = layerCanvases.get(node.id);
    if (!layerCanvas) continue;

    ctx.save();
    ctx.globalAlpha = eff.opacity;
    ctx.globalCompositeOperation = node.blendMode;
    ctx.drawImage(layerCanvas, 0, 0);

    // Composite live stroke buffer over the active layer with proper stroke opacity
    if (options?.strokeOverlay && options.strokeOverlay.layerId === node.id) {
      ctx.save();
      ctx.globalAlpha = eff.opacity * options.strokeOverlay.opacity;
      ctx.globalCompositeOperation = node.blendMode;
      ctx.drawImage(options.strokeOverlay.canvas, 0, 0);
      ctx.restore();
    }

    // Composite live shape preview
    if (options?.shapePreviewCanvas && options.shapePreviewLayerId === node.id) {
      ctx.drawImage(options.shapePreviewCanvas, 0, 0);
    }

    // Composite floating transform preview if attached to this layer
    if (options?.floatingTransform && options.floatingTransform.sourceLayerId === node.id) {
      const ft = options.floatingTransform;
      ctx.save();
      ctx.translate(ft.x + ft.width / 2, ft.y + ft.height / 2);
      ctx.rotate(ft.rotation);
      ctx.drawImage(ft.canvas, -ft.width / 2, -ft.height / 2, ft.width, ft.height);
      ctx.restore();
    }

    ctx.restore();
  }
}

export function applySelectionClip(
  ctx: CanvasRenderingContext2D,
  selection: SelectionState | null
) {
  if (!selection) return;
  ctx.beginPath();
  if (selection.type === 'rect' && selection.rect) {
    const { x, y, w, h } = selection.rect;
    ctx.rect(x, y, w, h);
  } else if (selection.type === 'lasso' && selection.points && selection.points.length >= 3) {
    ctx.moveTo(selection.points[0].x, selection.points[0].y);
    for (let i = 1; i < selection.points.length; i++) {
      ctx.lineTo(selection.points[i].x, selection.points[i].y);
    }
    ctx.closePath();
  } else {
    return;
  }
  ctx.clip();
}

export function getSelectionBounds(
  selection: SelectionState | null,
  docWidth: number,
  docHeight: number
): { x: number; y: number; w: number; h: number } | null {
  if (!selection) return null;
  if (selection.type === 'rect' && selection.rect) {
    const x = clamp(Math.floor(selection.rect.x), 0, docWidth);
    const y = clamp(Math.floor(selection.rect.y), 0, docHeight);
    const x2 = clamp(Math.ceil(selection.rect.x + selection.rect.w), 0, docWidth);
    const y2 = clamp(Math.ceil(selection.rect.y + selection.rect.h), 0, docHeight);
    if (x2 - x <= 0 || y2 - y <= 0) return null;
    return { x, y, w: x2 - x, h: y2 - y };
  }
  if (selection.type === 'lasso' && selection.points && selection.points.length >= 3) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const pt of selection.points) {
      if (pt.x < minX) minX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y > maxY) maxY = pt.y;
    }
    const x = clamp(Math.floor(minX), 0, docWidth);
    const y = clamp(Math.floor(minY), 0, docHeight);
    const x2 = clamp(Math.ceil(maxX), 0, docWidth);
    const y2 = clamp(Math.ceil(maxY), 0, docHeight);
    if (x2 - x <= 0 || y2 - y <= 0) return null;
    return { x, y, w: x2 - x, h: y2 - y };
  }
  return null;
}

export function drawShapeOnContext(
  ctx: CanvasRenderingContext2D,
  tool: 'line' | 'rect' | 'ellipse',
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  gradient: GradientConfig,
  settings: ShapeToolSettings,
  selection: SelectionState | null
): {
  bounds: { x: number; y: number; w: number; h: number };
  primitive: VectorPrimitive;
} {
  ctx.save();
  if (selection) {
    applySelectionClip(ctx, selection);
  }
  ctx.globalAlpha = clamp(settings.opacity, 0.05, 1);
  ctx.lineWidth = Math.max(1, settings.strokeWidth);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;

  const pad = Math.ceil(settings.strokeWidth) + 6;
  const minX = Math.min(x1, x2);
  const minY = Math.min(y1, y2);
  const w = Math.abs(x2 - x1);
  const h = Math.abs(y2 - y1);

  const id = `vec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  if (tool === 'line') {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();
    return {
      bounds: { x: minX - pad, y: minY - pad, w: w + pad * 2, h: h + pad * 2 },
      primitive: {
        id,
        kind: 'line',
        x1,
        y1,
        x2,
        y2,
        strokeColor: color,
        strokeWidth: settings.strokeWidth,
        opacity: settings.opacity,
      },
    };
  }

  const fillStyle = settings.useGradientFill
    ? createCanvasGradient(ctx, gradient, minX, minY, Math.max(1, w), Math.max(1, h))
    : color;
  ctx.fillStyle = fillStyle;

  const shouldFill = settings.mode === 'fill' || settings.mode === 'both';
  const shouldStroke = settings.mode === 'stroke' || settings.mode === 'both';

  if (tool === 'rect') {
    const r = Math.min(settings.cornerRadius, w / 2, h / 2);
    ctx.beginPath();
    if (r > 0) {
      ctx.roundRect(minX, minY, w, h, r);
    } else {
      ctx.rect(minX, minY, w, h);
    }
    if (shouldFill) ctx.fill();
    if (shouldStroke) ctx.stroke();
    ctx.restore();

    return {
      bounds: { x: minX - pad, y: minY - pad, w: w + pad * 2, h: h + pad * 2 },
      primitive: {
        id,
        kind: 'rect',
        x: minX,
        y: minY,
        w,
        h,
        fillColor: shouldFill ? (settings.useGradientFill ? gradient.stops[0]?.color || color : color) : null,
        strokeColor: shouldStroke ? color : null,
        strokeWidth: settings.strokeWidth,
        opacity: settings.opacity,
        cornerRadius: r,
      },
    };
  }

  // Ellipse
  const cx = minX + w / 2;
  const cy = minY + h / 2;
  const rx = Math.max(0.5, w / 2);
  const ry = Math.max(0.5, h / 2);
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  if (shouldFill) ctx.fill();
  if (shouldStroke) ctx.stroke();
  ctx.restore();

  return {
    bounds: { x: minX - pad, y: minY - pad, w: w + pad * 2, h: h + pad * 2 },
    primitive: {
      id,
      kind: 'ellipse',
      cx,
      cy,
      rx,
      ry,
      fillColor: shouldFill ? (settings.useGradientFill ? gradient.stops[0]?.color || color : color) : null,
      strokeColor: shouldStroke ? color : null,
      strokeWidth: settings.strokeWidth,
      opacity: settings.opacity,
    },
  };
}

// Fast scanline flood fill returning tight changed bounding box
export function floodFillLayer(
  layerCanvas: HTMLCanvasElement,
  startX: number,
  startY: number,
  color: string,
  tolerance: number,
  opacity: number,
  useGradient: boolean,
  gradient: GradientConfig,
  selection: SelectionState | null
): { x: number; y: number; w: number; h: number } | null {
  const width = layerCanvas.width;
  const height = layerCanvas.height;
  const sx = Math.floor(startX);
  const sy = Math.floor(startY);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) return null;

  const ctx = layerCanvas.getContext('2d')!;
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  // Optional selection mask
  let selMask: Uint8ClampedArray | null = null;
  if (selection) {
    const maskCanvas = createOffscreenCanvas(width, height);
    const mctx = maskCanvas.getContext('2d')!;
    mctx.fillStyle = '#FFFFFF';
    applySelectionClip(mctx, selection);
    mctx.fillRect(0, 0, width, height);
    selMask = mctx.getImageData(0, 0, width, height).data;
    if (selMask[(sy * width + sx) * 4 + 3] === 0) return null;
  }

  const startIdx = (sy * width + sx) * 4;
  const tr = data[startIdx];
  const tg = data[startIdx + 1];
  const tb = data[startIdx + 2];
  const ta = data[startIdx + 3];

  const fillRgb = hexToRgb(color);
  const fillA = Math.round(clamp(opacity, 0.05, 1) * 255);

  // Early exit if target matches solid fill identically
  if (
    !useGradient &&
    fillA === 255 &&
    Math.abs(tr - fillRgb.r) <= 1 &&
    Math.abs(tg - fillRgb.g) <= 1 &&
    Math.abs(tb - fillRgb.b) <= 1 &&
    ta === 255
  ) {
    return null;
  }

  const tolSq = Math.pow((tolerance / 100) * 255, 2) * 3.5;

  const matchesTarget = (idx: number): boolean => {
    if (selMask && selMask[idx + 3] === 0) return false;
    const dr = data[idx] - tr;
    const dg = data[idx + 1] - tg;
    const db = data[idx + 2] - tb;
    const da = data[idx + 3] - ta;
    return dr * dr + dg * dg + db * db + da * da <= tolSq;
  };

  const visited = new Uint8Array(width * height);
  const maskBits = new Uint8Array(width * height);
  const stack: number[] = [sx, sy];

  let minX = sx;
  let maxX = sx;
  let minY = sy;
  let maxY = sy;

  while (stack.length > 0) {
    const y = stack.pop()!;
    let x = stack.pop()!;

    // Scan left
    while (x >= 0 && !visited[y * width + x] && matchesTarget((y * width + x) * 4)) {
      x--;
    }
    x++;

    let spanAbove = false;
    let spanBelow = false;

    while (x < width && !visited[y * width + x] && matchesTarget((y * width + x) * 4)) {
      const pos = y * width + x;
      visited[pos] = 1;
      maskBits[pos] = 1;

      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      if (y > 0) {
        const upPos = (y - 1) * width + x;
        const upMatch = !visited[upPos] && matchesTarget(upPos * 4);
        if (!spanAbove && upMatch) {
          stack.push(x, y - 1);
          spanAbove = true;
        } else if (spanAbove && !upMatch) {
          spanAbove = false;
        }
      }

      if (y < height - 1) {
        const downPos = (y + 1) * width + x;
        const downMatch = !visited[downPos] && matchesTarget(downPos * 4);
        if (!spanBelow && downMatch) {
          stack.push(x, y + 1);
          spanBelow = true;
        } else if (spanBelow && !downMatch) {
          spanBelow = false;
        }
      }

      x++;
    }
  }

  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  if (bw <= 0 || bh <= 0) return null;

  // Build fill source (gradient or solid) strictly within dirty bbox
  const patchCanvas = createOffscreenCanvas(bw, bh);
  const pctx = patchCanvas.getContext('2d')!;
  if (useGradient) {
    pctx.fillStyle = createCanvasGradient(pctx, gradient, 0, 0, bw, bh);
  } else {
    pctx.fillStyle = color;
  }
  pctx.globalAlpha = clamp(opacity, 0.05, 1);
  pctx.fillRect(0, 0, bw, bh);
  const fillData = pctx.getImageData(0, 0, bw, bh).data;

  // Mask filled pixels onto patch using flood mask
  const resultImg = ctx.getImageData(minX, minY, bw, bh);
  const rData = resultImg.data;

  for (let py = 0; py < bh; py++) {
    const docY = minY + py;
    for (let px = 0; px < bw; px++) {
      const docX = minX + px;
      if (maskBits[docY * width + docX] === 1) {
        const idx = (py * bw + px) * 4;
        const srcA = fillData[idx + 3] / 255;
        if (srcA >= 0.999) {
          rData[idx] = fillData[idx];
          rData[idx + 1] = fillData[idx + 1];
          rData[idx + 2] = fillData[idx + 2];
          rData[idx + 3] = fillData[idx + 3];
        } else {
          // Alpha composite over existing pixel
          const dstA = rData[idx + 3] / 255;
          const outA = srcA + dstA * (1 - srcA);
          if (outA > 0) {
            rData[idx] = Math.round((fillData[idx] * srcA + rData[idx] * dstA * (1 - srcA)) / outA);
            rData[idx + 1] = Math.round((fillData[idx + 1] * srcA + rData[idx + 1] * dstA * (1 - srcA)) / outA);
            rData[idx + 2] = Math.round((fillData[idx + 2] * srcA + rData[idx + 2] * dstA * (1 - srcA)) / outA);
            rData[idx + 3] = Math.round(outA * 255);
          }
        }
      }
    }
  }

  ctx.putImageData(resultImg, minX, minY);
  return { x: minX, y: minY, w: bw, h: bh };
}

export function generateDocumentThumbnail(
  width: number,
  height: number,
  background: BackgroundConfig,
  layers: LayerNode[],
  layerCanvases: Map<string, HTMLCanvasElement>
): string {
  const full = createOffscreenCanvas(width, height);
  const fctx = full.getContext('2d')!;
  compositeDocument(fctx, width, height, background, layers, layerCanvases, {
    drawCheckerForTransparent: true,
    transparentExport: false,
  });

  const maxDim = 360;
  const scale = Math.min(maxDim / width, maxDim / height, 1);
  const tw = Math.max(1, Math.round(width * scale));
  const th = Math.max(1, Math.round(height * scale));
  const thumb = createOffscreenCanvas(tw, th);
  const tctx = thumb.getContext('2d')!;
  tctx.imageSmoothingEnabled = true;
  tctx.imageSmoothingQuality = 'high';
  tctx.drawImage(full, 0, 0, tw, th);
  return thumb.toDataURL('image/jpeg', 0.82);
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function pointsToSmoothSvgPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    return `M ${points[0].x} ${points[0].y} L ${points[0].x + 0.1} ${points[0].y}`;
  }
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const midX = ((points[i].x + points[i + 1].x) / 2).toFixed(1);
    const midY = ((points[i].y + points[i + 1].y) / 2).toFixed(1);
    d += ` Q ${points[i].x} ${points[i].y} ${midX} ${midY}`;
  }
  const last = points[points.length - 1];
  d += ` L ${last.x} ${last.y}`;
  return d;
}

export function exportDocumentToSvg(
  width: number,
  height: number,
  background: BackgroundConfig,
  layers: LayerNode[],
  layerCanvases: Map<string, HTMLCanvasElement>,
  vectors: Record<string, VectorPrimitive[]>,
  transparentBackground: boolean
): string {
  const layerMap = new Map<string, LayerNode>();
  for (const l of layers) layerMap.set(l.id, l);

  const lines: string[] = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
  ];

  if (!transparentBackground && background.type !== 'transparent') {
    lines.push(`  <rect width="${width}" height="${height}" fill="${escapeXml(background.color)}" />`);
  }

  for (let i = layers.length - 1; i >= 0; i--) {
    const node = layers[i];
    if (node.type !== 'layer') continue;
    const eff = getEffectiveLayerProps(node, layerMap);
    if (!eff.visible || eff.opacity <= 0) continue;

    const layerVectors = vectors[node.id] || [];
    const layerCanvas = layerCanvases.get(node.id);
    const groupAttrs = `id="${escapeXml(node.name)}" opacity="${eff.opacity.toFixed(3)}"`;

    // If layer has clean vector primitives and no destructive raster edits (eraser/flood fill/transform), export crisp vectors!
    if (layerVectors.length > 0 && !node.hasRasterEdits) {
      lines.push(`  <g ${groupAttrs}>`);
      for (const prim of layerVectors) {
        if (prim.kind === 'stroke') {
          const d = pointsToSmoothSvgPath(prim.points);
          lines.push(
            `    <path d="${d}" fill="none" stroke="${escapeXml(prim.color)}" stroke-width="${prim.width.toFixed(1)}" stroke-linecap="${prim.lineCap}" stroke-linejoin="round" stroke-opacity="${prim.opacity.toFixed(3)}" />`
          );
        } else if (prim.kind === 'line') {
          lines.push(
            `    <line x1="${prim.x1.toFixed(1)}" y1="${prim.y1.toFixed(1)}" x2="${prim.x2.toFixed(1)}" y2="${prim.y2.toFixed(1)}" stroke="${escapeXml(prim.strokeColor)}" stroke-width="${prim.strokeWidth.toFixed(1)}" stroke-linecap="round" stroke-opacity="${prim.opacity.toFixed(3)}" />`
          );
        } else if (prim.kind === 'rect') {
          lines.push(
            `    <rect x="${prim.x.toFixed(1)}" y="${prim.y.toFixed(1)}" width="${prim.w.toFixed(1)}" height="${prim.h.toFixed(1)}" rx="${prim.cornerRadius.toFixed(1)}" fill="${prim.fillColor ? escapeXml(prim.fillColor) : 'none'}" stroke="${prim.strokeColor ? escapeXml(prim.strokeColor) : 'none'}" stroke-width="${prim.strokeWidth.toFixed(1)}" opacity="${prim.opacity.toFixed(3)}" />`
          );
        } else if (prim.kind === 'ellipse') {
          lines.push(
            `    <ellipse cx="${prim.cx.toFixed(1)}" cy="${prim.cy.toFixed(1)}" rx="${prim.rx.toFixed(1)}" ry="${prim.ry.toFixed(1)}" fill="${prim.fillColor ? escapeXml(prim.fillColor) : 'none'}" stroke="${prim.strokeColor ? escapeXml(prim.strokeColor) : 'none'}" stroke-width="${prim.strokeWidth.toFixed(1)}" opacity="${prim.opacity.toFixed(3)}" />`
          );
        }
      }
      lines.push(`  </g>`);
    } else if (layerCanvas) {
      // Hybrid raster layer embedded as lossless PNG inside SVG group
      const dataUrl = layerCanvas.toDataURL('image/png');
      lines.push(`  <g ${groupAttrs}>`);
      lines.push(
        `    <image href="${dataUrl}" x="0" y="0" width="${width}" height="${height}" />`
      );
      lines.push(`  </g>`);
    }
  }

  lines.push(`</svg>`);
  return lines.join('\n');
}
// PR #027: `getEffectiveLayerProps`, `drawDocumentBackground`
// PR #028: `StrokeOverlay`, `compositeDocument`
// PR #029: `applySelectionClip`, `getSelectionBounds`
// PR #030: `drawShapeOnContext`, `floodFillLayer`
// PR #031: `generateDocumentThumbnail`, `exportDocumentToSvg`
