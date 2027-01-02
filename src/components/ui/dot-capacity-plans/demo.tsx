"use client";

import { DotCapacityPlans, type CapacityPlan } from "@/components/ui/dot-capacity-plans/dot-capacity-plans";

/** Brightloom prices by the loom. Move the slider and the cheapest plan that fits steps forward. */
export function Default() {
  return (
    <div className="mx-auto w-full max-w-4xl px-1 py-4 sm:px-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-10 gap-y-3">
        <h2 className="font-serif text-4xl leading-[1.12] font-normal tracking-[-0.02em] sm:text-5xl">
          Pay for looms,
          <br />
          not for weavers.
        </h2>
        <p className="max-w-[34ch] text-sm leading-relaxed text-muted-foreground">
          Brightloom counts the looms you run. Put the whole shift on it, apprentices too. The price stays where it is.
        </p>
      </div>
      <DotCapacityPlans />
      <p className="mt-6 text-xs text-muted-foreground">Sample data</p>
    </div>
  );
}

const ROOMS: readonly CapacityPlan[] = [
  {
    id: "studio",
    name: "Studio",
    capacity: 100,
    price: { amount: 25, currency: "EUR", period: "a month" },
    features: ["One shared board", "Email support"],
    cta: { label: "Open a studio", href: "#studio" },
  },
  {
    id: "works",
    name: "Works",
    capacity: 2000,
    tone: "ink",
    price: { amount: 180, currency: "EUR", period: "a month" },
    features: ["Boards for every line", "Answers within a day"],
    cta: { label: "Open a works", href: "#works" },
  },
];

/** Two plans and large limits: one dot stands for many spools. */
export function ManyPerDot() {
  return (
    <div className="mx-auto w-full max-w-2xl px-1 py-4 sm:px-6">
      <DotCapacityPlans plans={ROOMS} unit="spools" defaultNeed={600} accent="#0b7a5c" />
      <p className="mt-6 text-xs text-muted-foreground">Sample data for Nimbra.</p>
    </div>
  );
}

/** A plain table: no slider, so the dots show only what each plan holds. */
export function Still() {
  return (
    <div className="mx-auto w-full max-w-4xl px-1 py-4 sm:px-6">
      <DotCapacityPlans showSlider={false} />
      <p className="mt-6 text-xs text-muted-foreground">Sample data</p>
    </div>
  );
}
