/**
 * Shared GLSL ES 3.00 rotated dot screen and its framework-free TypeScript twin.
 *
 * Round dots sit on a rotated square grid and their size follows the ink amount `0–1`: separate
 * dots, then touching dots (ink ≈ 0.79, radius half a pitch), then solid ink with four-pointed
 * star holes (the gaps between overlapping round dots), and solid at `1`. `0` is bare paper.
 * Edges are anti-aliased over one device pixel. Unlike `halftone.glsl.ts` there are no fixed
 * tiers: the radius changes continuously and dot area tracks the ink amount.
 *
 * GLSL ES 3.00 has no function pointers, so the caller samples the field, once per cell center:
 *
 * ```glsl
 * // Concatenate GLSL_DOT_SCREEN before main() when using useShaderCanvas:
 * uniform float u_pitch;  // dot pitch in CSS px (e.g. 7.0)
 * uniform float u_angle;  // screen angle in radians (e.g. 0.2618)
 * uniform float u_dpr;    // canvas.width / clientWidth
 *
 * void main() {
 *   DotScreenCell cell = dotScreenCell(gl_FragCoord.xy, u_resolution, u_pitch, u_angle, u_dpr);
 *   float cover = dotScreenCoverage(myField(cell.centerUv), cell);
 *   fragColor = vec4(mix(u_paper, u_ink, cover), 1.0);
 * }
 * ```
 *
 * **Neighbours.** A dot larger than half a pitch spills into the next cell. Using only the own cell
 * (above) clips it at the cell edge, which is *exact* while neighbouring cells carry the same ink,
 * and draws the star holes correctly. It only shows as a flat cut where the ink changes sharply.
 * For true overlap, two more samples are enough: the largest dot (radius `√½` pitch) reaches only
 * the neighbour on the near side along each grid axis, never the diagonal one.
 *
 * ```glsl
 * vec2 side = dotScreenSide(cell);
 * DotScreenCell nx = dotScreenNeighbor(cell, vec2(side.x, 0.0), u_resolution);
 * DotScreenCell ny = dotScreenNeighbor(cell, vec2(0.0, side.y), u_resolution);
 * float cover = max(
 *   dotScreenCoverage(myField(cell.centerUv), cell),
 *   max(dotScreenCoverage(myField(nx.centerUv), nx), dotScreenCoverage(myField(ny.centerUv), ny)));
 * ```
 *
 * With one color per cell, composite the three in turn (`mix`) instead of taking the `max`.
 *
 * Coordinates follow `gl_FragCoord` (origin bottom left, y up, angle counter-clockwise). In a 2D
 * canvas pass `height - y` to the twin to get the same picture.
 */

/** Dot radii and thresholds (in pitch units) shared by the GLSL chunk and the TypeScript twin. */
export const DOT_SCREEN = {
  /** Smallest pitch in device pixels. */
  minPitchPx: 2,
  /** Ink amount at which dots touch: the area of a circle of radius half a pitch, `π / 4`. */
  touchInk: 0.7853981634,
  /** Radius at which neighbouring dots touch. */
  touchRadius: 0.5,
  /** Radius that covers a whole cell, `√½`. */
  solidRadius: 0.7071067812,
  /** Bend of the radius curve above `touchInk`, so the star holes close evenly. */
  holeCurve: 1.25,
  /** Extra radius in device pixels reached at ink `1`, so anti-aliasing leaves no corner specks. */
  solidPadPx: 0.75,
} as const;

/** Cell geometry returned by `dotScreenCell`, matching the GLSL `DotScreenCell` struct. */
export interface DotScreenCell {
  /** Cell center in device pixels (same space as `gl_FragCoord.xy`). May lie outside the canvas. */
  centerPx: readonly [number, number];
  /** Cell center in UV space, `centerPx / resolution`. */
  centerUv: readonly [number, number];
  /** Offset from the dot center in pitch units along the rotated axes, `-0.5…0.5` for the own cell. */
  local: readonly [number, number];
  /** Integer cell coordinates on the rotated grid. */
  index: readonly [number, number];
  /** Pitch in whole device pixels. */
  pitchPx: number;
  /** Unit vector of the grid's x axis, `(cos angle, sin angle)`. */
  axis: readonly [number, number];
}

const glslFloat = (value: number): string => (Number.isInteger(value) ? `${value}.0` : value.toFixed(7));

/**
 * GLSL ES 3.00 dot screen: `struct DotScreenCell`, `dotScreenCell`, `dotScreenSide`,
 * `dotScreenNeighbor`, `dotScreenRadius` and `dotScreenCoverage`.
 *
 * ```ts
 * const fragment = `${GLSL_DOT_SCREEN}
 * void main() {
 *   DotScreenCell cell = dotScreenCell(gl_FragCoord.xy, u_resolution, 8.0, 0.26, 1.5);
 *   fragColor = vec4(vec3(1.0 - dotScreenCoverage(cell.centerUv.x, cell)), 1.0);
 * }`;
 * ```
 */
export const GLSL_DOT_SCREEN = /* glsl */ `
const float DOT_SCREEN_MIN_PITCH_PX = ${glslFloat(DOT_SCREEN.minPitchPx)};
const float DOT_SCREEN_TOUCH_INK = ${glslFloat(DOT_SCREEN.touchInk)};
const float DOT_SCREEN_TOUCH_RADIUS = ${glslFloat(DOT_SCREEN.touchRadius)};
const float DOT_SCREEN_SOLID_RADIUS = ${glslFloat(DOT_SCREEN.solidRadius)};
const float DOT_SCREEN_HOLE_CURVE = ${glslFloat(DOT_SCREEN.holeCurve)};
const float DOT_SCREEN_SOLID_PAD_PX = ${glslFloat(DOT_SCREEN.solidPadPx)};

struct DotScreenCell {
  vec2 centerPx;
  vec2 centerUv;
  vec2 local;
  vec2 index;
  float pitchPx;
  vec2 axis;
};

DotScreenCell dotScreenCell(vec2 fragCoord, vec2 resolution, float pitchCssPx, float angle, float dpr) {
  float pitchPx = max(DOT_SCREEN_MIN_PITCH_PX, floor(pitchCssPx * max(dpr, 0.5) + 0.5));
  vec2 axis = vec2(cos(angle), sin(angle));
  vec2 grid = vec2(dot(fragCoord, axis), dot(fragCoord, vec2(-axis.y, axis.x))) / pitchPx;
  vec2 index = floor(grid);
  vec2 middle = (index + 0.5) * pitchPx;
  vec2 centerPx = middle.x * axis + middle.y * vec2(-axis.y, axis.x);
  vec2 centerUv = centerPx / max(resolution, vec2(1.0));
  return DotScreenCell(centerPx, centerUv, grid - index - 0.5, index, pitchPx, axis);
}

vec2 dotScreenSide(DotScreenCell cell) {
  return vec2(cell.local.x < 0.0 ? -1.0 : 1.0, cell.local.y < 0.0 ? -1.0 : 1.0);
}

DotScreenCell dotScreenNeighbor(DotScreenCell cell, vec2 offset, vec2 resolution) {
  vec2 step2 = (offset.x * cell.axis + offset.y * vec2(-cell.axis.y, cell.axis.x)) * cell.pitchPx;
  vec2 centerPx = cell.centerPx + step2;
  vec2 centerUv = centerPx / max(resolution, vec2(1.0));
  return DotScreenCell(centerPx, centerUv, cell.local - offset, cell.index + offset, cell.pitchPx, cell.axis);
}

float dotScreenRadius(float ink, float pitchPx) {
  float amount = clamp(ink, 0.0, 1.0);
  if (amount <= DOT_SCREEN_TOUCH_INK) return sqrt(amount / 3.14159265359);
  float t = (amount - DOT_SCREEN_TOUCH_INK) / (1.0 - DOT_SCREEN_TOUCH_INK);
  float radius = mix(DOT_SCREEN_TOUCH_RADIUS, DOT_SCREEN_SOLID_RADIUS, pow(t, DOT_SCREEN_HOLE_CURVE));
  return radius + t * DOT_SCREEN_SOLID_PAD_PX / pitchPx;
}

float dotScreenCoverage(float ink, DotScreenCell cell) {
  float radiusPx = dotScreenRadius(ink, cell.pitchPx) * cell.pitchPx;
  float edge = clamp(0.5 + radiusPx - length(cell.local) * cell.pitchPx, 0.0, 1.0);
  return edge * clamp(2.0 * radiusPx, 0.0, 1.0);
}
`;

const clamp01 = (value: number): number => (value < 0 ? 0 : value > 1 ? 1 : value);

/**
 * TypeScript twin of GLSL `dotScreenCell`. `(x, y)` and the canvas size are in device pixels; pass
 * pixel centers (`px + 0.5`) to match `gl_FragCoord`.
 *
 * ```ts
 * const cell = dotScreenCell(px + 0.5, py + 0.5, width, height, 7, Math.PI / 12, dpr);
 * const ink = field(cell.centerUv[0], cell.centerUv[1]);
 * ```
 */
export function dotScreenCell(
  x: number,
  y: number,
  width: number,
  height: number,
  pitchCssPx: number,
  angle = 0,
  dpr = 1,
): DotScreenCell {
  const pitchPx = Math.max(DOT_SCREEN.minPitchPx, Math.floor(pitchCssPx * Math.max(dpr, 0.5) + 0.5));
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const gridX = (x * cos + y * sin) / pitchPx;
  const gridY = (-x * sin + y * cos) / pitchPx;
  const ix = Math.floor(gridX);
  const iy = Math.floor(gridY);
  const middleX = (ix + 0.5) * pitchPx;
  const middleY = (iy + 0.5) * pitchPx;
  const centerX = middleX * cos - middleY * sin;
  const centerY = middleX * sin + middleY * cos;
  return {
    centerPx: [centerX, centerY],
    centerUv: [centerX / Math.max(width, 1), centerY / Math.max(height, 1)],
    local: [gridX - ix - 0.5, gridY - iy - 0.5],
    index: [ix, iy],
    pitchPx,
    axis: [cos, sin],
  };
}

/**
 * The near side of the cell along each grid axis (`±1`): the only neighbours whose dots can reach
 * this pixel.
 *
 * ```ts
 * const [sx, sy] = dotScreenSide(cell);
 * const nx = dotScreenNeighbor(cell, sx, 0, width, height);
 * ```
 */
export function dotScreenSide(cell: DotScreenCell): [number, number] {
  return [cell.local[0] < 0 ? -1 : 1, cell.local[1] < 0 ? -1 : 1];
}

/**
 * The cell `(dx, dy)` grid steps away, with `local` still measured for the same pixel.
 *
 * ```ts
 * const right = dotScreenNeighbor(cell, 1, 0, width, height);
 * cover = Math.max(cover, dotScreenCoverage(inkAt(right.centerUv), right));
 * ```
 */
export function dotScreenNeighbor(
  cell: DotScreenCell,
  dx: number,
  dy: number,
  width: number,
  height: number,
): DotScreenCell {
  const [cos, sin] = cell.axis;
  const centerX = cell.centerPx[0] + (dx * cos - dy * sin) * cell.pitchPx;
  const centerY = cell.centerPx[1] + (dx * sin + dy * cos) * cell.pitchPx;
  return {
    centerPx: [centerX, centerY],
    centerUv: [centerX / Math.max(width, 1), centerY / Math.max(height, 1)],
    local: [cell.local[0] - dx, cell.local[1] - dy],
    index: [cell.index[0] + dx, cell.index[1] + dy],
    pitchPx: cell.pitchPx,
    axis: cell.axis,
  };
}

/**
 * Dot radius in pitch units for an ink amount. Multiply by the pitch to draw the dot with
 * `ctx.arc`, the cheapest 2D fallback (overlapping arcs make the star holes by themselves).
 *
 * ```ts
 * ctx.arc(cx, cy, dotScreenRadius(ink, pitch) * pitch, 0, Math.PI * 2);
 * ```
 */
export function dotScreenRadius(ink: number, pitchPx: number): number {
  const amount = clamp01(ink);
  if (amount <= DOT_SCREEN.touchInk) return Math.sqrt(amount / Math.PI);
  const t = (amount - DOT_SCREEN.touchInk) / (1 - DOT_SCREEN.touchInk);
  const radius =
    DOT_SCREEN.touchRadius + (DOT_SCREEN.solidRadius - DOT_SCREEN.touchRadius) * t ** DOT_SCREEN.holeCurve;
  return radius + (t * DOT_SCREEN.solidPadPx) / pitchPx;
}

/**
 * TypeScript twin of GLSL `dotScreenCoverage`: the anti-aliased coverage `0–1` of this cell's dot
 * at the pixel the cell was built from.
 *
 * ```ts
 * const cover = dotScreenCoverage(ink, cell); // blend paper → ink by `cover`
 * ```
 */
export function dotScreenCoverage(ink: number, cell: DotScreenCell): number {
  const radiusPx = dotScreenRadius(ink, cell.pitchPx) * cell.pitchPx;
  const edge = clamp01(0.5 + radiusPx - Math.hypot(cell.local[0], cell.local[1]) * cell.pitchPx);
  return edge * clamp01(2 * radiusPx);
}
