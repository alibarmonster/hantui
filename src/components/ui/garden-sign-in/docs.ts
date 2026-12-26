import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { GardenSignIn } from "@/components/ui/garden-sign-in/garden-sign-in";

<GardenSignIn
  scene="daily"
  date={today} // "2026-03-19", passed from the server
  onContinue={() => signInWithBrowser()} // a promise moves it to success or error
/>`,
  a11y: [
    "The headline is the page's h1 and the button comes first in the tab order. It keeps focus through every state, and leaving the waiting state from Cancel returns focus to it.",
    "Waiting, success and error are written in a status line that is announced once per change. The error line says what happened.",
    "The garden is decorative (aria-hidden). Signing in never needs a pointer, a drag or sound.",
    "Sound is off until someone turns it on with the Sound switch, which only appears in scenes that chime.",
    "Under prefers-reduced-motion each scene is a finished still picture, with no sound.",
    "Each scene sets its own ground, text and button colors for contrast. Check them again if you override them.",
  ],
  notes: [
    "Eight scenes: welcome, bouquet, rain, path, seed, branch, bell and hare. Each is its own module, loaded only when shown; if it fails to load, the flat color and the sign-in still work.",
    "Every petal, leaf and stem is a crayon picture drawn once in idle time, then only moved and turned on one canvas. The loop sleeps when nothing moves, offscreen and in hidden tabs.",
    "scene=\"daily\" reads the date prop and scene=\"random\" reads seed. Neither reads the clock, so server and browser agree.",
    "The component is only the shell and never handles passwords. Pass onContinue, or children for your own form.",
    "It fills the screen by default (h-svh, at least 36rem). Below 40rem wide the words and button sit at the bottom, within thumb reach.",
  ],
};
