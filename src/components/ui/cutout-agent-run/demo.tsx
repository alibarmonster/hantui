"use client";

import { useEffect, useState } from "react";
import { CutoutAgentRun, type CutoutAgentState } from "@/components/ui/cutout-agent-run/cutout-agent-run";
import { cn } from "@/lib/utils";

const STATES: CutoutAgentState[] = ["asking", "approved", "denied", "running", "paused", "done"];

/** The whole flow: answer the request, rein the run in, watch it finish. The picker jumps to any state. */
export function Default() {
  const [state, setState] = useState<CutoutAgentState>("asking");
  // Only a run started from the card finishes by itself; a picked state stays put.
  const [live, setLive] = useState(false);

  useEffect(() => {
    if (!live || state !== "running") return;
    const timer = window.setTimeout(() => setState("done"), 9000);
    return () => window.clearTimeout(timer);
  }, [live, state]);

  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-3">
      <CutoutAgentRun
        state={state}
        onStateChange={(next) => {
          setLive(true);
          setState(next);
        }}
      />
      <div role="group" aria-label="Show a state" className="flex flex-wrap justify-center gap-1.5">
        {STATES.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={state === item}
            onClick={() => {
              setLive(false);
              setState(item);
            }}
            className={cn(
              "min-h-11 cursor-pointer rounded-lg px-3 text-xs font-medium capitalize transition-colors focus-visible:ring-2 focus-visible:ring-ring",
              state === item ? "bg-foreground text-background" : "bg-muted text-foreground hover:bg-accent",
            )}
          >
            {item}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Uncontrolled and already at work: hold the picture to halt the hound, or press Pause to keep it there. */
export function AlreadyRunning() {
  return (
    <div className="mx-auto w-full max-w-sm">
      <CutoutAgentRun
        defaultState="running"
        brand="Fernwick"
        request={{ title: "Tidy 120 support tickets", detail: "Sample data · replies are saved as drafts" }}
      />
    </div>
  );
}
