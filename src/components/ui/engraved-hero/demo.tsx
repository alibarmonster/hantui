"use client";

import { useState } from "react";
import { PlaceholderLogo, getPlaceholderBrand } from "@/components/site/placeholder-logos";
import { EngravedHero, type EngravedHeroNav } from "@/components/ui/engraved-hero/engraved-hero";

function navFor(name: string, links: readonly string[]): EngravedHeroNav {
  return {
    brand: <PlaceholderLogo brand={getPlaceholderBrand(name)} />,
    links: links.map((label) => ({ label, href: `#${label.toLowerCase().replaceAll(" ", "-")}` })),
    action: { label: "Sign in", href: "#sign-in" },
  };
}

/** Fernwick: the footbridge beside the words. */
export function Default() {
  return (
    <EngravedHero
      as="h2"
      scene="footbridge"
      nav={navFor("Fernwick", ["Surveys", "Field notes", "Guides", "Pricing"])}
      className="rounded-2xl border border-border"
    />
  );
}

/** Nimbra: terrain along the bottom. */
export function Terrain() {
  return (
    <EngravedHero
      as="h2"
      scene="terrain"
      nav={navFor("Nimbra", ["Forecasts", "Stations", "Docs"])}
      title="Know the weather a ridge ahead"
      description="Nimbra turns readings from your own stations into a forecast for every slope you work on."
      actions={[
        { label: "Place a station", href: "#station" },
        { label: "See the map", href: "#map" },
      ]}
      className="rounded-2xl border border-border"
    />
  );
}

/** Brightloom: a greenhouse framing the words. */
export function Greenhouse() {
  return (
    <EngravedHero
      as="h2"
      scene="greenhouse"
      nav={navFor("Brightloom", ["Climate", "Crops", "Journal"])}
      title="A calm climate for every bench"
      description="Set light, water and air once, and Brightloom keeps the house steady through the night."
      actions={[
        { label: "Plan a house", href: "#plan" },
        { label: "How it grows", href: "#how" },
      ]}
      className="rounded-2xl border border-border"
    />
  );
}

/** Corvane: two arms reaching for the button. */
export function Cranes() {
  const [queued, setQueued] = useState(false);
  return (
    <EngravedHero
      as="h2"
      scene="cranes"
      nav={navFor("Corvane", ["Lifts", "Sites", "Safety"])}
      title="Two cranes, one careful lift"
      description="Corvane times every swing on a shared plan, so crews meet the load at the same moment."
      actions={[
        { label: queued ? "Lift queued" : "Queue a lift", onClick: () => setQueued((value) => !value) },
        { label: "Tour the plan", href: "#tour" },
      ]}
      className="rounded-2xl border border-border"
    />
  );
}
