import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Copy,
  FileUp,
  FolderOpen,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { BrushCategory, BrushConfig, ProjectMetadata } from '../types/studio';
import {
  beginStrokeSession,
  continueStrokeSession,
  DEFAULT_BRUSH_PRESETS,
  renderBrushPreview,
  stampInitialPoint,
  StrokeSession,
} from '../engine/brushEngine';

export type SitePage = 'home' | 'brushes' | 'library' | 'formats' | 'studio';

const HERO_IMG = '/src/assets/images/hero_digital_atelier_1796704849154.jpg';
const BOTANICAL_IMG = '/src/assets/images/showcase_botanical_ink_1796704849210.jpg';
const CHARCOAL_IMG = '/src/assets/images/showcase_charcoal_portrait_1796704846688.jpg';

interface SiteShellProps {
  currentPage: Exclude<SitePage, 'studio'>;
  projects: ProjectMetadata[];
  activeProjectId: string;
  onNavigate: (page: SitePage) => void;
  onOpenProjectInStudio: (id: string) => void;
  onLaunchWithBrush: (brush: BrushConfig) => void;
  onNewArtwork: () => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onImportProjectFile: (file: File) => void;
}

const BrushStrokeSample: React.FC<{ brush: BrushConfig; color: string }> = ({
  brush,
  color,
}) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (ref.current) renderBrushPreview(ref.current, brush, color);
  }, [brush, color]);
  return <canvas ref={ref} width={260} height={54} className="w-full h-[54px] block" />;
};

const InteractiveBrushPad: React.FC<{
  brush: BrushConfig;
  color: string;
}> = ({ brush, color }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokeBufRef = useRef<HTMLCanvasElement | null>(null);
  const sessionRef = useRef<StrokeSession | null>(null);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    if (!strokeBufRef.current) {
      const b = document.createElement('canvas');
      b.width = c.width;
      b.height = c.height;
      strokeBufRef.current = b;
    }
  }, []);

  const clearPad = () => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#18161A';
      ctx.fillRect(0, 0, c.width, c.height);
    }
  };

  useEffect(() => {
    clearPad();
  }, []);

  const toLocal = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * e.currentTarget.width,
      y: ((e.clientY - rect.top) / rect.height) * e.currentTarget.height,
    };
  };

  return (
    <div className="flex flex-col h-full bg-[#18161A]">
      <div className="flex items-center justify-between px-5 py-3 border-b border-[#343036] bg-[#211F22]">
        <div className="text-xs text-[#C5BEB6]">
          Live Scratchpad · <span className="text-[#F2EFE9] font-medium">{brush.name}</span>
        </div>
        <button
          onClick={clearPad}
          className="flex items-center gap-1.5 text-xs text-[#B5AEA6] hover:text-[#F2EFE9] transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Clear Pad
        </button>
      </div>
      <div className="flex-1 relative min-h-[300px]">
        <canvas
          ref={canvasRef}
          width={920}
          height={420}
          className="w-full h-full block cursor-crosshair touch-none"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            const pt = toLocal(e);
            const session = beginStrokeSession(
              pt.x,
              pt.y,
              e.pressure,
              e.pointerType,
              brush,
              color,
              false
            );
            sessionRef.current = session;
            const ctx = canvasRef.current?.getContext('2d');
            if (ctx) {
              ctx.save();
              ctx.globalAlpha = brush.opacity;
              stampInitialPoint(ctx, session);
              ctx.restore();
            }
          }}
          onPointerMove={(e) => {
            if (!sessionRef.current) return;
            const pt = toLocal(e);
            const ctx = canvasRef.current?.getContext('2d');
            if (ctx) {
              ctx.save();
              ctx.globalAlpha = brush.opacity;
              continueStrokeSession(
                ctx,
                sessionRef.current,
                pt.x,
                pt.y,
                e.pressure,
                e.pointerType
              );
              ctx.restore();
            }
          }}
          onPointerUp={() => {
            sessionRef.current = null;
          }}
        />
      </div>
    </div>
  );
};

export const SitePages: React.FC<SiteShellProps> = ({
  currentPage,
  projects,
  activeProjectId,
  onNavigate,
  onOpenProjectInStudio,
  onLaunchWithBrush,
  onNewArtwork,
  onDuplicateProject,
  onDeleteProject,
  onImportProjectFile,
}) => {
  const [brushCategory, setBrushCategory] = useState<'all' | BrushCategory>('all');
  const [testBrush, setTestBrush] = useState<BrushConfig>(DEFAULT_BRUSH_PRESETS[4]);
  const [testColor, setTestColor] = useState('#8B73E6');
  const [libSearch, setLibSearch] = useState('');
  const [libCollection, setLibCollection] = useState('All');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const collections = useMemo(() => {
    const set = new Set<string>(['All']);
    for (const p of projects) {
      if (p.collection?.trim()) set.add(p.collection.trim());
    }
    return Array.from(set);
  }, [projects]);

  const filteredProjects = useMemo(() => {
    const q = libSearch.trim().toLowerCase();
    return projects.filter((p) => {
      if (libCollection !== 'All' && p.collection !== libCollection) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.collection.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [projects, libSearch, libCollection]);

  const filteredBrushes =
    brushCategory === 'all'
      ? DEFAULT_BRUSH_PRESETS
      : DEFAULT_BRUSH_PRESETS.filter((b) => b.category === brushCategory);

  return (
    <div className="min-h-screen w-full flex flex-col bg-[#161517] text-[#F2EFE9]">
      {/* Full-Bleed Edge-to-Edge Top Navigation (Zero Left/Right Gaps, 3-Zone Contract) */}
      <header className="sticky top-0 z-40 w-full h-16 px-6 md:px-10 bg-[#1B191D]/95 backdrop-blur-sm border-b border-[#343036] flex items-center justify-between gap-8">
        <button
          onClick={() => onNavigate('home')}
          className="font-[var(--font-display)] text-lg font-bold tracking-tight text-[#F2EFE9] whitespace-nowrap shrink-0 cursor-pointer"
        >
          ArtForge
        </button>

        <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-[#B5AEA6]">
          {([
            ['home', 'Overview'],
            ['brushes', 'Brushes'],
            ['library', 'Library'],
            ['formats', 'Formats'],
          ] as Array<[Exclude<SitePage, 'studio'>, string]>).map(([id, label]) => (
            <button
              key={id}
              onClick={() => onNavigate(id)}
              className={`whitespace-nowrap shrink-0 transition-colors pb-0.5 border-b ${
                currentPage === id
                  ? 'text-[#F2EFE9] border-[#8B73E6]'
                  : 'border-transparent hover:text-[#F2EFE9]'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="shrink-0">
          <button
            onClick={() => onNavigate('studio')}
            className="px-4 py-2 rounded bg-[#8B73E6] hover:bg-[#9C87EE] text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
          >
            Open Studio
          </button>
        </div>
      </header>

      {/* Mobile full-width sub-nav when viewport is narrow */}
      <div className="flex md:hidden w-full border-b border-[#343036] bg-[#1E1C20] divide-x divide-[#343036]">
        {([
          ['home', 'Overview'],
          ['brushes', 'Brushes'],
          ['library', 'Library'],
          ['formats', 'Formats'],
        ] as Array<[Exclude<SitePage, 'studio'>, string]>).map(([id, label]) => (
          <button
            key={id}
            onClick={() => onNavigate(id)}
            className={`flex-1 py-2.5 text-xs font-medium ${
              currentPage === id ? 'bg-[#2B2734] text-[#F2EFE9]' : 'text-[#9B948D]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Main Edge-to-Edge Full-Width Content */}
      <main className="flex-1 w-full">
        {/* ================= LANDING PAGE ================= */}
        {currentPage === 'home' && (
          <div className="w-full">
            {/* 1. Full-Bleed Edge-to-Edge Hero Split */}
            <section className="w-full grid grid-cols-1 lg:grid-cols-12 min-h-[calc(100vh-64px)] border-b border-[#343036]">
              <div className="lg:col-span-5 flex flex-col justify-between p-8 md:p-12 xl:p-16 bg-[#1C1A1E] border-b lg:border-b-0 lg:border-r border-[#343036]">
                <div className="space-y-6 my-auto py-6">
                  <div className="text-xs font-medium text-[#A590F2]">
                    Browser-Native Digital Painting Studio
                  </div>
                  <h1
                    className="font-[var(--font-display)] font-bold tracking-tight text-[#F2EFE9] leading-[1.08]"
                    style={{
                      fontSize: 'clamp(2.35rem, 3.8vw, 3.85rem)',
                      textWrap: 'balance',
                    }}
                  >
                    Direct brushwork on a zero-friction canvas.
                  </h1>
                  <p className="text-base text-[#B5AEA6] leading-relaxed max-w-xl">
                    Paint with tactile pencil, ink, oil impasto, and chisel marker engines on a layered HTML Canvas workspace. Everything runs locally in your browser with IndexedDB autosave and lossless project files.
                  </p>

                  <div className="flex flex-wrap items-center gap-5 pt-2">
                    <button
                      onClick={() => onNavigate('studio')}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded bg-[#8B73E6] hover:bg-[#9C87EE] text-sm font-medium text-white transition-colors whitespace-nowrap"
                    >
                      Launch Studio
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => onNavigate('library')}
                      className="text-sm font-medium text-[#D8D1C9] hover:text-[#F2EFE9] underline underline-offset-4 decoration-[#4D4753] hover:decoration-[#8B73E6] transition-colors whitespace-nowrap"
                    >
                      Browse Local Library ({projects.length})
                    </button>
                  </div>
                </div>

                <div className="pt-8 border-t border-[#322E35] flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#9B948D] font-mono tabular-nums">
                  <span>15 Blend Modes</span>
                  <span aria-hidden="true">·</span>
                  <span>Velocity Pressure</span>
                  <span aria-hidden="true">·</span>
                  <span>Patch Undo Engine</span>
                  <span aria-hidden="true">·</span>
                  <span>PNG / JPEG / SVG / .artforge</span>
                </div>
              </div>

              <div className="lg:col-span-7 relative min-h-[380px] lg:min-h-full bg-[#131215] overflow-hidden">
                <img
                  src={HERO_IMG}
                  alt="Twilight mountain observatory painted with oil impasto brushwork in ArtForge"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover block"
                />
                <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/80 via-black/35 to-transparent flex items-end justify-between px-8 py-6">
                  <div>
                    <div className="text-sm font-medium text-[#F2EFE9]">
                      Alpine Observatory Nocturne
                    </div>
                    <div className="text-xs text-[#C5BEB6]">
                      Oil Impasto & Atmosphere Glaze · Layered Canvas Composition
                    </div>
                  </div>
                  <button
                    onClick={() => onNavigate('studio')}
                    className="text-xs font-medium text-[#F2EFE9] hover:text-[#C5B7F8] underline underline-offset-4 whitespace-nowrap"
                  >
                    Paint Now
                  </button>
                </div>
              </div>
            </section>

            {/* 2. Full-Bleed 4-Column Studio Architecture Strip (Zero Side Margins) */}
            <section className="w-full grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 border-b border-[#343036] divide-y md:divide-y-0 md:divide-x divide-[#343036] bg-[#161517]">
              {[
                {
                  num: '01.',
                  title: 'Layered Compositing',
                  body: 'Create hierarchical layer groups, lock artwork, adjust per-layer opacity, merge stacks, and blend across 15 native Canvas composite modes.',
                },
                {
                  num: '02.',
                  title: 'Expressive Brush Engine',
                  body: 'Procedural graphite tooth, angled calligraphy nibs, bristled oil dabs, and translucent chisel markers with smooth stroke stabilization.',
                },
                {
                  num: '03.',
                  title: 'Color & Harmony Studio',
                  body: 'Interactive HSV color wheel, live RGB/HEX controls, complementary and triadic harmonies, custom swatch palettes, and multi-stop gradients.',
                },
                {
                  num: '04.',
                  title: 'Bounded Patch History',
                  body: 'Every stroke captures only its tight dirty pixel region instead of unbounded full-canvas snapshots, keeping multi-step undo fast and lean.',
                },
              ].map((item) => (
                <div key={item.num} className="p-8 md:p-10 space-y-3">
                  <div className="text-xs font-mono text-[#A590F2] tabular-nums">
                    {item.num}
                  </div>
                  <h2 className="font-[var(--font-display)] text-lg font-semibold text-[#F2EFE9]">
                    {item.title}
                  </h2>
                  <p className="text-sm text-[#B5AEA6] leading-relaxed">{item.body}</p>
                </div>
              ))}
            </section>

            {/* 3. Full-Bleed Split Showcase — Brushwork & Paper Surfaces */}
            <section className="w-full grid grid-cols-1 lg:grid-cols-2 border-b border-[#343036]">
              <div className="min-h-[360px] lg:min-h-[520px] bg-[#1E1C20] overflow-hidden border-b lg:border-b-0 lg:border-r border-[#343036]">
                <img
                  src={BOTANICAL_IMG}
                  alt="Botanical iris ink and watercolor study on textured warm paper"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover block"
                />
              </div>
              <div className="p-8 md:p-14 xl:p-20 flex flex-col justify-center bg-[#211F22] space-y-6">
                <div className="text-xs text-[#A590F2] font-medium">
                  Precision Ink & Paper Surfaces
                </div>
                <h2
                  className="font-[var(--font-display)] text-3xl md:text-4xl font-bold tracking-tight text-[#F2EFE9]"
                  style={{ textWrap: 'balance' }}
                >
                  From crisp fineliner vectors to layered paper washes.
                </h2>
                <p className="text-sm md:text-base text-[#B5AEA6] leading-relaxed max-w-xl">
                  Switch between warm paper, solid color, or transparent backdrops. Vector shapes and clean ink strokes retain geometry for editable SVG export, while soft airbrushes and watercolors accumulate smoothly without alpha-doubling artifacts.
                </p>
                <div className="flex flex-wrap items-center gap-6 pt-2">
                  <button
                    onClick={() => onNavigate('brushes')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded bg-[#2E2939] border border-[#8B73E6]/70 hover:bg-[#3A3348] text-xs font-medium text-[#F2EFE9] transition-colors whitespace-nowrap"
                  >
                    Test Brushes Live
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={onNewArtwork}
                    className="text-xs font-medium text-[#C5BEB6] hover:text-[#F2EFE9] underline underline-offset-4 whitespace-nowrap"
                  >
                    Create Custom Canvas
                  </button>
                </div>
              </div>
            </section>

            {/* 4. Full-Bleed Split Showcase — Selection, Transform & Local Privacy */}
            <section className="w-full grid grid-cols-1 lg:grid-cols-2 border-b border-[#343036]">
              <div className="p-8 md:p-14 xl:p-20 flex flex-col justify-center bg-[#1A181C] space-y-6 order-2 lg:order-1 border-t lg:border-t-0 lg:border-r border-[#343036]">
                <div className="text-xs text-[#A590F2] font-medium">
                  Non-Destructive Workflow & Local Storage
                </div>
                <h2
                  className="font-[var(--font-display)] text-3xl md:text-4xl font-bold tracking-tight text-[#F2EFE9]"
                  style={{ textWrap: 'balance' }}
                >
                  Select, transform, crop, and archive without leaving your browser.
                </h2>
                <p className="text-sm md:text-base text-[#B5AEA6] leading-relaxed max-w-xl">
                  Isolate regions with rectangular or freeform lasso marquees, lift pixels into a live rotate-and-scale transform box, crop directly to selections, and rotate the canvas viewport smoothly while sketching. All artwork stays private inside browser IndexedDB and portable <span className="font-mono text-[#F2EFE9]">.artforge</span> files.
                </p>
                <div className="grid grid-cols-3 gap-6 pt-4 border-t border-[#302C34] max-w-lg">
                  <div>
                    <div className="text-xl font-mono font-semibold text-[#F2EFE9] tabular-nums">
                      0 KB
                    </div>
                    <div className="text-xs text-[#9B948D] mt-0.5">Cloud uploads</div>
                  </div>
                  <div>
                    <div className="text-xl font-mono font-semibold text-[#F2EFE9] tabular-nums">
                      4096 px
                    </div>
                    <div className="text-xs text-[#9B948D] mt-0.5">Max canvas edge</div>
                  </div>
                  <div>
                    <div className="text-xl font-mono font-semibold text-[#F2EFE9] tabular-nums">
                      4 Formats
                    </div>
                    <div className="text-xs text-[#9B948D] mt-0.5">PNG, JPG, SVG, Project</div>
                  </div>
                </div>
              </div>

              <div className="min-h-[360px] lg:min-h-[520px] bg-[#1E1C20] overflow-hidden order-1 lg:order-2">
                <img
                  src={CHARCOAL_IMG}
                  alt="Charcoal and gouache studio still life illustration"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover block"
                />
              </div>
            </section>

            {/* 5. Full-Bleed Local Artworks Strip (Direct Jump Into Studio) */}
            <section className="w-full border-b border-[#343036] bg-[#161517]">
              <div className="w-full px-6 md:px-10 py-6 border-b border-[#343036] flex items-center justify-between gap-4">
                <div>
                  <h2 className="font-[var(--font-display)] text-lg font-semibold text-[#F2EFE9]">
                    Recent Local Artworks
                  </h2>
                  <p className="text-xs text-[#9B948D] mt-0.5">
                    Click any saved canvas to resume painting immediately
                  </p>
                </div>
                <button
                  onClick={() => onNavigate('library')}
                  className="text-xs font-medium text-[#A590F2] hover:text-[#C5B7F8] whitespace-nowrap"
                >
                  Open Full Library →
                </button>
              </div>

              <div className="w-full grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#343036]">
                {projects.slice(0, 3).map((proj) => (
                  <div
                    key={proj.id}
                    onClick={() => onOpenProjectInStudio(proj.id)}
                    className="group cursor-pointer flex flex-col bg-[#1A181C] hover:bg-[#221F26] transition-colors"
                  >
                    <div className="aspect-[16/10] w-full checkerboard-bg overflow-hidden border-b border-[#302C33]">
                      {proj.thumbnailDataUrl ? (
                        <img
                          src={proj.thumbnailDataUrl}
                          alt={proj.title}
                          className="w-full h-full object-contain group-hover:scale-[1.02] transition-transform duration-200"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs text-[#827B74]">
                          Blank Canvas
                        </div>
                      )}
                    </div>
                    <div className="px-6 py-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#F2EFE9] truncate">
                          {proj.title}
                        </div>
                        <div className="text-xs text-[#9B948D] font-mono tabular-nums mt-0.5">
                          {proj.width}×{proj.height}px · {proj.layerCount} layers · {proj.collection}
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-[#8A837C] group-hover:text-[#A590F2] shrink-0 transition-colors" />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* ================= FULL-BLEED BRUSHES PAGE ================= */}
        {currentPage === 'brushes' && (
          <div className="w-full">
            <section className="w-full px-6 md:px-10 py-10 border-b border-[#343036] bg-[#1C1A1E] flex flex-wrap items-end justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <h1 className="font-[var(--font-display)] text-3xl md:text-4xl font-bold tracking-tight text-[#F2EFE9]">
                  Brush Engine & Live Scratchpad
                </h1>
                <p className="text-sm text-[#B5AEA6]">
                  Test every procedural brush tip directly on the canvas below, switch pigment colors, or send a preset straight into the Studio.
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-[#141316] rounded border border-[#322E35]">
                {(['all', 'pencil', 'ink', 'paint', 'marker'] as const).map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setBrushCategory(cat)}
                    className={`px-3 py-1.5 rounded text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                      brushCategory === cat
                        ? 'bg-[#8B73E6] text-white'
                        : 'text-[#9B948D] hover:text-[#F2EFE9]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </section>

            {/* Edge-to-Edge Split: Left Brush List, Right Live Interactive Scratchpad */}
            <section className="w-full grid grid-cols-1 lg:grid-cols-12 border-b border-[#343036]">
              <div className="lg:col-span-5 divide-y divide-[#302C34] border-b lg:border-b-0 lg:border-r border-[#343036] bg-[#19171B]">
                {filteredBrushes.map((b) => {
                  const selected = b.id === testBrush.id;
                  return (
                    <div
                      key={b.id}
                      onClick={() => setTestBrush(b)}
                      className={`px-6 py-4 cursor-pointer transition-colors ${
                        selected ? 'bg-[#292434]' : 'hover:bg-[#221F25]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3 mb-2">
                        <div>
                          <div className="text-sm font-medium text-[#F2EFE9]">{b.name}</div>
                          <div className="text-xs text-[#9B948D] font-mono tabular-nums capitalize">
                            {b.category} · {b.size}px · Hardness {Math.round(b.hardness * 100)}% · Grain{' '}
                            {Math.round(b.texture * 100)}%
                          </div>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onLaunchWithBrush(b);
                          }}
                          className="px-3 py-1.5 rounded bg-[#2E2A33] border border-[#433D4B] hover:border-[#8B73E6] text-xs text-[#F2EFE9] whitespace-nowrap shrink-0"
                        >
                          Use in Studio
                        </button>
                      </div>
                      <div className="rounded bg-[#141316] border border-[#2E2A32] overflow-hidden">
                        <BrushStrokeSample brush={b} color={testColor} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="lg:col-span-7 flex flex-col">
                <div className="px-6 py-3 border-b border-[#343036] bg-[#1E1C21] flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-[#9B948D]">Test Pigment</span>
                    {['#8B73E6', '#F2EFE9', '#E3A45B', '#D46A5E', '#588B76', '#6EA3E6'].map((c) => (
                      <button
                        key={c}
                        onClick={() => setTestColor(c)}
                        className={`w-5 h-5 rounded-sm border ${
                          testColor === c
                            ? 'border-white ring-1 ring-[#8B73E6]'
                            : 'border-[#49444E]'
                        }`}
                        style={{ backgroundColor: c }}
                        title={c}
                      />
                    ))}
                  </div>
                  <button
                    onClick={() => onLaunchWithBrush(testBrush)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-[#8B73E6] hover:bg-[#9C87EE] text-xs font-medium text-white whitespace-nowrap"
                  >
                    Paint with {testBrush.name}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex-1 min-h-[460px]">
                  <InteractiveBrushPad brush={testBrush} color={testColor} />
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ================= FULL-BLEED LIBRARY PAGE ================= */}
        {currentPage === 'library' && (
          <div className="w-full">
            <section className="w-full px-6 md:px-10 py-10 border-b border-[#343036] bg-[#1C1A1E] flex flex-wrap items-end justify-between gap-6">
              <div>
                <h1 className="font-[var(--font-display)] text-3xl md:text-4xl font-bold tracking-tight text-[#F2EFE9]">
                  Artwork Library
                </h1>
                <p className="text-sm text-[#B5AEA6] mt-1">
                  All projects are stored locally in browser IndexedDB · {projects.length} saved artworks
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".artforge,.json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onImportProjectFile(f);
                    e.target.value = '';
                  }}
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded bg-[#2B282E] border border-[#3F3A44] text-xs font-medium text-[#F2EFE9] hover:border-[#8B73E6] whitespace-nowrap"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  Import .artforge
                </button>
                <button
                  onClick={onNewArtwork}
                  className="flex items-center gap-1.5 px-4 py-2 rounded bg-[#8B73E6] hover:bg-[#9C87EE] text-xs font-medium text-white whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New Canvas
                </button>
              </div>
            </section>

            {/* Full-Width Filter Bar */}
            <section className="w-full px-6 md:px-10 py-3.5 border-b border-[#343036] bg-[#18161A] flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {collections.map((col) => (
                  <button
                    key={col}
                    onClick={() => setLibCollection(col)}
                    className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                      libCollection === col
                        ? 'bg-[#2E2939] text-[#F2EFE9] border border-[#8B73E6]/60'
                        : 'text-[#9B948D] hover:text-[#F2EFE9] border border-transparent'
                    }`}
                  >
                    {col}
                  </button>
                ))}
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="w-3.5 h-3.5 text-[#827B74] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={libSearch}
                  onChange={(e) => setLibSearch(e.target.value)}
                  placeholder="Search artworks, collections, tags..."
                  className="w-full pl-9 pr-3 py-1.5 rounded bg-[#141316] border border-[#3B373D] text-xs text-[#F2EFE9] placeholder:text-[#78716B] focus:outline-none focus:border-[#8B73E6]"
                />
              </div>
            </section>

            {/* Edge-to-Edge Full-Width Artwork Grid */}
            <section className="w-full grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 border-b border-[#343036]">
              {filteredProjects.map((proj) => {
                const isCurrent = proj.id === activeProjectId;
                return (
                  <div
                    key={proj.id}
                    className={`flex flex-col border-b border-r border-[#343036] transition-colors ${
                      isCurrent ? 'bg-[#24202D]' : 'bg-[#1A181C] hover:bg-[#201D24]'
                    }`}
                  >
                    <div
                      onClick={() => onOpenProjectInStudio(proj.id)}
                      className="aspect-[16/10] w-full checkerboard-bg cursor-pointer overflow-hidden border-b border-[#302C34]"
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
                    <div className="p-6 flex-1 flex flex-col justify-between gap-4">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="text-base font-medium text-[#F2EFE9] truncate">
                            {proj.title}
                          </h2>
                          {isCurrent && (
                            <span className="text-xs text-[#A590F2] font-medium shrink-0">
                              Active
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#9B948D] font-mono tabular-nums mt-1">
                          {proj.width}×{proj.height}px · {proj.layerCount} layers · {proj.collection}
                        </div>
                        {proj.notes && (
                          <p className="text-xs text-[#9E978F] mt-2 leading-relaxed">
                            {proj.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-[#2E2A32]">
                        <button
                          onClick={() => onOpenProjectInStudio(proj.id)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A590F2] hover:text-[#C5B7F8]"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                          Open in Studio
                        </button>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => onDuplicateProject(proj.id)}
                            className="p-1.5 rounded text-[#B5AEA6] hover:text-[#F2EFE9] hover:bg-[#2F2B34]"
                            title="Duplicate Artwork"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          {projects.length > 1 && (
                            <button
                              onClick={() => onDeleteProject(proj.id)}
                              className="p-1.5 rounded text-[#9B948D] hover:text-[#D46A5E] hover:bg-[#3A2729]"
                              title="Delete Artwork"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </section>
          </div>
        )}

        {/* ================= FULL-BLEED FORMATS & WORKFLOW PAGE ================= */}
        {currentPage === 'formats' && (
          <div className="w-full">
            <section className="w-full px-6 md:px-10 py-10 border-b border-[#343036] bg-[#1C1A1E] flex flex-wrap items-end justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <h1 className="font-[var(--font-display)] text-3xl md:text-4xl font-bold tracking-tight text-[#F2EFE9]">
                  Export Formats & Studio Shortcuts
                </h1>
                <p className="text-sm text-[#B5AEA6]">
                  Deliver web-ready rasters, transparent cutouts, scalable SVG paths, or lossless layered archives directly from your browser.
                </p>
              </div>
              <button
                onClick={() => onNavigate('studio')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded bg-[#8B73E6] hover:bg-[#9C87EE] text-xs font-medium text-white whitespace-nowrap"
              >
                Open Studio Workspace
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </section>

            {/* Full-Bleed 4-Column Format Matrix */}
            <section className="w-full grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 border-b border-[#343036] divide-y md:divide-y-0 md:divide-x divide-[#343036]">
              {[
                {
                  ext: '.PNG',
                  title: 'Lossless Raster',
                  desc: 'Full 32-bit RGBA output with optional transparent background toggle for sprites, stickers, and layered web assets.',
                },
                {
                  ext: '.JPG',
                  title: 'Compact Photographic',
                  desc: 'Flattened canvas export with adjustable quality slider (40%–100%) for sharing sketches and finished paintings.',
                },
                {
                  ext: '.SVG',
                  title: 'Scalable Vector',
                  desc: 'Exports lines, rectangles, ellipses, and clean smooth strokes as real editable SVG paths grouped by layer.',
                },
                {
                  ext: '.ARTFORGE',
                  title: 'Layered Project Archive',
                  desc: 'Complete local JSON archive preserving every layer image, group hierarchy, blend mode, opacity, guide, and metadata.',
                },
              ].map((fmt) => (
                <div key={fmt.ext} className="p-8 md:p-10 space-y-3 bg-[#19171B]">
                  <div className="text-sm font-mono font-semibold text-[#A590F2]">{fmt.ext}</div>
                  <h2 className="font-[var(--font-display)] text-lg font-semibold text-[#F2EFE9]">
                    {fmt.title}
                  </h2>
                  <p className="text-sm text-[#B5AEA6] leading-relaxed">{fmt.desc}</p>
                </div>
              ))}
            </section>

            {/* Full-Bleed Keyboard Shortcut Reference */}
            <section className="w-full grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-[#343036] border-b border-[#343036] bg-[#161517]">
              {[
                {
                  group: 'Drawing & Paint',
                  rows: [
                    ['B', 'Brush tool'],
                    ['E', 'Eraser tool'],
                    ['G', 'Fill bucket'],
                    ['I', 'Color picker / Eyedropper'],
                    ['[ / ]', 'Decrease / increase brush size'],
                    ['X', 'Swap primary & secondary colors'],
                  ],
                },
                {
                  group: 'Shapes & Selections',
                  rows: [
                    ['L / R / O', 'Line, Rectangle, Ellipse'],
                    ['M / W', 'Rect select / Freeform lasso'],
                    ['V', 'Move, scale, and rotate transform'],
                    ['Ctrl+C / X / V', 'Copy, Cut, and Paste selection'],
                    ['Del / Esc', 'Clear selection pixels / Deselect'],
                    ['Enter', 'Apply active transform'],
                  ],
                },
                {
                  group: 'Navigation & History',
                  rows: [
                    ['Space + Drag', 'Pan canvas viewport'],
                    ['Scroll / +/-', 'Zoom in and out'],
                    ['Shift + Scroll', 'Rotate canvas view'],
                    ['0', 'Fit canvas to screen'],
                    ['Tab', 'Toggle full-screen drawing mode'],
                    ['Ctrl+Z / Shift+Z', 'Undo / Redo patch history'],
                  ],
                },
              ].map((col) => (
                <div key={col.group} className="p-8 md:p-10 space-y-4">
                  <h3 className="font-[var(--font-display)] text-base font-semibold text-[#F2EFE9]">
                    {col.group}
                  </h3>
                  <div className="divide-y divide-[#2B2830]">
                    {col.rows.map(([key, action]) => (
                      <div
                        key={key}
                        className="py-2.5 flex items-center justify-between gap-4 text-xs"
                      >
                        <span className="text-[#B5AEA6]">{action}</span>
                        <span className="font-mono text-[#F2EFE9] tabular-nums">{key}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </section>
          </div>
        )}
      </main>

      {/* Full-Bleed Edge-to-Edge Quiet Footer */}
      <footer className="w-full px-6 md:px-10 py-6 bg-[#1B191D] border-t border-[#343036] flex flex-wrap items-center justify-between gap-4 text-xs text-[#9B948D]">
        <div className="flex items-center gap-3">
          <span className="font-[var(--font-display)] font-semibold text-[#F2EFE9]">
            ArtForge
          </span>
          <span aria-hidden="true">·</span>
          <span>Local-first HTML Canvas & SVG painting studio</span>
        </div>
        <div className="flex items-center gap-6">
          <button onClick={() => onNavigate('home')} className="hover:text-[#F2EFE9]">
            Overview
          </button>
          <button onClick={() => onNavigate('brushes')} className="hover:text-[#F2EFE9]">
            Brushes
          </button>
          <button onClick={() => onNavigate('library')} className="hover:text-[#F2EFE9]">
            Library
          </button>
          <button onClick={() => onNavigate('formats')} className="hover:text-[#F2EFE9]">
            Formats
          </button>
          <button onClick={() => onNavigate('studio')} className="text-[#A590F2] hover:text-[#C5B7F8] font-medium">
            Open Studio
          </button>
        </div>
      </footer>
    </div>
  );
};
// PR #047: `SitePage`
// PR #048: `SitePage`
// PR #049: `SitePage`
// PR #050: `SitePage`
// PR #051: `SitePages`
// PR #052: `SitePages`
// PR #053: `SitePages`
