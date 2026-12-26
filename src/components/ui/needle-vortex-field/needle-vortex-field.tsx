"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cssColorToRgb, mixOklch, observeTheme, type Vec3 } from "@/lib/color";
import { runCanvasLoop, type CanvasLoop } from "@/lib/glyph/canvas-loop";
import { hashSeed } from "@/lib/random";
import { cn } from "@/lib/utils";

/** How the needles lie: around the center, out of it, or along seeded wind. */
export type NeedleVortexMode = "swirl" | "radial" | "flow";

/** A center of the field, as shares of the width and height (0 to 1). */
export interface NeedleCenter {
  /** Share of the width from the left edge, 0 to 1. */
  x: number;
  /** Share of the height from the top edge, 0 to 1. */
  y: number;
}

export interface NeedleVortexFieldProps {
  /** Needle direction: tangent to the center, pointing out of it, or following seeded noise like wind over grass. @default "swirl" */
  mode?: NeedleVortexMode;
  /** Up to three fixed centers; where they meet the needles average out. Without it one center drifts on a slow figure eight. */
  centers?: readonly NeedleCenter[];
  /** Move the first center with the mouse, or with a finger while it drags. @default true */
  followPointer?: boolean;
  /** Grid spacing in px. Grows by a fifth below 640 px width, and further if the field would pass 4,000 needles. @default 20 */
  pitch?: number;
  /** Needle length in px. @default 12 */
  length?: number;
  /** Needle thickness in px in the middle distance; near needles are heavier. @default 2.5 */
  thickness?: number;
  /** Colors by distance from a center, as any CSS colors: `[near, mid, far]`. Defaults suit the light and dark theme. */
  colors?: readonly [near: string, mid: string, far: string];
  /** Share of the height that fades out at the top and at the bottom, 0 to 0.5. @default 0.2 */
  fade?: number;
  /** Seed of the wind in `flow` mode and of the drift phase. @default 1 */
  seed?: number;
  /** Stop all movement on the current frame. @default false */
  paused?: boolean;
  /** Real DOM content laid over the field. */
  children?: ReactNode;
  /** Additional classes for the root, which is at least 360 px tall. */
  className?: string;
}

/* ----------------------------------------------------------------------------- field (no React) */

const MAX_NEEDLES = 4000;
const SHADES = 8;
const LEVEL_ALPHA = [1, 0.68, 0.42, 0.2] as const;
/** Outer radius of each shade, in grid pitches. */
const SHADE_REACH = [1.8, 2.6, 3.4, 5.6, 7.6, 11, 19] as const;
const SHADE_WEIGHT = [1.45, 1.38, 1.26, 1.18, 1.1, 1.04, 1, 0.92] as const;
const PULSE_SPEED = 620;

/** Typed arrays for every needle of one layout. */
export interface NeedleGrid {
  width: number;
  height: number;
  pitch: number;
  count: number;
  x: Float32Array;
  y: Float32Array;
  angle: Float32Array;
  velocity: Float32Array;
  /** 0 is the darkest, nearest shade. */
  shade: Uint8Array;
  /** Edge fade bucket; 4 is invisible. */
  level: Uint8Array;
  /** 1 lies flat, 0 stands on end (a dot). */
  stretch: Float32Array;
}

/** A centered grid that covers the box, with the pitch raised if it would pass 4,000 needles. */
export function createNeedleGrid(width: number, height: number, pitch: number, fade: number): NeedleGrid {
  const step = Math.max(6, pitch, Math.sqrt((width * height) / (MAX_NEEDLES * 0.9)));
  const cols = Math.max(1, Math.ceil(width / step));
  const rows = Math.max(1, Math.ceil(height / step));
  const count = Math.min(MAX_NEEDLES, cols * rows);
  const grid: NeedleGrid = {
    width,
    height,
    pitch: step,
    count,
    x: new Float32Array(count),
    y: new Float32Array(count),
    angle: new Float32Array(count),
    velocity: new Float32Array(count),
    shade: new Uint8Array(count),
    level: new Uint8Array(count),
    stretch: new Float32Array(count),
  };
  const left = (width - (cols - 1) * step) / 2;
  const top = (height - (rows - 1) * step) / 2;
  const band = height * Math.min(0.5, Math.max(0, fade));
  for (let i = 0; i < count; i++) {
    const x = left + (i % cols) * step;
    const y = top + Math.floor(i / cols) * step;
    grid.x[i] = x;
    grid.y[i] = y;
    grid.stretch[i] = 1;
    const t = band > 0 ? Math.min(1, Math.max(0, Math.min(y, height - y) / band)) : 1;
    const alpha = t * t * (3 - 2 * t);
    grid.level[i] = alpha > 0.84 ? 0 : alpha > 0.55 ? 1 : alpha > 0.3 ? 2 : alpha > 0.08 ? 3 : 4;
  }
  return grid;
}

function valueNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const at = (a: number, b: number) => {
    let h = Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1) ^ seed;
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
  };
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * u;
  const b = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * u;
  return a + (b - a) * v;
}

/** What the field is told each frame. */
export interface NeedleStep {
  mode: NeedleVortexMode;
  /** Centers in px. */
  centers: readonly NeedleCenter[];
  /** Radii in px of the click rings still travelling. */
  pulses: readonly number[];
  seed: number;
  /** Wind clock in seconds. */
  time: number;
  /** Seconds to advance; `instant` ignores it. */
  dt: number;
  /** Put every needle on its goal without springs. */
  instant: boolean;
}

/** Turns every needle towards its goal on a spring that is softer the farther out it is. Returns true when all are still. */
export function stepNeedleGrid(grid: NeedleGrid, step: NeedleStep): boolean {
  const { mode, centers, pulses, seed, time, dt, instant } = step;
  const noiseSeed = hashSeed(seed);
  const substeps = Math.max(1, Math.ceil(dt / 0.017));
  const h = dt / substeps;
  let still = true;

  for (let i = 0; i < grid.count; i++) {
    const x = grid.x[i];
    const y = grid.y[i];
    let nearest = Infinity;
    // Needles have no head, so directions are averaged at twice the angle.
    let cos2 = 0;
    let sin2 = 0;
    for (let c = 0; c < centers.length; c++) {
      const dx = x - centers[c].x;
      const dy = y - centers[c].y;
      const d2 = dx * dx + dy * dy;
      nearest = Math.min(nearest, Math.sqrt(d2));
      const weight = 1 / (d2 + grid.pitch * grid.pitch * 0.5);
      const a = Math.atan2(dy, dx) + (mode === "radial" ? 0 : Math.PI / 2);
      cos2 += Math.cos(2 * a) * weight;
      sin2 += Math.sin(2 * a) * weight;
    }
    const rings = nearest / grid.pitch;
    let goal = Math.atan2(sin2, cos2) / 2;
    if (mode === "flow") {
      const wind = (valueNoise(x / 190 - time * 0.11, y / 190 + time * 0.03, noiseSeed) - 0.5) * 3.6 + (valueNoise(x / 70 - time * 0.4, y / 70, noiseSeed + 7) - 0.5) * 0.9 - 0.25;
      const near = Math.max(0, 1 - rings / 7);
      const mix = near * near * (3 - 2 * near);
      goal = Math.atan2(Math.sin(2 * wind) * (1 - mix) + Math.sin(2 * goal) * mix, Math.cos(2 * wind) * (1 - mix) + Math.cos(2 * goal) * mix) / 2;
    }

    let shade = 0;
    while (shade < SHADE_REACH.length && rings > SHADE_REACH[shade]) shade++;
    grid.shade[i] = shade;

    let stretch = 1;
    for (let p = 0; p < pulses.length; p++) {
      const off = (nearest - pulses[p]) / (grid.pitch * 1.6);
      stretch = Math.min(stretch, 1 - Math.exp(-off * off));
    }
    grid.stretch[i] = stretch;

    if (instant) {
      grid.angle[i] = goal;
      grid.velocity[i] = 0;
      continue;
    }
    // The short way round: a headless needle never turns more than a quarter.
    let delta = goal - grid.angle[i];
    delta -= Math.round(delta / Math.PI) * Math.PI;
    const k = Math.max(22, 260 / (1 + rings / 4));
    const damping = 1.5 * Math.sqrt(k);
    let velocity = grid.velocity[i];
    let turned = 0;
    for (let s = 0; s < substeps; s++) {
      velocity += (k * (delta - turned) - damping * velocity) * h;
      turned += velocity * h;
    }
    if (Math.abs(delta - turned) < 0.004 && Math.abs(velocity) < 0.02) {
      grid.angle[i] = goal;
      grid.velocity[i] = 0;
    } else {
      grid.angle[i] += turned;
      grid.velocity[i] = velocity;
      still = false;
    }
  }
  return still;
}

/** The eight stroke colors, from the near color through the mid color to the far one. */
export function needleShades(near: Vec3, mid: Vec3, far: Vec3): string[] {
  const steps: Vec3[] = [near, mixOklch(near, mid, 0.4), mixOklch(near, mid, 0.78), mid, mixOklch(mid, far, 0.45), mixOklch(mid, far, 0.8), far, far];
  return steps.map(([r, g, b], i) => (i === SHADES - 1 ? `rgba(${r},${g},${b},0.72)` : `rgb(${r},${g},${b})`));
}

export interface NeedleStyle {
  length: number;
  thickness: number;
  /** Eight colors from `needleShades`. */
  shades: readonly string[];
}

/** Strokes the needles in batches, one path per color and fade step. The context is in CSS px. */
export function drawNeedleGrid(ctx: CanvasRenderingContext2D, grid: NeedleGrid, style: NeedleStyle): void {
  const paths: number[][] = Array.from({ length: SHADES * LEVEL_ALPHA.length }, () => []);
  for (let i = 0; i < grid.count; i++) {
    if (grid.level[i] < LEVEL_ALPHA.length) paths[grid.shade[i] * LEVEL_ALPHA.length + grid.level[i]].push(i);
  }
  ctx.clearRect(0, 0, grid.width, grid.height);
  ctx.lineCap = "round";
  for (let p = 0; p < paths.length; p++) {
    const list = paths[p];
    if (list.length === 0) continue;
    const shade = Math.floor(p / LEVEL_ALPHA.length);
    ctx.strokeStyle = style.shades[shade];
    ctx.lineWidth = style.thickness * SHADE_WEIGHT[shade];
    ctx.globalAlpha = LEVEL_ALPHA[p % LEVEL_ALPHA.length];
    ctx.beginPath();
    for (let n = 0; n < list.length; n++) {
      const i = list[n];
      const half = Math.max(0.05, (style.length / 2) * grid.stretch[i]);
      const dx = Math.cos(grid.angle[i]) * half;
      const dy = Math.sin(grid.angle[i]) * half;
      ctx.moveTo(grid.x[i] - dx, grid.y[i] - dy);
      ctx.lineTo(grid.x[i] + dx, grid.y[i] + dy);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/* ------------------------------------------------------------------------------------ component */

const LIGHT_COLORS = ["#17122e", "#5240e6", "#8d7f99"] as const;
const DARK_COLORS = ["#f7f4ff", "#9a8bff", "#766d8d"] as const;
const DEFAULT_CENTER: NeedleCenter = { x: 0.56, y: 0.57 };

interface Settings {
  mode: NeedleVortexMode;
  centers: readonly NeedleCenter[] | undefined;
  followPointer: boolean;
  pitch: number;
  length: number;
  thickness: number;
  colors: readonly string[] | undefined;
  fade: number;
  seed: number;
  paused: boolean;
}

/**
 * A grid of short headless needles lying along an invisible whirl, shaded by their distance from
 * its center. The center drifts on a slow figure eight or follows the pointer, needles turn on
 * springs so the change arrives as a wave, and a click sends a ring through the field.
 */
export function NeedleVortexField({
  mode = "swirl",
  centers,
  followPointer = true,
  pitch = 20,
  length = 12,
  thickness = 2.5,
  colors,
  fade = 0.2,
  seed = 1,
  paused = false,
  children,
  className,
}: NeedleVortexFieldProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const settingsRef = useRef<Settings>({ mode, centers, followPointer, pitch, length, thickness, colors, fade, seed, paused });
  const refreshRef = useRef<() => void>(() => {});
  const centersKey = centers?.map((c) => `${c.x},${c.y}`).join(";") ?? "";
  const colorsKey = colors?.join("|") ?? "";

  useEffect(() => {
    settingsRef.current = { mode, centers, followPointer, pitch, length, thickness, colors, fade, seed, paused };
  });

  useEffect(() => {
    refreshRef.current();
  }, [mode, centersKey, followPointer, pitch, length, thickness, colorsKey, fade, seed, paused]);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!host || !canvas || !ctx) return;

    let grid: NeedleGrid | null = null;
    let gridKey = "";
    let shades: string[] = [];
    let loop: CanvasLoop | null = null;
    let settled = false;
    let dirty = false;
    let clock = 0;
    let pointer: NeedleCenter | null = null;
    let lead: NeedleCenter | null = null;
    let pulses: number[] = [];

    const resolveColors = () => {
      const dark = document.documentElement.getAttribute("data-theme") === "dark" || document.documentElement.classList.contains("dark");
      const chosen = settingsRef.current.colors ?? (dark ? DARK_COLORS : LIGHT_COLORS);
      const [near, mid, far] = chosen.map((color) => cssColorToRgb(color, host));
      shades = needleShades(near, mid, far);
    };

    loop = runCanvasLoop({
      host,
      canvas,
      isPaused: () => settingsRef.current.paused || settled,
      render: ({ dt, still, width, height, dpr }) => {
        const s = settingsRef.current;
        const spacing = width < 640 ? s.pitch * 1.2 : s.pitch;
        const key = `${width}x${height}:${spacing}:${s.fade}`;
        const fresh = !grid || key !== gridKey;
        if (!grid || fresh) {
          grid = createNeedleGrid(width, height, spacing, s.fade);
          gridKey = key;
          lead = null;
        }
        clock += dt;

        const fixed = s.centers?.length ? s.centers.slice(0, 3) : null;
        const phase = (hashSeed(s.seed) % 628) / 100 + clock * 0.42;
        const drifting = !fixed && !still;
        const base: NeedleCenter[] = (fixed ?? [DEFAULT_CENTER]).map((c) => ({ x: c.x * width, y: c.y * height }));
        if (drifting) {
          base[0] = { x: base[0].x + Math.sin(phase) * width * 0.2, y: base[0].y + Math.sin(phase * 2) * height * 0.08 };
        }
        const target = !still && s.followPointer && pointer ? pointer : base[0];
        const blend = still || !lead ? 1 : 1 - Math.exp(-dt / 0.25);
        const from: NeedleCenter = lead ?? target;
        lead = { x: from.x + (target.x - from.x) * blend, y: from.y + (target.y - from.y) * blend };
        const arrived = Math.hypot(target.x - lead.x, target.y - lead.y) < 0.4;

        const limit = Math.hypot(width, height) + grid.pitch * 4;
        pulses = still ? [] : pulses.map((r) => r + dt * PULSE_SPEED).filter((r) => r < limit);

        // A redraw without time (resize, theme) keeps the needles where they are unless the grid is new.
        const turned = stepNeedleGrid(grid, {
          mode: s.mode,
          centers: [lead, ...base.slice(1)],
          pulses,
          seed: s.seed,
          time: still ? 0 : clock,
          dt,
          instant: still || fresh || (dirty && s.paused),
        });
        dirty = false;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawNeedleGrid(ctx, grid, { length: s.length, thickness: s.thickness, shades });
        const led = Boolean(s.followPointer && pointer);
        if (dt > 0) settled = turned && arrived && (!drifting || led) && s.mode !== "flow" && pulses.length === 0;
      },
      resize: () => {
        if (shades.length === 0) resolveColors();
      },
    });

    const wake = () => {
      settled = false;
      loop?.wake();
    };
    refreshRef.current = () => {
      resolveColors();
      dirty = true;
      settled = false;
      loop?.redraw();
      loop?.wake();
    };
    const stopTheme = observeTheme(() => {
      resolveColors();
      loop?.redraw();
    });

    const place = (event: PointerEvent) => {
      const rect = host.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" && event.buttons === 0) return;
      pointer = place(event);
      if (settingsRef.current.followPointer) wake();
    };
    const onLeave = () => {
      pointer = null;
      wake();
    };
    const onDown = (event: PointerEvent) => {
      const at = place(event);
      if (settingsRef.current.followPointer) pointer = at;
      // The ring starts at the center, so it always reaches the needles in order.
      pulses = [...pulses.slice(-2), 0];
      wake();
    };
    const onUp = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") onLeave();
    };
    host.addEventListener("pointermove", onMove, { passive: true });
    host.addEventListener("pointerdown", onDown, { passive: true });
    host.addEventListener("pointerup", onUp, { passive: true });
    host.addEventListener("pointerleave", onLeave);
    host.addEventListener("pointercancel", onLeave);

    return () => {
      refreshRef.current = () => {};
      stopTheme();
      loop?.dispose();
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerdown", onDown);
      host.removeEventListener("pointerup", onUp);
      host.removeEventListener("pointerleave", onLeave);
      host.removeEventListener("pointercancel", onLeave);
    };
  }, []);

  return (
    <div ref={hostRef} className={cn("relative isolate min-h-[360px] w-full touch-pan-y overflow-hidden bg-background select-none", className)}>
      <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 size-full" />
      {children}
    </div>
  );
}
