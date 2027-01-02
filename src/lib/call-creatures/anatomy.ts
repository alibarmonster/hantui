/**
 * Our three call creatures, `fish`, `ray` and `moth`, as 3D shapes: a body of 24 cross-sections
 * along a spine, plus fins and wings drawn as outlines (a leading and a trailing curve). Every
 * pose is a pure function of the swim phase, so a loop is seamless. No DOM.
 *
 * Local space: +x is the head, +y is up, +z is the creature's near side at heading 0.
 */

import {
  CREATURE_SECTIONS,
  type CallCreatureKind,
  type CreaturePose,
  type CreaturePoseOptions,
  type EyeSpot,
  type FinMarkStyle,
  type FinSurface,
  type SpineSection,
} from "@/lib/call-creatures/types";

const TAU = Math.PI * 2;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const finite = (v: number | undefined) => (Number.isFinite(v) ? (v as number) : 0);

type Point = readonly [number, number];
type Vec = readonly [number, number, number];

/** Smooth curve through `[u, value]` pairs with rising `u`. */
function profile(keys: readonly Point[], u: number): number {
  const last = keys.length - 1;
  let i = 0;
  while (i < last - 1 && u > keys[i + 1][0]) i++;
  const [u0, v0] = keys[i];
  const [u1, v1] = keys[i + 1];
  const span = u1 - u0;
  const t = clamp((u - u0) / span, 0, 1);
  const before = keys[Math.max(0, i - 1)];
  const after = keys[Math.min(last, i + 2)];
  const m0 = ((v1 - before[1]) / (u1 - before[0])) * span;
  const m1 = ((after[1] - v0) / (after[0] - u0)) * span;
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * v0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * v1 + (t3 - t2) * m1;
}

/** Smooth curve through 2D points, `t` from 0 (first) to 1 (last). */
function curve(points: readonly Point[], t: number): Point {
  const last = points.length - 1;
  const f = clamp(t, 0, 1) * last;
  const i = Math.min(last - 1, Math.floor(f));
  const k = f - i;
  const k2 = k * k;
  const k3 = k2 * k;
  const a = points[Math.max(0, i - 1)];
  const b = points[i];
  const c = points[i + 1];
  const d = points[Math.min(last, i + 2)];
  const at = (n: 0 | 1) =>
    0.5 * (2 * b[n] + (c[n] - a[n]) * k + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * k2 + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * k3);
  return [at(0), at(1)];
}

interface FinSpec {
  readonly name: string;
  readonly style: FinMarkStyle;
  readonly rows: number;
  readonly cols: number;
  readonly density?: number;
  /** Local position for `rn` (0 leading edge, 1 trailing edge) and `cn` (0 root, 1 tip). */
  readonly at: (rn: number, cn: number) => Vec;
}

interface BodySpec {
  readonly nose: number;
  readonly tail: number;
  readonly center: (u: number) => Vec;
  readonly halfWidth: (u: number) => number;
  readonly halfHeight: (u: number) => number;
}

interface Built {
  readonly body: BodySpec;
  readonly fins: readonly FinSpec[];
  readonly eyes: readonly EyeSpot[];
  readonly tag: Vec;
}

/* ------------------------------------------------------------------------------------- fish */

const FISH_TOP: readonly Point[] = [
  [0, 0.008], [0.035, 0.058], [0.1, 0.152], [0.2, 0.282], [0.33, 0.366], [0.46, 0.348], [0.62, 0.242], [0.8, 0.116], [0.92, 0.07], [1, 0.082],
];
const FISH_BOTTOM: readonly Point[] = [
  [0, 0.008], [0.035, 0.048], [0.1, 0.12], [0.2, 0.226], [0.33, 0.3], [0.46, 0.29], [0.62, 0.196], [0.8, 0.094], [0.92, 0.064], [1, 0.08],
];
const FISH_WIDTH: readonly Point[] = [
  [0, 0.01], [0.035, 0.064], [0.1, 0.15], [0.2, 0.232], [0.33, 0.25], [0.46, 0.21], [0.62, 0.14], [0.8, 0.07], [0.92, 0.04], [1, 0.036],
];

const FISH_NOSE = 1.07;
const FISH_TAIL = -0.8;

function buildFish(phase: number, level: number): Built {
  const vigor = 0.9 + level * 0.35;
  /** Sideways swim wave at a point along x: it grows toward the tail and runs backward. */
  const wave = (x: number) => {
    const u = (FISH_NOSE - x) / (FISH_NOSE - FISH_TAIL);
    const amp = (0.01 + 0.15 * Math.pow(Math.max(0, u - 0.1), 1.8)) * vigor;
    return amp * Math.sin(TAU * (phase - 0.8 * u));
  };
  const centerY = (u: number) => (profile(FISH_TOP, u) - profile(FISH_BOTTOM, u)) / 2;
  const halfHeight = (u: number) => (profile(FISH_TOP, u) + profile(FISH_BOTTOM, u)) / 2;

  const body: BodySpec = {
    nose: FISH_NOSE,
    tail: FISH_TAIL,
    center: (u) => {
      const x = FISH_NOSE + (FISH_TAIL - FISH_NOSE) * u;
      return [x, centerY(u), wave(x)];
    },
    halfWidth: (u) => profile(FISH_WIDTH, u),
    halfHeight,
  };

  /** A flat fin in the body's middle plane, between two curves, following the swim wave. */
  const median = (name: string, style: FinMarkStyle, lead: readonly Point[], trail: readonly Point[], rows = 9, cols = 11): FinSpec => ({
    name,
    style,
    rows,
    cols,
    at: (rn, cn) => {
      const a = curve(lead, cn);
      const b = curve(trail, cn);
      let x = a[0] + (b[0] - a[0]) * rn;
      const y = a[1] + (b[1] - a[1]) * rn;
      const z = wave(x);
      if (style === "tail") {
        // Seen from the side a beating tail shortens and stretches; the two lobes lag each other.
        const lag = name === "tail-upper" ? 0.76 : 0.88;
        x = -0.74 + (x + 0.74) * (0.84 + 0.2 * Math.cos(TAU * (phase - lag)));
      }
      return [x, y, z];
    },
  });

  const fins: FinSpec[] = [
    median("tail-upper", "tail", [[-0.72, 0.076], [-0.92, 0.2], [-1.13, 0.43], [-1.47, 0.62]], [[-0.88, -0.04], [-1.12, 0.06], [-1.3, 0.28], [-1.47, 0.62]], 11, 13),
    median("tail-lower", "tail", [[-0.72, -0.074], [-0.92, -0.19], [-1.11, -0.39], [-1.4, -0.54]], [[-0.88, 0.04], [-1.12, -0.06], [-1.26, -0.26], [-1.4, -0.54]], 11, 13),
    median("dorsal", "fin", [[0.48, 0.31], [0.29, 0.53], [0.05, 0.68], [-0.25, 0.7]], [[-0.07, 0.27], [-0.05, 0.41], [-0.1, 0.55], [-0.25, 0.7]]),
    median("dorsal-rear", "fin", [[-0.32, 0.15], [-0.45, 0.28], [-0.66, 0.33]], [[-0.55, 0.09], [-0.55, 0.19], [-0.66, 0.33]], 7, 7),
    median("anal", "fin", [[-0.22, -0.16], [-0.37, -0.33], [-0.62, -0.4]], [[-0.52, -0.1], [-0.51, -0.23], [-0.62, -0.4]], 7, 7),
  ];

  for (const side of [-1, 1] as const) {
    const tag = side > 0 ? "near" : "far";
    // Pectoral fin: rooted behind the gill, swept back, down and away from the body.
    fins.push({
      name: `pectoral-${tag}`,
      style: "fin",
      rows: 8,
      cols: 10,
      at: (rn, cn) => {
        const a = curve([[0.52, -0.08], [0.33, -0.32], [-0.02, -0.52]], cn);
        const b = curve([[0.24, -0.06], [0.06, -0.23], [-0.02, -0.52]], cn);
        const beat = Math.sin(TAU * (phase + (side > 0 ? 0 : 0.5) - 0.18 * cn));
        const x = a[0] + (b[0] - a[0]) * rn;
        const y = a[1] + (b[1] - a[1]) * rn + 0.07 * cn * beat;
        return [x, y, wave(x) + side * (0.21 + 0.46 * cn + 0.04 * cn * beat)];
      },
    });
    fins.push({
      name: `pelvic-${tag}`,
      style: "fin",
      rows: 6,
      cols: 7,
      at: (rn, cn) => {
        const a = curve([[0.14, -0.23], [0.01, -0.39], [-0.2, -0.45]], cn);
        const b = curve([[-0.1, -0.22], [-0.09, -0.33], [-0.2, -0.45]], cn);
        const x = a[0] + (b[0] - a[0]) * rn;
        return [x, a[1] + (b[1] - a[1]) * rn, wave(x) + side * (0.1 + 0.14 * cn)];
      },
    });
  }

  const eyeU = 0.13;
  const eyeX = FISH_NOSE + (FISH_TAIL - FISH_NOSE) * eyeU;
  const eyes = ([-1, 1] as const).map((side) => ({
    x: eyeX,
    y: centerY(eyeU) + halfHeight(eyeU) * 0.24,
    z: wave(eyeX) + side * profile(FISH_WIDTH, eyeU) * 0.98,
    nx: 0.42,
    ny: 0.1,
    nz: side * 0.9,
    radius: 0.05,
  }));

  return { body, fins, eyes, tag: [0.06, -0.05, wave(0.06)] };
}

/* -------------------------------------------------------------------------------------- ray */

function buildRay(phase: number, level: number): Built {
  const vigor = 0.9 + level * 0.3;
  const heave = 0.035 * vigor * Math.sin(TAU * (phase - 0.3));
  const NOSE = 0.6;
  const TAIL = -0.56;
  const top: readonly Point[] = [[0, 0.04], [0.14, 0.11], [0.38, 0.17], [0.68, 0.11], [1, 0.035]];
  const width: readonly Point[] = [[0, 0.14], [0.12, 0.19], [0.38, 0.29], [0.66, 0.18], [0.86, 0.08], [1, 0.035]];

  const body: BodySpec = {
    nose: NOSE,
    tail: TAIL,
    center: (u) => [NOSE + (TAIL - NOSE) * u, heave + 0.02 * Math.sin(Math.PI * u), 0],
    halfWidth: (u) => profile(width, u),
    halfHeight: (u) => profile(top, u) * 0.72,
  };

  const fins: FinSpec[] = [];
  for (const side of [-1, 1] as const) {
    const tag = side > 0 ? "near" : "far";
    fins.push({
      name: `wing-${tag}`,
      style: "wing",
      rows: 14,
      cols: 18,
      at: (rn, cn) => {
        const lead = profile([[0, 0.5], [0.26, 0.37], [0.58, 0.16], [0.82, -0.1], [1, -0.47]], cn);
        const trail = profile([[0, -0.46], [0.22, -0.32], [0.55, -0.3], [0.82, -0.36], [1, -0.49]], cn);
        const beat = Math.sin(TAU * (phase - 0.26 * cn - 0.1 * rn));
        const lift = 0.4 * vigor * Math.pow(cn, 1.5) * beat;
        const reach = 0.14 + 1.22 * cn * (1 - 0.08 * Math.abs(beat));
        return [lead + (trail - lead) * rn, heave + lift + 0.03 * Math.sin(Math.PI * rn) * (1 - cn), side * reach];
      },
    });
    fins.push({
      name: `horn-${tag}`,
      style: "thin",
      rows: 5,
      cols: 8,
      at: (rn, cn) => {
        const p = curve([[0.52, 0.12], [0.74, 0.15], [0.88, 0.09]], cn);
        const half = 0.055 * (1 - 0.75 * cn);
        return [p[0], heave - 0.01, side * (p[1] + (rn - 0.5) * 2 * half)];
      },
    });
    fins.push({
      name: `pelvic-${tag}`,
      style: "fin",
      rows: 6,
      cols: 6,
      at: (rn, cn) => {
        const a = curve([[-0.36, 0.06], [-0.48, 0.2], [-0.66, 0.24]], cn);
        const b = curve([[-0.54, 0.02], [-0.62, 0.09], [-0.66, 0.24]], cn);
        return [a[0] + (b[0] - a[0]) * rn, heave, side * (a[1] + (b[1] - a[1]) * rn)];
      },
    });
  }

  fins.push({
    name: "whip",
    style: "thin",
    rows: 4,
    cols: 24,
    at: (rn, cn) => {
      const half = (0.038 * (1 - cn) + 0.012) * (rn - 0.5) * 2;
      const swing = 0.16 * cn * vigor * Math.sin(TAU * (phase - 0.55 - 0.7 * cn));
      return [TAIL - 1.22 * cn, heave + half * 0.6 + 0.02 * Math.sin(TAU * (phase - cn)) * cn, swing + half];
    },
  });

  const eyes = ([-1, 1] as const).map((side) => ({ x: 0.47, y: heave + 0.08, z: side * 0.17, nx: 0.25, ny: 0.75, nz: side * 0.6, radius: 0.04 }));

  return { body, fins, eyes, tag: [-0.04, heave + 0.16, 0] };
}

/* ------------------------------------------------------------------------------------- moth */

function buildMoth(phase: number, level: number): Built {
  const vigor = 0.9 + level * 0.3;
  const heave = -0.04 * vigor * Math.sin(TAU * phase);
  const NOSE = 0.5;
  const TAIL = -0.64;
  const radius: readonly Point[] = [[0, 0.045], [0.08, 0.1], [0.17, 0.076], [0.3, 0.15], [0.45, 0.088], [0.63, 0.122], [0.82, 0.085], [1, 0.012]];

  const body: BodySpec = {
    nose: NOSE,
    tail: TAIL,
    center: (u) => [NOSE + (TAIL - NOSE) * u, heave - 0.06 * u * u, 0],
    halfWidth: (u) => profile(radius, u),
    halfHeight: (u) => profile(radius, u) * 0.9,
  };

  const foreAngle = 0.12 + 0.46 * vigor * Math.sin(TAU * phase);
  const hindAngle = 0.06 + 0.4 * vigor * Math.sin(TAU * (phase - 0.08));
  /** A point on a wing: `reach` out from the body, raised by the beat angle, the tip lagging. */
  const beat = (x: number, reach: number, angle: number, side: number, cn: number): Vec => {
    const a = angle - 0.16 * cn * cn * vigor * Math.cos(TAU * phase);
    return [x, heave + 0.04 + reach * Math.sin(a), side * (0.07 + reach * Math.cos(a))];
  };

  const fins: FinSpec[] = [];
  for (const side of [-1, 1] as const) {
    const tag = side > 0 ? "near" : "far";
    fins.push({
      name: `forewing-${tag}`,
      style: "fore",
      rows: 14,
      cols: 16,
      at: (rn, cn) => {
        const lead = profile([[0, 0.24], [0.28, 0.43], [0.64, 0.57], [0.87, 0.57], [1, 0.38]], cn);
        const trail = profile([[0, -0.03], [0.3, -0.06], [0.62, -0.01], [0.87, 0.13], [1, 0.36]], cn);
        return beat(lead + (trail - lead) * rn, 1.2 * cn, foreAngle, side, cn);
      },
    });
    fins.push({
      name: `hindwing-${tag}`,
      style: "hind",
      rows: 14,
      cols: 13,
      at: (rn, cn) => {
        const lead = profile([[0, -0.01], [0.4, -0.03], [0.74, -0.1], [1, -0.36]], cn);
        const trail = profile([[0, -0.36], [0.3, -0.68], [0.6, -0.77], [0.85, -0.65], [1, -0.38]], cn);
        return beat(lead + (trail - lead) * rn, 0.84 * cn, hindAngle, side, cn * 0.8);
      },
    });
    fins.push({
      name: `streamer-${tag}`,
      style: "thin",
      rows: 4,
      cols: 12,
      at: (rn, cn) => {
        const p = curve([[-0.66, 0.38], [-0.86, 0.45], [-1.0, 0.43], [-1.12, 0.51]], cn);
        const half = 0.05 * (1 - 0.6 * cn) + 0.03 * Math.sin(Math.PI * Math.max(0, cn - 0.6) * 2.5);
        const [x, y, z] = beat(p[0], p[1], hindAngle, side, 0.4 + 0.4 * cn);
        return [x, y, z + side * (rn - 0.5) * 2 * half];
      },
    });
    fins.push({
      name: `antenna-${tag}`,
      style: "thin",
      rows: 4,
      cols: 12,
      at: (rn, cn) => {
        const p = curve([[0.46, 0.05], [0.62, 0.12], [0.72, 0.22], [0.74, 0.34]], cn);
        const half = 0.014 + 0.036 * Math.sin(Math.PI * Math.pow(cn, 1.6));
        return [p[0] - (rn - 0.5) * half, heave + 0.08 + 0.12 * Math.sin(Math.PI * 0.6 * cn), side * (p[1] + (rn - 0.5) * 2 * half)];
      },
    });
  }

  const eyes = ([-1, 1] as const).map((side) => ({ x: 0.42, y: heave + 0.07, z: side * 0.075, nx: 0.4, ny: 0.6, nz: side * 0.6, radius: 0.034 }));

  return { body, fins, eyes, tag: [-0.04, heave + 0.16, 0] };
}

/* ------------------------------------------------------------------------------------- pose */

/**
 * The 3D pose of a creature at one instant: 24 cross-sections, its fins and eyes. Seamless for
 * `phase` modulo 1, and finite for any input.
 */
export function creaturePose(kind: CallCreatureKind, options: CreaturePoseOptions): CreaturePose {
  const raw = finite(options.phase) % 1;
  const phase = raw < 0 ? raw + 1 : raw;
  const heading = finite(options.heading);
  const pitch = finite(options.pitch);
  const roll = finite(options.roll);
  const level = clamp(finite(options.level), 0, 1);

  const cosR = Math.cos(roll);
  const sinR = Math.sin(roll);
  const cosP = Math.cos(pitch);
  const sinP = Math.sin(pitch);
  const cosH = Math.cos(heading);
  const sinH = Math.sin(heading);
  /** Roll about x, pitch about z, then heading about the vertical. */
  const turn = (x: number, y: number, z: number): [number, number, number] => {
    const y1 = y * cosR - z * sinR;
    const z1 = y * sinR + z * cosR;
    const x2 = x * cosP - y1 * sinP;
    const y2 = x * sinP + y1 * cosP;
    return [x2 * cosH - z1 * sinH, y2, x2 * sinH + z1 * cosH];
  };

  const built = kind === "ray" ? buildRay(phase, level) : kind === "moth" ? buildMoth(phase, level) : buildFish(phase, level);

  const centers: Vec[] = [];
  for (let i = 0; i < CREATURE_SECTIONS; i++) centers.push(built.body.center(i / (CREATURE_SECTIONS - 1)));

  const sections: SpineSection[] = centers.map((c, i) => {
    const u = i / (CREATURE_SECTIONS - 1);
    const prev = centers[Math.max(0, i - 1)];
    const next = centers[Math.min(CREATURE_SECTIONS - 1, i + 1)];
    // Tangent toward the tail, then a right axis and an up axis square to it.
    let tx = next[0] - prev[0];
    let ty = next[1] - prev[1];
    let tz = next[2] - prev[2];
    const tl = Math.hypot(tx, ty, tz) || 1;
    tx /= tl;
    ty /= tl;
    tz /= tl;
    const rl = Math.hypot(tz, tx) || 1;
    const rx = tz / rl;
    const rz = -tx / rl;
    const ux = ty * rz;
    const uy = tz * rx - tx * rz;
    const uz = -ty * rx;
    const [x, y, z] = turn(c[0], c[1], c[2]);
    const t = turn(tx, ty, tz);
    const r = turn(rx, 0, rz);
    const up = turn(ux, uy, uz);
    return {
      u,
      x,
      y,
      z,
      tx: t[0],
      ty: t[1],
      tz: t[2],
      rx: r[0],
      ry: r[1],
      rz: r[2],
      ux: up[0],
      uy: up[1],
      uz: up[2],
      halfWidth: built.body.halfWidth(u),
      halfHeight: built.body.halfHeight(u),
    };
  });

  const fins: FinSurface[] = built.fins.map((spec) => {
    const points = new Float32Array(spec.rows * spec.cols * 3);
    for (let r = 0; r < spec.rows; r++) {
      for (let c = 0; c < spec.cols; c++) {
        const local = spec.at(r / (spec.rows - 1), c / (spec.cols - 1));
        points.set(turn(local[0], local[1], local[2]), (r * spec.cols + c) * 3);
      }
    }
    return { name: spec.name, style: spec.style, rows: spec.rows, cols: spec.cols, density: spec.density ?? 1, points };
  });

  const eyes: EyeSpot[] = built.eyes.map((eye) => {
    const [x, y, z] = turn(eye.x, eye.y, eye.z);
    const [nx, ny, nz] = turn(eye.nx, eye.ny, eye.nz);
    return { x, y, z, nx, ny, nz, radius: eye.radius };
  });

  const [ax, ay, az] = turn(built.tag[0], built.tag[1], built.tag[2]);
  return { kind, phase, heading, pitch, roll, level, sections, fins, eyes, tagAnchor: { x: ax, y: ay, z: az } };
}
