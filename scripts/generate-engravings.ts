import fs from "node:fs";
import path from "node:path";
import {
  DARK_ROLE_OPACITY,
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
  type EngravingRole,
  type EngravingScene,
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

const MAX_SEGMENTS = 14000;
const MAX_BYTES = 300 * 1024;
const OUT_DIR = path.join(process.cwd(), "src", "lib", "engravings");

/* ---------------------------------------------------------------------------- shared solids */

interface SolidStyle {
  readonly group: EngravingGroupName;
  readonly bias?: number;
  /** Lay strokes across the member (parallel to the bottom edge) instead of up its sides. */
  readonly across?: boolean;
}

const EYE: Vec3 = [0, 5, 0];
const SUN = norm3([-0.66, 0.56, 0.5]);
const ramp = (v: number) => Math.min(1, Math.max(0, v));
const darkness = (n: Vec3) => ramp(0.86 - Math.max(0, dot3(n, SUN)) * 1.02);
/** Stroke gap in px for a tone from `0` paper to `1` near black. */
const gapFor = (tone: number) => 1.25 + 6 * (1 - ramp(tone)) ** 2;

const mean = (points: readonly Vec3[]): Vec3 =>
  scale3(points.reduce<Vec3>((sum, p) => add3(sum, p), [0, 0, 0]), 1 / points.length);

/** A six-faced solid from a bottom and a top quad, both listed in the same turning order. */
function solid(engine: EngravingEngine, bottom: readonly Vec3[], top: readonly Vec3[], style: SolidStyle): void {
  const inside = mean([...bottom, ...top]);
  const faces: Vec3[][] = [0, 1, 2, 3].map((i) => [bottom[i], bottom[(i + 1) % 4], top[(i + 1) % 4], top[i]]);
  faces.push([bottom[0], bottom[1], bottom[2], bottom[3]], [top[0], top[1], top[2], top[3]]);
  for (const face of faces) {
    const [a, b, c, d] = face;
    engine.surface((u, v) => lerp3(lerp3(a, b, u), lerp3(d, c, u), v), {
      group: style.group,
      inside,
      hatch: false,
      edges: ["u0", "u1", "v0", "v1"],
    });
    let n = norm3(cross3(sub3(b, a), sub3(d, a)));
    if (dot3(n, sub3(mean(face), inside)) < 0) n = scale3(n, -1);
    if (dot3(n, sub3(EYE, a)) <= 0) continue;
    const tone = ramp(darkness(n) + (style.bias ?? 0));
    const from = engine.project(a);
    const to = engine.project(style.across ? b : d);
    if (!from || !to) continue;
    const angle = (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI + (style.across ? 4 : 0);
    engine.plane(face, { group: style.group, angle, spacing: gapFor(tone), width: 0.45, opacity: 0.5 + tone * 0.4 });
    if (tone > 0.6) engine.plane(face, { group: style.group, angle: angle + 40, spacing: gapFor(tone) * 1.5, width: 0.45, opacity: 0.7, role: "shade" });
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
  solid(engine, ring(a, ra), ring(b, rb), { across: true, ...style });
}

/* ---------------------------------------------------------------------------- footbridge scene */

/** An asymmetric A-frame cable-stayed footbridge on a masonry pier, seen from low on the river. */
function buildFootbridgeScene(): EngravingScene {
  const WIDTH = 1200;
  const HEIGHT = 760;
  const engine = new EngravingEngine({
    id: "footbridge",
    width: WIDTH,
    height: HEIGHT,
    eye: EYE,
    focal: 1200,
    centerX: 600,
    horizonY: 465,
    sun: SUN,
    seed: "hantui-footbridge",
    // The page takes over at the lower left, along the bottom and on both sides.
    fade: (x, y) =>
      Math.min(
        ramp((x - 30) / 240),
        ramp((WIDTH - x) / 70),
        ramp((HEIGHT - y) / 62),
        ramp((Math.hypot(x / 520, (HEIGHT - y) / 300) - 0.5) / 0.6),
        // Room for the headline and the buttons.
        Math.max(ramp((x - 420) / 70), ramp((y - 372) / 26)),
        Math.max(ramp((x - 440) / 80), ramp((y - 250) / 80)),
      ),
  });
  const rnd = createRandom("footbridge-scene");
  const at = (x: number, y: number, depth: number) => engine.unproject(x, y, depth);
  const screen = (p: Vec3): readonly [number, number] => {
    const q = engine.project(p);
    return q ? [q[0], q[1]] : [-1000, -1000];
  };

  const pier = at(850, 669, 29.5);
  const abutment: Vec3 = [-28.7, 0, -80];
  const along = norm3(sub3(pier, abutment));
  const near: Vec3 = [-along[2], 0, along[0]];
  const offset = (p: Vec3, a: number, s: number, y: number): Vec3 =>
    add3(add3(p, add3(scale3(along, a), scale3(near, s))), [0, y, 0]);

  const stroke = (
    points: readonly Vec3[],
    group: EngravingGroupName,
    width: number,
    opacity: number,
    role: EngravingRole = "detail",
  ) =>
    engine.line(points, {
      group,
      role,
      // Only silhouettes and big edges go past 0.9 px.
      width: width > 0.9 ? 0.9 + (width - 0.9) * 0.6 : width,
      opacity: role === "outline" ? opacity * 0.92 : opacity,
    });

  /* ---------------- masonry: a flat quad cut into courses of single stones */
  interface Wall {
    /** `u` along the face, `v` bottom to top. */
    readonly point: (u: number, v: number) => Vec3;
    readonly group: EngravingGroupName;
    readonly tone: (u: number, v: number) => number;
    readonly courses: number;
    /** Typical stone length in world units. */
    readonly stone: number;
    /** Screen polygons kept free of masonry. */
    readonly skip?: (x: number, y: number) => boolean;
    readonly ink?: number;
  }
  const clear = (points: readonly Vec3[], skip: Wall["skip"], draw: (run: Vec3[]) => void) => {
    let run: Vec3[] = [];
    for (let s = 0; s < points.length - 1; s++) {
      for (let k = s === 0 ? 0 : 1; k <= 8; k++) {
        const p = lerp3(points[s], points[s + 1], k / 8);
        if (skip?.(...screen(p))) {
          if (run.length > 1) draw(run);
          run = [];
        } else run.push(p);
      }
    }
    if (run.length > 1) draw(run);
  };
  const masonry = (wall: Wall) => {
    const { point, group, courses } = wall;
    const ink = wall.ink ?? 1;
    const length = Math.hypot(...sub3(point(1, 0.5), point(0, 0.5)));
    const height = Math.abs(screen(point(0.5, 0))[1] - screen(point(0.5, 1))[1]);
    const px = height / courses;
    for (let c = 0; c < courses; c++) {
      const v0 = c / courses;
      const v1 = (c + 1) / courses;
      const dv = 1 / Math.max(1, height);
      // The joint and the thin shadow that the course above casts into it.
      clear([point(0, v1), point(0.5, v1 + dv * rnd.range(-0.5, 0.5)), point(1, v1)], wall.skip, (run) =>
        stroke(run, group, 0.75 * ink, 0.8),
      );
      clear([point(0.005, v1 - dv * 1.7), point(0.995, v1 - dv * 1.7)], wall.skip, (run) =>
        stroke(run, group, 0.5, 0.55, "hatch"),
      );
      let u = 0;
      let next = (c % 2 ? 0.55 : 1) * (wall.stone / length) * rnd.range(0.75, 1.2);
      while (u < 0.999) {
        const u1 = 1 - next < (wall.stone * 0.4) / length ? 1 : next;
        const u0 = u;
        const jit = 0.004 / Math.max(1, length / 4);
        if (u1 < 1) {
          clear([point(u1, v0), point(u1 + rnd.range(-jit, jit), v1 - dv * 1.4)], wall.skip, (run) =>
            stroke(run, group, 0.7 * ink, 0.75),
          );
        }
        const mu = (u0 + u1) / 2;
        const tone = ramp(wall.tone(mu, (v0 + v1) / 2) + rnd.range(-0.09, 0.09));
        const du = Math.min((u1 - u0) * 0.12, 1.3 / Math.max(1, Math.abs(screen(point(1, v0))[0] - screen(point(0, v0))[0])));
        const quad = [
          point(u0 + du, v0 + dv * 1.2),
          point(u1 - du, v0 + dv * 1.2),
          point(u1 - du, v1 - dv * 2.6),
          point(u0 + du, v1 - dv * 2.6),
        ];
        const angle = 90 + rnd.range(8, 26) * (rnd.chance(0.82) ? -1 : 0.6);
        engine.plane(quad, {
          group,
          angle,
          spacing: gapFor(tone),
          length: tone < 0.45 ? 0.35 + tone : 1,
          anchor: rnd.chance(0.75) ? 0 : 1,
          width: 0.45,
          opacity: 0.55 + tone * 0.35,
          skip: wall.skip,
        });
        if (tone > 0.56) {
          engine.plane(quad, {
            group,
            angle: angle + 34,
            spacing: gapFor(tone) * (2.8 - tone * 1.8),
            width: 0.45,
            opacity: 0.6,
            role: "shade",
            skip: wall.skip,
          });
        }
        // Chipped arrises and pits.
        if (px > 14 && rnd.chance(0.3)) {
          const cu = rnd.chance(0.5) ? u0 + du * 2.5 : u1 - du * 2.5;
          const cv = rnd.chance(0.5) ? v0 : v1;
          const inward = cv === v0 ? 1 : -1;
          const w = du * rnd.range(1.5, 4);
          clear([point(cu - w, cv), point(cu - w * 0.2, cv + inward * dv * rnd.range(2, 4)), point(cu + w * 0.3, cv + inward * dv), point(cu + w, cv)], wall.skip, (run) =>
            stroke(run, group, 0.55, 0.75),
          );
        }
        if (px > 14 && rnd.chance(0.35)) {
          const a = u0 + (u1 - u0) * rnd.range(0.2, 0.7);
          const b = v0 + (v1 - v0) * rnd.range(0.25, 0.6);
          clear([point(a, b), point(a + du * 1.6, b + dv * rnd.range(-1, 1.5))], wall.skip, (run) => stroke(run, group, 0.5, 0.6));
        }
        u = u1;
        next = u1 + (wall.stone / length) * rnd.range(0.75, 1.3);
      }
    }
  };

  /* ---------------- pier: hexagonal cutwater body, plinth, stepped cap and an arched niche */
  // `[s, a]`: s toward the nose (screen left), a toward the camera-facing flank.
  const PLAN: readonly (readonly [number, number])[] = [
    [3.95, 0],
    [2.55, 1.7],
    [-2.6, 1.7],
    [-3.75, 0],
    [-2.6, -1.7],
    [2.55, -1.7],
  ];
  const corner = (i: number, scale: number, y: number): Vec3 => {
    const [s, a] = PLAN[i % PLAN.length];
    return offset(pier, a * scale, s * (1 + (scale - 1) * 0.6), y);
  };
  const faceNormal = (i: number): Vec3 => {
    const d = sub3(corner(i + 1, 1, 0), corner(i, 1, 0));
    const n = norm3([d[2], 0, -d[0]]);
    return dot3(n, sub3(corner(i, 1, 0), pier)) < 0 ? scale3(n, -1) : n;
  };
  const seen = (i: number) => dot3(faceNormal(i), sub3(EYE, corner(i, 1, 2))) > 0.3;

  /** One stone ring of the pier between two heights; returns its visible faces. */
  const ring = (y0: number, y1: number, s0: number, s1: number) => {
    const faces: { i: number; point: (u: number, v: number) => Vec3 }[] = [];
    for (let i = 0; i < PLAN.length; i++) {
      const point = (u: number, v: number) =>
        lerp3(
          lerp3(corner(i, s0, y0), corner(i + 1, s0, y0), u),
          lerp3(corner(i, s1, y1), corner(i + 1, s1, y1), u),
          v,
        );
      engine.surface(point, { group: "near", inside: offset(pier, 0, 0, (y0 + y1) / 2), hatch: false });
      if (seen(i)) faces.push({ i, point });
    }
    for (const face of faces) {
      stroke([face.point(0, 0), face.point(1, 0)], "near", 1.1, 0.9, "outline");
      stroke([face.point(0, 1), face.point(1, 1)], "near", 1.1, 0.9, "outline");
      stroke([face.point(0, 0), face.point(0, 1)], "near", 1.2, 0.95, "outline");
      stroke([face.point(1, 0), face.point(1, 1)], "near", 1.2, 0.95, "outline");
    }
    return faces;
  };
  // The nose faces the sun; the long flank darkens steadily toward its far end.
  const flankTone = (i: number, u: number) => {
    const base = darkness(faceNormal(i));
    return base < 0.45 ? 0.2 + u * 0.2 : 0.4 + u * 0.4;
  };
  const faceNose = (i: number) => darkness(faceNormal(i)) < 0.45;

  // Niche on the long flank, in face coordinates of the shaft.
  const SHAFT = { y0: 1.05, y1: 4.55, s0: 1.02, s1: 0.91 };
  const flank = (u: number, v: number) =>
    lerp3(
      lerp3(corner(1, SHAFT.s0, SHAFT.y0), corner(2, SHAFT.s0, SHAFT.y0), u),
      lerp3(corner(1, SHAFT.s1, SHAFT.y1), corner(2, SHAFT.s1, SHAFT.y1), u),
      v,
    );
  const flankLength = Math.hypot(...sub3(flank(1, 0), flank(0, 0)));
  const flankHeight = SHAFT.y1 - SHAFT.y0;
  /** Point on the flank from horizontal units off the niche axis and height above the water. */
  const niche = (q: number, y: number) => flank(0.43 + q / flankLength, (y - SHAFT.y0) / flankHeight);
  const arch = (half: number, sill: number, spring: number): Vec3[] => [
    niche(-half, sill),
    ...Array.from({ length: 15 }, (_, k) => {
      const a = Math.PI * (1 - k / 14);
      return niche(Math.cos(a) * half, spring + Math.sin(a) * half);
    }),
    niche(half, sill),
  ];
  const inside = (polygon: readonly (readonly [number, number])[]) => (x: number, y: number) => {
    let hit = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const [ax, ay] = polygon[i];
      const [bx, by] = polygon[j];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
    }
    return hit;
  };
  const SILL = 1.62;
  const SPRING = 3.02;
  const HALF_IN = 0.68;
  const HALF_OUT = 1.08;
  const surround = inside(arch(HALF_OUT, SILL - 0.3, SPRING).map(screen));

  for (const face of ring(-0.35, 0.95, 1.19, 1.15)) {
    masonry({ point: face.point, group: "near", courses: 2, stone: 1.5, tone: (u) => flankTone(face.i, u) + 0.08 });
  }
  for (const face of ring(0.95, 1.05, 1.15, 1.02)) {
    engine.plane([face.point(0, 0), face.point(1, 0), face.point(1, 1), face.point(0, 1)], {
      group: "near",
      angle: 75,
      spacing: faceNose(face.i) ? 7 : 3.4,
      opacity: 0.6,
    });
  }
  for (const face of ring(SHAFT.y0, SHAFT.y1, SHAFT.s0, SHAFT.s1)) {
    const front = face.i === 1;
    masonry({
      point: face.point,
      group: "near",
      courses: 7,
      stone: 1.25,
      // The top courses sit in the shadow of the cap.
      tone: (u, v) => flankTone(face.i, u) + (v > 0.85 ? 0.22 : 0) + (v < 0.14 ? 0.08 : 0),
      skip: front ? surround : undefined,
    });
  }

  // Voussoirs, jambs and sill around the dark opening.
  const outer = arch(HALF_OUT, SILL, SPRING);
  const inner = arch(HALF_IN, SILL, SPRING);
  stroke(outer, "near", 1.1, 0.9, "outline");
  stroke(inner, "near", 1.3, 0.95, "outline");
  stroke(arch(HALF_OUT + 0.09, SILL, SPRING), "near", 0.5, 0.6);
  for (let k = 1; k < outer.length - 1; k++) stroke([inner[k], outer[k]], "near", 0.7, 0.8);
  for (let y = SILL + 0.45; y < SPRING - 0.2; y += 0.47) {
    for (const s of [-1, 1]) stroke([niche(s * HALF_IN, y), niche(s * HALF_OUT, y)], "near", 0.7, 0.8);
  }
  for (let k = 0; k < outer.length - 1; k++) {
    engine.plane([inner[k], inner[k + 1], outer[k + 1], outer[k]], {
      group: "near",
      angle: 62,
      spacing: k > 9 ? 2.4 : k > 4 ? 6 : 4.2,
      width: 0.45,
      opacity: 0.6,
    });
  }
  // Interior: a lit reveal on the right jamb, everything else deep shade.
  const reveal = arch(HALF_IN - 0.14, SILL + 0.1, SPRING - 0.05).map((p) => screen(p));
  const lit = inside([...reveal.map(([x, y]) => [x - 6, y + 2] as const)]);
  const opening = inside(inner.map(screen));
  for (const [angle, spacing, width] of [
    [90, 1.4, 0.8],
    [48, 2, 0.7],
    [-30, 2.6, 0.6],
  ] as const) {
    engine.plane(inner, { group: "near", angle, spacing, width, opacity: 0.85, role: "shade", skip: (x, y) => opening(x, y) && !lit(x, y) });
  }
  engine.plane(inner, { group: "near", angle: 8, spacing: 3.2, width: 0.45, opacity: 0.6, skip: lit });
  stroke(arch(HALF_IN - 0.2, SILL, SPRING - 0.06).slice(1), "near", 0.6, 0.7);
  const sill = [niche(-HALF_OUT - 0.14, SILL), niche(HALF_OUT + 0.14, SILL), niche(HALF_OUT + 0.14, SILL - 0.22), niche(-HALF_OUT - 0.14, SILL - 0.22)];
  stroke([...sill, sill[0]], "near", 1.1, 0.9, "outline");
  engine.plane(
    [niche(-HALF_OUT, SILL - 0.22), niche(HALF_OUT + 0.14, SILL - 0.22), niche(HALF_OUT + 0.05, SILL - 0.5), niche(-HALF_OUT + 0.2, SILL - 0.4)],
    { group: "near", angle: 64, spacing: 2.1, opacity: 0.75 },
  );

  // Stepped cap: bed mold in shadow with corbels, a projecting slab, two setbacks and the coping.
  const molding = (y0: number, y1: number, s0: number, s1: number, angle: number, weight: number) => {
    for (const face of ring(y0, y1, s0, s1)) {
      const tone = ramp(flankTone(face.i, 0.5) + weight);
      engine.plane([face.point(0, 0), face.point(1, 0), face.point(1, 1), face.point(0, 1)], {
        group: "near",
        angle,
        spacing: gapFor(tone),
        width: 0.5,
        opacity: 0.55 + tone * 0.3,
      });
    }
  };
  molding(4.55, 4.82, 0.93, 0.95, 90, 0.55);
  for (let i = 0; i < PLAN.length; i++) {
    if (!seen(i)) continue;
    const count = i === 1 ? 12 : 4;
    for (let k = 0; k < count; k++) {
      const u0 = (k + 0.28) / count;
      const u1 = (k + 0.72) / count;
      const p = (u: number, y: number) => lerp3(corner(i, 1.055, y), corner(i + 1, 1.055, y), u);
      const block = [p(u0, 4.6), p(u1, 4.6), p(u1, 4.84), p(u0, 4.84)];
      engine.surface((u, v) => lerp3(lerp3(block[0], block[1], u), lerp3(block[3], block[2], u), v), {
        group: "near",
        inside: offset(pier, 0, 0, 4.7),
        hatch: false,
        edges: ["u0", "u1", "v0"],
      });
      engine.plane(block, { group: "near", angle: 90, spacing: 3, opacity: 0.55 });
    }
  }
  molding(4.84, 5.2, 1.09, 1.09, 74, -0.16);
  molding(5.2, 5.32, 1.04, 1.02, 90, 0.24);
  molding(5.32, 5.74, 0.98, 0.98, 100, -0.1);
  molding(5.74, 5.9, 1.04, 1.04, 66, -0.2);
  engine.surface((u, v) => lerp3(offset(pier, 0, 0, 5.9), corner(Math.floor(u * 6), 1.04, 5.9), v), {
    group: "near",
    inside: offset(pier, 0, 0, 4),
    nu: 6,
    hatch: false,
  });
  // Ashlar joints on the frieze.
  for (let i = 0; i < PLAN.length; i++) {
    if (!seen(i)) continue;
    for (let k = 1; k < (i === 1 ? 5 : 2); k++) {
      const u = k / (i === 1 ? 5 : 2);
      const p = (y: number) => lerp3(corner(i, 0.985, y), corner(i + 1, 0.985, y), u);
      stroke([p(5.33), p(5.73)], "near", 0.7, 0.8);
    }
  }

  // Keystone over the arch.
  const key = [
    niche(-0.14, SPRING + HALF_IN - 0.06),
    niche(-0.22, SPRING + HALF_OUT + 0.14),
    niche(0.22, SPRING + HALF_OUT + 0.14),
    niche(0.14, SPRING + HALF_IN - 0.06),
  ];
  stroke([...key, key[0]], "near", 1.1, 0.95, "outline");
  stroke([lerp3(key[0], key[3], 0.5), lerp3(key[1], key[2], 0.5)], "near", 0.6, 0.8);

  /** A round boss or iron ring set into a face, given in `u, v` of that face. */
  const circle = (face: (u: number, v: number) => Vec3, u: number, v: number, radius: number, from = 0, to = 1) => {
    const centre = face(u, v);
    const right = norm3(sub3(face(u + 0.05, v), centre));
    return Array.from({ length: 17 }, (_, i) => {
      const a = (from + ((to - from) * i) / 16) * Math.PI * 2;
      return add3(centre, add3(scale3(right, Math.cos(a) * radius), [0, Math.sin(a) * radius, 0]));
    });
  };
  const frieze = (i: number) => (u: number, v: number) =>
    lerp3(corner(i, 0.99, 5.32 + v * 0.42), corner(i + 1, 0.99, 5.32 + v * 0.42), u);
  for (const u of [0.3, 0.7]) {
    stroke(circle(frieze(1), u, 0.5, 0.17), "near", 0.9, 0.95, "outline");
    stroke(circle(frieze(1), u, 0.5, 0.09), "near", 0.6, 0.85);
    stroke(circle(frieze(1), u, 0.5, 0.13, 0.62, 1.12), "near", 0.9, 0.85);
  }
  // Mooring rings above the plinth.
  const skirt = (i: number) => (u: number, v: number) =>
    lerp3(
      lerp3(corner(i, 1.04, 1.05), corner(i + 1, 1.04, 1.05), u),
      lerp3(corner(i, 0.93, 4.55), corner(i + 1, 0.93, 4.55), u),
      v,
    );
  for (const [i, u] of [
    [0, 0.5],
    [1, 0.14],
    [1, 0.86],
  ] as const) {
    stroke(circle(skirt(i), u, 0.2, 0.17), "near", 1.2, 0.95, "outline");
    stroke(circle(skirt(i), u, 0.25, 0.06), "near", 1.2, 0.95, "outline");
  }

  /* ---------------- deck, truss and railing */
  const deck = (t: number): Vec3 => {
    const p = lerp3(abutment, pier, t);
    return [p[0], 5.5 + 1.88 * t + Math.sin(Math.PI * Math.min(1, t)) * 0.7, p[2]];
  };
  const END = 1.26;
  const HALF = 1.7;
  const BAYS = 34;
  const depthGroup = (t: number): EngravingGroupName => (t < 0.45 ? "far" : t < 0.78 ? "mid" : "near");
  const PANELS = 26;
  for (let i = 0; i < PANELS; i++) {
    const t0 = (i / PANELS) * END;
    const t1 = ((i + 1) / PANELS) * END;
    const group = depthGroup(t0);
    const p = (t: number, y: number, s = HALF) => offset(deck(t), 0, s, y);
    const fascia = [p(t0, -0.46), p(t1, -0.46), p(t1, 0), p(t0, 0)];
    engine.surface((u, v) => lerp3(lerp3(fascia[0], fascia[1], u), lerp3(fascia[3], fascia[2], u), v), {
      group,
      inside: deck((t0 + t1) / 2),
      hatch: false,
    });
    const under = [p(t0, -0.46), p(t1, -0.46), p(t1, -0.46, -HALF), p(t0, -0.46, -HALF)];
    engine.surface((u, v) => lerp3(lerp3(under[0], under[1], u), lerp3(under[3], under[2], u), v), {
      group,
      inside: add3(deck((t0 + t1) / 2), [0, 2, 0]),
      hatch: false,
    });
    const heavy = group === "near" ? 1 : group === "mid" ? 0.8 : 0.6;
    // Coping, two moldings and the lower flange.
    stroke([p(t0, 0), p(t1, 0)], group, 1.3 * heavy, 0.95, "outline");
    stroke([p(t0, -0.08), p(t1, -0.08)], group, 0.6 * heavy, 0.8);
    stroke([p(t0, -0.37), p(t1, -0.37)], group, 0.6 * heavy, 0.7);
    stroke([p(t0, -0.46), p(t1, -0.46)], group, 1.2 * heavy, 0.95, "outline");
    // Soft tone in the lower half of the web.
    engine.plane([p(t0, -0.37), p(t1, -0.37), p(t1, -0.2), p(t0, -0.2)], {
      group,
      angle: 100,
      spacing: group === "far" ? 4.5 : 3,
      width: 0.45,
      opacity: 0.55,
    });
    stroke([p(t0, -0.08), p(t0, -0.37)], group, 0.8 * heavy, 0.85);
    if (group !== "far") {
      for (const f of [0.06, 0.12]) {
        const t = t0 + (t1 - t0) * f;
        stroke([p(t, -0.08), p(t, -0.37)], group, 0.5, 0.6);
      }
      for (let k = 1; k < 5; k++) {
        const c = p(t0 + ((t1 - t0) * k) / 5, -0.14);
        stroke([c, add3(c, [0.05, -0.02, 0])], group, 1.3, 0.75);
      }
    }
    // Underside: fine cross hatching that deepens under the far edge, broken by floor beams.
    stroke([p(t0, -0.46), p(t0, -0.46, -HALF)], group, 0.9 * heavy, 0.85);
    engine.plane(under, {
      group,
      angle: 64,
      spacing: group === "far" ? 4 : 3.1,
      width: 0.5,
      opacity: 0.66,
    });
    engine.plane([p(t0, -0.46, 0), p(t1, -0.46, 0), under[2], under[3]], {
      group,
      angle: 118,
      spacing: group === "far" ? 5 : 3.6,
      width: 0.45,
      opacity: 0.6,
    });
    stroke([p(t0, -0.46, -HALF), p(t1, -0.46, -HALF)], group, 0.8 * heavy, 0.8);
  }

  const TRUSS = 1.32;
  for (const side of [-1, 1] as const) {
    const front = side > 0;
    const edge = (t: number, y: number) => offset(deck(t), 0, side * HALF * 0.96, y);
    for (let i = 0; i < BAYS; i++) {
      const t0 = (i / BAYS) * END;
      const t1 = ((i + 1) / BAYS) * END;
      const group = front ? depthGroup(t0) : "far";
      const heavy = group === "near" ? 1.1 : group === "mid" ? 0.8 : 0.55;
      const low = (t: number, extra: number) => edge(t, -TRUSS - extra);
      stroke([low(t0, 0), low(t1, 0)], group, 1.1 * heavy, 0.9, "outline");
      stroke([low(t0, 0.12), low(t1, 0.12)], group, 0.6 * heavy, 0.8, "outline");
      stroke([edge(t0, -0.46), low(t0, 0)], group, 0.9 * heavy, 0.85);
      if (group === "near") stroke([edge(t0 + 0.003, -0.46), low(t0 + 0.003, 0)], group, 0.55, 0.7);
      // Braces drawn as two flanges, with a small gusset where they land.
      for (const [from, to] of [
        [edge(t0, -0.52), low(t1, -0.04)],
        [low(t0, -0.04), edge(t1, -0.52)],
      ] as const) {
        stroke([from, to], group, 0.7 * heavy, front ? 0.8 : 0.55);
        if (group === "near") stroke([add3(from, [0, -0.09, 0]), add3(to, [0, -0.09, 0])], group, 0.45, 0.65);
      }
      if (front && group !== "far") {
        stroke([low(t0 - 0.008, -0.22), low(t0, -0.34), low(t0 + 0.008, -0.22)], group, 0.6, 0.8);
      }
      stroke([edge(t0, 1.15), edge(t1, 1.15)], group, 1.1 * heavy, 0.9, "outline");
      stroke([edge(t0, 1.02), edge(t1, 1.02)], group, 0.5, 0.7);
      stroke([edge(t0, 0.14), edge(t1, 0.14)], group, 0.55, 0.7);
      const posts = front && t0 > 0.62 ? 6 : front ? 3 : 2;
      for (let k = 0; k < posts; k++) {
        const t = t0 + ((t1 - t0) * k) / posts;
        stroke([edge(t, 0), edge(t, k === 0 ? 1.15 : 1.02)], group, k === 0 ? heavy : 0.45, k === 0 ? 0.9 : 0.7);
      }
      if (i % 5 === 2 && front && t0 > 0.5) {
        const top = edge(t0, 2.3);
        stroke([edge(t0, 1.15), top], group, 1.2 * heavy, 0.9, "outline");
        const lamp = (s: number, y: number) => add3(top, [s, y, 0]);
        stroke([lamp(-0.13, 0), lamp(-0.23, 0.38), lamp(0.23, 0.38), lamp(0.13, 0), lamp(-0.13, 0)], group, 0.9 * heavy, 0.9, "outline");
        stroke([lamp(-0.31, 0.4), lamp(-0.1, 0.56), lamp(0, 0.7), lamp(0.1, 0.56), lamp(0.31, 0.4), lamp(-0.31, 0.4)], group, heavy, 0.9, "outline");
        stroke([lamp(-0.04, 0.02), lamp(-0.07, 0.36)], group, 0.5, 0.7);
        stroke([lamp(0.07, 0.02), lamp(0.13, 0.36)], group, 0.5, 0.7);
      }
    }
  }

  /* ---------------- far abutment */
  const block = (a0: number, a1: number, half: number, y0: number, y1: number, courses: number) => {
    const corners = [
      [a0, half],
      [a1, half],
      [a1, -half],
      [a0, -half],
    ] as const;
    corners.forEach(([a, s], i) => {
      const [b, t] = corners[(i + 1) % 4];
      const point = (u: number, v: number) => offset(abutment, a + (b - a) * u, s + (t - s) * u, y0 + (y1 - y0) * v);
      engine.surface(point, { group: "far", inside: offset(abutment, 0, 0, (y0 + y1) / 2), hatch: false });
      // Only the camera-facing sides carry stonework.
      if (i > 1) return;
      stroke([point(0, 0), point(1, 0), point(1, 1), point(0, 1), point(0, 0)], "far", 0.8, 0.75, "outline");
      masonry({ point, group: "far", courses, stone: 2, ink: 0.8, tone: (u) => (i === 0 ? 0.42 + u * 0.14 : 0.16) });
    });
  };
  block(-4, 1.5, 2.6, 0, 4.6, 5);
  block(-4.3, 1.8, 2.85, 4.6, 5.3, 1);

  /* ---------------- leaning A-frame mast on two bearing shoes */
  const apex = at(938, 126, 29);
  const foot = (side: number) => offset(pier, 0, side * 2.45, 5.9);
  const legAt = (side: number, t: number) => lerp3(foot(side), add3(apex, scale3(near, side * 0.34)), t);
  for (const side of [-1, 1] as const) {
    // The leg is cut level where it stands on the shoe, so the shoe sits right under that cut.
    const start = 0.95 / (apex[1] - 5.9);
    const stand = legAt(side, start);
    const centre: Vec3 = [stand[0], pier[1], stand[2]];
    const slab = (y0: number, y1: number, r0: number, r1: number, bias: number) => {
      const loop = (y: number, r: number): Vec3[] => [
        offset(centre, r, r, y),
        offset(centre, r, -r, y),
        offset(centre, -r, -r, y),
        offset(centre, -r, r, y),
      ];
      solid(engine, loop(y0, r0), loop(y1, r1), { group: "near", bias });
      const [a, b, , d] = loop(y0, r0 + 0.02);
      const [e, f, , h] = loop(y1, r1 + 0.02);
      for (const line of [
        [a, b],
        [a, d],
        [e, f],
        [a, e],
        [b, f],
      ]) stroke(line, "near", 1.2, 0.95, "outline");
      stroke([e, h], "near", 0.8, 0.85);
    };
    slab(5.9, 6.12, 0.98, 0.98, 0.1);
    slab(6.12, 6.85, 0.82, 0.64, -0.06);
    // Anchor bolts and the shadow the shoe throws on the coping.
    for (const k of [-0.6, 0, 0.6]) {
      const c = offset(centre, 0.99, k, 6.01);
      stroke([c, add3(c, [0.06, 0.02, 0])], "near", 1.4, 0.9);
    }
    engine.plane(
      [offset(centre, 1.0, -1.0, 5.9), offset(centre, 1.0, -1.7, 5.9), offset(centre, 1.0, -1.45, 5.74), offset(centre, 1.0, 0.9, 5.74), offset(centre, 1.0, 0.9, 5.9)],
      { group: "near", angle: 58, spacing: 2, width: 0.6, opacity: 0.85 },
    );
    const section = (p: Vec3, r: number): Vec3[] => [
      offset(p, r, r, 0),
      offset(p, r, -r, 0),
      offset(p, -r, -r, 0),
      offset(p, -r, r, 0),
    ];
    const low = section([stand[0], 6.85, stand[2]], 0.52);
    const high = section(legAt(side, 1), 0.27);
    solid(engine, low, high, { group: "near", across: true, bias: side > 0 ? -0.08 : 0.04 });
    for (const i of [0, 1, 3]) stroke([low[i], high[i]], "near", i === 0 ? 0.9 : 1.3, 0.95, "outline");
    stroke([low[3], low[0], low[1]], "near", 1.3, 0.95, "outline");
    // Riveted splice plates.
    for (let k = 1; k < 7; k++) {
      const t = k / 7.2;
      const r = 0.53 - 0.26 * t;
      const c = legAt(side, t);
      for (const dy of [0, 0.14]) {
        const p = add3(c, [0, dy, 0]);
        stroke([add3(p, [-r, 0, r]), add3(p, [r, 0, r])], "near", 0.7, 0.85);
      }
    }
  }
  for (const t of [0.5, 0.78]) beam(engine, legAt(-1, t), legAt(1, t), 0.16, 0.16, { group: "near", bias: 0.1 });
  const crown = (y: number) => add3(apex, scale3(norm3(sub3(apex, offset(pier, 0, 0, 5.9))), y));
  beam(engine, crown(-0.25), crown(0.35), 0.7, 0.62, { group: "near" });
  beam(engine, crown(0.35), crown(1.7), 0.4, 0.02, { group: "near" });

  /* ---------------- cables, the only blue, with sockets, collars and spacer ties */
  const cablePoint = (from: Vec3, to: Vec3, sag: number, t: number) => add3(lerp3(from, to, t), [0, -4 * t * (1 - t) * sag, 0]);
  const cable = (from: Vec3, to: Vec3, sag: number, width: number, opacity: number) => {
    engine.line(
      Array.from({ length: 13 }, (_, i) => cablePoint(from, to, sag, i / 12)),
      { group: "accent", role: "accent", width, opacity, keep: true },
    );
  };
  /** A short collar across a cable. */
  const collar = (from: Vec3, to: Vec3, sag: number, t: number, size: number) => {
    const c = cablePoint(from, to, sag, t);
    const [x0, y0] = screen(c);
    const [x1, y1] = screen(cablePoint(from, to, sag, t + 0.02));
    const l = Math.hypot(x1 - x0, y1 - y0) || 1;
    const [tx, ty] = [(x1 - x0) / l, (y1 - y0) / l];
    const depth = EYE[2] - c[2] - 0.1;
    for (const s of [-size * 0.5, size * 0.5]) {
      stroke(
        [at(x0 + tx * s - ty * size, y0 + ty * s + tx * size, depth), at(x0 + tx * s + ty * size, y0 + ty * s - tx * size, depth)],
        "near",
        1,
        0.95,
        "outline",
      );
    }
  };
  for (const side of [1, -1] as const) {
    const front = side > 0;
    const stays = Array.from({ length: 10 }, (_, i) => ({
      from: legAt(side, 0.975 - i * 0.043),
      to: offset(deck(0.14 + i * 0.079), 0, side * HALF, 0.05),
      sag: 0.45 - i * 0.04,
    }));
    for (const [i, s] of stays.entries()) {
      cable(s.from, s.to, s.sag, front ? 1.2 : 0.7, front ? 1 : 0.55);
      if (!front) continue;
      if (i > 2) collar(s.from, s.to, s.sag, 0.93, 2.6);
    }
    // Two spacer ties that hold the near fan together.
    if (front) {
      const nodes = stays.slice(1, 8).map((s) => {
        // Perspective bunches the far end, so search for the screen column instead of solving it.
        let t = 0;
        while (t < 0.95 && screen(cablePoint(s.from, s.to, s.sag, t))[0] > 770) t += 0.005;
        collar(s.from, s.to, s.sag, t, 2.2);
        return cablePoint(s.from, s.to, s.sag, t);
      });
      stroke(nodes, "near", 0.9, 0.9, "outline");
    }
  }
  // Back stays: one parallel fan leaving the frame to the right.
  const fan: (readonly [Vec3, Vec3])[] = Array.from({ length: 6 }, (_, i) => {
    const from = legAt(1, 0.975 - i * 0.052);
    const [x, y] = screen(from);
    const depth = EYE[2] - from[2];
    return [from, at(1216, y + (1216 - x) * 0.56, depth)] as const;
  });
  for (const [from, to] of fan) {
    cable(from, to, 0, 1.1, 0.95);
    collar(from, to, 0, 0.06, 3);
    collar(from, to, 0, 0.55, 2.4);
  }
  stroke(
    fan.map(([from, to]) => lerp3(from, to, 0.55)),
    "near",
    0.8,
    0.9,
    "outline",
  );

  /* ---------------- far bank: ridges, huts, poplars and a jetty, in thin light lines */
  const BANK = 100;
  const shore = 465 + (5 * 1200) / BANK;
  const flat = (points: readonly (readonly [number, number])[], width: number, opacity: number, role: EngravingRole = "detail", depth = BANK) =>
    engine.line(
      points.map(([x, y]) => at(x, y, depth)),
      { group: "far", role, width, opacity },
    );
  const hill = (base: number, amp: number, phase: number) => (x: number) =>
    base - amp * (0.55 * Math.sin(x * 0.0068 + phase) + 0.3 * Math.sin(x * 0.019 + phase * 2) + 0.15 * Math.sin(x * 0.047));
  for (const [profile, depth, opacity, step] of [
    [hill(shore - 92, 30, 1.1), 180, 0.45, 9],
    [hill(shore - 55, 22, 3.6), 140, 0.6, 7],
    [hill(shore - 24, 11, 5.2), 115, 0.65, 6],
  ] as const) {
    const xs = Array.from({ length: 101 }, (_, i) => 30 + i * 11.8);
    flat(xs.map((x) => [x, profile(x)] as const), 0.7, opacity, "outline", depth);
    // Contour strokes on the shaded flanks.
    for (let x = 40; x < 1190; x += step) {
      const slope = profile(x + 6) - profile(x - 6);
      const rows = Math.max(0, Math.min(5, Math.round(slope * 1.6 + 1)));
      for (let r = 0; r < rows; r++) {
        const x0 = x + r * 3 + rnd.range(-3, 3);
        const y0 = profile(x0) + 3 + r * 4.2;
        flat([[x0, y0], [x0 + step * 0.9, profile(x0 + step * 0.9) + 4.4 + r * 4.2]], 0.45, opacity * 0.85, "hatch", depth);
      }
    }
  }
  const hut = (x: number, y: number, w: number, h: number) => {
    const roof = h * 0.75;
    const gable = w * 0.34;
    flat([[x, y], [x, y - h], [x + gable / 2, y - h - roof], [x + gable, y - h], [x + gable, y], [x, y]], 0.8, 0.85, "outline", 96);
    flat([[x + gable, y], [x + w, y - 1.5], [x + w, y - h]], 0.8, 0.85, "outline", 96);
    flat([[x + gable / 2, y - h - roof], [x + w - gable / 2, y - h - roof + 1], [x + w + 3, y - h + 1], [x + gable - 1, y - h]], 0.8, 0.85, "outline", 96);
    for (let k = 3; k < w - gable; k += 2.8) {
      flat([[x + gable / 2 + k, y - h - roof + 2], [x + gable + k + 1, y - h - 1]], 0.45, 0.7, "hatch", 96);
    }
    for (let k = 2.5; k < h - 1; k += 2.6) flat([[x + gable + 1, y - k], [x + w - 1, y - k - 1]], 0.4, 0.35, "hatch", 96);
    flat([[x + gable * 0.3, y], [x + gable * 0.3, y - h * 0.62], [x + gable * 0.66, y - h * 0.62], [x + gable * 0.66, y]], 0.7, 0.85, "detail", 96);
    for (const f of [0.52, 0.76]) {
      const wx = x + w * f;
      flat([[wx, y - h * 0.7], [wx + 5, y - h * 0.72], [wx + 5, y - h * 0.34], [wx, y - h * 0.32], [wx, y - h * 0.7]], 0.6, 0.85, "detail", 96);
    }
    const chimney = x + w * 0.72;
    flat([[chimney, y - h - roof + 1], [chimney, y - h - roof - 7], [chimney + 4, y - h - roof - 7], [chimney + 4, y - h - roof + 1]], 0.7, 0.8, "outline", 96);
  };
  hut(338, shore - 6, 46, 17);
  hut(512, shore - 12, 58, 21);
  hut(580, shore - 8, 36, 14);
  // Poplars.
  for (const [x, h] of [
    [308, 30],
    [322, 40],
    [398, 34],
    [604, 44],
    [622, 32],
    [690, 26],
  ] as const) {
    const y = shore - 3;
    const half = h * 0.13;
    flat([[x, y], [x - half, y - h * 0.3], [x - half * 0.9, y - h * 0.65], [x, y - h]], 0.6, 0.75, "outline", 94);
    flat([[x, y - h], [x + half, y - h * 0.62], [x + half, y - h * 0.28], [x, y - 3]], 0.7, 0.85, "outline", 94);
    for (let k = 5; k < h - 5; k += 3) flat([[x - half * 0.4, y - k - 3], [x + half * 0.85, y - k + 1]], 0.45, 0.65, "hatch", 94);
  }
  // A plank jetty and a moored boat below the huts.
  flat([[420, shore + 5], [492, shore + 3]], 0.9, 0.9, "outline", 92);
  flat([[420, shore + 8], [492, shore + 6]], 0.5, 0.8, "detail", 92);
  for (let x = 424; x < 492; x += 11) flat([[x, shore + 5], [x, shore + 13]], 0.7, 0.8, "detail", 92);
  flat([[455, shore + 12], [462, shore + 18], [488, shore + 18], [500, shore + 11], [455, shore + 12]], 0.8, 0.9, "outline", 90);
  flat([[463, shore + 15], [492, shore + 14]], 0.5, 0.8, "detail", 90);
  flat(Array.from({ length: 40 }, (_, i) => [50 + i * 29.5, shore + Math.sin(i * 1.7) * 1.4] as const), 0.7, 0.75, "outline", 99);
  // Reeds and pebbles along the shore.
  for (let x = 60; x < 1180; x += 6.5) {
    const y = shore + rnd.range(0, 2.5);
    if (rnd.chance(0.55)) flat([[x, y], [x + rnd.range(-1.5, 2.5), y - rnd.range(3, 8)]], 0.45, 0.65, "hatch", 98);
    else flat([[x, y + 2], [x + rnd.range(3, 7), y + 2.5]], 0.5, 0.6, "hatch", 98);
  }
  for (let i = 0; i < 24; i++) {
    const x = [44, 236, 650][i % 3] + rnd.range(0, 62) + (i % 3 === 2 ? (i % 5) * 34 : 0);
    const depth = rnd.range(106, 112);
    const size = rnd.range(0.7, 1.25);
    const conifer = rnd.chance(0.5);
    const ry = (conifer ? 2.5 : 1.6) * size;
    const base = at(x, 465 + (5 * 1200) / depth, depth);
    engine.foliage([base[0], base[1] + ry * 0.95, base[2]], [(conifer ? 1.1 : 1.6) * size, ry, 1.1 * size], {
      group: "far",
      kind: conifer ? "conifer" : "broadleaf",
      seed: `far-${i}`,
    });
  }

  /* ---------------- boulders: a few faceted blocks, each plane hatched its own way */
  const rock = (x: number, y: number, depth: number, rx: number, ry: number, group: EngravingGroupName) => {
    const centre = at(x, y, depth);
    const local = createRandom(`rock-${x}-${y}`);
    const SIDES = 8;
    const turn = local.range(0, 1);
    const loop = (radius: number, height: number, skew: number): Vec3[] =>
      Array.from({ length: SIDES }, (_, i) => {
        const a = ((i + turn + skew) / SIDES) * Math.PI * 2;
        const r = radius * local.range(0.9, 1.08);
        return add3(centre, [Math.cos(a) * rx * r, ry * height * local.range(0.86, 1.14), Math.sin(a) * rx * 0.75 * r]);
      });
    const base = loop(0.96, -0.08, 0);
    const belly = loop(1, 0.42, 0.25);
    const shoulder = loop(0.66, 0.84, 0.55);
    const top = add3(centre, [rx * local.range(-0.25, 0.1), ry, 0]);
    const middle = add3(centre, [0, ry * 0.35, 0]);
    const facets: Vec3[][] = [];
    for (let i = 0; i < SIDES; i++) {
      const j = (i + 1) % SIDES;
      facets.push([base[i], base[j], belly[j], belly[i]], [belly[i], belly[j], shoulder[j], shoulder[i]], [shoulder[i], shoulder[j], top]);
    }
    for (const [index, facet] of facets.entries()) {
      for (let k = 1; k + 1 < facet.length; k++) {
        const [a, b, c] = [facet[0], facet[k], facet[k + 1]];
        engine.surface((u, v) => lerp3(lerp3(a, b, u), c, v), { group, inside: middle, hatch: false });
      }
      const [a, b] = facet;
      let n = norm3(cross3(sub3(b, a), sub3(facet[facet.length - 1], a)));
      if (dot3(n, sub3(mean(facet), middle)) < 0) n = scale3(n, -1);
      if (dot3(n, sub3(EYE, a)) <= 0) continue;
      const row = index % 3;
      const tone = ramp(darkness(n) * 0.9 + (row === 0 ? 0.36 : row === 1 ? 0.14 : 0));
      // Strokes run down the fall line of each plane.
      const fall = norm3([n[0] * n[1], n[1] * n[1] - 1, n[2] * n[1]]);
      const mid = mean(facet);
      const [x0, y0] = screen(mid);
      const [x1, y1] = screen(add3(mid, fall));
      const angle = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
      const ink = group === "far" ? 0.55 : 0.8;
      if (tone > 0.1) {
        engine.plane(facet, { group, angle, spacing: gapFor(tone), length: tone < 0.45 ? 0.55 : 1, width: 0.5, opacity: ink });
      }
      if (tone > 0.68) engine.plane(facet, { group, angle: angle + 30, spacing: gapFor(tone) * 1.7, width: 0.45, opacity: ink * 0.9, role: "shade" });
    }
    // A firm outline below, broken light edges between the planes, and a few cracks.
    const weight = group === "far" ? 0.55 : 1;
    for (let i = 0; i < SIDES; i++) {
      const j = (i + 1) % SIDES;
      stroke([base[i], base[j]], group, 1.3 * weight, 0.95, "outline");
      for (const [a, b, w] of [
        [base[i], belly[i], 0.8],
        [belly[i], belly[j], 0.6],
        [belly[i], shoulder[i], 0.6],
        [shoulder[i], shoulder[j], 0.7],
        [shoulder[i], top, 0.5],
      ] as const) {
        const bent = add3(lerp3(a, b, local.range(0.35, 0.65)), [local.range(-0.07, 0.07) * rx, local.range(-0.05, 0.05) * ry, 0]);
        if (local.chance(0.82)) stroke([a, bent, lerp3(a, b, local.range(0.8, 1))], group, w * weight, 0.85);
      }
      // Silhouette: the edges whose neighbor planes are turned away.
      for (const [a, b, c] of [
        [base[i], belly[i], 0],
        [belly[i], shoulder[i], 1],
        [shoulder[i], top, 2],
      ] as const) {
        const side = (k: number) => {
          const f = facets[k * 3 + c];
          let n = norm3(cross3(sub3(f[1], f[0]), sub3(f[f.length - 1], f[0])));
          if (dot3(n, sub3(mean(f), middle)) < 0) n = scale3(n, -1);
          return dot3(n, sub3(EYE, f[0])) > 0;
        };
        if (side(i) !== side((i + SIDES - 1) % SIDES)) stroke([a, b], group, 1.2 * weight, 0.95, "outline");
      }
      // Far side of the crest, drawn where it meets the sky.
      stroke([shoulder[i], shoulder[j]], group, 0.8 * weight, 0.85, "outline");
    }
  };
  rock(1150, 668, 27, 2.4, 2.1, "near");
  rock(1064, 694, 26, 1.25, 1.0, "near");
  rock(1118, 724, 22.5, 1.2, 0.72, "near");
  rock(1192, 640, 34, 3.0, 2.7, "mid");
  rock(626, 668, 31, 1.25, 0.8, "mid");
  rock(578, 682, 29, 0.6, 0.4, "mid");
  rock(352, 604, 46, 1.5, 0.85, "mid");
  rock(216, 558, 66, 1.9, 1.1, "far");

  const tree = (x: number, baseY: number, depth: number, rx: number, ry: number, kind: "broadleaf" | "conifer", group: EngravingGroupName) => {
    const base = at(x, baseY, depth);
    const center: Vec3 = [base[0], base[1] + ry * 1.12, base[2]];
    engine.foliage(center, [rx, ry, rx], { group, kind, seed: `tree-${x}-${baseY}` });
    const trunk = rx * 0.09;
    if (x < 100) return;
    for (const s of [-1, 1] as const) {
      stroke([add3(base, [s * trunk * 1.7, -0.3, 0]), add3(base, [s * trunk, ry * 0.55, 0])], group, 1, 0.8, "outline");
    }
  };
  tree(1120, 635, 40, 2.3, 4.6, "conifer", "mid");
  tree(1062, 617, 47, 1.9, 3.8, "conifer", "mid");
  tree(1192, 613, 33, 2.9, 3.4, "broadleaf", "near");
  tree(1012, 595, 58, 2.6, 2.7, "broadleaf", "mid");
  tree(792, 561, 68, 2.4, 4.4, "conifer", "far");
  tree(748, 555, 74, 2.8, 2.8, "broadleaf", "far");
  tree(120, 543, 84, 2.6, 4.2, "conifer", "far");
  tree(76, 543, 90, 3.4, 3, "broadleaf", "far");
  tree(216, 541, 88, 2.2, 3.6, "conifer", "far");

  /* ---------------- reeds: tapered blades that all lean with the current, a few with seed heads */
  for (const [x, y, size, heads] of [
    [1028, 718, 46, 2],
    [1180, 724, 54, 2],
    [690, 674, 26, 1],
    [330, 610, 18, 0],
  ] as const) {
    const depth = (5 * 1200) / (y - 465);
    const group: EngravingGroupName = y > 690 ? "near" : "mid";
    for (let i = 0; i < 7; i++) {
      const bx = x + (i - 3) * size * 0.12;
      const h = size * rnd.range(0.55, 1.15);
      const lean = (i - 3) * size * 0.11 + rnd.range(-3, 5);
      const bend = rnd.range(0.62, 0.78);
      const tip = at(bx + lean, y - h, depth);
      stroke([at(bx - 1.6, y, depth), at(bx + lean * 0.3 - 1.2, y - h * bend, depth), tip], group, 0.8, 0.95, "outline");
      stroke([at(bx + 1.6, y, depth), at(bx + lean * 0.42 + 1.2, y - h * (bend - 0.08), depth), tip], group, 0.6, 0.85);
    }
    for (let k = 0; k < heads; k++) {
      const hx = x + (k ? 1 : -1) * size * 0.13;
      const hy = y - size * (1.22 - k * 0.14);
      stroke([at(hx, y - 4, depth), at(hx, hy, depth)], group, 0.8, 0.9, "outline");
      stroke([at(hx, hy - 10, depth), at(hx, hy - 15, depth)], group, 0.6, 0.9);
      const head = [at(hx - 2.2, hy, depth), at(hx - 2.2, hy - 10, depth), at(hx + 2.2, hy - 10, depth), at(hx + 2.2, hy, depth)];
      stroke([...head, head[0]], group, 0.9, 0.95, "outline");
      for (let d = -1; d <= 1; d++) stroke([at(hx + d, hy - 1, depth), at(hx + d, hy - 9, depth)], group, 0.7, 0.9, "hatch");
    }
  }

  for (let y = 676; y < 752; y += 3.4) {
    const spread = (y - 676) / 76;
    let x = 862 + rnd.range(-10, 10) - spread * 16;
    while (x < 1064 + spread * 10) {
      const long = rnd.range(6, 24) * (1 - spread * 0.45);
      const depth = (5 * 1200) / (y - 465);
      // Darker under the shaded flank than under the lit nose.
      if (rnd.chance((x > 935 ? 0.9 : 0.55) * (1 - spread * 0.55))) {
        stroke([at(x, y, depth), at(x + long, y + rnd.range(-0.4, 0.4), depth)], "mid", 0.6, 0.7 - spread * 0.3, "hatch");
      }
      x += long + rnd.range(2, 7);
    }
  }
  engine.water({ group: "mid", top: 528, bottom: 758 });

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
  const roleOpacity = (role: EngravingRole) => (dark ? DARK_ROLE_OPACITY[role] : 1);
  const drawing = order
    .map((layer) => {
      const color = layer === "accent" ? accent : ink;
      const paths = scene.groups[layer]
        .map(
          (p) =>
            `<path d="${p.d}" stroke-width="${p.width}" stroke-opacity="${(p.opacity * roleOpacity(p.role)).toFixed(3)}"/>`,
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
