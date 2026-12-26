"use client";

import { useRef, useState, type FormEvent } from "react";
import { getPlaceholderBrand, PlaceholderLogo } from "@/components/site/placeholder-logos";
import { ContourWell } from "@/components/ui/contour-well/contour-well";

const driftwell = getPlaceholderBrand("Driftwell");

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-4 focus-visible:ring-offset-(--contour-well-ground)";

/** A Driftwell call to action: one well around the button, a second around the email field. */
export function Default() {
  const button = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [joined, setJoined] = useState(false);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setJoined(true);
  };

  return (
    <ContourWell anchor={[button, field]} className="mx-auto min-h-[42rem] max-w-5xl rounded-xl">
      <form onSubmit={submit} className="flex min-h-[42rem] flex-col justify-between gap-32 p-4 sm:p-8 lg:flex-row lg:items-end lg:gap-8">
        <div className="w-fit max-w-sm rounded-2xl bg-(--contour-well-ground) p-5">
          <PlaceholderLogo brand={driftwell} className="text-base" />
          <h2 className="mt-3 text-5xl font-semibold tracking-tight sm:text-7xl">Go deeper.</h2>
          <p className="mt-3 text-base leading-relaxed">Field notes on slow water, sent to your inbox once a month.</p>
        </div>
        <div className="flex flex-col items-center gap-24 self-center pb-10 lg:mr-16 lg:pb-24">
          <button
            ref={button}
            type="submit"
            className={`min-h-14 cursor-pointer rounded-xl bg-white px-10 text-base font-medium text-neutral-950 hover:bg-neutral-100 ${FOCUS}`}
          >
            Get the notes
          </button>
          <div className="relative max-w-full">
            <input
              ref={field}
              type="email"
              name="email"
              required
              aria-label="Email address"
              placeholder="you@example.com"
              autoComplete="email"
              className={`h-12 w-64 max-w-full rounded-xl bg-white px-4 text-base text-neutral-950 placeholder:text-neutral-500 ${FOCUS}`}
            />
            <p role="status" className="absolute inset-x-0 top-full mt-3 text-center text-sm">
              {joined && <span className="rounded-lg bg-white px-3 py-1.5 text-neutral-950">Check your inbox.</span>}
            </p>
          </div>
        </div>
      </form>
    </ContourWell>
  );
}

/** No anchor: the well wraps the child, here in a second pair of colors with less lean. */
export function Wrapped() {
  return (
    <ContourWell colors={["#3b1f45", "#8a567f"]} tilt={0.35} seed={4} className="mx-auto max-w-3xl rounded-xl">
      <button
        type="button"
        className={`min-h-14 cursor-pointer rounded-full bg-white px-10 text-base font-medium text-neutral-950 hover:bg-neutral-100 ${FOCUS}`}
      >
        Start the survey
      </button>
    </ContourWell>
  );
}
