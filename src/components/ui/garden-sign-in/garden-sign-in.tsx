"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type CSSProperties, type ReactNode } from "react";
import { useReducedMotion } from "motion/react";
import { Volume2, VolumeX } from "lucide-react";
import type { CrayonPart, CrayonSurface } from "@/lib/crayon";
import type { GardenActionOffset, GardenActor, GardenModule, GardenMood } from "@/lib/garden/motion";
import type { scene as bellScene } from "@/lib/garden/scenes/bell";
import type { scene as bouquetScene } from "@/lib/garden/scenes/bouquet";
import type { scene as branchScene } from "@/lib/garden/scenes/branch";
import type { scene as hareScene } from "@/lib/garden/scenes/hare";
import type { scene as pathScene } from "@/lib/garden/scenes/path";
import type { scene as rainScene } from "@/lib/garden/scenes/rain";
import type { scene as seedScene } from "@/lib/garden/scenes/seed";
import type { scene as welcomeScene } from "@/lib/garden/scenes/welcome";
import type { GardenRect, GardenScene } from "@/lib/garden/types";
import { pressGrain, renderGardenSprite, renderGrainTile } from "@/lib/garden/wax";
import { duration } from "@/lib/motion";
import { hashSeed } from "@/lib/random";
import { cn } from "@/lib/utils";

/** The eight gardens. */
export type GardenSceneId = "welcome" | "bouquet" | "rain" | "path" | "seed" | "branch" | "bell" | "hare";

/** What the sign-in is doing. */
export type GardenSignInState = GardenMood;

/** A small link under the button. */
export interface GardenSignInLink {
  /** Link text. */
  label: string;
  /** Where it goes. */
  href: string;
}

export interface GardenSignInProps extends Omit<ComponentProps<"section">, "children" | "title"> {
  /** Which garden to show. `"daily"` picks one from `date`, `"random"` from `seed`. @default "rain" */
  scene?: GardenSceneId | "daily" | "random";
  /** Day used by `scene="daily"`, as `YYYY-MM-DD` or a `Date`. Pass it from the server so both sides agree. */
  date?: string | Date;
  /** Varies the drawing, and picks the scene when `scene="random"`. */
  seed?: string | number;
  /** Controlled state of the sign-in. */
  state?: GardenSignInState;
  /** First state when uncontrolled. @default "idle" */
  defaultState?: GardenSignInState;
  /** Called when the button, Cancel or a returned promise changes the state. */
  onStateChange?: (state: GardenSignInState) => void;
  /** Headline, before the italic part. Each scene has its own. */
  title?: string;
  /** The end of the headline, set in italics. Only used with your own `title`, or to replace the scene's. */
  emphasis?: string;
  /** Text of the button. @default "Continue in browser" */
  actionLabel?: string;
  /** Called when the button is pressed. Return a promise to move to success or error when it settles. */
  onContinue?: () => void | Promise<unknown>;
  /** Called when Cancel is pressed while waiting. */
  onCancel?: () => void;
  /** The line under the button while idle. @default "You will come back here signed in." */
  note?: ReactNode;
  /** The line under the button in the error state. Say what happened. @default "That did not work. Please try again." */
  errorMessage?: ReactNode;
  /** The small links. Pass an empty list to leave them out. */
  links?: readonly GardenSignInLink[];
  /** Your name or logo above the headline. */
  brand?: ReactNode;
  /** Whether the chimes are on. Only scenes that chime show the switch. */
  sound?: boolean;
  /** First sound setting when uncontrolled. @default false */
  defaultSound?: boolean;
  /** Called when the sound switch is pressed. */
  onSoundChange?: (sound: boolean) => void;
  /** Your own form in place of the button. The component never reads it. */
  children?: ReactNode;
}

type Arrangement = "left" | "center" | "top" | "middle" | "low" | "card";

interface Look {
  background: string;
  ink: string;
  button: string;
  buttonInk: string;
  title: string;
  emphasis: string;
  arrange: Arrangement;
}

const DARK = "#1d1b24";
const PAPER = "#fbf5e6";

/** Colors and words are here, not in the scene modules, so the page is right before any art loads. */
const LOOKS: Record<GardenSceneId, Look> = {
  welcome: { background: "#f4eee0", ink: DARK, button: DARK, buttonInk: PAPER, title: "Open", emphasis: "up.", arrange: "center" },
  bouquet: { background: "#6f2431", ink: PAPER, button: PAPER, buttonInk: DARK, title: "Something for", emphasis: "you.", arrange: "middle" },
  rain: { background: "#f8f3e7", ink: DARK, button: DARK, buttonInk: PAPER, title: "Water", emphasis: "me.", arrange: "left" },
  path: { background: "#0f4a3c", ink: PAPER, button: PAPER, buttonInk: DARK, title: "This way,", emphasis: "please.", arrange: "top" },
  seed: { background: "#8fcbe8", ink: DARK, button: DARK, buttonInk: PAPER, title: "Make a", emphasis: "wish.", arrange: "left" },
  branch: { background: "#93cbc3", ink: DARK, button: "#4a1016", buttonInk: PAPER, title: "Give it a", emphasis: "shake.", arrange: "low" },
  bell: { background: "#9aa0dc", ink: DARK, button: PAPER, buttonInk: DARK, title: "Pull the", emphasis: "cord.", arrange: "low" },
  hare: { background: "#e2560f", ink: PAPER, button: "#f9b12b", buttonInk: DARK, title: "Keep", emphasis: "up.", arrange: "card" },
};

const SCENES = Object.keys(LOOKS) as GardenSceneId[];

const LOADERS: Record<GardenSceneId, () => Promise<{ scene: GardenModule }>> = {
  welcome: (): Promise<{ scene: typeof welcomeScene }> => import("@/lib/garden/scenes/welcome"),
  bouquet: (): Promise<{ scene: typeof bouquetScene }> => import("@/lib/garden/scenes/bouquet"),
  rain: (): Promise<{ scene: typeof rainScene }> => import("@/lib/garden/scenes/rain"),
  path: (): Promise<{ scene: typeof pathScene }> => import("@/lib/garden/scenes/path"),
  seed: (): Promise<{ scene: typeof seedScene }> => import("@/lib/garden/scenes/seed"),
  branch: (): Promise<{ scene: typeof branchScene }> => import("@/lib/garden/scenes/branch"),
  bell: (): Promise<{ scene: typeof bellScene }> => import("@/lib/garden/scenes/bell"),
  hare: (): Promise<{ scene: typeof hareScene }> => import("@/lib/garden/scenes/hare"),
};

/** Narrow screens keep the words at the bottom; wider ones follow each scene's free space. */
const PLACE: Record<Arrangement, string> = {
  left: "@[40rem]:top-[13%] @[40rem]:left-[6%] @[40rem]:w-[min(29.375rem,36%)]",
  middle: "@[40rem]:top-[24%] @[40rem]:left-[6%] @[40rem]:w-[min(29.375rem,36%)]",
  low: "@[40rem]:bottom-[8%] @[40rem]:left-[6%] @[40rem]:w-[min(29.375rem,36%)]",
  center: "@[40rem]:top-1/2 @[40rem]:left-1/2 @[40rem]:w-[min(25rem,90%)] @[40rem]:-translate-x-1/2 @[40rem]:-translate-y-1/2 @[40rem]:items-center @[40rem]:text-center",
  top: "@[40rem]:top-[6%] @[40rem]:left-1/2 @[40rem]:w-[min(31.25rem,90%)] @[40rem]:-translate-x-1/2 @[40rem]:items-center @[40rem]:text-center",
  // The hare's scene paints a ragged card at exactly this place; the same color sits here before the art.
  card: "absolute inset-x-3 top-[60%] bottom-[1.5%] justify-center bg-[#221d27] py-3 @[40rem]:top-[40%] @[40rem]:right-auto @[40rem]:bottom-[7%] @[40rem]:left-[4%] @[40rem]:w-[min(27.5rem,36%)] @[40rem]:px-7",
};

const HEADLINE: Record<Arrangement, string> = {
  left: "@[40rem]:text-[clamp(3rem,7.2cqw,6.5rem)]",
  middle: "@[40rem]:text-[clamp(3rem,6.4cqw,5.75rem)]",
  low: "@[40rem]:text-[clamp(3rem,6.4cqw,5.75rem)]",
  center: "@[40rem]:text-[clamp(2.75rem,5.5cqw,5rem)]",
  top: "@[40rem]:text-[clamp(2.75rem,5.5cqw,5rem)]",
  card: "@[40rem]:text-[clamp(2.25rem,4.4cqw,3.75rem)]",
};

const DEFAULT_LINKS: readonly GardenSignInLink[] = [
  { label: "Terms", href: "#terms" },
  { label: "Privacy", href: "#privacy" },
];

const FOCUS = "focus-visible:ring-2 focus-visible:ring-(--garden-ink) focus-visible:ring-offset-2 focus-visible:ring-offset-(--garden-ground)";

/** The scene for a day or a seed. Never reads the clock. */
function pickScene(scene: GardenSceneId | "daily" | "random", date: string | Date | undefined, seed: string | number): GardenSceneId {
  if (scene !== "daily" && scene !== "random") return scene;
  if (scene === "daily" && date !== undefined) {
    const time = typeof date === "string" ? Date.parse(date.slice(0, 10)) : date.getTime();
    if (Number.isFinite(time)) return SCENES[((Math.floor(time / 86_400_000) % SCENES.length) + SCENES.length) % SCENES.length];
  }
  return SCENES[hashSeed(seed) % SCENES.length];
}

interface GardenHandles {
  /** Draws again and restarts the loop if it sleeps. */
  wake(): void;
}

export function GardenSignIn({
  scene = "rain",
  date,
  seed,
  state,
  defaultState = "idle",
  onStateChange,
  title,
  emphasis,
  actionLabel = "Continue in browser",
  onContinue,
  onCancel,
  note = "You will come back here signed in.",
  errorMessage = "That did not work. Please try again.",
  links = DEFAULT_LINKS,
  brand,
  sound,
  defaultSound = false,
  onSoundChange,
  children,
  className,
  style,
  ...props
}: GardenSignInProps) {
  const id = pickScene(scene, date, seed ?? "garden");
  const look = LOOKS[id];
  const art = seed ?? id;

  const [ownState, setOwnState] = useState<GardenSignInState>(defaultState);
  const [ownSound, setOwnSound] = useState(defaultSound);
  const [chiming, setChiming] = useState<GardenSceneId | null>(null);
  const current = state ?? ownState;
  const soundOn = sound ?? ownSound;
  const reduceMotion = useReducedMotion();
  const hasForm = children !== undefined && children !== null;

  const rootRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const moverRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const handles = useRef<GardenHandles | null>(null);
  const live = useRef({ mood: current, sound: soundOn, form: hasForm });
  const attempt = useRef(0);
  const cancelFocused = useRef(false);

  useEffect(() => {
    live.current = { mood: current, sound: soundOn, form: hasForm };
    handles.current?.wake();
  }, [current, soundOn, hasForm]);

  // Cancel disappears with the waiting state; focus moves to the button instead of the page.
  useLayoutEffect(() => {
    if (current === "waiting" || !cancelFocused.current) return;
    cancelFocused.current = false;
    (buttonRef.current ?? rootRef.current)?.focus();
  }, [current]);

  useEffect(
    () => () => {
      // A promise that settles after unmount changes nothing.
      attempt.current = -1;
      void audioRef.current?.close();
      audioRef.current = null;
    },
    [],
  );

  // The whole garden: load the scene, draw its parts in idle time, then move them.
  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!root || !canvas || !ctx) return;
    const still = Boolean(reduceMotion);
    const mover = moverRef.current;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let disposed = false;
    let module_: GardenModule | null = null;
    let garden: GardenScene | null = null;
    let actor: GardenActor | null = null;
    let grain: CrayonSurface | null = null;
    const pictures = new Map<string, CrayonPart>();
    const born = new Map<string, number>();
    let queue: string[] = [];
    let waitAll = false;
    let built = [0, 0, 0, 0, 0];
    let frame = 0;
    let idle = 0;
    let timer = 0;
    let resizeTimer = 0;
    let last = 0;
    let time = 0;
    let visible = false;
    let pointer: { x: number; y: number } | null = null;
    let held: number | null = null;
    const canIdle = typeof window.requestIdleCallback === "function";

    const ready = () => visible && !document.hidden;

    const follow = (offset?: GardenActionOffset) => {
      if (!mover) return;
      mover.style.transform = offset && !live.current.form ? `translate(${offset.x.toFixed(2)}px, ${offset.y.toFixed(2)}px) rotate(${offset.rotation.toFixed(4)}rad)` : "";
    };

    /** Returns `true` while some part is still fading in. */
    const draw = (now: number, posed: boolean) => {
      if (!garden || !actor) return false;
      ctx.clearRect(0, 0, garden.width, garden.height);
      if (waitAll && queue.length) return false;
      actor.paint?.(ctx);
      let fading = false;
      for (const part of garden.parts) {
        const picture = pictures.get(part.sprite);
        if (!picture) continue;
        const at = posed ? actor.pose(part) : part;
        if (!at || at.scale <= 0) continue;
        const alpha = still ? 1 : Math.min(1, (now - born.get(part.sprite)!) / (duration.slow * 1000));
        if (alpha < 1) fading = true;
        ctx.globalAlpha = Math.max(0, alpha);
        picture.draw(ctx, at.x, at.y, at.rotation, at.scale);
      }
      ctx.globalAlpha = 1;
      if (grain) pressGrain(ctx, grain, garden.width, garden.height);
      return fading;
    };

    const ring = (pitches: readonly number[]) => {
      const audio = audioRef.current;
      if (!audio || !live.current.sound) return;
      pitches.forEach((pitch, i) => {
        const start = audio.currentTime + i * 0.04;
        const tone = audio.createOscillator();
        const volume = audio.createGain();
        tone.frequency.value = pitch;
        volume.gain.setValueAtTime(0.0001, start);
        volume.gain.exponentialRampToValueAtTime(0.07, start + 0.02);
        volume.gain.exponentialRampToValueAtTime(0.0001, start + 1.4);
        tone.connect(volume).connect(audio.destination);
        tone.start(start);
        tone.stop(start + 1.5);
      });
    };

    const tick = (now: number) => {
      frame = 0;
      if (!actor) return;
      let rest = Math.min(0.25, Math.max(0, (now - last) / 1000));
      last = now;
      const holding = waitAll && queue.length > 0;
      let moving = false;
      if (!holding) {
        // A slow frame takes several small steps, so the garden keeps real time on slow devices.
        do {
          const dt = Math.min(0.05, rest);
          rest -= dt;
          time += dt;
          moving = actor.step({ dt, time, pointer, mood: live.current.mood });
        } while (rest > 0.001);
      }
      const fading = draw(now, true);
      follow(actor.action?.());
      const pitches = actor.chimes?.();
      if (pitches?.length) ring(pitches);
      if (moving || fading) frame = requestAnimationFrame(tick);
    };

    const wake = () => {
      if (!actor || !ready()) return;
      if (still) {
        // A still picture: at rest, or settled into the drooped pose when something went wrong.
        const wilted = live.current.mood === "error";
        if (wilted) for (let i = 0; i < 150; i++) actor.step({ dt: 1 / 30, time: i / 30, pointer: null, mood: "error" });
        draw(performance.now(), wilted);
        follow();
        return;
      }
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };

    const sleep = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };

    /** Draws a few crayon pictures whenever the browser has a moment. */
    const pump = () => {
      if (idle || timer || !queue.length || !garden || !ready()) return;
      const work = (timeLeft: () => number) => {
        idle = 0;
        timer = 0;
        if (disposed || !garden) return;
        do {
          const name = queue.shift()!;
          const sprite = garden.sprites[name];
          const picture = sprite ? renderGardenSprite(sprite, { dpr }) : null;
          if (picture) {
            pictures.set(name, picture);
            born.set(name, performance.now());
          }
        } while (queue.length && timeLeft() > 6);
        if (!still || !queue.length) wake();
        pump();
      };
      if (canIdle) idle = window.requestIdleCallback((deadline) => work(() => deadline.timeRemaining()), { timeout: 200 });
      else timer = window.setTimeout(() => work(() => 0), 16);
    };

    const stopPump = () => {
      if (idle) window.cancelIdleCallback(idle);
      window.clearTimeout(timer);
      idle = 0;
      timer = 0;
    };

    const measure = (): [number, number, GardenRect | undefined] => {
      const box = root.getBoundingClientRect();
      const slot = slotRef.current?.getBoundingClientRect();
      const action = slot && slot.width ? { x: Math.round(slot.left - box.left), y: Math.round(slot.top - box.top), width: Math.round(slot.width), height: Math.round(slot.height) } : undefined;
      return [root.clientWidth, root.clientHeight, action];
    };

    const clear = () => {
      stopPump();
      sleep();
      for (const picture of pictures.values()) picture.dispose();
      pictures.clear();
      born.clear();
      queue = [];
      actor = null;
      garden = null;
      held = null;
      follow();
    };

    const build = () => {
      if (disposed || !module_) return;
      const [width, height, action] = measure();
      if (!width || !height) return;
      const next = [width, height, action?.x ?? 0, action?.y ?? 0, action?.width ?? 0];
      // Small shifts, such as a phone's toolbar, keep the garden that is there.
      if (garden && next.every((value, i) => Math.abs(value - built[i]) < 9)) return;
      built = next;
      clear();
      garden = module_.layout(width, height, art, action);
      actor = module_.act(garden, art);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const order = [...garden.parts].sort((a, b) => (garden!.groups[a.group]?.order ?? 0) - (garden!.groups[b.group]?.order ?? 0));
      queue = [...new Set(order.map((part) => part.sprite))];
      // A scene of a few big pictures starts its motion only once it can all be seen.
      waitAll = still || queue.length <= 16;
      time = 0;
      setChiming(actor.chimes ? id : null);
      pump();
      wake();
    };

    const resize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(build, 200);
    };

    const point = (event: PointerEvent) => {
      const box = root.getBoundingClientRect();
      return { x: event.clientX - box.left, y: event.clientY - box.top };
    };
    const move = (event: PointerEvent) => {
      pointer = point(event);
      if (event.pointerId === held) actor?.drag?.(pointer.x, pointer.y);
      wake();
    };
    const leave = () => {
      if (held !== null) return;
      pointer = null;
      wake();
    };
    const down = (event: PointerEvent) => {
      if (still || event.button !== 0 || !(event.target instanceof Element)) return;
      if (event.target.closest("a,button,input,select,textarea,label,[data-garden-ui]")) return;
      if (live.current.sound) audioRef.current ??= new AudioContext();
      pointer = point(event);
      if (actor?.press?.(pointer.x, pointer.y)) {
        held = event.pointerId;
        root.setPointerCapture(event.pointerId);
        root.style.cursor = "grabbing";
        event.preventDefault();
      }
      wake();
    };
    const up = (event: PointerEvent) => {
      if (event.pointerId === held) {
        held = null;
        root.style.cursor = "";
        actor?.release?.();
      }
      if (event.pointerType === "touch") pointer = null;
      wake();
    };
    // Only a finger that caught something stops the page from scrolling.
    const touch = (event: TouchEvent) => {
      if (held !== null) event.preventDefault();
    };

    const resume = () => {
      if (ready()) {
        pump();
        wake();
      } else {
        stopPump();
        sleep();
      }
    };

    const seen = new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1]?.isIntersecting ?? false;
      resume();
    });
    seen.observe(root);
    const sized = new ResizeObserver(resize);
    sized.observe(root);
    document.addEventListener("visibilitychange", resume);
    root.addEventListener("pointermove", move, { passive: true });
    root.addEventListener("pointerleave", leave);
    root.addEventListener("pointerdown", down);
    root.addEventListener("pointerup", up);
    root.addEventListener("pointercancel", up);
    root.addEventListener("touchmove", touch, { passive: false });
    handles.current = { wake };

    LOADERS[id]().then(
      (loaded) => {
        if (disposed) return;
        module_ = loaded.scene;
        grain = renderGrainTile({ dpr });
        build();
        // The button can move once the headline's font arrives.
        void document.fonts?.ready.then(resize);
      },
      // Without the art the flat color and the sign-in still work.
      () => {},
    );

    return () => {
      disposed = true;
      handles.current = null;
      window.clearTimeout(resizeTimer);
      seen.disconnect();
      sized.disconnect();
      document.removeEventListener("visibilitychange", resume);
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerleave", leave);
      root.removeEventListener("pointerdown", down);
      root.removeEventListener("pointerup", up);
      root.removeEventListener("pointercancel", up);
      root.removeEventListener("touchmove", touch);
      root.style.cursor = "";
      clear();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      grain?.release?.();
    };
  }, [id, art, reduceMotion]);

  function change(next: GardenSignInState) {
    if (state === undefined) setOwnState(next);
    onStateChange?.(next);
  }

  function proceed() {
    if (current === "success") return;
    const run = ++attempt.current;
    change("waiting");
    const result = onContinue?.();
    if (result && typeof result.then === "function") {
      result.then(
        () => run === attempt.current && change("success"),
        () => run === attempt.current && change("error"),
      );
    }
  }

  function cancel() {
    attempt.current++;
    cancelFocused.current = false;
    (buttonRef.current ?? rootRef.current)?.focus();
    change("idle");
    onCancel?.();
  }

  function toggleSound() {
    const next = !soundOn;
    if (next) {
      audioRef.current ??= new AudioContext();
      void audioRef.current.resume();
    }
    if (sound === undefined) setOwnSound(next);
    onSoundChange?.(next);
  }

  const headline = title ?? look.title;
  const accent = emphasis ?? (title === undefined ? look.emphasis : undefined);
  const card = look.arrange === "card";
  const centered = look.arrange === "center" || look.arrange === "top";
  const label = current === "waiting" ? "Open browser again" : current === "success" ? "Signed in" : current === "error" ? "Try again" : actionLabel;
  const message = current === "waiting" ? "Waiting for you in your browser." : current === "success" ? "You are signed in." : current === "error" ? errorMessage : note;

  return (
    <section
      ref={rootRef}
      tabIndex={-1}
      data-state={current}
      className={cn("@container relative isolate h-svh min-h-[36rem] w-full touch-pan-y overflow-hidden focus-visible:ring-2 focus-visible:ring-ring", className)}
      style={
        {
          backgroundColor: look.background,
          color: look.ink,
          "--garden-ground": card ? "#221d27" : look.background,
          "--garden-ink": look.ink,
          ...style,
        } as CSSProperties
      }
      {...props}
    >
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 -z-10 size-full" />

      <div className="pointer-events-none absolute inset-0 flex flex-col justify-end">
        <div
          data-garden-ui={card ? "" : undefined}
          className={cn("relative flex flex-col items-stretch px-5 pb-5 @[40rem]:absolute @[40rem]:items-start @[40rem]:px-0 @[40rem]:pb-0", card && "pointer-events-auto", PLACE[look.arrange])}
        >
          {brand ? <div className={cn("pointer-events-auto mb-3 flex w-fit items-center gap-2 text-sm font-semibold", centered && "@[40rem]:self-center")}>{brand}</div> : null}
          <h1
            className={cn(
              "font-serif text-[clamp(2.5rem,12cqw,3.5rem)] leading-[0.98] font-normal tracking-[-0.02em] text-balance transition-transform duration-500 motion-reduce:transition-none",
              HEADLINE[look.arrange],
              centered ? "origin-bottom" : "origin-bottom-left",
              current === "waiting" && "scale-[0.84]",
            )}
          >
            {headline}
            {accent ? (
              <>
                {" "}
                <em className={cn("italic", card && "text-[#f9b12b]")}>{accent}</em>
              </>
            ) : null}
          </h1>

          <div ref={slotRef} className={cn("pointer-events-auto mt-5 w-full", !hasForm && "@[40rem]:w-fit @[40rem]:min-w-58")}>
            <div ref={moverRef} data-garden-ui="">
              {hasForm ? (
                children
              ) : (
                <button
                  ref={buttonRef}
                  type="button"
                  onClick={proceed}
                  aria-disabled={current === "success" || undefined}
                  className={cn("inline-flex min-h-12 w-full cursor-pointer items-center justify-center rounded-xl px-8 text-base font-medium transition-transform duration-150 active:scale-[0.98] aria-disabled:cursor-default motion-reduce:transition-none", FOCUS)}
                  style={{ backgroundColor: look.button, color: look.buttonInk }}
                >
                  {label}
                </button>
              )}
            </div>
          </div>

          <p role="status" aria-atomic="true" className="mt-3 min-h-5 text-sm font-medium">
            {message}
          </p>

          <div className={cn("pointer-events-auto mt-1 flex min-h-11 flex-wrap items-center gap-x-4 text-[13px]", centered && "@[40rem]:justify-center")}>
            {current === "waiting" ? (
              <button
                type="button"
                onClick={cancel}
                onFocus={() => {
                  cancelFocused.current = true;
                }}
                onBlur={(event) => {
                  if (event.relatedTarget) cancelFocused.current = false;
                }}
                className={cn("inline-flex min-h-11 min-w-11 cursor-pointer items-center rounded-md font-semibold underline underline-offset-4", FOCUS)}
              >
                Cancel
              </button>
            ) : null}
            {links.map((link) => (
              <a key={link.label} href={link.href} className={cn("inline-flex min-h-11 min-w-11 items-center rounded-md underline underline-offset-4", FOCUS)}>
                {link.label}
              </a>
            ))}
          </div>
        </div>
      </div>

      {chiming === id ? (
        <button
          type="button"
          onClick={toggleSound}
          aria-pressed={soundOn}
          className={cn("absolute top-3 right-3 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-4 text-[13px] font-medium motion-reduce:hidden", FOCUS)}
          style={{ backgroundColor: look.background }}
        >
          {soundOn ? <Volume2 aria-hidden="true" className="size-4" /> : <VolumeX aria-hidden="true" className="size-4" />}
          Sound
        </button>
      ) : null}
    </section>
  );
}
