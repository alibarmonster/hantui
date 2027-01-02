"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { RollingDigits } from "@/components/ui/rolling-digits/rolling-digits";
import { createMeltSpring, meltNeck } from "@/lib/melt";
import { cn } from "@/lib/utils";

export interface MeltPriceRangeProps {
  /** Controlled lowest and highest chosen value. */
  value?: [number, number];
  /** Chosen range at first when uncontrolled. Defaults to the full range. */
  defaultValue?: [number, number];
  /** Called on every change, also while dragging. */
  onValueChange?: (value: [number, number]) => void;
  /** Called once a change is finished: pointer released, key pressed, bar clicked or Clear. */
  onValueCommit?: (value: [number, number]) => void;
  /** Lowest possible value. @default 20 */
  min?: number;
  /** Highest possible value. @default 300 */
  max?: number;
  /** Distance between values. @default 5 */
  step?: number;
  /** Smallest distance between the two handles. Pushing one against the other moves both. @default 0 */
  minRange?: number;
  /** Count of items in each bar, from `min` to `max` in equal slices. An empty list hides the histogram. Defaults to 28 sample bars. */
  bins?: readonly number[];
  /** Count for a range, instead of adding up the bars inside it. */
  getCount?: (range: [number, number]) => number;
  /** Text of a value, on the handles and for screen readers. @default (value) => `€${value}` */
  formatValue?: (value: number) => string;
  /** Title of the card. @default "Price per night" */
  label?: string;
  /** Plural noun after the count. A final s is dropped for a count of one. @default "places" */
  unit?: string;
  /** Where handles may rest: on every step, or only on the edges of the bars. @default "step" */
  snap?: "step" | "bars";
  /** Show the Clear button. @default true */
  clearable?: boolean;
  /** Turn the slider off. */
  disabled?: boolean;
  /** Additional classes for the card. */
  className?: string;
}

/* -------------------------------------------------------------------------- numbers */

const SAMPLE_BINS: readonly number[] = [3, 8, 15, 27, 39, 58, 66, 61, 52, 57, 49, 38, 34, 28, 31, 23, 18, 20, 15, 12, 13, 9, 7, 9, 4, 6, 1, 4];
const euros = (value: number) => `€${value}`;

const clamp = (v: number, low: number, high: number) => (v < low ? low : v > high ? high : v);
const finiteOr = (v: number | undefined, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
/** Cuts the noise of floating point sums, such as 0.1 + 0.2. */
const tidy = (v: number) => Math.round(v * 1e8) / 1e8;

interface Bounds {
  min: number;
  max: number;
  /** Distance between resting values; 0 means anywhere. */
  unit: number;
  gap: number;
}

/** The nearest resting value inside the limits. The two ends can always be reached. */
function snapTo(raw: number, { min, max, unit }: Bounds): number {
  if (!(raw > min)) return min;
  if (raw >= max) return max;
  return unit > 0 ? clamp(tidy(min + Math.round((raw - min) / unit) * unit), min, max) : raw;
}

type Handle = "low" | "high";
type Range = [number, number];

/** Move one handle to a value; it pushes the other one along when they get closer than the gap. */
function moveHandle([low, high]: Range, handle: Handle, raw: number, bounds: Bounds): Range {
  const { min, max, gap } = bounds;
  if (handle === "low") {
    const next = clamp(snapTo(raw, bounds), min, tidy(max - gap));
    return [next, Math.max(high, tidy(next + gap))];
  }
  const next = clamp(snapTo(raw, bounds), tidy(min + gap), max);
  return [Math.min(low, tidy(next - gap)), next];
}

/** Move both handles together, keeping their distance. */
function moveBoth([low, high]: Range, raw: number, bounds: Bounds): Range {
  const width = tidy(high - low);
  const next = Math.min(snapTo(raw, bounds), tidy(bounds.max - width));
  return [Math.max(bounds.min, next), tidy(Math.max(bounds.min, next) + width)];
}

/* -------------------------------------------------------------------------- the ink (no React) */

/** Handle height in px. */
const HEIGHT = 44;
/** Space inside a handle beside its label, both sides together, in px. */
const PADDING = 26;
/** Below this distance between the handles, in px, they are one pill. */
const MERGE = 104;
/** Room for the dash between the two labels of one pill, beyond what the handles take, in px. */
const DASH_ROOM = 12;
/** From this distance on the band is a thread. */
const FAR = 320;

interface RangeFrame {
  /** Chosen values as shares of the whole range. */
  low: number;
  high: number;
  /** A handle is held: bars at the border turn half grey. */
  dragging: boolean;
  /** Reduced motion: be there at once and never stretch. */
  still: boolean;
}

/** Where the handles are drawn, in px from the left of the slider. */
interface RangeLayout {
  width: number;
  /** Distance from either end to the first and last value. */
  pad: number;
  low: number;
  high: number;
  lowWidth: number;
  highWidth: number;
  /** The two handles read as one pill. */
  merged: boolean;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const unit = (v: number) => clamp(v, 0, 1);
const fixed = (v: number) => Math.round(v * 100) / 100;

/** Springs for both handles and the band between them, drawn as one path. One frame loop, only while something moves. */
function createRangeInk(stage: () => HTMLElement | null) {
  const low = createMeltSpring(0, { overshoot: 0.2, settle: 0.28, rest: 0.0004 });
  const high = createMeltSpring(1, { overshoot: 0.2, settle: 0.28, rest: 0.0004 });
  const merge = createMeltSpring(0, { overshoot: 0.35 });
  let frame = 0;
  let last = 0;
  let started = false;
  let dragging = false;
  let still = false;
  let pull = { low: 0, high: 0 };
  let layout: RangeLayout | null = null;
  let observed: HTMLElement | null = null;

  const resize = new ResizeObserver(() => draw());

  const find = (node: HTMLElement, name: string) => node.querySelector<HTMLElement>(`[data-range="${name}"]`);

  function draw() {
    const node = observed;
    if (!node) return;
    const ink = node.querySelector('[data-range="ink"]');
    const light = find(node, "light");
    const lowText = find(node, "low-text");
    const highText = find(node, "high-text");
    const dash = find(node, "dash");
    const lowThumb = find(node, "low-thumb");
    const highThumb = find(node, "high-thumb");
    if (!ink || !light || !lowText || !highText || !dash || !lowThumb || !highThumb) return;
    const width = node.offsetWidth;
    if (!(width > 0)) return;

    // The ends leave room for the widest handle, so the values never shift as labels change.
    const widest = Math.max(0, ...Array.from(node.querySelectorAll<HTMLElement>('[data-range="sizer"]'), (el) => el.offsetWidth));
    const pad = Math.min(width / 2, Math.max(HEIGHT, widest + PADDING) / 2 + 4);
    node.style.setProperty("--pad", `${fixed(pad)}px`);

    const lowWord = lowText.offsetWidth;
    const highWord = highText.offsetWidth;
    const lowWidth = Math.max(HEIGHT, lowWord + PADDING);
    const highWidth = Math.max(HEIGHT, highWord + PADDING);
    const span = Math.max(0, width - pad * 2);
    let a = pad + low.value * span;
    let b = pad + high.value * span;
    const distance = b - a;
    // In one pill the two labels stand side by side around a dash, wherever the values put them.
    const need = (lowWidth + highWidth) / 2 + DASH_ROOM;
    const merged = (high.target - low.target) * span < Math.max(MERGE, need);
    const wanted = merged ? 1 : 0;
    if (still || !started) merge.jump(wanted);
    else if (merge.target !== wanted) {
      merge.set(wanted);
      start();
    }
    const together = unit(merge.value);
    const apart = mix(Math.max(distance, need), need, together);
    if (apart !== distance) {
      const least = apart / 2 + lowWidth / 2;
      const middle = clamp((a + b) / 2, least, Math.max(least, width - apart / 2 - highWidth / 2));
      a = middle - apart / 2;
      b = middle + apart / 2;
    }
    const neck = mix(10, 2, unit((distance - MERGE) / (FAR - MERGE)));
    const trail = (left: number, w: number, s: number) => ({ x: left - Math.max(0, s), y: 0, width: w + Math.abs(s), height: HEIGHT });
    const d = meltNeck(trail(a - lowWidth / 2, lowWidth, pull.low), trail(b - highWidth / 2, highWidth, pull.high), mix(neck, HEIGHT * 0.9, together));
    ink.setAttribute("d", d);
    light.style.clipPath = d ? `path("${d}")` : "inset(50%)";

    lowText.style.transform = `translateX(${fixed(a - lowWord / 2)}px)`;
    highText.style.transform = `translateX(${fixed(b - highWord / 2)}px)`;
    dash.style.transform = `translateX(${fixed((a + lowWord / 2 + b - highWord / 2) / 2 - 7)}px)`;
    dash.style.opacity = String(fixed(unit((merge.value - 0.5) * 2)));
    lowThumb.style.transform = `translateX(${fixed(a - lowWidth / 2)}px)`;
    lowThumb.style.width = `${fixed(lowWidth)}px`;
    highThumb.style.transform = `translateX(${fixed(b - highWidth / 2)}px)`;
    highThumb.style.width = `${fixed(highWidth)}px`;

    const bars = node.querySelectorAll<HTMLElement>('[data-range="bar"]');
    const n = bars.length;
    bars.forEach((bar, i) => {
      const center = (i + 0.5) / n;
      // At rest a bar is in or out; in the hand it fades over one bar's width at each end.
      const share = dragging ? unit((center - low.value) * n + 0.5) * unit((high.value - center) * n + 0.5) : center >= low.target && center <= high.target ? 1 : 0;
      bar.style.opacity = String(fixed(share));
    });

    layout = { width, pad, low: a, high: b, lowWidth, highWidth, merged };
  }

  function tick(now: number) {
    const dt = last ? clamp((now - last) / 1000, 0.001, 0.064) : 1 / 60;
    last = now;
    const before = { low: low.value, high: high.value };
    let moving = low.step(dt);
    moving = high.step(dt) || moving;
    moving = merge.step(dt) || moving;
    // A handle pulled fast trails behind itself, by up to 12 px.
    const span = layout ? Math.max(0, layout.width - layout.pad * 2) : 0;
    const follow = Math.min(1, dt * 16);
    for (const [handle, spring] of [["low", low], ["high", high]] as const) {
      const speed = ((spring.value - before[handle]) * span) / dt;
      pull[handle] += (clamp(speed * 0.014, -12, 12) - pull[handle]) * follow;
      if (Math.abs(pull[handle]) < 0.15) pull[handle] = 0;
      else moving = true;
    }
    const merging = merge.target;
    draw();
    frame = moving || merge.target !== merging ? requestAnimationFrame(tick) : 0;
  }

  function start() {
    if (frame) return;
    last = 0;
    frame = requestAnimationFrame(tick);
  }

  return {
    draw,
    /** The layout as drawn now, for hit testing. */
    layout: () => layout,
    /** Head for a new range from wherever the handles are now. */
    sync(next: RangeFrame) {
      const node = stage();
      if (!node) return;
      if (node !== observed) {
        resize.disconnect();
        resize.observe(node);
        observed = node;
      }
      dragging = next.dragging;
      still = next.still;
      const jump = still || !started;
      if (jump) {
        low.jump(next.low);
        high.jump(next.high);
        pull = { low: 0, high: 0 };
      } else {
        low.set(next.low);
        high.set(next.high);
      }
      draw();
      started = true;
      if (!still && !jump) start();
    },
    dispose() {
      cancelAnimationFrame(frame);
      frame = 0;
      resize.disconnect();
    },
  };
}

type RangeInk = ReturnType<typeof createRangeInk>;

/* -------------------------------------------------------------------------- component */

const prefersStill = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

interface Drag {
  pointer: number;
  part: Handle | "band";
  /** Distance from the pointer to the held value when the drag started, as a share of the range. */
  offset: number;
  /** Range when the drag started. */
  from: Range;
  /** A press on the bare track that has not moved the handle yet, as a share of the range. */
  jump: number | null;
  /** Where the press started, in px from the left of the slider. */
  x: number;
}

/** A price filter whose two handles are drops on a thread: apart the thread gets thin, close they melt into one pill. */
export function MeltPriceRange({
  value,
  defaultValue,
  onValueChange,
  onValueCommit,
  min: minProp = 20,
  max: maxProp = 300,
  step = 5,
  minRange = 0,
  bins = SAMPLE_BINS,
  getCount,
  formatValue = euros,
  label = "Price per night",
  unit: noun = "places",
  snap = "step",
  clearable = true,
  disabled = false,
  className,
}: MeltPriceRangeProps) {
  const id = useId();
  const min = finiteOr(minProp, 0);
  const max = Math.max(min, finiteOr(maxProp, min));
  const span = max - min;
  const counts = bins.map((bin) => Math.max(0, finiteOr(bin, 0)));
  const bounds: Bounds = {
    min,
    max,
    unit: snap === "bars" && counts.length > 0 ? span / counts.length : Math.max(0, finiteOr(step, 0)),
    gap: clamp(finiteOr(minRange, 0), 0, span),
  };

  const [internal, setInternal] = useState<Range>(() => defaultValue ?? [min, max]);
  const source = value ?? internal;
  const first = clamp(finiteOr(source[0], min), min, max);
  const second = clamp(finiteOr(source[1], max), min, max);
  const low = Math.min(first, second);
  const high = Math.max(first, second);
  /** Where a value sits in the range, 0 to 1. A range of one value sits in the middle. */
  const share = (v: number) => (span > 0 ? (v - min) / span : 0.5);

  const [dragging, setDragging] = useState<Handle | "band" | null>(null);
  const [hovered, setHovered] = useState(-1);
  const [message, setMessage] = useState("");

  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const inkRef = useRef<RangeInk | null>(null);
  const drag = useRef<Drag | null>(null);
  /** The newest range, ahead of the next render, for a release right after a move. */
  const latest = useRef<Range>([low, high]);
  const lowRef = useRef<HTMLDivElement>(null);
  const highRef = useRef<HTMLDivElement>(null);

  const countOf = (range: Range) => {
    if (getCount) return finiteOr(getCount(range), 0);
    if (!counts.length) return null;
    return counts.reduce((total, bin, i) => {
      const center = (i + 0.5) / counts.length;
      return center >= share(range[0]) && center <= share(range[1]) ? total + bin : total;
    }, 0);
  };
  const words = (count: number) => (count === 1 ? noun.replace(/s$/, "") : noun);
  const count = countOf([low, high]);
  const tallest = Math.max(0, ...counts);

  const emit = (next: Range) => {
    const now = latest.current;
    if (next[0] === now[0] && next[1] === now[1]) return;
    latest.current = next;
    if (value === undefined) setInternal(next);
    onValueChange?.(next);
  };
  const commit = (next: Range) => {
    onValueCommit?.(next);
    const total = countOf(next);
    setMessage(total === null ? "" : `${total} ${words(total)}, ${formatValue(next[0])} to ${formatValue(next[1])}`);
  };

  useLayoutEffect(() => {
    latest.current = [low, high];
  }, [low, high]);

  useLayoutEffect(() => {
    const ink = createRangeInk(() => stageRef.current);
    inkRef.current = ink;
    rootRef.current?.setAttribute("data-melted", "");
    // The handles are sized by their labels, which change width when the web font arrives.
    let mounted = true;
    void document.fonts?.ready.then(() => mounted && ink.draw());
    return () => {
      mounted = false;
      ink.dispose();
      inkRef.current = null;
    };
  }, []);

  const lowShare = share(low);
  const highShare = share(high);
  const lowLabel = formatValue(low);
  const highLabel = formatValue(high);
  const held = dragging !== null;
  useLayoutEffect(() => {
    inkRef.current?.sync({ low: lowShare, high: highShare, dragging: held, still: prefersStill() });
  }, [lowShare, highShare, lowLabel, highLabel, held, counts.length]);

  /* ---- pointer */

  /** A viewport point as px from the left of the slider, measured fresh so zoom and resizing are fine. */
  const localX = (clientX: number) => {
    const node = stageRef.current;
    const box = node?.getBoundingClientRect();
    if (!node || !box || !box.width) return null;
    return ((clientX - box.left) / box.width) * node.offsetWidth;
  };
  const shareAt = (x: number, { width, pad }: RangeLayout) => (width > pad * 2 ? (x - pad) / (width - pad * 2) : 0);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled || event.button !== 0 || !event.isPrimary) return;
    const x = localX(event.clientX);
    const layout = inkRef.current?.layout();
    if (x === null || !layout) return;
    event.preventDefault();
    const { low: a, high: b, lowWidth, highWidth, merged } = layout;
    // In one pill the dash in the middle is the band.
    const inner = merged ? 12 : 0;
    const part: Drag["part"] = x <= a + lowWidth / 2 - inner ? "low" : x >= b - highWidth / 2 + inner ? "high" : "band";
    const outside = x < a - lowWidth / 2 || x > b + highWidth / 2;
    const at = shareAt(x, layout);
    const from: Range = [low, high];
    latest.current = from;
    const offset = outside ? 0 : at - share(part === "high" ? high : low);
    // On touch the jump waits, so a swipe that scrolls the page changes nothing.
    const wait = outside && event.pointerType === "touch";
    drag.current = { pointer: event.pointerId, part, offset, from, jump: wait ? at : null, x };
    setDragging(part);
    setHovered(-1);
    event.currentTarget.setPointerCapture(event.pointerId);
    if (part !== "band") (part === "low" ? lowRef : highRef).current?.focus({ preventScroll: true });
    // A press on the bare track brings the nearer handle to it.
    if (outside && !wait && part !== "band") emit(moveHandle(from, part, min + at * span, bounds));
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const now = drag.current;
    if (!now || event.pointerId !== now.pointer || disabled) return;
    const x = localX(event.clientX);
    const layout = inkRef.current?.layout();
    if (x === null || !layout) return;
    if (now.jump !== null) {
      if (Math.abs(x - now.x) < 4) return;
      now.jump = null;
    }
    const raw = min + (shareAt(x, layout) - now.offset) * span;
    emit(now.part === "band" ? moveBoth(latest.current, raw, bounds) : moveHandle(latest.current, now.part, raw, bounds));
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const now = drag.current;
    if (!now || event.pointerId !== now.pointer) return;
    drag.current = null;
    setDragging(null);
    // A tap on the bare track.
    if (now.jump !== null && event.type === "pointerup" && now.part !== "band") emit(moveHandle(latest.current, now.part, min + now.jump * span, bounds));
    const next = latest.current;
    if (next[0] !== now.from[0] || next[1] !== now.from[1]) commit(next);
  };

  /** The bar under a point of the viewport. */
  const barAt = (clientX: number) => {
    const node = stageRef.current?.querySelector<HTMLElement>('[data-range="chart"]');
    const box = node?.getBoundingClientRect();
    if (!box || !box.width || !counts.length) return -1;
    return clamp(Math.floor(((clientX - box.left) / box.width) * counts.length), 0, counts.length - 1);
  };
  const binRange = (i: number): Range => [tidy(min + (span * i) / counts.length), tidy(min + (span * (i + 1)) / counts.length)];

  const onChartClick = (event: MouseEvent<HTMLDivElement>) => {
    if (disabled) return;
    const i = barAt(event.clientX);
    if (i < 0) return;
    const [start, end] = binRange(i);
    const middle = (start + end) / 2;
    const handle: Handle = Math.abs(middle - low) < Math.abs(middle - high) || middle < low ? "low" : "high";
    latest.current = [low, high];
    const next = moveHandle([low, high], handle, handle === "low" ? start : end, bounds);
    if (next[0] === low && next[1] === high) return;
    emit(next);
    commit(next);
  };

  /* ---- keyboard */

  const onKeyDown = (handle: Handle, event: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    const small = bounds.unit > 0 ? bounds.unit : span / 100;
    const big = Math.max(small, Math.round(span / 10 / (small || 1)) * small);
    const current = handle === "low" ? low : high;
    const targets: Record<string, number | undefined> = {
      ArrowLeft: current - small,
      ArrowDown: current - small,
      ArrowRight: current + small,
      ArrowUp: current + small,
      PageDown: current - big,
      PageUp: current + big,
      // The ends of this handle's own limits, which follow the other one.
      Home: handle === "low" ? min : tidy(low + bounds.gap),
      End: handle === "low" ? tidy(high - bounds.gap) : max,
    };
    const target = targets[event.key];
    if (target === undefined) return;
    event.preventDefault();
    let next = moveHandle([low, high], handle, target, bounds);
    // A limit that is off the steps is still where Home and End go.
    if (event.key === "Home" && handle === "high") next = [low, tidy(low + bounds.gap)];
    if (event.key === "End" && handle === "low") next = [tidy(high - bounds.gap), high];
    if (next[0] === low && next[1] === high) return;
    latest.current = [low, high];
    emit(next);
    commit(next);
  };

  const full = low === min && high === max;
  const clear = () => {
    if (disabled || full) return;
    latest.current = [low, high];
    emit([min, max]);
    commit([min, max]);
  };

  /* ---- render */

  const ends: [at: number, text: string][] = [
    [lowShare, lowLabel],
    [highShare, highLabel],
  ];
  /** Height of a bar in px. */
  const tall = (bin: number) => (tallest > 0 ? Math.max(5, Math.round((bin / tallest) * 155)) : 5);

  /** Server render and first paint: the same places as the ink, in CSS. */
  const place = (at: number): CSSProperties => ({ left: `calc(36px + (100% - 72px) * ${Math.round(at * 10000) / 10000})` });
  const chartX = (at: number) => `calc(var(--pad, 36px) - 10px + (100% - var(--pad, 36px) * 2 + 20px) * ${Math.round(at * 10000) / 10000})`;

  const thumb = (handle: Handle) => (
    <div
      ref={handle === "low" ? lowRef : highRef}
      data-range={`${handle}-thumb`}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={`${handle === "low" ? "Lowest" : "Highest"}, ${label}`}
      aria-valuemin={handle === "low" ? min : tidy(low + bounds.gap)}
      aria-valuemax={handle === "low" ? tidy(high - bounds.gap) : max}
      aria-valuenow={handle === "low" ? low : high}
      aria-valuetext={handle === "low" ? lowLabel : highLabel}
      aria-disabled={disabled || undefined}
      onKeyDown={(event) => onKeyDown(handle, event)}
      className={cn(
        "absolute top-0 left-0 h-11 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        disabled ? "cursor-default" : dragging === handle ? "cursor-grabbing" : "cursor-grab",
      )}
    />
  );

  return (
    <div
      ref={rootRef}
      role="group"
      aria-labelledby={`${id}-title`}
      className={cn("group/range @container w-full max-w-[520px] rounded-[22px] border-[6px] border-foreground/[0.07] bg-background text-foreground", disabled && "opacity-50", className)}
    >
      <div className="px-3 pt-2.5 pb-3.5 @[27rem]:px-[19px] @[27rem]:pt-3 @[27rem]:pb-4">
        <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-3 gap-y-2 px-1">
          <span id={`${id}-title`} className="text-[17px] font-semibold tracking-tight @[27rem]:text-lg">
            {label}
          </span>
          <div className="ml-auto flex items-center gap-3">
            {count === null ? null : (
              <span className="text-[13px] whitespace-nowrap text-muted-foreground tabular-nums">
                <RollingDigits value={count} format={{ useGrouping: true }} animateOnMount={false} /> {words(count)}
              </span>
            )}
            {clearable ? (
              <button
                type="button"
                onClick={clear}
                aria-disabled={disabled || full || undefined}
                className="relative h-8 cursor-pointer rounded-full bg-foreground/[0.07] px-4 text-[13px] font-medium outline-none transition-[background-color,transform] duration-150 after:absolute after:-inset-1.5 hover:bg-foreground/[0.12] focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.96] aria-disabled:cursor-default aria-disabled:hover:bg-foreground/[0.07] aria-disabled:active:scale-100"
              >
                Clear
              </button>
            ) : null}
          </div>
        </div>

        <div ref={stageRef} className="relative mt-3 select-none [-webkit-touch-callout:none]">
          {counts.length > 0 ? (
            <>
              <div
                aria-hidden="true"
                onClick={onChartClick}
                onPointerMove={(event) => {
                  if (event.pointerType !== "touch" && !disabled && !held) setHovered(barAt(event.clientX));
                }}
                onPointerLeave={() => setHovered(-1)}
                className={cn("relative h-[164px] touch-pan-y", !disabled && "cursor-pointer")}
              >
                <div data-range="chart" className="absolute inset-y-0 flex items-end" style={{ left: chartX(0), right: chartX(0) }}>
                  {counts.map((bin, i) => (
                    <span key={i} className="flex h-full min-w-0 flex-1 items-end justify-center">
                      <span
                        className={cn("relative w-[74%] max-w-9 rounded-[5px] bg-foreground/[0.07] transition-transform duration-150 motion-reduce:transition-none", hovered === i && "scale-x-125")}
                        style={{ height: tall(bin) }}
                      >
                        <span
                          data-range="bar"
                          data-in={((i + 0.5) / counts.length >= lowShare && (i + 0.5) / counts.length <= highShare) || undefined}
                          className="absolute inset-0 rounded-[5px] bg-foreground opacity-0 transition-opacity duration-150 data-in:opacity-100"
                        />
                      </span>
                    </span>
                  ))}
                </div>
              </div>
              {hovered >= 0 && hovered < counts.length ? (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-full border border-background bg-foreground px-3 py-1 text-xs font-medium whitespace-nowrap text-background tabular-nums"
                  // Just above its bar, kept inside the card.
                  style={{ top: Math.max(-6, 164 - tall(counts[hovered]) - 32), left: `clamp(76px, ${chartX((hovered + 0.5) / counts.length)}, 100% - 76px)` }}
                >
                  {formatValue(binRange(hovered)[0])} to {formatValue(binRange(hovered)[1])} · {counts[hovered]} {words(counts[hovered])}
                </span>
              ) : null}
            </>
          ) : null}

          <div
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onLostPointerCapture={endDrag}
            className={cn("relative mt-3 h-11 touch-pan-y", !disabled && "cursor-pointer", dragging && "cursor-grabbing")}
          >
            <span aria-hidden="true" className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-foreground/[0.07]" />

            {/* Widths of the two end labels, which set the room at both ends. */}
            <span aria-hidden="true" className="invisible absolute top-0 left-0 text-base font-medium whitespace-nowrap tabular-nums @[27rem]:text-lg">
              <span data-range="sizer" className="absolute">
                {formatValue(min)}
              </span>
              <span data-range="sizer" className="absolute">
                {formatValue(max)}
              </span>
            </span>

            {/* Server render: plain pills until the ink is drawn. */}
            <span aria-hidden="true" className="pointer-events-none absolute inset-0 text-base font-medium text-background tabular-nums group-data-melted/range:hidden @[27rem]:text-lg">
              {ends.map(([at, text], i) => (
                <span key={i} className="absolute top-0 grid h-11 min-w-11 -translate-x-1/2 place-items-center rounded-full bg-foreground px-3" style={place(at)}>
                  {text}
                </span>
              ))}
            </span>

            <div className="invisible absolute inset-0 group-data-melted/range:visible">
              <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full overflow-visible">
                <path data-range="ink" className="fill-foreground" />
              </svg>
              <div aria-hidden="true" data-range="light" className="pointer-events-none absolute inset-0 text-base font-medium text-background tabular-nums @[27rem]:text-lg" style={{ clipPath: "inset(50%)" }}>
                <span data-range="low-text" className="absolute top-0 left-0 flex h-11 items-center whitespace-nowrap">
                  {lowLabel}
                </span>
                <span data-range="dash" className="absolute top-1/2 left-0 h-0.5 w-3.5 -translate-y-1/2 rounded-full bg-current opacity-0" />
                <span data-range="high-text" className="absolute top-0 left-0 flex h-11 items-center whitespace-nowrap">
                  {highLabel}
                </span>
              </div>
              {thumb("low")}
              {thumb("high")}
            </div>
          </div>
        </div>
      </div>
      <span role="status" className="sr-only">
        {message}
      </span>
    </div>
  );
}
