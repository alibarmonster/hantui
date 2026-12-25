"use client";

import { useState } from "react";
import { LanyardBadge } from "@/components/ui/lanyard-badge/lanyard-badge";

export function Speaker() {
  return <LanyardBadge name="Mara Lindqvist" role="Speaker" brand="Corvane" />;
}

export function HostPortrait() {
  return <LanyardBadge name="Idris Okoye" role="Host" brand="Halvane" front="portrait" portrait="/studio/portraits/idris-tone.webp" color="#a8431a" strapLength={130} />;
}

/** The side is held by the parent, so a button elsewhere can turn the card too. */
export function Controlled() {
  const [flipped, setFlipped] = useState(true);
  return (
    <div className="flex w-full flex-col items-center gap-3">
      <LanyardBadge name="Noor Haddad" role="Organizer" brand="Fernwick" color="#14614f" strapColor="#2c4a42" flipped={flipped} onFlippedChange={setFlipped} />
      <button
        type="button"
        onClick={() => setFlipped((value) => !value)}
        className="h-11 rounded-full border border-border bg-background px-5 text-[13px] font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
      >
        {flipped ? "Show the front" : "Show the schedule"}
      </button>
    </div>
  );
}
