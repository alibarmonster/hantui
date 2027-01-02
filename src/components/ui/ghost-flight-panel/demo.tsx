"use client";

import { useState } from "react";
import { GhostFlightPanel, type GhostFlightReading } from "@/components/ui/ghost-flight-panel/ghost-flight-panel";
import { cn } from "@/lib/utils";

const PYLONIX_READINGS: readonly GhostFlightReading[] = [
  { label: "GUST", value: "4.2 M/S" },
  { label: "DRIFT", value: "2°" },
  { label: "SAMPLE DATA", value: "" },
];

const SCRUB_MARKS: readonly { label: string; time: number }[] = [
  { label: "0s Glide", time: 0.2 },
  { label: "1s Wash", time: 1.1 },
  { label: "4s Sweep", time: 4.1 },
  { label: "7s Crest", time: 7.1 },
  { label: "9s Rings", time: 9.0 },
  { label: "10s Arrive", time: 10.1 },
];

/** Pylonix ridge wind-sensor panel with default 12-second loop, pointer steering and ghost scrubbing. */
export function Default() {
  return (
    <GhostFlightPanel
      title="/Reading the air."
      description="Twelve sensors sit on the ridge and wait for weather. When a gust comes through, Pylonix tells you which way to lean."
      readings={PYLONIX_READINGS}
    />
  );
}

/** Controlled timeline and flight parameters; click any ghost or step button to scrub the 12-second cycle. */
export function TimelineScrub() {
  const [time, setTime] = useState<number>(1.1);
  const [speed, setSpeed] = useState<number>(1.15);
  const [lift, setLift] = useState<number>(1.2);

  return (
    <div className="w-full space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Loop moments" className="flex flex-wrap items-center gap-1.5">
          {SCRUB_MARKS.map((mark) => (
            <button
              key={mark.label}
              type="button"
              aria-pressed={Math.abs(time - mark.time) < 0.25}
              onClick={() => setTime(mark.time)}
              className={cn(
                "min-h-11 cursor-pointer rounded-lg px-3 font-mono text-xs transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                Math.abs(time - mark.time) < 0.25
                  ? "bg-foreground text-background"
                  : "bg-muted text-foreground hover:bg-accent",
              )}
            >
              {mark.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSpeed((v) => (v > 1.4 ? 0.85 : 1.55));
              setLift((v) => (v > 1.3 ? 0.9 : 1.45));
            }}
            className="min-h-11 cursor-pointer rounded-lg bg-muted px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
          >
            {speed > 1.4 ? "Calm air" : "Strong gust"}
          </button>
          <span className="font-mono text-xs text-muted-foreground tabular-nums">t = {time.toFixed(1)}s</span>
        </div>
      </div>

      <GhostFlightPanel
        title="/Reading the air."
        description="Hover a dotted ghost to inspect its beat angle or click any ghost to scrub straight to that moment."
        beat={1}
        speed={speed}
        lift={lift}
        time={time}
        onTimeChange={(next) => setTime(next)}
      />
    </div>
  );
}

/** Custom short tags in place of built-in flight formulas, paired with Driftwell acoustic buoy copy. */
export function CustomTags() {
  return (
    <GhostFlightPanel
      title="/Ridge acoustics."
      description="Driftwell boundary beacons log every gust front across the pass before it reaches the valley floor."
      tags={["RIDGE UPDRAFT", "GUST 4.2 M/S", "PHASE LOCK", "CLEAR AIR"]}
      readings={[
        { label: "BEACON", value: "NORTH-04" },
        { label: "SHEAR", value: "1.8 M/S" },
        { label: "SAMPLE DATA", value: "" },
      ]}
      colors={{
        panel: "#1f2a42",
        panelInk: "#f3f6fb",
        panelMuted: "#b6c5dc",
      }}
      seed={4}
    />
  );
}
