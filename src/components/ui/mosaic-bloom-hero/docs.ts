import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { BloomLetter, MosaicBloomHero } from "@/components/ui/mosaic-bloom-hero/mosaic-bloom-hero";

<MosaicBloomHero
  title={<>Plant a question. Pick what gr<BloomLetter>o</BloomLetter>ws.</>}
  themes={[{ id: "setup", label: "Faster setup", share: 27, quote: "I want my first survey out before lunch." }]}
  count={640}
  total={1600}
  ask={{ label: "Ask something", onAsk: () => send() }}
/>`,
  a11y: [
    "The flower, the loose marks and the line are decorative and aria-hidden. Every theme is a real button with its share, so a keyboard reaches each petal.",
    "Focusing a theme lifts its petal; Enter or Space keeps it picked, shown with aria-pressed. The card with the count, quote and share is a polite live region.",
    "BloomLetter keeps the real letter in the text and draws the flower over it with aria-hidden, so the headline reads as written.",
    "The question button stays focusable while it waits, ignores repeat presses and announces the result, also when the promise rejects.",
    "Under prefers-reduced-motion the flower is drawn finished at its growth stage, petals lift at once and no marks fly or loop.",
  ],
  notes: [
    "progress, or count over total, grows the flower from a bud on a stem to full bloom. It is rounded to 48 steps, and marks travel to their new places.",
    "Themes take turns on the six petals. With more than six, the later ones share petals with the first ones.",
    "The card says Sample data while the built-in themes are shown.",
    "The marks sit on a dot grid and repaint about 30 times a second while something moves; only the ones on their way are drawn on a second canvas. At most 6,000 marks, 2,500 in the stacked layout, and the cells grow if a very large box would need more.",
    "Every ten seconds a few marks loop and return. The loop sleeps in between, offscreen and in hidden tabs.",
    "The hero keeps its own colors in light and dark themes. Pick ink and ground colors at 4.5:1 or better, since the headline and card use them.",
    "Colors can be any CSS color, including theme variables.",
  ],
};
