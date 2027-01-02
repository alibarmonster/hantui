/**
 * The pixel field behind Pixel Trail Swipe as pure functions: which code every cell holds while the
 * handle pulls the trail, while the black stamp spreads from the middle, and while the field
 * shuffles away. No DOM, so the same patterns can be painted on a canvas or rendered to a picture.
 */

/** How the pixels behind the handle are laid out. */
export type PixelTrailStyle = "wave" | "patch" | "streak";

/** Nothing: the track shows through. */
export const EMPTY = 0;
/** A cell of the black stamp. */
export const INK = 255;
/** Added to a color code for its pale tint. */
export const PALE = 100;

/*
 * A code is EMPTY, INK, `index + 1` for the full color at `index`, or `PALE + index + 1` for the
 * same color at reduced strength.
 */

/** What the trail looks like at one moment. Lengths are in cells. */
export interface TrailFrame {
  /** Which layout. */
  style: PixelTrailStyle;
  /** Columns of the whole field. */
  cols: number;
  /** Rows of the whole field. */
  rows: number;
  /** Number of colors in the list. */
  colors: number;
  /** The trail ends before this column. */
  front: number;
  /** Seconds the pattern has been flowing. */
  flow: number;
  /** Extra length of the streaks, from the speed of the swipe. */
  stretch: number;
  /** How far the pixels next to the handle may fall behind, 0 to 3. */
  lag: number;
  /** 1 or more: compresses the pattern toward the start, as the handle sucks it back. */
  squeeze: number;
  /** Seed of the layout. */
  seed: number;
}

/** The stamped end state. */
export interface StampFrame {
  /** Columns the handle covers at the right end. */
  handle: number;
  /** Half the width of the label in cells, kept free of pixels. */
  clear: number;
  /** Progress of the stamp from the middle outward, 0 to 1. */
  progress: number;
  /** Cells the left end of pixels reaches further and the right end reaches less. */
  breathe: number;
  /** Run two short dotted lights along the top and bottom rows, for the loader. */
  comet: boolean;
}

/** A float in [0, 1) that depends only on the three integers. */
function hash(a: number, b: number, salt: number): number {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul((salt | 0) + 1, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const mod = (value: number, by: number) => ((value % by) + by) % by;
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Value noise on an integer lattice, 0 to 1. */
function noise(x: number, y: number, salt: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const top = hash(ix, iy, salt) * (1 - fx) + hash(ix + 1, iy, salt) * fx;
  const bottom = hash(ix, iy + 1, salt) * (1 - fx) + hash(ix + 1, iy + 1, salt) * fx;
  return top * (1 - fy) + bottom * fy;
}

/** Width of one diagonal band of the wave, in cells. */
const BAND = 6;

/** The wave moves one cell at a time, this often. */
const WAVE_RATE = 7;

const waveShift = (frame: TrailFrame) => Math.floor(frame.flow * WAVE_RATE);

function waveColor(frame: TrailFrame, c: number, r: number): number {
  const u = c - waveShift(frame) + Math.round(r * 1.3) + frame.seed;
  let index = Math.floor(u / BAND);
  // The last cell and a half of a band is checkered into the next color.
  if (mod(u, BAND) >= BAND - 2 && ((c + r) & 1) === 1) index += 1;
  return mod(index, frame.colors);
}

const patchSize = (frame: TrailFrame) => Math.max(2, Math.round(frame.rows / 2));

function patchColor(frame: TrailFrame, c: number, r: number): number {
  const size = patchSize(frame);
  const bx = Math.floor((c + size - 2) / size);
  const by = Math.floor(r / size);
  const pick = (x: number) => Math.floor(hash(x, by, frame.seed + 7) * frame.colors);
  const index = pick(bx);
  return index === pick(bx - 1) ? (index + 1) % frame.colors : index;
}

function streakColor(frame: TrailFrame, r: number, comet: number): number {
  const step = hash(comet, r, frame.seed + 4) < 0.4 ? 1 : 0;
  return mod(Math.floor(r * 0.8) + 1 + step, frame.colors);
}

/** The full color the pattern has at a cell, whether or not the cell is lit. */
export function colorAt(frame: TrailFrame, c: number, r: number): number {
  if (frame.style === "patch") return patchColor(frame, c, r);
  if (frame.style === "streak") return streakColor(frame, r, 0);
  return waveColor(frame, c, r);
}

function waveCell(frame: TrailFrame, c: number, r: number, behind: number): number {
  const u = c - waveShift(frame);
  let density = noise(u / 4.5, r / 2.4, frame.seed) * 0.8 + hash(u, r, frame.seed + 1) * 0.2;
  // The field is thickest right behind the handle.
  if (behind <= 3) density += 0.1;
  const color = waveColor(frame, c, r) + 1;
  if (density < 0.31) return EMPTY;
  return density < 0.45 ? PALE + color : color;
}

function patchCell(frame: TrailFrame, c: number, r: number): number {
  const size = patchSize(frame);
  const bx = Math.floor((c + size - 2) / size);
  const by = Math.floor(r / size);
  const color = patchColor(frame, c, r) + 1;
  // Solid blocks and dithered blocks alternate, like a second, larger checker.
  if (((bx + by) & 1) === 0) return color;
  const odd = ((c + r) & 1) === 1;
  if (hash(bx, by, frame.seed + 11) < 0.5) return odd ? color : PALE + color;
  if (odd) return PALE + color;
  return hash(c, r, frame.seed + 13) < 0.6 ? EMPTY : PALE + color;
}

function streakCell(frame: TrailFrame, c: number, r: number, behind: number): number {
  // The stripe that hangs on the handle: every row has its own length.
  const attached = 2 + Math.floor(hash(r, 0, frame.seed + 2) * 5) + Math.round(frame.stretch * hash(r, 1, frame.seed + 2));
  const speed = 5 + hash(r, 2, frame.seed + 2) * 8;
  const u = c - Math.floor(frame.flow * speed) - Math.floor(hash(r, 3, frame.seed + 2) * 19);
  const period = 13 + Math.floor(hash(r, 4, frame.seed + 2) * 9);
  const comet = Math.floor(u / period);
  if (behind <= attached) {
    const color = streakColor(frame, r, 0) + 1;
    return behind <= attached * 0.7 ? color : PALE + color;
  }
  const length = Math.min(period - 1, 4 + Math.floor(hash(comet, r, frame.seed + 3) * 7) + Math.round(frame.stretch));
  // 0 at the head of the comet, which faces the handle.
  const fromHead = period - 1 - mod(u, period);
  if (fromHead >= length) return hash(c, r, frame.seed + 5) < 0.05 ? PALE + streakColor(frame, r, comet) + 1 : EMPTY;
  const color = streakColor(frame, r, comet) + 1;
  return fromHead < length * 0.58 ? color : PALE + color;
}

/** The code of one cell while the handle drags the trail. */
export function trailCell(frame: TrailFrame, c: number, r: number): number {
  // Pixels next to the handle fall behind a fast swipe, each row by its own amount.
  const front = frame.front - Math.round(frame.lag * (0.3 + 0.7 * hash(r, 5, frame.seed)));
  if (c >= front || frame.colors < 1) return EMPTY;
  const behind = front - c;
  const at = frame.squeeze > 1 ? Math.floor(c * frame.squeeze) : c;
  if (frame.style === "patch") return patchCell(frame, at, r);
  if (frame.style === "streak") return streakCell(frame, at, r, behind);
  return waveCell(frame, at, r, behind);
}

/**
 * Whether an end cell keeps its color: `t` runs from 0 at the very end to 1 where the pixels stop.
 * Nearly solid, then a checker, then a grid of dots, then a few strays.
 */
function keeps(t: number, edge: number, r: number, salt: number): boolean {
  const checker = ((edge + r) & 1) === 0;
  const grid = (edge & 1) === 0 && (r & 1) === 0;
  if (t < 0.14) return checker || hash(edge, r, salt) < 0.5;
  if (t < 0.58) return checker;
  if (t < 0.84) return grid;
  return grid && hash(edge, r, salt + 1) < 0.5;
}

function stampedCell(trail: TrailFrame, stamp: StampFrame, c: number, r: number): number {
  const right = trail.cols - stamp.handle;
  if (c >= right) return INK;
  const middle = trail.cols / 2;
  const color = colorAt(trail, c, r) + 1;

  if (stamp.comet && (r === 0 || r === trail.rows - 1) && (c & 1) === 0) {
    const head = Math.floor(trail.flow * 24 + (r === 0 ? 0 : right / 2)) % (right + 10);
    if (head - c >= 0 && head - c < 10) return color;
  }

  const leftReach = Math.max(
    0,
    Math.min(Math.min(16, Math.round(trail.cols * 0.32)) + stamp.breathe, Math.floor(middle - stamp.clear)),
  );
  const rightReach = Math.max(
    0,
    Math.min(Math.min(10, Math.round(trail.cols * 0.22)) - stamp.breathe, Math.floor(right - middle - stamp.clear)),
  );
  const jitter = (hash(c, r, trail.seed + 19) - 0.5) * 0.16;
  if (c < leftReach) return keeps(c / leftReach + jitter, c, r, trail.seed + 23) ? color : INK;
  const edge = right - 1 - c;
  // The right end sits beside the handle and is airier than the left: mostly the grid of dots.
  if (edge < rightReach) return keeps(0.4 + (edge / rightReach) * 0.6 + jitter, edge, r, trail.seed + 29) ? color : INK;
  return INK;
}

/**
 * The code of one cell while the black stamp spreads and afterwards. Cells flip from the middle
 * outward, one half of the checker a little before the other.
 */
export function stampCell(trail: TrailFrame, stamp: StampFrame, c: number, r: number): number {
  if (stamp.progress < 1) {
    const half = trail.cols / 2;
    const distance = Math.abs(c + 0.5 - half) / half;
    const threshold = distance * 0.68 + (((c + r) & 1) === 1 ? 0.24 : 0) + hash(c, r, trail.seed + 37) * 0.07;
    if (stamp.progress <= threshold) return trailCell(trail, c, r);
  }
  return stampedCell(trail, stamp, c, r);
}

/** Steps of the shuffle over the whole reset. */
const SHUFFLES = 8;

/**
 * The code of one cell during the reset, `q` from 0 to 1: the stamp breaks into shuffled black,
 * light and colored pixels, which then leave one by one.
 */
export function resetCell(trail: TrailFrame, stamp: StampFrame, q: number, c: number, r: number): number {
  if (hash(c, r, trail.seed + 17) < (q - 0.28) / 0.68) return EMPTY;
  if (hash(c, r, trail.seed + 31) > q * 5) return stampedCell(trail, { ...stamp, progress: 1 }, c, r);
  const step = Math.floor(q * SHUFFLES);
  const roll = hash(c >> 1, r, trail.seed + 101 + step) * 0.5 + hash(c, r, trail.seed + 131 + step) * 0.5;
  if (roll < 0.43) return INK;
  if (roll < 0.57) return EMPTY;
  // Colors stay in clumps that run along the rainbow from left to right.
  return mod(Math.floor((c + hash(c, r, trail.seed + 151 + step) * 4) / BAND), trail.colors) + 1;
}
