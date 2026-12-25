import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { SkeletonConfirmCard, TaskReel } from "@/components/ui/skeleton-confirm-card/skeleton-confirm-card";

export function Example() {
  return (
    <SkeletonConfirmCard
      onAction={() => fetch("/api/book", { method: "POST" })}
      action={{ idle: "Book table", working: "Scheduling", done: "Scheduled", error: "Try again" }}
      lines={["Your table for four is set at Harbor Room, Pier 9.", "See the route"]}
      meta="14 Mar, 7:30 PM"
    />
  );
}`,
  a11y: [
    "The action button sets aria-busy and aria-disabled (never native disabled) while working, so keyboard focus stays on the button through every state.",
    "A polite role=\"status\" live region announces transitions once per state change instead of updating on every frame.",
    "Rolling character animations render aria-hidden visual letters paired with a single screen-reader label string.",
    "Hidden measuring text stays inert and aria-hidden until the card reaches done, so links are never tabbable while concealed.",
    "The three decorative window dots, skeleton bars, shimmer sweeps, and soft background arcs are aria-hidden.",
    "TaskReel supports ArrowLeft, ArrowRight, Home, and End navigation, exposes tablist dots and previous/next buttons with 40px hit areas, and makes peeking neighbors selectable without nesting interactive buttons.",
    "Under prefers-reduced-motion, blurs, bounces, and character rolls fall back to quiet crossfades while progress and interactions remain intact.",
  ],
  notes: [
    "Skeleton bars are measured directly from the rendered DOM lines via Range.getClientRects(), merged per visual line, and scaled back into unscaled local coordinates so bars stay aligned even while TaskReel scales the card.",
    "Measurements re-run via ResizeObserver (rAF-debounced) and after document.fonts.ready resolves.",
    "On done, each skeleton bar fades into the matching visual line clipped band by band, blurred first then sharp, 90 ms apart.",
    "Without a progress prop, a MotionValue eases smoothly toward 90% while working and completes to 100% on done with zero React re-renders per frame.",
    "Async promise runs are tracked with a run counter so late resolutions from older runs and unmounted components never overwrite newer state.",
    "Palette tones (olive, blue, lilac) and button track/fill colors are tuned to maintain at least 4.5:1 text contrast on both base surfaces and soft arcs.",
  ],
};
