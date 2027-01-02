"use client";

import { Check, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CRITTER_COLORS, CRITTER_COLS, CRITTER_ROWS, type CritterName } from "@/lib/critters";
import { createCritterPlayer, type CritterPlayer, type CritterSettings } from "@/lib/critters/player";
import { TERMINAL_COLORS, TERMINAL_PROMPT, terminalLineDelay, TerminalWindow } from "@/lib/terminal-window";
import { cn } from "@/lib/utils";

export type { CritterName } from "@/lib/critters";

export type CritterState = "running" | "done" | "error";

/** Colors to change. The animals themselves keep their own. Any CSS color works. */
export interface CritterColors {
  /** Behind the art and the text. "transparent" shows what is under it. */
  ground: string;
  /** The task and its result. Keep it readable on `ground`. */
  text: string;
  /** The animal's name. */
  muted: string;
  /** The check. */
  done: string;
  /** The stopped line. */
  error: string;
  /** The dotted ground line the animal stands on. */
  line: string;
}

export interface DotCritterLoaderProps {
  /** Which animal does the job. @default "owl" */
  critter?: CritterName;
  /** "done" plays the ending once; "error" stops the animal and turns the text red. @default "running" */
  state?: CritterState;
  /** The task, shown while it runs. Defaults to the animal's own task. */
  label?: string;
  /** Shown with a check once done. Defaults to the animal's own result. */
  doneLabel?: string;
  /** Shown in red on errors. Defaults to `label`. */
  errorLabel?: string;
  /** Progress from 0 to 100. It moves the animal along its line and makes this a progressbar. */
  progress?: number;
  /** Dot pitch in CSS px, at least 3. The stage is 60 by 14 dots and shrinks to fit. @default 4 */
  dot?: number;
  /** Colors to change; the rest keep their defaults. */
  colors?: Partial<CritterColors>;
  /** Holds the current picture. @default false */
  paused?: boolean;
  /** Additional classes for the outer box. */
  className?: string;
}

export interface CritterTask {
  /** Which animal does the job. */
  critter: CritterName;
  /** The task, shown while it runs. */
  label: string;
  /** Shown with a check once done. */
  doneLabel: string;
  /** Shown in red if `run` rejects. Defaults to `label`. */
  errorLabel?: string;
  /** Does the work: done when it resolves, stopped when it rejects or throws. Without it the line finishes on its own after a few seconds. */
  run?: () => Promise<unknown> | void;
}

export interface CritterTerminalProps {
  /** The command typed at the top. @default "studio critters" */
  command?: string;
  /** One animal per job. An empty list shows only the command. @default all twelve animals */
  tasks?: readonly CritterTask[];
  /** The prompt before the command. @default "you@studio ~ %" */
  prompt?: string;
  /** Called once every task has settled, with the number that failed. */
  onComplete?: (failed: number) => void;
  /** Additional classes for the window. */
  className?: string;
}

const COPY: Record<CritterName, { label: string; done: string }> = {
  owl: { label: "Reading it through", done: "Read and clear" },
  gator: { label: "Closing tickets", done: "Queue is empty" },
  ram: { label: "Pushing it up", done: "Broke through" },
  armadillo: { label: "Trying again", done: "Got it this time" },
  hippo: { label: "Eating the backlog", done: "Nothing left over" },
  salamander: { label: "Warming up", done: "Warm and ready" },
  puffer: { label: "Unpacking", done: "Unpacked" },
  whale: { label: "Starting the engine", done: "Engine running" },
  pelican: { label: "Fetching", done: "Got the goods" },
  hamster: { label: "Running the loop", done: "Loop closed" },
  snail: { label: "Taking its time", done: "Arrived" },
  seal: { label: "Juggling tasks", done: "Nothing dropped" },
};

const COLORS: CritterColors = {
  ground: TERMINAL_COLORS.ground,
  text: TERMINAL_COLORS.text,
  muted: TERMINAL_COLORS.muted,
  done: TERMINAL_COLORS.done,
  error: TERMINAL_COLORS.error,
  line: CRITTER_COLORS[CRITTER_COLORS.length - 1],
};

export function DotCritterLoader({
  critter = "owl",
  state = "running",
  label,
  doneLabel,
  errorLabel,
  progress,
  dot = 4,
  colors,
  paused = false,
  className,
}: DotCritterLoaderProps) {
  const task = label ?? COPY[critter].label;
  const failure = errorLabel ?? task;
  const share = progress === undefined ? undefined : Math.min(1, Math.max(0, progress / 100 || 0));
  const { ground, text, muted, done, error, line } = { ...COLORS, ...colors };
  const pitch = dot > 0 ? Math.max(3, dot) : 4;

  const hostRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const settingsRef = useRef<CritterSettings | null>(null);
  const playerRef = useRef<CritterPlayer | null>(null);

  // Declared before the canvas effect, so that a new canvas starts from the current props.
  useEffect(() => {
    const next: CritterSettings = { critter, state, progress: share, paused, line };
    settingsRef.current = next;
    playerRef.current?.update(next);
  }, [critter, state, share, paused, line]);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    const initial = settingsRef.current;
    if (!host || !canvas || !initial) return;
    const player = createCritterPlayer(host, canvas, initial);
    playerRef.current = player;
    return () => {
      playerRef.current = null;
      player.dispose();
    };
  }, []);

  // Spans throughout, so a loader may sit inside a button.
  return (
    <span
      data-state={state}
      className={cn("inline-flex w-fit min-w-0 max-w-full flex-col gap-1 rounded-lg p-3 text-left font-mono text-[13px] font-normal leading-5", className)}
      style={{ backgroundColor: ground, color: text }}
    >
      <span className="flex min-w-0 items-baseline gap-2">
        <span aria-hidden="true" className="w-[11ch] shrink-0" style={{ color: muted }}>
          {critter}
        </span>
        <span role="status" className="min-w-0 break-words" style={state === "error" ? { color: error } : undefined}>
          {state === "done" ? (
            <>
              <Check aria-hidden="true" className="mr-1.5 inline size-3.5 align-[-2px]" strokeWidth={3.5} style={{ color: done }} />
              <span className="sr-only">{task}: </span>
              {doneLabel ?? COPY[critter].done}
            </>
          ) : state === "error" ? (
            <>
              <X aria-hidden="true" className="mr-1.5 inline size-3.5 align-[-2px]" strokeWidth={3.5} />
              <span className="sr-only">{failure === task ? "Failed: " : `${task}: `}</span>
              {failure}
            </>
          ) : (
            task
          )}
        </span>
      </span>
      <span
        ref={hostRef}
        role={share === undefined ? undefined : "progressbar"}
        aria-label={share === undefined ? undefined : task}
        aria-valuemin={share === undefined ? undefined : 0}
        aria-valuemax={share === undefined ? undefined : 100}
        aria-valuenow={share === undefined ? undefined : state === "done" ? 100 : Math.round(share * 100)}
        className="relative block max-w-full"
        style={{ width: CRITTER_COLS * pitch, aspectRatio: `${CRITTER_COLS} / ${CRITTER_ROWS}` }}
      >
        <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" />
      </span>
    </span>
  );
}

const TASKS: readonly CritterTask[] = (Object.keys(COPY) as CritterName[]).map((critter) => ({
  critter,
  label: COPY[critter].label,
  doneLabel: COPY[critter].done,
}));

export function CritterTerminal({ command = "studio critters", tasks = TASKS, prompt = TERMINAL_PROMPT, onComplete, className }: CritterTerminalProps) {
  // A new list of jobs starts over; a re-render with the same one does not.
  const list = JSON.stringify([command, ...tasks.map((task) => [task.critter, task.label])]);
  const [results, setResults] = useState<{ list: string; states: Record<number, CritterState> }>({ list, states: {} });
  const latest = useRef({ command, tasks, onComplete });

  useEffect(() => {
    latest.current = { command, tasks, onComplete };
  });

  useEffect(() => {
    const { command: typed, tasks: jobs } = latest.current;
    const timers: number[] = [];
    let alive = true;
    let left = jobs.length;
    let failed = 0;

    const settle = (index: number, state: CritterState) => {
      if (!alive) return;
      setResults((now) => ({ list, states: { ...(now.list === list ? now.states : {}), [index]: state } }));
      if (state === "error") failed++;
      if (--left === 0) latest.current.onComplete?.(failed);
    };

    // Each job starts when its line appears. One without work of its own takes a few seconds.
    jobs.forEach((job, index) => {
      timers.push(
        window.setTimeout(() => {
          const work = job.run;
          if (!work) {
            timers.push(window.setTimeout(() => settle(index, "done"), 2600 + ((index * 5) % 12) * 420));
            return;
          }
          new Promise<unknown>((resolve) => resolve(work())).then(
            () => settle(index, "done"),
            () => settle(index, "error"),
          );
        }, terminalLineDelay(typed, index)),
      );
    });
    if (!jobs.length) timers.push(window.setTimeout(() => latest.current.onComplete?.(0), terminalLineDelay(typed, 0)));

    return () => {
      alive = false;
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [list]);

  return (
    <TerminalWindow title="studio" command={command} prompt={prompt} className={className} bodyClassName="grid grid-cols-1 gap-x-4 gap-y-3 @[35rem]:grid-cols-2">
      {tasks.map((task, index) => (
        <DotCritterLoader
          key={`${index}:${task.critter}`}
          critter={task.critter}
          state={results.list === list ? (results.states[index] ?? "running") : "running"}
          label={task.label}
          doneLabel={task.doneLabel}
          errorLabel={task.errorLabel}
          colors={{ ground: "transparent" }}
          className="p-0"
        />
      ))}
    </TerminalWindow>
  );
}
