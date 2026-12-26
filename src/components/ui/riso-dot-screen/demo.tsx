"use client";

import { RisoDotScreen } from "@/components/ui/riso-dot-screen/riso-dot-screen";
import { specimenPalette } from "@/lib/specimen-palettes";

/** A hero with its headline on a flat panel over the screen. */
export function Default() {
  return (
    <RisoDotScreen className="flex min-h-[480px] w-full items-end rounded-2xl p-4 sm:p-8">
      <div className="max-w-sm rounded-xl bg-background p-5 text-foreground">
        <p className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground uppercase">Brightloom</p>
        <h2 className="mt-2 text-3xl font-semibold tracking-tight">Printed slowly.</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Small runs, two or three inks, and paper you can feel. Press the dots to see them swell.
        </p>
      </div>
    </RisoDotScreen>
  );
}

const SETTINGS = [
  { label: "Cornflower, straight", props: { palette: specimenPalette("cornflower"), angle: 0, pitch: 6, seed: 4 } },
  { label: "Foundry, coarse", props: { palette: specimenPalette("foundry"), pitch: 9, seed: 7 } },
  { label: "Three plates", props: { mode: "plates" as const, colors: ["#f15a7a", "#2f6fd0", "#f2b41f"], paper: "#f8f1e4", seed: 3 } },
  { label: "Spearmint, fine", props: { palette: specimenPalette("spearmint"), pitch: 5, fade: "edges" as const, seed: 9 } },
];

/** Four color settings side by side, each with its own pitch and angle. */
export function ColorSettings() {
  return (
    <ul className="grid w-full grid-cols-2 gap-3 lg:grid-cols-4">
      {SETTINGS.map((setting) => (
        <li key={setting.label}>
          <RisoDotScreen {...setting.props} className="h-72 rounded-xl" />
          <p className="mt-2 text-xs text-muted-foreground">{setting.label}</p>
        </li>
      ))}
    </ul>
  );
}
