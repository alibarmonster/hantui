/**
 * Geometry and timing for a tunnel of text rings: how phrases share a circle, how deep each ring
 * sits, how the falling pills move and how the brushed background is stroked. Pure functions only,
 * so the same numbers drive the component, the server render and still-frame checks.
 */

import { createRandom } from "@/lib/random";

/** Ring text is laid out once on a circle of this radius and scaled per ring. */
export const RING_RADIUS = 1000;
/** Text size on that circle, in the same units. */
export const RING_FONT = 50;
/** Each ring is this much smaller than the one outside it. */
export const RING_RATIO = 0.72;
export const MAX_RINGS = 8;
export const MAX_PHRASES = 160;

const CIRCUMFERENCE = Math.PI * 2 * RING_RADIUS;
/** Smallest space between two phrases, with its dot in the middle. */
const MIN_GAP = RING_FONT * 2.1;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const round = (v: number) => Math.round(v * 100) / 100;

/** A rough advance width of `text` in a sans-serif face at `size`. */
export function textWidth(text: string, size: number): number {
  let em = 0;
  for (const ch of text) {
    if (" .,:;'!|il".includes(ch)) em += 0.29;
    else if ("fjrt()-/".includes(ch)) em += 0.38;
    else if ("mwMW@".includes(ch)) em += 0.84;
    else if (ch >= "A" && ch <= "Z") em += 0.65;
    else em += 0.55;
  }
  return em * size;
}

export interface RingItem {
  /** Index into the phrase list. */
  phrase: number;
  /** Center of the phrase, as a distance along the circle from 12 o'clock, clockwise. */
  offset: number;
  /** Same place in degrees. */
  angle: number;
}

export interface RingDot {
  /** Degrees clockwise from 12 o'clock. */
  angle: number;
  /** Which of the dot colors and shapes to use. */
  variant: number;
}

export interface Ring {
  items: RingItem[];
  dots: RingDot[];
}

/**
 * Fills each ring with phrases, walking the list from a seeded start so neighboring rings show the
 * same claims at different places, then spreads the leftover room evenly between them.
 */
export function layoutRings(texts: readonly string[], rings: number, seed: number): Ring[] {
  const count = Math.max(1, Math.min(MAX_RINGS, Math.round(rings)));
  if (texts.length === 0) return Array.from({ length: count }, () => ({ items: [], dots: [] }));
  const perRing = Math.floor(MAX_PHRASES / count);
  const random = createRandom(`ring-text:${seed}`);
  let cursor = random.int(0, texts.length - 1);

  return Array.from({ length: count }, () => {
    const chosen: { phrase: number; width: number }[] = [];
    let used = 0;
    while (chosen.length < perRing) {
      const phrase = cursor % texts.length;
      const width = textWidth(texts[phrase], RING_FONT);
      if (used + width + MIN_GAP > CIRCUMFERENCE && chosen.length > 0) break;
      chosen.push({ phrase, width });
      used += width + MIN_GAP;
      cursor += 1;
    }
    cursor += random.int(2, 7);
    const gap = Math.max(MIN_GAP, (CIRCUMFERENCE - chosen.reduce((sum, c) => sum + c.width, 0)) / chosen.length);
    const items: RingItem[] = [];
    const dots: RingDot[] = [];
    let at = gap / 2;
    for (const c of chosen) {
      const offset = at + c.width / 2;
      items.push({ phrase: c.phrase, offset: round(offset), angle: round((offset / CIRCUMFERENCE) * 360) });
      dots.push({ angle: round(((at + c.width + gap / 2) / CIRCUMFERENCE) * 360), variant: random.int(0, 11) });
      at += c.width + gap;
    }
    return { items, dots };
  });
}

export interface RingPose {
  /** Scale of the ring against the outermost resting size. */
  scale: number;
  opacity: number;
  /** 1 turns clockwise, -1 the other way. */
  direction: 1 | -1;
  /** 0 at the outside, larger is deeper. */
  depth: number;
}

/**
 * Where ring `index` sits after `flown` rings of travel. A ring that passes the innermost slot
 * returns to the outside while invisible, and picks the direction that keeps neighbors opposed.
 */
export function ringPose(index: number, count: number, flown: number): RingPose {
  const travel = index + flown + 0.5;
  const wraps = Math.floor(travel / count);
  const depth = travel - wraps * count - 0.5;
  const fade = smooth(-0.5, 0.05, depth) * (1 - smooth(count - 1.35, count - 0.5, depth));
  const dim = 1 - Math.max(0, depth) * 0.085;
  const parity = Math.abs(index - wraps * count) % 2;
  return {
    scale: Math.pow(RING_RATIO, depth),
    opacity: clamp01(dim * fade),
    direction: parity === 0 ? 1 : -1,
    depth,
  };
}

/** Degrees per second of ring `index` at speed 1. */
export function ringSpin(index: number): number {
  return 4.2 + ((index * 5) % 4) * 0.7;
}

/** Position of a phrase in ring units, for the lines that join a claim. */
export function ringPoint(angle: number, scale: number): { x: number; y: number } {
  const rad = (angle * Math.PI) / 180;
  return { x: round(Math.sin(rad) * RING_RADIUS * scale), y: round(-Math.cos(rad) * RING_RADIUS * scale) };
}

/* ------------------------------------------------------------------------------------- timeline */

/** One full round, in seconds at speed 1. */
export const CYCLE = 12;
/** A moment with every ring shown, used when still. */
export const HOLD_TIME = 6.5;

export interface CyclePhase {
  /** Seconds since this round began. */
  at: number;
  /** Opacity of the text ring in slot `depth` (0 outermost). */
  textAlpha(depth: number): number;
}

/** Text rings arrive from the outside in as the pills are swallowed, hold, then leave. */
export function cyclePhase(time: number, hasDrops: boolean): CyclePhase {
  if (!hasDrops) return { at: time, textAlpha: () => 1 };
  const at = ((time % CYCLE) + CYCLE) % CYCLE;
  return {
    at,
    textAlpha: (depth) => smooth(2.5 + Math.max(0, depth) * 0.14, 3.3 + Math.max(0, depth) * 0.14, at) * (1 - smooth(10.6, 11.5, at)),
  };
}

export interface PillPose {
  /** Offset from the vanishing point, in px. */
  x: number;
  y: number;
  /** Degrees. */
  rotate: number;
  scale: number;
  opacity: number;
}

const GRAVITY = 1500;
const DROP_START = 0.5;
const SWALLOW_START = 2.35;
const SWALLOW_END = 3.35;

/**
 * A pill at `at` seconds of the round: it falls under gravity onto the pile (first in the list at
 * the bottom), bounces once or twice, then spins and shrinks into the vanishing point.
 */
export function pillPose(index: number, count: number, at: number, ceiling: number, seed: number): PillPose {
  const random = createRandom(`pill:${seed}:${index}`);
  const jitterX = random.range(-26, 26);
  const tilt = random.range(-9, 9);
  const spin = random.range(160, 320) * (index % 2 === 0 ? 1 : -1);
  const restY = ((count - 1) / 2 - index) * 31;
  const from = -Math.max(120, ceiling);
  const t = at - DROP_START - index * 0.17;
  const hidden = { x: round(jitterX), y: round(from), rotate: round(tilt), scale: 1, opacity: 0 };
  if (t <= 0 || at >= SWALLOW_END) return hidden;

  const fall = restY - from;
  const impact = Math.sqrt((2 * fall) / GRAVITY);
  let y = from + 0.5 * GRAVITY * t * t;
  if (t >= impact) {
    let after = t - impact;
    let speed = GRAVITY * impact * 0.2;
    let air = (2 * speed) / GRAVITY;
    while (after > air && speed > 30) {
      after -= air;
      speed *= 0.35;
      air = (2 * speed) / GRAVITY;
    }
    y = speed > 30 ? restY - speed * after + 0.5 * GRAVITY * after * after : restY;
  }
  const landed = smooth(impact * 0.6, impact * 1.2, t);
  const sink = smooth(SWALLOW_START + index * 0.05, SWALLOW_END - (count - 1 - index) * 0.04, at);
  return {
    x: round(jitterX * (1 - sink)),
    y: round(y * (1 - sink)),
    rotate: round(tilt * landed + spin * sink * sink),
    scale: round(1 - sink * 0.95),
    opacity: round(1 - smooth(0.82, 1, sink)),
  };
}

/* ---------------------------------------------------------------------------- brushed rings */

export interface BrushStroke {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  /** 0..1, how strongly this stroke shows. */
  alpha: number;
}

/**
 * Short slanted brush marks laid around the gaps between text rings. `radius` is the outermost text
 * ring in px; strokes are centered on (0, 0).
 */
export function brushStrokes(radius: number, seed: number): BrushStroke[] {
  const random = createRandom(`brush:${seed}`);
  const strokes: BrushStroke[] = [];
  for (let k = -1; k < 11; k++) {
    // A band sits under each ring's text, with a dark gap between bands.
    const middle = radius * Math.pow(RING_RATIO, k + 0.06);
    const depth = middle * 0.17;
    if (middle < 6) break;
    const step = Math.max(2.4, Math.min(9, depth * 0.11));
    const count = Math.round((Math.PI * 2 * middle) / step);
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + random.range(-0.5, 0.5) * (step / middle);
      const lean = angle + 0.75;
      const reach = depth * random.range(0.24, 0.5);
      const r = middle + depth * random.range(-0.16, 0.16);
      const cx = Math.cos(angle) * r;
      const cy = Math.sin(angle) * r;
      strokes.push({
        x1: round(cx - Math.cos(lean) * reach),
        y1: round(cy - Math.sin(lean) * reach),
        x2: round(cx + Math.cos(lean) * reach),
        y2: round(cy + Math.sin(lean) * reach),
        width: round(step * random.range(1, 2)),
        alpha: round(random.range(0.3, 0.62)),
      });
    }
  }
  return strokes;
}

/** Outermost text ring radius in px for a stage of this size; outer rings may leave the frame. */
export function outerRadius(width: number, height: number): number {
  return Math.round(Math.min(Math.max(width, height) * 0.62, Math.min(width, height) * 0.74));
}
