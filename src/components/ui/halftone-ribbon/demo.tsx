"use client";

import { HalftoneRibbon } from "@/components/ui/halftone-ribbon/halftone-ribbon";
import { specimenPalette } from "@/lib/specimen-palettes";

/** A wide section background: the headline sits on a flat panel over the ribbon. */
export function Default() {
  return (
    <HalftoneRibbon className="flex min-h-[460px] w-full items-end rounded-2xl p-4 sm:p-8">
      <div className="max-w-sm rounded-xl bg-background p-5 text-foreground">
        <p className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground uppercase">Tessaly</p>
        <h2 className="mt-2 text-3xl font-semibold tracking-tight">Every thread, one place.</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Plans, notes and decisions travel together, so nobody has to ask where things stand.
        </p>
      </div>
    </HalftoneRibbon>
  );
}

const TILES = [
  { id: "poppy", variant: "banded", seed: 1 },
  { id: "inkwell", variant: "banded", seed: 3 },
  { id: "foundry", variant: "braided", seed: 5 },
  { id: "orchard", variant: "braided", seed: 2 },
] as const;

/** Four tall tiles, two of each variant. Move over one to lift its ribbon. */
export function TallTiles() {
  return (
    <ul className="grid w-full grid-cols-2 gap-3 sm:grid-cols-4">
      {TILES.map((tile) => {
        const palette = specimenPalette(tile.id);
        return (
          <li key={tile.id}>
            <HalftoneRibbon palette={palette} variant={tile.variant} seed={tile.seed} className="h-96 rounded-xl" />
            <p className="mt-2 text-xs text-muted-foreground">
              {palette.name}, {tile.variant}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
