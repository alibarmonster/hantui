"use client";

import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { createBloomEngine, type BloomEngine, type BloomSettings } from "@/lib/mosaic-bloom/engine";
import { bloomPetals, letterBloom, type BloomFlower, type BloomPetal } from "@/lib/mosaic-bloom/flower";
import { cn } from "@/lib/utils";

export type { BloomFlower };

/** One theme found in the answers; it gets a petal. */
export interface MosaicBloomTheme {
  /** Stable unique id. */
  id: string;
  /** Short name of the theme. */
  label: string;
  /** Share of all answers, 0 to 100. */
  share: number;
  /** One thing somebody said, shown on the card. */
  quote?: string;
}

/** Colors of the hero. It keeps them in light and dark themes. */
export interface MosaicBloomColors {
  /** Ground behind everything, also the card's text. */
  ground?: string;
  /** Marks, headline and the card's ground. */
  ink?: string;
  /** Heart of the flower, new marks and the line to the card. */
  heart?: string;
}

/** The button that sends a new question. */
export interface MosaicBloomAsk {
  /** Button text. */
  label: string;
  /** Runs when the button is pressed. A returned promise is awaited; a rejection is reported. */
  onAsk: () => void | Promise<unknown>;
}

export interface MosaicBloomHeroProps {
  /** Headline. Wrap letters in `BloomLetter` to turn them into small flowers. @default "Plant a question. Pick what grows." */
  title?: ReactNode;
  /** Themes found in the answers, each with a petal. @default six sample themes */
  themes?: readonly MosaicBloomTheme[];
  /** Answers read so far. @default 1284 */
  count?: number;
  /** Answers expected. The flower is `count / total` grown. @default 1284 */
  total?: number;
  /** Growth from 0 (a bud on a stem) to 1 (full flower); overrides `count / total`. */
  progress?: number;
  /** Which flower grows. @default "six" */
  flower?: BloomFlower;
  /** Ground, mark and heart colors. @default deep green, cream and marigold */
  colors?: MosaicBloomColors;
  /** Cell size in CSS px on wide layouts; phones use three quarters of it. @default 8 */
  cell?: number;
  /** The question button; `null` hides it. @default { label: "Ask something" } */
  ask?: MosaicBloomAsk | null;
  /** Controlled id of the theme in focus, or null. */
  activeId?: string | null;
  /** Called when a petal or a theme is pointed at, focused or picked. */
  onActiveChange?: (id: string | null) => void;
  /** Seed of the loose cloud and the flight paths. @default 1 */
  seed?: number;
  /** Additional classes for the section. */
  className?: string;
}

export interface BloomLetterProps {
  /** The letter the flower stands for. It stays in the text for screen readers. */
  children: ReactNode;
  /** Number of petals, 3 to 8. @default 5 */
  petals?: number;
  /** `letter` fills an x-height letter such as "o"; `stop` sits on the baseline like a period. @default "letter" */
  size?: "letter" | "stop";
  /** Seed of the flower's turn. @default 1 */
  seed?: number;
  /** Additional classes for the letter. */
  className?: string;
}

const HEART_FALLBACK = "#ffb224";

/** A small mosaic flower drawn over a letter, which stays in the text. */
export function BloomLetter({ children, petals = 5, size = "letter", seed = 1, className }: BloomLetterProps) {
  const art = letterBloom(petals, seed);
  return (
    <span className={cn("relative mx-[0.06em] inline-block", className)}>
      <span className="text-transparent">{children}</span>
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${art.cells} ${art.cells}`}
        shapeRendering="crispEdges"
        className={cn(
          "pointer-events-none absolute left-1/2 -translate-x-1/2 -translate-y-1/2",
          size === "stop" ? "top-[calc(50%+0.2em)] size-[0.36em]" : "top-[calc(50%+0.08em)] size-[0.64em]",
        )}
      >
        <path d={art.petals} fill="currentColor" fillRule="evenodd" />
        <path d={art.heart} fill={`var(--bloom-heart, ${HEART_FALLBACK})`} fillRule="evenodd" />
      </svg>
    </span>
  );
}

const DEFAULT_TITLE = (
  <>
    <span className="block">Plant a question.</span> <span className="block">Pick what</span>{" "}
    <strong className="mt-1 block text-[clamp(5.25rem,27cqw,8rem)] leading-[0.92] tracking-[-0.055em] @3xl:text-[clamp(6rem,13cqw,11rem)]">
      gr<BloomLetter>o</BloomLetter>ws
      <BloomLetter size="stop" petals={6} seed={4}>
        .
      </BloomLetter>
    </strong>
  </>
);

const DEFAULT_THEMES: readonly MosaicBloomTheme[] = [
  { id: "setup", label: "Faster setup", share: 27, quote: "I want my first survey out before lunch." },
  { id: "pricing", label: "Clearer pricing", share: 21, quote: "Tell me what next month will cost." },
  { id: "offline", label: "Offline mode", share: 18, quote: "Our site visits have no signal at all." },
  { id: "inbox", label: "Shared inbox", share: 14, quote: "Three of us reply, so show who did." },
  { id: "search", label: "Better search", share: 12, quote: "We heard this before. Help me find it." },
  { id: "alerts", label: "Calmer alerts", share: 8, quote: "Ping me once, then leave me be." },
];

const DEFAULT_ASK: MosaicBloomAsk = { label: "Ask something", onAsk: () => {} };

const NUMBER = new Intl.NumberFormat("en-US");

const GLYPHS: Readonly<Record<BloomPetal["glyph"], string>> = {
  solid: "M1 1h10v10H1z",
  hole: "M1 1h10v10H1zM8.5 6a2.5 2.5 0 1 0-5 0a2.5 2.5 0 1 0 5 0",
  ring: "M11.5 6a5.5 5.5 0 1 0-11 0a5.5 5.5 0 1 0 11 0M9 6a3 3 0 1 1-6 0a3 3 0 1 1 6 0",
  cross: "M2.5.5 6 4 9.5.5l2 2L8 6l3.5 3.5-2 2L6 8l-3.5 3.5-2-2L4 6 .5 2.5z",
  dot: "M10.5 6a4.5 4.5 0 1 0-9 0a4.5 4.5 0 1 0 9 0",
  small: "M3 3h6v6H3z",
};

const clampShare = (share: number) => (Number.isFinite(share) ? Math.min(100, Math.max(0, share)) : 0);
const whole = (value: number) => (Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0);

/** A hero where answers arrive as loose marks and grow into one mosaic flower, a petal per theme. */
export function MosaicBloomHero({
  title = DEFAULT_TITLE,
  themes = DEFAULT_THEMES,
  count = 1284,
  total = 1284,
  progress,
  flower = "six",
  colors,
  cell = 8,
  ask = DEFAULT_ASK,
  activeId,
  onActiveChange,
  seed = 1,
  className,
}: MosaicBloomHeroProps) {
  const ground = colors?.ground ?? "#0d5443";
  const ink = colors?.ink ?? "#f4f0e1";
  const heart = colors?.heart ?? HEART_FALLBACK;
  const [hover, setHover] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState("");
  const controlled = activeId !== undefined;
  const active = controlled ? activeId : (hover ?? pinned);
  const selected = controlled ? activeId : pinned;

  const petals = bloomPetals(flower);
  const activeIndex = themes.findIndex((theme) => theme.id === active);
  // Fewer themes than petals: they take turns, so no petal is left silent.
  const lifted =
    activeIndex < 0
      ? 0
      : themes.length >= petals.length
        ? 1 << petals[activeIndex % petals.length].petal
        : petals.reduce((bits, item, slot) => (slot % themes.length === activeIndex ? bits | (1 << item.petal) : bits), 0);
  const leading = themes.reduce<MosaicBloomTheme | undefined>((best, theme) => (!best || clampShare(theme.share) > clampShare(best.share) ? theme : best), undefined);
  const shown = activeIndex >= 0 ? themes[activeIndex] : leading;

  const read = whole(count);
  const expected = whole(total);
  const raw = progress ?? (expected > 0 ? read / expected : 0);
  const grown = Number.isFinite(raw) ? Math.round(Math.min(1, Math.max(0, raw)) * 48) / 48 : 0;
  const summary =
    read === 0
      ? "No answers yet. The first one opens the bud."
      : read < expected
        ? `${NUMBER.format(read)} of ${NUMBER.format(expected)} answers in so far. The petals open as the rest arrive.`
        : `${NUMBER.format(read)} answers in. One petal for each theme, each shaded by its own mark.`;

  const hostRef = useRef<HTMLElement>(null);
  const stillRef = useRef<HTMLCanvasElement>(null);
  const movingRef = useRef<HTMLCanvasElement>(null);
  const haloRef = useRef<SVGPathElement>(null);
  const lineRef = useRef<SVGPathElement>(null);
  const pinRef = useRef<SVGRectElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<BloomEngine | null>(null);
  const notified = useRef<string | null>(null);
  const sending = useRef(false);
  const settingsRef = useRef<BloomSettings>({ flower, progress: grown, cell, seed, ink, heart, lifted });

  useEffect(() => {
    settingsRef.current = { flower, progress: grown, cell, seed, ink, heart, lifted };
    engineRef.current?.update();
  }, [flower, grown, cell, seed, ink, heart, lifted, shown?.id, shown?.quote, themes.length]);

  useEffect(() => {
    const host = hostRef.current;
    const still = stillRef.current;
    const moving = movingRef.current;
    const halo = haloRef.current;
    const line = lineRef.current;
    const pin = pinRef.current;
    const area = areaRef.current;
    if (!host || !still || !moving || !halo || !line || !pin || !area) return;
    const engine = createBloomEngine({ host, still, moving, lines: [halo, line], pin, area, card: () => cardRef.current }, () => settingsRef.current);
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

  const point = (nextHover: string | null, nextPinned: string | null) => {
    setHover(nextHover);
    setPinned(nextPinned);
    const next = nextHover ?? nextPinned;
    if (next !== (controlled ? activeId : notified.current)) {
      notified.current = next;
      onActiveChange?.(next);
    }
  };

  const themeAt = (petal: number) => {
    const slot = petals.findIndex((item) => item.petal === petal);
    return slot >= 0 && themes.length ? themes[slot % themes.length] : undefined;
  };

  /** The petal under a pointer, or -2 over the words and controls. */
  const petalUnder = (event: PointerEvent | MouseEvent) => {
    if (event.target instanceof Element && event.target.closest("[data-bloom-ui]")) return null;
    return engineRef.current?.petalAt(event.clientX, event.clientY) ?? null;
  };

  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType === "touch") return;
    const petal = petalUnder(event);
    if (petal === null) return;
    const theme = petal >= 0 ? themeAt(petal) : undefined;
    if (event.currentTarget instanceof HTMLElement) event.currentTarget.style.cursor = theme ? "pointer" : "";
    // Between petals the last one stays up, so the gaps don't flicker.
    if (theme && theme.id !== hover) point(theme.id, pinned);
    else if (petal === -2 && hover !== null) point(null, pinned);
  };

  const onClick = (event: MouseEvent) => {
    const petal = petalUnder(event);
    if (petal === null || petal < 0) return;
    const theme = themeAt(petal);
    if (theme) point(null, selected === theme.id ? null : theme.id);
  };

  const submit = async (event: MouseEvent<HTMLButtonElement>) => {
    if (!ask || sending.current) return;
    sending.current = true;
    setPending(true);
    setStatus("");
    engineRef.current?.send(event.currentTarget);
    try {
      await ask.onAsk();
      setStatus("Question planted.");
    } catch {
      setStatus("That question did not send. Try again.");
    } finally {
      sending.current = false;
      setPending(false);
    }
  };

  const focusRing = "focus-visible:ring-2 focus-visible:ring-(--bloom-heart) focus-visible:ring-offset-2 focus-visible:ring-offset-(--bloom-ground)";
  const line = "color-mix(in srgb, var(--bloom-ink) 8%, transparent)";

  return (
    <section
      ref={hostRef}
      onPointerMove={onPointerMove}
      onPointerLeave={() => hover !== null && point(null, pinned)}
      onClick={onClick}
      className={cn("@container relative isolate overflow-hidden rounded-2xl", className)}
      style={
        {
          "--bloom-ground": ground,
          "--bloom-ink": ink,
          "--bloom-heart": heart,
          color: ink,
          backgroundColor: ground,
          backgroundImage: `linear-gradient(to right, ${line} 1px, transparent 1px), linear-gradient(to bottom, ${line} 1px, transparent 1px), radial-gradient(120% 100% at 68% 30%, transparent 45%, rgb(0 0 0 / 0.26))`,
          backgroundSize: "var(--bloom-cell, 8px) var(--bloom-cell, 8px), var(--bloom-cell, 8px) var(--bloom-cell, 8px), 100% 100%",
        } as CSSProperties
      }
    >
      <canvas ref={stillRef} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" />
      <canvas ref={movingRef} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" />
      <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" fill="none">
        <path ref={haloRef} stroke="var(--bloom-ground)" strokeWidth="6" />
        <path ref={lineRef} stroke="var(--bloom-heart)" strokeWidth="2" />
        <rect ref={pinRef} width="8" height="8" fill="var(--bloom-heart)" stroke="var(--bloom-ground)" strokeWidth="2" style={{ opacity: 0 }} />
      </svg>

      <div className="relative grid grid-cols-1 @3xl:min-h-[50rem] @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]">
        <div className="flex min-w-0 flex-col items-start gap-5 px-5 pt-10 @3xl:py-14 @3xl:pr-0 @3xl:pl-12">
          <h2 data-bloom-ui data-bloom-clear className="w-fit max-w-full text-[clamp(2.125rem,10cqw,3.25rem)] leading-[1.04] font-semibold tracking-[-0.035em] @3xl:text-[clamp(2.25rem,4.7cqw,4rem)]">
            {title}
          </h2>
          <p data-bloom-ui data-bloom-clear className="max-w-[23rem] text-[0.975rem] leading-relaxed text-pretty">
            {summary}
          </p>
          {ask ? (
            <button
              type="button"
              data-bloom-ui
              data-bloom-clear
              aria-busy={pending}
              onClick={submit}
              className={cn("min-h-12 cursor-pointer px-6 text-[0.95rem] font-semibold transition-transform active:scale-[0.96] aria-busy:opacity-80 motion-reduce:transition-none", focusRing)}
              style={{ backgroundColor: ink, color: ground }}
            >
              {ask.label}
            </button>
          ) : null}
          <p role="status" className="sr-only">
            {status}
          </p>
          {themes.length ? (
            <ul data-bloom-ui aria-label="Themes and their share of answers" className="grid w-full max-w-[27rem] grid-cols-2 gap-2 @3xl:flex @3xl:flex-wrap">
              {themes.map((theme, index) => {
                const on = theme.id === active;
                return (
                  <li key={theme.id} data-bloom-clear className="flex min-w-0">
                    <button
                      type="button"
                      aria-pressed={theme.id === selected}
                      onPointerEnter={(event) => event.pointerType !== "touch" && point(theme.id, pinned)}
                      onPointerLeave={(event) => event.pointerType !== "touch" && point(null, pinned)}
                      onFocus={(event) => event.currentTarget.matches(":focus-visible") && point(theme.id, pinned)}
                      onBlur={() => hover !== null && point(null, pinned)}
                      onClick={() => point(null, theme.id === selected ? null : theme.id)}
                      className={cn("flex min-h-11 w-full min-w-0 cursor-pointer items-center gap-1.5 border px-2.5 text-left text-[0.8125rem] leading-tight font-medium @3xl:gap-2 @3xl:px-3", focusRing)}
                      style={{
                        backgroundColor: on ? ink : ground,
                        color: on ? ground : ink,
                        borderColor: on ? ink : "color-mix(in srgb, var(--bloom-ink) 34%, var(--bloom-ground))",
                      }}
                    >
                      <svg aria-hidden="true" viewBox="0 0 12 12" className="size-3 shrink-0" fill="currentColor">
                        <path d={GLYPHS[petals[index % petals.length].glyph]} fillRule="evenodd" />
                      </svg>
                      <span className="min-w-0">{theme.label}</span>
                      <span className="ml-auto font-mono text-[0.75rem] tabular-nums @3xl:ml-0">{Math.round(clampShare(theme.share))}%</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
        <div className="pointer-events-none relative min-h-[30rem] @3xl:min-h-0">
          <div ref={areaRef} className="absolute inset-0 @3xl:inset-y-4 @3xl:right-4" />
        </div>
      </div>

      {shown ? (
        <div
          ref={cardRef}
          data-bloom-ui
          data-bloom-clear
          aria-live="polite"
          aria-atomic="true"
          className={cn(
            "relative mx-5 mb-5 p-4 shadow-[0_18px_40px_-18px_rgb(0_0_0/0.55)] @3xl:absolute @3xl:right-8 @3xl:m-0 @3xl:w-68",
            // Beside the stem of the open flower; the bell's clapper hangs there, so its card sits lower.
            flower === "bell" ? "@3xl:bottom-8" : "@3xl:bottom-36",
          )}
          style={{ backgroundColor: ink, color: ground }}
        >
          <p className="font-mono text-xs">
            {NUMBER.format(Math.round((read * clampShare(shown.share)) / 100))} answers · {shown.label}
          </p>
          <p className="mt-2 line-clamp-2 min-h-[3rem] text-[1.0625rem] leading-snug font-semibold text-pretty">{shown.quote ? `“${shown.quote}”` : `${Math.round(clampShare(shown.share))}% of all answers.`}</p>
          <div aria-hidden="true" className="mt-3 h-2 overflow-hidden" style={{ backgroundColor: "color-mix(in srgb, var(--bloom-ground) 18%, var(--bloom-ink))" }}>
            <div className="h-full origin-left transition-transform duration-300 motion-reduce:transition-none" style={{ backgroundColor: ground, transform: `scaleX(${Math.round(clampShare(shown.share)) / 100})` }} />
          </div>
          <p className="mt-2 flex justify-between gap-3 font-mono text-[0.6875rem]">
            <span>{Math.round(clampShare(shown.share))}% share</span>
            {themes === DEFAULT_THEMES ? <span>Sample data</span> : null}
          </p>
        </div>
      ) : null}
    </section>
  );
}
