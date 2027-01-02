/**
 * Where the strands run. "fan" grows them from one root, with the distance from the root as
 * time; "rows" lays the same data flat. Also hit testing and tag placement. No DOM.
 */

import { valueAt, type StrandData } from "@/lib/outlier-strands/data";
import { createRandom } from "@/lib/random";

export interface Strand {
  /** Index into `StrandData.items`. */
  item: number;
  alert: boolean;
  /** Sample points in CSS px, their arc length from the start and their moment. */
  xs: Float32Array;
  ys: Float32Array;
  arcs: Float32Array;
  times: Float32Array;
  length: number;
  /** Order in which the strands grow. */
  rank: number;
}

export interface StrandLayout {
  mode: "fan" | "rows";
  width: number;
  height: number;
  /** Left edge of the plot, right of the time scale or the names. */
  left: number;
  /** Fan: the root and the radii of the latest period. Rows: unused radii are the plot width and row height. */
  root: { x: number; y: number };
  rx: number;
  ry: number;
  /** In the order the arrow keys visit them: left to right, or top to bottom. */
  strands: Strand[];
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LayoutOptions {
  width: number;
  height: number;
  /** Space kept for the time scale (fan) or the names (rows). */
  left: number;
  /** Space kept for the score tags at the end of the rows. */
  right: number;
  /** Space kept under the plot. */
  bottom: number;
  /** Rows layout: how many rows fit. */
  rows: number;
  /** Bends the drifting strand back from this moment on, 0 to 1. Undefined leaves it as it is. */
  recoverFrom?: number;
}

const SAMPLES = 72;
/** How far from the root the first period sits, as a share of the radius. */
export const ROOT_GAP = 0.035;
/** Where the drifting strand stops in the fan, before the others do; recovered, it gets further. */
const EARLY_END = 0.8;
const RECOVERED_END = 0.94;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (p: number) => {
  const c = clamp01(p);
  return c * c * (3 - 2 * c);
};

/**
 * How far the drifting strand has turned away at a moment, 0 to 1 of its own worst. After a
 * recovery it comes back by the share `back`.
 */
function driftOf(data: StrandData, recoverFrom: number | undefined, back: number): (t: number) => number {
  const item = data.items[data.outlier];
  if (!item) return () => 0;
  const fall = (t: number) => {
    const d = item.values[0] - valueAt(item, t);
    return Number.isFinite(d) ? d : 0;
  };
  let worst = 0;
  for (let k = 0; k <= 40; k++) worst = Math.max(worst, fall(k / 40));
  // A rise above the first value is no drift at all.
  const base = (t: number) => (worst > 0 ? Math.max(0, fall(Math.min(1, t))) / worst : 0);
  if (recoverFrom === undefined) return base;
  return (t) => (t <= recoverFrom ? base(t) : base(recoverFrom) * (1 - back * smooth((t - recoverFrom) / 0.3)));
}

function sample(item: number, alert: boolean, rank: number, end: number, point: (t: number) => readonly [number, number]): Strand {
  const xs = new Float32Array(SAMPLES);
  const ys = new Float32Array(SAMPLES);
  const arcs = new Float32Array(SAMPLES);
  const times = new Float32Array(SAMPLES);
  for (let k = 0; k < SAMPLES; k++) {
    const t = (k / (SAMPLES - 1)) * end;
    const [x, y] = point(t);
    times[k] = t;
    xs[k] = x;
    ys[k] = y;
    if (k) arcs[k] = arcs[k - 1] + Math.hypot(x - xs[k - 1], y - ys[k - 1]);
  }
  return { item, alert, xs, ys, arcs, times, length: arcs[SAMPLES - 1], rank };
}

export function fanLayout(data: StrandData, options: LayoutOptions): StrandLayout {
  const { width, height, left, bottom, recoverFrom } = options;
  const root = { x: left + (width - left) / 2, y: height - bottom };
  const rx = ((width - left) / 2) * 1.04;
  const ry = root.y * 0.97;
  const count = data.items.length;
  // In the fan it only has to rejoin the flow; swinging all the way home would cross everyone.
  const drift = driftOf(data, recoverFrom, 0.45);
  const random = createRandom("outlier-strand-fan");

  // Slots across the fan. The drifting strand takes one just left of upright.
  const reach = Math.min(1.72, 0.2 * count);
  const slot = count > 1 ? (reach * 2) / count : 0;
  const slots = Array.from({ length: count }, (_, i) => (count > 1 ? -reach + slot * (i + 0.5) : 0));
  const angles = new Array<number>(count).fill(0);
  if (data.outlier >= 0) {
    let best = 0;
    for (let i = 1; i < slots.length; i++) if (Math.abs(slots[i] + 0.12) < Math.abs(slots[best] + 0.12)) best = i;
    angles[data.outlier] = count > 1 ? slots[best] : -0.12;
    slots.splice(best, 1);
  }
  // Seeded shuffle, so that neighbors in the data are not neighbors in the picture.
  for (let i = slots.length - 1; i > 0; i--) {
    const j = random.int(0, i);
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }
  let next = 0;
  for (let i = 0; i < count; i++) if (i !== data.outlier) angles[i] = slots[next++] + random.range(-0.38, 0.38) * slot;

  const order = angles.map((_, i) => i).sort((a, b) => angles[a] - angles[b]);
  const strands = order.map((i, position) => {
    const alert = i === data.outlier;
    const angle = angles[i];
    // No two threads grow quite alike: how much each one rises, and how far it wanders.
    const rise = alert ? 0.32 : random.range(0.2, 0.44);
    const wobble = alert ? 0 : random.range(-0.09, 0.09);
    const item = data.items[i];
    const side = angle < 0 ? -1 : 1;
    const end = alert ? (recoverFrom === undefined ? EARLY_END : RECOVERED_END) : 1.08;
    return sample(i, alert, alert ? count : position, end, (t) => {
      const fall = item.values[0] - valueAt(item, t);
      const bend = alert ? drift(t) ** 1.2 * 0.74 : side * ((Number.isFinite(fall) ? fall : 0) / data.span) * 0.16;
      const a = angle * (1 + rise * (0.53 - Math.min(1, t))) + wobble * Math.sin(Math.PI * Math.min(1, t)) + bend;
      const r = ROOT_GAP + (1 - ROOT_GAP) * t;
      return [root.x + Math.sin(a) * rx * r, root.y - Math.cos(a) * ry * r];
    });
  });
  return { mode: "fan", width, height, left, root, rx, ry, strands };
}

export function rowsLayout(data: StrandData, options: LayoutOptions): StrandLayout {
  const { width, height, left, right, bottom, recoverFrom } = options;
  const top = 14;
  const others = data.items.map((_, i) => i).filter((i) => i !== data.outlier);
  const shown = Math.max(0, Math.min(options.rows - (data.outlier >= 0 ? 1 : 0), others.length));
  const order = others.slice(0, shown);
  // Upper part of the stack, so there are rows for it to sink through.
  if (data.outlier >= 0) order.splice(Math.round(order.length * 0.28), 0, data.outlier);
  const count = Math.max(1, order.length);
  const row = (height - top - bottom) / count;
  const plot = Math.max(1, width - left - right);
  const drift = driftOf(data, recoverFrom, 1);
  const random = createRandom("outlier-strand-rows");

  const strands = order.map((i, position) => {
    const alert = i === data.outlier;
    const base = top + (position + 0.5) * row;
    const arch = random.range(1.5, 4.5);
    const phase = random.range(-0.4, 0.4);
    const sink = Math.min(row * 6, Math.max(0, height - bottom - base - 2));
    const item = data.items[i];
    return sample(i, alert, alert ? count : position, 1, (t) => {
      const fall = item.values[0] - valueAt(item, t);
      const move = alert ? drift(t) * sink : ((Number.isFinite(fall) ? fall : 0) / data.span) * Math.min(6, row * 0.4);
      return [left + t * plot, base - Math.sin(Math.PI * (t * 0.9 + 0.05 + phase * 0.2)) * arch + move];
    });
  });
  return { mode: "rows", width, height, left, root: { x: left, y: height - bottom }, rx: plot, ry: row, strands };
}

/** The point and moment at a distance along a strand. */
export function pointAt(strand: Strand, arc: number): { x: number; y: number; t: number } {
  const { arcs, xs, ys, times } = strand;
  let lo = 0;
  let hi = arcs.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (arcs[mid] <= arc) lo = mid;
    else hi = mid;
  }
  const p = clamp01((arc - arcs[lo]) / (arcs[hi] - arcs[lo] || 1));
  return { x: xs[lo] + (xs[hi] - xs[lo]) * p, y: ys[lo] + (ys[hi] - ys[lo]) * p, t: times[lo] + (times[hi] - times[lo]) * p };
}

/** The distance along a strand at which it reaches a moment. */
export function arcAt(strand: Strand, t: number): number {
  const { arcs, times } = strand;
  const end = times[times.length - 1] || 1;
  const x = clamp01(t / end) * (times.length - 1);
  const i = Math.min(Math.floor(x), times.length - 2);
  return arcs[i] + (arcs[i + 1] - arcs[i]) * (x - i);
}

/** The moment, 0 to 1, under a point of the plot. */
export function timeAt(layout: StrandLayout, x: number, y: number): number {
  if (layout.mode === "rows") return clamp01((x - layout.left) / layout.rx);
  const r = Math.hypot((x - layout.root.x) / (layout.rx || 1), (y - layout.root.y) / (layout.ry || 1));
  return clamp01((r - ROOT_GAP) / (1 - ROOT_GAP));
}

/** Index in `layout.strands` of the strand nearest a point, or -1 if none is within `reach`. */
export function nearestStrand(layout: StrandLayout, x: number, y: number, reach: number): number {
  let best = -1;
  let near = reach * reach;
  layout.strands.forEach((strand, s) => {
    for (let k = 1; k < strand.xs.length; k++) {
      // The knot at the root belongs to no one.
      if (layout.mode === "fan" && strand.times[k] < 0.08) continue;
      const ax = strand.xs[k - 1];
      const ay = strand.ys[k - 1];
      const dx = strand.xs[k] - ax;
      const dy = strand.ys[k] - ay;
      const p = clamp01(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1));
      const d = (x - ax - dx * p) ** 2 + (y - ay - dy * p) ** 2;
      if (d < near) {
        near = d;
        best = s;
      }
    }
  });
  return best;
}

export const overlaps = (a: Rect, b: Rect, pad = 0) => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;

/**
 * A place for a score tag beside some of the fan's strands. No two tags touch each other or a
 * blocked box; a strand with no free place simply goes without.
 */
export function placeFanTags(layout: StrandLayout, size: { w: number; h: number }, blocked: readonly Rect[], limit: number): Map<number, Rect> {
  const placed = new Map<number, Rect>();
  const random = createRandom("outlier-strand-tags");
  const order = layout.strands.map((_, i) => i).filter((i) => !layout.strands[i].alert);
  for (let i = order.length - 1; i > 0; i--) {
    const j = random.int(0, i);
    [order[i], order[j]] = [order[j], order[i]];
  }
  const taken = [...blocked];
  for (const s of order) {
    if (placed.size >= limit) break;
    const strand = layout.strands[s];
    const start = random.range(0.3, 0.86);
    for (let attempt = 0; attempt < 10; attempt++) {
      const t = 0.3 + ((start - 0.3 + attempt * 0.173) % 0.6);
      const at = pointAt(strand, arcAt(strand, t));
      const side = (at.x < layout.root.x ? -1 : 1) * (attempt % 2 ? -1 : 1);
      const rect = { x: at.x + (side < 0 ? -size.w - 5 : 5), y: at.y - size.h / 2, w: size.w, h: size.h };
      if (rect.x < layout.left + 2 || rect.x + rect.w > layout.width - 4 || rect.y < 4 || rect.y + rect.h > layout.root.y - 12) continue;
      if (taken.some((other) => overlaps(rect, other, 10))) continue;
      taken.push(rect);
      placed.set(s, rect);
      break;
    }
  }
  return placed;
}
