import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { PixelTrailSwipe } from "@/components/ui/pixel-trail-swipe/pixel-trail-swipe";

<PixelTrailSwipe
  label="Swipe to send"
  confirmedLabel="Sent"
  errorLabel="Not sent. Swipe again"
  trail="streak"
  onConfirm={async () => {
    await send();
  }}
  resetAfter={6000}
/>`,
  a11y: [
    "The handle is a button named after the whole action. Hold Enter or Space for 600 ms and the handle travels by itself; let go early, press Escape or tab away to cancel.",
    "A click with no pointer and no key, as screen readers send it, runs the same travel without holding.",
    "Working, confirmed and failed states are announced once. While busy the button keeps focus and is marked aria-disabled.",
    "The pixels are decorative and aria-hidden. Labels are real text: white on near black once confirmed, and the pixels stay clear of it.",
    "Only the handle starts a drag, with touch-action pan-y, so the page still scrolls under the track.",
    "Under prefers-reduced-motion the trail is one flat color, and the confirmed and reset states appear at once.",
  ],
  notes: [
    "One small canvas with 8 px cells sits under the handle. Only cells that changed are repainted, and the loop sleeps when nothing moves, offscreen and in hidden tabs.",
    "Release past 92% to confirm; earlier, the handle springs back and pulls the pixels in behind it. A fast swipe leaves the pixels up to three columns behind.",
    "When onConfirm returns a promise the black field flows as a loader until it settles. A rejection turns the handle back and shows errorLabel.",
    "The track is 76 px high from 384 px of width and 56 px below that. The pattern is seeded from the label.",
  ],
};
