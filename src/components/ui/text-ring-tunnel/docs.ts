import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { TextRingTunnel } from "@/components/ui/text-ring-tunnel/text-ring-tunnel";

<TextRingTunnel
  phrases={[
    { text: "Open from 9", group: "opening", color: "#f2d45c" },
    { text: "Open from 10", group: "opening" },
    { text: "See FAQ" },
  ]}
  drops={[{ text: "Open from 9", color: "#f2d45c" }]}
  caption="Ask five pages when the shop opens. Get five answers."
/>`,
  a11y: [
    "The tunnel is decorative (aria-hidden). Every distinct phrase is also listed once for screen readers, and the caption is real text.",
    "Hovering or tapping a phrase is an extra visual cue only: it shows nothing that the list does not already say, so there are no focus stops inside the rings.",
    "The motion runs on a loop. Wire `paused` to a visible control, as the demo does, so people can stop it.",
    "Under prefers-reduced-motion the rings are still, no pills fall and the pointer does not move the view.",
    "Touch never blocks page scrolling; a tap lights a claim and a tap elsewhere clears it.",
  ],
  notes: [
    "Each ring is SVG text on a circle, 0.72 times the size of the ring outside it, at most 8 rings and 160 phrases. Narrow screens show 5 rings and let the outer ones leave the frame.",
    "One round is 12 seconds at speed 1: brushed rings, pills falling and piling up, the pills spinning away, the text arriving from the outside in, then fading out. With an empty `drops` list the text never leaves.",
    "The brushed rings are painted once on a canvas per size and theme. One loop drives everything and stops offscreen, in hidden tabs, when paused and while a phrase is held still.",
    "Geometry and timing are pure functions in src/lib/text-ring/tunnel.ts.",
  ],
};
