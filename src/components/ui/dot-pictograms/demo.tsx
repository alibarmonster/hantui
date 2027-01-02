"use client";

import { useState } from "react";
import { DotPictogram, type PictogramColors, type PictogramName } from "@/components/ui/dot-pictograms/dot-pictograms";
import { cn } from "@/lib/utils";

/** The hound on a Pylonix banner, pointing at the release it found. */
export function Default() {
  return (
    <section className="mx-auto w-full max-w-4xl overflow-hidden rounded-2xl bg-[#2c7173] text-[#fff8e8]">
      <div className="px-6 pt-10 text-center">
        <h3 className="font-serif text-3xl tracking-tight text-balance sm:text-5xl">Something is open out back</h3>
        <p className="mx-auto mt-3 max-w-md text-sm text-pretty sm:text-base">Pylonix keeps an eye on every door and sensor in the building, and walks you to the right one.</p>
      </div>
      <div className="@container mx-auto w-full max-w-[720px] pt-4 pb-6">
        <div className="relative">
          <DotPictogram name="hound" finish="scene" target={{ x: 0.87, y: 0.3 }} className="mx-auto" label="A spotted hound pointing at the open back gate" />
          <div className="mx-6 mt-3 rounded-lg bg-[#181a2b] px-3 py-2 text-left @[40rem]:absolute @[40rem]:top-[42%] @[40rem]:right-2 @[40rem]:m-0 @[40rem]:w-44">
            <p className="text-sm font-medium text-[#ffd23f]">Back gate, open</p>
            <p className="mt-0.5 text-xs text-[#fff8e8]">Since a quarter past nine. Sample data.</p>
          </div>
        </div>
      </div>
    </section>
  );
}

const FEATURES: readonly { name: PictogramName; title: string; body: string; card: string; colors: PictogramColors; label: string }[] = [
  {
    name: "plug",
    title: "One cable, then coffee",
    body: "Connect the workshop in the time it takes to boil a kettle.",
    card: "bg-[#3153c4] text-[#fff8e8]",
    colors: { ground: "#3153c4", ink: "#14173a", base: "#ff7a59", light: "#fff3da", accent: "#ffd23f", field: "#4566d0" },
    label: "A plug meeting its socket",
  },
  {
    name: "eye",
    title: "Somebody is looking",
    body: "Doors, freezers and the back gate, all night long.",
    card: "bg-[#cde7c6] text-[#17281f]",
    colors: { ground: "#cde7c6", ink: "#17281f", base: "#2c8a66", light: "#fffbea", accent: "#ff8b3d", field: "#b6d9b0" },
    label: "An open eye",
  },
  {
    name: "bubble",
    title: "It tells you when",
    body: "A short note with the hour on it, and no siren.",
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
          <DotPictogram name={feature.name} text={feature.name === "bubble" ? "9:15" : undefined} colors={feature.colors} label={feature.label} className="mx-auto" />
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
      <DotPictogram name={name} text={name === "bubble" ? "9:15" : undefined} dot={7} label={picked.label} />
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
