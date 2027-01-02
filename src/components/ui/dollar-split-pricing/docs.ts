import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { DollarSplitPricing } from "@/components/ui/dollar-split-pricing/dollar-split-pricing";

<DollarSplitPricing share={10} defaultAmount={2400} currency="USD" />

// A smaller fee from 10,000 on.
<DollarSplitPricing share={15} tiers={[{ from: 10000, share: 5 }]} />`,
  a11y: [
    "The strips are one image with a sentence that says how many are yours, how many are ours and what each side gets.",
    "The amount is a labelled text field with a slider beside it. The sums are in an output element, and a polite status message reads them once you stop typing or dragging.",
    "Both kinds of strip are labelled in words, so color is never the only sign.",
    "Under prefers-reduced-motion the strips appear in place and numbers change at once.",
  ],
  notes: [
    "Each strip is a share of the amount. A fee that is not a whole number of strips splits one: your part on top, ours below.",
    "share is in percent. A tier applies to the whole amount once it is reached, not only to the part above the limit.",
    "Money is formatted in the given currency and locale and rounded to the currency's smallest unit. Long amounts on strips use compact notation; hover or tap a strip for the exact figure.",
    "Narrower than 34rem the ten strips lie down as rows.",
    "Strips grow with flex-grow on a spring; everything else moves by transform.",
  ],
};
