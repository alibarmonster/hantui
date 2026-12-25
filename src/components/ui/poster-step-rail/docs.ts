import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { PosterStepRail } from "@/components/ui/poster-step-rail/poster-step-rail";

<PosterStepRail
  title="Plans that explain themselves."
  posters={[
    { id: "a", caption: "Read less.", art: <MyDrawing />, background: "#f6ca92", accent: "#f49693", href: "/read" },
    { id: "b", caption: "Know more.", art: <MyOtherDrawing />, background: "#64a7da", accent: "#f8a5a2" },
  ]}
/>`,
  a11y: [
    "The section is a carousel; each poster is a labelled slide (\"2 of 3\"). Copies used for the loop are hidden from assistive tech and inert.",
    "On wide layouts only the leading poster's link is in the tab order; arrow to the others.",
    "Left and Right arrow keys step while focus is inside. Previous, next and pause buttons sit under the headline. Steps you make are announced politely; autoplay steps are not.",
    "Autoplay waits while the pointer is over the section, while focus is inside, during a drag, offscreen and in hidden tabs. It always finishes the step in flight.",
    "Under reduced motion there is no autoplay or pause button, and buttons, keys and drags switch instantly.",
  ],
  notes: [
    "One motion value holds the rail's progress and every poster's position is a function of it. Each poster starts 60 ms after the one ahead, which is what makes the gaps open mid-step and close on landing.",
    "Below 672 px of container width the headline sits on top and the rail is a native scroll-snap list showing about 1.2 posters, with no timer.",
    "`art` covers the whole poster: keep it in the upper 60%, fill with `var(--psr-bg)` or `var(--psr-accent)`, and mark the flat shape behind the figure with `data-poster-shape`.",
    "Dragging past an end wraps around. With one poster there is nothing to loop, so it stands alone without controls.",
  ],
};
