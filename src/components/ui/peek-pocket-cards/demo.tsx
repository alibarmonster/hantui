"use client";

import { useState } from "react";
import { PeekPocketCards, type PocketItem } from "@/components/ui/peek-pocket-cards/peek-pocket-cards";

export function Plans() {
  const [plan, setPlan] = useState<string | null>(null);
  return (
    <div className="flex w-full max-w-3xl flex-col gap-4">
      <div className="text-center">
        <h2 className="font-sans text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">How much paper do you have?</h2>
        <p className="mt-1 text-sm text-muted-foreground">Driftwell keeps the household pile in order. Switch plans whenever.</p>
      </div>
      <PeekPocketCards selectedId={plan} onSelect={setPlan} />
      <p role="status" className="text-center text-[13px] text-muted-foreground">
        {plan ? `Picked: ${plan.charAt(0).toUpperCase()}${plan.slice(1)}.` : "Pick a pocket."}
      </p>
    </div>
  );
}

const FOLDERS: PocketItem[] = [
  { id: "garden", name: "Garden", note: "Seed packets, soil notes", color: "#4cd493", back: "#13824f", objects: [{ kind: "leaf" }, { kind: "snapshot" }] },
  { id: "bills", name: "Bills", note: "Power, water, the rest", color: "#ffd23f", back: "#e09b06", objects: [{ kind: "letter" }, { kind: "paycard" }] },
  { id: "trips", name: "Trips", note: "Bookings and passes", color: "#ff7a59", back: "#c93f20", objects: [{ kind: "ticket", color: "#4fb4ff" }, { kind: "tag", color: "#ffd23f", accent: "#0f1c3f" }] },
  { id: "pets", name: "Pets", note: "Jabs, chips, vet visits", color: "#ff9ec4", back: "#e0558f", objects: [{ kind: "snapshot", color: "#ffd9a8" }, { kind: "tag", color: "#8f80ff" }] },
  { id: "recipes", name: "Recipes", note: "Cards from the family", color: "#6cc4ff", back: "#1c6ecb", objects: [{ kind: "envelope" }, { kind: "letter", accent: "#ff7a59" }] },
];

export function Folders() {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="w-full max-w-4xl">
      <PeekPocketCards layout="strip" items={FOLDERS} selectedId={open} onSelect={setOpen} />
    </div>
  );
}
