import React, { useEffect, useRef, useState } from 'react';
import { BookmarkPlus, Trash2 } from 'lucide-react';
import { BrushCategory, BrushConfig } from '../types/studio';
import { renderBrushPreview } from '../engine/brushEngine';

interface BrushStudioPanelProps {
  activeBrush: BrushConfig;
  presets: BrushConfig[];
  primaryColor: string;
  onSelectPreset: (brush: BrushConfig) => void;
  onUpdateBrush: (patch: Partial<BrushConfig>) => void;
  onSaveCustomPreset: (name: string) => void;
  onDeleteCustomPreset: (id: string) => void;
}

const CATEGORIES: Array<{ id: 'all' | BrushCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'pencil', label: 'Pencil' },
  { id: 'ink', label: 'Ink' },
  { id: 'paint', label: 'Paint' },
  { id: 'marker', label: 'Marker' },
];

export const BrushStudioPanel: React.FC<BrushStudioPanelProps> = ({
  activeBrush,
  presets,
  primaryColor,
  onSelectPreset,
  onUpdateBrush,
  onSaveCustomPreset,
  onDeleteCustomPreset,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'all' | BrushCategory>('all');
  const [savingName, setSavingName] = useState('');
  const [showSaveForm, setShowSaveForm] = useState(false);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    renderBrushPreview(canvas, activeBrush, primaryColor);
  }, [activeBrush, primaryColor]);

  const filteredPresets =
    categoryFilter === 'all'
      ? presets
      : presets.filter((b) => b.category === categoryFilter);

  const handleSave = () => {
    const trimmed = savingName.trim();
    if (!trimmed) return;
    onSaveCustomPreset(trimmed);
    setSavingName('');
    setShowSaveForm(false);
  };

  return (
    <div className="flex flex-col h-full text-xs">
      {/* Live Stroke Preview */}
      <div className="p-3 border-b border-[#343036] space-y-2">
        <div className="flex items-center justify-between">
          <div className="min-w-0">
            <div className="text-[12px] font-medium text-[#F2EFE9] truncate">
              {activeBrush.name}
            </div>
            <div className="text-[10px] text-[#8E8780] capitalize">
              {activeBrush.category} · <span className="font-mono tabular-nums">{Math.round(activeBrush.size)}px</span>
            </div>
          </div>
          <button
            onClick={() => setShowSaveForm((v) => !v)}
            className="flex items-center gap-1 px-2 py-1 rounded bg-[#2B282E] border border-[#3D3841] text-[#D8D1C9] hover:border-[#8B73E6] hover:text-[#F2EFE9] transition-colors whitespace-nowrap shrink-0"
            title="Save current settings as a custom brush preset"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            Save Preset
          </button>
        </div>

        {showSaveForm && (
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={savingName}
              onChange={(e) => setSavingName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSave()}
              placeholder="Custom brush name..."
              className="flex-1 bg-[#19171A] border border-[#3B373D] rounded px-2 py-1 text-[11px] text-[#F2EFE9] focus:outline-none focus:border-[#8B73E6]"
              autoFocus
            />
            <button
              onClick={handleSave}
              className="px-2.5 py-1 rounded bg-[#8B73E6] text-white text-[11px] font-medium hover:bg-[#9C87EE]"
            >
              Save
            </button>
          </div>
        )}

        <div className="rounded border border-[#363239] bg-[#18161A] overflow-hidden">
          <canvas
            ref={previewCanvasRef}
            width={240}
            height={56}
            className="w-full h-14 block"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        {/* Category filter + Presets */}
        <div className="space-y-2">
          <div className="grid grid-cols-5 gap-0.5 p-0.5 bg-[#19171A] rounded-md">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setCategoryFilter(cat.id)}
                className={`py-1 rounded text-[10px] font-medium transition-colors whitespace-nowrap ${
                  categoryFilter === cat.id
                    ? 'bg-[#2F2B33] text-[#F2EFE9]'
                    : 'text-[#9B948D] hover:text-[#F2EFE9]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="space-y-1 max-h-44 overflow-y-auto pr-0.5">
            {filteredPresets.map((preset) => {
              const selected = preset.id === activeBrush.id;
              return (
                <div
                  key={preset.id}
                  onClick={() => onSelectPreset(preset)}
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded border cursor-pointer transition-colors ${
                    selected
                      ? 'bg-[#2E2938] border-[#8B73E6]/75 text-[#F2EFE9]'
                      : 'bg-[#1D1B1F] border-[#312D34] text-[#C5BEB6] hover:border-[#4A444F] hover:text-[#F2EFE9]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium truncate">{preset.name}</div>
                    <div className="text-[10px] text-[#8A837C] capitalize">
                      {preset.category} · {Math.round(preset.size)}px · {Math.round(preset.opacity * 100)}%
                    </div>
                  </div>
                  {preset.isCustom && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteCustomPreset(preset.id);
                      }}
                      className="p-1 text-[#8A837C] hover:text-[#D46A5E]"
                      title="Delete custom brush"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Core Brush Parameters */}
        <div className="space-y-2.5 pt-2 border-t border-[#322E34]">
          <div className="text-[11px] font-medium text-[#B5AEA6]">Stroke & Tip</div>

          <SliderRow
            label="Size"
            value={Math.round(activeBrush.size)}
            min={1}
            max={200}
            unit="px"
            onChange={(v) => onUpdateBrush({ size: v })}
          />
          <SliderRow
            label="Opacity"
            value={Math.round(activeBrush.opacity * 100)}
            min={5}
            max={100}
            unit="%"
            onChange={(v) => onUpdateBrush({ opacity: v / 100 })}
          />
          <SliderRow
            label="Flow"
            value={Math.round(activeBrush.flow * 100)}
            min={10}
            max={100}
            unit="%"
            onChange={(v) => onUpdateBrush({ flow: v / 100 })}
          />
          <SliderRow
            label="Hardness"
            value={Math.round(activeBrush.hardness * 100)}
            min={2}
            max={100}
            unit="%"
            onChange={(v) => onUpdateBrush({ hardness: v / 100 })}
          />
          <SliderRow
            label="Spacing"
            value={Math.round(activeBrush.spacing * 100)}
            min={5}
            max={120}
            unit="%"
            onChange={(v) => onUpdateBrush({ spacing: v / 100 })}
          />
          <SliderRow
            label="Smoothing"
            value={Math.round(activeBrush.smoothing * 100)}
            min={0}
            max={88}
            unit="%"
            onChange={(v) => onUpdateBrush({ smoothing: v / 100 })}
          />
        </div>

        {/* Pressure Simulation */}
        <div className="space-y-2.5 pt-2 border-t border-[#322E34]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#B5AEA6]">
              Pressure Simulation
            </span>
            <button
              onClick={() =>
                onUpdateBrush({ pressureEnabled: !activeBrush.pressureEnabled })
              }
              className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
                activeBrush.pressureEnabled
                  ? 'bg-[#8B73E6] text-white'
                  : 'bg-[#2B282E] text-[#8E8780]'
              }`}
            >
              {activeBrush.pressureEnabled ? 'Active' : 'Off'}
            </button>
          </div>

          {activeBrush.pressureEnabled && (
            <>
              <SliderRow
                label="Size Dynamics"
                value={Math.round(activeBrush.pressureSize * 100)}
                min={0}
                max={100}
                unit="%"
                onChange={(v) => onUpdateBrush({ pressureSize: v / 100 })}
              />
              <SliderRow
                label="Opacity Dynamics"
                value={Math.round(activeBrush.pressureOpacity * 100)}
                min={0}
                max={100}
                unit="%"
                onChange={(v) => onUpdateBrush({ pressureOpacity: v / 100 })}
              />
            </>
          )}
        </div>

        {/* Shape & Grain Dynamics */}
        <div className="space-y-2.5 pt-2 border-t border-[#322E34]">
          <div className="text-[11px] font-medium text-[#B5AEA6]">Nib Geometry & Grain</div>
          <SliderRow
            label="Roundness"
            value={Math.round(activeBrush.roundness * 100)}
            min={15}
            max={100}
            unit="%"
            onChange={(v) => onUpdateBrush({ roundness: v / 100 })}
          />
          <SliderRow
            label="Angle"
            value={Math.round(activeBrush.angle)}
            min={0}
            max={180}
            unit="°"
            onChange={(v) => onUpdateBrush({ angle: v })}
          />
          <SliderRow
            label="Texture Grain"
            value={Math.round(activeBrush.texture * 100)}
            min={0}
            max={100}
            unit="%"
            onChange={(v) => onUpdateBrush({ texture: v / 100 })}
          />
          <SliderRow
            label="Scatter"
            value={Math.round(activeBrush.scatter * 100)}
            min={0}
            max={80}
            unit="%"
            onChange={(v) => onUpdateBrush({ scatter: v / 100 })}
          />
        </div>
      </div>
    </div>
  );
};

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  onChange: (value: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  unit,
  onChange,
}) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-[11px]">
      <span className="text-[#C5BEB6]">{label}</span>
      <span className="font-mono text-[#F2EFE9] tabular-nums">
        {value}
        {unit}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="studio-slider w-full"
    />
  </div>
);
// PR #067: `BrushStudioPanel`
// PR #068: `BrushStudioPanel`
// PR #069: `BrushStudioPanel`
