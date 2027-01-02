import { orderedDither, type BayerSize } from "@/lib/glyph/bayer";
import { hashSeed, mulberry32 } from "@/lib/random";

/** A single-channel grayscale grid sampled from an image or procedural drawing. */
export interface Gray {
  /** Grid width in cells. */
  width: number;
  /** Grid height in cells. */
  height: number;
  /** Perceived luminance per cell in row-major order, 0 (darkest) to 1 (lightest). */
  data: Float32Array;
}

/** Supported flat-ink print styles that share one input and output layout. */
export type PrintMode = "bayer" | "noise" | "solid" | "edges" | "blocks" | "lines";

/** All six print modes in canonical order. */
export const PRINT_MODES: readonly PrintMode[] = [
  "bayer",
  "noise",
  "solid",
  "edges",
  "blocks",
  "lines",
] as const;

/** Options controlling tone mapping and print geometry in `printMode`. */
export interface PrintModeOptions {
  /** Number of flat ink indices in the output (0 to levels - 1). @default 3 */
  levels?: number;
  /** Seed for deterministic randomness in `noise`. @default 1 */
  seed?: number | string;
  /** Invert luminance (1 - v) before printing. @default false */
  invert?: boolean;
  /** Contrast multiplier around 0.5. @default 1 */
  contrast?: number;
  /** Brightness offset added after contrast (-0.5 to 0.5). @default 0 */
  bias?: number;
  /** Ordered Bayer matrix size used by `bayer` and `blocks`. @default 4 */
  bayerSize?: BayerSize;
  /** Square tile width in cells for `blocks`. @default 3 */
  blockSize?: number;
  /** Line period in cells for `lines`. @default 4 */
  lineSpacing?: number;
  /** Line angle in degrees for `lines` (0 = horizontal, 45 = diagonal). @default 0 */
  lineAngle?: number;
  /** Sobel gradient gain for `edges` (higher reveals finer detail). @default 1.65 */
  edgeGain?: number;
}

const clamp01 = (v: number): number => (v > 0 ? (v < 1 ? v : 1) : 0);

function adjust(raw: number, invert: boolean, contrast: number, bias: number): number {
  let v = clamp01(raw);
  if (invert) v = 1 - v;
  if (contrast !== 1 || bias !== 0) {
    v = clamp01((v - 0.5) * contrast + 0.5 + bias);
  }
  return v;
}

/**
 * Converts a grayscale grid into flat ink indices (0 to `levels - 1`) using one of six print
 * styles. Output always has length `gray.width * gray.height`, so modes can be mixed per band,
 * per tile or inside a spotlight window. Pure and deterministic for a given `seed`.
 */
export function printMode(gray: Gray, mode: PrintMode, opts: PrintModeOptions = {}): Uint8Array {
  const width = Math.max(0, Math.floor(gray.width));
  const height = Math.max(0, Math.floor(gray.height));
  const total = width * height;
  if (total === 0) return new Uint8Array(0);

  const levels = Math.max(2, Math.min(255, Math.round(opts.levels ?? 3)));
  const top = levels - 1;
  const invert = opts.invert ?? false;
  const contrast = Number.isFinite(opts.contrast) ? (opts.contrast as number) : 1;
  const bias = Number.isFinite(opts.bias) ? (opts.bias as number) : 0;
  const bayerSize: BayerSize = opts.bayerSize === 2 || opts.bayerSize === 8 ? opts.bayerSize : 4;
  const src = gray.data;
  const out = new Uint8Array(total);

  if (mode === "bayer") {
    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = 0; x < width; x++) {
        const i = row + x;
        const v = adjust(src[i] ?? 0, invert, contrast, bias);
        out[i] = orderedDither(v, x, y, levels, bayerSize);
      }
    }
    return out;
  }

  if (mode === "noise") {
    const rnd = mulberry32(hashSeed(opts.seed ?? 1));
    for (let i = 0; i < total; i++) {
      const v = adjust(src[i] ?? 0, invert, contrast, bias);
      const scaled = v * top;
      const base = Math.floor(scaled);
      if (base >= top) {
        out[i] = top;
      } else {
        // Threshold stays strictly in (0, 1) so pure 0 stays 0 and pure 1 stays top.
        const threshold = 0.001 + rnd() * 0.998;
        out[i] = scaled - base > threshold ? base + 1 : base;
      }
    }
    return out;
  }

  if (mode === "solid") {
    for (let i = 0; i < total; i++) {
      const v = adjust(src[i] ?? 0, invert, contrast, bias);
      out[i] = Math.min(top, Math.floor(v * levels));
    }
    return out;
  }

  if (mode === "blocks") {
    const block = Math.max(2, Math.round(opts.blockSize ?? 3));
    for (let by = 0; by < height; by += block) {
      const yEnd = Math.min(height, by + block);
      const gy = Math.floor(by / block);
      for (let bx = 0; bx < width; bx += block) {
        const xEnd = Math.min(width, bx + block);
        const gx = Math.floor(bx / block);
        let sum = 0;
        let count = 0;
        for (let y = by; y < yEnd; y++) {
          const row = y * width;
          for (let x = bx; x < xEnd; x++) {
            sum += adjust(src[row + x] ?? 0, invert, contrast, bias);
            count++;
          }
        }
        const avg = count > 0 ? sum / count : 0;
        const ink = orderedDither(avg, gx, gy, levels, bayerSize);
        for (let y = by; y < yEnd; y++) {
          const row = y * width;
          for (let x = bx; x < xEnd; x++) {
            out[row + x] = ink;
          }
        }
      }
    }
    return out;
  }

  if (mode === "lines") {
    const spacing = Math.max(2, opts.lineSpacing ?? 4);
    const angle = ((opts.lineAngle ?? 0) * Math.PI) / 180;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = 0; x < width; x++) {
        const i = row + x;
        const v = adjust(src[i] ?? 0, invert, contrast, bias);
        const scaled = v * top;
        const base = Math.floor(scaled);
        if (base >= top) {
          out[i] = top;
        } else {
          const coord = y * cosA - x * sinA + 0.35;
          const phase = (((coord / spacing) % 1) + 1) % 1;
          const wave = Math.abs(phase * 2 - 1);
          const threshold = 0.04 + wave * 0.92;
          out[i] = scaled - base > threshold ? base + 1 : base;
        }
      }
    }
    return out;
  }

  // `edges`: Sobel gradient magnitude quantized to crisp ink contours.
  const gain = Number.isFinite(opts.edgeGain) ? Math.max(0.1, opts.edgeGain as number) : 1.65;
  const lum = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    lum[i] = adjust(src[i] ?? 0, invert, contrast, bias);
  }
  const at = (x: number, y: number): number => {
    const cx = x < 0 ? 0 : x >= width ? width - 1 : x;
    const cy = y < 0 ? 0 : y >= height ? height - 1 : y;
    return lum[cy * width + cx];
  };
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const tl = at(x - 1, y - 1);
      const tc = at(x, y - 1);
      const tr = at(x + 1, y - 1);
      const ml = at(x - 1, y);
      const mr = at(x + 1, y);
      const bl = at(x - 1, y + 1);
      const bc = at(x, y + 1);
      const br = at(x + 1, y + 1);
      const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      const mag = Math.hypot(gx, gy) * 0.25 * gain;
      if (mag <= 0.22) {
        out[row + x] = 0;
      } else {
        const norm = clamp01((mag - 0.22) / 0.68);
        out[row + x] = Math.min(top, 1 + Math.floor(norm * top));
      }
    }
  }
  return out;
}
