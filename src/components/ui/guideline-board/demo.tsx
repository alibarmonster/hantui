"use client";

import { useState } from "react";
import { useMotionValue } from "motion/react";
import { GuidelineBoard, type GuidelineBrand } from "@/components/ui/guideline-board/guideline-board";
import { placeholderBrands } from "@/components/site/placeholder-logos";
import { cn } from "@/lib/utils";

const TessalyMark = placeholderBrands.find((brand) => brand.name === "Tessaly")!.Mark;

function TessalyPoster({ className, children }: { className: string; children: string }) {
  return (
    <div className={cn("flex size-full flex-col justify-between p-[0.9em] leading-[1.1] font-semibold", className)}>
      <TessalyMark className="size-[1.6em]" />
      <span className="text-[1.15em]">{children}</span>
    </div>
  );
}

const TESSALY: GuidelineBrand = {
  name: "Tessaly",
  mark: <TessalyMark className="size-full" />,
  wordmark: <span className="font-serif italic">Tessaly</span>,
  tagline: "Field notes for small kitchens",
  colors: [
    { name: "Tomato", value: "#c8432b" },
    { name: "Olive", value: "#5c6b2f" },
    { name: "Flour", value: "#c9b79a" },
    { name: "Char", value: "#241c19" },
  ],
  fonts: [
    { name: "Board Serif", role: "Headlines", sample: "Cook what is here" },
    { name: "Board Sans", role: "Recipes and interface" },
    { name: "Board Mono", role: "Weights and timings", sample: "table@example.com" },
  ],
  usages: [
    <TessalyPoster key="a" className="bg-[#c8432b] text-white">Tonight, with what you have.</TessalyPoster>,
    <TessalyPoster key="b" className="bg-[#241c19] text-[#f2e8d8]">A shorter shopping list.</TessalyPoster>,
    <TessalyPoster key="c" className="bg-[#5c6b2f] text-white">Waste less. Eat well.</TessalyPoster>,
  ],
};

type Choice = "Quorvex" | "Tessaly";

/** The Quorvex board with a switch to Tessaly: the same six slides from different data. */
export function Default() {
  const [choice, setChoice] = useState<Choice>("Quorvex");
  return (
    <div className="mx-auto w-full max-w-5xl space-y-3">
      <div className="flex gap-2" role="group" aria-label="Brand">
        {(["Quorvex", "Tessaly"] as const).map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={choice === name}
            onClick={() => setChoice(name)}
            className={cn(
              "min-h-11 cursor-pointer rounded-full px-4 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring",
              choice === name ? "bg-foreground text-background" : "bg-muted text-foreground",
            )}
          >
            {name}
          </button>
        ))}
      </div>
      <GuidelineBoard brand={choice === "Tessaly" ? TESSALY : undefined} />
    </div>
  );
}

/** `progress` drives the build, here from a slider; the same MotionValue can come from scroll. */
export function Scrubbed() {
  const progress = useMotionValue(0.6);
  return (
    <div className="mx-auto w-full max-w-3xl space-y-3">
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <span className="shrink-0">Build</span>
        <input type="range" min={0} max={100} defaultValue={60} onChange={(event) => progress.set(Number(event.target.value) / 100)} className="w-full accent-foreground" />
      </label>
      <GuidelineBoard slides={["logo", "type", "colors", "usage"]} progress={progress} />
    </div>
  );
}
