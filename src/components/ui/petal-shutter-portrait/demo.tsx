"use client";

import { useState } from "react";
import { PetalShutterPortrait, type ShutterPerson, type ShutterState } from "@/components/ui/petal-shutter-portrait/petal-shutter-portrait";

const person = (id: string, name: string, role: string): ShutterPerson => ({
  id,
  name,
  role,
  src: `/studio/portraits/${id}.webp`,
  alt: `Illustrated portrait of ${name}, ${role} at Lumivo`,
});

const TEAM = [
  person("mara", "Mara Lindqvist", "Product design"),
  person("idris", "Idris Okoye", "Platform lead"),
  person("noor", "Noor Haddad", "Research"),
  person("kenji", "Kenji Sato", "Data"),
  person("priya", "Priya Raman", "Engineering"),
  person("teo", "Teo Marsh", "Support"),
];

export function Default() {
  return <PetalShutterPortrait people={TEAM.slice(0, 3)} />;
}

export function TeamGrid() {
  return (
    <div className="grid w-full max-w-2xl grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3">
      {TEAM.map((member) => (
        <PetalShutterPortrait key={member.id} people={[member]} fan={false} />
      ))}
    </div>
  );
}

const STATES: ShutterState[] = ["closed", "peek", "open"];

/** The parent holds the state, so its own buttons drive the shutter too. */
export function Controlled() {
  const [state, setState] = useState<ShutterState>("peek");
  return (
    <div className="flex w-full flex-col items-center gap-4">
      <PetalShutterPortrait people={[TEAM[4]]} fan={false} color="#2f4bd6" state={state} onStateChange={setState} />
      <div className="flex flex-wrap justify-center gap-2">
        {STATES.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={state === option}
            onClick={() => setState(option)}
            className="h-11 cursor-pointer rounded-full border border-border bg-background px-5 text-[13px] font-medium text-foreground capitalize focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground aria-pressed:bg-foreground aria-pressed:text-background"
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  );
}
