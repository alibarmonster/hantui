"use client";

import { useState } from "react";
import {
  DitheredCollage,
  DitheredObject,
  type DitheredObjectPreset,
} from "@/components/ui/dithered-object/dithered-object";
import { PlaceholderLogo, getPlaceholderBrand } from "@/components/site/placeholder-logos";
import { cn } from "@/lib/utils";

const PAPER_BG = "#f0ece0";
const THREE_INKS = ["#1d2220", "#6491a6", "#de7b4f"] as const;
const DARK_BG = "#161b1a";
const MONO_INK = ["#ede8d6"] as const;

const OBJECTS: readonly { id: DitheredObjectPreset; name: string; note: string }[] = [
  { id: "bearing", name: "Bearing", note: "Ten rolling balls" },
  { id: "gear", name: "Gear pair", note: "12:8 spur mesh" },
  { id: "valve", name: "Valve", note: "Spoked gate wheel" },
  { id: "coil", name: "Coil", note: "Helical winding" },
  { id: "bulb", name: "Bulb", note: "Threaded lamp" },
];

/**
 * Editorial collage for Pylonix pairing a dark centerpiece bearing with overlapping tactile
 * samples, pointer parallax, and a live monospace log adding a line every two seconds.
 */
export function Default() {
  return (
    <div className="mx-auto w-full max-w-2xl">
      <DitheredCollage
        title={
          <>
            Listen while it
            <br />
            still whispers.
          </>
        }
        description="Pylonix monitors rotating hardware and flags subtle bearing wear long before a line stops."
        statusLabel="MONITORING SINCE 00:00"
        brand={<PlaceholderLogo brand={getPlaceholderBrand("Pylonix")} />}
        object={{
          object: "bearing",
          wear: 0.45,
          label: "Dithered 3D ball bearing with subtle wear",
        }}
      />
    </div>
  );
}

/**
 * Three-ink bearing printed on warm archival paper with interactive controls for axial explode
 * and single-ball wear stutter.
 */
export function ThreeInkPaper() {
  const [explode, setExplode] = useState(0);
  const [wear, setWear] = useState(0);

  return (
    <div className="mx-auto w-full max-w-md space-y-4">
      <article className="overflow-hidden rounded-2xl border border-border bg-[#f0ece0] text-[#1a201e] shadow-sm dark:border-border/80">
        <div className="px-6 pt-7 text-center sm:px-8 sm:pt-9">
          <div className="flex justify-center text-sm text-[#1a201e]">
            <PlaceholderLogo brand={getPlaceholderBrand("Pylonix")} />
          </div>
          <h3 className="mt-5 text-3xl leading-[1.06] font-semibold tracking-[-0.03em] text-[#1a201e] sm:text-4xl">
            Quiet bearings,
            <span className="block text-[#5a634b]">longer runs.</span>
          </h3>
          <p className="mx-auto mt-3 max-w-xs text-xs leading-relaxed text-[#484d44] sm:text-sm">
            Drag sideways or use arrow keys to inspect the rolling raceway. Pull the rings apart or dial up wear to spot a fault.
          </p>
        </div>

        <div className="mt-4 px-3 pb-2">
          <DitheredObject
            object="bearing"
            inks={THREE_INKS}
            background={PAPER_BG}
            explode={explode}
            wear={wear}
            label="Three-ink dithered 3D ball bearing on paper"
            className="mx-auto max-w-[360px]"
          />
        </div>
      </article>

      <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-card p-3.5 text-card-foreground sm:grid-cols-2">
        <label className="flex min-h-11 items-center gap-3 text-xs font-medium text-foreground">
          <span className="w-14 shrink-0 font-mono text-[11px] text-muted-foreground uppercase">Explode</span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(explode * 100)}
            onChange={(event) => setExplode(Number(event.target.value) / 100)}
            aria-label="Axial explode amount"
            className="h-2 w-full cursor-pointer accent-foreground"
          />
          <span className="w-9 text-right font-mono text-[11px] tabular-nums text-muted-foreground">
            {Math.round(explode * 100)}%
          </span>
        </label>

        <label className="flex min-h-11 items-center gap-3 text-xs font-medium text-foreground">
          <span className="w-14 shrink-0 font-mono text-[11px] text-muted-foreground uppercase">Wear</span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(wear * 100)}
            onChange={(event) => setWear(Number(event.target.value) / 100)}
            aria-label="Bearing wear intensity"
            className="h-2 w-full cursor-pointer accent-foreground"
          />
          <span className="w-9 text-right font-mono text-[11px] tabular-nums text-muted-foreground">
            {Math.round(wear * 100)}%
          </span>
        </label>
      </div>
    </div>
  );
}

/**
 * All five ray-marched mechanical parts side by side, with switches between mono-on-dark and
 * three-ink-on-paper prints as well as assembled and exploded states.
 */
export function AllObjects() {
  const [threeInk, setThreeInk] = useState(false);
  const [exploded, setExploded] = useState(false);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card p-3 text-card-foreground">
        <div role="group" aria-label="Ink mode" className="flex items-center gap-1.5">
          <button
            type="button"
            aria-pressed={!threeInk}
            onClick={() => setThreeInk(false)}
            className={cn(
              "min-h-11 cursor-pointer rounded-lg px-3.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring",
              !threeInk ? "bg-foreground text-background" : "bg-muted text-foreground hover:bg-accent",
            )}
          >
            Mono on dark
          </button>
          <button
            type="button"
            aria-pressed={threeInk}
            onClick={() => setThreeInk(true)}
            className={cn(
              "min-h-11 cursor-pointer rounded-lg px-3.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring",
              threeInk ? "bg-foreground text-background" : "bg-muted text-foreground hover:bg-accent",
            )}
          >
            Three inks on paper
          </button>
        </div>

        <button
          type="button"
          aria-pressed={exploded}
          onClick={() => setExploded((prev) => !prev)}
          className={cn(
            "min-h-11 cursor-pointer rounded-lg border border-border px-3.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring",
            exploded ? "bg-foreground text-background" : "bg-background text-foreground hover:bg-muted",
          )}
        >
          {exploded ? "Exploded (60%)" : "Explode parts"}
        </button>
      </div>

      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {OBJECTS.map((item) => (
          <li
            key={item.id}
            className="overflow-hidden rounded-xl border border-border bg-card text-card-foreground"
          >
            <DitheredObject
              object={item.id}
              inks={threeInk ? THREE_INKS : MONO_INK}
              background={threeInk ? PAPER_BG : DARK_BG}
              explode={exploded ? 0.6 : 0}
              cell={3}
              label={`Dithered 3D ${item.name.toLowerCase()}`}
              className="min-h-44"
            />
            <div className="flex items-baseline justify-between gap-2 border-t border-border px-3 py-2.5">
              <span className="text-xs font-semibold text-foreground">{item.name}</span>
              <span className="font-mono text-[10px] text-muted-foreground">{item.note}</span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
