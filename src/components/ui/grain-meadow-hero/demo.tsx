"use client";

import { useState } from "react";
import { Flower2, Sprout, Sun } from "lucide-react";
import { PlaceholderLogo, getPlaceholderBrand } from "@/components/site/placeholder-logos";
import {
  GrainMeadowHero,
  TumbleTiles,
  type GrainMeadowNav,
  type TumbleTileItem,
} from "@/components/ui/grain-meadow-hero/grain-meadow-hero";
import { MEADOW_SCENE_IDS, MEADOW_TIMES, type MeadowSceneId, type MeadowTime } from "@/lib/meadow";
import { cn } from "@/lib/utils";

const FERNWICK_NAV: GrainMeadowNav = {
  brand: <PlaceholderLogo brand={getPlaceholderBrand("Fernwick")} className="text-lg text-white" />,
  links: [
    { label: "Beds", href: "#beds" },
    { label: "Seasons", href: "#seasons" },
    { label: "Journal", href: "#journal" },
    { label: "Pricing", href: "#pricing" },
  ],
  action: { label: "Walk the garden", href: "#garden" },
};

/** Fernwick garden planner hero over the sunlit yellow field, blue hills, and drifting cloud. */
export function Default() {
  return (
    <GrainMeadowHero
      scene="meadow"
      time="noon"
      nav={FERNWICK_NAV}
      className="rounded-2xl border border-border"
    />
  );
}

const SCENE_LABELS: Record<MeadowSceneId, string> = {
  meadow: "Meadow",
  coast: "Coast",
  flowers: "Flowers",
  forest: "Forest",
  evening: "Evening",
  harbor: "Harbor",
};

const TIME_LABELS: Record<MeadowTime, string> = {
  morning: "Morning",
  noon: "Noon",
  evening: "Evening",
};

/** Switch across all six painted scenes and three times of day with smooth layer crossfades. */
export function SceneSwitcher() {
  const [scene, setScene] = useState<MeadowSceneId>("meadow");
  const [time, setTime] = useState<MeadowTime>("morning");

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background p-3">
        <div role="group" aria-label="Landscape scene" className="flex flex-wrap gap-1.5">
          {MEADOW_SCENE_IDS.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={scene === id}
              onClick={() => setScene(id)}
              className={cn(
                "min-h-10 cursor-pointer rounded-lg px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                scene === id
                  ? "bg-foreground text-background"
                  : "bg-muted text-muted-foreground hover:text-foreground",
              )}
            >
              {SCENE_LABELS[id]}
            </button>
          ))}
        </div>
        <div role="group" aria-label="Time of day" className="flex gap-1.5">
          {MEADOW_TIMES.map((preset) => (
            <button
              key={preset}
              type="button"
              aria-pressed={time === preset}
              onClick={() => setTime(preset)}
              className={cn(
                "min-h-10 cursor-pointer rounded-lg px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                time === preset
                  ? "bg-primary text-primary-foreground"
                  : "border border-border bg-background text-muted-foreground hover:text-foreground",
              )}
            >
              {TIME_LABELS[preset]}
            </button>
          ))}
        </div>
      </div>

      <GrainMeadowHero
        scene={scene}
        time={time}
        nav={FERNWICK_NAV}
        className="rounded-2xl border border-border"
      />
    </div>
  );
}

const CUSTOM_TILES: readonly TumbleTileItem[] = [
  { id: "sprout", icon: <Sprout className="size-[58%]" />, color: "#1d8f5a" },
  { id: "sun", icon: <Sun className="size-[58%]" />, color: "#e88a1c" },
  { id: "flower", icon: <Flower2 className="size-[58%]" />, color: "#dc4c7a" },
];

/** Custom headline embedding `TumbleTiles` inline over the painted lake at last light scene. */
export function CustomHeadline() {
  return (
    <GrainMeadowHero
      scene="evening"
      time="noon"
      nav={{
        brand: <PlaceholderLogo brand={getPlaceholderBrand("Fernwick")} className="text-lg text-white" />,
        links: [
          { label: "Almanac", href: "#almanac" },
          { label: "Plots", href: "#plots" },
          { label: "Notes", href: "#notes" },
        ],
      }}
      action={{ label: "Start planting", href: "#start" }}
      title={
        <>
          <span className="block">Plan every plot</span>
          <span className="block">
            before <TumbleTiles tiles={CUSTOM_TILES} /> frost lifts.
          </span>
        </>
      }
      className="rounded-2xl border border-border"
    />
  );
}
