/**
 * Curated palettes and shared constants for Pixel Flow Gradient (#297).
 * Both the GLSL fragment shader and the TypeScript 2D twin read from here so every look,
 * color step, orbit radius and drop schedule matches across WebGL and 2D fallback.
 */

import { hexToRgb, mixOklch, type Vec3 } from "@/lib/color";
import type { SpecimenPalette } from "@/lib/specimen-palettes";

/** Visual style of a Pixel Flow Gradient. */
export type PixelFlowLook = "strata" | "ember" | "dune" | "cells" | "valley";

/** Numeric id for the GLSL `u_look` uniform. */
export const PIXEL_FLOW_LOOK_ID: Readonly<Record<PixelFlowLook, number>> = {
  strata: 0,
  ember: 1,
  dune: 2,
  cells: 3,
  valley: 4,
};

/** Maximum color stops uploaded to the fragment shader. */
export const PIXEL_FLOW_MAX_COLORS = 8;

/** Maximum simultaneous interactive drops uploaded to the shader. */
export const PIXEL_FLOW_MAX_USER_DROPS = 3;

/** Default cell size (CSS px) per look when `cell` is omitted. */
export const PIXEL_FLOW_DEFAULT_CELL: Readonly<Record<PixelFlowLook, number>> = {
  strata: 9,
  ember: 9,
  dune: 8,
  cells: 9,
  valley: 16,
};

/** Shared math constants imported by both the GLSL template and the TypeScript twin. */
export const PIXEL_FLOW_CONSTANTS = {
  /** Still-frame progress used under prefers-reduced-motion. */
  stillProgress: 0.1,
  /** Circular orbit radius in noise space for seamless looping. */
  orbit: 0.58,
  /** Seeded strata drop start phase in the seamless [0, 1) loop. */
  strataDropStart: 0.08,
  /** Seeded strata drop lifetime as a fraction of one loop (0.08..0.58 -> open at 0.2, drag/break at 0.4, gone by 0.6). */
  strataDropLife: 0.5,
  /** Duration of a click-injected interactive drop in seconds. */
  userDropSeconds: 2.6,
} as const;

/** Resolved palette fed to both WebGL uniforms and the 2D canvas twin. */
export interface ResolvedPixelFlowPalette {
  /** Base ground color (0–255 RGB). */
  ground: Vec3;
  /** Ordered color steps (0–255 RGB), length 2..8. */
  steps: Vec3[];
  /** Accent highlight color (0–255 RGB), used for cell nuclei, dune light and stray sparks. */
  accent: Vec3;
}

interface RawLookPalette {
  ground: string;
  steps: readonly string[];
  accent: string;
}

/**
 * Our own saturated palettes for all five looks in light and dark themes.
 * None reuse hex values from reference sheets.
 */
export const DEFAULT_LOOK_PALETTES: Readonly<Record<PixelFlowLook, Readonly<{ light: RawLookPalette; dark: RawLookPalette }>>> = {
  strata: {
    // Warm sunlit ochre/terracotta/vermilion meeting lagoon-teal/cerulean/indigo.
    light: {
      ground: "#fbf1dc",
      steps: ["#fbf1dc", "#f5c97a", "#eb7e38", "#cf3c32", "#4db5ae", "#1f7496", "#10325e"],
      accent: "#f26b2c",
    },
    dark: {
      ground: "#18141c",
      steps: ["#f0d29c", "#e49d48", "#d6602c", "#b52f2e", "#389c97", "#195c7d", "#0b2242"],
      accent: "#f5853f",
    },
  },
  ember: {
    // Luminous saffron-citron ground with fiery copper, crimson, plum and coal dot blooms.
    light: {
      ground: "#f5e356",
      steps: ["#f0981f", "#de4e1b", "#b21a39", "#5c1342", "#1c0a26"],
      accent: "#fff39c",
    },
    dark: {
      ground: "#e0c43c",
      steps: ["#e58319", "#cf4218", "#9e1534", "#4d0e38", "#14071d"],
      accent: "#fae87a",
    },
  },
  dune: {
    // Pale desert mist sky over sunlit sandstone, canyon rose-terracotta, sienna and deep twilight umber ridges.
    light: {
      ground: "#f1f0e6",
      steps: ["#f1f0e6", "#eae0c9", "#e5c299", "#da8e56", "#be533b", "#8a2d3a", "#521b2e", "#260f1d"],
      accent: "#fae098",
    },
    dark: {
      ground: "#1e1620",
      steps: ["#dfd9ca", "#d4c0a3", "#cd986c", "#bc6b40", "#983e31", "#68222e", "#3b1424", "#180912"],
      accent: "#f2c874",
    },
  },
  cells: {
    // Pale eucalyptus ground with deep jade/pine cellular clumps and coral-tangerine nuclei.
    light: {
      ground: "#e8f3ee",
      steps: ["#9ccbbb", "#469887", "#185d57", "#0a2a2f"],
      accent: "#f55d2a",
    },
    dark: {
      ground: "#0d1716",
      steps: ["#1e4d47", "#2d8376", "#64c4b2", "#c9f2e7"],
      accent: "#ff723b",
    },
  },
  valley: {
    // Deep abyssal pine rising through vibrant jade-teal to crisp mist at the valley rim.
    light: {
      ground: "#fafaf9",
      steps: ["#04181a", "#083539", "#0d5c60", "#158b8c", "#2eb7af", "#6ed4ca", "#b2ebe3", "#dff6f2"],
      accent: "#158b8c",
    },
    dark: {
      // Monotonic fade into dark ground (#141210): saturated glowing jade at the base stepping smoothly into dark rim flecks.
      ground: "#141210",
      steps: ["#47d4c9", "#28b0a8", "#188887", "#116366", "#0d4448", "#0d2e32", "#102123", "#151a1a"],
      accent: "#47d4c9",
    },
  },
};

/** Build a multi-step ramp of `count` colors from a `SpecimenPalette`. */
export function rampFromSpecimenPalette(palette: SpecimenPalette, look: PixelFlowLook): RawLookPalette {
  const bg = hexToRgb(palette.background);
  const surface = hexToRgb(palette.surface);
  const primary = hexToRgb(palette.primary);
  const accent = hexToRgb(palette.accent);
  const text = hexToRgb(palette.text);

  const toHex = ([r, g, b]: Vec3) =>
    `#${[r, g, b].map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, "0")).join("")}`;

  if (look === "strata") {
    return {
      ground: palette.background,
      steps: [
        palette.background,
        toHex(mixOklch(surface, primary, 0.48)),
        palette.primary,
        toHex(mixOklch(primary, text, 0.32)),
        toHex(mixOklch(accent, surface, 0.32)),
        palette.accent,
        toHex(mixOklch(accent, text, 0.45)),
      ],
      accent: palette.primary,
    };
  }

  if (look === "ember") {
    return {
      ground: palette.background,
      steps: [
        toHex(mixOklch(palette.mode === "light" ? primary : accent, bg, 0.2)),
        palette.primary,
        toHex(mixOklch(primary, accent, 0.5)),
        palette.accent,
        palette.text,
      ],
      accent: palette.surface,
    };
  }

  if (look === "cells") {
    return {
      ground: palette.background,
      steps: [
        toHex(mixOklch(bg, primary, 0.35)),
        palette.primary,
        toHex(mixOklch(primary, text, 0.45)),
        palette.text,
      ],
      accent: palette.accent,
    };
  }

  if (look === "valley") {
    return {
      ground: palette.background,
      steps: [
        palette.text,
        toHex(mixOklch(text, primary, 0.35)),
        toHex(mixOklch(text, primary, 0.68)),
        palette.primary,
        toHex(mixOklch(primary, accent, 0.3)),
        toHex(mixOklch(primary, bg, 0.45)),
        toHex(mixOklch(primary, bg, 0.72)),
        toHex(mixOklch(primary, bg, 0.88)),
      ],
      accent: palette.accent,
    };
  }

  // dune
  return {
    ground: palette.background,
    steps: [
      palette.background,
      palette.surface,
      toHex(mixOklch(surface, primary, 0.35)),
      toHex(mixOklch(surface, primary, 0.7)),
      palette.primary,
      toHex(mixOklch(primary, accent, 0.5)),
      toHex(mixOklch(accent, text, 0.45)),
      palette.text,
    ],
    accent: toHex(mixOklch(surface, primary, 0.25)),
  };
}

/** Soften a resolved palette for `calm` mode so overlaid DOM text keeps high contrast. */
export function softenForCalm(palette: ResolvedPixelFlowPalette, isDark: boolean): ResolvedPixelFlowPalette {
  const anchor: Vec3 = isDark ? [24, 22, 22] : [248, 247, 244];
  const blend = (c: Vec3, amount: number): Vec3 => [
    Math.round(c[0] + (anchor[0] - c[0]) * amount),
    Math.round(c[1] + (anchor[1] - c[1]) * amount),
    Math.round(c[2] + (anchor[2] - c[2]) * amount),
  ];
  return {
    ground: blend(palette.ground, 0.45),
    steps: palette.steps.map((c) => blend(c, 0.48)),
    accent: blend(palette.accent, 0.55),
  };
}

/**
 * Resolve a raw palette (custom `colors`, `SpecimenPalette`, or look defaults) into 0–255 RGB tuples.
 * Accepts an optional CSS color resolver for `var(...)` / `oklch(...)` strings in the browser.
 */
export function resolvePixelFlowPalette(options: {
  look: PixelFlowLook;
  isDark: boolean;
  colors?: readonly string[];
  palette?: SpecimenPalette;
  calm?: boolean;
  parseColor?: (css: string) => Vec3;
}): ResolvedPixelFlowPalette {
  const { look, isDark, colors, palette, calm = false, parseColor = hexToRgb } = options;
  const fallback = DEFAULT_LOOK_PALETTES[look][isDark ? "dark" : "light"];

  let raw: RawLookPalette;
  if (colors && colors.length >= 2) {
    const trimmed = colors.slice(0, PIXEL_FLOW_MAX_COLORS);
    if (look === "ember" || look === "cells") {
      raw = {
        ground: trimmed[0],
        steps: trimmed.length >= 3 ? trimmed.slice(1) : [trimmed[0], trimmed[1]],
        accent: trimmed[trimmed.length - 1],
      };
    } else if (look === "valley") {
      raw = {
        ground: fallback.ground,
        steps: trimmed,
        accent: trimmed[Math.min(trimmed.length - 1, Math.floor(trimmed.length * 0.5))],
      };
    } else {
      raw = {
        ground: trimmed[0],
        steps: trimmed,
        accent: trimmed[Math.min(trimmed.length - 1, Math.floor(trimmed.length * 0.4))],
      };
    }
  } else if (palette) {
    raw = rampFromSpecimenPalette(palette, look);
  } else {
    raw = fallback;
  }

  const resolved: ResolvedPixelFlowPalette = {
    ground: parseColor(raw.ground),
    steps: raw.steps.slice(0, PIXEL_FLOW_MAX_COLORS).map(parseColor),
    accent: parseColor(raw.accent),
  };

  return calm ? softenForCalm(resolved, isDark) : resolved;
}
