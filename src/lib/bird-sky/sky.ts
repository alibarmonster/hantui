/**
 * The sky behind `DotBirdSignIn`: where the bird, the clouds and the clearing around the text go on the
 * shared dot grid, and the colors they use. Pure functions, no DOM.
 */

/** Most dots drawn at once; clouds give way to the bird. */
export const MAX_MARKS = 6000;
/** Widest bird box in cells, so a very large screen stays within `MAX_MARKS`. */
const MAX_FIT = 112;
/** Share of the bird box the bird covers at its widest. */
const BIRD_COVER = 0.43;
/** The container width (52rem) at which the sky and the card sit side by side. */
const WIDE_WIDTH = 832;
const BAND_HEIGHT = 220;
export const DOT_SHARE = 0.86;
export const STEP_INTERVAL = 1 / 20; // 20 fps stepped dot animation
export const IDLE_BEAT_SECONDS = 4.0;
export const PENDING_BEAT_SECONDS = 1.65;
export const RING_CYCLE_SECONDS = 9.0;
export const RING_DURATION_SECONDS = 1.25;
export const HEAD_BLEND_SECONDS = 0.28;
export const CLOUD_SPEED_PX = 9;
export const STILL_STEP = 2;
export const CLIMB = -40;

export const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
export const clamp01 = (v: number) => clamp(v, 0, 1);

/** Seeded value noise in [0, 1] that repeats every `period` lattice steps across. */
function cloudNoise(x: number, y: number, period: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const hash = (a: number, b: number) => {
    let h = Math.imul(a % period, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1) ^ seed;
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
  };

  const a = hash(ix, iy);
  const b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1);
  const d = hash(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/** Deterministic per-cell scatter angle/magnitude for pulse ring disturbance. */
export function cellHash(i: number, seed: number): number {
  let h = Math.imul(i + 1, 0x2c1b3c6d) ^ seed;
  h = Math.imul(h ^ (h >>> 15), 0x7feb352d);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/** A box in CSS px, measured from the top left of the section. */
export interface Area {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Where everything sits for one size of the section. */
interface Stage {
  /** Dot pitch in CSS px. */
  cell: number;
  cols: number;
  rows: number;
  /** True when the sky and the card sit side by side. */
  wide: boolean;
  /** Width of the visible sky in CSS px. */
  skyWidth: number;
  /** Side of the square bird box in cells. */
  fit: number;
  /** Center of the bird box in cells. */
  cx: number;
  cy: number;
  /** Top and bottom of the free sky, between the brand and the headline, in CSS px. */
  top: number;
  bottom: number;
}

/** Fits the grid and the bird into the sky that the card, brand and headline leave free. */
export function layoutStage(width: number, height: number, brand: Area | null, headline: Area | null): Stage {
  const safeW = Math.max(60, width);
  const safeH = Math.max(60, height);
  const wide = safeW >= WIDE_WIDTH;
  const skyWidth = wide ? safeW - Math.min(400, safeW * 0.44) : safeW;
  const skyHeight = wide ? safeH : Math.min(safeH, BAND_HEIGHT);

  const top = wide ? (brand?.bottom ?? 56) + 4 : 4;
  const bottom = wide ? Math.max(top + 200, (headline?.top ?? safeH - 200) - 2) : skyHeight - 4;
  const fitPx = wide ? Math.min(skyWidth * 0.82, (bottom - top) * 0.94) : Math.min(skyHeight - 28, safeW * 0.5);
  // About 96 cells across the bird box on wide screens, so the bird is 64 dots or more across.
  const cell = wide ? clamp(Math.floor(fitPx / 96), 4, 8) : clamp(Math.floor(fitPx / 52), 3, 6);
  const fit = clamp(Math.floor(fitPx / cell), 24, MAX_FIT);
  const centerX = wide ? skyWidth * 0.5 : safeW - fitPx * 0.5 - 12;
  const centerY = wide ? (top + bottom) / 2 : fitPx * 0.5 + 6;

  return {
    cell,
    cols: Math.ceil(safeW / cell),
    rows: Math.ceil(skyHeight / cell),
    wide,
    skyWidth,
    fit,
    cx: centerX / cell,
    cy: centerY / cell,
    top,
    bottom,
  };
}

/** 0 where clouds must stay away (brand, headline, card), 1 beside them, 2 in open sky. */
export function paintClearing(stage: Stage, keepOut: readonly Area[]): Uint8Array {
  const { cols, rows, cell, skyWidth } = stage;
  const out = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    const y = (r + 0.5) * cell;
    for (let c = 0; c < cols; c++) {
      const x = (c + 0.5) * cell;
      let near = Infinity;
      for (const area of keepOut) {
        const dx = Math.max(0, area.left - x, x - area.right);
        const dy = Math.max(0, area.top - y, y - area.bottom);
        near = Math.min(near, Math.hypot(dx, dy));
      }
      if (x > skyWidth || near < 18) continue;
      out[r * cols + c] = near < 56 ? 1 : 2;
    }
  }
  return out;
}

/**
 * The cloud layer for one stage: 0 empty, 1 faint, 2 bright. Long thin streaks that repeat across
 * the width, so drifting is only a column offset. Big skies get fewer streaks, not more dots.
 */
export function paintClouds(stage: Stage, clearing: Uint8Array, seed: number): Uint8Array {
  const { cols, rows, cell, fit } = stage;
  const density = new Float32Array(cols * rows);
  const span = cols * cell;
  const streaks = Math.max(2, Math.round(span / 150));
  const banks = Math.max(2, Math.round(span / 430));
  // How many open cells fall in each hundredth of density.
  const spread = new Uint32Array(101);
  for (let r = 0; r < rows; r++) {
    const y = r * cell;
    const share = r / rows;
    // Heavier along the top edge and near the horizon, open around the bird.
    const lift = Math.max(0, 0.22 - share) * 0.55 + Math.max(0, share - 0.7) * 0.4;
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const u = c / cols;
      const streak = cloudNoise(u * streaks, y / 13, streaks, seed);
      const wisp = cloudNoise(u * streaks * 4, y / 8, streaks * 4, seed ^ 0x2545f491);
      const bank = cloudNoise(u * banks, y / 78, banks, seed ^ 0x517cc1b7);
      density[i] = streak * 0.46 + wisp * 0.14 + bank * 0.4 + lift;
      if (clearing[i]) spread[Math.round(clamp01(density[i]) * 100)]++;
    }
  }

  // Raise the edge of the streaks until they fit in what the bird leaves over. The faint fringe
  // skips every other column, so about a third of the cells counted here stay empty.
  const budget = (MAX_MARKS - Math.round(BIRD_COVER * fit * fit)) * 1.5;
  let edge = 100;
  let count = 0;
  while (edge > 63 && count + spread[edge] <= budget) count += spread[edge--];
  const low = (edge + 1) / 100;

  const out = new Uint8Array(cols * rows);
  for (let i = 0; i < out.length; i++) {
    const r = Math.floor(i / cols);
    const c = i - r * cols;
    if (density[i] > low + 0.07) out[i] = 2;
    else if (density[i] > low) out[i] = c & 1 ? 0 : 1;
    // A sparse weave of single dots between the streaks.
    else if (density[i] > 0.5 && (c & 3) === 0 && (r & 3) === 0) out[i] = 1;
  }
  return out;
}

/** The palette in the order the mask classes and clouds use it (color number 1 is the first). */
export function birdPalette(dot: string, muted: string, ink: string): readonly string[] {
  const fade = (color: string, share: number) => `color-mix(in srgb, ${color} ${share}%, transparent)`;
  return [
    dot, // 1: outline
    fade(dot, 88), // 2: dense stripe
    fade(muted, 76), // 3: fine stripe
    fade(muted, 66), // 4: far wing
    fade(muted, 34), // 5: bright cloud
    fade(muted, 19), // 6: faint cloud
    ink, // 7: outline and dense stripe over the pale card
    fade(ink, 58), // 8: the rest of the bird over the card
  ];
}
