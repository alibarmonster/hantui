"use client";

import { useRef } from "react";
import { CoinConnectSheet, type ConnectGroup, type ConnectState } from "@/components/ui/coin-connect-sheet/coin-connect-sheet";
import { RollingDigits } from "@/components/ui/rolling-digits/rolling-digits";
import { placeholderBrands } from "@/components/site/placeholder-logos";

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

function service(brand: string, name: string, color: string) {
  const Mark = (placeholderBrands.find((item) => item.name === brand) ?? placeholderBrands[0]).Mark;
  return { id: brand.toLowerCase(), name, color, mark: <Mark className="size-full" /> };
}

const GROUPS: ConnectGroup[] = [
  {
    id: "bank",
    title: "Where the money sits",
    description: "Jars, cards and the joint account",
    services: [
      service("Corvane", "Corvane Bank", "#1d6b57"),
      service("Pylonix", "Pylonix Credit", "#c2410c"),
      service("Fernwick", "Fernwick Savings", "#a16207"),
      service("Halvane", "Halvane Pay", "#4f46e5"),
      service("Orbiq", "Orbiq Card", "#0e7490"),
      service("Lumivo", "Lumivo Wallet", "#be185d"),
    ],
  },
  {
    id: "tools",
    title: "What the house runs on",
    description: "Power, water and the music box",
    services: [
      service("Mosaiq", "Mosaiq", "#7c3aed"),
      service("Tessaly", "Tessaly", "#15803d"),
      service("Quorvex", "Quorvex", "#1d4ed8"),
      service("Brightloom", "Brightloom", "#b45309"),
      service("Nimbra", "Nimbra", "#334155"),
    ],
  },
];

const ROWS = [
  { label: "Groceries", note: "Nine trips so far", amount: "$412.60" },
  { label: "Heating", note: "Colder than last March", amount: "$138.20" },
  { label: "Piano lessons", note: "Every other Tuesday", amount: "$90.00" },
  { label: "The boiler fund", note: "Halfway there", amount: "$640.00" },
];

function Page({ state }: { state: ConnectState }) {
  return (
    <div className="mx-auto flex min-h-[620px] w-full max-w-[390px] flex-col rounded-[34px] border border-border bg-background px-5 pt-7 pb-6 text-foreground">
      <p className="text-center text-[13px] font-semibold">Driftwell</p>
      <p className="mt-8 text-center text-sm text-muted-foreground">Left for the month</p>
      <p className="mt-1 text-center text-4xl font-semibold tracking-tight">
        <RollingDigits value={state.connected ? 2846.15 : 0} decimals={2} format={{ style: "currency", currency: "USD" }} animateOnMount={false} />
      </p>
      {state.connected ? (
        <>
          <p className="mt-9 text-xs text-muted-foreground">Since the first</p>
          <ul className="mt-2">
            {ROWS.map((row) => (
              <li key={row.label} className="flex items-center justify-between gap-3 py-2.5">
                <span>
                  <span className="block text-sm font-semibold">{row.label}</span>
                  <span className="block text-xs text-muted-foreground">{row.note}</span>
                </span>
                <span className="text-sm tabular-nums">{row.amount}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className="mt-16 text-center">
          <p className="text-[15px] font-semibold">An empty kitchen table</p>
          <p className="mx-auto mt-1 max-w-[30ch] text-[13px] leading-5 text-balance text-muted-foreground">Lay one account on it and Driftwell sorts the rest.</p>
        </div>
      )}
      <div className="mt-auto pt-6">
        <button
          type="button"
          onClick={state.openSheet}
          className="flex h-12 w-full cursor-pointer items-center justify-center rounded-full bg-foreground text-[15px] font-semibold text-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          {state.connected ? "Add one more" : "Add your first"}
        </button>
        <p className="mt-3 text-center text-xs text-muted-foreground">Sample data</p>
      </div>
    </div>
  );
}

/** Driftwell connects where the money sits or what the house runs on; the sum behind the sheet fills up. */
export function Default() {
  return (
    <CoinConnectSheet
      groups={GROUPS}
      steps={[
        { title: "Show us the jar", text: "Sign in where the household money comes in." },
        { title: "Name a worry", text: "Say what should never run out. We watch that one first." },
      ]}
      success={{ title: "All on the table", text: "Have a look behind this sheet. The month is filling in." }}
      onConnect={() => wait(1900)}
    >
      {(state) => <Page state={state} />}
    </CoinConnectSheet>
  );
}

/** The first try fails: one coin falls over and "Try again" connects. */
export function Retry() {
  const tries = useRef(0);
  return (
    <CoinConnectSheet
      groups={GROUPS}
      onConnect={async () => {
        await wait(1400);
        if (tries.current++ === 0) throw new Error("Sample failure");
      }}
    >
      {(state) => <Page state={state} />}
    </CoinConnectSheet>
  );
}
