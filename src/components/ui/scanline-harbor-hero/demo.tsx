"use client";

import { useState } from "react";
import { getPlaceholderBrand, PlaceholderLogo } from "@/components/site/placeholder-logos";
import { ScanlineHarborHero, type BoxStage, type HarborStage } from "@/components/ui/scanline-harbor-hero/scanline-harbor-hero";

/** Corvane, parcel tracking: a box of tea followed through a small river port. */
export function Default() {
  return (
    <div className="mx-auto w-full max-w-6xl">
      <ScanlineHarborHero />
      <p className="mt-3 flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <PlaceholderLogo brand={getPlaceholderBrand("Corvane")} />
        <span>Sample data for a fictional tracking service.</span>
      </p>
    </div>
  );
}

const TRIP: readonly HarborStage[] = [
  { id: "sea", label: "Still aboard" },
  { id: "quay", label: "Ashore" },
  { id: "stack", label: "Being checked" },
  { id: "road", label: "Heading home" },
];

/** The stage is held by the page: send the box on and the crane fetches it. Green ink, blue water. */
export function Journey() {
  const [stage, setStage] = useState<BoxStage>("sea");
  const next = TRIP[(TRIP.findIndex((entry) => entry.id === stage) + 1) % TRIP.length];
  return (
    <div className="mx-auto w-full max-w-6xl space-y-3">
      <ScanlineHarborHero
        stage={stage}
        onStageChange={setStage}
        stages={TRIP}
        item={{ id: "412", label: "Box 412, oak benches", note: "Flat packed, two benches to a box." }}
        ink="#1f5b45"
        highlight="#9a2f6b"
        paper="#f6f3ea"
        border="#35589a"
        seed={5}
        title={
          <>
            <span className="block">Your benches crossed over.</span>{" "}
            <span className="block">
              Save them a{" "}
              <em data-harbor-bob className="inline-block text-(--harbor-ink) italic">
                spot
              </em>
              .
            </span>
          </>
        }
      />
      <div className="flex justify-center">
        <button
          type="button"
          onClick={() => setStage(next.id)}
          className="min-h-11 cursor-pointer rounded-md border bg-background px-4 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring"
        >
          Send it on: {next.label}
        </button>
      </div>
    </div>
  );
}
