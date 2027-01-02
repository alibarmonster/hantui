"use client";

import { useState } from "react";
import { getPlaceholderBrand, PlaceholderLogo } from "@/components/site/placeholder-logos";
import {
  CallAgentStage,
  type CallAgentState,
  type CallCreatureKind,
  type CallParticipant,
} from "@/components/ui/call-agent-stage/call-agent-stage";

const LUMIVO = getPlaceholderBrand("Lumivo");

const WEEKLY_TEAM: readonly CallParticipant[] = [
  { id: "mara", name: "Mara Lin", src: "/studio/portraits/mara.webp", speaking: true },
  { id: "kenji", name: "Kenji Sato", src: "/studio/portraits/kenji.webp", muted: true },
  { id: "priya", name: "Priya Nair", src: "/studio/portraits/priya.webp" },
];

const STATES: readonly { value: CallAgentState; label: string }[] = [
  { value: "listening", label: "Listening" },
  { value: "noting", label: "Noting" },
  { value: "speaking", label: "Speaking" },
  { value: "idle", label: "Idle" },
  { value: "leaving", label: "Leaving" },
];

const CREATURES: readonly { value: CallCreatureKind; label: string }[] = [
  { value: "fish", label: "Fish" },
  { value: "ray", label: "Ray" },
  { value: "moth", label: "Moth" },
];

const chip =
  "inline-flex min-h-11 items-center justify-center rounded-lg border px-3 text-xs font-medium focus-visible:ring-2 focus-visible:ring-[#ffcf86]";
const chipOn = `${chip} border-[#ffcf86] bg-[#ffcf86] text-[#121318]`;
const chipOff = `${chip} border-[#2a2e3a] bg-[#151720] text-[#c9ceda] hover:bg-[#1f2230]`;

/** Lumivo in a weekly call with three illustrated teammates, and pickers for state, creature and level. */
export function Default() {
  const [state, setState] = useState<CallAgentState>("listening");
  const [creature, setCreature] = useState<CallCreatureKind>("fish");
  const [level, setLevel] = useState(0.55);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#23262f] bg-[#0b0c10] px-4 py-3 text-[#f4f5f7]">
        <PlaceholderLogo brand={LUMIVO} className="text-sm" />
        <div role="group" aria-label="Agent state" className="flex flex-wrap gap-1">
          {STATES.map((item) => (
            <button key={item.value} type="button" aria-pressed={state === item.value} onClick={() => setState(item.value)} className={state === item.value ? chipOn : chipOff}>
              {item.label}
            </button>
          ))}
        </div>
        <div role="group" aria-label="Creature" className="flex gap-1">
          {CREATURES.map((item) => (
            <button key={item.value} type="button" aria-pressed={creature === item.value} onClick={() => setCreature(item.value)} className={creature === item.value ? chipOn : chipOff}>
              {item.label}
            </button>
          ))}
        </div>
        <label className="inline-flex min-h-11 items-center gap-2 text-xs text-[#b8bdca]">
          Audio level
          <input type="range" min={0} max={1} step={0.05} value={level} onChange={(event) => setLevel(Number(event.target.value))} className="h-11 w-24 accent-[#ffcf86]" />
        </label>
      </div>

      <CallAgentStage participants={WEEKLY_TEAM} agent={{ name: "Maris", state, creature }} level={level} />
    </div>
  );
}

/** A ray circling the speaker to take notes, in mint and amber. */
export function RayNoting() {
  return (
    <div className="mx-auto w-full max-w-5xl">
      <CallAgentStage
        participants={[
          { id: "noor", name: "Noor Haddad", src: "/studio/portraits/noor.webp", speaking: true },
          { id: "idris", name: "Idris Okafor", src: "/studio/portraits/idris.webp" },
          { id: "teo", name: "Teo Morales", src: "/studio/portraits/teo.webp", muted: true },
        ]}
        agent={{ name: "Tide", state: "noting", creature: "ray" }}
        level={0.6}
        colors={["#9ff5cd", "#d9822b"]}
      />
    </div>
  );
}

/** A moth turning toward you while it speaks. */
export function MothSpeaking() {
  return (
    <div className="mx-auto w-full max-w-5xl">
      <CallAgentStage participants={WEEKLY_TEAM} agent={{ name: "Vela", state: "speaking", creature: "moth" }} level={0.85} />
    </div>
  );
}
