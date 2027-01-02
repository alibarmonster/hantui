"use client";

import { useEffect, useState } from "react";
import { DotSpaceLoader, SpaceTerminal, type SpaceState, type SpaceTask } from "@/components/ui/dot-space-loaders/dot-space-loaders";

const SCENES: readonly Pick<SpaceTask, "scene" | "label">[] = [
  { scene: "moon", label: "Moon" },
  { scene: "eclipse", label: "Eclipse" },
  { scene: "ringed", label: "Ringed planet" },
  { scene: "hole", label: "Black hole" },
  { scene: "comet", label: "Comet" },
  { scene: "landing", label: "Landing" },
];

/** All six scenes on one slider. Drag it to 100 to see the endings. */
export function Default() {
  const [value, setValue] = useState(54);
  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-3">
      <SpaceTerminal tasks={SCENES.map((item) => ({ ...item, value }))} />
      <label className="flex min-h-11 items-center gap-3 text-sm text-foreground">
        <span className="shrink-0">Progress</span>
        <input type="range" min={0} max={100} value={value} onChange={(event) => setValue(Number(event.target.value))} className="h-11 w-full min-w-0 accent-primary" />
        <span className="w-10 text-right tabular-nums">{value}%</span>
      </label>
    </div>
  );
}

const BUTTON = "inline-flex min-h-11 items-center justify-center rounded-md border border-border bg-background px-4 text-sm font-medium text-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";

/** An upload that lands. The second button loses the connection halfway. */
export function Upload() {
  const [run, setRun] = useState<{ id: number; fails: boolean } | null>(null);
  const [value, setValue] = useState(0);
  const [state, setState] = useState<SpaceState>("running");

  useEffect(() => {
    if (!run) return;
    let next = 0;
    const timer = window.setInterval(() => {
      next = Math.min(100, next + 7);
      if (run.fails && next >= 56) {
        setValue(56);
        setState("error");
        window.clearInterval(timer);
        return;
      }
      setValue(next);
      if (next >= 100) window.clearInterval(timer);
    }, 260);
    return () => window.clearInterval(timer);
  }, [run]);

  const start = (fails: boolean) => {
    setValue(0);
    setState("running");
    setRun({ id: (run?.id ?? 0) + 1, fails });
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-3">
      <DotSpaceLoader
        key={run?.id ?? 0}
        scene="landing"
        value={value}
        state={state}
        label={state === "error" ? "Connection lost" : run ? "Uploading field-notes.zip" : "field-notes.zip"}
        seed={7}
      />
      <div className="flex flex-wrap gap-2">
        <button type="button" className={BUTTON} onClick={() => start(false)}>
          Upload
        </button>
        <button type="button" className={BUTTON} onClick={() => start(true)}>
          Upload on a bad line
        </button>
      </div>
    </div>
  );
}
