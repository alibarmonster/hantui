/**
 * Puts one critter on a canvas and plays it: the loop while it works, the ending once, the look
 * toward you on errors and hover. All players step from one clock at 12 frames a second, which
 * only runs while at least one of them has something to move. Browser only.
 */

import { observeTheme } from "@/lib/color";
import { CRITTER_COLORS, CRITTER_COLS, CRITTER_ROWS, critterFrame, CRITTERS, type CritterName, type Gaze, type Pose } from "@/lib/critters";
import { createDotGrid } from "@/lib/dot-grid";

const FRAME_MS = 1000 / 12;
/** The longest wait for a good moment to stop: 7 frames, just under 600 ms. */
const FINISH_FRAMES = 7;

const ticking = new Set<() => void>();
let raf = 0;
let lastFrame = 0;

function run(now: number) {
  raf = requestAnimationFrame(run);
  const frame = Math.floor(now / FRAME_MS);
  if (frame === lastFrame) return;
  lastFrame = frame;
  ticking.forEach((tick) => tick());
}

function join(tick: () => void) {
  ticking.add(tick);
  if (!raf) raf = requestAnimationFrame(run);
}

function leave(tick: () => void) {
  ticking.delete(tick);
  if (!ticking.size && raf) {
    cancelAnimationFrame(raf);
    raf = 0;
  }
}

export interface CritterSettings {
  /** Which animal. */
  critter: CritterName;
  /** What its task is doing. */
  state: "running" | "done" | "error";
  /** 0 to 1, or undefined to stay in the middle. */
  progress: number | undefined;
  /** Holds the current picture. */
  paused: boolean;
  /** Color of the ground line. */
  line: string;
}

export interface CritterPlayer {
  update(next: CritterSettings): void;
  dispose(): void;
}

type Phase = "loop" | "finish" | "end" | "held" | "stopped";

export function createCritterPlayer(host: HTMLElement, canvas: HTMLCanvasElement, initial: CritterSettings): CritterPlayer {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const inks = (line: string) => [...CRITTER_COLORS.slice(0, -1), line];
  const grid = createDotGrid(canvas, { cols: CRITTER_COLS, rows: CRITTER_ROWS, cell: 1, colors: inks(initial.line), dot: 0.88 });

  let s = initial;
  let phase: Phase = "loop";
  let t = 0;
  let waited = 0;
  let gaze: Gaze | null = null;
  let visible = false;
  let shown = s.progress;
  let dpr = 1;

  /** Starts where a freshly mounted critter should be: a finished one shows its last frame. */
  const reset = () => {
    const art = CRITTERS[s.critter];
    phase = s.state === "done" ? "held" : s.state === "error" ? "stopped" : "loop";
    t = s.state === "done" ? art.end - 1 : art.rest[0];
    waited = 0;
  };

  const pose = (): Pose => {
    const art = CRITTERS[s.critter];
    if (gaze !== null) return { mode: "look", t: 0, gaze };
    if (s.state === "error") return { mode: "look", t: 0, gaze: 0 };
    // Reduced motion: one pose per state.
    if (reduced.matches) return s.state === "done" ? { mode: "end", t: art.end - 1, gaze: 0 } : { mode: "loop", t: art.rest[0], gaze: 0 };
    return { mode: phase === "end" || phase === "held" ? "end" : "loop", t, gaze: 0 };
  };

  const paint = () => {
    grid.color.set(critterFrame(s.critter, pose(), shown));
    grid.draw({ dpr });
  };

  const still = () => !visible || reduced.matches || s.paused;
  const moving = () => !still() && gaze === null && (phase === "loop" || phase === "finish" || phase === "end" || shown !== s.progress);

  const tick = () => {
    const art = CRITTERS[s.critter];
    if (s.progress !== undefined && shown !== undefined) {
      shown += (s.progress - shown) * 0.4;
      if (Math.abs(s.progress - shown) < 0.01) shown = s.progress;
    }
    if (phase === "finish" && (art.rest.includes(t) || waited >= FINISH_FRAMES)) {
      phase = "end";
      t = 0;
    } else if (phase === "loop" || phase === "finish") {
      t = (t + 1) % art.loop;
      waited++;
    } else if (phase === "end") {
      t = Math.min(art.end - 1, t + 1);
      if (t === art.end - 1) phase = "held";
    }
    paint();
    sync();
  };

  function sync() {
    if (moving()) join(tick);
    else leave(tick);
  }

  const resize = () => {
    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(width * dpr);
    const h = Math.round(height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      grid.invalidate();
    }
    grid.place({ cell: width / CRITTER_COLS });
    paint();
  };

  const look = (next: Gaze | null) => {
    if (next === gaze) return;
    gaze = next;
    paint();
    sync();
  };
  const onMove = (event: PointerEvent) => {
    const box = host.getBoundingClientRect();
    const across = (event.clientX - box.left) / Math.max(1, box.width);
    look(across < 0.4 ? -1 : across > 0.6 ? 1 : 0);
  };
  const onLeave = () => look(null);
  const onMotion = () => {
    sync();
    paint();
  };

  reset();
  resize();

  const sizes = new ResizeObserver(resize);
  sizes.observe(host);
  const sight = new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? true;
    sync();
  });
  sight.observe(host);
  const stopTheme = observeTheme(() => {
    grid.refresh();
    paint();
  });
  host.addEventListener("pointermove", onMove);
  host.addEventListener("pointerdown", onMove);
  host.addEventListener("pointerleave", onLeave);
  host.addEventListener("pointercancel", onLeave);
  reduced.addEventListener("change", onMotion);

  return {
    update(next) {
      const before = s;
      s = next;
      grid.setColors(inks(next.line));
      if (next.critter !== before.critter) reset();
      else if (next.state !== before.state) {
        if (next.state === "error") phase = "stopped";
        else if (next.state === "running") reset();
        else {
          // From a running loop, play on to a good moment first. After an error, end right away.
          phase = before.state === "running" ? "finish" : "end";
          if (phase === "end") t = 0;
          waited = 0;
        }
      }
      if (next.progress === undefined || shown === undefined || still()) shown = next.progress;
      paint();
      sync();
    },
    dispose() {
      leave(tick);
      sizes.disconnect();
      sight.disconnect();
      stopTheme();
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerdown", onMove);
      host.removeEventListener("pointerleave", onLeave);
      host.removeEventListener("pointercancel", onLeave);
      reduced.removeEventListener("change", onMotion);
    },
  };
}
