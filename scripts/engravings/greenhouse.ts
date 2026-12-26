import { EngravingEngine, type EngravingRole, type EngravingScene } from "../../src/lib/hatch";
import { createRandom } from "../../src/lib/random";
import { SUN, ramp } from "./shared";

type Point = readonly [number, number];

const WIDTH = 1352;
const HEIGHT = 822;
const CX = WIDTH / 2;
const CY = HEIGHT / 2;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mix = (a: Point, b: Point, t: number): Point => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
const move = (p: Point, angle: number, r: number): Point => [p[0] + Math.cos(angle) * r, p[1] + Math.sin(angle) * r];
const bezier = (a: Point, b: Point, c: Point, t: number): Point => mix(mix(a, b, t), mix(b, c, t), t);
const curve = (a: Point, b: Point, c: Point, n = 10): Point[] => Array.from({ length: n + 1 }, (_, i) => bezier(a, b, c, i / n));
const arc = (x: number, y: number, rx: number, ry: number, from: number, to: number, n = 18): Point[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = lerp(from, to, i / n);
    return [x + Math.cos(a) * rx, y + Math.sin(a) * ry];
  });

/** A look down the middle of an iron-and-glass greenhouse, framing an empty center, watered by one blue pipe. */
export function buildGreenhouseScene(): EngravingScene {
  const engine = new EngravingEngine({
    id: "greenhouse",
    width: WIDTH,
    height: HEIGHT,
    eye: [0, 0, 0],
    focal: 1000,
    centerX: CX,
    horizonY: CY,
    sun: SUN,
    seed: "hantui-greenhouse",
    // The middle stays paper for the headline, text and buttons.
    fade: (x, y) => ramp(Math.hypot(Math.max(0, Math.abs(x - CX) - 380), Math.max(0, Math.abs(y - CY) - 210)) / 70),
  });
  const rnd = createRandom("greenhouse-scene");

  /* ---------------- drawing on flat sheets at a depth: nearer sheets hide farther ones */
  const at = (p: Point, depth: number) => engine.unproject(p[0], p[1], depth);
  const groupAt = (depth: number) => (depth >= 18 ? "far" : depth >= 9.5 ? "mid" : "near");

  const ink = (points: readonly Point[], depth: number, width = 0.6, opacity = 0.8, role: EngravingRole = "detail") =>
    engine.line(points.map((p) => at(p, depth)), { group: groupAt(depth), role, width, opacity });
  const edge = (points: readonly Point[], depth: number, width = 1.15) =>
    ink(points, depth, depth >= 18 ? width * 0.55 : depth >= 9.5 ? width * 0.8 : width, depth >= 18 ? 0.6 : 0.9, "outline");

  /** Hides everything farther inside the band between two polylines of equal length. */
  const cover = (left: readonly Point[], right: readonly Point[], depth: number) => {
    const n = left.length - 1;
    const side = (line: readonly Point[], u: number) => {
      const i = Math.min(n - 1, Math.floor(u * n));
      return mix(line[i], line[i + 1], u * n - i);
    };
    engine.surface((u, v) => at(mix(side(left, u), side(right, u), v), depth), {
      group: groupAt(depth),
      inside: at([CX, CY], depth + 5),
      nu: n,
      hatch: false,
    });
  };

  /** Parallel strokes inside a flat polygon. */
  const hatch = (
    polygon: readonly Point[],
    depth: number,
    angle: number,
    spacing: number,
    opacity = 0.65,
    role: EngravingRole = "hatch",
  ) => {
    // The engine reads the plane from the first, second and last corner: they must not be in line.
    let start = 0;
    let best = -1;
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i];
      const b = polygon[(i + 1) % polygon.length];
      const c = polygon[(i + polygon.length - 1) % polygon.length];
      const area = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
      if (area > best) {
        best = area;
        start = i;
      }
    }
    if (best < 0.5) return;
    const turned = [...polygon.slice(start), ...polygon.slice(0, start)];
    engine.plane(turned.map((p) => at(p, depth)), {
      group: groupAt(depth),
      angle,
      spacing,
      opacity: depth >= 18 ? opacity * 0.6 : opacity,
      width: 0.45,
      role,
    });
  };

  const quad = (a: Point, b: Point, c: Point, d: Point, depth: number, outline = 1.1) => {
    cover([a, b], [d, c], depth);
    edge([a, b, c, d, a], depth, outline);
  };

  /* ---------------- leaves */
  interface Blade {
    readonly from: Point;
    readonly to: Point;
    /** Sideways bow of the midrib in px. */
    readonly bend: number;
    /** Half width in px. */
    readonly half: number;
    readonly depth: number;
    /** Deep cuts from the edge, as on a split leaf. */
    readonly cuts?: number;
    /** Gap between vein strokes on the shaded half. */
    readonly gap?: number;
    readonly dark?: boolean;
  }
  const blade = (leaf: Blade) => {
    const { from, to, bend, half, depth, cuts = 0 } = leaf;
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const length = Math.hypot(dx, dy);
    const normal: Point = [-dy / length, dx / length];
    const control: Point = [(from[0] + to[0]) / 2 + normal[0] * bend * 2, (from[1] + to[1]) / 2 + normal[1] * bend * 2];
    const rib = (t: number) => bezier(from, control, to, t);
    const wide = (t: number) => {
      const body = Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, t * 0.97 + 0.015), 0.78)), 0.85) * half;
      if (!cuts) return body;
      const phase = (t * (cuts + 1)) % 1;
      const notch = t > 0.18 && t < 0.86 && phase > 0.8 ? 0.42 : 1;
      return body * notch;
    };
    const rim = (t: number, side: number): Point => {
      const p = rib(t);
      const w = wide(t) * side;
      return [p[0] + normal[0] * w, p[1] + normal[1] * w];
    };
    const n = cuts ? 28 : length > 90 ? 12 : length > 30 ? 6 : 5;
    const sides = [-1, 1].map((s) => Array.from({ length: n + 1 }, (_, i) => rim(i / n, s)));
    cover(sides[0], sides[1], depth);
    const big = half > 14;
    for (const side of sides) edge(side, depth, big ? 1.2 : 0.9);
    const midrib = Array.from({ length: big ? 9 : 4 }, (_, i) => rib((i / (big ? 8 : 3)) * 0.93));
    ink(midrib, depth, big ? 0.9 : 0.55, 0.85);
    if (big) ink(Array.from({ length: 9 }, (_, i) => rim((i / 8) * 0.8, 0.07 * (1 - i / 8))), depth, 0.5, 0.7);
    // The half turned away from the light (lower right) carries close veins, the other a few.
    const shaded = normal[0] * 0.66 + normal[1] * 0.56 >= 0 ? 1 : -1;
    const gap = leaf.gap ?? (depth >= 9.5 ? 9.2 : 7.4);
    const veins = (side: number, spacing: number, reach: number, width: number, opacity: number, role: EngravingRole) => {
      const count = Math.floor((length * 0.86) / spacing);
      if (length < 27) return;
      for (let i = 0; i < count; i++) {
        const t = 0.04 + (i / count) * 0.84;
        const end = Math.min(0.99, t + 0.13);
        const p = rib(t);
        const tip = rim(end, side * reach * rnd.range(0.86, 1.04));
        const elbow = mix(p, rim(t + 0.03, side), 0.55);
        ink(big ? [mix(p, elbow, 0.12), elbow, tip] : [mix(p, tip, 0.1), tip], depth, width, opacity, role);
      }
    };
    veins(shaded, gap, 0.9, 0.45, 0.7, "hatch");
    if (big) veins(-shaded, gap * 4.4, 0.72, 0.5, 0.6, "detail");
    if (leaf.dark) {
      veins(shaded, gap * 1.25, 0.55, 0.7, 0.9, "shade");
      veins(-shaded, gap * 2.8, 0.45, 0.45, 0.7, "hatch");
    }
  };

  /** A leaf on a curved stalk, rising from `root`. */
  const stalked = (root: Point, from: Point, to: Point, half: number, depth: number, cuts = 0, dark = false) => {
    const knee: Point = [lerp(root[0], from[0], 0.25), lerp(root[1], from[1], 0.8)];
    const stem = curve(root, knee, from, 9);
    const other = stem.map(([x, y], i): Point => [x + 4.5 * (1 - i / 14), y]);
    cover(stem, other, depth + 0.02);
    edge(stem, depth + 0.02, 0.9);
    edge(other, depth + 0.02, 0.9);
    blade({ from, to, bend: (to[0] > from[0] ? -1 : 1) * half * 0.35, half, depth, cuts, dark });
  };

  /** A palm or fern frond: paired leaflets along a bowed stalk. */
  const frond = (from: Point, control: Point, to: Point, reach: number, pairs: number, depth: number, fern = false) => {
    const spine = curve(from, control, to, 14);
    ink(spine, depth - 0.05, 1, 0.9, "outline");
    for (let i = 0; i < pairs; i++) {
      const t = 0.1 + (i / pairs) * 0.86;
      const p = bezier(from, control, to, t);
      const q = bezier(from, control, to, Math.min(1, t + 0.02));
      const heading = Math.atan2(q[1] - p[1], q[0] - p[0]);
      const size = reach * (fern ? 1 - t * 0.78 : Math.sin(Math.PI * (0.18 + t * 0.74))) * rnd.range(0.86, 1.1);
      for (const side of [-1, 1]) {
        const a = heading + side * (fern ? 1.35 : 0.82 - t * 0.3);
        const end = move(p, a, size);
        const droop: Point = [end[0], end[1] + size * (fern ? 0.08 : 0.3)];
        blade({
          from: p,
          to: droop,
          bend: -side * size * 0.1,
          half: fern ? Math.max(2.6, reach / pairs * 1.05) : Math.max(2.4, size * 0.085),
          depth: depth + (side > 0 ? 0.01 : 0) - i * 0.001,
          gap: fern ? 7 : 7.5,
        });
      }
    }
    blade({ from: bezier(from, control, to, 0.94), to: move(to, Math.atan2(to[1] - control[1], to[0] - control[0]), reach * 0.3), bend: 0, half: 3, depth: depth - 0.02 });
  };

  /** A climbing stem winding up a column, set with small heart leaves. */
  const vine = (x: number, bottom: number, top: number, swing: number, size: number, depth: number) => {
    const stem = Array.from({ length: 41 }, (_, i): Point => {
      const t = i / 40;
      return [x + Math.sin(t * Math.PI * 5.2) * swing * (1 - t * 0.3), lerp(bottom, top, t)];
    });
    ink(stem, depth, 0.9, 0.9, "outline");
    const count = Math.round((bottom - top) / (size * 0.95));
    for (let i = 1; i < count; i++) {
      const t = i / count;
      const k = Math.floor(t * 40);
      const p = mix(stem[k], stem[Math.min(40, k + 1)], t * 40 - k);
      const side = i % 2 ? 1 : -1;
      const a = Math.PI / 2 - side * rnd.range(0.7, 1.35);
      const root = move(p, a - side * 0.5, size * 0.4);
      ink([p, root], depth, 0.6, 0.85);
      const s = size * (1.15 - t * 0.5) * rnd.range(0.8, 1.15);
      blade({ from: root, to: move(root, a, s), bend: side * s * 0.08, half: s * 0.38, depth: depth - 0.05 - i * 0.004, gap: 4.6 });
    }
  };

  /* ---------------- pots */
  const pot = (x: number, y: number, w: number, h: number, depth: number) => {
    const half = w / 2;
    const lip = h * 0.2;
    const top = y - h;
    const rimY = top + lip;
    const ry = w * 0.11;
    const low = arc(x, y - ry * 0.6, half * 0.68, ry * 0.7, Math.PI, 0, 12);
    const high = arc(x, rimY, half * 0.9, ry, Math.PI, 0, 12);
    cover(high, low, depth);
    edge([high[0], low[0]], depth);
    edge([high[12], low[12]], depth);
    edge(low, depth);
    // The rolled rim and the dark soil inside.
    const rimTop = arc(x, top, half, ry, Math.PI, 0, 12);
    const rimLow = arc(x, rimY, half, ry, Math.PI, 0, 12);
    const back = arc(x, top, half, ry, Math.PI, Math.PI * 2, 12);
    cover(rimTop, rimLow, depth - 0.02);
    cover(back, rimTop, depth - 0.01);
    edge(rimTop, depth - 0.03);
    edge(rimLow, depth - 0.03);
    edge(back, depth - 0.03);
    edge([rimTop[0], rimLow[0]], depth - 0.03);
    edge([rimTop[12], rimLow[12]], depth - 0.03);
    hatch(arc(x, top + ry * 0.25, half * 0.82, ry * 0.7, 0, Math.PI * 2, 16), depth - 0.02, 28, 1.6, 0.9, "shade");
    // Upright strokes that close up toward the shaded side and follow the taper.
    for (let u = 0.08; u < 0.98; u += u < 0.45 ? 0.17 : 0.3 / Math.max(6, w * 0.13)) {
      const a = Math.PI * (1 - u);
      const s = Math.sin(a) * ry;
      const c = Math.cos(a);
      const from: Point = [x + c * half * 0.9, rimY + s + 2.5];
      const to: Point = [x + c * half * 0.68, y - ry * 0.6 + s * 0.7 - 1];
      ink([from, mix(from, to, u < 0.45 ? rnd.range(0.2, 0.55) : rnd.range(0.85, 1))], depth - 0.04, 0.45, u < 0.45 ? 0.55 : 0.75, "hatch");
      if (u > 0.5) ink([[x + c * half, top + s + 1.5], [x + c * half, rimY + s - 1.5]], depth - 0.04, 0.45, 0.75, "hatch");
    }
    ink(arc(x, rimY + 3.5, half * 0.89, ry, Math.PI * 0.62, 0.05, 8), depth - 0.04, 0.6, 0.8);
  };

  /* ---------------- far end: round window, nested ribs, purlins and glazing bars */
  interface Rib {
    readonly half: number;
    readonly spring: number;
    readonly crown: number;
    readonly depth: number;
    readonly thick: number;
  }
  const RIBS: readonly Rib[] = [
    { half: 624, spring: 232, crown: -150, depth: 7, thick: 19 },
    { half: 518, spring: 208, crown: -66, depth: 9, thick: 15 },
    { half: 428, spring: 190, crown: 16, depth: 11, thick: 12 },
    { half: 310, spring: 182, crown: 46, depth: 19, thick: 9 },
    { half: 222, spring: 178, crown: 64, depth: 21, thick: 7 },
    { half: 150, spring: 176, crown: 76, depth: 23, thick: 5.5 },
    { half: 96, spring: 176, crown: 86, depth: 25, thick: 4 },
  ];
  /** Point on a rib, `s` from `-1` (left springing) to `1` (right), `inset` px inward. */
  const onRib = (rib: Rib, s: number, inset = 0): Point => {
    const a = (s * Math.PI) / 2;
    return [
      CX + Math.sin(a) * (rib.half - inset),
      rib.spring - Math.pow(Math.max(0, Math.cos(a)), 0.82) * (rib.spring - rib.crown - inset),
    ];
  };
  const ribLine = (rib: Rib, inset: number) => Array.from({ length: 49 }, (_, i) => onRib(rib, i / 24 - 1, inset));

  RIBS.forEach((rib, index) => {
    const outer = ribLine(rib, 0);
    const inner = ribLine(rib, rib.thick);
    const d = rib.depth;
    cover(outer, inner, d);
    edge(outer, d, 1.3);
    edge(inner, d, 1.3);
    ink(ribLine(rib, rib.thick * 0.3), d - 0.05, 0.5, 0.65);
    // Pierced web: rings between the two flanges, with short ties.
    const rings = Math.round(rib.half / (rib.thick * (index < 3 ? 1.3 : 2)));
    for (let k = 0; k < rings; k++) {
      const s = ((k + 0.5) / rings) * 2 - 1;
      const c = onRib(rib, s, rib.thick * 0.65);
      if (index < 3) {
        ink(arc(c[0], c[1], rib.thick * 0.26, rib.thick * 0.26, 0, Math.PI * 2, 8), d - 0.05, 0.6, 0.8);
        ink([onRib(rib, s + 1 / rings, rib.thick * 0.32), onRib(rib, s + 1 / rings, rib.thick)], d - 0.05, 0.7, 0.8);
      } else {
        ink([onRib(rib, s, rib.thick * 0.3), onRib(rib, s + 1 / rings, rib.thick)], d - 0.05, 0.45, 0.6);
      }
    }
    if (index < 3) ink(ribLine(rib, rib.thick + 2.2).slice(27), d - 0.05, 0.45, 0.6, "hatch");
  });

  // Purlins and glazing bars run from rib to rib and meet at the far end.
  for (let i = 0; i + 1 < RIBS.length; i++) {
    const a = RIBS[i];
    const b = RIBS[i + 1];
    for (let k = -8; k <= 8; k++) {
      const s = k / 9;
      const purlin = k % 3 === 0;
      const p = onRib(a, s, a.thick);
      const q = onRib(b, s);
      const d = b.depth + 0.6;
      ink([p, q], d, purlin ? 1 : 0.5, purlin ? 0.85 : 0.6, purlin ? "outline" : "detail");
      if (purlin) ink([[p[0], p[1] + 4 - i * 0.4], [q[0], q[1] + 3 - i * 0.3]], d, 0.5, 0.65);
    }
    // A few slanting gleams on the glass.
    for (let g = 0; g < (i < 3 ? 5 : 1); g++) {
      const s = rnd.range(-0.92, 0.92);
      const p = mix(onRib(a, s, a.thick), onRib(b, s), rnd.range(0.25, 0.65));
      const reach = rnd.range(10, 26) * (1 - i * 0.12);
      for (let k = 0; k < 3; k++) {
        const o: Point = [p[0] + k * 5, p[1] + k * 1.5];
        ink([o, [o[0] - reach * 0.45, o[1] + reach * (k === 1 ? 0.8 : 0.5)]], b.depth + 0.8, 0.45, 0.5, "hatch");
      }
    }
  }

  // The round window of the far gable.
  const eye: Point = [CX, 128];
  const circle = (r: number, n = 40) => arc(eye[0], eye[1], r, r, 0, Math.PI * 2, n);
  cover(circle(40), circle(0.5), 27);
  edge(circle(40), 26.8, 1.8);
  edge(circle(34), 26.8, 1.2);
  edge(circle(9, 20), 26.8, 1.2);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    ink([move(eye, a, 9), move(eye, a, 34)], 26.8, 0.8, 0.85);
    const m = move(eye, a + Math.PI / 8, 26);
    ink(arc(m[0], m[1], 7, 7, 0, Math.PI * 2, 12), 26.8, 0.6, 0.8);
  }
  hatch(circle(8, 16), 26.7, 50, 1.8, 0.9);
  // The gable around it: spokes out to the last rib and a transom below.
  for (const u of [-0.72, -0.48, -0.24, 0.24, 0.48, 0.72]) {
    const rim = onRib(RIBS[6], u, RIBS[6].thick);
    ink([move(eye, Math.atan2(rim[1] - eye[1], rim[0] - eye[0]), 40), rim], 28, 0.7, 0.75);
  }
  ink([[CX - 88, 174], [CX + 88, 174]], 28, 0.9, 0.8);
  ink([[CX, 168], [CX, 174]], 28, 0.9, 0.8);

  /* ---------------- side walls of glass above a paneled dwarf wall */
  const toward = (x: number, y: number, k: number): Point => [lerp(x, CX, k), lerp(y, CY, k)];
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? 0 : WIDTH;
    const run = (y: number): Point[] => [[x0, y], toward(x0, y, 0.44)];
    for (const [y, width] of [[196, 1], [206, 0.6], [392, 0.9], [398, 0.5], [726, 1.1], [736, 0.6]] as const) ink(run(y), 16, width, 0.75);
    for (let k = 0; k < 13; k++) {
      const x = x0 - side * (16 + k * 19 - k * k * 0.25);
      const t = Math.abs(x - x0) / Math.abs(CX - x0);
      const y = (v: number) => lerp(v, CY, t);
      ink([[x, y(206)], [x, y(726)]], 16.1, k % 4 === 1 ? 0.9 : 0.5, k % 4 === 1 ? 0.8 : 0.55);
      if (k % 4 === 1) ink([[x + side * 3.5, y(206)], [x + side * 3.5, y(726)]], 16.1, 0.5, 0.6);
      if (k % 3 === 0) {
        const top = y(rnd.range(230, 340));
        for (let g = 0; g < 2; g++) ink([[x - side * (5 + g * 5), top + g * 8], [x - side * (13 + g * 5), top + 24 + g * 14]], 16.2, 0.45, 0.5, "hatch");
      }
    }
  }

  /* ---------------- tiled path, seen down the middle */
  const floorY = (row: number) => 620 + 7.5 * row + 2.3 * row * row;
  const across = (y: number) => (y - CY) / (HEIGHT - CY);
  for (let row = 0; row < 8; row++) {
    const y = floorY(row);
    ink([[CX - 520 * across(y), y], [CX + 520 * across(y), y]], 40, 0.55, 0.65);
    const next = floorY(row + 1);
    for (let k = -7; k < 7; k++) {
      const x = (i: number, yy: number) => CX + i * 74 * across(yy);
      if (k === -7 || k === 6) ink([[x(k, y), y + 3], [x(k + 1, next), next - 3]], 40, 0.45, 0.6);
      else if ((k + row) % 2 === 0) {
        // Small dark diamonds where four tiles meet.
        const r = 2.5 + row * 0.9;
        const c: Point = [x(k, y), y];
        const diamond: Point[] = [[c[0] - r * 1.7, c[1]], [c[0], c[1] - r * 0.7], [c[0] + r * 1.7, c[1]], [c[0], c[1] + r * 0.7]];
        ink([...diamond, diamond[0]], 39.5, 0.6, 0.8);
        hatch(diamond, 39.5, 25, 1.7, 0.8);
      }
    }
  }
  for (let k = -7; k <= 7; k++) {
    ink([[CX + k * 74 * across(622), 622], [CX + k * 74 * across(HEIGHT), HEIGHT]], 40.2, Math.abs(k) === 6 ? 1 : 0.5, 0.65);
  }

  /* ---------------- cast-iron columns with leaf capitals and pierced brackets */
  const column = (side: number, rib: Rib, half: number, foot: number) => {
    const d = rib.depth - 0.3;
    const x = CX + side * (rib.half - rib.thick / 2);
    const cap = rib.spring + 6;
    const neck = cap + half * 4;
    const p = (u: number, y: number): Point => [x + u * half, y];
    const block = (w: number, y0: number, y1: number, lift = 0) => {
      quad(p(-w, y0), p(w, y0), p(w, y1), p(-w, y1), d - 0.3 - lift);
      hatch([p(w * 0.3, y0), p(w, y0), p(w, y1), p(w * 0.3, y1)], d - 0.32 - lift, 90, 2, 0.75);
      hatch([p(-w, lerp(y0, y1, 0.66)), p(w, lerp(y0, y1, 0.66)), p(w, y1), p(-w, y1)], d - 0.32 - lift, 0, 1.8, 0.65);
    };
    // Shaft: fluted, turned away from the light on its right.
    cover([p(-1, neck), p(-1.12, foot)], [p(1, neck), p(1.12, foot)], d);
    edge([p(-1, neck), p(-1.12, foot)], d, 1.3);
    edge([p(1, neck), p(1.12, foot)], d, 1.3);
    for (const [u, w, o] of [[-0.55, 0.5, 0.6], [-0.08, 0.5, 0.7], [0.3, 0.6, 0.8], [0.52, 0.5, 0.8], [0.68, 0.6, 0.85], [0.8, 0.5, 0.85], [0.9, 0.6, 0.85]] as const) {
      ink([p(u, neck + 6), p(u * 1.12, foot - half * 5)], d - 0.05, w, o, u > 0.4 ? "hatch" : "detail");
    }
    for (let y = neck + half * 9; y < foot - half * 8; y += half * 13) {
      block(1.42, y, y + half * 0.7);
      block(1.24, y + half * 0.7, y + half * 1.3);
    }
    hatch([p(0.45, neck + 3), p(1, neck + 3), p(1.12, foot - half * 5), p(0.5, foot - half * 5)], d - 0.08, 82, half > 10 ? 3 : 3.6, 0.7);
    // Base and plinth.
    block(1.35, foot - half * 5, foot - half * 4.2);
    block(1.55, foot - half * 4.2, foot - half * 3.4);
    block(1.9, foot - half * 3.4, foot);
    edge([p(-1.4, foot - half * 2.8), p(1.4, foot - half * 2.8), p(1.4, foot - half * 0.6), p(-1.4, foot - half * 0.6), p(-1.4, foot - half * 2.8)], d - 0.6, 0.8);
    // Capital: two rows of leaves under a molded abacus.
    block(1.25, neck, neck + half * 0.6, 0.2);
    for (const [u, tip, y, w, lift] of [
      [-0.45, -1.5, 1.2, 0.5, 0.5],
      [0.45, 1.5, 1.2, 0.5, 0.52],
      [0, 0, 0.9, 0.55, 0.54],
      [-0.6, -1.9, 2.4, 0.55, 0.6],
      [0.6, 1.9, 2.4, 0.55, 0.62],
      [0, 0.05, 2.1, 0.7, 0.66],
    ] as const) {
      blade({ from: p(u, neck), to: p(tip, cap + y * half), bend: -tip * half * 0.14, half: w * half, depth: d - lift, gap: 2.4 });
    }
    block(1.9, cap + half * 0.3, cap + half * 0.95, 0.5);
    block(2.3, cap - half * 0.45, cap + half * 0.3, 0.55);
    // Bracket in the spandrel: a curved strut, rings and a scroll.
    if (half < 9) return;
    const reach = half * 5.6;
    const root: Point = [x - side * half, cap + reach * 1.05];
    const head: Point = [x - side * (half + reach), cap];
    const knee: Point = [x - side * half * 1.6, cap + half];
    const brace = curve(root, knee, head, 20);
    const under = curve([root[0], root[1] + half * 1.3], [knee[0] - side * half * 0.9, knee[1] + half * 0.9], [head[0] - side * half * 1.1, cap], 20);
    quad([x - side * half, cap - half * 0.7], [head[0] - side * half * 1.1, cap - half * 0.7], [head[0] - side * half * 1.1, cap], [x - side * half, cap], d - 0.16, 1);
    hatch([[x - side * half, cap - half * 0.3], [head[0] - side * half * 1.1, cap - half * 0.3], [head[0] - side * half * 1.1, cap], [x - side * half, cap]], d - 0.17, 90, 2.6, 0.75);
    cover(brace, under, d - 0.1);
    edge(brace, d - 0.15, 1.1);
    edge(under, d - 0.15, 1.1);
    for (const t of [0.22, 0.4]) ink(under.map((q, i) => mix(q, brace[i], t)), d - 0.17, 0.5, 0.8, "hatch");
    for (let k = 1; k <= 7; k++) {
      const p = brace[20 - k * 2 - 2];
      if (p[1] < cap + half * 0.4) continue;
      ink([[p[0], cap], p], d - 0.11, 0.6, 0.8);
    }
    const ring: Point = [x - side * half * 1.85, cap + half * 0.85];
    for (const r of [0.6, 0.27]) ink(arc(ring[0], ring[1], r * half, r * half, 0, Math.PI * 2, 12), d - 0.12, 0.7, 0.85);
  };
  for (const side of [-1, 1]) {
    column(side, RIBS[0], 15, 846);
    column(side, RIBS[1], 11, 724);
    column(side, RIBS[2], 8, 640);
  }

  /* ---------------- crossed tie rods with turnbuckles in the near bays */
  for (const side of [-1, 1]) {
    // Each rod runs from a column capital up to the neighboring rib.
    const foot = (k: number) => onRib(RIBS[k], side, RIBS[k].thick);
    for (const [from, to] of [
      [foot(0), onRib(RIBS[1], side * 0.66)],
      [foot(1), onRib(RIBS[0], side * 0.7, RIBS[0].thick)],
    ] as const) {
      ink([from, to], 9.6, 0.8, 0.85);
      const a = mix(from, to, 0.34);
      const b = mix(from, to, 0.42);
      for (const dx of [-2.5, 2.5]) ink([[a[0] + dx, a[1]], [b[0] + dx, b[1]]], 9.5, 0.7, 0.85);
    }
  }

  /* ---------------- deep shade behind the planting */
  for (const side of [-1, 1]) {
    const x = (v: number) => (side < 0 ? v : WIDTH - v);
    const under: Point[] = [[x(0), 694], [x(284), 634], [x(290), 690], [x(236), 800], [x(0), 822]];
    hatch(under, 14, side < 0 ? 62 : 118, 3.4, 0.8);
    hatch([[x(0), 700], [x(260), 650], [x(190), 790], [x(0), 822]], 13.9, side < 0 ? 118 : 62, 3.6, 0.75, "shade");
    hatch([[x(0), 520], [x(250), 556], [x(280), 622], [x(0), 690]], 14.5, 90, 4.2, 0.55);
    hatch([[x(0), 590], [x(200), 596], [x(230), 634], [x(0), 690]], 14.4, side < 0 ? 45 : 135, 4, 0.55, "shade");
  }

  /* ---------------- benches with pots, along both sides */
  const bench = (side: number) => {
    const x = (v: number) => (side < 0 ? v : WIDTH - v);
    const P = (v: number, y: number): Point => [x(v), y];
    const d = 6.4;
    // Slatted top: front edge near the bottom corner, running back toward the middle.
    const frontNear = P(-20, 676);
    const frontFar = P(284, 622);
    const backFar = P(292, 604);
    const backNear = P(-20, 636);
    quad(backNear, backFar, frontFar, frontNear, d);
    for (const t of [0.3, 0.58, 0.82]) ink([mix(backNear, frontNear, t), mix(backFar, frontFar, t)], d - 0.02, 0.6, 0.8);
    hatch([backNear, backFar, mix(backFar, frontFar, 0.45), mix(backNear, frontNear, 0.45)], d - 0.02, side < 0 ? -12 : 12, 2.6, 0.6);
    const lipNear = P(-20, 692);
    const lipFar = P(284, 632);
    quad(frontNear, frontFar, lipFar, lipNear, d - 0.03);
    hatch([frontNear, frontFar, lipFar, lipNear], d - 0.05, side < 0 ? 72 : 108, 2.6, 0.75);
    for (const [v, w, top, foot] of [[96, 10, 668, 790], [262, 7, 636, 702]] as const) {
      quad(P(v, top), P(v + w, top - 2), P(v + w, foot - 2), P(v, foot), d + 0.05);
      hatch([P(v + w * 0.45, top), P(v + w, top - 2), P(v + w, foot - 2), P(v + w * 0.45, foot)], d + 0.03, 90, 1.8, 0.8);
      const reach = w * 3.6;
      for (const dir of [-1, 1]) edge(curve(P(v + w / 2, top + reach * 1.5), P(v + w / 2 + dir * 3, top + 14), P(v + w / 2 + dir * reach, top + 6 - dir * 6), 10), d + 0.02, 0.9);
    }
    // Low shelf.
    quad(P(-20, 752), P(268, 686), P(268, 693), P(-20, 764), d + 0.2);
    hatch([P(-20, 752), P(268, 686), P(268, 693), P(-20, 764)], d + 0.18, 90, 2.2, 0.75);
    // Deep shade under the top.
    hatch([P(-20, 694), P(282, 634), P(266, 668), P(-20, 726)], d + 0.4, side < 0 ? 58 : 122, 3, 0.7);
    hatch([P(-20, 694), P(200, 650), P(-20, 712)], d + 0.38, side < 0 ? 122 : 58, 3.4, 0.7, "shade");
  };
  bench(-1);
  bench(1);

  /* ---------------- planting: left side */
  // Behind the bench: a tall palm, then ferns and pots on top.
  frond([96, 520], [70, 330], [-24, 268], 62, 10, 7.6);
  frond([98, 522], [126, 296], [236, 272], 58, 10, 7.5);
  frond([94, 520], [60, 400], [-30, 430], 54, 9, 7.4);
  frond([102, 524], [180, 402], [250, 446], 50, 9, 7.3);
  frond([98, 518], [92, 370], [128, 282], 44, 8, 7.7);
  for (let k = 0; k < 5; k++) ink([[88 + k * 5, 640], [92 + k * 3.4, 515]], 7.7, 0.8, 0.85, k % 4 ? "detail" : "outline");
  pot(98, 662, 74, 66, 6.0);
  vine(248, 634, 250, 12, 17, 9.8);
  pot(206, 644, 50, 46, 5.9);
  for (const [dx, dy, s] of [[-62, -40, -1], [-42, -74, -1], [-8, -92, 1], [34, -74, 1], [56, -34, 1]] as const) {
    frond([206, 600], [206 + dx * 0.45, 600 + dy * 1.15], [206 + dx * 1.05, 600 + dy * 0.62 + Math.abs(dx) * 0.2], 15, 7, 5.7 - dy * 0.001 + s * 0.01, true);
  }
  pot(262, 624, 32, 30, 6.1);
  for (const [tx, ty] of [[244, 560], [268, 548], [288, 566], [254, 578], [282, 586]] as const) {
    stalked([262, 596], [lerp(262, tx, 0.45), lerp(596, ty, 0.6)], [tx, ty], 7, 6.0 - tx * 0.0002);
  }
  // Big leaves of the lower left corner.
  const LEFT: Point = [52, 760];
  stalked(LEFT, [56, 604], [-6, 452], 56, 5.0, 0, true);
  stalked(LEFT, [96, 636], [176, 500], 50, 4.8, 3);
  stalked(LEFT, [36, 690], [-40, 640], 34, 4.6);
  stalked(LEFT, [110, 696], [258, 640], 50, 4.4, 4, true);
  stalked(LEFT, [66, 724], [4, 622], 46, 4.2);
  pot(58, 818, 116, 90, 4.1);
  // Ferns and small pots along the floor.
  for (const [tx, ty] of [[130, 724], [168, 690], [222, 688], [272, 712], [292, 760], [126, 772]] as const) {
    frond([206, 772], [lerp(206, tx, 0.4), ty - 34], [tx, ty], 17, 7, 4.0 - ty * 0.0001, true);
  }
  pot(206, 814, 72, 58, 3.8);
  pot(318, 792, 48, 44, 4.3);
  for (const [tx, ty, h] of [[286, 718, 10], [318, 694, 11], [352, 716, 10], [300, 742, 9], [342, 742, 9]] as const) {
    stalked([318, 750], [lerp(318, tx, 0.4), lerp(750, ty, 0.55)], [tx, ty], h, 4.25 - ty * 0.0001);
  }

  /* ---------------- planting: deep shade leaves and the shadows under the pots */
  for (const side of [-1, 1]) {
    const x = (v: number) => (side < 0 ? v : WIDTH - v);
    for (const [fx, fy, tx, ty, h] of [
      [40, 790, -20, 530, 40],
      [70, 800, 186, 590, 34],
      [60, 810, 232, 700, 32],
      [20, 812, 120, 560, 30],
    ] as const) {
      blade({ from: [x(fx), fy], to: [x(tx), ty], bend: side * 18, half: h, depth: 5.4 - h * 0.001, gap: 2.6, dark: true });
    }
  }
  for (const [x, y, w] of [[58, 818, 92], [206, 814, 66], [318, 792, 46], [1148, 814, 66], [1294, 818, 92]] as const) {
    for (let k = -2; k <= 2; k++) ink([[x - w * 0.3 + k * 4, y + k * 3], [x + w * (1 - Math.abs(k) * 0.16), y + k * 3]], 12, 0.6, 0.8, "hatch");
  }

  /* ---------------- planting: right side, a banana and a split-leaf plant */
  const RIGHT: Point = [1256, 640];
  for (const [fx, fy, tx, ty, h, d] of [
    [1252, 500, 1190, 300, 40, 7.6],
    [1274, 488, 1372, 316, 46, 7.5],
    [1236, 540, 1108, 420, 36, 7.4],
    [1280, 548, 1384, 470, 40, 7.2],
    [1252, 572, 1188, 440, 34, 7.0],
  ] as const) {
    stalked(RIGHT, [fx, fy], [tx, ty], h, d);
  }
  pot(1256, 662, 76, 68, 6.0);
  vine(1103, 634, 214, 12, 18, 9.8);
  pot(1140, 644, 52, 46, 5.9);
  for (const [tx, ty] of [[1078, 578], [1096, 530], [1134, 508], [1176, 526], [1204, 580], [1148, 556]] as const) {
    stalked([1140, 600], [lerp(1140, tx, 0.4), lerp(600, ty, 0.65)], [tx, ty], 11, 5.8 - (600 - ty) * 0.001);
  }
  const CORNER: Point = [1300, 762];
  stalked(CORNER, [1300, 606], [1352, 440], 56, 5.0, 4, true);
  stalked(CORNER, [1256, 634], [1164, 500], 52, 4.8, 4);
  stalked(CORNER, [1306, 690], [1388, 628], 36, 4.6, 0, true);
  stalked(CORNER, [1238, 692], [1088, 648], 52, 4.4, 4, true);
  stalked(CORNER, [1282, 726], [1330, 620], 36, 4.2, 3);
  pot(1294, 818, 112, 90, 4.1);
  for (const [tx, ty] of [[1222, 716], [1184, 690], [1122, 700], [1076, 730], [1064, 776], [1226, 766]] as const) {
    frond([1148, 778], [lerp(1148, tx, 0.4), ty - 36], [tx, ty], 17, 7, 4.0 - ty * 0.0001, true);
  }
  pot(1148, 814, 70, 56, 3.8);

  /* ---------------- watering can on the path */
  {
    const d = 4.5;
    const x = 944;
    const y = 776;
    const P = (dx: number, dy: number): Point => [x + dx, y + dy];
    const lid = arc(x, y - 66, 34, 8, 0, Math.PI * 2, 24);
    cover(arc(x, y - 66, 34, 8, Math.PI, 0), arc(x, y - 4, 36, 10, Math.PI, 0), d);
    cover(arc(x, y - 66, 34, 8, Math.PI, Math.PI * 2), arc(x, y - 66, 34, 8, Math.PI, 0), d - 0.01);
    edge(lid, d - 0.05, 1.2);
    edge([P(-34, -66), P(-36, -4)], d - 0.05, 1.3);
    edge([P(34, -66), P(36, -4)], d - 0.05, 1.3);
    edge(arc(x, y - 4, 36, 10, Math.PI, 0), d - 0.05, 1.3);
    for (const dy of [-58, -52, -14]) ink(arc(x, y + dy, 35, 9, Math.PI, 0), d - 0.06, 0.8, 0.85);
    hatch(arc(x + 8, y - 66, 20, 5, 0, Math.PI * 2, 16), d - 0.06, 10, 1.8, 0.85);
    for (let u = 0.06; u < 0.98; u += u < 0.42 ? 0.14 : 0.038) {
      const c = Math.cos(Math.PI * (1 - u));
      const s = Math.sin(Math.PI * (1 - u));
      ink([P(c * 34, -44 + s * 9), P(c * 35, u < 0.42 ? -28 + s * 9 : -18 + s * 9)], d - 0.07, 0.45, 0.75, "hatch");
    }
    // Spout with its rose, and the two handles.
    const top = curve(P(-33, -30), P(-62, -44), P(-84, -76), 10);
    const low = curve(P(-35, -14), P(-68, -36), P(-77, -71), 10);
    cover(top, low, d - 0.1);
    edge(top, d - 0.15, 1.2);
    edge(low, d - 0.15, 1.2);
    quad(P(-92, -80), P(-84, -87), P(-69, -69), P(-77, -63), d - 0.2, 1.2);
    hatch([P(-84, -76), P(-71, -68), P(-77, -63), P(-90, -78)], d - 0.22, 40, 1.8, 0.85);
    edge(curve(P(-22, -72), P(4, -124), P(28, -72), 14), d - 0.1, 1.2);
    edge(curve(P(-14, -72), P(4, -111), P(20, -72), 14), d - 0.1, 1);
    edge(curve(P(34, -58), P(72, -50), P(36, -16), 14), d - 0.1, 1.2);
    edge(curve(P(34, -50), P(60, -44), P(35, -24), 14), d - 0.1, 1);
    for (let k = 0; k < 7; k++) ink([P(-30 + k * 3, 6 + k * 1.2), P(52 + k * 2, 6 + k * 1.2)], 30, 0.5, 0.65, "hatch");
  }

  /* ---------------- basin with water, left of the path's middle */
  {
    const x = 490;
    const y = 716;
    const d = 5.2;
    const oval = (rx: number, ry: number, dy: number, from = 0, to = Math.PI * 2) => arc(x, y + dy, rx, ry, from, to, 36);
    cover(oval(112, 30, 0, Math.PI, 0), oval(100, 27, 44, Math.PI, 0), d);
    cover(oval(112, 30, 0, Math.PI, Math.PI * 2), oval(112, 30, 0, Math.PI, 0), d - 0.01);
    edge(oval(112, 30, 0), d - 0.05, 1.4);
    edge(oval(94, 22, 1), d - 0.05, 1.1);
    edge(oval(112, 30, 8, Math.PI, 0), d - 0.05, 1.1);
    edge(oval(102, 27, 38, Math.PI, 0), d - 0.05, 0.9);
    edge(oval(106, 29, 46, Math.PI, 0), d - 0.05, 1.4);
    edge([[x - 112, y], [x - 106, y + 46]], d - 0.05, 1.3);
    edge([[x + 112, y], [x + 106, y + 46]], d - 0.05, 1.3);
    // Carved flutes, closing up on the shaded side.
    for (let k = 1; k < 18; k++) {
      const a = Math.PI * (1 - k / 18);
      const p = (dy: number, rx: number): Point => [x + Math.cos(a) * rx, y + dy + Math.sin(a) * 28];
      ink([p(13, 109), p(34, 103)], d - 0.06, 0.8, 0.85);
      for (let j = 1; j < (k < 8 ? 2 : k < 13 ? 4 : 6); j++) {
        const b = a - j * 0.022;
        ink([[x + Math.cos(b) * 108, y + 15 + Math.sin(b) * 28], [x + Math.cos(b) * 103, y + 32 + Math.sin(b) * 28]], d - 0.07, 0.45, 0.7, "hatch");
      }
    }
    // Water: flat strokes dark under the near-side lip, rings around the drop.
    for (let row = -18; row <= 18; row += 3.8) {
      const w = 92 * Math.sqrt(1 - (row / 21) ** 2);
      const from = x - w + rnd.range(0, 8);
      const dark = row < -4;
      ink([[from, y + 1 + row], [from + w * (dark ? 1.7 : rnd.range(0.2, 0.5)), y + 1 + row]], d - 0.08, 0.5, 0.7, "hatch");
      if (!dark) ink([[x + w * rnd.range(0.4, 0.6), y + 1 + row], [x + w - 4, y + 1 + row]], d - 0.08, 0.5, 0.7, "hatch");
    }
    ink(arc(x + 6, y + 4, 24, 6, 0, Math.PI * 2, 24), d - 0.09, 0.7, 0.85);
    // Two lily pads.
    for (const [px, py, r] of [[-48, 6, 20], [46, 10, 15]] as const) {
      const pad = arc(x + px, y + py, r, r * 0.34, 0.5, Math.PI * 2, 20);
      const shape: Point[] = [[x + px, y + py], ...pad, [x + px, y + py]];
      cover(shape.map((): Point => [x + px, y + py]), shape, d - 0.1);
      edge(shape, d - 0.12, 0.9);
      hatch(shape, d - 0.11, 20, 2.4, 0.6);
    }
    for (let k = 0; k < 9; k++) ink([[x - 96 + k * 9, y + 76 + k * 1.6], [x + 130 - k * 4, y + 76 + k * 1.6]], 30, 0.5, 0.6, "hatch");
  }

  /* ---------------- hanging baskets under the second ribs */
  for (const [x, y, size] of [[212, 118, 1], [1150, 126, 0.92]] as const) {
    const d = 8;
    const w = 27 * size;
    const bowl = arc(x, y, w, w * 0.85, Math.PI, 0, 16);
    const lip = arc(x, y, w, w * 0.2, Math.PI, 0, 16);
    for (const [dx, dy] of [[1, 12], [2, 26], [-1, 30], [-2, 15]] as const) {
      const tip: Point = [x + dx * w * 0.62, y + dy * 0.9 * size + 14];
      blade({ from: [x + dx * w * 0.3, y - 2], to: tip, bend: -dx * 6, half: 6.5 * size, depth: d + 0.3 });
    }
    cover(lip, bowl, d);
    edge(lip, d - 0.05);
    edge(bowl, d - 0.05);
    hatch([...arc(x, y, w, w * 0.85, Math.PI / 2, 0, 8), ...arc(x, y, w, w * 0.2, 0, Math.PI / 2, 8)], d - 0.07, 72, 2.2, 0.8);
    for (const u of [-0.55, 0, 0.55]) ink(curve([x + u * w, y + w * 0.16], [x + u * w * 0.95, y + w * 0.5], [x + u * w * 0.35, y + w * 0.82], 8), d - 0.07, 0.6, 0.8);
    for (const dx of [-w, w, 4]) ink([[x + dx * 0.96, y], [x, y - 58 * size]], d - 0.08, 0.6, 0.8);
    ink([[x, y - 58 * size], [x, 0]], d - 0.08, 0.7, 0.8);
    for (const [dx, dy] of [[-30, -18], [-14, -30], [8, -32], [28, -20]] as const) {
      blade({ from: [x + dx * 0.25, y - 1], to: [x + dx * size, y + dy * size], bend: dx * 0.12, half: 7 * size, depth: d - 0.2 - Math.abs(dx) * 0.001 });
    }
  }

  /* ---------------- the watering system, in blue */
  const main = RIBS[2];
  const PIPE = 8.6;
  const run = (points: readonly Point[], width = 1.4, depth = PIPE) =>
    engine.line(points.map((p) => at(p, depth)), { group: "accent", role: "accent", width, opacity: 0.95, keep: true });
  const leftX = CX - main.half + main.thick + 7;
  const rightX = CX + main.half - main.thick - 7;
  // One line: up the left column, over the arch and down the right one.
  for (const [wall, width] of [[0, 1.4], [2.6, 0.9]] as const) {
    const over = Array.from({ length: 49 }, (_, i) => onRib(main, (i / 24 - 1) * 0.94, main.thick + 4 + wall));
    run(
      [
        [leftX + wall, 612],
        [leftX + wall, main.spring - 2 + wall],
        ...over,
        [rightX - wall, main.spring - 2 + wall],
        [rightX - wall, 612],
      ],
      width,
    );
  }
  const drop = (x: number, y: number, size: number, depth: number) =>
    run([[x, y], [x - size * 0.75, y + size * 1.3], [x - size * 0.5, y + size * 2], [x + size * 0.5, y + size * 2], [x + size * 0.75, y + size * 1.3], [x, y]], 1, depth);
  for (const s of [-0.62, -0.4, 0.4, 0.62]) {
    const p = onRib(main, s, main.thick + 4);
    run([p, [p[0], p[1] + 24]], 1);
    run([[p[0] - 4, p[1] + 24], [p[0] + 4, p[1] + 24]], 1.4);
    drop(p[0], p[1] + 31, 3, PIPE);
    drop(p[0], p[1] + 47, 2.4, PIPE);
  }
  // Branch lines over the plants, each with drip tubes.
  for (const side of [-1, 1]) {
    const from = side < 0 ? leftX : rightX;
    const to = side < 0 ? 28 : WIDTH - 28;
    const y = side < 0 ? 452 : 366;
    run([[from, y], ...curve([from + side * 60, y + 5], [(from + to) / 2, y + 16], [to, y - 6], 16)], 1.2, 4.15);
    for (const [t, len] of [[0.16, 44], [0.38, 64], [0.6, 38], [0.82, 58]] as const) {
      const x = lerp(from, to, t);
      const top = y + 9;
      run(curve([x, top], [x + side * 5, top + len * 0.5], [x, top + len], 10), 0.9, 4.15);
      drop(x, top + len + 5, 3.2, 4.15);
      drop(x, top + len + 22, 2.4, 4.15);
    }
  }
  // Valve wheel and clips on the risers.
  for (const x of [leftX, rightX]) {
    const wheel: Point = [x, 540];
    run(arc(wheel[0], wheel[1], 10, 10, 0, Math.PI * 2, 20), 1.3, PIPE - 0.2);
    for (let k = 0; k < 3; k++) run([move(wheel, (k * Math.PI) / 3, -10), move(wheel, (k * Math.PI) / 3, 10)], 0.9, PIPE - 0.2);
    for (const y of [318, 444, 570]) ink([[x - 7, y], [x + 7, y]], PIPE - 0.1, 1.4, 0.9, "outline");
  }

  return engine.build();
}
