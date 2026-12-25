"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { Check, Copy, ChevronDown, MoveHorizontal } from "lucide-react";
import { useCopy } from "@/lib/clipboard";
import { ease } from "@/lib/motion";
import { createRandom } from "@/lib/random";
import { cn } from "@/lib/utils";

/* --------------------------------------------------------------------------------------- types */

/** Continuous gradient scale from a minimum to maximum numeric value. */
export interface SequentialCellScale {
  /** Scale kind. */
  type: "sequential";
  /** Ordered hex or CSS color stops from lowest to highest value. */
  colors: string[];
  /** Explicit minimum value for mapping colors. Defaults to the data minimum. */
  min?: number;
  /** Explicit maximum value for mapping colors. Defaults to the data maximum. */
  max?: number;
  /** Label shown beneath the left end of the legend bar. */
  minLabel?: string;
  /** Label shown beneath the right end of the legend bar. */
  maxLabel?: string;
  /** Unit appended in tooltips and table cells (for example, `"dB"`). */
  unit?: string;
  /** Custom formatter for numeric cell values. */
  format?: (value: number) => string;
}

/** Discrete stepped numeric scale divided by threshold stops. */
export interface StepsCellScale {
  /** Scale kind. */
  type: "steps";
  /** Color for each bucket (length should match `stops.length - 1`). */
  colors: string[];
  /** Ascending boundary values defining each step bucket. */
  stops: number[];
  /** Optional short labels for each step bucket. */
  labels?: string[];
  /** Unit appended in tooltips and table cells. */
  unit?: string;
  /** Custom formatter for numeric cell values. */
  format?: (value: number) => string;
}

/** A single discrete category entry for a categorical cell map. */
export interface CellCategory {
  /** Numeric value stored in `values` for this category. */
  value: number;
  /** Human-readable name displayed in legends, tooltips and tables. */
  label: string;
  /** Swatch and cell fill color. */
  color: string;
}

/** Discrete categorical scale with labeled swatches. */
export interface CategoricalCellScale {
  /** Scale kind. */
  type: "categorical";
  /** Ordered category definitions. */
  categories: CellCategory[];
  /** Custom formatter for category cell values. */
  format?: (value: number) => string;
}

/** Repeating-color parcel scale where each integer id represents a distinct region or patch. */
export interface PatchesCellScale {
  /** Scale kind. */
  type: "patches";
  /** Repeating palette assigned to patch ids by modulo. */
  colors: string[];
  /** Optional caption shown below the map (defaults to `"Colors repeat."`). */
  note?: string;
  /** Prefix used in tooltips and tables before the patch number. @default "Patch" */
  labelPrefix?: string;
  /** Custom formatter for patch ids. */
  format?: (value: number) => string;
}

/** Discriminated union of supported cell map color scales. */
export type CellScale =
  | SequentialCellScale
  | StepsCellScale
  | CategoricalCellScale
  | PatchesCellScale;

/** Paired cell field rendered with a draggable comparison divider. */
export interface CellMapCompare {
  /** Cell values for the earlier ("before") state, matching `cols * rows`. */
  beforeValues: Float32Array | number[];
  /** Optional alternate color scale for the earlier state. Defaults to `map.scale`. */
  beforeScale?: CellScale;
  /** Short badge label for the earlier state (for example, `"2016"`). */
  beforeLabel: string;
  /** Short badge label for the later state (for example, `"2026"`). */
  afterLabel: string;
  /** Initial divider position as a percentage from 0 to 100. @default 50 */
  initialSplit?: number;
}

/** Data and scale configuration for a poster's cell map. */
export interface CellMapData {
  /** Short header title printed inside the map card. */
  title: string;
  /** Number of horizontal cells. @default 44 */
  cols?: number;
  /** Number of vertical cells. @default 92 */
  rows?: number;
  /** Flat row-major grid values of length `cols * rows`. Negative values render as empty gaps in patch maps. */
  values: Float32Array | number[];
  /** Scale used to color and label cells. */
  scale: CellScale;
  /** Optional secondary legend note rendered beneath the scale bar or swatches. */
  legend?: string;
  /** Accessible summary of what the map depicts. */
  summary?: string;
  /** Seed for the radial fill-in origin and ragged edge noise. @default map title */
  seed?: string | number;
  /** Optional before/after comparison overlay using two seeded cell fields and a slider divider. */
  compare?: CellMapCompare;
}

/** Hero statistic displayed beneath the map card. */
export interface PosterStat {
  /** Small uppercase mono eyebrow above the number. */
  label: string;
  /** Final value. Numeric values roll smoothly during the entrance animation. */
  value: number | string;
  /** Decimal places used while formatting a numeric value. @default 0 */
  decimals?: number;
  /** Prefix placed immediately before the number (for example, `"+"`). */
  prefix?: string;
  /** Suffix placed immediately after the number (for example, `"%"`). */
  suffix?: string;
  /** Small unit printed alongside the huge number (for example, `"dB"`). */
  unit?: string;
  /** One-sentence explanation below the hero number. */
  note: string;
}

/** Single compact metric in the three-column facts strip. */
export interface PosterFact {
  /** Primary metric value. */
  value: string;
  /** Short uppercase mono descriptor below the value. */
  label: string;
}

/** Single numbered step in the "How to do it" block. */
export interface PosterStep {
  /** Step instruction copy. */
  text: string;
  /** Emphasizes the step with a filled badge and bold text. @default false */
  highlight?: boolean;
  /** Optional exact value or inclusive `[min, max]` range to spotlight on the map during hover, focus or press. */
  match?: number | [number, number];
}

/** Copyable mono command or payload chip near the footer. */
export interface PosterSample {
  /** Small uppercase mono label above the chip. */
  label: string;
  /** Copyable text rendered inside the chip. */
  code: string;
}

/** Custom fixed poster palette meeting AA contrast on both light and dark site themes. */
export interface PosterPalette {
  /** Poster paper background color. */
  bg: string;
  /** Primary headline and body text color. */
  ink: string;
  /** Secondary mono and caption text color (must clear 4.5:1 on `bg`). */
  muted: string;
  /** Accent color used for highlights inside the statement and stat. */
  accent: string;
  /** Fill color for highlighted step badges. */
  badgeBg: string;
  /** Text color on `badgeBg` (must clear 4.5:1 on `badgeBg`). */
  badgeInk: string;
  /** Inverted map card surface background. */
  cardBg: string;
  /** Primary text color inside the map card. */
  cardInk: string;
  /** Secondary legend text inside the map card (must clear 4.5:1 on `cardBg`). */
  cardMuted: string;
  /** Subtle hairline and divider stroke color on the poster. */
  border: string;
  /** Subtle hairline border around the outer poster edge so it separates cleanly from matching themes. */
  edge: string;
  /** Crosshair accent line color on the map canvas. */
  crosshair: string;
}

/** Named built-in editorial poster colorways. */
export type PosterTonePreset =
  | "paper"
  | "coral"
  | "navy"
  | "charcoal"
  | "sage"
  | "blush"
  | "amber"
  | "lilac";

/** Built-in preset name or custom poster palette. */
export type PosterTone = PosterTonePreset | PosterPalette;

/** Props for a single editorial `CellMapPoster`. */
export interface CellMapPosterProps extends Omit<ComponentProps<"article">, "children" | "title"> {
  /** Poster number displayed in the top-left index (for example, `"01"`). @default "01" */
  index?: string | number;
  /** Total posters in the set displayed after the slash (for example, `"04"`). @default "04" */
  total?: string | number;
  /** Short category label rendered inside the top-right outlined pill. @default "NOISE" */
  category?: string;
  /** Two-line display headline. @default "Hear where the street stays loud" */
  title?: string;
  /** Concise two-line deck under the headline. @default default noise sensor description */
  description?: string;
  /** Cell grid, color scale, legend and optional compare overlay. @default seeded Pylonix noise field */
  map?: CellMapData;
  /** Large focal statistic displayed under the map card. @default 71 dB night peak */
  stat?: PosterStat;
  /** Three supporting metrics aligned beneath a hairline. @default three Pylonix sensor facts */
  facts?: PosterFact[];
  /** Numbered workflow steps (typically four). @default four reading steps */
  steps?: PosterStep[];
  /** Section kicker printed above the steps list. @default "HOW TO READ IT" */
  stepsLabel?: string;
  /** Large editorial takeaway statement near the bottom. @default default noise takeaway */
  statement?: ReactNode;
  /** Small uppercase mono kicker above the statement. @default "KEY TAKEAWAY" */
  statementLabel?: string;
  /** Optional copyable mono sample chip. @default sample acoustic payload */
  sample?: PosterSample;
  /** Warning line placed beneath the sample chip. @default default pitfall note */
  avoid?: string;
  /** Small uppercase mono kicker above the `avoid` line. @default "STOP DOING THIS" */
  avoidLabel?: string;
  /** Optional visible badge such as `"Sample data"` printed in the footer/header metadata. @default "Sample data" */
  badge?: string;
  /** Named tone preset or custom AA-checked palette. @default "paper" */
  tone?: PosterTone;
  /** Right-side footer brand mark or wordmark. @default "PYLONIX" */
  footer?: ReactNode;
  /** Left-side footer series label. @default "Urban sensor notes" */
  series?: string;
}

/** Props for `PosterStrip`, which aligns multiple posters via CSS subgrid. */
export interface PosterStripProps extends Omit<ComponentProps<"section">, "children"> {
  /** Array of poster configurations. @default four Pylonix sample posters */
  posters?: CellMapPosterProps[];
  /** Layout mode on desktop: aligned column grid or horizontal scroll-snap row. @default "grid" */
  layout?: "grid" | "scroll";
  /** Maximum columns in desktop grid layout. @default Math.min(posters.length, 6) */
  columns?: number;
  /** Accessible name for the poster set region. @default "Cell map posters" */
  label?: string;
}

/* ------------------------------------------------------------------------------------- palettes */

// Every text pairing clears WCAG AA >= 4.5:1 against its background surface.
const PRESETS: Record<PosterTonePreset, PosterPalette> = {
  paper: {
    bg: "#f5f3ec",
    ink: "#141518",
    muted: "#54565c",
    accent: "#b53808",
    badgeBg: "#b53808",
    badgeInk: "#ffffff",
    cardBg: "#111317",
    cardInk: "#f3f4f6",
    cardMuted: "#a3aab5",
    border: "rgba(20, 21, 24, 0.16)",
    edge: "rgba(20, 21, 24, 0.12)",
    crosshair: "#f7d894",
  },
  coral: {
    bg: "#ec5b2b",
    ink: "#1a0c06",
    muted: "#2b1409",
    accent: "#110905",
    badgeBg: "#1a0c06",
    badgeInk: "#fdece4",
    cardBg: "#121214",
    cardInk: "#f5f5f4",
    cardMuted: "#b5b3af",
    border: "rgba(26, 12, 6, 0.24)",
    edge: "rgba(26, 12, 6, 0.18)",
    crosshair: "#ffe4c4",
  },
  navy: {
    bg: "#123052",
    ink: "#f4f7fb",
    muted: "#b8cde4",
    accent: "#7cc4ff",
    badgeBg: "#7cc4ff",
    badgeInk: "#0b1e34",
    cardBg: "#f4f5f2",
    cardInk: "#141920",
    cardMuted: "#4b5563",
    border: "rgba(244, 247, 251, 0.20)",
    edge: "rgba(244, 247, 251, 0.16)",
    crosshair: "#0b1e34",
  },
  charcoal: {
    bg: "#1b1c20",
    ink: "#f3f4f1",
    muted: "#b3b6bf",
    accent: "#d4e661",
    badgeBg: "#d4e661",
    badgeInk: "#141808",
    cardBg: "#f5f5f0",
    cardInk: "#16171a",
    cardMuted: "#4e525b",
    border: "rgba(243, 244, 241, 0.18)",
    edge: "rgba(243, 244, 241, 0.16)",
    crosshair: "#1b1c20",
  },
  sage: {
    bg: "#dce8c9",
    ink: "#152111",
    muted: "#3e4f37",
    accent: "#2a5c1d",
    badgeBg: "#2a5c1d",
    badgeInk: "#f3f9ef",
    cardBg: "#111812",
    cardInk: "#eef4ea",
    cardMuted: "#a6b7a0",
    border: "rgba(21, 33, 17, 0.18)",
    edge: "rgba(21, 33, 17, 0.14)",
    crosshair: "#d7f09a",
  },
  blush: {
    bg: "#f294b2",
    ink: "#240b15",
    muted: "#3e1727",
    accent: "#4a0d27",
    badgeBg: "#240b15",
    badgeInk: "#fdecf1",
    cardBg: "#171219",
    cardInk: "#f7eef2",
    cardMuted: "#bca9b3",
    border: "rgba(36, 11, 21, 0.20)",
    edge: "rgba(36, 11, 21, 0.15)",
    crosshair: "#ffd9e6",
  },
  amber: {
    bg: "#f2c43d",
    ink: "#1f1603",
    muted: "#3f2d08",
    accent: "#1a1202",
    badgeBg: "#1f1603",
    badgeInk: "#fef7e1",
    cardBg: "#15130e",
    cardInk: "#f8f3e6",
    cardMuted: "#bdb59f",
    border: "rgba(31, 22, 3, 0.20)",
    edge: "rgba(31, 22, 3, 0.16)",
    crosshair: "#ffe89e",
  },
  lilac: {
    bg: "#cabcf8",
    ink: "#1b1433",
    muted: "#3a2d61",
    accent: "#341d7a",
    badgeBg: "#341d7a",
    badgeInk: "#f4f1fe",
    cardBg: "#141222",
    cardInk: "#f1effa",
    cardMuted: "#b3adcc",
    border: "rgba(27, 20, 51, 0.20)",
    edge: "rgba(27, 20, 51, 0.15)",
    crosshair: "#dfd4ff",
  },
};

function resolvePalette(tone: PosterTone): PosterPalette {
  return typeof tone === "string" ? PRESETS[tone] : tone;
}

/* ------------------------------------------------------------------------------ seeded fields */

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Seeded nighttime acoustic field: quiet courtyard interiors bordered by noisy avenues and plazas. */
function buildNoiseField(cols = 44, rows = 92, seed = "pylonix-noise"): Float32Array {
  const r = createRandom(seed);
  const out = new Float32Array(cols * rows);
  const vStreets = [7, 19, 32, 40];
  const hStreets = [14, 38, 61, 82];
  const plazas: [number, number, number, number][] = [
    [19, 38, 18, 6.2],
    [7, 61, 13, 5.2],
    [32, 14, 14, 5.6],
    [32, 61, 10, 4.4],
  ];
  const courtyards: [number, number, number, number][] = [
    [10, 18, 16, 33],
    [22, 42, 29, 57],
    [22, 18, 29, 33],
    [10, 65, 29, 78],
  ];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      let db = 38.5;
      // Vertical and horizontal avenues with sharp acoustic falloff.
      for (let i = 0; i < vStreets.length; i++) {
        const d = Math.abs(x - vStreets[i]);
        const strength = i === 1 || i === 2 ? 22 : 13;
        db += strength * Math.exp(-(d * d) / (i === 1 ? 3.2 : 2.1));
      }
      for (let i = 0; i < hStreets.length; i++) {
        const d = Math.abs(y - hStreets[i]);
        const strength = i === 1 || i === 2 ? 21 : 13;
        db += strength * Math.exp(-(d * d) / (i === 1 ? 3.8 : 2.3));
      }
      // Diagonal tram arterial crossing from south-west to north-east.
      const diag = distToSegment(x, y, 0, 84, 43, 18);
      db += 19 * Math.exp(-(diag * diag) / 2.9);
      // Plazas and major intersections.
      for (const [px, py, amp, spread] of plazas) {
        const d = Math.hypot(x - px, y - py);
        db += amp * Math.exp(-(d * d) / (spread * spread));
      }
      // Quiet walled courtyard interiors.
      for (const [x0, y0, x1, y1] of courtyards) {
        if (x >= x0 && x <= x1 && y >= y0 && y <= y1) {
          const edge = Math.min(x - x0, x1 - x, y - y0, y1 - y);
          db -= 6.5 * Math.min(1, edge / 2.2);
        }
      }
      // Slight street-level sensor texture.
      db += (r.next() - 0.5) * 2.8;
      out[y * cols + x] = clamp(db, 36, 78);
    }
  }
  return out;
}

/** Seeded noon solar shade field: crisp building footprints casting angled directional shadows. */
function buildShadeField(cols = 44, rows = 92, seed = "pylonix-shade"): Float32Array {
  const r = createRandom(seed);
  const out = new Float32Array(cols * rows);
  out.fill(8); // Sunlit baseline pavement.

  // Block rows and columns carved around open avenues and a sunny eastside plaza.
  const bCols: [number, number][] = [
    [2, 9],
    [12, 20],
    [23, 31],
    [34, 41],
  ];
  const bRows: [number, number][] = [
    [4, 15],
    [19, 31],
    [35, 48],
    [52, 64],
    [68, 80],
    [83, 89],
  ];

  const buildings: { x0: number; y0: number; x1: number; y1: number; h: number }[] = [];
  for (let ri = 0; ri < bRows.length; ri++) {
    for (let ci = 0; ci < bCols.length; ci++) {
      // Leave an open sunlit park around the upper-right ward.
      if (ci === 3 && (ri === 1 || ri === 2)) continue;
      // Leave a wider market square in the lower center.
      if (ci === 1 && ri === 3) continue;
      const [x0, x1] = bCols[ci];
      const [y0, y1] = bRows[ri];
      const split = r.chance(0.58);
      if (split) {
        const midY = Math.round((y0 + y1) / 2);
        buildings.push({ x0, y0, x1, y1: midY - 1, h: r.range(1.6, 4.4) });
        if (r.chance(0.86)) buildings.push({ x0: x0 + (r.chance(0.4) ? 1 : 0), y0: midY + 1, x1, y1, h: r.range(1.4, 4.2) });
      } else {
        buildings.push({ x0, y0, x1: x1 - (r.chance(0.35) ? 1 : 0), y1, h: r.range(1.8, 4.6) });
      }
    }
  }

  // Tall midtown towers cast the longest directional noon shadows toward NE.
  buildings.push({ x0: 14, y0: 23, x1: 19, y1: 30, h: 6.2 });
  buildings.push({ x0: 24, y0: 41, x1: 30, y1: 47, h: 5.8 });

  for (const b of buildings) {
    const sx = Math.round(b.h * 1.15);
    const sy = Math.round(-b.h * 1.65);
    const steps = Math.max(Math.abs(sx), Math.abs(sy), 1);
    // Cast penumbra / shadow wedge along solar vector.
    for (let s = steps; s >= 1; s--) {
      const ox = Math.round((sx * s) / steps);
      const oy = Math.round((sy * s) / steps);
      const falloff = 1 - s / (steps + 1);
      const shadeVal = 30 + falloff * 42;
      for (let y = b.y0; y <= b.y1; y++) {
        for (let x = b.x0; x <= b.x1; x++) {
          const tx = x + ox;
          const ty = y + oy;
          if (tx >= 0 && tx < cols && ty >= 0 && ty < rows) {
            const idx = ty * cols + tx;
            if (shadeVal > out[idx]) out[idx] = shadeVal;
          }
        }
      }
    }
    // Building roof / footprint sits inside deepest shade mass.
    const roofVal = b.h > 4 ? 95 : 83;
    for (let y = b.y0; y <= b.y1; y++) {
      for (let x = b.x0; x <= b.x1; x++) {
        const idx = y * cols + x;
        if (roofVal > out[idx]) out[idx] = roofVal;
      }
    }
  }

  // Subtle street canyon reflection along open boulevards.
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const idx = y * cols + x;
      if (out[idx] < 20) out[idx] = clamp(out[idx] + r.range(-3, 5), 2, 22);
    }
  }
  return out;
}

/** Seeded tree-cover parcel field: Voronoi city blocks split by streets and a winding canal park. */
function buildCanopyField(cols = 44, rows = 92, seed = "pylonix-canopy"): Float32Array {
  const r = createRandom(seed);
  const out = new Float32Array(cols * rows);
  const seeds: { x: number; y: number; id: number }[] = [];
  for (let i = 0; i < 24; i++) {
    seeds.push({
      x: r.range(2, cols - 3),
      y: r.range(2, rows - 3),
      id: i,
    });
  }
  for (let y = 0; y < rows; y++) {
    const canalX = 27.5 + Math.sin(y * 0.085) * 4.4 + Math.cos(y * 0.032) * 1.8;
    for (let x = 0; x < cols; x++) {
      // Winding canal parkway gets its own contiguous grove patches.
      if (Math.abs(x - canalX) < 1.35) {
        out[y * cols + x] = -1; // Open water / path gap.
        continue;
      }
      if (Math.abs(x - canalX) < 3.6) {
        out[y * cols + x] = 24 + (Math.floor(y / 12) % 3);
        continue;
      }
      // Thin major arterial grid lines cutting between parcels.
      if (x === 12 || y === 30 || y === 62) {
        out[y * cols + x] = -1;
        continue;
      }
      let bestDist = Number.POSITIVE_INFINITY;
      let bestId = 0;
      const wx = x + Math.sin(y * 0.14) * 1.1;
      const wy = y + Math.cos(x * 0.16) * 1.1;
      for (let i = 0; i < seeds.length; i++) {
        const s = seeds[i];
        const dx = wx - s.x;
        const dy = (wy - s.y) * 0.85;
        const d = dx * dx + dy * dy;
        if (d < bestDist) {
          bestDist = d;
          bestId = s.id;
        }
      }
      out[y * cols + x] = bestId;
    }
  }
  return out;
}

/** Seeded commuter bike corridor field modulated by hour of day (0=Quiet, 1=Feeder, 2=Steady, 3=Peak). */
function buildBikeField(cols = 44, rows = 92, hour = 8, seed = "pylonix-bike"): Float32Array {
  const r = createRandom(seed);
  const out = new Float32Array(cols * rows);
  const isMorning = hour >= 6 && hour < 10;
  const isEvening = hour >= 16 && hour < 20;
  const isMidday = !isMorning && !isEvening;

  const hub: [number, number] = [21, 46];
  const spokes: { ax: number; ay: number; bx: number; by: number; weight: number }[] = [
    // North rail corridor.
    { ax: 21, ay: 0, bx: 21, by: 46, weight: isMorning ? 1.18 : isEvening ? 0.92 : 0.72 },
    // South canal spine.
    { ax: 21, ay: 46, bx: 21, by: 91, weight: isEvening ? 1.2 : isMorning ? 0.85 : 0.78 },
    // West market feeder.
    { ax: 0, ay: 22, bx: 21, by: 46, weight: isMorning ? 1.05 : isEvening ? 0.86 : 0.65 },
    // East harbor bridge crossing.
    { ax: 21, ay: 46, bx: 43, by: 56, weight: isMorning || isEvening ? 1.15 : 0.8 },
    // Northwest residential lane.
    { ax: 8, ay: 0, bx: 14, by: 36, weight: isMorning ? 0.95 : 0.6 },
    // Southeast bikeway.
    { ax: 26, ay: 56, bx: 37, by: 91, weight: isEvening ? 1.1 : 0.62 },
    // Diagonal cross-town express lane.
    { ax: 4, ay: 74, bx: 39, by: 16, weight: isMidday ? 0.92 : 0.84 },
  ];

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      let flow = 0;
      for (const s of spokes) {
        const d = distToSegment(x, y, s.ax, s.ay, s.bx, s.by);
        flow = Math.max(flow, s.weight * Math.exp(-(d * d) / 4.2));
      }
      // Protected inner ring loop.
      const ringD = Math.abs(Math.hypot((x - hub[0]) * 1.15, (y - hub[1]) * 0.62) - 11.5);
      flow = Math.max(flow, (isMidday ? 0.95 : 0.78) * Math.exp(-(ringD * ringD) / 2.2));
      // Transit hub cluster.
      const hubD = Math.hypot(x - hub[0], (y - hub[1]) * 0.85);
      flow = Math.max(flow, (isMidday ? 0.82 : 1.15) * Math.exp(-(hubD * hubD) / 20));
      // Subtle local jitter for organic route edges.
      flow += (r.next() - 0.5) * 0.14;
      if (flow >= 0.82) out[y * cols + x] = 3;
      else if (flow >= 0.54) out[y * cols + x] = 2;
      else if (flow >= 0.30) out[y * cols + x] = 1;
      else out[y * cols + x] = 0;
    }
  }
  return out;
}

const DEFAULT_NOISE_SCALE: SequentialCellScale = {
  type: "sequential",
  colors: ["#262f42", "#2b5266", "#a8411b", "#ef6c2c", "#f9dd9b"],
  min: 36,
  max: 78,
  minLabel: "36 dB",
  maxLabel: "78 dB",
  unit: "dB",
};

const DEFAULT_SHADE_SCALE: StepsCellScale = {
  type: "steps",
  colors: ["#fbead6", "#ee9258", "#9c3c22", "#3e2221"],
  stops: [0, 25, 50, 75, 100],
  labels: ["Sun", "Light", "Half", "Deep"],
  unit: "%",
};

const DEFAULT_CANOPY_SCALE: PatchesCellScale = {
  type: "patches",
  colors: ["#164775", "#4c91d9", "#4ba686", "#d89025", "#cf5b4f", "#5e8c3f", "#7a6bc4", "#5c6f82"],
  note: "Each patch is one city block. Colors repeat.",
  labelPrefix: "Block",
};

const DEFAULT_BIKE_SCALE: CategoricalCellScale = {
  type: "categorical",
  categories: [
    { value: 3, label: "Peak", color: "#1c2604" },
    { value: 2, label: "Steady", color: "#5c7a08" },
    { value: 1, label: "Feeder", color: "#b6cf4e" },
    { value: 0, label: "Quiet", color: "#e2e2da" },
  ],
};

const DEFAULT_NOISE_VALUES = buildNoiseField(44, 92, "pylonix-noise-01");
const DEFAULT_SHADE_VALUES = buildShadeField(44, 92, "pylonix-shade-02");
const DEFAULT_CANOPY_VALUES = buildCanopyField(44, 92, "pylonix-canopy-03");
const DEFAULT_BIKE_VALUES = buildBikeField(44, 92, 8, "pylonix-bike-04");

const DEFAULT_POSTERS: CellMapPosterProps[] = [
  {
    index: "01",
    total: "04",
    category: "NOISE",
    title: "Hear where the street stays loud",
    description: "Overnight readings across 4,048 Pylonix microphones mapped to 40-meter blocks.",
    tone: "paper",
    badge: "Sample data",
    series: "Pylonix field notes",
    footer: "PYLONIX",
    map: {
      title: "Nighttime street noise, 02:00",
      cols: 44,
      rows: 92,
      values: DEFAULT_NOISE_VALUES,
      scale: DEFAULT_NOISE_SCALE,
      seed: "noise-poster",
      summary: "Seeded city street noise map showing loud avenue corridors and transit squares surrounded by quiet courtyard blocks.",
    },
    stat: {
      label: "QUIETEST TO LOUDEST GAP",
      value: 42,
      unit: "dB",
      note: "A quiet inner courtyard sits just 80 meters behind a 78 dB tram junction.",
    },
    facts: [
      { value: "40 m", label: "SENSOR SPACING" },
      { value: "4,048", label: "ACTIVE NODES" },
      { value: "02:00", label: "WINDOW UTC" },
    ],
    stepsLabel: "HOW TO READ IT",
    steps: [
      { text: "Sample every block edge for 15 minutes" },
      { text: "Separate steady traffic hum from sudden horns" },
      { text: "Flag corridors staying above 64 dB past midnight", highlight: true, match: [64, 78] },
      { text: "Compare against bedroom-facing facade heights" },
    ],
    statementLabel: "KEY TAKEAWAY",
    statement: (
      <>
        Quiet isn&apos;t a neighborhood.{" "}
        <span className="font-semibold text-[var(--cmp-accent)]">It&apos;s one courtyard wall back.</span>
      </>
    ),
    sample: {
      label: "SAMPLE REQUEST · NORTH WARD",
      code: "GET /v1/sound?ward=north&hour=02",
    },
    avoidLabel: "STOP DOING THIS",
    avoid: "Averaging a whole district into one overnight decibel figure",
  },
  {
    index: "02",
    total: "04",
    category: "SHADE",
    title: "Track shadows before noon hits",
    description: "Building heights cast across every walkway at peak solar angle.",
    tone: "coral",
    badge: "Sample data",
    series: "Pylonix field notes",
    footer: "PYLONIX",
    map: {
      title: "Directional shade cover, 12:00",
      cols: 44,
      rows: 92,
      values: DEFAULT_SHADE_VALUES,
      scale: DEFAULT_SHADE_SCALE,
      seed: "shade-poster",
      summary: "Seeded noon shade map showing rectangular building footprints casting angled shadows onto adjacent streets and an open sunny plaza.",
    },
    stat: {
      label: "EXPOSED WALKWAYS",
      value: 38,
      suffix: "%",
      unit: "of grid",
      note: "Over a third of pedestrian segments receive under 25% shade at midday.",
    },
    facts: [
      { value: "61°", label: "SOLAR ALTITUDE" },
      { value: "28", label: "MAPPED TOWERS" },
      { value: "12:00", label: "LOCAL NOON" },
    ],
    stepsLabel: "HOW TO READ IT",
    steps: [
      { text: "Project each roof edge along the sun vector" },
      { text: "Bucket exposure into four discrete shade tiers", highlight: true, match: [75, 100] },
      { text: "Cross-check benches and transit stops in full sun" },
      { text: "Place awnings where shadows break first" },
    ],
    statementLabel: "WHY IT MATTERS",
    statement: (
      <>
        A wide boulevard looks generous{" "}
        <span className="font-bold text-[var(--cmp-accent)]">until noon hits August.</span>
      </>
    ),
    sample: {
      label: "SAMPLE REQUEST · HARBOR ROW",
      code: "GET /v1/shade?block=harbor-4&sun=61",
    },
    avoidLabel: "STOP DOING THIS",
    avoid: "Checking canopy counts without checking where shadows actually land",
  },
  {
    index: "03",
    total: "04",
    category: "CANOPY",
    title: "Count tree cover block by block",
    description: "Each parcel groups street trees and pocket groves along the canal corridor.",
    tone: "navy",
    badge: "Sample data",
    series: "Pylonix field notes",
    footer: "PYLONIX",
    map: {
      title: "Block canopy parcels, 27 zones",
      cols: 44,
      rows: 92,
      values: DEFAULT_CANOPY_VALUES,
      scale: DEFAULT_CANOPY_SCALE,
      seed: "canopy-poster",
      summary: "Seeded tree-cover parcel map divided into distinct repeating-color city blocks alongside a meandering canal greenbelt.",
    },
    stat: {
      label: "TOP QUARTILE COVERAGE",
      value: 29.4,
      decimals: 1,
      suffix: "%",
      unit: "canopy",
      note: "Six canal-side parcels hold nearly half of the ward's mature tree shade.",
    },
    facts: [
      { value: "27", label: "BLOCK PARCELS" },
      { value: "14,200", label: "STREET TREES" },
      { value: "3.2 km", label: "CANAL BELT" },
    ],
    stepsLabel: "HOW TO READ IT",
    steps: [
      { text: "Split the ward along alleys and the canal bank" },
      { text: "Measure crown area inside each parcel boundary" },
      { text: "Spot bare patches touching the canal greenbelt", highlight: true, match: [24, 26] },
      { text: "Assign next season's planting crews by deficit" },
    ],
    statementLabel: "WATCH FOR THIS",
    statement: (
      <>
        A green city average hides{" "}
        <span className="font-semibold text-[var(--cmp-accent)]">twelve treeless blocks.</span>
      </>
    ),
    sample: {
      label: "SAMPLE REQUEST · CANAL BASIN",
      code: "GET /v1/canopy?zone=canal&unit=pct",
    },
    avoidLabel: "STOP DOING THIS",
    avoid: "Planting extra trees where existing groves already score highest",
  },
  {
    index: "04",
    total: "04",
    category: "MOBILITY",
    title: "Watch bike lanes swell by hour",
    description: "Commuter flow corridors mapped between the central hub and east bridge.",
    tone: "charcoal",
    badge: "Sample data",
    series: "Pylonix field notes",
    footer: "PYLONIX",
    map: {
      title: "Commuter bike corridors, 08:00",
      cols: 44,
      rows: 92,
      values: DEFAULT_BIKE_VALUES,
      scale: DEFAULT_BIKE_SCALE,
      seed: "bike-poster",
      summary: "Seeded categorical bike traffic map highlighting peak commuter corridors, steady routes, local feeders and quiet lanes.",
    },
    stat: {
      label: "RIDERS IN PEAK HOUR",
      value: 6840,
      unit: "trips",
      note: "Three protected spines absorb 62% of morning inbound volume.",
    },
    facts: [
      { value: "08:00", label: "PEAK WINDOW" },
      { value: "62%", label: "ON MAIN SPINES" },
      { value: "18 min", label: "MEDIAN RIDE" },
    ],
    stepsLabel: "HOW TO READ IT",
    steps: [
      { text: "Group loop counters into four flow tiers" },
      { text: "Isolate peak spines carrying morning rush", highlight: true, match: 3 },
      { text: "Check bridge pinch points at 15-minute marks" },
      { text: "Compare outbound shift again at 18:00" },
    ],
    statementLabel: "THE CATCH",
    statement: (
      <>
        Riders don&apos;t need more paint.{" "}
        <span className="font-semibold text-[var(--cmp-accent)]">They need one unbroken spine.</span>
      </>
    ),
    sample: {
      label: "SAMPLE REQUEST · CEDAR MARKET",
      code: "GET /v1/bikes?corridor=spine&h=08",
    },
    avoidLabel: "STOP DOING THIS",
    avoid: "Counting daily totals while missing the 45-minute bridge surge",
  },
];

/* ------------------------------------------------------------------------------ color helpers */

type RGB = [number, number, number];

function parseHexColor(color: string): RGB {
  let raw = color.trim().replace(/^#/, "");
  if (raw.length === 3) raw = raw[0] + raw[0] + raw[1] + raw[1] + raw[2] + raw[2];
  if (!/^[\da-f]{6}$/i.test(raw)) return [128, 128, 128];
  const n = Number.parseInt(raw, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbString([r, g, b]: RGB): string {
  return `rgb(${r},${g},${b})`;
}

function interpolateHexStops(colors: string[], t: number): string {
  if (!colors.length) return "#888888";
  if (colors.length === 1) return colors[0];
  const clamped = clamp(t, 0, 1);
  const scaled = clamped * (colors.length - 1);
  const lo = Math.floor(scaled);
  const hi = Math.min(colors.length - 1, lo + 1);
  const f = scaled - lo;
  const a = parseHexColor(colors[lo]);
  const b = parseHexColor(colors[hi]);
  return rgbString([
    Math.round(a[0] + (b[0] - a[0]) * f),
    Math.round(a[1] + (b[1] - a[1]) * f),
    Math.round(a[2] + (b[2] - a[2]) * f),
  ]);
}

/** Quantizes a scale to a compact array of fill strings and returns a bucket index lookup. */
function buildPaletteLookup(scale: CellScale, values: Float32Array | number[]) {
  if (scale.type === "sequential") {
    const bucketCount = 32;
    const palette = Array.from({ length: bucketCount }, (_, i) =>
      interpolateHexStops(scale.colors, i / (bucketCount - 1)),
    );
    let min = scale.min ?? Number.POSITIVE_INFINITY;
    let max = scale.max ?? Number.NEGATIVE_INFINITY;
    if (scale.min === undefined || scale.max === undefined) {
      for (let i = 0; i < values.length; i++) {
        const v = values[i];
        if (v < min) min = v;
        if (v > max) max = v;
      }
      if (!Number.isFinite(min)) min = 0;
      if (!Number.isFinite(max) || max === min) max = min + 1;
    }
    const span = max - min || 1;
    return {
      palette,
      min,
      max,
      bucketOf: (v: number) => clamp(Math.round(((v - min) / span) * (bucketCount - 1)), 0, bucketCount - 1),
      describe: (v: number) =>
        scale.format ? scale.format(v) : `${formatNum(v, Math.abs(v) < 10 ? 1 : 0)}${scale.unit ? ` ${scale.unit}` : ""}`,
    };
  }

  if (scale.type === "steps") {
    const stops = scale.stops;
    const palette = scale.colors;
    const bucketOf = (v: number) => {
      for (let i = 0; i < stops.length - 1; i++) {
        if (v < stops[i + 1]) return Math.min(i, palette.length - 1);
      }
      return palette.length - 1;
    };
    return {
      palette,
      min: stops[0] ?? 0,
      max: stops[stops.length - 1] ?? 100,
      bucketOf,
      describe: (v: number) => {
        const idx = bucketOf(v);
        const label = scale.labels?.[idx];
        const num = scale.format ? scale.format(v) : `${formatNum(v, 0)}${scale.unit ? `${scale.unit}` : ""}`;
        return label ? `${label} (${num})` : num;
      },
    };
  }

  if (scale.type === "categorical") {
    const palette = scale.categories.map((c) => c.color);
    const map = new Map<number, number>();
    const labelMap = new Map<number, string>();
    scale.categories.forEach((c, i) => {
      map.set(c.value, i);
      labelMap.set(c.value, c.label);
    });
    return {
      palette,
      min: 0,
      max: scale.categories.length - 1,
      bucketOf: (v: number) => map.get(Math.round(v)) ?? -1,
      describe: (v: number) =>
        scale.format ? scale.format(v) : (labelMap.get(Math.round(v)) ?? String(Math.round(v))),
    };
  }

  // patches
  const palette = scale.colors;
  return {
    palette,
    min: 0,
    max: palette.length - 1,
    bucketOf: (v: number) => (v < 0 ? -1 : Math.abs(Math.round(v)) % palette.length),
    describe: (v: number) => {
      if (v < 0) return "Gap";
      if (scale.format) return scale.format(v);
      return `${scale.labelPrefix ?? "Patch"} ${Math.round(v) + 1}`;
    },
  };
}

function formatNum(value: number, decimals: number): string {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function matchesFilter(value: number, filter: number | [number, number] | null): boolean {
  if (filter === null) return true;
  if (Array.isArray(filter)) return value >= filter[0] && value <= filter[1];
  return Math.round(value) === Math.round(filter);
}

/** Builds a compact string signature so inline `map` object identities don't trigger redundant work. */
function mapSignature(map: CellMapData): string {
  const cols = map.cols ?? 44;
  const rows = map.rows ?? 92;
  const len = map.values.length;
  let sampleHash = len;
  const stride = Math.max(1, Math.floor(len / 32));
  for (let i = 0; i < len; i += stride) {
    sampleHash = (sampleHash * 31 + Math.round((map.values[i] ?? 0) * 100)) | 0;
  }
  const s = map.scale;
  const scaleKey =
    s.type === "categorical"
      ? s.categories.map((c) => `${c.value}:${c.color}:${c.label}`).join(",")
      : s.type === "steps"
        ? `${s.colors.join(",")}|${s.stops.join(",")}`
        : s.type === "sequential"
          ? `${s.colors.join(",")}|${s.min ?? ""}|${s.max ?? ""}`
          : `${s.colors.join(",")}`;
  let cmp = "";
  if (map.compare) {
    const bv = map.compare.beforeValues;
    let bHash = bv.length;
    const bStride = Math.max(1, Math.floor(bv.length / 16));
    for (let i = 0; i < bv.length; i += bStride) {
      bHash = (bHash * 31 + Math.round((bv[i] ?? 0) * 100)) | 0;
    }
    cmp = `|cmp:${bHash}:${map.compare.beforeLabel}:${map.compare.afterLabel}`;
  }
  return `${cols}x${rows}:${sampleHash}:${s.type}:${scaleKey}${cmp}`;
}

/* ---------------------------------------------------------------------------- canvas renderer */

interface DrawMetrics {
  cols: number;
  rows: number;
  cellPx: number;
  gapPx: number;
  canvasW: number;
  canvasH: number;
  dpr: number;
}

/** Computes crisp whole-device-pixel cell metrics for DPR 1, 1.5, 2, etc. */
function computeMetrics(cssWidth: number, cols: number, rows: number, rawDpr: number): DrawMetrics {
  const dpr = Math.min(Math.max(1, rawDpr || 1), 2);
  const availW = Math.max(cols, Math.floor(Math.max(120, cssWidth) * dpr));
  // Whole device pixel gap (~1 CSS px): 1 at DPR 1, 2 at DPR 1.5 and 2.
  const gapPx = Math.max(1, Math.round(dpr));
  const cellPx = Math.max(1, Math.floor((availW - (cols - 1) * gapPx) / cols));
  const canvasW = cols * cellPx + (cols - 1) * gapPx;
  const canvasH = rows * cellPx + (rows - 1) * gapPx;
  return { cols, rows, cellPx, gapPx, canvasW, canvasH, dpr };
}

/** Draws a typed cell field batched by color bucket into a single 2D canvas. */
function drawCellField(
  ctx: CanvasRenderingContext2D,
  metrics: DrawMetrics,
  values: Float32Array | number[],
  lookup: ReturnType<typeof buildPaletteLookup>,
  revealOrder: Float32Array,
  revealProgress: number,
  filter: number | [number, number] | null,
  activeCell: { col: number; row: number } | null,
  crosshairColor: string,
  dimmedAlpha = 0.35,
  bucketListsRef?: number[][],
) {
  const { cols, rows, cellPx, gapPx, canvasW, canvasH } = metrics;
  const total = cols * rows;
  const step = cellPx + gapPx;
  const bucketCount = lookup.palette.length;

  ctx.clearRect(0, 0, canvasW, canvasH);

  // Reuse pre-allocated bucket lists when provided to avoid per-frame GC churn.
  const litBuckets = bucketListsRef ?? Array.from({ length: bucketCount }, () => []);
  const dimBuckets: number[][] = filter !== null ? Array.from({ length: bucketCount }, () => []) : [];
  for (let b = 0; b < bucketCount; b++) {
    if (litBuckets[b]) litBuckets[b].length = 0;
    else litBuckets[b] = [];
  }

  for (let i = 0; i < total && i < values.length; i++) {
    if (revealProgress < 1 && revealOrder[i] > revealProgress) continue;
    const v = values[i];
    const b = lookup.bucketOf(v);
    if (b < 0 || b >= bucketCount) continue;
    if (filter !== null && !matchesFilter(v, filter)) {
      dimBuckets[b].push(i);
    } else {
      litBuckets[b].push(i);
    }
  }

  // Dimmed cells pass.
  if (filter !== null) {
    ctx.globalAlpha = dimmedAlpha;
    for (let b = 0; b < bucketCount; b++) {
      const list = dimBuckets[b];
      if (!list.length) continue;
      ctx.fillStyle = lookup.palette[b];
      for (let k = 0; k < list.length; k++) {
        const idx = list[k];
        const x = (idx % cols) * step;
        const y = Math.floor(idx / cols) * step;
        ctx.fillRect(x, y, cellPx, cellPx);
      }
    }
    ctx.globalAlpha = 1;
  }

  // Lit cells pass (one fillStyle switch per color bucket).
  for (let b = 0; b < bucketCount; b++) {
    const list = litBuckets[b];
    if (!list.length) continue;
    ctx.fillStyle = lookup.palette[b];
    for (let k = 0; k < list.length; k++) {
      const idx = list[k];
      const x = (idx % cols) * step;
      const y = Math.floor(idx / cols) * step;
      ctx.fillRect(x, y, cellPx, cellPx);
    }
  }

  // Subtle crisp crosshair row/column highlight + cell outline.
  if (activeCell) {
    const cx = activeCell.col * step;
    const cy = activeCell.row * step;
    ctx.save();
    ctx.fillStyle = crosshairColor;
    ctx.globalAlpha = 0.22;
    ctx.fillRect(0, cy, canvasW, cellPx);
    ctx.fillRect(cx, 0, cellPx, canvasH);
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = crosshairColor;
    const lw = Math.max(1, Math.round(metrics.dpr));
    ctx.lineWidth = lw;
    ctx.strokeRect(cx + lw / 2, cy + lw / 2, Math.max(1, cellPx - lw), Math.max(1, cellPx - lw));
    ctx.restore();
  }
}

/** Precomputes radial normalized arrival times with seeded ragged-front noise. */
function buildRevealOrder(cols: number, rows: number, seed: string | number): Float32Array {
  const r = createRandom(`reveal:${seed}`);
  const ox = cols * r.range(0.32, 0.68);
  const oy = rows * r.range(0.28, 0.72);
  const order = new Float32Array(cols * rows);
  let maxD = 0;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const d = Math.hypot(x - ox, (y - oy) * 0.72);
      const val = d + (r.next() - 0.5) * Math.min(cols, rows) * 0.26;
      const idx = y * cols + x;
      order[idx] = val;
      if (val > maxD) maxD = val;
    }
  }
  const norm = maxD > 0 ? maxD : 1;
  for (let i = 0; i < order.length; i++) {
    order[i] = clamp(order[i] / norm, 0, 1);
  }
  return order;
}

/** Evaluates cubic-bezier easing from `motion.ts` (`ease.out`). */
function easeOutCubicApprox(t: number): number {
  const [x1, y1, x2, y2] = ease.out;
  // Fast monotonic approximation via Newton steps on cubic Bezier x(u) = t.
  let u = t;
  for (let i = 0; i < 4; i++) {
    const inv = 1 - u;
    const x = 3 * inv * inv * u * x1 + 3 * inv * u * u * x2 + u * u * u;
    const dx = 3 * inv * inv * x1 + 6 * inv * u * (x2 - x1) + 3 * u * u * (1 - x2);
    if (Math.abs(dx) < 1e-4) break;
    u = clamp(u - (x - t) / dx, 0, 1);
  }
  const inv = 1 - u;
  return 3 * inv * inv * u * y1 + 3 * inv * u * u * y2 + u * u * u;
}

/* ------------------------------------------------------------------------------ strip context */

const PosterStripContext = createContext(false);

/* --------------------------------------------------------------------------- table downsample */

function downsampleTable(
  cols: number,
  rows: number,
  values: Float32Array | number[],
  scale: CellScale,
  lookup: ReturnType<typeof buildPaletteLookup>,
) {
  const maxDim = 12;
  const tCols = Math.min(cols, maxDim);
  const tRows = Math.min(rows, maxDim);
  const isDiscrete = scale.type === "categorical" || scale.type === "patches";

  const grid: string[][] = [];
  for (let r = 0; r < tRows; r++) {
    const y0 = Math.floor((r * rows) / tRows);
    const y1 = Math.max(y0 + 1, Math.floor(((r + 1) * rows) / tRows));
    const rowCells: string[] = [];
    for (let c = 0; c < tCols; c++) {
      const x0 = Math.floor((c * cols) / tCols);
      const x1 = Math.max(x0 + 1, Math.floor(((c + 1) * cols) / tCols));
      if (isDiscrete) {
        const counts = new Map<number, number>();
        let topVal = 0;
        let topCount = -1;
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            const v = Math.round(values[y * cols + x] ?? 0);
            const next = (counts.get(v) ?? 0) + 1;
            counts.set(v, next);
            if (next > topCount) {
              topCount = next;
              topVal = v;
            }
          }
        }
        rowCells.push(lookup.describe(topVal));
      } else {
        let sum = 0;
        let count = 0;
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            sum += values[y * cols + x] ?? 0;
            count++;
          }
        }
        const avg = count ? sum / count : 0;
        rowCells.push(lookup.describe(avg));
      }
    }
    grid.push(rowCells);
  }
  return { tCols, tRows, grid };
}

/* ---------------------------------------------------------------------------- main component */

const REVEAL_MS = 900;

/**
 * Tall editorial data poster built around a crisp 2D canvas cell map (`44 × 92` default).
 *
 * Designed so rows align across sibling posters when placed inside `PosterStrip` (CSS subgrid),
 * while working standalone as `<CellMapPoster />` with default props. Supports `sequential`,
 * `steps`, `categorical` and `patches` scales, a seeded before/after `compare` divider, hover and
 * keyboard crosshair inspection, interactive legend/step highlighting, copyable sample chip, and a
 * downsampled "View as table" disclosure.
 */
export function CellMapPoster({
  index = DEFAULT_POSTERS[0].index,
  total = DEFAULT_POSTERS[0].total,
  category = DEFAULT_POSTERS[0].category,
  title = DEFAULT_POSTERS[0].title,
  description = DEFAULT_POSTERS[0].description,
  map = DEFAULT_POSTERS[0].map!,
  stat = DEFAULT_POSTERS[0].stat!,
  facts = DEFAULT_POSTERS[0].facts!,
  steps = DEFAULT_POSTERS[0].steps!,
  stepsLabel = DEFAULT_POSTERS[0].stepsLabel,
  statement = DEFAULT_POSTERS[0].statement,
  statementLabel = DEFAULT_POSTERS[0].statementLabel,
  sample = DEFAULT_POSTERS[0].sample,
  avoid = DEFAULT_POSTERS[0].avoid,
  avoidLabel = DEFAULT_POSTERS[0].avoidLabel,
  badge = DEFAULT_POSTERS[0].badge,
  tone = DEFAULT_POSTERS[0].tone ?? "paper",
  footer = DEFAULT_POSTERS[0].footer,
  series = DEFAULT_POSTERS[0].series,
  className,
  style,
  ...props
}: CellMapPosterProps) {
  const inStrip = useContext(PosterStripContext);
  const palette = resolvePalette(tone);
  const cols = map.cols ?? 44;
  const rows = map.rows ?? 92;
  const compare = map.compare;

  const posterRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const beforeCanvasRef = useRef<HTMLCanvasElement>(null);
  const statDisplayRef = useRef<HTMLSpanElement>(null);

  const mapRef = useRef(map);
  const statRef = useRef(stat);
  const metricsRef = useRef<DrawMetrics | null>(null);
  const revealRef = useRef(1);
  const hasAnimatedRef = useRef(false);
  const completedRef = useRef(false);
  const isVisibleRef = useRef(false);
  const rafRef = useRef(0);
  const bucketCacheRef = useRef<number[][]>([]);
  const beforeBucketCacheRef = useRef<number[][]>([]);
  const revealKeyRef = useRef("");
  const revealOrderRef = useRef<Float32Array>(new Float32Array(0));

  const sig = mapSignature(map);
  const prevSigRef = useRef(sig);

  const [tableOpen, setTableOpen] = useState(false);
  const [hoverCell, setHoverCell] = useState<{ col: number; row: number } | null>(null);
  const [keyboardCell, setKeyboardCell] = useState<{ col: number; row: number } | null>(null);
  const [pinnedCell, setPinnedCell] = useState<{ col: number; row: number } | null>(null);
  const [hoverFilter, setHoverFilter] = useState<number | [number, number] | null>(null);
  const [pinnedFilter, setPinnedFilter] = useState<number | [number, number] | null>(null);
  const [split, setSplit] = useState<number>(compare?.initialSplit ?? 50);
  const draggingSplitRef = useRef(false);

  const hintId = useId();
  const tableId = useId();
  const headingId = useId();

  // Compute formatted final stat once (used for sizer + screen-reader text so zero layout shift).
  const isNumericStat = typeof stat.value === "number";
  const finalStatText = isNumericStat
    ? `${stat.prefix ?? ""}${formatNum(stat.value as number, stat.decimals ?? 0)}${stat.suffix ?? ""}`
    : `${stat.prefix ?? ""}${stat.value}${stat.suffix ?? ""}`;

  // Pure palette lookups (no ref access during render).
  const lookup = useMemo(() => buildPaletteLookup(map.scale, map.values), [map.scale, map.values]);
  const beforeLookup = useMemo(() => {
    if (!compare) return null;
    return buildPaletteLookup(compare.beforeScale ?? map.scale, compare.beforeValues);
  }, [compare, map.scale]);

  // The latest inspection wins, so a pinned cell never blocks the mouse or the arrow keys.
  const activeCell = hoverCell ?? keyboardCell ?? pinnedCell;
  const isDiscreteMap = !compare && (map.scale.type === "categorical" || map.scale.type === "patches");
  const activeCategory =
    isDiscreteMap && activeCell ? Math.round(map.values[activeCell.row * cols + activeCell.col] ?? -1) : -1;
  const activeFilter = pinnedFilter ?? hoverFilter ?? (activeCategory >= 0 ? activeCategory : null);

  const activeCellRef = useRef(activeCell);
  const activeFilterRef = useRef(activeFilter);
  const lookupRef = useRef(lookup);
  const beforeLookupRef = useRef(beforeLookup);
  const crosshairColorRef = useRef(palette.crosshair);
  const revealSeed = map.seed ?? map.title;

  useEffect(() => {
    mapRef.current = map;
    statRef.current = stat;
    activeCellRef.current = activeCell;
    activeFilterRef.current = activeFilter;
    lookupRef.current = lookup;
    beforeLookupRef.current = beforeLookup;
    crosshairColorRef.current = palette.crosshair;
    const key = `${cols}x${rows}:${revealSeed}`;
    if (revealKeyRef.current !== key) {
      revealKeyRef.current = key;
      revealOrderRef.current = buildRevealOrder(cols, rows, revealSeed);
    }
  });

  const paintNow = useCallback((progress = revealRef.current) => {
    const canvas = canvasRef.current;
    const metrics = metricsRef.current;
    if (!canvas || !metrics) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    drawCellField(
      ctx,
      metrics,
      mapRef.current.values,
      lookupRef.current,
      revealOrderRef.current,
      progress,
      activeFilterRef.current,
      activeCellRef.current,
      crosshairColorRef.current,
      0.35,
      bucketCacheRef.current,
    );

    const beforeCanvas = beforeCanvasRef.current;
    const cmp = mapRef.current.compare;
    const bLookup = beforeLookupRef.current;
    if (beforeCanvas && cmp && bLookup) {
      const bCtx = beforeCanvas.getContext("2d");
      if (bCtx) {
        drawCellField(
          bCtx,
          metrics,
          cmp.beforeValues,
          bLookup,
          revealOrderRef.current,
          progress,
          activeFilterRef.current,
          activeCellRef.current,
          crosshairColorRef.current,
          0.35,
          beforeBucketCacheRef.current,
        );
      }
    }
  }, []);

  const updateRollingStat = useCallback((progress: number) => {
    const el = statDisplayRef.current;
    const s = statRef.current;
    if (!el || typeof s.value !== "number") return;
    const current = s.value * progress;
    el.textContent = `${s.prefix ?? ""}${formatNum(current, s.decimals ?? 0)}${s.suffix ?? ""}`;
  }, []);

  const resizeCanvas = useCallback(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;
    const cssW = stage.clientWidth;
    if (cssW <= 0) return;
    const curMap = mapRef.current;
    const m = computeMetrics(cssW, curMap.cols ?? 44, curMap.rows ?? 92, window.devicePixelRatio || 1);
    metricsRef.current = m;

    const cssDisplayW = `${m.canvasW / m.dpr}px`;
    const cssDisplayH = `${m.canvasH / m.dpr}px`;

    if (canvas.width !== m.canvasW || canvas.height !== m.canvasH) {
      canvas.width = m.canvasW;
      canvas.height = m.canvasH;
    }
    canvas.style.width = cssDisplayW;
    canvas.style.height = cssDisplayH;

    const beforeCanvas = beforeCanvasRef.current;
    if (beforeCanvas) {
      if (beforeCanvas.width !== m.canvasW || beforeCanvas.height !== m.canvasH) {
        beforeCanvas.width = m.canvasW;
        beforeCanvas.height = m.canvasH;
      }
      beforeCanvas.style.width = cssDisplayW;
      beforeCanvas.style.height = cssDisplayH;
    }
    // Always keep stage container aligned to exact pixel grid height so compare slider matches 1:1.
    stage.style.height = cssDisplayH;
    const key = `${curMap.cols ?? 44}x${curMap.rows ?? 92}:${curMap.seed ?? curMap.title}`;
    if (revealKeyRef.current !== key) {
      revealKeyRef.current = key;
      revealOrderRef.current = buildRevealOrder(curMap.cols ?? 44, curMap.rows ?? 92, curMap.seed ?? curMap.title);
    }
    paintNow(revealRef.current);
  }, [paintNow]);

  const stopRaf = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
  }, []);

  const startRevealOnce = useCallback(() => {
    if (completedRef.current) {
      revealRef.current = 1;
      paintNow(1);
      updateRollingStat(1);
      return;
    }
    if (hasAnimatedRef.current) return;
    hasAnimatedRef.current = true;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || document.hidden) {
      completedRef.current = true;
      revealRef.current = 1;
      paintNow(1);
      updateRollingStat(1);
      return;
    }

    const start = performance.now();
    revealRef.current = 0;
    updateRollingStat(0);
    paintNow(0);

    const step = (now: number) => {
      rafRef.current = 0;
      if (document.hidden) {
        completedRef.current = true;
        revealRef.current = 1;
        paintNow(1);
        updateRollingStat(1);
        return;
      }
      const elapsed = Math.max(0, now - start);
      const linear = Math.min(1, elapsed / REVEAL_MS);
      const eased = easeOutCubicApprox(linear);
      revealRef.current = eased;
      paintNow(eased);
      updateRollingStat(eased);
      if (linear < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        completedRef.current = true;
        revealRef.current = 1;
        paintNow(1);
        updateRollingStat(1);
      }
    };
    rafRef.current = requestAnimationFrame(step);
  }, [paintNow, updateRollingStat]);

  // Mount: initial sizing, ResizeObserver, IntersectionObserver, cleanup.
  useEffect(() => {
    const poster = posterRef.current;
    const stage = stageRef.current;
    if (!poster || !stage) return;

    // Immediately draw initial frame on mount (still if reduced motion, empty before wave).
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || completedRef.current) {
      hasAnimatedRef.current = true;
      completedRef.current = true;
      revealRef.current = 1;
    } else {
      revealRef.current = 0;
    }
    resizeCanvas();

    const ro = new ResizeObserver(() => {
      resizeCanvas();
    });
    ro.observe(stage);

    const io = new IntersectionObserver(
      ([entry]) => {
        const visible = entry?.isIntersecting ?? false;
        isVisibleRef.current = visible;
        if (visible && !completedRef.current) {
          startRevealOnce();
        }
      },
      { threshold: 0.05 },
    );
    io.observe(poster);

    const onVisibility = () => {
      if (document.hidden && rafRef.current) {
        stopRaf();
        completedRef.current = true;
        revealRef.current = 1;
        paintNow(1);
        updateRollingStat(1);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      const wasRunning = rafRef.current !== 0;
      stopRaf();
      // Reset unfinished reveal state so React Strict Mode's second mount completes cleanly.
      if (wasRunning && !completedRef.current) {
        hasAnimatedRef.current = false;
        revealRef.current = 0;
      }
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [resizeCanvas, startRevealOnce, stopRaf, paintNow, updateRollingStat]);

  // Redraw immediately (zero rAF, zero replay!) when structural map data or highlights change.
  useEffect(() => {
    if (prevSigRef.current !== sig) {
      prevSigRef.current = sig;
      if (completedRef.current) revealRef.current = 1;
      resizeCanvas();
      return;
    }
    paintNow(revealRef.current);
  }, [sig, map.values, compare?.beforeValues, activeCell, activeFilter, palette.crosshair, paintNow, resizeCanvas]);

  // Pointer → grid cell coordinate mapping.
  const pointerToCell = (e: { clientX: number; clientY: number }) => {
    const canvas = canvasRef.current;
    const m = metricsRef.current;
    if (!canvas || !m) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;
    const col = clamp(Math.floor(relX * m.cols), 0, m.cols - 1);
    const row = clamp(Math.floor(relY * m.rows), 0, m.rows - 1);
    return { col, row };
  };

  // Compare divider pointer drag handlers.
  const updateSplitFromPointer = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0) return;
    setSplit(Math.round(clamp(((clientX - rect.left) / rect.width) * 100, 0, 100)));
  };

  const onMapPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (draggingSplitRef.current && compare) {
      updateSplitFromPointer(e.clientX);
      return;
    }
    if (e.pointerType !== "mouse") return;
    const cell = pointerToCell(e);
    if (!cell) return;
    setHoverCell((prev) => (prev && prev.col === cell.col && prev.row === cell.row ? prev : cell));
  };

  const onMapPointerLeave = () => {
    setHoverCell(null);
  };

  const onMapPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!compare || e.button !== 0) return;
    draggingSplitRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateSplitFromPointer(e.clientX);
  };

  // A click, not a pointer down, so scrolling the page by touch never pins a cell.
  const onMapClick = (e: MouseEvent<HTMLDivElement>) => {
    if (compare) return;
    const cell = pointerToCell(e);
    if (!cell) return;
    setPinnedCell((prev) => (prev && prev.col === cell.col && prev.row === cell.row ? null : cell));
    if (map.scale.type === "categorical" || map.scale.type === "patches") {
      const val = Math.round(map.values[cell.row * cols + cell.col] ?? -1);
      if (val >= 0) {
        setPinnedFilter((prev) => (prev === val ? null : val));
      } else {
        setPinnedFilter(null);
      }
    }
  };

  const onMapPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (draggingSplitRef.current) {
      draggingSplitRef.current = false;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const onMapKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (compare) return;
    const stepSize = e.shiftKey ? 5 : 1;
    if (e.key === "Escape") {
      setHoverCell(null);
      setKeyboardCell(null);
      setPinnedCell(null);
      setPinnedFilter(null);
      setHoverFilter(null);
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const target = keyboardCell ?? hoverCell ?? { col: Math.floor(cols / 2), row: Math.floor(rows / 2) };
      const val = Math.round(map.values[target.row * cols + target.col] ?? -1);
      if (map.scale.type === "categorical" || map.scale.type === "patches") {
        setPinnedCell((prev) => (prev && prev.col === target.col && prev.row === target.row ? null : target));
        setPinnedFilter((prev) => (prev === val ? null : val >= 0 ? val : null));
      } else {
        setPinnedCell((prev) => (prev && prev.col === target.col && prev.row === target.row ? null : target));
      }
      return;
    }
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-stepSize, 0],
      ArrowRight: [stepSize, 0],
      ArrowUp: [0, -stepSize],
      ArrowDown: [0, stepSize],
    };
    const delta = moves[e.key];
    if (delta) {
      e.preventDefault();
      const base = keyboardCell ?? hoverCell ?? pinnedCell ?? { col: Math.floor(cols / 2), row: Math.floor(rows / 2) };
      setHoverCell(null);
      setKeyboardCell({
        col: clamp(base.col + delta[0], 0, cols - 1),
        row: clamp(base.row + delta[1], 0, rows - 1),
      });
      return;
    }
    if (e.key === "Home") {
      e.preventDefault();
      const base = keyboardCell ?? { col: 0, row: Math.floor(rows / 2) };
      setHoverCell(null);
      setKeyboardCell({ col: 0, row: base.row });
    } else if (e.key === "End") {
      e.preventDefault();
      const base = keyboardCell ?? { col: cols - 1, row: Math.floor(rows / 2) };
      setHoverCell(null);
      setKeyboardCell({ col: cols - 1, row: base.row });
    }
  };

  const onSliderKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const delta = e.shiftKey ? 10 : 4;
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      e.preventDefault();
      setSplit((s) => Math.max(0, s - delta));
    } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      setSplit((s) => Math.min(100, s + delta));
    } else if (e.key === "Home") {
      e.preventDefault();
      setSplit(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setSplit(100);
    }
  };

  // Downsampled table built lazily only when disclosure opens.
  const tableData = useMemo(
    () => (tableOpen ? downsampleTable(cols, rows, map.values, map.scale, lookup) : null),
    [tableOpen, cols, rows, map.values, map.scale, lookup],
  );
  const beforeTableData = useMemo(
    () =>
      tableOpen && compare && beforeLookup
        ? downsampleTable(cols, rows, compare.beforeValues, compare.beforeScale ?? map.scale, beforeLookup)
        : null,
    [tableOpen, compare, beforeLookup, cols, rows, map.scale],
  );

  // Copy chip state.
  const { copied, copy } = useCopy(sample?.code ?? "", { resetAfter: 2000 });

  // Format tooltip value for active cell.
  const activeValue = activeCell ? (map.values[activeCell.row * cols + activeCell.col] ?? 0) : 0;
  const activeDesc = activeCell ? lookup.describe(activeValue) : "";

  const idxText = String(index).padStart(2, "0");
  const totalText = String(total).padStart(2, "0");

  const cssVars = {
    "--cmp-bg": palette.bg,
    "--cmp-ink": palette.ink,
    "--cmp-muted": palette.muted,
    "--cmp-accent": palette.accent,
    "--cmp-badge-bg": palette.badgeBg,
    "--cmp-badge-ink": palette.badgeInk,
    "--cmp-card-bg": palette.cardBg,
    "--cmp-card-ink": palette.cardInk,
    "--cmp-card-muted": palette.cardMuted,
    "--cmp-border": palette.border,
    "--cmp-edge": palette.edge,
    backgroundColor: palette.bg,
    color: palette.ink,
    borderColor: palette.edge,
    gridRow: inStrip ? "span 10 / span 10" : undefined,
    gridTemplateRows: inStrip ? "subgrid" : "repeat(10, auto)",
    ...style,
  } as CSSProperties;

  const hasActiveFilter = pinnedFilter !== null;

  return (
    <article
      ref={posterRef}
      aria-labelledby={headingId}
      className={cn(
        "relative grid w-full min-w-0 overflow-hidden rounded-[6px] border",
        !inStrip && "mx-auto max-w-[380px]",
        className,
      )}
      style={cssVars}
      {...props}
    >
      {/* Row 1: index and category pill */}
      <div className="flex min-w-0 items-center justify-between gap-2 px-5 pt-4 pb-3">
        <span className="font-mono text-[11px] leading-none tracking-[0.06em] tabular-nums">
          <strong className="font-semibold">{idxText}</strong>
          <span style={{ color: palette.muted }}>/{totalText}</span>
        </span>
        <span
          className="inline-flex items-center rounded-full border px-2.5 py-1 font-mono text-[10px] leading-none font-medium tracking-[0.08em] uppercase"
          style={{ borderColor: palette.ink, color: palette.ink }}
        >
          {category}
        </span>
      </div>

      {/* Row 2: headline and deck */}
      <div className="min-w-0 px-5 pb-4">
        <h2
          id={headingId}
          className="text-[1.72rem] leading-[1.06] font-semibold tracking-[-0.03em] text-balance xl:text-[1.9rem]"
        >
          {title}
        </h2>
        <p
          className="mt-2.5 text-[14px] leading-[1.42] font-normal md:text-[13px]"
          style={{ color: palette.muted }}
        >
          {description}
        </p>
      </div>

      {/* Row 3: inverted map card */}
      <div className="min-w-0 px-4 pb-4">
        <div
          className="relative flex h-full min-w-0 flex-col rounded-[10px] p-2.5"
          style={{ backgroundColor: palette.cardBg, color: palette.cardInk }}
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="truncate text-[12px] leading-tight font-medium tracking-[-0.01em]">
              {map.title}
            </span>
            {hasActiveFilter ? (
              <button
                type="button"
                onClick={() => {
                  setPinnedFilter(null);
                  setPinnedCell(null);
                }}
                className="relative inline-flex min-h-[24px] shrink-0 before:absolute before:-inset-x-2 before:-inset-y-2 cursor-pointer items-center rounded px-1.5 font-mono text-[10px] underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-[var(--cmp-card-ink)]"
                style={{ color: palette.cardInk }}
              >
                Reset
              </button>
            ) : null}
          </div>

          {/* Interactive canvas viewport */}
          <div
            ref={stageRef}
            tabIndex={compare ? undefined : 0}
            role="group"
            aria-label={map.summary ?? `${map.title} (${cols} by ${rows} cell grid)`}
            aria-describedby={compare ? undefined : hintId}
            onPointerMove={onMapPointerMove}
            onPointerLeave={onMapPointerLeave}
            onPointerDown={onMapPointerDown}
            onClick={onMapClick}
            onPointerUp={onMapPointerUp}
            onPointerCancel={onMapPointerUp}
            onKeyDown={onMapKeyDown}
            onBlur={() => setKeyboardCell(null)}
            className={cn(
              "relative w-full overflow-hidden rounded-[2px] outline-none select-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--cmp-card-bg)]",
              compare && "cursor-ew-resize touch-pan-y",
            )}
            style={
              {
                // Keep a steady fallback aspect ratio before ResizeObserver runs.
                minHeight: "220px",
                "--tw-ring-color": palette.cardInk,
              } as CSSProperties
            }
          >
            {/* Primary ("after" in compare mode) canvas */}
            <canvas
              ref={canvasRef}
              aria-hidden="true"
              className="mx-auto block max-w-full [image-rendering:pixelated]"
            />

            {/* Optional compare overlay ("before" canvas clipped to left of divider) */}
            {compare ? (
              <>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex justify-center"
                  style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
                >
                  <canvas
                    ref={beforeCanvasRef}
                    className="block [image-rendering:pixelated]"
                  />
                </div>

                {/* Year pills in opposite upper corners */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-2 left-2 rounded-[4px] bg-black/75 px-2 py-0.5 font-mono text-[10px] font-medium tracking-[0.04em] text-white"
                >
                  {compare.beforeLabel}
                </span>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-2 right-2 rounded-[4px] bg-black/75 px-2 py-0.5 font-mono text-[10px] font-medium tracking-[0.04em] text-white"
                >
                  {compare.afterLabel}
                </span>

                {/* Vertical divider line + keyboard/pointer/touch slider handle */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 w-[2px] -translate-x-1/2 bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.45)]"
                  style={{ left: `${split}%` }}
                />
                <button
                  type="button"
                  role="slider"
                  aria-label={`Compare ${compare.beforeLabel} and ${compare.afterLabel}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={split}
                  aria-valuetext={`${split}% ${compare.beforeLabel}, ${100 - split}% ${compare.afterLabel}`}
                  onKeyDown={onSliderKeyDown}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    draggingSplitRef.current = true;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    updateSplitFromPointer(e.clientX);
                  }}
                  onPointerMove={(e) => {
                    if (!draggingSplitRef.current) return;
                    e.stopPropagation();
                    updateSplitFromPointer(e.clientX);
                  }}
                  onPointerUp={(e) => {
                    draggingSplitRef.current = false;
                    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                      e.currentTarget.releasePointerCapture(e.pointerId);
                    }
                  }}
                  onPointerCancel={() => {
                    draggingSplitRef.current = false;
                  }}
                  className="absolute top-1/2 z-10 flex size-11 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize touch-none items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black/70"
                  style={{ left: `${split}%` }}
                >
                  <span className="flex size-8 items-center justify-center rounded-full border border-black/30 bg-white text-black shadow-md">
                    <MoveHorizontal className="size-3.5" aria-hidden="true" />
                  </span>
                </button>
              </>
            ) : null}

            {/* Real DOM mono tooltip on hover/focus/pin */}
            {activeCell && !compare ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute z-10 rounded-[4px] border border-white/15 bg-[#0c0e12]/92 px-2 py-1 font-mono text-[10px] leading-tight whitespace-nowrap text-white shadow-md tabular-nums"
                style={{
                  left: activeCell.col > cols * 0.55 ? undefined : `${Math.min(72, (activeCell.col / cols) * 100 + 4)}%`,
                  right: activeCell.col > cols * 0.55 ? `${Math.min(72, ((cols - activeCell.col) / cols) * 100 + 4)}%` : undefined,
                  top: activeCell.row < rows * 0.2 ? `${(activeCell.row / rows) * 100 + 6}%` : undefined,
                  bottom: activeCell.row >= rows * 0.2 ? `${Math.min(82, ((rows - activeCell.row) / rows) * 100 + 4)}%` : undefined,
                }}
              >
                <span className="text-white/65">
                  c{activeCell.col + 1},r{activeCell.row + 1}
                </span>{" "}
                <span className="font-semibold text-white">{activeDesc}</span>
              </div>
            ) : null}
          </div>

          <p id={hintId} className="sr-only">
            Use arrow keys to move the crosshair across cells, Enter or Space to pin the category highlight, and Escape to clear.
          </p>
          <p aria-live="polite" className="sr-only">
            {keyboardCell ? `Column ${keyboardCell.col + 1}, row ${keyboardCell.row + 1}: ${lookup.describe(map.values[keyboardCell.row * cols + keyboardCell.col] ?? 0)}` : ""}
          </p>

          {/* Scale legend */}
          <div className="mt-auto flex min-w-0 flex-col gap-1.5 pt-2.5">
            {map.scale.type === "sequential" ? (
              <>
                <div
                  aria-hidden="true"
                  className="h-[5px] w-full rounded-full"
                  style={{ background: `linear-gradient(90deg, ${map.scale.colors.join(", ")})` }}
                />
                <div
                  className="flex items-center justify-between font-mono text-[10px] leading-none tabular-nums"
                  style={{ color: palette.cardMuted }}
                >
                  <span>{map.scale.minLabel ?? formatNum(lookup.min, 0)}</span>
                  <span>{map.scale.maxLabel ?? formatNum(lookup.max, 0)}</span>
                </div>
              </>
            ) : map.scale.type === "steps" ? (
              <div
                className="grid gap-1"
                style={{ gridTemplateColumns: `repeat(${map.scale.colors.length}, minmax(0, 1fr))` }}
              >
                {map.scale.colors.map((color, i) => {
                  const lo = map.scale.type === "steps" ? map.scale.stops[i] : 0;
                  const hi = map.scale.type === "steps" ? map.scale.stops[i + 1] : 100;
                  const isPressed =
                    Array.isArray(pinnedFilter) && pinnedFilter[0] === lo && pinnedFilter[1] === hi;
                  const stepLabel =
                    map.scale.type === "steps"
                      ? (map.scale.labels?.[i] ?? `${lo}–${hi}`)
                      : "";
                  return (
                    <button
                      key={i}
                      type="button"
                      aria-pressed={isPressed}
                      onPointerEnter={() => setHoverFilter([lo, hi])}
                      onPointerLeave={() => setHoverFilter(null)}
                      onFocus={() => setHoverFilter([lo, hi])}
                      onBlur={() => setHoverFilter(null)}
                      onClick={() =>
                        setPinnedFilter((prev) =>
                          Array.isArray(prev) && prev[0] === lo && prev[1] === hi ? null : [lo, hi],
                        )
                      }
                      className={cn(
                        "flex min-h-10 cursor-pointer flex-col items-start gap-1 rounded-[3px] px-0.5 py-0.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--cmp-card-ink)]",
                        isPressed && "ring-1 ring-[var(--cmp-card-ink)]",
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className="h-[5px] w-full rounded-[1px]"
                        style={{ backgroundColor: color }}
                      />
                      <span
                        className="font-mono text-[10px] leading-none"
                        style={{ color: isPressed ? palette.cardInk : palette.cardMuted }}
                      >
                        {stepLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : map.scale.type === "categorical" ? (
              <div className="-mx-0.5 flex flex-wrap items-center gap-x-0.5">
                {map.scale.categories.map((cat) => {
                  const isPressed = pinnedFilter === cat.value;
                  return (
                    <button
                      key={cat.value}
                      type="button"
                      aria-pressed={isPressed}
                      onPointerEnter={() => setHoverFilter(cat.value)}
                      onPointerLeave={() => setHoverFilter(null)}
                      onFocus={() => setHoverFilter(cat.value)}
                      onBlur={() => setHoverFilter(null)}
                      onClick={() => setPinnedFilter((prev) => (prev === cat.value ? null : cat.value))}
                      className={cn(
                        "inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-[3px] px-0.5 font-mono text-[10px] leading-none outline-none focus-visible:ring-2 focus-visible:ring-[var(--cmp-card-ink)]",
                        isPressed && "bg-white/10 ring-1 ring-current",
                      )}
                      style={{ color: isPressed ? palette.cardInk : palette.cardMuted }}
                    >
                      <span
                        aria-hidden="true"
                        className="size-2.5 shrink-0 rounded-[2px] border border-black/20"
                        style={{ backgroundColor: cat.color }}
                      />
                      {cat.label}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="font-mono text-[10px] leading-snug" style={{ color: palette.cardMuted }}>
                {map.scale.note ?? "Colors repeat."}
              </p>
            )}

            {map.legend ? (
              <p className="font-mono text-[10px] leading-snug" style={{ color: palette.cardMuted }}>
                {map.legend}
              </p>
            ) : null}

            {/* Accessible data table disclosure */}
            <div className="mt-0.5 border-t pt-1.5" style={{ borderColor: "rgba(128,128,128,0.25)" }}>
              <button
                type="button"
                aria-expanded={tableOpen}
                aria-controls={tableId}
                onClick={() => setTableOpen((o) => !o)}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1 font-mono text-[10px] leading-none tracking-[0.04em] outline-none hover:underline focus-visible:ring-2 focus-visible:ring-[var(--cmp-card-ink)]"
                style={{ color: palette.cardMuted }}
              >
                <ChevronDown
                  aria-hidden="true"
                  className={cn("size-3 transition-transform motion-reduce:transition-none", tableOpen && "rotate-180")}
                />
                {tableOpen ? "Hide table" : "View as table"}
              </button>
              {tableOpen && tableData ? (
                <div
                  id={tableId}
                  className="mt-2 max-h-56 w-0 min-w-full overflow-auto rounded-[4px] border p-1.5"
                  style={{ borderColor: "rgba(128,128,128,0.28)" }}
                >
                  <table className="w-full border-collapse font-mono text-[9.5px] tabular-nums">
                    <caption className="sr-only">
                      {map.title}, downsampled to {tableData.tCols} by {tableData.tRows}
                      {compare ? `. Each cell reads ${compare.beforeLabel}, then ${compare.afterLabel}` : ""}
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col" className="px-1 py-0.5 text-left font-medium" style={{ color: palette.cardMuted }}>
                          #
                        </th>
                        {Array.from({ length: tableData.tCols }, (_, c) => (
                          <th key={c} scope="col" className="px-1 py-0.5 text-right font-medium" style={{ color: palette.cardMuted }}>
                            {c + 1}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {tableData.grid.map((rowVals, r) => (
                        <tr key={r} className="border-t" style={{ borderColor: "rgba(128,128,128,0.16)" }}>
                          <th scope="row" className="px-1 py-0.5 text-left font-medium" style={{ color: palette.cardMuted }}>
                            {r + 1}
                          </th>
                          {rowVals.map((cellText, c) => (
                            <td key={c} className="px-1 py-0.5 text-right whitespace-nowrap">
                              {beforeTableData ? `${beforeTableData.grid[r][c]} → ${cellText}` : cellText}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {/* Row 4: hero stat */}
      <div className="min-w-0 px-5 pb-4">
        <p
          className="font-mono text-[10px] leading-none tracking-[0.08em] uppercase"
          style={{ color: palette.muted }}
        >
          {stat.label}
        </p>
        <div className="mt-1.5 flex items-baseline gap-1.5">
          <span className="sr-only">
            {finalStatText}
            {stat.unit ? ` ${stat.unit}` : ""}
          </span>
          <span
            aria-hidden="true"
            className="inline-grid text-[2.75rem] leading-[0.95] font-normal tracking-[-0.035em] tabular-nums xl:text-[3.15rem]"
          >
            {/* Invisible sizer reserves final layout width and height so rolling never shifts layout. */}
            <span className="invisible col-start-1 row-start-1 select-none">{finalStatText}</span>
            <span ref={statDisplayRef} className="col-start-1 row-start-1">
              {finalStatText}
            </span>
          </span>
          {stat.unit ? (
            <span aria-hidden="true" className="text-[13px] font-medium" style={{ color: palette.muted }}>
              {stat.unit}
            </span>
          ) : null}
        </div>
        <p className="mt-2.5 text-[14px] leading-[1.4] md:text-[12.5px]" style={{ color: palette.ink }}>
          {stat.note}
        </p>
      </div>

      {/* Row 5: hairline + three compact facts */}
      <div className="min-w-0 px-5 pb-5">
        <div className="grid grid-cols-3 gap-2 border-t pt-3.5" style={{ borderColor: palette.border }}>
          {facts.slice(0, 3).map((fact, i) => (
            <div key={i} className="min-w-0">
              <div className="text-[17px] leading-tight font-medium tracking-[-0.02em] tabular-nums">
                {fact.value}
              </div>
              <div
                className="mt-0.5 font-mono text-[10px] leading-[1.2] tracking-[0.04em] uppercase"
                style={{ color: palette.muted }}
              >
                {fact.label}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Row 6: numbered steps */}
      <div className="min-w-0 px-5 pb-6">
        <p
          className="mb-2.5 font-mono text-[10px] leading-none tracking-[0.08em] uppercase"
          style={{ color: palette.muted }}
        >
          {stepsLabel}
        </p>
        <ol className="flex flex-col gap-2">
          {steps.map((step, i) => {
            const num = String(i + 1).padStart(2, "0");
            const isMatched =
              step.match !== undefined &&
              JSON.stringify(pinnedFilter) === JSON.stringify(step.match);
            const inner = (
              <>
                <span
                  className="mt-[1px] inline-flex h-[18px] min-w-[20px] shrink-0 items-center justify-center rounded-[3px] border font-mono text-[10px] leading-none font-medium tabular-nums"
                  style={
                    step.highlight || isMatched
                      ? {
                          backgroundColor: palette.badgeBg,
                          borderColor: palette.badgeBg,
                          color: palette.badgeInk,
                        }
                      : { borderColor: palette.border, color: palette.ink }
                  }
                >
                  {num}
                </span>
                <span
                  className={cn(
                    "text-[14px] leading-[1.35] md:text-[12.5px]",
                    step.highlight ? "font-semibold" : "font-normal",
                  )}
                >
                  {step.text}
                </span>
              </>
            );
            return (
              <li key={i}>
                {step.match !== undefined ? (
                  <button
                    type="button"
                    aria-pressed={isMatched}
                    onPointerEnter={() => setHoverFilter(step.match ?? null)}
                    onPointerLeave={() => setHoverFilter(null)}
                    onFocus={() => setHoverFilter(step.match ?? null)}
                    onBlur={() => setHoverFilter(null)}
                    onClick={() =>
                      setPinnedFilter((prev) =>
                        JSON.stringify(prev) === JSON.stringify(step.match) ? null : (step.match ?? null),
                      )
                    }
                    className="relative flex w-full cursor-pointer items-start before:absolute before:inset-x-0 before:-inset-y-2.5 gap-2.5 rounded-[4px] py-0.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--cmp-ink)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--cmp-bg)]"
                  >
                    {inner}
                  </button>
                ) : (
                  <div className="flex items-start gap-2.5">{inner}</div>
                )}
              </li>
            );
          })}
        </ol>
      </div>

      {/* Row 7: hairline + big statement */}
      <div className="min-w-0 px-5 pb-6">
        <div className="border-t pt-4" style={{ borderColor: palette.border }}>
          <p
            className="mb-2.5 font-mono text-[10px] leading-none tracking-[0.08em] uppercase"
            style={{ color: palette.muted }}
          >
            {statementLabel}
          </p>
          <p className="text-[1.35rem] leading-[1.16] font-normal tracking-[-0.025em] text-balance xl:text-[1.55rem]">
            {statement}
          </p>
        </div>
      </div>

      {/* Row 8: copyable mono sample chip */}
      <div className="min-w-0 px-5 pb-3.5">
        {sample ? (
          <div>
            <p
              className="mb-1.5 font-mono text-[10px] leading-none tracking-[0.06em] uppercase"
              style={{ color: palette.muted }}
            >
              {sample.label}
            </p>
            <button
              type="button"
              onClick={() => void copy()}
              aria-label={copied ? `Copied ${sample.code}` : `Copy ${sample.code}`}
              className="group inline-flex min-h-[40px] max-w-full cursor-pointer items-center gap-2 rounded-[5px] border px-2.5 py-1.5 text-left font-mono text-[11px] leading-tight outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--cmp-ink)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--cmp-bg)]"
              style={{ borderColor: palette.border, color: palette.ink }}
            >
              <span className="truncate">{sample.code}</span>
              {copied ? (
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Copy className="size-3.5 shrink-0 opacity-70 transition-opacity group-hover:opacity-100" aria-hidden="true" />
              )}
            </button>
            <span aria-live="polite" className="sr-only">
              {copied ? "Sample copied to clipboard." : ""}
            </span>
          </div>
        ) : null}
      </div>

      {/* Row 9: avoid note */}
      <div className="min-w-0 px-5 pb-5">
        {avoid ? (
          <div>
            <p
              className="mb-1 font-mono text-[10px] leading-none tracking-[0.08em] uppercase"
              style={{ color: palette.muted }}
            >
              {avoidLabel}
            </p>
            <p className="text-[14px] leading-[1.35] font-medium md:text-[12.5px]">{avoid}</p>
          </div>
        ) : null}
      </div>

      {/* Row 10: footer */}
      <footer
        className="flex min-w-0 items-end justify-between gap-3 border-t px-5 py-3.5"
        style={{ borderColor: palette.border }}
      >
        <div className="min-w-0 font-mono text-[10px] leading-[1.3]" style={{ color: palette.muted }}>
          {series ? <span className="block truncate">{series}</span> : null}
          {badge ? (
            <span className="block font-semibold uppercase tracking-[0.05em]" style={{ color: palette.ink }}>
              {badge}
            </span>
          ) : null}
        </div>
        <div className="shrink-0 text-[15px] leading-none font-bold tracking-[0.14em] uppercase">
          {footer}
        </div>
      </footer>
    </article>
  );
}

/* ------------------------------------------------------------------------------- PosterStrip */

/**
 * Displays a set of `CellMapPoster` entries with aligned rows using CSS subgrid.
 * Renders as a horizontal scroll-snap row on narrow screens and either a scroll-snap strip
 * or a multi-column aligned grid on desktop.
 */
export function PosterStrip({
  posters = DEFAULT_POSTERS,
  layout = "grid",
  columns,
  label = "Cell map posters",
  className,
  ...props
}: PosterStripProps) {
  const maxCols = Math.min(Math.max(1, columns ?? posters.length), 6);
  const gridStyle: CSSProperties =
    layout === "scroll"
      ? {
          gridAutoFlow: "column",
          gridAutoColumns: "minmax(min(84vw, 310px), 310px)",
          gridTemplateRows: "repeat(10, auto)",
        }
      : {
          gridTemplateRows: "repeat(10, auto)",
          ["--cmp-strip-cols" as string]: String(maxCols),
        };

  return (
    <PosterStripContext.Provider value={true}>
      <section aria-label={label} className={cn("w-full", className)} {...props}>
        <div
          className={cn(
            "grid gap-x-3 gap-y-0",
            layout === "scroll"
              ? "overflow-x-auto pb-2 snap-x snap-mandatory"
              : "auto-cols-[minmax(min(84vw,304px),1fr)] grid-flow-col overflow-x-auto pb-2 snap-x snap-mandatory lg:grid-flow-row lg:overflow-x-visible lg:pb-0 lg:[grid-template-columns:repeat(var(--cmp-strip-cols),minmax(0,1fr))]",
          )}
          style={gridStyle}
        >
          {posters.map((poster, i) => (
            <CellMapPoster
              key={`${poster.index ?? i}-${poster.category ?? i}`}
              {...poster}
              className={cn("snap-start", poster.className)}
            />
          ))}
        </div>
      </section>
    </PosterStripContext.Provider>
  );
}
