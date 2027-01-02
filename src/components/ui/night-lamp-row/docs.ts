import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { NightLampRow } from "@/components/ui/night-lamp-row/night-lamp-row";

<NightLampRow
  title={"Lights on.\\nShoes off."}
  agents={[
    {
      id: "post",
      name: "Post",
      status: "Sorting the late mail",
      state: "working",
      prop: "letter",
      steps: ["Read the new messages", "Filed the receipts", "Drafting two replies"],
    },
    { id: "books", name: "Books", status: "March is closed out", state: "done", prop: "sheet" },
  ]}
  you={{ label: "Your desk", note: "Dark until 8:30" }}
  onToggle={(id, on) => (on ? wake(id) : pause(id))}
/>`,
  a11y: [
    "The desks are a list with each agent's name, status and state as real text. The picture is a decorative canvas.",
    "Each lamp has one toggle button on its pull cord, 44 px square, with aria-pressed and a focus ring. Enter or Space pauses or wakes the agent.",
    "Keyboard focus does what hover does: the cone widens, the other lamps step back and the last steps show. Escape puts them away. The steps stay readable to screen readers at all times.",
    "A change of state is announced once, whether it came from the cord, from your data or from dawn.",
    "State is shown by the light and by a word under the name, so it does not depend on color. An error blinks twice and then stays still.",
    "Under prefers-reduced-motion the lamps are already on and nothing moves; states change at once.",
  ],
  notes: [
    "One canvas draws the whole row on the shared dot grid, 15 frames a second. It stops offscreen, in hidden tabs, and when no lamp is working, waiting or changing.",
    "The drawings are made in code and sampled onto the dots, so they redraw cleanly at any width. Below 190 px a desk, the dots are one px closer together.",
    "Under 640 px the row scrolls and snaps with 1.6 lamps in view, and small squares above it show which of the others are lit.",
    "A pulled cord holds until that agent's state prop changes. onToggle tells you which way it went, so you can pause or wake the real job.",
    "dawn from 0 to 1 warms the sky from the desks up. The agents' lamps go out left to right between 0.2 and 0.8, and yours comes on at 0.85.",
    "The row keeps its own night colors in light and dark themes. Change them with colors.",
  ],
};
