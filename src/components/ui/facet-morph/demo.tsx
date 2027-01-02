"use client";

import { useState } from "react";
import { FacetMorph, type FacetShapeId } from "@/components/ui/facet-morph/facet-morph";
import { cn } from "@/lib/utils";

interface NamePreset {
  readonly word: string;
  readonly tag: string;
  readonly shape: FacetShapeId;
}

const QUORVEX_WORDS: readonly NamePreset[] = [
  { word: "Bracken", tag: "Quick study", shape: "hare" },
  { word: "Pelag", tag: "Deep archive", shape: "whale" },
  { word: "Aloft", tag: "Field launch", shape: "balloon" },
  { word: "Kodiak", tag: "Heavy store", shape: "bear" },
  { word: "Sloop", tag: "Open transit", shape: "boat" },
  { word: "Plume", tag: "Paper fold", shape: "crane" },
];

/** Default studio stage cycling through all six folded-paper solids. */
export function Default() {
  return (
    <div className="mx-auto w-full max-w-[460px]">
      <FacetMorph className="rounded-xl" />
    </div>
  );
}

/** Quorvex name generator: choosing a generated word morphs the controlled solid. */
export function NameGenerator() {
  const [selected, setSelected] = useState<NamePreset>(QUORVEX_WORDS[0]);

  return (
    <div className="mx-auto grid w-full max-w-3xl gap-4 rounded-xl border border-white/12 bg-[#09090b] p-4 text-[#f5f5f3] sm:grid-cols-[1.1fr_0.9fr] sm:p-5">
      <FacetMorph
        shape={selected.shape}
        autoplay={false}
        onShapeChange={(nextId) => {
          const match = QUORVEX_WORDS.find((entry) => entry.shape === nextId);
          if (match) setSelected(match);
        }}
        className="rounded-lg border-white/10"
      />

      <div className="flex flex-col justify-between gap-4 py-1">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex bg-[#f5f5f3] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[#09090b]">
              Quorvex
            </span>
            <span className="font-mono text-[11px] text-white/60">Name studio</span>
          </div>
          <p className="text-lg font-medium tracking-tight text-[#f5f5f3]">
            {selected.word}
          </p>
          <p className="text-xs text-white/70">
            Pick a candidate mark to fold the sheet into its matching silhouette.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Quorvex candidate names">
          {QUORVEX_WORDS.map((entry) => {
            const active = entry.word === selected.word;
            return (
              <button
                key={entry.word}
                type="button"
                aria-pressed={active}
                onClick={() => setSelected(entry)}
                className={cn(
                  "flex min-h-11 flex-col items-start justify-center rounded-md border px-3 py-2 text-left transition-colors focus-visible:ring-2 focus-visible:ring-white/85",
                  active
                    ? "border-[#f5f5f3] bg-[#f5f5f3] text-[#09090b]"
                    : "border-white/15 bg-white/[0.03] text-[#f5f5f3] hover:border-white/40 hover:bg-white/[0.07]",
                )}
              >
                <span className="font-mono text-xs font-semibold leading-tight">
                  {entry.word}
                </span>
                <span
                  className={cn(
                    "font-mono text-[10px] leading-tight",
                    active ? "text-[#09090b]/75" : "text-white/60",
                  )}
                >
                  {entry.tag}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between border-t border-white/12 pt-3 font-mono text-[10px] uppercase tracking-[0.12em] text-white/60">
          <span>Mark · {selected.shape}</span>
          <span>64 faces</span>
        </div>
      </div>
    </div>
  );
}

/** Three folded-paper solids turning side by side without rings. */
export function Trio() {
  return (
    <div className="mx-auto grid w-full max-w-4xl grid-cols-1 gap-3 rounded-xl border border-white/12 bg-[#09090b] p-3 sm:grid-cols-3">
      <FacetMorph
        defaultShape="crane"
        autoplay={false}
        rings={[]}
        speed={0.85}
        className="min-h-[220px] rounded-lg border-white/10"
      />
      <FacetMorph
        defaultShape="bear"
        autoplay={false}
        rings={[]}
        speed={0.95}
        className="min-h-[220px] rounded-lg border-white/10"
      />
      <FacetMorph
        defaultShape="whale"
        autoplay={false}
        rings={[]}
        speed={0.9}
        className="min-h-[220px] rounded-lg border-white/10"
      />
    </div>
  );
}
