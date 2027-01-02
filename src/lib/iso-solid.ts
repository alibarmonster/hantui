/**
 * Pure, dependency-free filled isometric solid kit for SVG.
 *
 * Shares camera projection (`createCamera`, `project`, `fmt`, `ISO_YAW`, `ISO_PITCH`, `FLAT_PITCH`)
 * with `@/lib/iso-line` without modifying it. Produces three-tone shaded polygons (`top`, `left`,
 * `right`) with optional hairline edges, rounded corners for slabs and keycaps, exact 3D AABB
 * back-to-front sorting (so tall blocks behind short blocks never overlap them), and perspective
 * face transforms for labels, icons, and circular marks.
 *
 * Safe on server and client; no DOM, React, or randomness.
 *
 * Coordinate system (right-handed, Z-up, matching `iso-line.ts`):
 * - Default camera (`createCamera()`) looks from `(+x, -y, +z)` toward the origin.
 * - `+x` runs down-right on screen; `+y` runs up-right on screen; `+z` runs straight up.
 * - Visible faces of an axis-aligned box are `+z` (`"top"`), `-y` (`"left"`), and `+x` (`"right"`).
 * - Primitives accept either `center` (3D center) or `base` (bottom-center at `z = minZ`), so
 *   floor-standing blocks that grow upward can simply vary `size[2]` with a fixed `base`.
 *
 * @example
 * ```ts
 * import {
 *   createCamera,
 *   solidBox,
 *   solidKeycap,
 *   solidSlab,
 *   solidStairs,
 *   solidVoxel,
 *   sortSolids,
 *   solidFaceProps,
 *   tones,
 * } from "@/lib/iso-solid";
 *
 * const cam = createCamera({ scale: 1.5, origin: [200, 160] });
 * const faces = sortSolids([
 *   ...solidSlab(cam, { base: [0, 0, 0], size: [120, 120, 8], radius: 8, color: "#f3f2ee", edge: true }),
 *   ...solidBox(cam, { base: [0, 0, 8], size: [40, 40, 56], color: "#2563eb" }),
 * ], cam);
 * // Render: faces.map((f, i) => <path key={i} {...solidFaceProps(f)} />)
 * ```
 */

import { hexToRgb, oklchToRgb, rgbToOklch, type Vec3 as RgbVec3 } from "@/lib/color";
import {
  FLAT_PITCH,
  ISO_PITCH,
  ISO_YAW,
  createCamera,
  fmt,
  isFrontFacing,
  polyPath,
  project,
  type CameraOptions,
  type IsoCamera,
  type ProjectedPoint,
  type Vec2,
  type Vec3,
} from "@/lib/iso-line";

export { FLAT_PITCH, ISO_PITCH, ISO_YAW, createCamera, fmt, project };
export type { CameraOptions, IsoCamera, ProjectedPoint, Vec2, Vec3 };

/** Lighting tone role assigned to a projected solid face. */
export type FaceShade = "top" | "left" | "right";

/** Three-tone palette for an isometric solid (`top` brightest, `left` mid-lit, `right` shaded). */
export interface SolidTones {
  /** Brightest tone for upward-facing top surfaces. */
  readonly top: string;
  /** Mid-lit tone for front-left vertical surfaces. */
  readonly left: string;
  /** Deeper shaded tone for front-right vertical surfaces. */
  readonly right: string;
}

/** Either a single CSS/hex color (auto-expanded via `tones()`) or explicit three-tone fills. */
export type SolidColor = string | SolidTones;

/** Options for tuning three-tone contrast in `tones()`. */
export interface ToneOptions {
  /** Contrast multiplier for top/left/right lightness separation (`0.3`–`2`). @default 1 */
  readonly contrast?: number;
}

/** Axis-aligned 3D bounding box attached to faces for exact back-to-front painter sorting. */
export interface SolidBounds {
  /** Minimum world `[x, y, z]` corner. */
  readonly min: Vec3;
  /** Maximum world `[x, y, z]` corner. */
  readonly max: Vec3;
}

/** Hairline edge styling accepted by all solid primitives. */
export type SolidEdgeOption =
  | boolean
  | string
  | {
      /** Stroke color for hairline edges. Defaults to a darker tone derived from the solid's color. */
      readonly color?: string;
      /** Stroke width in SVG user units. @default 0.75 */
      readonly width?: number;
    };

/** Shared placement, styling, and sorting options accepted by all solid primitives. */
export interface SolidBaseOptions {
  /** Base fill color (hex or CSS color, expanded with `tones()`) or explicit `{ top, left, right }`. */
  readonly color: SolidColor;
  /** Optional hairline edges around each face (`true` for auto color, a CSS color, or `{ color, width }`). */
  readonly edge?: SolidEdgeOption;
  /** Contrast multiplier passed to `tones()` when `color` is a string. @default 1 */
  readonly toneContrast?: number;
  /** Explicit painter-sort bucket evaluated before 3D depth. @default 0 */
  readonly order?: number;
  /** Optional tag carried onto every emitted `SolidFace` for hit-testing or grouping. */
  readonly tag?: string;
  /** Optional opacity override for translucent solids or cast shadows. */
  readonly opacity?: number;
}

/** A single projected, filled isometric face ready to render in SVG. */
export interface SolidFace {
  /** Projected 2D polygon points in SVG user coordinates. */
  readonly points: readonly Vec2[];
  /** Ready-to-render SVG `<path d="...">` string (2-decimal precision, closed with `Z`). */
  readonly d: string;
  /** Resolved fill color for this face. */
  readonly fill: string;
  /** Assigned lighting role (`"top"`, `"left"`, or `"right"`). */
  readonly shade: FaceShade;
  /** Optional hairline stroke color when `edge` was requested. */
  readonly stroke?: string;
  /** Hairline stroke width in SVG user units. */
  readonly strokeWidth?: number;
  /** Camera-space depth (higher is closer to the viewer). */
  readonly depth: number;
  /** Explicit painter-order bucket (sorted before 3D depth). */
  readonly order?: number;
  /** Optional identifier tag passed from the primitive options. */
  readonly tag?: string;
  /** Optional fill/stroke opacity override. */
  readonly opacity?: number;
  /** 3D bounding box of the owning solid, used by `sortSolids()` for exact AABB occlusion ordering. */
  readonly bounds?: SolidBounds;
  /** Internal face draw order within the same solid (`0` walls, `1` top cap). */
  readonly faceOrder?: number;
}

/** Plain SVG `<path>` attributes returned by `solidFaceProps()`. */
export interface SolidFaceAttrs {
  /** SVG path data string. */
  readonly d: string;
  /** Face fill color. */
  readonly fill: string;
  /** Hairline edge color, or `"none"`. */
  readonly stroke: string;
  /** Hairline edge stroke width, when stroked. */
  readonly strokeWidth?: number;
  /** Rounded stroke joins to prevent miter spikes at acute isometric corners. */
  readonly strokeLinejoin?: "round";
  /** Rounded stroke caps. */
  readonly strokeLinecap?: "round";
  /** Fill opacity when `face.opacity` is set. */
  readonly fillOpacity?: number;
  /** Stroke opacity when `face.opacity` is set. */
  readonly strokeOpacity?: number;
}

/** Options for `solidBox()`. Specify either `center` or `base` (bottom-center). */
export interface SolidBoxOptions extends SolidBaseOptions {
  /** 3D center `[x, y, z]` of the box. Ignored when `base` is provided. @default [0, 0, 0] */
  readonly center?: Vec3;
  /** Bottom-center `[x, y, minZ]` of the box, convenient for floor-standing blocks that grow upward. */
  readonly base?: Vec3;
  /** Full extents `[sizeX, sizeY, sizeZ]` in world units. */
  readonly size: Vec3;
}

/** Options for `solidSlab()`. Supports square or smoothly rounded horizontal slabs. */
export interface SolidSlabOptions extends SolidBoxOptions {
  /** Corner radius in world XY units (`0` produces a crisp box). @default 0 */
  readonly radius?: number;
  /** Curve samples per quarter-circle corner when `radius > 0`. @default 6 */
  readonly segments?: number;
}

/** Options for `solidKeycap()`. Sculpted tapered keycap with rounded skirt and top dish. */
export interface SolidKeycapOptions extends SolidSlabOptions {
  /** Inward taper from the base footprint to the top face in world XY units. Defaults to `min(sx, sy) * 0.1`. */
  readonly topInset?: number;
  /** Corner radius of the top face in world XY units. Defaults to `max(0, radius - topInset * 0.45)`. */
  readonly topRadius?: number;
}

/** Options for `solidPrism()`. Extrudes a custom 2D XY polygon or a regular `sides`-gon vertically. */
export interface SolidPrismOptions extends SolidBaseOptions {
  /** Custom 2D polygon vertices in XY plane (relative to center/base). If omitted, builds a regular polygon. */
  readonly polygon?: readonly Vec2[];
  /** Number of sides when `polygon` is omitted. @default 6 */
  readonly sides?: number;
  /** Circumradius in world XY units when `polygon` is omitted. @default 20 */
  readonly radius?: number;
  /** Rotation in radians around Z when `polygon` is omitted. @default 0 */
  readonly rotation?: number;
  /** 3D center `[x, y, z]`. Ignored when `base` is provided. @default [0, 0, 0] */
  readonly center?: Vec3;
  /** Bottom-center `[x, y, minZ]` of the prism. */
  readonly base?: Vec3;
  /** Vertical extrusion height along `+z`. */
  readonly height: number;
  /** Scale factor applied to the top face (`< 1` tapers into a frustum). @default 1 */
  readonly topScale?: number;
}

/** Options for `solidVoxel()`. Grid-addressed unit cube (ideal for voxel gardens and stacked diagrams). */
export interface SolidVoxelOptions extends SolidBaseOptions {
  /** Grid coordinates `[gx, gy, gz]` (integer or fractional). */
  readonly at: Vec3;
  /** World-space side length of one grid cell. @default 16 */
  readonly unit?: number;
  /** Inset gap trimmed from each side of the voxel footprint in world units. @default 0 */
  readonly gap?: number;
  /** Multi-cell span `[dx, dy, dz]` in grid units. @default [1, 1, 1] */
  readonly span?: Vec3;
  /** World-space origin `[x, y, z]` of grid cell `[0, 0, 0]`. @default [0, 0, 0] */
  readonly origin?: Vec3;
}

/** Options for `solidStairs()`. Builds an ascending isometric flight of solid steps. */
export interface SolidStairsOptions extends SolidBoxOptions {
  /** Number of steps (clamped to `>= 1`). */
  readonly steps: number;
  /** World axis direction in which the steps climb higher. @default "+y" */
  readonly direction?: "+x" | "-x" | "+y" | "-y";
}

/** Options for `isoShadow()`. Projects a flat ground shadow polygon (square or rounded). */
export interface SolidShadowOptions {
  /** World position `[x, y, z]` of the shadow's center on the ground plane. */
  readonly center: Vec3;
  /** Shadow footprint `[sizeX, sizeY]` in world units. */
  readonly size: Vec2;
  /** Optional corner radius in world XY units. @default 0 */
  readonly radius?: number;
  /** Shadow fill color. @default "#000000" */
  readonly color?: string;
  /** Shadow opacity. @default 0.14 */
  readonly opacity?: number;
  /** Explicit painter-sort bucket (use a negative order or lower `z` to sit below solids). @default -1 */
  readonly order?: number;
  /** Optional tag. */
  readonly tag?: string;
}

/** Item accepted by `sortSolids()`: either a single `SolidFace` or an array of `SolidFace`s. */
export type SolidSortItem = SolidFace | readonly SolidFace[];

/* ----------------------------------------------------------------------------------- math */

const EPS = 1e-6;
const TAU = Math.PI * 2;
const ZERO3: Vec3 = [0, 0, 0];
const DEFAULT_HAIRLINE_WIDTH = 0.75;
const DEFAULT_VIEW: Vec3 = createCamera().view;

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const dot3 = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add3 = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale3 = (v: Vec3, s: number): Vec3 => [v[0] * s, v[1] * s, v[2] * s];

const proj2 = (cam: IsoCamera, p: Vec3): Vec2 => [
  cam.origin[0] + dot3(p, cam.right) * cam.scale,
  cam.origin[1] - dot3(p, cam.up) * cam.scale,
];

const roundPt = (p: Vec2): Vec2 => [
  Math.round(p[0] * 100) / 100,
  Math.round(p[1] * 100) / 100,
];

function resolveCenter(options: { readonly center?: Vec3; readonly base?: Vec3 }, height: number): Vec3 {
  if (options.base) return [options.base[0], options.base[1], options.base[2] + height / 2];
  return options.center ?? ZERO3;
}

/* ---------------------------------------------------------------------------------- tones */

const HEX_RE = /^#([\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i;

function rgbToHex([r, g, b]: RgbVec3): string {
  const hex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, "0");
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

/**
 * Computes three harmonious isometric tones (`{ top, left, right }`) from any color.
 *
 * Hex colors (`#rgb`, `#rrggbb`) are shaded perceptually in OKLCH so bright colors stay clean,
 * saturated colors keep their chroma in shadow, and dark colors lift clearly on their top face.
 * CSS custom properties and functional colors (e.g. `var(--primary)`, `oklch(...)`) use
 * `color-mix(in oklch, ...)`.
 */
export function tones(color: string, options: ToneOptions = {}): SolidTones {
  const raw = color.trim();
  const k = clamp(options.contrast ?? 1, 0.3, 2);

  if (HEX_RE.test(raw)) {
    const [L, C, h] = rgbToOklch(hexToRgb(raw));
    // Smoothly adapt lightness offsets across dark, mid, and near-white ranges.
    const darkW = clamp((0.34 - L) / 0.24, 0, 1);
    const lightW = clamp((L - 0.84) / 0.14, 0, 1);

    const dTop = (0.055 * (1 - lightW) + 0.01 * lightW + 0.035 * darkW) * k;
    const dLeft = (-0.028 * (1 - darkW) + 0.016 * darkW - 0.018 * lightW) * k;
    const dRight = (-0.098 * (1 - darkW) - 0.045 * darkW - 0.008 * lightW) * k;

    const topL = clamp(L + dTop, 0.06, 0.996);
    const leftL = clamp(L + dLeft, 0.04, 0.975);
    const rightL = clamp(L + dRight, 0.02, 0.94);

    // Preserve saturation on shadows; slightly soften top chroma near white gamut boundary.
    const topC = topL > 0.9 ? C * 0.82 : C * 0.96;
    const leftC = C;
    const rightC = C > 0.03 ? C * 1.04 : C;

    return {
      top: rgbToHex(oklchToRgb([topL, topC, h])),
      left: rgbToHex(oklchToRgb([leftL, leftC, h])),
      right: rgbToHex(oklchToRgb([rightL, rightC, h])),
    };
  }

  const topMix = Math.round(clamp(100 - 12 * k, 55, 96));
  const leftMix = Math.round(clamp(100 - 7 * k, 65, 97));
  const rightMix = Math.round(clamp(100 - 20 * k, 45, 92));
  return {
    top: `color-mix(in oklch, ${raw} ${topMix}%, white)`,
    left: `color-mix(in oklch, ${raw} ${leftMix}%, black)`,
    right: `color-mix(in oklch, ${raw} ${rightMix}%, black)`,
  };
}

/** Normalizes a `SolidColor` (single string or explicit `SolidTones`) into `{ top, left, right }`. */
export function resolveTones(color: SolidColor, options?: ToneOptions): SolidTones {
  return typeof color === "string" ? tones(color, options) : color;
}

function resolveEdge(
  edge: SolidEdgeOption | undefined,
  color: SolidColor,
  resolved: SolidTones,
  contrast?: number,
): { stroke?: string; strokeWidth?: number } {
  if (!edge) return {};
  if (typeof edge === "string") return { stroke: edge, strokeWidth: DEFAULT_HAIRLINE_WIDTH };
  if (typeof edge === "object") {
    return {
      stroke: edge.color ?? autoEdgeColor(color, resolved, contrast),
      strokeWidth: edge.width ?? DEFAULT_HAIRLINE_WIDTH,
    };
  }
  return { stroke: autoEdgeColor(color, resolved, contrast), strokeWidth: DEFAULT_HAIRLINE_WIDTH };
}

function autoEdgeColor(color: SolidColor, resolved: SolidTones, contrast = 1): string {
  const sample = typeof color === "string" ? color.trim() : resolved.right.trim();
  const k = clamp(contrast, 0.3, 2);
  if (HEX_RE.test(sample)) {
    const [L, C, h] = rgbToOklch(hexToRgb(sample));
    const edgeL = L < 0.25 ? clamp(L + 0.14 * k, 0.12, 0.5) : clamp(L - 0.16 * k, 0.06, 0.86);
    return rgbToHex(oklchToRgb([edgeL, C * 0.85, h]));
  }
  return `color-mix(in oklch, ${sample} 78%, black)`;
}

/** Options for `solidFaceProps()`. */
export interface SolidFacePropsOptions {
  /**
   * When a face is opaque and has no explicit hairline `stroke`, paints a subtle `0.45`-unit
   * same-color stroke to eliminate sub-pixel anti-aliasing seams between shared edges.
   * @default true
   */
  readonly seamFix?: boolean;
}

/** Maps a `SolidFace` to plain SVG `<path>` attributes. */
export function solidFaceProps(face: SolidFace, options: SolidFacePropsOptions = {}): SolidFaceAttrs {
  const opacityProps =
    face.opacity !== undefined ? { fillOpacity: face.opacity, strokeOpacity: face.opacity } : {};
  const hasExplicitStroke = Boolean(face.stroke && (face.strokeWidth === undefined || face.strokeWidth > 0));
  if (hasExplicitStroke) {
    return {
      d: face.d,
      fill: face.fill,
      stroke: face.stroke!,
      strokeWidth: face.strokeWidth ?? DEFAULT_HAIRLINE_WIDTH,
      strokeLinejoin: "round",
      strokeLinecap: "round",
      ...opacityProps,
    };
  }
  const useSeamFix = (options.seamFix ?? true) && face.opacity === undefined;
  if (useSeamFix) {
    return {
      d: face.d,
      fill: face.fill,
      stroke: face.fill,
      strokeWidth: 0.45,
      strokeLinejoin: "round",
      strokeLinecap: "round",
    };
  }
  return { d: face.d, fill: face.fill, stroke: "none", ...opacityProps };
}

/* ------------------------------------------------------------------------- face builders */

function shadeForNormal(cam: IsoCamera, normal: Vec3): FaceShade {
  if (Math.abs(normal[2]) > 0.7) return "top";
  return dot3(normal, cam.right) <= 0 ? "left" : "right";
}

function makeFace(
  pts2: readonly Vec2[],
  shade: FaceShade,
  fill: string,
  depth: number,
  faceOrder: number,
  bounds: SolidBounds,
  base: SolidBaseOptions,
  edge: { stroke?: string; strokeWidth?: number },
): SolidFace {
  const rounded = pts2.map(roundPt);
  return {
    points: rounded,
    d: polyPath(rounded, true),
    fill,
    shade,
    depth,
    bounds,
    faceOrder,
    ...(edge.stroke !== undefined ? { stroke: edge.stroke, strokeWidth: edge.strokeWidth } : {}),
    ...(base.order !== undefined ? { order: base.order } : {}),
    ...(base.tag !== undefined ? { tag: base.tag } : {}),
    ...(base.opacity !== undefined ? { opacity: base.opacity } : {}),
  };
}

/* ------------------------------------------------------------------------ rounded curves */

/**
 * Evaluates a point on a rounded rectangle `(hx, hy, r)` whose outward normal points at angle `a`.
 * Maps straight edges cleanly to corner endpoints and wraps quarter-circle arcs smoothly.
 */
function roundedRectSample(hx: number, hy: number, r: number, a0: number, a1: number, segsPerQuad: number): Vec2[] {
  const cr = clamp(r, 0, Math.min(hx, hy) * 0.96);
  const corners: readonly [number, number][] = [
    [hx - cr, hy - cr], // Q0: 0 .. PI/2 (+x, +y)
    [-hx + cr, hy - cr], // Q1: PI/2 .. PI (-x, +y)
    [-hx + cr, -hy + cr], // Q2: PI .. 3PI/2 (-x, -y)
    [hx - cr, -hy + cr], // Q3: 3PI/2 .. 2PI (+x, -y)
  ];
  const halfPi = Math.PI / 2;
  const qStart = Math.floor(a0 / halfPi);
  const qEnd = Math.floor((a1 - EPS) / halfPi);
  const pts: Vec2[] = [];

  const pushUnique = (p: Vec2) => {
    const prev = pts[pts.length - 1];
    if (!prev || Math.hypot(prev[0] - p[0], prev[1] - p[1]) > 1e-4) pts.push(p);
  };

  for (let q = qStart; q <= qEnd; q++) {
    const lo = Math.max(a0, q * halfPi);
    const hi = Math.min(a1, (q + 1) * halfPi);
    if (hi - lo < EPS) continue;
    const [ox, oy] = corners[((q % 4) + 4) % 4];
    if (cr <= EPS) {
      pushUnique([ox, oy]);
      continue;
    }
    const steps = Math.max(1, Math.ceil(((hi - lo) / halfPi) * segsPerQuad));
    for (let i = 0; i <= steps; i++) {
      const a = lo + (i / steps) * (hi - lo);
      pushUnique([ox + Math.cos(a) * cr, oy + Math.sin(a) * cr]);
    }
  }
  return pts;
}

function roundedExtrusion(
  cam: IsoCamera,
  center: Vec3,
  size: Vec3,
  baseRadius: number,
  topInset: number,
  topRadius: number,
  segments: number,
  options: SolidBaseOptions,
): SolidFace[] {
  const [sx, sy, sz] = size;
  const hx = sx / 2;
  const hy = sy / 2;
  const hz = sz / 2;
  const [cx, cy, cz] = center;
  const z0 = cz - hz;
  const z1 = cz + hz;
  const inset = clamp(topInset, 0, Math.min(hx, hy) * 0.45);
  const thx = Math.max(EPS, hx - inset);
  const thy = Math.max(EPS, hy - inset);
  const rBot = clamp(baseRadius, 0, Math.min(hx, hy) * 0.96);
  const rTop = clamp(topRadius, 0, Math.min(thx, thy) * 0.96);
  const segs = Math.max(2, Math.round(segments));

  const t = resolveTones(options.color, { contrast: options.toneContrast });
  const edge = resolveEdge(options.edge, options.color, t, options.toneContrast);
  const bounds: SolidBounds = {
    min: [cx - hx, cy - hy, z0],
    max: [cx + hx, cy + hy, z1],
  };
  const baseDepth = dot3(center, cam.view);
  const faces: SolidFace[] = [];

  // Emit left and right vertical/tapered wall ribbons split cleanly at the frontmost silhouette ridge.
  const hMag = Math.hypot(cam.view[0], cam.view[1]);
  if (hMag > EPS && sz > EPS) {
    const thF = Math.atan2(cam.view[1], cam.view[0]);
    const visA = thF - Math.PI / 2;
    const visB = thF + Math.PI / 2;

    const emitWall = (a0: number, a1: number, shade: "left" | "right", bias: number) => {
      const topUV = roundedRectSample(thx, thy, rTop, a0, a1, segs);
      const botUV = roundedRectSample(hx, hy, rBot, a0, a1, segs);
      if (topUV.length < 2 || botUV.length < 2) return;
      const ring2: Vec2[] = [
        ...topUV.map(([u, v]) => proj2(cam, [cx + u, cy + v, z1])),
        ...botUV.map(([u, v]) => proj2(cam, [cx + u, cy + v, z0])).reverse(),
      ];
      faces.push(makeFace(ring2, shade, t[shade], baseDepth + bias, 0, bounds, options, edge));
    };

    // Determine which side of thF corresponds to screen-left vs screen-right.
    const leftMid = (visA + thF) / 2;
    const leftNormal: Vec3 = [Math.cos(leftMid), Math.sin(leftMid), 0];
    const firstShade: "left" | "right" = dot3(leftNormal, cam.right) <= 0 ? "left" : "right";
    const secondShade: "left" | "right" = firstShade === "left" ? "right" : "left";

    emitWall(visA, thF, firstShade, -0.002);
    emitWall(thF, visB, secondShade, -0.001);
  }

  // Emit visible horizontal cap (+z when viewed from above, -z when viewed from below).
  const capUp = cam.view[2] >= 0;
  const capNormal: Vec3 = capUp ? [0, 0, 1] : [0, 0, -1];
  if (isFrontFacing(cam, capNormal)) {
    const capZ = capUp ? z1 : z0;
    const capHx = capUp ? thx : hx;
    const capHy = capUp ? thy : hy;
    const capR = capUp ? rTop : rBot;
    const capUV = roundedRectSample(capHx, capHy, capR, 0, TAU, segs);
    if (capUV.length >= 3) {
      const pts2 = capUV.map(([u, v]) => proj2(cam, [cx + u, cy + v, capZ]));
      faces.push(makeFace(pts2, "top", t.top, baseDepth + 0.002, 1, bounds, options, edge));
    }
  }

  return faces;
}

/* ---------------------------------------------------------------------------- primitives */

/**
 * Builds an axis-aligned 3D solid box with three-tone shading (`top`, `left`, `right`).
 * Back faces are culled automatically; in standard isometric view this returns 3 `SolidFace`s.
 */
export function solidBox(cam: IsoCamera, options: SolidBoxOptions): SolidFace[] {
  const [sx, sy, sz] = options.size;
  const center = resolveCenter(options, sz);
  const [cx, cy, cz] = center;
  const hx = sx / 2;
  const hy = sy / 2;
  const hz = sz / 2;

  const t = resolveTones(options.color, { contrast: options.toneContrast });
  const edge = resolveEdge(options.edge, options.color, t, options.toneContrast);
  const bounds: SolidBounds = {
    min: [cx - hx, cy - hy, cz - hz],
    max: [cx + hx, cy + hy, cz + hz],
  };
  const baseDepth = dot3(center, cam.view);

  const p = (dx: number, dy: number, dz: number): Vec3 => [cx + dx, cy + dy, cz + dz];

  const quads: readonly { verts: readonly Vec3[]; normal: Vec3; faceOrder: number }[] = [
    { verts: [p(hx, -hy, -hz), p(hx, hy, -hz), p(hx, hy, hz), p(hx, -hy, hz)], normal: [1, 0, 0], faceOrder: 0 },
    { verts: [p(-hx, hy, -hz), p(-hx, -hy, -hz), p(-hx, -hy, hz), p(-hx, hy, hz)], normal: [-1, 0, 0], faceOrder: 0 },
    { verts: [p(hx, hy, -hz), p(-hx, hy, -hz), p(-hx, hy, hz), p(hx, hy, hz)], normal: [0, 1, 0], faceOrder: 0 },
    { verts: [p(-hx, -hy, -hz), p(hx, -hy, -hz), p(hx, -hy, hz), p(-hx, -hy, hz)], normal: [0, -1, 0], faceOrder: 0 },
    { verts: [p(-hx, -hy, hz), p(hx, -hy, hz), p(hx, hy, hz), p(-hx, hy, hz)], normal: [0, 0, 1], faceOrder: 1 },
    { verts: [p(-hx, hy, -hz), p(hx, hy, -hz), p(hx, -hy, -hz), p(-hx, -hy, -hz)], normal: [0, 0, -1], faceOrder: 1 },
  ];

  const faces: SolidFace[] = [];
  for (const q of quads) {
    if (!isFrontFacing(cam, q.normal)) continue;
    const shade = shadeForNormal(cam, q.normal);
    const bias = q.faceOrder === 1 ? 0.002 : shade === "left" ? -0.002 : -0.001;
    const pts2 = q.verts.map((v) => proj2(cam, v));
    faces.push(makeFace(pts2, shade, t[shade], baseDepth + bias, q.faceOrder, bounds, options, edge));
  }
  return faces;
}

/**
 * Builds a horizontal isometric slab with optional smoothly rounded XY corners (`radius > 0`).
 * Ideal for floor tiles, floating diagram trays (#320), and keyboard bases (#301).
 */
export function solidSlab(cam: IsoCamera, options: SolidSlabOptions): SolidFace[] {
  const radius = Math.max(0, options.radius ?? 0);
  if (radius <= EPS) return solidBox(cam, options);
  const center = resolveCenter(options, options.size[2]);
  return roundedExtrusion(cam, center, options.size, radius, 0, radius, options.segments ?? 6, options);
}

/**
 * Builds a sculpted isometric keycap with a rounded base skirt that tapers inward toward a softly
 * rounded top face. Pair with `isoShadow()` and `isoFaceTransform()` for key legends (#301).
 */
export function solidKeycap(cam: IsoCamera, options: SolidKeycapOptions): SolidFace[] {
  const [sx, sy, sz] = options.size;
  const center = resolveCenter(options, sz);
  const baseRadius = Math.max(0, options.radius ?? Math.min(sx, sy) * 0.14);
  const topInset = Math.max(0, options.topInset ?? Math.min(sx, sy) * 0.1);
  const topRadius = Math.max(0, options.topRadius ?? Math.max(0, baseRadius - topInset * 0.45));
  return roundedExtrusion(cam, center, options.size, baseRadius, topInset, topRadius, options.segments ?? 6, options);
}

/**
 * Builds a vertical 3D prism from either a custom 2D XY `polygon` or a regular `sides`-gon.
 * Supports optional frustum tapering via `topScale` and automatic three-tone wall shading.
 */
export function solidPrism(cam: IsoCamera, options: SolidPrismOptions): SolidFace[] {
  const height = Math.max(EPS, options.height);
  const center = resolveCenter(options, height);
  const [cx, cy, cz] = center;
  const z0 = cz - height / 2;
  const z1 = cz + height / 2;
  const topScale = options.topScale ?? 1;

  let poly: Vec2[];
  if (options.polygon && options.polygon.length >= 3) {
    poly = options.polygon.map((p) => [p[0], p[1]]);
    // Normalize to CCW winding so outward edge normals point outside the prism.
    let area2 = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      area2 += a[0] * b[1] - b[0] * a[1];
    }
    if (area2 < 0) poly.reverse();
  } else {
    const sides = Math.max(3, Math.round(options.sides ?? 6));
    const r = Math.max(EPS, options.radius ?? 20);
    const rot = options.rotation ?? 0;
    poly = Array.from({ length: sides }, (_, i) => {
      const a = rot + (i / sides) * TAU;
      return [Math.cos(a) * r, Math.sin(a) * r] as Vec2;
    });
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [px, py] of poly) {
    for (const s of [1, topScale]) {
      const wx = cx + px * s;
      const wy = cy + py * s;
      if (wx < minX) minX = wx;
      if (wx > maxX) maxX = wx;
      if (wy < minY) minY = wy;
      if (wy > maxY) maxY = wy;
    }
  }
  const bounds: SolidBounds = { min: [minX, minY, z0], max: [maxX, maxY, z1] };
  const t = resolveTones(options.color, { contrast: options.toneContrast });
  const edge = resolveEdge(options.edge, options.color, t, options.toneContrast);
  const baseDepth = dot3(center, cam.view);
  const faces: SolidFace[] = [];

  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const ex = b[0] - a[0];
    const ey = b[1] - a[1];
    const len = Math.hypot(ex, ey);
    if (len <= EPS) continue;
    const normal: Vec3 = [ey / len, -ex / len, 0];
    if (!isFrontFacing(cam, normal)) continue;

    const shade = shadeForNormal(cam, normal);
    const verts: Vec3[] = [
      [cx + a[0], cy + a[1], z0],
      [cx + b[0], cy + b[1], z0],
      [cx + b[0] * topScale, cy + b[1] * topScale, z1],
      [cx + a[0] * topScale, cy + a[1] * topScale, z1],
    ];
    const mid: Vec3 = [
      (verts[0][0] + verts[1][0] + verts[2][0] + verts[3][0]) / 4,
      (verts[0][1] + verts[1][1] + verts[2][1] + verts[3][1]) / 4,
      cz,
    ];
    const rel = dot3([mid[0] - cx, mid[1] - cy, 0], cam.view) * 1e-4;
    faces.push(makeFace(verts.map((v) => proj2(cam, v)), shade, t[shade], baseDepth + rel, 0, bounds, options, edge));
  }

  const capUp = cam.view[2] >= 0;
  const capNormal: Vec3 = capUp ? [0, 0, 1] : [0, 0, -1];
  if (isFrontFacing(cam, capNormal)) {
    const capZ = capUp ? z1 : z0;
    const capS = capUp ? topScale : 1;
    const pts2 = poly.map(([px, py]) => proj2(cam, [cx + px * capS, cy + py * capS, capZ]));
    faces.push(makeFace(pts2, "top", t.top, baseDepth + 0.002, 1, bounds, options, edge));
  }

  return faces;
}

/**
 * Builds a grid-addressed voxel cube (or multi-cell block via `span`) for stacked voxel scenes (#320).
 * Grid cell `[gx, gy, gz]` spans `[origin + gx*unit, origin + (gx + spanX)*unit]` with optional `gap`.
 */
export function solidVoxel(cam: IsoCamera, options: SolidVoxelOptions): SolidFace[] {
  const unit = options.unit ?? 16;
  const gap = Math.max(0, options.gap ?? 0);
  const [dx, dy, dz] = options.span ?? [1, 1, 1];
  const [ox, oy, oz] = options.origin ?? ZERO3;
  const [gx, gy, gz] = options.at;

  const sx = Math.max(EPS, dx * unit - gap);
  const sy = Math.max(EPS, dy * unit - gap);
  const sz = Math.max(EPS, dz * unit);
  const bx = ox + (gx + dx / 2) * unit;
  const by = oy + (gy + dy / 2) * unit;
  const bz = oz + gz * unit;

  return solidBox(cam, {
    base: [bx, by, bz],
    size: [sx, sy, sz],
    color: options.color,
    edge: options.edge,
    toneContrast: options.toneContrast,
    order: options.order,
    tag: options.tag,
    opacity: options.opacity,
  });
}

/**
 * Builds an ascending isometric flight of solid steps (#320), returned sorted back-to-front.
 */
export function solidStairs(cam: IsoCamera, options: SolidStairsOptions): SolidFace[] {
  const count = Math.max(1, Math.round(options.steps));
  const [sx, sy, sz] = options.size;
  const center = resolveCenter(options, sz);
  const [cx, cy, cz] = center;
  const z0 = cz - sz / 2;
  const dir = options.direction ?? "+y";
  const all: SolidFace[] = [];

  for (let i = 0; i < count; i++) {
    const stepH = ((i + 1) / count) * sz;
    let bx = cx;
    let by = cy;
    let stepSx = sx;
    let stepSy = sy;

    if (dir === "+y" || dir === "-y") {
      stepSy = sy / count;
      const frac = dir === "+y" ? i : count - 1 - i;
      by = cy - sy / 2 + (frac + 0.5) * stepSy;
    } else {
      stepSx = sx / count;
      const frac = dir === "+x" ? i : count - 1 - i;
      bx = cx - sx / 2 + (frac + 0.5) * stepSx;
    }

    all.push(
      ...solidBox(cam, {
        base: [bx, by, z0],
        size: [stepSx, stepSy, stepH],
        color: options.color,
        edge: options.edge,
        toneContrast: options.toneContrast,
        order: options.order,
        tag: options.tag,
        opacity: options.opacity,
      }),
    );
  }

  return sortSolids(all, cam);
}

/**
 * Projects a flat horizontal shadow polygon (square or rounded) onto the ground plane `z = center[2]`.
 * Useful beneath floating slabs (#320) and keycaps (#301).
 */
export function isoShadow(cam: IsoCamera, options: SolidShadowOptions): SolidFace {
  const [cx, cy, cz] = options.center;
  const [sx, sy] = options.size;
  const hx = sx / 2;
  const hy = sy / 2;
  const r = Math.max(0, options.radius ?? 0);
  const uv =
    r > EPS
      ? roundedRectSample(hx, hy, r, 0, TAU, 6)
      : ([
          [-hx, -hy],
          [hx, -hy],
          [hx, hy],
          [-hx, hy],
        ] as Vec2[]);
  const pts2 = uv.map(([u, v]) => roundPt(proj2(cam, [cx + u, cy + v, cz])));
  return {
    points: pts2,
    d: polyPath(pts2, true),
    fill: options.color ?? "#000000",
    shade: "top",
    depth: dot3(options.center, cam.view) - 0.01,
    order: options.order ?? -1,
    opacity: options.opacity ?? 0.14,
    bounds: { min: [cx - hx, cy - hy, cz - 0.01], max: [cx + hx, cy + hy, cz] },
    faceOrder: 0,
    ...(options.tag !== undefined ? { tag: options.tag } : {}),
  };
}

/* ------------------------------------------------------------------- perspective helpers */

/**
 * Returns an SVG `matrix(a b c d e f)` transform that maps 2D local coordinates `(x, y)` onto a
 * 3D plane defined by `origin` and tangent vectors `u` (local `+x`) and `v` (local `+y`).
 *
 * Common bases with the default camera:
 * - Top face readable up-right (keycap legends, labels): `u = [0, 1, 0], v = [1, 0, 0]`
 * - Floor plane aligned to world axes: `u = [1, 0, 0], v = [0, -1, 0]`
 * - Front-left (`-y`) vertical face: `u = [1, 0, 0], v = [0, 0, -1]`
 * - Front-right (`+x`) vertical face: `u = [0, 1, 0], v = [0, 0, -1]`
 */
export function isoFaceTransform(cam: IsoCamera, origin: Vec3, u: Vec3, v: Vec3): string {
  const p0 = proj2(cam, origin);
  const a = dot3(u, cam.right) * cam.scale;
  const b = -dot3(u, cam.up) * cam.scale;
  const c = dot3(v, cam.right) * cam.scale;
  const d = -dot3(v, cam.up) * cam.scale;
  return `matrix(${fmt(a)} ${fmt(b)} ${fmt(c)} ${fmt(d)} ${fmt(p0[0])} ${fmt(p0[1])})`;
}

/**
 * Projects a true 3D circle lying on an isometric face (`"top"`, `"left"`, `"right"`, or custom
 * `{ u, v }` tangent axes) into an exact 4-segment cubic-Bezier SVG path string.
 */
export function isoCirclePath(
  cam: IsoCamera,
  center: Vec3,
  radius: number,
  face: FaceShade | { readonly u: Vec3; readonly v: Vec3 } = "top",
): string {
  if (radius <= EPS) return "";
  let u: Vec3;
  let v: Vec3;
  if (typeof face === "string") {
    if (face === "top") {
      u = [1, 0, 0];
      v = [0, 1, 0];
    } else if (face === "left") {
      u = [1, 0, 0];
      v = [0, 0, 1];
    } else {
      u = [0, 1, 0];
      v = [0, 0, 1];
    }
  } else {
    u = face.u;
    v = face.v;
  }

  const steps = 4;
  const da = TAU / steps;
  const k = (4 / 3) * Math.tan(da / 4);
  const pt = (a: number): Vec2 => proj2(cam, add3(center, add3(scale3(u, Math.cos(a) * radius), scale3(v, Math.sin(a) * radius))));
  const tan = (a: number): Vec2 => {
    const t3 = add3(scale3(u, -Math.sin(a) * radius), scale3(v, Math.cos(a) * radius));
    return [dot3(t3, cam.right) * cam.scale, -dot3(t3, cam.up) * cam.scale];
  };

  const s0 = pt(0);
  let d = `M${fmt(s0[0])} ${fmt(s0[1])}`;
  for (let i = 0; i < steps; i++) {
    const a0 = i * da;
    const a1 = a0 + da;
    const p0 = pt(a0);
    const p3 = pt(a1);
    const d0 = tan(a0);
    const d1 = tan(a1);
    d += `C${fmt(p0[0] + k * d0[0])} ${fmt(p0[1] + k * d0[1])} ${fmt(p3[0] - k * d1[0])} ${fmt(p3[1] - k * d1[1])} ${fmt(p3[0])} ${fmt(p3[1])}`;
  }
  return `${d}Z`;
}

/* ------------------------------------------------------------------------------- sorting */

interface SortNode {
  readonly faces: SolidFace[];
  readonly bounds?: SolidBounds;
  readonly depth: number;
  readonly minIdx: number;
}

function boundsKey(b: SolidBounds): string {
  return `${fmt(b.min[0])},${fmt(b.min[1])},${fmt(b.min[2])}|${fmt(b.max[0])},${fmt(b.max[1])},${fmt(b.max[2])}`;
}

/**
 * Returns true if solid `a` is strictly behind solid `b` from the given camera view direction,
 * meaning `a` must be drawn before `b` regardless of height differences.
 */
function isStrictlyBehind(a: SolidBounds, b: SolidBounds, view: Vec3): boolean {
  const tol = 1e-3;
  let aBehindB = false;
  let bBehindA = false;
  for (let k = 0; k < 3; k++) {
    const vk = view[k];
    if (Math.abs(vk) <= EPS) continue;
    if (vk > 0) {
      if (a.max[k] <= b.min[k] + tol) aBehindB = true;
      else if (b.max[k] <= a.min[k] + tol) bBehindA = true;
    } else {
      if (a.min[k] >= b.max[k] - tol) aBehindB = true;
      else if (b.min[k] >= a.max[k] - tol) bBehindA = true;
    }
  }
  return aBehindB && !bBehindA;
}

/**
 * Sorts solid faces back-to-front without mutating the input array.
 *
 * Accepts either a flat `SolidFace[]` or an array of `SolidFace | SolidFace[]`.
 * Groups faces sharing identical 3D `bounds` within each `order` bucket and performs a topological
 * AABB occlusion sort along `cam.view` (defaulting to the standard isometric camera), with
 * deterministic `(order, depth, inputIndex)` tie-breaking. Tall rear blocks always draw behind
 * short front blocks.
 */
export function sortSolids(items: readonly SolidSortItem[], cam?: IsoCamera): SolidFace[] {
  const flat: { face: SolidFace; idx: number }[] = [];
  let idx = 0;
  for (const item of items) {
    if (Array.isArray(item)) {
      for (const f of item as readonly SolidFace[]) flat.push({ face: f, idx: idx++ });
    } else {
      flat.push({ face: item as SolidFace, idx: idx++ });
    }
  }
  if (flat.length <= 1) return flat.map((e) => e.face);

  const view = cam ? cam.view : DEFAULT_VIEW;

  // Partition into explicit painter-order buckets first.
  const buckets = new Map<number, { face: SolidFace; idx: number }[]>();
  for (const entry of flat) {
    const order = entry.face.order ?? 0;
    const list = buckets.get(order);
    if (list) list.push(entry);
    else buckets.set(order, [entry]);
  }

  const orderKeys = [...buckets.keys()].sort((a, b) => a - b);
  const out: SolidFace[] = [];

  for (const order of orderKeys) {
    const list = buckets.get(order)!;

    // Group faces that belong to the same solid (same 3D bounds).
    const nodes: SortNode[] = [];
    const byBounds = new Map<string, { faces: { face: SolidFace; idx: number }[]; bounds: SolidBounds }>();
    for (const entry of list) {
      if (entry.face.bounds) {
        const key = `${boundsKey(entry.face.bounds)}|${entry.face.tag ?? ""}`;
        const existing = byBounds.get(key);
        if (existing) existing.faces.push(entry);
        else byBounds.set(key, { faces: [entry], bounds: entry.face.bounds });
      } else {
        nodes.push({
          faces: [entry.face],
          depth: entry.face.depth,
          minIdx: entry.idx,
        });
      }
    }

    for (const group of byBounds.values()) {
      group.faces.sort(
        (a, b) =>
          (a.face.faceOrder ?? 0) - (b.face.faceOrder ?? 0) ||
          a.face.depth - b.face.depth ||
          a.idx - b.idx,
      );
      let sumD = 0;
      let minIdx = Infinity;
      for (const e of group.faces) {
        sumD += e.face.depth;
        if (e.idx < minIdx) minIdx = e.idx;
      }
      nodes.push({
        faces: group.faces.map((e) => e.face),
        bounds: group.bounds,
        depth: sumD / group.faces.length,
        minIdx,
      });
    }

    const n = nodes.length;
    if (n === 1) {
      out.push(...nodes[0].faces);
      continue;
    }

    // Build AABB precedence DAG among bounded solids.
    const adj: number[][] = Array.from({ length: n }, () => []);
    const inDeg = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const bi = nodes[i].bounds;
      if (!bi) continue;
      for (let j = i + 1; j < n; j++) {
        const bj = nodes[j].bounds;
        if (!bj) continue;
        if (isStrictlyBehind(bi, bj, view)) {
          adj[i].push(j);
          inDeg[j]++;
        } else if (isStrictlyBehind(bj, bi, view)) {
          adj[j].push(i);
          inDeg[i]++;
        }
      }
    }

    // Kahn's topological sort, breaking ties by (depth, minIdx).
    const emitted = new Uint8Array(n);
    let remaining = n;
    while (remaining > 0) {
      let best = -1;
      for (let i = 0; i < n; i++) {
        if (emitted[i] || inDeg[i] !== 0) continue;
        if (
          best === -1 ||
          nodes[i].depth < nodes[best].depth ||
          (nodes[i].depth === nodes[best].depth && nodes[i].minIdx < nodes[best].minIdx)
        ) {
          best = i;
        }
      }
      // Cycle fallback (only if boxes interpenetrate): pick smallest depth among unemitted nodes.
      if (best === -1) {
        for (let i = 0; i < n; i++) {
          if (emitted[i]) continue;
          if (
            best === -1 ||
            nodes[i].depth < nodes[best].depth ||
            (nodes[i].depth === nodes[best].depth && nodes[i].minIdx < nodes[best].minIdx)
          ) {
            best = i;
          }
        }
      }
      emitted[best] = 1;
      remaining--;
      out.push(...nodes[best].faces);
      for (const next of adj[best]) inDeg[next]--;
    }
  }

  return out;
}
