/**
 * Pure, seeded geometry, motion and WebGL2 shaders for Arrow Flock Field (#287).
 *
 * The TypeScript evaluator mirrors the GLSL ES 3.00 vertex and fragment shaders
 * line for line so the GPU pass, the 2D canvas fallback and offline frame renders
 * produce the same twisted multi-strand ribbon, notched arrowheads and interactions.
 */

import { createRandom, hashSeed } from "@/lib/random";
import type { PointsAttribute } from "@/lib/webgl/use-points-canvas";

/** Supported flight trajectories for the arrow flock. */
export type ArrowFlockPath = "wave" | "rise" | "loop";

/** Axis-aligned box in CSS pixels relative to the flock container. */
export interface FlockBox {
  /** Center X in CSS pixels. */
  cx: number;
  /** Center Y in CSS pixels. */
  cy: number;
  /** Half width in CSS pixels (`<= 0` disables the box). */
  halfW: number;
  /** Half height in CSS pixels (`<= 0` disables the box). */
  halfH: number;
}

/** Single click-scatter impulse stored in the 4-slot burst ring buffer. */
export interface FlockBurst {
  /** Burst origin X in CSS pixels. */
  x: number;
  /** Burst origin Y in CSS pixels. */
  y: number;
  /** Seconds elapsed since the click (`>= BURST_DURATION` or `< 0` means inactive). */
  age: number;
  /** Strength multiplier in `[0, 1]`. */
  strength: number;
}

/** Input state shared by every arrow evaluation in a single frame. */
export interface FlockFrameParams {
  /** Container width in CSS pixels. */
  width: number;
  /** Container height in CSS pixels. */
  height: number;
  /** Ribbon trajectory mode. */
  path: ArrowFlockPath;
  /** Accumulated animation clock in seconds. */
  time: number;
  /** Tightness from loose cloud (`0`) to crisp braided ribbon (`1`). */
  gather: number;
  /** Base arrow size in CSS pixels (at `6.5`, arrows span roughly 4 to 9 px). */
  size: number;
  /** Deterministic seed phase derived from the `seed` prop. */
  seedPhase: number;
  /** Pointer X in CSS pixels. */
  pointerX: number;
  /** Pointer Y in CSS pixels. */
  pointerY: number;
  /** Smoothed pointer presence from `0` (inactive) to `1` (active). */
  pointerActive: number;
  /** Protected clear zone box that the flock parts around, or `null`. */
  clear: FlockBox | null;
  /** Optional arrival target box where arrows converge and fade, or `null`. */
  target: FlockBox | null;
  /** Active click-scatter impulses (up to `MAX_BURSTS`). */
  bursts: readonly FlockBurst[];
}

/** Evaluated screen-space pose for one arrowhead. */
export interface ArrowSample {
  /** Center X in CSS pixels. */
  x: number;
  /** Center Y in CSS pixels. */
  y: number;
  /** Flight heading angle in radians (`0` right, `+PI/2` down). */
  angle: number;
  /** Rendered arrowhead length in CSS pixels. */
  size: number;
  /** Opacity in `[0, 1]`. */
  alpha: number;
  /** Depth hint in `[-1, 1]` (`+1` nearest to viewer). */
  depth: number;
}

/** Packed static per-arrow seeded arrays matching the WebGL2 vertex buffers. */
export interface FlockBuffers {
  /** Number of arrows in the buffers. */
  count: number;
  /** `vec4(u0, vRaw, sheetRand, speedRand)` per arrow. */
  seedA: Float32Array;
  /** `vec4(sizeRand, jitterN, cloudX, cloudY)` per arrow. */
  seedB: Float32Array;
}

/** Default desktop arrow count. */
export const DEFAULT_DESKTOP_COUNT = 9000;
/** Mobile arrow cap for coarse pointers and narrow viewports. */
export const MOBILE_COUNT_CAP = 3500;
/** Software WebGL renderer arrow cap. */
export const SOFTWARE_COUNT_CAP = 3000;
/** 2D canvas fallback still arrow count. */
export const FALLBACK_COUNT = 1500;
/** Default base arrow size in CSS pixels (produces 4 to 9 px darts). */
export const DEFAULT_ARROW_SIZE = 6.5;
/** Pointer parting radius in CSS pixels. */
export const POINTER_SPLIT_RADIUS = 120;
/** Click scatter return duration in seconds. */
export const BURST_DURATION = 2.0;
/** Number of simultaneous click bursts supported by the shader. */
export const MAX_BURSTS = 4;
/** Still frame clock value used for reduced motion and 2D fallback. */
export const STATIC_FLOCK_TIME = 4.6;

/** Numeric path id passed to the GLSL `u_path` uniform. */
export const FLOCK_PATH_ID: Record<ArrowFlockPath, number> = {
  wave: 0,
  rise: 1,
  loop: 2,
};

const PI = Math.PI;
const TWO_PI = Math.PI * 2;
const HALF_PI = Math.PI * 0.5;

/** Converts a numeric or string seed into a bounded phase offset shared by TS and GLSL. */
export function seedToFlockPhase(seed: number | string): number {
  return (hashSeed(seed) % 10000) / 250;
}

/** Builds deterministic static per-arrow attributes uploaded once to the GPU. */
export function buildFlockBuffers(count: number, seed: number | string): FlockBuffers {
  const safeCount = Math.max(1, Math.floor(count));
  const rng = createRandom(`arrow-flock:${seed}`);
  const seedA = new Float32Array(safeCount * 4);
  const seedB = new Float32Array(safeCount * 4);

  for (let i = 0; i < safeCount; i++) {
    const o = i * 4;
    // Stratified longitudinal placement prevents accidental gaps along the stream.
    const u0 = (i + rng.next()) / safeCount;
    const vRaw = rng.next() * 2 - 1;
    const sheetRand = rng.next();
    const speedRand = rng.next();

    const sizeRand = rng.next();
    // Triangular distribution in [-1, 1] feathers arrows softly around the twisted ribbon edges.
    const jitterN = rng.next() + rng.next() - 1;
    const cloudX = rng.next() * 2 - 1;
    const cloudY = rng.next() * 2 - 1;

    seedA[o] = u0;
    seedA[o + 1] = vRaw;
    seedA[o + 2] = sheetRand;
    seedA[o + 3] = speedRand;

    seedB[o] = sizeRand;
    seedB[o + 1] = jitterN;
    seedB[o + 2] = cloudX;
    seedB[o + 3] = cloudY;
  }

  return { count: safeCount, seedA, seedB };
}

/** Converts `FlockBuffers` into the attribute descriptors expected by `usePointsCanvas`. */
export function buildFlockAttributes(count: number, seed: number | string): readonly PointsAttribute[] {
  const buffers = buildFlockBuffers(count, seed);
  return [
    { name: "a_seedA", size: 4, data: buffers.seedA },
    { name: "a_seedB", size: 4, data: buffers.seedB },
  ];
}

/* ---------------------------------------------------------------------------- pure math helpers */

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function fract(v: number): number {
  return v - Math.floor(v);
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function hash21(x: number, y: number): number {
  return fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453123);
}

function roundedBoxSdf(px: number, py: number, cx: number, cy: number, hw: number, hh: number, r: number): number {
  const rad = Math.min(r, hw, hh);
  const qx = Math.abs(px - cx) - (hw - rad);
  const qy = Math.abs(py - cy) - (hh - rad);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad;
}

interface SpineCss {
  x: number;
  y: number;
  nx: number;
  ny: number;
  widthPx: number;
  twist: number;
  edgeAlpha: number;
}

function evalSpineCss(
  u: number,
  pathId: number,
  slowT: number,
  seedPhase: number,
  w: number,
  h: number,
): SpineCss {
  const ph = seedPhase * 0.23;
  const narrow = w < 580;
  const minDim = Math.min(w, h);
  const ribbonScale = mix(minDim, h, 0.25);

  if (pathId === 1) {
    // "rise": tight horizontal launch along bottom-left, sweeping S-climb into lush wide
    // braided folds across the upper-right behind floating hero cards.
    const s = mix(-0.06, 1.07, u);
    const sPos = Math.max(0, s);
    const sSmooth = smoothstep(0.0, 1.0, clamp(s, 0, 1));
    // Smooth S-climb stays low across left text, swells generously across center-right, then reaches top-right.
    const climb = 0.14 * s + 0.56 * Math.pow(sPos, 1.48) + 0.30 * sSmooth;
    const arch = 0.032 * Math.sin(s * PI * 1.15 - 0.15) + 0.022 * Math.sin(s * 5.0 - 0.5 + slowT * 0.34 + ph);
    const riseSpan = narrow ? 0.72 : 0.87;
    const baseY = narrow ? 0.94 : 0.945;

    const x = s * w;
    const y = (baseY - riseSpan * climb - arch) * h;

    const dSmooth = s > 0 && s < 1 ? 6.0 * s * (1.0 - s) : 0.0;
    const dClimb = 0.14 + 0.56 * 1.48 * Math.pow(Math.max(sPos, 0.0001), 0.48) + 0.30 * dSmooth;
    const dArch =
      0.032 * PI * 1.15 * Math.cos(s * PI * 1.15 - 0.15) +
      0.022 * 5.0 * Math.cos(s * 5.0 - 0.5 + slowT * 0.34 + ph);
    const dxDs = w;
    const dyDs = (-riseSpan * dClimb - dArch) * h;
    const invLen = 1 / Math.max(Math.hypot(dxDs, dyDs), 0.0001);
    const nx = -dyDs * invLen;
    const ny = dxDs * invLen;

    // Very slim bottom-left tail flaring into broad sculpted folds across mid-to-upper right.
    const wFrac = mix(0.036, narrow ? 0.165 : 0.188, smoothstep(0.08, 0.62, s)) * (1.0 - 0.14 * smoothstep(0.84, 1.06, s));
    const wPulse = 1.0 + 0.12 * Math.sin(s * 5.4 - slowT * 0.4 + ph);
    const twistFreq = narrow ? 5.2 : 6.4;
    const twist = s * twistFreq + 0.35 + slowT * 0.36 + 0.34 * Math.sin(s * 2.8 - slowT * 0.24 + ph);
    const edgeAlpha = smoothstep(-0.06, 0.01, s) * (1.0 - smoothstep(1.01, 1.07, s));
    return { x, y, nx, ny, widthPx: ribbonScale * wFrac * wPulse, twist, edgeAlpha };
  }

  if (pathId === 2) {
    // "loop": seamless tilted infinity figure-eight with crisp braided crossovers.
    const theta = u * TWO_PI;
    const drift = slowT * 0.32;
    const tilt = -0.14 + 0.04 * Math.sin(drift * 0.7 + ph);
    const ct = Math.cos(tilt);
    const st = Math.sin(tilt);
    const rx = narrow ? 0.40 : 0.37;
    const ry = narrow ? 0.17 : 0.22;

    const lx = rx * Math.sin(theta) * w;
    const ly = ry * Math.sin(theta * 2.0) * (1.0 + 0.07 * Math.cos(theta + drift)) * h;
    const x = 0.5 * w + lx * ct - ly * st;
    const y = (narrow ? 0.64 : 0.54) * h + lx * st + ly * ct;

    const dlx = rx * Math.cos(theta) * w;
    const dly =
      ry *
      (2.0 * Math.cos(theta * 2.0) * (1.0 + 0.07 * Math.cos(theta + drift)) -
        0.07 * Math.sin(theta * 2.0) * Math.sin(theta + drift)) *
      h;
    const dx = dlx * ct - dly * st;
    const dy = dlx * st + dly * ct;
    const invLen = 1 / Math.max(Math.hypot(dx, dy), 0.0001);
    const nx = -dy * invLen;
    const ny = dx * invLen;

    const wFrac = (narrow ? 0.088 : 0.094) * (0.85 + 0.24 * Math.abs(Math.cos(theta)));
    const twist = theta * 2.0 + drift * 0.8 + 0.28 * Math.sin(theta * 2.0 + ph);
    return { x, y, nx, ny, widthPx: ribbonScale * wFrac, twist, edgeAlpha: 1.0 };
  }

  // "wave" (pathId === 0): wide lower-half twisting ribbon matching the classic white hero.
  // Low left entry -> prominent first crest (~x=0.35) -> deep trough (~x=0.72) -> balanced right lift.
  const s = mix(-0.07, 1.07, u);
  const baseY = narrow ? 0.78 : 0.755;
  const slopeY = narrow ? 0.10 : 0.135;
  const ampY = narrow ? 0.056 : 0.086;
  const waveFreq = narrow ? 5.2 : 6.4;
  // Phase tuned so crest 1 sits around x=0.35 and trough around x=0.72 at STATIC_FLOCK_TIME.
  const wavePhase = s * waveFreq - 1.48 + slowT * 0.26 + ph * 0.35;
  const subPhase = s * 2.8 + 0.65 - slowT * 0.20 + ph * 0.25;

  const x = s * w;
  const y = (baseY - slopeY * (s - 0.15) - ampY * Math.sin(wavePhase) + 0.024 * Math.cos(subPhase)) * h;

  const dxDs = w;
  const dyDs = (-slopeY - ampY * waveFreq * Math.cos(wavePhase) - 0.024 * 2.8 * Math.sin(subPhase)) * h;
  const invLen = 1 / Math.max(Math.hypot(dxDs, dyDs), 0.0001);
  const nx = -dyDs * invLen;
  const ny = dxDs * invLen;

  // Tight left entry blooming into generous braided waves across crest, crossover and trough.
  const wFrac = mix(0.052, narrow ? 0.125 : 0.142, smoothstep(-0.02, 0.42, s));
  const wPulse = 1.0 + 0.13 * Math.sin(s * 4.8 + 0.6 + slowT * 0.32);
  const twistFreq = narrow ? 5.0 : 6.8;
  const twist = s * twistFreq - 0.15 + slowT * 0.34 + 0.36 * Math.sin(s * 2.7 - slowT * 0.22 + ph);
  const edgeAlpha = smoothstep(-0.07, 0.01, s) * (1.0 - smoothstep(1.01, 1.07, s));
  return { x, y, nx, ny, widthPx: ribbonScale * wFrac * wPulse, twist, edgeAlpha };
}

interface RawPos {
  x: number;
  y: number;
  depth: number;
  alpha: number;
  edgeBoost: number;
  isOutlier: boolean;
}

function evalArrowPoint(
  u0: number,
  vRaw: number,
  sheetRand: number,
  speedRand: number,
  jitterN: number,
  cloudX: number,
  cloudY: number,
  time: number,
  dtBurstOffset: number,
  params: FlockFrameParams,
): RawPos {
  const w = Math.max(params.width, 1);
  const h = Math.max(params.height, 1);
  const pathId = FLOCK_PATH_ID[params.path];

  // Arrows travel across the full ribbon in 12 to 18 seconds at speed 1.
  const period = 12.0 + 6.0 * speedRand;
  const u = fract(u0 + time / period);
  const slowT = time * 0.55;

  const isOutlier = sheetRand >= 0.975;
  const isSecondSheet = sheetRand >= 0.485 && sheetRand < 0.975;

  const spine = evalSpineCss(u, pathId, slowT, params.seedPhase, w, h);

  // Arcsine-weighted distribution packs density richly along both edges while keeping a soft,
  // living murmuration breadth instead of thin wire rails.
  const sinV = Math.sin(vRaw * HALF_PI);
  const vEdge = (sinV >= 0 ? 1 : -1) * Math.pow(Math.max(Math.abs(sinV), 0.0001), 0.86);
  const edgeBoost = Math.pow(Math.abs(vEdge), 1.65);

  // Two counter-phased braided sheets weave over and under each other continuously.
  const sheetTwist = isSecondSheet
    ? spine.twist * 0.94 + 1.58 + 0.24 * Math.cos(u * TWO_PI + slowT * 0.26)
    : spine.twist;

  const cosPhi = Math.cos(sheetTwist);
  const sinPhi = Math.sin(sheetTwist);

  // Subtle 3D ribbon camber + silk ruffle gives organic undulating flock thickness.
  const camber = (1.0 - vEdge * vEdge) * (isSecondSheet ? -0.22 : 0.22) * sinPhi;
  const ruffle = 0.085 * Math.sin(u * 13.5 + vRaw * 2.1 + (isSecondSheet ? 1.7 : 0.0) + slowT * 0.48);
  const sheetWave = (isSecondSheet ? -0.11 : 0.10) * Math.sin(u * 8.2 + (isSecondSheet ? 1.9 : 0.0) + slowT * 0.34);

  let normalScale = vEdge * cosPhi + camber + sheetWave + ruffle + jitterN * 0.108;
  let depth = vEdge * sinPhi;

  if (isOutlier) {
    const side = vRaw >= 0 ? 1 : -1;
    const reach = 1.05 + 0.62 * Math.pow(Math.abs(vRaw), 1.8);
    normalScale = side * reach + 0.12 * Math.sin(u * 10.0 + cloudX * 6.0 + slowT);
    depth = 0.25 * Math.cos(cloudY * 5.0 + slowT);
  }

  let px = spine.x + spine.nx * (spine.widthPx * normalScale);
  let py = spine.y + spine.ny * (spine.widthPx * normalScale);

  let alpha = spine.edgeAlpha * (isOutlier ? 0.86 : mix(0.78, 1.0, 0.52 * edgeBoost + 0.3 * (0.5 + 0.5 * depth) + 0.18));

  // Optional target convergence: arrows bank smoothly into the target element and dissolve on arrival.
  if (params.target && params.target.halfW > 0 && params.target.halfH > 0) {
    const arrive = smoothstep(0.22, 0.92, u);
    const funnel = arrive * (0.45 + 0.55 * arrive);
    const offsetScale = mix(1.0, 0.30, funnel);
    const localDx = px - spine.x;
    const localDy = py - spine.y;
    const destX = params.target.cx - params.target.halfW * 0.14;
    const destY = params.target.cy;
    const bentCx = mix(spine.x, destX, funnel);
    const bentCy = mix(spine.y, destY, funnel);
    px = bentCx + localDx * offsetScale;
    py = bentCy + localDy * offsetScale;
    alpha *= 1.0 - smoothstep(0.76, 0.96, u);
  }

  // Gather (0..1): soft Gaussian swirling cloud at 0, tight braided ribbon at 1.
  const gRaw = clamp(params.gather, 0, 1);
  if (gRaw < 0.999) {
    const stagger = hash21(u0 * 13.7, sheetRand * 29.3);
    const g = smoothstep(0.0, 1.0, clamp(gRaw * 1.24 - stagger * 0.24, 0, 1));
    const cAngle = (cloudX + 1.0) * PI;
    const uRad = clamp((cloudY + 1.0) * 0.5, 0.006, 0.999);
    const cRad = Math.min(0.62, Math.sqrt(-2.0 * Math.log(uRad)) * 0.22);
    const orbit = cAngle + time * (0.11 + 0.08 * (1.0 - Math.min(cRad, 0.55)));
    const cx = (0.5 + Math.cos(orbit) * cRad * 1.05 + 0.03 * Math.sin(time * 0.35 + vRaw * 3.1 + params.seedPhase)) * w;
    const cy = (0.52 + Math.sin(orbit) * cRad * 0.92 + 0.03 * Math.cos(time * 0.31 + u0 * 6.28 - params.seedPhase)) * h;
    px = mix(cx, px, g);
    py = mix(cy, py, g);
    const cloudFade = 1.0 - smoothstep(0.42, 0.62, cRad) * 0.55;
    alpha = mix((isOutlier ? 0.68 : 0.88) * cloudFade, alpha, g);
  }

  // Protected clear zone: soft aerodynamic parting + smooth feathering around headline or card box.
  if (params.clear && params.clear.halfW > 0 && params.clear.halfH > 0) {
    const pad = 16.0;
    const halo = 72.0;
    const hw = params.clear.halfW + pad;
    const hh = params.clear.halfH + pad;
    const rad = Math.min(32.0, hw, hh);
    const sd = roundedBoxSdf(px, py, params.clear.cx, params.clear.cy, hw, hh, rad);
    if (sd < halo) {
      const eps = 2.0;
      const gx =
        roundedBoxSdf(px + eps, py, params.clear.cx, params.clear.cy, hw, hh, rad) -
        roundedBoxSdf(px - eps, py, params.clear.cx, params.clear.cy, hw, hh, rad);
      const gy =
        roundedBoxSdf(px, py + eps, params.clear.cx, params.clear.cy, hw, hh, rad) -
        roundedBoxSdf(px, py - eps, params.clear.cx, params.clear.cy, hw, hh, rad);
      const gLen = Math.hypot(gx, gy);
      const nxOut = gLen > 0.001 ? gx / gLen : 0;
      const nyOut = gLen > 0.001 ? gy / gLen : 1;

      const tPush = 1.0 - smoothstep(-32.0, halo, sd);
      const pushDist = tPush * tPush * 44.0;
      px += nxOut * pushDist;
      py += nyOut * pushDist;

      const sdAfter = roundedBoxSdf(px, py, params.clear.cx, params.clear.cy, params.clear.halfW + 8.0, params.clear.halfH + 8.0, 24.0);
      alpha *= smoothstep(-4.0, 26.0, sdAfter);
    }
  }

  // Interactive pointer split within 120 CSS px: smooth aerodynamic wake without pinched spikes.
  if (params.pointerActive > 0.001) {
    const dx = px - params.pointerX;
    const dy = py - params.pointerY;
    const dist = Math.hypot(dx, dy);
    if (dist < POINTER_SPLIT_RADIUS) {
      const uR = clamp(1.0 - dist / POINTER_SPLIT_RADIUS, 0, 1);
      // Soft bell-shaped displacement peaks gently near the center and eases smoothly to zero at 120px.
      const fall = Math.pow(uR, 1.55) * (1.0 - 0.25 * uR);
      let dirX: number;
      let dirY: number;
      if (dist < 1.5) {
        const fallbackA = hash21(u0 * 71.3, vRaw * 43.1) * TWO_PI;
        dirX = Math.cos(fallbackA);
        dirY = Math.sin(fallbackA);
      } else {
        dirX = dx / dist;
        dirY = dy / dist;
      }
      // Smooth streamline slip lets arrows glide cleanly around the bubble without a horizontal crease.
      const slip = (smoothstep(-0.45, 0.45, dirY) * 2.0 - 1.0) * 0.12;
      const push = fall * 84.0 * params.pointerActive;
      px += (dirX * 0.92 - dirY * slip) * push;
      py += (dirY * 0.92 + dirX * slip) * push;
    }
  }

  // Click scatter bursts: organic flock startled outward in varied speeds, returning in 2 seconds.
  const scatterAngle = hash21(u0 * 53.7 + cloudX, sheetRand * 97.1 + cloudY) * TWO_PI;
  const scatterAmp = 0.20 + 1.18 * Math.pow(hash21(cloudY * 31.7, speedRand * 61.3), 1.15);
  for (let b = 0; b < params.bursts.length && b < MAX_BURSTS; b++) {
    const burst = params.bursts[b];
    const age = burst.age + dtBurstOffset;
    if (burst.strength <= 0.001 || age <= 0 || age >= BURST_DURATION) continue;
    const up = smoothstep(0.0, 0.24, age);
    const down = 1.0 - smoothstep(0.20, BURST_DURATION, age);
    const env = up * down * down * burst.strength;
    const dx = px - burst.x;
    const dy = py - burst.y;
    const dist = Math.hypot(dx, dy);
    const reach = mix(0.24, 1.0, 1.0 - smoothstep(0.0, 380.0, dist));
    const safeD = Math.max(dist, 1.0);
    const radX = dx / safeD;
    const radY = dy / safeD;
    const mixX = radX * 0.52 + Math.cos(scatterAngle) * 0.48;
    const mixY = radY * 0.52 + Math.sin(scatterAngle) * 0.48;
    const mLen = Math.max(Math.hypot(mixX, mixY), 0.001);
    const disp = 180.0 * reach * scatterAmp * env;
    px += (mixX / mLen) * disp;
    py += (mixY / mLen) * disp;
  }

  return { x: px, y: py, depth, alpha: clamp(alpha, 0, 1), edgeBoost, isOutlier };
}

/** Evaluates a single arrow's position, flight heading, size and opacity for 2D fallback and offline proofs. */
export function evaluateFlockArrow(buffers: FlockBuffers, index: number, params: FlockFrameParams): ArrowSample {
  const o = index * 4;
  const u0 = buffers.seedA[o];
  const vRaw = buffers.seedA[o + 1];
  const sheetRand = buffers.seedA[o + 2];
  const speedRand = buffers.seedA[o + 3];
  const sizeRand = buffers.seedB[o];
  const jitterN = buffers.seedB[o + 1];
  const cloudX = buffers.seedB[o + 2];
  const cloudY = buffers.seedB[o + 3];

  const dtH = 0.035;
  const cur = evalArrowPoint(u0, vRaw, sheetRand, speedRand, jitterN, cloudX, cloudY, params.time, 0, params);
  const ahead = evalArrowPoint(u0, vRaw, sheetRand, speedRand, jitterN, cloudX, cloudY, params.time + dtH, dtH, params);
  const behind = evalArrowPoint(u0, vRaw, sheetRand, speedRand, jitterN, cloudX, cloudY, params.time - dtH, -dtH, params);

  let vx = ahead.x - behind.x;
  let vy = ahead.y - behind.y;
  const wrapLimit = Math.max(params.width, params.height) * 0.35;
  if (Math.hypot(vx, vy) > wrapLimit) {
    vx = ahead.x - cur.x;
    vy = ahead.y - cur.y;
    if (Math.hypot(vx, vy) > wrapLimit) {
      vx = cur.x - behind.x;
      vy = cur.y - behind.y;
    }
  }

  const angle = Math.hypot(vx, vy) > 0.0001 ? Math.atan2(vy, vx) : 0;
  const viewportScale = mix(0.76, 1.0, smoothstep(340, 760, params.width));
  const depthScale = mix(0.86, 1.14, 0.5 + 0.5 * clamp(cur.depth, -1, 1));
  const outlierScale = cur.isOutlier ? 0.90 : 1.0;
  const baseScale = mix(0.64, 1.32, sizeRand);
  const size = clamp(params.size * viewportScale * baseScale * depthScale * outlierScale, 3.4, 18.0);

  return {
    x: cur.x,
    y: cur.y,
    angle,
    size,
    alpha: cur.alpha,
    depth: cur.depth,
  };
}

/**
 * Exact signed distance to the symmetric notched arrowhead in local `[-1, 1]` coordinates
 * pointing toward `+x`. Negative inside, positive outside. Mirrors the GLSL fragment SDF.
 */
export function notchedArrowSdf(lx: number, ly: number): number {
  const px = lx;
  const py = Math.abs(ly);

  const ax = 0.95;
  const ay = 0.0;
  const bx = -0.80;
  const by = 0.64;
  const cx = -0.14;
  const cy = 0.0;

  const abx = bx - ax;
  const aby = by - ay;
  const bcx = cx - bx;
  const bcy = cy - by;

  const t1 = clamp(((px - ax) * abx + (py - ay) * aby) / (abx * abx + aby * aby), 0, 1);
  const d1 = Math.hypot(px - (ax + abx * t1), py - (ay + aby * t1));

  const t2 = clamp(((px - bx) * bcx + (py - by) * bcy) / (bcx * bcx + bcy * bcy), 0, 1);
  const d2 = Math.hypot(px - (bx + bcx * t2), py - (by + bcy * t2));

  const c1 = abx * (py - ay) - aby * (px - ax);
  const c2 = bcx * (py - by) - bcy * (px - bx);
  const inside = c1 > 0 && c2 > 0;
  return (inside ? -1 : 1) * Math.min(d1, d2);
}

/* ------------------------------------------------------------------------- GLSL ES 3.00 shaders */

/** WebGL2 vertex shader mirroring `evaluateFlockArrow` with zero per-frame buffer uploads. */
export const ARROW_FLOCK_VERTEX_SHADER = /* glsl */ `#version 300 es
precision highp float;

in vec4 a_seedA;
in vec4 a_seedB;

uniform float u_time;
uniform vec2 u_resolution;
uniform float u_dpr;
uniform vec2 u_size;
uniform int u_path;
uniform float u_gather;
uniform float u_arrowSize;
uniform float u_seedPhase;
uniform vec2 u_pointerCss;
uniform float u_pointerActive;
uniform float u_pointCount;
uniform vec4 u_clear;
uniform vec4 u_target;
uniform vec4 u_bursts[${MAX_BURSTS}];

out float v_angle;
out float v_alpha;
out float v_pointPx;

const float PI = 3.14159265359;
const float TWO_PI = 6.28318530718;
const float HALF_PI = 1.57079632679;
const float POINTER_RADIUS = ${POINTER_SPLIT_RADIUS.toFixed(1)};
const float BURST_DUR = ${BURST_DURATION.toFixed(1)};

float hash21(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float roundedBoxSdf(vec2 p, vec2 c, vec2 halfSize, float r) {
  float rad = min(r, min(halfSize.x, halfSize.y));
  vec2 q = abs(p - c) - (halfSize - rad);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - rad;
}

struct SpineCss {
  vec2 pos;
  vec2 normal;
  float widthPx;
  float twist;
  float edgeAlpha;
};

SpineCss evalSpine(float u, float slowT, vec2 size) {
  float ph = u_seedPhase * 0.23;
  bool narrow = size.x < 580.0;
  float minDim = min(size.x, size.y);
  float ribbonScale = mix(minDim, size.y, 0.25);
  SpineCss sp;

  if (u_path == 1) {
    float s = mix(-0.06, 1.07, u);
    float sPos = max(0.0, s);
    float sSmooth = smoothstep(0.0, 1.0, clamp(s, 0.0, 1.0));
    float climb = 0.14 * s + 0.56 * pow(max(sPos, 0.0001), 1.48) * step(0.0, s) + 0.30 * sSmooth;
    float arch = 0.032 * sin(s * PI * 1.15 - 0.15) + 0.022 * sin(s * 5.0 - 0.5 + slowT * 0.34 + ph);
    float riseSpan = narrow ? 0.72 : 0.87;
    float baseY = narrow ? 0.94 : 0.945;

    sp.pos = vec2(s * size.x, (baseY - riseSpan * climb - arch) * size.y);

    float dSmooth = (s > 0.0 && s < 1.0) ? 6.0 * s * (1.0 - s) : 0.0;
    float dClimb = 0.14 + 0.56 * 1.48 * pow(max(sPos, 0.0001), 0.48) * step(0.0, s) + 0.30 * dSmooth;
    float dArch = 0.032 * PI * 1.15 * cos(s * PI * 1.15 - 0.15) + 0.022 * 5.0 * cos(s * 5.0 - 0.5 + slowT * 0.34 + ph);
    vec2 tang = vec2(size.x, (-riseSpan * dClimb - dArch) * size.y);
    float invLen = 1.0 / max(length(tang), 0.0001);
    sp.normal = vec2(-tang.y * invLen, tang.x * invLen);

    float wFrac = mix(0.036, narrow ? 0.165 : 0.188, smoothstep(0.08, 0.62, s)) * (1.0 - 0.14 * smoothstep(0.84, 1.06, s));
    float wPulse = 1.0 + 0.12 * sin(s * 5.4 - slowT * 0.4 + ph);
    float twistFreq = narrow ? 5.2 : 6.4;
    sp.widthPx = ribbonScale * wFrac * wPulse;
    sp.twist = s * twistFreq + 0.35 + slowT * 0.36 + 0.34 * sin(s * 2.8 - slowT * 0.24 + ph);
    sp.edgeAlpha = smoothstep(-0.06, 0.01, s) * (1.0 - smoothstep(1.01, 1.07, s));
    return sp;
  }

  if (u_path == 2) {
    float theta = u * TWO_PI;
    float drift = slowT * 0.32;
    float tilt = -0.14 + 0.04 * sin(drift * 0.7 + ph);
    float ct = cos(tilt);
    float st = sin(tilt);
    float rx = narrow ? 0.40 : 0.37;
    float ry = narrow ? 0.17 : 0.22;

    float lx = rx * sin(theta) * size.x;
    float ly = ry * sin(theta * 2.0) * (1.0 + 0.07 * cos(theta + drift)) * size.y;
    sp.pos = vec2(0.5 * size.x + lx * ct - ly * st, (narrow ? 0.64 : 0.54) * size.y + lx * st + ly * ct);

    float dlx = rx * cos(theta) * size.x;
    float dly = ry * (2.0 * cos(theta * 2.0) * (1.0 + 0.07 * cos(theta + drift)) - 0.07 * sin(theta * 2.0) * sin(theta + drift)) * size.y;
    vec2 tang = vec2(dlx * ct - dly * st, dlx * st + dly * ct);
    float invLen = 1.0 / max(length(tang), 0.0001);
    sp.normal = vec2(-tang.y * invLen, tang.x * invLen);

    float wFrac = (narrow ? 0.088 : 0.094) * (0.85 + 0.24 * abs(cos(theta)));
    sp.widthPx = ribbonScale * wFrac;
    sp.twist = theta * 2.0 + drift * 0.8 + 0.28 * sin(theta * 2.0 + ph);
    sp.edgeAlpha = 1.0;
    return sp;
  }

  float s = mix(-0.07, 1.07, u);
  float baseY = narrow ? 0.78 : 0.755;
  float slopeY = narrow ? 0.10 : 0.135;
  float ampY = narrow ? 0.056 : 0.086;
  float waveFreq = narrow ? 5.2 : 6.4;
  float wavePhase = s * waveFreq - 1.48 + slowT * 0.26 + ph * 0.35;
  float subPhase = s * 2.8 + 0.65 - slowT * 0.20 + ph * 0.25;

  sp.pos = vec2(s * size.x, (baseY - slopeY * (s - 0.15) - ampY * sin(wavePhase) + 0.024 * cos(subPhase)) * size.y);

  vec2 tang = vec2(size.x, (-slopeY - ampY * waveFreq * cos(wavePhase) - 0.024 * 2.8 * sin(subPhase)) * size.y);
  float invLen = 1.0 / max(length(tang), 0.0001);
  sp.normal = vec2(-tang.y * invLen, tang.x * invLen);

  float wFrac = mix(0.052, narrow ? 0.125 : 0.142, smoothstep(-0.02, 0.42, s));
  float wPulse = 1.0 + 0.13 * sin(s * 4.8 + 0.6 + slowT * 0.32);
  float twistFreq = narrow ? 5.0 : 6.8;
  sp.widthPx = ribbonScale * wFrac * wPulse;
  sp.twist = s * twistFreq - 0.15 + slowT * 0.34 + 0.36 * sin(s * 2.7 - slowT * 0.22 + ph);
  sp.edgeAlpha = smoothstep(-0.07, 0.01, s) * (1.0 - smoothstep(1.01, 1.07, s));
  return sp;
}

struct ArrowPose {
  vec2 posCss;
  float depth;
  float alpha;
  bool isOutlier;
};

ArrowPose evalArrow(float timeVal, float dtBurst) {
  float u0 = a_seedA.x;
  float vRaw = a_seedA.y;
  float sheetRand = a_seedA.z;
  float speedRand = a_seedA.w;
  float jitterN = a_seedB.y;
  float cloudX = a_seedB.z;
  float cloudY = a_seedB.w;

  vec2 size = max(u_size, vec2(1.0));
  float period = 12.0 + 6.0 * speedRand;
  float u = fract(u0 + timeVal / period);
  float slowT = timeVal * 0.55;

  bool isOutlier = sheetRand >= 0.975;
  bool isSecond = sheetRand >= 0.485 && sheetRand < 0.975;

  SpineCss sp = evalSpine(u, slowT, size);

  float sinV = sin(vRaw * HALF_PI);
  float vEdge = (sinV >= 0.0 ? 1.0 : -1.0) * pow(max(abs(sinV), 0.0001), 0.86);
  float edgeBoost = pow(abs(vEdge), 1.65);

  float sheetTwist = isSecond
    ? sp.twist * 0.94 + 1.58 + 0.24 * cos(u * TWO_PI + slowT * 0.26)
    : sp.twist;
  float cosPhi = cos(sheetTwist);
  float sinPhi = sin(sheetTwist);

  float camber = (1.0 - vEdge * vEdge) * (isSecond ? -0.22 : 0.22) * sinPhi;
  float ruffle = 0.085 * sin(u * 13.5 + vRaw * 2.1 + (isSecond ? 1.7 : 0.0) + slowT * 0.48);
  float sheetWave = (isSecond ? -0.11 : 0.10) * sin(u * 8.2 + (isSecond ? 1.9 : 0.0) + slowT * 0.34);

  float normalScale = vEdge * cosPhi + camber + sheetWave + ruffle + jitterN * 0.108;
  float depth = vEdge * sinPhi;

  if (isOutlier) {
    float side = vRaw >= 0.0 ? 1.0 : -1.0;
    float reach = 1.05 + 0.62 * pow(max(abs(vRaw), 0.0001), 1.8);
    normalScale = side * reach + 0.12 * sin(u * 10.0 + cloudX * 6.0 + slowT);
    depth = 0.25 * cos(cloudY * 5.0 + slowT);
  }

  vec2 p = sp.pos + sp.normal * (sp.widthPx * normalScale);
  float alpha = sp.edgeAlpha * (isOutlier ? 0.86 : mix(0.78, 1.0, 0.52 * edgeBoost + 0.3 * (0.5 + 0.5 * depth) + 0.18));

  if (u_target.z > 0.0 && u_target.w > 0.0) {
    float arrive = smoothstep(0.22, 0.92, u);
    float funnel = arrive * (0.45 + 0.55 * arrive);
    float offsetScale = mix(1.0, 0.30, funnel);
    vec2 localOff = p - sp.pos;
    vec2 dest = vec2(u_target.x - u_target.z * 0.14, u_target.y);
    vec2 bentCenter = mix(sp.pos, dest, funnel);
    p = bentCenter + localOff * offsetScale;
    alpha *= 1.0 - smoothstep(0.76, 0.96, u);
  }

  float gRaw = clamp(u_gather, 0.0, 1.0);
  if (gRaw < 0.999) {
    float stagger = hash21(vec2(u0 * 13.7, sheetRand * 29.3));
    float g = smoothstep(0.0, 1.0, clamp(gRaw * 1.24 - stagger * 0.24, 0.0, 1.0));
    float cAngle = (cloudX + 1.0) * PI;
    float uRad = clamp((cloudY + 1.0) * 0.5, 0.006, 0.999);
    float cRad = min(0.62, sqrt(-2.0 * log(uRad)) * 0.22);
    float orbit = cAngle + timeVal * (0.11 + 0.08 * (1.0 - min(cRad, 0.55)));
    vec2 cloudPos = vec2(
      0.5 + cos(orbit) * cRad * 1.05 + 0.03 * sin(timeVal * 0.35 + vRaw * 3.1 + u_seedPhase),
      0.52 + sin(orbit) * cRad * 0.92 + 0.03 * cos(timeVal * 0.31 + u0 * 6.28 - u_seedPhase)
    ) * size;
    p = mix(cloudPos, p, g);
    float cloudFade = 1.0 - smoothstep(0.42, 0.62, cRad) * 0.55;
    alpha = mix((isOutlier ? 0.68 : 0.88) * cloudFade, alpha, g);
  }

  if (u_clear.z > 0.0 && u_clear.w > 0.0) {
    float pad = 16.0;
    float halo = 72.0;
    vec2 hBox = u_clear.zw + pad;
    float rad = min(32.0, min(hBox.x, hBox.y));
    float sd = roundedBoxSdf(p, u_clear.xy, hBox, rad);
    if (sd < halo) {
      float eps = 2.0;
      float gx = roundedBoxSdf(p + vec2(eps, 0.0), u_clear.xy, hBox, rad) - roundedBoxSdf(p - vec2(eps, 0.0), u_clear.xy, hBox, rad);
      float gy = roundedBoxSdf(p + vec2(0.0, eps), u_clear.xy, hBox, rad) - roundedBoxSdf(p - vec2(0.0, eps), u_clear.xy, hBox, rad);
      vec2 grad = vec2(gx, gy);
      float gLen = length(grad);
      vec2 nOut = gLen > 0.001 ? grad / gLen : vec2(0.0, 1.0);

      float tPush = 1.0 - smoothstep(-32.0, halo, sd);
      p += nOut * (tPush * tPush * 44.0);

      float sdAfter = roundedBoxSdf(p, u_clear.xy, u_clear.zw + 8.0, 24.0);
      alpha *= smoothstep(-4.0, 26.0, sdAfter);
    }
  }

  if (u_pointerActive > 0.001) {
    vec2 d = p - u_pointerCss;
    float dist = length(d);
    if (dist < POINTER_RADIUS) {
      float uR = clamp(1.0 - dist / POINTER_RADIUS, 0.0, 1.0);
      float fall = pow(max(uR, 0.0001), 1.55) * (1.0 - 0.25 * uR);
      vec2 dir;
      if (dist < 1.5) {
        float fa = hash21(vec2(u0 * 71.3, vRaw * 43.1)) * TWO_PI;
        dir = vec2(cos(fa), sin(fa));
      } else {
        dir = d / dist;
      }
      float slip = (smoothstep(-0.45, 0.45, dir.y) * 2.0 - 1.0) * 0.12;
      float push = fall * 84.0 * u_pointerActive;
      p += vec2(dir.x * 0.92 - dir.y * slip, dir.y * 0.92 + dir.x * slip) * push;
    }
  }

  float scatterAngle = hash21(vec2(u0 * 53.7 + cloudX, sheetRand * 97.1 + cloudY)) * TWO_PI;
  float scatterAmp = 0.20 + 1.18 * pow(max(hash21(vec2(cloudY * 31.7, speedRand * 61.3)), 0.0001), 1.15);
  vec2 scatterVec = vec2(cos(scatterAngle), sin(scatterAngle));
  for (int i = 0; i < ${MAX_BURSTS}; i++) {
    vec4 burst = u_bursts[i];
    float age = burst.z + dtBurst;
    if (burst.w > 0.001 && age > 0.0 && age < BURST_DUR) {
      float up = smoothstep(0.0, 0.24, age);
      float down = 1.0 - smoothstep(0.20, BURST_DUR, age);
      float env = up * down * down * burst.w;
      vec2 d = p - burst.xy;
      float dist = length(d);
      float reach = mix(0.24, 1.0, 1.0 - smoothstep(0.0, 380.0, dist));
      vec2 rad = d / max(dist, 1.0);
      vec2 dir = normalize(rad * 0.52 + scatterVec * 0.48 + vec2(0.0001));
      p += dir * (180.0 * reach * scatterAmp * env);
    }
  }

  ArrowPose outPose;
  outPose.posCss = p;
  outPose.depth = depth;
  outPose.alpha = clamp(alpha, 0.0, 1.0);
  outPose.isOutlier = isOutlier;
  return outPose;
}

void main() {
  float dtH = 0.035;
  ArrowPose cur = evalArrow(u_time, 0.0);
  ArrowPose ahead = evalArrow(u_time + dtH, dtH);
  ArrowPose behind = evalArrow(u_time - dtH, -dtH);

  vec2 vel = ahead.posCss - behind.posCss;
  float wrapLimit = max(u_size.x, u_size.y) * 0.35;
  if (length(vel) > wrapLimit) {
    vel = ahead.posCss - cur.posCss;
    if (length(vel) > wrapLimit) {
      vel = cur.posCss - behind.posCss;
    }
  }

  float angle = length(vel) > 0.0001 ? atan(vel.y, vel.x) : 0.0;
  float viewportScale = mix(0.76, 1.0, smoothstep(340.0, 760.0, u_size.x));
  float depthScale = mix(0.86, 1.14, 0.5 + 0.5 * clamp(cur.depth, -1.0, 1.0));
  float outlierScale = cur.isOutlier ? 0.90 : 1.0;
  float baseScale = mix(0.64, 1.32, a_seedB.x);
  float densityComp = mix(1.0, sqrt(9000.0 / max(1500.0, u_pointCount)), 0.08);
  float cssSize = clamp(u_arrowSize * viewportScale * baseScale * depthScale * outlierScale * densityComp, 3.4, 20.0);

  vec2 size = max(u_size, vec2(1.0));
  vec2 ndc = vec2((cur.posCss.x / size.x) * 2.0 - 1.0, 1.0 - (cur.posCss.y / size.y) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);

  float pointPx = cssSize * u_dpr * 1.18;
  gl_PointSize = clamp(pointPx, 4.0, 48.0);

  v_angle = angle;
  v_alpha = cur.alpha;
  v_pointPx = gl_PointSize;
}
`;

/** WebGL2 fragment shader cutting out a sharp, anti-aliased notched arrowhead oriented along `v_angle`. */
export const ARROW_FLOCK_FRAGMENT_SHADER = /* glsl */ `#version 300 es
precision highp float;

in float v_angle;
in float v_alpha;
in float v_pointPx;

uniform vec3 u_color;

out vec4 fragColor;

float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h);
}

float sdNotchedArrow(vec2 p) {
  vec2 q = vec2(p.x, abs(p.y));
  const vec2 A = vec2(0.95, 0.0);
  const vec2 B = vec2(-0.80, 0.64);
  const vec2 C = vec2(-0.14, 0.0);

  float d = min(sdSegment(q, A, B), sdSegment(q, B, C));
  vec2 ab = B - A;
  vec2 bc = C - B;
  vec2 qa = q - A;
  vec2 qb = q - B;
  float c1 = ab.x * qa.y - ab.y * qa.x;
  float c2 = bc.x * qb.y - bc.y * qb.x;
  return (c1 > 0.0 && c2 > 0.0) ? -d : d;
}

void main() {
  if (v_alpha <= 0.005) discard;
  vec2 d = (gl_PointCoord - 0.5) * 2.0 * 1.18;
  float c = cos(v_angle);
  float s = sin(v_angle);
  vec2 local = vec2(d.x * c + d.y * s, -d.x * s + d.y * c);

  float sd = sdNotchedArrow(local);
  float aa = max(2.1 / max(v_pointPx, 4.0), 0.035);
  float cov = 1.0 - smoothstep(-aa * 0.25, aa * 0.55, sd);
  if (cov <= 0.005) discard;

  float a = clamp(v_alpha * cov, 0.0, 1.0);
  fragColor = vec4(u_color * a, a);
}
`;
