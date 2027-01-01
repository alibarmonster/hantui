"use client";

import { useState } from "react";
import { DotPictogram, type PictogramColors, type PictogramName } from "@/components/ui/dot-pictograms/dot-pictograms";
import { cn } from "@/lib/utils";

/** The hound on a Pylonix banner, pointing at the release it found. */
export function Default() {
  return (
    <section className="mx-auto w-full max-w-4xl overflow-hidden rounded-2xl bg-[#2c7173] text-[#fff8e8]">
      <div className="px-6 pt-10 text-center">
        <h3 className="font-serif text-3xl tracking-tight text-balance sm:text-5xl">Something moved on Tuesday</h3>
        <p className="mx-auto mt-3 max-w-md text-sm text-pretty sm:text-base">Pylonix follows every release your team makes and points at the one that changed things.</p>
      </div>
      <div className="@container mx-auto w-full max-w-[720px] pt-4 pb-6">
        <div className="relative">
          <DotPictogram name="hound" finish="scene" target={{ x: 0.87, y: 0.3 }} className="mx-auto" label="A spotted hound pointing at Tuesday's release" />
          <div className="mx-6 mt-3 rounded-lg bg-[#181a2b] px-3 py-2 text-left @[40rem]:absolute @[40rem]:top-[42%] @[40rem]:right-2 @[40rem]:m-0 @[40rem]:w-44">
            <p className="text-sm font-medium text-[#ffd23f]">Tuesday release</p>
            <p className="mt-0.5 text-xs text-[#fff8e8]">Cache timeout cut in half. Sample data.</p>
          </div>
        </div>
      </div>
    </section>
  );
}

const FEATURES: readonly { name: PictogramName; title: string; body: string; card: string; colors: PictogramColors; label: string }[] = [
  {
    name: "plug",
    title: "Plug in your alerts",
    body: "Point Pylonix at the tools that already wake you. Nothing to install.",
    card: "bg-[#3153c4] text-[#fff8e8]",
    colors: { ground: "#3153c4", ink: "#14173a", base: "#ff7a59", light: "#fff3da", accent: "#ffd23f", field: "#4566d0" },
    label: "A plug meeting its socket",
  },
  {
    name: "eye",
    title: "It watches every change",
    body: "Releases, flags and settings land on one timeline as they happen.",
    card: "bg-[#cde7c6] text-[#17281f]",
    colors: { ground: "#cde7c6", ink: "#17281f", base: "#2c8a66", light: "#fffbea", accent: "#ff8b3d", field: "#b6d9b0" },
    label: "An open eye",
  },
  {
    name: "bubble",
    title: "Then it names the time",
    body: "When something breaks you get the minute, the change and the proof.",
    card: "bg-[#f6ecd9] text-[#1c1a2e]",
    colors: { ground: "#f6ecd9", ink: "#1c1a2e", base: "#d65a31", light: "#fffaf0", accent: "#ffd23f", field: "#e6d6b5" },
    label: "A speech bubble",
  },
];

/** Three feature cards for Pylonix. The eye follows the pointer. */
export function Cards() {
  return (
    <div className="mx-auto grid w-full max-w-4xl gap-4 md:grid-cols-3">
      {FEATURES.map((feature) => (
        <article key={feature.name} className={cn("flex flex-col rounded-2xl p-5", feature.card)}>
          <DotPictogram name={feature.name} text={feature.name === "bubble" ? "2:41" : undefined} colors={feature.colors} label={feature.label} className="mx-auto" />
          <h3 className="mt-6 font-serif text-2xl tracking-tight text-balance">{feature.title}</h3>
          <p className="mt-2 text-sm text-pretty">{feature.body}</p>
        </article>
      ))}
    </div>
  );
}

const SET: readonly { name: PictogramName; label: string }[] = [
  { name: "plug", label: "Plug" },
  { name: "eye", label: "Eye" },
  { name: "bubble", label: "Bubble" },
  { name: "padlock", label: "Padlock" },
  { name: "safe", label: "Safe" },
  { name: "stamp", label: "Stamp" },
  { name: "clock", label: "Clock" },
  { name: "question", label: "Question" },
  { name: "flag", label: "Flag" },
  { name: "stack", label: "Stack" },
  { name: "switchboard", label: "Switchboard" },
  { name: "hound", label: "Hound" },
];

/** Pick a picture and the dots travel into it. The buttons use the 16 by 16 finish. */
export function Picker() {
  const [name, setName] = useState<PictogramName>("padlock");
  const picked = SET.find((item) => item.name === name) ?? SET[0];
  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center gap-4">
      <DotPictogram name={name} text={name === "bubble" ? "2:41" : undefined} dot={7} label={picked.label} />
      <div role="group" aria-label="Picture" className="flex flex-wrap justify-center gap-2">
        {SET.map((item) => (
          <button
            key={item.name}
            type="button"
            aria-label={item.label}
            aria-pressed={item.name === name}
            onClick={() => setName(item.name)}
            className="flex size-12 items-center justify-center rounded-xl border border-border bg-background transition-transform focus-visible:ring-2 focus-visible:ring-ring active:scale-95 aria-pressed:border-foreground aria-pressed:ring-1 aria-pressed:ring-foreground"
          >
            <DotPictogram name={item.name} finish="icon" dot={2} gap={0.5} play="hover" />
          </button>
        ))}
      </div>
    </div>
  );
}
