"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Pause, Play } from "lucide-react";
import {
  DotSphereStatus,
  type DotSphereForm,
  type DotSphereState,
} from "@/components/ui/dot-sphere-status/dot-sphere-status";
import { duration, ease } from "@/lib/motion";
import { cn } from "@/lib/utils";

const STATES: { id: DotSphereState; label: string }[] = [
  { id: "idle", label: "Idle" },
  { id: "listening", label: "Listening" },
  { id: "thinking", label: "Thinking" },
  { id: "searching", label: "Searching" },
  { id: "speaking", label: "Speaking" },
  { id: "done", label: "Done" },
  { id: "error", label: "Error" },
];

const FORMS: { id: DotSphereForm; label: string }[] = [
  { id: "moon", label: "Moon" },
  { id: "ripple", label: "Ripple" },
  { id: "drape", label: "Drape" },
];

/** Speech-like audio level active only during listening/speaking; stops completely otherwise. */
function useSimulatedLevel(active: boolean) {
  const [level, setLevel] = useState(0);
  useEffect(() => {
    if (!active) return;
    let timer = 0;
    const start = performance.now();
    const tick = () => {
      const s = (performance.now() - start) / 1000;
      const syllables = Math.max(0, Math.sin(s * 9.2) * Math.sin(s * 2.4 + 0.8));
      const phrase = Math.sin(s * 0.95) > -0.35 ? 1 : 0.12;
      setLevel(Math.min(1, syllables * phrase * 1.15));
      timer = window.setTimeout(tick, 64);
    };
    tick();
    return () => window.clearTimeout(timer);
  }, [active]);
  return active ? level : 0;
}

export function Default() {
  const [state, setState] = useState<DotSphereState>("thinking");
  const [autoplay, setAutoplay] = useState(false);
  const reduceMotion = useReducedMotion();
  const level = useSimulatedLevel(
    (state === "listening" || state === "speaking") && !reduceMotion,
  );

  useEffect(() => {
    if (!autoplay || reduceMotion) return;
    const id = window.setInterval(() => {
      setState((prev) => {
        const idx = STATES.findIndex((s) => s.id === prev);
        return STATES[(idx + 1) % STATES.length].id;
      });
    }, 3000);
    return () => window.clearInterval(id);
  }, [autoplay, reduceMotion]);

  const currentLabel = STATES.find((s) => s.id === state)?.label ?? "Idle";
  const isError = state === "error";

  return (
    <div className="flex w-full max-w-3xl flex-col items-center gap-6 px-2 py-4">
      {/* Trio row: shrinks cleanly on 360px screens */}
      <div className="grid w-full grid-cols-3 items-end justify-items-center gap-3 sm:gap-8">
        {FORMS.map((item) => (
          <div
            key={item.id}
            className="flex w-full max-w-[200px] flex-col items-center gap-3"
          >
            <DotSphereStatus
              form={item.id}
              state={state}
              level={level}
              size={200}
              showLabel={false}
              seed={`trio-${item.id}`}
              className="w-full"
            />
            <span className="text-xs font-medium text-muted-foreground sm:text-sm">
              {item.label}
            </span>
          </div>
        ))}
      </div>

      {/* Shared state readout and 7-dot progress indicator */}
      <div className="flex flex-col items-center gap-2.5">
        <div className="relative flex h-7 min-w-28 items-center justify-center overflow-hidden">
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={state}
              initial={
                reduceMotion
                  ? { opacity: 0 }
                  : { opacity: 0, filter: "blur(4px)", y: 3 }
              }
              animate={
                reduceMotion
                  ? { opacity: 1 }
                  : { opacity: 1, filter: "blur(0px)", y: 0 }
              }
              exit={
                reduceMotion
                  ? { opacity: 0 }
                  : { opacity: 0, filter: "blur(4px)", y: -3 }
              }
              transition={{ duration: duration.quick, ease: ease.out }}
              className={cn(
                "text-lg font-medium tracking-tight",
                isError ? "text-destructive-text" : "text-foreground",
              )}
            >
              {currentLabel}
            </motion.span>
          </AnimatePresence>
        </div>

        <div
          className="flex items-center gap-1"
          role="group"
          aria-label="Step through states"
        >
          {STATES.map((s) => {
            const active = state === s.id;
            return (
              <button
                key={s.id}
                type="button"
                aria-label={s.label}
                aria-pressed={active}
                onClick={() => {
                  setAutoplay(false);
                  setState(s.id);
                }}
                className="inline-flex h-10 w-6 cursor-pointer items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "size-1.5 rounded-full transition-colors",
                    active
                      ? isError
                        ? "bg-destructive-text"
                        : "bg-foreground"
                      : "bg-border hover:bg-muted-foreground",
                  )}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* State picker and autoplay control */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        <div
          className="flex flex-wrap items-center justify-center gap-1 rounded-xl border border-border bg-surface p-1"
          role="group"
          aria-label="Agent state"
        >
          {STATES.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={state === s.id}
              onClick={() => {
                setAutoplay(false);
                setState(s.id);
              }}
              className="h-10 cursor-pointer rounded-lg px-3 text-[13px] font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-xs"
            >
              {s.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          aria-pressed={autoplay}
          onClick={() => setAutoplay((v) => !v)}
          className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-input bg-background px-3.5 text-[13px] font-medium text-foreground outline-none transition-colors hover:bg-surface focus-visible:ring-2 focus-visible:ring-ring"
        >
          {autoplay ? (
            <Pause className="size-3.5" aria-hidden="true" />
          ) : (
            <Play className="size-3.5" aria-hidden="true" />
          )}
          {autoplay ? "Stop" : "Autoplay"}
        </button>
      </div>
    </div>
  );
}

const HEADER_SUBTITLES: Record<DotSphereState, string> = {
  idle: "Ready to help",
  listening: "Listening…",
  thinking: "Thinking through your note…",
  searching: "Searching workspace docs…",
  speaking: "Responding…",
  done: "Finished",
  error: "Could not reach service",
};

export function ChatHeader() {
  const [state, setState] = useState<DotSphereState>("listening");
  const reduceMotion = useReducedMotion();
  const level = useSimulatedLevel(
    (state === "listening" || state === "speaking") && !reduceMotion,
  );
  const isError = state === "error";

  return (
    <div className="flex w-full max-w-md flex-col gap-4">
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3 shadow-xs">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full border border-border bg-surface">
            <DotSphereStatus
              form="moon"
              state={state}
              level={level}
              size={32}
              showLabel={false}
              seed="chat-header"
            />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">
              Lumivo Assistant
            </p>
            <p
              className={cn(
                "truncate text-xs",
                isError ? "font-medium text-destructive-text" : "text-muted-foreground",
              )}
            >
              {HEADER_SUBTITLES[state]}
            </p>
          </div>
        </div>
        <span
          className={cn(
            "shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium",
            isError
              ? "border-destructive-text/40 text-destructive-text"
              : "border-border text-muted-foreground",
          )}
        >
          {STATES.find((s) => s.id === state)?.label}
        </span>
      </div>

      <div
        className="flex flex-wrap justify-center gap-1"
        role="group"
        aria-label="Preview chat header state"
      >
        {STATES.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={state === s.id}
            onClick={() => setState(s.id)}
            className="h-10 cursor-pointer rounded-lg border border-transparent px-2.5 text-xs font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-border aria-pressed:bg-surface aria-pressed:text-foreground"
          >
            {s.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function StateMatrix() {
  return (
    <div className="relative w-full max-w-4xl overflow-x-auto pb-2">
      <table className="w-full min-w-[560px] border-collapse">
        <thead>
          <tr>
            <th className="py-2 pr-3 text-left text-xs font-medium text-muted-foreground">
              Form
            </th>
            {STATES.map((s) => (
              <th
                key={s.id}
                className="px-1.5 py-2 text-center text-xs font-medium text-muted-foreground"
              >
                {s.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {FORMS.map((f) => (
            <tr key={f.id} className="border-t border-border/60">
              <th className="py-3 pr-3 text-left text-xs font-medium text-foreground">
                {f.label}
              </th>
              {STATES.map((s) => (
                <td key={s.id} className="px-1.5 py-3 text-center">
                  <div className="flex justify-center">
                    <DotSphereStatus
                      form={f.id}
                      state={s.id}
                      level={s.id === "listening" || s.id === "speaking" ? 0.65 : 0}
                      size={76}
                      showLabel={false}
                      seed={`matrix-${f.id}-${s.id}`}
                      paused
                    />
                  </div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
