import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { hashSeed } from "../src/lib/random";

/**
 * Generates the six layered gouache/colored-pencil storybook landscapes (plus morning/noon/evening
 * palettes for the first scene) into `public/studio/meadow/<scene>/<layer>.webp`.
 *
 * Pipeline per layer:
 * 1. Build richly shaded SVG art (clipped sculptural lit/shadow facets, organic hand-drawn contours,
 *    subtle edge blur for dry-brush feathering).
 * 2. Rasterize with `rsvg-convert` to PNG.
 * 3. Paint shading-aware colored-pencil / risograph grain, directional terrain strokes, and
 *    dry-brush stippled edges directly into the RGBA pixel buffer (deterministic via `hashSeed`).
 * 4. Encode transparent WebP via `magick -limit memory 256MiB`, enforcing the 220 kB per-scene cap.
 */

const OUT_ROOT = path.join(process.cwd(), "public/studio/meadow");
const MAX_SCENE_BYTES = 220 * 1024;
const W = 1024;
const H = 640;

type RGB = readonly [number, number, number];

interface GrainStyle {
  seed: string;
  /** Pigment ink pulled into dark speckles (saturated shadow pigment, not gray). */
  shadowTint: RGB;
  /** Paper-tooth / sunlit pigment pulled into bright speckles. */
  highlightTint: RGB;
  /** Base strength of fine 1px risograph/colored-pencil pigment speckle (0..1). */
  fineStrength: number;
  /** Strength of subtle paper tooth (0..1). */
  toothStrength: number;
  /** Strength of directional pencil/brush strokes following the land (0..1). */
  strokeStrength: number;
  /** Anisotropy stretch of directional strokes (1 = isotropic, 6 = long strokes). */
  strokeStretch: number;
  /** Stroke angle in radians, or dynamic function of (x, y). */
  strokeAngle: number | ((x: number, y: number) => number);
  /** Extra dark-pigment grain boost in darker (shaded) pixels. */
  shadowBoost: number;
  /** Extra paper-tooth highlight boost in brighter (lit) pixels. */
  highlightBoost: number;
  /** Reference mid luminance (0..1) separating lit side vs shadow side. */
  midLuma: number;
  /** Dry-brush alpha erosion on semi-transparent edges (0 = crisp, 1 = feathery chalk). */
  edgeRoughness: number;
  /** Contrast multiplier on eroded alpha edge. */
  edgeCrispness: number;
  /** Subtle warm/cool color-separated riso jitter (0..1). */
  chromaJitter: number;
  /** Optional vertical limit (px) beyond which grain skips pixels hidden behind foreground layers. */
  grainMaxY?: number;
}

interface LayerSpec {
  name: string;
  svg: string;
  grain: GrainStyle;
  /** Relative WebP quality offset. */
  qualityOffset?: number;
}

interface SceneJob {
  folder: string;
  layers: readonly LayerSpec[];
}

/* ---------------------------------------------------------------------------- deterministic noise */

function hash2i(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ seed;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

function valueNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2i(ix, iy, seed);
  const b = hash2i(ix + 1, iy, seed);
  const c = hash2i(ix, iy + 1, seed);
  const d = hash2i(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Paints shading-aware colored-pencil / risograph grain, directional terrain strokes, and
 * dry-brush stippled edges directly into an RGBA buffer in place.
 */
function paintGouacheLayer(buf: Uint8Array, width: number, height: number, style: GrainStyle): void {
  const sFine = hashSeed(`${style.seed}:fine`);
  const sFineB = hashSeed(`${style.seed}:fineB`);
  const sTooth = hashSeed(`${style.seed}:tooth`);
  const sStroke = hashSeed(`${style.seed}:stroke`);
  const sEdge = hashSeed(`${style.seed}:edge`);
  const sChroma = hashSeed(`${style.seed}:chroma`);

  const [sr, sg, sb] = style.shadowTint;
  const [hr, hg, hb] = style.highlightTint;
  const fixedAngle = typeof style.strokeAngle === "number" ? style.strokeAngle : null;
  const cosFixed = fixedAngle !== null ? Math.cos(fixedAngle) : 1;
  const sinFixed = fixedAngle !== null ? Math.sin(fixedAngle) : 0;
  const invStretch = 1 / Math.max(1, style.strokeStretch);
  const maxY = style.grainMaxY ?? height;

  for (let y = 0; y < height; y++) {
    if (y > maxY) break;
    const rowOff = y * width * 4;
    for (let x = 0; x < width; x++) {
      const idx = rowOff + x * 4;
      const a0 = buf[idx + 3];
      if (a0 === 0) continue;

      // 1. Crisp 1px colored-pencil / risograph pigment stipple (triangular sum avoids blotches)
      const f1 = hash2i(x, y, sFine);
      const f2 = hash2i(x, y, sFineB);
      const fine = f1 + f2 - 1; // [-1, 1], concentrated near 0 with crisp ink flecks at tails

      // Fine cold-press paper tooth (~2.5px grain)
      const tooth = (valueNoise(x * 0.42, y * 0.42, sTooth) - 0.5) * 2;

      // Directional colored-pencil strokes following the land
      let ca = cosFixed;
      let sa = sinFixed;
      if (fixedAngle === null) {
        const ang = (style.strokeAngle as (px: number, py: number) => number)(x, y);
        ca = Math.cos(ang);
        sa = Math.sin(ang);
      }
      const rx = x * ca + y * sa;
      const ry = -x * sa + y * ca;
      const stroke =
        (valueNoise(rx * 0.24 * invStretch, ry * 0.55, sStroke) * 0.65 +
          valueNoise(rx * 0.52 * invStretch, ry * 1.1, sStroke ^ 0x51a3) * 0.35 -
          0.5) *
        2;

      // 2. Dry-brush / chalk stippled edge erosion on semi-transparent alpha
      let alphaOut = a0;
      if (a0 < 252 && style.edgeRoughness > 0) {
        const t = a0 / 255;
        const edgeTooth =
          valueNoise(x * 0.36, y * 0.36, sEdge) * 0.48 +
          hash2i(x, y, sEdge ^ 0x9e37) * 0.52;
        const eroded = clamp01((t - 0.1 + (edgeTooth - 0.5) * style.edgeRoughness) * style.edgeCrispness);
        alphaOut = clampByte(eroded * 255);
        if (alphaOut === 0) {
          buf[idx + 3] = 0;
          continue;
        }
      }

      // 3. Shading-aware pigment modulation (dark ink concentrates in shadows, paper tooth in lights)
      const r0 = buf[idx];
      const g0 = buf[idx + 1];
      const b0 = buf[idx + 2];
      const luma = (0.299 * r0 + 0.587 * g0 + 0.114 * b0) / 255;
      const shadeBias = clamp01((style.midLuma - luma) * 2.5 + 0.5); // 0 = lit, 1 = shadow

      const rawGrain =
        fine * style.fineStrength +
        tooth * style.toothStrength +
        stroke * style.strokeStrength;

      const cj = style.chromaJitter > 0 ? (hash2i(x, y, sChroma) - 0.5) * 2 * style.chromaJitter : 0;

      let r = r0;
      let g = g0;
      let b = b0;

      if (rawGrain < 0) {
        const amt = clamp01(-rawGrain * (1 + shadeBias * style.shadowBoost));
        r = r0 + (sr - r0) * amt + cj * 7;
        g = g0 + (sg - g0) * amt - cj * 3;
        b = b0 + (sb - b0) * amt - cj * 6;
      } else {
        const litBoost = 1 + (1 - shadeBias) * style.highlightBoost;
        const amt = clamp01(rawGrain * litBoost);
        r = r0 + (hr - r0) * amt + cj * 6;
        g = g0 + (hg - g0) * amt + cj * 4;
        b = b0 + (hb - b0) * amt - cj * 5;
      }

      buf[idx] = clampByte(r);
      buf[idx + 1] = clampByte(g);
      buf[idx + 2] = clampByte(b);
      buf[idx + 3] = alphaOut;
    }
  }
}

/* ---------------------------------------------------------------------------- SVG helpers */

const f = (n: number) => n.toFixed(1);

function wrapSvg(defs: string, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs}</defs>${body}</svg>`;
}

function linGrad(id: string, stops: readonly (readonly [number, string, number?])[], attrs = 'x1="0" y1="0" x2="0" y2="1"'): string {
  return `<linearGradient id="${id}" ${attrs}>${stops
    .map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`)
    .join("")}</linearGradient>`;
}

function radGrad(id: string, stops: readonly (readonly [number, string, number?])[], attrs = ""): string {
  return `<radialGradient id="${id}" ${attrs}>${stops
    .map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`)
    .join("")}</radialGradient>`;
}

function blurFilter(id: string, std: number): string {
  return `<filter id="${id}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${std}"/></filter>`;
}

/**
 * Builds an organic, hand-painted craggy mountain ridge path by subdividing control points and
 * adding deterministic multi-frequency rocky/brushed ridge variation (no smooth sine domes).
 */
function organicRidgePath(
  points: readonly (readonly [number, number])[],
  bottomY: number,
  seed: string,
  roughness = 4.2,
): string {
  if (points.length < 2) return "";
  const s = hashSeed(seed);
  const dense: [number, number][] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const steps = Math.max(3, Math.round(Math.abs(x1 - x0) / 14));
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      // Slight cosine interpolation with craggy mid-ridge perturbations
      const ease = t * t * (3 - 2 * t);
      const x = x0 + (x1 - x0) * t;
      const baseY = y0 + (y1 - y0) * ease;
      const n1 = (valueNoise(x * 0.035, 1.3, s) - 0.5) * 2 * roughness;
      const n2 = (valueNoise(x * 0.11, 4.7, s ^ 0x3c5a) - 0.5) * 2 * (roughness * 0.42);
      dense.push([x, baseY + n1 + n2]);
    }
  }
  const last = points[points.length - 1];
  dense.push([last[0], last[1]]);

  let d = `M ${f(dense[0][0])} ${f(bottomY)} L ${f(dense[0][0])} ${f(dense[0][1])}`;
  for (let i = 1; i < dense.length; i++) {
    d += ` L ${f(dense[i][0])} ${f(dense[i][1])}`;
  }
  d += ` L ${f(dense[dense.length - 1][0])} ${f(bottomY)} Z`;
  return d;
}

/** Builds a clustered organic leafy treeline/bush silhouette out of overlapping foliage puffs. */
function foliageCluster(puffs: readonly (readonly [number, number, number, number])[], baseY: number, fill: string, opacity = 1): string {
  const shapes = puffs
    .map(([cx, cy, rx, ry]) => `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}"/>`)
    .join("");
  const minX = Math.min(...puffs.map(([cx, , rx]) => cx - rx));
  const maxX = Math.max(...puffs.map(([cx, , rx]) => cx + rx));
  const topY = Math.max(...puffs.map(([, cy]) => cy));
  return `<g fill="${fill}" opacity="${opacity}">${shapes}<rect x="${f(minX + 4)}" y="${f(topY)}" width="${f(Math.max(4, maxX - minX - 8))}" height="${f(Math.max(4, baseY - topY))}"/></g>`;
}

/* ---------------------------------------------------------------------------- Scene 1: MEADOW */

interface MeadowPalette {
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  skyGlow: string;
  skyShadowTint: RGB;
  skyHighlightTint: RGB;
  cloudTop: string;
  cloudMid: string;
  cloudBelly: string;
  cloudShadowTint: RGB;
  cloudHighlightTint: RGB;
  farLit: string;
  farMid: string;
  farShadow: string;
  farBaseMist: string;
  farShadowTint: RGB;
  farHighlightTint: RGB;
  nearLit: string;
  nearMid: string;
  nearShadow: string;
  nearDeep: string;
  nearShadowTint: RGB;
  nearHighlightTint: RGB;
  treeDark: string;
  treeMid: string;
  treeLit: string;
  roofLit: string;
  roofShadow: string;
  wallLit: string;
  wallShadow: string;
  eaveShadow: string;
  windowFill: string;
  fieldTop: string;
  fieldMid: string;
  fieldBottom: string;
  fieldBandLit: string;
  fieldBandShade: string;
  fieldShadowTint: RGB;
  fieldHighlightTint: RGB;
}

const MEADOW_PALETTES: Record<"noon" | "morning" | "evening", MeadowPalette> = {
  noon: {
    // Rich azure top (white text >= 4.5:1) opening to a luminous pale-aqua glow right behind the hills
    skyTop: "#0e7bc0",
    skyMid: "#1e97d8",
    skyHorizon: "#79dff5",
    skyGlow: "#c2f4fc",
    skyShadowTint: [8, 96, 166],
    skyHighlightTint: [198, 245, 255],
    cloudTop: "#ffffff",
    cloudMid: "#f4fafe",
    cloudBelly: "#9fd6ee",
    cloudShadowTint: [82, 168, 214],
    cloudHighlightTint: [255, 255, 255],
    farLit: "#86b8ef",
    farMid: "#6297df",
    farShadow: "#4375c7",
    farBaseMist: "#9ecbf4",
    farShadowTint: [34, 74, 164],
    farHighlightTint: [188, 224, 255],
    nearLit: "#689fe8",
    nearMid: "#477cd2",
    nearShadow: "#2955ae",
    nearDeep: "#1e3e8a",
    nearShadowTint: [20, 48, 128],
    nearHighlightTint: [160, 204, 250],
    treeDark: "#123442",
    treeMid: "#1d4e5a",
    treeLit: "#2d6a70",
    roofLit: "#dd4d2e",
    roofShadow: "#a12c1a",
    wallLit: "#f3ebdb",
    wallShadow: "#c8b9a3",
    eaveShadow: "#8d7b68",
    windowFill: "#32211a",
    fieldTop: "#fad858",
    fieldMid: "#f5c73b",
    fieldBottom: "#ecae25",
    fieldBandLit: "#ffe98c",
    fieldBandShade: "#e1a122",
    fieldShadowTint: [206, 136, 16],
    fieldHighlightTint: [255, 248, 186],
  },
  morning: {
    skyTop: "#19638e",
    skyMid: "#2c84a8",
    skyHorizon: "#a8e1d8",
    skyGlow: "#fae8be",
    skyShadowTint: [16, 76, 118],
    skyHighlightTint: [224, 246, 242],
    cloudTop: "#fffaf0",
    cloudMid: "#f6ebde",
    cloudBelly: "#b6cfe0",
    cloudShadowTint: [110, 146, 188],
    cloudHighlightTint: [255, 252, 242],
    farLit: "#8eb0dc",
    farMid: "#6c8fc7",
    farShadow: "#4b69a8",
    farBaseMist: "#b8cfe8",
    farShadowTint: [44, 68, 138],
    farHighlightTint: [202, 222, 246],
    nearLit: "#789ad0",
    nearMid: "#5576b4",
    nearShadow: "#395492",
    nearDeep: "#293e75",
    nearShadowTint: [30, 50, 112],
    nearHighlightTint: [182, 206, 238],
    treeDark: "#193e4a",
    treeMid: "#295a63",
    treeLit: "#3a7375",
    roofLit: "#d96446",
    roofShadow: "#9f3d29",
    wallLit: "#f7f0e2",
    wallShadow: "#cdc0ae",
    eaveShadow: "#938574",
    windowFill: "#3d2c26",
    fieldTop: "#f6dc7e",
    fieldMid: "#ebc558",
    fieldBottom: "#daa93c",
    fieldBandLit: "#fceda8",
    fieldBandShade: "#cf9d39",
    fieldShadowTint: [174, 118, 30],
    fieldHighlightTint: [255, 248, 202],
  },
  evening: {
    skyTop: "#223469",
    skyMid: "#554984",
    skyHorizon: "#e48c6c",
    skyGlow: "#fac88a",
    skyShadowTint: [24, 34, 88],
    skyHighlightTint: [248, 200, 166],
    cloudTop: "#ffe5c6",
    cloudMid: "#f0b89e",
    cloudBelly: "#84689c",
    cloudShadowTint: [82, 56, 118],
    cloudHighlightTint: [255, 236, 204],
    farLit: "#8066a0",
    farMid: "#5a4884",
    farShadow: "#392d66",
    farBaseMist: "#a27da0",
    farShadowTint: [30, 22, 76],
    farHighlightTint: [208, 158, 178],
    nearLit: "#6a548f",
    nearMid: "#473770",
    nearShadow: "#2b2250",
    nearDeep: "#1d163b",
    nearShadowTint: [22, 16, 58],
    nearHighlightTint: [182, 136, 168],
    treeDark: "#151f33",
    treeMid: "#23344a",
    treeLit: "#33475e",
    roofLit: "#ca4a32",
    roofShadow: "#8a271b",
    wallLit: "#e5cbb6",
    wallShadow: "#a98f80",
    eaveShadow: "#6d5852",
    windowFill: "#ffd97d",
    fieldTop: "#e69e46",
    fieldMid: "#d18434",
    fieldBottom: "#b66526",
    fieldBandLit: "#f7be68",
    fieldBandShade: "#a25422",
    fieldShadowTint: [126, 54, 18],
    fieldHighlightTint: [254, 218, 140],
  },
};

function buildMeadowScene(time: "noon" | "morning" | "evening"): SceneJob {
  const p = MEADOW_PALETTES[time];
  const folder = time === "noon" ? "meadow" : `meadow-${time}`;

  // 1. SKY LAYER (rich cerulean upper sky opening into a luminous pale-aqua glow behind the hills)
  const skySvg = wrapSvg(
    [
      linGrad("sky-v", [
        [0, p.skyTop],
        [0.36, p.skyMid],
        [0.56, p.skyHorizon],
        [0.66, p.skyGlow],
        [0.76, p.skyHorizon],
        [1, p.skyHorizon],
      ]),
      radGrad(
        "sky-haze",
        [
          [0, p.skyGlow, 0.54],
          [0.55, p.skyHorizon, 0.2],
          [1, p.skyHorizon, 0],
        ],
        'cx="0.46" cy="0.6" r="0.58"',
      ),
    ].join(""),
    `<rect width="${W}" height="${H}" fill="url(#sky-v)"/>` +
      `<rect width="${W}" height="${H}" fill="url(#sky-haze)"/>`,
  );

  // 2. CLOUD LAYER (sculpted cumulus crown, cool shaded belly, smooth wind-swept pastel wisps)
  const cloudSvg = wrapSvg(
    [
      blurFilter("cloud-soft", 6.5),
      blurFilter("cloud-wisp", 4.5),
      linGrad("cloud-body", [
        [0, p.cloudTop],
        [0.62, p.cloudMid],
        [1, p.cloudBelly],
      ]),
      linGrad("cloud-under", [
        [0, p.cloudBelly, 0],
        [0.48, p.cloudBelly, 0.58],
        [1, p.cloudBelly, 0.94],
      ]),
    ].join(""),
    `<g filter="url(#cloud-soft)">` +
      // Flowing asymmetrical cumulus mass with smooth tail join (no pinch!)
      `<path d="M 272 132 C 258 116 266 90 294 82 C 308 68 336 62 362 68 C 388 50 434 52 460 72 C 488 70 518 76 544 76 C 570 74 596 68 622 62 C 600 80 568 96 530 110 C 498 124 456 138 408 146 C 360 154 316 158 290 152 C 276 149 274 140 272 132 Z" fill="url(#cloud-body)"/>` +
      // Bright sunlit cumulus billows
      `<ellipse cx="402" cy="84" rx="68" ry="23" transform="rotate(-4 402 84)" fill="${p.cloudTop}" opacity="0.98"/>` +
      `<ellipse cx="328" cy="100" rx="48" ry="22" transform="rotate(-10 328 100)" fill="${p.cloudTop}" opacity="0.96"/>` +
      `<ellipse cx="468" cy="90" rx="42" ry="17" transform="rotate(-4 468 90)" fill="${p.cloudTop}" opacity="0.93"/>` +
      `<ellipse cx="294" cy="116" rx="28" ry="14" transform="rotate(-8 294 116)" fill="${p.cloudMid}" opacity="0.9"/>` +
      // Grounded shaded belly underneath
      `<path d="M 276 132 C 322 135 374 128 424 116 C 468 106 504 98 532 94 C 504 120 460 138 406 148 C 356 156 308 158 284 148 Z" fill="url(#cloud-under)" opacity="0.72"/>` +
      `</g>` +
      // Feathered dry-brush wisps stretching to the right and drifting on the left
      `<g filter="url(#cloud-wisp)" opacity="0.82">` +
      `<path d="M 526 88 C 562 80 598 70 634 60 C 608 78 576 92 538 104 Z" fill="${p.cloudMid}"/>` +
      `<ellipse cx="642" cy="56" rx="18" ry="4.5" transform="rotate(-14 642 56)" fill="${p.cloudTop}" opacity="0.62"/>` +
      `<ellipse cx="266" cy="105" rx="16" ry="6" transform="rotate(-16 266 105)" fill="${p.cloudMid}" opacity="0.72"/>` +
      `<ellipse cx="258" cy="127" rx="14" ry="5" transform="rotate(-6 258 127)" fill="${p.cloudBelly}" opacity="0.58"/>` +
      `</g>`,
  );

  // 3. FAR HILLS LAYER (asymmetrical natural alpine silhouette: broad left hill, airy saddle, wide central massif, distant right pass!)
  const farSil = organicRidgePath(
    [
      [-16, 344],
      [40, 326],
      [104, 304],
      [166, 294],
      [224, 314],
      [286, 336],
      [348, 346],
      [414, 322],
      [474, 296],
      [536, 288],
      [598, 298],
      [662, 318],
      [726, 332],
      [796, 316],
      [868, 298],
      [936, 288],
      [996, 294],
      [1040, 286],
    ],
    442,
    `${folder}-far-sil`,
    4.4,
  );

  const farHillsSvg = wrapSvg(
    [
      blurFilter("far-edge", 1.15),
      blurFilter("far-facet-soft", 5.5),
      `<clipPath id="far-clip"><path d="${farSil}"/></clipPath>`,
      linGrad("far-lit", [
        [0, p.farLit],
        [0.58, p.farMid],
        [1, p.farBaseMist],
      ]),
      linGrad("far-shade", [
        [0, p.farShadow],
        [0.64, p.farMid],
        [1, p.farBaseMist],
      ]),
      linGrad("far-mist", [
        [0, p.farBaseMist, 0],
        [1, p.farBaseMist, 0.64],
      ]),
    ].join(""),
    `<g filter="url(#far-edge)">` +
      `<g clip-path="url(#far-clip)">` +
      `<path d="${farSil}" fill="url(#far-lit)"/>` +
      `<g filter="url(#far-facet-soft)">` +
      // Organic curved mountain spines separating bright lit left flanks & deep cobalt right flanks
      `<path d="M 166 290 C 190 322 214 362 242 444 L 352 444 L 322 338 C 266 322 214 300 166 290 Z" fill="url(#far-shade)" opacity="0.82"/>` +
      `<path d="M 536 284 C 562 318 592 362 624 444 L 732 444 L 696 322 C 642 308 588 292 536 284 Z" fill="url(#far-shade)" opacity="0.84"/>` +
      `<path d="M 936 284 C 962 318 986 362 1012 444 L 1044 444 L 1044 286 C 1004 286 968 286 936 284 Z" fill="url(#far-shade)" opacity="0.78"/>` +
      // Sunlit left-facing ridges catching high sky light
      `<path d="M 28 328 C 82 310 128 298 166 292 C 148 332 130 374 114 428 L 8 428 Z" fill="${p.farLit}" opacity="0.82"/>` +
      `<path d="M 384 334 C 436 312 486 294 536 286 C 516 326 496 372 478 428 L 354 428 Z" fill="${p.farLit}" opacity="0.8"/>` +
      `<path d="M 768 322 C 828 306 884 292 936 286 C 918 326 898 372 880 428 L 748 428 Z" fill="${p.farLit}" opacity="0.78"/>` +
      // Subtle rocky shadow hollows on sunlit flanks
      `<path d="M 460 302 C 476 332 490 368 504 422 L 534 422 C 518 368 504 328 486 294 Z" fill="${p.farShadow}" opacity="0.32"/>` +
      `<path d="M 852 302 C 870 332 884 368 898 422 L 924 422 C 910 368 894 328 878 296 Z" fill="${p.farShadow}" opacity="0.28"/>` +
      `</g>` +
      `<rect x="0" y="362" width="${W}" height="84" fill="url(#far-mist)"/>` +
      `</g></g>`,
  );

  // 4. NEAR HILLS (offset asymmetrical peaks + lush leafy treeline clusters + grounded red-roofed cottages)
  const nearSil = organicRidgePath(
    [
      [-16, 370],
      [34, 348],
      [88, 330],
      [142, 344],
      [204, 368],
      [274, 378],
      [344, 364],
      [414, 340],
      [468, 332],
      [524, 348],
      [584, 360],
      [648, 342],
      [704, 334],
      [764, 354],
      [832, 360],
      [898, 338],
      [964, 324],
      [1014, 332],
      [1040, 328],
    ],
    448,
    `${folder}-near-sil`,
    3.8,
  );

  const nearHillsSvg = wrapSvg(
    [
      blurFilter("near-edge", 1.05),
      blurFilter("near-facet-soft", 4.5),
      blurFilter("house-edge", 0.5),
      `<clipPath id="near-clip"><path d="${nearSil}"/></clipPath>`,
      linGrad("near-lit", [
        [0, p.nearLit],
        [0.54, p.nearMid],
        [1, p.nearShadow],
      ]),
      linGrad("near-shade", [
        [0, p.nearDeep],
        [0.56, p.nearShadow],
        [1, p.nearMid],
      ]),
    ].join(""),
    `<g filter="url(#near-edge)">` +
      `<g clip-path="url(#near-clip)">` +
      `<path d="${nearSil}" fill="url(#near-lit)"/>` +
      `<g filter="url(#near-facet-soft)">` +
      // Sculpted deep cobalt shadow sides
      `<path d="M 88 328 C 110 356 138 390 174 446 L 284 446 L 246 374 C 194 360 138 338 88 328 Z" fill="url(#near-shade)" opacity="0.88"/>` +
      `<path d="M 468 330 C 492 358 520 392 554 446 L 626 446 L 592 358 C 548 348 506 336 468 330 Z" fill="url(#near-shade)" opacity="0.84"/>` +
      `<path d="M 704 332 C 728 360 756 394 788 446 L 866 446 L 832 358 C 788 348 744 338 704 332 Z" fill="url(#near-shade)" opacity="0.85"/>` +
      `<path d="M 964 322 C 986 352 1008 390 1032 446 L 1044 446 L 1044 328 C 1016 326 988 324 964 322 Z" fill="url(#near-shade)" opacity="0.84"/>` +
      // Bright sunlit left-facing shoulders for rich contrast
      `<path d="M -16 370 C 26 350 58 338 88 330 C 70 364 52 398 36 444 L -16 444 Z" fill="${p.nearLit}" opacity="0.84"/>` +
      `<path d="M 326 366 C 382 350 428 336 468 330 C 450 366 432 402 414 444 L 302 444 Z" fill="${p.nearLit}" opacity="0.82"/>` +
      `<path d="M 616 352 C 656 340 682 336 704 332 C 688 366 670 402 652 444 L 594 444 Z" fill="${p.nearLit}" opacity="0.8"/>` +
      `<path d="M 862 350 C 904 336 936 328 964 322 C 948 358 932 396 916 444 L 844 444 Z" fill="${p.nearLit}" opacity="0.82"/>` +
      // Dark crest-edge shadow creases
      `<path d="M 106 336 C 148 350 186 366 226 380 C 186 372 146 358 108 346 Z" fill="${p.nearDeep}" opacity="0.48"/>` +
      `<path d="M 722 338 C 756 352 786 364 818 372 C 782 368 750 356 720 346 Z" fill="${p.nearDeep}" opacity="0.44"/>` +
      // Subtle sunlit periwinkle rim highlight catching upper-left crests
      `<path d="M -12 370 C 26 350 58 338 88 330 M 326 364 C 382 348 428 336 468 332 M 614 350 C 656 338 682 336 704 334 M 860 348 C 904 336 936 328 964 324" fill="none" stroke="${p.farLit}" stroke-width="3.2" opacity="0.58"/>` +
      `</g></g>` +
      // Lush scalloped leafy tree clusters behind the left cottages (organic foliage puffs, not smooth arc!)
      foliageCluster(
        [
          [4, 418, 22, 22],
          [26, 404, 24, 24],
          [50, 394, 26, 25],
          [74, 388, 28, 26],
          [98, 394, 24, 24],
          [118, 406, 22, 22],
          [136, 418, 19, 19],
          [152, 429, 15, 14],
        ],
        444,
        p.treeDark,
      ) +
      foliageCluster(
        [
          [20, 410, 18, 18],
          [44, 399, 20, 19],
          [70, 394, 22, 20],
          [92, 400, 18, 18],
          [112, 412, 16, 16],
        ],
        440,
        p.treeMid,
        0.78,
      ) +
      foliageCluster(
        [
          [50, 395, 13, 10],
          [72, 390, 15, 11],
          [92, 397, 11, 9],
        ],
        412,
        p.treeLit,
        0.65,
      ) +
      // Right-side scalloped wooded hedgerow behind meadow edge
      foliageCluster(
        [
          [836, 430, 18, 16],
          [858, 422, 20, 19],
          [882, 414, 23, 21],
          [908, 408, 25, 22],
          [934, 414, 22, 20],
          [958, 406, 24, 22],
          [986, 408, 24, 22],
          [1014, 412, 24, 22],
        ],
        444,
        p.treeDark,
      ) +
      foliageCluster(
        [
          [880, 418, 17, 15],
          [906, 412, 18, 16],
          [956, 410, 17, 15],
          [984, 412, 17, 15],
        ],
        440,
        p.treeMid,
        0.74,
      ) +
      // Distant mid-horizon hedgerow tufts
      foliageCluster(
        [
          [242, 433, 14, 11],
          [262, 429, 16, 13],
          [282, 433, 14, 11],
          [704, 432, 15, 12],
          [726, 428, 17, 13],
          [748, 433, 14, 11],
        ],
        442,
        p.treeDark,
        0.88,
      ) +
      `</g>` +
      // Small red-roofed storybook farm cottages tucked gracefully on the left horizon
      `<g filter="url(#house-edge)">` +
      // Left adjoining low barn
      `<polygon points="2,420 50,419 53,440 2,440" fill="${p.wallShadow}"/>` +
      `<polygon points="2,419 51,419 52,423 2,423" fill="${p.eaveShadow}" opacity="0.72"/>` +
      `<polygon points="-4,421 48,420 42,404 -6,405" fill="${p.roofLit}"/>` +
      `<polygon points="42,404 48,420 58,420 51,405" fill="${p.roofShadow}"/>` +
      `<path d="M 6 409 L 44 409 M 3 415 L 46 415" stroke="${p.roofShadow}" stroke-width="1" opacity="0.46"/>` +
      `<rect x="13" y="427" width="8" height="12" rx="1" fill="${p.windowFill}"/>` +
      `<rect x="31" y="427" width="6.5" height="6.5" rx="1" fill="${p.windowFill}"/>` +
      // Main cream plaster gable cottage beside it
      `<polygon points="48,420 73,399 98,420 98,440 48,440" fill="${p.wallLit}"/>` +
      `<polygon points="88,420 113,420 113,440 88,440" fill="${p.wallShadow}"/>` +
      `<polygon points="48,420 73,402 98,420 98,424 73,406 48,424" fill="${p.eaveShadow}" opacity="0.68"/>` +
      `<rect x="90" y="392" width="5.5" height="12" fill="${p.wallShadow}"/>` +
      `<rect x="89" y="391" width="7.5" height="2.5" fill="${p.roofShadow}"/>` +
      `<polygon points="73,397 99,397 118,420 97,420" fill="${p.roofLit}"/>` +
      `<path d="M 80 405 L 105 405 M 88 412 L 112 412" stroke="${p.roofShadow}" stroke-width="1" opacity="0.44"/>` +
      `<polygon points="44,422 73,396 102,422 98,425 73,403 48,425" fill="${p.roofShadow}"/>` +
      `<rect x="64" y="427" width="7.5" height="12.5" rx="1.2" fill="${p.windowFill}"/>` +
      `<rect x="78" y="426" width="6" height="6.5" rx="1" fill="${p.windowFill}"/>` +
      `<rect x="70" y="411" width="5.5" height="5.5" rx="1" fill="${p.windowFill}"/>` +
      // Tiny distant right-side red-roofed garden shed near right treeline
      `<polygon points="870,428 892,428 892,440 870,440" fill="${p.wallLit}"/>` +
      `<polygon points="886,428 900,428 900,440 886,440" fill="${p.wallShadow}"/>` +
      `<polygon points="866,429 881,419 896,429" fill="${p.roofShadow}"/>` +
      `<polygon points="881,419 894,419 904,429 893,429" fill="${p.roofLit}"/>` +
      `<rect x="878" y="433" width="4" height="6" fill="${p.windowFill}"/>` +
      `</g>`,
  );

  // 5. LUMINOUS GOLDEN YELLOW MEADOW FIELD LAYER (organic grass-brushed horizon + sunlit warmth + subtle contact shadow)
  const fieldSil = organicRidgePath(
    [
      [-16, 434],
      [90, 432],
      [210, 433],
      [340, 431],
      [480, 432],
      [620, 430],
      [760, 432],
      [900, 431],
      [1040, 429],
    ],
    650,
    `${folder}-field-sil`,
    1.35,
  );
  const fieldSvg = wrapSvg(
    [
      blurFilter("field-edge", 0.85),
      blurFilter("field-patch-soft", 20),
      `<clipPath id="field-clip"><path d="${fieldSil}"/></clipPath>`,
      linGrad("field-base", [
        [0, p.fieldTop],
        [0.46, p.fieldMid],
        [1, p.fieldBottom],
      ]),
      radGrad(
        "field-glow-l",
        [
          [0, p.fieldBandLit, 0.44],
          [0.6, p.fieldBandLit, 0.14],
          [1, p.fieldBandLit, 0],
        ],
        'cx="0.2" cy="0.34" r="0.46"',
      ),
      radGrad(
        "field-glow-r",
        [
          [0, p.fieldBandLit, 0.38],
          [0.6, p.fieldBandLit, 0.12],
          [1, p.fieldBandLit, 0],
        ],
        'cx="0.82" cy="0.42" r="0.44"',
      ),
    ].join(""),
    `<g filter="url(#field-edge)"><g clip-path="url(#field-clip)">` +
      `<path d="${fieldSil}" fill="url(#field-base)"/>` +
      `<rect x="0" y="428" width="${W}" height="214" fill="url(#field-glow-l)"/>` +
      `<rect x="0" y="428" width="${W}" height="214" fill="url(#field-glow-r)"/>` +
      // Gentle wind-swept sunlit & warm ochre meadow swells
      `<g filter="url(#field-patch-soft)" opacity="0.24">` +
      `<path d="M -20 486 C 180 468 420 502 680 480 C 840 466 960 478 1044 470 L 1044 508 C 860 518 620 534 320 516 C 140 506 40 514 -20 510 Z" fill="${p.fieldBandLit}"/>` +
      `<ellipse cx="520" cy="604" rx="480" ry="74" fill="${p.fieldBandShade}"/>` +
      `</g>` +
      // Subtle grounded contact shadow right along the treeline & cottage base
      `<ellipse cx="74" cy="435" rx="86" ry="4.5" fill="${p.fieldBandShade}" opacity="0.46"/>` +
      `<ellipse cx="928" cy="434" rx="92" ry="4" fill="${p.fieldBandShade}" opacity="0.4"/>` +
      // Warm sunlit rim along open meadow crest
      `<path d="M 164 433 C 340 434 520 431 820 432" fill="none" stroke="${p.fieldBandLit}" stroke-width="2.8" opacity="0.58"/>` +
      `</g></g>`,
  );

  // Dynamic slope-following pencil angles aligned with the asymmetrical peaks
  const farHillAngle = (x: number) => {
    if (x < 166) return -0.42;
    if (x < 348) return 0.48;
    if (x < 536) return -0.4;
    if (x < 726) return 0.46;
    if (x < 936) return -0.38;
    return 0.45;
  };
  const nearHillAngle = (x: number) => {
    if (x < 88) return -0.46;
    if (x < 274) return 0.52;
    if (x < 468) return -0.42;
    if (x < 584) return 0.48;
    if (x < 704) return -0.4;
    if (x < 832) return 0.48;
    if (x < 964) return -0.42;
    return 0.46;
  };

  return {
    folder,
    layers: [
      {
        name: "sky",
        svg: skySvg,
        qualityOffset: -4,
        grain: {
          seed: `${folder}-sky`,
          shadowTint: p.skyShadowTint,
          highlightTint: p.skyHighlightTint,
          fineStrength: 0.36,
          toothStrength: 0.06,
          strokeStrength: 0.04,
          strokeStretch: 3.5,
          strokeAngle: -0.08,
          shadowBoost: 0.42,
          highlightBoost: 0.3,
          midLuma: 0.58,
          edgeRoughness: 0,
          edgeCrispness: 1,
          chromaJitter: 0.09,
          grainMaxY: 468,
        },
      },
      {
        name: "cloud",
        svg: cloudSvg,
        qualityOffset: 0,
        grain: {
          seed: `${folder}-cloud`,
          shadowTint: p.cloudShadowTint,
          highlightTint: p.cloudHighlightTint,
          fineStrength: 0.22,
          toothStrength: 0.08,
          strokeStrength: 0.08,
          strokeStretch: 3.4,
          strokeAngle: -0.15,
          shadowBoost: 0.85,
          highlightBoost: 0.2,
          midLuma: 0.89,
          edgeRoughness: 0.94,
          edgeCrispness: 1.52,
          chromaJitter: 0.04,
        },
      },
      {
        name: "far-hills",
        svg: farHillsSvg,
        grain: {
          seed: `${folder}-far-hills`,
          shadowTint: p.farShadowTint,
          highlightTint: p.farHighlightTint,
          fineStrength: 0.38,
          toothStrength: 0.08,
          strokeStrength: 0.16,
          strokeStretch: 5.0,
          strokeAngle: farHillAngle,
          shadowBoost: 0.72,
          highlightBoost: 0.38,
          midLuma: 0.54,
          edgeRoughness: 0.58,
          edgeCrispness: 2.35,
          chromaJitter: 0.08,
        },
      },
      {
        name: "near-hills",
        svg: nearHillsSvg,
        qualityOffset: 4,
        grain: {
          seed: `${folder}-near-hills`,
          shadowTint: p.nearShadowTint,
          highlightTint: p.nearHighlightTint,
          fineStrength: 0.4,
          toothStrength: 0.09,
          strokeStrength: 0.18,
          strokeStretch: 4.8,
          strokeAngle: nearHillAngle,
          shadowBoost: 0.75,
          highlightBoost: 0.36,
          midLuma: 0.48,
          edgeRoughness: 0.5,
          edgeCrispness: 2.45,
          chromaJitter: 0.08,
        },
      },
      {
        name: "field",
        svg: fieldSvg,
        qualityOffset: 2,
        grain: {
          seed: `${folder}-field`,
          shadowTint: p.fieldShadowTint,
          highlightTint: p.fieldHighlightTint,
          fineStrength: 0.28,
          toothStrength: 0.06,
          strokeStrength: 0.11,
          strokeStretch: 7.0,
          strokeAngle: -0.02,
          shadowBoost: 0.52,
          highlightBoost: 0.4,
          midLuma: 0.76,
          edgeRoughness: 0.42,
          edgeCrispness: 2.7,
          chromaJitter: 0.06,
        },
      },
    ],
  };
}

/* ---------------------------------------------------------------------------- Scene 2: COAST */

/** Builds an organic, hand-painted irregular jagged foliage contour polygon. */
function organicBlobPath(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  seed: string,
  lobes = 16,
  jitter = 0.24,
): string {
  const s = hashSeed(seed);
  const pts: [number, number][] = [];
  for (let i = 0; i < lobes; i++) {
    const ang = (i / lobes) * Math.PI * 2;
    const n1 = (hash2i(i, 1, s) - 0.5) * 2 * jitter;
    const n2 = Math.sin(ang * 3 + hash2i(1, 2, s) * 6) * (jitter * 0.45);
    const rScale = 1 + n1 + n2;
    pts.push([cx + Math.cos(ang) * rx * rScale, cy + Math.sin(ang) * ry * rScale]);
  }
  let d = `M ${f((pts[pts.length - 1][0] + pts[0][0]) * 0.5)} ${f((pts[pts.length - 1][1] + pts[0][1]) * 0.5)}`;
  for (let i = 0; i < pts.length; i++) {
    const curr = pts[i];
    const next = pts[(i + 1) % pts.length];
    d += ` Q ${f(curr[0])} ${f(curr[1])} ${f((curr[0] + next[0]) * 0.5)} ${f((curr[1] + next[1]) * 0.5)}`;
  }
  return `${d} Z`;
}

/** Green coast over blue water: azure sky, wispy horizon clouds, turquoise cove with lacy surf, terraced organic green headland. */
function buildCoastScene(): SceneJob {
  const skySvg = wrapSvg(
    [
      linGrad("c-sky", [
        [0, "#0b8bc4"],
        [0.44, "#18a8dc"],
        [0.64, "#6adbf2"],
        [1, "#8ee8f7"],
      ]),
    ].join(""),
    `<rect width="${W}" height="${H}" fill="url(#c-sky)"/>`,
  );

  const cloudSvg = wrapSvg(
    [blurFilter("cc-soft", 5.5), blurFilter("cc-wisp", 3.2)].join(""),
    `<g filter="url(#cc-soft)">` +
      `<path d="M 40 284 C 72 258 118 244 166 254 C 194 240 242 246 266 270 C 294 270 318 282 328 298 L 28 298 Z" fill="#ffffff" opacity="0.96"/>` +
      `<path d="M 38 286 C 102 280 184 278 264 282 C 292 284 314 290 324 298 L 28 298 Z" fill="#b4e8f7" opacity="0.72"/>` +
      `<path d="M 390 294 C 422 276 468 272 502 286 C 528 282 558 286 572 298 L 376 298 Z" fill="#f5fcff" opacity="0.9"/>` +
      `<path d="M 468 214 C 534 198 612 184 712 172 C 776 164 844 148 924 134 C 892 162 820 182 728 196 C 632 208 548 218 468 214 Z" fill="#ffffff" opacity="0.92"/>` +
      `<path d="M 218 228 C 282 214 358 206 444 198 C 408 214 338 224 252 232 Z" fill="#f2fbff" opacity="0.86"/>` +
      `</g>` +
      `<g filter="url(#cc-wisp)" opacity="0.8">` +
      `<ellipse cx="146" cy="182" rx="48" ry="8" transform="rotate(-3 146 182)" fill="#ffffff"/>` +
      `<ellipse cx="86" cy="148" rx="32" ry="6" transform="rotate(-2 86 148)" fill="#eefaff"/>` +
      `<ellipse cx="660" cy="196" rx="72" ry="7" transform="rotate(-6 660 196)" fill="#ffffff" opacity="0.8"/>` +
      `</g>`,
  );

  // Turquoise sea + sunlit shimmer + curved sandy beach cove + delicate lacy surf ribbons
  const waterSvg = wrapSvg(
    [
      blurFilter("cw-edge", 1.1),
      blurFilter("cw-foam", 1.4),
      blurFilter("cw-glow", 16),
      linGrad("c-sea", [
        [0, "#0896be"],
        [0.45, "#0885ae"],
        [1, "#066c94"],
      ]),
      linGrad(
        "c-sand",
        [
          [0, "#f2d69b"],
          [0.55, "#e6be7b"],
          [1, "#cfa061"],
        ],
        'x1="0" y1="0" x2="1" y2="1"',
      ),
    ].join(""),
    `<g filter="url(#cw-edge)">` +
      `<rect x="-10" y="294" width="${W + 20}" height="356" fill="url(#c-sea)"/>` +
      `<g filter="url(#cw-glow)" opacity="0.42">` +
      `<ellipse cx="290" cy="346" rx="240" ry="38" fill="#5ce0f0"/>` +
      `<ellipse cx="180" cy="456" rx="230" ry="52" fill="#2cc2db"/>` +
      `</g>` +
      `<path d="M 16 301 L 420 301 M 54 316 L 310 316 M 110 338 L 490 338 M 24 374 L 270 374 M 156 418 L 380 418" stroke="#7feaf7" stroke-width="2" stroke-linecap="round" opacity="0.38"/>` +
      // Curved golden-sand beach cove along the right bay
      `<path d="M 556 320 C 602 324 636 336 654 358 C 668 378 634 402 608 424 C 584 446 576 476 626 502 C 674 526 764 532 856 534 L 1036 534 L 1036 318 Z" fill="url(#c-sand)"/>` +
      `<path d="M 556 320 C 602 324 636 336 654 358 C 668 378 634 402 608 424 C 584 446 576 476 626 502" fill="none" stroke="#c49456" stroke-width="9" opacity="0.48"/>` +
      `</g>` +
      // Delicate lacy curling shoreline surf & gentle offshore sea-foam arcs (NOT chunky bars!)
      `<g filter="url(#cw-foam)">` +
      `<path d="M 534 320 C 594 323 636 337 653 360 C 664 378 625 402 596 426 C 570 448 564 478 624 504" fill="none" stroke="#f8feff" stroke-width="6.5" stroke-linecap="round" opacity="0.94"/>` +
      `<path d="M 516 329 C 568 331 612 344 624 362 C 600 356 562 342 512 336 Z" fill="#e6fbff" opacity="0.72"/>` +
      `<path d="M 512 426 C 546 418 574 410 604 404 C 586 418 558 430 520 434 Z" fill="#eefcff" opacity="0.8"/>` +
      `<path d="M 484 468 C 524 462 556 460 584 466 C 556 474 522 476 484 472 Z" fill="#e6fbff" opacity="0.72"/>` +
      `<path d="M 452 494 C 498 489 544 489 586 498 C 544 504 496 504 452 498 Z" fill="#f0fdff" opacity="0.78"/>` +
      `<path d="M 116 456 C 134 451 152 452 162 458 C 146 462 128 461 116 456 Z" fill="#ffffff" opacity="0.64"/>` +
      `</g>`,
  );

  // Organic craggy terraced green coastal headland (NO geometric circles!)
  const headlandSil = organicRidgePath(
    [
      [-16, 514],
      [68, 502],
      [158, 492],
      [254, 498],
      [352, 516],
      [448, 510],
      [538, 488],
      [626, 456],
      [708, 434],
      [774, 396],
      [804, 326],
      [842, 266],
      [902, 224],
      [974, 190],
      [1040, 162],
    ],
    656,
    "coast-headland-sil",
    6.2,
  );

  const terraceA = organicRidgePath(
    [
      [-16, 558],
      [96, 542],
      [220, 548],
      [358, 556],
      [496, 536],
      [626, 496],
      [744, 464],
      [838, 412],
      [888, 344],
      [956, 286],
      [1040, 246],
    ],
    656,
    "coast-terrace-a",
    7.5,
  );

  const terraceB = organicRidgePath(
    [
      [-16, 594],
      [124, 586],
      [284, 594],
      [448, 582],
      [612, 554],
      [764, 520],
      [888, 462],
      [966, 396],
      [1040, 354],
    ],
    656,
    "coast-terrace-b",
    7.0,
  );

  const terraceC = organicRidgePath(
    [
      [-16, 620],
      [164, 616],
      [348, 624],
      [536, 612],
      [718, 592],
      [874, 556],
      [1040, 512],
    ],
    656,
    "coast-terrace-c",
    5.8,
  );

  const headlandSvg = wrapSvg(
    [
      blurFilter("ch-edge", 1.25),
      blurFilter("ch-soft", 2.2),
      `<clipPath id="ch-clip"><path d="${headlandSil}"/></clipPath>`,
      linGrad("ch-lit-grad", [
        [0, "#c8e442"],
        [0.5, "#a6cf2c"],
        [1, "#7eaa1d"],
      ]),
      linGrad("ch-mid-grad", [
        [0, "#75a620"],
        [0.5, "#568a1a"],
        [1, "#3f6e16"],
      ]),
    ].join(""),
    `<g filter="url(#ch-edge)"><g clip-path="url(#ch-clip)">` +
      `<path d="${headlandSil}" fill="url(#ch-lit-grad)"/>` +
      `<g filter="url(#ch-soft)">` +
      // Irregular gouache terrace shelves descending the coastal hillside!
      `<path d="${terraceA}" fill="url(#ch-mid-grad)" opacity="0.92"/>` +
      `<path d="${terraceB}" fill="#3e7216" opacity="0.88"/>` +
      `<path d="${terraceC}" fill="#264e12" opacity="0.85"/>` +
      // Sunlit organic chartreuse brush patches along terraced ridge tops
      `<path d="${organicBlobPath(930, 232, 86, 22, "cb1", 14, 0.28)}" fill="#d6ed52" opacity="0.82"/>` +
      `<path d="${organicBlobPath(864, 306, 72, 22, "cb2", 14, 0.28)}" fill="#c8e43e" opacity="0.78"/>` +
      `<path d="${organicBlobPath(826, 386, 84, 24, "cb3", 14, 0.26)}" fill="#b8db34" opacity="0.78"/>` +
      `<path d="${organicBlobPath(676, 474, 92, 22, "cb4", 14, 0.28)}" fill="#c4e23e" opacity="0.76"/>` +
      `<path d="${organicBlobPath(210, 524, 148, 22, "cb5", 16, 0.24)}" fill="#cce646" opacity="0.74"/>` +
      `<path d="${organicBlobPath(512, 536, 132, 20, "cb6", 16, 0.26)}" fill="#aed62e" opacity="0.7"/>` +
      // Darker organic shadow undercuts beneath foliage ledges
      `<path d="${organicBlobPath(892, 344, 76, 22, "cs1", 14, 0.3)}" fill="#325f14" opacity="0.65"/>` +
      `<path d="${organicBlobPath(778, 434, 88, 24, "cs2", 14, 0.3)}" fill="#2e5812" opacity="0.62"/>` +
      `<path d="${organicBlobPath(960, 444, 94, 28, "cs3", 14, 0.28)}" fill="#234810" opacity="0.68"/>` +
      `</g></g></g>`,
  );

  return {
    folder: "coast",
    layers: [
      {
        name: "sky",
        svg: skySvg,
        qualityOffset: -6,
        grain: {
          seed: "coast-sky",
          shadowTint: [6, 108, 168],
          highlightTint: [188, 244, 255],
          fineStrength: 0.32,
          toothStrength: 0.05,
          strokeStrength: 0.04,
          strokeStretch: 4,
          strokeAngle: -0.05,
          shadowBoost: 0.4,
          highlightBoost: 0.3,
          midLuma: 0.56,
          edgeRoughness: 0,
          edgeCrispness: 1,
          chromaJitter: 0.07,
          grainMaxY: 318,
        },
      },
      {
        name: "cloud",
        svg: cloudSvg,
        grain: {
          seed: "coast-cloud",
          shadowTint: [112, 198, 228],
          highlightTint: [255, 255, 255],
          fineStrength: 0.2,
          toothStrength: 0.06,
          strokeStrength: 0.08,
          strokeStretch: 5.5,
          strokeAngle: -0.1,
          shadowBoost: 0.7,
          highlightBoost: 0.2,
          midLuma: 0.9,
          edgeRoughness: 0.92,
          edgeCrispness: 1.55,
          chromaJitter: 0.03,
        },
      },
      {
        name: "water",
        svg: waterSvg,
        qualityOffset: 0,
        grain: {
          seed: "coast-water",
          shadowTint: [4, 82, 124],
          highlightTint: [176, 244, 252],
          fineStrength: 0.3,
          toothStrength: 0.06,
          strokeStrength: 0.13,
          strokeStretch: 7.5,
          strokeAngle: 0,
          shadowBoost: 0.55,
          highlightBoost: 0.4,
          midLuma: 0.55,
          edgeRoughness: 0.35,
          edgeCrispness: 2.8,
          chromaJitter: 0.06,
        },
      },
      {
        name: "headland",
        svg: headlandSvg,
        qualityOffset: 4,
        grain: {
          seed: "coast-headland",
          shadowTint: [26, 68, 12],
          highlightTint: [228, 246, 114],
          fineStrength: 0.36,
          toothStrength: 0.1,
          strokeStrength: 0.18,
          strokeStretch: 4.2,
          strokeAngle: -0.32,
          shadowBoost: 0.7,
          highlightBoost: 0.42,
          midLuma: 0.52,
          edgeRoughness: 0.65,
          edgeCrispness: 2.2,
          chromaJitter: 0.09,
        },
      },
    ],
  };
}

/* ---------------------------------------------------------------------------- Scene 3: FLOWERS */

type Pt = readonly [number, number];

/** Point on a cubic Bezier segment at `t`. */
function cubicAt(a: Pt, b: Pt, c: Pt, d: Pt, t: number): Pt {
  const u = 1 - t;
  return [
    u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0],
    u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1],
  ];
}

/** Round hill: the crown sits right of center and every terrace bows around it. */
const HILL_CX = 566;
const HILL_TOPS = [226, 268, 300, 338, 380, 434, 492, 566, 700] as const;
const HILL_BOWS = [70, 100, 124, 142, 150, 150, 138, 116, 90] as const;

function terraceY(index: number, x: number): number {
  const u = (x - HILL_CX) / 500;
  return HILL_TOPS[index] + HILL_BOWS[index] * u * u;
}

function terraceLine(index: number, dy = 0): string {
  let d = "";
  for (let x = -24; x <= W + 24; x += 16) {
    d += `${d ? " L" : "M"} ${f(x)} ${f(terraceY(index, x) + dy)}`;
  }
  return d;
}

function terraceBand(index: number): string {
  let d = terraceLine(index);
  for (let x = W + 24; x >= -24; x -= 16) {
    d += ` L ${f(x)} ${f(terraceY(index + 1, x) + 2)}`;
  }
  return `${d} Z`;
}

/** Near things are larger: 0 at the crown, 1 at the foot of the hill. */
function hillScale(y: number): number {
  return 0.46 + clamp01((y - 230) / 400) * 1.15;
}

/** Rows of lavender bushes: a sage mound under a fan of violet spikes. */
function lavenderRows(index: number, seed: string): string {
  const s = hashSeed(seed);
  const out: string[] = [];
  const mid = (terraceY(index, HILL_CX) + terraceY(index + 1, HILL_CX)) / 2;
  const gap = 15.5 * hillScale(mid);
  const rows = Math.max(1, Math.round((terraceY(index + 1, HILL_CX) - terraceY(index, HILL_CX) - 6) / (gap * 0.78)));
  for (let r = 0; r < rows; r++) {
    let furrow = "";
    for (let fx = -24; fx <= W + 24; fx += 16) {
      const top = terraceY(index, fx);
      const fy = top + ((r + 0.86) / rows) * (terraceY(index + 1, fx) - top) - 1;
      furrow += `${furrow ? " L" : "M"} ${f(fx)} ${f(fy)}`;
    }
    out.push(`<path d="${furrow}" stroke="#43307a" stroke-width="${f(gap * 0.22)}" fill="none" opacity="0.62"/>`);
    let x = -20 + (r % 2) * gap * 0.5;
    for (let i = 0; x < W + 30; i++) {
      const top = terraceY(index, x);
      const y = top + ((r + 0.86) / rows) * (terraceY(index + 1, x) - top) - 3;
      const k = hillScale(y) * (0.88 + hash2i(i, r, s) * 0.26);
      out.push(`<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(8.4 * k)}" ry="${f(3.6 * k)}" fill="#55785f"/>`);
      let spikes = "";
      let tips = "";
      for (let j = -3; j <= 3; j++) {
        const h = (13 - Math.abs(j) * 1.7 + hash2i(i * 7 + j + 9, r, s) * 3) * k;
        const bx = x + j * 1.7 * k;
        const tx = x + j * 3.1 * k;
        spikes += `M ${f(bx)} ${f(y - 1)} L ${f(tx)} ${f(y - h)} `;
        tips += `M ${f((bx + tx * 2) / 3)} ${f(y - h * 0.68)} L ${f(tx)} ${f(y - h)} `;
      }
      out.push(`<path d="${spikes}" stroke="${["#553896", "#6d4db4", "#8a64c6"][Math.floor(hash2i(i, r + 40, s) * 3)]}" stroke-width="${f(2.5 * k)}" stroke-linecap="round" fill="none"/>`);
      out.push(`<path d="${tips}" stroke="#b9a0f2" stroke-width="${f(1.9 * k)}" stroke-linecap="round" fill="none"/>`);
      x += gap * (0.92 + hash2i(i, r + 11, s) * 0.18);
    }
  }
  return out.join("");
}

/** Loose poppy drifts: short stems, vermilion cups and dark hearts. */
function poppyBed(index: number, seed: string, count: number): string {
  const s = hashSeed(seed);
  const flowers: { x: number; y: number; k: number; tone: number }[] = [];
  for (let i = 0; i < count; i++) {
    const x = -10 + ((i + hash2i(i, 1, s)) / count) * (W + 20);
    const top = terraceY(index, x);
    const y = top + 5 + hash2i(i, 2, s) * (terraceY(index + 1, x) - top - 9);
    flowers.push({ x, y, k: hillScale(y) * (0.8 + hash2i(i, 3, s) * 0.5), tone: hash2i(i, 4, s) });
  }
  flowers.sort((a, b) => a.y - b.y);
  return flowers
    .map(({ x, y, k, tone }) => {
      const color = tone < 0.5 ? "#e4432c" : tone < 0.82 ? "#f7633a" : tone < 0.93 ? "#ff9a4d" : "#fff1d6";
      return (
        `<path d="M ${f(x)} ${f(y + 8 * k)} Q ${f(x - 2 * k)} ${f(y + 4 * k)} ${f(x)} ${f(y)}" stroke="#3f6b3a" stroke-width="${f(1.3 * k)}" fill="none"/>` +
        `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(4.6 * k)}" ry="${f(3.5 * k)}" fill="${color}"/>` +
        `<circle cx="${f(x)}" cy="${f(y - 0.6 * k)}" r="${f(1.25 * k)}" fill="#3a2140"/>`
      );
    })
    .join("");
}

/** Short grass ticks with a few daisies for the mown ledges. */
function grassTicks(index: number, seed: string, count: number, daisies: number): string {
  const s = hashSeed(seed);
  let dark = "";
  let lit = "";
  const heads: string[] = [];
  for (let i = 0; i < count; i++) {
    const x = hash2i(i, 1, s) * W;
    const top = terraceY(index, x);
    const y = top + 5 + hash2i(i, 2, s) * (terraceY(index + 1, x) - top - 8);
    const k = hillScale(y);
    const tick = `M ${f(x)} ${f(y)} l ${f((hash2i(i, 3, s) - 0.5) * 3 * k)} ${f(-5 * k)} `;
    if (hash2i(i, 4, s) < 0.6) dark += tick;
    else lit += tick;
    if (i < daisies) {
      heads.push(
        `<circle cx="${f(x)}" cy="${f(y - 4 * k)}" r="${f(2.1 * k)}" fill="#fff6dd"/><circle cx="${f(x)}" cy="${f(y - 4 * k)}" r="${f(0.8 * k)}" fill="#e8a82c"/>`,
      );
    }
  }
  return (
    `<path d="${dark}" stroke="#5c8238" stroke-width="1.6" stroke-linecap="round" fill="none"/>` +
    `<path d="${lit}" stroke="#d9e27a" stroke-width="1.4" stroke-linecap="round" fill="none"/>` +
    heads.join("")
  );
}

/** Dry stone retaining wall along the lower edge of a terrace. */
function stoneWall(index: number, seed: string): string {
  const s = hashSeed(seed);
  const k = hillScale(terraceY(index, HILL_CX));
  const out = [
    `<path d="${terraceLine(index, 3.4 * k)}" stroke="#2f2350" stroke-width="${f(6 * k)}" opacity="0.34" fill="none"/>`,
    `<path d="${terraceLine(index)}" stroke="#a48a72" stroke-width="${f(4.6 * k)}" fill="none"/>`,
  ];
  let x = -14;
  for (let i = 0; x < W + 20; i++) {
    const w = (5 + hash2i(i, 1, s) * 5) * k;
    const y = terraceY(index, x);
    const tone = hash2i(i, 2, s);
    out.push(
      `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(w * 0.56)}" ry="${f(2.5 * k)}" fill="${tone < 0.45 ? "#ead9ba" : tone < 0.78 ? "#d3bb98" : "#f6ead0"}"/>`,
    );
    x += w;
  }
  return out.join("");
}

/** The stepped stone path from the foot of the hill to the tree on its crown. */
function hillPath(): string {
  const spine: Pt[] = [];
  for (let i = 0; i <= 26; i++) spine.push(cubicAt([462, 668], [690, 566], [356, 450], [528, 356], i / 26));
  for (let i = 1; i <= 18; i++) spine.push(cubicAt([528, 356], [640, 304], [522, 272], [570, 232], i / 18));
  const widthAt = (y: number) => 5 + Math.pow(clamp01((y - 226) / 430), 1.25) * 74;
  const side = (dir: 1 | -1, extra: number) =>
    spine.map(([x, y], i) => {
      const [ax, ay] = spine[Math.max(0, i - 1)];
      const [bx, by] = spine[Math.min(spine.length - 1, i + 1)];
      const len = Math.hypot(bx - ax, by - ay) || 1;
      const half = (widthAt(y) / 2 + extra) * dir;
      return [x + (-(by - ay) / len) * half, y + ((bx - ax) / len) * half] as const;
    });
  const outline = (extra: number) => {
    const points = [...side(1, extra), ...side(-1, extra).reverse()];
    return `${points.map(([x, y], i) => `${i ? "L" : "M"} ${f(x)} ${f(y)}`).join(" ")} Z`;
  };
  const s = hashSeed("flowers-path");
  const stones: string[] = [];
  let travel = 0;
  for (let i = 1; i < spine.length; i++) {
    const [x, y] = spine[i];
    travel += Math.hypot(x - spine[i - 1][0], y - spine[i - 1][1]);
    const w = widthAt(y);
    if (travel < w * 0.3 + 5) continue;
    travel = 0;
    const jitter = (hash2i(i, 1, s) - 0.5) * w * 0.16;
    stones.push(
      `<ellipse cx="${f(x + jitter)}" cy="${f(y + w * 0.05)}" rx="${f(w * 0.36)}" ry="${f(Math.max(1.6, w * 0.13))}" fill="#a98f74" opacity="0.5"/>`,
      `<ellipse cx="${f(x + jitter)}" cy="${f(y - w * 0.02)}" rx="${f(w * 0.35)}" ry="${f(Math.max(1.4, w * 0.12))}" fill="${hash2i(i, 2, s) < 0.5 ? "#fbf1da" : "#efe0bf"}"/>`,
    );
  }
  return (
    `<path d="${outline(3.5)}" fill="#6f7f45" opacity="0.75"/>` +
    `<path d="${outline(0)}" fill="#d8c19a"/>` +
    stones.join("")
  );
}

/** One painted wooden hive with stacked boxes and a pitched lid. */
function beehive(x: number, y: number, k: number, colors: readonly [string, string, string]): string {
  const w = 34 * k;
  const h = 13 * k;
  const left = x - w / 2;
  const out = [
    `<ellipse cx="${f(x + 12 * k)}" cy="${f(y + 2)}" rx="${f(26 * k)}" ry="${f(5 * k)}" fill="#33244f" opacity="0.34"/>`,
    `<rect x="${f(left + 3 * k)}" y="${f(y - 6 * k)}" width="${f(4 * k)}" height="${f(7 * k)}" fill="#5b3f4a"/>`,
    `<rect x="${f(left + w - 7 * k)}" y="${f(y - 6 * k)}" width="${f(4 * k)}" height="${f(7 * k)}" fill="#4a3240"/>`,
  ];
  colors.forEach((color, i) => {
    const top = y - 5 * k - h * (i + 1);
    out.push(
      `<rect x="${f(left)}" y="${f(top)}" width="${f(w)}" height="${f(h)}" fill="${color}"/>`,
      `<rect x="${f(left + w * 0.68)}" y="${f(top)}" width="${f(w * 0.32)}" height="${f(h)}" fill="#3b2b52" opacity="0.2"/>`,
      `<rect x="${f(left)}" y="${f(top + h - 1.6 * k)}" width="${f(w)}" height="${f(1.6 * k)}" fill="#3b2b52" opacity="0.3"/>`,
    );
  });
  const lid = y - 5 * k - h * 3;
  out.push(
    `<rect x="${f(x - 9 * k)}" y="${f(y - 5 * k - h * 0.46)}" width="${f(18 * k)}" height="${f(3.2 * k)}" rx="${f(1.4 * k)}" fill="#3a2238"/>`,
    `<path d="M ${f(left - 5 * k)} ${f(lid)} L ${f(x - 2 * k)} ${f(lid - 13 * k)} L ${f(left + w + 5 * k)} ${f(lid)} Z" fill="#8c3b4e"/>`,
    `<path d="M ${f(x - 2 * k)} ${f(lid - 13 * k)} L ${f(left + w + 5 * k)} ${f(lid)} L ${f(x + 5 * k)} ${f(lid)} Z" fill="#6c2b45"/>`,
    `<rect x="${f(left - 5 * k)}" y="${f(lid - 1.4 * k)}" width="${f(w + 10 * k)}" height="${f(2.8 * k)}" rx="${f(1.2 * k)}" fill="#f2d9b0"/>`,
  );
  return out.join("");
}

/** A heaped cloud on a rounded, shaded belly with a wisp trailing off to one side (`lean` 1 or -1). */
function cumulus(id: string, cx: number, base: number, k: number, lean: number): string {
  const px = (dx: number) => f(cx + dx * k * lean);
  const py = (dy: number) => f(base + dy * k);
  const puff = (dx: number, dy: number, rx: number, ry: number, fill: string, opacity = 1) =>
    `<ellipse cx="${px(dx)}" cy="${py(dy)}" rx="${f(rx * k)}" ry="${f(ry * k)}" fill="${fill}" opacity="${opacity}"/>`;
  return (
    linGrad(
      id,
      [
        [0, "#fffaf0"],
        [0.5, "#fdeedd"],
        [0.78, "#f2cfc6"],
        [1, "#c3b1d8"],
      ],
      `gradientUnits="userSpaceOnUse" x1="0" y1="${py(-78)}" x2="0" y2="${py(4)}"`,
    ) +
    `<path d="M ${px(-98)} ${py(-10)} C ${px(-96)} ${py(-32)} ${px(-74)} ${py(-40)} ${px(-60)} ${py(-36)} C ${px(-52)} ${py(-60)} ${px(-26)} ${py(-66)} ${px(-14)} ${py(-58)} ` +
    `C ${px(-4)} ${py(-82)} ${px(34)} ${py(-82)} ${px(42)} ${py(-54)} C ${px(62)} ${py(-58)} ${px(76)} ${py(-44)} ${px(76)} ${py(-32)} ` +
    `C ${px(92)} ${py(-32)} ${px(112)} ${py(-24)} ${px(132)} ${py(-20)} C ${px(112)} ${py(-8)} ${px(74)} ${py(2)} ${px(18)} ${py(3)} C ${px(-40)} ${py(5)} ${px(-96)} ${py(6)} ${px(-98)} ${py(-10)} Z" fill="url(#${id})"/>` +
    puff(12, -58, 24, 15, "#ffffff", 0.9) +
    puff(-36, -44, 20, 12, "#fffdf6", 0.85) +
    puff(56, -38, 16, 9, "#fffaf0", 0.75) +
    puff(-18, -10, 62, 7, "#cdb6d6", 0.5) +
    puff(44, -14, 40, 6, "#d9b9cf", 0.42)
  );
}

/** Lavender and poppy terraces on a round hill with beehives, a stone path and one tree. */
function buildFlowersScene(): SceneJob {
  const skySvg = wrapSvg(
    linGrad(
      "fl-sky",
      [
        [0, "#24489e"],
        [0.4, "#3569c0"],
        [0.64, "#5b97da"],
        [0.82, "#a6d0e6"],
        [1, "#fdeec0"],
      ],
      'gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="372"',
    ),
    `<rect width="${W}" height="${H}" fill="url(#fl-sky)"/>`,
  );

  const cloudSvg = wrapSvg(
    blurFilter("flc-soft", 3),
    `<g filter="url(#flc-soft)">` +
      cumulus("flc-a", 126, 222, 0.98, 1) +
      cumulus("flc-b", 906, 168, 0.8, -1) +
      cumulus("flc-c", 292, 300, 0.44, 1) +
      cumulus("flc-d", 812, 288, 0.5, -1) +
      `</g>`,
  );

  const ridgeA = organicRidgePath(
    [[-16, 326], [118, 292], [262, 322], [420, 350], [636, 344], [806, 298], [942, 320], [1040, 288]],
    500,
    "flowers-ridge-a",
    2.6,
  );
  const ridgeB = organicRidgePath(
    [[-16, 378], [156, 346], [330, 380], [520, 396], [704, 376], [876, 336], [1040, 358]],
    520,
    "flowers-ridge-b",
    2.2,
  );
  const orchardSeed = hashSeed("flowers-orchard");
  const orchard: string[] = [];
  for (let i = 0; i < 64; i++) {
    const x = (i / 64) * 1040 + hash2i(i, 1, orchardSeed) * 12;
    const y = 372 + Math.sin(x * 0.011) * 14 + hash2i(i, 2, orchardSeed) * 30;
    const r = 4 + hash2i(i, 3, orchardSeed) * 4;
    orchard.push(
      `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(r)}" ry="${f(r * 1.12)}" fill="#33685f"/>`,
      `<ellipse cx="${f(x - r * 0.3)}" cy="${f(y - r * 0.35)}" rx="${f(r * 0.5)}" ry="${f(r * 0.5)}" fill="#6aa27c"/>`,
    );
  }
  const farHillsSvg = wrapSvg(
    [
      blurFilter("flh-edge", 1),
      linGrad("fl-ridge-a", [[0, "#7d9ed6"], [1, "#9dbcdc"]]),
      linGrad("fl-ridge-b", [[0, "#5f9c8c"], [1, "#4a8377"]]),
    ].join(""),
    `<g filter="url(#flh-edge)">` +
      `<path d="${ridgeA}" fill="url(#fl-ridge-a)"/>` +
      `<path d="M 118 292 C 156 306 206 318 262 322 C 300 332 330 342 372 350 L 372 420 L 210 420 C 200 370 164 336 118 292 Z M 806 298 C 848 312 896 322 942 320 C 976 312 1008 300 1040 288 L 1040 420 L 900 420 C 884 372 846 338 806 298 Z" fill="#b4c6ec" opacity="0.46"/>` +
      `<path d="${ridgeB}" fill="url(#fl-ridge-b)"/>` +
      orchard.join("") +
      `</g>`,
  );

  const hillSil = organicRidgePath(
    [
      [-20, 540],
      [86, 506],
      [190, 444],
      [282, 362],
      [372, 284],
      [468, 238],
      [566, 224],
      [668, 238],
      [766, 286],
      [856, 356],
      [932, 416],
      [1044, 446],
    ],
    662,
    "flowers-hill",
    1.8,
  );

  const bands = [
    `<path d="${terraceBand(0)}" fill="#8fad4b"/>` + grassTicks(0, "fl-t0", 220, 14),
    `<path d="${terraceBand(1)}" fill="#7c5fbc"/>` + lavenderRows(1, "fl-t1"),
    `<path d="${terraceBand(2)}" fill="#86a84a"/>` + grassTicks(2, "fl-t2", 160, 0) + poppyBed(2, "fl-p2", 190),
    `<path d="${terraceBand(3)}" fill="#7257b2"/>` + lavenderRows(3, "fl-t3"),
    `<path d="${terraceBand(4)}" fill="#adbd55"/>` + grassTicks(4, "fl-t4", 420, 34),
    `<path d="${terraceBand(5)}" fill="#6f9440"/>` + grassTicks(5, "fl-t5", 220, 0) + poppyBed(5, "fl-p5", 260),
    `<path d="${terraceBand(6)}" fill="#6a4da8"/>` + lavenderRows(6, "fl-t6"),
    `<path d="${terraceBand(7)}" fill="#5f8a3c"/>` + grassTicks(7, "fl-t7", 300, 10) + poppyBed(7, "fl-p7", 130),
  ];
  const walls = [1, 2, 3, 4, 5, 6, 7].map((i) => stoneWall(i, `fl-wall-${i}`)).join("");

  const hives = [668, 722, 778, 836, 896]
    .map((x, i) => {
      const y = terraceY(5, x) - 11;
      const k = 0.9 + i * 0.045;
      const colors: readonly (readonly [string, string, string])[] = [
        ["#fff1d2", "#fff1d2", "#ffcf5c"],
        ["#bfe6d6", "#fff1d2", "#bfe6d6"],
        ["#fff1d2", "#ff9f80", "#fff1d2"],
        ["#ffcf5c", "#fff1d2", "#fff1d2"],
        ["#fff1d2", "#bfe6d6", "#ff9f80"],
      ];
      return beehive(x, y, k, colors[i]);
    })
    .join("");

  const leafSeed = hashSeed("flowers-tree");
  const leaves: string[] = [];
  for (let i = 0; i < 150; i++) {
    const a = hash2i(i, 1, leafSeed) * Math.PI * 2;
    const rr = Math.sqrt(hash2i(i, 2, leafSeed));
    const x = 600 + Math.cos(a) * rr * 50;
    const y = 174 + Math.sin(a) * rr * 34;
    const light = (600 - x) / 50 + (174 - y) / 30 + (hash2i(i, 3, leafSeed) - 0.5) * 0.9;
    const fill = light > 0.85 ? "#78a552" : light > 0.15 ? "#4a854e" : light > -0.7 ? "#37754f" : "#1f5048";
    leaves.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(5.5 + hash2i(i, 4, leafSeed) * 4.5)}" fill="${fill}"/>`);
  }
  const tree =
    `<ellipse cx="632" cy="243" rx="62" ry="9" fill="#2c2350" opacity="0.3"/>` +
    `<path d="M 590 242 C 598 226 598 212 594 196 L 607 196 C 604 212 606 228 615 242 Z" fill="#5d3a4a"/>` +
    `<path d="M 600 220 L 578 196 M 602 212 L 624 190" stroke="#5d3a4a" stroke-width="4.5" stroke-linecap="round"/>` +
    `<path d="${organicBlobPath(600, 176, 50, 34, "fl-tree", 18, 0.1)}" fill="#24564a"/>` +
    leaves.join("");

  const terracesSvg = wrapSvg(
    [blurFilter("flt-edge", 0.6), `<clipPath id="flt-clip"><path d="${hillSil}"/></clipPath>`].join(""),
    `<g filter="url(#flt-edge)">` +
      `<g clip-path="url(#flt-clip)">` +
      `<path d="${hillSil}" fill="#8fad4b"/>` +
      bands.join("") +
      walls +
      hillPath() +
      `</g>` +
      tree +
      hives +
      `</g>`,
  );

  // Near edge: lavender sprigs at the left, open poppies and daisies at the right.
  const fgSeed = hashSeed("flowers-near");
  const blades: string[] = [];
  const blooms: string[] = [];
  for (let i = 0; i < 150; i++) {
    const leftSide = i % 2 === 0;
    const u = hash2i(i, 1, fgSeed);
    const x = leftSide ? -14 + u * u * 300 : W + 14 - u * u * 320;
    const reach = leftSide ? 1 - clamp01((x - 40) / 300) : 1 - clamp01((W - 60 - x) / 300);
    const h = 26 + hash2i(i, 2, fgSeed) * 62 + reach * 58;
    const lean = (hash2i(i, 3, fgSeed) - 0.5) * 34;
    const by = 652 - hash2i(i, 4, fgSeed) * 14;
    const tone = hash2i(i, 5, fgSeed);
    blades.push(
      `<path d="M ${f(x - 3.4)} ${f(by)} Q ${f(x + lean * 0.2)} ${f(by - h * 0.55)} ${f(x + lean * 1.3)} ${f(by - h * 0.8)} Q ${f(x + lean * 0.35 + 3)} ${f(by - h * 0.45)} ${f(x + 3.4)} ${f(by)} Z" fill="${tone < 0.4 ? "#1f4a45" : tone < 0.75 ? "#2f6247" : "#5c8a42"}"/>`,
    );
    if (i % 3 === 2) continue;
    const tx = x + lean;
    const ty = by - h;
    const stem = `<path d="M ${f(x)} ${f(by)} Q ${f(x + lean * 0.1)} ${f(by - h * 0.6)} ${f(tx)} ${f(ty)}" stroke="#2f5c41" stroke-width="3" fill="none"/>`;
    if (leftSide) {
      let spike = stem;
      for (let j = 0; j < 11; j++) {
        const py = ty + j * 3.9;
        const dx = (j % 2 === 0 ? -1 : 1) * (0.8 + j * 0.34);
        spike += `<ellipse cx="${f(tx + dx - lean * 0.012 * j)}" cy="${f(py)}" rx="${f(2.3 + j * 0.13)}" ry="4.1" fill="${j < 2 ? "#c3abf6" : j % 3 === 0 ? "#5c3c9e" : "#8663cc"}"/>`;
      }
      blooms.push(spike);
    } else if (tone < 0.66) {
      const r = 9 + hash2i(i, 6, fgSeed) * 7;
      blooms.push(
        stem +
          `<ellipse cx="${f(tx - r * 0.45)}" cy="${f(ty)}" rx="${f(r * 0.76)}" ry="${f(r * 0.7)}" fill="#f25a34"/>` +
          `<ellipse cx="${f(tx + r * 0.45)}" cy="${f(ty + 1)}" rx="${f(r * 0.76)}" ry="${f(r * 0.68)}" fill="#da3528"/>` +
          `<ellipse cx="${f(tx)}" cy="${f(ty + r * 0.18)}" rx="${f(r * 0.8)}" ry="${f(r * 0.5)}" fill="#ff7a45"/>` +
          `<circle cx="${f(tx)}" cy="${f(ty - r * 0.08)}" r="${f(r * 0.24)}" fill="#35203c"/>`,
      );
    } else {
      let daisy = stem;
      for (let j = 0; j < 9; j++) {
        const a = (j / 9) * Math.PI * 2;
        daisy += `<ellipse cx="${f(tx + Math.cos(a) * 6)}" cy="${f(ty + Math.sin(a) * 4.4)}" rx="4.6" ry="2.4" transform="rotate(${f((a * 180) / Math.PI)} ${f(tx + Math.cos(a) * 6)} ${f(ty + Math.sin(a) * 4.4)})" fill="#fff5dc"/>`;
      }
      blooms.push(`${daisy}<circle cx="${f(tx)}" cy="${f(ty)}" r="3.4" fill="#eda42a"/>`);
    }
  }
  const bees = ([[636, 400, 1], [756, 352, 0.85], [902, 386, 0.95], [268, 528, 1.15]] as const)
    .map(
      ([x, y, k]) =>
        `<ellipse cx="${f(x - 2 * k)}" cy="${f(y - 6 * k)}" rx="${f(5 * k)}" ry="${f(3.4 * k)}" fill="#fdfbff" opacity="0.92"/>` +
        `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(8 * k)}" ry="${f(5.4 * k)}" fill="#ffc62b"/>` +
        `<path d="M ${f(x - 1 * k)} ${f(y - 5 * k)} v ${f(10 * k)} M ${f(x + 4 * k)} ${f(y - 4.4 * k)} v ${f(8.8 * k)}" stroke="#3a2140" stroke-width="${f(2.4 * k)}"/>`,
    )
    .join("");
  const bloomsSvg = wrapSvg(
    blurFilter("flfg-edge", 0.6),
    `<g filter="url(#flfg-edge)">` +
      `<path d="M -20 606 C 70 598 180 622 300 662 L -20 662 Z" fill="#234c43"/>` +
      `<path d="M 724 662 C 828 624 940 600 1044 596 L 1044 662 Z" fill="#234c43"/>` +
      blades.join("") +
      blooms.join("") +
      bees +
      `</g>`,
  );

  return {
    folder: "flowers",
    layers: [
      {
        name: "sky",
        svg: skySvg,
        qualityOffset: -8,
        grain: {
          seed: "flowers-sky",
          shadowTint: [34, 70, 156],
          highlightTint: [214, 234, 255],
          fineStrength: 0.26,
          toothStrength: 0.05,
          strokeStrength: 0.04,
          strokeStretch: 4,
          strokeAngle: -0.06,
          shadowBoost: 0.4,
          highlightBoost: 0.28,
          midLuma: 0.56,
          edgeRoughness: 0,
          edgeCrispness: 1,
          chromaJitter: 0.05,
          grainMaxY: 372,
        },
      },
      {
        name: "cloud",
        svg: cloudSvg,
        grain: {
          seed: "flowers-cloud",
          shadowTint: [228, 150, 136],
          highlightTint: [255, 253, 244],
          fineStrength: 0.2,
          toothStrength: 0.07,
          strokeStrength: 0.08,
          strokeStretch: 4.5,
          strokeAngle: -0.08,
          shadowBoost: 0.6,
          highlightBoost: 0.2,
          midLuma: 0.9,
          edgeRoughness: 0.9,
          edgeCrispness: 1.6,
          chromaJitter: 0.04,
        },
      },
      {
        name: "far-hills",
        svg: farHillsSvg,
        qualityOffset: -4,
        grain: {
          seed: "flowers-hills",
          shadowTint: [34, 72, 118],
          highlightTint: [204, 232, 238],
          fineStrength: 0.3,
          toothStrength: 0.07,
          strokeStrength: 0.12,
          strokeStretch: 4.5,
          strokeAngle: 0.16,
          shadowBoost: 0.55,
          highlightBoost: 0.3,
          midLuma: 0.55,
          edgeRoughness: 0.55,
          edgeCrispness: 2.3,
          chromaJitter: 0.06,
        },
      },
      {
        name: "terraces",
        svg: terracesSvg,
        qualityOffset: 4,
        grain: {
          seed: "flowers-terraces",
          shadowTint: [56, 30, 96],
          highlightTint: [255, 238, 176],
          fineStrength: 0.28,
          toothStrength: 0.08,
          strokeStrength: 0.1,
          strokeStretch: 4,
          strokeAngle: (x) => Math.atan(0.0012 * (x - 566)),
          shadowBoost: 0.5,
          highlightBoost: 0.3,
          midLuma: 0.52,
          edgeRoughness: 0.4,
          edgeCrispness: 2.5,
          chromaJitter: 0.07,
        },
      },
      {
        name: "blooms",
        svg: bloomsSvg,
        qualityOffset: 4,
        grain: {
          seed: "flowers-near",
          shadowTint: [28, 24, 74],
          highlightTint: [255, 232, 176],
          fineStrength: 0.3,
          toothStrength: 0.08,
          strokeStrength: 0.12,
          strokeStretch: 3.2,
          strokeAngle: 1.4,
          shadowBoost: 0.55,
          highlightBoost: 0.35,
          midLuma: 0.5,
          edgeRoughness: 0.4,
          edgeCrispness: 2.5,
          chromaJitter: 0.08,
        },
      },
    ],
  };
}

/* ---------------------------------------------------------------------------- Scene 4: FOREST */

/** Draws an organic asymmetrical hand-painted conifer/spruce tree silhouette with drooping boughs. */
function pineTree(cx: number, baseY: number, height: number, width: number, fill: string, litFill?: string, seedId = 1): string {
  const s = hashSeed(`pine-${seedId}-${Math.round(cx)}`);
  const tiers = 7;
  let d = `M ${f(cx + (hash2i(1, 0, s) - 0.5) * 4)} ${f(baseY - height)}`;
  const rightPts: [number, number][] = [];
  const leftPts: [number, number][] = [];
  for (let i = 1; i <= tiers; i++) {
    const t = i / tiers;
    const jR = 0.8 + hash2i(i, 1, s) * 0.42;
    const jL = 0.8 + hash2i(i, 2, s) * 0.42;
    const yOuterR = baseY - height * (1 - t * 0.9) + (hash2i(i, 3, s) - 0.5) * 8;
    const yOuterL = baseY - height * (1 - t * 0.9) + (hash2i(i, 4, s) - 0.5) * 8;
    const hw = width * 0.5 * (0.2 + Math.pow(t, 0.85) * 0.85);
    rightPts.push([cx + hw * jR, yOuterR]);
    if (i < tiers) rightPts.push([cx + hw * 0.42 * jR, yOuterR - height * 0.025]);
    leftPts.unshift([cx - hw * jL, yOuterL]);
    if (i < tiers) leftPts.unshift([cx - hw * 0.42 * jL, yOuterL - height * 0.025]);
  }
  for (const [x, y] of rightPts) d += ` L ${f(x)} ${f(y)}`;
  d += ` L ${f(cx + width * 0.45)} ${f(baseY)} L ${f(cx - width * 0.45)} ${f(baseY)}`;
  for (const [x, y] of leftPts) d += ` L ${f(x)} ${f(y)}`;
  d += " Z";
  let out = `<path d="${d}" fill="${fill}"/>`;
  if (litFill) {
    let dl = `M ${f(cx)} ${f(baseY - height)}`;
    for (let i = leftPts.length - 1; i >= 0; i--) {
      dl += ` L ${f(leftPts[i][0])} ${f(leftPts[i][1])}`;
    }
    dl += ` L ${f(cx - width * 0.45)} ${f(baseY)} L ${f(cx + width * 0.08)} ${f(baseY)} Z`;
    out += `<path d="${dl}" fill="${litFill}" opacity="0.55"/>`;
  }
  return out;
}

/** Deep green forest valley: misty emerald ridges, sunlit meadow clearing with timber cabin, parting organic foreground pines. */
function buildForestScene(): SceneJob {
  const farPeak = organicRidgePath(
    [
      [-16, 152],
      [110, 96],
      [256, 54],
      [412, 86],
      [564, 118],
      [716, 68],
      [868, 42],
      [1040, 84],
    ],
    440,
    "forest-sky-ridge",
    5.0,
  );

  const skySvg = wrapSvg(
    [
      blurFilter("fs-soft", 6),
      linGrad("f-sky-bg", [
        [0, "#0fb86d"],
        [0.48, "#0da262"],
        [1, "#0a7e4f"],
      ]),
      linGrad("f-far-ridge", [
        [0, "#0e9b5c"],
        [0.65, "#097c4c"],
        [1, "#07633f"],
      ]),
    ].join(""),
    `<rect width="${W}" height="${H}" fill="url(#f-sky-bg)"/>` +
      `<path d="M 380 0 L 790 0 C 700 44 580 78 480 46 Z" fill="#22cc7c" opacity="0.55" filter="url(#fs-soft)"/>` +
      `<path d="${farPeak}" fill="url(#f-far-ridge)"/>`,
  );

  const midSlopeSil = organicRidgePath(
    [
      [-16, 186],
      [120, 128],
      [268, 92],
      [410, 146],
      [556, 224],
      [704, 286],
      [860, 326],
      [1040, 314],
    ],
    560,
    "forest-mid-slope",
    5.2,
  );

  const farHillsSvg = wrapSvg(
    [
      blurFilter("fm-edge", 1.3),
      blurFilter("fm-soft", 6),
      `<clipPath id="fm-clip"><path d="${midSlopeSil}"/></clipPath>`,
      linGrad("fm-base", [
        [0, "#098552"],
        [0.5, "#066c44"],
        [1, "#044e34"],
      ]),
    ].join(""),
    `<g filter="url(#fm-edge)"><g clip-path="url(#fm-clip)">` +
      `<path d="${midSlopeSil}" fill="url(#fm-base)"/>` +
      `<g filter="url(#fm-soft)">` +
      `<path d="M -16 186 C 92 140 186 106 268 92 C 240 176 208 268 176 410 L -16 410 Z" fill="#12a866" opacity="0.62"/>` +
      `<path d="M 268 92 C 324 154 388 226 462 340 L 760 440 L 580 232 C 460 174 360 124 268 92 Z" fill="#044c33" opacity="0.72"/>` +
      `</g></g></g>`,
  );

  const clearingSil = organicRidgePath(
    [
      [-16, 466],
      [180, 444],
      [380, 434],
      [580, 424],
      [760, 404],
      [910, 368],
      [1040, 344],
    ],
    656,
    "forest-clearing",
    3.0,
  );
  const slopePines: string[] = [];
  for (let i = 0; i < 18; i++) {
    const t = i / 17;
    const px = 476 + t * 468;
    const py = 500 - t * 148 + Math.sin(i * 2.1) * 7;
    const ph = 52 + (i % 3) * 18 + t * 28;
    const pw = 22 + (i % 2) * 8;
    slopePines.push(pineTree(px, py, ph, pw, "#06563b", "#0c8254", i + 20));
  }

  const nearHillsSvg = wrapSvg(
    [
      blurFilter("fn-edge", 1.15),
      blurFilter("fn-cabin", 0.7),
      linGrad("fn-glade", [
        [0, "#19b066"],
        [0.45, "#0f8e54"],
        [1, "#0a6b42"],
      ]),
      linGrad("fn-sunpatch", [
        [0, "#68e884", 0.62],
        [1, "#18a862", 0],
      ]),
    ].join(""),
    `<g filter="url(#fn-edge)">` +
      `<path d="M 380 540 C 560 462 746 392 946 336 L 972 382 C 818 446 664 510 510 572 Z" fill="#044731"/>` +
      slopePines.join("") +
      `<path d="${clearingSil}" fill="url(#fn-glade)"/>` +
      `<ellipse cx="746" cy="542" rx="230" ry="66" fill="url(#fn-sunpatch)"/>` +
      `<ellipse cx="628" cy="624" rx="92" ry="12" fill="#05482c" opacity="0.58"/>` +
      `</g>` +
      // Cozy pitched-roof timber mountain cabin grounded in the clearing
      `<g filter="url(#fn-cabin)">` +
      `<polygon points="564,568 670,568 670,624 564,624" fill="#5e4b3c"/>` +
      `<polygon points="646,568 692,568 692,624 646,624" fill="#3c3029"/>` +
      `<rect x="564" y="568" width="128" height="6" fill="#2c221b" opacity="0.65"/>` +
      `<polygon points="548,572 590,518 666,518 644,572" fill="#d8b67c"/>` +
      `<polygon points="666,518 704,572 644,572" fill="#8b6944"/>` +
      `<path d="M 564 570 L 600 522 M 584 570 L 616 522 M 604 570 L 632 522 M 624 570 L 648 522" stroke="#9c7a48" stroke-width="2" opacity="0.65"/>` +
      `<path d="M 588 518 L 668 518" stroke="#f0d9a4" stroke-width="3"/>` +
      `<rect x="658" y="592" width="14" height="24" rx="1" fill="#241c17"/>` +
      `<rect x="592" y="588" width="18" height="14" rx="1" fill="#f0d284" opacity="0.9"/>` +
      `</g>`,
  );

  // Foreground LEFT organic pine forest cluster
  const leftPines: string[] = [];
  const leftSpecs: readonly (readonly [number, number, number, number, string, string])[] = [
    [22, 656, 336, 114, "#05593c", "#0f945c"],
    [94, 656, 266, 94, "#066c48", "#16ab68"],
    [164, 656, 306, 102, "#044e35", "#0e8a56"],
    [232, 656, 228, 82, "#066845", "#15a666"],
    [292, 656, 250, 88, "#044c33", "#0d8452"],
    [356, 656, 186, 72, "#07754c", "#18b36d"],
    [416, 656, 210, 78, "#044c34", "#0e8855"],
    [474, 656, 148, 60, "#087d52", "#1abf74"],
  ];
  leftSpecs.forEach(([cx, by, h, w, fill, lit], idx) => {
    leftPines.push(pineTree(cx, by, h, w, fill, lit, idx + 1));
  });
  const treesLeftSvg = wrapSvg(
    blurFilter("ftl-edge", 1.25),
    `<g filter="url(#ftl-edge)">${leftPines.join("")}</g>`,
  );

  // Foreground RIGHT pine grove + organic soft meadow bank (NO picket-fence grass lines!)
  const rightPines: string[] = [];
  const rightSpecs: readonly (readonly [number, number, number, number, string, string])[] = [
    [986, 656, 272, 104, "#044c34", "#0e8a56"],
    [914, 656, 204, 80, "#066442", "#14a464"],
    [854, 656, 146, 62, "#07744c", "#18b56e"],
  ];
  rightSpecs.forEach(([cx, by, h, w, fill, lit], idx) => {
    rightPines.push(pineTree(cx, by, h, w, fill, lit, idx + 60));
  });
  const meadowBank = organicRidgePath(
    [
      [720, 652],
      [768, 626],
      [826, 616],
      [888, 606],
      [964, 594],
      [1040, 588],
    ],
    658,
    "forest-right-bank",
    4.0,
  );
  const treesRightSvg = wrapSvg(
    [
      blurFilter("ftr-edge", 1.2),
      linGrad("ftr-bank", [
        [0, "#66e286"],
        [0.45, "#24b86a"],
        [1, "#0d7448"],
      ]),
    ].join(""),
    `<g filter="url(#ftr-edge)">${rightPines.join("")}<path d="${meadowBank}" fill="url(#ftr-bank)" opacity="0.92"/></g>`,
  );

  return {
    folder: "forest",
    layers: [
      {
        name: "sky",
        svg: skySvg,
        qualityOffset: -6,
        grain: {
          seed: "forest-sky",
          shadowTint: [4, 72, 48],
          highlightTint: [104, 232, 152],
          fineStrength: 0.34,
          toothStrength: 0.06,
          strokeStrength: 0.06,
          strokeStretch: 4.0,
          strokeAngle: -0.2,
          shadowBoost: 0.5,
          highlightBoost: 0.35,
          midLuma: 0.44,
          edgeRoughness: 0,
          edgeCrispness: 1,
          chromaJitter: 0.07,
          grainMaxY: 460,
        },
      },
      {
        name: "far-hills",
        svg: farHillsSvg,
        grain: {
          seed: "forest-far",
          shadowTint: [2, 54, 38],
          highlightTint: [82, 214, 134],
          fineStrength: 0.36,
          toothStrength: 0.08,
          strokeStrength: 0.16,
          strokeStretch: 4.6,
          strokeAngle: 0.42,
          shadowBoost: 0.72,
          highlightBoost: 0.36,
          midLuma: 0.38,
          edgeRoughness: 0.58,
          edgeCrispness: 2.3,
          chromaJitter: 0.07,
        },
      },
      {
        name: "near-hills",
        svg: nearHillsSvg,
        qualityOffset: 2,
        grain: {
          seed: "forest-near",
          shadowTint: [3, 56, 38],
          highlightTint: [158, 242, 166],
          fineStrength: 0.34,
          toothStrength: 0.08,
          strokeStrength: 0.14,
          strokeStretch: 5.0,
          strokeAngle: -0.18,
          shadowBoost: 0.65,
          highlightBoost: 0.4,
          midLuma: 0.46,
          edgeRoughness: 0.48,
          edgeCrispness: 2.5,
          chromaJitter: 0.07,
        },
      },
      {
        name: "trees-left",
        svg: treesLeftSvg,
        qualityOffset: 2,
        grain: {
          seed: "forest-left",
          shadowTint: [2, 42, 30],
          highlightTint: [78, 212, 132],
          fineStrength: 0.38,
          toothStrength: 0.09,
          strokeStrength: 0.18,
          strokeStretch: 4.2,
          strokeAngle: 1.48,
          shadowBoost: 0.75,
          highlightBoost: 0.35,
          midLuma: 0.34,
          edgeRoughness: 0.62,
          edgeCrispness: 2.2,
          chromaJitter: 0.07,
        },
      },
      {
        name: "trees-right",
        svg: treesRightSvg,
        qualityOffset: 2,
        grain: {
          seed: "forest-right",
          shadowTint: [2, 42, 30],
          highlightTint: [148, 244, 162],
          fineStrength: 0.36,
          toothStrength: 0.09,
          strokeStrength: 0.16,
          strokeStretch: 4.2,
          strokeAngle: 1.52,
          shadowBoost: 0.72,
          highlightBoost: 0.4,
          midLuma: 0.4,
          edgeRoughness: 0.6,
          edgeCrispness: 2.25,
          chromaJitter: 0.07,
        },
      },
    ],
  };
}

/* ---------------------------------------------------------------------------- Scene 5: EVENING */

const SHORE = 386;
const MOON_X = 724;
const MOON_Y = 258;

/** A thin brushed cloud with tapered ends. */
function streak(cx: number, cy: number, w: number, h: number, fill: string, opacity: number): string {
  return (
    `<path d="M ${f(cx - w / 2)} ${f(cy)} C ${f(cx - w / 4)} ${f(cy - h)} ${f(cx + w / 6)} ${f(cy - h * 0.8)} ${f(cx + w / 2)} ${f(cy - h * 0.1)} ` +
    `C ${f(cx + w / 6)} ${f(cy + h * 0.42)} ${f(cx - w / 5)} ${f(cy + h * 0.56)} ${f(cx - w / 2)} ${f(cy)} Z" fill="${fill}" opacity="${opacity}"/>`
  );
}

/** A lake at last light: low moon, violet ranges, a red rowing boat and reeds on the near shore. */
function buildEveningScene(): SceneJob {
  const stars: string[] = [];
  const starSeed = hashSeed("evening-stars");
  for (let i = 0; i < 34; i++) {
    const x = hash2i(i, 1, starSeed) * W;
    const y = 16 + hash2i(i, 2, starSeed) * 128;
    const r = 0.8 + hash2i(i, 3, starSeed) * 1.2;
    stars.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="#fdeedc" opacity="${f(0.9 - (y / 180) * 0.7)}"/>`);
  }
  const skySvg = wrapSvg(
    [
      linGrad(
        "ev-sky",
        [
          [0, "#172257"],
          [0.3, "#33397c"],
          [0.54, "#6d5290"],
          [0.73, "#c06d85"],
          [0.88, "#f0956c"],
          [1, "#ffcb82"],
        ],
        `gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${SHORE}"`,
      ),
      radGrad(
        "ev-halo",
        [
          [0, "#ffeab6", 0.72],
          [0.34, "#ffd2a0", 0.34],
          [1, "#ffb88c", 0],
        ],
        `gradientUnits="userSpaceOnUse" cx="${MOON_X}" cy="${MOON_Y}" r="150"`,
      ),
    ].join(""),
    `<rect width="${W}" height="${H}" fill="url(#ev-sky)"/>` +
      stars.join("") +
      `<rect width="${W}" height="${SHORE}" fill="url(#ev-halo)"/>` +
      `<circle cx="${MOON_X}" cy="${MOON_Y}" r="37" fill="#fff2cc"/>` +
      `<circle cx="${MOON_X - 12}" cy="${MOON_Y - 8}" r="9" fill="#f3d9a6" opacity="0.72"/>` +
      `<circle cx="${MOON_X + 13}" cy="${MOON_Y + 9}" r="6" fill="#f3d9a6" opacity="0.66"/>` +
      `<circle cx="${MOON_X + 6}" cy="${MOON_Y - 18}" r="3.6" fill="#f3d9a6" opacity="0.6"/>`,
  );

  const cloudSvg = wrapSvg(
    blurFilter("evc-soft", 2.6),
    `<g filter="url(#evc-soft)">` +
      streak(216, 196, 390, 22, "#d97f90", 0.86) +
      streak(172, 208, 250, 12, "#ffbd94", 0.9) +
      streak(520, 142, 250, 12, "#9a6a9e", 0.8) +
      streak(848, 198, 306, 20, "#c9768e", 0.84) +
      streak(886, 212, 196, 10, "#ffb58e", 0.92) +
      streak(760, 286, 230, 10, "#ffc796", 0.88) +
      streak(146, 114, 230, 10, "#6f5b98", 0.7) +
      streak(430, 274, 200, 8, "#ffc796", 0.72) +
      `</g>`,
  );

  const backRange: readonly (readonly [number, number])[] = [
    [-16, 296], [76, 262], [178, 228], [286, 274], [384, 322], [470, 298], [566, 326], [668, 350], [772, 336], [862, 292], [944, 256], [1040, 286],
  ];
  const frontRange: readonly (readonly [number, number])[] = [
    [-16, 340], [94, 322], [208, 350], [330, 372], [452, 352], [586, 372], [704, 378], [832, 350], [946, 326], [1040, 338],
  ];
  const backSil = organicRidgePath(backRange, SHORE + 2, "evening-back", 3.4);
  const frontSil = organicRidgePath(frontRange, SHORE + 2, "evening-front", 2.6);

  const treeSeed = hashSeed("evening-shore-trees");
  const trees: string[] = [];
  let tx = -6;
  for (let i = 0; tx < W + 10; i++) {
    const low = tx > 600 && tx < 840 ? 0.45 : tx > 150 && tx < 300 ? 0.55 : 1;
    const h = (9 + hash2i(i, 1, treeSeed) * 26) * low;
    const w = 6 + hash2i(i, 2, treeSeed) * 7;
    const base = SHORE - 1;
    if (hash2i(i, 3, treeSeed) < 0.68) {
      trees.push(
        `<path d="M ${f(tx)} ${f(base - h)} L ${f(tx + w * 0.34)} ${f(base - h * 0.62)} L ${f(tx + w * 0.22)} ${f(base - h * 0.62)} L ${f(tx + w * 0.56)} ${f(base - h * 0.26)} L ${f(tx + w * 0.36)} ${f(base - h * 0.26)} L ${f(tx + w * 0.72)} ${f(base)} L ${f(tx - w * 0.72)} ${f(base)} L ${f(tx - w * 0.36)} ${f(base - h * 0.26)} L ${f(tx - w * 0.56)} ${f(base - h * 0.26)} L ${f(tx - w * 0.22)} ${f(base - h * 0.62)} L ${f(tx - w * 0.34)} ${f(base - h * 0.62)} Z" fill="#141e48"/>`,
      );
    } else {
      trees.push(`<ellipse cx="${f(tx)}" cy="${f(base - h * 0.4)}" rx="${f(w)}" ry="${f(h * 0.5)}" fill="#1c2753"/>`);
    }
    tx += 6 + hash2i(i, 4, treeSeed) * 10;
  }
  const boathouse =
    `<rect x="196" y="364" width="52" height="23" fill="#2b2250"/>` +
    `<path d="M 189 366 L 222 345 L 255 366 Z" fill="#141a40"/>` +
    `<path d="M 189 366 L 222 345 L 222 350 L 197 366 Z" fill="#7b5a86"/>` +
    `<rect x="205" y="370" width="11" height="11" fill="#ffd774"/>` +
    `<path d="M 210.5 370 v 11 M 205 375.5 h 11" stroke="#7a4a3c" stroke-width="1.4"/>` +
    `<rect x="229" y="371" width="12" height="16" fill="#171b42"/>`;

  const farShoreSvg = wrapSvg(
    [
      blurFilter("evs-edge", 0.9),
      `<clipPath id="evs-back"><path d="${backSil}"/></clipPath>`,
      linGrad("ev-back", [[0, "#8c6297"], [0.6, "#6a5590"], [1, "#54508a"]]),
      linGrad("ev-front", [[0, "#47427a"], [1, "#29305f"]]),
    ].join(""),
    `<g filter="url(#evs-edge)">` +
      `<path d="${backSil}" fill="url(#ev-back)"/>` +
      `<g clip-path="url(#evs-back)">` +
      `<path d="M 178 228 C 206 244 238 252 286 274 C 322 290 356 306 386 324 L 420 392 L 300 392 C 286 352 262 336 244 312 C 228 292 204 270 178 228 Z" fill="#b0709a" opacity="0.62"/>` +
      `<path d="M 178 228 C 190 262 176 284 150 302 C 166 300 184 292 196 280 C 204 306 226 324 252 340 C 232 300 220 262 178 228 Z" fill="#c98298" opacity="0.42"/>` +
      `<path d="M 944 256 C 918 268 890 278 862 292 C 832 310 804 326 772 338 L 760 392 L 866 392 C 872 356 896 340 906 318 C 920 298 934 282 944 256 Z" fill="#b0709a" opacity="0.62"/>` +
      `<path d="M 470 298 C 446 310 418 316 384 322 L 372 392 L 428 392 C 432 352 452 336 470 298 Z" fill="#a36c99" opacity="0.5"/>` +
      `</g>` +
      `<path d="${frontSil}" fill="url(#ev-front)"/>` +
      trees.join("") +
      boathouse +
      `<rect x="-10" y="${SHORE - 3}" width="${W + 20}" height="6" fill="#131b42"/>` +
      `</g>`,
  );

  // Lake: mirrored ranges, broken by ripples, with the moon's ladder of light and the boat.
  const mirror = (points: readonly (readonly [number, number])[], squash: number) =>
    `M -20 ${SHORE} ${points.map(([x, y]) => `L ${f(x)} ${f(SHORE + (SHORE - y) * squash)}`).join(" ")} L ${W + 20} ${SHORE} Z`;
  const lakeSeed = hashSeed("evening-ripples");
  const ripples: string[] = [];
  for (let i = 0; i < 260; i++) {
    const depth = Math.pow(hash2i(i, 1, lakeSeed), 1.35);
    const y = SHORE + 6 + depth * 252;
    const x = hash2i(i, 2, lakeSeed) * (W + 80) - 40;
    const len = 10 + depth * 66 * (0.4 + hash2i(i, 3, lakeSeed));
    const tone = hash2i(i, 4, lakeSeed);
    const color =
      depth < 0.22
        ? tone < 0.55 ? "#ffdca0" : "#f59a80"
        : depth < 0.55
          ? tone < 0.5 ? "#e8909a" : "#453f7c"
          : tone < 0.5 ? "#8a74b4" : "#151d4a";
    ripples.push(
      `<path d="M ${f(x - len / 2)} ${f(y)} h ${f(len)}" stroke="${color}" stroke-width="${f(1.1 + depth * 2.4)}" stroke-linecap="round" opacity="${f(0.34 + hash2i(i, 5, lakeSeed) * 0.5)}"/>`,
    );
  }
  const glade: string[] = [];
  let gy = SHORE + 6;
  for (let i = 0; i < 38; i++) {
    const spread = 7 + i * 2.1;
    const pieces = 1 + Math.floor(hash2i(i, 6, lakeSeed) * 3);
    for (let j = 0; j < pieces; j++) {
      const w = (5 + hash2i(i * 5 + j, 7, lakeSeed) * (16 + i * 1.5)) * (j === 0 ? 1.3 : 0.6);
      const x = MOON_X + (hash2i(i * 5 + j, 8, lakeSeed) - 0.5) * spread * (j === 0 ? 0.7 : 2.4);
      const y = gy + (hash2i(i * 5 + j, 9, lakeSeed) - 0.5) * 4;
      glade.push(
        `<path d="M ${f(x - w / 2)} ${f(y)} h ${f(w)}" stroke="${j === 0 ? "#fff0c4" : "#ffc59a"}" stroke-width="${f(1.5 + i * 0.08)}" stroke-linecap="round" opacity="${f((j === 0 ? 0.96 : 0.74) - i * 0.015)}"/>`,
      );
    }
    gy += 4.4 + i * 0.13;
  }
  const boat =
    // reflection
    `<path d="M 352 522 C 376 546 408 552 448 550 C 492 548 522 536 536 520 C 494 528 400 530 352 522 Z" fill="#9a3350" opacity="0.62"/>` +
    `<path d="M 372 558 h 118 M 398 568 h 66 M 520 548 h 20" stroke="#b44a5c" stroke-width="3" stroke-linecap="round" opacity="0.6"/>` +
    `<path d="M 340 486 C 392 474 496 472 546 478 C 522 492 476 497 432 497 C 392 497 362 494 340 486 Z" fill="#3e1838"/>` +
    // oar resting over the side
    `<path d="M 452 480 L 356 528" stroke="#e7b677" stroke-width="4.5" stroke-linecap="round"/>` +
    `<ellipse cx="346" cy="533" rx="17" ry="5.5" transform="rotate(-27 346 533)" fill="#e7b677"/>` +
    // hull
    `<path d="M 340 486 C 362 494 392 497 432 497 C 476 497 522 492 546 478 C 532 510 500 523 446 523 C 394 523 360 512 340 486 Z" fill="#e2563c"/>` +
    `<path d="M 356 508 C 380 519 410 523 446 523 C 486 523 514 516 530 502 C 500 511 470 512 440 512 C 406 512 378 511 356 508 Z" fill="#a42f42"/>` +
    `<path d="M 340 486 C 362 494 392 497 432 497 C 476 497 522 492 546 478" fill="none" stroke="#ffe4bc" stroke-width="4" stroke-linecap="round"/>` +
    `<path d="M 398 481 L 404 495 M 462 478 L 466 495" stroke="#f0bd80" stroke-width="5" stroke-linecap="round"/>` +
    // lantern on the stern post
    `<path d="M 530 482 L 534 446" stroke="#2a1736" stroke-width="3.5" stroke-linecap="round"/>` +
    `<circle cx="535" cy="447" r="26" fill="url(#ev-lamp)"/>` +
    `<rect x="529" y="440" width="12" height="15" rx="3" fill="#ffdd7c"/>` +
    `<rect x="527" y="437" width="16" height="4" rx="2" fill="#2a1736"/>` +
    // its light on the water
    `<path d="M 522 532 h 26 M 528 543 h 14 M 524 556 h 20" stroke="#ffd98c" stroke-width="3" stroke-linecap="round" opacity="0.8"/>`;

  const lakeSvg = wrapSvg(
    [
      blurFilter("evl-edge", 0.7),
      blurFilter("evl-mirror", 2.2),
      linGrad(
        "ev-lake",
        [
          [0, "#fbb47e"],
          [0.14, "#d9827f"],
          [0.34, "#8f5f92"],
          [0.62, "#474381"],
          [1, "#1a2252"],
        ],
        `gradientUnits="userSpaceOnUse" x1="0" y1="${SHORE}" x2="0" y2="${H}"`,
      ),
      radGrad("ev-lamp", [[0, "#ffd873", 0.8], [1, "#ffb060", 0]]),
    ].join(""),
    `<g filter="url(#evl-edge)">` +
      `<rect x="-10" y="${SHORE}" width="${W + 20}" height="${H - SHORE + 12}" fill="url(#ev-lake)"/>` +
      `<g filter="url(#evl-mirror)">` +
      `<path d="${mirror(backRange, 0.74)}" fill="#6b4f8a" opacity="0.46"/>` +
      `<path d="${mirror(frontRange, 0.9)}" fill="#2c2c62" opacity="0.72"/>` +
      `<path d="M 214 ${SHORE + 6} h 4 v 26 h -4 Z M 207 ${SHORE + 36} h 12 v 5 h -12 Z M 210 ${SHORE + 47} h 7 v 4 h -7 Z" fill="#ffcf6e" opacity="0.7"/>` +
      `</g>` +
      ripples.join("") +
      glade.join("") +
      `<path d="M 232 ${SHORE - 4} L 256 ${SHORE - 4} L 336 ${SHORE + 25} L 296 ${SHORE + 27} Z" fill="#5a3f66"/>` +
      `<path d="M 296 ${SHORE + 27} L 336 ${SHORE + 25} L 336 ${SHORE + 31} L 296 ${SHORE + 33} Z M 232 ${SHORE - 4} L 296 ${SHORE + 27} L 296 ${SHORE + 33} L 232 ${SHORE + 2} Z" fill="#191a44"/>` +
      `<path d="M 262 ${SHORE + 17} v 14 M 299 ${SHORE + 31} v 17 M 333 ${SHORE + 29} v 16" stroke="#191a44" stroke-width="5" stroke-linecap="round"/>` +
      `<path d="M 292 ${SHORE + 52} h 14 M 328 ${SHORE + 49} h 11 M 256 ${SHORE + 35} h 12" stroke="#1d1f4c" stroke-width="3" stroke-linecap="round" opacity="0.7"/>` +
      boat +
      `</g>`,
  );

  // Near shore: two reed beds, cattails and a few lily pads.
  const reedSeed = hashSeed("evening-reeds");
  const reeds: string[] = [];
  const clump = (offset: number, count: number, x0: number, span: number, tall: number, towards: 1 | -1) => {
    for (let i = offset; i < offset + count; i++) {
      const u = Math.pow(hash2i(i, 1, reedSeed), 1.5);
      const x = x0 + towards * u * span;
      const h = (44 + hash2i(i, 2, reedSeed) * tall) * (1 - u * 0.55);
      const lean = (hash2i(i, 3, reedSeed) - 0.42) * 0.46 * h * towards;
      const by = 660 - hash2i(i, 4, reedSeed) * 12;
      const tone = hash2i(i, 5, reedSeed);
      const fill = tone < 0.5 ? "#0f1734" : tone < 0.8 ? "#1d2c4c" : tone < 0.93 ? "#33506a" : "#b9784f";
      reeds.push(
        `<path d="M ${f(x - 4)} ${f(by)} Q ${f(x + lean * 0.14)} ${f(by - h * 0.66)} ${f(x + lean)} ${f(by - h)} Q ${f(x + lean * 0.3 + 4)} ${f(by - h * 0.55)} ${f(x + 4)} ${f(by)} Z" fill="${fill}"/>`,
      );
      if (i % 11 === 3) {
        const tipX = x + lean * 0.5;
        const tipY = by - h - 12;
        const angle = f((Math.atan2(lean * 0.5, h) * 180) / Math.PI);
        reeds.push(
          `<path d="M ${f(x)} ${f(by)} Q ${f(x + lean * 0.06)} ${f(by - h * 0.6)} ${f(tipX)} ${f(tipY)}" stroke="#131c3a" stroke-width="3" fill="none"/>` +
            `<g transform="rotate(${angle} ${f(tipX)} ${f(tipY)})">` +
            `<path d="M ${f(tipX)} ${f(tipY - 24)} v -16" stroke="#131c3a" stroke-width="2.4" stroke-linecap="round"/>` +
            `<rect x="${f(tipX - 6)}" y="${f(tipY - 25)}" width="12" height="34" rx="6" fill="#6d3440"/>` +
            `<rect x="${f(tipX - 4)}" y="${f(tipY - 22)}" width="4" height="27" rx="2" fill="#d57d52"/>` +
            `</g>`,
        );
      }
    }
  };
  clump(0, 92, -8, 250, 236, 1);
  clump(200, 66, W + 8, 220, 178, -1);
  const pads = ([[262, 612, 27], [318, 630, 18], [224, 590, 15], [806, 628, 22], [756, 612, 13]] as const)
    .map(
      ([x, y, r]) =>
        `<path d="M ${f(x)} ${f(y)} L ${f(x + r * 0.9)} ${f(y - r * 0.18)} A ${f(r)} ${f(r * 0.34)} 0 1 0 ${f(x + r * 0.7)} ${f(y - r * 0.28)} Z" fill="#2d5568"/>` +
        `<path d="M ${f(x - r * 0.7)} ${f(y - r * 0.08)} q ${f(r * 0.6)} ${f(-r * 0.24)} ${f(r * 1.3)} ${f(-r * 0.06)}" stroke="#7fb3a8" stroke-width="2" fill="none" opacity="0.7"/>`,
    )
    .join("");
  const bud =
    `<path d="M 262 609 C 252 598 256 588 263 582 C 270 588 274 598 264 609 Z" fill="#ffe0d2"/>` +
    `<path d="M 262 609 C 248 606 246 598 248 592 C 256 594 261 600 262 609 Z M 264 609 C 278 606 280 598 278 592 C 270 594 265 600 264 609 Z" fill="#f2a0a8"/>`;
  const reedsSvg = wrapSvg(
    blurFilter("evr-edge", 0.6),
    `<g filter="url(#evr-edge)">` +
      pads +
      bud +
      `<path d="M -20 604 C 60 590 150 610 238 662 L -20 662 Z" fill="#0f1734"/>` +
      `<path d="M 808 662 C 872 622 954 606 1044 592 L 1044 662 Z" fill="#0f1734"/>` +
      reeds.join("") +
      // heron waiting in the shallows
      `<path d="M 838 596 L 834 634 M 854 596 L 858 616 L 850 634" stroke="#d9a45c" stroke-width="3.4" fill="none" stroke-linecap="round"/>` +
      `<path d="M 880 576 C 866 556 836 556 822 572 C 810 584 806 590 794 604 C 820 600 850 602 864 594 C 874 590 880 584 880 576 Z" fill="#b9bfe0"/>` +
      `<path d="M 862 566 C 848 576 828 590 794 604 C 830 598 852 592 866 582 Z" fill="#6f75a8"/>` +
      `<path d="M 872 572 C 892 558 878 546 866 536 C 854 524 860 510 874 510" stroke="#c9cdea" stroke-width="7" fill="none" stroke-linecap="round"/>` +
      `<ellipse cx="876" cy="511" rx="10" ry="7" fill="#d5d8f0"/>` +
      `<path d="M 884 509 L 916 516 L 883 516 Z" fill="#e8a94e"/>` +
      `<path d="M 884 507 C 872 502 862 504 852 512 C 864 508 874 510 882 511 Z" fill="#22284e"/>` +
      `<circle cx="879" cy="510" r="1.8" fill="#14193a"/>` +
      `<path d="M 816 638 h 40 M 842 646 h 30" stroke="#a88ab4" stroke-width="2.4" stroke-linecap="round" opacity="0.7"/>` +
      `</g>`,
  );

  return {
    folder: "evening",
    layers: [
      {
        name: "sky",
        svg: skySvg,
        qualityOffset: -8,
        grain: {
          seed: "evening-sky",
          shadowTint: [30, 40, 108],
          highlightTint: [255, 216, 188],
          fineStrength: 0.24,
          toothStrength: 0.05,
          strokeStrength: 0.04,
          strokeStretch: 4,
          strokeAngle: -0.05,
          shadowBoost: 0.4,
          highlightBoost: 0.26,
          midLuma: 0.55,
          edgeRoughness: 0,
          edgeCrispness: 1,
          chromaJitter: 0.07,
          grainMaxY: SHORE,
        },
      },
      {
        name: "cloud",
        svg: cloudSvg,
        grain: {
          seed: "evening-cloud",
          shadowTint: [132, 78, 134],
          highlightTint: [255, 232, 204],
          fineStrength: 0.24,
          toothStrength: 0.07,
          strokeStrength: 0.12,
          strokeStretch: 6.5,
          strokeAngle: -0.03,
          shadowBoost: 0.6,
          highlightBoost: 0.25,
          midLuma: 0.7,
          edgeRoughness: 0.94,
          edgeCrispness: 1.5,
          chromaJitter: 0.05,
        },
      },
      {
        name: "far-shore",
        svg: farShoreSvg,
        grain: {
          seed: "evening-shore",
          shadowTint: [22, 22, 74],
          highlightTint: [240, 170, 176],
          fineStrength: 0.34,
          toothStrength: 0.08,
          strokeStrength: 0.14,
          strokeStretch: 4,
          strokeAngle: 0.5,
          shadowBoost: 0.6,
          highlightBoost: 0.34,
          midLuma: 0.4,
          edgeRoughness: 0.55,
          edgeCrispness: 2.4,
          chromaJitter: 0.08,
        },
      },
      {
        name: "lake",
        svg: lakeSvg,
        qualityOffset: 3,
        grain: {
          seed: "evening-lake",
          shadowTint: [28, 28, 88],
          highlightTint: [255, 210, 168],
          fineStrength: 0.28,
          toothStrength: 0.06,
          strokeStrength: 0.15,
          strokeStretch: 8,
          strokeAngle: 0,
          shadowBoost: 0.5,
          highlightBoost: 0.36,
          midLuma: 0.5,
          edgeRoughness: 0.35,
          edgeCrispness: 2.8,
          chromaJitter: 0.08,
        },
      },
      {
        name: "reeds",
        svg: reedsSvg,
        qualityOffset: 4,
        grain: {
          seed: "evening-reeds",
          shadowTint: [8, 10, 34],
          highlightTint: [168, 150, 196],
          fineStrength: 0.3,
          toothStrength: 0.09,
          strokeStrength: 0.12,
          strokeStretch: 3.4,
          strokeAngle: 1.45,
          shadowBoost: 0.5,
          highlightBoost: 0.3,
          midLuma: 0.3,
          edgeRoughness: 0.4,
          edgeCrispness: 2.5,
          chromaJitter: 0.06,
        },
      },
    ],
  };
}

/* ---------------------------------------------------------------------------- Scene 6: HARBOR */

/** Teal water from above with an irregular wooded coast & dramatic dark tree reflections along the right edge. */
function buildHarborScene(): SceneJob {
  const waterSvg = wrapSvg(
    [
      linGrad(
        "hb-sea",
        [
          [0, "#058a96"],
          [0.54, "#047a88"],
          [1, "#035c69"],
        ],
        'x1="0.1" y1="0" x2="0.9" y2="1"',
      ),
      radGrad(
        "hb-sun",
        [
          [0, "#1ca8b2", 0.34],
          [0.62, "#078490", 0.12],
          [1, "#046875", 0],
        ],
        'cx="0.32" cy="0.38" r="0.52"',
      ),
    ].join(""),
    `<rect width="${W}" height="${H}" fill="url(#hb-sea)"/>` +
      `<rect width="${W}" height="${H}" fill="url(#hb-sun)"/>`,
  );

  // Subtle diagonal sunlit water sheen patches (lightweight & serene, not noisy stripes!)
  const ripplesSvg = wrapSvg(
    [blurFilter("hbr-soft", 12)].join(""),
    `<g filter="url(#hbr-soft)" opacity="0.34">` +
      `<ellipse cx="260" cy="180" rx="190" ry="38" transform="rotate(-12 260 180)" fill="#38cbd0"/>` +
      `<ellipse cx="470" cy="390" rx="220" ry="44" transform="rotate(-8 470 390)" fill="#26b8c0"/>` +
      `<ellipse cx="180" cy="520" rx="160" ry="32" transform="rotate(-10 180 520)" fill="#24b0ba"/>` +
      `</g>`,
  );

  // Graceful sweeping aqua coastal shoal crescent along the right third
  const shoalSvg = wrapSvg(
    [
      blurFilter("hbs-edge", 2.0),
      linGrad("hb-shoal-g", [
        [0, "#24c6c4"],
        [0.52, "#19aeb0"],
        [1, "#0e888e"],
      ]),
    ].join(""),
    `<g filter="url(#hbs-edge)">` +
      `<path d="M 744 -10 C 692 104 664 218 684 334 C 704 448 784 552 894 652 L 1040 652 L 1040 -10 Z" fill="url(#hb-shoal-g)" opacity="0.72"/>` +
      `<path d="M 744 -10 C 692 104 664 218 684 334 C 704 448 784 552 894 652" fill="none" stroke="#6ceae4" stroke-width="11" opacity="0.72"/>` +
      `</g>`,
  );

  // Organic aerial forest canopies (irregular hand-drawn jagged woodland shapes, NOT uniform circles!)
  // plus long, irregular dark conifer reflection shadows stretching down & left over the bright shoal!
  const shadows: string[] = [];
  const canopies: string[] = [];
  const hbSeed = hashSeed("harbor-canopies");
  const shadowCols: readonly (readonly [number, number, number, number])[] = [
    [728, 34, 18, 92],
    [762, 16, 24, 118],
    [806, 48, 28, 126],
    [706, 134, 22, 112],
    [746, 154, 26, 134],
    [792, 178, 30, 146],
    [694, 258, 24, 128],
    [734, 282, 28, 142],
    [778, 314, 26, 132],
    [722, 392, 24, 126],
    [768, 424, 30, 144],
    [818, 468, 28, 138],
    [864, 526, 26, 124],
    [912, 578, 28, 116],
  ];
  for (let i = 0; i < shadowCols.length; i++) {
    const [sx, sy, sw, sh] = shadowCols[i];
    const lean = -18 - hash2i(i, 1, hbSeed) * 20;
    // Irregular tapering vertical-diagonal conifer silhouette reflection in the water
    shadows.push(
      `<path d="M ${f(sx)} ${f(sy)} C ${f(sx - sw * 0.8)} ${f(sy + sh * 0.35)} ${f(sx - sw * 0.5 + lean * 0.5)} ${f(sy + sh * 0.72)} ${f(sx + lean)} ${f(sy + sh)} C ${f(sx + sw * 0.4 + lean * 0.4)} ${f(sy + sh * 0.74)} ${f(sx + sw * 0.8)} ${f(sy + sh * 0.36)} ${f(sx + sw * 0.4)} ${f(sy)} Z" fill="#033e49" opacity="${f(0.56 + hash2i(i, 2, hbSeed) * 0.24)}"/>`,
    );
  }

  // Irregular overlapping organic treetop foliage masses in varied sizes & rich pine-teal shades
  const treeClusters: readonly (readonly [number, number, number, number, string])[] = [
    [838, 42, 74, 62, "#065963"],
    [934, 28, 86, 68, "#054f59"],
    [1010, 74, 72, 66, "#086b74"],
    [796, 138, 66, 56, "#05535d"],
    [886, 124, 82, 72, "#0a747c"],
    [978, 162, 86, 74, "#065c66"],
    [784, 238, 64, 58, "#07636c"],
    [868, 226, 84, 74, "#0c7c84"],
    [966, 266, 82, 72, "#05545e"],
    [810, 342, 68, 58, "#065d67"],
    [906, 354, 88, 76, "#0e858b"],
    [998, 376, 76, 68, "#05515b"],
    [856, 446, 74, 64, "#086c74"],
    [952, 468, 88, 76, "#0d7f86"],
    [914, 560, 76, 66, "#065a64"],
    [996, 598, 86, 74, "#0b767e"],
  ];
  treeClusters.forEach(([cx, cy, rx, ry, col], idx) => {
    canopies.push(`<path d="${organicBlobPath(cx, cy, rx, ry, `ht-${idx}`, 16, 0.26)}" fill="${col}"/>`);
    // Sunlit offset foliage crown highlight inside each irregular canopy
    canopies.push(
      `<path d="${organicBlobPath(cx + rx * 0.16, cy - ry * 0.14, rx * 0.56, ry * 0.52, `hth-${idx}`, 12, 0.24)}" fill="#189ba0" opacity="0.52"/>`,
    );
  });

  const coastSvg = wrapSvg(
    [blurFilter("hbc-edge", 1.4), blurFilter("hbc-shad", 1.8)].join(""),
    `<g filter="url(#hbc-shad)">${shadows.join("")}</g>` +
      `<g filter="url(#hbc-edge)">` +
      `<path d="M 806 -10 C 768 112 752 232 770 338 C 788 438 854 538 946 652 L 1040 652 L 1040 -10 Z" fill="#044a54"/>` +
      canopies.join("") +
      `</g>`,
  );

  return {
    folder: "harbor",
    layers: [
      {
        name: "water",
        svg: waterSvg,
        qualityOffset: -6,
        grain: {
          seed: "harbor-water",
          shadowTint: [2, 66, 78],
          highlightTint: [98, 224, 226],
          fineStrength: 0.28,
          toothStrength: 0.05,
          strokeStrength: 0.08,
          strokeStretch: 6.5,
          strokeAngle: -0.14,
          shadowBoost: 0.48,
          highlightBoost: 0.34,
          midLuma: 0.44,
          edgeRoughness: 0,
          edgeCrispness: 1,
          chromaJitter: 0.05,
        },
      },
      {
        name: "ripples",
        svg: ripplesSvg,
        qualityOffset: -10,
        grain: {
          seed: "harbor-ripples",
          shadowTint: [6, 120, 132],
          highlightTint: [148, 240, 238],
          fineStrength: 0.12,
          toothStrength: 0.04,
          strokeStrength: 0.06,
          strokeStretch: 7.5,
          strokeAngle: -0.12,
          shadowBoost: 0.25,
          highlightBoost: 0.25,
          midLuma: 0.62,
          edgeRoughness: 0,
          edgeCrispness: 1,
          chromaJitter: 0.02,
        },
      },
      {
        name: "shoal",
        svg: shoalSvg,
        grain: {
          seed: "harbor-shoal",
          shadowTint: [6, 116, 124],
          highlightTint: [176, 250, 246],
          fineStrength: 0.26,
          toothStrength: 0.06,
          strokeStrength: 0.1,
          strokeStretch: 5.0,
          strokeAngle: 0.6,
          shadowBoost: 0.45,
          highlightBoost: 0.35,
          midLuma: 0.65,
          edgeRoughness: 0.52,
          edgeCrispness: 2.1,
          chromaJitter: 0.04,
        },
      },
      {
        name: "coast",
        svg: coastSvg,
        qualityOffset: 4,
        grain: {
          seed: "harbor-coast",
          shadowTint: [1, 38, 46],
          highlightTint: [84, 212, 206],
          fineStrength: 0.36,
          toothStrength: 0.1,
          strokeStrength: 0.14,
          strokeStretch: 3.0,
          strokeAngle: -0.45,
          shadowBoost: 0.72,
          highlightBoost: 0.38,
          midLuma: 0.36,
          edgeRoughness: 0.58,
          edgeCrispness: 2.25,
          chromaJitter: 0.06,
        },
      },
    ],
  };
}

/* ---------------------------------------------------------------------------- render pipeline */

async function renderSceneJob(job: SceneJob, workDir: string, outRoot: string): Promise<number> {
  const sceneDir = path.join(outRoot, job.folder);
  fs.mkdirSync(sceneDir, { recursive: true });

  const paintedPngs: { name: string; pngPath: string; webpPath: string; qualityOffset: number }[] = [];

  for (const layer of job.layers) {
    const svgPath = path.join(workDir, `${job.folder}-${layer.name}.svg`);
    const rawPngPath = path.join(workDir, `${job.folder}-${layer.name}-raw.png`);
    const paintedPngPath = path.join(workDir, `${job.folder}-${layer.name}-painted.png`);
    const webpPath = path.join(sceneDir, `${layer.name}.webp`);

    fs.writeFileSync(svgPath, layer.svg, "utf8");
    execFileSync("rsvg-convert", ["-w", String(W), "-h", String(H), "-o", rawPngPath, svgPath]);

    const { data, info } = await sharp(rawPngPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    paintGouacheLayer(data, info.width, info.height, layer.grain);
    await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toFile(paintedPngPath);

    paintedPngs.push({
      name: layer.name,
      pngPath: paintedPngPath,
      webpPath,
      qualityOffset: layer.qualityOffset ?? 0,
    });
  }

  // Fit total scene byte size under MAX_SCENE_BYTES via magick WebP encoding
  let baseQuality = 78;
  let totalBytes = Infinity;
  for (; baseQuality >= 34; baseQuality -= 8) {
    totalBytes = 0;
    for (const item of paintedPngs) {
      const q = Math.max(28, Math.min(90, baseQuality + item.qualityOffset));
      execFileSync("magick", [
        "-limit",
        "memory",
        "256MiB",
        item.pngPath,
        "-quality",
        String(q),
        "-define",
        "webp:method=6",
        "-define",
        "webp:alpha-quality=90",
        item.webpPath,
      ]);
      totalBytes += fs.statSync(item.webpPath).size;
    }
    if (totalBytes <= MAX_SCENE_BYTES) break;
  }

  if (totalBytes > MAX_SCENE_BYTES) {
    throw new Error(`Scene "${job.folder}" is ${(totalBytes / 1024).toFixed(1)} kB, over the 220 kB cap`);
  }

  const parts = paintedPngs
    .map((p) => `${p.name}:${(fs.statSync(p.webpPath).size / 1024).toFixed(1)}kB`)
    .join(" ");
  process.stdout.write(`${job.folder.padEnd(16)} q=${baseQuality}  total=${(totalBytes / 1024).toFixed(1)} kB  (${parts})\n`);
  return totalBytes;
}

async function main() {
  const args = process.argv.slice(2);
  const onlyIdx = args.indexOf("--only");
  const only = onlyIdx >= 0 ? args[onlyIdx + 1] : null;
  const outIdx = args.indexOf("--out");
  const outRoot = outIdx >= 0 ? args[outIdx + 1] : OUT_ROOT;

  const jobs: SceneJob[] = [
    buildMeadowScene("noon"),
    buildMeadowScene("morning"),
    buildMeadowScene("evening"),
    buildCoastScene(),
    buildFlowersScene(),
    buildForestScene(),
    buildEveningScene(),
    buildHarborScene(),
  ];

  const filtered = only ? jobs.filter((j) => j.folder === only) : jobs;
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "meadow-gen-"));
  try {
    for (const job of filtered) {
      await renderSceneJob(job, workDir, outRoot);
    }
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

main().catch((err: unknown) => {
  process.stderr.write(`${err instanceof Error ? (err.stack ?? err.message) : String(err)}\n`);
  process.exitCode = 1;
});
