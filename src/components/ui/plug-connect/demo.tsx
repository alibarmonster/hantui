"use client";

import { useState } from "react";
import { PlugConnect, type PlugConnectState } from "@/components/ui/plug-connect/plug-connect";
import { getPlaceholderBrand } from "@/components/site/placeholder-logos";
import { cn } from "@/lib/utils";

const lumivo = getPlaceholderBrand("Lumivo");
const corvane = getPlaceholderBrand("Corvane");
const pylonix = getPlaceholderBrand("Pylonix");
const driftwell = getPlaceholderBrand("Driftwell");
const orbiq = getPlaceholderBrand("Orbiq");
const tessaly = getPlaceholderBrand("Tessaly");

function wait(ms: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

/**
 * Interactive Lumivo to Corvane connector with a switch that simulates a connection failure.
 */
export function Default() {
  const [shouldFail, setShouldFail] = useState(false);

  async function handleConnect() {
    await wait(900);
    if (shouldFail) {
      throw new Error("Auth token expired");
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-3">
      <PlugConnect
        from={{ name: lumivo.name, icon: <lumivo.Mark /> }}
        to={{ name: corvane.name, icon: <corvane.Mark /> }}
        onConnect={handleConnect}
      />

      <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-2.5 text-card-foreground">
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground">Simulate connection failure</p>
          <p className="text-xs text-muted-foreground">
            The next attempt is refused and the plug pops back out.
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={shouldFail}
          aria-label="Simulate connection failure"
          onClick={() => setShouldFail((value) => !value)}
          className={cn(
            "relative inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg outline-none",
            "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "flex h-6 w-11 items-center rounded-full border p-0.5 transition-colors",
              shouldFail
                ? "border-destructive bg-destructive"
                : "border-input bg-surface-2",
            )}
          >
            <span
              className={cn(
                "size-4 rounded-full bg-background transition-transform",
                shouldFail ? "translate-x-5" : "translate-x-0",
              )}
            />
          </span>
        </button>
      </div>
    </div>
  );
}

const CONTROLLED_STATES: { id: PlugConnectState; label: string }[] = [
  { id: "disconnected", label: "Disconnected" },
  { id: "connecting", label: "Connecting" },
  { id: "connected", label: "Connected" },
  { id: "error", label: "Error" },
];

/**
 * Controlled connection state synced with external state buttons and a 4-pin harness.
 */
export function Controlled() {
  const [state, setState] = useState<PlugConnectState>("disconnected");

  async function handleConnect() {
    await wait(800);
  }

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-3">
      <PlugConnect
        state={state}
        onStateChange={setState}
        from={{ name: pylonix.name, icon: <pylonix.Mark /> }}
        to={{ name: driftwell.name, icon: <driftwell.Mark /> }}
        pins={4}
        onConnect={handleConnect}
        errorMessage="Peer socket timed out"
      />

      <div
        role="group"
        aria-label="Controlled connection state"
        className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border bg-card p-2"
      >
        {CONTROLLED_STATES.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={state === item.id}
            onClick={() => setState(item.id)}
            className={cn(
              "min-h-11 flex-1 cursor-pointer rounded-lg px-3 text-xs font-medium transition-colors outline-none",
              "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
              state === item.id
                ? "bg-foreground text-background"
                : "bg-surface text-foreground hover:bg-surface-2",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Custom architectural ink and body tones with a 6-pin harness and custom status labels.
 */
export function CustomPalette() {
  return (
    <div className="mx-auto w-full max-w-[560px]">
      <PlugConnect
        defaultState="connected"
        from={{ name: orbiq.name, icon: <orbiq.Mark /> }}
        to={{ name: tessaly.name, icon: <tessaly.Mark /> }}
        pins={6}
        ink="#291d19"
        body="#e7cdc0"
        messages={{
          disconnected: "Standby",
          connecting: "Verifying link...",
          connected: "Link active",
          error: "Port unreachable",
        }}
      />
    </div>
  );
}
