import {
  BrushConfig,
  ColorPalette,
  GridConfig,
  LayerNode,
  ProjectMetadata,
  SerializedProject,
  VectorPrimitive,
  WorkspaceLayout,
} from '../types/studio';
import {
  createOffscreenCanvas,
  generateDocumentThumbnail,
} from '../engine/canvasOps';

const DB_NAME = 'ArtForgeStudioDB';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';

const LS_CUSTOM_BRUSHES = 'artforge.customBrushes.v1';
const LS_PALETTES = 'artforge.palettes.v1';
const LS_RECENT_COLORS = 'artforge.recentColors.v1';
const LS_LAYOUT = 'artforge.layout.v1';
const LS_LAST_PROJECT_ID = 'artforge.lastProjectId.v1';

export const DEFAULT_GRID_CONFIG: GridConfig = {
  showGrid: false,
  gridSize: 40,
  gridOpacity: 0.16,
  showThirds: false,
  showCenter: false,
  showGuides: true,
  snapToGrid: false,
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        const store = db.createObjectStore(STORE_PROJECTS, { keyPath: 'metadata.id' });
        store.createIndex('updatedAt', 'metadata.updatedAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveProjectToDb(project: SerializedProject): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      tx.objectStore(STORE_PROJECTS).put(project);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    localStorage.setItem(LS_LAST_PROJECT_ID, project.metadata.id);
  } catch (err) {
    console.warn('IndexedDB save failed:', err);
  }
}

export async function loadProjectFromDb(id: string): Promise<SerializedProject | null> {
  try {
    const db = await openDb();
    return await new Promise<SerializedProject | null>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const req = tx.objectStore(STORE_PROJECTS).get(id);
      req.onsuccess = () => resolve((req.result as SerializedProject) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('IndexedDB load failed:', err);
    return null;
  }
}

export async function listProjectsFromDb(): Promise<ProjectMetadata[]> {
  try {
    const db = await openDb();
    const projects = await new Promise<SerializedProject[]>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const req = tx.objectStore(STORE_PROJECTS).getAll();
      req.onsuccess = () => resolve((req.result as SerializedProject[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    return projects
      .map((p) => p.metadata)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (err) {
    console.warn('IndexedDB list failed:', err);
    return [];
  }
}

export async function deleteProjectFromDb(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      tx.objectStore(STORE_PROJECTS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('IndexedDB delete failed:', err);
  }
}

export function getLastProjectId(): string | null {
  try {
    return localStorage.getItem(LS_LAST_PROJECT_ID);
  } catch {
    return null;
  }
}

export function saveCustomBrushes(brushes: BrushConfig[]) {
  try {
    localStorage.setItem(LS_CUSTOM_BRUSHES, JSON.stringify(brushes));
  } catch {
    // ignore storage quota
  }
}

export function loadCustomBrushes(): BrushConfig[] {
  try {
    const raw = localStorage.getItem(LS_CUSTOM_BRUSHES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePalettes(palettes: ColorPalette[]) {
  try {
    localStorage.setItem(LS_PALETTES, JSON.stringify(palettes));
  } catch {
    // ignore
  }
}

export function loadSavedPalettes(): ColorPalette[] | null {
  try {
    const raw = localStorage.getItem(LS_PALETTES);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveRecentColors(colors: string[]) {
  try {
    localStorage.setItem(LS_RECENT_COLORS, JSON.stringify(colors));
  } catch {
    // ignore
  }
}

export function loadRecentColors(): string[] {
  try {
    const raw = localStorage.getItem(LS_RECENT_COLORS);
    if (!raw) return ['#8B73E6', '#F2EFE9', '#1E1B24', '#D46A5E', '#E3A45B', '#588B76', '#4A7399'];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return ['#8B73E6', '#F2EFE9', '#1E1B24', '#D46A5E', '#E3A45B', '#588B76'];
  }
}

export function saveWorkspaceLayout(layout: WorkspaceLayout) {
  try {
    localStorage.setItem(LS_LAYOUT, JSON.stringify(layout));
  } catch {
    // ignore
  }
}

export function loadWorkspaceLayout(): WorkspaceLayout | null {
  try {
    const raw = localStorage.getItem(LS_LAYOUT);
    if (!raw) return null;
    return JSON.parse(raw) as WorkspaceLayout;
  } catch {
    return null;
  }
}

export function loadImageToCanvas(
  dataUrl: string,
  width: number,
  height: number
): Promise<HTMLCanvasElement> {
  return new Promise((resolve) => {
    const canvas = createOffscreenCanvas(width, height);
    if (!dataUrl) {
      resolve(canvas);
      return;
    }
    const img = new Image();
    img.onload = () => {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, width, height);
      }
      resolve(canvas);
    };
    img.onerror = () => resolve(canvas);
    img.src = dataUrl;
  });
}

export async function hydrateProjectCanvases(
  project: SerializedProject
): Promise<Map<string, HTMLCanvasElement>> {
  const map = new Map<string, HTMLCanvasElement>();
  const imgLookup = new Map<string, string>();
  for (const item of project.layerImages) {
    imgLookup.set(item.id, item.pngDataUrl);
  }
  const { width, height } = project.metadata;
  await Promise.all(
    project.layers
      .filter((l) => l.type === 'layer')
      .map(async (layer) => {
        const url = imgLookup.get(layer.id) || '';
        const canvas = await loadImageToCanvas(url, width, height);
        map.set(layer.id, canvas);
      })
  );
  return map;
}

export function serializeCurrentProject(params: {
  metadata: ProjectMetadata;
  layers: LayerNode[];
  activeLayerId: string | null;
  layerCanvases: Map<string, HTMLCanvasElement>;
  vectors: Record<string, VectorPrimitive[]>;
  guides: SerializedProject['guides'];
  grid: GridConfig;
}): SerializedProject {
  const { metadata, layers, activeLayerId, layerCanvases, vectors, guides, grid } = params;
  const thumbnailDataUrl = generateDocumentThumbnail(
    metadata.width,
    metadata.height,
    metadata.background,
    layers,
    layerCanvases
  );

  const layerImages = layers
    .filter((l) => l.type === 'layer')
    .map((l) => {
      const c = layerCanvases.get(l.id);
      return {
        id: l.id,
        pngDataUrl: c ? c.toDataURL('image/png') : '',
      };
    });

  return {
    format: 'artforge-project-v1',
    metadata: {
      ...metadata,
      layerCount: layers.filter((l) => l.type === 'layer').length,
      updatedAt: Date.now(),
      thumbnailDataUrl,
    },
    layers,
    activeLayerId,
    layerImages,
    vectors,
    guides,
    grid,
  };
}

// Create a rich layered starter artwork so the user immediately sees layers, blend modes, and painting capability
export function createStarterArtworkDusk(): SerializedProject {
  const width = 1440;
  const height = 960;
  const now = Date.now();

  const groupId = 'grp-environment';
  const lSky = 'lyr-sky';
  const lRidges = 'lyr-ridges';
  const lGlow = 'lyr-sun-glow';
  const lSketch = 'lyr-ink-foreground';

  const layers: LayerNode[] = [
    {
      id: lSketch,
      name: 'Ink Foreground',
      type: 'layer',
      parentId: null,
      visible: true,
      locked: false,
      opacity: 1,
      blendMode: 'source-over',
      hasRasterEdits: true,
    },
    {
      id: lGlow,
      name: 'Atmosphere Glow',
      type: 'layer',
      parentId: groupId,
      visible: true,
      locked: false,
      opacity: 0.72,
      blendMode: 'screen',
      hasRasterEdits: true,
    },
    {
      id: lRidges,
      name: 'Mountain Ridges',
      type: 'layer',
      parentId: groupId,
      visible: true,
      locked: false,
      opacity: 1,
      blendMode: 'source-over',
      hasRasterEdits: true,
    },
    {
      id: lSky,
      name: 'Twilight Wash',
      type: 'layer',
      parentId: groupId,
      visible: true,
      locked: false,
      opacity: 1,
      blendMode: 'source-over',
      hasRasterEdits: true,
    },
    {
      id: groupId,
      name: 'Environment',
      type: 'group',
      parentId: null,
      visible: true,
      locked: false,
      opacity: 1,
      blendMode: 'source-over',
      expanded: true,
    },
  ];

  // Reorder so group appears above its children in top-to-bottom UI order
  const orderedLayers: LayerNode[] = [
    layers[0],
    layers[4],
    layers[1],
    layers[2],
    layers[3],
  ];

  const canvases = new Map<string, HTMLCanvasElement>();

  // 1. Twilight Wash
  const cSky = createOffscreenCanvas(width, height);
  const sctx = cSky.getContext('2d')!;
  const skyGrad = sctx.createLinearGradient(0, 0, 0, height);
  skyGrad.addColorStop(0, '#1D1A2B');
  skyGrad.addColorStop(0.45, '#3E3356');
  skyGrad.addColorStop(0.74, '#9E6A6C');
  skyGrad.addColorStop(1, '#E2AF84');
  sctx.fillStyle = skyGrad;
  sctx.fillRect(0, 0, width, height);
  canvases.set(lSky, cSky);

  // 2. Mountain Ridges
  const cRidges = createOffscreenCanvas(width, height);
  const rctx = cRidges.getContext('2d')!;
  const drawRidge = (pts: Array<[number, number]>, fill: string) => {
    rctx.beginPath();
    rctx.moveTo(0, height);
    for (const [x, y] of pts) rctx.lineTo(x, y);
    rctx.lineTo(width, height);
    rctx.closePath();
    rctx.fillStyle = fill;
    rctx.fill();
  };
  drawRidge(
    [[0, 610], [210, 520], [430, 565], [680, 440], [920, 530], [1180, 465], [1440, 540]],
    '#4A3B5E'
  );
  drawRidge(
    [[0, 710], [260, 610], [510, 660], [790, 560], [1080, 645], [1310, 590], [1440, 635]],
    '#2E253D'
  );
  drawRidge(
    [[0, 825], [340, 760], [640, 810], [980, 735], [1260, 785], [1440, 750]],
    '#1A1622'
  );
  canvases.set(lRidges, cRidges);

  // 3. Atmosphere Glow + Moon/Sun disc
  const cGlow = createOffscreenCanvas(width, height);
  const gctx = cGlow.getContext('2d')!;
  const sunX = 960;
  const sunY = 340;
  const glow = gctx.createRadialGradient(sunX, sunY, 18, sunX, sunY, 340);
  glow.addColorStop(0, 'rgba(255, 232, 198, 0.95)');
  glow.addColorStop(0.25, 'rgba(235, 168, 134, 0.45)');
  glow.addColorStop(0.65, 'rgba(139, 115, 230, 0.16)');
  glow.addColorStop(1, 'rgba(139, 115, 230, 0)');
  gctx.fillStyle = glow;
  gctx.fillRect(0, 0, width, height);

  gctx.beginPath();
  gctx.arc(sunX, sunY, 54, 0, Math.PI * 2);
  gctx.fillStyle = '#FDF4E3';
  gctx.fill();
  canvases.set(lGlow, cGlow);

  // 4. Ink Foreground (minimal delicate botanical branch silhouette leaving plenty of room to paint)
  const cInk = createOffscreenCanvas(width, height);
  const ictx = cInk.getContext('2d')!;
  ictx.strokeStyle = '#14111A';
  ictx.lineCap = 'round';
  ictx.lineWidth = 6;
  ictx.beginPath();
  ictx.moveTo(140, 960);
  ictx.quadraticCurveTo(210, 790, 320, 680);
  ictx.stroke();

  ictx.lineWidth = 3.5;
  ictx.beginPath();
  ictx.moveTo(225, 795);
  ictx.quadraticCurveTo(310, 770, 375, 735);
  ictx.moveTo(270, 730);
  ictx.quadraticCurveTo(240, 675, 255, 625);
  ictx.stroke();

  // Subtle floating birds
  ictx.lineWidth = 2.4;
  const birds = [
    [620, 290, 14],
    [665, 268, 11],
    [702, 295, 9],
  ];
  for (const [bx, by, bs] of birds) {
    ictx.beginPath();
    ictx.moveTo(bx - bs, by + 3);
    ictx.quadraticCurveTo(bx - bs * 0.4, by - bs * 0.45, bx, by);
    ictx.quadraticCurveTo(bx + bs * 0.4, by - bs * 0.45, bx + bs, by + 3);
    ictx.stroke();
  }
  canvases.set(lSketch, cInk);

  const background = { type: 'solid' as const, color: '#1B1826' };
  const metadata: ProjectMetadata = {
    id: 'proj-dusk-atelier',
    title: 'Dusk Atelier Study',
    collection: 'Landscapes',
    tags: ['atmosphere', 'study', 'layered'],
    notes: 'Layered twilight color study with Screen blend glow and foreground ink.',
    width,
    height,
    background,
    layerCount: 4,
    createdAt: now - 3600_000,
    updatedAt: now,
    thumbnailDataUrl: '',
  };

  return serializeCurrentProject({
    metadata,
    layers: orderedLayers,
    activeLayerId: lSketch,
    layerCanvases: canvases,
    vectors: {},
    guides: [],
    grid: { ...DEFAULT_GRID_CONFIG },
  });
}

export function createStarterArtworkPaper(): SerializedProject {
  const width = 1280;
  const height = 960;
  const now = Date.now() - 86400_000;

  const lLine = 'lyr-botanical-line';
  const lWash = 'lyr-botanical-wash';

  const layers: LayerNode[] = [
    {
      id: lLine,
      name: 'Graphite Linework',
      type: 'layer',
      parentId: null,
      visible: true,
      locked: false,
      opacity: 1,
      blendMode: 'multiply',
      hasRasterEdits: false,
    },
    {
      id: lWash,
      name: 'Watercolor Wash',
      type: 'layer',
      parentId: null,
      visible: true,
      locked: false,
      opacity: 0.8,
      blendMode: 'multiply',
      hasRasterEdits: true,
    },
  ];

  const canvases = new Map<string, HTMLCanvasElement>();
  const cWash = createOffscreenCanvas(width, height);
  const wctx = cWash.getContext('2d')!;
  const grad1 = wctx.createRadialGradient(640, 480, 30, 640, 480, 290);
  grad1.addColorStop(0, 'rgba(123, 160, 134, 0.45)');
  grad1.addColorStop(0.6, 'rgba(139, 115, 230, 0.16)');
  grad1.addColorStop(1, 'rgba(139, 115, 230, 0)');
  wctx.fillStyle = grad1;
  wctx.fillRect(0, 0, width, height);
  canvases.set(lWash, cWash);

  const cLine = createOffscreenCanvas(width, height);
  const lctx = cLine.getContext('2d')!;
  lctx.strokeStyle = '#2B262B';
  lctx.lineWidth = 3;
  lctx.lineCap = 'round';
  lctx.beginPath();
  lctx.moveTo(640, 760);
  lctx.bezierCurveTo(630, 600, 650, 430, 640, 250);
  lctx.stroke();

  // Elegant botanical leaves
  const leaves: Array<[number, number, number, number, number]> = [
    [640, 590, -140, -70, -0.45],
    [640, 520, 150, -80, 0.48],
    [640, 440, -130, -85, -0.55],
    [640, 370, 120, -75, 0.55],
  ];
  for (const [sx, sy, dx, dy] of leaves) {
    lctx.beginPath();
    lctx.moveTo(sx, sy);
    lctx.quadraticCurveTo(sx + dx * 0.5, sy + dy * 1.15, sx + dx, sy + dy);
    lctx.quadraticCurveTo(sx + dx * 0.55, sy + dy * 0.2, sx, sy);
    lctx.stroke();
  }
  canvases.set(lLine, cLine);

  const background = { type: 'paper' as const, color: '#F4EFE6' };
  const metadata: ProjectMetadata = {
    id: 'proj-botanical-sketch',
    title: 'Botanical Sketchbook',
    collection: 'Illustrations',
    tags: ['botanical', 'ink', 'paper'],
    notes: 'Warm paper sketchbook sheet with multiply watercolor wash.',
    width,
    height,
    background,
    layerCount: 2,
    createdAt: now,
    updatedAt: now,
    thumbnailDataUrl: '',
  };

  return serializeCurrentProject({
    metadata,
    layers,
    activeLayerId: lLine,
    layerCanvases: canvases,
    vectors: {},
    guides: [],
    grid: { ...DEFAULT_GRID_CONFIG },
  });
}
// PR #035: `DEFAULT_GRID_CONFIG`, `saveProjectToDb`, `loadProjectFromDb`
// PR #036: `listProjectsFromDb`, `deleteProjectFromDb`, `getLastProjectId`
// PR #037: `saveCustomBrushes`, `loadCustomBrushes`, `savePalettes`
// PR #038: `loadSavedPalettes`, `saveRecentColors`, `loadRecentColors`
// PR #039: `saveWorkspaceLayout`, `loadWorkspaceLayout`, `loadImageToCanvas`
// PR #040: `hydrateProjectCanvases`, `serializeCurrentProject`, `createStarterArtworkDusk`, `createStarterArtworkPaper`
