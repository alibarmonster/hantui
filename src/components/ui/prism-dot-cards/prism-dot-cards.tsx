"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { createPrismStage, type PrismTone } from "@/lib/prism-dots/engine";
import type { PrismShape } from "@/lib/prism-dots/shapes";
import { cn } from "@/lib/utils";

export type { PrismTone } from "@/lib/prism-dots/engine";
export type { PrismShape } from "@/lib/prism-dots/shapes";

export interface PrismItem {
  /** Stable id, used as the key. */
  id: string;
  /** Card heading. */
  title: string;
  /** One line under the heading. */
  description: string;
  /** The dotted form that fills the card. */
  shape: PrismShape;
  /** Makes the whole card one link. */
  href?: string;
}

export interface PrismDotsProps {
  /** Which dotted form to draw. @default "wing" */
  shape?: PrismShape;
  /** "dark" is light dots on black, "light" is dark dots on paper. @default "dark" */
  tone?: PrismTone;
  /** Reach of the colored zone around the pointer, in px. @default 70 */
  radius?: number;
  /** How many single dots hold a color at rest. @default 9 */
  idleSparks?: number;
  /** Seed of the dots and their colors. @default 1 */
  seed?: number | string;
  /** Classes for the box. It takes the size you give it. */
  className?: string;
}

export interface PrismDotCardsProps {
  /** The cards, in order. Four Tessaly cards by default. */
  items?: readonly PrismItem[];
  /** Line at the bottom of every card. A string gets a small mark in front; null leaves it out. @default "Tessaly" */
  brand?: ReactNode;
  /** Cards per row once there is room, 1 to 4. @default 2 */
  columns?: number;
  /** Reach of the colored zone around the pointer, in px. @default 70 */
  radius?: number;
  /** "dark" is black cards, "light" is paper cards with dark dots. @default "dark" */
  tone?: PrismTone;
  /** How many single dots per card hold a color at rest. @default 9 */
  idleSparks?: number;
  /** Seed of the dots and their colors. @default 1 */
  seed?: number | string;
  /** Extra classes for the outer element. */
  className?: string;
}

const ITEMS: readonly PrismItem[] = [
  { id: "lighter", title: "Runs lighter", description: "Sips power, even on a busy Monday.", shape: "wing", href: "#runs-lighter" },
  { id: "grows", title: "Grows on cue", description: "Puts out another chair when guests arrive.", shape: "horizon", href: "#grows-on-cue" },
  { id: "quiet", title: "Keeps its mouth shut", description: "What you tell it stays in the room.", shape: "arch", href: "#keeps-quiet" },
  { id: "way", title: "Knows the way", description: "Finds the right desk without asking twice.", shape: "rings", href: "#knows-the-way" },
];

// Both the ground and the text are fixed colors, so a card looks the same on either page theme.
// The text keeps a halo of the ground color, so it stays readable where dots pass behind it.
const TONES: Record<PrismTone, { card: string; soft: string; faint: string; top: string; bottom: string }> = {
  dark: {
    card: "border border-white/10 bg-black text-[#f4f4f6] [text-shadow:0_0_6px_#000,0_0_3px_#000]",
    soft: "text-[#a6a6ad]",
    faint: "text-[#8a8a92]",
    top: "bg-[linear-gradient(to_bottom,#000_12%,rgb(0_0_0/0.72)_24%,transparent_36%)]",
    bottom: "bg-[linear-gradient(to_top,#000_8%,transparent_20%)]",
  },
  light: {
    card: "border border-black/10 bg-[#f4f1ea] text-[#1c1a18] [text-shadow:0_0_6px_#f4f1ea,0_0_3px_#f4f1ea]",
    soft: "text-[#57534e]",
    faint: "text-[#6b645c]",
    top: "bg-[linear-gradient(to_bottom,#f4f1ea_12%,rgb(244_241_234/0.76)_24%,transparent_36%)]",
    bottom: "bg-[linear-gradient(to_top,#f4f1ea_8%,transparent_20%)]",
  },
};

/** Cards per row as the grid gets wider, for `columns` 1 to 4. */
const COLUMNS = [
  "max-w-sm",
  "@max-[30rem]/prism:max-w-sm @[30rem]/prism:grid-cols-2",
  "@max-[30rem]/prism:max-w-sm @[30rem]/prism:grid-cols-2 @[48rem]/prism:grid-cols-3",
  "@max-[30rem]/prism:max-w-sm @[30rem]/prism:grid-cols-2 @[56rem]/prism:grid-cols-4",
];

interface CanvasProps {
  /** Which dotted form the stage draws on it. */
  shape: PrismShape;
}

/** The canvas reaches a little past the box, so the slow turn never shows an edge. */
function Canvas({ shape }: CanvasProps) {
  return <canvas data-prism={shape} className="pointer-events-none absolute -top-2 -left-2 h-[calc(100%+1rem)] w-[calc(100%+1rem)] origin-[50%_85%]" />;
}

function Mark() {
  return (
    <svg viewBox="0 0 14 14" aria-hidden="true" className="size-3.5 shrink-0" fill="currentColor">
      {Array.from({ length: 9 }, (_, i) => (
        <circle key={i} cx={2 + (i % 3) * 5} cy={2 + Math.floor(i / 3) * 5} r="1.7" opacity={[1, 1, 0.45, 1, 0.45, 0.22, 0.45, 0.22, 0.22][i]} />
      ))}
    </svg>
  );
}

/** One dotted form in any box, with the colored zone under the pointer. */
export function PrismDots({ shape = "wing", tone = "dark", radius = 70, idleSparks = 9, seed = 1, className }: PrismDotsProps) {
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = boxRef.current;
    const canvas = box?.querySelector("canvas");
    if (!box || !canvas) return;
    return createPrismStage(box, [{ canvas, shape, seed }], { tone, radius, idleSparks });
  }, [shape, tone, radius, idleSparks, seed]);

  return (
    <div ref={boxRef} aria-hidden="true" className={cn("relative h-72 w-full overflow-hidden rounded-[18px]", TONES[tone].card, className)}>
      <Canvas shape={shape} />
    </div>
  );
}

/** Cards with dotted forms that break into color under one shared pointer. */
export function PrismDotCards({
  items = ITEMS,
  brand = "Tessaly",
  columns = 2,
  radius = 70,
  tone = "dark",
  idleSparks = 9,
  seed = 1,
  className,
}: PrismDotCardsProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  // The stage is built again only when the canvases themselves change.
  const layout = items.map((item) => `${item.id}:${item.shape}:${item.href ? 1 : 0}`).join("|");
  const perRow = Number.isFinite(columns) ? Math.min(4, Math.max(1, Math.round(columns))) : 2;
  const style = TONES[tone];

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const specs = [...root.querySelectorAll<HTMLCanvasElement>("canvas[data-prism]")].map((canvas, index) => ({
      canvas,
      shape: canvas.dataset.prism as PrismShape,
      seed: `${seed}:${index}`,
    }));
    return createPrismStage(root, specs, { tone, radius, idleSparks });
  }, [layout, tone, radius, idleSparks, seed]);

  return (
    <div className={cn("@container/prism w-full", className)}>
      <div ref={rootRef} className={cn("mx-auto grid grid-cols-1 gap-4", COLUMNS[perRow - 1])}>
        {items.map((item, index) => {
          const card = cn(
            "@container/card relative isolate flex aspect-[4/5] min-w-0 flex-col overflow-hidden rounded-[18px]",
            item.href && "cursor-pointer focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
            style.card,
          );
          const body = (
            <>
              <span aria-hidden="true" className="absolute inset-0 -z-10 block overflow-hidden rounded-[inherit]">
                <Canvas shape={item.shape} />
                <span className={cn("pointer-events-none absolute inset-0", style.top)} />
                <span className={cn("pointer-events-none absolute inset-0", style.bottom)} />
              </span>
              <div className="flex flex-1 flex-col p-[clamp(0.875rem,6.5cqw,1.5rem)]">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="max-w-[12ch] text-[clamp(1.05rem,7.2cqw,1.625rem)] leading-[1.08] font-medium tracking-[-0.02em] text-balance">{item.title}</h3>
                  <span aria-hidden="true" className={cn("shrink-0 text-xs tabular-nums", style.faint)}>
                    {String(index + 1).padStart(3, "0")}
                  </span>
                </div>
                <p className={cn("mt-2 max-w-[30ch] text-[clamp(0.75rem,4cqw,0.875rem)] leading-snug text-pretty", style.soft)}>{item.description}</p>
                {brand === null || brand === false ? null : (
                  <div className="mt-auto flex items-center gap-2 text-sm">
                    {typeof brand === "string" ? (
                      <>
                        <Mark />
                        {brand}
                      </>
                    ) : (
                      brand
                    )}
                  </div>
                )}
              </div>
            </>
          );
          return item.href ? (
            <a key={item.id} href={item.href} className={card}>
              {body}
            </a>
          ) : (
            <article key={item.id} className={card}>
              {body}
            </article>
          );
        })}
      </div>
    </div>
  );
}
