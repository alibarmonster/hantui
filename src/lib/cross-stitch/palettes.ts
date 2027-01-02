/**
 * Curated indigo-sashiko embroidery palettes and shared geometry constants for
 * Cross Stitch Field (#325). Shared by the GLSL shader (`field` mode), its 2D twin,
 * and the `dot-grid` modes (`meter`, `bars`, `word`, `gather`) so colors and cross
 * proportions match identically across every mode.
 */

import { hexToRgb, mixOklch, type Vec3 } from "@/lib/color";

/** Operating mode of Cross Stitch Field. */
export type CrossStitchMode = "field" | "meter" | "bars" | "word" | "gather";

/** Landscape silhouette used when `mode` is `"field"`. */
export type CrossStitchShape = "valley" | "arch" | "hill" | "border";

/** One bar entry for `mode="bars"`. */
export interface CrossStitchBarItem {
  /** Short accessible label shown below or read by assistive technology. */
  label: string;
  /** Numeric bar value (0 or greater). */
  value: number;
}

/** Numeric id for the GLSL `u_shape` uniform. */
export const CROSS_STITCH_SHAPE_ID: Readonly<Record<CrossStitchShape, number>> = {
  valley: 0,
  arch: 1,
  hill: 2,
  border: 3,
};

/** Shared geometry & timing constants used by GLSL, TypeScript 2D twin and `dot-grid` modes. */
export const CROSS_STITCH_CONSTANTS = {
  /** Default cell pitch on desktop in CSS px. */
  defaultCell: 12,
  /** Default cell pitch on narrow screens (< 640 px) in CSS px. */
  mobileCell: 10,
  /** Cross span as a share of cell pitch (matches `dot-grid`'s `dot` option). */
  dotShare: 0.8,
  /** Arm width ratio matching `MARK_ID.cross` in `src/lib/dot-grid/paint.ts` (`w = r * 0.38`). */
  armRatio: 0.38,
  /** Seconds to sew a whole field in, row by row. */
  revealDuration: 1.4,
  /** Share of loose rim stitches dyed in the accent thread. */
  accentRate: 0.02,
  /** Pointer interaction radius in CSS px where crosses lift and rotate to `+`. */
  pointerRadiusPx: 92,
} as const;

/** Resolved RGB palette used by both the WebGL shader and the `dot-grid` modes. */
export interface ResolvedCrossStitchPalette {
  /** Woven fabric background color (0–255 RGB). */
  ground: Vec3;
  /** Subtle un-stitched Aida cloth cross weave behind empty cells (0–255 RGB). */
  weave: Vec3;
  /** Muted empty-slot thread color for `meter` and `bars` unfilled stitches. */
  empty: Vec3;
  /** Four stepped thread tones from deepest base (0) to brightest crest (3). */
  steps: [Vec3, Vec3, Vec3, Vec3];
  /** Pale highlight thread for upper rim & loose stitches. */
  highlight: Vec3;
  /** Vivid accent thread for 2% loose rim sparks, meter fills and bar peaks. */
  accent: Vec3;
}

interface RawStitchPalette {
  ground: string;
  weave: string;
  empty: string;
  steps: readonly [string, string, string, string];
  highlight: string;
  accent: string;
}

/**
 * Our own sashiko indigo & persimmon/marigold embroidery palettes (light linen + dark indigo cloth).
 * Deliberately distinct from any reference palette.
 */
export const DEFAULT_CROSS_STITCH_PALETTES: Readonly<{ light: RawStitchPalette; dark: RawStitchPalette }> = {
  light: {
    // Warm natural linen ground with stepped sashiko indigo threads and vermilion-terracotta accent.
    ground: "#f6f2e8",
    weave: "#eae3d4",
    empty: "#d8d0c0",
    steps: ["#16294a", "#234e85", "#387db5", "#76b1d6"],
    highlight: "#b6c9d9",
    accent: "#d64e26",
  },
  dark: {
    // Deep midnight indigo cloth with stepped slate-denim-cerulean-aqua threads, ecru highlight and marigold accent.
    ground: "#0f1726",
    weave: "#162236",
    empty: "#25344d",
    steps: ["#23416e", "#2f649c", "#429ac0", "#86d6dc"],
    highlight: "#f4ede0",
    accent: "#f4923b",
  },
};

export const rgbToCss = ([r, g, b]: Vec3): string =>
  `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`;

/**
 * Convert a resolved palette into the ordered CSS color array expected by `createDotGrid`:
 * 1..4 = stepped thread tones (base -> crest), 5 = highlight, 6 = accent, 7 = empty/muted, 8 = weave.
 */
export function toDotGridColors(palette: ResolvedCrossStitchPalette): string[] {
  return [
    rgbToCss(palette.steps[0]),
    rgbToCss(palette.steps[1]),
    rgbToCss(palette.steps[2]),
    rgbToCss(palette.steps[3]),
    rgbToCss(palette.highlight),
    rgbToCss(palette.accent),
    rgbToCss(palette.empty),
    rgbToCss(palette.weave),
  ];
}

/**
 * Resolve default or user-provided `colors` into the structured embroidery palette.
 * Accepts 3–7 CSS colors: `[ground, step0, step1, step2, step3, highlight, accent]`
 * (shorter arrays smoothly derive the intermediate steps in OKLCH).
 */
export function resolveCrossStitchPalette(options: {
  isDark: boolean;
  colors?: readonly string[];
  parseColor?: (css: string) => Vec3;
}): ResolvedCrossStitchPalette {
  const { isDark, colors, parseColor = hexToRgb } = options;
  const fallback = DEFAULT_CROSS_STITCH_PALETTES[isDark ? "dark" : "light"];

  if (!colors || colors.length < 3) {
    return {
      ground: parseColor(fallback.ground),
      weave: parseColor(fallback.weave),
      empty: parseColor(fallback.empty),
      steps: [
        parseColor(fallback.steps[0]),
        parseColor(fallback.steps[1]),
        parseColor(fallback.steps[2]),
        parseColor(fallback.steps[3]),
      ],
      highlight: parseColor(fallback.highlight),
      accent: parseColor(fallback.accent),
    };
  }

  const parsed = colors.map(parseColor);
  const ground = parsed[0];
  const accent = parsed[parsed.length - 1];
  const mid = parsed.slice(1, -1);

  const s0 = mid[0];
  const s3 = mid[mid.length - 1];
  const s1 = mid.length >= 3 ? mid[1] : mixOklch(s0, s3, 0.36);
  const s2 = mid.length >= 4 ? mid[2] : mid.length === 3 ? mixOklch(mid[1], s3, 0.52) : mixOklch(s0, s3, 0.72);
  const highlight = mid.length >= 5 ? mid[4] : mixOklch(s3, isDark ? [246, 240, 228] : [255, 252, 246], 0.45);
  const weave = mixOklch(ground, s0, isDark ? 0.16 : 0.08);
  const empty = mixOklch(ground, s1, isDark ? 0.28 : 0.22);

  return {
    ground,
    weave,
    empty,
    steps: [s0, s1, s2, s3],
    highlight,
    accent,
  };
}
