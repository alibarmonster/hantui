import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { RisoDotScreen } from "@/components/ui/riso-dot-screen/riso-dot-screen";
import { specimenPalette } from "@/lib/specimen-palettes";

<RisoDotScreen palette={specimenPalette("cornflower")} pitch={7} angle={15} className="h-96 rounded-2xl">
  <div className="m-6 inline-block rounded-lg bg-background p-4">Printed slowly.</div>
</RisoDotScreen>`,
  a11y: [
    "The canvas is decorative and aria-hidden; content passed as children stays in the DOM.",
    "Put text on a flat panel, or use fade to clear paper behind it, and keep at least 4.5:1 contrast.",
    "The press and pointer effects add nothing you need to read or operate, so there is nothing to reach by keyboard.",
    "With reduced motion the screen is a single still frame at progress 0.3 and the press effect is off.",
  ],
  notes: [
    "One fragment shader with GLSL_DOT_SCREEN. A domain-warped noise field picks both the ink amount and the color of each dot; the screen never moves, only the field does.",
    "The loop is seamless: the noise offsets travel on circles, so progress 0 and 1 are the same frame. progress sets the point in the loop and stops the playback.",
    "mode plates prints up to three inks at angles 30 degrees apart, shifted by a pixel or two. Inks multiply on light paper and screen on dark paper.",
    "A WebGL context is held only while the element is in or near the viewport and released when it leaves, so many screens can share a page.",
    "Without WebGL2 (or on software rendering) a 2D canvas draws one still frame from the TypeScript twin.",
  ],
};
