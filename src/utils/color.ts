import { ColorPalette, GradientConfig } from '../types/studio';

export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface HSV {
  h: number; // 0 - 360
  s: number; // 0 - 100
  v: number; // 0 - 100
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function hexToRgb(hex: string): RGB {
  const cleaned = hex.replace('#', '').trim();
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16) || 0;
    const g = parseInt(cleaned[1] + cleaned[1], 16) || 0;
    const b = parseInt(cleaned[2] + cleaned[2], 16) || 0;
    return { r, g, b };
  }
  if (cleaned.length === 6) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    return {
      r: Number.isNaN(r) ? 0 : r,
      g: Number.isNaN(g) ? 0 : g,
      b: Number.isNaN(b) ? 0 : b,
    };
  }
  return { r: 139, g: 115, b: 230 };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function rgbToHsv(r: number, g: number, b: number): HSV {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;

  let h = 0;
  if (delta !== 0) {
    if (max === rn) {
      h = 60 * (((gn - bn) / delta) % 6);
    } else if (max === gn) {
      h = 60 * ((bn - rn) / delta + 2);
    } else {
      h = 60 * ((rn - gn) / delta + 4);
    }
  }
  if (h < 0) h += 360;
  const s = max === 0 ? 0 : (delta / max) * 100;
  const v = max * 100;
  return { h, s, v };
}

export function hsvToRgb(h: number, s: number, v: number): RGB {
  const hn = ((h % 360) + 360) % 360;
  const sn = clamp(s, 0, 100) / 100;
  const vn = clamp(v, 0, 100) / 100;

  const c = vn * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = vn - c;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;

  if (hn < 60) {
    r1 = c; g1 = x; b1 = 0;
  } else if (hn < 120) {
    r1 = x; g1 = c; b1 = 0;
  } else if (hn < 180) {
    r1 = 0; g1 = c; b1 = x;
  } else if (hn < 240) {
    r1 = 0; g1 = x; b1 = c;
  } else if (hn < 300) {
    r1 = x; g1 = 0; b1 = c;
  } else {
    r1 = c; g1 = 0; b1 = x;
  }

  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

export function hexToHsv(hex: string): HSV {
  const { r, g, b } = hexToRgb(hex);
  return rgbToHsv(r, g, b);
}

export function hsvToHex(h: number, s: number, v: number): string {
  const { r, g, b } = hsvToRgb(h, s, v);
  return rgbToHex(r, g, b);
}

export function isValidHex(str: string): boolean {
  return /^#?([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(str.trim());
}

export function normalizeHex(str: string): string {
  const rgb = hexToRgb(str);
  return rgbToHex(rgb.r, rgb.g, rgb.b);
}

export interface ColorHarmonySet {
  name: string;
  colors: string[];
}

export function computeColorHarmonies(hex: string): ColorHarmonySet[] {
  const { h, s, v } = hexToHsv(hex);
  const sat = Math.max(s, 22);
  const val = Math.max(v, 28);

  return [
    {
      name: 'Complementary',
      colors: [hex, hsvToHex(h + 180, sat, val)],
    },
    {
      name: 'Analogous',
      colors: [
        hsvToHex(h - 30, sat, val),
        hex,
        hsvToHex(h + 30, sat, val),
      ],
    },
    {
      name: 'Triadic',
      colors: [
        hex,
        hsvToHex(h + 120, sat, val),
        hsvToHex(h + 240, sat, val),
      ],
    },
    {
      name: 'Split Comp.',
      colors: [
        hex,
        hsvToHex(h + 150, sat, val),
        hsvToHex(h + 210, sat, val),
      ],
    },
    {
      name: 'Tints & Shades',
      colors: [
        hsvToHex(h, Math.max(8, s * 0.45), Math.min(98, v + 28)),
        hsvToHex(h, Math.max(12, s * 0.72), Math.min(95, v + 14)),
        hex,
        hsvToHex(h, Math.min(100, s * 1.08), Math.max(15, v * 0.72)),
        hsvToHex(h, Math.min(100, s * 1.15), Math.max(10, v * 0.44)),
      ],
    },
  ];
}

export function gradientToCss(gradient: GradientConfig): string {
  const sorted = [...gradient.stops].sort((a, b) => a.offset - b.offset);
  const stopsStr = sorted
    .map((s) => `${s.color} ${Math.round(s.offset * 100)}%`)
    .join(', ');
  if (gradient.type === 'radial') {
    return `radial-gradient(circle, ${stopsStr})`;
  }
  return `linear-gradient(${gradient.angle}deg, ${stopsStr})`;
}

export function createCanvasGradient(
  ctx: CanvasRenderingContext2D,
  gradient: GradientConfig,
  x: number,
  y: number,
  w: number,
  h: number
): CanvasGradient {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const sorted = [...gradient.stops].sort((a, b) => a.offset - b.offset);

  let grad: CanvasGradient;
  if (gradient.type === 'radial') {
    const r = Math.max(1, Math.hypot(w, h) / 2);
    grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  } else {
    const rad = ((gradient.angle - 90) * Math.PI) / 180;
    const len = Math.hypot(w, h) / 2;
    const dx = Math.cos(rad) * len;
    const dy = Math.sin(rad) * len;
    grad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
  }

  for (const stop of sorted) {
    grad.addColorStop(clamp(stop.offset, 0, 1), stop.color);
  }
  return grad;
}

export const DEFAULT_PALETTES: ColorPalette[] = [
  {
    id: 'pal-studio-atelier',
    name: 'Atelier Pigment',
    isBuiltIn: true,
    colors: [
      '#1C1A1D', '#3E3841', '#6E666B', '#B7AFA6', '#EAE3D8', '#FBF9F5',
      '#8B73E6', '#5A47A6', '#D46A5E', '#E3A45B', '#588B76', '#4A7399',
    ],
  },
  {
    id: 'pal-botanical-ink',
    name: 'Botanical Ink',
    isBuiltIn: true,
    colors: [
      '#18231E', '#2A4035', '#466855', '#7BA086', '#BDD1B8', '#F3EFE4',
      '#C85A3F', '#E29E51', '#DFC67A', '#8D4953', '#534D66', '#2D3A4B',
    ],
  },
  {
    id: 'pal-nocturne-oils',
    name: 'Nocturne Oils',
    isBuiltIn: true,
    colors: [
      '#0E1017', '#1C2233', '#2F3A56', '#546489', '#92A0BF', '#DCE2F0',
      '#6E56CF', '#A78BFA', '#E58E6A', '#F4C983', '#498B8B', '#B84A62',
    ],
  },
  {
    id: 'pal-portrait-warm',
    name: 'Portrait Studio',
    isBuiltIn: true,
    colors: [
      '#2B1B17', '#533027', '#864F3E', '#B8775E', '#DDA68A', '#F4D5C1',
      '#9A3E36', '#C66957', '#6E5245', '#485966', '#8DA0A6', '#F8F2EC',
    ],
  },
];

export const DEFAULT_GRADIENT: GradientConfig = {
  type: 'linear',
  angle: 135,
  stops: [
    { id: 'stop-1', offset: 0, color: '#8B73E6' },
    { id: 'stop-2', offset: 0.55, color: '#D46A5E' },
    { id: 'stop-3', offset: 1, color: '#E3A45B' },
  ],
};
// PR #032: `RGB`, `HSV`, `clamp`, `hexToRgb`
// PR #033: `rgbToHsv`, `hsvToRgb`, `hexToHsv`, `hsvToHex`
// PR #034: `ColorHarmonySet`, `computeColorHarmonies`, `gradientToCss`, `createCanvasGradient`
