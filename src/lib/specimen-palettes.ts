/**
 * Twelve color palettes of our own for specimen posters and shaders: six light, six dark. `text`
 * reaches at least 4.5:1 on `background`, `surface` and `primary`. `accent` is for art and
 * decoration: put `readableOn(accent)` on it, not `text`.
 *
 * ```tsx
 * const palette = specimenPalette("foundry");
 * <div style={{ background: palette.background, color: palette.text }}>{palette.name}</div>
 * ```
 */

import { hexToRgb } from "@/lib/color";

/**
 * One palette: five color roles plus its name and suggested use.
 *
 * ```ts
 * const paint = (palette: SpecimenPalette) => [palette.primary, palette.accent];
 * ```
 */
export interface SpecimenPalette {
  /** Stable kebab-case key. */
  id: string;
  /** Display name. */
  name: string;
  /** One line on what the palette suits. */
  use: string;
  /** Page color. */
  background: string;
  /** Card and panel color. */
  surface: string;
  /** Main action color; carries `text`. */
  primary: string;
  /** Second color for art and highlights. */
  accent: string;
  /** Text color. */
  text: string;
  /** Whether the page color is light or dark. */
  mode: "light" | "dark";
}

/**
 * All twelve palettes, light ones first.
 *
 * ```ts
 * const dark = specimenPalettes.filter((palette) => palette.mode === "dark");
 * ```
 */
export const specimenPalettes: readonly SpecimenPalette[] = [
  {
    id: "poppy",
    name: "Poppy",
    use: "For events and launch pages",
    background: "#fdf0ec",
    surface: "#fffaf8",
    primary: "#f4735c",
    accent: "#31588a",
    text: "#2a100c",
    mode: "light",
  },
  {
    id: "marigold",
    name: "Marigold",
    use: "For food and hospitality sites",
    background: "#fcf5dc",
    surface: "#fffcee",
    primary: "#eab01e",
    accent: "#a8432a",
    text: "#2b1f05",
    mode: "light",
  },
  {
    id: "orchard",
    name: "Orchard",
    use: "For gardening and learning apps",
    background: "#eff5e2",
    surface: "#fbfdf4",
    primary: "#7fb23a",
    accent: "#c2527a",
    text: "#17240b",
    mode: "light",
  },
  {
    id: "spearmint",
    name: "Spearmint",
    use: "For health and booking tools",
    background: "#e6f6f0",
    surface: "#f6fdfa",
    primary: "#2cb894",
    accent: "#e2703a",
    text: "#06251d",
    mode: "light",
  },
  {
    id: "cornflower",
    name: "Cornflower",
    use: "For documentation and team software",
    background: "#ecf1fd",
    surface: "#fafcff",
    primary: "#7396f0",
    accent: "#d9483b",
    text: "#0b1433",
    mode: "light",
  },
  {
    id: "wisteria",
    name: "Wisteria",
    use: "For writing and reading apps",
    background: "#f4eefb",
    surface: "#fdfbff",
    primary: "#ac88e8",
    accent: "#2f8f83",
    text: "#1d1033",
    mode: "light",
  },
  {
    id: "foundry",
    name: "Foundry",
    use: "For developer tools and consoles",
    background: "#17100b",
    surface: "#251a12",
    primary: "#b24e10",
    accent: "#ffb45c",
    text: "#fff4ea",
    mode: "dark",
  },
  {
    id: "kelp",
    name: "Kelp",
    use: "For climate and research dashboards",
    background: "#0c150c",
    surface: "#152214",
    primary: "#4a7a1c",
    accent: "#cbe65a",
    text: "#f1f8e8",
    mode: "dark",
  },
  {
    id: "reef",
    name: "Reef",
    use: "For maps and travel products",
    background: "#061518",
    surface: "#0d2328",
    primary: "#0b7585",
    accent: "#ff9d85",
    text: "#e9fbfc",
    mode: "dark",
  },
  {
    id: "inkwell",
    name: "Inkwell",
    use: "For finance and analytics tools",
    background: "#0d0f22",
    surface: "#171a35",
    primary: "#4c56d6",
    accent: "#62d2f5",
    text: "#eef0ff",
    mode: "dark",
  },
  {
    id: "mulberry",
    name: "Mulberry",
    use: "For music and creator platforms",
    background: "#180b1b",
    surface: "#27142c",
    primary: "#9d3fa8",
    accent: "#f7a8dc",
    text: "#fceefd",
    mode: "dark",
  },
  {
    id: "garnet",
    name: "Garnet",
    use: "For games and live scoreboards",
    background: "#1a090d",
    surface: "#2b1117",
    primary: "#bd2a48",
    accent: "#f5cf7a",
    text: "#fff0f1",
    mode: "dark",
  },
];

/**
 * The palette with this `id`, or the first one when there is none, so a typo never breaks a page.
 *
 * ```ts
 * const reef = specimenPalette("reef");
 * ```
 */
export function specimenPalette(id: string): SpecimenPalette {
  return specimenPalettes.find((palette) => palette.id === id) ?? specimenPalettes[0];
}

const luminance = (hex: string): number => {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/**
 * WCAG contrast ratio between two hex colors, from 1 to 21.
 *
 * ```ts
 * const passes = contrastRatio(palette.text, palette.primary) >= 4.5;
 * ```
 */
export function contrastRatio(a: string, b: string): number {
  const first = luminance(a);
  const second = luminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

/**
 * Black or white, whichever reads better on `hex`. The better one is always at least 4.5:1.
 *
 * ```tsx
 * <span style={{ background: palette.accent, color: readableOn(palette.accent) }}>Accent</span>
 * ```
 */
export function readableOn(hex: string): "#000000" | "#ffffff" {
  return contrastRatio("#000000", hex) >= contrastRatio("#ffffff", hex) ? "#000000" : "#ffffff";
}
