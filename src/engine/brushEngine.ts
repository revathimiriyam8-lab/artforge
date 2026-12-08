// PR #021: `DEFAULT_BRUSH_PRESETS`
import { BrushConfig, Point2D } from '../types/studio';
import { clamp, hexToRgb } from '../utils/color';

export const DEFAULT_BRUSH_PRESETS: BrushConfig[] = [
  {
    id: 'preset-graphite-2b',
    name: 'Graphite 2B',
    category: 'pencil',
    size: 7,
    opacity: 0.85,
    flow: 0.72,
    hardness: 0.78,
    spacing: 0.14,
    smoothing: 0.25,
    pressureEnabled: true,
    pressureSize: 0.45,
    pressureOpacity: 0.55,
    scatter: 0.08,
    angle: 20,
    roundness: 0.85,
    texture: 0.72,
  },
  {
    id: 'preset-charcoal',
    name: 'Charcoal Stick',
    category: 'pencil',
    size: 26,
    opacity: 0.88,
    flow: 0.55,
    hardness: 0.45,
    spacing: 0.16,
    smoothing: 0.22,
    pressureEnabled: true,
    pressureSize: 0.55,
    pressureOpacity: 0.65,
    scatter: 0.16,
    angle: 32,
    roundness: 0.62,
    texture: 0.92,
  },
  {
    id: 'preset-fineliner',
    name: 'Technical Fineliner',
    category: 'ink',
    size: 4,
    opacity: 1,
    flow: 1,
    hardness: 0.96,
    spacing: 0.08,
    smoothing: 0.42,
    pressureEnabled: true,
    pressureSize: 0.35,
    pressureOpacity: 0.1,
    scatter: 0,
    angle: 0,
    roundness: 1,
    texture: 0,
  },
  {
    id: 'preset-calligraphy',
    name: 'Calligraphy Nib',
    category: 'ink',
    size: 18,
    opacity: 1,
    flow: 1,
    hardness: 0.94,
    spacing: 0.06,
    smoothing: 0.48,
    pressureEnabled: true,
    pressureSize: 0.75,
    pressureOpacity: 0.15,
    scatter: 0,
    angle: 38,
    roundness: 0.32,
    texture: 0.04,
  },
  {
    id: 'preset-oil-impasto',
    name: 'Oil Impasto',
    category: 'paint',
    size: 38,
    opacity: 0.92,
    flow: 0.76,
    hardness: 0.68,
    spacing: 0.12,
    smoothing: 0.3,
    pressureEnabled: true,
    pressureSize: 0.52,
    pressureOpacity: 0.42,
    scatter: 0.05,
    angle: 15,
    roundness: 0.78,
    texture: 0.52,
  },
  {
    id: 'preset-soft-airbrush',
    name: 'Soft Airbrush',
    category: 'paint',
    size: 72,
    opacity: 0.55,
    flow: 0.32,
    hardness: 0.06,
    spacing: 0.14,
    smoothing: 0.35,
    pressureEnabled: true,
    pressureSize: 0.3,
    pressureOpacity: 0.65,
    scatter: 0,
    angle: 0,
    roundness: 1,
    texture: 0,
  },
  {
    id: 'preset-flat-acrylic',
    name: 'Flat Acrylic',
    category: 'paint',
    size: 46,
    opacity: 0.94,
    flow: 0.85,
    hardness: 0.84,
    spacing: 0.1,
    smoothing: 0.28,
    pressureEnabled: true,
    pressureSize: 0.4,
    pressureOpacity: 0.32,
    scatter: 0.03,
    angle: 28,
    roundness: 0.42,
    texture: 0.34,
  },
  {
    id: 'preset-chisel-marker',
    name: 'Chisel Marker',
    category: 'marker',
    size: 34,
    opacity: 0.52,
    flow: 0.92,
    hardness: 0.9,
    spacing: 0.07,
    smoothing: 0.38,
    pressureEnabled: true,
    pressureSize: 0.25,
    pressureOpacity: 0.22,
    scatter: 0,
    angle: 30,
    roundness: 0.3,
    texture: 0.08,
  },
  {
    id: 'preset-round-marker',
    name: 'Studio Felt Marker',
    category: 'marker',
    size: 22,
    opacity: 0.62,
    flow: 0.9,
    hardness: 0.86,
    spacing: 0.08,
    smoothing: 0.32,
    pressureEnabled: true,
    pressureSize: 0.3,
    pressureOpacity: 0.2,
    scatter: 0,
    angle: 0,
    roundness: 0.94,
    texture: 0.05,
  },
];

// Deterministic hash for fast procedural grain texture
function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

// Tip stamp cache so brush rendering runs effortlessly at 60fps
const tipCache = new Map<string, HTMLCanvasElement>();
const MAX_TIP_CACHE = 48;

export function getBrushTipCanvas(
  brush: BrushConfig,
  color: string,
  isEraser: boolean
): HTMLCanvasElement {
  const key = [
    isEraser ? 'eraser' : brush.category,
    isEraser ? '#000000' : color,
    brush.hardness.toFixed(2),
    brush.roundness.toFixed(2),
    Math.round(brush.angle),
    brush.texture.toFixed(2),
  ].join('|');

  const cached = tipCache.get(key);
  if (cached) return cached;

  if (tipCache.size >= MAX_TIP_CACHE) {
    const firstKey = tipCache.keys().next().value;
    if (firstKey) tipCache.delete(firstKey);
  }

  const dim = 128;
  const half = dim / 2;
  const canvas = document.createElement('canvas');
  canvas.width = dim;
  canvas.height = dim;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(dim, dim);
  const data = img.data;

  const rgb = isEraser ? { r: 0, g: 0, b: 0 } : hexToRgb(color);
  const rad = (-brush.angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const roundness = clamp(brush.roundness, 0.15, 1);
  const hardness = clamp(brush.hardness, 0.02, 0.99);
  const texture = clamp(brush.texture, 0, 1);

  for (let py = 0; py < dim; py++) {
    for (let px = 0; px < dim; px++) {
      const dx = (px - half + 0.5) / (half - 2);
      const dy = (py - half + 0.5) / (half - 2);

      // Rotate into brush local space
      const lx = dx * cos - dy * sin;
      const ly = (dx * sin + dy * cos) / roundness;

      let dist: number;
      if (!isEraser && brush.category === 'marker' && roundness < 0.6) {
        // Rounded chisel rectangle distance field
        const rx = Math.max(0, Math.abs(lx) - 0.68);
        const ry = Math.max(0, Math.abs(ly) - 0.58);
        dist = Math.hypot(rx, ry) / 0.36;
      } else {
        dist = Math.hypot(lx, ly);
      }

      if (dist >= 1) continue;

      // Soft falloff based on hardness
      let alpha = 1;
      if (dist > hardness) {
        const t = (dist - hardness) / (1 - hardness);
        alpha = 1 - t * t * (3 - 2 * t); // smoothstep falloff
      }

      // Procedural brush category textures
      if (!isEraser && texture > 0.01) {
        if (brush.category === 'pencil') {
          // Toothy paper grain
          const n1 = hash2d(Math.floor(px * 0.7), Math.floor(py * 0.7));
          const n2 = hash2d(px, py);
          const grain = n1 * 0.65 + n2 * 0.35;
          const threshold = texture * 0.55;
          alpha *= clamp((grain - threshold * 0.45) / (1 - threshold * 0.35), 0.06, 1);
        } else if (brush.category === 'paint') {
          // Bristle streaks along brush local x
          const bristle = Math.sin(ly * 28 + hash2d(Math.floor(ly * 14), 3) * 6.28) * 0.5 + 0.5;
          const fine = hash2d(Math.floor(px * 0.5), Math.floor(py * 0.5));
          const mod = 1 - texture * 0.45 * (1 - bristle * 0.75 - fine * 0.25);
          alpha *= clamp(mod, 0.15, 1);
        } else if (brush.category === 'marker') {
          const felt = hash2d(px, py);
          alpha *= 1 - texture * 0.2 * felt;
        }
      }

      const idx = (py * dim + px) * 4;
      data[idx] = rgb.r;
      data[idx + 1] = rgb.g;
      data[idx + 2] = rgb.b;
      data[idx + 3] = Math.round(clamp(alpha, 0, 1) * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  tipCache.set(key, canvas);
  return canvas;
}

export interface StrokeSession {
  brush: BrushConfig;
  color: string;
  isEraser: boolean;
  tipCanvas: HTMLCanvasElement;
  lastPoint: Point2D;
  lastSmoothed: Point2D;
  lastTimestamp: number;
  smoothedVelocity: number;
  residualDistance: number;
  points: Array<{ x: number; y: number }>;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function beginStrokeSession(
  x: number,
  y: number,
  rawPressure: number,
  pointerType: string,
  brush: BrushConfig,
  color: string,
  isEraser: boolean
): StrokeSession {
  const tipCanvas = getBrushTipCanvas(brush, color, isEraser);
  const initialPressure =
    pointerType === 'pen' && rawPressure > 0 ? clamp(rawPressure, 0.08, 1) : 0.72;
  const pt: Point2D = { x, y, pressure: initialPressure };
  const pad = Math.ceil(brush.size * (1 + brush.scatter * 0.6)) + 6;
  return {
    brush,
    color,
    isEraser,
    tipCanvas,
    lastPoint: pt,
    lastSmoothed: pt,
    lastTimestamp: performance.now(),
    smoothedVelocity: 0.3,
    residualDistance: 0,
    points: [{ x, y }],
    minX: x - pad,
    minY: y - pad,
    maxX: x + pad,
    maxY: y + pad,
  };
}

function stampDab(
  ctx: CanvasRenderingContext2D,
  session: StrokeSession,
  x: number,
  y: number,
  pressure: number
) {
  const { brush, tipCanvas, isEraser } = session;
  const sizeFactor = brush.pressureEnabled
    ? 1 - brush.pressureSize * (1 - pressure)
    : 1;
  const opacityFactor = brush.pressureEnabled
    ? 1 - brush.pressureOpacity * (1 - pressure)
    : 1;

  const diameter = Math.max(1.2, brush.size * clamp(sizeFactor, 0.12, 1.15));
  const half = diameter / 2;

  let sx = x;
  let sy = y;
  if (brush.scatter > 0.005) {
    const jitterRadius = brush.size * brush.scatter * 0.65;
    sx += (Math.random() * 2 - 1) * jitterRadius;
    sy += (Math.random() * 2 - 1) * jitterRadius;
  }

  // Update dirty bounding box
  const margin = half + 4;
  if (sx - margin < session.minX) session.minX = sx - margin;
  if (sy - margin < session.minY) session.minY = sy - margin;
  if (sx + margin > session.maxX) session.maxX = sx + margin;
  if (sy + margin > session.maxY) session.maxY = sy + margin;

  // Stamp alpha: flow controls build-up inside the stroke buffer;
  // overall brush.opacity is applied when compositing the stroke buffer onto the layer
  // (or directly when erasing).
  const stampAlpha = isEraser
    ? clamp(brush.opacity * brush.flow * opacityFactor, 0.03, 1)
    : clamp(brush.flow * opacityFactor, 0.03, 1);

  ctx.save();
  ctx.globalAlpha = stampAlpha;
  if (isEraser) {
    ctx.globalCompositeOperation = 'destination-out';
  } else {
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.drawImage(tipCanvas, sx - half, sy - half, diameter, diameter);
  ctx.restore();
}

export function stampInitialPoint(
  ctx: CanvasRenderingContext2D,
  session: StrokeSession
) {
  stampDab(
    ctx,
    session,
    session.lastPoint.x,
    session.lastPoint.y,
    session.lastPoint.pressure ?? 0.72
  );
}

export function continueStrokeSession(
  ctx: CanvasRenderingContext2D,
  session: StrokeSession,
  rawX: number,
  rawY: number,
  rawPressure: number,
  pointerType: string
) {
  const { brush } = session;
  const now = performance.now();
  const dt = Math.max(1, now - session.lastTimestamp);

  // Exponential moving average smoothing (streamline)
  const smooth = clamp(brush.smoothing, 0, 0.88);
  const alpha = 1 - smooth * 0.82;
  const sx = session.lastSmoothed.x + (rawX - session.lastSmoothed.x) * alpha;
  const sy = session.lastSmoothed.y + (rawY - session.lastSmoothed.y) * alpha;

  const dist = Math.hypot(sx - session.lastSmoothed.x, sy - session.lastSmoothed.y);
  if (dist < 0.35) return;

  // Compute simulated or hardware pressure
  let pressure = 0.75;
  if (pointerType === 'pen' && rawPressure > 0 && rawPressure !== 0.5) {
    pressure = clamp(rawPressure, 0.08, 1);
  } else if (brush.pressureEnabled) {
    const velocity = dist / dt; // px per ms
    session.smoothedVelocity = session.smoothedVelocity * 0.72 + velocity * 0.28;
    // Slower strokes = firmer pressure, fast flicks = tapered lighter pressure
    const simulated = 1 - clamp(session.smoothedVelocity * 0.42, 0, 0.72);
    pressure = clamp(simulated, 0.18, 1);
  }

  const prevX = session.lastSmoothed.x;
  const prevY = session.lastSmoothed.y;
  const prevP = session.lastSmoothed.pressure ?? pressure;

  const stepPx = Math.max(0.8, brush.size * clamp(brush.spacing, 0.04, 1.5));
  let traveled = session.residualDistance;

  // Interpolate smoothly along the segment
  while (traveled + stepPx <= dist) {
    traveled += stepPx;
    const t = traveled / dist;
    const ix = prevX + (sx - prevX) * t;
    const iy = prevY + (sy - prevY) * t;
    const ip = prevP + (pressure - prevP) * t;
    stampDab(ctx, session, ix, iy, ip);
  }

  session.residualDistance = traveled - dist;
  session.lastSmoothed = { x: sx, y: sy, pressure };
  session.lastPoint = { x: rawX, y: rawY, pressure };
  session.lastTimestamp = now;

  // Subsample vector polyline for clean SVG export
  const lastRecorded = session.points[session.points.length - 1];
  if (!lastRecorded || Math.hypot(sx - lastRecorded.x, sy - lastRecorded.y) >= 3) {
    session.points.push({ x: Math.round(sx * 10) / 10, y: Math.round(sy * 10) / 10 });
  }
}

export function renderBrushPreview(
  canvas: HTMLCanvasElement,
  brush: BrushConfig,
  color: string
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Preview on offscreen stroke buffer to honor brush.opacity cleanly
  const buf = document.createElement('canvas');
  buf.width = w;
  buf.height = h;
  const bctx = buf.getContext('2d')!;

  const previewBrush: BrushConfig = {
    ...brush,
    size: clamp(brush.size, 3, Math.min(34, h * 0.56)),
    smoothing: 0,
  };
  const tipCanvas = getBrushTipCanvas(previewBrush, color, false);

  const padX = 24;
  const spanX = w - padX * 2;
  const steps = 68;

  const session: StrokeSession = {
    brush: previewBrush,
    color,
    isEraser: false,
    tipCanvas,
    lastPoint: { x: padX, y: h / 2, pressure: 0.25 },
    lastSmoothed: { x: padX, y: h / 2, pressure: 0.25 },
    lastTimestamp: 0,
    smoothedVelocity: 0,
    residualDistance: 0,
    points: [],
    minX: 0,
    minY: 0,
    maxX: w,
    maxY: h,
  };

  let prevX = padX;
  let prevY = h / 2;
  let resid = 0;
  const spacingPx = Math.max(0.8, previewBrush.size * clamp(previewBrush.spacing, 0.05, 1.2));

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = padX + t * spanX;
    const y = h / 2 + Math.sin(t * Math.PI * 2) * (h * 0.24);
    const pressure = Math.sin(t * Math.PI); // natural taper at both ends
    const dist = Math.hypot(x - prevX, y - prevY);
    if (i === 0) {
      stampDab(bctx, session, x, y, 0.25);
    } else if (dist > 0) {
      let d = resid;
      while (d + spacingPx <= dist) {
        d += spacingPx;
        const frac = d / dist;
        stampDab(
          bctx,
          session,
          prevX + (x - prevX) * frac,
          prevY + (y - prevY) * frac,
          clamp(pressure, 0.15, 1)
        );
      }
      resid = d - dist;
    }
    prevX = x;
    prevY = y;
  }

  ctx.save();
  ctx.globalAlpha = clamp(brush.opacity, 0.08, 1);
  ctx.drawImage(buf, 0, 0);
  ctx.restore();
}
// PR #022: `getBrushTipCanvas`
// PR #023: `StrokeSession`, `beginStrokeSession`
// PR #024: `stampInitialPoint`
// PR #025: `continueStrokeSession`, `renderBrushPreview`
