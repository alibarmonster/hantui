"use client";

import { useState } from "react";
import { getPlaceholderBrand, PlaceholderLogo } from "@/components/site/placeholder-logos";
import { CoinDropBank } from "@/components/ui/coin-drop-bank/coin-drop-bank";

const DRIFTWELL = getPlaceholderBrand("Driftwell");
const HISTORY = [180, 240, 265, 340, 390, 470, 520, 585, 640];

export function Default() {
  return (
    <div className="flex w-full max-w-[560px] flex-col gap-3">
      <PlaceholderLogo brand={DRIFTWELL} className="text-lg text-foreground" />
      <CoinDropBank defaultValue={640} goal={1200} amounts={[10, 25, 50]} history={HISTORY} note="Sample data" />
    </div>
  );
}

export function NearlyThere() {
  const [value, setValue] = useState(1150);
  return (
    <div className="flex w-full max-w-[560px] flex-col gap-3">
      <CoinDropBank
        value={value}
        onValueChange={setValue}
        goal={1200}
        title={
          <>
            Winter cabin,
            <br />
            almost there.
          </>
        }
        eyebrow={{ label: "Top up the cabin", href: "#cabin" }}
        palette={{ ground: "#232a5c", floor: "#2a3269", shadow: "#141940", light: "#bfe3ff", mid: "#8cc2f2", dark: "#5b8bd0", highlight: "#f2f9ff" }}
        note="Sample data"
      />
      <button
        type="button"
        onClick={() => setValue(1150)}
        className="h-11 cursor-pointer self-center rounded-full border border-border bg-background px-5 text-[13px] font-medium text-foreground transition-colors outline-none hover:bg-surface focus-visible:ring-2 focus-visible:ring-ring"
      >
        Start over at $1,150
      </button>
    </div>
  );
}
