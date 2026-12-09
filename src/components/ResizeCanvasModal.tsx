import React, { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { clamp } from '../utils/color';

interface ResizeCanvasModalProps {
  open: boolean;
  currentWidth: number;
  currentHeight: number;
  onClose: () => void;
  onResize: (width: number, height: number, mode: 'crop' | 'scale') => void;
}

export const ResizeCanvasModal: React.FC<ResizeCanvasModalProps> = ({
  open,
  currentWidth,
  currentHeight,
  onClose,
  onResize,
}) => {
  const [width, setWidth] = useState(currentWidth);
  const [height, setHeight] = useState(currentHeight);
  const [lockAspect, setLockAspect] = useState(true);
  const [mode, setMode] = useState<'crop' | 'scale'>('crop');

  useEffect(() => {
    if (open) {
      setWidth(currentWidth);
      setHeight(currentHeight);
    }
  }, [open, currentWidth, currentHeight]);

  if (!open) return null;

  const aspect = currentWidth / Math.max(1, currentHeight);

  const handleWidthChange = (nextW: number) => {
    setWidth(nextW);
    if (lockAspect && nextW > 0) {
      setHeight(Math.max(64, Math.round(nextW / aspect)));
    }
  };

  const handleHeightChange = (nextH: number) => {
    setHeight(nextH);
    if (lockAspect && nextH > 0) {
      setWidth(Math.max(64, Math.round(nextH * aspect)));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onResize(
      clamp(Math.round(width) || currentWidth, 64, 4096),
      clamp(Math.round(height) || currentHeight, 64, 4096),
      mode
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-lg bg-[#211F22] border border-[#3B373D] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#343036]">
          <h2 className="text-sm font-semibold text-[#F2EFE9] font-[var(--font-display)]">
            Resize Canvas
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
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-[#B5AEA6]">Width (px)</label>
              <input
                type="number"
                min={64}
                max={4096}
                value={width}
                onChange={(e) => handleWidthChange(Number(e.target.value))}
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
                onChange={(e) => handleHeightChange(Number(e.target.value))}
                className="w-full bg-[#161518] border border-[#3B373D] rounded px-3 py-1.5 font-mono text-[#F2EFE9] tabular-nums focus:outline-none focus:border-[#8B73E6]"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-[#C5BEB6] cursor-pointer">
            <input
              type="checkbox"
              checked={lockAspect}
              onChange={(e) => setLockAspect(e.target.checked)}
              className="accent-[#8B73E6]"
            />
            Maintain aspect ratio
          </label>

          <div className="space-y-1.5">
            <label className="block text-[#B5AEA6]">Resize Mode</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMode('crop')}
                className={`p-2.5 rounded border text-left transition-colors ${
                  mode === 'crop'
                    ? 'bg-[#2E2939] border-[#8B73E6] text-[#F2EFE9]'
                    : 'bg-[#1A181C] border-[#332F36] text-[#B5AEA6]'
                }`}
              >
                <div className="font-medium">Canvas Bounds</div>
                <div className="text-[10px] text-[#8E8780] mt-0.5">
                  Expand or crop centered around artwork
                </div>
              </button>
              <button
                type="button"
                onClick={() => setMode('scale')}
                className={`p-2.5 rounded border text-left transition-colors ${
                  mode === 'scale'
                    ? 'bg-[#2E2939] border-[#8B73E6] text-[#F2EFE9]'
                    : 'bg-[#1A181C] border-[#332F36] text-[#B5AEA6]'
                }`}
              >
                <div className="font-medium">Scale Artwork</div>
                <div className="text-[10px] text-[#8E8780] mt-0.5">
                  Resample all layers to new dimensions
                </div>
              </button>
            </div>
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
            <Check className="w-3.5 h-3.5" />
            Apply Resize
          </button>
        </div>
      </form>
    </div>
  );
};
// PR #092: `ResizeCanvasModal`
// PR #093: `ResizeCanvasModal`
