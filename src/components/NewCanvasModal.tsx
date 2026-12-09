import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { BackgroundConfig } from '../types/studio';
import { clamp } from '../utils/color';

interface NewCanvasModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (config: {
    title: string;
    collection: string;
    width: number;
    height: number;
    background: BackgroundConfig;
  }) => void;
}

const CANVAS_PRESETS = [
  { name: 'Illustration 4:3', width: 1600, height: 1200 },
  { name: 'Widescreen HD', width: 1920, height: 1080 },
  { name: 'Square Study', width: 1400, height: 1400 },
  { name: 'Portrait Poster', width: 1200, height: 1600 },
  { name: 'Sketchbook', width: 1280, height: 960 },
  { name: 'Pixel Icon', width: 512, height: 512 },
];

export const NewCanvasModal: React.FC<NewCanvasModalProps> = ({
  open,
  onClose,
  onCreate,
}) => {
  const [title, setTitle] = useState('Untitled Artwork');
  const [collection, setCollection] = useState('Illustrations');
  const [width, setWidth] = useState(1600);
  const [height, setHeight] = useState(1200);
  const [bgType, setBgType] = useState<BackgroundConfig['type']>('paper');
  const [bgColor, setBgColor] = useState('#F4EFE6');

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onCreate({
      title: title.trim() || 'Untitled Artwork',
      collection: collection.trim() || 'General',
      width: clamp(Math.round(width) || 1280, 64, 4096),
      height: clamp(Math.round(height) || 960, 64, 4096),
      background: {
        type: bgType,
        color: bgColor,
      },
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-lg bg-[#211F22] border border-[#3B373D] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#343036]">
          <h2 className="text-sm font-semibold text-[#F2EFE9] font-[var(--font-display)]">
            New Artwork Canvas
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-[#9B948D] hover:text-[#F2EFE9] hover:bg-[#312D34]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {/* Title & Collection */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-[#B5AEA6]">Artwork Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full bg-[#161518] border border-[#3B373D] rounded px-3 py-1.5 text-[#F2EFE9] focus:outline-none focus:border-[#8B73E6]"
                autoFocus
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[#B5AEA6]">Collection</label>
              <input
                type="text"
                value={collection}
                onChange={(e) => setCollection(e.target.value)}
                className="w-full bg-[#161518] border border-[#3B373D] rounded px-3 py-1.5 text-[#F2EFE9] focus:outline-none focus:border-[#8B73E6]"
              />
            </div>
          </div>

          {/* Dimension Presets */}
          <div className="space-y-1.5">
            <label className="block text-[#B5AEA6]">Canvas Presets</label>
            <div className="grid grid-cols-3 gap-2">
              {CANVAS_PRESETS.map((p) => {
                const active = p.width === width && p.height === height;
                return (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => {
                      setWidth(p.width);
                      setHeight(p.height);
                    }}
                    className={`p-2 rounded border text-left transition-colors ${
                      active
                        ? 'bg-[#2E2939] border-[#8B73E6] text-[#F2EFE9]'
                        : 'bg-[#1A181C] border-[#332F36] text-[#C5BEB6] hover:border-[#4B4551]'
                    }`}
                  >
                    <div className="text-[11px] font-medium truncate">{p.name}</div>
                    <div className="text-[10px] font-mono text-[#8A837C] tabular-nums">
                      {p.width} × {p.height}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Dimensions */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-[#B5AEA6]">Width (px)</label>
              <input
                type="number"
                min={64}
                max={4096}
                value={width}
                onChange={(e) => setWidth(Number(e.target.value))}
                className="w-full bg-[#161518] border border-[#3B373D] rounded px-3 py-1.5 font-mono text-[#F2EFE9] tabular-nums focus:outline-none focus:border-[#8B73E6]"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[#B5AEA6]">Height (px)</label>
              <input
                type="number"
                min={64}
                max={4096}
                value={height}
                onChange={(e) => setHeight(Number(e.target.value))}
                className="w-full bg-[#161518] border border-[#3B373D] rounded px-3 py-1.5 font-mono text-[#F2EFE9] tabular-nums focus:outline-none focus:border-[#8B73E6]"
              />
            </div>
          </div>

          {/* Background Configuration */}
          <div className="space-y-2">
            <label className="block text-[#B5AEA6]">Background Surface</label>
            <div className="grid grid-cols-3 gap-2">
              {([
                ['paper', 'Warm Paper', '#F4EFE6'],
                ['solid', 'Solid Color', '#FFFFFF'],
                ['transparent', 'Transparent', '#000000'],
              ] as const).map(([type, label, defaultCol]) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => {
                    setBgType(type);
                    if (type !== 'transparent') setBgColor(defaultCol);
                  }}
                  className={`py-2 px-2.5 rounded border text-center font-medium transition-colors ${
                    bgType === type
                      ? 'bg-[#2E2939] border-[#8B73E6] text-[#F2EFE9]'
                      : 'bg-[#1A181C] border-[#332F36] text-[#B5AEA6] hover:border-[#4B4551]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {bgType !== 'transparent' && (
              <div className="flex items-center justify-between pt-1">
                <span className="text-[#9B948D]">Surface Color</span>
                <div className="flex items-center gap-2">
                  {['#F4EFE6', '#FFFFFF', '#1C1B1E', '#232730'].map((swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() => setBgColor(swatch)}
                      className={`w-5 h-5 rounded border ${
                        bgColor.toUpperCase() === swatch
                          ? 'border-[#8B73E6] ring-1 ring-[#8B73E6]'
                          : 'border-[#4B4551]'
                      }`}
                      style={{ backgroundColor: swatch }}
                    />
                  ))}
                  <input
                    type="color"
                    value={bgColor}
                    onChange={(e) => setBgColor(e.target.value.toUpperCase())}
                    className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[#343036] bg-[#1B191D]">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded text-xs text-[#C5BEB6] hover:text-[#F2EFE9] hover:bg-[#2E2A31]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="flex items-center gap-1.5 px-4 py-1.5 rounded bg-[#8B73E6] text-xs font-medium text-white hover:bg-[#9C87EE] transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Create Canvas
          </button>
        </div>
      </form>
    </div>
  );
};
// PR #090: `NewCanvasModal`
// PR #091: `NewCanvasModal`
