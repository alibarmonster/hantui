import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { DitherModePlate } from "@/components/ui/dither-mode-plate/dither-mode-plate";

<DitherModePlate
  art="heron"
  palette={[
    { code: "PL 01-A", name: "Abyss Ink", hex: "#0b0e17" },
    { code: "PL 01-B", name: "Tide Cyan", hex: "#27c6dc" },
    { code: "PL 01-C", name: "Peony Chalk", hex: "#f29be2" },
  ]}
  words={["Sharp.", "Still.", "Nocturnal."]}
/>`,
  a11y: [
    "Every swatch is a native button with its code, color name, and hex value in its accessible label, plus a visible inset focus ring.",
    "Clicking or activating a swatch copies its hex value, updates the bottom strip to show Copied, and announces the result once in a polite live region.",
    "The artwork canvas carries role=\"img\" with a descriptive label, and a pause button with a 44 px touch target stays visible while automatic cycling runs.",
    "Under prefers-reduced-motion, automatic cycling and color swaps stop on one still frame and a keyboard-accessible print mode picker replaces the pause toggle via CSS media queries without hydration mismatch.",
    "Ground color swaps are capped at once every 2 seconds and crossfaded over 300 ms so light-to-dark shifts never flash.",
  ],
  notes: [
    "Built on src/lib/render-modes.ts: the grayscale source is sampled once per size, each print mode is quantized once into an ink index buffer and cached to a small offscreen canvas, and 260 ms band-glitch transitions only blit 6 to 10 shifted strips.",
    "Hovering or focusing a swatch rotates its color into the poster ground; moving a mouse pointer across the artwork opens a round inspection window showing the next print mode.",
    "Swatch typography and control chrome derive their foreground color directly from each fill with readableOn(), keeping contrast above 4.5:1 on both light and dark pages.",
    "Four grayscale creature plates (heron, carp, stag-beetle, sea-serpent) are generated deterministically by scripts/generate-creature-plates.ts into public/studio/creatures/.",
    "The canvas loop runs through runCanvasLoop(), pausing offscreen and in hidden tabs and capping DPR at 2.",
  ],
};
