import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { MeltPriceRange } from "@/components/ui/melt-price-range/melt-price-range";

<MeltPriceRange
  label="Price per night"
  min={20}
  max={300}
  step={5}
  bins={[3, 8, 15, 27, 39, 58, 66, 61, 52, 38, 23, 12]}
  unit="cabins"
  defaultValue={[70, 190]}
  onValueCommit={([low, high]) => search({ low, high })}
/>

// Without a histogram.
<MeltPriceRange label="Travel time" min={15} max={360} step={15} minRange={30} bins={[]} />`,
  a11y: [
    "Each handle is a role=\"slider\" with aria-valuetext from formatValue, and limits that follow the other handle.",
    "Arrows move by a step, Page Up and Page Down by about a tenth, and Home and End go to the handle's own limits. Arrows pushed against the other handle move both.",
    "When the handles melt into one pill, both are still reached with Tab and each shows its own focus ring.",
    "The count is announced when a change is finished, not while dragging.",
    "Handles are 44 px high. Touch drags are horizontal only, so a swipe up or down still scrolls the page, and a tap on the bare track acts on release.",
    "The ink and the bars are decorative. Everything the bars offer to a pointer can be done with the two sliders.",
    "Under prefers-reduced-motion the handles move at once and do not stretch.",
  ],
  notes: [
    "One SVG path from lib/melt draws both handles and the band. The band is 2 px thick when they are far apart and the two become one pill with a dash below 96 px.",
    "Bars are equal slices from min to max. Without getCount the count adds up the bars whose middle is inside the range; with bins={[]} and no getCount there is no count.",
    "While a handle is held, the bars at its border fade across one bar's width; at rest every bar is in or out.",
    "snap=\"bars\" lets handles rest only on the edges of the bars, in place of step.",
    "The default bins are made up. Mark your own figures or say that they are sample data.",
    "A range where min equals max draws one pill that does not move.",
  ],
};
