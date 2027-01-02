import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { GhostFlightPanel } from "@/components/ui/ghost-flight-panel/ghost-flight-panel";

<GhostFlightPanel
  title="/Reading the air."
  description="Pylonix wind sensors map subtle ridge currents in real time, turning shifting crosswinds into a steady climb."
  readings={[
    { label: "GUST", value: "4.2 M/S" },
    { label: "DRIFT", value: "2°" },
    { label: "SAMPLE DATA", value: "" },
  ]}
/>`,
  a11y: [
    "The flight canvas uses role=\"img\" with a plain-language description, while the title, supporting text and monospace readings in the side panel are real DOM text with at least 7.5:1 contrast against the panel ground.",
    "A 44 px Pause/Play button lets users stop or resume the 12-second loop at any time and announces state changes once through a polite status region.",
    "When interactive is enabled, each visible dotted ghost exposes a keyboard-focusable button with a 48 px minimum hit target: Tab to inspect its beat time and wing angle, press Enter or Space to scrub, and press Escape to resume.",
    "Under prefers-reduced-motion the loop stops on a single calm composition showing the bird, three dotted ghosts, the sine curve and one formula.",
  ],
  notes: [
    "Built on src/lib/flight.ts (24-step articulated dove at tilt 0) and src/lib/dot-grid/ (shared round-dot canvas lattice), driven by one runCanvasLoop that pauses offscreen and in hidden tabs and caps DPR at 2.",
    "The dusk sky and four parallax mountain ridge layers are generated procedurally by scripts/generate-dusk-ridges.ts into public/studio/dusk/ as seamlessly tileable transparent WebP layers under 160 kB total, with an instant procedural canvas fallback before images decode.",
    "Each wing beat leaves a white dotted ghost that drifts leftward (at most 5 on wide stages, 3 on narrow stages) connected by a thin wing-tip sine curve. Soft wing blur sprites are pre-rendered once per step and cached per resize instead of applying per-frame CSS blur filters.",
    "Original kinematic formulas (or your own tags) render as crisp SVG text with a left-to-right clip write-in and are sampled onto the shared dot grid when they drift out and break apart into dots.",
    "Moving the pointer vertically over the stage steers the bird and trajectory curve by up to 40 px. Pass time and onTimeChange for controlled timeline scrubbing.",
  ],
};
