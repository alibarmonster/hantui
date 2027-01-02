"use client";

import { useState } from "react";
import { PlaceholderLogo, getPlaceholderBrand } from "@/components/site/placeholder-logos";
import {
  PlaneFooter,
  ScenePlans,
  StorybookSections,
} from "@/components/ui/storybook-sections/storybook-sections";
import type { Plan } from "@/lib/pricing/types";

const FERNWICK = <PlaceholderLogo brand={getPlaceholderBrand("Fernwick")} className="text-2xl text-white" />;

/** All five blocks set as one page for Fernwick, a made-up garden planner. Sample data. */
export function Default() {
  return <StorybookSections footer={{ brand: FERNWICK }} className="rounded-2xl border border-border" />;
}

const YEARLY_PLANS: readonly Plan[] = [
  {
    id: "seed",
    name: "Seed",
    description: "For one small plot or a sunny windowsill.",
    price: { amount: { monthly: 0, yearly: 0 }, currency: "USD", period: "per month" },
    features: ["Up to three beds", "Sowing dates for your region", "Frost notes by email"],
    cta: { label: "Start with Seed" },
  },
  {
    id: "bed",
    name: "Bed",
    description: "For a kitchen garden you feed people from.",
    price: { amount: { monthly: 9, yearly: 7 }, currency: "USD", period: "per month" },
    features: ["Unlimited beds and rows", "Rotation that follows last year", "Share a plot with five people"],
    cta: { label: "Choose Bed" },
    tone: "accent",
  },
];

/** `ScenePlans` on its own, with a billing toggle and different scenes under the sheets. */
export function Plans() {
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <div className="mx-auto w-full max-w-3xl">
      <ScenePlans
        plans={YEARLY_PLANS}
        scenes={["coast", "evening"]}
        defaultBilling="yearly"
        onSelect={(plan) => setPicked(plan.name)}
        note="Sample data. Yearly prices are shown per month."
      />
      <p role="status" className="mt-3 min-h-5 text-center text-sm text-muted-foreground">
        {picked ? `${picked} picked. Nothing is charged in this demo.` : ""}
      </p>
    </div>
  );
}

/** `PlaneFooter` on its own. Scroll it into view to send the plane across. */
export function Footer() {
  return (
    <div className="w-full">
      <PlaneFooter brand={FERNWICK} />
    </div>
  );
}
