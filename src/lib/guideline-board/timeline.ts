/**
 * Timing, texture, paths and color ramps for Guideline Board (#277). Pure functions: the component
 * supplies a clock and sizes and writes the results to the DOM and one canvas.
 */

import { mixOklch, hexToRgb, type Vec3 } from "@/lib/color";
import { createRandom } from "@/lib/random";

/** Seconds a slide takes to set itself up; clearing takes the same. */
export const BUILD_SECONDS = 1.2;
/** Empty beat between a slide clearing and starting again. */
export const REST_SECONDS = 0.35;
/** The messenger cells move one grid cell per step. */
export const STEP_SECONDS = 0.09;

export type StageKind = "rise" | "letter" | "shift" | "land" | "draw" | "pop" | "cell" | "fall" | "tint";

export interface StageStyle {
  opacity: string;
  transform: string;
  filter: string;
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const f = (n: number) => Math.round(n * 1000) / 1000;

/** Length of one full loop: build, hold, clear, rest. */
export const cycleSeconds = (hold: number) => BUILD_SECONDS * 2 + Math.max(0, hold) + REST_SECONDS;

/**
 * How present a piece is (0–1) at `time` on its slide's clock. It arrives at `at` over `length`
 * seconds; when looping it leaves `BUILD_SECONDS + hold` later, so pieces go in the order they came.
 */
export function presence(time: number, at: number, length: number, hold: number, loop: boolean): number {
  const t = loop ? time % cycleSeconds(hold) : time;
  const arrived = easeOut(clamp((t - at) / length));
  if (!loop) return arrived;
  const left = easeOut(clamp((t - at - BUILD_SECONDS - Math.max(0, hold)) / length));
  return arrived * (1 - left);
}

/** The inline styles for a staged piece. A finished piece has no styles at all. */
export function stageStyle(kind: StageKind, p: number): StageStyle {
  if (p >= 0.999) return { opacity: "", transform: "", filter: "" };
  const rest = 1 - p;
  const style: StageStyle = { opacity: String(f(p)), transform: "", filter: "" };
  if (kind === "rise") style.transform = `translateY(${f(rest * 8)}px)`;
  // Grey to ink (or grey to white on the cover) is a jump to a third, then up to full.
  if (kind === "letter" || kind === "shift") style.opacity = p <= 0.001 ? "0" : String(f(0.3 + 0.7 * p));
  if (kind === "letter") style.transform = `translateY(${f(rest * 6)}px)`;
  if (kind === "shift") style.transform = `translateX(${f(rest * 10)}px)`;
  if (kind === "land") style.transform = `scale(${f(1 + rest * 0.22)})`;
  if (kind === "draw") {
    style.transform = `scaleX(${f(p)})`;
    style.opacity = p <= 0.001 ? "0" : "";
  }
  if (kind === "pop") style.transform = `scale(${f(0.86 + 0.14 * p)})`;
  if (kind === "cell") style.transform = `scale(${f(0.55 + 0.45 * p)})`;
  if (kind === "fall") {
    style.transform = `translateY(${f(-rest * 140)}%)`;
    style.opacity = String(f(clamp(p * 1.6)));
  }
  if (kind === "tint") {
    style.opacity = String(f(clamp(p * 2)));
    style.filter = `saturate(${f(0.15 + 0.85 * p)}) brightness(${f(1 + rest * 0.45)})`;
  }
  return style;
}

export interface TextureCell {
  col: number;
  row: number;
  /** 0 (faint) to 3 (bright). */
  tone: number;
  /** When the cell lights up in the sweep from the right, 0–1. */
  order: number;
}

/**
 * The cover's pixel texture: two soft diagonal clouds of cells, one faint at the upper left and one
 * bright down the right side, broken up with seeded noise.
 */
export function textureCells(cols: number, rows: number, seed = 1): TextureCell[] {
  const random = createRandom(`guideline-${seed}`);
  const cells: TextureCell[] = [];
  const blob = (x: number, y: number, cx: number, cy: number, along: number, across: number) => {
    const u = (x - cx) * 0.62 - (y - cy) * 0.78;
    const v = (x - cx) * 0.78 + (y - cy) * 0.62;
    return Math.exp(-((u / along) ** 2) - (v / across) ** 2);
  };
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = col / cols;
      const y = row / rows;
      const wave = Math.sin(x * 23 + y * 11) * 0.5 + Math.sin(x * 9 - y * 27) * 0.5;
      const bright = blob(x, y, 0.87, 0.38, 0.62, 0.13) * 1.3;
      const faint = blob(x, y, 0.37, 0.3, 0.45, 0.12) * 0.68;
      const noise = random.next();
      const order = clamp((1 - x) * 0.85 + random.next() * 0.15);
      const value = Math.max(bright, faint) + wave * 0.12 + (noise - 0.5) * 0.45;
      if (value < 0.2) {
        if (noise > 0.985) cells.push({ col, row, tone: 1, order });
        continue;
      }
      // Speckle the hot core so it reads as light on the cells, not a flat fill.
      const heat = value + (random.next() - 0.5) * 0.3;
      const tone = faint > bright ? (heat > 0.5 ? 1 : 0) : heat > 0.86 ? 3 : heat > 0.58 ? 2 : heat > 0.34 ? 1 : 0;
      cells.push({ col, row, tone, order });
    }
  }
  return cells;
}

/** A closed walk over the grid in single steps, between seeded waypoints on the right side. */
export function messengerPath(cols: number, rows: number, seed: number): [number, number][] {
  const random = createRandom(`messenger-${seed}`);
  const point = (): [number, number] => [random.int(Math.floor(cols * 0.5), Math.max(Math.floor(cols * 0.5), cols - 4)), random.int(1, Math.max(1, Math.floor(rows * 0.7)))];
  const first = point();
  const stops = [first, point(), point(), point(), first];
  const path: [number, number][] = [first];
  let [x, y] = first;
  for (let i = 1; i < stops.length; i++) {
    const [tx, ty] = stops[i];
    while (x !== tx) path.push([(x += Math.sign(tx - x)), y]);
    while (y !== ty) path.push([x, (y += Math.sign(ty - y))]);
  }
  return path;
}

const hex = ([r, g, b]: Vec3) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

/** Six steps from a pale tint to a deep shade of one color, lightest first. */
export function colorRamp(value: string): string[] {
  const base = hexToRgb(value);
  const white: Vec3 = [255, 255, 255];
  const ink: Vec3 = [8, 8, 12];
  return [
    hex(mixOklch(base, white, 0.8)),
    hex(mixOklch(base, white, 0.55)),
    hex(mixOklch(base, white, 0.28)),
    hex(base),
    hex(mixOklch(base, ink, 0.24)),
    hex(mixOklch(base, ink, 0.5)),
  ];
}

/** Black or white, whichever reads better on the color. */
export function inkOn(value: string): "#000000" | "#ffffff" {
  const [r, g, b] = hexToRgb(value).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#000000" : "#ffffff";
}
