import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Brush,
  Eraser,
  Hand,
  History as HistoryIcon,
  Layers as LayersIcon,
  Minimize2,
  Palette,
  Redo2,
  Undo2,
} from 'lucide-react';
import {
  BackgroundConfig,
  BlendMode,
  BrushCategory,
  BrushConfig,
  ColorPalette,
  DockTab,
  FillToolSettings,
  FloatingTransform,
  GradientConfig,
  GridConfig,
  GuideLine,
  HistoryEntry,
  LayerNode,
  ProjectMetadata,
  SelectionState,
  SerializedProject,
  ShapeToolSettings,
  ToolType,
  VectorPrimitive,
  ViewportTransform,
  WorkspaceLayout,
} from './types/studio';
import { DEFAULT_GRADIENT, DEFAULT_PALETTES, clamp, normalizeHex } from './utils/color';
import { DEFAULT_BRUSH_PRESETS } from './engine/brushEngine';
import {
  applySelectionClip,
  cloneCanvas,
  compositeDocument,
  createOffscreenCanvas,
  exportDocumentToSvg,
  getEffectiveLayerProps,
  getSelectionBounds,
} from './engine/canvasOps';
import {
  DEFAULT_GRID_CONFIG,
  createStarterArtworkDusk,
  createStarterArtworkPaper,
  deleteProjectFromDb,
  getLastProjectId,
  hydrateProjectCanvases,
  listProjectsFromDb,
  loadCustomBrushes,
  loadProjectFromDb,
  loadRecentColors,
  loadSavedPalettes,
  loadWorkspaceLayout,
  saveCustomBrushes,
  savePalettes,
  saveProjectToDb,
  saveRecentColors,
  saveWorkspaceLayout,
  serializeCurrentProject,
} from './storage/projectStorage';
import { StudioTopBar } from './components/StudioTopBar';
import { ToolRail } from './components/ToolRail';
import { CanvasViewport } from './components/CanvasViewport';
import { ColorStudioPanel } from './components/ColorStudioPanel';
import { BrushStudioPanel } from './components/BrushStudioPanel';
import { LayersPanel } from './components/LayersPanel';
import { HistoryPanel } from './components/HistoryPanel';
import { ArtworkLibraryModal } from './components/ArtworkLibraryModal';
import { NewCanvasModal } from './components/NewCanvasModal';
import { ExportFormat, ExportModal } from './components/ExportModal';
import { ResizeCanvasModal } from './components/ResizeCanvasModal';
import { SitePage, SitePages } from './components/SitePages';

const MAX_HISTORY_STEPS = 50;
const MAX_HISTORY_BYTES = 48 * 1024 * 1024;

const DEFAULT_LAYOUT: WorkspaceLayout = {
  toolRailSide: 'left',
  showRightDock: true,
  activeRightTab: 'color',
  showLayersSplit: true,
  fullScreen: false,
};

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const [sitePage, setSitePage] = useState<SitePage>('home');
  const [projectMeta, setProjectMeta] = useState<ProjectMetadata>({
    id: 'proj-loading',
    title: 'Loading Studio...',
    collection: 'Illustrations',
    tags: [],
    notes: '',
    width: 1440,
    height: 960,
    background: { type: 'paper', color: '#F4EFE6' },
    layerCount: 1,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    thumbnailDataUrl: '',
  });
  const [projectsList, setProjectsList] = useState<ProjectMetadata[]>([]);
  const [layers, setLayers] = useState<LayerNode[]>([]);
  const [activeLayerId, setActiveLayerId] = useState<string | null>(null);
  const layerCanvasesRef = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const vectorsRef = useRef<Record<string, VectorPrimitive[]>>({});

  const [renderTick, setRenderTick] = useState(0);
  const [thumbnailTick, setThumbnailTick] = useState(0);
  const [isReady, setIsReady] = useState(false);

  const [tool, setTool] = useState<ToolType>('brush');
  const [customBrushes, setCustomBrushes] = useState<BrushConfig[]>(() => loadCustomBrushes());
  const allBrushes = useMemo(
    () => [...DEFAULT_BRUSH_PRESETS, ...customBrushes],
    [customBrushes]
  );
  const [activeBrush, setActiveBrush] = useState<BrushConfig>(DEFAULT_BRUSH_PRESETS[4]);
  const [shapeSettings, setShapeSettings] = useState<ShapeToolSettings>({
    mode: 'both',
    useGradientFill: false,
    strokeWidth: 4,
    cornerRadius: 0,
    opacity: 1,
  });
  const [fillSettings, setFillSettings] = useState<FillToolSettings>({
    tolerance: 24,
    useGradient: false,
    opacity: 1,
  });

  const [primaryColor, setPrimaryColor] = useState('#8B73E6');
  const [secondaryColor, setSecondaryColor] = useState('#F2EFE9');
  const [recentColors, setRecentColors] = useState<string[]>(() => loadRecentColors());
  const [palettes, setPalettes] = useState<ColorPalette[]>(
    () => loadSavedPalettes() ?? DEFAULT_PALETTES
  );
  const [gradient, setGradient] = useState<GradientConfig>(DEFAULT_GRADIENT);

  const [viewport, setViewport] = useState<ViewportTransform>({
    zoom: 0.65,
    panX: 0,
    panY: 0,
    rotation: 0,
  });
  const [grid, setGrid] = useState<GridConfig>(DEFAULT_GRID_CONFIG);
  const [guides, setGuides] = useState<GuideLine[]>([]);
  const [selection, setSelection] = useState<SelectionState | null>(null);
  const [floatingTransform, setFloatingTransform] = useState<FloatingTransform | null>(null);
  const clipboardCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hasClipboard, setHasClipboard] = useState(false);
  const [spacePanning, setSpacePanning] = useState(false);
  const [cursorDocPos, setCursorDocPos] = useState<{ x: number; y: number } | null>(null);

  const [layout, setLayout] = useState<WorkspaceLayout>(
    () => loadWorkspaceLayout() ?? DEFAULT_LAYOUT
  );
  const [showLibrary, setShowLibrary] = useState(false);
  const [showNewCanvas, setShowNewCanvas] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [showResize, setShowResize] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [historyEntries, setHistoryEntries] = useState<HistoryEntry[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const historyEntriesRef = useRef<HistoryEntry[]>([]);
  const historyIndexRef = useRef(-1);

  const [isDirty, setIsDirty] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const autosaveTimerRef = useRef<number | null>(null);

  const layersRef = useRef(layers);
  layersRef.current = layers;
  const activeLayerIdRef = useRef(activeLayerId);
  activeLayerIdRef.current = activeLayerId;
  const projectMetaRef = useRef(projectMeta);
  projectMetaRef.current = projectMeta;
  const guidesRef = useRef(guides);
  guidesRef.current = guides;
  const gridRef = useRef(grid);
  gridRef.current = grid;

  const notify = useCallback((msg: string) => setToast(msg), []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

  const bumpRender = useCallback((alsoThumbnails = true) => {
    setRenderTick((t) => t + 1);
    if (alsoThumbnails) setThumbnailTick((t) => t + 1);
  }, []);

  const fitCanvasToViewport = useCallback(
    (docW?: number, docH?: number) => {
      const w = docW ?? projectMetaRef.current.width;
      const h = docH ?? projectMetaRef.current.height;
      const sideSpace = layout.fullScreen ? 40 : layout.showRightDock ? 360 : 88;
      const topSpace = layout.fullScreen ? 40 : 112;
      const availW = Math.max(240, window.innerWidth - sideSpace);
      const availH = Math.max(200, window.innerHeight - topSpace);
      const fitZoom = clamp(Math.min((availW * 0.88) / w, (availH * 0.88) / h), 0.15, 2);
      setViewport({ zoom: fitZoom, panX: 0, panY: 0, rotation: 0 });
    },
    [layout.fullScreen, layout.showRightDock]
  );

  useEffect(() => saveWorkspaceLayout(layout), [layout]);
  useEffect(() => saveCustomBrushes(customBrushes), [customBrushes]);
  useEffect(() => savePalettes(palettes), [palettes]);
  useEffect(() => saveRecentColors(recentColors), [recentColors]);

  const handlePrimaryColorChange = useCallback((hex: string) => {
    const normalized = normalizeHex(hex);
    setPrimaryColor(normalized);
    setRecentColors((prev) => {
      const filtered = prev.filter((c) => c.toUpperCase() !== normalized);
      return [normalized, ...filtered].slice(0, 16);
    });
  }, []);

  const handleSwapColors = useCallback(() => {
    setPrimaryColor((p) => {
      setSecondaryColor(p);
      return secondaryColor;
    });
  }, [secondaryColor]);

  const resetHistory = useCallback(() => {
    historyEntriesRef.current = [];
    historyIndexRef.current = -1;
    setHistoryEntries([]);
    setHistoryIndex(-1);
  }, []);

  const openSerializedProject = useCallback(
    async (project: SerializedProject) => {
      const canvases = await hydrateProjectCanvases(project);
      layerCanvasesRef.current = canvases;
      vectorsRef.current = project.vectors ? structuredClone(project.vectors) : {};
      setProjectMeta(project.metadata);
      setLayers(project.layers);
      const firstRaster =
        project.layers.find((l) => l.id === project.activeLayerId && l.type === 'layer')?.id ??
        project.layers.find((l) => l.type === 'layer')?.id ??
        null;
      setActiveLayerId(firstRaster);
      setGuides(project.guides ?? []);
      setGrid(project.grid ?? DEFAULT_GRID_CONFIG);
      setSelection(null);
      setFloatingTransform(null);
      resetHistory();
      setIsDirty(false);
      setLastSavedAt(project.metadata.updatedAt);
      fitCanvasToViewport(project.metadata.width, project.metadata.height);
      bumpRender(true);
    },
    [resetHistory, fitCanvasToViewport, bumpRender]
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      let existing = await listProjectsFromDb();
      if (existing.length === 0) {
        const starter1 = createStarterArtworkDusk();
        const starter2 = createStarterArtworkPaper();
        await saveProjectToDb(starter1);
        await saveProjectToDb(starter2);
        existing = await listProjectsFromDb();
      }
      if (!mounted) return;
      setProjectsList(existing);

      const lastId = getLastProjectId();
      const targetId = existing.find((p) => p.id === lastId)?.id ?? existing[0]?.id;
      if (targetId) {
        const loaded = await loadProjectFromDb(targetId);
        if (loaded && mounted) await openSerializedProject(loaded);
      }
      if (mounted) setIsReady(true);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const saveCurrentProject = useCallback(
    async (silent = false) => {
      if (!isReady) return;
      const serialized = serializeCurrentProject({
        metadata: projectMetaRef.current,
        layers: layersRef.current,
        activeLayerId: activeLayerIdRef.current,
        layerCanvases: layerCanvasesRef.current,
        vectors: vectorsRef.current,
        guides: guidesRef.current,
        grid: gridRef.current,
      });
      await saveProjectToDb(serialized);
      setProjectMeta(serialized.metadata);
      setIsDirty(false);
      setLastSavedAt(serialized.metadata.updatedAt);
      setProjectsList(await listProjectsFromDb());
      if (!silent) notify('Project saved locally.');
    },
    [isReady, notify]
  );

  const markDirty = useCallback(() => {
    setIsDirty(true);
    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = window.setTimeout(() => saveCurrentProject(true), 3200);
  }, [saveCurrentProject]);

  const pushHistory = useCallback(
    (entry: HistoryEntry) => {
      const currentList = historyEntriesRef.current.slice(0, historyIndexRef.current + 1);
      currentList.push(entry);

      let totalBytes = currentList.reduce((acc, e) => acc + e.byteSize, 0);
      while (
        currentList.length > MAX_HISTORY_STEPS ||
        (totalBytes > MAX_HISTORY_BYTES && currentList.length > 5)
      ) {
        const removed = currentList.shift();
        if (removed) totalBytes -= removed.byteSize;
      }

      historyEntriesRef.current = currentList;
      historyIndexRef.current = currentList.length - 1;
      setHistoryEntries([...currentList]);
      setHistoryIndex(currentList.length - 1);
      markDirty();
    },
    [markDirty]
  );

  const applyEntryDirection = useCallback((entry: HistoryEntry, direction: 'undo' | 'redo') => {
    if (entry.kind === 'pixel-patch' && entry.layerId && entry.patchRect) {
      const canvas = layerCanvasesRef.current.get(entry.layerId);
      const patch = direction === 'undo' ? entry.beforePatch : entry.afterPatch;
      if (canvas && patch) {
        canvas.getContext('2d')?.putImageData(patch, entry.patchRect.x, entry.patchRect.y);
      }
      if (direction === 'undo' && entry.beforeVectors) {
        vectorsRef.current = structuredClone(entry.beforeVectors);
      } else if (direction === 'redo' && entry.afterVectors) {
        vectorsRef.current = structuredClone(entry.afterVectors);
      }
      if (direction === 'undo' && entry.beforeLayers) setLayers(entry.beforeLayers);
      else if (direction === 'redo' && entry.afterLayers) setLayers(entry.afterLayers);
    } else if (entry.kind === 'layer-state') {
      if (direction === 'undo') {
        if (entry.addedLayerCanvas) layerCanvasesRef.current.delete(entry.addedLayerCanvas.id);
        if (entry.removedLayerCanvas) {
          layerCanvasesRef.current.set(
            entry.removedLayerCanvas.id,
            cloneCanvas(entry.removedLayerCanvas.canvas)
          );
        }
        if (entry.beforeLayers) setLayers(entry.beforeLayers);
        if (entry.beforeActiveLayerId !== undefined) setActiveLayerId(entry.beforeActiveLayerId);
        if (entry.beforeVectors) vectorsRef.current = structuredClone(entry.beforeVectors);
      } else {
        if (entry.removedLayerCanvas) layerCanvasesRef.current.delete(entry.removedLayerCanvas.id);
        if (entry.addedLayerCanvas) {
          layerCanvasesRef.current.set(
            entry.addedLayerCanvas.id,
            cloneCanvas(entry.addedLayerCanvas.canvas)
          );
        }
        if (entry.afterLayers) setLayers(entry.afterLayers);
        if (entry.afterActiveLayerId !== undefined) setActiveLayerId(entry.afterActiveLayerId);
        if (entry.afterVectors) vectorsRef.current = structuredClone(entry.afterVectors);
      }
    } else if (entry.kind === 'canvas-resize') {
      const target = direction === 'undo' ? entry.beforeDoc : entry.afterDoc;
      if (target) {
        const nextCanvases = new Map<string, HTMLCanvasElement>();
        target.canvases.forEach((c, id) => nextCanvases.set(id, cloneCanvas(c)));
        layerCanvasesRef.current = nextCanvases;
        setLayers(target.layers);
        setProjectMeta((m) => ({ ...m, width: target.width, height: target.height }));
      }
    }
  }, []);

  const handleJumpToHistory = useCallback(
    (targetIdx: number) => {
      if (floatingTransform) return;
      let cur = historyIndexRef.current;
      const list = historyEntriesRef.current;
      const clampedTarget = clamp(targetIdx, -1, list.length - 1);
      if (cur === clampedTarget) return;

      while (cur > clampedTarget) {
        applyEntryDirection(list[cur], 'undo');
        cur--;
      }
      while (cur < clampedTarget) {
        cur++;
        applyEntryDirection(list[cur], 'redo');
      }

      historyIndexRef.current = cur;
      setHistoryIndex(cur);
      bumpRender(true);
      markDirty();
    },
    [floatingTransform, applyEntryDirection, bumpRender, markDirty]
  );

  const handleUndo = useCallback(() => {
    if (historyIndexRef.current >= 0) handleJumpToHistory(historyIndexRef.current - 1);
  }, [handleJumpToHistory]);

  const handleRedo = useCallback(() => {
    if (historyIndexRef.current < historyEntriesRef.current.length - 1) {
      handleJumpToHistory(historyIndexRef.current + 1);
    }
  }, [handleJumpToHistory]);

  const handleRecordPixelHistory = useCallback(
    (
      label: string,
      layerId: string,
      patchRect: { x: number; y: number; w: number; h: number },
      beforePatch: ImageData,
      afterPatch: ImageData,
      vectorPrimitive?: VectorPrimitive,
      markRasterEdit?: boolean
    ) => {
      const beforeVectors = structuredClone(vectorsRef.current);
      if (vectorPrimitive) {
        vectorsRef.current = {
          ...vectorsRef.current,
          [layerId]: [...(vectorsRef.current[layerId] ?? []), vectorPrimitive],
        };
      }
      const afterVectors = structuredClone(vectorsRef.current);

      let beforeLayers: LayerNode[] | undefined;
      let afterLayers: LayerNode[] | undefined;
      if (markRasterEdit) {
        const target = layersRef.current.find((l) => l.id === layerId);
        if (target && !target.hasRasterEdits) {
          beforeLayers = layersRef.current;
          afterLayers = layersRef.current.map((l) =>
            l.id === layerId ? { ...l, hasRasterEdits: true } : l
          );
          setLayers(afterLayers);
        }
      }

      pushHistory({
        id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label,
        timestamp: Date.now(),
        byteSize: beforePatch.data.byteLength + afterPatch.data.byteLength,
        kind: 'pixel-patch',
        layerId,
        patchRect,
        beforePatch,
        afterPatch,
        beforeVectors,
        afterVectors,
        beforeLayers,
        afterLayers,
      });
      bumpRender(true);
    },
    [pushHistory, bumpRender]
  );

  const commitLayerMetadataChange = useCallback(
    (label: string, nextLayers: LayerNode[], nextActiveId?: string | null) => {
      const prevLayers = layersRef.current;
      const prevActiveId = activeLayerIdRef.current;
      setLayers(nextLayers);
      if (nextActiveId !== undefined) setActiveLayerId(nextActiveId);
      pushHistory({
        id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label,
        timestamp: Date.now(),
        byteSize: 512,
        kind: 'layer-state',
        beforeLayers: prevLayers,
        afterLayers: nextLayers,
        beforeActiveLayerId: prevActiveId,
        afterActiveLayerId: nextActiveId !== undefined ? nextActiveId : prevActiveId,
      });
      bumpRender(true);
    },
    [pushHistory, bumpRender]
  );

  const handleAddLayer = useCallback(() => {
    const id = `lyr-${Date.now()}`;
    const num = layersRef.current.filter((l) => l.type === 'layer').length + 1;
    const active = layersRef.current.find((l) => l.id === activeLayerIdRef.current);
    const parentId = active?.type === 'group' ? active.id : active?.parentId ?? null;

    const newNode: LayerNode = {
      id,
      name: `Layer ${num}`,
      type: 'layer',
      parentId,
      visible: true,
      locked: false,
      opacity: 1,
      blendMode: 'source-over',
      hasRasterEdits: false,
    };

    const canvas = createOffscreenCanvas(projectMetaRef.current.width, projectMetaRef.current.height);
    layerCanvasesRef.current.set(id, canvas);

    const prevLayers = layersRef.current;
    const prevActive = activeLayerIdRef.current;
    let insertIdx = 0;
    if (active) {
      const idx = prevLayers.findIndex((l) => l.id === active.id);
      insertIdx = active.type === 'group' ? idx + 1 : idx;
    }
    const nextLayers = [...prevLayers];
    nextLayers.splice(insertIdx, 0, newNode);

    setLayers(nextLayers);
    setActiveLayerId(id);
    pushHistory({
      id: `hist-${Date.now()}`,
      label: `Add ${newNode.name}`,
      timestamp: Date.now(),
      byteSize: 1024,
      kind: 'layer-state',
      beforeLayers: prevLayers,
      afterLayers: nextLayers,
      beforeActiveLayerId: prevActive,
      afterActiveLayerId: id,
      addedLayerCanvas: { id, canvas: cloneCanvas(canvas) },
    });
    bumpRender(true);
  }, [pushHistory, bumpRender]);

  const handleAddGroup = useCallback(() => {
    const id = `grp-${Date.now()}`;
    const num = layersRef.current.filter((l) => l.type === 'group').length + 1;
    const newGroup: LayerNode = {
      id,
      name: `Group ${num}`,
      type: 'group',
      parentId: null,
      visible: true,
      locked: false,
      opacity: 1,
      blendMode: 'source-over',
      expanded: true,
    };
    commitLayerMetadataChange(`Add ${newGroup.name}`, [newGroup, ...layersRef.current], id);
  }, [commitLayerMetadataChange]);

  const handleDeleteLayer = useCallback(
    (id: string) => {
      const node = layersRef.current.find((l) => l.id === id);
      if (!node) return;
      const rasterCount = layersRef.current.filter((l) => l.type === 'layer').length;
      if (node.type === 'layer' && rasterCount <= 1) {
        notify('At least one raster layer is required.');
        return;
      }

      const prevLayers = layersRef.current;
      const prevActive = activeLayerIdRef.current;
      const removedCanvas = layerCanvasesRef.current.get(id);

      const nextLayers = prevLayers
        .filter((l) => l.id !== id)
        .map((l) => (l.parentId === id ? { ...l, parentId: null } : l));

      if (removedCanvas) layerCanvasesRef.current.delete(id);

      const nextActive =
        prevActive === id
          ? nextLayers.find((l) => l.type === 'layer')?.id ?? nextLayers[0]?.id ?? null
          : prevActive;

      setLayers(nextLayers);
      setActiveLayerId(nextActive);
      pushHistory({
        id: `hist-${Date.now()}`,
        label: `Delete ${node.name}`,
        timestamp: Date.now(),
        byteSize: removedCanvas ? removedCanvas.width * removedCanvas.height * 4 : 512,
        kind: 'layer-state',
        beforeLayers: prevLayers,
        afterLayers: nextLayers,
        beforeActiveLayerId: prevActive,
        afterActiveLayerId: nextActive,
        removedLayerCanvas: removedCanvas
          ? { id, canvas: cloneCanvas(removedCanvas) }
          : undefined,
      });
      bumpRender(true);
    },
    [notify, pushHistory, bumpRender]
  );

  const handleDuplicateLayer = useCallback(
    (id: string) => {
      const node = layersRef.current.find((l) => l.id === id);
      const srcCanvas = layerCanvasesRef.current.get(id);
      if (!node || node.type !== 'layer' || !srcCanvas) return;

      const copyId = `lyr-${Date.now()}`;
      const copyCanvas = cloneCanvas(srcCanvas);
      layerCanvasesRef.current.set(copyId, copyCanvas);

      const copyNode: LayerNode = { ...node, id: copyId, name: `${node.name} Copy` };
      const prevLayers = layersRef.current;
      const idx = prevLayers.findIndex((l) => l.id === id);
      const nextLayers = [...prevLayers];
      nextLayers.splice(idx, 0, copyNode);

      const prevVectors = structuredClone(vectorsRef.current);
      if (vectorsRef.current[id]) {
        vectorsRef.current = {
          ...vectorsRef.current,
          [copyId]: structuredClone(vectorsRef.current[id]),
        };
      }

      setLayers(nextLayers);
      setActiveLayerId(copyId);
      pushHistory({
        id: `hist-${Date.now()}`,
        label: `Duplicate ${node.name}`,
        timestamp: Date.now(),
        byteSize: copyCanvas.width * copyCanvas.height * 4,
        kind: 'layer-state',
        beforeLayers: prevLayers,
        afterLayers: nextLayers,
        beforeActiveLayerId: activeLayerIdRef.current,
        afterActiveLayerId: copyId,
        beforeVectors: prevVectors,
        afterVectors: structuredClone(vectorsRef.current),
        addedLayerCanvas: { id: copyId, canvas: cloneCanvas(copyCanvas) },
      });
      bumpRender(true);
    },
    [pushHistory, bumpRender]
  );

  const handleMergeDown = useCallback(
    (id: string) => {
      const prevLayers = layersRef.current;
      const idx = prevLayers.findIndex((l) => l.id === id);
      if (idx === -1) return;
      const topNode = prevLayers[idx];
      if (topNode.type !== 'layer') return;

      let belowIdx = -1;
      for (let i = idx + 1; i < prevLayers.length; i++) {
        if (prevLayers[i].type === 'layer') {
          belowIdx = i;
          break;
        }
      }
      if (belowIdx === -1) {
        notify('No raster layer below to merge into.');
        return;
      }

      const belowNode = prevLayers[belowIdx];
      const topCanvas = layerCanvasesRef.current.get(topNode.id);
      const belowCanvas = layerCanvasesRef.current.get(belowNode.id);
      if (!topCanvas || !belowCanvas) return;

      const beforeCanvases = new Map<string, HTMLCanvasElement>();
      layerCanvasesRef.current.forEach((c, k) => beforeCanvases.set(k, cloneCanvas(c)));

      const bctx = belowCanvas.getContext('2d')!;
      bctx.save();
      bctx.globalAlpha = topNode.opacity;
      bctx.globalCompositeOperation = topNode.blendMode;
      bctx.drawImage(topCanvas, 0, 0);
      bctx.restore();

      layerCanvasesRef.current.delete(topNode.id);
      const nextLayers = prevLayers
        .filter((l) => l.id !== topNode.id)
        .map((l) => (l.id === belowNode.id ? { ...l, hasRasterEdits: true } : l));

      const afterCanvases = new Map<string, HTMLCanvasElement>();
      layerCanvasesRef.current.forEach((c, k) => afterCanvases.set(k, cloneCanvas(c)));

      setLayers(nextLayers);
      setActiveLayerId(belowNode.id);
      pushHistory({
        id: `hist-${Date.now()}`,
        label: `Merge "${topNode.name}" Down`,
        timestamp: Date.now(),
        byteSize: belowCanvas.width * belowCanvas.height * 4,
        kind: 'canvas-resize',
        beforeDoc: {
          width: projectMetaRef.current.width,
          height: projectMetaRef.current.height,
          layers: prevLayers,
          canvases: beforeCanvases,
        },
        afterDoc: {
          width: projectMetaRef.current.width,
          height: projectMetaRef.current.height,
          layers: nextLayers,
          canvases: afterCanvases,
        },
      });
      bumpRender(true);
    },
    [notify, pushHistory, bumpRender]
  );

  const handleMoveLayer = useCallback(
    (id: string, direction: 'up' | 'down') => {
      const list = [...layersRef.current];
      const idx = list.findIndex((l) => l.id === id);
      if (idx === -1) return;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= list.length) return;
      const [moved] = list.splice(idx, 1);
      list.splice(targetIdx, 0, moved);
      commitLayerMetadataChange(`Reorder ${moved.name}`, list);
    },
    [commitLayerMetadataChange]
  );

  const handleReorderLayer = useCallback(
    (sourceId: string, targetId: string) => {
      const list = [...layersRef.current];
      const srcIdx = list.findIndex((l) => l.id === sourceId);
      const tgtIdx = list.findIndex((l) => l.id === targetId);
      if (srcIdx === -1 || tgtIdx === -1 || srcIdx === tgtIdx) return;
      const [moved] = list.splice(srcIdx, 1);
      const targetNode = list[tgtIdx] ?? layersRef.current[tgtIdx];
      if (targetNode && targetNode.type === 'group' && moved.type === 'layer') {
        moved.parentId = targetNode.id;
      }
      list.splice(tgtIdx, 0, moved);
      commitLayerMetadataChange(`Move ${moved.name}`, list);
    },
    [commitLayerMetadataChange]
  );

  const getEditableActiveLayer = useCallback(() => {
    const node = layersRef.current.find((l) => l.id === activeLayerIdRef.current);
    if (!node || node.type !== 'layer') {
      notify('Select a raster layer first.');
      return null;
    }
    const map = new Map(layersRef.current.map((l) => [l.id, l]));
    const eff = getEffectiveLayerProps(node, map);
    if (eff.locked) {
      notify(`Layer "${node.name}" is locked.`);
      return null;
    }
    const canvas = layerCanvasesRef.current.get(node.id);
    if (!canvas) return null;
    return { node, canvas };
  }, [notify]);

  const handleBeginTransformFromLayer = useCallback((): FloatingTransform | null => {
    const target = getEditableActiveLayer();
    if (!target) return null;
    const { width: docW, height: docH } = projectMetaRef.current;
    const selBounds = getSelectionBounds(selection, docW, docH);
    const bounds = selBounds ?? { x: 0, y: 0, w: docW, h: docH };

    const lctx = target.canvas.getContext('2d')!;
    const beforeSnapshot = lctx.getImageData(bounds.x, bounds.y, bounds.w, bounds.h);

    const extracted = createOffscreenCanvas(bounds.w, bounds.h);
    const ectx = extracted.getContext('2d')!;
    ectx.save();
    if (selection) {
      ectx.translate(-bounds.x, -bounds.y);
      applySelectionClip(ectx, selection);
      ectx.translate(bounds.x, bounds.y);
    }
    ectx.drawImage(
      target.canvas,
      bounds.x,
      bounds.y,
      bounds.w,
      bounds.h,
      0,
      0,
      bounds.w,
      bounds.h
    );
    ectx.restore();

    lctx.save();
    if (selection) applySelectionClip(lctx, selection);
    lctx.clearRect(bounds.x, bounds.y, bounds.w, bounds.h);
    lctx.restore();

    const ft: FloatingTransform = {
      x: bounds.x,
      y: bounds.y,
      width: bounds.w,
      height: bounds.h,
      rotation: 0,
      origWidth: bounds.w,
      origHeight: bounds.h,
      canvas: extracted,
      sourceLayerId: target.node.id,
      isPaste: false,
      beforeLayerSnapshot: beforeSnapshot,
      beforeRect: bounds,
    };
    setFloatingTransform(ft);
    setSelection(null);
    bumpRender(false);
    return ft;
  }, [getEditableActiveLayer, selection, bumpRender]);

  const handleCommitFloatingTransform = useCallback(() => {
    if (!floatingTransform) return;
    const ft = floatingTransform;
    const targetCanvas = layerCanvasesRef.current.get(ft.sourceLayerId);
    if (!targetCanvas) {
      setFloatingTransform(null);
      return;
    }

    const { width: docW, height: docH } = projectMetaRef.current;
    const lctx = targetCanvas.getContext('2d')!;

    const cx = ft.x + ft.width / 2;
    const cy = ft.y + ft.height / 2;
    const diag = Math.hypot(ft.width, ft.height) / 2 + 4;
    let minX = Math.floor(cx - diag);
    let minY = Math.floor(cy - diag);
    let maxX = Math.ceil(cx + diag);
    let maxY = Math.ceil(cy + diag);

    if (ft.beforeRect) {
      minX = Math.min(minX, ft.beforeRect.x);
      minY = Math.min(minY, ft.beforeRect.y);
      maxX = Math.max(maxX, ft.beforeRect.x + ft.beforeRect.w);
      maxY = Math.max(maxY, ft.beforeRect.y + ft.beforeRect.h);
    }

    minX = clamp(minX, 0, docW);
    minY = clamp(minY, 0, docH);
    maxX = clamp(maxX, 0, docW);
    maxY = clamp(maxY, 0, docH);
    const bw = maxX - minX;
    const bh = maxY - minY;

    if (bw > 0 && bh > 0) {
      const beforeCanvas = cloneCanvas(targetCanvas);
      if (!ft.isPaste && ft.beforeLayerSnapshot && ft.beforeRect) {
        beforeCanvas
          .getContext('2d')!
          .putImageData(ft.beforeLayerSnapshot, ft.beforeRect.x, ft.beforeRect.y);
      }
      const beforePatch = beforeCanvas.getContext('2d')!.getImageData(minX, minY, bw, bh);

      lctx.save();
      lctx.translate(cx, cy);
      lctx.rotate(ft.rotation);
      lctx.drawImage(ft.canvas, -ft.width / 2, -ft.height / 2, ft.width, ft.height);
      lctx.restore();

      const afterPatch = lctx.getImageData(minX, minY, bw, bh);
      handleRecordPixelHistory(
        ft.isPaste ? 'Paste & Transform' : 'Transform Layer',
        ft.sourceLayerId,
        { x: minX, y: minY, w: bw, h: bh },
        beforePatch,
        afterPatch,
        undefined,
        true
      );
    }

    setFloatingTransform(null);
    bumpRender(true);
  }, [floatingTransform, handleRecordPixelHistory, bumpRender]);

  const handleCancelFloatingTransform = useCallback(() => {
    if (!floatingTransform) return;
    const ft = floatingTransform;
    if (!ft.isPaste && ft.beforeLayerSnapshot && ft.beforeRect) {
      layerCanvasesRef.current
        .get(ft.sourceLayerId)
        ?.getContext('2d')
        ?.putImageData(ft.beforeLayerSnapshot, ft.beforeRect.x, ft.beforeRect.y);
    }
    setFloatingTransform(null);
    bumpRender(true);
  }, [floatingTransform, bumpRender]);

  const handleCopySelection = useCallback(() => {
    const target = getEditableActiveLayer();
    if (!target) return;
    const { width: docW, height: docH } = projectMetaRef.current;
    const bounds = getSelectionBounds(selection, docW, docH) ?? {
      x: 0,
      y: 0,
      w: docW,
      h: docH,
    };
    const clip = createOffscreenCanvas(bounds.w, bounds.h);
    const cctx = clip.getContext('2d')!;
    cctx.save();
    if (selection) {
      cctx.translate(-bounds.x, -bounds.y);
      applySelectionClip(cctx, selection);
      cctx.translate(bounds.x, bounds.y);
    }
    cctx.drawImage(target.canvas, bounds.x, bounds.y, bounds.w, bounds.h, 0, 0, bounds.w, bounds.h);
    cctx.restore();
    clipboardCanvasRef.current = clip;
    setHasClipboard(true);
    notify('Copied selection to studio clipboard.');
  }, [getEditableActiveLayer, selection, notify]);

  const handleClearSelectionPixels = useCallback(() => {
    if (!selection) return;
    const target = getEditableActiveLayer();
    if (!target) return;
    const { width: docW, height: docH } = projectMetaRef.current;
    const bounds = getSelectionBounds(selection, docW, docH);
    if (!bounds) return;

    const lctx = target.canvas.getContext('2d')!;
    const beforePatch = lctx.getImageData(bounds.x, bounds.y, bounds.w, bounds.h);
    lctx.save();
    applySelectionClip(lctx, selection);
    lctx.clearRect(bounds.x, bounds.y, bounds.w, bounds.h);
    lctx.restore();
    const afterPatch = lctx.getImageData(bounds.x, bounds.y, bounds.w, bounds.h);

    handleRecordPixelHistory(
      'Clear Selection',
      target.node.id,
      bounds,
      beforePatch,
      afterPatch,
      undefined,
      true
    );
  }, [selection, getEditableActiveLayer, handleRecordPixelHistory]);

  const handleCutSelection = useCallback(() => {
    handleCopySelection();
    if (selection) handleClearSelectionPixels();
  }, [handleCopySelection, selection, handleClearSelectionPixels]);

  const handlePasteClipboard = useCallback(() => {
    const clip = clipboardCanvasRef.current;
    if (!clip) {
      notify('Clipboard is empty.');
      return;
    }
    if (floatingTransform) handleCommitFloatingTransform();
    const target = getEditableActiveLayer();
    if (!target) return;

    const { width: docW, height: docH } = projectMetaRef.current;
    const pasteCanvas = cloneCanvas(clip);
    setSelection(null);
    setTool('transform');
    setFloatingTransform({
      x: Math.round((docW - pasteCanvas.width) / 2),
      y: Math.round((docH - pasteCanvas.height) / 2),
      width: pasteCanvas.width,
      height: pasteCanvas.height,
      rotation: 0,
      origWidth: pasteCanvas.width,
      origHeight: pasteCanvas.height,
      canvas: pasteCanvas,
      sourceLayerId: target.node.id,
      isPaste: true,
    });
    bumpRender(false);
    notify('Pasted as floating transform. Drag to position and press Enter.');
  }, [floatingTransform, handleCommitFloatingTransform, getEditableActiveLayer, bumpRender, notify]);

  const handleCropToSelection = useCallback(() => {
    if (!selection) return;
    const { width: docW, height: docH } = projectMetaRef.current;
    const bounds = getSelectionBounds(selection, docW, docH);
    if (!bounds || bounds.w < 8 || bounds.h < 8) {
      notify('Selection is too small to crop.');
      return;
    }

    const beforeCanvases = new Map<string, HTMLCanvasElement>();
    const afterCanvases = new Map<string, HTMLCanvasElement>();

    layerCanvasesRef.current.forEach((canvas, id) => {
      beforeCanvases.set(id, cloneCanvas(canvas));
      const cropped = createOffscreenCanvas(bounds.w, bounds.h);
      cropped
        .getContext('2d')!
        .drawImage(canvas, bounds.x, bounds.y, bounds.w, bounds.h, 0, 0, bounds.w, bounds.h);
      afterCanvases.set(id, cropped);
    });

    const prevLayers = layersRef.current;
    const nextLayers = prevLayers.map((l) =>
      l.type === 'layer' ? { ...l, hasRasterEdits: true } : l
    );

    layerCanvasesRef.current = afterCanvases;
    setLayers(nextLayers);
    setProjectMeta((m) => ({ ...m, width: bounds.w, height: bounds.h }));
    setSelection(null);

    pushHistory({
      id: `hist-${Date.now()}`,
      label: `Crop to ${bounds.w}×${bounds.h}`,
      timestamp: Date.now(),
      byteSize: bounds.w * bounds.h * 4 * Math.max(1, afterCanvases.size),
      kind: 'canvas-resize',
      beforeDoc: { width: docW, height: docH, layers: prevLayers, canvases: beforeCanvases },
      afterDoc: {
        width: bounds.w,
        height: bounds.h,
        layers: nextLayers,
        canvases: new Map(
          Array.from(afterCanvases.entries()).map(([k, v]) => [k, cloneCanvas(v)])
        ),
      },
    });
    fitCanvasToViewport(bounds.w, bounds.h);
    bumpRender(true);
    notify(`Cropped canvas to ${bounds.w} × ${bounds.h}px.`);
  }, [selection, pushHistory, fitCanvasToViewport, bumpRender, notify]);

  const handleResizeCanvas = useCallback(
    (newWidth: number, newHeight: number, mode: 'crop' | 'scale') => {
      const { width: docW, height: docH } = projectMetaRef.current;
      if (newWidth === docW && newHeight === docH) return;

      const beforeCanvases = new Map<string, HTMLCanvasElement>();
      const afterCanvases = new Map<string, HTMLCanvasElement>();

      layerCanvasesRef.current.forEach((canvas, id) => {
        beforeCanvases.set(id, cloneCanvas(canvas));
        const resized = createOffscreenCanvas(newWidth, newHeight);
        const rctx = resized.getContext('2d')!;
        if (mode === 'scale') {
          rctx.imageSmoothingEnabled = true;
          rctx.imageSmoothingQuality = 'high';
          rctx.drawImage(canvas, 0, 0, newWidth, newHeight);
        } else {
          rctx.drawImage(canvas, Math.round((newWidth - docW) / 2), Math.round((newHeight - docH) / 2));
        }
        afterCanvases.set(id, resized);
      });

      const prevLayers = layersRef.current;
      const nextLayers = prevLayers.map((l) =>
        l.type === 'layer' ? { ...l, hasRasterEdits: true } : l
      );

      layerCanvasesRef.current = afterCanvases;
      setLayers(nextLayers);
      setProjectMeta((m) => ({ ...m, width: newWidth, height: newHeight }));
      setSelection(null);

      pushHistory({
        id: `hist-${Date.now()}`,
        label: `Resize Canvas (${newWidth}×${newHeight})`,
        timestamp: Date.now(),
        byteSize: newWidth * newHeight * 4 * Math.max(1, afterCanvases.size),
        kind: 'canvas-resize',
        beforeDoc: { width: docW, height: docH, layers: prevLayers, canvases: beforeCanvases },
        afterDoc: {
          width: newWidth,
          height: newHeight,
          layers: nextLayers,
          canvases: new Map(
            Array.from(afterCanvases.entries()).map(([k, v]) => [k, cloneCanvas(v)])
          ),
        },
      });
      fitCanvasToViewport(newWidth, newHeight);
      bumpRender(true);
      notify(`Canvas resized to ${newWidth} × ${newHeight}px.`);
    },
    [pushHistory, fitCanvasToViewport, bumpRender, notify]
  );

  const handleCreateNewArtwork = useCallback(
    async (config: {
      title: string;
      collection: string;
      width: number;
      height: number;
      background: BackgroundConfig;
    }) => {
      if (isDirty) await saveCurrentProject(true);
      const now = Date.now();
      const projId = `proj-${now}`;
      const baseLayerId = `lyr-${now}`;

      const newLayers: LayerNode[] = [
        {
          id: baseLayerId,
          name: 'Layer 1',
          type: 'layer',
          parentId: null,
          visible: true,
          locked: false,
          opacity: 1,
          blendMode: 'source-over',
          hasRasterEdits: false,
        },
      ];
      const map = new Map<string, HTMLCanvasElement>();
      map.set(baseLayerId, createOffscreenCanvas(config.width, config.height));

      const serialized = serializeCurrentProject({
        metadata: {
          id: projId,
          title: config.title,
          collection: config.collection,
          tags: [],
          notes: '',
          width: config.width,
          height: config.height,
          background: config.background,
          layerCount: 1,
          createdAt: now,
          updatedAt: now,
          thumbnailDataUrl: '',
        },
        layers: newLayers,
        activeLayerId: baseLayerId,
        layerCanvases: map,
        vectors: {},
        guides: [],
        grid: { ...DEFAULT_GRID_CONFIG },
      });

      await saveProjectToDb(serialized);
      await openSerializedProject(serialized);
      setProjectsList(await listProjectsFromDb());
      notify(`Created "${config.title}".`);
    },
    [isDirty, saveCurrentProject, openSerializedProject, notify]
  );

  const handleOpenProjectById = useCallback(
    async (id: string) => {
      if (id === projectMetaRef.current.id) return;
      if (isDirty) await saveCurrentProject(true);
      const loaded = await loadProjectFromDb(id);
      if (loaded) {
        await openSerializedProject(loaded);
        notify(`Opened "${loaded.metadata.title}".`);
      }
    },
    [isDirty, saveCurrentProject, openSerializedProject, notify]
  );

  const handleDuplicateProjectById = useCallback(
    async (id: string) => {
      const source = await loadProjectFromDb(id);
      if (!source) return;
      const now = Date.now();
      await saveProjectToDb({
        ...source,
        metadata: {
          ...source.metadata,
          id: `proj-${now}`,
          title: `${source.metadata.title} Copy`,
          createdAt: now,
          updatedAt: now,
        },
      });
      setProjectsList(await listProjectsFromDb());
      notify(`Duplicated "${source.metadata.title}".`);
    },
    [notify]
  );

  const handleDeleteProjectById = useCallback(
    async (id: string) => {
      await deleteProjectFromDb(id);
      const remaining = await listProjectsFromDb();
      setProjectsList(remaining);
      if (id === projectMetaRef.current.id && remaining.length > 0) {
        const next = await loadProjectFromDb(remaining[0].id);
        if (next) await openSerializedProject(next);
      }
      notify('Project deleted from local library.');
    },
    [openSerializedProject, notify]
  );

  const handleUpdateProjectMeta = useCallback(
    async (
      id: string,
      patch: Partial<Pick<ProjectMetadata, 'title' | 'collection' | 'notes' | 'tags'>>
    ) => {
      const loaded = await loadProjectFromDb(id);
      if (!loaded) return;
      const updated: SerializedProject = {
        ...loaded,
        metadata: { ...loaded.metadata, ...patch, updatedAt: Date.now() },
      };
      await saveProjectToDb(updated);
      if (id === projectMetaRef.current.id) setProjectMeta(updated.metadata);
      setProjectsList(await listProjectsFromDb());
      notify('Project details updated.');
    },
    [notify]
  );

  const handleImportProjectFile = useCallback(
    async (file: File) => {
      try {
        const parsed = JSON.parse(await file.text()) as SerializedProject;
        if (parsed.format !== 'artforge-project-v1' || !parsed.metadata || !Array.isArray(parsed.layers)) {
          notify('Invalid .artforge project file.');
          return;
        }
        const imported: SerializedProject = {
          ...parsed,
          metadata: { ...parsed.metadata, id: `proj-imp-${Date.now()}`, updatedAt: Date.now() },
        };
        await saveProjectToDb(imported);
        await openSerializedProject(imported);
        setProjectsList(await listProjectsFromDb());
        setShowLibrary(false);
        notify(`Imported "${imported.metadata.title}".`);
      } catch {
        notify('Could not read project file.');
      }
    },
    [openSerializedProject, notify]
  );

  const handleExport = useCallback(
    (options: {
      format: ExportFormat;
      quality: number;
      transparentBackground: boolean;
      filename: string;
    }) => {
      const { width, height, background } = projectMetaRef.current;

      if (options.format === 'artforge') {
        const serialized = serializeCurrentProject({
          metadata: projectMetaRef.current,
          layers: layersRef.current,
          activeLayerId: activeLayerIdRef.current,
          layerCanvases: layerCanvasesRef.current,
          vectors: vectorsRef.current,
          guides: guidesRef.current,
          grid: gridRef.current,
        });
        triggerDownload(
          new Blob([JSON.stringify(serialized, null, 2)], { type: 'application/json' }),
          `${options.filename}.artforge`
        );
        notify(`Exported ${options.filename}.artforge`);
        return;
      }

      if (options.format === 'svg') {
        const svgContent = exportDocumentToSvg(
          width,
          height,
          background,
          layersRef.current,
          layerCanvasesRef.current,
          vectorsRef.current,
          options.transparentBackground
        );
        triggerDownload(
          new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' }),
          `${options.filename}.svg`
        );
        notify(`Exported ${options.filename}.svg`);
        return;
      }

      const outCanvas = createOffscreenCanvas(width, height);
      const octx = outCanvas.getContext('2d')!;
      if (options.format === 'jpeg') {
        octx.fillStyle = background.type === 'transparent' ? '#FFFFFF' : background.color;
        octx.fillRect(0, 0, width, height);
      }

      compositeDocument(
        octx,
        width,
        height,
        background,
        layersRef.current,
        layerCanvasesRef.current,
        {
          drawCheckerForTransparent: false,
          transparentExport: options.format === 'png' && options.transparentBackground,
        }
      );

      const mime = options.format === 'png' ? 'image/png' : 'image/jpeg';
      const ext = options.format === 'png' ? 'png' : 'jpg';
      outCanvas.toBlob(
        (blob) => {
          if (blob) {
            triggerDownload(blob, `${options.filename}.${ext}`);
            notify(`Exported ${options.filename}.${ext}`);
          }
        },
        mime,
        options.format === 'jpeg' ? options.quality : undefined
      );
    },
    [notify]
  );

  const handleSelectBrushCategory = useCallback(
    (category: BrushCategory) => {
      const match = allBrushes.find((b) => b.category === category);
      if (match) setActiveBrush({ ...match });
    },
    [allBrushes]
  );

  const handleSaveCustomPreset = useCallback(
    (name: string) => {
      const created: BrushConfig = {
        ...activeBrush,
        id: `custom-brush-${Date.now()}`,
        name,
        isCustom: true,
      };
      setCustomBrushes((prev) => [...prev, created]);
      setActiveBrush(created);
      notify(`Saved brush preset "${name}".`);
    },
    [activeBrush, notify]
  );

  const handleDeleteCustomPreset = useCallback(
    (id: string) => {
      setCustomBrushes((prev) => prev.filter((b) => b.id !== id));
      if (activeBrush.id === id) setActiveBrush(DEFAULT_BRUSH_PRESETS[0]);
    },
    [activeBrush.id]
  );

  useEffect(() => {
    if (sitePage !== 'studio') return;
    const isTypingTarget = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      const meta = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        setSpacePanning(true);
        return;
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        setLayout((l) => ({ ...l, fullScreen: !l.fullScreen }));
        return;
      }
      if (meta && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (meta && key === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (meta && key === 's') {
        e.preventDefault();
        saveCurrentProject(false);
        return;
      }
      if (meta && key === 'c') {
        e.preventDefault();
        handleCopySelection();
        return;
      }
      if (meta && key === 'x') {
        e.preventDefault();
        handleCutSelection();
        return;
      }
      if (meta && key === 'v') {
        e.preventDefault();
        handlePasteClipboard();
        return;
      }
      if (meta && key === 'd') {
        e.preventDefault();
        setSelection(null);
        return;
      }
      if (e.key === 'Enter' && floatingTransform) {
        e.preventDefault();
        handleCommitFloatingTransform();
        return;
      }
      if (e.key === 'Escape') {
        if (floatingTransform) handleCancelFloatingTransform();
        else if (selection) setSelection(null);
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selection) {
        e.preventDefault();
        handleClearSelectionPixels();
        return;
      }
      if (meta) return;

      if (key === 'b') setTool('brush');
      else if (key === 'e') setTool('eraser');
      else if (key === 'l') setTool('line');
      else if (key === 'r') setTool('rect');
      else if (key === 'o') setTool('ellipse');
      else if (key === 'g') setTool('fill');
      else if (key === 'i') setTool('eyedropper');
      else if (key === 'm') setTool('select-rect');
      else if (key === 'w') setTool('select-lasso');
      else if (key === 'v') setTool('transform');
      else if (key === 'h') setTool('hand');
      else if (key === 'x') handleSwapColors();
      else if (key === '[') {
        setActiveBrush((b) => ({ ...b, size: Math.max(1, Math.round(b.size * 0.85)) }));
      } else if (key === ']') {
        setActiveBrush((b) => ({
          ...b,
          size: Math.min(200, Math.max(b.size + 1, Math.round(b.size * 1.15))),
        }));
      } else if (key === '0') fitCanvasToViewport();
      else if (key === '=' || key === '+') {
        setViewport((v) => ({ ...v, zoom: clamp(v.zoom * 1.2, 0.1, 8) }));
      } else if (key === '-') {
        setViewport((v) => ({ ...v, zoom: clamp(v.zoom / 1.2, 0.1, 8) }));
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePanning(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    sitePage,
    floatingTransform,
    selection,
    handleUndo,
    handleRedo,
    saveCurrentProject,
    handleCopySelection,
    handleCutSelection,
    handlePasteClipboard,
    handleCommitFloatingTransform,
    handleCancelFloatingTransform,
    handleClearSelectionPixels,
    handleSwapColors,
    fitCanvasToViewport,
  ]);

  const totalHistoryBytes = useMemo(
    () => historyEntries.reduce((sum, e) => sum + e.byteSize, 0),
    [historyEntries]
  );

  const dockTabs: Array<{ id: DockTab; label: string; icon: React.ReactNode }> = [
    { id: 'color', label: 'Color', icon: <Palette className="w-3.5 h-3.5" /> },
    { id: 'brushes', label: 'Brushes', icon: <Brush className="w-3.5 h-3.5" /> },
    { id: 'layers', label: 'Layers', icon: <LayersIcon className="w-3.5 h-3.5" /> },
    { id: 'history', label: 'History', icon: <HistoryIcon className="w-3.5 h-3.5" /> },
  ];

  const renderLayersPanel = () => (
    <LayersPanel
      layers={layers}
      activeLayerId={activeLayerId}
      layerCanvases={layerCanvasesRef.current}
      thumbnailTick={thumbnailTick}
      background={projectMeta.background}
      onSelectLayer={setActiveLayerId}
      onAddLayer={handleAddLayer}
      onAddGroup={handleAddGroup}
      onDeleteLayer={handleDeleteLayer}
      onDuplicateLayer={handleDuplicateLayer}
      onMergeDown={handleMergeDown}
      onRenameLayer={(id, name) =>
        commitLayerMetadataChange(
          `Rename to "${name}"`,
          layersRef.current.map((l) => (l.id === id ? { ...l, name } : l))
        )
      }
      onToggleVisibility={(id) =>
        commitLayerMetadataChange(
          'Toggle Visibility',
          layersRef.current.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l))
        )
      }
      onToggleLock={(id) =>
        commitLayerMetadataChange(
          'Toggle Lock',
          layersRef.current.map((l) => (l.id === id ? { ...l, locked: !l.locked } : l))
        )
      }
      onToggleGroupExpand={(id) =>
        setLayers((prev) =>
          prev.map((l) => (l.id === id ? { ...l, expanded: l.expanded === false } : l))
        )
      }
      onChangeOpacity={(id, opacity) => {
        setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, opacity } : l)));
        bumpRender(false);
        markDirty();
      }}
      onChangeBlendMode={(id, blendMode: BlendMode) =>
        commitLayerMetadataChange(
          'Change Blend Mode',
          layersRef.current.map((l) => (l.id === id ? { ...l, blendMode } : l))
        )
      }
      onMoveLayer={handleMoveLayer}
      onReorderLayer={handleReorderLayer}
      onToggleLayerGroupMembership={(layerId, groupId) =>
        commitLayerMetadataChange(
          groupId ? 'Assign to Group' : 'Ungroup Layer',
          layersRef.current.map((l) => (l.id === layerId ? { ...l, parentId: groupId } : l))
        )
      }
      onChangeBackground={(bg) => {
        setProjectMeta((m) => ({ ...m, background: bg }));
        bumpRender(true);
        markDirty();
      }}
    />
  );

  const toolRailElement = !layout.fullScreen && (
    <ToolRail
      activeTool={tool}
      primaryColor={primaryColor}
      secondaryColor={secondaryColor}
      side={layout.toolRailSide}
      onSelectTool={setTool}
      onSwapColors={handleSwapColors}
      onOpenColorStudio={() =>
        setLayout((l) => ({ ...l, showRightDock: true, activeRightTab: 'color' }))
      }
    />
  );

  const handleNavigateSite = useCallback(
    (page: SitePage) => {
      if (sitePage === 'studio' && page !== 'studio' && isDirty) {
        saveCurrentProject(true);
      }
      setSitePage(page);
      window.scrollTo({ top: 0, behavior: 'instant' });
      if (page === 'studio') {
        requestAnimationFrame(() => fitCanvasToViewport());
      }
    },
    [sitePage, isDirty, saveCurrentProject, fitCanvasToViewport]
  );

  if (sitePage !== 'studio') {
    return (
      <>
        <SitePages
          currentPage={sitePage}
          projects={projectsList}
          activeProjectId={projectMeta.id}
          onNavigate={handleNavigateSite}
          onOpenProjectInStudio={async (id) => {
            await handleOpenProjectById(id);
            handleNavigateSite('studio');
          }}
          onLaunchWithBrush={(b) => {
            setActiveBrush({ ...b });
            setTool('brush');
            handleNavigateSite('studio');
          }}
          onNewArtwork={() => setShowNewCanvas(true)}
          onDuplicateProject={handleDuplicateProjectById}
          onDeleteProject={handleDeleteProjectById}
          onImportProjectFile={async (file) => {
            await handleImportProjectFile(file);
            handleNavigateSite('studio');
          }}
        />
        <NewCanvasModal
          open={showNewCanvas}
          onClose={() => setShowNewCanvas(false)}
          onCreate={async (cfg) => {
            await handleCreateNewArtwork(cfg);
            handleNavigateSite('studio');
          }}
        />
      </>
    );
  }

  return (
    <div className="h-screen w-full flex flex-col bg-[#161517] text-[#F2EFE9] overflow-hidden select-none">
      {!layout.fullScreen && (
        <StudioTopBar
          projectTitle={projectMeta.title}
          docWidth={projectMeta.width}
          docHeight={projectMeta.height}
          isDirty={isDirty}
          canUndo={historyIndex >= 0}
          canRedo={historyIndex < historyEntries.length - 1}
          tool={tool}
          brush={activeBrush}
          shapeSettings={shapeSettings}
          fillSettings={fillSettings}
          viewport={viewport}
          grid={grid}
          selection={selection}
          hasClipboard={hasClipboard}
          layout={layout}
          cursorDocPos={cursorDocPos}
          onGoHome={() => handleNavigateSite('home')}
          onRenameProject={(title) => {
            setProjectMeta((m) => ({ ...m, title }));
            markDirty();
          }}
          onOpenLibrary={async () => {
            if (isDirty) await saveCurrentProject(true);
            setProjectsList(await listProjectsFromDb());
            setShowLibrary(true);
          }}
          onOpenNewCanvas={() => setShowNewCanvas(true)}
          onOpenResizeCanvas={() => setShowResize(true)}
          onOpenExport={() => setShowExport(true)}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onUpdateBrush={(patch) => setActiveBrush((b) => ({ ...b, ...patch }))}
          onSelectBrushCategory={handleSelectBrushCategory}
          onUpdateShapeSettings={(patch) => setShapeSettings((s) => ({ ...s, ...patch }))}
          onUpdateFillSettings={(patch) => setFillSettings((s) => ({ ...s, ...patch }))}
          onViewportChange={setViewport}
          onFitCanvas={() => fitCanvasToViewport()}
          onUpdateGrid={(patch) => setGrid((g) => ({ ...g, ...patch }))}
          onClearGuides={() => setGuides([])}
          onUpdateLayout={(patch) => setLayout((l) => ({ ...l, ...patch }))}
          onCopySelection={handleCopySelection}
          onCutSelection={handleCutSelection}
          onPasteClipboard={handlePasteClipboard}
          onCropToSelection={handleCropToSelection}
          onClearSelectionPixels={handleClearSelectionPixels}
          onDeselect={() => setSelection(null)}
          onStartTransform={() => {
            setTool('transform');
            if (!floatingTransform) handleBeginTransformFromLayer();
          }}
        />
      )}

      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        {layout.toolRailSide === 'left' && toolRailElement}

        <CanvasViewport
          docWidth={projectMeta.width}
          docHeight={projectMeta.height}
          background={projectMeta.background}
          layers={layers}
          activeLayerId={activeLayerId}
          layerCanvases={layerCanvasesRef.current}
          renderTick={renderTick}
          tool={tool}
          brush={activeBrush}
          primaryColor={primaryColor}
          gradient={gradient}
          shapeSettings={shapeSettings}
          fillSettings={fillSettings}
          viewport={viewport}
          grid={grid}
          guides={guides}
          selection={selection}
          floatingTransform={floatingTransform}
          spacePanning={spacePanning}
          onViewportChange={setViewport}
          onSelectionChange={setSelection}
          onFloatingTransformChange={setFloatingTransform}
          onCommitFloatingTransform={handleCommitFloatingTransform}
          onCancelFloatingTransform={handleCancelFloatingTransform}
          onPickColor={(hex) => {
            handlePrimaryColorChange(hex);
            notify(`Sampled ${hex}`);
          }}
          onRecordPixelHistory={handleRecordPixelHistory}
          onBeginTransformFromLayer={handleBeginTransformFromLayer}
          onAddGuide={(g) => setGuides((prev) => [...prev, g])}
          onRemoveGuide={(id) => setGuides((prev) => prev.filter((g) => g.id !== id))}
          onNotify={notify}
          onCursorDocPos={setCursorDocPos}
        />

        {layout.toolRailSide === 'right' && toolRailElement}

        {!layout.fullScreen && layout.showRightDock && (
          <aside className="w-[292px] shrink-0 bg-[#211F22] border-l border-[#343036] flex flex-col min-h-0 z-20">
            <div className="grid grid-cols-4 border-b border-[#343036] bg-[#1C1A1E] shrink-0">
              {dockTabs.map((t) => {
                const active = layout.activeRightTab === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setLayout((l) => ({ ...l, activeRightTab: t.id }))}
                    className={`flex items-center justify-center gap-1 py-2.5 text-[11px] font-medium border-b-2 transition-colors whitespace-nowrap ${
                      active
                        ? 'border-[#8B73E6] text-[#F2EFE9] bg-[#242128]'
                        : 'border-transparent text-[#9B948D] hover:text-[#F2EFE9]'
                    }`}
                  >
                    {t.icon}
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex-1 min-h-0 flex flex-col">
              <div
                className={`${
                  layout.showLayersSplit && layout.activeRightTab !== 'layers'
                    ? 'h-[55%] border-b border-[#343036]'
                    : 'flex-1'
                } min-h-0 overflow-hidden`}
              >
                {layout.activeRightTab === 'color' && (
                  <ColorStudioPanel
                    primaryColor={primaryColor}
                    secondaryColor={secondaryColor}
                    onPrimaryColorChange={handlePrimaryColorChange}
                    onSwapColors={handleSwapColors}
                    recentColors={recentColors}
                    palettes={palettes}
                    onPalettesChange={setPalettes}
                    gradient={gradient}
                    onGradientChange={setGradient}
                  />
                )}
                {layout.activeRightTab === 'brushes' && (
                  <BrushStudioPanel
                    activeBrush={activeBrush}
                    presets={allBrushes}
                    primaryColor={primaryColor}
                    onSelectPreset={(b) => setActiveBrush({ ...b })}
                    onUpdateBrush={(patch) => setActiveBrush((b) => ({ ...b, ...patch }))}
                    onSaveCustomPreset={handleSaveCustomPreset}
                    onDeleteCustomPreset={handleDeleteCustomPreset}
                  />
                )}
                {layout.activeRightTab === 'layers' && renderLayersPanel()}
                {layout.activeRightTab === 'history' && (
                  <HistoryPanel
                    entries={historyEntries}
                    currentIndex={historyIndex}
                    totalBytes={totalHistoryBytes}
                    lastSavedAt={lastSavedAt}
                    isDirty={isDirty}
                    onUndo={handleUndo}
                    onRedo={handleRedo}
                    onJumpToIndex={handleJumpToHistory}
                    onClearHistory={resetHistory}
                    onSaveNow={() => saveCurrentProject(false)}
                  />
                )}
              </div>

              {layout.showLayersSplit && layout.activeRightTab !== 'layers' && (
                <div className="h-[45%] min-h-0 flex flex-col">
                  <div className="px-3 py-1.5 bg-[#1C1A1E] border-b border-[#343036] flex items-center justify-between text-[11px] font-medium text-[#B5AEA6]">
                    <span>Layers</span>
                    <span className="font-mono text-[10px] text-[#7E7770] tabular-nums">
                      {layers.filter((l) => l.type === 'layer').length}
                    </span>
                  </div>
                  <div className="flex-1 min-h-0 overflow-hidden">{renderLayersPanel()}</div>
                </div>
              )}
            </div>
          </aside>
        )}

        {layout.fullScreen && (
          <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 px-3 py-2 rounded-md bg-[#211F22]/94 border border-[#3E3944] shadow-2xl backdrop-blur-sm">
            <button
              onClick={() => setTool('brush')}
              className={`p-1.5 rounded ${
                tool === 'brush'
                  ? 'bg-[#8B73E6] text-white'
                  : 'text-[#C5BEB6] hover:text-[#F2EFE9]'
              }`}
              title="Brush (B)"
            >
              <Brush className="w-4 h-4" />
            </button>
            <button
              onClick={() => setTool('eraser')}
              className={`p-1.5 rounded ${
                tool === 'eraser'
                  ? 'bg-[#8B73E6] text-white'
                  : 'text-[#C5BEB6] hover:text-[#F2EFE9]'
              }`}
              title="Eraser (E)"
            >
              <Eraser className="w-4 h-4" />
            </button>
            <button
              onClick={() => setTool('hand')}
              className={`p-1.5 rounded ${
                tool === 'hand'
                  ? 'bg-[#8B73E6] text-white'
                  : 'text-[#C5BEB6] hover:text-[#F2EFE9]'
              }`}
              title="Pan (H)"
            >
              <Hand className="w-4 h-4" />
            </button>
            <div className="w-px h-5 bg-[#38343C]" />
            <input
              type="color"
              value={primaryColor}
              onChange={(e) => handlePrimaryColorChange(e.target.value)}
              className="w-6 h-6 rounded border border-[#4D4753] bg-transparent cursor-pointer"
              title="Primary Color"
            />
            <input
              type="range"
              min={1}
              max={160}
              value={Math.round(activeBrush.size)}
              onChange={(e) =>
                setActiveBrush((b) => ({ ...b, size: Number(e.target.value) }))
              }
              className="studio-slider w-24"
              title="Brush Size"
            />
            <span className="text-[11px] font-mono text-[#F2EFE9] tabular-nums w-9">
              {Math.round(activeBrush.size)}px
            </span>
            <div className="w-px h-5 bg-[#38343C]" />
            <button
              onClick={handleUndo}
              disabled={historyIndex < 0}
              className="p-1.5 rounded text-[#C5BEB6] hover:text-[#F2EFE9] disabled:opacity-30"
              title="Undo"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              onClick={handleRedo}
              disabled={historyIndex >= historyEntries.length - 1}
              className="p-1.5 rounded text-[#C5BEB6] hover:text-[#F2EFE9] disabled:opacity-30"
              title="Redo"
            >
              <Redo2 className="w-4 h-4" />
            </button>
            <div className="w-px h-5 bg-[#38343C]" />
            <button
              onClick={() => setLayout((l) => ({ ...l, fullScreen: false }))}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#2E2939] border border-[#8B73E6]/60 text-xs text-[#F2EFE9] hover:bg-[#3A3348]"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              Exit Full Screen
            </button>
          </div>
        )}

        {toast && (
          <div className="fixed bottom-4 left-16 z-50 px-3 py-1.5 rounded bg-[#242128]/95 border border-[#453E4D] text-xs text-[#F2EFE9] shadow-lg pointer-events-none">
            {toast}
          </div>
        )}
      </div>

      <ArtworkLibraryModal
        open={showLibrary}
        projects={projectsList}
        activeProjectId={projectMeta.id}
        onClose={() => setShowLibrary(false)}
        onOpenProject={handleOpenProjectById}
        onNewProject={() => setShowNewCanvas(true)}
        onDuplicateProject={handleDuplicateProjectById}
        onDeleteProject={handleDeleteProjectById}
        onUpdateProjectMeta={handleUpdateProjectMeta}
        onImportProjectFile={handleImportProjectFile}
      />

      <NewCanvasModal
        open={showNewCanvas}
        onClose={() => setShowNewCanvas(false)}
        onCreate={handleCreateNewArtwork}
      />

      <ResizeCanvasModal
        open={showResize}
        currentWidth={projectMeta.width}
        currentHeight={projectMeta.height}
        onClose={() => setShowResize(false)}
        onResize={handleResizeCanvas}
      />

      <ExportModal
        open={showExport}
        projectTitle={projectMeta.title}
        docWidth={projectMeta.width}
        docHeight={projectMeta.height}
        hasTransparentBg={projectMeta.background.type === 'transparent'}
        onClose={() => setShowExport(false)}
        onExport={handleExport}
      />
    </div>
  );
}
// PR #094: `App`
// PR #095: `App`
// PR #096: `App`
// PR #097: `App`
// PR #098: `App`
// PR #099: `App`
