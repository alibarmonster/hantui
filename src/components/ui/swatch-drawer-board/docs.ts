import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { SwatchDrawerBoard } from "@/components/ui/swatch-drawer-board/swatch-drawer-board";

<SwatchDrawerBoard
  rows={[
    { size: "lg", colors: [{ id: "fog", name: "Fog", hex: "#eef1f4", note: "Backgrounds" }] },
    { size: "md", colors: [{ id: "kelp", name: "Kelp", hex: "#146c5c", tints: [60, 40, 22, 13] }] },
  ]}
  defaultOpenId="kelp"
  format="hex"
  onCopy={({ colorId, kind, value }) => track(colorId, kind, value)}
/>`,
  a11y: [
    "Each card is a button with aria-expanded, named after the color, its number and its note. The focused card is the open one.",
    "One tab stop for the cards: arrows move between them, Home and End go to the ends of a row, Escape closes. Tab then reaches the open card's values and tints.",
    "Every value is listed as text on its card. Copying is announced once, including a refused copy.",
    "Text is the color's own dark, white or black, whichever keeps 4.5:1 on that card or tint.",
    "The little solid is decorative, aria-hidden and never takes a click.",
    "Under prefers-reduced-motion cards open at once and the solid fades from place to place.",
  ],
  notes: [
    "Below 736 px of width the board becomes one column: cards open downward and the tints lie under them.",
    "The row is flex-grow on a spring with no bounce, so switching cards closes one while the other opens and nothing jumps.",
    "The solid is one small canvas: 48 triangles sorted and shaded, with five shapes that share their points so one can turn into another in mid-air. It measures the card again on every frame of a hop.",
    "Tints are mixed with the paper color in OKLCH. CMYK is a plain arithmetic conversion, not a print profile; check it against your printer.",
    "With a mouse, value rows are 18 px high; on touch screens they are at least 40 px.",
  ],
};
