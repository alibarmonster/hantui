"use client";

import {
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { CornerDownRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { observeTheme } from "@/lib/color";
import { fibonacciSphere } from "@/lib/dot-sphere";
import { createRandom, hashSeed } from "@/lib/random";
import {
  usePointsCanvas,
  type PointsAttribute,
  type PointsFrameContext,
  type PointsUniformValue,
} from "@/lib/webgl/use-points-canvas";
import { HalftoneBloom } from "@/components/ui/halftone-bloom/halftone-bloom";

/** Card composition variant: halftone bloom field or particle sphere lens. */
export type ParticleLensVariant = "field" | "lens";

/** Particle ink palette and plate finish. `"auto"` cycles between plum, indigo and blue every 2.6 s. */
export type ParticleLensTone = "plum" | "indigo" | "blue" | "auto";

/** Fixed non-auto ink tone key. */
type FixedTone = Exclude<ParticleLensTone, "auto">;

/** Semantic role controlling each monospace log line's color (all clear 4.5:1 in light and dark). */
export type ParticleLensLogRole = "info" | "step" | "ok" | "link";

/** Single monospace entry rendered inside the card's status log. */
export interface ParticleLensLogEntry {
  /** Text content of the log line. */
  text: string;
  /** Semantic role determining the line color. @default "info" */
  role?: ParticleLensLogRole;
}

/** Optional footer action shown at the bottom of the card's log panel. */
export interface ParticleLensAction {
  /** Visible action label preceded by a subtle corner arrow. */
  label: string;
  /** Destination URL; when set, renders an anchor link instead of a button. */
  href?: string;
  /** Click callback invoked when the action is activated. */
  onClick?: () => void;
}

/** Props for `ParticleLensCard`. */
export interface ParticleLensCardProps
  extends Omit<ComponentProps<"article">, "title" | "children"> {
  /** Layout variant: `"field"` pairs a top halftone bloom with copy and log; `"lens"` centers a 3D particle sphere plate. @default "lens" */
  variant?: ParticleLensVariant;
  /** Card header title shown on the left side of the top title bar. Defaults to `"Memory lens"` (`lens`) or `"Route planner"` (`field`). */
  title?: ReactNode;
  /** Compact monospace badge shown on the right side of the title bar. Pass an empty string to hide it. */
  tag?: string;
  /** Primary editorial statement below the header (`lens`) or below the halftone field (`field`). */
  statement?: ReactNode;
  /** Optional supporting copy below the statement. */
  description?: ReactNode;
  /** Monospace log lines that type in sequentially and hold. Defaults to sample entries so `<ParticleLensCard />` looks complete with no props. */
  log?: readonly ParticleLensLogEntry[];
  /** Particle ink tone and plate finish (`"auto"` cycles plum, indigo and blue with a 200 ms crossfade). @default "auto" */
  tone?: ParticleLensTone;
  /** Normalized activity level from `0` to `1` controlling particle thread speed and rearrangement energy. @default 0.55 */
  level?: number;
  /** Optional interactive link or button rendered below the log lines. */
  action?: ParticleLensAction;
  /** Deterministic seed controlling particle distribution, fold phases and tone cycle timing. @default 258 */
  seed?: number;
  /** Pause particle animation, halftone drift and log typing on their current state. @default false */
  paused?: boolean;
  /** Enable polite screen-reader announcements (`aria-live="polite"`) on the log list. Off by default. @default false */
  live?: boolean;
}

/* ----------------------------------------------------------------------------------- constants */

const DESKTOP_POINTS = 20000;
const LOW_POWER_POINTS = 8000;
const FALLBACK_POINTS = 4000;
const STATIC_TIME = 1.6;
const AUTO_SWITCH_SECONDS = 2.6;
const CROSSFADE_SECONDS = 0.2;
const TWO_PI = Math.PI * 2;

const AUTO_TONE_SEQUENCE: readonly FixedTone[] = [
  "plum",
  "plum",
  "blue",
  "plum",
  "indigo",
  "blue",
];

type RgbTuple = readonly [number, number, number];

interface TonePalette {
  plate: RgbTuple;
  sparse: RgbTuple;
  core: RgbTuple;
  grain: number;
}

const LIGHT_PALETTES: Record<FixedTone, TonePalette> = {
  plum: {
    plate: [0.953, 0.949, 0.957],
    sparse: [0.44, 0.32, 0.48],
    core: [0.14, 0.06, 0.17],
    grain: 1.0,
  },
  indigo: {
    plate: [0.961, 0.961, 0.978],
    sparse: [0.37, 0.39, 0.72],
    core: [0.12, 0.14, 0.48],
    grain: 1.12,
  },
  blue: {
    plate: [1.0, 1.0, 1.0],
    sparse: [0.34, 0.52, 1.0],
    core: [0.1, 0.27, 0.92],
    grain: 1.46,
  },
};

const DARK_PALETTES: Record<FixedTone, TonePalette> = {
  plum: {
    plate: [0.098, 0.086, 0.106],
    sparse: [0.58, 0.44, 0.66],
    core: [0.95, 0.86, 0.98],
    grain: 1.0,
  },
  indigo: {
    plate: [0.082, 0.086, 0.129],
    sparse: [0.48, 0.53, 0.88],
    core: [0.84, 0.87, 1.0],
    grain: 1.12,
  },
  blue: {
    plate: [0.067, 0.094, 0.161],
    sparse: [0.32, 0.53, 1.0],
    core: [0.78, 0.88, 1.0],
    grain: 1.46,
  },
};

const FIELD_TONE_INK_LIGHT: Record<FixedTone, string> = {
  plum: "#633e6e",
  indigo: "#3c46a8",
  blue: "#355ae0",
};

const FIELD_TONE_INK_DARK: Record<FixedTone, string> = {
  plum: "#c496d6",
  indigo: "#8c98fa",
  blue: "#76a2ff",
};

/**
 * Validated WCAG 2.1 AA contrast ratios (>= 6.1:1) on `--surface` in both light (#f5f5f4) and
 * dark (#1e1b18) themes.
 */
const LOG_ROLE_CLASS: Record<ParticleLensLogRole, string> = {
  info: "text-[#44403c] dark:text-[#d6d3d1]",
  step: "text-[#9f1239] dark:text-[#fda4af]",
  ok: "text-[#15673a] dark:text-[#6ee7b7]",
  link: "text-[#2a44b8] dark:text-[#93b4ff]",
};

const DEFAULT_LENS_LOG: readonly ParticleLensLogEntry[] = [
  { text: "Pathway trace initialized.", role: "ok" },
  {
    text: "Folding context across 12 active nodes. Resolving candidate branches with steady rhythm.",
    role: "info",
  },
];

const DEFAULT_FIELD_LOG: readonly ParticleLensLogEntry[] = [
  { text: "{ Opening local worker queue… }", role: "step" },
  { text: "{ Balancing branch depth for 14 ms target. }", role: "info" },
  { text: "{ Context checkpoints aligned. }", role: "ok" },
  { text: "{ Run transcript ready for export. }", role: "link" },
];

/* ---------------------------------------------------------------------------- GLSL point pass */

const VERTEX_SHADER = /* glsl */ `#version 300 es
precision highp float;

in vec3 a_base;
in vec4 a_rand;

uniform float u_time;
uniform vec2 u_resolution;
uniform float u_dpr;
uniform vec2 u_pointer;
uniform float u_pointerActive;
uniform float u_pointCount;
uniform float u_flow;
uniform float u_seedPhase;
uniform float u_grainScale;
uniform vec3 u_sparseInk;
uniform vec3 u_coreInk;

out vec3 v_color;
out float v_alpha;

float noise3(vec3 p) {
  float a = sin(p.x * 1.7 + p.y * 2.3 + p.z * 1.3) * cos(p.y * 1.9 - p.z * 2.1 + p.x * 0.8);
  float b = sin(p.x * 3.3 - p.y * 2.7 + p.z * 3.1 + 1.4) * cos(p.z * 2.9 + p.x * 2.4 - p.y * 1.5);
  float c = sin(p.x * 6.1 + p.y * 5.3 - p.z * 4.7 + 2.7) * 0.35;
  return a * 0.52 + b * 0.32 + c * 0.16;
}

vec3 curlWarp(vec3 p, float t) {
  float nx = noise3(vec3(p.x * 1.45 + t * 0.32, p.y * 1.45 - t * 0.24, p.z * 1.45 + 1.7));
  float ny = noise3(vec3(p.x * 1.45 - 2.3, p.y * 1.45 + t * 0.28, p.z * 1.45 - t * 0.22 + 3.1));
  float nz = noise3(vec3(p.x * 1.45 + 4.1, p.y * 1.45 - 1.8, p.z * 1.45 + t * 0.25));
  return vec3(nx, ny, nz);
}

void main() {
  float r0 = a_rand.x;
  float r1 = a_rand.y;
  float r2 = a_rand.z;
  float r3 = a_rand.w;

  float t = u_time + u_seedPhase;
  float ts = u_flow + u_seedPhase;

  float yaw = sin(t * 0.19) * 0.24 + t * 0.07;
  float pitch = sin(t * 0.15 + 0.9) * 0.12;
  float roll = -0.15 + cos(t * 0.13) * 0.08;

  float eyeX = 0.04 + 0.035 * sin(ts * 0.41);
  float eyeY = -0.02 + 0.025 * cos(ts * 0.37);

  vec3 pos = vec3(0.0);
  float sizeM = 1.0;
  float alphaM = 0.25;
  float coreW = 0.5;

  if (r0 < 0.48) {
    // Layer 1: Dense velvety double-cone polar silk funnels with caustic radial pleats.
    float sy = a_base.y >= 0.0 ? 1.0 : -1.0;
    float u = pow(max(r1, 0.0001), 0.82);
    float h = 0.085 + 0.91 * u;

    float coneCx = (sy > 0.0 ? -0.09 : 0.07) * (0.3 + 0.7 * u) + 0.055 * sin(h * 3.4 + ts * 0.52);
    float maxHalfW = sqrt(max(0.01, 1.0 - h * h));
    float coneHalfW = min(maxHalfW * 0.985, 0.11 + 0.56 * pow(max(u, 0.0001), 0.84));

    float rawS = r2 * 2.0 - 1.0;
    float absRawS = abs(rawS);
    float pleatArg = rawS * 9.424778 + h * 2.2 + ts * 0.58 * sy;
    float sFold = rawS - 0.34 * sin(pleatArg) / 3.0;
    float edgeFlare = 1.0 + 0.42 * pow(max(absRawS, 0.0001), 2.6);
    float sPinched = sFold * (0.68 + 0.32 * abs(sFold)) * edgeFlare;

    float zRaw = r3 * 2.0 - 1.0;
    float zMax = sqrt(max(0.01, 1.0 - min(0.985, h * h + (sPinched * coneHalfW) * (sPinched * coneHalfW))));

    pos.x = eyeX * (1.0 - u) + coneCx + sPinched * coneHalfW;
    pos.y = eyeY * (1.0 - u) + sy * h;
    pos.z = zRaw * zMax * 0.74;

    vec3 w = curlWarp(pos * 1.35, ts * 0.8);
    float breakup = 0.06 + 0.13 * smoothstep(-0.05, 0.65, pos.x * sy);
    pos.x += w.x * breakup;
    pos.y += w.y * 0.055 * (0.35 + 0.65 * u);
    pos.z += w.z * 0.075;

    float r3d = length(pos);
    if (r3d > 0.992) pos *= 0.992 / r3d;

    float pleatDensity = 0.5 + 0.5 * cos(pleatArg);
    float skirtFade = smoothstep(1.0, 0.58, absRawS);
    float spine = clamp(1.0 - absRawS, 0.0, 1.0);
    coreW = clamp(0.45 + 0.40 * spine + 0.18 * pleatDensity, 0.0, 1.0);
    sizeM = 0.98 + 0.40 * r3;
    alphaM = (0.12 + 0.42 * skirtFade * (0.65 + 0.35 * spine) + 0.10 * pleatDensity * skirtFade)
      * (0.76 + 0.24 * smoothstep(-0.75, 0.6, pos.z));
  } else if (r0 < 0.76) {
    // Layer 2: Spherical silk shell, pale equatorial flanks, crisp lens rim & stray powder dust.
    pos = a_base;
    float dxE = pos.x - eyeX;
    float dyE = pos.y - eyeY;
    float eyeR = sqrt((dxE * 0.82) * (dxE * 0.82) + (dyE * 1.75) * (dyE * 1.75));
    if (eyeR < 0.48) {
      float push = smoothstep(0.48, 0.0, eyeR);
      pos.y += (dyE >= 0.0 ? 0.28 : -0.28) * push * (0.75 + 0.25 * abs(dxE));
      pos.x += (dxE >= 0.0 ? 0.10 : -0.10) * push * 0.4;
    }

    vec3 w = curlWarp(pos * 1.2, ts * 0.72);
    float foldPhase = pos.y * 7.2 + w.x * 2.2 + sin(pos.x * 2.5 + ts * 0.5) * 1.3 + ts * 0.42;
    pos.y -= 0.095 * sin(foldPhase);
    pos.x += w.y * 0.085 + 0.035 * cos(pos.y * 5.0 - ts * 0.45);
    pos.z += w.z * 0.08;

    float r3d = length(pos);
    bool isDust = r1 > 0.87;
    float shellR = isDust
      ? (1.0 + pow(max(r2, 0.0001), 2.6) * 0.085)
      : (0.955 + 0.045 * pow(max(r2, 0.0001), 0.35));
    if (r3d > 0.0001) pos *= shellR / r3d;

    float limb = clamp(1.0 - abs(pos.z), 0.0, 1.0);
    float inEquator = 1.0 - smoothstep(0.07, 0.44, abs(pos.y - eyeY));
    sizeM = isDust ? (0.72 + 0.32 * r3) : (0.86 + 0.42 * r3);
    float baseA = isDust
      ? (0.14 + 0.15 * (1.0 - r2))
      : (0.14 + 0.34 * pow(max(limb, 0.0001), 1.3));
    alphaM = baseA * (1.0 - 0.56 * inEquator * (1.0 - limb));
    coreW = clamp(0.24 + 0.62 * pow(max(limb, 0.0001), 1.15), 0.0, 1.0);
  } else {
    // Layer 3: Taut caustic silk threads crossing the pale equatorial band & curving cavity folds.
    float idxF = floor(r1 * 12.0);
    int idx = int(idxF);
    float s = r2 * 2.0 - 1.0;
    float u = sin(s * 1.55823);
    float spread = (r3 - 0.5) * 2.0;
    float ribbonOff = (spread * spread * spread) * 0.038 + spread * 0.007;

    float ph = idxF * 1.43 + ts * (0.58 + 0.08 * mod(idxF, 5.0));

    if (idx < 7) {
      pos.x = u * 0.97;
      float y0 = (idxF - 3.0) * 0.068 + eyeY;
      float side = idx >= 3 ? 1.0 : -1.0;
      float du = (u - eyeX) * 2.15;
      float eyeArch = side * (0.105 + 0.035 * sin(ph)) * exp(-du * du);
      float curve = 0.08 * sin(u * 2.3 + ph * 0.72)
        + 0.038 * cos(u * 4.4 - ph * 1.05)
        + 0.016 * sin(u * 7.0 + ts * 0.85 + idxF);
      pos.y = y0 + eyeArch + curve + ribbonOff;
      pos.x += 0.022 * sin(u * 3.0 - ph);

      float r2d = dot(pos.xy, pos.xy);
      if (r2d > 0.95) pos.xy *= sqrt(0.95 / r2d);
      float zMag = sqrt(max(0.01, 0.97 - dot(pos.xy, pos.xy)));
      float zSign = mod(idxF, 2.0) < 0.5 ? 0.85 : -0.45;
      pos.z = zMag * zSign * (0.72 + 0.28 * cos(u * 1.8 + ph * 0.4));
    } else {
      float k = idxF - 7.0;
      float sy = mod(k, 2.0) < 0.5 ? 1.0 : -1.0;
      float tp = (s + 1.0) * 0.5;
      float baseAng = (0.32 + k * 0.54) * sy + 0.26 * sin(ph * 0.58);
      float swirlDir = k < 3.0 ? 1.32 : -1.22;
      float swirl = baseAng + tp * swirlDir + 0.34 * sin(tp * 4.1 + ph);
      float rad = 0.14 + 0.82 * pow(max(tp, 0.0001), 0.82);
      pos.x = eyeX + cos(swirl) * rad + ribbonOff * 0.85;
      pos.y = eyeY + sin(swirl) * rad * 0.95 + ribbonOff * 1.05;

      float r2d = dot(pos.xy, pos.xy);
      if (r2d > 0.96) pos.xy *= sqrt(0.96 / r2d);
      pos.z = sqrt(max(0.01, 0.97 - dot(pos.xy, pos.xy))) * (k < 3.0 ? 0.75 : -0.5);
    }

    float coreTight = clamp(1.0 - abs(spread), 0.0, 1.0);
    sizeM = 0.82 + 0.36 * (1.0 - coreTight * 0.35);
    alphaM = (0.28 + 0.30 * pow(max(coreTight, 0.0001), 1.35)) * (1.0 - 0.22 * u * u);
    coreW = 0.62 + 0.38 * coreTight;
  }

  // Slow 3D specimen drift: Ry(yaw) -> Rx(pitch) -> Rz(roll).
  float cy = cos(yaw);
  float syR = sin(yaw);
  vec3 p1 = vec3(cy * pos.x + syR * pos.z, pos.y, -syR * pos.x + cy * pos.z);

  float cp = cos(pitch);
  float sp = sin(pitch);
  vec3 p2 = vec3(p1.x, cp * p1.y - sp * p1.z, sp * p1.y + cp * p1.z);

  float cr = cos(roll);
  float sr = sin(roll);
  vec3 pf = vec3(cr * p2.x - sr * p2.y, sr * p2.x + cr * p2.y, p2.z);

  // Silk: gather the points into streaks that run out from the eye, darkest toward the two poles.
  vec2 fromEye = pf.xy - vec2(eyeX, eyeY);
  float eyeDist = length(fromEye);
  float fold = atan(fromEye.y, fromEye.x)
    + 0.144 * smoothstep(0.0, 1.0, eyeDist) * noise3(vec3(eyeDist * 2.2 + u_seedPhase, eyeDist * 1.3 - ts * 0.12, 1.7));
  bool isThread = r0 >= 0.76;
  float gather = smoothstep(0.12, 0.5, eyeDist) * (isThread ? 0.25 : 1.0);
  fold -= gather * (
    0.105 * sin(fold * 8.0 + ts * 0.21 + eyeDist * 2.4)
    + 0.046 * sin(fold * 19.0 - ts * 0.17 - eyeDist * 3.1)
    + 0.02 * sin(fold * 43.0 + ts * 0.13 + eyeDist * 4.0)
  );
  pf.xy = vec2(eyeX, eyeY) + vec2(cos(fold), sin(fold)) * eyeDist;
  float cone = pow(abs(sin(fold + 0.12)), 7.0) * smoothstep(0.06, 0.3, eyeDist);
  float discR = length(pf.xy);
  float rim = discR < 1.0 ? smoothstep(0.82, 0.985, discR) : 0.0;
  alphaM *= isThread ? 1.05 : 0.62 + 1.5 * cone + 0.75 * rim;
  coreW = clamp(coreW + 0.35 * cone, 0.0, 1.0);
  sizeM *= 1.0 + 0.22 * cone;

  float persp = 1.0 / (1.0 - pf.z * 0.14);
  vec2 screenP = pf.xy * persp;

  float minDim = max(min(u_resolution.x, u_resolution.y), 1.0);
  vec2 radiusNdc = vec2(
    (0.79 * minDim) / max(u_resolution.x, 1.0),
    (0.79 * minDim) / max(u_resolution.y, 1.0)
  );

  // Soft hover magnifying lens: spreads points smoothly outward and enlarges individual grains.
  float lensBoost = 1.0;
  if (u_pointerActive > 0.001) {
    vec2 mNdc = u_pointer * 2.0 - 1.0;
    vec2 mPos = mNdc / max(radiusNdc, vec2(0.001));
    vec2 delta = screenP - mPos;
    float dist = length(delta);
    float lensR = 0.52;
    if (dist < lensR) {
      float w = smoothstep(lensR, 0.0, dist) * u_pointerActive;
      float w2 = w * w;
      screenP += delta * (0.42 * w2);
      lensBoost = mix(1.0, 1.85, w2);
      alphaM = min(0.92, alphaM * mix(1.0, 1.22, w));
    }
  }

  // Compensate grain size and opacity smoothly across 20k (desktop) and 8k (phone/software).
  float densityComp = sqrt(20000.0 / max(1000.0, u_pointCount));
  float sizeComp = 1.0 + (densityComp - 1.0) * 0.36;
  float alphaComp = 1.0 + (densityComp - 1.0) * 0.34;

  gl_Position = vec4(screenP * radiusNdc, 0.0, 1.0);
  gl_PointSize = clamp(
    2.0 * 0.96 * u_grainScale * sizeComp * sizeM * lensBoost * (minDim / 360.0),
    1.35 * u_dpr,
    24.0 * u_dpr
  );

  v_color = mix(u_sparseInk, u_coreInk, coreW);
  v_alpha = clamp(alphaM * alphaComp, 0.0, 0.95);
}
`;

const FRAGMENT_SHADER = /* glsl */ `#version 300 es
precision highp float;

in vec3 v_color;
in float v_alpha;
out vec4 fragColor;

void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d) * 2.0;
  if (r > 1.0) discard;
  float cov = 1.0 - smoothstep(0.42, 1.0, r);
  float a = clamp(v_alpha * cov, 0.0, 1.0);
  fragColor = vec4(v_color * a, a);
}
`;

/* ---------------------------------------------------------- TypeScript twin for 2D fallback */

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function mixNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function seedToPhase(seed: number): number {
  return (hashSeed(seed) % 10000) / 100;
}

function resolveInitialTone(tone: ParticleLensTone, seed: number): FixedTone {
  if (tone !== "auto") return tone;
  return AUTO_TONE_SEQUENCE[hashSeed(seed) % AUTO_TONE_SEQUENCE.length];
}

function isDarkContext(element: Element | null): boolean {
  if (typeof document === "undefined") return false;
  const themedAncestor = element?.closest("[data-theme]");
  if (themedAncestor) return themedAncestor.getAttribute("data-theme") === "dark";
  const rootTheme = document.documentElement.getAttribute("data-theme");
  if (rootTheme) return rootTheme === "dark";
  return document.documentElement.classList.contains("dark");
}

function getPalette(tone: FixedTone, dark: boolean): TonePalette {
  return dark ? DARK_PALETTES[tone] : LIGHT_PALETTES[tone];
}

function noise3Ts(x: number, y: number, z: number): number {
  const a = Math.sin(x * 1.7 + y * 2.3 + z * 1.3) * Math.cos(y * 1.9 - z * 2.1 + x * 0.8);
  const b = Math.sin(x * 3.3 - y * 2.7 + z * 3.1 + 1.4) * Math.cos(z * 2.9 + x * 2.4 - y * 1.5);
  const c = Math.sin(x * 6.1 + y * 5.3 - z * 4.7 + 2.7) * 0.35;
  return a * 0.52 + b * 0.32 + c * 0.16;
}

function buildPointAttributes(count: number, seed: number): readonly PointsAttribute[] {
  const base = fibonacciSphere(count);
  const rng = createRandom(seed);
  const rand = new Float32Array(count * 4);
  for (let i = 0; i < count * 4; i++) {
    rand[i] = rng.next();
  }
  return [
    { name: "a_base", size: 3, data: base },
    { name: "a_rand", size: 4, data: rand },
  ];
}

const FALLBACK_BUCKETS = 8;

function drawLensFallback(
  canvas: HTMLCanvasElement,
  cssWidth: number,
  cssHeight: number,
  seed: number,
  palette: TonePalette,
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx || cssWidth <= 0 || cssHeight <= 0) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.round(cssWidth * dpr));
  const h = Math.max(1, Math.round(cssHeight * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const [pr, pg, pb] = palette.plate;
  ctx.fillStyle = `rgb(${Math.round(pr * 255)},${Math.round(pg * 255)},${Math.round(pb * 255)})`;
  ctx.fillRect(0, 0, cssWidth, cssHeight);

  const count = FALLBACK_POINTS;
  const base = fibonacciSphere(count);
  const rng = createRandom(seed);
  const seedPhase = seedToPhase(seed);
  const t = STATIC_TIME + seedPhase;
  const ts = t;

  const yaw = Math.sin(t * 0.19) * 0.24 + t * 0.07;
  const pitch = Math.sin(t * 0.15 + 0.9) * 0.12;
  const roll = -0.15 + Math.cos(t * 0.13) * 0.08;
  const cy = Math.cos(yaw);
  const syR = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);

  const eyeX = 0.04 + 0.035 * Math.sin(ts * 0.41);
  const eyeY = -0.02 + 0.025 * Math.cos(ts * 0.37);

  const minDim = Math.min(cssWidth, cssHeight);
  const centerX = cssWidth * 0.5;
  const centerY = cssHeight * 0.5;
  const sphereRadius = minDim * 0.395;
  const densityComp = Math.sqrt(DESKTOP_POINTS / count);
  const sizeComp = 1 + (densityComp - 1) * 0.36;
  const alphaComp = 1 + (densityComp - 1) * 0.34;
  const scaleFactor = minDim / 360;

  const sxArr = new Float32Array(count);
  const syArr = new Float32Array(count);
  const radArr = new Float32Array(count);
  const bucketHead = new Int32Array(FALLBACK_BUCKETS).fill(-1);
  const bucketNext = new Int32Array(count);

  for (let i = 0; i < count; i++) {
    const o = i * 3;
    const bx = base[o];
    const by = base[o + 1];
    const bz = base[o + 2];
    const r0 = rng.next();
    const r1 = rng.next();
    const r2 = rng.next();
    const r3 = rng.next();

    let px = 0;
    let py = 0;
    let pz = 0;
    let sizeM = 1;
    let alphaM = 0.25;
    let coreW = 0.5;

    if (r0 < 0.48) {
      const sy = by >= 0 ? 1 : -1;
      const u = Math.pow(Math.max(r1, 0.0001), 0.82);
      const hPos = 0.085 + 0.91 * u;
      const coneCx = (sy > 0 ? -0.09 : 0.07) * (0.3 + 0.7 * u) + 0.055 * Math.sin(hPos * 3.4 + ts * 0.52);
      const maxHalfW = Math.sqrt(Math.max(0.01, 1 - hPos * hPos));
      const coneHalfW = Math.min(maxHalfW * 0.985, 0.11 + 0.56 * Math.pow(Math.max(u, 0.0001), 0.84));

      const rawS = r2 * 2 - 1;
      const absRawS = Math.abs(rawS);
      const pleatArg = rawS * 9.424778 + hPos * 2.2 + ts * 0.58 * sy;
      const sFold = rawS - (0.34 * Math.sin(pleatArg)) / 3;
      const edgeFlare = 1 + 0.42 * Math.pow(Math.max(absRawS, 0.0001), 2.6);
      const sPinched = sFold * (0.68 + 0.32 * Math.abs(sFold)) * edgeFlare;

      const zRaw = r3 * 2 - 1;
      const zMax = Math.sqrt(Math.max(0.01, 1 - Math.min(0.985, hPos * hPos + (sPinched * coneHalfW) ** 2)));

      px = eyeX * (1 - u) + coneCx + sPinched * coneHalfW;
      py = eyeY * (1 - u) + sy * hPos;
      pz = zRaw * zMax * 0.74;

      const wx = noise3Ts(px * 1.9575 + ts * 0.256, py * 1.9575 - ts * 0.192, pz * 1.9575 + 1.7);
      const wy = noise3Ts(px * 1.9575 - 2.3, py * 1.9575 + ts * 0.224, pz * 1.9575 - ts * 0.176 + 3.1);
      const wz = noise3Ts(px * 1.9575 + 4.1, py * 1.9575 - 1.8, pz * 1.9575 + ts * 0.2);
      const breakup = 0.06 + 0.13 * smoothstep(-0.05, 0.65, px * sy);
      px += wx * breakup;
      py += wy * 0.055 * (0.35 + 0.65 * u);
      pz += wz * 0.075;

      const r3d = Math.hypot(px, py, pz);
      if (r3d > 0.992) {
        const sc = 0.992 / r3d;
        px *= sc;
        py *= sc;
        pz *= sc;
      }

      const pleatDensity = 0.5 + 0.5 * Math.cos(pleatArg);
      const skirtFade = smoothstep(1, 0.58, absRawS);
      const spine = clamp(1 - absRawS, 0, 1);
      coreW = clamp(0.45 + 0.4 * spine + 0.18 * pleatDensity, 0, 1);
      sizeM = 0.98 + 0.4 * r3;
      alphaM =
        (0.12 + 0.42 * skirtFade * (0.65 + 0.35 * spine) + 0.1 * pleatDensity * skirtFade) *
        (0.76 + 0.24 * smoothstep(-0.75, 0.6, pz));
    } else if (r0 < 0.76) {
      px = bx;
      py = by;
      pz = bz;
      const dxE = px - eyeX;
      const dyE = py - eyeY;
      const eyeR = Math.hypot(dxE * 0.82, dyE * 1.75);
      if (eyeR < 0.48) {
        const push = smoothstep(0.48, 0, eyeR);
        py += (dyE >= 0 ? 0.28 : -0.28) * push * (0.75 + 0.25 * Math.abs(dxE));
        px += (dxE >= 0 ? 0.1 : -0.1) * push * 0.4;
      }

      const t72 = ts * 0.72;
      const wx = noise3Ts(px * 1.74 + t72 * 0.32, py * 1.74 - t72 * 0.24, pz * 1.74 + 1.7);
      const wy = noise3Ts(px * 1.74 - 2.3, py * 1.74 + t72 * 0.28, pz * 1.74 - t72 * 0.22 + 3.1);
      const wz = noise3Ts(px * 1.74 + 4.1, py * 1.74 - 1.8, pz * 1.74 + t72 * 0.25);
      const foldPhase = py * 7.2 + wx * 2.2 + Math.sin(px * 2.5 + ts * 0.5) * 1.3 + ts * 0.42;
      py -= 0.095 * Math.sin(foldPhase);
      px += wy * 0.085 + 0.035 * Math.cos(py * 5 - ts * 0.45);
      pz += wz * 0.08;

      const r3d = Math.hypot(px, py, pz);
      const isDust = r1 > 0.87;
      const shellR = isDust
        ? 1 + Math.pow(Math.max(r2, 0.0001), 2.6) * 0.085
        : 0.955 + 0.045 * Math.pow(Math.max(r2, 0.0001), 0.35);
      if (r3d > 0.0001) {
        const sc = shellR / r3d;
        px *= sc;
        py *= sc;
        pz *= sc;
      }

      const limb = clamp(1 - Math.abs(pz), 0, 1);
      const inEquator = 1 - smoothstep(0.07, 0.44, Math.abs(py - eyeY));
      sizeM = isDust ? 0.72 + 0.32 * r3 : 0.86 + 0.42 * r3;
      const baseA = isDust ? 0.14 + 0.15 * (1 - r2) : 0.14 + 0.34 * Math.pow(Math.max(limb, 0.0001), 1.3);
      alphaM = baseA * (1 - 0.56 * inEquator * (1 - limb));
      coreW = clamp(0.24 + 0.62 * Math.pow(Math.max(limb, 0.0001), 1.15), 0, 1);
    } else {
      const idx = Math.floor(r1 * 12);
      const s = r2 * 2 - 1;
      const u = Math.sin(s * 1.55823);
      const spread = (r3 - 0.5) * 2;
      const ribbonOff = spread * spread * spread * 0.038 + spread * 0.007;
      const ph = idx * 1.43 + ts * (0.58 + 0.08 * (idx % 5));

      if (idx < 7) {
        px = u * 0.97;
        const y0 = (idx - 3) * 0.068 + eyeY;
        const side = idx >= 3 ? 1 : -1;
        const du = (u - eyeX) * 2.15;
        const eyeArch = side * (0.105 + 0.035 * Math.sin(ph)) * Math.exp(-du * du);
        const curve =
          0.08 * Math.sin(u * 2.3 + ph * 0.72) +
          0.038 * Math.cos(u * 4.4 - ph * 1.05) +
          0.016 * Math.sin(u * 7 + ts * 0.85 + idx);
        py = y0 + eyeArch + curve + ribbonOff;
        px += 0.022 * Math.sin(u * 3 - ph);
        const r2d = px * px + py * py;
        if (r2d > 0.95) {
          const sc = Math.sqrt(0.95 / r2d);
          px *= sc;
          py *= sc;
        }
        const zMag = Math.sqrt(Math.max(0.01, 0.97 - px * px - py * py));
        pz = zMag * (idx % 2 === 0 ? 0.85 : -0.45) * (0.72 + 0.28 * Math.cos(u * 1.8 + ph * 0.4));
      } else {
        const k = idx - 7;
        const sy = k % 2 === 0 ? 1 : -1;
        const tp = (s + 1) * 0.5;
        const baseAng = (0.32 + k * 0.54) * sy + 0.26 * Math.sin(ph * 0.58);
        const swirl = baseAng + tp * (k < 3 ? 1.32 : -1.22) + 0.34 * Math.sin(tp * 4.1 + ph);
        const rad = 0.14 + 0.82 * Math.pow(Math.max(tp, 0.0001), 0.82);
        px = eyeX + Math.cos(swirl) * rad + ribbonOff * 0.85;
        py = eyeY + Math.sin(swirl) * rad * 0.95 + ribbonOff * 1.05;
        const r2d = px * px + py * py;
        if (r2d > 0.96) {
          const sc = Math.sqrt(0.96 / r2d);
          px *= sc;
          py *= sc;
        }
        pz = Math.sqrt(Math.max(0.01, 0.97 - px * px - py * py)) * (k < 3 ? 0.75 : -0.5);
      }

      const coreTight = clamp(1 - Math.abs(spread), 0, 1);
      sizeM = 0.82 + 0.36 * (1 - coreTight * 0.35);
      alphaM = (0.28 + 0.3 * Math.pow(Math.max(coreTight, 0.0001), 1.35)) * (1 - 0.22 * u * u);
      coreW = 0.62 + 0.38 * coreTight;
    }

    const x1 = cy * px + syR * pz;
    const z1 = -syR * px + cy * pz;
    const y2 = cp * py - sp * z1;
    const z2 = sp * py + cp * z1;
    let xf = cr * x1 - sr * y2;
    let yf = sr * x1 + cr * y2;

    const isThread = r0 >= 0.76;
    const eyeDist = Math.hypot(xf - eyeX, yf - eyeY);
    let fold =
      Math.atan2(yf - eyeY, xf - eyeX) +
      0.144 * smoothstep(0, 1, eyeDist) * noise3Ts(eyeDist * 2.2 + seedPhase, eyeDist * 1.3 - ts * 0.12, 1.7);
    fold -=
      smoothstep(0.12, 0.5, eyeDist) *
      (isThread ? 0.25 : 1) *
      (0.105 * Math.sin(fold * 8 + ts * 0.21 + eyeDist * 2.4) +
        0.046 * Math.sin(fold * 19 - ts * 0.17 - eyeDist * 3.1) +
        0.02 * Math.sin(fold * 43 + ts * 0.13 + eyeDist * 4));
    xf = eyeX + Math.cos(fold) * eyeDist;
    yf = eyeY + Math.sin(fold) * eyeDist;
    const cone = Math.pow(Math.abs(Math.sin(fold + 0.12)), 7) * smoothstep(0.06, 0.3, eyeDist);
    const discR = Math.hypot(xf, yf);
    const rim = discR < 1 ? smoothstep(0.82, 0.985, discR) : 0;
    alphaM *= isThread ? 1.05 : 0.62 + 1.5 * cone + 0.75 * rim;
    coreW = clamp(coreW + 0.35 * cone, 0, 1);
    sizeM *= 1 + 0.22 * cone;
    const persp = 1 / (1 - z2 * 0.14);

    sxArr[i] = centerX + xf * persp * sphereRadius;
    syArr[i] = centerY - yf * persp * sphereRadius;
    radArr[i] = Math.max(0.65, 0.92 * palette.grain * sizeComp * sizeM * scaleFactor);

    const score = clamp(alphaM * alphaComp * 0.65 + coreW * 0.35, 0, 0.999);
    const bucket = Math.min(FALLBACK_BUCKETS - 1, Math.floor(score * FALLBACK_BUCKETS));
    bucketNext[i] = bucketHead[bucket];
    bucketHead[bucket] = i;
  }

  for (let b = 0; b < FALLBACK_BUCKETS; b++) {
    let idx = bucketHead[b];
    if (idx === -1) continue;
    const frac = (b + 0.5) / FALLBACK_BUCKETS;
    const r = Math.round(mixNum(palette.sparse[0], palette.core[0], frac) * 255);
    const g = Math.round(mixNum(palette.sparse[1], palette.core[1], frac) * 255);
    const bl = Math.round(mixNum(palette.sparse[2], palette.core[2], frac) * 255);
    ctx.fillStyle = `rgb(${r},${g},${bl})`;
    ctx.globalAlpha = mixNum(0.16, 0.78, frac);
    ctx.beginPath();
    while (idx !== -1) {
      const sx = sxArr[idx];
      const sy = syArr[idx];
      const rad = radArr[idx];
      ctx.moveTo(sx + rad, sy);
      ctx.arc(sx, sy, rad, 0, TWO_PI);
      idx = bucketNext[idx];
    }
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/* -------------------------------------------------------------------------- ParticleLensPlate */

interface ToneAnimState {
  from: TonePalette;
  to: TonePalette;
  blend: number;
  targetKey: FixedTone;
  lastDark: boolean;
  lastPropTone: ParticleLensTone;
  currentPlate: [number, number, number, number];
  /** Clock of the folds and threads. It runs faster with `level`, so a new level never jumps. */
  flow: number;
}

interface ParticleLensPlateProps {
  tone: ParticleLensTone;
  level: number;
  seed: number;
  paused: boolean;
  dark: boolean;
  themeVersion: number;
}

function ParticleLensPlate({
  tone,
  level,
  seed,
  paused,
  dark,
  themeVersion,
}: ParticleLensPlateProps) {
  const plateRef = useRef<HTMLDivElement>(null);
  const fallbackCanvasRef = useRef<HTMLCanvasElement>(null);
  const [fallbackSize, setFallbackSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  const initialFixed = resolveInitialTone(tone, seed);
  const initialPalette = getPalette(initialFixed, dark);

  const toneAnimRef = useRef<ToneAnimState>({
    from: initialPalette,
    to: initialPalette,
    blend: 1,
    targetKey: initialFixed,
    lastDark: dark,
    lastPropTone: tone,
    currentPlate: [
      initialPalette.plate[0],
      initialPalette.plate[1],
      initialPalette.plate[2],
      1,
    ],
    flow: STATIC_TIME,
  });

  const sampleUniforms = (ctx: PointsFrameContext): Record<string, PointsUniformValue> => {
    const isDark = isDarkContext(plateRef.current);
    const anim = toneAnimRef.current;
    anim.flow += ctx.dt * (0.72 + 0.85 * level);

    const blendPalette = (a: TonePalette, b: TonePalette, k: number): TonePalette => {
      const e = k * k * (3 - 2 * k);
      return {
        plate: [
          mixNum(a.plate[0], b.plate[0], e),
          mixNum(a.plate[1], b.plate[1], e),
          mixNum(a.plate[2], b.plate[2], e),
        ],
        sparse: [
          mixNum(a.sparse[0], b.sparse[0], e),
          mixNum(a.sparse[1], b.sparse[1], e),
          mixNum(a.sparse[2], b.sparse[2], e),
        ],
        core: [
          mixNum(a.core[0], b.core[0], e),
          mixNum(a.core[1], b.core[1], e),
          mixNum(a.core[2], b.core[2], e),
        ],
        grain: mixNum(a.grain, b.grain, e),
      };
    };

    const currentVisual = blendPalette(anim.from, anim.to, anim.blend);

    // Determine desired tone key for this frame.
    let desiredKey: FixedTone;
    if (tone === "auto") {
      const seedOffset = hashSeed(seed) % AUTO_TONE_SEQUENCE.length;
      const stepIdx = Math.floor(Math.max(0, ctx.time) / AUTO_SWITCH_SECONDS);
      desiredKey = AUTO_TONE_SEQUENCE[(seedOffset + stepIdx) % AUTO_TONE_SEQUENCE.length];
    } else {
      desiredKey = tone;
    }

    const themeSwitched = anim.lastDark !== isDark;
    const toneChanged = desiredKey !== anim.targetKey || anim.lastPropTone !== tone;

    if (themeSwitched) {
      // Theme switches snap cleanly to the matching light/dark plate without muddying through grey.
      const nextP = getPalette(desiredKey, isDark);
      anim.from = nextP;
      anim.to = nextP;
      anim.blend = 1;
      anim.targetKey = desiredKey;
      anim.lastDark = isDark;
      anim.lastPropTone = tone;
    } else if (toneChanged) {
      const nextP = getPalette(desiredKey, isDark);
      if (ctx.dt <= 0) {
        // Asleep (paused or reduced motion): snap immediately so tone changes are visible at once.
        anim.from = nextP;
        anim.to = nextP;
        anim.blend = 1;
      } else {
        anim.from = currentVisual;
        anim.to = nextP;
        anim.blend = 0;
      }
      anim.targetKey = desiredKey;
      anim.lastPropTone = tone;
    } else if (anim.blend < 1) {
      if (ctx.dt <= 0) {
        anim.blend = 1;
      } else {
        anim.blend = Math.min(1, anim.blend + ctx.dt / CROSSFADE_SECONDS);
      }
    }

    const resolved = blendPalette(anim.from, anim.to, anim.blend);
    anim.currentPlate = [resolved.plate[0], resolved.plate[1], resolved.plate[2], 1];

    return {
      u_flow: anim.flow,
      u_seedPhase: seedToPhase(seed),
      u_grainScale: resolved.grain,
      u_sparseInk: resolved.sparse,
      u_coreInk: resolved.core,
    };
  };

  const { ref: pointsHostRef, status } = usePointsCanvas<HTMLDivElement>({
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    count: DESKTOP_POINTS,
    lowPowerCount: LOW_POWER_POINTS,
    buildAttributes: (pointCount) => buildPointAttributes(pointCount, seed),
    geometryKey: seed,
    redrawKey: `${tone}:${themeVersion}`,
    uniforms: sampleUniforms,
    clearColor: () => toneAnimRef.current.currentPlate,
    blend: "premultiplied",
    paused,
    maxDpr: 2,
    pointer: true,
    staticTime: STATIC_TIME,
  });

  // Measure the plate only while the 2D canvas fallback is active.
  useEffect(() => {
    if (status !== "fallback") return;
    const host = plateRef.current;
    if (!host) return;
    const measure = () => {
      setFallbackSize((prev) =>
        prev.w === host.clientWidth && prev.h === host.clientHeight
          ? prev
          : { w: host.clientWidth, h: host.clientHeight },
      );
    };
    const raf = requestAnimationFrame(measure);
    const ro = new ResizeObserver(measure);
    ro.observe(host);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [status]);

  // Render the 4,000-point 2D still whenever WebGL is missing or context is lost.
  useEffect(() => {
    if (status !== "fallback") return;
    const canvas = fallbackCanvasRef.current;
    if (!canvas || fallbackSize.w <= 0 || fallbackSize.h <= 0) return;
    const fixed = resolveInitialTone(tone, seed);
    const palette = getPalette(fixed, isDarkContext(plateRef.current));
    drawLensFallback(canvas, fallbackSize.w, fallbackSize.h, seed, palette);
  }, [status, fallbackSize.w, fallbackSize.h, seed, tone, themeVersion]);

  const fallbackPlateTone = resolveInitialTone(tone, seed);

  return (
    <div
      ref={plateRef}
      data-lens-plate=""
      data-lens-status={status}
      data-lens-renderer={status === "fallback" ? "fallback" : "webgl"}
      className={cn(
        "relative aspect-square w-full overflow-hidden rounded-xl border border-border/60 transition-colors duration-200",
        fallbackPlateTone === "blue"
          ? "bg-white dark:bg-[#111829]"
          : fallbackPlateTone === "indigo"
            ? "bg-[#f5f5f9] dark:bg-[#151621]"
            : "bg-[#f3f2f4] dark:bg-[#19161b]",
      )}
    >
      {status === "fallback" ? (
        <canvas
          ref={fallbackCanvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 block size-full"
        />
      ) : null}

      <div
        ref={pointsHostRef}
        aria-hidden="true"
        className="absolute inset-0"
      />
    </div>
  );
}

/* ----------------------------------------------------------------------------------- TypedLog */

interface TypedLogProps {
  entries: readonly ParticleLensLogEntry[];
  variant: ParticleLensVariant;
  paused: boolean;
  live: boolean;
  action?: ParticleLensAction;
}

function TypedLog({ entries, variant, paused, live, action }: TypedLogProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const lineRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const pausedRef = useRef(paused);
  const resumeRef = useRef<() => void>(() => {});
  /** Lines that finished typing, so a log that grows only types what is new. */
  const typedRef = useRef<string[]>([]);

  // Stable primitive content signature so new inline `log` array references never restart typing.
  const logSignature = JSON.stringify(
    entries.map((entry) => [entry.role ?? "info", entry.text] as const),
  );

  useEffect(() => {
    pausedRef.current = paused;
    resumeRef.current();
  }, [paused]);

  useEffect(() => {
    const parsed = JSON.parse(logSignature) as [ParticleLensLogRole, string][];
    const prefix = variant === "field" ? "> " : "";
    const fullStrings = parsed.map(([, text]) => `${prefix}${text}`);
    lineRefs.current.length = fullStrings.length;

    const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = reduceQuery.matches;
    let inView = true;
    let pageVisible = document.visibilityState === "visible";
    let timer = 0;
    let lineIdx = 0;
    while (lineIdx < fullStrings.length && typedRef.current[lineIdx] === fullStrings[lineIdx]) lineIdx++;
    typedRef.current.length = lineIdx;
    let charIdx = 0;
    let done = false;

    const clearTimer = () => {
      if (timer) {
        window.clearTimeout(timer);
        timer = 0;
      }
    };

    const fillAll = () => {
      clearTimer();
      done = true;
      typedRef.current = [...fullStrings];
      for (let i = 0; i < fullStrings.length; i++) {
        const node = lineRefs.current[i];
        if (node) node.textContent = fullStrings[i];
      }
    };

    const paintProgress = () => {
      for (let i = 0; i < fullStrings.length; i++) {
        const node = lineRefs.current[i];
        if (!node) continue;
        if (i < lineIdx) {
          node.textContent = fullStrings[i];
        } else if (i === lineIdx) {
          const full = fullStrings[i];
          node.textContent =
            charIdx < full.length ? `${full.slice(0, charIdx)}▍` : full;
        } else {
          node.textContent = "";
        }
      }
    };

    const scheduleNext = (delay: number) => {
      clearTimer();
      if (done || reduced || pausedRef.current || !inView || !pageVisible) return;
      timer = window.setTimeout(step, delay);
    };

    const step = () => {
      timer = 0;
      if (done || reduced || pausedRef.current || !inView || !pageVisible) return;
      if (lineIdx >= fullStrings.length) {
        fillAll();
        return;
      }
      const line = fullStrings[lineIdx];
      charIdx += 1;
      if (charIdx >= line.length) {
        const node = lineRefs.current[lineIdx];
        if (node) node.textContent = line;
        typedRef.current[lineIdx] = line;
        lineIdx += 1;
        charIdx = 0;
        if (lineIdx >= fullStrings.length) {
          done = true;
          return;
        }
        scheduleNext(130);
        return;
      }
      paintProgress();
      scheduleNext(20);
    };

    const sync = () => {
      if (done) return;
      if (reduced) {
        fillAll();
        return;
      }
      if (pausedRef.current || !inView || !pageVisible) {
        clearTimer();
        return;
      }
      if (!timer) scheduleNext(24);
    };

    resumeRef.current = sync;

    if (reduced || pausedRef.current || lineIdx >= fullStrings.length) {
      fillAll();
    } else {
      paintProgress();
      scheduleNext(180);
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting;
        sync();
      },
      { rootMargin: "80px" },
    );
    if (containerRef.current) observer.observe(containerRef.current);

    const onVisibility = () => {
      pageVisible = document.visibilityState === "visible";
      sync();
    };
    const onReduceChange = (e: MediaQueryListEvent) => {
      reduced = e.matches;
      sync();
    };

    document.addEventListener("visibilitychange", onVisibility);
    reduceQuery.addEventListener("change", onReduceChange);

    return () => {
      clearTimer();
      resumeRef.current = () => {};
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      reduceQuery.removeEventListener("change", onReduceChange);
    };
  }, [logSignature, variant]);

  const prefix = variant === "field" ? "> " : "";

  return (
    <div
      ref={containerRef}
      className="relative rounded-xl border border-border/70 bg-surface px-3.5 py-3"
    >
      <ol
        data-lens-log=""
        aria-label="Activity log"
        aria-live={live ? "polite" : undefined}
        aria-atomic={live ? "false" : undefined}
        className="relative space-y-1 font-mono text-[11px] leading-[1.6] break-words"
      >
        {entries.map((entry, index) => {
          const role: ParticleLensLogRole = entry.role ?? "info";
          const full = `${prefix}${entry.text}`;
          return (
            <li
              key={`${index}-${role}`}
              className={cn("relative min-w-0", LOG_ROLE_CLASS[role])}
            >
              <span className="sr-only">{entry.text}</span>
              <span aria-hidden="true" className="invisible block select-none">
                {full}
              </span>
              <span
                aria-hidden="true"
                ref={(node) => {
                  lineRefs.current[index] = node;
                }}
                className="absolute inset-0 block"
              />
            </li>
          );
        })}
      </ol>

      {action ? (
        <div className="mt-1.5 border-t border-border/50 pt-1">
          {action.href ? (
            <a
              href={action.href}
              onClick={action.onClick}
              className="inline-flex min-h-10 w-full items-center gap-1.5 rounded-lg px-1.5 font-mono text-[11px] text-text-secondary transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface pointer-coarse:min-h-11"
            >
              <CornerDownRight className="size-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{action.label}</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={action.onClick}
              className="inline-flex min-h-10 w-full cursor-pointer items-center gap-1.5 rounded-lg px-1.5 text-left font-mono text-[11px] text-text-secondary transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface pointer-coarse:min-h-11"
            >
              <CornerDownRight className="size-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{action.label}</span>
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
}

/* ---------------------------------------------------------------------------- ParticleLensCard */

/**
 * Editorial system card pairing a living specimen with real-DOM copy and a typed monospace log.
 *
 * - `"lens"` centers a square microscope plate driven by 20,000 WebGL2 particles (8,000 on phones
 *   and software renderers, 4,000-point 2D canvas fallback) folded into velvety polar cones, a pale
 *   equatorial band and crossing silk threads. Ink switches between plum, indigo and bright blue
 *   with a 200 ms crossfade, and hovering opens a soft magnifying lens that spreads individual grains.
 * - `"field"` fills the upper 60% with a `HalftoneBloom` field fading smoothly into the card body
 *   below a floating title bar.
 */
export function ParticleLensCard({
  variant = "lens",
  title,
  tag,
  statement,
  description,
  log,
  tone = "auto",
  level = 0.55,
  action,
  seed = 258,
  paused = false,
  live = false,
  className,
  ...props
}: ParticleLensCardProps) {
  const rootRef = useRef<HTMLElement>(null);
  const [themeState, setThemeState] = useState<{ dark: boolean; version: number }>({
    dark: false,
    version: 0,
  });

  useEffect(() => {
    const sync = () => {
      const dark = isDarkContext(rootRef.current);
      setThemeState((prev) => ({ dark, version: prev.version + 1 }));
    };
    const raf = requestAnimationFrame(sync);
    const unobserve = observeTheme(sync);
    const ancestorObserver = new MutationObserver(sync);
    let node: HTMLElement | null = rootRef.current?.parentElement ?? null;
    while (node && node !== document.body && node !== document.documentElement) {
      ancestorObserver.observe(node, {
        attributes: true,
        attributeFilter: ["class", "data-theme"],
      });
      node = node.parentElement;
    }
    return () => {
      cancelAnimationFrame(raf);
      unobserve();
      ancestorObserver.disconnect();
    };
  }, []);

  const clampedLevel = Number.isFinite(level) ? clamp(level, 0, 1) : 0.55;
  const resolvedTitle = title ?? (variant === "field" ? "Route planner" : "Memory lens");
  const resolvedTag =
    tag === undefined ? (variant === "field" ? "export_run" : "Latent map") : tag;
  const resolvedStatement =
    statement ??
    (variant === "field"
      ? "Active scheduling"
      : "Watching how an answer takes shape.");
  const resolvedDescription =
    description ??
    (variant === "field"
      ? "Continuous trace of step scheduling and context handoffs across local workers."
      : undefined);
  const resolvedLog = log ?? (variant === "field" ? DEFAULT_FIELD_LOG : DEFAULT_LENS_LOG);

  const fieldInk =
    tone === "auto"
      ? undefined
      : themeState.dark
        ? FIELD_TONE_INK_DARK[tone]
        : FIELD_TONE_INK_LIGHT[tone];

  if (variant === "field") {
    return (
      <article
        ref={rootRef}
        data-variant="field"
        className={cn(
          "relative flex w-full min-w-0 flex-col overflow-hidden rounded-[20px] border border-border/80 bg-card text-card-foreground shadow-sm",
          className,
        )}
        {...props}
      >
        {/* Upper ~60%: HalftoneBloom in field mode fading smoothly into the card surface */}
        <div className="relative h-[270px] w-full shrink-0 overflow-hidden sm:h-[320px]">
          <HalftoneBloom
            variant="field"
            ink={fieldInk}
            paper="var(--card)"
            petals={6}
            speed={0.85 + clampedLevel * 0.45}
            seed={seed}
            paused={paused}
            className="h-full min-h-0 w-full"
          />

          {/* Bottom paper fade into card body */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-linear-to-b from-transparent via-card/75 to-card"
          />

          {/* Floating title bar */}
          <header className="absolute inset-x-3.5 top-3.5 z-10 flex min-w-0 items-center justify-between gap-2 rounded-xl border border-border/70 bg-card/92 px-3.5 py-2.5 shadow-xs backdrop-blur-sm">
            <h3 className="min-w-0 truncate font-serif text-[15px] font-normal tracking-[-0.01em] text-foreground sm:text-base">
              {resolvedTitle}
            </h3>
            {resolvedTag ? (
              <span className="max-w-[46%] shrink-0 truncate rounded-md border border-border/60 bg-surface px-2 py-0.5 font-mono text-[11px] text-text-secondary">
                {resolvedTag}
              </span>
            ) : null}
          </header>
        </div>

        {/* Lower body: statement, description and typed mono log */}
        <div className="relative z-10 -mt-5 flex flex-1 flex-col justify-between gap-4 px-4 pb-4 sm:px-5 sm:pb-5">
          <div className="min-w-0 space-y-2">
            {resolvedStatement ? (
              <p className="font-serif text-[19px] leading-[1.28] tracking-[-0.015em] text-foreground break-words sm:text-[21px]">
                {resolvedStatement}
              </p>
            ) : null}
            {resolvedDescription ? (
              <p className="text-[13px] leading-[1.55] text-text-secondary break-words">
                {resolvedDescription}
              </p>
            ) : null}
          </div>

          <TypedLog
            entries={resolvedLog}
            variant="field"
            paused={paused}
            live={live}
            action={action}
          />
        </div>
      </article>
    );
  }

  return (
    <article
      ref={rootRef}
      data-variant="lens"
      className={cn(
        "relative flex w-full min-w-0 flex-col justify-between gap-4 rounded-[20px] border border-border/80 bg-card p-4 text-card-foreground shadow-sm sm:p-5",
        className,
      )}
      {...props}
    >
      <div className="min-w-0 space-y-4">
        <header className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-border/70 bg-surface/80 px-3.5 py-2.5">
          <h3 className="min-w-0 truncate font-serif text-[15px] font-normal tracking-[-0.01em] text-foreground sm:text-base">
            {resolvedTitle}
          </h3>
          {resolvedTag ? (
            <span className="max-w-[46%] shrink-0 truncate rounded-md border border-border/60 bg-card px-2 py-0.5 font-mono text-[11px] text-text-secondary">
              {resolvedTag}
            </span>
          ) : null}
        </header>

        {resolvedStatement || resolvedDescription ? (
          <div className="min-w-0 space-y-1.5 px-0.5">
            {resolvedStatement ? (
              <p className="font-serif text-[19px] leading-[1.26] tracking-[-0.015em] text-foreground break-words sm:text-[21px]">
                {resolvedStatement}
              </p>
            ) : null}
            {resolvedDescription ? (
              <p className="text-[13px] leading-[1.55] text-text-secondary break-words">
                {resolvedDescription}
              </p>
            ) : null}
          </div>
        ) : null}

        <ParticleLensPlate
          tone={tone}
          level={clampedLevel}
          seed={seed}
          paused={paused}
          dark={themeState.dark}
          themeVersion={themeState.version}
        />
      </div>

      <TypedLog
        entries={resolvedLog}
        variant="lens"
        paused={paused}
        live={live}
        action={action}
      />
    </article>
  );
}
