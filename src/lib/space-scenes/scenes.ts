/**
 * Six space scenes on 64 by 16 dots, each one a gauge: the picture at value 0 to 1 is the
 * progress. Every scene is a function of (x, y, value) built once per frame. Pure and seeded,
 * so the same value, twinkle step and seed always give the same picture.
 */

import { createRandom, hashSeed } from "@/lib/random";

export type SpaceScene = "moon" | "eclipse" | "ringed" | "hole" | "comet" | "landing";

export const SPACE_SCENES: readonly SpaceScene[] = ["moon", "eclipse", "ringed", "hole", "comet", "landing"];

export const SPACE_COLS = 64;
export const SPACE_ROWS = 16;

/** Color numbers 1 and 2 are the two star colors and come from the component. */
export const SPACE_STAR = 1;
export const SPACE_GLINT = 2;

const INK = {
  moonDark: 3,
  moonLit: 4,
  crater: 5,
  halo: 6,
  sunCore: 7,
  sunMid: 8,
  sunEdge: 9,
  rim: 10,
  white: 11,
  coronaPale: 12,
  coronaWarm: 13,
  planetLight: 14,
  planetMid: 15,
  planetDark: 16,
  ringPale: 17,
  ringMid: 18,
  ringDim: 19,
  holeCream: 20,
  holePeach: 21,
  holeSalmon: 22,
  holeRed: 23,
  holeEmber: 24,
  blueWhite: 25,
  cometCyan: 26,
  cometBlue: 27,
  cometDeep: 28,
  gold: 29,
  rocketRed: 30,
  rocketWhite: 31,
  rocketGrey: 32,
  flame: 33,
  flameHot: 34,
  groundDash: 35,
  groundSolid: 36,
  dust: 37,
  dimSun: 38,
} as const;

/** Colors 3 and up, in the order of their numbers. */
export const SPACE_ART_COLORS: readonly string[] = [
  "#48485e", "#f7f3de", "#c9c3aa", "#f1e9b4",
  "#ffe58f", "#f8c450", "#ea9c33", "#66666f", "#ffffff", "#f8d4a8", "#ee893a",
  "#dc9a5c", "#b97a44", "#84552f", "#ecd9a8", "#c8b089", "#9c8a74",
  "#ffe6bc", "#f4aa76", "#e27b61", "#c43a27", "#d15c2e", "#cfe7ff",
  "#a9e5f5", "#6ea9ea", "#3871c9", "#ffd454",
  "#e8404b", "#f4f4f7", "#a2a2ad", "#f46b28", "#ffc955", "#585861", "#94949d", "#bab5aa", "#6a5436",
];

export interface SpaceFrame {
  /** Progress, 0 to 1. */
  value: number;
  /** The ending, 0 to 1. It only runs once the value is 1. */
  ending: number;
  /** Step of the slow clock that twinkles stars and moves textures. 0 is the still frame. */
  tick: number;
}

/** Color number at a cell, 0 for empty. */
export type SpacePaint = (x: number, y: number) => number;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** A fixed value in [0, 1) per cell, for broken edges and dust. */
function grain(x: number, y: number, salt = 0): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(salt | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

interface Star {
  x: number;
  y: number;
  phase: number;
  bright: boolean;
}

export interface SpaceStars {
  readonly list: readonly Star[];
  /** Cell index to star, for a quick lookup. */
  readonly at: ReadonlyMap<number, Star>;
}

/** Seeded stars, spread over a loose grid so they never clump. */
export function spaceStars(scene: SpaceScene, seed: number | string): SpaceStars {
  const random = createRandom(`${scene}:${hashSeed(seed)}`);
  const list: Star[] = [];
  for (let column = 0; column < 11; column++) {
    for (let band = 0; band < 2; band++) {
      if (random.chance(0.22)) continue;
      const x = Math.min(SPACE_COLS - 1, Math.floor(column * 5.8 + random.range(0, 5)));
      // The landing keeps the ground row clear.
      const y = Math.min(scene === "landing" ? SPACE_ROWS - 4 : SPACE_ROWS - 1, Math.floor(band * 8 + random.range(0, 8)));
      list.push({ x, y, phase: random.int(0, 11), bright: random.chance(0.2) });
    }
  }
  return { list, at: new Map(list.map((star) => [star.y * SPACE_COLS + star.x, star])) };
}

const starColor = (star: Star, tick: number) => {
  const flash = tick > 0 && Math.floor((tick + star.phase * 5) / 6) % 7 === 0;
  return flash !== star.bright ? SPACE_GLINT : SPACE_STAR;
};

function moon({ value, ending }: SpaceFrame): SpacePaint {
  const cx = lerp(9, 52, value);
  const cy = 8;
  const r = 6.9;
  // The lit share of the width is the value itself.
  const edge = 1 - 2 * value;
  const lamps = Math.round(ending * 24);
  const halo = new Set<number>();
  for (let i = 0; i < lamps; i++) {
    const a = -Math.PI / 2 + (i / 24) * Math.PI * 2;
    halo.add(Math.floor(cy + Math.sin(a) * 7.9) * SPACE_COLS + Math.floor(cx + Math.cos(a) * 9));
  }
  const craters: readonly (readonly [number, number, number])[] = [[1.6, -2.6, 1.3], [2.4, 2.2, 1.8], [-2.6, 1.2, 1.4], [-1.2, -3.4, 0.8], [-0.4, 3.8, 0.9]];
  return (x, y) => {
    const dx = x + 0.5 - cx;
    const dy = y + 0.5 - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 > r * r) return halo.has(y * SPACE_COLS + x) ? INK.halo : 0;
    // The terminator of a lit sphere: a half ellipse that sweeps from the right edge to the left.
    if (dx <= edge * Math.sqrt(Math.max(0, r * r - dy * dy))) return INK.moonDark;
    const crater = craters.some(([a, b, size]) => (dx - a) ** 2 + (dy - b) ** 2 <= size * size);
    return crater ? INK.crater : INK.moonLit;
  };
}

function eclipse({ value, ending, tick }: SpaceFrame): SpacePaint {
  const sx = 32;
  const cy = 8;
  const r = 6.4;
  const cx = lerp(15.5, sx, clamp01(value / 0.9));
  const burst = clamp01((value - 0.84) / 0.16);
  const total = value >= 0.895;
  const reach = lerp(8, 20, burst) + ending * 11;
  const rays = new Set<number>();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const long = (i + (tick >> 3)) % 2 === 0;
    for (const radius of long ? [8, 9] : [7.8]) rays.add(Math.floor(cy + Math.sin(a) * radius * 0.93) * SPACE_COLS + Math.floor(sx + Math.cos(a) * radius));
  }
  return (x, y) => {
    const dx = x + 0.5 - cx;
    const dy = y + 0.5 - cy;
    const moonR = Math.hypot(dx, dy);
    const sunR = Math.hypot(x + 0.5 - sx, dy);
    if (moonR <= r + 0.35) {
      if (total) {
        // Totality: a hard white rim, thicker on the side the disc came from last.
        return moonR > r - 1.5 + (dx < 0 ? 0.4 : 0) ? INK.white : 0;
      }
      if (moonR <= r - 0.75) return 0;
      if (sunR <= r) return INK.dimSun;
      return (x + y) % 2 === 0 || grain(x, y) > 0.45 ? INK.rim : 0;
    }
    if (burst > 0) {
      const out = Math.abs(x + 0.5 - sx) - 4;
      const far = clamp01(out / reach);
      const half = lerp(5.4, 7.9, ending) - Math.pow(far, 1.6) * 5 + (grain(x >> 1, 0, 7) - 0.5) * 2.2;
      if (out > 0 && out < reach && Math.abs(dy) < half) {
        const flow = x + (x < sx ? 1 : -1) * (tick >> 2);
        const density = lerp(0.74, 0.42, far);
        if (grain(flow, y, 3) < density) return far < 0.45 ? INK.coronaPale : INK.coronaWarm;
      }
      if (moonR <= r + 1.3 && grain(x, y, 5) < 0.55) return INK.coronaPale;
    }
    if (total) return 0;
    if (sunR <= r) return sunR < 2.8 ? INK.sunCore : sunR < 5 ? INK.sunMid : INK.sunEdge;
    return rays.has(y * SPACE_COLS + x) ? INK.sunMid : 0;
  };
}

function ringed({ value, ending }: SpaceFrame): SpacePaint {
  const cx = 32;
  const cy = 8;
  const r = 6.6;
  const cos = Math.cos(-0.19);
  const sin = Math.sin(-0.19);
  return (x, y) => {
    const dx = x + 0.5 - cx;
    const dy = y + 0.5 - cy;
    const u = dx * cos + dy * sin;
    const w = dy * cos - dx * sin;
    const planet = dx * dx + dy * dy <= r * r;
    const outer = Math.hypot(u / 27.5, w / 6.9);
    const inside = Math.hypot(u / 13.5, w / 2.5);
    const gap = Math.hypot(u / 22, w / 5);
    const band = outer <= 1 && inside >= 1 && Math.abs(gap - 1) > 0.06;
    if (band && !(planet && w < 0)) {
      // 0 at the left tip, over the back, round the right tip and across the front.
      const angle = (Math.atan2(w / 5, u / 22) + Math.PI) / (Math.PI * 2);
      const drawn = value >= 1 ? 1 : value - angle;
      if (value > 0 && drawn >= 0) {
        const glint = ending > 0 && ending < 1 && Math.abs(angle - ending) < 0.035;
        if (glint || (value < 1 && drawn < 0.014)) return INK.white;
        return gap > 1 ? INK.ringDim : gap > 0.82 ? INK.ringMid : INK.ringPale;
      }
    }
    if (!planet) return 0;
    const light = dx / r + (dy / r) * 0.35 + (grain(x, y, 9) - 0.5) * 0.18;
    return light < -0.25 ? INK.planetLight : light < 0.42 ? INK.planetMid : INK.planetDark;
  };
}

function hole({ value, ending, tick }: SpaceFrame, stars: SpaceStars): SpacePaint {
  const cx = 32;
  const cy = 8.2;
  const band = 10;
  const wide = lerp(7, 29, value);
  const thick = lerp(0.6, 4.6, value * value * 0.5 + value * 0.5);
  const heat = [INK.holeCream, INK.holePeach, INK.holeSalmon, INK.holeRed];
  const pulled = new Set<number>();
  const pull = value * value * 0.92;
  for (const star of stars.list) {
    const px = lerp(star.x + 0.5, cx, pull);
    const py = lerp(star.y + 0.5, cy, pull);
    if (Math.hypot(px - cx, py - cy) > 8.4) pulled.add(Math.floor(py) * SPACE_COLS + Math.floor(px));
  }
  return (x, y) => {
    const dx = x + 0.5 - cx;
    const dy = y + 0.5 - cy;
    const ax = Math.abs(dx);
    const d = Math.hypot(dx, dy);
    const off = y + 0.5 - band;
    // The flat disc: drawn over the shadow where it passes in front.
    const half = thick * (1 - clamp01((ax - 9) / (wide * 1.1)));
    const front = off > 0 && ax < 6 && value > 0.3;
    const ragged = ax > 9 ? (grain(x >> 1, y >> 1, 19) - 0.5) * 1.6 : 0;
    if (ax <= wide && Math.abs(off) <= half + ragged && (d > 5.4 || front)) {
      const loose = clamp01((ax - 6) / wide) * 0.4 + (value > 0.3 ? 0.17 : 0.05);
      const flow = x + (dx < 0 ? -1 : 1) * -(tick >> 1);
      if (grain(flow, y, 11) >= loose) {
        const step = ax < 8 ? 0 : ax < 13 ? 1 : ax < 20 ? 2 : 3;
        return heat[Math.max(step, value < 0.35 ? 1 : 0)];
      }
    }
    // The lensed arch over the top, and its thin echo underneath.
    if (dy < 0.6 && d > 4.5 && d <= 6.5 + value * 0.5) {
      if (ending > 0.2 && ending < 0.9 && dy < -4.4) return INK.blueWhite;
      return dx > 2.5 && dy > -4 ? INK.holeCream : value < 0.3 && dx < -3 ? INK.holeSalmon : INK.holePeach;
    }
    if (dy >= 0.6 && d > 5.2 && d <= 6.6) return dy > 3.6 ? INK.holeEmber : ax > 3 ? INK.holeSalmon : 0;
    if (ending > 0 && ending < 0.9 && ax < 1.5 && dy > 5.5 && dy < 5.5 + ending * 3) return INK.blueWhite;
    return pulled.has(y * SPACE_COLS + x) ? (grain(x, y, 2) > 0.5 ? SPACE_GLINT : SPACE_STAR) : 0;
  };
}

function comet({ value, ending, tick }: SpaceFrame): SpacePaint {
  const cx = lerp(9, 54, value);
  const cy = 8;
  const r = 3.9;
  const length = lerp(10, 58, value);
  const flash = ending > 0 ? Math.min(1, ending * 1.8) * (1 - Math.max(0, ending - 0.6) * 0.6) : 0;
  return (x, y) => {
    const dx = x + 0.5 - cx;
    const dy = y + 0.5 - cy;
    const d = Math.hypot(dx, dy);
    if (flash > 0) {
      // Four points, long ones sideways.
      const star = Math.pow(Math.abs(dx) / (12 * flash), 0.72) + Math.pow(Math.abs(dy) / (8.6 * flash), 0.72);
      if (star <= 1.12) return INK.white;
      const back = -dx;
      if (ending < 0.85 && back > 3 && back < 15 * flash && Math.abs(dy) < 9 * flash && grain(Math.floor(x / 2), Math.floor(y / 2), 21) < 0.34) return INK.gold;
    }
    if (d <= r) return INK.white;
    if (d <= r + 1.1 && dx < 0.5) return INK.cometCyan;
    const back = -dx;
    if (back > 0 && back < length) {
      const f = back / length;
      const wave = Math.sin(back * 0.3 - tick * 0.5) * Math.min(1.3, back / 16);
      const half = lerp(4.2, 1.2, Math.pow(f, 0.6));
      if (Math.abs(dy - wave) <= half) {
        const gaps = clamp01(f * 1.25 - 0.08) * lerp(0.2, 0.62, value) + (back > 4 ? 0.08 : 0);
        // The texture streams away from the head.
        if (grain(x + (tick >> 1), y, 13) >= gaps) return back < 6 || f < 0.18 ? INK.cometCyan : f < 0.55 ? INK.cometBlue : INK.cometDeep;
      }
    }
    return 0;
  };
}

/** Where the rocket's tail is and how far it leans, at a given progress. */
function flight(value: number) {
  const t = clamp01(value);
  return {
    x: lerp(8, 51, t),
    y: lerp(11.2, 14.8, t * t),
    lean: (Math.PI / 3.5) * Math.pow(1 - clamp01(t / 0.86), 1.1),
  };
}

function landing({ value, ending, tick }: SpaceFrame): SpacePaint {
  const rocket = flight(value);
  const ax = Math.sin(rocket.lean);
  const ay = -Math.cos(rocket.lean);
  const burning = ending < 0.4;
  const flicker = tick % 2;
  const trail = new Set<number>();
  for (let k = 1; k <= 22; k++) {
    const past = value - k * 0.045;
    if (past < 0) break;
    const at = flight(past);
    const jitter = (grain(k, 0, 17) - 0.5) * 2.4;
    const px = at.x + Math.sin(at.lean) * 5;
    const py = at.y - Math.cos(at.lean) * 5 + jitter;
    if (px >= 0 && py >= 0 && py < SPACE_ROWS - 2) trail.add(Math.floor(py) * SPACE_COLS + Math.floor(px));
  }
  const dust = clamp01((value - 0.72) / 0.28);
  const spread = 4 + dust * 9 + ending * 3;
  // How much of the dust is still in the air.
  const settle = 1 - ending * 0.7;
  return (x, y) => {
    const dx = x + 0.5 - rocket.x;
    const dy = y + 0.5 - rocket.y;
    const s = dx * ax + dy * ay;
    const q = Math.abs(dx * -ay + dy * ax);
    const ground = y === SPACE_ROWS - 1;
    if (!ground) {
      if (s >= 0 && s <= 11.4) {
        if (s > 8.4) {
          if (q <= 2.1 * ((11.4 - s) / 3) + 0.35) return INK.rocketRed;
        } else if (q <= 2.05) {
          if (Math.abs(s - 5.6) < 0.9 && q < 0.9) return INK.cometBlue;
          return s < 2.4 || q > 1.4 ? INK.rocketGrey : INK.rocketWhite;
        }
        if (s < 3 && q <= 3.6 - s * 0.55) return INK.rocketGrey;
      }
      if (burning && s < 0 && s > -4.5 - flicker && q <= 1.9 * (1 + s / 5.5)) return s > -2 ? INK.flameHot : INK.flame;
    }
    if (ending > 0 && !ground && y >= SPACE_ROWS - 3 && Math.abs(dx) < (y - (SPACE_ROWS - 4)) * 2.4 * ending) return INK.rocketGrey;
    if (dust > 0) {
      const away = Math.abs(dx) / spread;
      const height = (1 - away) * lerp(1.5, 5, dust) * (1 - ending * 0.2) + 1;
      const up = SPACE_ROWS - 1 - y;
      if (away < 1 && up <= height && !ground && grain(x, y, 31) < (0.72 - away * 0.2) * settle) return away < 0.35 ? INK.rocketGrey : INK.dust;
      // A few grains thrown clear of the mound.
      if (away < 1.15 && up < height + 4 && !ground && grain(x, y, 33) < 0.05 * settle) return INK.dust;
    }
    if (ground) {
      if (burning && value < 0.86 && Math.abs(dx) < 2.2) return INK.flame;
      if (dust > 0 && ending < 0.8 && Math.abs(dx) < spread) return INK.dust;
      // The ground behind the rocket is solid; ahead it is still dashes.
      if (value >= 1 || x + 0.5 < rocket.x) return INK.groundSolid;
      return x % 4 < 2 ? INK.groundDash : 0;
    }
    return trail.has(y * SPACE_COLS + x) ? SPACE_STAR : 0;
  };
}

const PAINTERS: Record<SpaceScene, (frame: SpaceFrame, stars: SpaceStars) => SpacePaint> = { moon, eclipse, ringed, hole, comet, landing };

/** The picture of one frame as two grids: color numbers and dot sizes. */
export function paintSpaceScene(scene: SpaceScene, frame: SpaceFrame, stars: SpaceStars, color: Uint8Array, size: Float32Array): void {
  const safe: SpaceFrame = { value: clamp01(frame.value || 0), ending: clamp01(frame.ending || 0), tick: Math.max(0, Math.floor(frame.tick) || 0) };
  const paint = PAINTERS[scene](safe, stars);
  for (let y = 0; y < SPACE_ROWS; y++) {
    for (let x = 0; x < SPACE_COLS; x++) {
      const i = y * SPACE_COLS + x;
      let ink = paint(x, y);
      let scale = 1;
      // The hole moves its own stars.
      if (!ink && scene !== "hole") {
        const star = stars.at.get(i);
        if (star) {
          ink = starColor(star, safe.tick);
          scale = 0.72;
        }
      } else if (ink === SPACE_STAR || ink === SPACE_GLINT) scale = 0.75;
      color[i] = ink;
      size[i] = scale;
    }
  }
}
