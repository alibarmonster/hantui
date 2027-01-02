"use client";

import { useEffect, useRef, useState } from "react";
import { PixelTrailSwipe } from "@/components/ui/pixel-trail-swipe/pixel-trail-swipe";

/** Three swipes, one for each trail. Each resets a little after it is confirmed. */
export function Default() {
  return (
    <div className="mx-auto flex w-full max-w-[25rem] flex-col gap-5">
      <PixelTrailSwipe label="Swipe to open the shop" confirmedLabel="Open" trail="wave" resetAfter={6000} />
      <PixelTrailSwipe label="Swipe to send" confirmedLabel="Sent" trail="patch" resetAfter={6000} />
      <PixelTrailSwipe label="Swipe to lock up" confirmedLabel="Locked" trail="streak" resetAfter={6000} />
    </div>
  );
}

/** A promise keeps the black field flowing until it settles. Every other try fails. */
export function Loading() {
  const attempt = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function send() {
    attempt.current += 1;
    const fails = attempt.current % 2 === 0;
    return new Promise<void>((resolve, reject) => {
      timer.current = window.setTimeout(() => (fails ? reject(new Error("Offline")) : resolve()), 2600);
    });
  }

  return (
    <div className="mx-auto w-full max-w-[25rem]">
      <PixelTrailSwipe
        label="Swipe to send"
        confirmedLabel="Sent"
        errorLabel="Not sent. Swipe again"
        trail="wave"
        onConfirm={send}
        resetAfter={4000}
      />
    </div>
  );
}

/** Controlled, with your own colors and a button that puts it back. */
export function Controlled() {
  const [state, setState] = useState<"idle" | "pending" | "confirmed" | "error">("idle");
  return (
    <div className="mx-auto flex w-full max-w-[25rem] flex-col items-center gap-4">
      <PixelTrailSwipe
        label="Swipe to lock up"
        confirmedLabel="Locked"
        trail="patch"
        colors={["#0ea5a4", "#2563eb", "#7c3aed", "#db2777"]}
        state={state}
        onStateChange={setState}
      />
      <button
        type="button"
        onClick={() => setState("idle")}
        disabled={state !== "confirmed"}
        className="min-h-11 rounded-md border border-input bg-background px-4 text-sm font-medium text-foreground hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
      >
        Unlock
      </button>
    </div>
  );
}
