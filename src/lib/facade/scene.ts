/**
 * The two scenes of Facade Light Hero as plain data and pure functions: an invented archive hall
 * (organ-pipe fins, a stair-stepped portal, a fan crown and two lantern towers) and a flower under
 * a glass dome. Every shadow is a path computed from one light value. No React and no DOM, so the
 * scenes can be rendered to still pictures by a script.
 *
 * Units are viewBox units of `FACADE_VIEW`. Both scenes are centered on x = 500.
 */

/** Colors of one time of day. */
export interface FacadePalette {
  /** Sky and floor. */
  ground: string;
  /** Lit top edges and faces turned to the viewer. */
  top: string;
  /** Lighter mid tone. */
  light: string;
  /** Darker mid tone. */
  mid: string;
  /** Recesses and sides. */
  dark: string;
  /** Cast shadows. */
  shade: string;
  /** Emblem, flower and coin. */
  accent: string;
  /** Lit windows and the light behind the doors. */
  glow: string;
  /** Headline and labels. */
  text: string;
}

export type FacadeRole = keyof FacadePalette;
export type FacadeTime = "day" | "dusk" | "night";

export const FACADE_PALETTES: Record<FacadeTime, FacadePalette> = {
  day: { ground: "#22356e", top: "#fdf9ef", light: "#bcc8f2", mid: "#94a3e2", dark: "#4a57a6", shade: "#3b478f", accent: "#ffc04d", glow: "#ffe39a", text: "#fbfaf4" },
  dusk: { ground: "#4c2531", top: "#ffeacd", light: "#f4b58f", mid: "#da8872", dark: "#95495a", shade: "#7d3a50", accent: "#ffd166", glow: "#ffe6a3", text: "#fff6ec" },
  night: { ground: "#0b1128", top: "#93a5d4", light: "#53649c", mid: "#3d4c84", dark: "#1d2754", shade: "#161f45", accent: "#f5b942", glow: "#ffd97d", text: "#eef1fb" },
};

export const FACADE_VIEW = { width: 1000, height: 700 } as const;

/** Where the sun is: `x` from -1 (left) to 1 (right), `y` from 0 (on the horizon) to 1 (high). */
export interface FacadeLight {
  x: number;
  y: number;
}

export interface FacadeShape {
  d: string;
  fill?: FacadeRole;
  stroke?: FacadeRole;
  width?: number;
  opacity?: number;
}

type Point = readonly [number, number];

const r2 = (n: number) => Math.round(n * 100) / 100;
const path = (points: readonly Point[]) => `M${points.map(([x, y]) => `${r2(x)} ${r2(y)}`).join("L")}Z`;
const rect = (x0: number, y0: number, x1: number, y1: number): Point[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];
const circle = (cx: number, cy: number, r: number, steps = 20): Point[] =>
  Array.from({ length: steps }, (_, i) => [cx + Math.cos((i / steps) * Math.PI * 2) * r, cy + Math.sin((i / steps) * Math.PI * 2) * r] as const);
const mirror = (points: readonly Point[]): Point[] => points.map(([x, y]) => [1000 - x, y] as const).reverse();
const both = (points: readonly Point[]) => [points, mirror(points)];
const shape = (points: readonly Point[], fill: FacadeRole, opacity?: number): FacadeShape => ({ d: path(points), fill, opacity });
const pair = (points: readonly Point[], fill: FacadeRole) => both(points).map((p) => shape(p, fill));

/** Shadow offset per unit of depth. A low sun throws longer shadows. */
export function shadowDirection(light: FacadeLight): { x: number; y: number } {
  const x = Math.min(1, Math.max(-1, light.x));
  const y = Math.min(1, Math.max(0, light.y));
  const length = 0.55 + (1 - y) * 1.05;
  return { x: r2(-x * length), y: r2(length * (0.45 + 0.45 * y)) };
}

/** 0 at noon, 1 with the sun on the horizon. */
export const warmth = (light: FacadeLight) => r2(Math.min(1, Math.max(0, (0.6 - light.y) / 0.6)));

const signedArea = (points: readonly Point[]) =>
  points.reduce((sum, [x, y], i) => {
    const [nx, ny] = points[(i + 1) % points.length];
    return sum + x * ny - nx * y;
  }, 0);

/**
 * The area an outline covers while it slides by (dx, dy): the moved outline plus a quad per edge,
 * all wound the same way so one nonzero path paints their union once.
 */
function sweep(points: readonly Point[], dx: number, dy: number): string {
  const moved = points.map(([x, y]) => [x + dx, y + dy] as const);
  let d = path(signedArea(moved) < 0 ? [...moved].reverse() : moved);
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length;
    const quad: Point[] = [points[i], points[j], moved[j], moved[i]];
    const area = signedArea(quad);
    if (Math.abs(area) < 1) continue;
    d += path(area < 0 ? quad.reverse() : quad);
  }
  return d;
}

interface Caster {
  points: readonly Point[];
  depth: number;
}

const casters = (list: readonly (readonly Point[])[], depth: number): Caster[] => list.map((points) => ({ points, depth }));

const castAll = (list: readonly Caster[], light: FacadeLight) => {
  const dir = shadowDirection(light);
  return list.map((c) => sweep(c.points, dir.x * c.depth, dir.y * c.depth)).join("");
};

/** The shadow a recess's own edge throws into it. Fill with the even-odd rule and clip to `holes`. */
function inset(holes: readonly (readonly Point[])[], depth: number, light: FacadeLight): string {
  const dir = shadowDirection(light);
  return path(rect(-100, -100, 1100, 800)) + holes.map((hole) => path(hole.map(([x, y]) => [x + dir.x * depth, y + dir.y * depth] as const))).join("");
}

/* ------------------------------------------------------------------------------------ the hall */

const WING = rect(108, 330, 300, 590);
const CENTER = rect(290, 244, 710, 590);
const WING_CORNICE = rect(104, 316, 300, 336);
const FRIEZE = rect(266, 212, 734, 246);
const PLINTH = rect(108, 562, 300, 590);
const DENTILS = Array.from({ length: 15 }, (_, i) => rect(295 + i * 28, 246, 313 + i * 28, 260));

/** Left-hand fins, shortest on the outside, like organ pipes. */
const FIN_X = [306, 348, 390];
const FIN_TOP = [318, 298, 278];
const FIN_SHAFTS = FIN_X.map((x, i): Point[] => [
  // a rounded pipe head over a straight shaft
  ...Array.from({ length: 9 }, (_, k) => [x + 13 - Math.cos((k / 8) * Math.PI) * 13, FIN_TOP[i] + 13 - Math.sin((k / 8) * Math.PI) * 13] as const),
  [x + 26, 566],
  [x, 566],
]);
const FIN_BASES = FIN_X.map((x) => rect(x - 6, 566, x + 32, 590));

const PORTAL: Point[] = [
  [424, 590], [424, 356], [440, 356], [440, 328], [458, 328], [458, 304], [542, 304], [542, 328], [560, 328], [560, 356], [576, 356], [576, 590],
];
const SOFFIT: Point[] = [
  [437, 590], [437, 369], [453, 369], [453, 341], [471, 341], [471, 317], [529, 317], [529, 341], [547, 341], [547, 369], [563, 369], [563, 590],
];
const RECESS: Point[] = [
  [447, 590], [447, 379], [463, 379], [463, 351], [481, 351], [481, 327], [519, 327], [519, 351], [537, 351], [537, 379], [553, 379], [553, 590],
];
const FANLIGHT: Point[] = [
  [455, 392], [455, 387], [471, 387], [471, 359], [489, 359], [489, 335], [511, 335], [511, 359], [529, 359], [529, 387], [545, 387], [545, 392],
];

const WINDOW_X = [142, 205, 268];
const windowOutline = (cx: number, grow = 0): Point[] => [
  [cx - 17 - grow, 540 + grow],
  [cx - 17 - grow, 410 - grow * 0.4],
  [cx - 8 - grow * 0.4, 398 - grow],
  [cx + 8 + grow * 0.4, 398 - grow],
  [cx + 17 + grow, 410 - grow * 0.4],
  [cx + 17 + grow, 540 + grow],
];
const WINDOWS = WINDOW_X.flatMap((x) => both(windowOutline(x)));
const OCULI = WINDOW_X.flatMap((x) => both(circle(x, 368, 12, 16)));
const SLIT = rect(70, 298, 86, 468);
const SLITS = both(SLIT);

const TOWER = rect(44, 262, 112, 590);
const TOWER_CAP = rect(36, 246, 120, 264);
const LANTERN = rect(56, 218, 100, 246);
const LANTERN_DOME: Point[] = Array.from({ length: 13 }, (_, i) => [78 - Math.cos((i / 12) * Math.PI) * 25, 218 - Math.sin((i / 12) * Math.PI) * 25] as const);

const CROWN: Point[] = Array.from({ length: 33 }, (_, i) => [500 - Math.cos((i / 32) * Math.PI) * 134, 212 - Math.sin((i / 32) * Math.PI) * 134] as const);
const CROWN_RIM: Point[] = Array.from({ length: 33 }, (_, i) => [500 - Math.cos((i / 32) * Math.PI) * 146, 212 - Math.sin((i / 32) * Math.PI) * 146] as const);
const SHOULDER: Point[] = [[322, 212], [322, 184], [338, 184], [338, 160], [356, 160], [356, 134], [374, 134], [374, 212]];

/** Center and radius of the hall's emblem. */
export const HALL_EMBLEM = { x: 500, y: 144, r: 40 } as const;

/** Everything behind the cast shadows on the walls. */
export const HALL_WALLS: FacadeShape[] = [
  ...pair(WING, "mid"),
  shape(CENTER, "light"),
  shape(rect(414, 244, 586, 590), "mid", 0.55),
];

/** The same outlines, for clipping the wall shadows. */
export const HALL_WALL_CLIP = [...both(WING), CENTER].map(path).join("");

/** Window frames and openings, drawn over the wall shadows. */
export const HALL_WINDOWS: FacadeShape[] = [
  ...WINDOW_X.flatMap((x) => pair(windowOutline(x, 7), "light")),
  ...WINDOWS.map((w) => shape(w, "dark")),
  ...WINDOW_X.flatMap((x) => [...pair(circle(x, 368, 18), "light"), ...pair(circle(x, 368, 12, 16), "dark")]),
];

export const HALL_WINDOW_CLIP = [...WINDOWS, ...OCULI].map(path).join("");

/** Glazing bars over the windows. */
export const HALL_MULLIONS: FacadeShape[] = [
  { d: WINDOW_X.flatMap((x) => [x, 1000 - x]).map((x) => `M${x} 398V540M${x - 17} 440H${x + 17}M${x - 17} 490H${x + 17}`).join(""), stroke: "mid", width: 3 },
];

/** Lit panes, ordered left to right so night can switch them on one by one. */
export const HALL_LIGHTS: string[] = [...SLITS, ...WINDOWS, ...OCULI]
  .sort((a, b) => a[0][0] - b[0][0])
  .map(path);

/** The pane above the doors. It sits inside the recess, so it is drawn after the front parts. */
export const HALL_FANLIGHT = path(FANLIGHT);

/** Everything in front of the wall shadows. */
export const HALL_FRONT: FacadeShape[] = [
  // towers
  ...pair(TOWER, "light"),
  shape(rect(94, 262, 112, 590), "mid"),
  shape(mirror(rect(44, 262, 62, 590)), "mid"),
  ...pair(TOWER_CAP, "top"),
  ...pair(LANTERN, "light"),
  ...pair(rect(68, 224, 88, 246), "dark"),
  ...pair(LANTERN_DOME, "top"),
  ...pair(rect(76, 178, 80, 196), "top"),
  ...pair(circle(78, 176, 6, 12), "accent"),
  ...SLITS.map((s) => shape(s, "dark")),
  ...pair(rect(36, 562, 120, 590), "top"),
  // wings
  ...pair(WING_CORNICE, "top"),
  ...pair(rect(112, 336, 300, 342), "light"),
  ...pair(PLINTH, "top"),
  ...pair(rect(108, 576, 300, 590), "light"),
  // frieze and dentils
  shape(FRIEZE, "top"),
  shape(rect(266, 232, 734, 246), "light"),
  ...DENTILS.map((d) => shape(d, "top")),
  // fins
  ...FIN_SHAFTS.flatMap((fin) => both(fin).map((f) => shape(f, "top"))),
  ...FIN_X.flatMap((x, i) => pair(rect(x + 17, FIN_TOP[i] + 15, x + 26, 566), "light")),
  ...FIN_X.flatMap((x, i) => pair(rect(x + 8, FIN_TOP[i] + 44, x + 12, 540), "light")),
  ...FIN_X.flatMap((x, i) => [...pair(rect(x - 4, FIN_TOP[i] + 22, x + 30, FIN_TOP[i] + 29), "top"), ...pair(rect(x, FIN_TOP[i] + 29, x + 26, FIN_TOP[i] + 34), "mid")]),
  ...FIN_BASES.flatMap((b) => both(b).map((p) => shape(p, "top"))),
  // portal
  shape(PORTAL, "top"),
  shape(SOFFIT, "light"),
  shape(RECESS, "dark"),
];

/** The fan crown, drawn before its own shadows. */
export const HALL_CROWN: FacadeShape[] = [shape(CROWN_RIM, "top"), shape(CROWN, "light")];
export const HALL_CROWN_CLIP = path(CROWN);

/** Ribs of the fan, over the crown and its shadows. */
export const HALL_CROWN_FRONT: FacadeShape[] = [
  {
    d: [18, 40, 62, 90, 118, 140, 162]
      .map((deg) => {
        const a = (deg * Math.PI) / 180;
        return `M${r2(500 - Math.cos(a) * 70)} ${r2(212 - Math.sin(a) * 70)}L${r2(500 - Math.cos(a) * 122)} ${r2(212 - Math.sin(a) * 122)}`;
      })
      .join(""),
    stroke: "mid",
    width: 9,
  },
  ...pair(SHOULDER, "top"),
  ...pair(rect(356, 160, 374, 212), "light"),
];

const STEPS = Array.from({ length: 5 }, (_, i) => ({ x0: 386 - i * 46, x1: 614 + i * 46, y: 590 + i * 17 }));

export const HALL_STEPS: FacadeShape[] = STEPS.flatMap((s) => [shape(rect(s.x0, s.y, s.x1, s.y + 17), "mid"), shape(rect(s.x0, s.y, s.x1, s.y + 6), "top")]);

const WALL_CASTERS: Caster[] = [
  ...casters(both(WING_CORNICE), 24),
  ...casters(both(PLINTH), 12),
  { points: FRIEZE, depth: 24 },
  ...casters(DENTILS, 32),
  ...casters(FIN_SHAFTS.flatMap(both), 40),
  ...casters(FIN_BASES.flatMap(both), 48),
  { points: PORTAL, depth: 60 },
  ...casters(both(TOWER), 34),
  ...casters(both(TOWER_CAP), 44),
];

const CROWN_CASTERS: Caster[] = [...casters(both(SHOULDER), 40), { points: circle(HALL_EMBLEM.x, HALL_EMBLEM.y, HALL_EMBLEM.r + 6), depth: 34 }];

export interface HallShadows {
  wall: string;
  crown: string;
  windows: string;
  recess: string;
  steps: string;
}

export const HALL_RECESS_CLIP = path(RECESS);

export function hallShadows(light: FacadeLight): HallShadows {
  const dir = shadowDirection(light);
  // Each tread is shaded by the riser above it.
  const steps = STEPS.map((s, i) => {
    const above = STEPS[i - 1] ?? { x0: 424, x1: 576 };
    const drop = Math.min(11, dir.y * 12);
    const slide = dir.x * 30;
    return path([
      [above.x0, s.y + 6],
      [above.x1, s.y + 6],
      [above.x1 + slide, s.y + 6 + drop],
      [above.x0 + slide, s.y + 6 + drop],
    ]);
  }).join("");
  return {
    wall: castAll(WALL_CASTERS, light),
    crown: castAll(CROWN_CASTERS, light),
    windows: inset([...WINDOWS, ...OCULI], 16, light),
    recess: inset([RECESS], 60, light),
    steps,
  };
}

/**
 * The two door leaves, swung inward by `open` (0 shut, 1 at 30 degrees), and the light that falls
 * through the gap onto the steps.
 */
export function doorPaths(open: number): { left: string; right: string; detail: string; gap: string; spill: string } {
  const o = Math.min(1, Math.max(0, open));
  const angle = (o * 30 * Math.PI) / 180;
  // A leaf 53 wide seen in perspective: the free edge pulls toward the hinge and shrinks.
  const free = 53 * Math.cos(angle) - 22 * Math.sin(angle);
  const lift = 20 * Math.sin(angle);
  const top = 396;
  const bottom = 590;
  const leaf = (side: 1 | -1) => {
    const hinge = 500 - side * 53;
    const at = (u: number, v: number): Point => [hinge + side * free * u, top + lift * u + (bottom - top - lift * 2 * u) * v];
    const quad = (u0: number, v0: number, u1: number, v1: number) => path([at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]);
    return {
      face: quad(0, 0, 1, 1),
      detail: quad(0.16, 0.07, 0.84, 0.4) + quad(0.16, 0.47, 0.84, 0.64) + quad(0.16, 0.71, 0.84, 0.93) + path([at(0.88, 0.5), at(0.96, 0.5), at(0.96, 0.58), at(0.88, 0.58)]),
    };
  };
  const left = leaf(1);
  const right = leaf(-1);
  const gap = 53 - free;
  return {
    left: left.face,
    right: right.face,
    detail: left.detail + right.detail,
    gap: path([
      [500 - gap, top],
      [500 + gap, top],
      [500 + gap, bottom],
      [500 - gap, bottom],
    ]),
    spill: path([
      [500 - gap, 590],
      [500 + gap, 590],
      [500 + gap * 7, 690],
      [500 - gap * 7, 690],
    ]),
  };
}

const STEP_OUTLINES = STEPS.map((step) => rect(step.x0, step.y, step.x1, step.y + 17));

/** The whole building as one outline, for tinting it when the sun is low. All wound one way. */
export const HALL_SILHOUETTE = [
  ...both(WING),
  ...both(WING_CORNICE),
  CENTER,
  FRIEZE,
  CROWN_RIM,
  ...both(SHOULDER),
  ...both(TOWER),
  ...both(TOWER_CAP),
  ...both(LANTERN),
  ...both(LANTERN_DOME),
  ...both(rect(36, 562, 120, 590)),
  ...STEP_OUTLINES,
]
  .map((points) => path(signedArea(points) < 0 ? [...points].reverse() : points))
  .join("");

/* ------------------------------------------------------------------------------------ the dome */

/** Center and radius of the flower's heart, the dome scene's emblem. */
export const DOME_EMBLEM = { x: 500, y: 268, r: 27 } as const;
/** Where the walker's coin comes to rest, on the lower step of the base. */
export const DOME_COIN = { x: 642, y: 556 } as const;

export const DOME_GLASS = "M352 476V272a148 148 0 0 1 296 0V476a148 30 0 0 1-296 0Z";

const petalRing = (count: number, length: number, spread: number, turn: number) =>
  Array.from({ length: count }, (_, i) => {
    const a = turn + (i / count) * Math.PI * 2;
    const at = (r: number, offset: number) => `${r2(DOME_EMBLEM.x + Math.cos(a + offset) * r)} ${r2(DOME_EMBLEM.y + Math.sin(a + offset) * r)}`;
    return `M${at(16, -0.5)}C${at(length * 0.72, -spread)} ${at(length, -spread * 0.7)} ${at(length, 0)}C${at(length, spread * 0.7)} ${at(length * 0.72, spread)} ${at(16, 0.5)}Z`;
  }).join("");

export const DOME_PLANT: FacadeShape[] = [
  { d: "M418 476C440 438 470 428 500 428S566 440 584 476Z", fill: "shade" },
  { d: "M418 476C440 438 470 428 500 428C486 448 482 462 486 476Z", fill: "dark" },
  { d: "M498 436C500 398 522 372 514 340S494 298 500 268", stroke: "shade", width: 10 },
  { d: "M509 394C530 350 572 338 610 344C596 384 556 406 509 394Z", fill: "top" },
  { d: "M509 394C546 392 582 376 610 344C596 384 556 406 509 394Z", fill: "mid" },
  { d: "M505 420C480 384 440 378 402 390C420 424 462 438 505 420Z", fill: "top" },
  { d: "M505 420C468 420 434 410 402 390C420 424 462 438 505 420Z", fill: "mid" },
  { d: petalRing(6, 92, 0.52, -Math.PI / 2 + 0.52), fill: "mid" },
  { d: petalRing(6, 78, 0.56, -Math.PI / 2), fill: "top" },
  { d: petalRing(6, 44, 0.5, -Math.PI / 2 + 0.52), fill: "light" },
];

export interface DomeShade {
  /** Shadow of the whole display on the floor. */
  floor: string;
  /** Shaded side of the two base drums. */
  drums: string;
  /** Shadow of the flower head on the glass. */
  bloom: string;
  /** Sideways shift of the highlights on the glass. */
  shine: number;
}

interface Drum {
  rx: number;
  ry: number;
  top: number;
  bottom: number;
}

const DRUMS: Drum[] = [
  { rx: 196, ry: 34, top: 522, bottom: 566 },
  { rx: 170, ry: 30, top: 480, bottom: 522 },
];

const drumSide = ({ rx, ry, top, bottom }: Drum) => `M${500 - rx} ${top}V${bottom}A${rx} ${ry} 0 0 0 ${500 + rx} ${bottom}V${top}Z`;
const drumTop = ({ rx, ry, top }: Drum) => `M${500 - rx} ${top}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0Z`;

export const DOME_BASE: FacadeShape[] = DRUMS.flatMap((drum) => [
  { d: drumSide(drum), fill: "light" as const },
  { d: drumTop(drum), fill: "top" as const },
]);

export function domeShade(light: FacadeLight): DomeShade {
  const dir = shadowDirection(light);
  const side = dir.x >= 0 ? 1 : -1;
  // The terminator on each drum moves toward the lit side as the sun gets low and to the side.
  const reach = Math.min(0.9, 0.22 + Math.abs(dir.x) * 0.55);
  const drums = DRUMS.map(({ rx, ry, top, bottom }) => {
    const u = side * (1 - reach);
    const x = 500 + rx * u;
    const dip = ry * Math.sqrt(1 - u * u);
    const edge = 500 + side * rx;
    const foot = x - side * 30;
    const footDip = ry * Math.sqrt(Math.max(0, 1 - ((foot - 500) / rx) ** 2));
    return (
      `M${r2(x)} ${r2(top + dip)}L${r2(foot)} ${r2(bottom + footDip)}` +
      `A${rx} ${ry} 0 0 ${side > 0 ? 0 : 1} ${edge} ${bottom}V${top}A${rx} ${ry} 0 0 ${side > 0 ? 1 : 0} ${r2(x)} ${r2(top + dip)}Z`
    );
  }).join("");
  const cx = 500 + dir.x * 110;
  const cy = 574 + dir.y * 22;
  const rx = 200 + Math.abs(dir.x) * 50;
  const bx = DOME_EMBLEM.x + dir.x * 46;
  const by = DOME_EMBLEM.y + dir.y * 46;
  return {
    floor: `M${r2(cx - rx)} ${r2(cy)}a${r2(rx)} 36 0 1 0 ${r2(rx * 2)} 0a${r2(rx)} 36 0 1 0 ${r2(-rx * 2)} 0Z`,
    drums,
    bloom: `M${r2(bx - 80)} ${r2(by)}a80 80 0 1 0 160 0a80 80 0 1 0 -160 0Z`,
    shine: r2(-dir.x * 34),
  };
}

export interface WalkerPose {
  /** Horizontal position of the walker's body. */
  x: number;
  /** 1 facing left, -1 facing right. */
  face: 1 | -1;
  /** Leg swing in degrees. */
  swing: number;
  /** How high the body bobs. */
  bob: number;
  /** The coin, or null before it is out. */
  coin: { x: number; y: number; opacity: number } | null;
  /** True while the walker carries the coin. */
  carrying: boolean;
}

/** Seconds of one visit, including the empty pause after it. */
export const WALK_PERIOD = 12;
const WALK_STOP = 728;
const WALK_START = 1060;

/** The walker at `t` seconds: it walks in, sets a coin down and walks out again. */
export function walkerPose(t: number): WalkerPose {
  const s = ((t % WALK_PERIOD) + WALK_PERIOD) % WALK_PERIOD;
  const ease = (p: number) => p * p * (3 - 2 * p);
  const walking = s < 3 || (s > 5 && s < 8);
  const x = s < 3 ? WALK_START + (WALK_STOP - WALK_START) * ease(s / 3) : s <= 5 ? WALK_STOP : s < 8 ? WALK_STOP + (WALK_START - WALK_STOP) * ease((s - 5) / 3) : WALK_START;
  const step = walking ? Math.sin(s * 11) : 0;
  const toss = Math.min(1, Math.max(0, (s - 3.4) / 0.7));
  const fade = 1 - Math.min(1, Math.max(0, (s - 10) / 1.2));
  const hand = { x: WALK_STOP - 46, y: 548 };
  return {
    x: r2(x),
    face: s > 5 ? -1 : 1,
    swing: r2(step * 26),
    bob: r2(Math.abs(step) * 6),
    coin:
      s < 3.4 || fade <= 0
        ? null
        : { x: r2(hand.x + (DOME_COIN.x - hand.x) * toss), y: r2(hand.y + (DOME_COIN.y - hand.y) * toss - Math.sin(Math.PI * toss) * 46), opacity: r2(fade) },
    carrying: s < 3.4,
  };
}

/** The still walker, for reduced motion: it has arrived and left its coin. */
export const WALKER_REST: WalkerPose = { x: WALK_STOP, face: 1, swing: 8, bob: 0, coin: { x: DOME_COIN.x, y: DOME_COIN.y, opacity: 1 }, carrying: false };

/** The archive's own mark, an open book about 44 wide around 0,0. */
export const EMBLEM_MARK = "M-2-10C-8-17-16-17-22-14V13C-16 10-8 10-2 16ZM2-10C8-17 16-17 22-14V13C16 10 8 10 2 16Z";

/** The walker: a bookmark with feet, facing left, standing on 0,0. */
export const WALKER_BODY: FacadeShape[] = [
  { d: "M-29-112Q-29-124-17-124H17Q29-124 29-112V-24L0-40L-29-24Z", fill: "accent" },
  { d: "M9-124H17Q29-124 29-112V-24L9-35Z", fill: "dark", opacity: 0.3 },
  { d: "M-19-94a4.5 6.500 0 1 0 9 0a4.5 6.5 0 1 0-9 0ZM1-94a4.5 6.5 0 1 0 9 0a4.5 6.5 0 1 0-9 0Z", fill: "shade" },
  { d: "M-13-78Q-5-71 3-78", stroke: "shade", width: 3.5 },
  { d: "M-7-124a7 7 0 1 1 14 0Z", fill: "top" },
];
/** One leg, hanging from a hip at 0,0; the foot reaches y = 36. */
export const WALKER_LEG: FacadeShape[] = [
  { d: "M0 0V33", stroke: "shade", width: 7 },
  { d: "M0 34H-12", stroke: "top", width: 9 },
];
export const WALKER_HIPS = [
  { x: -11, y: -36 },
  { x: 11, y: -36 },
] as const;
export const WALKER_ARM: FacadeShape = { d: "M-24-62Q-44-58-46-40", stroke: "shade", width: 6 };
