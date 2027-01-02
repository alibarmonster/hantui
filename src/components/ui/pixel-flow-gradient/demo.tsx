"use client";

import { useRef, useState } from "react";
import { ArrowRight, Calendar, Layers, Users } from "lucide-react";
import { getPlaceholderBrand, PlaceholderLogo } from "@/components/site/placeholder-logos";
import {
  PixelFlowGradient,
  type PixelFlowLook,
} from "@/components/ui/pixel-flow-gradient/pixel-flow-gradient";

const TILES: readonly { look: PixelFlowLook; title: string; note: string }[] = [
  { look: "strata", title: "Strata", note: "Stepped layers with drop events" },
  { look: "ember", title: "Ember", note: "Heat-driven round dots" },
  { look: "dune", title: "Dune", note: "Seamed tiles and wandering light" },
  { look: "cells", title: "Cells", note: "Clumping dots with glowing cores" },
];

/** All four seamless square looks side by side. Click any tile to inject a drop. */
export function Default() {
  return (
    <div className="@container mx-auto w-full max-w-4xl">
      <div className="grid grid-cols-1 gap-4 @sm:grid-cols-2 @2xl:grid-cols-4">
        {TILES.map((tile, index) => (
          <figure key={tile.look} className="flex flex-col gap-2">
            <PixelFlowGradient
              look={tile.look}
              seed={index + 1}
              className="aspect-square min-h-0 w-full cursor-pointer rounded-xl border border-border"
            />
            <figcaption className="flex flex-col px-0.5">
              <span className="text-sm font-medium text-foreground">{tile.title}</span>
              <span className="text-xs text-muted-foreground">{tile.note}</span>
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}

/** `valley` look as a full hero for Nimbra, carving a clear calm pocket around the prompt box. */
export function ValleyHero() {
  const clearBoxRef = useRef<HTMLDivElement>(null);
  const [prompt, setPrompt] = useState("Map out the autumn studio release with design and engineering by October 14");
  const [submitted, setSubmitted] = useState(false);
  const nimbra = getPlaceholderBrand("Nimbra");

  return (
    <div className="@container mx-auto w-full max-w-5xl">
      <PixelFlowGradient
        look="valley"
        loop={18}
        clear={clearBoxRef}
        className="flex min-h-[600px] flex-col justify-between rounded-2xl border border-border bg-background text-foreground"
      >
        <header className="flex items-center justify-between gap-4 border-b border-border/60 px-5 py-4 @md:px-8">
          <PlaceholderLogo brand={nimbra} className="text-base text-foreground" />
          <nav aria-label="Primary" className="hidden items-center gap-1.5 @md:flex">
            {["Overview", "Workflows", "Docs"].map((item) => (
              <span
                key={item}
                className="rounded-md bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground"
              >
                {item}
              </span>
            ))}
          </nav>
          <button
            type="button"
            className="inline-flex min-h-11 items-center gap-2 rounded-md bg-foreground px-3.5 text-xs font-medium text-background transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            Sign in
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </button>
        </header>

        <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-start px-4 pt-10 pb-24 text-center @md:px-8">
          <div ref={clearBoxRef} className="flex w-full flex-col items-center">
            <p className="mb-3 text-xs font-medium tracking-[0.14em] text-muted-foreground uppercase">
              Plans, notes and schedules
            </p>
            <h2 className="text-3xl font-semibold tracking-tight text-foreground @md:text-5xl">
              Keep every release
              <span className="block text-muted-foreground">in one steady stream</span>
            </h2>
            <p className="mt-3 max-w-md text-sm text-muted-foreground">
              Describe what Nimbra should set up. Boards, checklists and team milestones assemble in one calm space.
            </p>

            <div
              className="mt-7 w-full rounded-xl border border-border bg-card p-3.5 text-left text-card-foreground shadow-sm @md:p-4"
            >
              <label htmlFor="nimbra-prompt" className="sr-only">
                Describe your project
              </label>
              <textarea
                id="nimbra-prompt"
                rows={2}
                value={prompt}
                onChange={(event) => {
                  setPrompt(event.target.value);
                  setSubmitted(false);
                }}
                className="w-full resize-none bg-transparent text-sm leading-relaxed text-card-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:rounded-sm"
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1 rounded-md bg-secondary px-2 py-1 text-secondary-foreground">
                    <Layers className="size-3.5" aria-hidden="true" />
                    Board
                  </span>
                  <span className="inline-flex items-center gap-1 px-1.5 py-1">
                    <Calendar className="size-3.5" aria-hidden="true" />
                    Timeline
                  </span>
                  <span className="inline-flex items-center gap-1 px-1.5 py-1">
                    <Users className="size-3.5" aria-hidden="true" />
                    5 people
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSubmitted(true)}
                  className="inline-flex min-h-11 items-center gap-2 rounded-md bg-foreground px-4 text-xs font-medium text-background transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  {submitted ? "Plan queued" : "Build my plan"}
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
          <p className="sr-only" aria-live="polite">
            {submitted ? "Sample workspace ready for Nimbra." : ""}
          </p>
        </div>
      </PixelFlowGradient>
    </div>
  );
}

/** Calm low-contrast surface with a 20-second loop suitable behind readable foreground cards. */
export function CalmBackground() {
  return (
    <div className="@container mx-auto w-full max-w-3xl">
      <PixelFlowGradient
        look="dune"
        loop={20}
        calm
        className="flex min-h-64 items-center justify-center rounded-2xl border border-border p-6"
      >
        <div className="max-w-md rounded-xl border border-border bg-card/95 p-5 text-card-foreground shadow-sm">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Calm mode</p>
          <h3 className="mt-1 text-lg font-semibold tracking-tight">Low-contrast background flow</h3>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Contrast softens and drop events pause so foreground typography stays well above 4.5:1 across themes.
          </p>
        </div>
      </PixelFlowGradient>
    </div>
  );
}
