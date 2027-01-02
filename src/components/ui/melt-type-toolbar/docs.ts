import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { MeltTypeToolbar, type MeltToolbarValue } from "@/components/ui/melt-type-toolbar/melt-type-toolbar";

const [settings, setSettings] = useState<MeltToolbarValue>({ size: "m", align: "left" });

// With no items it has size, weight, alignment, line height, capitals and start over.
<MeltTypeToolbar value={settings} onValueChange={setSettings} />

// Your own buttons and panels.
<MeltTypeToolbar
  items={[
    {
      id: "marks",
      label: "Style",
      icon: <Italic />,
      panel: { kind: "toggle", options: [{ id: "italic", label: "Italic" }, { id: "underline", label: "Underline" }] },
    },
    { id: "wrap", label: "Wrap lines", icon: <WrapText />, panel: { kind: "toggle" } },
    { id: "share", label: "Share", icon: <Send />, onPress: share },
  ]}
/>

// Float by the selected text. Give the parent of the text "relative".
<MeltTypeToolbar selection={paragraphRef} />`,
  a11y: [
    "The bar is a toolbar with one tab stop: Left, Right, Home and End move between the buttons, and every button has its name as its accessible label.",
    "A button with a panel has aria-expanded and aria-controls. Up or Down arrow opens the panel and moves into it; Escape closes it and returns to the button.",
    "Option panels are radio groups, where arrows move and choose. Toggle panels are groups of pressed buttons, and a toggle without options presses the button itself.",
    "The names that swell out of the bar are decorative copies of those labels. They show after 400 ms on hover, at once while moving along, and at once on keyboard focus.",
    "Buttons are 44 px tall. In selection mode Alt+F10 moves from the text into the bar, Escape leaves it, and on touch it sits above the keyboard.",
    "Under prefers-reduced-motion names and panels appear in place.",
  ],
  notes: [
    "The bar and whatever grows out of it are one SVG path from lib/melt with one shadow. Sizes are measured, and three springs move the outline in about 260 ms before the content fades in.",
    "The side is chosen when something first grows: up if the tallest panel fits above, else down. placement=\"bottom\" prefers the other way round.",
    "A panel stays between the ends of the bar when it fits there. More than seven buttons scroll sideways.",
    "value is a record by item id: an option id, a list of pressed ids, or true and false for a toggle button.",
    "The built-in Start over button restores defaultValue.",
    "Panels stick out of the component's box, so leave room on the side they open to and do not clip it.",
  ],
};
