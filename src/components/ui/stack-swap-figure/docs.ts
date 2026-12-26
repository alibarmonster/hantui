import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { StackSwapFigure } from "@/components/ui/stack-swap-figure/stack-swap-figure";

<StackSwapFigure
  slots={[
    { id: "model", label: "Model", options: [{ id: "quick", label: "Quick", part: "spring" }, { id: "deep", label: "Deep", part: "tuft" }] },
    { id: "memory", label: "Memory", options: [{ id: "short", label: "Short", part: "button" }, { id: "long", label: "Long", part: "crate" }] },
    { id: "tools", label: "Tools", options: [{ id: "web", label: "Web", part: "crate" }, { id: "code", label: "Code", part: "spring" }] },
  ]}
  defaultValue={{ model: "quick", memory: "long", tools: "web" }}
  onValueChange={(value) => save(value)}
  invalid={(value) => (value.model === "quick" && value.memory === "long" ? "Quick cannot hold long memory." : null)}
/>`,
  a11y: [
    "Each slot is a radio group named by its visible label: Tab moves between groups and the arrow keys move and choose inside one, skipping disabled options.",
    "The arrows beside the figure are buttons named Previous and Next plus the slot label. Swiping or dragging a block is an extra way in, never the only one, and vertical page scrolling stays free on touch.",
    "The figure is aria-hidden. The chosen mix is written below the choices as one line of text, and Shuffle announces the new line.",
    "A message from invalid is shown as text in a status region, so it is announced once when it appears; the head shake only repeats what the text says.",
    "Under prefers-reduced-motion blocks swap with a fade, the head does not shake, the paper edges hold still and the eyes rest.",
  ],
  notes: [
    "A swap takes about 520 ms: the blocks above lift 24 units, the old block is knocked out the way you moved, the new one slams in with one smeared frame and everything settles with a wobble. Shuffle runs the same swap from the base up.",
    "The first three slots are drawn as the head, the middle and the base. Every value is kept whole: a missing or unknown id falls back to the first enabled option.",
    "Each option's part is a built-in material (crate, button, spring, tuft) or your own SVG elements drawn in a 0 0 200 H box, H being 112 for the head, 78 for the middle and 102 for the base, with the block 120 wide from x 40 to 160. Fill them with var(--stack-paper), var(--stack-sun) and the other palette roles to follow the palette. Custom parts have no smeared frame, boil or moving eyes; HTML elements are not supported.",
    "The artwork is inline SVG cut with torn-paper outlines that tremble on a shared 8 fps clock while the figure is on screen.",
  ],
};
