import React, { useState } from 'react';
import { Download, FileCode2, FileImage, Layers, X } from 'lucide-react';

export type ExportFormat = 'png' | 'jpeg' | 'svg' | 'artforge';

interface ExportModalProps {
  open: boolean;
  projectTitle: string;
  docWidth: number;
  docHeight: number;
  hasTransparentBg: boolean;
  onClose: () => void;
  onExport: (options: {
    format: ExportFormat;
    quality: number;
    transparentBackground: boolean;
    filename: string;
  }) => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  projectTitle,
  docWidth,
  docHeight,
  hasTransparentBg,
  onClose,
  onExport,
}) => {
  const [format, setFormat] = useState<ExportFormat>('png');
  const [quality, setQuality] = useState(92);
  const [transparentBackground, setTransparentBackground] = useState(hasTransparentBg);
  const [filename, setFilename] = useState(
    projectTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'artwork'
  );

  if (!open) return null;

  const formats: Array<{
    id: ExportFormat;
    title: string;
    desc: string;
    ext: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'png',
      title: 'PNG Image',
      desc: 'Lossless raster with full alpha transparency',
      ext: '.png',
      icon: <FileImage className="w-4 h-4" />,
    },
    {
      id: 'jpeg',
      title: 'JPEG Image',
      desc: 'Compact flattened image with adjustable quality',
      ext: '.jpg',
      icon: <FileImage className="w-4 h-4" />,
    },
    {
      id: 'svg',
      title: 'SVG Vector',
      desc: 'Scalable vector paths for shapes & smooth ink layers',
      ext: '.svg',
      icon: <FileCode2 className="w-4 h-4" />,
    },
    {
      id: 'artforge',
      title: 'Layered Project',
      desc: 'Lossless local .artforge archive with all layers & groups',
      ext: '.artforge',
      icon: <Layers className="w-4 h-4" />,
    },
  ];

  const handleTriggerExport = () => {
    onExport({
      format,
      quality: quality / 100,
      transparentBackground: format === 'jpeg' ? false : transparentBackground,
      filename: filename.trim() || 'artwork',
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg rounded-lg bg-[#211F22] border border-[#3B373D] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#343036]">
          <div>
            <h2 className="text-sm font-semibold text-[#F2EFE9] font-[var(--font-display)]">
              Export Artwork
            </h2>
            <p className="text-xs text-[#9B948D] font-mono tabular-nums mt-0.5">
              {docWidth} × {docHeight} px
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded text-[#9B948D] hover:text-[#F2EFE9] hover:bg-[#312D34]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Format choices */}
          <div className="grid grid-cols-2 gap-2.5">
            {formats.map((f) => {
              const selected = format === f.id;
              return (
                <button
                  key={f.id}
                  onClick={() => setFormat(f.id)}
                  className={`text-left p-3 rounded border transition-colors ${
                    selected
                      ? 'bg-[#2E2939] border-[#8B73E6]'
                      : 'bg-[#1A181C] border-[#332F36] hover:border-[#4C4652]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[#F2EFE9] mb-1">
                    <div className="flex items-center gap-1.5 text-xs font-medium">
                      <span className={selected ? 'text-[#A590F2]' : 'text-[#9B948D]'}>
                        {f.icon}
                      </span>
                      {f.title}
                    </div>
                    <span className="text-[10px] font-mono text-[#827B74]">{f.ext}</span>
                  </div>
                  <p className="text-[11px] text-[#9B948D] leading-snug">{f.desc}</p>
                </button>
              );
            })}
          </div>

          {/* Filename */}
          <div className="space-y-1.5">
            <label className="block text-xs text-[#B5AEA6]">File Name</label>
            <div className="flex items-center bg-[#161518] border border-[#3B373D] rounded px-3 py-1.5 focus-within:border-[#8B73E6]">
              <input
                type="text"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                className="flex-1 bg-transparent text-xs text-[#F2EFE9] focus:outline-none"
              />
              <span className="text-xs font-mono text-[#827B74]">
                {formats.find((f) => f.id === format)?.ext}
              </span>
            </div>
          </div>

          {/* Format-specific options */}
          {(format === 'png' || format === 'svg') && (
            <label className="flex items-center justify-between p-3 rounded bg-[#1A181C] border border-[#322E35] cursor-pointer">
              <div>
                <div className="text-xs font-medium text-[#F2EFE9]">
                  Transparent Background
                </div>
                <div className="text-[11px] text-[#8E8780]">
                  Omit canvas backdrop color during export
                </div>
              </div>
              <input
                type="checkbox"
                checked={transparentBackground}
                onChange={(e) => setTransparentBackground(e.target.checked)}
                className="w-4 h-4 accent-[#8B73E6] cursor-pointer"
              />
            </label>
          )}

          {format === 'jpeg' && (
            <div className="space-y-1.5 p-3 rounded bg-[#1A181C] border border-[#322E35]">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#B5AEA6]">JPEG Quality</span>
                <span className="font-mono text-[#F2EFE9] tabular-nums">{quality}%</span>
              </div>
              <input
                type="range"
                min={40}
                max={100}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="studio-slider w-full"
              />
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[#343036] bg-[#1B191D]">
          <button
            onClick={onClose}
            className="px-3.5 py-1.5 rounded text-xs text-[#C5BEB6] hover:text-[#F2EFE9] hover:bg-[#2E2A31]"
          >
            Cancel
          </button>
          <button
            onClick={handleTriggerExport}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded bg-[#8B73E6] text-xs font-medium text-white hover:bg-[#9C87EE] transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Export File
          </button>
        </div>
      </div>
    </div>
  );
};
// PR #082: `ExportFormat`
// PR #083: `ExportModal`
