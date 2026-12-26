import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { HalftoneRibbon } from "@/components/ui/halftone-ribbon/halftone-ribbon";
import { specimenPalette } from "@/lib/specimen-palettes";

<HalftoneRibbon variant="braided" palette={specimenPalette("foundry")} className="h-[28rem] rounded-2xl" />`,
  a11y: [
    "The canvas is decorative and aria-hidden; content passed as children stays in the DOM.",
    "Put text on a flat panel so the dots never sit behind it, and keep at least 4.5:1 contrast.",
    "Lifting the ribbon with the pointer is ornament only, so there is nothing to reach by keyboard.",
    "With reduced motion the ribbon and stars are a single still frame: no reveal, no twinkle and no lift.",
  ],
  notes: [
    "One fragment shader with GLSL_DOT_SCREEN: one dot per cell, its size set by the distance to the ribbon's spine plus seeded noise for the ragged edge. Each dot has one flat color.",
    "The wave is two sine waves at different speeds; a full wave passes in 14 seconds and everything repeats after 28. progress (0 to 1) scrubs that loop.",
    "Stars are placed outside everywhere the ribbon can reach, twinkle in three sizes on their own timers and drop to 12 below 480 px. In very short boxes there is no room for them.",
    "highlight keeps one palette role at full strength and fades the other ribbon colors to 25%. The tint counts as primary; background, surface and text fade both ribbon colors.",
    "A WebGL context is held only while the element is in or near the viewport and released when it leaves. Without WebGL2 a 2D canvas draws one still frame from the TypeScript twin.",
  ],
};
