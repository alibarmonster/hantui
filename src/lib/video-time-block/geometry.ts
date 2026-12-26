/**
 * Pure 3D projection, prism geometry, time-step math, and curved track-fence layout for
 * Video Time Block (#283). Zero React or DOM dependencies so server renders, client interactions,
 * and offline PNG proofs share the exact same coordinates.
 */

/** One sampled point along a tracked subject over a clip's duration. */
export interface TrackSample {
  /** Timestamp in seconds (`0` to `duration`). */
  t: number;
  /** Normalized horizontal subject position on the video frame (`0` left to `1` right). */
  x: number;
  /** Normalized vertical subject position on the video frame (`0` top to `1` bottom). */
  y: number;
  /** Confidence or presence score (`0` to `1`) controlling the track fence height. */
  value: number;
}

/** Minimal track data needed to compute 3D fences and markers. */
export interface TrackGeometryInput {
  /** Stable track identifier. */
  id: string;
  /** Human-readable label. */
  label: string;
  /** Accent color (hex or CSS color). */
  color: string;
  /** Time-series samples along the clip. */
  points: readonly TrackSample[];
}

/** A 2D projected point with camera depth (`z` > 0 is closer to the viewer). */
export interface ProjectedPoint {
  x: number;
  y: number;
  z: number;
  scale: number;
}

/** 3D camera and prism metrics derived from stage width, viewing angle and extrusion factor. */
export interface BlockMetrics {
  /** Stage canvas width in CSS pixels. */
  stageWidth: number;
  /** Stage canvas height in CSS pixels. */
  stageHeight: number;
  /** Perspective optical center X in CSS pixels. */
  pivotX: number;
  /** Perspective optical center Y in CSS pixels. */
  pivotY: number;
  /** CSS perspective distance in pixels. */
  perspective: number;
  /** Downward tilt pitch in degrees (looking slightly down onto the top face). */
  pitch: number;
  /** Horizontal viewing angle in degrees (clamped to 20..50). */
  angle: number;
  /** Current front-face width in CSS pixels (interpolated by extrusion). */
  width: number;
  /** Current front-face height in CSS pixels (interpolated by extrusion). */
  height: number;
  /** Current prism depth along the time axis in CSS pixels. */
  depth: number;
  /** Maximum standing glass fence height above the top roof in CSS pixels. */
  fenceHeight: number;
  /** True when layout is in compact/mobile mode (< 520px). */
  compact: boolean;
}

/** One vertical time-step line along the extruded right side face. */
export interface TimeStepTick {
  /** Timestamp in seconds. */
  t: number;
  /** Normalized position `0` (front) to `1` (back). */
  u: number;
  /** True for major second markers. */
  major: boolean;
  /** Top projected point on the right edge. */
  top: ProjectedPoint;
  /** Bottom projected point on the right edge. */
  bottom: ProjectedPoint;
}

/** Projected 2D polygons and edges for every face of the time block. */
export interface BlockPolygons {
  /** Active front video plane (at current `time`). */
  frontFace: [ProjectedPoint, ProjectedPoint, ProjectedPoint, ProjectedPoint];
  /** Solid top roof extending from current `time` to `duration`. */
  solidTop: [ProjectedPoint, ProjectedPoint, ProjectedPoint, ProjectedPoint];
  /** Solid right side face extending from current `time` to `duration`. */
  solidRight: [ProjectedPoint, ProjectedPoint, ProjectedPoint, ProjectedPoint];
  /** Back edge vertices (at `duration`). */
  backFace: [ProjectedPoint, ProjectedPoint, ProjectedPoint, ProjectedPoint];
  /** Already-seen translucent glass wireframe corners (from `0` to `time`). */
  glassFront: [ProjectedPoint, ProjectedPoint, ProjectedPoint, ProjectedPoint];
  /** Glass top roof covering `0..time`. */
  glassTop: [ProjectedPoint, ProjectedPoint, ProjectedPoint, ProjectedPoint];
  /** Glass right side pane covering `0..time`. */
  glassRight: [ProjectedPoint, ProjectedPoint, ProjectedPoint, ProjectedPoint];
  /** Glass bottom-left hidden rail edge from `0` to `time`. */
  glassLeftEdge: [ProjectedPoint, ProjectedPoint];
  /** Glass bottom-front edge from left to right. */
  glassBottomLeftEdge: [ProjectedPoint, ProjectedPoint];
  /** Soft projected floor shadow polygon beneath the prism. */
  floorShadow: [ProjectedPoint, ProjectedPoint, ProjectedPoint, ProjectedPoint];
  /** Equal time-step lines along the right side face. */
  steps: TimeStepTick[];
  /** Z coordinate of the active front video plane in prism space. */
  frontZ: number;
  /** Normalized scrub position `0..1`. */
  scrubU: number;
}

/** Standing vertical glass rib inside a track fence. */
export interface FenceRib {
  base: ProjectedPoint;
  top: ProjectedPoint;
  /** Normalized time `0..1`. */
  u: number;
  /** True if this rib lies behind the active scrub plane (already seen). */
  past: boolean;
}

/** Precomputed 2D projected SVG paths and markers for one standing track fence. */
export interface TrackFenceGeometry {
  id: string;
  label: string;
  color: string;
  /** Average camera depth for back-to-front painter's sorting. */
  meanZ: number;
  /** Time range `[startT, endT]` where confidence exceeds visibility threshold. */
  range: [number, number];
  /** Peak confidence (`0..1`) and the timestamp where it occurs. */
  peak: { t: number; value: number };
  /** SVG path for the base trace lying directly on the top roof. */
  basePath: string;
  /** SVG polygon path for the active/future translucent glass fence (`time..duration`). */
  futureFillPath: string;
  /** SVG path for the crisp top curve over `time..duration`. */
  futureStrokePath: string;
  /** SVG polygon path for the already-seen faded glass fence (`0..time`). */
  pastFillPath: string;
  /** SVG path for the faded top curve over `0..time`. */
  pastStrokePath: string;
  /** Full fence polygon path used for hit testing and hover interactions. */
  hitPath: string;
  /** Vertical translucent glass ribs spaced along the fence. */
  ribs: FenceRib[];
  /** Sampled points along the top curve for pointer hover lookup. */
  samples: Array<{ t: number; u: number; value: number; top: ProjectedPoint; base: ProjectedPoint }>;
  /** Point on the fence top curve right at the current `time`. */
  activeTop: ProjectedPoint;
  /** Point on the roof edge right at the current `time`. */
  activeBase: ProjectedPoint;
  /** Subject reticle coordinate projected onto the active front video face. */
  reticle: ProjectedPoint;
  /** Normalized video coordinates `(x, y)` of the subject at `time`. */
  activeSample: TrackSample;
  /** Floating pill label anchor coordinate above the track crest. */
  labelAnchor: ProjectedPoint;
  /** Approximate SVG polyline length of the full top curve (for 700ms draw-on). */
  curveLength: number;
}

/** Projected geometry for a hovered or focused vertical time slice standing inside the block. */
export interface SlicePlaneGeometry {
  /** Slice timestamp in seconds. */
  t: number;
  /** Normalized depth position `0..1`. */
  u: number;
  /** World Z coordinate of the slice plane. */
  z: number;
  /** True when `t` lies inside the transparent already-seen glass region (`t < time`). */
  inGlassZone: boolean;
  /** Standing glass blade rising from the top roof (`y = -H/2`) up through the track fences. */
  roofBlade: [ProjectedPoint, ProjectedPoint, ProjectedPoint, ProjectedPoint];
  /** Full cross-section frame (shown inside the transparent glass region when `inGlassZone` is true). */
  fullFrame: [ProjectedPoint, ProjectedPoint, ProjectedPoint, ProjectedPoint];
  /** Vertical highlight line descending along the right side face at timestamp `t`. */
  sideEdge: [ProjectedPoint, ProjectedPoint];
  /** Anchor coordinate for the floating slice preview card. */
  cardAnchor: ProjectedPoint;
  /** Intersections with every visible track at timestamp `t`. */
  markers: Array<{
    id: string;
    label: string;
    color: string;
    value: number;
    point: ProjectedPoint;
    base: ProjectedPoint;
  }>;
}

/** Duration in milliseconds for new tracks to draw on across the top face. */
export const TRACK_DRAW_MS = 700;
/** Minimum interval in milliseconds between HTMLVideoElement seek captures for slice previews. */
export const SLICE_SEEK_THROTTLE_MS = 150;
/** Default clip duration in seconds when omitted. */
export const DEFAULT_DURATION = 8;
/** Minimum and maximum horizontal viewing angles in degrees. */
export const MIN_ANGLE = 20;
export const MAX_ANGLE = 50;
export const DEFAULT_ANGLE = 34;

const DEG = Math.PI / 180;
const FENCE_SAMPLES = 36;
const SUBJECT_INSET = 0.07;

/** Rounds a number to 2 decimals so server and client markup match cleanly. */
export function r2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Clamps a number inclusively between `min` and `max`. */
export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/** Linear interpolation between `a` and `b`. */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Smooth cubic ease-out matching `src/lib/motion.ts` responsiveness. */
export function easeOutCubic(t: number): number {
  const c = clamp(t, 0, 1);
  return 1 - (1 - c) ** 3;
}

/** Formats seconds as `m:ss.d` (e.g. `0:04.2`) or `m:ss` when `tenths` is false. */
export function formatTime(seconds: number, tenths = true): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = safe - mins * 60;
  if (!tenths) {
    const whole = Math.floor(secs);
    return `${mins}:${String(whole).padStart(2, "0")}`;
  }
  const fixed = secs.toFixed(1);
  const [w, d] = fixed.split(".");
  return `${mins}:${w.padStart(2, "0")}.${d}`;
}

/** Maps a timestamp to a 0-based frame index inside an image sequence. */
export function frameIndexAtTime(time: number, duration: number, frameCount: number): number {
  if (frameCount <= 1 || duration <= 0) return 0;
  const u = clamp(time / duration, 0, 1);
  return Math.min(frameCount - 1, Math.floor(u * frameCount));
}

/**
 * Computes responsive 3D stage metrics for any container width, viewing angle and extrusion factor.
 * When `extrusion = 0` (`ready` state), the front video stands as a larger, thin skewed slab.
 * When `extrusion = 1` (`done` state), the front picture scales down slightly as the time depth grows.
 */
export function computeBlockMetrics(
  containerWidth: number,
  angleDeg: number = DEFAULT_ANGLE,
  extrusion = 1,
): BlockMetrics {
  const safeW = Math.max(280, containerWidth);
  const compact = safeW < 520;
  const e = clamp(extrusion, 0, 1);
  const angle = clamp(angleDeg, MIN_ANGLE, MAX_ANGLE);
  const effectiveAngle = compact ? clamp(Math.max(angle, 38), MIN_ANGLE, MAX_ANGLE) : angle;
  const pitch = compact ? 27 : 25;

  const scale = compact ? clamp((safeW - 24) / 340, 0.78, 1.05) : clamp(safeW / 760, 0.78, 1.06);

  const readyW = compact ? 190 * scale : 292 * scale;
  const readyH = compact ? 124 * scale : 188 * scale;
  const readyD = compact ? 8 * scale : 10 * scale;

  const doneW = compact ? 142 * scale : 228 * scale;
  const doneH = compact ? 94 * scale : 148 * scale;
  const doneD = compact ? 148 * scale : 244 * scale;

  const stageWidth = Math.round(safeW);
  const stageHeight = compact ? Math.round(288 * scale) : Math.round(416 * scale);
  const pivotX = r2(stageWidth * 0.5);
  const pivotY = r2(stageHeight * (compact ? 0.57 : 0.57));

  return {
    stageWidth,
    stageHeight,
    pivotX,
    pivotY,
    perspective: compact ? 1200 : 1650,
    pitch,
    angle: r2(effectiveAngle),
    width: r2(lerp(readyW, doneW, e)),
    height: r2(lerp(readyH, doneH, e)),
    depth: r2(lerp(readyD, doneD, e)),
    fenceHeight: r2((compact ? 44 : 64) * scale),
    compact,
  };
}

/**
 * Projects a 3D prism-space point `(x, y, z)` using the exact W3C CSS Transforms Level 2 matrix
 * for `perspective(P)` on the stage parent + `rotateX(-pitch) rotateY(-angle)` on the centered pivot.
 */
export function project3D(x: number, y: number, z: number, m: BlockMetrics): ProjectedPoint {
  const ry = -m.angle * DEG;
  const rx = -m.pitch * DEG;
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);

  // Step 1: rotateY(-angle)
  const x1 = x * cy + z * sy;
  const y1 = y;
  const z1 = -x * sy + z * cy;

  // Step 2: rotateX(-pitch)
  const x2 = x1;
  const y2 = y1 * cx - z1 * sx;
  const z2 = y1 * sx + z1 * cx;

  // Step 3: CSS perspective(P)
  const denom = Math.max(100, m.perspective - z2);
  const scale = m.perspective / denom;

  return {
    x: r2(m.pivotX + x2 * scale),
    y: r2(m.pivotY + y2 * scale),
    z: r2(z2),
    scale: r2(scale),
  };
}

/** Converts a list of projected points into an SVG polygon/path string. */
export function pointsToPolygonPath(points: readonly ProjectedPoint[], close = true): string {
  if (points.length === 0) return "";
  let d = `M${r2(points[0].x)},${r2(points[0].y)}`;
  for (let i = 1; i < points.length; i++) {
    d += `L${r2(points[i].x)},${r2(points[i].y)}`;
  }
  return close ? `${d}Z` : d;
}

/** Picks a crisp equal step interval (in seconds) so the side face shows 16..28 fine frame slices. */
export function timeStepInterval(duration: number): number {
  const safe = Math.max(1, duration);
  const candidates = [0.2, 0.25, 0.5, 1, 2, 5, 10, 15, 30];
  for (const step of candidates) {
    const count = safe / step;
    if (count >= 16 && count <= 30) return step;
  }
  return safe / 20;
}

/** Computes every 2D projected face, glass outline and side time-step line for the time block. */
export function computeBlockPolygons(
  m: BlockMetrics,
  duration: number,
  time: number,
): BlockPolygons {
  const safeDur = Math.max(0.1, duration);
  const scrubU = clamp(time / safeDur, 0, 1);
  const hw = m.width / 2;
  const hh = m.height / 2;
  const hd = m.depth / 2;
  const frontZ = r2(hd - scrubU * m.depth);

  const p = (x: number, y: number, z: number) => project3D(x, y, z, m);

  // Active front video plane at Z = frontZ
  const frontFace: [ProjectedPoint, ProjectedPoint, ProjectedPoint, ProjectedPoint] = [
    p(-hw, -hh, frontZ),
    p(hw, -hh, frontZ),
    p(hw, hh, frontZ),
    p(-hw, hh, frontZ),
  ];

  // Back plane at Z = -hd
  const backFace: [ProjectedPoint, ProjectedPoint, ProjectedPoint, ProjectedPoint] = [
    p(-hw, -hh, -hd),
    p(hw, -hh, -hd),
    p(hw, hh, -hd),
    p(-hw, hh, -hd),
  ];

  // Solid top roof: frontZ -> -hd
  const solidTop: [ProjectedPoint, ProjectedPoint, ProjectedPoint, ProjectedPoint] = [
    frontFace[0],
    frontFace[1],
    backFace[1],
    backFace[0],
  ];

  // Solid right side face: frontZ -> -hd
  const solidRight: [ProjectedPoint, ProjectedPoint, ProjectedPoint, ProjectedPoint] = [
    frontFace[1],
    backFace[1],
    backFace[2],
    frontFace[2],
  ];

  // Already-seen glass wireframe front plane at Z = +hd
  const glassFront: [ProjectedPoint, ProjectedPoint, ProjectedPoint, ProjectedPoint] = [
    p(-hw, -hh, hd),
    p(hw, -hh, hd),
    p(hw, hh, hd),
    p(-hw, hh, hd),
  ];

  const glassTop: [ProjectedPoint, ProjectedPoint, ProjectedPoint, ProjectedPoint] = [
    glassFront[0],
    glassFront[1],
    frontFace[1],
    frontFace[0],
  ];

  const glassRight: [ProjectedPoint, ProjectedPoint, ProjectedPoint, ProjectedPoint] = [
    glassFront[1],
    frontFace[1],
    frontFace[2],
    glassFront[2],
  ];

  const glassLeftEdge: [ProjectedPoint, ProjectedPoint] = [glassFront[3], frontFace[3]];
  const glassBottomLeftEdge: [ProjectedPoint, ProjectedPoint] = [glassFront[3], glassFront[2]];

  // Clean architectural floor shadow directly beneath the block, projecting gently back-right
  const shadowY = hh + (m.compact ? 2 : 3);
  const shadowShiftX = m.compact ? 22 : 36;
  const shadowShiftZ = m.compact ? -14 : -24;
  const floorShadow: [ProjectedPoint, ProjectedPoint, ProjectedPoint, ProjectedPoint] = [
    p(-hw + 4, shadowY, hd - 2),
    p(hw + shadowShiftX, shadowY, hd + shadowShiftZ * 0.25),
    p(hw + shadowShiftX, shadowY, -hd + shadowShiftZ),
    p(-hw + shadowShiftX * 0.35, shadowY, -hd + shadowShiftZ),
  ];

  // Equal time-step ticks along the right side face
  const stepSec = timeStepInterval(safeDur);
  const stepCount = Math.max(1, Math.floor(safeDur / stepSec));
  const steps: TimeStepTick[] = [];
  for (let i = 1; i < stepCount; i++) {
    const t = i * stepSec;
    const u = clamp(t / safeDur, 0, 1);
    const z = hd - u * m.depth;
    steps.push({
      t: r2(t),
      u: r2(u),
      major: Math.abs(t - Math.round(t)) < 0.01,
      top: p(hw, -hh, z),
      bottom: p(hw, hh, z),
    });
  }

  return {
    frontFace,
    solidTop,
    solidRight,
    backFace,
    glassFront,
    glassTop,
    glassRight,
    glassLeftEdge,
    glassBottomLeftEdge,
    floorShadow,
    steps,
    frontZ,
    scrubU,
  };
}

/** Monotone cubic Hermite interpolation (Fritsch-Carlson) for a 1D curve so tracks never overshoot. */
function monotoneEval(ts: readonly number[], vs: readonly number[], t: number): number {
  const n = ts.length;
  if (n === 0) return 0;
  if (n === 1 || t <= ts[0]) return vs[0];
  if (t >= ts[n - 1]) return vs[n - 1];

  // Find bracketing interval
  let i = 0;
  while (i < n - 2 && t > ts[i + 1]) i++;

  const h: number[] = [];
  const d: number[] = [];
  for (let k = 0; k < n - 1; k++) {
    const dt = Math.max(1e-5, ts[k + 1] - ts[k]);
    h.push(dt);
    d.push((vs[k + 1] - vs[k]) / dt);
  }

  const m = new Array<number>(n).fill(0);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let k = 1; k < n - 1; k++) {
    if (d[k - 1] * d[k] <= 0) {
      m[k] = 0;
    } else {
      const w1 = 2 * h[k] + h[k - 1];
      const w2 = h[k] + 2 * h[k - 1];
      m[k] = (w1 + w2) / (w1 / d[k - 1] + w2 / d[k]);
    }
  }

  const s = (t - ts[i]) / h[i];
  const s2 = s * s;
  const s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1;
  const h10 = s3 - 2 * s2 + s;
  const h01 = -2 * s3 + 3 * s2;
  const h11 = s3 - s2;

  return h00 * vs[i] + h10 * h[i] * m[i] + h01 * vs[i + 1] + h11 * h[i] * m[i + 1];
}

/** Evaluates a track cleanly at any timestamp `t` using monotone cubic interpolation (full float precision). */
export function sampleTrackAt(
  points: readonly TrackSample[],
  t: number,
  duration: number,
): TrackSample {
  if (points.length === 0) return { t: clamp(t, 0, duration), x: 0.5, y: 0.5, value: 0 };
  const sorted = [...points].sort((a, b) => a.t - b.t);
  const ts = sorted.map((p) => p.t);
  const clampedT = clamp(t, 0, Math.max(0.1, duration));
  return {
    t: clampedT,
    x: clamp(monotoneEval(ts, sorted.map((p) => p.x), clampedT), 0, 1),
    y: clamp(monotoneEval(ts, sorted.map((p) => p.y), clampedT), 0, 1),
    value: clamp(monotoneEval(ts, sorted.map((p) => p.value), clampedT), 0, 1),
  };
}

/** Returns the active `[startT, endT]` range and peak sample of a track. */
export function trackSummary(
  points: readonly TrackSample[],
  duration: number,
): { range: [number, number]; peak: { t: number; value: number } } {
  const safeDur = Math.max(0.1, duration);
  if (points.length === 0) return { range: [0, 0], peak: { t: 0, value: 0 } };
  const sorted = [...points].sort((a, b) => a.t - b.t);
  const active = sorted.filter((p) => p.value > 0.08);
  const startT = active.length > 0 ? clamp(active[0].t, 0, safeDur) : 0;
  const endT = active.length > 0 ? clamp(active[active.length - 1].t, startT, safeDur) : 0;
  let peak = { t: sorted[0].t, value: sorted[0].value };
  for (const pt of sorted) {
    if (pt.value > peak.value) peak = { t: pt.t, value: pt.value };
  }
  return {
    range: [r2(startT), r2(endT)],
    peak: { t: r2(clamp(peak.t, 0, safeDur)), value: r2(clamp(peak.value, 0, 1)) },
  };
}

/** Computes a buttery-smooth cubic Bezier SVG path through projected 2D points (Catmull-Rom conversion). */
function smoothProjectedPath(pts: readonly ProjectedPoint[]): string {
  const n = pts.length;
  if (n === 0) return "";
  if (n === 1) return `M${r2(pts[0].x)},${r2(pts[0].y)}`;
  if (n === 2) return `M${r2(pts[0].x)},${r2(pts[0].y)}L${r2(pts[1].x)},${r2(pts[1].y)}`;

  let d = `M${r2(pts[0].x)},${r2(pts[0].y)}`;
  const tension = 0.22;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(n - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = p1.y + (p2.y - p0.y) * tension;
    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const cp2y = p2.y - (p3.y - p1.y) * tension;
    d += `C${r2(cp1x)},${r2(cp1y)},${r2(cp2x)},${r2(cp2y)},${r2(p2.x)},${r2(p2.y)}`;
  }
  return d;
}

/** Builds a smooth closed glass-fence ribbon polygon from top curve + reversed base curve. */
function ribbonFillPath(tops: readonly ProjectedPoint[], bases: readonly ProjectedPoint[]): string {
  if (tops.length < 2 || bases.length < 2) return "";
  const topD = smoothProjectedPath(tops);
  const revBases = [...bases].reverse();
  const baseD = smoothProjectedPath(revBases).replace(/^M/, "L");
  return `${topD}${baseD}Z`;
}

/** Computes the curved 3D glass fence geometry for every visible track, sorted back-to-front. */
export function computeTrackFences(
  tracks: readonly TrackGeometryInput[],
  m: BlockMetrics,
  duration: number,
  time: number,
): TrackFenceGeometry[] {
  const safeDur = Math.max(0.1, duration);
  const scrubU = clamp(time / safeDur, 0, 1);
  const hw = m.width / 2;
  const hh = m.height / 2;
  const hd = m.depth / 2;
  const frontZ = hd - scrubU * m.depth;

  const fences: TrackFenceGeometry[] = tracks.map((track, trackIndex) => {
    const summary = trackSummary(track.points, safeDur);
    const samples: TrackFenceGeometry["samples"] = [];
    let zSum = 0;

    for (let i = 0; i <= FENCE_SAMPLES; i++) {
      const u = i / FENCE_SAMPLES;
      const t = u * safeDur;
      const s = sampleTrackAt(track.points, t, safeDur);
      const clampedX = clamp(s.x, SUBJECT_INSET, 1 - SUBJECT_INSET);
      const worldX = (clampedX - 0.5) * m.width;
      const worldZ = hd - u * m.depth;
      const fenceH = s.value > 0.02 ? 8 + s.value * m.fenceHeight : 0;

      const base = project3D(worldX, -hh, worldZ, m);
      const top = project3D(worldX, -hh - fenceH, worldZ, m);
      zSum += base.z;
      samples.push({ t: r2(t), u: r2(u), value: s.value, top, base });
    }

    // Active scrub sample right at `time`
    const activeSample = sampleTrackAt(track.points, time, safeDur);
    const activeClampedX = clamp(activeSample.x, SUBJECT_INSET, 1 - SUBJECT_INSET);
    const activeWorldX = (activeClampedX - 0.5) * m.width;
    const activeFenceH = activeSample.value > 0.02 ? 8 + activeSample.value * m.fenceHeight : 0;
    const activeBase = project3D(activeWorldX, -hh, frontZ, m);
    const activeTop = project3D(activeWorldX, -hh - activeFenceH, frontZ, m);
    const reticleWorldY = (clamp(activeSample.y, 0.08, 0.92) - 0.5) * m.height;
    const reticle = project3D(activeWorldX, reticleWorldY, frontZ, m);

    // Split samples into past (0..scrubU) and future (scrubU..1) with exact intersection at scrubU
    const pastTops: ProjectedPoint[] = [];
    const pastBases: ProjectedPoint[] = [];
    const futureTops: ProjectedPoint[] = [];
    const futureBases: ProjectedPoint[] = [];

    for (const s of samples) {
      if (s.u < scrubU - 0.001) {
        pastTops.push(s.top);
        pastBases.push(s.base);
      } else if (s.u > scrubU + 0.001) {
        futureTops.push(s.top);
        futureBases.push(s.base);
      }
    }

    if (scrubU > 0.004) {
      pastTops.push(activeTop);
      pastBases.push(activeBase);
    }
    if (scrubU < 0.996) {
      futureTops.unshift(activeTop);
      futureBases.unshift(activeBase);
    }

    const pastFillPath = ribbonFillPath(pastTops, pastBases);
    const pastStrokePath = pastTops.length >= 2 ? smoothProjectedPath(pastTops) : "";

    const futureFillPath = ribbonFillPath(futureTops, futureBases);
    const futureStrokePath = futureTops.length >= 2 ? smoothProjectedPath(futureTops) : "";

    const allTops = samples.map((s) => s.top);
    const allBases = samples.map((s) => s.base);
    const basePath = smoothProjectedPath(allBases);
    const hitPath = ribbonFillPath(allTops, allBases);

    // Subtle vertical glass ribs spaced evenly along the fence
    const ribs: FenceRib[] = [];
    for (let i = 2; i < FENCE_SAMPLES; i += 3) {
      const s = samples[i];
      if (s.value > 0.04) {
        ribs.push({ base: s.base, top: s.top, u: s.u, past: s.u < scrubU });
      }
    }

    // Approximate top curve length in SVG px for smooth 700ms draw-on
    let curveLength = 0;
    for (let i = 1; i < allTops.length; i++) {
      curveLength += Math.hypot(allTops[i].x - allTops[i - 1].x, allTops[i].y - allTops[i - 1].y);
    }

    // Pick the floating pill anchor cleanly above the highest projected crest in the back half
    // so the fence curve never pokes behind or through its own badge.
    let highest = samples[Math.floor(samples.length * 0.72)];
    for (const s of samples) {
      if (s.u >= 0.45 && s.top.y < highest.top.y) highest = s;
    }
    const clearance = m.compact ? 14 : 18;
    const labelAnchor: ProjectedPoint = {
      x: r2(clamp(highest.top.x + (trackIndex % 2 === 0 ? -12 : 14), 46, m.stageWidth - 46)),
      y: r2(highest.top.y - clearance),
      z: highest.top.z,
      scale: highest.top.scale,
    };

    return {
      id: track.id,
      label: track.label,
      color: track.color,
      meanZ: r2(zSum / samples.length),
      range: summary.range,
      peak: summary.peak,
      basePath,
      futureFillPath,
      futureStrokePath,
      pastFillPath,
      pastStrokePath,
      hitPath,
      ribs,
      samples,
      activeTop,
      activeBase,
      reticle,
      activeSample,
      labelAnchor,
      curveLength: r2(Math.max(1, curveLength)),
    };
  });

  // Back-to-front painter's sort: farther fences (smaller Z) render first
  const sorted = fences.sort((a, b) => a.meanZ - b.meanZ);

  // Resolve any 2D pill overlap cleanly while keeping each badge anchored over its fence
  const minDx = m.compact ? 74 : 88;
  const minDy = 26;
  for (let i = 1; i < sorted.length; i++) {
    for (let j = 0; j < i; j++) {
      const prev = sorted[j].labelAnchor;
      const cur = sorted[i].labelAnchor;
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      if (Math.abs(dx) < minDx && Math.abs(dy) < minDy) {
        const pushRight = dx >= 0 ? 1 : -1;
        sorted[i] = {
          ...sorted[i],
          labelAnchor: {
            ...cur,
            x: r2(clamp(cur.x + pushRight * (minDx - Math.abs(dx)) * 0.65, 42, m.stageWidth - 42)),
            y: r2(cur.y + (dy >= 0 ? 10 : -14)),
          },
        };
      }
    }
  }

  return sorted;
}

/** Computes a standing vertical slice plane at timestamp `hoverT` and its track intersections. */
export function computeSlicePlane(
  tracks: readonly TrackGeometryInput[],
  m: BlockMetrics,
  duration: number,
  hoverT: number,
  currentTime = 0,
): SlicePlaneGeometry {
  const safeDur = Math.max(0.1, duration);
  const clampedT = clamp(hoverT, 0, safeDur);
  const u = clampedT / safeDur;
  const hw = m.width / 2;
  const hh = m.height / 2;
  const hd = m.depth / 2;
  const z = r2(hd - u * m.depth);
  const bladeH = m.fenceHeight * 0.96 + (m.compact ? 10 : 14);
  const inGlassZone = clampedT < currentTime - 0.04;

  // Standing glass blade rising cleanly above the roof plane (never clips artificially over the front video)
  const roofBlade: [ProjectedPoint, ProjectedPoint, ProjectedPoint, ProjectedPoint] = [
    project3D(-hw, -hh - bladeH, z, m),
    project3D(hw, -hh - bladeH, z, m),
    project3D(hw, -hh, z, m),
    project3D(-hw, -hh, z, m),
  ];

  // Full cross-section frame shown only when inspecting inside the transparent glass already-seen zone
  const fullFrame: [ProjectedPoint, ProjectedPoint, ProjectedPoint, ProjectedPoint] = [
    project3D(-hw, -hh, z, m),
    project3D(hw, -hh, z, m),
    project3D(hw, hh, z, m),
    project3D(-hw, hh, z, m),
  ];

  // Crisp vertical slice indicator running down the visible right side wall
  const sideEdge: [ProjectedPoint, ProjectedPoint] = [
    project3D(hw, -hh, z, m),
    project3D(hw, hh, z, m),
  ];

  const markers = tracks.map((track) => {
    const s = sampleTrackAt(track.points, clampedT, safeDur);
    const worldX = (clamp(s.x, SUBJECT_INSET, 1 - SUBJECT_INSET) - 0.5) * m.width;
    const fenceH = s.value > 0.02 ? 8 + s.value * m.fenceHeight : 0;
    return {
      id: track.id,
      label: track.label,
      color: track.color,
      value: r2(s.value),
      point: project3D(worldX, -hh - fenceH, z, m),
      base: project3D(worldX, -hh, z, m),
    };
  });

  // Position the preview card cleanly beside the upper-left edge outside the prism silhouette
  const cardAnchor = project3D(-hw - (m.compact ? 12 : 24), -hh - bladeH * 0.6, z, m);

  return {
    t: r2(clampedT),
    u: r2(u),
    z,
    inGlassZone,
    roofBlade,
    fullFrame,
    sideEdge,
    cardAnchor,
    markers,
  };
}

/** Finds the closest timestamp along a track fence to a stage-space pointer `(px, py)`. */
export function nearestTrackTime(
  fence: TrackFenceGeometry,
  px: number,
  py: number,
): { t: number; value: number; dist: number } {
  let best = { t: 0, value: 0, dist: Number.POSITIVE_INFINITY };
  for (const s of fence.samples) {
    // Measure distance to the vertical segment between s.top and s.base
    const minY = Math.min(s.top.y, s.base.y);
    const maxY = Math.max(s.top.y, s.base.y);
    const cy = clamp(py, minY, maxY);
    const dist = Math.hypot(px - s.top.x, py - cy);
    if (dist < best.dist) {
      best = { t: s.t, value: s.value, dist };
    }
  }
  return best;
}

/**
 * Converts a horizontal+vertical pointer delta along the extruded depth axis into a normalized
 * time delta (`Δu`). Matches the projected direction from front (`u = 0`) to back (`u = 1`).
 */
export function dragDeltaToScrubDelta(
  dx: number,
  dy: number,
  m: BlockMetrics,
): number {
  const p0 = project3D(0, 0, m.depth / 2, m);
  const p1 = project3D(0, 0, -m.depth / 2, m);
  const vx = p1.x - p0.x;
  const vy = p1.y - p0.y;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1) return 0;
  return (dx * vx + dy * vy) / lenSq;
}
