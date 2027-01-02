"use client";

import { useEffect, useRef, useState } from "react";
import { CritterTerminal, DotCritterLoader, type CritterName, type CritterState } from "@/components/ui/dot-critter-loaders/dot-critter-loaders";

const BUTTON = "inline-flex min-h-11 items-center justify-center rounded-md border border-border bg-background px-4 text-sm font-medium text-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring";

/** All twelve at work in one terminal. */
export function Default() {
  const [round, setRound] = useState(0);
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-start gap-3">
      <CritterTerminal key={round} />
      <button type="button" className={BUTTON} onClick={() => setRound(round + 1)}>
        Run again
      </button>
    </div>
  );
}

/** A button that shows its own work. */
export function InAButton() {
  const [phase, setPhase] = useState<"idle" | "running" | "done">("idle");
  const timer = useRef(0);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const start = () => {
    if (phase === "running") return;
    setPhase("running");
    timer.current = window.setTimeout(() => setPhase("done"), 3000);
  };

  return (
    <div className="flex justify-center">
      <button type="button" onClick={start} aria-busy={phase === "running"} className="flex max-w-full rounded-xl focus-visible:ring-2 focus-visible:ring-ring">
        <DotCritterLoader
          critter="hamster"
          state={phase === "done" ? "done" : "running"}
          paused={phase === "idle"}
          label={phase === "idle" ? "Press to run" : "Running the loop"}
          className="rounded-xl"
        />
      </button>
    </div>
  );
}

const NAMES: readonly CritterName[] = ["owl", "gator", "ram", "armadillo", "hippo", "salamander", "puffer", "whale", "pelican", "hamster", "snail", "seal"];

/** One animal at a time, with its three states and `progress`. */
export function States() {
  const [critter, setCritter] = useState<CritterName>("ram");
  const [state, setState] = useState<CritterState>("running");
  const [progress, setProgress] = useState(50);
  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center gap-4">
      <DotCritterLoader critter={critter} state={state} progress={progress} dot={5} errorLabel="The connection dropped" />
      <div className="flex w-full flex-wrap justify-center gap-2">
        <select
          aria-label="Animal"
          value={critter}
          onChange={(event) => {
            setCritter(event.target.value as CritterName);
            setState("running");
          }}
          className={BUTTON}
        >
          {NAMES.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <button type="button" className={BUTTON} onClick={() => setState("running")}>
          Run
        </button>
        <button type="button" className={BUTTON} onClick={() => setState("done")}>
          Finish
        </button>
        <button type="button" className={BUTTON} onClick={() => setState("error")}>
          Fail
        </button>
      </div>
      <label className="flex min-h-11 w-full items-center gap-3 text-sm text-foreground">
        <span className="shrink-0">Progress</span>
        <input type="range" min={0} max={100} value={progress} onChange={(event) => setProgress(Number(event.target.value))} className="h-11 w-full min-w-0 accent-primary" />
        <span className="w-10 text-right tabular-nums">{progress}%</span>
      </label>
    </div>
  );
}
