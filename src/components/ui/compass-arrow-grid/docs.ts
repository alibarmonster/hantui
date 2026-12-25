import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { CompassArrowGrid } from "@/components/ui/compass-arrow-grid/compass-arrow-grid";

<CompassArrowGrid
  columns={6}
  rows={7}
  target="auto"
  accent="#ff007a"
/>

// Interactive pointer or controlled mode:
<CompassArrowGrid
  target="pointer"
  onTargetChange={(cell) => console.log(cell)}
/>`,
  a11y: [
    "Decorative and `aria-hidden` by default when `onTargetChange` is omitted.",
    "When `onTargetChange` is provided, the grid upgrades to `role=\"grid\"` with `role=\"row\"` and `role=\"gridcell\"` buttons, roving `tabIndex`, visible focus rings, and a polite live region for user changes (autoplay ticks are never announced).",
    "Arrow keys, Home, and End move the active target cell; Enter or Space toggles a pin on the focused cell, and Escape releases a pin in auto or pointer mode.",
    "Under `prefers-reduced-motion: reduce`, auto jumps pause on a fixed seeded target and any pointer, click, or keyboard change snaps immediately without spring motion.",
  ],
  notes: [
    "Every non-target arrow always points toward the target cell (or continuous pointer position in pointer mode), while the active target cell fills with `accent` and points straight up.",
    "In `auto` mode, target jumps start each cell's spring at 35 ms per cell of Euclidean distance from the new target so the turn ripples outward like a wave. Turns always take the shortest signed angular path, including when the target changes mid-turn.",
    "One requestAnimationFrame loop writes `transform` and `opacity` directly for all arrows with zero per-frame React re-renders, and stops completely once settled, offscreen, or in a hidden tab.",
    "Above 200 cells (`columns * rows > 200`), rendering switches automatically to a single DPR-capped 2D canvas with batched paths and theme observation via `observeTheme`.",
    "Columns reduce automatically after mount on narrow containers so discs stay at least 36 px wide (40 px when interactive, 44 px on coarse touch pointers) without a hydration mismatch.",
  ],
};
