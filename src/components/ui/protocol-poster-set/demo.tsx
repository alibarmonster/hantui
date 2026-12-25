"use client";

import { useState } from "react";
import { Pause, Play } from "lucide-react";
import {
  PosterSet,
  ProtocolPoster,
  type PosterId,
} from "@/components/ui/protocol-poster-set/protocol-poster-set";

export function Default() {
  return <PosterSet className="rounded-lg border border-border" />;
}

export function SingleCard() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-6 rounded-xl border border-border bg-surface p-6 sm:flex-row sm:items-start sm:gap-8 sm:p-8">
      <ProtocolPoster
        id="ledger"
        className="w-44 shrink-0 border border-border/60 shadow-sm sm:w-48"
      />
      <div className="min-w-0 space-y-3 text-left sm:pt-4">
        <p className="font-mono text-xs font-semibold tracking-wider text-muted-foreground uppercase">
          Empty state · Orbiq
        </p>
        <h3 className="font-display text-2xl font-semibold tracking-tight text-foreground">
          No entries recorded yet
        </h3>
        <p className="max-w-[42ch] text-sm leading-relaxed text-text-secondary">
          Once your first transaction settles, each record appears here in append-only order with
          its address prefix and relative weight. Nothing is overwritten or removed from history.
        </p>
        <p className="font-mono text-xs text-muted-foreground">
          Educational preview only · sample layout
        </p>
      </div>
    </div>
  );
}

const QUICK_PICKS: ReadonlyArray<{ id: PosterId; label: string }> = [
  { id: "stake", label: "Stake" },
  { id: "oracle", label: "Oracle" },
  { id: "hash", label: "Hash" },
  { id: "merge", label: "Merge" },
  { id: "chain", label: "Chain" },
];

export function Controlled() {
  const [playing, setPlaying] = useState(true);
  const [activeId, setActiveId] = useState<PosterId | null>(null);

  return (
    <div className="w-full space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2">
        <button
          type="button"
          onClick={() => setPlaying((prev) => !prev)}
          className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 text-xs font-semibold text-foreground transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {playing ? (
            <>
              <Pause className="size-3.5" aria-hidden="true" />
              Pause loops
            </>
          ) : (
            <>
              <Play className="size-3.5" aria-hidden="true" />
              Play loops
            </>
          )}
        </button>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Open a poster">
          {QUICK_PICKS.map((pick) => (
            <button
              key={pick.id}
              type="button"
              aria-haspopup="dialog"
              onClick={() => setActiveId(pick.id)}
              className="min-h-10 cursor-pointer rounded-md border border-border bg-background px-2.5 font-mono text-xs font-medium text-foreground transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {pick.label}
            </button>
          ))}
        </div>
      </div>

      <PosterSet
        playing={playing}
        activeId={activeId}
        onActiveChange={setActiveId}
        className="rounded-lg border border-border"
      />
    </div>
  );
}
