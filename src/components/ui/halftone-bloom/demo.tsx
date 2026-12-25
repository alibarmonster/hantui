"use client";

import { useState } from "react";
import { Check, Link2, Pause, Play, RefreshCw } from "lucide-react";
import {
  HalftoneBloom,
  SelectionFrame,
  type HalftoneBloomVariant,
} from "@/components/ui/halftone-bloom/halftone-bloom";
import { cn } from "@/lib/utils";

const SPARKLINE_SERIES = [
  [82, 46, 34, 58, 74, 48, 30, 52, 68, 70, 72],
  [54, 62, 48, 70, 64, 52, 76, 68, 82, 78, 84],
];

function buildSparklinePath(values: readonly number[], width: number, height: number): string {
  if (values.length < 2) return "";
  const stepX = width / (values.length - 1);
  const pts = values.map((v, i) => ({
    x: i * stepX,
    y: height - (v / 100) * (height - 10) - 5,
  }));
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const midX = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C ${midX} ${p0.y.toFixed(1)}, ${midX} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

/**
 * Editorial showcase pairing the flower poster ("Nimbra / v 2.0"), the orbital ring study
 * inside standalone `SelectionFrame` guides, and a live stat card over a full-bleed `field` crop.
 */
export function Default() {
  const [pinned, setPinned] = useState(false);
  const [seriesIndex, setSeriesIndex] = useState(0);
  const spark = SPARKLINE_SERIES[seriesIndex];
  const score = seriesIndex === 0 ? "0.84" : "0.91";
  const delta = seriesIndex === 0 ? "+0.06" : "+0.13";
  const path = buildSparklinePath(spark, 184, 54);

  return (
    <div className="mx-auto grid w-full max-w-5xl grid-cols-1 gap-4 lg:grid-cols-[1.18fr_1fr] lg:items-stretch">
      {/* Left poster: Flower variant with centered paper label */}
      <SelectionFrame className="flex" frameClassName="flex flex-col bg-background">
        <HalftoneBloom
          variant="flower"
          petals={6}
          seed={3}
          className="flex h-full min-h-[460px] flex-col justify-between sm:min-h-[600px]"
        >
          <div className="relative z-10 p-5 sm:p-7">
            <p className="inline-block bg-background/90 px-2 py-0.5 text-sm font-normal tracking-tight text-muted-foreground">
              Botanical Signal Atlas.
            </p>
          </div>

          {/* Centered paper label resting over the flower heart */}
          <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center px-4">
            <div className="pointer-events-auto bg-background px-8 py-4 text-center">
              <p className="text-xl font-medium tracking-[-0.02em] text-foreground">Nimbra</p>
              <p className="mt-1 font-mono text-[11px] tracking-[0.2em] text-muted-foreground uppercase">
                v 2.0
              </p>
            </div>
          </div>

          <div className="relative z-10 max-w-xs p-5 sm:p-7">
            <p className="bg-background/90 px-2 py-1 text-xs leading-relaxed text-muted-foreground">
              Screen-locked ink cells map slow radial folds onto a fixed grid, revealing soft outer fringes and deep inner creases.
            </p>
          </div>
        </HalftoneBloom>
      </SelectionFrame>

      {/* Right column: Ring study above, Stat card over Field below */}
      <div className="grid grid-cols-1 gap-4">
        <SelectionFrame frameClassName="bg-background">
          <HalftoneBloom
            variant="ring"
            seed={7}
            className="flex min-h-[320px] flex-col justify-between sm:min-h-[340px]"
          >
            <div className="relative z-10 p-4 sm:p-5">
              <p className="inline-block bg-background/90 px-1.5 text-lg font-medium tracking-[-0.02em] text-foreground">
                Nimbra
              </p>
              <p className="block w-fit bg-background/90 px-1.5 text-[11px] text-muted-foreground">
                Orbital Ring Study.
              </p>
            </div>

            <div className="relative z-10 p-4 sm:p-5">
              <p className="inline-block bg-background/90 px-1.5 font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                SPECIMEN 02 · HALVANE LAB
              </p>
            </div>
          </HalftoneBloom>
        </SelectionFrame>

        <HalftoneBloom
          variant="field"
          petals={6}
          seed={5}
          className="flex min-h-[310px] items-center justify-center p-5 sm:min-h-[330px] sm:p-7"
        >
          <article className="relative z-10 w-full max-w-[272px] rounded-xl border border-border bg-card p-4 text-card-foreground shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
                SIGNAL · NIMBRA NODE
              </p>
              <span className="font-mono text-[11px] font-medium text-[#2d4fb8] dark:text-[#8eb2ff]">
                {delta}
              </span>
            </div>

            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              <h3 className="text-lg font-semibold tracking-tight text-foreground tabular-nums">
                Match score {score}
              </h3>
              <span className="font-mono text-[11px] text-muted-foreground">7d</span>
            </div>

            {/* Crisp inline sparkline */}
            <div className="mt-3 rounded-lg bg-surface/80 px-2.5 py-2">
              <svg
                viewBox="0 0 184 54"
                className="h-12 w-full overflow-visible text-foreground/75"
                aria-hidden="true"
              >
                <line x1="0" y1="27" x2="184" y2="27" stroke="currentColor" strokeOpacity="0.14" strokeDasharray="2 3" />
                <path d={path} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                <circle
                  cx="184"
                  cy={54 - (spark[spark.length - 1] / 100) * 44 - 5}
                  r="3"
                  className="fill-[#2d4fb8] dark:fill-[#8eb2ff]"
                />
              </svg>
              <span className="sr-only">Seven-day signal sparkline ending at match score {score}.</span>
            </div>

            <div className="mt-3 flex items-center gap-1.5">
              <span className="inline-flex items-center rounded-md bg-[#e8eefc] px-2 py-0.5 font-mono text-[10px] font-semibold tracking-[0.06em] text-[#2443a3] dark:bg-[#1f2d52] dark:text-[#b4ccff]">
                {score} HARMONIC FIT
              </span>
              <span className="font-mono text-[10px] tracking-[0.08em] text-muted-foreground uppercase">
                LIVE GRID
              </span>
            </div>

            <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">
              Outer petal layers hold steady alignment across the sampling window with low phase drift.
            </p>

            <div className="mt-3.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                aria-pressed={pinned}
                onClick={() => setPinned((v) => !v)}
                className={cn(
                  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
                  pinned
                    ? "bg-[#23419e] text-white dark:bg-[#84abff] dark:text-[#0d1529]"
                    : "bg-[#3154be] text-white hover:bg-[#2746a6] dark:bg-[#6e98f8] dark:text-[#0b1326] dark:hover:bg-[#84abff]",
                )}
              >
                {pinned ? <Check className="size-3.5" aria-hidden="true" /> : <Link2 className="size-3.5" aria-hidden="true" />}
                {pinned ? "Pinned" : "Pin trace"}
              </button>

              <button
                type="button"
                onClick={() => setSeriesIndex((i) => (i + 1) % SPARKLINE_SERIES.length)}
                className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-foreground px-3 text-xs font-medium text-background transition-opacity outline-none hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
                Resample
              </button>
            </div>
          </article>
        </HalftoneBloom>
      </div>
    </div>
  );
}

const VARIANTS: { id: HalftoneBloomVariant; label: string }[] = [
  { id: "flower", label: "Flower" },
  { id: "ring", label: "Ring" },
  { id: "field", label: "Field" },
];

/**
 * Interactive explorer for switching between `flower`, `ring` and `field`, scrubbing bloom
 * `progress` from tight bud to full open flower, adjusting petal count and pausing playback.
 */
export function Interactive() {
  const [variant, setVariant] = useState<HalftoneBloomVariant>("flower");
  const [progress, setProgress] = useState<number>(1);
  const [petals, setPetals] = useState<number>(6);
  const [paused, setPaused] = useState(false);

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4">
      <SelectionFrame frameClassName="bg-background">
        <HalftoneBloom
          variant={variant}
          progress={progress}
          petals={petals}
          paused={paused}
          seed={4}
          className="flex min-h-[360px] flex-col justify-between sm:min-h-[420px]"
        >
          <div className="relative z-10 flex items-center justify-between gap-3 p-4 sm:p-5">
            <span className="bg-background/90 px-2 py-0.5 font-mono text-[11px] tracking-[0.14em] text-foreground uppercase">
              {variant} · {Math.round(progress * 100)}%
            </span>
            <span className="bg-background/90 px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
              Move pointer to part ink
            </span>
          </div>
        </HalftoneBloom>
      </SelectionFrame>

      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3.5 text-card-foreground sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div role="group" aria-label="Bloom variant" className="flex flex-wrap items-center gap-1.5">
          {VARIANTS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={variant === item.id}
              onClick={() => setVariant(item.id)}
              className={cn(
                "min-h-11 cursor-pointer rounded-lg px-3.5 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                variant === item.id
                  ? "bg-foreground text-background"
                  : "bg-muted text-foreground hover:bg-accent",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <label className="flex min-h-11 flex-1 items-center gap-3 px-1 text-xs font-medium text-foreground sm:max-w-[220px]">
          <span className="shrink-0 font-mono text-[11px] text-muted-foreground uppercase">Open</span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(progress * 100)}
            onChange={(e) => setProgress(Number(e.target.value) / 100)}
            aria-label="Bloom opening progress"
            className="h-2 w-full cursor-pointer accent-foreground"
          />
          <span className="w-8 text-right font-mono text-[11px] tabular-nums text-muted-foreground">
            {Math.round(progress * 100)}%
          </span>
        </label>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPetals((p) => (p >= 7 ? 5 : p + 1))}
            className="min-h-11 cursor-pointer rounded-lg border border-border bg-background px-3 font-mono text-xs text-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
          >
            Petals: {petals}
          </button>
          <button
            type="button"
            aria-pressed={paused}
            onClick={() => setPaused((p) => !p)}
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
          >
            {paused ? <Play className="size-3.5" aria-hidden="true" /> : <Pause className="size-3.5" aria-hidden="true" />}
            {paused ? "Play" : "Pause"}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Standalone `SelectionFrame` wrapping plain typography and swatch notes with no shader attached.
 */
export function StandaloneFrame() {
  return (
    <div className="mx-auto w-full max-w-md">
      <SelectionFrame frameClassName="bg-card p-6 sm:p-8">
        <p className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
          LAYER 04 · ARTBOARD
        </p>
        <h3 className="mt-2 text-2xl font-semibold tracking-[-0.02em] text-foreground">
          SelectionFrame works on its own.
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Wrap any card, diagram or headline to add eight crisp selection handles and 12 px corner guide lines without horizontal overflow.
        </p>
        <div className="mt-5 flex items-center gap-3 border-t border-border pt-4 font-mono text-[11px] text-muted-foreground">
          <span>W 360</span>
          <span>H AUTO</span>
          <span className="ml-auto text-foreground">8 HANDLES</span>
        </div>
      </SelectionFrame>
    </div>
  );
}
