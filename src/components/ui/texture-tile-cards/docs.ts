import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { TextureField, TextureTileCards } from "@/components/ui/texture-tile-cards/texture-tile-cards";

<TextureTileCards
  texture="blocks"
  title="Stacks up."
  description="Every layer stays in plain sight."
  href="/features/scale"
/>

// The material alone fills any sized box.
<div className="h-72">
  <TextureField texture="mesh" color="#101828" ink="#7dd3fc" />
</div>`,
  a11y: [
    "The material is decorative and aria-hidden. The title and description are real text that never moves.",
    "A card is an article, or a single link when href is set, with a focus ring around the whole card. Keyboard focus centers the effect.",
    "The default color sets keep the title and description above 4.5:1. With your own colors, check the contrast; text turns black or white against a hex color and uses ink otherwise.",
    "Touch drags move the effect through passive listeners and leave vertical scrolling to the browser.",
    "Under prefers-reduced-motion each material is a still picture of its resting state and does not react.",
  ],
  notes: [
    "Each card has one 2D canvas with at most about 1,500 cells. blocks draws cubes in thin slices from the floor up, so nearer parts always cover farther ones; glyphs blits from a shared glyph atlas.",
    "The lower part is blurred by drawing the canvas again at a quarter and an eighth of its size, then faded into the card color. No CSS blur filter runs.",
    "The effect grows from the entry point over 300 ms and relaxes over 900 ms. With no pointer, a slow ghost pointer wanders unless idle is false, in which case the loop sleeps.",
    "Click or tap the mesh to make the dome wobble. Cells are 15% larger on coarse pointers.",
    "Loops stop offscreen and in hidden tabs.",
  ],
};
