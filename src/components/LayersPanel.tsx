import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Folder,
  FolderPlus,
  Layers,
  Lock,
  Merge,
  Plus,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  BackgroundConfig,
  BLEND_MODE_OPTIONS,
  BlendMode,
  LayerNode,
} from '../types/studio';

interface LayersPanelProps {
  layers: LayerNode[];
  activeLayerId: string | null;
  layerCanvases: Map<string, HTMLCanvasElement>;
  thumbnailTick: number;
  background: BackgroundConfig;
  onSelectLayer: (id: string) => void;
  onAddLayer: () => void;
  onAddGroup: () => void;
  onDeleteLayer: (id: string) => void;
  onDuplicateLayer: (id: string) => void;
  onMergeDown: (id: string) => void;
  onRenameLayer: (id: string, name: string) => void;
  onToggleVisibility: (id: string) => void;
  onToggleLock: (id: string) => void;
  onToggleGroupExpand: (id: string) => void;
  onChangeOpacity: (id: string, opacity: number) => void;
  onChangeBlendMode: (id: string, blendMode: BlendMode) => void;
  onMoveLayer: (id: string, direction: 'up' | 'down') => void;
  onReorderLayer: (sourceId: string, targetId: string) => void;
  onToggleLayerGroupMembership: (layerId: string, groupId: string | null) => void;
  onChangeBackground: (bg: BackgroundConfig) => void;
}

const LayerThumbnail: React.FC<{
  canvas?: HTMLCanvasElement;
  tick: number;
}> = ({ canvas, tick }) => {
  const thumbRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const el = thumbRef.current;
    if (!el) return;
    const ctx = el.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, el.width, el.height);
    if (!canvas) return;
    const scale = Math.min(el.width / canvas.width, el.height / canvas.height);
    const dw = canvas.width * scale;
    const dh = canvas.height * scale;
    const dx = (el.width - dw) / 2;
    const dy = (el.height - dh) / 2;
    ctx.drawImage(canvas, dx, dy, dw, dh);
  }, [canvas, tick]);

  return (
    <canvas
      ref={thumbRef}
      width={36}
      height={26}
      className="w-9 h-[26px] rounded-sm border border-[#454048] checkerboard-sm shrink-0"
    />
  );
};

export const LayersPanel: React.FC<LayersPanelProps> = ({
  layers,
  activeLayerId,
  layerCanvases,
  thumbnailTick,
  background,
  onSelectLayer,
  onAddLayer,
  onAddGroup,
  onDeleteLayer,
  onDuplicateLayer,
  onMergeDown,
  onRenameLayer,
  onToggleVisibility,
  onToggleLock,
  onToggleGroupExpand,
  onChangeOpacity,
  onChangeBlendMode,
  onMoveLayer,
  onReorderLayer,
  onToggleLayerGroupMembership,
  onChangeBackground,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const activeNode = layers.find((l) => l.id === activeLayerId) ?? null;
  const groups = layers.filter((l) => l.type === 'group');
  const layerMap = new Map(layers.map((l) => [l.id, l]));

  const isHiddenByCollapsedParent = (node: LayerNode): boolean => {
    let pid = node.parentId;
    while (pid) {
      const parent = layerMap.get(pid);
      if (!parent) break;
      if (parent.expanded === false) return true;
      pid = parent.parentId;
    }
    return false;
  };

  const commitRename = () => {
    if (editingId && editingValue.trim()) {
      onRenameLayer(editingId, editingValue.trim());
    }
    setEditingId(null);
  };

  const rasterLayersCount = layers.filter((l) => l.type === 'layer').length;

  return (
    <div className="flex flex-col h-full text-xs">
      {/* Top Layer Properties */}
      <div className="p-3 border-b border-[#343036] space-y-2.5">
        <div className="flex items-center gap-1.5">
          <select
            value={activeNode?.blendMode ?? 'source-over'}
            disabled={!activeNode || activeNode.type === 'group'}
            onChange={(e) =>
              activeNode && onChangeBlendMode(activeNode.id, e.target.value as BlendMode)
            }
            className="flex-1 bg-[#19171A] border border-[#3B373D] rounded px-2 py-1 text-[11px] text-[#F2EFE9] focus:outline-none focus:border-[#8B73E6] disabled:opacity-40"
            title="Blend Mode"
          >
            {BLEND_MODE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            onClick={onAddLayer}
            className="p-1.5 rounded bg-[#8B73E6] text-white hover:bg-[#9C87EE] transition-colors"
            title="New Layer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onAddGroup}
            className="p-1.5 rounded bg-[#2B282E] border border-[#3E3942] text-[#D8D1C9] hover:border-[#8B73E6] transition-colors"
            title="New Layer Group"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Opacity slider for active layer/group */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[#B5AEA6]">Opacity</span>
            <span className="font-mono text-[#F2EFE9] tabular-nums">
              {activeNode ? Math.round(activeNode.opacity * 100) : 100}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            disabled={!activeNode}
            value={activeNode ? Math.round(activeNode.opacity * 100) : 100}
            onChange={(e) =>
              activeNode && onChangeOpacity(activeNode.id, Number(e.target.value) / 100)
            }
            className="studio-slider w-full disabled:opacity-40"
          />
        </div>

        {/* Layer Action Toolbar */}
        <div className="flex items-center justify-between pt-1">
          <div className="flex items-center gap-1">
            <button
              onClick={() => activeNode && onMoveLayer(activeNode.id, 'up')}
              disabled={!activeNode}
              className="p-1 rounded text-[#B5AEA6] hover:text-[#F2EFE9] hover:bg-[#332F36] disabled:opacity-35"
              title="Move Layer Up"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => activeNode && onMoveLayer(activeNode.id, 'down')}
              disabled={!activeNode}
              className="p-1 rounded text-[#B5AEA6] hover:text-[#F2EFE9] hover:bg-[#332F36] disabled:opacity-35"
              title="Move Layer Down"
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => activeNode && onDuplicateLayer(activeNode.id)}
              disabled={!activeNode || activeNode.type !== 'layer'}
              className="p-1 rounded text-[#B5AEA6] hover:text-[#F2EFE9] hover:bg-[#332F36] disabled:opacity-35"
              title="Duplicate Layer"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => activeNode && onMergeDown(activeNode.id)}
              disabled={!activeNode || activeNode.type !== 'layer' || rasterLayersCount < 2}
              className="p-1 rounded text-[#B5AEA6] hover:text-[#F2EFE9] hover:bg-[#332F36] disabled:opacity-35"
              title="Merge Down"
            >
              <Merge className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1">
            {activeNode && activeNode.type === 'layer' && groups.length > 0 && (
              <select
                value={activeNode.parentId ?? ''}
                onChange={(e) =>
                  onToggleLayerGroupMembership(
                    activeNode.id,
                    e.target.value || null
                  )
                }
                className="bg-[#19171A] border border-[#3B373D] rounded px-1.5 py-0.5 text-[10px] text-[#C5BEB6] max-w-[96px] truncate focus:outline-none"
                title="Assign layer to group"
              >
                <option value="">No Group</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            )}
            <button
              onClick={() => activeNode && onDeleteLayer(activeNode.id)}
              disabled={
                !activeNode ||
                (activeNode.type === 'layer' && rasterLayersCount <= 1)
              }
              className="p-1 rounded text-[#B5AEA6] hover:text-[#D46A5E] hover:bg-[#38272A] disabled:opacity-35"
              title="Delete Layer or Group"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Layer Stack */}
      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1">
        {layers.map((node) => {
          if (isHiddenByCollapsedParent(node)) return null;
          const isActive = node.id === activeLayerId;
          const isChild = node.parentId !== null;
          const isDragOver = dragOverId === node.id && draggedId !== node.id;

          return (
            <div
              key={node.id}
              draggable
              onDragStart={() => setDraggedId(node.id)}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverId(node.id);
              }}
              onDragLeave={() => setDragOverId(null)}
              onDrop={(e) => {
                e.preventDefault();
                if (draggedId && draggedId !== node.id) {
                  onReorderLayer(draggedId, node.id);
                }
                setDraggedId(null);
                setDragOverId(null);
              }}
              onDragEnd={() => {
                setDraggedId(null);
                setDragOverId(null);
              }}
              onClick={() => onSelectLayer(node.id)}
              className={`flex items-center gap-1.5 px-2 py-1.5 rounded border transition-colors cursor-pointer ${
                isChild ? 'ml-4' : ''
              } ${
                isActive
                  ? 'bg-[#2E2939] border-[#8B73E6]/75'
                  : 'bg-[#1D1B1F] border-transparent hover:bg-[#262329] hover:border-[#37333A]'
              } ${isDragOver ? 'border-t-2 border-t-[#A590F2]' : ''}`}
            >
              {/* Visibility toggle */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleVisibility(node.id);
                }}
                className={`p-0.5 rounded transition-colors ${
                  node.visible ? 'text-[#D8D1C9] hover:text-white' : 'text-[#625C57]'
                }`}
                title={node.visible ? 'Hide layer' : 'Show layer'}
              >
                {node.visible ? (
                  <Eye className="w-3.5 h-3.5" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5" />
                )}
              </button>

              {/* Group Chevron or Layer Thumbnail */}
              {node.type === 'group' ? (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleGroupExpand(node.id);
                    }}
                    className="p-0.5 text-[#9B948D] hover:text-[#F2EFE9]"
                  >
                    {node.expanded === false ? (
                      <ChevronRight className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <Folder className="w-4 h-4 text-[#A590F2]" />
                </div>
              ) : (
                <LayerThumbnail
                  canvas={layerCanvases.get(node.id)}
                  tick={thumbnailTick}
                />
              )}

              {/* Name & Blend/Opacity */}
              <div className="flex-1 min-w-0">
                {editingId === node.id ? (
                  <input
                    type="text"
                    value={editingValue}
                    onChange={(e) => setEditingValue(e.target.value)}
                    onBlur={commitRename}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename();
                      if (e.key === 'Escape') setEditingId(null);
                    }}
                    onClick={(e) => e.stopPropagation()}
                    className="w-full bg-[#151317] border border-[#8B73E6] rounded px-1.5 py-0.5 text-[11px] text-[#F2EFE9] focus:outline-none"
                    autoFocus
                  />
                ) : (
                  <div
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      setEditingId(node.id);
                      setEditingValue(node.name);
                    }}
                    className={`text-[11px] font-medium truncate ${
                      node.visible ? 'text-[#F2EFE9]' : 'text-[#7C756E]'
                    }`}
                    title="Double-click to rename"
                  >
                    {node.name}
                  </div>
                )}
                <div className="text-[10px] text-[#8A837C] truncate font-mono tabular-nums">
                  {node.type === 'group'
                    ? `Group · ${Math.round(node.opacity * 100)}%`
                    : `${
                        BLEND_MODE_OPTIONS.find((b) => b.value === node.blendMode)?.label ??
                        'Normal'
                      } · ${Math.round(node.opacity * 100)}%`}
                </div>
              </div>

              {/* Lock toggle */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleLock(node.id);
                }}
                className={`p-0.5 rounded transition-colors ${
                  node.locked
                    ? 'text-[#E3A45B]'
                    : 'text-[#635D58] hover:text-[#B5AEA6]'
                }`}
                title={node.locked ? 'Unlock layer' : 'Lock layer'}
              >
                {node.locked ? (
                  <Lock className="w-3 h-3" />
                ) : (
                  <Unlock className="w-3 h-3" />
                )}
              </button>
            </div>
          );
        })}
      </div>

      {/* Canvas Background Config */}
      <div className="p-3 border-t border-[#343036] bg-[#1D1B1E] space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#B5AEA6]">
            <Layers className="w-3.5 h-3.5 text-[#8B73E6]" />
            Canvas Background
          </div>
          {background.type !== 'transparent' && (
            <input
              type="color"
              value={background.color}
              onChange={(e) =>
                onChangeBackground({
                  ...background,
                  color: e.target.value.toUpperCase(),
                })
              }
              className="w-6 h-5 rounded border border-[#49434D] bg-transparent cursor-pointer"
              title="Background Color"
            />
          )}
        </div>

        <div className="grid grid-cols-3 gap-1 p-0.5 bg-[#151316] rounded">
          {([
            ['solid', 'Solid', '#FFFFFF'],
            ['paper', 'Paper', '#F4EFE6'],
            ['transparent', 'None', '#000000'],
          ] as const).map(([type, label, defaultColor]) => (
            <button
              key={type}
              onClick={() =>
                onChangeBackground({
                  type,
                  color:
                    type === 'paper'
                      ? '#F4EFE6'
                      : background.type === 'transparent'
                      ? defaultColor
                      : background.color,
                })
              }
              className={`py-1 rounded text-[10px] font-medium transition-colors ${
                background.type === type
                  ? 'bg-[#2E2A32] text-[#F2EFE9]'
                  : 'text-[#8E8780] hover:text-[#F2EFE9]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
// PR #086: `LayersPanel`
// PR #087: `LayersPanel`
// PR #088: `LayersPanel`
// PR #089: `LayersPanel`
