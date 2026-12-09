import React, { useState } from 'react';
import {
  ClipboardCopy,
  ClipboardPaste,
  Crop,
  Download,
  FilePlus2,
  FolderKanban,
  Grid3X3,
  LayoutPanelLeft,
  Maximize2,
  Minimize2,
  Move,
  Redo2,
  RotateCcw,
  RotateCw,
  Scissors,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  BrushCategory,
  BrushConfig,
  FillToolSettings,
  GridConfig,
  SelectionState,
  ShapeToolSettings,
  ToolType,
  ViewportTransform,
  WorkspaceLayout,
} from '../types/studio';

interface StudioTopBarProps {
  projectTitle: string;
  docWidth: number;
  docHeight: number;
  isDirty: boolean;
  canUndo: boolean;
  canRedo: boolean;
  tool: ToolType;
  brush: BrushConfig;
  shapeSettings: ShapeToolSettings;
  fillSettings: FillToolSettings;
  viewport: ViewportTransform;
  grid: GridConfig;
  selection: SelectionState | null;
  hasClipboard: boolean;
  layout: WorkspaceLayout;
  cursorDocPos: { x: number; y: number } | null;
  onGoHome: () => void;
  onRenameProject: (title: string) => void;
  onOpenLibrary: () => void;
  onOpenNewCanvas: () => void;
  onOpenResizeCanvas: () => void;
  onOpenExport: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onUpdateBrush: (patch: Partial<BrushConfig>) => void;
  onSelectBrushCategory: (cat: BrushCategory) => void;
  onUpdateShapeSettings: (patch: Partial<ShapeToolSettings>) => void;
  onUpdateFillSettings: (patch: Partial<FillToolSettings>) => void;
  onViewportChange: (vp: ViewportTransform) => void;
  onFitCanvas: () => void;
  onUpdateGrid: (patch: Partial<GridConfig>) => void;
  onClearGuides: () => void;
  onUpdateLayout: (patch: Partial<WorkspaceLayout>) => void;
  onCopySelection: () => void;
  onCutSelection: () => void;
  onPasteClipboard: () => void;
  onCropToSelection: () => void;
  onClearSelectionPixels: () => void;
  onDeselect: () => void;
  onStartTransform: () => void;
}

export const StudioTopBar: React.FC<StudioTopBarProps> = ({
  projectTitle,
  docWidth,
  docHeight,
  isDirty,
  canUndo,
  canRedo,
  tool,
  brush,
  shapeSettings,
  fillSettings,
  viewport,
  grid,
  selection,
  hasClipboard,
  layout,
  cursorDocPos,
  onGoHome,
  onRenameProject,
  onOpenLibrary,
  onOpenNewCanvas,
  onOpenResizeCanvas,
  onOpenExport,
  onUndo,
  onRedo,
  onUpdateBrush,
  onSelectBrushCategory,
  onUpdateShapeSettings,
  onUpdateFillSettings,
  onViewportChange,
  onFitCanvas,
  onUpdateGrid,
  onClearGuides,
  onUpdateLayout,
  onCopySelection,
  onCutSelection,
  onPasteClipboard,
  onCropToSelection,
  onClearSelectionPixels,
  onDeselect,
  onStartTransform,
}) => {
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(projectTitle);
  const [openMenu, setOpenMenu] = useState<'grid' | 'rotate' | 'layout' | null>(null);

  const commitTitle = () => {
    const trimmed = titleDraft.trim();
    if (trimmed) onRenameProject(trimmed);
    setEditingTitle(false);
  };

  return (
    <div className="shrink-0 z-30">
      {/* Primary Top Bar */}
      <header className="h-11 px-3 bg-[#211F22] border-b border-[#343036] flex items-center justify-between gap-4">
        {/* Left: Brand & Project Controls */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={onGoHome}
            className="flex items-center gap-2 pr-2 border-r border-[#343036] shrink-0 hover:opacity-90 transition-opacity cursor-pointer"
            title="Return to ArtForge Home"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              className="shrink-0"
              aria-hidden="true"
            >
              <rect x="2" y="2" width="20" height="20" rx="5" fill="#8B73E6" fillOpacity="0.18" stroke="#8B73E6" strokeWidth="1.6" />
              <path d="M7.5 16.5L11.8 6.5L16.5 16.5" stroke="#F2EFE9" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M9.3 13.2H14.6" stroke="#A590F2" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            <span className="font-[var(--font-display)] font-bold text-sm tracking-tight text-[#F2EFE9] whitespace-nowrap">
              ArtForge
            </span>
          </button>

          <button
            onClick={onOpenLibrary}
            className="flex items-center gap-1.5 px-2 py-1 rounded text-xs text-[#C5BEB6] hover:text-[#F2EFE9] hover:bg-[#2D2931] transition-colors whitespace-nowrap shrink-0"
            title="Open Artwork Library"
          >
            <FolderKanban className="w-3.5 h-3.5" />
            Library
          </button>

          <button
            onClick={onOpenNewCanvas}
            className="flex items-center gap-1.5 px-2 py-1 rounded text-xs text-[#C5BEB6] hover:text-[#F2EFE9] hover:bg-[#2D2931] transition-colors whitespace-nowrap shrink-0"
            title="Create New Artwork"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            New
          </button>

          <div className="w-px h-4 bg-[#343036] shrink-0" />

          {editingTitle ? (
            <input
              type="text"
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitTitle();
                if (e.key === 'Escape') setEditingTitle(false);
              }}
              className="bg-[#151417] border border-[#8B73E6] rounded px-2 py-0.5 text-xs text-[#F2EFE9] w-44 focus:outline-none"
              autoFocus
            />
          ) : (
            <button
              onClick={() => {
                setTitleDraft(projectTitle);
                setEditingTitle(true);
              }}
              className="text-xs font-medium text-[#F2EFE9] hover:text-[#A590F2] truncate max-w-[190px] transition-colors"
              title="Click to rename artwork"
            >
              {projectTitle}
              {isDirty ? ' *' : ''}
            </button>
          )}

          <button
            onClick={onOpenResizeCanvas}
            className="hidden lg:inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-mono text-[#9B948D] hover:text-[#F2EFE9] hover:bg-[#2D2931] tabular-nums whitespace-nowrap shrink-0"
            title="Resize Canvas Dimensions"
          >
            {docWidth}×{docHeight}
          </button>
        </div>

        {/* Right: History, View Controls, Layout & Export */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Undo / Redo */}
          <div className="flex items-center gap-0.5 pr-1.5 border-r border-[#343036]">
            <button
              onClick={onUndo}
              disabled={!canUndo}
              className="p-1.5 rounded text-[#C5BEB6] hover:text-[#F2EFE9] hover:bg-[#2E2A31] disabled:opacity-30 transition-colors"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onRedo}
              disabled={!canRedo}
              className="p-1.5 rounded text-[#C5BEB6] hover:text-[#F2EFE9] hover:bg-[#2E2A31] disabled:opacity-30 transition-colors"
              title="Redo (Ctrl+Shift+Z)"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Zoom Controls */}
          <div className="flex items-center gap-0.5 pr-1.5 border-r border-[#343036]">
            <button
              onClick={() =>
                onViewportChange({
                  ...viewport,
                  zoom: Math.max(0.1, viewport.zoom / 1.2),
                })
              }
              className="p-1.5 rounded text-[#C5BEB6] hover:text-[#F2EFE9] hover:bg-[#2E2A31]"
              title="Zoom Out (-)"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onFitCanvas}
              className="px-1.5 py-1 rounded text-[11px] font-mono text-[#F2EFE9] hover:bg-[#2E2A31] tabular-nums min-w-[46px] text-center"
              title="Fit Canvas to Viewport (0)"
            >
              {Math.round(viewport.zoom * 100)}%
            </button>
            <button
              onClick={() =>
                onViewportChange({
                  ...viewport,
                  zoom: Math.min(8, viewport.zoom * 1.2),
                })
              }
              className="p-1.5 rounded text-[#C5BEB6] hover:text-[#F2EFE9] hover:bg-[#2E2A31]"
              title="Zoom In (+)"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Canvas Rotation Popover */}
          <div className="relative">
            <button
              onClick={() => setOpenMenu(openMenu === 'rotate' ? null : 'rotate')}
              className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-mono tabular-nums transition-colors ${
                viewport.rotation !== 0 || openMenu === 'rotate'
                  ? 'bg-[#2E2939] text-[#A590F2]'
                  : 'text-[#C5BEB6] hover:text-[#F2EFE9] hover:bg-[#2E2A31]'
              }`}
              title="Canvas Rotation (Shift+Scroll)"
            >
              <RotateCw className="w-3.5 h-3.5" />
              {viewport.rotation}°
            </button>
            {openMenu === 'rotate' && (
              <div className="absolute right-0 mt-1.5 w-56 p-3 rounded-md bg-[#242226] border border-[#3E3944] shadow-xl space-y-2.5 z-50">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#F2EFE9]">Canvas Rotation</span>
                  <button
                    onClick={() => onViewportChange({ ...viewport, rotation: 0 })}
                    className="text-[11px] text-[#A590F2] hover:underline"
                  >
                    Reset 0°
                  </button>
                </div>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  value={viewport.rotation}
                  onChange={(e) =>
                    onViewportChange({ ...viewport, rotation: Number(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
                <div className="grid grid-cols-4 gap-1">
                  {[-90, -15, 15, 90].map((delta) => (
                    <button
                      key={delta}
                      onClick={() => {
                        let next = viewport.rotation + delta;
                        if (next > 180) next -= 360;
                        if (next < -180) next += 360;
                        onViewportChange({ ...viewport, rotation: next });
                      }}
                      className="py-1 rounded bg-[#1B191D] border border-[#343038] text-[10px] font-mono text-[#D8D1C9] hover:border-[#8B73E6]"
                    >
                      {delta > 0 ? `+${delta}°` : `${delta}°`}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Grid & Guides Popover */}
          <div className="relative">
            <button
              onClick={() => setOpenMenu(openMenu === 'grid' ? null : 'grid')}
              className={`p-1.5 rounded transition-colors ${
                grid.showGrid || grid.showThirds || grid.showCenter || openMenu === 'grid'
                  ? 'bg-[#2E2939] text-[#A590F2]'
                  : 'text-[#C5BEB6] hover:text-[#F2EFE9] hover:bg-[#2E2A31]'
              }`}
              title="Grid & Composition Guides"
            >
              <Grid3X3 className="w-3.5 h-3.5" />
            </button>
            {openMenu === 'grid' && (
              <div className="absolute right-0 mt-1.5 w-60 p-3 rounded-md bg-[#242226] border border-[#3E3944] shadow-xl space-y-2.5 z-50 text-xs">
                <div className="font-medium text-[#F2EFE9]">Grid & Guides</div>
                <label className="flex items-center justify-between cursor-pointer text-[#C5BEB6]">
                  <span>Show Pixel Grid</span>
                  <input
                    type="checkbox"
                    checked={grid.showGrid}
                    onChange={(e) => onUpdateGrid({ showGrid: e.target.checked })}
                    className="accent-[#8B73E6]"
                  />
                </label>
                {grid.showGrid && (
                  <div className="space-y-1 pl-1">
                    <div className="flex justify-between text-[11px] text-[#9B948D]">
                      <span>Spacing</span>
                      <span className="font-mono tabular-nums">{grid.gridSize}px</span>
                    </div>
                    <input
                      type="range"
                      min={16}
                      max={160}
                      step={8}
                      value={grid.gridSize}
                      onChange={(e) => onUpdateGrid({ gridSize: Number(e.target.value) })}
                      className="studio-slider w-full"
                    />
                    <label className="flex items-center justify-between cursor-pointer text-[11px] text-[#B5AEA6] pt-1">
                      <span>Snap Drawing to Grid</span>
                      <input
                        type="checkbox"
                        checked={grid.snapToGrid}
                        onChange={(e) => onUpdateGrid({ snapToGrid: e.target.checked })}
                        className="accent-[#8B73E6]"
                      />
                    </label>
                  </div>
                )}
                <label className="flex items-center justify-between cursor-pointer text-[#C5BEB6]">
                  <span>Rule of Thirds</span>
                  <input
                    type="checkbox"
                    checked={grid.showThirds}
                    onChange={(e) => onUpdateGrid({ showThirds: e.target.checked })}
                    className="accent-[#8B73E6]"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer text-[#C5BEB6]">
                  <span>Center Symmetry Axes</span>
                  <input
                    type="checkbox"
                    checked={grid.showCenter}
                    onChange={(e) => onUpdateGrid({ showCenter: e.target.checked })}
                    className="accent-[#8B73E6]"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer text-[#C5BEB6]">
                  <span>Rulers & Custom Guides</span>
                  <input
                    type="checkbox"
                    checked={grid.showGuides}
                    onChange={(e) => onUpdateGrid({ showGuides: e.target.checked })}
                    className="accent-[#8B73E6]"
                  />
                </label>
                <button
                  onClick={onClearGuides}
                  className="w-full py-1 rounded bg-[#1B191D] border border-[#343038] text-[11px] text-[#B5AEA6] hover:text-[#F2EFE9] hover:border-[#8B73E6]"
                >
                  Clear All Custom Guides
                </button>
              </div>
            )}
          </div>

          {/* Workspace Layout Customizer */}
          <div className="relative">
            <button
              onClick={() => setOpenMenu(openMenu === 'layout' ? null : 'layout')}
              className={`p-1.5 rounded transition-colors ${
                openMenu === 'layout'
                  ? 'bg-[#2E2939] text-[#A590F2]'
                  : 'text-[#C5BEB6] hover:text-[#F2EFE9] hover:bg-[#2E2A31]'
              }`}
              title="Customize Workspace Layout"
            >
              <LayoutPanelLeft className="w-3.5 h-3.5" />
            </button>
            {openMenu === 'layout' && (
              <div className="absolute right-0 mt-1.5 w-60 p-3 rounded-md bg-[#242226] border border-[#3E3944] shadow-xl space-y-2.5 z-50 text-xs">
                <div className="font-medium text-[#F2EFE9]">Workspace Layout</div>
                <div className="flex items-center justify-between text-[#C5BEB6]">
                  <span>Tool Rail Side</span>
                  <div className="flex gap-1 p-0.5 bg-[#18161A] rounded">
                    {(['left', 'right'] as const).map((s) => (
                      <button
                        key={s}
                        onClick={() => onUpdateLayout({ toolRailSide: s })}
                        className={`px-2 py-0.5 rounded text-[10px] capitalize ${
                          layout.toolRailSide === s
                            ? 'bg-[#8B73E6] text-white'
                            : 'text-[#9B948D]'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="flex items-center justify-between cursor-pointer text-[#C5BEB6]">
                  <span>Show Inspector Dock</span>
                  <input
                    type="checkbox"
                    checked={layout.showRightDock}
                    onChange={(e) => onUpdateLayout({ showRightDock: e.target.checked })}
                    className="accent-[#8B73E6]"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer text-[#C5BEB6]">
                  <span>Pin Layers Below Inspector</span>
                  <input
                    type="checkbox"
                    checked={layout.showLayersSplit}
                    onChange={(e) => onUpdateLayout({ showLayersSplit: e.target.checked })}
                    className="accent-[#8B73E6]"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Full-screen Drawing Mode */}
          <button
            onClick={() => onUpdateLayout({ fullScreen: !layout.fullScreen })}
            className="p-1.5 rounded text-[#C5BEB6] hover:text-[#F2EFE9] hover:bg-[#2E2A31] transition-colors"
            title="Full-Screen Drawing Mode (Tab)"
          >
            {layout.fullScreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>

          {/* Primary Action: Export */}
          <button
            onClick={onOpenExport}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#8B73E6] text-xs font-medium text-white hover:bg-[#9C87EE] transition-colors whitespace-nowrap shrink-0 ml-1"
          >
            <Download className="w-3.5 h-3.5" />
            Export
          </button>
        </div>
      </header>

      {/* Contextual Active Tool Options Strip */}
      <div className="h-9 px-3 bg-[#1B191D] border-b border-[#302C33] flex items-center justify-between gap-4 text-[11px] overflow-x-auto">
        <div className="flex items-center gap-4 shrink-0">
          {(tool === 'brush' || tool === 'eraser') && (
            <>
              <span className="font-medium text-[#F2EFE9] capitalize">
                {tool === 'eraser' ? 'Eraser' : brush.name}
              </span>

              {tool === 'brush' && (
                <div className="flex items-center gap-0.5 p-0.5 bg-[#151417] rounded border border-[#2F2B32]">
                  {(['pencil', 'ink', 'paint', 'marker'] as BrushCategory[]).map((cat) => (
                    <button
                      key={cat}
                      onClick={() => onSelectBrushCategory(cat)}
                      className={`px-2 py-0.5 rounded capitalize transition-colors ${
                        brush.category === cat
                          ? 'bg-[#2E2939] text-[#F2EFE9]'
                          : 'text-[#8E8780] hover:text-[#F2EFE9]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2">
                <span className="text-[#9B948D]">Size</span>
                <input
                  type="range"
                  min={1}
                  max={200}
                  value={Math.round(brush.size)}
                  onChange={(e) => onUpdateBrush({ size: Number(e.target.value) })}
                  className="studio-slider w-24"
                />
                <span className="font-mono text-[#F2EFE9] tabular-nums w-9">
                  {Math.round(brush.size)}px
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[#9B948D]">Opacity</span>
                <input
                  type="range"
                  min={5}
                  max={100}
                  value={Math.round(brush.opacity * 100)}
                  onChange={(e) => onUpdateBrush({ opacity: Number(e.target.value) / 100 })}
                  className="studio-slider w-20"
                />
                <span className="font-mono text-[#F2EFE9] tabular-nums w-8">
                  {Math.round(brush.opacity * 100)}%
                </span>
              </div>

              <div className="hidden md:flex items-center gap-2">
                <span className="text-[#9B948D]">Smooth</span>
                <input
                  type="range"
                  min={0}
                  max={88}
                  value={Math.round(brush.smoothing * 100)}
                  onChange={(e) => onUpdateBrush({ smoothing: Number(e.target.value) / 100 })}
                  className="studio-slider w-16"
                />
              </div>

              <button
                onClick={() => onUpdateBrush({ pressureEnabled: !brush.pressureEnabled })}
                className={`px-2 py-0.5 rounded border transition-colors ${
                  brush.pressureEnabled
                    ? 'bg-[#2E2939] border-[#8B73E6]/60 text-[#F2EFE9]'
                    : 'bg-[#171519] border-[#332F36] text-[#8E8780]'
                }`}
              >
                Pressure: {brush.pressureEnabled ? 'On' : 'Off'}
              </button>
            </>
          )}

          {(tool === 'line' || tool === 'rect' || tool === 'ellipse') && (
            <>
              <span className="font-medium text-[#F2EFE9] capitalize">
                {tool === 'rect' ? 'Rectangle' : tool} Tool
              </span>

              {tool !== 'line' && (
                <div className="flex items-center gap-0.5 p-0.5 bg-[#151417] rounded border border-[#2F2B32]">
                  {(['stroke', 'fill', 'both'] as const).map((m) => (
                    <button
                      key={m}
                      onClick={() => onUpdateShapeSettings({ mode: m })}
                      className={`px-2 py-0.5 rounded capitalize ${
                        shapeSettings.mode === m
                          ? 'bg-[#2E2939] text-[#F2EFE9]'
                          : 'text-[#8E8780] hover:text-[#F2EFE9]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2">
                <span className="text-[#9B948D]">Stroke</span>
                <input
                  type="range"
                  min={1}
                  max={64}
                  value={shapeSettings.strokeWidth}
                  onChange={(e) =>
                    onUpdateShapeSettings({ strokeWidth: Number(e.target.value) })
                  }
                  className="studio-slider w-20"
                />
                <span className="font-mono text-[#F2EFE9] tabular-nums w-8">
                  {shapeSettings.strokeWidth}px
                </span>
              </div>

              {tool === 'rect' && (
                <div className="flex items-center gap-2">
                  <span className="text-[#9B948D]">Radius</span>
                  <input
                    type="range"
                    min={0}
                    max={80}
                    value={shapeSettings.cornerRadius}
                    onChange={(e) =>
                      onUpdateShapeSettings({ cornerRadius: Number(e.target.value) })
                    }
                    className="studio-slider w-16"
                  />
                  <span className="font-mono text-[#F2EFE9] tabular-nums w-7">
                    {shapeSettings.cornerRadius}
                  </span>
                </div>
              )}

              {tool !== 'line' && (
                <button
                  onClick={() =>
                    onUpdateShapeSettings({
                      useGradientFill: !shapeSettings.useGradientFill,
                    })
                  }
                  className={`px-2 py-0.5 rounded border transition-colors ${
                    shapeSettings.useGradientFill
                      ? 'bg-[#2E2939] border-[#8B73E6]/60 text-[#F2EFE9]'
                      : 'bg-[#171519] border-[#332F36] text-[#8E8780]'
                  }`}
                >
                  Fill: {shapeSettings.useGradientFill ? 'Gradient' : 'Solid'}
                </button>
              )}

              <span className="hidden lg:inline text-[#7E7770]">
                Hold Shift for constrained proportions
              </span>
            </>
          )}

          {tool === 'fill' && (
            <>
              <span className="font-medium text-[#F2EFE9]">Fill Bucket</span>
              <div className="flex items-center gap-2">
                <span className="text-[#9B948D]">Tolerance</span>
                <input
                  type="range"
                  min={0}
                  max={90}
                  value={fillSettings.tolerance}
                  onChange={(e) =>
                    onUpdateFillSettings({ tolerance: Number(e.target.value) })
                  }
                  className="studio-slider w-24"
                />
                <span className="font-mono text-[#F2EFE9] tabular-nums w-7">
                  {fillSettings.tolerance}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[#9B948D]">Opacity</span>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={Math.round(fillSettings.opacity * 100)}
                  onChange={(e) =>
                    onUpdateFillSettings({ opacity: Number(e.target.value) / 100 })
                  }
                  className="studio-slider w-20"
                />
                <span className="font-mono text-[#F2EFE9] tabular-nums w-8">
                  {Math.round(fillSettings.opacity * 100)}%
                </span>
              </div>
              <button
                onClick={() =>
                  onUpdateFillSettings({ useGradient: !fillSettings.useGradient })
                }
                className={`px-2 py-0.5 rounded border transition-colors ${
                  fillSettings.useGradient
                    ? 'bg-[#2E2939] border-[#8B73E6]/60 text-[#F2EFE9]'
                    : 'bg-[#171519] border-[#332F36] text-[#8E8780]'
                }`}
              >
                Source: {fillSettings.useGradient ? 'Active Gradient' : 'Primary Color'}
              </button>
            </>
          )}

          {(tool === 'select-rect' || tool === 'select-lasso' || tool === 'transform') && (
            <>
              <span className="font-medium text-[#F2EFE9]">
                {tool === 'select-rect'
                  ? 'Rectangular Selection'
                  : tool === 'select-lasso'
                  ? 'Freeform Lasso'
                  : 'Transform & Move'}
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={onStartTransform}
                  className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#27242C] border border-[#3B3641] text-[#F2EFE9] hover:border-[#8B73E6]"
                  title="Move, Resize, or Rotate Selection / Layer"
                >
                  <Move className="w-3 h-3" /> Transform
                </button>
                <button
                  onClick={onCopySelection}
                  className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#27242C] border border-[#3B3641] text-[#D8D1C9] hover:border-[#8B73E6]"
                  title="Copy (Ctrl+C)"
                >
                  <ClipboardCopy className="w-3 h-3" /> Copy
                </button>
                <button
                  onClick={onCutSelection}
                  className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#27242C] border border-[#3B3641] text-[#D8D1C9] hover:border-[#8B73E6]"
                  title="Cut (Ctrl+X)"
                >
                  <Scissors className="w-3 h-3" /> Cut
                </button>
                <button
                  onClick={onPasteClipboard}
                  disabled={!hasClipboard}
                  className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#27242C] border border-[#3B3641] text-[#D8D1C9] hover:border-[#8B73E6] disabled:opacity-35"
                  title="Paste (Ctrl+V)"
                >
                  <ClipboardPaste className="w-3 h-3" /> Paste
                </button>
                {selection && (
                  <>
                    <button
                      onClick={onCropToSelection}
                      className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#2E2939] border border-[#8B73E6]/60 text-[#F2EFE9] hover:bg-[#3A3348]"
                      title="Crop Canvas to Selection Bounds"
                    >
                      <Crop className="w-3 h-3" /> Crop
                    </button>
                    <button
                      onClick={onClearSelectionPixels}
                      className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#27242C] border border-[#3B3641] text-[#D46A5E] hover:border-[#D46A5E]"
                      title="Delete Pixels in Selection (Del)"
                    >
                      <Trash2 className="w-3 h-3" /> Clear
                    </button>
                    <button
                      onClick={onDeselect}
                      className="flex items-center gap-1 px-2 py-0.5 rounded text-[#9B948D] hover:text-[#F2EFE9]"
                      title="Clear Selection (Esc / Ctrl+D)"
                    >
                      <X className="w-3 h-3" /> Deselect
                    </button>
                  </>
                )}
              </div>
            </>
          )}

          {tool === 'eyedropper' && (
            <span className="text-[#C5BEB6]">
              Click or drag anywhere on the canvas to sample composited color
            </span>
          )}

          {tool === 'hand' && (
            <div className="flex items-center gap-3 text-[#C5BEB6]">
              <span>Drag to pan · Scroll to zoom · Shift+Scroll to rotate</span>
              <button
                onClick={onFitCanvas}
                className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#27242C] border border-[#3B3641] text-[#F2EFE9] hover:border-[#8B73E6]"
              >
                <RotateCcw className="w-3 h-3" /> Reset View
              </button>
            </div>
          )}
        </div>

        {/* Right: Active Selection Quick Indicator & Cursor Coordinates */}
        <div className="flex items-center gap-3 text-[11px] font-mono text-[#8E8780] tabular-nums shrink-0">
          {selection && tool !== 'select-rect' && tool !== 'select-lasso' && tool !== 'transform' && (
            <button
              onClick={onDeselect}
              className="text-[#A590F2] hover:underline font-sans"
            >
              Selection active · Clear
            </button>
          )}
          <span>
            {cursorDocPos ? `X ${cursorDocPos.x}  Y ${cursorDocPos.y}` : `${docWidth} × ${docHeight}`}
          </span>
        </div>
      </div>

      {/* Click-outside backdrop for top bar popovers */}
      {openMenu && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setOpenMenu(null)}
        />
      )}
    </div>
  );
};
// PR #054: `StudioTopBar`
// PR #055: `StudioTopBar`
// PR #056: `StudioTopBar`
// PR #057: `StudioTopBar`
// PR #058: `StudioTopBar`
// PR #059: `StudioTopBar`
// PR #060: `StudioTopBar`
