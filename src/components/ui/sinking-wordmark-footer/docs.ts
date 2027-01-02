import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { SinkingWordmarkFooter } from "@/components/ui/sinking-wordmark-footer/sinking-wordmark-footer";

// Put it last on the page: the word rises over the final 300 px of scroll.
<SinkingWordmarkFooter
  ending="hills"
  wordmark="Driftwell"
  description="A calm place for plans, notes and the work that follows them."
  columns={[{ title: "Product", links: [{ label: "Pricing", href: "/pricing" }] }]}
  social={[{ label: "Newsletter", href: "/newsletter" }]}
  colors={{ accent: "#3f8f5a" }}
/>`,
  a11y: [
    "A real footer with one navigation landmark named Footer; column titles are headings.",
    "The giant word is hidden from screen readers. The brand link carries the name, and the button over the word is labelled Back to top.",
    "Links, icons and the button are keyboard reachable with a visible focus ring, and reach 44 px on touch.",
    "Scrolling is only read, never changed, until the button is pressed.",
    "Under prefers-reduced-motion the word stands at its final height, clouds and grass are still, the torch light rests until a pointer moves it, and Back to top jumps without smooth scrolling.",
  ],
  notes: [
    "The word is SVG text fitted to the width, one element per letter, measured again with the loaded font. Long words shrink and short ones stop growing at a fixed size.",
    "The rise is tied to how far the bottom of the footer still is from view, so it also ends fully risen on a short page or inside a box that hardly scrolls. Letters follow each other by 20 px of scroll.",
    "hills is drawn in code: sky, clouds, three ridges, grass hatching and a static grain. The grass and clouds move as whole layers with the Web Animations API and pause offscreen. It adds about 130 kB of server markup.",
    "fog stacks four copies with fixed blur and masks, so no blur radius is animated.",
    "The hill colors follow color-scheme with light-dark(), so a dark theme that sets color-scheme gets a dusk sky. torch and ground are mixed from the theme tokens.",
    "colors replaces any of background, text, word and accent. Pass background and text together and check their contrast.",
  ],
};
