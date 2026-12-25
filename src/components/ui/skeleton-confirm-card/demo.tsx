"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw, AlertTriangle } from "lucide-react";
import {
  SkeletonConfirmCard,
  TaskReel,
  type SkeletonConfirmState,
  type TaskReelTile,
} from "@/components/ui/skeleton-confirm-card/skeleton-confirm-card";
import { placeholderBrands } from "@/components/site/placeholder-logos";

function BrandWordmark({ name }: { name: string }) {
  const brand = placeholderBrands.find((b) => b.name === name);
  if (!brand) return <span className="text-[15px] font-semibold">{name}</span>;
  const { Mark, label, wordmark } = brand;
  return (
    <span className="inline-flex items-center gap-1.5 text-[16px]">
      <Mark className="size-[17px]" />
      <span className={wordmark}>{label}</span>
    </span>
  );
}

/**
 * Full 5-beat story inside TaskReel:
 * 1. Focus (unblur over olive ground) -> 2. Working (shimmer + button progress bar) ->
 * 3. Done (rolling label + check + 90ms per-line bar-to-text swap) ->
 * 4 & 5. Pull back into rounded matte tiles with neighbors peeking from both sides.
 */
export function Default() {
  const [runKey, setRunKey] = useState(0);
  const [cardState, setCardState] = useState<SkeletonConfirmState>("working");
  const [pulledBack, setPulledBack] = useState(false);
  const [activeIndex, setActiveIndex] = useState(1);
  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  const playSequence = useCallback(() => {
    clearTimers();
    setActiveIndex(1);
    setPulledBack(false);
    setCardState("working");
    setRunKey((k) => k + 1);

    const tDone = window.setTimeout(() => {
      setCardState("done");
    }, 2150);

    const tPullBack = window.setTimeout(() => {
      setPulledBack(true);
    }, 3450);

    timersRef.current = [tDone, tPullBack];
  }, [clearTimers]);

  useEffect(() => {
    const start = window.setTimeout(() => {
      setCardState("done");
    }, 2150);
    const pull = window.setTimeout(() => {
      setPulledBack(true);
    }, 3450);
    timersRef.current = [start, pull];
    return clearTimers;
  }, [clearTimers]);

  const tiles = useMemo<TaskReelTile[]>(
    () => [
      {
        id: "driftwell",
        tone: "blue",
        label: "Driftwell review tile",
        brand: <BrandWordmark name="Driftwell" />,
        caption: "Keep studio reviews moving without thread sprawl",
        content: (
          <SkeletonConfirmCard
            defaultState="done"
            action={{ idle: "Move review", working: "Updating", done: "Review moved", error: "Try again" }}
            lines={[
              <span key="summary">
                Your design review is moved to{" "}
                <span className="underline decoration-[#22241f]/45 underline-offset-2">Room 4B, North Wing</span>.
              </span>,
              <span key="link" className="font-medium text-[#1c6799]">
                Open calendar
              </span>,
            ]}
            meta="16 Mar, 10:00 AM"
          />
        ),
      },
      {
        id: "brightloom",
        tone: "olive",
        label: "Brightloom booking tile",
        brand: <BrandWordmark name="Brightloom" />,
        caption: "Book tables with your team, minus the threads",
        content: (
          <SkeletonConfirmCard
            key={runKey}
            state={cardState}
            onStateChange={setCardState}
            focusIn={runKey >= 0 && !pulledBack}
            action={{ idle: "Book table", working: "Scheduling", done: "Scheduled", error: "Try again" }}
            lines={[
              <span key="summary">
                Your table for four is set at{" "}
                <span className="underline decoration-[#22241f]/45 underline-offset-2">Harbor Room, Pier 9</span>.
              </span>,
              <span key="link" className="font-medium text-[#1c6799]">
                See the route
              </span>,
            ]}
            meta="14 Mar, 7:30 PM"
          />
        ),
      },
      {
        id: "nimbra",
        tone: "lilac",
        label: "Nimbra invoice tile",
        brand: <BrandWordmark name="Nimbra" />,
        caption: "Queue team invoices before the day wraps up",
        content: (
          <SkeletonConfirmCard
            defaultState="done"
            action={{ idle: "Send invoice", working: "Sending", done: "Invoice sent", error: "Try again" }}
            lines={[
              <span key="summary">
                Invoice #4082 is queued for{" "}
                <span className="underline decoration-[#22241f]/45 underline-offset-2">Harbor Press, Net 15</span>.
              </span>,
              <span key="link" className="font-medium text-[#1c6799]">
                View receipt
              </span>,
            ]}
            meta="18 Mar, 4:15 PM"
          />
        ),
      },
    ],
    [cardState, pulledBack, runKey],
  );

  return (
    <div className="flex w-full flex-col items-center gap-4 px-3 sm:px-6">
      <TaskReel
        tiles={tiles}
        index={activeIndex}
        onIndexChange={setActiveIndex}
        pulledBack={pulledBack}
        label="Brightloom booking reel"
      />
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={playSequence}
          className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border border-border bg-background px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          Replay sequence
        </button>
        <button
          type="button"
          onClick={() => {
            clearTimers();
            setActiveIndex(1);
            setPulledBack(true);
            setCardState("done");
          }}
          className="inline-flex h-10 cursor-pointer items-center rounded-md border border-border bg-background px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
        >
          Show tiles
        </button>
      </div>
    </div>
  );
}

/** Standalone async card with retryable error handling. */
export function Standalone() {
  const [resetKey, setResetKey] = useState(0);
  const [failNext, setFailNext] = useState(false);
  const failNextRef = useRef(false);

  useEffect(() => {
    failNextRef.current = failNext;
  }, [failNext]);

  const handleBook = useCallback(async () => {
    await new Promise((resolve) => window.setTimeout(resolve, 1800));
    if (failNextRef.current) {
      setFailNext(false);
      throw new Error("Table unavailable");
    }
  }, []);

  return (
    <div className="flex w-full flex-col items-center gap-5 px-4 py-8">
      <div className="flex w-full max-w-[440px] items-center justify-center rounded-[18px] bg-[#666b2d] px-6 py-10">
        <SkeletonConfirmCard
          key={resetKey}
          className="max-w-[310px]"
          onAction={handleBook}
          action={{ idle: "Book table", working: "Scheduling", done: "Scheduled", error: "Try again" }}
          lines={[
            <span key="summary">
              Your table for four is set at{" "}
              <span className="underline decoration-[#22241f]/45 underline-offset-2">Harbor Room, Pier 9</span>.
            </span>,
            <span key="link" className="font-medium text-[#1c6799]">
              See the route
            </span>,
          ]}
          meta="14 Mar, 7:30 PM"
          errorMessage="Harbor Room is briefly offline. Tap Try again to retry."
        />
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => {
            setFailNext(true);
            failNextRef.current = true;
          }}
          aria-pressed={failNext}
          className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border border-border bg-background px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
        >
          <AlertTriangle className="size-3.5" aria-hidden="true" />
          {failNext ? "Next run will fail" : "Fail next run"}
        </button>
        <button
          type="button"
          onClick={() => {
            setFailNext(false);
            failNextRef.current = false;
            setResetKey((k) => k + 1);
          }}
          className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border border-border bg-background px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          Reset card
        </button>
      </div>
    </div>
  );
}

/** Controlled state and explicit progress inspector. */
export function Controlled() {
  const [state, setState] = useState<SkeletonConfirmState>("working");
  const [progress, setProgress] = useState(0.54);
  const states: SkeletonConfirmState[] = ["idle", "working", "done", "error"];

  return (
    <div className="flex w-full flex-col items-center gap-5 px-4 py-8">
      <div className="flex w-full max-w-[440px] items-center justify-center rounded-[18px] bg-[#666b2d] px-6 py-10">
        <SkeletonConfirmCard
          className="max-w-[310px]"
          state={state}
          onStateChange={setState}
          progress={state === "working" ? progress : undefined}
          onAction={async () => {
            await new Promise((resolve) => window.setTimeout(resolve, 1400));
          }}
          action={{ idle: "Book table", working: "Scheduling", done: "Scheduled", error: "Try again" }}
          lines={[
            <span key="summary">
              Your table for four is set at{" "}
              <span className="underline decoration-[#22241f]/45 underline-offset-2">Harbor Room, Pier 9</span>.
            </span>,
            <span key="link" className="font-medium text-[#1c6799]">
              See the route
            </span>,
          ]}
          meta="14 Mar, 7:30 PM"
        />
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        {states.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={state === s}
            onClick={() => setState(s)}
            className="inline-flex h-10 cursor-pointer items-center rounded-md border border-border bg-background px-3.5 text-sm font-medium capitalize text-foreground transition-colors hover:bg-muted aria-pressed:bg-foreground aria-pressed:text-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
          >
            {s}
          </button>
        ))}
      </div>

      <label className="flex w-full max-w-[320px] items-center gap-3 text-sm text-muted-foreground">
        <span className="shrink-0 tabular-nums">Progress {Math.round(progress * 100)}%</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={progress}
          onChange={(e) => {
            setState("working");
            setProgress(Number(e.target.value));
          }}
          className="h-10 w-full cursor-pointer accent-[#185d8e]"
        />
      </label>
    </div>
  );
}
