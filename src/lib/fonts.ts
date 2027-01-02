import localFont from "next/font/local";
import { Host_Grotesk, Playfair_Display } from "next/font/google";

/*
 * Fonts come from next/font: Google faces are downloaded at build time and self-hosted, so pages
 * make no runtime request to Google. Only the body face is preloaded.
 */

/** Host Grotesk for everything the site says, from headlines to labels. Preloaded: it renders almost every word. */
export const hostGrotesk = Host_Grotesk({
  subsets: ["latin"],
  variable: "--font-host-grotesk",
  display: "swap",
});

/**
 * Playfair Display for components that ask for a serif (`font-display`, `font-serif`, and
 * `var(--font-geist-serif)`, see globals.css). The site itself doesn't use it. Not preloaded.
 */
export const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
  display: "swap",
  preload: false,
});

/**
 * Geist Mono for code, props tables and figures (`font-mono`; ligatures are off in code, see
 * globals.css), and for the glyph engine, whose cell layouts are tuned to its widths. Not preloaded.
 */
export const geistMono = localFont({
  src: "../../node_modules/geist/dist/fonts/geist-mono/GeistMono-Variable.woff2",
  variable: "--font-geist-mono",
  weight: "100 900",
  preload: false,
  adjustFontFallback: false,
  fallback: ["ui-monospace", "SFMono-Regular", "Roboto Mono", "Menlo", "Monaco", "Liberation Mono", "DejaVu Sans Mono", "Courier New", "monospace"],
});

/**
 * Geist Pixel (square cut) for pixel-style labels, e.g. the Retro Desktop Hero
 * (`var(--font-geist-pixel)` with a monospace fallback). Not preloaded.
 */
export const geistPixel = localFont({
  src: "../../node_modules/geist/dist/fonts/geist-pixel/GeistPixel-Square.woff2",
  variable: "--font-geist-pixel",
  weight: "400",
  preload: false,
  adjustFontFallback: false,
  fallback: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
});

/**
 * Caveat (OFL) for handwritten notes, e.g. Crumple Notes (`var(--font-hand)` with a cursive
 * fallback). Not preloaded.
 */
export const caveat = localFont({
  src: [
    { path: "../../node_modules/@fontsource/caveat/files/caveat-latin-400-normal.woff2", weight: "400" },
    { path: "../../node_modules/@fontsource/caveat/files/caveat-latin-700-normal.woff2", weight: "700" },
  ],
  variable: "--font-hand",
  preload: false,
  adjustFontFallback: false,
  fallback: ["Bradley Hand", "Segoe Print", "Comic Sans MS", "cursive"],
});
