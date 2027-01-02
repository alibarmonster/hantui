import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { LanyardBadge } from "@/components/ui/lanyard-badge/lanyard-badge";

<LanyardBadge
  name="Idris Okoye"
  role="Host"
  brand="Halvane"
  front="portrait"
  portrait="/people/idris-gray.webp"
  color="#a8431a"
  onFlippedChange={(flipped) => setShowingSchedule(flipped)}
/>`,
  a11y: [
    "The badge is a toggle button labelled \"Flip badge, <name>\". Enter or Space turns it over, and the arrow keys nudge it on its strap.",
    "Name, role and brand are real text. The side facing away is hidden from screen readers and can't be focused.",
    "Pulling needs a pointer and is only play: everything on both sides is reachable by flipping.",
    "On touch, an upward or downward swipe still scrolls the page. Dragging starts with a sideways move or after a 120 ms hold.",
    "Under reduced motion the badge hangs still, dragging is off and flipping is a crossfade.",
  ],
  notes: [
    "The strap is a Verlet rope of 8 points and the badge a heavier ninth, stepped at a fixed 120 Hz so it behaves the same on any screen. It stretches at most 6%. One animation loop writes the transforms and stops when the badge is at rest, offscreen or in a hidden tab.",
    "The strap and the metal are one WebGL2 canvas (src/lib/lanyard/rig.ts): a ribbon mesh with woven threads, and ray-marched hardware whose link passes through the card's slot. The card stays DOM, with a 4 px thick core and a glossy coat that reflects the same studio as it swings. Without hardware WebGL2 a drawn strap and hook take their place.",
    "A press that moves less than 6 px flips the card; anything longer is a drag. Quick pointer movement nearby adds a little wind.",
    "The portrait is turned into one-ink halftone once, on a canvas, at the screen's pixel ratio. Use a grayscale picture with a dark background and the head in the upper middle. A cross-origin image without CORS headers is shown tinted instead.",
    "Without an image the portrait front falls back to the dot pattern. Text on the card color is white, so pick a dark color.",
    "The blocks on the default back are decoration and can't be scanned. Pass your own code or schedule with the back prop.",
  ],
};
