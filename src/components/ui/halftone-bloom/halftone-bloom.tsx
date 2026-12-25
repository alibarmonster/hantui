"use client";

import {
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";
import { cssColorToRgb, hexToRgb, observeTheme, type Vec3 } from "@/lib/color";
import { GLSL_NOISE } from "@/lib/webgl/noise.glsl";
import { GLSL_HALFTONE, halftoneCellPx, halftoneCoverage } from "@/lib/webgl/halftone.glsl";
import { useShaderCanvas, type UniformValue } from "@/lib/webgl/use-shader-canvas";

/** Visual layout mode for the halftone bloom shader. */
export type HalftoneBloomVariant = "flower" | "ring" | "field";

export interface HalftoneBloomProps extends Omit<ComponentProps<"div">, "children"> {
  /** Composition mode: radial botanical flower, torn orbital ring, or full-bleed folded field. @default "flower" */
  variant?: HalftoneBloomVariant;
  /** Ink color (hex or CSS color) used for all three halftone density tiers. Defaults to a theme-aware cobalt blue. */
  ink?: string;
  /** Paper background color (hex or CSS color). Defaults to the current theme background (`var(--background)`). */
  paper?: string;
  /** Halftone cell pitch in CSS pixels, snapped to whole device pixels (`>= 2`). @default 4 */
  cell?: number;
  /** Number of primary petal lobes for the flower and field variants (3–12). @default 6 */
  petals?: number;
  /** Animation clock multiplier. At `1`, the flower completes roughly one full turn every 60 seconds. @default 1 */
  speed?: number;
  /** Controlled bloom opening from tight bud (`0`) to fully open (`1`). Omit for a continuously open bloom. */
  progress?: number;
  /** Push the field away within 120 CSS px of the pointer, leaving a wake that heals in 1.2 s. @default true */
  interactive?: boolean;
  /** Deterministic seed controlling petal phase, fold pattern and loose outer cells. @default 1 */
  seed?: number;
  /** Freeze animation on the current frame. @default false */
  paused?: boolean;
  /** Real DOM content (labels, badges, cards) rendered above the halftone bloom. */
  children?: ReactNode;
}

export interface SelectionFrameProps extends ComponentProps<"div"> {
  /** Content displayed inside the selection frame. */
  children?: ReactNode;
  /** Diameter of the 8 circular handles (4 corners, 4 edge midpoints) in CSS pixels. @default 7 */
  handleSize?: number;
  /** Distance in CSS pixels that the corner guide lines extend past each corner. @default 12 */
  guideLength?: number;
  /** Hairline color for the frame, guide lines and handle strokes. Defaults to `var(--border)`. */
  strokeColor?: string;
  /** Additional classes applied to the inner framed box. */
  frameClassName?: string;
}

/* ----------------------------------------------------------------------------------- constants */

const VARIANT_ID: Record<HalftoneBloomVariant, number> = {
  flower: 0,
  ring: 1,
  field: 2,
};

const TRAIL_COUNT = 16;
const WAKE_RADIUS_PX = 120;
const WAKE_HEAL_SECONDS = 1.2;
const STATIC_TIME = 7.4;

const DEFAULT_LIGHT_INK = "#4b68b6";
const DEFAULT_DARK_INK = "#7c9ef2";
const DEFAULT_LIGHT_PAPER = "#fafaf9";
const DEFAULT_DARK_PAPER = "#161412";

const HANDLES: readonly { key: string; left: string; top: string }[] = [
  { key: "tl", left: "0%", top: "0%" },
  { key: "tc", left: "50%", top: "0%" },
  { key: "tr", left: "100%", top: "0%" },
  { key: "ml", left: "0%", top: "50%" },
  { key: "mr", left: "100%", top: "50%" },
  { key: "bl", left: "0%", top: "100%" },
  { key: "bc", left: "50%", top: "100%" },
  { key: "br", left: "100%", top: "100%" },
];

/* ---------------------------------------------------------------------------- GLSL single pass */

const FRAGMENT_SHADER = /* glsl */ `${GLSL_NOISE}${GLSL_HALFTONE}
uniform int u_variant;
uniform vec3 u_ink;
uniform vec3 u_paper;
uniform float u_cell;
uniform float u_dpr;
uniform float u_petals;
uniform float u_progress;
uniform float u_seed;
uniform int u_trailCount;
uniform vec4 u_trail[${TRAIL_COUNT}];

mat2 rot2(float angle) {
  float c = cos(angle);
  float s = sin(angle);
  return mat2(c, -s, s, c);
}

// Shared botanical density field (mirrored in TypeScript for the 2D canvas fallback).
// Tier boundaries from halftoneQuantize(d, 3):
//   paper < 0.08 | pale dots 0.08..0.386 | mid checker 0.387..0.693 | dark folds >= 0.694
float evalFlowerField(vec2 p, float t, float petals, float openProg, float seed, bool isField) {
  float seedA = fract(seed * 0.7131) * 19.3 + 2.4;
  float seedB = fract(seed * 0.3917) * 23.7 + 5.1;

  // One full turn takes ~60s (2*pi/60 = 0.10472 rad/s); internal flow morphs petals visibly every 1-2s.
  float rot = t * 0.10472;
  float flow = t * 0.22;

  vec2 pr = rot2(rot) * p;
  if (isField) {
    // Broad sweeping botanical crop fitted horizontally so lush folded petals billow behind floating cards.
    pr = vec2(pr.x * 0.56, pr.y * 0.68) + vec2(0.05 * sin(flow * 0.32 + seedA), -0.04 * cos(flow * 0.28 + seedB));
  }

  float r = length(pr);
  float a = atan(pr.y, pr.x);
  vec2 dir = r > 0.0001 ? pr / r : vec2(1.0, 0.0);
  float centerBlend = smoothstep(0.0, 0.14, r);
  vec2 sDir = dir * centerBlend;

  // Opening scale from tight compact bud (0) to lush open peony blossom (1).
  float openEase = smoothstep(0.0, 1.0, clamp(openProg, 0.0, 1.0));
  float openScale = isField ? mix(0.68, 1.24, openEase) : mix(0.32, 1.2, openEase);

  // Early radial bail-out on empty paper corners (keeps GPU frame time well under 2 ms).
  if (!isField && r > openScale * 1.22) return 0.0;

  // Smooth polar domain warp (2-octave fBm + reused base octave for gradient) keeps GPU time < 2 ms.
  vec2 q1 = sDir * (1.05 + r * 0.78) + vec2(seedA + flow * 0.30, seedB - flow * 0.24);
  const mat2 octRot = mat2(0.8, 0.6, -0.6, 0.8);
  float w1Base = snoise(q1);
  float w1 = 0.5 * w1Base + 0.25 * snoise(octRot * q1 * 2.03 + 17.1);

  // Secondary counter-drifting warp layer for overlapping curled petals.
  vec2 q2 = sDir * (1.80 + r * 1.12) + vec2(seedA + 9.7 - flow * 0.38, seedB + 6.3 + flow * 0.30);
  float w2 = fbm(q2, 2);

  // Directional warp gradient from a single offset tap marks sharp silk-like petal creases.
  float eps = 0.14;
  float w1Shift = snoise(q1 + vec2(eps, -eps));
  float warpGrad = abs(w1Shift - w1Base) / eps * 0.75 + abs(w1 - w2) * 1.45;

  // Gentle organic asymmetry derived from w1/w2 phase so petals fan to natural varied lengths.
  float asym = 0.87 + 0.18 * (0.65 * w1 + 0.35 * w2);
  float curlAmp = mix(0.22, 0.40, openEase);

  // --- Layer 1: broad translucent outer petal veil (mostly pale dots, sculpted ruffled skirt) ---
  float aOuter = a + w1 * (curlAmp + 0.24 * r) + w2 * 0.13;
  float rOuter = r - (w1 * 0.085 + w2 * 0.048) * openScale;
  float rawOuter = cos(aOuter * petals + 0.42 * w2 + seedA);
  // Broad, full, rounded botanical petals with clean sculpted notches.
  float lobeOuter = pow(clamp(0.5 + 0.5 * rawOuter, 0.0, 1.0), 0.36);
  float scallopOuter = 0.5 + 0.5 * cos(aOuter * petals * 2.0 - 1.05 * w1 + seedB);
  float reachOuter = openScale * (0.50 + 0.32 * lobeOuter + 0.09 * scallopOuter) * asym;
  float dOuter = reachOuter - rOuter;

  // --- Layer 2: main lush middle petal crown (broad mid-tier checker body + ruffled margins) ---
  float aMid = a + 0.42 + w1 * (curlAmp * 0.88 + 0.20 * r) - w2 * 0.17;
  float rMid = r - (w1 * 0.075 + w2 * 0.058) * openScale;
  float rawMid = cos(aMid * petals + 0.52 * w1 + seedB);
  float lobeMid = pow(clamp(0.5 + 0.5 * rawMid, 0.0, 1.0), 0.40);
  float scallopMid = 0.5 + 0.5 * cos(aMid * petals * 2.0 + 1.15 * w2 + seedA);
  float reachMid = openScale * (0.42 + 0.32 * lobeMid + 0.08 * scallopMid) * (0.91 + 0.14 * w1);
  float dMid = reachMid - rMid;

  // --- Layer 3: counter-turning inner folded petal crown (creates overlapping shadows & creases) ---
  float aInner = a - t * 0.062 + 3.14159265 / max(petals, 3.0) + w2 * (0.46 + 0.20 * r) - w1 * 0.16;
  float rawInner = cos(aInner * (petals - 1.0) + 0.62 * w1 + seedA * 0.7);
  float lobeInner = pow(clamp(0.5 + 0.5 * rawInner, 0.0, 1.0), 0.46);
  float reachInner = openScale * (0.30 + 0.27 * lobeInner + 0.06 * w2);
  float dInner = reachInner - (r - w2 * 0.072 * openScale);

  // Crisp stair-stepped organic petal margin breakup without fuzzy clouds.
  float marginNoise = snoise(pr * 4.2 + vec2(w1 * 1.4, w2 * 1.2 - flow * 0.26));
  float eOuter = dOuter + marginNoise * 0.042 * openScale;
  float eMid = dMid + marginNoise * 0.040 * openScale;
  float eInner = dInner + marginNoise * 0.036 * openScale;

  // Crisp negative-space paper clefts where adjacent ruffled petals part cleanly.
  float cleftOuter = smoothstep(-0.56, -0.92, rawOuter) * smoothstep(0.22 * openScale, 0.54 * openScale, r);
  float cleftMid = smoothstep(-0.52, -0.90, rawMid) * smoothstep(0.18 * openScale, 0.48 * openScale, r);

  // 1) Outer veil sits generously in LOW-TIER pale dots (0.10..0.36).
  float veilD = smoothstep(-0.025 * openScale, 0.16 * openScale, eOuter) * (0.34 - 0.13 * smoothstep(0.50 * openScale, 0.92 * openScale, r));
  veilD *= (1.0 - cleftOuter * 0.88);

  // 2) Main ruffled crown fills broad petals in MID-TIER checker (0.42..0.60), feathering to pale dots at tips.
  float midTipFade = smoothstep(-0.015 * openScale, 0.16 * openScale, eMid);
  float midBodyFade = smoothstep(0.05 * openScale, 0.26 * openScale, eMid);
  float midD = mix(0.26 * midTipFade, 0.57, midBodyFade);
  float midRimLight = smoothstep(0.01, 0.05 * openScale, eMid) * smoothstep(0.12 * openScale, 0.04 * openScale, eMid);
  midD -= midRimLight * 0.14;
  midD *= (1.0 - cleftMid * 0.92);

  // 3) Inner folded crown adds another lush mid-tier sheet + curled shadow tuck.
  float innerMask = smoothstep(-0.01 * openScale, 0.10 * openScale, eInner);
  float innerD = innerMask * mix(0.44, 0.60, smoothstep(0.0, 0.20 * openScale, eInner));

  float density = max(veilD, max(midD, innerD));

  // --- High-density dark cobalt folds (~15-18% of flower area for clear 3D petal depth) ---
  float tuckShadowInner = smoothstep(-0.04 * openScale, 0.035 * openScale, eInner)
    * smoothstep(0.16 * openScale, 0.02 * openScale, eInner)
    * smoothstep(-0.02, 0.10, eMid);
  float tuckShadowMid = smoothstep(-0.03 * openScale, 0.04 * openScale, eMid)
    * smoothstep(0.14 * openScale, 0.02 * openScale, eMid)
    * smoothstep(0.03, 0.16, eOuter) * 0.72;

  float creaseMask = smoothstep(1.15, 2.20, warpGrad) * smoothstep(0.74 * openScale, 0.10 * openScale, r);
  float fineFold = pow(clamp(0.5 + 0.5 * sin(aMid * petals * 2.0 + w1 * 4.4 - r * 3.0), 0.0, 1.0), 4.5)
    * smoothstep(0.64 * openScale, 0.10 * openScale, r);
  float heartFold = smoothstep(0.36 * openScale, 0.04 * openScale, r) * (0.24 + 0.22 * (1.0 - openEase))
    * (0.45 + 0.55 * smoothstep(-0.2, 0.55, w1 + w2 * 0.5));

  // Light falls across the petals in broad, drifting patches, so pale dots lead and dark ink stays in the folds.
  float light = clamp(0.62 + 1.1 * w2 - 0.7 * w1, 0.0, 1.0) * smoothstep(0.0, 0.3 * openScale, r);
  density = density > 0.12 ? max(0.14, density - 0.05 - 0.27 * light) : density;

  float petalBodyPresence = smoothstep(0.10, 0.28, density);
  density += (tuckShadowInner * 0.36 + tuckShadowMid * 0.26 + creaseMask * 0.34 + fineFold * 0.22 + heartFold) * petalBodyPresence;

  // Keep crisp white paper slivers cutting into deep clefts even through inner folds.
  float deepSlit = cleftMid * smoothstep(0.20 * openScale, 0.46 * openScale, r) * (1.0 - smoothstep(0.04, 0.14, eInner));
  density -= deepSlit * 0.45;

  // --- Ragged outer fringe & delicate detached loose cells floating off the petal tips ---
  float dMax = max(eOuter, eMid);
  float haloZone = smoothstep(-0.11 * openScale, 0.02 * openScale, dMax) * (1.0 - smoothstep(0.0, 0.08 * openScale, dMax));
  float specks = 0.0;
  if (haloZone > 0.001) {
    float mist = snoise(pr * 8.2 + vec2(w1 * 1.5 - flow * 0.20, w2 * 1.5 + flow * 0.18));
    specks = smoothstep(0.38, 0.72, mist) * haloZone * 0.26;
  }

  float outerSprayZone = smoothstep(-0.22 * openScale, -0.02 * openScale, dMax) * (1.0 - smoothstep(-0.02, 0.04, dMax));
  float looseCells = 0.0;
  if (outerSprayZone > 0.001) {
    float sprayNoise = snoise(pr * 14.5 + vec2(seedA + flow * 0.18, seedB - flow * 0.16));
    looseCells = smoothstep(0.62, 0.82, sprayNoise) * outerSprayZone * 0.22;
  }

  density = max(density, max(specks, looseCells));

  return clamp(density, 0.0, 1.0);
}

float evalRingField(vec2 p, float t, float openProg, float seed) {
  float r = length(p);
  if (r < 0.22 || r > 1.05) return 0.0;

  float seedA = fract(seed * 0.6181) * 17.1 + 3.7;
  float seedB = fract(seed * 0.2819) * 21.3 + 8.2;

  // Ring turns noticeably faster than the flower (~2.3x angular speed).
  float rot = t * 0.24;
  float flow = t * 0.34;
  vec2 pr = rot2(rot) * p;

  float a = atan(pr.y, pr.x);
  vec2 dir = r > 0.0001 ? pr / r : vec2(1.0, 0.0);

  float openEase = smoothstep(0.0, 1.0, clamp(openProg, 0.0, 1.0));

  // Concentric tangential swirl noise: stretched radially so ink wraps in torn circular filaments.
  vec2 q1 = dir * 1.45 + vec2(r * 3.8 + seedA + flow * 0.24, seedB - flow * 0.22);
  const mat2 octRot = mat2(0.8, 0.6, -0.6, 0.8);
  float w1Base = snoise(q1);
  float w1 = 0.5 * w1Base + 0.25 * snoise(octRot * q1 * 2.03 + 17.1);
  vec2 q2 = dir * 2.8 + vec2(r * 5.2 + seedA + 6.4 - flow * 0.30, seedB + 4.9 + flow * 0.26);
  float w2 = fbm(q2, 2);

  float eps = 0.14;
  float w1g = abs(snoise(q1 + vec2(eps, -eps)) - w1Base) / eps * 0.75 + abs(w1 - w2) * 1.45;

  // Clean central hole with organic frayed inner edge and generous frame breathing room.
  float innerR = mix(0.44, 0.35, openEase) + w1 * 0.036 + w2 * 0.020;
  float outerR = mix(0.58, 0.74, openEase) + w1 * 0.068 + w2 * 0.042;

  float bandIn = smoothstep(innerR - 0.025, innerR + 0.075, r);
  float bandOut = 1.0 - smoothstep(outerR - 0.14, outerR + 0.045, r);
  float band = bandIn * bandOut;

  // Torn concentric brush-stroke ribbons with bright wispy paper streaks between arcs.
  float radialPos = clamp((r - innerR) / max(outerR - innerR, 0.05), 0.0, 1.0);
  float ribbonA = 0.5 + 0.5 * sin(radialPos * 13.0 + w1 * 4.2 + a * 2.0 - flow * 0.7);
  float ribbonB = 0.5 + 0.5 * sin(radialPos * 7.5 - w2 * 3.5 - a * 3.0 + flow * 0.5);
  float tearGap = smoothstep(0.30, 0.74, snoise(dir * 2.8 + vec2(r * 5.6 + w1 * 1.4, -flow * 0.32)));

  // One sleek prominent dark cobalt crescent arc sweeping around the ring.
  float arcAngle = -1.25 + rot * 0.35;
  float arcAlign = 0.5 + 0.5 * cos(a - arcAngle + w1 * 0.36);
  float darkArc = pow(clamp(arcAlign, 0.0, 1.0), 3.4);
  float thinSide = pow(clamp(1.0 - arcAlign, 0.0, 1.0), 1.6);

  // Calibrated across the 3 halftone tiers: airy pale dots + swirled mid-checker + one dark arc!
  float baseRing = band * (0.24 + 0.24 * ribbonA + 0.14 * ribbonB - 0.28 * tearGap * (0.45 + 0.55 * thinSide));
  // Dark crescent concentrates near the outer-mid rim of the single dark arc.
  float darkRimFocus = smoothstep(0.20, 0.82, radialPos);
  float density = baseRing + band * darkArc * (0.36 + 0.22 * darkRimFocus + 0.14 * smoothstep(1.1, 2.3, w1g));

  // Torn outer spray cells along the outer rim (never inside the clean center hole).
  float outerFringe = smoothstep(outerR - 0.05, outerR + 0.02, r) * (1.0 - smoothstep(outerR + 0.01, outerR + 0.14, r));
  float fringeNoise = snoise(pr * 11.5 + vec2(seedA + flow * 0.22, seedB - flow * 0.18));
  float looseOuter = smoothstep(0.45, 0.72, fringeNoise) * outerFringe * 0.22;

  float holeGuard = smoothstep(innerR - 0.03, innerR + 0.015, r);
  return clamp(max(density, looseOuter) * holeGuard, 0.0, 1.0);
}

void main() {
  HalftoneCell hc = halftoneCell(gl_FragCoord.xy, u_resolution, u_cell, u_dpr);

  // Normalized centered coordinates fitted to the shorter side.
  float minDim = max(min(u_resolution.x, u_resolution.y), 1.0);
  vec2 p = (hc.centerPx - 0.5 * u_resolution) / (0.5 * minDim);

  // Single-pass pointer wake: push field away within 120 CSS px and heal over 1.2 s.
  float carve = 0.0;
  if (u_trailCount > 0) {
    vec2 cellCss = hc.centerPx / max(u_dpr, 0.5);
    float minDimCss = minDim / max(u_dpr, 0.5);
    vec2 pushCss = vec2(0.0);

    for (int i = 0; i < ${TRAIL_COUNT}; i++) {
      vec4 tp = u_trail[i];
      if (tp.w > 0.001 && tp.z < ${WAKE_HEAL_SECONDS.toFixed(1)}) {
        vec2 delta = cellCss - tp.xy;
        float dist = length(delta);
        if (dist < ${WAKE_RADIUS_PX.toFixed(1)}) {
          float fall = 1.0 - smoothstep(0.0, ${WAKE_RADIUS_PX.toFixed(1)}, dist);
          float heal = 1.0 - tp.z / ${WAKE_HEAL_SECONDS.toFixed(1)};
          heal = heal * heal;
          float weight = fall * fall * heal * tp.w;
          vec2 pushDir = dist > 0.001 ? delta / dist : vec2(0.0, 1.0);
          pushCss += pushDir * (44.0 * weight);
          carve = max(carve, fall * heal * tp.w);
        }
      }
    }

    p -= pushCss / max(0.5 * minDimCss, 1.0);
  }

  float density;
  if (u_variant == 1) {
    density = evalRingField(p, u_time, u_progress, u_seed);
  } else {
    density = evalFlowerField(p, u_time, u_petals, u_progress, u_seed, u_variant == 2);
  }

  density = clamp(density - carve * 0.30, 0.0, 1.0);

  float inkMask = halftoneCoverage(density, hc.local, 3.0);
  // Thin ink prints lighter: the pale tier fades towards the paper.
  vec3 col = mix(u_paper, u_ink, inkMask * mix(0.5, 1.0, smoothstep(0.2, 0.72, density)));
  fragColor = vec4(col, 1.0);
}
`;

/* ---------------------------------------------------------- TypeScript twin for 2D fallback */

const fract = (v: number) => v - Math.floor(v);
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

function hash12Ts(px: number, py: number): number {
  let x = fract(px * 0.1031);
  let y = fract(py * 0.1031);
  let z = fract(px * 0.1031);
  const d = x * (y + 33.33) + y * (z + 33.33) + z * (x + 33.33);
  x += d;
  y += d;
  z += d;
  return fract((x + y) * z);
}

function snoiseTs(px: number, py: number): number {
  const F2 = 0.36602540378;
  const G2 = 0.2113248654;
  const s = (px + py) * F2;
  const i = Math.floor(px + s);
  const j = Math.floor(py + s);
  const t = (i + j) * G2;
  const ax = px - i + t;
  const ay = py - j + t;
  const s1x = ax > ay ? 1 : 0;
  const s1y = ax > ay ? 0 : 1;
  const bx = ax - s1x + G2;
  const by = ay - s1y + G2;
  const cx = ax - 1 + 2 * G2;
  const cy = ay - 1 + 2 * G2;

  let total = 0;
  const f0 = Math.max(0.5 - (ax * ax + ay * ay), 0);
  if (f0 > 0) {
    const a0 = hash12Ts(i, j) * 6.28318530718;
    const f04 = f0 * f0 * f0 * f0;
    total += f04 * (ax * Math.cos(a0) + ay * Math.sin(a0));
  }
  const f1 = Math.max(0.5 - (bx * bx + by * by), 0);
  if (f1 > 0) {
    const a1 = hash12Ts(i + s1x, j + s1y) * 6.28318530718;
    const f14 = f1 * f1 * f1 * f1;
    total += f14 * (bx * Math.cos(a1) + by * Math.sin(a1));
  }
  const f2 = Math.max(0.5 - (cx * cx + cy * cy), 0);
  if (f2 > 0) {
    const a2 = hash12Ts(i + 1, j + 1) * 6.28318530718;
    const f24 = f2 * f2 * f2 * f2;
    total += f24 * (cx * Math.cos(a2) + cy * Math.sin(a2));
  }
  return 70 * total;
}

function fbmTs(px: number, py: number, octaves: number): number {
  let x = px;
  let y = py;
  let sum = 0;
  let amp = 0.5;
  for (let i = 0; i < octaves; i++) {
    sum += amp * snoiseTs(x, y);
    const nx = (0.8 * x - 0.6 * y) * 2.03 + 17.1;
    const ny = (0.6 * x + 0.8 * y) * 2.03 + 17.1;
    x = nx;
    y = ny;
    amp *= 0.5;
  }
  return sum;
}

function evalFlowerFieldTs(
  px: number,
  py: number,
  t: number,
  petals: number,
  openProg: number,
  seed: number,
  isField: boolean,
): number {
  const seedA = fract(seed * 0.7131) * 19.3 + 2.4;
  const seedB = fract(seed * 0.3917) * 23.7 + 5.1;

  const rot = t * 0.10472;
  const flow = t * 0.22;
  const cr = Math.cos(rot);
  const sr = Math.sin(rot);
  let prx = cr * px + sr * py;
  let pry = -sr * px + cr * py;
  if (isField) {
    prx = prx * 0.56 + 0.05 * Math.sin(flow * 0.32 + seedA);
    pry = pry * 0.68 - 0.04 * Math.cos(flow * 0.28 + seedB);
  }

  const r = Math.hypot(prx, pry);
  const a = Math.atan2(pry, prx);
  const dirX = r > 0.0001 ? prx / r : 1;
  const dirY = r > 0.0001 ? pry / r : 0;
  const centerBlend = smoothstep(0, 0.14, r);
  const sDirX = dirX * centerBlend;
  const sDirY = dirY * centerBlend;

  const openEase = smoothstep(0, 1, clamp(openProg, 0, 1));
  const openScale = isField ? 0.68 + (1.24 - 0.68) * openEase : 0.32 + (1.2 - 0.32) * openEase;
  if (!isField && r > openScale * 1.22) return 0;

  const q1x = sDirX * (1.05 + r * 0.78) + seedA + flow * 0.3;
  const q1y = sDirY * (1.05 + r * 0.78) + seedB - flow * 0.24;
  const w1Base = snoiseTs(q1x, q1y);
  const w1 = 0.5 * w1Base + 0.25 * snoiseTs((0.8 * q1x - 0.6 * q1y) * 2.03 + 17.1, (0.6 * q1x + 0.8 * q1y) * 2.03 + 17.1);

  const q2x = sDirX * (1.8 + r * 1.12) + seedA + 9.7 - flow * 0.38;
  const q2y = sDirY * (1.8 + r * 1.12) + seedB + 6.3 + flow * 0.3;
  const w2 = fbmTs(q2x, q2y, 2);

  const eps = 0.14;
  const w1Shift = snoiseTs(q1x + eps, q1y - eps);
  const warpGrad = (Math.abs(w1Shift - w1Base) / eps) * 0.75 + Math.abs(w1 - w2) * 1.45;

  const asym = 0.87 + 0.18 * (0.65 * w1 + 0.35 * w2);
  const curlAmp = 0.22 + (0.4 - 0.22) * openEase;

  const aOuter = a + w1 * (curlAmp + 0.24 * r) + w2 * 0.13;
  const rOuter = r - (w1 * 0.085 + w2 * 0.048) * openScale;
  const rawOuter = Math.cos(aOuter * petals + 0.42 * w2 + seedA);
  const lobeOuter = Math.pow(clamp(0.5 + 0.5 * rawOuter, 0, 1), 0.36);
  const scallopOuter = 0.5 + 0.5 * Math.cos(aOuter * petals * 2 - 1.05 * w1 + seedB);
  const reachOuter = openScale * (0.5 + 0.32 * lobeOuter + 0.09 * scallopOuter) * asym;
  const dOuter = reachOuter - rOuter;

  const aMid = a + 0.42 + w1 * (curlAmp * 0.88 + 0.2 * r) - w2 * 0.17;
  const rMid = r - (w1 * 0.075 + w2 * 0.058) * openScale;
  const rawMid = Math.cos(aMid * petals + 0.52 * w1 + seedB);
  const lobeMid = Math.pow(clamp(0.5 + 0.5 * rawMid, 0, 1), 0.4);
  const scallopMid = 0.5 + 0.5 * Math.cos(aMid * petals * 2 + 1.15 * w2 + seedA);
  const reachMid = openScale * (0.42 + 0.32 * lobeMid + 0.08 * scallopMid) * (0.91 + 0.14 * w1);
  const dMid = reachMid - rMid;

  const aInner = a - t * 0.062 + Math.PI / Math.max(petals, 3) + w2 * (0.46 + 0.2 * r) - w1 * 0.16;
  const rawInner = Math.cos(aInner * (petals - 1) + 0.62 * w1 + seedA * 0.7);
  const lobeInner = Math.pow(clamp(0.5 + 0.5 * rawInner, 0, 1), 0.46);
  const reachInner = openScale * (0.3 + 0.27 * lobeInner + 0.06 * w2);
  const dInner = reachInner - (r - w2 * 0.072 * openScale);

  const marginNoise = snoiseTs(prx * 4.2 + w1 * 1.4, pry * 4.2 + w2 * 1.2 - flow * 0.26);
  const eOuter = dOuter + marginNoise * 0.042 * openScale;
  const eMid = dMid + marginNoise * 0.04 * openScale;
  const eInner = dInner + marginNoise * 0.036 * openScale;

  const cleftOuter = smoothstep(-0.56, -0.92, rawOuter) * smoothstep(0.22 * openScale, 0.54 * openScale, r);
  const cleftMid = smoothstep(-0.52, -0.9, rawMid) * smoothstep(0.18 * openScale, 0.48 * openScale, r);

  let veilD =
    smoothstep(-0.025 * openScale, 0.16 * openScale, eOuter) *
    (0.34 - 0.13 * smoothstep(0.5 * openScale, 0.92 * openScale, r));
  veilD *= 1 - cleftOuter * 0.88;

  const midTipFade = smoothstep(-0.015 * openScale, 0.16 * openScale, eMid);
  const midBodyFade = smoothstep(0.05 * openScale, 0.26 * openScale, eMid);
  let midD = 0.26 * midTipFade + (0.57 - 0.26 * midTipFade) * midBodyFade;
  const midRimLight =
    smoothstep(0.01, 0.05 * openScale, eMid) * smoothstep(0.12 * openScale, 0.04 * openScale, eMid);
  midD -= midRimLight * 0.14;
  midD *= 1 - cleftMid * 0.92;

  const innerMask = smoothstep(-0.01 * openScale, 0.1 * openScale, eInner);
  const innerD = innerMask * (0.44 + (0.6 - 0.44) * smoothstep(0, 0.2 * openScale, eInner));

  let density = Math.max(veilD, midD, innerD);

  const tuckShadowInner =
    smoothstep(-0.04 * openScale, 0.035 * openScale, eInner) *
    smoothstep(0.16 * openScale, 0.02 * openScale, eInner) *
    smoothstep(-0.02, 0.1, eMid);
  const tuckShadowMid =
    smoothstep(-0.03 * openScale, 0.04 * openScale, eMid) *
    smoothstep(0.14 * openScale, 0.02 * openScale, eMid) *
    smoothstep(0.03, 0.16, eOuter) *
    0.72;
  const creaseMask = smoothstep(1.15, 2.2, warpGrad) * smoothstep(0.74 * openScale, 0.1 * openScale, r);
  const fineFold =
    Math.pow(clamp(0.5 + 0.5 * Math.sin(aMid * petals * 2 + w1 * 4.4 - r * 3), 0, 1), 4.5) *
    smoothstep(0.64 * openScale, 0.1 * openScale, r);
  const heartFold =
    smoothstep(0.36 * openScale, 0.04 * openScale, r) *
    (0.24 + 0.22 * (1 - openEase)) *
    (0.45 + 0.55 * smoothstep(-0.2, 0.55, w1 + w2 * 0.5));

  const light = clamp(0.62 + 1.1 * w2 - 0.7 * w1, 0, 1) * smoothstep(0, 0.3 * openScale, r);
  if (density > 0.12) density = Math.max(0.14, density - 0.05 - 0.27 * light);

  const petalBodyPresence = smoothstep(0.1, 0.28, density);
  density += (tuckShadowInner * 0.36 + tuckShadowMid * 0.26 + creaseMask * 0.34 + fineFold * 0.22 + heartFold) * petalBodyPresence;

  const deepSlit = cleftMid * smoothstep(0.2 * openScale, 0.46 * openScale, r) * (1 - smoothstep(0.04, 0.14, eInner));
  density -= deepSlit * 0.45;

  const dMax = Math.max(eOuter, eMid);
  const haloZone =
    smoothstep(-0.11 * openScale, 0.02 * openScale, dMax) * (1 - smoothstep(0, 0.08 * openScale, dMax));
  const mist = snoiseTs(prx * 8.2 + w1 * 1.5 - flow * 0.2, pry * 8.2 + w2 * 1.5 + flow * 0.18);
  const specks = smoothstep(0.38, 0.72, mist) * haloZone * 0.26;

  const outerSprayZone =
    smoothstep(-0.22 * openScale, -0.02 * openScale, dMax) * (1 - smoothstep(-0.02, 0.04, dMax));
  const sprayNoise = snoiseTs(prx * 14.5 + seedA + flow * 0.18, pry * 14.5 + seedB - flow * 0.16);
  const looseCells = smoothstep(0.62, 0.82, sprayNoise) * outerSprayZone * 0.22;

  density = Math.max(density, specks, looseCells);
  return clamp(density, 0, 1);
}

function evalRingFieldTs(px: number, py: number, t: number, openProg: number, seed: number): number {
  const seedA = fract(seed * 0.6181) * 17.1 + 3.7;
  const seedB = fract(seed * 0.2819) * 21.3 + 8.2;

  const rot = t * 0.24;
  const flow = t * 0.34;
  const cr = Math.cos(rot);
  const sr = Math.sin(rot);
  const prx = cr * px + sr * py;
  const pry = -sr * px + cr * py;

  const r = Math.hypot(prx, pry);
  const a = Math.atan2(pry, prx);
  const dirX = r > 0.0001 ? prx / r : 1;
  const dirY = r > 0.0001 ? pry / r : 0;

  const openEase = smoothstep(0, 1, clamp(openProg, 0, 1));

  const q1x = dirX * 1.45 + r * 3.8 + seedA + flow * 0.24;
  const q1y = dirY * 1.45 + seedB - flow * 0.22;
  const w1Base = snoiseTs(q1x, q1y);
  const w1 = 0.5 * w1Base + 0.25 * snoiseTs((0.8 * q1x - 0.6 * q1y) * 2.03 + 17.1, (0.6 * q1x + 0.8 * q1y) * 2.03 + 17.1);

  const q2x = dirX * 2.8 + r * 5.2 + seedA + 6.4 - flow * 0.3;
  const q2y = dirY * 2.8 + seedB + 4.9 + flow * 0.26;
  const w2 = fbmTs(q2x, q2y, 2);

  const eps = 0.14;
  const w1g = (Math.abs(snoiseTs(q1x + eps, q1y - eps) - w1Base) / eps) * 0.75 + Math.abs(w1 - w2) * 1.45;

  const innerR = 0.44 + (0.35 - 0.44) * openEase + w1 * 0.036 + w2 * 0.02;
  const outerR = 0.58 + (0.74 - 0.58) * openEase + w1 * 0.068 + w2 * 0.042;

  const bandIn = smoothstep(innerR - 0.025, innerR + 0.075, r);
  const bandOut = 1 - smoothstep(outerR - 0.14, outerR + 0.045, r);
  const band = bandIn * bandOut;

  const radialPos = clamp((r - innerR) / Math.max(outerR - innerR, 0.05), 0, 1);
  const ribbonA = 0.5 + 0.5 * Math.sin(radialPos * 13 + w1 * 4.2 + a * 2 - flow * 0.7);
  const ribbonB = 0.5 + 0.5 * Math.sin(radialPos * 7.5 - w2 * 3.5 - a * 3 + flow * 0.5);
  const tearGap = smoothstep(0.3, 0.74, snoiseTs(dirX * 2.8 + r * 5.6 + w1 * 1.4, dirY * 2.8 - flow * 0.32));

  const arcAngle = -1.25 + rot * 0.35;
  const arcAlign = 0.5 + 0.5 * Math.cos(a - arcAngle + w1 * 0.36);
  const darkArc = Math.pow(clamp(arcAlign, 0, 1), 3.4);
  const thinSide = Math.pow(clamp(1 - arcAlign, 0, 1), 1.6);

  const baseRing = band * (0.24 + 0.24 * ribbonA + 0.14 * ribbonB - 0.28 * tearGap * (0.45 + 0.55 * thinSide));
  const darkRimFocus = smoothstep(0.2, 0.82, radialPos);
  const density = baseRing + band * darkArc * (0.36 + 0.22 * darkRimFocus + 0.14 * smoothstep(1.1, 2.3, w1g));

  const outerFringe = smoothstep(outerR - 0.05, outerR + 0.02, r) * (1 - smoothstep(outerR + 0.01, outerR + 0.14, r));
  const fringeNoise = snoiseTs(prx * 11.5 + seedA + flow * 0.22, pry * 11.5 + seedB - flow * 0.18);
  const looseOuter = smoothstep(0.45, 0.72, fringeNoise) * outerFringe * 0.22;

  const holeGuard = smoothstep(innerR - 0.03, innerR + 0.015, r);
  return clamp(Math.max(density, looseOuter) * holeGuard, 0, 1);
}

function drawFallbackCanvas(
  canvas: HTMLCanvasElement,
  cssWidth: number,
  cssHeight: number,
  variant: HalftoneBloomVariant,
  petals: number,
  progress: number,
  cellCssPx: number,
  seed: number,
  inkRgb: Vec3,
  paperRgb: Vec3,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx || cssWidth <= 0 || cssHeight <= 0) return;

  // Keep fallback rendering snappy (~5 ms once) while preserving crisp cell geometry.
  const maxDim = Math.max(cssWidth, cssHeight);
  const scale = maxDim > 640 ? 640 / maxDim : 1;
  const w = Math.max(1, Math.round(cssWidth * scale));
  const h = Math.max(1, Math.round(cssHeight * scale));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }

  const sizePx = halftoneCellPx(cellCssPx * scale, 1);
  const img = ctx.createImageData(w, h);
  const data = img.data;
  const [ir, ig, ib] = inkRgb;
  const [pr, pg, pb] = paperRgb;
  const minDim = Math.max(Math.min(w, h), 1);

  const cols = Math.ceil(w / sizePx);
  const rows = Math.ceil(h / sizePx);

  for (let cy = 0; cy < rows; cy++) {
    const y0 = cy * sizePx;
    const y1 = Math.min(h, y0 + sizePx);
    // Flip Y to match WebGL gl_FragCoord.xy bottom-left origin.
    const glCenterY = h - (y0 + 0.5 * sizePx);
    const ny = (glCenterY - 0.5 * h) / (0.5 * minDim);

    for (let cx = 0; cx < cols; cx++) {
      const x0 = cx * sizePx;
      const x1 = Math.min(w, x0 + sizePx);
      const glCenterX = x0 + 0.5 * sizePx;
      const nx = (glCenterX - 0.5 * w) / (0.5 * minDim);

      const density =
        variant === "ring"
          ? evalRingFieldTs(nx, ny, STATIC_TIME, progress, seed)
          : evalFlowerFieldTs(nx, ny, STATIC_TIME, petals, progress, seed, variant === "field");
      const strength = 0.5 + 0.5 * smoothstep(0.2, 0.72, density);

      for (let py = y0; py < y1; py++) {
        const localY = (h - (py + 0.5) - (h - y0 - sizePx)) / sizePx;
        const rowOffset = py * w * 4;
        for (let px = x0; px < x1; px++) {
          const localX = (px + 0.5 - x0) / sizePx;
          const cov = halftoneCoverage(density, localX, localY, 3) > 0.5 ? strength : 0;
          const idx = rowOffset + px * 4;
          data[idx] = pr + (ir - pr) * cov;
          data[idx + 1] = pg + (ig - pg) * cov;
          data[idx + 2] = pb + (ib - pb) * cov;
          data[idx + 3] = 255;
        }
      }
    }
  }

  ctx.putImageData(img, 0, 0);
}

/* ---------------------------------------------------------------------------- color resolution */

function isDarkContext(element: Element | null): boolean {
  if (typeof document === "undefined") return false;
  const themedAncestor = element?.closest("[data-theme]");
  if (themedAncestor) return themedAncestor.getAttribute("data-theme") === "dark";
  const rootTheme = document.documentElement.getAttribute("data-theme");
  if (rootTheme) return rootTheme === "dark";
  return document.documentElement.classList.contains("dark");
}

function resolveColorRgb(color: string | undefined, fallbackLight: string, fallbackDark: string, el: Element | null): Vec3 {
  const dark = isDarkContext(el);
  if (!color) {
    if (fallbackLight === "var(--background)") {
      return el && typeof document !== "undefined"
        ? cssColorToRgb("var(--background)", el)
        : hexToRgb(dark ? DEFAULT_DARK_PAPER : DEFAULT_LIGHT_PAPER);
    }
    return hexToRgb(dark ? fallbackDark : fallbackLight);
  }
  const trimmed = color.trim();
  if (/^#[\da-f]{3,8}$/i.test(trimmed)) return hexToRgb(trimmed);
  if (el && typeof document !== "undefined") return cssColorToRgb(trimmed, el);
  return hexToRgb(dark ? fallbackDark : fallbackLight);
}

/* ------------------------------------------------------------------------------- HalftoneBloom */

interface TrailSample {
  x: number;
  y: number;
  time: number;
  strength: number;
}

/**
 * A slowly turning, domain-warped botanical flower, torn orbital ring or full-bleed folded field
 * rendered in a single-pass WebGL2 fragment shader through a screen-locked, three-density halftone
 * grid (`halftone.glsl.ts`). Dots switch crisply on and off without sliding while petals unfurl,
 * fold over one another and shed loose cells along stair-stepped edges.
 *
 * Moving the pointer pushes the field away within 120 px and leaves a wake that heals over 1.2 s
 * inside the same single pass. Without WebGL2 (or on software rendering), a 2D canvas renders the
 * same TypeScript density field once through the matching halftone screen.
 */
export function HalftoneBloom({
  variant = "flower",
  ink,
  paper,
  cell = 4,
  petals = 6,
  speed = 1,
  progress,
  interactive = true,
  seed = 1,
  paused = false,
  children,
  className,
  style,
  ...props
}: HalftoneBloomProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const fallbackCanvasRef = useRef<HTMLCanvasElement>(null);
  const shaderCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const clampedCell = Math.max(2, cell);
  const clampedPetals = Math.min(12, Math.max(3, Math.round(petals)));
  const clampedProgress = progress === undefined ? 1 : clamp(progress, 0, 1);

  const inkRgbRef = useRef<Vec3>(hexToRgb(ink ?? DEFAULT_LIGHT_INK));
  const paperRgbRef = useRef<Vec3>(hexToRgb(paper ?? DEFAULT_LIGHT_PAPER));
  const [themeVersion, setThemeVersion] = useState(0);
  const [fallbackSize, setFallbackSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  // Ring buffer for the single-pass 1.2 s healing pointer wake.
  const trailRef = useRef<TrailSample[]>(
    Array.from({ length: TRAIL_COUNT }, () => ({ x: -9999, y: -9999, time: -9999, strength: 0 })),
  );
  const trailCursorRef = useRef(0);
  const trailUniformRef = useRef(new Float32Array(TRAIL_COUNT * 4));
  const lastSampleRef = useRef<{ x: number; y: number; time: number }>({ x: -9999, y: -9999, time: 0 });

  // Resolve CSS colors and react to theme switches without restarting the shader.
  useEffect(() => {
    const syncColors = () => {
      const host = rootRef.current;
      inkRgbRef.current = resolveColorRgb(ink, DEFAULT_LIGHT_INK, DEFAULT_DARK_INK, host);
      paperRgbRef.current = resolveColorRgb(paper, "var(--background)", DEFAULT_DARK_PAPER, host);
      setThemeVersion((v) => v + 1);
    };
    syncColors();
    return observeTheme(syncColors);
  }, [ink, paper]);

  const { ref: shaderHostRef, status } = useShaderCanvas<HTMLDivElement>({
    fragmentShader: FRAGMENT_SHADER,
    speed,
    paused,
    renderScale: 1,
    maxDpr: 2,
    staticTime: STATIC_TIME,
    uniforms: (): Record<string, UniformValue> => {
      const host = rootRef.current;
      let canvas = shaderCanvasRef.current;
      if (host && (!canvas || !canvas.isConnected)) {
        canvas = host.querySelector<HTMLCanvasElement>("[data-shader-host] > canvas");
        shaderCanvasRef.current = canvas;
      }
      const dpr =
        host && canvas && host.clientWidth > 0
          ? Math.max(0.5, canvas.width / host.clientWidth)
          : Math.min(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1, 2);

      const now = typeof performance !== "undefined" ? performance.now() : 0;
      const samples = trailRef.current;
      const packed = trailUniformRef.current;
      let activeTrailCount = 0;
      for (let i = 0; i < TRAIL_COUNT; i++) {
        const s = samples[i];
        const age = s.strength > 0 ? Math.max(0, (now - s.time) / 1000) : WAKE_HEAL_SECONDS + 1;
        const active = interactive && age < WAKE_HEAL_SECONDS;
        if (active) activeTrailCount++;
        const base = i * 4;
        packed[base] = s.x;
        packed[base + 1] = s.y;
        packed[base + 2] = age;
        packed[base + 3] = active ? s.strength : 0;
      }

      const [ir, ig, ib] = inkRgbRef.current;
      const [pr, pg, pb] = paperRgbRef.current;

      return {
        u_variant: VARIANT_ID[variant],
        u_ink: [ir / 255, ig / 255, ib / 255],
        u_paper: [pr / 255, pg / 255, pb / 255],
        u_cell: clampedCell,
        u_dpr: dpr,
        u_petals: clampedPetals,
        u_progress: clampedProgress,
        u_seed: seed,
        u_trailCount: activeTrailCount,
        u_trail: packed,
      };
    },
  });

  // Track pointer movement passively so touch drags push the field without blocking page scroll.
  useEffect(() => {
    const host = rootRef.current;
    if (!host || !interactive) return;

    const record = (clientX: number, clientY: number, strength: number) => {
      const rect = host.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const x = clientX - rect.left;
      const yFromTop = clientY - rect.top;
      if (x < -WAKE_RADIUS_PX || x > rect.width + WAKE_RADIUS_PX || yFromTop < -WAKE_RADIUS_PX || yFromTop > rect.height + WAKE_RADIUS_PX) {
        return;
      }
      // Convert to bottom-left CSS origin matching gl_FragCoord.xy / u_dpr.
      const y = rect.height - yFromTop;
      const now = performance.now();
      const last = lastSampleRef.current;
      const moved = Math.hypot(x - last.x, y - last.y);
      if (moved < 8 && now - last.time < 42) return;

      last.x = x;
      last.y = y;
      last.time = now;

      const idx = trailCursorRef.current;
      trailRef.current[idx] = { x, y, time: now, strength };
      trailCursorRef.current = (idx + 1) % TRAIL_COUNT;
    };

    const onPointerMove = (event: PointerEvent) => {
      record(event.clientX, event.clientY, 1);
    };
    const onPointerDown = (event: PointerEvent) => {
      record(event.clientX, event.clientY, 1);
    };

    host.addEventListener("pointermove", onPointerMove, { passive: true });
    host.addEventListener("pointerdown", onPointerDown, { passive: true });
    return () => {
      host.removeEventListener("pointermove", onPointerMove);
      host.removeEventListener("pointerdown", onPointerDown);
    };
  }, [interactive]);

  // Measure the host only when the 2D canvas fallback is active.
  useEffect(() => {
    if (status !== "fallback") return;
    const host = rootRef.current;
    if (!host) return;
    const measure = () => {
      setFallbackSize((prev) =>
        prev.w === host.clientWidth && prev.h === host.clientHeight
          ? prev
          : { w: host.clientWidth, h: host.clientHeight },
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(host);
    return () => ro.disconnect();
  }, [status]);

  // Draw the exact TypeScript halftone still once whenever fallback is active or props/theme change.
  useEffect(() => {
    if (status !== "fallback") return;
    const canvas = fallbackCanvasRef.current;
    if (!canvas || fallbackSize.w <= 0 || fallbackSize.h <= 0) return;
    drawFallbackCanvas(
      canvas,
      fallbackSize.w,
      fallbackSize.h,
      variant,
      clampedPetals,
      clampedProgress,
      clampedCell,
      seed,
      inkRgbRef.current,
      paperRgbRef.current,
    );
  }, [status, fallbackSize.w, fallbackSize.h, variant, clampedPetals, clampedProgress, clampedCell, seed, themeVersion]);

  const containerStyle: CSSProperties = {
    ...(paper ? { backgroundColor: paper } : undefined),
    ...style,
  };

  return (
    <div
      ref={rootRef}
      data-halftone-status={status}
      className={cn(
        "relative isolate min-h-[340px] w-full overflow-hidden",
        !paper && "bg-background",
        className,
      )}
      style={containerStyle}
      {...props}
    >
      {/* 2D canvas fallback rendered from the exact same density function when WebGL2 is unavailable. */}
      {status === "fallback" ? (
        <canvas
          ref={fallbackCanvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 size-full [image-rendering:pixelated]"
        />
      ) : null}

      {/* Single-pass WebGL2 canvas managed by useShaderCanvas (aria-hidden on the created canvas). */}
      <div
        ref={shaderHostRef}
        data-shader-host=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
      />

      {children}
    </div>
  );
}

/* ------------------------------------------------------------------------------ SelectionFrame */

/**
 * Editorial hairline selection box with 8 circular handles (corners and edge midpoints) and
 * corner guide lines extending past each corner. Works standalone around any content or paired
 * with `HalftoneBloom`.
 */
export function SelectionFrame({
  children,
  handleSize = 7,
  guideLength = 12,
  strokeColor,
  className,
  frameClassName,
  style,
  ...props
}: SelectionFrameProps) {
  const stroke = strokeColor ?? "var(--border)";
  const pad = Math.max(0, guideLength);

  return (
    <div
      className={cn("relative min-w-0", className)}
      style={{ padding: `${pad}px`, ...style }}
      {...props}
    >
      <div
        className={cn("relative size-full border", frameClassName)}
        style={{ borderColor: stroke }}
      >
        {/* Guide lines extending past all four corners */}
        {pad > 0 ? (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0">
            {/* Top-left */}
            <span className="absolute -top-px h-px" style={{ left: `-${pad}px`, width: `${pad}px`, backgroundColor: stroke }} />
            <span className="absolute -left-px w-px" style={{ top: `-${pad}px`, height: `${pad}px`, backgroundColor: stroke }} />
            {/* Top-right */}
            <span className="absolute -top-px h-px" style={{ right: `-${pad}px`, width: `${pad}px`, backgroundColor: stroke }} />
            <span className="absolute -right-px w-px" style={{ top: `-${pad}px`, height: `${pad}px`, backgroundColor: stroke }} />
            {/* Bottom-left */}
            <span className="absolute -bottom-px h-px" style={{ left: `-${pad}px`, width: `${pad}px`, backgroundColor: stroke }} />
            <span className="absolute -left-px w-px" style={{ bottom: `-${pad}px`, height: `${pad}px`, backgroundColor: stroke }} />
            {/* Bottom-right */}
            <span className="absolute -bottom-px h-px" style={{ right: `-${pad}px`, width: `${pad}px`, backgroundColor: stroke }} />
            <span className="absolute -right-px w-px" style={{ bottom: `-${pad}px`, height: `${pad}px`, backgroundColor: stroke }} />
          </div>
        ) : null}

        {/* Eight circular selection handles */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20">
          {HANDLES.map((handle) => (
            <span
              key={handle.key}
              className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border bg-background"
              style={{
                left: handle.left,
                top: handle.top,
                width: `${handleSize}px`,
                height: `${handleSize}px`,
                borderColor: stroke,
              }}
            />
          ))}
        </div>

        <div className="relative z-10 size-full">{children}</div>
      </div>
    </div>
  );
}
