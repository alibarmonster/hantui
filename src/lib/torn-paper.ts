/**
 * Torn-paper outlines and the one 8 fps clock that makes them boil. Simple input (polygons, curve
 * points, strokes with a width, holes) becomes SVG path data in three seeded variants; showing the
 * variants in turn makes the edge tremble. The path functions are pure, so the server and the
 * client cut the same shape. The clock is for the browser only.
 *
 * Units are those of your viewBox. The defaults suit a box of about 200 units; for a much larger
 * or smaller box set `grain` to `size / 200`. Fill the result with the default `nonzero` rule.
 *
 * @example
 * const block = tornPaths(
 *   [
 *     { kind: "polygon", points: [40, 40, 160, 44, 156, 140, 44, 136] },
 *     { kind: "curve", points: [70, 90, 100, 72, 130, 90, 100, 106], hole: true },
 *     { kind: "stroke", points: [100, 40, 92, 22, 104, 8], width: 12, taper: true },
 *   ],
 *   { seed: "block" },
 * );
 * // <path ref={ref} d={block[0]} />
 * useEffect(() => subscribeBoil((tick) => ref.current?.setAttribute("d", block[tick % 3])), [block]);
 */

import { createRandom, hashSeed, mulberry32 } from "@/lib/random";

/** A flat list of coordinates: `x0, y0, x1, y1, …`. */
export type TornPoints = readonly number[];

/** One piece of a torn drawing. A `hole` is cut out of the pieces it lies in. */
export type TornShape =
  /** Straight sides between the points, closed. */
  | { kind: "polygon"; points: TornPoints; hole?: boolean }
  /** A smooth closed outline that passes through every point. */
  | { kind: "curve"; points: TornPoints; hole?: boolean }
  /**
   * A closed outline in SVG cubic order: a start point, then `control, control, end` for each
   * segment, like `M x y C x1 y1 x2 y2 x y …`.
   */
  | { kind: "bezier"; points: TornPoints; hole?: boolean }
  /**
   * A line with a width. `taper` thins it to a tip at the last point, `smooth` bends it through
   * the points, `closed` joins the ends into a ring.
   */
  | { kind: "stroke"; points: TornPoints; width: number; taper?: boolean; smooth?: boolean; closed?: boolean; hole?: boolean };

/** How an outline is torn. */
export interface TornOptions {
  /** The same seed always tears the same edge. @default 1 */
  seed?: string | number;
  /** How strongly the three variants differ, 0 to 1. @default 1 */
  boil?: number;
  /** How ragged the edge is; 0 gives clean cuts. @default 1 */
  roughness?: number;
  /** Size of the tears. Use `viewBoxSize / 200`. @default 1 */
  grain?: number;
}

/** The same outline torn three ways, as SVG path data. */
export type TornPaths = readonly [string, string, string];

/** The direction and distance a fast-moving shape is heading, in viewBox units. */
export interface TornSmear {
  /** Horizontal part of the movement. */
  dx: number;
  /** Vertical part of the movement. */
  dy: number;
}

type XY = [number, number];
type Sample = { x: number; y: number; s: number };
/** A point of the cut edge with the direction it trembles in and its distance along the edge. */
type Edge = Sample & { nx: number; ny: number };
type Loop = { edge: Edge[]; hole: boolean; seed: string; length: number };
type Settings = { seed: string | number; boil: number; roughness: number; grain: number };

const STEP = 3.2;
const CURVE_STEPS = 8;

function toXY(flat: TornPoints): XY[] {
  return Array.from({ length: Math.floor(flat.length / 2) }, (_, i): XY => [flat[i * 2], flat[i * 2 + 1]]);
}

/** Catmull-Rom through the points. */
function spline(points: XY[], closed: boolean): XY[] {
  const n = points.length;
  if (n < 3) return points;
  const at = (i: number) => points[closed ? (i + n) % n : Math.min(Math.max(i, 0), n - 1)];
  const out: XY[] = [];
  const segments = closed ? n : n - 1;
  for (let i = 0; i < segments; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    for (let k = 0; k < CURVE_STEPS; k++) {
      const t = k / CURVE_STEPS;
      const axis = (j: 0 | 1) =>
        0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t * t * t);
      out.push([axis(0), axis(1)]);
    }
  }
  if (!closed) out.push(points[n - 1]);
  return out;
}

function cubics(points: XY[]): XY[] {
  if (!points.length) return [];
  const out: XY[] = [points[0]];
  for (let i = 0; i + 3 < points.length; i += 3) {
    for (let k = 1; k <= CURVE_STEPS; k++) {
      const t = k / CURVE_STEPS;
      const u = 1 - t;
      const axis = (j: 0 | 1) => u * u * u * points[i][j] + 3 * u * u * t * points[i + 1][j] + 3 * u * t * t * points[i + 2][j] + t * t * t * points[i + 3][j];
      out.push([axis(0), axis(1)]);
    }
  }
  return out;
}

/** Points about `step` apart along the path, each with its distance from the start. */
function resample(points: XY[], closed: boolean, step: number) {
  const path = closed ? [...points, points[0]] : points;
  const out: Sample[] = [];
  let length = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, ay] = path[i];
    const [bx, by] = path[i + 1];
    const d = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
    if (d === 0) continue;
    const steps = Math.max(1, Math.ceil(d / step));
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      out.push({ x: ax + (bx - ax) * t, y: ay + (by - ay) * t, s: length + d * t });
    }
    length += d;
  }
  if (!closed && path.length) {
    const [x, y] = path[path.length - 1];
    out.push({ x, y, s: length });
  }
  return { samples: out, length };
}

/** Faceted value noise in -1..1 along an edge; straight joins between knots keep it angular. */
function noise(next: () => number, length: number, spacing: number, closed: boolean) {
  const count = Math.max(2, Math.round(length / spacing));
  const knots = Array.from({ length: count + 1 }, () => next() * 2 - 1);
  if (closed) knots[count] = knots[0];
  return (s: number) => {
    const x = length ? Math.min(Math.max(s / length, 0), 1) * count : 0;
    const i = Math.min(Math.floor(x), count - 1);
    return knots[i] + (knots[i + 1] - knots[i]) * (x - i);
  };
}

function normals(points: Sample[], closed: boolean): XY[] {
  const n = points.length;
  return points.map((_, i): XY => {
    const a = points[closed ? (i - 1 + n) % n : Math.max(i - 1, 0)];
    const b = points[closed ? (i + 1) % n : Math.min(i + 1, n - 1)];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    return [dy / d, -dx / d];
  });
}

/** Twice the signed area: positive when the outline runs clockwise on screen. */
function area(edge: readonly { x: number; y: number }[]) {
  return edge.reduce((sum, p, i) => {
    const q = edge[(i + 1) % edge.length];
    return sum + p.x * q.y - q.x * p.y;
  }, 0);
}

/** A torn scrap: the outline pushed in and out, with a nick now and then. */
function cutArea(points: XY[], hole: boolean, seed: string, { roughness, grain }: Settings): Loop[] {
  if (points.length < 3) return [];
  const { samples, length } = resample(points, true, STEP * grain);
  // Point the normals outwards, whichever way the points were given.
  const out = area(samples) < 0 ? -1 : 1;
  const ns = normals(samples, true);
  const next = createRandom(seed).next;
  const big = noise(next, length, 13 * grain, true);
  const small = noise(next, length, 4 * grain, true);
  const rough = (hole ? 0.6 : 1) * roughness * grain;
  const edge = samples.map(({ x, y, s }, i): Edge => {
    let d = (big(s) * 1.7 + small(s) * 0.8) * rough;
    // A nick where the paper caught.
    if (next() < 0.035) d -= 2.4 * rough * (hole ? -1 : 1);
    const nx = ns[i][0] * out;
    const ny = ns[i][1] * out;
    return { x: x + nx * d, y: y + ny * d, nx, ny, s };
  });
  return [{ edge, hole, seed, length }];
}

function cutStroke(shape: Extract<TornShape, { kind: "stroke" }>, seed: string, { roughness, grain }: Settings): Loop[] {
  const { width, taper = false, smooth = false, closed = false, hole = false } = shape;
  const given = toXY(shape.points);
  if (given.length < 2) return [];
  const { samples, length } = resample(smooth ? spline(given, closed) : given, closed, STEP * grain);
  if (samples.length < 2) return [];
  const ns = normals(samples, closed);
  const next = createRandom(seed).next;
  const [left, right] = [1, -1].map((side) => {
    const big = noise(next, length, 14 * grain, closed);
    const small = noise(next, length, 4.2 * grain, closed);
    return samples.map(({ x, y, s }, i): Edge => {
      let half = width / 2;
      if (taper && !closed) {
        // (1 - t) ^ 0.75 from square roots, which every engine rounds the same way.
        const t = Math.max(0, 1 - s / length);
        half = Math.max(0.7 * grain, half * Math.sqrt(t) * Math.sqrt(Math.sqrt(t)) + 0.5 * grain);
      }
      let h = half * (1 + big(s) * 0.3 * roughness) + small(s) * Math.min(grain, half * 0.3) * roughness;
      const nick = next() < 0.045;
      if (nick && roughness > 0) h *= 0.55;
      const nx = ns[i][0] * side;
      const ny = ns[i][1] * side;
      return { x: x + nx * h, y: y + ny * h, nx, ny, s };
    });
  });
  if (closed) {
    const [outer, inner] = Math.abs(area(left)) > Math.abs(area(right)) ? [left, right] : [right, left];
    return [
      { edge: outer, hole, seed: `${seed}o`, length },
      { edge: inner, hole: !hole, seed: `${seed}i`, length },
    ];
  }
  // Blunt ends: one off-center point past each end; a tapering stroke keeps a plain tip.
  const cap = (end: number, before: number): Edge => {
    const a = samples[end];
    const b = samples[before];
    const d = Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y)) || 1;
    const dx = (a.x - b.x) / d;
    const dy = (a.y - b.y) / d;
    const tip = taper && end !== 0;
    const reach = tip ? 1.5 * grain : width * 0.22 * (0.3 + next());
    const skew = tip ? 0 : (next() - 0.5) * width * 0.35;
    return { x: a.x + dx * reach - dy * skew, y: a.y + dy * reach + dx * skew, nx: dx, ny: dy, s: a.s };
  };
  const n = samples.length;
  const far = cap(n - 1, n - 2);
  return [{ edge: [...left, far, ...right.reverse(), cap(0, 1)], hole, seed, length }];
}

function settings({ seed = 1, boil = 1, roughness = 1, grain = 1 }: TornOptions): Settings {
  return { seed, boil: Math.min(1, Math.max(0, boil)), roughness: Math.max(0, roughness), grain: grain > 0 ? grain : 1 };
}

function cut(shapes: readonly TornShape[], options: Settings): Loop[] {
  return shapes.flatMap((shape, i) => {
    const key = `${options.seed}:${i}`;
    if (shape.kind === "stroke") return cutStroke(shape, key, options);
    const given = toXY(shape.points);
    const points = shape.kind === "curve" ? spline(given, true) : shape.kind === "bezier" ? cubics(given) : given;
    return cutArea(points, shape.hole ?? false, key, options);
  });
}

/** Two decimals, and never `-0`, so server and client print the same text. */
function print(value: number): number {
  return Math.round(value * 100) / 100 || 0;
}

/**
 * Three trembling copies of the loops. Outlines wind one way and holes the other, so overlapping
 * outlines merge and holes are cut out.
 */
function boilLoops(loops: Loop[], { boil, grain }: Settings): TornPaths {
  const variant = (v: number) =>
    loops
      .map(({ edge, hole, seed, length }) => {
        const tremble = noise(createRandom(`${seed}:v${v}`).next, length, 8 * grain, true);
        const points = edge.map((p) => {
          const d = tremble(p.s) * 1.15 * boil * grain;
          return `${print(p.x + p.nx * d)} ${print(p.y + p.ny * d)}`;
        });
        if (area(edge) < 0 !== hole) points.reverse();
        return `M${points.join(" ")}Z`;
      })
      .join("");
  return [variant(0), variant(1), variant(2)];
}

/**
 * Tears a drawing out of paper and returns its three boil variants. All shapes go into one path,
 * so give each color (or each moving part) its own call. A hole only cuts where a single outline
 * covers it; where two outlines overlap under it, it stays filled.
 *
 * @example
 * const hand = tornPaths(
 *   [
 *     { kind: "curve", points: [70, 120, 100, 104, 132, 120, 122, 176, 80, 176] },
 *     { kind: "stroke", points: [100, 116, 98, 40], width: 18 },
 *   ],
 *   { seed: "hand" },
 * );
 */
export function tornPaths(shapes: readonly TornShape[], options: TornOptions = {}): TornPaths {
  const resolved = settings(options);
  return boilLoops(cut(shapes, resolved), resolved);
}

/**
 * The one drawn in-between of a fast move: the same torn drawing, pulled out behind itself in
 * ragged streaks. `dx`, `dy` point the way the shape is travelling and their length is the drag.
 * Show it for a single frame, with the same seed as the resting shape.
 *
 * @example
 * // The block shoots in from the left.
 * const smeared = smearPaths(blockShapes, { dx: 40, dy: 0 }, { seed: "block" });
 */
export function smearPaths(shapes: readonly TornShape[], smear: TornSmear, options: TornOptions = {}): TornPaths {
  const resolved = settings(options);
  const loops = cut(shapes, resolved);
  const length = Math.sqrt(smear.dx * smear.dx + smear.dy * smear.dy);
  if (!length || !loops.length) return boilLoops(loops, resolved);
  const ux = smear.dx / length;
  const uy = smear.dy / length;
  let back = Infinity;
  let front = -Infinity;
  for (const { edge } of loops) {
    for (const p of edge) {
      const along = p.x * ux + p.y * uy;
      back = Math.min(back, along);
      front = Math.max(front, along);
    }
  }
  const extent = front - back || 1;
  const spacing = 6 * resolved.grain;
  const base = hashSeed(`${resolved.seed}:smear`);
  const knot = (i: number) => mulberry32((base + Math.imul(i, 0x9e3779b9)) >>> 0)();
  // How far each lane across the movement drags: long and short streaks side by side.
  const streak = (across: number) => {
    const x = across / spacing;
    const i = Math.floor(x);
    const k = knot(i) + (knot(i + 1) - knot(i)) * (x - i);
    return 0.2 + k * k * 1.3;
  };
  const dragged = loops.map((loop) => ({
    ...loop,
    edge: loop.edge.map((p): Edge => {
      // 0 at the front of the drawing, 1 at its back. The shift only grows backwards, so the
      // outline never folds over itself and holes stretch along with it.
      const behind = (front - (p.x * ux + p.y * uy)) / extent;
      const shift = length * (0.15 - behind * behind * streak(p.y * ux - p.x * uy));
      return { ...p, x: p.x + ux * shift, y: p.y + uy * shift };
    }),
  }));
  return boilLoops(dragged, resolved);
}

/* ───────────────────────── the shared clock ───────────────────────── */

/** Frames per second of the paper world. */
export const BOIL_FPS = 8;

/** Called on every frame with a count that only grows; `tick % 3` picks the boil variant. */
export type BoilListener = (tick: number) => void;

const subscribers = new Set<{ listener: BoilListener }>();
let timer: number | undefined;
let tick = 0;
let motion: MediaQueryList | undefined;

function advance() {
  tick++;
  for (const { listener } of subscribers) listener(tick);
}

/** Runs the one timer only while someone listens, the tab shows and motion is welcome. */
function sync() {
  const run = subscribers.size > 0 && !document.hidden && !motion?.matches;
  if (run && timer === undefined) timer = window.setInterval(advance, 1000 / BOIL_FPS);
  else if (!run && timer !== undefined) {
    window.clearInterval(timer);
    timer = undefined;
  }
}

/**
 * Joins the page's single 8 fps clock and returns the function that leaves it. The clock starts
 * with the first subscriber and stops with the last; it rests in hidden tabs and does not tick
 * under `prefers-reduced-motion`, so draw your still frame before subscribing. Unsubscribe while
 * your drawing is offscreen. Call it from an effect; on the server it does nothing.
 *
 * @example
 * useEffect(() => subscribeBoil((tick) => path.setAttribute("d", paths[tick % 3])), [paths]);
 */
export function subscribeBoil(listener: BoilListener): () => void {
  if (typeof window === "undefined") return () => {};
  const subscriber = { listener };
  if (!subscribers.size) {
    motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    motion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
  }
  subscribers.add(subscriber);
  sync();
  return () => {
    if (!subscribers.delete(subscriber)) return;
    if (!subscribers.size) {
      motion?.removeEventListener("change", sync);
      motion = undefined;
      document.removeEventListener("visibilitychange", sync);
    }
    sync();
  };
}
