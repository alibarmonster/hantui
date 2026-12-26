import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { GlassArcHero, GlassArcPill } from "@/components/ui/glass-arc-hero/glass-arc-hero";

<GlassArcHero
  title={
    <>
      Every review, <GlassArcPill /> read with <em className="font-serif italic">care.</em>
    </>
  }
  stats={[{ value: 128, label: "guests asked for later breakfast", note: "Sample data" }]}
/>`,
  a11y: [
    "The pill in the headline and all the art are aria-hidden, so the sentence reads normally.",
    "The card never announces when it turns. It waits while hovered or focused, each number has its own button, and one button pauses the card and the domes.",
    "The counted number is decorative; screen readers get the final value.",
    "The card and the small pill have near-white backgrounds, so their dark text stays above 4.5:1 on any art color.",
    "Under prefers-reduced-motion the domes are a single still frame, the card does not rotate and numbers show their final value.",
  ],
  notes: [
    "One WebGL2 shader draws six circles with a white rim, a small pink and green color split and a glow inside, through useShaderCanvas. It pauses offscreen and in hidden tabs.",
    "The headline pill copies a crop of the panel's canvas right after each frame, so there is only one WebGL context. When the panel is offscreen the pill holds its last picture.",
    "Without WebGL, or on software rendering, an SVG of the same circles stands in.",
    "The geometry and timing live in @/lib/glass-arc/arcs as pure functions; level changes the spread and eases over.",
    "The layout follows its container: the panel is 4:5 with the card along the bottom when narrow, and wide with the card at the right otherwise.",
  ],
};
