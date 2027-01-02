"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { observeTheme } from "@/lib/color";
import { runCanvasLoop, type CanvasLoop } from "@/lib/glyph/canvas-loop";
import { resolveCanvasColors } from "@/lib/glyph/glyph-atlas";
import { formatScore, prepareStrands, scoreAt, trendOf, type StrandData, type StrandSeries } from "@/lib/outlier-strands/data";
import { drawStrands } from "@/lib/outlier-strands/draw";
import { fanLayout, nearestStrand, overlaps, rowsLayout, timeAt, type StrandLayout } from "@/lib/outlier-strands/geometry";
import { alertCardHeight, arrangeLabels } from "@/lib/outlier-strands/labels";
import { createRandom } from "@/lib/random";
import { cn } from "@/lib/utils";

export type { StrandSeries } from "@/lib/outlier-strands/data";

/** The flat colors of the chart. Any CSS color works, theme variables too. */
export interface OutlierStrandColors {
  /** Behind everything. */
  ground: string;
  /** Names, time labels and the focus ring. */
  ink: string;
  /** Calm strands. */
  strand: string;
  /** The drifting strand and the head of its card. */
  alert: string;
  /** Text on the alert color. */
  alertInk: string;
  /** Score tags. */
  tag: string;
  /** Text on the score tags. */
  tagInk: string;
  /** Body of the cards. */
  panel: string;
  /** Text on the cards. */
  panelInk: string;
}

export interface OutlierStrandChartProps {
  /** One strand each: `{ id, name, values, score, note? }`. At most 60 are drawn. */
  series?: StrandSeries[];
  /** The drifting strand. Without it, the one that fell furthest from its first value to its last. */
  outlierId?: string;
  /** "fan" grows strands from one root, "rows" lays them flat. Below 640 px the chart is always rows. @default "fan" */
  layout?: "fan" | "rows";
  /** Labels of the time scale, oldest first. */
  periods?: string[];
  /** Turns the drifting strand back to the calm color from the time marker on. @default false */
  recovered?: boolean;
  /** The picked strand, controlled. */
  activeId?: string | null;
  /** The strand picked at first, uncontrolled. @default null */
  defaultActiveId?: string | null;
  /** Called when hover, touch or the keyboard picks another strand. */
  onActiveChange?: (id: string | null) => void;
  /** Colors to change; the rest keep their defaults. */
  colors?: Partial<OutlierStrandColors>;
  /** What screen readers hear about the chart. Written from the data without it. */
  summary?: string;
  /** Additional classes for the outer box. */
  className?: string;
}

const COLORS: OutlierStrandColors = {
  ground: "#e4e3fa",
  ink: "#241f57",
  strand: "#342d7a",
  alert: "#c9361b",
  alertInk: "#ffffff",
  tag: "#ffd166",
  tagInk: "#241f57",
  panel: "#1d1943",
  panelInk: "#f2f0ff",
};

const PERIODS = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const NAMES = [
  "Ada Kerr", "Bo Lindqvist", "Cass Oyelaran", "Dev Maran", "Eli Soto", "Fen Adler", "Gus Taavi", "Hana Brisk",
  "Ines Varga", "Jory Pell", "Kit Amadi", "Lio Brandt", "Mara Quill", "Nils Okafor", "Oona Reyes", "Pim Sato",
  "Quin Abara", "Rae Dunmore", "Sol Ferrand", "Tove Marsh", "Uma Petrak", "Vic Hollis", "Wren Ito", "Xan Moreau",
  "Yael Brook", "Zed Carrow", "Arlo Fintan", "Bea Nwosu", "Cleo Varnham", "Dara Yusef", "Emil Stroud",
];

/** Thirty-one steady members and one whose visits have been falling since September. */
const SERIES: StrandSeries[] = (() => {
  const random = createRandom("outlier-strand-sample");
  const round = (v: number) => Math.round(Math.min(0.99, Math.max(0.05, v)) * 100) / 100;
  const steady: StrandSeries[] = NAMES.map((name) => {
    let v = random.range(0.66, 0.95);
    const values = PERIODS.map(() => round((v += random.range(-0.035, 0.04))));
    return { id: name.toLowerCase().replace(" ", "-"), name, values, score: values[values.length - 1] };
  });
  steady.splice(12, 0, {
    id: "marlo-quint",
    name: "Marlo Quint",
    values: [0.9, 0.91, 0.84, 0.61, 0.37, 0.21],
    score: 0.21,
    note: "Still on the full plan\nNo class in 26 days",
  });
  return steady;
})();

const clamp = (v: number, low: number, high: number) => Math.min(Math.max(v, low), Math.max(low, high));
const f = (v: number) => Math.round(v * 100) / 100;

interface Scene {
  layout: StrandLayout | null;
  data: StrandData;
  /** Id of each strand of the layout. */
  ids: string[];
  active: string | null;
  marker: number;
  showMarker: boolean;
  recoverFrom: number | undefined;
  colors: OutlierStrandColors;
}

export function OutlierStrandChart({
  series = SERIES,
  outlierId,
  layout = "fan",
  periods = PERIODS,
  recovered = false,
  activeId,
  defaultActiveId = null,
  onActiveChange,
  colors,
  summary,
  className,
}: OutlierStrandChartProps) {
  const tones = { ...COLORS, ...colors };
  const data = prepareStrands(series, periods, outlierId);
  const steps = data.steps;
  const label = (i: number) => periods[i] ?? `Period ${i + 1}`;

  const [size, setSize] = useState({ width: 0, height: 0 });
  const [own, setOwn] = useState<string | null>(defaultActiveId);
  const [picked, setPicked] = useState<number | null>(null);
  const wanted = activeId !== undefined ? activeId : own;
  const activeItem = data.items.find((item) => item.id === wanted);
  const active = activeItem ? activeItem.id : null;
  const drifting = data.items[data.outlier];

  const setActive = (id: string | null) => {
    if (id === active) return;
    setOwn(id);
    onActiveChange?.(id);
  };

  // A recovery needs a moment to start from: where the fall was deepest, but not the very end.
  const deepest = drifting ? drifting.values.indexOf(Math.min(...drifting.values)) : -1;
  const resting = recovered && drifting ? clamp(deepest, 0, steps - 2) : steps - 1;
  const marker = clamp(picked ?? resting, 0, steps - 1);
  const recoverFrom = recovered && drifting ? marker / Math.max(1, steps - 1) : undefined;

  const { width, height } = size;
  const mode = layout === "rows" || width < 640 ? "rows" : "fan";
  const named = mode === "rows" && width >= 560;
  const rows = width >= 640 ? 40 : 12;
  // Under flat rows: the time labels, and below them the drifting strand's card.
  const cardRoom = drifting ? alertCardHeight(drifting.note, recovered, 1) + 8 : 0;
  const options = {
    width,
    height,
    left: mode === "fan" ? 84 : named ? 116 : 10,
    right: mode === "fan" ? 0 : 52,
    bottom: mode === "fan" ? 46 : 40 + cardRoom,
    rows,
    recoverFrom,
  };
  const plan = width > 0 && data.items.length ? (mode === "fan" ? fanLayout(data, options) : rowsLayout(data, options)) : null;

  const scoreText = (i: number) => formatScore(scoreAt(data.items[i], marker), data.decimals);
  const { tags, pills, alert, card, activeStrand } = arrangeLabels(plan, data, { marker, recovered, active });

  const words =
    summary ??
    (data.items.length
      ? `${data.items.length} strands from ${label(0)} to ${label(steps - 1)}.${
          drifting
            ? recovered
              ? ` ${drifting.name} had drifted and is back with the others.`
              : ` ${drifting.name} is drifting: ${formatScore(drifting.score, data.decimals)}, ${trendOf(drifting, steps - 1, data.decimals)}.`
            : " None is drifting."
        }`
      : "Nothing to chart yet.");

  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLParagraphElement>(null);
  const sceneRef = useRef<Scene | null>(null);
  const loopRef = useRef<CanvasLoop | null>(null);
  const spokenRef = useRef<string | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const hintId = useId();

  // Declared before the canvas effect, so that the first frame has something to draw.
  useEffect(() => {
    sceneRef.current = {
      layout: plan,
      data,
      ids: plan ? plan.strands.map((s) => data.items[s.item].id) : [],
      active,
      marker: steps > 1 ? marker / (steps - 1) : 1,
      showMarker: marker < steps - 1 || picked !== null,
      recoverFrom,
      colors: tones,
    };
    loopRef.current?.redraw();
  });

  const chosen = activeItem ? `${activeItem.name}: ${formatScore(scoreAt(activeItem, marker), data.decimals)} in ${label(marker)}, ${trendOf(activeItem, marker, data.decimals)}.` : "";
  const moment = picked === null ? "" : `Showing ${label(marker)}.`;
  useEffect(() => {
    const next = chosen || moment;
    // Say nothing on arrival.
    if (spokenRef.current !== null && liveRef.current) liveRef.current.textContent = next;
    spokenRef.current = next;
  }, [chosen, moment]);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!host || !canvas || !ctx) return;

    let time = 0;
    let key = "";
    let paint = { strand: "", alert: "" };
    const eased = new Map<string, { fade: number; weight: number }>();

    const loop = runCanvasLoop({
      host,
      canvas,
      rootMargin: "0px",
      render: ({ dt, still, dpr }) => {
        time += dt;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        const scene = sceneRef.current;
        if (!scene?.layout) return;
        const { layout: drawn, ids, active: on, colors: c } = scene;
        const wantedKey = `${c.strand}|${c.alert}`;
        if (wantedKey !== key) {
          key = wantedKey;
          const [strand, hot] = resolveCanvasColors([c.strand, c.alert], host);
          paint = { strand, alert: hot };
        }
        const blend = still || dt === 0 ? 1 : 1 - Math.exp(-14 * dt);
        const grown: number[] = [];
        const fade: number[] = [];
        const weight: number[] = [];
        let done = true;
        drawn.strands.forEach((strand, s) => {
          // Neighbors start 12 ms apart; the drifting one comes last and slower.
          const delay = strand.rank * 0.012 + (strand.alert ? 0.3 : 0);
          const p = still ? 1 : Math.min(1, Math.max(0, (time - delay) / (strand.alert ? 1.8 : 1.2)));
          grown.push(1 - (1 - p) ** 3);
          if (p < 1) done = false;
          const id = ids[s];
          // Rows rest a little faded, so the drifting one stands out.
          const rest = drawn.mode === "rows" && !strand.alert ? 0.55 : 1;
          const toFade = on ? (id === on ? 1 : 0.3) : rest;
          const toWeight = id === on ? 1.45 : 1;
          const now = eased.get(id) ?? { fade: toFade, weight: toWeight };
          // A redraw without a clock only snaps when no loop is going to ease it.
          now.fade += (toFade - now.fade) * blend;
          now.weight += (toWeight - now.weight) * blend;
          eased.set(id, now);
          fade.push(now.fade);
          weight.push(now.weight);
        });
        drawStrands(
          ctx,
          drawn,
          {
            time: still ? 10 : time,
            travel: !still,
            steps: scene.data.steps,
            grown,
            fade,
            weight,
            marker: scene.marker,
            showMarker: scene.showMarker,
            recoverFrom: scene.recoverFrom,
            front: on ? ids.indexOf(on) : -1,
          },
          paint,
        );
        if (done) host.dataset.grown = "true";
      },
    });
    loopRef.current = loop;

    const observer = new ResizeObserver(() => setSize({ width: host.clientWidth, height: host.clientHeight }));
    observer.observe(host);
    const stopTheme = observeTheme(() => {
      key = "";
      loop.redraw();
    });

    return () => {
      loopRef.current = null;
      observer.disconnect();
      stopTheme();
      loop.dispose();
    };
  }, []);

  /** The pointer in layout px, also when an ancestor scales the chart. */
  const local = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: ((event.clientX - box.left) * width) / (box.width || 1), y: ((event.clientY - box.top) * height) / (box.height || 1) };
  };

  const hit = (event: PointerEvent<HTMLDivElement>) => {
    if (!plan) return null;
    const { x, y } = local(event);
    const s = nearestStrand(plan, x, y, event.pointerType === "mouse" ? 14 : 22);
    return s < 0 ? null : data.items[plan.strands[s].item].id;
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if ((event.target as Element).closest("button") || event.button !== 0) return;
    const id = hit(event);
    setActive(id);
    if (id === null) return;
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const held = drag.current;
    if (held && held.id === event.pointerId) {
      if (!held.moved && Math.hypot(event.clientX - held.x, event.clientY - held.y) < 5) return;
      held.moved = true;
      if (!plan) return;
      const { x, y } = local(event);
      setPicked(Math.round(timeAt(plan, x, y) * (steps - 1)));
    } else if (event.pointerType === "mouse" && !(event.target as Element).closest("button")) {
      setActive(hit(event));
    }
  };

  const release = () => {
    drag.current = null;
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!plan || event.altKey || event.ctrlKey || event.metaKey) return;
    // The fan picks strands sideways and moves time up and out; the rows are the other way round.
    const strandKeys = plan.mode === "fan" ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];
    const timeKeys = plan.mode === "fan" ? ["ArrowDown", "ArrowUp"] : ["ArrowLeft", "ArrowRight"];
    const count = plan.strands.length;
    const pick = (s: number) => setActive(data.items[plan.strands[(s + count) % count].item].id);
    const move = strandKeys.indexOf(event.key);
    const shift = timeKeys.indexOf(event.key);
    if (move >= 0) {
      if (activeStrand < 0) pick(Math.max(0, plan.strands.findIndex((s) => s.alert)));
      else pick(activeStrand + (move ? 1 : -1));
    } else if (shift >= 0) setPicked(clamp(marker + (shift ? 1 : -1), 0, steps - 1));
    else if (event.key === "Home") pick(0);
    else if (event.key === "End") pick(count - 1);
    else if (event.key === "Escape" && (active !== null || picked !== null)) {
      setActive(null);
      setPicked(null);
    } else return;
    event.preventDefault();
  };

  const vars = {
    "--os-ground": tones.ground,
    "--os-ink": tones.ink,
    "--os-alert": tones.alert,
    "--os-alert-ink": tones.alertInk,
    "--os-tag": tones.tag,
    "--os-tag-ink": tones.tagInk,
    "--os-panel": tones.panel,
    "--os-panel-ink": tones.panelInk,
    "--os-h": layout === "fan" ? "32rem" : `${Math.max(6, Math.min(12, data.items.length)) * 27 + 54 + cardRoom}px`,
    "--os-hw": layout === "fan" ? "36rem" : `${Math.max(8, Math.min(40, data.items.length)) * 20 + 54 + cardRoom}px`,
  } as CSSProperties;

  const shownOnceGrown = "opacity-0 transition-opacity duration-300 group-data-[grown=true]:opacity-100 motion-reduce:opacity-100 motion-reduce:transition-none";

  return (
    <figure className={cn("w-full overflow-hidden rounded-xl bg-(--os-ground) text-(--os-ink) [container-type:inline-size]", className)} style={vars}>
      <div
        ref={hostRef}
        role="group"
        aria-roledescription="chart"
        aria-label="Strand chart"
        aria-describedby={hintId}
        tabIndex={0}
        className="group relative h-(--os-h) touch-pan-y font-mono select-none focus-visible:ring-2 focus-visible:ring-(--os-ink) focus-visible:ring-inset @[640px]:h-(--os-hw)"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse" && !drag.current) setActive(null);
        }}
        onKeyDown={onKeyDown}
      >
        <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 size-full" />

        {!data.items.length && <p className="absolute inset-0 grid place-items-center px-4 text-center text-sm">Nothing to chart yet.</p>}

        {plan && named && (
          <div aria-hidden className="pointer-events-none">
            {plan.strands.map((strand) => (
              <span
                key={strand.item}
                className={cn("absolute left-3 w-24 truncate text-[0.6875rem] leading-4", (strand.alert || data.items[strand.item].id === active) && "font-semibold", strand.alert && !recovered && "text-(--os-alert)")}
                style={{ top: f(strand.ys[0] - 8) }}
              >
                {data.items[strand.item].name}
              </span>
            ))}
          </div>
        )}

        {plan && (
          <div aria-hidden className={cn("pointer-events-none", shownOnceGrown)}>
            {tags.map((tag) => {
              const item = plan.strands[tag.strand].item;
              const covered = card !== null && overlaps(card, tag, 2);
              const faded = active !== null && data.items[item].id !== active;
              return (
                <span
                  key={tag.strand}
                  className={cn("absolute grid place-items-center rounded-[3px] bg-(--os-tag) text-[0.6875rem] leading-none font-medium text-(--os-tag-ink) tabular-nums transition-opacity duration-200", covered ? "opacity-0" : faded && "opacity-35")}
                  style={{ left: f(tag.x), top: f(tag.y), width: f(tag.w), height: tag.h }}
                >
                  {scoreText(item)}
                </span>
              );
            })}
          </div>
        )}

        {plan && alert && drifting && (
          <div
            aria-hidden
            className={cn("pointer-events-none absolute overflow-hidden rounded-md text-[0.6875rem] leading-4 shadow-lg", shownOnceGrown, active === drifting.id && "ring-2 ring-(--os-ink) ring-offset-1 ring-offset-(--os-ground)")}
            style={{ left: f(alert.x), top: f(alert.y), width: alert.w }}
          >
            <div className={cn("flex h-7 items-center justify-between gap-2 px-2.5 font-semibold", recovered ? "bg-(--os-ink) text-(--os-ground)" : "bg-(--os-alert) text-(--os-alert-ink)")}>
              <span className="truncate">{drifting.name}</span>
              <span className="tabular-nums">{scoreText(data.outlier)}</span>
            </div>
            {(alert.lines.length > 0 || active === drifting.id) && (
              <div className="bg-(--os-panel) px-2.5 py-1.5 text-(--os-panel-ink)">
                {alert.lines.map((line) => (
                  <p key={line} className="break-words">
                    {line}
                  </p>
                ))}
                {active === drifting.id && <p className="opacity-80">{trendOf(drifting, marker, data.decimals)} since {label(0)}</p>}
              </div>
            )}
          </div>
        )}

        {plan && card && activeItem && (
          <div aria-hidden className="pointer-events-none absolute rounded-md bg-(--os-panel) px-2.5 py-1.5 text-[0.6875rem] leading-[1.125rem] text-(--os-panel-ink) shadow-lg" style={{ left: f(card.x), top: f(card.y), width: f(card.w) }}>
            <p className="truncate text-xs font-semibold">{activeItem.name}</p>
            <p className="tabular-nums">
              {formatScore(scoreAt(activeItem, marker), data.decimals)} <span className="opacity-75">{trendOf(activeItem, marker, data.decimals)}</span>
            </p>
          </div>
        )}

        {plan?.mode === "fan" && (
          // The ruler the time labels hang on.
          <span aria-hidden className="pointer-events-none absolute left-[1.875rem] w-px bg-(--os-ink)/25" style={{ top: 12, bottom: 20 }} />
        )}

        {pills.map((pill) => (
          <button
            key={pill.index}
            type="button"
            aria-pressed={pill.index === marker}
            aria-label={`Show scores for ${label(pill.index)}`}
            onClick={() => setPicked(pill.index)}
            className={cn(
              "absolute h-7 min-w-11 -translate-y-1/2 cursor-pointer touch-manipulation rounded-full border px-2.5 text-[0.6875rem] whitespace-nowrap after:absolute after:-inset-y-2 after:inset-x-0 focus-visible:ring-2 focus-visible:ring-(--os-ink) focus-visible:ring-offset-2 focus-visible:ring-offset-(--os-ground)",
              pill.index === marker ? "border-(--os-ink) bg-(--os-ink) text-(--os-ground)" : "border-(--os-ink)/40 bg-(--os-ground)",
            )}
            style={{ left: f(pill.x), top: f(pill.y) }}
          >
            {label(pill.index)}
          </button>
        ))}
      </div>

      <p ref={liveRef} role="status" className="sr-only" />
      <figcaption className="sr-only">
        <p>{words}</p>
        <p id={hintId}>Arrow keys pick a strand and move through time. Escape clears the choice.</p>
        <ul>
          {data.items.map((item, i) => (
            <li key={item.id}>
              {item.name}: {formatScore(item.score, data.decimals)}, {trendOf(item, steps - 1, data.decimals)}.{i === data.outlier && !recovered ? " Drifting." : ""}
              {item.note ? ` ${item.note.replace(/\n/g, ". ")}.` : ""}
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}
