import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { GuidelineBoard, type GuidelineBrand } from "@/components/ui/guideline-board/guideline-board";

const brand: GuidelineBrand = {
  name: "Tessaly",
  mark: <TessalyMark className="size-full" />,
  colors: [{ name: "Tomato", value: "#c8432b" }],
  fonts: [{ name: "Board Serif", role: "Headlines" }],
  usages: [<Poster key="a" />],
};

<GuidelineBoard brand={brand} hold={4} loop />`,
  a11y: [
    "Each slide is a section with a heading, and its text is in the DOM from the start; only the look is staged.",
    "Swatches are buttons that copy their value, and the copy is announced once. On touch screens copy from the named swatches, which are 44 px tall; the small ramp steps are for a mouse or keyboard.",
    "Each slide has a button that opens it large in a dialog. Left and right arrows or the two buttons move on, Escape closes and focus returns.",
    "A button pauses the looping board.",
    "Under prefers-reduced-motion the finished board is shown with no loop.",
  ],
  notes: [
    "One shared clock and one rAF loop drive every slide, writing opacity, transform and filter straight to the pieces. It stops offscreen, in hidden tabs and when nothing moves.",
    "Slides start when they scroll into view, so one column builds one slide at a time. Hovering a finished slide replays it alone.",
    "The cover is one 2D canvas of cells with two small messenger cells stepping across a grid path every 90 ms.",
    "Pieces clear in the order they arrived. progress (a number or MotionValue) drives the build and turns the loop off.",
    "brand.mark is drawn nine times and clipped cell by cell on the icon slide, so keep it free of element ids. Keep the brand object stable between renders, or the board starts again.",
  ],
};
