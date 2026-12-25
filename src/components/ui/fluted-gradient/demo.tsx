"use client";

import { useState } from "react";
import { FlutedBands, FlutedGradient, type FlutedScene } from "@/components/ui/fluted-gradient/fluted-gradient";
import { cn } from "@/lib/utils";

/**
 * Editorial poster built with `FlutedBands`: one WebGL canvas stacks calm grey sun bands
 * against sharply ribbed magenta-orange wave and dark chartreuse-periwinkle studies.
 */
export function Default() {
  return (
    <div className="mx-auto w-full max-w-[580px]">
      <FlutedBands className="rounded-2xl shadow-lg ring-1 ring-black/10 dark:ring-white/10" />
    </div>
  );
}

/**
 * Full-bleed hero card powered by the `beam` scene: an electric magenta light beam refracted
 * through vertical glass ribs with prismatic dispersion and high-contrast DOM typography.
 */
export function BeamHero() {
  return (
    <FlutedGradient
      scene="beam"
      ribWidth={12}
      strength={0.95}
      split={2.2}
      softness={0.12}
      className="mx-auto flex min-h-[380px] w-full max-w-3xl flex-col justify-between rounded-2xl p-6 ring-1 ring-black/10 sm:min-h-[440px] sm:p-10 dark:ring-white/15"
    >
      <div className="relative z-10 flex items-center justify-between gap-4">
        <span className="inline-flex items-center rounded-full bg-[#111216]/85 px-3 py-1 font-mono text-[11px] font-medium tracking-[0.16em] text-[#f4f4f6] uppercase backdrop-blur-xs">
          Lumivo Optics
        </span>
        <span className="rounded-full bg-[#111216]/80 px-3 py-1 font-mono text-[11px] tracking-[0.12em] text-[#d4d6dc]">
          SERIES 04
        </span>
      </div>

      <div className="relative z-10 mt-auto max-w-md rounded-xl bg-[#111216]/85 p-5 backdrop-blur-xs sm:p-6">
        <p className="font-mono text-xs tracking-[0.16em] text-[#f7a8f2] uppercase">
          Refractive study
        </p>
        <h3 className="mt-2 text-2xl font-semibold tracking-[-0.025em] text-white sm:text-3xl">
          Light, cut into intervals.
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-[#d4d6de]">
          A single-pass cylindrical lens shader that turns slow drifting color fields into tactile ribbed glass.
        </p>
      </div>
    </FlutedGradient>
  );
}

const SCENE_LIST: { id: FlutedScene; label: string; note: string }[] = [
  { id: "wave", label: "Wave", note: "Diagonal cream contour over magenta, orange and near-black." },
  { id: "sun", label: "Sun", note: "Diffused coral-orange orb dissolving into calm studio grey." },
  { id: "beam", label: "Beam", note: "Electric magenta light cone through dark architectural glass." },
  { id: "mesh", label: "Mesh", note: "Chartreuse and periwinkle ribbons pulsing on obsidian." },
];

/**
 * Interactive studio explorer for switching between all four scenes, toggling glass relief,
 * and testing chromatic dispersion split from 0 to 3 px.
 */
export function Scenes() {
  const [scene, setScene] = useState<FlutedScene>("wave");
  const [split, setSplit] = useState(1.6);
  const [ribbed, setRibbed] = useState(true);

  const active = SCENE_LIST.find((s) => s.id === scene) ?? SCENE_LIST[0];

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4">
      <FlutedGradient
        scene={scene}
        strength={ribbed ? 0.95 : 0}
        split={split}
        ribWidth={13}
        className="flex min-h-[300px] items-end rounded-2xl p-5 ring-1 ring-black/10 sm:min-h-[340px] sm:p-6 dark:ring-white/15"
      >
        <div className="relative z-10 rounded-lg bg-[#0d0e12]/88 px-4 py-3 text-white backdrop-blur-xs">
          <p className="text-sm font-semibold tracking-tight">{active.label}</p>
          <p className="mt-0.5 text-xs text-[#d6d8e0]">{active.note}</p>
        </div>
      </FlutedGradient>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3 text-foreground">
        <div role="group" aria-label="Fluted scene" className="flex flex-wrap items-center gap-1.5">
          {SCENE_LIST.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={scene === item.id}
              onClick={() => setScene(item.id)}
              className={cn(
                "min-h-11 cursor-pointer rounded-lg px-3.5 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                scene === item.id
                  ? "bg-foreground text-background"
                  : "bg-muted/60 text-foreground hover:bg-muted",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={ribbed}
            onClick={() => setRibbed((v) => !v)}
            className="min-h-11 cursor-pointer rounded-lg border border-border bg-background px-3.5 text-xs font-medium text-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
          >
            {ribbed ? "Glass: Ribbed" : "Glass: Flat"}
          </button>

          <button
            type="button"
            onClick={() => setSplit((v) => (v >= 2.8 ? 0 : Number((v + 0.8).toFixed(1))))}
            className="min-h-11 cursor-pointer rounded-lg border border-border bg-background px-3.5 font-mono text-xs text-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
          >
            Split: {split.toFixed(1)}px
          </button>
        </div>
      </div>
    </div>
  );
}
