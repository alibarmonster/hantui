import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { ExplodedLayers } from "@/components/ui/exploded-layers/exploded-layers";

<ExplodedLayers
  layers={[
    {
      id: "skin",
      kind: "pads",
      label: "Skin",
      description: "A soft elastomer deck meets the contact load.",
      detail: "Twelve stepped tactile rings spread contact force across the active matrix.",
    },
    {
      id: "sensor",
      kind: "sensor",
      label: "Sensing sheet",
      description: "Resistance shifts across twelve cells as load moves.",
      detail: "Serpentine cells route through 45-degree bus traces into an eight-conductor ribbon.",
    },
    {
      id: "base",
      kind: "frame",
      label: "Base",
      description: "A rigid frame holds the stack in alignment.",
    },
  ]}
  title="Under the surface"
  caption="Exploded view"
/>`,
  a11y: [
    "Every layer is exposed as a native button inside a semantic list with aria-expanded and aria-controls linked to its expandable detail region; the isometric SVG drawing and leader overlay are aria-hidden.",
    "Pressing Escape while inspecting a layer returns the layer to the stack and moves focus back to its trigger button. Keyboard focus always takes precedence over pointer hover so resting cursors never hijack Tab navigation.",
    "On narrow viewports (below 576 px container width), the drawing stacks above the list and dotted leader lines switch to numbered markers matching numbered badges on each 44 px button below.",
    "A polite status region announces layer inspection changes once on open or close, never per frame.",
    "Under prefers-reduced-motion: reduce, view and scroll triggers stay pulled apart with zero entrance or scroll motion; hover dimming and flat inspection switch cleanly without swooping transforms or trace pulses.",
  ],
  notes: [
    "All five built-in isometric drawings (plate, pads, sensor, board, frame) and their top-down FLAT_PITCH inspection projections are built once in useMemo via iso-parts/layers and iso-line. Separation, hover slide-out, dimming, and flat inspection animate purely via SVG transform and opacity inside one sleeping requestAnimationFrame loop with zero per-frame React re-renders.",
    "Leader line paths are measured once per layout (on mount, after debounced ResizeObserver changes, and after document.fonts.ready / loadingdone) and sweep right-to-left from each marker toward its label using an SVG clip-path transform.",
    "The scroll trigger reads viewport progress through passive scroll listeners without hijacking scrolling, and resolves directly to pulled-apart progress on short preview pages where vertical scrolling is unavailable.",
    "Active sensor and board layers highlight their tagged copper and ribbon traces with a slow signal pulse (< 0.5 Hz) that pauses offscreen, in hidden tabs, and under reduced motion.",
    "Layers also accept a custom SVG render prop (ReactNode or render callback receiving mode, active, and resolved color tokens) alongside custom ink, body, and markerColor overrides.",
  ],
};
