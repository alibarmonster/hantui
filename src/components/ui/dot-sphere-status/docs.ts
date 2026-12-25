import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { DotSphereStatus } from "@/components/ui/dot-sphere-status/dot-sphere-status";

<DotSphereStatus form="moon" state="thinking" size={160} />

<DotSphereStatus form="ripple" state="searching" level={0.6} showLabel={false} />

<DotSphereStatus form="drape" state="error" labels={{ error: "Connection lost" }} />`,
  a11y: [
    "A single polite status live region (`role=\"status\"`) announces each state change once. When `showLabel` is false, the state text stays available to screen readers via `sr-only`.",
    "The visual blur-swapping label is `aria-hidden` so entering and exiting text are never announced twice. The canvas is decorative (`aria-hidden=\"true\"`).",
    "The `error` state pairs red coloring with explicit text (the error label), a horizontal shake once on entry, and a distinct fractured/dimmed geometry cue so it does not rely on color alone.",
    "Under `prefers-reduced-motion: reduce`, the animation loop stops completely, each state renders a distinct still pose, and state changes crossfade briefly on the compositor.",
  ],
  notes: [
    "Built on one 2D canvas per sphere using `fibonacciSphere`, `rotate`, and `project` from `@/lib/dot-sphere`. All point arrays, rotated buffers, projection output, and 8-bucket brightness linked lists are pre-allocated typed arrays with zero per-frame allocations.",
    "Uses 1,800 dots at regular sizes (48 px and above) and 200 dots below 48 px, batched into 8 discrete alpha fill calls per frame. DPR is capped at 2.",
    "All state parameters are blended by critically damped springs (~600 ms for state weights, ~300 ms for the error color mix) so rapid state changes stay continuous with no cuts. Prop changes flow through refs without restarting the loop.",
    "The `done` and `error` states settle to complete rest and stop calling `requestAnimationFrame`. The loop also pauses when offscreen, when the tab is hidden, and when `paused` is true. Theme switches re-resolve CSS variables and redraw immediately even while sleeping.",
  ],
};
