import { createRandom } from "@/lib/random";
import type { Gray } from "@/lib/render-modes";

/** Duration of one symmetric wing breathing cycle, in seconds. */
export const WING_PERIOD_SEC = 7.0;

/** Peak rotation of each wing half around the body spine (+/-6 degrees in radians). */
export const WING_MAX_RAD = (6 * Math.PI) / 180;

/** Perspective camera distance in normalized specimen units. */
export const WING_PERSPECTIVE_D = 2.55;

/** Container width breakpoint (CSS px) below which the stage crops to one wing and the body. */
export const MOBILE_BREAKPOINT = 640;

/** Computed pixel and UV layout for one hero container size. */
export interface StageGeometry {
  /** Hero canvas width in CSS pixels. */
  width: number;
  /** Hero canvas height in CSS pixels. */
  height: number;
  /** Fixed dot pitch in CSS pixels. */
  cell: number;
  /** Grid columns across `width`. */
  cols: number;
  /** Grid rows across `height`. */
  rows: number;
  /** Specimen bounding box left offset in CSS pixels. */
  specLeft: number;
  /** Specimen bounding box top offset in CSS pixels. */
  specTop: number;
  /** Specimen bounding box width in CSS pixels. */
  specWidth: number;
  /** Specimen bounding box height in CSS pixels. */
  specHeight: number;
  /** Left source UV boundary (0 on desktop, cropped to left wing + body on mobile). */
  uMin: number;
  /** Right source UV boundary (1 on desktop, cropped to left wing + body on mobile). */
  uMax: number;
  /** True when container width is below `MOBILE_BREAKPOINT`. */
  compact: boolean;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const round2 = (v: number): number => Math.round(v * 100) / 100;

/**
 * Computes the fixed-grid and specimen bounding geometry for a given container size.
 * `reserve` is the height in px that the text at the bottom needs, so the specimen ends above it.
 */
export function computeStageGeometry(
  width: number,
  height: number,
  cell: number,
  aspect: number,
  reserve = 0,
): StageGeometry {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const safeCell = Math.max(2, Math.round(cell));
  const cols = Math.max(1, Math.ceil(safeW / safeCell));
  const rows = Math.max(1, Math.ceil(safeH / safeCell));
  const compact = safeW < MOBILE_BREAKPOINT;

  // Desktop shows the full symmetric specimen spanning ~93% of width; mobile crops to one wing + body.
  const uMin = compact ? 0.0 : 0;
  const uMax = compact ? 0.58 : 1;
  const cropAspect = aspect * (uMax - uMin);

  const padX = compact ? safeW * 0.02 : safeW * 0.035;
  const topPad = compact ? safeH * 0.06 : safeH * 0.045;
  const availW = safeW - padX * 2;
  const availH = Math.max(safeH * 0.3, Math.min(safeH * (compact ? 0.58 : 0.77), safeH - topPad - Math.max(0, reserve)));

  let specWidth = availW;
  let specHeight = specWidth / cropAspect;
  if (specHeight > availH) {
    specHeight = availH;
    specWidth = specHeight * cropAspect;
  }

  const specLeft = (safeW - specWidth) * 0.5;
  const specTop = topPad + (availH - specHeight) * (compact ? 0.5 : 0.42);

  return {
    width: safeW,
    height: safeH,
    cell: safeCell,
    cols,
    rows,
    specLeft,
    specTop,
    specWidth,
    specHeight,
    uMin,
    uMax,
    compact,
  };
}

/**
 * Samples grayscale luminance at specimen coordinate `(u, v)` after inverse-projecting
 * both wing halves by `wingAngle` (+/-6 deg) around the central body spine with perspective.
 * The fixed dot grid stays stationary so the artwork moves smoothly through the dots.
 */
export function sampleWingLuminance(src: Gray, u: number, v: number, wingAngle: number): number {
  if (u < 0 || u > 1 || v < 0 || v > 1) return 0;

  let su = u;
  let sv = v;

  if (Math.abs(wingAngle) > 1e-4) {
    const hx = u - 0.5;
    const absX = Math.abs(hx);
    const bodyCore = 0.052;
    const blendSpan = 0.045;
    if (absX > bodyCore) {
      const weight = clamp01((absX - bodyCore) / blendSpan);
      const effAngle = wingAngle * weight;
      const cosA = Math.cos(effAngle);
      const sinA = Math.sin(effAngle);
      const arm = absX - bodyCore;
      const denom = WING_PERSPECTIVE_D * cosA + arm * sinA;
      if (denom > 0.15) {
        const s = (arm * WING_PERSPECTIVE_D) / denom;
        const z = s * sinA;
        const invScale = (WING_PERSPECTIVE_D - z) / WING_PERSPECTIVE_D;
        su = 0.5 + (hx < 0 ? -(bodyCore + s) : bodyCore + s);
        sv = 0.5 + (v - 0.5) * invScale;
      }
    }
  }

  if (su < 0 || su > 1 || sv < 0 || sv > 1) return 0;
  const fx = su * (src.width - 1);
  const fy = sv * (src.height - 1);
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(src.width - 1, x0 + 1);
  const y1 = Math.min(src.height - 1, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;
  const d = src.data;
  const row0 = y0 * src.width;
  const row1 = y1 * src.width;
  const a = d[row0 + x0] * (1 - tx) + d[row0 + x1] * tx;
  const b = d[row1 + x0] * (1 - tx) + d[row1 + x1] * tx;
  return a * (1 - ty) + b * ty;
}

/** Maps a specimen UV coordinate `(u, v)` to hero container percentages rounded to 2 decimals. */
export function specimenToHeroPct(
  u: number,
  v: number,
  geom: StageGeometry,
): { leftPct: number; topPct: number } {
  const normU = (u - geom.uMin) / Math.max(0.01, geom.uMax - geom.uMin);
  const px = geom.specLeft + normU * geom.specWidth;
  const py = geom.specTop + v * geom.specHeight;
  return {
    leftPct: round2((px / geom.width) * 100),
    topPct: round2((py / geom.height) * 100),
  };
}

/** Resolves a lens side length in CSS pixels snapped cleanly to the fixed cell grid. */
export function resolveLensSizePx(size: number | undefined, geom: StageGeometry): number {
  const raw = size ?? 0.27;
  const base = raw <= 1 ? raw * geom.specHeight : raw;
  const minPx = Math.max(64, geom.cell * 16);
  const maxPx = Math.min(geom.specWidth * 0.44, geom.specHeight * 0.46, 210);
  const snapped = Math.round(clamp(base, minPx, Math.max(minPx, maxPx)) / geom.cell) * geom.cell;
  return Math.max(minPx, snapped);
}

/** Selects visible hotspots for the current viewport (capped at 2 inside the cropped mobile view). */
export function selectVisibleHotspots<T extends { x: number }>(
  list: readonly T[],
  geom: StageGeometry,
): T[] {
  if (!geom.compact) return [...list];
  const inside = list.filter((h) => h.x >= geom.uMin - 0.06 && h.x <= geom.uMax + 0.06).slice(0, 2);
  return inside.length > 0 ? inside : list.slice(0, 2);
}

/** Computes a deterministic patrol coordinate across the specimen while `state === "loading"`. */
export function loadingSweepTarget(
  index: number,
  timeSec: number,
  compact: boolean,
): { x: number; y: number } {
  const phase = index * 2.13 + 0.4;
  const fx = 0.78 + index * 0.17;
  const fy = 0.56 + index * 0.13;
  const minX = compact ? 0.14 : 0.16;
  const maxX = compact ? 0.52 : 0.84;
  const cx = (minX + maxX) * 0.5;
  const rx = (maxX - minX) * 0.48;
  const x = cx + Math.sin(timeSec * fx * 1.45 + phase) * rx;
  const y = 0.48 + Math.sin(timeSec * fy * 1.7 + phase * 1.37) * 0.26;
  return { x: clamp(x, minX, maxX), y: clamp(y, 0.2, 0.76) };
}

/** Deterministic procedural fallback specimen used only if a custom image URL fails to decode. */
export function createFallbackSpecimen(): Gray {
  const rnd = createRandom("specimen-fallback");
  const width = 240;
  const height = 135;
  const data = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    const ny = (y / (height - 1)) * 2 - 1;
    for (let x = 0; x < width; x++) {
      const nx = Math.abs((x / (width - 1)) * 2 - 1);
      const wing = Math.hypot((nx - 0.36) * 1.15, ny * 1.15);
      const body = Math.hypot(nx * 5.2, ny * 1.35);
      const v = Math.max(0, 1 - Math.min(wing, body));
      data[y * width + x] = clamp01(v * 0.92 + (rnd.next() - 0.5) * 0.06);
    }
  }
  return { width, height, data };
}
