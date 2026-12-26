/**
 * Pure, dependency-free isometric line-art kit for SVG. Projects 3D geometry into rounded 2D path
 * data (`body`, `ink`, `outline`, `detail`) with back-face culling, directional solid-ink shading,
 * and back-to-front painter sorting. Safe on server and client; no DOM, React, or randomness.
 *
 * @example
 * ```ts
 * import { createCamera, box, compose, isoPathProps } from "@/lib/iso-line";
 *
 * const cam = createCamera({ scale: 1.5, origin: [200, 160] });
 * const paths = compose(box(cam, { size: [80, 60, 24], chamfer: 4 }));
 * // Render each path with: <path {...isoPathProps(p, { body: "#f4efe6", ink: "#241612" })} />
 * ```
 */

/** A 2D point `[x, y]` in SVG or face-local coordinates. */
export type Vec2 = readonly [x: number, y: number];
/** A 3D point or vector `[x, y, z]` in right-handed Z-up world coordinates. */
export type Vec3 = readonly [x: number, y: number, z: number];
/** Principal coordinate axis. */
export type Axis = "x" | "y" | "z";
/** Directed face identifier on an axis-aligned box. */
export type BoxFace = "+x" | "-x" | "+y" | "-y" | "+z" | "-z";
/** Visual role of an emitted SVG path. */
export type IsoKind = "body" | "ink" | "outline" | "detail";
/** Curve interpolation mode for 3D tubes and ribbons. */
export type CurveMode = "catmull" | "bezier" | "polyline";

/** Stroke width in SVG user units for major outlines and silhouettes. */
export const OUTLINE_WEIGHT = 2;
/** Stroke width in SVG user units for fine surface details, creases, grooves and traces. */
export const DETAIL_WEIGHT = 1;
/** Default isometric azimuth (45° around world Z). */
export const ISO_YAW = Math.PI / 4;
/** Default true isometric elevation (`atan(1 / sqrt(2))`, ~35.264°). */
export const ISO_PITCH = Math.atan(1 / Math.SQRT2);
/** Top-down elevation (`90°`) for turning a horizontal layer flat to face the viewer. */
export const FLAT_PITCH = Math.PI / 2;
/** Declared first: `DEFAULT_LIGHT` is computed while the module loads and needs it. */
const EPS = 1e-6;

/** Default directional light vector pointing upper-left-front (normalized). */
export const DEFAULT_LIGHT: Vec3 = norm3([-0.48, -0.35, 0.8]);

/** Shared painter-order bucket and tag options accepted by all primitives. */
export interface IsoBaseOptions { readonly order?: number; readonly tag?: string; }
/** Two-color palette for rendering `IsoPath` entries (one body color, one ink color). */
export interface IsoPalette { readonly body: string; readonly ink: string; }
/** Result of projecting a 3D point through an `IsoCamera`. */
export interface ProjectedPoint { readonly x: number; readonly y: number; readonly depth: number; }
/** Options for `group()` (forced `order`, optional 3D `anchor` for sibling sorting, `tag`). */
export interface GroupOptions extends IsoBaseOptions { readonly anchor?: Vec3; }
/** Anything accepted by `group()` and `compose()`. */
export type IsoItem = IsoPath | IsoGroup | readonly IsoPath[];

/** A single projected SVG path command ready to render. */
export interface IsoPath {
  readonly d: string; readonly kind: IsoKind; readonly depth: number;
  readonly order?: number; readonly width?: number; readonly fillRule?: "nonzero" | "evenodd"; readonly tag?: string;
}
/** An atomic group of internally sorted paths sorted as one unit against sibling groups. */
export interface IsoGroup { readonly paths: readonly IsoPath[]; readonly order: number; readonly depth: number; readonly tag?: string; }
/** Plain SVG `<path>` attributes returned by `isoPathProps()`. */
export interface IsoPathAttrs {
  readonly d: string; readonly fill: string; readonly stroke: string;
  readonly strokeWidth?: number; readonly strokeLinecap?: "round"; readonly strokeLinejoin?: "round"; readonly fillRule?: "nonzero" | "evenodd";
}
/** Configuration options for `createCamera()` (yaw/pitch in radians, scale, origin, light). */
export interface CameraOptions { readonly yaw?: number; readonly pitch?: number; readonly scale?: number; readonly origin?: Vec2; readonly light?: Vec3; }
/** Immutable orthographic camera basis and lighting frame. */
export interface IsoCamera {
  readonly yaw: number; readonly pitch: number; readonly scale: number; readonly origin: Vec2;
  readonly right: Vec3; readonly up: Vec3; readonly view: Vec3; readonly light: Vec3;
}
/** Local right-handed coordinate frame (`u × v === normal`) on one face of a box or plane. */
export interface FaceFrame { readonly origin: Vec3; readonly u: Vec3; readonly v: Vec3; readonly normal: Vec3; readonly size: Vec2; }

/** Options for `box()` (optional all-edge or single-axis chamfer and shading override). */
export interface BoxOptions extends IsoBaseOptions {
  readonly center?: Vec3; readonly size: Vec3;
  readonly chamfer?: number; readonly chamferAxis?: Axis | "all"; readonly shade?: "auto" | "body" | "ink";
}
/** Circular hole specification for `plate()`. */
export interface PlateHole { readonly at: Vec2; readonly radius: number; readonly padRadius?: number; readonly through?: boolean; readonly depth?: number; }
/** Elongated stadium slot specification for `plate()`. */
export interface PlateSlot { readonly at: Vec2; readonly length: number; readonly width: number; readonly along?: "x" | "y"; readonly through?: boolean; readonly depth?: number; }
/** Rectangular recessed pocket or through-window specification for `plate()`. */
export interface PlateWindow {
  readonly at: Vec2; readonly size: Vec2; readonly corner?: number; readonly cornerStyle?: "chamfer" | "round";
  readonly through?: boolean; readonly depth?: number; readonly bevel?: number;
}
/** Options for `plate()` (chamfered/rounded horizontal plate with holes, slots, windows, groove). */
export interface PlateOptions extends IsoBaseOptions {
  readonly center?: Vec3; readonly size: Vec3; readonly corner?: number; readonly cornerStyle?: "chamfer" | "round";
  readonly holes?: readonly PlateHole[]; readonly slots?: readonly PlateSlot[]; readonly windows?: readonly PlateWindow[]; readonly grooveInset?: number;
}
/** Radial sector window ring cut into a `cylinder()` or `disc()` cap. */
export interface DiscWindows {
  readonly count: number; readonly innerRadius: number; readonly outerRadius: number; readonly spanAngle: number;
  readonly cornerRadius?: number; readonly rotation?: number; readonly through?: boolean; readonly depth?: number; readonly bevel?: number;
}
/** Small circular hole placed on a `cylinder()` or `disc()` cap in polar coordinates. */
export interface CapHole { readonly radius: number; readonly angle: number; readonly holeRadius: number; readonly padRadius?: number; }
/** Options for `cylinder()` (supports tapered frustums, hollow rings, grooves, and windows). */
export interface CylinderOptions extends IsoBaseOptions {
  readonly center?: Vec3; readonly axis?: Axis | Vec3; readonly radius: number; readonly topRadius?: number; readonly length: number;
  readonly innerRadius?: number; readonly boreThrough?: boolean; readonly boreDepth?: number;
  readonly grooves?: readonly number[]; readonly windows?: DiscWindows; readonly capHoles?: readonly CapHole[];
  readonly capShade?: "auto" | "body" | "ink"; readonly sideShade?: "auto" | "body" | "ink";
}
/** Options for `disc()` (thin cylinder or flanged wheel face). */
export interface DiscOptions extends Omit<CylinderOptions, "length"> { readonly thickness?: number; }
/** Options for `ring()` (hollow cylinder, washer, or tactile pad). */
export interface RingOptions extends Omit<CylinderOptions, "radius" | "innerRadius" | "length"> {
  readonly outerRadius: number; readonly innerRadius: number; readonly thickness?: number;
}
/** Options for `windingRows()` (stacked torus-like cable coils along a spool axis). */
export interface WindingRowsOptions extends IsoBaseOptions {
  readonly center?: Vec3; readonly axis?: Axis | Vec3; readonly radius: number; readonly wireRadius: number; readonly length: number;
  readonly count?: number; readonly visibleCount?: number; readonly unwindFrom?: "front" | "back"; readonly radialLayers?: number; readonly shadowBand?: boolean;
}
/** Options for `pin()` (connector pin with optional collar, shaft, and tapered tip). */
export interface PinOptions extends IsoBaseOptions {
  readonly base: Vec3; readonly axis?: Axis | Vec3; readonly direction?: 1 | -1; readonly radius: number; readonly length: number;
  readonly tipLength?: number; readonly tipRadius?: number; readonly collarRadius?: number; readonly collarLength?: number;
}
/** Options for `tube()` (3D cable from control points with constant screen width). */
export interface TubeOptions extends IsoBaseOptions {
  readonly points: readonly Vec3[]; readonly width: number; readonly curve?: CurveMode; readonly samples?: number;
  readonly startCap?: "flat" | "round"; readonly endCap?: "flat" | "round"; readonly detailLine?: boolean; readonly shadowEdge?: boolean; readonly segments?: number;
}
/** Options for `ribbon()` (flat 3D flexible ribbon cable with parallel surface traces). */
export interface RibbonOptions extends IsoBaseOptions {
  readonly points: readonly Vec3[]; readonly width: number; readonly widthAxis?: Axis | Vec3;
  readonly thickness?: number; readonly traces?: number; readonly curve?: CurveMode; readonly samples?: number;
}
/** Style options for `facePolyline()`, `facePolygon()`, and `faceCircle()`. */
export interface FaceStyleOptions extends IsoBaseOptions { readonly kind?: IsoKind; readonly width?: number; readonly lift?: number; readonly closed?: boolean; }
/** Options for `faceGrooves()` (parallel lines or filled vent/contact bars on a box face). */
export interface FaceGroovesOptions extends IsoBaseOptions {
  readonly at?: Vec2; readonly count: number; readonly length: number; readonly spacing: number;
  readonly along?: "u" | "v"; readonly barWidth?: number; readonly kind?: IsoKind;
}
/** Options for `faceRecess()` (3D recessed pocket, socket cavity, or circular grommet on a face). */
export interface FaceRecessOptions extends IsoBaseOptions {
  readonly at?: Vec2; readonly shape?: "rect" | "circle"; readonly size?: Vec2; readonly radius?: number;
  readonly corner?: number; readonly cornerStyle?: "chamfer" | "round"; readonly depth: number;
  readonly floorKind?: "body" | "ink"; readonly wallShade?: "ink" | "auto"; readonly bevel?: number;
}

const TAU = Math.PI * 2;
const ZERO3: Vec3 = [0, 0, 0];
const add3 = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale3 = (v: Vec3, s: number): Vec3 => [v[0] * s, v[1] * s, v[2] * s];
const dot3 = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function norm3(v: Vec3): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]);
  return l > EPS ? [v[0] / l, v[1] / l, v[2] / l] : [0, 0, 1];
}
const axisVec = (axis: Axis | Vec3): Vec3 =>
  axis === "x" ? [1, 0, 0] : axis === "y" ? [0, 1, 0] : axis === "z" ? [0, 0, 1] : norm3(axis);
function axisBasis(axis: Axis | Vec3): { u: Vec3; v: Vec3; a: Vec3 } {
  if (axis === "z") return { u: [1, 0, 0], v: [0, 1, 0], a: [0, 0, 1] };
  if (axis === "x") return { u: [0, 1, 0], v: [0, 0, 1], a: [1, 0, 0] };
  if (axis === "y") return { u: [0, 0, 1], v: [1, 0, 0], a: [0, 1, 0] };
  const a = norm3(axis), u = norm3(cross3(Math.abs(a[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], a));
  return { u, v: cross3(a, u), a };
}
const pickBase = (o: IsoBaseOptions): IsoBaseOptions => ({ order: o.order, tag: o.tag });

/** Rounds a coordinate to 2 decimal places and normalizes `-0` and non-finite values to `"0"`. */
export function fmt(value: number): string {
  if (!Number.isFinite(value)) return "0";
  const r = Math.round(value * 100) / 100;
  return r === 0 ? "0" : String(r);
}

/** Creates an immutable orthographic camera with right-handed Z-up projection and lighting. */
export function createCamera(options: CameraOptions = {}): IsoCamera {
  const yaw = options.yaw ?? ISO_YAW, pitch = options.pitch ?? ISO_PITCH;
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  return {
    yaw, pitch, scale: options.scale ?? 1, origin: options.origin ?? [0, 0],
    right: [cy, sy, 0], up: [-sp * sy, sp * cy, cp], view: [cp * sy, -cp * cy, sp],
    light: options.light ? norm3(options.light) : DEFAULT_LIGHT,
  };
}

/** Projects a 3D world point `[x, y, z]` into 2D SVG coordinates plus camera-space depth. */
export const project = (cam: IsoCamera, point: Vec3): ProjectedPoint => ({
  x: cam.origin[0] + dot3(point, cam.right) * cam.scale,
  y: cam.origin[1] - dot3(point, cam.up) * cam.scale,
  depth: dot3(point, cam.view),
});
const proj2 = (cam: IsoCamera, p: Vec3): Vec2 => [
  cam.origin[0] + dot3(p, cam.right) * cam.scale,
  cam.origin[1] - dot3(p, cam.up) * cam.scale,
];

/** Returns `true` when a surface with the given outward normal faces the camera. */
export const isFrontFacing = (cam: IsoCamera, normal: Vec3): boolean => dot3(normal, cam.view) > EPS;
/** Returns `true` when a surface with the given outward normal receives direct light. */
export const isLit = (cam: IsoCamera, normal: Vec3): boolean => dot3(normal, cam.light) >= -1e-4;
/** Maps a surface normal to `"body"` (lit) or `"ink"` (pointing away from the light). */
export const faceKind = (cam: IsoCamera, normal: Vec3): "body" | "ink" => (isLit(cam, normal) ? "body" : "ink");

/** Maps an `IsoPath` and two-color `IsoPalette` to plain SVG `<path>` attributes. */
export function isoPathProps(path: IsoPath, palette: IsoPalette): IsoPathAttrs {
  const w = path.width ?? (path.kind === "detail" || path.kind === "ink" ? DETAIL_WEIGHT : OUTLINE_WEIGHT);
  const fill = path.kind === "body" ? palette.body : path.kind === "ink" ? palette.ink : "none";
  const fr = path.fillRule ? { fillRule: path.fillRule } : {};
  return w === 0
    ? { d: path.d, fill, stroke: "none", ...fr }
    : { d: path.d, fill, stroke: palette.ink, strokeWidth: w, strokeLinecap: "round", strokeLinejoin: "round", ...fr };
}

/** Formats a 2D polyline or polygon as a rounded SVG path string. */
export function polyPath(points: readonly Vec2[], closed = true): string {
  if (points.length === 0) return "";
  let d = `M${fmt(points[0][0])} ${fmt(points[0][1])}`;
  for (let i = 1; i < points.length; i++) d += `L${fmt(points[i][0])} ${fmt(points[i][1])}`;
  return closed ? `${d}Z` : d;
}

const mk = (d: string, kind: IsoKind, depth: number, base?: IsoBaseOptions, extra?: { width?: number; fillRule?: "nonzero" | "evenodd" }): IsoPath => ({
  d, kind, depth,
  ...(base?.order !== undefined ? { order: base.order } : {}),
  ...(extra?.width !== undefined ? { width: extra.width } : {}),
  ...(extra?.fillRule !== undefined ? { fillRule: extra.fillRule } : {}),
  ...(base?.tag !== undefined ? { tag: base.tag } : {}),
});

function circleArcCmd(cam: IsoCamera, c: Vec3, u: Vec3, v: Vec3, r: number, a0: number, a1: number, move: boolean): string {
  const steps = Math.max(1, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 2))), da = (a1 - a0) / steps, k = (4 / 3) * Math.tan(da / 4);
  const pt = (a: number): Vec2 => proj2(cam, add3(c, add3(scale3(u, Math.cos(a) * r), scale3(v, Math.sin(a) * r))));
  const tan = (a: number): Vec2 => {
    const t = add3(scale3(u, -Math.sin(a) * r), scale3(v, Math.cos(a) * r));
    return [dot3(t, cam.right) * cam.scale, -dot3(t, cam.up) * cam.scale];
  };
  const s0 = pt(a0);
  let d = `${move ? "M" : "L"}${fmt(s0[0])} ${fmt(s0[1])}`;
  for (let i = 0; i < steps; i++) {
    const t0 = a0 + i * da, t1 = t0 + da, p0 = pt(t0), p3 = pt(t1), d0 = tan(t0), d1 = tan(t1);
    d += `C${fmt(p0[0] + k * d0[0])} ${fmt(p0[1] + k * d0[1])} ${fmt(p3[0] - k * d1[0])} ${fmt(p3[1] - k * d1[1])} ${fmt(p3[0])} ${fmt(p3[1])}`;
  }
  return d;
}
const fullCircleCmd = (cam: IsoCamera, c: Vec3, u: Vec3, v: Vec3, r: number): string =>
  `${circleArcCmd(cam, c, u, v, r, 0, TAU, true)}Z`;

function intersectArcs(a0: number, a1: number, b0: number, b1: number): [number, number][] {
  const out: [number, number][] = [], base = Math.floor((a0 - b0) / TAU) * TAU;
  for (let k = -1; k <= 2; k++) {
    const lo = Math.max(a0, b0 + base + k * TAU), hi = Math.min(a1, b1 + base + k * TAU);
    if (hi - lo > 1e-4) out.push([lo, hi]);
  }
  return out;
}

function darkWallArcs(cam: IsoCamera, u: Vec3, v: Vec3, a: Vec3, visA: number, visB: number, cosA = 1, sinA = 0): [number, number][] {
  const lu = dot3(u, cam.light), lv = dot3(v, cam.light), la = dot3(a, cam.light), lm = Math.hypot(lu, lv);
  if (lm <= EPS) return sinA * la < 0 ? [[visA, visB]] : [];
  const lk = (-sinA * la) / (cosA * lm);
  if (lk >= 1 - 1e-4) return [[visA, visB]];
  if (lk <= -1 + 1e-4) return [];
  const g = Math.acos(lk), thL = Math.atan2(lv, lu);
  return intersectArcs(visA, visB, thL + g, thL + TAU - g);
}

const isGroup = (item: IsoItem): item is IsoGroup => !Array.isArray(item) && "paths" in item;

/** Applies an explicit painter-sort `order` bucket (and optional `tag`) to a list of paths. */
export const withOrder = (paths: readonly IsoPath[], order: number, tag?: string): IsoPath[] =>
  paths.map((p) => ({ ...p, order, ...(tag !== undefined && p.tag === undefined ? { tag } : {}) }));

/** Stably sorts flat paths back-to-front by `(order ?? 0)` first, then `depth`. */
export const sortPaths = (paths: readonly IsoPath[]): IsoPath[] => compose(paths);

/**
 * Bundles parts into an atomic `IsoGroup`. Internal items sort back-to-front immediately and stay
 * locked together when `compose()` sorts the group against siblings by `order` then `depth`.
 */
export function group(cam: IsoCamera, items: readonly IsoItem[], options: GroupOptions = {}): IsoGroup {
  const flat = compose(...items);
  const paths = options.tag === undefined ? flat : flat.map((p) => (p.tag === undefined ? { ...p, tag: options.tag } : p));
  const depth = options.anchor ? dot3(options.anchor, cam.view) : paths.length > 0 ? paths.reduce((s, p) => s + p.depth, 0) / paths.length : 0;
  return { paths, order: options.order ?? 0, depth, ...(options.tag !== undefined ? { tag: options.tag } : {}) };
}

/**
 * Composes paths, path arrays, and `IsoGroup`s into one painter-sorted `IsoPath[]`.
 * Groups preserve their internal order while sorting cleanly against sibling groups and paths.
 */
export function compose(...items: readonly IsoItem[]): IsoPath[] {
  const entries: { order: number; depth: number; idx: number; paths: readonly IsoPath[] }[] = [];
  let idx = 0;
  for (const item of items) {
    if (Array.isArray(item)) for (const p of item as readonly IsoPath[]) entries.push({ order: p.order ?? 0, depth: p.depth, idx: idx++, paths: [p] });
    else if (isGroup(item)) entries.push({ order: item.order, depth: item.depth, idx: idx++, paths: item.paths });
    else { const p = item as IsoPath; entries.push({ order: p.order ?? 0, depth: p.depth, idx: idx++, paths: [p] }); }
  }
  entries.sort((a, b) => a.order - b.order || a.depth - b.depth || a.idx - b.idx);
  const out: IsoPath[] = [];
  for (const e of entries) for (const p of e.paths) out.push(p);
  return out;
}

/** Computes a local `FaceFrame` on one of the 6 faces of an axis-aligned box. */
export function boxFaceFrame(target: { readonly center?: Vec3; readonly size: Vec3 }, face: BoxFace): FaceFrame {
  const c = target.center ?? ZERO3, [sx, sy, sz] = target.size;
  switch (face) {
    case "+z": return { origin: [c[0], c[1], c[2] + sz / 2], u: [1, 0, 0], v: [0, 1, 0], normal: [0, 0, 1], size: [sx, sy] };
    case "-z": return { origin: [c[0], c[1], c[2] - sz / 2], u: [1, 0, 0], v: [0, -1, 0], normal: [0, 0, -1], size: [sx, sy] };
    case "+x": return { origin: [c[0] + sx / 2, c[1], c[2]], u: [0, 1, 0], v: [0, 0, 1], normal: [1, 0, 0], size: [sy, sz] };
    case "-x": return { origin: [c[0] - sx / 2, c[1], c[2]], u: [0, -1, 0], v: [0, 0, 1], normal: [-1, 0, 0], size: [sy, sz] };
    case "+y": return { origin: [c[0], c[1] + sy / 2, c[2]], u: [-1, 0, 0], v: [0, 0, 1], normal: [0, 1, 0], size: [sx, sz] };
    case "-y": return { origin: [c[0], c[1] - sy / 2, c[2]], u: [1, 0, 0], v: [0, 0, 1], normal: [0, -1, 0], size: [sx, sz] };
  }
}

/** Converts face-local `[u, v]` coordinates (plus optional outward `lift`) into a 3D world point. */
export const facePoint = (frame: FaceFrame, u: number, v: number, lift = 0): Vec3 =>
  add3(frame.origin, add3(add3(scale3(frame.u, u), scale3(frame.v, v)), scale3(frame.normal, lift)));
const projFaceUV = (cam: IsoCamera, f: FaceFrame, pts: readonly Vec2[], lift = 0): Vec2[] =>
  pts.map(([u, v]) => proj2(cam, facePoint(f, u, v, lift)));
const faceDepth = (cam: IsoCamera, f: FaceFrame, lift: number, bias: number): number =>
  dot3(f.origin, cam.view) + bias + lift * dot3(f.normal, cam.view);

/** Draws an open or closed polyline on a box face (automatically culled if the face is hidden). */
export function facePolyline(cam: IsoCamera, frame: FaceFrame, points: readonly Vec2[], options: FaceStyleOptions = {}): IsoPath[] {
  if (!isFrontFacing(cam, frame.normal) || points.length < 2) return [];
  const lift = options.lift ?? 0;
  return [mk(polyPath(projFaceUV(cam, frame, points, lift), options.closed ?? false), options.kind ?? "detail", faceDepth(cam, frame, lift, 0.005), options, { width: options.width })];
}

/** Draws a closed polygon on a box face (automatically culled if the face is hidden). */
export function facePolygon(cam: IsoCamera, frame: FaceFrame, points: readonly Vec2[], options: FaceStyleOptions = {}): IsoPath[] {
  if (!isFrontFacing(cam, frame.normal) || points.length < 3) return [];
  const lift = options.lift ?? 0;
  return [mk(polyPath(projFaceUV(cam, frame, points, lift), true), options.kind ?? "body", faceDepth(cam, frame, lift, 0.004), options, { width: options.width })];
}

/** Draws an exact projected circle/ellipse on a box face (automatically culled if hidden). */
export function faceCircle(cam: IsoCamera, frame: FaceFrame, center: Vec2, radius: number, options: FaceStyleOptions = {}): IsoPath[] {
  if (!isFrontFacing(cam, frame.normal) || radius <= 0) return [];
  const lift = options.lift ?? 0;
  return [mk(fullCircleCmd(cam, facePoint(frame, center[0], center[1], lift), frame.u, frame.v, radius), options.kind ?? "detail", faceDepth(cam, frame, lift, 0.005), options, { width: options.width })];
}

/** Draws evenly spaced parallel grip grooves, vents, or contact bars on a box face. */
export function faceGrooves(cam: IsoCamera, frame: FaceFrame, options: FaceGroovesOptions): IsoPath[] {
  if (!isFrontFacing(cam, frame.normal) || options.count <= 0) return [];
  const [cu, cv] = options.at ?? [0, 0], along = options.along ?? "u", half = options.length / 2, bw = options.barWidth ?? 0;
  const out: IsoPath[] = [], base = pickBase(options);
  for (let i = 0; i < options.count; i++) {
    const off = (i - (options.count - 1) / 2) * options.spacing;
    if (bw > 0) {
      const hb = bw / 2, kind = options.kind ?? "ink";
      const q: Vec2[] = along === "u"
        ? [[cu - half, cv + off - hb], [cu + half, cv + off - hb], [cu + half, cv + off + hb], [cu - half, cv + off + hb]]
        : [[cu + off - hb, cv - half], [cu + off + hb, cv - half], [cu + off + hb, cv + half], [cu + off - hb, cv + half]];
      out.push(...facePolygon(cam, frame, q, { kind, width: kind === "body" ? 0 : DETAIL_WEIGHT, ...base }));
    } else {
      const seg: Vec2[] = along === "u" ? [[cu - half, cv + off], [cu + half, cv + off]] : [[cu + off, cv - half], [cu + off, cv + half]];
      out.push(...facePolyline(cam, frame, seg, { kind: options.kind ?? "detail", ...base }));
    }
  }
  return out;
}

function clipConvex2D(subject: readonly Vec2[], clip: readonly Vec2[]): Vec2[] {
  let out = subject.slice();
  for (let i = 0; i < clip.length && out.length > 0; i++) {
    const a = clip[i], b = clip[(i + 1) % clip.length], ex = b[0] - a[0], ey = b[1] - a[1];
    const dist = (p: Vec2) => ex * (p[1] - a[1]) - ey * (p[0] - a[0]), next: Vec2[] = [];
    for (let j = 0; j < out.length; j++) {
      const s = out[j], e = out[(j + 1) % out.length], ds = dist(s), de = dist(e);
      if (de >= -EPS) {
        if (ds < -EPS) { const t = ds / (ds - de); next.push([s[0] + t * (e[0] - s[0]), s[1] + t * (e[1] - s[1])]); }
        next.push(e);
      } else if (ds >= -EPS) {
        const t = ds / (ds - de); next.push([s[0] + t * (e[0] - s[0]), s[1] + t * (e[1] - s[1])]);
      }
    }
    out = next;
  }
  return out;
}

function rectContourUV(cx: number, cy: number, w: number, h: number, corner: number, style: "chamfer" | "round", segs = 5): Vec2[] {
  const hw = w / 2, hh = h / 2, c = Math.max(0, Math.min(corner, hw * 0.95, hh * 0.95));
  if (c <= EPS) return [[cx - hw, cy - hh], [cx + hw, cy - hh], [cx + hw, cy + hh], [cx - hw, cy + hh]];
  if (style === "chamfer") {
    return [[cx - hw + c, cy - hh], [cx + hw - c, cy - hh], [cx + hw, cy - hh + c], [cx + hw, cy + hh - c],
      [cx + hw - c, cy + hh], [cx - hw + c, cy + hh], [cx - hw, cy + hh - c], [cx - hw, cy - hh + c]];
  }
  const pts: Vec2[] = [];
  for (const [ox, oy, a0] of [[cx + hw - c, cy - hh + c, -Math.PI / 2], [cx + hw - c, cy + hh - c, 0], [cx - hw + c, cy + hh - c, Math.PI / 2], [cx - hw + c, cy - hh + c, Math.PI]] as const) {
    for (let i = 0; i <= segs; i++) { const a = a0 + (i / segs) * (Math.PI / 2); pts.push([ox + Math.cos(a) * c, oy + Math.sin(a) * c]); }
  }
  return pts;
}

function stadiumUV(cx: number, cy: number, length: number, width: number, along: "x" | "y", segs = 8): Vec2[] {
  const r = width / 2, hs = Math.max(0, length / 2 - r), pts: Vec2[] = [];
  const push = (u: number, v: number) => pts.push(along === "x" ? [cx + u, cy + v] : [cx + v, cy + u]);
  for (let i = 0; i <= segs; i++) { const a = -Math.PI / 2 + (i / segs) * Math.PI; push(hs + Math.cos(a) * r, Math.sin(a) * r); }
  for (let i = 0; i <= segs; i++) { const a = Math.PI / 2 + (i / segs) * Math.PI; push(-hs + Math.cos(a) * r, Math.sin(a) * r); }
  return pts;
}

function recessShiftUV(cam: IsoCamera, frame: FaceFrame, depth: number): Vec2 {
  const nv = dot3(frame.normal, cam.view);
  if (nv <= EPS) return [0, 0];
  const shift = sub3(scale3(cam.view, depth / nv), scale3(frame.normal, depth));
  return [dot3(shift, frame.u), dot3(shift, frame.v)];
}

function circularRecessPaths(
  cam: IsoCamera, frame: FaceFrame, at: Vec2, r: number, depth: number,
  through: boolean, floorKind: "body" | "ink", bd: number, base?: IsoBaseOptions,
): IsoPath[] {
  const frontC = facePoint(frame, at[0], at[1]), backC = facePoint(frame, at[0], at[1], -depth);
  const [su, sv] = recessShiftUV(cam, frame, depth), ux = su / r, vy = sv / r, dist = Math.hypot(ux, vy);
  const full = fullCircleCmd(cam, frontC, frame.u, frame.v, r);
  if (dist >= 2 - 1e-4) return [mk(full, "ink", bd, base, { width: DETAIL_WEIGHT })];
  if (dist <= 1e-4) return through ? [] : [mk(full, floorKind, bd, base, { width: DETAIL_WEIGHT })];
  const a = Math.atan2(vy, ux), b = Math.acos(dist / 2), t1 = a - b, t2 = a + b, f1 = a + Math.PI + b, f2 = a + Math.PI - b;
  const out: IsoPath[] = [];
  if (!through) out.push(mk(`${circleArcCmd(cam, frontC, frame.u, frame.v, r, t1, t2, true)}${circleArcCmd(cam, backC, frame.u, frame.v, r, f2, f1, false)}Z`, floorKind, bd - 0.0005, base, { width: DETAIL_WEIGHT }));
  out.push(mk(`${circleArcCmd(cam, frontC, frame.u, frame.v, r, t2, t1 + TAU, true)}${circleArcCmd(cam, backC, frame.u, frame.v, r, f1, f2, false)}Z`, "ink", bd, base, { width: DETAIL_WEIGHT }));
  return out;
}

function addCapHole(
  cam: IsoCamera, frame: FaceFrame, at: Vec2, radius: number, depth: number, through: boolean,
  bd: number, feats: IsoPath[], base?: IsoBaseOptions, padRadius?: number,
): string {
  const c = facePoint(frame, at[0], at[1]);
  feats.push(...circularRecessPaths(cam, frame, at, radius, depth, through, "body", bd + 0.001, base));
  if (padRadius && padRadius > radius) feats.push(mk(fullCircleCmd(cam, c, frame.u, frame.v, padRadius), "detail", bd + 0.002, base));
  return through ? fullCircleCmd(cam, c, frame.u, frame.v, radius) : "";
}

function polygonRecessPaths(
  cam: IsoCamera, frame: FaceFrame, contour: readonly Vec2[], depth: number,
  through: boolean, floorKind: "body" | "ink", wallShade: "ink" | "auto", bd: number, base?: IsoBaseOptions,
): IsoPath[] {
  const out: IsoPath[] = [], [su, sv] = recessShiftUV(cam, frame, depth);
  const floor = clipConvex2D(contour.map(([u, v]) => [u + su, v + sv]), contour);
  if (!through && floor.length >= 3) out.push(mk(polyPath(projFaceUV(cam, frame, floor), true), floorKind, bd - 0.0005, base, { width: DETAIL_WEIGHT }));
  for (let i = 0; i < contour.length; i++) {
    const p0 = contour[i], p1 = contour[(i + 1) % contour.length], ex = p1[0] - p0[0], ey = p1[1] - p0[1], el = Math.hypot(ex, ey);
    if (el <= EPS) continue;
    const wn = add3(scale3(frame.u, -ey / el), scale3(frame.v, ex / el));
    if (!isFrontFacing(cam, wn)) continue;
    const cl = clipConvex2D([p0, p1, [p1[0] + su, p1[1] + sv], [p0[0] + su, p0[1] + sv]], contour);
    if (cl.length >= 3) out.push(mk(polyPath(projFaceUV(cam, frame, cl), true), wallShade === "ink" ? "ink" : faceKind(cam, wn), bd, base, { width: DETAIL_WEIGHT }));
  }
  out.push(mk(polyPath(projFaceUV(cam, frame, contour), true), "outline", bd + 0.0005, base, { width: DETAIL_WEIGHT }));
  return out;
}

/** Draws a true 3D recessed pocket, socket cavity, or circular grommet on any face of a box. */
export function faceRecess(cam: IsoCamera, frame: FaceFrame, options: FaceRecessOptions): IsoPath[] {
  if (!isFrontFacing(cam, frame.normal)) return [];
  const at = options.at ?? [0, 0], bd = dot3(frame.origin, cam.view) + 0.004, out: IsoPath[] = [], base = pickBase(options);
  if (options.shape === "circle") {
    const r = options.radius ?? 6;
    if (options.bevel && options.bevel > 0) out.push(...faceCircle(cam, frame, at, r + options.bevel, { kind: "detail", ...base }));
    out.push(...circularRecessPaths(cam, frame, at, r, options.depth, false, options.floorKind ?? "ink", bd, base));
    out.push(...faceCircle(cam, frame, at, r, { kind: "outline", width: DETAIL_WEIGHT, ...base }));
    return out;
  }
  const [w, h] = options.size ?? [16, 16], corner = options.corner ?? 0, style = options.cornerStyle ?? "chamfer";
  if (options.bevel && options.bevel > 0) {
    out.push(...facePolyline(cam, frame, rectContourUV(at[0], at[1], w + options.bevel * 2, h + options.bevel * 2, corner + options.bevel * 0.6, style), { closed: true, kind: "detail", ...base }));
  }
  out.push(...polygonRecessPaths(cam, frame, rectContourUV(at[0], at[1], w, h, corner, style), options.depth, false, options.floorKind ?? "body", options.wallShade ?? "ink", bd, base));
  return out;
}

/** Draws a 3D box with optional all-edge or single-axis chamfering and solid-ink directional shading. */
export function box(cam: IsoCamera, options: BoxOptions): IsoPath[] {
  const c = options.center ?? ZERO3, [sx, sy, sz] = options.size;
  const hx = sx / 2, hy = sy / 2, hz = sz / 2, ch = Math.max(0, options.chamfer ?? 0);
  const axis = options.chamferAxis ?? "all", shade = options.shade ?? "auto", cd = dot3(c, cam.view), out: IsoPath[] = [];
  const emit = (verts: readonly Vec3[], normal: Vec3, w = OUTLINE_WEIGHT) => {
    if (!isFrontFacing(cam, normal)) return;
    let cx = 0, cy = 0, cz = 0;
    const pts: Vec2[] = [];
    for (const v of verts) { cx += v[0]; cy += v[1]; cz += v[2]; pts.push(proj2(cam, v)); }
    const n = verts.length, rel = dot3([cx / n - c[0], cy / n - c[1], cz / n - c[2]], cam.view);
    const kind: "body" | "ink" = shade === "auto" ? faceKind(cam, normal) : shade;
    out.push(mk(polyPath(pts, true), kind, cd + rel * 1e-4, options, { width: kind === "ink" ? DETAIL_WEIGHT : w }));
  };
  if (ch > EPS && axis !== "all") {
    const { u, v, a } = axisBasis(axis);
    const len = axis === "x" ? sx : axis === "y" ? sy : sz, wu = axis === "x" ? sy : axis === "y" ? sz : sx, wv = axis === "x" ? sz : axis === "y" ? sx : sy;
    const ring2 = rectContourUV(0, 0, wu, wv, Math.min(ch, wu * 0.45, wv * 0.45), "chamfer"), hl = len / 2;
    const lift = (pt: Vec2, s: number): Vec3 => add3(c, add3(add3(scale3(u, pt[0]), scale3(v, pt[1])), scale3(a, s)));
    for (let i = 0; i < ring2.length; i++) {
      const p0 = ring2[i], p1 = ring2[(i + 1) % ring2.length], ex = p1[0] - p0[0], ey = p1[1] - p0[1], el = Math.hypot(ex, ey);
      emit([lift(p0, -hl), lift(p1, -hl), lift(p1, hl), lift(p0, hl)], add3(scale3(u, ey / el), scale3(v, -ex / el)));
    }
    emit(ring2.map((pt) => lift(pt, hl)), a);
    emit([...ring2].reverse().map((pt) => lift(pt, -hl)), scale3(a, -1));
    return out;
  }
  const cc = ch <= EPS ? 0 : Math.min(ch, hx * 0.45, hy * 0.45, hz * 0.45);
  const ax = hx - cc, ay = hy - cc, az = hz - cc, s2 = Math.SQRT1_2, s3 = 1 / Math.sqrt(3);
  const p = (dx: number, dy: number, dz: number): Vec3 => [c[0] + dx, c[1] + dy, c[2] + dz];
  emit([p(-ax, -ay, hz), p(ax, -ay, hz), p(ax, ay, hz), p(-ax, ay, hz)], [0, 0, 1]);
  emit([p(-ax, ay, -hz), p(ax, ay, -hz), p(ax, -ay, -hz), p(-ax, -ay, -hz)], [0, 0, -1]);
  emit([p(hx, -ay, -az), p(hx, ay, -az), p(hx, ay, az), p(hx, -ay, az)], [1, 0, 0]);
  emit([p(-hx, ay, -az), p(-hx, -ay, -az), p(-hx, -ay, az), p(-hx, ay, az)], [-1, 0, 0]);
  emit([p(ax, hy, -az), p(-ax, hy, -az), p(-ax, hy, az), p(ax, hy, az)], [0, 1, 0]);
  emit([p(-ax, -hy, -az), p(ax, -hy, -az), p(ax, -hy, az), p(-ax, -hy, az)], [0, -1, 0]);
  if (cc > EPS) {
    for (const s of [-1, 1] as const) for (const t of [-1, 1] as const) {
      emit([p(s * hx, -ay, t * az), p(s * hx, ay, t * az), p(s * ax, ay, t * hz), p(s * ax, -ay, t * hz)], [s * s2, 0, t * s2], DETAIL_WEIGHT);
      emit([p(s * hx, t * ay, -az), p(s * ax, t * hy, -az), p(s * ax, t * hy, az), p(s * hx, t * ay, az)], [s * s2, t * s2, 0], DETAIL_WEIGHT);
      emit([p(-ax, s * hy, t * az), p(ax, s * hy, t * az), p(ax, s * ay, t * hz), p(-ax, s * ay, t * hz)], [0, s * s2, t * s2], DETAIL_WEIGHT);
      for (const q of [-1, 1] as const) emit([p(s * hx, t * ay, q * az), p(s * ax, t * hy, q * az), p(s * ax, t * ay, q * hz)], [s * s3, t * s3, q * s3], DETAIL_WEIGHT);
    }
  }
  return out;
}

function sampleRoundedWall(hx: number, hy: number, r: number, a0: number, a1: number): Vec2[] {
  const pts: Vec2[] = [], cs: [number, number][] = [[hx - r, hy - r], [-hx + r, hy - r], [-hx + r, -hy + r], [hx - r, -hy + r]];
  for (let q = Math.floor(a0 / (Math.PI / 2)); q <= Math.floor(a1 / (Math.PI / 2)); q++) {
    const lo = Math.max(a0, q * (Math.PI / 2)), hi = Math.min(a1, (q + 1) * (Math.PI / 2)), [ox, oy] = cs[((q % 4) + 4) % 4];
    const steps = Math.max(1, Math.ceil(((hi - lo) / (Math.PI / 2)) * 6));
    for (let i = 0; i <= steps; i++) { const a = lo + (i / steps) * (hi - lo); pts.push([ox + Math.cos(a) * r, oy + Math.sin(a) * r]); }
  }
  return pts;
}

/**
 * Draws a horizontal plate with chamfered or rounded corners, thickness, through/blind holes,
 * elongated slots, recessed or cut-through windows, and an optional perimeter groove.
 */
export function plate(cam: IsoCamera, options: PlateOptions): IsoPath[] {
  const c = options.center ?? ZERO3, [sx, sy, sz] = options.size;
  const hx = sx / 2, hy = sy / 2, hz = sz / 2, corner = Math.max(0, Math.min(options.corner ?? 0, hx * 0.9, hy * 0.9));
  const style = options.cornerStyle ?? "chamfer", bd = dot3(c, cam.view), out: IsoPath[] = [];
  if (style === "round" && corner > EPS) {
    if (Math.hypot(cam.view[0], cam.view[1]) > EPS) {
      const thF = Math.atan2(cam.view[1], cam.view[0]), visA = thF - Math.PI / 2, visB = thF + Math.PI / 2;
      const emitRib = (a0: number, a1: number, kind: "body" | "ink", bias: number) => {
        const uv = sampleRoundedWall(hx, hy, corner, a0, a1);
        out.push(mk(polyPath([...uv.map(([u, v]) => proj2(cam, [c[0] + u, c[1] + v, c[2] + hz])), ...uv.map(([u, v]) => proj2(cam, [c[0] + u, c[1] + v, c[2] - hz])).reverse()], true), kind, bd - 0.002 + bias, options, { width: kind === "ink" ? DETAIL_WEIGHT : OUTLINE_WEIGHT }));
      };
      emitRib(visA, visB, "body", 0);
      for (const [d0, d1] of darkWallArcs(cam, [1, 0, 0], [0, 1, 0], [0, 0, 1], visA, visB)) emitRib(d0, d1, "ink", 0.0005);
    }
  } else {
    const outer = rectContourUV(0, 0, sx, sy, corner, "chamfer");
    for (let i = 0; i < outer.length; i++) {
      const p0 = outer[i], p1 = outer[(i + 1) % outer.length], ex = p1[0] - p0[0], ey = p1[1] - p0[1], el = Math.hypot(ex, ey), nrm: Vec3 = [ey / el, -ex / el, 0];
      if (!isFrontFacing(cam, nrm)) continue;
      const kind = faceKind(cam, nrm);
      out.push(mk(polyPath([proj2(cam, [c[0] + p0[0], c[1] + p0[1], c[2] - hz]), proj2(cam, [c[0] + p1[0], c[1] + p1[1], c[2] - hz]), proj2(cam, [c[0] + p1[0], c[1] + p1[1], c[2] + hz]), proj2(cam, [c[0] + p0[0], c[1] + p0[1], c[2] + hz])], true), kind, bd - 0.002, options, { width: kind === "ink" ? DETAIL_WEIGHT : OUTLINE_WEIGHT }));
    }
  }
  const capFace: BoxFace = cam.view[2] >= 0 ? "+z" : "-z", frame = boxFaceFrame({ center: c, size: options.size }, capFace);
  if (!isFrontFacing(cam, frame.normal)) return out;
  const flipY = (p: Vec2): Vec2 => (capFace === "+z" ? p : [p[0], -p[1]]);
  let capD = polyPath(projFaceUV(cam, frame, rectContourUV(0, 0, sx, sy, corner, style, 6)), true), hasCut = false;
  const feats: IsoPath[] = [];
  for (const h of options.holes ?? []) {
    const cut = addCapHole(cam, frame, flipY(h.at), h.radius, h.depth ?? sz, h.through ?? true, bd, feats, options, h.padRadius);
    if (cut) { capD += cut; hasCut = true; }
  }
  for (const s of options.slots ?? []) {
    const through = s.through ?? true, at = flipY(s.at), ct = stadiumUV(at[0], at[1], s.length, s.width, s.along ?? "x");
    if (through) { capD += polyPath(projFaceUV(cam, frame, ct), true); hasCut = true; }
    feats.push(...polygonRecessPaths(cam, frame, ct, s.depth ?? sz, through, "body", "ink", bd + 0.001, options));
  }
  for (const w of options.windows ?? []) {
    const through = w.through ?? false, at = flipY(w.at), wc = w.corner ?? 0, ws = w.cornerStyle ?? "chamfer";
    const ct = rectContourUV(at[0], at[1], w.size[0], w.size[1], wc, ws);
    if (through) { capD += polyPath(projFaceUV(cam, frame, ct), true); hasCut = true; }
    if (w.bevel && w.bevel > 0) feats.push(mk(polyPath(projFaceUV(cam, frame, rectContourUV(at[0], at[1], w.size[0] + w.bevel * 2, w.size[1] + w.bevel * 2, wc + w.bevel * 0.6, ws)), true), "detail", bd + 0.002, options));
    feats.push(...polygonRecessPaths(cam, frame, ct, w.depth ?? (through ? sz : sz * 0.55), through, "body", "auto", bd + 0.001, options));
  }
  if (options.grooveInset && options.grooveInset > 0) {
    const g = options.grooveInset;
    feats.push(mk(polyPath(projFaceUV(cam, frame, rectContourUV(0, 0, Math.max(2, sx - g * 2), Math.max(2, sy - g * 2), Math.max(0, corner - g * 0.5), style, 5)), true), "detail", bd + 0.002, options));
  }
  const ck = faceKind(cam, frame.normal);
  out.push(mk(capD, ck, bd, options, { width: ck === "ink" ? DETAIL_WEIGHT : OUTLINE_WEIGHT, fillRule: hasCut ? "evenodd" : undefined }), ...feats);
  return out;
}

function sectorPolys(rIn: number, rOut: number, centerAngle: number, spanAngle: number, cornerR: number): { contour: Vec2[]; convexHull: Vec2[] } {
  const halfA = spanAngle / 2, cr = Math.max(0.5, Math.min(cornerR, (rOut - rIn) * 0.42, rIn * halfA * 0.65));
  const aIn = Math.max(0.02, halfA - Math.asin(Math.min(0.95, cr / (rIn + cr)))), aOut = Math.max(0.02, halfA - Math.asin(Math.min(0.95, cr / (rOut - cr))));
  const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n: number): Vec2[] =>
    Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (i / n) * (a1 - a0); return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
  const c2x = (rOut - cr) * Math.cos(aOut), c2y = (rOut - cr) * Math.sin(aOut), c3x = (rIn + cr) * Math.cos(aIn), c3y = (rIn + cr) * Math.sin(aIn);
  const topHalf = [...arc(0, 0, rOut, -aOut, aOut, 10), ...arc(c2x, c2y, cr, aOut, halfA + Math.PI / 2, 4), ...arc(c3x, c3y, cr, halfA + Math.PI / 2, aIn + Math.PI, 4)];
  const botHalf = [...arc(c3x, -c3y, cr, -aIn + Math.PI, -halfA + 1.5 * Math.PI, 4), ...arc(c2x, -c2y, cr, -halfA - Math.PI / 2, -aOut, 4)];
  const cs = Math.cos(centerAngle), sn = Math.sin(centerAngle), rot = (pts: Vec2[]): Vec2[] => pts.map(([x, y]) => [x * cs - y * sn, x * sn + y * cs]);
  return { contour: rot([...topHalf, ...arc(0, 0, rIn, aIn, -aIn, 8), ...botHalf]), convexHull: rot([...topHalf, ...botHalf]) };
}

function clipOutsideCircle(poly: readonly Vec2[], r: number): Vec2[] {
  if (poly.length < 3) return [];
  const r2 = r * r, out: Vec2[] = [];
  let exitPt: Vec2 | null = null;
  const hit = (a: Vec2, b: Vec2): Vec2 => {
    const dx = b[0] - a[0], dy = b[1] - a[1], qa = dx * dx + dy * dy, qb = 2 * (a[0] * dx + a[1] * dy), qc = a[0] * a[0] + a[1] * a[1] - r2;
    const sq = Math.sqrt(Math.max(0, qb * qb - 4 * qa * qc)), t1 = (-qb - sq) / (2 * qa), t = t1 >= 0 && t1 <= 1 ? t1 : Math.max(0, Math.min(1, (-qb + sq) / (2 * qa)));
    return [a[0] + t * dx, a[1] + t * dy];
  };
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], ao = a[0] * a[0] + a[1] * a[1] >= r2, bo = b[0] * b[0] + b[1] * b[1] >= r2;
    if (ao) out.push(a);
    if (ao && !bo) { exitPt = hit(a, b); out.push(exitPt); }
    else if (!ao && bo) {
      const enter = hit(a, b);
      if (exitPt) {
        const a0 = Math.atan2(exitPt[1], exitPt[0]);
        let da = Math.atan2(enter[1], enter[0]) - a0;
        while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
        for (let k = 1; k <= 4; k++) out.push([Math.cos(a0 + (k / 5) * da) * r, Math.sin(a0 + (k / 5) * da) * r]);
        exitPt = null;
      }
      out.push(enter);
    }
  }
  return out;
}

/**
 * Draws a cylinder, tapered frustum, hollow ring, or windowed flange along any 3D axis with
 * exact silhouette tangent joins and directional solid-ink side shading.
 */
export function cylinder(cam: IsoCamera, options: CylinderOptions): IsoPath[] {
  const c = options.center ?? ZERO3, { u, v, a } = axisBasis(options.axis ?? "z");
  const r0 = options.radius, r1 = options.topRadius ?? r0, hl = options.length / 2;
  const c0 = sub3(c, scale3(a, hl)), c1 = add3(c, scale3(a, hl)), bd = dot3(c, cam.view), out: IsoPath[] = [];
  const vu = dot3(u, cam.view), vv = dot3(v, cam.view), va = dot3(a, cam.view), vmag = Math.hypot(vu, vv);
  const slope = options.length > EPS ? (r0 - r1) / options.length : 0, alpha = Math.atan(slope);
  const kVis = vmag > EPS ? (-slope * va) / vmag : va * slope >= 0 ? -2 : 2;
  if (kVis < 1 - 1e-4 && options.length > EPS) {
    const thF = Math.atan2(vv, vu), delta = kVis <= -1 + 1e-4 ? Math.PI : Math.acos(kVis), visA = thF - delta, visB = thF + delta;
    const sidePath = (a0: number, a1: number): string => {
      if (a1 - a0 >= TAU - 1e-3) return fullCircleCmd(cam, c0, u, v, r0);
      const p0 = circleArcCmd(cam, c0, u, v, r0, a0, a1, true);
      const p1 = r1 > EPS ? circleArcCmd(cam, c1, u, v, r1, a1, a0, false) : `L${fmt(proj2(cam, c1)[0])} ${fmt(proj2(cam, c1)[1])}`;
      return `${p0}${p1}Z`;
    };
    const ss = options.sideShade ?? "auto";
    if (ss === "ink") out.push(mk(sidePath(visA, visB), "ink", bd - 0.002, options, { width: DETAIL_WEIGHT }));
    else {
      out.push(mk(sidePath(visA, visB), "body", bd - 0.002, options, { width: OUTLINE_WEIGHT }));
      if (ss === "auto") for (const [d0, d1] of darkWallArcs(cam, u, v, a, visA, visB, Math.cos(alpha), Math.sin(alpha))) out.push(mk(sidePath(d0, d1), "ink", bd - 0.001, options, { width: DETAIL_WEIGHT }));
    }
  }
  if (Math.abs(va) > EPS) {
    const topVis = va > 0, capC = topVis ? c1 : c0, capR = topVis ? r1 : r0;
    if (capR > EPS) {
      const capN = topVis ? a : scale3(a, -1), capU = u, capV = topVis ? v : scale3(v, -1);
      const frame: FaceFrame = { origin: capC, u: capU, v: capV, normal: capN, size: [capR * 2, capR * 2] };
      const cd = dot3(capC, cam.view), feats: IsoPath[] = [];
      let capD = fullCircleCmd(cam, capC, capU, capV, capR), hasCut = false;
      const ir = options.innerRadius ?? 0;
      if (ir > EPS && ir < capR - EPS) {
        const cut = addCapHole(cam, frame, [0, 0], ir, options.boreDepth ?? options.length, options.boreThrough ?? true, cd, feats, options);
        if (cut) { capD += cut; hasCut = true; }
      }
      if (options.windows && options.windows.count > 0) {
        const win = options.windows, through = win.through ?? true, cr = win.cornerRadius ?? 3, rot = win.rotation ?? 0, [su, sv] = recessShiftUV(cam, frame, win.depth ?? options.length);
        for (let i = 0; i < win.count; i++) {
          const ang = rot + (i / win.count) * TAU, { contour, convexHull } = sectorPolys(win.innerRadius, win.outerRadius, ang, win.spanAngle, cr);
          const frontD = polyPath(projFaceUV(cam, frame, contour), true);
          if (through) { capD += frontD; hasCut = true; }
          const backAp = clipOutsideCircle(clipConvex2D(contour.map(([x, y]) => [x + su, y + sv]), convexHull), win.innerRadius);
          feats.push(through && backAp.length >= 3
            ? mk(`${frontD}${polyPath(projFaceUV(cam, frame, backAp), true)}`, "ink", cd + 0.001, options, { width: DETAIL_WEIGHT, fillRule: "evenodd" })
            : mk(frontD, "ink", cd + 0.001, options, { width: DETAIL_WEIGHT }));
          if (win.bevel && win.bevel > 0) {
            const bSpan = win.spanAngle + (win.bevel * 1.6) / ((win.innerRadius + win.outerRadius) * 0.5);
            feats.push(mk(polyPath(projFaceUV(cam, frame, sectorPolys(Math.max(1, win.innerRadius - win.bevel), win.outerRadius + win.bevel, ang, bSpan, cr + win.bevel * 0.5).contour), true), "detail", cd + 0.002, options));
          }
        }
      }
      for (const ch of options.capHoles ?? []) {
        const cut = addCapHole(cam, frame, [Math.cos(ch.angle) * ch.radius, Math.sin(ch.angle) * ch.radius], ch.holeRadius, options.length, true, cd, feats, options, ch.padRadius);
        if (cut) { capD += cut; hasCut = true; }
      }
      for (const gr of options.grooves ?? []) if (gr > EPS && gr < capR) feats.push(mk(fullCircleCmd(cam, capC, capU, capV, gr), "detail", cd + 0.002, options));
      const cs = options.capShade ?? "auto", ck: "body" | "ink" = cs === "auto" ? faceKind(cam, capN) : cs;
      out.push(mk(capD, ck, cd, options, { width: ck === "ink" ? DETAIL_WEIGHT : OUTLINE_WEIGHT, fillRule: hasCut ? "evenodd" : undefined }), ...feats);
    }
  }
  return out;
}

/** Draws a thin disc or spoked flange along any axis (convenience wrapper over `cylinder()`). */
export const disc = (cam: IsoCamera, options: DiscOptions): IsoPath[] =>
  cylinder(cam, { ...options, length: options.thickness ?? 4 });

/** Draws a hollow ring, washer, or round tactile pad along any axis. */
export const ring = (cam: IsoCamera, options: RingOptions): IsoPath[] =>
  cylinder(cam, { ...options, radius: options.outerRadius, innerRadius: options.innerRadius, length: options.thickness ?? 4 });

/**
 * Draws stacked torus-like cable winding rows along a spool axis. Turns paint back-to-front with
 * exact outward torus silhouettes so adjacent coils overlap cleanly with scalloped outer rims.
 */
export function windingRows(cam: IsoCamera, options: WindingRowsOptions): IsoPath[] {
  const c = options.center ?? ZERO3, { u, v, a } = axisBasis(options.axis ?? "y");
  const wr = Math.max(0.5, options.wireRadius), majR = Math.max(wr, options.radius - wr);
  const count = Math.max(1, options.count ?? Math.round(options.length / (wr * 2)));
  const visible = Math.max(0, Math.min(count, options.visibleCount ?? count));
  if (visible === 0) return [];
  const dir = dot3(a, cam.view) >= 0 ? 1 : -1, pitch = count > 1 ? (options.length - wr * 2) / (count - 1) : 0;
  const startS = -dir * (options.length / 2 - wr), stepS = dir * pitch, rPx = wr * cam.scale, steps = 44;
  const u2: Vec2 = [dot3(u, cam.right) * majR * cam.scale, -dot3(u, cam.up) * majR * cam.scale];
  const v2: Vec2 = [dot3(v, cam.right) * majR * cam.scale, -dot3(v, cam.up) * majR * cam.scale];
  const sign = u2[0] * v2[1] - u2[1] * v2[0] >= 0 ? 1 : -1;
  const torusOutline = (center3: Vec3): Vec2[] => {
    const sc = proj2(cam, center3), pts: Vec2[] = [];
    for (let i = 0; i < steps; i++) {
      const th = (i / steps) * TAU, cs = Math.cos(th), sn = Math.sin(th);
      const px = cs * u2[0] + sn * v2[0], py = cs * u2[1] + sn * v2[1], tx = -sn * u2[0] + cs * v2[0], ty = -sn * u2[1] + cs * v2[1], tl = Math.hypot(tx, ty);
      let nx = tl > EPS ? (sign * ty) / tl : px / (Math.hypot(px, py) || 1), ny = tl > EPS ? (-sign * tx) / tl : py / (Math.hypot(px, py) || 1);
      if (nx * px + ny * py < 0) { nx = -nx; ny = -ny; }
      pts.push([sc[0] + px + nx * rPx, sc[1] + py + ny * rPx]);
    }
    return pts;
  };
  const out: IsoPath[] = [], firstIdx = (options.unwindFrom ?? "front") === "back" ? count - visible : 0, lastIdx = (options.unwindFrom ?? "front") === "back" ? count - 1 : visible - 1;
  for (let i = firstIdx; i <= lastIdx; i++) {
    const tc = add3(c, scale3(a, startS + i * stepS));
    out.push(mk(polyPath(torusOutline(tc), true), "body", dot3(tc, cam.view), options, { width: i === firstIdx ? OUTLINE_WEIGHT : DETAIL_WEIGHT }));
  }
  const frontC = add3(c, scale3(a, startS + lastIdx * stepS)), frontD = dot3(frontC, cam.view);
  for (let l = 1; l < Math.max(1, options.radialLayers ?? 1); l++) {
    const lr = options.radius - l * wr * 2.1;
    if (lr > wr) out.push(mk(fullCircleCmd(cam, frontC, u, v, lr), "detail", frontD + 0.001, options));
  }
  if (options.shadowBand && Math.hypot(dot3(u, cam.view), dot3(v, cam.view)) > EPS) {
    const thF = Math.atan2(dot3(v, cam.view), dot3(u, cam.view)), backC = add3(c, scale3(a, startS + firstIdx * stepS - dir * wr * 0.4)), endC = add3(c, scale3(a, startS + lastIdx * stepS + dir * wr * 0.4));
    for (const [d0, d1] of darkWallArcs(cam, u, v, a, thF - Math.PI / 2, thF + Math.PI / 2)) {
      const span = d1 - d0;
      if (span < 0.15) continue;
      const m0 = dot3(add3(scale3(u, Math.cos(d0)), scale3(v, Math.sin(d0))), cam.light), m1 = dot3(add3(scale3(u, Math.cos(d1)), scale3(v, Math.sin(d1))), cam.light);
      const s0 = m0 < m1 ? d0 : d1 - span * 0.3, s1 = m0 < m1 ? d0 + span * 0.3 : d1;
      out.push(mk(`${circleArcCmd(cam, backC, u, v, options.radius, s0, s1, true)}${circleArcCmd(cam, endC, u, v, options.radius, s1, s0, false)}Z`, "ink", frontD + 0.002, options, { width: DETAIL_WEIGHT }));
    }
  }
  return out;
}

/**
 * Draws a connector contact pin with optional base collar, cylindrical shaft, and tapered tip.
 * Segments automatically order back-to-front along the pin axis for any camera orientation.
 */
export function pin(cam: IsoCamera, options: PinOptions): IsoPath[] {
  const dir = scale3(axisVec(options.axis ?? "y"), options.direction ?? -1), r = options.radius, base = pickBase(options);
  const colL = options.collarRadius && options.collarRadius > r ? (options.collarLength ?? r * 2.2) : 0;
  const tipL = Math.max(0.5, Math.min(options.tipLength ?? Math.min(options.length * 0.28, r * 3.5), options.length - colL));
  const shaftL = Math.max(0.5, options.length - colL - tipL), parts: IsoPath[][] = [];
  if (colL > EPS && options.collarRadius) parts.push(cylinder(cam, { center: add3(options.base, scale3(dir, colL / 2)), axis: dir, radius: options.collarRadius, length: colL, ...base }));
  parts.push(cylinder(cam, { center: add3(options.base, scale3(dir, colL + shaftL / 2)), axis: dir, radius: r, length: shaftL, ...base }));
  parts.push(cylinder(cam, { center: add3(options.base, scale3(dir, colL + shaftL + tipL / 2)), axis: dir, radius: r, topRadius: options.tipRadius ?? r * 0.32, length: tipL, ...base }));
  if (dot3(dir, cam.view) < 0) parts.reverse();
  return parts.flat();
}

function sampleCurve3D(points: readonly Vec3[], mode: CurveMode, samples: number): Vec3[] {
  if (points.length <= 1) return points.slice();
  const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], out: Vec3[] = [];
  if (mode === "polyline" || points.length === 2) {
    const segs = points.length - 1, per = Math.max(1, Math.round(samples / segs));
    for (let i = 0; i < segs; i++) for (let j = i === 0 ? 0 : 1; j <= per; j++) out.push(lerp(points[i], points[i + 1], j / per));
    return out;
  }
  if (mode === "bezier" && points.length >= 4) {
    const segs = Math.floor((points.length - 1) / 3), per = Math.max(4, Math.round(samples / segs));
    for (let s = 0; s < segs; s++) {
      const [p0, p1, p2, p3] = [points[s * 3], points[s * 3 + 1], points[s * 3 + 2], points[s * 3 + 3]];
      for (let j = s === 0 ? 0 : 1; j <= per; j++) {
        const t = j / per, m = 1 - t;
        out.push(add3(add3(scale3(p0, m * m * m), scale3(p1, 3 * m * m * t)), add3(scale3(p2, 3 * m * t * t), scale3(p3, t * t * t))));
      }
    }
    return out;
  }
  const n = points.length, ext: Vec3[] = [sub3(scale3(points[0], 2), points[1]), ...points, sub3(scale3(points[n - 1], 2), points[n - 2])];
  const segs = n - 1, per = Math.max(4, Math.round(samples / segs)), dp = (a: Vec3, b: Vec3) => Math.pow(Math.max(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), 1e-4), 0.5);
  for (let i = 0; i < segs; i++) {
    const [p0, p1, p2, p3] = [ext[i], ext[i + 1], ext[i + 2], ext[i + 3]], t1 = dp(p0, p1), t2 = t1 + dp(p1, p2), t3 = t2 + dp(p2, p3);
    for (let j = i === 0 ? 0 : 1; j <= per; j++) {
      const t = t1 + (j / per) * (t2 - t1), a1 = lerp(p0, p1, t / t1), a2 = lerp(p1, p2, (t - t1) / (t2 - t1)), a3 = lerp(p2, p3, (t - t2) / (t3 - t2));
      out.push(lerp(lerp(a1, a2, t / t2), lerp(a2, a3, (t - t1) / (t3 - t1)), (t - t1) / (t2 - t1)));
    }
  }
  return out;
}

/**
 * Draws a 3D cable/tube from 3D control points with constant screen width (`options.width`).
 * Set `segments > 1` for cables that weave behind and in front of other 3D parts.
 */
export function tube(cam: IsoCamera, options: TubeOptions): IsoPath[] {
  if (options.points.length < 2) return [];
  const pts3 = sampleCurve3D(options.points, options.curve ?? "catmull", Math.max(8, options.samples ?? 32));
  const pts2 = pts3.map((p) => proj2(cam, p)), hw = options.width / 2, m = pts2.length;
  const left: Vec2[] = [], right: Vec2[] = [], det: Vec2[] = [], shIn: Vec2[] = [], nrms: Vec2[] = [];
  for (let i = 0; i < m; i++) {
    const p = pts2[Math.max(0, i - 1)], q = pts2[Math.min(m - 1, i + 1)];
    const dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len, ds = ny >= 0 ? 1 : -1;
    nrms.push([nx, ny]);
    left.push([pts2[i][0] + nx * hw, pts2[i][1] + ny * hw]);
    right.push([pts2[i][0] - nx * hw, pts2[i][1] - ny * hw]);
    det.push([pts2[i][0] + nx * ds * hw * 0.32, pts2[i][1] + ny * ds * hw * 0.32]);
    shIn.push([pts2[i][0] + nx * ds * hw * 0.55, pts2[i][1] + ny * ds * hw * 0.55]);
  }
  const capArc = (c: Vec2, from: Vec2, to: Vec2, outV: Vec2): Vec2[] => {
    const a0 = Math.atan2(from[1] - c[1], from[0] - c[0]);
    let da = Math.atan2(to[1] - c[1], to[0] - c[0]) - a0;
    while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
    if (Math.cos(a0 + da / 2) * outV[0] + Math.sin(a0 + da / 2) * outV[1] < 0) da = da > 0 ? da - TAU : da + TAU;
    return Array.from({ length: 5 }, (_, k) => [c[0] + Math.cos(a0 + ((k + 1) / 6) * da) * hw, c[1] + Math.sin(a0 + ((k + 1) / 6) * da) * hw] as Vec2);
  };
  const segs = Math.max(1, options.segments ?? 1), showDet = options.detailLine ?? true, out: IsoPath[] = [];
  if (segs === 1) {
    const depth = pts3.reduce((s, p) => s + dot3(p, cam.view), 0) / m, ol: Vec2[] = [...left];
    if ((options.endCap ?? "round") === "round") ol.push(...capArc(pts2[m - 1], left[m - 1], right[m - 1], [pts2[m - 1][0] - pts2[m - 2][0], pts2[m - 1][1] - pts2[m - 2][1]]));
    for (let i = m - 1; i >= 0; i--) ol.push(right[i]);
    if ((options.startCap ?? "flat") === "round") ol.push(...capArc(pts2[0], right[0], left[0], [pts2[0][0] - pts2[1][0], pts2[0][1] - pts2[1][1]]));
    out.push(mk(polyPath(ol, true), "body", depth, options));
    if (options.shadowEdge) {
      const shOut = pts2.map((pt, i) => { const s = nrms[i][1] >= 0 ? 1 : -1; return [pt[0] + nrms[i][0] * s * hw, pt[1] + nrms[i][1] * s * hw] as Vec2; });
      out.push(mk(polyPath([...shIn, ...shOut.reverse()], true), "ink", depth + 0.0005, options, { width: 0 }));
    } else if (showDet && options.width >= 5) out.push(mk(polyPath(det, false), "detail", depth + 0.0005, options));
    return out;
  }
  const step = Math.max(1, Math.floor((m - 1) / segs));
  for (let i0 = 0; i0 < m - 1; i0 += step) {
    const i1 = Math.min(m - 1, i0 + step), depth = dot3(pts3[Math.floor((i0 + i1) / 2)], cam.view);
    const lS = left.slice(i0, i1 + 1), rS = right.slice(i0, i1 + 1);
    out.push(mk(polyPath([...lS, ...rS.slice().reverse()], true), "body", depth, options, { width: 0 }), mk(polyPath(lS, false), "outline", depth + 0.0005, options), mk(polyPath(rS, false), "outline", depth + 0.0005, options));
    if (showDet && options.width >= 5) out.push(mk(polyPath(det.slice(i0, i1 + 1), false), "detail", depth + 0.0006, options));
  }
  return out;
}

/** Draws a flat 3D flexible ribbon cable with visible edge thickness and parallel surface traces. */
export function ribbon(cam: IsoCamera, options: RibbonOptions): IsoPath[] {
  if (options.points.length < 2) return [];
  const spine = sampleCurve3D(options.points, options.curve ?? "catmull", Math.max(8, options.samples ?? 28));
  const wRef = axisVec(options.widthAxis ?? "y"), hw = options.width / 2, thick = Math.max(0, options.thickness ?? 1.5), m = spine.length;
  const left3: Vec3[] = [], right3: Vec3[] = [], wVecs: Vec3[] = [], nrms: Vec3[] = [];
  let sumD = 0, avgN: Vec3 = ZERO3, avgW: Vec3 = ZERO3;
  for (let i = 0; i < m; i++) {
    const tan = norm3(sub3(spine[Math.min(m - 1, i + 1)], spine[Math.max(0, i - 1)]));
    const pw = sub3(wRef, scale3(tan, dot3(wRef, tan))), wv = Math.hypot(pw[0], pw[1], pw[2]) > EPS ? norm3(pw) : axisBasis(tan).u;
    let nrm = norm3(cross3(tan, wv));
    if (dot3(nrm, cam.view) < 0) nrm = scale3(nrm, -1);
    wVecs.push(wv); nrms.push(nrm); left3.push(sub3(spine[i], scale3(wv, hw))); right3.push(add3(spine[i], scale3(wv, hw)));
    sumD += dot3(spine[i], cam.view); avgN = add3(avgN, nrm); avgW = add3(avgW, wv);
  }
  const depth = sumD / m, out: IsoPath[] = [];
  avgN = norm3(avgN); avgW = norm3(avgW);
  if (thick > EPS) {
    const showR = dot3(avgW, cam.view) >= 0, eTop = showR ? right3 : left3, ek = faceKind(cam, showR ? avgW : scale3(avgW, -1));
    out.push(mk(polyPath([...eTop.map((p) => proj2(cam, p)), ...eTop.map((p, i) => proj2(cam, sub3(p, scale3(nrms[i], thick)))).reverse()], true), ek, depth - 0.001, options, { width: ek === "ink" ? DETAIL_WEIGHT : OUTLINE_WEIGHT }));
  }
  const tk = faceKind(cam, avgN);
  out.push(mk(polyPath([...left3.map((p) => proj2(cam, p)), ...right3.slice().reverse().map((p) => proj2(cam, p))], true), tk, depth, options, { width: tk === "ink" ? DETAIL_WEIGHT : OUTLINE_WEIGHT }));
  for (let t = 1, tc = Math.max(0, options.traces ?? 6); t <= tc; t++) {
    const f = t / (tc + 1) - 0.5;
    out.push(mk(polyPath(spine.map((p, i) => proj2(cam, add3(p, scale3(wVecs[i], f * options.width)))), false), "detail", depth + 0.001, options));
  }
  return out;
}
