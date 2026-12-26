import { add3, lerp3, EngravingEngine, type EngravingGroupName, type EngravingRole, type EngravingScene, type Vec2, type Vec3 } from "../../src/lib/hatch";
import { createRandom } from "../../src/lib/random";
import { EYE, SUN, ramp, gapFor, mean } from "./shared";

const WIDTH = 640;
const HEIGHT = 822;
/** Camera depth of the crane's working plane. */
const DEPTH = 28;

const lerp2 = (a: Vec2, b: Vec2, t: number): Vec2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

interface FaceStyle {
  readonly group?: EngravingGroupName;
  /** Stroke direction on screen in degrees. */
  readonly angle?: number;
  /** Outline width, `0` for none. */
  readonly edge?: number;
  /** Share of each hatch stroke that is drawn. */
  readonly length?: number;
  readonly gap?: number;
}

interface LineStyle {
  readonly group?: EngravingGroupName;
  readonly width?: number;
  readonly opacity?: number;
  readonly role?: EngravingRole;
}

/** Screen-space drawing tools on top of one engine. `z` is a depth offset, negative toward the camera. */
function createKit(id: string, visibility: (x: number, y: number) => number) {
  const engine = new EngravingEngine({
    id,
    width: WIDTH,
    height: HEIGHT,
    eye: EYE,
    focal: 1200,
    centerX: 320,
    horizonY: 520,
    sun: SUN,
    seed: `hantui-${id}`,
    fade: visibility,
  });
  const rnd = createRandom(`${id}-scene`);
  const at = (p: Vec2, z: number): Vec3 => engine.unproject(p[0], p[1], DEPTH + z);

  const line = (points: readonly Vec2[], z: number, style: LineStyle = {}) =>
    engine.line(
      points.map((p) => at(p, z)),
      {
        group: style.group ?? "near",
        role: style.role ?? "detail",
        width: style.width ?? 0.7,
        opacity: style.opacity ?? 0.85,
      },
    );
  const edge = (points: readonly Vec2[], z: number, width = 1.1, group: EngravingGroupName = "near") =>
    line(points, z, { group, width, opacity: group === "near" ? 0.9 : 0.66, role: "outline" });

  /** An opaque flat polygon (convex) with its own strokes. */
  const face = (points: readonly Vec2[], z: number | readonly number[], tone: number, style: FaceStyle = {}) => {
    const group = style.group ?? "near";
    const p = points.map((q, i) => at(q, typeof z === "number" ? z : z[i]));
    const behind = add3(mean(p), [0, 0, -1]);
    for (let k = 1; k + 1 < p.length; k++) {
      const [a, b, c] = [p[0], p[k], p[k + 1]];
      engine.surface((u, v) => lerp3(lerp3(a, b, u), c, v), { group, inside: behind, hatch: false });
    }
    const angle = style.angle ?? 62;
    const soft = group === "near" ? 1 : 0.78;
    if (tone > 0.08) {
      engine.plane(p, {
        group,
        angle: angle + rnd.range(-4, 4),
        spacing: style.gap ?? gapFor(tone),
        length: style.length ?? (tone < 0.3 ? 0.4 + tone : 1),
        anchor: rnd.chance(0.7) ? 0 : 1,
        width: 0.45,
        opacity: (0.5 + tone * 0.4) * soft,
      });
    }
    if (tone > 0.64) {
      engine.plane(p, { group, angle: angle + 42, spacing: gapFor(tone) * 1.8, width: 0.45, opacity: 0.66 * soft, role: "shade" });
    }
    const width = style.edge ?? 1.1;
    if (width > 0) {
      const closed = [...p, p[0]];
      engine.line(closed, { group, role: "outline", width, opacity: group === "near" ? 0.9 : 0.66 });
    }
  };

  const rect = (x0: number, y0: number, x1: number, y1: number): Vec2[] => [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];

  /** A block seen a little from the side: `ox` shows the right (+) or left (-) flank, `oy` the top (-). */
  const box = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    z: number,
    ox: number,
    oy: number,
    tones: readonly [front: number, side: number, top: number],
    style: FaceStyle = {},
  ) => {
    const x = ox > 0 ? x1 : x0;
    const back = z + 0.55;
    if (ox !== 0) face([[x, y0], [x + ox, y0 + oy], [x + ox, y1 + oy], [x, y1]], [z, back, back, z], tones[1], { ...style, angle: 92, length: 1 });
    if (oy < 0) face([[x0, y0], [x0 + ox, y0 + oy], [x1 + ox, y0 + oy], [x1, y0]], [z, back, back, z], tones[2], { ...style, angle: 135 });
    face(rect(x0, y0, x1, y1), z, tones[0], style);
  };

  /** A flat member from `a` to `b`, `wa` and `wb` px wide. */
  const bar = (a: Vec2, b: Vec2, wa: number, wb: number, z: number, tone: number, style: FaceStyle = {}) => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / length;
    const ny = (b[0] - a[0]) / length;
    const axis = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
    face(
      [
        [a[0] + (nx * wa) / 2, a[1] + (ny * wa) / 2],
        [b[0] + (nx * wb) / 2, b[1] + (ny * wb) / 2],
        [b[0] - (nx * wb) / 2, b[1] - (ny * wb) / 2],
        [a[0] - (nx * wa) / 2, a[1] - (ny * wa) / 2],
      ],
      z,
      tone,
      { angle: axis + 58, length: 1, ...style },
    );
  };

  const arc = (cx: number, cy: number, r: number, from = 0, to = 1, steps = 22, squash = 1): Vec2[] =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const a = (from + ((to - from) * i) / steps) * Math.PI * 2;
      return [cx + Math.cos(a) * r * squash, cy + Math.sin(a) * r] as const;
    });

  /** A spoked wheel or sheave with a turned rim. */
  const wheel = (cx: number, cy: number, r: number, z: number, spokes: number, group: EngravingGroupName = "near") => {
    face(arc(cx, cy, r, 0, 1, 20).slice(0, -1), z, 0.1, { group, edge: 1.2 });
    edge(arc(cx, cy, r * 0.76), z, 0.8, group);
    for (let i = 0; i < spokes; i++) {
      const a = ((i + 0.3) / spokes) * Math.PI * 2;
      for (const s of [-0.11, 0.11]) {
        line(
          [
            [cx + Math.cos(a + s * 2) * r * 0.2, cy + Math.sin(a + s * 2) * r * 0.2],
            [cx + Math.cos(a + s * 0.6) * r * 0.76, cy + Math.sin(a + s * 0.6) * r * 0.76],
          ],
          z,
          { group, width: 0.6 },
        );
      }
    }
    edge(arc(cx, cy, r * 0.24), z, 0.9, group);
    edge(arc(cx, cy, Math.max(0.9, r * 0.08)), z, 1.2, group);
    // Shade along the lower right of the rim.
    for (let k = 0; k < r * 1.1; k++) {
      const a = -0.05 + (k / (r * 1.1)) * 0.42;
      const [c, s] = [Math.cos(a * Math.PI * 2), Math.sin(a * Math.PI * 2)];
      line([[cx + c * r * 0.8, cy + s * r * 0.8], [cx + c * r * 0.97, cy + s * r * 0.97]], z, { group, width: 0.5, role: "hatch" });
    }
  };

  const rivet = (x: number, y: number, z: number, group: EngravingGroupName = "near") =>
    line([[x - 0.8, y], [x + 0.9, y + 0.5]], z, { group, width: 1.3, opacity: group === "near" ? 0.85 : 0.55 });

  /** Railing with posts, top rail and knee rail. */
  const railing = (x0: number, x1: number, y: number, z: number, height: number, posts: number) => {
    edge([[x0, y - height], [x1, y - height]], z, 1.1);
    line([[x0, y - height + 2.5], [x1, y - height + 2.5]], z, { width: 0.5 });
    line([[x0, y - height * 0.5], [x1, y - height * 0.5]], z, { width: 0.6 });
    for (let i = 0; i <= posts; i++) {
      const x = x0 + ((x1 - x0) * i) / posts;
      edge([[x, y], [x, y - height]], z, 0.9);
      line([[x + 1.8, y], [x + 1.8, y - height + 2]], z, { width: 0.45, opacity: 0.6 });
    }
  };

  const ladder = (a: Vec2, b: Vec2, width: number, z: number) => {
    for (const s of [0, width]) {
      edge([[a[0] + s, a[1]], [b[0] + s, b[1]]], z, 1);
      line([[a[0] + s + 2, a[1]], [b[0] + s + 2, b[1]]], z, { width: 0.45 });
    }
    const rungs = Math.round(Math.abs(a[1] - b[1]) / 9);
    for (let i = 1; i < rungs; i++) {
      const x = a[0] + ((b[0] - a[0]) * i) / rungs;
      const y = a[1] + ((b[1] - a[1]) * i) / rungs;
      line([[x + 2, y], [x + width, y]], z, { width: 0.8 });
      line([[x + 3, y + 1.8], [x + width, y + 1.8]], z, { width: 0.45, role: "hatch" });
    }
  };

  /** A timber packing case with boards, frame and brace. */
  const crate = (x: number, y: number, w: number, h: number, z: number, side: number) => {
    box(x, y - h, x + w, y, z, side, -9, [0.22, 0.66, 0.06], { angle: 92, length: 0.55 });
    const m = 4;
    edge([...rect(x + m, y - h + m, x + w - m, y - m), [x + m, y - h + m]], z, 0.8);
    line([[x + m, y - m - 4], [x + w - m - 4, y - h + m]], z, { width: 0.8 });
    line([[x + m + 4, y - m], [x + w - m, y - h + m + 4]], z, { width: 0.8 });
    for (const px of [x + 2, x + w - 2]) for (const py of [y - h + 2, y - 2]) rivet(px, py, z);
    line([[x + 2, y + 2.5], [x + w + side, y + 2.5]], z, { width: 0.8, role: "hatch" });
    line([[x + 8, y + 5], [x + w + side + 6, y + 5]], z, { width: 0.5, role: "hatch", opacity: 0.6 });
  };

  /** A flat coil of rope lying on the deck. */
  const coil = (cx: number, cy: number, r: number, z: number) => {
    face(arc(cx, cy, r * 0.34, 0, 1, 18, 2.7).slice(0, -1), z, 0.05, { edge: 0 });
    for (let k = 0; k < 5; k++) {
      const s = 1 - k * 0.16;
      const lift = k * 1.2;
      edge(arc(cx + rnd.range(-1, 1), cy - lift, r * 0.34 * s, 0, 1, 24, 2.7), z, k === 0 ? 1.2 : 0.8);
    }
    for (let i = 0; i < 22; i++) {
      const a = (i / 40) * Math.PI * 2 - 0.15;
      const x = cx + Math.cos(a) * r * 0.92;
      const y = cy + Math.sin(a) * r * 0.34;
      line([[x, y], [x - 2, y - 4]], z, { width: 0.6 });
    }
    line([[cx + r * 0.8, cy + 3], [cx + r * 1.15, cy + 8], [cx + r * 1.5, cy + 6]], z, { width: 1.2 });
    line([[cx + r * 0.8, cy + 6], [cx + r * 1.12, cy + 10.5], [cx + r * 1.5, cy + 8.5]], z, { width: 0.6 });
  };

  const bollard = (x: number, y: number, s: number, z: number) => {
    const outline: Vec2[] = [
      [x - 10 * s, y],
      [x - 7 * s, y - 6 * s],
      [x - 6 * s, y - 22 * s],
      [x - 11 * s, y - 26 * s],
      [x - 9 * s, y - 31 * s],
      [x - 3 * s, y - 34 * s],
      [x + 5 * s, y - 34 * s],
      [x + 11 * s, y - 31 * s],
      [x + 13 * s, y - 26 * s],
      [x + 7 * s, y - 22 * s],
      [x + 8 * s, y - 6 * s],
      [x + 12 * s, y],
    ];
    face(outline, z, 0, { edge: 1.3 });
    line([[x - 11 * s, y - 26 * s], [x, y - 24 * s], [x + 13 * s, y - 26 * s]], z, { width: 0.8 });
    line([[x - 7 * s, y - 6 * s], [x, y - 4 * s], [x + 8 * s, y - 6 * s]], z, { width: 0.8 });
    for (let k = 0; k < 9; k++) {
      const px = x + (-1 + k * 0.95) * s;
      line([[px, y - 21 * s], [px + 0.6 * s, y - (k > 3 ? 5 : 11) * s]], z, { width: k > 5 ? 0.7 : 0.45, role: "hatch" });
    }
    for (let k = 0; k < 5; k++) line([[x + (1 + k * 2) * s, y - 32 * s], [x + (3 + k * 2) * s, y - 27 * s]], z, { width: 0.5, role: "hatch" });
    line([[x + 8 * s, y + 2], [x + 25 * s, y + 2]], z, { width: 0.8, role: "hatch" });
    line([[x + 2 * s, y + 4.5], [x + 21 * s, y + 4.5]], z, { width: 0.5, role: "hatch" });
  };

  /** Stone quay: coping, two courses of single blocks, rails, planks of light and water below. */
  const quay = (x0: number, x1: number) => {
    const TOP = 700;
    face(rect(x0, 668, x1, TOP), 0.9, 0, { edge: 0 });
    edge([[x0, 668], [x1, 668]], 0.6, 0.9);
    // Rails on their sleepers.
    for (let x = x0 + 6; x < x1 - 8; x += 15) {
      line([[x, 678], [x - 5, 693]], 0.3, { width: 0.8, opacity: 0.7 });
      line([[x + 4, 678], [x - 1, 693]], 0.3, { width: 0.45, opacity: 0.6 });
    }
    for (const y of [679, 690]) {
      edge([[x0, y], [x1, y]], 0, 1.1);
      line([[x0, y + 2.4], [x1, y + 2.4]], 0, { width: 0.5 });
    }
    // Coping with its shadow.
    face(rect(x0, TOP, x1, TOP + 9), 0, 0.14, { angle: 100, edge: 1.2 });
    face(rect(x0, TOP + 9, x1, TOP + 14), 0.4, 0.9, { angle: 90, edge: 0.6, gap: 1.5 });
    for (let course = 0; course < 2; course++) {
      const y0 = TOP + 14 + course * 20;
      let x = x0 - (course ? 24 : 0);
      while (x < x1) {
        const w = rnd.range(42, 62);
        const a = Math.max(x0, x);
        const b = Math.min(x1, x + w);
        if (b - a > 8) {
          face(rect(a, y0, b, y0 + 20), 0.4, ramp(0.28 + course * 0.34 + rnd.range(-0.12, 0.12)), {
            angle: 90 + rnd.range(-30, 24),
            length: 0.72,
            edge: 0.8,
          });
          line([[a + 2, y0 + 2], [b - 2, y0 + 2]], 0.3, { width: 0.45, opacity: 0.6 });
          if (rnd.chance(0.5)) line([[a + w * 0.2, y0 + 13], [a + w * 0.28, y0 + 15], [a + w * 0.37, y0 + 14]], 0.3, { width: 0.6 });
        }
        x += w;
      }
    }
    // Timber fenders bolted to the wall.
    for (const f of [0.2, 0.46, 0.83]) {
      const x = x0 + (x1 - x0) * f;
      face(rect(x, TOP + 4, x + 7, 759), -0.3, 0.14, { angle: 92 });
      face(rect(x + 7, TOP + 4, x + 12, 759), -0.3, 0.8, { angle: 40 });
      for (const y of [TOP + 12, 744]) rivet(x + 3.5, y, -0.35);
    }
    // A mooring ring on the wall.
    const ringX = x0 + (x1 - x0) * 0.62;
    edge(arc(ringX, 734, 6), 0, 1.2);
    edge(arc(ringX, 727, 2.4), 0, 1.1);
    // Water: short level strokes, denser under the wall and thinning into the page.
    for (let y = 757, row = 0; y < 818; y += 3 + row * 0.42, row++) {
      const t = (y - 757) / 61;
      let x = x0 + rnd.range(-8, 14);
      while (x < x1 + t * 30) {
        const long = rnd.range(8, 30) * (1 - t * 0.3);
        if (rnd.chance(0.86 - t * 0.55)) {
          line([[x, y + rnd.range(-0.5, 0.5)], [x + long * 0.5, y + rnd.range(-1, 0.3)], [x + long, y + rnd.range(-0.5, 0.5)]], -0.2, {
            group: "mid",
            width: t < 0.25 ? 0.7 : 0.5,
            opacity: 0.75 - t * 0.35,
            role: "hatch",
          });
        }
        x += long + rnd.range(3, 9) + t * 10;
      }
    }
  };

  return { engine, rnd, at, line, edge, face, rect, box, bar, arc, wheel, rivet, railing, ladder, crate, coil, bollard, quay };
}

type Kit = ReturnType<typeof createKit>;

/** The one blue stroke: a continuous hoisting cable. */
function cable(kit: Kit, points: readonly Vec2[]): void {
  kit.engine.line(
    points.map((p) => kit.at(p, -2.2)),
    { group: "accent", role: "accent", width: 1.3, opacity: 1, keep: true },
  );
}

/** Hook block hanging on a cable that arrives from `(x - dx, y - dy)`: it leans with the pull. */
function hookBlock(kit: Kit, x: number, y: number, lean: number): void {
  const { face, edge, line, wheel } = kit;
  const turn = (u: number, v: number): Vec2 => [x + u * Math.cos(lean) + v * Math.sin(lean), y - u * Math.sin(lean) + v * Math.cos(lean)];
  const shape = (points: readonly (readonly [number, number])[]) => points.map(([u, v]) => turn(u, v));
  const Z = -1.6;
  face(shape([[-4, 0], [4, 0], [10, 9], [9, 22], [4, 27], [-4, 27], [-9, 22], [-10, 9]]), Z, 0.06, { edge: 1.3 });
  face(shape([[3, 2], [9, 10], [8, 21], [3, 25]]), Z - 0.01, 0.62, { angle: 30, edge: 0.7 });
  const hub = turn(-1, 13);
  wheel(hub[0], hub[1], 6, Z - 0.05, 4);
  face(shape([[-5, 27], [5, 27], [4, 32], [-4, 32]]), Z, 0.5, { angle: 90 });
  // Swivel shank and the forged hook.
  face(shape([[-2.2, 32], [2.2, 32], [2.2, 39], [-2.2, 39]]), Z, 0.3, { angle: 90 });
  const outer = shape([[2.2, 39], [3, 43], [8.5, 48], [9.5, 55], [5, 61], [-2, 62], [-8, 58], [-10, 52], [-9.5, 49]]);
  const inner = shape([[-2.2, 39], [-1.5, 44], [3.5, 49.5], [4.2, 54], [2, 56.5], [-1.5, 57], [-4.5, 54.5], [-6, 51], [-9.5, 49]]);
  edge(outer, Z, 1.4);
  edge(inner, Z, 1.1);
  for (let i = 1; i < 6; i++) line([lerp2(outer[i], inner[i], 0.1), lerp2(outer[i + 1], inner[i], 0.55)], Z, { width: 0.6 });
}

/** A riveted lattice harbor crane on rails, its jib reaching in from the left page edge. */
export function buildCraneLeftScene(): EngravingScene {
  const kit = createKit("crane-left", (x, y) =>
    Math.min(ramp((HEIGHT - y) / 34), Math.max(ramp((620 - y) / 30), ramp((470 - x) / 165))),
  );
  const { rnd, line, edge, face, rect, box, bar, arc, wheel, rivet, railing, ladder, crate, coil, bollard, quay } = kit;

  quay(-12, 486);

  /* ---------------- travelling base: a riveted girder on four wheels */
  for (const x of [34, 78, 160, 204]) {
    wheel(x, 667, 13, -0.9, 6);
    box(x - 6, 650, x + 6, 658, -1.5, 3, 0, [0.4, 0.75, 0], { length: 1 });
  }
  box(8, 632, 226, 655, -0.4, 12, -7, [0.26, 0.72, 0.08], { angle: 100 });
  edge([[8, 636], [226, 636]], -0.4, 0.8);
  edge([[8, 651], [226, 651]], -0.4, 0.8);
  for (let x = 14; x < 226; x += 9) {
    rivet(x, 633.8, -0.4);
    rivet(x, 653, -0.4);
  }
  for (const x of [56, 118, 182]) {
    edge([[x - 14, 651], [x - 4, 637], [x + 4, 637], [x + 14, 651]], -0.45, 0.9);
    for (const d of [-5, 0, 5]) rivet(x + d, 646, -0.45);
  }
  // Slewing ring under the house.
  box(50, 620, 190, 632, -0.5, 8, 0, [0.42, 0.75, 0], { angle: 90, gap: 3.2 });
  for (let x = 55; x < 190; x += 7) edge([[x, 622], [x, 630]], -0.5, 0.8);

  face(rect(14, 655, 220, 664), 0.2, 0.82, { angle: 64, edge: 0, gap: 1.7 });

  /* ---------------- counterweight: stacked cast slabs, cut off by the page edge */
  for (let i = 0; i < 4; i++) {
    const y = 551 + i * 16;
    box(-14, y, 46 - (i === 0 ? 4 : 0), y + 15, -0.3, 8, -5, [0.56 + i * 0.07, 0.86, 0.1], { angle: 58 + i * 9 });
    rivet(8, y + 7.5, -0.3);
    rivet(34, y + 7.5, -0.3);
  }
  edge([[20, 546], [20, 612]], -0.5, 1.2);
  edge([[24, 546], [24, 612]], -0.5, 0.7);
  edge(arc(22, 542, 4), -0.5, 1.1);

  /* ---------------- machine house */
  box(48, 508, 184, 614, 0, 20, -8, [0.1, 0.62, 0], { angle: 90, length: 0.42 });
  for (let x = 58; x < 182; x += 10.5) {
    line([[x, 510], [x, 612]], 0, { width: 0.6, opacity: 0.7 });
    line([[x + 1.8, 512], [x + 1.8, 612]], 0, { width: 0.45, opacity: 0.45, role: "hatch" });
  }
  // Curved iron roof with seams and an eave.
  const roof: Vec2[] = [[42, 508], [50, 496], [70, 487], [116, 482], [162, 487], [182, 496], [190, 508]];
  face(roof, -0.35, 0.12, { angle: 96, edge: 1.3 });
  face([[190, 508], [182, 496], [200, 489], [210, 500]], [-0.35, -0.35, 0.2, 0.2], 0.7, { angle: 30 });
  for (let x = 54; x < 182; x += 13) {
    const top = 482 + ((x - 116) / 74) ** 2 * 22;
    line([[x, top + 3], [x + (x - 116) * 0.04, 506]], -0.4, { width: 0.7 });
    line([[x + 2.5, top + 5], [x + 2.5 + (x - 116) * 0.04, 506]], -0.4, { width: 0.45, role: "hatch" });
  }
  face(rect(42, 508, 190, 513), -0.4, 0.3, { angle: 90 });
  face(rect(48, 513, 184, 521), -0.1, 0.86, { angle: 70, edge: 0, gap: 1.6 });
  // Stove pipe with a rain cap.
  box(56, 466, 65, 492, -0.6, 4, 0, [0.3, 0.75, 0], { angle: 90 });
  face([[50, 467], [60.5, 458], [71, 467]], -0.65, 0.4, { angle: 40 });
  edge([[55, 477], [69, 477]], -0.65, 1);
  // Two arched windows.
  for (const x of [62, 98]) {
    const outline: Vec2[] = [[x, 578], [x, 544], ...arc(x + 13, 544, 13, 0.5, 1, 10).slice(1), [x + 26, 578]];
    face(outline, -0.4, 0.04, { edge: 1.3 });
    const glass: Vec2[] = [[x + 3.5, 575], [x + 3.5, 545], ...arc(x + 13, 545, 9.5, 0.5, 1, 10).slice(1), [x + 22.5, 575]];
    face(glass, -0.45, 0.7, { angle: 52, edge: 0.8, gap: 2.4 });
    edge([[x + 13, 536], [x + 13, 575]], -0.5, 0.9);
    edge([[x + 3.5, 548], [x + 22.5, 548]], -0.5, 0.9);
    edge([[x + 3.5, 562], [x + 22.5, 562]], -0.5, 0.9);
    box(x - 3, 578, x + 29, 583, -0.7, 4, -2, [0.2, 0.7, 0], {});
    line([[x, 586], [x + 28, 586]], -0.3, { width: 1, role: "hatch" });
  }
  // Door with braced boards, hinges and a handle.
  box(138, 537, 170, 613, -0.4, 0, 0, [0.3, 0, 0], { angle: 90, length: 0.8 });
  edge([...rect(141.5, 541, 166.5, 610), [141.5, 541]], -0.45, 0.8);
  for (const y of [551, 596]) {
    face(rect(141.5, y, 160, y + 4), -0.5, 0.6, { angle: 45, edge: 0.8 });
  }
  line([[144, 595], [164, 557]], -0.5, { width: 0.9 });
  line([[148, 596], [166, 562]], -0.5, { width: 0.9 });
  edge(arc(161, 576, 2.6), -0.55, 1.2);
  face([[134, 537], [154, 527], [174, 537]], -0.6, 0.3, { angle: 60 });
  // Lantern by the door.
  edge([[126, 519], [132, 519], [132, 524]], -0.8, 1);
  face([[128, 526], [136, 526], [134.5, 537], [129.5, 537]], -0.8, 0.1, { edge: 1.1 });
  face([[126, 526], [132, 521], [138, 526]], -0.85, 0.7, { angle: 0 });

  /* ---------------- gantry on the roof and the tie ropes that hold the jib */
  const apex: Vec2 = [96, 364];
  const tip: Vec2 = [340, 128];
  bar([150, 490], apex, 10, 7, 0.5, 0.55);
  bar([62, 493], apex, 11, 8, -0.1, 0.18, { angle: 20 });
  for (const t of [0.34, 0.66]) {
    bar(lerp2([62, 493], apex, t), lerp2([150, 490], apex, t), 4.5, 4.5, -0.3, 0.2);
  }
  line([lerp2([62, 493], apex, 0.02), lerp2([150, 490], apex, 0.33)], 0.2, { width: 0.9 });
  line([lerp2([150, 490], apex, 0.33), lerp2([62, 493], apex, 0.64)], 0.2, { width: 0.9 });
  // Back stay down to the counterweight.
  edge([[93, 366], [6, 551]], -0.2, 1.1);
  line([[97, 368], [11, 551]], -0.2, { width: 0.6 });
  // Pendant ropes to the jib head, joined by short links.
  edge([[apex[0], apex[1] - 4], [tip[0] - 8, tip[1] - 2]], -0.2, 1.1);
  edge([[apex[0] + 3, apex[1] + 2], [tip[0] - 5, tip[1] + 3]], -0.2, 0.8);
  for (const t of [0.3, 0.62]) {
    const p = lerp2([apex[0], apex[1] - 4], [tip[0] - 8, tip[1] - 2], t);
    edge(arc(p[0] + 1.5, p[1] + 2.5, 4), -0.3, 1);
  }
  wheel(apex[0], apex[1], 12, -0.6, 4);

  /* ---------------- the long tapering lattice jib */
  const foot: Vec2 = [206, 614];
  const axis: Vec2 = [tip[0] - foot[0], tip[1] - foot[1]];
  const length = Math.hypot(...axis);
  const normal: Vec2 = [-axis[1] / length, axis[0] / length];
  /** Point on the jib: `t` from foot to head, `s` -1 upper left chord, 1 lower right chord. */
  const jib = (t: number, s: number): Vec2 => {
    const half = t < 0.14 ? 8 + (t / 0.14) * 17 : 25 - ((t - 0.14) / 0.86) * 16.5;
    return [foot[0] + axis[0] * t + normal[0] * half * s, foot[1] + axis[1] * t + normal[1] * half * s];
  };
  const back = (p: Vec2): Vec2 => [p[0] + 9, p[1] - 5];
  const knots = [0, 0.07, 0.14, 0.225, 0.31, 0.395, 0.475, 0.555, 0.63, 0.7, 0.77, 0.835, 0.895, 0.95, 1];
  const BACK = 0.9;
  for (let i = 0; i + 1 < knots.length; i++) {
    const [a, b] = [knots[i], knots[i + 1]];
    const s = i % 2 ? 1 : -1;
    // Back truss, thinner and lighter.
    for (const side of [-1, 1]) bar(back(jib(a, side)), back(jib(b, side)), 3.2, 3.2, BACK, 0.2, { group: "mid", edge: 0.7, angle: 20 });
    line([back(jib(a, -s)), back(jib(b, s))], BACK, { group: "mid", width: 0.8, opacity: 0.66 });
    line([back(jib(b, -1)), back(jib(b, 1))], BACK, { group: "mid", width: 0.6, opacity: 0.5 });
    // Ties between the two trusses at each panel point.
    edge([jib(b, 1), back(jib(b, 1))], 0.2, 0.7);
    line([jib(b, -1), back(jib(b, -1))], 0.2, { width: 0.7 });
  }
  for (let i = 0; i + 1 < knots.length; i++) {
    const [a, b] = [knots[i], knots[i + 1]];
    const s = i % 2 ? 1 : -1;
    bar(jib(a, s * 0.86), jib(b, -s * 0.86), 4.2, 3.6, -0.5, 0.34, { edge: 0.8, gap: 2.6 });
    if (i > 0) bar(jib(a, -0.9), jib(a, 0.9), 3.4, 3.4, -0.55, 0.14, { edge: 0.8 });
  }
  for (let i = 0; i + 1 < knots.length; i++) {
    const [a, b] = [knots[i], knots[i + 1]];
    bar(jib(a, -1), jib(b, -1), 6, 6, -0.9, 0.16, { angle: 0, edge: 1.1 });
    bar(jib(a, 1), jib(b, 1), 6.5, 6.5, -0.9, 0.7, { angle: 10, edge: 1.1 });
  }
  // Gusset plates with rivets where the braces land.
  for (let i = 1; i + 1 < knots.length; i++) {
    const t = knots[i];
    for (const side of [-1, 1]) {
      const c = jib(t, side);
      const along = (d: number, inward: number): Vec2 => {
        const p = jib(t + d / length, side);
        return [p[0] - normal[0] * inward * side, p[1] - normal[1] * inward * side];
      };
      face([along(-9, -2), along(9, -2), along(3, 8), along(-3, 8)], -1.2, side > 0 ? 0.3 : 0.05, { edge: 0.8 });
      rivet(c[0] - 1, c[1] + 4, -1.2);
      rivet(c[0] + 1, c[1] - 4, -1.2);
    }
  }
  // Hinge shoe on the deck of the crane.
  face([[190, 630], [198, 606], [214, 606], [224, 630]], -1.3, 0.55, { angle: 60 });
  wheel(206, 614, 7.5, -1.5, 4);

  /* ---------------- walkway, railing and ladder */
  face(rect(36, 614, 246, 621), -1.4, 0.2, { angle: 100 });
  face(rect(40, 621, 242, 625), -1.2, 0.8, { angle: 70, edge: 0 });
  for (let x = 62; x < 236; x += 36) edge([[x, 625], [x + 10, 625], [x, 634]], -1.2, 0.8);
  railing(36, 128, 614, -1.6, 22, 5);
  ladder([240, 692], [229, 620], 17, -1.9);

  /* ---------------- winch: drum, flanges, gear and the wound rope */
  face([[222, 614], [228, 586], [262, 586], [268, 614]], -0.9, 0.5, { angle: 100 });
  wheel(266, 596, 11, -1.1, 4);
  wheel(245, 588, 21, -1.4, 6);
  for (let r = 16.5; r > 8; r -= 2.6) edge(arc(245, 588, r), -1.45, 0.8);
  for (let k = 0; k < 30; k++) {
    const a = (k / 30) * Math.PI * 2;
    edge([[266 + Math.cos(a) * 11, 596 + Math.sin(a) * 11], [266 + Math.cos(a) * 14, 596 + Math.sin(a) * 14]], -1.1, 1);
  }

  /* ---------------- jib head with its sheave */
  face([[tip[0] - 14, tip[1] + 14], [tip[0] - 9, tip[1] - 8], [tip[0] + 8, tip[1] - 6], [tip[0] + 8, tip[1] + 12]], -1.3, 0.34, { angle: 30 });
  const sheave: Vec2 = [tip[0] + 4, tip[1] - 3];
  wheel(sheave[0], sheave[1], 14, -1.7, 5);
  for (const [dx, dy] of [[-8, 8], [-9, -3], [3, 10]] as const) rivet(tip[0] + dx, tip[1] + dy, -1.75);

  /* ---------------- hoist: the only blue */
  const hook: Vec2 = [488, 484];
  cable(kit, [
    [245, 567.5],
    [sheave[0] - 15, sheave[1] - 3],
    ...arc(sheave[0], sheave[1], 15.5, 0.56, 0.94, 8),
    hook,
  ]);
  const lean = Math.atan2(hook[0] - (sheave[0] + 14.5), hook[1] - sheave[1]);
  hookBlock(kit, hook[0], hook[1], lean);

  /* ---------------- far side of the harbor: sheds and a gantry in thin lines */
  const far = (points: readonly Vec2[], width = 0.7) => line(points, 6, { group: "far", width, opacity: 0.55, role: "outline" });
  for (const [x, w, h] of [[258, 62, 26], [322, 80, 36]] as const) {
    const y = 667;
    far([[x, y], [x, y - h], [x + w / 2, y - h - 14], [x + w, y - h], [x + w, y]]);
    far([[x - 3, y - h + 1], [x + w / 2, y - h - 16], [x + w + 3, y - h + 1]], 0.5);
    for (let k = x + 5; k < x + w - 3; k += 5) {
      const top = y - h - 12 * (1 - Math.abs(k - x - w / 2) / (w / 2));
      line([[k, top + 2], [k, y - h + 1]], 6, { group: "far", width: 0.45, opacity: 0.44, role: "hatch" });
    }
    for (let k = x + 9; k < x + w - 9; k += 16) far([[k, y - 4], [k, y - 17], [k + 7, y - 17], [k + 7, y - 4], [k, y - 4]], 0.5);
  }

  /* ---------------- things left on the quay */
  crate(286, 692, 44, 36, -1, 12);
  crate(342, 694, 34, 27, -1.2, 10);
  crate(294, 652, 28, 24, -0.9, 9);
  coil(136, 696, 19, -1.6);
  bollard(101, 699, 0.9, -1.5);
  // Scattered grit on the deck.
  for (let i = 0; i < 40; i++) {
    const x = rnd.range(0, 470);
    const y = rnd.range(694, 699);
    line([[x, y], [x + rnd.range(2, 6), y]], -0.1, { width: 0.6, role: "hatch" });
  }

  return kit.engine.build();
}

/** An old timber derrick with a curved iron jib, reaching in from the right page edge. */
export function buildCraneRightScene(): EngravingScene {
  const kit = createKit("crane-right", (x, y) =>
    Math.min(ramp((HEIGHT - y) / 34), Math.max(ramp((620 - y) / 30), ramp((x - 170) / 165))),
  );
  const { rnd, line, edge, face, rect, box, bar, arc, wheel, rivet, ladder, crate, coil, bollard, quay } = kit;

  quay(154, 652);

  /** A squared timber with grain on both faces and iron straps. */
  const timber = (a: Vec2, b: Vec2, width: number, z: number, straps: readonly number[]) => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n: Vec2 = [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
    const left = n[0] < 0 ? 1 : -1;
    const shift = (p: Vec2, d: number): Vec2 => [p[0] + n[0] * d * left, p[1] + n[1] * d * left];
    const strip = (from: number, to: number): Vec2[] => [shift(a, from), shift(b, from), shift(b, to), shift(a, to)];
    face(strip(width / 2, -width * 0.12), z, 0.03, { edge: 1.2 });
    face(strip(width * 0.04, -width * 0.12), z - 0.01, 0.34, { angle: (Math.atan2(n[1], n[0]) * 180) / Math.PI - 20, edge: 0 });
    face(strip(-width * 0.12, -width / 2), z, 0.64, { angle: (Math.atan2(n[1], n[0]) * 180) / Math.PI + 24, edge: 1.2 });
    // Long grain broken into short strokes.
    for (const d of [0.32, 0.18, 0.02]) {
      let t = rnd.range(0, 0.06);
      while (t < 0.97) {
        const t1 = Math.min(0.99, t + rnd.range(16, 46) / length);
        line(
          [shift(lerp2(a, b, t), width * d), shift(lerp2(a, b, (t + t1) / 2), width * (d + rnd.range(-0.04, 0.04))), shift(lerp2(a, b, t1), width * d)],
          z - 0.02,
          { width: 0.5, opacity: 0.65, role: "hatch" },
        );
        t = t1 + rnd.range(5, 26) / length;
      }
    }
    for (const t of straps) {
      const half = 4.5 / length;
      const [p, q] = [lerp2(a, b, t - half), lerp2(a, b, t + half)];
      face([shift(p, width / 2 + 1.5), shift(q, width / 2 + 1.5), shift(q, -width / 2 - 1.5), shift(p, -width / 2 - 1.5)], z - 0.4, 0.42, {
        angle: 40,
        edge: 1.1,
      });
      const c = lerp2(a, b, t);
      for (const d of [0.3, -0.02, -0.32]) {
        const r = shift(c, width * d);
        rivet(r[0], r[1], z - 0.45);
      }
    }
  };

  /* ---------------- far side: a slip with piles and a lighter's hull behind the deck */
  const far = (points: readonly Vec2[], width = 0.7) => line(points, 6, { group: "far", width, opacity: 0.55, role: "outline" });
  far([[236, 650], [250, 666], [372, 667], [398, 647], [300, 650], [236, 650]], 0.9);
  far([[242, 655], [390, 653]], 0.5);
  far([[300, 650], [300, 634], [346, 634], [346, 649]]);
  far([[296, 634], [322, 625], [350, 634]]);
  for (let x = 262; x < 380; x += 6) line([[x, 657], [x - 3, 665]], 6, { group: "far", width: 0.45, opacity: 0.44, role: "hatch" });
  for (let x = 306; x < 344; x += 4.5) line([[x, 636], [x, 647]], 6, { group: "far", width: 0.45, opacity: 0.44, role: "hatch" });
  far([[274, 650], [274, 566]], 0.8);
  far([[274, 570], [252, 650]], 0.4);
  far([[274, 570], [318, 634]], 0.4);
  far([[274, 566], [292, 572], [274, 578]], 0.6);

  /* ---------------- guy wires, turnbuckles and ground anchors */
  const head: Vec2 = [520, 84];
  for (const [end, z] of [
    [[668, 506], 0.8],
    [[628, 670], 1.4],
    [[664, 318], 2.4],
  ] as const) {
    const group: EngravingGroupName = z > 2 ? "mid" : "near";
    edge([head, end], z, 0.9, group);
    line([[head[0] + 3, head[1] + 1], [end[0] + 2.5, end[1]]], z, { group, width: 0.45 });
    const c = lerp2(head, end, 0.86);
    const d = lerp2(head, end, 0.9);
    bar(c, d, 7, 7, z - 0.4, 0.4, { group });
    edge(arc(c[0], c[1], 3), z - 0.45, 1, group);
    edge(arc(d[0], d[1], 3), z - 0.45, 1, group);
  }

  /* ---------------- stiff leg and mast */
  timber([642, 640], [530, 250], 19, 1.3, [0.08, 0.55, 0.93]);
  timber([520, 676], [520, 96], 30, 0, [0.06, 0.22, 0.47, 0.72, 0.965]);
  // Iron cap, finial and weather vane.
  box(503, 84, 537, 96, -0.5, -7, -5, [0.45, 0.15, 0.1], {});
  face([[507, 82], [520, 62], [533, 82]], -0.5, 0.1, { edge: 1.2 });
  face([[520, 62], [533, 82], [522, 82]], -0.55, 0.68, { angle: 70 });
  edge([[520, 62], [520, 34]], -0.5, 1.2);
  edge(arc(520, 52, 3.4), -0.55, 1.1);
  face([[520, 35], [548, 40], [538, 43], [548, 48], [520, 46]], -0.55, 0.34, { angle: 115 });
  // Sill beams under mast and stiff leg.
  box(462, 674, 578, 688, -0.6, -12, -7, [0.25, 0.1, 0.05], { angle: 100 });
  for (let x = 472; x < 578; x += 18) rivet(x, 681, -0.6);
  box(618, 640, 656, 656, -0.2, -8, -5, [0.45, 0.2, 0.05], {});
  timber([637, 656], [637, 690], 16, -0.1, [0.5]);
  timber([466, 674], [518, 552], 11, -0.8, [0.12, 0.9]);

  /* ---------------- cab: a boarded hut with a pitched shingle roof */
  box(560, 528, 648, 634, -0.7, -16, -6, [0.12, 0.05, 0], { angle: 90, length: 0.42 });
  for (let x = 570; x < 648; x += 10) {
    line([[x, 530], [x, 632]], -0.7, { width: 0.6, opacity: 0.7 });
    line([[x + 1.8, 532], [x + 1.8, 632]], -0.7, { width: 0.45, opacity: 0.45, role: "hatch" });
  }
  for (let y = 540; y < 630; y += 13) line([[546, y - 5], [559, y]], -0.5, { width: 0.6 });
  face([[550, 530], [603, 490], [660, 530]], -1, 0.4, { angle: 90, edge: 1.2 });
  face([[538, 525], [603, 478], [603, 490], [550, 530]], -1.1, 0.04, { edge: 1.2 });
  face([[603, 478], [672, 527], [660, 530], [603, 490]], -1.1, 0.6, { angle: 45, edge: 1.2 });
  for (let k = 1; k < 7; k++) {
    const p = lerp2([538, 525], [603, 478], k / 7);
    line([p, [p[0] + 11, p[1] + 5]], -1.15, { width: 0.8 });
  }
  edge(arc(603, 510, 7.5), -1.15, 1.2);
  edge([[603, 503], [603, 517]], -1.15, 0.8);
  edge([[596, 510], [610, 510]], -1.15, 0.8);
  face(rect(576, 550, 612, 590), -1, 0.02, { edge: 1.3 });
  face(rect(580, 554, 608, 586), -1.05, 0.68, { angle: 52, edge: 0.8, gap: 2.4 });
  edge([[594, 554], [594, 586]], -1.1, 1);
  edge([[580, 570], [608, 570]], -1.1, 1);
  box(572, 590, 616, 596, -1.2, -4, -2, [0.2, 0.05, 0], {});
  // Open shutter with its boards.
  face([[614, 550], [636, 553], [636, 588], [614, 590]], -1.05, 0.34, { angle: 90, edge: 1.1 });
  for (const y of [559, 580]) edge([[614, y], [636, y + 1]], -1.1, 0.9);
  edge([[618, 559], [632, 580]], -1.1, 0.8);
  face(rect(552, 634, 656, 642), -1.2, 0.3, { angle: 100 });
  face(rect(556, 642, 652, 650), -0.3, 0.86, { angle: 64, edge: 0, gap: 1.6 });
  face(rect(562, 530, 646, 538), -0.75, 0.8, { angle: 70, edge: 0, gap: 1.7 });
  for (const x of [566, 610]) {
    timber([x, 676], [x, 642], 9, -0.6, []);
    line([[x, 660], [x + 22, 643]], -0.55, { width: 1 });
  }
  ladder([544, 690], [551, 634], 15, -1.4);

  /* ---------------- curved iron jib, fish-bellied, laced between two flanges */
  const foot: Vec2 = [480, 636];
  const tip: Vec2 = [312, 142];
  const control: Vec2 = [476, 168];
  const spine = (t: number): Vec2 => lerp2(lerp2(foot, control, t), lerp2(control, tip, t), t);
  /** `s` 1 is the outer (upper) flange, -1 the inner one. */
  const jib = (t: number, s: number): Vec2 => {
    const [a, b] = [spine(Math.max(0, t - 0.01)), spine(Math.min(1, t + 0.01))];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const half = 6 + Math.sin(Math.PI * Math.min(1, t * 0.94 + 0.03)) * 19;
    const p = spine(t);
    return [p[0] - ((b[1] - a[1]) / l) * half * s, p[1] + ((b[0] - a[0]) / l) * half * s];
  };
  const PANELS = 17;
  for (let i = 0; i < PANELS; i++) {
    const [t0, t1] = [i / PANELS, (i + 1) / PANELS];
    const shift = (p: Vec2): Vec2 => [p[0] - 7, p[1] - 6];
    for (const s of [-1, 1]) line([shift(jib(t0, s)), shift(jib(t1, s))], 0.6, { group: "mid", width: 0.9, opacity: 0.66 });
    line([shift(jib(t0, i % 2 ? 1 : -1)), shift(jib(t1, i % 2 ? -1 : 1))], 0.6, { group: "mid", width: 0.6, opacity: 0.55 });
  }
  for (let i = 0; i < PANELS; i++) {
    const [t0, t1] = [i / PANELS, (i + 1) / PANELS];
    bar(jib(t0, -0.85), jib(t1, 0.85), 3.4, 3.4, -0.9, 0.3, { edge: 0.8 });
    bar(jib(t0, 0.85), jib(t1, -0.85), 3.4, 3.4, -1, 0.06, { edge: 0.8 });
  }
  for (let i = 0; i < PANELS * 2; i++) {
    const [t0, t1] = [i / PANELS / 2, (i + 1) / PANELS / 2];
    bar(jib(t0, 1), jib(t1, 1), 6.5, 6.5, -1.4, 0.14, { angle: 80, edge: 1.1 });
    bar(jib(t0, -1), jib(t1, -1), 6.5, 6.5, -1.4, 0.7, { angle: 20, edge: 1.1 });
  }
  for (let i = 1; i < PANELS; i++) {
    for (const s of [-1, 1]) {
      const p = jib(i / PANELS, s);
      face(arc(p[0], p[1], 4.6, 0, 1, 10).slice(0, -1), -1.6, s < 0 ? 0.35 : 0.04, { edge: 0.9 });
      rivet(p[0], p[1], -1.65);
    }
  }
  // Foot bracket and pin.
  face([[464, 658], [472, 628], [492, 628], [500, 658]], -1.7, 0.5, { angle: 70 });
  wheel(480, 638, 9, -1.9, 4);

  /* ---------------- tie rods from the mast head to the jib head, and a collar brace */
  edge([[509, 90], [tip[0] + 8, tip[1] - 10]], -0.9, 1.2);
  line([[510, 95], [tip[0] + 9, tip[1] - 5]], -0.9, { width: 0.7 });
  for (const t of [0.36, 0.68]) {
    const p = lerp2([509, 92], [tip[0] + 8, tip[1] - 8], t);
    bar([p[0] - 7, p[1] + 2], [p[0] + 7, p[1] - 2], 8, 8, -1, 0.4);
  }
  face([[502, 108], [538, 108], [538, 122], [502, 122]], -0.8, 0.4, { angle: 40 });
  wheel(508, 92, 9, -1.1, 4);
  const hip = jib(0.53, 1);
  bar(hip, [508, hip[1] - 14], 6, 6, -0.6, 0.25);
  face(rect(503, hip[1] - 24, 537, hip[1] - 6), -0.7, 0.4, { angle: 40 });
  rivet(520, hip[1] - 15, -0.75);

  /* ---------------- winch: cheek plates, rope drum, spur gear, pinion and crank */
  face([[466, 690], [486, 630], [502, 630], [516, 690]], -2, 0.14, { angle: 75, edge: 1.3 });
  box(462, 684, 562, 694, -2.2, -8, -5, [0.4, 0.15, 0.05], {});
  // Drum with turns of rope between two flanges.
  face(rect(494, 620, 546, 664), -2.1, 0.02, { edge: 1.2 });
  for (let x = 498; x < 544; x += 4.2) {
    edge([[x, 620], [x + 2.4, 632], [x + 2.4, 652], [x, 664]], -2.15, 0.8);
    line([[x + 1.6, 648], [x + 0.4, 663]], -2.16, { width: 0.7, role: "hatch" });
    line([[x + 3.6, 640], [x + 3, 662]], -2.16, { width: 0.5, role: "hatch" });
  }
  face(rect(490, 614, 495, 670), -2.2, 0.3, { angle: 90 });
  face(rect(545, 614, 550, 670), -2.2, 0.55, { angle: 90 });
  const gear = (cx: number, cy: number, r: number, teeth: number, z: number) => {
    const rim: Vec2[] = [];
    for (let i = 0; i < teeth; i++) {
      for (const [f, k] of [[0, 1], [0.18, 1.15], [0.44, 1.15], [0.62, 1]] as const) {
        const a = ((i + f) / teeth) * Math.PI * 2;
        rim.push([cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k]);
      }
    }
    face(arc(cx, cy, r, 0, 1, 20).slice(0, -1), z, 0.05, { edge: 0 });
    edge([...rim, rim[0]], z, 1);
    wheel(cx, cy, r * 0.86, z - 0.05, 5);
  };
  gear(562, 660, 26, 24, -2.4);
  gear(534, 680, 9.5, 10, -2.7);
  bar([534, 680], [515, 662], 4, 4, -2.9, 0.3);
  bar([515, 662], [503, 664], 5, 5, -3, 0.45);

  /* ---------------- jib head with its sheave */
  face([[tip[0] - 4, tip[1] - 12], [tip[0] + 16, tip[1] - 10], [tip[0] + 14, tip[1] + 10], [tip[0] + 2, tip[1] + 12]], -1.8, 0.34, { angle: 30 });
  const sheave: Vec2 = [tip[0] - 2, tip[1] - 2];
  wheel(sheave[0], sheave[1], 14, -2, 5);
  for (const [dx, dy] of [[11, -5], [11, 6]] as const) rivet(tip[0] + dx, tip[1] + dy, -2.05);

  /* ---------------- hoist: the only blue */
  const hook: Vec2 = [152, 484];
  cable(kit, [
    [501, 621],
    ...Array.from({ length: 12 }, (_, i) => jib(0.2 + (i / 11) * 0.74, 1.4)),
    ...arc(sheave[0], sheave[1], 15.5, 0.75, 0.47, 8),
    hook,
  ]);
  const lean = Math.atan2(hook[0] - (sheave[0] - 14.5), hook[1] - sheave[1]);
  hookBlock(kit, hook[0], hook[1], lean);

  /* ---------------- things left on the quay */
  const barrel = (x: number, y: number, w: number, h: number) => {
    const side = (s: number): Vec2[] =>
      Array.from({ length: 7 }, (_, i) => [x + s * (w / 2 + Math.sin((i / 6) * Math.PI) * w * 0.12), y - (h * i) / 6]);
    face([...side(-1), ...side(1).reverse()], -1.6, 0, { edge: 1.3 });
    face(arc(x, y - h, 4, 0, 1, 16, w / 8).slice(0, -1), -1.65, 0.3, { angle: 20, edge: 1 });
    for (let k = -3; k <= 3; k++) {
      const u = k / 3.6;
      line([[x + (u * w) / 2, y - h + 4], [x + (u * w) / 2 + u * w * 0.12, y - h / 2], [x + (u * w) / 2, y - 2]], -1.65, { width: 0.6 });
    }
    for (let k = 0; k < 9; k++) line([[x + w * 0.2 + (k % 3) * 2.4, y - 5 - k * ((h - 12) / 9)], [x + w * 0.46, y - 9 - k * ((h - 12) / 9)]], -1.66, { width: 0.6, role: "hatch" });
    for (const f of [0.14, 0.3, 0.7, 0.86]) {
      const bulge = w / 2 + Math.sin(f * Math.PI) * w * 0.12;
      edge([[x - bulge, y - h * f], [x, y - h * f + 3], [x + bulge, y - h * f]], -1.7, 1.2);
    }
    line([[x, y + 3], [x + w * 0.9, y + 3]], -1.6, { width: 0.9, role: "hatch" });
  };
  barrel(336, 694, 30, 40);
  barrel(370, 697, 28, 37);
  crate(398, 690, 42, 34, -0.9, -11);
  crate(406, 647, 27, 23, -0.8, -8);
  coil(428, 698, 19, -2.3);
  bollard(268, 698, 1, -1.5);
  bollard(628, 699, 0.95, -1.5);
  for (let i = 0; i < 36; i++) {
    const x = rnd.range(200, 640);
    const y = rnd.range(694, 699);
    line([[x, y], [x + rnd.range(2, 6), y]], -0.1, { width: 0.6, role: "hatch" });
  }

  return kit.engine.build();
}
