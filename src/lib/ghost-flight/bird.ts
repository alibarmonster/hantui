/**
 * A slender bird of passage seen from the side in level flight, drawn for #326 Ghost Flight Panel:
 * a long streamlined body that tapers to a narrow tail, a small head, and two long pointed wings,
 * each about 1.3 times the body.
 *
 * The wings are drawn by hand as key poses with matching point counts, and a periodic curve runs
 * through the keys for a seamless 24-step beat: high (step 0), driving down and back (3-5), level
 * (6), hooked below the breast (12), then the wrist leads back up with the hand trailing.
 *
 * Coordinates are body units: beak to tail is 100, the near wing root is `(0, 0)`, `x` points
 * forward and `y` down. Painting needs a 2D canvas, everything else is pure.
 */

/** Number of steps in one full wing beat. Step 24 equals step 0. */
export const BIRD_STEPS = 24;

/** A 2D point in body units or stage pixels. */
export interface BirdPoint {
  /** Horizontal position, right is forward. */
  x: number;
  /** Vertical position, down is positive. */
  y: number;
}

/** Geometry of one moment of the wing beat. */
export interface MigrantPose {
  /** Wrapped step in `[0, 24)`. */
  step: number;
  /** Near wing: front root, arm, wrist, hand, tip, three trailing guides and the rear root. */
  near: readonly BirdPoint[];
  /** Far wing with the same nine points. */
  far: readonly BirdPoint[];
  /** Closed outline polygons, back to front. */
  polygons: {
    /** Far wing. */
    farWing: readonly BirdPoint[];
    /** Head, beak, torso and tail. */
    body: readonly BirdPoint[];
    /** Near wing. */
    nearWing: readonly BirdPoint[];
  };
  /** Tip of the near wing. */
  tip: BirdPoint;
  /** Near wing elevation in degrees, positive when raised. */
  wingAngle: number;
}

/** Where and how large a bird is drawn on a stage. */
export interface BirdPlacement {
  /** Stage position of the near wing root, CSS px. */
  x: number;
  /** Stage position of the near wing root, CSS px. */
  y: number;
  /** Beak-to-tail length in CSS px. */
  length: number;
  /** Body angle in degrees, negative climbs. */
  tilt: number;
}

/* -------------------------------------------------------------------------- math helpers */

const DEG = Math.PI / 180;

const clamp = (v: number, min: number, max: number): number => (v < min ? min : v > max ? max : v);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const point = (x: number, y: number): BirdPoint => ({ x, y });
const lerpPoint = (a: BirdPoint, b: BirdPoint, t: number): BirdPoint => point(lerp(a.x, b.x, t), lerp(a.y, b.y, t));
const wrapStep = (step: number): number => {
  if (!Number.isFinite(step)) return 0;
  const m = ((step % BIRD_STEPS) + BIRD_STEPS) % BIRD_STEPS;
  return m >= BIRD_STEPS - 1e-9 ? 0 : m;
};

/** Maps a body-unit point to stage pixels. */
export function toStage(p: BirdPoint, place: BirdPlacement): BirdPoint {
  const s = place.length / 100;
  const cos = Math.cos(place.tilt * DEG);
  const sin = Math.sin(place.tilt * DEG);
  return point(place.x + (p.x * cos - p.y * sin) * s, place.y + (p.x * sin + p.y * cos) * s);
}

/* -------------------------------------------------------------------------- the drawing */

/** One key of the wing beat. */
interface WingKey {
  /** Step of the cycle this drawing belongs to. */
  at: number;
  /** Near wing control points. */
  points: readonly (readonly [number, number])[];
  /** Far wing as the near one turned about its shoulder (degrees, clockwise) and resized. */
  far: readonly [turn: number, size: number];
  /**
   * The wing turns over between this key and the next. Blending the two would flatten it to a
   * thread, so the beat switches halfway instead.
   */
  cut?: boolean;
}

const WING_KEYS: readonly WingKey[] = [
  // Top of the beat: a tall, gently bowed blade.
  {
    at: 0,
    points: [[13, -4], [16, -38], [10, -70], [-10, -100], [-46, -125], [-25, -97], [-11, -68], [-12, -36], [-18, -3]],
    far: [36, 0.8],
  },
  // The push begins, the hand lagging behind the arm.
  {
    at: 2.5,
    points: [[14, -3], [17, -34], [9, -64], [-18, -92], [-72, -108], [-39, -86], [-17, -60], [-16, -31], [-18, -2]],
    far: [36, 0.8],
  },
  // Sweeping back and down.
  {
    at: 4.5,
    points: [[14, -3], [6, -28], [-12, -48], [-46, -64], [-100, -74], [-63, -55], [-35, -38], [-24, -18], [-18, 0]],
    far: [28, 0.8],
  },
  // Level, seen from a little above: the last look at the top side.
  {
    at: 6,
    points: [[14, -4], [-2, -18], [-26, -28], [-62, -30], [-112, -20], [-73, -15], [-42, -11], [-26, -2], [-18, 1]],
    far: [28, 0.8],
    cut: true,
  },
  // Just under level, the leading edge now below.
  {
    at: 7.2,
    points: [[14, 1], [0, 13], [-24, 23], [-60, 25], [-112, 14], [-74, 10], [-41, 7], [-25, -1], [-18, -2]],
    far: [46, 0.78],
  },
  // Driving under.
  {
    at: 9.5,
    points: [[14, 1], [17, 27], [8, 52], [-22, 76], [-76, 94], [-44, 70], [-20, 47], [-17, 21], [-18, -1]],
    far: [40, 0.76],
  },
  // Bottom: the wing hooks forward below the breast.
  {
    at: 12,
    points: [[14, 0], [27, 30], [32, 61], [20, 93], [-14, 122], [1, 92], [6, 62], [-5, 30], [-18, 0]],
    far: [30, 0.76],
  },
  // The wrist starts back up while the hand still hangs.
  {
    at: 14,
    points: [[14, 0], [26, 27], [24, 50], [6, 70], [-44, 106], [-19, 76], [-5, 52], [-9, 26], [-18, 0]],
    far: [28, 0.76],
  },
  // Wrist leading, the hand trailing down and back.
  {
    at: 16,
    points: [[14, 0], [22, 17], [13, 27], [-16, 40], [-80, 72], [-43, 45], [-20, 27], [-17, 12], [-18, -1]],
    far: [30, 0.78],
  },
  // Almost level again, the last look from below.
  {
    at: 17.2,
    points: [[14, 1], [13, 9], [-2, 15], [-34, 22], [-96, 30], [-57, 17], [-30, 8], [-21, 1], [-18, -2]],
    far: [40, 0.78],
    cut: true,
  },
  // Just over level, the leading edge on top again.
  {
    at: 18.4,
    points: [[14, -4], [10, -18], [-4, -26], [-36, -30], [-98, -14], [-59, -15], [-32, -11], [-22, -3], [-18, 1]],
    far: [30, 0.8],
  },
  // Wrist high, the hand still trailing.
  {
    at: 20,
    points: [[14, -4], [16, -31], [5, -50], [-24, -63], [-91, -64], [-51, -51], [-25, -36], [-19, -16], [-18, -1]],
    far: [34, 0.8],
  },
  // Nearly back on top, the hand opening.
  {
    at: 22,
    points: [[13, -4], [18, -38], [13, -68], [-10, -93], [-64, -110], [-34, -87], [-15, -61], [-14, -31], [-18, -2]],
    far: [36, 0.8],
  },
];

/** Periodic cubic through the keys (finite-difference tangents on uneven spacing). */
function sampleKeys(step: number, read: (key: WingKey) => number): number {
  const count = WING_KEYS.length;
  let i = count - 1;
  while (i > 0 && WING_KEYS[i].at > step) i--;

  const key = (k: number) => WING_KEYS[((k % count) + count) % count];
  const time = (k: number) => key(k).at + Math.floor(k / count) * BIRD_STEPS;
  const value = (k: number) => read(key(k));
  const turns = (k: number) => key(k).cut === true;
  const slope = (k: number) => {
    const from = turns(k - 1) ? k : k - 1;
    const to = turns(k) ? k : k + 1;
    return from === to ? 0 : (value(to) - value(from)) / (time(to) - time(from));
  };

  const span = time(i + 1) - time(i);
  let t = clamp((step - time(i)) / span, 0, 1);
  if (key(i).cut) t = t < 0.5 ? 0 : 1;
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * value(i) +
    (t3 - 2 * t2 + t) * span * slope(i) * 0.8 +
    (-2 * t3 + 3 * t2) * value(i + 1) +
    (t3 - t2) * span * slope(i + 1) * 0.8
  );
}

/** Shoulder of the far wing, a little higher and further forward than the near one. */
const FAR_ROOT = point(10, -6);

interface Vertex extends BirdPoint {
  /** No smoothing through this point. */
  sharp?: boolean;
}

/** Appends the smooth curve from `verts[i]` to `verts[i + 1]` on a closed loop, as points. */
function traceSegment(out: BirdPoint[], verts: readonly Vertex[], i: number, steps: number): void {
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
  traceCubic(out, a, handle(a, at(i - 1), b, 1, b), handle(b, a, at(i + 2), -1, a), b, steps);
}

function traceCubic(out: BirdPoint[], p0: BirdPoint, c1: BirdPoint, c2: BirdPoint, p1: BirdPoint, steps: number): void {
  for (let s = 0; s < steps; s++) {
    const t = s / steps;
    const m = 1 - t;
    out.push(
      point(
        m * m * m * p0.x + 3 * m * m * t * c1.x + 3 * m * t * t * c2.x + t * t * t * p1.x,
        m * m * m * p0.y + 3 * m * m * t * c1.y + 3 * m * t * t * c2.y + t * t * t * p1.y,
      ),
    );
  }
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
    for (let s = 1; s <= 10; s++) {
      const t = s / 10;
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

/** How deep each trailing feather bulges, from the tip to the body. */
const SCALLOPS = [0.4, 0.7, 0.9, 1, 1.2, 1.4, 1.5, 1.4] as const;

/** How many closing points of a wing outline lie inside the body. */
const ROOT_POINTS = 3;

/** A wing outline from its nine control points: smooth leading edge, feathered trailing edge. */
function wingOutline(control: readonly BirdPoint[]): BirdPoint[] {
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
  const outward = clamp(area / 900, -1, 1);

  const lead: Vertex[] = [{ ...front, sharp: true }, arm, wrist, hand, { ...tip, sharp: true }, notches[1]];
  const out: BirdPoint[] = [];
  for (let i = 0; i < 4; i++) traceSegment(out, lead, i, 8);

  for (let i = 0; i < SCALLOPS.length; i++) {
    const a = i === 0 ? tip : notches[i];
    const b = i === SCALLOPS.length - 1 ? rear : notches[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const depth = Math.min(SCALLOPS[i], len * 0.2) * outward * 1.3;
    const nx = ((b.y - a.y) / len) * depth;
    const ny = (-(b.x - a.x) / len) * depth;
    // The handle nearer the tip sits further out, so each feather end points backwards.
    traceCubic(
      out,
      a,
      point(lerp(a.x, b.x, 0.15) + nx * 1.5, lerp(a.y, b.y, 0.15) + ny * 1.5),
      point(lerp(a.x, b.x, 0.75) + nx * 0.7, lerp(a.y, b.y, 0.75) + ny * 0.7),
      b,
      5,
    );
  }

  // Close with a round root inside the body, so the shoulder has no hard edge.
  out.push(rear, point(rear.x + 5, rear.y + 5.5), point((front.x + rear.x) / 2, (front.y + rear.y) / 2 + 8), point(front.x - 4, front.y + 6));
  return out;
}

/**
 * Head, beak, torso and tail, clockwise from the forehead. `flex` tips the tail a little with the
 * beat, so the body is not a rigid cut-out.
 */
function bodyOutline(flex: number): BirdPoint[] {
  const verts: Vertex[] = [
    { x: 36.5, y: -10.4 },
    { x: 40, y: -7.8, sharp: true },
    { x: 45, y: -6.4 },
    { x: 48, y: -3.8 },
    { x: 46.8, y: -1.4, sharp: true },
    { x: 45.2, y: -3.2, sharp: true },
    { x: 39, y: -2, sharp: true },
    { x: 35.5, y: 1.6 },
    { x: 28, y: 7.4 },
    { x: 16, y: 12.6 },
    { x: 1, y: 13.6 },
    { x: -13, y: 10.8 },
    { x: -26, y: 6.6 + flex * 0.4 },
    { x: -38, y: 4.2 + flex },
    { x: -53, y: 5.8 + flex * 2, sharp: true },
    { x: -48, y: 2.6 + flex * 1.7, sharp: true },
    { x: -54.5, y: -0.6 + flex * 2, sharp: true },
    { x: -37, y: -1.6 + flex },
    { x: -24, y: -4.4 + flex * 0.4 },
    { x: -9, y: -8 },
    { x: 7, y: -9.6 },
    { x: 20, y: -8.8 },
    { x: 26, y: -10.8 },
    { x: 31.5, y: -12.4 },
  ];
  const out: BirdPoint[] = [];
  for (let i = 0; i < verts.length; i++) traceSegment(out, verts, i, 5);
  return out;
}

/** Where the eye sits, body units. */
const EYE: Readonly<BirdPoint> = { x: 34.5, y: -6 };

/* -------------------------------------------------------------------------- pose solver */

/** The bird at `step` of its 24-step wing beat. Steps wrap, and fractions interpolate. */
export function migrantPose(step: number): MigrantPose {
  const s = wrapStep(step);
  const wingAt = (at: number): BirdPoint[] =>
    WING_KEYS[0].points.map((_, i) =>
      point(
        sampleKeys(at, (key) => key.points[i][0]),
        sampleKeys(at, (key) => key.points[i][1]),
      ),
    );
  const near = wingAt(s);

  const turn = sampleKeys(s, (key) => key.far[0]) * DEG;
  const size = sampleKeys(s, (key) => key.far[1]);
  // The far wing trails the near one a little, so the two never flatten together.
  const far = wingAt(wrapStep(s - 0.8)).map((p) => {
    const dx = p.x * size;
    const dy = p.y * size;
    return point(
      FAR_ROOT.x + dx * Math.cos(turn) - dy * Math.sin(turn),
      FAR_ROOT.y + dx * Math.sin(turn) + dy * Math.cos(turn),
    );
  });

  const tip = near[4];
  return {
    step: s,
    near,
    far,
    polygons: {
      farWing: wingOutline(far),
      body: bodyOutline(Math.sin((s / BIRD_STEPS) * Math.PI * 2 + 0.8) * 0.9),
      nearWing: wingOutline(near),
    },
    tip,
    wingAngle: Math.atan2(-tip.y, Math.abs(tip.x)) / DEG,
  };
}

/* -------------------------------------------------------------------------- dot mask */

/** Cell classes of `migrantCells`. */
export const BIRD_CELL = {
  /** Outside the bird. */
  empty: 0,
  /** Inside the near wing. */
  wing: 1,
  /** Head, torso and tail. */
  body: 2,
  /** Far wing, behind everything. */
  far: 3,
  /** Rim of the silhouette. */
  edge: 4,
} as const;

/** The bird rasterized on the stage's dot lattice. */
export interface BirdCells {
  /** Lattice column of the first cell. */
  left: number;
  /** Lattice row of the first cell. */
  top: number;
  /** Cells per row. */
  cols: number;
  /** Number of rows. */
  rows: number;
  /** One `BIRD_CELL` class per cell, row by row. */
  data: Uint8Array;
}

/** Scanline fill of one polygon (even-odd) with `value`, sampling cell centers. */
function fillPolygon(
  data: Uint8Array,
  cols: number,
  rows: number,
  poly: readonly BirdPoint[],
  value: number,
): void {
  const crossings: number[] = [];
  for (let r = 0; r < rows; r++) {
    const y = r + 0.5;
    crossings.length = 0;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i];
      const b = poly[j];
      if (a.y > y !== b.y > y) crossings.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x));
    }
    crossings.sort((a, b) => a - b);
    for (let i = 0; i + 1 < crossings.length; i += 2) {
      const from = Math.max(0, Math.ceil(crossings[i] - 0.5));
      const to = Math.min(cols - 1, Math.floor(crossings[i + 1] - 0.5));
      for (let c = from; c <= to; c++) data[r * cols + c] = value;
    }
  }
}

/**
 * Rasterizes a placed bird onto a lattice of `cellPx` cells. A one-cell gap separates the near
 * wing from the body and the far wing from both, so each form stays readable in dots.
 */
export function migrantCells(pose: MigrantPose, place: BirdPlacement, cellPx: number): BirdCells {
  const project = (poly: readonly BirdPoint[]) =>
    poly.map((p) => {
      const at = toStage(p, place);
      return point(at.x / cellPx, at.y / cellPx);
    });
  const shapes = [
    project(pose.polygons.farWing),
    project(pose.polygons.body),
    project(pose.polygons.nearWing),
  ];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const shape of shapes) {
    for (const p of shape) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
  }
  const left = Math.floor(minX);
  const top = Math.floor(minY);
  const cols = Math.max(1, Math.ceil(maxX) - left + 1);
  const rows = Math.max(1, Math.ceil(maxY) - top + 1);
  const parts = new Uint8Array(cols * rows);
  const values = [BIRD_CELL.far, BIRD_CELL.body, BIRD_CELL.wing];
  shapes.forEach((shape, i) => {
    fillPolygon(
      parts,
      cols,
      rows,
      shape.map((p) => point(p.x - left, p.y - top)),
      values[i],
    );
  });

  const data = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const part = parts[i];
      if (part === BIRD_CELL.empty) continue;
      const l = c > 0 ? parts[i - 1] : 0;
      const rt = c < cols - 1 ? parts[i + 1] : 0;
      const u = r > 0 ? parts[i - cols] : 0;
      const d = r < rows - 1 ? parts[i + cols] : 0;
      const touches = (v: number) => l === v || rt === v || u === v || d === v;
      if (part === BIRD_CELL.body && touches(BIRD_CELL.wing)) continue;
      if (part === BIRD_CELL.far && (touches(BIRD_CELL.wing) || touches(BIRD_CELL.body))) continue;
      data[i] = part !== BIRD_CELL.far && touches(BIRD_CELL.empty) ? BIRD_CELL.edge : part;
    }
  }

  const eye = toStage(EYE, place);
  const ec = Math.floor(eye.x / cellPx) - left;
  const er = Math.floor(eye.y / cellPx) - top;
  if (place.length / cellPx >= 30 && ec >= 0 && er >= 0 && ec < cols && er < rows) data[er * cols + ec] = BIRD_CELL.empty;

  return { left, top, cols, rows, data };
}

/* -------------------------------------------------------------------------- wing blur */

/** One pre-rendered smear: a small canvas and where it sits around the wing root, body units. */
interface Smear {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Soft wing blur, made once per step and reused. Create a new one when size or color changes. */
export interface SmearCache {
  /** Beak-to-tail length in CSS px the sprites were made for. */
  length: number;
  /** Plumage color of the sprites. */
  color: string;
  /** One sprite per step, filled on first use. */
  sprites: (Smear | null)[];
}

/** An empty blur cache. */
export function createSmearCache(length: number, color: string): SmearCache {
  return { length, color, sprites: new Array<Smear | null>(BIRD_STEPS).fill(null) };
}

/** Sprite pixels per CSS px: the blur is soft, so half size is enough. */
const SMEAR_RES = 0.5;

/** Where the wing was just before this step, blurred. */
function makeSmear(cache: SmearCache, step: number): Smear | null {
  if (typeof document === "undefined") return null;
  const trail = [
    { back: 0.4, alpha: 0.24 },
    { back: 0.85, alpha: 0.13 },
    { back: 1.35, alpha: 0.07 },
  ];
  const poses = trail.map((t) => migrantPose(step - t.back));
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const pose of poses) {
    for (const p of [...pose.polygons.nearWing, ...pose.polygons.farWing]) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
  }
  const margin = 10;
  minX -= margin;
  minY -= margin;
  maxX += margin;
  maxY += margin;
  const s = (cache.length / 100) * SMEAR_RES;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil((maxX - minX) * s));
  canvas.height = Math.max(1, Math.ceil((maxY - minY) * s));
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const blur = Math.max(1, cache.length * 0.026 * SMEAR_RES);
  const soft = typeof ctx.filter === "string";
  if (soft) ctx.filter = `blur(${blur.toFixed(1)}px)`;
  // Without canvas filters, a few offset copies soften the edge instead.
  const offsets = soft ? [0] : [-blur, 0, blur];
  ctx.fillStyle = cache.color;
  poses.forEach((pose, i) => {
    ctx.globalAlpha = trail[i].alpha / offsets.length;
    for (const o of offsets) {
      for (const poly of [pose.polygons.farWing, pose.polygons.nearWing]) {
        tracePolygon(ctx, poly.map((p) => point((p.x - minX) * s + o, (p.y - minY) * s + o)));
        ctx.fill();
      }
    }
  });

  return { canvas, x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/* -------------------------------------------------------------------------- painting */

function tracePolygon(ctx: CanvasRenderingContext2D, poly: readonly BirdPoint[]): void {
  ctx.beginPath();
  ctx.moveTo(poly[0].x, poly[0].y);
  for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i].x, poly[i].y);
  ctx.closePath();
}

/** Lines along the primaries and secondaries, and the edge of the coverts. */
function paintFeathers(ctx: CanvasRenderingContext2D, wing: readonly BirdPoint[], alpha: number): void {
  const count = 12;
  const lead = resample(wing.slice(0, 5), count);
  const trail = resample(wing.slice(4).reverse(), count);

  ctx.lineCap = "round";
  ctx.strokeStyle = "#aab3cf";
  ctx.lineWidth = 0.55;
  ctx.globalAlpha = alpha * 0.26;
  for (let i = 2; i < count - 1; i++) {
    const from = lerpPoint(lead[i], trail[i], i > 6 ? 0.34 : 0.56);
    const to = lerpPoint(lead[i + 1], trail[i + 1], 0.94);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
  }

  // The coverts: a paler band along the front of the arm, fading into the shoulder.
  const fade = ctx.createLinearGradient(lead[0].x, lead[0].y, lead[5].x, lead[5].y);
  fade.addColorStop(0, "rgba(143, 151, 182, 0)");
  fade.addColorStop(0.6, "rgba(143, 151, 182, 1)");
  ctx.fillStyle = fade;
  ctx.globalAlpha = alpha * 0.18;
  ctx.beginPath();
  ctx.moveTo(lead[0].x, lead[0].y);
  for (let i = 1; i <= 8; i++) ctx.lineTo(lead[i].x, lead[i].y);
  for (let i = 8; i >= 0; i--) {
    const p = lerpPoint(lead[i], trail[i], 0.5 - i * 0.03);
    ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  ctx.fill();
}

/** A warm line of horizon light just inside the lower edge of a shape. Call with it as the clip. */
function paintRim(ctx: CanvasRenderingContext2D, poly: readonly BirdPoint[], color: string, alpha: number): void {
  ctx.save();
  ctx.translate(0, -0.9);
  ctx.beginPath();
  ctx.moveTo(poly[0].x, poly[0].y);
  for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i].x, poly[i].y);
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
}

/** Options of `paintMigrant`. */
export interface BirdPaintOptions {
  /** Plumage color. */
  color: string;
  /** Warm horizon light on the lower edges. */
  rim: string;
  /** Opacity of the whole bird, `0..1`. */
  alpha: number;
  /** Blur cache; without it the wings are drawn sharp. */
  smear: SmearCache | null;
}

/** Paints the dark, feathered bird: wing blur, far wing, body and head, near wing. */
export function paintMigrant(
  ctx: CanvasRenderingContext2D,
  pose: MigrantPose,
  place: BirdPlacement,
  options: BirdPaintOptions,
): void {
  const { color, rim, alpha, smear } = options;
  if (alpha <= 0.01 || place.length <= 0) return;
  const s = place.length / 100;

  ctx.save();
  ctx.translate(place.x, place.y);
  ctx.rotate(place.tilt * DEG);
  ctx.scale(s, s);

  if (smear) {
    const index = Math.round(pose.step) % BIRD_STEPS;
    const sprite = smear.sprites[index] ?? makeSmear(smear, index);
    smear.sprites[index] = sprite;
    if (sprite) {
      ctx.globalAlpha = alpha;
      ctx.drawImage(sprite.canvas, sprite.x, sprite.y, sprite.width, sprite.height);
    }
  }

  // Far wing: hazier, so it sits behind.
  const far = pose.polygons.farWing;
  ctx.save();
  tracePolygon(ctx, far);
  ctx.globalAlpha = alpha * 0.86;
  ctx.fillStyle = color;
  ctx.fill();
  ctx.fillStyle = "#6f7fa6";
  ctx.globalAlpha = alpha * 0.26;
  ctx.fill();
  ctx.clip();
  paintFeathers(ctx, pose.far, alpha * 0.6);
  paintRim(ctx, far.slice(0, -ROOT_POINTS), rim, alpha * 0.24);
  ctx.restore();

  const body = pose.polygons.body;
  ctx.save();
  tracePolygon(ctx, body);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.fill();
  const shade = ctx.createLinearGradient(0, -12, 0, 12);
  shade.addColorStop(0, "rgba(7, 10, 18, 0.62)");
  shade.addColorStop(0.5, "rgba(12, 16, 28, 0.16)");
  shade.addColorStop(1, "rgba(146, 116, 136, 0.42)");
  ctx.fillStyle = shade;
  ctx.fill();
  ctx.clip();
  // A dark cap and a few lines along the tail.
  ctx.fillStyle = "#0b0e17";
  ctx.globalAlpha = alpha * 0.55;
  ctx.beginPath();
  ctx.arc(34, -9.5, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#9aa3c0";
  ctx.lineWidth = 0.45;
  ctx.globalAlpha = alpha * 0.3;
  for (const y of [0.6, 2.6]) {
    ctx.beginPath();
    ctx.moveTo(-22, y * 0.6);
    ctx.lineTo(-52, y);
    ctx.stroke();
  }
  paintRim(ctx, body, rim, alpha * 0.46);
  ctx.restore();

  ctx.globalAlpha = alpha * 0.95;
  ctx.fillStyle = "#05070d";
  ctx.beginPath();
  ctx.arc(EYE.x, EYE.y, 1.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = alpha * 0.6;
  ctx.fillStyle = "#e4ebfa";
  ctx.beginPath();
  ctx.arc(EYE.x + 0.4, EYE.y - 0.4, 0.4, 0, Math.PI * 2);
  ctx.fill();

  const near = pose.polygons.nearWing;
  const tip = pose.near[4];
  ctx.save();
  tracePolygon(ctx, near);
  ctx.globalAlpha = alpha * 0.97;
  ctx.fillStyle = color;
  ctx.fill();
  const span = ctx.createLinearGradient(0, 0, tip.x, tip.y);
  span.addColorStop(0, "rgba(92, 100, 134, 0.34)");
  span.addColorStop(0.5, "rgba(24, 28, 44, 0.12)");
  span.addColorStop(1, "rgba(6, 8, 15, 0.7)");
  ctx.fillStyle = span;
  ctx.fill();
  ctx.clip();
  paintFeathers(ctx, pose.near, alpha);
  paintRim(ctx, near.slice(0, -ROOT_POINTS), rim, alpha * 0.36);
  ctx.restore();

  ctx.restore();
}
