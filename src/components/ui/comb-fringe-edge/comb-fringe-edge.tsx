"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { observeTheme } from "@/lib/color";
import { runCanvasLoop, type CanvasLoop } from "@/lib/glyph/canvas-loop";
import { createRandom } from "@/lib/random";
import { cn } from "@/lib/utils";

/** Which edges carry lines. "both" is top and bottom. */
export type CombFringeSides = "top" | "bottom" | "both" | "frame";

/** Where the lines are longest along an edge. */
export type CombFringeProfile = "corners" | "flat" | "center";

export interface CombFringeEdgeProps {
  /** Which edges carry lines. "both" is top and bottom, "frame" is all four. @default "both" */
  edge?: CombFringeSides;
  /** Where the lines are longest: at both ends, evenly, or in the middle. Ignored while `values` is set. @default "corners" */
  profile?: CombFringeProfile;
  /** Depth of the fringe in px, 16 to 240. Half of it below 480 px of width. @default 80 */
  height?: number;
  /** Distance from one line to the next in px, 2 to 24. Widened by a third below 480 px. @default 3 */
  pitch?: number;
  /** Speed of the traveling wave. 1 crosses an edge in about five seconds, 0 holds it still. @default 1 */
  speed?: number;
  /** 0 to 1. Lets sound or activity drive the length of every line. Leave out for the resting length. */
  level?: number;
  /** One length from 0 to 1 per stretch of the edge, spread evenly along it, so the fringe reads as a quiet chart. */
  values?: number[];
  /** Let a pointer near an edge pull the lines toward it, like hair to a comb. @default true */
  interactive?: boolean;
  /** Seed of the broken pattern. The same seed always cuts the same lines. @default 1 */
  seed?: number;
  /** Stop on the current frame. @default false */
  paused?: boolean;
  /** Content of the section, drawn above the lines. */
  children?: ReactNode;
  /** Additional classes for the section. Its text color is the color of the lines. */
  className?: string;
}

/* ------------------------------------------------------------------------------------ the field */

type Side = "top" | "bottom" | "left" | "right";

/** The random cuts of one edge, and the lengths it is currently showing. */
interface Bank {
  key: string;
  cols: number;
  rows: number;
  /** Per column: how ragged its end is, how dark it is, and whether it is a heavy line. */
  jitter: Float32Array;
  tone: Float32Array;
  heavy: Uint8Array;
  /** Two rolls per 8 px cell: break it, and nick it. */
  cells: Float32Array;
  /** Resting length of each column, 0 to 1 of the depth, eased when the shape changes. */
  shape: Float32Array;
  fresh: boolean;
  /** Seed of the clumps and patches, which stays put while the edge is resized. */
  grain: number;
}

interface Comb {
  /** Position along the edge and distance from it, in px. */
  along: number;
  out: number;
  /** 0 to 1. */
  strength: number;
}

interface Paint {
  bank: Bank;
  side: Side;
  /** Canvas size in CSS px. */
  width: number;
  height: number;
  dpr: number;
  pitch: number;
  /** Width of a heavy line and of a fine one, in CSS px. */
  heavy: number;
  fine: number;
  profile: CombFringeProfile;
  /** Length factor from `level`. */
  gain: number;
  values: readonly number[] | undefined;
  /** Seconds of wave time. */
  time: number;
  /** 0 to 1, the entrance from the middle outward. */
  grow: number;
  comb: Comb | null;
  /** Cut the ends on the diagonal, so the four edges of a frame never cross. */
  miter: boolean;
  /** Seconds to ease the resting shape by; Infinity jumps to it. */
  ease: number;
}

const STEP = 8;
const WAVE_SECONDS = 5;
const PULL = 24;
const INKS = [0.16, 0.33, 0.46, 0.6] as const;

const clamp01 = (v: number) => (v > 0 ? (v < 1 ? v : 1) : 0);
const smooth = (v: number) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};
const fract = (v: number) => v - Math.floor(v);

/** Smooth value noise in [0, 1), for the clumps and the empty patches. */
function noise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const at = (a: number, b: number) => {
    let h = Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1) ^ seed;
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
  };
  const u = smooth(x - ix);
  const v = smooth(y - iy);
  const a = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * u;
  const b = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * u;
  return a + (b - a) * v;
}

function createBank(key: string, seed: string, cols: number, rows: number): Bank {
  const random = createRandom(seed);
  const jitter = new Float32Array(cols);
  const tone = new Float32Array(cols);
  const heavy = new Uint8Array(cols);
  const cells = new Float32Array(cols * rows * 2);
  for (let i = 0; i < cols; i++) {
    jitter[i] = random.next();
    tone[i] = random.next();
    heavy[i] = random.chance(0.22) ? 1 : 0;
    for (let k = 0; k < rows * 2; k++) cells[i * rows * 2 + k] = random.next();
  }
  const grain = createRandom(`${seed}:grain`).int(1, 1_000_000);
  return { key, cols, rows, jitter, tone, heavy, cells, shape: new Float32Array(cols), fresh: true, grain };
}

/** The resting length at `u` (0 to 1 along the edge), as a share of the depth. */
function shapeAt(profile: CombFringeProfile, u: number, length: number): number {
  if (profile === "flat") return 0.52;
  if (profile === "center") return 0.24 + 0.58 * Math.exp(-(((u - 0.5) / 0.22) ** 2));
  const reach = Math.max(56, length * 0.17);
  const d = Math.min(u, 1 - u) * length;
  return 0.33 + 0.53 * Math.exp(-((d / reach) ** 1.7));
}

/** `values` read at `u`, blending neighbors. */
function valueAt(values: readonly number[], u: number): number {
  const at = Math.min(values.length - 1, Math.max(0, u * values.length - 0.5));
  const low = Math.floor(at);
  const a = clamp01(values[low]);
  const b = clamp01(values[Math.min(values.length - 1, low + 1)]);
  return a + (b - a) * (at - low);
}

/** Paints one edge. Returns false while the resting shape is still moving. */
function paintSide(ctx: CanvasRenderingContext2D, paint: Paint): boolean {
  const { bank, side, width, height, dpr, pitch, values, time, grow, comb, miter } = paint;
  const across = side === "left" || side === "right";
  const length = across ? height : width;
  const depth = across ? width : height;
  ctx.clearRect(0, 0, Math.round(width * dpr), Math.round(height * dpr));

  const inks = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
  const chart = values !== undefined && values.length > 0;
  // The stronger stretch travels left to right and rests a moment outside the edge before it returns.
  const center = fract(time / WAVE_SECONDS + 0.2) * 1.7 - 0.35;
  const drift = time * 11;
  const share = 1 - Math.exp(-paint.ease / 0.14);
  let settled = true;

  for (let i = 0; i < bank.cols; i++) {
    const at = (i + 0.5) * pitch;
    const u = at / length;
    const goal = clamp01((chart ? valueAt(values, u) : shapeAt(paint.profile, u, length)) * paint.gain);
    let shape = bank.fresh || share === 1 ? goal : bank.shape[i] + (goal - bank.shape[i]) * share;
    if (Math.abs(goal - shape) > 0.004) settled = false;
    else shape = goal;
    bank.shape[i] = shape;

    const born = smooth((grow - 0.6 * Math.abs(u * 2 - 1)) / 0.4);
    if (born <= 0) continue;

    const wave = Math.exp(-(((u - center) / 0.15) ** 2));
    // Broad swells with small peaks on them.
    const clump = (noise(at / 54, time * 0.35, bank.grain) - 0.5) * 0.6 + (noise(at / 17, time * 0.5, bank.grain + 3) - 0.5) * 0.4;
    const ragged = chart ? 0.92 + bank.jitter[i] * 0.14 : 0.84 + bank.jitter[i] ** 2 * 0.34;
    let reach = (shape + (chart ? 0 : clump * 0.4)) * ragged * depth + wave * depth * 0.24 * (chart ? 0.35 : 0.55 + shape);

    let pull = 0;
    let lean = 0;
    if (comb && comb.strength > 0.001) {
      const d = comb.along - at;
      const near = smooth(1 - (comb.out - depth) / 56);
      pull = Math.exp(-((d / 46) ** 2)) * near * comb.strength;
      reach += pull * Math.min((PULL * depth) / 80, Math.max(0, comb.out + 8 - reach));
      lean = Math.max(-14, Math.min(14, d * 0.5)) * pull;
    }

    reach *= born;
    // A frame's edges meet on the diagonal.
    if (miter) reach = Math.min(reach, Math.min(at, length - at) + (across ? -pitch : pitch));
    reach = Math.min(depth, Math.max(0, reach));

    const steps = Math.round(reach / STEP);
    if (steps < 1) continue;

    const strong = wave > 0.85 || pull > 0.4;
    const line = bank.heavy[i] || strong ? paint.heavy : paint.fine;
    const thick = Math.max(1, Math.round(line * dpr));
    const dark = 0.4 + shape * 0.13 + wave * 0.24 + pull * 0.3 + (bank.tone[i] - 0.5) * 0.3;

    // A couple of cells past the end carry the odd loose tick.
    for (let k = 0; k < Math.min(bank.rows, steps + 3); k++) {
      const roll = bank.cells[(i * bank.rows + k) * 2];
      const nick = bank.cells[(i * bank.rows + k) * 2 + 1];
      const loose = k >= steps;
      let patch = false;
      if (loose) {
        if (born < 1 || roll > 0.035) continue;
      } else {
        const t = (k + 0.5) / steps;
        // Dense beside the edge, more and more broken toward the tip.
        if (roll > (k === 0 ? 0.98 : 0.99 - 0.28 * t * t * t)) continue;
        if (!chart) {
          // Patches where the cut almost ran out of ink, drifting slowly along the edge.
          const hole = noise((at - drift) / 30, (k + 0.5) / 2.4, bank.grain + 7) - (0.2 + shape * 0.14);
          if (hole < -0.17 && k > 0) continue;
          patch = hole < 0;
        }
      }
      const from = k * STEP + (loose ? 2 : 0);
      const size = loose ? 3 : nick < 0.05 ? STEP - 3 : nick < 0.16 ? STEP - 1 : STEP;
      const end = Math.min(depth, from + size);
      if (end <= from) continue;
      const ink = dark - (k / Math.max(1, steps)) * 0.14;
      const path = inks[patch ? 0 : ink < 0.33 ? 0 : ink < 0.47 ? 1 : ink < 0.68 ? 2 : 3];
      const shift = lean === 0 ? 0 : lean * Math.min(1, (k + 1) / steps) ** 1.7;
      const p = Math.round((at + shift - line / 2) * dpr);
      const a = Math.round(from * dpr);
      const b = Math.round(end * dpr);
      if (side === "top") path.rect(p, a, thick, b - a);
      else if (side === "bottom") path.rect(p, Math.round(height * dpr) - b, thick, b - a);
      else if (side === "left") path.rect(a, p, b - a, thick);
      else path.rect(Math.round(width * dpr) - b, p, b - a, thick);
    }
  }
  bank.fresh = false;

  for (let n = 0; n < INKS.length; n++) {
    ctx.globalAlpha = INKS[n];
    ctx.fill(inks[n]);
  }
  ctx.globalAlpha = 1;
  return settled;
}

/* ------------------------------------------------------------------------------------ component */

const SIDES: Record<CombFringeSides, readonly Side[]> = {
  top: ["top"],
  bottom: ["bottom"],
  both: ["top", "bottom"],
  frame: ["top", "bottom", "left", "right"],
};

const PLACE: Record<Side, string> = {
  top: "left-0 top-0 h-(--comb-depth) w-full @max-[30rem]/comb:h-[calc(var(--comb-depth)/2)]",
  bottom: "bottom-0 left-0 h-(--comb-depth) w-full @max-[30rem]/comb:h-[calc(var(--comb-depth)/2)]",
  left: "left-0 top-0 h-full w-(--comb-depth) @max-[30rem]/comb:w-[calc(var(--comb-depth)/2)]",
  right: "right-0 top-0 h-full w-(--comb-depth) @max-[30rem]/comb:w-[calc(var(--comb-depth)/2)]",
};

const within = (value: number, low: number, high: number, fallback: number) =>
  Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : fallback;

/**
 * A section edge cut into thin, broken lines with a slow wave running through them. The lines
 * take the section's text color, and the content sits above them.
 */
export function CombFringeEdge({
  edge = "both",
  profile = "corners",
  height = 80,
  pitch = 3,
  speed = 1,
  level,
  values,
  interactive = true,
  seed = 1,
  paused = false,
  children,
  className,
}: CombFringeEdgeProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const loopRef = useRef<CanvasLoop | null>(null);
  const settledRef = useRef(false);
  const liveRef = useRef({ profile, pitch, speed, level, values, interactive, seed, paused });

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const canvases = [...root.querySelectorAll<HTMLCanvasElement>(":scope > canvas[data-side]")];
    const banks = new Map<Side, Bank>();
    const comb = { x: 0, y: 0, toX: 0, toY: 0, strength: 0, to: 0 };
    let time = 0;
    let grow = 0;
    let gain: number | null = null;
    let since = 0;

    const gainFor = (value: number | undefined) =>
      value === undefined || !Number.isFinite(value) ? 1 : 0.24 + clamp01(value) * 1.06;

    const draw = (dt: number, still: boolean, dpr: number) => {
      const live = liveRef.current;
      // A still or paused fringe takes a new shape at once; a running one eases into it.
      const instant = still || live.paused;
      if (still || live.paused) grow = 1;
      else grow = Math.min(1, grow + dt / 0.7);
      time = still ? 0 : time + dt * (Number.isFinite(live.speed) ? live.speed : 0);

      const follow = instant ? 1 : 1 - Math.exp(-dt / 0.11);
      const goal = gainFor(live.level);
      let shown: number = gain ?? goal;
      shown += (goal - shown) * follow;
      if (Math.abs(goal - shown) < 0.004) shown = goal;
      gain = shown;
      comb.x += (comb.toX - comb.x) * follow;
      comb.y += (comb.toY - comb.y) * follow;
      comb.strength += ((still || !live.interactive ? 0 : comb.to) - comb.strength) * follow;
      if (Math.abs(comb.to - comb.strength) < 0.01) comb.strength = comb.to;

      const narrow = root.clientWidth < 480;
      const gap = within(live.pitch, 2, 24, 3) * (narrow ? 4 / 3 : 1);
      const ink = getComputedStyle(root).color;
      let settled = shown === goal && grow === 1 && comb.strength === comb.to;

      for (const canvas of canvases) {
        const side = canvas.dataset.side as Side;
        const width = canvas.clientWidth;
        const tall = canvas.clientHeight;
        const ctx = canvas.getContext("2d");
        if (!ctx || width < 1 || tall < 1) continue;
        const w = Math.round(width * dpr);
        const h = Math.round(tall * dpr);
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const across = side === "left" || side === "right";
        const cols = Math.ceil((across ? tall : width) / gap);
        const rows = Math.ceil((across ? width : tall) / STEP) + 1;
        const key = `${live.seed}:${side}:${cols}:${rows}`;
        let bank = banks.get(side);
        if (bank?.key !== key) {
          bank = createBank(key, `comb:${live.seed}:${side}`, cols, rows);
          banks.set(side, bank);
        }
        ctx.fillStyle = ink;
        const done = paintSide(ctx, {
          bank,
          side,
          width,
          height: tall,
          dpr,
          pitch: gap,
          heavy: narrow ? 1.5 : 2,
          fine: narrow ? 1.5 : 1,
          profile: live.profile,
          gain: shown,
          values: live.values,
          time,
          grow,
          comb:
            comb.strength > 0
              ? {
                  along: across ? comb.y : comb.x,
                  out: side === "top" ? comb.y : side === "bottom" ? root.clientHeight - comb.y : side === "left" ? comb.x : root.clientWidth - comb.x,
                  strength: comb.strength,
                }
              : null,
          miter: canvases.length === 4,
          ease: instant ? Infinity : dt,
        });
        settled = done && settled;
      }
      settledRef.current = settled;
    };

    // One loop drives every edge. The canvas it sizes is never attached or painted.
    const loop = runCanvasLoop({
      host: root,
      canvas: document.createElement("canvas"),
      rootMargin: "0px",
      isPaused: () => liveRef.current.paused || (liveRef.current.speed === 0 && settledRef.current),
      render: ({ dt, still, dpr }) => {
        since += dt;
        // Twenty frames a second: the lines are cut in steps, so more would only cost.
        if (dt > 0 && since < 0.048) return;
        const passed = dt > 0 ? since : 0;
        since = 0;
        draw(passed, still, dpr);
      },
    });
    loopRef.current = loop;
    const stopTheme = observeTheme(() => loop.redraw());

    const track = (event: PointerEvent) => {
      if (!liveRef.current.interactive) return;
      const rect = root.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      // Scaled back to layout px, so a transformed or zoomed parent still combs under the pointer.
      comb.toX = ((event.clientX - rect.left) * root.offsetWidth) / rect.width;
      comb.toY = ((event.clientY - rect.top) * root.offsetHeight) / rect.height;
      if (comb.strength === 0) {
        comb.x = comb.toX;
        comb.y = comb.toY;
      }
      comb.to = 1;
      settledRef.current = false;
      loop.wake();
    };
    const release = () => {
      comb.to = 0;
      settledRef.current = false;
      loop.wake();
    };
    const lift = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") release();
    };
    root.addEventListener("pointermove", track);
    root.addEventListener("pointerdown", track);
    root.addEventListener("pointerup", lift);
    root.addEventListener("pointerleave", release);
    root.addEventListener("pointercancel", release);

    return () => {
      loop.dispose();
      loopRef.current = null;
      stopTheme();
      root.removeEventListener("pointermove", track);
      root.removeEventListener("pointerdown", track);
      root.removeEventListener("pointerup", lift);
      root.removeEventListener("pointerleave", release);
      root.removeEventListener("pointercancel", release);
    };
  }, [edge]);

  // Props reach the running loop without rebuilding it, so the wave never jumps.
  useEffect(() => {
    liveRef.current = { profile, pitch, speed, level, values, interactive, seed, paused };
    settledRef.current = false;
    loopRef.current?.wake();
    loopRef.current?.redraw();
  }, [profile, pitch, speed, level, values, interactive, seed, paused, height, className]);

  return (
    <div
      ref={rootRef}
      className={cn("@container/comb relative isolate w-full overflow-hidden", !children && "min-h-56", className)}
      style={{ "--comb-depth": `${within(height, 16, 240, 80)}px` } as CSSProperties}
    >
      {SIDES[edge].map((side) => (
        <canvas key={side} data-side={side} aria-hidden="true" className={cn("pointer-events-none absolute -z-10", PLACE[side])} />
      ))}
      {children}
    </div>
  );
}
