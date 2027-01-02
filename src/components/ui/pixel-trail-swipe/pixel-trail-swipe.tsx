"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { animate, motion, useMotionValue, useTransform, type AnimationPlaybackControls } from "motion/react";
import { ArrowRight, Check, CircleAlert } from "lucide-react";
import { runCanvasLoop, type CanvasLoop, type CanvasLoopFrame } from "@/lib/glyph/canvas-loop";
import { ease, spring } from "@/lib/motion";
import {
  EMPTY,
  INK,
  PALE,
  resetCell,
  stampCell,
  trailCell,
  type PixelTrailStyle,
  type StampFrame,
  type TrailFrame,
} from "@/lib/pixel-trail/trail";
import { hashSeed } from "@/lib/random";
import { cn } from "@/lib/utils";

export type { PixelTrailStyle };

/** Where the button is: waiting, working on `onConfirm`, done, or failed. */
export type PixelTrailSwipeState = "idle" | "pending" | "confirmed" | "error";

export interface PixelTrailSwipeProps {
  /** Text in the track, and the accessible name of the button. @default "Swipe to confirm" */
  label?: string;
  /** Text on the black field once confirmed. @default "Confirmed" */
  confirmedLabel?: string;
  /** Text in the track after `onConfirm` fails. @default "Failed. Swipe again" */
  errorLabel?: string;
  /** Called on confirm. Return a promise to show the loader until it settles; a rejection turns the handle back. */
  onConfirm?: () => void | Promise<unknown>;
  /** How the pixels behind the handle are laid out. @default "wave" */
  trail?: PixelTrailStyle;
  /** Colors of the pixels, as any CSS colors, in rainbow order. Defaults to six bright ones. */
  colors?: readonly string[];
  /** Size of one pixel in CSS pixels, 4 to 16. @default 8 */
  cell?: number;
  /** Controlled state. */
  state?: PixelTrailSwipeState;
  /** Starting state when uncontrolled. @default "idle" */
  defaultState?: PixelTrailSwipeState;
  /** Called when the button wants to change state. */
  onStateChange?: (state: PixelTrailSwipeState) => void;
  /** Milliseconds after a confirm before the button resets itself. Leave it out to stay confirmed. */
  resetAfter?: number;
  /** Blocks dragging and the keyboard. @default false */
  disabled?: boolean;
  /** Icon on the handle before confirming. @default an arrow */
  icon?: ReactNode;
  /** Additional classes for the wrapper, which is at most 400 px wide. */
  className?: string;
}

const COLORS = ["#f7408f", "#fb7b26", "#fcc515", "#28d7a5", "#2b7cf9", "#8856f3"] as const;
const BLACK = "#171717";
const PASTEL = "rgba(255,255,255,0.52)";
const THRESHOLD = 0.92;
/** How long Enter or Space has to be held, in seconds. */
const HOLD = 0.6;
const STAMP_SECONDS = 0.55;
const RESET_SECONDS = 0.7;

/** Everything the canvas reads between renders. Only effects and handlers touch it. */
interface Engine {
  mode: "trail" | "stamp" | "reset";
  /** Stamp progress, 0 to 1. */
  progress: number;
  /** Reset progress, 0 to 1. */
  reset: number;
  /** Seconds the pattern has flowed. */
  flow: number;
  /** 0 to 1: how much the black field is acting as a loader. */
  loader: number;
  /** Handle speed in px per second, with a short tail. */
  speed: number;
  /** Trail length in cells when the handle was let go early. */
  peak: number;
  returning: boolean;
  pending: boolean;
  dragging: boolean;
  holding: boolean;
  asleep: boolean;
  synced: boolean;
  labelWidth: number;
}

const newEngine = (): Engine => ({
  mode: "trail",
  progress: 0,
  reset: 0,
  flow: 0,
  loader: 0,
  speed: 0,
  peak: 0,
  returning: false,
  pending: false,
  dragging: false,
  holding: false,
  asleep: true,
  synced: false,
  labelWidth: 0,
});

const prefersStill = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const round2 = (value: number) => Math.round(value * 100) / 100;

export function PixelTrailSwipe({
  label = "Swipe to confirm",
  confirmedLabel = "Confirmed",
  errorLabel = "Failed. Swipe again",
  onConfirm,
  trail = "wave",
  colors = COLORS,
  cell = 8,
  state: stateProp,
  defaultState = "idle",
  onStateChange,
  resetAfter,
  disabled = false,
  icon,
  className,
}: PixelTrailSwipeProps) {
  const [inner, setInner] = useState<PixelTrailSwipeState>(defaultState);
  const state = stateProp ?? inner;
  const busy = state === "pending" || state === "confirmed";
  const [armed, setArmed] = useState(false);
  /** Bumped after every confirm attempt, so a controlled parent that says no gets the handle back. */
  const [attempts, setAttempts] = useState(0);

  const fieldRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const handleRef = useRef<HTMLButtonElement>(null);
  const stampTextRef = useRef<HTMLSpanElement>(null);
  const loopRef = useRef<CanvasLoop | null>(null);
  const engineRef = useRef<Engine | null>(null);
  const dragRef = useRef<{ id: number; from: number; start: number; scale: number } | null>(null);
  const holdRef = useRef<AnimationPlaybackControls | null>(null);
  const runRef = useRef(0);
  const mountedRef = useRef(true);
  const latest = useRef({ controlled: stateProp !== undefined, onStateChange, cell });
  const hintId = useId();

  const x = useMotionValue(0);
  const handleSize = useMotionValue(64);
  // The idle label is cut away under the trail, as if the handle wiped it off.
  const labelClip = useTransform([x, handleSize], ([value, width]: number[]) =>
    value > 0.5 ? `inset(0px 0px 0px calc(var(--pad) + ${round2(value + width / 2)}px))` : "inset(0px 0px 0px 0px)",
  );

  const size = Math.min(16, Math.max(4, Math.round(cell)));
  const palette = (colors.length > 0 ? colors : COLORS).join("|");
  const seed = hashSeed(label) % 997;

  function engine(): Engine {
    engineRef.current ??= newEngine();
    return engineRef.current;
  }

  /** Distance the handle can travel, measured now so resizes and zoom never leave it stale. */
  function travel(): number {
    return Math.max(0, (fieldRef.current?.clientWidth ?? 0) - (handleRef.current?.offsetWidth ?? 0));
  }

  function wake() {
    engine().asleep = false;
    loopRef.current?.wake();
    loopRef.current?.redraw();
  }

  function setState(next: PixelTrailSwipeState) {
    if (!latest.current.controlled) setInner(next);
    latest.current.onStateChange?.(next);
  }

  useEffect(() => {
    latest.current = { controlled: stateProp !== undefined, onStateChange, cell: size };
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      holdRef.current?.stop();
    };
  }, []);

  // The canvas. It sleeps whenever nothing is moving and wakes with the handle.
  useEffect(() => {
    const field = fieldRef.current;
    const canvas = canvasRef.current;
    const handle = handleRef.current;
    const context = canvas?.getContext("2d");
    if (!field || !canvas || !handle || !context) return;
    engineRef.current ??= newEngine();
    const e = engineRef.current;
    const inks = palette.split("|");
    let painted = new Int16Array(0);

    const paint = (frame: CanvasLoopFrame) => {
      const { dt, dpr, still } = frame;
      const value = Math.max(0, x.get());
      e.speed = Math.max(Math.abs(x.getVelocity()), e.speed * 0.86);
      if (still) {
        e.progress = 1;
        e.speed = 0;
        e.loader = 0;
        if (e.mode === "reset") e.mode = "trail";
      } else if (e.mode === "stamp") {
        e.progress = Math.min(1, e.progress + dt / STAMP_SECONDS);
        e.loader += ((e.pending ? 1 : 0) - e.loader) * Math.min(1, dt * 5);
        if (!e.pending && e.loader < 0.04) e.loader = 0;
        if (e.pending || e.loader > 0) e.flow += dt;
      } else if (e.mode === "reset") {
        e.reset = Math.min(1, e.reset + dt / RESET_SECONDS);
        if (e.reset >= 1) e.mode = "trail";
      } else if (value > 0.5) {
        e.flow += dt;
      }

      const cols = Math.ceil(frame.width / size);
      const rows = Math.ceil(frame.height / size);
      if (painted.length !== cols * rows) painted = new Int16Array(cols * rows).fill(-1);

      const hidden = Math.ceil((value + handle.offsetWidth / 2) / size);
      const lag = e.returning || still ? 0 : Math.min(3, Math.floor(e.speed / 280));
      // A fast swipe leaves the pixels behind, so the front drops to the handle's near edge.
      const front = value <= 0.5 ? 0 : lag > 0 ? Math.floor(value / size) + 1 : hidden;
      const pattern: TrailFrame = {
        style: trail,
        cols,
        rows,
        colors: inks.length,
        front: e.mode === "trail" ? front : cols,
        flow: e.flow,
        stretch: still || e.returning ? 0 : Math.min(14, e.speed / 70),
        lag: e.mode === "trail" ? lag : 0,
        squeeze: e.returning && front > 0 ? Math.min(10, Math.max(1, e.peak / front)) : 1,
        seed,
      };
      const stamp: StampFrame = {
        handle: Math.round(handle.offsetWidth / size),
        clear: Math.ceil(e.labelWidth / 2 / size) + 1,
        progress: e.progress,
        breathe: Math.round(Math.sin(e.flow * 2.6) * 4 * e.loader),
        comet: e.loader > 0.5,
      };

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          let code = EMPTY;
          if (e.mode === "stamp") code = stampCell(pattern, stamp, c, r);
          else if (e.mode === "reset") code = resetCell(pattern, stamp, e.reset, c, r);
          else if (!still) code = trailCell(pattern, c, r);
          // Reduced motion: one flat color behind the handle.
          else if (c < front) code = (4 % inks.length) + 1;
          const index = r * cols + c;
          if (painted[index] === code) continue;
          painted[index] = code;
          const left = Math.round(c * size * dpr);
          const top = Math.round(r * size * dpr);
          const width = Math.round((c + 1) * size * dpr) - left;
          const height = Math.round((r + 1) * size * dpr) - top;
          context.clearRect(left, top, width, height);
          if (code === EMPTY) continue;
          const pale = code !== INK && code > PALE;
          context.fillStyle = code === INK ? BLACK : inks[(code - 1) % PALE];
          context.fillRect(left, top, width, height);
          if (pale) {
            context.fillStyle = PASTEL;
            context.fillRect(left, top, width, height);
          }
        }
      }

      const stamping = e.mode === "stamp" && (e.progress < 1 || e.pending || e.loader > 0);
      e.asleep = !(e.dragging || e.holding || x.isAnimating() || stamping || e.mode === "reset" || e.speed > 5);
    };

    const loop = runCanvasLoop({
      host: field,
      canvas,
      render: paint,
      isPaused: () => e.asleep,
      resize: () => {
        painted = new Int16Array(0);
        handleSize.set(handle.offsetWidth);
        e.labelWidth = stampTextRef.current?.offsetWidth ?? 0;
        if (e.mode === "stamp") x.jump(Math.max(0, field.clientWidth - handle.offsetWidth));
      },
    });
    loopRef.current = loop;
    const unsubscribe = x.on("change", (value) => {
      e.asleep = false;
      loop.wake();
      loop.redraw();
      const max = field.clientWidth - handle.offsetWidth;
      setArmed((e.dragging || e.holding) && max > 0 && value >= max * THRESHOLD);
    });
    loop.wake();
    return () => {
      unsubscribe();
      loop.dispose();
      loopRef.current = null;
    };
  }, [trail, palette, size, seed, x, handleSize]);

  // State drives the picture, whether it changed here or in the parent.
  useEffect(() => {
    engineRef.current ??= newEngine();
    const e = engineRef.current;
    const max = Math.max(0, (fieldRef.current?.clientWidth ?? 0) - (handleRef.current?.offsetWidth ?? 0));
    const instant = !e.synced || prefersStill();
    e.pending = state === "pending";
    e.labelWidth = stampTextRef.current?.offsetWidth ?? 0;
    if (state === "pending" || state === "confirmed") {
      if (e.mode !== "stamp") {
        e.mode = "stamp";
        e.progress = instant ? 1 : 0;
      }
      e.returning = false;
      e.dragging = false;
      e.holding = false;
      dragRef.current = null;
      holdRef.current?.stop();
      if (instant) x.jump(max);
      else animate(x, max, spring.snappy);
    } else if (e.mode === "stamp") {
      // Back from a confirm or a failure: a late promise no longer counts.
      runRef.current += 1;
      e.mode = instant ? "trail" : "reset";
      e.reset = 0;
      e.loader = 0;
      e.returning = false;
      animate(x, 0, instant ? { duration: 0 } : spring.smooth);
    } else if (!e.dragging && !e.holding && x.get() > 0.5) {
      e.returning = true;
      e.peak = Math.ceil((x.get() + (handleRef.current?.offsetWidth ?? 0) / 2) / latest.current.cell);
      animate(x, 0, instant ? { duration: 0 } : spring.smooth);
    }
    e.synced = true;
    e.asleep = false;
    loopRef.current?.wake();
    loopRef.current?.redraw();
  }, [state, attempts, x]);

  useEffect(() => {
    if (state !== "confirmed" || resetAfter === undefined || resetAfter <= 0) return;
    const timer = window.setTimeout(() => {
      if (!latest.current.controlled) setInner("idle");
      latest.current.onStateChange?.("idle");
    }, resetAfter);
    return () => window.clearTimeout(timer);
  }, [state, resetAfter]);

  // Disabled in the middle of a drag or a hold: let go.
  useEffect(() => {
    const e = engineRef.current;
    if (!disabled || !e || !(e.dragging || e.holding)) return;
    dragRef.current = null;
    e.dragging = false;
    e.holding = false;
    e.returning = true;
    holdRef.current?.stop();
    animate(x, 0, prefersStill() ? { duration: 0 } : spring.smooth);
  }, [disabled, x]);

  /** Lets go without confirming: the handle springs back and sucks the pixels in. */
  function springBack() {
    const e = engine();
    e.returning = true;
    e.speed = 0;
    e.peak = Math.ceil((x.get() + (handleRef.current?.offsetWidth ?? 0) / 2) / size);
    animate(x, 0, prefersStill() ? { duration: 0 } : spring.smooth);
    wake();
  }

  function fail(run: number) {
    if (run !== runRef.current || !mountedRef.current) return;
    setState("error");
  }

  function confirm() {
    const run = ++runRef.current;
    engine().returning = false;
    setArmed(false);
    animate(x, travel(), prefersStill() ? { duration: 0 } : spring.snappy);
    setAttempts((count) => count + 1);
    let result: unknown;
    try {
      result = onConfirm?.();
    } catch {
      fail(run);
      return;
    }
    if (result instanceof Promise) {
      setState("pending");
      result.then(
        () => {
          if (run === runRef.current && mountedRef.current) setState("confirmed");
        },
        () => fail(run),
      );
    } else {
      setState("confirmed");
    }
  }

  function grab(): boolean {
    const e = engine();
    if (disabled || busy || e.dragging || e.holding) return false;
    x.stop();
    e.mode = "trail";
    e.returning = false;
    if (state === "error") setState("idle");
    wake();
    return true;
  }

  function release(pointerId: number, commit: boolean) {
    const drag = dragRef.current;
    if (!drag || drag.id !== pointerId) return;
    dragRef.current = null;
    engine().dragging = false;
    setArmed(false);
    const max = travel();
    if (commit && max > 0 && x.get() >= max * THRESHOLD) confirm();
    else springBack();
  }

  function startHold() {
    if (!grab()) return;
    const e = engine();
    e.holding = true;
    // The handle travels by itself, also under reduced motion: it is the progress of the hold.
    holdRef.current = animate(x, travel(), {
      duration: HOLD,
      ease: ease.inOut,
      onComplete: () => {
        if (!e.holding) return;
        e.holding = false;
        confirm();
      },
    });
  }

  function cancelHold() {
    const e = engine();
    if (!e.holding) return;
    e.holding = false;
    holdRef.current?.stop();
    setArmed(false);
    springBack();
  }

  function onPointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || !event.isPrimary || !grab()) return;
    const field = fieldRef.current;
    // Zoomed or scaled ancestors: pointer distances are not layout distances.
    const scale = field && field.offsetWidth > 0 ? field.getBoundingClientRect().width / field.offsetWidth : 1;
    engine().dragging = true;
    dragRef.current = { id: event.pointerId, from: event.clientX, start: x.get(), scale: scale || 1 };
    event.currentTarget.setPointerCapture(event.pointerId);
    // Held still on a returning handle, the pattern should keep flowing.
    wake();
  }

  function onPointerMove(event: PointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    x.set(Math.min(travel(), Math.max(0, drag.start + (event.clientX - drag.from) / drag.scale)));
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "Escape") cancelHold();
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    if (!event.repeat) startHold();
  }

  function onKeyUp(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    cancelHold();
  }

  // A click without a pointer or a key comes from assistive technology, which cannot hold.
  function onClick(event: MouseEvent<HTMLButtonElement>) {
    if (event.detail === 0) startHold();
  }

  const name = state === "confirmed" ? confirmedLabel : label;
  const announcement =
    state === "pending" ? `${label}: working` : state === "confirmed" ? confirmedLabel : state === "error" ? errorLabel : "";

  return (
    <div className={cn("@container w-full max-w-[25rem]", className)}>
      <div
        dir="ltr"
        data-state={state}
        className={cn(
          "relative h-[calc(var(--handle)+var(--pad)*2)] w-full rounded-xl bg-foreground/[0.06] select-none",
          "[--handle:48px] [--pad:4px] @min-[24rem]:[--handle:64px] @min-[24rem]:[--pad:6px]",
          disabled && "opacity-50",
        )}
      >
        <motion.span
          aria-hidden="true"
          style={{ clipPath: labelClip }}
          className="pointer-events-none absolute inset-0 flex items-center justify-center pr-2 pl-[calc(var(--handle)+var(--pad))] text-base font-medium text-foreground/70 @min-[24rem]:text-lg"
        >
          <span
            className={cn(
              "flex min-w-0 items-center gap-1.5 transition-opacity duration-200",
              busy ? "opacity-0" : "opacity-100",
            )}
          >
            {state === "error" && <CircleAlert className="size-4 shrink-0 text-destructive" />}
            <span dir="auto" className="truncate">
              {state === "error" ? errorLabel : label}
            </span>
          </span>
        </motion.span>

        <div ref={fieldRef} aria-hidden="true" className="pointer-events-none absolute inset-(--pad) overflow-hidden rounded-lg">
          <canvas ref={canvasRef} className="absolute inset-0 size-full [image-rendering:pixelated]" />
        </div>

        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-0 flex items-center justify-center px-[calc(var(--handle)+var(--pad)*2)] text-base font-medium text-white transition-opacity duration-200 @min-[24rem]:text-lg",
            busy ? "opacity-100 delay-200" : "opacity-0",
          )}
        >
          <span ref={stampTextRef} dir="auto" className="max-w-full truncate">
            {state === "pending" ? label : confirmedLabel}
          </span>
        </span>

        <motion.button
          ref={handleRef}
          type="button"
          style={{ x }}
          disabled={disabled}
          aria-label={name}
          aria-disabled={busy || undefined}
          aria-describedby={busy ? undefined : hintId}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(event) => release(event.pointerId, true)}
          onPointerCancel={(event) => release(event.pointerId, false)}
          onLostPointerCapture={(event) => release(event.pointerId, false)}
          onKeyDown={onKeyDown}
          onKeyUp={onKeyUp}
          onBlur={cancelHold}
          onClick={onClick}
          className={cn(
            "absolute top-(--pad) left-(--pad) grid size-(--handle) touch-pan-y place-items-center rounded-lg transition-[background-color,color] duration-200",
            "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
            busy
              ? "bg-[#171717] text-white"
              : armed
                ? "bg-[#4a4a4a] text-white"
                : "bg-[#fdfdfd] text-[#171717] shadow-[0_1px_2px_rgb(0_0_0/0.08),0_3px_10px_-3px_rgb(0_0_0/0.18)]",
            busy || disabled ? "cursor-default" : "cursor-grab active:cursor-grabbing",
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "col-start-1 row-start-1 grid place-items-center transition-[opacity,scale] duration-200 motion-reduce:transition-none [&_svg]:size-5 @min-[24rem]:[&_svg]:size-6",
              busy || armed ? "scale-50 opacity-0" : "scale-100 opacity-100",
            )}
          >
            {icon ?? <ArrowRight />}
          </span>
          <span
            aria-hidden="true"
            className={cn(
              "col-start-1 row-start-1 grid place-items-center transition-[opacity,scale] duration-200 motion-reduce:transition-none",
              busy || armed ? "scale-100 opacity-100" : "scale-50 opacity-0",
            )}
          >
            <Check className="size-5 @min-[24rem]:size-6" />
          </span>
        </motion.button>

        <span id={hintId} className="sr-only">
          Drag the handle to the end of the track, or hold Enter or Space.
        </span>
        <span role="status" className="sr-only">
          {announcement}
        </span>
      </div>
    </div>
  );
}
