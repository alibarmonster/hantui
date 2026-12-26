import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { EngravedHero } from "@/components/ui/engraved-hero/engraved-hero";

<EngravedHero
  scene="terrain"
  nav={{ brand: "Nimbra", links: [{ label: "Docs", href: "/docs" }] }}
  title="Know the weather a ridge ahead"
  description="A forecast for every slope you work on."
  actions={[{ label: "Place a station", href: "/start" }]}
/>`,
  a11y: [
    "The navigation, headline, text and buttons are real, server-rendered HTML. The headline is an h1 unless you set as.",
    "The drawing is aria-hidden. Pass drawingLabel to announce it as an image.",
    "On narrow screens the links sit behind a native menu button that Escape closes, returning focus to it.",
    "A soft page-colored fade sits behind the words so they stay readable where lines come close. Check contrast again if you set a pale accent or your own drawing.",
    "Under prefers-reduced-motion the finished drawing appears, with no draw-in, pulse or pointer shift.",
  ],
  notes: [
    "Scenes: footbridge and lighthouse (side), paper-mill and terrain (ground), greenhouse (frame) and cranes (reach). layout overrides the natural one: reach shows a single scene twice, the second mirrored, and other layouts keep the two crane arms side by side.",
    "Each scene is its own module of about 170 kB, loaded only when the hero is near the screen. The box is reserved first, so nothing shifts, and if loading fails the page stays clean.",
    "The draw-in takes 1.6 s: outlines, detail, hatching from far to near, then the accent. It moves ten clipped layers instead of thousands of strokes. Afterwards a pulse runs along the longest accent lines every 4 s and when the first button is hovered or focused.",
    "Layouts follow the hero's own width. Below 48rem (64rem for frame and reach) the words come first and the drawing is cropped below them; the crane arms sit above and below.",
    "In dark themes the ink turns pale, the accent lightens and the hatching dims, all through CSS.",
  ],
};
