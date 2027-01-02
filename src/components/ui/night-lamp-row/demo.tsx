"use client";

import { useState } from "react";
import { getPlaceholderBrand, PlaceholderLogo } from "@/components/site/placeholder-logos";
import { NightLampRow, type LampAgent } from "@/components/ui/night-lamp-row/night-lamp-row";

/** Nimbra's night shift: four agents and your own dark desk. Pull a cord to pause one. */
export function Default() {
  return (
    <section className="mx-auto w-full max-w-6xl overflow-hidden rounded-xl bg-[#0c0704] text-[#fff0d0]">
      <div className="flex justify-center px-5 pt-6">
        <PlaceholderLogo brand={getPlaceholderBrand("Nimbra")} />
      </div>
      <NightLampRow className="rounded-none" />
    </section>
  );
}

const NIGHT: LampAgent[] = [
  { id: "dispatch", name: "Dispatch", status: "Taping up the samples", state: "working", prop: "parcel", steps: ["Picked the order list", "Printed the labels", "Sealing the third box"] },
  { id: "post", name: "Post", status: "Every reply is queued", state: "done", prop: "letter" },
  { id: "tills", name: "Tills", status: "The bank feed dropped", state: "error", prop: "coins", steps: ["Opened the feed", "Lost the connection", "Stopped to ask"] },
  { id: "rota", name: "Rota", status: "Paused for the weekend", state: "off", prop: "calendar" },
];

/** A rough night: one finished, one stopped on an error and one switched off. */
export function EveryState() {
  return <NightLampRow className="mx-auto max-w-6xl" agents={NIGHT} title="" you={{ label: "Your desk", note: "Nobody home" }} />;
}

/** Drag toward morning: the sky warms, their lamps go out in turn and yours comes on. */
export function Morning() {
  const [dawn, setDawn] = useState(0.55);
  return (
    <div className="mx-auto w-full max-w-6xl space-y-4">
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <span className="shrink-0">Toward morning</span>
        <input type="range" min={0} max={1} step={0.05} value={dawn} onChange={(event) => setDawn(Number(event.target.value))} className="h-11 w-full max-w-xs accent-primary" />
      </label>
      <NightLampRow dawn={dawn} title={"The night shift\nclocks out."} you={{ label: "Your desk", note: dawn >= 0.85 ? "Good morning" : "Dark until 8:30" }} />
    </div>
  );
}
