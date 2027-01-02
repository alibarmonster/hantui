/**
 * A tiny rasterizer for dot pictures: shapes are described in design units and sampled at the
 * center of every cell, so one drawing prints at several grid sizes. Flat colors only; tones
 * come from ordered dithering between two of them.
 */

import { createDotBuffer, dotText, type DotBuffer, type DotTextOptions } from "@/lib/dot-grid";
import { bayerThreshold } from "@/lib/glyph/bayer";

/** Color numbers used by every picture. */
export const INK = 1;
export const BASE = 2;
export const LIGHT = 3;
export const ACCENT = 4;

/** A color number, or one chosen per cell from its design position and cell position. 0 leaves the cell alone. */
export type Paint = number | ((x: number, y: number, i: number, j: number) => number);

export type Point = readonly [x: number, y: number];

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Progress of `t` between `from` and `to`, clamped to 0-1. */
export const span = (t: number, from: number, to: number) => clamp01((t - from) / (to - from));
export const smooth = (p: number) => p * p * (3 - 2 * p);

/** Picks `b` for a share `t` of the cells and `a` for the rest, in an even 4 by 4 pattern. */
export const dither = (a: number, b: number, t: number, i: number, j: number) => (bayerThreshold(i, j, 4) < t ? b : a);

export class Art {
  readonly buffer: DotBuffer;

  constructor(
    cols: number,
    rows: number,
    /** Cells per design unit. */
    readonly scale = 1,
    /** Column of design x = 0. */
    readonly left = 0,
    /** Row of design y = 0. */
    readonly top = 0,
  ) {
    this.buffer = createDotBuffer(cols, rows);
  }

  private put(i: number, j: number, paint: Paint) {
    const color = typeof paint === "number" ? paint : paint((i + 0.5 - this.left) / this.scale, (j + 0.5 - this.top) / this.scale, i, j);
    if (color) this.buffer.color[j * this.buffer.cols + i] = color;
  }

  /** Fills every cell whose center passes `inside`, looking only within the design box. */
  fill(x0: number, y0: number, x1: number, y1: number, inside: (x: number, y: number) => boolean, paint: Paint) {
    const { cols, rows } = this.buffer;
    const i1 = Math.min(cols - 1, Math.ceil(x1 * this.scale + this.left));
    const j1 = Math.min(rows - 1, Math.ceil(y1 * this.scale + this.top));
    for (let j = Math.max(0, Math.floor(y0 * this.scale + this.top)); j <= j1; j++) {
      for (let i = Math.max(0, Math.floor(x0 * this.scale + this.left)); i <= i1; i++) {
        if (inside((i + 0.5 - this.left) / this.scale, (j + 0.5 - this.top) / this.scale)) this.put(i, j, paint);
      }
    }
  }

  /** A rectangle with rounded corners. */
  rect(x: number, y: number, w: number, h: number, paint: Paint, radius = 0) {
    this.fill(x, y, x + w, y + h, (px, py) => {
      if (px < x || px > x + w || py < y || py > y + h) return false;
      const dx = Math.max(x + radius - px, 0, px - (x + w - radius));
      const dy = Math.max(y + radius - py, 0, py - (y + h - radius));
      return dx * dx + dy * dy <= radius * radius + 0.001;
    }, paint);
  }

  /** An ellipse, optionally turned by `angle` radians. */
  ellipse(cx: number, cy: number, rx: number, ry: number, paint: Paint, angle = 0) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const reach = Math.max(rx, ry);
    this.fill(cx - reach, cy - reach, cx + reach, cy + reach, (x, y) => {
      const u = (x - cx) * cos + (y - cy) * sin;
      const v = (y - cy) * cos - (x - cx) * sin;
      return (u / rx) ** 2 + (v / ry) ** 2 <= 1;
    }, paint);
  }

  /** A filled polygon (even-odd). */
  poly(points: readonly Point[], paint: Paint) {
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    this.fill(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), (x, y) => {
      let inside = false;
      for (let a = 0, b = points.length - 1; a < points.length; b = a++) {
        const [ax, ay] = points[a];
        const [bx, by] = points[b];
        if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
      }
      return inside;
    }, paint);
  }

  /** A thick line with its own radius at each end. */
  limb(x1: number, y1: number, r1: number, x2: number, y2: number, r2: number, paint: Paint) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const length = dx * dx + dy * dy || 1;
    const pad = Math.max(r1, r2);
    this.fill(Math.min(x1, x2) - pad, Math.min(y1, y2) - pad, Math.max(x1, x2) + pad, Math.max(y1, y2) + pad, (x, y) => {
      const t = clamp01(((x - x1) * dx + (y - y1) * dy) / length);
      const r = lerp(r1, r2, t);
      return (x - x1 - dx * t) ** 2 + (y - y1 - dy * t) ** 2 <= r * r;
    }, paint);
  }

  /** Part of a ring between two radii and two angles (radians, clockwise from the right). */
  arc(cx: number, cy: number, inner: number, outer: number, from: number, to: number, paint: Paint) {
    const full = to - from >= Math.PI * 2;
    const turn = Math.PI * 2;
    this.fill(cx - outer, cy - outer, cx + outer, cy + outer, (x, y) => {
      const d = Math.hypot(x - cx, y - cy);
      if (d < inner || d > outer) return false;
      if (full) return true;
      const a = (((Math.atan2(y - cy, x - cx) - from) % turn) + turn) % turn;
      return a <= to - from;
    }, paint);
  }

  /** A line exactly one cell wide. */
  line(x1: number, y1: number, x2: number, y2: number, paint: Paint) {
    const a = x1 * this.scale + this.left;
    const b = y1 * this.scale + this.top;
    const c = x2 * this.scale + this.left;
    const d = y2 * this.scale + this.top;
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(c - a), Math.abs(d - b))));
    for (let s = 0; s <= steps; s++) {
      const i = Math.floor(lerp(a, c, s / steps));
      const j = Math.floor(lerp(b, d, s / steps));
      if (i >= 0 && j >= 0 && i < this.buffer.cols && j < this.buffer.rows) this.put(i, j, paint);
    }
  }

  /** One cell at a design position. */
  dot(x: number, y: number, paint: Paint) {
    this.line(x, y, x, y, paint);
  }

  /** Dot-font text centered on a design position, in whole cells. */
  text(value: string, cx: number, cy: number, options: DotTextOptions) {
    const source = dotText(value, options);
    const part = createDotBuffer(source.cols, source.rows);
    source.read(part);
    const left = Math.round(cx * this.scale + this.left - part.cols / 2);
    const top = Math.round(cy * this.scale + this.top - part.rows / 2);
    for (let j = 0; j < part.rows; j++) {
      for (let i = 0; i < part.cols; i++) {
        const color = part.color[j * part.cols + i];
        const x = left + i;
        const y = top + j;
        if (color && x >= 0 && y >= 0 && x < this.buffer.cols && y < this.buffer.rows) this.buffer.color[y * this.buffer.cols + x] = color;
      }
    }
  }

  /**
   * Gives everything drawn so far a side face: empty cells down and right of a dot take
   * `color`, `depth` design units far. This is what makes the objects look solid.
   */
  extrude(depth: number, color: number) {
    const { cols, rows } = this.buffer;
    const data = this.buffer.color;
    const steps = Math.max(1, Math.round(depth * this.scale));
    for (let step = 0; step < steps; step++) {
      for (let j = rows - 1; j > 0; j--) {
        for (let i = cols - 1; i > 0; i--) {
          const at = j * cols + i;
          if (!data[at] && data[at - cols - 1]) data[at] = color;
        }
      }
    }
  }
}
