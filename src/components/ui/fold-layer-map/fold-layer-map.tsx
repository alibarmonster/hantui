"use client";

import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { cssColorToRgb, observeTheme } from "@/lib/color";
import { FOLD, FOLD_CENTER, foldClock, foldMarkerPoint, foldOutline, foldScene, foldStripPlace, foldStripShifts, type FoldForm, type FoldScene, type FoldStrips } from "@/lib/fold-field/field";
import { FOLD_COLORS, FOLD_SHADER, FOLD_THEMES, foldStops, foldThemeVectors, foldUniforms } from "@/lib/fold-field/shader.glsl";
import { duration } from "@/lib/motion";
import { createRandom } from "@/lib/random";
import { cn } from "@/lib/utils";
import { useShaderCanvas } from "@/lib/webgl/use-shader-canvas";

/** A named place in the layers. */
export interface FoldMarker {
  /** Unique key, also the value of `activeId`. */
  id: string;
  /** Short text in the white label. */
  label: string;
  /** A sentence or two that opens under the label on hover, focus or when chosen. */
  note?: ReactNode;
  /** Which layer it rides on, counted from the middle: 0 is the star (or the front layer). */
  layer: number;
  /** Degrees clockwise from the right. In `slope` and `cliff`, -180 to 180 is the position along the edge. */
  angle: number;
  /** Color of the ring, as any CSS color. Without it the rings take turns through three colors. */
  tone?: string;
}

export interface FoldLayerMapProps {
  /** How the layers lie: around a star flower, climbing a slope, or massed on one side. @default "bloom" */
  form?: FoldForm;
  /** Two or more hex colors that run through the layers from the warm side to the cool one. The default has a light and a dark set. */
  colors?: string[];
  /** Number of layers, 3 to 8. @default 7 */
  layers?: number;
  /** Brightness of the torn edges, 0 to 1.5. @default 1 */
  rim?: number;
  /** Strength of the static grain, 0 to 1.5. @default 1 */
  grain?: number;
  /** How fast the layers breathe outward. At 1, one layer moves a place in 12 seconds. @default 1 */
  speed?: number;
  /** Cut the picture into upright strips, each shifted sideways. Off without it. */
  strips?: FoldStrips;
  /** How far the strips are in line, 0 to 1. Without it, scrolling, dragging and a slider set it. */
  align?: number;
  /** Places pinned to the layers. @default [] */
  markers?: FoldMarker[];
  /** The chosen place (controlled). The view moves so it sits in the middle. */
  activeId?: string | null;
  /** Called when a place is chosen, or with null when the choice is cleared. */
  onActiveChange?: (id: string | null) => void;
  /** Thin white guide lines with a dot at each crossing. @default true */
  guides?: boolean;
  /** Seed of the layer outlines and the strips. @default 4 */
  seed?: number;
  /** Stop the breathing and make changes at once. @default false */
  paused?: boolean;
  /** Content laid over the picture. Only its own boxes take pointer events. */
  children?: ReactNode;
  /** Additional classes. Give it a height to override the default shape. */
  className?: string;
}

const NO_MARKERS: FoldMarker[] = [];
const TONES = ["#0b7a5e", "#c2410c", "#0a6578"];
/** The moment shown when nothing moves: halfway through a step. */
const STILL_AT = 6;
const GUIDES: Record<FoldForm, { x: readonly number[]; y: readonly number[] }> = {
  bloom: { x: [FOLD_CENTER.bloom[0] - 0.34, FOLD_CENTER.bloom[0]], y: [FOLD_CENTER.bloom[1], FOLD_CENTER.bloom[1] + 0.38] },
  slope: { x: [0.3, 0.7], y: [0.3, 0.7] },
  cliff: { x: [0.34, 0.68], y: [0.3, 0.7] },
};

const finite = (value: number, fallback: number) => (Number.isFinite(value) ? value : fallback);
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const round = (value: number) => Math.round(value * 10) / 10;

/* ---------------------------------------------------------------------------- without a shader */

/** Area of the fallback drawing. Its sides follow the box, so the field's unit matches the markers'. */
const VIEW_AREA = 960_000;
/** Width of a note, used to keep it inside the picture. */
const NOTE_WIDTH = 208;

/** Six shapes cut from the same field, with gradients and a grain tile. Shows until the canvas draws. */
function Fallback({ scene, colors, dark, ratio, covered }: { scene: FoldScene; colors: readonly string[]; dark: boolean; ratio: number; covered: boolean }) {
  const id = useId();
  const theme = FOLD_THEMES[dark ? "dark" : "light"];
  const viewWidth = Math.round(Math.sqrt(VIEW_AREA * ratio));
  const viewHeight = Math.round(Math.sqrt(VIEW_AREA / ratio));
  const shapes = useMemo(() => {
    const clock = foldClock(STILL_AT);
    const unit = Math.sqrt(viewWidth * viewHeight);
    const [cx, cy] = FOLD_CENTER[scene.form];
    const radial = scene.formIndex === 0;
    const count = radial ? 5 : 6;
    const slots: (number | "star")[] = Array.from({ length: count }, (_, i) => Math.max(0, Math.round(((count - i - 1) / (count - 1)) * (scene.layers - 2)) + 1));
    if (radial) slots.push("star");
    return slots.map((slot) => {
      const points = foldOutline(scene, slot === "star" ? slot : Math.min(slot, scene.layers - 1), clock, radial ? 150 : 180);
      return `M${points.map(([x, y]) => `${round(cx * viewWidth + x * unit)} ${round(cy * viewHeight + y * unit)}`).join("L")}Z`;
    });
  }, [scene, viewWidth, viewHeight]);
  const specks = useMemo(() => {
    const random = createRandom("fold-grain");
    return Array.from({ length: 220 }, () => ({ x: round(random.range(0, 119)), y: round(random.range(0, 119)), light: random.chance(0.5) }));
  }, []);
  // The side of slope and cliff that fades into the paper.
  const open = scene.formIndex === 0 ? null : scene.formIndex === 1 ? FOLD.slopeDir : FOLD.cliffDir;
  return (
    <svg
      viewBox={`0 0 ${viewWidth} ${viewHeight}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      // Under the finished canvas it would only cost paint time.
      className={cn("absolute inset-0 size-full", covered && "invisible transition-[visibility] delay-700 duration-0")}
    >
      <defs>
        {/* One color field for every layer, so a sheet keeps the hue of the place it lies on. */}
        <linearGradient id={`${id}-ground`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={viewWidth} y2={round(viewHeight * 0.4)}>
          {colors.map((color, i) => (
            <stop key={i} offset={`${round((i / Math.max(1, colors.length - 1)) * 100)}%`} stopColor={color} />
          ))}
        </linearGradient>
        {open && (
          <linearGradient id={`${id}-open`} x1={round(0.5 - open[0] / 2)} y1={round(0.5 - open[1] / 2)} x2={round(0.5 + open[0] / 2)} y2={round(0.5 + open[1] / 2)}>
            <stop offset="45%" stopColor={theme.paper} stopOpacity="0" />
            <stop offset="100%" stopColor={theme.paper} stopOpacity="0.9" />
          </linearGradient>
        )}
        <pattern id={`${id}-grain`} width="120" height="120" patternUnits="userSpaceOnUse">
          {specks.map((speck, i) => (
            <rect key={i} x={speck.x} y={speck.y} width="1.6" height="1.6" fill={speck.light ? "#ffffff" : "#3a1430"} opacity={speck.light ? 0.6 : 0.28} />
          ))}
        </pattern>
        <filter id={`${id}-shadow`} x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="6" dy="11" stdDeviation="15" floodColor="#3a1024" floodOpacity="0.5" />
        </filter>
        <filter id={`${id}-soft`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="17" />
        </filter>
        <filter id={`${id}-glow`} x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
        {shapes.map((d, i) => (
          <path key={i} id={`${id}-shape-${i}`} d={d} />
        ))}
        {shapes.map((_, i) => (
          <clipPath key={i} id={`${id}-clip-${i}`}>
            <use href={`#${id}-shape-${i}`} />
          </clipPath>
        ))}
      </defs>
      <rect width={viewWidth} height={viewHeight} fill={`url(#${id}-ground)`} />
      {shapes.map((_, i) => (
        <g key={i}>
          <use href={`#${id}-shape-${i}`} fill={`url(#${id}-ground)`} filter={`url(#${id}-shadow)`} />
          {/* Inner sheets are a little paler than outer ones; the star most of all. */}
          <use href={`#${id}-shape-${i}`} fill={theme.wash} opacity={round(theme.washAmount * (i === shapes.length - 1 && scene.formIndex === 0 ? 0.7 : i * 0.035))} />
          <g clipPath={`url(#${id}-clip-${i})`} fill="none">
            <use href={`#${id}-shape-${i}`} stroke={theme.wash} strokeWidth="76" opacity={round(theme.washAmount * 0.95)} filter={`url(#${id}-soft)`} />
          </g>
          <use href={`#${id}-shape-${i}`} fill="none" stroke={theme.glow} strokeWidth="9" strokeLinejoin="round" opacity="0.75" filter={`url(#${id}-glow)`} />
          <use href={`#${id}-shape-${i}`} fill="none" stroke={theme.glow} strokeWidth="3.5" strokeLinejoin="round" />
        </g>
      ))}
      {open && <rect width={viewWidth} height={viewHeight} fill={`url(#${id}-open)`} />}
      <rect width={viewWidth} height={viewHeight} fill={`url(#${id}-grain)`} />
    </svg>
  );
}

/* ------------------------------------------------------------------------------- the component */

interface Moving {
  last: number;
  clock: number;
  panX: number;
  panY: number;
  align: number;
  lift: Float32Array;
}

interface Drag {
  pointer: number;
  x: number;
  from: number;
  moved: boolean;
}

/**
 * Torn paper layers with bright edges that breathe outward, with your places pinned to them.
 *
 * ```tsx
 * <FoldLayerMap markers={[{ id: "train", label: "On the late train", layer: 3, angle: 120 }]} />
 * ```
 */
export function FoldLayerMap({
  form = "bloom",
  colors,
  layers = 7,
  rim = 1,
  grain = 1,
  speed = 1,
  strips,
  align,
  markers = NO_MARKERS,
  activeId,
  onActiveChange,
  guides = true,
  seed = 4,
  paused = false,
  children,
  className,
}: FoldLayerMapProps) {
  const noteId = useId();
  const [chosen, setChosen] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [dark, setDark] = useState(false);
  /** Width over height of the box, for the fallback drawing. */
  const [ratio, setRatio] = useState(1.5);
  /** Bumped to draw one more frame when nothing is animating. */
  const [, setRedraws] = useState(0);
  const active = activeId !== undefined ? activeId : chosen;
  const activeMarker = markers.find((marker) => marker.id === active);
  const lifted = markers.find((marker) => marker.id === hovered) ?? markers.find((marker) => marker.id === focused) ?? activeMarker;

  const scene = useMemo(() => foldScene({ form, layers, seed }), [form, layers, seed]);
  const palette = colors && colors.length > 0 ? colors : FOLD_COLORS[dark ? "dark" : "light"];
  const paletteKey = palette.join();
  const stops = useMemo(() => foldStops(paletteKey.split(",")), [paletteKey]);
  const theme = useMemo(() => foldThemeVectors(FOLD_THEMES[dark ? "dark" : "light"]), [dark]);
  const center = FOLD_CENTER[scene.form];
  const cutting = foldStripShifts(strips, 0, center[0], seed).count > 0;

  const rootRef = useRef<HTMLDivElement>(null);
  const guidesRef = useRef<HTMLDivElement>(null);
  const sliderRef = useRef<HTMLInputElement>(null);
  const markerRefs = useRef(new Map<string, HTMLLIElement>());
  const size = useRef({ width: 0, height: 0 });
  const reduced = useRef(false);
  /** True without a shader: the drawing neither pans nor splits, so the markers must not either. */
  const flat = useRef(false);
  const own = useRef(0);
  const drag = useRef<Drag | null>(null);
  const dragged = useRef(false);
  const moving = useRef<Moving>({ last: 0, clock: STILL_AT, panX: 0, panY: 0, align: 0, lift: new Float32Array(FOLD.maxLayers) });

  /** Moves everything one step toward where it should be, and puts the DOM pieces on the picture. */
  const place = (dt: number) => {
    const m = moving.current;
    const { width, height } = size.current;
    const snap = paused || reduced.current;
    const ease = snap ? 1 : 1 - Math.exp(-dt * 7);
    if (!snap && !lifted && !drag.current) m.clock += dt * clamp(finite(speed, 1), 0, 8);
    const clock = foldClock(reduced.current ? STILL_AT : m.clock);

    const wanted = clamp(finite(align ?? own.current, 0), 0, 1);
    m.align += ((reduced.current ? (wanted < 0.5 ? 0 : 1) : wanted) - m.align) * ease;
    const cut = foldStripShifts(flat.current ? undefined : strips, m.align, center[0], seed);

    let toX = 0;
    let toY = 0;
    if (activeMarker && width > 0 && !flat.current) {
      const point = foldMarkerPoint(scene, activeMarker, clock, width, height);
      toX = width / 2 - point.x;
      toY = height / 2 - point.y;
    }
    m.panX = flat.current ? 0 : m.panX + (toX - m.panX) * ease;
    m.panY = flat.current ? 0 : m.panY + (toY - m.panY) * ease;

    const slot = lifted ? Math.round(clamp(finite(lifted.layer, 0), 0, scene.layers - 1)) : -1;
    for (let i = 0; i < m.lift.length; i++) m.lift[i] += ((i === slot ? 1 : 0) - m.lift[i]) * ease;

    if (guidesRef.current) guidesRef.current.style.transform = `translate3d(${m.panX}px, ${m.panY}px, 0)`;
    if (sliderRef.current && !drag.current && document.activeElement !== sliderRef.current) sliderRef.current.value = String(Math.round(wanted * 100));
    if (width > 0) {
      for (const marker of markers) {
        const item = markerRefs.current.get(marker.id);
        if (!item) continue;
        const point = foldMarkerPoint(scene, marker, clock, width, height);
        const x = clamp(foldStripPlace(cut, (point.x + m.panX) / width) * width, Math.min(22, width / 2), width - Math.min(22, width / 2));
        const y = clamp(point.y + m.panY, Math.min(22, height / 2), height - Math.min(22, height / 2));
        const pill = item.querySelector("button")?.offsetWidth ?? 0;
        item.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        item.style.opacity = "1";
        item.dataset.flip = String(x + pill - 22 > width - 8 && x - pill + 22 > 8);
        item.dataset.up = String(y > height * 0.66);
        const noteLeft = clamp(x - 12, 8, Math.max(8, width - NOTE_WIDTH - 8)) - x;
        item.style.setProperty("--fold-note", `${round(noteLeft)}px`);
      }
    }
    return { clock, cut, width, height };
  };

  const { ref: shaderRef, status } = useShaderCanvas<HTMLDivElement>({
    fragmentShader: FOLD_SHADER,
    paused,
    uniforms: () => {
      const now = performance.now();
      const m = moving.current;
      const dt = m.last ? Math.min(0.05, (now - m.last) / 1000) : 0;
      m.last = now;
      const { clock, cut, width, height } = place(dt);
      return foldUniforms({
        scene,
        clock,
        width,
        px: Math.min(window.devicePixelRatio || 1, 1.5),
        unit: Math.sqrt(width * height) || 1,
        center: [center[0] * width + m.panX, center[1] * height + m.panY],
        strips: cut,
        cut: cut.count > 0 ? 1 - m.align : 0,
        lift: m.lift,
        stops,
        theme,
        rim: clamp(finite(rim, 1), 0, 1.5),
        grain: clamp(finite(grain, 1), 0, 1.5),
      });
    },
  });

  const draggable = cutting && align === undefined && status !== "fallback";

  // Without a running canvas (no WebGL, paused or reduced motion) the DOM pieces are placed here.
  useEffect(() => {
    flat.current = status === "fallback";
    if (status !== "running") place(0);
  });

  const placeRef = useRef(place);
  useEffect(() => {
    placeRef.current = place;
  });

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotion = () => {
      reduced.current = motion.matches;
      setRedraws((n) => n + 1);
    };
    reduced.current = motion.matches;
    const resize = new ResizeObserver(() => {
      size.current = { width: root.clientWidth, height: root.clientHeight };
      if (root.clientHeight > 0) setRatio(Math.round((root.clientWidth / root.clientHeight) * 100) / 100);
      placeRef.current(0);
    });
    resize.observe(root);
    const readTheme = () => {
      const [r, g, b] = cssColorToRgb(getComputedStyle(root).backgroundColor, root);
      setDark(r * 0.3 + g * 0.6 + b * 0.1 < 110);
    };
    const frame = requestAnimationFrame(readTheme);
    const stopTheme = observeTheme(readTheme);
    // A theme switched on a wrapper, not on <html>.
    const themed = root.closest("[data-theme]");
    const themeObserver = new MutationObserver(readTheme);
    if (themed) themeObserver.observe(themed, { attributes: true, attributeFilter: ["data-theme", "class"] });
    motion.addEventListener("change", onMotion);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      stopTheme();
      themeObserver.disconnect();
      motion.removeEventListener("change", onMotion);
    };
  }, []);

  // Scrolling the page past the picture brings the strips into line.
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !draggable) return;
    const height = window.innerHeight;
    const start = clamp(root.getBoundingClientRect().top, height * 0.15, height * 0.6);
    const progress = () => clamp((start - root.getBoundingClientRect().top) / (height * 0.4), 0, 1);
    let seen = progress();
    const onScroll = () => {
      const next = progress();
      if (Math.abs(next - seen) < 0.004) return;
      const before = own.current < 0.5;
      seen = next;
      own.current = next;
      if (reduced.current ? before !== next < 0.5 : paused) setRedraws((n) => n + 1);
    };
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    return () => window.removeEventListener("scroll", onScroll, { capture: true });
  }, [draggable, paused]);

  const setOwnAlign = (next: number) => {
    const before = own.current < 0.5;
    own.current = clamp(next, 0, 1);
    if (reduced.current ? before !== own.current < 0.5 : paused) setRedraws((n) => n + 1);
  };

  const choose = (id: string | null) => {
    if (id === active) return;
    if (activeId === undefined) setChosen(id);
    onActiveChange?.(id);
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    dragged.current = false;
    if (!draggable || event.button !== 0) return;
    drag.current = { pointer: event.pointerId, x: event.clientX, from: moving.current.align, moved: false };
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current || current.pointer !== event.pointerId) return;
    // A mouse released outside before the drag was captured.
    if (event.pointerType === "mouse" && event.buttons === 0) {
      drag.current = null;
      return;
    }
    const dx = event.clientX - current.x;
    if (!current.moved) {
      if (Math.abs(dx) < 6) return;
      current.moved = true;
      dragged.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    setOwnAlign(current.from + dx / Math.max(1, size.current.width * 0.55));
  };
  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointer === event.pointerId) drag.current = null;
  };

  const markerRef = (id: string) => (node: HTMLLIElement | null) => {
    if (!node) return;
    markerRefs.current.set(id, node);
    return () => {
      markerRefs.current.delete(id);
    };
  };

  const lines = GUIDES[scene.form];
  // A narrow box shows three places; a chosen one further down the list takes the third spot.
  const narrowLimit = markers.findIndex((marker) => marker.id === active) >= 3 ? 2 : 3;

  return (
    <div ref={rootRef} className={cn("@container relative isolate w-full overflow-hidden rounded-2xl bg-background", className)}>
      <div aria-hidden="true" className="aspect-[4/5] min-h-[28rem] w-full @2xl:aspect-[3/2]" />
      <div
        className={cn("absolute inset-0", draggable && "cursor-ew-resize touch-pan-y select-none")}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
        onClick={() => {
          if (!dragged.current) choose(null);
        }}
      >
        <Fallback scene={scene} colors={palette} dark={dark} ratio={ratio} covered={status === "running" || status === "static"} />
        <div ref={shaderRef} className="absolute inset-0" />
        {guides && (
          <div ref={guidesRef} aria-hidden="true" className="pointer-events-none absolute inset-0">
            {lines.x.map((x) => (
              <span key={x} className="absolute -top-full h-[300%] w-px bg-white/55" style={{ left: `${round(x * 100)}%` }} />
            ))}
            {lines.y.map((y) => (
              <span key={y} className="absolute -left-full h-px w-[300%] bg-white/55" style={{ top: `${round(y * 100)}%` }} />
            ))}
            {lines.x.flatMap((x) =>
              lines.y.map((y) => <span key={`${x}-${y}`} className="absolute -mt-[3px] -ml-[3px] size-[7px] rounded-full bg-white" style={{ left: `${round(x * 100)}%`, top: `${round(y * 100)}%` }} />),
            )}
          </div>
        )}
      </div>
      {children && <div className="pointer-events-none absolute inset-0 *:pointer-events-auto">{children}</div>}
      {markers.length > 0 && (
        <ul aria-label="Marked places" className="pointer-events-none absolute inset-0">
          {markers.map((marker, index) => {
            const on = marker.id === active;
            const open = on || marker.id === hovered || marker.id === focused;
            return (
              <li
                key={marker.id}
                ref={markerRef(marker.id)}
                className={cn("group/mark absolute top-0 left-0", index >= narrowLimit && !on && "@max-xl:hidden", open && "z-10")}
                style={{ opacity: 0 }}
              >
                <button
                  type="button"
                  aria-pressed={on}
                  aria-describedby={marker.note ? `${noteId}-${index}` : undefined}
                  className="pointer-events-auto absolute top-0 left-0 flex h-11 w-max -translate-x-[22px] -translate-y-1/2 cursor-pointer items-center gap-1.5 rounded-full px-[13px] outline-none group-data-[flip=true]/mark:-translate-x-[calc(100%-22px)] group-data-[flip=true]/mark:flex-row-reverse focus-visible:ring-2 focus-visible:ring-white"
                  onPointerEnter={(event) => {
                    if (event.pointerType !== "touch") setHovered(marker.id);
                  }}
                  onPointerLeave={() => setHovered((id) => (id === marker.id ? null : id))}
                  onFocus={(event) => {
                    if (event.currentTarget.matches(":focus-visible")) setFocused(marker.id);
                  }}
                  onBlur={() => setFocused((id) => (id === marker.id ? null : id))}
                  onClick={() => choose(on ? null : marker.id)}
                  onKeyDown={(event) => {
                    if (event.key !== "Escape" || !open) return;
                    event.stopPropagation();
                    setHovered(null);
                    setFocused(null);
                    choose(null);
                  }}
                >
                  <span
                    aria-hidden="true"
                    className={cn("size-[18px] shrink-0 rounded-full border-[5px] bg-white shadow-[0_0_0_1.5px_#fff,0_2px_8px_rgb(40_10_50/0.35)] transition-transform motion-reduce:transition-none", open && "scale-[1.3]")}
                    style={{ borderColor: marker.tone ?? TONES[index % TONES.length], transitionDuration: `${duration.quick}s` }}
                  />
                  <span className={cn("rounded-full px-2.5 py-1 font-mono text-[11px] leading-4 tracking-wide whitespace-nowrap uppercase shadow-[0_2px_10px_rgb(40_10_50/0.18)]", on ? "bg-[#1d1722] text-white" : "bg-white text-[#1d1722]")}>
                    {marker.label}
                  </span>
                </button>
                {marker.note && (
                  <div
                    id={`${noteId}-${index}`}
                    className={cn(
                      "absolute top-[18px] left-[var(--fold-note,-12px)] w-52 rounded-xl bg-white p-3 text-[13px] leading-5 text-[#3c3443] shadow-[0_12px_32px_rgb(40_10_50/0.22)] transition-[opacity,transform,visibility] group-data-[up=true]/mark:top-auto group-data-[up=true]/mark:bottom-[18px] motion-reduce:transition-none",
                      open ? "visible translate-y-0 opacity-100" : "invisible -translate-y-1 opacity-0",
                    )}
                    style={{ transitionDuration: `${duration.quick}s` }}
                  >
                    {marker.note}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {draggable && (
        <label className="absolute top-3 right-3 flex h-11 items-center gap-2 rounded-full bg-white px-4 font-mono text-[11px] tracking-wide text-[#1d1722] uppercase shadow-[0_4px_16px_rgb(40_10_50/0.2)]">
          Align
          <input
            ref={sliderRef}
            type="range"
            min={0}
            max={100}
            defaultValue={0}
            aria-label="Bring the strips into line"
            className="h-11 w-24 cursor-pointer accent-[#1d1722] @md:w-32"
            onChange={(event: ChangeEvent<HTMLInputElement>) => setOwnAlign(Number(event.target.value) / 100)}
          />
        </label>
      )}
    </div>
  );
}
