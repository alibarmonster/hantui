import { norm3, EngravingEngine, type EngravingGroupName, type EngravingRole, type EngravingScene, type Vec2, type Vec3 } from "../../src/lib/hatch";
import { createRandom } from "../../src/lib/random";
import { ramp } from "./shared";

const W = 1400;
const H = 520;
const FOCAL = 1000;
const CENTER = 700;
const HORIZON = 190;
const EYE_Y = 40;
const NEAR = 96;
const FAR = 1300;
const NU = 620;
const NV = 430;
const LEFT = -24;
const SPAN = W + 48;
/** Sun from the left and a little in front; `[x, up, toward the viewer]`. */
const LIGHT = norm3([-0.8, 0.5, 0.22]);

/** A crest point in plan (`x`, depth `d`) with its height. */
interface Crest {
  readonly x: number;
  readonly d: number;
  readonly h: number;
}

interface Ridge {
  readonly points: readonly Crest[];
  /** Flank reach per unit of crest height. */
  readonly reach: number;
  /** `0` a main crest, `1` a spur, `2` a rib. */
  readonly order: number;
}

const smooth = (t: number) => {
  const c = ramp(t);
  return c * c * (3 - 2 * c);
};

const worldAt = (sx: number, sy: number, d: number): Crest => ({
  x: ((sx - CENTER) * d) / FOCAL,
  d,
  h: EYE_Y + ((HORIZON - sy) * d) / FOCAL,
});
const floorAt = (sx: number, sy: number): readonly [number, number] => {
  const d = (EYE_Y * FOCAL) / (sy - HORIZON);
  return [((sx - CENTER) * d) / FOCAL, d];
};
const toScreen = (x: number, d: number, h: number): Vec2 => [CENTER + (x * FOCAL) / d, HORIZON + ((EYE_Y - h) * FOCAL) / d];

function lattice(ix: number, iy: number): number {
  let n = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise in `[-1, 1]`. */
function noise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const a = lattice(ix, iy) + (lattice(ix + 1, iy) - lattice(ix, iy)) * fx;
  const b = lattice(ix, iy + 1) + (lattice(ix + 1, iy + 1) - lattice(ix, iy + 1)) * fx;
  return (a + (b - a) * fy) * 2 - 1;
}

/** Distance from a point to a polyline in plan. */
function polyDistance(line: readonly (readonly [number, number])[], x: number, y: number): number {
  let best = Infinity;
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, ay] = line[i];
    const dx = line[i + 1][0] - ax;
    const dy = line[i + 1][1] - ay;
    const t = ramp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1));
    best = Math.min(best, Math.hypot(x - ax - dx * t, y - ay - dy * t));
  }
  return best;
}

/** Midpoint displacement, so no crest runs straight. */
function crumple(points: readonly Crest[], levels: number, amount: number, rnd: ReturnType<typeof createRandom>): Crest[] {
  let out = [...points];
  for (let level = 0; level < levels; level++) {
    const next: Crest[] = [out[0]];
    for (let i = 1; i < out.length; i++) {
      const a = out[i - 1];
      const b = out[i];
      const length = Math.hypot(b.x - a.x, b.d - a.d);
      const j = amount / (1 + level * 0.9);
      next.push({
        x: (a.x + b.x) / 2 + rnd.range(-j, j) * length,
        d: (a.d + b.d) / 2 + rnd.range(-j, j) * length,
        h: (a.h + b.h) / 2 + rnd.range(-j, j * 0.7) * length * 0.42,
      });
      next.push(b);
    }
    out = next;
  }
  return out;
}

/** Spurs falling from a crest, each with its own ribs: the branching of eroded rock. */
function branch(parent: Ridge, spacing: number, rnd: ReturnType<typeof createRandom>): Ridge[] {
  const out: Ridge[] = [];
  let travelled = spacing * 0.5;
  let side = rnd.chance(0.5) ? 1 : -1;
  for (let i = 1; i < parent.points.length; i++) {
    const a = parent.points[i - 1];
    const b = parent.points[i];
    const dx = b.x - a.x;
    const dd = b.d - a.d;
    const length = Math.hypot(dx, dd);
    travelled += length;
    if (travelled < spacing || length === 0 || b.h < 16) continue;
    travelled = 0;
    side = -side;
    // Mostly across the crest, leaning downhill along it; spurs toward the viewer are the ones seen.
    let nx = (-dd / length) * side + rnd.range(-0.45, 0.45);
    let nd = (dx / length) * side + rnd.range(-0.45, 0.45);
    if (nd > 0 && rnd.chance(0.65)) nd = -nd;
    const size = Math.hypot(nx, nd) || 1;
    nx /= size;
    nd /= size;
    const run = b.h * rnd.range(0.55, 1.05) * (parent.order === 0 ? 1 : 0.55);
    const end: Crest = { x: b.x + nx * run, d: b.d + nd * run, h: b.h * rnd.range(0.2, 0.36) };
    const knee: Crest = { x: b.x + nx * run * 0.45, d: b.d + nd * run * 0.45, h: b.h * rnd.range(0.68, 0.84) };
    out.push({ points: crumple([{ ...b, h: b.h * 0.97 }, knee, end], 3, 0.17, rnd), reach: parent.reach * 0.66, order: parent.order + 1 });
  }
  return out;
}

/** Surveyed alpine ranges with a valley, a river, a hut, a survey station and the planned route. */
export function buildTerrainScene(): EngravingScene {
  const rnd = createRandom("terrain-scene");
  const engine = new EngravingEngine({
    id: "terrain",
    width: W,
    height: H,
    eye: [0, EYE_Y, 0],
    focal: FOCAL,
    centerX: CENTER,
    horizonY: HORIZON,
    sun: LIGHT,
    seed: "hantui-terrain",
    fade: (x, y) =>
      Math.min(
        ramp((x - 6) / 130),
        ramp((W - 6 - x) / 130),
        ramp((H - 2 - y) / 70),
        // Room for the buttons above the valley.
        Math.max(ramp((Math.abs(x - 700) - 150) / 130), ramp((y - 30) / 70)),
      ),
  });

  /* ------------------------------------------------------------------ the skeleton */

  const main = (d: number, reach: number, points: readonly (readonly [number, number, number?])[]): Ridge => ({
    points: crumple(points.map(([sx, sy, shift]) => worldAt(sx, sy, d + (shift ?? 0))), 4, 0.13, rnd),
    reach,
    order: 0,
  });
  const farRidges = [
    main(960, 1.35, [[-80, 190], [90, 130], [190, 152], [330, 100], [420, 118], [545, 172], [640, 180], [700, 190], [790, 140], [850, 158], [945, 102], [1010, 128], [1110, 150], [1250, 96], [1330, 132], [1480, 120]]),
  ];
  const midRidges = [
    main(500, 1.25, [[-90, 190, -20], [40, 112], [112, 138], [228, 34, 25], [286, 92], [372, 66, 40], [462, 158, 30], [548, 212, 50], [640, 250, 40]]),
    main(520, 1.2, [[650, 252, 30], [742, 228], [838, 188, 20], [930, 142, -10], [1002, 118, -25], [1092, 36], [1160, 108, 20], [1246, 70, 40], [1335, 132], [1480, 92, -20]]),
    main(430, 1.2, [[228, 80, 70], [188, 190, -40], [130, 268, -110]]),
    main(440, 1.2, [[1092, 60, 60], [1150, 170, -40], [1215, 262, -130]]),
  ];
  const nearRidges = [
    main(250, 2.4, [[-120, 232, 20], [20, 262], [130, 318, -20], [250, 368, -30]]),
    main(245, 2.4, [[1180, 372, -30], [1300, 306, -10], [1400, 262], [1520, 236, 20]]),
  ];
  const ridges: Ridge[] = [...nearRidges];
  for (const [list, spacing] of [[farRidges, 46], [midRidges, 27]] as const) {
    for (const ridge of list) {
      ridges.push(ridge);
      for (const spur of branch(ridge, spacing, rnd)) {
        ridges.push(spur);
        ridges.push(...branch(spur, spacing * 0.62, rnd));
      }
    }
  }

  const river = (
    [[705, 262], [668, 272], [742, 284], [716, 298], [612, 312], [640, 330], [742, 350], [722, 376], [606, 398], [574, 424], [660, 456], [668, 484], [590, 512], [560, 545]] as const
  ).map(([x, y]) => floorAt(x, y));
  const knoll = worldAt(1012, 436, 122);

  /* ------------------------------------------------------------------ the height field */

  const CELL = 24;
  interface Segment {
    readonly a: Crest;
    readonly b: Crest;
    readonly reach: number;
  }
  const buckets = new Map<number, Segment[]>();
  const keyOf = (i: number, j: number) => i * 4096 + j;
  for (const ridge of ridges) {
    for (let k = 1; k < ridge.points.length; k++) {
      const a = ridge.points[k - 1];
      const b = ridge.points[k];
      const r = Math.max(1, a.h, b.h) * ridge.reach;
      for (let i = Math.floor((Math.min(a.x, b.x) - r) / CELL); i <= Math.floor((Math.max(a.x, b.x) + r) / CELL); i++) {
        for (let j = Math.floor((Math.min(a.d, b.d) - r) / CELL); j <= Math.floor((Math.max(a.d, b.d) + r) / CELL); j++) {
          const list = buckets.get(keyOf(i, j));
          const segment = { a, b, reach: ridge.reach };
          if (list) list.push(segment);
          else buckets.set(keyOf(i, j), [segment]);
        }
      }
    }
  }

  const rock = (x: number, d: number): number => {
    let top = 0;
    for (const { a, b, reach } of buckets.get(keyOf(Math.floor(x / CELL), Math.floor(d / CELL))) ?? []) {
      const dx = b.x - a.x;
      const dd = b.d - a.d;
      const t = ramp(((x - a.x) * dx + (d - a.d) * dd) / (dx * dx + dd * dd || 1));
      const h = a.h + (b.h - a.h) * t;
      if (h <= top) continue;
      const q = 1 - Math.hypot(x - a.x - dx * t, d - a.d - dd * t) / (h * reach);
      if (q > 0) top = Math.max(top, h * q ** 1.45);
    }
    return top;
  };

  const height = (x: number, d: number): number => {
    const wx = x + noise(x / 23, d / 23) * 4;
    const wd = d + noise(x / 23 + 40, d / 23) * 4;
    let h = rock(wx, wd);
    const rough = Math.min(1, h / 30);
    h += rough * (noise(x / 9, d / 9) * 1.5 + noise(x / 4, d / 4) * 0.6);
    const meadow = noise(x / 60, d / 60) * 1.4 + 1.4;
    h = Math.max(h, meadow);
    h *= smooth((polyDistance(river, x, d) - 2) / 26);
    const k = Math.hypot((x - knoll.x) / 34, (d - knoll.d) / 16);
    return Math.max(h, knoll.h * Math.max(0, 1 - k * k) ** 0.8 + (k < 1 ? noise(x / 3, d / 3) * 0.3 : 0));
  };

  const depthOf = (v: number) => NEAR * (FAR / NEAR) ** v;
  const grid = new Float32Array((NU + 1) * (NV + 1));
  for (let j = 0; j <= NV; j++) {
    const d = depthOf(j / NV);
    for (let i = 0; i <= NU; i++) {
      grid[j * (NU + 1) + i] = height(((LEFT + (i / NU) * SPAN - CENTER) * d) / FOCAL, d);
    }
  }
  const logSpan = Math.log(FAR / NEAR);
  /** Height read back from the mesh, so strokes lie exactly on what hides them. */
  const heightAt = (x: number, d: number): number => {
    const u = Math.min(NU - 0.001, Math.max(0, ((CENTER + (x * FOCAL) / d - LEFT) / SPAN) * NU));
    const v = Math.min(NV - 0.001, Math.max(0, (Math.log(d / NEAR) / logSpan) * NV));
    const i = Math.floor(u);
    const j = Math.floor(v);
    const at = j * (NU + 1) + i;
    const a = grid[at] + (grid[at + 1] - grid[at]) * (u - i);
    const b = grid[at + NU + 1] + (grid[at + NU + 2] - grid[at + NU + 1]) * (u - i);
    return a + (b - a) * (v - j);
  };

  engine.surface(
    (u, v) => {
      const d = depthOf(v);
      const i = Math.round(u * NU);
      const j = Math.round(v * NV);
      return [((LEFT + u * SPAN - CENTER) * d) / FOCAL, grid[j * (NU + 1) + i], -d];
    },
    { group: "mid", inside: [0, -5000, -400], nu: NU, nv: NV, hatch: false },
  );

  /* ------------------------------------------------------------------ what is seen */

  const depth = new Float32Array(W * H);
  interface Edge {
    readonly y: number;
    readonly d: number;
  }
  const edges: Edge[][] = [];
  for (let px = 0; px < W; px++) {
    const list: Edge[] = [];
    let top = H + 40;
    let last = 0;
    let hidden = false;
    for (let d = NEAR; d < FAR; d *= 1.0032) {
      const x = ((px + 0.5 - CENTER) * d) / FOCAL;
      const y = HORIZON + ((EYE_Y - heightAt(x, d)) * FOCAL) / d;
      if (y >= top) {
        hidden = true;
        continue;
      }
      if (hidden && d > last * 1.035 + 3) list.push({ y: top, d: last });
      hidden = false;
      for (let py = Math.max(0, Math.ceil(y)); py < Math.min(H, top); py++) depth[py * W + px] = d;
      top = y;
      last = d;
    }
    // The skyline.
    if (top > 0 && top < H) list.push({ y: top, d: last });
    edges.push(list);
  }

  const groupOf = (d: number): EngravingGroupName => (d > 720 ? "far" : d > 235 ? "mid" : "near");
  /** Screen pixels already covered by trees and built things. */
  const covered = new Uint8Array(W * H);
  const isCovered = (x: number, y: number) => x >= 0 && x < W && y >= 0 && y < H && covered[Math.floor(y) * W + Math.floor(x)] === 1;

  /** A stroke in screen space, laid at a depth so that nearer geometry hides it. */
  const ink = (points: readonly Vec2[], d: number, group: EngravingGroupName, role: EngravingRole, width: number, opacity: number, keep = false) => {
    engine.line(
      points.map(([x, y]) => engine.unproject(x, y, d)),
      { group, role, width, opacity, keep },
    );
  };

  /* ------------------------------------------------------------------ built things */

  /** A polygon that hides what is behind it, with its own strokes at `angle`. */
  const panel = (points: readonly Vec2[], d: number, tone: number, angle: number, outline = 1, group: EngravingGroupName = "near") => {
    const world = points.map(([x, y]) => engine.unproject(x, y, d));
    for (let i = 1; i + 1 < world.length; i++) {
      const tri = [world[0], world[i], world[i + 1], world[i + 1]] as const;
      engine.surface((u, v) => (v < 0.5 ? (u < 0.5 ? tri[0] : tri[1]) : u < 0.5 ? tri[3] : tri[2]), {
        group,
        inside: [world[0][0], world[0][1], world[0][2] - 1],
        hatch: false,
      });
    }
    // Strokes and edges sit a hair in front of their own face.
    const front = points.map(([x, y]) => engine.unproject(x, y, d - 0.6));
    if (tone > 0.02) {
      engine.plane(front, { group, angle, spacing: 1.5 + 4.5 * (1 - tone) ** 2, width: 0.5, opacity: 0.55 + tone * 0.35 });
    }
    if (tone > 0.7) engine.plane(front, { group, angle: angle + 50, spacing: 2.6, width: 0.4, opacity: 0.7, role: "shade" });
    if (outline > 0) ink([...points, points[0]], d - 0.7, group, "outline", outline, 0.9, true);
    // Terrain strokes and trees stay out from under the face.
    const ys = points.map((p) => p[1]);
    for (let y = Math.max(0, Math.floor(Math.min(...ys))); y < Math.min(H, Math.ceil(Math.max(...ys))); y++) {
      const hits: number[] = [];
      for (let i = 0; i < points.length; i++) {
        const [ax, ay] = points[i];
        const [bx, by] = points[(i + 1) % points.length];
        if (ay > y + 0.5 !== by > y + 0.5) hits.push(ax + ((bx - ax) * (y + 0.5 - ay)) / (by - ay));
      }
      hits.sort((a, b) => a - b);
      for (let h = 0; h + 1 < hits.length; h += 2) {
        for (let x = Math.max(0, Math.floor(hits[h])); x < Math.min(W, hits[h + 1]); x++) covered[y * W + x] = 1;
      }
    }
  };
  const groundY = (sx: number, d: number) => toScreen(((sx - CENTER) * d) / FOCAL, d, heightAt(((sx - CENTER) * d) / FOCAL, d))[1];

  // A mountain hut of stone and boards on the meadow.
  {
    const d = 176;
    const x = 446;
    const y = groundY(x, d) + 2;
    const s = 1.12;
    const p = (dx: number, dy: number): Vec2 => [x + dx * s, y + dy * s];
    panel([p(-30, 0), p(-30, -27), p(-13, -46), p(4, -27), p(4, 0)], d, 0.14, 90);
    panel([p(4, 0), p(4, -27), p(46, -30), p(46, -3)], d, 0.62, 88);
    panel([p(-13, -46), p(33, -49), p(52, -28), p(4, -25)], d - 1, 0.45, 54, 1.2);
    panel([p(-13, -46), p(4, -25), p(2, -22), p(-13, -41), p(-32, -23), p(-34, -26)], d - 2, 0.3, 30);
    panel([p(17, -50), p(17, -62), p(25, -62), p(25, -50)], d - 3, 0.35, 90);
    panel([p(15, -62), p(15, -65), p(27, -65), p(27, -62)], d - 4, 0.1, 0);
    panel([p(-19, 0), p(-19, -18), p(-8, -18), p(-8, 0)], d - 3, 0.85, 90);
    for (const at of [13, 31]) {
      panel([p(at, -10), p(at, -20), p(at + 9, -21), p(at + 9, -11)], d - 3, 0.8, 60);
      ink([p(at + 4.5, -10.5), p(at + 4.5, -20.5)], d - 4, "near", "detail", 0.7, 0.9, true);
    }
    panel([p(-17, -28), p(-17, -36), p(-9, -36), p(-9, -28)], d - 3, 0.8, 60);
    for (let k = 1; k < 4; k++) ink([p(-29, -k * 6.5), p(-20, -k * 6.5)], d - 1, "near", "detail", 0.5, 0.7, true);
    // Split rail fence running from the gable.
    for (let k = 0; k < 7; k++) {
      const fx = x - 44 - k * 17;
      const fy = groundY(fx, d) + 2;
      ink([[fx, fy], [fx - 0.5, fy - 12 + k]], d - 2, "near", "outline", 1, 0.85);
      if (k < 6) {
        const gy = groundY(fx - 17, d) + 2;
        ink([[fx, fy - 9 + k], [fx - 17, gy - 8 + k]], d - 2, "near", "detail", 0.6, 0.8);
        ink([[fx, fy - 5 + k * 0.5], [fx - 17, gy - 4 + k * 0.5]], d - 2, "near", "detail", 0.6, 0.8);
      }
    }
  }

  // The survey station on the knoll: a stone cairn and a theodolite on its tripod.
  const station = 112;
  const cairnX = 958;
  const cairnBase = groundY(cairnX, 120) + 5;
  {
    let y = cairnBase;
    const courses = [
      [58, 15, 4],
      [49, 13, 3],
      [41, 12, 3],
      [31, 11, 2],
      [22, 10, 2],
      [12, 11, 1],
    ] as const;
    courses.forEach(([width, tall, stones], course) => {
      let x = cairnX - width / 2 + rnd.range(-2, 2);
      const cuts = Array.from({ length: stones }, () => rnd.range(0.75, 1.25));
      const total = cuts.reduce((a, b) => a + b, 0);
      cuts.forEach((cut, k) => {
        const w = (cut / total) * width;
        const j = () => rnd.range(-1.6, 1.6);
        const shade = 0.1 + 0.55 * ((x + w / 2 - cairnX) / width + 0.5);
        panel(
          [
            [x + 0.5, y - 2 + j()],
            [x + 3 + j(), y - tall + 1 + j()],
            [x + w - 3 + j(), y - tall + j()],
            [x + w - 0.5, y - 3 + j()],
            [x + w - 4, y + j() * 0.5],
            [x + 4, y + j() * 0.5],
          ],
          station - course * 0.9 - k * 0.05,
          Math.min(0.85, shade),
          k === stones - 1 ? 74 : 112,
        );
        x += w;
      });
      y -= tall - 1;
    });
    ink([[cairnX, y + 1], [cairnX + 1, y - 24]], station - 8, "near", "outline", 1.4, 0.95, true);
    panel([[cairnX + 1, y - 24], [cairnX + 14, y - 20.5], [cairnX + 1, y - 16]], station - 8, 0.8, 20, 0.9);
  }
  {
    const x = 1052;
    const base = groundY(x, 118) + 4;
    const top = base - 62;
    const d = station - 4;
    for (const [foot, lift, tone] of [[-25, 1, 0.2], [27, 0, 0.75], [5, -8, 0.6]] as const) {
      panel([[x + foot * 0.1 - 2, top], [x + foot * 0.1 + 2.4, top], [x + foot + 1.2, base + lift], [x + foot - 0.6, base + lift]], d + (lift < 0 ? 1 : 0), tone, 90, 0.9);
    }
    ink([[x - 13, base - 29], [x + 14, base - 30]], d - 1, "near", "detail", 0.9, 0.9, true);
    panel([[x - 10, top - 3], [x + 11, top - 3], [x + 9, top + 2], [x - 8, top + 2]], d - 1, 0.6, 0);
    panel([[x - 6, top - 3], [x - 5, top - 9], [x + 6, top - 9], [x + 7, top - 3]], d - 1, 0.3, 90);
    // Two standards carrying the telescope.
    panel([[x - 7, top - 9], [x - 6, top - 25], [x - 3, top - 25], [x - 2, top - 9]], d - 2, 0.25, 90, 0.9);
    panel([[x + 3, top - 9], [x + 4, top - 25], [x + 7, top - 25], [x + 8, top - 9]], d - 2, 0.75, 90, 0.9);
    panel([[x - 17, top - 26], [x + 13, top - 24], [x + 13, top - 17], [x - 17, top - 19]], d - 3, 0.45, 90);
    panel([[x - 22, top - 27.5], [x - 17, top - 27], [x - 17, top - 18], [x - 22, top - 17.5]], d - 4, 0.75, 90);
    panel([[x + 13, top - 23], [x + 18, top - 22.5], [x + 18, top - 18.5], [x + 13, top - 18]], d - 4, 0.2, 90);
    const dial: Vec2[] = Array.from({ length: 17 }, (_, k) => [x + 0.5 + Math.cos((k / 16) * Math.PI * 2) * 3.6, top - 21.5 + Math.sin((k / 16) * Math.PI * 2) * 3.6]);
    ink(dial, d - 5, "near", "outline", 0.8, 0.9, true);
    ink([[x, top + 2], [x + 0.5, base - 14]], d, "near", "detail", 0.5, 0.8, true);
    panel([[x - 1.5, base - 14], [x + 2.5, base - 14], [x + 0.5, base - 8]], d - 1, 0.9, 90, 0.8);
  }

  /** The planned walk on screen, up the right bank to the pass. */
  const legs: readonly Vec2[] = [
    [742, 516], [800, 480], [868, 458], [880, 428], [838, 404], [768, 390], [758, 368], [800, 348], [822, 326], [790, 308], [760, 296], [772, 282], [746, 270],
  ];

  /** A faceted boulder: lit top, two flanks, and the shadow it lays on the ground. */
  const boulder = (x: number, y: number, w: number, h: number, d: number) => {
    const j = (v: number) => v * rnd.range(0.82, 1.18);
    const a: Vec2 = [x - w / 2, y - j(h * 0.25)];
    const b: Vec2 = [x - j(w * 0.3), y - j(h * 0.85)];
    const c: Vec2 = [x + j(w * 0.08), y - j(h)];
    const e: Vec2 = [x + j(w * 0.36), y - j(h * 0.68)];
    const f: Vec2 = [x + w / 2, y - j(h * 0.2)];
    const m: Vec2 = [x + j(w * 0.06), y - j(h * 0.55)];
    const low: Vec2 = [x + w * 0.1, y + 1.5];
    panel([a, b, c, e, m], d, 0.1, 18, 1.1);
    panel([a, m, low, [x - w * 0.36, y]], d - 1, 0.45, 80, 1);
    panel([m, e, f, [x + w * 0.38, y + 0.5], low], d - 1.2, 0.85, 62, 1.1);
    for (let k = 0; k < w / 3; k++) {
      const from = x + rnd.range(-w * 0.1, w * 0.62);
      const down = y + 1.5 + rnd.range(0, 4);
      ink([[from, down], [from + rnd.range(5, 11), down]], d - 1, "near", "hatch", 0.6, 0.7);
    }
  };
  const cairnShadow = cairnBase + 1;
  boulder(918, groundY(918, 118) + 14, 40, 21, 104);
  boulder(893, groundY(893, 118) + 17, 20, 11, 103);
  boulder(1096, groundY(1096, 116) + 14, 34, 19, 104);
  boulder(318, 492, 52, 26, 108);
  boulder(352, 500, 26, 14, 107);
  boulder(612, 505, 30, 15, 106);
  // Shadows fall away from the sun, to the right.
  for (const [x, y, reach, rows] of [[497, groundY(446, 176) + 3, 34, 4], [990, cairnShadow, 30, 4], [1066, cairnShadow - 4, 24, 3]] as const) {
    for (let k = 0; k < rows; k++) ink([[x + k * 3, y + k * 2.2], [x + reach - k * 4, y + k * 2.2]], 100, "near", "hatch", 0.6, 0.75);
  }

  /* ------------------------------------------------------------------ forests */

  const riverScreen = river.map(([x, d]) => toScreen(x, d, 0));
  interface Tree {
    readonly x: number;
    readonly y: number;
    readonly d: number;
    readonly size: number;
  }
  const trees: Tree[] = [];
  for (let gy = 120; gy < H - 6; gy += 4) {
    for (let gx = 4; gx < W - 4; gx += 5) {
      const x = gx + rnd.range(-2, 2);
      const y = gy + rnd.range(-1.5, 1.5);
      const d = depth[Math.floor(y) * W + Math.floor(x)];
      if (!d || d > 640) continue;
      const wx = ((x - CENTER) * d) / FOCAL;
      const h = heightAt(wx, d);
      const stand = noise(wx / 26 + 7, d / 38) + noise(wx / 9, d / 12) * 0.35;
      const size = ((4.2 * FOCAL) / d) * rnd.range(0.7, 1.2);
      if (h > 24 + noise(wx / 20, d / 20) * 8 || stand < (h < 4 ? 0.8 : 0.45)) continue;
      if (polyDistance(riverScreen, x, y) < 10 + size * 0.5 || polyDistance(legs, x, y) < 7 + size * 0.3) continue;
      if (Math.abs(x - 452) < 85 && Math.abs(y - groundY(446, 176) + 12) < 38) continue;
      if (x > 900 && x < 1110 && y > 330) continue;
      if (trees.some((t) => Math.abs(t.x - x) < (t.size + size) * 0.24 && Math.abs(t.y - y) < (t.size + size) * 0.2)) continue;
      trees.push({ x, y, d, size });
    }
  }
  trees.sort((a, b) => a.d - b.d);
  for (const { x, y, d, size } of trees) {
    const half = size * 0.24;
    const group = groupOf(d);
    const soft = group === "mid" ? 0.62 : 0.85;
    const clip = (points: readonly Vec2[], role: EngravingRole, width: number, opacity: number) => {
      const mx = (points[0][0] + points[points.length - 1][0]) / 2;
      const my = (points[0][1] + points[points.length - 1][1]) / 2;
      if (!isCovered(mx, my)) ink(points, d * 0.985, group, role, width, opacity);
    };
    const tiers = size > 18 ? 4 : size > 12 ? 3 : 2;
    for (let t = 0; t < tiers; t++) {
      const f = (t + 1) / tiers;
      const cy = y - size + size * 0.88 * f;
      const w = half * (0.4 + 0.6 * f);
      clip([[x, cy - size / tiers], [x - w, cy + rnd.range(-0.6, 0.8)]], "detail", 0.6, soft);
      clip([[x, cy - size / tiers], [x + w, cy + rnd.range(-0.6, 0.8)]], "outline", 0.8, soft);
      if (size > 11) clip([[x + w * 0.45, cy - (size / tiers) * 0.45], [x + w * 0.4, cy + 0.5]], "hatch", 0.6, soft);
      if (size > 13) clip([[x + 0.8, cy - (size / tiers) * 0.6], [x + w * 0.15, cy + 0.8]], "hatch", 0.6, soft);
    }
    clip([[x, y - size * 0.15], [x, y + 1]], "detail", 0.8, soft);
    for (let py = Math.max(0, Math.floor(y - size)); py <= Math.min(H - 1, y); py++) {
      const w = half * ramp((py - (y - size)) / size + 0.12);
      for (let px = Math.max(0, Math.floor(x - w)); px <= Math.min(W - 1, x + w); px++) covered[py * W + px] = 1;
    }
  }

  /* ------------------------------------------------------------------ crest lines */

  for (const ridge of ridges) {
    if (nearRidges.includes(ridge)) continue;
    let run: Vec3[] = [];
    let at = 0;
    const flush = () => {
      if (run.length > 1) {
        const group = groupOf(at);
        const top = ridge.order === 0;
        const width = group === "far" ? (top ? 0.7 : 0.4) : top ? 1.1 : ridge.order === 1 ? 0.8 : 0.5;
        engine.line(run, { group, role: ridge.order < 2 ? "outline" : "detail", width, opacity: group === "far" ? 0.5 : top ? 0.9 : 0.75 });
      }
      run = [];
    };
    // Spur ends fade into their flank before the crest is lost.
    const end = ridge.order === 0 ? 1 : 0.72;
    for (let k = 1; k < ridge.points.length * end; k++) {
      const a = ridge.points[k - 1];
      const b = ridge.points[k];
      for (let s = 0; s < 4; s++) {
        const t = s / 4;
        const x = a.x + (b.x - a.x) * t;
        const d = a.d + (b.d - a.d) * t;
        const h = a.h + (b.h - a.h) * t;
        const wx = x - noise(x / 23, d / 23) * 4;
        const wd = d - noise(x / 23 + 40, d / 23) * 4;
        const real = heightAt(wx, wd);
        const [sx, sy] = toScreen(wx, wd, real);
        const doubled = edges[Math.max(0, Math.min(W - 1, Math.floor(sx)))].some((edge) => Math.abs(edge.y - sy) < (wd < 320 ? 12 : 4));
        if (Math.abs(real - h) < 3.2 && h > 9 && !doubled && !isCovered(sx, sy)) {
          at = wd;
          run.push([wx, real + 0.25, -wd]);
        } else flush();
      }
    }
    flush();
  }

  /* ------------------------------------------------------------------ silhouettes */

  const open: { last: number; d: number; near: number; points: Vec2[] }[] = [];
  const close = (chain: { d: number; near: number; points: Vec2[] }) => {
    if (chain.points.length < 5) return;
    const group = groupOf(chain.d);
    const points = chain.points.filter(([x, y]) => !isCovered(x, y + 1)).filter((_, i, all) => i % 2 === 0 || i === all.length - 1);
    let run: Vec2[] = [];
    const flush = () => {
      if (run.length > 1 && chain.near < 150) ink(run, chain.near * 0.95, group, "detail", 0.6, 0.7);
      else if (run.length > 1) ink(run, chain.near * 0.95, group, "outline", group === "far" ? 0.7 : group === "mid" ? 1.2 : 1, group === "far" ? 0.55 : 0.92);
      run = [];
    };
    for (const p of points) {
      if (run.length && p[0] - run[run.length - 1][0] > 4) flush();
      run.push(p);
    }
    flush();
  };
  for (let px = 0; px < W; px++) {
    for (const edge of edges[px]) {
      const chain = open.find((c) => c.last === px - 1 && Math.abs(c.points[c.points.length - 1][1] - edge.y) < 8 && Math.abs(c.d - edge.d) < edge.d * 0.16);
      if (chain) {
        chain.last = px;
        chain.d = edge.d;
        chain.near = Math.min(chain.near, edge.d);
        chain.points.push([px + 0.5, edge.y]);
      } else open.push({ last: px, d: edge.d, near: edge.d, points: [[px + 0.5, edge.y]] });
    }
    for (let i = open.length - 1; i >= 0; i--) {
      if (open[i].last < px - 1) {
        close(open[i]);
        open.splice(i, 1);
      }
    }
  }
  open.forEach(close);

  /* ------------------------------------------------------------------ hachures */

  interface Ground {
    readonly d: number;
    readonly h: number;
    readonly tone: number;
    readonly snow: boolean;
    /** Unit direction of the fall line on screen. */
    readonly fall: Vec2;
    readonly steep: number;
  }
  const groundAt = (sx: number, sy: number): Ground | null => {
    if (sx < 0 || sx >= W || sy < 0 || sy >= H) return null;
    const d = depth[Math.floor(sy) * W + Math.floor(sx)];
    if (!d) return null;
    const x = ((sx - CENTER) * d) / FOCAL;
    const e = Math.max(1.6, d * 0.005);
    const h = heightAt(x, d);
    const gx = (heightAt(x + e, d) - heightAt(x - e, d)) / (2 * e);
    const gd = (heightAt(x, d + e) - heightAt(x, d - e)) / (2 * e);
    const steep = Math.hypot(gx, gd);
    const n = norm3([-gx, 1, gd]);
    const facing = n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2];
    let tone = ramp((0.68 - facing) * 1.45) * smooth((steep - 0.12) / 0.4);
    // Cast shadows: march toward the sun over the field.
    for (let t = 5; t < 90; t *= 1.35) {
      if (heightAt(x - t * 0.96, d - t * 0.27) > h + t * 0.62 + 1.5) {
        tone = Math.min(1, tone * 0.5 + 0.55);
        break;
      }
    }
    const snow = h > 56 + noise(x / 14, d / 14) * 17 + noise(x / 5, d / 5) * 6 && steep < 1.25 + noise(x / 7, d / 7) * 0.5;
    const length = steep || 1;
    const [ax, ay] = toScreen(x, d, h);
    const nx = x - (gx / length) * e;
    const nd = d - (gd / length) * e;
    const [bx, by] = toScreen(nx, nd, heightAt(nx, nd));
    let fx = bx - ax;
    let fy = Math.max(by - ay, Math.abs(fx) * 0.25);
    const size = Math.hypot(fx, fy);
    if (size < 1e-4) return null;
    fx /= size;
    fy /= size;
    return { d, h, tone, snow, fall: [fx, fy], steep };
  };

  const CELLS = 4;
  const placed: Vec2[][] = Array.from({ length: Math.ceil(W / CELLS) * Math.ceil(H / CELLS) }, () => []);
  const cellW = Math.ceil(W / CELLS);
  const clear = (x: number, y: number, gap: number) => {
    const reach = Math.ceil(gap / CELLS);
    const cx = Math.floor(x / CELLS);
    const cy = Math.floor(y / CELLS);
    for (let j = cy - reach; j <= cy + reach; j++) {
      for (let i = cx - reach; i <= cx + reach; i++) {
        for (const p of placed[j * cellW + i] ?? []) if (Math.hypot(p[0] - x, p[1] - y) < gap) return false;
      }
    }
    return true;
  };

  const seeds: Vec2[] = [];
  for (let y = 4; y < H; y += 3.1) {
    for (let x = 2; x < W; x += 3.1) seeds.push([x + rnd.range(-1.5, 1.5), y + rnd.range(-1.5, 1.5)]);
  }
  for (let i = seeds.length - 1; i > 0; i--) {
    const j = rnd.int(0, i);
    [seeds[i], seeds[j]] = [seeds[j], seeds[i]];
  }
  for (const [sx, sy] of seeds) {
    const seed = groundAt(sx, sy);
    if (!seed || isCovered(sx, sy)) continue;
    const group = groupOf(seed.d);
    // Sunlit rock keeps a few broken lines, so its form still reads; snow stays paper.
    const lit = seed.h > 14 && seed.steep > 0.4 && noise(sx / 26, sy / 17) > 0.12 ? 0.2 : 0;
    const tone = seed.snow ? (seed.tone - 0.62) * 0.9 : Math.max(seed.tone, lit);
    if (tone < 0.13) continue;
    const gap = (group === "far" ? 3.4 : 1.9) + 7 * (1 - ramp(tone)) ** 1.35;
    if (!clear(sx, sy, gap)) continue;
    const length = (group === "far" ? 12 : 22) * rnd.range(0.65, 1.2);
    const trace = (direction: 1 | -1): Vec2[] => {
      const out: Vec2[] = [];
      let x = sx;
      let y = sy;
      let here: Ground = seed;
      for (let step = 0; step < length / 2 / 1.6; step++) {
        x += here.fall[0] * 1.6 * direction;
        y += here.fall[1] * 1.6 * direction;
        const next = groundAt(x, y);
        if (!next || isCovered(x, y) || Math.abs(next.d - seed.d) > seed.d * 0.06 + 3) break;
        if (next.snow !== seed.snow || (next.tone < 0.1 && !lit) || !clear(x, y, gap * 0.65)) break;
        if (next.fall[0] * here.fall[0] + next.fall[1] * here.fall[1] < 0.7) break;
        here = next;
        out.push([x, y]);
      }
      return out;
    };
    const points: Vec2[] = [...trace(-1).reverse(), [sx, sy], ...trace(1)];
    if (points.length < 3) continue;
    for (const p of points) placed[Math.floor(p[1] / CELLS) * cellW + Math.floor(p[0] / CELLS)]?.push(p);
    const short = points.length > 9 ? [points[0], points[points.length >> 1], points[points.length - 1]] : [points[0], points[points.length - 1]];
    const opacity = group === "far" ? 0.5 : (group === "mid" ? 0.5 : 0.6) + tone * 0.3;
    ink(short, seed.d * 0.985, group, "hatch", tone > 0.75 && group !== "far" ? 0.7 : tone > 0.45 ? 0.6 : 0.5, opacity);
    // A second stroke between the first ones in the deepest gullies.
    if (tone > 0.78 && group !== "far" && rnd.chance(seed.h > 30 ? 0.9 : 0.4)) {
      const [fx, fy] = seed.fall;
      ink([[sx - fy * 1.1 - fx * 4, sy + fx * 1.1 - fy * 4], [sx - fy * 1.1 + fx * 4, sy + fx * 1.1 + fy * 4]], seed.d * 0.985, group, "shade", 0.6, 0.75);
    }
  }

  // Dense short cuts under the shaded side of each rib turn its crest into an edge.
  for (const ridge of ridges) {
    if (ridge.order > 1) continue;
    let carried = 0;
    for (let k = 1; k < ridge.points.length * 0.8; k++) {
      const a = ridge.points[k - 1];
      const b = ridge.points[k];
      const [ax, ay] = toScreen(a.x, a.d, heightAt(a.x, a.d));
      const [bx, by] = toScreen(b.x, b.d, heightAt(b.x, b.d));
      const length = Math.hypot(bx - ax, by - ay);
      for (let s = carried; s < length; s += 2.7) {
        const sx = ax + ((bx - ax) * s) / length + 2.2;
        const sy = ay + ((by - ay) * s) / length + 2.2;
        const g = groundAt(sx, sy);
        if (!g || g.d > 720 || g.snow || g.tone < 0.5 || g.h < 20 || isCovered(sx, sy)) continue;
        const reach = rnd.range(4, 11) * (ridge.order === 0 ? 1.2 : 0.85);
        ink([[sx, sy], [sx + g.fall[0] * reach, sy + g.fall[1] * reach]], g.d * 0.98, groupOf(g.d), "hatch", 0.7, 0.85);
        carried = 0;
      }
    }
  }

  /* ------------------------------------------------------------------ rock bands, scree, meadows */

  for (let i = 0; i < 2600; i++) {
    const sx = rnd.range(0, W);
    const sy = rnd.range(20, H - 8);
    const g = groundAt(sx, sy);
    if (!g || g.d > 720 || isCovered(sx, sy)) continue;
    const group = groupOf(g.d);
    const x = ((sx - CENTER) * g.d) / FOCAL;
    const band = Math.abs(((g.h + noise(x / 30, g.d / 30) * 9) % 23) - 11);
    if (g.steep > 0.75 && g.h > 26 && band < 1.6 && !g.snow) {
      // Rock band: upright cuts of uneven length where the strata break.
      for (let k = 0; k < 3; k++) {
        const x0 = sx + k * 2.2 + rnd.range(-0.5, 0.5);
        const y0 = sy + k * g.fall[0] * 1.4;
        ink([[x0, y0], [x0 + rnd.range(-0.5, 0.5), y0 + rnd.range(3, 9)]], g.d * 0.98, group, "hatch", 0.6, 0.65);
      }
    } else if (g.h > 7 && g.h < 30 && g.steep > 0.25 && g.steep < 0.8 && noise(x / 16, g.d / 16) > 0.2) {
      // Scree: little broken ticks.
      ink([[sx, sy], [sx + rnd.range(1.6, 2.8), sy + rnd.range(-0.6, 1.4)]], g.d * 0.98, group, "detail", 0.8, 0.55);
    } else if (g.h < 4 && g.d < 330 && i % 3 === 0 && noise(x / 14 + 3, g.d / 22) > 0.05 && polyDistance(riverScreen, sx, sy) > 14) {
      // Meadow tufts.
      for (let k = -1; k <= 1; k++) {
        ink([[sx + k * 2.2, sy], [sx + k * 3.4, sy - rnd.range(2.5, 5) + Math.abs(k)]], g.d * 0.98, group, "detail", 0.5, 0.65);
      }
    }
  }

  // The knoll's broken turf, falling from the station.
  for (let i = 0; i < 420; i++) {
    const sx = rnd.range(880, 1150);
    const sy = rnd.range(430, H - 6);
    const g = groundAt(sx, sy);
    if (!g || g.d > 150 || isCovered(sx, sy)) continue;
    const lean = (sx - 1012) / 34;
    ink([[sx, sy], [sx + lean, sy + rnd.range(3, 9)]], g.d * 0.98, "near", "hatch", 0.6, 0.75);
  }

  // Level strokes that lay the valley floor flat.
  for (let i = 0; i < 300; i++) {
    const sx = rnd.range(160, 1240);
    const sy = rnd.range(285, H - 8);
    const g = groundAt(sx, sy);
    const reach = rnd.range(5, 8 + (sy - 260) * 0.09);
    if (!g || g.h > 4 || isCovered(sx - reach, sy) || isCovered(sx + reach, sy) || polyDistance(riverScreen, sx, sy) < reach + 9 || polyDistance(legs, sx, sy) < reach + 5) continue;
    if (noise(sx / 70, sy / 14) < 0.1) continue;
    ink([[sx - reach, sy], [sx + reach, sy]], g.d * 0.98, groupOf(g.d), "hatch", 0.5, 0.55);
  }

  /* ------------------------------------------------------------------ the river */

  const flow = riverScreen;
  const at = (t: number): { p: Vec2; n: Vec2 } => {
    const i = Math.min(flow.length - 2, Math.floor(t));
    const f = t - i;
    const p0 = flow[Math.max(0, i - 1)];
    const p1 = flow[i];
    const p2 = flow[i + 1];
    const p3 = flow[Math.min(flow.length - 1, i + 2)];
    const cubic = (k: 0 | 1) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * f + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * f * f + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * f * f * f);
    const dx = (p2[0] - p0[0]) * (1 - f) + (p3[0] - p1[0]) * f;
    const dy = (p2[1] - p0[1]) * (1 - f) + (p3[1] - p1[1]) * f;
    const size = Math.hypot(dx, dy) || 1;
    return { p: [cubic(0), cubic(1)], n: [-dy / size, dx / size] };
  };
  const halfWidth = (y: number) => 1.2 + Math.max(0, y - 255) * 0.072;
  for (const side of [-1, 1] as const) {
    const bank: Vec2[] = [];
    for (let t = 0; t <= flow.length - 1; t += 0.06) {
      const { p, n } = at(t);
      // Banks widen across the view: the river lies flat on the valley floor.
      const w = halfWidth(p[1]) * (1 + noise(t * 3, side * 5) * 0.18);
      bank.push([p[0] + n[0] * w * side, p[1] + n[1] * w * side * 0.6]);
    }
    ink(bank, NEAR, "near", "outline", side > 0 ? 0.9 : 0.6, 0.85);
    // The cut bank throws a short shadow on the water.
    if (side < 0) {
      bank.forEach(([x, y], i) => {
        if (i % 3 === 0) ink([[x + 0.8, y + 0.6], [x + 1.2, y + 1.6 + halfWidth(y) * 0.2]], NEAR, "near", "hatch", 0.5, 0.7);
      });
    }
  }
  for (let t = 0.3; t < flow.length - 1.2; t += 0.05) {
    const { p } = at(t);
    const w = halfWidth(p[1]);
    if (w < 3) continue;
    const x = p[0] + rnd.range(-w * 0.55, w * 0.55);
    const reach = rnd.range(0.2, 0.55) * w;
    ink([[x - reach, p[1]], [x + reach, p[1]]], NEAR, "near", "hatch", 0.5, 0.6);
  }

  /* ------------------------------------------------------------------ the route */

  const route: Vec2[] = [];
  const spline = (list: readonly Vec2[], i: number, f: number, k: 0 | 1) => {
    const p0 = list[Math.max(0, i - 1)][k];
    const p1 = list[i][k];
    const p2 = list[i + 1][k];
    const p3 = list[Math.min(list.length - 1, i + 2)][k];
    return 0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f);
  };
  const skyline = (x: number) => {
    const list = edges[Math.max(0, Math.min(W - 1, Math.round(x)))];
    // The crest of the right massif: the highest edge that belongs to the middle range.
    const mids = list.filter((e) => e.d > 400 && e.d < 660);
    return mids.length ? Math.min(...mids.map((e) => e.y)) : H;
  };
  const approach: Vec2[] = [...legs, [760, skyline(760) + 5]];
  for (let i = 0; i + 1 < approach.length; i++) {
    for (let k = 0; k < 10; k++) route.push([spline(approach, i, k / 10, 0), spline(approach, i, k / 10, 1)]);
  }
  // Up the ridge from the pass to the summit, winding just under the crest.
  let summit: Vec2 = [1092, skyline(1092)];
  for (let x = 1076; x <= 1108; x++) if (skyline(x) < summit[1]) summit = [x, skyline(x)];
  const climbStart = route[route.length - 1] ?? approach[approach.length - 1];
  for (let x = climbStart[0] + 4; x < summit[0]; x += 4) {
    const t = (x - climbStart[0]) / (summit[0] - climbStart[0]);
    let crest = 0;
    for (let k = -14; k <= 14; k += 2) crest += skyline(x + k) / 15;
    const under = (6 + 11 * Math.abs(Math.sin(t * Math.PI * 3.5))) * Math.sin(Math.PI * Math.min(1, t * 1.05)) ** 0.5;
    route.push([x, Math.max(skyline(x) + 3, crest + under)]);
  }
  route.push([summit[0], summit[1] + 1]);
  const accent = (points: readonly Vec2[], width: number) => ink(points, 20, "accent", "accent", width, 0.95, true);
  const rings = [0.17, 0.44, 0.7].map((f) => Math.floor((route.length - 1) * f));
  const radius = (i: number) => 6.4 - (i / route.length) * 2.4;
  accent(route, 1.4);
  for (const i of rings) {
    const [x, y] = route[i];
    const r = radius(i);
    accent(Array.from({ length: 25 }, (_, k) => [x + Math.cos((k / 24) * Math.PI * 2) * r, y + Math.sin((k / 24) * Math.PI * 2) * r] as Vec2), 1.3);
  }
  const [fx, fy] = summit;
  accent([[fx, fy + 1], [fx, fy - 25]], 1.4);
  accent([[fx, fy - 25], [fx + 8, fy - 22.5], [fx + 17, fy - 20.5], [fx + 9, fy - 17.5], [fx, fy - 14]], 1.3);

  return engine.build();
}
