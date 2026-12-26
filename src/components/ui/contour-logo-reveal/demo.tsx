"use client";

import { useEffect, useState } from "react";
import { getPlaceholderBrand, PlaceholderLogo } from "@/components/site/placeholder-logos";
import { ContourLogoReveal } from "@/components/ui/contour-logo-reveal/contour-logo-reveal";

const orbiq = getPlaceholderBrand("Orbiq");

/** The Orbiq mark on blue: the map grows out from the logo, holds, draws back and grows again. */
export function Default() {
  return (
    <ContourLogoReveal
      loop
      mask="orbiq"
      logo={<PlaceholderLogo brand={orbiq} className="text-4xl sm:text-6xl" />}
      className="mx-auto h-[28rem] max-w-3xl rounded-xl sm:h-[34rem]"
    />
  );
}

/** A loading screen: `progress` drives the size of the map. */
export function LoadingScreen() {
  const [percent, setPercent] = useState(0);

  useEffect(() => {
    if (percent >= 100) return;
    const timer = window.setTimeout(() => setPercent((value) => Math.min(100, value + 4)), 180);
    return () => window.clearTimeout(timer);
  }, [percent]);

  return (
    <div className="relative mx-auto w-full max-w-3xl overflow-hidden rounded-xl">
      <ContourLogoReveal
        progress={percent / 100}
        mask="orbiq"
        seed={5}
        background="#101a3a"
        lineColor="#dfe6ff"
        logo={<PlaceholderLogo brand={orbiq} className="text-3xl sm:text-5xl" />}
        className="h-[26rem]"
      />
      <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-3 rounded-lg bg-white px-3 py-2 text-neutral-950">
        <p className="text-sm tabular-nums" role="status">
          {percent >= 100 ? "Your workspace is ready." : "Charting your workspace…"}
        </p>
        <div className="flex items-center gap-3">
          <div
            role="progressbar"
            aria-label="Loading workspace"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="hidden h-1.5 w-28 overflow-hidden rounded-full bg-neutral-200 sm:block"
          >
            <div className="h-full origin-left bg-neutral-950" style={{ transform: `scaleX(${percent / 100})` }} />
          </div>
          <button
            type="button"
            onClick={() => setPercent(0)}
            className="min-h-11 cursor-pointer rounded-md border border-neutral-300 px-3 text-sm font-medium outline-none hover:bg-neutral-100 focus-visible:ring-2 focus-visible:ring-neutral-950"
          >
            Reload
          </button>
        </div>
      </div>
    </div>
  );
}
