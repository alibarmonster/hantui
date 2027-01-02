/**
 * A dove in flight, seen from the side, for dot-grid and vector drawings (#326 Ghost Flight
 * Panel and #327 Dot Bird Sign-in).
 *
 * The bird is drawn by hand as key poses with matching point counts, climbing at 40 degrees: a
 * heavy round breast, a short neck, a small head, a wedge tail that widens to a soft end, and two
 * broad wings with a wrist, a rounded leading edge and seven feather scallops. A smooth curve runs
 * through the keys and gives a seamless 24-step beat: up (steps 0-3), level with the primaries
 * bending up (6), below the breast (12), then the wrist leads back up with the hand folded. The
 * head has four poses (`forward`, `right`, `away`, `peek`) that blend.
 *
 * Coordinates live in a `0..100` square box (`FLIGHT_VIEWBOX = "0 0 100 100"`), facing right.
 */

/** Number of steps in one full wing-beat cycle. Step 24 equals step 0. */
export const FLIGHT_STEPS = 24;

/** Coordinate space width and height of `birdPose` and `birdOutline`. */
export const FLIGHT_BOUNDS = 100;

/** Matching SVG viewBox for `birdOutline` and `pose.paths`. */
export const FLIGHT_VIEWBOX = "0 0 100 100";

/** Cell classes returned by `birdMask`. */
export const BIRD_MASK = {
  /** Outside the bird silhouette. */
  empty: 0,
  /** Solid one-dot silhouette outline. */
  edge: 1,
  /** Broad interior stripe of denser, coarser dots. */
  stripeLight: 2,
  /** Broad interior stripe of finer dots. */
  stripeFine: 3,
  /** Far wing, behind the body and the near wing, in one even tone. */
  shadow: 4,
  /** The eye, a small hole in the head. */
  eye: 5,
  /** Softer inner line where the near wing crosses the body or the far wing. */
  seam: 6,
} as const;

/** Numeric value of a cell in the `Uint8Array` returned by `birdMask`. */
export type BirdMaskClass = (typeof BIRD_MASK)[keyof typeof BIRD_MASK];

/** Direction the bird turns its head. */
export type BirdHeadPose = "forward" | "right" | "away" | "peek";

/** Names of the 14 anatomical joints returned in `BirdPose.joints`. */
export type BirdJointId =
  | "beakTip"
  | "head"
  | "neck"
  | "chest"
  | "pelvis"
  | "tailBase"
  | "tailTip"
  | "nearShoulder"
  | "nearElbow"
  | "nearWrist"
  | "nearTip"
  | "farShoulder"
  | "farWrist"
  | "farTip";

/** A 2D point in `0..100` flight coordinates. */
export interface BirdPoint {
  /** Horizontal position (`0..100`, right is forward). */
  x: number;
  /** Vertical position (`0..100`, down is positive). */
  y: number;
}

/** One named joint on the bird skeleton. */
export interface BirdJoint extends BirdPoint {
  /** Joint identifier. */
  id: BirdJointId;
}

/** Optional smooth blend between two head poses. */
export interface BirdHeadBlend {
  /** Starting head pose. */
  from: BirdHeadPose;
  /** Target head pose. */
  to: BirdHeadPose;
  /** Blend factor from `0` (`from`) to `1` (`to`). */
  t: number;
}

/** Options for `birdPose`. */
export interface BirdPoseOptions {
  /** Head direction (`"forward"`, `"right"`, `"away"`, or `"peek"`). @default "forward" */
  head?: BirdHeadPose;
  /** Optional smooth transition between two head poses (overrides `head` when provided). */
  headBlend?: BirdHeadBlend;
  /** Overall body flight angle in degrees (`0` = level flight, negative = ascending). @default 0 */
  tilt?: number;
  /** Uniform scale around the center `(50, 50)`. @default 1 */
  scale?: number;
  /** Vertical body heave amplitude multiplier on the wing beat. @default 1 */
  lift?: number;
  /** Wing length multiplier (`0.65..1.3`). @default 1 */
  spread?: number;
}

/** Separate closed SVG paths for layered rendering (e.g. dark fills + wing blur in #326). */
export interface BirdPartPaths {
  /** Far wing closed SVG path (drawn behind the body). */
  farWing: string;
  /** Head, neck, torso and tail closed SVG path. */
  body: string;
  /** Near wing closed SVG path (drawn in front of the body). */
  nearWing: string;
}

/** Key tracking points on the bird for labels, gaze and trajectory curves. */
export interface BirdAnchors {
  /** Tip of the beak. */
  beak: BirdPoint;
  /** Outermost tip of the near wing. */
  wingTip: BirdPoint;
  /** Center of the tail end. */
  tail: BirdPoint;
  /** Eye position and whether it can be seen in the current head pose. */
  eye: BirdPoint & { visible: boolean };
}

/** Computed geometry for one moment of the 24-step wing-beat cycle. */
export interface BirdPose {
  /** Wrapped step in `[0, 24)`. */
  step: number;
  /** Active head pose. */
  head: BirdHeadPose;
  /** Overall flight tilt in degrees. */
  tilt: number;
  /** Near-wing elevation from the body in degrees (positive = raised, negative = below). */
  wingAngle: number;
  /** Body heave offset in `0..100` space (negative = lifted upward). */
  heave: number;
  /** The 14 anatomical joints in fixed order. */
  joints: readonly BirdJoint[];
  /** Tracking points for beak, wingtip, tail and eye. */
  anchors: BirdAnchors;
  /** Separate closed SVG paths for `farWing`, `body`, and `nearWing`. */
  paths: BirdPartPaths;
  /** Sampled contour polygons used internally by `birdMask`. */
  readonly polygons: {
    readonly farWing: readonly BirdPoint[];
    readonly body: readonly BirdPoint[];
    readonly nearWing: readonly BirdPoint[];
    readonly head: readonly BirdPoint[];
  };
}

/** Options for `birdMask`. */
export interface BirdMaskOptions {
  /** Width of one interior stripe in grid cells. @default 6.5% of the bird box, from 3 to 6 */
  stripePeriod?: number;
  /** Direction across the stripes in degrees (`0` = vertical stripes). @default 32 */
  stripeAngle?: number;
  /** Horizontal offset inside the grid (`-0.5..0.5` of grid width). @default 0 */
  offsetX?: number;
  /** Vertical offset inside the grid (`-0.5..0.5` of grid height). @default 0 */
  offsetY?: number;
  /** Uniform scale of the bird inside the grid (`1` fills the shorter side). @default 1 */
  scale?: number;
  /** Whether to keep the inner line of the near wing where it crosses the bird. @default true */
  wingSeam?: boolean;
}

/* -------------------------------------------------------------------------- math helpers */

const DEG = Math.PI / 180;

const round2 = (n: number): number => Math.round(n * 100) / 100;
const clamp = (v: number, min: number, max: number): number => (v < min ? min : v > max ? max : v);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const point = (x: number, y: number): BirdPoint => ({ x, y });
const lerpPoint = (a: BirdPoint, b: BirdPoint, t: number): BirdPoint => point(lerp(a.x, b.x, t), lerp(a.y, b.y, t));
const finite = (v: number | undefined, fallback: number): number => (v !== undefined && Number.isFinite(v) ? v : fallback);

/* -------------------------------------------------------------------------- the drawing */

/*
 * Everything below is drawn directly in the 0..100 box as the bird looks while climbing
 * (`tilt = DRAWN_TILT`): +x is right, y grows downward. Other tilts rotate the finished points.
 */

/** The flight angle the drawings are made at. */
const DRAWN_TILT = -40;

/** One key of the wing beat. */
interface WingKey {
  /** Step of the cycle this drawing belongs to. */
  at: number;
  /** Near wing: front root, arm, wrist, hand, tip, three trailing guides and the rear root. */
  points: readonly (readonly [number, number])[];
  /** Far wing as the near one turned about the shoulder (degrees) and resized. */
  far: readonly [turn: number, size: number];
  /**
   * The wing turns over between this key and the next. Blending the two would flatten it to a
   * thread, so the beat switches halfway instead.
   */
  cut?: boolean;
}

const WING_KEYS: readonly WingKey[] = [
  // Top of the beat: wrist high, hand swept up and back.
  {
    at: 0,
    points: [[69, 47], [64, 31], [56, 16], [38, 9], [14, 3], [17, 20], [22, 36], [30, 50], [42, 64]],
    far: [28, 0.72],
  },
  // Downstroke: a broad wing, the hand lagging behind the arm.
  {
    at: 3,
    points: [[69, 47], [58, 33], [44, 21], [26, 19], [4, 18], [12, 33], [21, 46], [31, 57], [42, 64]],
    far: [32, 0.72],
  },
  // Level: one wide blade with the primaries bending up.
  {
    at: 6,
    points: [[69, 47], [54, 41], [39, 37], [22, 42], [3, 38], [10, 53], [20, 63], [31, 68], [43, 65]],
    far: [34, 0.74],
  },
  // Driving down and back: the last look at the top of the wing before it turns under.
  {
    at: 8,
    points: [[70, 48], [55, 50], [39, 57], [25, 68], [15, 83], [27, 83], [36, 80], [43, 73], [46, 65]],
    far: [30, 0.72],
    cut: true,
  },
  // Under the flank, the leading edge now in front.
  {
    at: 9,
    points: [[71, 50], [80, 63], [78, 77], [66, 89], [46, 97], [48, 88], [49, 80], [48, 72], [45, 62]],
    far: [24, 0.7],
  },
  // Bottom: the wing hangs below the breast, still broad.
  {
    at: 12,
    points: [[73, 52], [87, 64], [90, 79], [81, 91], [58, 99], [60, 90], [57, 83], [51, 76], [45, 63]],
    far: [-14, 0.74],
  },
  // The wrist starts back up while the hand still hangs.
  {
    at: 14,
    points: [[72, 51], [83, 61], [82, 74], [70, 85], [50, 93], [52, 85], [51, 78], [49, 71], [45, 62]],
    far: [4, 0.7],
    cut: true,
  },
  // The wrist leads up and back, the folded hand trailing.
  {
    at: 15,
    points: [[70, 49], [62, 45], [50, 44], [35, 55], [19, 76], [28, 74], [35, 72], [40, 69], [45, 66]],
    far: [24, 0.72],
  },
  // Wrist high behind the head, the hand folded and trailing.
  {
    at: 16,
    points: [[69, 48], [61, 38], [49, 32], [34, 41], [17, 59], [25, 60], [31, 62], [37, 64], [43, 65]],
    far: [28, 0.72],
  },
  // Lifting: the hand opens behind the wrist.
  {
    at: 18.5,
    points: [[69, 47], [61, 30], [50, 18], [32, 21], [8, 34], [17, 41], [25, 49], [33, 57], [42, 65]],
    far: [30, 0.72],
  },
  // Nearly back on top.
  {
    at: 21,
    points: [[69, 47], [64, 30], [55, 15], [36, 10], [9, 12], [15, 26], [22, 40], [31, 52], [42, 64]],
    far: [29, 0.72],
  },
];

/** Periodic cubic through the keys (finite-difference tangents on uneven spacing). */
function sampleKeys(step: number, read: (key: WingKey) => number): number {
  const count = WING_KEYS.length;
  let i = count - 1;
  while (i > 0 && WING_KEYS[i].at > step) i--;

  const time = (k: number) => WING_KEYS[((k % count) + count) % count].at + Math.floor(k / count) * FLIGHT_STEPS;
  const value = (k: number) => read(WING_KEYS[((k % count) + count) % count]);
  const turns = (k: number) => WING_KEYS[((k % count) + count) % count].cut === true;
  const slope = (k: number) => {
    const from = turns(k - 1) ? k : k - 1;
    const to = turns(k) ? k : k + 1;
    return from === to ? 0 : (value(to) - value(from)) / (time(to) - time(from));
  };

  const span = time(i + 1) - time(i);
  let t = clamp((step - time(i)) / span, 0, 1);
  if (WING_KEYS[i].cut) t = t < 0.5 ? 0 : 1;
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * value(i) +
    (t3 - 2 * t2 + t) * span * slope(i) * 0.8 +
    (-2 * t3 + 3 * t2) * value(i + 1) +
    (t3 - t2) * span * slope(i + 1) * 0.8
  );
}

/** The shoulder the near wing turns about; `spread` and the far wing grow from here. */
const ROOT = point(56, 54);
/** The far shoulder, higher and further forward. */
const FAR_ROOT = point(57, 46);

interface Vertex extends BirdPoint {
  /** No smoothing through this point. */
  sharp?: boolean;
}

interface CubicSeg {
  c1: BirdPoint;
  c2: BirdPoint;
  to: BirdPoint;
}

interface ClosedShape {
  start: BirdPoint;
  segments: CubicSeg[];
}

/** Cubic from `verts[i]` to `verts[i + 1]` on a closed loop, handles a third of the chord long. */
function smoothSegment(verts: readonly Vertex[], i: number): CubicSeg {
  const n = verts.length;
  const at = (k: number) => verts[((k % n) + n) % n];
  const a = at(i);
  const b = at(i + 1);
  const chord = Math.hypot(b.x - a.x, b.y - a.y);
  const handle = (here: Vertex, prev: BirdPoint, next: BirdPoint, sign: 1 | -1, other: BirdPoint) => {
    // A sharp point aims its handle straight at the other end of the segment.
    const dx = here.sharp ? (other.x - here.x) * sign : next.x - prev.x;
    const dy = here.sharp ? (other.y - here.y) * sign : next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    return point(here.x + ((sign * dx) / len) * chord * 0.34, here.y + ((sign * dy) / len) * chord * 0.34);
  };
  return {
    c1: handle(a, at(i - 1), b, 1, b),
    c2: handle(b, a, at(i + 2), -1, a),
    to: point(b.x, b.y),
  };
}

/** Points at equal distances along an open smooth curve through `guides`. */
function resample(guides: readonly BirdPoint[], parts: number): BirdPoint[] {
  const dense: BirdPoint[] = [guides[0]];
  const last = guides.length - 1;
  for (let i = 0; i < last; i++) {
    const p0 = guides[Math.max(0, i - 1)];
    const p1 = guides[i];
    const p2 = guides[i + 1];
    const p3 = guides[Math.min(last, i + 2)];
    for (let s = 1; s <= 12; s++) {
      const t = s / 12;
      const t2 = t * t;
      const t3 = t2 * t;
      const mix = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
      dense.push(point(mix(p0.x, p1.x, p2.x, p3.x), mix(p0.y, p1.y, p2.y, p3.y)));
    }
  }
  const lengths = [0];
  for (let i = 1; i < dense.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(dense[i].x - dense[i - 1].x, dense[i].y - dense[i - 1].y));
  }
  const total = lengths[lengths.length - 1];
  const out: BirdPoint[] = [];
  let seg = 1;
  for (let k = 0; k <= parts; k++) {
    const want = (total * k) / parts;
    while (seg < dense.length - 1 && lengths[seg] < want) seg++;
    const span = lengths[seg] - lengths[seg - 1] || 1;
    out.push(lerpPoint(dense[seg - 1], dense[seg], clamp((want - lengths[seg - 1]) / span, 0, 1)));
  }
  return out;
}

/** How deep each of the seven trailing feathers bulges, from the tip to the body. */
const SCALLOPS = [3.2, 3.6, 3.6, 3.4, 3.1, 2.7, 2.1] as const;

/** A wing from its nine control points: smooth leading edge, scalloped trailing edge. */
function wingShape(control: readonly BirdPoint[]): ClosedShape {
  const [front, arm, wrist, hand, tip] = control;
  const rear = control[control.length - 1];
  const notches = resample(control.slice(4), SCALLOPS.length);

  let area = 0;
  for (let i = 0; i < control.length; i++) {
    const a = control[i];
    const b = control[(i + 1) % control.length];
    area += a.x * b.y - b.x * a.y;
  }
  // Which side of the trailing edge is outside, fading out while the wing is edge-on.
  const outward = clamp(area / 500, -1, 1);

  const lead: Vertex[] = [{ ...front, sharp: true }, arm, wrist, hand, tip, notches[1]];
  const segments: CubicSeg[] = [0, 1, 2, 3].map((i) => smoothSegment(lead, i));

  for (let i = 0; i < SCALLOPS.length; i++) {
    const a = i === 0 ? tip : notches[i];
    const b = i === SCALLOPS.length - 1 ? rear : notches[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    // Never deeper than the feather is wide, so a folded wing cannot tangle.
    const depth = Math.min(SCALLOPS[i], len * 0.3) * outward * 1.3;
    const nx = ((b.y - a.y) / len) * depth;
    const ny = (-(b.x - a.x) / len) * depth;
    // The handle nearer the tip sits further out, so each feather end points backwards.
    segments.push({
      c1: point(lerp(a.x, b.x, 0.1) + nx * 1.3, lerp(a.y, b.y, 0.1) + ny * 1.3),
      c2: point(lerp(a.x, b.x, 0.72) + nx * 0.8, lerp(a.y, b.y, 0.72) + ny * 0.8),
      to: b,
    });
  }

  // Close through the inside of the body.
  const inner = point((front.x + rear.x) / 2 + 3, (front.y + rear.y) / 2 + 4);
  segments.push({ c1: lerpPoint(rear, inner, 0.7), c2: lerpPoint(front, inner, 0.7), to: front });
  return { start: front, segments };
}

/* -------------------------------------------------------------------------- head & body */

interface HeadSpec {
  x: number;
  y: number;
  /** Direction of the beak when it looks ahead, degrees clockwise from the right. */
  aim: number;
  /** Direction of the beak when it looks back over the shoulder. */
  back: number;
  /** `1` looks ahead, `0` at the viewer, `-1` back over the shoulder. */
  facing: number;
}

const HEAD_SPECS: Record<BirdHeadPose, HeadSpec> = {
  forward: { x: 74, y: 38.5, aim: -4, back: 188, facing: 1 },
  right: { x: 76.5, y: 41, aim: 18, back: 188, facing: 1 },
  away: { x: 70.5, y: 36, aim: -4, back: 188, facing: -1 },
  peek: { x: 72, y: 40.5, aim: 30, back: 150, facing: -0.9 },
};

const HEAD_RADIUS = 7.4;
const BEAK_LENGTH = 7;

function blendHead(from: HeadSpec, to: HeadSpec, t: number): HeadSpec {
  const s = clamp(t, 0, 1);
  const k = s * s * (3 - 2 * s);
  return {
    x: lerp(from.x, to.x, k),
    y: lerp(from.y, to.y, k),
    aim: lerp(from.aim, to.aim, k),
    back: lerp(from.back, to.back, k),
    facing: lerp(from.facing, to.facing, k),
  };
}

const onCircle = (center: BirdPoint, radius: number, degrees: number): BirdPoint =>
  point(center.x + Math.cos(degrees * DEG) * radius, center.y + Math.sin(degrees * DEG) * radius);

interface HeadShape {
  /** The skull from the nape over the crown to the chin, with the beak. */
  verts: Vertex[];
  beakTip: BirdPoint;
  eye: BirdPoint;
}

/** The head as a circle with a beak growing out of the front or the back. */
function headShape(spec: HeadSpec, nose: number): HeadShape {
  const center = point(spec.x, spec.y);
  const front = Math.max(0, spec.facing) * BEAK_LENGTH;
  // A beak seen over the shoulder is drawn a little longer so it reads against the wing.
  const back = Math.max(0, -spec.facing) * BEAK_LENGTH * 1.25;
  // Angles run clockwise from 150 degrees, just under the nape.
  const turn = (degrees: number) => ((((degrees - 150) % 360) + 360) % 360) + 150;
  const beaks: { at: number; length: number }[] = [];
  if (front > 0.2) beaks.push({ at: turn(spec.aim + nose), length: front });
  if (back > 0.2) beaks.push({ at: turn(spec.back + nose), length: back });

  const arc: { at: number; vert: Vertex }[] = [180, 226, 270, 315, 360, 398, 424]
    .filter((at) => beaks.every((beak) => Math.abs(at - beak.at) > 27))
    .map((at) => ({ at, vert: onCircle(center, HEAD_RADIUS, at) }));
  let beakTip = onCircle(center, HEAD_RADIUS, spec.aim + nose);
  for (const beak of beaks) {
    const sharp = beak.length > 0.5;
    const tip = onCircle(center, HEAD_RADIUS + beak.length, beak.at + 3);
    arc.push({ at: beak.at - 20, vert: { ...onCircle(center, HEAD_RADIUS, beak.at - 20), sharp } });
    arc.push({ at: beak.at, vert: { ...tip, sharp } });
    arc.push({ at: beak.at + 20, vert: { ...onCircle(center, HEAD_RADIUS, beak.at + 20), sharp } });
    if (beak.length >= Math.max(front, back)) beakTip = tip;
  }
  arc.sort((a, b) => a.at - b.at);

  const gaze = spec.facing >= 0 ? spec.aim + nose - 30 : spec.back + nose + 30;
  return { verts: arc.map((item) => item.vert), beakTip, eye: onCircle(center, HEAD_RADIUS * 0.42, gaze) };
}

/** Breast, belly, wedge tail and back, going round from the chin to the nape. */
function bodyVertices(head: HeadShape, flare: number): Vertex[] {
  return [
    ...head.verts,
    point(80.4, 50.5),
    point(82, 58),
    point(79.4, 66.5),
    point(73, 73.5),
    point(64, 77.5),
    point(55, 78.8),
    point(48, 78.5),
    point(40, 84.5),
    { x: 31 - flare, y: 95 + flare * 0.5, sharp: true },
    point(21.5, 90.5),
    { x: 14.5 - flare * 0.5, y: 80.5 - flare, sharp: true },
    point(27, 71),
    point(37.5, 63.5),
    point(43.5, 55),
    point(51, 46.5),
    point(59, 41.5),
    point(65.5, 40.5),
  ];
}

function closedShape(verts: readonly Vertex[]): ClosedShape {
  return { start: point(verts[0].x, verts[0].y), segments: verts.map((_, i) => smoothSegment(verts, i)) };
}

/* -------------------------------------------------------------------------- curves & SVG */

function shapeToPath(shape: ClosedShape): string {
  const f = (p: BirdPoint) => `${round2(p.x)} ${round2(p.y)}`;
  let d = `M ${f(shape.start)}`;
  for (const seg of shape.segments) d += ` C ${f(seg.c1)} ${f(seg.c2)} ${f(seg.to)}`;
  return `${d} Z`;
}

function sampleShape(shape: ClosedShape, stepsPerSeg = 7): BirdPoint[] {
  const pts: BirdPoint[] = [];
  let p0 = shape.start;
  for (const { c1, c2, to } of shape.segments) {
    for (let i = 0; i < stepsPerSeg; i++) {
      const t = i / stepsPerSeg;
      const mt = 1 - t;
      pts.push(
        point(
          mt * mt * mt * p0.x + 3 * mt * mt * t * c1.x + 3 * mt * t * t * c2.x + t * t * t * to.x,
          mt * mt * mt * p0.y + 3 * mt * mt * t * c1.y + 3 * mt * t * t * c2.y + t * t * t * to.y,
        ),
      );
    }
    p0 = to;
  }
  return pts;
}

function transformShape(shape: ClosedShape, fn: (p: BirdPoint) => BirdPoint): ClosedShape {
  return {
    start: fn(shape.start),
    segments: shape.segments.map((seg) => ({ c1: fn(seg.c1), c2: fn(seg.c2), to: fn(seg.to) })),
  };
}

/* -------------------------------------------------------------------------- main pose solver */

/**
 * The skeleton, tracking anchors, part paths and mask contours of the bird at step `phase` of its
 * 24-step wing-beat cycle. `phase` wraps modulo `FLIGHT_STEPS`, and fractions interpolate.
 */
export function birdPose(phase: number, opts: BirdPoseOptions = {}): BirdPose {
  const safePhase = Number.isFinite(phase) ? phase : 0;
  const wrapped = ((safePhase % FLIGHT_STEPS) + FLIGHT_STEPS) % FLIGHT_STEPS;
  const step = wrapped >= FLIGHT_STEPS - 1e-9 ? 0 : wrapped;
  const theta = (step / FLIGHT_STEPS) * Math.PI * 2;

  const blend = opts.headBlend;
  const headMode: BirdHeadPose = blend ? (blend.t >= 0.5 ? blend.to : blend.from) : (opts.head ?? "forward");
  const spec = blend ? blendHead(HEAD_SPECS[blend.from], HEAD_SPECS[blend.to], finite(blend.t, 1)) : HEAD_SPECS[headMode];

  const tilt = finite(opts.tilt, 0);
  const scale = clamp(finite(opts.scale, 1), 0.25, 2.5);
  const lift = clamp(finite(opts.lift, 1), 0, 2.5);
  const spread = clamp(finite(opts.spread, 1), 0.65, 1.3);

  // The body rises while the wings push down and sinks during the recovery.
  const heave = 1.6 * lift * Math.cos(theta - 0.12 * Math.PI);
  const pitch = 1.5 * Math.cos(theta - 0.22 * Math.PI);

  const wingAt = (at: number): BirdPoint[] => {
    const control = WING_KEYS[0].points.map((_, i) =>
      point(
        sampleKeys(at, (key) => key.points[i][0]),
        sampleKeys(at, (key) => key.points[i][1]),
      ),
    );
    const last = control.length - 1;
    return control.map((p, i) =>
      i === 0 || i === last ? p : point(ROOT.x + (p.x - ROOT.x) * spread, ROOT.y + (p.y - ROOT.y) * spread),
    );
  };
  const near = wingAt(step);

  const turn = sampleKeys(step, (key) => key.far[0]) * DEG;
  const size = sampleKeys(step, (key) => key.far[1]);
  // The far wing trails the near one a little, so the two never flatten together.
  const far = wingAt((step - 1.5 + FLIGHT_STEPS) % FLIGHT_STEPS).map((p) => {
    const dx = (p.x - ROOT.x) * size;
    const dy = (p.y - ROOT.y) * size;
    return point(
      FAR_ROOT.x + dx * Math.cos(turn) - dy * Math.sin(turn),
      FAR_ROOT.y + dx * Math.sin(turn) + dy * Math.cos(turn),
    );
  });

  // How far the body is turned away from the drawing. The head only follows part of the way.
  const swing = tilt - DRAWN_TILT;
  const head = headShape(spec, -0.55 * swing);
  const body = bodyVertices(head, 0.8 * Math.sin(theta + 0.6));

  const rad = (swing + pitch) * DEG;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  // Turned level, the bird is a little larger than the box, so it shrinks and settles.
  const away = clamp(Math.abs(swing) / -DRAWN_TILT, 0, 1);
  const fit = (1 - 0.1 * away) * scale;
  const place = (p: BirdPoint): BirdPoint => {
    const dx = p.x - 50;
    const dy = p.y - 50;
    return point(
      round2(50 + (dx * cos - dy * sin) * fit),
      round2(50 + (dx * sin + dy * cos + heave + 4 * away) * fit),
    );
  };

  const farShape = transformShape(wingShape(far), place);
  const bodyShape = transformShape(closedShape(body), place);
  const nearShape = transformShape(wingShape(near), place);
  // The mask draws the head again over the near wing, so a turned head is never lost in it.
  const skull = transformShape(closedShape([...head.verts, point(spec.x, spec.y + 5)]), place);

  const joint = (id: BirdJointId, p: BirdPoint): BirdJoint => ({ id, ...place(p) });
  const joints: BirdJoint[] = [
    joint("beakTip", head.beakTip),
    joint("head", point(spec.x, spec.y)),
    joint("neck", point(66, 47)),
    joint("chest", point(76, 65)),
    joint("pelvis", point(48, 70)),
    joint("tailBase", point(39, 73)),
    joint("tailTip", point(22, 89)),
    joint("nearShoulder", ROOT),
    joint("nearElbow", near[1]),
    joint("nearWrist", near[2]),
    joint("nearTip", near[4]),
    joint("farShoulder", FAR_ROOT),
    joint("farWrist", far[2]),
    joint("farTip", far[4]),
  ];

  // Wing elevation is measured against the body's own axis, whatever the flight angle.
  const level = -DRAWN_TILT * DEG;
  const tipX = near[4].x - ROOT.x;
  const tipY = near[4].y - ROOT.y;
  const along = tipX * Math.cos(level) - tipY * Math.sin(level);
  const down = tipX * Math.sin(level) + tipY * Math.cos(level);

  return {
    step: round2(step),
    head: headMode,
    tilt: round2(tilt),
    wingAngle: round2(Math.atan2(-down, Math.abs(along)) / DEG),
    heave: round2(heave),
    joints,
    anchors: {
      beak: { x: joints[0].x, y: joints[0].y },
      wingTip: { x: joints[10].x, y: joints[10].y },
      tail: { x: joints[6].x, y: joints[6].y },
      eye: { ...place(head.eye), visible: true },
    },
    paths: {
      farWing: shapeToPath(farShape),
      body: shapeToPath(bodyShape),
      nearWing: shapeToPath(nearShape),
    },
    polygons: {
      farWing: sampleShape(farShape),
      body: sampleShape(bodyShape),
      nearWing: sampleShape(nearShape),
      head: sampleShape(skull),
    },
  };
}

/**
 * A combined SVG path string (`0..100` viewBox) of the whole bird (`farWing`, `body`, then
 * `nearWing`, back to front).
 */
export function birdOutline(pose: BirdPose): string {
  return `${pose.paths.farWing} ${pose.paths.body} ${pose.paths.nearWing}`;
}

/* -------------------------------------------------------------------------- dot mask rasterizer */

const PART_FAR = 1;
const PART_BODY = 2;
const PART_NEAR = 3;
const PART_HEAD = 4;

/** Scanline fill of one polygon (even-odd) with `value`, sampling cell centers. */
function fillPolygon(
  part: Uint8Array,
  cols: number,
  rows: number,
  poly: readonly BirdPoint[],
  toCol: (x: number) => number,
  toRow: (y: number) => number,
  value: number,
): void {
  const xs = poly.map((p) => toCol(p.x));
  const ys = poly.map((p) => toRow(p.y));
  const crossings: number[] = [];
  const top = Math.max(0, Math.floor(Math.min(...ys)));
  const bottom = Math.min(rows - 1, Math.ceil(Math.max(...ys)));
  for (let r = top; r <= bottom; r++) {
    const y = r + 0.5;
    crossings.length = 0;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      if (ys[i] > y !== ys[j] > y) crossings.push(xs[i] + ((y - ys[i]) / (ys[j] - ys[i])) * (xs[j] - xs[i]));
    }
    crossings.sort((a, b) => a - b);
    for (let i = 0; i + 1 < crossings.length; i += 2) {
      const from = Math.max(0, Math.ceil(crossings[i] - 0.5));
      const to = Math.min(cols - 1, Math.floor(crossings[i + 1] - 0.5));
      for (let c = from; c <= to; c++) part[r * cols + c] = value;
    }
  }
}

/** Closes one-cell slits and trims one-cell spurs so the outline stays a clean single line. */
function tidy(part: Uint8Array, cols: number, rows: number): void {
  const source = part.slice();
  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < cols - 1; c++) {
      const i = r * cols + c;
      const left = source[i - 1];
      const right = source[i + 1];
      const up = source[i - cols];
      const down = source[i + cols];
      const filled = (left ? 1 : 0) + (right ? 1 : 0) + (up ? 1 : 0) + (down ? 1 : 0);
      if (source[i] === 0 && filled >= 3) part[i] = Math.max(left, right, up, down);
      else if (source[i] !== 0 && filled <= 1) part[i] = 0;
    }
  }
}

/**
 * Rasterizes `pose` onto a `cols × rows` dot grid as `BIRD_MASK` classes: a one-cell outline,
 * broad alternating stripes across head, body and near wing, an even far wing, the eye, and the
 * soft line where the near wing crosses the rest.
 */
export function birdMask(pose: BirdPose, cols: number, rows: number, opts: BirdMaskOptions = {}): Uint8Array {
  const w = Math.max(1, Math.floor(finite(cols, 1)));
  const h = Math.max(1, Math.floor(finite(rows, 1)));
  const out = new Uint8Array(w * h);

  const fit = Math.min(w, h) * clamp(finite(opts.scale, 1), 0.25, 2.5);
  const cx = w * (0.5 + finite(opts.offsetX, 0));
  const cy = h * (0.5 + finite(opts.offsetY, 0));
  const toCol = (x: number) => cx + ((x - 50) / FLIGHT_BOUNDS) * fit;
  const toRow = (y: number) => cy + ((y - 50) / FLIGHT_BOUNDS) * fit;

  const part = new Uint8Array(w * h);
  fillPolygon(part, w, h, pose.polygons.farWing, toCol, toRow, PART_FAR);
  fillPolygon(part, w, h, pose.polygons.body, toCol, toRow, PART_BODY);
  fillPolygon(part, w, h, pose.polygons.nearWing, toCol, toRow, PART_NEAR);
  fillPolygon(part, w, h, pose.polygons.head, toCol, toRow, PART_HEAD);
  tidy(part, w, h);

  const band = Math.max(2, finite(opts.stripePeriod, clamp(fit * 0.065, 3, 6)));
  const angle = finite(opts.stripeAngle, 32) * DEG;
  const sx = Math.cos(angle);
  const sy = Math.sin(angle);
  const seams = opts.wingSeam ?? true;

  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) {
      const i = r * w + c;
      const p = part[i];
      if (p === 0) continue;

      const left = c > 0 ? part[i - 1] : 0;
      const right = c < w - 1 ? part[i + 1] : 0;
      const up = r > 0 ? part[i - w] : 0;
      const down = r < h - 1 ? part[i + w] : 0;

      const wingside = (n: number) => n === PART_NEAR || n === PART_FAR;
      // A head in front of a wing keeps its own solid line, so a turned head is never lost.
      const over = p === PART_HEAD && (wingside(left) || wingside(right) || wingside(up) || wingside(down));

      if (left === 0 || right === 0 || up === 0 || down === 0 || over) {
        out[i] = BIRD_MASK.edge;
      } else if (seams && p === PART_NEAR && (left < p || right < p || up < p || down < p)) {
        out[i] = BIRD_MASK.seam;
      } else {
        // One stripe field over the whole bird, so the light crosses body and wings alike.
        const light = (Math.floor(((c + 0.5 - cx) * sx + (r + 0.5 - cy) * sy) / band) & 1) === 0;
        // The far wing stays one even tone, so it reads as being behind.
        if (p === PART_FAR) out[i] = BIRD_MASK.shadow;
        else out[i] = light ? BIRD_MASK.stripeLight : BIRD_MASK.stripeFine;
      }
    }
  }

  if (pose.anchors.eye.visible && fit >= 36) {
    const size = Math.max(1, Math.round(fit / 42));
    const ex = Math.round(toCol(pose.anchors.eye.x) - size / 2);
    const ey = Math.round(toRow(pose.anchors.eye.y) - size / 2);
    for (let r = Math.max(0, ey); r < Math.min(h, ey + size); r++) {
      for (let c = Math.max(0, ex); c < Math.min(w, ex + size); c++) {
        if (out[r * w + c] !== BIRD_MASK.empty) out[r * w + c] = BIRD_MASK.eye;
      }
    }
  }

  return out;
}
