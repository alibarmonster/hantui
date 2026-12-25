"use client";

import { useState } from "react";
import {
  MaterialMascot,
  type MaterialMascotBody,
  type MaterialMascotMaterial,
  type MaterialMascotState,
} from "@/components/ui/material-mascot/material-mascot";
import { cn } from "@/lib/utils";

const MATERIALS: { id: MaterialMascotMaterial; label: string }[] = [
  { id: "jelly", label: "Jelly" },
  { id: "matrix", label: "Matrix" },
  { id: "sticker", label: "Sticker" },
];
const BODIES: { id: MaterialMascotBody; label: string }[] = [
  { id: "ghost", label: "Ghost" },
  { id: "block", label: "Block" },
  { id: "peak", label: "Peak" },
  { id: "octo", label: "Octo" },
  { id: "pocong", label: "Pocong" },
];
const STATES: { id: MaterialMascotState; label: string }[] = [
  { id: "idle", label: "Idle" },
  { id: "thinking", label: "Thinking" },
  { id: "wink", label: "Wink" },
  { id: "notify", label: "Notify" },
];

const CHIP =
  "h-10 cursor-pointer rounded-full border border-border px-3.5 text-[13px] font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background";

export function Default() {
  const [body, setBody] = useState<MaterialMascotBody>("ghost");
  const [state, setState] = useState<MaterialMascotState>("idle");
  const [autoplay, setAutoplay] = useState(true);

  const pickState = (next: MaterialMascotState) => {
    setAutoplay(false);
    setState(next);
  };

  return (
    <div className="flex w-full max-w-2xl flex-col items-center gap-5 py-2">
      <div className="grid w-full grid-cols-3 gap-2 sm:gap-6">
        {MATERIALS.map((material, i) => (
          <div key={material.id} className="flex min-w-0 flex-col items-center gap-2">
            <p className="text-[13px] font-semibold text-foreground">{material.label}</p>
            {/* The first one keeps time for all three. */}
            <MaterialMascot
              material={material.id}
              body={body}
              state={state}
              size={168}
              autoplay={i === 0 && autoplay}
              onBodyChange={setBody}
              onStateChange={setState}
              announce={i === 0 && !autoplay}
              onPoke={() => pickState("wink")}
            />
          </div>
        ))}
      </div>

      <div className="grid w-full grid-cols-3 gap-2 border-t border-border pt-3 sm:gap-6">
        {MATERIALS.map((material) => (
          <p key={material.id} className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <MaterialMascot material={material.id} body={body} state={state} size={32} label={`${material.label} assistant`} />
            32 px
          </p>
        ))}
      </div>

      <div role="group" aria-label="Body" className="flex flex-wrap justify-center gap-1.5">
        {BODIES.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={body === item.id}
            onClick={() => {
              setAutoplay(false);
              setBody(item.id);
            }}
            className={CHIP}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
        <div role="group" aria-label="State" className="flex flex-wrap justify-center gap-1.5">
          {STATES.map((item) => (
            <button key={item.id} type="button" aria-pressed={state === item.id} onClick={() => pickState(item.id)} className={CHIP}>
              {item.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={autoplay}
          onClick={() => setAutoplay((on) => !on)}
          className="flex h-10 cursor-pointer items-center gap-2 rounded-full px-1 text-[13px] font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span aria-hidden="true" className={cn("flex h-5 w-9 rounded-full p-0.5 transition-colors", autoplay ? "bg-primary" : "bg-border")}>
            <span className={cn("size-4 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none", autoplay && "translate-x-4")} />
          </span>
          Autoplay
        </button>
      </div>
    </div>
  );
}

const REPLIES: Record<MaterialMascotState, string> = {
  idle: "Here when you need me",
  thinking: "Reading your notes…",
  wink: "Got it",
  notify: "1 new reply",
};

export function ChatHeader() {
  const [state, setState] = useState<MaterialMascotState>("idle");

  return (
    <div className="flex w-full max-w-sm flex-col gap-4">
      <div className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 shadow-xs">
        <MaterialMascot body="pocong" material="jelly" state={state} size={56} label="Fernwick Helper" announce />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground">Fernwick Helper</p>
          <p className="truncate text-xs text-muted-foreground">{REPLIES[state]}</p>
        </div>
      </div>
      <div role="group" aria-label="Helper state" className="flex flex-wrap justify-center gap-1.5">
        {STATES.map((item) => (
          <button key={item.id} type="button" aria-pressed={state === item.id} onClick={() => setState(item.id)} className={CHIP}>
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}
