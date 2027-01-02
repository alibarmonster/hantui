import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { KeycapCTA, KeycapWord } from "@/components/ui/keycap-cta/keycap-cta";

// Isometric keyboard corner with inline KeycapWord tile
<KeycapCTA
  scene="board"
  title={
    <>
      <span className="text-muted-foreground">
        Good notes
        <KeycapWord />
        need
      </span>
      <br />
      <span className="text-muted-foreground">a </span>
      <span className="text-foreground">quiet key.</span>
    </>
  }
  keyLabel="Quiet"
  action={{ label: "Start writing", href: "/signup" }}
/>

// Single dark key under a swinging hanging lamp
<KeycapCTA
  scene="lamp"
  keyLabel="Tonight"
  action={{ label: "Finish it tonight", onClick: handleStart }}
/>`,
  a11y: [
    "Both isometric SVG scenes are decorative and marked aria-hidden; the primary action is a real button or link beside the headline with a 44 px minimum hit area and visible focus ring.",
    "Global keyboard listening stops automatically whenever focus is inside an input, textarea, select, or contentEditable element, stops when listenKeys is false, and never calls preventDefault.",
    "Pressing Enter depresses the highlighted action key only when focus is inside the CTA.",
    "Under prefers-reduced-motion, keys swap surface tone instead of moving vertically, wandering cursors stay still, and the hanging lamp remains vertical while still brightening on hover or focus.",
  ],
  notes: [
    "Built on src/lib/iso-solid.ts using solidKeycap, solidSlab, isoShadow, and isoFaceTransform via src/lib/keycaps/scene.ts.",
    "Physical key presses and clicks depress matching keycaps 4 px in 60 ms and release with a crisp damped spring bounce inside a single rAF loop with zero React re-renders per frame.",
    "In board, up to three named cursors wander across keys on seeded paths and pause automatically whenever the user's pointer comes within 80 px.",
    "In lamp, pointer movement swings the hanging dome lamp on its cord, turning the two static light gradients (volumetric cone and floor pool) while shifting the keycap's cast shadow in the opposite direction. Hovering or focusing the key or CTA ramps lamp brightness from 60% to 100%.",
    "Containers narrower than 640 px crop the board viewBox to 12 tappable keys below the headline and hide wandering cursors.",
    "Loops pause offscreen via IntersectionObserver, pause in hidden tabs, and sleep when settled.",
  ],
};
