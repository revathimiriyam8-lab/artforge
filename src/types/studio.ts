// PR #017: `ToolType`, `BrushCategory`, `BrushConfig`, `BlendMode`
export type ToolType =
  | 'brush'
  | 'eraser'
  | 'line'
  | 'rect'
  | 'ellipse'
  | 'fill'
  | 'eyedropper'
  | 'select-rect'
  | 'select-lasso'
  | 'transform'
  | 'hand';

export type BrushCategory = 'pencil' | 'ink' | 'paint' | 'marker';

export interface BrushConfig {
  id: string;
  name: string;
  category: BrushCategory;
  size: number; // 1 - 240 px
  opacity: number; // 0.05 - 1
  flow: number; // 0.1 - 1
  hardness: number; // 0 - 1
  spacing: number; // 0.05 - 1.5 (fraction of diameter)
  smoothing: number; // 0 - 0.9
  pressureEnabled: boolean;
  pressureSize: number; // 0 - 1
  pressureOpacity: number; // 0 - 1
  scatter: number; // 0 - 1
  angle: number; // 0 - 180 deg
  roundness: number; // 0.15 - 1
  texture: number; // 0 - 1 (grain/tooth)
  isCustom?: boolean;
}

export type BlendMode =
  | 'source-over'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'hard-light'
  | 'soft-light'
  | 'difference'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity';

export const BLEND_MODE_OPTIONS: Array<{ value: BlendMode; label: string }> = [
  { value: 'source-over', label: 'Normal' },
  { value: 'multiply', label: 'Multiply' },
  { value: 'screen', label: 'Screen' },
  { value: 'overlay', label: 'Overlay' },
  { value: 'darken', label: 'Darken' },
  { value: 'lighten', label: 'Lighten' },
  { value: 'color-dodge', label: 'Color Dodge' },
  { value: 'color-burn', label: 'Color Burn' },
  { value: 'hard-light', label: 'Hard Light' },
  { value: 'soft-light', label: 'Soft Light' },
  { value: 'difference', label: 'Difference' },
  { value: 'hue', label: 'Hue' },
  { value: 'saturation', label: 'Saturation' },
  { value: 'color', label: 'Color' },
  { value: 'luminosity', label: 'Luminosity' },
];

export interface LayerNode {
  id: string;
  name: string;
  type: 'layer' | 'group';
  parentId: string | null;
  visible: boolean;
  locked: boolean;
  opacity: number; // 0 - 1
  blendMode: BlendMode;
  expanded?: boolean;
  hasRasterEdits?: boolean;
}

export interface Point2D {
  x: number;
  y: number;
  pressure?: number;
}

export type VectorPrimitive =
  | {
      id: string;
      kind: 'stroke';
      points: Array<{ x: number; y: number }>;
      color: string;
      width: number;
      opacity: number;
      lineCap: 'round' | 'square';
    }
  | {
      id: string;
      kind: 'line';
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      strokeColor: string;
      strokeWidth: number;
      opacity: number;
    }
  | {
      id: string;
      kind: 'rect';
      x: number;
      y: number;
      w: number;
      h: number;
      fillColor: string | null;
      strokeColor: string | null;
      strokeWidth: number;
      opacity: number;
      cornerRadius: number;
    }
  | {
      id: string;
      kind: 'ellipse';
      cx: number;
      cy: number;
      rx: number;
      ry: number;
      fillColor: string | null;
      strokeColor: string | null;
      strokeWidth: number;
      opacity: number;
    };

export interface GradientStop {
  id: string;
  offset: number; // 0 - 1
  color: string;
}

export interface GradientConfig {
  type: 'linear' | 'radial';
  angle: number; // 0 - 360
  stops: GradientStop[];
}

export interface ColorPalette {
  id: string;
  name: string;
  colors: string[];
  isBuiltIn?: boolean;
}

export interface SelectionState {
  type: 'rect' | 'lasso';
  rect?: { x: number; y: number; w: number; h: number };
  points?: Array<{ x: number; y: number }>;
}

export interface FloatingTransform {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number; // radians
  origWidth: number;
  origHeight: number;
  canvas: HTMLCanvasElement;
  sourceLayerId: string;
  isPaste: boolean;
  beforeLayerSnapshot?: ImageData;
  beforeRect?: { x: number; y: number; w: number; h: number };
}

export interface BackgroundConfig {
  type: 'solid' | 'transparent' | 'paper';
  color: string;
}

export interface GuideLine {
  id: string;
  orientation: 'h' | 'v';
  position: number;
}

export interface GridConfig {
  showGrid: boolean;
  gridSize: number;
  gridOpacity: number;
  showThirds: boolean;
  showCenter: boolean;
  showGuides: boolean;
  snapToGrid: boolean;
}

export interface ShapeToolSettings {
  mode: 'stroke' | 'fill' | 'both';
  useGradientFill: boolean;
  strokeWidth: number;
  cornerRadius: number;
  opacity: number;
}

export interface FillToolSettings {
  tolerance: number;
  useGradient: boolean;
  opacity: number;
}

export type DockTab = 'color' | 'brushes' | 'layers' | 'history';

export interface WorkspaceLayout {
  toolRailSide: 'left' | 'right';
  showRightDock: boolean;
  activeRightTab: DockTab;
  showLayersSplit: boolean;
  fullScreen: boolean;
}

export interface ViewportTransform {
  zoom: number; // 0.1 - 8
  panX: number;
  panY: number;
  rotation: number; // degrees -180 to 180
}

export interface HistoryEntry {
  id: string;
  label: string;
  timestamp: number;
  byteSize: number;
  kind: 'pixel-patch' | 'layer-state' | 'canvas-resize';
  layerId?: string;
  patchRect?: { x: number; y: number; w: number; h: number };
  beforePatch?: ImageData;
  afterPatch?: ImageData;
  beforeLayers?: LayerNode[];
  afterLayers?: LayerNode[];
  beforeActiveLayerId?: string | null;
  afterActiveLayerId?: string | null;
  beforeVectors?: Record<string, VectorPrimitive[]>;
  afterVectors?: Record<string, VectorPrimitive[]>;
  addedLayerCanvas?: { id: string; canvas: HTMLCanvasElement };
  removedLayerCanvas?: { id: string; canvas: HTMLCanvasElement };
  beforeDoc?: {
    width: number;
    height: number;
    layers: LayerNode[];
    canvases: Map<string, HTMLCanvasElement>;
  };
  afterDoc?: {
    width: number;
    height: number;
    layers: LayerNode[];
    canvases: Map<string, HTMLCanvasElement>;
  };
}

export interface ProjectMetadata {
  id: string;
  title: string;
  collection: string;
  tags: string[];
  notes: string;
  width: number;
  height: number;
  background: BackgroundConfig;
  layerCount: number;
  createdAt: number;
  updatedAt: number;
  thumbnailDataUrl: string;
}

export interface SerializedLayerData {
  id: string;
  pngDataUrl: string;
}

export interface SerializedProject {
  format: 'artforge-project-v1';
  metadata: ProjectMetadata;
  layers: LayerNode[];
  activeLayerId: string | null;
  layerImages: SerializedLayerData[];
  vectors: Record<string, VectorPrimitive[]>;
  guides: GuideLine[];
  grid: GridConfig;
  palettes?: ColorPalette[];
}
// PR #018: `Point2D`, `VectorPrimitive`, `GradientStop`, `GradientConfig`
// PR #019: `FloatingTransform`, `BackgroundConfig`, `GuideLine`, `GridConfig`
// PR #020: `DockTab`, `WorkspaceLayout`, `ViewportTransform`, `HistoryEntry`
