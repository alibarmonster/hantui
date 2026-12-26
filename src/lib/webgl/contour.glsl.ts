/**
 * Shared GLSL ES 3.00 contour drawing for a height field, its TypeScript twin and a marching
 * squares helper for SVG fallbacks.
 *
 * - **Lines**: thin contour lines of constant screen width, with an optional stronger every-Nth.
 * - **Bands**: filled alternating bands whose edges are torn, like a dry brush.
 *
 * Both take the height and the `interval` between levels, and read the slope from screen-space
 * derivatives, so line width and edge roughness stay the same in pixels on steep and gentle ground.
 *
 * ```glsl
 * // Concatenate GLSL_CONTOUR before main() when using useShaderCanvas:
 * void main() {
 *   float h = myHeight(gl_FragCoord.xy);          // smooth, computed for every pixel
 *   float ink = contourLines(h, 0.1, 1.25 * u_dpr, 4.0);
 *   // or: float ink = contourBands(h, 0.1, gl_FragCoord.xy / u_dpr, 2.5 * u_dpr, 7.0);
 *   fragColor = vec4(mix(u_paper, u_ink, ink), 1.0);
 * }
 * ```
 *
 * Call them outside of branches that differ between neighbouring pixels: they use `dFdx`/`dFdy`.
 */

/** Limits and torn-edge shape shared by the GLSL chunk and the TypeScript twin. */
export const CONTOUR = {
  /** Slope, in levels per device pixel, under which ground counts as flat and draws no line. */
  flatSlope: 0.001,
  /** Slope from which lines or bands start to merge into a tone instead of aliasing. */
  denseSlope: 0.25,
  /** Slope at which they are fully merged (two pixels per level). */
  solidSlope: 0.5,
  /** Width multiplier of every Nth line. */
  strongScale: 1.8,
  /** Largest shift of a torn edge, in levels, so dense bands never break into speckle. */
  maxTear: 0.35,
  /** Size of the broad torn-edge noise in CSS px. */
  tearScale: 9,
  /** Size of the fine torn-edge noise in CSS px. */
  tearGrain: 2.5,
} as const;

const glslFloat = (value: number): string => (Number.isInteger(value) ? `${value}.0` : value.toFixed(7));

/**
 * GLSL ES 3.00 chunk: `contourLineCoverage`, `contourBandCoverage`, `contourTear` (pure maths) and
 * `contourLines`, `contourBands` (derivative based). Integers are `highp` so the torn edges match
 * the TypeScript twin on every GPU.
 *
 * ```ts
 * const fragment = `${GLSL_CONTOUR}
 * void main() {
 *   float h = length(v_uv - 0.5);
 *   fragColor = vec4(vec3(contourLines(h, 0.05, 2.0, 4.0)), 1.0);
 * }`;
 * ```
 */
export const GLSL_CONTOUR = /* glsl */ `
const float CONTOUR_FLAT_SLOPE = ${glslFloat(CONTOUR.flatSlope)};
const float CONTOUR_DENSE_SLOPE = ${glslFloat(CONTOUR.denseSlope)};
const float CONTOUR_SOLID_SLOPE = ${glslFloat(CONTOUR.solidSlope)};
const float CONTOUR_STRONG_SCALE = ${glslFloat(CONTOUR.strongScale)};
const float CONTOUR_MAX_TEAR = ${glslFloat(CONTOUR.maxTear)};
const float CONTOUR_TEAR_SCALE = ${glslFloat(CONTOUR.tearScale)};
const float CONTOUR_TEAR_GRAIN = ${glslFloat(CONTOUR.tearGrain)};

float contourHash(highp ivec2 p, highp uint seed) {
  highp uint h = (uint(p.x) * 0x27d4eb2du) ^ (uint(p.y) * 0x165667b1u) ^ (seed * 0x9e3779b9u);
  h = (h ^ (h >> 15u)) * 0x2c1b3c6du;
  h = (h ^ (h >> 12u)) * 0x297a2d39u;
  h ^= h >> 15u;
  return float(h >> 8u) / 16777216.0;
}

float contourValueNoise(vec2 p, highp uint seed) {
  vec2 base = floor(p);
  vec2 f = p - base;
  vec2 u = f * f * (3.0 - 2.0 * f);
  highp ivec2 i = ivec2(base);
  float a = contourHash(i, seed);
  float b = contourHash(i + ivec2(1, 0), seed);
  float c = contourHash(i + ivec2(0, 1), seed);
  float d = contourHash(i + ivec2(1, 1), seed);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float contourTear(vec2 posCss, float seed) {
  highp uint s = uint(max(seed, 0.0));
  float broad = contourValueNoise(posCss / CONTOUR_TEAR_SCALE, s);
  float fine = contourValueNoise(posCss / CONTOUR_TEAR_GRAIN, s + 1u);
  return (broad - 0.5) * 1.3 + (fine - 0.5) * 0.9;
}

float contourLineCoverage(float level, float slope, float widthPx, float every) {
  float nearest = floor(level + 0.5);
  float width = widthPx;
  if (every >= 1.0 && mod(nearest, every) < 0.5) width *= CONTOUR_STRONG_SCALE;
  float distPx = abs(level - nearest) / max(slope, CONTOUR_FLAT_SLOPE);
  float crisp = clamp(0.5 * width + 0.5 - distPx, 0.0, 1.0);
  float tone = clamp(widthPx * slope, 0.0, 1.0);
  float merged = smoothstep(CONTOUR_DENSE_SLOPE, CONTOUR_SOLID_SLOPE, slope);
  return mix(crisp, tone, merged) * smoothstep(0.5 * CONTOUR_FLAT_SLOPE, CONTOUR_FLAT_SLOPE, slope);
}

float contourBandCoverage(float level, float slope, vec2 posCss, float roughPx, float seed) {
  float shift = min(roughPx * slope, CONTOUR_MAX_TEAR);
  float torn = level + contourTear(posCss, seed) * shift;
  float wrapped = fract((torn - 0.5) * 0.5);
  float inside = 0.5 - 2.0 * min(wrapped, 1.0 - wrapped);
  float crisp = clamp(0.5 + inside / max(slope, 0.000001), 0.0, 1.0);
  return mix(crisp, 0.5, smoothstep(CONTOUR_DENSE_SLOPE, CONTOUR_SOLID_SLOPE, slope));
}

float contourLines(float height, float interval, float widthPx, float every) {
  float level = height / interval;
  float slope = length(vec2(dFdx(level), dFdy(level)));
  return contourLineCoverage(level, slope, widthPx, every);
}

float contourBands(float height, float interval, vec2 posCss, float roughPx, float seed) {
  float level = height / interval;
  float slope = length(vec2(dFdx(level), dFdy(level)));
  return contourBandCoverage(level, slope, posCss, roughPx, seed);
}
`;

const clamp = (value: number, min: number, max: number): number => (value < min ? min : value > max ? max : value);

const smoothstep = (from: number, to: number, value: number): number => {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};

const hash = (x: number, y: number, seed: number): number => {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(seed, 0x9e3779b9);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 8) / 16777216;
};

const valueNoise = (x: number, y: number, seed: number): number => {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, seed);
  const b = hash(ix + 1, iy, seed);
  const c = hash(ix, iy + 1, seed);
  const d = hash(ix + 1, iy + 1, seed);
  const top = a + (b - a) * ux;
  return top + (c + (d - c) * ux - top) * uy;
};

/**
 * Seeded torn-edge offset, roughly `-1…1`, at a position in CSS px. Twin of GLSL `contourTear`.
 *
 * ```ts
 * const wobble = contourTear(x, y, 7) * 3; // ±3 px
 * ```
 */
export function contourTear(x: number, y: number, seed = 0): number {
  const s = Math.floor(Math.max(seed, 0)) >>> 0;
  const broad = valueNoise(x / CONTOUR.tearScale, y / CONTOUR.tearScale, s);
  const fine = valueNoise(x / CONTOUR.tearGrain, y / CONTOUR.tearGrain, s + 1);
  return (broad - 0.5) * 1.3 + (fine - 0.5) * 0.9;
}

/**
 * Twin of GLSL `contourLines` / `contourLineCoverage`. `level` is `height / interval`, `slope` is
 * how much `level` changes per pixel, `widthPx` is in the same pixels, and `every` (when `>= 1`)
 * makes each Nth line stronger.
 *
 * ```ts
 * const level = h(x, y) / 0.1;
 * const slope = Math.hypot(h(x + 1, y) / 0.1 - level, h(x, y + 1) / 0.1 - level);
 * const ink = contourLineCoverage(level, slope, 1.25, 4);
 * ```
 */
export function contourLineCoverage(level: number, slope: number, widthPx = 1, every = 0): number {
  const nearest = Math.floor(level + 0.5);
  const strong = every >= 1 && ((nearest % every) + every) % every < 0.5;
  const width = strong ? widthPx * CONTOUR.strongScale : widthPx;
  const distPx = Math.abs(level - nearest) / Math.max(slope, CONTOUR.flatSlope);
  const crisp = clamp(0.5 * width + 0.5 - distPx, 0, 1);
  const tone = clamp(widthPx * slope, 0, 1);
  const merged = smoothstep(CONTOUR.denseSlope, CONTOUR.solidSlope, slope);
  return (crisp + (tone - crisp) * merged) * smoothstep(0.5 * CONTOUR.flatSlope, CONTOUR.flatSlope, slope);
}

/**
 * Twin of GLSL `contourBands` / `contourBandCoverage`: coverage of the inked bands (those where
 * `floor(level)` is even). `(x, y)` is in CSS px and only drives the torn edge; `roughPx` is in the
 * pixels `slope` is measured in.
 *
 * ```ts
 * const ink = contourBandCoverage(level, slope, x, y, 2.5, 7);
 * ```
 */
export function contourBandCoverage(
  level: number,
  slope: number,
  x: number,
  y: number,
  roughPx = 0,
  seed = 0,
): number {
  const shift = Math.min(roughPx * slope, CONTOUR.maxTear);
  const torn = level + contourTear(x, y, seed) * shift;
  const half = (torn - 0.5) * 0.5;
  const wrapped = half - Math.floor(half);
  const inside = 0.5 - 2 * Math.min(wrapped, 1 - wrapped);
  const crisp = clamp(0.5 + inside / Math.max(slope, 0.000001), 0, 1);
  return crisp + (0.5 - crisp) * smoothstep(CONTOUR.denseSlope, CONTOUR.solidSlope, slope);
}

/** A height field sampled on a regular grid, row by row. */
export interface ContourGrid {
  /** `cols × rows` heights, row-major. */
  values: ArrayLike<number>;
  /** Samples per row (at least 2). */
  cols: number;
  /** Number of rows (at least 2). */
  rows: number;
  /** SVG width the first and last column span. */
  width: number;
  /** SVG height the first and last row span. */
  height: number;
}

/**
 * Marching squares: SVG path data of the contour at one `level`, with segments joined into
 * polylines and y pointing down (row 0 on top). With `closed`, the area outside the grid counts as
 * lower than `level`, so every path closes along the border and can be filled.
 *
 * ```tsx
 * <path d={contourPath({ values, cols: 80, rows: 50, width: 800, height: 500 }, 0.4)} fill="none" />
 * ```
 */
export function contourPath(grid: ContourGrid, level: number, closed = false): string {
  const { values, cols, rows, width, height } = grid;
  if (cols < 2 || rows < 2) return "";
  const pad = closed ? 1 : 0;
  const stride = cols + 2 * pad;
  const at = (x: number, y: number): number =>
    x < 0 || y < 0 || x >= cols || y >= rows ? level - 1e9 : values[y * cols + x];

  // Each crossing is keyed by the grid edge it lies on, so neighbouring squares share points.
  const points = new Map<number, string>();
  const links = new Map<number, number[]>();
  const crossing = (ax: number, ay: number, bx: number, by: number): number => {
    const key = ((ay + pad) * stride + ax + pad) * 2 + (ay === by ? 0 : 1);
    if (!points.has(key)) {
      const a = at(ax, ay);
      const t = (level - a) / (at(bx, by) - a);
      const x = clamp(ax + (bx - ax) * t, 0, cols - 1) * (width / (cols - 1));
      const y = clamp(ay + (by - ay) * t, 0, rows - 1) * (height / (rows - 1));
      points.set(key, `${Math.round(x * 100) / 100} ${Math.round(y * 100) / 100}`);
    }
    return key;
  };
  const link = (a: number, b: number) => {
    (links.get(a) ?? links.set(a, []).get(a))?.push(b);
    (links.get(b) ?? links.set(b, []).get(b))?.push(a);
  };

  for (let y = -pad; y < rows - 1 + pad; y++) {
    for (let x = -pad; x < cols - 1 + pad; x++) {
      const tl = at(x, y) >= level;
      const tr = at(x + 1, y) >= level;
      const br = at(x + 1, y + 1) >= level;
      const bl = at(x, y + 1) >= level;
      const hits: number[] = [];
      if (tl !== tr) hits.push(crossing(x, y, x + 1, y));
      if (tr !== br) hits.push(crossing(x + 1, y, x + 1, y + 1));
      if (bl !== br) hits.push(crossing(x, y + 1, x + 1, y + 1));
      if (tl !== bl) hits.push(crossing(x, y, x, y + 1));
      if (hits.length === 2) link(hits[0], hits[1]);
      if (hits.length === 4) {
        // Saddle: the middle height decides which corners stay connected.
        const middle = (at(x, y) + at(x + 1, y) + at(x + 1, y + 1) + at(x, y + 1)) / 4 >= level;
        const [top, right, bottom, left] = hits;
        if (middle === tl) {
          link(top, right);
          link(bottom, left);
        } else {
          link(top, left);
          link(right, bottom);
        }
      }
    }
  }

  const used = new Set<number>();
  let d = "";
  const walk = (start: number) => {
    used.add(start);
    d += `M${points.get(start)}`;
    let previous = start;
    let current: number | undefined = links.get(start)?.[0];
    while (current !== undefined && !used.has(current)) {
      used.add(current);
      d += `L${points.get(current)}`;
      const next: number | undefined = links.get(current)?.find((key) => key !== previous && !used.has(key));
      previous = current;
      current = next;
    }
    if (links.get(previous)?.includes(start) && links.get(start)?.length === 2) d += "Z";
  };
  // Open lines first (from their ends), then the loops.
  for (const [key, next] of links) if (next.length === 1 && !used.has(key)) walk(key);
  for (const key of links.keys()) if (!used.has(key)) walk(key);
  return d;
}

/**
 * SVG path data for the alternating filled bands, matching `contourBandCoverage` without the torn
 * edge. Draw it with `fillRule="evenodd"` over the other color.
 *
 * ```tsx
 * <path d={contourBandPath(grid, 0.1)} fillRule="evenodd" fill={colors[1]} />
 * ```
 */
export function contourBandPath(grid: ContourGrid, interval: number): string {
  if (!(interval > 0)) return "";
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < grid.cols * grid.rows; i++) {
    min = Math.min(min, grid.values[i]);
    max = Math.max(max, grid.values[i]);
  }
  let d = "";
  // Start on an even level so the filled parity matches the shader.
  for (let k = 2 * Math.floor(min / interval / 2); k * interval <= max; k++) {
    d += contourPath(grid, k * interval, true);
  }
  return d;
}
