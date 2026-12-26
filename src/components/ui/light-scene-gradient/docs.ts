import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { LightSceneGradient } from "@/components/ui/light-scene-gradient/light-scene-gradient";

<LightSceneGradient scene="aurora" scrim="top" className="min-h-96 rounded-2xl">
  <h2 className="p-8 text-4xl font-semibold">Morning, everywhere.</h2>
</LightSceneGradient>`,
  a11y: [
    "The light, grain and scrim layers are decorative (aria-hidden); everything in children is real DOM.",
    "scrim=\"top\" or \"bottom\" shades that part of the box enough for the inherited text color to reach 4.5:1 over any stop. Keep the text inside the first 30% from that edge.",
    "Under prefers-reduced-motion each scene is one still frame, with no pointer shift or moving grain. The progress prop still updates it.",
  ],
  notes: [
    "Scenes: horizon, silk, lava, haze, aurora, arc, brush and dusk. Each is a single-pass WebGL2 fragment shader in its own file under lib/light-scenes; all eight are imported statically, so they ship together.",
    "Colors are five hex stops mixed in OKLCH. Each scene reads them in its own order, so compare with its defaults (lightSceneColors) before passing colors. A palette is sorted from darkest to lightest.",
    "A WebGL context is held only while the box is within about 160px of the viewport and is released when it leaves, so a page can carry many scenes. Loops also pause in hidden tabs.",
    "Touch devices render the light at half resolution, except horizon and aurora, whose stars need every pixel. The grain layer is CSS and stays at full resolution.",
    "Without WebGL2, or on software rendering, layered CSS gradients and the same grain tile take over.",
  ],
};
