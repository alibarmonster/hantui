import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { PosterSet, ProtocolPoster } from "@/components/ui/protocol-poster-set/protocol-poster-set";

export function Example() {
  return <PosterSet />;
}

export function SingleExample() {
  return <ProtocolPoster id="ledger" />;
}`,
  a11y: [
    "Each poster is an <article> containing a real <h3> heading, bold subtitle and explanatory copy. Decorative SVG drawings and the scrambling hash and ledger rows carry aria-hidden.",
    "Inside PosterSet, each poster exposes a full-bleed <button> with an inset two-tone focus ring (bone outline plus dark inner frame) so focus stays clearly visible on all eight print colours and is never clipped by overflow.",
    "Activating a poster with click, Enter or Space opens a Radix dialog. ArrowLeft and ArrowRight step through the posters without losing focus, Tab stays inside, Escape closes, and focus returns to the poster you were reading or to the control that opened the view.",
    "All eight ground-and-ink pairings clear 4.5:1 contrast, including bone ink on darkened vermilion (#c63816, 5.05:1), off-white on cobalt (#2745c9, 7.12:1) and dark ink on sky (#7ad2eb, 9.88:1).",
    "Under prefers-reduced-motion, every poster renders its most telling still frame and reacts immediately if the OS preference changes. Widening and reading view transitions respect <MotionConfig reducedMotion=\"user\"> without relying on useReducedMotion() during SSR.",
  ],
  notes: [
    "One shared module-level requestAnimationFrame clock drives every visible playing poster. Offscreen posters unsubscribe via IntersectionObserver, hidden tabs stop the clock on visibilitychange and paused sets cancel the loop entirely for 0 fps at rest.",
    "Hovering or focusing a poster widens it to 1.6x while row neighbours narrow using Motion layout animations with spring.smooth from src/lib/motion.ts. Child text and SVG blocks carry layout=\"position\" so typography and circles avoid horizontal squash during the spring.",
    "Every loop is a pure function of normalized phase in [0, 1) driven through refs and direct attribute writes (no React state per frame). Hash rows update textContent at most 12 times per second during the avalanche beat.",
    "The wall responds to its own width. Below 760px it becomes a horizontal snap row of posters at 62% of its width and 1:3; above that, each row keeps a fixed height, so widening one poster never moves the page.",
    "Seeded hex rows and ledger addresses are generated deterministically via createRandom and formatted with truncateAddress from src/lib/web3/format.ts, so server HTML matches the first client frame.",
    "Static paper grain comes from paperGrain() in src/lib/paper-grain.ts overlaid with mix-blend-mode: soft-light. Display titles use --font-geist-pixel with a monospace fallback and explicit [text-wrap:initial] to override the global heading balance rule.",
  ],
};
