"use client";

import { useState } from "react";
import { PlaceholderLogo, getPlaceholderBrand } from "@/components/site/placeholder-logos";
import { GardenSignIn, type GardenSceneId, type GardenSignInState } from "@/components/ui/garden-sign-in/garden-sign-in";
import { cn } from "@/lib/utils";

const SCENES: readonly GardenSceneId[] = ["welcome", "bouquet", "rain", "path", "seed", "branch", "bell", "hare"];
const STATES: readonly GardenSignInState[] = ["idle", "waiting", "success", "error"];

function Picker<T extends string>({ label, options, value, onChange }: { label: string; options: readonly T[]; value: T; onChange: (value: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1 text-xs font-medium text-muted-foreground">{label}</span>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={cn(
            "min-h-11 cursor-pointer rounded-lg px-3 text-xs font-medium capitalize transition-colors focus-visible:ring-2 focus-visible:ring-ring",
            value === option ? "bg-foreground text-background" : "bg-muted text-foreground hover:bg-accent",
          )}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

/** Mosaiq's sign-in, with every garden and every state one press away. */
export function Default() {
  const [scene, setScene] = useState<GardenSceneId>("rain");
  const [state, setState] = useState<GardenSignInState>("idle");

  return (
    <div className="w-full space-y-3">
      <Picker label="Scene" options={SCENES} value={scene} onChange={setScene} />
      <Picker label="State" options={STATES} value={state} onChange={setState} />
      <GardenSignIn
        scene={scene}
        state={state}
        onStateChange={setState}
        brand={<PlaceholderLogo brand={getPlaceholderBrand("Mosaiq")} />}
        className="h-[46rem] rounded-2xl"
      />
    </div>
  );
}

/** A different garden each day, with the day passed in as a prop. */
export function Daily() {
  return <GardenSignIn scene="daily" date="2026-03-19" brand={<PlaceholderLogo brand={getPlaceholderBrand("Mosaiq")} />} className="h-[46rem] rounded-2xl" />;
}
