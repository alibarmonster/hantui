"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { cssColorToRgb, hexToRgb, observeTheme, type Vec3 } from "@/lib/color";
import { runCanvasLoop, type CanvasLoop } from "@/lib/glyph/canvas-loop";
import { getGlyphAtlas, loadGlyphFont, monoFontFamily, resolveCanvasColors, type GlyphAtlas } from "@/lib/glyph/glyph-atlas";
import { createRandom } from "@/lib/random";
import { cn } from "@/lib/utils";

/** The material on the upper part of a card. */
export type TextureId = "blocks" | "glyphs" | "mesh" | "shards" | "hive";

export interface TextureFieldProps {
  /** Which material to draw. @default "blocks" */
  texture?: TextureId;
  /** Background color of the material, as any CSS color. Each texture has its own default. */
  color?: string;
  /** Color of the lines, characters, tiles or dots. Defaults to the texture's own, or black or white against a custom `color`. */
  ink?: string;
  /** Second color: cube fronts, the densest characters, and tiles or dots under the pointer. */
  highlight?: string;
  /** Cell count multiplier, 0.5 to 2. Higher is finer. @default 1 */
  density?: number;
  /** How strongly the material answers, 0 to 1.5. @default 1 */
  strength?: number;
  /** Let a slow ghost pointer wander when no real one is there. @default true */
  idle?: boolean;
  /** Seed of the resting pattern. @default 1 */
  seed?: number;
  /** Blur and fade the lower part into `color`. @default false */
  melt?: boolean;
  /** Stop on the current frame. @default false */
  paused?: boolean;
  /** Additional classes for the box, which fills whatever size you give it. */
  className?: string;
}

export interface TextureTileCardsProps {
  /** Which material fills the upper part. @default "blocks" */
  texture?: TextureId;
  /** Card heading. @default "Stacks up." */
  title?: ReactNode;
  /** One line under the heading. */
  description?: ReactNode;
  /** Card color, as any CSS color. Each texture has its own default. */
  color?: string;
  /** Color of the lines, characters, tiles or dots. Defaults to the texture's own, or black or white against a custom `color`. */
  ink?: string;
  /** Second color: cube fronts, the densest characters, and tiles or dots under the pointer. */
  highlight?: string;
  /** Cell count multiplier, 0.5 to 2. Higher is finer. @default 1 */
  density?: number;
  /** Corner radius in px. @default 10 */
  radius?: number;
  /** How strongly the material answers, 0 to 1.5. @default 1 */
  strength?: number;
  /** Let a slow ghost pointer wander when no real one is there. @default true */
  idle?: boolean;
  /** Seed of the resting pattern. @default 1 */
  seed?: number;
  /** Stop the material on its current frame. @default false */
  paused?: boolean;
  /** Small label above the card, shown in square brackets. */
  label?: string;
  /** Background color of a padded stage around the card. Without it there is no stage. */
  stage?: string;
  /** Turns the whole card into one link with a focus ring; focus centers the effect. */
  href?: string;
  /** Additional classes for the outer element. */
  className?: string;
}

/* -------------------------------------------------------------------------- textures (no React) */

/** A real or ghost pointer in the field, in CSS px, with a weight from 0 to 1. */
export interface TexturePointer {
  x: number;
  y: number;
  weight: number;
}

/** What a material is told each frame. */
export interface TextureInput {
  /** Seconds to advance. */
  dt: number;
  /** Seconds the field has run. */
  time: number;
  pointers: readonly TexturePointer[];
  strength: number;
  /** Seconds since the last click, for the jelly wobble. */
  sinceClick: number;
  /** Jump to the goal without easing. */
  instant: boolean;
}

/** The three resolved colors of a material. */
export interface TextureColors {
  color: string;
  ink: string;
  highlight: string;
}

/** One material, laid out for a box of a fixed size. */
export interface Texture {
  /** Moves the material; returns true when nothing is left to settle. */
  update(input: TextureInput): boolean;
  /** Paints the whole box, background included, in CSS px. */
  draw(ctx: CanvasRenderingContext2D, colors: TextureColors, glyph?: GlyphBlit): void;
  /** Cell size in px, which the glyph atlas is built for. */
  readonly cell: number;
}

/** Draws one character of `TEXTURE_RAMP` in the ink (0) or highlight (1) color into a square cell. */
export type GlyphBlit = (glyph: number, color: 0 | 1, x: number, y: number) => void;

/** Characters from light to dense. */
export const TEXTURE_RAMP = [":", "o", "+", "*", "#", "@"] as const;

const MAX_CELLS = 1500;
const TAU = Math.PI * 2;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v: number) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};
/** Frame-rate independent share of the way to the goal. */
const approach = (dt: number, tau: number) => 1 - Math.exp(-dt / tau);

function cellSize(width: number, height: number, across: number, density: number): number {
  const wanted = width / (across * Math.min(2, Math.max(0.5, density)));
  return Math.max(6, wanted, Math.sqrt((width * height) / (MAX_CELLS * 0.8)));
}

function noise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const at = (a: number, b: number) => {
    let h = Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1) ^ seed;
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
  };
  const u = smooth(x - ix);
  const v = smooth(y - iy);
  const a = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * u;
  const b = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * u;
  return a + (b - a) * v;
}

/** Where the pointers pull a single spot (a dome, a dense patch) that rests at (x, y). */
function pulled(x: number, y: number, pointers: readonly TexturePointer[], strength: number) {
  let px = x;
  let py = y;
  for (const p of pointers) {
    const w = clamp01(p.weight * strength);
    px += (p.x - px) * w;
    py += (p.y - py) * w;
  }
  return { x: px, y: py };
}

/** Cubes standing out of a square grid, seen from the lower left. */
function blocksTexture(width: number, height: number, density: number, seed: number): Texture {
  const cell = cellSize(width, height, 23, density);
  const extra = Math.ceil(60 / cell) + 1;
  const cols = Math.ceil(width / cell) + extra;
  const rows = Math.ceil(height / cell) + extra;
  const count = cols * rows;
  const rest = new Float32Array(count);
  const rise = new Float32Array(count);
  // Neighbors rise to slightly different heights, so a raised patch still reads as cubes.
  const vary = new Float32Array(count);
  const random = createRandom(seed);
  const x = (i: number) => (i % cols) * cell;
  const y = (i: number) => (Math.floor(i / cols) - extra) * cell;

  for (let i = 0; i < count; i++) {
    const gx = i % cols;
    const gy = Math.floor(i / cols) - extra;
    // Clumps run up and to the right, thickest along the card's rising diagonal.
    const off = x(i) / width + y(i) / height - 0.98;
    const band = Math.exp(-((off / 0.5) ** 2));
    const clump = noise((gx - gy) / 5.5, (gx + gy) / 2.2, seed) * 0.62 + noise(gx / 2.1, gy / 2.1, seed + 9) * 0.38;
    const roll = random.next();
    const tall = random.next();
    vary[i] = 0.55 + random.next() * 0.6;
    const lift = clump + band * 0.34 - 0.69;
    if (lift > 0 && roll < 0.74) rest[i] = cell * (0.45 + tall * tall * 1.5 + lift * 2.2);
    else if (roll > 0.975) rest[i] = cell * (0.35 + tall * 0.5);
    rise[i] = rest[i];
  }

  return {
    cell,
    update({ dt, pointers, strength, instant }) {
      let still = true;
      for (let i = 0; i < count; i++) {
        let goal = rest[i];
        for (const p of pointers) {
          const d = Math.hypot(x(i) + cell / 2 - p.x, y(i) + cell / 2 - p.y);
          if (d < 110) goal = Math.max(goal, 60 * (1 - d / 110) ** 0.8 * vary[i] * p.weight * strength);
        }
        goal = Math.min(60, goal);
        const next = instant ? goal : rise[i] + (goal - rise[i]) * approach(dt, goal > rise[i] ? 0.09 : 0.55);
        if (Math.abs(goal - next) > 0.15) still = false;
        rise[i] = next;
      }
      return still;
    },
    draw(ctx, { color, ink, highlight }) {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = ink;
      ctx.lineJoin = "round";
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      for (let gx = 0; gx <= cols; gx++) {
        ctx.moveTo(gx * cell, 0);
        ctx.lineTo(gx * cell, height);
      }
      for (let gy = 0; gy * cell <= height; gy++) {
        ctx.moveTo(0, gy * cell);
        ctx.lineTo(width, gy * cell);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;

      const s = cell;
      const slice = 3.2;
      // The nearer a part is to the viewer, the higher it stands, so draw in slices from the
      // floor up: every cube's walls for this slice, then the fronts that end inside it.
      for (let from = 0; from < 60 * 0.74; from += slice) {
        ctx.beginPath();
        let standing = 0;
        for (let i = 0; i < count; i++) {
          const h = rise[i] * 0.74;
          if (h < 0.8 || h <= from) continue;
          standing++;
          const to = Math.min(h, from + slice);
          const bx = x(i);
          const by = y(i);
          ctx.moveTo(bx - to, by + to);
          ctx.lineTo(bx - to + s, by + to);
          ctx.lineTo(bx - from + s, by + from);
          ctx.lineTo(bx - from, by + from);
          ctx.closePath();
        }
        if (standing === 0) break;
        ctx.fillStyle = color;
        ctx.fill();
        ctx.stroke();

        // The side turned away from the light.
        ctx.fillStyle = ink;
        ctx.beginPath();
        for (let i = 0; i < count; i++) {
          const h = rise[i] * 0.74;
          if (h < 0.8 || h <= from) continue;
          const to = Math.min(h, from + slice);
          const bx = x(i);
          const by = y(i);
          ctx.moveTo(bx - to + s, by + to);
          ctx.lineTo(bx - from + s, by + from);
          ctx.lineTo(bx - from + s, by + from + s);
          ctx.lineTo(bx - to + s, by + to + s);
          ctx.closePath();
        }
        ctx.fill();
        // Closes the hairline seams between slices, so the side stays solid.
        ctx.stroke();

        for (let i = 0; i < count; i++) {
          const h = rise[i] * 0.74;
          if (h < 0.8 || h <= from || h > from + slice) continue;
          ctx.fillStyle = highlight;
          ctx.fillRect(x(i) - h, y(i) + h, s, s);
          ctx.strokeRect(x(i) - h, y(i) + h, s, s);
        }
      }
    },
  };
}

/** A grid of characters, dense in a round patch that follows the pointer. */
function glyphsTexture(width: number, height: number, density: number, seed: number): Texture {
  const cell = cellSize(width, height, 24, density);
  const cols = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  const left = (width - cols * cell) / 2;
  let spot = { x: width / 2, y: height * 0.5 };
  let stir = 0;
  let step = 0;

  return {
    cell,
    update({ dt, time, pointers, strength, instant }) {
      const goal = pulled(width / 2, height * 0.5, pointers, strength);
      const share = instant ? 1 : approach(dt, 0.14);
      const moved = Math.hypot(goal.x - spot.x, goal.y - spot.y);
      spot = { x: spot.x + (goal.x - spot.x) * share, y: spot.y + (goal.y - spot.y) * share };
      const wanted = Math.min(1, pointers.reduce((sum, p) => sum + p.weight, 0)) * Math.min(1, strength);
      stir = instant ? wanted : stir + (wanted - stir) * approach(dt, 0.2);
      // Eight steps a second reads as characters being re-typed, without flicker.
      step = Math.floor(time * 8);
      return moved < 0.4 && stir < 0.01;
    },
    draw(ctx, { color }, glyph) {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, width, height);
      if (!glyph) return;
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const x = left + col * cell;
          const y = row * cell;
          const d = Math.hypot(x + cell / 2 - spot.x, (y + cell / 2 - spot.y) * 1.08);
          const value = 1.04 - d / (width * 0.66) + (noise(col / 2.4, row / 2.4, seed) - 0.5) * 0.3;
          let index = Math.floor(value * TEXTURE_RAMP.length);
          if (stir > 0.05 && d < width * 0.42) index += Math.round(Math.sin(step * 0.9 - d * 0.11) * 0.62 * stir);
          index = Math.max(0, Math.min(TEXTURE_RAMP.length - 1, index));
          ctx.globalAlpha = 0.6 + index * 0.08;
          glyph(index, index >= 5 ? 1 : 0, x, y);
        }
      }
      ctx.globalAlpha = 1;
    },
  };
}

/** A wire net in perspective with a soft dome in it. */
function meshTexture(width: number, height: number, density: number): Texture {
  const horizon = -height * 0.5;
  const depthAt = (y: number) => (height - horizon) / (y - horizon);
  // Starts well below the frame, so the dome never lifts the loose line ends into view.
  const near = depthAt(height * 1.7);
  const far = depthAt(-height * 0.1);
  const focal = width;
  const camera = (height - horizon) / focal;
  const spacing = 0.12 / Math.min(2, Math.max(0.5, density));
  const samples = 60;
  let spot = { x: width / 2, y: height * 0.34 };
  let lift = 1;
  let swell = 1;

  return {
    cell: (spacing * focal) / 2,
    update({ dt, pointers, strength, sinceClick, instant }) {
      const goal = pulled(width / 2, height * 0.34, pointers, strength);
      const share = instant ? 1 : approach(dt, 0.16);
      const moved = Math.hypot(goal.x - spot.x, goal.y - spot.y);
      spot = { x: spot.x + (goal.x - spot.x) * share, y: spot.y + (goal.y - spot.y) * share };
      const jelly = instant || sinceClick > 1.6 ? 0 : Math.exp(-sinceClick * 2.6) * Math.sin(sinceClick * 16);
      lift = 1 + jelly * 0.45;
      swell = 1 - jelly * 0.18;
      return moved < 0.4 && (instant || sinceClick > 1.6);
    },
    draw(ctx, { color, ink }) {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, width, height);
      const rise = height * 0.37;
      const depth = depthAt(Math.min(height * 1.05, Math.max(height * 0.08, spot.y) + rise));
      const centerX = ((spot.x - width / 2) * depth) / focal;
      const tall = ((rise * depth) / focal) * lift;
      const sigma = ((width * 0.3 * depth) / focal) * swell;
      const reach = (width / 2 / focal) * far;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 0.95;
      ctx.globalAlpha = 0.88;
      ctx.beginPath();
      for (const slope of [1, -1]) {
        const first = Math.floor((-reach - (slope > 0 ? far : -near)) / spacing);
        const last = Math.ceil((reach - (slope > 0 ? near : -far)) / spacing);
        for (let line = first; line <= last; line++) {
          let drawing = false;
          for (let s = 0; s <= samples; s++) {
            // Even steps on screen, not in depth.
            const z = 1 / (1 / far + (1 / near - 1 / far) * (s / samples));
            const wx = line * spacing + slope * z;
            const sx = width / 2 + (focal * wx) / z;
            if (sx < -40 || sx > width + 40) {
              drawing = false;
              continue;
            }
            const d2 = (wx - centerX) ** 2 + ((z - depth) * 0.8) ** 2;
            const sy = horizon + (focal * (camera - tall * Math.exp(-d2 / (sigma * sigma)))) / z;
            if (drawing) ctx.lineTo(sx, sy);
            else ctx.moveTo(sx, sy);
            drawing = true;
          }
        }
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    },
  };
}

/** Square tiles that lose their corners around a dark hole. */
function shardsTexture(width: number, height: number, density: number, seed: number): Texture {
  const cell = cellSize(width, height, 12, density);
  const cols = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  const count = cols * rows;
  const left = (width - cols * cell) / 2;
  const rest = new Float32Array(count);
  const loss = new Float32Array(count);
  const near = new Float32Array(count);
  const corner = new Uint8Array(count);
  const random = createRandom(seed);
  for (let i = 0; i < count; i++) {
    const x = left + ((i % cols) + 0.5) * cell;
    const y = (Math.floor(i / cols) + 0.5) * cell;
    const d = Math.hypot(x - width / 2, y - height * 0.47) / width + (noise(x / cell / 1.6, y / cell / 1.6, seed) - 0.5) * 0.16;
    const roll = random.next();
    corner[i] = random.int(0, 3);
    if (d < 0.11) rest[i] = roll < 0.7 ? 1 : 0.8;
    else if (d < 0.19) rest[i] = roll < 0.3 ? 1 : roll < 0.75 ? 0.72 : 0.5;
    else if (d < 0.3) rest[i] = roll < 0.55 ? 0.5 : roll < 0.7 ? 0.74 : 0;
    else rest[i] = roll < 0.1 ? 0.5 : roll < 0.15 ? 0.22 : 0;
    loss[i] = rest[i];
  }

  return {
    cell,
    update({ dt, pointers, strength, instant }) {
      let still = true;
      for (let i = 0; i < count; i++) {
        const x = left + ((i % cols) + 0.5) * cell;
        const y = (Math.floor(i / cols) + 0.5) * cell;
        let pull = 0;
        for (const p of pointers) {
          const d = Math.hypot(x - p.x, y - p.y);
          pull = Math.max(pull, smooth(1.5 * (1 - d / (width * 0.34))) * p.weight * Math.min(1.5, strength));
        }
        near[i] = Math.min(1, pull);
        const goal = Math.max(rest[i], Math.min(0.86, pull * 0.86));
        const next = instant ? goal : loss[i] + (goal - loss[i]) * approach(dt, goal > loss[i] ? 0.09 : 0.45);
        if (Math.abs(goal - next) > 0.005) still = false;
        loss[i] = next;
      }
      return still;
    },
    draw(ctx, { color, ink, highlight }) {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, width, height);
      const gap = Math.max(1.2, cell * 0.06);
      const s = cell - gap;
      for (const lit of [false, true]) {
        ctx.fillStyle = lit ? highlight : ink;
        ctx.beginPath();
        for (let i = 0; i < count; i++) {
          if (near[i] > 0.35 !== lit) continue;
          const cut = loss[i] * 2 * s;
          if (2 * s - cut < 1.5) continue;
          const c = corner[i];
          const x0 = left + (i % cols) * cell + gap / 2;
          const y0 = Math.floor(i / cols) * cell + gap / 2;
          // Points are measured from the corner that goes missing, then mirrored into place.
          const at = (u: number, v: number): [number, number] => [x0 + (c & 1 ? s - u : u), y0 + (c & 2 ? s - v : v)];
          const points =
            cut < 0.5
              ? [at(0, 0), at(s, 0), at(s, s), at(0, s)]
              : cut <= s
                ? [at(cut, 0), at(s, 0), at(s, s), at(0, s), at(0, cut)]
                : [at(s, cut - s), at(s, s), at(cut - s, s)];
          // Mirroring once flips the winding; keep every tile wound the same way.
          if (c === 1 || c === 2) points.reverse();
          ctx.moveTo(points[0][0], points[0][1]);
          for (let n = 1; n < points.length; n++) ctx.lineTo(points[n][0], points[n][1]);
          ctx.closePath();
        }
        ctx.fill();
      }
    },
  };
}

/** Rows of dots bent around an empty six-pointed star. */
function hiveTexture(width: number, height: number, density: number): Texture {
  const cell = cellSize(width, height, 23, density);
  const stepY = cell * 0.9;
  const cols = Math.ceil(width / cell) + 8;
  const rows = Math.ceil(height / stepY) + 8;
  const count = cols * rows;
  const x = new Float32Array(count);
  const y = new Float32Array(count);
  const near = new Float32Array(count);
  const center = { x: width / 2, y: height * 0.47 };
  const reach = width * 0.25;
  const home = (i: number) => ({
    x: ((i % cols) - 4 + (Math.floor(i / cols) % 2) / 2) * cell,
    y: (Math.floor(i / cols) - 4 + 0.5) * stepY,
  });
  /** Pushes (px, py) out of a hole of radius r around (cx, cy), keeping the dots' spacing. */
  const push = (px: number, py: number, cx: number, cy: number, r: (angle: number, from: number) => number) => {
    const angle = Math.atan2(py - cy, px - cx);
    const from = Math.hypot(px - cx, py - cy);
    const d = Math.hypot(from, r(angle, from));
    return { x: cx + Math.cos(angle) * d, y: cy + Math.sin(angle) * d };
  };
  // Six points at the rim that round off into a circle farther out, so the far rows stay calm.
  const star = (angle: number, from: number) => {
    const round = reach * 0.68;
    const tip = reach * (0.5 + 0.5 * Math.abs(Math.cos(3 * angle)) ** 4);
    return Math.sqrt(round * round + (tip * tip - round * round) * Math.exp(-((from / (reach * 1.3)) ** 2)));
  };
  const place = (i: number, pointers: readonly TexturePointer[], strength: number) => {
    let at = home(i);
    let lit = 0;
    for (const p of pointers) {
      const r = width * 0.13 * clamp01(p.weight) * Math.min(1.5, strength);
      if (r < 0.5) continue;
      lit = Math.max(lit, 1 - Math.hypot(at.x - p.x, at.y - p.y) / (r * 1.3));
      // The push dies out a few radii away so the far rows stay straight.
      at = push(at.x, at.y, p.x, p.y, () => r * Math.exp(-((Math.hypot(at.x - p.x, at.y - p.y) / (r * 2.2)) ** 2)));
    }
    return { at: push(at.x, at.y, center.x, center.y, star), lit };
  };
  for (let i = 0; i < count; i++) {
    const { at } = place(i, [], 0);
    x[i] = at.x;
    y[i] = at.y;
  }

  return {
    cell,
    update({ dt, pointers, strength, instant }) {
      let still = true;
      const share = instant ? 1 : approach(dt, 0.11);
      for (let i = 0; i < count; i++) {
        const { at, lit } = place(i, pointers, strength);
        near[i] = lit;
        if (Math.abs(at.x - x[i]) > 0.2 || Math.abs(at.y - y[i]) > 0.2) still = false;
        x[i] += (at.x - x[i]) * share;
        y[i] += (at.y - y[i]) * share;
      }
      return still;
    },
    draw(ctx, { color, ink, highlight }) {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, width, height);
      const radius = cell * 0.37;
      for (const lit of [false, true]) {
        ctx.fillStyle = lit ? highlight : ink;
        ctx.beginPath();
        for (let i = 0; i < count; i++) {
          if (near[i] > 0.05 !== lit) continue;
          if (x[i] < -radius || x[i] > width + radius || y[i] < -radius || y[i] > height + radius) continue;
          ctx.moveTo(x[i] + radius, y[i]);
          ctx.arc(x[i], y[i], radius, 0, TAU);
        }
        ctx.fill();
      }
    },
  };
}

/** Builds one material for a box of the given size in CSS px. */
export function createTexture(id: TextureId, width: number, height: number, density: number, seed: number): Texture {
  if (id === "glyphs") return glyphsTexture(width, height, density, seed);
  if (id === "mesh") return meshTexture(width, height, density);
  if (id === "shards") return shardsTexture(width, height, density, seed);
  if (id === "hive") return hiveTexture(width, height, density);
  return blocksTexture(width, height, density, seed);
}

/* --------------------------------------------------------------------------------------- colors */

/** Our own color sets, one per texture. */
export const TEXTURE_COLORS: Record<TextureId, TextureColors> = {
  blocks: { color: "#ff9d42", ink: "#1f1208", highlight: "#ff9d42" },
  glyphs: { color: "#0b2e2c", ink: "#4cc9ae", highlight: "#d4fff1" },
  mesh: { color: "#c6e663", ink: "#1d3310", highlight: "#1d3310" },
  shards: { color: "#2a1712", ink: "#ffc9b4", highlight: "#ffe9df" },
  hive: { color: "#5236e8", ink: "#f1edff", highlight: "#ffd76a" },
};

const luminance = ([r, g, b]: Vec3) => {
  const lin = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};

/** Black or white, whichever reads better on a hex color; undefined for other CSS colors. */
function readableOn(color: string): string | undefined {
  if (!/^#([\da-f]{3}|[\da-f]{6})$/i.test(color.trim())) return undefined;
  return luminance(hexToRgb(color)) > 0.179 ? "#141110" : "#ffffff";
}

function textureColors(texture: TextureId, color?: string, ink?: string, highlight?: string): TextureColors {
  const own = TEXTURE_COLORS[texture];
  if (!color) return { color: own.color, ink: ink ?? own.ink, highlight: highlight ?? own.highlight };
  const against = ink ?? readableOn(color) ?? own.ink;
  // Cube fronts share the background color unless told otherwise.
  return { color, ink: against, highlight: highlight ?? (texture === "blocks" ? color : against) };
}

/* --------------------------------------------------------------------------------- TextureField */

/** Blurs the lower part of the canvas by drawing a shrunken copy over it, then fades it into the color. */
function melt(ctx: CanvasRenderingContext2D, source: HTMLCanvasElement, scratch: readonly HTMLCanvasElement[], rgb: Vec3) {
  const { width, height } = source;
  const [quarter, eighth, layer] = scratch;
  const size = (canvas: HTMLCanvasElement, w: number, h: number) => {
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    return canvas.getContext("2d");
  };
  const top = Math.floor(height * 0.57);
  const q = size(quarter, Math.max(1, width >> 2), Math.max(1, height >> 2));
  const e = size(eighth, Math.max(1, width >> 3), Math.max(1, height >> 3));
  const l = size(layer, width, height - top);
  if (!q || !e || !l) return;
  q.drawImage(source, 0, 0, quarter.width, quarter.height);
  e.drawImage(quarter, 0, 0, eighth.width, eighth.height);
  l.globalCompositeOperation = "source-over";
  l.clearRect(0, 0, width, height);
  l.drawImage(eighth, 0, -top, width, height);
  const mask = l.createLinearGradient(0, 0, 0, height - top);
  mask.addColorStop(0, "rgba(0,0,0,0)");
  mask.addColorStop(0.55, "rgba(0,0,0,1)");
  l.globalCompositeOperation = "destination-in";
  l.fillStyle = mask;
  l.fillRect(0, 0, width, height - top);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(layer, 0, top);
  const fade = ctx.createLinearGradient(0, height * 0.66, 0, height);
  fade.addColorStop(0, `rgba(${rgb.join(",")},0)`);
  fade.addColorStop(0.92, `rgba(${rgb.join(",")},1)`);
  ctx.fillStyle = fade;
  ctx.fillRect(0, Math.floor(height * 0.66), width, Math.ceil(height * 0.34));
}

interface FieldSettings {
  texture: TextureId;
  colors: TextureColors;
  density: number;
  strength: number;
  idle: boolean;
  seed: number;
  melt: boolean;
  paused: boolean;
}

/**
 * One reactive material on a 2D canvas that fills its box: cubes, characters, a wire net, cut
 * tiles or dots. It follows the pointer over itself (or over the closest
 * `[data-texture-surface]`), centers on keyboard focus, and wanders on its own when idle.
 */
export function TextureField({
  texture = "blocks",
  color,
  ink,
  highlight,
  density = 1,
  strength = 1,
  idle = true,
  seed = 1,
  melt: melting = false,
  paused = false,
  className,
}: TextureFieldProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const colors = textureColors(texture, color, ink, highlight);
  const settingsRef = useRef<FieldSettings>({ texture, colors, density, strength, idle, seed, melt: melting, paused });
  const refreshRef = useRef<() => void>(() => {});

  useEffect(() => {
    settingsRef.current = { texture, colors, density, strength, idle, seed, melt: melting, paused };
  });

  useEffect(() => {
    refreshRef.current();
  }, [texture, colors.color, colors.ink, colors.highlight, density, strength, idle, seed, melting, paused]);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!host || !canvas || !ctx) return;
    const surface = host.closest<HTMLElement>("[data-texture-surface]") ?? host;
    const scratch = [document.createElement("canvas"), document.createElement("canvas"), document.createElement("canvas")];
    const coarse = window.matchMedia("(pointer: coarse)");

    let loop: CanvasLoop | null = null;
    let field: Texture | null = null;
    let fieldKey = "";
    let resolved: TextureColors | null = null;
    let rgb: Vec3 = [0, 0, 0];
    let atlas: GlyphAtlas | null = null;
    let settled = false;
    let disposed = false;
    let clock = 0;
    let presence = 0;
    let sinceClick = 99;
    let inside = false;
    let focused = false;
    let point = { x: 0, y: 0 };

    const resolveColors = () => {
      const { color: a, ink: b, highlight: c } = settingsRef.current.colors;
      const [background, fore, high] = resolveCanvasColors([a, b, c], host);
      resolved = { color: background, ink: fore, highlight: high };
      rgb = cssColorToRgb(background, host);
      atlas = null;
    };

    loop = runCanvasLoop({
      host,
      canvas,
      isPaused: () => settingsRef.current.paused || settled,
      render: ({ dt, still, width, height, dpr }) => {
        const s = settingsRef.current;
        // Coarse pointers get cells 15% larger.
        const fine = coarse.matches ? s.density / 1.15 : s.density;
        const key = `${s.texture}:${width}x${height}:${fine}:${s.seed}`;
        const fresh = !field || key !== fieldKey;
        if (!field || fresh) {
          field = createTexture(s.texture, width, height, fine, s.seed);
          fieldKey = key;
          atlas = null;
        }
        if (!resolved) resolveColors();
        if (!resolved) return;

        clock += dt;
        sinceClick += dt;
        const engaged = inside || focused;
        presence = Math.min(1, Math.max(0, presence + (engaged ? dt / 0.3 : -dt / 0.9)));
        const target = inside ? point : focused ? { x: width / 2, y: height * 0.45 } : point;
        const pointers: TexturePointer[] = [];
        if (!still && presence > 0) pointers.push({ ...target, weight: smooth(presence) });
        if (!still && s.idle && presence < 1) {
          const phase = s.seed * 1.7;
          pointers.push({
            x: width * (0.5 + 0.3 * Math.sin(clock * 0.47 + phase)),
            y: height * (0.42 + 0.22 * Math.sin(clock * 0.31 + phase * 2.1)),
            weight: 0.72 * (1 - smooth(presence)),
          });
        }
        // Theme and resize redraws keep the material where it is.
        const calm = field.update({ dt, time: clock, pointers, strength: s.strength, sinceClick, instant: still || (fresh && dt === 0) });

        let blit: GlyphBlit | undefined;
        if (s.texture === "glyphs") {
          const size = field.cell;
          atlas ??= getGlyphAtlas({ glyphs: TEXTURE_RAMP, colors: [resolved.ink, resolved.highlight], cell: size, dpr, fontFamily: monoFontFamily(host), fontScale: 0.9 });
          const sheet = atlas;
          blit = (glyph, tone, x, y) => sheet.draw(ctx, glyph, tone, x, y);
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        field.draw(ctx, resolved, blit);
        if (s.melt) melt(ctx, canvas, scratch, rgb);
        if (dt > 0) settled = calm && !s.idle && !inside && presence === (focused ? 1 : 0);
      },
    });

    const wake = () => {
      settled = false;
      loop?.wake();
    };
    const refresh = () => {
      resolveColors();
      settled = false;
      loop?.redraw();
      loop?.wake();
    };
    refreshRef.current = refresh;
    const stopTheme = observeTheme(refresh);
    loadGlyphFont({ glyphs: TEXTURE_RAMP, fontFamily: monoFontFamily(host) }).then(() => {
      if (!disposed && settingsRef.current.texture === "glyphs") refresh();
    });

    const place = (event: PointerEvent) => {
      const rect = host.getBoundingClientRect();
      point = { x: event.clientX - rect.left, y: Math.min(rect.height, event.clientY - rect.top) };
    };
    const onEnter = (event: PointerEvent) => {
      if (event.pointerType === "touch" && event.buttons === 0) return;
      place(event);
      inside = true;
      wake();
    };
    const onLeave = () => {
      inside = false;
      wake();
    };
    const onDown = (event: PointerEvent) => {
      place(event);
      inside = true;
      sinceClick = 0;
      wake();
    };
    const onUp = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") onLeave();
    };
    const onFocus = () => {
      focused = surface.matches(":focus-visible") || surface.querySelector(":focus-visible") !== null;
      wake();
    };
    const onBlur = () => {
      focused = false;
      wake();
    };
    surface.addEventListener("pointerenter", onEnter, { passive: true });
    surface.addEventListener("pointermove", onEnter, { passive: true });
    surface.addEventListener("pointerleave", onLeave);
    surface.addEventListener("pointercancel", onLeave);
    surface.addEventListener("pointerdown", onDown, { passive: true });
    surface.addEventListener("pointerup", onUp, { passive: true });
    surface.addEventListener("focusin", onFocus);
    surface.addEventListener("focusout", onBlur);

    return () => {
      disposed = true;
      refreshRef.current = () => {};
      stopTheme();
      loop?.dispose();
      surface.removeEventListener("pointerenter", onEnter);
      surface.removeEventListener("pointermove", onEnter);
      surface.removeEventListener("pointerleave", onLeave);
      surface.removeEventListener("pointercancel", onLeave);
      surface.removeEventListener("pointerdown", onDown);
      surface.removeEventListener("pointerup", onUp);
      surface.removeEventListener("focusin", onFocus);
      surface.removeEventListener("focusout", onBlur);
      for (const item of scratch) item.width = item.height = 0;
    };
  }, []);

  return (
    <div ref={hostRef} aria-hidden="true" className={cn("relative size-full overflow-hidden", className)} style={{ backgroundColor: colors.color }}>
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 size-full" />
    </div>
  );
}

/* ----------------------------------------------------------------------------- TextureTileCards */

/**
 * A feature card whose upper part is a material that answers the pointer: cubes rise, characters
 * gather, a wire dome follows, tiles lose their corners or dots make way. The material melts into
 * the card's flat color above a title and one line that never move.
 */
export function TextureTileCards({
  texture = "blocks",
  title = "Stacks up.",
  description,
  color,
  ink,
  highlight,
  density,
  radius = 10,
  strength,
  idle,
  seed,
  paused,
  label,
  stage,
  href,
  className,
}: TextureTileCardsProps) {
  const colors = textureColors(texture, color, ink, highlight);
  const text = readableOn(colors.color) ?? colors.ink;
  const Card = href ? "a" : "article";
  const cardStyle: CSSProperties = { backgroundColor: colors.color, color: text, borderRadius: radius };

  const card = (
    <Card
      {...(href ? { href } : undefined)}
      data-texture-surface=""
      style={cardStyle}
      className={cn(
        "relative isolate mx-auto flex aspect-[3/4] w-full max-w-[340px] touch-pan-y flex-col justify-end overflow-hidden",
        href && "focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-offset-3 focus-visible:ring-offset-background",
      )}
    >
      <div className="absolute inset-x-0 top-0 -z-10 h-[76%]">
        <TextureField
          texture={texture}
          color={color}
          ink={ink}
          highlight={highlight}
          density={density}
          strength={strength}
          idle={idle}
          seed={seed}
          paused={paused}
          melt
        />
      </div>
      <div className="p-6">
        <h3 className="text-xl font-medium tracking-[-0.015em] text-balance">{title}</h3>
        {description ? <p className="mt-2 text-sm leading-snug opacity-85">{description}</p> : null}
      </div>
    </Card>
  );

  const stageText = stage ? readableOn(stage) : undefined;
  return (
    <div
      className={cn("w-full", stage && "rounded-2xl px-6 py-8 sm:px-8", className)}
      style={stage ? { backgroundColor: stage, color: stageText } : undefined}
    >
      {label ? <p className="mb-5 text-center font-mono text-xs tracking-[0.08em] uppercase">[ {label} ]</p> : null}
      {card}
    </div>
  );
}
