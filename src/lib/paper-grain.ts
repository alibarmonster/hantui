/**
 * Static, seamlessly tiling paper grain as an SVG-noise data URI. Output is deterministic for the
 * same options on both server and client, with neutral mid-gray noise that sits evenly over light
 * and dark flat colours. Never animates.
 */

import { hashSeed } from "@/lib/random";

const TILE_SIZE = 128;
const BASE_FREQUENCY = 0.85;
const NUM_OCTAVES = 2;
const DEFAULT_SEED = 1;
const DEFAULT_SCALE = 1;
const DEFAULT_OPACITY = 0.08;
// Copy the red channel across RGB (full single-channel variance, pure gray) and force alpha to 1.
const NEUTRAL_ALPHA_MATRIX = "1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 0 0 0 0 1";

/** Options for {@link paperGrain}. */
export interface PaperGrainOptions {
  /** Deterministic seed mapped via `hashSeed` to a valid SVG turbulence integer. @default 1 */
  seed?: string | number;
  /** Grain size multiplier (`1` is fine paper tooth, `2` is coarser). Must be finite and `> 0`. @default 1 */
  scale?: number;
  /** Tile opacity, clamped to `[0, 1]` (non-finite values become `0`). @default 0.08 */
  opacity?: number;
}

function encodeCssDataUri(svg: string): string {
  return (
    "data:image/svg+xml," +
    encodeURIComponent(svg).replace(/['()]/g, (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`)
  );
}

/**
 * Generates a static, seamlessly tiling SVG-noise data URI for use as a CSS background overlay.
 *
 * Returns a raw `data:image/svg+xml,...` URI **without** a `url(...)` wrapper, encoded to be safe
 * inside quoted or unquoted CSS `url(...)` values and `<img src>`.
 *
 * @example
 * style={{ backgroundImage: `url("${paperGrain({ seed: "poster", opacity: 0.08 })}")` }}
 */
export function paperGrain({
  seed = DEFAULT_SEED,
  scale = DEFAULT_SCALE,
  opacity = DEFAULT_OPACITY,
}: PaperGrainOptions = {}): string {
  if (!Number.isFinite(scale) || scale <= 0) {
    throw new RangeError(`paperGrain: scale must be a finite positive number, received ${scale}`);
  }

  const safeOpacity = Number.isFinite(opacity) ? Math.min(1, Math.max(0, opacity)) : 0;
  const opacityAttr = safeOpacity.toFixed(4).replace(/\.?0+$/, "") || "0";

  // Mask to 31-bit non-negative int so every SVG engine accepts the seed without signed overflow.
  const svgSeed = hashSeed(seed) & 0x7fffffff;

  // Pick an exact integer cycle count across the 128px user-space filter region so both fractal
  // octaves wrap seamlessly and `cycles / 128` stays an exact terminating binary fraction.
  const cycles = Math.max(1, Math.min(TILE_SIZE * 2, Math.round((TILE_SIZE * BASE_FREQUENCY) / scale)));
  const baseFrequency = cycles / TILE_SIZE;

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE_SIZE}" height="${TILE_SIZE}" viewBox="0 0 ${TILE_SIZE} ${TILE_SIZE}">` +
    `<filter id="n" x="0" y="0" width="${TILE_SIZE}" height="${TILE_SIZE}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">` +
    `<feTurbulence type="fractalNoise" baseFrequency="${baseFrequency}" numOctaves="${NUM_OCTAVES}" seed="${svgSeed}" stitchTiles="stitch"/>` +
    `<feColorMatrix type="matrix" values="${NEUTRAL_ALPHA_MATRIX}"/>` +
    `</filter>` +
    `<rect width="${TILE_SIZE}" height="${TILE_SIZE}" filter="url(#n)" opacity="${opacityAttr}"/>` +
    `</svg>`;

  return encodeCssDataUri(svg);
}
