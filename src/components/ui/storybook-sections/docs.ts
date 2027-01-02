import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import {
  PlaneFooter,
  QuoteRow,
  SceneBanner,
  ScenePlans,
  SceneSplit,
  StorybookSections,
} from "@/components/ui/storybook-sections/storybook-sections";

// The whole page, with any block replaced or left out.
<StorybookSections footer={{ brand: "Fernwick" }} story={false} />

// Or block by block.
<SceneSplit layout="beside" title="Your garden, bed by bed" />
<SceneBanner scene="forest" quote="We sowed one narrow bed in March." cite="Mara Lin" />
<QuoteRow items={quotes} label="Notes from gardeners" />
<ScenePlans plans={plans} scenes={["meadow", "flowers"]} onSelect={choose} />
<PlaneFooter brand="Fernwick" columns={columns} legal="Sample data." />`,
  a11y: [
    "Scenes are decorative by default because the text beside them says what matters. Pass alt on a split card or the banner to have the picture announced.",
    "QuoteRow is a labelled list. It scrolls with touch, mouse drag, the arrow keys when focused, and two 44 px Previous and Next buttons that report when an end is reached.",
    "Quote cards pair white text with plum, brick and lagoon, and dark text with marigold, all above 4.5:1. The banner and footer put a dark wash behind their white text.",
    "Plan sheets are plain white with dark text in both themes, and lift on keyboard focus as well as hover.",
    "The plane, its trail, the small walker and the hover events are aria-hidden. Footer links sit in a navigation landmark with 40 px hit areas, 44 px on touch.",
    "Under prefers-reduced-motion the scenes hold still, sheets do not lift and the plane stands at the end of its trail.",
  ],
  notes: [
    "Scenes come from the painted layers in public/studio/meadow/. Near layers drift up to 8 px with scroll through CSS variables, and the banner's two tree layers part by 30 px. Nothing re-renders per frame.",
    "Each scene has one small hover or press event: birds, a sail boat, butterflies, a light in a window, shore lamps or a rowing boat.",
    "The footer measures the brand, tagline and columns to route the plane, then flies it once each time the footer comes into view. The double trail is revealed with clip-path and fades over 6 s once the plane has gone. It is rebuilt when the footer resizes.",
    "ScenePlans takes the shared Plan type. A billing toggle appears only when a plan has a price per period.",
    "The blocks size themselves with container queries, so they work in a narrow column. The quote row always leaves the next card cut by the edge on phones.",
    "All names, plans and prices in the defaults are sample data for a made-up garden planner.",
  ],
};
