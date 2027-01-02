"use client";

import { DollarSplitPricing } from "@/components/ui/dollar-split-pricing/dollar-split-pricing";

/** Corvane finds refunds and takes one dollar in ten. Type your own number. */
export function Default() {
  return (
    <div className="mx-auto w-full max-w-4xl px-1 py-4 sm:px-6">
      <p className="mb-4 font-mono text-[11px] tracking-[0.16em] uppercase">Corvane pricing</p>
      <DollarSplitPricing defaultAmount={2400} />
      <p className="mt-6 text-xs text-muted-foreground">Sample data. Refunds are not guaranteed.</p>
    </div>
  );
}

/** A fee that drops at a limit: type 10,000 or more and one strip turns over. One and a half strips to start with. */
export function Tiers() {
  return (
    <div className="mx-auto w-full max-w-4xl px-1 py-4 sm:px-6">
      <DollarSplitPricing
        share={15}
        defaultAmount={6000}
        currency="EUR"
        locale="en-IE"
        tiers={[{ from: 10000, share: 5, note: "Past €10,000 our share drops to 5% of the whole refund." }]}
        title={"Bigger refunds,\nsmaller slice."}
        description="Fifteen percent to start, five percent from ten thousand euros."
      />
      <p className="mt-6 text-xs text-muted-foreground">Sample data for Corvane.</p>
    </div>
  );
}

/** Only the strips, in yen. */
export function Strips() {
  return (
    <div className="mx-auto w-full max-w-4xl px-1 py-4 sm:px-6">
      <DollarSplitPricing calculator={false} defaultAmount={1000} currency="JPY" locale="ja-JP" share={20} title={"Eight for you.\nTwo for us."} />
      <p className="mt-6 text-xs text-muted-foreground">Sample data</p>
    </div>
  );
}
