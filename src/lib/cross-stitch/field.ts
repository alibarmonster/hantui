/**
 * Pure TypeScript twin of the Cross Stitch Field (#325) shader and grid layout builders
 * for `field`, `meter`, `bars`, `word`, and `gather` modes.
 *
 * Uses the exact same analytical cross SDF (two independent `/` and `\` bars matching
 * `MARK_ID.cross` in `@/lib/dot-grid/paint`), stepped embroidery zones, rim scatter,
 * sewing-in row choreography, and pointer `+` twist as `shader.glsl.ts`.
 */

import type { Vec3 } from "@/lib/color";
import {
  CROSS_STITCH_CONSTANTS,
  type CrossStitchBarItem,
  type CrossStitchShape,
  type ResolvedCrossStitchPalette,
} from "@/lib/cross-stitch/palettes";
import { createDotBuffer, dotText } from "@/lib/dot-grid";
import { createRandom } from "@/lib/random";

const SQRT1_2 = Math.SQRT1_2;
const TAU = Math.PI * 2;
const DOT_SHARE = CROSS_STITCH_CONSTANTS.dotShare;
const ARM_RATIO = CROSS_STITCH_CONSTANTS.armRatio;

/** Normalized GLSL UV rectangle `[left, bottom, right, top]` kept clear of stitches. */
export type CrossStitchClearRect = readonly [left: number, bottom: number, right: number, top: number];

/** Parameters for evaluating or rendering a Cross Stitch `field` frame. */
export interface CrossStitchFieldRenderOptions {
  /** Silhouette shape. */
  shape: CrossStitchShape;
  /** Resolved embroidery RGB palette. */
  palette: ResolvedCrossStitchPalette;
  /** Cell pitch in CSS pixels. */
  cell: number;
  /** Device pixel ratio (1–2). */
  dpr: number;
  /** Animation time in seconds. */
  time: number;
  /** Sewing-in reveal progress in [0, 1] (`1` = finished stitching). */
  revealProgress: number;
  /** Deterministic seed. */
  seed: number;
  /** Optional clear-box rectangle in GLSL UV `[left, bottom, right, top]`. */
  clearRect?: CrossStitchClearRect;
  /** Optional pointer position in GLSL pixel coordinates `[x, y]` and strength `0..1`. */
  pointer?: readonly [x: number, y: number, strength: number];
}

const clamp = (v: number, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
const fract = (v: number) => v - Math.floor(v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

function hash12(px: number, py: number): number {
  let x = fract(px * 0.1031);
  let y = fract(py * 0.1031);
  let z = x;
  const d = x * (y + 33.33) + y * (z + 33.33) + z * (x + 33.33);
  x += d;
  y += d;
  z += d;
  return fract((x + y) * z);
}

function vnoise(px: number, py: number): number {
  const ix = Math.floor(px);
  const iy = Math.floor(py);
  const fx = px - ix;
  const fy = py - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  return lerp(
    lerp(hash12(ix, iy), hash12(ix + 1, iy), sx),
    lerp(hash12(ix, iy + 1), hash12(ix + 1, iy + 1), sx),
    sy,
  );
}

/**
 * Signed distance to a single diagonal stitch bar along `(u, v)` trimmed to progress `p` in `[0, 1]`.
 * At `p = 1` the union of slash + backslash matches `MARK_ID.cross` in `src/lib/dot-grid/paint.ts`
 * identically: `halfLen = (2 - armRatio) * r / sqrt(2)`, `halfThick = armRatio * r / sqrt(2)`.
 */
function sdBarProgress(u: number, v: number, r: number, progress: number): number {
  if (progress <= 0.001) return 1e5;
  const halfLen = ((2 - ARM_RATIO) * r) * SQRT1_2;
  const halfThick = (ARM_RATIO * r) * SQRT1_2;
  const curLen = halfLen * clamp(progress, 0, 1);
  // Start sewing from the bottom-left end (-halfLen) toward +halfLen.
  const uCenter = -halfLen + curLen;
  const du = Math.abs(u - uCenter) - curLen;
  const dv = Math.abs(v) - halfThick;
  return Math.hypot(Math.max(du, 0), Math.max(dv, 0)) + Math.min(Math.max(du, dv), 0);
}

/**
 * Anti-aliased coverage (0..1) of a two-stroke cross-stitch at local cell offset `(lx, ly)` in `[-0.5, 0.5]`.
 * `stitchProgress` in `[0, 1]`: `0..0.5` sews `/`, `0.5..1` sews `\`.
 * `twist` in `[0, 1]` rotates `×` by `45°` into `+`.
 */
export function crossStitchCoverage(
  lx: number,
  ly: number,
  cellPx: number,
  stitchProgress: number,
  twist = 0,
): number {
  if (stitchProgress <= 0.001) return 0;
  const angle = twist * (Math.PI / 4);
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const rx = lx * ca - ly * sa;
  const ry = lx * sa + ly * ca;

  const r = 0.5 * DOT_SHARE;
  // Rotated 45-deg coordinates along `/` (u1) and `\` (u2).
  const u1 = (rx + ry) * SQRT1_2;
  const v1 = (rx - ry) * SQRT1_2;
  const u2 = (rx - ry) * SQRT1_2;
  const v2 = (rx + ry) * SQRT1_2;

  const p1 = clamp(stitchProgress * 2, 0, 1);
  const p2 = clamp(stitchProgress * 2 - 1, 0, 1);

  const d1 = sdBarProgress(u1, v1, r, p1);
  const d2 = sdBarProgress(u2, v2, r, p2);
  const sdPx = Math.min(d1, d2) * cellPx;
  return clamp(0.5 - sdPx, 0, 1);
}

/**
 * Evaluate which thread (0 = empty/weave only, 1..4 = stepped body, 5 = highlight, 6 = accent)
 * occupies cell `(cidX, cidY)` at normalized UV `(uvx, uvy)` in GLSL bottom-left coordinates.
 */
export function evalFieldCell(
  shape: CrossStitchShape,
  uvx: number,
  uvy: number,
  cidX: number,
  cidY: number,
  time: number,
  seed: number,
  clearRect: CrossStitchClearRect,
): number {
  const sx = fract(seed * 0.371) * 19.3;
  const sy = fract(seed * 0.719) * 23.7;
  const wave =
    (vnoise(uvx * 4.2 + sx, uvy * 3.2 + sy) - 0.5) * 0.13 +
    (vnoise(uvx * 9.5 + sx + 4.1, uvy * 7.5 + sy + 2.3) - 0.5) * 0.05;

  // `depth` > 0 means inside the stitched landscape; `depth` <= 0 is open sky/clear area.
  // `depth` ~ 0 is the bright rim crest; larger `depth` goes deeper into the dense dark base.
  let depth = 0;
  let edgeSpan = 0.44;
  let isArch = false;

  if (shape === "valley") {
    const dx = (uvx - 0.5) * 2.0;
    const rim = 0.36 + 0.34 * Math.pow(Math.abs(dx), 1.65) + wave;
    depth = rim - uvy;
    edgeSpan = 0.46;
  } else if (shape === "arch") {
    // Sweeping overhead crown (matches ref-c): bright loose crest along top edge, fading down into deep concave hollow.
    isArch = true;
    const dx = (uvx - 0.5) * 2.0;
    const topRim = 0.94 - 0.08 * Math.pow(Math.abs(dx), 2.1) + wave * 0.55;
    const innerHollow = 0.72 - 0.56 * Math.pow(Math.abs(dx), 1.55) + wave * 0.65;
    // Above `topRim`: loose crest stitches (depth <= 0). Below `innerHollow`: empty dark hollow.
    if (uvy > topRim) {
      depth = topRim - uvy; // negative -> loose bright crest stitches above the arch!
    } else if (uvy < innerHollow - 0.08) {
      return 0;
    } else {
      const bandThickness = Math.max(0.14, topRim - innerHollow);
      depth = topRim - uvy;
      edgeSpan = bandThickness;
    }
  } else if (shape === "hill") {
    const dx = (uvx - 0.5) * 2.0;
    const rim = 0.64 - 0.32 * Math.pow(Math.abs(dx), 1.55) + wave;
    depth = rim - uvy;
    edgeSpan = 0.48;
  } else {
    // border: stitched frame around all four edges with calm open center.
    const edgeDist = Math.min(Math.min(uvx, 1 - uvx), Math.min(uvy, 1 - uvy));
    depth = 0.28 + wave * 0.55 - edgeDist;
    edgeSpan = 0.28;
  }

  // Optional `clear` box carving with organic wave modulation so the box stays clear without a flat shelf.
  const [cl, cb, cr, ct] = clearRect;
  if (cr > cl && ct > cb) {
    const padX = 0.02;
    const padY = 0.025;
    const dxBox = Math.max(cl - padX - uvx, 0, uvx - (cr + padX));
    const dyBox = Math.max(cb - padY - uvy, 0, uvy - (ct + padY));
    const boxDist = Math.hypot(dxBox, dyBox);
    const carve = 1 - smoothstep(0.0, 0.15, Math.max(0, boxDist - wave * 0.32));
    depth -= carve * carve * 0.26;
  }

  const h = hash12(cidX + seed * 4.7, cidY + seed * 8.3);
  const hAccent = hash12(cidX * 1.37 + seed * 11.1, cidY * 1.37 + seed * 3.9);
  const hBlink = hash12(cidX * 0.83 + 17.3, cidY * 0.83 + 5.9);

  // Loose rim stitches floating above the crest (blink gently <= 0.45 Hz, 2% in accent + pale highlight).
  if (depth <= 0) {
    const rimZone = smoothstep(-0.27, 0.0, depth);
    if (rimZone <= 0.03) return 0;
    const blinkWave = 0.5 + 0.5 * Math.sin(time * (1.1 + hBlink * 0.8) + h * TAU);
    const alive = blinkWave > 0.16;
    const threshold = rimZone * rimZone * 0.9;
    if (!alive || h >= threshold) return 0;
    if (hAccent < CROSS_STITCH_CONSTANTS.accentRate * 2.5 || (rimZone > 0.65 && hAccent < 0.28)) {
      return 6; // accent
    }
    return rimZone > 0.48 && hAccent < 0.62 ? 5 : 4;
  }

  // Inside the stitched body: tone by crisp color steps from bright crest (near depth=0) to deep dense base!
  const norm = clamp(depth / Math.max(0.08, edgeSpan), 0, 1);

  // For `arch`, soften the inner concave underside smoothly into deep sparse stitches framing the headline.
  if (isArch && norm > 0.82) {
    const innerFade = smoothstep(1.06, 0.8, norm);
    if (h > innerFade * 0.85) return 0;
    return 1;
  }

  // Subtle organic perforations right near the rim so solid body transitions naturally into loose stitches.
  if (norm < 0.16 && h > 0.72 + norm * 1.45) {
    return 0;
  }

  // Accent and highlight sparkle along the immediate crest (like ref-a and ref-c).
  if (norm < 0.15) {
    if (hAccent < 0.22) return 6; // accent
    if (hAccent < 0.52) return 5; // highlight
    return 4; // brightest crest step
  }

  const bandPos = (1 - norm) * 4;
  let band = Math.floor(bandPos);
  const f = bandPos - band;
  // Crisp single-stitch dither along tone step boundaries.
  if (f > 0.74 && h < 0.34) band += 1;
  else if (f < 0.26 && h > 0.66) band -= 1;

  // Occasional subtle 2% accent stitch tucked into the upper third of the body.
  if (norm < 0.34 && hAccent < CROSS_STITCH_CONSTANTS.accentRate) return 6;

  return clamp(band + 1, 1, 4);
}

/** Row-by-row sewing progress (`0..1`) for cell `(cidX, cidY)` in a grid of `(cols, rows)`. */
export function cellSewProgress(
  cidX: number,
  cidY: number,
  cols: number,
  rows: number,
  revealProgress: number,
  topDown = false,
): number {
  if (revealProgress >= 0.999) return 1;
  if (revealProgress <= 0.001) return 0;
  const rowOrder = topDown ? rows - 1 - cidY : cidY;
  // Normalized rank across rows + subtle left-to-right progress within each row.
  const rank = (rowOrder + (cidX / Math.max(1, cols)) * 0.7) / Math.max(1, rows + 0.7);
  const strokeWindow = 0.16;
  return clamp((revealProgress * (1 + strokeWindow) - rank) / strokeWindow, 0, 1);
}

function colorForId(id: number, palette: ResolvedCrossStitchPalette): Vec3 {
  if (id === 1) return palette.steps[0];
  if (id === 2) return palette.steps[1];
  if (id === 3) return palette.steps[2];
  if (id === 4) return palette.steps[3];
  if (id === 5) return palette.highlight;
  if (id === 6) return palette.accent;
  return palette.weave;
}

/**
 * Render one frame of `mode="field"` into an RGBA `Uint8ClampedArray` (top-left origin).
 * Matches `shader.glsl.ts` analytically, including two-stroke sewing-in and subtle cloth weave.
 */
export function renderCrossStitchFieldBuffer(
  width: number,
  height: number,
  options: CrossStitchFieldRenderOptions,
  target?: Uint8ClampedArray,
): Uint8ClampedArray {
  const {
    shape,
    palette,
    cell,
    dpr,
    time,
    revealProgress,
    seed,
    clearRect = [0, 0, 0, 0],
    pointer = [0, 0, 0],
  } = options;
  const data = target ?? new Uint8ClampedArray(width * height * 4);
  const cellPx = Math.max(4, Math.round(cell * Math.max(dpr, 0.5)));
  const cols = Math.ceil(width / cellPx);
  const rows = Math.ceil(height / cellPx);
  const ptrRadiusPx = CROSS_STITCH_CONSTANTS.pointerRadiusPx * Math.max(dpr, 0.5);

  const cellIds = new Uint8Array(cols * rows);
  for (let cy = 0; cy < rows; cy++) {
    const uvy = ((cy + 0.5) * cellPx) / Math.max(1, height);
    for (let cx = 0; cx < cols; cx++) {
      const uvx = ((cx + 0.5) * cellPx) / Math.max(1, width);
      cellIds[cy * cols + cx] = evalFieldCell(shape, uvx, uvy, cx, cy, time, seed, clearRect);
    }
  }

  const [gr, gg, gb] = palette.ground;
  const [wr, wg, wb] = palette.weave;

  for (let py = 0; py < height; py++) {
    const fragY = height - (py + 0.5);
    const cy = Math.min(rows - 1, Math.max(0, Math.floor(fragY / cellPx)));
    const rowOffset = py * width * 4;
    for (let px = 0; px < width; px++) {
      const fragX = px + 0.5;
      const cx = Math.min(cols - 1, Math.max(0, Math.floor(fragX / cellPx)));
      const id = cellIds[cy * cols + cx];

      const centerX = (cx + 0.5) * cellPx;
      const centerY = (cy + 0.5) * cellPx;
      const lx = (fragX - centerX) / cellPx;
      const ly = (fragY - centerY) / cellPx;

      let r = gr;
      let g = gg;
      let b = gb;

      // Subtle background woven Aida cloth cross across every empty or partially-sewn cell.
      const weaveCov = crossStitchCoverage(lx, ly, cellPx, 1, 0);
      if (weaveCov > 0.001) {
        r = r + (wr - r) * weaveCov * 0.72;
        g = g + (wg - g) * weaveCov * 0.72;
        b = b + (wb - b) * weaveCov * 0.72;
      }

      if (id > 0) {
        let twist = 0;
        if (pointer[2] > 0.001) {
          const dist = Math.hypot(centerX - pointer[0], centerY - pointer[1]);
          const pull = (1 - smoothstep(0, ptrRadiusPx, dist)) * pointer[2];
          twist = pull;
          ly -= pull * 0.14;
        }
        const sewTopDown = shape === "arch" || shape === "border";
        const sew = cellSewProgress(cx, cy, cols, rows, revealProgress, sewTopDown);
        const cov = crossStitchCoverage(lx, ly, cellPx, sew, twist);
        if (cov > 0.001) {
          const col = colorForId(id, palette);
          r = r + (col[0] - r) * cov;
          g = g + (col[1] - g) * cov;
          b = b + (col[2] - b) * cov;
        }
      }

      const at = rowOffset + px * 4;
      data[at] = Math.round(clamp(r, 0, 255));
      data[at + 1] = Math.round(clamp(g, 0, 255));
      data[at + 2] = Math.round(clamp(b, 0, 255));
      data[at + 3] = 255;
    }
  }

  return data;
}

/** Draw one frame of `mode="field"` onto a 2D `<canvas>` fallback. */
export function drawCrossStitchFallback(
  canvas: HTMLCanvasElement,
  options: CrossStitchFieldRenderOptions,
): void {
  const ctx = canvas.getContext("2d");
  const cssW = canvas.clientWidth;
  const cssH = canvas.clientHeight;
  if (!ctx || cssW <= 0 || cssH <= 0) return;
  const maxDim = Math.max(cssW, cssH);
  const scale = maxDim > 720 ? 720 / maxDim : 1;
  const w = Math.max(1, Math.round(cssW * scale));
  const h = Math.max(1, Math.round(cssH * scale));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const img = ctx.createImageData(w, h);
  renderCrossStitchFieldBuffer(w, h, { ...options, cell: options.cell * scale, dpr: 1 }, img.data);
  ctx.putImageData(img, 0, 0);
}

/* ----------------------------------------------------------- dot-grid layout builders */

/** Structured stitch grid output for `meter`, `bars`, `word`, and `gather` modes. */
export interface StitchGridPlan {
  cols: number;
  rows: number;
  /** Color number per cell (0 = empty, 1..4 = stepped thread, 5 = highlight, 6 = accent, 7 = empty/muted). */
  color: Uint8Array;
}

/** Build a `meter` stitch matrix (e.g. 4 rows × 15 cols for 60 minutes, filled column-by-column). */
export function buildMeterPlan(value: number, total: number, maxCols = 24): StitchGridPlan {
  const safeTotal = Math.max(1, Math.min(240, Math.round(total) || 1));
  const safeVal = clamp(Math.round(value) || 0, 0, safeTotal);
  const rows = safeTotal <= 12 ? 2 : safeTotal <= 28 ? 3 : 4;
  const cols = Math.min(maxCols, Math.max(1, Math.ceil(safeTotal / rows)));
  const color = new Uint8Array(cols * rows);
  let index = 0;
  // Fill column by column (left to right, matching ref-b's crisp vertical split between filled and unfilled!).
  for (let x = 0; x < cols; x++) {
    for (let y = 0; y < rows; y++) {
      if (index >= safeTotal) continue;
      color[y * cols + x] = index < safeVal ? 6 : 7;
      index++;
    }
  }
  return { cols, rows, color };
}

/** Build a `bars` stacked-stitch bar chart matrix. */
export function buildBarsPlan(
  items: readonly CrossStitchBarItem[],
  maxHeight = 10,
): StitchGridPlan {
  if (!items.length) return { cols: 8, rows: 6, color: new Uint8Array(48) };
  const barWidth = items.length <= 6 ? 3 : 2;
  const gap = 1;
  const cols = items.length * barWidth + Math.max(0, items.length - 1) * gap;
  const rows = Math.max(4, maxHeight);
  const color = new Uint8Array(cols * rows);
  let maxVal = 0;
  for (const item of items) {
    if (Number.isFinite(item.value) && item.value > maxVal) maxVal = item.value;
  }
  const denom = maxVal > 0 ? maxVal : 1;

  items.forEach((item, idx) => {
    const ratio = clamp((Number.isFinite(item.value) ? Math.max(0, item.value) : 0) / denom, 0, 1);
    const filledRows = ratio > 0 ? Math.max(1, Math.round(ratio * rows)) : 0;
    const x0 = idx * (barWidth + gap);
    const isPeak = maxVal > 0 && item.value >= maxVal * 0.999;

    for (let y = 0; y < rows; y++) {
      const fromBottom = rows - 1 - y;
      for (let bx = 0; bx < barWidth; bx++) {
        const at = y * cols + (x0 + bx);
        if (fromBottom >= filledRows) {
          color[at] = 7; // subtle empty slot cross
        } else {
          const t = filledRows <= 1 ? 1 : fromBottom / (filledRows - 1);
          if (fromBottom === filledRows - 1 && isPeak) {
            color[at] = 6; // accent cap on tallest bar
          } else if (t > 0.78) {
            color[at] = 4;
          } else if (t > 0.48) {
            color[at] = 3;
          } else if (t > 0.2) {
            color[at] = 2;
          } else {
            color[at] = 1;
          }
        }
      }
    }
  });

  return { cols, rows, color };
}

/**
 * Build a `word` stitched typography matrix using `dotText` from `@/lib/dot-grid`.
 * On narrow screens (`stackSyllables = true`), splits on `·`, soft hyphen `\u00ad`, or spaces.
 * Colors step vertically from top highlight/accent down to deep indigo base (like ref-c wordmark!).
 */
export function buildWordPlan(
  text: string,
  options: { stackSyllables?: boolean; seed?: number; bold?: boolean } = {},
): StitchGridPlan {
  const { stackSyllables = false, seed = 1, bold = true } = options;
  const raw = (text.trim() || "Bright·loom").replace(/\u00ad/g, "·");
  const lines = stackSyllables
    ? raw
        .split(/[·\s]+/)
        .map((part) => part.trim())
        .filter(Boolean)
    : [raw.replace(/·/g, "")];

  const sources = lines.map((line) => dotText(line, { color: 1, scaleX: 1, scaleY: 1, bold, gap: 1 }));
  const lineGap = 2;
  const cols = Math.max(1, ...sources.map((s) => s.cols));
  const rows = Math.max(
    1,
    sources.reduce((sum, s) => sum + s.rows, 0) + Math.max(0, sources.length - 1) * lineGap,
  );
  const color = new Uint8Array(cols * rows);
  const rng = createRandom(`word:${seed}:${raw}`);

  let top = 0;
  for (const src of sources) {
    const buf = createDotBuffer(src.cols, src.rows);
    src.read(buf, 0);
    const padX = Math.floor((cols - src.cols) / 2);
    for (let y = 0; y < src.rows; y++) {
      const vNorm = src.rows <= 1 ? 0 : y / (src.rows - 1);
      for (let x = 0; x < src.cols; x++) {
        if (!buf.color[y * src.cols + x]) continue;
        // Top-to-bottom stepped color gradient with occasional crest highlight & accent stitches (like ref-c!).
        const r = rng.next();
        let c: number;
        if (vNorm < 0.18) {
          c = r < 0.24 ? 6 : r < 0.62 ? 5 : 4;
        } else if (vNorm < 0.42) {
          c = r < 0.08 ? 6 : 4;
        } else if (vNorm < 0.68) {
          c = 3;
        } else if (vNorm < 0.86) {
          c = 2;
        } else {
          c = 1;
        }
        color[(top + y) * cols + (padX + x)] = c;
      }
    }
    top += src.rows + lineGap;
  }

  return { cols, rows, color };
}

/** Build a `gather` matrix: neat rows centered around a normalized target `[tx, ty]` (0..1, top-down). */
export function buildGatherPlan(
  cols: number,
  rows: number,
  targetUv: readonly [number, number] = [0.5, 0.5],
  seed = 1,
): StitchGridPlan {
  const safeCols = Math.max(8, cols);
  const safeRows = Math.max(6, rows);
  const color = new Uint8Array(safeCols * safeRows);
  const rng = createRandom(`gather:${seed}:${safeCols}x${safeRows}`);

  const blockCols = Math.min(safeCols - 2, Math.max(6, Math.round(safeCols * 0.48)));
  const blockRows = Math.min(safeRows - 2, Math.max(4, Math.round(safeRows * 0.42)));
  const cx = clamp(Math.round(targetUv[0] * safeCols - blockCols / 2), 1, Math.max(1, safeCols - blockCols - 1));
  const cy = clamp(Math.round(targetUv[1] * safeRows - blockRows / 2), 1, Math.max(1, safeRows - blockRows - 1));

  // Neat aligned emblem rows gathered around the target mark.
  for (let y = 0; y < blockRows; y++) {
    const vNorm = blockRows <= 1 ? 0 : y / (blockRows - 1);
    for (let x = 0; x < blockCols; x++) {
      // Taper corners gently like an embroidered crest patch.
      const corner =
        (x === 0 || x === blockCols - 1) && (y === 0 || y === blockRows - 1);
      if (corner) continue;
      const r = rng.next();
      let c: number;
      if (y === 0) c = r < 0.28 ? 6 : r < 0.65 ? 5 : 4;
      else if (vNorm < 0.42) c = 4;
      else if (vNorm < 0.72) c = 3;
      else c = 2;
      color[(cy + y) * safeCols + (cx + x)] = c;
    }
  }

  // A few trailing loose stitches still approaching the neat rows from the edges.
  for (let y = 0; y < safeRows; y++) {
    for (let x = 0; x < safeCols; x++) {
      const idx = y * safeCols + x;
      if (color[idx]) continue;
      const dist = Math.hypot(
        (x - (cx + blockCols / 2)) / Math.max(1, blockCols * 0.75),
        (y - (cy + blockRows / 2)) / Math.max(1, blockRows * 0.75),
      );
      if (dist > 0.85 && dist < 1.85 && rng.chance(0.085)) {
        color[idx] = rng.chance(0.25) ? 6 : 5;
      }
    }
  }

  return { cols: safeCols, rows: safeRows, color };
}
