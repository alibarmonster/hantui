/**
 * Six dotted forms drawn as small 3D surfaces and printed on a diagonal lattice. Each surface is
 * splatted into the cells with a depth test; light and distance set the grey of a dot, and dim
 * places keep fewer dots, so a flat print still reads as a solid thing. Pure math, no DOM.
 *
 * Forms are laid out on a page 0.8 wide and 1 high (a card), with the upper quarter left quiet
 * for a title. Parts that leave the page are meant to.
 */

import { hashSeed, mulberry32 } from "@/lib/random";

export type PrismShape = "wing" | "horizon" | "arch" | "rings" | "knot" | "fern";

export interface PrismDot {
  /** Column in the grid; `col + row` is always even. */
  col: number;
  /** Row in the grid. */
  row: number;
  /** Brightness from 0 to 1. */
  level: number;
  /** Diameter as a share of a full dot, 0 to 1. */
  size: number;
}

/** x and y on the page, z toward the viewer, and how bright the material is there. */
type Point = [x: number, y: number, z: number, tone: number];

interface Surface {
  /** u and v both run from 0 to 1. */
  at: (u: number, v: number) => Point;
  /** A costlier tone on top of the one from `at`, asked only for samples that are in front. */
  grain?: (u: number, v: number) => number;
  /** Light from the shading of the surface, 0 (flat tone) to 1 (fully lit by its normal). */
  relief: number;
}

type Vec = [number, number, number];

const PAGE_W = 0.8;
const TAU = Math.PI * 2;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (from: number, to: number, v: number) => {
  const t = clamp01((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};
const unit = ([x, y, z]: Vec): Vec => {
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
};
const LIGHT = unit([-0.45, -0.7, 0.55]);

/** A quadratic curve through three control points. */
const bend = (a: Vec, b: Vec, c: Vec, t: number): Vec => {
  const s = 1 - t;
  return [s * s * a[0] + 2 * s * t * b[0] + t * t * c[0], s * s * a[1] + 2 * s * t * b[1] + t * t * c[1], s * s * a[2] + 2 * s * t * b[2] + t * t * c[2]];
};

/** A tube of changing radius along a path. */
function tube(path: (u: number) => Vec, radius: (u: number) => number, tone: (u: number, v: number) => number, relief = 0.85): Surface {
  return {
    relief,
    at(u, v) {
      const p = path(u);
      const q = path(Math.min(1, u + 0.002));
      const o = path(Math.max(0, u - 0.002));
      const t = unit([q[0] - o[0], q[1] - o[1], q[2] - o[2]]);
      // Two directions across the tube.
      const a = unit(Math.abs(t[2]) < 0.9 ? [-t[1], t[0], 0] : [0, -t[2], t[1]]);
      const b: Vec = [t[1] * a[2] - t[2] * a[1], t[2] * a[0] - t[0] * a[2], t[0] * a[1] - t[1] * a[0]];
      const angle = v * TAU;
      const r = radius(u);
      const c = Math.cos(angle) * r;
      const s = Math.sin(angle) * r;
      return [p[0] + a[0] * c + b[0] * s, p[1] + a[1] * c + b[1] * s, p[2] + a[2] * c + b[2] * s, tone(u, v)];
    },
  };
}

/** A pointed blade from `root` to `tip`, bowed sideways and in depth: a feather or a leaflet. */
function blade(root: Vec, tip: Vec, width: number, bow: number, lift: number, tone: (u: number, v: number) => number, relief: number): Surface {
  const dx = tip[0] - root[0];
  const dy = tip[1] - root[1];
  const length = Math.hypot(dx, dy) || 1;
  const nx = -dy / length;
  const ny = dx / length;
  return {
    relief,
    at(u, v) {
      const side = v * 2 - 1;
      // Wide early, pointed at the end.
      const half = (width / 2) * Math.sin(Math.PI * Math.min(1, u * 0.86 + 0.07)) ** 0.7 * (1 - u * u * u * 0.5);
      const arc = Math.sin(Math.PI * u) * bow;
      return [
        root[0] + dx * u + nx * (arc + side * half),
        root[1] + dy * u + ny * (arc + side * half),
        mix(root[2], tip[2], u) + lift * (1 - side * side),
        tone(u, side),
      ];
    },
  };
}

function wing(): Surface[] {
  const shoulder: Vec = [0.06, 0.88, 0];
  const wrist: Vec = [0.18, 0.43, 0.12];
  const hand: Vec = [0.55, 0.36, 0.04];
  // The front edge of the wing, up the arm and out along the hand.
  const front = (t: number): Vec => (t < 0.55 ? bend(shoulder, [0.01, 0.6, 0.14], wrist, t / 0.55) : bend(wrist, [0.32, 0.27, 0.16], hand, (t - 0.55) / 0.45));
  // Where the flight feathers end.
  const back = (t: number): Vec => bend([0.27, 0.97, -0.16], [0.68, 0.78, -0.06], [0.78, 0.46, -0.08], t);
  const vane: Surface = {
    relief: 0,
    at(u, v) {
      const a = front(u);
      const b = back(u);
      // Feathers lie slanted: a count that advances along the wing and slides back down each one.
      const long = (u * 7 - v * 1.7 + 4) % 1;
      const short = (u * 12 - v * 2.6 + 6) % 1;
      let tone: number;
      if (v < 0.17) tone = 1 - v * 0.8;
      else if (v < 0.23) tone = 0.001;
      else if (v < 0.46) tone = short < 0.2 ? 0.001 : 0.94 - 0.72 * short;
      else if (v > 0.8 + 0.2 * Math.sin(Math.PI * Math.min(1, long * 1.15))) tone = 0;
      else tone = long < 0.26 ? 0.001 : (1.12 - 0.98 * long) * (1.2 - 0.66 * v);
      return [mix(a[0], b[0], v), mix(a[1], b[1], v), mix(a[2], b[2], v) + 0.07 * Math.sin(Math.PI * v), tone];
    },
  };
  const surfaces: Surface[] = [vane];
  // Long primaries with open tips, fanning out past the edge of the page.
  for (let i = 0; i < 4; i++) {
    const t = i / 3;
    const root = front(0.72 + t * 0.25);
    const angle = mix(0.4, -0.38, t);
    const length = mix(0.36, 0.44, t);
    surfaces.push(
      blade(
        [root[0], root[1] + 0.012, -0.05 + t * 0.06],
        [root[0] + Math.cos(angle) * length, root[1] + Math.sin(angle) * length, -0.16 + t * 0.14],
        0.076,
        -0.022 - 0.03 * t,
        0.02,
        (u, side) => (Math.abs(side) > 0.7 && u < 0.92 ? 0.001 : (1 - 0.72 * u * u) * (side < 0 ? 1 : 0.4)),
        0.1,
      ),
    );
  }
  return surfaces;
}

/** Smooth seeded noise in three dimensions, 0 to 1. */
function noise3(seed: number) {
  const hash = (x: number, y: number, z: number) => {
    let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683) + seed) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  return (x: number, y: number, z: number) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    const fx = smooth(0, 1, x - ix);
    const fy = smooth(0, 1, y - iy);
    const fz = smooth(0, 1, z - iz);
    const plane = (k: number) => mix(mix(hash(ix, iy, k), hash(ix + 1, iy, k), fx), mix(hash(ix, iy + 1, k), hash(ix + 1, iy + 1, k), fx), fy);
    return mix(plane(iz), plane(iz + 1), fz);
  };
}

function horizon(): Surface[] {
  const noise = noise3(71);
  const center: Vec = [0.44, 1.14, -0.45];
  const radius = 0.75;
  const tilt = 0.5;
  // A point of the unit globe: u goes around the pole that points up the page, v down from it.
  // The pole leans toward the viewer, so the globe reads in perspective.
  const globeAt = (u: number, v: number): Vec => {
    const around = (u * 1.3 - 0.15) * Math.PI;
    const down = v * 1.35;
    const x = Math.sin(down) * Math.cos(around);
    const y = -Math.cos(down);
    const z = Math.sin(down) * Math.sin(around);
    return [x, y * Math.cos(tilt) - z * Math.sin(tilt), z * Math.cos(tilt) + y * Math.sin(tilt)];
  };
  return [
    {
      relief: 0,
      at(u, v) {
        const p = globeAt(u, v);
        const y = center[1] + p[1] * radius;
        return [center[0] + p[0] * radius, y, center[2] + p[2] * radius + 0.3, y < 0.9 ? 1 : 0];
      },
      grain(u, v) {
        const [x, y, z] = globeAt(u, v);
        // The map is fixed to the globe, not to the tilted view of it.
        const ly = y * Math.cos(tilt) + z * Math.sin(tilt);
        const lz = z * Math.cos(tilt) - y * Math.sin(tilt);
        const land = noise(x * 5.4 + 9, ly * 5.4, lz * 5.4) * 0.66 + noise(x * 14, ly * 14 + 4, lz * 14) * 0.34;
        // Light from the upper right, strongest along the edge of the globe.
        const sun = clamp01(0.2 + 0.72 * x - 0.5 * y + 0.18 * z);
        const rim = (1 - clamp01(z)) ** 2.4;
        // The lower part breaks into hanging streaks of different lengths, leaning with the turn.
        const py = center[1] + y * radius;
        const px = center[0] + x * radius;
        const streak = noise((px - py * 0.45) * 34, 3, 8);
        const end = 0.58 + streak * streak * 0.46;
        const fade = smooth(end + 0.08, end - 0.16, py);
        const surface = smooth(0.44, 0.6, land) * 0.82 + 0.1 + rim * 0.7;
        // Fine grain, so the ground is not one flat patch.
        const speck = 0.62 + 0.76 * noise(x * 38, ly * 38, lz * 38);
        return surface * speck * (0.06 + 0.94 * sun) * fade;
      },
    },
  ];
}

/** A stone gateway seen a little from the side, with a smaller one behind it. */
function arch(): Surface[] {
  const yaw = 0.5;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const R = 0.25;
  const LEG = 0.36;
  const length = LEG * 2 + Math.PI * R;
  // Middle line of the gateway in its own plane, with the direction pointing out of the stone.
  const line = (s: number): [x: number, y: number, nx: number, ny: number] => {
    const at = s * length;
    if (at < LEG) return [-R, LEG - at, -1, 0];
    if (at > LEG + Math.PI * R) return [R, at - LEG - Math.PI * R, 1, 0];
    const angle = Math.PI + (at - LEG) / R;
    return [Math.cos(angle) * R, Math.sin(angle) * R, Math.cos(angle), Math.sin(angle)];
  };
  // One face of the stone: `rho` runs across its width, `w` through its depth.
  const face = (z: number, size: number, rho: (v: number) => number, w: (v: number) => number, tone: (u: number, v: number) => number): Surface => ({
    relief: 0,
    at(u, v) {
      const [x, y, nx, ny] = line(u);
      const r = rho(v);
      const px = (x + nx * r) * size;
      const pz = z + w(v) * size;
      const X = px * cos + pz * sin;
      const Z = pz * cos - px * sin;
      const k = 1.5 / (1.5 - Z);
      return [0.43 + X * k, 0.64 + (y + ny * r) * size * k, Z * 0.5, tone(u, v)];
    },
  });
  // Blocks of slightly different stone, with an open joint between them.
  const stones = (s: number) => ((s * 14) % 1 < 0.15 ? 0.001 : 0.8 + 0.2 * Math.sin(Math.floor(s * 14) * 5.3));
  const gate = (z: number, size: number, dim: number): Surface[] => {
    // Light falls from the upper left and fades down the far leg.
    const sun = (u: number) => dim * stones(u) * (1.15 - 0.72 * smooth(0.25, 0.95, u));
    return [
      face(z, size, (v) => mix(-0.065, 0.065, v), () => 0.07, (u, v) => sun(u) * (v > 0.66 ? 1.05 : 0.42 + 0.3 * v)),
      face(z, size, () => 0.065, (v) => mix(-0.07, 0.07, v), (u) => sun(u) * 0.3),
      face(z, size, () => -0.065, (v) => mix(-0.07, 0.07, v), (u) => sun(u) * 0.2),
    ];
  };
  return [...gate(0, 1, 1), ...gate(-0.42, 0.72, 0.4)];
}

function rings(): Surface[] {
  const center: Vec = [0.43, 0.61, 0];
  const roll = 0.44;
  const pitch = 1.19;
  const turn = ([x, y, z]: Vec): Vec => {
    // Tip the ring plane away from the viewer, then roll it on the page.
    const ty = y * Math.cos(pitch) - z * Math.sin(pitch);
    const tz = y * Math.sin(pitch) + z * Math.cos(pitch);
    return [x * Math.cos(roll) - ty * Math.sin(roll), x * Math.sin(roll) + ty * Math.cos(roll), tz];
  };
  const globe = 0.19;
  const shadow = unit([-LIGHT[0], -LIGHT[1], -LIGHT[2]]);
  const band = (inner: number, outer: number, tone: number): Surface => ({
    relief: 0,
    at(u, v) {
      const angle = u * TAU;
      const r = mix(inner, outer, v);
      const p = turn([Math.cos(angle) * r, Math.sin(angle) * r, 0]);
      // The globe's shadow falls across the rings behind it.
      const along = p[0] * shadow[0] + p[1] * shadow[1] + p[2] * shadow[2];
      const off = Math.hypot(p[0] - shadow[0] * along, p[1] - shadow[1] * along, p[2] - shadow[2] * along);
      const dim = along > 0 && off < globe ? 0.16 : 1;
      // Bright toward one end, fading away behind.
      const glint = clamp01(0.66 + 0.5 * Math.cos(angle - 2.2));
      // Dark rims cut a slit where one band lies over the globe or another band.
      const rim = outer - inner > 0.03 && (r - inner < 0.01 || outer - r < 0.01);
      return [center[0] + p[0], center[1] + p[1], center[2] + p[2] * 0.7, rim ? 0.001 : tone * glint * dim];
    },
  });
  return [
    {
      relief: 0.7,
      at(u, v) {
        const around = u * TAU;
        const down = v * Math.PI;
        const local: Vec = [Math.sin(down) * Math.cos(around), Math.sin(down) * Math.sin(around), Math.cos(down)];
        const p = turn([local[0] * globe, local[1] * globe, local[2] * globe]);
        const stripe = 0.84 + 0.16 * Math.sin(local[2] * 15 + Math.sin(local[2] * 5) * 2);
        // A soft terminator on top of the shading, so the ball is clearly round.
        const sun = clamp01((p[0] * LIGHT[0] + p[1] * LIGHT[1] + p[2] * LIGHT[2]) / globe + 0.45);
        return [center[0] + p[0], center[1] + p[1], center[2] + p[2] * 0.7, stripe * (0.08 + 0.92 * sun)];
      },
    },
    band(0.33, 0.43, 0.82),
    band(0.505, 0.532, 0.62),
  ];
}

function knot(): Surface[] {
  const path = (u: number): Vec => {
    const t = u * TAU;
    const r = 2 + Math.cos(3 * t);
    const x = r * Math.cos(2 * t);
    const y = r * Math.sin(2 * t);
    const z = Math.sin(3 * t) * 1.25;
    const lean = 0.34;
    const spin = -0.38;
    const ry = y * Math.cos(lean) - z * Math.sin(lean);
    const rz = y * Math.sin(lean) + z * Math.cos(lean);
    return [0.47 + (x * Math.cos(spin) - ry * Math.sin(spin)) * 0.142, 0.63 + (x * Math.sin(spin) + ry * Math.cos(spin)) * 0.13, rz * 0.12];
  };
  // A thin groove winds around the rope and shows its twist.
  return [tube(path, () => 0.05, (u, v) => (Math.sin(v * TAU + u * TAU * 14) > 0.9 ? 0.12 : 1), 0.95)];
}

/** One frond whose stem ends in a young curl, with leaflets on both sides. */
function frond(from: [number, number], heading: number, reach: number, depth: number, dim: number, pairs: number): Surface[] {
  const STEPS = 160;
  const points: [number, number, number][] = [[from[0], from[1], heading]];
  for (let i = 1; i <= STEPS; i++) {
    const s = i / STEPS;
    const angle = heading + 0.7 * s + 6.4 * s ** 5;
    const [x, y] = points[i - 1];
    points.push([x + (Math.cos(angle) * reach) / STEPS, y + (Math.sin(angle) * reach) / STEPS, angle]);
  }
  const on = (s: number) => points[Math.round(clamp01(s) * STEPS)];
  const stem = (s: number): Vec => {
    const p = on(s);
    return [p[0], p[1], depth + 0.14 * Math.sin(s * 2.6)];
  };
  const size = reach / 1.05;
  const surfaces: Surface[] = [tube(stem, (u) => mix(0.022, 0.012, u) * size, () => dim, 0.35)];
  for (let i = 0; i < pairs; i++) {
    const s = 0.06 + (i / pairs) * 0.62;
    const [x, y, angle] = on(s);
    const z = depth + 0.14 * Math.sin(s * 2.6);
    const length = (0.05 + 0.26 * Math.sin(Math.PI * (0.22 + s * 0.82))) * size * (1 - s * 0.36);
    for (const side of [-1, 1]) {
      const out = angle + side * mix(1.4, 1.05, s);
      surfaces.push(
        blade(
          [x, y, z],
          [x + Math.cos(out) * length, y + Math.sin(out) * length, z - side * 0.05],
          0.088 * size * (1 - s * 0.55),
          side * 0.045 * size,
          0.025,
          // A bright midrib, a scalloped edge and a tip that fades.
          (u, across) => dim * (Math.abs(across) > 0.68 + 0.14 * Math.cos(u * 22) ? 0.001 : (side > 0 ? 0.5 : 1) * (1 - 0.6 * u * u) * (Math.abs(across) < 0.3 ? 1 : 0.6)),
          0.16,
        ),
      );
    }
  }
  return surfaces;
}

function fern(): Surface[] {
  return [...frond([0.2, 1.07], -1.78, 1.18, 0.05, 1, 9), ...frond([0.62, 0.99], -1.2, 0.56, -0.3, 0.34, 6)];
}

/** Scales a form about the middle of the lower page and moves it. */
function place(surfaces: Surface[], scale: number, dx = 0, dy = 0): Surface[] {
  return surfaces.map((surface): Surface => ({
    ...surface,
    at(u, v) {
      const p = surface.at(u, v);
      return [0.4 + (p[0] - 0.4) * scale + dx, 0.62 + (p[1] - 0.62) * scale + dy, p[2] * scale, p[3]];
    },
  }));
}

const FORMS: Record<PrismShape, () => Surface[]> = {
  wing: () => place(wing(), 0.88, 0.035, -0.015),
  horizon,
  arch,
  rings,
  knot: () => place(knot(), 0.86, 0.02, 0.015),
  fern: () => place(fern(), 0.9, 0.07, 0.01),
};

const SUB = 2;
/** How much nearer a neighbor must be to cut a dot out. */
const GAP_DEPTH = 0.095;
/** A dot gathers its own cell twice over and the four beside it. */
const GATHER: readonly [dx: number, dy: number, weight: number][] = [
  [0, 0, 2],
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
];
/** Stray dots around a form. */
const DUST = 36;

const ones = (bits: number) => {
  let count = 0;
  for (; bits; bits &= bits - 1) count++;
  return count;
};

/**
 * Prints a form on a diagonal lattice over a box `width` by `height`: a grid of `cols` by `rows`
 * cells in which only every other cell, checkerboard fashion, may hold a dot. The page covers a
 * card and is cropped around the middle of the form in a box of another shape. The same arguments
 * give the same dots.
 */
export function samplePrismShape(shape: PrismShape, cols: number, rows: number, width: number, height: number, seed: number | string = 1): PrismDot[] {
  if (cols < 1 || rows < 1 || !(width > 0) || !(height > 0)) return [];
  const cell = Math.max(width / cols, height / rows);
  // A wide box does not zoom far in: the form stays whole and sits in the middle.
  const scale = Math.max(height, Math.min(width / PAGE_W, height * 1.3));
  const left = (width - PAGE_W * scale) / 2;
  const top = Math.min(0, Math.max(height - scale, height / 2 - 0.57 * scale));

  const depth = new Float32Array(cols * rows).fill(-Infinity);
  const light = new Float32Array(cols * rows);
  const covered = new Uint16Array(cols * rows);
  const step = cell / SUB;

  for (const surface of (FORMS[shape] ?? FORMS.wing)()) {
    // Measure the surface roughly, then sample it finer than the sub-cells.
    let longU = 0;
    let longV = 0;
    for (const k of [0.13, 0.5, 0.87]) {
      let lastU = surface.at(0, k);
      let lastV = surface.at(k, 0);
      let sumU = 0;
      let sumV = 0;
      for (let i = 1; i <= 24; i++) {
        const u = surface.at(i / 24, k);
        const v = surface.at(k, i / 24);
        sumU += Math.hypot(u[0] - lastU[0], u[1] - lastU[1]);
        sumV += Math.hypot(v[0] - lastV[0], v[1] - lastV[1]);
        lastU = u;
        lastV = v;
      }
      longU = Math.max(longU, sumU);
      longV = Math.max(longV, sumV);
    }
    const nu = Math.min(900, Math.max(8, Math.ceil((longU * scale * 1.25) / step)));
    const nv = Math.min(700, Math.max(6, Math.ceil((longV * scale * 1.25) / step)));
    for (let i = 0; i <= nu; i++) {
      for (let j = 0; j <= nv; j++) {
        const u = i / nu;
        const v = j / nv;
        const p = surface.at(u, v);
        if (p[3] <= 0) continue;
        const x = left + p[0] * scale;
        const y = top + p[1] * scale;
        if (x < 0 || y < 0 || x >= cols * cell || y >= rows * cell) continue;
        const col = Math.floor(x / cell);
        const row = Math.floor(y / cell);
        const at = row * cols + col;
        covered[at] |= 1 << (Math.floor((y / cell - row) * SUB) * SUB + Math.floor((x / cell - col) * SUB));
        if (p[2] <= depth[at]) continue;
        depth[at] = p[2];
        let lit = 1;
        if (surface.relief > 0) {
          const a = surface.at(u + 0.003, v);
          const b = surface.at(u, v + 0.003);
          const ax = a[0] - p[0];
          const ay = a[1] - p[1];
          const az = a[2] - p[2];
          const bx = b[0] - p[0];
          const by = b[1] - p[1];
          const bz = b[2] - p[2];
          let n = unit([ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx]);
          if (n[2] < 0) n = [-n[0], -n[1], -n[2]];
          const facing = Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
          lit = 1 - surface.relief + surface.relief * (0.08 + 1.1 * facing ** 1.5);
        }
        const near = clamp01(0.58 + p[2] * 1.7);
        light[at] = clamp01(p[3] * (surface.grain ? surface.grain(u, v) : 1) * lit * (0.42 + 0.68 * near));
      }
    }
  }

  const random = mulberry32(hashSeed(`${shape}:${seed}`));
  const dots: PrismDot[] = [];
  const empty: number[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = row % 2; col < cols; col += 2) {
      // The same numbers are drawn for every place, so one form's dots never depend on another's.
      const keep = random();
      const grain = random();
      const at = row * cols + col;
      let front = -Infinity;
      for (const [dx, dy] of GATHER) {
        if (col + dx >= 0 && col + dx < cols && row + dy >= 0 && row + dy < rows) front = Math.max(front, depth[at + dy * cols + dx]);
      }
      if (front === -Infinity) {
        empty.push(at);
        continue;
      }
      // Coverage of the whole place, and the light of the part in front.
      let share = 0;
      let lit = 0;
      let weights = 0;
      for (const [dx, dy, weight] of GATHER) {
        if (col + dx < 0 || col + dx >= cols || row + dy < 0 || row + dy >= rows) continue;
        const from = at + dy * cols + dx;
        const part = (ones(covered[from]) / (SUB * SUB)) * weight;
        share += part / 6;
        if (front - depth[from] > GAP_DEPTH) continue;
        lit += light[from] * part;
        weights += part;
      }
      if (share < 0.2 || !weights) continue;
      // A narrow gap where a nearer part passes in front, so crossings stay readable.
      let behind = false;
      for (let dy = -2; dy <= 2 && !behind; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (Math.abs(dx) + Math.abs(dy) > 2 || col + dx < 0 || col + dx >= cols || row + dy < 0 || row + dy >= rows) continue;
          if (depth[at + dy * cols + dx] - front > GAP_DEPTH) {
            behind = true;
            break;
          }
        }
      }
      if (behind) continue;
      const level = clamp01((lit / weights) ** 0.9 * (0.94 + 0.3 * grain));
      // Thin edges and shadows keep fewer dots.
      if (level < 0.045 || keep > (level / 0.22) * Math.min(1, share * 1.5)) continue;
      dots.push({ col, row, level, size: clamp01((0.56 + 0.44 * Math.min(1, share * 1.35)) * (0.84 + 0.16 * level)) });
    }
  }

  // A few strays close to the form, so its edge frays into the dark.
  if (dots.length) {
    let strays = 0;
    const reach = 7;
    for (let tries = empty.length; tries > 0 && strays < DUST; tries--) {
      // Take a place out of the list, so no two strays share one.
      const pick = Math.floor(random() * empty.length);
      const at = empty[pick];
      empty[pick] = empty[empty.length - 1];
      empty.pop();
      const col = at % cols;
      const row = (at - col) / cols;
      if (row * cell - top < 0.3 * scale) continue;
      const dx = Math.round((random() - 0.5) * 2 * reach);
      const dy = Math.round((random() - 0.8) * reach);
      const x = col + dx;
      const y = row + dy;
      if (x < 0 || y < 0 || x >= cols || y >= rows || depth[y * cols + x] === -Infinity) continue;
      dots.push({ col, row, level: 0.1 + 0.4 * random() * random(), size: 0.4 + 0.45 * random() });
      strays++;
    }
  }
  return dots;
}
