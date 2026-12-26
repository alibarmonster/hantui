"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from "react";
import { AnimatePresence, motion, MotionConfig, type MotionValue } from "motion/react";
import { ArrowLeft, ArrowRight, Maximize2, Pause, Play, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { writeClipboard } from "@/lib/clipboard";
import { hexToRgb, mixOklch } from "@/lib/color";
import {
  BUILD_SECONDS,
  STEP_SECONDS,
  colorRamp,
  cycleSeconds,
  inkOn,
  messengerPath,
  presence,
  stageStyle,
  textureCells,
  type StageKind,
  type TextureCell,
} from "@/lib/guideline-board/timeline";
import { duration, ease, spring } from "@/lib/motion";
import { cn } from "@/lib/utils";

export type GuidelineSlide = "cover" | "logo" | "icon" | "type" | "colors" | "usage";

export interface GuidelineColor {
  /** Name of the color, e.g. "Signal". */
  name: string;
  /** The color as hex. */
  value: string;
  /** Ramp from light to dark, as hex. Derived from `value` when omitted. */
  steps?: string[];
}

export interface GuidelineFont {
  /** Name of the typeface as shown. */
  name: string;
  /** What it is used for. */
  role: string;
  /** A short line set in it. */
  sample?: string;
}

export interface GuidelineBrand {
  /** Brand name. */
  name: string;
  /** The mark, ideally drawn on a 3 by 3 grid. It should fill its box and use `currentColor`, with no element ids. */
  mark: ReactNode;
  /** The name as set in the logo. Defaults to `name`. */
  wordmark?: ReactNode;
  /** One line shown on the cover. */
  tagline?: string;
  /** Brand colors. The first is the accent used across the board. */
  colors: GuidelineColor[];
  /** Typefaces, the headline one first. */
  fonts: GuidelineFont[];
  /** Small posters for the usage slide; up to three are shown. */
  usages: ReactNode[];
}

export interface GuidelineBoardProps extends Omit<ComponentProps<"div">, "children" | "onCopy"> {
  /** Everything the six slides show. */
  brand?: GuidelineBrand;
  /** Which slides to show, in order. @default all six */
  slides?: GuidelineSlide[];
  /** Clear the board after the hold and build it again. @default true */
  loop?: boolean;
  /** Seconds the finished board stays before clearing. @default 4 */
  hold?: number;
  /** Drive the build yourself, 0–1, e.g. from scroll. A MotionValue avoids re-renders. Turns the loop off. */
  progress?: number | MotionValue<number>;
  /** Called with the color value after it is copied. */
  onCopy?: (value: string) => void;
}

const ALL_SLIDES: GuidelineSlide[] = ["cover", "logo", "icon", "type", "colors", "usage"];
const INK = "#151417";
const PAPER = "#f2efe9";
const CELL = 7;

const TITLES: Record<GuidelineSlide, { title: string; sub: string }> = {
  cover: { title: "Brand guidelines", sub: "Cover" },
  logo: { title: "Primary logo", sub: "Logo design" },
  icon: { title: "Icon system", sub: "Logo design" },
  type: { title: "Typography", sub: "Brand type" },
  colors: { title: "Brand colors", sub: "Color palette" },
  usage: { title: "Brand visuals", sub: "Usage" },
};

/** A 3 by 3 mark: filled squares where the pattern has a 1. */
function GridMark() {
  return (
    <svg viewBox="0 0 30 30" fill="currentColor" aria-hidden="true" className="size-full">
      {[0, 1, 2, 3, 5, 6, 7].map((i) => (
        <rect key={i} x={(i % 3) * 10 + 0.6} y={Math.floor(i / 3) * 10 + 0.6} width="8.8" height="8.8" rx="1" />
      ))}
      <circle cx="25" cy="25" r="4.4" />
    </svg>
  );
}

function Poster({ tone, children }: { tone: "accent" | "ink" | "paper"; children: ReactNode }) {
  return (
    <div
      className={cn(
        "flex size-full flex-col justify-between p-[0.9em] leading-[1.15] font-medium",
        tone === "accent" && "bg-(--gb-accent) text-(--gb-on-accent)",
        tone === "ink" && "bg-[#151417] text-white",
        tone === "paper" && "bg-white text-[#151417]",
      )}
    >
      {children}
    </div>
  );
}

const DEFAULT_BRAND: GuidelineBrand = {
  name: "Quorvex",
  mark: <GridMark />,
  wordmark: <span className="font-semibold tracking-[-0.03em]">quorvex</span>,
  tagline: "One calm queue for every support question",
  colors: [
    { name: "Signal", value: "#4a46e8" },
    { name: "Ink", value: "#17161c" },
    { name: "Stone", value: "#8d877c" },
    { name: "Tide", value: "#1f4a5c" },
  ],
  fonts: [
    { name: "Board Sans", role: "Headings and interface", sample: "Answers that arrive" },
    { name: "Board Serif", role: "Pull quotes", sample: "“It just knew.”" },
    { name: "Board Mono", role: "Code and addresses", sample: "help@example.com" },
  ],
  usages: [
    <Poster key="a" tone="accent">
      <span className="text-[1.25em]">Give every question an owner.</span>
      <span className="text-[0.75em] opacity-90">quorvex.example.com</span>
    </Poster>,
    <Poster key="b" tone="ink">
      <span className="size-[1.6em]">
        <GridMark />
      </span>
      <span>Support your whole team can see.</span>
    </Poster>,
    <Poster key="c" tone="accent">
      <span className="text-[1.55em] leading-[1.05] font-bold uppercase">Stop losing threads. Answer once.</span>
      <span className="grid w-[5em] grid-cols-5 gap-[0.2em]" aria-hidden="true">
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} className={cn("aspect-square border border-current", i % 3 === 0 && "bg-current")} />
        ))}
      </span>
    </Poster>,
  ],
};

/** A wrapper the clock stages. It is complete in the DOM; only its look changes. */
function Stage({ kind, at, length = 0.35, className, style, children }: { kind: StageKind; at: number; length?: number; className?: string; style?: CSSProperties; children?: ReactNode }) {
  return (
    <span data-gb={kind} data-at={Math.round(at * 100) / 100} data-len={length} className={cn("block", className)} style={style}>
      {children}
    </span>
  );
}

function Lockup({ brand, className }: { brand: GuidelineBrand; className?: string }) {
  return (
    <span className={cn("flex items-center gap-[0.4em] whitespace-nowrap", className)}>
      <span className="size-[1.1em] shrink-0">{brand.mark}</span>
      <span>{brand.wordmark ?? brand.name}</span>
    </span>
  );
}

function Note({ children }: { children: ReactNode }) {
  return (
    <div className="max-w-[26em] text-[0.82em] leading-[1.45] text-[#55514a]">
      <p className="mb-[0.3em] w-fit border-b-2 border-(--gb-accent) text-[0.85em] font-semibold tracking-[0.14em] text-[#151417] uppercase">Note</p>
      <p>{children}</p>
    </div>
  );
}

/** Four grounds the logo or icon sits on. */
function Grounds({ children, at }: { children: ReactNode; at: number }) {
  const grounds = [
    "bg-[linear-gradient(135deg,#151417_35%,color-mix(in_oklab,var(--gb-accent)_55%,#151417))] text-white",
    "bg-(--gb-accent) text-(--gb-on-accent)",
    "bg-[#151417] text-white",
    "bg-white text-[#151417]",
  ];
  return (
    <div className="grid w-full grid-cols-2 gap-[0.4em] self-center">
      {grounds.map((ground, i) => (
        <Stage key={ground} kind="pop" at={at + i * 0.09}>
          <span className={cn("grid aspect-[2/1] place-items-center overflow-hidden @[22rem]:aspect-[4/3]", ground)}>{children}</span>
        </Stage>
      ))}
    </div>
  );
}

interface SlideBodyProps {
  id: GuidelineSlide;
  brand: GuidelineBrand;
  copied: string | null;
  onSwatch: (value: string) => void;
}

function CoverBody({ brand }: { brand: GuidelineBrand }) {
  return (
    <>
      <canvas data-gb-canvas="" aria-hidden="true" className="absolute inset-0 size-full" />
      {[0, 1].map((i) => (
        <span
          key={i}
          data-gb-messenger={i}
          aria-hidden="true"
          className={cn(
            "absolute top-0 left-0 grid h-[14px] w-[21px] grid-cols-2 place-items-center rounded-[2px] border-2 border-[#151417] px-[2px] opacity-0",
            i === 0 ? "bg-white" : "bg-(--gb-accent)",
          )}
        >
          <span className="size-[4px] bg-[#151417]" />
          <span className="size-[4px] bg-[#151417]" />
        </span>
      ))}
      <div className="relative flex min-h-[inherit] flex-1 flex-col justify-between gap-6 p-[1.6em] text-white">
        <div className="flex items-start justify-between gap-3">
          <Stage kind="rise" at={0.1} className="bg-[#151417] px-1 text-[0.95em]">
            <Lockup brand={brand} />
          </Stage>
          {brand.tagline ? (
            <Stage kind="rise" at={0.45} className="max-w-[13em] bg-[#151417] px-2 py-1 text-right text-[0.75em] leading-snug">
              {brand.tagline}
            </Stage>
          ) : null}
        </div>
        <h3 className="text-[3em] leading-[0.98] font-semibold tracking-[-0.025em] [text-shadow:0_1px_14px_#151417]">
          <Stage kind="rise" at={0.15}>
            Brand
          </Stage>
          <Stage kind="shift" at={0.55} length={0.55}>
            Guidelines
          </Stage>
        </h3>
      </div>
    </>
  );
}

function LogoBody({ brand }: { brand: GuidelineBrand }) {
  const bracket = "block h-[0.45em] origin-left border-x border-[#8b857a]";
  return (
    <div className="grid flex-1 gap-[1.2em] @[22rem]:grid-cols-[1.15fr_1fr]">
      <div className="flex min-w-0 flex-col justify-between gap-[1em]">
        <div className="w-fit max-w-full">
          <div className="flex items-end gap-[0.5em] text-[2.1em] leading-none">
            <span className="flex flex-col gap-[0.25em]">
              <Stage kind="draw" at={0.55} className={cn(bracket, "border-t")} />
              <Stage kind="land" at={0.05}>
                <span className="block size-[1.25em]">{brand.mark}</span>
              </Stage>
            </span>
            <span className="flex min-w-0 flex-col gap-[0.25em]">
              <Stage kind="draw" at={0.62} className={cn(bracket, "border-t")} />
              <Stage kind="rise" at={0.28} className="flex h-[1.25em] items-center">
                {brand.wordmark ?? brand.name}
              </Stage>
            </span>
          </div>
          <Stage kind="draw" at={0.74} className={cn(bracket, "mt-[0.5em] border-b")} />
          <Stage kind="rise" at={0.82} className="mt-[0.2em] text-center text-[0.62em] tracking-[0.12em] text-[#6d685f] uppercase">
            Primary lockup
          </Stage>
        </div>
        <Note>Keep the mark and the name together wherever {brand.name} is introduced, with clear space of one grid cell around them.</Note>
      </div>
      <Grounds at={0.55}>
        <Lockup brand={brand} className="text-[0.95em]" />
      </Grounds>
    </div>
  );
}

/** The mark revealed one grid cell at a time: nine copies, each clipped to its own cell. */
function BuiltMark({ mark }: { mark: ReactNode }) {
  return (
    <span className="relative block size-full">
      {Array.from({ length: 9 }, (_, i) => {
        const col = i % 3;
        const row = Math.floor(i / 3);
        const inset = (cells: number) => (cells === 0 ? "-2%" : `${Math.round((cells * 100) / 3 * 100) / 100 - 0.15}%`);
        return (
          <Stage key={i} kind="cell" at={0.1 + i * 0.09} length={0.24} className="absolute inset-0" style={{ transformOrigin: `${col * 33.33 + 16.67}% ${row * 33.33 + 16.67}%` }}>
            <span aria-hidden="true" className="block size-full" style={{ clipPath: `inset(${inset(row)} ${inset(2 - col)} ${inset(2 - row)} ${inset(col)})` }}>
              {mark}
            </span>
          </Stage>
        );
      })}
    </span>
  );
}

function IconBody({ brand }: { brand: GuidelineBrand }) {
  return (
    <div className="grid flex-1 gap-[1.2em] @[22rem]:grid-cols-[1.15fr_1fr]">
      <div className="flex min-w-0 flex-col justify-between gap-[1em]">
        <div className="flex items-start gap-[0.8em]">
          <Stage kind="pop" at={0} className="shrink-0">
            <span className="block size-[8.2em] rounded-[0.9em] bg-[#151417] p-[1.5em] text-white" role="img" aria-label={`${brand.name} mark`}>
              <BuiltMark mark={brand.mark} />
            </span>
          </Stage>
          <Stage kind="rise" at={0.85} className="text-[0.7em] leading-[1.7] text-[#6d685f] tabular-nums">
            <span className="block">Grid 3 × 3</span>
            <span className="block">Cell 10u</span>
            <span className="block">Gap 1u</span>
            <span className="block">Tile r 9u</span>
          </Stage>
        </div>
        <Note>The mark is built on a three by three grid. The same cell drives loaders, patterns and motion.</Note>
      </div>
      <Grounds at={0.5}>
        <span className="size-[2.2em]">{brand.mark}</span>
      </Grounds>
    </div>
  );
}

const FACES = ["font-sans font-semibold", "font-serif", "font-mono"];

function TypeBody({ brand }: { brand: GuidelineBrand }) {
  const sample = brand.fonts.find((font) => font.sample?.includes("@"))?.sample;
  return (
    <div className="grid flex-1 gap-[1.2em] @[22rem]:grid-cols-[1fr_1.1fr]">
      <div className="flex min-w-0 flex-col justify-between gap-[0.9em]">
        <ul className="space-y-[0.65em]">
          {brand.fonts.map((font, i) => (
            <li key={font.name}>
              <Stage kind="rise" at={0.08 + i * 0.12}>
                <span className={cn("block leading-tight", FACES[i % FACES.length], i === 0 ? "text-[1.6em]" : "text-[1.05em]")}>{font.name}</span>
                <span className="block text-[0.7em] text-[#6d685f]">{font.role}</span>
              </Stage>
            </li>
          ))}
        </ul>
        <Note>
          {brand.fonts[0]?.name} carries headlines and reading text. Keep the others for quotes and anything a person would type.
        </Note>
      </div>
      <div className="flex min-w-0 flex-col justify-center gap-[0.9em]">
        <p className="flex text-[3.6em] leading-none font-semibold tracking-[-0.04em]" role="img" aria-label="Aa Bb Cc">
          {Array.from("AaBbCc").map((letter, i) => (
            <Stage key={i} kind="letter" at={0.2 + i * 0.13} length={0.3} className="inline-block">
              <span aria-hidden="true">{letter}</span>
            </Stage>
          ))}
        </p>
        <Stage kind="rise" at={0.85} className="text-[0.7em] leading-[1.6] break-all text-[#6d685f]">
          <span className="block">ABCDEFGHIJKLMNOPQRSTUVWXYZ</span>
          <span className="block">abcdefghijklmnopqrstuvwxyz</span>
          <span className="block">0123456789 (!@#$%&amp;*?)</span>
        </Stage>
        {sample ? (
          <Stage kind="rise" at={0.95} length={0.25} className="font-mono text-[0.8em] break-all">
            {sample}
          </Stage>
        ) : null}
      </div>
    </div>
  );
}

function ColorsBody({ brand, copied, onSwatch }: Omit<SlideBodyProps, "id">) {
  const colors = brand.colors.slice(0, 5);
  return (
    <div className="grid flex-1 gap-[1.2em] @[22rem]:grid-cols-[1fr_1.15fr]">
      <div className="flex min-w-0 flex-col justify-between gap-[0.8em]">
        <Note>Ink and paper carry the system. {colors[0]?.name} is the one accent: use it for the thing that matters.</Note>
        <ul>
          {colors.map((color, i) => (
            <li key={color.name}>
              <Stage kind="rise" at={0.3 + i * 0.1}>
                <button
                  type="button"
                  onClick={() => onSwatch(color.value)}
                  aria-label={`Copy ${color.name} ${color.value}`}
                  className="relative z-10 flex min-h-7 w-full cursor-pointer items-center gap-[0.6em] rounded text-left text-[0.75em] focus-visible:ring-2 focus-visible:ring-[#151417] pointer-coarse:min-h-11"
                >
                  <span className="size-[1.3em] shrink-0 border border-black/10" style={{ background: color.value }} />
                  <span className="font-semibold">{color.name}</span>
                  <span className="font-mono text-[#6d685f]">{copied === color.value ? "Copied" : color.value}</span>
                </button>
              </Stage>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex min-h-[11em] items-stretch self-stretch">
        {colors.slice(0, 4).map((color, column) => (
          <div key={color.name} className="flex min-w-0 flex-1 flex-col">
            {(color.steps ?? colorRamp(color.value)).slice(0, 8).map((step, row) => (
              <Stage key={`${row}-${step}`} kind="fall" at={column * 0.12 + row * 0.07} length={0.3} className="flex min-h-[1.5em] flex-1">
                <button
                  type="button"
                  onClick={() => onSwatch(step)}
                  aria-label={`Copy ${color.name} step ${row + 1}, ${step}`}
                  className="relative z-10 w-full cursor-pointer overflow-hidden px-[0.4em] text-left font-mono text-[0.55em] focus-visible:ring-2 focus-visible:ring-[#151417] focus-visible:ring-inset pointer-coarse:pointer-events-none"
                  style={{ background: step, color: inkOn(step) }}
                >
                  {copied === step ? "Copied" : step}
                </button>
              </Stage>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function UsageBody({ brand }: { brand: GuidelineBrand }) {
  const [first, second, third] = brand.usages;
  return (
    <div className="grid flex-1 gap-[1.2em] @[22rem]:grid-cols-[0.8fr_1.35fr]">
      <div className="flex min-w-0 flex-col justify-start">
        <Note>Plain, confident type over the grid. Accent posters carry one statement each. Give every layout room.</Note>
      </div>
      <div className="grid min-h-[12em] grid-cols-[1.25fr_1fr] grid-rows-2 gap-[0.4em] text-[0.85em]">
        {[first, second, third].map((usage, i) =>
          usage ? (
            <Stage key={i} kind="tint" at={0.1 + i * 0.26} length={0.55} className={cn("min-h-0 overflow-hidden", i === 2 && "col-start-2 row-span-2 row-start-1")}>
              {usage}
            </Stage>
          ) : null,
        )}
      </div>
    </div>
  );
}

function SlideBody({ id, brand, copied, onSwatch }: SlideBodyProps) {
  if (id === "cover") return <CoverBody brand={brand} />;
  const { title, sub } = TITLES[id];
  return (
    <div className="flex min-h-[inherit] flex-1 flex-col gap-[0.9em] p-[1.4em] pb-[2.6em]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-[1.4em] leading-tight font-medium tracking-[-0.015em]">{title}</h3>
          <p className="text-[0.7em] text-[#6d685f]">{sub}</p>
        </div>
        <p className="text-right font-mono text-[0.58em] leading-relaxed text-[#6d685f]">
          {brand.name} identity
          <br />
          Version 1.0
        </p>
      </div>
      {id === "logo" ? <LogoBody brand={brand} /> : null}
      {id === "icon" ? <IconBody brand={brand} /> : null}
      {id === "type" ? <TypeBody brand={brand} /> : null}
      {id === "colors" ? <ColorsBody brand={brand} copied={copied} onSwatch={onSwatch} /> : null}
      {id === "usage" ? <UsageBody brand={brand} /> : null}
      <p aria-hidden="true" className="absolute right-12 bottom-[1.2em] text-[0.62em] text-[#6d685f]">
        {sub}
      </p>
    </div>
  );
}

const slideClass = (id: GuidelineSlide) =>
  cn(
    "relative flex min-h-[19em] flex-col overflow-hidden rounded-[4px] text-[clamp(12px,2.6cqw,19px)]",
    id === "cover" ? "bg-[#151417]" : "bg-[#f2efe9] text-[#151417] dark:brightness-[0.94]",
  );

/** Draws the cover texture for one moment of the sweep in and out. */
function drawTexture(canvas: HTMLCanvasElement, cells: TextureCell[], tones: string[], lit: number, cleared: number) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const scale = canvas.width / Math.max(1, canvas.clientWidth);
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
  for (let tone = 0; tone < tones.length; tone++) {
    context.fillStyle = tones[tone];
    for (const cell of cells) {
      if (cell.tone !== tone || cell.order > lit || (cleared > 0 && cell.order <= cleared)) continue;
      context.fillRect(cell.col * CELL, cell.row * CELL, CELL - 1.5, CELL - 1.5);
    }
  }
}

interface Track {
  el: HTMLElement;
  visible: boolean;
  /** Clock value when this slide last started, or null before it has been seen. */
  begun: number | null;
  pieces: { el: HTMLElement; kind: StageKind; at: number; length: number; last: number }[];
}

/**
 * A brand guide on one dark board that sets itself up: swatches fall in, letters step in, the logo
 * is measured. It holds, clears in the order it came and starts again. Each slide builds when it is
 * seen, replays on hover and opens large. Everything comes from `brand`.
 */
export function GuidelineBoard({
  brand = DEFAULT_BRAND,
  slides = ALL_SLIDES,
  loop = true,
  hold = 4,
  progress,
  onCopy,
  className,
  style,
  ...props
}: GuidelineBoardProps) {
  const uid = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const expandRefs = useRef(new Map<GuidelineSlide, HTMLButtonElement>());
  const tracks = useRef(new Map<GuidelineSlide, Track>());
  const clock = useRef(0);
  const wake = useRef<() => void>(() => {});
  const pausedRef = useRef(false);
  const progressRef = useRef(progress);
  const [paused, setPaused] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [open, setOpen] = useState<{ from: GuidelineSlide; shown: GuidelineSlide } | null>(null);

  const accent = brand.colors[0]?.value ?? "#4a46e8";
  const slideKey = slides.join(",");
  const accentVars = useMemo(() => ({ "--gb-accent": accent, "--gb-on-accent": inkOn(accent) }) as CSSProperties, [accent]);

  // The board also rests while a slide is open over it.
  useEffect(() => {
    pausedRef.current = paused || open !== null;
    wake.current();
  }, [paused, open]);

  useEffect(() => {
    progressRef.current = progress;
    wake.current();
    return typeof progress === "object" ? progress.on("change", () => wake.current()) : undefined;
  }, [progress]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const list = tracks.current;
    list.clear();
    const elements = Array.from(root.querySelectorAll<HTMLElement>("[data-gb-slide]"));
    for (const el of elements) {
      list.set(el.dataset.gbSlide as GuidelineSlide, {
        el,
        visible: false,
        begun: null,
        pieces: Array.from(el.querySelectorAll<HTMLElement>("[data-gb]"), (piece) => ({
          el: piece,
          kind: piece.dataset.gb as StageKind,
          at: Number(piece.dataset.at),
          length: Number(piece.dataset.len),
          last: -1,
        })),
      });
    }

    const canvas = root.querySelector<HTMLCanvasElement>("[data-gb-canvas]");
    const messengers = Array.from(root.querySelectorAll<HTMLElement>("[data-gb-messenger]"));
    const base = hexToRgb(accent);
    const tones = [
      mixOklch(base, hexToRgb(INK), 0.72),
      mixOklch(base, hexToRgb(INK), 0.45),
      mixOklch(base, hexToRgb(PAPER), 0.12),
      mixOklch(base, hexToRgb(PAPER), 0.62),
    ].map(([r, g, b]) => `rgb(${r},${g},${b})`);
    let cells: TextureCell[] = [];
    let paths: [number, number][][] = [];
    let drawn = "";
    let frame = 0;
    let last = 0;

    const sizeCanvas = () => {
      if (!canvas) return;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      const cols = Math.ceil(width / CELL);
      const rows = Math.ceil(height / CELL);
      cells = textureCells(cols, rows);
      paths = messengers.map((_, i) => messengerPath(cols, rows, i + 1));
      drawn = "";
    };

    /** Writes every visible slide for the current clock and says whether anything is still moving. */
    const paint = () => {
      const still = reduced.matches;
      const driven = progressRef.current;
      const looping = loop && driven === undefined;
      let moving = false;
      for (const [id, track] of list) {
        if (!track.visible && !still) continue;
        let time = track.begun === null ? 0 : clock.current - track.begun;
        if (driven !== undefined) time = Math.min(1, Math.max(0, typeof driven === "number" ? driven : driven.get())) * BUILD_SECONDS;
        if (still) time = BUILD_SECONDS;
        const repeats = looping && !still;
        if (driven === undefined && !still && (looping || time < BUILD_SECONDS)) moving = true;
        for (const piece of track.pieces) {
          const p = presence(time, piece.at, piece.length, hold, repeats);
          if (p === piece.last) continue;
          piece.last = p;
          Object.assign(piece.el.style, stageStyle(piece.kind, p));
        }
        if (id !== "cover" || !canvas) continue;
        const local = repeats ? time % cycleSeconds(hold) : time;
        const lit = Math.min(1, local / BUILD_SECONDS);
        const cleared = repeats ? Math.max(0, Math.min(1, (local - BUILD_SECONDS - hold) / BUILD_SECONDS)) : 0;
        const key = `${lit.toFixed(2)}:${cleared.toFixed(2)}`;
        if (key !== drawn) {
          drawn = key;
          drawTexture(canvas, cells, tones, lit, cleared);
        }
        const step = still || driven !== undefined ? 6 : Math.floor(Math.min(local, looping ? local : BUILD_SECONDS + hold) / STEP_SECONDS);
        messengers.forEach((messenger, i) => {
          const path = paths[i];
          if (!path?.length) return;
          const [x, y] = path[(step + i * 17) % path.length];
          messenger.style.transform = `translate(${x * CELL}px, ${y * CELL}px)`;
          messenger.style.opacity = lit >= 0.6 && cleared < 0.6 ? "1" : "0";
        });
      }
      return moving;
    };

    const tick = (now: number) => {
      frame = 0;
      clock.current += last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      if (paint() && !pausedRef.current && !document.hidden) frame = requestAnimationFrame(tick);
      else last = 0;
    };
    const schedule = () => {
      if (!frame && !document.hidden) frame = requestAnimationFrame(tick);
    };
    wake.current = schedule;

    const seen = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const track = list.get((entry.target as HTMLElement).dataset.gbSlide as GuidelineSlide);
          if (!track) continue;
          track.visible = entry.isIntersecting;
          if (entry.isIntersecting && track.begun === null && entry.intersectionRatio >= 0.2) track.begun = clock.current - (pausedRef.current ? BUILD_SECONDS : 0);
        }
        schedule();
      },
      { threshold: [0, 0.2] },
    );
    for (const el of elements) seen.observe(el);
    const resize = new ResizeObserver(() => {
      sizeCanvas();
      schedule();
    });
    if (canvas) resize.observe(canvas);
    sizeCanvas();
    // Everything starts unbuilt before the first frame, so nothing blinks out after being seen.
    if (!reduced.matches) for (const track of list.values()) for (const piece of track.pieces) Object.assign(piece.el.style, stageStyle(piece.kind, 0));
    const onVisibility = () => {
      last = 0;
      schedule();
    };
    const onPreference = () => {
      for (const track of list.values()) for (const piece of track.pieces) piece.last = -1;
      schedule();
    };
    document.addEventListener("visibilitychange", onVisibility);
    reduced.addEventListener("change", onPreference);

    return () => {
      cancelAnimationFrame(frame);
      wake.current = () => {};
      seen.disconnect();
      resize.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      reduced.removeEventListener("change", onPreference);
      for (const track of list.values()) for (const piece of track.pieces) Object.assign(piece.el.style, stageStyle(piece.kind, 1));
    };
  }, [brand, slideKey, loop, hold, accent]);

  const replay = useCallback((id: GuidelineSlide) => {
    const track = tracks.current.get(id);
    if (!track || pausedRef.current || track.begun === null || clock.current - track.begun < BUILD_SECONDS) return;
    track.begun = clock.current;
    wake.current();
  }, []);

  const copyTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(copyTimer.current), []);
  const onSwatch = useCallback(
    async (value: string) => {
      try {
        await writeClipboard(value);
      } catch {
        return;
      }
      setCopied(value);
      onCopy?.(value);
      window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(null), 1600);
    },
    [onCopy],
  );

  const show = (id: GuidelineSlide) => {
    openerRef.current = expandRefs.current.get(id) ?? null;
    setOpen({ from: id, shown: id });
  };
  const step = (by: number) =>
    setOpen((current) => {
      if (!current) return current;
      const at = slides.indexOf(current.shown);
      return { ...current, shown: slides[(at + by + slides.length) % slides.length] };
    });

  const number = (id: GuidelineSlide) => String(slides.indexOf(id) + 1).padStart(2, "0");

  return (
    <MotionConfig reducedMotion="user">
      <div
        ref={rootRef}
        className={cn("@container w-full rounded-xl bg-[#111013] p-3 text-white sm:p-4 dark:ring-1 dark:ring-white/10", className)}
        style={{ ...accentVars, ...style }}
        {...props}
      >
        <div className="mb-3 flex min-h-11 items-center justify-between gap-3">
          <Lockup brand={brand} className="text-base" />
          <div className="flex items-center gap-3">
            <p className="font-mono text-[10px] tracking-[0.14em] whitespace-nowrap text-white/60 uppercase">
              <span className="hidden @md:inline">Brand guidelines · </span>
              01–{String(slides.length).padStart(2, "0")}
            </p>
            {loop && progress === undefined ? (
              <button
                type="button"
                aria-label={paused ? "Play the board" : "Pause the board"}
                onClick={() => setPaused((value) => !value)}
                className="grid size-11 cursor-pointer place-items-center rounded-full text-white/80 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white motion-reduce:hidden"
              >
                {paused ? <Play className="size-4" aria-hidden="true" /> : <Pause className="size-4" aria-hidden="true" />}
              </button>
            ) : null}
          </div>
        </div>

        <div className="grid gap-3 @3xl:grid-cols-2">
          {slides.map((id) => (
            <motion.section
              key={id}
              layoutId={`${uid}-${id}`}
              data-gb-slide={id}
              aria-label={TITLES[id].title}
              onPointerEnter={(event) => event.pointerType === "mouse" && replay(id)}
              onClick={(event) => {
                if (!(event.target as HTMLElement).closest("button")) show(id);
              }}
              transition={spring.smooth}
              className="@container min-w-0 cursor-zoom-in"
            >
              <div className={cn(slideClass(id), "h-full")}>
                <SlideBody id={id} brand={brand} copied={copied} onSwatch={onSwatch} />
                <button
                  ref={(node) => {
                    if (node) expandRefs.current.set(id, node);
                    else expandRefs.current.delete(id);
                  }}
                  type="button"
                  aria-label={`Open the ${TITLES[id].title} slide large`}
                  onClick={() => show(id)}
                  className={cn(
                    "absolute right-0 bottom-0 z-10 grid size-11 cursor-pointer place-items-center rounded-tl-lg focus-visible:ring-2 focus-visible:ring-current focus-visible:ring-inset",
                    id === "cover" ? "bg-[#151417]/80 text-white" : "text-[#6d685f]",
                  )}
                >
                  <Maximize2 className="size-4" aria-hidden="true" />
                </button>
              </div>
            </motion.section>
          ))}
        </div>

        <p role="status" className="sr-only">
          {copied ? `Copied ${copied}` : ""}
        </p>
      </div>

      <Dialog.Root open={open !== null} onOpenChange={(next) => !next && setOpen(null)}>
        <AnimatePresence>
          {open ? (
            <Dialog.Portal forceMount>
              <Dialog.Overlay asChild>
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: duration.base, ease: ease.out }} className="fixed inset-0 z-50 bg-black/75" />
              </Dialog.Overlay>
              <Dialog.Content
                aria-describedby={undefined}
                onCloseAutoFocus={(event) => {
                  event.preventDefault();
                  openerRef.current?.focus();
                }}
                onKeyDown={(event) => {
                  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                  event.preventDefault();
                  step(event.key === "ArrowRight" ? 1 : -1);
                }}
                className="fixed inset-0 z-50 m-auto flex h-fit max-h-[94dvh] w-[min(56rem,calc(100vw-1.5rem))] flex-col gap-2 text-white"
                style={accentVars}
              >
                <div className="flex items-center justify-between gap-3">
                  <Dialog.Title className="font-mono text-xs tracking-[0.12em] uppercase">
                    {number(open.shown)} · {TITLES[open.shown].title}
                  </Dialog.Title>
                  <div className="flex gap-1">
                    <button type="button" aria-label="Previous slide" onClick={() => step(-1)} className="grid size-11 cursor-pointer place-items-center rounded-full bg-white/10 focus-visible:ring-2 focus-visible:ring-white">
                      <ArrowLeft className="size-4" aria-hidden="true" />
                    </button>
                    <button type="button" aria-label="Next slide" onClick={() => step(1)} className="grid size-11 cursor-pointer place-items-center rounded-full bg-white/10 focus-visible:ring-2 focus-visible:ring-white">
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </button>
                    <Dialog.Close aria-label="Close" className="grid size-11 cursor-pointer place-items-center rounded-full bg-white/10 focus-visible:ring-2 focus-visible:ring-white">
                      <X className="size-4" aria-hidden="true" />
                    </Dialog.Close>
                  </div>
                </div>
                <motion.div layoutId={`${uid}-${open.from}`} transition={spring.smooth} className="@container min-h-0 overflow-y-auto">
                  <div className={cn(slideClass(open.shown), "@xl:min-h-[30em]")}>
                    <LargeSlide id={open.shown} brand={brand} copied={copied} onSwatch={onSwatch} />
                  </div>
                </motion.div>
                <p role="status" className="sr-only">
                  {copied ? `Copied ${copied}` : ""}
                </p>
              </Dialog.Content>
            </Dialog.Portal>
          ) : null}
        </AnimatePresence>
      </Dialog.Root>
    </MotionConfig>
  );
}

/** The finished slide in the large view: nothing is staged, and the cover draws its full texture. */
function LargeSlide(props: SlideBodyProps) {
  const ref = useRef<HTMLDivElement>(null);
  const accent = props.brand.colors[0]?.value ?? "#4a46e8";

  useEffect(() => {
    const canvas = ref.current?.querySelector<HTMLCanvasElement>("[data-gb-canvas]");
    if (!canvas) return;
    const base = hexToRgb(accent);
    const tones = [
      mixOklch(base, hexToRgb(INK), 0.72),
      mixOklch(base, hexToRgb(INK), 0.45),
      mixOklch(base, hexToRgb(PAPER), 0.12),
      mixOklch(base, hexToRgb(PAPER), 0.62),
    ].map(([r, g, b]) => `rgb(${r},${g},${b})`);
    const observer = new ResizeObserver(() => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * dpr));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * dpr));
      drawTexture(canvas, textureCells(Math.ceil(canvas.clientWidth / CELL), Math.ceil(canvas.clientHeight / CELL)), tones, 1, 0);
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [accent, props.id]);

  return (
    <div ref={ref} className="flex min-h-[inherit] flex-1 flex-col">
      <SlideBody {...props} />
    </div>
  );
}
