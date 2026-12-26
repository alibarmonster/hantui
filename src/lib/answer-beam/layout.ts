/**
 * Geometry and timing for a beam of page names: the trapezoid and its rough edge, the brick rows of
 * pills, where the matched pages sit, the scanning sweep and the hand-drawn outlines. Pure
 * functions only, so the server render and still-frame checks see the same picture as the page.
 */

import { createRandom } from "@/lib/random";

export const MAX_ROWS = 16;
/** Seconds between two found pills lighting up. */
export const LIGHT_STEP = 0.18;
/** One trip of the bright zone down and up, in seconds at speed 1. */
export const SWEEP_SECONDS = 2.8;
/** Text size the pill widths are estimated for. */
export const PILL_FONT = 11.5;

const PILL_GAP = 9;
const round = (v: number) => Math.round(v * 100) / 100;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export type PillShape = "round" | "block" | "lean-left" | "lean-right" | "hex";

export interface BeamPill {
  /** Stable key within its row. */
  key: string;
  /** Center, in row units from the middle of the beam. */
  x: number;
  width: number;
  /** Empty for a blank pill. */
  label: string;
  shape: PillShape;
  /** How much this pill brightens when the sweep passes, 0..1. */
  catch: number;
}

export interface BeamRow {
  /** Center line, px from the top of the beam. */
  y: number;
  /** Rows shrink toward the narrow end. */
  scale: number;
  /** Width after which the row repeats, in row units. */
  period: number;
  /** Drift in px per second at speed 1; neighbors go opposite ways. */
  drift: number;
  pills: BeamPill[];
}

export interface BeamHome {
  id: string;
  row: number;
  /** Center, px from the middle of the beam. */
  x: number;
  y: number;
  /** Width in row units; multiply by `scale` for px. */
  width: number;
  scale: number;
  shape: PillShape;
}

export interface Beam {
  rows: BeamRow[];
  homes: BeamHome[];
  /** Pill height in row units. */
  pillHeight: number;
  /** CSS `clip-path` for the beam, centered on its box. */
  clip: string;
  /** The same outline as points measured from the middle of the beam. */
  outline: [number, number][];
}

export interface BeamOptions {
  /** Width of the stage in px. */
  width: number;
  /** Height of the beam in px, from its top to behind the figure. */
  height: number;
  rows: number;
  /** Names for the ordinary pills. */
  fillers: readonly string[];
  /** Pages that will light up, in order. */
  matched: readonly { id: string; label: string }[];
  seed: number;
  /** How far down, as a share of the rows, the last match may sit. @default 0.56 */
  deepest?: number;
}

export function pillWidth(label: string): number {
  let em = 0;
  for (const ch of label) em += " .,:;'il".includes(ch) ? 0.3 : ch >= "A" && ch <= "Z" ? 0.67 : "mw".includes(ch) ? 0.84 : 0.56;
  return Math.round(em * PILL_FONT + 26);
}

/** Half the beam's width at `y`. */
export function beamHalf(width: number, height: number, y: number): number {
  const top = Math.min(width * 0.485, 310);
  const bottom = Math.max(62, top * 0.3);
  return lerp(top, bottom, Math.max(0, Math.min(1, y / height)));
}

function beamOutline(width: number, height: number, seed: number): [number, number][] {
  const random = createRandom(`beam-edge:${seed}`);
  const steps = 64;
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const y = (height * i) / steps;
    const half = beamHalf(width, height, y);
    const tooth = i % 2 === 0 ? 2 : -2;
    left.push([round(-half - tooth - random.range(-2.5, 2.5)), round(y)]);
    right.push([round(half + tooth + random.range(-2.5, 2.5)), round(y)]);
  }
  return [...left, ...right.reverse()];
}

const SHAPES: readonly PillShape[] = ["round", "round", "round", "block", "block", "lean-left", "lean-right", "hex"];

export function layoutBeam({ width, height, rows, fillers, matched, seed, deepest = 0.56 }: BeamOptions): Beam {
  const count = Math.max(3, Math.min(MAX_ROWS, Math.round(rows)));
  const random = createRandom(`beam:${seed}`);
  const scales = Array.from({ length: count }, (_, i) => round(lerp(1, 0.76, i / (count - 1))));
  const unit = height / scales.reduce((sum, s) => sum + s, 0);
  const pillHeight = round(Math.max(18, Math.min(27, unit * 0.78)));

  // Matches sit in the upper, wider half, on alternate sides.
  const taken = new Map<number, number>();
  const shown = matched.slice(0, count);
  shown.forEach((_, i) => {
    const share = shown.length === 1 ? 0.5 : i / (shown.length - 1);
    let row = Math.round((count - 1) * (deepest * (0.25 + 0.75 * share)));
    while (taken.has(row)) row = (row + 1) % count;
    taken.set(row, i);
  });

  const homes: BeamHome[] = [];
  let cursor = random.int(0, Math.max(0, fillers.length - 1));
  let top = 0;
  const built = scales.map((scale, r): BeamRow => {
    const pitch = unit * scale;
    const y = round(top + pitch / 2);
    top += pitch;
    const half = beamHalf(width, height, y) / scale;
    const period = Math.round(Math.max(half * 2 + 140, 320));
    const match = taken.has(r) ? shown[taken.get(r)!] : null;
    const segment: Omit<BeamPill, "key">[] = [];

    const make = (label: string): Omit<BeamPill, "key"> => ({
      x: 0,
      width: label ? pillWidth(label) : random.int(44, 64),
      label,
      shape: random.pick(SHAPES),
      catch: round(random.chance(0.28) ? random.range(0.6, 1) : random.range(0.08, 0.3)),
    });

    let start = -period / 2 + random.range(-30, 30);
    let used = 0;
    if (match) {
      const first = make(match.label);
      const limit = Math.max(0, half - first.width * 0.53 - 12);
      const x = round((taken.get(r)! % 2 === 0 ? -1 : 1) * limit * 0.6);
      start = x - first.width / 2;
      segment.push(first);
      used = first.width + PILL_GAP;
      homes.push({ id: match.id, row: r, x: round(x * scale), y, width: first.width, scale, shape: first.shape });
    }
    for (;;) {
      const blank = fillers.length === 0 || random.chance(0.11);
      const next = make(blank ? "" : fillers[cursor % fillers.length]);
      if (used + next.width + PILL_GAP > period) break;
      if (!blank) cursor += 1;
      segment.push(next);
      used += next.width + PILL_GAP;
    }
    const gap = PILL_GAP + (period - used) / Math.max(1, segment.length);

    let at = start;
    const placed = segment.map((pill) => {
      const next = { ...pill, x: round(at + pill.width / 2) };
      at += pill.width + gap;
      return next;
    });
    // Repeat to both sides so a drifting row never shows an end.
    const pills = [-1, 0, 1].flatMap((copy) =>
      placed
        .map((pill, i) => ({ ...pill, key: `${copy}:${i}`, x: round(pill.x + copy * period) }))
        .filter((pill) => pill.x + pill.width / 2 > -half - period && pill.x - pill.width / 2 < half),
    );
    return { y, scale, period, drift: round((r % 2 === 0 ? 1 : -1) * random.range(8, 17)), pills };
  });

  const outline = beamOutline(width, height, seed);
  const clip = `polygon(${outline.map(([x, y]) => `calc(50% ${x < 0 ? "-" : "+"} ${Math.abs(x)}px) ${y}px`).join(",")})`;
  return { rows: built, homes, pillHeight, clip, outline };
}

/** Height of the bright zone's center at `time` seconds: it goes down and comes back. */
export function sweepY(time: number, height: number): number {
  return height * (0.5 - 0.5 * Math.cos((time / SWEEP_SECONDS) * Math.PI * 2));
}

/** 0..1 light on a row from the bright zone. */
export function rowLight(y: number, sweep: number, height: number): number {
  const d = (y - sweep) / (height * 0.15);
  return Math.exp(-d * d);
}

/** The offset (a whole number of periods) a drifting row should come to rest on. */
export function restOffset(offset: number, period: number): number {
  return Math.round(offset / period) * period;
}

/** How long the question takes to type, in seconds. */
export function typingSeconds(query: string): number {
  return Math.max(0.5, Math.min(1.5, query.length * 0.032));
}

/** A head and shoulders seen from behind, in a 120 x 124 box, with a slightly uneven edge. */
export function figurePath(seed: number): string {
  const random = createRandom(`figure:${seed}`);
  const points: [number, number][] = [];
  const push = (x: number, y: number) => points.push([round(x + random.range(-0.9, 0.9)), round(y + random.range(-0.9, 0.9))]);
  push(8, 123);
  push(8, 100);
  push(9, 84);
  push(13, 72);
  push(21, 65);
  push(32, 61);
  push(43, 58);
  push(49, 53);
  // The head, from the left of the neck over the top to the right.
  for (let a = 130; a <= 410; a += 20) {
    const rad = (a * Math.PI) / 180;
    push(60 + Math.cos(rad) * 22, 30 + Math.sin(rad) * 24);
  }
  push(71, 53);
  push(77, 58);
  push(88, 61);
  push(99, 65);
  push(107, 72);
  push(111, 84);
  push(112, 100);
  push(112, 123);
  return `M${points.map((p) => p.join(" ")).join("L")}Z`;
}

/** Short grain strokes laid over the figure; clip them to its outline. */
export function figureGrain(seed: number): string {
  const random = createRandom(`grain:${seed}`);
  let d = "";
  for (let i = 0; i < 170; i++) {
    const x = round(random.range(8, 112));
    const y = round(random.range(6, 123));
    d += `M${x} ${y}l${round(random.range(3, 8))} ${round(random.range(-4, -1.5))}`;
  }
  return d;
}

/** A hand-drawn speech bubble in a 240 x 90 box stretched to fit, with its tail low on the left. */
export function bubblePath(seed: number): string {
  const random = createRandom(`bubble:${seed}`);
  const j = () => round(random.range(-1.6, 1.6));
  return [
    `M${18 + j()} ${8 + j()}Q${120 + j()} ${2 + j()} ${226 + j()} ${7 + j()}`,
    `Q${237 + j()} ${9 + j()} ${235 + j()} ${24 + j()}Q${233 + j()} ${46 + j()} ${235 + j()} ${66 + j()}`,
    `Q${236 + j()} ${80 + j()} ${222 + j()} ${81 + j()}Q${130 + j()} ${86 + j()} ${34 + j()} ${81 + j()}`,
    `L${2 + j()} ${86 + j()}L${20 + j()} ${66 + j()}Q${16 + j()} ${44 + j()} ${19 + j()} ${20 + j()}`,
    `Q${18 + j()} ${11 + j()} ${29 + j()} ${8 + j()}`,
  ].join("");
}
