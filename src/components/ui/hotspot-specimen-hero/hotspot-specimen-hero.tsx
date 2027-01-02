"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { ArrowUpRight, Loader2, X } from "lucide-react";
import { cssColorToRgb, mixOklch, observeTheme, type Vec3 } from "@/lib/color";
import { runCanvasLoop, type CanvasLoop } from "@/lib/glyph/canvas-loop";
import { sampleImage } from "@/lib/glyph/sample-image";
import {
  computeStageGeometry,
  createFallbackSpecimen,
  resolveLensSizePx,
  selectVisibleHotspots,
  specimenToHeroPct,
} from "@/lib/hotspot-specimen/geometry";
import {
  buildLensPalette,
  getHeroSurfacePalette,
  isHexLight,
  relativeLuminance,
  rgbToCss,
  type LensPalette,
} from "@/lib/hotspot-specimen/palette";
import { createSpecimenRenderer, type SpecimenRenderer } from "@/lib/hotspot-specimen/renderer";
import type { Gray, PrintMode } from "@/lib/render-modes";
import { cn } from "@/lib/utils";

/** Built-in grayscale specimen plates or a custom image source. */
export type HotspotSpecimenSubject =
  | "moth"
  | "beetle"
  | {
      /** Same-origin or CORS-enabled grayscale or photographic image URL. */
      src: string;
      /** Accessible description of the specimen image. */
      alt?: string;
    };

/** One spotlight lens window over the specimen that prints in another style. */
export interface HotspotSpecimenItem {
  /** Stable unique identifier for this hotspot. */
  id: string;
  /** Horizontal center on the specimen from 0 (left) to 1 (right). */
  x: number;
  /** Vertical center on the specimen from 0 (top) to 1 (bottom). */
  y: number;
  /** Lens square size: fraction of specimen height when <= 1, or CSS pixels when > 1. @default 0.27 */
  size?: number;
  /** Print style rendered inside this lens via `render-modes.ts`. */
  mode: PrintMode;
  /** Accent color for the lens print palette (hex or CSS color token). */
  color: string;
  /** Short tag typed below the lens and used as the button name. */
  label: string;
  /** Extended note revealed in a small card when clicked or focused. */
  detail?: string;
}

/** Labelled input and submit button rendered in the lower-right footer of the hero. */
export interface HotspotSpecimenInput {
  /** Accessible and visible label bound to the input field. */
  label: string;
  /** Placeholder text shown when the input is empty. */
  placeholder?: string;
  /** Label of the primary submit button. */
  action: string;
  /** Called with the trimmed input value when submitted. May return a Promise. */
  onSubmit?: (value: string) => void | Promise<void>;
}

/** Inspection lifecycle state controlling the loading sweep across the specimen. */
export type HotspotSpecimenState = "idle" | "loading" | "ready";

/** Props for `HotspotSpecimenHero`. */
export interface HotspotSpecimenHeroProps {
  /** Built-in creature plate ("moth" or "beetle") or a custom `{ src, alt? }` image. @default "moth" */
  subject?: HotspotSpecimenSubject;
  /** Spotlight lenses placed over the specimen; defaults to three subject-matched lenses. */
  hotspots?: readonly HotspotSpecimenItem[];
  /** Main display headline rendered at the lower left. */
  title?: ReactNode;
  /** Supporting copy placed above the input at the lower right. */
  description?: string;
  /** Labelled input and button at the lower right; pass `null` to omit the form. */
  input?: HotspotSpecimenInput | null;
  /** Current inspection state; `"loading"` sweeps the lenses over the entire subject. @default "idle" */
  state?: HotspotSpecimenState;
  /** Base two-tone dot color for the specimen (hex or CSS variable). @default "#9cb4e4" */
  ink?: string;
  /** Hero background color behind the specimen (hex or CSS variable). @default "#0d111a" */
  ground?: string;
  /** Fixed dot grid pitch in CSS pixels. @default 4 */
  cell?: number;
  /** Enables a free fourth circular magnifier lens that follows the pointer with a ring. @default true */
  pointerLens?: boolean;
  /** Additional classes merged onto the outer hero section. */
  className?: string;
}

interface SubjectMeta {
  src: string;
  alt: string;
  aspect: number;
}

const BUILTIN_SUBJECTS: Record<"moth" | "beetle", SubjectMeta> = {
  moth: {
    src: "/studio/creatures/moth.webp",
    alt: "Dotted nocturnal moth specimen with broad scalloped wings, feathery antennae and concentric wing markings",
    aspect: 960 / 540,
  },
  beetle: {
    src: "/studio/creatures/beetle.webp",
    alt: "Dotted jewel beetle specimen in flight with half-open ribbed wing cases and translucent veined wings",
    aspect: 960 / 540,
  },
};

const DEFAULT_MOTH_HOTSPOTS: readonly HotspotSpecimenItem[] = [
  {
    id: "left-ocellus",
    x: 0.246,
    y: 0.315,
    size: 0.29,
    mode: "noise",
    color: "#e6ecea",
    label: "19 contrast misses",
    detail: "Muted helper labels drop below 4.5:1 across four checkout panels on small viewports.",
  },
  {
    id: "thorax-bridge",
    x: 0.5,
    y: 0.295,
    size: 0.27,
    mode: "bayer",
    color: "#e8c45a",
    label: "Header shift +14px",
    detail: "Unreserved banner height pushes primary navigation downward after initial paint.",
  },
  {
    id: "right-hindwing",
    x: 0.692,
    y: 0.675,
    size: 0.28,
    mode: "blocks",
    color: "#e26348",
    label: "1 broken redirect",
    detail: "Legacy pricing route returns 404 whenever the trailing slash is omitted.",
  },
];

const DEFAULT_BEETLE_HOTSPOTS: readonly HotspotSpecimenItem[] = [
  {
    id: "left-elytron",
    x: 0.28,
    y: 0.28,
    size: 0.27,
    mode: "edges",
    color: "#dceae4",
    label: "12 missing alt tags",
    detail: "Product plates share empty descriptions where figure captions were expected.",
  },
  {
    id: "pronotum-dome",
    x: 0.5,
    y: 0.32,
    size: 0.26,
    mode: "bayer",
    color: "#e8c45a",
    label: "Font swap 420ms",
    detail: "Display serif loads without size-adjust fallback metrics, shifting hero lines.",
  },
  {
    id: "right-hindwing",
    x: 0.71,
    y: 0.61,
    size: 0.28,
    mode: "blocks",
    color: "#e26348",
    label: "2 slow assets",
    detail: "Uncompressed hero images delay largest contentful paint on mobile connections.",
  },
];

const DEFAULT_TITLE = "Small things show\nin good light.";
const DEFAULT_DESCRIPTION =
  "Give it an address. It looks at every page up close and marks what you would have walked past.";
const DEFAULT_INPUT: HotspotSpecimenInput = {
  label: "Site address to inspect",
  placeholder: "https://tessaly.example.com",
  action: "Inspect site",
};

const LENS_STAGGER_MS = 500;
const TYPE_MS_PER_CHAR = 32;

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const round2 = (v: number): number => Math.round(v * 100) / 100;

interface HotspotButtonLayout {
  id: string;
  leftPct: number;
  topPct: number;
  sizePx: number;
  label: string;
  detail?: string;
  accent: string;
  mode: PrintMode;
  pillEdge: "bottom-left" | "bottom-right" | "top-right";
}

/**
 * Full-bleed specimen hero where a large two-tone dotted creature breathes gently on a fixed grid,
 * spotlight lenses print selected regions in contrasting styles with typed-in labels and magnifier
 * hover, a free pointer lens follows the cursor, and a labelled inspection input sits at the lower right.
 */
export function HotspotSpecimenHero({
  subject = "moth",
  hotspots,
  title = DEFAULT_TITLE,
  description = DEFAULT_DESCRIPTION,
  input = DEFAULT_INPUT,
  state = "idle",
  ink = "#9cb4e4",
  ground = "#0d111a",
  cell = 4,
  pointerLens = true,
  className,
}: HotspotSpecimenHeroProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const mountedRef = useRef(true);
  const submitSeqRef = useRef(0);
  const submitTimerRef = useRef<number | undefined>(undefined);
  const buttonElsRef = useRef<Map<string, HTMLButtonElement>>(new Map());
  const labelSpansRef = useRef<Map<string, HTMLSpanElement>>(new Map());
  const typedCharsRef = useRef<Map<string, number>>(new Map());
  const loopRef = useRef<CanvasLoop | null>(null);
  const rendererRef = useRef<SpecimenRenderer | null>(null);

  const sectionId = useId();
  const inputId = `${sectionId}-input`;
  const headingId = `${sectionId}-heading`;

  const [inputValue, setInputValue] = useState("");
  const [internalLoading, setInternalLoading] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [tokenLightStage, setTokenLightStage] = useState(false);
  const [stageSize, setStageSize] = useState<{ width: number; height: number; reserve: number }>({
    width: 960,
    height: 600,
    reserve: 140,
  });

  const effectiveLoading = state === "loading" || internalLoading;
  const safeCell = Number.isFinite(cell) ? clamp(Math.round(cell), 2, 10) : 4;

  // Literal hex grounds resolve synchronously during render (zero SSR contrast flash);
  // CSS variables (e.g. `var(--background)`) resolve asynchronously on the client and on theme swaps.
  const hexLight = isHexLight(ground);
  const isLightStage = hexLight ?? tokenLightStage;

  const subjectMeta = useMemo<SubjectMeta>(() => {
    if (typeof subject === "string") {
      return BUILTIN_SUBJECTS[subject] ?? BUILTIN_SUBJECTS.moth;
    }
    return {
      src: subject.src,
      alt: subject.alt || "Dotted specimen artwork with interactive inspection lenses",
      aspect: 960 / 540,
    };
  }, [subject]);

  const resolvedHotspots = useMemo<readonly HotspotSpecimenItem[]>(() => {
    if (hotspots !== undefined) return hotspots;
    return subject === "beetle" ? DEFAULT_BEETLE_HOTSPOTS : DEFAULT_MOTH_HOTSPOTS;
  }, [hotspots, subject]);

  // Derived DOM button positions (SSR-ready and updated reactively on resize or hotspot swaps).
  const buttonLayouts = useMemo<HotspotButtonLayout[]>(() => {
    const geom = computeStageGeometry(stageSize.width, stageSize.height, safeCell, subjectMeta.aspect, stageSize.reserve);
    const chosen = selectVisibleHotspots(resolvedHotspots, geom);
    const prelim = chosen.map((item) => {
      const clampedU = clamp(item.x, geom.uMin + 0.07, geom.uMax - 0.07);
      const clampedV = clamp(item.y, 0.14, 0.86);
      const pos = specimenToHeroPct(clampedU, clampedV, geom);
      return {
        id: item.id,
        leftPct: pos.leftPct,
        topPct: pos.topPct,
        sizePx: resolveLensSizePx(item.size, geom),
        label: item.label,
        detail: item.detail,
        accent: item.color,
        mode: item.mode,
      };
    });

    return prelim.map((entry, index) => {
      let pillEdge: HotspotButtonLayout["pillEdge"] = "bottom-left";
      if (geom.compact && entry.leftPct > 52) {
        const collidesRow = prelim.some(
          (other, j) => j < index && Math.abs(other.topPct - entry.topPct) < 12,
        );
        pillEdge = collidesRow ? "top-right" : "bottom-right";
      } else if (!geom.compact && entry.leftPct > 84) {
        pillEdge = "bottom-right";
      }
      return { ...entry, pillEdge };
    });
  }, [stageSize.width, stageSize.height, stageSize.reserve, safeCell, subjectMeta.aspect, resolvedHotspots]);

  // Shared mutable state read by the single rAF loop (zero React re-renders per frame).
  const runtimeRef = useRef({
    source: null as Gray | null,
    aspect: subjectMeta.aspect,
    geom: computeStageGeometry(960, 600, safeCell, subjectMeta.aspect, 140),
    hotspots: resolvedHotspots,
    loading: effectiveLoading,
    hoveredId: null as string | null,
    focusedId: null as string | null,
    activeId: null as string | null,
    pointerLensEnabled: pointerLens,
    pointerActive: false,
    pointerTargetX: 0,
    pointerTargetY: 0,
    groundCss: "#0d111a",
    inkCss: "#9cb4e4",
    lensPalettes: new Map<string, LensPalette>(),
    pointerPalette: buildLensPalette([220, 232, 246], [13, 17, 26], "edges"),
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (submitTimerRef.current !== undefined) {
        window.clearTimeout(submitTimerRef.current);
      }
    };
  }, []);

  const refreshColors = useCallback(() => {
    const host = hostRef.current;
    if (!host) return;
    const rt = runtimeRef.current;
    const gRgb: Vec3 = cssColorToRgb(ground, host);
    const iRgb: Vec3 = cssColorToRgb(ink, host);
    rt.groundCss = rgbToCss(gRgb);
    rt.inkCss = rgbToCss(iRgb);

    const nextPalettes = new Map<string, LensPalette>();
    for (const h of rt.hotspots) {
      const accentRgb = cssColorToRgb(h.color, host);
      nextPalettes.set(h.id, buildLensPalette(accentRgb, gRgb, h.mode));
    }
    rt.lensPalettes = nextPalettes;

    const gLum = relativeLuminance(gRgb);
    const pointerAccent = mixOklch(iRgb, gLum > 0.5 ? [20, 26, 40] : [244, 248, 255], 0.55);
    rt.pointerPalette = buildLensPalette(pointerAccent, gRgb, "edges");

    rendererRef.current?.invalidate();
    loopRef.current?.redraw();

    if (isHexLight(ground) === null) {
      const light = gLum > 0.45;
      queueMicrotask(() => {
        if (mountedRef.current) setTokenLightStage(light);
      });
    }
  }, [ground, ink]);

  // Synchronize React props and interaction state into the mutable loop state.
  useEffect(() => {
    const rt = runtimeRef.current;
    rt.hotspots = resolvedHotspots;
    rt.loading = effectiveLoading;
    rt.hoveredId = hoveredId;
    rt.focusedId = focusedId;
    rt.activeId = activeId;
    rt.pointerLensEnabled = pointerLens;
    rt.aspect = subjectMeta.aspect;

    rendererRef.current?.syncHotspots(resolvedHotspots);
    refreshColors();
    loopRef.current?.wake();
    loopRef.current?.redraw();
  }, [
    resolvedHotspots,
    effectiveLoading,
    hoveredId,
    focusedId,
    activeId,
    pointerLens,
    subjectMeta.aspect,
    refreshColors,
  ]);

  // Load and sample the grayscale specimen image once per `subject.src`.
  useEffect(() => {
    let cancelled = false;
    sampleImage(subjectMeta.src, 480, 270, "contain")
      .then((sampled) => {
        if (cancelled) return;
        runtimeRef.current.source = {
          width: sampled.cols,
          height: sampled.rows,
          data: sampled.luminance,
        };
        rendererRef.current?.invalidate();
        loopRef.current?.wake();
        loopRef.current?.redraw();
      })
      .catch(() => {
        if (cancelled) return;
        runtimeRef.current.source = createFallbackSpecimen();
        rendererRef.current?.invalidate();
        loopRef.current?.redraw();
      });
    return () => {
      cancelled = true;
    };
  }, [subjectMeta.src]);

  // Typewriter reveal for hotspot labels (direct DOM span updates, zero React renders per char).
  useEffect(() => {
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timers: number[] = [];

    if (reduced) {
      for (const item of buttonLayouts) {
        const el = labelSpansRef.current.get(item.id);
        if (el) el.textContent = item.label;
        typedCharsRef.current.set(item.id, item.label.length);
      }
      return;
    }

    buttonLayouts.forEach((item, index) => {
      const el = labelSpansRef.current.get(item.id);
      if (!el) return;
      const prevCount = typedCharsRef.current.get(item.id);
      if (prevCount === item.label.length && el.textContent === item.label) return;

      el.textContent = "";
      typedCharsRef.current.set(item.id, 0);

      const startTimer = window.setTimeout(() => {
        let count = 0;
        const step = () => {
          count += 1;
          const span = labelSpansRef.current.get(item.id);
          if (span) span.textContent = item.label.slice(0, count);
          typedCharsRef.current.set(item.id, count);
          if (count < item.label.length) {
            timers.push(window.setTimeout(step, TYPE_MS_PER_CHAR));
          }
        };
        step();
      }, index * LENS_STAGGER_MS + 180);
      timers.push(startTimer);
    });

    return () => {
      for (const t of timers) window.clearTimeout(t);
    };
  }, [buttonLayouts]);

  // Dismiss active hotspot detail card on Escape or outside click, restoring focus to its trigger.
  useEffect(() => {
    if (!activeId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        const trigger = buttonElsRef.current.get(activeId);
        setActiveId(null);
        trigger?.focus();
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-hotspot-control='true']")) return;
      setActiveId(null);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [activeId]);

  // Single 2D canvas loop (pauses offscreen, in hidden tabs, and under reduced motion).
  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const renderer = createSpecimenRenderer();
    rendererRef.current = renderer;
    renderer.syncHotspots(runtimeRef.current.hotspots);

    let rafSizeId = 0;
    const scheduleStageSize = (width: number, height: number, reserve: number) => {
      if (rafSizeId) window.cancelAnimationFrame(rafSizeId);
      rafSizeId = window.requestAnimationFrame(() => {
        rafSizeId = 0;
        if (!mountedRef.current) return;
        setStageSize((prev) =>
          prev.width === width && prev.height === height && prev.reserve === reserve ? prev : { width, height, reserve },
        );
      });
    };

    const loop = runCanvasLoop({
      host,
      canvas,
      isPaused: () => !runtimeRef.current.source,
      resize: (frame) => {
        const rt = runtimeRef.current;
        const text = textRef.current;
        const reserve = text ? Math.round(text.offsetHeight - parseFloat(getComputedStyle(text).paddingTop)) : 0;
        rt.geom = computeStageGeometry(frame.width, frame.height, safeCell, rt.aspect, reserve);
        renderer.invalidate();
        scheduleStageSize(frame.width, frame.height, reserve);
      },
      render: (frame) => {
        const rt = runtimeRef.current;
        renderer.render(ctx, {
          dt: frame.dt,
          time: frame.time,
          still: frame.still,
          dpr: frame.dpr,
          geom: rt.geom,
          source: rt.source,
          hotspots: rt.hotspots,
          loading: rt.loading,
          hoveredId: rt.hoveredId,
          focusedId: rt.focusedId,
          activeId: rt.activeId,
          pointerLensEnabled: rt.pointerLensEnabled,
          pointerActive: rt.pointerActive,
          pointerTargetX: rt.pointerTargetX,
          pointerTargetY: rt.pointerTargetY,
          groundCss: rt.groundCss,
          inkCss: rt.inkCss,
          lensPalettes: rt.lensPalettes,
          pointerPalette: rt.pointerPalette,
        });
      },
    });

    loopRef.current = loop;

    // Watch ancestor `data-theme` changes as well as document theme toggles.
    const stopTheme = observeTheme(refreshColors);
    const ancestorObserver = new MutationObserver(refreshColors);
    let node: HTMLElement | null = host.parentElement;
    while (node && node !== document.body && node !== document.documentElement) {
      if (node.hasAttribute("data-theme")) {
        ancestorObserver.observe(node, { attributes: true, attributeFilter: ["data-theme", "class"] });
      }
      node = node.parentElement;
    }

    return () => {
      if (rafSizeId) window.cancelAnimationFrame(rafSizeId);
      ancestorObserver.disconnect();
      stopTheme();
      loop.dispose();
      loopRef.current = null;
      rendererRef.current = null;
    };
  }, [safeCell, refreshColors]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerLens || e.pointerType === "touch") return;
    const host = hostRef.current;
    if (!host) return;
    const rect = host.getBoundingClientRect();
    const rt = runtimeRef.current;
    const nextX = e.clientX - rect.left;
    const nextY = e.clientY - rect.top;
    rendererRef.current?.snapPointer(nextX, nextY);
    rt.pointerTargetX = nextX;
    rt.pointerTargetY = nextY;
    rt.pointerActive = true;
    loopRef.current?.wake();
    loopRef.current?.redraw();
  };

  const handlePointerLeave = () => {
    runtimeRef.current.pointerActive = false;
    setHoveredId(null);
    loopRef.current?.wake();
    loopRef.current?.redraw();
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!input || effectiveLoading) return;
    const trimmed = inputValue.trim() || input.placeholder || "";
    const seq = ++submitSeqRef.current;

    if (!input.onSubmit) {
      if (submitTimerRef.current !== undefined) {
        window.clearTimeout(submitTimerRef.current);
      }
      setInternalLoading(true);
      setAnnouncement("Inspecting specimen.");
      submitTimerRef.current = window.setTimeout(() => {
        submitTimerRef.current = undefined;
        if (!mountedRef.current || submitSeqRef.current !== seq) return;
        setInternalLoading(false);
        setAnnouncement("Specimen inspection complete.");
      }, 1400);
      return;
    }

    try {
      const result = input.onSubmit(trimmed);
      if (result && typeof (result as Promise<void>).then === "function") {
        setInternalLoading(true);
        setAnnouncement("Inspecting specimen.");
        await result;
        if (mountedRef.current && submitSeqRef.current === seq) {
          setInternalLoading(false);
          setAnnouncement("Specimen inspection complete.");
        }
      }
    } catch {
      if (mountedRef.current && submitSeqRef.current === seq) {
        setInternalLoading(false);
        setAnnouncement("Inspection could not be completed.");
      }
    }
  };

  const activeLayout = useMemo(
    () => buttonLayouts.find((b) => b.id === activeId) ?? null,
    [buttonLayouts, activeId],
  );

  const surface = useMemo(() => getHeroSurfacePalette(isLightStage), [isLightStage]);

  // Compute safe non-clipping detail card coordinates for every container width (down to 360 px).
  const cardPosition = useMemo(() => {
    if (!activeLayout) return null;
    const cardW = Math.min(272, Math.max(200, stageSize.width - 32));
    const halfPct = ((cardW / 2) / Math.max(1, stageSize.width)) * 100 + 3;
    const safeLeft = round2(
      halfPct >= 50 ? 50 : clamp(activeLayout.leftPct, halfPct, 100 - halfPct),
    );
    const openAbove = activeLayout.topPct > 48;
    const safeTop = round2(
      openAbove
        ? clamp(activeLayout.topPct - 24, 6, 48)
        : clamp(activeLayout.topPct + 14, 14, 54),
    );
    return { leftPct: safeLeft, topPct: safeTop };
  }, [activeLayout, stageSize.width]);

  const renderedTitle =
    typeof title === "string"
      ? title.split("\n").map((line, i) => (
          <span key={i} className="block">
            {line}
          </span>
        ))
      : title;

  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        "@container relative isolate w-full overflow-hidden rounded-2xl border select-none",
        "min-h-[620px] @sm:min-h-[640px] @lg:min-h-[700px]",
        className,
      )}
      style={{
        backgroundColor: ground,
        borderColor: surface.frameBorder,
      }}
    >
      <div
        ref={hostRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onPointerCancel={handlePointerLeave}
        className="relative flex min-h-[620px] w-full flex-col justify-end @sm:min-h-[640px] @lg:min-h-[700px]"
      >
        {/* Fixed-grid dotted specimen and multi-mode lenses canvas */}
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={subjectMeta.alt}
          className="pointer-events-none absolute inset-0 size-full"
        />

        {/* Soft bottom readability fade into the hero ground */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[44%] @md:h-[36%]"
          style={{
            background: `linear-gradient(to top, ${ground} 26%, color-mix(in oklab, ${ground} 74%, transparent) 62%, transparent 100%)`,
          }}
        />

        {/* Accessible hotspot lens buttons positioned directly over the specimen */}
        <div
          role="list"
          aria-label="Specimen hotspots"
          className="pointer-events-none absolute inset-0 z-10"
        >
          {buttonLayouts.map((item) => {
            const isExpanded = activeId === item.id;
            return (
              <div
                key={item.id}
                role="listitem"
                data-hotspot-control="true"
                className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2"
                style={{
                  left: `${item.leftPct.toFixed(2)}%`,
                  top: `${item.topPct.toFixed(2)}%`,
                }}
              >
                <button
                  ref={(node) => {
                    if (node) buttonElsRef.current.set(item.id, node);
                    else buttonElsRef.current.delete(item.id);
                  }}
                  type="button"
                  aria-expanded={isExpanded}
                  aria-label={`${item.label}${item.detail ? `: ${item.detail}` : ""}`}
                  onMouseEnter={() => setHoveredId(item.id)}
                  onMouseLeave={() => setHoveredId((prev) => (prev === item.id ? null : prev))}
                  onFocus={() => {
                    setFocusedId(item.id);
                    setActiveId(item.id);
                  }}
                  onBlur={() => setFocusedId((prev) => (prev === item.id ? null : prev))}
                  onClick={() => setActiveId((prev) => (prev === item.id ? null : item.id))}
                  className={cn(
                    "group relative block min-h-11 min-w-11 cursor-pointer rounded-sm bg-transparent transition-transform duration-200",
                    "outline-none focus-visible:ring-2 focus-visible:ring-current",
                  )}
                  style={{
                    width: `${item.sizePx}px`,
                    height: `${item.sizePx}px`,
                    color: isLightStage ? "#111622" : item.accent,
                    boxShadow: isExpanded ? `0 0 0 1.5px ${item.accent}` : undefined,
                  }}
                >
                  <span className="sr-only">{item.label}</span>
                </button>

                {/* Typed-in dark label pill anchored cleanly at the lens border without overlapping neighbors */}
                {item.label ? (
                  <div
                    aria-hidden="true"
                    className={cn(
                      "pointer-events-none absolute whitespace-nowrap rounded px-2.5 py-1 font-mono text-[11px] font-medium tracking-tight shadow-md",
                      item.pillEdge === "top-right"
                        ? "right-0 bottom-[calc(100%-6px)]"
                        : item.pillEdge === "bottom-right"
                          ? "top-[calc(100%-6px)] right-0"
                          : "top-[calc(100%-6px)] left-0",
                    )}
                    style={{
                      backgroundColor: surface.tagBg,
                      color: surface.tagText,
                      border: `1px solid ${surface.tagBorder}`,
                      opacity: effectiveLoading ? 0.45 : 1,
                      transition: "opacity 200ms cubic-bezier(0.22, 1, 0.36, 1)",
                    }}
                  >
                    <span
                      ref={(node) => {
                        if (node) labelSpansRef.current.set(item.id, node);
                        else labelSpansRef.current.delete(item.id);
                      }}
                    >
                      {item.label}
                    </span>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        {/* Selected hotspot detail card (shown on click or keyboard focus) */}
        {activeLayout && cardPosition && !effectiveLoading ? (
          <div
            data-hotspot-control="true"
            role="region"
            aria-label={activeLayout.label}
            className="absolute z-20 w-[min(272px,calc(100%-2rem))] rounded-lg p-3.5 shadow-xl"
            style={{
              left: `${cardPosition.leftPct.toFixed(2)}%`,
              top: `${cardPosition.topPct.toFixed(2)}%`,
              transform: "translateX(-50%)",
              backgroundColor: surface.cardBg,
              color: surface.cardText,
              border: `1px solid ${surface.tagBorder}`,
            }}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 pt-1">
                <span
                  aria-hidden="true"
                  className="inline-block size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: activeLayout.accent }}
                />
                <p className="font-mono text-xs font-semibold tracking-tight">{activeLayout.label}</p>
              </div>
              <button
                type="button"
                aria-label="Close hotspot details"
                onClick={() => {
                  const trigger = buttonElsRef.current.get(activeLayout.id);
                  setActiveId(null);
                  trigger?.focus();
                }}
                className="-mt-1.5 -mr-1.5 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-md transition-opacity hover:opacity-80 outline-none focus-visible:ring-2 focus-visible:ring-current pointer-coarse:size-11"
                style={{ color: surface.cardMuted }}
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
            {activeLayout.detail ? (
              <p className="mt-1 text-xs leading-relaxed" style={{ color: surface.cardMuted }}>
                {activeLayout.detail}
              </p>
            ) : null}
            <p
              className="mt-2 font-mono text-[10px] uppercase tracking-wider opacity-75"
              style={{ color: surface.cardMuted }}
            >
              Print mode: {activeLayout.mode}
            </p>
          </div>
        ) : null}

        {/* Lower overlay: Editorial headline lower left, labelled input + button lower right */}
        <div ref={textRef} className="relative z-10 grid w-full grid-cols-1 items-end gap-5 px-5 pt-28 pb-6 @md:grid-cols-[minmax(0,1fr)_minmax(0,440px)] @md:gap-8 @md:px-9 @md:pt-16 @md:pb-8 @xl:px-12 @xl:pb-10">
          <div className="min-w-0">
            <h1
              id={headingId}
              className="font-serif text-[2rem] leading-[1.04] font-normal tracking-[-0.025em] @sm:text-[2.6rem] @lg:text-[3.35rem]"
              style={{ color: surface.headingColor }}
            >
              {renderedTitle}
            </h1>
          </div>

          <div className="flex w-full min-w-0 flex-col gap-3">
            {description ? (
              <p className="text-sm leading-relaxed @md:text-[15px]" style={{ color: surface.bodyColor }}>
                {description}
              </p>
            ) : null}

            {input !== null ? (
              <form onSubmit={handleSubmit} className="w-full" noValidate>
                <label
                  htmlFor={inputId}
                  className="mb-1.5 block font-mono text-[11px] font-medium tracking-wide"
                  style={{ color: surface.labelColor }}
                >
                  {input.label}
                </label>
                <div
                  className="flex w-full flex-col gap-2 rounded-lg p-1.5 @xs:flex-row @xs:items-center"
                  style={{
                    backgroundColor: surface.inputBg,
                    border: `1px solid ${surface.inputBorder}`,
                  }}
                >
                  <input
                    id={inputId}
                    type="text"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    placeholder={input.placeholder ?? "https://"}
                    disabled={effectiveLoading}
                    autoComplete="url"
                    className={cn(
                      "min-h-11 w-full min-w-0 flex-1 rounded-md bg-transparent px-3 font-mono text-sm",
                      "placeholder:opacity-65 outline-none focus-visible:ring-2 focus-visible:ring-current",
                    )}
                    style={{ color: surface.inputText }}
                  />
                  <button
                    type="submit"
                    disabled={effectiveLoading}
                    className={cn(
                      "inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-md px-4 text-sm font-semibold tracking-tight transition-transform duration-150",
                      "hover:brightness-105 active:scale-[0.98] disabled:cursor-wait disabled:opacity-80",
                      "outline-none focus-visible:ring-2",
                      isLightStage ? "focus-visible:ring-sky-700" : "focus-visible:ring-white",
                    )}
                    style={{
                      backgroundColor: surface.actionBg,
                      color: surface.actionText,
                    }}
                  >
                    {effectiveLoading ? (
                      <>
                        <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                        <span>Scanning</span>
                      </>
                    ) : (
                      <>
                        <span>{input.action}</span>
                        <ArrowUpRight className="size-4" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </div>
              </form>
            ) : null}
          </div>
        </div>

        {/* Polite live region for inspection state changes */}
        <div role="status" aria-live="polite" className="sr-only">
          {effectiveLoading
            ? "Inspecting specimen."
            : state === "ready" && !announcement
              ? "Specimen inspection complete."
              : announcement}
        </div>
      </div>
    </section>
  );
}
