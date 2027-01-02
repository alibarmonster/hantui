/**
 * The two flowers of the mosaic bloom, drawn on a square grid of marks. No DOM and no canvas:
 * `buildBloom` turns a flower, a growth stage and a box of cells into typed arrays that a dot
 * grid can show, and `letterBloom` makes the tiny flower used as a letter.
 *
 * Both flowers are our own drawings. Shapes live in "flower units" around the heart, where 1 is
 * roughly the reach of a petal; shade comes from which mark fills a part, not from opacity.
 */

import { MARK_ID } from "@/lib/dot-grid";
import { createRandom, type Random } from "@/lib/random";

/** Which flower to grow. */
export type BloomFlower = "six" | "bell";

/** Color numbers in the grid palette. */
export const BLOOM_INK = 1;
export const BLOOM_HEART = 2;

/** Values of `BloomScene.part`. 0 to 5 are petals. */
export const PART_NONE = -1;
export const PART_STEM = 6;
export const PART_LEAF = 7;
export const PART_SEPAL = 8;
export const PART_HEART = 9;
export const PART_CLOUD = 10;
export const BLOOM_PETALS = 6;

/** A mark and its size as a share of the cell. */
interface Brush {
  mark: number;
  size: number;
}

const SOLID: Brush = { mark: MARK_ID.square, size: 1 };
const HOLE: Brush = { mark: MARK_ID.hole, size: 1 };
const RING: Brush = { mark: MARK_ID.ring, size: 1.02 };
const CROSS: Brush = { mark: MARK_ID.cross, size: 1.18 };
const DOT: Brush = { mark: MARK_ID.round, size: 0.84 };
const FINE: Brush = { mark: MARK_ID.round, size: 0.42 };
const SMALL: Brush = { mark: MARK_ID.square, size: 0.74 };

export interface BloomBox {
  /** Left edge in cells. */
  x: number;
  /** Top edge in cells. */
  y: number;
  /** Width in cells. */
  w: number;
  /** Height in cells. */
  h: number;
}

export interface BloomRequest {
  /** Grid columns. */
  cols: number;
  /** Grid rows. */
  rows: number;
  /** Where the flower head should sit, in cells. */
  area: BloomBox;
  /** Boxes the loose cloud keeps out of, in cells. */
  clear: readonly BloomBox[];
  /** Which flower. */
  flower: BloomFlower;
  /** 0 is a bud on a stem, 1 the full flower. */
  progress: number;
  /** Seed of the cloud and of small irregularities. */
  seed: number | string;
  /** True in the stacked layout: the head is larger than its box and cut at the right. */
  narrow: boolean;
  /** Most marks the whole picture may use. */
  budget: number;
}

export interface BloomScene {
  cols: number;
  rows: number;
  /** 0 empty, `BLOOM_INK` or `BLOOM_HEART`. */
  color: Uint8Array;
  /** Mark size multiplier per cell. */
  size: Float32Array;
  /** `MARK_ID` per cell. */
  mark: Uint8Array;
  /** Which part a cell belongs to. */
  part: Int8Array;
  /** Cell indices of each petal. */
  petals: number[][];
  /** Mean position of each petal in cells, or the heart for an empty petal. */
  centers: { x: number; y: number }[];
  /** Unit direction each petal lifts toward. */
  directions: { x: number; y: number }[];
  /** Heart center in cells. */
  heart: { x: number; y: number };
  /** Head radius in cells. */
  radius: number;
  /** Where loose marks arrive from, in cells. */
  source: { x: number; y: number };
  /** Marks in the picture. */
  count: number;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v || 0);
const smooth = (v: number) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const RAD = Math.PI / 180;

/** What a shape says about a point: a brush when inside, otherwise how far outside it is. */
interface Hit {
  brush?: Brush;
  /** Distance outside in flower units; ignored when inside. */
  away: number;
  color?: number;
}

interface Layer {
  part: number;
  /** Cells left empty around the shape, so parts never run into each other. */
  moat: number;
  hit: (x: number, y: number, c: number, col: number, row: number) => Hit;
}

const OUTSIDE: Hit = { away: 9 };

/* ------------------------------------------------------------------------------ shared shapes */

type Point = readonly [number, number];

function bezier(p0: Point, p1: Point, p2: Point, p3: Point, steps = 28): Point[] {
  const out: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    out.push([
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    ]);
  }
  return out;
}

/** Distance to a polyline and the side of it (-1 left of travel, 1 right). */
function nearLine(line: readonly Point[], x: number, y: number): { d: number; side: number } {
  let best = Infinity;
  let side = 1;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1];
    const [bx, by] = line[i];
    const vx = bx - ax;
    const vy = by - ay;
    const t = clamp01(((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1));
    const d = (x - ax - vx * t) ** 2 + (y - ay - vy * t) ** 2;
    if (d < best) {
      best = d;
      side = vx * (y - ay) - vy * (x - ax) > 0 ? 1 : -1;
    }
  }
  return { d: Math.sqrt(best), side };
}

function stemLayer(line: readonly Point[], half: number): Layer {
  return {
    part: PART_STEM,
    moat: 0.9,
    hit(x, y, c) {
      const { d, side } = nearLine(line, x, y);
      const hw = Math.max(c * 1.25, half);
      if (d >= hw) return { away: d - hw };
      // A solid lit edge, crosses on the shaded side.
      return { away: 0, brush: side > 0 && d > hw - c * 1.5 ? SOLID : CROSS };
    },
  };
}

/** A pointed leaf with a midrib and slanted veins. */
function leafLayer(base: Point, angle: number, length: number, width: number, curl: number): Layer {
  const dx = Math.cos(angle * RAD);
  const dy = Math.sin(angle * RAD);
  return {
    part: PART_LEAF,
    moat: 1.1,
    hit(x, y, c) {
      const px = x - base[0];
      const py = y - base[1];
      const u = (px * dx + py * dy) / length;
      if (u < 0 || u > 1) return { away: Math.max(-u, u - 1) * length + Math.abs(-px * dy + py * dx) * 0.4 };
      const v = -px * dy + py * dx - Math.sin(Math.PI * u) * curl;
      const w = width * Math.sin(Math.PI * Math.pow(u, 0.78)) ** 0.92;
      if (Math.abs(v) >= w) return { away: Math.abs(v) - w };
      if (Math.abs(v) < c * 0.62 && u < 0.84) return { away: 0, brush: SOLID };
      const vein = (u * length - Math.abs(v) * 0.9 + 4) % 0.2;
      if (w - Math.abs(v) < c * 1.1) return { away: 0, brush: v * dx < 0 ? SOLID : HOLE };
      if (vein < c * 1.05) return { away: 0, brush: FINE };
      return { away: 0, brush: v * dx < 0 ? RING : CROSS };
    },
  };
}

interface PetalShape {
  angle: number;
  length: number;
  width: number;
  /** Sideways bow of the petal. */
  bend: number;
  body: Brush;
  /** Near the heart. */
  base: Brush;
  vein: Brush;
  rim: Brush;
  /** A small cleft at the tip. */
  notch: boolean;
}

function petalLayer(part: number, shape: PetalShape, moat: number): Layer {
  const dx = Math.cos(shape.angle * RAD);
  const dy = Math.sin(shape.angle * RAD);
  const { length, width } = shape;
  return {
    part,
    moat,
    hit(x, y, c, col, row) {
      const along = x * dx + y * dy - 0.06;
      const u = along / length;
      const across = -x * dy + y * dx;
      if (u <= 0.01 || u >= 1) return { away: Math.max(-u, u - 1) * length + Math.max(0, Math.abs(across) - width * 0.25) };
      const v = across - Math.sin(Math.PI * u) * shape.bend;
      // Narrow at the base, broad past the middle, round at the tip.
      const w = width * 1.52 * Math.pow(u, 0.58) * Math.pow(1 - u * u * u, 0.55);
      if (Math.abs(v) >= w) return { away: Math.abs(v) - w };
      if (shape.notch && u > 0.86 && Math.abs(v) < (u - 0.86) * 0.52) return { away: 0.01 };
      const edge = Math.min(w - Math.abs(v), (1 - u) * length);
      if (edge < c * 1.15) return { away: 0, brush: shape.rim };
      for (const k of [-1, 0, 1]) {
        const reach = k === 0 ? 0.76 : 0.64;
        if (u > 0.16 && u < reach && Math.abs(v - k * w * 0.46) < c * 0.54) return { away: 0, brush: shape.vein };
      }
      // A ragged border between the two shades, one cell wide.
      const jag = ((col + row) & 1) * c * 0.9;
      return { away: 0, brush: u * length < length * 0.29 + jag ? shape.base : shape.body };
    },
  };
}

function diskLayer(part: number, cx: number, cy: number, rx: number, ry: number, moat: number, paint: (col: number, row: number) => Brush, color: number): Layer {
  return {
    part,
    moat,
    hit(x, y, _c, col, row) {
      const e = Math.hypot((x - cx) / (rx || 1e-6), (y - cy) / (ry || 1e-6));
      if (rx <= 0 || ry <= 0) return OUTSIDE;
      if (e >= 1) return { away: (e - 1) * Math.min(rx, ry) };
      return { away: 0, brush: paint(col, row), color };
    },
  };
}

const checker = (col: number, row: number) => ((col + row) & 1 ? HOLE : SOLID);

/* -------------------------------------------------------------------------------- six petals */

const SIX: readonly (PetalShape & { front: boolean; bud: number })[] = [
  // Back three, longer: little squares, crosses, dots.
  { angle: -102, length: 1.08, width: 0.34, bend: 0.05, body: SMALL, base: DOT, vein: SOLID, rim: SOLID, notch: true, front: false, bud: 0 },
  { angle: 18, length: 1.1, width: 0.34, bend: -0.07, body: CROSS, base: SMALL, vein: SOLID, rim: SOLID, notch: true, front: false, bud: 0.9 },
  { angle: 138, length: 1.06, width: 0.33, bend: 0.07, body: DOT, base: SMALL, vein: SOLID, rim: SOLID, notch: true, front: false, bud: -0.9 },
  // Front three: solid, punched, rings.
  { angle: -42, length: 0.98, width: 0.36, bend: -0.05, body: HOLE, base: RING, vein: FINE, rim: SOLID, notch: false, front: true, bud: 0.45 },
  { angle: 78, length: 0.92, width: 0.35, bend: 0.06, body: RING, base: CROSS, vein: SOLID, rim: SOLID, notch: false, front: true, bud: 0.1 },
  { angle: 198, length: 1.0, width: 0.36, bend: 0.05, body: SOLID, base: HOLE, vein: HOLE, rim: SOLID, notch: false, front: true, bud: -0.45 },
];

/** The angle on the way from straight up to `to`, taking the shorter turn. */
function opening(to: number, bud: number, e: number): number {
  const from = -90 + bud * 17;
  let turn = to - from;
  while (turn > 180) turn -= 360;
  while (turn < -180) turn += 360;
  return from + turn * e;
}

function sixLayers(progress: number, narrow: boolean): { layers: Layer[]; directions: number[] } {
  const e = smooth(progress);
  const heart = smooth((progress - 0.28) / 0.6);
  const shapes = SIX.map((petal) => ({
    ...petal,
    angle: opening(petal.angle, petal.bud, e),
    length: petal.length * mix(0.56, 1, e),
    width: petal.width * mix(0.52, 1, e),
    bend: petal.bend * e,
  }));

  const stamens: Layer[] = [];
  if (heart > 0.5) {
    const points: Point[] = [];
    for (let i = 0; i < 17; i++) {
      const a = (i / 17) * Math.PI * 2 + 0.2;
      const r = 0.335 + (i % 2) * 0.055;
      points.push([Math.cos(a) * r * heart, Math.sin(a) * r * 0.94 * heart]);
    }
    stamens.push({
      part: PART_HEART,
      moat: 0.8,
      hit(x, y, c) {
        let away = 9;
        // Exactly one cell per stamen.
        for (const [px, py] of points) away = Math.min(away, Math.max(Math.abs(x - px), Math.abs(y - py) / 0.94) - c * 0.5);
        return away < 0 ? { away: 0, brush: HOLE, color: BLOOM_HEART } : { away };
      },
    });
  }

  const petals = (front: boolean) => shapes.flatMap((shape, i) => (shape.front === front ? [petalLayer(i, shape, 1.25)] : []));
  // Two narrow tips showing between the petals; more of them only read as loose scraps.
  const sepals = [48, 138 + 30].map((angle, i) =>
    petalLayer(
      PART_SEPAL,
      {
        angle: opening(angle, i % 2 ? 1.5 : -1.5, e),
        length: mix(0.6, 1.02, e),
        width: mix(0.1, 0.14, e),
        bend: (i % 2 ? 0.08 : -0.08) * e,
        body: CROSS,
        base: CROSS,
        vein: SOLID,
        rim: i % 2 ? RING : SOLID,
        notch: false,
      },
      1.1,
    ),
  );

  const stem = bezier([0.01, -0.02], [0.02, 0.9], [-0.36, 1.5], [narrow ? -0.5 : -0.78, 3.4], 40);
  return {
    layers: [
      ...stamens,
      diskLayer(PART_HEART, 0, 0, 0.255 * heart, 0.235 * heart, 1.35, checker, BLOOM_HEART),
      ...petals(true),
      ...petals(false),
      ...sepals,
      leafLayer(narrow ? [-0.28, 1.46] : [-0.56, 2.3], -14, narrow ? 1.05 : 1.52, narrow ? 0.25 : 0.31, -0.1),
      leafLayer(narrow ? [-0.32, 1.56] : [-0.5, 2.04], 201, 0.78, 0.2, 0.07),
      stemLayer(stem, 0.058),
    ],
    directions: shapes.map((shape) => shape.angle),
  };
}

/* -------------------------------------------------------------------------------------- bell */

const GORES: readonly { body: Brush; base: Brush; vein?: Brush }[] = [
  { body: CROSS, base: SMALL, vein: SOLID },
  { body: HOLE, base: RING },
  { body: SOLID, base: HOLE },
  { body: RING, base: CROSS },
  { body: SMALL, base: DOT, vein: SOLID },
];

const BELL_TOP = -0.86;
const BELL_MOUTH = 0.48;

function bellLayers(progress: number, narrow: boolean): { layers: Layer[]; directions: number[] } {
  const e = smooth(progress);
  const heart = smooth((progress - 0.4) / 0.6);
  const open = mix(0.66, 1, e);
  const halfAt = (t: number) => (0.55 * Math.pow(Math.min(1, t * 1.9), 0.52) + 0.06 * t + 0.34 * e * t ** 5) * open;
  const lip = halfAt(1);
  // Five tips point down; closed they meet in one point.
  const lowest = (s: number) => {
    const f = (((s + 1) * 2.5) % 1) * 2 - 1;
    return BELL_MOUTH + 0.24 * e * (1 - f * f) + (1 - e) * 0.3 * (1 - s * s);
  };

  const gores: Layer[] = GORES.map((gore, k) => ({
    part: k,
    moat: 1,
    hit(x, y, c, col, row) {
      if (y < BELL_TOP) return { away: BELL_TOP - y };
      const t = Math.min(1, (y - BELL_TOP) / (BELL_MOUTH - BELL_TOP));
      const hw = halfAt(t);
      const s = x / (hw || 1e-6);
      if (Math.abs(s) >= 1) return { away: (Math.abs(s) - 1) * hw };
      const low = lowest(s);
      if (y >= low) return { away: y - low };
      const at = (s + 1) * 2.5;
      if (Math.min(4, Math.floor(at)) !== k) return OUTSIDE;
      const inGore = at - k;
      // A one-cell seam between neighboring gores.
      if (k > 0 && inGore * 0.4 * hw < c * 1.05 && t > 0.2) return OUTSIDE;
      const edge = Math.min((1 - Math.abs(s)) * hw, low - y);
      if (edge < c * 1.2) return { away: 0, brush: SOLID };
      if (gore.vein && t > 0.3 && t < 0.86 && Math.abs(inGore - 0.5) * 0.4 * hw < c * 0.5) return { away: 0, brush: gore.vein };
      const jag = ((col + row) & 1) * 0.045;
      return { away: 0, brush: t < 0.34 + jag ? gore.base : gore.body };
    },
  }));

  // The far side of the mouth, showing under the front lip.
  const inside = diskLayer(5, 0, BELL_MOUTH + 0.08, lip * 0.86, 0.32 * e, 0.8, (col, row) => ((col + row) & 1 ? DOT : RING), BLOOM_INK);
  const clapper = diskLayer(PART_HEART, 0.04, BELL_MOUTH + 0.56, 0.18 * heart, 0.17 * heart, 0.5, checker, BLOOM_HEART);
  const filament: Layer = {
    part: PART_HEART,
    moat: 0.7,
    hit(x, y, c) {
      if (heart <= 0) return OUTSIDE;
      const { d } = nearLine(
        [
          [0, BELL_MOUTH - 0.04],
          [0.04, BELL_MOUTH + 0.5],
        ],
        x,
        y,
      );
      return d < c ? { away: 0, brush: SOLID, color: BLOOM_HEART } : { away: d - c };
    },
  };
  // A second flower, still closed, hanging from a side stalk.
  const drop: Layer = {
    part: PART_SEPAL,
    moat: 1,
    hit(x, y, c, col, row) {
      const u = (y - 0.06) / 0.62;
      if (u <= 0 || u >= 1) return OUTSIDE;
      const across = Math.abs(x + 1.4);
      const w = 0.2 * Math.sin(Math.PI * Math.pow(u, 0.72)) ** 0.8;
      if (across >= w) return { away: across - w };
      if (w - across < c * 1.1) return { away: 0, brush: SOLID };
      return { away: 0, brush: u < 0.3 ? CROSS : (col + row) & 1 ? RING : HOLE };
    },
  };

  const stem = [
    ...bezier([0, BELL_TOP], [-0.02, -1.36], [-0.84, -1.42], [-1, -0.56]),
    ...bezier([-1, -0.56], [-1.18, 0.4], [-0.76, 1.3], [narrow ? -0.7 : -0.78, 3.4], 36),
  ];
  const pedicel = bezier([-1.03, -0.22], [-1.32, -0.34], [-1.42, -0.12], [-1.4, 0.1], 12);

  return {
    layers: [
      filament,
      clapper,
      diskLayer(PART_SEPAL, 0, BELL_TOP + 0.02, 0.2, 0.1, 1.1, () => CROSS, BLOOM_INK),
      ...gores,
      inside,
      drop,
      stemLayer(pedicel, 0.028),
      leafLayer([-0.9, 1.5], -30, 1.15, 0.28, -0.08),
      leafLayer([-0.88, 1.9], 208, 0.9, 0.23, 0.07),
      stemLayer(stem, 0.07),
    ],
    directions: [150, 125, 90, 55, 30, 90],
  };
}

/* ------------------------------------------------------------------------------------- build */

function headPlace(flower: BloomFlower, area: BloomBox, narrow: boolean) {
  if (flower === "bell") {
    const radius = narrow ? Math.min(area.w * 0.42, area.h * 0.34) : Math.min(area.w * 0.4, area.h * 0.29);
    return { x: area.x + area.w * (narrow ? 0.66 : 0.6), y: area.y + area.h * (narrow ? 0.47 : 0.38), radius };
  }
  const radius = narrow ? Math.min(area.w * 0.48, area.h * 0.39) : Math.min(area.w * 0.44, area.h * 0.292);
  return { x: area.x + area.w * (narrow ? 0.6 : 0.53), y: area.y + area.h * (narrow ? 0.41 : 0.35), radius };
}

const CLOUD: readonly { brush: Brush; weight: number }[] = [
  { brush: CROSS, weight: 0.26 },
  { brush: RING, weight: 0.17 },
  { brush: HOLE, weight: 0.17 },
  { brush: SOLID, weight: 0.12 },
  { brush: FINE, weight: 0.28 },
];

function cloudBrush(random: Random): Brush {
  let roll = random.next();
  for (const item of CLOUD) {
    roll -= item.weight;
    if (roll <= 0) return item.brush;
  }
  return FINE;
}

/** Draws a flower, its stem and leaves and the loose cloud into a fresh scene. */
export function buildBloom(request: BloomRequest): BloomScene {
  const cols = Math.max(1, Math.floor(request.cols) || 1);
  const rows = Math.max(1, Math.floor(request.rows) || 1);
  const n = cols * rows;
  const color = new Uint8Array(n);
  const size = new Float32Array(n).fill(1);
  const mark = new Uint8Array(n);
  const part = new Int8Array(n).fill(PART_NONE);
  const petals: number[][] = Array.from({ length: BLOOM_PETALS }, () => []);
  const { area, flower, narrow } = request;
  const progress = clamp01(request.progress);
  const place = headPlace(flower, area, narrow);
  const radius = Math.max(1, place.radius);
  const { layers, directions } = flower === "bell" ? bellLayers(progress, narrow) : sixLayers(progress, narrow);
  const unit = 1 / radius;
  // The stem ends a little above the bottom of the area when the head's box is stacked.
  const lastRow = narrow ? Math.min(rows, Math.floor(area.y + area.h)) : rows;
  let count = 0;

  const firstRow = Math.max(0, Math.floor(place.y - radius * 1.6));
  const left = Math.max(0, Math.floor(place.x - radius * 1.9));
  const right = Math.min(cols, Math.ceil(place.x + radius * 1.5));
  for (let row = firstRow; row < lastRow; row++) {
    for (let col = left; col < right; col++) {
      // The open flower is seen a little from above and leaning, so it is wider than tall.
      const down = (row + 0.5 - place.y) * unit;
      const x = (col + 0.5 - place.x) * unit + (flower === "six" ? down * 0.09 : 0);
      const y = flower === "six" ? down / 0.91 : down;
      for (const layer of layers) {
        const hit = layer.hit(x, y, unit, col, row);
        if (hit.brush) {
          const i = row * cols + col;
          color[i] = hit.color ?? BLOOM_INK;
          size[i] = hit.brush.size;
          mark[i] = hit.brush.mark;
          part[i] = layer.part;
          if (layer.part < BLOOM_PETALS) petals[layer.part].push(i);
          count++;
          break;
        }
        if (hit.away < layer.moat * unit) break;
      }
    }
  }

  // The bell's heart is the clapper that hangs below its mouth.
  const heart = { x: place.x, y: flower === "bell" ? place.y + (BELL_MOUTH + 0.46 * clamp01((progress - 0.4) / 0.6)) * radius : place.y };
  const centers = petals.map((cells) => {
    if (!cells.length) return { ...heart };
    let sx = 0;
    let sy = 0;
    for (const i of cells) {
      sx += (i % cols) + 0.5;
      sy += Math.floor(i / cols) + 0.5;
    }
    return { x: sx / cells.length, y: sy / cells.length };
  });

  // One stream that hugs the bottom edge and then rises to the flower, so it passes under the words.
  const source = { x: -2, y: narrow ? area.y + area.h - 3 : rows + 1 };
  const target = { x: place.x - radius * (narrow ? 0.7 : 0.84), y: place.y + radius * (narrow ? 0.86 : 0.98) };
  const bend = { x: source.x + (target.x - source.x) * 0.66, y: source.y - (source.y - target.y) * 0.08 };
  const random = createRandom(`cloud:${request.seed}`);
  const wanted = Math.max(0, Math.min(request.budget - count, narrow ? 55 : 250));
  const spread = radius * (narrow ? 0.22 : 0.27);
  let placed = 0;
  for (let tries = 0; tries < wanted * 4 && placed < wanted; tries++) {
    const t = Math.pow(random.next(), 0.6);
    const off = (random.next() + random.next() + random.next() - 1.5) * spread * (0.55 + Math.sin(Math.PI * t * 0.85));
    const u = 1 - t;
    const dx = u * (bend.x - source.x) + t * (target.x - bend.x);
    const dy = u * (bend.y - source.y) + t * (target.y - bend.y);
    const span = Math.hypot(dx, dy) || 1;
    const col = Math.round(u * u * source.x + 2 * u * t * bend.x + t * t * target.x - (dy / span) * off + random.range(-1.5, 1.5));
    const row = Math.round(u * u * source.y + 2 * u * t * bend.y + t * t * target.y + (dx / span) * off + random.range(-1.5, 1.5));
    const brush = cloudBrush(random);
    const warm = random.chance(0.06);
    if (col < 0 || row < 0 || col >= cols || row >= rows) continue;
    const i = row * cols + col;
    // Keep one empty cell around every loose mark and stay clear of the flower and the words.
    if (color[i] || color[i - 1] || color[i + 1] || color[i - cols] || color[i + cols]) continue;
    if (request.clear.some((box) => col + 1 > box.x && col < box.x + box.w && row + 1 > box.y && row < box.y + box.h)) continue;
    color[i] = warm ? BLOOM_HEART : BLOOM_INK;
    size[i] = brush.size;
    mark[i] = brush.mark;
    part[i] = PART_CLOUD;
    placed++;
  }

  return {
    cols,
    rows,
    color,
    size,
    mark,
    part,
    petals,
    centers,
    directions: directions.map((angle) => ({ x: Math.cos(angle * RAD), y: Math.sin(angle * RAD) })),
    heart,
    radius,
    source,
    count: count + placed,
  };
}

/* ----------------------------------------------------------------------------- letter flower */

export interface LetterBloom {
  /** Cells across the square picture. */
  cells: number;
  /** Path of the petals, filled with the even-odd rule. */
  petals: string;
  /** Path of the heart, filled with the even-odd rule. */
  heart: string;
}

/** A small flower of squares, `petals` round a checkered heart, as two SVG paths. */
export function letterBloom(petals = 5, seed: number | string = 1): LetterBloom {
  const cells = 17;
  const count = Math.max(3, Math.min(8, Math.round(petals) || 5));
  const turn = -Math.PI / 2 + (createRandom(seed).next() - 0.5) * 0.25;
  const square = (x: number, y: number) => `M${x} ${y}h1v1h-1z`;
  // x and y are whole numbers, so this writes 3.3 rather than 3.3000000000000003.
  const punched = (x: number, y: number) => `${square(x, y)}M${x}.3 ${y}.3h.4v.4h-.4z`;
  let body = "";
  let heart = "";
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      const px = x + 0.5 - cells / 2;
      const py = y + 0.5 - cells / 2;
      const r = Math.hypot(px, py);
      if (r < 2.7) {
        heart += (x + y) & 1 ? punched(x, y) : square(x, y);
        continue;
      }
      if (r < 3.5) continue;
      const a = Math.atan2(py, px) - turn;
      const step = (Math.PI * 2) / count;
      const k = Math.round(a / step);
      const da = a - k * step;
      // One round-ended petal: a capsule that widens outward.
      const along = r * Math.cos(da);
      const across = Math.abs(r * Math.sin(da));
      const u = Math.max(0, Math.min(1, (along - 3) / 3.4));
      const wide = Math.min(1.4 + u * 1.7, r * Math.sin(step / 2) - 0.34);
      const cap = along > 5.7 ? Math.hypot(along - 5.7, across) < 2.75 && across < wide : across < wide;
      if (!cap || along > 8.5) continue;
      body += along < 5 && (x + y) & 1 ? punched(x, y) : square(x, y);
    }
  }
  return { cells, petals: body, heart };
}

/* ------------------------------------------------------------------------------- petal order */

/** One petal in the order themes are handed out, with the mark that shades it. */
export interface BloomPetal {
  /** Petal index, as in `BloomScene.part`. */
  petal: number;
  /** The mark that fills it. */
  glyph: "solid" | "hole" | "ring" | "cross" | "dot" | "small";
}

const SIX_ORDER: readonly BloomPetal[] = [
  { petal: 5, glyph: "solid" },
  { petal: 3, glyph: "hole" },
  { petal: 4, glyph: "ring" },
  { petal: 0, glyph: "small" },
  { petal: 1, glyph: "cross" },
  { petal: 2, glyph: "dot" },
];

const BELL_ORDER: readonly BloomPetal[] = [
  { petal: 2, glyph: "solid" },
  { petal: 1, glyph: "hole" },
  { petal: 3, glyph: "ring" },
  { petal: 4, glyph: "small" },
  { petal: 0, glyph: "cross" },
  { petal: 5, glyph: "dot" },
];

/** The petals of a flower, front ones first. */
export function bloomPetals(flower: BloomFlower): readonly BloomPetal[] {
  return flower === "bell" ? BELL_ORDER : SIX_ORDER;
}
