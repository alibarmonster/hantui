import fs from "node:fs";
import path from "node:path";
import {
  EngravingEngine,
  add3,
  cross3,
  dot3,
  lerp3,
  norm3,
  renderEngravingSvg,
  scale3,
  sub3,
  type EngravingGroupName,
  type EngravingScene,
  type Patch,
  type Vec3,
} from "../src/lib/hatch";
import { createRandom } from "../src/lib/random";

/**
 * Generates engraved SVG scenes into `src/lib/engravings/<id>.ts`.
 *
 * Usage:
 *   bun scripts/generate-engravings.ts footbridge
 *   bun scripts/generate-engravings.ts footbridge --proof /tmp/hantui-engraving
 */

const MAX_SEGMENTS = 8000;
const MAX_BYTES = 300 * 1024;
const OUT_DIR = path.join(process.cwd(), "src", "lib", "engravings");

/* ---------------------------------------------------------------------------- shared solids */

interface SolidStyle {
  readonly group: EngravingGroupName;
  readonly bias?: number;
  readonly spacing?: number;
}

const mean = (points: readonly Vec3[]): Vec3 =>
  scale3(points.reduce<Vec3>((sum, p) => add3(sum, p), [0, 0, 0]), 1 / points.length);

/** A six-faced solid from a bottom and a top quad, both listed in the same turning order. */
function solid(engine: EngravingEngine, bottom: readonly Vec3[], top: readonly Vec3[], style: SolidStyle): void {
  const inside = mean([...bottom, ...top]);
  const faces: [Vec3, Vec3, Vec3, Vec3][] = [0, 1, 2, 3].map((i) => [bottom[i], bottom[(i + 1) % 4], top[i], top[(i + 1) % 4]]);
  faces.push([bottom[0], bottom[1], bottom[3], bottom[2]], [top[0], top[1], top[3], top[2]]);
  for (const [a, b, c, d] of faces) {
    engine.surface((u, v) => lerp3(lerp3(a, b, u), lerp3(c, d, u), v), {
      group: style.group,
      inside,
      bias: style.bias,
      spacing: style.spacing,
      along: "v",
      edges: ["u0", "u1", "v0", "v1"],
    });
  }
}

/** A square-section member from `a` to `b`, tapering from `ra` to `rb`. */
function beam(engine: EngravingEngine, a: Vec3, b: Vec3, ra: number, rb: number, style: SolidStyle): void {
  const axis = norm3(sub3(b, a));
  const side = norm3(cross3(axis, Math.abs(axis[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]));
  const other = norm3(cross3(axis, side));
  const ring = (center: Vec3, r: number): Vec3[] =>
    [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ].map(([s, o]) => add3(center, add3(scale3(side, s * r), scale3(other, o * r))));
  solid(engine, ring(a, ra), ring(b, rb), style);
}

/* ---------------------------------------------------------------------------- footbridge scene */

/** An asymmetric A-frame cable-stayed footbridge on a boat-nosed pier, seen from low on the river. */
function buildFootbridgeScene(): EngravingScene {
  const WIDTH = 1200;
  const HEIGHT = 760;
  const ramp = (v: number) => Math.min(1, Math.max(0, v));

  const engine = new EngravingEngine({
    id: "footbridge",
    width: WIDTH,
    height: HEIGHT,
    eye: [0, 5, 0],
    focal: 1200,
    centerX: 600,
    horizonY: 430,
    sun: [-0.66, 0.56, 0.5],
    seed: "hantui-footbridge",
    // The page takes over at the lower left, along the bottom and on both sides.
    fade: (x, y) =>
      Math.min(
        ramp((x - 30) / 240),
        ramp((WIDTH - x) / 70),
        ramp((HEIGHT - 2 - y) / 70),
        ramp((Math.hypot(x / 520, (HEIGHT - y) / 300) - 0.5) / 0.6),
        // Room for the headline and the buttons.
        ramp((Math.hypot(x / 420, (y - 200) / 200) - 0.9) / 0.25),
      ),
  });
  const rnd = createRandom("footbridge-scene");
  const at = (x: number, y: number, depth: number) => engine.unproject(x, y, depth);

  const pier = at(850, 634, 29.5);
  const abutment: Vec3 = [-28.7, 0, -80];
  const along = norm3(sub3(pier, abutment));
  const near: Vec3 = [-along[2], 0, along[0]];
  const offset = (p: Vec3, a: number, s: number, y: number): Vec3 =>
    add3(add3(p, add3(scale3(along, a), scale3(near, s))), [0, y, 0]);

  /* ---------------- pier: a boat-nosed stone body with plinth, cornice and cap */
  const plan = (turn: number, scale: number, y: number): Vec3 => {
    const a = Math.cos(turn * Math.PI * 2);
    const b = Math.sin(turn * Math.PI * 2);
    return offset(
      pier,
      Math.sign(b) * Math.abs(b) ** 0.55 * 1.7 * scale,
      Math.sign(a) * Math.abs(a) ** 0.85 * 3.7 * scale,
      y,
    );
  };
  const tiers: readonly { y0: number; y1: number; s0: number; s1: number; bias: number; courses: number }[] = [
    { y0: -0.3, y1: 1.05, s0: 1.2, s1: 1.14, bias: 0.08, courses: 2 },
    { y0: 1.05, y1: 4.9, s0: 1.02, s1: 0.86, bias: 0, courses: 8 },
    { y0: 4.9, y1: 5.25, s0: 0.93, s1: 1.04, bias: 0.14, courses: 1 },
    { y0: 5.25, y1: 5.9, s0: 1.04, s1: 1.02, bias: -0.04, courses: 1 },
  ];
  for (const tier of tiers) {
    const skin: Patch = (u, v) => plan(u, tier.s0 + (tier.s1 - tier.s0) * v, tier.y0 + (tier.y1 - tier.y0) * v);
    engine.surface(skin, {
      group: "near",
      inside: offset(pier, 0, 0, (tier.y0 + tier.y1) / 2),
      nu: 48,
      nv: 2,
      along: "v",
      bias: (u, v) => tier.bias + (tier.courses > 2 && v > 0.9 ? (v - 0.9) * 3 : 0) + (v < 0.06 ? 0.18 : 0),
      spacing: 3.1,
      silhouette: true,
      edges: ["v0", "v1"],
    });
    for (let c = 0; c < tier.courses; c++) {
      const v0 = c / tier.courses;
      const v1 = (c + 1) / tier.courses;
      // Courses and staggered joints sit a hair proud so they never hide in the face.
      const stone = (u: number, v: number): Vec3 => {
        const p = skin(u, v);
        return add3(p, scale3(norm3(sub3(p, offset(pier, 0, 0, p[1]))), 0.03));
      };
      const seen = (u: number) => dot3(sub3(plan(u, 1, 0), pier), sub3([0, 0, 0], pier)) > -12;
      if (c > 0) {
        for (let k = 0; k < 48; k += 6) {
          engine.line(
            Array.from({ length: 7 }, (_, i) => stone((k + i) / 48, v0)),
            { group: "near", width: 0.75, opacity: 0.75 },
          );
        }
      }
      for (let j = 0; j < 22; j++) {
        const u = (j + (c % 2) * 0.5 + rnd.range(-0.1, 0.1)) / 22;
        if (!seen(u)) continue;
        engine.line([stone(u, v0 + 0.01), stone(u, v1 - 0.01)], { group: "near", width: 0.65, opacity: 0.7 });
        // A few chisel marks on the face of the stone.
        if (tier.courses > 2 && rnd.chance(0.5)) {
          const v = v0 + (v1 - v0) * rnd.range(0.18, 0.4);
          const from = u + rnd.range(0.004, 0.016);
          for (let n = 0; n < 2; n++) {
            const h = v + n * (v1 - v0) * 0.14;
            engine.line([stone(from + n * 0.004, h), stone(from + rnd.range(0.008, 0.02), h)], { group: "near", width: 0.5, opacity: 0.6 });
          }
        }
      }
    }
  }
  engine.surface((u, v) => plan(u, 1.02 * v, 5.9), {
    group: "near",
    inside: offset(pier, 0, 0, 4),
    nu: 40,
    bias: 0.05,
  });

  /* ---------------- deck, truss and railing */
  const deck = (t: number): Vec3 => {
    const p = lerp3(abutment, pier, t);
    return [p[0], 5.5 + 1.75 * t + Math.sin(Math.PI * Math.min(1, t)) * 0.9, p[2]];
  };
  const END = 1.26;
  const HALF = 1.7;
  const BAYS = 34;
  const depthGroup = (t: number): EngravingGroupName => (t < 0.45 ? "far" : t < 0.78 ? "mid" : "near");
  const spans: readonly { from: number; to: number }[] = [
    { from: 0, to: 0.45 },
    { from: 0.45, to: 0.78 },
    { from: 0.78, to: END },
  ];
  for (const span of spans) {
    const group = depthGroup((span.from + span.to) / 2);
    const t = (u: number) => span.from + (span.to - span.from) * u;
    const nu = 14;
    engine.surface((u, v) => offset(deck(t(u)), 0, HALF, -0.42 + 0.42 * v), {
      group,
      inside: deck(t(0.5)),
      nu,
      along: "u",
      bias: -0.1,
      spacing: 2.8,
      edges: ["v0", "v1"],
    });
    engine.surface((u, v) => offset(deck(t(u)), 0, HALF - 2 * HALF * v, -0.42), {
      group,
      inside: add3(deck(t(0.5)), [0, 2, 0]),
      nu,
      along: "u",
      bias: -0.16,
      spacing: 3.4,
      edges: ["v1"],
    });
  }
  const depthOfTruss = (t: number) => 1.3 + 0.35 * Math.max(0, 1 - Math.abs(t - 1) * 4);
  for (const side of [-1, 1] as const) {
    const front = side > 0;
    const edge = (t: number, y: number) => offset(deck(t), 0, side * HALF * 0.96, y);
    for (let i = 0; i < BAYS; i++) {
      const t0 = (i / BAYS) * END;
      const t1 = ((i + 1) / BAYS) * END;
      const group = front ? depthGroup(t0) : "far";
      const heavy = group === "near" ? 1.15 : group === "mid" ? 0.85 : 0.6;
      for (const [drop, width] of [
        [0, 1.3],
        [0.14, 0.7],
      ] as const) {
        engine.line([edge(t0, -depthOfTruss(t0) - drop), edge(t1, -depthOfTruss(t1) - drop)], {
          group,
          role: "outline",
          width: width * heavy,
        });
      }
      engine.line([edge(t0, -0.42), edge(t0, -depthOfTruss(t0))], { group, width: heavy });
      engine.line([edge(t0, -0.42), edge(t1, -depthOfTruss(t1))], { group, width: heavy * 0.8 });
      engine.line([edge(t0, -depthOfTruss(t0)), edge(t1, -0.42)], { group, width: heavy * 0.8 });
      engine.line([edge(t0, 1.15), edge(t1, 1.15)], { group, role: "outline", width: heavy });
      engine.line([edge(t0, 1.02), edge(t1, 1.02)], { group, width: 0.55 });
      engine.line([edge(t0, 0.12), edge(t1, 0.12)], { group, width: 0.6 });
      const posts = front && t0 > 0.62 ? 5 : front ? 3 : 2;
      for (let k = 0; k < posts; k++) {
        const t = t0 + ((t1 - t0) * k) / posts;
        engine.line([edge(t, 0), edge(t, 1.12)], { group, width: k === 0 ? heavy : 0.55 });
      }
      if (i % 5 === 2) {
        const top = edge(t0, 2.35);
        engine.line([edge(t0, 1.15), top], { group, role: "outline", width: heavy * 1.1 });
        const lantern = (s: number, y: number) => add3(top, [s, y, 0]);
        engine.line([lantern(-0.14, 0), lantern(-0.26, 0.42), lantern(0.26, 0.42), lantern(0.14, 0), lantern(-0.14, 0)], {
          group,
          role: "outline",
          width: heavy * 0.9,
        });
        engine.line([lantern(-0.34, 0.45), lantern(0, 0.7), lantern(0.34, 0.45), lantern(-0.34, 0.45)], {
          group,
          role: "outline",
          width: heavy,
        });
        engine.line([lantern(0, 0), lantern(0, 0.42)], { group, width: 0.55 });
      }
    }
  }

  /* ---------------- far abutment */
  const block = (a0: number, a1: number, half: number, y0: number, y1: number, group: EngravingGroupName) => {
    const ring = (y: number, grow: number) => [
      offset(abutment, a0 - grow, half + grow, y),
      offset(abutment, a1 + grow, half + grow, y),
      offset(abutment, a1 + grow, -half - grow, y),
      offset(abutment, a0 - grow, -half - grow, y),
    ];
    solid(engine, ring(y0, 0.2), ring(y1, 0), { group });
    for (let y = y0 + 0.8; y < y1 - 0.3; y += 0.8) {
      engine.line(ring(y, 0.12).slice(0, 3), { group, width: 0.55 });
    }
  };
  block(-4, 1.5, 2.6, 0, 4.6, "far");
  block(-4.2, 1.7, 2.8, 4.6, 5.3, "far");

  /* ---------------- leaning A-frame mast */
  const apex = at(938, 112, 29);
  const foot = (side: number) => offset(pier, 0, side * 2.45, 5.9);
  const legAt = (side: number, t: number) => lerp3(foot(side), add3(apex, scale3(near, side * 0.34)), t);
  for (const side of [-1, 1] as const) {
    beam(engine, offset(pier, 0, side * 2.45, 5.85), offset(pier, 0, side * 2.45, 6.55), 0.85, 0.7, { group: "near" });
    beam(engine, legAt(side, 0.03), legAt(side, 1), 0.54, 0.27, { group: "near", bias: 0.04, spacing: 2.8 });
    for (let k = 1; k < 9; k++) {
      const t = k / 9.3;
      const r = 0.55 - 0.28 * t;
      const c = legAt(side, t);
      engine.line(
        [add3(c, [-r, 0, r]), add3(c, [r, 0, r]), add3(c, [r, 0, -r])],
        { group: "near", width: 0.8 },
      );
    }
  }
  for (const t of [0.5, 0.78]) beam(engine, legAt(-1, t), legAt(1, t), 0.16, 0.16, { group: "near", bias: 0.1 });
  const crown = (y: number) => add3(apex, scale3(norm3(sub3(apex, offset(pier, 0, 0, 5.9))), y));
  beam(engine, crown(-0.25), crown(0.35), 0.7, 0.62, { group: "near" });
  beam(engine, crown(0.35), crown(1.7), 0.4, 0.02, { group: "near" });

  /* ---------------- cables, the only blue */
  const cable = (from: Vec3, to: Vec3, sag: number, width: number, opacity: number) => {
    engine.line(
      Array.from({ length: 13 }, (_, i) => {
        const t = i / 12;
        return add3(lerp3(from, to, t), [0, -4 * t * (1 - t) * sag, 0]);
      }),
      { group: "accent", role: "accent", width, opacity, keep: true },
    );
  };
  for (const side of [1, -1] as const) {
    const front = side > 0;
    for (let i = 0; i < 10; i++) {
      const t = 0.14 + i * 0.079;
      cable(legAt(side, 0.985 - i * 0.043), offset(deck(t), 0, side * HALF, 0.05), 0.55 - i * 0.045, front ? 1.3 : 0.75, front ? 1 : 0.55);
    }
    for (let i = 0; i < 2; i++) {
      cable(legAt(side, 0.97 - i * 0.09), offset(deck(1.16 + i * 0.08), 0, side * HALF, 0.05), 0.08, front ? 1.3 : 0.75, front ? 1 : 0.55);
    }
  }

  /* ---------------- far hills and tree line */
  const ridge = (x: number) =>
    4.6 + 2.6 * Math.sin(x * 0.055 + 1.3) + 1.3 * Math.sin(x * 0.17) + 0.5 * Math.sin(x * 0.51) + Math.max(0, x - 8) * 0.2;
  engine.surface(
    (u, v) => {
      const x = -62 + u * 134;
      return [x, ridge(x) * v ** 0.8, -108 - v * 26 - Math.sin(x * 0.23 + v * 2) * 3];
    },
    { group: "far", inside: [0, -20, -150], nu: 60, nv: 6, along: "u", bias: 0.08, spacing: 4, edges: ["v1"], silhouette: false },
  );
  const distant = (u: number) => 9 + 4 * Math.sin(u * 9 + 0.4) + 2 * Math.sin(u * 23);
  engine.line(
    Array.from({ length: 50 }, (_, i) => [-84 + (i / 49) * 190, distant(i / 49) + Math.max(0, i - 24) * 0.25, -175] as const),
    { group: "far", role: "outline", width: 0.6, opacity: 0.35 },
  );
  for (let i = 0; i < 36; i++) {
    const x = 90 + i * 30 + rnd.range(-12, 12);
    const depth = rnd.range(96, 106);
    const size = rnd.range(0.7, 1.35) * (i % 9 < 5 ? 1 : 0.62);
    const conifer = rnd.chance(0.55);
    const ry = (conifer ? 2.7 : 1.7) * size;
    const base = at(x, 430 + (5 * 1200) / depth, depth);
    engine.foliage([base[0], base[1] + ry * 0.95, base[2]], [(conifer ? 1.2 : 1.7) * size, ry, 1.2 * size], {
      group: "far",
      kind: conifer ? "conifer" : "broadleaf",
      seed: `far-${i}`,
    });
  }
  engine.line([at(60, 490, 100), at(1200, 490, 100)], { group: "far", role: "outline", width: 0.7 });

  /* ---------------- boulders, banks and the trees behind them */
  const rock = (x: number, y: number, depth: number, rx: number, ry: number, group: EngravingGroupName) => {
    const center = at(x, y, depth);
    const local = createRandom(`rock-${x}-${y}`);
    const [p, q, r] = [local.range(0, 6), local.range(0, 6), local.range(0, 6)];
    const skin: Patch = (u, v) => {
      const a = u * Math.PI * 2;
      const b = v * Math.PI * 0.5;
      const lump = 1 + 0.2 * Math.sin(a * 3 + p) * Math.cos(b * 2 + q) + 0.13 * Math.sin(a * 5 + b * 4 + r);
      return add3(center, [
        Math.cos(a) * Math.cos(b) * rx * lump,
        Math.sin(b) * ry * lump - 0.15,
        Math.sin(a) * Math.cos(b) * rx * 0.75 * lump,
      ]);
    };
    engine.surface(skin, {
      group,
      inside: center,
      nu: 16,
      nv: 5,
      along: local.chance(0.5) ? "u" : "v",
      silhouette: true,
      bias: (_, v) => (v < 0.18 ? 0.34 : 0.05),
      spacing: 3.2,
    });
    engine.line(
      Array.from({ length: 17 }, (_, k) => skin(k / 16, 0.02)),
      { group, role: "outline", width: 1.3 },
    );
  };

  // Right bank, climbing away behind the pier.
  rock(1175, 636, 27, 2.6, 1.9, "near");
  rock(1096, 650, 29, 1.6, 1.0, "near");
  rock(1140, 684, 23.5, 1.5, 0.9, "near");
  rock(1040, 620, 36, 2.4, 1.6, "mid");
  rock(1200, 600, 34, 3.4, 2.6, "mid");
  rock(985, 600, 44, 2.2, 1.3, "mid");
  // Loose stones in the stream.
  rock(646, 628, 31, 1.5, 0.85, "mid");
  rock(575, 650, 28, 0.75, 0.45, "mid");
  rock(372, 568, 46, 1.6, 0.8, "mid");
  rock(236, 530, 64, 2.4, 1.3, "far");
  rock(128, 516, 72, 2.2, 1.1, "far");

  const tree = (x: number, baseY: number, depth: number, rx: number, ry: number, kind: "broadleaf" | "conifer", group: EngravingGroupName) => {
    const base = at(x, baseY, depth);
    const center: Vec3 = [base[0], base[1] + ry * 1.12, base[2]];
    engine.foliage(center, [rx, ry, rx], { group, kind, seed: `tree-${x}-${baseY}` });
    const trunk = rx * 0.09;
    for (const s of [-1, 1] as const) {
      engine.line([add3(base, [s * trunk * 1.7, -0.3, 0]), add3(base, [s * trunk, ry * 0.55, 0])], {
        group,
        role: "outline",
        width: 1,
      });
    }
  };
  tree(1120, 600, 40, 2.3, 4.6, "conifer", "mid");
  tree(1062, 582, 47, 1.9, 3.8, "conifer", "mid");
  tree(1192, 578, 33, 2.9, 3.4, "broadleaf", "near");
  tree(1012, 560, 58, 2.6, 2.7, "broadleaf", "mid");
  tree(792, 526, 68, 2.4, 4.4, "conifer", "far");
  tree(748, 520, 74, 2.8, 2.8, "broadleaf", "far");
  // Far left grove by the abutment.
  tree(120, 508, 84, 2.6, 4.2, "conifer", "far");
  tree(76, 508, 90, 3.4, 3, "broadleaf", "far");
  tree(216, 506, 88, 2.2, 3.6, "conifer", "far");

  /* ---------------- reeds */
  for (const [x, y, depth, size] of [
    [1052, 668, 25, 1.3],
    [1095, 696, 22.5, 1.1],
    [1015, 650, 28, 0.9],
    [690, 636, 30, 0.8],
    [338, 572, 46, 0.9],
  ] as const) {
    const root = at(x, y, depth);
    for (let i = 0; i < 9; i++) {
      const a = add3(root, [rnd.range(-0.9, 0.9), 0, rnd.range(-0.3, 0.3)]);
      const lean = rnd.range(-0.4, 0.4);
      const h = size * rnd.range(0.5, 1.4);
      engine.line([a, add3(a, [lean * 0.25, h * 0.75, 0]), add3(a, [lean, h, 0])], {
        group: depth < 27 ? "near" : "mid",
        width: 0.7,
      });
    }
  }

  engine.water({ group: "mid", top: 493, bottom: 756 });

  return engine.build();
}

/* ---------------------------------------------------------------------------- proof mock SVGs */

/** Builds a 1440x900 hero page mock (`side` layout) in light or dark theme for visual comparison. */
function renderHeroMockSvg(scene: EngravingScene, dark: boolean): string {
  const bg = dark ? "#0f1115" : "#ffffff";
  const hairline = dark ? "#242730" : "#eceef1";
  const ink = dark ? "#e5e3dc" : "#181a1f";
  const accent = dark ? scene.accentColorDark : scene.accentColor;
  const muted = dark ? "#9a9fa8" : "#646a73";
  const primaryBg = dark ? "#f3f4f6" : "#111317";
  const primaryText = dark ? "#111317" : "#ffffff";
  const outlineBorder = dark ? "#343844" : "#d7dbe0";
  const outlineText = dark ? "#e5e7eb" : "#1c1f24";

  const [vx, vy, vw, vh] = scene.viewBox;
  const order: readonly EngravingGroupName[] = ["far", "mid", "near", "accent"];
  const drawing = order
    .map((layer) => {
      const color = layer === "accent" ? accent : ink;
      const paths = scene.groups[layer]
        .map(
          (p) =>
            `<path d="${p.d}" stroke-width="${p.width}" stroke-opacity="${p.opacity}"/>`,
        )
        .join("");
      return `<g data-layer="${layer}" fill="none" stroke="${color}" stroke-linecap="round" stroke-linejoin="round">${paths}</g>`;
    })
    .join("");

  // Seat the engraving below the navbar (`y >= 78`), weighted right-bottom just like the reference `side` hero.
  const drawW = 1344;
  const drawH = (drawW * vh) / vw;
  const drawX = 1440 - drawW - 14;
  const drawY = 900 - drawH;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="900" viewBox="0 0 1440 900">
  <defs>
    <linearGradient id="btnShine" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity="${dark ? 0.08 : 0.22}"/>
      <stop offset="0.45" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <clipPath id="heroClip"><rect x="44" y="78" width="1352" height="822"/></clipPath>
  </defs>
  <rect width="1440" height="900" fill="${bg}"/>
  <!-- Page side hairlines -->
  <line x1="44" y1="0" x2="44" y2="900" stroke="${hairline}" stroke-width="1"/>
  <line x1="1396" y1="0" x2="1396" y2="900" stroke="${hairline}" stroke-width="1"/>
  <line x1="44" y1="78" x2="1396" y2="78" stroke="${hairline}" stroke-width="1"/>

  <!-- Engraved illustration -->
  <g clip-path="url(#heroClip)">
    <svg x="${drawX.toFixed(1)}" y="${drawY.toFixed(1)}" width="${drawW.toFixed(1)}" height="${drawH.toFixed(1)}" viewBox="${vx} ${vy} ${vw} ${vh}">
      ${drawing}
    </svg>
  </g>

  <!-- Minimal top navigation (Fernwick placeholder brand) -->
  <g font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif">
    <g transform="translate(108, 30)">
      <path d="M2 18 L9 3 L16 18 M5.2 12.5 L12.8 12.5 M16 18 L21 8 L26 18" fill="none" stroke="${ink}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="35" y="15" font-size="17" font-weight="600" fill="${ink}" letter-spacing="-0.3">Fernwick</text>
    </g>
    <g font-size="14" fill="${muted}" text-anchor="middle">
      <text x="580" y="45">Surveys</text>
      <text x="668" y="45">Field notes</text>
      <text x="756" y="45">Guides</text>
      <text x="828" y="45">Pricing</text>
    </g>
    <g transform="translate(1248, 22)">
      <rect width="84" height="36" rx="10" fill="${primaryBg}"/>
      <rect width="84" height="36" rx="10" fill="url(#btnShine)"/>
      <text x="42" y="23" font-size="13.5" font-weight="500" fill="${primaryText}" text-anchor="middle">Sign in</text>
    </g>

    <!-- Left-column hero copy -->
    <g transform="translate(108, 172)">
      <text x="0" y="54" font-size="56" font-weight="400" fill="${ink}" letter-spacing="-1.6">Every trail crossing</text>
      <text x="0" y="118" font-size="56" font-weight="400" fill="${ink}" letter-spacing="-1.6">drawn to scale</text>
      <text x="0" y="168" font-size="18" font-weight="400" fill="${muted}">Map slender timber spans, cable loads and rocky stream</text>
      <text x="0" y="196" font-size="18" font-weight="400" fill="${muted}">banks from a single shared field notebook.</text>

      <!-- Actions -->
      <g transform="translate(0, 232)">
        <rect width="154" height="46" rx="11" fill="${primaryBg}"/>
        <rect width="154" height="46" rx="11" fill="url(#btnShine)"/>
        <text x="77" y="28" font-size="15" font-weight="500" fill="${primaryText}" text-anchor="middle">Start a survey</text>

        <rect x="168" width="148" height="46" rx="11" fill="none" stroke="${outlineBorder}" stroke-width="1.2"/>
        <text x="242" y="28" font-size="15" font-weight="500" fill="${outlineText}" text-anchor="middle">Read the notes</text>
      </g>
    </g>
  </g>
</svg>`;
}

/* ---------------------------------------------------------------------------- module serializer */

function serializeSceneModule(scene: EngravingScene): string {
  const constName = `${scene.id.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}_SCENE`;
  const json = JSON.stringify(scene);
  return `import type { EngravingScene } from "@/lib/hatch";

/**
 * Generated by \`bun scripts/generate-engravings.ts ${scene.id}\`.
 * Do not edit by hand; regenerate after changing the scene script.
 */
export const ${constName}: EngravingScene = ${json};
`;
}

/* ---------------------------------------------------------------------------- CLI entry */

const SCENES: Record<string, () => EngravingScene> = {
  footbridge: buildFootbridgeScene,
};

function main() {
  const args = process.argv.slice(2);
  let proofDir: string | null = null;
  const requested: string[] = [];

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--proof") {
      proofDir = args[i + 1] ?? "/tmp/hantui-engraving";
      i += 1;
    } else {
      requested.push(args[i]);
    }
  }

  const targets = requested.length > 0 ? requested : Object.keys(SCENES);
  fs.mkdirSync(OUT_DIR, { recursive: true });
  if (proofDir) fs.mkdirSync(proofDir, { recursive: true });

  for (const name of targets) {
    const builder = SCENES[name];
    if (!builder) {
      console.error(`Unknown engraving scene "${name}". Available: ${Object.keys(SCENES).join(", ")}`);
      process.exit(1);
    }

    const t0 = performance.now();
    const scene = builder();
    const elapsedMs = performance.now() - t0;

    const moduleSource = serializeSceneModule(scene);
    const outPath = path.join(OUT_DIR, `${name}.ts`);
    fs.writeFileSync(outPath, moduleSource, "utf8");
    const bytes = Buffer.byteLength(moduleSource, "utf8");
    const rssMb = process.memoryUsage().rss / (1024 * 1024);

    console.log(
      `${path.relative(process.cwd(), outPath).padEnd(38)} ` +
        `${scene.stats.segments} segs (${scene.stats.paths} paths) ` +
        `[far:${scene.stats.byGroup.far} mid:${scene.stats.byGroup.mid} near:${scene.stats.byGroup.near} accent:${scene.stats.byGroup.accent}] ` +
        `${(bytes / 1024).toFixed(1)} kB  ${elapsedMs.toFixed(0)} ms  ${rssMb.toFixed(0)} MB RSS`,
    );

    if (scene.stats.segments > MAX_SEGMENTS) {
      console.error(`ERROR: ${name} exceeded segment budget (${scene.stats.segments} > ${MAX_SEGMENTS})`);
      process.exit(1);
    }
    if (bytes > MAX_BYTES) {
      console.error(`ERROR: ${name} exceeded byte budget (${bytes} > ${MAX_BYTES})`);
      process.exit(1);
    }

    if (proofDir) {
      fs.writeFileSync(
        path.join(proofDir, `${name}.svg`),
        renderEngravingSvg(scene, {
          background: "#ffffff",
          width: 1600,
          height: Math.round((1600 * scene.viewBox[3]) / scene.viewBox[2]),
        }),
        "utf8",
      );
      fs.writeFileSync(path.join(proofDir, "hero.svg"), renderHeroMockSvg(scene, false), "utf8");
      fs.writeFileSync(path.join(proofDir, "hero-dark.svg"), renderHeroMockSvg(scene, true), "utf8");
    }
  }
}

main();
