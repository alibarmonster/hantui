import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { hashSeed } from "../src/lib/random";

/**
 * Generates five horizontally tileable atmospheric dusk sky and 3D-raycasted alpine ridge layers
 * into `public/studio/dusk/` as transparent WebP assets totaling at most 160 kB.
 *
 * Each ridge band is raycasted from a periodic 3D ridged-multifractal terrain heightfield with
 * real surface normals, twilight sky/horizon lighting, selective snow-dusted upper crests,
 * luminous mist between dark blue-indigo ranges, a quiet winding canyon river, dark coniferous
 * foreground spurs, and subtle dusk film grain. Every ridge layer tiles seamlessly in X and
 * extends behind nearer layers so parallax motion never reveals gaps. No photo, no real place.
 */

const OUT_DIR = path.join(process.cwd(), "public/studio/dusk");
const MAX_TOTAL_BYTES = 160 * 1024;
const W = 960;
const H = 720;

type RGB = readonly [number, number, number];

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const clampByte = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const smoothstep = (e0: number, e1: number, x: number): number => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

function mixRgb(a: RGB, b: RGB, t: number): [number, number, number] {
  const k = clamp01(t);
  return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
}

/** Shortest signed wrapped distance on [0, 1). */
function wrapDiff(a: number, b: number): number {
  let d = a - b;
  if (d > 0.5) d -= 1;
  if (d < -0.5) d += 1;
  return d;
}

/* -------------------------------------------------------------------------- periodic noise */

function hash2i(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ seed;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

function pNoise2(x: number, y: number, periodX: number, seed: number): number {
  const p = Math.max(1, Math.round(periodX));
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const x0 = ((ix % p) + p) % p;
  const x1 = (x0 + 1) % p;
  const a = hash2i(x0, iy, seed);
  const b = hash2i(x1, iy, seed);
  const c = hash2i(x0, iy + 1, seed);
  const d = hash2i(x1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2(u: number, v: number, fx: number, fy: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let cx = fx;
  let cy = fy;
  for (let o = 0; o < octaves; o++) {
    sum += pNoise2(u * cx, v * cy, cx, seed ^ Math.imul(o + 1, 0x85ebca6b)) * amp;
    norm += amp;
    cx *= 2;
    cy *= 2;
    amp *= 0.5;
  }
  return sum / norm;
}

function ridgedTerrain(u: number, z: number, fx: number, fz: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.54;
  let norm = 0;
  let weight = 1;
  let cx = fx;
  let cz = fz;
  for (let o = 0; o < octaves; o++) {
    const n = pNoise2(u * cx, z * cz, cx, seed ^ Math.imul(o + 1, 0xc2b2ae35));
    let ridge = 1 - Math.abs(n * 2 - 1);
    ridge = Math.pow(ridge, 1.55) * weight;
    weight = clamp01(0.35 + ridge * 1.15);
    sum += ridge * amp;
    norm += amp;
    cx *= 2;
    cz *= 2;
    amp *= 0.48;
  }
  return sum / norm;
}

function addDuskGrain(
  r: number,
  g: number,
  b: number,
  x: number,
  y: number,
  strength: number,
  seed: number,
): [number, number, number] {
  const fine = hash2i(x, y, seed) - 0.5;
  const med = hash2i(x >> 1, y >> 1, seed ^ 0x517cc1b7) - 0.5;
  const chroma = (hash2i(x >> 1, y >> 1, seed ^ 0x2545f491) - 0.5) * strength * 0.22;
  const lum = (fine * 0.55 + med * 0.45) * strength;
  return [r + lum + chroma, g + lum, b + lum - chroma * 0.65];
}

/* -------------------------------------------------------------------------- layer 1: dusk sky */

function renderSky(): Uint8Array {
  const buf = new Uint8Array(W * H * 4);
  const sCloud = hashSeed("dusk-v6-sky-cloud");
  const sGrain = hashSeed("dusk-v6-sky-grain");

  const stops: readonly { y: number; rgb: RGB }[] = [
    { y: 0.0, rgb: [24, 52, 92] },
    { y: 0.18, rgb: [39, 67, 106] },
    { y: 0.36, rgb: [60, 84, 118] },
    { y: 0.48, rgb: [86, 94, 120] },
    { y: 0.545, rgb: [138, 112, 126] },
    { y: 0.595, rgb: [180, 136, 138] },
    { y: 0.648, rgb: [118, 108, 128] },
    { y: 0.74, rgb: [52, 66, 94] },
    { y: 1.0, rgb: [14, 21, 34] },
  ];

  const grad = (ny: number): [number, number, number] => {
    for (let i = 0; i < stops.length - 1; i++) {
      const a = stops[i];
      const b = stops[i + 1];
      if (ny <= b.y) return mixRgb(a.rgb, b.rgb, (ny - a.y) / (b.y - a.y));
    }
    const last = stops[stops.length - 1].rgb;
    return [last[0], last[1], last[2]];
  };

  for (let y = 0; y < H; y++) {
    const ny = y / (H - 1);
    const [bR, bG, bB] = grad(ny);
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const dx = (u - 0.36) * 1.3;
      const dy = (ny - 0.588) * 7.0;
      const glow = Math.exp(-(dx * dx * 1.15 + dy * dy));
      const corner = smoothstep(0.32, 0.96, Math.hypot((u - 0.5) * 1.08, (ny - 0.52) * 1.22));

      const bandMask = smoothstep(0.14, 0.42, ny) * (1 - smoothstep(0.55, 0.65, ny));
      const warp = fbm2(u, ny * 2.4, 4, 4, 3, sCloud ^ 0x19) * 0.12;
      const clouds = smoothstep(0.47, 0.80, fbm2(u + warp * 0.35, ny * 6.0 + warp, 5, 8, 4, sCloud)) * bandMask;

      let r = bR + glow * 30 - corner * 14;
      let g = bG + glow * 15 - corner * 14;
      let b = bB + glow * 8 - corner * 10;

      const cloudTint = mixRgb([66, 84, 112], [194, 148, 150], smoothstep(0.36, 0.59, ny));
      r = lerp(r, cloudTint[0], clouds * 0.28);
      g = lerp(g, cloudTint[1], clouds * 0.28);
      b = lerp(b, cloudTint[2], clouds * 0.28);

      const [gr, gg, gb] = addDuskGrain(r, g, b, x, y, 12.2, sGrain);
      const idx = (y * W + x) * 4;
      buf[idx] = clampByte(gr);
      buf[idx + 1] = clampByte(gg);
      buf[idx + 2] = clampByte(gb);
      buf[idx + 3] = 255;
    }
  }
  return buf;
}

/* -------------------------------------------------------------------------- 3D alpine terrain */

const S_MACRO = hashSeed("dusk-v6-terrain-macro");
const S_WARP = hashSeed("dusk-v6-terrain-warp");
const S_DETAIL = hashSeed("dusk-v6-terrain-detail");
const S_TREE = hashSeed("dusk-v6-terrain-tree");
const S_MIST = hashSeed("dusk-v6-terrain-mist");

function valleyCenterU(z: number): number {
  return 0.42 + Math.sin(z * 2.8 + 0.35) * 0.068 + Math.cos(z * 1.25 - 0.5) * 0.026;
}

interface TerrainSample {
  h: number;
  isRiver: boolean;
  riverGlow: number;
  detail: number;
  forest: number;
  spurRock: number;
  ridgeCrest: number;
}

function sampleTerrain(u: number, z: number, withDetail: boolean): TerrainSample {
  const wu = (fbm2(u, z * 0.34, 3, 2, 2, S_WARP) - 0.5) * 0.09;
  const wz = (fbm2(u + 0.37, z * 0.34, 3, 2, 2, S_WARP ^ 0x55) - 0.5) * 0.28;

  const macro = ridgedTerrain(u + wu, z * 0.45 + wz * 0.24, 5, 2.2, 5, S_MACRO);
  const swell = fbm2(u, z * 0.28, 3, 1.8, 3, S_MACRO ^ 0x91);
  const detail = withDetail ? ridgedTerrain(u, z * 1.15, 18, 9, 3, S_DETAIL) : 0.5;

  const rangeWave = 0.78 + 0.22 * Math.sin(z * 2.55 + Math.sin(u * Math.PI * 2 * 2) * 0.8);
  const distScale = (0.48 + smoothstep(0.65, 5.2, z) * 0.62 + z * 0.04) * rangeWave;
  let h = (macro * 0.68 + swell * 0.34) * distScale + detail * 0.055;

  // Sweep a deep glacial valley through the near-to-mid landscape.
  const dValley = Math.abs(wrapDiff(u, valleyCenterU(z)));
  const canyonStrength = (1 - smoothstep(2.0, 3.6, z)) * smoothstep(0.85, 1.30, z);
  const valleyCut = Math.exp(-(dValley * dValley) / 0.0095) * canyonStrength;
  h *= 1 - valleyCut * 0.76;

  // Dark evergreen foothills framing the bottom edges (z < 1.55) with a gentle valley opening in middle.
  const nearMask = 1 - smoothstep(0.88, 1.60, z);
  const leftSpur = Math.exp(-Math.pow(wrapDiff(u, 0.22), 2) / 0.026);
  const rightSpur = Math.exp(-Math.pow(wrapDiff(u, 0.84), 2) / 0.024);
  const midLow = Math.exp(-Math.pow(wrapDiff(u, 0.52), 2) / 0.018);
  h += (leftSpur * 0.33 + rightSpur * 0.26 + midLow * 0.09) * nearMask;

  // Subtle rocky dusk-lit spine descending the left foreground ridge.
  const spurLine = Math.abs(wrapDiff(u, 0.22 + (z - 0.80) * 0.055));
  const spurRock = Math.exp(-(spurLine * spurLine) / 0.0012) * nearMask * smoothstep(0.36, 0.66, detail);

  // Quiet slender twilight river nestled in the mist of the canyon floor.
  const riverDepthMask = smoothstep(1.12, 1.36, z) * (1 - smoothstep(2.15, 2.72, z));
  const riverHalfW = 0.0024 + (1 - clamp01((z - 1.12) / 1.55)) * 0.0022;
  const riverLevel = 0.11;
  const isRiver = riverDepthMask > 0.05 && dValley < riverHalfW && h < riverLevel + 0.085;
  const riverGlow = riverDepthMask * Math.exp(-(dValley * dValley) / (riverHalfW * riverHalfW * 14));
  if (isRiver) h = riverLevel;

  // Conifer forest canopy along lower ridges & foreground hills.
  const forest = withDetail
    ? fbm2(u, z * 4.8, 52, 24, 3, S_TREE) * (1 - smoothstep(0.48, 0.78, h))
    : 0;
  if (!isRiver && z < 2.2) {
    const spire = Math.pow(pNoise2(u * 185, z * 42, 185, S_TREE ^ 0x21), 2.5);
    h += spire * forest * 0.036 * (1 - smoothstep(1.05, 2.15, z));
  }

  return { h, isRiver, riverGlow, detail, forest, spurRock, ridgeCrest: macro };
}

const LX = -0.68;
const LY = 0.56;
const LZ = -0.47;

interface BandConfig {
  name: string;
  zMin: number;
  zMax: number;
  steps: number;
  grainStrength: number;
  qualityOffset: number;
  hazeBoost: number;
  /** Bottom row (fraction of H) to softly feather the underside of this band so parallax stays gapless. */
  floorFrac: number;
}

function renderTerrainBand(band: BandConfig): Uint8Array {
  const buf = new Uint8Array(W * H * 4);
  const sGrain = hashSeed(`dusk-v6-grain-${band.name}`);

  const camY = 1.24;
  const horizonY = H * 0.586;
  const focalY = H * 0.53;
  const detailed = band.zMin < 4.0;

  const shadowRock: RGB = [13, 20, 35];
  const litRock: RGB = [44, 58, 86];
  const pineDark: RGB = [9, 15, 22];
  const pineMid: RGB = [20, 31, 42];
  const snowShadow: RGB = [82, 96, 122];
  const snowLit: RGB = [188, 192, 206];
  const riverCol: RGB = [104, 124, 152];
  const farHaze: RGB = [58, 72, 102];
  const horizonGlow: RGB = [150, 118, 132];
  const valleyMistCol: RGB = [96, 120, 154];

  const floorRow = Math.min(H, Math.round(H * band.floorFrac));

  for (let x = 0; x < W; x++) {
    const u = x / W;
    let highestY = floorRow;
    let prevR = 14;
    let prevG = 22;
    let prevB = 34;
    let hasPrev = false;

    for (let s = 0; s < band.steps; s++) {
      const frac = s / (band.steps - 1);
      const z = band.zMin * Math.pow(band.zMax / band.zMin, frac);

      const sample = sampleTerrain(u, z, detailed);
      const projY = horizonY - ((sample.h - camY) / z) * focalY;
      const topRow = Math.floor(projY);

      if (topRow >= highestY || topRow >= floorRow) {
        continue;
      }

      const du = 0.002;
      const dz = 0.015 * (0.65 + z * 0.30);
      const hL = sampleTerrain(u - du, z, false).h;
      const hR = sampleTerrain(u + du, z, false).h;
      const hB = sampleTerrain(u, z - dz, false).h;
      const hF = sampleTerrain(u, z + dz, false).h;

      const dHdu = (hR - hL) / (du * 6.5);
      const dHdz = (hF - hB) / (dz * 2.1);
      const invLen = 1 / Math.hypot(dHdu, 1, dHdz);
      const nx = -dHdu * invLen;
      const ny = invLen;
      const nz = -dHdz * invLen;

      const ndotl = clamp01(nx * LX + ny * LY + nz * LZ);
      const slopeSteep = clamp01(1 - ny);

      let r: number;
      let g: number;
      let b: number;

      if (sample.isRiver) {
        const shimmer = 0.85 + fbm2(u, z * 11, 32, 16, 2, S_DETAIL) * 0.22;
        r = riverCol[0] * shimmer;
        g = riverCol[1] * shimmer;
        b = riverCol[2] * shimmer;
      } else {
        const litVal = clamp01(ndotl * 1.18 + (sample.detail - 0.5) * 0.22);
        [r, g, b] = mixRgb(shadowRock, litRock, litVal);

        const treeTint = mixRgb(pineDark, pineMid, clamp01(litVal * 0.72 + sample.forest * 0.35));
        const treeBlend = smoothstep(0.14, 0.68, sample.forest) * (1 - smoothstep(2.4, 4.2, z));
        [r, g, b] = mixRgb([r, g, b], treeTint, treeBlend * 0.88);

        if (sample.spurRock > 0.04) {
          [r, g, b] = mixRgb([r, g, b], [92, 86, 88], sample.spurRock * 0.58);
        }

        // Crisp twilight snow dusting on high upper ridges & summits.
        const snowElev = smoothstep(0.62, 0.88, sample.h + sample.detail * 0.14 - slopeSteep * 0.18);
        const snowPatch = smoothstep(0.44, 0.76, sample.ridgeCrest + sample.detail * 0.22);
        const snowMask = snowElev * snowPatch * smoothstep(1.70, 2.50, z) * (1 - smoothstep(4.3, 5.5, z));
        const snowCol = mixRgb(snowShadow, snowLit, clamp01(ndotl * 1.28 + 0.10));
        [r, g, b] = mixRgb([r, g, b], snowCol, snowMask * 0.84);
      }

      // Luminous misty saddles pooling between dark blue mountain chains.
      const mistNoise = fbm2(u + z * 0.035, z * 0.8, 5, 3, 3, S_MIST);
      const lowAlt = 1 - smoothstep(0.14, 0.54, sample.h);
      const mistBand = smoothstep(1.05, 2.0, z) * (1 - smoothstep(4.2, 5.8, z));
      const valleyMist = clamp01(lowAlt * (0.44 + mistNoise * 0.64) * mistBand + sample.riverGlow * 0.26);
      [r, g, b] = mixRgb([r, g, b], valleyMistCol, valleyMist * 0.68);

      // Exponential atmospheric perspective toward the dusk horizon.
      const distFog = clamp01(1 - Math.exp(-Math.max(0, z - 0.95) * (0.24 + band.hazeBoost)));
      const warmHorizon = smoothstep(0.54, 1.0, sample.h) * smoothstep(3.6, 6.8, z) * 0.34;
      const hazeCol = mixRgb(farHaze, horizonGlow, warmHorizon);
      [r, g, b] = mixRgb([r, g, b], hazeCol, distFog * 0.84);

      const yStart = Math.max(0, topRow);
      const yEnd = Math.min(floorRow, highestY);
      const span = Math.max(1, yEnd - yStart);

      // For the first slice touching floorRow on far/mid bands, blend gently down into haze instead of a harsh cut.
      for (let y = yStart; y < yEnd; y++) {
        const tSpan = hasPrev ? clamp01((y - yStart) / span) : 0;
        let pr = hasPrev ? lerp(r, prevR, tSpan * 0.55) : lerp(r, valleyMistCol[0] * 0.65, tSpan * 0.55);
        let pg = hasPrev ? lerp(g, prevG, tSpan * 0.55) : lerp(g, valleyMistCol[1] * 0.65, tSpan * 0.55);
        let pb = hasPrev ? lerp(b, prevB, tSpan * 0.55) : lerp(b, valleyMistCol[2] * 0.68, tSpan * 0.55);

        if (y === yStart && z > 2.4) {
          const rim = smoothstep(2.4, 6.0, z) * 14;
          pr += rim * 1.18;
          pg += rim * 0.72;
          pb += rim * 0.82;
        }

        const [gr, gg, gb] = addDuskGrain(pr, pg, pb, x, y, band.grainStrength, sGrain);
        const idx = (y * W + x) * 4;
        if (buf[idx + 3] === 0) {
          buf[idx] = clampByte(gr);
          buf[idx + 1] = clampByte(gg);
          buf[idx + 2] = clampByte(gb);
          buf[idx + 3] = 255;
        }
      }

      prevR = r;
      prevG = g;
      prevB = b;
      hasPrev = true;
      highestY = Math.min(highestY, Math.max(0, topRow));
      if (highestY <= 0) break;
    }

    if (highestY > 0 && highestY < floorRow) {
      const idx = (highestY * W + x) * 4;
      if (buf[idx + 3] === 255) {
        buf[idx + 3] = 212;
      }
    }
  }

  return buf;
}

/* -------------------------------------------------------------------------- pipeline */

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "dusk-ridges-"));

  const bands: readonly BandConfig[] = [
    { name: "ridge-far", zMin: 4.1, zMax: 8.2, steps: 220, grainStrength: 8.0, qualityOffset: -2, hazeBoost: 0.06, floorFrac: 0.86 },
    { name: "ridge-mid", zMin: 2.25, zMax: 4.25, steps: 260, grainStrength: 8.2, qualityOffset: 4, hazeBoost: 0.01, floorFrac: 0.94 },
    { name: "ridge-valley", zMin: 1.25, zMax: 2.38, steps: 260, grainStrength: 7.8, qualityOffset: 4, hazeBoost: -0.02, floorFrac: 1.0 },
    { name: "ridge-near", zMin: 0.62, zMax: 1.32, steps: 220, grainStrength: 7.2, qualityOffset: 2, hazeBoost: -0.06, floorFrac: 1.0 },
  ];

  const layers: { name: string; rgba: Uint8Array; qualityOffset: number }[] = [
    { name: "sky", rgba: renderSky(), qualityOffset: 2 },
    ...bands.map((band) => ({
      name: band.name,
      rgba: renderTerrainBand(band),
      qualityOffset: band.qualityOffset,
    })),
  ];

  try {
    const pngPaths: { name: string; png: string; webp: string; qualityOffset: number }[] = [];
    for (const layer of layers) {
      const png = path.join(workDir, `${layer.name}.png`);
      const webp = path.join(OUT_DIR, `${layer.name}.webp`);
      await sharp(layer.rgba, { raw: { width: W, height: H, channels: 4 } }).png().toFile(png);
      pngPaths.push({ name: layer.name, png, webp, qualityOffset: layer.qualityOffset });
    }

    let baseQuality = 86;
    let totalBytes = Infinity;
    for (; baseQuality >= 34; baseQuality -= 4) {
      totalBytes = 0;
      for (const item of pngPaths) {
        const q = Math.max(30, Math.min(92, baseQuality + item.qualityOffset));
        execFileSync("magick", [
          "-limit",
          "memory",
          "256MiB",
          item.png,
          "-quality",
          String(q),
          "-define",
          "webp:method=6",
          "-define",
          "webp:alpha-quality=90",
          item.webp,
        ]);
        totalBytes += fs.statSync(item.webp).size;
      }
      if (totalBytes <= MAX_TOTAL_BYTES) break;
    }

    if (totalBytes > MAX_TOTAL_BYTES) {
      throw new Error(`Dusk layers total ${(totalBytes / 1024).toFixed(1)} kB, over 160 kB cap`);
    }

    const breakdown = pngPaths
      .map((item) => `${item.name}:${(fs.statSync(item.webp).size / 1024).toFixed(1)}kB`)
      .join("  ");
    process.stdout.write(`dusk layers  q=${baseQuality}  total=${(totalBytes / 1024).toFixed(1)} kB  (${breakdown})\n`);
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

main().catch((err: unknown) => {
  process.stderr.write(`${err instanceof Error ? (err.stack ?? err.message) : String(err)}\n`);
  process.exitCode = 1;
});
