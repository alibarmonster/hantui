import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { SentenceChipHeadline } from "@/components/ui/sentence-chip-headline/sentence-chip-headline";

<SentenceChipHeadline
  template="{who} left {what} on all weekend. That is {cost}."
  chips={{
    who: { value: "Theo", kind: "person", options: ["Theo", "Mira"] },
    what: { value: "the heater", kind: "thing", detail: "2 kW under the window." },
    cost: { value: 31, kind: "amount", format: { style: "currency", currency: "EUR" } },
  }}
  resolve={(values) => ({ cost: values.who === "Mira" ? 24 : 31 })}
/>`,
  a11y: [
    "The sentence reads as one sentence. A chip's name is its word; its kind and details are its description.",
    "Chips with options are buttons that open a menu: Enter, Space or Arrow Down open it, arrows move, Escape closes and focus returns to the chip. On narrow screens the menu is a bottom sheet dialog.",
    "Chips with details only are buttons that show a card on hover, focus or tap. Escape or a press outside closes it.",
    "With stories, a pause button stops the cycle. It also stops while the sentence is hovered or focused, offscreen and in hidden tabs. Changes are not announced.",
    "Under prefers-reduced-motion the blocks are there from the start, words swap with a fade, and stories do not start by themselves.",
  ],
  notes: [
    "Every word is real text. Blocks are painted with box-decoration-break: clone, so a chip longer than the line wraps onto separate blocks.",
    "Choosing a value rolls the word, springs the block from its old width to the new one and slides the words after it. Only transforms move.",
    "A numeric value is formatted with the chip's format and rolls digit by digit. Use resolve to compute values that depend on other chips; it must be pure.",
    "Chips that share a ref light up together across every sentence on the page.",
    "The headline uses your serif font (font-serif) at its regular weight. The default block colors keep their text above 4.5:1; check your own.",
  ],
};
