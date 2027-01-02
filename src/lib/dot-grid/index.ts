/**
 * Dot grid: one 2D canvas renderer for pictures made of marks on a strict grid.
 *
 * - State lives in typed arrays: `color` (0 empty, n = `colors[n - 1]`), `size`, `target`,
 *   `mark`, `dx`/`dy` (your own offsets in CSS px).
 * - Sources paint pictures into it: `spriteSource`, `functionSource`, `imageSource`, `dotText`.
 * - `set` swaps at once; `settle` morphs (optionally dots `travel`); `dissolve` drops dots out
 *   in a seeded order; `scatter` throws them off and back.
 * - `draw` paints only what changed, batched by color. You may write the arrays directly; the
 *   next `draw` finds the difference.
 * - It owns no frame loop. Drive it with `runCanvasLoop` from `@/lib/glyph/canvas-loop`.
 * - The canvas is sized by you (or `runCanvasLoop`). The grid covers `cols * cell` by
 *   `rows * cell` CSS px from `place({ x, y })`.
 *
 * Usage, inside an effect:
 *
 *   const grid = createDotGrid(canvas, { cols: 40, rows: 32, cell: 6, colors: ["#1b1a1f", "var(--primary)"] });
 *   grid.set(spriteSource([".11.", "1221", ".11."]), { x: 2, y: 2 });
 *   const loop = runCanvasLoop({
 *     host,
 *     canvas,
 *     resize: (frame) => grid.place({ cell: frame.width / grid.cols }),
 *     render: (frame) => {
 *       if (frame.still) grid.finish();
 *       else grid.step(frame.dt);
 *       grid.draw(frame);
 *     },
 *   });
 *   const unobserve = observeTheme(() => { grid.refresh(); loop.redraw(); });
 *   // Later: grid.settle(dotText("2:41"), { travel: true }); loop.wake();
 *   return () => { loop.dispose(); unobserve(); };
 *
 * To let the loop sleep, pass `isPaused: () => !grid.busy` (plus your own clock's condition)
 * and call `loop.wake()` after changing the grid, then `loop.redraw()` if it may stay asleep.
 */

import { DotModel, MARK_ID, type DotMark } from "@/lib/dot-grid/model";
import { createDotPainter, type DotPainter } from "@/lib/dot-grid/paint";
// Imported before they are exported: the registry follows imports only, and must ship these files.
import { functionSource, imageSource, spriteSource } from "@/lib/dot-grid/sources";
import { dotText } from "@/lib/dot-grid/text";
import { resolveCanvasColors } from "@/lib/glyph/glyph-atlas";

export { createDotBuffer, DotModel, dissolveOrder, MARK_ID } from "@/lib/dot-grid/model";
export type { DissolveOptions, DotBuffer, DotMark, DotSource, PlaceOptions, ScatterOptions, SetOptions, SettleOptions } from "@/lib/dot-grid/model";
export { functionSource, imageSource, spriteSource };
export type { DotArt, DotImage, DotSheet, ImageSourceOptions, SpriteDotSource } from "@/lib/dot-grid/sources";
export { dotText };
export type { DotTextOptions } from "@/lib/dot-grid/text";

export interface DotGridOptions {
  /** Dots per row. */
  cols: number;
  /** Number of rows. */
  rows: number;
  /** Cell size (dot pitch) in CSS px. */
  cell: number;
  /** Any CSS colors, including `var(--token)`. Color number 1 is the first one. */
  colors: readonly string[];
  /** Default mark. @default "round" */
  mark?: DotMark;
  /** Dot diameter as a share of the cell; above 1 dots overlap. @default 0.82 */
  dot?: number;
  /** CSS color filled behind the dots. Transparent without it. */
  background?: string;
}

export interface DotDrawFrame {
  /** Device pixel ratio of the canvas; a `CanvasLoopFrame` fits. @default window.devicePixelRatio, at most 2 */
  dpr?: number;
  /** Redraw every cell even if nothing changed. */
  force?: boolean;
  /** False keeps what is already on the canvas under a full redraw, to layer grids. @default true */
  clear?: boolean;
}

/** A `DotModel` bound to a canvas. Browser only. */
export class DotGrid extends DotModel {
  private cellSize: number;
  private left = 0;
  private top = 0;
  private dotShare: number;
  private markId: number;
  private source: readonly string[];
  private ground: string | undefined;
  private resolved: string[] = [];
  private resolvedGround: string | undefined;
  private stale = true;
  private readonly painter: DotPainter;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    options: DotGridOptions,
  ) {
    super(options.cols, options.rows);
    this.cellSize = options.cell;
    this.dotShare = options.dot ?? 0.82;
    this.markId = MARK_ID[options.mark ?? "round"];
    this.source = options.colors;
    this.ground = options.background;
    this.painter = createDotPainter(canvas.getContext("2d"), this);
  }

  /** Cell size in CSS px. */
  get cell(): number {
    return this.cellSize;
  }

  /** Width of the grid in CSS px. */
  get width(): number {
    return this.cols * this.cellSize;
  }

  /** Height of the grid in CSS px. */
  get height(): number {
    return this.rows * this.cellSize;
  }

  /** Moves or resizes the grid on the canvas (CSS px). */
  place(box: { cell?: number; x?: number; y?: number; dot?: number }): void {
    const cell = box.cell ?? this.cellSize;
    const x = box.x ?? this.left;
    const y = box.y ?? this.top;
    const dot = box.dot ?? this.dotShare;
    if (cell === this.cellSize && x === this.left && y === this.top && dot === this.dotShare) return;
    this.cellSize = cell;
    this.left = x;
    this.top = y;
    this.dotShare = dot;
    this.painter.invalidate();
  }

  /** Replaces the palette (and the ground, if given). Cheap when nothing changed. */
  setColors(colors: readonly string[], background?: string): void {
    const same = background === this.ground && colors.length === this.source.length && colors.every((c, i) => c === this.source[i]);
    if (same) return;
    this.source = colors;
    this.ground = background;
    this.refresh();
  }

  /** Changes the default mark. */
  setMark(mark: DotMark): void {
    if (this.markId === MARK_ID[mark]) return;
    this.markId = MARK_ID[mark];
    this.painter.invalidate();
  }

  /** Re-reads CSS variables, e.g. after a theme change, and repaints on the next draw. */
  refresh(): void {
    this.stale = true;
    this.painter.invalidate();
  }

  /** Makes the next draw repaint every cell, e.g. after drawing on the canvas yourself. */
  invalidate(): void {
    this.painter.invalidate();
  }

  /** The cell index under a point in canvas CSS px, or -1. */
  cellAt(px: number, py: number): number {
    const x = Math.floor((px - this.left) / this.cellSize);
    const y = Math.floor((py - this.top) / this.cellSize);
    return x >= 0 && y >= 0 && x < this.cols && y < this.rows ? y * this.cols + x : -1;
  }

  /** Paints what changed since the last draw. Returns false when there was nothing to do. */
  draw(frame: DotDrawFrame = {}): boolean {
    if (this.stale) {
      const host = this.canvas.parentElement ?? document.body;
      const list = resolveCanvasColors(this.ground === undefined ? this.source : [...this.source, this.ground], host);
      this.resolvedGround = this.ground === undefined ? undefined : list.pop();
      this.resolved = list;
      this.stale = false;
    }
    return this.painter.paint(
      {
        cell: this.cellSize,
        x: this.left,
        y: this.top,
        dpr: frame.dpr ?? Math.min(window.devicePixelRatio || 1, 2),
        dot: this.dotShare,
        mark: this.markId,
        colors: this.resolved,
        background: this.resolvedGround,
      },
      frame.force,
      frame.clear,
    );
  }
}

/** Creates a dot grid on a canvas. Call it in an effect (browser only). */
export function createDotGrid(canvas: HTMLCanvasElement, options: DotGridOptions): DotGrid {
  return new DotGrid(canvas, options);
}
