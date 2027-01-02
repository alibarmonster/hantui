import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { ShapeField, SteppedMaskFrame } from "@/components/ui/stepped-mask-frame/stepped-mask-frame";

// A window into a picture. The frame is 4:5 unless you give it another size.
<SteppedMaskFrame shape="tulip">
  <img src="/poster.webp" alt="An evening garden" />
</SteppedMaskFrame>

// Without children the shape is a solid sign in the current text color.
<SteppedMaskFrame shape="one" className="w-40 text-amber-700" />

// Your own grid: "." is empty, anything else is filled.
<SteppedMaskFrame cells={["X.X", "XXX", ".X."]} edge="crumble">
  <img src="/poster.webp" alt="An evening garden" />
</SteppedMaskFrame>

<ShapeField columns={6} rows={4} activeIndex={bed} onActiveChange={setBed} label="Choose a bed" />`,
  a11y: [
    "The picture keeps its own alt text. A solid sign without a label is aria-hidden; with a label it is an image, and a labelled window is a group.",
    "ShapeField is a radio group: one Tab stop, arrow keys move by sign and by row, Home and End jump, and the chosen sign is announced. With a fixed activeIndex and no onActiveChange it is a static picture.",
    "Each sign in the field is a 44 px or larger target with a visible focus ring. Narrow containers show four signs per row.",
    "The crumbled edge is decoration only. It heals under the pointer, or while something inside the frame has focus.",
    "Under prefers-reduced-motion a new shape fades in, the window does not open cell by cell, parallax is off, the chosen sign does not fly and the crumbled edge is still.",
  ],
  notes: [
    "The grid becomes one path with rounded outer and inner corners, used as clip-path: path(). Browsers without it get an SVG clip path.",
    "Built-in shapes: notch, tulip, one, step, crown, key and pocong. notch and step stretch to the frame; the signs and your own cells keep square cells and are centered.",
    "Changing shape springs cells in and out in a wave that takes about 600 ms. Shapes with the same number of columns and rows flip in place.",
    "edge=\"crumble\" draws the lowest 28 px of the shape as 4 px pixels on a canvas that reaches 44 px below the frame, so leave room under it. The pixels sample an img child; other content breaks into pixels of the text color. Parallax is off in this mode.",
    "The animation loop runs only while cells or pixels move.",
  ],
};
