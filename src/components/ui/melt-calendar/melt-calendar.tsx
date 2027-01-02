"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent as ReactPointerEvent, type RefCallback } from "react";
import { AnimatePresence, motion, useIsPresent, useReducedMotion, type Variants } from "motion/react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { RollingDigits } from "@/components/ui/rolling-digits/rolling-digits";
import { createMeltSpring, meltGrid, type MeltBlob, type MeltRect, type MeltSpring } from "@/lib/melt";
import { duration, ease } from "@/lib/motion";
import { cn } from "@/lib/utils";

export interface MeltCalendarProps {
  /** Controlled chosen days. In range mode it holds every day from first to last, or one day while the end is still open. */
  value?: Date[];
  /** Chosen days at first when uncontrolled. */
  defaultValue?: Date[];
  /** Called with the chosen days, oldest first, at local midnight. Also called for each day while dragging. */
  onValueChange?: (value: Date[]) => void;
  /** "multiple" picks any days; "range" picks one unbroken stretch from a first to a last day. @default "multiple" */
  mode?: "multiple" | "range";
  /** Controlled month on screen; any day in it. */
  month?: Date;
  /** Month shown first when uncontrolled. Defaults to the month of the first chosen or marked day, then of `min`, then March 2027, so the server never reads today. */
  defaultMonth?: Date;
  /** Called with the first day of the month the user moved to. */
  onMonthChange?: (month: Date) => void;
  /** Earliest day that can be picked. */
  min?: Date;
  /** Latest day that can be picked. */
  max?: Date;
  /** Return true for days that cannot be picked. The shape dents toward them and springs back. */
  isDateDisabled?: (date: Date) => boolean;
  /** Days with a small dot, such as holidays. */
  marked?: Date[];
  /** First day of the week: 0 is Sunday, 1 is Monday. @default 1 */
  weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  /** Locale of every label. Set by you, never read from the browser, so server and client match. @default "en-US" */
  locale?: string;
  /** The text next to Clear, from the number of chosen days. The first number in it rolls. @default (count) => `${count} days selected` */
  summary?: (count: number) => string;
  /** Show the Clear button. @default true */
  clearable?: boolean;
  /** Corner radius of the melting shape in px. @default 15 */
  radius?: number;
  /** Additional classes for the card. */
  className?: string;
}

/* -------------------------------------------------------------------------- dates */

const FALLBACK_MONTH = new Date(2027, 2, 1);
const pad = (n: number) => String(n).padStart(2, "0");
const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromKey = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const firstOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
const daysIn = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
/** The same day `n` months on, held to the length of that month. */
const addMonths = (d: Date, n: number) => {
  const first = new Date(d.getFullYear(), d.getMonth() + n, 1);
  return new Date(first.getFullYear(), first.getMonth(), Math.min(d.getDate(), daysIn(first.getFullYear(), first.getMonth())));
};
const monthKeyOf = (d: Date) => keyOf(d).slice(0, 7);
const isDay = (d: Date | undefined): d is Date => d !== undefined && !Number.isNaN(d.getTime());

/** Every day from `from` to `to`, walking in that direction and stopping before the first day that `blocked` refuses. */
function between(from: string, to: string, blocked: (d: Date) => boolean = () => false): string[] {
  const step = to >= from ? 1 : -1;
  const keys: string[] = [];
  let day = fromKey(from);
  for (let i = 0; i < 3700; i++) {
    const key = keyOf(day);
    if (blocked(day) && i > 0) break;
    keys.push(key);
    if (key === to) break;
    day = addDays(day, step);
  }
  return keys;
}

interface DayCell {
  key: string;
  date: Date;
  inMonth: boolean;
  col: number;
  row: number;
}

/** The weeks of a month, at least five, padded with the neighboring days. */
function weeksOf(month: Date, weekStartsOn: number): DayCell[][] {
  const first = firstOfMonth(month);
  const lead = (first.getDay() - weekStartsOn + 7) % 7;
  const count = Math.max(5, Math.ceil((lead + daysIn(first.getFullYear(), first.getMonth())) / 7));
  const start = addDays(first, -lead);
  return Array.from({ length: count }, (_, row) =>
    Array.from({ length: 7 }, (_, col) => {
      const date = addDays(start, row * 7 + col);
      return { key: keyOf(date), date, inMonth: date.getMonth() === first.getMonth(), col, row };
    }),
  );
}

/* -------------------------------------------------------------------------- the ink (no React) */

/** Space between two shapes that are not joined, in px. */
const GAP = 3;

interface InkDay {
  key: string;
  col: number;
  row: number;
}

type Side = "top" | "right" | "bottom" | "left";

/** A clockwise path around boxes that share one corner radius: the body of a stretched drop. */
function around(boxes: readonly MeltRect[], r: number): string {
  // The hull of all corner circle centers, pushed out by the radius.
  const points = boxes
    .flatMap(({ x, y, width, height }) => [
      [x + r, y + r],
      [x + width - r, y + r],
      [x + width - r, y + height - r],
      [x + r, y + height - r],
    ])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const chain = (list: number[][]) => {
    const out: number[][] = [];
    for (const p of list) {
      while (out.length > 1) {
        const [a, b] = [out[out.length - 2], out[out.length - 1]];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0.01) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  const ring = [...chain(points), ...chain([...points].reverse())];
  if (ring.length < 3) return "";
  /** Corner `i` moved out along the side that leaves corner `side`. */
  const out = (i: number, side: number) => {
    const from = ring[(side + ring.length) % ring.length];
    const to = ring[(side + ring.length + 1) % ring.length];
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const p = ring[i % ring.length];
    return `${(p[0] + ((to[1] - from[1]) / length) * r).toFixed(2)} ${(p[1] - ((to[0] - from[0]) / length) * r).toFixed(2)}`;
  };
  const sides = ring.map((_, i) => `A${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${out(i, i)}L${out(i + 1, i)}`);
  return `M${out(0, -1)}${sides.join("")}Z`;
}

/**
 * Springs for every chosen day of the month on screen, the pale drop under the pointer and the dents
 * toward days that refuse. One animation frame loop, running only while something moves.
 */
function createInk(panel: () => HTMLElement | null) {
  const cells = new Map<string, { col: number; row: number; spring: MeltSpring }>();
  const dents: { col: number; row: number; side: Side; spring: MeltSpring }[] = [];
  // The drop follows on two springs, a quick and a slow one, and spans both: it stretches as it moves.
  const spring = (settle: number) => createMeltSpring(0, { overshoot: 0.25, settle, rest: 0.1 });
  const drop = { fastX: spring(0.22), slowX: spring(0.4), fastY: spring(0.22), slowY: spring(0.4), size: createMeltSpring(0, { overshoot: 0.4, settle: 0.34 }) };
  /** Month and week start the springs belong to, matched against the panel's `data-month`. */
  let month = "";
  let radius = 15;
  let pitch = { x: 0, y: 0 };
  let frame = 0;
  let last = 0;
  let observed: HTMLElement | null = null;
  let parts: { ink: Element; pale: Element; light: HTMLElement } | null = null;

  const observer = new ResizeObserver(() => {
    measure();
    draw();
  });

  function measure() {
    const node = panel();
    if (!node) return;
    if (node !== observed) {
      observer.disconnect();
      observer.observe(node);
      observed = node;
      const ink = node.querySelector('[data-melt="ink"]');
      const pale = node.querySelector('[data-melt="pale"]');
      const light = node.querySelector<HTMLElement>('[data-melt="light"]');
      parts = ink && pale && light ? { ink, pale, light } : null;
    }
    pitch = { x: node.offsetWidth / 7, y: node.offsetHeight / Number(node.dataset.rows || 5) };
  }

  function draw() {
    if (!parts || observed?.dataset.month !== month || !(pitch.x > GAP && pitch.y > GAP)) return;
    const size = { width: pitch.x - GAP, height: pitch.y - GAP };
    const r = Math.max(0, Math.min(radius, size.width / 2, size.height / 2));
    const options = { size, gap: GAP, radius: r, x: GAP / 2, y: GAP / 2 };
    const list = Array.from(cells.values(), (cell) => ({ col: cell.col, row: cell.row, scale: cell.spring.value }));

    const bumps: MeltBlob[] = [];
    for (const dent of dents) {
      const out = dent.spring.value;
      if (out < 0.3) continue;
      const left = dent.col * pitch.x + GAP / 2;
      const top = dent.row * pitch.y + GAP / 2;
      const flat = dent.side === "top" || dent.side === "bottom";
      // A rounded hill, most of the side wide, so it swells rather than knuckles.
      const across = (flat ? size.width : size.height) * 0.72;
      const deep = r + out;
      bumps.push({
        x: flat ? left + (size.width - across) / 2 : dent.side === "left" ? left - out : left + size.width - r,
        y: flat ? (dent.side === "top" ? top - out : top + size.height - r) : top + (size.height - across) / 2,
        width: flat ? across : deep,
        height: flat ? deep : across,
        radius: across / 2,
      });
    }

    const d = meltGrid(list, { ...options, extra: bumps });
    parts.ink.setAttribute("d", d);
    parts.light.style.clipPath = d ? `path("${d}")` : "inset(50%)";

    const presence = Math.max(0, drop.size.value);
    let pale = "";
    if (presence > 0.05) {
      const box = (x: number, y: number, share: number) => {
        const width = size.width * presence * share;
        const height = size.height * presence * share;
        return { x: x - width / 2, y: y - height / 2, width, height };
      };
      const x = drop.fastX.value;
      const y = drop.fastY.value;
      // The tail trails the head by less than a cell.
      const trail = (from: number, to: number, most: number) => Math.max(-most, Math.min(most, to - from));
      const dx = trail(x, drop.slowX.value, pitch.x * 0.85);
      const dy = trail(y, drop.slowY.value, pitch.y * 0.85);
      const head = box(x, y, 1);
      pale = meltGrid(list, { ...options, extra: [{ ...head, link: Math.min(1, presence * presence) }] });
      // While it moves, a tapered body runs back to the tail. Same winding as the shape, so they fill as one.
      if (Math.hypot(dx, dy) > 0.5) {
        const tail = box(x + dx, y + dy, 0.76);
        pale += around([head, tail], Math.min(r * presence, tail.width / 2, tail.height / 2));
      }
    }
    parts.pale.setAttribute("d", pale);
  }

  function tick(now: number) {
    const dt = last ? Math.min(0.064, (now - last) / 1000) : 1 / 60;
    last = now;
    let moving = false;
    for (const [key, cell] of cells) {
      if (cell.spring.step(dt)) moving = true;
      else if (cell.spring.target === 0) cells.delete(key);
    }
    for (let i = dents.length - 1; i >= 0; i--) {
      if (dents[i].spring.step(dt)) moving = true;
      else dents.splice(i, 1);
    }
    for (const value of Object.values(drop)) if (value.step(dt)) moving = true;
    draw();
    frame = moving ? requestAnimationFrame(tick) : 0;
  }

  function start() {
    if (frame) return;
    last = 0;
    frame = requestAnimationFrame(tick);
  }

  return {
    /** Measure and draw again, after a new panel appears. */
    redraw() {
      measure();
      draw();
    },
    /** Move the shape to these days. Same month: days grow and shrink. Another month: it is simply there. */
    sync(nextMonth: string, days: readonly InkDay[], nextRadius: number, still: boolean) {
      radius = nextRadius;
      measure();
      const fresh = nextMonth !== month;
      if (fresh) {
        month = nextMonth;
        cells.clear();
        dents.length = 0;
        drop.size.jump(0);
      }
      const wanted = new Map(days.map((day) => [day.key, day]));
      const changed: { col: number; row: number }[] = [];
      let added = 0;
      for (const day of wanted.values()) {
        let cell = cells.get(day.key);
        if (!cell) {
          cell = { col: day.col, row: day.row, spring: createMeltSpring(0, { overshoot: 0.5 }) };
          cells.set(day.key, cell);
        }
        cell.col = day.col;
        cell.row = day.row;
        if (fresh || still) cell.spring.jump(1);
        else if (cell.spring.target !== 1) {
          // Several days at once flow in one after another.
          cell.spring.set(1, Math.min(0.3, added++ * 0.03));
          changed.push(cell);
        }
      }
      for (const [key, cell] of cells) {
        if (wanted.has(key)) continue;
        if (still) cells.delete(key);
        else if (cell.spring.target !== 0) {
          cell.spring.set(0);
          changed.push(cell);
        }
      }
      // Neighbors of whatever changed bulge a little and settle.
      for (const cell of cells.values()) {
        if (changed.includes(cell) || cell.spring.target !== 1) continue;
        if (changed.some((other) => Math.abs(other.col - cell.col) + Math.abs(other.row - cell.row) === 1)) cell.spring.kick(1.8);
      }
      draw();
      if (!still && !fresh) start();
    },
    /** Send the pale drop to a day, leaning toward the pointer; null lets it shrink away. */
    hover(target: { col: number; row: number; x: number; y: number } | null, still: boolean) {
      if (!target) {
        if (still) drop.size.jump(0);
        else drop.size.set(0);
      } else {
        const cx = (target.col + 0.5) * pitch.x;
        const cy = (target.row + 0.5) * pitch.y;
        const x = cx + (target.x - cx) * 0.24;
        const y = cy + (target.y - cy) * 0.24;
        const appear = still || (drop.size.value < 0.05 && drop.size.target === 0);
        for (const [value, to] of [[drop.fastX, x], [drop.slowX, x], [drop.fastY, y], [drop.slowY, y]] as const) {
          if (appear) value.jump(to);
          else value.set(to);
        }
        if (still) drop.size.jump(1);
        else drop.size.set(1);
      }
      if (still) draw();
      else start();
    },
    /** Push the shape from a chosen day toward the side of a day that refuses. */
    dent(col: number, row: number) {
      const sides: [number, number, Side][] = [[-1, 0, "right"], [1, 0, "left"], [0, -1, "bottom"], [0, 1, "top"]];
      for (const [dx, dy, side] of sides) {
        const near = Array.from(cells.values()).find((cell) => cell.col === col + dx && cell.row === row + dy && cell.spring.target === 1);
        if (!near) continue;
        const value = createMeltSpring(0, { overshoot: 0.6, settle: 0.4, rest: 0.1 });
        value.kick(240);
        dents.push({ col: near.col, row: near.row, side, spring: value });
      }
      start();
    },
    dispose() {
      cancelAnimationFrame(frame);
      frame = 0;
      observer.disconnect();
    },
  };
}

type Ink = ReturnType<typeof createInk>;

/* -------------------------------------------------------------------------- one month of days */

interface MonthPanelProps {
  /** Which month and week start this panel shows. */
  stamp: string;
  /** Weeks to lay out. */
  weeks: DayCell[][];
  /** Receives the panel that is on screen, so the ink can draw into it. */
  register: RefCallback<HTMLDivElement>;
  /** Keys of the chosen days. */
  chosen: ReadonlySet<string>;
  /** Keys of the days with a dot. */
  marked: ReadonlySet<string>;
  /** Whether a day cannot be picked. */
  blocked: (date: Date) => boolean;
  /** Key of the day that is in the tab order. */
  focusable: string;
  /** Full spoken date of a day. */
  label: (date: Date) => string;
  /** Click or keyboard activation of a day. */
  onPick: (cell: DayCell, event: MouseEvent<HTMLButtonElement>) => void;
  /** A day received focus. */
  onFocusDay: (key: string) => void;
}

const CELL = "relative flex h-11 min-w-0 items-center justify-center text-[15px] tabular-nums @[30rem]:h-[54px] @[30rem]:text-base";

const DOT = <span aria-hidden="true" className="absolute bottom-1.5 left-1/2 size-1 -translate-x-1/2 rounded-full bg-current @[30rem]:bottom-2.5" />;

/** The days of one month with the melting shape behind them and a light copy of the numbers clipped to it. */
function MonthPanel({ stamp, weeks, register, chosen, marked, blocked, focusable, label, onPick, onFocusDay }: MonthPanelProps) {
  const present = useIsPresent();
  return (
    <div ref={present ? register : undefined} role="rowgroup" inert={!present} data-month={stamp} data-rows={weeks.length} className="relative isolate">
      <svg aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 size-full overflow-visible">
        <path data-melt="pale" className="fill-foreground/[0.07]" />
        <path data-melt="ink" className="fill-foreground" />
      </svg>
      {weeks.map((week) => (
        <div key={week[0].key} role="row" className="grid grid-cols-7">
          {week.map((cell) => {
            const selected = cell.inMonth && chosen.has(cell.key);
            const off = blocked(cell.date);
            return (
              <button
                key={cell.key}
                type="button"
                role="gridcell"
                data-day={cell.inMonth ? cell.key : undefined}
                tabIndex={present && cell.key === focusable ? 0 : -1}
                aria-selected={selected}
                aria-disabled={off || !cell.inMonth || undefined}
                aria-label={`${label(cell.date)}${cell.inMonth && marked.has(cell.key) ? ", marked" : ""}${off ? ", not available" : ""}`}
                onClick={(event) => onPick(cell, event)}
                onFocus={() => cell.inMonth && onFocusDay(cell.key)}
                className={cn(
                  CELL,
                  "cursor-pointer rounded-[15px] outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                  // Before the shape is drawn (server render), chosen days still show.
                  "aria-selected:bg-foreground aria-selected:text-background group-data-melted/melt:aria-selected:bg-transparent group-data-melted/melt:aria-selected:text-foreground",
                  !cell.inMonth && "text-muted-foreground/50",
                  cell.inMonth && off && "cursor-default text-muted-foreground line-through decoration-muted-foreground/50",
                )}
              >
                {cell.date.getDate()}
                {cell.inMonth && marked.has(cell.key) ? DOT : null}
              </button>
            );
          })}
        </div>
      ))}
      <div aria-hidden="true" data-melt="light" className="pointer-events-none absolute inset-0 text-background" style={{ clipPath: "inset(50%)" }}>
        {weeks.map((week) => (
          <div key={week[0].key} className="grid grid-cols-7">
            {week.map((cell) => (
              <span key={cell.key} className={cn(CELL, cell.inMonth && blocked(cell.date) && "line-through")}>
                {cell.date.getDate()}
                {cell.inMonth && marked.has(cell.key) ? DOT : null}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

const slide: Variants = {
  enter: ({ direction, still }: { direction: number; still: boolean }) => ({ opacity: 0, x: still ? 0 : direction * 56 }),
  center: { opacity: 1, x: 0 },
  exit: ({ direction, still }: { direction: number; still: boolean }) => ({ opacity: 0, x: still ? 0 : direction * -56 }),
};

/** A summary line whose first number rolls. */
function Summary({ text }: { text: string }) {
  const match = /\d+/.exec(text);
  if (!match) return <>{text}</>;
  return (
    <>
      {text.slice(0, match.index)}
      <RollingDigits value={Number(match[0])} format={{ useGrouping: false }} animateOnMount={false} />
      {text.slice(match.index + match[0].length)}
    </>
  );
}

/* -------------------------------------------------------------------------- component */

/** A press that may become a drag across days. */
interface Gesture {
  pointer: number;
  x: number;
  y: number;
  painting: boolean;
  /** Day under the pointer the last time it was looked at. */
  over: string;
  /** What a drag does in multiple mode, decided by its first day. */
  adding: boolean;
  /** Chosen days, as the drag has them so far. */
  days: Set<string>;
  /** First day of a dragged range. */
  start: string;
  /** Days the drag has added or removed. */
  changed: string[];
  stop: () => void;
}

/** A calendar where chosen days flow together like drops: neighbors join into one shape with round inner corners. */
export function MeltCalendar({
  value,
  defaultValue,
  onValueChange,
  mode = "multiple",
  month,
  defaultMonth,
  onMonthChange,
  min,
  max,
  isDateDisabled,
  marked,
  weekStartsOn = 1,
  locale = "en-US",
  summary,
  clearable = true,
  radius = 15,
  className,
}: MeltCalendarProps) {
  const id = useId();
  const reduceMotion = useReducedMotion() ?? false;
  const [internal, setInternal] = useState<Date[]>(defaultValue ?? []);
  const current = value ?? internal;
  const picked = Array.from(new Set(current.filter(isDay).map(keyOf))).sort();
  /** A range with a first day and no last day yet. */
  const pending = mode === "range" && picked.length === 1;

  const [internalMonth, setInternalMonth] = useState(() => firstOfMonth([defaultMonth, current.find(isDay), marked?.find(isDay), min].find(isDay) ?? FALLBACK_MONTH));
  const shown = firstOfMonth(isDay(month) ? month : internalMonth);
  const monthKey = monthKeyOf(shown);
  const stamp = `${monthKey}:${weekStartsOn}`;
  const [turn, setTurn] = useState({ monthKey, direction: 1 });
  if (turn.monthKey !== monthKey) setTurn({ monthKey, direction: monthKey > turn.monthKey ? 1 : -1 });

  const [focusDay, setFocusDay] = useState("");
  /** Where an open range currently stretches to. */
  const [preview, setPreview] = useState("");
  const [message, setMessage] = useState("");

  const lowest = isDay(min) ? keyOf(min) : "";
  const highest = isDay(max) ? keyOf(max) : "";
  const blocked = (date: Date) => {
    const key = keyOf(date);
    return (lowest !== "" && key < lowest) || (highest !== "" && key > highest) || (isDateDisabled?.(date) ?? false);
  };

  // What the shape covers: the chosen days, or in range mode everything between the two ends.
  const inkDays =
    mode === "range" && picked.length > 1
      ? between(picked[0], picked[picked.length - 1])
      : pending && preview
        ? between(picked[0], preview, blocked)
        : picked;
  const chosen = new Set(inkDays);

  const weeks = weeksOf(shown, weekStartsOn);
  const monthDays = weeks.flat().filter((cell) => cell.inMonth);
  const drawn = monthDays.filter((cell) => chosen.has(cell.key));
  const signature = drawn.map((cell) => `${cell.key}:${cell.col}:${cell.row}`).join(" ");
  const focusable = monthDays.some((cell) => cell.key === focusDay) ? focusDay : (drawn[0]?.key ?? monthDays[0].key);
  const dots = new Set(marked?.filter(isDay).map(keyOf));

  const format = useMemo(() => {
    const long = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    const title = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" });
    const short = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long" });
    const weekdayShort = new Intl.DateTimeFormat(locale, { weekday: "short" });
    const weekdayLong = new Intl.DateTimeFormat(locale, { weekday: "long" });
    return {
      full: (d: Date) => long.format(d),
      month: (d: Date) => title.format(d),
      day: (key: string) => short.format(fromKey(key)),
      // 2 January 2000 was a Sunday.
      weekdays: Array.from({ length: 7 }, (_, i) => {
        const d = new Date(2000, 0, 2 + ((weekStartsOn + i) % 7));
        return { short: weekdayShort.format(d), long: weekdayLong.format(d) };
      }),
    };
  }, [locale, weekStartsOn]);

  const describe = (count: number) => summary?.(count) ?? `${count} ${count === 1 ? "day" : "days"} selected`;

  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const inkRef = useRef<Ink | null>(null);
  const gesture = useRef<Gesture | null>(null);
  /** The press already did what the click would do. */
  const handled = useRef(false);
  /** Last day picked on its own: where a Shift selection starts. */
  const anchor = useRef("");
  /** An ongoing Shift+arrow selection. */
  const stretch = useRef<{ from: string; base: string[] } | null>(null);
  const hovered = useRef("");
  /** Key of a day that should get focus once it is on screen. */
  const wantFocus = useRef("");

  const focusWanted = useCallback(() => {
    if (!wantFocus.current) return;
    const day = panelRef.current?.querySelector<HTMLElement>(`[data-day="${wantFocus.current}"]`);
    if (!day) return;
    wantFocus.current = "";
    day.focus({ preventScroll: true });
  }, []);

  const registerPanel = useCallback(
    (node: HTMLDivElement | null) => {
      if (!node) return;
      panelRef.current = node;
      inkRef.current?.redraw();
      focusWanted();
    },
    [focusWanted],
  );

  useLayoutEffect(() => {
    const ink = createInk(() => panelRef.current);
    inkRef.current = ink;
    rootRef.current?.setAttribute("data-melted", "");
    return () => {
      ink.dispose();
      inkRef.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    const days = signature
      ? signature.split(" ").map((entry) => {
          const [key, col, row] = entry.split(":");
          return { key, col: Number(col), row: Number(row) };
        })
      : [];
    inkRef.current?.sync(stamp, days, radius, window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, [stamp, signature, radius]);

  useEffect(() => focusWanted(), [focusWanted, focusable, monthKey]);

  // A touch drag that has started painting must not scroll the page.
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const hold = (event: TouchEvent) => {
      if (gesture.current?.painting && event.cancelable) event.preventDefault();
    };
    // A gesture still running at unmount takes its window listeners with it.
    const end = () => gesture.current?.stop();
    grid.addEventListener("touchmove", hold, { passive: false });
    return () => {
      grid.removeEventListener("touchmove", hold);
      end();
    };
  }, []);

  /* ---- changes */

  const emit = (keys: Iterable<string>) => {
    const next = Array.from(new Set(keys)).sort().map(fromKey);
    if (value === undefined) setInternal(next);
    onValueChange?.(next);
    return next.length;
  };

  /** Whether `min` and `max` allow the month of a day. */
  const reachable = (date: Date) => {
    const key = monthKeyOf(date);
    return (!lowest || key >= lowest.slice(0, 7)) && (!highest || key <= highest.slice(0, 7));
  };

  const showMonth = (next: Date) => {
    const first = firstOfMonth(next);
    if (monthKeyOf(first) === monthKey || !reachable(first)) return;
    if (month === undefined) setInternalMonth(first);
    onMonthChange?.(first);
  };

  const resist = (cell: DayCell) => {
    setMessage(`${format.day(cell.key)} is not available`);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    inkRef.current?.dent(cell.col, cell.row);
    panelRef.current
      ?.querySelector(`[data-day="${cell.key}"]`)
      ?.animate([{ transform: "translateX(0)" }, { transform: "translateX(-3px)" }, { transform: "translateX(3px)" }, { transform: "translateX(0)" }], { duration: duration.base * 1000 });
  };

  /** Range mode: open a range, close it, or start over. */
  const pickRange = (key: string) => {
    if (!pending) {
      setPreview("");
      emit([key]);
      setMessage(`${format.day(key)} picked as the first day`);
    } else if (picked[0] === key) {
      setPreview("");
      emit([]);
      setMessage(`${format.day(key)} removed, ${describe(0)}`);
    } else {
      const days = between(picked[0], key, blocked).sort();
      setPreview("");
      const count = emit(days);
      setMessage(`${format.day(days[0])} to ${format.day(days[days.length - 1])} selected, ${describe(count)}`);
    }
  };

  const fillFrom = (from: string, to: string, base: string[]) => {
    // A range stops at a day that refuses; a set of single days skips over it.
    const span = between(from, to, mode === "range" ? blocked : undefined).filter((key) => !blocked(fromKey(key)));
    const count = emit(mode === "range" ? span : [...base, ...span]);
    setPreview("");
    setMessage(describe(count));
  };

  const pick = (cell: DayCell, shift: boolean) => {
    if (!cell.inMonth) {
      if (!reachable(cell.date)) return;
      wantFocus.current = cell.key;
      setFocusDay(cell.key);
      showMonth(cell.date);
      return;
    }
    setFocusDay(cell.key);
    stretch.current = null;
    if (blocked(cell.date)) {
      resist(cell);
      return;
    }
    const from = pending ? picked[0] : anchor.current;
    if (shift && from && from !== cell.key) {
      fillFrom(from, cell.key, picked);
      return;
    }
    anchor.current = cell.key;
    if (mode === "range") {
      pickRange(cell.key);
      return;
    }
    const adding = !picked.includes(cell.key);
    const count = emit(adding ? [...picked, cell.key] : picked.filter((key) => key !== cell.key));
    setMessage(`${format.day(cell.key)} ${adding ? "added" : "removed"}, ${describe(count)}`);
  };

  const onPick = (cell: DayCell, event: MouseEvent<HTMLButtonElement>) => {
    // Keyboard clicks have no click count; a pointer that already painted must not toggle again.
    if (event.detail !== 0 && handled.current) {
      handled.current = false;
      return;
    }
    pick(cell, event.shiftKey);
  };

  const clear = () => {
    setPreview("");
    anchor.current = "";
    stretch.current = null;
    if (!picked.length) return;
    emit([]);
    setMessage(`Cleared, ${describe(0)}`);
  };

  /* ---- pointer */

  /** The day cell at a point of the viewport, measured fresh so zoom and resizing are fine. */
  const cellAt = (clientX: number, clientY: number) => {
    const panel = panelRef.current;
    const box = panel?.getBoundingClientRect();
    if (!panel || !box || !box.width || !box.height) return null;
    const x = ((clientX - box.left) / box.width) * panel.offsetWidth;
    const y = ((clientY - box.top) / box.height) * panel.offsetHeight;
    const col = Math.floor((x / panel.offsetWidth) * 7);
    const row = Math.floor((y / panel.offsetHeight) * weeks.length);
    const cell = weeks[row]?.[col];
    return cell ? { cell, x, y } : null;
  };

  const startPainting = (cell: DayCell) => {
    const drag = gesture.current;
    if (!drag) return;
    handled.current = true;
    stretch.current = null;
    setFocusDay(cell.key);
    if (blocked(cell.date)) {
      resist(cell);
      drag.stop();
      return;
    }
    anchor.current = cell.key;
    if (mode === "range") {
      // Closing an open range is a plain press; a new one can be dragged to its end.
      if (pending) {
        pickRange(cell.key);
        drag.stop();
        return;
      }
      pickRange(cell.key);
      drag.start = cell.key;
    } else {
      drag.adding = !picked.includes(cell.key);
      drag.days = new Set(picked);
      if (drag.adding) drag.days.add(cell.key);
      else drag.days.delete(cell.key);
      drag.changed = [cell.key];
      emit(drag.days);
    }
    drag.painting = true;
    drag.over = cell.key;
  };

  const paintOver = (cell: DayCell) => {
    const drag = gesture.current;
    if (!drag || !cell.inMonth || cell.key === drag.over) return;
    drag.over = cell.key;
    if (mode === "range") {
      setPreview(cell.key);
      return;
    }
    if (blocked(cell.date)) {
      resist(cell);
      return;
    }
    if (drag.days.has(cell.key) === drag.adding) return;
    if (drag.adding) drag.days.add(cell.key);
    else drag.days.delete(cell.key);
    drag.changed.push(cell.key);
    emit(drag.days);
  };

  const finishPainting = (released: boolean) => {
    const drag = gesture.current;
    if (!drag?.painting) return;
    if (mode === "range") {
      if (released && drag.over !== drag.start) {
        const days = between(drag.start, drag.over, blocked).sort();
        const count = emit(days);
        setMessage(`${format.day(days[0])} to ${format.day(days[days.length - 1])} selected, ${describe(count)}`);
      }
      setPreview("");
      return;
    }
    const what = drag.changed.length > 1 ? `${drag.changed.length} days` : format.day(drag.changed[0]);
    setMessage(`${what} ${drag.adding ? "added" : "removed"}, ${describe(drag.days.size)}`);
  };

  // The window listeners live for one gesture but must see the latest render, so they call through here.
  const live = useRef<{ cellAt: typeof cellAt; paintOver: typeof paintOver; finishPainting: typeof finishPainting } | null>(null);
  useLayoutEffect(() => {
    live.current = { cellAt, paintOver, finishPainting };
  });

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !event.isPrimary) return;
    gesture.current?.stop();
    handled.current = false;
    const hit = cellAt(event.clientX, event.clientY);
    if (!hit?.cell.inMonth || event.shiftKey) return;
    const pointer = event.pointerId;
    let timer = 0;
    // Window listeners, so a release or a drag outside the card still ends the gesture.
    const move = (next: PointerEvent) => {
      const drag = gesture.current;
      if (!drag || next.pointerId !== pointer) return;
      if (!drag.painting) {
        // Moving before the hold is up is a scroll, not a drag.
        if (Math.hypot(next.clientX - drag.x, next.clientY - drag.y) > 8) drag.stop();
        return;
      }
      // Walk the path, so a quick drag skips no day.
      const distance = Math.hypot(next.clientX - drag.x, next.clientY - drag.y);
      const steps = Math.min(40, Math.max(1, Math.ceil(distance / 12)));
      for (let i = 1; i <= steps; i++) {
        const found = live.current?.cellAt(drag.x + ((next.clientX - drag.x) * i) / steps, drag.y + ((next.clientY - drag.y) * i) / steps);
        if (found) live.current?.paintOver(found.cell);
      }
      drag.x = next.clientX;
      drag.y = next.clientY;
    };
    const up = (next: PointerEvent) => {
      if (next.pointerId !== pointer) return;
      live.current?.finishPainting(next.type === "pointerup");
      gesture.current?.stop();
    };
    const leave = () => {
      live.current?.finishPainting(false);
      gesture.current?.stop();
    };
    const stop = () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("blur", leave);
      gesture.current = null;
    };
    gesture.current = { pointer, x: event.clientX, y: event.clientY, painting: false, over: "", adding: true, days: new Set(), start: "", changed: [], stop };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("blur", leave);
    // On touch, wait before painting so the page can still scroll.
    if (event.pointerType === "touch") timer = window.setTimeout(() => startPainting(hit.cell), 150);
    else startPainting(hit.cell);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "touch") return;
    const hit = cellAt(event.clientX, event.clientY);
    const over = hit && hit.cell.inMonth && !blocked(hit.cell.date) ? hit : null;
    inkRef.current?.hover(over ? { col: over.cell.col, row: over.cell.row, x: over.x, y: over.y } : null, reduceMotion);
    const key = over?.cell.key ?? "";
    if (key === hovered.current) return;
    hovered.current = key;
    if (pending && key) setPreview(key);
  };

  const onPointerLeave = () => {
    hovered.current = "";
    inkRef.current?.hover(null, reduceMotion);
    if (pending && !gesture.current) setPreview("");
  };

  /* ---- keyboard */

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" && pending) {
      event.preventDefault();
      setPreview("");
      emit([]);
      setMessage(`Cleared, ${describe(0)}`);
      return;
    }
    const from = fromKey(focusable);
    const weekday = (from.getDay() - weekStartsOn + 7) % 7;
    const targets: Record<string, Date> = {
      ArrowLeft: addDays(from, -1),
      ArrowRight: addDays(from, 1),
      ArrowUp: addDays(from, -7),
      ArrowDown: addDays(from, 7),
      Home: addDays(from, -weekday),
      End: addDays(from, 6 - weekday),
      PageUp: addMonths(from, -1),
      PageDown: addMonths(from, 1),
    };
    const target = targets[event.key];
    if (!target) return;
    event.preventDefault();
    const key = keyOf(target);
    // The keys stop at the months that `min` and `max` allow.
    if (monthKeyOf(target) !== monthKey && !reachable(target)) return;
    wantFocus.current = key;
    setFocusDay(key);
    showMonth(target);
    if (!event.shiftKey) {
      stretch.current = null;
      if (pending) setPreview(blocked(target) ? "" : key);
      return;
    }
    stretch.current ??= { from: pending ? picked[0] : focusable, base: picked.filter((day) => day !== focusable) };
    fillFrom(stretch.current.from, key, stretch.current.base);
  };

  const custom = { direction: turn.direction, still: reduceMotion };
  const title = format.month(shown);
  const arrow =
    "relative grid size-7 cursor-pointer place-items-center rounded-full text-muted-foreground outline-none transition-colors after:absolute after:-inset-1.5 hover:bg-foreground/[0.07] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30 pointer-coarse:after:-inset-2";

  return (
    <div
      ref={rootRef}
      className={cn("group/melt @container w-full max-w-[520px] rounded-[22px] border-[6px] border-foreground/[0.07] bg-background text-foreground", className)}
    >
      <div className="px-0.5 pt-2 pb-2 @[30rem]:px-2 @[30rem]:pt-3 @[30rem]:pb-3">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 pt-1 @[30rem]:px-2.5">
          <div className="flex items-center gap-1">
            <span id={`${id}-title`} aria-live="polite" className="mr-1.5 text-[17px] font-semibold tracking-tight @[30rem]:text-lg">
              {title}
            </span>
            <button type="button" aria-label="Previous month" disabled={!reachable(addMonths(shown, -1))} onClick={() => showMonth(addMonths(shown, -1))} className={arrow}>
              <ChevronLeft aria-hidden="true" className="size-4" />
            </button>
            <button type="button" aria-label="Next month" disabled={!reachable(addMonths(shown, 1))} onClick={() => showMonth(addMonths(shown, 1))} className={arrow}>
              <ChevronRight aria-hidden="true" className="size-4" />
            </button>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <span className="text-[13px] whitespace-nowrap text-muted-foreground">
              <Summary text={describe(inkDays.length)} />
            </span>
            {clearable ? (
              <button
                type="button"
                onClick={clear}
                aria-disabled={!picked.length || undefined}
                className="relative h-8 cursor-pointer rounded-full bg-foreground/[0.07] px-4 text-[13px] font-medium outline-none transition-[background-color,transform] duration-150 after:absolute after:-inset-1.5 hover:bg-foreground/[0.12] focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.96]"
              >
                Clear
              </button>
            ) : null}
          </div>
        </div>

        <div
          ref={gridRef}
          role="grid"
          aria-multiselectable="true"
          aria-labelledby={`${id}-title`}
          onKeyDown={onKeyDown}
          className="mt-2 select-none [-webkit-touch-callout:none]"
        >
          <div role="row" className="grid grid-cols-7">
            {format.weekdays.map((weekday) => (
              <span key={weekday.long} role="columnheader" aria-label={weekday.long} className="grid h-7 min-w-0 place-items-center overflow-hidden text-xs text-muted-foreground">
                {weekday.short}
              </span>
            ))}
          </div>
          {/* Both months share one slot while they slide; the edges leave room for the bulge. */}
          <div
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerLeave={onPointerLeave}
            onContextMenu={(event) => {
              if (gesture.current) event.preventDefault();
            }}
            className="-mx-0.5 grid touch-manipulation overflow-x-clip px-0.5 py-1 *:[grid-area:1/1]"
          >
            <AnimatePresence initial={false} custom={custom}>
              <motion.div
                key={monthKey}
                custom={custom}
                variants={slide}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: reduceMotion ? duration.quick : duration.slow, ease: ease.out }}
              >
                <MonthPanel stamp={stamp} weeks={weeks} register={registerPanel} chosen={chosen} marked={dots} blocked={blocked} focusable={focusable} label={format.full} onPick={onPick} onFocusDay={setFocusDay} />
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
      <span role="status" className="sr-only">
        {message}
      </span>
    </div>
  );
}
