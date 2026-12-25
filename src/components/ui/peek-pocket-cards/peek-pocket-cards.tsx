"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type FocusEvent, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { motion, useReducedMotion, type Transition } from "motion/react";
import { Check } from "lucide-react";
import { createGaze } from "@/lib/gaze";
import { duration, ease, spring, stagger } from "@/lib/motion";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------------------------- drawings */

const INK = "#0f1c3f";
const PAPER = "#fff8ea";

export interface PocketDrawingProps {
  /** Main colour of the drawing. Each drawing has its own default. */
  color?: string;
  /** Second colour, used for details. Each drawing has its own default. */
  accent?: string;
  /** Classes for the `<svg>`. The drawing fills its width at a 10:13 ratio. */
  className?: string;
}

function Drawing({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <svg viewBox="0 0 100 130" className={cn("block h-auto w-full", className)} aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

/** A luggage tag on a looped string. */
export function Tag({ color = "#ff9b7d", accent = PAPER, className }: PocketDrawingProps) {
  return (
    <Drawing className={className}>
      <path d="M50 27C36 14 36 2 47 3s10 14 3 24c9-17 22-21 26-14" fill="none" stroke="#b9854f" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M31 14h38l20 22v82a9 9 0 0 1-9 9H20a9 9 0 0 1-9-9V36z" fill={color} />
      <circle cx="50" cy="30" r="9" fill={accent} />
      <circle cx="50" cy="30" r="4.2" fill={INK} />
      <path d="M50 27c-3-4-5-7-6-10" fill="none" stroke="#b9854f" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M24 54h52M24 67h38" stroke={accent} strokeWidth="6.5" strokeLinecap="round" />
      <path d="M37 96V84l13-10 13 10v12z" fill={accent} />
      <path d="M46 96v-8a4 4 0 0 1 8 0v8z" fill={color} />
    </Drawing>
  );
}

/** An admission ticket with side notches, a star and a tear line. */
export function Ticket({ color = "#ff6f4e", accent = PAPER, className }: PocketDrawingProps) {
  return (
    <Drawing className={className}>
      <path d="M20 6h60a9 9 0 0 1 9 9v60a10 10 0 0 0 0 20v20a9 9 0 0 1-9 9H20a9 9 0 0 1-9-9V95a10 10 0 0 0 0-20V15a9 9 0 0 1 9-9z" fill={color} />
      <path d="M50 17l6.5 13.6 15 2-11 10.4 2.8 14.8L50 50.6l-13.3 7.2L39.500 43l-11-10.4 15-2z" fill={accent} stroke={accent} strokeWidth="3" strokeLinejoin="round" />
      <path d="M28 70h44" stroke={accent} strokeWidth="6" strokeLinecap="round" />
      <path d="M26 85h48" stroke={accent} strokeWidth="3" strokeLinecap="round" strokeDasharray="1 8" />
      <path d="M28 98v16M35 98v16M39 98v16M47 98v16M54 98v16M58 98v16M65 98v16M72 98v16" stroke={INK} strokeWidth="2.6" />
    </Drawing>
  );
}

/** A door key on a ring. */
export function Key({ color = "#ffcf3d", accent = "#e59e06", className }: PocketDrawingProps) {
  return (
    <Drawing className={className}>
      <path d="M41 62h18v56l-7 8h-4l-7-8z" fill={color} />
      <path d="M57 80h17a3 3 0 0 1 3 3v7h-8v7h8v8a3 3 0 0 1-3 3H57z" fill={color} />
      <path d="M50 66v54" stroke={accent} strokeWidth="4" strokeLinecap="round" />
      <path d="M50 4a33 33 0 1 1 0 66 33 33 0 0 1 0-66zm0 14a12 12 0 1 0 0 24 12 12 0 0 0 0-24z" fill={color} fillRule="evenodd" />
      <circle cx="50" cy="30" r="14.5" fill="none" stroke={accent} strokeWidth="5" />
      <path d="M26 30a25 25 0 0 1 14-19" fill="none" stroke={PAPER} strokeWidth="5" strokeLinecap="round" />
      <rect x="37" y="66" width="26" height="9" rx="4.5" fill={accent} />
    </Drawing>
  );
}

/** A sealed envelope with a stamp and a heart seal, a note tucked behind its flap. */
export function Envelope({ color = "#ffe08a", accent = "#ff5d6c", className }: PocketDrawingProps) {
  return (
    <Drawing className={className}>
      <rect x="17" y="6" width="66" height="60" rx="6" fill={PAPER} />
      <path d="M29 19h42M29 29h30" stroke={INK} strokeOpacity="0.28" strokeWidth="4.5" strokeLinecap="round" />
      <rect x="5" y="36" width="90" height="82" rx="10" fill={color} />
      <path d="M8 115l36-34q6-5 12 0l36 34" fill="none" stroke="#000" strokeOpacity="0.1" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M6 40l38 35q6 5 12 0l38-35" fill="#fff" fillOpacity="0.45" stroke="#000" strokeOpacity="0.14" strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M50 92C36 83 36 70 43.500 70c3.500 0 5.500 2 6.500 4.500 1-2.500 3-4.500 6.500-4.500C64 70 64 83 50 92z" fill={accent} />
    </Drawing>
  );
}

/** An instant photo of two hills and a sun, held on with tape. */
export function Snapshot({ color = "#8fd3ff", accent = "#2fb673", className }: PocketDrawingProps) {
  return (
    <Drawing className={className}>
      <rect x="6" y="10" width="88" height="112" rx="7" fill="#fff" />
      <rect x="13" y="18" width="74" height="76" rx="3" fill={color} />
      <circle cx="66" cy="38" r="11" fill="#ffd23f" />
      <path d="M22 37a7 7 0 0 1 12-4 6 6 0 0 1 9 6H24z" fill="#fff" />
      <path d="M13 70c14-22 34-20 48 2v22H16a3 3 0 0 1-3-3z" fill={accent} />
      <path d="M36 94c10-30 34-38 51-24v21a3 3 0 0 1-3 3z" fill="#17935a" />
      <path d="M26 77V68l8-7 8 7v9z" fill={PAPER} />
      <path d="M23 69l11-10 11 10" fill="none" stroke="#ff6f4e" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M26 108h36" stroke={INK} strokeOpacity="0.3" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M36 2l30 4-2 13-30-4z" fill="#ffcf3d" fillOpacity="0.85" />
    </Drawing>
  );
}

/** A payment card standing on end, with a stripe and a chip and no network mark. */
export function PayCard({ color = "#ffb3d1", accent = "#ffcf3d", className }: PocketDrawingProps) {
  return (
    <Drawing className={className}>
      <rect x="10" y="5" width="80" height="120" rx="11" fill={color} />
      <rect x="10" y="20" width="80" height="20" fill={INK} />
      <rect x="22" y="52" width="25" height="19" rx="4" fill={accent} />
      <path d="M22 61.500h8M39 61.500h8M30 52v19M39 52v19" stroke={INK} strokeOpacity="0.35" strokeWidth="1.6" />
      <path d="M59 55q6 7 0 14M66 51q10 11 0 22" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
      <path d="M23 86h.1M31 86h.1M39 86h.1M53 86h.1M61 86h.1M69 86h.1" stroke={INK} strokeWidth="5" strokeLinecap="round" />
      <path d="M22 102h34" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
    </Drawing>
  );
}

/** A broad leaf with veins and two nibbled holes. */
export function Leaf({ color = "#45d08a", accent = "#0f7a49", className }: PocketDrawingProps) {
  return (
    <Drawing className={className}>
      <path d="M52 128c-1-14-1-26-1-34" fill="none" stroke={accent} strokeWidth="6" strokeLinecap="round" />
      <path d="M50 4c26 14 45 37 43 63-2 25-20 39-42 38C27 104 8 89 7 64 6 39 24 18 50 4z" fill={color} />
      <path d="M50 4c26 14 45 37 43 63-2 25-20 39-42 38z" fill="#000" fillOpacity="0.07" />
      <path d="M51 108V26M51 48L31 32M51 48l20-16M51 68L24 52M51 68l27-16M51 88L27 76M51 88l24-12" fill="none" stroke={accent} strokeWidth="3.6" strokeLinecap="round" />
      <ellipse cx="33" cy="64" rx="3.500" ry="5" transform="rotate(-40 33 64)" fill={accent} />
      <ellipse cx="68" cy="83" rx="3" ry="4.500" transform="rotate(35 68 83)" fill={accent} />
    </Drawing>
  );
}

/** A written page with a turned corner, held by a paperclip. */
export function Letter({ color = PAPER, accent = "#4fb4ff", className }: PocketDrawingProps) {
  return (
    <Drawing className={className}>
      <path d="M16 8h50l24 24v88a6 6 0 0 1-6 6H16a6 6 0 0 1-6-6V14a6 6 0 0 1 6-6z" fill={color} />
      <path d="M66 8l24 24H72a6 6 0 0 1-6-6z" fill="#000" fillOpacity="0.14" />
      <rect x="21" y="25" width="30" height="9" rx="4.500" fill={accent} />
      <path d="M22 49h56M22 61h56M22 73h42M22 85h50" stroke={INK} strokeOpacity="0.26" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M24 106c6-12 11-10 8-2s5 4 9-2 6 0 4 4 6 3 14-4" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M57 4v24a6 6 0 0 0 12 0V9a4 4 0 0 0-8 0v18" fill="none" stroke="#7d86a3" strokeWidth="3" strokeLinecap="round" />
    </Drawing>
  );
}

const DRAWINGS = { tag: Tag, ticket: Ticket, key: Key, envelope: Envelope, snapshot: Snapshot, paycard: PayCard, leaf: Leaf, letter: Letter };

/** Name of a built-in drawing. */
export type PocketObjectName = keyof typeof DRAWINGS;

export interface PocketObjectConfig {
  /** Which drawing to use. */
  kind: PocketObjectName;
  /** Main colour override. */
  color?: string;
  /** Detail colour override. */
  accent?: string;
}

/** Something sticking out of a pocket: a drawing by name, or a name with its own colours. */
export type PocketObject = PocketObjectName | PocketObjectConfig;

/* ----------------------------------------------------------------------------------------- eyes */

export interface PocketEyesProps {
  /** Colour of the rim around each eye. @default "#0f1c3f" */
  rim?: string;
  /** Eyes squeezed shut. @default false */
  shut?: boolean;
  /** Eyes closed into two smile arcs. @default false */
  smiling?: boolean;
  /** Pupils a little bigger. @default false */
  wide?: boolean;
  /** Identifies the pair: `data-eyes` on the `<svg>`. */
  name?: string;
  /** Classes for the `<svg>`, which keeps a 2:1 ratio. */
  className?: string;
}

/**
 * A pair of touching eyes. Each pupil is a `[data-pupil]` group inside a `[data-eye]` group, ready
 * for `createGaze` (viewBox 200×100, so a `maxOffset` of about 14). Set `data-blink` on the `<svg>`
 * to shut them from outside React. The lower 40% is meant to hide behind whatever they peek over.
 */
export function PocketEyes({ rim = INK, shut = false, smiling = false, wide = false, name, className }: PocketEyesProps) {
  const closed = shut || smiling;
  return (
    <svg viewBox="0 0 200 100" className={cn("group/eyes block h-auto overflow-visible", className)} aria-hidden="true" focusable="false" data-eyes={name}>
      {[55, 145].map((cx, i) => (
        <g key={cx} data-eye="">
          <circle data-sclera="" cx={cx} cy="50" r="47" fill="#fff" stroke={rim} strokeWidth="5" />
          <g
            className={cn("transition-[scale,opacity] duration-200 motion-reduce:transition-none", wide && "[scale:1.12]", closed ? "opacity-0 duration-0" : "group-data-[blink]/eyes:opacity-0 group-data-[blink]/eyes:duration-0")}
            style={{ transformOrigin: `${cx}px 40px` }}
          >
            <g data-pupil="">
              <circle cx={cx} cy="40" r="23" fill={INK} />
              <circle cx={cx + 8} cy="32" r="7" fill="#fff" />
            </g>
          </g>
          {closed ? null : <path d={`M${cx - 24} 38q24 16 48 0`} fill="none" stroke={INK} strokeWidth="9" strokeLinecap="round" className="opacity-0 group-data-[blink]/eyes:opacity-100" />}
          {closed ? (
            <path
              d={smiling ? `M${cx - 26} 48q26-34 52 0` : i === 0 ? `M${cx - 16} 22l30 17-30 17` : `M${cx + 16} 22l-30 17 30 17`}
              fill="none"
              stroke={INK}
              strokeWidth="10"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}
        </g>
      ))}
    </svg>
  );
}

/* ---------------------------------------------------------------------------------------- cards */

export interface PocketAction {
  /** Button or link text. */
  label: string;
  /** Renders the action as a link. */
  href?: string;
  /** Called when the action is pressed. */
  onClick?: () => void;
}

export interface PocketItem {
  /** Stable unique id, used for selection and to seed the blinks. */
  id: string;
  /** Heading on the front of the pocket. */
  name: string;
  /** Big figure under the name, e.g. a price. */
  value?: string;
  /** Small line beside the value, or under the name when there is no value. */
  note?: string;
  /** Up to three short lines. */
  features?: string[];
  /** Colour of the front panel. */
  color: string;
  /** Colour of the back panel. @default a deeper shade of `color` */
  back?: string;
  /** Text colour on the front panel. @default "#0f1c3f" */
  ink?: string;
  /** Two or three drawings sticking out of the top. */
  objects: PocketObject[];
  /** Button or link at the bottom of the panel. */
  action?: PocketAction;
}

export interface PeekPocketCardsProps {
  /** The pockets, left to right. @default three sample plans */
  items?: PocketItem[];
  /** Separate cards with a gap, or columns that touch with front panels at different heights. @default "cards" */
  layout?: "cards" | "strip";
  /** Eyes follow the pointer, glance around and blink. @default true */
  gaze?: boolean;
  /** Selected item id (controlled). */
  selectedId?: string | null;
  /** Selected item id on first render (uncontrolled). */
  defaultSelectedId?: string | null;
  /** Called with an item id when its pocket is picked. Passing it makes the whole card clickable. */
  onSelect?: (id: string) => void;
  /** Classes for the root element. */
  className?: string;
}

const PLANS: PocketItem[] = [
  {
    id: "shelf",
    name: "Shelf",
    value: "$0",
    note: "no card needed",
    features: ["40 papers", "One person", "Search by plain words"],
    color: "#ffd23f",
    back: "#e8a10a",
    objects: [{ kind: "tag" }, { kind: "key", color: "#4fb4ff", accent: "#1b6fd4" }],
    action: { label: "Start with Shelf" },
  },
  {
    id: "cupboard",
    name: "Cupboard",
    value: "$5",
    note: "per month",
    features: ["Every paper you own", "Renewal reminders", "Forward bills by email"],
    color: "#4fb4ff",
    back: "#1b6fd4",
    objects: [{ kind: "snapshot" }, { kind: "ticket" }],
    action: { label: "Choose Cupboard" },
  },
  {
    id: "attic",
    name: "Attic",
    value: "$9",
    note: "per month",
    features: ["Six people", "Shared and private pockets", "A yearly tidy-up list"],
    color: "#ff7a59",
    back: "#cf4424",
    objects: [{ kind: "paycard" }, { kind: "key" }, { kind: "envelope" }],
    action: { label: "Choose Attic" },
  },
];

/** Where each drawing sits, by how many there are. Units are % of the card width; `top` is above the front panel. */
const PLACES = [
  [{ left: 28, top: 57, width: 44, rotate: -5, z: 1 }],
  [
    { left: 9, top: 56, width: 43, rotate: -9, z: 1 },
    { left: 47, top: 52, width: 43, rotate: 8, z: 2 },
  ],
  [
    { left: 6, top: 54, width: 39, rotate: -10, z: 1 },
    { left: 55, top: 56, width: 39, rotate: 10, z: 2 },
    { left: 29, top: 46, width: 40, rotate: -3, z: 3 },
  ],
];
const RISE = [24, 28, 19];
const TURN = [-5, 6, 3];
const OFFSETS = [0, 36, 14, 50, 24];
const PRESS_MS = 140;
const CHEER_MS = 600;
const STILL: Transition = { duration: 0 };

interface PocketCardProps {
  item: PocketItem;
  strip: boolean;
  offset: number;
  selectable: boolean;
  selected: boolean;
  onPick: () => void;
  onEyesMoved: () => void;
}

function PocketCard({ item, strip, offset, selectable, selected, onPick, onEyesMoved }: PocketCardProps) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [cheering, setCheering] = useState(false);
  const pressTimer = useRef(0);
  const cheerTimer = useRef(0);
  const reduceMotion = useReducedMotion();
  const headingId = useId();
  const active = hovered || focused;

  useEffect(
    () => () => {
      window.clearTimeout(pressTimer.current);
      window.clearTimeout(cheerTimer.current);
    },
    [],
  );

  const press = () => {
    window.clearTimeout(pressTimer.current);
    setPressed(true);
    pressTimer.current = window.setTimeout(() => setPressed(false), PRESS_MS);
  };

  const pick = () => {
    if (!selectable) return;
    window.clearTimeout(cheerTimer.current);
    setCheering(true);
    cheerTimer.current = window.setTimeout(() => setCheering(false), CHEER_MS);
    onPick();
  };

  const { action } = item;
  /** A plain action button doubles as the pick control; otherwise the name is the button. */
  const actionPicks = selectable && action !== undefined && action.href === undefined;
  const objects = item.objects.slice(0, 3);
  const places = PLACES[Math.max(0, objects.length - 1)];
  const ink = item.ink ?? INK;
  const back = item.back ?? `oklch(from ${item.color} calc(l - 0.13) c calc(h - 8))`;

  const actionClass =
    "mt-5 flex min-h-11 w-full items-center justify-center rounded-full bg-[#0f1c3f] px-4 py-2 text-center text-sm font-semibold text-white outline-none transition-[scale,filter] hover:brightness-150 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-(--pk-ink) active:scale-[0.97] motion-reduce:transition-none";

  return (
    <article
      aria-labelledby={headingId}
      className={cn(
        "@container relative flex min-w-0 flex-col",
        strip ? "shrink-0 basis-[70%] snap-start bg-(--pk-back) @[640px]:shrink @[640px]:basis-0 @[640px]:grow" : "mx-auto w-full max-w-80",
        selectable && "cursor-pointer",
      )}
      style={{ "--pk-back": back, "--pk-face": item.color, "--pk-ink": ink } as CSSProperties}
      onPointerEnter={(event) => event.pointerType !== "touch" && setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onPointerDown={press}
      onKeyDown={(event: KeyboardEvent) => (event.key === "Enter" || event.key === " ") && press()}
      onFocus={(event: FocusEvent) => setFocused(event.target.matches(":focus-visible"))}
      onBlur={(event: FocusEvent) => !event.currentTarget.contains(event.relatedTarget) && setFocused(false)}
      onClick={(event: MouseEvent) => {
        if (!(event.target as Element).closest("a, button")) pick();
      }}
    >
      <div className="relative flex grow flex-col" style={{ marginTop: strip ? `calc(66cqw + ${16 + offset}px)` : "calc(62cqw + 12px)" }}>
        {strip ? null : (
          <div aria-hidden="true">
            <span className="absolute top-[-41cqw] left-0 h-[14cqw] w-[44%] rounded-t-2xl bg-(--pk-back)" />
            <span className="absolute inset-x-0 top-[-32cqw] bottom-0 rounded-3xl rounded-tl-none bg-(--pk-back)" />
          </div>
        )}

        <div aria-hidden="true" className={cn("pointer-events-none absolute inset-x-0 top-[calc(-62cqw-44px)] bottom-0 isolate overflow-hidden", !strip && "rounded-b-3xl")}>
          <div className="absolute inset-x-0 top-[calc(62cqw+44px)] [@media(hover:none)]:-translate-y-2.5">
            {objects.map((object, i) => {
              const config = typeof object === "string" ? { kind: object } : object;
              const Art = DRAWINGS[config.kind];
              const place = places[i];
              return (
                <motion.div
                  key={i}
                  className="absolute"
                  style={{ left: `${place.left}%`, top: `${-place.top}cqw`, width: `${place.width}%`, zIndex: place.z }}
                  initial={false}
                  animate={{ y: cheering ? "115%" : "0%" }}
                  transition={reduceMotion ? STILL : { duration: cheering ? duration.base : duration.slow, ease: ease.inOut, delay: i * stagger.tight }}
                >
                  <motion.div
                    initial={false}
                    animate={{ y: active ? -RISE[i] : 0, rotate: place.rotate + (active ? TURN[i] : 0) }}
                    transition={reduceMotion ? STILL : { ...spring.bouncy, delay: active ? i * stagger.base : 0 }}
                  >
                    <Art color={config.color} accent={config.accent} />
                  </motion.div>
                </motion.div>
              );
            })}
          </div>
        </div>

        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute top-[-15.6cqw] left-[24%] w-[52%]"
          initial={false}
          animate={{ y: active ? -10 : 0 }}
          transition={reduceMotion ? STILL : spring.smooth}
          onAnimationComplete={onEyesMoved}
        >
          <PocketEyes name={item.id} rim="var(--pk-back)" shut={pressed} smiling={cheering} wide={active} className="w-full" />
        </motion.div>

        <motion.div
          className={cn("relative flex grow flex-col rounded-t-3xl bg-(--pk-face) px-[max(14px,7cqw)] pt-5 pb-5 text-(--pk-ink)", strip ? "min-h-40" : "rounded-b-3xl")}
          initial={false}
          animate={{ y: pressed ? 4 : 0 }}
          transition={reduceMotion ? STILL : spring.snappy}
        >
          <h3 id={headingId} className={cn("font-sans font-extrabold tracking-tight", strip ? "text-[22px] leading-7" : "text-lg leading-6")}>
            {selectable && !actionPicks ? (
              <button
                type="button"
                aria-pressed={selected}
                onClick={pick}
                className="relative cursor-pointer rounded-sm text-left outline-none before:absolute before:-inset-x-2 before:-inset-y-2.5 focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-(--pk-ink)"
              >
                {item.name}
              </button>
            ) : (
              item.name
            )}
          </h3>
          {item.value ? (
            <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
              <span className="text-[40px] leading-11 font-extrabold tracking-tight tabular-nums">{item.value}</span>
              {item.note ? <span className="text-sm font-medium">{item.note}</span> : null}
            </p>
          ) : item.note ? (
            <p className="mt-1.5 text-sm leading-5 font-medium">{item.note}</p>
          ) : null}
          {item.features?.length ? (
            <ul className="mt-3 space-y-1.5 text-sm leading-5 font-medium">
              {item.features.slice(0, 3).map((feature) => (
                <li key={feature}>{feature}</li>
              ))}
            </ul>
          ) : null}
          {action ? (
            <div className="mt-auto">
              {action.href !== undefined ? (
                <a href={action.href} onClick={action.onClick} className={actionClass}>
                  {action.label}
                </a>
              ) : (
                <button
                  type="button"
                  aria-pressed={actionPicks ? selected : undefined}
                  onClick={() => {
                    action.onClick?.();
                    pick();
                  }}
                  className={cn(actionClass, "cursor-pointer")}
                >
                  {action.label}
                </button>
              )}
            </div>
          ) : null}
          {selected ? (
            <span aria-hidden="true" className="absolute top-3 right-3 grid size-7 place-items-center rounded-full bg-[#0f1c3f] text-white">
              <Check className="size-4" strokeWidth={3} />
            </span>
          ) : null}
        </motion.div>
      </div>
    </article>
  );
}

/** Pocket-shaped cards with things sticking out of the top and a pair of eyes looking over the edge. */
export function PeekPocketCards({ items = PLANS, layout = "cards", gaze = true, selectedId, defaultSelectedId, onSelect, className }: PeekPocketCardsProps) {
  const [innerId, setInnerId] = useState(defaultSelectedId ?? null);
  const hostRef = useRef<HTMLDivElement>(null);
  const gazeRef = useRef<ReturnType<typeof createGaze> | null>(null);
  const strip = layout === "strip";
  const selectable = onSelect !== undefined || selectedId !== undefined || defaultSelectedId !== undefined;
  const current = selectedId !== undefined ? selectedId : innerId;
  const ids = JSON.stringify(items.map((item) => item.id));
  const focusable = selectable || items.some((item) => item.action);

  useEffect(() => {
    const host = hostRef.current;
    if (!gaze || !host) return;
    const pairs = new Map<string, Element>();
    const eyes = Array.from(host.querySelectorAll<SVGSVGElement>("[data-eyes]")).flatMap((svg) => {
      const group = svg.dataset.eyes ?? "";
      pairs.set(group, svg);
      return Array.from(svg.querySelectorAll<SVGGElement>("[data-pupil]"), (pupil) => ({
        pupil,
        origin: pupil.closest("[data-eye]")?.querySelector("[data-sclera]") ?? svg,
        group,
      }));
    });
    const instance = createGaze({
      host,
      eyes,
      maxOffset: 15,
      seed: "peek-pocket",
      onLid: (group, closed) => pairs.get(group)?.toggleAttribute("data-blink", closed),
    });
    gazeRef.current = instance;
    return () => {
      instance.dispose();
      gazeRef.current = null;
    };
  }, [gaze, ids, strip]);

  const refresh = () => gazeRef.current?.refresh();

  return (
    <div ref={hostRef} className={cn("@container w-full", className)}>
      <div
        tabIndex={strip && !focusable ? 0 : undefined}
        className={
          strip
            ? "flex snap-x snap-mandatory overflow-x-auto overflow-y-hidden rounded-3xl outline-none focus-visible:ring-2 focus-visible:ring-ring [scrollbar-width:none]"
            : "grid grid-cols-1 gap-x-4 gap-y-6 @[640px]:grid-cols-[repeat(var(--pk-cols),minmax(0,1fr))]"
        }
        style={strip ? undefined : ({ "--pk-cols": Math.min(4, Math.max(1, items.length)) } as CSSProperties)}
      >
        {items.map((item, i) => (
          <PocketCard
            key={item.id}
            item={item}
            strip={strip}
            offset={strip ? OFFSETS[i % OFFSETS.length] : 0}
            selectable={selectable}
            selected={selectable && current === item.id}
            onPick={() => {
              setInnerId(item.id);
              onSelect?.(item.id);
            }}
            onEyesMoved={refresh}
          />
        ))}
      </div>
    </div>
  );
}
