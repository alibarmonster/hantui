"use client";

import { useState } from "react";
import { Pause, Play, Shuffle } from "lucide-react";
import { PlaceholderLogo, getPlaceholderBrand } from "@/components/site/placeholder-logos";
import { HalftoneBloom } from "@/components/ui/halftone-bloom/halftone-bloom";
import {
  ParticleLensCard,
  type ParticleLensTone,
} from "@/components/ui/particle-lens-card/particle-lens-card";
import { cn } from "@/lib/utils";

const TONES: readonly { id: ParticleLensTone; label: string }[] = [
  { id: "auto", label: "Auto" },
  { id: "plum", label: "Plum" },
  { id: "indigo", label: "Indigo" },
  { id: "blue", label: "Blue" },
];

const CYCLE_ORDER: readonly ParticleLensTone[] = ["plum", "indigo", "blue", "auto"];

const TESSALY = getPlaceholderBrand("Tessaly");

/**
 * Tessaly's paired system cards ("Route planner" in `field` mode and "Memory lens" in `lens`
 * mode) resting over a shared `HalftoneBloom` field backdrop, with tone, seed, activity and pause
 * controls below.
 */
export function Default() {
  const [tone, setTone] = useState<ParticleLensTone>("auto");
  const [seed, setSeed] = useState(258);
  const [level, setLevel] = useState(0.55);
  const [paused, setPaused] = useState(false);
  const [exportCount, setExportCount] = useState(0);

  const cycleTone = () => {
    setTone((current) => {
      const idx = CYCLE_ORDER.indexOf(current);
      return CYCLE_ORDER[(idx + 1) % CYCLE_ORDER.length];
    });
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-4">
      <HalftoneBloom
        variant="field"
        petals={6}
        seed={seed + 7}
        paused={paused}
        interactive={false}
        className="min-h-0 rounded-2xl border border-border/70 p-4 sm:p-7"
      >
        <div className="relative z-10 grid grid-cols-1 gap-5 md:grid-cols-2 md:items-stretch">
          <ParticleLensCard
            variant="field"
            title="Route planner"
            tag="export_run"
            statement="Active scheduling"
            description="Continuous trace of branch selection and worker handoffs across Tessaly studio nodes."
            tone={tone}
            level={level}
            seed={seed}
            paused={paused}
            log={[
              { text: "{ Opening Tessaly route table… }", role: "step" },
              { text: "{ Weighing branch depth for 14 ms target. }", role: "info" },
              { text: "{ Worker checkpoints synchronized. }", role: "ok" },
              { text: "{ Run transcript ready for export. }", role: "link" },
            ]}
            action={{
              label: exportCount > 0 ? `Exported trace #${exportCount}` : "Export route trace",
              onClick: () => setExportCount((c) => c + 1),
            }}
          />

          <ParticleLensCard
            variant="lens"
            title="Memory lens"
            tag="Latent map"
            statement="Watching how an answer takes shape."
            tone={tone}
            level={level}
            seed={seed}
            paused={paused}
            log={[
              { text: "Pathway trace initialized.", role: "ok" },
              {
                text: "Folding context across 12 active nodes. Tessaly resolves candidate paths without stalling.",
                role: "info",
              },
            ]}
            action={{
              label: "Cycle ink tone",
              onClick: cycleTone,
            }}
          />
        </div>
      </HalftoneBloom>

      {/* Interactive inspector bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3.5 text-card-foreground lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <PlaceholderLogo brand={TESSALY} className="text-xs text-text-secondary" />
          <div
            role="group"
            aria-label="Ink tone"
            className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-surface p-1"
          >
            {TONES.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={tone === item.id}
                onClick={() => setTone(item.id)}
                className={cn(
                  "min-h-10 cursor-pointer rounded-md px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11",
                  tone === item.id
                    ? "bg-background text-foreground shadow-xs"
                    : "text-text-secondary hover:text-foreground",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex min-h-10 items-center gap-2.5 px-1 text-xs font-medium text-foreground pointer-coarse:min-h-11">
            <span className="shrink-0 font-mono text-[11px] uppercase text-text-secondary">
              Activity
            </span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(level * 100)}
              onChange={(event) => setLevel(Number(event.target.value) / 100)}
              aria-label="Thread activity"
              className="h-2 w-24 cursor-pointer accent-foreground sm:w-28"
            />
            <span className="w-8 text-right font-mono text-[11px] tabular-nums text-text-secondary">
              {Math.round(level * 100)}%
            </span>
          </label>

          <button
            type="button"
            onClick={() => setSeed((s) => s + 17)}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-input bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11"
          >
            <Shuffle className="size-3.5" aria-hidden="true" />
            New seed
          </button>

          <button
            type="button"
            aria-pressed={paused}
            onClick={() => setPaused((p) => !p)}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-input bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11"
          >
            {paused ? (
              <Play className="size-3.5" aria-hidden="true" />
            ) : (
              <Pause className="size-3.5" aria-hidden="true" />
            )}
            {paused ? "Resume" : "Pause"}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Standalone default `<ParticleLensCard />` showing the out-of-the-box lens specimen and optional
 * polite live-region announcements.
 */
export function Standalone() {
  const [live, setLive] = useState(false);

  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-3">
      <ParticleLensCard live={live} />

      <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-3.5 py-2 text-xs">
        <span className="text-text-secondary">Polite log announcements</span>
        <button
          type="button"
          role="switch"
          aria-checked={live}
          onClick={() => setLive((v) => !v)}
          className={cn(
            "inline-flex min-h-10 cursor-pointer items-center rounded-lg border px-3 font-mono text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11",
            live
              ? "border-foreground bg-foreground text-background"
              : "border-input bg-background text-foreground hover:bg-surface",
          )}
        >
          {live ? "Live: on" : "Live: off"}
        </button>
      </div>
    </div>
  );
}
