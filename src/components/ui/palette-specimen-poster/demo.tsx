"use client";

import { useRef } from "react";
import { PaletteSpecimenPoster, SpecimenWall } from "@/components/ui/palette-specimen-poster/palette-specimen-poster";
import { RisoDotScreen } from "@/components/ui/riso-dot-screen/riso-dot-screen";
import { specimenPalette } from "@/lib/specimen-palettes";

const WALL = ["mulberry", "orchard", "inkwell", "marigold", "reef", "wisteria"].map(specimenPalette);

/** Six posters edge to edge. Click a row to copy its color; the hovered poster widens. */
export function Default() {
  return <SpecimenWall palettes={WALL} />;
}

/** Facts and a loop scrubber over a printed dot screen, with contrast ratios switched on. */
export function ScrubbablePoster() {
  return (
    <PaletteSpecimenPoster
      palette={specimenPalette("foundry")}
      index={7}
      loop={20}
      format="oklch"
      blend
      defaultShowContrast
      facts={[
        { label: "Family", value: "Dot screen" },
        { label: "Loop", value: "20s, seamless" },
        { label: "Pairs with", value: "Mono and serif" },
      ]}
      art={({ palette, progress }) => (
        <RisoDotScreen palette={palette} progress={progress} className="absolute inset-0 min-h-0" />
      )}
    />
  );
}

/** "Try it" sets the palette as CSS variables on the sample page beside the poster; "Undo" puts it back. */
export function TryOnAPage() {
  const page = useRef<HTMLDivElement>(null);
  return (
    <div className="flex w-full flex-col items-center gap-6 md:flex-row md:items-start md:justify-center">
      <PaletteSpecimenPoster palette={specimenPalette("cornflower")} index={5} target={page} className="mx-0" />
      <div ref={page} className="w-full max-w-sm rounded-2xl border bg-background p-6 text-foreground">
        <p className="text-sm font-semibold">Halvane bookings</p>
        <p className="mt-4 text-2xl font-semibold tracking-tight">Your table is set for Friday.</p>
        <div className="mt-4 rounded-xl bg-card p-4 text-sm text-card-foreground">
          Two guests, 19:30. Reply to ada@example.com to change it.
        </div>
        <div className="mt-4 flex items-center gap-3 text-sm font-medium">
          <span className="rounded-full bg-primary px-4 py-2 text-primary-foreground">Confirm</span>
          <span className="rounded-full bg-accent px-3 py-1 text-accent-foreground">New</span>
        </div>
      </div>
    </div>
  );
}
