/**
 * Picture sources for a dot grid: character sprites, a function of (x, y, t) and sampled
 * pixels. All pure, no DOM. Use them through `@/lib/dot-grid`.
 */

import { hexToRgb } from "@/lib/color";
import type { DotSource } from "@/lib/dot-grid/model";

/** Palette-indexed frames, as made by `spriteSheet` in `@/lib/pixel-art/sprites`. Index 0 is empty. */
export interface DotSheet {
  w: number;
  h: number;
  frames: readonly Uint8Array[];
}

/** One frame as rows of characters, several frames, or a palette-indexed sheet. */
export type DotArt = readonly string[] | readonly (readonly string[])[] | DotSheet;

export interface SpriteDotSource extends DotSource {
  /** Number of frames. `read(out, t)` takes frame `floor(t)` and wraps around. */
  readonly frames: number;
}

const isSheet = (art: DotArt): art is DotSheet => !Array.isArray(art);
const isFrames = (art: readonly string[] | readonly (readonly string[])[]): art is readonly (readonly string[])[] => Array.isArray(art[0]);

/**
 * A source from sprite frames. With strings, `key` maps characters to color numbers (1 is the
 * grid's first color); `.` and unknown characters are empty. Without `key`, the digits 1-9 are
 * the color numbers.
 */
export function spriteSource(art: DotArt, key?: Readonly<Record<string, number>>): SpriteDotSource {
  let cols = 0;
  let rows = 0;
  let frames: readonly Uint8Array[];
  if (isSheet(art)) {
    cols = art.w;
    rows = art.h;
    frames = art.frames;
  } else {
    const list: readonly (readonly string[])[] = isFrames(art) ? art : [art];
    for (const frame of list) {
      rows = Math.max(rows, frame.length);
      for (const row of frame) cols = Math.max(cols, row.length);
    }
    frames = list.map((frame) => {
      const data = new Uint8Array(cols * rows);
      frame.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) {
          const char = row[x];
          data[y * cols + x] = key ? (key[char] ?? 0) : char >= "1" && char <= "9" ? Number(char) : 0;
        }
      });
      return data;
    });
  }
  const count = frames.length;
  return {
    cols,
    rows,
    frames: count,
    read(out, t = 0) {
      if (!count) return;
      const index = ((Math.floor(t) % count) + count) % count;
      out.color.set(frames[index].subarray(0, out.color.length));
    },
  };
}

/**
 * A source computed per dot. Return the color number (0 for empty). `dot.size` starts at 1 and
 * can be changed for this dot.
 */
export function functionSource(cols: number, rows: number, paint: (x: number, y: number, t: number, dot: { size: number }) => number): DotSource {
  return {
    cols,
    rows,
    read(out, t = 0) {
      const dot = { size: 1 };
      for (let y = 0; y < out.rows; y++) {
        for (let x = 0; x < out.cols; x++) {
          dot.size = 1;
          const i = y * out.cols + x;
          out.color[i] = paint(x, y, t, dot);
          out.size[i] = dot.size;
        }
      }
    },
  };
}

/** Decoded RGBA pixels, e.g. an `ImageData` or `sampleSource(...)` output. */
export interface DotImage {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array;
}

export interface ImageSourceOptions {
  /** Dots per row. */
  cols: number;
  /** Number of rows. */
  rows: number;
  /**
   * Hex colors in the grid's order: each dot takes the nearest one. Without it every dot is
   * color 1 and its size follows how dark the area is.
   */
  colors?: readonly string[];
  /** In size mode, grow dots with lightness instead of darkness. @default false */
  invert?: boolean;
  /** Cells whose average alpha is below this (0-1) stay empty. @default 0.5 */
  alpha?: number;
  /** "cover" crops the image to fill the grid, "contain" keeps it whole. @default "cover" */
  fit?: "cover" | "contain";
}

/** A source sampled from pixels: each dot averages the area under it. */
export function imageSource(image: DotImage, options: ImageSourceOptions): DotSource {
  const { cols, rows, colors, invert = false, alpha = 0.5, fit = "cover" } = options;
  const palette = colors?.map(hexToRgb);
  return {
    cols,
    rows,
    read(out) {
      const { width, height, data } = image;
      if (!width || !height || !cols || !rows) return;
      const scale = (fit === "cover" ? Math.min : Math.max)(width / cols, height / rows);
      const left = (width - cols * scale) / 2;
      const top = (height - rows * scale) / 2;
      for (let y = 0; y < out.rows; y++) {
        for (let x = 0; x < out.cols; x++) {
          const x0 = Math.floor(left + x * scale);
          const y0 = Math.floor(top + y * scale);
          const x1 = Math.max(x0 + 1, Math.floor(left + (x + 1) * scale));
          const y1 = Math.max(y0 + 1, Math.floor(top + (y + 1) * scale));
          let r = 0;
          let g = 0;
          let b = 0;
          let a = 0;
          let total = 0;
          for (let py = y0; py < y1; py++) {
            for (let px = x0; px < x1; px++) {
              total++;
              if (px < 0 || py < 0 || px >= width || py >= height) continue;
              const at = (py * width + px) * 4;
              const weight = data[at + 3] / 255;
              r += data[at] * weight;
              g += data[at + 1] * weight;
              b += data[at + 2] * weight;
              a += weight;
            }
          }
          if (!a || a / total < alpha) continue;
          r /= a;
          g /= a;
          b /= a;
          const i = y * out.cols + x;
          if (palette) {
            let best = 0;
            let bestD = Infinity;
            palette.forEach(([pr, pg, pb], index) => {
              const d = (r - pr) ** 2 * 0.3 + (g - pg) ** 2 * 0.59 + (b - pb) ** 2 * 0.11;
              if (d < bestD) {
                bestD = d;
                best = index + 1;
              }
            });
            out.color[i] = best;
          } else {
            const light = (r * 0.2126 + g * 0.7152 + b * 0.0722) / 255;
            const size = invert ? light : 1 - light;
            if (size <= 0.04) continue;
            out.color[i] = 1;
            out.size[i] = size;
          }
        }
      }
    },
  };
}
