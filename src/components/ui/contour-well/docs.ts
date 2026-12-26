import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { useRef } from "react";
import { ContourWell } from "@/components/ui/contour-well/contour-well";

const button = useRef<HTMLButtonElement>(null);

<ContourWell anchor={button} className="grid min-h-[32rem] place-items-center">
  <button ref={button} type="button" className="rounded-xl bg-white px-8 py-4 text-neutral-950">
    Go deeper
  </button>
</ContourWell>`,
  a11y: [
    "The bands are decorative (aria-hidden). Anchored elements stay ordinary DOM and keep their own semantics and focus ring; 30 px of flat ground around each one keeps the ring clear.",
    "Do not set small text straight on the bands: give it a solid backing in the ground color, or keep it inside an anchor.",
    "Keyboard focus sinks the well and Enter or Space sends the ring, the same as hover and click.",
    "Under prefers-reduced-motion the wells are still: no drift, hill or ring.",
  ],
  notes: [
    "One WebGL2 pass. The height is seeded noise on a gentle diagonal slope, times a rounded-box well around up to three anchors, plus a hill at the pointer. Bands and torn edges come from the shared contour.glsl helper.",
    "tilt moves the center of each ring down as the rings go deeper, which makes the well read as a shaft seen at an angle.",
    "Anchor boxes are measured on resize and layout changes (ResizeObserver and MutationObserver), never per frame. An anchor moved only by a CSS transform is picked up when its transition or animation ends.",
    "Without anchor the well wraps children. With anchor, the elements may be children of the component or sit on top of it as siblings.",
    "The canvas and its WebGL context exist only near the viewport and pause in hidden tabs.",
    "Without WebGL2, or on software rendering, a static SVG draws the same wells with marching squares, without noise or torn edges. Narrow screens get fewer, wider rings.",
  ],
};
