import { add3, cross3, dot3, lerp3, norm3, scale3, sub3, EngravingEngine, type EngravingGroupName, type EngravingRole, type EngravingScene, type Vec3 } from "../../src/lib/hatch";
import { createRandom } from "../../src/lib/random";
import { EYE, SUN, ramp, darkness, gapFor, beam } from "./shared";

const WIDTH = 1400;
const HEIGHT = 520;
const TAU = Math.PI * 2;
/** Turn of the machine away from the picture plane, so its right end runs back into the hall. */
const YAW = (14 * Math.PI) / 180;
const ALONG: Vec3 = [Math.cos(YAW), 0, -Math.sin(YAW)];
const NEAR: Vec3 = [Math.sin(YAW), 0, Math.cos(YAW)];
const UP: Vec3 = [0, 1, 0];

/** Machine coordinates: `s` along the machine, `h` above the floor, `w` toward the viewer. */
const P = (s: number, h: number, w: number): Vec3 => [ALONG[0] * s + NEAR[0] * w, h, -30 + ALONG[2] * s + NEAR[2] * w];

/** Profile point of the machine, `[s, h]`. */
type Profile = readonly [s: number, h: number];

interface Circle {
  readonly s: number;
  readonly h: number;
  readonly r: number;
  /** Travel of the web around this roll: `1` counterclockwise (under), `-1` clockwise (over). */
  readonly turn: 1 | -1;
}

interface Roll {
  readonly s: number;
  readonly h: number;
  readonly r: number;
  readonly w0: number;
  readonly w1: number;
  /** End decoration of the near face. */
  readonly face: "wheel" | "disk" | "paper";
  readonly spokes?: number;
}

/** A long paper machine in an old iron hall, with the sheet running through it in blue. */
export function buildPaperMillScene(): EngravingScene {
  const engine = new EngravingEngine({
    id: "paper-mill",
    width: WIDTH,
    height: HEIGHT,
    eye: EYE,
    focal: 1400,
    centerX: 722,
    horizonY: 232,
    sun: SUN,
    seed: "hantui-paper-mill",
    // The hall dissolves upward, deepest under the headline, and the sides run out into the page.
    fade: (x, y) => {
      const middle = ramp(1 - Math.abs(x - 700) / 520);
      return Math.min(ramp(x / 62), ramp((WIDTH - x) / 70), ramp((HEIGHT - y) / 22), ramp((y - 4 - middle * 92) / 74));
    },
  });
  const rnd = createRandom("paper-mill-scene");

  const line = (points: readonly Vec3[], group: EngravingGroupName, width: number, opacity: number, role: EngravingRole = "detail") =>
    engine.line(points, { group, role, width, opacity });
  const outline = (points: readonly Vec3[], width = 1.15) => line(points, "near", width, 0.92, "outline");

  /** Arc in a plane parallel to the machine side, angles in radians, counterclockwise from `+s`. */
  const arc = (s: number, h: number, w: number, r: number, a0 = 0, a1 = TAU): Vec3[] => {
    const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) * (r > 0.2 ? 2.8 : 1.3)), Math.ceil((Math.abs(a1 - a0) * r) / 0.24));
    return Array.from({ length: n + 1 }, (_, k) => {
      const a = a0 + ((a1 - a0) * k) / n;
      return P(s + Math.cos(a) * r, h + Math.sin(a) * r, w);
    });
  };

  /** Flat strokes over a polygon facing the viewer, given in profile coordinates. */
  const wash = (points: readonly Profile[], w: number, angle: number, spacing: number, opacity = 0.7) =>
    engine.plane(
      points.map(([s, h]) => P(s, h, w)),
      { group: "near", angle, spacing, opacity, width: 0.45 },
    );

  /**
   * A flat face of a casting: it hides what is behind, carries its own strokes by the light and
   * draws each edge once. `open` leaves out the edge it shares with a face drawn before it.
   */
  const face = (quad: readonly [Vec3, Vec3, Vec3, Vec3], inside: Vec3, bias: number, group: EngravingGroupName, open = false, bare = false) => {
    const [a, b, c, d] = quad;
    engine.surface((u, v) => lerp3(lerp3(a, b, u), lerp3(d, c, u), v), { group, inside, hatch: false });
    const center = scale3(add3(a, c), 0.5);
    let n = norm3(cross3(sub3(b, a), sub3(d, a)));
    if (dot3(n, sub3(center, inside)) < 0) n = scale3(n, -1);
    if (dot3(n, sub3(EYE, a)) <= 0) return;
    line(open ? [a, b, c, d] : [a, b, c, d, a], group, 0.95, 0.92, "outline");
    if (bare) return;
    const tone = ramp(darkness(n) + bias);
    const from = engine.project(a);
    const to = engine.project(Math.hypot(...sub3(b, a)) > 1.6 * Math.hypot(...sub3(d, a)) ? d : b);
    if (!from || !to) return;
    const angle = (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI + 4;
    engine.plane(quad, { group, angle, spacing: gapFor(tone) * 1.3, width: 0.5, opacity: 0.55 + tone * 0.4 });
    if (tone > 0.68) engine.plane(quad, { group, angle: angle + 40, spacing: gapFor(tone) * 1.6, width: 0.45, opacity: 0.7, role: "shade" });
  };

  /** A block in machine coordinates: front, top and whichever end faces the viewer. */
  const block = (s0: number, s1: number, h0: number, h1: number, w0: number, w1: number, bias = 0, group: EngravingGroupName = "near") => {
    const inside = P((s0 + s1) / 2, (h0 + h1) / 2, (w0 + w1) / 2);
    face([P(s0, h0, w1), P(s1, h0, w1), P(s1, h1, w1), P(s0, h1, w1)], inside, bias, group);
    face([P(s0, h1, w1), P(s0, h1, w0), P(s1, h1, w0), P(s1, h1, w1)], inside, bias, group, true);
    const end = dot3(ALONG, sub3(EYE, inside)) > 0 ? s1 : s0;
    face([P(end, h1, w1), P(end, h1, w0), P(end, h0, w0), P(end, h0, w1)], inside, bias, group, true);
  };
  const bolt = (s: number, h: number, w: number, r = 0.055) => {
    line(arc(s, h, w, r), "near", 0.8, 0.9);
    line([P(s - r * 0.4, h - r * 0.4, w), P(s + r * 0.4, h - r * 0.1, w)], "near", 0.8, 0.8);
  };

  /* ---------------- round things: rolls and cylinders lying across the machine */
  const roll = ({ s, h, r, w0, w1, face, spokes = 6 }: Roll) => {
    const at = (a: number, w: number, rr = r): Vec3 => P(s + Math.cos(a) * rr, h + Math.sin(a) * rr, w);
    const normal = (a: number): Vec3 => add3(scale3(ALONG, Math.cos(a)), scale3(UP, Math.sin(a)));
    const shown = (a: number) => dot3(normal(a), norm3(sub3(EYE, at(a, (w0 + w1) / 2)))) > 0.02;
    const group = "near";
    engine.surface((u, v) => at(u * TAU, w0 + (w1 - w0) * v), { group, inside: P(s, h, (w0 + w1) / 2), hatch: false, nu: 40 });
    engine.surface((u, v) => at(u * TAU, w1, r * v), { group, inside: P(s, h, w1 - 1), hatch: false, nu: 32 });

    /* The shell: rings follow the curve and crowd toward the shaded underside. */
    const front = engine.project(P(s, h, w1));
    const back = engine.project(P(s, h, w0));
    if (!front || !back) return;
    const across = Math.abs(front[0] - back[0]);
    const rings = Math.floor(across / 3.7);
    for (let i = 1; i < rings; i++) {
      const w = w0 + ((w1 - w0) * (i + rnd.range(-0.15, 0.15))) / rings;
      const threshold = [0.16, 0.66, 0.4, 0.82, 0.28, 0.74, 0.52, 0.9][i % 8];
      let run: Vec3[] = [];
      const flush = () => {
        if (run.length > 1) line(run, group, 0.5, 0.75, "hatch");
        run = [];
      };
      for (let k = 0; k <= 40; k++) {
        const a = (k / 40) * TAU;
        if (shown(a) && darkness(normal(a)) > threshold) run.push(at(a, w));
        else flush();
      }
      flush();
    }
    // Lengthwise strokes: a few on the flank, a dense dark band underneath.
    const steps = Math.ceil((r * TAU) / 0.13);
    for (let k = 0; k < steps; k++) {
      const a = (k / steps) * TAU;
      if (!shown(a)) continue;
      const tone = darkness(normal(a));
      if (tone > 0.68 && across > 3) line([at(a, w0), at(a, w1 - rnd.range(0, 0.15))], group, 0.45, 0.62, "shade");
      else if (k % 8 === 0 && tone > 0.3) line([at(a, w0), at(a, w0 + (w1 - w0) * rnd.range(0.35, 0.8))], group, 0.45, 0.55, "hatch");
    }
    // The two silhouette lines of the shell and both rims.
    const view = sub3(EYE, P(s, h, (w0 + w1) / 2));
    const turn = Math.atan2(dot3(view, UP), dot3(view, ALONG));
    for (const side of [-1, 1]) line([at(turn + (side * Math.PI) / 2, w0), at(turn + (side * Math.PI) / 2, w1)], group, 1.2, 0.9, "outline");
    line(arc(s, h, w0, r), group, 1.1, 0.9, "outline");
    line(arc(s, h, w1, r), group, 1.3, 0.95, "outline");

    /* The near face. */
    const f = w1 + 0.01;
    const ink = 0.85;
    if (face === "paper") {
      // Winding rings, open on the lit side and crowded lower right.
      for (let rr = r * 0.3, i = 0; rr < r - 0.05; rr += 0.17, i++) {
        const lit = Math.PI * (0.62 + rnd.range(-0.2, 0.25));
        line(arc(s, h, f, rr, lit + 0.5 + (i % 3) * 0.3, lit + TAU - 0.5 - (i % 2) * 0.6), group, 0.45, 0.6, "hatch");
        if (i % 2 === 0) line(arc(s, h, f, rr + 0.04, -1.5 + rnd.range(-0.3, 0.3), 0.3 + rnd.range(-0.3, 0.3)), group, 0.45, 0.7, "shade");
      }
      for (const rr of [r * 0.27, r * 0.19, r * 0.08]) line(arc(s, h, f, rr), group, ink, 0.9, "outline");
      line(arc(s, h, f, r * 0.23, -2, 0.6), group, 1.4, 0.8);
      return;
    }
    line(arc(s, h, f, r * 0.9), group, 0.7, 0.8);
    // Turned rim: short strokes across the lower right of the flange.
    for (let rr = r * 0.915; rr < r * 0.99; rr += 0.062) line(arc(s, h, f, rr, -2.1, 0.55), group, 0.45, 0.65, "hatch");
    if (face === "disk") {
      for (let rr = r * 0.34, i = 0; rr < r * 0.88; rr += r * 0.2, i++) line(arc(s, h, f, rr, -2.3 + (i % 2) * 0.35, 0.7 - (i % 3) * 0.25), group, 0.45, 0.7, "hatch");
      line(arc(s, h, f, r * 0.32), group, ink, 0.9, "outline");
      line(arc(s, h, f, r * 0.14), group, ink, 0.9, "outline");
      line(arc(s, h, f, r * 0.23, -2.2, 0.6), group, 0.9, 0.75);
      for (let k = 0; k < 4; k++) bolt(s + Math.cos((k + 0.5) * 1.571) * r * 0.23, h + Math.sin((k + 0.5) * 1.571) * r * 0.23, f, r * 0.04);
      return;
    }
    // Spoked gear wheel standing proud of the head.
    for (const rr of [0.81, 0.855]) line(arc(s, h, f, r * rr, -2, 0.45), group, 0.5, 0.75, "shade");
    const g = w1 + 0.16;
    const teeth = Math.round((r * 0.74 * TAU) / 0.25);
    line(
      Array.from({ length: teeth * 4 + 1 }, (_, k) => at((k / (teeth * 4)) * TAU, g, r * (k % 4 < 2 ? 0.76 : 0.69))),
      group,
      0.8,
      0.9,
      "outline",
    );
    line(arc(s, h, g, r * 0.55), group, 0.95, 0.92, "outline");
    for (let k = 0; k < spokes; k++) {
      const a = (k / spokes) * TAU + 0.35;
      for (const side of [-1, 1]) line([at(a + side * 0.34, g, r * 0.21), at(a + side * 0.085, g, r * 0.55)], group, 0.85, 0.9, "outline");
      // Shadow inside each window between two spokes.
      const mid = a + TAU / spokes / 2;
      const deep = ramp(0.55 + 0.45 * Math.cos(mid + 0.8));
      for (let rr = r * 0.53; rr > r * (0.52 - 0.22 * deep); rr -= 0.085) {
        const span = (TAU / spokes / 2 - 0.13) * ramp(0.45 + (rr / r - 0.25) * 1.9);
        line(arc(s, h, f, rr, mid - span, mid + span), group, 0.5, 0.45 + deep * 0.4, deep > 0.6 ? "shade" : "hatch");
      }
    }
    for (const rr of [r * 0.22, r * 0.13]) line(arc(s, h, g, rr), group, ink, 0.92, "outline");
    line(arc(s, h, g, r * 0.175, -2.2, 0.7), group, 1.1, 0.75);
    bolt(s, h, g, r * 0.05);
  };

  /** A bearing housing with its cap and two bolts, carrying a journal on the near side. */
  const bearing = (s: number, h: number, w: number, k = 1) => {
    block(s - 0.3 * k, s + 0.3 * k, h - 0.3 * k, h - 0.02, w - 0.2, w, 0.12);
    const dome = arc(s, h - 0.02, w + 0.01, 0.24 * k, 0, Math.PI);
    outline(dome, 0.95);
    for (const rr of [0.18, 0.14]) line(arc(s, h - 0.02, w + 0.01, rr * k, -0.1, 1.9), "near", 0.45, 0.7, "hatch");
    line(arc(s, h - 0.02, w + 0.02, 0.09 * k), "near", 0.9, 0.95, "outline");
    for (const side of [-1, 1]) bolt(s + side * 0.21 * k, h - 0.2 * k, w + 0.02, 0.045);
  };

  /** A cast column of the side frame: splayed foot, waisted shaft, raised panel and scroll brackets. */
  const column = (s: number, h0: number, h1: number, w: number) => {
    block(s - 0.27, s + 0.27, h0, h0 + 0.14, w - 0.3, w + 0.05, 0.1);
    face([P(s - 0.17, h0 + 0.14, w), P(s + 0.17, h0 + 0.14, w), P(s + 0.095, h1 - 0.3, w), P(s - 0.095, h1 - 0.3, w)], P(s, h0, w - 1), 0, "near", false, true);
    for (const x of [0.3, 0.55, 0.76]) line([P(s + 0.17 * x, h0 + 0.42, w + 0.01), P(s + 0.095 * x, h1 - 0.75, w + 0.01)], "near", x > 0.5 ? 0.7 : 0.45, 0.8, "hatch");
    for (const side of [-1, 1]) {
      // Scroll bracket flowing out of the foot.
      const foot: Vec3[] = Array.from({ length: 9 }, (_, i) => {
        const t = i / 8;
        return P(s + side * (0.155 + 0.24 * t * t), h0 + 0.14 + 0.6 * (1 - t) * (1 - t), w);
      });
      outline(foot, 0.85);
      line(arc(s + side * 0.29, h0 + 0.23, w, 0.06), "near", 0.6, 0.85);
    }
    line(arc(s, h1 - 0.66, w + 0.01, 0.065, 0, Math.PI), "near", 0.65, 0.8);
  };

  /* ---------------- dryer section: two tiers of cylinders */
  const DR = 1.06;
  const LOW = 2.12;
  const HIGH = 4.5;
  const lower = [-1.7, 1.05, 3.8, 6.55];
  const upper = [-0.33, 2.42, 5.17, 7.92];

  /* ---------------- wet end, presses and reel */
  const breast: Circle = { s: -11.6, h: 2.25, r: 0.62, turn: -1 };
  const couch: Circle = { s: -7.35, h: 2.1, r: 0.77, turn: -1 };
  const pressA: Circle = { s: -5.9, h: 2.05, r: 0.66, turn: 1 };
  const pressTop: Circle = { s: -4.85, h: 3.25, r: 0.74, turn: -1 };
  const pressLow: Circle = { s: -4.85, h: 1.78, r: 0.7, turn: 1 };
  const guide: Circle = { s: -3.35, h: 2.75, r: 0.24, turn: -1 };
  const calender: Circle = { s: 9.35, h: 3.05, r: 0.34, turn: -1 };
  const reel = { s: 11.55, h: 2.55, r: 1.62 };

  // The wheels sit on the near face; the cylinders reach back across the hall.
  for (const s of upper) roll({ s, h: HIGH, r: DR, w0: -1.7, w1: 1.5, face: "wheel", spokes: 6 });
  for (const s of lower) roll({ s, h: LOW, r: DR, w0: -1.7, w1: 1.5, face: "wheel", spokes: 5 });
  for (const s of upper) {
    column(s, 0.55, HIGH - 0.02, 2.02);
    bearing(s, HIGH, 2.05);
  }
  for (const s of lower) {
    column(s, 0.55, LOW - 0.02, 2.02);
    bearing(s, LOW, 2.05);
  }

  // Bed plate under the dryers: a panelled cast beam on stone feet.
  block(-2.75, 8.75, 0.22, 0.55, 1.5, 2.05, 0.02);
  for (let s = -2.6; s < 8.5; s += 1.37) {
    for (const h of [0.29, 0.48]) line([P(s, h, 2.06), P(s + 1.15, h, 2.06)], "near", 0.6, 0.8);
    for (const e of [s, s + 1.15]) line([P(e, 0.29, 2.06), P(e, 0.48, 2.06)], "near", 0.6, 0.8);
    bolt(s + 1.26, 0.385, 2.07, 0.05);
  }
  for (let s = -2.6; s < 8.6; s += 2.75) block(s, s + 0.55, 0, 0.22, 1.45, 2.1, 0.2);

  // Deep shade in the slot under the bed plate and the other bases.
  for (const [s0, s1, w] of [
    [-2.05, 0.15, 1.6],
    [0.7, 2.9, 1.6],
    [3.45, 5.65, 1.6],
    [6.2, 8.4, 1.6],
    [-11.5, -8.1, 1.4],
  ] as const) {
    for (let h = 0.015; h < 0.2; h += 0.032) line([P(s0, h, w), P(s1, h, w)], "near", 0.8, 0.85, "shade");
  }

  /* ---------------- wire table with headbox */
  roll({ ...breast, w0: -1.5, w1: 1.5, face: "disk" });
  roll({ ...couch, w0: -1.5, w1: 1.5, face: "wheel" });
  for (let s = -10.55; s < -8.3; s += 0.56) roll({ s, h: 2.65, r: 0.22, w0: -1.5, w1: 1.55, face: "disk" });
  block(-11.6, -8.15, 2.14, 2.42, 1.55, 1.78, 0.05);
  for (let s = -11.35; s < -8.3; s += 0.56) bolt(s, 2.28, 1.8, 0.035);
  for (const s of [-10.2, -8.9]) {
    column(s, 0.34, 2.16, 1.82);
    // Suction boxes hang between the legs.
    block(s - 0.3, s + 0.3, 1.55, 1.95, -0.6, 1.2, 0.2);
  }
  block(-11.6, -8.0, 0.12, 0.34, 1.35, 1.9, 0.05);
  // Diagonal stays and the drain pipe under the table.
  for (const [a, b] of [
    [-11.35, -10.45],
    [-9.95, -9.15],
  ] as const) {
    beam(engine, P(a, 0.4, 1.7), P(b, 1.9, 1.7), 0.045, 0.045, { group: "near", bias: 0.2, across: false });
    beam(engine, P(b, 0.4, 1.7), P(a, 1.9, 1.7), 0.045, 0.045, { group: "near", bias: 0.2, across: false });
    line(arc((a + b) / 2, 1.15, 1.77, 0.13), "near", 0.9, 0.9, "outline");
  }
  bearing(breast.s, breast.h, 1.82);
  column(breast.s, 0.34, breast.h - 0.3, 1.8);
  bearing(couch.s, couch.h, 1.85);
  column(couch.s, 0, couch.h - 0.3, 1.82);

  // Headbox: a riveted vat with a curved lip feeding the wire.
  const hood: Profile[] = [
    [-13.45, 2.75],
    [-13.45, 4.05],
    [-13.2, 4.4],
    [-12.6, 4.5],
    [-12.0, 4.28],
    [-11.7, 3.75],
    [-11.45, 3.02],
    [-11.55, 2.9],
    [-12.3, 2.75],
  ];
  for (let i = 0; i < hood.length; i++) {
    const [a, b] = [hood[i], hood[(i + 1) % hood.length]];
    const patch = (u: number, v: number) => P(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, -1.5 + 3.1 * v);
    engine.surface(patch, { group: "near", inside: P(-12.5, 3.5, 0), edges: i > 0 && i < 7 ? ["u0"] : [], nv: 2, spacing: 4 });
  }
  engine.surface(
    (u, v) => {
      const k = u * (hood.length - 1);
      const i = Math.min(hood.length - 2, Math.floor(k));
      const [a, b] = [hood[i], hood[i + 1]];
      const t = k - i;
      return lerp3(P(-12.5, 3.5, 1.6), P(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 1.6), v);
    },
    { group: "near", inside: P(-12.5, 3.5, 0), hatch: false, nu: hood.length - 1 },
  );
  outline([...hood, hood[0]].map(([s, h]) => P(s, h, 1.61)), 1.3);
  const inset = hood.map(([s, h]): Profile => [-12.5 + (s + 12.5) * 0.84, 3.55 + (h - 3.55) * 0.82]);
  line([...inset, inset[0]].map(([s, h]) => P(s, h, 1.62)), "near", 0.7, 0.85);
  for (const [s, h] of hood.slice(0, 6)) bolt(-12.5 + (s + 12.5) * 0.92, 3.55 + (h - 3.55) * 0.91, 1.63, 0.045);
  wash([[-12.3, 2.9], [-11.6, 3.05], [-11.9, 3.7], [-12.2, 4.0], [-12.5, 3.3]], 1.62, -52, 3);
  wash([[-13.3, 2.85], [-11.7, 2.95], [-11.8, 3.2], [-13.3, 3.1]], 1.62, 80, 2.4, 0.8);
  // Inspection window with a cross bar.
  for (const rr of [0.42, 0.33]) line(arc(-12.75, 3.65, 1.63, rr), "near", rr > 0.4 ? 1.1 : 0.7, 0.95, "outline");
  for (let rr = 0.3; rr > 0.1; rr -= 0.06) line(arc(-12.75, 3.65, 1.63, rr, 0.9, 3.6), "near", 0.55, 0.8, "shade");
  line([P(-13.08, 3.65, 1.64), P(-12.42, 3.65, 1.64)], "near", 0.7, 0.85);
  line([P(-12.75, 3.32, 1.64), P(-12.75, 3.98, 1.64)], "near", 0.7, 0.85);
  // A plinth of dressed stone under the headbox, two courses with staggered joints.
  block(-13.4, -11.95, 0, 0.28, -0.6, 1.75, 0.1);
  block(-13.25, -12.1, 0.28, 2.6, -0.6, 1.55, -0.24);
  for (let course = 0; course < 4; course++) {
    const h = 0.28 + course * 0.58;
    if (course > 0) outline([P(-13.25, h, 1.57), P(-12.1, h, 1.57)], 0.8);
    const joint = course % 2 ? -12.45 : -12.85;
    line([P(joint, h, 1.57), P(joint, h + 0.58, 1.57)], "near", 0.8, 0.9);
  }
  block(-13.5, -11.75, 2.6, 2.78, -1.5, 1.65, 0.1);

  /* ---------------- press section: a tall C frame with levers and weights */
  for (const circle of [pressA, pressTop, pressLow]) roll({ ...circle, w0: -1.55, w1: 1.45, face: circle === pressA ? "disk" : "wheel" });
  roll({ ...guide, w0: -1.55, w1: 1.55, face: "disk" });
  for (const s of [-6.55, -3.85]) {
    column(s, 0.34, 4.35, 1.9);
    bolt(s, 3.9, 1.92, 0.07);
  }
  block(-6.85, -3.55, 4.05, 4.45, 1.55, 1.95, 0);
  block(-6.95, -3.45, 4.45, 4.56, 1.5, 2.0, 0.1);
  block(-6.9, -3.5, 0.0, 0.34, 1.4, 2.0, 0.08);
  for (let s = -6.5; s < -3.8; s += 0.44) line(arc(s, 4.19, 1.96, 0.13, 0, Math.PI), "near", 0.7, 0.85);
  // Screw loading over the top press roll, with its handwheel.
  beam(engine, P(-4.85, 3.3, 1.9), P(-4.85, 5.35, 1.9), 0.07, 0.07, { group: "near", bias: 0.15 });
  for (let h = 4.65; h < 5.2; h += 0.09) line([P(-4.93, h, 1.99), P(-4.77, h + 0.05, 1.99)], "near", 0.65, 0.85);
  for (const rr of [0.52, 0.43]) line(arc(-4.85, 5.4, 1.99, rr), "near", rr > 0.5 ? 1.2 : 0.7, 0.95, "outline");
  for (let k = 0; k < 5; k++) line([P(-4.85, 5.4, 2), P(-4.85 + Math.cos(k * 1.257 + 0.3) * 0.43, 5.4 + Math.sin(k * 1.257 + 0.3) * 0.43, 2)], "near", 0.85, 0.9, "outline");
  line(arc(-4.85, 5.4, 2.01, 0.1), "near", 1.2, 0.95, "outline");
  bearing(pressTop.s, pressTop.h, 1.92);
  bearing(pressLow.s, pressLow.h, 1.92);
  column(pressLow.s, 0.34, pressLow.h - 0.3, 1.88);
  bearing(pressA.s, pressA.h, 1.9, 0.85);
  column(pressA.s, 0.34, pressA.h - 0.26, 1.86);
  // A bracket off the frame carries the guide roll.
  beam(engine, P(-3.85, 2.3, 1.86), P(guide.s, guide.h - 0.08, 1.7), 0.07, 0.06, { group: "near", bias: 0.1 });
  bolt(guide.s, guide.h, 1.72, 0.09);
  // Lever with a hanging weight.
  beam(engine, P(-6.55, 3.75, 2.05), P(-8.0, 3.45, 2.05), 0.06, 0.05, { group: "near", bias: 0.1 });
  line([P(-7.9, 3.45, 2.08), P(-7.9, 3.0, 2.08)], "near", 0.8, 0.9);
  block(-8.12, -7.68, 2.62, 3.0, 1.85, 2.1, 0.25);

  /* ---------------- calender and reel */
  roll({ ...calender, w0: -1.55, w1: 1.55, face: "disk" });
  roll({ ...calender, h: 2.34, w0: -1.55, w1: 1.55, face: "disk" });
  roll({ ...calender, h: 1.6, r: 0.4, w0: -1.55, w1: 1.55, face: "disk" });
  column(9.35, 0.3, 3.0, 1.85);
  for (const h of [3.05, 2.34, 1.6]) bearing(9.35, h, 1.88, 0.85);
  block(8.85, 9.9, 0, 0.3, 1.4, 2.0, 0.1);

  roll({ ...reel, w0: -1.5, w1: 1.5, face: "paper" });
  // A-frames that carry the reel spool.
  for (const side of [-1, 1]) {
    beam(engine, P(reel.s + side * 1.25, 0.2, 1.95), P(reel.s + side * 0.14, reel.h - 0.2, 1.95), 0.16, 0.1, { group: "near", bias: 0.04, across: false });
    block(reel.s + side * 1.25 - 0.36, reel.s + side * 1.25 + 0.36, 0, 0.22, 1.6, 2.2, 0.15);
    bolt(reel.s + side * 1.25, 0.11, 2.22);
  }
  beam(engine, P(reel.s - 0.75, 1.05, 1.95), P(reel.s + 0.75, 1.05, 1.95), 0.07, 0.07, { group: "near", bias: 0.1 });
  bearing(reel.s, reel.h, 2.14, 1.15);

  /* ---------------- walkway behind the dryers, with railing and stair */
  const BACK = -2.3;
  const DECK = 6.1;
  block(-3.4, 9.4, DECK - 0.22, DECK, BACK - 0.8, BACK, -0.05, "mid");
  // The shadow under the deck is the deepest note behind the cylinders.
  for (let h = DECK - 0.27; h > DECK - 0.5; h -= 0.055) line([P(-3.4, h, BACK - 0.1), P(9.4, h, BACK - 0.1)], "mid", 0.7, 0.75, "shade");
  for (let s = -3.4; s <= 9.45; s += 0.8) {
    line([P(s, DECK, BACK), P(s, DECK + 1.05, BACK)], "mid", 0.9, 0.85, "outline");
    line(arc(s, DECK + 1.08, BACK, 0.04), "mid", 0.7, 0.8);
  }
  for (const [h, width] of [
    [DECK + 1.05, 1.1],
    [DECK + 0.97, 0.5],
    [DECK + 0.55, 0.7],
  ] as const) line([P(-3.4, h, BACK), P(9.4, h, BACK)], "mid", width, 0.85, "outline");
  for (const s of [-3.1, 1.05, 3.8, 6.55, 9.1]) {
    beam(engine, P(s, 0, BACK - 0.4), P(s, DECK - 0.22, BACK - 0.4), 0.12, 0.1, { group: "mid" });
    for (const side of [-1, 1]) line(arc(s + side * 0.72, DECK - 0.92, BACK - 0.2, 0.62, side > 0 ? Math.PI / 2 : 0, side > 0 ? Math.PI : Math.PI / 2), "mid", 0.7, 0.75);
  }
  // Stair down behind the reel.
  const stair = (t: number, w: number, lift = 0): Vec3 => P(-3.4 - 4.6 * t, DECK * (1 - t) + lift, w);
  for (const w of [BACK - 0.8, BACK]) {
    for (const [lift, width] of [
      [0, 1.1],
      [-0.24, 0.9],
      [1.05, 1],
      [0.55, 0.6],
    ] as const) line([stair(0, w, lift), stair(1, w, lift)], "mid", width, 0.85, "outline");
    for (let t = 0; t <= 1.001; t += 1 / 4) line([stair(t, w), stair(t, w, 1.05)], "mid", 0.8, 0.8, "outline");
  }
  for (let t = 0.04; t < 1; t += 0.065) {
    line([stair(t, BACK), stair(t, BACK - 0.8)], "mid", 0.9, 0.85);
    line([stair(t + 0.008, BACK, -0.07), stair(t + 0.008, BACK - 0.8, -0.07)], "mid", 0.5, 0.6, "hatch");
  }

  /* ---------------- stock chest at the wet end: a tall hooped vat of staves */
  const chest = { s: -13.0, w: -3.4, r: 1.35, top: 7.4 };
  const vat = (a: number, h: number, r = chest.r): Vec3 => P(chest.s + Math.cos(a) * r, h, chest.w + Math.sin(a) * r);
  engine.surface((u, v) => vat(u * TAU, v * chest.top), { group: "mid", inside: P(chest.s, chest.top / 2, chest.w), hatch: false, nu: 36 });
  engine.surface((u, v) => vat(u * TAU, chest.top + (1 - v) * 0.5, chest.r * v), { group: "mid", inside: P(chest.s, chest.top - 1, chest.w), hatch: false, nu: 24, edges: ["v1"] });
  const vatNormal = (a: number): Vec3 => norm3(sub3(vat(a, 0), vat(a, 0, 0)));
  const vatShown = (a: number) => dot3(vatNormal(a), sub3(EYE, vat(a, 3))) > 0;
  for (let k = 0; k < 50; k++) {
    const a = (k / 50) * TAU;
    if (!vatShown(a)) continue;
    const tone = darkness(vatNormal(a));
    if (k % 4 === 0) line([vat(a, 0), vat(a, chest.top)], "mid", 0.7, 0.75);
    else if (tone > 0.35) line([vat(a, rnd.range(0, 1.4) * (1 - tone)), vat(a, chest.top * ramp(tone + rnd.range(0, 0.45)))], "mid", 0.45, 0.6, "hatch");
    if (tone > 0.7) line([vat(a + 0.04, 0), vat(a + 0.04, chest.top)], "mid", 0.45, 0.6, "shade");
  }
  const round = (h: number, r: number) => Array.from({ length: 49 }, (_, k) => vat((k / 48) * TAU, h, r));
  for (const h of [0.5, 2.6, 4.9, chest.top - 0.15]) {
    for (const dh of [0, 0.17]) if (h < chest.top - 1 || dh === 0) line(round(h + dh, chest.r + 0.04), "mid", 0.9, 0.9, "outline");
  }
  for (const a of [0, Math.PI]) {
    const view = Math.atan2(-chest.s, 30);
    line([vat(a + view, 0), vat(a + view, chest.top)], "mid", 1.2, 0.9, "outline");
  }
  for (let k = 1; k < 12; k++) line([vat((k / 12) * Math.PI, chest.top), P(chest.s, chest.top + 0.5, chest.w)], "mid", 0.5, 0.65, "hatch");
  for (const h of [0.58, 2.68, 4.98]) for (let k = 1; k < 10; k++) line([vat((k / 10) * Math.PI, h + 0.02, chest.r + 0.06), vat((k / 10) * Math.PI + 0.025, h + 0.02, chest.r + 0.06)], "mid", 1.4, 0.9);
  line([P(chest.s, chest.top + 0.5, chest.w), P(chest.s, chest.top + 0.95, chest.w)], "mid", 1.2, 0.9, "outline");
  // Feed pipe from the chest down into the headbox, with flanges.
  const elbow: Profile[] = [
    [-12.6, 4.4],
    [-12.6, 5.55],
  ];
  beam(engine, P(elbow[0][0], elbow[0][1], -0.2), P(elbow[1][0], elbow[1][1], -0.2), 0.19, 0.19, { group: "near" });
  beam(engine, P(-12.6, 5.55, -0.2), P(chest.s, 5.55, chest.w + chest.r), 0.19, 0.19, { group: "near" });
  for (const h of [4.55, 5.05]) block(-12.88, -12.32, h, h + 0.12, -0.5, 0.1, 0.1);
  engine.surface((u, v) => P(-12.6 + Math.cos(u * TAU) * 0.3 * v, 5.55 + Math.sin(u * TAU) * 0.3 * v, 0.03), { group: "near", inside: P(-12.6, 5.55, -1), hatch: false, nu: 20 });
  for (const rr of [0.3, 0.23]) line(arc(-12.6, 5.55, 0.05, rr), "near", 0.9, 0.95, "outline");
  for (let k = 0; k < 4; k++) bolt(-12.6 + Math.cos(k * 1.571 + 0.8) * 0.265, 5.55 + Math.sin(k * 1.571 + 0.8) * 0.265, 0.07, 0.025);

  /* ---------------- floor goods */
  // Finished rolls waiting at the reel end and by the wet end.
  roll({ s: 13.6, h: 0.66, r: 0.66, w0: 0.6, w1: 2.6, face: "paper" });
  roll({ s: -7.6, h: 0.47, r: 0.47, w0: 1.9, w1: 3.0, face: "paper" });
  roll({ s: -8.65, h: 0.47, r: 0.47, w0: 1.8, w1: 2.8, face: "paper" });

  // Hand cart: a plank bed on two spoked wheels, carrying one roll.
  const cartW = 4.2;
  const cart = 3.6;
  const C = (s: number, h: number, w: number) => P(s - 8.8 + cart, h, w);
  block(cart - 1.1, cart + 1.1, 0.62, 0.76, cartW - 1.1, cartW, 0.05);
  wash([[cart - 1.08, 0.63], [cart + 1.08, 0.63], [cart + 1.08, 0.75], [cart - 1.08, 0.75]], cartW + 0.01, 70, 2.6, 0.85);
  roll({ s: cart, h: 1.17, r: 0.4, w0: cartW - 1.05, w1: cartW - 0.1, face: "paper" });
  beam(engine, C(7.65, 0.7, cartW - 0.05), C(6.9, 1.02, cartW - 0.05), 0.05, 0.045, { group: "near", bias: 0.1 });
  line([C(6.9, 1.02, cartW), C(6.6, 1.03, cartW)], "near", 1.4, 0.95, "outline");
  beam(engine, C(7.75, 0, cartW - 0.1), C(7.75, 0.62, cartW - 0.1), 0.05, 0.06, { group: "near", bias: 0.2 });
  for (const rr of [0.55, 0.46, 0.11]) line(arc(cart + 0.5, 0.55, cartW + 0.08, rr), "near", rr === 0.46 ? 0.75 : 1.2, 0.95, "outline");
  for (let k = 0; k < 8; k++) {
    const a = k * 0.785 + 0.2;
    for (const off of [-0.09, 0.09]) line([C(9.3 + Math.cos(a + off * 2) * 0.11, 0.55 + Math.sin(a + off * 2) * 0.11, cartW + 0.09), C(9.3 + Math.cos(a + off / 4) * 0.46, 0.55 + Math.sin(a + off / 4) * 0.46, cartW + 0.09)], "near", 0.7, 0.9);
  }
  for (let rr = 0.48; rr < 0.54; rr += 0.03) line(arc(cart + 0.5, 0.55, cartW + 0.09, rr, -2.4, 0.7), "near", 0.45, 0.7, "hatch");

  // A three-legged stool.
  const stool = { s: -2.3, w: 4.2 };
  for (const [ds, dw] of [
    [-0.34, 0.15],
    [0.34, 0.15],
    [0.05, -0.32],
  ] as const) beam(engine, P(stool.s + ds, 0, stool.w + dw), P(stool.s + ds * 0.45, 0.82, stool.w + dw * 0.45), 0.045, 0.05, { group: "near", bias: 0.12, across: false });
  line([P(stool.s - 0.27, 0.3, stool.w + 0.13), P(stool.s + 0.27, 0.3, stool.w + 0.13)], "near", 1, 0.9, "outline");
  const seat = (a: number, h: number, r = 0.36): Vec3 => P(stool.s + Math.cos(a) * r, h, stool.w + Math.sin(a) * r);
  engine.surface((u, v) => seat(u * TAU, 0.82 + v * 0.14), { group: "near", inside: P(stool.s, 0.89, stool.w), hatch: false, nu: 24, edges: ["v0", "v1"] });
  engine.surface((u, v) => seat(u * TAU, 0.96, 0.36 * v), { group: "near", inside: P(stool.s, 0, stool.w), hatch: false, nu: 24 });
  for (let k = 0; k < 18; k++) {
    const a = (k / 18) * Math.PI;
    line([seat(a, 0.82), seat(a, 0.82 + (k < 8 ? 0.14 : 0.07))], "near", 0.5, 0.75, "hatch");
  }
  for (const side of [0, Math.PI]) line([seat(side, 0.82), seat(side, 0.96)], "near", 1.1, 0.9, "outline");

  /* ---------------- floor: boards, joints and contact shadows */
  const floorRows = [-1.2, 0.3, 1.7, 2.75, 3.55, 4.25, 4.95, 5.7, 6.5];
  floorRows.forEach((w, i) => {
    let s = -16 + rnd.range(0, 2);
    while (s < 17) {
      const length = rnd.range(3.6, 7);
      line([P(s, 0, w), P(s + length - rnd.range(0.1, 1.2), 0, w)], "mid", 0.55, 0.55);
      if (i + 1 < floorRows.length && rnd.chance(0.75)) line([P(s + length, 0, w), P(s + length, 0, floorRows[i + 1])], "mid", 0.55, 0.55);
      if (rnd.chance(0.2)) {
        const g = w + rnd.range(0.15, 0.55);
        line([P(s + 0.4, 0, g), P(s + rnd.range(0.9, 1.8), 0, g)], "mid", 0.45, 0.4, "hatch");
      }
      s += length + rnd.range(0, 0.4);
    }
  });
  const shade = (s0: number, s1: number, w0: number, w1: number, spacing = 4.2) => {
    const mid = (w0 + w1) / 2;
    engine.plane([P(s0, 0.005, mid), P(s0 + 0.5, 0.005, w1), P(s1 - 0.3, 0.005, w1), P(s1 + 0.4, 0.005, mid), P(s1, 0.005, w0), P(s0 + 0.3, 0.005, w0)], {
      group: "near",
      angle: 1,
      spacing,
      width: 0.5,
      opacity: 0.65,
    });
  };
  shade(-13.6, -11.2, 1.2, 2.6);
  shade(-11.3, -7.8, 1.0, 2.5);
  shade(-7.1, -3.3, 1.1, 2.7);
  shade(-3, 9, 1.2, 2.9);
  shade(9.9, 13.4, 0.8, 2.8);
  shade(12.9, 14.6, 1.9, 3.3);
  shade(-9.4, -6.8, 2.5, 3.5, 2.8);
  shade(2.5, 4.9, 3.4, 4.5, 2.8);
  shade(-2.8, -1.7, 3.9, 4.6);

  /* ---------------- the hall: arched windows, iron columns and roof trusses */
  const far = (x: number, h: number, z = -46): Vec3 => [x, h, z];
  const ghost = (points: readonly Vec3[], width = 0.6, opacity = 0.55) => line(points, "far", width, opacity, "detail");
  const bay = 6.2;
  for (let i = -4; i <= 3; i++) {
    const x = i * bay + 3.4;
    const half = 2.15;
    for (const [inset, spring] of [
      [0, 6.3],
      [0.22, 6.3],
    ] as const) {
      const r = half - inset;
      ghost(
        [far(x - r, 1.3 + inset), ...Array.from({ length: 17 }, (_, k) => far(x - Math.cos((k / 16) * Math.PI) * r, spring + Math.sin((k / 16) * Math.PI) * r)), far(x + r, 1.3 + inset), far(x - r, 1.3 + inset)],
        inset ? 0.5 : 0.8,
        inset ? 0.45 : 0.65,
      );
    }
    for (const dx of [-0.75, 0.75]) ghost([far(x + dx, 1.52), far(x + dx, 6.3 + Math.sqrt((half - 0.22) ** 2 - dx * dx))], 0.5, 0.45);
    for (let h = 2.5; h < 6.4; h += 1.2) ghost([far(x - half + 0.22, h), far(x + half - 0.22, h)], 0.5, 0.45);
    ghost(Array.from({ length: 17 }, (_, k) => far(x - Math.cos((k / 16) * Math.PI) * 0.97, 6.3 + Math.sin((k / 16) * Math.PI) * 0.97)), 0.5, 0.45);
    // Shaded reveal on the left jamb and sill strokes.
    for (let d = 0.04; d < 0.2; d += 0.1) ghost([far(x - half + d, 1.4), far(x - half + d, 6.3)], 0.45, 0.4);
    for (const h of [1.3, 1.12]) ghost([far(x - half - 0.15, h), far(x + half + 0.15, h)], 0.7, 0.6);
    // Glass: a few slanted gleams.
    for (let k = 0; k < 4; k++) {
      const gx = x + rnd.range(-1.8, 1.2);
      const gh = rnd.range(2, 6.8);
      ghost([far(gx, gh), far(gx + 0.55, gh + 0.75)], 0.45, 0.35);
    }
    // Iron column with base, capital and brackets, carrying the truss.
    const c = x + bay / 2;
    const z = -43;
    for (const side of [-0.2, 0.2]) ghost([far(c + side, 0.6, z), far(c + side * 0.75, 9.2, z)], 0.8, 0.75);
    ghost([far(c, 0.8, z), far(c, 9, z)], 0.45, 0.45);
    for (const [h, w] of [
      [0, 0.5],
      [0.6, 0.34],
      [8.9, 0.3],
      [9.2, 0.45],
    ] as const) ghost([far(c - w, h, z), far(c + w, h, z)], 0.8, 0.7);
    for (const side of [-1, 1]) {
      const curve = Array.from({ length: 13 }, (_, k) => {
        const a = (k / 12) * (Math.PI / 2);
        return far(c + side * (0.16 + 1.7 * (1 - Math.cos(a))), 7.5 + 1.7 * Math.sin(a), z);
      });
      ghost(curve, 0.8, 0.65);
      ghost(Array.from({ length: 17 }, (_, k) => far(c + side * 0.62 + Math.cos((k / 16) * TAU) * 0.3, 8.65 + Math.sin((k / 16) * TAU) * 0.3, z)), 0.5, 0.55);
    }
    // Lattice girder.
    for (const h of [9.2, 10]) ghost([far(c - bay, h, z), far(c, h, z)], 0.8, 0.65);
    for (let k = 0; k < 6; k++) {
      const x0 = c - bay + (k * bay) / 6;
      ghost([far(x0, 9.2, z), far(x0 + bay / 12, 10, z), far(x0 + bay / 6, 9.2, z)], 0.5, 0.55);
    }
    // Roof truss rising behind.
    ghost([far(c - bay, 10, z), far(c - bay / 2, 12.2, z), far(c, 10, z)], 0.6, 0.35);
    for (const t of [0.25, 0.5, 0.75]) ghost([far(c - bay + bay * t, 10, z), far(c - bay + bay * t, 10 + 2.2 * (1 - Math.abs(2 * t - 1)), z)], 0.45, 0.3);
  }
  // Wall courses below the windows.
  for (const h of [0, 0.45]) ghost([far(-27, h), far(27, h)], 0.7, 0.55);
  for (let x = -27; x < 27; x += rnd.range(1.8, 3.6)) ghost([far(x, rnd.range(0.55, 0.95)), far(x + rnd.range(0.3, 0.9), rnd.range(0.55, 0.95))], 0.45, 0.35);

  /* ---------------- the sheet: both edges of the web, unbroken from headbox to reel */
  const web: Circle[] = [
    breast,
    couch,
    pressA,
    pressLow,
    pressTop,
    guide,
    ...lower.flatMap((s, i): Circle[] => [
      { s, h: LOW, r: DR, turn: 1 },
      { s: upper[i], h: HIGH, r: DR, turn: -1 },
    ]),
    calender,
    { ...reel, turn: -1 },
  ];
  /** Heading of the straight run that leaves `a` and lands on `b`. */
  const heading = (a: Circle, b: Circle): number => {
    const ds = b.s - a.s;
    const dh = b.h - a.h;
    return Math.atan2(dh, ds) - Math.asin(Math.max(-1, Math.min(1, (b.turn * b.r - a.turn * a.r) / Math.hypot(ds, dh))));
  };
  const touch = (c: Circle, direction: number) => direction - (c.turn * Math.PI) / 2;
  const path = (lift: number): Profile[] => {
    const points: Profile[] = [[-11.5, 2.96 + lift]];
    web.forEach((c, i) => {
      const r = c.r + 0.035 + lift;
      const leave = i + 1 < web.length ? touch(c, heading(c, web[i + 1])) : -0.4;
      const arrive = i > 0 ? touch(c, heading(web[i - 1], c)) : Math.PI / 2 + 0.15;
      const sweep = (((leave - arrive) * c.turn) % TAU + TAU) % TAU;
      const n = Math.max(2, Math.ceil(sweep * 12));
      for (let k = 0; k <= n; k++) {
        const a = arrive + (c.turn * sweep * k) / n;
        points.push([c.s + Math.cos(a) * r, c.h + Math.sin(a) * r]);
      }
    });
    return points;
  };
  for (const [w, width, opacity, lift] of [
    [1.56, 1.4, 1, 0],
    [1.56, 1.4, 0.95, 0.055],
    [-1.68, 1.2, 0.9, 0],
  ] as const) {
    engine.line(
      path(lift).map(([s, h]) => P(s, h, w)),
      { group: "accent", role: "accent", width, opacity, keep: true },
    );
  }

  return engine.build();
}
