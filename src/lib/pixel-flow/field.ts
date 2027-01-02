/**
 * Pure TypeScript twin of the Pixel Flow Gradient (#297) fragment shader.
 *
 * Uses the exact same periodic noise, cell quantization, drop lifecycle, dot-screen coverage
 * and valley clear-box math as `shader.glsl.ts`. Serves both as the no-WebGL 2D canvas fallback
 * and for headless proof rendering.
 */

import type { Vec3 } from "@/lib/color";
import {
  PIXEL_FLOW_CONSTANTS,
  type PixelFlowLook,
  type ResolvedPixelFlowPalette,
} from "@/lib/pixel-flow/palettes";
import { dotScreenCell, dotScreenCoverage, dotScreenNeighbor, dotScreenSide } from "@/lib/webgl/dot-screen.glsl";

const TAU = Math.PI * 2;
const ORBIT = PIXEL_FLOW_CONSTANTS.orbit;
const STRATA_DROP_START = PIXEL_FLOW_CONSTANTS.strataDropStart;
const STRATA_DROP_LIFE = PIXEL_FLOW_CONSTANTS.strataDropLife;

/** One interactive drop injected by clicking. Coordinates are in GLSL UV (0–1, y up). */
export interface PixelFlowUserDrop {
  /** Starting UV where the drop opens. */
  ox: number;
  oy: number;
  /** Target UV where the field drags the drop. */
  tx: number;
  ty: number;
  /** Normalized lifecycle age in [0, 1). */
  age: number;
  /** Base radius in UV units. */
  radius: number;
  /** Signed field push (+1 pulls toward high steps, -1 toward low steps). */
  polarity: number;
}

/** Normalized GLSL UV rectangle `[left, bottom, right, top]` kept clear of valley pixels. */
export type PixelFlowClearRect = readonly [left: number, bottom: number, right: number, top: number];

/** Parameters for evaluating or rendering a Pixel Flow Gradient frame. */
export interface PixelFlowRenderOptions {
  /** Look id. */
  look: PixelFlowLook;
  /** Resolved RGB palette. */
  palette: ResolvedPixelFlowPalette;
  /** Cell size in CSS pixels. */
  cell: number;
  /** Device pixel ratio (1–2). */
  dpr: number;
  /** Loop phase in [0, 1). */
  phase: number;
  /** Deterministic seed. */
  seed: number;
  /** Whether seeded drop events run. */
  drops: boolean;
  /** Optional interactive user drops (up to 3). */
  userDrops?: readonly PixelFlowUserDrop[];
  /** Optional clear-box rectangle in GLSL UV `[left, bottom, right, top]`, or `[0,0,0,0]` for none. */
  clearRect?: PixelFlowClearRect;
}

const clamp = (v: number, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
const fract = (v: number) => v - Math.floor(v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

function hash12(px: number, py: number): number {
  let x = fract(px * 0.1031);
  let y = fract(py * 0.1031);
  let z = x;
  const d = x * (y + 33.33) + y * (z + 33.33) + z * (x + 33.33);
  x += d;
  y += d;
  z += d;
  return fract((x + y) * z);
}

function vnoise(px: number, py: number): number {
  const ix = Math.floor(px);
  const iy = Math.floor(py);
  const fx = px - ix;
  const fy = py - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  return lerp(
    lerp(hash12(ix, iy), hash12(ix + 1, iy), sx),
    lerp(hash12(ix, iy + 1), hash12(ix + 1, iy + 1), sx),
    sy,
  );
}

function pfbm(px: number, py: number, ox: number, oy: number): number {
  const a = vnoise(px + ox, py + oy);
  const b = vnoise(px * 2.04 - oy * 1.1 + 7.3, py * 2.04 + ox * 1.1 + 13.7);
  const c = vnoise(px * 4.1 + ox * 0.8 + 19.1, py * 4.1 - oy * 0.8 + 4.9);
  return a * 0.62 + b * 0.28 + c * 0.1;
}

/**
 * Evaluate a single drop's influence at cell UV `(uvx, uvy)` with integer cell index `(cidX, cidY)`.
 * Phase choreography (matches strata 1s open -> 2s drag + loose-pixel neck -> 3s gone):
 * - u in 0.00..0.34: crisp oval blob opens in the warm zone
 * - u in 0.34..0.76: blob rises & stretches toward the cool band while a focused bridge behind/ahead
 *   fractures into loose stray pixel flecks
 * - u in 0.76..0.96: swallowed into the cool band and gone
 */
function evalDrop(
  uvx: number,
  uvy: number,
  cidX: number,
  cidY: number,
  ox: number,
  oy: number,
  tx: number,
  ty: number,
  u: number,
  radius: number,
  polarity: number,
  seed: number,
): [number, number] {
  if (u <= 0 || u >= 1) return [0, 0];

  const openEnv = smoothstep(0.0, 0.2, u);
  const closeEnv = 1 - smoothstep(0.7, 0.96, u);
  const travel = smoothstep(0.28, 0.86, u);
  const drag = Math.sin(clamp((u - 0.26) / 0.62) * Math.PI);

  // Smooth curved climb from lower-left warm zone up toward the upper-right cool boundary.
  const arc = Math.sin(travel * Math.PI) * 0.11;
  const cx = lerp(ox, tx, travel) - arc * 0.75;
  const cy = lerp(oy, ty, travel) + arc * 1.1;

  const dx = tx - ox;
  const dy = ty - oy;
  const len = Math.hypot(dx, dy) || 1;
  const dirX = dx / len;
  const dirY = dy / len;
  const px = uvx - cx;
  const py = uvy - cy;
  const along = px * dirX + py * dirY;
  const across = -px * dirY + py * dirX;

  // Keep a distinct solid oval head while elongating moderately along the pull direction.
  const stretch = 1 + drag * 0.52;
  const pinch = 1 - drag * 0.14;
  const wobble = (vnoise(uvx * 7.5 + seed * 3.1, uvy * 7.5 - u * 1.8) - 0.5) * 0.025;
  const rNow = radius * openEnv * (0.55 + 0.45 * closeEnv);
  const dist = Math.hypot(along / stretch, across / pinch) + wobble;

  const core = (1 - smoothstep(rNow * 0.42, Math.max(0.001, rNow), dist)) * closeEnv;

  // Focused loose-pixel bridge ahead of the blob head pulling into the opposing band (at u ~ 0.48..0.85).
  const breakPhase = smoothstep(0.38, 0.56, u) * (1 - smoothstep(0.74, 0.94, u));
  let specks = 0;
  if (breakPhase > 0.01) {
    // Tight bridge channel between the blob head (along ~ +0.05..+0.26) and the cool edge.
    const bridgeAlong = (along - rNow * 1.15) / (rNow * 1.25);
    const bridgeAcross = across / (rNow * 0.72);
    const bridgeDist = Math.hypot(bridgeAlong, bridgeAcross);
    const wakeBand = (1 - smoothstep(0.15, 1.15, bridgeDist)) * breakPhase;
    // Also shed a few stray pixels right off the trailing rim.
    const rimBand = smoothstep(rNow * 0.75, rNow * 1.05, dist) * (1 - smoothstep(rNow * 1.05, rNow * 1.55, dist)) * breakPhase * 0.55;
    const cellHash = hash12(cidX + Math.floor(u * 12) * 0.37 + seed * 11.3, cidY + seed * 5.7);
    const density = Math.max(wakeBand * 0.58, rimBand);
    if (density > 0.16 && cellHash < density) {
      specks = polarity;
    }
  }

  return [core * polarity, specks];
}

function stepColor(steps: readonly Vec3[], idx: number): Vec3 {
  const n = steps.length;
  const k = Math.max(0, Math.min(n - 1, Math.floor(idx)));
  return steps[k];
}

function mixRgb(a: Vec3, b: Vec3, t: number): Vec3 {
  const k = clamp(t);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

/** Sample the `strata` field (0..1) and return RGB for one quantized cell. */
function evalStrataCell(
  uvx: number,
  uvy: number,
  cidX: number,
  cidY: number,
  phase: number,
  seed: number,
  drops: boolean,
  userDrops: readonly PixelFlowUserDrop[],
  palette: ResolvedPixelFlowPalette,
): Vec3 {
  const turn = TAU * phase;
  const ox = Math.cos(turn) * ORBIT;
  const oy = Math.sin(turn) * ORBIT;
  const sx = fract(seed * 0.317) * 19.7;
  const sy = fract(seed * 0.731) * 23.1;

  // Sweeping diagonal S-curve strata: warm ivory/ochre/terracotta bottom-left, lagoon/indigo top-right.
  const warpX = pfbm(uvx * 1.2 + sx, uvy * 1.2 + sy, ox, oy) - 0.5;
  const warpY = pfbm(uvx * 1.2 + sx + 5.7, uvy * 1.2 + sy + 9.2, -oy, ox) - 0.5;
  const wx = uvx + warpX * 0.34;
  const wy = uvy + warpY * 0.3;

  const sWave = Math.sin(wy * 4.2 - wx * 1.4 + Math.sin(turn) * 0.55) * 0.14;
  let field = wx * 0.74 + wy * 0.42 - 0.13 + sWave + (pfbm(wx * 1.45 + sx + 2.1, wy * 1.45 + sy + 3.4, ox * 0.65, oy * 0.65) - 0.5) * 0.28;
  field = clamp(field, 0, 1);

  let speckHit = 0;

  // Seeded drop event (at 1s / phase 0.20: open oval in warm lower-left; at 2s / phase 0.40: rising & breaking into loose bridge pixels; at 3s / phase 0.60: gone).
  if (drops) {
    const rawAge = fract(phase - STRATA_DROP_START);
    if (rawAge < STRATA_DROP_LIFE) {
      const u = rawAge / STRATA_DROP_LIFE;
      const [push, speck] = evalDrop(uvx, uvy, cidX, cidY, 0.28, 0.29, 0.64, 0.76, u, 0.165, 1.0, seed);
      if (push > 0.001) {
        field = clamp(lerp(field, 0.87, clamp(push * 1.18)), 0, 1);
      }
      if (speck !== 0) speckHit = speck;
    }
  }

  // Interactive user drops (up to 3).
  for (let i = 0; i < userDrops.length && i < 3; i++) {
    const d = userDrops[i];
    const [push, speck] = evalDrop(uvx, uvy, cidX, cidY, d.ox, d.oy, d.tx, d.ty, d.age, d.radius, d.polarity, seed + i * 3.7 + 1);
    if (Math.abs(push) > 0.001) {
      const targetVal = push > 0 ? 0.88 : 0.14;
      field = clamp(lerp(field, targetVal, clamp(Math.abs(push) * 1.18)), 0, 1);
    }
    if (speck !== 0) speckHit = speck;
  }

  const n = palette.steps.length;
  const scaled = field * n;
  let band = Math.floor(scaled);
  const f = scaled - band;

  // Crisp stair-step borders with only restrained single-pixel nibbles right on the seam.
  const bh = hash12(cidX * 1.13 + seed * 4.7, cidY * 1.13 + seed * 9.1);
  if (f > 0.91 && bh < 0.16) band += 1;
  else if (f < 0.09 && bh > 0.84) band -= 1;
  band = Math.max(0, Math.min(n - 1, band));

  if (speckHit > 0) {
    const sh = hash12(cidX + seed * 2.3, cidY + 17.1);
    band = sh > 0.42 ? Math.min(n - 1, n - 2) : Math.max(0, n - 3);
  } else if (speckHit < 0) {
    const sh = hash12(cidX + seed * 2.3, cidY + 17.1);
    band = sh > 0.42 ? 2 : 3;
  }

  let col = stepColor(palette.steps, band);

  // Periodic stray pixels drifting inside the deep cool corner.
  const strayPhase = Math.floor(fract(phase) * 10);
  const strayRoll = hash12(cidX + strayPhase * 0.19 + seed * 7.1, cidY - strayPhase * 0.13 + seed * 3.3);
  if (band >= n - 2 && strayRoll > 0.9965) {
    col = palette.accent;
  } else if (band === n - 1) {
    const checker = ((Math.floor(cidX) + Math.floor(cidY)) & 1) === 0;
    const txNoise = hash12(cidX * 0.7 + seed, cidY * 0.7);
    if (checker && txNoise > 0.65) {
      col = mixRgb(col, stepColor(palette.steps, Math.max(0, n - 2)), 0.24);
    }
  }

  return col;
}

/** Sample the `ember` heat field (0..1) at a dot center UV. */
function evalEmberHeat(
  uvx: number,
  uvy: number,
  phase: number,
  seed: number,
  drops: boolean,
  userDrops: readonly PixelFlowUserDrop[],
): number {
  const turn = TAU * phase;
  const ox = Math.cos(turn) * (ORBIT * 1.15);
  const oy = Math.sin(turn) * (ORBIT * 1.15);
  const sx = fract(seed * 0.419) * 17.3;
  const sy = fract(seed * 0.823) * 21.7;

  const wx = pfbm(uvx * 2.25 + sx, uvy * 2.25 + sy, ox, oy) - 0.5;
  const wy = pfbm(uvx * 2.25 + sx + 8.1, uvy * 2.25 + sy + 4.3, -oy, ox) - 0.5;
  const qx = uvx + wx * 0.42;
  const qy = uvy + wy * 0.42;

  // Flowing heat ribbons with bright gold channels weaving between vibrant copper/crimson/plum blooms.
  let heat = pfbm(qx * 2.75 + sx + 3.1, qy * 2.75 + sy + 6.7, -ox * 0.85, oy * 0.85) * 0.92;
  for (let k = 0; k < 4; k++) {
    const kSeed = seed * 1.7 + k * 2.39;
    const a = turn * (k % 2 === 0 ? 1 : -1) + k * 1.5708 + hash12(kSeed, 1.3) * TAU;
    const bx = 0.5 + Math.cos(a) * (0.34 + 0.08 * Math.sin(turn + k));
    const by = 0.5 + Math.sin(a + k * 0.9) * 0.34;
    const pulse = 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(turn + k * 1.7));
    const d = Math.hypot(uvx - bx, uvy - by);
    heat += (1 - smoothstep(0.02, 0.25, d)) * 0.42 * pulse;
  }

  if (drops) {
    const u = fract(phase - 0.15) / 0.55;
    if (u < 1) {
      const env = Math.sin(u * Math.PI);
      const bx = lerp(0.24, 0.76, u);
      const by = 0.35 + env * 0.25;
      const d = Math.hypot(uvx - bx, uvy - by);
      heat += (1 - smoothstep(0.02, 0.19, d)) * 0.34 * env;
    }
  }

  for (let i = 0; i < userDrops.length && i < 3; i++) {
    const d = userDrops[i];
    const env = Math.sin(d.age * Math.PI);
    const cx = lerp(d.ox, d.tx, d.age);
    const cy = lerp(d.oy, d.ty, d.age);
    const dist = Math.hypot(uvx - cx, uvy - cy);
    heat += (1 - smoothstep(0.02, d.radius * 1.35, dist)) * 0.48 * env * d.polarity;
  }

  // Lush saturated copper/crimson/plum blooms weaving around bright saffron-gold rivers.
  const shaped = clamp((heat - 0.18) * 1.42, 0, 1);
  return Math.pow(shaped, 1.06);
}

/** Sample the `dune` square tile color (with subtle seams handled per fragment). */
function evalDuneCell(
  uvx: number,
  uvy: number,
  cidX: number,
  cidY: number,
  phase: number,
  seed: number,
  drops: boolean,
  userDrops: readonly PixelFlowUserDrop[],
  palette: ResolvedPixelFlowPalette,
): Vec3 {
  const turn = TAU * phase;
  const ox = Math.cos(turn) * 0.55;
  const oy = Math.sin(turn) * 0.55;
  const sx = fract(seed * 0.271) * 15.1;
  const sy = fract(seed * 0.619) * 19.3;

  // Three layered undulating ridges with smooth rolling crests under an airy atmospheric sky.
  const ridgeNear =
    0.26 +
    0.13 * Math.sin(uvx * 4.4 + Math.cos(turn) * 1.35 + sx) +
    0.055 * Math.cos(uvx * 8.2 - Math.sin(turn) * 1.5 + sy);
  const ridgeMid =
    0.44 +
    0.1 * Math.sin(uvx * 3.4 - Math.sin(turn) * 1.15 + sy + 1.4) +
    (vnoise(uvx * 2.8 + ox + sx, sy + 2.1) - 0.5) * 0.1;
  const ridgeFar =
    0.6 +
    0.07 * Math.cos(uvx * 2.9 + Math.cos(turn) * 0.9 + sx) +
    (vnoise(uvx * 2.2 - oy + sx, sy + 7.4) - 0.5) * 0.11;

  const skyMist = (pfbm(uvx * 1.85 + sx, uvy * 2.4 + sy, ox * 0.7, oy * 0.55) - 0.5) * 0.22;

  // Sculpted ridge shading: dark cores sit inside the rounded hills, glowing warm flanks above them.
  const inFar = smoothstep(ridgeFar + 0.2, ridgeFar - 0.14, uvy);
  const inMid = smoothstep(ridgeMid + 0.15, ridgeMid - 0.12, uvy);
  const inNear = smoothstep(ridgeNear + 0.12, ridgeNear - 0.14, uvy);
  // Subtle flank shading inside the foreground ridge so it isn't a flat slab.
  const flankLift = smoothstep(0.0, 0.24, ridgeNear - uvy) * (0.15 * (0.5 + 0.5 * Math.sin(uvx * 5.0 + turn)));
  let depth = (1 - uvy) * 0.38 + skyMist + inFar * 0.22 + inMid * 0.26 + inNear * 0.32 - flankLift;
  depth = clamp(depth, 0, 1);

  // Wandering warm golden light glides smoothly across the sky and illuminates the ridge crests.
  const lightX = 0.5 + Math.sin(turn) * 0.38;
  const lightY = 0.56 + Math.cos(turn * 2) * 0.08;
  const lightDist = Math.hypot((uvx - lightX) * 0.78, (uvy - lightY) * 1.2);
  let warmGlow = (1 - smoothstep(0.04, 0.58, lightDist)) * (1 - inNear * 0.45);
  // The light also lifts ridge depth slightly so the contour physically brightens where it passes!
  depth = clamp(depth - warmGlow * 0.16, 0, 1);

  if (drops) {
    const u = fract(phase - 0.3) / 0.5;
    if (u < 1) {
      const env = Math.sin(u * Math.PI);
      const px = lerp(0.75, 0.28, u);
      const py = 0.52 + env * 0.1;
      warmGlow = clamp(warmGlow + (1 - smoothstep(0.02, 0.26, Math.hypot(uvx - px, uvy - py))) * 0.38 * env, 0, 1);
    }
  }

  for (let i = 0; i < userDrops.length && i < 3; i++) {
    const d = userDrops[i];
    const env = Math.sin(d.age * Math.PI);
    const cx = lerp(d.ox, d.tx, d.age);
    const cy = lerp(d.oy, d.ty, d.age);
    const dist = Math.hypot(uvx - cx, uvy - cy);
    warmGlow = clamp(warmGlow + (1 - smoothstep(0.02, d.radius * 1.5, dist)) * 0.55 * env, 0, 1);
  }

  const n = palette.steps.length;
  const scaled = depth * (n - 1);
  let band = Math.floor(scaled);
  const f = scaled - band;
  const bayer = ((Math.floor(cidX) & 1) * 2 + (Math.floor(cidY) & 1)) * 0.25;
  if (f > 0.68 + bayer * 0.22) band = Math.min(n - 1, band + 1);
  let col = stepColor(palette.steps, band);
  const nextCol = stepColor(palette.steps, Math.min(n - 1, band + 1));
  col = mixRgb(col, nextCol, smoothstep(0.4, 0.95, f) * 0.38);
  col = mixRgb(col, palette.accent, warmGlow * 0.46);

  return col;
}

/** Sample the `cells` organic clump density (0..1) and nucleus highlight (0..1) at a dot center UV. */
function evalCellsField(
  uvx: number,
  uvy: number,
  phase: number,
  seed: number,
  drops: boolean,
  userDrops: readonly PixelFlowUserDrop[],
): [number, number] {
  const turn = TAU * phase;
  const ox = Math.cos(turn) * 0.45;
  const oy = Math.sin(turn) * 0.45;
  const sx = fract(seed * 0.513) * 13.7;
  const sy = fract(seed * 0.917) * 17.9;

  const wx = (vnoise(uvx * 3.4 + ox + sx, uvy * 3.4 + oy + sy) - 0.5) * 0.14;
  const wy = (vnoise(uvx * 3.4 - oy + sx + 4.1, uvy * 3.4 + ox + sy + 8.3) - 0.5) * 0.14;
  const px = uvx + wx;
  const py = uvy + wy;

  // 6 organic metaball clumps roaming edge-to-edge on closed periodic orbits.
  let field = 0;
  let core = 0;
  for (let k = 0; k < 6; k++) {
    const a0 = k * 1.0472 + fract(seed * 0.37 + k * 0.19) * TAU;
    const freqX = k % 2 === 0 ? 1 : -1;
    const freqY = k % 3 === 0 ? 1 : 2;
    const cx = 0.5 + Math.cos(turn * freqX + a0) * (0.4 + 0.08 * Math.sin(a0 * 2.1));
    const cy = 0.5 + Math.sin(turn * freqY + a0 * 1.3) * (0.4 + 0.08 * Math.cos(a0 * 1.7));
    const r = 0.145 + 0.03 * Math.sin(turn + k * 1.9);
    const d2 = (px - cx) * (px - cx) + (py - cy) * (py - cy);
    field += (r * r) / (d2 + 0.014);
    // Crisp tight 2-3 dot jewel nucleus right in the heart of each clump.
    const coreDist = Math.hypot(px - cx, py - cy);
    core = Math.max(core, 1 - smoothstep(0.012, 0.044, coreDist));
  }

  if (drops) {
    const u = fract(phase - 0.25) / 0.5;
    if (u < 1) {
      const env = Math.sin(u * Math.PI);
      const cx = lerp(0.16, 0.84, u);
      const cy = 0.68 - env * 0.24;
      const d2 = (px - cx) * (px - cx) + (py - cy) * (py - cy);
      field += ((0.11 * 0.11) / (d2 + 0.012)) * env;
      core = Math.max(core, (1 - smoothstep(0.01, 0.038, Math.hypot(px - cx, py - cy))) * env);
    }
  }

  for (let i = 0; i < userDrops.length && i < 3; i++) {
    const d = userDrops[i];
    const env = Math.sin(d.age * Math.PI);
    const cx = lerp(d.ox, d.tx, d.age);
    const cy = lerp(d.oy, d.ty, d.age);
    const d2 = (px - cx) * (px - cx) + (py - cy) * (py - cy);
    field += ((d.radius * d.radius * 0.8) / (d2 + 0.012)) * env;
    core = Math.max(core, (1 - smoothstep(0.012, 0.042, Math.hypot(px - cx, py - cy))) * env);
  }

  const density = clamp((field - 0.37) * 0.54, 0, 1);
  return [density, core];
}

/** Sample the `valley` square pixel color at a quantized cell. */
function evalValleyCell(
  uvx: number,
  uvy: number,
  cidX: number,
  cidY: number,
  phase: number,
  seed: number,
  drops: boolean,
  userDrops: readonly PixelFlowUserDrop[],
  clearRect: PixelFlowClearRect,
  palette: ResolvedPixelFlowPalette,
): Vec3 {
  const turn = TAU * phase;
  const ox = Math.cos(turn) * 0.55;
  const oy = Math.sin(turn) * 0.55;
  const sx = fract(seed * 0.389) * 17.1;
  const sy = fract(seed * 0.743) * 23.7;

  // Lush U-shaped valley rising broadly up the left & right corners and dipping low in the center.
  const dx = (uvx - 0.5) * 2.0;
  const uCurve = dx * dx;
  const wave = (pfbm(uvx * 2.4 + sx, uvy * 2.0 + sy, ox, oy) - 0.5) * 0.16;
  const rimHeight = 0.25 + 0.44 * Math.pow(uCurve, 0.92) + wave;
  let fill = rimHeight - uvy;

  // Optional clear-box carving with soft organic falloff so the valley curves gracefully around content.
  const [cl, cb, cr, ct] = clearRect;
  if (cr > cl && ct > cb) {
    const padX = 0.025;
    const padY = 0.03;
    const dxBox = Math.max(cl - padX - uvx, 0, uvx - (cr + padX));
    const dyBox = Math.max(cb - padY - uvy, 0, uvy - (ct + padY));
    const boxDist = Math.hypot(dxBox, dyBox);
    const carve = 1 - smoothstep(0.0, 0.14, boxDist);
    fill -= carve * carve * 0.36;
  }

  for (let i = 0; i < userDrops.length && i < 3; i++) {
    const d = userDrops[i];
    const env = Math.sin(d.age * Math.PI);
    const cx = lerp(d.ox, d.tx, d.age);
    const cy = lerp(d.oy, d.ty, d.age);
    const dist = Math.hypot(uvx - cx, uvy - cy);
    fill += (1 - smoothstep(0.02, d.radius * 1.1, dist)) * 0.24 * env;
  }

  const h = hash12(cidX + seed * 5.1, cidY + seed * 9.3);
  const hTime = hash12(cidX + seed * 2.7, cidY + Math.floor(fract(phase) * 8) * 0.31);
  if (fill <= 0) {
    // Generous delicate spray of loose square pixels breaking off the valley rim.
    const rimZone = smoothstep(-0.22, 0.0, fill);
    const drift = drops ? 0.5 + 0.5 * Math.sin(turn + h * TAU) : 0.65;
    if (rimZone > 0.04 && h < rimZone * rimZone * 0.72 * (0.62 + 0.38 * drift)) {
      const n = palette.steps.length;
      const paleIdx = Math.min(n - 1, Math.max(0, n - 1 - Math.floor(rimZone * 2.2 + hTime * 1.1)));
      return stepColor(palette.steps, paleIdx);
    }
    return palette.ground;
  }

  const n = palette.steps.length;
  const norm = clamp(1 - fill / Math.max(0.26, rimHeight), 0, 1);
  const scaled = norm * n;
  let band = Math.floor(scaled);
  const frac = scaled - band;
  if (frac > 0.72 && h < 0.32) band += 1;
  else if (frac < 0.28 && h > 0.68) band -= 1;

  if (norm > 0.76 && h > 0.85) return palette.ground;

  band = Math.max(0, Math.min(n - 1, band));
  return stepColor(palette.steps, band);
}

/**
 * Render one frame of Pixel Flow Gradient into an RGBA `Uint8ClampedArray` (top-left origin,
 * matching HTML Canvas `ImageData` and PPM export).
 */
export function renderPixelFlowBuffer(
  width: number,
  height: number,
  options: PixelFlowRenderOptions,
  target?: Uint8ClampedArray,
): Uint8ClampedArray {
  const { look, palette, cell, dpr, phase, seed, drops, userDrops = [], clearRect = [0, 0, 0, 0] } = options;
  const data = target ?? new Uint8ClampedArray(width * height * 4);
  const cellPx = Math.max(2, Math.round(cell * Math.max(dpr, 0.5)));

  if (look === "ember" || look === "cells") {
    for (let py = 0; py < height; py++) {
      const fragY = height - (py + 0.5);
      const rowOffset = py * width * 4;
      for (let px = 0; px < width; px++) {
        const fragX = px + 0.5;
        const dc = dotScreenCell(fragX, fragY, width, height, cell, 0, dpr);
        const [sx, sy] = dotScreenSide(dc);
        const nx = dotScreenNeighbor(dc, sx, 0, width, height);
        const ny = dotScreenNeighbor(dc, 0, sy, width, height);

        let r = palette.ground[0];
        let g = palette.ground[1];
        let b = palette.ground[2];

        const cells = [nx, ny, dc];
        for (let c = 0; c < 3; c++) {
          const item = cells[c];
          const ux = item.centerUv[0];
          const uy = item.centerUv[1];
          let ink: number;
          let dotCol: Vec3;
          if (look === "ember") {
            const heat = evalEmberHeat(ux, uy, phase, seed, drops, userDrops);
            ink = lerp(0.22, 0.76, smoothstep(0.02, 0.96, heat));
            const n = palette.steps.length;
            const band = Math.min(n - 1, Math.floor(heat * n));
            dotCol = stepColor(palette.steps, band);
          } else {
            const [density, core] = evalCellsField(ux, uy, phase, seed, drops, userDrops);
            ink = lerp(0.07, 0.75, smoothstep(0.0, 0.92, density));
            const n = palette.steps.length;
            const band = Math.min(n - 1, Math.floor(density * n));
            dotCol = stepColor(palette.steps, band);
            if (core > 0.48 && density > 0.54) {
              dotCol = palette.accent;
              ink = Math.max(ink, 0.62);
            }
          }
          const cov = dotScreenCoverage(ink, item);
          if (cov > 0.001) {
            r = r + (dotCol[0] - r) * cov;
            g = g + (dotCol[1] - g) * cov;
            b = b + (dotCol[2] - b) * cov;
          }
        }

        const at = rowOffset + px * 4;
        data[at] = Math.round(clamp(r, 0, 255));
        data[at + 1] = Math.round(clamp(g, 0, 255));
        data[at + 2] = Math.round(clamp(b, 0, 255));
        data[at + 3] = 255;
      }
    }
    return data;
  }

  const cols = Math.ceil(width / cellPx);
  const rows = Math.ceil(height / cellPx);
  const cellRgb = new Uint8Array(cols * rows * 3);

  for (let cy = 0; cy < rows; cy++) {
    const centerY = (cy + 0.5) * cellPx;
    const uvy = centerY / Math.max(1, height);
    for (let cx = 0; cx < cols; cx++) {
      const centerX = (cx + 0.5) * cellPx;
      const uvx = centerX / Math.max(1, width);
      let col: Vec3;
      if (look === "strata") {
        col = evalStrataCell(uvx, uvy, cx, cy, phase, seed, drops, userDrops, palette);
      } else if (look === "dune") {
        col = evalDuneCell(uvx, uvy, cx, cy, phase, seed, drops, userDrops, palette);
      } else {
        col = evalValleyCell(uvx, uvy, cx, cy, phase, seed, drops, userDrops, clearRect, palette);
      }
      const at = (cy * cols + cx) * 3;
      cellRgb[at] = Math.round(clamp(col[0], 0, 255));
      cellRgb[at + 1] = Math.round(clamp(col[1], 0, 255));
      cellRgb[at + 2] = Math.round(clamp(col[2], 0, 255));
    }
  }

  const hasSeams = look === "dune";
  for (let py = 0; py < height; py++) {
    const fragY = height - (py + 0.5);
    const cy = Math.min(rows - 1, Math.max(0, Math.floor(fragY / cellPx)));
    const localY = fragY - cy * cellPx;
    const rowOffset = py * width * 4;
    for (let px = 0; px < width; px++) {
      const fragX = px + 0.5;
      const cx = Math.min(cols - 1, Math.max(0, Math.floor(fragX / cellPx)));
      const localX = fragX - cx * cellPx;
      const cAt = (cy * cols + cx) * 3;
      let r = cellRgb[cAt];
      let g = cellRgb[cAt + 1];
      let b = cellRgb[cAt + 2];
      if (hasSeams && (localX < 1.0 || localY < 1.0)) {
        r = Math.round(r * 0.93);
        g = Math.round(g * 0.93);
        b = Math.round(b * 0.93);
      }
      const at = rowOffset + px * 4;
      data[at] = r;
      data[at + 1] = g;
      data[at + 2] = b;
      data[at + 3] = 255;
    }
  }

  return data;
}

/** Draw one frame of Pixel Flow Gradient onto a 2D `<canvas>` fallback. */
export function drawPixelFlowFallback(canvas: HTMLCanvasElement, options: PixelFlowRenderOptions): void {
  const ctx = canvas.getContext("2d");
  const cssW = canvas.clientWidth;
  const cssH = canvas.clientHeight;
  if (!ctx || cssW <= 0 || cssH <= 0) return;
  const maxDim = Math.max(cssW, cssH);
  const scale = maxDim > 720 ? 720 / maxDim : 1;
  const w = Math.max(1, Math.round(cssW * scale));
  const h = Math.max(1, Math.round(cssH * scale));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const img = ctx.createImageData(w, h);
  renderPixelFlowBuffer(w, h, { ...options, cell: options.cell * scale, dpr: 1 }, img.data);
  ctx.putImageData(img, 0, 0);
}
