"use client";

import { useState } from "react";
import { PosterStepRail } from "@/components/ui/poster-step-rail/poster-step-rail";

export function Default() {
  return <PosterStepRail />;
}

export function Controlled() {
  const [index, setIndex] = useState(1);
  return (
    <div className="w-full space-y-3">
      <PosterStepRail index={index} onIndexChange={setIndex} autoplay={false} />
      <div className="flex flex-wrap justify-center gap-2">
        {["Skim", "Exit", "Sign"].map((name, i) => (
          <button
            key={name}
            type="button"
            aria-pressed={index === i}
            onClick={() => setIndex(i)}
            className="min-h-10 cursor-pointer rounded-full border border-border px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-foreground aria-pressed:text-background"
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}
