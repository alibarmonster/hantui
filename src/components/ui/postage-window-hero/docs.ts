import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { PostageWindowHero, PostageStamp } from "@/components/ui/postage-window-hero/postage-window-hero";

<PostageWindowHero
  eyebrow={{ label: "Start a notebook", href: "/notebooks" }}
  title={
    <>
      Send yourself
      <br />
      somewhere.
    </>
  }
  scene="wing"
  serial="NB-4082"
  tagline="Field notes for the road."
  postmark={{ top: "NIMBRA POST", bottom: "AIR MAIL", date: "14 OCT 26" }}
/>

// Standalone stamps in a row
<div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
  <PostageStamp scene="wing" />
  <PostageStamp scene="terminal" rotation={2} />
  <PostageStamp scene="bloom" rotation={-4} />
</div>`,
  a11y: [
    "The headline renders as a real `h1` by default (configurable to `h2` or `h3` via `as`), and the eyebrow is a native anchor link with a 44 px minimum touch target.",
    "The stamp is a native button labelled \"Postmark the stamp\" (`aria-pressed`) positioned outside the perforation CSS mask so its visible focus outline is never clipped.",
    "Clicking or pressing Enter or Space stamps the postmark and announces it once in a polite `aria-live` region; dragging never triggers a postmark click.",
    "When `movable` is enabled, Arrow keys move the stamp inside its container in 20 px steps (40 px with Shift) while keeping it clamped within bounds.",
    "On touch screens, dragging requires a 150 ms hold so vertical page scrolling keeps working uninterrupted.",
    "Under `prefers-reduced-motion: reduce`, drift, parallax tilt, drag curl, flight motion and scroll expansion stop, the postmark appears without a thump or wipe, and scene changes crossfade.",
  ],
  notes: [
    "Each built-in scene (`wing`, `terminal`, `bloom`) draws six oversized vector depth layers that shift from 2 px (sky or checker ground) to 24 px (foreground clouds, wingtip or tokens) at full 10 deg tilt, while the corner glass emblem stays locked to the window pane.",
    "Perforations are cut with a single-path SVG CSS mask (9 notches horizontally, 10 vertically, tidy square corners) inside an unmasked wrapper with `filter: drop-shadow(...)` so the soft ground shadow follows every scallop without clipping.",
    "A single `requestAnimationFrame` loop per stamp drives tilt smoothing, seamless 420 px cloud loops, wing flex, passing jet and token motion; it pauses automatically when offscreen, when the tab is hidden, or when drift is off and tilt has settled.",
    "All SVG gradient, clip-path and text-path IDs are namespaced per instance with `useId()`, allowing multiple stamps on the same page without collisions.",
    "`expandOnScroll` ties the full-bleed scene reveal to native scroll via `useScroll` and GPU-composited `clip-path`, `transform` and `opacity` without hijacking scrolling. Pass `scrollContainer` when embedding inside a scrollable container.",
    "The hero uses its own fixed high-contrast dark palette (>= 4.5:1 text contrast) that holds up in both light and dark site themes.",
  ],
};
