import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { PrismDotCards, PrismDots } from "@/components/ui/prism-dot-cards/prism-dot-cards";

<PrismDotCards
  items={[
    { id: "lighter", title: "Runs lighter", description: "The same answers on less hardware.", shape: "wing", href: "/speed" },
  ]}
/>

// One form in any box.
<PrismDots shape="knot" className="h-96" />`,
  a11y: [
    "The dotted forms are decorative and aria-hidden. Titles and descriptions are real text on a fade of the card color.",
    "A card is an article, or a single link when href is set, with a focus ring around the whole card. Keyboard focus sends the colored zone once along the form.",
    "Touch is followed through passive listeners, so the page still scrolls. On touch screens the zone also crosses a card once as it reaches the middle of the screen.",
    "Under prefers-reduced-motion the forms do not turn, and hovering or focusing colors the zone without flicker, trail or movement.",
  ],
  notes: [
    "Shapes: wing, horizon, arch, rings, knot and fern. Each is a small 3D surface printed on a diagonal lattice; light and distance set each dot's grey, dim places keep fewer dots and a few strays fray the edge.",
    "Each card has one 2D canvas with at most 1,800 dots. The resting picture is kept in a hidden layer and only the dots in the zone are drawn again.",
    "All cards share one frame loop and one pointer. The zone trails the pointer by 120 ms, each dot lasts 300 to 900 ms after it, and the loop stops when no dot is lit.",
    "The slow 20 s sway moves the finished canvas, so it never redraws the dots. It pauses offscreen and in hidden tabs.",
    "Cards keep their own colors on light and dark pages. Use tone to pick black or paper. radius is the reach of the colored zone, not the corner rounding.",
    "columns is the most cards in one row, from 1 to 4. Narrower places get one or two.",
  ],
};
