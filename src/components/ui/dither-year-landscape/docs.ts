import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { DitherYearLandscape } from "@/components/ui/dither-year-landscape/dither-year-landscape";

<DitherYearLandscape
  data={[
    { label: "Jan", value: 96000, date: "31 Jan" },
    { label: "Feb", value: 84000, date: "28 Feb" },
    // ...ten more months
  ]}
  threshold={45000}
  scale={{ min: 0, max: 225000 }}
  title={<h2>Know your quiet months</h2>}
/>`,
  a11y: [
    "The picture is an image with a one-sentence summary of the lowest and highest months, and Show table gives a real table of every value.",
    "The scene is also a slider: left and right arrows (or up and down) move month by month, Home and End jump to the ends, Escape clears the probe.",
    "Each month pill is a button. Exact values are always text, so color is never the only sign. Narrow screens name every second month and every pill keeps its name for screen readers.",
    "Under reduced motion the scene is a finished still picture; probing and changing data still redraw it at once.",
  ],
  notes: [
    "One 2D canvas at dot resolution (4 CSS px per dot, 3 under 520px) with ordered dithering, scaled up without smoothing. Cards, lines and pills are DOM.",
    "The hill line is a monotone cubic: it passes through every monthly value and never overshoots them.",
    "Without scale, height and color run from zero (or the lowest value) to the highest one given. Pass a fixed scale so that scenarios can be compared.",
    "The sun stands over the dry months, clouds and rain gather where values are high, and trees grow with the value. Probing a month turns the whole sky to its weather.",
    "Weather runs on a 12 fps clock and stops offscreen and in hidden tabs. The drawing lives in src/lib/year-landscape and has no DOM or React in it.",
  ],
};
