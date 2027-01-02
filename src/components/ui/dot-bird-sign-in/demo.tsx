"use client";

import { useState } from "react";
import { PlaceholderLogo, getPlaceholderBrand } from "@/components/site/placeholder-logos";
import {
  DotBirdSignIn,
  type DotBirdSignInError,
  type DotBirdSignInState,
  type DotBirdSignInValues,
} from "@/components/ui/dot-bird-sign-in/dot-bird-sign-in";
import { cn } from "@/lib/utils";

const STATES: readonly DotBirdSignInState[] = ["idle", "pending", "success", "error"];
const LUMIVO = getPlaceholderBrand("Lumivo");

/** Lumivo sign-in with an interactive state picker; typing never stores or sends anything. */
export function Default() {
  const [state, setState] = useState<DotBirdSignInState>("idle");
  const [error, setError] = useState<DotBirdSignInError | null>(null);
  const [note, setNote] = useState<string>("Try focusing Email, typing a Password, toggling Show, or clicking the bird.");

  function pickState(next: DotBirdSignInState) {
    setState(next);
    setError(next === "error" ? { field: "password", message: "That password did not match. Try again." } : null);
    setNote(
      next === "pending"
        ? "Wings beat faster while waiting."
        : next === "success"
          ? "The bird flies across the card."
          : next === "error"
            ? "The bird scatters into dots and reassembles."
            : "Try focusing Email, typing a Password, toggling Show, or clicking the bird.",
    );
  }

  function handleSubmit(values: DotBirdSignInValues) {
    setError(null);
    setNote(`Local preview only (${values.email}) - nothing is stored or sent.`);
    return new Promise<void>((resolve) => {
      window.setTimeout(resolve, 1100);
    });
  }

  return (
    <div className="w-full space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Sign-in state" className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-medium text-muted-foreground">State</span>
          {STATES.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={state === option}
              onClick={() => pickState(option)}
              className={cn(
                "min-h-11 cursor-pointer rounded-lg px-3 text-xs font-medium capitalize transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                state === option ? "bg-foreground text-background" : "bg-muted text-foreground hover:bg-accent",
              )}
            >
              {option}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">{note}</p>
      </div>

      <DotBirdSignIn
        title="Come in,"
        emphasis="it is windy out."
        description="Hang your coat anywhere. Everything is where you left it yesterday."
        brand={<PlaceholderLogo brand={LUMIVO} />}
        state={state}
        onStateChange={(next) => {
          setState(next);
          if (next !== "error") setError(null);
        }}
        error={error}
        onSubmit={handleSubmit}
        onAccount={() => {
          setNote("Work-account button pressed - local preview only.");
          return new Promise<void>((resolve) => {
            window.setTimeout(resolve, 900);
          });
        }}
      />
    </div>
  );
}

/** Calm sky without technical brackets or numbered tags, and a deeper midnight palette. */
export function CleanSky() {
  return (
    <DotBirdSignIn
      title="Come in,"
      emphasis="the wind settled."
      description="Everything your team wrote today is waiting inside."
      brand={<PlaceholderLogo brand={getPlaceholderBrand("Nimbra")} />}
      annotations={false}
      colors={{
        sky: "#142952",
        skyGlow: "#27519c",
        dot: "#f8fafc",
        dotMuted: "#93c5fd",
        accent: "#142952",
        accentInk: "#f8fafc",
      }}
    />
  );
}
