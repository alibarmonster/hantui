"use client";

import { useState } from "react";
import { StackSwapFigure, type StackSwapSlot, type StackSwapValue } from "@/components/ui/stack-swap-figure/stack-swap-figure";

/** An agent builder: three choices, one creature. */
export function Default() {
  return (
    <div className="mx-auto w-full max-w-3xl">
      <p className="text-sm font-medium text-muted-foreground">Lumivo</p>
      <h3 className="mb-4 text-2xl font-semibold tracking-[-0.02em] text-foreground">Build your agent. Swap any part.</h3>
      <StackSwapFigure label="Lumivo agent builder" />
    </div>
  );
}

const RIG: readonly StackSwapSlot[] = [
  {
    id: "model",
    label: "Model",
    options: [
      { id: "quick", label: "Quick", part: "spring" },
      { id: "deep", label: "Deep", part: "tuft" },
      { id: "local", label: "Local", part: "crate", disabled: true },
    ],
  },
  {
    id: "memory",
    label: "Memory",
    options: [
      { id: "none", label: "None", part: "spring" },
      { id: "long", label: "Long", part: "crate" },
      { id: "shared", label: "Shared", part: "tuft" },
    ],
  },
  {
    id: "tools",
    label: "Tools",
    options: [
      { id: "web", label: "Web", part: "button" },
      { id: "files", label: "Files", part: "crate" },
      { id: "code", label: "Code", part: "spring" },
    ],
  },
];

const clash = (value: StackSwapValue) =>
  value.model === "quick" && value.memory === "long" ? "Quick cannot hold long memory. Pick Deep or a lighter memory." : null;

/** A mix that does not work makes the figure shake its head. One option is switched off. */
export function InvalidMix() {
  return (
    <div className="mx-auto w-full max-w-3xl">
      <StackSwapFigure
        slots={RIG}
        defaultValue={{ model: "deep", memory: "long", tools: "web" }}
        invalid={clash}
        palette={{ ground: "#2f2a52" }}
        label="Agent rig"
      />
    </div>
  );
}

/** A drawing of your own as a part: a lamp on a block, in the `0 0 200 112` box of the top slot. */
const lamp = (
  <g>
    <rect x="96" y="22" width="8" height="34" rx="3" fill="var(--stack-paper)" />
    <circle cx="100" cy="20" r="16" fill="var(--stack-sun)" />
    <rect x="40" y="52" width="120" height="56" rx="10" fill="var(--stack-sky)" />
    <circle cx="78" cy="80" r="9" fill="var(--stack-ink)" />
    <circle cx="122" cy="80" r="9" fill="var(--stack-ink)" />
  </g>
);

const CUSTOM: readonly StackSwapSlot[] = [
  {
    id: "head",
    label: "Head",
    options: [
      { id: "lamp", label: "Lamp", part: lamp },
      { id: "mop", label: "Mop", part: "tuft" },
    ],
  },
  RIG[1],
  RIG[2],
];

/** Controlled from outside, with a custom SVG head and no Shuffle button. */
export function CustomPart() {
  const [value, setValue] = useState<StackSwapValue>({ head: "lamp", memory: "shared", tools: "code" });
  return (
    <div className="mx-auto w-full max-w-3xl">
      <StackSwapFigure slots={CUSTOM} value={value} onValueChange={setValue} shuffle={false} label="Desk bot builder" />
    </div>
  );
}
