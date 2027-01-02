import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { FacetMorph } from "@/components/ui/facet-morph/facet-morph";

<FacetMorph defaultShape="hare" className="max-w-md rounded-xl" />

// Controlled shape driven by external state, without circular text rings.
<FacetMorph
  shape="boat"
  autoplay={false}
  rings={[]}
  onShapeChange={(next) => setShape(next)}
/>`,
  a11y: [
    "When interactive is true, the stage uses role='group' with focusable keyboard stepping (Left, Right, Up, Down, Home, End) and 44 px previous and next buttons.",
    "When interactive is false, the stage renders as role='img' with an accessible label naming the active shape.",
    "Explicit user shape steps are announced once through a polite live region; automatic cycling does not interrupt screen readers.",
    "All annotation tags (shape name and hex measurement codes) are real DOM text rendered at high contrast (#09090b on #f5f5f3) and positioned with GPU transforms.",
    "Under prefers-reduced-motion, the solid rests in a still three-quarter view and swaps shapes with a brief opacity fade while keeping drag and keyboard controls active.",
  ],
  notes: [
    "All six folded-paper solids (hare, whale, balloon, bear, boat, crane) own independent multi-part 3D triangle lists with an equal count of 64 faces; pairwise morphs precompute a nearest-position bijection in the flat edge-on pose (t = 0.5) so triangles glide smoothly into the next silhouette.",
    "Rendering uses a single 2D canvas driven by the shared canvas loop: offscreen and hidden-tab pausing, DPR capped at 2, back-face culling, 4-tone flat directional shading, and zero per-frame React state updates.",
    "Hatched overlap patches clip to the lagging annotation boxes and fill the projected solid silhouette with a 45-degree diagonal pattern, so hatching appears only where a box intersects the body.",
    "Mid-morph interruptions capture a vertex snapshot so rapid arrow presses or controlled prop updates never snap or jump.",
    "Below 400 px container width, the circular text rings hide automatically and the annotation overlay trims from four boxes to two.",
  ],
};
