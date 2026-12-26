import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { CoinDropBank } from "@/components/ui/coin-drop-bank/coin-drop-bank";

const [saved, setSaved] = useState(640);

<CoinDropBank
  value={saved}
  onValueChange={setSaved}
  goal={1200}
  amounts={[10, 25, 50]}
  history={[180, 265, 390, 520, 640]}
/>`,
  a11y: [
    "The amount and its bar are one `role=\"meter\"`, named by the headline, with a text value such as \"$640 of $1,200 saved\".",
    "Deposit and Withdraw are native buttons, so Tab, Enter and Space reach every action. Dragging a coin onto the bank is an extra, never the only way.",
    "Each finished deposit or withdrawal is announced once in a polite live region, when the coin lands.",
    "The bank, the coins and the chart bars are decorative and hidden from assistive technology.",
    "Touch dragging starts after a 150 ms hold, so swiping over the tray still scrolls the page.",
    "Under `prefers-reduced-motion` no coin flies and nothing drifts: the amount and the level line change with a short fade.",
  ],
  notes: [
    "Amounts are whole currency units. A rise in `value`, from the buttons or from your own code, drops one coin; up to four wait in line 120 ms apart and later ones join the last coin. The coin's size follows the amount against `amounts`.",
    "The number and the meter change when the coin lands, about 900 ms after the press. Offscreen or in a hidden tab they change at once.",
    "Inline SVG driven by one requestAnimationFrame loop; the eyes use the shared gaze helper. The loop stops offscreen, in hidden tabs and under reduced motion.",
    "The card keeps its own colors in light and dark themes. Override them with `palette`.",
  ],
};
