"use client";

import { useState } from "react";
import {
  SwatchDrawerBoard,
  type SwatchFormat,
  type SwatchRow,
} from "@/components/ui/swatch-drawer-board/swatch-drawer-board";

/** The Mosaiq color system: 18 colors on one board, with the first section color open. */
export function Default() {
  return (
    <div className="mx-auto w-full max-w-6xl">
      <SwatchDrawerBoard
        defaultOpenId="canvas"
        title="Mosaiq color, numbered and measured."
        meta="Eighteen colors: 3 grounds, 6 sections, 9 tags"
      />
    </div>
  );
}

const SMALL: readonly SwatchRow[] = [
  {
    size: "lg",
    colors: [
      { id: "fog", name: "Fog", hex: "#eef1f4", note: "Backgrounds" },
      { id: "harbor", name: "Harbor", hex: "#10233d", note: "Text" },
    ],
  },
  {
    size: "md",
    colors: [
      { id: "kelp", name: "Kelp", hex: "#146c5c" },
      { id: "beacon", name: "Beacon", hex: "#b4430f", note: "Actions only" },
      { id: "plum", name: "Plum", hex: "#6d2a7c" },
      { id: "sand", name: "Sand", hex: "#e8b85c", tints: [70, 45, 25] },
    ],
  },
];

/** Six colors, with a switch for which value each card lists first. */
export function SixColors() {
  const [format, setFormat] = useState<SwatchFormat>("hex");
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">
      <div role="group" aria-label="Value listed first" className="flex gap-2">
        {(["hex", "rgb", "cmyk"] as const).map((kind) => (
          <button
            key={kind}
            type="button"
            aria-pressed={format === kind}
            onClick={() => setFormat(kind)}
            className="min-h-11 min-w-16 rounded-md border border-input bg-background px-3 text-sm font-medium text-foreground uppercase focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-foreground aria-pressed:text-background"
          >
            {kind}
          </button>
        ))}
      </div>
      <SwatchDrawerBoard rows={SMALL} format={format} title="Orbiq field kit." />
    </div>
  );
}
