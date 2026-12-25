/**
 * Shared GLSL ES 3.00 halftone screen and its framework-free TypeScript twin.
 *
 * The screen turns any `0–1` density field into crisp, screen-locked halftone cells across three
 * ink tiers (small dots on paper, a checker of touching squares, and solid ink with tiny paper
 * holes) plus bare paper below threshold.
 *
 * Because GLSL ES 3.00 has no function pointers, callers run it in two explicit steps so the
 * density field is sampled **once per cell center** (producing clean stair-stepped edges rather
 * than blurry partial dots):
 *
 * ```glsl
 * // Concatenate with GLSL_HALFTONE before main() when using useShaderCanvas:
 * uniform float u_cell;   // cell size in CSS px (e.g. 4.0)
 * uniform float u_dpr;    // effective device pixel ratio (canvas.width / clientWidth)
 * uniform float u_steps;  // quantized ink steps (e.g. 3.0 or 5.0)
 * uniform vec3 u_ink;
 * uniform vec3 u_paper;
 *
 * void main() {
 *   // 1. Snap the grid in device pixels and get the fixed cell center + local coords.
 *   HalftoneCell hc = halftoneCell(gl_FragCoord.xy, u_resolution, u_cell, u_dpr);
 *   // 2. Sample your moving density field ONCE at the cell center (hc.centerUv or hc.centerPx).
 *   float density = myField(hc.centerUv, u_time);
 *   // 3. Turn the cell-center density + local cell position into crisp binary ink coverage (0 or 1).
 *   float ink = halftoneCoverage(density, hc.local, u_steps);
 *   fragColor = vec4(mix(u_paper, u_ink, ink), 1.0);
 * }
 * ```
 *
 * Whole-pixel cell snapping for a `4` CSS px cell (`halftoneCellPx(4, dpr)`):
 * - `dpr = 1`   -> `4` device px (`4×4` cell): `2×2` dot (25%), `2×2` touching checker (50%), `2×2` paper hole (75%).
 * - `dpr = 1.5` -> `6` device px (`6×6` cell): `2×2` or 12-px dot (11%–33%), `3×3` touching checker (50%), 12-px or `2×2` paper hole (67%–89%).
 * - `dpr = 2`   -> `8` device px (`8×8` cell): `2×2`, 12-px or `4×4` dot (6%–25%), `4×4` touching checker (50%), `4×4`, 12-px or `2×2` paper hole (75%–94%).
 */

/**
 * Shared halftone thresholds and dot/hole radii interpolated into `GLSL_HALFTONE` and read by
 * the TypeScript functions so WebGL and 2D-canvas fallbacks cannot drift.
 */
export const HALFTONE_THRESHOLDS = {
  /** Minimum snapped cell size in whole device pixels (a 2×2 cell is the smallest checker). */
  minCellPx: 2,
  /** Densities strictly below this threshold render as bare paper (`0` coverage). */
  paper: 0.08,
  /** Quantized level where low-tier dots transition to the mid-tier touching-square checker. */
  midTier: 1 / 3,
  /** Quantized level where the mid-tier checker transitions to high-tier solid ink with paper holes. */
  highTier: 2 / 3,
  /** Smallest dot/hole radius in normalized cell units; stays visible on a `4×4` device-pixel cell. */
  minRadius: 0.18,
  /** Largest dot/hole radius in normalized cell units; stays clearly below the 50% checker tier. */
  maxRadius: 0.3,
  /** Default number of quantized ink steps when omitted in TypeScript helpers. */
  defaultSteps: 3,
} as const;

/** Cell geometry returned by `halftoneCell`, matching the GLSL `HalftoneCell` struct. */
export interface HalftoneCell {
  /** Cell center in normalized `[0, 1]` UV space (matches `v_uv` and `u_mouse` in `useShaderCanvas`). */
  centerUv: readonly [number, number];
  /** Cell center in device pixels (same space as `gl_FragCoord.xy`). */
  centerPx: readonly [number, number];
  /** Normalized position within the cell in `[0, 1)`. */
  local: readonly [number, number];
  /** Integer cell coordinates on the screen-locked grid. */
  index: readonly [number, number];
  /** Snapped cell size in whole device pixels (`>= 2`). */
  sizePx: number;
}

const glslFloat = (value: number): string => (Number.isInteger(value) ? `${value}.0` : value.toFixed(7));

/**
 * GLSL ES 3.00 halftone screen chunk providing:
 * - `struct HalftoneCell` (`centerUv`, `centerPx`, `local`, `index`, `sizePx`)
 * - `halftoneCellPx(float cellCssPx, float dpr)`
 * - `halftoneCell(vec2 fragCoord, vec2 resolution, float cellCssPx, float dpr)`
 * - `halftoneQuantize(float density, float inkSteps)`
 * - `halftoneCoverage(float density, vec2 local, float inkSteps)`
 *
 * Call `halftoneCell` first, evaluate your 0–1 density field at `hc.centerUv` (or `hc.centerPx`),
 * then pass that density and `hc.local` to `halftoneCoverage`. All outputs are hard `0.0` or `1.0`
 * (no anti-aliased blur) on a screen-fixed grid snapped to whole device pixels.
 */
export const GLSL_HALFTONE = /* glsl */ `
const float HALFTONE_MIN_CELL_PX = ${glslFloat(HALFTONE_THRESHOLDS.minCellPx)};
const float HALFTONE_PAPER_THRESHOLD = ${glslFloat(HALFTONE_THRESHOLDS.paper)};
const float HALFTONE_MID_TIER = ${glslFloat(HALFTONE_THRESHOLDS.midTier)};
const float HALFTONE_HIGH_TIER = ${glslFloat(HALFTONE_THRESHOLDS.highTier)};
const float HALFTONE_MIN_RADIUS = ${glslFloat(HALFTONE_THRESHOLDS.minRadius)};
const float HALFTONE_MAX_RADIUS = ${glslFloat(HALFTONE_THRESHOLDS.maxRadius)};

struct HalftoneCell {
  vec2 centerUv;
  vec2 centerPx;
  vec2 local;
  vec2 index;
  float sizePx;
};

float halftoneCellPx(float cellCssPx, float dpr) {
  return max(HALFTONE_MIN_CELL_PX, floor(max(cellCssPx, 1.0) * max(dpr, 0.5) + 0.5));
}

HalftoneCell halftoneCell(vec2 fragCoord, vec2 resolution, float cellCssPx, float dpr) {
  float sizePx = halftoneCellPx(cellCssPx, dpr);
  vec2 index = floor(fragCoord / sizePx);
  vec2 originPx = index * sizePx;
  vec2 centerPx = originPx + 0.5 * sizePx;
  vec2 centerUv = centerPx / max(resolution, vec2(1.0));
  vec2 local = (fragCoord - originPx) / sizePx;
  return HalftoneCell(centerUv, centerPx, local, index, sizePx);
}

float halftoneQuantize(float density, float inkSteps) {
  float d = clamp(density, 0.0, 1.0);
  if (d < HALFTONE_PAPER_THRESHOLD) return 0.0;
  float s = max(1.0, floor(inkSteps + 0.5));
  float norm = (d - HALFTONE_PAPER_THRESHOLD) / (1.0 - HALFTONE_PAPER_THRESHOLD);
  float bin = min(s - 1.0, floor(norm * s));
  return (bin + 0.5) / s;
}

float halftoneCoverage(float density, vec2 local, float inkSteps) {
  float level = halftoneQuantize(density, inkSteps);
  if (level <= 0.0) return 0.0;

  vec2 cellUv = fract(local);
  float dist = length(cellUv - 0.5);

  if (level < HALFTONE_MID_TIER) {
    float t = clamp(level / HALFTONE_MID_TIER, 0.0, 1.0);
    float radius = mix(HALFTONE_MIN_RADIUS, HALFTONE_MAX_RADIUS, t);
    return step(dist, radius);
  }

  if (level < HALFTONE_HIGH_TIER) {
    float qx = step(0.5, cellUv.x);
    float qy = step(0.5, cellUv.y);
    return 1.0 - abs(qx - qy);
  }

  float t = clamp((level - HALFTONE_HIGH_TIER) / (1.0 - HALFTONE_HIGH_TIER), 0.0, 1.0);
  float holeRadius = mix(HALFTONE_MAX_RADIUS, HALFTONE_MIN_RADIUS, t);
  return 1.0 - step(dist, holeRadius);
}
`;

const clamp01 = (value: number): number => (value < 0 ? 0 : value > 1 ? 1 : value);

/**
 * Converts a halftone cell size in CSS pixels to whole device pixels (`>= 2`), matching GLSL
 * `halftoneCellPx`. For `cellCssPx = 4`, returns `4` at `dpr = 1`, `6` at `dpr = 1.5`, and `8`
 * at `dpr = 2`.
 */
export function halftoneCellPx(cellCssPx: number, dpr = 1): number {
  const safeCss = Math.max(cellCssPx, 1);
  const safeDpr = Math.max(dpr, 0.5);
  return Math.max(HALFTONE_THRESHOLDS.minCellPx, Math.floor(safeCss * safeDpr + 0.5));
}

/**
 * Computes screen-locked cell coordinates for a device-pixel sample position `(x, y)` on a canvas
 * of size `width × height` in device pixels, matching GLSL `halftoneCell`. Pass pixel centers
 * `(px + 0.5, py + 0.5)` when iterating integer 2D-canvas pixels to match `gl_FragCoord.xy`.
 */
export function halftoneCell(
  x: number,
  y: number,
  width: number,
  height: number,
  cellCssPx: number,
  dpr = 1,
): HalftoneCell {
  const sizePx = halftoneCellPx(cellCssPx, dpr);
  const ix = Math.floor(x / sizePx);
  const iy = Math.floor(y / sizePx);
  const originX = ix * sizePx;
  const originY = iy * sizePx;
  const centerX = originX + 0.5 * sizePx;
  const centerY = originY + 0.5 * sizePx;
  const safeWidth = Math.max(width, 1);
  const safeHeight = Math.max(height, 1);
  return {
    centerUv: [centerX / safeWidth, centerY / safeHeight],
    centerPx: [centerX, centerY],
    local: [(x - originX) / sizePx, (y - originY) / sizePx],
    index: [ix, iy],
    sizePx,
  };
}

/**
 * Quantizes a `0–1` density value into `inkSteps` discrete levels above the paper threshold,
 * matching GLSL `halftoneQuantize`. Returns `0` for bare paper and a bin midpoint in `(0, 1)`
 * otherwise.
 */
export function halftoneQuantize(density: number, inkSteps: number = HALFTONE_THRESHOLDS.defaultSteps): number {
  const d = clamp01(density);
  if (d < HALFTONE_THRESHOLDS.paper) return 0;
  const s = Math.max(1, Math.floor(inkSteps + 0.5));
  const norm = (d - HALFTONE_THRESHOLDS.paper) / (1 - HALFTONE_THRESHOLDS.paper);
  const bin = Math.min(s - 1, Math.floor(norm * s));
  return (bin + 0.5) / s;
}

/**
 * Framework-free TypeScript twin of GLSL `halftoneCoverage` for 2D-canvas fallbacks. Takes a
 * `0–1` density sampled at the cell center plus the normalized cell-local position `(localX,
 * localY)` in `[0, 1)` and returns crisp binary ink coverage (`0` for paper, `1` for ink).
 */
export function halftoneCoverage(
  density: number,
  localX: number,
  localY: number,
  inkSteps: number = HALFTONE_THRESHOLDS.defaultSteps,
): number {
  const level = halftoneQuantize(density, inkSteps);
  if (level <= 0) return 0;

  const ux = localX - Math.floor(localX);
  const uy = localY - Math.floor(localY);
  const dx = ux - 0.5;
  const dy = uy - 0.5;
  const dist = Math.hypot(dx, dy);

  if (level < HALFTONE_THRESHOLDS.midTier) {
    const t = clamp01(level / HALFTONE_THRESHOLDS.midTier);
    const radius = HALFTONE_THRESHOLDS.minRadius + (HALFTONE_THRESHOLDS.maxRadius - HALFTONE_THRESHOLDS.minRadius) * t;
    return dist <= radius ? 1 : 0;
  }

  if (level < HALFTONE_THRESHOLDS.highTier) {
    const qx = ux >= 0.5 ? 1 : 0;
    const qy = uy >= 0.5 ? 1 : 0;
    return 1 - Math.abs(qx - qy);
  }

  const t = clamp01((level - HALFTONE_THRESHOLDS.highTier) / (1 - HALFTONE_THRESHOLDS.highTier));
  const holeRadius =
    HALFTONE_THRESHOLDS.maxRadius + (HALFTONE_THRESHOLDS.minRadius - HALFTONE_THRESHOLDS.maxRadius) * t;
  return dist <= holeRadius ? 0 : 1;
}
