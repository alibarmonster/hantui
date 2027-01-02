/**
 * Draws a `DotModel` on a 2D canvas: one fill per color, and only the cells that changed since
 * the last paint when that is safe. Used through `@/lib/dot-grid`.
 */

import { MARK_ID, type DotModel } from "@/lib/dot-grid/model";

export interface DotPaintOptions {
  /** Cell size in CSS px. */
  cell: number;
  /** Left edge of the grid in CSS px. */
  x: number;
  /** Top edge of the grid in CSS px. */
  y: number;
  /** Device pixels per CSS px of the canvas. */
  dpr: number;
  /** Dot diameter as a share of the cell. */
  dot: number;
  /** Default mark id (`MARK_ID`). */
  mark: number;
  /** Resolved canvas colors; color number n uses `colors[n - 1]`. */
  colors: readonly string[];
  /** Fill behind the dots. Transparent without it. */
  background?: string;
}

export interface DotPainter {
  /** Paints what changed. Returns false when nothing had to be drawn. */
  paint(options: DotPaintOptions, force?: boolean, clear?: boolean): boolean;
  /** Makes the next paint redraw everything. */
  invalidate(): void;
}

const TAU = Math.PI * 2;
// Very long paths fill slowly, so a color is filled in slices.
const BATCH = 800;

function trace(ctx: CanvasRenderingContext2D, mark: number, cx: number, cy: number, r: number) {
  if (mark === MARK_ID.square) {
    const x = Math.round(cx - r);
    const y = Math.round(cy - r);
    ctx.rect(x, y, Math.max(1, Math.round(cx + r) - x), Math.max(1, Math.round(cy + r) - y));
  } else if (mark === MARK_ID.cross) {
    const w = r * 0.38;
    ctx.moveTo(cx, cy - w);
    ctx.lineTo(cx + r - w, cy - r);
    ctx.lineTo(cx + r, cy - r + w);
    ctx.lineTo(cx + w, cy);
    ctx.lineTo(cx + r, cy + r - w);
    ctx.lineTo(cx + r - w, cy + r);
    ctx.lineTo(cx, cy + w);
    ctx.lineTo(cx - r + w, cy + r);
    ctx.lineTo(cx - r, cy + r - w);
    ctx.lineTo(cx - w, cy);
    ctx.lineTo(cx - r, cy - r + w);
    ctx.lineTo(cx - r + w, cy - r);
    ctx.closePath();
  } else if (mark === MARK_ID.hole) {
    ctx.rect(cx - r, cy - r, r * 2, r * 2);
    ctx.moveTo(cx + r * 0.5, cy);
    ctx.arc(cx, cy, r * 0.5, 0, TAU, true);
  } else {
    ctx.moveTo(cx + r, cy);
    ctx.arc(cx, cy, r, 0, TAU);
    if (mark === MARK_ID.ring) {
      ctx.moveTo(cx + r * 0.52, cy);
      ctx.arc(cx, cy, r * 0.52, 0, TAU, true);
    }
  }
}

export function createDotPainter(ctx: CanvasRenderingContext2D | null, model: DotModel): DotPainter {
  const n = model.length;
  // What is on the canvas now, to find the cells that changed.
  const color = new Uint8Array(n);
  const size = new Float32Array(n);
  const px = new Float32Array(n);
  const py = new Float32Array(n);
  const mark = new Uint8Array(n);
  const changed = new Int32Array(n);
  const queue = new Int32Array(n);
  const ends = new Int32Array(257);
  let dirty = true;
  let drawnWidth = 0;
  let drawnHeight = 0;
  let overlapping = false;
  let offsetCount = 0;

  return {
    invalidate() {
      dirty = true;
    },
    paint(options, force = false, clear = true) {
      if (!ctx) return false;
      const { cell, dpr, dot, colors, background } = options;
      const canvas = ctx.canvas;
      const cols = model.cols;
      const s = cell * dpr;
      let full = force || dirty || canvas.width !== drawnWidth || canvas.height !== drawnHeight;
      let count = 0;
      let maxSize = 0;
      let offsets = 0;
      for (let i = 0; i < n; i++) {
        const c = model.isShown(i) ? model.color[i] : 0;
        const z = c ? model.size[i] : 0;
        const x = c ? model.ox[i] * cell + model.dx[i] : 0;
        const y = c ? model.oy[i] * cell + model.dy[i] : 0;
        const m = c ? model.mark[i] : 0;
        if (z > maxSize) maxSize = z;
        if (x || y) offsets++;
        if (c !== color[i] || z !== size[i] || x !== px[i] || y !== py[i] || m !== mark[i]) {
          color[i] = c;
          size[i] = z;
          px[i] = x;
          py[i] = y;
          mark[i] = m;
          changed[count++] = i;
        }
      }
      if (!full && !count) return false;

      // A cell can be repainted alone only if no dot reaches over its edges.
      const overlaps = (s * (1 - dot * maxSize)) / 2 < 0.75;
      if (overlaps || overlapping || offsets || offsetCount || count > n * 0.3) full = true;
      overlapping = overlaps;
      offsetCount = offsets;
      dirty = false;
      drawnWidth = canvas.width;
      drawnHeight = canvas.height;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const left = options.x * dpr;
      const top = options.y * dpr;
      if (full) {
        if (clear) ctx.clearRect(0, 0, canvas.width, canvas.height);
        if (background) {
          ctx.fillStyle = background;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
      } else {
        if (background) ctx.fillStyle = background;
        for (let k = 0; k < count; k++) {
          const i = changed[k];
          const col = i % cols;
          const row = (i - col) / cols;
          const x0 = Math.round(left + col * s);
          const y0 = Math.round(top + row * s);
          const w = Math.round(left + (col + 1) * s) - x0;
          const h = Math.round(top + (row + 1) * s) - y0;
          if (background) ctx.fillRect(x0, y0, w, h);
          else ctx.clearRect(x0, y0, w, h);
        }
      }

      // Counting sort of the dots to draw by color number.
      const total = full ? n : count;
      ends.fill(0);
      for (let k = 0; k < total; k++) ends[color[full ? k : changed[k]] + 1]++;
      for (let c = 1; c < 257; c++) ends[c] += ends[c - 1];
      const cursor = ends.slice();
      for (let k = 0; k < total; k++) {
        const i = full ? k : changed[k];
        queue[cursor[color[i]]++] = i;
      }

      for (let c = 1; c < 256; c++) {
        if (ends[c] === ends[c + 1]) continue;
        ctx.fillStyle = colors[(c - 1) % Math.max(1, colors.length)] ?? "#000";
        ctx.beginPath();
        let pending = 0;
        for (let k = ends[c]; k < ends[c + 1]; k++) {
          const i = queue[k];
          const col = i % cols;
          const r = (s * dot * size[i]) / 2;
          trace(ctx, mark[i] || options.mark, left + (col + 0.5) * s + px[i] * dpr, top + ((i - col) / cols + 0.5) * s + py[i] * dpr, r);
          if (++pending === BATCH) {
            ctx.fill();
            ctx.beginPath();
            pending = 0;
          }
        }
        ctx.fill();
      }
      return true;
    },
  };
}
