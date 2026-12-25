"use client";

import { useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import {
  InkSwellHeadline,
  type InkSwellHeadlineHandle,
} from "@/components/ui/ink-swell-headline/ink-swell-headline";

export function DarkLime() {
  const ref = useRef<InkSwellHeadlineHandle>(null);

  return (
    <div className="relative flex w-full max-w-3xl flex-col items-start justify-between gap-8 overflow-hidden rounded-2xl bg-[#090909] px-7 py-10 text-white sm:px-14 sm:py-16">
      <InkSwellHeadline
        ref={ref}
        as="h2"
        glow="#d2f24b"
        spread={0.68}
        className="font-serif text-[clamp(2.5rem,7.2vw,5.25rem)] leading-[1.02] tracking-[-0.02em] text-white"
      >
        {"Many hands.\nOne table.\nRoom for\nyou"}
      </InkSwellHeadline>

      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={() => ref.current?.replay()}
          className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-white/20 px-4 text-[13px] font-medium text-white/90 transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-[#d2f24b] focus-visible:ring-offset-2 focus-visible:ring-offset-[#090909] focus-visible:outline-none"
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          Replay
        </button>
        <span className="text-[13px] text-white/55">
          Hover a letter once dried to send a local swell.
        </span>
      </div>
    </div>
  );
}

export function LightTerracotta() {
  const ref = useRef<InkSwellHeadlineHandle>(null);

  return (
    <div className="relative flex w-full max-w-3xl flex-col items-start justify-between gap-8 overflow-hidden rounded-2xl border border-[#e7e5e4] bg-[#faf8f5] px-7 py-10 text-[#1c1917] sm:px-14 sm:py-16">
      <InkSwellHeadline
        ref={ref}
        as="h2"
        glow="#e05a2b"
        spread={0.62}
        className="font-serif text-[clamp(2.5rem,7.2vw,5.25rem)] leading-[1.02] tracking-[-0.02em] text-[#1c1917]"
      >
        {"Warm ink.\nSlow press.\nHeld for\nprint"}
      </InkSwellHeadline>

      <button
        type="button"
        onClick={() => ref.current?.replay()}
        className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-[#1c1917]/20 px-4 text-[13px] font-medium text-[#1c1917] transition-colors hover:bg-[#1c1917]/6 focus-visible:ring-2 focus-visible:ring-[#c2410c] focus-visible:ring-offset-2 focus-visible:ring-offset-[#faf8f5] focus-visible:outline-none"
      >
        <RotateCcw className="size-3.5" aria-hidden="true" />
        Replay
      </button>
    </div>
  );
}

const FONT_MODES = [
  { id: "serif", label: "Variable serif", className: "font-serif" },
  { id: "sans", label: "Variable sans", className: "font-sans tracking-[-0.04em]" },
  { id: "fixed", label: "Fixed serif", className: "font-[Georgia,serif]" },
] as const;

export function ScrubProgress() {
  const [progress, setProgress] = useState(0.56);
  const [fontId, setFontId] = useState<(typeof FONT_MODES)[number]["id"]>("serif");
  const mode = FONT_MODES.find((m) => m.id === fontId) ?? FONT_MODES[0];

  return (
    <div className="flex w-full max-w-3xl flex-col gap-6 rounded-2xl bg-[#090909] p-7 text-white sm:p-12">
      <div className="min-h-[210px] sm:min-h-[290px]">
        <InkSwellHeadline
          as="h3"
          glow="#d2f24b"
          progress={progress}
          spread={0.68}
          className={`text-[clamp(2.25rem,6.6vw,4.75rem)] leading-[1.03] text-white ${mode.className}`}
        >
          {"Quiet\nmornings.\nHeavy\ntype"}
        </InkSwellHeadline>
      </div>

      <div className="flex flex-col gap-4 border-t border-white/12 pt-5 sm:flex-row sm:items-center sm:justify-between">
        <label className="flex flex-1 items-center gap-3 text-[13px] text-white/75">
          <span className="shrink-0 font-mono tabular-nums">
            {progress.toFixed(2)}
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={progress}
            onChange={(e) => setProgress(Number(e.target.value))}
            aria-label="Timeline progress"
            className="h-10 w-full cursor-pointer accent-[#d2f24b]"
          />
        </label>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Font sample">
          {FONT_MODES.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={item.id === fontId}
              onClick={() => setFontId(item.id)}
              className={
                item.id === fontId
                  ? "min-h-10 cursor-pointer rounded-full bg-white px-3.5 text-[12px] font-medium text-[#090909] focus-visible:ring-2 focus-visible:ring-[#d2f24b] focus-visible:outline-none"
                  : "min-h-10 cursor-pointer rounded-full border border-white/20 px-3.5 text-[12px] font-medium text-white/80 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-[#d2f24b] focus-visible:outline-none"
              }
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
