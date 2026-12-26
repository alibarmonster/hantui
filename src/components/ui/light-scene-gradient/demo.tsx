"use client";

import { useState } from "react";
import { LightSceneGradient, lightSceneColors, lightSceneIds, type LightSceneId } from "@/components/ui/light-scene-gradient/light-scene-gradient";
import { PlaceholderLogo, getPlaceholderBrand } from "@/components/site/placeholder-logos";
import { readableOn } from "@/lib/specimen-palettes";

/** A morning hero: the planet edge with its star, shaded at the top for the headline. */
export function Default() {
  return (
    <LightSceneGradient scene="horizon" scrim="top" className="mx-auto min-h-[520px] max-w-3xl rounded-2xl">
      <div className="flex flex-col items-start gap-4 p-6 sm:p-10">
        <PlaceholderLogo brand={getPlaceholderBrand("Nimbra")} />
        <h3 className="max-w-sm text-4xl font-semibold tracking-tight sm:text-5xl">Morning, everywhere.</h3>
        <p className="max-w-xs text-sm sm:text-base">Schedules that wake up with each of your teams, in their own time zone.</p>
      </div>
    </LightSceneGradient>
  );
}

const TITLES: Record<LightSceneId, string> = {
  horizon: "Early Edge",
  silk: "Plum Cloth",
  lava: "Slow Melt",
  haze: "Quiet Air",
  aurora: "Green Drift",
  arc: "Kiln Line",
  brush: "Tide Comb",
  dusk: "Low Lamp",
};

/** A blend of the five stops, each flat where its hex code sits. */
const blend = (stops: readonly string[]) =>
  `linear-gradient(180deg, ${[...stops].reverse().map((color, i) => `${color} ${i * 20 + 6}% ${i * 20 + 14}%`).join(", ")})`;

/** All eight scenes as tall tiles with their colors melting below. */
export function Wall() {
  return (
    <ul className="mx-auto grid w-full max-w-4xl grid-cols-2 gap-3 sm:grid-cols-4">
      {lightSceneIds.map((id) => {
        const stops = lightSceneColors(id);
        return (
          <li key={id} className="overflow-hidden rounded-xl">
            <LightSceneGradient scene={id} scrim="top" className="aspect-[1/2.6]">
              <p className="p-3 text-2xl leading-none font-semibold tracking-tight">{TITLES[id]}</p>
            </LightSceneGradient>
            <ul aria-label={`${TITLES[id]} colors`} className="grid h-44 grid-rows-5 font-mono text-[11px] uppercase" style={{ background: blend(stops) }}>
              {[...stops].reverse().map((color) => (
                <li key={color} className="flex items-center px-3" style={{ color: readableOn(color) }}>
                  {color}
                </li>
              ))}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}

/** Drive a scene's main change by hand. */
export function Sunrise() {
  const [progress, setProgress] = useState(0.3);
  return (
    <div className="mx-auto w-full max-w-xl space-y-3">
      <LightSceneGradient scene="horizon" progress={progress} grainMotion className="aspect-[4/3] rounded-2xl" />
      <label className="flex min-h-11 items-center gap-3 text-sm text-foreground">
        Sunrise
        <input type="range" min={0} max={100} value={Math.round(progress * 100)} onChange={(event) => setProgress(Number(event.target.value) / 100)} className="h-11 flex-1 accent-primary" />
      </label>
    </div>
  );
}
