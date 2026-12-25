"use client";

import { useEffect, useRef, type ComponentProps } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { cssColorToRgb, observeTheme, type Vec3 } from "@/lib/color";
import { fibonacciSphere, project, rotate } from "@/lib/dot-sphere";
import { duration, ease } from "@/lib/motion";
import { createRandom } from "@/lib/random";
import { cn } from "@/lib/utils";

/** Visual form of the dot sphere. */
export type DotSphereForm = "moon" | "ripple" | "drape";

/** Agent status represented by lighting, shape, motion, and accessible text. */
export type DotSphereState =
  | "idle"
  | "listening"
  | "thinking"
  | "searching"
  | "speaking"
  | "done"
  | "error";

export interface DotSphereStatusProps
  extends Omit<ComponentProps<"div">, "children" | "color"> {
  /** Visual form of the dot sphere. @default "moon" */
  form?: DotSphereForm;
  /** Current agent state; drives lighting, shape, motion, and status announcement. @default "idle" */
  state?: DotSphereState;
  /** Normalized activity or audio level from 0 to 1, used in listening and speaking states. @default 0 */
  level?: number;
  /** Square size of the sphere canvas in CSS pixels (clamped to 24–400). @default 200 */
  size?: number;
  /** Primary dot color (any CSS color or theme variable). @default "var(--foreground)" */
  color?: string;
  /** Dot color used in the error state (any CSS color or theme variable). @default "var(--destructive-text)" */
  errorColor?: string;
  /** Show the visible blur-swapping state label below the sphere. @default true */
  showLabel?: boolean;
  /** Custom accessible and visible text for each state. */
  labels?: Partial<Record<DotSphereState, string>>;
  /** Seed for deterministic dot phase and shimmer variation. @default 254 */
  seed?: string | number;
  /** Pause continuous motion while keeping the current state rendered. @default false */
  paused?: boolean;
}

const DEFAULT_LABELS: Record<DotSphereState, string> = {
  idle: "Idle",
  listening: "Listening",
  thinking: "Thinking",
  searching: "Searching",
  speaking: "Speaking",
  done: "Done",
  error: "Error",
};

const STATE_INDEX: Record<DotSphereState, number> = {
  idle: 0,
  listening: 1,
  thinking: 2,
  searching: 3,
  speaking: 4,
  done: 5,
  error: 6,
};

/** Still pose timestamps (in seconds) so every state is distinct under reduced motion. */
const STILL_TIME: Record<DotSphereState, number> = {
  idle: 0.4,
  listening: 1.25,
  thinking: 2.28,
  searching: 0.16,
  speaking: 0.85,
  done: 0,
  error: 0,
};

const TWO_PI = Math.PI * 2;
const BUCKETS = 8;
const BUCKET_ALPHA_DARK = [0.12, 0.22, 0.34, 0.47, 0.6, 0.73, 0.86, 1.0];
const BUCKET_ALPHA_LIGHT = [0.15, 0.26, 0.38, 0.51, 0.63, 0.76, 0.88, 1.0];

// Spring slots: 0..6 = state weights, 7 = error color mix (faster ~300 ms).
const SPRING_COUNT = 8;
const WEIGHT_STIFFNESS = 120;
const WEIGHT_DAMPING = 22; // ~600 ms critically damped settle
const ERROR_STIFFNESS = 380;
const ERROR_DAMPING = 39; // ~300 ms critically damped settle
const SHAKE_DURATION = 0.44;
const SUB_DT = 1 / 120;

const DENSE_DOTS = 1800;
const SMALL_DOTS = 200;
const SMALL_THRESHOLD = 48;

interface SphereBuffers {
  count: number;
  base: Float32Array;
  work: Float32Array;
  rotated: Float32Array;
  projected: Float32Array;
  randA: Float32Array;
  randB: Float32Array;
  // Precomputed per-dot angular constants (avoids hypot/sqrt/Chebyshev trig per frame).
  cf: Float32Array;
  sf: Float32Array;
  c3: Float32Array;
  s3: Float32Array;
  c5: Float32Array;
  s5: Float32Array;
  dotRadius: Float32Array;
  bucketHead: Int32Array;
  bucketNext: Int32Array;
}

function createBuffers(count: number, seed: string | number): SphereBuffers {
  const base = fibonacciSphere(count);
  const rand = createRandom(seed);
  const randA = new Float32Array(count);
  const randB = new Float32Array(count);
  const cf = new Float32Array(count);
  const sf = new Float32Array(count);
  const c3 = new Float32Array(count);
  const s3 = new Float32Array(count);
  const c5 = new Float32Array(count);
  const s5 = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    randA[i] = rand.next();
    randB[i] = rand.next();
    const o = i * 3;
    const bx = base[o];
    const bz = base[o + 2];
    const r = Math.hypot(bx, bz);
    const cosF = r > 1e-4 ? bx / r : 1;
    const sinF = r > 1e-4 ? bz / r : 0;
    const c2 = cosF * cosF - sinF * sinF;
    const s2 = 2 * sinF * cosF;
    const cos3 = cosF * c2 - sinF * s2;
    const sin3 = sinF * c2 + cosF * s2;
    cf[i] = cosF;
    sf[i] = sinF;
    c3[i] = cos3;
    s3[i] = sin3;
    c5[i] = c2 * cos3 - s2 * sin3;
    s5[i] = s2 * cos3 + c2 * sin3;
  }
  return {
    count,
    base,
    work: new Float32Array(count * 3),
    rotated: new Float32Array(count * 3),
    projected: new Float32Array(count * 3),
    randA,
    randB,
    cf,
    sf,
    c3,
    s3,
    c5,
    s5,
    dotRadius: new Float32Array(count),
    bucketHead: new Int32Array(BUCKETS),
    bucketNext: new Int32Array(count),
  };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = (x - edge0) / (edge1 - edge0);
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  return c * c * (3 - 2 * c);
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function rgbString([r, g, b]: Vec3): string {
  return `rgb(${r},${g},${b})`;
}

function isResting(state: DotSphereState): boolean {
  return state === "done" || state === "error";
}

function setTargets(target: Float64Array, state: DotSphereState): void {
  target.fill(0);
  target[STATE_INDEX[state]] = 1;
  target[7] = state === "error" ? 1 : 0;
}

function snapSprings(cur: Float64Array, vel: Float64Array, target: Float64Array): void {
  for (let i = 0; i < SPRING_COUNT; i++) {
    cur[i] = target[i];
    vel[i] = 0;
  }
}

export function DotSphereStatus({
  form = "moon",
  state = "idle",
  level = 0,
  size = 200,
  color = "var(--foreground)",
  errorColor = "var(--destructive-text)",
  showLabel = true,
  labels,
  seed = 254,
  paused = false,
  className,
  style,
  ...props
}: DotSphereStatusProps) {
  const clampedSize = Number.isFinite(size) ? Math.min(400, Math.max(24, size)) : 200;
  const clampedLevel = Number.isFinite(level) ? clamp01(level) : 0;
  const reduceMotion = useReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const stateLabel = labels?.[state] ?? DEFAULT_LABELS[state];

  const liveRef = useRef({
    form,
    state,
    level: clampedLevel,
    size: clampedSize,
    color,
    errorColor,
    seed,
    paused,
  });

  const controllerRef = useRef<{
    onStateChange: (next: DotSphereState) => void;
    onPauseChange: (next: boolean) => void;
    onVisualChange: () => void;
    onSeedChange: (next: string | number) => void;
  } | null>(null);

  // Keep latest props in a ref without recreating the canvas loop.
  useEffect(() => {
    const prev = liveRef.current;
    liveRef.current = {
      form,
      state,
      level: clampedLevel,
      size: clampedSize,
      color,
      errorColor,
      seed,
      paused,
    };
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    if (prev.seed !== seed) ctrl.onSeedChange(seed);
    if (
      prev.color !== color ||
      prev.errorColor !== errorColor ||
      prev.form !== form ||
      prev.size !== clampedSize
    ) {
      ctrl.onVisualChange();
    }
    if (prev.state !== state) ctrl.onStateChange(state);
    if (prev.paused !== paused) ctrl.onPauseChange(paused);
  }, [form, state, clampedLevel, clampedSize, color, errorColor, seed, paused]);

  useEffect(() => {
    const el = canvasRef.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;

    const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = reduceQuery.matches;

    let cssSize = 0;
    let dpr = 1;
    let visible = true;
    let raf = 0;
    let lastNow = 0;
    let elapsed = STILL_TIME[liveRef.current.state];
    let smoothLevel = liveRef.current.level;
    let shakeTime = 0;
    let shakeActive = false;

    const cur = new Float64Array(SPRING_COUNT);
    const vel = new Float64Array(SPRING_COUNT);
    const target = new Float64Array(SPRING_COUNT);
    setTargets(target, liveRef.current.state);
    snapSprings(cur, vel, target);

    let buffers = createBuffers(
      liveRef.current.size < SMALL_THRESHOLD ? SMALL_DOTS : DENSE_DOTS,
      liveRef.current.seed,
    );

    let baseRgb: Vec3 = [245, 245, 244];
    let errorRgb: Vec3 = [248, 113, 113];
    let baseRgbStr = rgbString(baseRgb);
    let errorRgbStr = rgbString(errorRgb);
    let isDarkInk = false;
    let lastColorKey = "";
    let lastMixQuant = -1;
    let cachedMixStr = baseRgbStr;

    const resolveColors = (force = false) => {
      const { color: c, errorColor: ec } = liveRef.current;
      const key = `${c}\0${ec}`;
      if (!force && key === lastColorKey) return;
      lastColorKey = key;
      baseRgb = cssColorToRgb(c, el);
      errorRgb = cssColorToRgb(ec, el);
      baseRgbStr = rgbString(baseRgb);
      errorRgbStr = rgbString(errorRgb);
      const lum = 0.2126 * baseRgb[0] + 0.7152 * baseRgb[1] + 0.0722 * baseRgb[2];
      isDarkInk = lum < 128;
      lastMixQuant = -1;
    };

    const getMixFill = (mix: number): string => {
      if (mix <= 0.002) return baseRgbStr;
      if (mix >= 0.998) return errorRgbStr;
      const q = Math.round(mix * 255);
      if (q === lastMixQuant) return cachedMixStr;
      lastMixQuant = q;
      const t = q / 255;
      const r = Math.round(baseRgb[0] + (errorRgb[0] - baseRgb[0]) * t);
      const g = Math.round(baseRgb[1] + (errorRgb[1] - baseRgb[1]) * t);
      const b = Math.round(baseRgb[2] + (errorRgb[2] - baseRgb[2]) * t);
      cachedMixStr = `rgb(${r},${g},${b})`;
      return cachedMixStr;
    };

    const resize = () => {
      const rectW = el.clientWidth || liveRef.current.size;
      cssSize = Math.min(400, Math.max(24, rectW));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const px = Math.max(1, Math.round(cssSize * dpr));
      if (el.width !== px || el.height !== px) {
        el.width = px;
        el.height = px;
      }
      const needed = cssSize < SMALL_THRESHOLD ? SMALL_DOTS : DENSE_DOTS;
      if (buffers.count !== needed) {
        buffers = createBuffers(needed, liveRef.current.seed);
      }
    };

    const draw = (t: number) => {
      if (cssSize <= 0) return;
      const { form: activeForm, state: activeState } = liveRef.current;
      const count = buffers.count;
      const base = buffers.base;
      const work = buffers.work;
      const rotated = buffers.rotated;
      const projected = buffers.projected;
      const randA = buffers.randA;
      const randB = buffers.randB;
      const dotRadius = buffers.dotRadius;
      const bucketHead = buffers.bucketHead;
      const bucketNext = buffers.bucketNext;

      const wIdle = cur[0];
      const wListen = cur[1];
      const wThink = cur[2];
      const wSearch = cur[3];
      const wSpeak = cur[4];
      const wDone = cur[5];
      const wErr = cur[6];
      const errorMix = cur[7];

      // Under reduced motion, give listening/speaking a clear texture even at level 0.
      const effLevel = reduced
        ? Math.max(liveRef.current.level, wListen * 0.55 + wSpeak * 0.65)
        : smoothLevel;

      let shakeX = 0;
      if (shakeActive && !reduced) {
        const decay = Math.exp(-shakeTime * 9.5);
        shakeX = Math.sin(shakeTime * 52) * decay * cssSize * 0.045;
      }

      const cx = cssSize * 0.5 + shakeX;
      const baseRadius = activeForm === "drape" ? cssSize * 0.385 : cssSize * 0.405;
      const cy = activeForm === "drape" ? cssSize * 0.48 : cssSize * 0.5;
      const perspective = 0.22;
      const small = count <= SMALL_DOTS;
      const baseDotR = small
        ? Math.max(0.85, baseRadius * 0.068)
        : Math.max(0.75, baseRadius * 0.0195);

      // Gentle camera angles per form & state; settle to clean canonical view in done/error.
      const activeWeight = 1 - Math.min(1, wDone + wErr);
      let yaw = 0;
      let pitch = 0;
      let roll = 0;

      if (activeForm === "moon") {
        yaw = Math.sin(t * 0.38) * 0.05 * activeWeight;
        pitch = 0.08 * wIdle + 0.04 * wThink - 0.04 * wErr;
      } else if (activeForm === "ripple") {
        yaw =
          (t * 0.22 * wIdle +
            t * 0.18 * wListen +
            Math.sin(t * 0.7) * 0.22 * wThink +
            t * 0.42 * wSearch +
            Math.sin(t * 0.45) * 0.08 * wSpeak) *
            activeWeight +
          0.16 * (wDone + wErr + wThink * 0.5);
        pitch =
          -0.14 +
          0.07 * Math.sin(t * 0.5) * (wIdle + wSearch) +
          0.05 * wThink;
        roll = 0.08 * wSearch * Math.sin(t * 0.9);
      } else {
        // Drape faces front cleanly; Searching leans and stretches smoothly side to side.
        yaw = Math.sin(t * 0.45) * 0.06 * activeWeight;
        pitch = -0.1 + 0.04 * wThink + 0.03 * wDone;
        roll =
          Math.sin(t * 1.45) * 0.16 * wSearch +
          0.09 * wErr;
      }

      // Compute displaced geometry for Ripple and Drape (Moon stays a pure sphere).
      let geom = base;
      if (activeForm === "ripple") {
        geom = work;
        const thPhase = t * 1.5;
        const thOff = Math.sin(thPhase) * 0.62;
        const thNx = 0.64;
        const thNy = 0.56;
        const thNz = 0.526;

        const idleA = t * 0.55;
        const idNx = Math.cos(idleA) * 0.65;
        const idNy = 0.55;
        const idNz = Math.sin(idleA) * 0.52;

        const sa = t * 1.15;
        const s1x = Math.cos(sa);
        const s1y = 0.36;
        const s1z = Math.sin(sa);
        const s1l = Math.hypot(s1x, s1y, s1z);
        const p1x = s1x / s1l;
        const p1y = s1y / s1l;
        const p1z = s1z / s1l;

        const s2 = -t * 0.9 + 1.1;
        const s2x = Math.cos(s2) * 0.7;
        const s2y = Math.sin(s2);
        const s2z = 0.6;
        const s2l = Math.hypot(s2x, s2y, s2z);
        const p2x = s2x / s2l;
        const p2y = s2y / s2l;
        const p2z = s2z / s2l;

        const speakFreq = 10.5;
        const speakPhase = t * 5.8;
        const listenGain = 0.015 + effLevel * 0.036;
        const speakGain = 0.028 + effLevel * 0.055;

        for (let i = 0; i < count; i++) {
          const o = i * 3;
          const bx = base[o];
          const by = base[o + 1];
          const bz = base[o + 2];

          let dr = 0;

          if (wIdle > 0.001) {
            const d = bx * idNx + by * idNy + bz * idNz;
            const band = Math.abs(Math.sin(d * 3.1 + t * 0.5));
            dr += wIdle * (band < 0.2 ? 0.026 : 0);
          }

          if (wListen > 0.001) {
            const n =
              Math.sin(bx * 9.5 + t * 3.2) *
              Math.cos(by * 9.5 - t * 2.6) *
              Math.sin(bz * 9.5 + t * 2.0);
            dr += wListen * n * listenGain;
          }

          if (wThink > 0.001) {
            const d = bx * thNx + by * thNy + bz * thNz - thOff;
            const ridge = Math.exp(-d * d * 30);
            const cut = d > 0 ? -Math.min(d, 0.14) * 0.25 : 0;
            dr += wThink * (ridge * 0.072 + cut);
          }

          if (wSearch > 0.001) {
            const d1 = Math.abs(bx * p1x + by * p1y + bz * p1z);
            const d2 = Math.abs(bx * p2x + by * p2y + bz * p2z);
            const d3 = Math.abs(by * 0.85 - bx * 0.52 * Math.cos(t * 0.7));
            const ridge =
              Math.exp(-(d1 - 0.52) * (d1 - 0.52) * 42) +
              Math.exp(-(d2 - 0.48) * (d2 - 0.48) * 42) +
              Math.exp(-d3 * d3 * 28) * 0.65;
            // Clean architectural plane creases with refined corner push.
            const corner = Math.min(0.11, ridge * 0.078) - 0.032;
            dr += wSearch * corner;
          }

          if (wSpeak > 0.001) {
            const polar = Math.sqrt(Math.max(0, 1 - bz * bz));
            const wave = Math.sin(polar * speakFreq - speakPhase);
            dr += wSpeak * wave * speakGain;
          }

          if (wErr > 0.001) {
            const frac = bx * 0.42 + by * 0.907;
            const shift = frac >= 0 ? 0.042 : -0.042;
            work[o] = bx * (1 + dr) + shift * wErr * 0.72;
            work[o + 1] = by * (1 + dr);
            work[o + 2] = bz * (1 + dr);
            continue;
          }

          const s = 1 + dr;
          work[o] = bx * s;
          work[o + 1] = by * s;
          work[o + 2] = bz * s;
        }
      } else if (activeForm === "drape") {
        geom = work;
        const breathe = Math.sin(t * 1.4) * 0.07;
        // At STILL_TIME.thinking (2.28), cloth pulls up snugly into a rounder dome.
        const thinkTuck = 0.5 + 0.5 * Math.sin(t * 2.0 + 0.5);
        const targetHem =
          wIdle * (0.76 + breathe) +
          wListen * (0.80 + effLevel * 0.12) +
          wThink * (0.40 + thinkTuck * 0.28) +
          wSearch * 0.80 +
          wSpeak * (0.84 + effLevel * 0.14) +
          wDone * 0.64 +
          wErr * 0.72;

        const targetWave =
          wIdle * 0.11 +
          wListen * (0.08 + effLevel * 0.08) +
          wThink * (0.05 + thinkTuck * 0.04) +
          wSearch * 0.13 +
          wSpeak * (0.16 + effLevel * 0.12) +
          wDone * 0.045 +
          wErr * 0.09;

        const targetFlare =
          wIdle * 0.04 +
          wListen * (0.07 + effLevel * 0.08) +
          wThink * -0.08 +
          wSearch * 0.06 +
          wSpeak * (0.1 + effLevel * 0.09) +
          wDone * 0.0 +
          wErr * 0.04;

        // Pronounced sideways sweep in Searching (static cos/sin offset so STILL_TIME leans clearly).
        const leanX =
          wSearch * Math.cos(t * 1.4) * 0.26 +
          wErr * 0.08;

        const domeLift =
          wThink * (0.08 - thinkTuck * 0.06) +
          wSpeak * Math.sin(t * 4.8) * 0.025 * (0.4 + effLevel * 0.6) +
          wErr * -0.04;

        const p1 = t * 1.15;
        const p2 = t * 1.9 + 0.8;
        const cP1 = Math.cos(p1);
        const sP1 = Math.sin(p1);
        const cP2 = Math.cos(p2);
        const sP2 = Math.sin(p2);
        const p3 = t * 7.2;
        const cP3 = Math.cos(p3);
        const sP3 = Math.sin(p3);
        const bumpAmp = wListen * (0.025 + effLevel * 0.068);
        const flutterAmp = wSpeak * (0.04 + effLevel * 0.075);
        const cfArr = buffers.cf;
        const sfArr = buffers.sf;
        const c3Arr = buffers.c3;
        const s3Arr = buffers.s3;
        const c5Arr = buffers.c5;
        const s5Arr = buffers.s5;

        for (let i = 0; i < count; i++) {
          const o = i * 3;
          const bx = base[o];
          const by = base[o + 1];
          const bz = base[o + 2];

          const cf = cfArr[i];
          const sf = sfArr[i];
          const c3 = c3Arr[i];
          const s3 = s3Arr[i];
          const c5 = c5Arr[i];
          const s5 = s5Arr[i];

          const f3 = s3 * cP1 + c3 * sP1;
          const f5 = s5 * cP2 - c5 * sP2;
          const fold = f5 * 0.56 + f3 * 0.44;

          if (by >= 0) {
            let rMul = 1;
            if (bumpAmp > 0.001) {
              // Attenuate near the north pole so the dome crown stays smooth and rounded.
              const bump =
                Math.sin(bx * 6.5 + t * 3.8) *
                Math.cos(bz * 6.5 - t * 3.2) *
                (1 - by * 0.55) *
                Math.min(1, by * 3);
              rMul += bump * bumpAmp;
            }
            const topLean = leanX * (1 - by) * 0.22;
            work[o] = bx * rMul + topLean;
            work[o + 1] = by * rMul + domeLift;
            work[o + 2] = bz * rMul;
          } else {
            // C0/C1-continuous drape transition across y = 0: no equator cliff or dark pinch ring.
            const drop = -by;
            const k = smoothstep(0, 0.55, drop);
            const u = drop * drop * (1.25 - 0.25 * drop); // smooth vertical hang spacing
            // The cloth hangs from the ball's widest point, so there is no waist under the dome.
            const baseR = 1 + (targetFlare * 0.6 - 0.02) * drop;
            const pleatR = 1 + fold * targetWave * k * (0.35 + drop * 0.65);
            const rr = baseR * pleatR;
            // Angular cloth flutter (continuous around the skirt, zero scatter confetti).
            const flutter =
              flutterAmp > 0.001 ? (s5 * cP3 + c5 * sP3) * flutterAmp * k : 0;

            work[o] = cf * rr + leanX * (0.22 + u * 0.78);
            const yBase = -targetHem * (drop * 0.88 + 0.12 * u);
            work[o + 1] = yBase + fold * targetWave * k * drop * 1.7 + flutter + domeLift * (1 - k * 0.5);
            work[o + 2] = sf * rr;
          }
        }
      }

      rotate(geom, rotated, yaw, pitch, roll);
      project(rotated, projected, cx, cy, baseRadius, perspective);

      // Prepare linked-list brightness buckets (zero allocations).
      bucketHead.fill(-1);

      // Precompute Moon light vectors once per frame.
      const idleAz = -0.05 + Math.sin(t * 0.55) * 0.22;
      const idleLx = Math.cos(idleAz);
      const idleLy = 0.22;
      const idleLz = Math.sin(idleAz);

      const thinkPhase = -1.6 + t * 1.6;
      const thLx = Math.sin(thinkPhase);
      const thLy = 0.16;
      const thLz = Math.cos(thinkPhase);

      const searchScan = Math.sin(t * 1.55) * 0.72;
      const listenShimmer = t * 4.5;
      const speakWaveT = t * 6.4;

      // Precompute Ripple light plane vectors once per frame.
      const rIdleA = t * 0.55;
      const rIdNx = Math.cos(rIdleA) * 0.65;
      const rIdNy = 0.55;
      const rIdNz = Math.sin(rIdleA) * 0.52;
      const rThOff = Math.sin(t * 1.5) * 0.62;
      const rSearchA = t * 1.15;
      const rS1x = Math.cos(rSearchA);
      const rS1z = Math.sin(rSearchA);
      const rS1Inv = 1 / Math.hypot(rS1x, 0.36, rS1z);
      const rS2A = -t * 0.9 + 1.1;
      const rS2x = Math.cos(rS2A) * 0.7;
      const rS2y = Math.sin(rS2A);
      const rS2Inv = 1 / Math.hypot(rS2x, rS2y, 0.6);

      // Precompute Drape wave phase for specular fold shading.
      const dC1 = Math.cos(t * 1.15);
      const dS1 = Math.sin(t * 1.15);

      for (let i = 0; i < count; i++) {
        const o = i * 3;
        const rx = rotated[o];
        const ry = rotated[o + 1];
        const rz = rotated[o + 2];

        // Cull back hemisphere cleanly for Moon so the Fibonacci lattice stays crisp.
        if (activeForm === "moon" && rz < -0.04) continue;
        // Softly cull deep rear points on Drape when they overlap heavily at small sizes.
        if (activeForm === "drape" && small && rz < -0.35) continue;

        let bright = 0;

        if (activeForm === "moon") {
          const nd = Math.max(0, rz);
          const edgeFade = smoothstep(-0.04, 0.14, rz);

          if (wIdle > 0.001) {
            const nl = rx * idleLx + ry * idleLy + rz * idleLz;
            const lit = 0.12 + 0.88 * smoothstep(-0.06, 0.24, nl);
            bright += wIdle * lit;
          }

          if (wListen > 0.001) {
            const nl = rx * 0.38 + ry * 0.25 + rz * 0.89;
            const baseLit = 0.22 + 0.78 * smoothstep(-0.25, 0.18, nl);
            const sparkle =
              0.5 + 0.5 * Math.sin(listenShimmer * (0.7 + randB[i] * 0.9) + randA[i] * TWO_PI);
            // High-contrast crisp twinkle makes Listening visibly alive even in stills.
            const twinkle = 0.32 + 0.68 * sparkle * (0.55 + effLevel * 0.45);
            const lit = Math.min(1, baseLit * twinkle + effLevel * 0.2 * sparkle);
            bright += wListen * lit;
          }

          if (wThink > 0.001) {
            const nl = rx * thLx + ry * thLy + rz * thLz;
            const lit = 0.12 + 0.88 * smoothstep(-0.08, 0.22, nl);
            bright += wThink * lit;
          }

          if (wSearch > 0.001) {
            const sd = Math.abs(ry * 0.93 + rx * 0.34 - searchScan);
            const inGap = 1 - smoothstep(0.08, 0.17, sd);
            const rim = smoothstep(0.13, 0.2, sd) * (1 - smoothstep(0.2, 0.3, sd));
            const lit = Math.min(1, 0.12 * inGap + (0.78 + nd * 0.22) * (1 - inGap) + rim * 0.28);
            bright += wSearch * lit;
          }

          if (wSpeak > 0.001) {
            const r2 = Math.sqrt(rx * rx + ry * ry);
            const wave = 0.5 + 0.5 * Math.sin(r2 * 8.6 - speakWaveT);
            const sharpWave = smoothstep(0.2, 0.85, wave);
            const pulse = 0.28 + 0.72 * sharpWave * (0.55 + effLevel * 0.45);
            bright += wSpeak * Math.min(1, pulse * (0.8 + nd * 0.2) + effLevel * 0.15);
          }

          if (wDone > 0.001) {
            bright += wDone * (0.58 + 0.42 * nd);
          }

          if (wErr > 0.001) {
            const seam = Math.abs(ry + (rx > 0 ? 0.015 : -0.015));
            const cracked = seam < 0.075 ? 0.16 : 0.76 + 0.24 * nd;
            bright += wErr * cracked;
          }

          bright *= edgeFade;
          dotRadius[i] =
            baseDotR *
            (0.68 + 0.34 * bright + 0.14 * wSpeak * effLevel) *
            (0.88 + 0.18 * nd);
        } else if (activeForm === "ripple") {
          const bx = base[o];
          const by = base[o + 1];
          const bz = base[o + 2];
          const front = smoothstep(-0.7, 0.65, rz);
          const backDim = rz < 0 ? 0.24 : 1;

          if (wIdle > 0.001) {
            const d = bx * rIdNx + by * rIdNy + bz * rIdNz;
            const s = Math.sin(d * 3.1 + t * 0.5);
            const band = smoothstep(0.55, 0.85, Math.abs(s));
            bright += wIdle * (0.14 + 0.76 * band) * backDim;
          }

          if (wListen > 0.001) {
            const n =
              Math.sin(bx * 9.5 + t * 3.2) *
              Math.cos(by * 9.5 - t * 2.6) *
              Math.sin(bz * 9.5 + t * 2.0);
            const lit = 0.18 + 0.82 * clamp01(0.42 + n * (0.72 + effLevel * 0.48));
            bright += wListen * lit * (0.36 + 0.64 * front);
          }

          if (wThink > 0.001) {
            const d = bx * 0.64 + by * 0.56 + bz * 0.526 - rThOff;
            const planeGlow = Math.exp(-d * d * 24);
            const litSide = d < -0.1 ? (randA[i] > 0.56 ? 0.92 : 0.2) : 0.11;
            bright += wThink * Math.min(1, litSide + planeGlow * 0.95) * (rz < 0 ? 0.36 : 1);
          }

          if (wSearch > 0.001) {
            const d1 = Math.abs((bx * rS1x + by * 0.36 + bz * rS1z) * rS1Inv);
            const d2 = Math.abs((bx * rS2x + by * rS2y + bz * 0.6) * rS2Inv);
            const d3 = Math.abs(by * 0.85 - bx * 0.52 * Math.cos(t * 0.7));
            const crease = Math.max(
              Math.exp(-(d1 - 0.52) * (d1 - 0.52) * 38),
              Math.exp(-(d2 - 0.48) * (d2 - 0.48) * 38),
              Math.exp(-d3 * d3 * 28),
            );
            const lit = 0.15 + crease * 0.85;
            bright += wSearch * lit * (rz < 0 ? 0.32 : 1);
          }

          if (wSpeak > 0.001) {
            const polar = Math.sqrt(Math.max(0, 1 - bz * bz));
            const ring = 0.5 + 0.5 * Math.cos(polar * 10.5 - t * 5.8);
            const sharp = smoothstep(0.28, 0.85, ring);
            const lit = 0.16 + sharp * (0.66 + 0.18 * effLevel);
            bright += wSpeak * lit * (rz < 0 ? 0.28 : 1);
          }

          if (wDone > 0.001) {
            bright += wDone * (0.48 + 0.5 * Math.max(0, rz)) * (rz < 0 ? 0.22 : 1);
          }

          if (wErr > 0.001) {
            const frac = Math.abs(bx * 0.42 + by * 0.907);
            const lit = frac < 0.08 ? 0.98 : 0.26 + 0.48 * Math.max(0, rz);
            bright += wErr * lit * (rz < 0 ? 0.3 : 1);
          }

          bright *= 0.62 + 0.38 * front;
          dotRadius[i] = baseDotR * (0.64 + 0.4 * bright) * (0.86 + 0.18 * front);
        } else {
          // Drape shading: crisp dome top, silk-like lit crests on pleats, readable scalloped hem.
          const by = base[o + 1];
          const s3 = buffers.s3[i];
          const c3 = buffers.c3[i];
          const foldShade = 0.5 + 0.5 * (s3 * dC1 + c3 * dS1);

          const front = smoothstep(-0.65, 0.55, rz);
          const domeLight = smoothstep(-0.55, 0.88, by * 0.58 + rz * 0.52);
          // Keep lower hem dots clearly readable instead of fading into mist.
          const hemFade = by < -0.68 ? smoothstep(-1.02, -0.68, by) * 0.42 + 0.58 : 1;

          const baseDrape = (0.42 + 0.54 * domeLight) * (0.6 + 0.4 * foldShade) * hemFade;
          const sparkle =
            wListen > 0.001
              ? (0.5 + 0.5 * Math.sin(listenShimmer + randA[i] * TWO_PI)) * (0.45 + effLevel * 0.55)
              : 0;
          const flutterBoost =
            wSpeak > 0.001 && by < 0.05
              ? (0.5 + 0.5 * Math.sin(t * 7.5 + s3 * 3)) * (0.35 + effLevel * 0.65) * 0.36
              : 0;
          const doneSmooth = wDone * (0.54 + 0.42 * domeLight) * hemFade;
          const errSlump = wErr * (0.5 + 0.22 * smoothstep(-0.6, 0.1, by) + 0.24 * Math.max(0, rz));

          bright =
            (1 - wDone - wErr) * (baseDrape + wListen * (0.26 * sparkle - 0.14) + flutterBoost) +
            doneSmooth +
            errSlump;
          bright *= rz < -0.05 ? 0.28 + 0.3 * front : 0.68 + 0.32 * front;
          dotRadius[i] = baseDotR * (0.65 + 0.38 * bright) * (0.86 + 0.16 * front);
        }

        // Map brightness cleanly into 8 discrete alpha buckets.
        const clampedB = bright < 0 ? 0 : bright > 1 ? 1 : bright;
        let bucket = (clampedB * (BUCKETS - 0.001)) | 0;
        if (bucket >= BUCKETS) bucket = BUCKETS - 1;
        // Ensure active state keeps dim dots faintly visible instead of vanishing completely.
        if (activeState !== "done" && bucket < 0) bucket = 0;

        bucketNext[i] = bucketHead[bucket];
        bucketHead[bucket] = i;
      }

      // Render into 2D canvas with 8 batched square fill calls (crisp stipples, well under 2 ms).
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssSize, cssSize);

      const alphas = isDarkInk ? BUCKET_ALPHA_LIGHT : BUCKET_ALPHA_DARK;
      ctx.fillStyle = getMixFill(errorMix);

      for (let b = 0; b < BUCKETS; b++) {
        let idx = bucketHead[b];
        if (idx === -1) continue;
        ctx.globalAlpha = alphas[b];
        ctx.beginPath();
        while (idx !== -1) {
          const po = idx * 3;
          const px = projected[po];
          const py = projected[po + 1];
          const r = dotRadius[idx];
          ctx.rect(px - r, py - r, r * 2, r * 2);
          idx = bucketNext[idx];
        }
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    const stepSprings = (dt: number): boolean => {
      let moving = false;
      const steps = Math.max(1, Math.ceil(dt / SUB_DT));
      const h = dt / steps;

      for (let s = 0; s < steps; s++) {
        for (let i = 0; i < SPRING_COUNT; i++) {
          const k = i === 7 ? ERROR_STIFFNESS : WEIGHT_STIFFNESS;
          const d = i === 7 ? ERROR_DAMPING : WEIGHT_DAMPING;
          const diff = target[i] - cur[i];
          const acc = k * diff - d * vel[i];
          vel[i] += acc * h;
          cur[i] += vel[i] * h;
        }
      }

      // Normalize state weights so blending stays smooth even under rapid state flipping.
      let wSum = 0;
      for (let i = 0; i < 7; i++) {
        if (cur[i] < 0) cur[i] = 0;
        wSum += cur[i];
      }
      if (wSum > 1e-4) {
        const inv = 1 / wSum;
        for (let i = 0; i < 7; i++) cur[i] *= inv;
      }

      for (let i = 0; i < SPRING_COUNT; i++) {
        if (Math.abs(target[i] - cur[i]) > 0.001 || Math.abs(vel[i]) > 0.001) {
          moving = true;
        } else {
          cur[i] = target[i];
          vel[i] = 0;
        }
      }

      if (cur[7] < 0) cur[7] = 0;
      else if (cur[7] > 1) cur[7] = 1;

      if (shakeActive) {
        shakeTime += dt;
        if (shakeTime >= SHAKE_DURATION) {
          shakeActive = false;
          shakeTime = 0;
        } else {
          moving = true;
        }
      }

      return moving;
    };

    const shouldRun = (springsMoving: boolean): boolean => {
      if (reduced || !visible || liveRef.current.paused || document.visibilityState !== "visible") {
        return false;
      }
      return !isResting(liveRef.current.state) || springsMoving || shakeActive;
    };

    const stopLoop = () => {
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      lastNow = 0;
    };

    const tick = (now: number) => {
      raf = 0;
      if (reduced || !visible || liveRef.current.paused || document.visibilityState !== "visible") {
        lastNow = 0;
        return;
      }

      const dt = lastNow ? Math.min(0.05, (now - lastNow) / 1000) : 0;
      lastNow = now;

      const springsMoving = stepSprings(dt);
      const resting = isResting(liveRef.current.state);

      if (!resting || springsMoving) {
        elapsed += dt;
      }

      // Smooth audio level only when active; never wake resting states.
      const targetLevel = resting ? 0 : liveRef.current.level;
      const lerpAlpha = 1 - Math.exp(-dt * 14);
      smoothLevel += (targetLevel - smoothLevel) * lerpAlpha;

      draw(elapsed);

      if (shouldRun(springsMoving)) {
        raf = requestAnimationFrame(tick);
      } else {
        lastNow = 0;
      }
    };

    const wake = () => {
      if (reduced) {
        snapSprings(cur, vel, target);
        shakeActive = false;
        elapsed = STILL_TIME[liveRef.current.state];
        draw(elapsed);
        return;
      }
      if (!raf && shouldRun(true)) {
        lastNow = 0;
        raf = requestAnimationFrame(tick);
      }
    };

    controllerRef.current = {
      onStateChange: (next) => {
        const wasError = target[7] > 0.5;
        setTargets(target, next);
        if (!reduced && liveRef.current.paused) {
          // Nothing animates while paused, so show the new state's settled pose right away.
          stopLoop();
          snapSprings(cur, vel, target);
          shakeActive = false;
          draw(elapsed);
          return;
        }
        if (reduced) {
          stopLoop();
          snapSprings(cur, vel, target);
          shakeActive = false;
          elapsed = STILL_TIME[next];
          draw(elapsed);
          el.animate?.([{ opacity: 0.35 }, { opacity: 1 }], {
            duration: 220,
            easing: "ease-out",
          });
          return;
        }
        if (next === "error" && !wasError) {
          shakeTime = 0;
          shakeActive = true;
        } else if (next !== "error") {
          shakeActive = false;
        }
        wake();
      },
      onPauseChange: (isPaused) => {
        if (isPaused) stopLoop();
        else wake();
      },
      onVisualChange: () => {
        resize();
        resolveColors();
        draw(elapsed);
      },
      onSeedChange: (nextSeed) => {
        buffers = createBuffers(buffers.count, nextSeed);
        draw(elapsed);
      },
    };

    resolveColors(true);
    resize();
    if (reduced) {
      elapsed = STILL_TIME[liveRef.current.state];
    }
    draw(elapsed);

    // Start loop only if starting in an active (non-resting) state and not paused/reduced.
    if (!reduced && !isResting(liveRef.current.state) && !liveRef.current.paused) {
      wake();
    }

    const resizeObserver = new ResizeObserver(() => {
      resize();
      draw(elapsed);
    });
    resizeObserver.observe(el);

    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) {
        if (!isResting(liveRef.current.state) || shakeActive) wake();
        else {
          let moving = false;
          for (let i = 0; i < SPRING_COUNT; i++) {
            if (Math.abs(target[i] - cur[i]) > 0.001 || Math.abs(vel[i]) > 0.001) {
              moving = true;
              break;
            }
          }
          if (moving) wake();
        }
      } else {
        stopLoop();
      }
    });
    intersection.observe(el);

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        let moving = false;
        for (let i = 0; i < SPRING_COUNT; i++) {
          if (Math.abs(target[i] - cur[i]) > 0.001 || Math.abs(vel[i]) > 0.001) {
            moving = true;
            break;
          }
        }
        if (!isResting(liveRef.current.state) || moving || shakeActive) wake();
      } else {
        stopLoop();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    const onReduceChange = (e: MediaQueryListEvent) => {
      reduced = e.matches;
      if (reduced) {
        stopLoop();
        snapSprings(cur, vel, target);
        shakeActive = false;
        elapsed = STILL_TIME[liveRef.current.state];
        draw(elapsed);
      } else {
        wake();
      }
    };
    reduceQuery.addEventListener("change", onReduceChange);

    // Re-resolve theme CSS variables and redraw immediately even while the loop is asleep.
    // Watch both root/body (via observeTheme) and any ancestor container for island data-theme switches.
    const onThemeChange = () => {
      resolveColors(true);
      draw(elapsed);
    };
    const unobserveTheme = observeTheme(onThemeChange);
    const ancestorObserver = new MutationObserver(onThemeChange);
    let ancestor: HTMLElement | null = el.parentElement;
    while (ancestor && ancestor !== document.body && ancestor !== document.documentElement) {
      ancestorObserver.observe(ancestor, { attributes: true, attributeFilter: ["class", "data-theme"] });
      ancestor = ancestor.parentElement;
    }

    return () => {
      stopLoop();
      controllerRef.current = null;
      resizeObserver.disconnect();
      intersection.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      reduceQuery.removeEventListener("change", onReduceChange);
      unobserveTheme();
      ancestorObserver.disconnect();
    };
  }, []);

  const isError = state === "error";

  return (
    <div
      className={cn(
        "inline-flex max-w-full shrink-0 flex-col items-center gap-3",
        className,
      )}
      style={{ ...style, width: clampedSize }}
      {...props}
    >
      <div className="relative aspect-square w-full">
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="block size-full"
        />
      </div>

      {/* Single polite live region announces state changes once without duplicating animating nodes. */}
      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {stateLabel}
      </span>

      {showLabel ? (
        <div
          aria-hidden="true"
          className="relative flex h-6 min-w-24 items-center justify-center overflow-hidden"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={stateLabel}
              initial={
                reduceMotion
                  ? { opacity: 0 }
                  : { opacity: 0, filter: "blur(4px)", y: 3 }
              }
              animate={
                reduceMotion
                  ? { opacity: 1 }
                  : { opacity: 1, filter: "blur(0px)", y: 0 }
              }
              exit={
                reduceMotion
                  ? { opacity: 0 }
                  : { opacity: 0, filter: "blur(4px)", y: -3 }
              }
              transition={{ duration: duration.quick, ease: ease.out }}
              className={cn(
                "text-sm font-medium tracking-tight whitespace-nowrap transition-colors",
                isError ? "text-destructive-text" : "text-foreground",
              )}
            >
              {stateLabel}
            </motion.span>
          </AnimatePresence>
        </div>
      ) : null}
    </div>
  );
}
