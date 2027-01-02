"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { RotateCcw, Sparkles } from "lucide-react";
import { fmt, solidFaceProps } from "@/lib/iso-solid";
import { ease } from "@/lib/motion";
import { cn } from "@/lib/utils";
import {
  VG_VB_H,
  VG_VB_W,
  VOXEL_PALETTES,
  buildTracePolyline,
  buildVoxelLayer,
  createVoxelCamera,
  layerRestY,
  type BuiltSlabLayer,
  type VoxelGardenKind,
  type VoxelGardenPalette,
} from "@/lib/voxel-garden/scene";

export type { VoxelGardenKind, VoxelGardenPalette };

/** Definition of one stacked layer in `VoxelGardenLayers`. */
export interface VoxelGardenLayer {
  /** Stable unique identifier for this layer. */
  readonly id: string;
  /** Built-in isometric slab drawing (`"beds"`, `"sheets"`, `"stairs"`, `"cubes"`, `"lawn"`) or custom SVG/React node. */
  readonly kind: VoxelGardenKind | ReactNode;
  /** Short name shown beside the colored square swatch and on the accessible layer button. */
  readonly label: string;
  /** Concise single-line explanation displayed under the layer label. */
  readonly description: string;
  /** Optional hex or CSS color override for the slab and swatch; defaults to the active `palette` color. */
  readonly color?: string;
  /** Health score from `0` (weak) to `1` (healthy). Weak layers fade and droop dependent flowers. @default 1 */
  readonly health?: number;
}

/** Definition of one flower-to-bed trace path across the layers. */
export interface VoxelGardenTrace {
  /** Stable unique identifier for this trace (bound to a flower on the lawn). */
  readonly id: string;
  /** Short label describing what this flower represents. */
  readonly label: string;
  /** Ordered list of layer IDs illuminated downward every 160 ms. */
  readonly path: readonly string[];
}

/** Props for `VoxelGardenLayers` (#320). */
export interface VoxelGardenLayersProps {
  /** Ordered layers from top to bottom (matching visual reading order). Defaults to a 5-layer Driftwell budget stack. */
  readonly layers?: readonly VoxelGardenLayer[];
  /** Optional flower traces linking a top bloom down through each supporting layer. */
  readonly traces?: readonly VoxelGardenTrace[];
  /** Controlled active/inspected layer ID, or `null` when none is selected. */
  readonly activeId?: string | null;
  /** Initial active layer ID when uncontrolled. @default null */
  readonly defaultActiveId?: string | null;
  /** Called when a layer is selected or deselected. */
  readonly onActiveChange?: (id: string | null) => void;
  /** Controlled active flower trace ID, or `null` when no trace is active. */
  readonly traceId?: string | null;
  /** Initial trace ID when uncontrolled. @default null */
  readonly defaultTraceId?: string | null;
  /** Called when a flower trace is chosen or cleared. */
  readonly onTraceChange?: (id: string | null) => void;
  /** Visual color palette preset: `"bright"` or `"soft"`. @default "bright" */
  readonly palette?: VoxelGardenPalette;
  /** Optional editorial display title rendered above the diagram. */
  readonly title?: ReactNode;
  /** Additional classes merged onto the root container. */
  readonly className?: string;
}

/** Default five Driftwell household-budget layers (top to bottom). */
export const DEFAULT_VOXEL_LAYERS: readonly VoxelGardenLayer[] = [
  {
    id: "good-days",
    kind: "lawn",
    label: "Good days",
    description: "Calm months that bloom when every layer holds.",
    health: 1,
  },
  {
    id: "savings",
    kind: "cubes",
    label: "Savings",
    description: "Buckets and goals stacked from quiet surpluses.",
    health: 1,
  },
  {
    id: "habits",
    kind: "stairs",
    label: "Habits",
    description: "Weekly routines that step bills and transfers.",
    health: 1,
  },
  {
    id: "receipts",
    kind: "sheets",
    label: "Receipts",
    description: "Every invoice and slip kept crisp and sorted.",
    health: 1,
  },
  {
    id: "rooms",
    kind: "beds",
    label: "Rooms",
    description: "Every room keeps its own small pot.",
    health: 1,
  },
];

/** Default three flower traces for the Driftwell budget garden. */
export const DEFAULT_VOXEL_TRACES: readonly VoxelGardenTrace[] = [
  {
    id: "summer-trip",
    label: "Summer trip",
    path: ["good-days", "savings", "habits", "receipts", "rooms"],
  },
  {
    id: "home-reserve",
    label: "Home reserve",
    path: ["good-days", "savings", "habits", "receipts", "rooms"],
  },
  {
    id: "grocery-calm",
    label: "Grocery calm",
    path: ["good-days", "savings", "habits", "receipts", "rooms"],
  },
];

const BUILTIN_KINDS = new Set<string>(["beds", "sheets", "stairs", "cubes", "lawn"]);
const DROP_STAGGER_MS = 140;
const DROP_DURATION_MS = 460;
const TRACE_STEP_MS = 160;
const SLIDE_FORWARD_X = -32;
const SLIDE_FORWARD_Y = 12;
const LIFT_ABOVE_Y = -20;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

function easeOutCubicBezier(t: number): number {
  const x = clamp01(t);
  if (x === 0 || x === 1) return x;
  const [p1x, p1y, p2x, p2y] = ease.out;
  let u = x;
  for (let i = 0; i < 6; i++) {
    const inv = 1 - u;
    const cx = 3 * inv * inv * u * p1x + 3 * inv * u * u * p2x + u * u * u - x;
    const dx = 3 * inv * inv * p1x + 6 * inv * u * (p2x - p1x) + 3 * u * u * (1 - p2x);
    if (Math.abs(dx) < 1e-5) break;
    u = clamp01(u - cx / dx);
  }
  const inv = 1 - u;
  return 3 * inv * inv * u * p1y + 3 * inv * u * u * p2y + u * u * u;
}

function isBuiltInKind(kind: VoxelGardenLayer["kind"]): kind is VoxelGardenKind {
  return typeof kind === "string" && BUILTIN_KINDS.has(kind);
}

interface PreparedLayerEntry {
  readonly layer: VoxelGardenLayer;
  readonly index: number;
  readonly restY: number;
  readonly built: BuiltSlabLayer;
  readonly health: number;
}

/**
 * Stacked isometric voxel diagram illustrating how a system grows from base beds up to blooming
 * flowers. Slabs drop in lowest-first on view, flowers grow stem then petals cube by cube, hovering
 * or expanding a layer slides it forward while animating its internal pieces, and choosing a flower
 * traces its dependency path downward through the gaps.
 */
export function VoxelGardenLayers({
  layers = DEFAULT_VOXEL_LAYERS,
  traces = DEFAULT_VOXEL_TRACES,
  activeId,
  defaultActiveId = null,
  onActiveChange,
  traceId,
  defaultTraceId = null,
  onTraceChange,
  palette = "bright",
  title,
  className,
}: VoxelGardenLayersProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const rootRef = useRef<HTMLDivElement | null>(null);

  const [uncontrolledActiveId, setUncontrolledActiveId] = useState<string | null>(defaultActiveId);
  const [uncontrolledTraceId, setUncontrolledTraceId] = useState<string | null>(defaultTraceId);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState<string>("");

  const rawActiveId = activeId !== undefined ? activeId : uncontrolledActiveId;
  const currentActiveId = useMemo(
    () => (rawActiveId && layers.some((l) => l.id === rawActiveId) ? rawActiveId : null),
    [rawActiveId, layers],
  );

  const rawTraceId = traceId !== undefined ? traceId : uncontrolledTraceId;
  const currentTrace = useMemo(
    () => (rawTraceId ? traces.find((t) => t.id === rawTraceId) ?? null : null),
    [rawTraceId, traces],
  );
  const currentTraceIndex = useMemo(
    () => (currentTrace ? traces.findIndex((t) => t.id === currentTrace.id) : -1),
    [currentTrace, traces],
  );

  const pal = VOXEL_PALETTES[palette];

  // Build pure isometric polygons once per `layers`, `palette`, or `traces` change.
  const prepared = useMemo<readonly PreparedLayerEntry[]>(() => {
    const cam = createVoxelCamera();
    const traceIds = traces.map((t) => t.id);
    return layers.map((layer, index) => {
      const kind = isBuiltInKind(layer.kind) ? layer.kind : "custom";
      const built = buildVoxelLayer(cam, kind, palette, layer.color, traceIds);
      const rawHealth = layer.health ?? 1;
      const health = Number.isFinite(rawHealth) ? clamp01(rawHealth) : 1;
      return {
        layer,
        index,
        restY: layerRestY(index, layers.length),
        built,
        health,
      };
    });
  }, [layers, palette, traces]);

  // Compute health dependency per flower (if any layer in its trace or the stack is weak, it droops).
  const flowerHealthMap = useMemo(() => {
    const healthById = new Map<string, number>();
    let minOverall = 1;
    for (const p of prepared) {
      healthById.set(p.layer.id, p.health);
      if (p.health < minOverall) minOverall = p.health;
    }
    const byTrace = new Map<string, number>();
    for (const tr of traces) {
      let minH = 1;
      for (const lid of tr.path) {
        const h = healthById.get(lid);
        if (h !== undefined && h < minH) minH = h;
      }
      byTrace.set(tr.id, minH);
    }
    return { byTrace, minOverall };
  }, [prepared, traces]);

  // Paint order in SVG is bottom-to-top so upper slabs always overlap lower slabs cleanly.
  const paintOrder = useMemo(() => [...prepared].reverse(), [prepared]);

  // Precompute active trace geometry in resting coordinates for SSR / reduced-motion accuracy.
  const activeTraceNodes = useMemo(() => {
    if (!currentTrace || prepared.length === 0) return [];
    const slotIdx = (currentTraceIndex >= 0 ? currentTraceIndex : 0) % 3;
    const byId = new Map(prepared.map((p) => [p.layer.id, p]));
    const pts: { layerId: string; index: number; x: number; y: number }[] = [];
    for (const lid of currentTrace.path) {
      const entry = byId.get(lid);
      if (!entry) continue;
      const local = entry.built.traceAnchors[slotIdx] ?? entry.built.traceAnchor;
      pts.push({
        layerId: lid,
        index: entry.index,
        x: VG_VB_W / 2 + local[0],
        y: entry.restY + local[1],
      });
    }
    return pts;
  }, [currentTrace, currentTraceIndex, prepared]);

  const initialTracePoly = useMemo(
    () => buildTracePolyline(activeTraceNodes.map((n) => [n.x, n.y] as const)),
    [activeTraceNodes],
  );

  // DOM refs for direct imperative updates inside a single sleeping rAF loop (zero React re-renders per frame).
  const layerGroupRefs = useRef<Record<string, SVGGElement | null>>({});
  const sheetTopRefs = useRef<Record<string, SVGGElement | null>>({});
  const cubeItemRefs = useRef<Record<string, SVGGElement | null>>({});
  const stairGlowRefs = useRef<Record<string, SVGPathElement | null>>({});
  const bedHighlightRefs = useRef<Record<string, SVGGElement | null>>({});
  const flowerStemRefs = useRef<Record<string, SVGGElement | null>>({});
  const flowerVoxelRefs = useRef<Record<string, SVGGElement | null>>({});
  const flowerHeadRefs = useRef<Record<string, SVGGElement | null>>({});
  const traceHaloRef = useRef<SVGPathElement | null>(null);
  const tracePathRef = useRef<SVGPathElement | null>(null);
  const traceClipRectRef = useRef<SVGRectElement | null>(null);
  const traceNodeRefs = useRef<(SVGCircleElement | null)[]>([]);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const configRef = useRef({
    prepared,
    emphasizedId: hoveredId ?? currentActiveId,
    activeId: currentActiveId,
    trace: currentTrace,
    traceIndex: currentTraceIndex,
    flowerHealthMap,
  });
  const traceStartRef = useRef<number>(currentTrace ? 0 : -1);
  const prevTraceIdRef = useRef<string | null>(currentTrace?.id ?? null);
  const wakeRef = useRef<() => void>(() => {});

  useEffect(() => {
    const nextTraceId = currentTrace?.id ?? null;
    if (nextTraceId !== prevTraceIdRef.current) {
      prevTraceIdRef.current = nextTraceId;
      traceStartRef.current = nextTraceId ? performance.now() : -1;
    }
    configRef.current = {
      prepared,
      emphasizedId: hoveredId ?? currentActiveId,
      activeId: currentActiveId,
      trace: currentTrace,
      traceIndex: currentTraceIndex,
      flowerHealthMap,
    };
    wakeRef.current();
  }, [prepared, hoveredId, currentActiveId, currentTrace, currentTraceIndex, flowerHealthMap]);

  const setActive = useCallback(
    (nextId: string | null, announce?: string) => {
      if (activeId === undefined) setUncontrolledActiveId(nextId);
      onActiveChange?.(nextId);
      if (announce !== undefined) setAnnouncement(announce);
    },
    [activeId, onActiveChange],
  );

  const setTrace = useCallback(
    (nextId: string | null, announce?: string) => {
      if (traceId === undefined) setUncontrolledTraceId(nextId);
      onTraceChange?.(nextId);
      if (announce !== undefined) setAnnouncement(announce);
    },
    [traceId, onTraceChange],
  );

  const toggleLayer = useCallback(
    (layer: VoxelGardenLayer) => {
      if (currentActiveId === layer.id) {
        setActive(null, `Collapsed ${layer.label}.`);
      } else {
        const healthPct = Math.round(clamp01(layer.health ?? 1) * 100);
        const healthNote = healthPct < 100 ? ` Health ${healthPct} percent.` : "";
        setActive(layer.id, `Expanded ${layer.label}: ${layer.description}${healthNote}`);
      }
    },
    [currentActiveId, setActive],
  );

  const toggleTrace = useCallback(
    (tr: VoxelGardenTrace) => {
      if (currentTrace?.id === tr.id) {
        setTrace(null, `Cleared trace for ${tr.label}.`);
      } else {
        const names = tr.path
          .map((id) => layers.find((l) => l.id === id)?.label ?? id)
          .join(" to ");
        setTrace(tr.id, `Tracing ${tr.label} from ${names}.`);
      }
    },
    [currentTrace, layers, setTrace],
  );

  const handleRootKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (event.key !== "Escape") return;
      if (currentActiveId) {
        event.preventDefault();
        const returnId = currentActiveId;
        setActive(null, "Collapsed active layer.");
        buttonRefs.current[returnId]?.focus();
      } else if (currentTrace) {
        event.preventDefault();
        setTrace(null, "Cleared active trace.");
      }
    },
    [currentActiveId, currentTrace, setActive, setTrace],
  );

  // Single sleeping rAF loop for entrance drop-in, flower growth, hover slide/micro-motion, and trace travel.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const mq = typeof window !== "undefined" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    let reduced = mq?.matches ?? false;
    let inView = false;
    let hidden = typeof document !== "undefined" ? document.hidden : false;
    let rafId = 0;
    let lastTs = 0;
    let introStarted = false;
    let introElapsedMs = reduced ? 9999 : 0;
    let microClock = 0;

    const count = configRef.current.prepared.length;
    const dxCur = new Float32Array(Math.max(1, count));
    const dyCur = new Float32Array(Math.max(1, count));

    const applyFrame = (now: number, dt: number, instant: boolean) => {
      const cfg = configRef.current;
      const list = cfg.prepared;
      const n = list.length;
      if (n === 0) return false;

      const emphIdx = cfg.emphasizedId ? list.findIndex((p) => p.layer.id === cfg.emphasizedId) : -1;
      const totalDropMs = Math.max(0, n - 1) * DROP_STAGGER_MS + DROP_DURATION_MS;
      const flowerPhaseMs = Math.max(0, introElapsedMs - totalDropMs);

      let moving = false;

      // 1. Update each slab's entrance drop + interactive slide/lift + internal micro-animations.
      const layerOffsets = new Map<string, { x: number; y: number }>();

      for (let i = 0; i < n; i++) {
        const entry = list[i];
        const id = entry.layer.id;
        // Lowest slab drops first: reverse index `n - 1 - i`
        const dropDelay = (n - 1 - i) * DROP_STAGGER_MS;
        const dropT = reduced ? 1 : easeOutCubicBezier((introElapsedMs - dropDelay) / DROP_DURATION_MS);
        const dropOffsetY = (1 - dropT) * -46;

        const targetDx = emphIdx === i ? SLIDE_FORWARD_X : 0;
        const targetDy =
          emphIdx === i ? SLIDE_FORWARD_Y : emphIdx >= 0 && i < emphIdx ? LIFT_ABOVE_Y : 0;

        if (instant || reduced) {
          dxCur[i] = targetDx;
          dyCur[i] = targetDy;
        } else {
          const alpha = 1 - Math.exp(-dt * 13);
          dxCur[i] += (targetDx - dxCur[i]) * alpha;
          dyCur[i] += (targetDy - dyCur[i]) * alpha;
          if (Math.abs(targetDx - dxCur[i]) > 0.15 || Math.abs(targetDy - dyCur[i]) > 0.15) {
            moving = true;
          } else {
            dxCur[i] = targetDx;
            dyCur[i] = targetDy;
          }
        }

        const tx = VG_VB_W / 2 + dxCur[i];
        const ty = entry.restY + dyCur[i] + dropOffsetY;
        layerOffsets.set(id, { x: tx, y: ty });

        // Compute trace illumination boost for this layer
        let traceStepActive = false;
        let traceElapsedSteps = 999;
        if (cfg.trace) {
          const stepPos = cfg.trace.path.indexOf(id);
          if (stepPos >= 0) {
            traceElapsedSteps = reduced
              ? cfg.trace.path.length
              : traceStartRef.current >= 0
                ? (now - traceStartRef.current) / TRACE_STEP_MS
                : cfg.trace.path.length;
            traceStepActive = traceElapsedSteps >= stepPos;
            if (!reduced && traceElapsedSteps < cfg.trace.path.length + 0.5) moving = true;
          }
        }

        const g = layerGroupRefs.current[id];
        if (g) {
          g.setAttribute("transform", `translate(${fmt(tx)} ${fmt(ty)})`);
          // Weak layers fade smoothly; non-traced layers dim slightly when tracing
          const baseHealthOp = 0.52 + entry.health * 0.48;
          const traceDim = cfg.trace && !traceStepActive && cfg.trace.path.includes(id) ? 0.88 : 1;
          const finalOp = clamp01(dropT * baseHealthOp * traceDim);
          g.style.opacity = fmt(finalOp);
          const sat = entry.health < 0.85 ? Math.max(0.32, entry.health) : 1;
          g.style.filter = sat < 0.99 ? `saturate(${fmt(sat)})` : "";
        }

        const isActiveLayer = emphIdx === i || (cfg.trace !== null && traceStepActive);
        if (!reduced && emphIdx === i) moving = true;

        // Per-kind internal animations
        if (entry.built.sheetStacks) {
          for (const st of entry.built.sheetStacks) {
            const topG = sheetTopRefs.current[`${id}-${st.index}`];
            if (!topG) continue;
            if (!reduced && emphIdx === i && st.index === 3) {
              const wave = 0.5 - 0.5 * Math.cos(microClock * 3.2);
              const liftY = -8 * wave;
              const angle = -6.5 * wave;
              topG.setAttribute(
                "transform",
                `translate(0 ${fmt(liftY)}) rotate(${fmt(angle)} ${fmt(st.pivot[0])} ${fmt(st.pivot[1])})`,
              );
            } else if (!reduced && emphIdx === i && st.index === 2) {
              const wave = 0.5 - 0.5 * Math.cos(microClock * 3.2 - 0.7);
              topG.setAttribute("transform", `translate(0 ${fmt(-4 * wave)})`);
            } else {
              topG.setAttribute("transform", "");
            }
          }
        }

        if (entry.built.cubeItems) {
          for (const c of entry.built.cubeItems) {
            const cg = cubeItemRefs.current[`${id}-${c.key}`];
            if (!cg) continue;
            if (!reduced && (emphIdx === i || (traceStepActive && c.isHighlight))) {
              const lift = c.isHighlight
                ? -11 * (0.65 + 0.35 * Math.sin(microClock * 4.2))
                : c.isRaised && emphIdx === i
                  ? -6 * (0.5 + 0.5 * Math.sin(microClock * 3.4 + 1.1))
                  : 0;
              cg.setAttribute("transform", lift !== 0 ? `translate(0 ${fmt(lift)})` : "");
            } else {
              cg.setAttribute("transform", "");
            }
          }
        }

        if (entry.built.stairSteps) {
          const stepCount = entry.built.stairSteps.length;
          for (let sIdx = 0; sIdx < stepCount; sIdx++) {
            const glow = stairGlowRefs.current[`${id}-${sIdx}`];
            if (!glow) continue;
            if (isActiveLayer) {
              const litIdx = reduced ? stepCount - 1 : Math.floor(microClock * 4.2) % stepCount;
              const dist = Math.abs(sIdx - litIdx);
              const op = reduced ? (sIdx === 2 ? 0.45 : 0.14) : dist === 0 ? 0.62 : dist === 1 ? 0.24 : 0;
              glow.style.opacity = fmt(op);
            } else {
              glow.style.opacity = "0";
            }
          }
        }

        if (entry.built.highlightBedFaces) {
          const bg = bedHighlightRefs.current[id];
          if (bg) {
            if (!reduced && (emphIdx === i || traceStepActive)) {
              const lift = -4.5 * (0.6 + 0.4 * Math.sin(microClock * 4.2));
              bg.setAttribute("transform", `translate(0 ${fmt(lift)})`);
            } else {
              bg.setAttribute("transform", "");
            }
          }
        }

        if (entry.built.flowers) {
          for (const fl of entry.built.flowers) {
            const fKey = `${id}-f${fl.index}`;
            const flHealth = fl.traceId
              ? cfg.flowerHealthMap.byTrace.get(fl.traceId) ?? cfg.flowerHealthMap.minOverall
              : cfg.flowerHealthMap.minOverall;
            const droopAmt = flHealth < 0.85 ? (0.85 - flHealth) / 0.85 : 0;
            const droopDeg = droopAmt * 18;
            const droopY = droopAmt * 5;

            const stemDelay = fl.index * 55;
            const stemT = reduced ? 1 : easeOutCubicBezier((flowerPhaseMs - stemDelay) / 220);
            const stemEl = flowerStemRefs.current[fKey];
            if (stemEl) {
              const sway = !reduced && emphIdx === i ? Math.sin(microClock * 3.8 + fl.index) * 3.2 : 0;
              const rot = droopDeg + sway;
              stemEl.setAttribute(
                "transform",
                `translate(${fmt(fl.basePt[0])} ${fmt(fl.basePt[1] + droopY)}) rotate(${fmt(rot)}) scale(1 ${fmt(Math.max(0.01, stemT))}) translate(${fmt(-fl.basePt[0])} ${fmt(-fl.basePt[1])})`,
              );
              stemEl.style.opacity = fmt(stemT > 0.02 ? 1 - droopAmt * 0.25 : 0);
            }

            const headEl = flowerHeadRefs.current[fKey];
            if (headEl) {
              const sway = !reduced && emphIdx === i ? Math.sin(microClock * 3.8 + fl.index) * 3.2 : 0;
              const rot = droopDeg + sway;
              const bob = !reduced && emphIdx === i ? -2.5 * (0.5 + 0.5 * Math.sin(microClock * 4.4 + fl.index)) : 0;
              headEl.setAttribute(
                "transform",
                `translate(${fmt(fl.basePt[0])} ${fmt(fl.basePt[1] + droopY + bob)}) rotate(${fmt(rot)}) translate(${fmt(-fl.basePt[0])} ${fmt(-fl.basePt[1])})`,
              );
              headEl.style.opacity = fmt(1 - droopAmt * 0.22);
            }

            // Grow petals cube by cube after stem reaches full height
            for (let vIdx = 0; vIdx < fl.bloomVoxels.length; vIdx++) {
              const vEl = flowerVoxelRefs.current[`${fKey}-v${vIdx}`];
              if (!vEl) continue;
              const vDelay = stemDelay + 170 + vIdx * 48;
              const vT = reduced ? 1 : easeOutCubicBezier((flowerPhaseMs - vDelay) / 180);
              vEl.style.opacity = fmt(vT);
              if (vT < 0.999) {
                const lift = (1 - vT) * 6;
                vEl.setAttribute("transform", `translate(0 ${fmt(lift)})`);
              } else {
                vEl.setAttribute("transform", "");
              }
            }
          }
        }
      }

      // 2. Update animated trace polyline through the current live layer offsets.
      if (cfg.trace && tracePathRef.current && traceHaloRef.current && traceClipRectRef.current) {
        const slotIdx = (cfg.traceIndex >= 0 ? cfg.traceIndex : 0) % 3;
        const pts: [number, number][] = [];
        for (const lid of cfg.trace.path) {
          const entry = list.find((p) => p.layer.id === lid);
          const off = layerOffsets.get(lid);
          if (!entry || !off) continue;
          const local = entry.built.traceAnchors[slotIdx] ?? entry.built.traceAnchor;
          pts.push([off.x + local[0], off.y + local[1]]);
        }
        const poly = buildTracePolyline(pts);
        traceHaloRef.current.setAttribute("d", poly.d);
        tracePathRef.current.setAttribute("d", poly.d);

        const totalTraceMs = Math.max(1, (pts.length - 1) * TRACE_STEP_MS);
        const progress = reduced
          ? 1
          : traceStartRef.current >= 0
            ? clamp01((now - traceStartRef.current) / totalTraceMs)
            : 1;
        const minY = pts.length > 0 ? pts[0][1] - 10 : 0;
        const maxY = pts.length > 0 ? pts[pts.length - 1][1] + 10 : VG_VB_H;
        const clipH = Math.max(0, (maxY - minY) * progress);
        traceClipRectRef.current.setAttribute("y", fmt(minY));
        traceClipRectRef.current.setAttribute("height", fmt(clipH));

        for (let k = 0; k < pts.length; k++) {
          const node = traceNodeRefs.current[k];
          if (!node) continue;
          node.setAttribute("cx", fmt(pts[k][0]));
          node.setAttribute("cy", fmt(pts[k][1]));
          const threshold = pts.length <= 1 ? 0 : k / (pts.length - 1);
          const show = reduced || progress >= threshold - 0.02;
          node.style.opacity = show ? "1" : "0";
        }
        if (!reduced && progress < 1) moving = true;
      }

      // Keep running until entrance drop + flower cube-by-cube bloom settles
      const fullIntroMs = totalDropMs + 7 * 55 + 170 + 5 * 48 + 200;
      if (!reduced && introStarted && introElapsedMs < fullIntroMs) {
        moving = true;
      }

      return moving;
    };

    const tick = (now: number) => {
      rafId = 0;
      if (hidden || !inView) return;
      const dt = lastTs === 0 ? 0.016 : Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      if (introStarted && !reduced) {
        introElapsedMs += dt * 1000;
      }
      if (!reduced) {
        microClock += dt;
      }

      const keepRunning = applyFrame(now, dt, false);
      if (keepRunning && !reduced) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const schedule = () => {
      if (rafId || hidden || !inView) return;
      if (reduced) {
        applyFrame(performance.now(), 0.016, true);
        return;
      }
      lastTs = 0;
      rafId = requestAnimationFrame(tick);
    };

    wakeRef.current = () => {
      if (reduced) {
        applyFrame(performance.now(), 0.016, true);
      } else {
        schedule();
      }
    };

    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver(
        (entries) => {
          const visible = entries[0]?.isIntersecting ?? true;
          inView = visible;
          if (visible) {
            if (!introStarted) introStarted = true;
            schedule();
          } else if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
          }
        },
        { threshold: 0.12 },
      );
      io.observe(root);
    } else {
      inView = true;
      introStarted = true;
      schedule();
    }

    const onVis = () => {
      hidden = document.hidden;
      if (hidden && rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!hidden && inView) {
        schedule();
      }
    };

    const onMotion = (e: MediaQueryListEvent) => {
      reduced = e.matches;
      if (reduced) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        introElapsedMs = 9999;
        applyFrame(performance.now(), 0.016, true);
      } else {
        schedule();
      }
    };

    document.addEventListener("visibilitychange", onVis);
    mq?.addEventListener("change", onMotion);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      io?.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      mq?.removeEventListener("change", onMotion);
      wakeRef.current = () => {};
    };
  }, [prepared.length]);

  const activeTraceDescription = useMemo(() => {
    if (!currentTrace) return null;
    const names = currentTrace.path.map((id) => layers.find((l) => l.id === id)?.label ?? id);
    return `${currentTrace.label}: ${names.join(" → ")}`;
  }, [currentTrace, layers]);

  const emphasizedId = hoveredId ?? currentActiveId;

  return (
    <section
      ref={rootRef}
      onKeyDown={handleRootKeyDown}
      className={cn(
        "@container relative w-full overflow-hidden rounded-2xl border border-border bg-background px-4 py-6 text-foreground @min-[640px]:px-8 @min-[640px]:py-9",
        className,
      )}
    >
      {title ? (
        <div className="mb-4 max-w-md @min-[640px]:mb-2">
          {typeof title === "string" ? (
            <h2 className="text-3xl font-semibold tracking-[-0.03em] text-balance text-foreground @min-[640px]:text-4xl">
              {title}
            </h2>
          ) : (
            title
          )}
        </div>
      ) : null}

      {/* Main diagram stage: centered SVG stack with alternating left/right labels on wide containers */}
      <div className="relative mx-auto flex w-full max-w-[780px] flex-col items-center gap-5 @min-[640px]:block">
        <div className="mx-auto w-full max-w-[330px] @min-[640px]:w-[min(350px,48cqw)] @min-[640px]:max-w-[360px]">
          <svg
            aria-hidden="true"
            viewBox={`0 0 ${VG_VB_W} ${VG_VB_H}`}
            className="block h-auto w-full select-none"
            onPointerLeave={() => setHoveredId(null)}
            onPointerCancel={() => setHoveredId(null)}
          >
            <defs>
              <clipPath id={`${uid}-trace-clip`}>
                <rect
                  ref={traceClipRectRef}
                  x="0"
                  y="0"
                  width={VG_VB_W}
                  height={VG_VB_H}
                />
              </clipPath>
            </defs>

            {paintOrder.map((entry) => {
              const id = entry.layer.id;
              const b = entry.built;
              const isCustom = !isBuiltInKind(entry.layer.kind);

              return (
                <g
                  key={id}
                  ref={(el) => {
                    layerGroupRefs.current[id] = el;
                  }}
                  transform={`translate(${fmt(VG_VB_W / 2)} ${fmt(entry.restY)})`}
                  className="cursor-pointer"
                  onPointerEnter={() => setHoveredId(id)}
                  onPointerLeave={() => setHoveredId((prev) => (prev === id ? null : prev))}
                  onClick={() => toggleLayer(entry.layer)}
                >
                  {b.baseFaces.map((face, fIdx) => (
                    <path key={`b-${fIdx}`} {...solidFaceProps(face)} />
                  ))}

                  {b.highlightBedFaces ? (
                    <g
                      ref={(el) => {
                        bedHighlightRefs.current[id] = el;
                      }}
                    >
                      {b.highlightBedFaces.map((face, fIdx) => (
                        <path key={`hb-${fIdx}`} {...solidFaceProps(face)} />
                      ))}
                    </g>
                  ) : null}

                  {b.sheetStacks
                    ? b.sheetStacks.map((st) => (
                        <g key={`sh-${st.index}`}>
                          {st.baseFaces.map((face, fIdx) => (
                            <path key={`sb-${fIdx}`} {...solidFaceProps(face)} />
                          ))}
                          <g
                            ref={(el) => {
                              sheetTopRefs.current[`${id}-${st.index}`] = el;
                            }}
                          >
                            {st.topFaces.map((face, fIdx) => (
                              <path key={`st-${fIdx}`} {...solidFaceProps(face)} />
                            ))}
                          </g>
                        </g>
                      ))
                    : null}

                  {b.stairSteps
                    ? b.stairSteps.map((st) => (
                        <g key={`sr-${st.stepIndex}`}>
                          {st.faces.map((face, fIdx) => (
                            <path key={`sf-${fIdx}`} {...solidFaceProps(face)} />
                          ))}
                          {st.topFaceD ? (
                            <path
                              ref={(el) => {
                                stairGlowRefs.current[`${id}-${st.stepIndex}`] = el;
                              }}
                              d={st.topFaceD}
                              fill="#ffffff"
                              opacity="0"
                              className="pointer-events-none"
                            />
                          ) : null}
                        </g>
                      ))
                    : null}

                  {b.cubeItems
                    ? b.cubeItems.map((cube) => (
                        <g
                          key={cube.key}
                          ref={(el) => {
                            cubeItemRefs.current[`${id}-${cube.key}`] = el;
                          }}
                        >
                          {cube.faces.map((face, fIdx) => (
                            <path key={`cf-${fIdx}`} {...solidFaceProps(face)} />
                          ))}
                        </g>
                      ))
                    : null}

                  {b.flowers
                    ? b.flowers.map((fl) => {
                        const fKey = `${id}-f${fl.index}`;
                        const linkedTrace = fl.traceId
                          ? traces.find((t) => t.id === fl.traceId)
                          : undefined;
                        return (
                          <g
                            key={fKey}
                            className={linkedTrace ? "cursor-pointer" : undefined}
                            onClick={
                              linkedTrace
                                ? (event) => {
                                    event.stopPropagation();
                                    toggleTrace(linkedTrace);
                                  }
                                : undefined
                            }
                          >
                            <g
                              ref={(el) => {
                                flowerStemRefs.current[fKey] = el;
                              }}
                            >
                              {fl.stemFaces.map((face, fIdx) => (
                                <path key={`stf-${fIdx}`} {...solidFaceProps(face)} />
                              ))}
                            </g>
                            <g
                              ref={(el) => {
                                flowerHeadRefs.current[fKey] = el;
                              }}
                            >
                              {fl.bloomVoxels.map((voxelFaces, vIdx) => (
                                <g
                                  key={`v-${vIdx}`}
                                  ref={(el) => {
                                    flowerVoxelRefs.current[`${fKey}-v${vIdx}`] = el;
                                  }}
                                >
                                  {voxelFaces.map((face, fIdx) => (
                                    <path key={`vf-${fIdx}`} {...solidFaceProps(face)} />
                                  ))}
                                </g>
                              ))}
                            </g>
                          </g>
                        );
                      })
                    : null}

                  {isCustom ? <g>{entry.layer.kind}</g> : null}
                </g>
              );
            })}

            {/* Thin downward trace beam through the vertical gaps */}
            {currentTrace && activeTraceNodes.length >= 2 ? (
              <g className="pointer-events-none">
                <g clipPath={`url(#${uid}-trace-clip)`}>
                  <path
                    ref={traceHaloRef}
                    d={initialTracePoly.d}
                    fill="none"
                    stroke="var(--background)"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeOpacity="0.82"
                  />
                  <path
                    ref={tracePathRef}
                    d={initialTracePoly.d}
                    fill="none"
                    stroke={pal.traceStroke}
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
                {activeTraceNodes.map((node, idx) => (
                  <circle
                    key={`${node.layerId}-${idx}`}
                    ref={(el) => {
                      traceNodeRefs.current[idx] = el;
                    }}
                    cx={fmt(node.x)}
                    cy={fmt(node.y)}
                    r={idx === 0 || idx === activeTraceNodes.length - 1 ? 5 : 3.5}
                    fill={pal.traceStroke}
                    stroke="var(--background)"
                    strokeWidth="2"
                  />
                ))}
              </g>
            ) : null}
          </svg>
        </div>

        {/* Ordered accessible layer list: alternates right/left on wide containers, stacks below on mobile */}
        <ol
          aria-label="Garden layers from top to bottom"
          className="flex w-full list-none flex-col gap-2 p-0 @min-[640px]:pointer-events-none @min-[640px]:absolute @min-[640px]:inset-0"
        >
          {prepared.map((entry) => {
            const { layer, index, built, restY, health } = entry;
            const isRight = index % 2 === 0;
            const isExpanded = currentActiveId === layer.id;
            const isEmphasized = emphasizedId === layer.id;
            const inTrace = currentTrace ? currentTrace.path.includes(layer.id) : false;
            const topPct = fmt((restY / VG_VB_H) * 100);
            const healthPct = Math.round(health * 100);

            return (
              <li
                key={layer.id}
                style={{ "--vg-top": `${topPct}%` } as CSSProperties}
                className={cn(
                  "@min-[640px]:pointer-events-auto @min-[640px]:absolute @min-[640px]:top-[var(--vg-top)] @min-[640px]:w-[min(210px,26cqw)] @min-[640px]:-translate-y-1/2",
                  isRight ? "@min-[640px]:right-0" : "@min-[640px]:left-0",
                )}
              >
                <button
                  ref={(el) => {
                    buttonRefs.current[layer.id] = el;
                  }}
                  type="button"
                  aria-expanded={isExpanded}
                  onMouseEnter={() => setHoveredId(layer.id)}
                  onMouseLeave={() => setHoveredId((prev) => (prev === layer.id ? null : prev))}
                  onFocus={() => setHoveredId(layer.id)}
                  onBlur={() => setHoveredId((prev) => (prev === layer.id ? null : prev))}
                  onClick={() => toggleLayer(layer)}
                  className={cn(
                    "group flex min-h-11 w-full cursor-pointer flex-col items-start gap-1 rounded-xl border border-transparent px-3 py-2 text-left transition-colors",
                    "hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                    isExpanded && "border-border bg-muted/75",
                    inTrace && !isExpanded && "border-border/80 bg-muted/40",
                    health < 0.75 && "opacity-75",
                  )}
                >
                  <span className="flex items-center gap-2">
                    {palette === "soft" && isRight ? (
                      <span
                        aria-hidden="true"
                        className="hidden h-px w-3 bg-border @min-[640px]:inline-block"
                      />
                    ) : null}
                    <span
                      aria-hidden="true"
                      className={cn(
                        "inline-block size-2.5 shrink-0 rounded-[2px] transition-transform",
                        isEmphasized && "scale-125",
                      )}
                      style={{ backgroundColor: built.swatchColor }}
                    />
                    {palette === "soft" && !isRight ? (
                      <span
                        aria-hidden="true"
                        className="hidden h-px w-3 bg-border @min-[640px]:inline-block"
                      />
                    ) : null}
                    {healthPct < 100 ? (
                      <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                        {healthPct}%
                      </span>
                    ) : null}
                  </span>
                  <span className="text-sm font-semibold tracking-[-0.01em] text-foreground">
                    {layer.label}
                  </span>
                  <span className="text-xs leading-snug text-muted-foreground">
                    {layer.description}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Trace selector bar & textual description of the downward trace */}
      {traces.length > 0 ? (
        <div className="mt-5 flex flex-col items-start justify-between gap-3 border-t border-border/70 pt-4 @min-[520px]:flex-row @min-[520px]:items-center">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Trace a flower downward">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Sparkles className="size-3.5" aria-hidden="true" />
              Trace a flower
            </span>
            {traces.map((tr) => {
              const selected = currentTrace?.id === tr.id;
              return (
                <button
                  key={tr.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleTrace(tr)}
                  className={cn(
                    "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors",
                    "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                    selected
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-background text-foreground hover:bg-muted",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="size-2 rounded-full"
                    style={{ backgroundColor: selected ? "currentColor" : pal.highlight }}
                  />
                  {tr.label}
                </button>
              );
            })}
            {currentTrace ? (
              <button
                type="button"
                onClick={() => setTrace(null, "Cleared active trace.")}
                className="inline-flex min-h-11 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                Clear
              </button>
            ) : null}
          </div>

          {activeTraceDescription ? (
            <p className="text-xs font-medium text-muted-foreground">{activeTraceDescription}</p>
          ) : null}
        </div>
      ) : null}

      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
    </section>
  );
}
