"use client";

import { useState } from "react";
import { GlassArcHero, GlassArcPill } from "@/components/ui/glass-arc-hero/glass-arc-hero";

/** Lumivo, a review reader, with the live art set into its headline. */
export function Default() {
  return (
    <div className="mx-auto w-full max-w-5xl">
      <GlassArcHero />
    </div>
  );
}

/** The domes follow a real value: drag the slider and they spread or gather. */
export function FollowsAValue() {
  const [share, setShare] = useState(62);
  return (
    <div className="mx-auto w-full max-w-3xl space-y-3">
      <GlassArcHero
        nav={null}
        badge="Sample data"
        title={
          <>
            Replies sent <GlassArcPill /> this <em className="font-serif font-normal italic">week.</em>
          </>
        }
        description="The domes spread as more reviews get an answer."
        checks={[]}
        action={null}
        level={share / 100}
        stats={[{ value: share, label: "percent of reviews answered", note: "Sample data" }]}
        colors={{ deep: "#3b2a6b", mid: "#7a57b8", haze: "#e6d3f7", corner: "#ffb0a0", edge: "#d9ccf0" }}
      />
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <span className="shrink-0">Answered</span>
        <input type="range" min={0} max={100} value={share} onChange={(event) => setShare(Number(event.target.value))} className="w-full accent-foreground" />
        <span className="w-10 text-right tabular-nums">{share}%</span>
      </label>
    </div>
  );
}
