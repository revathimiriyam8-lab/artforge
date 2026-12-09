import React from 'react';
import { History, Redo2, RotateCcw, Save, Undo2 } from 'lucide-react';
import { HistoryEntry } from '../types/studio';

interface HistoryPanelProps {
  entries: HistoryEntry[];
  currentIndex: number; // -1 means initial state before entries[0]
  totalBytes: number;
  lastSavedAt: number | null;
  isDirty: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onJumpToIndex: (targetIndex: number) => void;
  onClearHistory: () => void;
  onSaveNow: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTime(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export const HistoryPanel: React.FC<HistoryPanelProps> = ({
  entries,
  currentIndex,
  totalBytes,
  lastSavedAt,
  isDirty,
  onUndo,
  onRedo,
  onJumpToIndex,
  onClearHistory,
  onSaveNow,
}) => {
  const canUndo = currentIndex >= 0;
  const canRedo = currentIndex < entries.length - 1;

  return (
    <div className="flex flex-col h-full text-xs">
      {/* Header Controls */}
      <div className="p-3 border-b border-[#343036] space-y-2.5">
        <div className="flex items-center gap-1.5">
          <button
            onClick={onUndo}
            disabled={!canUndo}
            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded bg-[#2A272D] border border-[#3C3840] text-[#F2EFE9] hover:border-[#8B73E6] disabled:opacity-35 transition-colors"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="w-3.5 h-3.5" />
            Undo
          </button>
          <button
            onClick={onRedo}
            disabled={!canRedo}
            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded bg-[#2A272D] border border-[#3C3840] text-[#F2EFE9] hover:border-[#8B73E6] disabled:opacity-35 transition-colors"
            title="Redo (Ctrl+Shift+Z)"
          >
            <Redo2 className="w-3.5 h-3.5" />
            Redo
          </button>
        </div>

        <div className="flex items-center justify-between text-[11px] text-[#9B948D]">
          <span className="font-mono tabular-nums">
            {entries.length} actions · {formatBytes(totalBytes)}
          </span>
          {entries.length > 0 && (
            <button
              onClick={onClearHistory}
              className="flex items-center gap-1 text-[#9B948D] hover:text-[#F2EFE9] transition-colors"
              title="Clear history buffer"
            >
              <RotateCcw className="w-3 h-3" />
              Purge
            </button>
          )}
        </div>
      </div>

      {/* Action Stack */}
      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1">
        {/* Base / Opened state */}
        <button
          onClick={() => onJumpToIndex(-1)}
          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-left border transition-colors ${
            currentIndex === -1
              ? 'bg-[#2E2939] border-[#8B73E6]/75 text-[#F2EFE9]'
              : 'bg-[#1D1B1F] border-transparent text-[#B5AEA6] hover:bg-[#262329]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <History className="w-3.5 h-3.5 text-[#8B73E6] shrink-0" />
            <span className="truncate font-medium">Canvas Baseline</span>
          </div>
          <span className="text-[10px] font-mono text-[#7E7770] shrink-0">Base</span>
        </button>

        {entries.length === 0 && (
          <div className="px-3 py-8 text-center text-[11px] text-[#7E7770] leading-relaxed">
            Paint strokes, shapes, fills, and layer edits appear here as compact delta patches.
          </div>
        )}

        {entries.map((entry, idx) => {
          const isCurrent = idx === currentIndex;
          const isFuture = idx > currentIndex;

          return (
            <button
              key={entry.id}
              onClick={() => onJumpToIndex(idx)}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded text-left border transition-colors ${
                isCurrent
                  ? 'bg-[#2E2939] border-[#8B73E6]/75 text-[#F2EFE9]'
                  : isFuture
                  ? 'bg-[#19171B] border-transparent text-[#6E6863] hover:bg-[#242127] hover:text-[#B5AEA6]'
                  : 'bg-[#1D1B1F] border-transparent text-[#C5BEB6] hover:bg-[#262329]'
              }`}
            >
              <div className="min-w-0">
                <div className="text-[11px] font-medium truncate">{entry.label}</div>
                <div className="text-[10px] font-mono text-[#7E7770] tabular-nums">
                  {formatTime(entry.timestamp)} · {formatBytes(entry.byteSize)}
                </div>
              </div>
              <span className="text-[10px] font-mono text-[#8A837C] tabular-nums shrink-0">
                #{idx + 1}
              </span>
            </button>
          );
        })}
      </div>

      {/* Autosave Footer */}
      <div className="p-3 border-t border-[#343036] bg-[#1D1B1E] flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] text-[#C5BEB6]">
            {isDirty ? 'Unsaved changes' : 'Autosaved locally'}
          </div>
          <div className="text-[10px] font-mono text-[#7E7770] tabular-nums">
            {lastSavedAt ? `Saved ${formatTime(lastSavedAt)}` : 'Not saved yet'}
          </div>
        </div>
        <button
          onClick={onSaveNow}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#2C2830] border border-[#3E3943] text-[#F2EFE9] hover:border-[#8B73E6] transition-colors whitespace-nowrap shrink-0"
          title="Save Project Locally (Ctrl+S)"
        >
          <Save className="w-3.5 h-3.5" />
          Save
        </button>
      </div>
    </div>
  );
};
// PR #084: `HistoryPanel`
// PR #085: `HistoryPanel`
