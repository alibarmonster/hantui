"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { ChevronRight, RotateCcw } from "lucide-react";
import {
  FLAT_PITCH,
  ISO_PITCH,
  createCamera,
  isoPathProps,
  type IsoPalette,
  type IsoPath,
  type IsoPathAttrs,
} from "@/lib/iso-line";
import { LAYER_THICKNESS, buildLayer, type LayerKind } from "@/lib/iso-parts/layers";
import { duration, ease } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** Built-in isometric hardware layer drawing kinds. */
export type ExplodedLayerKind = LayerKind;

/** Mode controlling how layer separation progress is driven when `progress` is uncontrolled. */
export type ExplodedLayersTrigger = "scroll" | "view" | "manual";

/** Context passed to custom layer `render` callbacks. */
export interface ExplodedLayerRenderContext {
  /** Whether the layer is rendered in the isometric stack (`"iso"`) or front-facing flat inspection (`"flat"`). */
  readonly mode: "iso" | "flat";
  /** Whether this layer is currently expanded for inspection. */
  readonly active: boolean;
  /** Resolved CSS color token for ink strokes and shaded walls. */
  readonly ink: string;
  /** Resolved CSS color token for lit body surfaces. */
  readonly body: string;
  /** Resolved CSS color token for callout markers and trace accents. */
  readonly markerColor: string;
}

/** Definition for one layer inside `ExplodedLayers`. */
export interface ExplodedLayerItem {
  /** Stable unique identifier for this layer. */
  readonly id: string;
  /** Built-in isometric hardware drawing (`"plate"`, `"pads"`, `"sensor"`, `"board"`, or `"frame"`). */
  readonly kind?: ExplodedLayerKind;
  /** Custom SVG artwork rendered inside the layer `<g>` centered at `[0, 0]`. Overrides `kind` when provided. */
  readonly render?: ReactNode | ((context: ExplodedLayerRenderContext) => ReactNode);
  /** Short name shown beside the leader line and on the interactive trigger button. */
  readonly label: string;
  /** Concise summary shown beneath the layer label. */
  readonly description: string;
  /** Extended technical note revealed when the layer is clicked and turned flat for inspection. */
  readonly detail?: string;
  /** Optional `[x, y]` offset in SVG units from the layer center for the callout marker. Built-in kinds supply a calibrated marker. */
  readonly marker?: readonly [number, number];
}

/** Props for the `ExplodedLayers` technical assembly showcase. */
export interface ExplodedLayersProps extends Omit<ComponentProps<"section">, "title" | "children" | "ref"> {
  /** Ordered layers from top to bottom (matching visual reading and keyboard order). Defaults to a 3-layer pressure mat assembly. */
  readonly layers?: readonly ExplodedLayerItem[];
  /** Controlled separation progress from `0` (assembled) to `1` (pulled apart). Overrides `trigger` when provided. */
  readonly progress?: number;
  /** Initial separation progress when uncontrolled in `"manual"` trigger mode. @default 1 */
  readonly defaultProgress?: number;
  /** Called when the user scrubs the separation slider in `"manual"` trigger mode. */
  readonly onProgressChange?: (progress: number) => void;
  /** How separation is driven when `progress` is uncontrolled: `"view"` plays once on entering view (1.4 s), `"scroll"` follows scroll passively, `"manual"` displays a slider. @default "view" */
  readonly trigger?: ExplodedLayersTrigger;
  /** Vertical separation spacing in world units between consecutive layers when fully pulled apart. @default 172 */
  readonly gap?: number;
  /** Controlled id of the layer currently inspected flat in front, or `null` when none is selected. */
  readonly activeId?: string | null;
  /** Initial inspected layer id when uncontrolled. @default null */
  readonly defaultActiveId?: string | null;
  /** Called whenever a layer is selected for inspection or returned to the stack (`null`). */
  readonly onActiveChange?: (id: string | null) => void;
  /** Stroke and shaded-face ink color for the technical drawing. Defaults to a theme-aware mineral ink. */
  readonly ink?: string;
  /** Lit body fill color for the technical drawing. Defaults to a theme-aware paper/stone fill. */
  readonly body?: string;
  /** Accent color for callout ring markers, mobile numbered badges, and active trace pulses. Defaults to a theme-aware vermilion accent. */
  readonly markerColor?: string;
  /** Large display headline shown at the top left. Pass `null` to omit. @default "Under the surface" */
  readonly title?: ReactNode;
  /** Semantic heading level rendered for `title`. @default "h2" */
  readonly as?: "h1" | "h2" | "h3";
  /** Optional brand wordmark or logo placed in the bottom-left footer corner. */
  readonly brand?: ReactNode;
  /** Short technical view label in the bottom-right footer corner. Pass `null` to omit. @default "Exploded view" */
  readonly caption?: ReactNode;
  /** Additional classes merged onto the root `<section>`. */
  readonly className?: string;
}

/* ----------------------------------------------------------------------------------- constants */

const ISO_SCALE = 1.54;
const FLAT_SCALE = 1.68;
const Z_TO_Y = Math.cos(ISO_PITCH) * ISO_SCALE;
const HOVER_SLIDE_SVG = 24;
const VIEW_INTRO_MS = 1400;
const LAYER_STAGGER_MS = 90;
const WIDE_BREAKPOINT_PX = 576;
const TRACE_SWEEP_SPEED = 42;
const MARKER_RADIUS_DESKTOP = 8.5;

const SVG_PALETTE: IsoPalette = { body: "var(--el-body)", ink: "var(--el-ink)" };
const DEFAULT_TITLE = (
  <>
    Under the
    <br />
    surface
  </>
);

const DEFAULT_LAYERS: readonly ExplodedLayerItem[] = [
  {
    id: "skin",
    kind: "pads",
    label: "Skin",
    description: "A soft elastomer deck meets the contact load.",
    detail:
      "Twelve stepped tactile rings distribute vertical load evenly across the active matrix while isolating lateral shear from the sensor cells beneath.",
  },
  {
    id: "sensor",
    kind: "sensor",
    label: "Sensing sheet",
    description: "Resistance shifts across twelve cells as load moves.",
    detail:
      "Serpentine piezoresistive cells route along 45-degree bus traces into an eight-conductor flexible tail ending in rigid contact fingers.",
  },
  {
    id: "base",
    kind: "frame",
    label: "Base",
    description: "A rigid chassis holds every layer in alignment.",
    detail:
      "Six chamfered relief windows cut weight without losing torsional stiffness, while four stepped corner standoffs register every upper sheet.",
  },
];

/* -------------------------------------------------------------------------------- pure helpers */

interface Bounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

interface PreparedLayer {
  readonly item: ExplodedLayerItem;
  readonly index: number;
  readonly isoAttrs: readonly IsoPathAttrs[];
  readonly flatAttrs: readonly IsoPathAttrs[];
  readonly isoTracePaths: readonly string[];
  readonly flatTracePaths: readonly string[];
  readonly hasTraces: boolean;
  readonly markerX: number;
  readonly markerY: number;
  readonly flatMarkerX: number;
  readonly flatMarkerY: number;
  readonly stackedY: number;
  readonly explodedY: number;
  readonly flatCenterX: number;
  readonly flatCenterY: number;
  readonly flatFitScale: number;
}

interface PreparedScene {
  readonly layers: readonly PreparedLayer[];
  readonly vbX: number;
  readonly vbY: number;
  readonly vbW: number;
  readonly vbH: number;
  readonly flatStageX: number;
  readonly flatStageY: number;
}

interface LeaderGeometry {
  readonly x1: number;
  readonly x2: number;
  readonly minY: number;
  readonly maxY: number;
}

interface LayerAnimState {
  posP: number;
  markerP: number;
  leaderP: number;
  labelP: number;
  slideX: number;
  isoOpacity: number;
  flatP: number;
  traceAlpha: number;
}

const r2 = (n: number): number => Math.round(n * 100) / 100;
const clamp01 = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);

/** Cubic-bezier evaluator matching `ease.out` (`[0.22, 1, 0.36, 1]`) from `src/lib/motion.ts`. */
function easeOutMotion(t: number): number {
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

function measurePathsBounds(paths: readonly IsoPath[]): Bounds {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of paths) {
    const nums = p.d.match(/-?\d+(?:\.\d+)?/g);
    if (!nums) continue;
    for (let i = 0; i + 1 < nums.length; i += 2) {
      const x = Number(nums[i]);
      const y = Number(nums[i + 1]);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  return Number.isFinite(minX) ? { minX, maxX, minY, maxY } : { minX: -155, maxX: 155, minY: -96, maxY: 96 };
}

function buildPreparedScene(items: readonly ExplodedLayerItem[], gap: number): PreparedScene {
  const count = items.length;
  const isoCam = createCamera({ scale: ISO_SCALE, origin: [0, 0] });
  const flatCam = createCamera({ yaw: 0, pitch: FLAT_PITCH, scale: FLAT_SCALE, origin: [0, 0] });
  const clampedGap = Math.max(60, Math.min(280, gap));

  const built = items.map((item, index) => {
    if (item.render === undefined && item.kind !== undefined) {
      const iso = buildLayer(isoCam, item.kind, { id: item.id, zOffset: 0 });
      const flat = buildLayer(flatCam, item.kind, { id: item.id, zOffset: 0 });
      return {
        item,
        index,
        thickness: LAYER_THICKNESS[item.kind],
        isoAttrs: iso.paths.map((p) => isoPathProps(p, SVG_PALETTE)),
        flatAttrs: flat.paths.map((p) => isoPathProps(p, SVG_PALETTE)),
        isoTracePaths: iso.paths.filter((p) => p.tag === "trace" && p.kind === "detail").map((p) => p.d),
        flatTracePaths: flat.paths.filter((p) => p.tag === "trace" && p.kind === "detail").map((p) => p.d),
        isoBox: measurePathsBounds(iso.paths),
        flatBox: measurePathsBounds(flat.paths),
        markerX: r2(item.marker ? item.marker[0] : iso.markerPoint.x),
        markerY: r2(item.marker ? item.marker[1] : iso.markerPoint.y),
        flatMarkerX: r2(item.marker ? item.marker[0] : flat.markerPoint.x),
        flatMarkerY: r2(item.marker ? item.marker[1] : flat.markerPoint.y),
      };
    }
    return {
      item,
      index,
      thickness: 16,
      isoAttrs: [] as readonly IsoPathAttrs[],
      flatAttrs: [] as readonly IsoPathAttrs[],
      isoTracePaths: [] as readonly string[],
      flatTracePaths: [] as readonly string[],
      isoBox: { minX: -155, maxX: 155, minY: -96, maxY: 96 },
      flatBox: { minX: -120, maxX: 120, minY: -145, maxY: 145 },
      markerX: r2(item.marker ? item.marker[0] : 0),
      markerY: r2(item.marker ? item.marker[1] : -12),
      flatMarkerX: r2(item.marker ? item.marker[0] : 0),
      flatMarkerY: r2(item.marker ? item.marker[1] : -12),
    };
  });

  // Compute physical stacked Z positions bottom-to-top so thicker boards never clip into upper layers.
  const zStacked = new Array<number>(count).fill(0);
  for (let i = count - 2; i >= 0; i--) {
    zStacked[i] = zStacked[i + 1] + Math.max(18, (built[i + 1].thickness + built[i].thickness) * 0.55 + 4);
  }
  const midStacked = count > 0 ? (zStacked[0] + zStacked[count - 1]) / 2 : 0;
  const midIndex = (count - 1) / 2;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const positioned = built.map((entry, i) => {
    const stackedY = r2(-(zStacked[i] - midStacked) * Z_TO_Y);
    const explodedY = r2(-((midIndex - i) * clampedGap) * Z_TO_Y);
    minX = Math.min(minX, entry.isoBox.minX);
    maxX = Math.max(maxX, entry.isoBox.maxX);
    minY = Math.min(minY, entry.isoBox.minY + Math.min(stackedY, explodedY));
    maxY = Math.max(maxY, entry.isoBox.maxY + Math.max(stackedY, explodedY));
    return { ...entry, stackedY, explodedY };
  });

  if (!Number.isFinite(minX)) {
    minX = -160;
    maxX = 160;
    minY = -120;
    maxY = 120;
  }

  const padLeft = HOVER_SLIDE_SVG + 14;
  const padRight = 16;
  const padY = 14;
  let vbX = r2(minX - padLeft);
  let vbW = r2(maxX - minX + padLeft + padRight);
  let vbY = r2(minY - padY);
  let vbH = r2(maxY - minY + padY * 2);

  if (vbH < 340) {
    vbY = r2(vbY - (340 - vbH) / 2);
    vbH = 340;
  }
  if (vbW < 380) {
    vbX = r2(vbX - (380 - vbW) / 2);
    vbW = 380;
  }

  const flatStageX = r2(vbX + vbW / 2);
  const flatStageY = r2(vbY + vbH / 2);

  const layers: PreparedLayer[] = positioned.map((entry) => {
    const fw = Math.max(1, entry.flatBox.maxX - entry.flatBox.minX);
    const fh = Math.max(1, entry.flatBox.maxY - entry.flatBox.minY);
    return {
      item: entry.item,
      index: entry.index,
      isoAttrs: entry.isoAttrs,
      flatAttrs: entry.flatAttrs,
      isoTracePaths: entry.isoTracePaths,
      flatTracePaths: entry.flatTracePaths,
      hasTraces: entry.isoTracePaths.length > 0 || entry.flatTracePaths.length > 0,
      markerX: entry.markerX,
      markerY: entry.markerY,
      flatMarkerX: entry.flatMarkerX,
      flatMarkerY: entry.flatMarkerY,
      stackedY: entry.stackedY,
      explodedY: entry.explodedY,
      flatCenterX: r2((entry.flatBox.minX + entry.flatBox.maxX) / 2),
      flatCenterY: r2((entry.flatBox.minY + entry.flatBox.maxY) / 2),
      flatFitScale: r2(Math.min(1.18, (vbW * 0.78) / fw, (vbH * 0.74) / fh)),
    };
  });

  return { layers, vbX, vbY, vbW, vbH, flatStageX, flatStageY };
}

function findScrollContainer(el: HTMLElement): HTMLElement | null {
  let node = el.parentElement;
  while (node && node !== document.body && node !== document.documentElement) {
    const overflowY = getComputedStyle(node).overflowY;
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight - node.clientHeight >= 80) {
      return node;
    }
    node = node.parentElement;
  }
  return null;
}

function computeScrollProgress(el: HTMLElement, scrollParent: HTMLElement | null): number {
  const rect = el.getBoundingClientRect();
  const vh = scrollParent ? scrollParent.clientHeight || 1 : window.innerHeight || 1;
  const docH = scrollParent
    ? scrollParent.scrollHeight
    : Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight ?? 0);
  const maxScroll = Math.max(0, docH - vh);
  // Short preview pages without enough vertical scroll room show the assembly pulled apart.
  if (maxScroll < 80) return 1;

  const relTop = scrollParent ? rect.top - scrollParent.getBoundingClientRect().top : rect.top;
  const scrollPos = scrollParent ? scrollParent.scrollTop : window.scrollY || document.documentElement.scrollTop || 0;
  const docTop = relTop + scrollPos;
  const startTop = vh * 0.88;
  const endTop = Math.min(startTop - 80, Math.max(vh * 0.34, docTop - maxScroll + 24));
  if (startTop <= endTop) return 1;
  return clamp01((startTop - relTop) / (startTop - endTop));
}

function renderCustomLayer(render: ExplodedLayerItem["render"], mode: "iso" | "flat", active: boolean): ReactNode {
  return typeof render === "function"
    ? render({ mode, active, ink: "var(--el-ink)", body: "var(--el-body)", markerColor: "var(--el-marker)" })
    : render;
}

/* ------------------------------------------------------------------------------ ExplodedLayers */

/**
 * Isometric technical assembly diagram whose layers pull apart smoothly on view, scroll, or manual
 * scrub, connecting each part's ring marker to an accessible button label with measured dotted
 * leader lines. Hovering or focusing slides a layer forward and dims siblings; clicking turns the
 * layer flat to face the viewer with extended technical notes and animated signal traces.
 */
export function ExplodedLayers({
  layers = DEFAULT_LAYERS,
  progress,
  defaultProgress = 1,
  onProgressChange,
  trigger = "view",
  gap = 172,
  activeId,
  defaultActiveId = null,
  onActiveChange,
  ink,
  body,
  markerColor,
  title = DEFAULT_TITLE,
  as: Heading = "h2",
  brand,
  caption = "Exploded view",
  className,
  style,
  ...props
}: ExplodedLayersProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");

  const [uncontrolledActiveId, setUncontrolledActiveId] = useState<string | null>(defaultActiveId);
  const rawActiveId = activeId !== undefined ? activeId : uncontrolledActiveId;
  const currentActiveId = useMemo(
    () => (rawActiveId && layers.some((l) => l.id === rawActiveId) ? rawActiveId : null),
    [rawActiveId, layers],
  );

  const [manualProgress, setManualProgress] = useState<number>(() => clamp01(defaultProgress));
  const [announcement, setAnnouncement] = useState<string>("");

  // Build every isometric and flat SVG path string once whenever `layers` or `gap` change.
  const scene = useMemo(() => buildPreparedScene(layers, gap), [layers, gap]);
  const isoPaintOrder = useMemo(() => [...scene.layers].reverse(), [scene.layers]);

  // DOM refs for direct imperative updates (zero React re-renders per frame).
  const rootRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const drawingSvgRef = useRef<SVGSVGElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const leaderSvgRef = useRef<SVGSVGElement>(null);

  const isoGroupRefs = useRef<Record<string, SVGGElement | null>>({});
  const markerGroupRefs = useRef<Record<string, SVGGElement | null>>({});
  const hoverRingRefs = useRef<Record<string, SVGCircleElement | null>>({});
  const flatGroupRefs = useRef<Record<string, SVGGElement | null>>({});
  const isoTraceRefs = useRef<Record<string, SVGGElement | null>>({});
  const flatTraceRefs = useRef<Record<string, SVGGElement | null>>({});
  const leaderGroupRefs = useRef<Record<string, SVGGElement | null>>({});
  const leaderHaloRefs = useRef<Record<string, SVGPathElement | null>>({});
  const leaderPathRefs = useRef<Record<string, SVGPathElement | null>>({});
  const leaderClipRectRefs = useRef<Record<string, SVGRectElement | null>>({});
  const itemRefs = useRef<Record<string, HTMLLIElement | null>>({});
  const anchorRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const titleRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Mutable interaction & layout refs read inside the single rAF loop.
  const leadersRef = useRef<Record<string, LeaderGeometry>>({});
  const svgScaleRef = useRef<number>(1);
  const isWideRef = useRef<boolean>(true);
  const activeIdRef = useRef<string | null>(currentActiveId);
  const focusedIdRef = useRef<string | null>(null);
  const hoveredIdRef = useRef<string | null>(null);
  const modalityRef = useRef<"pointer" | "keyboard">("pointer");
  const lastPointerRef = useRef<{ x: number; y: number }>({ x: -1, y: -1 });
  const controlledProgressRef = useRef<number | undefined>(progress);
  const manualProgressRef = useRef<number>(manualProgress);
  const triggerRef = useRef<ExplodedLayersTrigger>(trigger);
  const wakeRef = useRef<() => void>(() => {});
  const onActiveChangeRef = useRef(onActiveChange);
  const isControlledActiveRef = useRef(activeId !== undefined);

  useEffect(() => {
    activeIdRef.current = currentActiveId;
    controlledProgressRef.current = progress;
    manualProgressRef.current = manualProgress;
    triggerRef.current = trigger;
    onActiveChangeRef.current = onActiveChange;
    isControlledActiveRef.current = activeId !== undefined;
    wakeRef.current();
  }, [currentActiveId, progress, manualProgress, trigger, onActiveChange, activeId]);

  const setActiveLayer = useCallback((nextId: string | null, announceText?: string) => {
    if (!isControlledActiveRef.current) setUncontrolledActiveId(nextId);
    onActiveChangeRef.current?.(nextId);
    if (announceText !== undefined) setAnnouncement(announceText);
  }, []);

  const toggleLayer = useCallback(
    (id: string) => {
      const target = layers.find((l) => l.id === id);
      if (!target) return;
      if (activeIdRef.current === id) {
        setActiveLayer(null, `Returned ${target.label} to exploded stack.`);
      } else {
        setActiveLayer(id, `Inspecting ${target.label} top view. Press Escape to return to stack.`);
      }
    },
    [layers, setActiveLayer],
  );

  const closeInspection = useCallback(
    (returnFocusId?: string | null) => {
      const idToReturn = returnFocusId ?? activeIdRef.current;
      if (!idToReturn) return;
      const target = layers.find((l) => l.id === idToReturn);
      setActiveLayer(null, target ? `Returned ${target.label} to exploded stack.` : "Returned to exploded stack.");
      buttonRefs.current[idToReturn]?.focus();
    },
    [layers, setActiveLayer],
  );

  // Escape returns both the active flat layer and keyboard focus to its button.
  useEffect(() => {
    if (!currentActiveId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      const root = rootRef.current;
      const activeEl = document.activeElement;
      if (root && activeEl && activeEl !== document.body && !root.contains(activeEl)) return;
      event.preventDefault();
      modalityRef.current = "keyboard";
      hoveredIdRef.current = null;
      closeInspection(currentActiveId);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [currentActiveId, closeInspection]);

  // Once-per-layout leader measurement + single sleeping rAF loop.
  useEffect(() => {
    const root = rootRef.current;
    const stage = stageRef.current;
    const drawingSvg = drawingSvgRef.current;
    if (!root || !stage || !drawingSvg) return;

    const count = scene.layers.length;
    const scrollParent = findScrollContainer(root);
    const motionMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reducedMotion = motionMq.matches;
    let isVisible = true;
    let tabVisible = document.visibilityState !== "hidden";
    let disposed = false;
    let rafId = 0;
    let resizeTimer: ReturnType<typeof setTimeout> | undefined;
    let lastFrameTime = 0;
    let lastStageW = -1;
    let lastSvgH = -1;
    let lastListH = -1;

    let introStarted = false;
    let introElapsed = reducedMotion ? VIEW_INTRO_MS : 0;
    let scrollProgress = triggerRef.current === "scroll" ? computeScrollProgress(root, scrollParent) : 1;

    const initialP =
      controlledProgressRef.current !== undefined
        ? clamp01(controlledProgressRef.current)
        : triggerRef.current === "manual"
          ? manualProgressRef.current
          : triggerRef.current === "scroll"
            ? reducedMotion
              ? 1
              : scrollProgress
            : reducedMotion
              ? 1
              : 0;

    const anim: LayerAnimState[] = scene.layers.map((layer) => {
      const isAct = activeIdRef.current === layer.item.id;
      const anyAct = activeIdRef.current !== null;
      return {
        posP: initialP,
        markerP: initialP > 0.65 ? 1 : 0,
        leaderP: initialP > 0.78 ? 1 : 0,
        labelP: initialP > 0.78 ? 1 : 0.38,
        slideX: 0,
        isoOpacity: anyAct ? (isAct ? 0 : 0.14) : 1,
        flatP: isAct ? 1 : 0,
        traceAlpha: isAct ? 1 : 0,
      };
    });

    let traceClock = 0;

    function measureLeaders(force = false) {
      if (disposed || !stage || !drawingSvg) return;
      const stageRect = stage.getBoundingClientRect();
      const svgRect = drawingSvg.getBoundingClientRect();
      if (stageRect.width <= 0 || svgRect.width <= 0 || svgRect.height <= 0) return;
      const listH = listRef.current?.offsetHeight ?? 0;
      if (
        !force &&
        Math.abs(stageRect.width - lastStageW) < 1 &&
        Math.abs(svgRect.height - lastSvgH) < 1 &&
        Math.abs(listH - lastListH) < 1
      ) {
        return;
      }
      lastStageW = stageRect.width;
      lastSvgH = svgRect.height;

      isWideRef.current = stageRect.width >= WIDE_BREAKPOINT_PX;
      const scale = Math.min(svgRect.width / scene.vbW, svgRect.height / scene.vbH);
      svgScaleRef.current = scale;

      if (leaderSvgRef.current) {
        leaderSvgRef.current.setAttribute("viewBox", `0 0 ${r2(stageRect.width)} ${r2(stageRect.height)}`);
      }

      if (!isWideRef.current) {
        for (const layer of scene.layers) {
          itemRefs.current[layer.item.id]?.style.setProperty("--el-mt", "0px");
        }
        leadersRef.current = {};
        return;
      }

      const renderedW = scene.vbW * scale;
      const renderedH = scene.vbH * scale;
      const svgOffX = svgRect.left - stageRect.left + (svgRect.width - renderedW) / 2;
      const svgOffY = svgRect.top - stageRect.top + (svgRect.height - renderedH) / 2;

      // Align desktop labels to their exploded marker Ys cleanly without overlapping siblings.
      const listEl = listRef.current;
      if (listEl) {
        for (const layer of scene.layers) {
          itemRefs.current[layer.item.id]?.style.setProperty("--el-mt", "0px");
        }
        const listTop = listEl.getBoundingClientRect().top - stageRect.top;
        let cursorY = 0;
        for (let i = 0; i < count; i++) {
          const layer = scene.layers[i];
          const itemEl = itemRefs.current[layer.item.id];
          const btnEl = buttonRefs.current[layer.item.id];
          if (!itemEl || !btnEl) continue;
          // An open (or still closing) detail panel must not move the labels below it.
          const itemH = btnEl.getBoundingClientRect().bottom - itemEl.getBoundingClientRect().top;
          const markerScreenY = svgOffY + (layer.explodedY + layer.markerY - scene.vbY) * scale;
          const desiredTop = markerScreenY - listTop - 4;
          const minTop = i === 0 ? 0 : cursorY + 12;
          const actualTop = Math.max(minTop, desiredTop);
          itemEl.style.setProperty("--el-mt", `${r2(Math.max(0, actualTop - cursorY))}px`);
          cursorY = actualTop + itemH;
        }
      }

      lastListH = listEl?.offsetHeight ?? 0;

      // Leaders are hidden while a layer is inspected; closing it resizes the list and measures again.
      if (activeIdRef.current !== null) return;

      const measured: Record<string, LeaderGeometry> = {};
      let prevItemBottom = -Infinity;

      for (const layer of scene.layers) {
        const id = layer.item.id;
        const itemEl = itemRefs.current[id];
        const anchorEl = anchorRefs.current[id];
        const titleEl = titleRefs.current[id];
        const btnEl = buttonRefs.current[id];
        if (!itemEl || !btnEl) continue;

        const itemRect = itemEl.getBoundingClientRect();
        const anchorRect = (anchorEl ?? itemEl).getBoundingClientRect();
        const titleRect = (titleEl ?? btnEl).getBoundingClientRect();
        const btnRect = btnEl.getBoundingClientRect();

        const x1 = r2(titleRect.left - stageRect.left);
        const labelRight = btnRect.right - stageRect.left;
        const markerScreenX = svgOffX + (layer.markerX - scene.vbX) * scale;
        const markerScreenY = svgOffY + (layer.explodedY + layer.markerY - scene.vbY) * scale;
        const x2 = r2(Math.max(x1 + 24, markerScreenX - (MARKER_RADIUS_DESKTOP * scale + 5)));
        const y2 = r2(markerScreenY);

        const bandTop = Math.max(prevItemBottom + 6, itemRect.top - stageRect.top - 10);
        const bandBottom = titleRect.top - stageRect.top - 5;
        const anchorY = r2(anchorRect.top - stageRect.top + 1);

        let d: string;
        let y1: number;
        if (y2 >= bandTop && y2 <= bandBottom) {
          y1 = y2;
          d = `M${x1} ${y2}L${x2} ${y2}`;
        } else {
          y1 = anchorY;
          const elbowStart = Math.min(x2 - 14, Math.max(x1 + 24, labelRight + 10));
          const diag = Math.min(Math.abs(y2 - y1), Math.max(0, x2 - elbowStart - 10));
          d = `M${x1} ${y1}L${r2(elbowStart)} ${y1}L${r2(elbowStart + diag)} ${y2}L${x2} ${y2}`;
        }

        const minY = Math.min(y1, y2);
        const maxY = Math.max(y1, y2);
        measured[id] = { x1, x2, minY, maxY };

        leaderHaloRefs.current[id]?.setAttribute("d", d);
        leaderPathRefs.current[id]?.setAttribute("d", d);
        const clipRect = leaderClipRectRefs.current[id];
        if (clipRect) {
          clipRect.setAttribute("x", String(r2(x1 - 4)));
          clipRect.setAttribute("y", String(r2(minY - 8)));
          clipRect.setAttribute("width", String(r2(Math.max(1, x2 - x1 + 8))));
          clipRect.setAttribute("height", String(r2(Math.max(16, maxY - minY + 16))));
        }

        prevItemBottom = itemRect.bottom - stageRect.top;
      }

      leadersRef.current = measured;
      applyVisuals();
    }

    function applyVisuals() {
      const active = activeIdRef.current;
      const emphasized = active ?? focusedIdRef.current ?? hoveredIdRef.current;
      const scale = svgScaleRef.current || 1;
      const wide = isWideRef.current;

      for (let i = 0; i < count; i++) {
        const layer = scene.layers[i];
        const id = layer.item.id;
        const st = anim[i];

        const isoG = isoGroupRefs.current[id];
        if (isoG) {
          const y = layer.stackedY + (layer.explodedY - layer.stackedY) * st.posP;
          const layerScale = 1 - (active !== null && active !== id ? st.flatP * 0.04 : 0) + st.flatP * 0.06;
          isoG.setAttribute(
            "transform",
            layerScale === 1
              ? `translate(${r2(st.slideX)} ${r2(y)})`
              : `translate(${r2(st.slideX)} ${r2(y)}) scale(${r2(layerScale)})`,
          );
          isoG.style.opacity = String(r2(clamp01(st.isoOpacity)));
        }

        const markerG = markerGroupRefs.current[id];
        if (markerG) {
          const popScale =
            st.markerP <= 0
              ? 0.01
              : st.markerP < 0.7
                ? (st.markerP / 0.7) * 1.14
                : 1.14 - ((st.markerP - 0.7) / 0.3) * 0.14;
          markerG.setAttribute(
            "transform",
            `translate(${layer.markerX} ${layer.markerY}) scale(${r2(reducedMotion ? 1 : popScale)})`,
          );
          markerG.style.opacity = String(r2(reducedMotion ? 1 : clamp01(st.markerP * 1.6)));
        }

        const hoverRing = hoverRingRefs.current[id];
        if (hoverRing) hoverRing.style.opacity = emphasized === id && active === null ? "0.9" : "0";

        const flatG = flatGroupRefs.current[id];
        if (flatG) {
          if (st.flatP <= 0.002) {
            flatG.style.opacity = "0";
            flatG.style.pointerEvents = "none";
          } else {
            const sc = reducedMotion ? layer.flatFitScale : layer.flatFitScale * (0.86 + 0.14 * st.flatP);
            const rot = reducedMotion ? 0 : (1 - st.flatP) * -7;
            flatG.setAttribute(
              "transform",
              `translate(${scene.flatStageX} ${scene.flatStageY}) rotate(${r2(rot)}) scale(${r2(sc)}) translate(${r2(-layer.flatCenterX)} ${r2(-layer.flatCenterY)})`,
            );
            flatG.style.opacity = String(r2(clamp01(st.flatP)));
            flatG.style.pointerEvents = st.flatP > 0.5 ? "auto" : "none";
          }
        }

        if (layer.hasTraces) {
          const isoTraceG = isoTraceRefs.current[id];
          const flatTraceG = flatTraceRefs.current[id];
          const showIso = active === null && emphasized === id ? 0.5 : 0;
          if (isoTraceG) isoTraceG.style.opacity = String(r2(reducedMotion ? showIso * 0.7 : showIso));
          if (flatTraceG) {
            const alpha = reducedMotion ? st.traceAlpha * 0.55 : st.traceAlpha * 0.92;
            flatTraceG.style.opacity = String(r2(alpha));
            if (alpha > 0.01 && !reducedMotion) {
              const children = flatTraceG.children;
              for (let c = 0; c < children.length; c++) {
                const offset = 100 - ((traceClock * TRACE_SWEEP_SPEED + c * 9) % 100);
                (children[c] as SVGPathElement).setAttribute("stroke-dashoffset", String(r2(offset)));
              }
            }
          }
        }

        const leaderG = leaderGroupRefs.current[id];
        const clipRect = leaderClipRectRefs.current[id];
        const geom = leadersRef.current[id];
        if (leaderG && clipRect && geom && wide) {
          const leaderVis = active !== null ? 0 : st.leaderP;
          const dimFactor = emphasized !== null && emphasized !== id && active === null ? 0.24 : 1;
          leaderG.style.opacity = String(r2(clamp01(leaderVis > 0.01 ? dimFactor : 0)));

          const span = Math.max(1, geom.x2 - geom.x1 + 8);
          const hoverRingPad = emphasized === id && active === null ? 4.5 * scale : 0;
          const rightEdge = geom.x2 + 4 - Math.max(0, -st.slideX * scale) - hoverRingPad;
          const clipScale = clamp01(((rightEdge - (geom.x1 - 4)) * leaderVis) / span);
          clipRect.setAttribute(
            "transform",
            `translate(${r2(rightEdge)} 0) scale(${r2(clipScale)} 1) translate(${r2(-(geom.x2 + 4))} 0)`,
          );
        }

        const itemEl = itemRefs.current[id];
        if (itemEl) {
          const baseOpacity = emphasized === id ? 1 : st.labelP;
          const dimMul =
            active !== null ? (active === id ? 1 : 0.42) : emphasized !== null && emphasized !== id ? 0.44 : 1;
          itemEl.style.opacity = String(r2(clamp01(baseOpacity * dimMul)));
          const liftY = reducedMotion ? 0 : (1 - st.labelP) * 6;
          itemEl.style.transform = liftY > 0.05 ? `translateY(${r2(liftY)}px)` : "";
        }
      }
    }

    function step(now: number) {
      rafId = 0;
      if (disposed || !isVisible || !tabVisible) return;

      const dt = Math.min(0.05, Math.max(0.001, lastFrameTime > 0 ? (now - lastFrameTime) / 1000 : 1 / 60));
      // The opening keeps real time on slow devices instead of stretching with each long frame.
      const introDt = lastFrameTime > 0 ? Math.min(0.25, (now - lastFrameTime) / 1000) : dt;
      lastFrameTime = now;

      const active = activeIdRef.current;
      const emphasized = active ?? focusedIdRef.current ?? hoveredIdRef.current;
      const mode = triggerRef.current;
      const controlled = controlledProgressRef.current;
      let needsMore = false;

      if (controlled === undefined && mode === "view" && !reducedMotion && introStarted && introElapsed < VIEW_INTRO_MS) {
        introElapsed = Math.min(VIEW_INTRO_MS, introElapsed + introDt * 1000);
        if (introElapsed < VIEW_INTRO_MS) needsMore = true;
      }

      const staggerStepMs = count > 1 ? Math.min(LAYER_STAGGER_MS, 420 / (count - 1)) : 0;
      const scalarProgress =
        controlled !== undefined
          ? clamp01(controlled)
          : mode === "manual"
            ? manualProgressRef.current
            : mode === "scroll"
              ? reducedMotion
                ? 1
                : scrollProgress
              : 1;

      const rate = 1 - Math.exp(-dt / (duration.base * 0.42));
      const fastRate = 1 - Math.exp(-dt / (duration.quick * 0.45));
      let activeHasTraces = false;

      for (let i = 0; i < count; i++) {
        const layer = scene.layers[i];
        const id = layer.item.id;
        const st = anim[i];

        let targetPosP: number;
        let targetMarkerP: number;
        let targetLeaderP: number;
        let targetLabelP: number;

        if (controlled === undefined && mode === "view") {
          if (reducedMotion) {
            targetPosP = 1;
            targetMarkerP = 1;
            targetLeaderP = 1;
            targetLabelP = 1;
          } else {
            const startMs = i * staggerStepMs;
            targetPosP = easeOutMotion(clamp01((introElapsed - startMs) / 700));
            const arrivedMs = introElapsed - (startMs + 500);
            targetMarkerP = clamp01(arrivedMs / 210);
            targetLeaderP = easeOutMotion(clamp01((arrivedMs - 90) / 280));
            targetLabelP = 0.22 + 0.78 * easeOutMotion(clamp01((arrivedMs - 170) / 260));
          }
        } else if (reducedMotion) {
          targetPosP = scalarProgress;
          targetMarkerP = scalarProgress > 0.2 ? 1 : 0;
          targetLeaderP = scalarProgress > 0.2 ? 1 : 0;
          targetLabelP = 1;
        } else {
          const s = count > 1 ? Math.min(0.08, 0.24 / (count - 1)) : 0;
          const localP = clamp01((scalarProgress - i * s) / Math.max(0.2, 1 - (count - 1) * s));
          targetPosP = easeOutMotion(localP);
          targetMarkerP = clamp01((localP - 0.58) / 0.24);
          targetLeaderP = easeOutMotion(clamp01((localP - 0.68) / 0.26));
          targetLabelP = 0.36 + 0.64 * easeOutMotion(clamp01((localP - 0.74) / 0.26));
        }

        const isAct = active === id;
        const anyAct = active !== null;
        const targetSlideX = reducedMotion ? 0 : !anyAct && emphasized === id ? -HOVER_SLIDE_SVG : 0;
        const targetIsoOpacity = anyAct ? (isAct ? 0 : 0.14) : emphasized !== null && emphasized !== id ? 0.4 : 1;
        const targetFlatP = isAct ? 1 : 0;
        const targetTraceAlpha = isAct && layer.hasTraces ? 1 : 0;
        if (isAct && layer.hasTraces && !reducedMotion) activeHasTraces = true;

        if (reducedMotion || (controlled === undefined && mode === "view")) {
          st.posP = targetPosP;
          st.markerP = targetMarkerP;
          st.leaderP = targetLeaderP;
          st.labelP = targetLabelP;
        } else {
          st.posP += (targetPosP - st.posP) * fastRate;
          st.markerP += (targetMarkerP - st.markerP) * fastRate;
          st.leaderP += (targetLeaderP - st.leaderP) * fastRate;
          st.labelP += (targetLabelP - st.labelP) * fastRate;
        }

        if (reducedMotion) {
          st.slideX = targetSlideX;
          st.isoOpacity = targetIsoOpacity;
          st.flatP = targetFlatP;
          st.traceAlpha = targetTraceAlpha;
        } else {
          st.slideX += (targetSlideX - st.slideX) * rate;
          st.isoOpacity += (targetIsoOpacity - st.isoOpacity) * rate;
          st.flatP += (targetFlatP - st.flatP) * rate;
          st.traceAlpha += (targetTraceAlpha - st.traceAlpha) * rate;
        }

        const settle = (cur: number, tgt: number, eps = 0.002) => {
          if (Math.abs(cur - tgt) <= eps) return tgt;
          needsMore = true;
          return cur;
        };

        st.posP = settle(st.posP, targetPosP);
        st.markerP = settle(st.markerP, targetMarkerP);
        st.leaderP = settle(st.leaderP, targetLeaderP);
        st.labelP = settle(st.labelP, targetLabelP);
        st.slideX = settle(st.slideX, targetSlideX, 0.08);
        st.isoOpacity = settle(st.isoOpacity, targetIsoOpacity);
        st.flatP = settle(st.flatP, targetFlatP);
        st.traceAlpha = settle(st.traceAlpha, targetTraceAlpha);
      }

      if (activeHasTraces) {
        traceClock += dt;
        needsMore = true;
      }

      applyVisuals();
      if (needsMore && isVisible && tabVisible && !disposed) {
        rafId = requestAnimationFrame(step);
      } else {
        lastFrameTime = 0;
      }
    }

    function wake() {
      if (disposed || !isVisible || !tabVisible || rafId !== 0) return;
      lastFrameTime = 0;
      rafId = requestAnimationFrame(step);
    }

    wakeRef.current = wake;

    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        isVisible = entry.isIntersecting;
        if (isVisible) {
          if (!introStarted && entry.intersectionRatio > 0.08) introStarted = true;
          if (triggerRef.current === "scroll") scrollProgress = computeScrollProgress(root, scrollParent);
          wake();
        } else if (rafId !== 0) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      },
      { threshold: [0, 0.12, 0.25] },
    );
    io.observe(root);

    const onScroll = () => {
      if (triggerRef.current !== "scroll" || controlledProgressRef.current !== undefined) return;
      scrollProgress = computeScrollProgress(root, scrollParent);
      wake();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    scrollParent?.addEventListener("scroll", onScroll, { passive: true });

    const onVisibility = () => {
      tabVisible = document.visibilityState !== "hidden";
      if (!tabVisible && rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (tabVisible) {
        wake();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    const onMotionChange = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
      if (reducedMotion) introElapsed = VIEW_INTRO_MS;
      wake();
    };
    motionMq.addEventListener("change", onMotionChange);

    const scheduleMeasure = () => {
      if (resizeTimer !== undefined) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        measureLeaders(false);
        if (triggerRef.current === "scroll") scrollProgress = computeScrollProgress(root, scrollParent);
        wake();
      }, 60);
    };

    const ro = new ResizeObserver(scheduleMeasure);
    ro.observe(stage);
    if (listRef.current) ro.observe(listRef.current);

    const onFontsDone = () => {
      measureLeaders(true);
      wake();
    };
    const fontSet = typeof document !== "undefined" ? document.fonts : undefined;
    fontSet?.ready.then(() => {
      if (!disposed) onFontsDone();
    });
    fontSet?.addEventListener?.("loadingdone", onFontsDone);

    const initialMeasureRaf = requestAnimationFrame(() => {
      if (disposed) return;
      measureLeaders(true);
      const rect = root.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.96 && rect.bottom > 0) introStarted = true;
      if (triggerRef.current === "scroll") scrollProgress = computeScrollProgress(root, scrollParent);
      wake();
    });

    return () => {
      disposed = true;
      wakeRef.current = () => {};
      cancelAnimationFrame(initialMeasureRaf);
      if (rafId !== 0) cancelAnimationFrame(rafId);
      if (resizeTimer !== undefined) clearTimeout(resizeTimer);
      io.disconnect();
      ro.disconnect();
      window.removeEventListener("scroll", onScroll);
      scrollParent?.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onVisibility);
      motionMq.removeEventListener("change", onMotionChange);
      fontSet?.removeEventListener?.("loadingdone", onFontsDone);
    };
  }, [scene]);

  const handleRootKeyDown = useCallback((event: ReactKeyboardEvent<HTMLElement>) => {
    if (["Tab", "ArrowUp", "ArrowDown", "Enter", " ", "Escape"].includes(event.key)) {
      modalityRef.current = "keyboard";
      if (hoveredIdRef.current !== null) {
        hoveredIdRef.current = null;
        wakeRef.current();
      }
    }
  }, []);

  const handleRootPointerMove = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType === "touch") return;
    if (Math.hypot(event.clientX - lastPointerRef.current.x, event.clientY - lastPointerRef.current.y) < 3) return;
    lastPointerRef.current = { x: event.clientX, y: event.clientY };
    modalityRef.current = "pointer";
  }, []);

  const handleButtonFocus = useCallback((id: string, event: ReactFocusEvent<HTMLButtonElement>) => {
    if (modalityRef.current === "keyboard" || event.currentTarget.matches(":focus-visible")) {
      focusedIdRef.current = id;
      hoveredIdRef.current = null;
      wakeRef.current();
    }
  }, []);

  const handleButtonBlur = useCallback((id: string) => {
    if (focusedIdRef.current === id) {
      focusedIdRef.current = null;
      wakeRef.current();
    }
  }, []);

  const handleLayerPointerEnter = useCallback((id: string, event: ReactPointerEvent) => {
    if (event.pointerType === "touch" || focusedIdRef.current !== null) return;
    hoveredIdRef.current = id;
    wakeRef.current();
  }, []);

  const handleLayerPointerLeave = useCallback((id: string) => {
    if (hoveredIdRef.current === id) {
      hoveredIdRef.current = null;
      wakeRef.current();
    }
  }, []);

  const handleSliderInput = useCallback(
    (value: number) => {
      const next = clamp01(value);
      manualProgressRef.current = next;
      setManualProgress(next);
      onProgressChange?.(next);
      wakeRef.current();
    },
    [onProgressChange],
  );

  const colorVars: Record<string, string> = {};
  if (ink) colorVars["--el-ink"] = ink;
  if (body) colorVars["--el-body"] = body;
  if (markerColor) colorVars["--el-marker"] = markerColor;

  const showSlider = trigger === "manual";
  const sliderPct = Math.round((progress !== undefined ? clamp01(progress) : manualProgress) * 100);
  const showFooter = Boolean(brand) || caption !== null || showSlider;

  return (
    <section
      ref={rootRef}
      onKeyDown={handleRootKeyDown}
      onPointerMove={handleRootPointerMove}
      style={{ ...colorVars, ...style } as CSSProperties}
      className={cn(
        "@container relative w-full overflow-hidden rounded-2xl border border-(--el-text)/10 bg-(--el-ground) text-(--el-text)",
        "[--el-ground:#d5dfd7] [--el-text:#17221d] [--el-muted:#34433c] [--el-body:#f6f5ee] [--el-ink:#17221d] [--el-marker:#f27c32] [--el-marker-ink:#141c18] [--el-leader:#17221d] [--el-leader-halo:transparent]",
        "dark:[--el-ground:#212825] dark:[--el-text:#eef2ef] dark:[--el-muted:#aeb9b2] dark:[--el-body:#d7dfd8] dark:[--el-ink:#0d1310] dark:[--el-marker:#f5833d] dark:[--el-marker-ink:#0d1310] dark:[--el-leader:#e6ede8] dark:[--el-leader-halo:#0d1310]",
        className,
      )}
      {...props}
    >
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>

      {title !== null && (
        <header className="relative z-10 px-5 pt-5 pb-0 @[36rem]:px-8 @[36rem]:pt-7">
          <Heading className="max-w-[14ch] text-[clamp(2rem,6.5cqi,3.5rem)] leading-[0.95] font-semibold tracking-[-0.035em] text-(--el-text)">
            {title}
          </Heading>
        </header>
      )}

      <div
        ref={stageRef}
        className="relative grid grid-cols-1 gap-3 px-4 pt-2 pb-3 @[36rem]:grid-cols-[minmax(164px,29%)_1fr] @[36rem]:items-stretch @[36rem]:gap-2 @[36rem]:px-8 @[36rem]:pt-2 @[36rem]:pb-3"
      >
        {/* Isometric & flat inspection SVG drawing (decorative, aria-hidden) */}
        <div className="relative order-1 flex items-center justify-center @[36rem]:order-2 @[36rem]:items-start">
          <svg
            ref={drawingSvgRef}
            viewBox={`${scene.vbX} ${scene.vbY} ${scene.vbW} ${scene.vbH}`}
            preserveAspectRatio="xMidYMid meet"
            aria-hidden="true"
            className="block h-auto max-h-[460px] w-full select-none overflow-visible @[36rem]:max-h-[660px]"
          >
            {isoPaintOrder.map((layer) => {
              const id = layer.item.id;
              const isAct = currentActiveId === id;
              return (
                <g
                  key={id}
                  ref={(node) => {
                    isoGroupRefs.current[id] = node;
                  }}
                  transform={`translate(0 ${layer.explodedY})`}
                  onClick={() => toggleLayer(id)}
                  onPointerEnter={(e) => handleLayerPointerEnter(id, e)}
                  onPointerLeave={() => handleLayerPointerLeave(id)}
                  style={{ cursor: "pointer" }}
                >
                  {layer.item.render !== undefined ? (
                    renderCustomLayer(layer.item.render, "iso", isAct)
                  ) : (
                    <>
                      {layer.isoAttrs.map((a, idx) => (
                        <path
                          key={idx}
                          d={a.d}
                          fill={a.fill}
                          stroke={a.stroke}
                          strokeWidth={a.strokeWidth}
                          strokeLinecap={a.strokeLinecap}
                          strokeLinejoin={a.strokeLinejoin}
                          fillRule={a.fillRule}
                        />
                      ))}
                      {layer.isoTracePaths.length > 0 && (
                        <g
                          ref={(node) => {
                            isoTraceRefs.current[id] = node;
                          }}
                          style={{ opacity: 0, pointerEvents: "none" }}
                        >
                          {layer.isoTracePaths.map((d, idx) => (
                            <path key={idx} d={d} fill="none" stroke="var(--el-marker)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                          ))}
                        </g>
                      )}
                    </>
                  )}

                  <g
                    ref={(node) => {
                      markerGroupRefs.current[id] = node;
                    }}
                    transform={`translate(${layer.markerX} ${layer.markerY})`}
                  >
                    <g className="hidden @[36rem]:inline">
                      <circle
                        ref={(node) => {
                          hoverRingRefs.current[id] = node;
                        }}
                        cx={0}
                        cy={0}
                        r={13.5}
                        fill="none"
                        stroke="var(--el-marker)"
                        strokeWidth={1.8}
                        style={{ opacity: 0 }}
                      />
                      <circle cx={0} cy={0} r={MARKER_RADIUS_DESKTOP} fill="var(--el-marker)" />
                      <circle cx={0} cy={0} r={3.1} fill="var(--el-marker-ink)" />
                    </g>
                    <g className="@[36rem]:hidden">
                      <circle cx={0} cy={0} r={14} fill="var(--el-marker)" stroke="var(--el-ink)" strokeWidth={1.8} />
                      <text
                        x={0}
                        y={0.5}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill="var(--el-marker-ink)"
                        fontSize={13}
                        fontWeight={700}
                        style={{ fontFamily: "var(--font-mono)" }}
                      >
                        {layer.index + 1}
                      </text>
                    </g>
                  </g>
                </g>
              );
            })}

            {scene.layers.map((layer) => {
              const id = layer.item.id;
              const isAct = currentActiveId === id;
              return (
                <g
                  key={`flat-${id}`}
                  ref={(node) => {
                    flatGroupRefs.current[id] = node;
                  }}
                  transform={`translate(${scene.flatStageX} ${scene.flatStageY}) scale(${layer.flatFitScale}) translate(${r2(-layer.flatCenterX)} ${r2(-layer.flatCenterY)})`}
                  onClick={() => closeInspection(id)}
                  style={{ opacity: isAct ? 1 : 0, pointerEvents: isAct ? "auto" : "none", cursor: "pointer" }}
                >
                  {layer.item.render !== undefined ? (
                    renderCustomLayer(layer.item.render, "flat", isAct)
                  ) : (
                    <>
                      {layer.flatAttrs.map((a, idx) => (
                        <path
                          key={idx}
                          d={a.d}
                          fill={a.fill}
                          stroke={a.stroke}
                          strokeWidth={a.strokeWidth}
                          strokeLinecap={a.strokeLinecap}
                          strokeLinejoin={a.strokeLinejoin}
                          fillRule={a.fillRule}
                        />
                      ))}
                      {layer.flatTracePaths.length > 0 && (
                        <g
                          ref={(node) => {
                            flatTraceRefs.current[id] = node;
                          }}
                          style={{ opacity: isAct ? 0.55 : 0, pointerEvents: "none" }}
                        >
                          {layer.flatTracePaths.map((d, idx) => (
                            <path
                              key={idx}
                              d={d}
                              pathLength={100}
                              fill="none"
                              stroke="var(--el-marker)"
                              strokeWidth={2.4}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeDasharray="18 82"
                            />
                          ))}
                        </g>
                      )}
                    </>
                  )}
                  <circle cx={layer.flatMarkerX} cy={layer.flatMarkerY} r={7.5} fill="var(--el-marker)" />
                  <circle cx={layer.flatMarkerX} cy={layer.flatMarkerY} r={2.8} fill="var(--el-marker-ink)" />
                </g>
              );
            })}
          </svg>
        </div>

        {/* Measured dotted leader line overlay (desktop only, aria-hidden) */}
        <svg
          ref={leaderSvgRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 hidden size-full overflow-visible @[36rem]:block"
        >
          <defs>
            {scene.layers.map((layer) => (
              <clipPath key={layer.item.id} id={`${uid}-clip-${layer.index}`}>
                <rect
                  ref={(node) => {
                    leaderClipRectRefs.current[layer.item.id] = node;
                  }}
                  x={0}
                  y={0}
                  width={0}
                  height={0}
                />
              </clipPath>
            ))}
          </defs>
          {scene.layers.map((layer) => {
            const id = layer.item.id;
            return (
              <g
                key={id}
                ref={(node) => {
                  leaderGroupRefs.current[id] = node;
                }}
                clipPath={`url(#${uid}-clip-${layer.index})`}
              >
                <path
                  ref={(node) => {
                    leaderHaloRefs.current[id] = node;
                  }}
                  d=""
                  fill="none"
                  stroke="var(--el-leader-halo)"
                  strokeOpacity={0.55}
                  strokeWidth={2.8}
                  strokeLinecap="round"
                  strokeDasharray="0.1 5.8"
                />
                <path
                  ref={(node) => {
                    leaderPathRefs.current[id] = node;
                  }}
                  d=""
                  fill="none"
                  stroke="var(--el-leader)"
                  strokeWidth={1.8}
                  strokeLinecap="round"
                  strokeDasharray="0.1 5.8"
                />
              </g>
            );
          })}
        </svg>

        {/* Accessible layer list with real disclosure buttons */}
        <ul
          ref={listRef}
          aria-label="Assembly layers"
          className="relative z-20 order-2 flex flex-col gap-2 @[36rem]:order-1 @[36rem]:gap-0 @[36rem]:self-start"
        >
          {scene.layers.map((layer) => {
            const { id, label, description, detail } = layer.item;
            const isAct = currentActiveId === id;
            const btnId = `${uid}-btn-${layer.index}`;
            const regionId = `${uid}-panel-${layer.index}`;

            return (
              <li
                key={id}
                ref={(node) => {
                  itemRefs.current[id] = node;
                }}
                className="relative [--el-mt:0px] @[36rem]:mt-(--el-mt) @[36rem]:pt-2.5"
              >
                <span
                  ref={(node) => {
                    anchorRefs.current[id] = node;
                  }}
                  aria-hidden="true"
                  className="pointer-events-none hidden h-px w-full @[36rem]:block"
                />

                <button
                  ref={(node) => {
                    buttonRefs.current[id] = node;
                  }}
                  id={btnId}
                  type="button"
                  aria-expanded={isAct}
                  aria-controls={regionId}
                  onClick={() => toggleLayer(id)}
                  onFocus={(e) => handleButtonFocus(id, e)}
                  onBlur={() => handleButtonBlur(id)}
                  onPointerEnter={(e) => handleLayerPointerEnter(id, e)}
                  onPointerLeave={() => handleLayerPointerLeave(id)}
                  className={cn(
                    "group flex min-h-11 w-full cursor-pointer flex-col items-start rounded-lg px-2.5 py-2 text-left transition-colors outline-none",
                    "border border-(--el-text)/12 bg-(--el-text)/[0.03] hover:bg-(--el-text)/[0.07]",
                    "@[36rem]:-mx-2 @[36rem]:border-transparent @[36rem]:bg-transparent @[36rem]:px-2 @[36rem]:py-1.5 @[36rem]:hover:bg-(--el-text)/[0.06]",
                    "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-(--el-ground)",
                    isAct && "border-(--el-text)/25 bg-(--el-text)/[0.07] @[36rem]:border-(--el-text)/20 @[36rem]:bg-(--el-text)/[0.07]",
                  )}
                >
                  <span className="flex w-full items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="grid size-6 shrink-0 place-items-center rounded-full bg-(--el-marker) font-mono text-[11px] font-bold text-(--el-marker-ink) @[36rem]:hidden"
                    >
                      {layer.index + 1}
                    </span>
                    <span
                      ref={(node) => {
                        titleRefs.current[id] = node;
                      }}
                      className="text-[15px] font-semibold tracking-[-0.015em] text-(--el-text) @[36rem]:text-[16px]"
                    >
                      {label}
                    </span>
                    <ChevronRight
                      aria-hidden="true"
                      className={cn(
                        "ml-auto size-4 shrink-0 text-(--el-muted) transition-transform duration-200 motion-reduce:transition-none",
                        isAct ? "rotate-90 text-(--el-text)" : "group-hover:translate-x-0.5",
                      )}
                    />
                  </span>
                  <span className="mt-1 pl-[34px] text-[13px] leading-[1.4] text-(--el-muted) @[36rem]:pl-0 @[36rem]:text-[13.5px]">
                    {description}
                  </span>
                </button>

                <div
                  id={regionId}
                  role="region"
                  aria-labelledby={btnId}
                  aria-hidden={!isAct}
                  className={cn(
                    "grid transition-[grid-template-rows,opacity] duration-300 ease-(--ease-out) motion-reduce:transition-none",
                    isAct ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
                  )}
                >
                  <div className="overflow-hidden">
                    <div className="mt-2 rounded-lg border border-(--el-text)/16 bg-(--el-text)/[0.06] px-3 py-2.5 text-[12.5px] leading-relaxed text-(--el-text)">
                      <p>{detail ?? "Top-down orthographic view showing full part geometry."}</p>
                      <button
                        type="button"
                        tabIndex={isAct ? 0 : -1}
                        onClick={() => closeInspection(id)}
                        className="mt-2.5 inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border border-(--el-text)/22 bg-(--el-ground) px-3 text-[12px] font-medium text-(--el-text) transition-colors outline-none hover:bg-(--el-text)/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-(--el-ground)"
                      >
                        <RotateCcw aria-hidden="true" className="size-3.5" />
                        <span>Return to stack</span>
                        <kbd className="ml-1 rounded border border-(--el-text)/22 px-1 py-0.5 font-mono text-[10px] leading-none">
                          Esc
                        </kbd>
                      </button>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {showFooter && (
        <footer className="relative z-20 flex flex-wrap items-center justify-between gap-3 px-5 pt-2 pb-5 @[36rem]:px-8 @[36rem]:pt-2 @[36rem]:pb-7">
          {brand ? <div className="shrink-0 text-(--el-text)">{brand}</div> : <span className="sr-only">Assembly footer</span>}

          {showSlider && (
            <label className="flex min-h-11 min-w-[180px] flex-1 items-center gap-3 text-[12px] font-medium text-(--el-text) @[36rem]:max-w-[260px]">
              <span className="shrink-0 font-mono text-[11px] tracking-[0.06em] text-(--el-muted) uppercase">Spread</span>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={sliderPct}
                aria-label="Layer separation"
                aria-valuetext={sliderPct === 0 ? "Assembled" : sliderPct === 100 ? "Fully separated" : `${sliderPct}% separated`}
                onChange={(e) => handleSliderInput(Number(e.target.value) / 100)}
                className="h-11 min-w-0 flex-1 cursor-pointer accent-(--el-text)"
              />
              <span className="w-9 shrink-0 text-right font-mono text-[11px] text-(--el-muted) tabular-nums">{sliderPct}%</span>
            </label>
          )}

          {caption !== null && (
            <p className="ml-auto shrink-0 text-[13px] font-medium tracking-[-0.01em] text-(--el-muted)">{caption}</p>
          )}
        </footer>
      )}
    </section>
  );
}
