import React from 'react';
import {
  ArrowLeftRight,
  Circle,
  Eraser,
  Hand,
  Lasso,
  Minus,
  Move,
  PaintBucket,
  Paintbrush,
  Pipette,
  Square,
  SquareDashed,
} from 'lucide-react';
import { ToolType } from '../types/studio';

interface ToolRailProps {
  activeTool: ToolType;
  primaryColor: string;
  secondaryColor: string;
  side: 'left' | 'right';
  onSelectTool: (tool: ToolType) => void;
  onSwapColors: () => void;
  onOpenColorStudio: () => void;
}

const TOOL_GROUPS: Array<
  Array<{ id: ToolType; label: string; shortcut: string; icon: React.ReactNode }>
> = [
  [
    { id: 'brush', label: 'Brush', shortcut: 'B', icon: <Paintbrush className="w-4 h-4" /> },
    { id: 'eraser', label: 'Eraser', shortcut: 'E', icon: <Eraser className="w-4 h-4" /> },
    { id: 'fill', label: 'Fill Bucket', shortcut: 'G', icon: <PaintBucket className="w-4 h-4" /> },
    { id: 'eyedropper', label: 'Color Picker', shortcut: 'I', icon: <Pipette className="w-4 h-4" /> },
  ],
  [
    { id: 'line', label: 'Line', shortcut: 'L', icon: <Minus className="w-4 h-4 -rotate-45" /> },
    { id: 'rect', label: 'Rectangle', shortcut: 'R', icon: <Square className="w-4 h-4" /> },
    { id: 'ellipse', label: 'Ellipse', shortcut: 'O', icon: <Circle className="w-4 h-4" /> },
  ],
  [
    { id: 'select-rect', label: 'Rect Select', shortcut: 'M', icon: <SquareDashed className="w-4 h-4" /> },
    { id: 'select-lasso', label: 'Freeform Lasso', shortcut: 'W', icon: <Lasso className="w-4 h-4" /> },
    { id: 'transform', label: 'Transform & Move', shortcut: 'V', icon: <Move className="w-4 h-4" /> },
    { id: 'hand', label: 'Pan Canvas', shortcut: 'H / Space', icon: <Hand className="w-4 h-4" /> },
  ],
];

export const ToolRail: React.FC<ToolRailProps> = ({
  activeTool,
  primaryColor,
  secondaryColor,
  side,
  onSelectTool,
  onSwapColors,
  onOpenColorStudio,
}) => {
  return (
    <aside
      className={`w-12 shrink-0 bg-[#211F22] flex flex-col items-center justify-between py-2.5 z-20 ${
        side === 'left' ? 'border-r border-[#343036]' : 'border-l border-[#343036]'
      }`}
      aria-label="Drawing Tools"
    >
      <div className="flex flex-col items-center gap-2">
        {TOOL_GROUPS.map((group, gIdx) => (
          <React.Fragment key={gIdx}>
            {gIdx > 0 && <div className="w-6 h-px bg-[#343036]" />}
            <div className="flex flex-col items-center gap-1">
              {group.map((item) => {
                const active = activeTool === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => onSelectTool(item.id)}
                    title={`${item.label} (${item.shortcut})`}
                    aria-label={item.label}
                    className={`w-9 h-9 rounded-md flex items-center justify-center transition-colors ${
                      active
                        ? 'bg-[#8B73E6] text-white'
                        : 'text-[#B5AEA6] hover:text-[#F2EFE9] hover:bg-[#2E2A31]'
                    }`}
                  >
                    {item.icon}
                  </button>
                );
              })}
            </div>
          </React.Fragment>
        ))}
      </div>

      {/* Primary & Secondary Color Swatch Pair */}
      <div className="flex flex-col items-center gap-1.5 pt-2 border-t border-[#343036]">
        <div className="relative w-8 h-8">
          <button
            onClick={onSwapColors}
            title={`Secondary: ${secondaryColor} (Click to swap)`}
            className="absolute bottom-0 right-0 w-5 h-5 rounded-sm border border-[#524C56] shadow-sm"
            style={{ backgroundColor: secondaryColor }}
          />
          <button
            onClick={onOpenColorStudio}
            title={`Primary: ${primaryColor} (Open Color Studio)`}
            className="absolute top-0 left-0 w-6 h-6 rounded-sm border-2 border-[#F2EFE9] shadow-md"
            style={{ backgroundColor: primaryColor }}
          />
        </div>
        <button
          onClick={onSwapColors}
          title="Swap Colors (X)"
          className="p-1 rounded text-[#9B948D] hover:text-[#F2EFE9] hover:bg-[#2E2A31]"
        >
          <ArrowLeftRight className="w-3 h-3" />
        </button>
      </div>
    </aside>
  );
};
// PR #061: `ToolRail`
// PR #062: `ToolRail`
