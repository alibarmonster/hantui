"use client";

import { useState } from "react";
import { Feather } from "lucide-react";
import { KeycapCTA, KeycapWord } from "@/components/ui/keycap-cta/keycap-cta";

/** Fernwick `board` scene paired with Driftwell's moody `lamp` scene. Type on your keyboard to play the keys. */
export function Default() {
  const [pressCount, setPressCount] = useState(0);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <KeycapCTA
        scene="board"
        title={
          <>
            <span className="text-muted-foreground">
              Good notes
              <KeycapWord>
                <Feather className="size-[0.52em]" strokeWidth={1.9} aria-hidden="true" />
              </KeycapWord>
              need
            </span>
            <br />
            <span className="text-muted-foreground">a </span>
            <span className="text-foreground">quiet key.</span>
          </>
        }
        description="Built for calm drafts and clean handoffs at Fernwick, with every note staying local until you share it."
        keyLabel="Quiet"
        action={{
          label: pressCount > 0 ? `Started (${pressCount})` : "Start writing",
          onClick: () => setPressCount((n) => n + 1),
        }}
      />

      <KeycapCTA
        scene="lamp"
        title={
          <>
            Quiet focus for
            <br />
            everything due
          </>
        }
        description="Driftwell keeps nightly wrap-ups, budgets, and team notes in one steady place."
        keyLabel="Tonight"
        action={{
          label: "Open Driftwell",
          onClick: () => setPressCount((n) => n + 1),
        }}
      />
    </div>
  );
}

/** Standalone `board` scene with custom cursors and warm-sand keycaps. */
export function CustomBoard() {
  return (
    <div className="mx-auto w-full max-w-5xl">
      <KeycapCTA
        scene="board"
        keyLabel="Publish"
        cursors={[
          { name: "Mina", color: "#fde0a3" },
          { name: "Kael", color: "#bce6d4" },
        ]}
        colors={{
          chassis: "#e9e2d5",
          key: "#fbf9f4",
          modifier: "#dfd5c3",
          actionKey: "#d4c4aa",
          legend: "#4d4336",
        }}
        action={{ label: "Try Fernwick" }}
      />
    </div>
  );
}

/** Standalone `lamp` scene demonstrating pointer-driven lamp swing and hover brightening. */
export function LampSpotlight() {
  return (
    <div className="mx-auto w-full max-w-5xl">
      <KeycapCTA
        scene="lamp"
        keyLabel="Tonight"
        colors={{ lampGlow: "#f0d4b8" }}
        action={{ label: "Finish it tonight" }}
      />
    </div>
  );
}
