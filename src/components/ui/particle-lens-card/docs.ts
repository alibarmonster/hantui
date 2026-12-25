import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { ParticleLensCard } from "@/components/ui/particle-lens-card/particle-lens-card";

<ParticleLensCard />

<ParticleLensCard
  variant="field"
  title="Route planner"
  tag="export_run"
  statement="Active scheduling"
  log={[
    { text: "{ Opening route table… }", role: "step" },
    { text: "{ Checkpoints aligned. }", role: "ok" },
  ]}
/>`,
  a11y: [
    "Both the WebGL2 particle canvas and the 2D fallback canvas (as well as the `field` halftone canvas) are marked `aria-hidden=\"true\"`. Every title, statement, description, log line and action stays in real DOM.",
    "The monospace log is rendered as an ordered list (`<ol>`) and is not a live region by default so passive typing never interrupts screen readers. Set `live` to turn on polite announcements (`aria-live=\"polite\"`).",
    "All four log role colors (`info`, `step`, `ok`, `link`) clear 6.1:1 contrast on the card's log surface in both light and dark themes, well above WCAG AA 4.5:1.",
    "Action links and buttons keep a 40 px minimum hit area (44 px on coarse touch pointers) with an unclipped `focus-visible` ring.",
    "Under `prefers-reduced-motion: reduce`, the particle sphere holds a still frame, the halftone field stays static and the full log is shown immediately.",
  ],
  notes: [
    "Powered by `usePointsCanvas` (`@/lib/webgl/use-points-canvas`) and base unit-sphere coordinates from `fibonacciSphere` (`@/lib/dot-sphere`). Static per-vertex attributes are uploaded once per seed and every fold, polar cone, equatorial silk thread and hover magnification lens runs purely in the GLSL vertex shader with zero per-frame buffer uploads.",
    "Renders 20,000 particles on desktop hardware GPUs and automatically caps at 8,000 points on phones and software WebGL renderers (`isSoftwareRenderer`). Grain size and opacity compensate smoothly across point counts.",
    "When WebGL2 is unavailable or the context is lost, the plate renders a matching 4,000-point 2D canvas still computed from the same seeded fold equations.",
    "In `tone=\"auto\"` mode, the lens cycles between plum (light grey plate, fine grain), indigo and bright blue (crisp white plate, coarser grain) every 2.6 s with a 200 ms crossfade. Dark theme automatically pairs deep dark-field plates with luminous ink.",
    "Runs at most one `requestAnimationFrame` loop per canvas, sleeping when paused, offscreen, in a hidden tab or under reduced motion. Changing `tone`, `seed`, `level` or theme still redraws immediately while asleep. Inline `log` arrays and container resizes never restart the animation or typed log.",
  ],
};
