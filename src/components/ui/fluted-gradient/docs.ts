import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { FlutedBands, FlutedGradient } from "@/components/ui/fluted-gradient/fluted-gradient";

<FlutedGradient scene="beam" ribWidth={12} split={2} className="min-h-96 rounded-2xl">
  <div className="relative z-10 p-8">
    <h2 className="text-3xl font-semibold text-white">Light, cut into intervals.</h2>
  </div>
</FlutedGradient>

<FlutedBands className="rounded-2xl" />`,
  a11y: [
    "The WebGL canvas and CSS fallback layers are decorative (aria-hidden); all headlines, labels and controls render as real DOM above them.",
    "Place text on a flat band (ribbed: false) or behind a solid/opaque backing so foreground copy meets at least 4.5:1 contrast.",
    "Under prefers-reduced-motion, the shader draws a single still frame with ribs at full strength and no drift or pointer tracking.",
  ],
  notes: [
    "Single-pass WebGL2 fragment shader built on useShaderCanvas. Each vertical (or angled) rib refracts the underlying procedural scene (wave, sun, beam or mesh) through a cylindrical lens curve, turning diagonal contours into saw-tooth slices with thin specular highlights, dark grooves, optional 0–3 px chromatic dispersion and fine static film grain.",
    "Rib width clamps automatically to the container span so there are never fewer than 14 ribs at any viewport width.",
    "On first view with reveal enabled, ribs grow smoothly from flat glass to full strength over 800 ms. With interactive enabled, the pointer shifts the scene's light source with a soft ~300 ms lag while the ribs themselves remain stationary.",
    "FlutedBands renders up to 8 plain or ribbed bands of arbitrary responsive heights inside one shared WebGL2 context, syncing band boundaries via ResizeObserver. Without WebGL2 (or on software rendering), layered CSS gradients with repeating linear ribs provide an automatic fallback.",
  ],
};
