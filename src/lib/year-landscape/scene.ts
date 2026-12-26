/**
 * The drawing behind Dither Year Landscape (#288): a year of values as a pixel landscape, painted
 * into a plain pixel buffer at dot resolution. No DOM and no React, so it can be rendered anywhere.
 */

import { bayerThreshold } from "@/lib/glyph/bayer";

export type LandscapeTone = "season" | "night" | "snow";

/** Where a probe is looking: its column, the value level there and how far the weather has turned. */
export interface SceneProbe {
  /** Column in dots. */
  x: number;
  /** Value level 0–1 at that column. */
  level: number;
  /** 0 (the year's own weather) to 1 (fully this month's weather). */
  amount: number;
}

/** Progress of the four build stages, each 0–1. */
export interface SceneIntro {
  sky: number;
  rise: number;
  color: number;
  trees: number;
}

export interface SceneInput {
  /** Value level (0–1) per month. */
  levels: readonly number[];
  /** Last year's levels, drawn as a pale hill behind. */
  compare: readonly number[] | null;
  /** Water level; ground below it floods. */
  threshold: number | null;
  tone: LandscapeTone;
  probe: SceneProbe | null;
  /** The 12 fps clock. */
  step: number;
  intro: SceneIntro;
}

export const FINISHED: SceneIntro = { sky: 1, rise: 1, color: 1, trees: 1 };

/** A packed pixel for a little-endian RGBA buffer. */
function rgb(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return ((255 << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
}

/** Dark, base, light and rim shades of the ground at one value level. */
type Shades = [number, number, number, number];

interface Palette {
  /** Sky from the top to the horizon in dry weather, then in wet weather. */
  dry: number[];
  wet: number[];
  speck: number;
  /** Ground from the lowest value to the highest. */
  ground: Shades[];
  far: [number, number, number];
  past: [number, number];
  sun: [number, number, number];
  cloud: [number, number, number];
  rain: [number, number];
  water: [number, number, number];
  leaf: [number, number, number];
  trunk: number;
  shade: number;
  /** Ground while it rises, before its color arrives. */
  bare: [number, number];
}

const shades = (a: string, b: string, c: string, d: string): Shades => [rgb(a), rgb(b), rgb(c), rgb(d)];
const colors = (...list: string[]) => list.map(rgb);
const pair = (a: string, b: string): [number, number] => [rgb(a), rgb(b)];
const trio = (a: string, b: string, c: string): [number, number, number] => [rgb(a), rgb(b), rgb(c)];

const PALETTES: Record<LandscapeTone, Palette> = {
  season: {
    dry: colors("#c6dce0", "#d3e3df", "#e8ebdc", "#f5eed8"),
    wet: colors("#bdd3dc", "#c8dcde", "#dae6e0", "#e8ece0"),
    speck: rgb("#fbfaf0"),
    ground: [
      shades("#7d4c1c", "#99661f", "#c89232", "#e6b552"),
      shades("#86601b", "#a87e24", "#d3a938", "#ecc955"),
      shades("#56651f", "#76832a", "#a9ae3c", "#d0ca52"),
      shades("#265a33", "#357439", "#68a645", "#93c554"),
      shades("#123f34", "#1b5239", "#3d8244", "#76b44e"),
    ],
    far: trio("#8fb1b5", "#a8c5c3", "#c4d9d3"),
    past: pair("#cfd3b0", "#8f9874"),
    sun: trio("#f2a53a", "#f6c35c", "#fbf5de"),
    cloud: trio("#ffffff", "#d3e4ea", "#a9c6d3"),
    rain: pair("#5f8ea6", "#8db3c2"),
    water: trio("#3f7f9c", "#5f9fb6", "#d6eef0"),
    leaf: trio("#1f5a37", "#3d8140", "#7db64d"),
    trunk: rgb("#4a3320"),
    shade: rgb("#0f3328"),
    bare: pair("#a9bfb6", "#c2d2c8"),
  },
  night: {
    dry: colors("#0f1833", "#16213f", "#222c4d", "#36375a"),
    wet: colors("#0b1328", "#101c34", "#182742", "#24344d"),
    speck: rgb("#4b5a85"),
    ground: [
      shades("#35222c", "#4b2f34", "#70494a", "#98695c"),
      shades("#3a2c2a", "#544033", "#7c6042", "#a88955"),
      shades("#24322c", "#34483a", "#53694a", "#7d8f5c"),
      shades("#103234", "#18494a", "#2a6a5c", "#4f957a"),
      shades("#08262e", "#0e373e", "#1a5350", "#3b8a76"),
    ],
    far: trio("#1d2b4a", "#263659", "#324469"),
    past: pair("#3a466a", "#7482ac"),
    sun: trio("#f2ecd0", "#b9b79f", "#3d4465"),
    cloud: trio("#8794b8", "#566389", "#39456a"),
    rain: pair("#7d9cd0", "#4a679c"),
    water: trio("#1c3f70", "#2a578c", "#9fc4ee"),
    leaf: trio("#0c2b2a", "#174640", "#33705a"),
    trunk: rgb("#1c1418"),
    shade: rgb("#041619"),
    bare: pair("#27324f", "#313d5c"),
  },
  snow: {
    dry: colors("#c3cbdc", "#d2d7e3", "#e3e2e7", "#f1e9e4"),
    wet: colors("#b3bdd0", "#c2cbda", "#d1d8e2", "#e0e4e9"),
    speck: rgb("#ffffff"),
    ground: [
      shades("#6d4f3d", "#8a6a50", "#b39478", "#e6dacb"),
      shades("#7b6a5c", "#9d8b79", "#c6b8a4", "#f0eadf"),
      shades("#8793a0", "#a9b4bd", "#cfd5d6", "#f6f6f1"),
      shades("#7390b4", "#a9c0da", "#dbe6f1", "#ffffff"),
      shades("#4d6c9c", "#8eabd0", "#e7eff8", "#ffffff"),
    ],
    far: trio("#9aa9c2", "#b2bfd2", "#ccd5e0"),
    past: pair("#d9dbe6", "#8d96b2"),
    sun: trio("#f0b766", "#f6d3a0", "#fbf3e8"),
    cloud: trio("#fdfdff", "#d6dcea", "#a9b4cc"),
    rain: pair("#ffffff", "#f4f7ff"),
    water: trio("#6b8fb8", "#93b3d3", "#f2faff"),
    leaf: trio("#173c3c", "#2c5a54", "#f4f8fb"),
    trunk: rgb("#4b382e"),
    shade: rgb("#6a83ab"),
    bare: pair("#b9c2d3", "#d3dae6"),
  },
};

/** The two sky colors (top and horizon) a page can use around the canvas. */
export const SKY_TOP: Record<LandscapeTone, string> = { season: "#c6dce0", night: "#0f1833", snow: "#c3cbdc" };

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function hash(x: number, y = 0): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ 0x2545f491;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth 1D value noise. */
function noise(x: number, salt: number) {
  const i = Math.floor(x);
  const f = x - i;
  return mix(hash(i, salt), hash(i + 1, salt), f * f * (3 - 2 * f));
}

/** The column of each month's center. */
export function monthColumns(count: number, width: number): number[] {
  return Array.from({ length: count }, (_, i) => Math.floor(((i + 0.5) * width) / Math.max(1, count)));
}

/**
 * A monotone cubic through the monthly levels (Fritsch–Carlson), sampled once per column. It passes
 * through every month and never leaves the range of its two neighbors. Flat outside the ends.
 */
export function levelCurve(levels: readonly number[], width: number): Float32Array {
  const out = new Float32Array(width);
  const xs = monthColumns(levels.length, width);
  const n = levels.length;
  if (n === 0) return out;
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) slope.push((levels[i + 1] - levels[i]) / Math.max(1, xs[i + 1] - xs[i]));
  const tangent = levels.map((_, i) => {
    if (i === 0 || i === n - 1) return 0;
    const a = slope[i - 1];
    const b = slope[i];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  let k = 0;
  for (let x = 0; x < width; x++) {
    if (x <= xs[0]) out[x] = levels[0];
    else if (x >= xs[n - 1]) out[x] = levels[n - 1];
    else {
      while (x > xs[k + 1]) k++;
      const h = xs[k + 1] - xs[k];
      const t = (x - xs[k]) / h;
      const t2 = t * t;
      const t3 = t2 * t;
      out[x] =
        (2 * t3 - 3 * t2 + 1) * levels[k] +
        (t3 - 2 * t2 + t) * h * tangent[k] +
        (-2 * t3 + 3 * t2) * levels[k + 1] +
        (t3 - t2) * h * tangent[k + 1];
    }
  }
  return out;
}

/** The row of the ground for a value level. */
export function levelRow(level: number, height: number): number {
  return Math.round(height * 0.905 - clamp(level) * height * 0.255);
}

interface Cache {
  key: string;
  pixels: Uint32Array;
}

/** One landscape at a given size. Keeps the sky and the land between steps. */
export interface LandscapeScene {
  width: number;
  height: number;
  /** Paints a frame and returns its pixels (RGBA, one per dot). */
  render(input: SceneInput): Uint32Array;
}

export function createLandscapeScene(width: number, height: number): LandscapeScene {
  const size = width * height;
  const frame = new Uint32Array(size);
  const sky: Cache = { key: "", pixels: new Uint32Array(size) };
  const land: Cache = { key: "", pixels: new Uint32Array(size) };
  const top = new Int32Array(width);
  let curve: Float32Array = new Float32Array(width);
  // Sizes of things, from a scene about 290 dots wide.
  const unit = clamp(Math.min(width / 290, height / 180), 0.55, 1.6);

  const set = (buffer: Uint32Array, x: number, y: number, color: number) => {
    if (x >= 0 && x < width && y >= 0 && y < height) buffer[y * width + x] = color;
  };

  /** Where the sun stands: over the dry months, or over the probed one. */
  const sunAt = (input: SceneInput) => {
    let sum = 0;
    let weight = 0;
    const xs = monthColumns(input.levels.length, width);
    input.levels.forEach((level, i) => {
      const w = (1 - clamp(level)) ** 5 + 0.0005;
      sum += xs[i] * w;
      weight += w;
    });
    let x = clamp(sum / weight - width * 0.12, width * 0.14, width * 0.86);
    let y = height * 0.565;
    let wet = 0;
    if (input.probe) {
      const { amount, level } = input.probe;
      const px = input.probe.x;
      x = mix(x, clamp(px, width * 0.08, width * 0.92), amount);
      y = mix(y, height * 0.55 - Math.sin((Math.PI * px) / width) * height * 0.11, amount);
      wet = level * amount;
    }
    return { x, y, r: Math.max(4, Math.round(12 * unit * (1 - wet * 0.35))) };
  };

  const paintSky = (input: SceneInput, palette: Palette) => {
    const sun = sunAt(input);
    const probe = input.probe;
    const key = `${input.tone}|${Math.round(sun.x)}|${Math.round(sun.y)}|${sun.r}|${probe ? Math.round(probe.level * probe.amount * 20) : -1}|${Math.round(input.intro.sky * 24)}|${Array.from(curve, (v) => Math.round(v * 6)).join("")}`;
    if (key === sky.key) return;
    sky.key = key;
    const out = sky.pixels;
    const horizon = height * 0.72;
    for (let y = 0; y < height; y++) {
      const v = clamp((y - height * 0.08) / (horizon - height * 0.08)) * (palette.dry.length - 1);
      const base = Math.min(palette.dry.length - 2, Math.floor(v));
      for (let x = 0; x < width; x++) {
        const wet = probe ? mix(curve[x], probe.level, probe.amount) : curve[x];
        const row = smooth(0.3, 0.8, wet) > bayerThreshold(x + 3, y + 1, 8) ? palette.wet : palette.dry;
        // Widen each dithered step so the gradient reads as dots, not bands.
        const step = v - base > bayerThreshold(x, y, 8) ? base + 1 : base;
        let color = row[step];
        // A loose grain of bright specks in the middle of the sky.
        const band = smooth(height * 0.1, height * 0.3, y) * (1 - smooth(height * 0.62, horizon, y));
        if (y % 2 === 0 && (x + y) % 4 === 0 && hash(x, y) < band * 0.9) color = palette.speck;
        if (input.tone === "night" && y < horizon && hash(x, y + 977) > 0.996) color = palette.cloud[0];
        out[y * width + x] = input.intro.sky >= bayerThreshold(x, y, 8) ? color : palette.dry[0];
      }
    }
    if (input.intro.sky < 0.5) return;
    const night = input.tone === "night";
    const [core, mid, glow] = palette.sun;
    const reach = sun.r * 2.45;
    for (let y = Math.floor(sun.y - reach); y <= sun.y + reach; y++) {
      for (let x = Math.floor(sun.x - reach); x <= sun.x + reach; x++) {
        const d = Math.hypot(x + 0.5 - sun.x, y + 0.5 - sun.y);
        const t = bayerThreshold(x, y, 4);
        if (d < sun.r) {
          // At night the disc is a crescent.
          if (night && Math.hypot(x + 0.5 - sun.x - sun.r * 0.45, y + 0.5 - sun.y + sun.r * 0.3) < sun.r * 0.85) continue;
          set(out, x, y, core);
        } else if (d < sun.r * 1.72) {
          if (t < 0.85) set(out, x, y, glow);
          if (!night && bayerThreshold(x + 1, y + 2, 4) < 0.62 - ((d - sun.r) / sun.r) * 0.7) set(out, x, y, mid);
        } else if (d < reach) {
          const fade = 1 - (d - sun.r * 1.72) / (reach - sun.r * 1.72);
          if (t < fade * 0.8) set(out, x, y, glow);
          else if (!night && t > 0.93 && fade > 0.3) set(out, x, y, mid);
        }
      }
    }
  };

  const paintFar = (out: Uint32Array, palette: Palette, rise: number) => {
    const layers: [number, number, number, number, number][] = [
      // height of crest, roughness, color, second color, salt
      [0.7, 0.06, palette.far[1], palette.far[2], 11],
      [0.75, 0.075, palette.far[0], palette.far[1], 29],
    ];
    layers.forEach(([crest, rough, color, light, salt], layer) => {
      for (let x = 0; x < width; x++) {
        const u = x / unit;
        const bumps = noise(u / 34, salt) * 0.7 + noise(u / 11, salt + 1) * 0.22 + noise(u / 3, salt + 2) * 0.08;
        const from = Math.round(height * (crest + (bumps - 0.5) * rough * 2) + (1 - rise) * height * 0.25);
        for (let y = Math.max(0, from); y < height; y++) {
          const depth = (y - from) / (height * 0.14);
          // Ragged vertical brushwork, so the range has some grain.
          const streak = noise(u / 2.2, salt + 3) * 0.5 - 0.25;
          const t = bayerThreshold(x, y, 4);
          let pixel = depth + streak > t * 1.2 + 0.25 ? light : color;
          if (y === from) pixel = color;
          // The farthest crest lets the sky through.
          if (layer === 0 && depth < 0.25 && t > 0.8) continue;
          out[y * width + x] = pixel;
        }
      }
    });
  };

  const paintLand = (input: SceneInput, palette: Palette) => {
    const { intro, threshold } = input;
    const key = `${input.tone}|${Array.from(curve, (v) => Math.round(v * 500)).join(",")}|${input.compare?.join(",") ?? ""}|${threshold ?? ""}|${Math.round(intro.rise * 100)}|${Math.round(intro.color * 24)}`;
    if (key === land.key) return;
    land.key = key;
    const out = land.pixels;
    out.fill(0);
    paintFar(out, palette, smooth(0, 0.6, intro.rise));

    /** How far a column has risen: the left goes first. */
    const risen = (x: number) => smooth(0, 1, clamp((intro.rise - (x / width) * 0.45) / 0.55));
    const rowOf = (level: number, x: number) => Math.round(mix(height + 2, levelRow(level, height), risen(x)));

    if (input.compare) {
      const past = levelCurve(input.compare, width);
      for (let x = 0; x < width; x++) {
        const from = rowOf(past[x], x);
        for (let y = Math.max(0, from); y < height; y++) {
          if (y === from) {
            if (x % 4 < 3) out[y * width + x] = palette.past[1];
          } else if (bayerThreshold(x, y, 4) < 0.82) out[y * width + x] = palette.past[0];
        }
      }
    }

    const water = threshold === null ? height : levelRow(threshold, height);
    const stops = palette.ground.length - 1;
    for (let x = 0; x < width; x++) top[x] = rowOf(curve[x], x);
    for (let x = 0; x < width; x++) {
      const from = top[x];
      const level = clamp(curve[x]);
      const slope = (top[Math.min(width - 1, x + 3)] - top[Math.max(0, x - 3)]) / 6;
      for (let y = Math.max(0, from); y < height; y++) {
        const depth = y - from;
        const t = bayerThreshold(x, y, 4);
        if (intro.color < bayerThreshold(x + 2, y + 1, 8)) {
          out[y * width + x] = palette.bare[t < 0.5 ? 0 : 1];
          continue;
        }
        // Neighboring value colors are mixed dot by dot.
        // Clumps of dots from both neighbors, so the change of season has no edge.
        const patch = (noise((x + depth * 1.7) / (6 * unit), 53) - 0.5) * 0.7;
        const place = clamp(clamp((level - 0.25) / 0.68) * stops + patch * smooth(0.05, 0.3, level) * (1 - smooth(0.75, 0.95, level)), 0, stops);
        const low = Math.min(stops - 1, Math.floor(place));
        const shade = palette.ground[place - low > bayerThreshold(x + 1, y + 3, 4) ? low + 1 : low];
        const [dark, base, light, rim] = shade;

        // Field rows run along the crest and flatten and widen toward the front.
        const sink = depth / Math.max(1, height - from);
        const along = mix(from, height * 0.86, sink * 0.45);
        const wave = Math.sin(x / (19 * unit) + depth / (9 * unit)) * 1.6 + noise(x / (7 * unit), 5) * 1.4;
        const spacing = (6 + sink * 4.5) * unit;
        const rows = (y - along + wave) / spacing;
        const phase = rows - Math.floor(rows);
        const dash = hash(Math.floor(x / 3), Math.floor(rows));

        let pixel: number;
        if (depth === 0) pixel = rim;
        else if (depth < 6 * unit) pixel = t < 1 - depth / (6 * unit) ? rim : light;
        else if (phase < 0.2) pixel = dash > 0.2 && t < 0.92 - sink * 0.2 ? light : base;
        else if (phase < 0.44) pixel = t < 0.12 ? base : dark;
        else if (phase < 0.8) pixel = t < 0.86 ? base : dark;
        else pixel = t < 0.34 - sink * 0.2 ? light : base;
        // Slopes that turn from the light fall into shadow.
        if (depth > 2 && t < smooth(0.1, 0.9, slope) * 0.32 * (1 - sink)) pixel = dark;
        if (depth > 3 && t < sink * sink * 0.3) pixel = dark;
        if (hash(x, y) > 0.985) pixel = depth < 10 ? rim : light;
        // Snow lies in drifts along the field rows.
        if (input.tone === "snow" && depth > 1 && phase < 0.45 && noise(x / (8 * unit) + Math.floor(rows) * 17.3, 41) * 0.75 + level * 0.4 > 0.58 + t * 0.18) pixel = rim;
        out[y * width + x] = pixel;
      }
      // The valley floods where the ground sits below the water line.
      if (from > water && intro.color > 0) {
        for (let y = water; y < from && y < height; y++) {
          const t = bayerThreshold(x, y, 4);
          if (t > intro.color) continue;
          const deep = (y - water) / Math.max(3, height * 0.07);
          out[y * width + x] = y === water ? palette.water[2] : deep > t ? palette.water[0] : palette.water[1];
        }
      }
    }
  };

  /** Clouds gather where the values are high (or everywhere, for a good probed month). */
  const clouds = (input: SceneInput) => {
    const count = 10;
    return Array.from({ length: count }, (_, i) => {
      const drift = input.step * (0.1 + hash(i, 3) * 0.08);
      const span = width + 60 * unit;
      const x = ((((i + 0.2 + hash(i, 1) * 0.6) / count) * span + drift) % span) - 30 * unit;
      const column = Math.round(clamp(x, 0, width - 1));
      const local = curve[column];
      const wet = input.probe ? mix(local, input.probe.level, input.probe.amount) : local;
      const weight = smooth(0.42, 0.72, wet) * smooth(0.55, 1, input.intro.color);
      const y = height * (0.515 + (hash(i, 2) - 0.5) * 0.05);
      return { x, y, weight, seed: i };
    }).filter((c) => c.weight > 0.04);
  };

  const paintCloud = (cloud: { x: number; y: number; weight: number; seed: number }, palette: Palette) => {
    const [white, mid, deep] = palette.cloud;
    const scale = unit * (0.55 + cloud.weight * 0.6);
    const puffs: [number, number, number][] = [
      [-17, 2, 7],
      [-8, -2, 10],
      [3, -5, 12],
      [14, 0, 9],
      [22, 3, 6],
    ];
    const base = Math.round(cloud.y + 7 * scale);
    puffs.forEach(([dx, dy, radius], p) => {
      const r = radius * scale * (0.85 + hash(cloud.seed, p) * 0.3);
      const cx = cloud.x + dx * scale;
      const cy = cloud.y + dy * scale;
      for (let y = Math.floor(cy - r); y <= Math.min(base, cy + r); y++) {
        for (let x = Math.floor(cx - r); x <= cx + r; x++) {
          const ox = (x + 0.5 - cx) / r;
          const oy = (y + 0.5 - cy) / r;
          const d = Math.hypot(ox, oy);
          if (d > 1) continue;
          const t = bayerThreshold(x, y, 4);
          const under = smooth(-0.35, 0.95, oy + ox * 0.25 + (y - cloud.y) / (22 * scale));
          let color = under > t * 0.85 - 0.02 ? mid : white;
          // A grain of shadow in the white, so the cloud reads as dithered all over.
          if (color === white && oy > -0.45 && t > 0.9) color = mid;
          if (under > 0.6 && t < (under - 0.6) * 1.8) color = deep;
          if (y >= base - 2 * scale && t < 0.5) color = deep;
          // Thin clouds are lacy at the edge.
          if (d > 0.86 && t > 0.35 + cloud.weight * 0.5) continue;
          set(frame, x, y, color);
        }
      }
    });
  };

  const paintRain = (input: SceneInput, palette: Palette, list: { x: number; y: number; weight: number; seed: number }[]) => {
    const snow = input.tone === "snow";
    for (const cloud of list) {
      if (cloud.weight < 0.2) continue;
      const scale = unit * (0.55 + cloud.weight * 0.6);
      const start = cloud.y + 9 * scale;
      const fall = height * 0.21;
      const drops = Math.round(cloud.weight * (snow ? 24 : 22));
      for (let i = 0; i < drops; i++) {
        const along = (hash(cloud.seed, i + 40) * fall + input.step * (snow ? 0.7 : 3)) % fall;
        const y0 = Math.round(start + along);
        const x0 = Math.round(cloud.x + (hash(cloud.seed, i + 7) - 0.5) * 46 * scale - along * (snow ? 0.1 : 0.34));
        const color = palette.rain[i % 2];
        const length = snow ? 1 : Math.round((6 + (i % 3) * 2) * unit);
        for (let k = 0; k < length; k++) {
          const x = x0 - Math.floor(k / 2.6) + (snow ? Math.round(Math.sin((input.step + i * 9) / 6)) : 0);
          const y = y0 + k;
          if (x >= 0 && x < width && y < top[x]) set(frame, x, y, color);
        }
      }
    }
  };

  const paintTrees = (input: SceneInput, palette: Palette) => {
    const pine = input.tone === "snow";
    const spacing = Math.max(6, Math.round(10 * unit));
    for (let i = 0; i * spacing < width; i++) {
      const x = Math.round(i * spacing + hash(i, 61) * spacing * 0.7);
      if (x >= width) continue;
      // Trees grow with the value and wither as it falls.
      const fit = smooth(0.46, 0.9, curve[x]);
      if (fit <= 0 || hash(i, 62) > 0.4 + fit * 0.55) continue;
      const pop = smooth(0, 1, clamp(input.intro.trees * 1.8 - (x / width) * 0.8));
      const r = (2.6 + hash(i, 63) * 3.8) * unit * (0.45 + fit * 0.55) * pop;
      if (r < 1.2) continue;
      const ground = top[x] + 1 + Math.round(hash(i, 64) * 3 * unit);
      const sway = Math.round(Math.sin(input.step * 0.32 + i * 2.3) * 0.6);
      const trunk = Math.max(2, Math.round(r * 0.8));
      // Shadow on the ground, falling away from the sun.
      for (let dx = -Math.round(r * 0.6); dx <= Math.round(r * 1.7); dx++) {
        for (let dy = 0; dy <= 1; dy++) {
          const col = x + dx;
          if (col >= 0 && col < width && bayerThreshold(col, ground + dy, 2) < 0.6) set(frame, col, Math.max(top[col], ground) + dy, palette.shade);
        }
      }
      for (let k = 0; k <= trunk; k++) {
        set(frame, x, ground - k, palette.trunk);
        if (r > 4) set(frame, x + 1, ground - k, palette.trunk);
      }
      const [dark, base, light] = palette.leaf;
      if (pine) {
        const tall = Math.round(r * 2.6);
        for (let k = 0; k < tall; k++) {
          const half = Math.round((k / tall) * r * 1.1 + ((k % 3) - 1) * 0.4);
          const y = ground - trunk - tall + k + 2;
          for (let dx = -half; dx <= half; dx++) {
            const snowy = k % 3 === 0 && dx <= half * 0.4;
            set(frame, x + dx + (k < tall / 2 ? sway : 0), y, snowy ? light : dx > 0 ? dark : base);
          }
        }
        continue;
      }
      const cy = ground - trunk - r * 0.75;
      for (let y = Math.floor(cy - r); y <= cy + r; y++) {
        for (let px = Math.floor(x - r - 1); px <= x + r + 1; px++) {
          const ox = (px - x) / r;
          const oy = (y + 0.5 - cy) / r;
          // A slightly knobbly crown.
          if (Math.hypot(ox, oy) > 1 + (hash(px - x + 20, y - Math.round(cy) + i * 31) - 0.5) * 0.22) continue;
          const lit = -ox * 0.55 - oy * 0.85;
          const t = bayerThreshold(px - x + 16, y - Math.round(cy) + 16, 4);
          const color = lit > 0.25 + t * 0.55 ? light : lit > -0.55 + t * 0.6 ? base : dark;
          set(frame, px + sway, y, color);
        }
      }
    }
  };

  return {
    width,
    height,
    render(input) {
      const palette = PALETTES[input.tone];
      curve = levelCurve(input.levels, width);
      paintSky(input, palette);
      paintLand(input, palette);
      frame.set(sky.pixels);
      const list = clouds(input);
      for (const cloud of list) paintCloud(cloud, palette);
      const ground = land.pixels;
      for (let i = 0; i < size; i++) if (ground[i] !== 0) frame[i] = ground[i];
      for (let x = 0; x < width; x++) {
        top[x] = Math.round(mix(height + 2, levelRow(curve[x], height), smooth(0, 1, clamp((input.intro.rise - (x / width) * 0.45) / 0.55))));
      }
      paintRain(input, palette, list);
      paintTrees(input, palette);
      if (input.threshold !== null && input.intro.color >= 1) {
        // Glints that slide along the water.
        const water = levelRow(input.threshold, height);
        for (let row = 0; row < 4; row++) {
          const y = water + 1 + row * 3;
          for (let x = 0; x < width; x++) {
            if (y < top[x] - 1 && (x + Math.round(input.step * (row % 2 ? 0.5 : -0.5)) + row * 7 + width * 4) % 17 < 4 - row * 0.5) set(frame, x, y, palette.water[2]);
          }
        }
      }
      return frame;
    },
  };
}
