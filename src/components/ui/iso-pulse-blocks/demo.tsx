"use client";

import { useState } from "react";
import { ArrowRight, RotateCcw } from "lucide-react";
import {
  DEFAULT_HUB_SOURCES,
  IsoPulseBlocks,
  type IsoPulseSource,
} from "@/components/ui/iso-pulse-blocks/iso-pulse-blocks";

/** Corvane feature sections pairing the rising `steps` blocks and the wired `hub` cube. */
export function Default() {
  const [approved, setApproved] = useState(false);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <section className="grid items-center gap-6 overflow-hidden rounded-2xl border border-border bg-surface p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <div className="flex flex-col items-start gap-4">
          <span className="rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium text-muted-foreground">
            Corvane Workflow
          </span>
          <h3 className="text-3xl font-medium tracking-[-0.025em] text-balance text-foreground sm:text-4xl">
            We draft it.
            <br />
            You let it out.
          </h3>
          <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
            Every reply is prepared in your house style. Nothing leaves the queue until you give the final nod.
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setApproved((prev) => !prev)}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              {approved ? "Reset approval" : "Approve release"}
              {approved ? <RotateCcw className="size-4" aria-hidden="true" /> : <ArrowRight className="size-4" aria-hidden="true" />}
            </button>
          </div>
        </div>
        <IsoPulseBlocks
          scene="steps"
          approve
          approved={approved}
          onApprove={() => setApproved((prev) => !prev)}
          className="border-0"
        />
      </section>

      <section
        className="grid items-center gap-6 overflow-hidden rounded-2xl p-6 text-white sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]"
        style={{ backgroundColor: "#1644cf" }}
      >
        <div className="flex flex-col items-start gap-4">
          <span className="rounded-md bg-white/15 px-2.5 py-1 text-xs font-medium text-white/90">
            Corvane Integrations
          </span>
          <h3 className="text-3xl font-medium tracking-[-0.025em] text-balance text-white sm:text-4xl">
            Your tools,
            <br />
            one table.
          </h3>
          <p className="max-w-sm text-sm leading-relaxed text-white/80">
            Calendar, inbox, and team threads feed a single daily plan. Hover any floor icon to send a live signal up the cube.
          </p>
        </div>
        <IsoPulseBlocks scene="hub" className="rounded-xl" />
      </section>
    </div>
  );
}

/** Standalone `steps` stage with default props, looping every 900 ms. */
export function StepsLoop() {
  return (
    <div className="mx-auto w-full max-w-2xl">
      <IsoPulseBlocks scene="steps" />
    </div>
  );
}

/** Interactive `hub` scene where sources can be connected or disconnected live. */
export function HubConnections() {
  const [sources, setSources] = useState<readonly IsoPulseSource[]>(DEFAULT_HUB_SOURCES);

  const toggleSource = (id: string) => {
    setSources((prev) =>
      prev.map((src) => (src.id === id ? { ...src, connected: src.connected === false } : src)),
    );
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-3">
      <IsoPulseBlocks scene="hub" sources={sources} />
      <div className="flex flex-wrap items-center justify-center gap-2">
        {sources.map((src) => {
          const connected = src.connected !== false;
          return (
            <button
              key={src.id}
              type="button"
              aria-pressed={connected}
              onClick={() => toggleSource(src.id)}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <span
                aria-hidden="true"
                className={connected ? "size-2 rounded-full bg-primary" : "size-2 rounded-full border border-muted-foreground"}
              />
              {src.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
