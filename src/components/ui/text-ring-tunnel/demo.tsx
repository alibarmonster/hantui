"use client";

import { useState } from "react";
import { Pause, Play } from "lucide-react";
import {
  TextRingTunnel,
  type TextRingDrop,
  type TextRingPhrase,
} from "@/components/ui/text-ring-tunnel/text-ring-tunnel";

const PHRASES: readonly TextRingPhrase[] = [
  { text: "Open from 9", group: "opening", color: "#f2d45c" },
  { text: "See FAQ" },
  { text: "Updated 2021" },
  { text: "Holiday hours vary" },
  { text: "Open from 10", group: "opening", color: "#8ed8c4" },
  { text: "Page not found" },
  { text: "Ask in store" },
  { text: "Loading" },
  { text: "Closed Mondays", group: "opening", color: "#a9c2f7" },
  { text: "Out of date" },
  { text: "Coming soon" },
  { text: "Call to confirm" },
  { text: "Opens at noon", group: "opening" },
  { text: "Winter hours" },
  { text: "This page moved" },
  { text: "Accept cookies first" },
];

const DROPS: readonly TextRingDrop[] = [
  { text: "Open from 9", color: "#f2d45c" },
  { text: "Open from 10", color: "#8ed8c4" },
  { text: "Closed Mondays", color: "#a9c2f7" },
  { text: "Opens at noon", color: "#f4ac95" },
  { text: "See FAQ", color: "#d6c3f4" },
];

/** A help-center checker for Corvane: one question, five different answers. */
export function Default() {
  const [paused, setPaused] = useState(false);
  return (
    <div className="relative w-full">
      <TextRingTunnel
        phrases={PHRASES}
        drops={DROPS}
        paused={paused}
        seed={4}
        caption={
          <>
            <p className="font-medium">Corvane help-center check</p>
            <p className="opacity-80">Ask five pages when the shop opens. Get five answers.</p>
          </>
        }
      />
      <button
        type="button"
        aria-pressed={paused}
        onClick={() => setPaused((value) => !value)}
        className="absolute top-3 right-3 inline-flex size-11 cursor-pointer items-center justify-center rounded-full border border-border bg-background/80 text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        aria-label="Pause the tunnel"
      >
        {paused ? <Play className="size-4" aria-hidden="true" /> : <Pause className="size-4" aria-hidden="true" />}
      </button>
    </div>
  );
}

/** Rings only: no falling pills, so the text stays on screen and one claim is highlighted. */
export function RingsOnly() {
  return (
    <TextRingTunnel
      phrases={PHRASES}
      drops={[]}
      highlight="opening"
      rings={6}
      speed={0.6}
      flight={false}
      seed={9}
      caption={<p>Hover an opening time to see every other answer.</p>}
    />
  );
}
