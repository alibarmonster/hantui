"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { ChevronDown, ChevronUp, Pause, Play } from "lucide-react";
import { duration, ease } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** One banner of the stack. */
export interface ShuffleBanner {
  /** Stable identity. */
  id: string;
  /** The banner's drawing. It fills a 3:1 box (16:9 when narrow) that is a size container. */
  content: ReactNode;
  /** Short name, used for the slide, its link and the "bring forward" area. */
  label: string;
  /** Opened by clicking the banner while it is in front. */
  href?: string;
}

export interface BannerShuffleStackProps extends Omit<ComponentProps<"div">, "children"> {
  /** Banners in the order they come to the front. @default five typographic banners */
  items?: readonly ShuffleBanner[];
  /** Controlled index of the front banner. */
  index?: number;
  /** Front banner at first when uncontrolled. @default 0 */
  defaultIndex?: number;
  /** Called when the front banner changes. */
  onIndexChange?: (index: number) => void;
  /** `trailer` changes every 600 ms with a near cut; `calm` every 2.8 s with a 420 ms move. @default "trailer" */
  pace?: "trailer" | "calm";
  /** Milliseconds between changes; wins over `pace`. Never less than 600. */
  interval?: number;
  /** Turn by itself while on screen. Off under reduced motion. @default true */
  autoplay?: boolean;
  /** Let the stack grow from 98.5% to 100% between changes. @default true */
  creep?: boolean;
  /** Banners on show: the front one and one or two above and below. @default 5 */
  visible?: 3 | 5;
  /** Open the peeking edges 8 px further on hover. @default true */
  spread?: boolean;
  /** Accessible name of the carousel. @default "Banners" */
  label?: string;
}

const MIN_GAP = 500;
const MIN_INTERVAL = 600;
const PACES = { trailer: { interval: 600, move: 150 }, calm: { interval: 2800, move: 420 } } as const;
const DRAG_STEP = 36;
const WHEEL_STEP = 40;

/**
 * Where each slot sits, by distance from the front: its scale, how much of the banner's height
 * and of the stack's width it moves out, and its share of the hover spread.
 */
const SLOTS = [
  { scale: 1, height: 0, width: 0, spread: 0 },
  { scale: 0.86, height: 0.07, width: 4.9, spread: 0.5 },
  { scale: 0.73, height: 0.135, width: 8.9, spread: 1 },
] as const;

const mod = (value: number, n: number) => ((value % n) + n) % n;

/** Signed distance from the front: positive waits below, negative peeks above. */
const offsetOf = (item: number, front: number, count: number) => {
  const ahead = mod(item - front, count);
  return ahead <= Math.floor(count / 2) ? ahead : ahead - count;
};

const REDUCED = "(prefers-reduced-motion: reduce)";
const subscribeReduced = (onChange: () => void) => {
  const query = window.matchMedia(REDUCED);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
const readReduced = () => window.matchMedia(REDUCED).matches;

const subscribeHidden = (onChange: () => void) => {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
};
const readHidden = () => document.hidden;

const serverFalse = () => false;

function TypeBanner({ brand, line, tone }: { brand: string; line: string; tone: string }) {
  return (
    <div className={cn("flex size-full flex-col justify-between p-[5cqi]", tone)}>
      <span className="text-[3cqi] font-semibold tracking-wide">{brand}</span>
      <span className="max-w-[16ch] text-[7cqi] leading-none font-semibold tracking-tight">{line}</span>
    </div>
  );
}

const DEFAULT_BANNERS: readonly ShuffleBanner[] = [
  { id: "lumivo", label: "Lumivo", content: <TypeBanner brand="Lumivo" line="Light the whole studio." tone="bg-[#f3e3c3] text-[#3a2408]" /> },
  { id: "corvane", label: "Corvane", content: <TypeBanner brand="Corvane" line="Freight without the guesswork." tone="bg-[#23408e] text-white" /> },
  { id: "pylonix", label: "Pylonix", content: <TypeBanner brand="Pylonix" line="Sensors that stay awake." tone="bg-[#14211a] text-[#cbe65a]" /> },
  { id: "driftwell", label: "Driftwell", content: <TypeBanner brand="Driftwell" line="Rest, measured kindly." tone="bg-[#e8d8f5] text-[#2a1248]" /> },
  { id: "mosaiq", label: "Mosaiq", content: <TypeBanner brand="Mosaiq" line="Every team, one picture." tone="bg-[#b9361f] text-white" /> },
];

/** A stack of wide banners that turns like a card dealer: one in front, two peeking above and below. */
export function BannerShuffleStack({
  items = DEFAULT_BANNERS,
  index,
  defaultIndex = 0,
  onIndexChange,
  pace = "trailer",
  interval,
  autoplay = true,
  creep = true,
  visible = 5,
  spread = true,
  label = "Banners",
  className,
  ...props
}: BannerShuffleStackProps) {
  const count = items.length;
  const [internal, setInternal] = useState(defaultIndex);
  const current = count ? mod(index ?? internal, count) : 0;
  const [playing, setPlaying] = useState(true);
  /** Hover or focus lets one more change happen, then the timer stays off. */
  const [halted, setHalted] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [inView, setInView] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const reduced = useSyncExternalStore(subscribeReduced, readReduced, serverFalse);
  const hidden = useSyncExternalStore(subscribeHidden, readHidden, serverFalse);

  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const stackRef = useRef<HTMLDivElement>(null);
  const hold = useRef({ pointer: false, focus: false });
  const lastChange = useRef(-MIN_GAP);
  const drag = useRef({ id: -1, y: 0, moved: false });
  const wheel = useRef(0);

  const every = Math.max(MIN_INTERVAL, interval ?? PACES[pace].interval);
  const move = interval === undefined ? PACES[pace].move : every < 1400 ? PACES.trailer.move : PACES.calm.move;
  const reach = visible === 3 ? 1 : 2;
  const alive = autoplay && playing && inView && !hidden && !reduced && count > 1;
  const running = alive && !halted;

  /** Every change goes through here, so there are never more than two a second. */
  const go = (delta: number, byUser: boolean) => {
    if (count < 2 || delta === 0) return;
    const now = performance.now();
    if (now - lastChange.current < MIN_GAP) return;
    lastChange.current = now;
    const next = mod(current + delta, count);
    // A focused link is about to leave the front; keep focus on the stack.
    const stage = stageRef.current;
    if (stage && stage !== document.activeElement && stage.contains(document.activeElement)) {
      stage.focus({ preventScroll: true });
    }
    if (index === undefined) setInternal(next);
    onIndexChange?.(next);
    if (!byUser) return;
    setAnnouncement(`${items[next].label}, ${next + 1} of ${count}`);
    if (window.matchMedia(REDUCED).matches) {
      stackRef.current?.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: duration.base * 1000, easing: "ease-out" });
    }
  };

  const latest = useRef(go);
  useEffect(() => {
    latest.current = go;
  });

  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => {
      latest.current(1, false);
      if (hold.current.pointer || hold.current.focus) setHalted(true);
    }, every);
    return () => window.clearTimeout(timer);
  }, [running, every, current]);

  // The slow growth restarts, with a jump back, at every change.
  useEffect(() => {
    if (!creep || !alive) return;
    const growth = stackRef.current?.animate([{ transform: "scale(0.985)" }, { transform: "scale(1)" }], {
      duration: every,
      easing: "linear",
      fill: "forwards",
    });
    return () => growth?.cancel();
  }, [creep, alive, every, current]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const observer = new IntersectionObserver((entries) => setInView(entries[entries.length - 1].isIntersecting), {
      threshold: 0.25,
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  // The wheel turns the stack only once it has focus, so scrolling past it never traps the page.
  // React's wheel listener is passive, so this one is added by hand.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || count < 2) return;
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || Math.abs(event.deltaY) < Math.abs(event.deltaX)) return;
      if (!stage.contains(document.activeElement)) return;
      event.preventDefault();
      wheel.current += event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
      if (Math.abs(wheel.current) < WHEEL_STEP) return;
      latest.current(Math.sign(wheel.current), true);
      wheel.current = 0;
    };
    stage.addEventListener("wheel", onWheel, { passive: false });
    return () => stage.removeEventListener("wheel", onWheel);
  }, [count]);

  const setHold = (source: "pointer" | "focus", on: boolean) => {
    hold.current[source] = on;
    if (!hold.current.pointer && !hold.current.focus) setHalted(false);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const delta =
      event.key === "ArrowDown" || event.key === "ArrowRight"
        ? 1
        : event.key === "ArrowUp" || event.key === "ArrowLeft"
          ? -1
          : 0;
    if (!delta) return;
    event.preventDefault();
    go(delta, true);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (state.id !== event.pointerId || state.moved) return;
    const dy = event.clientY - state.y;
    if (Math.abs(dy) < DRAG_STEP) return;
    state.moved = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    go(dy < 0 ? 1 : -1, true);
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (drag.current.id === event.pointerId) drag.current.id = -1;
  };

  const control =
    "grid size-11 cursor-pointer place-items-center rounded-full border bg-background text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-40";

  return (
    <div {...props} ref={rootRef} className={cn("@container w-full min-w-0", className)}>
      <div
        ref={stageRef}
        role="group"
        aria-roledescription="carousel"
        aria-label={label}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerEnter={(event) => {
          if (event.pointerType !== "mouse") return;
          setHovered(true);
          setHold("pointer", true);
        }}
        onPointerLeave={() => {
          setHovered(false);
          setHold("pointer", false);
        }}
        onFocus={(event) => {
          if (event.target.matches(":focus-visible")) setHold("focus", true);
        }}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setHold("focus", false);
        }}
        onPointerDown={(event) => {
          if (event.button === 0) drag.current = { id: event.pointerId, y: event.clientY, moved: false };
        }}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={(event) => {
          // The click that ends a drag is not a choice.
          if (drag.current.moved && event.detail > 0) {
            event.preventDefault();
            event.stopPropagation();
          }
          drag.current.moved = false;
        }}
        className={cn(
          "relative touch-pan-x rounded-xl select-none focus-visible:ring-2 focus-visible:ring-ring [--bss-h:56.25cqi] @xl:[--bss-h:33.333cqi]",
          reach === 2 ? "h-[calc(var(--bss-h)+17.8cqi+1.5rem)]" : "h-[calc(var(--bss-h)+9.8cqi+1rem)]",
        )}
        style={{ "--bss-spread": spread && hovered ? "8px" : "0px" } as CSSProperties}
      >
        <div ref={stackRef} className="absolute inset-0">
          {items.map((item, i) => {
            const offset = offsetOf(i, current, count);
            const away = Math.abs(offset);
            const shown = away <= reach;
            const front = offset === 0;
            const slot = SLOTS[Math.min(away, reach)];
            const side = Math.sign(offset);
            return (
              <div
                key={item.id}
                role="group"
                aria-roledescription="slide"
                aria-label={`${item.label}, ${i + 1} of ${count}`}
                aria-hidden={front ? undefined : true}
                inert={!shown}
                className="@container absolute inset-x-0 top-[calc(50%-var(--bss-h)/2)] h-(--bss-h) overflow-hidden rounded-[1.4cqi] shadow-[0_0_0_1px_rgb(0_0_0/0.08),0_6px_18px_rgb(0_0_0/0.12)] motion-reduce:transition-none!"
                style={{
                  transform: `translateY(calc(var(--bss-h) * ${side * slot.height} + ${side * slot.width}cqi + var(--bss-spread) * ${side * slot.spread})) scale(${slot.scale})`,
                  zIndex: shown ? 10 - away * 2 : 0,
                  opacity: shown ? 1 : 0,
                  // The stacking order swaps halfway through the move.
                  transition: `transform ${move}ms cubic-bezier(${ease.inOut.join(",")}), opacity ${move}ms linear, z-index 0s linear ${move / 2}ms`,
                }}
              >
                {away <= reach + 1 ? (
                  <div inert={!front} className="absolute inset-0">
                    {item.content}
                  </div>
                ) : null}
                {front && item.href ? (
                  <a
                    href={item.href}
                    aria-label={item.label}
                    draggable={false}
                    className="absolute inset-0 rounded-[inherit] focus-visible:ring-4 focus-visible:ring-ring focus-visible:ring-inset"
                  />
                ) : null}
                {!front && shown ? (
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label={`Show ${item.label}`}
                    onClick={() => go(offset, true)}
                    className="absolute inset-0 cursor-pointer"
                  />
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
      <div className="mt-2 flex items-center justify-center gap-2">
        <button type="button" aria-label="Previous banner" disabled={count < 2} onClick={() => go(-1, true)} className={control}>
          <ChevronUp aria-hidden="true" className="size-4" />
        </button>
        <button
          type="button"
          aria-label={reduced ? "Autoplay is off for reduced motion" : playing && autoplay ? "Pause" : "Play"}
          disabled={reduced || !autoplay || count < 2}
          onClick={() => {
            setHalted(false);
            setPlaying((value) => !value);
          }}
          className={control}
        >
          {playing && autoplay && !reduced ? (
            <Pause aria-hidden="true" className="size-4" />
          ) : (
            <Play aria-hidden="true" className="size-4" />
          )}
        </button>
        <button type="button" aria-label="Next banner" disabled={count < 2} onClick={() => go(1, true)} className={control}>
          <ChevronDown aria-hidden="true" className="size-4" />
        </button>
      </div>
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}
