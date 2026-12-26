import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { NeedleVortexField } from "@/components/ui/needle-vortex-field/needle-vortex-field";

<NeedleVortexField className="h-[640px]" />

<NeedleVortexField
  mode="flow"
  centers={[{ x: 0.3, y: 0.4 }, { x: 0.7, y: 0.6 }]}
  colors={["var(--foreground)", "#0f9f8f", "#8a8a8a"]}
/>`,
  a11y: [
    "The canvas is decorative and aria-hidden. Anything you pass as children stays in the DOM and is read normally.",
    "The component takes no focus and needs no keyboard: moving and clicking only change the decoration.",
    "Touch drags move the center through passive listeners, and vertical page scrolling is left to the browser.",
    "Under prefers-reduced-motion the field is a still frame around its default center, and clicks send no ring.",
  ],
  notes: [
    "One 2D canvas. Angles and spin live in typed arrays, and needles are stroked in eight color steps times four fade steps, so a frame is at most 32 strokes.",
    "Needles have no head, so they never turn more than a quarter circle, and several centers are averaged at twice the angle. Springs soften with distance, which makes a turn arrive as a wave.",
    "The grid is capped at 4,000 needles by widening the pitch. Below 640 px width the pitch grows by a fifth.",
    "The loop stops offscreen, in hidden tabs, when paused, and once everything is still: with fixed centers, or while a followed pointer rests. The drifting center and flow mode keep it running.",
    "Up to three centers are read from the centers prop. Only the first one follows the pointer.",
  ],
};
