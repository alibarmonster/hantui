"use client";

import { useEffect, useId, useRef, useState, type ComponentProps, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { duration } from "@/lib/motion";
import { runCanvasLoop, type CanvasLoop } from "@/lib/glyph/canvas-loop";
import { createLandscapeScene, levelRow, monthColumns, SKY_TOP, type LandscapeScene, type LandscapeTone } from "@/lib/year-landscape/scene";

/** One month of the year. */
export interface YearLandscapePoint {
  /** Short name on the pill, e.g. "May". */
  label: string;
  /** The value that sets the height and color of the ground. */
  value: number;
  /** Date or period shown on cards, e.g. "18 May". */
  date?: string;
  /** A short remark shown when the month is probed. */
  note?: string;
}

/** A month to keep a card on. */
export interface YearLandscapeHighlight {
  /** Position in `data`. */
  index: number;
  /** What the card says about it. */
  label: string;
}

export interface DitherYearLandscapeProps extends Omit<ComponentProps<"div">, "children" | "title"> {
  /** Usually twelve months, oldest first. Defaults to a sample year. */
  data?: readonly YearLandscapePoint[];
  /** Last year's values, one per month, drawn as a pale hill behind. */
  compare?: readonly number[];
  /** A water line: months below it flood. */
  threshold?: number;
  /** Writes values on cards, pills and the table. @default US dollars without cents */
  format?: (value: number) => string;
  /** Months that keep a card. @default "minmax" */
  highlights?: "minmax" | readonly YearLandscapeHighlight[];
  /** Value range that maps to height, color and weather. Fix it to compare scenarios. */
  scale?: { min?: number; max?: number };
  /** Colors and season of the scene. @default "season" */
  tone?: LandscapeTone;
  /** Controlled probed month, or null for none. */
  activeIndex?: number | null;
  /** Initial probed month when uncontrolled. @default null */
  defaultActiveIndex?: number | null;
  /** Called when the probed month changes. */
  onActiveChange?: (index: number | null) => void;
  /** The one-sentence description of the picture. Written from the data when left out. */
  summary?: string;
  /** Headline over the sky. */
  title?: ReactNode;
}

const SAMPLE: readonly YearLandscapePoint[] = [
  { label: "Jan", value: 96000, date: "31 Jan" },
  { label: "Feb", value: 84000, date: "28 Feb" },
  { label: "Mar", value: 66000, date: "31 Mar" },
  { label: "Apr", value: 48000, date: "30 Apr" },
  { label: "May", value: 36800, date: "18 May", note: "Rent and stock fall due" },
  { label: "Jun", value: 62000, date: "30 Jun" },
  { label: "Jul", value: 92000, date: "31 Jul" },
  { label: "Aug", value: 132000, date: "31 Aug" },
  { label: "Sep", value: 172000, date: "30 Sep" },
  { label: "Oct", value: 208500, date: "9 Oct", note: "Renewals arrive" },
  { label: "Nov", value: 206000, date: "30 Nov" },
  { label: "Dec", value: 194000, date: "31 Dec" },
];

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const formatMoney = (value: number) => money.format(value);

const MORPH = 0.9;
/** Seconds: sky, then hills, then color, then trees. */
const BUILD = { sky: [0, 0.3], rise: [0.15, 1.4], color: [1.55, 0.5], trees: [1.95, 0.45] } as const;
/** A little past the last stage, so rounding never leaves it just short of finished. */
const BUILT = 2.5;
const FPS = 12;

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const pct = (i: number, n: number) => `${Math.round(((i + 0.5) / Math.max(1, n)) * 10000) / 100}%`;

interface Live {
  levels: number[];
  compare: number[] | null;
  threshold: number | null;
  tone: LandscapeTone;
  active: number | null;
}

export function DitherYearLandscape({
  data = SAMPLE,
  compare,
  threshold,
  format = formatMoney,
  highlights = "minmax",
  scale,
  tone = "season",
  activeIndex,
  defaultActiveIndex = null,
  onActiveChange,
  summary,
  title,
  className,
  ...props
}: DitherYearLandscapeProps) {
  const [ownActive, setOwnActive] = useState<number | null>(defaultActiveIndex);
  const [table, setTable] = useState(false);
  const active = activeIndex !== undefined ? activeIndex : ownActive;
  const count = data.length;
  const probed = active !== null && active >= 0 && active < count ? active : null;
  const tableId = useId();

  const all = [...data.map((d) => d.value), ...(compare ?? []), ...(threshold === undefined ? [] : [threshold])];
  const low = scale?.min ?? Math.min(0, ...all);
  const high = scale?.max ?? Math.max(low + 1, ...all);
  const level = (value: number) => clamp((value - low) / Math.max(1e-9, high - low));
  const levels = data.map((d) => level(d.value));

  const lowest = data.reduce((best, d, i) => (d.value < data[best].value ? i : best), 0);
  const highest = data.reduce((best, d, i) => (d.value > data[best].value ? i : best), 0);
  const cards: readonly YearLandscapeHighlight[] =
    highlights === "minmax"
      ? count < 2
        ? []
        : [
            { index: lowest, label: "Lowest point" },
            { index: highest, label: "Best month" },
          ]
      : highlights.filter((h) => h.index >= 0 && h.index < count);

  const under = threshold === undefined ? 0 : data.filter((d) => d.value < threshold).length;
  const sentence =
    summary ??
    (count
      ? `Lowest in ${data[lowest].label} at ${format(data[lowest].value)}, highest in ${data[highest].label} at ${format(data[highest].value)}${
          under ? `, ${under} ${under === 1 ? "month" : "months"} below ${format(threshold ?? 0)}` : ""
        }.`
      : "No data.");

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lineRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const cardRefs = useRef(new Map<number, HTMLDivElement>());
  const probeRef = useRef<HTMLDivElement>(null);
  const loopRef = useRef<CanvasLoop | null>(null);
  const pinned = useRef(false);
  /** Set after a React update, so cards are placed again even if the picture hasn't changed. */
  const stale = useRef(false);
  const liveRef = useRef<Live>({ levels, compare: null, threshold: null, tone, active: probed });

  useEffect(() => {
    liveRef.current = {
      levels,
      compare: compare ? compare.map(level) : null,
      threshold: threshold === undefined ? null : level(threshold),
      tone,
      active: probed,
    };
    stale.current = true;
    loopRef.current?.wake();
    // While stopped (reduced motion or offscreen) this paints the change right away.
    loopRef.current?.redraw();
  });

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!stage || !canvas || !ctx) return;

    let scene: LandscapeScene | null = null;
    let image: ImageData | null = null;
    let cell = 4;
    let width = 0;
    let height = 0;
    let age = 0;
    let drawn = "";

    let shown = liveRef.current.levels.slice();
    let from = shown.slice();
    let goal = shown.slice();
    let morph = 1;
    const probe = { x: 0, level: 0, amount: 0, last: -1 };

    const place = (trees: number) => {
      if (!scene) return;
      const state = liveRef.current;
      const columns = monthColumns(shown.length, scene.width);
      const xOf = (i: number) => (columns[i] + 0.5) * cell;
      const yOf = (i: number) => levelRow(shown[i] ?? 0, scene?.height ?? 0) * cell;
      const foot = height - 42;
      lineRefs.current.forEach((node, i) => {
        if (!node || i >= shown.length) return;
        const top = yOf(i);
        node.style.transform = `translate(${Math.round(xOf(i))}px, ${top}px) scaleY(${Math.max(0, foot - top)})`;
        node.style.opacity = trees > 0 ? "1" : "0";
      });
      const placed: { x: number; y: number; w: number; h: number }[] = [];
      for (const [index, node] of cardRefs.current) {
        if (index >= shown.length) continue;
        const card = node.querySelector<HTMLElement>("[data-card]");
        const w = card?.offsetWidth ?? 0;
        const h = card?.offsetHeight ?? 0;
        const x = xOf(index);
        const y = yOf(index);
        const left = Math.round(clamp(x - w / 2, 8, Math.max(8, width - w - 8)));
        // Good months carry their card on the hill, so the trees stay clear.
        let top = Math.round(shown[index] > 0.6 ? Math.min(y + 18, foot - h - 6) : y - h - 24);
        for (const other of placed) {
          if (left < other.x + other.w && left + w > other.x && top < other.y + other.h && top + h > other.y) top = other.y - h - 8;
        }
        placed.push({ x: left, y: top, w, h });
        node.style.opacity = trees >= 1 && state.active === null ? "1" : "0";
        if (card) card.style.transform = `translate(${left}px, ${top}px)`;
        const dot = node.querySelector<HTMLElement>("[data-dot]");
        if (dot) dot.style.transform = `translate(${Math.round(x - 5)}px, ${y - 5}px)`;
      }
      const marker = probeRef.current;
      if (marker) {
        const index = state.active;
        marker.style.opacity = index === null ? "0" : "1";
        if (index !== null && index < shown.length) {
          const x = xOf(index);
          const y = yOf(index);
          const card = marker.querySelector<HTMLElement>("[data-card]");
          const w = card?.offsetWidth ?? 0;
          const h = card?.offsetHeight ?? 0;
          if (card) card.style.transform = `translate(${Math.round(clamp(x - w / 2, 8, Math.max(8, width - w - 8)))}px, ${Math.round(y - h - 40)}px)`;
          const pin = marker.querySelector<HTMLElement>("[data-pin]");
          if (pin) pin.style.transform = `translate(${Math.round(x - 6)}px, ${y - 40}px)`;
        }
      }
    };

    const loop = runCanvasLoop({
      host: stage,
      // The loop only needs a canvas to size; the scene's own canvas stays at dot resolution.
      canvas: document.createElement("canvas"),
      maxDpr: 1,
      rootMargin: "0px",
      resize: (frame) => {
        width = frame.width;
        height = frame.height;
        cell = width < 520 ? 3 : 4;
        const w = Math.ceil(width / cell);
        const h = Math.ceil(height / cell);
        if (scene?.width !== w || scene.height !== h) {
          scene = createLandscapeScene(w, h);
          canvas.width = w;
          canvas.height = h;
          canvas.style.width = `${w * cell}px`;
          canvas.style.height = `${h * cell}px`;
          image = ctx.createImageData(w, h);
          probe.amount = 0;
        }
        drawn = "";
      },
      render: (frame) => {
        if (!scene || !image) return;
        const state = liveRef.current;
        const still = frame.still;
        const dt = frame.dt;
        age = still ? BUILT : age + dt;

        if (state.levels.join() !== goal.join()) {
          from = shown.slice();
          goal = state.levels.slice();
          morph = from.length === goal.length ? 0 : 1;
        }
        morph = still ? 1 : Math.min(1, morph + dt / MORPH);
        const eased = inOut(morph);
        shown = morph >= 1 ? goal.slice() : goal.map((v, i) => from[i] + (v - from[i]) * eased);

        const columns = monthColumns(shown.length, scene.width);
        const index = state.active !== null && state.active < shown.length ? state.active : null;
        if (index !== null) {
          const x = columns[index];
          const value = shown[index];
          const k = still || probe.amount === 0 ? 1 : Math.min(1, dt / duration.quick);
          probe.x += (x - probe.x) * k;
          probe.level += (value - probe.level) * k;
        }
        const target = index === null ? 0 : 1;
        const step = still ? 1 : dt / duration.slow;
        probe.amount = target > probe.amount ? Math.min(target, probe.amount + step) : Math.max(target, probe.amount - step);

        const stage01 = ([start, length]: readonly [number, number]) => clamp((age - start) / length);
        const intro = { sky: stage01(BUILD.sky), rise: stage01(BUILD.rise), color: stage01(BUILD.color), trees: stage01(BUILD.trees) };
        const clock = still ? 23 : Math.floor(frame.time * FPS);
        // Weather keeps a 12 fps clock; building, reshaping and probing move at full rate.
        const key = [clock, Math.min(age, BUILT), eased, probe.x, probe.amount, index, state.tone, state.threshold, state.compare?.join()].join("|");
        if (key === drawn && !stale.current) return;
        stale.current = false;
        drawn = key;
        const pixels = scene.render({
          levels: shown,
          compare: state.compare,
          threshold: state.threshold,
          tone: state.tone,
          probe: probe.amount > 0 ? { x: probe.x, level: probe.level, amount: inOut(probe.amount) } : null,
          step: clock,
          intro,
        });
        new Uint32Array(image.data.buffer).set(pixels);
        ctx.putImageData(image, 0, 0);
        place(intro.trees);
      },
    });
    loopRef.current = loop;
    return () => {
      loop.dispose();
      loopRef.current = null;
    };
  }, []);

  const probeTo = (index: number | null) => {
    if (index === probed) return;
    if (activeIndex === undefined) setOwnActive(index);
    onActiveChange?.(index);
  };

  const indexAt = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return clamp(Math.floor(((e.clientX - box.left) / box.width) * count), 0, count - 1);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!count) return;
    const current = probed ?? -1;
    const moves: Record<string, number> = {
      ArrowLeft: current < 0 ? count - 1 : current - 1,
      ArrowDown: current < 0 ? count - 1 : current - 1,
      ArrowRight: current + 1,
      ArrowUp: current + 1,
      Home: 0,
      End: count - 1,
    };
    if (e.key in moves) {
      e.preventDefault();
      pinned.current = true;
      probeTo(clamp(moves[e.key], 0, count - 1));
    } else if (e.key === "Escape") {
      pinned.current = false;
      probeTo(null);
    }
  };

  const night = tone === "night";
  const card = cn(
    "absolute left-0 top-0 w-max max-w-[11.5rem] rounded-lg px-3 py-2 text-left leading-tight shadow-[0_2px_10px_rgb(10_30_25/0.14)]",
    night ? "bg-[#17203a] text-[#d9dcec]" : "bg-white text-[#4c5b56]",
  );
  const valueColor = (value: number) =>
    level(value) < 0.5 ? (night ? "text-[#f0b978]" : "text-[#8a4e0c]") : night ? "text-[#86dbaa]" : "text-[#1c6b3b]";
  const point = probed === null ? null : data[probed];
  const pointLabel = probed === null ? undefined : cards.find((c) => c.index === probed)?.label;

  return (
    <div className={cn("relative w-full", className)} {...props}>
      <div ref={stageRef} className="relative isolate aspect-[4/5] w-full overflow-hidden sm:aspect-[16/10]" style={{ background: SKY_TOP[tone] }}>
        <canvas ref={canvasRef} role="img" aria-label={sentence} className="pointer-events-none absolute left-0 top-0 max-w-none [image-rendering:pixelated]" />

        <div
          role="slider"
          tabIndex={0}
          aria-label="Month"
          aria-valuemin={1}
          aria-valuemax={Math.max(1, count)}
          aria-valuenow={(probed ?? 0) + 1}
          aria-valuetext={point ? `${point.label}, ${format(point.value)}` : "No month probed"}
          className="absolute inset-0 touch-pan-y select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-800"
          onKeyDown={onKeyDown}
          onPointerDown={(e) => {
            if (!count) return;
            pinned.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            probeTo(indexAt(e));
          }}
          onPointerMove={(e) => {
            if (!count) return;
            if (e.pointerType === "mouse" || e.currentTarget.hasPointerCapture(e.pointerId)) probeTo(indexAt(e));
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse" && !pinned.current) probeTo(null);
          }}
        />

        {title ? (
          <div
            className={cn(
              "pointer-events-none absolute inset-x-0 top-0 px-5 pt-7 text-center sm:pt-10",
              night ? "text-[#f3f0e2]" : "text-[#12302a]",
            )}
          >
            {title}
          </div>
        ) : null}

        {data.map((d, i) => (
          <span
            key={`${d.label}-${i}`}
            ref={(node) => {
              lineRefs.current[i] = node;
            }}
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-0 h-px w-px origin-top bg-white/40 opacity-0"
          />
        ))}

        {cards.map((c) => (
          <div
            key={`${c.index}-${c.label}`}
            ref={(node) => {
              if (!node) return;
              const map = cardRefs.current;
              map.set(c.index, node);
              return () => void map.delete(c.index);
            }}
            className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300"
          >
            <span data-dot className={cn("absolute left-0 top-0 size-2.5 rounded-full border-2 border-white", level(data[c.index].value) < 0.5 ? "bg-[#a4600f]" : "bg-[#1c6b3b]")} />
            <div data-card className={card}>
              <p className="text-[11px] sm:text-xs">
                {c.label}
                {data[c.index].date ? `, ${data[c.index].date}` : ""}
              </p>
              <p className={cn("text-base font-semibold tabular-nums sm:text-lg", valueColor(data[c.index].value))}>{format(data[c.index].value)}</p>
            </div>
          </div>
        ))}

        <div ref={probeRef} aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200">
          {point ? (
            <>
              <span data-pin className="absolute left-0 top-0 h-10 w-3">
                <span className={cn("absolute left-[5px] top-0 h-full w-0.5", night ? "bg-[#f3f0e2]" : "bg-[#12302a]")} />
                <span className={cn("absolute -bottom-1.5 left-0 size-3 rounded-full border-2", night ? "border-[#f3f0e2] bg-[#17203a]" : "border-[#12302a] bg-white")} />
              </span>
              <div data-card className={card}>
                <p className="text-[11px] sm:text-xs">
                  {pointLabel ?? point.label}
                  {point.date ? `, ${point.date}` : ""}
                </p>
                <p className={cn("text-base font-semibold tabular-nums sm:text-lg", valueColor(point.value))}>{format(point.value)}</p>
                {point.note ? <p className="text-[11px]">{point.note}</p> : null}
              </div>
            </>
          ) : null}
        </div>

        <div className="absolute inset-x-0 bottom-0 grid" style={{ gridTemplateColumns: `repeat(${Math.max(1, count)}, minmax(0, 1fr))` }}>
          {data.map((d, i) => (
            <button
              key={`${d.label}-${i}`}
              type="button"
              aria-pressed={probed === i}
              aria-label={`${d.label}, ${format(d.value)}`}
              className="group flex h-11 min-w-0 items-center justify-center focus-visible:outline-none"
              onClick={() => {
                const off = probed === i && pinned.current;
                pinned.current = !off;
                probeTo(off ? null : i);
              }}
            >
              <span
                className={cn(
                  "rounded-full px-1.5 py-1 text-[11px] font-medium leading-none whitespace-nowrap group-focus-visible:ring-2 group-focus-visible:ring-white sm:px-2.5 sm:text-xs",
                  probed === i ? "bg-white text-[#12302a]" : "bg-[#0f2b24] text-white",
                  // Narrow screens name every second month and leave a dot for the rest.
                  i % 2 === 1 && "max-sm:size-2 max-sm:overflow-hidden max-sm:p-0 max-sm:text-transparent",
                )}
              >
                {d.label}
              </span>
            </button>
          ))}
        </div>

        {data === SAMPLE ? (
          <span className={cn("pointer-events-none absolute left-3 top-2 text-[11px]", night ? "text-[#c9cce0]" : "text-[#33514a]")}>Sample data</span>
        ) : null}
      </div>

      <div className="mt-2 flex justify-end">
        <button
          type="button"
          aria-expanded={table}
          aria-controls={tableId}
          className="h-11 rounded-md px-3 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onClick={() => setTable((open) => !open)}
        >
          {table ? "Hide table" : "Show table"}
        </button>
      </div>
      <div id={tableId} hidden={!table} className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{sentence}</caption>
          <thead>
            <tr className="border-b border-border text-muted-foreground">
              <th scope="col" className="py-2 pr-3 font-medium">
                Month
              </th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">
                Value
              </th>
              {compare ? (
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  Last year
                </th>
              ) : null}
              <th scope="col" className="py-2 font-medium">
                Note
              </th>
            </tr>
          </thead>
          <tbody>
            {data.map((d, i) => (
              <tr key={`${d.label}-${i}`} className="border-b border-border">
                <th scope="row" className="py-2 pr-3 font-normal">
                  {d.date ?? d.label}
                </th>
                <td className="py-2 pr-3 text-right tabular-nums">{format(d.value)}</td>
                {compare ? <td className="py-2 pr-3 text-right tabular-nums">{compare[i] === undefined ? "" : format(compare[i])}</td> : null}
                <td className="py-2 text-muted-foreground">
                  {[d.note, threshold !== undefined && d.value < threshold ? `Below ${format(threshold)}` : ""].filter(Boolean).join(". ")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
