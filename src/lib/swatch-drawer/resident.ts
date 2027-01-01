/**
 * The little solid that lives on the Swatch Drawer Board: its five shapes, its hop and its
 * picture. All five shapes share one set of 26 points and 48 triangles, so any of them can turn
 * into any other halfway through a jump. Pure math plus one function that paints a 2D canvas.
 */

import type { Vec3 } from "@/lib/color";

type Point = readonly [x: number, y: number, z: number];

/* The 26 points of a cube's lattice: its corners, the middles of its edges and of its sides. */
const LATTICE: readonly Point[] = [-1, 0, 1].flatMap((x) =>
  [-1, 0, 1].flatMap((y) => [-1, 0, 1].flatMap((z): Point[] => (x || y || z ? [[x, y, z]] : []))),
);

const indexOf = (point: readonly number[]) => LATTICE.findIndex((p) => p[0] === point[0] && p[1] === point[1] && p[2] === point[2]);

/* The eight points around a side's middle, in order. */
const RING: readonly (readonly [number, number])[] = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
];

/* Eight triangles a side, wound so that their normals point out of the cube. */
const TRIANGLES: readonly (readonly [number, number, number])[] = [0, 1, 2].flatMap((axis) =>
  [-1, 1].flatMap((sign) => {
    const at = (u: number, v: number) => {
      const point = [0, 0, 0];
      point[axis] = sign;
      point[(axis + 1) % 3] = u;
      point[(axis + 2) % 3] = v;
      return indexOf(point);
    };
    const middle = at(0, 0);
    return RING.map(([u, v], i) => {
      const [nu, nv] = RING[(i + 1) % RING.length];
      return sign > 0 ? ([middle, at(u, v), at(nu, nv)] as const) : ([middle, at(nu, nv), at(u, v)] as const);
    });
  }),
);

/** Builds one shape from where it puts each lattice point; `rank` is 3 for a corner, 2 for an edge, 1 for a side. */
function shape(place: (point: Point, rank: number) => Point): readonly number[] {
  return LATTICE.flatMap((point) => [...place(point, Math.abs(point[0]) + Math.abs(point[1]) + Math.abs(point[2]))]);
}

const scaled = ([x, y, z]: Point, sx: number, sy = sx, sz = sx): Point => [x * sx, y * sy, z * sz];

/** Cube, octahedron, slab, many-sided and gem, each as 78 numbers (26 points). */
export const SHAPES: readonly (readonly number[])[] = [
  shape((point) => point),
  // Octahedron: corners sit in the middle of its faces, edge points in the middle of its edges.
  shape((point, rank) => scaled(point, rank === 3 ? 0.53 : rank === 2 ? 0.79 : 1.58)),
  shape((point) => scaled(point, 1.18, 0.56, 1.18)),
  // A faceted ball.
  shape((point, rank) => scaled(point, 1.34 / Math.sqrt(rank))),
  // Gem: a flat eight-sided table, a wide girdle and a point below.
  shape((point, rank) => {
    const y = point[1];
    if (y > 0) return rank === 1 ? [0, 0.72, 0] : scaled([point[0], 1, point[2]], rank === 2 ? 0.76 : 0.55, 0.72);
    if (y === 0) return scaled(point, rank === 1 ? 1.3 : 0.94);
    if (rank === 1) return [0, -1.22, 0];
    return scaled([point[0], -1, point[2]], rank === 2 ? 0.68 : 0.49, 0.54);
  }),
];

/** Names of the shapes, in the order of `SHAPES`. */
export const SHAPE_NAMES = ["cube", "octahedron", "slab", "many-sided", "gem"] as const;

const YAW = 0.64;
const PITCH = 0.46;
const LIGHT: Point = [0.36, 0.84, 0.4];
const GRAY: Vec3 = [141, 135, 140];

/** Turns a point by the somersault (about its own side axis), then into the fixed camera. */
function view([x, y, z]: Point, spin: number): Point {
  const y1 = y * Math.cos(spin) - z * Math.sin(spin);
  const z1 = y * Math.sin(spin) + z * Math.cos(spin);
  const x2 = x * Math.cos(YAW) + z1 * Math.sin(YAW);
  const z2 = -x * Math.sin(YAW) + z1 * Math.cos(YAW);
  return [x2, y1 * Math.cos(PITCH) - z2 * Math.sin(PITCH), y1 * Math.sin(PITCH) + z2 * Math.cos(PITCH)];
}

const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

const css = ([r, g, b]: Vec3) => `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;

/** A color on its way to another one, passing through gray in mid-air. */
export function blendColor(from: Vec3, to: Vec3, t: number): Vec3 {
  return t < 0.5 ? mix(from, mix(GRAY, from, 0.15), t * 2) : mix(mix(GRAY, from, 0.15), to, t * 2 - 1);
}

/** The shape `t` of the way from one set of points to another. */
export function blendShape(from: readonly number[], to: readonly number[], t: number): number[] {
  return from.map((value, i) => value + (to[i] - value) * t);
}

const pointAt = (points: readonly number[], i: number): Point => [points[i * 3], points[i * 3 + 1], points[i * 3 + 2]];

function normalOf(a: Point, b: Point, c: Point): Point {
  const u: Point = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v: Point = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n: Point = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const length = Math.hypot(n[0], n[1], n[2]) || 1;
  return [n[0] / length, n[1] / length, n[2] / length];
}

/** How far forward the front of the shape reaches, just above its middle. */
function frontDepth(points: readonly number[]): number {
  const height = 0.05;
  let best = 0;
  for (const [i, j, k] of TRIANGLES) {
    const a = pointAt(points, i);
    const b = pointAt(points, j);
    const c = pointAt(points, k);
    const area = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (Math.abs(area) < 1e-6) continue;
    const u = ((b[1] - c[1]) * -c[0] + (c[0] - b[0]) * (height - c[1])) / area;
    const v = ((c[1] - a[1]) * -c[0] + (a[0] - c[0]) * (height - c[1])) / area;
    if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
    best = Math.max(best, u * a[2] + v * b[2] + (1 - u - v) * c[2]);
  }
  return best;
}

/** What the solid looks like at one moment. */
export interface ResidentLook {
  /** The 78 numbers of its shape. */
  points: readonly number[];
  /** Body color, 0 to 255. */
  color: Vec3;
  /** Somersault angle in radians; 0 is upright. */
  spin: number;
  /** Width of the cube in CSS pixels. */
  size: number;
  /** Eyes closed, for blinking, landing and sleep. */
  shut: boolean;
}

/** One flat face, in CSS pixels around the middle of the solid, y down. */
export interface ResidentFace {
  /** Corners. */
  points: readonly (readonly [number, number])[];
  /** Fill color. */
  fill: string;
}

export interface ResidentPicture {
  /** Faces that can be seen, farthest first. */
  faces: ResidentFace[];
  /** The two eye slots as lines, empty when the face is turned away. */
  eyes: readonly (readonly [readonly [number, number], readonly [number, number]])[];
  /** Line width of an eye slot. */
  eyeWidth: number;
}

/** Cube width in model units once turned to the camera. */
const SPAN = 2.8;

/** How far the upright shape reaches below its middle, in CSS pixels: where it touches ground. */
export function footDepth(points: readonly number[], size: number): number {
  let lowest = 0;
  for (let i = 0; i < LATTICE.length; i++) lowest = Math.min(lowest, view(pointAt(points, i), 0)[1]);
  return (-lowest * size) / SPAN;
}

/** Faces and eyes of the solid, ready to paint. */
export function residentPicture({ points, color, spin, size, shut }: ResidentLook): ResidentPicture {
  const unit = size / SPAN;
  const project = ([x, y]: Point) => [x * unit, -y * unit] as const;
  const turned = LATTICE.map((_, i) => view(pointAt(points, i), spin));
  const dark = mix(color, [20, 10, 26], 0.3);
  const light = mix(color, [255, 255, 255], 0.17);

  const faces = TRIANGLES.map(([i, j, k]) => {
    const a = turned[i];
    const b = turned[j];
    const c = turned[k];
    const normal = normalOf(a, b, c);
    const lit = Math.max(0, normal[0] * LIGHT[0] + normal[1] * LIGHT[1] + normal[2] * LIGHT[2]);
    const fill = lit < 0.24 ? mix(dark, color, lit / 0.24) : mix(color, light, (lit - 0.24) / 0.76);
    return {
      seen: normal[2] > 0,
      depth: a[2] + b[2] + c[2],
      points: [project(a), project(b), project(c)],
      fill: css(fill),
    };
  })
    .filter((face) => face.seen)
    .sort((a, b) => a.depth - b.depth)
    .map(({ points: corners, fill }) => ({ points: corners, fill }));

  // The eyes sit on a flat plate at the front, and leave with it during the somersault.
  const eyes: [readonly [number, number], readonly [number, number]][] = [];
  if (view([0, 0, 1], spin)[2] > 0.3) {
    // Held near where a cube's face would be, so a pointed front does not push them off the side.
    const z = Math.min(1.02, frontDepth(points));
    for (const x of [-0.27, 0.27]) {
      const from: Point = shut ? [x - 0.13, -0.03, z] : [x, 0.19, z];
      const to: Point = shut ? [x + 0.13, -0.03, z] : [x, -0.1, z];
      eyes.push([project(view(from, spin)), project(view(to, spin))]);
    }
  }

  return { faces, eyes, eyeWidth: Math.max(1.6, unit * (shut ? 0.09 : 0.14)) };
}

/**
 * Paints a picture at (x, y), squashed or stretched about the point `foot` pixels below, so the
 * solid keeps its feet on the ground while it deforms.
 */
export function paintResident(
  context: CanvasRenderingContext2D,
  picture: ResidentPicture,
  x: number,
  y: number,
  squash: { sx: number; sy: number },
  foot: number,
): void {
  context.save();
  context.translate(x, y + foot);
  context.scale(squash.sx, squash.sy);
  context.translate(0, -foot);
  context.lineJoin = "round";
  for (const face of picture.faces) {
    context.beginPath();
    for (const [i, [px, py]] of face.points.entries()) {
      if (i === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.closePath();
    context.fillStyle = face.fill;
    context.strokeStyle = face.fill;
    // The stroke closes the hairline gaps between neighboring triangles.
    context.lineWidth = 0.9;
    context.fill();
    context.stroke();
  }
  context.lineCap = "round";
  context.strokeStyle = "#141016";
  context.lineWidth = picture.eyeWidth;
  for (const [[x1, y1], [x2, y2]] of picture.eyes) {
    context.beginPath();
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
    context.stroke();
  }
  context.restore();
}

/** One moment of a hop. */
export interface HopFrame {
  /** Share of the way along the ground, 0 to 1. */
  travel: number;
  /** Height of the arc, 0 to 1. */
  lift: number;
  /** Width factor. */
  sx: number;
  /** Height factor. */
  sy: number;
  /** Share of the somersault, 0 to 1. */
  turn: number;
  /** Share of the change of color and shape, 0 to 1. */
  blend: number;
  /** Eyes closed by the landing. */
  shut: boolean;
}

/** Where the crouch ends and the landing starts, as shares of the hop. */
export const HOP_TAKEOFF = 0.15;
const HOP_LAND = 0.78;

const ramp = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/* Height of the solid as it lands: share of the landing, then the factor. */
const LANDING: readonly (readonly [number, number])[] = [
  [0, 1.17],
  [0.2, 0.72],
  [0.52, 1.09],
  [0.76, 0.96],
  [1, 1],
];

function landingHeight(v: number): number {
  for (let i = 1; i < LANDING.length; i++) {
    const [to, value] = LANDING[i];
    const [from, before] = LANDING[i - 1];
    if (v <= to) return before + (value - before) * ramp((v - from) / (to - from));
  }
  return 1;
}

/** The hop at `u` from 0 to 1: crouch, fly in an arc, land heavily and wobble back. */
export function hopFrame(u: number): HopFrame {
  if (u < HOP_TAKEOFF) {
    const crouch = Math.sin((u / HOP_TAKEOFF) * (Math.PI / 2));
    return { travel: 0, lift: 0, sx: 1 + 0.16 * crouch, sy: 1 - 0.22 * crouch, turn: 0, blend: 0, shut: false };
  }
  if (u < HOP_LAND) {
    const f = (u - HOP_TAKEOFF) / (HOP_LAND - HOP_TAKEOFF);
    // Springs out of the crouch, then stretched on the way up and down and round at the top.
    const speed = (2 * f - 1) ** 2;
    const launch = ramp(f / 0.14);
    return {
      travel: f,
      lift: 4 * f * (1 - f),
      sx: 1.16 + (1 - 0.1 * speed - 1.16) * launch,
      sy: 0.78 + (1 + 0.17 * speed - 0.78) * launch,
      turn: ramp(f),
      blend: ramp((f - 0.15) / 0.7),
      shut: false,
    };
  }
  const v = Math.min(1, (u - HOP_LAND) / (1 - HOP_LAND));
  const sy = landingHeight(v);
  // What it loses in height it gains in width.
  const sx = 1 + (1 - sy) * (v < 0.2 ? 0.8 - 0.2 * (1 - v / 0.2) : 0.8);
  return { travel: 1, lift: 0, sx, sy, turn: 1, blend: 1, shut: v > 0.05 && v < 0.4 };
}
