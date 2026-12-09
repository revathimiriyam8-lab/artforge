import React, { useMemo, useRef, useState } from 'react';
import {
  Copy,
  FileUp,
  FolderOpen,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { ProjectMetadata } from '../types/studio';

interface ArtworkLibraryModalProps {
  open: boolean;
  projects: ProjectMetadata[];
  activeProjectId: string;
  onClose: () => void;
  onOpenProject: (id: string) => void;
  onNewProject: () => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onUpdateProjectMeta: (
    id: string,
    patch: Partial<Pick<ProjectMetadata, 'title' | 'collection' | 'notes' | 'tags'>>
  ) => void;
  onImportProjectFile: (file: File) => void;
}

function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export const ArtworkLibraryModal: React.FC<ArtworkLibraryModalProps> = ({
  open,
  projects,
  activeProjectId,
  onClose,
  onOpenProject,
  onNewProject,
  onDuplicateProject,
  onDeleteProject,
  onUpdateProjectMeta,
  onImportProjectFile,
}) => {
  const [search, setSearch] = useState('');
  const [selectedCollection, setSelectedCollection] = useState('All');
  const [editingMetaId, setEditingMetaId] = useState<string | null>(null);
  const [metaDraft, setMetaDraft] = useState({ title: '', collection: '', notes: '', tags: '' });
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const collections = useMemo(() => {
    const set = new Set<string>(['All']);
    for (const p of projects) {
      if (p.collection?.trim()) set.add(p.collection.trim());
    }
    return Array.from(set);
  }, [projects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (selectedCollection !== 'All' && p.collection !== selectedCollection) {
        return false;
      }
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.collection.toLowerCase().includes(q) ||
        p.notes.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [projects, search, selectedCollection]);

  if (!open) return null;

  const startEditMeta = (p: ProjectMetadata) => {
    setEditingMetaId(p.id);
    setMetaDraft({
      title: p.title,
      collection: p.collection,
      notes: p.notes,
      tags: p.tags.join(', '),
    });
  };

  const saveEditMeta = () => {
    if (!editingMetaId) return;
    onUpdateProjectMeta(editingMetaId, {
      title: metaDraft.title.trim() || 'Untitled Artwork',
      collection: metaDraft.collection.trim() || 'General',
      notes: metaDraft.notes.trim(),
      tags: metaDraft.tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    });
    setEditingMetaId(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-6">
      <div className="w-full max-w-5xl max-h-[86vh] flex flex-col rounded-lg bg-[#211F22] border border-[#3B373D] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#343036]">
          <div>
            <h2 className="text-base font-semibold text-[#F2EFE9] font-[var(--font-display)]">
              Artwork Library
            </h2>
            <p className="text-xs text-[#9B948D] mt-0.5">
              Local browser projects saved in IndexedDB · {projects.length} artworks
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".artforge,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportProjectFile(file);
                e.target.value = '';
              }}
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#2B282E] border border-[#3E3943] text-xs font-medium text-[#F2EFE9] hover:border-[#8B73E6] transition-colors whitespace-nowrap"
            >
              <FileUp className="w-3.5 h-3.5" />
              Import .artforge
            </button>
            <button
              onClick={() => {
                onClose();
                onNewProject();
              }}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-[#8B73E6] text-xs font-medium text-white hover:bg-[#9C87EE] transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              New Artwork
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded text-[#9B948D] hover:text-[#F2EFE9] hover:bg-[#312D34]"
              aria-label="Close Artwork Library"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 border-b border-[#302C32] bg-[#1C1A1E]">
          <div className="flex items-center gap-1 overflow-x-auto">
            {collections.map((col) => (
              <button
                key={col}
                onClick={() => setSelectedCollection(col)}
                className={`px-3 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                  selectedCollection === col
                    ? 'bg-[#2E2939] text-[#F2EFE9] border border-[#8B73E6]/60'
                    : 'text-[#9B948D] hover:text-[#F2EFE9] border border-transparent'
                }`}
              >
                {col}
              </button>
            ))}
          </div>

          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-[#827B74] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, collection, tags..."
              className="w-full pl-8 pr-3 py-1.5 rounded bg-[#151417] border border-[#3B373D] text-xs text-[#F2EFE9] placeholder:text-[#78716B] focus:outline-none focus:border-[#8B73E6]"
            />
          </div>
        </div>

        {/* Artwork Grid */}
        <div className="flex-1 overflow-y-auto p-6">
          {filtered.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <p className="text-sm text-[#B5AEA6]">No matching artworks found.</p>
              <button
                onClick={() => {
                  setSearch('');
                  setSelectedCollection('All');
                }}
                className="px-3 py-1.5 rounded bg-[#2B282E] border border-[#3E3943] text-xs text-[#F2EFE9] hover:border-[#8B73E6]"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filtered.map((proj) => {
                const isCurrent = proj.id === activeProjectId;
                const isEditing = editingMetaId === proj.id;

                return (
                  <div
                    key={proj.id}
                    className={`flex flex-col rounded-md border overflow-hidden transition-colors ${
                      isCurrent
                        ? 'bg-[#282430] border-[#8B73E6]/80'
                        : 'bg-[#1B191D] border-[#343037] hover:border-[#4D4752]'
                    }`}
                  >
                    {/* Thumbnail */}
                    <div
                      onClick={() => {
                        onOpenProject(proj.id);
                        onClose();
                      }}
                      className="relative aspect-[4/3] checkerboard-bg cursor-pointer overflow-hidden border-b border-[#322E35]"
                    >
                      {proj.thumbnailDataUrl ? (
                        <img
                          src={proj.thumbnailDataUrl}
                          alt={proj.title}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs text-[#827B74]">
                          Empty Canvas
                        </div>
                      )}
                    </div>

                    {/* Metadata */}
                    <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                      {isEditing ? (
                        <div className="space-y-2">
                          <input
                            type="text"
                            value={metaDraft.title}
                            onChange={(e) =>
                              setMetaDraft((d) => ({ ...d, title: e.target.value }))
                            }
                            placeholder="Title"
                            className="w-full bg-[#151417] border border-[#3E3943] rounded px-2 py-1 text-xs text-[#F2EFE9] focus:outline-none focus:border-[#8B73E6]"
                          />
                          <input
                            type="text"
                            value={metaDraft.collection}
                            onChange={(e) =>
                              setMetaDraft((d) => ({ ...d, collection: e.target.value }))
                            }
                            placeholder="Collection (e.g. Portraits)"
                            className="w-full bg-[#151417] border border-[#3E3943] rounded px-2 py-1 text-xs text-[#F2EFE9] focus:outline-none focus:border-[#8B73E6]"
                          />
                          <input
                            type="text"
                            value={metaDraft.tags}
                            onChange={(e) =>
                              setMetaDraft((d) => ({ ...d, tags: e.target.value }))
                            }
                            placeholder="Tags (comma-separated)"
                            className="w-full bg-[#151417] border border-[#3E3943] rounded px-2 py-1 text-xs text-[#F2EFE9] focus:outline-none focus:border-[#8B73E6]"
                          />
                          <textarea
                            rows={2}
                            value={metaDraft.notes}
                            onChange={(e) =>
                              setMetaDraft((d) => ({ ...d, notes: e.target.value }))
                            }
                            placeholder="Project notes..."
                            className="w-full bg-[#151417] border border-[#3E3943] rounded px-2 py-1 text-xs text-[#F2EFE9] focus:outline-none focus:border-[#8B73E6] resize-none"
                          />
                          <div className="flex justify-end gap-1.5">
                            <button
                              onClick={() => setEditingMetaId(null)}
                              className="px-2.5 py-1 rounded text-[11px] text-[#B5AEA6] hover:text-[#F2EFE9]"
                            >
                              Cancel
                            </button>
                            <button
                              onClick={saveEditMeta}
                              className="px-2.5 py-1 rounded bg-[#8B73E6] text-white text-[11px] font-medium hover:bg-[#9C87EE]"
                            >
                              Save Details
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="text-sm font-medium text-[#F2EFE9] truncate">
                                {proj.title}
                              </h3>
                              {isCurrent && (
                                <span className="text-[11px] text-[#A590F2] font-medium shrink-0">
                                  Active
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#9B948D] font-mono tabular-nums">
                              {proj.width}×{proj.height}px · {proj.layerCount} layers ·{' '}
                              {proj.collection}
                            </div>
                            <div className="text-[11px] text-[#7E7770]">
                              Updated {formatDate(proj.updatedAt)}
                              {proj.tags.length > 0 && ` · ${proj.tags.join(', ')}`}
                            </div>
                            {proj.notes && (
                              <p className="text-[11px] text-[#9E978F] line-clamp-2 pt-0.5">
                                {proj.notes}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center justify-between pt-2 border-t border-[#2D2A30]">
                            <button
                              onClick={() => {
                                onOpenProject(proj.id);
                                onClose();
                              }}
                              className="flex items-center gap-1.5 text-xs font-medium text-[#A590F2] hover:text-[#C5B7F8]"
                            >
                              <FolderOpen className="w-3.5 h-3.5" />
                              Open
                            </button>
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => startEditMeta(proj)}
                                className="px-2 py-1 rounded text-[11px] text-[#B5AEA6] hover:text-[#F2EFE9] hover:bg-[#2C2930]"
                              >
                                Info
                              </button>
                              <button
                                onClick={() => onDuplicateProject(proj.id)}
                                className="p-1 rounded text-[#B5AEA6] hover:text-[#F2EFE9] hover:bg-[#2C2930]"
                                title="Duplicate Project"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              {projects.length > 1 && (
                                <button
                                  onClick={() => onDeleteProject(proj.id)}
                                  className="p-1 rounded text-[#9B948D] hover:text-[#D46A5E] hover:bg-[#3A2729]"
                                  title="Delete Project"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
// PR #063: `ArtworkLibraryModal`
// PR #064: `ArtworkLibraryModal`
// PR #065: `ArtworkLibraryModal`
// PR #066: `ArtworkLibraryModal`
