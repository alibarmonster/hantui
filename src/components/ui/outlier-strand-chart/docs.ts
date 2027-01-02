import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { OutlierStrandChart } from "@/components/ui/outlier-strand-chart/outlier-strand-chart";

<OutlierStrandChart
  periods={["Sep", "Oct", "Nov", "Dec"]}
  series={[
    { id: "ada", name: "Ada Kerr", values: [0.7, 0.74, 0.78, 0.82], score: 0.82 },
    {
      id: "cass",
      name: "Cass Oyelaran",
      values: [0.81, 0.62, 0.4, 0.33],
      score: 0.33,
      note: "Missed three sessions\\nPayment card expires soon",
    },
  ]}
  onActiveChange={(id) => console.log(id)}
/>`,
  a11y: [
    "A hidden summary names the drifting strand, and a list gives every item with its score, trend and note. The beads, tags and cards are decoration over it.",
    "The chart is one tab stop. In the fan, left and right pick a strand and up and down move through time; in rows the pairs swap. Home and End jump to the first and last strand, Escape clears.",
    "The picked strand and the marked period are announced once when they change.",
    "Each time label is a button with aria-pressed, 44 px tall to touch.",
    "The drifting strand is marked by its bend and its card as well as its color.",
    "Under prefers-reduced-motion the chart is drawn complete and the beads do not travel.",
  ],
  notes: [
    "One canvas draws at most 60 strands of at most 60 beads. It stops offscreen and in hidden tabs. Names, tags and cards are real text placed over it.",
    "In the fan, distance from the root is time: the first period at the middle, the latest at the edge. A strand that loses value leans against the flow from the moment it changed.",
    "Without outlierId the strand that fell furthest from its first value to its last is picked out. With none falling, nothing is.",
    "A series shorter than periods ends at the latest period. Missing values are bridged, and a series with no numbers shows n/a.",
    "Score tags are placed so that none overlap; where there is no free place a strand goes without one and still answers to hover and keys.",
    "Below 640 px the fan becomes rows: 12 of them, the drifting one always included.",
    "recovered turns the drifting strand back to the calm color from the time marker on. The marker starts at the lowest point.",
  ],
};
