import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { ScanlineHarborHero } from "@/components/ui/scanline-harbor-hero/scanline-harbor-hero";

<ScanlineHarborHero
  item={{ id: "318", label: "Box 318, green tea", note: "Twelve tins, packed for the corner shop." }}
  stage={stage}
  onStageChange={setStage}
  onFind={(query) => lookUp(query)}
/>`,
  a11y: [
    "The harbor, the water tiles and the leader line are decorative and aria-hidden. The box, its stage and its note are real text in a polite status line and on the label.",
    "The stages are an ordered list of buttons and the current one has aria-current. Picking one moves the box there.",
    "\"Find a box\" is a labelled search form. A number that is not in the port is answered in words.",
    "Counting a stack on hover is an extra for pointer users; nothing depends on it.",
    "Under prefers-reduced-motion there is no drawing-in, swell, bobbing or ripple, and the box stands at its stage without a crane trip.",
  ],
  notes: [
    "Everything is drawn with horizontal strokes on rows 3 px apart; how thick and how broken a stroke is gives the shade.",
    "When the stage changes, the crane lifts the box, carries it with a slight swing and sets it down. A new stage during a trip is taken up from wherever the crane is.",
    "Stacked boxes are numbered from 301, skipping the tracked number. Searching for one slides the view and gives that box the highlight.",
    "Still scenery is painted once to a hidden canvas. Moving frames run at about 30 a second, water alone at 9, and the loop stops offscreen and in hidden tabs.",
    "Below 600 px wide there is one crane, one stack and the ship, and the label sits under the scene.",
    "Add data-harbor-bob to one inline-block word in title to make it bob.",
    "The hero keeps its own colors in light and dark themes. Pick ink and highlight at 4.5:1 or better against paper.",
  ],
};
