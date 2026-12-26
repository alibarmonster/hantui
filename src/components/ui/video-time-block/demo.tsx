"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { getPlaceholderBrand, PlaceholderLogo } from "@/components/site/placeholder-logos";
import {
  VideoTimeBlock,
  type VideoTimeBlockState,
} from "@/components/ui/video-time-block/video-time-block";
import { cn } from "@/lib/utils";

const PYLONIX = getPlaceholderBrand("Pylonix");

const STATE_OPTIONS: readonly { id: VideoTimeBlockState; label: string }[] = [
  { id: "empty", label: "Empty" },
  { id: "ready", label: "Ready" },
  { id: "processing", label: "Processing" },
  { id: "done", label: "Done" },
  { id: "error", label: "Error" },
];

/**
 * Pylonix video search hero with the procedural two-boat harbor clip, curved glass track fences,
 * slice previews on hover, and a skewed bottom clip shelf.
 */
export function Default() {
  return (
    <div className="mx-auto w-full max-w-4xl">
      <VideoTimeBlock
        eyebrow={<PlaceholderLogo brand={PYLONIX} className="text-xs text-muted-foreground" />}
        title="Ask your footage anything."
        prompt="Follow both boats"
        defaultState="done"
        defaultAngle={34}
      />
    </div>
  );
}

/**
 * Step through all five lifecycle stages (empty, ready, processing, done, error) or replay the
 * full timeline choreography from skewed clip shelf to extruded time block.
 */
export function States() {
  const [stage, setStage] = useState<VideoTimeBlockState>("empty");
  const [playingSeq, setPlayingSeq] = useState(false);
  const submitTimerRef = useRef<number | null>(null);

  const clearSubmitTimer = () => {
    if (submitTimerRef.current !== null) {
      window.clearTimeout(submitTimerRef.current);
      submitTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearSubmitTimer();
  }, []);

  useEffect(() => {
    if (!playingSeq) return;
    const steps: { state: VideoTimeBlockState; at: number }[] = [
      { state: "ready", at: 950 },
      { state: "processing", at: 2300 },
      { state: "done", at: 3800 },
    ];
    const timers = steps.map((item) =>
      window.setTimeout(() => {
        setStage(item.state);
        if (item.state === "done") setPlayingSeq(false);
      }, item.at),
    );
    return () => {
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, [playingSeq]);

  const replaySequence = () => {
    clearSubmitTimer();
    setStage("empty");
    setPlayingSeq(true);
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card p-2">
        <div role="group" aria-label="Block stage" className="flex flex-wrap items-center gap-1">
          {STATE_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={stage === option.id}
              onClick={() => {
                clearSubmitTimer();
                setPlayingSeq(false);
                setStage(option.id);
              }}
              className={cn(
                "min-h-11 cursor-pointer rounded-lg px-3 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                stage === option.id
                  ? "bg-foreground text-background"
                  : "bg-muted text-foreground hover:bg-accent",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={replaySequence}
          className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          Replay sequence
        </button>
      </div>

      <VideoTimeBlock
        eyebrow={<PlaceholderLogo brand={PYLONIX} className="text-xs text-muted-foreground" />}
        title="Ask your footage anything."
        prompt={stage === "empty" ? "" : "Follow both boats"}
        state={stage}
        onStateChange={setStage}
        onClipSelect={() => {
          clearSubmitTimer();
          setPlayingSeq(false);
          setStage("ready");
        }}
        onPromptSubmit={() => {
          clearSubmitTimer();
          setPlayingSeq(false);
          setStage("processing");
          submitTimerRef.current = window.setTimeout(() => {
            submitTimerRef.current = null;
            setStage("done");
          }, 1350);
        }}
      />
    </div>
  );
}

/**
 * Scrubbed mid-clip view highlighting the front video plane slid back through the prism while
 * already-seen footage remains as a translucent glass wireframe outline.
 */
export function Scrubbed() {
  return (
    <div className="mx-auto w-full max-w-4xl">
      <VideoTimeBlock
        eyebrow={<PlaceholderLogo brand={PYLONIX} className="text-xs text-muted-foreground" />}
        title="Scrub through time as volume."
        prompt="Follow both boats"
        defaultState="done"
        defaultTime={3.4}
        defaultAngle={38}
      />
    </div>
  );
}
