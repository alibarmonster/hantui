"use client";

import { useRef, useState } from "react";
import { ArrowRight, Calendar, Layers, Sparkles, Users } from "lucide-react";
import { getPlaceholderBrand, PlaceholderLogo } from "@/components/site/placeholder-logos";
import {
  CrossStitchField,
  type CrossStitchBarItem,
} from "@/components/ui/cross-stitch-field/cross-stitch-field";

const WEEKLY_HOURS: readonly CrossStitchBarItem[] = [
  { label: "Mon", value: 18 },
  { label: "Tue", value: 34 },
  { label: "Wed", value: 26 },
  { label: "Thu", value: 48 },
  { label: "Fri", value: 39 },
];

const METER_PRESETS = [12, 24, 36] as const;

/** Brightloom embroidery showcase: valley hero with prompt, interactive meter, bars card and stitched wordmark. */
export function Default() {
  const clearBoxRef = useRef<HTMLDivElement>(null);
  const [prompt, setPrompt] = useState("Prepare our winter studio handbook with editorial and craft teams by November 18");
  const [queued, setQueued] = useState(false);
  const [minutes, setMinutes] = useState<number>(12);
  const brightloom = getPlaceholderBrand("Brightloom");

  return (
    <div className="@container mx-auto flex w-full max-w-5xl flex-col gap-5">
      {/* 1. Valley hero */}
      <CrossStitchField
        mode="field"
        shape="valley"
        clear={clearBoxRef}
        className="flex min-h-[600px] flex-col justify-between rounded-2xl border border-border text-foreground"
      >
        <header className="flex items-center justify-between gap-4 border-b border-border/50 px-5 py-4 @md:px-8">
          <PlaceholderLogo brand={brightloom} className="text-base text-foreground" />
          <nav aria-label="Primary" className="hidden items-center gap-1.5 @md:flex">
            {["About", "Studio", "Templates"].map((item) => (
              <span
                key={item}
                className="rounded-md bg-card/85 px-2.5 py-1 text-xs font-medium text-card-foreground"
              >
                {item}
              </span>
            ))}
          </nav>
          <button
            type="button"
            className="inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-3.5 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            Sign in
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </button>
        </header>

        <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-start px-4 pt-10 pb-24 text-center @md:px-8">
          <div ref={clearBoxRef} className="flex w-full flex-col items-center">
            <p className="mb-2.5 text-xs font-medium tracking-[0.14em] text-muted-foreground uppercase">
              Threads, notes and schedules
            </p>
            <h2 className="font-serif text-3xl font-medium tracking-tight text-foreground @md:text-5xl">
              Every small step
              <span className="block text-muted-foreground">stitched into one place</span>
            </h2>
            <p className="mt-3 max-w-md text-sm text-muted-foreground">
              Tell Brightloom what your crew is weaving next. Boards, calendars and shared briefs line up automatically.
            </p>

            <div
              className="mt-6 w-full rounded-xl border border-border bg-card p-3.5 text-left text-card-foreground shadow-sm @md:p-4"
            >
              <label htmlFor="brightloom-prompt" className="sr-only">
                Describe your project
              </label>
              <textarea
                id="brightloom-prompt"
                rows={2}
                value={prompt}
                onChange={(event) => {
                  setPrompt(event.target.value);
                  setQueued(false);
                }}
                className="w-full resize-none bg-transparent text-sm leading-relaxed text-card-foreground placeholder:text-muted-foreground focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring"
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
                    4 people
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setQueued(true)}
                  className="inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-4 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  {queued ? "Draft stitched" : "Build my plan"}
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
          <p className="sr-only" aria-live="polite">
            {queued ? "Brightloom workspace outline ready." : ""}
          </p>
        </div>
      </CrossStitchField>

      {/* 2. Meter + Bars cards */}
      <div className="grid grid-cols-1 gap-5 @2xl:grid-cols-2">
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-5 text-card-foreground">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Weekly check-in rhythm
              </p>
              <div className="flex items-center gap-1">
                {METER_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setMinutes(preset)}
                    aria-pressed={minutes === preset}
                    className={`min-h-10 min-w-10 rounded-md px-2.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring ${
                      minutes === preset
                        ? "bg-primary text-primary-foreground"
                        : "bg-secondary text-secondary-foreground hover:bg-accent"
                    }`}
                  >
                    {preset}m
                  </button>
                ))}
              </div>
            </div>
            <p className="mt-1 text-sm font-medium text-foreground">
              {minutes} minutes now, {60 - minutes} back
            </p>
          </div>

          <CrossStitchField
            mode="meter"
            value={minutes}
            total={60}
            cell={24}
            label={`${minutes} minutes now, ${60 - minutes} minutes back out of 60`}
            className="h-32 w-full rounded-xl border border-border"
          />

          <p className="text-xs text-muted-foreground">
            Sample data. Switch presets to watch changed rows unpick and sew back in.
          </p>
        </div>

        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-5 text-card-foreground">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Tasks wrapped per day
              </p>
              <p className="mt-1 text-sm font-medium text-foreground">165 closed this week</p>
            </div>
            <span className="text-xs text-muted-foreground">Sample data</span>
          </div>

          <CrossStitchField
            mode="bars"
            data={WEEKLY_HOURS}
            cell={20}
            label="Weekly tasks wrapped: Mon 18, Tue 34, Wed 26, Thu 48, Fri 39"
            className="h-56 w-full rounded-xl border border-border"
          />

          <div className="grid grid-cols-5 text-center text-xs text-muted-foreground">
            {WEEKLY_HOURS.map((item) => (
              <span key={item.label}>{item.label}</span>
            ))}
          </div>
        </div>
      </div>

      {/* 3. Stitched Brightloom wordmark */}
      <div className="rounded-2xl border border-border bg-card p-4 text-card-foreground">
        <CrossStitchField
          mode="word"
          text="Bright·loom"
          label="Brightloom"
          className="h-32 w-full rounded-xl border border-border @sm:h-36"
        />
      </div>
    </div>
  );
}

/** Overhead `arch` banner and `gather` mode lining loose stitches around a center mark. */
export function ArchAndGather() {
  const targetRef = useRef<HTMLButtonElement>(null);

  return (
    <div data-theme="dark" className="@container mx-auto flex w-full max-w-4xl flex-col gap-5">
      <CrossStitchField
        mode="field"
        shape="arch"
        className="flex min-h-72 flex-col items-center justify-end rounded-2xl border border-[#24344d] px-6 pt-24 pb-10 text-center text-[#f4ede0]"
      >
        <p className="text-xs font-medium tracking-[0.14em] text-[#9eb4cc] uppercase">Get started</p>
        <h3 className="mt-2 font-serif text-3xl font-medium tracking-tight text-[#f4ede0] @md:text-4xl">
          Bring the whole studio into one thread
        </h3>
        <p className="mt-2 max-w-md text-sm text-[#b7c8db]">
          Free for groups up to five. Set up in an afternoon with zero migration fuss.
        </p>
      </CrossStitchField>

      <CrossStitchField
        mode="gather"
        target={targetRef}
        label="Loose stitches gathering into rows around the Brightloom mark"
        className="flex min-h-56 cursor-pointer items-center justify-center rounded-2xl border border-[#24344d] p-6 text-[#f4ede0]"
      >
        <button
          ref={targetRef}
          type="button"
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#3a5275] bg-[#0f1726]/90 px-4 text-xs font-medium text-[#f4ede0] transition-colors hover:border-[#86d6dc] focus-visible:ring-2 focus-visible:ring-[#f4923b] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0f1726]"
        >
          <Sparkles className="size-3.5 text-[#f4923b]" aria-hidden="true" />
          Scatter and re-gather
        </button>
      </CrossStitchField>
    </div>
  );
}

/** Warm linen light-theme specimen showing `hill` and `border` silhouettes. */
export function LightLinen() {
  return (
    <div data-theme="light" className="@container mx-auto grid w-full max-w-4xl grid-cols-1 gap-4 @md:grid-cols-2">
      <CrossStitchField
        mode="field"
        shape="hill"
        seed={3}
        className="flex min-h-60 items-start rounded-2xl border border-[#dcd4c4] p-5 text-[#16294a]"
      >
        <div>
          <p className="text-xs font-medium tracking-wide text-[#495a73] uppercase">Hill silhouette</p>
          <p className="mt-1 text-base font-semibold">Warm indigo sashiko on natural linen</p>
        </div>
      </CrossStitchField>

      <CrossStitchField
        mode="field"
        shape="border"
        seed={7}
        className="flex min-h-60 items-center justify-center rounded-2xl border border-[#dcd4c4] p-8 text-center text-[#16294a]"
      >
        <div className="rounded-xl bg-[#f6f2e8]/95 px-4 py-3">
          <p className="text-xs font-medium tracking-wide text-[#495a73] uppercase">Border frame</p>
          <p className="mt-1 text-sm font-semibold">Open calm center framed by stitches</p>
        </div>
      </CrossStitchField>
    </div>
  );
}
