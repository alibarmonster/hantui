import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { PeekPocketCards } from "@/components/ui/peek-pocket-cards/peek-pocket-cards";

<PeekPocketCards
  layout="strip"
  items={[
    { id: "bills", name: "Bills", note: "Power, water", color: "#ffd23f", objects: ["letter", "paycard"] },
    { id: "trips", name: "Trips", note: "Bookings", color: "#ff7a59", objects: ["ticket", "tag"] },
  ]}
  onSelect={(id) => openFolder(id)}
/>`,
  a11y: [
    "Each pocket is an article named by its heading. The drawings and eyes are hidden from assistive technology.",
    "Nothing interactive is nested. When pockets can be picked, a plain action button is the toggle (aria-pressed); without one, the name in the heading is. Clicking elsewhere on the card does the same for pointer users.",
    "Keyboard focus lifts the drawings and eyes like hover does; a mouse click never leaves a card stuck open.",
    "Under reduced motion the eyes stay centred and never blink, and lifting, pressing and picking happen with no transition.",
  ],
  notes: [
    "All pairs share one `createGaze` instance, so each aims from its own position and two cards never blink together. `gaze={false}` leaves the eyes still.",
    "Without hover (touch screens) the drawings sit slightly raised. In `strip` layout under 640px wide the columns become a snap-scrolling row, 70% wide each.",
    "`Tag`, `Ticket`, `Key`, `Envelope`, `Snapshot`, `PayCard`, `Leaf`, `Letter` and `PocketEyes` are exported on their own. Each drawing is a flat SVG with `color`, `accent` and `className`.",
    "The default back panel shade uses relative OKLCH colour; pass `back` for an exact one. Keep `color` light enough for `ink` to stay readable.",
  ],
};
