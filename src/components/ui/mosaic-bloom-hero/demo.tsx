"use client";

import { useState } from "react";
import { getPlaceholderBrand, PlaceholderLogo } from "@/components/site/placeholder-logos";
import { BloomLetter, MosaicBloomHero, type MosaicBloomTheme } from "@/components/ui/mosaic-bloom-hero/mosaic-bloom-hero";

/** Mosaiq, a survey tool: 1,284 answers grown into a six-petaled flower. */
export function Default() {
  return (
    <div className="mx-auto w-full max-w-6xl">
      <MosaicBloomHero />
      <p className="mt-3 flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <PlaceholderLogo brand={getPlaceholderBrand("Mosaiq")} />
        <span>Sample data for a fictional survey tool.</span>
      </p>
    </div>
  );
}

/** The flower follows the answers as they come in: drag to grow it from a bud. */
export function Growing() {
  const [count, setCount] = useState(640);
  return (
    <div className="mx-auto w-full max-w-6xl space-y-3">
      <MosaicBloomHero count={count} total={1600} />
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <span className="shrink-0">Answers in</span>
        <input type="range" min={0} max={1600} step={40} value={count} onChange={(event) => setCount(Number(event.target.value))} className="w-full accent-foreground" />
        <span className="w-12 text-right tabular-nums">{count}</span>
      </label>
    </div>
  );
}

const TRIP: readonly MosaicBloomTheme[] = [
  { id: "earlier", label: "Earlier start", share: 34, quote: "Let us leave before the roads fill up." },
  { id: "water", label: "Near water", share: 29, quote: "Anywhere I can put my feet in." },
  { id: "quiet", label: "One quiet hour", share: 22, quote: "Nothing planned after lunch, please." },
  { id: "food", label: "Cook together", share: 15, quote: "I will bring the big pot." },
];

/** The bell-shaped flower, on a plum ground, with four themes of its own. */
export function Bellflower() {
  return (
    <div className="mx-auto w-full max-w-6xl">
      <MosaicBloomHero
        flower="bell"
        themes={TRIP}
        count={212}
        total={212}
        colors={{ ground: "#4a1d45", ink: "#fbeee6", heart: "#ffc53d" }}
        ask={{ label: "Add a wish", onAsk: () => new Promise((resolve) => window.setTimeout(resolve, 900)) }}
        title={
          <>
            <span className="block">Four wishes, one trip.</span> <span className="block">Plan the day that</span>{" "}
            <strong className="mt-1 block text-[clamp(5.25rem,27cqw,8rem)] leading-[0.92] tracking-[-0.055em] @3xl:text-[clamp(6rem,13cqw,11rem)]">
              gr<BloomLetter petals={6} seed={2}>
                o
              </BloomLetter>
              ws
              <BloomLetter size="stop" seed={7}>
                .
              </BloomLetter>
            </strong>
          </>
        }
      />
    </div>
  );
}
