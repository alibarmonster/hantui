"use client";

import { useRef, useState } from "react";
import {
  CableSpoolScroll,
  type CableSpoolStop,
} from "@/components/ui/cable-spool-scroll/cable-spool-scroll";
import { PlaceholderLogo, getPlaceholderBrand } from "@/components/site/placeholder-logos";
import { cn } from "@/lib/utils";

const FERNWICK = getPlaceholderBrand("Fernwick");

const FERNWICK_STOPS: readonly CableSpoolStop[] = [
  {
    id: "bindery",
    title: "Packed at the Fernwick bindery",
    content: (
      <p>
        Every notebook and seed packet is checked by hand, wrapped in waxed kraft paper, and tagged
        with a batch slip before the afternoon courier arrives.
      </p>
    ),
  },
  {
    id: "evening-van",
    title: "Scanned onto the evening van",
    content: (
      <p>
        Our local driver collects the crate at 17:30. Once the barcode clicks in, the manifest opens
        and your route locks into the dispatch sheet.
      </p>
    ),
  },
  {
    id: "regional-depot",
    title: "Sorted at the regional depot",
    content: (
      <p>
        Overnight conveyors weigh the parcel, group it by postal district, and transfer it into the
        early line-haul cage bound for your side of town.
      </p>
    ),
  },
  {
    id: "cargo-bike",
    title: "Out on the morning cargo bike",
    content: (
      <p>
        For local streets, the final three miles travel quietly by electric cargo bike. You receive
        a two-hour delivery window before the rider leaves the yard.
      </p>
    ),
  },
  {
    id: "doorstep",
    title: "Signed at your doorstep",
    content: (
      <p>
        The parcel lands dry and upright on the step, the route clip latches closed on the manifest,
        and the delivery note arrives in your inbox.
      </p>
    ),
  },
];

/**
 * Full page-scroll story for Fernwick ("How a parcel gets here") in five stops, paying out cable
 * directly from the isometric spool as you scroll down the page.
 */
export function Default() {
  const [activeIndex, setActiveIndex] = useState(0);
  const current = FERNWICK_STOPS[activeIndex] ?? FERNWICK_STOPS[0];

  return (
    <div className="mx-auto w-full max-w-4xl">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div>
          <div className="flex items-center gap-2.5 text-sm text-foreground">
            <PlaceholderLogo brand={FERNWICK} />
            <span className="font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
              Dispatch guide
            </span>
          </div>
          <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            How a parcel gets here
          </h2>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-muted-foreground">
            Scroll to unwind the line from workshop to doorstep, or select any stop to jump straight
            there.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-1.5 font-mono text-xs text-foreground">
          <span className="tabular-nums text-muted-foreground">
            {String(activeIndex + 1).padStart(2, "0")}/{String(FERNWICK_STOPS.length).padStart(2, "0")}
          </span>
          <span className="max-w-[180px] truncate">{current.title}</span>
        </div>
      </div>

      <CableSpoolScroll
        stops={FERNWICK_STOPS}
        navLabel="How a parcel gets here"
        onStopChange={(_, index) => setActiveIndex(index)}
      />
    </div>
  );
}

/**
 * Contained variant bound to its own scrolling viewport via `target`, keeping the full spool,
 * unwinding cable, clips and socket interactive inside a fixed-height panel.
 */
export function ScrollingBox() {
  const boxRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  return (
    <div className="mx-auto w-full max-w-3xl overflow-hidden rounded-2xl border border-border bg-background">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2.5">
          <PlaceholderLogo brand={FERNWICK} className="text-sm text-foreground" />
          <span className="text-xs font-medium text-muted-foreground">How a parcel gets here</span>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            Stop {activeIndex + 1} of {FERNWICK_STOPS.length}
          </span>
          <button
            type="button"
            onClick={() => {
              const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
              boxRef.current?.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
            }}
            className="min-h-11 cursor-pointer rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          >
            Rewind
          </button>
        </div>
      </div>

      <div
        ref={boxRef}
        tabIndex={0}
        role="region"
        aria-label="Scrollable Fernwick parcel journey"
        className="relative h-[520px] overflow-y-auto overscroll-contain outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <CableSpoolScroll
          target={boxRef}
          stops={FERNWICK_STOPS}
          navLabel="Parcel stops inside scroll box"
          onStopChange={(_, index) => setActiveIndex(index)}
        />
      </div>
    </div>
  );
}

const SWATCHES = [
  {
    id: "stone",
    label: "Warm stone",
    ink: undefined,
    body: undefined,
    highlight: undefined,
  },
  {
    id: "sage",
    label: "Sage ink",
    ink: "#17221d",
    body: "#dce5de",
    highlight: "#f3d85b",
  },
  {
    id: "slate",
    label: "Slate amber",
    ink: "#18212b",
    body: "#cdd8e1",
    highlight: "#f6be58",
  },
] as const;

/**
 * Controlled `progress` scrubber demonstrating spool rotation, 24-to-1 winding payout, clip
 * latching, socket connection and custom color overrides without page scrolling.
 */
export function Controlled() {
  const [progress, setProgress] = useState(0.55);
  const [swatchIndex, setSwatchIndex] = useState(0);
  const [activeIndex, setActiveIndex] = useState(2);
  const swatch = SWATCHES[swatchIndex];

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3.5 text-card-foreground sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <label className="flex min-h-11 flex-1 items-center gap-3 px-1 text-xs font-medium text-foreground sm:max-w-[280px]">
          <span className="shrink-0 font-mono text-[11px] text-muted-foreground uppercase">
            Payout
          </span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(progress * 100)}
            onChange={(event) => setProgress(Number(event.target.value) / 100)}
            aria-label="Cable payout progress"
            className="h-2 w-full cursor-pointer accent-foreground"
          />
          <span className="w-10 text-right font-mono text-[11px] text-muted-foreground tabular-nums">
            {Math.round(progress * 100)}%
          </span>
        </label>

        <div role="group" aria-label="Color palette" className="flex flex-wrap items-center gap-1.5">
          {SWATCHES.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={swatchIndex === idx}
              onClick={() => setSwatchIndex(idx)}
              className={cn(
                "min-h-11 cursor-pointer rounded-lg px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
                swatchIndex === idx
                  ? "bg-foreground text-background"
                  : "bg-muted text-foreground hover:bg-accent",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
          Stop {activeIndex + 1} / {FERNWICK_STOPS.length}
        </span>
      </div>

      <div className="rounded-2xl border border-border bg-background">
        <CableSpoolScroll
          stops={FERNWICK_STOPS}
          progress={progress}
          ink={swatch.ink}
          body={swatch.body}
          highlight={swatch.highlight}
          navLabel="Controlled parcel stops"
          onStopChange={(_, index) => setActiveIndex(index)}
        />
      </div>
    </div>
  );
}
