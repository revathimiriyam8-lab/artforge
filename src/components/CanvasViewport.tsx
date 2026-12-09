import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, FlipHorizontal2, FlipVertical2, X } from 'lucide-react';
import {
  BackgroundConfig,
  BrushConfig,
  FillToolSettings,
  FloatingTransform,
  GradientConfig,
  GridConfig,
  GuideLine,
  LayerNode,
  SelectionState,
  ShapeToolSettings,
  ToolType,
  VectorPrimitive,
  ViewportTransform,
} from '../types/studio';
import {
  beginStrokeSession,
  continueStrokeSession,
  stampInitialPoint,
  StrokeSession,
} from '../engine/brushEngine';
import {
  applySelectionClip,
  cloneCanvas,
  compositeDocument,
  createOffscreenCanvas,
  drawShapeOnContext,
  floodFillLayer,
  getEffectiveLayerProps,
} from '../engine/canvasOps';
import { clamp, rgbToHex } from '../utils/color';

interface CanvasViewportProps {
  docWidth: number;
  docHeight: number;
  background: BackgroundConfig;
  layers: LayerNode[];
  activeLayerId: string | null;
  layerCanvases: Map<string, HTMLCanvasElement>;
  renderTick: number;
  tool: ToolType;
  brush: BrushConfig;
  primaryColor: string;
  gradient: GradientConfig;
  shapeSettings: ShapeToolSettings;
  fillSettings: FillToolSettings;
  viewport: ViewportTransform;
  grid: GridConfig;
  guides: GuideLine[];
  selection: SelectionState | null;
  floatingTransform: FloatingTransform | null;
  spacePanning: boolean;
  onViewportChange: (vp: ViewportTransform) => void;
  onSelectionChange: (sel: SelectionState | null) => void;
  onFloatingTransformChange: (ft: FloatingTransform | null) => void;
  onCommitFloatingTransform: () => void;
  onCancelFloatingTransform: () => void;
  onPickColor: (hex: string) => void;
  onRecordPixelHistory: (
    label: string,
    layerId: string,
    patchRect: { x: number; y: number; w: number; h: number },
    beforePatch: ImageData,
    afterPatch: ImageData,
    vectorPrimitive?: VectorPrimitive,
    markRasterEdit?: boolean
  ) => void;
  onBeginTransformFromLayer: () => FloatingTransform | null;
  onAddGuide: (guide: GuideLine) => void;
  onRemoveGuide: (id: string) => void;
  onNotify: (msg: string) => void;
  onCursorDocPos?: (pos: { x: number; y: number } | null) => void;
}

type TransformHandle =
  | 'move'
  | 'nw'
  | 'n'
  | 'ne'
  | 'e'
  | 'se'
  | 's'
  | 'sw'
  | 'w'
  | 'rotate';

export const CanvasViewport: React.FC<CanvasViewportProps> = ({
  docWidth,
  docHeight,
  background,
  layers,
  activeLayerId,
  layerCanvases,
  renderTick,
  tool,
  brush,
  primaryColor,
  gradient,
  shapeSettings,
  fillSettings,
  viewport,
  grid,
  guides,
  selection,
  floatingTransform,
  spacePanning,
  onViewportChange,
  onSelectionChange,
  onFloatingTransformChange,
  onCommitFloatingTransform,
  onCancelFloatingTransform,
  onPickColor,
  onRecordPixelHistory,
  onBeginTransformFromLayer,
  onAddGuide,
  onRemoveGuide,
  onNotify,
  onCursorDocPos,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const strokeBufferRef = useRef<HTMLCanvasElement | null>(null);
  const shapePreviewRef = useRef<HTMLCanvasElement | null>(null);
  const eraserBackupRef = useRef<HTMLCanvasElement | null>(null);

  const strokeSessionRef = useRef<StrokeSession | null>(null);
  const shapeDragRef = useRef<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const selDragRef = useRef<{
    type: 'rect' | 'lasso';
    startX: number;
    startY: number;
    points: Array<{ x: number; y: number }>;
  } | null>(null);
  const panDragRef = useRef<{
    startClientX: number;
    startClientY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);
  const transformDragRef = useRef<{
    handle: TransformHandle;
    startDocX: number;
    startDocY: number;
    initial: FloatingTransform;
  } | null>(null);
  const eyedropActiveRef = useRef(false);

  const [cursorScreen, setCursorScreen] = useState<{ x: number; y: number } | null>(null);
  const [viewportSize, setViewportSize] = useState({ w: 800, h: 600 });
  const marchingOffsetRef = useRef(0);

  useEffect(() => {
    strokeBufferRef.current = createOffscreenCanvas(docWidth, docHeight);
    shapePreviewRef.current = createOffscreenCanvas(docWidth, docHeight);
    eraserBackupRef.current = createOffscreenCanvas(docWidth, docHeight);
  }, [docWidth, docHeight]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      setViewportSize({
        w: Math.max(1, Math.floor(rect.width)),
        h: Math.max(1, Math.floor(rect.height)),
      });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const screenToDoc = useCallback(
    (localX: number, localY: number) => {
      const cx = viewportSize.w / 2 + viewport.panX;
      const cy = viewportSize.h / 2 + viewport.panY;
      const dx = localX - cx;
      const dy = localY - cy;
      const rad = (-viewport.rotation * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const rx = dx * cos - dy * sin;
      const ry = dx * sin + dy * cos;
      return {
        x: rx / viewport.zoom + docWidth / 2,
        y: ry / viewport.zoom + docHeight / 2,
      };
    },
    [viewportSize, viewport, docWidth, docHeight]
  );

  const docToScreen = useCallback(
    (docX: number, docY: number) => {
      const cx = viewportSize.w / 2 + viewport.panX;
      const cy = viewportSize.h / 2 + viewport.panY;
      const sx = (docX - docWidth / 2) * viewport.zoom;
      const sy = (docY - docHeight / 2) * viewport.zoom;
      const rad = (viewport.rotation * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      return {
        x: cx + sx * cos - sy * sin,
        y: cy + sx * sin + sy * cos,
      };
    },
    [viewportSize, viewport, docWidth, docHeight]
  );

  const snapDocPoint = useCallback(
    (x: number, y: number) => {
      if (!grid.snapToGrid || !grid.showGrid) return { x, y };
      const step = Math.max(4, grid.gridSize);
      return {
        x: Math.round(x / step) * step,
        y: Math.round(y / step) * step,
      };
    },
    [grid.snapToGrid, grid.showGrid, grid.gridSize]
  );

  const redrawDocument = useCallback(() => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return;
    if (canvas.width !== docWidth || canvas.height !== docHeight) {
      canvas.width = docWidth;
      canvas.height = docHeight;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const strokeSession = strokeSessionRef.current;
    const strokeOverlay =
      strokeSession && !strokeSession.isEraser && activeLayerId && strokeBufferRef.current
        ? {
            layerId: activeLayerId,
            canvas: strokeBufferRef.current,
            opacity: brush.opacity,
          }
        : null;

    compositeDocument(ctx, docWidth, docHeight, background, layers, layerCanvases, {
      drawCheckerForTransparent: true,
      transparentExport: false,
      strokeOverlay,
      shapePreviewCanvas: shapeDragRef.current ? shapePreviewRef.current : null,
      shapePreviewLayerId: shapeDragRef.current ? activeLayerId : null,
      floatingTransform,
    });
  }, [
    docWidth,
    docHeight,
    background,
    layers,
    layerCanvases,
    activeLayerId,
    brush.opacity,
    floatingTransform,
  ]);

  useEffect(() => {
    redrawDocument();
  }, [redrawDocument, renderTick]);

  const redrawOverlay = useCallback(() => {
    const overlay = overlayCanvasRef.current;
    if (!overlay) return;
    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.max(1, Math.round(viewportSize.w * dpr));
    const targetH = Math.max(1, Math.round(viewportSize.h * dpr));
    if (overlay.width !== targetW || overlay.height !== targetH) {
      overlay.width = targetW;
      overlay.height = targetH;
    }

    const ctx = overlay.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, viewportSize.w, viewportSize.h);

    const cx = viewportSize.w / 2 + viewport.panX;
    const cy = viewportSize.h / 2 + viewport.panY;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((viewport.rotation * Math.PI) / 180);
    ctx.scale(viewport.zoom, viewport.zoom);
    ctx.translate(-docWidth / 2, -docHeight / 2);

    const invZoom = 1 / viewport.zoom;

    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = invZoom;
    ctx.strokeRect(0, 0, docWidth, docHeight);

    if (grid.showGrid) {
      const step = Math.max(8, grid.gridSize);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, docWidth, docHeight);
      ctx.clip();
      ctx.strokeStyle = `rgba(165, 144, 242, ${grid.gridOpacity})`;
      ctx.lineWidth = invZoom;
      ctx.beginPath();
      for (let x = step; x < docWidth; x += step) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, docHeight);
      }
      for (let y = step; y < docHeight; y += step) {
        ctx.moveTo(0, y);
        ctx.lineTo(docWidth, y);
      }
      ctx.stroke();
      ctx.restore();
    }

    if (grid.showThirds) {
      ctx.save();
      ctx.strokeStyle = 'rgba(242, 239, 233, 0.34)';
      ctx.lineWidth = invZoom;
      ctx.setLineDash([6 * invZoom, 4 * invZoom]);
      ctx.beginPath();
      ctx.moveTo(docWidth / 3, 0);
      ctx.lineTo(docWidth / 3, docHeight);
      ctx.moveTo((docWidth * 2) / 3, 0);
      ctx.lineTo((docWidth * 2) / 3, docHeight);
      ctx.moveTo(0, docHeight / 3);
      ctx.lineTo(docWidth, docHeight / 3);
      ctx.moveTo(0, (docHeight * 2) / 3);
      ctx.lineTo(docWidth, (docHeight * 2) / 3);
      ctx.stroke();
      ctx.restore();
    }

    if (grid.showCenter) {
      ctx.save();
      ctx.strokeStyle = 'rgba(139, 115, 230, 0.55)';
      ctx.lineWidth = invZoom;
      ctx.beginPath();
      ctx.moveTo(docWidth / 2, 0);
      ctx.lineTo(docWidth / 2, docHeight);
      ctx.moveTo(0, docHeight / 2);
      ctx.lineTo(docWidth, docHeight / 2);
      ctx.stroke();
      ctx.restore();
    }

    if (grid.showGuides && guides.length > 0) {
      ctx.save();
      ctx.strokeStyle = '#9E8AF2';
      ctx.lineWidth = 1.2 * invZoom;
      for (const g of guides) {
        ctx.beginPath();
        if (g.orientation === 'v') {
          ctx.moveTo(g.position, 0);
          ctx.lineTo(g.position, docHeight);
        } else {
          ctx.moveTo(0, g.position);
          ctx.lineTo(docWidth, g.position);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    if (selection) {
      ctx.save();
      ctx.beginPath();
      if (selection.type === 'rect' && selection.rect) {
        ctx.rect(selection.rect.x, selection.rect.y, selection.rect.w, selection.rect.h);
      } else if (selection.type === 'lasso' && selection.points && selection.points.length >= 2) {
        ctx.moveTo(selection.points[0].x, selection.points[0].y);
        for (let i = 1; i < selection.points.length; i++) {
          ctx.lineTo(selection.points[i].x, selection.points[i].y);
        }
        ctx.closePath();
      }

      ctx.strokeStyle = '#141216';
      ctx.lineWidth = 1.5 * invZoom;
      ctx.stroke();

      ctx.strokeStyle = '#F2EFE9';
      ctx.lineWidth = 1.5 * invZoom;
      ctx.setLineDash([6 * invZoom, 6 * invZoom]);
      ctx.lineDashOffset = -marchingOffsetRef.current * invZoom;
      ctx.stroke();
      ctx.restore();
    }

    if (floatingTransform) {
      const ft = floatingTransform;
      const fcx = ft.x + ft.width / 2;
      const fcy = ft.y + ft.height / 2;

      ctx.save();
      ctx.translate(fcx, fcy);
      ctx.rotate(ft.rotation);

      const hw = ft.width / 2;
      const hh = ft.height / 2;

      ctx.strokeStyle = '#A590F2';
      ctx.lineWidth = 1.5 * invZoom;
      ctx.strokeRect(-hw, -hh, ft.width, ft.height);

      const rotDist = 26 * invZoom;
      ctx.beginPath();
      ctx.moveTo(0, -hh);
      ctx.lineTo(0, -hh - rotDist);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, -hh - rotDist, 5.5 * invZoom, 0, Math.PI * 2);
      ctx.fillStyle = '#8B73E6';
      ctx.fill();
      ctx.strokeStyle = '#F2EFE9';
      ctx.lineWidth = 1.5 * invZoom;
      ctx.stroke();

      const handleSize = 8 * invZoom;
      const handlePoints = [
        [-hw, -hh],
        [0, -hh],
        [hw, -hh],
        [hw, 0],
        [hw, hh],
        [0, hh],
        [-hw, hh],
        [-hw, 0],
      ];
      for (const [hx, hy] of handlePoints) {
        ctx.fillStyle = '#F2EFE9';
        ctx.strokeStyle = '#8B73E6';
        ctx.lineWidth = 1.5 * invZoom;
        ctx.fillRect(hx - handleSize / 2, hy - handleSize / 2, handleSize, handleSize);
        ctx.strokeRect(hx - handleSize / 2, hy - handleSize / 2, handleSize, handleSize);
      }

      ctx.restore();
    }

    ctx.restore();
  }, [viewportSize, viewport, docWidth, docHeight, grid, guides, selection, floatingTransform]);

  useEffect(() => {
    redrawOverlay();
    if (!selection) return;
    let rafId = 0;
    const tick = () => {
      marchingOffsetRef.current = (marchingOffsetRef.current + 0.35) % 12;
      redrawOverlay();
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [selection, redrawOverlay]);

  const getEditableLayerCanvas = useCallback((): {
    layer: LayerNode;
    canvas: HTMLCanvasElement;
  } | null => {
    const layer = layers.find((l) => l.id === activeLayerId);
    if (!layer || layer.type !== 'layer') {
      onNotify('Select a raster layer to draw.');
      return null;
    }
    const layerMap = new Map(layers.map((l) => [l.id, l]));
    const eff = getEffectiveLayerProps(layer, layerMap);
    if (eff.locked) {
      onNotify(`Layer "${layer.name}" is locked.`);
      return null;
    }
    if (!eff.visible) {
      onNotify(`Layer "${layer.name}" is hidden.`);
      return null;
    }
    const canvas = layerCanvases.get(layer.id);
    if (!canvas) return null;
    return { layer, canvas };
  }, [layers, activeLayerId, layerCanvases, onNotify]);

  const hitTestTransformHandle = (
    docX: number,
    docY: number,
    ft: FloatingTransform
  ): TransformHandle | null => {
    const fcx = ft.x + ft.width / 2;
    const fcy = ft.y + ft.height / 2;
    const dx = docX - fcx;
    const dy = docY - fcy;
    const cos = Math.cos(-ft.rotation);
    const sin = Math.sin(-ft.rotation);
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;

    const hw = ft.width / 2;
    const hh = ft.height / 2;
    const tol = 12 / viewport.zoom;

    const rotY = -hh - 26 / viewport.zoom;
    if (Math.hypot(lx, ly - rotY) <= tol * 1.2) return 'rotate';

    const handles: Array<[TransformHandle, number, number]> = [
      ['nw', -hw, -hh],
      ['n', 0, -hh],
      ['ne', hw, -hh],
      ['e', hw, 0],
      ['se', hw, hh],
      ['s', 0, hh],
      ['sw', -hw, hh],
      ['w', -hw, 0],
    ];
    for (const [name, hx, hy] of handles) {
      if (Math.abs(lx - hx) <= tol && Math.abs(ly - hy) <= tol) return name;
    }

    if (lx >= -hw && lx <= hw && ly >= -hh && ly <= hh) return 'move';
    return null;
  };

  const sampleColorAt = (docX: number, docY: number) => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return;
    const px = Math.floor(docX);
    const py = Math.floor(docY);
    if (px < 0 || py < 0 || px >= docWidth || py >= docHeight) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pixel = ctx.getImageData(px, py, 1, 1).data;
    onPickColor(rgbToHex(pixel[0], pixel[1], pixel[2]));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;

    if (e.button === 1 || spacePanning || tool === 'hand') {
      e.currentTarget.setPointerCapture(e.pointerId);
      panDragRef.current = {
        startClientX: e.clientX,
        startClientY: e.clientY,
        origPanX: viewport.panX,
        origPanY: viewport.panY,
      };
      return;
    }

    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);

    const rawDoc = screenToDoc(localX, localY);
    const doc = snapDocPoint(rawDoc.x, rawDoc.y);

    if (tool === 'eyedropper') {
      eyedropActiveRef.current = true;
      sampleColorAt(rawDoc.x, rawDoc.y);
      return;
    }

    if (tool === 'transform') {
      let ft = floatingTransform;
      if (!ft) {
        ft = onBeginTransformFromLayer();
      }
      if (!ft) return;
      const handle = hitTestTransformHandle(rawDoc.x, rawDoc.y, ft);
      if (handle) {
        transformDragRef.current = {
          handle,
          startDocX: rawDoc.x,
          startDocY: rawDoc.y,
          initial: { ...ft },
        };
      } else {
        onCommitFloatingTransform();
      }
      return;
    }

    if (floatingTransform) {
      onCommitFloatingTransform();
    }

    if (tool === 'select-rect') {
      selDragRef.current = {
        type: 'rect',
        startX: rawDoc.x,
        startY: rawDoc.y,
        points: [],
      };
      onSelectionChange({
        type: 'rect',
        rect: { x: rawDoc.x, y: rawDoc.y, w: 0, h: 0 },
      });
      return;
    }

    if (tool === 'select-lasso') {
      selDragRef.current = {
        type: 'lasso',
        startX: rawDoc.x,
        startY: rawDoc.y,
        points: [{ x: rawDoc.x, y: rawDoc.y }],
      };
      onSelectionChange({
        type: 'lasso',
        points: [{ x: rawDoc.x, y: rawDoc.y }],
      });
      return;
    }

    const target = getEditableLayerCanvas();
    if (!target) return;

    if (tool === 'fill') {
      const backup = cloneCanvas(target.canvas);
      const changed = floodFillLayer(
        target.canvas,
        rawDoc.x,
        rawDoc.y,
        primaryColor,
        fillSettings.tolerance,
        fillSettings.opacity,
        fillSettings.useGradient,
        gradient,
        selection
      );
      if (changed) {
        const bctx = backup.getContext('2d')!;
        const actx = target.canvas.getContext('2d')!;
        const beforePatch = bctx.getImageData(changed.x, changed.y, changed.w, changed.h);
        const afterPatch = actx.getImageData(changed.x, changed.y, changed.w, changed.h);
        onRecordPixelHistory(
          fillSettings.useGradient ? 'Gradient Fill' : 'Bucket Fill',
          target.layer.id,
          changed,
          beforePatch,
          afterPatch,
          undefined,
          true
        );
        redrawDocument();
      }
      return;
    }

    if (tool === 'line' || tool === 'rect' || tool === 'ellipse') {
      shapeDragRef.current = { x1: doc.x, y1: doc.y, x2: doc.x, y2: doc.y };
      const pCanvas = shapePreviewRef.current;
      if (pCanvas) {
        pCanvas.getContext('2d')!.clearRect(0, 0, docWidth, docHeight);
      }
      return;
    }

    if (tool === 'brush' || tool === 'eraser') {
      const isEraser = tool === 'eraser';
      const session = beginStrokeSession(
        doc.x,
        doc.y,
        e.pressure,
        e.pointerType,
        brush,
        primaryColor,
        isEraser
      );
      strokeSessionRef.current = session;

      if (isEraser) {
        const backup = eraserBackupRef.current!;
        const bctx = backup.getContext('2d')!;
        bctx.clearRect(0, 0, docWidth, docHeight);
        bctx.drawImage(target.canvas, 0, 0);

        const lctx = target.canvas.getContext('2d')!;
        lctx.save();
        if (selection) applySelectionClip(lctx, selection);
        stampInitialPoint(lctx, session);
        lctx.restore();
      } else {
        const sBuf = strokeBufferRef.current!;
        const sctx = sBuf.getContext('2d')!;
        sctx.clearRect(0, 0, docWidth, docHeight);
        sctx.save();
        if (selection) applySelectionClip(sctx, selection);
        stampInitialPoint(sctx, session);
        sctx.restore();
      }
      redrawDocument();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;
    setCursorScreen({ x: localX, y: localY });

    const rawDoc = screenToDoc(localX, localY);
    onCursorDocPos?.({ x: Math.round(rawDoc.x), y: Math.round(rawDoc.y) });

    if (panDragRef.current) {
      const dx = e.clientX - panDragRef.current.startClientX;
      const dy = e.clientY - panDragRef.current.startClientY;
      onViewportChange({
        ...viewport,
        panX: panDragRef.current.origPanX + dx,
        panY: panDragRef.current.origPanY + dy,
      });
      return;
    }

    if (eyedropActiveRef.current) {
      sampleColorAt(rawDoc.x, rawDoc.y);
      return;
    }

    if (transformDragRef.current && floatingTransform) {
      const { handle, startDocX, startDocY, initial } = transformDragRef.current;
      const dx = rawDoc.x - startDocX;
      const dy = rawDoc.y - startDocY;

      if (handle === 'move') {
        onFloatingTransformChange({
          ...floatingTransform,
          x: initial.x + dx,
          y: initial.y + dy,
        });
      } else if (handle === 'rotate') {
        const cx = initial.x + initial.width / 2;
        const cy = initial.y + initial.height / 2;
        const startAngle = Math.atan2(startDocY - cy, startDocX - cx);
        const curAngle = Math.atan2(rawDoc.y - cy, rawDoc.x - cx);
        let nextRot = initial.rotation + (curAngle - startAngle);
        if (e.shiftKey) {
          const step = Math.PI / 12;
          nextRot = Math.round(nextRot / step) * step;
        }
        onFloatingTransformChange({ ...floatingTransform, rotation: nextRot });
      } else {
        let nx = initial.x;
        let ny = initial.y;
        let nw = initial.width;
        let nh = initial.height;

        if (handle.includes('e')) nw = Math.max(8, initial.width + dx);
        if (handle.includes('s')) nh = Math.max(8, initial.height + dy);
        if (handle.includes('w')) {
          const clampedDx = Math.min(dx, initial.width - 8);
          nx = initial.x + clampedDx;
          nw = initial.width - clampedDx;
        }
        if (handle.includes('n')) {
          const clampedDy = Math.min(dy, initial.height - 8);
          ny = initial.y + clampedDy;
          nh = initial.height - clampedDy;
        }

        if (
          e.shiftKey &&
          (handle === 'nw' || handle === 'ne' || handle === 'se' || handle === 'sw')
        ) {
          const aspect = initial.origWidth / Math.max(1, initial.origHeight);
          nh = Math.max(8, nw / aspect);
        }

        onFloatingTransformChange({
          ...floatingTransform,
          x: nx,
          y: ny,
          width: nw,
          height: nh,
        });
      }
      return;
    }

    if (selDragRef.current) {
      if (selDragRef.current.type === 'rect') {
        const sx = selDragRef.current.startX;
        const sy = selDragRef.current.startY;
        const x = Math.min(sx, rawDoc.x);
        const y = Math.min(sy, rawDoc.y);
        const w = Math.abs(rawDoc.x - sx);
        const h = Math.abs(rawDoc.y - sy);
        onSelectionChange({ type: 'rect', rect: { x, y, w, h } });
      } else {
        const pts = selDragRef.current.points;
        const last = pts[pts.length - 1];
        if (!last || Math.hypot(rawDoc.x - last.x, rawDoc.y - last.y) >= 4) {
          pts.push({ x: rawDoc.x, y: rawDoc.y });
          onSelectionChange({ type: 'lasso', points: [...pts] });
        }
      }
      return;
    }

    if (shapeDragRef.current && (tool === 'line' || tool === 'rect' || tool === 'ellipse')) {
      const snapped = snapDocPoint(rawDoc.x, rawDoc.y);
      let x2 = snapped.x;
      let y2 = snapped.y;

      if (e.shiftKey) {
        const dx = x2 - shapeDragRef.current.x1;
        const dy = y2 - shapeDragRef.current.y1;
        if (tool === 'line') {
          const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
          const len = Math.hypot(dx, dy);
          x2 = shapeDragRef.current.x1 + Math.cos(angle) * len;
          y2 = shapeDragRef.current.y1 + Math.sin(angle) * len;
        } else {
          const side = Math.max(Math.abs(dx), Math.abs(dy));
          x2 = shapeDragRef.current.x1 + Math.sign(dx || 1) * side;
          y2 = shapeDragRef.current.y1 + Math.sign(dy || 1) * side;
        }
      }

      shapeDragRef.current.x2 = x2;
      shapeDragRef.current.y2 = y2;

      const pCanvas = shapePreviewRef.current;
      if (pCanvas) {
        const pctx = pCanvas.getContext('2d')!;
        pctx.clearRect(0, 0, docWidth, docHeight);
        drawShapeOnContext(
          pctx,
          tool,
          shapeDragRef.current.x1,
          shapeDragRef.current.y1,
          x2,
          y2,
          primaryColor,
          gradient,
          shapeSettings,
          selection
        );
        redrawDocument();
      }
      return;
    }

    const session = strokeSessionRef.current;
    if (session) {
      const doc = snapDocPoint(rawDoc.x, rawDoc.y);
      if (session.isEraser) {
        const layerCanvas = activeLayerId ? layerCanvases.get(activeLayerId) : null;
        if (!layerCanvas) return;
        const lctx = layerCanvas.getContext('2d')!;
        lctx.save();
        if (selection) applySelectionClip(lctx, selection);
        continueStrokeSession(lctx, session, doc.x, doc.y, e.pressure, e.pointerType);
        lctx.restore();
      } else {
        const sBuf = strokeBufferRef.current;
        if (!sBuf) return;
        const sctx = sBuf.getContext('2d')!;
        sctx.save();
        if (selection) applySelectionClip(sctx, selection);
        continueStrokeSession(sctx, session, doc.x, doc.y, e.pressure, e.pointerType);
        sctx.restore();
      }
      redrawDocument();
    }
  };

  const handlePointerUp = () => {
    if (panDragRef.current) {
      panDragRef.current = null;
      return;
    }

    if (eyedropActiveRef.current) {
      eyedropActiveRef.current = false;
      return;
    }

    if (transformDragRef.current) {
      transformDragRef.current = null;
      return;
    }

    if (selDragRef.current) {
      const drag = selDragRef.current;
      selDragRef.current = null;
      if (drag.type === 'rect' && selection?.rect) {
        if (selection.rect.w < 3 || selection.rect.h < 3) {
          onSelectionChange(null);
        }
      } else if (drag.type === 'lasso') {
        if (drag.points.length < 3) {
          onSelectionChange(null);
        }
      }
      return;
    }

    if (shapeDragRef.current && (tool === 'line' || tool === 'rect' || tool === 'ellipse')) {
      const drag = shapeDragRef.current;
      shapeDragRef.current = null;
      const pCanvas = shapePreviewRef.current;
      if (pCanvas) {
        pCanvas.getContext('2d')!.clearRect(0, 0, docWidth, docHeight);
      }

      if (Math.hypot(drag.x2 - drag.x1, drag.y2 - drag.y1) >= 2 && activeLayerId) {
        const layerCanvas = layerCanvases.get(activeLayerId);
        if (layerCanvas) {
          const pad = Math.ceil(shapeSettings.strokeWidth) + 8;
          const bx = clamp(Math.floor(Math.min(drag.x1, drag.x2) - pad), 0, docWidth);
          const by = clamp(Math.floor(Math.min(drag.y1, drag.y2) - pad), 0, docHeight);
          const bx2 = clamp(Math.ceil(Math.max(drag.x1, drag.x2) + pad), 0, docWidth);
          const by2 = clamp(Math.ceil(Math.max(drag.y1, drag.y2) + pad), 0, docHeight);
          const bw = bx2 - bx;
          const bh = by2 - by;

          if (bw > 0 && bh > 0) {
            const lctx = layerCanvas.getContext('2d')!;
            const beforePatch = lctx.getImageData(bx, by, bw, bh);
            const { primitive } = drawShapeOnContext(
              lctx,
              tool,
              drag.x1,
              drag.y1,
              drag.x2,
              drag.y2,
              primaryColor,
              gradient,
              shapeSettings,
              selection
            );
            const afterPatch = lctx.getImageData(bx, by, bw, bh);
            const shapeNames = { line: 'Line', rect: 'Rectangle', ellipse: 'Ellipse' };
            onRecordPixelHistory(
              `Draw ${shapeNames[tool]}`,
              activeLayerId,
              { x: bx, y: by, w: bw, h: bh },
              beforePatch,
              afterPatch,
              selection ? undefined : primitive,
              Boolean(selection || shapeSettings.useGradientFill)
            );
          }
        }
      }
      redrawDocument();
      return;
    }

    const session = strokeSessionRef.current;
    if (session && activeLayerId) {
      strokeSessionRef.current = null;
      const layerCanvas = layerCanvases.get(activeLayerId);
      if (layerCanvas) {
        const bx = clamp(Math.floor(session.minX), 0, docWidth);
        const by = clamp(Math.floor(session.minY), 0, docHeight);
        const bx2 = clamp(Math.ceil(session.maxX), 0, docWidth);
        const by2 = clamp(Math.ceil(session.maxY), 0, docHeight);
        const bw = bx2 - bx;
        const bh = by2 - by;

        if (bw > 0 && bh > 0) {
          const lctx = layerCanvas.getContext('2d')!;
          if (session.isEraser) {
            const bctx = eraserBackupRef.current!.getContext('2d')!;
            const beforePatch = bctx.getImageData(bx, by, bw, bh);
            const afterPatch = lctx.getImageData(bx, by, bw, bh);
            onRecordPixelHistory(
              'Erase Stroke',
              activeLayerId,
              { x: bx, y: by, w: bw, h: bh },
              beforePatch,
              afterPatch,
              undefined,
              true
            );
          } else {
            const beforePatch = lctx.getImageData(bx, by, bw, bh);
            const sBuf = strokeBufferRef.current!;
            lctx.save();
            if (selection) applySelectionClip(lctx, selection);
            lctx.globalAlpha = session.brush.opacity;
            lctx.globalCompositeOperation = 'source-over';
            lctx.drawImage(sBuf, bx, by, bw, bh, bx, by, bw, bh);
            lctx.restore();
            sBuf.getContext('2d')!.clearRect(0, 0, docWidth, docHeight);

            const afterPatch = lctx.getImageData(bx, by, bw, bh);
            const vectorStroke: VectorPrimitive | undefined =
              !selection && session.points.length >= 2
                ? {
                    id: `str-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    kind: 'stroke',
                    points: session.points,
                    color: session.color,
                    width: session.brush.size,
                    opacity: session.brush.opacity,
                    lineCap: session.brush.category === 'marker' ? 'square' : 'round',
                  }
                : undefined;

            onRecordPixelHistory(
              `${session.brush.name} Stroke`,
              activeLayerId,
              { x: bx, y: by, w: bw, h: bh },
              beforePatch,
              afterPatch,
              vectorStroke,
              session.brush.texture > 0.35 || Boolean(selection)
            );
          }
        }
      }
      redrawDocument();
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;

    if (e.shiftKey && !e.ctrlKey) {
      const deltaDeg = e.deltaY > 0 ? 5 : -5;
      let nextRot = viewport.rotation + deltaDeg;
      if (nextRot > 180) nextRot -= 360;
      if (nextRot < -180) nextRot += 360;
      onViewportChange({ ...viewport, rotation: Math.round(nextRot) });
      return;
    }

    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    const nextZoom = clamp(viewport.zoom * factor, 0.1, 8);
    const scaleRatio = nextZoom / viewport.zoom;

    const cx = viewportSize.w / 2 + viewport.panX;
    const cy = viewportSize.h / 2 + viewport.panY;
    const nextPanX = viewport.panX - (localX - cx) * (scaleRatio - 1);
    const nextPanY = viewport.panY - (localY - cy) * (scaleRatio - 1);

    onViewportChange({
      ...viewport,
      zoom: nextZoom,
      panX: nextPanX,
      panY: nextPanY,
    });
  };

  const handleRulerClick = (orientation: 'h' | 'v', e: React.MouseEvent<HTMLDivElement>) => {
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;
    const doc = screenToDoc(localX, localY);
    const pos = Math.round(orientation === 'v' ? doc.x : doc.y);
    const maxVal = orientation === 'v' ? docWidth : docHeight;
    if (pos < 0 || pos > maxVal) return;
    onAddGuide({
      id: `guide-${Date.now()}`,
      orientation,
      position: pos,
    });
  };

  const showBrushCursor =
    !spacePanning &&
    cursorScreen !== null &&
    (tool === 'brush' || tool === 'eraser');

  const cursorClass =
    spacePanning || tool === 'hand'
      ? 'cursor-grab active:cursor-grabbing'
      : tool === 'brush' || tool === 'eraser'
      ? 'cursor-none'
      : tool === 'transform'
      ? 'cursor-move'
      : 'cursor-crosshair';

  const transformBarPos = floatingTransform
    ? docToScreen(
        floatingTransform.x + floatingTransform.width / 2,
        floatingTransform.y + floatingTransform.height
      )
    : null;

  const flipFloatingTransform = (axis: 'h' | 'v') => {
    if (!floatingTransform) return;
    const src = floatingTransform.canvas;
    const flipped = createOffscreenCanvas(src.width, src.height);
    const fctx = flipped.getContext('2d')!;
    fctx.save();
    if (axis === 'h') {
      fctx.translate(src.width, 0);
      fctx.scale(-1, 1);
    } else {
      fctx.translate(0, src.height);
      fctx.scale(1, -1);
    }
    fctx.drawImage(src, 0, 0);
    fctx.restore();
    onFloatingTransformChange({ ...floatingTransform, canvas: flipped });
  };

  return (
    <div
      ref={containerRef}
      className={`relative flex-1 h-full overflow-hidden bg-[#161517] select-none touch-none ${cursorClass}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={() => {
        setCursorScreen(null);
        onCursorDocPos?.(null);
      }}
      onWheel={handleWheel}
    >
      {grid.showGuides && (
        <>
          <div
            onClick={(e) => {
              e.stopPropagation();
              handleRulerClick('v', e);
            }}
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute top-0 left-4 right-0 h-4 bg-[#1E1C20]/90 border-b border-[#312D34] z-20 cursor-col-resize flex items-center justify-center text-[9px] font-mono text-[#7E7770] hover:text-[#B5AEA6]"
            title="Click top ruler to add a vertical guide"
          >
            Click top ruler to add guide
          </div>
          <div
            onClick={(e) => {
              e.stopPropagation();
              handleRulerClick('h', e);
            }}
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute top-4 left-0 bottom-0 w-4 bg-[#1E1C20]/90 border-r border-[#312D34] z-20 cursor-row-resize"
            title="Click left ruler to add a horizontal guide"
          />
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute top-0 left-0 w-4 h-4 bg-[#1E1C20] border-r border-b border-[#312D34] z-30"
          />
        </>
      )}

      <div
        className="absolute left-1/2 top-1/2 origin-center pointer-events-none"
        style={{
          width: docWidth,
          height: docHeight,
          transform: `translate(-50%, -50%) translate(${viewport.panX}px, ${viewport.panY}px) rotate(${viewport.rotation}deg) scale(${viewport.zoom})`,
          boxShadow: '0 22px 64px rgba(0, 0, 0, 0.62)',
        }}
      >
        <canvas
          ref={displayCanvasRef}
          width={docWidth}
          height={docHeight}
          className="block w-full h-full"
          style={{
            imageRendering: viewport.zoom >= 3 ? 'pixelated' : 'auto',
          }}
        />
      </div>

      <canvas
        ref={overlayCanvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none z-10"
      />

      {grid.showGuides && guides.length > 0 && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute top-5 left-5 z-20 flex flex-wrap gap-1 max-w-xs"
        >
          {guides.map((g) => (
            <button
              key={g.id}
              onClick={() => onRemoveGuide(g.id)}
              className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#211F24]/90 border border-[#3E3944] text-[10px] font-mono text-[#B5AEA6] hover:text-[#F2EFE9] hover:border-[#8B73E6]"
              title="Click to remove guide"
            >
              <span>
                {g.orientation.toUpperCase()}: {g.position}px
              </span>
              <X className="w-2.5 h-2.5" />
            </button>
          ))}
        </div>
      )}

      {floatingTransform && transformBarPos && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute z-30 flex items-center gap-1 px-2 py-1 rounded-md bg-[#242226]/95 border border-[#443F4A] shadow-lg backdrop-blur-sm"
          style={{
            left: clamp(transformBarPos.x, 120, viewportSize.w - 120),
            top: clamp(transformBarPos.y + 16, 48, viewportSize.h - 48),
            transform: 'translateX(-50%)',
          }}
        >
          <button
            onClick={() => flipFloatingTransform('h')}
            className="p-1.5 rounded text-[#C5BEB6] hover:text-[#F2EFE9] hover:bg-[#353139]"
            title="Flip Horizontal"
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => flipFloatingTransform('v')}
            className="p-1.5 rounded text-[#C5BEB6] hover:text-[#F2EFE9] hover:bg-[#353139]"
            title="Flip Vertical"
          >
            <FlipVertical2 className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-4 bg-[#3E3943] mx-0.5" />
          <button
            onClick={onCancelFloatingTransform}
            className="flex items-center gap-1 px-2 py-1 rounded text-[11px] text-[#C5BEB6] hover:text-[#F2EFE9] hover:bg-[#353139]"
          >
            <X className="w-3.5 h-3.5" />
            Cancel
          </button>
          <button
            onClick={onCommitFloatingTransform}
            className="flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium bg-[#8B73E6] text-white hover:bg-[#9C87EE]"
          >
            <Check className="w-3.5 h-3.5" />
            Apply
          </button>
        </div>
      )}

      {showBrushCursor && cursorScreen && (
        <div
          className="pointer-events-none absolute z-30 rounded-full border border-white/85"
          style={{
            left: cursorScreen.x,
            top: cursorScreen.y,
            width: Math.max(4, brush.size * viewport.zoom),
            height: Math.max(4, brush.size * brush.roundness * viewport.zoom),
            transform: `translate(-50%, -50%) rotate(${brush.angle + viewport.rotation}deg)`,
            boxShadow: '0 0 0 1px rgba(0,0,0,0.65)',
          }}
        />
      )}
    </div>
  );
};
// PR #070: `CanvasViewport`
// PR #071: `CanvasViewport`
// PR #072: `CanvasViewport`
// PR #073: `CanvasViewport`
// PR #074: `CanvasViewport`
// PR #075: `CanvasViewport`
