import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { FacadeLightHero } from "@/components/ui/facade-light-hero/facade-light-hero";

<FacadeLightHero
  time="dusk"
  eyebrow={{ label: "Visit the archive", href: "/archive" }}
  title="Everything we kept, open to everyone."
  tagline="A public archive."
/>

// A still sun from the upper right, over the glass dome
<FacadeLightHero scene="dome" light={{ x: 0.7, y: 0.6 }} followPointer={false} />`,
  a11y: [
    "The headline is a real heading (`h1` by default, set `as` to change it) and the link above it is a native anchor with a 44 px target.",
    "The drawing is decorative and hidden from assistive technology. The one control on it, the emblem, is a native button with a visible focus ring.",
    "Focusing the link opens the doors, so keyboard users get what hovering gives.",
    "Phones can scroll freely over the hero: the light only reads the scroll position.",
    "Under `prefers-reduced-motion` the sun stays fixed in the upper left (or at `light`), the doors and the night lights switch without movement, and the visitor in the dome scene stands still beside its coin.",
  ],
  notes: [
    "Inline SVG with no filters. Every shadow is a path computed from one light value inside one requestAnimationFrame loop, which stops offscreen and in hidden tabs and sleeps once a fixed or pointed sun settles.",
    "With no `light` and nobody pointing, the sun sweeps the sky once every 40 seconds. At a low sun the shadows stretch and the hall turns warmer.",
    "Narrow heroes crop the drawing to its middle rather than shrinking it.",
    "The hero takes its colors from `time`, in light and dark themes alike. Override any of them with `palette`.",
  ],
};
