"use client";

import { useRef, useState } from "react";
import { Pause, Play, Sparkles } from "lucide-react";
import { getPlaceholderBrand, PlaceholderLogo } from "@/components/site/placeholder-logos";
import {
  ArrowFlockField,
  type ArrowFlockPath,
} from "@/components/ui/arrow-flock-field/arrow-flock-field";
import { cn } from "@/lib/utils";

const quorvex = getPlaceholderBrand("Quorvex");
const QuorvexMark = quorvex.Mark;

interface FeedbackTheme {
  label: string;
  count: string;
}

const REQUESTED_THEMES: readonly FeedbackTheme[] = [
  { label: "Faster CSV ledger import", count: "184 notes" },
  { label: "Shared workspace audit log", count: "129 notes" },
  { label: "Offline mobile drafts", count: "92 notes" },
];

const PATH_OPTIONS: readonly { id: ArrowFlockPath; label: string }[] = [
  { id: "wave", label: "Wave" },
  { id: "rise", label: "Rise" },
  { id: "loop", label: "Loop" },
];

/**
 * Light Quorvex hero framed in cobalt blue: a wide twisted wave of arrowheads sweeps beneath
 * the centered headline while a protected clear zone keeps the copy effortless to read.
 */
export function Default() {
  const headlineRef = useRef<HTMLDivElement>(null);
  const [gathered, setGathered] = useState(true);

  return (
    <div className="mx-auto w-full max-w-5xl rounded-2xl bg-[#1e46d6] p-2.5 shadow-sm sm:p-4 dark:bg-[#2a52de]">
      <ArrowFlockField
        path="wave"
        clear={headlineRef}
        gather={gathered ? 1 : 0.14}
        seed={1}
        className="flex min-h-[34rem] flex-col justify-between rounded-xl bg-white text-neutral-950 sm:min-h-[39rem] dark:bg-[#111524] dark:text-neutral-50"
      >
        <header className="relative z-10 flex flex-wrap items-center justify-between gap-3 px-5 pt-5 sm:px-8 sm:pt-7">
          <PlaceholderLogo brand={quorvex} className="text-base text-neutral-950 dark:text-white" />
          <nav aria-label="Quorvex sections" className="hidden items-center gap-6 text-sm text-neutral-600 md:flex dark:text-neutral-300">
            <span>Inbox</span>
            <span>Topics</span>
            <span>Reports</span>
            <span>Plans</span>
          </nav>
          <button
            type="button"
            onClick={() => setGathered((value) => !value)}
            aria-pressed={!gathered}
            className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full bg-[#1e46d6] px-5 text-sm font-medium text-white transition-colors outline-none hover:bg-[#1739b5] focus-visible:ring-2 focus-visible:ring-[#1e46d6] focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:bg-[#5c86ff] dark:text-[#0b132b] dark:hover:bg-[#779bff] dark:focus-visible:ring-[#7ca2ff] dark:focus-visible:ring-offset-[#111524]"
          >
            {gathered ? "Scatter cloud" : "Gather ribbon"}
          </button>
        </header>

        <div className="relative z-10 mx-auto flex w-full max-w-2xl flex-col items-center px-5 pt-8 pb-44 text-center sm:px-8 sm:pt-10 sm:pb-64">
          <div ref={headlineRef} className="flex flex-col items-center">
            <h2 className="text-4xl font-semibold tracking-[-0.03em] text-neutral-950 sm:text-5xl md:text-6xl dark:text-white">
              Every voice, flying
              <br />
              the same <em className="font-serif font-normal italic">way</em>
            </h2>
            <p className="mt-4 w-full max-w-md text-sm leading-relaxed text-neutral-600 sm:text-base dark:text-neutral-300">
              Quorvex sorts a messy inbox into a short list your team can act on.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setGathered((value) => !value)}
                className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#1e46d6] px-6 text-sm font-medium text-white transition-colors outline-none hover:bg-[#1739b5] focus-visible:ring-2 focus-visible:ring-[#1e46d6] focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:bg-[#5c86ff] dark:text-[#0b132b] dark:hover:bg-[#779bff] dark:focus-visible:ring-[#7ca2ff] dark:focus-visible:ring-offset-[#111524]"
              >
                <Sparkles className="size-4" aria-hidden="true" />
                {gathered ? "Release into cloud" : "Pull into one ribbon"}
              </button>
            </div>
          </div>
        </div>
      </ArrowFlockField>
    </div>
  );
}

/**
 * Blue Quorvex hero: crisp white arrowheads stream upward behind a floating answer card
 * listing customer requests ("Sample data"), with a toggle to converge the flock into the card.
 */
export function AnswerStream() {
  const copyRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLElement>(null);
  const [focusCard, setFocusCard] = useState(false);

  return (
    <div className="mx-auto w-full max-w-5xl">
      <ArrowFlockField
        path="rise"
        color="#ffffff"
        clear={copyRef}
        target={focusCard ? cardRef : undefined}
        seed={3}
        className="flex min-h-[38rem] flex-col justify-between rounded-2xl bg-[#1c42d4] text-white shadow-sm sm:min-h-[41rem]"
      >
        <header className="relative z-10 flex flex-wrap items-center justify-between gap-3 px-5 pt-5 sm:px-8 sm:pt-7">
          <PlaceholderLogo brand={quorvex} className="text-base text-white" />
          <nav aria-label="Quorvex product links" className="hidden items-center gap-6 text-sm text-white/85 md:flex">
            <span>Inbox</span>
            <span>Topics</span>
            <span>Reports</span>
            <span>Plans</span>
          </nav>
          <span className="rounded-full border border-white/25 bg-white/10 px-3 py-1 font-mono text-[11px] text-white/95">
            Sample data
          </span>
        </header>

        <div className="relative z-10 grid flex-1 grid-cols-1 items-end gap-8 px-5 pt-8 pb-6 sm:px-8 sm:pb-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-stretch">
          <div ref={copyRef} className="flex w-full max-w-md flex-col justify-center self-start pt-2 lg:pt-8">
            <h2 className="text-4xl leading-[1.08] font-semibold tracking-[-0.03em] text-white sm:text-5xl">
              Let the big asks
              <br />
              rise to the <em className="font-serif font-normal italic">top</em>
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-white/90 sm:text-base">
              Quorvex groups similar notes together and puts the busiest groups first.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                aria-pressed={focusCard}
                onClick={() => setFocusCard((value) => !value)}
                className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full bg-white px-6 text-sm font-medium text-[#15319e] transition-colors outline-none hover:bg-blue-50 focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#1c42d4]"
              >
                {focusCard ? "Show full rise sweep" : "Converge into card"}
              </button>
            </div>
          </div>

          <div className="flex items-end justify-end">
            <article
              ref={cardRef}
              aria-label="Busiest groups this week"
              className="w-full max-w-md rounded-2xl bg-white p-5 text-neutral-950 shadow-xl sm:p-6 dark:bg-[#14192b] dark:text-neutral-50"
            >
              <div className="flex items-center justify-between gap-2 border-b border-neutral-200 pb-3.5 dark:border-neutral-800">
                <h3 className="text-sm font-semibold tracking-tight text-neutral-950 sm:text-base dark:text-white">
                  Busiest groups this week
                </h3>
                <span className="shrink-0 rounded-md bg-neutral-100 px-2 py-0.5 font-mono text-[10px] font-medium text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
                  Sample data
                </span>
              </div>

              <ul className="mt-3.5 space-y-2.5 text-sm">
                {REQUESTED_THEMES.map((item) => (
                  <li
                    key={item.label}
                    className="flex items-center justify-between gap-3 text-neutral-700 dark:text-neutral-200"
                  >
                    <span className="min-w-0 truncate">{item.label}</span>
                    <span className="shrink-0 font-mono text-xs font-medium text-[#1c42d4] tabular-nums dark:text-[#86a9ff]">
                      {item.count}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="mt-4 flex items-center gap-3 rounded-xl bg-blue-50/80 px-3.5 py-2.5 dark:bg-[#1e294a]">
                <QuorvexMark className="size-4 shrink-0 text-[#1c42d4] dark:text-[#86a9ff]" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-neutral-950 dark:text-white">
                    405 notes in three groups
                  </p>
                  <p className="text-[11px] text-neutral-600 dark:text-neutral-300">
                    The rest are waiting in the inbox
                  </p>
                </div>
              </div>
            </article>
          </div>
        </div>
      </ArrowFlockField>
    </div>
  );
}

/**
 * Interactive explorer for switching between `wave`, `rise` and `loop`, scrubbing `gather`
 * from a loose cloud to a tight braided ribbon, clicking to scatter and pausing playback.
 */
export function Interactive() {
  const [path, setPath] = useState<ArrowFlockPath>("loop");
  const [gather, setGather] = useState<number>(1);
  const [paused, setPaused] = useState(false);

  return (
    <div className="mx-auto w-full max-w-4xl space-y-4">
      <ArrowFlockField
        path={path}
        gather={gather}
        paused={paused}
        seed={7}
        className="flex min-h-[24rem] flex-col justify-between rounded-2xl border border-border bg-card text-card-foreground sm:min-h-[28rem]"
      >
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 p-4 sm:p-5">
          <span className="rounded-md border border-border/70 bg-background/90 px-2.5 py-1 font-mono text-[11px] tracking-[0.12em] text-foreground uppercase">
            {path} · gather {Math.round(gather * 100)}%
          </span>
          <span className="rounded-md border border-border/70 bg-background/90 px-2.5 py-1 font-mono text-[11px] text-muted-foreground">
            Move pointer to split · Click to scatter
          </span>
        </div>
      </ArrowFlockField>

      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3.5 text-card-foreground sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div role="group" aria-label="Flock path" className="flex flex-wrap items-center gap-1.5">
          {PATH_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={path === option.id}
              onClick={() => setPath(option.id)}
              className={cn(
                "min-h-11 cursor-pointer rounded-lg px-3.5 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                path === option.id
                  ? "bg-foreground text-background"
                  : "bg-muted text-foreground hover:bg-accent",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>

        <label className="flex min-h-11 flex-1 items-center gap-3 px-1 text-xs font-medium text-foreground sm:max-w-[240px]">
          <span className="shrink-0 font-mono text-[11px] text-muted-foreground uppercase">Gather</span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(gather * 100)}
            onChange={(event) => setGather(Number(event.target.value) / 100)}
            aria-label="Ribbon gather amount"
            className="h-2 w-full cursor-pointer accent-foreground"
          />
          <span className="w-9 text-right font-mono text-[11px] text-muted-foreground tabular-nums">
            {Math.round(gather * 100)}%
          </span>
        </label>

        <button
          type="button"
          aria-pressed={paused}
          onClick={() => setPaused((value) => !value)}
          className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-xs font-medium text-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
        >
          {paused ? <Play className="size-3.5" aria-hidden="true" /> : <Pause className="size-3.5" aria-hidden="true" />}
          {paused ? "Play" : "Pause"}
        </button>
      </div>
    </div>
  );
}
