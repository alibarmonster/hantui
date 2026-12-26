"use client";

import { ChevronLeft, ChevronRight, Shuffle, TriangleAlert } from "lucide-react";
import { RadioGroup as RadioGroupPrimitive } from "radix-ui";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode, type RefObject } from "react";
import { createGaze, type GazeEye } from "@/lib/gaze";
import { ease } from "@/lib/motion";
import { STACK_LAYOUT, STACK_MATERIALS, STACK_PALETTE, smearedPart, stackPart, type StackMaterial, type StackPart, type StackSlot } from "@/lib/paper-cast/stack-figure";
import { createRandom, type Random } from "@/lib/random";
import { subscribeBoil, type TornPaths } from "@/lib/torn-paper";
import { cn } from "@/lib/utils";

/** One choice inside a slot. */
export interface StackSwapOption {
  /** Value reported when this option is chosen. Unique inside its slot. */
  id: string;
  /** Visible name of the option. */
  label: string;
  /**
   * How the block looks. One of the built-in materials (`crate`, `button`, `spring`, `tuft`), or your
   * own SVG elements drawn in a `0 0 200 H` box (H is 112 for the top slot, 78 for the middle and 102
   * for the base), with the block 120 wide from x 40 to 160. Without it the built-in materials are
   * handed out by position.
   */
  part?: ReactNode;
  /** Prevents choosing this option. */
  disabled?: boolean;
}

/** One level of the figure and the choices it offers. */
export interface StackSwapSlot {
  /** Key of this slot in the value record. */
  id: string;
  /** Visible name of the radio group. */
  label: string;
  /** The choices, ideally three or four. */
  options: readonly StackSwapOption[];
}

/** The chosen option id of every slot, keyed by slot id. */
export type StackSwapValue = Record<string, string>;

/** Colors that can be replaced: the card ground and the paper colors the figure is cut from. */
export type StackSwapPalette = Partial<Record<keyof typeof STACK_PALETTE, string>>;

export interface StackSwapFigureProps {
  /** Up to three slots, drawn as the head, the middle and the base in this order. @default a Model, Memory, Tools builder */
  slots?: readonly StackSwapSlot[];
  /** Controlled choice for every slot. A missing or unknown id shows the slot's first enabled option. */
  value?: StackSwapValue;
  /** Initial choice when uncontrolled. */
  defaultValue?: StackSwapValue;
  /** Called with the whole record after a choice changes. */
  onValueChange?: (value: StackSwapValue) => void;
  /** Return a short message for a mix that does not work, or null. The figure shakes its head and the message is shown and announced. */
  invalid?: (value: StackSwapValue) => string | null;
  /** Replaces any of the card and paper colors. */
  palette?: StackSwapPalette;
  /** Shows the Shuffle button, which changes every slot from the bottom up. @default true */
  shuffle?: boolean;
  /** Seeds the order of shuffles. @default 279 */
  seed?: string | number;
  /** Accessible name of the whole builder. @default "Figure builder" */
  label?: string;
  /** Classes for the card. */
  className?: string;
}

const DEFAULT_SLOTS: readonly StackSwapSlot[] = [
  {
    id: "model",
    label: "Model",
    options: [
      { id: "quick", label: "Quick", part: "spring" },
      { id: "steady", label: "Steady", part: "crate" },
      { id: "deep", label: "Deep", part: "tuft" },
      { id: "tiny", label: "Tiny", part: "button" },
    ],
  },
  {
    id: "memory",
    label: "Memory",
    options: [
      { id: "short", label: "Short", part: "button" },
      { id: "long", label: "Long", part: "crate" },
      { id: "shared", label: "Shared", part: "tuft" },
      { id: "none", label: "None", part: "spring" },
    ],
  },
  {
    id: "tools",
    label: "Tools",
    options: [
      { id: "web", label: "Web", part: "crate" },
      { id: "files", label: "Files", part: "button" },
      { id: "code", label: "Code", part: "spring" },
      { id: "chat", label: "Chat", part: "tuft" },
    ],
  },
];

const POSITIONS: readonly StackSlot[] = ["top", "middle", "base"];
/** The whole swap, in milliseconds. */
const SWAP_MS = 520;
/** How long after the block below it a block starts when shuffling. */
const SHUFFLE_STEP_MS = 130;
/** Sideways travel needed before a drag counts as a change, in CSS pixels. */
const SWIPE_PX = 36;

const VIEW = { x: -20, y: -36, w: 240, h: 316 } as const;
/** Center of each block's face in figure units: where its arrows sit and where it turns. */
const CENTERS = [
  { x: 100, y: 80 },
  { x: 100, y: 43 },
  { x: 100, y: 46 },
] as const;
/** Figure rows that react to a swipe, one per slot. */
const SWIPE_ROWS = [
  { top: 0, bottom: 116 },
  { top: 116, bottom: 182 },
  { top: 182, bottom: STACK_LAYOUT.height },
] as const;

interface Move {
  /** 1 when the old block leaves to the right. */
  dir: 1 | -1;
  /** Wait before this slot starts, for shuffles. */
  delay: number;
  /** Where a dragged block was let go, in figure units. */
  from: number;
}

interface Hint extends Move {
  to: string;
}

const round2 = (value: number) => Math.round(value * 100) / 100;
const curve = (points: readonly number[]) => `cubic-bezier(${points.join(", ")})`;
const isMaterial = (part: ReactNode): part is StackMaterial => typeof part === "string" && (STACK_MATERIALS as readonly string[]).includes(part);
const isCustom = (part: ReactNode) => part !== undefined && part !== null && typeof part !== "boolean" && !isMaterial(part);
const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function selectedId(slot: StackSwapSlot, value: StackSwapValue | undefined): string {
  const wanted = value?.[slot.id];
  if (slot.options.some((o) => o.id === wanted)) return wanted as string;
  return (slot.options.find((o) => !o.disabled) ?? slot.options[0])?.id ?? "";
}

/** The next enabled option in a direction, wrapping around. */
function neighbor(slot: StackSwapSlot, current: string, dir: 1 | -1): string | null {
  const n = slot.options.length;
  const start = slot.options.findIndex((o) => o.id === current);
  for (let k = 1; k < n; k++) {
    const option = slot.options[(((start + dir * k) % n) + n) % n];
    if (!option.disabled) return option.id;
  }
  return null;
}

type Register = (element: SVGPathElement, d: TornPaths) => () => void;

function Layers({ part, register }: { part: StackPart; register: Register }) {
  const layer = (item: StackPart["layers"][number]) => (
    <path key={item.id} ref={(element) => (element ? register(element, item.d) : undefined)} d={item.d[0]} fill={`var(--stack-${item.role})`} />
  );
  const first = part.layers.findIndex((l) => l.eye !== undefined);
  if (first < 0) return <>{part.layers.map(layer)}</>;
  // Pupils move as one group per eye; whatever was drawn after them stays on top.
  const after = part.layers.slice(first).filter((l) => l.eye === undefined);
  return (
    <>
      {part.layers.slice(0, first).map(layer)}
      {part.eyes.map((eye, index) => (
        <g key={index}>
          <circle cx={eye.x} cy={eye.y} r={1} fill="none" data-eye-origin="" />
          <g data-pupil="" data-travel={eye.travel}>
            {part.layers.filter((l) => l.eye === index).map(layer)}
          </g>
        </g>
      ))}
      {after.map(layer)}
    </>
  );
}

interface ArtProps {
  position: number;
  option: StackSwapOption;
  index: number;
  /** Set to draw the one in-between frame of a block travelling that way. */
  smear?: 1 | -1;
  register: Register;
}

function PartArt({ position, option, index, smear, register }: ArtProps) {
  const slot = POSITIONS[position];
  const custom = isCustom(option.part);
  const material = isMaterial(option.part) ? option.part : STACK_MATERIALS[Math.max(index, 0) % STACK_MATERIALS.length];
  const part = useMemo(
    () => (custom ? null : smear ? smearedPart(slot, material, smear) : stackPart(slot, material)),
    [custom, slot, material, smear],
  );
  return part ? <Layers part={part} register={register} /> : <>{option.part}</>;
}

interface SlotArtProps {
  position: number;
  slot: StackSwapSlot;
  selected: string;
  hint: Hint | undefined;
  /** The group that carries the blocks above this one. */
  lift: RefObject<SVGGElement | null> | null;
  drag: (element: SVGGElement | null) => void;
  register: Register;
}

/**
 * One block of the figure. The chosen block is always in the tree and rests visible; the old one is a
 * passing ghost that rests invisible. Animations only borrow their positions, so cancelling one at
 * any moment leaves exactly one block in the slot.
 */
function SlotArt({ position, slot, selected, hint, lift, drag, register }: SlotArtProps) {
  const [swap, setSwap] = useState<{ current: string; previous: string | null; n: number } & Move>({
    current: selected,
    previous: null,
    n: 0,
    dir: 1,
    delay: 0,
    from: 0,
  });
  const indexOf = (id: string) => slot.options.findIndex((o) => o.id === id);
  if (swap.current !== selected) {
    const move: Move = hint?.to === selected ? hint : { dir: indexOf(selected) >= indexOf(swap.current) ? 1 : -1, delay: 0, from: 0 };
    setSwap({ current: selected, previous: swap.current, n: swap.n + 1, dir: move.dir, delay: move.delay, from: move.from });
  }

  const mover = useRef<SVGGElement>(null);
  const ghost = useRef<SVGGElement>(null);
  const clean = useRef<SVGGElement>(null);
  const smeared = useRef<SVGGElement>(null);
  const { n, dir, delay, from } = swap;

  useLayoutEffect(() => {
    if (!n) return;
    const reduced = prefersReducedMotion();
    const timing: KeyframeAnimationOptions = { duration: SWAP_MS, delay, fill: "backwards" };
    const animations: Animation[] = [];
    const play = (element: SVGGElement | null | undefined, frames: Keyframe[]) => {
      if (!element) return undefined;
      const animation = element.animate(frames, timing);
      animations.push(animation);
      return animation;
    };
    const out = curve(ease.out);
    const at = (x: number, turn = 0) => `translateX(${x}px) rotate(${turn}deg)`;
    let leaving: Animation | undefined;
    if (reduced) {
      play(mover.current, [{ opacity: 0 }, { opacity: 1 }]);
      leaving = play(ghost.current, [{ opacity: 1 }, { opacity: 0 }]);
    } else {
      const away = dir * 250;
      play(mover.current, [
        { offset: 0, opacity: 0, transform: at(-dir * 230), easing: "step-end" },
        { offset: 0.36, opacity: 1, transform: at(-dir * 120, -dir * 3), easing: curve(ease.inOut) },
        { offset: 0.56, opacity: 1, transform: at(dir * 10, dir * 5), easing: out },
        { offset: 0.71, opacity: 1, transform: at(-dir * 5, -dir * 3), easing: out },
        { offset: 0.86, opacity: 1, transform: at(dir * 2, dir * 1.5), easing: out },
        { offset: 1, opacity: 1, transform: at(0) },
      ]);
      leaving = play(ghost.current, [
        { offset: 0, opacity: 1, transform: at(from) },
        { offset: 0.14, opacity: 1, transform: at(from - dir * 6, -dir * 3), easing: curve(ease.inOut) },
        { offset: 0.42, opacity: 1, transform: at(away, dir * 16), easing: "step-end" },
        { offset: 0.43, opacity: 0, transform: at(away, dir * 16) },
        { offset: 1, opacity: 0, transform: at(away, dir * 16) },
      ]);
      play(clean.current, [
        { offset: 0, opacity: 1, easing: "step-end" },
        { offset: 0.36, opacity: 0, easing: "step-end" },
        { offset: 0.55, opacity: 1 },
        { offset: 1, opacity: 1 },
      ]);
      play(smeared.current, [
        { offset: 0, opacity: 0, easing: "step-end" },
        { offset: 0.36, opacity: 1, easing: "step-end" },
        { offset: 0.55, opacity: 0 },
        { offset: 1, opacity: 0 },
      ]);
      play(lift?.current, [
        { offset: 0, transform: "translateY(0px)", easing: out },
        { offset: 0.2, transform: "translateY(-24px)" },
        { offset: 0.55, transform: "translateY(-24px)", easing: curve(ease.inOut) },
        { offset: 0.72, transform: "translateY(3px)", easing: out },
        { offset: 0.85, transform: "translateY(-4px)", easing: out },
        { offset: 1, transform: "translateY(0px)" },
      ]);
    }
    leaving?.finished.then(
      () => setSwap((s) => (s.n === n ? { ...s, previous: null } : s)),
      () => {},
    );
    return () => animations.forEach((animation) => animation.cancel());
  }, [n, dir, delay, from, lift]);

  const option = slot.options[indexOf(swap.current)];
  const previous = swap.previous === null ? undefined : slot.options[indexOf(swap.previous)];
  const center = CENTERS[position];
  const origin: CSSProperties = { transformOrigin: `${center.x}px ${center.y}px` };

  return (
    <g transform={`translate(0 ${STACK_LAYOUT.slots[POSITIONS[position]].y})`}>
      {previous ? (
        <g key={`ghost-${n}`} ref={ghost} style={{ ...origin, opacity: 0 }}>
          <PartArt position={position} option={previous} index={indexOf(previous.id)} register={register} />
        </g>
      ) : null}
      <g ref={drag}>
        <g ref={mover} style={origin}>
          {option ? (
            <g key={option.id} ref={clean} data-current="">
              <PartArt position={position} option={option} index={indexOf(option.id)} register={register} />
            </g>
          ) : null}
          {option && previous && !isCustom(option.part) ? (
            <g key={`smear-${n}`} ref={smeared} style={{ opacity: 0 }}>
              <PartArt position={position} option={option} index={indexOf(option.id)} smear={dir} register={register} />
            </g>
          ) : null}
        </g>
      </g>
    </g>
  );
}

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-(--stack-paper) focus-visible:ring-offset-2 focus-visible:ring-offset-(--stack-ground)";
const EDGE = "border border-[color-mix(in_srgb,var(--stack-paper)_40%,transparent)]";

/**
 * A configurator as a little stacked paper creature: the head, the middle and the base are three
 * choices, and swapping one knocks the old block out sideways while the new one slams in.
 */
export function StackSwapFigure({
  slots = DEFAULT_SLOTS,
  value,
  defaultValue,
  onValueChange,
  invalid,
  palette,
  shuffle = true,
  seed = 279,
  label = "Figure builder",
  className,
}: StackSwapFigureProps) {
  const id = useId();
  const [inner, setInner] = useState<StackSwapValue>(defaultValue ?? {});
  const [hints, setHints] = useState<Record<string, Hint>>({});
  const [shuffled, setShuffled] = useState("");
  const drawn = slots.slice(0, 3);
  const given = value ?? inner;
  const selected: StackSwapValue = Object.fromEntries(drawn.map((slot) => [slot.id, selectedId(slot, given)]));
  const signature = drawn.map((slot) => `${slot.id}:${selected[slot.id]}`).join("|");
  const message = invalid?.(selected) ?? null;
  const describe = (record: StackSwapValue) =>
    drawn.map((slot) => `${slot.label}: ${slot.options.find((o) => o.id === record[slot.id])?.label ?? "none"}`).join(", ");

  const svg = useRef<SVGSVGElement>(null);
  const liftMiddle = useRef<SVGGElement>(null);
  const liftBase = useRef<SVGGElement>(null);
  const head = useRef<SVGGElement>(null);
  const drags = useRef<(SVGGElement | null)[]>([]);
  const paths = useRef(new Map<SVGPathElement, TornPaths>());
  const press = useRef<{ position: number; id: number; x: number; scale: number } | null>(null);
  const random = useRef<Random | null>(null);
  const shaken = useRef(signature);
  const shake = useRef<Animation | null>(null);

  const register: Register = (element, d) => {
    paths.current.set(element, d);
    return () => {
      paths.current.delete(element);
    };
  };

  const commit = (changes: Record<string, Hint>) => {
    const next = { ...selected };
    for (const [slotId, hint] of Object.entries(changes)) next[slotId] = hint.to;
    setHints(changes);
    if (value === undefined) setInner(next);
    onValueChange?.(next);
    return next;
  };

  const choose = (slot: StackSwapSlot, to: string | null, dir: 1 | -1, from = 0) => {
    if (to === null || to === selected[slot.id]) return;
    setShuffled("");
    commit({ [slot.id]: { to, dir, delay: 0, from } });
  };

  const shuffleAll = () => {
    random.current ??= createRandom(seed);
    const changes: Record<string, Hint> = {};
    for (let i = drawn.length - 1; i >= 0; i--) {
      const slot = drawn[i];
      const others = slot.options.filter((o) => !o.disabled && o.id !== selected[slot.id]);
      if (!others.length) continue;
      changes[slot.id] = {
        to: random.current.pick(others).id,
        dir: random.current.chance(0.5) ? 1 : -1,
        delay: (drawn.length - 1 - i) * SHUFFLE_STEP_MS,
        from: 0,
      };
    }
    if (!Object.keys(changes).length) return;
    setShuffled(`Shuffled. ${describe(commit(changes))}`);
  };

  // The head shakes once the new blocks have landed.
  useEffect(() => {
    if (shaken.current === signature) return;
    shaken.current = signature;
    shake.current?.cancel();
    if (!message || !head.current || prefersReducedMotion()) return;
    const wait = Math.max(0, ...Object.values(hints).map((h) => h.delay));
    const turn = (x: number, deg: number) => ({ transform: `translateX(${x}px) rotate(${deg}deg)` });
    shake.current = head.current.animate([turn(0, 0), turn(-12, -6), turn(12, 6), turn(-9, -4), turn(8, 4), turn(0, 0)], {
      duration: SWAP_MS,
      delay: wait + SWAP_MS,
      easing: curve(ease.inOut),
    });
  }, [signature, message, hints]);

  useEffect(() => () => shake.current?.cancel(), []);

  // Eyes follow the pointer; a new gaze for every new set of blocks.
  useEffect(() => {
    const host = svg.current;
    if (!host) return;
    const eyes: GazeEye[] = Array.from(host.querySelectorAll<SVGGElement>("[data-current] [data-pupil]"), (pupil) => ({
      pupil,
      origin: pupil.parentElement?.querySelector("[data-eye-origin]") ?? undefined,
      maxOffset: Number(pupil.dataset.travel),
      group: "figure",
    }));
    const gaze = createGaze({ host, eyes, maxOffset: 3, seed: "stack-swap" });
    // Measure again once the blocks have come to rest.
    const settled = window.setTimeout(gaze.refresh, SWAP_MS + SHUFFLE_STEP_MS * 2 + 40);
    return () => {
      window.clearTimeout(settled);
      gaze.dispose();
    };
  }, [signature]);

  // The 8 fps boil, only while the figure is on screen.
  useEffect(() => {
    const host = svg.current;
    if (!host) return;
    const drawings = paths.current;
    let leave: (() => void) | undefined;
    const observer = new IntersectionObserver((entries) => {
      const visible = entries[entries.length - 1]?.isIntersecting;
      if (visible && !leave) {
        leave = subscribeBoil((tick) => drawings.forEach((d, element) => element.setAttribute("d", d[tick % 3])));
      } else if (!visible) {
        leave?.();
        leave = undefined;
      }
    });
    observer.observe(host);
    return () => {
      observer.disconnect();
      leave?.();
    };
  }, []);

  const release = (slot: StackSwapSlot, event: PointerEvent, commitDrag: boolean) => {
    const start = press.current;
    if (!start || start.id !== event.pointerId) return;
    press.current = null;
    const element = drags.current[start.position];
    const dx = event.clientX - start.x;
    const passed = commitDrag && Math.abs(dx) >= SWIPE_PX;
    const dir = dx > 0 ? 1 : -1;
    const to = passed ? neighbor(slot, selected[slot.id], dir) : null;
    if (element) {
      element.style.transition = to === null ? "transform 180ms ease-out" : "none";
      element.style.transform = "";
    }
    if (to !== null) choose(slot, to, dir, round2(dx * start.scale));
  };

  const block = (position: number) =>
    drawn[position] ? (
      <SlotArt
        position={position}
        slot={drawn[position]}
        selected={selected[drawn[position].id]}
        hint={hints[drawn[position].id]}
        lift={position === 2 ? liftBase : position === 1 ? liftMiddle : null}
        drag={(element) => {
          drags.current[position] = element;
        }}
        register={register}
      />
    ) : null;

  const colors = { ...STACK_PALETTE, ...palette };
  const style = Object.fromEntries(Object.entries(colors).map(([role, color]) => [`--stack-${role}`, color])) as CSSProperties;

  return (
    <div
      role="group"
      aria-label={label}
      style={style}
      className={cn("@container w-full overflow-hidden rounded-3xl bg-(--stack-ground) p-3 text-(--stack-paper) sm:p-6", className)}
    >
      <div className="grid items-center gap-5 @xl:grid-cols-2 @xl:gap-8">
        <div className="relative mx-auto w-full max-w-[380px] px-11">
          <div className="relative">
            <svg ref={svg} viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`} aria-hidden="true" focusable="false" className="block w-full overflow-visible">
              <ellipse cx="100" cy={STACK_LAYOUT.height} rx="78" ry="5" fill="var(--stack-ink)" opacity="0.28" />
              {block(2)}
              <g ref={liftBase}>
                {block(1)}
                <g ref={liftMiddle}>
                  <g ref={head} style={{ transformOrigin: "100px 104px" }}>
                    {block(0)}
                  </g>
                </g>
              </g>
            </svg>
            {drawn.map((slot, position) => (
              <div
                key={slot.id}
                aria-hidden="true"
                className="absolute inset-x-0 cursor-grab touch-pan-y select-none active:cursor-grabbing"
                style={{
                  top: `${round2(((SWIPE_ROWS[position].top - VIEW.y) / VIEW.h) * 100)}%`,
                  height: `${round2(((SWIPE_ROWS[position].bottom - SWIPE_ROWS[position].top) / VIEW.h) * 100)}%`,
                }}
                onPointerDown={(event) => {
                  if (event.button !== 0 || press.current) return;
                  const width = svg.current?.getBoundingClientRect().width || VIEW.w;
                  press.current = { position, id: event.pointerId, x: event.clientX, scale: VIEW.w / width };
                  event.currentTarget.setPointerCapture(event.pointerId);
                }}
                onPointerMove={(event) => {
                  const start = press.current;
                  const element = drags.current[position];
                  if (!start || start.id !== event.pointerId || !element) return;
                  element.style.transition = "none";
                  element.style.transform = `translateX(${round2((event.clientX - start.x) * start.scale)}px)`;
                }}
                onPointerUp={(event) => release(slot, event, true)}
                onPointerCancel={(event) => release(slot, event, false)}
              />
            ))}
          </div>
          {drawn.map((slot, position) => {
            const single = slot.options.filter((o) => !o.disabled).length < 2;
            const top = round2(((STACK_LAYOUT.slots[POSITIONS[position]].y + CENTERS[position].y - VIEW.y) / VIEW.h) * 100);
            return ([-1, 1] as const).map((dir) => {
              const Icon = dir < 0 ? ChevronLeft : ChevronRight;
              return (
                <button
                  key={`${slot.id}${dir}`}
                  type="button"
                  disabled={single}
                  aria-label={`${dir < 0 ? "Previous" : "Next"} ${slot.label}`}
                  onClick={() => choose(slot, neighbor(slot, selected[slot.id], dir), dir)}
                  style={{ top: `${top}%` }}
                  className={cn(
                    "absolute z-10 flex size-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full transition-[scale,background-color] hover:bg-[color-mix(in_srgb,var(--stack-paper)_14%,transparent)] active:scale-95 disabled:cursor-default disabled:opacity-35",
                    EDGE,
                    FOCUS,
                    dir < 0 ? "left-0" : "right-0",
                  )}
                >
                  <Icon aria-hidden="true" className="size-5" />
                </button>
              );
            });
          })}
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          {drawn.map((slot) => (
            <div key={slot.id}>
              <p id={`${id}-${slot.id}`} className="mb-2 font-mono text-xs tracking-[0.14em] uppercase">
                {slot.label}
              </p>
              <RadioGroupPrimitive.Root
                aria-labelledby={`${id}-${slot.id}`}
                orientation="horizontal"
                value={selected[slot.id]}
                onValueChange={(next) => {
                  const index = (key: string) => slot.options.findIndex((o) => o.id === key);
                  choose(slot, next, index(next) > index(selected[slot.id]) ? 1 : -1);
                }}
                className="flex flex-wrap gap-2"
              >
                {slot.options.map((option) => (
                  <RadioGroupPrimitive.Item
                    key={option.id}
                    value={option.id}
                    disabled={option.disabled}
                    className={cn(
                      "min-h-11 min-w-11 cursor-pointer rounded-full px-4 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:line-through disabled:opacity-45",
                      "data-[state=checked]:border-(--stack-paper) data-[state=checked]:bg-(--stack-paper) data-[state=checked]:text-(--stack-ink)",
                      EDGE,
                      FOCUS,
                    )}
                  >
                    {option.label}
                  </RadioGroupPrimitive.Item>
                ))}
              </RadioGroupPrimitive.Root>
            </div>
          ))}

          <div className="border-t border-[color-mix(in_srgb,var(--stack-paper)_25%,transparent)] pt-4">
            <p className="text-sm leading-relaxed">{describe(selected)}</p>
            <p role="status" className={cn("flex items-start gap-2 text-sm font-medium", message && "mt-2")}>
              {message ? (
                <>
                  <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-(--stack-sun)" />
                  <span>{message}</span>
                </>
              ) : null}
            </p>
            <p aria-live="polite" className="sr-only">
              {shuffled}
            </p>
            {shuffle ? (
              <button
                type="button"
                onClick={shuffleAll}
                className={cn(
                  "mt-3 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-(--stack-sun) px-5 text-sm font-semibold text-(--stack-ink) transition-[scale] active:scale-95",
                  FOCUS,
                )}
              >
                <Shuffle aria-hidden="true" className="size-4" />
                Shuffle
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
