/**
 * The state of a dot grid without a canvas: typed arrays and the transitions that move them
 * (`settle`, `dissolve`, `scatter`). No DOM, so it runs on the server and in the check script.
 * Components use it through `createDotGrid` in `@/lib/dot-grid`, which adds drawing.
 */

import { hashSeed, mulberry32 } from "@/lib/random";

/** Shape of a mark. `hole` is a filled square with a round hole punched in it. */
export type DotMark = "round" | "square" | "ring" | "cross" | "hole";

/** Per-dot mark ids for `DotModel.mark`. 0 means the grid's default mark. */
export const MARK_ID: Readonly<Record<DotMark, number>> = { round: 1, square: 2, ring: 3, cross: 4, hole: 5 };

/** A rectangle of dots, row by row: index = y * cols + x. */
export interface DotBuffer {
  /** Dots per row. */
  readonly cols: number;
  /** Number of rows. */
  readonly rows: number;
  /** 0 is empty; n is `colors[n - 1]` of the grid. */
  readonly color: Uint8Array;
  /** Diameter multiplier per dot, 1 is the grid's `dot` size. */
  readonly size: Float32Array;
}

/** Anything that can paint a picture into a buffer of its own size. */
export interface DotSource {
  readonly cols: number;
  readonly rows: number;
  /**
   * Writes the picture at time or frame `t` into `out`, which has this source's `cols` and
   * `rows` and arrives cleared (color 0, size 1). Write only the dots you have.
   */
  read(out: DotBuffer, t?: number): void;
}

/** An empty buffer: color 0 everywhere, size 1. */
export function createDotBuffer(cols: number, rows: number): DotBuffer {
  const w = Math.max(0, Math.floor(cols) || 0);
  const h = Math.max(0, Math.floor(rows) || 0);
  return { cols: w, rows: h, color: new Uint8Array(w * h), size: new Float32Array(w * h).fill(1) };
}

/** Where and when a source is read. */
export interface PlaceOptions {
  /** Passed to `source.read`: a frame number or a time in seconds. @default 0 */
  t?: number;
  /** Column of the source's left edge in the grid. Parts outside are cut off. @default 0 */
  x?: number;
  /** Row of the source's top edge in the grid. @default 0 */
  y?: number;
}

export interface SetOptions extends PlaceOptions {
  /** False keeps the dots already there where the source is empty, to layer sources. @default true */
  clear?: boolean;
}

export interface SettleOptions extends PlaceOptions {
  /** Seconds per dot. 0 swaps instantly (use it under reduced motion). @default 0.6 */
  duration?: number;
  /** Move each dot to the nearest free place of the new picture instead of growing in place. @default false */
  travel?: boolean;
  /** Extra seconds over which the start times are spread. @default 0 */
  stagger?: number;
  /** Which dots start first when `stagger` is set. @default "random" */
  order?: "random" | "reading";
  /** Seed of the random start order and of the matching. @default 1 */
  seed?: number | string;
}

export interface DissolveOptions {
  /** Which dots drop out first. The same seed gives the same order. @default 1 */
  seed?: number | string;
  /** Seconds to ease from the current amount; 0 applies at once. @default 0 */
  duration?: number;
}

export interface ScatterOptions {
  /** How far dots fly, in cells. @default 10 */
  distance?: number;
  /** Seconds for the whole flight. @default 0.9 */
  duration?: number;
  /** Seed of the directions. @default 1 */
  seed?: number | string;
  /** Fly away from this cell position instead of in random directions. */
  from?: { x: number; y: number };
  /** False leaves the dots out there until a later `settle` or `set`. @default true */
  returns?: boolean;
}

/** A seeded rank in (0, 1) per cell, used to drop dots out in a fixed order. */
export function dissolveOrder(count: number, seed: number | string = 1): Float32Array {
  const next = mulberry32(hashSeed(seed));
  const order = new Uint32Array(count);
  for (let i = 0; i < count; i++) order[i] = i;
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    const swap = order[i];
    order[i] = order[j];
    order[j] = swap;
  }
  const ranks = new Float32Array(count);
  for (let i = 0; i < count; i++) ranks[order[i]] = (i + 0.5) / count;
  return ranks;
}

const easeInOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
const easeOutBack = (p: number) => 1 + 2.4 * (p - 1) ** 3 + 1.4 * (p - 1) ** 2;

export class DotModel implements DotBuffer {
  /** Dots per row. */
  readonly cols: number;
  /** Number of rows. */
  readonly rows: number;
  /** `cols * rows`. */
  readonly length: number;
  /** 0 is empty; n is `colors[n - 1]`. Write it freely: the next draw picks up the change. */
  readonly color: Uint8Array;
  /** Current diameter multiplier per dot (1 = the grid's `dot` size, 0 = not drawn). */
  readonly size: Float32Array;
  /** `size` eases toward this on every `step`. Set both to change a size at once. */
  readonly target: Float32Array;
  /** Per-dot mark (`MARK_ID`), 0 for the grid's default. */
  readonly mark: Uint8Array;
  /** Your own per-dot horizontal offset in CSS px. Transitions never touch it. */
  readonly dx: Float32Array;
  /** Your own per-dot vertical offset in CSS px. */
  readonly dy: Float32Array;
  /** Horizontal offset in cells owned by `settle` and `scatter`. Read only. */
  readonly ox: Float32Array;
  /** Vertical offset in cells owned by `settle` and `scatter`. Read only. */
  readonly oy: Float32Array;

  private clock = 0;
  private moving = 0;
  private easing = false;
  private readonly active: Uint8Array;
  private readonly doomed: Uint8Array;
  private readonly start: Float32Array;
  private readonly span: Float32Array;
  // Per dot: from size, from x/y, to x/y, arc x/y.
  private readonly tween: Float32Array;
  private ranks: Float32Array | null = null;
  private rankSeed: number | string = 1;
  private amount = 0;
  private amountFrom = 0;
  private amountTo = 0;
  private amountStart = 0;
  private amountSpan = 0;

  constructor(cols: number, rows: number) {
    const buffer = createDotBuffer(cols, rows);
    const n = buffer.color.length;
    this.cols = buffer.cols;
    this.rows = buffer.rows;
    this.length = n;
    this.color = buffer.color;
    this.size = buffer.size;
    this.target = new Float32Array(n).fill(1);
    this.mark = new Uint8Array(n);
    this.dx = new Float32Array(n);
    this.dy = new Float32Array(n);
    this.ox = new Float32Array(n);
    this.oy = new Float32Array(n);
    this.active = new Uint8Array(n);
    this.doomed = new Uint8Array(n);
    this.start = new Float32Array(n);
    this.span = new Float32Array(n);
    this.tween = new Float32Array(n * 7);
  }

  /** True while a transition or a size ease is still running. */
  get busy(): boolean {
    return this.moving > 0 || this.easing || this.amountSpan > 0;
  }

  /** How far the grid is dissolved, 0 to 1. */
  get dissolved(): number {
    return this.amount;
  }

  /** True if the dot at `i` would be drawn. */
  isShown(i: number): boolean {
    if (!this.color[i] || this.size[i] <= 0.001) return false;
    return !(this.amount > 0 && this.ranks && this.ranks[i] < this.amount);
  }

  /** Number of dots that would be drawn. */
  count(): number {
    let total = 0;
    for (let i = 0; i < this.length; i++) if (this.isShown(i)) total++;
    return total;
  }

  private stop(i: number) {
    if (this.active[i]) this.moving--;
    this.active[i] = 0;
    this.doomed[i] = 0;
    this.ox[i] = 0;
    this.oy[i] = 0;
  }

  /** Empties the grid and cancels every transition. `dx`, `dy`, `mark` and the dissolve amount stay. */
  clear(): void {
    for (let i = 0; i < this.length; i++) this.stop(i);
    this.color.fill(0);
    this.size.fill(1);
    this.target.fill(1);
    this.easing = false;
  }

  /** Puts one dot at a column and row, at once. Out of range does nothing. Color 0 removes it. */
  plot(x: number, y: number, color: number, size = 1): void {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    if (cx < 0 || cy < 0 || cx >= this.cols || cy >= this.rows) return;
    const i = cy * this.cols + cx;
    this.stop(i);
    this.color[i] = color;
    this.size[i] = size;
    this.target[i] = size;
  }

  private compose(source: DotSource, options: PlaceOptions): DotBuffer {
    const part = createDotBuffer(source.cols, source.rows);
    source.read(part, options.t ?? 0);
    const out = createDotBuffer(this.cols, this.rows);
    const left = Math.round(options.x ?? 0);
    const top = Math.round(options.y ?? 0);
    for (let y = 0; y < part.rows; y++) {
      const row = y + top;
      if (row < 0 || row >= this.rows) continue;
      for (let x = 0; x < part.cols; x++) {
        const col = x + left;
        const from = y * part.cols + x;
        if (col < 0 || col >= this.cols || !part.color[from]) continue;
        const to = row * this.cols + col;
        out.color[to] = part.color[from];
        out.size[to] = part.size[from];
      }
    }
    return out;
  }

  /** Shows a source at once and cancels any transition. */
  set(source: DotSource, options: SetOptions = {}): void {
    const next = this.compose(source, options);
    const clear = options.clear ?? true;
    for (let i = 0; i < this.length; i++) {
      if (!next.color[i] && !clear) continue;
      this.stop(i);
      this.color[i] = next.color[i];
      this.size[i] = next.size[i];
      this.target[i] = next.size[i];
    }
  }

  private run(i: number, delay: number, duration: number, fromSize: number, toSize: number, fromX: number, fromY: number, toX: number, toY: number, arcX: number, arcY: number) {
    if (!this.active[i]) this.moving++;
    this.active[i] = 1;
    this.start[i] = this.clock + delay;
    this.span[i] = duration;
    const at = i * 7;
    this.tween[at] = fromSize;
    this.tween[at + 1] = fromX;
    this.tween[at + 2] = fromY;
    this.tween[at + 3] = toX;
    this.tween[at + 4] = toY;
    this.tween[at + 5] = arcX;
    this.tween[at + 6] = arcY;
    this.target[i] = toSize;
    this.size[i] = fromSize;
    this.ox[i] = fromX;
    this.oy[i] = fromY;
  }

  /**
   * Turns the current picture into `source`, dot by dot. Starting again halfway continues from
   * where every dot is, so there is no jump. Drive it with `step`.
   */
  settle(source: DotSource, options: SettleOptions = {}): void {
    const duration = options.duration ?? 0.6;
    if (duration <= 0) {
      this.set(source, options);
      return;
    }
    const next = this.compose(source, options);
    const n = this.length;
    const cols = this.cols;
    const random = mulberry32(hashSeed(options.seed ?? 1));
    const stagger = options.stagger ?? 0;
    const delayFor = (i: number) => (stagger > 0 ? stagger * (options.order === "reading" ? i / Math.max(1, n - 1) : random()) : 0);

    // Where each dot of the new picture starts from, as a cell index, or -1 to grow in place.
    const origin = new Int32Array(n).fill(-1);
    const taken = new Uint8Array(n);
    if (options.travel) this.match(next, origin, taken, random);

    // Read the old state before writing any of it.
    const size = this.size.slice();
    const ox = this.ox.slice();
    const oy = this.oy.slice();
    const color = this.color.slice();

    for (let i = 0; i < n; i++) {
      const to = next.color[i];
      const from = origin[i];
      if (to) {
        let fromSize = color[i] ? (color[i] === to ? size[i] : size[i] * 0.45) : 0;
        let fx = color[i] ? ox[i] : 0;
        let fy = color[i] ? oy[i] : 0;
        if (from >= 0) {
          fromSize = size[from];
          fx = (from % cols) + ox[from] - (i % cols);
          fy = Math.floor(from / cols) + oy[from] - Math.floor(i / cols);
        } else if (options.travel) {
          fromSize = 0;
          fx = 0;
          fy = 0;
        }
        this.color[i] = to;
        this.doomed[i] = 0;
        if (fromSize === next.size[i] && fx === 0 && fy === 0 && color[i] === to) {
          this.stop(i);
          this.size[i] = fromSize;
          this.target[i] = fromSize;
        } else {
          this.run(i, delayFor(i), duration, fromSize, next.size[i], fx, fy, 0, 0, 0, 0);
        }
      } else if (color[i] && !taken[i]) {
        this.run(i, delayFor(i), duration * 0.6, size[i], 0, ox[i], oy[i], 0, 0, 0, 0);
        this.doomed[i] = 1;
      } else {
        // Its dot left for another cell (or it was empty).
        this.stop(i);
        this.color[i] = 0;
        this.size[i] = 1;
        this.target[i] = 1;
      }
    }
  }

  /** Greedy nearest matching: every new dot takes the nearest old dot that is still free. */
  private match(next: DotBuffer, origin: Int32Array, taken: Uint8Array, random: () => number) {
    const { cols, rows } = this;
    let free = 0;
    const open = new Uint8Array(this.length);
    for (let i = 0; i < this.length; i++) {
      if (this.isShown(i)) {
        open[i] = 1;
        free++;
      }
    }
    const take = (to: number, from: number) => {
      origin[to] = from;
      taken[from] = 1;
      open[from] = 0;
      free--;
    };
    const waiting: number[] = [];
    for (let i = 0; i < this.length; i++) {
      if (!next.color[i]) continue;
      if (open[i]) take(i, i);
      else waiting.push(i);
    }
    for (let i = waiting.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      const swap = waiting[i];
      waiting[i] = waiting[j];
      waiting[j] = swap;
    }
    for (const to of waiting) {
      if (free <= 0) return;
      const x = to % cols;
      const y = Math.floor(to / cols);
      let best = -1;
      let bestD = Infinity;
      const limit = Math.max(cols, rows);
      const look = (cx: number, cy: number) => {
        if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) return;
        const at = cy * cols + cx;
        if (!open[at]) return;
        const d = (cx - x) ** 2 + (cy - y) ** 2;
        if (d < bestD) {
          bestD = d;
          best = at;
        }
      };
      for (let r = 1; r <= limit && r * r <= bestD; r++) {
        for (let k = -r; k <= r; k++) {
          look(x + k, y - r);
          look(x + k, y + r);
          if (k > -r && k < r) {
            look(x - r, y + k);
            look(x + r, y + k);
          }
        }
      }
      if (best >= 0) take(to, best);
    }
  }

  /** Drops dots out in a seeded order: 0 shows all, 1 none. Pass `duration` to ease there. */
  dissolve(amount: number, options: DissolveOptions = {}): void {
    const to = Math.min(1, Math.max(0, amount || 0));
    const seed = options.seed ?? this.rankSeed;
    if (!this.ranks || seed !== this.rankSeed) {
      this.rankSeed = seed;
      this.ranks = dissolveOrder(this.length, seed);
    }
    const duration = options.duration ?? 0;
    this.amountTo = to;
    if (duration <= 0 || to === this.amount) {
      this.amount = to;
      this.amountSpan = 0;
      return;
    }
    this.amountFrom = this.amount;
    this.amountStart = this.clock;
    this.amountSpan = duration;
  }

  /** Throws every dot off its place and (by default) back again. */
  scatter(options: ScatterOptions = {}): void {
    const distance = options.distance ?? 10;
    const duration = Math.max(0.01, options.duration ?? 0.9);
    const returns = options.returns ?? true;
    const random = mulberry32(hashSeed(options.seed ?? 1));
    for (let i = 0; i < this.length; i++) {
      if (!this.color[i] || this.doomed[i]) continue;
      let angle = random() * Math.PI * 2;
      if (options.from) {
        const away = Math.atan2(Math.floor(i / this.cols) - options.from.y, (i % this.cols) - options.from.x);
        angle = away + (random() - 0.5) * 0.9;
      }
      const reach = distance * (0.35 + 0.65 * random());
      const x = Math.cos(angle) * reach;
      const y = Math.sin(angle) * reach;
      const delay = random() * duration * 0.15;
      if (returns) this.run(i, delay, duration, this.size[i], this.target[i], this.ox[i], this.oy[i], 0, 0, x, y);
      else this.run(i, delay, duration, this.size[i], this.target[i], this.ox[i], this.oy[i], x, y, 0, 0);
    }
  }

  /** Jumps to the end of every transition, e.g. under reduced motion. */
  finish(): void {
    for (let i = 0; i < this.length; i++) {
      if (this.active[i]) this.start[i] = this.clock - this.span[i] - 1;
      else this.size[i] = this.target[i];
    }
    if (this.amountSpan > 0) this.amountStart = this.clock - this.amountSpan - 1;
    this.step(0);
  }

  /** Advances by `dt` seconds. Returns false once nothing moves, so the loop can sleep. */
  step(dt: number): boolean {
    this.clock += Math.max(0, dt) || 0;
    const blend = 1 - Math.exp(-14 * Math.max(0, dt));
    let easing = false;
    for (let i = 0; i < this.length; i++) {
      if (this.active[i]) {
        const p = Math.min(1, Math.max(0, (this.clock - this.start[i]) / this.span[i]));
        const at = i * 7;
        const e = easeInOut(p);
        const arc = p >= 1 ? 0 : Math.sin(Math.PI * p);
        this.ox[i] = this.tween[at + 1] + (this.tween[at + 3] - this.tween[at + 1]) * e + this.tween[at + 5] * arc;
        this.oy[i] = this.tween[at + 2] + (this.tween[at + 4] - this.tween[at + 2]) * e + this.tween[at + 6] * arc;
        this.size[i] = p >= 1 ? this.target[i] : Math.max(0, this.tween[at] + (this.target[i] - this.tween[at]) * easeOutBack(p));
        if (p >= 1) {
          this.active[i] = 0;
          this.moving--;
          if (this.doomed[i]) {
            this.doomed[i] = 0;
            this.color[i] = 0;
            this.size[i] = 1;
            this.target[i] = 1;
          }
        }
      } else if (this.size[i] !== this.target[i]) {
        const diff = this.target[i] - this.size[i];
        if (Math.abs(diff) * (1 - blend) < 0.01) this.size[i] = this.target[i];
        else {
          this.size[i] += diff * blend;
          easing = true;
        }
      }
    }
    this.easing = easing;
    if (this.amountSpan > 0) {
      const p = Math.min(1, (this.clock - this.amountStart) / this.amountSpan);
      this.amount = this.amountFrom + (this.amountTo - this.amountFrom) * p;
      if (p >= 1) this.amountSpan = 0;
    }
    return this.busy;
  }
}
