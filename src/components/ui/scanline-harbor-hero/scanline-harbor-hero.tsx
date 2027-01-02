"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent, type ReactNode } from "react";
import { createHarborEngine, type HarborEngine, type HarborSettings } from "@/lib/scanline-harbor/engine";
import type { BoxStage } from "@/lib/scanline-harbor/scene";
import { cn } from "@/lib/utils";

export type { BoxStage };

/** The box being followed. */
export interface HarborItem {
  /** Box number; its digits are what the search matches. */
  id: string;
  /** Short name on the label. */
  label: string;
  /** One line about the delivery. */
  note: string;
}

/** One step of the journey. */
export interface HarborStage {
  /** Which place in the port this step is. */
  id: BoxStage;
  /** Words for the step. */
  label: string;
}

export interface ScanlineHarborHeroProps {
  /** Headline. Mark one word with `data-harbor-bob` to let it bob. @default "It is on the river. So is your tea." */
  title?: ReactNode;
  /** Controlled stage of the tracked box. */
  stage?: BoxStage;
  /** Stage at first render when uncontrolled. @default "stack" */
  defaultStage?: BoxStage;
  /** Called when a stage is picked in the list. */
  onStageChange?: (stage: BoxStage) => void;
  /** The tracked box. @default box 318, green tea */
  item?: HarborItem;
  /** Steps in order, shown as a list. @default river, quay, stack, road */
  stages?: readonly HarborStage[];
  /** Called with what was typed into "Find a box". */
  onFind?: (query: string) => void;
  /** Color of every stroke. @default "#2c3f96" */
  ink?: string;
  /** Color of the one highlighted box and its label. @default "#b93a0b" */
  highlight?: string;
  /** Color of the sheet. @default "#f5f1e6" */
  paper?: string;
  /** Base color of the water tiles around the sheet. @default "#1f7f78" */
  border?: string;
  /** Seed of the stacks, sheds and tiles. @default 1 */
  seed?: number;
  /** Additional classes for the section. */
  className?: string;
}

const DEFAULT_TITLE = (
  <>
    <span className="block">It is on the river.</span>{" "}
    <span className="block">
      So is your{" "}
      <em data-harbor-bob className="inline-block text-(--harbor-ink) italic">
        tea
      </em>
      .
    </span>
  </>
);

const DEFAULT_ITEM: HarborItem = { id: "318", label: "Box 318, green tea", note: "Twelve tins, packed for the corner shop." };

const DEFAULT_STAGES: readonly HarborStage[] = [
  { id: "sea", label: "On the river" },
  { id: "quay", label: "Set on the quay" },
  { id: "stack", label: "Waiting in the stack" },
  { id: "road", label: "On the road" },
];

/** A river port drawn in horizontal strokes, with one box a crane really carries from ship to road. */
export function ScanlineHarborHero({
  title = DEFAULT_TITLE,
  stage,
  defaultStage = "stack",
  onStageChange,
  item = DEFAULT_ITEM,
  stages = DEFAULT_STAGES,
  onFind,
  ink = "#2c3f96",
  highlight = "#b93a0b",
  paper = "#f5f1e6",
  border = "#1f7f78",
  seed = 1,
  className,
}: ScanlineHarborHeroProps) {
  const [ownStage, setOwnStage] = useState(defaultStage);
  const [found, setFound] = useState<{ number: number; stack: string } | null>(null);
  const [query, setQuery] = useState("");
  const [miss, setMiss] = useState("");
  const current = stage ?? ownStage;
  const stageLabel = stages.find((entry) => entry.id === current)?.label ?? "";
  const tracked = Number(item.id.replace(/\D/g, "")) || 0;
  const inputId = useId();

  const hostRef = useRef<HTMLElement>(null);
  const tilesRef = useRef<HTMLCanvasElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const leaderRef = useRef<HTMLSpanElement>(null);
  const tallyRef = useRef<HTMLSpanElement>(null);
  const engineRef = useRef<HarborEngine | null>(null);
  const foundNumber = found?.number ?? null;
  const settingsRef = useRef<HarborSettings>({ stage: current, tracked, found: foundNumber, ink, highlight, paper, border, seed });

  useEffect(() => {
    settingsRef.current = { stage: current, tracked, found: foundNumber, ink, highlight, paper, border, seed };
    engineRef.current?.update();
  }, [current, tracked, foundNumber, ink, highlight, paper, border, seed, item.label, stageLabel]);

  useEffect(() => {
    const host = hostRef.current;
    const tiles = tilesRef.current;
    const sheet = sheetRef.current;
    const canvas = canvasRef.current;
    const area = areaRef.current;
    const label = labelRef.current;
    const leader = leaderRef.current;
    const tally = tallyRef.current;
    if (!host || !tiles || !sheet || !canvas || !area || !label || !leader || !tally) return;
    const engine = createHarborEngine(
      { host, tiles, sheet, canvas, area, label, leader, tally, bob: () => sheet.querySelector<HTMLElement>("[data-harbor-bob]") },
      () => settingsRef.current,
    );
    engineRef.current = engine;
    let alive = true;
    void document.fonts?.ready.then(() => {
      if (alive) engine.relayout();
    });
    return () => {
      alive = false;
      engineRef.current = null;
      engine.dispose();
    };
  }, []);

  const select = (next: BoxStage) => {
    setFound(null);
    setMiss("");
    setOwnStage(next);
    if (next !== current) onStageChange?.(next);
  };

  const find = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const typed = query.trim();
    setMiss("");
    if (!typed) {
      setFound(null);
      return;
    }
    onFind?.(typed);
    const digits = typed.replace(/\D/g, "");
    const number = Number(digits);
    if (digits && number === tracked) {
      setFound(null);
      return;
    }
    const hit = digits ? engineRef.current?.has(number) : null;
    if (hit) setFound({ number, stack: hit.stack });
    else {
      setFound(null);
      setMiss(digits ? `Box ${digits} is not in this port.` : "Type a box number, such as 304.");
    }
  };

  const point = (event: PointerEvent) => engineRef.current?.point(event.clientX, event.clientY);

  const focusRing = "focus-visible:ring-2 focus-visible:ring-(--harbor-ink) focus-visible:ring-offset-2 focus-visible:ring-offset-(--harbor-paper)";
  const rule = "color-mix(in srgb, var(--harbor-ink) 40%, var(--harbor-paper))";

  return (
    <section
      ref={hostRef}
      onPointerMove={point}
      onPointerDown={point}
      onPointerLeave={() => engineRef.current?.leave()}
      className={cn("@container relative isolate overflow-hidden rounded-2xl p-3", className)}
      style={{ "--harbor-ink": ink, "--harbor-highlight": highlight, "--harbor-paper": paper, backgroundColor: border } as CSSProperties}
    >
      <canvas ref={tilesRef} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" />
      <div className="relative @3xl:p-5">
        <div
          ref={sheetRef}
          className="relative flex min-h-[46rem] flex-col overflow-hidden shadow-[0_10px_30px_-12px_rgb(0_0_0/0.5)]"
          style={{ backgroundColor: paper, color: "color-mix(in srgb, var(--harbor-ink) 26%, black)" }}
        >
          <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" />

          <div className="relative flex flex-col items-center gap-4 px-4 pt-8 text-center @3xl:pt-11">
            <h2 className="font-serif text-[clamp(2.125rem,10cqw,3rem)] leading-[1.06] font-normal tracking-[-0.015em] @3xl:text-[clamp(2.75rem,5.6cqw,4.25rem)]">{title}</h2>
            <p role="status" className="max-w-md text-[0.9375rem] leading-relaxed text-pretty">
              {miss || (found ? `Box ${found.number} is resting in stack ${found.stack}.` : `${item.label}${stageLabel ? `: ${stageLabel}` : ""}. ${item.note}`)}
            </p>
            <form role="search" aria-label="Find a box" onSubmit={find} className="flex w-full max-w-[21rem]">
              <label htmlFor={inputId} className="sr-only">
                Find a box by number
              </label>
              <input
                id={inputId}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                inputMode="numeric"
                autoComplete="off"
                placeholder="Box number, try 304"
                className={cn("h-11 min-w-0 flex-1 border bg-transparent px-3 font-mono text-base placeholder:text-current placeholder:opacity-70 @3xl:text-[0.8125rem]", focusRing)}
                style={{ borderColor: rule }}
              />
              <button type="submit" className={cn("h-11 shrink-0 cursor-pointer px-4 font-mono text-[0.8125rem] font-semibold", focusRing)} style={{ backgroundColor: ink, color: paper }}>
                Find a box
              </button>
            </form>
            {stages.length ? (
              <ol aria-label="Tracking stages" className="grid w-full max-w-[21rem] grid-cols-2 gap-1.5 @3xl:flex @3xl:w-auto @3xl:max-w-none">
                {stages.map((entry, index) => {
                  const on = entry.id === current;
                  return (
                    <li key={entry.id} className="flex">
                      <button
                        type="button"
                        aria-current={on ? "step" : undefined}
                        onClick={() => select(entry.id)}
                        className={cn("flex min-h-11 w-full cursor-pointer items-center gap-2 border px-2.5 text-left font-mono text-[0.6875rem] leading-tight @3xl:px-3 @3xl:text-xs", focusRing)}
                        style={{ borderColor: on ? ink : rule, backgroundColor: on ? ink : paper, color: on ? paper : undefined }}
                      >
                        <span aria-hidden="true">{index + 1}</span>
                        {entry.label}
                      </button>
                    </li>
                  );
                })}
              </ol>
            ) : null}
          </div>

          <div ref={areaRef} className="relative min-h-[19rem] flex-1" />

          <div ref={labelRef} className="relative z-10 mx-3 my-3 px-3 py-2.5 @3xl:absolute @3xl:top-0 @3xl:left-0 @3xl:m-0 @3xl:w-56" style={{ backgroundColor: highlight, color: paper }}>
            <p className="font-mono text-xs font-semibold">{found ? `Box ${found.number}` : item.label}</p>
            <p className="mt-1 text-[0.8125rem] leading-snug">{found ? `Stack ${found.stack}. Not your shipment.` : `${stageLabel}${stageLabel ? ". " : ""}${item === DEFAULT_ITEM ? "Sample data." : ""}`}</p>
          </div>
          <span ref={leaderRef} aria-hidden="true" className="pointer-events-none absolute top-0 left-0 z-10 h-0.5 w-px origin-left opacity-0" style={{ backgroundColor: highlight }} />
          <span ref={tallyRef} aria-hidden="true" className="pointer-events-none absolute top-0 left-0 z-10 px-2 py-1 font-mono text-xs opacity-0" style={{ backgroundColor: ink, color: paper }} />
        </div>
      </div>
    </section>
  );
}
