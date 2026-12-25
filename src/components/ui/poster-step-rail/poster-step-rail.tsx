"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode, type SVGProps } from "react";
import { animate, cubicBezier, motion, useInView, useMotionValue, useReducedMotion, useTransform, type MotionValue } from "motion/react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";

export interface RailPoster {
  /** Stable id, used for keys. */
  id: string;
  /** Short caption at the bottom left of the poster. */
  caption: ReactNode;
  /**
   * The drawing. It covers the whole poster, so keep it in the upper 60%. Fill shapes with
   * `var(--psr-bg)` or `var(--psr-accent)`, draw in `currentColor`, and give the flat shape behind
   * the figure `data-poster-shape` so it shifts on hover.
   */
  art: ReactNode;
  /** Flat poster color. */
  background: string;
  /** Second flat color. */
  accent: string;
  /** Makes the whole poster a link. */
  href?: string;
}

export interface PosterStepRailProps {
  /** The headline that stays still. @default a three-line headline */
  title?: ReactNode;
  /** Brand mark above the headline. @default the Fernwick mark */
  brand?: ReactNode;
  /** Posters, in loop order. @default three illustrated posters */
  posters?: RailPoster[];
  /** Controlled index of the leading poster. */
  index?: number;
  /** Leading poster at first when uncontrolled. @default 0 */
  defaultIndex?: number;
  /** Called when the leading poster changes. */
  onIndexChange?: (index: number) => void;
  /** Milliseconds from the start of one step to the start of the next. @default 2000 */
  interval?: number;
  /** Step on a timer while in view. Off under reduced motion and on narrow layouts. @default true */
  autoplay?: boolean;
  /** Accessible name of the carousel. @default "Posters" */
  label?: string;
  /** Classes for the root element. */
  className?: string;
}

/** Seconds one poster travels, and how long each poster waits after the one ahead of it. */
const TRAVEL = 0.9;
const DELAY = 0.06;
const RANKS = 3;
const STEP_TIME = TRAVEL + DELAY * RANKS;
/** Poster width and resting gap, in container width units. */
const WIDTH = 30;
const GAP = 2.7;
const STEP = WIDTH + GAP;

const travelEase = cubicBezier(...ease.inOut);
const mod = (value: number, n: number) => ((value % n) + n) % n;
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
/** A slot's place on the rail when the rail rests at `base`: -1 is just off the left edge. */
const placeOf = (slot: number, base: number, slots: number) => mod(slot - base + 1, slots) - 1;

/**
 * The whole choreography: where a slot sits, in steps from the rail's left edge, at `progress`.
 * The gap that opens mid-step comes only from each place starting `DELAY` after the one before.
 */
function stepped(slot: number, progress: number, slots: number) {
  const base = Math.floor(progress);
  const place = placeOf(slot, base, slots);
  const rank = Math.min(RANKS, place + 1);
  return place - travelEase(clamp01(((progress - base) * STEP_TIME - rank * DELAY) / TRAVEL));
}

/** The same rail moved as one rigid strip, for dragging and jumps. */
function rigid(slot: number, progress: number, slots: number) {
  const base = Math.floor(progress);
  return placeOf(slot, base, slots) - (progress - base);
}

interface Rig {
  /** True while a timed single step plays; otherwise the strip moves rigidly. */
  stepping: boolean;
  /** Per-slot offsets left over from interrupting a step, faded out by `give`. */
  carry: number[];
}

export function PosterStepRail({
  title = (
    <>
      Long contracts,
      <br />
      short answers.
      <br />
      <strong className="font-bold">Fernwick reads them.</strong>
    </>
  ),
  brand = <FernwickMark />,
  posters = DEFAULT_POSTERS,
  index,
  defaultIndex = 0,
  onIndexChange,
  interval = 2000,
  autoplay = true,
  label = "Posters",
  className,
}: PosterStepRailProps) {
  const count = posters.length;
  // Enough copies that one poster is always off screen to jump from the left end to the right.
  const slots = count < 2 ? count : count * Math.ceil(4 / count);
  const reduceMotion = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const inView = useInView(rootRef, { amount: 0.3 });

  const [internal, setInternal] = useState(defaultIndex);
  const current = count ? mod(index ?? internal, count) : 0;
  /** The unbounded rest position the rail is at or heading to. */
  const [rest, setRest] = useState(current);
  const [playing, setPlaying] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [compact, setCompact] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  const progress = useMotionValue(rest);
  const give = useMotionValue(0);
  const rig = useRef<Rig>({ stepping: true, carry: [] });
  const target = useRef(rest);
  const heading = useRef(0);
  const drag = useRef({ id: -1, active: false, x: 0, at: 0, lastX: 0, lastT: 0, velocity: 0, moved: false });
  const scrolled = useRef(0);
  const scrollTimer = useRef(0);

  const visual = (slot: number) =>
    rig.current.stepping ? stepped(slot, progress.get(), slots) : rigid(slot, progress.get(), slots) + (rig.current.carry[slot] ?? 0) * give.get();

  /** Switches to the rigid strip without moving anything, easing out whatever was mid-step. */
  const release = () => {
    progress.stop();
    give.stop();
    if (slots < 2) return;
    const seen = Array.from({ length: slots }, (_, slot) => visual(slot));
    // The poster in the leading place decides where the strip is.
    const lead = mod(Math.floor(progress.get()), slots);
    const at = Math.floor(progress.get()) - seen[lead];
    progress.set(at);
    rig.current = { stepping: false, carry: seen.map((value, slot) => value - rigid(slot, at, slots)) };
    give.set(1);
    animate(give, 0, { duration: reduceMotion ? 0 : duration.base, ease: ease.out });
  };

  const moveTo = (next: number, settle = false) => {
    target.current = next;
    setRest(next);
    const from = progress.get();
    if (reduceMotion || compact) {
      progress.stop();
      give.set(0);
      rig.current = { stepping: true, carry: [] };
      progress.set(next);
      return;
    }
    const single = !settle && Number.isInteger(from) && Math.abs(next - from) === 1 && give.get() === 0;
    if (single) {
      rig.current = { stepping: true, carry: [] };
      animate(progress, next, { duration: STEP_TIME, ease: "linear" });
    } else {
      release();
      animate(progress, next, settle ? { duration: duration.slow, ease: ease.out } : { duration: TRAVEL, ease: ease.inOut });
    }
  };

  const select = (next: number) => {
    const to = mod(next, count);
    if (index === undefined) setInternal(to);
    if (to !== current) onIndexChange?.(to);
  };

  /** A step asked for by the timer or by a person. */
  const go = (delta: number, byUser: boolean) => {
    if (count < 2) return;
    const next = mod(current + delta, count);
    heading.current = delta;
    if (byUser) setAnnouncement(`${next + 1} of ${count}`);
    select(next);
  };

  const latest = useRef({ go, moveTo });
  useEffect(() => {
    latest.current = { go, moveTo };
  });

  // Follow the index, taking the shortest way round, or the way the person asked for.
  useEffect(() => {
    if (count < 2 || drag.current.active) return;
    let delta = mod(current - target.current, count);
    if (delta !== 0) {
      const back = delta - count;
      if (heading.current < 0 || (heading.current === 0 && -back < delta)) delta = back;
      latest.current.moveTo(target.current + delta);
    }
    heading.current = 0;
  }, [current, count, rest, dragging]);

  const running = autoplay && playing && !hovered && !focused && !dragging && !hidden && !compact && !reduceMotion && inView && count > 1;
  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => latest.current.go(1, false), Math.max(STEP_TIME * 1000 + 100, interval));
    return () => window.clearTimeout(timer);
  }, [running, interval, rest]);

  useEffect(() => {
    const onVisibility = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const observer = new ResizeObserver(() => setCompact(root.offsetWidth < 672));
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  useEffect(() => () => window.clearTimeout(scrollTimer.current), []);

  // On narrow layouts the rail is a native scroller, so the index drives its scroll position.
  useEffect(() => {
    const rail = railRef.current;
    if (!rail || !compact || scrolled.current === current) return;
    scrolled.current = current;
    const item = rail.children[current] as HTMLElement | undefined;
    const first = rail.children[0] as HTMLElement | undefined;
    if (item && first) rail.scrollTo({ left: item.offsetLeft - first.offsetLeft, behavior: reduceMotion ? "auto" : "smooth" });
  }, [current, compact, reduceMotion]);

  const onScroll = () => {
    if (!compact) return;
    window.clearTimeout(scrollTimer.current);
    scrollTimer.current = window.setTimeout(() => {
      const rail = railRef.current;
      if (!rail) return;
      const items = Array.from(rail.children).slice(0, count) as HTMLElement[];
      const distance = (item: HTMLElement) => Math.abs(item.offsetLeft - items[0].offsetLeft - rail.scrollLeft);
      const nearest = items.reduce((best, item, i) => (distance(item) < distance(items[best]) ? i : best), 0);
      scrolled.current = nearest;
      select(nearest);
    }, 140);
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    drag.current.moved = false;
    if (compact || count < 2 || event.button !== 0) return;
    drag.current = { id: event.pointerId, active: false, x: event.clientX, at: 0, lastX: event.clientX, lastT: event.timeStamp, velocity: 0, moved: false };
  };
  const stepPx = () => ((rootRef.current?.offsetWidth ?? 1) * STEP) / 100;
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (state.id !== event.pointerId) return;
    if (!state.active) {
      if (Math.abs(event.clientX - state.x) < 4) return;
      state.active = true;
      state.moved = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      release();
      state.x = event.clientX;
      state.at = progress.get();
      setDragging(true);
    }
    const dt = Math.max(1, event.timeStamp - state.lastT);
    state.velocity = state.velocity * 0.5 + ((event.clientX - state.lastX) / dt) * 0.5;
    state.lastX = event.clientX;
    state.lastT = event.timeStamp;
    progress.set(state.at - (event.clientX - state.x) / stepPx());
  };
  const onPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (state.id !== event.pointerId) return;
    state.id = -1;
    if (!state.active) return;
    state.active = false;
    setDragging(false);
    // A flick carries on to the poster it was heading for, at most one further.
    const flick = event.timeStamp - state.lastT > 90 ? 0 : Math.max(-1, Math.min(1, (-state.velocity * 180) / stepPx()));
    const next = Math.round(progress.get() + flick);
    moveTo(next, true);
    const to = mod(next, count);
    if (to !== current) setAnnouncement(`${to + 1} of ${count}`);
    select(to);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    // A focused link is about to leave the rail; keep focus inside it.
    if (event.target !== railRef.current && railRef.current?.contains(event.target as Node)) railRef.current.focus({ preventScroll: true });
    go(event.key === "ArrowRight" ? 1 : -1, true);
  };

  const control =
    "grid size-11 cursor-pointer place-items-center rounded-full border border-[#171614]/25 text-[#171614] outline-none transition-[background-color,transform] duration-150 hover:bg-[#171614]/[0.07] focus-visible:ring-2 focus-visible:ring-[#171614] focus-visible:ring-offset-2 focus-visible:ring-offset-[#e9e3d7] active:scale-[0.96] @2xl:size-10";

  return (
    <div ref={rootRef} className={cn("@container w-full", className)}>
      <section
        aria-roledescription="carousel"
        aria-label={label}
        onPointerEnter={(event) => event.pointerType === "mouse" && setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        // Only keyboard focus pauses: a mouse click on Play must not leave the rail stuck.
        onFocus={(event) => setFocused(event.target.matches(":focus-visible"))}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
        }}
        onKeyDown={onKeyDown}
        className="relative flex flex-col overflow-clip bg-[#e9e3d7] py-6 text-[#171614] @2xl:block @2xl:aspect-video @2xl:py-0"
      >
        <div className="contents @2xl:absolute @2xl:inset-y-0 @2xl:left-0 @2xl:flex @2xl:w-[40cqw] @2xl:flex-col @2xl:items-start @2xl:pt-[7cqw] @2xl:pb-[8.1cqw] @2xl:pl-[5cqw]">
          <div className="px-5 text-lg leading-none @2xl:px-0 @2xl:text-[2.6cqw]">{brand}</div>
          <h2 className="mt-8 px-5 text-[clamp(1.5rem,7.4cqw,2.25rem)] leading-[1.1] font-normal tracking-[-0.02em] text-balance @2xl:mt-auto @2xl:px-0 @2xl:text-[3.05cqw]">{title}</h2>
          {count > 1 ? (
            <div className="mt-4 flex gap-2 px-5 @2xl:mt-[2.4cqw] @2xl:px-0">
              <button type="button" aria-label="Previous poster" onClick={() => go(-1, true)} className={control}>
                <ChevronLeft aria-hidden="true" className="size-4.5" />
              </button>
              <button type="button" aria-label="Next poster" onClick={() => go(1, true)} className={control}>
                <ChevronRight aria-hidden="true" className="size-4.5" />
              </button>
              {autoplay ? (
                <button type="button" aria-label={playing ? "Pause autoplay" : "Play autoplay"} onClick={() => setPlaying((value) => !value)} className={cn(control, "@max-2xl:hidden motion-reduce:hidden")}>
                  {playing ? <Pause aria-hidden="true" className="size-3.5" fill="currentColor" strokeWidth={0} /> : <Play aria-hidden="true" className="size-3.5" fill="currentColor" strokeWidth={0} />}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        <div
          ref={railRef}
          tabIndex={0}
          role="group"
          aria-label="Poster rail, use the left and right arrow keys"
          onScroll={onScroll}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onClickCapture={(event: MouseEvent) => {
            if (!drag.current.moved) return;
            drag.current.moved = false;
            event.preventDefault();
            event.stopPropagation();
          }}
          className={cn(
            "peer mt-6 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 outline-none [scrollbar-width:none]",
            "@2xl:absolute @2xl:top-[8.1cqw] @2xl:right-0 @2xl:left-[40cqw] @2xl:mt-0 @2xl:block @2xl:h-[40cqw] @2xl:snap-none @2xl:overflow-clip @2xl:p-0 @2xl:select-none",
            count > 1 && "@2xl:cursor-grab @2xl:touch-pan-y @2xl:active:cursor-grabbing",
          )}
        >
          {Array.from({ length: slots }, (_, slot) => {
            const i = slot % count;
            // The exposed copy of each poster is the one nearest the front. Narrow layouts have only the first set.
            const real = compact ? slot < count : mod(slot - rest, slots) < count;
            return (
              <Slot key={`${posters[i].id}-${slot}`} slot={slot} slots={slots} progress={progress} give={give} rig={rig} copy={slot >= count}>
                <Poster
                  poster={posters[i]}
                  position={`${i + 1} of ${count}`}
                  hidden={!real}
                  // One tab stop for the rail, so tabbing never chases posters round the loop.
                  tabbable={compact || mod(slot - rest, slots) === 0}
                />
              </Slot>
            );
          })}
        </div>
        <span aria-hidden="true" className="pointer-events-none absolute top-[8.1cqw] right-0 left-[40cqw] hidden h-[40cqw] ring-2 ring-[#171614] ring-inset peer-focus-visible:block" />
        <span role="status" aria-live="polite" className="sr-only">
          {announcement}
        </span>
      </section>
    </div>
  );
}

function Slot({
  slot,
  slots,
  progress,
  give,
  rig,
  copy,
  children,
}: {
  slot: number;
  slots: number;
  progress: MotionValue<number>;
  give: MotionValue<number>;
  rig: { readonly current: Rig };
  copy: boolean;
  children: ReactNode;
}) {
  const x = useTransform(() => {
    const at = progress.get();
    const carried = give.get();
    if (slots < 2) return "calc(0 * 1cqw)";
    const value = rig.current.stepping ? stepped(slot, at, slots) : rigid(slot, at, slots) + (rig.current.carry[slot] ?? 0) * carried;
    return `calc(${(value * STEP).toFixed(3)} * 1cqw)`;
  });
  return (
    <motion.div
      style={{ x }}
      className={cn(
        "aspect-[3/4] w-[calc((100cqw-32px)/1.2)] max-w-[340px] shrink-0 snap-start @max-2xl:transform-none!",
        "@2xl:absolute @2xl:top-0 @2xl:left-0 @2xl:w-[30cqw] @2xl:max-w-none",
        copy && "@max-2xl:hidden",
      )}
    >
      {children}
    </motion.div>
  );
}

function Poster({ poster, position, hidden, tabbable }: { poster: RailPoster; position: string; hidden: boolean; tabbable: boolean }) {
  const body = (
    <>
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 [&>svg]:size-full">
        {poster.art}
      </span>
      <span className="absolute bottom-[7%] left-[8%] max-w-[68%] text-[clamp(1rem,6cqw,1.375rem)] leading-[1.12] tracking-[-0.01em] text-balance @2xl:text-[max(0.75rem,2.45cqw)]">{poster.caption}</span>
    </>
  );
  return (
    <div
      role="group"
      aria-roledescription="slide"
      aria-label={position}
      aria-hidden={hidden || undefined}
      inert={hidden || undefined}
      style={{ background: poster.background, "--psr-bg": poster.background, "--psr-accent": poster.accent } as CSSProperties}
      className="group/poster relative size-full overflow-hidden text-[#171614] [&_[data-poster-shape]]:transition-transform [&_[data-poster-shape]]:duration-300 [&_[data-poster-shape]]:ease-out hover:[&_[data-poster-shape]]:translate-x-[5px] hover:[&_[data-poster-shape]]:-translate-y-[3px] motion-reduce:[&_[data-poster-shape]]:transition-none"
    >
      {poster.href ? (
        <a
          href={poster.href}
          draggable={false}
          tabIndex={tabbable ? undefined : -1}
          className="absolute inset-0 outline-none after:absolute after:inset-1.5 after:hidden after:border-2 after:border-[#171614] focus-visible:after:block"
        >
          {body}
        </a>
      ) : (
        body
      )}
    </div>
  );
}

function FernwickMark() {
  return (
    <span className="inline-flex items-center gap-[0.4em] font-serif font-semibold tracking-tight">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="size-[1.15em]">
        <path d="M5 19C5 10 10 5 19 5c0 9-5 14-14 14Z" />
        <path d="M5 19 13 11" />
      </svg>
      Fernwick
    </span>
  );
}

// ---------------------------------------------------------------------------------------------
// The three default drawings: one pen weight, round caps, flat fills. Far limbs are drawn first.
// ---------------------------------------------------------------------------------------------

const INK_PEN = 2.4;
const FINE_PEN = 1.5;
const BG = "var(--psr-bg)";
const ACCENT = "var(--psr-accent)";
const PAPER = "#fdf8ee";

function Drawing({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 240 320" fill="none" stroke="currentColor" strokeWidth={INK_PEN} strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

/** A closed shape that hides whatever it covers. */
function Fill({ fill = BG, ...props }: SVGProps<SVGPathElement>) {
  return <path fill={fill} {...props} />;
}

function Ink(props: SVGProps<SVGPathElement>) {
  return <path fill="currentColor" strokeWidth={1.2} {...props} />;
}

function Fine(props: SVGProps<SVGPathElement>) {
  return <path strokeWidth={FINE_PEN} {...props} />;
}

/** A head in three-quarter profile, facing right, centered on the middle of the skull. */
function Head({ x, y, tilt = 0, wide = false, children }: { x: number; y: number; tilt?: number; wide?: boolean; children?: ReactNode }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${tilt})`}>
      <Fill d="M-11-3C-11-13-3-17 4-15C10-13 12-8 12-3C13 0 17 3 17 5C16 7 14 7 12 7C12 12 9 15 4 15C-4 15-10 7-11-3Z" />
      <Fill d="M-4 1C-9-4-13 2-9 6C-8 8-5 8-4 6" />
      {wide ? (
        <>
          <circle cx="5.5" cy="-1.5" r="3.2" fill={PAPER} strokeWidth={FINE_PEN} />
          <circle cx="6.3" cy="-1.2" r="1.5" fill="currentColor" stroke="none" />
          <Fine d="M1-9q4-3 9-.5" />
        </>
      ) : (
        <>
          <circle cx="6" cy="-1" r="1.7" fill="currentColor" stroke="none" />
          <Fine d="M2-7q4-2 8 0" />
        </>
      )}
      <Fine d="M5 9.5q3 2 6-.5" />
      {children}
    </g>
  );
}

function PageArt() {
  return (
    <Drawing>
      <path data-poster-shape="" d="M64 214V128C64 98 90 78 122 78S180 98 180 128V214Z" fill={ACCENT} stroke="none" />
      <path d="M42 214q40-3 76-1t84-1" />

      {/* Far arm, then far leg. */}
      <Fill d="M128 123C139 121 150 116 158 108C159 100 159 92 158 84L170 82C173 93 174 104 172 113C163 125 150 134 135 138Z" />
      <Fill d="M110 154C105 169 95 179 91 187C87 193 84 199 82 205L95 209C99 202 102 196 106 192C114 183 123 174 128 163Z" />
      <Fill d="M82 204C78 207 75 212 77 215L101 215C102 210 98 208 94 208Z" />
      {/* Near leg. */}
      <Fill d="M106 150C116 146 132 147 137 153C145 161 159 167 162 175C161 186 156 196 157 207L143 207C142 197 143 188 145 181C136 178 124 173 119 168C112 171 105 165 106 150Z" />
      <Fill d="M143 207C142 211 142 215 145 215L169 215C171 209 164 207 157 207Z" />
      <Fine d="M145 202h11M84 200l12 4" />
      {/* Shirt. */}
      <Fill fill={ACCENT} d="M105 152C101 138 105 123 115 117C124 112 135 114 139 122C143 132 139 146 137 154C128 159 113 159 105 152Z" />
      <Fine d="M106 152q15 6 31 1M128 133q3 6 1 12" />

      <Fill d="M123 116q0-6 1-10l10 1q-1 5 1 9" />
      <Head x={131} y={101} tilt={8}>
        {/* Hair tied in a bun. */}
        <Ink d="M-12-2C-14-14-3-20 6-17C11-15 13-11 12-7C7-9 3-11-1-11C-1-7-3-3-6-2C-9-1-10 0-12-2Z" />
        <circle cx="-13" cy="-12" r="6.5" fill="currentColor" />
      </Head>

      {/* Near arm, in front of the face's far side. */}
      <Fill d="M117 119C108 117 100 111 97 106C96 100 96 92 96 86L84 84C82 94 80 106 83 113C90 123 100 132 111 136C118 134 121 127 117 119Z" />
      <Fine d="M111 120q-5 4-4 11" />

      {/* The page, sagging over both arms. */}
      <Fill fill={PAPER} d="M34 70C56 52 88 42 120 46C152 50 176 46 192 30L206 40C206 58 214 78 224 94C212 100 202 92 188 84C172 76 152 90 126 84C104 79 86 74 70 84C60 90 52 98 42 104C42 92 38 80 34 70Z" />
      <Fill fill={ACCENT} d="M192 30C192 38 190 44 188 48C194 44 200 42 206 40Z" />
      <Fine d="M54 66C68 57 82 54 96 54M104 53q14-1 30 2t34-6M55 76q14-10 34-11M97 65q19-1 34 3M140 68q18 1 34-6M182 58q8-3 12-8M59 87q9-8 18-10M87 75q12-1 22 1M144 77q14 0 24-7M178 70q11 2 28 14" />
      <path d="M116 74q14 4 25 1" stroke="#c8442f" strokeWidth={3.4} />

      {/* Fingers curled over the page's edge. */}
      <Fill d="M83 87C79 80 80 72 86 71C88 68 94 69 95 72C99 73 100 78 98 81C99 85 97 88 96 88Z" />
      <Fine d="M88 72l-1 8M94 73l-2 8" />
      <Fill d="M157 86C154 80 154 73 159 72C160 69 166 69 168 72C172 72 174 76 172 79C174 83 172 86 170 85Z" />
      <Fine d="M161 72l1 8M168 73v7" />

      {/* Strain. */}
      <Fine d="M70 120l-10-4M72 132l-11 1M186 112l9-6M188 124l11-1" />
    </Drawing>
  );
}

function LadderArt() {
  return (
    <Drawing>
      <path data-poster-shape="" d="M134 44L206 36V182L134 176Z" fill={ACCENT} stroke="none" />
      {/* A way out, seen through the doorway. */}
      <path d="M166 120h30M186 110l11 10-11 10" />
      <path d="M30 216q50-4 94-1t86-2" />

      {/* Ladder. */}
      <path d="M60 214L128 28M100 214L164 34" />
      <path d="M65 200l41-2M76 170l40-2M87 140l39-1M98 110l38-1M109 80l37-1M119 52l36-1" />

      <g transform="translate(-2 14)">
        {/* Lower leg, straight. */}
        <Fill d="M100 118C97 135 98 150 93 163C91 171 88 179 87 186L101 189C105 178 110 168 113 156C117 144 120 135 126 126Z" />
        <Fill d="M87 186C83 188 82 193 86 193L110 193C110 188 105 187 101 188Z" />
        {/* Upper leg, knee up. */}
        <Fill d="M104 114C114 109 127 111 134 116C144 121 154 126 153 134C150 143 139 151 129 161L119 152C125 146 131 140 135 136C127 134 119 132 115 130C105 134 100 124 104 114Z" />
        <Fill d="M119 152C114 154 111 161 115 164L137 165C139 160 134 157 129 161Z" />
        <Fine d="M121 150l11 9M88 182l14 3" />

        {/* Far arm, hanging on to the rail behind. */}
        <Fill d="M121 89C112 89 103 89 98 86C101 82 106 78 112 76L105 65C97 69 88 77 85 85C85 95 97 102 117 101Z" />
        <g transform="translate(-7 25)">
          <Fill d="M108 51C104 45 106 39 112 40C115 35 121 37 121 41C125 43 125 49 121 50C121 54 117 55 115 53Z" />
          <Fine d="M112 43l7 6" />
        </g>
        {/* Body. */}
        <Fill fill={PAPER} d="M102 118C101 102 107 86 119 81C129 77 140 83 140 92C139 104 134 112 131 121C122 126 110 125 102 118Z" />
        <Fine d="M112 92l20 4M107 103l27 5M104 113l26 4" />

        <Fill d="M126 82q1-5 1-9l10 2q-1 4 0 8" />
        <Head x={134} y={65} tilt={-4}>
          {/* A beanie with a turned-up band. */}
          <Ink d="M-12-5C-13-18-4-24 5-22C12-20 14-13 13-9C4-13-4-10-12-5Z" />
          <circle cx="-3" cy="-24" r="4" fill={PAPER} />
        </Head>

        {/* Near arm, shading the eyes. */}
        <Fill d="M128 86C139 88 147 87 153 83C151 76 148 69 145 63L155 57C160 65 166 76 168 85C165 97 150 103 134 101C126 99 123 90 128 86Z" />
        <Fine d="M146 66l10-6" />
        <Fill d="M145 62C141 61 138 59 140 56C144 52 152 49 157 50C162 51 162 56 156 58L154 58Z" />
        <Fine d="M146 55l8-2" />
      </g>

      <Fine d="M174 68l8-7M178 82l12-2M168 56l4-10" />
    </Drawing>
  );
}

function PenArt() {
  return (
    <Drawing>
      <circle data-poster-shape="" cx="138" cy="106" r="70" fill={ACCENT} stroke="none" />

      <g transform="translate(-10 0)">
        {/* Far arm and far leg. */}
        <Fill d="M106 108C121 108 143 111 162 100L168 112C151 124 128 124 110 121Z" />
        <Fill d="M86 146C81 162 76 174 71 184C67 191 64 197 61 203L74 209C79 201 83 194 89 188C96 179 101 170 106 162Z" />
        <Fill d="M61 202C56 204 52 210 55 213L78 215C81 210 77 208 73 208Z" />
        {/* Near leg. */}
        <Fill d="M84 145C94 140 108 143 113 150C120 160 133 166 134 175C132 186 131 196 131 206L117 206C117 196 117 186 117 180C109 176 99 169 94 164C87 164 81 155 84 145Z" />
        <Fill d="M117 206C116 211 116 215 119 215L143 215C144 208 137 206 131 206Z" />
        <Fine d="M119 201h11M64 197l13 6" />
        {/* Shirt. */}
        <Fill d="M82 147C79 130 85 112 97 105C106 100 118 103 121 111C122 124 117 138 114 149C104 154 92 154 82 147Z" />
        <Fine d="M84 148q14 6 29 1M93 122q-4 9-2 18" />

        <Fill d="M103 104q1-6 2-10l10 2q-1 4 0 9" />
        <Head x={115} y={86} tilt={11} wide>
          {/* Short curls. */}
          <Ink d="M-11 1C-16-1-17-7-13-9C-16-14-10-19-6-17C-5-22 3-22 5-18C9-20 14-16 12-12C15-11 14-7 12-7C8-10 2-10-1-10C-1-6-4-3-7-4C-8-1-9 1-11 1Z" />
        </Head>
      </g>

      {/* The pen: barrel, clip, grip and nib. */}
      <g transform="translate(16 0)">
        <Fill fill={PAPER} d="M96 38C93 30 97 24 103 22C109 20 114 24 115 31L172 165L154 173Z" />
        <path d="M97 40l18-8M142 146l18-8" />
        <path fill={ACCENT} d="M101 50l18-8 7 17-18 8Z" />
        <Ink d="M148 160l18-8 6 13-18 8Z" />
        <path d="M118 36C126 40 130 50 134 66" strokeWidth={4} />
        <Fill fill={PAPER} d="M154 173C156 188 166 199 179 209C178 193 178 178 172 165Z" />
        <Fine d="M178 208L167 182" />
        <circle cx="166.5" cy="181" r="2.6" fill="currentColor" stroke="none" />
      </g>

      {/* Near arm and both hands around the barrel. */}
      <g transform="translate(-10 0)">
        <Fill d="M95 110C91 122 93 138 101 147C114 158 149 154 174 148L170 135C152 137 128 142 116 137C110 130 111 119 112 111C108 102 98 102 95 110Z" />
        <Fine d="M161 137l4 12" />
      </g>
      <g transform="translate(16 0)">
        <Fill d="M134 101C139 96 150 97 152 104C154 111 148 116 141 114L136 114Z" />
        <Fine d="M142 104l10 1M143 109l9 1" />
        <Fill d="M143 135C148 130 159 131 161 138C163 146 157 151 150 148L144 148Z" />
        <Fine d="M151 138l10 1M152 143l9 1" />
      </g>

      {/* The signature. */}
      <path d="M195 209C204 214 216 204 209 201C202 198 199 213 212 214C218 214 220 210 225 210" />
      <path d="M195 209C176 221 158 212 142 220C124 229 112 214 94 220C76 226 60 218 36 222" />
    </Drawing>
  );
}

const DEFAULT_POSTERS: RailPoster[] = [
  { id: "skim", caption: "Skim the scary bits.", art: <PageArt />, background: "#f6ca92", accent: "#f49693" },
  { id: "exit", caption: "Find the exit early.", art: <LadderArt />, background: "#f79c9d", accent: "#fbd39c" },
  { id: "sign", caption: "Sign with both eyes open.", art: <PenArt />, background: "#64a7da", accent: "#f8a5a2" },
];
