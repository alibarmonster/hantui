/**
 * Thick wax-crayon flower parts. Petals, leaves, stems and ribbons are a flat base with a rough
 * edge, covered in short waxy strokes of a few colors that leave gaps where the base shows. Each
 * part is rendered once to its own canvas, so animation only moves finished pictures. Seeded:
 * the same spec always draws the same part.
 *
 * Cost per part: about 12 fills (base, one per color and layer, pinholes), more for a striped
 * cord. Wax strokes are reported as `part.strokes`: about 100 to 140 for most petals, leaves and
 * stems, about 500 for a 260 × 600 petal, never much above {@link CRAYON_MAX_STROKES}.
 *
 * @example
 * const queue = renderCrayonQueue(
 *   [{ kind: "petal", length: 120, width: 46, seed: 1, paint: { base: "#e8561c", strokes: ["#f98a1f", "#c22f1f", "#2b2a55"] } }],
 *   { dpr: window.devicePixelRatio, onDone: (parts) => parts[0]?.draw(ctx, 200, 300, 0.4, 1) },
 * );
 * // on unmount
 * queue.dispose();
 */

import { createRandom, type Random } from "@/lib/random";

/** The part of a 2D context this module uses; a real one fits, and so does a recording stub. */
export interface CrayonContext {
  fillStyle: string | CanvasGradient | CanvasPattern;
  globalAlpha: number;
  globalCompositeOperation: GlobalCompositeOperation;
  save(): void;
  restore(): void;
  translate(x: number, y: number): void;
  rotate(angle: number): void;
  scale(x: number, y: number): void;
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  closePath(): void;
  fill(): void;
  clip(): void;
  drawImage(image: CanvasImageSource, x: number, y: number, width: number, height: number): void;
}

/** A canvas a part is rendered into. */
export interface CrayonSurface {
  /** What `drawImage` receives. */
  image: CanvasImageSource;
  /** Its 2D context. */
  context: CrayonContext;
  /** Gives the pixel memory back. */
  release?(): void;
}

/** The colors of a part: the flat ground and the wax laid over it, the main one first. */
export interface CrayonPaint {
  /** Flat color under the strokes, showing through their gaps. */
  base: string;
  /** One to five wax colors. The first covers most; the last is used most sparingly. */
  strokes: readonly string[];
}

interface CrayonCommon {
  /** Base and wax colors. */
  paint: CrayonPaint;
  /** The same seed always draws the same part. @default 1 */
  seed?: string | number;
  /** Thickness of the crayon in CSS pixels. Chosen from the part's size when left out. */
  wax?: number;
}

/** What to draw. Petals and leaves grow upwards from their pivot. */
export type CrayonSpec =
  | (CrayonCommon & {
      /** One petal. */
      kind: "petal";
      /** From pivot to tip, in CSS pixels. */
      length: number;
      /** Widest point. */
      width: number;
      /** Tip and belly. @default "pointed" */
      shape?: "pointed" | "round" | "fan";
      /** Sideways lean of the tip as a share of the length. @default 0 */
      bend?: number;
    })
  | (CrayonCommon & {
      /** A leaf: strokes fan out from a middle vein. */
      kind: "leaf";
      /** From pivot to tip, in CSS pixels. */
      length: number;
      /** Widest point. */
      width: number;
      /** Sideways lean of the tip as a share of the length. @default 0 */
      bend?: number;
      /** Color of the vein. @default the last wax color */
      vein?: string;
    })
  | (CrayonCommon & {
      /** A stem or branch along a line. */
      kind: "stem";
      /** `x0, y0, x1, y1, …` from the pivot, which is the first point. */
      points: readonly number[];
      /** Thickness at the pivot. */
      width: number;
      /** Thickness at the far end, as a share of `width`. @default 0.6 */
      taper?: number;
    })
  | (CrayonCommon & {
      /** A flat ribbon or cord along a line. */
      kind: "ribbon";
      /** `x0, y0, x1, y1, …` from the pivot, which is the first point. */
      points: readonly number[];
      /** Widest thickness. */
      width: number;
      /** How often it turns edge-on along its length. @default 0 */
      twist?: number;
      /** Length of each color band for a striped cord; 0 for none. @default 0 */
      stripe?: number;
    });

/** A finished part. All sizes are CSS pixels. */
export interface CrayonPart {
  /** Width of the picture. */
  readonly width: number;
  /** Height of the picture. */
  readonly height: number;
  /** The point inside the picture that `draw` places and turns around. */
  readonly pivot: { readonly x: number; readonly y: number };
  /** Wax strokes laid down, a measure of what it cost to render. */
  readonly strokes: number;
  /** Stamps the part with its pivot at `x`, `y`, turned by `rotation` radians and resized by `scale`. */
  draw(ctx: CrayonContext, x: number, y: number, rotation?: number, scale?: number): void;
  /** Frees the canvas. `draw` does nothing afterwards. */
  dispose(): void;
}

/** How parts are rendered. */
export interface CrayonRenderOptions {
  /** Device pixel ratio, capped at {@link CRAYON_MAX_DPR}. @default 1 */
  dpr?: number;
  /** Makes the canvas for a part. Defaults to `OffscreenCanvas`, or a detached `<canvas>`. */
  createSurface?: (width: number, height: number) => CrayonSurface | null;
}

/** Options of {@link renderCrayonQueue}. */
export interface CrayonQueueOptions extends CrayonRenderOptions {
  /** Most parts rendered in one idle slot. @default 4 */
  batchSize?: number;
  /** Called as each part is ready, with its index in the specs. */
  onPart?: (part: CrayonPart, index: number) => void;
  /** Called once, when every spec has been rendered. */
  onDone?: (parts: readonly (CrayonPart | null)[]) => void;
}

/** A running batch of renders. */
export interface CrayonQueue {
  /** Parts in the order of the specs; `null` while pending or if no canvas was available. */
  readonly parts: readonly (CrayonPart | null)[];
  /** Stops rendering. Finished parts stay usable. */
  cancel(): void;
  /** Stops rendering and frees every finished part. */
  dispose(): void;
}

/** Parts are never rendered finer than this. */
export const CRAYON_MAX_DPR = 2;
/** Upper bound of wax strokes in one part. */
export const CRAYON_MAX_STROKES = 520;

type XY = [number, number];
/** A wax stroke: middle, unit direction, length and width. */
type Mark = { x: number; y: number; dx: number; dy: number; length: number; width: number };
/** A point inside a part at `u` (0 pivot, 1 end) and `v` (-1 left edge, 1 right edge). */
type Surface = (u: number, v: number) => XY;
type Body = {
  at: Surface;
  length: number;
  width: number;
  wax: number;
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function unit(x: number, y: number): XY {
  const d = Math.sqrt(x * x + y * y) || 1;
  return [x / d, y / d];
}

/** Direction of growth at `u`, `v`: the way strokes run. */
function along(at: Surface, u: number, v: number): XY {
  const [ax, ay] = at(Math.max(0, u - 0.04), v);
  const [bx, by] = at(Math.min(1, u + 0.04), v);
  return unit(bx - ax, by - ay);
}

/* ───────────────────────── shapes ───────────────────────── */

/** Half width along a blade, 0 to 1, from pivot to tip. */
function profile(shape: "pointed" | "round" | "fan", u: number): number {
  if (shape === "round") {
    return u < 0.62 ? 0.12 + 0.88 * Math.sin((u / 0.62) * (Math.PI / 2)) : Math.sqrt(Math.max(0, 1 - ((u - 0.62) / 0.38) ** 2));
  }
  if (shape === "fan") {
    return u < 0.76 ? 0.1 + 0.9 * (u / 0.76) ** 0.9 : Math.sqrt(Math.max(0, 1 - ((u - 0.76) / 0.24) ** 2)) * 0.96 + 0.04;
  }
  return Math.max(0, Math.sin(Math.PI * Math.min(1, u ** 0.78 * 0.97 + 0.03)) ** 0.8);
}

function blade(length: number, width: number, bend: number, shape: "pointed" | "round" | "fan"): Surface {
  return (u, v) => [bend * length * u * u + (v * width * profile(shape, clamp(u, 0, 1))) / 2, -u * length];
}

/** A line through the points (Catmull-Rom), read by distance, with the pivot at its first point. */
function spine(flat: readonly number[]) {
  const raw: XY[] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) raw.push([flat[i] - flat[0], flat[i + 1] - flat[1]]);
  if (raw.length < 2) raw.splice(0, raw.length, [0, 0], [0, -1]);
  const line: XY[] = [];
  const n = raw.length;
  for (let i = 0; i < n - 1; i++) {
    const [p0, p1, p2, p3] = [raw[Math.max(i - 1, 0)], raw[i], raw[i + 1], raw[Math.min(i + 2, n - 1)]];
    for (let k = 0; k < 10; k++) {
      const t = k / 10;
      const axis = (j: 0 | 1) =>
        0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t * t * t);
      line.push([axis(0), axis(1)]);
    }
  }
  line.push(raw[n - 1]);
  const distance = [0];
  for (let i = 1; i < line.length; i++) {
    distance.push(distance[i - 1] + Math.sqrt((line[i][0] - line[i - 1][0]) ** 2 + (line[i][1] - line[i - 1][1]) ** 2));
  }
  const length = distance[distance.length - 1] || 1;
  const read = (u: number): { x: number; y: number; nx: number; ny: number } => {
    const target = clamp(u, 0, 1) * length;
    let i = 1;
    while (i < line.length - 1 && distance[i] < target) i++;
    const t = (target - distance[i - 1]) / (distance[i] - distance[i - 1] || 1);
    const [ax, ay] = line[i - 1];
    const [bx, by] = line[i];
    const [tx, ty] = unit(bx - ax, by - ay);
    return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t, nx: -ty, ny: tx };
  };
  return { read, length };
}

function band(flat: readonly number[], half: (u: number) => number) {
  const { read, length } = spine(flat);
  const at: Surface = (u, v) => {
    const p = read(u);
    const h = half(clamp(u, 0, 1)) * v;
    return [p.x + p.nx * h, p.y + p.ny * h];
  };
  return { at, length };
}

function bodyOf(spec: CrayonSpec): Body {
  if (spec.kind === "petal" || spec.kind === "leaf") {
    const { length, width, bend = 0 } = spec;
    const shape = spec.kind === "petal" ? (spec.shape ?? "pointed") : "pointed";
    return { at: blade(length, width, bend, shape), length, width, wax: spec.wax ?? clamp(Math.min(width, length) / 9, 2.4, 11) };
  }
  const { width } = spec;
  const half =
    spec.kind === "stem"
      ? (u: number) => (width / 2) * (1 - u * (1 - (spec.taper ?? 0.6)))
      : (u: number) => (width / 2) * (spec.twist ? 0.3 + 0.7 * Math.abs(Math.cos(u * spec.twist * Math.PI)) : 1);
  return { ...band(spec.points, half), width, wax: spec.wax ?? clamp(width / 3, 2, 8) };
}

/** The base outline, pushed in and out so no edge is clean. */
function outline(body: Body, random: Random): XY[] {
  const { at, length, wax, width } = body;
  const step = Math.max(2.5, wax * 0.8);
  const rough = Math.min(wax * 0.42, width * 0.09);
  const count = Math.max(8, Math.ceil(length / step));
  const sides = [-1, 1].map((v) =>
    Array.from({ length: count + 1 }, (_, i): XY => {
      const u = i / count;
      const [x, y] = at(u, v);
      const [dx, dy] = along(at, u, v);
      const push = random.range(-1, 1) * rough;
      return [x - dy * push + dx * push * 0.4, y + dx * push + dy * push * 0.4];
    }),
  );
  // Broken ends, so a stem or ribbon is torn off rather than ruled.
  const cap = (u: number, way: number, order: number[]) =>
    order.map((v): XY => {
      const [x, y] = at(u, v);
      const [dx, dy] = along(at, u, v);
      const push = way * random.range(-0.4, 1.2) * rough;
      return [x + dx * push, y + dy * push];
    });
  return [...sides[0], ...cap(1, 1, [-0.4, 0.3]), ...sides[1].reverse(), ...cap(0, -1, [0.4, -0.3])];
}

/* ───────────────────────── strokes ───────────────────────── */

/** Adds one ragged stroke to the current path: blunt, uneven sides and a broken tip at each end. */
function addMark(ctx: CrayonContext, mark: Mark, random: Random) {
  const { x, y, dx, dy, length, width } = mark;
  const point = (t: number, s: number): XY => [x + dx * t * length - dy * s * width, y + dy * t * length + dx * s * width];
  const side = () => random.range(0.32, 0.62);
  const points = [
    point(-0.5, -side() * 0.6),
    point(-0.22, -side()),
    point(0.18, -side()),
    point(0.45, -side() * 0.7),
    point(random.range(0.46, 0.62), random.range(-0.25, 0.25)),
    point(0.42, side() * 0.7),
    point(0.12, side()),
    point(-0.26, side()),
    point(-0.47, side() * 0.6),
    point(random.range(-0.62, -0.46), random.range(-0.25, 0.25)),
  ];
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
}

/** Fills all marks of one color as a single path. */
function lay(ctx: CrayonContext, color: string, marks: Mark[], random: Random) {
  if (!marks.length) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (const mark of marks) addMark(ctx, mark, random);
  ctx.fill();
}

/** Which color a lane takes: the first is common, the later ones rarer. */
function pickColor(random: Random, count: number): number {
  return Math.min(count - 1, Math.floor(random.next() ** 1.5 * count));
}

type Coat = {
  /** Color index to marks. */
  marks: Mark[][];
  total: number;
};

/**
 * A jittered grid of strokes over the body. Lanes keep their color for a few strokes, which
 * gives the streaks of a hand going back and forth.
 */
function coat(spec: CrayonSpec, body: Body, random: Random, share: number, thin: number, budget: number): Coat {
  const { at, length, width, wax } = body;
  const colors = Math.max(1, spec.paint.strokes.length);
  const stripe = spec.kind === "ribbon" ? (spec.stripe ?? 0) : 0;
  // Short strokes on a striped cord, so the bands stay crisp.
  const long = stripe ? Math.min(wax * 2, stripe * 0.5) : wax * (spec.kind === "stem" ? 3.2 : 4.2);
  let lanes = Math.max(2, Math.round(width / (wax * 1.05)));
  let rows = Math.max(2, Math.ceil(length / (long * 0.78)));
  const wanted = lanes * rows * share;
  const fit = wanted > budget ? Math.sqrt(budget / wanted) : 1;
  lanes = Math.max(1, Math.round(lanes * fit));
  rows = Math.max(1, Math.round(rows * fit));
  const marks: Mark[][] = Array.from({ length: colors }, () => []);
  let total = 0;
  for (let lane = 0; lane < lanes; lane++) {
    let color = pickColor(random, colors);
    const shift = random.next();
    for (let row = 0; row <= rows; row++) {
      if (random.chance(0.32)) color = pickColor(random, colors);
      if (!random.chance(share) || total >= budget) continue;
      const u = clamp((row + shift - 0.5 + random.range(-0.2, 0.2)) / rows, 0.01, 0.98);
      let v = ((lane + random.range(0.15, 0.85)) / lanes) * 2 - 1;
      let [dx, dy] = along(at, u, v);
      let paint = color;
      if (spec.kind === "leaf") {
        // Out from the vein and towards the tip, one tone per side.
        v = clamp(v, -0.9, 0.9);
        const out = v < 0 ? -1 : 1;
        [dx, dy] = unit(dx * 0.72 - dy * 0.7 * out, dy * 0.72 + dx * 0.7 * out);
        paint = out > 0 && colors > 1 ? (color + 1) % colors : color;
      }
      if (stripe) paint = Math.floor((u * length) / stripe) % colors;
      const tilt = random.range(-0.16, 0.16);
      [dx, dy] = unit(dx - dy * tilt, dy + dx * tilt);
      const [x, y] = at(u, v);
      marks[paint].push({ x, y, dx, dy, length: long * random.range(0.65, 1.3) * thin, width: wax * random.range(0.8, 1.25) * thin });
      total++;
    }
  }
  return { marks, total };
}

/** The flat color bands of a striped cord, under its strokes. */
function bands(ctx: CrayonContext, body: Body, stripe: number, colors: readonly string[]) {
  const count = Math.min(200, Math.ceil(body.length / stripe));
  for (let i = 0; i < count; i++) {
    const from = (i * stripe) / body.length;
    const to = Math.min(1, ((i + 1) * stripe) / body.length);
    const us = [0, 0.25, 0.5, 0.75, 1].map((t) => from + (to - from) * t);
    const points = [...us.map((u) => body.at(u, -1.3)), ...us.reverse().map((u) => body.at(u, 1.3))];
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let k = 1; k < points.length; k++) ctx.lineTo(points[k][0], points[k][1]);
    ctx.closePath();
    ctx.fill();
  }
}

/** Short strokes and pinholes around and inside the part, for the edge and the grain. */
function scatter(body: Body, random: Random, count: number, spread: [number, number], length: number, width: number): Mark[] {
  return Array.from({ length: count }, () => {
    const u = random.range(0.03, 0.98);
    const side = random.chance(0.5) ? 1 : -1;
    const v = side * random.range(spread[0], spread[1]);
    const [x, y] = body.at(u, v);
    const [dx, dy] = along(body.at, u, clamp(v, -1, 1));
    return { x, y, dx, dy, length: body.wax * length * random.range(0.6, 1.4), width: body.wax * width * random.range(0.6, 1.4) };
  });
}

function paintPart(ctx: CrayonContext, spec: CrayonSpec, body: Body, edge: XY[], random: Random): number {
  const { base, strokes } = spec.paint;
  const wax = strokes.length ? strokes : [base];
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(edge[0][0], edge[0][1]);
    for (let i = 1; i < edge.length; i++) ctx.lineTo(edge[i][0], edge[i][1]);
    ctx.closePath();
  };

  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = base;
  path();
  ctx.fill();

  // First coat stays inside the base; the gaps between lanes leave the base showing.
  ctx.save();
  path();
  ctx.clip();
  const stripe = spec.kind === "ribbon" ? (spec.stripe ?? 0) : 0;
  if (stripe > 0) bands(ctx, body, stripe, wax);
  const first = coat(spec, body, random, stripe ? 0.55 : 0.86, 1, CRAYON_MAX_STROKES * 0.7);
  ctx.globalAlpha = 0.96;
  first.marks.forEach((marks, i) => lay(ctx, wax[i] ?? base, marks, random));
  // Second coat: fewer, thinner and pressed harder, in the other colors.
  const second = coat(spec, body, random, 0.3, 0.72, CRAYON_MAX_STROKES * 0.2);
  ctx.globalAlpha = 0.9;
  // A striped cord keeps each stroke in its band's own color.
  second.marks.forEach((marks, i) => lay(ctx, wax[stripe ? i : (i + 1) % wax.length], marks, random));
  ctx.restore();

  // Wax dragged over the edge.
  const stray = Math.round(clamp((body.length / body.wax) * 0.9, 4, 36));
  ctx.globalAlpha = 1;
  lay(ctx, stripe ? base : wax[0], scatter(body, random, Math.ceil(stray / 2), [0.86, 1.06], 2.6, 0.62), random);
  lay(ctx, base, scatter(body, random, Math.floor(stray / 2), [0.9, 1.1], 2.2, 0.55), random);

  if (spec.kind === "leaf") {
    const count = Math.max(3, Math.ceil(body.length / (body.wax * 2.6)));
    const vein = Array.from({ length: count }, (_, i): Mark => {
      const u = ((i + 0.5) / count) * 0.86;
      const [x, y] = body.at(u, 0);
      const [dx, dy] = along(body.at, u, 0);
      return { x, y, dx, dy, length: body.wax * 3.4, width: body.wax * (1 - u * 0.6) };
    });
    lay(ctx, spec.vein ?? wax[wax.length - 1], vein, random);
  }

  // Paper tooth: slivers scratched right through, most of them near the edge.
  const holes = Math.round((first.total + second.total) * 0.24);
  ctx.globalCompositeOperation = "destination-out";
  lay(ctx, "#000", [...scatter(body, random, holes, [0.55, 1.05], 1.6, 0.22), ...scatter(body, random, Math.ceil(holes / 3), [0, 0.5], 1, 0.16)], random);
  ctx.globalCompositeOperation = "source-over";

  return first.total + second.total + stray;
}

/* ───────────────────────── rendering ───────────────────────── */

function defaultSurface(width: number, height: number): CrayonSurface | null {
  if (typeof OffscreenCanvas !== "undefined") {
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d");
    if (context) return { image: canvas, context, release: () => void (canvas.width = canvas.height = 0) };
  }
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  return context ? { image: canvas, context, release: () => void (canvas.width = canvas.height = 0) } : null;
}

/**
 * Draws one part now. Returns `null` when no canvas can be made (on the server, or out of
 * memory). For more than a couple of parts use {@link renderCrayonQueue}.
 *
 * @example
 * const leaf = renderCrayonPart(
 *   { kind: "leaf", length: 90, width: 44, seed: "l1", paint: { base: "#14705a", strokes: ["#1f8f6a", "#3aa89a"] } },
 *   { dpr: 2 },
 * );
 * leaf?.draw(ctx, x, y, -0.6);
 */
export function renderCrayonPart(spec: CrayonSpec, options: CrayonRenderOptions = {}): CrayonPart | null {
  const dpr = clamp(options.dpr || 1, 0.5, CRAYON_MAX_DPR);
  const random = createRandom(spec.seed ?? 1);
  const body = bodyOf(spec);
  const edge = outline(body, random);
  const margin = Math.ceil(body.wax * 2.5);
  let left = 0;
  let top = 0;
  let right = 0;
  let bottom = 0;
  for (const [x, y] of edge) {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  left = Math.floor(left - margin);
  top = Math.floor(top - margin);
  const pixelWidth = Math.max(1, Math.ceil((right + margin - left) * dpr));
  const pixelHeight = Math.max(1, Math.ceil((bottom + margin - top) * dpr));
  let surface = (options.createSurface ?? defaultSurface)(pixelWidth, pixelHeight);
  if (!surface) return null;
  const { context, image } = surface;
  context.setTransform(dpr, 0, 0, dpr, -left * dpr, -top * dpr);
  const strokes = paintPart(context, spec, body, edge, random);
  const width = pixelWidth / dpr;
  const height = pixelHeight / dpr;
  const pivot = { x: -left, y: -top };

  return {
    width,
    height,
    pivot,
    strokes,
    draw(ctx, x, y, rotation = 0, scale = 1) {
      if (!surface) return;
      ctx.save();
      ctx.translate(x, y);
      if (rotation) ctx.rotate(rotation);
      if (scale !== 1) ctx.scale(scale, scale);
      ctx.drawImage(image, -pivot.x, -pivot.y, width, height);
      ctx.restore();
    },
    dispose() {
      surface?.release?.();
      surface = null;
    },
  };
}

/** Runs `work` when the browser is idle, or after a frame where that cannot be known. */
function whenIdle(work: (timeLeft: () => number) => void): () => void {
  if (typeof requestIdleCallback === "function") {
    const id = requestIdleCallback((deadline) => work(() => deadline.timeRemaining()), { timeout: 250 });
    return () => cancelIdleCallback(id);
  }
  const id = setTimeout(() => {
    const start = Date.now();
    work(() => 8 - (Date.now() - start));
  }, 16);
  return () => clearTimeout(id);
}

/**
 * Renders many parts without blocking the page: a small batch in each idle slot, fewer if time
 * runs out. Put the specs in the order you want them to appear.
 *
 * @example
 * useEffect(() => {
 *   const queue = renderCrayonQueue(specs, { dpr: devicePixelRatio, onPart: () => requestDraw() });
 *   partsRef.current = queue.parts;
 *   return () => queue.dispose();
 * }, [specs]);
 */
export function renderCrayonQueue(specs: readonly CrayonSpec[], options: CrayonQueueOptions = {}): CrayonQueue {
  const { batchSize = 4, onPart, onDone } = options;
  const parts: (CrayonPart | null)[] = specs.map(() => null);
  let next = 0;
  let stopped = false;
  let cancelIdle: (() => void) | undefined;

  const run = (timeLeft: () => number) => {
    let done = 0;
    // Always at least one, so a busy page still finishes.
    while (!stopped && next < specs.length && done < Math.max(1, batchSize) && (done === 0 || timeLeft() > 3)) {
      const index = next++;
      const part = renderCrayonPart(specs[index], options);
      parts[index] = part;
      done++;
      if (part) onPart?.(part, index);
    }
    if (stopped) return;
    if (next < specs.length) cancelIdle = whenIdle(run);
    else onDone?.(parts);
  };
  cancelIdle = whenIdle(run);

  const cancel = () => {
    stopped = true;
    cancelIdle?.();
  };
  return {
    parts,
    cancel,
    dispose() {
      cancel();
      parts.forEach((part, i) => {
        part?.dispose();
        parts[i] = null;
      });
    },
  };
}
