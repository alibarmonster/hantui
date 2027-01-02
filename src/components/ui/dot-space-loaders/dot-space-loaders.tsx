"use client";

import { Check, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { observeTheme } from "@/lib/color";
import { createDotGrid } from "@/lib/dot-grid";
import { runCanvasLoop, type CanvasLoop } from "@/lib/glyph/canvas-loop";
import { createRandom } from "@/lib/random";
import { paintSpaceScene, SPACE_ART_COLORS, SPACE_COLS, SPACE_ROWS, SPACE_SCENES, spaceStars, type SpaceScene } from "@/lib/space-scenes/scenes";
import { TERMINAL_COLORS, TerminalWindow } from "@/lib/terminal-window";
import { cn } from "@/lib/utils";

export type { SpaceScene } from "@/lib/space-scenes/scenes";

export type SpaceState = "running" | "done" | "error";

/** Colors to change. The scenes themselves keep their own. Any CSS color works. */
export interface SpaceColors {
  /** Behind the scene and the text. "transparent" shows what is under it. */
  ground: string;
  /** The label. Keep it readable on `ground`. */
  text: string;
  /** The percentage. */
  muted: string;
  /** "done" and its check. */
  done: string;
  /** The stopped line. */
  error: string;
  /** Faint stars. */
  star: string;
  /** Bright stars and twinkles. */
  glint: string;
}

export interface DotSpaceLoaderProps {
  /** Which picture fills with the progress. @default "moon" */
  scene?: SpaceScene;
  /** Progress from 0 to 100. Without it the scene is indeterminate. */
  value?: number;
  /** Runs the scene back and forth between 10% and 60%, whatever `value` is. @default false */
  indeterminate?: boolean;
  /** What is loading. In the error state, say here why it stopped. Defaults to the scene name. */
  label?: string;
  /** "done" fills the scene and plays the ending; "error" drains the colors and holds. @default "running" */
  state?: SpaceState;
  /** Dot pitch in CSS px. The scene is 64 by 16 dots and shrinks to fit. @default 4 */
  dot?: number;
  /** Colors to change; the rest keep their defaults. */
  colors?: Partial<SpaceColors>;
  /** Shows the percentage, "done" or where it stopped. @default true */
  showValue?: boolean;
  /** Seed of the star field. @default 1 */
  seed?: number | string;
  /** Additional classes for the outer box. */
  className?: string;
}

export interface SpaceTask {
  /** Which picture fills with the progress. */
  scene: SpaceScene;
  /** What is loading. Defaults to the scene name. */
  label?: string;
  /** Progress from 0 to 100. Without it the task is indeterminate. */
  value?: number;
  /** Same as the loader's `state`. @default "running" */
  state?: SpaceState;
  /** Seed of the star field. Defaults to the row number. */
  seed?: number | string;
}

export interface SpaceTerminalProps {
  /** One loader per line. An empty list shows only the command. @default the six scenes, indeterminate */
  tasks?: readonly SpaceTask[];
  /** The command typed at the top. @default "studio space" */
  command?: string;
  /** Additional classes for the window. */
  className?: string;
}

const NAMES: Record<SpaceScene, string> = { moon: "Moon", eclipse: "Eclipse", ringed: "Ringed planet", hole: "Black hole", comet: "Comet", landing: "Landing" };

const COLORS: SpaceColors = {
  ground: TERMINAL_COLORS.ground,
  text: TERMINAL_COLORS.text,
  muted: TERMINAL_COLORS.muted,
  done: TERMINAL_COLORS.done,
  error: TERMINAL_COLORS.error,
  star: "#74747e",
  glint: "#e9e9ef",
};

const ENDING = 0.7;
/** Seconds between two paints: at most 15 a second. */
const PAINT_STEP = 1 / 15;

const toShare = (value: number) => Math.min(1, Math.max(0, value / 100 || 0));
const percent = (share: number) => (share >= 0.999 ? 100 : Math.floor(share * 100 + 0.001));

interface Settings {
  scene: SpaceScene;
  seed: number | string;
  value: number;
  indeterminate: boolean;
  state: SpaceState;
  star: string;
  glint: string;
}

interface Controller {
  update(next: Settings): void;
}

export function DotSpaceLoader({
  scene = "moon",
  value,
  indeterminate = false,
  label,
  state = "running",
  dot = 4,
  colors,
  showValue = true,
  seed = 1,
  className,
}: DotSpaceLoaderProps) {
  const name = label ?? NAMES[scene];
  const endless = indeterminate || value === undefined;
  const share = toShare(value ?? 0);
  const { ground, text, muted, done, error, star, glint } = { ...COLORS, ...colors };
  const pitch = dot > 0 ? dot : 4;
  const finished = state === "done" || (state === "running" && !endless && share >= 0.999);

  // The loop rewrites these as the scene moves; React only ever sets the first values.
  const [first] = useState(() => ({
    phase: state === "error" ? "error" : finished ? "done" : "running",
    text: endless ? "working" : `${percent(share)}%`,
    stopped: endless ? "stopped" : `stopped at ${percent(share)}%`,
  }));

  const rootRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const valueRef = useRef<HTMLSpanElement>(null);
  const stoppedRef = useRef<HTMLSpanElement>(null);
  const settingsRef = useRef<Settings | null>(null);
  const controllerRef = useRef<Controller | null>(null);

  // Declared before the canvas effect, so that a new canvas starts from the current props.
  useEffect(() => {
    const next: Settings = { scene, seed, value: share, indeterminate: endless, state, star, glint };
    settingsRef.current = next;
    controllerRef.current?.update(next);
  }, [scene, seed, share, endless, state, star, glint]);

  useEffect(() => {
    const root = rootRef.current;
    const host = hostRef.current;
    const canvas = canvasRef.current;
    const initial = settingsRef.current;
    if (!root || !host || !canvas || !initial) return;
    let s: Settings = initial;
    const inks = () => [s.star, s.glint, ...SPACE_ART_COLORS];
    const grid = createDotGrid(canvas, { cols: SPACE_COLS, rows: SPACE_ROWS, cell: 1, colors: inks(), dot: 0.86 });
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

    let stars = spaceStars(s.scene, s.seed);
    let offset = createRandom(`${s.scene}:${s.seed}`).range(0, 2);
    let clock = 0;
    let painted = -1;
    /** Back and forth between 10% and 60%. */
    const wander = () => {
      const u = (clock / 2.6 + offset) % 2;
      const p = u < 1 ? u : 2 - u;
      return 0.1 + 0.5 * p * p * (3 - 2 * p);
    };
    let shown = s.state === "done" ? 1 : s.indeterminate ? (s.state === "error" ? 0.36 : wander()) : s.value;
    // A loader that mounts finished shows its last picture, without replaying the ending.
    let ending = shown >= 0.999 && s.state !== "error" ? 1 : 0;

    const target = () => {
      if (s.state === "done") return 1;
      if (!s.indeterminate) return s.value;
      if (s.state === "error") return shown;
      return reduced.matches ? 0.36 : wander();
    };
    const atRest = () => {
      if (s.state === "error") return shown === target();
      if (s.indeterminate && s.state === "running") return false;
      return shown === target() && shown >= 0.999 && ending >= 1;
    };

    const write = () => {
      const phase = s.state === "error" ? "error" : shown >= 0.999 ? "done" : "running";
      if (root.dataset.phase !== phase) root.dataset.phase = phase;
      const running = s.indeterminate && s.state === "running" ? "working" : `${percent(shown)}%`;
      if (valueRef.current && valueRef.current.textContent !== running) valueRef.current.textContent = running;
      const stopped = s.indeterminate ? "stopped" : `stopped at ${percent(shown)}%`;
      if (stoppedRef.current && stoppedRef.current.textContent !== stopped) stoppedRef.current.textContent = stopped;
    };

    const paint = (still: boolean) => {
      const tick = still || atRest() ? 0 : Math.floor(clock * 12);
      paintSpaceScene(s.scene, { value: shown, ending, tick }, stars, grid.color, grid.size);
    };

    const loop: CanvasLoop = runCanvasLoop({
      host,
      canvas,
      rootMargin: "0px",
      isPaused: atRest,
      resize: ({ width }) => grid.place({ cell: width / SPACE_COLS }),
      render: ({ dt, still, dpr }) => {
        clock += dt;
        const goal = target();
        if (still) {
          shown = goal;
          ending = shown >= 0.999 && s.state !== "error" ? 1 : 0;
        } else {
          shown += (goal - shown) * (1 - Math.exp(-7 * dt));
          if (Math.abs(goal - shown) < 0.003) shown = goal;
          if (shown >= 0.999 && s.state !== "error") ending = Math.min(1, ending + dt / ENDING);
          else ending = 0;
        }
        if (still || dt === 0 || atRest() || clock - painted >= PAINT_STEP) {
          painted = clock;
          paint(still);
          write();
          grid.draw({ dpr });
        }
      },
    });

    const stopTheme = observeTheme(() => {
      grid.refresh();
      loop.redraw();
    });

    controllerRef.current = {
      update(next) {
        const before = s;
        s = next;
        grid.setColors(inks());
        if (before.scene !== next.scene || before.seed !== next.seed) {
          stars = spaceStars(next.scene, next.seed);
          offset = createRandom(`${next.scene}:${next.seed}`).range(0, 2);
        }
        loop.wake();
        loop.redraw();
      },
    };

    return () => {
      controllerRef.current = null;
      stopTheme();
      loop.dispose();
    };
  }, []);

  const announcement = state === "error" ? `${name}: stopped` : finished ? `${name}: done` : "";

  return (
    <div
      ref={rootRef}
      data-phase={first.phase}
      className={cn("group/space w-full min-w-0 rounded-lg p-3 font-mono text-[13px] leading-5 [container-type:inline-size]", className)}
      style={{ backgroundColor: ground, color: text }}
    >
      <div
        role="progressbar"
        aria-label={name}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={endless && state === "running" ? undefined : state === "done" ? 100 : percent(share)}
        aria-valuetext={state === "error" ? `stopped at ${percent(share)}%` : undefined}
        className="flex flex-col gap-1.5 @[23rem]:flex-row @[23rem]:items-center @[23rem]:gap-4"
      >
        <div
          ref={hostRef}
          aria-hidden="true"
          className="relative aspect-[4/1] max-w-full shrink-0 transition-[filter] duration-500 group-data-[phase=error]/space:grayscale motion-reduce:transition-none"
          style={{ width: SPACE_COLS * pitch }}
        >
          <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 size-full" />
        </div>
        <div aria-hidden="true" className="min-w-0">
          <div className="break-words">{name}</div>
          {showValue ? (
            <div className="tabular-nums" style={{ color: muted }}>
              <span ref={valueRef} className="group-data-[phase=done]/space:hidden group-data-[phase=error]/space:hidden">
                {first.text}
              </span>
              <span className="hidden items-center gap-1 group-data-[phase=done]/space:inline-flex" style={{ color: done }}>
                <Check className="size-3.5" strokeWidth={3} />
                done
              </span>
              <span className="hidden items-center gap-1 group-data-[phase=error]/space:inline-flex" style={{ color: error }}>
                <X className="size-3.5" strokeWidth={3} />
                <span ref={stoppedRef}>{first.stopped}</span>
              </span>
            </div>
          ) : null}
        </div>
      </div>
      <span role="status" className="sr-only">
        {announcement}
      </span>
    </div>
  );
}

const TASKS: readonly SpaceTask[] = SPACE_SCENES.map((scene) => ({ scene }));

export function SpaceTerminal({ tasks = TASKS, command = "studio space", className }: SpaceTerminalProps) {
  return (
    <TerminalWindow title="studio" command={command} className={className}>
      {tasks.map((task, index) => (
        <DotSpaceLoader
          key={`${index}:${task.scene}`}
          scene={task.scene}
          label={task.label}
          value={task.value}
          state={task.state}
          seed={task.seed ?? index + 1}
          colors={{ ground: "transparent" }}
          className="p-0"
        />
      ))}
    </TerminalWindow>
  );
}
