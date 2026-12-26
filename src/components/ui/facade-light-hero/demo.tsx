"use client";

import { useState } from "react";
import { getPlaceholderBrand, PlaceholderLogo } from "@/components/site/placeholder-logos";
import { FacadeLightHero } from "@/components/ui/facade-light-hero/facade-light-hero";

const HALVANE = getPlaceholderBrand("Halvane");
const TIMES = ["day", "dusk", "night"] as const;

function HalvaneMark() {
  return <PlaceholderLogo brand={HALVANE} className="text-[22px]" />;
}

export function Default() {
  const [time, setTime] = useState<(typeof TIMES)[number]>("day");
  return (
    <div className="flex w-full max-w-5xl flex-col items-center gap-4">
      <FacadeLightHero
        as="h2"
        time={time}
        brand={<HalvaneMark />}
        tagline="A public archive."
        eyebrow={{ label: "Visit the archive", href: "#archive" }}
        title={
          <>
            Everything we kept,
            <br />
            open to everyone.
          </>
        }
      />
      <div role="group" aria-label="Time of day" className="flex flex-wrap justify-center gap-2">
        {TIMES.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={time === item}
            onClick={() => setTime(item)}
            className="h-11 cursor-pointer rounded-full border border-border bg-background px-5 text-[13px] font-medium text-foreground capitalize transition-colors outline-none hover:bg-surface focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-foreground aria-pressed:text-background"
          >
            {item}
          </button>
        ))}
      </div>
    </div>
  );
}

export function GlassDome() {
  return (
    <div className="w-full max-w-5xl">
      <FacadeLightHero
        as="h2"
        scene="dome"
        brand={<HalvaneMark />}
        tagline="A public archive."
        eyebrow={{ label: "Support the reading room", href: "#support" }}
        title={
          <>
            Small gifts keep
            <br />
            old pages open.
          </>
        }
      />
    </div>
  );
}
