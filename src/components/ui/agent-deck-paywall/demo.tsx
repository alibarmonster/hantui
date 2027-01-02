"use client";

import { useRef, useState } from "react";
import { AgentDeckPaywall } from "@/components/ui/agent-deck-paywall/agent-deck-paywall";
import type { Plan } from "@/lib/pricing/types";

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

const monthly: Plan = {
  id: "monthly",
  name: "Monthly",
  badge: "Quorvex Pro",
  description: "The five of them, every day",
  price: { amount: 12, currency: "USD", period: "a month" },
  features: [],
  cta: { label: "Try them for five days" },
};

const yearly: Plan = {
  ...monthly,
  id: "yearly",
  name: "Yearly",
  description: "Two months on us",
  price: { amount: 120, currency: "USD", period: "a year" },
  cta: { label: "Try them for a week" },
};

const TERMS: Record<string, string> = {
  monthly: "5 days free, then $12 a month until you cancel. Cancel any time in Settings. Sample data.",
  yearly: "7 days free, then $120 a year until you cancel. Cancel any time in Settings. Sample data.",
};

/** Quorvex offers its five agents on one plan. Swipe the deck, tap the front card, start the trial. */
export function Default() {
  return (
    <AgentDeckPaywall
      title={"More hands\nat Quorvex"}
      plans={[{ ...monthly, name: "Quorvex Pro" }]}
      terms={TERMS.monthly}
      onStart={() => wait(1400)}
    />
  );
}

/** Two plans as a radio group; the price rolls. The first start fails, so you can see "Try again". */
export function TwoPlans() {
  const [planId, setPlanId] = useState("yearly");
  const tries = useRef(0);
  return (
    <AgentDeckPaywall
      plans={[monthly, yearly]}
      planId={planId}
      onPlanChange={setPlanId}
      terms={TERMS[planId]}
      onStart={async () => {
        await wait(1200);
        if (tries.current++ === 0) throw new Error("Sample failure");
      }}
    />
  );
}
