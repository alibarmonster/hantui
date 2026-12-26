"use client";

import { NeedleVortexField } from "@/components/ui/needle-vortex-field/needle-vortex-field";
import { placeholderBrands } from "@/components/site/placeholder-logos";

const orbiq = placeholderBrands.find((brand) => brand.name === "Orbiq");

/** A tall poster card: the whirl drifts on its own and follows your pointer. */
export function Default() {
  return (
    <article className="relative mx-auto w-full max-w-sm overflow-hidden rounded-xl border border-border bg-background">
      <NeedleVortexField className="h-[640px]">
        <div className="pointer-events-none absolute inset-x-0 top-0 bg-linear-to-b from-background from-65% to-transparent p-6 pb-14">
          <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
            {orbiq ? <orbiq.Mark className="size-4" /> : null}
            Orbiq
          </p>
          <h3 className="mt-3 max-w-[12ch] text-3xl font-semibold tracking-[-0.02em] text-foreground">
            Find the quiet middle.
          </h3>
        </div>
        <p className="pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-background from-60% to-transparent p-6 pt-12 font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
          Move to comb the field. Click to ripple it.
        </p>
      </NeedleVortexField>
    </article>
  );
}

/** A wide background in `flow` mode: seeded wind that parts around the pointer. */
export function Wind() {
  return (
    <NeedleVortexField mode="flow" seed={6} className="mx-auto max-w-5xl rounded-xl border border-border">
      <div className="pointer-events-none grid min-h-[360px] place-items-center px-6">
        <p className="rounded-full border border-border bg-background px-5 py-2.5 text-center text-sm font-medium text-foreground">
          Orbiq reads the whole field
        </p>
      </div>
    </NeedleVortexField>
  );
}
