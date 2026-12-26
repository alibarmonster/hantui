import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { BannerShuffleStack } from "@/components/ui/banner-shuffle-stack/banner-shuffle-stack";

<BannerShuffleStack
  items={[
    { id: "lumivo", label: "Lumivo", href: "/lumivo", content: <LumivoBanner /> },
    { id: "corvane", label: "Corvane", href: "/corvane", content: <CorvaneBanner /> },
  ]}
  pace="calm"
/>`,
  a11y: [
    "The stack is a labelled carousel and only the front banner is reachable: the others are inert or hidden from assistive technology.",
    "Arrow keys turn it both ways and the Previous, Pause and Next buttons are always visible. Changes you make are announced once; automatic changes are not.",
    "Hover or keyboard focus lets the pending change happen and then holds the stack.",
    "It never changes more than twice a second, whether by timer, wheel, drag, keys or buttons.",
    "With reduced motion it does not play or grow, and the buttons swap the front banner with a short fade.",
  ],
  notes: [
    "Five fixed slots. Each banner moves to its slot with a CSS transform: 150 ms at trailer pace (every 600 ms), 420 ms at calm pace (every 2.8 s). The stacking order swaps halfway.",
    "Between changes the whole stack grows from 98.5% to 100% and jumps back at the next one.",
    "Drag up and down on the stack to turn it. The wheel turns it only after it has been clicked or focused, so scrolling past never traps the page; on touch, scroll the page from outside the stack. Click a peeking edge to bring that banner forward by the short way.",
    "It pauses offscreen and in hidden tabs. Banners are 3:1, or 16:9 below 36rem, and each is a size container so content can use cqi units.",
    "With more than five items the extra banners wait out of sight, and those far from the front are not mounted.",
  ],
};
