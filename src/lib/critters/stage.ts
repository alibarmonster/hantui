/**
 * The little stage every critter is drawn on: 60 by 14 dots with a ground line. Drawings are
 * short strings ("row/row"), one letter per color, so the whole set stays small. "." leaves a
 * dot alone and "_" empties it. Pure, no DOM.
 */

export const CRITTER_COLS = 60;
export const CRITTER_ROWS = 14;
const GROUND = CRITTER_ROWS - 1;

const KEYS = "gGwsSyYorRpbBucCtnNPhH-";
/** Colors by number: the letter at `KEYS[n - 1]`. */
export const CRITTER_COLORS: readonly string[] = [
  "#4be36a", "#249c48", "#f5f5f8", "#cbcbd9", "#8b8b97", "#ffd93d", "#c79a1e", "#ff9d3a",
  "#f23a45", "#a81830", "#ff94a8", "#4f8ff7", "#2f5db0", "#a6c9ff", "#27d3e8", "#16798c",
  "#eab676", "#c0814a", "#8d5b33", "#b06bf0", "#aaa5c2", "#746f8e", "#66666f",
];

/** -1 left, 0 ahead, 1 right: where the eyes point. */
export type Gaze = -1 | 0 | 1;

export interface Pose {
  /** "look" is the still pose facing you: hover and errors. */
  mode: "loop" | "end" | "look";
  /** Frame at 12 a second. */
  t: number;
  /** Where the eyes point in the "look" pose. */
  gaze: Gaze;
}

export interface CritterArt {
  /** Frames in the loop. */
  loop: number;
  /** Frames of the ending; the last one holds. */
  end: number;
  /** Loop frames where stopping looks right. */
  rest: readonly number[];
  /** How far (in dots, each way) `progress` moves the animal. */
  reach: number;
  draw(stage: Stage, pose: Pose): void;
}

export class Stage {
  readonly data = new Uint8Array(CRITTER_COLS * CRITTER_ROWS);
  /** Horizontal shift of everything drawn after setting it, in dots. */
  shift = 0;

  /** One dot. A key of "_" empties it. */
  dot(x: number, y: number, key: string): void {
    const cx = Math.round(x) + this.shift;
    const cy = Math.round(y);
    if (cx < 0 || cy < 0 || cx >= CRITTER_COLS || cy >= CRITTER_ROWS) return;
    this.data[cy * CRITTER_COLS + cx] = KEYS.indexOf(key) + 1;
  }

  /** A drawing with its top left corner at x, y. `flip` mirrors it. */
  put(x: number, y: number, art: string, flip = false): void {
    const rows = art.split("/");
    const width = Math.max(...rows.map((row) => row.length));
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        if (row[i] !== ".") this.dot(x + (flip ? width - 1 - i : i), y + j, row[i]);
      }
    });
  }

  /** A straight run of dots. */
  line(x0: number, y0: number, x1: number, y1: number, key: string): void {
    const steps = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= steps; i++) this.dot(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, key);
  }

  /** A filled ellipse around a center given in dots. */
  oval(cx: number, cy: number, rx: number, ry: number, key: string): void {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) this.dot(x, y, key);
      }
    }
  }

  /** A white eye, 3 dots square, with a pupil that follows `gaze`. */
  eye(x: number, y: number, gaze: Gaze = 0): void {
    this.put(x, y, "www/www/www");
    this.dot(x + 1 + gaze, y + 1, "_");
  }

  /** Draws scenery that stays put when `progress` moves the animal. */
  pinned(draw: () => void): void {
    const kept = this.shift;
    this.shift = 0;
    draw();
    this.shift = kept;
  }

  /** The dotted ground line. */
  ground(from = 0, to = CRITTER_COLS - 1): void {
    this.pinned(() => {
      for (let x = from; x <= to; x++) this.dot(x, GROUND, "-");
    });
  }

  /** A water line with a lazy swell and a few drops below. It never moves with `progress`. */
  water(t: number, surface = 10): void {
    this.pinned(() => {
      for (let x = 0; x < CRITTER_COLS; x++) {
        const swell = (x + (t >> 1)) % 12;
        this.dot(x, surface + (swell < 6 ? 0 : 1), "c");
        if ((x + (t >> 2)) % 5 === 0) this.dot(x, surface + 3, "C");
        if ((x * 7 + (t >> 2)) % 11 === 0) this.dot(x, surface + 2, "c");
      }
    });
  }
}
