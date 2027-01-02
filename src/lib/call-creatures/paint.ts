/**
 * Paints a creature buffer as horizontal strips of dots: dim cells are separate round dots, and
 * bright cells in a row join into one solid dash. Rows keep a gap, so the strips stay readable.
 */

import type { DotBuffer } from "@/lib/dot-grid/model";
import { STRIP_SIZE } from "@/lib/call-creatures/raster";

const TAU = Math.PI * 2;

/** The part of `CanvasRenderingContext2D` the painter uses. */
export interface StripContext {
  fillStyle: string | CanvasGradient | CanvasPattern;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  arc(x: number, y: number, radius: number, start: number, end: number): void;
  rect(x: number, y: number, width: number, height: number): void;
  fill(): void;
}

export interface StripPaintOptions {
  /** Column pitch in canvas units. */
  cellWidth: number;
  /** Row pitch in canvas units. */
  cellHeight: number;
  /** Colors for dot color 1, 2 and so on. */
  colors: readonly string[];
}

/** Draws every dot of `buffer`, one path per color. */
export function paintStrips(ctx: StripContext, buffer: DotBuffer, options: StripPaintOptions): void {
  const { cellWidth: w, cellHeight: h, colors } = options;
  const { cols, rows, color, size } = buffer;
  const unit = Math.min(w, h);
  colors.forEach((fill, index) => {
    const ink = index + 1;
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (let y = 0; y < rows; y++) {
      const cy = (y + 0.5) * h;
      let start = -1;
      let thickness = 0;
      for (let x = 0; x <= cols; x++) {
        const i = y * cols + x;
        const here = x < cols && color[i] === ink;
        const solid = here && size[i] >= STRIP_SIZE;
        if (solid) {
          if (start < 0) {
            start = x;
            thickness = 0;
          }
          thickness += size[i];
          continue;
        }
        if (start >= 0) {
          // One capsule per run, as thick as the run's average dot.
          const radius = (h * 0.74 * Math.min(1.08, thickness / (x - start))) / 2;
          const from = (start + 0.5) * w;
          const to = (x - 0.5) * w;
          ctx.moveTo(from + radius, cy);
          ctx.arc(from, cy, radius, 0, TAU);
          if (to > from) {
            ctx.rect(from, cy - radius, to - from, radius * 2);
            ctx.moveTo(to + radius, cy);
            ctx.arc(to, cy, radius, 0, TAU);
          }
          start = -1;
        }
        if (here) {
          const radius = unit * 0.5 * size[i];
          const cx = (x + 0.5) * w;
          ctx.moveTo(cx + radius, cy);
          ctx.arc(cx, cy, radius, 0, TAU);
        }
      }
    }
    ctx.fill();
  });
}
