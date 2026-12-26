import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { CableSpoolScroll } from "@/components/ui/cable-spool-scroll/cable-spool-scroll";

const stops = [
  { id: "packed", title: "Packed at the bindery", content: <p>Wrapped and tagged by hand.</p> },
  { id: "depot", title: "Sorted at the depot", content: <p>Grouped by postal district overnight.</p> },
  { id: "doorstep", title: "Signed at your doorstep", content: <p>Delivered dry and upright.</p> },
];

<CableSpoolScroll stops={stops} />`,
  a11y: [
    "Stops are native anchor links inside a labelled `<nav>` landmark (customizable via `navLabel`), with `aria-current=\"step\"` tracking the active stop and `min-h-11` (44 px) hit areas.",
    "The isometric spool, unwinding cable, clips, plug and socket are purely decorative and hidden from assistive technology with `aria-hidden=\"true\"`, while all headings and body copy remain real DOM text.",
    "Selecting a stop link scrolls smoothly to that stop (instantly under `prefers-reduced-motion`) without hijacking native wheel, touch or keyboard scrolling.",
    "Under `prefers-reduced-motion`, the cable stays fully laid out from spool to socket with no swing or rotation, and scrolling only updates the active stop and its highlight.",
    "Highlight colors automatically pick dark or light ink with at least 4.5:1 contrast across light and dark themes.",
  ],
  notes: [
    "Driven by `buildSpool` (`src/lib/iso-parts/spool.ts`) and `src/lib/iso-line.ts`. The spool hub rotates proportionally to the length paid out while its 24 cable windings peel away row by row to expose the grooved inner core barrel.",
    "The cable is one continuous cubic Bezier path measured from the spool's `cableExitPoint`, each stop's clip anchor and the bottom isometric socket, and re-measured automatically on resize and after `document.fonts.ready`. Its corridor bounds guarantee the cable never crosses stop text.",
    "Works against the page scroller by default, inside a scrollable `target` container, or when driven directly by the controlled `progress` prop (`0` to `1`). First and last stops are always reachable at the very top and bottom of scroll.",
    "Zero per-frame React renders: spool rotation, `stroke-dashoffset`, plug tangent tracking, clip jaws, socket LED and fast-scroll pendulum swing write straight to SVG attributes inside one sleeping `requestAnimationFrame` loop that pauses offscreen and in hidden tabs. React state updates only when the active stop changes.",
    "Uses CSS `@container` layout so wide containers alternate stops around a center cable corridor while narrow viewports (down to 360 px) place a smaller spool on top and route the cable cleanly down the left edge.",
  ],
};
