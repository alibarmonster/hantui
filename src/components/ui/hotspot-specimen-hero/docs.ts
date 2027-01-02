import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { HotspotSpecimenHero } from "@/components/ui/hotspot-specimen-hero/hotspot-specimen-hero";

<HotspotSpecimenHero
  subject="moth"
  title={"Small things show\\nin good light."}
  description="Give it an address and it looks up close."
  input={{
    label: "Site address to inspect",
    placeholder: "https://tessaly.example.com",
    action: "Inspect site",
    onSubmit: (url) => runAudit(url),
  }}
/>`,
  a11y: [
    "The specimen canvas carries an explicit role=\"img\" and descriptive aria-label matching the active subject.",
    "Hotspot lenses are real buttons inside a labelled list with at least 44 px touch targets, visible focus rings, and aria-expanded state. Activating or focusing a hotspot opens its detail card; Escape or clicking outside dismisses it.",
    "The lower-right inspection input uses a visible <label> bound via htmlFor, and a polite status live region announces inspection sweeps once per transition.",
    "Text and control contrast automatically adapt to the resolved luminance of ground so both dark and light stages remain above 4.5:1.",
    "Under prefers-reduced-motion, the wings remain still, all lenses appear immediately without wiping, and labels render in full without typing.",
  ],
  notes: [
    "Built on src/lib/render-modes.ts (printMode) and src/lib/glyph/canvas-loop.ts (runCanvasLoop) with one 2D canvas, DPR capped at 2, and automatic pausing offscreen and in hidden tabs.",
    "The two halves of the specimen rotate around the body spine by +/-6 degrees with perspective over a 7 s cycle while dots remain locked to the fixed cell grid (4 px default). Only rows whose cell state or pointer ring changed are redrawn each frame.",
    "Lenses switch on 500 ms apart by wiping diagonally from the top-left corner while their labels type in. Hovering or focusing a lens expands it by 12% and magnifies its sampled print content by 1.6x.",
    "Moving a fine pointer over the specimen reveals a free fourth circular magnifier lens framed by a hairline ring (disable with pointerLens={false}).",
    "Setting state=\"loading\" (or returning a Promise from input.onSubmit) sweeps the lenses smoothly across the specimen until the next hotspot set settles. Below 640 px container width, the specimen crops to one wing and the body with two lenses and a full-width input.",
  ],
};
