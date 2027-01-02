"use client";

import { useState, type ReactNode } from "react";
import { getPlaceholderBrand, PlaceholderLogo } from "@/components/site/placeholder-logos";
import { ShapeField, SteppedMaskFrame, type SteppedShapeName } from "@/components/ui/stepped-mask-frame/stepped-mask-frame";
import { cn } from "@/lib/utils";

const brand = getPlaceholderBrand("Brightloom");

const SHAPES: readonly SteppedShapeName[] = ["tulip", "one", "crown", "key", "pocong", "step", "notch"];

/** One 5:7 poster with its own size-based type. */
function Poster({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <article className={cn("@container relative isolate flex aspect-[5/7] w-full max-w-[360px] flex-col justify-self-center overflow-hidden", className)}>{children}</article>
  );
}

/** A plain img that fills its box. Inside a picture element the Next.js image lint rule leaves it be. */
function Picture({ src, alt, className }: { src: string; alt: string; className?: string }) {
  return (
    <picture className="contents">
      <img src={src} alt={alt} draggable={false} className={cn("size-full object-cover", className)} />
    </picture>
  );
}

function Signature({ className }: { className?: string }) {
  return (
    <footer className={cn("relative flex items-center justify-between gap-3 px-[7cqw] py-[6cqw]", className)}>
      <PlaceholderLogo brand={brand} className="text-[length:max(13px,4.6cqw)]" />
      <span className="text-[length:max(11px,3cqw)]">brightloom.example.com</span>
    </footer>
  );
}

const headline = "px-[7cqw] text-[length:9.4cqw] leading-[1.05] font-medium tracking-[-0.035em]";

/** Three Brightloom posters: a notched picture, a solid sign and a window you can reshape. */
export function Default() {
  const [shape, setShape] = useState<SteppedShapeName>("tulip");

  return (
    <div className="@container mx-auto flex w-full max-w-5xl flex-col gap-5">
      <div className="grid gap-4 @xl:grid-cols-2 @3xl:grid-cols-3">
        <Poster className="bg-[#fbfaf6] text-[#1d3128]">
          <h3 className={cn(headline, "pt-[8cqw]")}>
            New day.
            <span className="block text-[#65706a]">Same garden.</span>
          </h3>
          <div className="mt-[6cqw] min-h-0 flex-1">
            <SteppedMaskFrame shape="notch" radius={0.24} className="aspect-auto h-full">
              <Picture src="/studio/posters/dahlia.webp" alt="A coral dahlia with dew on its petals against a morning sky" className="object-[50%_35%]" />
            </SteppedMaskFrame>
          </div>
          <Signature />
        </Poster>

        <Poster className="bg-[#a9bedb] text-[#1c2b30]">
          <Picture src="/studio/posters/morning.webp" alt="Sunrise over soft fields" className="absolute inset-0 -z-10 object-bottom" />
          <SteppedMaskFrame shape="tulip" reveal={false} parallax={0} className="absolute -top-[5cqw] -right-[11cqw] -z-10 w-[46cqw] text-white/30" />
          <div className="min-h-0 flex-1 pt-[9cqw] pl-[8cqw]">
            <SteppedMaskFrame shape="one" radius={0.3} className="aspect-[7/10] h-full max-h-full w-auto text-[#fbf8f1]" />
          </div>
          <h3 className={cn(headline, "pt-[6cqw]")}>
            Plant it once.
            <span className="block text-[#33424a]">Find it all season.</span>
          </h3>
          <Signature className="mt-[8cqw] text-white" />
        </Poster>

        <Poster className="bg-linear-to-b from-[#203229] to-[#415548] text-[#f6f5ee] @xl:col-span-2 @3xl:col-span-1">
          <h3 className={cn(headline, "pt-[8cqw]")}>
            <span className="block text-[#9fb2a6]">Seeds scatter.</span>
            Brightloom keeps.
          </h3>
          <div className="min-h-0 flex-1 px-[10cqw] pt-[7cqw]">
            <SteppedMaskFrame shape={shape} className="aspect-auto h-full">
              <Picture src="/studio/posters/garden.webp" alt="An evening garden full of flowers under a full moon" className="object-[50%_70%]" />
            </SteppedMaskFrame>
          </div>
          <Signature />
        </Poster>
      </div>

      <div role="group" aria-label="Shape of the third poster" className="flex flex-wrap items-center justify-center gap-2">
        {SHAPES.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={shape === name}
            aria-label={name}
            onClick={() => setShape(name)}
            className="flex size-11 cursor-pointer items-center justify-center rounded-lg border border-border bg-background text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background"
          >
            <SteppedMaskFrame shape={name} reveal={false} parallax={0} className="aspect-square w-6 text-current" />
          </button>
        ))}
      </div>
    </div>
  );
}

const PLOTS = ["Seeds", "Recipes", "Plans", "Trips", "Letters", "Sketches"] as const;

/** A field of signs: choose one and it grows into the big one. */
export function Field() {
  const [active, setActive] = useState(10);

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6 bg-[#11472f] p-6 text-[#f6f5ee] sm:p-8">
      <ShapeField columns={6} rows={4} activeIndex={active} onActiveChange={setActive} activeColor="#ffa3dc" label="Choose a bed" />
      <div aria-live="polite">
        <p className="text-5xl font-medium tracking-[-0.04em] text-[#ffa3dc]">1 garden</p>
        <p className="mt-2 text-sm text-[#cfe3d5]">
          Bed {active + 1} of 24, {PLOTS[active % PLOTS.length].toLowerCase()}, kept in the same place.
        </p>
      </div>
      <PlaceholderLogo brand={brand} className="text-base" />
    </div>
  );
}

/** The bottom edge comes apart into pixels and grows back under the pointer or with focus. */
export function Crumble() {
  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-4 bg-[#fbfaf6] p-6 pb-10 text-[#1d3128]">
      <p className="text-2xl leading-tight font-medium tracking-[-0.03em]">
        Let it scatter.
        <span className="block text-[#65706a]">Point at it and it comes back.</span>
      </p>
      <SteppedMaskFrame shape="notch" edge="crumble" radius={0.24} className="aspect-[4/5]" label="Picture with a crumbling edge">
        <Picture src="/studio/posters/dahlia.webp" alt="A coral dahlia against a morning sky" />
      </SteppedMaskFrame>
      <SteppedMaskFrame shape="step" edge="crumble" className="mt-6 aspect-[2/1] text-[#11472f]" />
    </div>
  );
}
