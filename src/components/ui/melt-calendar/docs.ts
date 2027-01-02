import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { MeltCalendar } from "@/components/ui/melt-calendar/melt-calendar";

const [days, setDays] = useState<Date[]>([]);

<MeltCalendar
  value={days}
  onValueChange={setDays}
  defaultMonth={new Date(2027, 2, 1)}
  marked={[new Date(2027, 2, 19)]}
  summary={(count) => \`\${count} days off\`}
/>

// One unbroken stay from a first to a last day.
<MeltCalendar mode="range" defaultMonth={new Date(2027, 2, 1)} isDateDisabled={isBooked} />`,
  a11y: [
    "The days are a grid with aria-multiselectable; each day is a button with its full date, its selected state and whether it is marked or unavailable.",
    "Arrows move by day and week, Home and End go to the ends of the week, Page Up and Page Down change month, Space or Enter toggles, and Shift with any of these extends the selection. Escape drops an open range.",
    "Changes are announced shortly, such as \"March 10 removed, 4 days off\". A drag is announced once, when you let go.",
    "Days are at least 44 px tall. On touch a drag paints only after holding for 150 ms, so a swipe still scrolls the page.",
    "The shape and the pale drop are decorative and aria-hidden. Numbers on the shape are drawn in the background color through a clip of the same path, so they keep their contrast in both themes.",
    "Under prefers-reduced-motion the shape changes at once, and months swap with a fade.",
  ],
  notes: [
    "One SVG path from lib/melt follows a spring per chosen day. The animation loop runs only while something moves.",
    "Pass defaultMonth or month. Without them the month of the first chosen or marked day is used, then of min, then March 2027: the component never reads today's date.",
    "Dates are compared by their local year, month and day; times are ignored, and onValueChange gives local midnights.",
    "In range mode value holds every day from first to last, and a single day while the range is open. A range never crosses a day that cannot be picked.",
    "Islands continue across a week end only where days touch in the grid. Days of neighboring months are shown pale; pressing one opens that month.",
    "A press with a mouse or pen acts at once, and dragging adds or removes according to the first day.",
  ],
};
