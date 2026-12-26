/**
 * The drawing behind Coin Drop Bank, as plain data: path strings with a color role each, plus a
 * few pure functions for the parts that move (tail, level line, chart bars). No React and no DOM,
 * so the same shapes can be rendered to a still picture by a script.
 *
 * Units are viewBox units of `BANK_VIEW`. The bank faces right and is lit from the upper right.
 */

/** Colors of the poster. Every shape names one of these. */
export interface CoinBankPalette {
  /** Card background above the horizon. */
  ground: string;
  /** Card background below the horizon. */
  floor: string;
  /** The long shadow on the floor and the inside of the slot. */
  shadow: string;
  /** Lit edges and top planes of the bank. */
  highlight: string;
  /** Lit side of the bank. */
  light: string;
  /** Mid tone of the bank. */
  mid: string;
  /** Shaded side of the bank. */
  dark: string;
  /** Coin face. */
  coin: string;
  /** Coin rim. */
  rim: string;
  /** Coin thickness, seen from the side. */
  edge: string;
  /** The level line in the belly, the progress bar and the focus ring. */
  accent: string;
  /** Text on the card. */
  text: string;
}

export const COIN_BANK_PALETTE: CoinBankPalette = {
  ground: "#0d3b42",
  floor: "#104249",
  shadow: "#062329",
  highlight: "#fff3e8",
  light: "#ffc3a1",
  mid: "#f59675",
  dark: "#c96556",
  coin: "#ffd66b",
  rim: "#f2ac3c",
  edge: "#9a601c",
  accent: "#b6f0a2",
  text: "#f4fbf7",
};

export type CoinBankRole = keyof CoinBankPalette;

export interface CoinBankShape {
  d: string;
  fill?: CoinBankRole;
  stroke?: CoinBankRole;
  width?: number;
  opacity?: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** A closed polygon from "x,y x,y …". */
const poly = (points: string) => `M${points.trim().split(/\s+/).join("L")}Z`;

/** An ellipse as a path. */
export function ellipsePath(cx: number, cy: number, rx: number, ry: number): string {
  return `M${r2(cx - rx)} ${r2(cy)}a${r2(rx)} ${r2(ry)} 0 1 0 ${r2(rx * 2)} 0a${r2(rx)} ${r2(ry)} 0 1 0 ${r2(-rx * 2)} 0Z`;
}

/** Width, top and height of the stage's viewBox. */
export const BANK_VIEW = { x: 12, y: 60, width: 540, height: 480 } as const;
/** Where the feet stand; squash and lean pivot here. */
export const GROUND_Y = 506;
/** Center of the slot. A coin disappears below its `y`. */
export const SLOT = { x: 248, y: 213 } as const;
/** Where a coin stands for a moment before it drops. */
export const HOVER = { x: 248, y: 128 } as const;
/** The two eyes, near one first. */
export const EYES = [
  { x: 371, y: 300, rx: 10.5, ry: 15 },
  { x: 425, y: 291, rx: 8, ry: 12.5 },
] as const;
/** Pivot of each ear, for the flick. */
export const EAR_PIVOT = { near: { x: 338, y: 240 }, far: { x: 404, y: 238 } } as const;
/** Top and bottom of the belly the level line travels between. */
export const BELLY = { top: 236, bottom: 462 } as const;

const BODY_OUTLINE =
  "106,304 124,254 166,216 228,194 308,190 376,206 424,240 450,292 452,352 432,406 388,446 314,468 222,466 160,442 118,398 101,350";

export const BODY_PATH = poly(BODY_OUTLINE);

/** The long shadow, thrown to the left of the feet. */
export const SHADOW_SHAPES: CoinBankShape[] = [
  { d: ellipsePath(236, 500, 196, 30), fill: "shadow" },
  { d: poly("150,474 400,506 372,530 142,534 44,512 84,484"), fill: "shadow" },
];

export const FAR_LEG_SHAPES: CoinBankShape[] = [
  { d: poly("196,430 230,430 230,488 196,488"), fill: "dark" },
  { d: poly("230,430 244,430 244,478 230,488"), fill: "mid" },
  { d: poly("394,420 424,420 424,484 394,484"), fill: "dark" },
  { d: poly("424,420 438,420 438,474 424,484"), fill: "mid" },
];

export const NEAR_LEG_SHAPES: CoinBankShape[] = [
  { d: poly("140,418 160,412 160,508 140,496"), fill: "dark" },
  { d: poly("160,424 196,436 196,508 160,508"), fill: "light" },
  { d: poly("330,436 350,440 350,508 330,496"), fill: "mid" },
  { d: poly("350,440 388,428 388,508 350,508"), fill: "highlight" },
];

export const FAR_EAR_SHAPES: CoinBankShape[] = [
  { d: poly("384,214 436,160 440,252 410,250"), fill: "dark" },
  { d: poly("374,210 428,156 436,160 384,214"), fill: "light" },
];

export const NEAR_EAR_SHAPES: CoinBankShape[] = [
  { d: poly("308,236 366,146 386,246"), fill: "mid" },
  { d: poly("292,226 352,140 366,146 308,236"), fill: "highlight" },
  { d: poly("330,230 362,180 372,236"), fill: "dark" },
];

/** The faceted body. Drawn clipped to nothing: every facet shares the outline's points. */
export const BODY_SHAPES: CoinBankShape[] = [
  { d: BODY_PATH, fill: "light" },
  // rear, turned away from the light
  { d: poly("106,304 124,254 158,256 186,322 194,410 160,442 118,398 101,350"), fill: "mid" },
  // belly
  { d: poly("101,350 118,398 160,442 222,466 314,468 388,446 432,406 344,434 258,440 174,412"), fill: "mid" },
  { d: poly("101,350 118,398 160,442 222,466 194,410"), fill: "dark" },
  // top cap
  { d: poly("124,254 166,216 228,194 308,190 376,206 424,240 390,252 326,232 232,234 158,256"), fill: "highlight" },
  // the hard shadow the near ear throws down the flank
  { d: poly("308,236 384,244 262,424 196,412"), fill: "mid" },
  // a crisp lit edge along the front of the face
  { d: poly("424,240 450,292 452,352 432,406 388,446 420,398 436,346 434,292"), fill: "highlight", opacity: 0.55 },
  { d: ellipsePath(350, 343, 15, 9), fill: "dark", opacity: 0.45 },
];

/** The slot, drawn inside a group that can open it (scale Y around `SLOT`). */
export const SLOT_SHAPES: CoinBankShape[] = [
  { d: poly("192,205 312,202 304,221 184,224"), fill: "shadow" },
  { d: poly("192,205 312,202 309,208 190,211"), fill: "dark" },
];

export const SNOUT_SHAPES: CoinBankShape[] = [
  { d: "M434 312H482A27 45 0 0 1 482 402H434Z", fill: "mid" },
  { d: "M434 312H482C470 318 462 328 458 340H434Z", fill: "highlight" },
  { d: ellipsePath(482, 357, 27, 45), fill: "highlight" },
  { d: "M470 342a4.5 4.500 0 0 1 9 0v22a4.5 4.5 0 0 1-9 0Z", fill: "dark" },
  { d: "M489 342a4.5 4.5 0 0 1 9 0v22a4.5 4.5 0 0 1-9 0Z", fill: "dark" },
];

/** A small closed mouth under the snout. */
export const MOUTH_SHAPE: CoinBankShape = { d: "M378 394Q398 410 422 402", stroke: "dark", width: 5 };

/**
 * The tail as a polyline. `open` 0 is curled tight, 1 is uncurled into a lazy wave.
 */
export function tailPath(open: number): string {
  const u = Math.min(1, Math.max(0, open));
  const steps = 34;
  let x = 112;
  let y = 322;
  // Leaves the rump heading left and a little up.
  let heading = Math.PI * 1.08;
  let d = `M${x} ${y}`;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const curled = 0.06 + 0.42 * t * t;
    const loose = 0.1 * Math.cos(t * Math.PI * 1.7);
    heading += curled * (1 - u) + loose * u;
    const step = 6.2 - 2.6 * t * (1 - u);
    x += Math.cos(heading) * step;
    y += Math.sin(heading) * step;
    d += `L${r2(x)} ${r2(y)}`;
  }
  return d;
}

/** A coin seen face on, radius 50 around 0,0. `edge` is drawn first, offset by the caller. */
export const COIN_EDGE_PATH = ellipsePath(0, 0, 50, 50);
export const COIN_SHAPES: CoinBankShape[] = [
  { d: ellipsePath(0, 0, 50, 50), fill: "highlight" },
  { d: ellipsePath(0, 0, 45, 45), fill: "rim" },
  { d: ellipsePath(0, 0, 35, 35), fill: "coin" },
  // our own mark: a mast and two waves
  { d: "M-3-22L17 6H-3Z", fill: "edge" },
  { d: "M-7-15L-18 6H-7Z", fill: "rim" },
  { d: "M-22 13Q-14 7-6 13T10 13T26 11", stroke: "edge", width: 5 },
];

/** A big coin lying at an angle, about 150 wide, around 0,0. */
export const TILTED_COIN_SHAPES: CoinBankShape[] = [
  { d: "M-72 0V16A72 40 0 0 0 72 16V0Z", fill: "edge" },
  { d: ellipsePath(0, 0, 72, 40), fill: "coin" },
  { d: ellipsePath(0, 0, 62, 33), fill: "rim" },
  { d: "M-5-23L26 6H-5Z", fill: "highlight" },
  { d: "M-11-15L-28 6H-11Z", fill: "coin" },
  { d: "M-34 14Q-21 7-8 14T18 14T40 11", stroke: "highlight", width: 5 },
];

export interface CoinBankBar {
  x: number;
  y: number;
  height: number;
}

/**
 * Faint bars mirrored around a center line, in a 1000 × 200 box. `history` sets their heights,
 * mirrored left to right; without it the heights follow a quiet fixed swell.
 */
export function chartBars(history: readonly number[] | undefined, count = 44): CoinBankBar[] {
  const data = history && history.length > 1 ? history : null;
  const max = data ? Math.max(1, ...data.map((v) => Math.abs(v))) : 1;
  return Array.from({ length: count }, (_, i) => {
    const half = count / 2;
    const u = (i < half ? i : count - 1 - i) / (half - 1);
    let level: number;
    if (data) {
      const at = u * (data.length - 1);
      const a = Math.floor(at);
      const b = Math.min(data.length - 1, a + 1);
      level = (Math.abs(data[a]) + (Math.abs(data[b]) - Math.abs(data[a])) * (at - a)) / max;
    } else {
      level = 0.78 - 0.62 * u + 0.22 * Math.sin(u * 9);
    }
    const up = i % count < half;
    const height = r2(8 + Math.max(0, level) * 86);
    return { x: r2(((i + 0.5) / count) * 1000), y: r2(up ? 100 - height : 100), height };
  });
}
