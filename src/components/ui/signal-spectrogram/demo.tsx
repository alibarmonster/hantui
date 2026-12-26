"use client";

import { useState } from "react";
import { SignalSpectrogram, type SignalEvent, type SignalSelection } from "@/components/ui/signal-spectrogram/signal-spectrogram";
import { placeholderBrands } from "@/components/site/placeholder-logos";

const PUMP_EVENTS: readonly SignalEvent[] = [
  { id: "knock", start: 9, end: 11.1, low: 3900, high: 6900, label: "listen here", description: "regular knocks" },
  { id: "hum", low: 150, high: 900, label: "normal running hum", tone: "plain" },
];

/** A poster: corner notes, a headline, the live band and one line that explains it. */
export function Default() {
  const brand = placeholderBrands.find((b) => b.name === "Pylonix") ?? placeholderBrands[0];
  return (
    <figure className="mx-auto w-full max-w-3xl bg-[#f1ebda] text-[#1b2622]">
      <div className="px-5 pb-8 pt-6 sm:px-12 sm:pt-10">
        <div className="flex justify-between gap-4 font-mono text-[13px] leading-relaxed">
          <p>
            Field note
            <br />
            No. 027
          </p>
          <p className="text-right">
            pump-07
            <br />
            Friday, 03:10
          </p>
        </div>
        <h3 className="mt-10 text-4xl font-medium leading-[1.02] tracking-tight sm:text-6xl">
          The pump
          <br />
          is clearing
          <br />
          its throat.
        </h3>
      </div>
      <SignalSpectrogram events={PUMP_EVENTS} rows={68} live label="Spectrogram of pump 07: a steady hum with one stretch of regular knocks" />
      <figcaption className="flex flex-wrap items-center justify-between gap-3 px-5 py-6 sm:px-12">
        <span className="text-sm">Six knocks, always the same distance apart.</span>
        <span className="flex items-center gap-1.5 text-xl">
          <brand.Mark className="size-5" />
          <span className={brand.wordmark}>{brand.label}</span>
        </span>
      </figcaption>
    </figure>
  );
}

/** Drag over the band (or use the arrow keys and Enter) to mark a stretch of your own. */
export function MarkYourOwn() {
  const [area, setArea] = useState<SignalSelection | null>(null);
  return (
    <div className="mx-auto w-full max-w-3xl space-y-3">
      <SignalSpectrogram
        rows={48}
        seed="press"
        onSelect={setArea}
        colors={{ background: "#1d2440", dot: "#6d7bb8", bright: "#dfe5ff", accent: "#ff9d6c", accentText: "#2e1204" }}
      />
      <p className="font-mono text-sm text-muted-foreground">
        {area ? `Marked ${(area.end - area.start).toFixed(1)} s between ${area.low} and ${area.high} Hz.` : "Nothing marked yet."}
      </p>
    </div>
  );
}
