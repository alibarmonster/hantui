import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { ContourLogoReveal } from "@/components/ui/contour-logo-reveal/contour-logo-reveal";

<ContourLogoReveal
  mask="Orbiq"
  logo={<span className="text-5xl font-bold">Orbiq</span>}
  loop
  className="h-[28rem]"
/>`,
  a11y: [
    "The lines, the pixel edge and the fallback drawing are decorative (aria-hidden). The logo is real DOM on top, so give a graphic-only logo its own text alternative, for example a visually hidden name.",
    "The pointer hill and the dropped stone are extras that change nothing, so there is nothing to operate by keyboard.",
    "Under prefers-reduced-motion the map is still and at full size, or at the given progress.",
    "Announce real loading state next to the component, for example with a progressbar. The map size alone says nothing to a screen reader.",
  ],
  notes: [
    "One WebGL2 pass. The ground is seeded value noise with a few steep banks, plus a hill made from the logo's distance field, so lines follow its outline. The contour lines come from the shared contour.glsl helper.",
    "The distance field is made once at 256 × 256 from the mask (SVG path data or text) and again only when the mask or the logo's box changes. The mask is fitted into the logo's box, so keep its proportions close to the logo's.",
    "The canvas and its WebGL context exist only near the viewport. It pauses in hidden tabs and follows the pointer only when interactive is on.",
    "The reveal starts when a quarter of the map is in view and takes 1.6 s. progress takes over the size completely, and loop is then ignored.",
    "Without WebGL2, or on software rendering, a still SVG drawn with marching squares over the same ground is shown, with a simpler pixel edge.",
    "Narrow screens use wider line spacing at the same line width.",
  ],
};
