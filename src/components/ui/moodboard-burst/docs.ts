import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { MoodboardBurst } from "@/components/ui/moodboard-burst/moodboard-burst";

<MoodboardBurst
  moods={[
    {
      id: "warm-static",
      title: "Warm Static",
      images: [
        { id: "a", src: "/images/a.webp", alt: "Coral gradient study", caption: "Coral bloom", width: 200, height: 260 },
        { id: "b", src: "/images/b.webp", alt: "Horizontal horizon plate", width: 260, height: 185 },
      ],
    },
  ]}
  defaultMoodId="warm-static"
/>`,
  a11y: [
    "The canvas is a labelled region with `aria-roledescription=\"moodboard\"`. A polite live region announces mood switches once when the next mood arrives.",
    "Images are native `<button>` elements inside a `<ul>` sorted clockwise from 12 o'clock, so Tab walks naturally around the title and pans each card into view when needed.",
    "Corner filter controls form a `role=\"radiogroup\"` with roving tabindex and Arrow, Home and End key navigation. Every interactive target is at least 40 px tall (44 px on coarse pointers).",
    "Opening an image displays an `aria-modal=\"true\"` dialog with a visible close button, marks the background stage `inert`, moves focus in, traps Tab inside, handles Escape and restores focus to the card that opened it.",
    "Under `prefers-reduced-motion: reduce`, idle floating, burst travel and pan momentum are disabled, and switching moods is a short crossfade with no animation loop running.",
  ],
  notes: [
    "Placement is fully seeded with `src/lib/random.ts` (matching server and first client frame) and relaxed iteratively so cards never overlap each other, the centered title (plus 24 px clear plus 4 px float cushion) or corner chrome at desktop and 360 px mobile widths. Narrow screens show up to 6 items arranged in upper and lower arcs.",
    "One rAF loop drives intro burst, retract/re-burst mood transitions, gentle ±4 px idle floating, drag repulsion, pan momentum, smooth Ctrl+wheel/pinch zoom (0.6×–2×) and live SVG line updates. No React state updates occur per frame. Hairlines compute exact ray-box edge intersections so every string terminates behind its card's nearest edge.",
    "The loop pauses when offscreen (IntersectionObserver), when the tab is hidden, when the lightbox dialog is open, and sleeps immediately under reduced motion. Container sizes are measured once per resize with ResizeObserver; resizing or passing a new inline `moods` array never replays the burst or drops dragged positions.",
    "One-finger touch scrolls the page natively (`touch-action: pan-y`); two fingers pan and pinch-zoom. Card drag on touch waits for a sideways swipe or 140 ms hold. Plain wheel scrolls the page; only Ctrl/Meta+wheel zooms through a non-passive listener.",
    "Default moods ship self-contained CSS and SVG study plates so `<MoodboardBurst />` renders finished with zero props and without external asset files.",
  ],
};
