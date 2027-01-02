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

/** Pink flower field with rows running to the horizon, teal hills, cypress trees and golden meadow foreground. */
function buildFlowersScene(): SceneJob {
  const skySvg = wrapSvg(
    [
      linGrad("fl-sky", [
        [0, "#ea7eab"],
        [0.45, "#f59bc0"],
        [0.72, "#fbb8d2"],
        [1, "#fcc8dc"],
      ]),
    ].join(""),
    `<rect width="${W}" height="${H}" fill="url(#fl-sky)"/>`,
  );

  const cloudSvg = wrapSvg(
    [blurFilter("flc-soft", 5.5)].join(""),
    `<g filter="url(#flc-soft)">` +
      `<path d="M 110 156 C 148 124 214 114 276 130 C 314 108 386 106 436 130 C 480 120 538 126 574 148 C 602 146 626 152 642 162 L 94 162 Z" fill="#fff4f7" opacity="0.95"/>` +
      `<path d="M 112 152 C 216 146 392 144 598 152 L 634 162 L 98 162 Z" fill="#f7c8d9" opacity="0.58"/>` +
      `<path d="M 738 142 C 778 118 846 112 908 126 C 948 116 994 122 1032 140 L 1032 152 L 724 152 Z" fill="#fff3f6" opacity="0.9"/>` +
      `<ellipse cx="52" cy="128" rx="76" ry="18" fill="#fff4f7" opacity="0.88"/>` +
      `</g>`,
  );

  const farSil = organicRidgePath(
    [
      [-16, 268],
      [92, 286],
      [212, 304],
      [348, 326],
      [482, 344],
      [608, 330],
      [738, 310],
      [868, 294],
      [964, 302],
      [1040, 292],
    ],
    416,
    "flowers-far-hills",
    3.4,
  );
  const nearHillSil = organicRidgePath(
    [
      [-16, 292],
      [126, 308],
      [278, 332],
      [432, 356],
      [584, 366],
      [718, 354],
      [848, 328],
      [958, 310],
      [1040, 304],
    ],
    420,
    "flowers-near-hills",
    3.0,
  );

  const farHillsSvg = wrapSvg(
    [
      blurFilter("flh-edge", 1.1),
      blurFilter("flh-soft", 4),
      linGrad("fl-hill-a", [
        [0, "#3a98d4"],
        [1, "#1e6aa8"],
      ]),
      linGrad("fl-hill-b", [
        [0, "#156e78"],
        [1, "#0d4954"],
      ]),
    ].join(""),
    `<g filter="url(#flh-edge)">` +
      `<path d="${farSil}" fill="url(#fl-hill-a)"/>` +
      `<path d="${nearHillSil}" fill="url(#fl-hill-b)"/>` +
      `<g filter="url(#flh-soft)" opacity="0.55">` +
      `<path d="M 660 330 C 760 310 854 294 940 302 L 990 368 L 620 368 Z" fill="#0d4a58"/>` +
      `<path d="M 28 296 C 140 312 248 334 360 358 L 280 390 L 0 380 Z" fill="#1e808a"/>` +
      `</g>` +
      `<path d="M 102 312 C 98 286 101 258 106 234 C 111 258 114 286 110 312 Z" fill="#0d424a"/>` +
      `<path d="M 128 316 C 125 296 127 274 131 256 C 135 274 137 296 134 316 Z" fill="#114f58"/>` +
      `<path d="M 78 308 C 75 292 77 278 80 266 C 83 278 85 292 82 308 Z" fill="#0c3c44"/>` +
      `</g>`,
  );

  // Perspective coral-pink flower rows sweeping cleanly toward horizon + hand-painted petal specks (NO dashes!)
  const rowPaths: string[] = [];
  const vpX = 975;
  const vpY = 398;
  for (let i = 0; i < 14; i++) {
    const t = i / 13;
    const startY = 310 + t * 238;
    const midX = 430 + t * 90;
    const midY = startY + (vpY - startY) * 0.44 - 18 * (1 - t);
    const width = 3.5 + t * 13;
    const fill = i % 2 === 0 ? "#c42849" : "#dc3e60";
    rowPaths.push(
      `<path d="M -20 ${f(startY)} Q ${f(midX)} ${f(midY)} ${vpX + 80} ${f(vpY + t * 18)}" fill="none" stroke="${fill}" stroke-width="${f(width)}" opacity="${f(0.55 + t * 0.35)}"/>`,
    );
  }
  for (let i = 0; i < 10; i++) {
    const t = i / 9;
    const bx = 260 + t * 790;
    const cpx = bx + (vpX - bx) * 0.25 - 60 * (1 - t);
    const cpy = 528 - t * 28;
    const stroke = i % 2 === 0 ? "#b82346" : "#d93c5e";
    rowPaths.push(
      `<path d="M ${f(bx)} 656 Q ${f(cpx)} ${f(cpy)} ${f(vpX + 40)} ${f(vpY + 12 + t * 14)}" fill="none" stroke="${stroke}" stroke-width="${f(11 - t * 3)}" opacity="0.68"/>`,
    );
  }
  // Organic painted coral/crimson/blush petal flecks scattered along the foreground pink rows
  const pinkSeed = hashSeed("flowers-pink-petals");
  const pinkFlecks: string[] = [];
  for (let i = 0; i < 180; i++) {
    const u = hash2i(i, 1, pinkSeed);
    const v = hash2i(i, 2, pinkSeed);
    const px = 280 + u * 750;
    const py = 415 + v * 230;
    const depth = (py - 410) / 235;
    const rx = 2.0 + depth * 3.8;
    const ry = 1.6 + depth * 3.2;
    const c = hash2i(i, 3, pinkSeed) < 0.55 ? "#ff9eb2" : "#ad1c3e";
    pinkFlecks.push(`<ellipse cx="${f(px)}" cy="${f(py)}" rx="${f(rx)}" ry="${f(ry)}" fill="${c}" opacity="0.72"/>`);
  }

  const rowsSvg = wrapSvg(
    [
      blurFilter("flr-edge", 1.1),
      linGrad("fl-pink-field", [
        [0, "#fa7690"],
        [0.45, "#f05874"],
        [1, "#e24364"],
      ]),
    ].join(""),
    `<g filter="url(#flr-edge)">` +
      `<path d="M -16 302 C 260 326 620 364 1040 398 L 1040 656 L -16 656 Z" fill="url(#fl-pink-field)"/>` +
      rowPaths.join("") +
      pinkFlecks.join("") +
      `</g>`,
  );

  // Foreground sunlit yellow-and-emerald tulip bed clipped cleanly inside the green wedge!
  const fgWedge = `M -16 408 C 210 412 430 418 666 424 C 546 486 410 568 294 656 L -16 656 Z`;
  const bloomDots: string[] = [];
  const stems: string[] = [];
  const bloomSeed = hashSeed("flowers-blooms");
  for (let i = 0; i < 190; i++) {
    const u = hash2i(i, 1, bloomSeed);
    const v = hash2i(i, 2, bloomSeed);
    const bx = u * 640 - 10;
    const by = 434 + v * 212;
    const depth = (by - 426) / 220;
    const rx = 2.2 + depth * 4.2;
    const ry = 3.0 + depth * 6.0;
    const tone = hash2i(i, 3, bloomSeed);
    const color = tone < 0.62 ? "#ffe847" : tone < 0.88 ? "#ffca2c" : "#ff6b7c";
    stems.push(`<line x1="${f(bx)}" y1="${f(by + ry)}" x2="${f(bx + (tone - 0.5) * 4)}" y2="${f(by + ry + 8 + depth * 12)}" stroke="#0b4f3d" stroke-width="${f(1.2 + depth * 1.4)}" opacity="0.65"/>`);
    bloomDots.push(`<ellipse cx="${f(bx)}" cy="${f(by)}" rx="${f(rx)}" ry="${f(ry)}" fill="${color}"/>`);
  }

  const fgSvg = wrapSvg(
    [
      blurFilter("flfg-edge", 1.0),
      `<clipPath id="fl-fg-clip"><path d="${fgWedge}"/></clipPath>`,
      linGrad("fl-meadow-g", [
        [0, "#f2db38"],
        [0.24, "#92c42a"],
        [0.58, "#1f8c56"],
        [1, "#0d5e48"],
      ]),
    ].join(""),
    `<g filter="url(#flfg-edge)"><g clip-path="url(#fl-fg-clip)">` +
      `<path d="${fgWedge}" fill="url(#fl-meadow-g)"/>` +
      `<path d="M -16 408 C 210 412 430 418 666 424 C 632 442 586 456 540 468 C 344 456 140 448 -16 444 Z" fill="#fae042" opacity="0.92"/>` +
      stems.join("") +
      bloomDots.join("") +
      `</g></g>`,
  );

  return {
    folder: "flowers",
    layers: [
      {
        name: "sky",
        svg: skySvg,
        qualityOffset: -6,
        grain: {
          seed: "flowers-sky",
          shadowTint: [204, 88, 142],
          highlightTint: [255, 234, 242],
          fineStrength: 0.3,
          toothStrength: 0.05,
          strokeStrength: 0.04,
          strokeStretch: 4,
          strokeAngle: -0.06,
          shadowBoost: 0.4,
          highlightBoost: 0.3,
          midLuma: 0.72,
          edgeRoughness: 0,
          edgeCrispness: 1,
          chromaJitter: 0.06,
          grainMaxY: 360,
        },
      },
      {
        name: "cloud",
        svg: cloudSvg,
        grain: {
          seed: "flowers-cloud",
          shadowTint: [224, 146, 178],
          highlightTint: [255, 250, 252],
          fineStrength: 0.18,
          toothStrength: 0.06,
          strokeStrength: 0.06,
          strokeStretch: 4.5,
          strokeAngle: 0,
          shadowBoost: 0.6,
          highlightBoost: 0.2,
          midLuma: 0.92,
          edgeRoughness: 0.9,
          edgeCrispness: 1.55,
          chromaJitter: 0.03,
        },
      },
      {
        name: "far-hills",
        svg: farHillsSvg,
        grain: {
          seed: "flowers-hills",
          shadowTint: [8, 58, 86],
          highlightTint: [148, 212, 238],
          fineStrength: 0.34,
          toothStrength: 0.08,
          strokeStrength: 0.14,
          strokeStretch: 4.5,
          strokeAngle: 0.18,
          shadowBoost: 0.68,
          highlightBoost: 0.35,
          midLuma: 0.46,
          edgeRoughness: 0.55,
          edgeCrispness: 2.3,
          chromaJitter: 0.07,
        },
      },
      {
        name: "rows",
        svg: rowsSvg,
        qualityOffset: 2,
        grain: {
          seed: "flowers-rows",
          shadowTint: [146, 22, 58],
          highlightTint: [255, 196, 206],
          fineStrength: 0.36,
          toothStrength: 0.08,
          strokeStrength: 0.18,
          strokeStretch: 6.5,
          strokeAngle: (x, y) => Math.atan2(398 - y, 975 - x),
          shadowBoost: 0.65,
          highlightBoost: 0.38,
          midLuma: 0.56,
          edgeRoughness: 0.48,
          edgeCrispness: 2.5,
          chromaJitter: 0.08,
        },
      },
      {
        name: "foreground",
        svg: fgSvg,
        qualityOffset: 2,
        grain: {
          seed: "flowers-fg",
          shadowTint: [8, 72, 52],
          highlightTint: [255, 248, 152],
          fineStrength: 0.34,
          toothStrength: 0.09,
          strokeStrength: 0.14,
          strokeStretch: 3.2,
          strokeAngle: 1.45,
          shadowBoost: 0.62,
          highlightBoost: 0.4,
          midLuma: 0.54,
          edgeRoughness: 0.55,
          edgeCrispness: 2.3,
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

/** Evening field with warm sky: periwinkle-to-peach twilight, golden-rose mountain dome, indigo valley mist, cozy lit cottage, glowing amber-rose meadow. */
function buildEveningScene(): SceneJob {
  const skySvg = wrapSvg(
    [
      linGrad("ev-sky", [
        [0, "#3b6ea8"],
        [0.34, "#6796c9"],
        [0.62, "#c6b8cf"],
        [0.82, "#f4b9a8"],
        [1, "#fdd39a"],
      ]),
      radGrad(
        "ev-glow",
        [
          [0, "#ffe49e", 0.56],
          [0.55, "#f7a8a4", 0.2],
          [1, "#f7a8a4", 0],
        ],
        'cx="0.62" cy="0.56" r="0.55"',
      ),
    ].join(""),
    `<rect width="${W}" height="${H}" fill="url(#ev-sky)"/>` +
      `<rect width="${W}" height="${H}" fill="url(#ev-glow)"/>`,
  );

  const cloudSvg = wrapSvg(
    [blurFilter("evc-soft", 9)].join(""),
    `<g filter="url(#evc-soft)">` +
      `<path d="M 140 156 C 218 118 338 116 426 144 C 482 132 548 136 594 156 C 534 176 416 184 284 180 C 204 178 158 170 140 156 Z" fill="#ffe2cc" opacity="0.86"/>` +
      `<ellipse cx="348" cy="144" rx="110" ry="22" fill="#fff2de" opacity="0.8"/>` +
      `<path d="M 650 130 C 724 106 832 104 926 126 C 870 144 764 152 650 130 Z" fill="#f7c8c2" opacity="0.72"/>` +
      `</g>`,
  );

  const domeSil = organicRidgePath(
    [
      [-16, 266],
      [104, 210],
      [226, 166],
      [348, 198],
      [482, 246],
      [624, 286],
      [764, 260],
      [902, 232],
      [1040, 248],
    ],
    470,
    "evening-dome",
    4.0,
  );

  const farHillsSvg = wrapSvg(
    [
      blurFilter("evh-edge", 2.0),
      blurFilter("evh-soft", 18),
      `<clipPath id="evh-clip"><path d="${domeSil}"/></clipPath>`,
      linGrad(
        "ev-dome-grad",
        [
          [0, "#f7a29e"],
          [0.34, "#f6c98e"],
          [0.64, "#fae034"],
          [1, "#f2b824"],
        ],
        'x1="0" y1="0.2" x2="1" y2="0.6"',
      ),
    ].join(""),
    `<g filter="url(#evh-edge)"><g clip-path="url(#evh-clip)">` +
      `<path d="${domeSil}" fill="url(#ev-dome-grad)"/>` +
      `<g filter="url(#evh-soft)">` +
      `<path d="M -16 266 C 88 212 168 176 226 166 C 276 254 316 336 364 468 L -16 468 Z" fill="#f7969e" opacity="0.72"/>` +
      `<ellipse cx="580" cy="316" rx="340" ry="118" fill="#ffdf24" opacity="0.86"/>` +
      `<ellipse cx="290" cy="436" rx="310" ry="74" fill="#2d3b9e" opacity="0.82"/>` +
      `<ellipse cx="640" cy="442" rx="260" ry="62" fill="#18609c" opacity="0.68"/>` +
      `<ellipse cx="890" cy="426" rx="190" ry="58" fill="#158f68" opacity="0.64"/>` +
      `</g></g></g>`,
  );

  // Painterly organic pastel foliage grove + charming whitewashed farmhouse with chimney & eave shadow
  const nearHillsSvg = wrapSvg(
    [blurFilter("evn-soft", 7), blurFilter("evn-house", 0.65)].join(""),
    `<g filter="url(#evn-soft)">` +
      `<path d="${organicBlobPath(318, 444, 68, 36, "evb1", 14, 0.28)}" fill="#1e3c8a" opacity="0.86"/>` +
      `<path d="${organicBlobPath(406, 448, 54, 34, "evb2", 14, 0.3)}" fill="#d43554" opacity="0.8"/>` +
      `<path d="${organicBlobPath(516, 452, 92, 32, "evb3", 14, 0.28)}" fill="#188c66" opacity="0.78"/>` +
      `<path d="${organicBlobPath(776, 446, 134, 36, "evb4", 16, 0.26)}" fill="#1c9e6c" opacity="0.76"/>` +
      `</g>` +
      `<g filter="url(#evn-house)">` +
      `<polygon points="24,418 112,418 112,468 24,468" fill="#ece2cc"/>` +
      `<rect x="24" y="418" width="88" height="5" fill="#9c8c78" opacity="0.6"/>` +
      `<polygon points="16,420 96,420 82,394 12,394" fill="#ea4435"/>` +
      `<polygon points="82,394 96,420 116,420 100,394" fill="#b82c26"/>` +
      `<rect x="186" y="362" width="11" height="22" fill="#d4c6b0"/>` +
      `<rect x="184" y="360" width="15" height="3.5" fill="#b82c26"/>` +
      `<polygon points="94,404 198,404 198,468 94,468" fill="#f7eedc"/>` +
      `<polygon points="198,404 238,404 238,468 198,468" fill="#d4c6b0"/>` +
      `<rect x="94" y="404" width="144" height="5" fill="#9c8c78" opacity="0.6"/>` +
      `<polygon points="86,406 188,406 170,374 78,374" fill="#ef4636"/>` +
      `<polygon points="170,374 188,406 244,406 218,374" fill="#ba2b24"/>` +
      `<rect x="116" y="420" width="14" height="16" rx="1.5" fill="#f5c636"/>` +
      `<rect x="148" y="420" width="14" height="16" rx="1.5" fill="#3ba868"/>` +
      `<rect x="176" y="420" width="12" height="16" rx="1.5" fill="#f5c636"/>` +
      `<rect x="164" y="446" width="14" height="22" rx="1.5" fill="#df2d44"/>` +
      `<rect x="128" y="448" width="12" height="14" rx="1.5" fill="#2c8c58"/>` +
      `<rect x="52" y="438" width="12" height="14" rx="1.5" fill="#f5c636"/>` +
      `</g>`,
  );

  const fieldSil = organicRidgePath(
    [
      [-16, 464],
      [180, 460],
      [380, 462],
      [580, 456],
      [780, 460],
      [1040, 454],
    ],
    656,
    "evening-field-sil",
    1.8,
  );
  const fieldSvg = wrapSvg(
    [
      blurFilter("evf-edge", 1.2),
      blurFilter("evf-soft", 26),
      `<clipPath id="evf-clip"><path d="${fieldSil}"/></clipPath>`,
      linGrad("ev-field-base", [
        [0, "#fde030"],
        [0.42, "#fca826"],
        [1, "#eb6628"],
      ]),
    ].join(""),
    `<g filter="url(#evf-edge)"><g clip-path="url(#evf-clip)">` +
      `<path d="${fieldSil}" fill="url(#ev-field-base)"/>` +
      `<g filter="url(#evf-soft)">` +
      `<ellipse cx="836" cy="596" rx="310" ry="118" fill="#f25288" opacity="0.82"/>` +
      `<ellipse cx="640" cy="510" rx="190" ry="64" fill="#ffe6b2" opacity="0.62"/>` +
      `<ellipse cx="180" cy="594" rx="280" ry="96" fill="#f26e22" opacity="0.64"/>` +
      `</g></g></g>`,
  );

  return {
    folder: "evening",
    layers: [
      {
        name: "sky",
        svg: skySvg,
        qualityOffset: -6,
        grain: {
          seed: "evening-sky",
          shadowTint: [42, 76, 146],
          highlightTint: [255, 224, 194],
          fineStrength: 0.3,
          toothStrength: 0.05,
          strokeStrength: 0.04,
          strokeStretch: 4.0,
          strokeAngle: -0.05,
          shadowBoost: 0.45,
          highlightBoost: 0.3,
          midLuma: 0.62,
          edgeRoughness: 0,
          edgeCrispness: 1,
          chromaJitter: 0.08,
          grainMaxY: 360,
        },
      },
      {
        name: "cloud",
        svg: cloudSvg,
        grain: {
          seed: "evening-cloud",
          shadowTint: [176, 126, 168],
          highlightTint: [255, 244, 228],
          fineStrength: 0.2,
          toothStrength: 0.07,
          strokeStrength: 0.07,
          strokeStretch: 4.5,
          strokeAngle: -0.08,
          shadowBoost: 0.65,
          highlightBoost: 0.25,
          midLuma: 0.86,
          edgeRoughness: 0.94,
          edgeCrispness: 1.5,
          chromaJitter: 0.05,
        },
      },
      {
        name: "far-hills",
        svg: farHillsSvg,
        grain: {
          seed: "evening-dome",
          shadowTint: [48, 36, 146],
          highlightTint: [255, 242, 166],
          fineStrength: 0.42,
          toothStrength: 0.09,
          strokeStrength: 0.14,
          strokeStretch: 4.2,
          strokeAngle: 0.28,
          shadowBoost: 0.78,
          highlightBoost: 0.38,
          midLuma: 0.64,
          edgeRoughness: 0.68,
          edgeCrispness: 2.0,
          chromaJitter: 0.11,
        },
      },
      {
        name: "near-hills",
        svg: nearHillsSvg,
        qualityOffset: 2,
        grain: {
          seed: "evening-near",
          shadowTint: [28, 38, 118],
          highlightTint: [255, 236, 184],
          fineStrength: 0.32,
          toothStrength: 0.08,
          strokeStrength: 0.1,
          strokeStretch: 3.5,
          strokeAngle: 0.1,
          shadowBoost: 0.6,
          highlightBoost: 0.3,
          midLuma: 0.56,
          edgeRoughness: 0.52,
          edgeCrispness: 2.4,
          chromaJitter: 0.08,
        },
      },
      {
        name: "field",
        svg: fieldSvg,
        qualityOffset: 2,
        grain: {
          seed: "evening-field",
          shadowTint: [198, 42, 74],
          highlightTint: [255, 246, 160],
          fineStrength: 0.4,
          toothStrength: 0.08,
          strokeStrength: 0.14,
          strokeStretch: 5.5,
          strokeAngle: -0.05,
          shadowBoost: 0.65,
          highlightBoost: 0.4,
          midLuma: 0.66,
          edgeRoughness: 0.5,
          edgeCrispness: 2.4,
          chromaJitter: 0.1,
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
