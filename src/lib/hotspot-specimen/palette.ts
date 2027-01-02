import { hexToRgb, mixOklch, type Vec3 } from "@/lib/color";
import type { PrintMode } from "@/lib/render-modes";

/** Per-lens rendering palette and mark configuration. */
export interface LensPalette {
  /** Solid background fill inside the lens rectangle. */
  bg: string;
  /** Quantized ink colors from level 0 (bg) to `levels - 1`. */
  inks: string[];
  /** Number of flat print levels passed to `printMode`. */
  levels: number;
  /** Whether luminance is inverted before printing inside this lens. */
  invert: boolean;
  /** Contrast boost tuned per print mode. */
  contrast: number;
  /** Mark geometry painted for each cell inside this lens. */
  mark: "round" | "square" | "block";
  /** True when the lens uses a finer 2x2 sub-grid per cell for crisp stipple contrast. */
  fineDots: boolean;
  /** Crisp border accent drawn around hovered/active lenses. */
  border: string;
}

/** Contrast-safe UI chrome colors derived from whether the hero ground is light or dark. */
export interface HeroSurfacePalette {
  /** Primary display headline color. */
  headingColor: string;
  /** Supporting hero description text color. */
  bodyColor: string;
  /** Visible input label color. */
  labelColor: string;
  /** Input container surface fill. */
  inputBg: string;
  /** Input container border color. */
  inputBorder: string;
  /** Input text color. */
  inputText: string;
  /** Hotspot label pill background color. */
  tagBg: string;
  /** Hotspot label pill text color. */
  tagText: string;
  /** Hotspot label pill and detail card border color. */
  tagBorder: string;
  /** Detail card surface background color. */
  cardBg: string;
  /** Detail card primary text color. */
  cardText: string;
  /** Detail card muted secondary text color. */
  cardMuted: string;
  /** Primary submit button background color. */
  actionBg: string;
  /** Primary submit button foreground color. */
  actionText: string;
  /** Outer hero container hairline border color. */
  frameBorder: string;
}

/** Converts an RGB byte triple to a CSS `rgb(...)` string. */
export function rgbToCss([r, g, b]: Vec3): string {
  return `rgb(${r} ${g} ${b})`;
}

/** WCAG relative luminance (0 = pure black, 1 = pure white). */
export function relativeLuminance([r, g, b]: Vec3): number {
  const lin = (c: number) => {
    const n = c / 255;
    return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/**
 * Checks synchronously whether a literal hex color is light (`true`), dark (`false`),
 * or a dynamic CSS token (`null`, resolved on the client via `cssColorToRgb`).
 */
export function isHexLight(color: string): boolean | null {
  const trimmed = color.trim();
  if (!/^#[\da-f]{3,8}$/i.test(trimmed)) return null;
  return relativeLuminance(hexToRgb(trimmed)) > 0.45;
}

/** Builds a print-mode palette for one spotlight lens from its accent and the hero ground. */
export function buildLensPalette(accentRgb: Vec3, groundRgb: Vec3, mode: PrintMode): LensPalette {
  const darkBase: Vec3 = [14, 17, 26];
  const lightBase: Vec3 = [245, 247, 250];
  const accentLum = relativeLuminance(accentRgb);
  const groundLum = relativeLuminance(groundRgb);
  // On light paper stages, anchor lens shadows to deep slate rather than mixing with the pale ground.
  const deepInk: Vec3 = groundLum > 0.45 ? [20, 26, 40] : mixOklch(groundRgb, darkBase, 0.65);

  if (mode === "blocks") {
    // Rich 4-tone coarse mosaic blocks (deep shade -> mid -> bright accent -> warm highlight).
    const c0 = mixOklch(accentRgb, darkBase, 0.7);
    const c1 = mixOklch(accentRgb, darkBase, 0.34);
    const c2 = accentRgb;
    const c3 = mixOklch(accentRgb, lightBase, 0.5);
    return {
      bg: rgbToCss(c0),
      inks: [rgbToCss(c0), rgbToCss(c1), rgbToCss(c2), rgbToCss(c3)],
      levels: 4,
      invert: false,
      contrast: 1.28,
      mark: "block",
      fineDots: false,
      border: rgbToCss(c3),
    };
  }

  if (mode === "noise") {
    // Finer-dot grain window: bright chalky ground with crisp dark stippled specimen detail.
    if (accentLum >= 0.45) {
      const paper = mixOklch(accentRgb, lightBase, 0.42);
      const mid = mixOklch(accentRgb, deepInk, 0.52);
      const ink = deepInk;
      return {
        bg: rgbToCss(paper),
        inks: [rgbToCss(paper), rgbToCss(mid), rgbToCss(ink)],
        levels: 3,
        invert: true,
        contrast: 1.32,
        mark: "round",
        fineDots: true,
        border: rgbToCss(paper),
      };
    }
    const bg = mixOklch(accentRgb, darkBase, 0.65);
    const mid = accentRgb;
    const hi = mixOklch(accentRgb, lightBase, 0.62);
    return {
      bg: rgbToCss(bg),
      inks: [rgbToCss(bg), rgbToCss(mid), rgbToCss(hi)],
      levels: 3,
      invert: false,
      contrast: 1.24,
      mark: "round",
      fineDots: true,
      border: rgbToCss(hi),
    };
  }

  if (mode === "bayer") {
    // Crisp ordered matrix (e.g. warm amber/gold panel with dark ordered grid marks).
    const mid = mixOklch(accentRgb, deepInk, 0.44);
    const bright = mixOklch(accentRgb, lightBase, 0.14);
    return {
      bg: rgbToCss(deepInk),
      inks: [rgbToCss(deepInk), rgbToCss(mid), rgbToCss(bright)],
      levels: 3,
      invert: false,
      contrast: 1.3,
      mark: "square",
      fineDots: false,
      border: rgbToCss(bright),
    };
  }

  if (mode === "edges") {
    const bg = mixOklch(deepInk, darkBase, 0.45);
    const mid = mixOklch(accentRgb, bg, 0.38);
    const hi = mixOklch(accentRgb, lightBase, 0.28);
    return {
      bg: rgbToCss(bg),
      inks: [rgbToCss(bg), rgbToCss(mid), rgbToCss(hi)],
      levels: 3,
      invert: false,
      contrast: 1.22,
      mark: "square",
      fineDots: false,
      border: rgbToCss(hi),
    };
  }

  if (mode === "lines") {
    const bg = mixOklch(accentRgb, darkBase, 0.72);
    const mid = accentRgb;
    const hi = mixOklch(accentRgb, lightBase, 0.52);
    return {
      bg: rgbToCss(bg),
      inks: [rgbToCss(bg), rgbToCss(mid), rgbToCss(hi)],
      levels: 3,
      invert: false,
      contrast: 1.22,
      mark: "square",
      fineDots: false,
      border: rgbToCss(hi),
    };
  }

  // `solid`: bold woodcut duotone
  const bg = mixOklch(accentRgb, darkBase, 0.74);
  const mid = accentRgb;
  const hi = mixOklch(accentRgb, lightBase, 0.46);
  return {
    bg: rgbToCss(bg),
    inks: [rgbToCss(bg), rgbToCss(mid), rgbToCss(hi)],
    levels: 3,
    invert: false,
    contrast: 1.26,
    mark: "block",
    fineDots: false,
    border: rgbToCss(hi),
  };
}

/** Returns foreground and control colors with >= 4.5:1 contrast for light or dark hero grounds. */
export function getHeroSurfacePalette(isLightStage: boolean): HeroSurfacePalette {
  return {
    headingColor: isLightStage ? "#111622" : "#f4f6fb",
    bodyColor: isLightStage ? "#3a4356" : "#c0cae0",
    labelColor: isLightStage ? "#313a4c" : "#aeb9d0",
    inputBg: isLightStage ? "rgba(255, 255, 255, 0.9)" : "rgba(13, 18, 32, 0.8)",
    inputBorder: isLightStage ? "rgba(17, 22, 34, 0.24)" : "rgba(170, 190, 232, 0.34)",
    inputText: isLightStage ? "#111622" : "#f4f6fb",
    tagBg: isLightStage ? "#141925" : "#0b0f1b",
    tagText: "#f4f6fb",
    tagBorder: isLightStage ? "rgba(17, 22, 34, 0.28)" : "rgba(164, 184, 226, 0.26)",
    cardBg: isLightStage ? "#ffffff" : "#111727",
    cardText: isLightStage ? "#111622" : "#f4f6fb",
    cardMuted: isLightStage ? "#434c5e" : "#b9c4dc",
    actionBg: isLightStage ? "#182238" : "#ebc55e",
    actionText: isLightStage ? "#f8fafc" : "#0d111a",
    frameBorder: isLightStage ? "rgba(17, 22, 34, 0.12)" : "rgba(156, 180, 228, 0.14)",
  };
}
