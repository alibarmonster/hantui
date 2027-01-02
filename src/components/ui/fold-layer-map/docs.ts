import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { FoldLayerMap } from "@/components/ui/fold-layer-map/fold-layer-map";

<FoldLayerMap
  markers={[
    { id: "train", label: "On the late train", note: "You missed your stop.", layer: 2, angle: 216 },
    { id: "shut", label: "Shut for a week", layer: 1, angle: 80 },
  ]}
  onActiveChange={(id) => setPlace(id)}
>
  <h2 className="absolute bottom-6 left-6 rounded-xl bg-background p-5 text-foreground">Where you stopped.</h2>
</FoldLayerMap>

// Upright strips that come into line on scroll, drag or the slider.
<FoldLayerMap form="slope" strips={{ count: 7, shift: 0.5 }} />`,
  a11y: [
    "The picture and the guide lines are decorative and aria-hidden. Each place is a real button in a list named Marked places, with its note as the description.",
    "Tab reaches every place. Enter or Space chooses it and moves the view; pressing it again or Escape clears the choice and keeps focus on the button.",
    "Hovering or focusing a place opens its note, lifts its layer and stops the breathing, so the target holds still.",
    "With strips and no align prop, a slider labeled Bring the strips into line does what dragging and scrolling do. Vertical touch scrolling is left to the page.",
    "Under prefers-reduced-motion the layers are still, the view moves at once and the strips switch between cut and whole without sliding.",
    "In containers narrower than 36rem at most three places show, and a chosen one is always among them.",
  ],
  notes: [
    "Each layer has its own outline, a sum of sine waves and petal bumps drawn from the seed, over a lightly warped plane. The layers are painted back to front with a shadow, a pale wash and a torn rim. It is one WebGL2 pass.",
    "The outline math lives in lib/fold-field once for TypeScript and once for GLSL with the same constants, so markers sit on the edges the shader draws.",
    "A layer moves one place outward in 12 seconds. New ones start under the star and the loop closes after eight of them. A marker rides its layer, then glides back to the next one.",
    "angle is measured around the middle in bloom. In slope and cliff, -180 to 180 runs along the edge.",
    "Without WebGL2, or on software rendering, six SVG shapes cut from the same field stand in with gradients and a grain tile. Strips and the moving view are left out there.",
    "The canvas pauses offscreen and in hidden tabs. Colors take hex values only.",
  ],
};
