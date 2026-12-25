import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { CutoutBoilIcon, CutoutPoster } from "@/components/ui/cutout-boil-icons/cutout-boil-icons";

// Decorative, next to text
<CutoutBoilIcon icon="key" size={96} />

// Meaningful on its own
<CutoutBoilIcon icon="eye" label="Watching the run" />

// Still until the surrounding link or button is hovered or focused
<a href="/docs">
  <CutoutBoilIcon icon="compass" play="hover" /> Read the guide
</a>

<CutoutPoster icon="sun" title="It learns by morning." footer="Run · review · improve" />`,
  a11y: [
    "Without `label` the SVG is hidden from screen readers; with it, it is an image with that name.",
    "The icon is not focusable. With `play=\"hover\"`, put it inside a link or button so keyboard focus plays the story too.",
    "Under reduced motion each icon is one still pose: no story, no tremble, no timer. It reacts if the setting changes.",
    "Poster text is real text in solid colours over the grain. If you change `background` or `ink`, keep the contrast at 4.5:1.",
  ],
  notes: [
    "Eight icons: eye, key, gate, compass, sun, hand, leaf and moon. Each story lasts five to six seconds.",
    "Every icon on the page shares one eight-frames-a-second timer. It runs only while an icon that needs it is on screen and the tab is visible.",
    "Edges are filled polygons cut from seeded noise, with three variants that cycle without blending. `boil={0}` holds the edges still while the story goes on.",
    "Flying specks are left out when `size` is below 96.",
    "The default colours work on light and dark pages. The posters use cream and each ground's own accent.",
  ],
};
