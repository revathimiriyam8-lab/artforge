import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, Plus, Trash2 } from 'lucide-react';
import { ColorPalette, GradientConfig } from '../types/studio';
import {
  clamp,
  computeColorHarmonies,
  gradientToCss,
  hexToHsv,
  hexToRgb,
  hsvToHex,
  isValidHex,
  normalizeHex,
  rgbToHex,
} from '../utils/color';

interface ColorStudioPanelProps {
  primaryColor: string;
  secondaryColor: string;
  onPrimaryColorChange: (hex: string) => void;
  onSwapColors: () => void;
  recentColors: string[];
  palettes: ColorPalette[];
  onPalettesChange: (palettes: ColorPalette[]) => void;
  gradient: GradientConfig;
  onGradientChange: (gradient: GradientConfig) => void;
}

type ColorSubTab = 'wheel' | 'palettes' | 'gradient';

export const ColorStudioPanel: React.FC<ColorStudioPanelProps> = ({
  primaryColor,
  secondaryColor,
  onPrimaryColorChange,
  onSwapColors,
  recentColors,
  palettes,
  onPalettesChange,
  gradient,
  onGradientChange,
}) => {
  const [subTab, setSubTab] = useState<ColorSubTab>('wheel');
  const [hsv, setHsv] = useState(() => hexToHsv(primaryColor));
  const [hexInput, setHexInput] = useState(primaryColor);
  const [selectedPaletteId, setSelectedPaletteId] = useState(palettes[0]?.id ?? '');
  const [newPaletteName, setNewPaletteName] = useState('');
  const [showNewPaletteInput, setShowNewPaletteInput] = useState(false);
  const [selectedStopId, setSelectedStopId] = useState(gradient.stops[0]?.id ?? '');

  const wheelCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragModeRef = useRef<'ring' | 'square' | null>(null);

  // Sync external color updates (e.g. eyedropper, swap, swatch click)
  useEffect(() => {
    setHexInput(primaryColor.toUpperCase());
    const currentFromHsv = hsvToHex(hsv.h, hsv.s, hsv.v);
    if (currentFromHsv.toUpperCase() !== primaryColor.toUpperCase()) {
      setHsv(hexToHsv(primaryColor));
    }
  }, [primaryColor]);

  useEffect(() => {
    if (!palettes.some((p) => p.id === selectedPaletteId) && palettes.length > 0) {
      setSelectedPaletteId(palettes[0].id);
    }
  }, [palettes, selectedPaletteId]);

  const rgb = useMemo(() => hexToRgb(primaryColor), [primaryColor]);
  const harmonies = useMemo(() => computeColorHarmonies(primaryColor), [primaryColor]);

  // Draw HSV Color Wheel (outer hue ring + inner SV square)
  useEffect(() => {
    if (subTab !== 'wheel') return;
    const canvas = wheelCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 208;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    const cx = size / 2;
    const cy = size / 2;
    const outerR = size / 2 - 4;
    const ringWidth = 18;
    const innerR = outerR - ringWidth;

    // Draw hue ring
    for (let deg = 0; deg < 360; deg++) {
      const start = ((deg - 0.8) * Math.PI) / 180;
      const end = ((deg + 1.2) * Math.PI) / 180;
      ctx.beginPath();
      ctx.arc(cx, cy, outerR - ringWidth / 2, start, end);
      ctx.strokeStyle = `hsl(${deg}, 100%, 50%)`;
      ctx.lineWidth = ringWidth;
      ctx.stroke();
    }

    // Inner subtle ring stroke
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Draw inner Saturation/Value square inscribed in innerR
    const sqSize = Math.floor((innerR - 6) * Math.SQRT2);
    const sqX = cx - sqSize / 2;
    const sqY = cy - sqSize / 2;

    // Base hue fill
    ctx.fillStyle = `hsl(${hsv.h}, 100%, 50%)`;
    ctx.fillRect(sqX, sqY, sqSize, sqSize);

    // White horizontal gradient (saturation)
    const whiteGrad = ctx.createLinearGradient(sqX, sqY, sqX + sqSize, sqY);
    whiteGrad.addColorStop(0, '#FFFFFF');
    whiteGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = whiteGrad;
    ctx.fillRect(sqX, sqY, sqSize, sqSize);

    // Black vertical gradient (value)
    const blackGrad = ctx.createLinearGradient(sqX, sqY, sqX, sqY + sqSize);
    blackGrad.addColorStop(0, 'rgba(0,0,0,0)');
    blackGrad.addColorStop(1, '#000000');
    ctx.fillStyle = blackGrad;
    ctx.fillRect(sqX, sqY, sqSize, sqSize);

    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    ctx.strokeRect(sqX + 0.5, sqY + 0.5, sqSize - 1, sqSize - 1);

    // Hue ring handle
    const hueRad = (hsv.h * Math.PI) / 180;
    const hmx = cx + Math.cos(hueRad) * (outerR - ringWidth / 2);
    const hmy = cy + Math.sin(hueRad) * (outerR - ringWidth / 2);
    ctx.beginPath();
    ctx.arc(hmx, hmy, 7, 0, Math.PI * 2);
    ctx.fillStyle = `hsl(${hsv.h}, 100%, 50%)`;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#F2EFE9';
    ctx.stroke();

    // SV square handle
    const svx = sqX + (hsv.s / 100) * sqSize;
    const svy = sqY + (1 - hsv.v / 100) * sqSize;
    ctx.beginPath();
    ctx.arc(svx, svy, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = hsvToHex(hsv.h, hsv.s, hsv.v);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(svx, svy, 8, 0, Math.PI * 2);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.stroke();
  }, [hsv, subTab]);

  const updateWheelFromPointer = (clientX: number, clientY: number, isDown: boolean) => {
    const canvas = wheelCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const size = rect.width;
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const cx = size / 2;
    const cy = size / 2;
    const outerR = size / 2 - 4;
    const ringWidth = 18;
    const innerR = outerR - ringWidth;
    const sqSize = Math.floor((innerR - 6) * Math.SQRT2);
    const sqX = cx - sqSize / 2;
    const sqY = cy - sqSize / 2;

    if (isDown) {
      const dist = Math.hypot(x - cx, y - cy);
      if (dist >= innerR - 2 && dist <= outerR + 6) {
        dragModeRef.current = 'ring';
      } else if (x >= sqX - 6 && x <= sqX + sqSize + 6 && y >= sqY - 6 && y <= sqY + sqSize + 6) {
        dragModeRef.current = 'square';
      } else {
        dragModeRef.current = null;
        return;
      }
    }

    if (dragModeRef.current === 'ring') {
      let deg = (Math.atan2(y - cy, x - cx) * 180) / Math.PI;
      if (deg < 0) deg += 360;
      const next = { ...hsv, h: deg };
      setHsv(next);
      onPrimaryColorChange(hsvToHex(next.h, next.s, next.v));
    } else if (dragModeRef.current === 'square') {
      const s = clamp(((x - sqX) / sqSize) * 100, 0, 100);
      const v = clamp((1 - (y - sqY) / sqSize) * 100, 0, 100);
      const next = { ...hsv, s, v };
      setHsv(next);
      onPrimaryColorChange(hsvToHex(next.h, next.s, next.v));
    }
  };

  const handleRgbChange = (channel: 'r' | 'g' | 'b', val: number) => {
    const next = { ...rgb, [channel]: clamp(Math.round(val), 0, 255) };
    onPrimaryColorChange(rgbToHex(next.r, next.g, next.b));
  };

  const handleHexSubmit = (value: string) => {
    setHexInput(value);
    if (isValidHex(value)) {
      onPrimaryColorChange(normalizeHex(value));
    }
  };

  const activePalette = palettes.find((p) => p.id === selectedPaletteId) ?? palettes[0];

  const handleAddColorToPalette = (colorHex: string) => {
    if (!activePalette) return;
    const normalized = normalizeHex(colorHex);
    if (activePalette.colors.includes(normalized)) return;
    onPalettesChange(
      palettes.map((p) =>
        p.id === activePalette.id ? { ...p, colors: [...p.colors, normalized] } : p
      )
    );
  };

  const handleRemoveColorFromPalette = (colorHex: string) => {
    if (!activePalette) return;
    onPalettesChange(
      palettes.map((p) =>
        p.id === activePalette.id
          ? { ...p, colors: p.colors.filter((c) => c !== colorHex) }
          : p
      )
    );
  };

  const handleCreatePalette = () => {
    const name = newPaletteName.trim();
    if (!name) return;
    const created: ColorPalette = {
      id: `pal-${Date.now()}`,
      name,
      colors: [primaryColor],
    };
    onPalettesChange([...palettes, created]);
    setSelectedPaletteId(created.id);
    setNewPaletteName('');
    setShowNewPaletteInput(false);
  };

  const handleDeletePalette = (id: string) => {
    const remaining = palettes.filter((p) => p.id !== id);
    if (remaining.length === 0) return;
    onPalettesChange(remaining);
    setSelectedPaletteId(remaining[0].id);
  };

  const activeStop =
    gradient.stops.find((s) => s.id === selectedStopId) ?? gradient.stops[0];

  const handleAddGradientStop = () => {
    if (gradient.stops.length >= 6) return;
    const newStop = {
      id: `stop-${Date.now()}`,
      offset: 0.5,
      color: primaryColor,
    };
    onGradientChange({
      ...gradient,
      stops: [...gradient.stops, newStop],
    });
    setSelectedStopId(newStop.id);
  };

  const handleUpdateGradientStop = (
    id: string,
    patch: Partial<{ offset: number; color: string }>
  ) => {
    onGradientChange({
      ...gradient,
      stops: gradient.stops.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    });
  };

  const handleRemoveGradientStop = (id: string) => {
    if (gradient.stops.length <= 2) return;
    const next = gradient.stops.filter((s) => s.id !== id);
    onGradientChange({ ...gradient, stops: next });
    setSelectedStopId(next[0].id);
  };

  return (
    <div className="flex flex-col h-full text-xs">
      {/* Sub-navigation */}
      <div className="px-3 pt-3 pb-2 border-b border-[#343036]">
        <div className="grid grid-cols-3 gap-1 p-0.5 bg-[#19171A] rounded-md">
          {([
            ['wheel', 'Wheel'],
            ['palettes', 'Palettes'],
            ['gradient', 'Gradient'],
          ] as Array<[ColorSubTab, string]>).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setSubTab(id)}
              className={`py-1.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                subTab === id
                  ? 'bg-[#2E2A31] text-[#F2EFE9]'
                  : 'text-[#9B948D] hover:text-[#F2EFE9]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        {subTab === 'wheel' && (
          <>
            {/* Interactive Color Wheel */}
            <div className="flex flex-col items-center">
              <canvas
                ref={wheelCanvasRef}
                width={208}
                height={208}
                style={{ width: 208, height: 208 }}
                className="cursor-crosshair touch-none"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  updateWheelFromPointer(e.clientX, e.clientY, true);
                }}
                onPointerMove={(e) => {
                  if (dragModeRef.current) {
                    updateWheelFromPointer(e.clientX, e.clientY, false);
                  }
                }}
                onPointerUp={() => {
                  dragModeRef.current = null;
                }}
              />
            </div>

            {/* Primary / Secondary + HEX Input */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5">
                <div
                  className="w-8 h-8 rounded border border-[#4A454D] shrink-0"
                  style={{ backgroundColor: primaryColor }}
                  title={`Primary: ${primaryColor}`}
                />
                <button
                  onClick={onSwapColors}
                  className="p-1.5 rounded text-[#B5AEA6] hover:text-[#F2EFE9] hover:bg-[#332F35] transition-colors"
                  title="Swap Primary & Secondary Colors (X)"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                </button>
                <div
                  className="w-6 h-6 rounded border border-[#4A454D] shrink-0 cursor-pointer"
                  style={{ backgroundColor: secondaryColor }}
                  onClick={onSwapColors}
                  title={`Secondary: ${secondaryColor}`}
                />
              </div>

              <div className="flex-1 flex items-center bg-[#19171A] border border-[#3B373D] rounded px-2 py-1">
                <span className="text-[10px] text-[#827B74] mr-1.5 font-mono">HEX</span>
                <input
                  type="text"
                  value={hexInput}
                  onChange={(e) => handleHexSubmit(e.target.value)}
                  onBlur={() => setHexInput(primaryColor.toUpperCase())}
                  className="w-full bg-transparent text-[#F2EFE9] font-mono text-[11px] uppercase focus:outline-none tabular-nums"
                  maxLength={7}
                />
              </div>
            </div>

            {/* RGB Numeric & Slider Inputs */}
            <div className="space-y-2 pt-1 border-t border-[#322E34]">
              {([
                ['r', 'R', rgb.r, '#E06C75'],
                ['g', 'G', rgb.g, '#73B88C'],
                ['b', 'B', rgb.b, '#6EA3E6'],
              ] as Array<['r' | 'g' | 'b', string, number, string]>).map(
                ([ch, label, val, accent]) => (
                  <div key={ch} className="flex items-center gap-2">
                    <span
                      className="w-4 text-[11px] font-mono font-medium"
                      style={{ color: accent }}
                    >
                      {label}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={255}
                      value={val}
                      onChange={(e) => handleRgbChange(ch, Number(e.target.value))}
                      className="studio-slider flex-1"
                    />
                    <input
                      type="number"
                      min={0}
                      max={255}
                      value={val}
                      onChange={(e) => handleRgbChange(ch, Number(e.target.value))}
                      className="w-11 bg-[#19171A] border border-[#3B373D] rounded px-1.5 py-0.5 text-right font-mono text-[11px] text-[#F2EFE9] tabular-nums focus:outline-none focus:border-[#8B73E6]"
                    />
                  </div>
                )
              )}
            </div>

            {/* Recent Colors */}
            <div className="space-y-1.5 pt-2 border-t border-[#322E34]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-[#B5AEA6]">Recent Colors</span>
                <span className="text-[10px] font-mono text-[#7E7770] tabular-nums">
                  {recentColors.length}
                </span>
              </div>
              <div className="grid grid-cols-8 gap-1.5">
                {recentColors.slice(0, 16).map((c, idx) => (
                  <button
                    key={`${c}-${idx}`}
                    onClick={() => onPrimaryColorChange(c)}
                    className={`h-5 rounded-sm border transition-transform hover:scale-105 ${
                      c.toUpperCase() === primaryColor.toUpperCase()
                        ? 'border-[#F2EFE9] ring-1 ring-[#8B73E6]'
                        : 'border-[#464149]'
                    }`}
                    style={{ backgroundColor: c }}
                    title={c}
                  />
                ))}
              </div>
            </div>

            {/* Color Harmony Suggestions */}
            <div className="space-y-2.5 pt-2 border-t border-[#322E34]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-[#B5AEA6]">
                  Harmony Suggestions
                </span>
                <button
                  onClick={() => handleAddColorToPalette(primaryColor)}
                  className="text-[10px] text-[#A590F2] hover:text-[#C5B7F8] transition-colors"
                  title="Save primary color to current palette"
                >
                  + Save swatch
                </button>
              </div>
              <div className="space-y-2">
                {harmonies.map((set) => (
                  <div key={set.name} className="space-y-1">
                    <div className="text-[10px] text-[#8E8780]">{set.name}</div>
                    <div className="flex gap-1">
                      {set.colors.map((c, idx) => (
                        <button
                          key={`${set.name}-${idx}`}
                          onClick={() => onPrimaryColorChange(c)}
                          className="flex-1 h-5 rounded-sm border border-[#3E3940] hover:border-[#F2EFE9] transition-colors"
                          style={{ backgroundColor: c }}
                          title={`${set.name}: ${c}`}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {subTab === 'palettes' && (
          <div className="space-y-3">
            {/* Palette Selector */}
            <div className="flex items-center gap-1.5">
              <select
                value={activePalette?.id ?? ''}
                onChange={(e) => setSelectedPaletteId(e.target.value)}
                className="flex-1 bg-[#19171A] border border-[#3B373D] rounded px-2 py-1.5 text-[11px] text-[#F2EFE9] focus:outline-none focus:border-[#8B73E6]"
              >
                {palettes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.colors.length})
                  </option>
                ))}
              </select>
              <button
                onClick={() => setShowNewPaletteInput((v) => !v)}
                className="p-1.5 rounded bg-[#2C282F] border border-[#3E3A42] text-[#F2EFE9] hover:border-[#8B73E6] transition-colors"
                title="Create Custom Palette"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              {activePalette && !activePalette.isBuiltIn && (
                <button
                  onClick={() => handleDeletePalette(activePalette.id)}
                  className="p-1.5 rounded bg-[#2C282F] border border-[#3E3A42] text-[#D46A5E] hover:bg-[#3A2729] transition-colors"
                  title="Delete Palette"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {showNewPaletteInput && (
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newPaletteName}
                  onChange={(e) => setNewPaletteName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleCreatePalette()}
                  placeholder="Palette name..."
                  className="flex-1 bg-[#19171A] border border-[#3B373D] rounded px-2 py-1 text-[11px] text-[#F2EFE9] focus:outline-none focus:border-[#8B73E6]"
                  autoFocus
                />
                <button
                  onClick={handleCreatePalette}
                  className="px-2.5 py-1 rounded bg-[#8B73E6] text-white text-[11px] font-medium hover:bg-[#9C87EE]"
                >
                  Add
                </button>
              </div>
            )}

            {/* Add current color action */}
            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-[#B5AEA6]">
                {activePalette?.name}
              </span>
              <button
                onClick={() => handleAddColorToPalette(primaryColor)}
                className="flex items-center gap-1 px-2 py-1 rounded bg-[#2D2931] hover:bg-[#38333D] text-[#F2EFE9] text-[11px] transition-colors"
              >
                <span
                  className="w-2.5 h-2.5 rounded-sm border border-white/30"
                  style={{ backgroundColor: primaryColor }}
                />
                Add Current
              </button>
            </div>

            {/* Swatches grid */}
            {activePalette && (
              <div className="grid grid-cols-6 gap-1.5">
                {activePalette.colors.map((c) => (
                  <div key={c} className="group relative">
                    <button
                      onClick={() => onPrimaryColorChange(c)}
                      className={`w-full aspect-square rounded border transition-transform hover:scale-105 ${
                        c.toUpperCase() === primaryColor.toUpperCase()
                          ? 'border-[#F2EFE9] ring-1 ring-[#8B73E6]'
                          : 'border-[#454048]'
                      }`}
                      style={{ backgroundColor: c }}
                      title={c}
                    />
                    <button
                      onClick={() => handleRemoveColorFromPalette(c)}
                      className="hidden group-hover:flex items-center justify-center absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#19171A] border border-[#4A454D] text-[9px] text-[#E06C75]"
                      title="Remove swatch"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* All palettes compact preview */}
            <div className="pt-3 border-t border-[#322E34] space-y-2.5">
              <div className="text-[11px] font-medium text-[#B5AEA6]">All Palettes</div>
              {palettes.map((pal) => (
                <button
                  key={pal.id}
                  onClick={() => setSelectedPaletteId(pal.id)}
                  className={`w-full text-left p-2 rounded border transition-colors ${
                    pal.id === selectedPaletteId
                      ? 'bg-[#2B2730] border-[#8B73E6]/70'
                      : 'bg-[#1D1B1F] border-[#322E34] hover:border-[#49434D]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-medium text-[#F2EFE9]">{pal.name}</span>
                    <span className="text-[10px] font-mono text-[#827B74] tabular-nums">
                      {pal.colors.length}
                    </span>
                  </div>
                  <div className="flex h-3 rounded-sm overflow-hidden">
                    {pal.colors.slice(0, 12).map((c, idx) => (
                      <div key={idx} className="flex-1" style={{ backgroundColor: c }} />
                    ))}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {subTab === 'gradient' && (
          <div className="space-y-3.5">
            {/* Gradient Live Preview */}
            <div
              className="h-14 w-full rounded border border-[#464149]"
              style={{ background: gradientToCss(gradient) }}
            />

            {/* Type & Angle */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[#B5AEA6]">Type</span>
                <div className="flex gap-1 p-0.5 bg-[#19171A] rounded">
                  {(['linear', 'radial'] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => onGradientChange({ ...gradient, type: t })}
                      className={`px-2.5 py-1 rounded text-[11px] capitalize ${
                        gradient.type === t
                          ? 'bg-[#8B73E6] text-white'
                          : 'text-[#9B948D] hover:text-[#F2EFE9]'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {gradient.type === 'linear' && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[#B5AEA6]">Angle</span>
                    <span className="font-mono text-[11px] text-[#F2EFE9] tabular-nums">
                      {gradient.angle}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    value={gradient.angle}
                    onChange={(e) =>
                      onGradientChange({ ...gradient, angle: Number(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>
              )}
            </div>

            {/* Stops Management */}
            <div className="space-y-2 pt-2 border-t border-[#322E34]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-[#B5AEA6]">Color Stops</span>
                <button
                  onClick={handleAddGradientStop}
                  disabled={gradient.stops.length >= 6}
                  className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#2D2931] hover:bg-[#38333D] text-[#F2EFE9] text-[10px] disabled:opacity-40"
                >
                  <Plus className="w-3 h-3" /> Add Stop
                </button>
              </div>

              <div className="space-y-1.5">
                {[...gradient.stops]
                  .sort((a, b) => a.offset - b.offset)
                  .map((stop) => (
                    <div
                      key={stop.id}
                      onClick={() => setSelectedStopId(stop.id)}
                      className={`flex items-center gap-2 p-1.5 rounded border cursor-pointer ${
                        activeStop?.id === stop.id
                          ? 'bg-[#2C2831] border-[#8B73E6]/70'
                          : 'bg-[#1B191D] border-[#312D33] hover:border-[#46404A]'
                      }`}
                    >
                      <input
                        type="color"
                        value={stop.color}
                        onChange={(e) =>
                          handleUpdateGradientStop(stop.id, {
                            color: e.target.value.toUpperCase(),
                          })
                        }
                        className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between text-[10px] font-mono">
                          <span className="text-[#F2EFE9]">{stop.color}</span>
                          <span className="text-[#9B948D] tabular-nums">
                            {Math.round(stop.offset * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={Math.round(stop.offset * 100)}
                          onChange={(e) =>
                            handleUpdateGradientStop(stop.id, {
                              offset: Number(e.target.value) / 100,
                            })
                          }
                          className="studio-slider w-full mt-1"
                        />
                      </div>
                      {gradient.stops.length > 2 && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveGradientStop(stop.id);
                          }}
                          className="p-1 text-[#827B74] hover:text-[#D46A5E]"
                          title="Remove Stop"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  ))}
              </div>
            </div>

            <p className="text-[11px] text-[#8E8780] leading-relaxed">
              Enable <span className="text-[#F2EFE9]">Gradient Fill</span> in the Fill Bucket or Shape tool bar to paint using this gradient.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
// PR #076: `ColorStudioPanel`
// PR #077: `ColorStudioPanel`
// PR #078: `ColorStudioPanel`
// PR #079: `ColorStudioPanel`
// PR #080: `ColorStudioPanel`
// PR #081: `ColorStudioPanel`
