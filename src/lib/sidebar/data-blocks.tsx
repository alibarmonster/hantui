"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowUpRight, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronsUpDown, Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { createRandom } from "@/lib/random";
export type SidebarTone = "default" | "good" | "warn" | "bad" | "muted";

export const sidebarFocusClass = "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--sk-fg,#18181a)]";
export const sidebarLabelClass = "font-mono text-[11px] font-medium tracking-[0.08em] text-[var(--sk-muted,#65656a)] uppercase";
export const sidebarCardClass = "rounded-xl border border-[var(--sk-line,#e6e8e6)] bg-[var(--sk-card,#fff)] shadow-[0_1px_2px_rgb(0_0_0/0.04),0_4px_12px_-6px_rgb(0_0_0/0.08)]";

const TONE_TEXT: Record<SidebarTone, string> = {
  default: "text-[var(--sk-fg,#18181a)]",
  good: "text-[var(--sk-green,#3f7054)]",
  warn: "text-[var(--sk-amber,#8a5a14)]",
  bad: "text-[var(--sk-red,#a83a32)]",
  muted: "text-[var(--sk-muted,#65656a)]",
};

export const sidebarToneClass = (tone: SidebarTone) => TONE_TEXT[tone];

type TipSide = "top" | "side-right" | "side-left";

/**
 * One tooltip, rendered in a portal so no scroll area can clip it. It follows its anchor on
 * scroll and closes on Escape.
 */
export function useSidebarTip() {
  const [tip, setTip] = useState<{ anchor: Element; text: string; side: TipSide; x: number; y: number } | null>(null);

  const show = useCallback((anchor: Element, text: string, side: TipSide = "top") => {
    const r = anchor.getBoundingClientRect();
    const x = side === "top" ? r.left + r.width / 2 : side === "side-right" ? r.right + 10 : r.left - 10;
    const y = side === "top" ? r.top - 6 : r.top + r.height / 2;
    setTip({ anchor, text, side, x, y });
  }, []);
  const hide = useCallback(() => setTip(null), []);

  const anchor = tip?.anchor;
  const text = tip?.text;
  const side = tip?.side;
  useEffect(() => {
    if (!anchor || text === undefined) return;
    const follow = () => (anchor.isConnected ? show(anchor, text, side) : hide());
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") hide();
    };
    window.addEventListener("scroll", follow, true);
    window.addEventListener("resize", hide);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", follow, true);
      window.removeEventListener("resize", hide);
      window.removeEventListener("keydown", onKey);
    };
  }, [anchor, text, side, show, hide]);

  const node = tip
    ? createPortal(
        <span
          aria-hidden="true"
          data-sk-tip=""
          className={cn(
            "pointer-events-none fixed z-[70] rounded-md border border-white/10 bg-[#19191b] px-2 py-1 text-xs font-medium whitespace-nowrap text-white shadow-lg",
            tip.side === "top" ? "-translate-x-1/2 -translate-y-full" : tip.side === "side-right" ? "-translate-y-1/2" : "-translate-x-full -translate-y-1/2",
          )}
          style={{ left: tip.x, top: tip.y }}
        >
          {tip.text}
        </span>,
        document.body,
      )
    : null;

  return { node, show, hide };
}

/** True once the element has been on screen, for one-time entrance transitions. */
function useSeen<T extends Element>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setSeen(true);
        observer.disconnect();
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, seen] as const;
}

/** One tab stop for a whole chart; arrows, Home and End move inside it. */
function useRoving(count: number, rowSize: number, initial = 0) {
  const [index, setIndex] = useState(initial);
  const current = Math.min(index, Math.max(count - 1, 0));
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const rowStart = current - (current % rowSize);
    const moves: Record<string, number> = {
      ArrowLeft: current - 1, ArrowRight: current + 1, ArrowUp: current - rowSize, ArrowDown: current + rowSize, Home: rowStart, End: rowStart + rowSize - 1,
    };
    const next = moves[event.key];
    if (next === undefined) return;
    event.preventDefault();
    if (next < 0 || next >= count) return;
    setIndex(next);
    event.currentTarget.querySelector<HTMLElement>(`[data-i="${next}"]`)?.focus();
  };
  return { current, setIndex, onKeyDown };
}

function useControllable<T>(value: T | undefined, initial: T, onChange?: (next: T) => void) {
  const [internal, setInternal] = useState(initial);
  const current = value === undefined ? internal : value;
  const set = (next: T) => {
    if (value === undefined) setInternal(next);
    onChange?.(next);
  };
  return [current, set] as const;
}

export interface SidebarAvatarProps {
  /** The person's name. It seeds the drawing and labels it. */
  name: string;
  /** An image to use instead of the drawn face. */
  src?: string;
  /** Diameter in pixels. @default 36 */
  size?: number;
  /** Hide from screen readers when the name is written next to it. @default true */
  decorative?: boolean;
  /** Classes for the avatar. */
  className?: string;
}

const SKIN = ["#f0c7a1", "#d99e73", "#a9704b", "#7a4b32", "#f5d5b8"] as const;
const HAIR = ["#1f1a17", "#3b2619", "#14141a", "#6b4a2f", "#2a2a2e"] as const;
const BACK = ["#e9e4da", "#dfe7e1", "#e8dfd9", "#dde3ea", "#eee6cf"] as const;
const SHIRT = ["#2f3a35", "#4a5670", "#8a5340", "#33343a", "#6d7a5c"] as const;
const HAIRSTYLES = [
  "M11 19c-1-9 4-13 9-13s10 4 9 13c-2-4-3-5-4-7-3 3-9 3-12 2-1 2-1 3-2 5Z",
  "M10 29c-3-12-1-23 10-23s13 11 10 23l-4-1c2-7 2-12-1-15-3 3-8 4-11 3-1 3-1 8 0 12Z",
  "M12 15c-2-3 0-5 2-4 0-4 4-5 6-3 2-3 7-2 7 1 3-1 5 3 2 6-2-3-4-3-4-3-4 2-9 2-10 0-1 1-2 2-3 3Z",
  "M11.500 18c-1-8 3-11.500 8.500-11.500s9.500 3.500 8.500 11.500c-1-3-2-5-3-6-4 1-9 1-11 0-1 1-2 3-3 6Z",
  "M20 2.500a4 4 0 0 1 3 6.700c4 1 6 4.800 5.500 9.800-2-5-4-7-8.500-7s-6.500 2-8.500 7c-.5-5 1.500-8.800 5.500-9.800a4 4 0 0 1 3-6.700Z",
] as const;

/** A small illustrated person, drawn from a name, so demos need no photographs. */
export function SidebarAvatar({ name, src, size = 36, decorative = true, className }: SidebarAvatarProps) {
  const clip = useId();
  const random = createRandom(name);
  const skin = random.pick(SKIN);
  const hair = random.pick(HAIR);
  const back = random.pick(BACK);
  const shirt = random.pick(SHIRT);
  const style = random.pick(HAIRSTYLES);
  const glasses = random.chance(0.3);
  const a11y = decorative ? { "aria-hidden": true as const } : { role: "img", "aria-label": name };

  if (src) {
    return (<span {...a11y} className={cn("inline-block shrink-0 rounded-full bg-cover bg-center", className)} style={{ width: size, height: size, backgroundImage: `url("${src}")` }} />);
  }
  return (
    <svg {...a11y} viewBox="0 0 40 40" width={size} height={size} className={cn("shrink-0 rounded-full", className)}>
      <clipPath id={clip}><circle cx="20" cy="20" r="20" /></clipPath>
      <g clipPath={`url(#${clip})`}>
        <rect width="40" height="40" fill={back} />
        <path d="M6 41c1-8 7-11.500 14-11.500S33 33 34 41Z" fill={shirt} />
        <path d="M17 24h6v7c-1.500 2-4.500 2-6 0Z" fill={skin} stroke="#1f1a17" strokeWidth=".8" />
        <ellipse cx="20" cy="18.500" rx="8" ry="9.500" fill={skin} stroke="#1f1a17" strokeWidth=".8" />
        <path d={style} fill={hair} />
        <path d="M16.200 18.200h.1M23.700 18.200h.1" stroke="#1f1a17" strokeWidth="1.900" strokeLinecap="round" />
        <path d="M17.500 23q2.500 1.800 5 0" fill="none" stroke="#1f1a17" strokeWidth="1" strokeLinecap="round" />
        {glasses ? (
          <path d="M12.800 18a3.200 3.200 0 1 0 6.400 0a3.200 3.200 0 1 0-6.400 0M20.800 18a3.200 3.200 0 1 0 6.400 0a3.200 3.200 0 1 0-6.400 0M19.200 17.500h1.6" fill="none" stroke="#1f1a17" strokeWidth=".9" />
        ) : null}
      </g>
    </svg>
  );
}

export interface SidebarAvatarStackProps {
  /** Names of the people, in order. */
  people: string[];
  /** Diameter of each avatar. @default 26 */
  size?: number;
  /** Classes for the stack. */
  className?: string;
}

/** Overlapping avatars with a text equivalent. */
export function SidebarAvatarStack({ people, size = 26, className }: SidebarAvatarStackProps) {
  return (
    <span role="img" aria-label={people.join(", ")} className={cn("flex shrink-0 -space-x-2", className)}>
      {people.map((person) => (
        <SidebarAvatar key={person} name={person} size={size} className="ring-2 ring-[var(--sk-bg,#f7f8f7)]" />
      ))}
    </span>
  );
}

export interface SidebarSwitchProps {
  /** Accessible name. */
  label: string;
  /** Controlled state. */
  checked?: boolean;
  /** Initial state when uncontrolled. @default false */
  defaultChecked?: boolean;
  /** Called when the switch is flipped. */
  onCheckedChange?: (checked: boolean) => void;
  /** Classes for the button. */
  className?: string;
}

/** A small on/off switch with a 40 px hit area. */
export function SidebarSwitch({ label, checked, defaultChecked = false, onCheckedChange, className }: SidebarSwitchProps) {
  const [on, setOn] = useControllable(checked, defaultChecked, onCheckedChange);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => setOn(!on)}
      className={cn(
        "relative h-5 w-[34px] shrink-0 cursor-pointer rounded-full transition-colors after:absolute after:-inset-x-1 after:-inset-y-2.5 motion-reduce:transition-none",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sk-fg,#18181a)]",
        on ? "bg-[var(--sk-fg,#18181a)]" : "bg-[var(--sk-track,#dcdedc)]",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute top-0.5 left-0.5 size-4 rounded-full shadow-sm transition-transform duration-200 motion-reduce:transition-none",
          on ? "translate-x-[14px] bg-[var(--sk-bg,#fff)]" : "bg-[var(--sk-thumb,#fff)]",
        )}
      />
    </button>
  );
}

export interface SidebarStatusProps {
  /** Text next to the dot. */
  label: string;
  /** Colour of the dot and text. @default "good" */
  tone?: SidebarTone;
  /** Show the dot only, keeping the label for screen readers. @default false */
  dotOnly?: boolean;
  /** Classes for the status. */
  className?: string;
}

/** A coloured dot with its meaning written out. */
export function SidebarStatus({ label, tone = "good", dotOnly = false, className }: SidebarStatusProps) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[13px] whitespace-nowrap", sidebarToneClass(tone), className)}>
      {tone === "muted" && !dotOnly ? null : <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />}
      <span className={cn(dotOnly && "sr-only")}>{label}</span>
    </span>
  );
}

export interface SidebarHeatProps {
  /** Rows of values (one row per day, usually 7), each with one value per hour (24). */
  data: number[][];
  /** Headline number, e.g. "2,410". */
  value: string;
  /** What the headline counts. */
  caption: string;
  /** Small status above the headline. @default "Live" */
  label?: string;
  /** Range shown top right. @default "Last 7 days" */
  range?: string;
  /** Time zone under the axis. @default "UTC" */
  zone?: string;
  /** Names of the rows, for tooltips and screen readers. @default Monday to Sunday */
  rowLabels?: string[];
  /** Unit of one cell. @default "visits" */
  unit?: string;
  /** Classes for the card. */
  className?: string;
}

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const HOURS = [0, 6, 12, 18, 23];
const two = (n: number) => String(n).padStart(2, "0");
const heatColor = (level: number) => `color-mix(in srgb, var(--sk-chart,#668a74) ${[0, 28, 50, 74, 100][level]}%, var(--sk-track,#dcdedc))`;

function HourAxis() {
  return (
    <div aria-hidden="true" className="mt-1.5 grid grid-cols-24 font-mono text-[11px] text-[var(--sk-muted,#65656a)]">
      {HOURS.map((h) => (
        <span key={h} className={cn("row-start-1 whitespace-nowrap", h === 23 && "justify-self-end")} style={{ gridColumnStart: h + 1 }}>{two(h)}</span>
      ))}
    </div>
  );
}

/** A 24-hour by 7-day heat map with a headline number. */
export function SidebarHeat({ data, value, caption, label = "Live", range = "Last 7 days", zone = "UTC", rowLabels = DAYS, unit = "visits", className }: SidebarHeatProps) {
  const [ref, seen] = useSeen<HTMLDivElement>();
  const tip = useSidebarTip();
  const columns = data[0]?.length ?? 24;
  const cells = data.flat();
  const max = Math.max(1, ...cells);
  const roving = useRoving(cells.length, columns);
  const describe = (i: number) => `${rowLabels[Math.floor(i / columns)] ?? ""} ${two(i % columns)}:00, ${cells[i]} ${unit}`;

  return (
    <div ref={ref} className={cn(sidebarCardClass, "p-3.5", className)}>
      <div className="flex items-center justify-between gap-2">
        <SidebarStatus label={label} />
        <span className={sidebarLabelClass}>{range}</span>
      </div>
      <p className="mt-2 flex items-baseline justify-between gap-2">
        <span className="text-[28px] leading-8 font-semibold tracking-tight tabular-nums">{value}</span>
        <span className="text-[13px] text-[var(--sk-muted,#65656a)]">{caption}</span>
      </p>
      <div
        role="group"
        aria-label={`${caption} by hour and day, ${range}. Arrow keys move between cells.`}
        onKeyDown={roving.onKeyDown}
        onPointerLeave={tip.hide}
        className="mt-2.5 grid gap-0.5"
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {cells.map((cell, i) => (
          <span
            key={i}
            data-i={i}
            role="img"
            aria-label={describe(i)}
            tabIndex={i === roving.current ? 0 : -1}
            onPointerEnter={(e) => tip.show(e.currentTarget, describe(i))}
            onFocus={(e) => {
              roving.setIndex(i);
              tip.show(e.currentTarget, describe(i));
            }}
            onBlur={tip.hide}
            className={cn(
              "aspect-square rounded-[2px] transition-opacity duration-300 motion-reduce:opacity-100 motion-reduce:transition-none",
              sidebarFocusClass,
              seen ? "opacity-100" : "opacity-0",
            )}
            style={{ background: heatColor(Math.ceil((cell / max) * 4)), transitionDelay: `${(i % columns) * 14}ms` }}
          />
        ))}
      </div>
      <HourAxis />
      <div aria-hidden="true" className="mt-3 flex items-center justify-between font-mono text-[11px] text-[var(--sk-muted,#65656a)]">
        <span>{zone}</span>
        <span className="flex items-center gap-1">
          Low
          {[0, 1, 2, 3, 4].map((level) => (
            <span key={level} className="size-2 rounded-[2px]" style={{ background: heatColor(level) }} />
          ))}
          High
        </span>
      </div>
      {tip.node}
    </div>
  );
}

export interface SidebarStatusValue {
  /** Status text, e.g. "Healthy". */
  label: string;
  /** Status colour. @default "good" */
  tone?: SidebarTone;
}

export interface SidebarBarsProps {
  /** One value per hour. */
  values: number[];
  /** Index of the bar drawn in the marking colour. */
  highlight?: number;
  /** What the highlighted bar means, e.g. "1 retry". */
  highlightNote?: string;
  /** Mono heading. @default "Last 24 hours" */
  label?: string;
  /** Status at the top right. */
  status?: SidebarStatusValue;
  /** Text under the axis on the left. */
  footerStart?: string;
  /** Text under the axis on the right. */
  footerEnd?: string;
  /** Unit of one bar. @default "runs" */
  unit?: string;
  /** Classes for the block. */
  className?: string;
}

/** 24-hour bars with one marked. */
export function SidebarBars({ values, highlight, highlightNote, label = "Last 24 hours", status, footerStart, footerEnd, unit = "runs", className }: SidebarBarsProps) {
  const [ref, seen] = useSeen<HTMLDivElement>();
  const tip = useSidebarTip();
  const max = Math.max(1, ...values);
  const roving = useRoving(values.length, values.length, highlight ?? 0);
  const describe = (i: number) => `${two(i)}:00, ${values[i]} ${unit}${i === highlight && highlightNote ? `, ${highlightNote}` : ""}`;

  return (
    <div ref={ref} className={cn("px-2.5", className)}>
      <div className="flex items-center justify-between gap-2">
        <span className={sidebarLabelClass}>{label}</span>
        {status ? <SidebarStatus label={status.label} tone={status.tone} /> : null}
      </div>
      <div
        role="group"
        aria-label={`${label}: ${values.reduce((a, b) => a + b, 0)} ${unit}. Arrow keys move between hours.`}
        data-sk-bars=""
        onKeyDown={roving.onKeyDown}
        onPointerLeave={tip.hide}
        className="mt-3 flex h-11 items-stretch"
      >
        {values.map((v, i) => (
          <span
            key={i}
            data-i={i}
            role="img"
            aria-label={describe(i)}
            tabIndex={i === roving.current ? 0 : -1}
            onPointerEnter={(e) => tip.show(e.currentTarget, describe(i))}
            onFocus={(e) => {
              roving.setIndex(i);
              tip.show(e.currentTarget, describe(i));
            }}
            onBlur={tip.hide}
            className={cn("flex min-w-0 flex-1 items-end justify-center rounded-[3px] px-px hover:bg-[var(--sk-hover,#f0f1f0)]", sidebarFocusClass)}
          >
            <span
              className={cn(
                "w-full origin-bottom rounded-[2px] transition-transform duration-500 ease-out motion-reduce:scale-y-100 motion-reduce:transition-none",
                seen ? "scale-y-100" : "scale-y-0",
                i === highlight ? "bg-[var(--sk-mark,#bd924f)]" : "bg-[var(--sk-chart,#668a74)]",
              )}
              style={{ height: `${Math.max(9, (v / max) * 100)}%`, transitionDelay: `${i * 18}ms` }}
            />
          </span>
        ))}
      </div>
      <HourAxis />
      {footerStart || footerEnd ? (
        <div className="mt-2.5 flex justify-between text-[13px] text-[var(--sk-muted,#65656a)] tabular-nums">
          <span>{footerStart}</span>
          <span>{footerEnd}</span>
        </div>
      ) : null}
      {tip.node}
    </div>
  );
}

export interface SidebarSparkRow {
  /** Unique id. */
  id: string;
  /** Name of the report. */
  label: string;
  /** Current value, already formatted. */
  value: string;
  /** History, oldest first. */
  points: number[];
  /** Line colour. @default "good" */
  tone?: SidebarTone;
}

export interface SidebarSparkProps {
  /** Rows of label, sparkline and value. */
  rows: SidebarSparkRow[];
  /** Makes rows buttons and reports the chosen one. */
  onSelect?: (id: string) => void;
  /** Classes for the list. */
  className?: string;
}

function sparkPath(points: number[]) {
  const min = Math.min(...points);
  const span = Math.max(...points) - min || 1;
  return points
    .map((p, i) => `${i ? "L" : "M"}${((i / Math.max(1, points.length - 1)) * 62 + 1).toFixed(1)} ${(19 - ((p - min) / span) * 16).toFixed(1)}`)
    .join("");
}

/** Saved reports: a label, a sparkline and a value on each row. */
export function SidebarSpark({ rows, onSelect, className }: SidebarSparkProps) {
  const [ref, seen] = useSeen<HTMLUListElement>();
  return (
    <ul ref={ref} className={className}>
      {rows.map((row) => {
        const rising = row.points[row.points.length - 1] >= row.points[0];
        const content = (
          <>
            <span className="min-w-0 flex-1 truncate text-left text-[15px] font-medium">{row.label}</span>
            <svg
              aria-hidden="true"
              viewBox="0 0 64 22"
              className={cn(
                "h-[22px] w-16 shrink-0 transition-[clip-path] duration-700 ease-out motion-reduce:[clip-path:inset(0)] motion-reduce:transition-none",
                seen ? "[clip-path:inset(0)]" : "[clip-path:inset(0_100%_0_0)]",
                sidebarToneClass(row.tone ?? "good"),
              )}
            >
              <path d={sparkPath(row.points)} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="sr-only">{rising ? "trending up" : "trending down"}</span>
            <span className="w-12 shrink-0 text-right font-mono text-[13px] font-medium tabular-nums">{row.value}</span>
          </>
        );
        return (
          <li key={row.id}>
            {onSelect ? (
              <button
                type="button"
                onClick={() => onSelect(row.id)}
                className={cn("flex h-11 w-full cursor-pointer items-center gap-3 rounded-[10px] px-2.5 hover:bg-[var(--sk-hover,#f0f1f0)]", sidebarFocusClass)}
              >
                {content}
              </button>
            ) : (<div className="flex h-11 items-center gap-3 px-2.5">{content}</div>)}
          </li>
        );
      })}
    </ul>
  );
}

export interface SidebarMeterProps {
  /** Amount reached. @default 0 */
  value?: number;
  /** Amount that fills the meter. @default 100 */
  max?: number;
  /** How progress is drawn. "none" keeps only the card's header and footer. @default "bar" */
  variant?: "bar" | "ticks" | "segments" | "ring" | "none";
  /** Accessible name, also the heading unless a title is given. */
  label: string;
  /** Mono capitals for the heading, for target cards. @default false */
  monoLabel?: boolean;
  /** Value shown at the top right, e.g. "42%". */
  valueLabel?: string;
  /** Large number above the meter, e.g. "$186k". */
  headline?: string;
  /** Small text after the headline, e.g. "of $250k". */
  headlineNote?: string;
  /** Status at the top right. */
  status?: SidebarStatusValue;
  /** Art or tile before the title. */
  leading?: ReactNode;
  /** Heading of a card with a leading tile. */
  title?: string;
  /** Second line under the title. */
  subtitle?: string;
  /** Text under the meter on the left. */
  footerStart?: ReactNode;
  /** Text under the meter on the right. */
  footerEnd?: ReactNode;
  /** Shows an arrow button that opens the details. */
  onOpen?: () => void;
  /** Wrap in a card. @default true */
  card?: boolean;
  /** Classes for the block. */
  className?: string;
}

/** A progress bar, row of ticks, segments or ring, with optional card header and footer. */
export function SidebarMeter({
  value = 0, max = 100, variant = "bar", label, monoLabel = false, valueLabel, headline, headlineNote, status, leading, title, subtitle, footerStart,
  footerEnd, onOpen, card = true, className,
}: SidebarMeterProps) {
  const [ref, seen] = useSeen<HTMLDivElement>();
  const ratio = Math.min(1, Math.max(0, max ? value / max : 0));
  const meter = { role: "meter", "aria-label": label, "aria-valuemin": 0, "aria-valuemax": max, "aria-valuenow": value, "aria-valuetext": valueLabel ?? `${Math.round(ratio * 100)}%` };
  const ring = (
    <span {...meter} className="inline-flex shrink-0">
      <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5 -rotate-90">
        <circle cx="10" cy="10" r="7.5" fill="none" strokeWidth="2.5" className="stroke-[var(--sk-track,#dcdedc)]" />
        <circle
          cx="10"
          cy="10"
          r="7.5"
          fill="none"
          strokeWidth="2.5"
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray={`${ratio * 100} 100`}
          className={cn("stroke-current transition-opacity duration-500 motion-reduce:opacity-100 motion-reduce:transition-none", seen ? "opacity-100" : "opacity-0")}
        />
      </svg>
    </span>
  );

  if (variant === "ring" && !card) {
    return (<span ref={ref} className={cn("inline-flex", className)}>{ring}</span>);
  }

  const count = variant === "ticks" ? 40 : 10;
  return (
    <div ref={ref} className={cn(card ? cn(sidebarCardClass, "p-3.5") : "px-2.5", className)}>
      {leading || title ? (
        <div className="flex items-center gap-3">
          {leading ? <span className="shrink-0">{leading}</span> : null}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-medium">{title ?? label}</span>
            {subtitle ? <span className="block truncate text-[13px] text-[var(--sk-muted,#65656a)]">{subtitle}</span> : null}
          </span>
          {onOpen ? <OpenButton label={`Open ${title ?? label}`} onClick={onOpen} /> : null}
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <span className={monoLabel ? sidebarLabelClass : "text-[15px] font-medium"}>{label}</span>
          {status ? <SidebarStatus label={status.label} tone={status.tone} /> : <span className="font-mono text-xs text-[var(--sk-muted,#65656a)]">{valueLabel}</span>}
        </div>
      )}
      {headline ? (
        <p className="mt-2 flex items-baseline gap-2">
          <span className="text-[26px] leading-8 font-semibold tracking-tight tabular-nums">{headline}</span>
          <span className="flex-1 text-[13px] text-[var(--sk-muted,#65656a)]">{headlineNote}</span>
          {status ? <span className="font-mono text-xs tabular-nums">{valueLabel}</span> : null}
        </p>
      ) : null}
      {variant === "bar" ? (
        <div {...meter} className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--sk-track,#dcdedc)]">
          <span
            className={cn(
              "block h-full origin-left bg-[var(--sk-fg,#18181a)] transition-transform duration-500 ease-out motion-reduce:transition-none",
              seen ? "" : "scale-x-0 motion-reduce:scale-x-100",
            )}
            style={{ width: `${ratio * 100}%` }}
          />
        </div>
      ) : null}
      {variant === "ticks" || variant === "segments" ? (
        <div {...meter} className={cn("mt-2.5 flex h-6 items-stretch", variant === "ticks" ? "gap-[2.5px]" : "gap-1")}>
          {Array.from({ length: count }, (_, i) => (
            <span
              key={i}
              className={cn(
                "min-w-0 flex-1 rounded-full transition-opacity duration-200 motion-reduce:opacity-100 motion-reduce:transition-none",
                i < Math.round(ratio * count) ? "bg-[var(--sk-fg2,#3a3a3e)]" : "bg-[var(--sk-track,#dcdedc)]",
                seen ? "opacity-100" : "opacity-0",
              )}
              style={{ transitionDelay: `${i * 12}ms` }}
            />
          ))}
        </div>
      ) : null}
      {footerStart || footerEnd || (onOpen && !leading && !title) || variant === "ring" ? (
        <div
          className={cn(
            "flex items-center justify-between gap-2 text-[13px] text-[var(--sk-muted,#65656a)] tabular-nums",
            leading || title ? "mt-3 border-t border-[var(--sk-line,#e6e8e6)] pt-2.5" : "mt-2.5",
          )}
        >
          <span>{footerStart}</span>
          <span className="flex items-center gap-2">
            {footerEnd}
            {variant === "ring" ? ring : null}
            {onOpen && !leading && !title ? <OpenButton label={`Open ${label}`} onClick={onOpen} /> : null}
          </span>
        </div>
      ) : null}
    </div>
  );
}

function OpenButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn("relative -my-1 inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md after:absolute after:-inset-2", sidebarFocusClass)}
    >
      <ArrowUpRight aria-hidden="true" className="size-4" />
    </button>
  );
}

export interface SidebarStage {
  /** Unique id. */
  id: string;
  /** Stage name. */
  label: string;
  /** Number of things in this stage. */
  value: number;
}

export interface SidebarStagesProps {
  /** Stages in order; the last one is drawn in green. */
  stages: SidebarStage[];
  /** What is being staged, shown as a switcher row above the bar. */
  title?: string;
  /** Tile before the title. */
  icon?: ReactNode;
  /** Makes the title a button, e.g. to pick another role. */
  onTitleClick?: () => void;
  /** Called when a legend row is chosen. */
  onSelect?: (id: string) => void;
  /** Classes for the block. */
  className?: string;
}

function stageColor(index: number, length: number) {
  if (index === length - 1 && length > 1) return "var(--sk-chart,#668a74)";
  return `color-mix(in srgb, var(--sk-fg,#18181a) ${Math.max(30, 92 - index * 30)}%, var(--sk-bg,#fff))`;
}

/** A split bar with a legend. */
export function SidebarStages({ stages, title, icon, onTitleClick, onSelect, className }: SidebarStagesProps) {
  const [ref, seen] = useSeen<HTMLDivElement>();
  const head = (
    <>
      {icon ? (
        <span aria-hidden="true" className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg border border-[var(--sk-line,#e6e8e6)] bg-[var(--sk-card,#fff)] [&_svg]:size-4">
          {icon}
        </span>
      ) : null}
      <span className="min-w-0 flex-1 truncate text-left text-[15px] font-semibold">{title}</span>
      {onTitleClick ? <ChevronsUpDown aria-hidden="true" className="size-4 text-[var(--sk-muted,#65656a)]" /> : null}
    </>
  );
  return (
    <div ref={ref} className={className}>
      {title ? (
        onTitleClick ? (
          <button type="button" onClick={onTitleClick} className={cn("flex h-11 w-full cursor-pointer items-center gap-3 rounded-[10px] px-2.5", sidebarFocusClass)}>{head}</button>
        ) : (
          <div className="flex h-11 items-center gap-3 px-2.5">{head}</div>
        )
      ) : null}
      <div
        aria-hidden="true"
        className={cn(
          "mx-2.5 my-1.5 flex h-1.5 gap-0.5 overflow-hidden rounded-full transition-[clip-path] duration-700 ease-out motion-reduce:[clip-path:inset(0)] motion-reduce:transition-none",
          seen ? "[clip-path:inset(0)]" : "[clip-path:inset(0_100%_0_0)]",
        )}
      >
        {stages.map((stage, i) => (
          <span key={stage.id} style={{ flex: `${stage.value} 1 0`, background: stageColor(i, stages.length) }} />
        ))}
      </div>
      <ul>
        {stages.map((stage, i) => {
          const row = (
            <>
              <span aria-hidden="true" className="flex w-[18px] justify-center"><span className="size-2.5 rounded-full" style={{ background: stageColor(i, stages.length) }} /></span>
              <span className="flex-1 text-left text-[15px] font-medium">{stage.label}</span>
              <span className="text-[13px] text-[var(--sk-muted,#65656a)] tabular-nums">{stage.value}</span>
            </>
          );
          return (
            <li key={stage.id}>
              {onSelect ? (
                <button type="button" onClick={() => onSelect(stage.id)} className={cn("flex h-10 w-full cursor-pointer items-center gap-3 rounded-[10px] px-2.5 hover:bg-[var(--sk-hover,#f0f1f0)] pointer-coarse:h-11", sidebarFocusClass)}>
                  {row}
                </button>
              ) : (<div className="flex h-9 items-center gap-3 px-2.5">{row}</div>)}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export interface SidebarCalendarProps {
  /** Today as YYYY-MM-DD. It is a prop so server and client render the same month. */
  today: string;
  /** Controlled month as YYYY-MM. */
  month?: string;
  /** First month shown when uncontrolled. @default the month of `today` */
  defaultMonth?: string;
  /** Called when the month changes. */
  onMonthChange?: (month: string) => void;
  /** Controlled selected day as YYYY-MM-DD. */
  selected?: string;
  /** First selected day when uncontrolled. @default today */
  defaultSelected?: string;
  /** Called when a day is chosen. */
  onSelectedChange?: (day: string) => void;
  /** Days with something on them, as YYYY-MM-DD; a day listed twice counts twice. */
  events?: string[];
  /** Classes for the block. */
  className?: string;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAY_MS = 86_400_000;
const parseDay = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return Date.UTC(y, m - 1, d || 1);
};
const formatDay = (time: number) => new Date(time).toISOString().slice(0, 10);
const shiftMonth = (month: string, by: number) => {
  const [y, m] = month.split("-").map(Number);
  return formatDay(Date.UTC(y, m - 1 + by, 1)).slice(0, 7);
};

/** A month with event dots. Monday first. */
export function SidebarCalendar({ today, month, defaultMonth, onMonthChange, selected, defaultSelected, onSelectedChange, events = [], className }: SidebarCalendarProps) {
  const [shown, setShown] = useControllable(month, defaultMonth ?? today.slice(0, 7), onMonthChange);
  const [picked, setPicked] = useControllable(selected, defaultSelected ?? today, onSelectedChange);
  const [cursor, setCursor] = useState<string | null>(null);
  const [ref, seen] = useSeen<HTMLDivElement>();
  const tip = useSidebarTip();
  const grid = useRef<HTMLDivElement>(null);
  const wantFocus = useRef(false);

  const first = parseDay(`${shown}-01`);
  const start = first - ((new Date(first).getUTCDay() + 6) % 7) * DAY_MS;
  const next = parseDay(`${shiftMonth(shown, 1)}-01`);
  const weeks = Math.ceil((next - start) / (7 * DAY_MS));
  const days = Array.from({ length: weeks * 7 }, (_, i) => formatDay(start + i * DAY_MS));
  const stop = [cursor, picked, today].find((d): d is string => !!d && d.startsWith(shown)) ?? `${shown}-01`;
  const [year, monthNumber] = shown.split("-").map(Number);
  const title = `${MONTHS[monthNumber - 1]} ${year}`;
  const describe = (day: string) => {
    const n = events.filter((e) => e === day).length;
    const [y, m, d] = day.split("-").map(Number);
    return `${d} ${MONTHS[m - 1]} ${y}, ${n === 0 ? "no events" : n === 1 ? "1 event" : `${n} events`}`;
  };

  useEffect(() => {
    if (!wantFocus.current) return;
    wantFocus.current = false;
    grid.current?.querySelector<HTMLElement>(`[data-day="${stop}"]`)?.focus();
  }, [stop]);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const by: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (by[event.key] === undefined) return;
    event.preventDefault();
    const target = formatDay(parseDay(stop) + by[event.key] * DAY_MS);
    wantFocus.current = true;
    setCursor(target);
    if (!target.startsWith(shown)) setShown(target.slice(0, 7));
  };

  const nav = cn("relative inline-flex size-7 cursor-pointer items-center justify-center rounded-md after:absolute after:-inset-1 hover:bg-[var(--sk-hover,#f0f1f0)]", sidebarFocusClass);

  return (
    <div ref={ref} className={cn("px-1", className)}>
      <div className="flex items-center gap-1 pl-1.5">
        <span aria-live="polite" className="flex-1 text-[17px] font-semibold tracking-tight">{title}</span>
        <button
          type="button"
          onClick={() => {
            setShown(today.slice(0, 7));
            setPicked(today);
            setCursor(today);
          }}
          className={cn("h-7 cursor-pointer rounded-md border border-[var(--sk-line,#e6e8e6)] px-2 font-mono text-[11px] text-[var(--sk-muted,#65656a)]", sidebarFocusClass)}
        >
          Today
        </button>
        <button type="button" aria-label="Previous month" onClick={() => setShown(shiftMonth(shown, -1))} className={nav}><ChevronLeft aria-hidden="true" className="size-4" /></button>
        <button type="button" aria-label="Next month" onClick={() => setShown(shiftMonth(shown, 1))} className={nav}><ChevronRight aria-hidden="true" className="size-4" /></button>
      </div>
      <div aria-hidden="true" className="mt-2 grid grid-cols-7 text-center text-xs text-[var(--sk-muted,#65656a)]">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <span key={i} className="py-1">{d}</span>
        ))}
      </div>
      <div ref={grid} role="group" aria-label={`${title}. Arrow keys move between days.`} onKeyDown={onKeyDown} onPointerLeave={tip.hide} className="grid grid-cols-7">
        {days.map((day, i) => {
          const inMonth = day.startsWith(shown);
          const isPicked = day === picked;
          return (
            <button
              key={day}
              type="button"
              data-day={day}
              aria-label={describe(day)}
              aria-pressed={isPicked}
              aria-current={day === today ? "date" : undefined}
              tabIndex={day === stop ? 0 : -1}
              onClick={() => {
                setPicked(day);
                setCursor(day);
                if (!inMonth) setShown(day.slice(0, 7));
              }}
              onPointerEnter={(e) => tip.show(e.currentTarget, describe(day))}
              onFocus={(e) => tip.show(e.currentTarget, describe(day))}
              onBlur={tip.hide}
              className={cn(
                "group/day flex h-9 cursor-pointer flex-col items-center justify-center outline-none transition-opacity duration-300 motion-reduce:opacity-100 motion-reduce:transition-none pointer-coarse:h-10",
                seen ? "opacity-100" : "opacity-0",
              )}
              style={{ transitionDelay: `${Math.floor(i / 7) * 45}ms` }}
            >
              <span
                className={cn(
                  "relative flex size-8 items-center justify-center rounded-full text-[13px] tabular-nums group-focus-visible/day:outline-2 group-focus-visible/day:outline-[var(--sk-fg,#18181a)]",
                  isPicked
                    ? "bg-[var(--sk-primary,#1f2022)] font-semibold text-[var(--sk-on-primary,#fff)]"
                    : cn("group-hover/day:bg-[var(--sk-fill,#e9ebe9)]", !inMonth || i % 7 > 4 ? "text-[var(--sk-muted,#65656a)]" : "", !inMonth && "font-light"),
                )}
              >
                {Number(day.slice(8))}
                {events.includes(day) && !isPicked ? <span aria-hidden="true" className="absolute bottom-0.5 size-1 rounded-full bg-[var(--sk-chart,#668a74)]" /> : null}
              </span>
            </button>
          );
        })}
      </div>
      {tip.node}
    </div>
  );
}

export interface SidebarPlayerProps {
  /** Track name. */
  title: string;
  /** Voice, speed or album. */
  subtitle?: string;
  /** Length in seconds. @default 30 */
  length?: number;
  /** Controlled playing state. */
  playing?: boolean;
  /** Initial playing state when uncontrolled. @default false */
  defaultPlaying?: boolean;
  /** Called when play or pause is pressed, and when the end is reached. */
  onPlayingChange?: (playing: boolean) => void;
  /** Controlled position in seconds. */
  time?: number;
  /** Initial position when uncontrolled. @default 0 */
  defaultTime?: number;
  /** Called as the simulated clock moves. */
  onTimeChange?: (time: number) => void;
  /** Extra control at the top right. */
  action?: ReactNode;
  /** Classes for the card. */
  className?: string;
}

const clock = (s: number) => `${two(Math.floor(s / 60))}:${two(Math.floor(s % 60))}`;
const STEP = 0.2;

/** A visual mini player. There is no audio: a simulated clock moves the waveform. */
export function SidebarPlayer({
  title, subtitle, length = 30, playing, defaultPlaying = false, onPlayingChange, time, defaultTime = 0, onTimeChange, action, className,
}: SidebarPlayerProps) {
  const [isPlaying, setPlaying] = useControllable(playing, defaultPlaying, onPlayingChange);
  const [position, setPosition] = useControllable(time, defaultTime, onTimeChange);
  const ref = useRef<HTMLDivElement>(null);
  const tick = useRef<() => void>(() => {});
  const bars = useMemo(() => {
    const random = createRandom(title);
    return Array.from({ length: 52 }, (_, i) => Math.round(18 + 82 * Math.abs(Math.sin(i / 3.1)) * random.range(0.35, 1)));
  }, [title]);

  useEffect(() => {
    tick.current = () => {
      const next = Math.min(length, position + STEP);
      setPosition(next);
      if (next >= length) setPlaying(false);
    };
  });

  useEffect(() => {
    const el = ref.current;
    if (!isPlaying || !el) return;
    let timer = 0;
    let onScreen = true;
    const sync = () => {
      window.clearInterval(timer);
      if (onScreen && !document.hidden) timer = window.setInterval(() => tick.current(), STEP * 1000);
    };
    const observer = new IntersectionObserver((entries) => {
      onScreen = entries[entries.length - 1].isIntersecting;
      sync();
    });
    observer.observe(el);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      window.clearInterval(timer);
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [isPlaying]);

  const wave = (color: string) => (
    <span className="flex h-7 items-center justify-between">
      {bars.map((h, i) => (
        <span key={i} className={cn("w-0.5 rounded-full", color)} style={{ height: `${h}%` }} />
      ))}
    </span>
  );

  return (
    <div ref={ref} className={cn(sidebarCardClass, "p-3.5", className)}>
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label={isPlaying ? `Pause ${title}` : `Play ${title}`}
          onClick={() => {
            if (!isPlaying && position >= length) setPosition(0);
            setPlaying(!isPlaying);
          }}
          className="relative inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--sk-primary,#1f2022)] text-[var(--sk-on-primary,#fff)] after:absolute after:-inset-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sk-fg,#18181a)]"
        >
          {isPlaying ? <Pause aria-hidden="true" className="size-4 fill-current" /> : <Play aria-hidden="true" className="ml-0.5 size-4 fill-current" />}
        </button>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-medium">{title}</span>
          <span className="block truncate text-[13px] text-[var(--sk-muted,#65656a)]">{subtitle}</span>
        </span>
        {action}
      </div>
      <div aria-hidden="true" className="relative mt-3">
        {wave("bg-[var(--sk-track,#dcdedc)]")}
        <span className="absolute inset-0 transition-[clip-path] duration-200 ease-linear motion-reduce:transition-none" style={{ clipPath: `inset(0 ${100 - (position / length) * 100}% 0 0)` }}>
          {wave("bg-[var(--sk-mark,#bd924f)]")}
        </span>
      </div>
      <div className="mt-2 flex justify-between font-mono text-xs tabular-nums">
        <span>
          <span className="sr-only">Position </span>
          {clock(position)}
        </span>
        <span className="text-[var(--sk-muted,#65656a)]">
          <span className="sr-only">Length </span>
          {clock(length)}
        </span>
      </div>
    </div>
  );
}

export interface SidebarFlowStep {
  /** Name of the app or model, read by screen readers. */
  label: string;
  /** A neutral icon. */
  icon: ReactNode;
}

export interface SidebarFlowProps {
  /** Small icon tiles, in order. */
  steps: SidebarFlowStep[];
  /** Name of the flow. */
  title?: string;
  /** Models or modes to choose from, shown in place of the title. */
  choices?: string[];
  /** Controlled choice. */
  choice?: string;
  /** Initial choice when uncontrolled. @default the first choice */
  defaultChoice?: string;
  /** Called when the choice changes. */
  onChoiceChange?: (choice: string) => void;
  /** Mark before the choice or title. */
  icon?: ReactNode;
  /** Controlled switch state. Without any switch prop there is no switch. */
  checked?: boolean;
  /** Initial switch state when uncontrolled. */
  defaultChecked?: boolean;
  /** Called when the switch is flipped. */
  onCheckedChange?: (checked: boolean) => void;
  /** Visible text before the switch, e.g. "Deep search". */
  switchLabel?: string;
  /** Text at the end of the step row, e.g. "188 runs". */
  meta?: string;
  /** Replaces `meta` while the switch is off, e.g. "Paused". */
  pausedMeta?: string;
  /** Makes `meta` a button with a chevron. */
  onMetaClick?: () => void;
  /** Draw chevrons between the steps. @default true */
  arrows?: boolean;
  /** Hairline between the header and the steps. @default false */
  divider?: boolean;
  /** Wrap in a card. @default true */
  card?: boolean;
  /** Classes for the block. */
  className?: string;
}

/** Icon → icon → icon, with a switch: a pinned workflow or a model card. */
export function SidebarFlow({
  steps, title, choices, choice, defaultChoice, onChoiceChange, icon, checked, defaultChecked, onCheckedChange, switchLabel, meta, pausedMeta,
  onMetaClick, arrows = true, divider = false, card = true, className,
}: SidebarFlowProps) {
  const [on, setOn] = useControllable(checked, defaultChecked ?? false, onCheckedChange);
  const [chosen, setChosen] = useControllable(choice, defaultChoice ?? choices?.[0] ?? "", onChoiceChange);
  const hasSwitch = checked !== undefined || defaultChecked !== undefined || onCheckedChange !== undefined;
  const text = hasSwitch && !on && pausedMeta ? pausedMeta : meta;

  return (
    <div className={cn("@container", card ? cn(sidebarCardClass, "px-3.5 py-2.5") : "px-2.5", className)}>
      {title || choices || hasSwitch ? (
        <div className={cn("mb-2.5 flex min-h-5 items-center gap-2", divider && "border-b border-[var(--sk-line,#e6e8e6)] pb-3")}>
          {icon ? (
            <span aria-hidden="true" className="flex shrink-0 [&_svg]:size-[18px]">{icon}</span>
          ) : null}
          {choices ? (
            <span className="relative flex min-w-0 flex-1 items-center">
              <select
                aria-label={title ?? "Model"}
                value={chosen}
                onChange={(e) => setChosen(e.target.value)}
                className={cn("w-fit max-w-full cursor-pointer appearance-none rounded-md bg-transparent pr-5 text-[15px] font-semibold text-[var(--sk-fg,#18181a)] [field-sizing:content] pointer-coarse:h-10", sidebarFocusClass)}
              >
                {choices.map((c) => (
                  <option key={c} value={c} className="bg-[var(--sk-card,#fff)]">{c}</option>
                ))}
              </select>
              <ChevronDown aria-hidden="true" className="pointer-events-none -ml-4 size-4 shrink-0 text-[var(--sk-muted,#65656a)]" />
            </span>
          ) : (<span className="min-w-0 flex-1 truncate text-[15px] font-medium">{title}</span>)}
          {switchLabel ? (
            <span aria-hidden="true" className="text-[13px] whitespace-nowrap text-[var(--sk-muted,#65656a)]">{switchLabel}</span>
          ) : null}
          {hasSwitch ? <SidebarSwitch label={switchLabel ?? title ?? "Enabled"} checked={on} onCheckedChange={setOn} /> : null}
        </div>
      ) : null}
      <div className="flex items-center gap-1.5 @max-[200px]:gap-1">
        <ul aria-label="Connected steps" className="flex items-center gap-1.5 @max-[200px]:gap-0.5">
          {steps.map((step, i) => (
            <li key={step.label} className="flex items-center gap-1.5 @max-[200px]:gap-0.5">
              {arrows && i > 0 ? <ChevronRight aria-hidden="true" className="size-3.5 @max-[200px]:size-3 text-[var(--sk-muted,#65656a)]" /> : null}
              <span className="inline-flex size-[30px] @max-[200px]:size-7 items-center justify-center rounded-lg border border-[var(--sk-line,#e6e8e6)] bg-[var(--sk-card,#fff)] [&_svg]:size-4">
                <span aria-hidden="true" className="flex">{step.icon}</span>
                <span className="sr-only">{step.label}</span>
              </span>
            </li>
          ))}
        </ul>
        {text && onMetaClick ? (
          <button type="button" onClick={onMetaClick} className={cn("-my-[5px] ml-auto flex h-10 cursor-pointer items-center gap-1 rounded-md text-[13px] whitespace-nowrap text-[var(--sk-muted,#65656a)]", sidebarFocusClass)}>
            {text}
            <ChevronRight aria-hidden="true" className="size-3.5" />
          </button>
        ) : text ? (
          <span className="ml-auto font-mono text-xs whitespace-nowrap text-[var(--sk-muted,#65656a)]">{text}</span>
        ) : null}
      </div>
    </div>
  );
}

export interface SidebarAgendaEvent {
  /** Unique id. */
  id: string;
  /** Start time, already formatted. */
  time: string;
  /** Event name. */
  title: string;
  /** Length, place or kind. */
  meta?: string;
  /** Colour of the line. @default "good" */
  tone?: SidebarTone;
  /** People attending. */
  people?: string[];
  /** The event is done. */
  done?: boolean;
}

export interface SidebarAgendaProps {
  /** Events in time order. */
  events: SidebarAgendaEvent[];
  /** Called when an event is chosen. */
  onSelect?: (id: string) => void;
  /** Classes for the list. */
  className?: string;
}

/** Time, coloured line, title and avatars. */
export function SidebarAgenda({ events, onSelect, className }: SidebarAgendaProps) {
  return (
    <ul className={cn("space-y-1", className)}>
      {events.map((event) => {
        const row = (
          <>
            <span className="w-11 shrink-0 self-start pt-0.5 text-left font-mono text-xs font-medium tabular-nums">{event.time}</span>
            <span aria-hidden="true" className={cn("w-[3px] shrink-0 self-stretch rounded-full bg-current opacity-70", sidebarToneClass(event.tone ?? "good"))} />
            <span className="min-w-0 flex-1 text-left">
              <span className="block truncate text-[15px] leading-5 font-medium">{event.title}</span>
              {event.meta ? <span className="block truncate text-[13px] leading-5 text-[var(--sk-muted,#65656a)]">{event.meta}</span> : null}
            </span>
            {event.done ? <Check role="img" aria-label="Done" className="size-4 shrink-0" /> : null}
            {event.people ? <SidebarAvatarStack people={event.people} size={24} /> : null}
          </>
        );
        return (
          <li key={event.id}>
            {onSelect ? (
              <button type="button" onClick={() => onSelect(event.id)} className={cn("flex h-12 w-full cursor-pointer items-center gap-2 rounded-[10px] px-1.5 py-1 hover:bg-[var(--sk-hover,#f0f1f0)]", sidebarFocusClass)}>
                {row}
              </button>
            ) : (<div className="flex h-12 items-center gap-2 px-1.5 py-1">{row}</div>)}
          </li>
        );
      })}
    </ul>
  );
}
