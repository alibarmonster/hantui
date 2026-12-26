/**
 * Rounded building blocks for the paper cast: tubes, ovals and soft boxes, handed to
 * `torn-paper.ts` to be cut. Every drawing is a list of colored layers, each torn three ways for
 * the 8 fps clock. Pure functions, so the server and the client cut the same shapes.
 */

import { smearPaths, tornPaths, type TornPaths, type TornShape, type TornSmear } from "@/lib/torn-paper";

/** A color by role, so a component palette can repaint the whole cast. */
export type PaperRole = "ink" | "paper" | "accent" | "sun" | "sky" | "rose" | "shade";

/** One color of one drawing. */
export interface PaperLayer {
  /** Name of the layer, unique inside its drawing. */
  id: string;
  /** Which palette color fills it. */
  role: PaperRole;
  /** The same outline torn three ways. Show `d[tick % 3]`. */
  d: TornPaths;
  /** Set on pupils: the index of the eye this layer may be moved inside. */
  eye?: number;
}

/** One pose or part: everything needed to draw it. */
export interface PaperDrawing {
  /** Stable name. */
  id: string;
  /** The SVG viewBox the layers are drawn in. */
  viewBox: string;
  /** Back to front. */
  layers: PaperLayer[];
}

/** A layer before it is torn. */
export interface Cut {
  id: string;
  role: PaperRole;
  shapes: TornShape[];
  eye?: number;
  /** Raggedness of this layer. */
  rough?: number;
  /** Stays sharp in a smeared frame: faces and small fittings. */
  still?: boolean;
}

/** How a drawing is torn. */
export interface TearSettings {
  /** Same seed and layer name, same edge: poses of one character share it. */
  seed: string;
  /** Size of the tears. */
  grain: number;
  /** Drags the drawing behind a fast move: the single in-between frame. */
  smear?: TornSmear;
}

/** Tears a list of layers into a drawing. */
export function tear(id: string, viewBox: string, cuts: readonly Cut[], { seed, grain, smear }: TearSettings): PaperDrawing {
  return {
    id,
    viewBox,
    layers: cuts.map(({ id: layer, role, shapes, eye, rough = 0.55, still }) => {
      const options = { seed: `${seed}:${layer}`, grain, roughness: rough, boil: 0.7 };
      return { id: layer, role, eye, d: smear && !still ? smearPaths(shapes, smear, options) : tornPaths(shapes, options) };
    }),
  };
}

/** A joint of a tube: position and half width. */
export type Joint = readonly [x: number, y: number, r: number];

/**
 * A soft tube through the joints with round ends: fingers, legs, tails. `bend` rounds the corners
 * between joints (0 keeps them straight).
 */
export function tube(joints: readonly Joint[], hole = false, bend = 1): TornShape {
  const at = (i: number) => joints[Math.min(Math.max(i, 0), joints.length - 1)];
  const path: [number, number, number][] = [];
  for (let i = 0; i < joints.length - 1; i++) {
    for (let k = 0; k < 8; k++) {
      const t = k / 8;
      const axis = (j: 0 | 1 | 2) => {
        const [a, b, c, d] = [at(i - 1)[j], at(i)[j], at(i + 1)[j], at(i + 2)[j]];
        const straight = b + (c - b) * t;
        const smooth = 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
        return j === 2 ? straight : straight + (smooth - straight) * bend;
      };
      path.push([axis(0), axis(1), axis(2)]);
    }
  }
  const [x, y, r] = joints[joints.length - 1];
  path.push([x, y, r]);
  const heading = (i: number) => {
    const a = path[Math.max(i - 1, 0)];
    const b = path[Math.min(i + 1, path.length - 1)];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  };
  const out: number[] = [];
  const put = (i: number, angle: number) => out.push(path[i][0] + Math.cos(angle) * path[i][2], path[i][1] + Math.sin(angle) * path[i][2]);
  const last = path.length - 1;
  for (let i = 0; i <= last; i++) put(i, heading(i) - Math.PI / 2);
  for (let k = 1; k < 10; k++) put(last, heading(last) - Math.PI / 2 + (Math.PI * k) / 10);
  for (let i = last; i >= 0; i--) put(i, heading(i) + Math.PI / 2);
  for (let k = 1; k < 10; k++) put(0, heading(0) + Math.PI / 2 + (Math.PI * k) / 10);
  return { kind: "polygon", points: out, hole };
}

/** An oval, optionally tilted by `turn` degrees. */
export function oval(cx: number, cy: number, rx: number, ry = rx, turn = 0, hole = false): TornShape {
  const a = (turn * Math.PI) / 180;
  const points: number[] = [];
  for (let k = 0; k < 40; k++) {
    const t = (k / 40) * Math.PI * 2;
    const x = Math.cos(t) * rx;
    const y = Math.sin(t) * ry;
    points.push(cx + x * Math.cos(a) - y * Math.sin(a), cy + x * Math.sin(a) + y * Math.cos(a));
  }
  return { kind: "polygon", points, hole };
}

/** A box with rounded corners. */
export function box(x: number, y: number, w: number, h: number, r = 8, hole = false): TornShape {
  const points: number[] = [];
  const corners = [
    [x + w - r, y + r, -90],
    [x + w - r, y + h - r, 0],
    [x + r, y + h - r, 90],
    [x + r, y + r, 180],
  ];
  for (const [cx, cy, from] of corners) {
    for (let k = 0; k <= 6; k++) {
      const a = ((from + k * 15) * Math.PI) / 180;
      points.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
  }
  return { kind: "polygon", points, hole };
}

/** Straight sides between the points. */
export function poly(...points: number[]): TornShape {
  return { kind: "polygon", points };
}

/** A smooth outline through the points. */
export function curve(...points: number[]): TornShape {
  return { kind: "curve", points };
}
