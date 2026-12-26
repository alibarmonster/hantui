import { add3, cross3, dot3, lerp3, norm3, scale3, sub3, EngravingEngine, type EngravingGroupName, type EngravingRole, type EngravingScene, type Vec3 } from "../../src/lib/hatch";
import { createRandom } from "../../src/lib/random";
import { EYE, SUN, ramp, darkness, gapFor, mean, solid } from "./shared";

type Quad = readonly [Vec3, Vec3, Vec3, Vec3];
type Pt = readonly [number, number];

/** A coursed stone lighthouse and its keeper's cottage on a layered rock point, seen from the sea. */
export function buildLighthouseScene(): EngravingScene {
  const WIDTH = 1200;
  const HEIGHT = 760;
  const HORIZON = 520;
  const engine = new EngravingEngine({
    id: "lighthouse",
    width: WIDTH,
    height: HEIGHT,
    eye: EYE,
    focal: 1200,
    centerX: 600,
    horizonY: HORIZON,
    sun: SUN,
    seed: "hantui-lighthouse",
    // The page takes over at the lower left, along the bottom and on both sides.
    fade: (x, y) =>
      Math.min(
        ramp((x - 30) / 240),
        ramp((WIDTH - x) / 70),
        ramp((HEIGHT - y) / 52),
        ramp((Math.hypot(x / 520, (HEIGHT - y) / 300) - 0.5) / 0.6),
        // Room for the headline and the buttons.
        Math.max(ramp((x - 420) / 70), ramp((y - 372) / 26)),
        Math.max(ramp((x - 440) / 80), ramp((y - 250) / 80)),
      ),
  });
  const rnd = createRandom("lighthouse-scene");
  const at = (x: number, y: number, depth: number) => engine.unproject(x, y, depth);
  const screen = (p: Vec3): Pt => {
    const q = engine.project(p);
    return q ? [q[0], q[1]] : [-1000, -1000];
  };
  /** World point over screen column `x`, at a depth and a height above the sea. */
  const over = (x: number, depth: number, height: number): Vec3 => [((x - 600) * depth) / 1200, height, -depth];

  const stroke = (
    points: readonly Vec3[],
    width = 0.7,
    opacity = 0.85,
    role: EngravingRole = "detail",
    group: EngravingGroupName = "near",
  ) => engine.line(points, { group, role, width, opacity });
  const edge = (points: readonly Vec3[], width = 1.2, group: EngravingGroupName = "near") =>
    stroke(points, width, 0.92, "outline", group);
  const loop = (points: readonly Vec3[], width = 1.1, group: EngravingGroupName = "near") =>
    edge([...points, points[0]], width, group);

  const occlude = (quad: Quad, inside: Vec3, group: EngravingGroupName = "near") => {
    const [a, b, c, d] = quad;
    engine.surface((u, v) => lerp3(lerp3(a, b, u), lerp3(d, c, u), v), { group, inside, hatch: false });
  };
  const angleOf = (a: Vec3, b: Vec3) => {
    const [x0, y0] = screen(a);
    const [x1, y1] = screen(b);
    return (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
  };
  /** Strokes of one tone inside a flat polygon, with a crossing layer where it is dark. */
  const shade = (points: readonly Vec3[], tone: number, angle: number, opacity = 1, length?: number, group: EngravingGroupName = "near") => {
    if (tone < 0.07) return;
    engine.plane(points, {
      group,
      angle,
      spacing: gapFor(tone),
      length: length ?? (tone < 0.4 ? 0.3 + tone : 1),
      anchor: rnd.chance(0.75) ? 0 : 1,
      width: 0.45,
      opacity: (0.55 + tone * 0.35) * opacity,
    });
    if (tone > 0.6) {
      engine.plane(points, { group, angle: angle + 36, spacing: gapFor(tone) * (2.8 - tone * 1.8), width: 0.45, opacity: 0.65 * opacity, role: "shade" });
    }
  };

  /* ---------------- tower geometry: everything round about one axis */
  const AXIS = over(852, 40, 0);
  const round = (r: number, a: number, y: number): Vec3 => [AXIS[0] + Math.sin(a) * r, y, AXIS[2] + Math.cos(a) * r];
  const VIEW = Math.atan2(-AXIS[0], -AXIS[2]);
  /** Angles of the two silhouettes at a radius. */
  const limb = (r: number): Pt => {
    const half = Math.acos(r / Math.hypot(AXIS[0], AXIS[2]));
    return [VIEW - half, VIEW + half];
  };
  const toneAt = (a: number) => darkness([Math.sin(a), 0, Math.cos(a)]);
  const arc = (r: number, y: number, from: number, to: number, steps = 24): Vec3[] =>
    Array.from({ length: steps + 1 }, (_, i) => round(r, from + ((to - from) * i) / steps, y));
  const rimAt = (r: number, y: number) => arc(r, y, ...limb(r), 36);

  /** A band of revolution between two heights; returns a patch on it. */
  const drum = (y0: number, y1: number, r0: number, r1: number) => {
    engine.surface((u, v) => round(r0 + (r1 - r0) * v, u * Math.PI * 2, y0 + (y1 - y0) * v), {
      group: "near",
      inside: round(0, 0, (y0 + y1) / 2),
      nu: 64,
      hatch: false,
    });
    return (a: number, v: number) => round(r0 + (r1 - r0) * v, a, y0 + (y1 - y0) * v);
  };
  /** A molding ring: outlined at both lips, with a row of upright strokes that follow the light. */
  const molding = (y0: number, y1: number, r0: number, r1: number, weight: number, width = 1.1) => {
    const point = drum(y0, y1, r0, r1);
    const [from, to] = limb(Math.max(r0, r1));
    edge(rimAt(r0, y0), width);
    edge(rimAt(r1, y1), width);
    for (const a of limb(r0)) edge([round(r0, a, y0), round(r1, a, y1)], width);
    for (let a = from + 0.03; a < to; ) {
      const tone = ramp(toneAt(a) + weight);
      if (tone > 0.08) stroke([point(a, 0.12), point(a + 0.008, tone < 0.4 ? 0.55 : 0.9)], 0.5, 0.45 + tone * 0.45, "hatch");
      a += gapFor(tone) / (r0 * 30);
    }
  };

  const BASE = 4.8;
  const FOOT = 5.5;
  const NECK = 13.35;
  const radius = (y: number) => 1.62 + 0.8 * Math.pow(1 - (y - FOOT) / (NECK - FOOT), 1.35);

  /* openings cut into the shaft: the courses stop at their surrounds */
  const windows = [
    { a: -0.42, sill: 7.9 },
    { a: 0.2, sill: 11.45 },
  ];
  const DOOR = { a: -0.3, half: 0.62, spring: 6.55 };
  const WIN = { half: 0.34, tall: 0.82 };
  const blocked = (a: number, y0: number, y1: number): Pt | null => {
    const openings = [
      { a: DOOR.a, half: (DOOR.half + 0.3) / radius(6), low: BASE, high: DOOR.spring + DOOR.half + 0.3 },
      ...windows.map((w) => ({ a: w.a, half: (WIN.half + 0.2) / radius(w.sill), low: w.sill - 0.2, high: w.sill + WIN.tall + WIN.half + 0.24 })),
    ];
    for (const o of openings) {
      if (y1 > o.low + 0.05 && y0 < o.high - 0.05 && Math.abs(a - o.a) < o.half) return [o.a - o.half, o.a + o.half];
    }
    return null;
  };
  /** An arc along a course that breaks at the openings. */
  const courseLine = (y: number, width: number, opacity: number, role: EngravingRole, inset: number) => {
    const [from, to] = limb(radius(y));
    let run: Vec3[] = [];
    for (let i = 0; i <= 90; i++) {
      const a = from + inset + ((to - from - inset * 2) * i) / 90;
      if (blocked(a, y - 0.02, y + 0.02)) {
        if (run.length > 1) stroke(run, width, opacity, role);
        run = [];
      } else run.push(round(radius(y), a, y));
    }
    if (run.length > 1) stroke(run, width, opacity, role);
  };

  /* shaft: courses of single stones, each shaded on its own */
  engine.surface((u, v) => round(radius(FOOT + (NECK - FOOT) * v), u * Math.PI * 2, FOOT + (NECK - FOOT) * v), {
    group: "near",
    inside: round(0, 0, 10),
    nu: 64,
    nv: 8,
    hatch: false,
  });
  const BELT = { y0: 10.05, y1: 10.6 };
  const courses = (bottom: number, top: number, count: number) => {
    const tall = (top - bottom) / count;
    for (let c = 0; c < count; c++) {
      const y0 = bottom + c * tall;
      const y1 = y0 + tall;
      const [from, to] = limb(radius(y0));
      if (c > 0) {
        courseLine(y0, 0.7, 0.8, "detail", 0);
        courseLine(y0 - 0.05, 0.45, 0.5, "hatch", 0.03);
      }
      const length = 1.25 / radius(y0);
      let a = from;
      let next = from + length * (c % 2 ? 0.5 : 1) * rnd.range(0.7, 1.1);
      while (a < to - 0.01) {
        const a1 = to - next < length * 0.35 ? to : next;
        const mid = (a + a1) / 2;
        if (a1 < to - 0.02 && !blocked(a1, y0, y1)) stroke([round(radius(y0), a1, y0), round(radius(y1), a1, y1)], 0.65, 0.75);
        let left = a + 0.02;
        let right = a1 - 0.02;
        const cut = blocked(mid, y0, y1) ?? blocked(left, y0, y1) ?? blocked(right, y0, y1);
        if (cut) {
          if (mid < (cut[0] + cut[1]) / 2) right = Math.min(right, cut[0]);
          else left = Math.max(left, cut[1]);
        }
        if (right - left > 0.04) {
          // The gallery throws its shadow over the top courses.
          const tone = ramp(toneAt((left + right) / 2) * 0.93 + (y1 > NECK - 0.6 ? 0.28 : 0) + rnd.range(-0.07, 0.07));
          const low = y0 + tall * 0.1;
          const high = y1 - tall * 0.2;
          const quad = [round(radius(low), left, low), round(radius(low), right, low), round(radius(high), right, high), round(radius(high), left, high)];
          shade(quad, tone, 90 + rnd.range(8, 24) * (rnd.chance(0.8) ? -1 : 0.6));
          if (rnd.chance(0.22)) {
            const b = rnd.range(left, right - 0.03);
            const h = y0 + tall * rnd.range(0.3, 0.65);
            stroke([round(radius(h), b, h), round(radius(h), b + rnd.range(0.02, 0.06), h + rnd.range(-0.05, 0.08))], 0.5, 0.6);
          }
        }
        a = a1;
        next = a1 + length * rnd.range(0.75, 1.25);
      }
    }
    for (const side of [0, 1] as const) {
      edge(Array.from({ length: 9 }, (_, i) => {
        const y = bottom + ((top - bottom) * i) / 8;
        return round(radius(y), limb(radius(y))[side], y);
      }), 1.3);
    }
  };
  courses(FOOT, BELT.y0, 10);
  courses(BELT.y1, NECK, 6);

  /* plinth */
  for (const [y0, y1, r] of [
    [BASE, 5.3, 2.72],
    [5.3, FOOT, 2.56],
  ] as const) {
    molding(y0, y1, r, r - 0.06, y0 === BASE ? 0.06 : -0.1);
    if (y0 === BASE) {
      for (let a = limb(r)[0] + 0.2; a < limb(r)[1]; a += 0.46) {
        if (Math.abs(a - DOOR.a) > 0.4) stroke([round(r, a, y0), round(r - 0.06, a, y1)], 0.9, 0.9, "outline");
      }
    }
  }

  /* carved belt course: a bed, a frieze of beads and leaves, and a drip mold */
  const beltR = radius(BELT.y0);
  molding(BELT.y0, BELT.y0 + 0.14, beltR + 0.02, beltR + 0.14, 0.3, 0.9);
  drum(BELT.y0 + 0.14, BELT.y1 - 0.14, beltR + 0.07, beltR + 0.05);
  molding(BELT.y1 - 0.14, BELT.y1, beltR + 0.2, beltR + 0.18, -0.1, 1);
  {
    const r = beltR + 0.09;
    const mid = (BELT.y0 + BELT.y1) / 2;
    const [from, to] = limb(r);
    const step = 0.21;
    for (let a = from + 0.06; a < to - 0.04; a += step) {
      const p = (da: number, dy: number) => round(r, a + da / r, mid + dy);
      edge(Array.from({ length: 11 }, (_, i) => {
        const t = (i / 10) * Math.PI * 2;
        return p(Math.cos(t) * 0.085, Math.sin(t) * 0.1);
      }), 0.7);
      stroke([p(0, -0.05), p(0, 0.05)], 0.9, 0.9);
      stroke([p(0.12, -0.11), p(0.2, 0), p(0.12, 0.11)], 0.55, 0.8);
      if (toneAt(a) > 0.55) stroke([p(0.14, -0.11), p(0.27, 0.11)], 0.5, 0.75, "hatch");
    }
  }

  /** A point on the wall in front of an opening: `q` across, `y` up, `out` proud of the stone. */
  const onWall = (centre: number, q: number, y: number, out: number): Vec3 => round(radius(Math.max(FOOT, y)) + out, centre + q / radius(Math.max(FOOT, y)), y);
  const archOf = (centre: number, half: number, sill: number, spring: number, out: number): Vec3[] => [
    onWall(centre, -half, sill, out),
    ...Array.from({ length: 13 }, (_, k) => {
      const t = Math.PI * (1 - k / 12);
      return onWall(centre, Math.cos(t) * half, spring + Math.sin(t) * half, out);
    }),
    onWall(centre, half, sill, out),
  ];
  const voussoirs = (outer: readonly Vec3[], inner: readonly Vec3[], tone: number) => {
    for (let k = 1; k < outer.length - 1; k += 1) stroke([inner[k], outer[k]], 0.7, 0.85);
    for (let k = 0; k < outer.length - 1; k += 1) {
      shade([inner[k], inner[k + 1], outer[k + 1], outer[k]], ramp(tone + (k > 7 ? 0.2 : -0.08)), 62, 0.9, 0.7);
    }
  };

  for (const w of windows) {
    const spring = w.sill + WIN.tall;
    const outer = archOf(w.a, WIN.half + 0.2, w.sill, spring, 0.07);
    const inner = archOf(w.a, WIN.half, w.sill, spring, 0.07);
    edge(outer, 1.1);
    edge(inner, 1.2);
    voussoirs(outer, inner, toneAt(w.a) * 0.6);
    // Deep reveal on the left jamb, black glass behind a frame.
    const glass = archOf(w.a, WIN.half - 0.06, w.sill, spring - 0.02, 0.03);
    for (const [angle, gap] of [
      [90, 1.5],
      [40, 2.4],
    ] as const) {
      engine.plane(glass, { group: "near", angle, spacing: gap, width: 0.7, opacity: 0.9, role: angle === 90 ? "hatch" : "shade" });
    }
    stroke([onWall(w.a, -0.12, w.sill, 0.05), onWall(w.a, -0.12, spring + 0.24, 0.05)], 0.8, 0.9);
    for (let y = w.sill + 0.1; y < spring + 0.2; y += 0.13) {
      stroke([onWall(w.a, -WIN.half + 0.03, y, 0.06), onWall(w.a, -0.14, y + 0.05, 0.05)], 0.5, 0.7, "hatch");
    }
    const sill = [onWall(w.a, -WIN.half - 0.3, w.sill, 0.2), onWall(w.a, WIN.half + 0.3, w.sill, 0.2), onWall(w.a, WIN.half + 0.3, w.sill - 0.17, 0.2), onWall(w.a, -WIN.half - 0.3, w.sill - 0.17, 0.2)] as const;
    occlude(sill, round(0, 0, w.sill));
    loop(sill, 1);
    shade([sill[3], sill[2], onWall(w.a, WIN.half + 0.18, w.sill - 0.45, 0.02), onWall(w.a, -WIN.half - 0.1, w.sill - 0.36, 0.02)], 0.55, 65);
  }

  /* door: stone surround, plank leaf, strap hinges and two steps */
  {
    const outer = archOf(DOOR.a, DOOR.half + 0.28, FOOT - 0.55, DOOR.spring, 0.14);
    const inner = archOf(DOOR.a, DOOR.half, FOOT - 0.55, DOOR.spring, 0.14);
    for (let k = 0; k < outer.length - 1; k += 1) occlude([inner[k], inner[k + 1], outer[k + 1], outer[k]], round(0, 0, 6));
    occlude([inner[0], inner[inner.length - 1], onWall(DOOR.a, DOOR.half, DOOR.spring, 0.14), onWall(DOOR.a, -DOOR.half, DOOR.spring, 0.14)], round(0, 0, 6));
    edge(outer, 1.2);
    edge(inner, 1.3);
    voussoirs(outer, inner, 0.3);
    for (const y of [5.45, 6, 6.5]) {
      for (const s of [-1, 1]) stroke([onWall(DOOR.a, s * DOOR.half, y, 0.15), onWall(DOOR.a, s * (DOOR.half + 0.28), y, 0.15)], 0.7, 0.85);
    }
    for (let q = -DOOR.half + 0.16; q < DOOR.half; q += 0.17) {
      const top = DOOR.spring + Math.sqrt(Math.max(0, DOOR.half * DOOR.half - q * q)) - 0.04;
      stroke([onWall(DOOR.a, q, BASE + 0.17, 0.17), onWall(DOOR.a, q, top, 0.17)], 0.8, 0.9);
      for (let y = BASE + 0.3; y < top - 0.15; y += 0.14) stroke([onWall(DOOR.a, q - 0.12, y, 0.17), onWall(DOOR.a, q - 0.02, y + 0.06, 0.17)], 0.5, 0.7, "hatch");
    }
    for (const y of [5.35, 6.3]) {
      edge([onWall(DOOR.a, -DOOR.half, y, 0.2), onWall(DOOR.a, 0.2, y, 0.2), onWall(DOOR.a, 0.34, y + 0.08, 0.2)], 1.3);
    }
    edge([onWall(DOOR.a, 0.3, 5.75, 0.2), onWall(DOOR.a, 0.4, 5.75, 0.2)], 1.4);
  }

  /* gallery: corbels, slab and railing */
  const NECK_R = radius(NECK);
  molding(NECK - 0.12, NECK + 0.08, NECK_R + 0.04, NECK_R + 0.12, 0.25, 0.9);
  drum(NECK + 0.08, NECK + 0.7, NECK_R + 0.02, NECK_R + 0.02);
  {
    const [from, to] = limb(NECK_R);
    for (let a = from; a < to; a += 0.05) stroke([round(NECK_R + 0.03, a, NECK + 0.14), round(NECK_R + 0.03, a + 0.01, NECK + 0.66)], 0.5, 0.45 + toneAt(a) * 0.45, "hatch");
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2 + 0.12;
      if (Math.cos(a - VIEW) < 0.06) continue;
      const side = (da: number): Vec3[] => [
        round(NECK_R, a + da, NECK + 0.04),
        round(NECK_R + 0.22, a + da, NECK + 0.16),
        round(NECK_R + 0.3, a + da, NECK + 0.44),
        round(NECK_R + 0.62, a + da, NECK + 0.56),
        round(NECK_R + 0.62, a + da, NECK + 0.72),
        round(NECK_R, a + da, NECK + 0.72),
      ];
      const left = side(-0.055);
      const right = side(0.055);
      for (let i = 0; i < 4; i++) occlude([left[i], right[i], right[i + 1], left[i + 1]], round(0, 0, NECK + 0.4));
      occlude([left[0], left[1], left[4], left[5]], round(NECK_R, a, NECK + 0.6));
      const flank = a > VIEW ? right : left;
      occlude([right[0], right[1], right[4], right[5]], round(NECK_R, a, NECK + 0.6));
      edge(left.slice(0, 5), 1);
      edge(right.slice(0, 5), 1);
      stroke([left[2], right[2]], 0.7, 0.85);
      shade([flank[0], flank[1], flank[2], flank[3], flank[4], flank[5]], 0.62, 75);
      shade([left[0], right[0], right[3], left[3]], ramp(toneAt(a) + 0.15), 8, 0.9);
    }
  }
  const DECK = NECK + 0.72;
  const GALLERY = 2.36;
  molding(DECK, DECK + 0.14, GALLERY - 0.08, GALLERY, 0.3, 1.1);
  molding(DECK + 0.14, DECK + 0.42, GALLERY + 0.07, GALLERY + 0.07, -0.12, 1.2);
  const FLOOR = DECK + 0.42;

  /* lantern: stone curb, glazing bars, the blue lens, cornice */
  const LR = 1.28;
  const GLASS0 = FLOOR + 0.62;
  const GLASS1 = GLASS0 + 1.9;
  molding(FLOOR, GLASS0, LR + 0.08, LR + 0.04, 0.05, 1);
  molding(GLASS1, GLASS1 + 0.16, LR + 0.06, LR + 0.1, 0.2, 1);
  molding(GLASS1 + 0.16, GLASS1 + 0.4, LR + 0.26, LR + 0.22, -0.05, 1.2);
  {
    const bars = 10;
    for (let k = 0; k < bars; k++) {
      const a = VIEW + ((k - 4.5) / bars) * Math.PI * 2 + 0.06;
      if (Math.cos(a - VIEW) < 0.02) continue;
      edge([round(LR, a, GLASS0), round(LR, a, GLASS1)], 1.1);
      stroke([round(LR, a + 0.05, GLASS0), round(LR, a + 0.05, GLASS1)], 0.5, 0.7);
      // Glints on the panes.
      if (k % 3 === 1) {
        stroke([round(LR, a + 0.16, GLASS1 - 0.75), round(LR, a + 0.34, GLASS1 - 0.2)], 0.45, 0.6, "hatch");
        stroke([round(LR, a + 0.2, GLASS1 - 0.95), round(LR, a + 0.3, GLASS1 - 0.62)], 0.45, 0.6, "hatch");
      }
    }
    edge([round(LR, limb(LR)[0], GLASS0), round(LR, limb(LR)[0], GLASS1)], 1.3);
    edge([round(LR, limb(LR)[1], GLASS0), round(LR, limb(LR)[1], GLASS1)], 1.3);
    stroke(arc(LR, GLASS0 + 1.45, ...limb(LR)), 0.8, 0.85);
  }
  const LAMP = GLASS0 + 0.98;
  {
    const blue = (points: readonly Vec3[], width: number, opacity = 0.95) =>
      engine.line(points, { group: "accent", role: "accent", width, opacity, keep: true });
    const profile = (y: number) => 0.72 * Math.sqrt(Math.max(0.05, 1 - Math.pow((y - LAMP) / 0.98, 2)));
    for (let i = -6; i <= 6; i++) {
      const y = LAMP + i * 0.13;
      blue(arc(profile(y), y, VIEW - Math.PI / 2, VIEW + Math.PI / 2, 16), Math.abs(i) < 2 ? 1.3 : 0.9);
    }
    for (const a of [-1.45, -0.7, 0, 0.7, 1.45]) {
      blue(Array.from({ length: 13 }, (_, i) => {
        const y = LAMP - 0.8 + (1.6 * i) / 12;
        return round(profile(y), VIEW + a, y);
      }), 0.7, 0.8);
    }
    edge([round(0.3, VIEW - 1.57, GLASS0), round(0.3, VIEW - 1.57, LAMP - 0.82)], 1);
    edge([round(0.3, VIEW + 1.57, GLASS0), round(0.3, VIEW + 1.57, LAMP - 0.82)], 1);
  }

  /* railing, in front of the lantern */
  {
    const r = GALLERY - 0.08;
    const [from, to] = limb(r);
    for (const [y, width] of [
      [FLOOR + 1.02, 1.2],
      [FLOOR + 0.9, 0.6],
      [FLOOR + 0.16, 0.7],
    ] as const) {
      stroke(arc(r, y, from, to, 40), width, 0.9, width > 1 ? "outline" : "detail");
    }
    for (let k = 0; k <= 16; k++) {
      // Even on screen rather than even in angle, so the sides do not clot.
      const a = VIEW + Math.asin(-0.99 + (1.98 * k) / 16);
      edge([round(r, a, FLOOR), round(r, a, FLOOR + 1.02)], k % 4 === 0 ? 1.2 : 0.75);
      if (k % 4 === 0) {
        edge([round(r, a - 0.02, FLOOR + 1.05), round(r, a, FLOOR + 1.16), round(r, a + 0.02, FLOOR + 1.05)], 1.1);
      }
    }
  }

  /* ribbed dome, vent ball, finial and weather vane */
  const DOME0 = GLASS1 + 0.4;
  const domeAt = (a: number, t: number) => round((LR + 0.14) * Math.cos(t * 1.36), a, DOME0 + 1.35 * Math.sin(t * 1.36));
  engine.surface((u, v) => domeAt(u * Math.PI * 2, v), { group: "near", inside: round(0, 0, DOME0), nu: 40, nv: 8, hatch: false });
  {
    const ribs = 14;
    const top = DOME0 + 1.35 * Math.sin(1.36);
    for (let k = 0; k < ribs; k++) {
      const a = VIEW + ((k - ribs / 2 + 0.5) / ribs) * Math.PI * 2;
      if (Math.cos(a - VIEW) < -0.02) continue;
      const rib = (o: number) => Array.from({ length: 11 }, (_, i) => domeAt(a + o, i / 10));
      edge(rib(0), 1);
      stroke(rib(0.06), 0.5, 0.75);
      const tone = ramp(toneAt(a + Math.PI / ribs) + 0.08);
      const rows = Math.round(3 + tone * 9);
      for (let j = 0; j < rows; j++) {
        const t = (j + 0.6) / (rows + 0.6);
        stroke([domeAt(a + 0.08, t), domeAt(a + Math.PI / ribs, t - 0.015), domeAt(a + (Math.PI * 2) / ribs - 0.01, t)], 0.45, 0.45 + tone * 0.45, "hatch");
      }
    }
    for (const side of [0, 1] as const) edge(Array.from({ length: 11 }, (_, i) => domeAt(limb((LR + 0.14) * Math.cos((i / 10) * 1.36))[side], i / 10)), 1.3);
    edge(rimAt(LR + 0.14, DOME0), 1.1);
    drum(top, top + 0.3, 0.3, 0.27);
    edge(rimAt(0.3, top), 1);
    edge(rimAt(0.34, top + 0.3), 1.2);
    for (const a of limb(0.3)) edge([round(0.3, a, top), round(0.3, a, top + 0.3)], 1);
    const centre = round(0, 0, top + 0.62);
    const ball = (r: number, from = 0, to = 1) =>
      Array.from({ length: 17 }, (_, i) => {
        const t = (from + ((to - from) * i) / 16) * Math.PI * 2;
        return add3(centre, [Math.cos(t) * r, Math.sin(t) * r, 0.3]);
      });
    edge(ball(0.3), 1.2);
    stroke(ball(0.21, 0.72, 1.08), 0.8, 0.9);
    stroke(ball(0.13, 0.75, 1.05), 0.6, 0.85);
    const up = (y: number, x = 0): Vec3 => add3(centre, [x, y, 0.3]);
    edge([up(0.3), up(1.5)], 1.2);
    edge([up(1.02, -0.55), up(1.02, 0.45)], 0.9);
    loop([up(1.02, 0.45), up(1.2, 0.72), up(1.02, 0.66), up(0.84, 0.72)], 0.9);
    edge([up(1.14, -0.42), up(1.02, -0.66), up(0.9, -0.42)], 0.9);
    edge([up(1.5, -0.06), up(1.66), up(1.5, 0.06), up(1.5, -0.06)], 1);
  }

  /* ---------------- keeper's cottage with a slate roof */
  {
    const origin = over(986, 39.8, BASE);
    const yaw = -0.36;
    const ax: Vec3 = [Math.cos(yaw), 0, Math.sin(yaw)];
    const bz: Vec3 = [Math.sin(yaw), 0, -Math.cos(yaw)];
    const L = 4.9;
    const W = 3.6;
    const EAVE = 2.7;
    const RIDGE = 4.65;
    /** `u` along the front, `v` up, `w` back into the house. */
    const p = (u: number, v: number, w: number): Vec3 => add3(add3(origin, add3(scale3(ax, u), scale3(bz, w))), [0, v, 0]);
    const inside = p(L / 2, 1.5, W / 2);

    const wall = (point: (u: number, v: number) => Vec3, length: number, height: (u: number) => number, tone: number) => {
      const rows = Math.ceil(RIDGE / 0.34);
      for (let c = 0; c < rows; c++) {
        const y0 = c * 0.34;
        const y1 = y0 + 0.34;
        // Stones stop where the gable slopes in.
        const spanAt = (y: number): Pt | null => {
          let lo: number | null = null;
          let hi = 0;
          for (let i = 0; i <= 80; i++) {
            const u = (i / 80) * length;
            if (height(u) >= y - 0.001) {
              lo ??= u;
              hi = u;
            }
          }
          return lo === null ? null : [lo, hi];
        };
        const low = spanAt(y0);
        if (!low) break;
        const high = spanAt(y1) ?? [(low[0] + low[1]) / 2, (low[0] + low[1]) / 2];
        if (c > 0) stroke([point(low[0], y0), point(low[1], y0)], 0.6, 0.7);
        let u = low[0];
        let next = u + rnd.range(0.35, 0.9);
        while (u < low[1] - 0.05) {
          const u1 = low[1] - next < 0.3 ? low[1] : next;
          if (u1 < high[1] && u1 > high[0]) stroke([point(u1, y0), point(u1, y1)], 0.55, 0.7);
          const t = ramp(tone + rnd.range(-0.08, 0.1) + (y1 > EAVE - 0.4 && y0 < EAVE ? 0.22 : 0));
          shade(
            [
              point(Math.max(u + 0.06, low[0]), y0 + 0.05),
              point(Math.min(u1 - 0.05, low[1]), y0 + 0.05),
              point(Math.min(u1 - 0.05, high[1]), y1 - 0.07),
              point(Math.max(u + 0.06, high[0]), y1 - 0.07),
            ],
            t,
            90 + rnd.range(-24, -6),
          );
          u = u1;
          next = u1 + rnd.range(0.55, 1.1);
        }
      }
    };

    const front = (u: number, v: number) => p(u, v, 0);
    const gable = (u: number, v: number) => p(0, v, W - u);
    occlude([front(0, 0), front(L, 0), front(L, EAVE), front(0, EAVE)], inside);
    occlude([gable(0, 0), gable(W, 0), gable(W, EAVE), gable(0, EAVE)], inside);
    occlude([gable(0, EAVE), gable(W / 2, RIDGE), gable(W / 2, RIDGE), gable(W, EAVE)], inside);

    /** An opening with a frame, a lintel, dark glass and a sill. */
    const opening = (face: (u: number, v: number, out: number) => Vec3, u0: number, v0: number, w: number, h: number, door: boolean) => {
      const q = (u: number, v: number, out = 0.06): Vec3 => face(u, v, out);
      const rect = [q(u0, v0), q(u0 + w, v0), q(u0 + w, v0 + h), q(u0, v0 + h)] as const;
      occlude(rect, inside);
      loop(rect, 1.2);
      const lintel = [q(u0 - 0.14, v0 + h, 0.09), q(u0 + w + 0.14, v0 + h, 0.09), q(u0 + w + 0.2, v0 + h + 0.24, 0.09), q(u0 - 0.2, v0 + h + 0.24, 0.09)] as const;
      occlude(lintel, inside);
      loop(lintel, 0.9);
      shade(lintel, 0.3, 60);
      if (door) {
        for (let x = 0.18; x < w; x += 0.18) stroke([q(u0 + x, v0), q(u0 + x, v0 + h)], 0.8, 0.85);
        shade(rect, 0.45, 96, 0.9, 1);
        edge([q(u0 + w * 0.72, v0 + h * 0.48), q(u0 + w * 0.82, v0 + h * 0.48)], 1.4);
        return;
      }
      for (const [angle, gap] of [
        [90, 1.6],
        [42, 2.6],
      ] as const) {
        engine.plane(rect, { group: "near", angle, spacing: gap, width: 0.65, opacity: 0.88, role: angle === 90 ? "hatch" : "shade" });
      }
      edge([q(u0 + w / 2, v0, 0.08), q(u0 + w / 2, v0 + h, 0.08)], 0.9);
      edge([q(u0, v0 + h / 2, 0.08), q(u0 + w, v0 + h / 2, 0.08)], 0.9);
      const sill = [q(u0 - 0.14, v0, 0.14), q(u0 + w + 0.14, v0, 0.14), q(u0 + w + 0.14, v0 - 0.14, 0.14), q(u0 - 0.14, v0 - 0.14, 0.14)] as const;
      occlude(sill, inside);
      loop(sill, 0.9);
    };
    const onFront = (u: number, v: number, out: number) => p(u, v, -out);
    const onGable = (u: number, v: number, out: number) => p(-out, v, W - u);

    opening(onFront, 0.4, 0.9, 0.82, 1.05, false);
    opening(onFront, 1.95, 0, 0.95, 1.9, true);
    opening(onFront, 3.55, 0.9, 0.82, 1.05, false);
    opening(onGable, 1.4, 0.95, 0.8, 1, false);
    opening(onGable, 1.55, 3.1, 0.5, 0.55, false);
    wall(front, L, () => EAVE, 0.3);
    wall(gable, W, (u) => EAVE + (RIDGE - EAVE) * (1 - Math.abs(u - W / 2) / (W / 2)), 0.1);
    loop([front(0, 0), front(L, 0), front(L, EAVE), front(0, EAVE)], 1.3);
    edge([gable(0, 0), gable(0, EAVE)], 1.3);
    edge([gable(0, 0), gable(W, 0)], 1.1);
    for (let v = 0.1; v < EAVE - 0.2; v += 0.34) stroke([front(0.04, v), front(0.36, v), front(0.36, v + 0.3)], 0.8, 0.8);

    // Slate roof: the front slope, row on row, with verge boards on the gable.
    const roof = (u: number, t: number): Vec3 => p(u, EAVE - 0.18 + (RIDGE + 0.08 - EAVE + 0.18) * t, -0.3 + (W / 2 + 0.3) * t);
    occlude([roof(-0.28, 0), roof(L + 0.28, 0), roof(L + 0.28, 1), roof(-0.28, 1)], inside);
    occlude([roof(-0.28, 1), roof(L + 0.28, 1), p(L + 0.28, EAVE - 0.18, W + 0.3), p(-0.28, EAVE - 0.18, W + 0.3)], inside);
    const rows = 9;
    for (let r = 0; r < rows; r++) {
      const t0 = r / rows;
      const t1 = (r + 1) / rows;
      edge([roof(-0.28, t0), roof(L + 0.28, t0)], r === 0 ? 1.3 : 0.7);
      for (let u = -0.28 + (r % 2 ? 0.18 : 0.36); u < L + 0.2; u += 0.36) stroke([roof(u, t0), roof(u, t1)], 0.55, 0.8);
      shade([roof(-0.28, t0 + 0.01), roof(L + 0.28, t0 + 0.01), roof(L + 0.28, t0 + 0.058), roof(-0.28, t0 + 0.058)], 0.6 + rnd.range(-0.04, 0.06), 68, 1, 1);
    }
    edge([roof(-0.28, 0), p(-0.28, EAVE - 0.34, -0.3), p(L + 0.28, EAVE - 0.34, -0.3), roof(L + 0.28, 0)], 1);
    edge([roof(-0.28, 1), roof(L + 0.28, 1)], 1.3);
    stroke([p(-0.28, RIDGE + 0.15, W / 2), p(L + 0.28, RIDGE + 0.15, W / 2)], 1, 0.9, "outline");
    for (const drop of [0, 0.2]) {
      edge([p(-0.28, EAVE - 0.18 - drop, -0.3), p(-0.28, RIDGE + 0.08 - drop, W / 2), p(-0.28, EAVE - 0.18 - drop, W + 0.3)], drop ? 0.8 : 1.3);
    }

    // Chimney with a cap and two pots.
    const chimney = (u0: number, u1: number, v0: number, v1: number, w0: number, w1: number) => {
      const quad = (v: number): Vec3[] => [p(u0, v, w0), p(u1, v, w0), p(u1, v, w1), p(u0, v, w1)];
      solid(engine, quad(v0), quad(v1), { group: "near" });
    };
    chimney(3.45, 4.2, RIDGE - 0.55, RIDGE + 0.85, W / 2 - 0.35, W / 2 + 0.2);
    chimney(3.36, 4.29, RIDGE + 0.85, RIDGE + 1.03, W / 2 - 0.44, W / 2 + 0.29);
    for (const u of [3.6, 4.0]) {
      loop([p(u - 0.11, RIDGE + 1.03, W / 2), p(u + 0.11, RIDGE + 1.03, W / 2), p(u + 0.08, RIDGE + 1.42, W / 2), p(u - 0.08, RIDGE + 1.42, W / 2)], 1);
    }
  }

  /* ---------------- the rock: tilted masses of stone, each a row of clean broken faces and a ledge */
  /** Screen column, depth and height of a corner on the upper edge; a mass reaches down to the sea. */
  type Crag = readonly [x: number, depth: number, height: number];
  const masses: readonly (readonly Crag[])[] = [
    // The waterline skerries.
    [[560, 36, 0.1], [596, 33.6, 1.15], [640, 32, 0.95], [676, 33.4, 0.4]],
    [[660, 34, 0.5], [690, 31.6, 1.5], [752, 30.8, 1.2], [790, 33, 1.9], [852, 31.4, 0.85], [884, 33.2, 0.4]],
    [[868, 34, 0.6], [896, 31.2, 1.55], [950, 30.4, 1.75], [996, 32.8, 0.8], [1040, 30.6, 1.1], [1092, 31.8, 0.3]],
    [[1064, 33, 0.4], [1096, 30.6, 2.1], [1150, 30, 2.55], [1192, 32.4, 1.7], [1246, 30.4, 2.2]],
    // Middle shelf.
    [[624, 39, 0.3], [658, 35.6, 2.25], [712, 33.8, 2.7], [748, 35.8, 2.2], [806, 33.6, 2.55], [842, 36, 1.3]],
    [[800, 36.4, 2], [842, 33.8, 3.1], [912, 34.6, 2.7], [948, 33, 2.95], [1006, 35.6, 2.2], [1062, 33.4, 3.05], [1110, 35, 2.4]],
    [[1070, 36, 2.6], [1104, 33.4, 3.7], [1170, 34.8, 3.35], [1246, 33, 3.9]],
    // The head of the point, under the buildings.
    [[690, 39.4, 0.5], [706, 37.6, 3.5], [736, 35.8, 3.85], [768, 37.4, 4.8], [838, 36, 4.8], [884, 37.6, 4.55], [950, 35.6, 4.8], [1010, 37.6, 4.8], [1078, 36, 4.62], [1130, 37.8, 4.8], [1246, 36, 4.5]],
  ];
  const bedding = [0.75, 1.7, 2.75, 3.8];
  masses.forEach((crags, m) => {
    const local = createRandom(`mass-${m}`);
    const top = crags.map(([x, d, h]) => over(x, d, h));
    const bottom = crags.map(([x, d], i) => over(x + (i === 0 ? -14 : i === crags.length - 1 ? 12 : local.range(-16, 9)), d - 0.5, -0.3));
    const back = crags.map(([x, d, h]) => over(x, d + 3.2, h));
    for (let i = 0; i + 1 < crags.length; i++) {
      const quad = [bottom[i], bottom[i + 1], top[i + 1], top[i]] as const;
      const core = over((crags[i][0] + crags[i + 1][0]) / 2, crags[i][1] + 5, 0.3);
      occlude(quad, core);
      occlude([top[i], top[i + 1], back[i + 1], back[i]], core);
      let n = norm3(cross3(sub3(bottom[i + 1], bottom[i]), sub3(top[i], bottom[i])));
      if (dot3(n, sub3(mean(quad), core)) < 0) n = scale3(n, -1);
      const tone = ramp(darkness(n) * 1.02 - 0.08);
      /** A point on this face, `u` across and `v` from the sea to the lip. */
      const on = (u: number, v: number) => lerp3(lerp3(bottom[i], bottom[i + 1], u), lerp3(top[i], top[i + 1], u), v);
      // Strata dip across the whole point, so beds line up from face to face.
      const level = (u: number, h: number) => {
        const x = crags[i][0] + (crags[i + 1][0] - crags[i][0]) * u;
        const wanted = h + (x - 900) * 0.0016;
        const tall = lerp3(top[i], top[i + 1], u)[1];
        return (wanted + 0.3) / (tall + 0.3);
      };
      const cuts = [0, ...bedding.filter((h) => level(0.5, h) > 0.08 && level(0.5, h) < 0.88), 99];
      for (let k = 0; k + 1 < cuts.length; k++) {
        const low = (u: number) => (k === 0 ? 0 : ramp(level(u, cuts[k])));
        const high = (u: number) => (cuts[k + 1] === 99 ? 1 : ramp(level(u, cuts[k + 1])));
        const split = local.range(0.3, 0.7);
        const parts = Math.abs(crags[i + 1][0] - crags[i][0]) > 48 ? [0, split, 1] : [0, 1];
        const lean = local.range(-0.09, 0.09);
        for (let j = 0; j + 1 < parts.length; j++) {
          const u0 = parts[j] + (j > 0 ? lean : 0);
          const u1 = parts[j + 1] + (j + 2 < parts.length ? lean : 0);
          const b0 = parts[j] - (j > 0 ? lean : 0);
          const b1 = parts[j + 1] - (j + 2 < parts.length ? lean : 0);
          const face = [on(b0, low(b0)), on(b1, low(b1)), on(u1, high(u1)), on(u0, high(u0))] as const;
          const t = Math.min(0.74, ramp(tone + local.range(-0.1, 0.08) + 0.12 - k * 0.09));
          const fall = angleOf(lerp3(face[3], face[2], 0.5), lerp3(face[0], face[1], 0.5)) + local.range(-6, 6);
          shade([lerp3(face[0], face[3], 0.02), lerp3(face[1], face[2], 0.02), lerp3(face[2], face[1], 0.1), lerp3(face[3], face[0], 0.1)], t, fall);
          // The shadow under the lip, hanging in short strokes.
          if (t > 0.3) shade([lerp3(face[3], face[0], 0.26), lerp3(face[2], face[1], 0.2), face[2], face[3]], Math.min(0.8, t + 0.2), fall + 26, 0.85, 0.7);
          else stroke([lerp3(face[3], face[0], 0.09), lerp3(face[2], face[1], 0.07)], 0.55, 0.75);
          if (j > 0) edge([face[0], lerp3(face[0], face[3], 0.55), face[3]], 0.9);
          if (local.chance(0.18)) {
            const u = local.range(0.2, 0.8);
            const start = lerp3(face[3], face[2], u);
            const end = lerp3(face[0], face[1], u + local.range(-0.25, 0.25));
            stroke([start, add3(lerp3(start, end, 0.3), [local.range(-0.14, 0.14), 0, 0]), lerp3(start, end, local.range(0.5, 0.75))], 0.75, 0.9);
          }
        }
        if (k > 0) {
          const step = local.range(0.35, 0.65);
          const jog = local.range(0.01, 0.025);
          edge([on(0, low(0)), on(step, low(step)), on(step + 0.03, low(step + 0.03) + jog), on(local.range(0.82, 1), low(1) + jog * 0.5)], 0.9);
          stroke([on(0.05, low(0.05) - 0.035), on(local.range(0.5, 0.9), low(0.7) - 0.035)], 0.55, 0.7);
        }
      }
      const notch = lerp3(top[i], top[i + 1], local.range(0.35, 0.65));
      edge([top[i], add3(notch, [0, local.range(-0.1, 0.02), 0]), top[i + 1]], 1.3);
      const bulge = i === 0 ? 0 : local.range(0, 0.04);
      edge([bottom[i], lerp3(lerp3(bottom[i], top[i], 0.5), bottom[i + 1], bulge), top[i]], i === 0 ? 1.3 : 1);
      if (i + 2 === crags.length) edge([bottom[i + 1], top[i + 1]], 1.3);
    }
  });
  /* tufts of grass along the ledges */
  for (const [x, depth, y] of [
    [790, 36.8, 4.8],
    [944, 35.6, 4.8],
    [1100, 36.6, 4.66],
    [852, 33.8, 3.1],
    [1140, 30, 2.5],
  ] as const) {
    for (let i = 0; i < 7; i++) {
      const foot = over(x + (i - 3) * 2.6, depth, y - 0.05);
      stroke([foot, add3(foot, [(i - 3) * 0.04 + 0.04, rnd.range(0.14, 0.22), 0]), add3(foot, [(i - 3) * 0.085 + 0.12, rnd.range(0.22, 0.4), 0])], 0.6, 0.85);
    }
  }

  /* ---------------- landing stage, steps cut into the rock and a handrail */
  {
    const slab = (x0: number, x1: number, d0: number, d1: number, y0: number, y1: number, bias = 0) => {
      const quad = (y: number): Vec3[] => [over(x0, d0, y), over(x1, d0, y), over(x1, d1, y), over(x0, d1, y)];
      solid(engine, quad(y0), quad(y1), { group: "near", bias });
      const [a, b, , d] = quad(y0);
      const [e, f, , h] = quad(y1);
      edge([a, e, f, b, a], 1);
      edge([e, h, d, a], 0.9);
    };
    const STEPS = 14;
    /** Top front corner of the riser that starts step `i`, and the tread above it. */
    const FLIGHT = 29.4;
    const FOOTING = at(690, 692, FLIGHT)[1];
    const HEAD = at(812, 527, FLIGHT)[1];
    const rise = (HEAD - FOOTING) / STEPS;
    const nose = (i: number, dy = 0): Vec3 => over(690 + (i / STEPS) * 122, FLIGHT, FOOTING + i * rise + dy);
    for (let i = 0; i < STEPS; i++) {
      const a = nose(i);
      const b = nose(i, rise);
      const c = nose(i + 1);
      const flat: Vec3 = [c[0], b[1], c[2]];
      const down = (p: Vec3): Vec3 => [p[0], -0.2, p[2]];
      const back = (p: Vec3): Vec3 => [p[0] - 0.14, p[1] + 0.03, p[2] - 1];
      occlude([down(a), down(flat), flat, b], add3(a, [0, 0, -2]));
      occlude([b, flat, back(flat), back(b)], add3(a, [0, -1, -0.5]));
      edge([a, b, flat], 1.2);
      // The worn lip of the tread and the far end of it.
      stroke([add3(b, [0, -0.09, 0]), add3(flat, [0, -0.09, 0])], 0.6, 0.8);
      edge([b, back(b), back(flat)], 0.7);
      shade([add3(a, [0.02, 0.02, 0]), add3(a, [0.16, 0.02, 0]), add3(b, [0.16, -0.1, 0]), add3(b, [0.02, -0.1, 0])], 0.55, 75);
    }
    // Cheek wall: coursed stones filling the whole flank under the flight.
    edge([nose(0, -0.36), nose(STEPS, -0.36)], 1);
    stroke([nose(0, -0.46), nose(STEPS, -0.46)], 0.6, 0.75);
    edge([nose(STEPS, -0.3), over(812, FLIGHT, 0.1)], 1.2);
    const slope = (HEAD - FOOTING) / 122;
    const onWall = (x: number, y: number) => over(x, FLIGHT, y);
    const TALL = 0.4;
    for (let c = 0, y1 = HEAD - 0.46; y1 > 0.45; c++, y1 -= TALL) {
      const y0 = y1 - TALL;
      /** Where the sloping top of the wall crosses a height, as a screen column. */
      const reach = (y: number) => Math.max(690, 690 + (y + 0.46 - FOOTING) / slope);
      stroke([onWall(reach(y0), y0), onWall(812, y0)], 0.65, 0.75);
      let x = reach(y0);
      let next = x + rnd.range(10, 30) + (c % 2) * 6;
      while (x < 810) {
        const x1 = 812 - next < 9 ? 812 : next;
        if (x1 < 812 && x1 > reach(y1)) stroke([onWall(x1, y0), onWall(x1, y1)], 0.6, 0.75);
        const left = Math.max(x + 2, reach(y0) + 3);
        const right = x1 - 1.5;
        if (right - left > 3) {
          shade(
            [onWall(left, y0 + 0.05), onWall(right, y0 + 0.05), onWall(right, y1 - 0.08), onWall(Math.min(right, Math.max(left, reach(y1) + 2)), y1 - 0.08)],
            0.2 + rnd.range(0, 0.18) + (x1 > 790 ? 0.2 : 0),
            90 + rnd.range(-24, -8),
          );
        }
        x = x1;
        next = x1 + rnd.range(18, 34);
      }
    }
    const head = [nose(STEPS), over(846, FLIGHT, HEAD), over(846, FLIGHT, HEAD - 0.3), nose(STEPS, -0.3)] as const;
    occlude(head, add3(head[0], [0, 0, -2]));
    loop(head, 1.1);
    shade([head[3], head[2], over(838, FLIGHT, HEAD - 0.62), nose(STEPS - 0.6, -0.62)], 0.6, 70);
    const rail = (i: number) => nose(i, rise);
    for (let i = 0; i < STEPS; i += 3) edge([rail(i), add3(rail(i), [0, 0.95, 0])], 1.1);
    edge(Array.from({ length: 5 }, (_, i) => add3(rail(i * 3), [0, 0.95, 0])), 1.3);
    stroke(Array.from({ length: 5 }, (_, i) => add3(rail(i * 3), [0, 0.55, 0])), 0.7, 0.85);
    // Planked landing on piles.
    for (const [x, depth] of [
      [622, 29.3],
      [660, 29.2],
      [696, 29.1],
      [624, 30.7],
    ] as const) {
      slab(x - 4, x + 4, depth, depth + 0.3, -0.2, FOOTING - 0.22, 0.12);
    }
    slab(610, 704, 29, 30.9, FOOTING - 0.24, FOOTING, -0.05);
    for (let x = 620; x < 704; x += 10) stroke([over(x, 29, FOOTING + 0.01), over(x + 3, 30.9, FOOTING + 0.01)], 0.6, 0.8);
  }
  /* mooring posts with caps, rope bands and a slack line */
  const posts = [
    [566, 30.6, 1.3],
    [596, 28.8, 1.05],
    [532, 33.4, 1.1],
  ] as const;
  for (const [x, depth, tall] of posts) {
    const centre = over(x, depth, 0);
    const ring = (y: number, r: number): Vec3[] =>
      [
        [-r, 0.4 * r],
        [0.2 * r, r],
        [r, -0.1 * r],
        [-0.2 * r, -r],
      ].map(([dx, dz]) => add3(centre, [dx, y, dz]));
    solid(engine, ring(-0.2, 0.24), ring(tall, 0.19), { group: "near", across: true, bias: 0.05 });
    solid(engine, ring(tall, 0.25), ring(tall + 0.14, 0.2), { group: "near" });
    const [a, b, c] = ring(-0.2, 0.245);
    const [d, e, f] = ring(tall, 0.195);
    for (const line of [
      [a, d],
      [b, e],
      [c, f],
    ]) edge(line, 1.1);
    for (const h of [0.68, 0.74, 0.8]) edge(ring(tall * h, 0.23).slice(0, 3), 1);
  }
  const rope = (from: Vec3, to: Vec3, sag: number) =>
    edge(Array.from({ length: 13 }, (_, i) => add3(lerp3(from, to, i / 12), [0, -4 * (i / 12) * (1 - i / 12) * sag, 0])), 0.8);
  rope(over(566, 30.6, 0.9), over(622, 29.3, 0.6), 0.35);
  rope(over(532, 33.4, 0.8), over(566, 30.6, 0.9), 0.3);

  /* ---------------- breaking water at the foot: white heaps that hide what is behind them */
  {
    const foot: readonly (readonly [number, number, number])[] = [
      [556, 33, 26], [590, 32, 40], [640, 31, 30], [690, 30.6, 22], [730, 29.1, 30], [776, 29, 40], [814, 29.2, 24], [860, 30.4, 34], [906, 30, 48], [958, 29.4, 36],
      [1006, 30.6, 24], [1042, 29.6, 40], [1094, 29.8, 52], [1148, 29, 40], [1196, 29.6, 30], [1240, 29.4, 30],
    ];
    for (const [x, depth, half] of foot) {
      const tall = 0.2 + half * 0.006 + rnd.range(0, 0.1);
      // Three rounded billows, the middle one tallest.
      const heap: Vec3[] = [];
      const billows = [
        [-1, -0.34, 0.62],
        [-0.34, 0.4, 1],
        [0.4, 1, 0.5],
      ] as const;
      for (const [a, b, share] of billows) {
        const puff = Array.from({ length: 9 }, (_, i) => {
          const t = i / 8;
          return over(x + half * (a + (b - a) * t), depth, 0.04 + tall * share * Math.sqrt(Math.sin(Math.PI * (0.04 + 0.92 * t))));
        });
        heap.push(...puff);
        stroke(puff.slice(0, 8), 0.65, 0.85);
        stroke(puff.slice(2, 6).map((q) => add3(q, [0.05, -0.13, 0])), 0.45, 0.65, "hatch");
      }
      for (let i = 0; i + 1 < heap.length; i++) {
        occlude([[heap[i][0], -0.25, heap[i][2]], [heap[i + 1][0], -0.25, heap[i + 1][2]], heap[i + 1], heap[i]], over(x, depth + 3, 0));
      }
      for (let k = 0; k < 4; k++) {
        const u = rnd.range(-0.8, 0.8);
        const spray = over(x + u * half, depth - 0.1, tall * (1 - u * u) + rnd.range(0.1, 0.45));
        stroke([spray, add3(spray, [rnd.range(-0.02, 0.05), 0.04, 0])], 0.9, 0.7);
      }
      const wash = (dy: number, a: number, b: number) =>
        stroke([over(x + a * half, depth - 0.2, dy + 0.04), over(x + ((a + b) / 2) * half, depth - 0.3, dy), over(x + b * half, depth - 0.2, dy + 0.02)], 0.5, 0.7, "hatch");
      wash(-0.06, -0.9, 0.5);
      wash(-0.2, -0.4, 1.1);
    }
  }

  /* ---------------- swell: rows of long rolling crests with short strokes down their near faces */
  {
    const local = createRandom("swell");
    let y = HORIZON + 14;
    for (let row = 0; y < 752; row++) {
      const near = (y - HORIZON) / 232;
      const depth = 6000 / (y - HORIZON);
      let x = local.range(-60, 90);
      while (x < 640 - near * 40) {
        const long = local.range(70, 130) * (0.6 + near * 1.3);
        const lift = 1.6 + near * 7;
        const base = y + local.range(-4, 4) * (0.6 + near * 2);
        const curve = (dy: number, from: number, to: number) =>
          Array.from({ length: 9 }, (_, i) => {
            const t = from + ((to - from) * i) / 8;
            // A wave leans forward: it peaks past the middle.
            return at(x + long * t, base + dy - Math.pow(Math.sin(Math.PI * Math.pow(t, 1.35)), 2) * lift, depth);
          });
        stroke(curve(0, 0, 1), 0.6 + near * 0.4, 0.82, "detail", "mid");
        stroke(curve(2 + near * 2, 0.34, 0.92), 0.5, 0.65, "hatch", "mid");
        stroke(curve(4.5 + near * 4, 0.52, 1.08), 0.45, 0.55, "hatch", "mid");
        if (near > 0.35 && x > 230) {
          for (let t = 0.5; t < 0.86; t += 4.5 / long) {
            const top = base - Math.pow(Math.sin(Math.PI * Math.pow(t, 1.35)), 2) * lift;
            stroke([at(x + long * t, top + 1.6, depth), at(x + long * t - 2 - near * 4, top + 3 + near * 7, depth)], 0.45, 0.6, "hatch", "mid");
          }
        }
        x += long * local.range(0.85, 1.7);
      }
      y += (12 + near * 26) * local.range(0.8, 1.2);
    }
  }
  engine.water({ group: "mid", top: 540, bottom: 752 });

  /* ---------------- far headlands on the horizon */
  const far = (points: readonly Pt[], width: number, opacity: number, role: EngravingRole = "detail", depth = 260) =>
    engine.line(
      points.map(([x, y]) => at(x, y, depth)),
      { group: "far", role, width, opacity },
    );
  const headland = (ridge: readonly Pt[], depth: number, opacity: number) => {
    const height = (x: number) => {
      for (let i = 0; i + 1 < ridge.length; i++) {
        const [x0, y0] = ridge[i];
        const [x1, y1] = ridge[i + 1];
        if (x >= x0 && x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0 || 1);
      }
      return HORIZON;
    };
    far(ridge, 0.8, opacity, "outline", depth);
    for (let x = ridge[0][0] + 4; x < ridge[ridge.length - 1][0]; x += 3.4) {
      const y = height(x);
      const deep = HORIZON - y;
      if (deep < 4) continue;
      const slope = height(x + 8) - height(x - 8);
      if (slope > 1 || rnd.chance(0.3)) far([[x, y + 2], [x - 2.5, y + Math.min(deep - 1, 5 + slope * 1.4 + rnd.range(0, 7))]], 0.45, opacity * 0.85, "hatch", depth);
      if (deep > 16 && rnd.chance(0.25)) far([[x, y + deep * 0.6], [x + rnd.range(5, 12), y + deep * 0.62]], 0.45, opacity * 0.7, "hatch", depth);
    }
    far([[ridge[0][0], HORIZON], [ridge[ridge.length - 1][0], HORIZON]], 0.7, opacity, "outline", depth);
  };
  headland([[40, 516], [86, 502], [132, 497], [170, 486], [214, 483], [262, 492], [306, 489], [352, 501], [388, 505], [398, 516], [412, 518]], 280, 0.7);
  headland([[300, 519], [352, 510], [420, 508], [466, 500], [492, 501], [502, 514], [520, 517], [528, 520]], 230, 0.85);
  // A beacon post and two roofs out on the headland.
  far([[176, 485], [178, 468], [182, 468], [184, 485]], 0.8, 0.8, "outline", 200);
  far([[175, 468], [180, 462], [185, 468], [175, 468]], 0.8, 0.8, "outline", 200);
  far([[214, 483], [214, 476], [222, 470], [230, 476], [230, 485]], 0.7, 0.75, "outline", 200);
  far([[234, 486], [234, 480], [241, 475], [248, 480], [248, 488]], 0.7, 0.75, "outline", 200);
  for (let x = 30; x < 1190; ) {
    const long = rnd.range(30, 110);
    far([[x, HORIZON + 0.5], [Math.min(1190, x + long), HORIZON + 0.5]], 0.5, 0.55, "detail", 300);
    x += long + rnd.range(3, 16);
  }

  /* ---------------- clouds in a few thin lines, and gulls */
  /** A streak of high cloud: a few long, slightly bowed lines. */
  const cloud = (x: number, y: number, w: number) => {
    for (const [dx, dy, share, opacity] of [
      [0, 0, 0.8, 0.62],
      [0.24, 6, 0.9, 0.55],
      [0.1, 12, 0.45, 0.45],
      [0.52, -6, 0.34, 0.45],
    ] as const) {
      far(
        Array.from({ length: 11 }, (_, i) => {
          const t = i / 10;
          return [x + w * (dx + share * t), y + dy - Math.sin(Math.PI * t) * 5 * share + t * 3] as const;
        }),
        0.55,
        opacity,
        "detail",
        320,
      );
    }
  };
  cloud(1000, 232, 150);
  cloud(566, 364, 130);
  cloud(948, 92, 120);
  const gull = (x: number, y: number, s: number, tilt: number) => {
    const p = (dx: number, dy: number) => at(x + (dx - dy * tilt) * s, y + (dy + dx * tilt) * s, 90);
    engine.line([p(-14, 1), p(-9, -4), p(-4, -4), p(0, 1)], { group: "mid", role: "outline", width: 0.9, opacity: 0.85 });
    engine.line([p(0, 1), p(4, -4), p(9, -4), p(15, 0)], { group: "mid", role: "outline", width: 0.9, opacity: 0.85 });
    engine.line([p(-3, 0), p(0, 3), p(4, 1)], { group: "mid", role: "detail", width: 0.7, opacity: 0.8 });
  };
  gull(668, 236, 1.25, -0.12);
  gull(716, 286, 0.85, 0.1);
  gull(636, 300, 0.65, -0.05);
  gull(1046, 172, 0.9, 0.16);

  /* ---------------- the beam: the only blue, long straight strokes from the lens */
  const source = screen(round(0, 0, LAMP));
  const ray = (to: Pt, start: number, width: number, opacity: number) => {
    const dx = to[0] - source[0];
    const dy = to[1] - source[1];
    const t = start / Math.hypot(dx, dy);
    engine.line(
      [at(source[0] + dx * t, source[1] + dy * t, 36), at(to[0], to[1], 36)],
      { group: "accent", role: "accent", width, opacity, keep: true },
    );
  };
  // Up and out, ending before the words begin.
  const until = (to: Pt, x: number): Pt => [x, source[1] + ((to[1] - source[1]) * (x - source[0])) / (to[0] - source[0])];
  ray(until([330, 4], 664), 40, 1.2, 1);
  ray(until([200, 6], 640), 40, 0.8, 0.65);
  ray(until([70, 12], 652), 40, 1.2, 1);
  // Past the buttons, down to the sea.
  ray([236, 436], 40, 1.2, 1);
  ray([286, 466], 40, 0.8, 0.65);
  ray([346, 490], 40, 1.2, 1);

  return engine.build();
}
