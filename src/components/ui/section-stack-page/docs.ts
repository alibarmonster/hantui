import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { SectionStack, StackHero, StackScatter, StackFooter } from "@/components/ui/section-stack-page/section-stack-page";

<SectionStack as="main">
  <StackHero word="Paper," rest="put to bed." />
  <StackScatter heading={["It’s in one of", "nine drawers."]} />
  <StackFooter />
</SectionStack>`,
  a11y: [
    "The hero holds the page's one h1 (the big word plus the rest of the sentence, read together); the other blocks use h2. The top bar and footer links are nav landmarks. Pass `as=\"main\"` when the stack is your whole page.",
    "`StackAsk` types only while at least half of it is on screen and the tab is visible. It pauses on hover and focus, and has a pause button because it runs longer than five seconds. Screen readers get a static list of every question and answer instead of the typing.",
    "A pinned sheet counts as on screen even while another covers it, so tabbing to a control under the next sheet scrolls it back out.",
    "When narrow, the year line scrolls sideways in its own focusable region and starts at the lit month.",
    "Under reduced motion nothing pins, scales, rises, drifts or types; the eyes stay still and every block shows its finished state.",
    "Contrast of text against its background in the shipped palette: cream on violet 7.35:1, ink on tangerine 7.15:1, ink on yellow 11.56:1, ink on mint 9.63:1, cream on night 16.84:1, ink on pink 8.72:1, ink on cream 15.79:1, ink on white and white on ink 16.69:1.",
  ],
  notes: [
    "Sheets overlap with a negative top margin equal to the radius (48 px, 28 px under 640 px), so page height stays honest and the colour underneath shows in the corners.",
    "A `sticky` sheet taller than the screen gets a negative `top` (screen height minus sheet height), which pins it with its bottom edge at the bottom of the screen. A shorter sheet pins at the top instead, because a positive offset would push it out of its place. While covered it shrinks to 0.97 and creeps up at 15% of the scroll, lagging the sheet arriving over it.",
    "A tall pinned sheet hides its `peek` as soon as it pins, so the default page pins only the hero and the scatter.",
    "Scroll effects follow the window's scroll position. Inside a nested scroll container the sheets still overlap, but nothing rises, drifts or shrinks.",
    "Do not put `overflow: hidden` on an ancestor of the stack: it stops sheets from pinning. Use `overflow: clip`.",
    "The drawings and eyes come from Peek Pocket Cards. The default wordmark is drawn as SVG shapes; pass `wordmark` for your own.",
  ],
};
