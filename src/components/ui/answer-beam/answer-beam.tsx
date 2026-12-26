"use client";

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { motion, useInView, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import {
  LIGHT_STEP,
  MAX_ROWS,
  PILL_FONT,
  SWEEP_SECONDS,
  bubblePath,
  figureGrain,
  figurePath,
  layoutBeam,
  restOffset,
  rowLight,
  sweepY,
  typingSeconds,
  type PillShape,
} from "@/lib/answer-beam/layout";

/** Where the search stands. */
export type AnswerBeamState = "idle" | "scanning" | "found" | "empty";

export interface AnswerBeamSource {
  /** Matches refer to a source by this id. */
  id: string;
  /** Page name written on its pill. */
  label: string;
  /** Makes the found pill a link to this address. */
  href?: string;
  /** Short excerpt shown when the found pill is hovered or focused. */
  snippet?: string;
}

export interface AnswerBeamMatch {
  /** Id of the source that answers. */
  id: string;
  /** Color the pill lights up in, light enough for dark text. */
  color?: string;
}

export interface AnswerBeamProps {
  /** Controlled state. */
  state?: AnswerBeamState;
  /** Initial state when uncontrolled. From "scanning" it moves on to "found" or "empty" by itself. @default "scanning" */
  defaultState?: AnswerBeamState;
  /** Called when an uncontrolled beam changes state. */
  onStateChange?: (state: AnswerBeamState) => void;
  /** The question, typed into the speech bubble once there is a result. */
  query?: string;
  /** Pages that fill the beam. */
  sources?: readonly AnswerBeamSource[];
  /** Pages that answer, in the order they light up. */
  matches?: readonly AnswerBeamMatch[];
  /** Headline under the figure. */
  title?: ReactNode;
  /** Card with the answer, shown after the pills light. */
  answer?: ReactNode;
  /** Rows of pills, 3 to 16. Narrow screens show at most 10. @default 14 */
  rows?: number;
  /** Clock multiplier for the drift and the sweep. @default 1 */
  speed?: number;
  /** Called when a found pill is chosen. */
  onSelect?: (source: AnswerBeamSource) => void;
  /** Seed for the rows, the rough edges and the figure. @default 1 */
  seed?: number;
  /** Classes for the root. */
  className?: string;
}

const DEFAULT_SOURCES: readonly AnswerBeamSource[] = [
  { id: "pets", label: "Pets on board", snippet: "Dogs travel free on a short lead on the open decks." },
  { id: "cabin", label: "Cabin rules", snippet: "Pet cabins can be added to a night sailing." },
  ...[
    "Timetable",
    "Tickets",
    "Fares",
    "Routes",
    "Port maps",
    "Parking",
    "Bikes",
    "Cargo",
    "Food on board",
    "Lost property",
    "Refunds",
    "Weather",
    "Contact",
    "Careers",
    "News",
    "Accessibility",
    "Groups",
    "Vouchers",
    "Deck plan",
    "Wi-Fi",
  ].map((label) => ({ id: label, label })),
];

const DEFAULT_MATCHES: readonly AnswerBeamMatch[] = [{ id: "pets" }, { id: "cabin" }];

const COLORS = ["#8fe0cb", "#f3d45f", "#b4c8fa", "#f7b09a"];
const COMPACT_BELOW = 520;
const WIDE_FROM = 880;
const NOTHING = "No page answers that yet.";

const SHAPE_STYLE: Record<PillShape, CSSProperties> = {
  round: { borderRadius: 999 },
  block: { borderRadius: 3 },
  "lean-left": { borderRadius: "999px 3px 3px 999px" },
  "lean-right": { borderRadius: "3px 999px 999px 3px" },
  hex: { clipPath: "polygon(10px 0, calc(100% - 10px) 0, 100% 50%, calc(100% - 10px) 100%, 10px 100%, 0 50%)" },
};

const DIM: Record<AnswerBeamState, number> = { idle: 0.8, scanning: 1, found: 0.58, empty: 0.12 };

/**
 * What an AI search does, in one picture: a person asks, a beam of page names is scanned, and only
 * the pages that answer light up as real links. The rows drift and a bright zone sweeps while
 * scanning; then they come to rest, the question types itself and the matches join the figure.
 */
export function AnswerBeam({
  state: stateProp,
  defaultState = "scanning",
  onStateChange,
  query = "Can I bring my dog on the ferry?",
  sources = DEFAULT_SOURCES,
  matches = DEFAULT_MATCHES,
  title,
  answer,
  rows = 14,
  speed = 1,
  onSelect,
  seed = 1,
  className,
}: AnswerBeamProps) {
  const reduceMotion = useReducedMotion();
  const baseId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const typedRef = useRef<HTMLSpanElement>(null);
  const offsetsRef = useRef<number[]>([]);
  const clockRef = useRef({ scan: 0, typing: 0, text: "" });
  const changeRef = useRef(onStateChange);
  const inView = useInView(rootRef, { amount: 0.3 });
  const [internal, setInternal] = useState(defaultState);
  const [width, setWidth] = useState(720);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const state = stateProp ?? internal;

  const compact = width < COMPACT_BELOW;
  const wide = width >= WIDE_FROM;
  const beamHeight = compact ? 340 : 400;
  const figureTop = beamHeight - 70;
  const stageHeight = beamHeight + 62;

  const found = useMemo(
    () =>
      matches.flatMap((match, i) => {
        const source = sources.find((s) => s.id === match.id);
        return source ? [{ source, color: match.color ?? COLORS[i % COLORS.length] }] : [];
      }),
    [matches, sources],
  );
  const beam = useMemo(() => {
    const names = new Set(found.map((f) => f.source.label));
    return layoutBeam({
      width,
      height: beamHeight,
      rows: Math.min(compact ? 10 : MAX_ROWS, rows),
      fillers: sources.map((s) => s.label).filter((label) => !names.has(label)),
      matched: found.map((f) => ({ id: f.source.id, label: f.source.label })),
      seed,
      // The bubble sits above the figure on narrow screens, so matches stay higher there.
      deepest: compact ? 0.36 : 0.56,
    });
  }, [width, beamHeight, compact, rows, sources, found, seed]);

  const bubbleText = state === "empty" ? NOTHING : state === "found" ? query : "";
  const askSeconds = typingSeconds(query);

  useEffect(() => {
    changeRef.current = onStateChange;
  }, [onStateChange]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const observer = new ResizeObserver(() => setWidth(Math.round(root.clientWidth) || 720));
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  // Uncontrolled: one full sweep, then the result.
  useEffect(() => {
    if (stateProp !== undefined || internal !== "scanning" || !inView) return;
    const timer = window.setTimeout(
      () => {
        const next = found.length > 0 ? "found" : "empty";
        setInternal(next);
        changeRef.current?.(next);
      },
      (SWEEP_SECONDS * 1000) / Math.max(0.1, speed),
    );
    return () => window.clearTimeout(timer);
  }, [stateProp, internal, inView, found.length, speed]);

  // The one loop: drift and sweep while scanning, settle and type afterwards, then sleep.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const clock = clockRef.current;
    if (clock.text !== bubbleText) {
      clock.text = bubbleText;
      clock.typing = 0;
    }
    const seconds = typingSeconds(bubbleText);
    let raf = 0;
    let last = 0;
    let visible = false;

    const paint = (dt: number) => {
      const scanning = state === "scanning" && !reduced.matches;
      if (scanning) clock.scan += dt * speed;
      clock.typing += dt;
      const sweep = sweepY(clock.scan, beamHeight);
      let moving = scanning;
      beam.rows.forEach((row, i) => {
        const node = rowRefs.current[i];
        if (!node) return;
        let offset = offsetsRef.current[i] ?? 0;
        if (scanning) offset += (dt * speed * row.drift) / row.scale;
        else {
          const rest = restOffset(offset, row.period);
          offset += (rest - offset) * Math.min(1, dt * 6);
          if (reduced.matches || Math.abs(rest - offset) < 0.4) offset = rest;
          else moving = true;
        }
        offsetsRef.current[i] = offset;
        const shown = ((offset % row.period) + row.period) % row.period;
        node.style.transform = `translate3d(${shown.toFixed(1)}px, 0, 0)`;
        node.style.setProperty("--lit", scanning ? rowLight(row.y, sweep, beamHeight).toFixed(2) : "0");
      });
      const typed = typedRef.current;
      if (typed) {
        const length = Math.round(bubbleText.length * Math.min(1, clock.typing / seconds));
        if (typed.textContent?.length !== length) typed.textContent = bubbleText.slice(0, length);
        if (length < bubbleText.length) moving = true;
      }
      return moving;
    };

    const tick = (now: number) => {
      raf = 0;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      const first = last === 0;
      last = now;
      if (paint(dt) || first) raf = requestAnimationFrame(tick);
    };
    const wake = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      last = 0;
      if (reduced.matches) paint(0);
      else if (visible && !document.hidden) raf = requestAnimationFrame(tick);
    };

    paint(0);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
      wake();
    });
    observer.observe(root);
    document.addEventListener("visibilitychange", wake);
    reduced.addEventListener("change", wake);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      document.removeEventListener("visibilitychange", wake);
      reduced.removeEventListener("change", wake);
    };
  }, [beam, state, speed, beamHeight, bubbleText]);

  const message =
    state === "scanning"
      ? `Scanning ${sources.length} pages.`
      : state === "found"
        ? `Found ${found.length} ${found.length === 1 ? "page" : "pages"} that ${found.length === 1 ? "answers" : "answer"}.`
        : state === "empty"
          ? NOTHING
          : "Ready to search.";

  const card =
    state === "found" && answer ? (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: duration.slow, ease: ease.out, delay: reduceMotion ? 0 : askSeconds + found.length * LIGHT_STEP }}
        className={cn(
          "rounded-2xl border border-black/10 bg-white p-4 text-left text-sm leading-relaxed text-[#26222e] shadow-lg dark:border-white/10 dark:bg-[#26232c] dark:text-[#e6e3ea]",
          wide ? "absolute bottom-6 w-60" : "relative mx-4 mt-4 w-full max-w-sm self-center",
        )}
        style={wide ? { left: "calc(50% - 420px)" } : undefined}
      >
        {answer}
      </motion.div>
    ) : null;

  return (
    <div
      ref={rootRef}
      className={cn(
        "relative flex w-full flex-col overflow-hidden bg-(--beam-bg) pb-10 text-(--beam-ink)",
        "[--beam-bg:#f5f1e8] [--beam-ink:#3b3645] [--beam-lit:#fffdf8] [--beam-pill:#ded7c7] [--beam-plate:#ede8dc]",
        "dark:[--beam-bg:#161419] dark:[--beam-ink:#cbc7d2] dark:[--beam-lit:#625e6c] dark:[--beam-pill:#37343d] dark:[--beam-plate:#201e25]",
        className,
      )}
    >
      <p role="status" className="sr-only">
        {message}
      </p>

      <div className="relative w-full" style={{ height: stageHeight }}>
        <motion.div
          aria-hidden="true"
          initial={false}
          animate={{ opacity: state === "empty" && !reduceMotion ? [1, 0.3, 0.75, DIM.empty] : DIM[state] }}
          transition={{ duration: state === "empty" ? 0.9 : duration.slow, ease: ease.out }}
          className="pointer-events-none absolute inset-x-0 top-0 overflow-hidden bg-(--beam-plate) select-none"
          style={{ height: beamHeight, clipPath: beam.clip }}
        >
          {beam.rows.map((row, i) => (
            <div key={i} className="absolute left-1/2 h-0 w-0" style={{ top: row.y, transform: `scale(${row.scale})` }}>
              <div
                ref={(node) => {
                  rowRefs.current[i] = node;
                }}
              >
                {row.pills.map((pill) => (
                  <span
                    key={pill.key}
                    className="absolute flex items-center justify-center overflow-hidden whitespace-nowrap"
                    style={{
                      ...SHAPE_STYLE[pill.shape],
                      left: pill.x - pill.width / 2,
                      top: -beam.pillHeight / 2,
                      width: pill.width,
                      height: beam.pillHeight,
                      fontSize: PILL_FONT,
                      backgroundColor: `color-mix(in oklab, var(--beam-lit) calc(var(--lit, 0) * ${Math.round(pill.catch * 100)}%), var(--beam-pill))`,
                    }}
                  >
                    {pill.label}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </motion.div>

        <svg aria-hidden="true" width="1" height="1" className="pointer-events-none absolute top-0 left-1/2 overflow-visible">
          {state === "found"
            ? found.map((item, i) => {
                const home = beam.homes.find((h) => h.id === item.source.id);
                return home ? (
                  <motion.path
                    key={item.source.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 0.75 }}
                    transition={{ duration: duration.slow, delay: reduceMotion ? 0 : askSeconds + i * LIGHT_STEP }}
                    d={`M${home.x} ${Math.round(home.y + (beam.pillHeight * home.scale) / 2)}L0 ${figureTop + 8}`}
                    stroke={item.color}
                    strokeWidth="1.25"
                    fill="none"
                  />
                ) : null;
              })
            : null}
        </svg>

        <svg
          aria-hidden="true"
          viewBox="-70 0 260 130"
          width="260"
          height="130"
          className="pointer-events-none absolute left-1/2 -translate-x-1/2"
          style={{ top: figureTop }}
        >
          <clipPath id={`${baseId}-figure`}>
            <path d={figurePath(seed)} />
          </clipPath>
          <path d={figurePath(seed)} fill="#6d5ae6" />
          <path
            d={figureGrain(seed)}
            clipPath={`url(#${baseId}-figure)`}
            stroke="#4a37b8"
            strokeOpacity="0.45"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path d="M-68 123q66 -3 128 0t128 -1" fill="none" stroke="currentColor" strokeOpacity="0.45" />
        </svg>

        {state === "found" ? (
          <ul aria-label="Pages that answer">
            {found.map((item, i) => {
              const home = beam.homes.find((h) => h.id === item.source.id);
              if (!home) return null;
              const tipId = `${baseId}-tip-${i}`;
              const limit = Math.max(0, width / 2 - 112);
              const nudge = Math.max(-limit, Math.min(limit, home.x)) - home.x;
              const below = home.y < 96;
              const link = {
                "aria-describedby": item.source.snippet ? tipId : undefined,
                onClick: () => onSelect?.(item.source),
                className:
                  "absolute flex cursor-pointer items-center justify-center font-medium whitespace-nowrap text-[#17131d] before:absolute before:inset-x-0 before:-inset-y-2.5 focus-visible:ring-2 focus-visible:ring-[#6d5ae6] focus-visible:ring-offset-2 focus-visible:ring-offset-(--beam-bg)",
                style: {
                  // A clipped hexagon would also clip the focus ring and the larger hit area.
                  borderRadius: SHAPE_STYLE[home.shape === "hex" ? "round" : home.shape].borderRadius,
                  left: -home.width / 2,
                  top: -beam.pillHeight / 2,
                  width: home.width,
                  height: beam.pillHeight,
                  fontSize: PILL_FONT,
                  backgroundColor: item.color,
                  transform: `scale(${(home.scale * 1.06).toFixed(3)})`,
                },
              };
              return (
                <motion.li
                  key={item.source.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: duration.base, ease: ease.out, delay: reduceMotion ? 0 : askSeconds + i * LIGHT_STEP }}
                  onPointerEnter={() => setDismissed(null)}
                  onFocus={() => setDismissed(null)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") setDismissed(item.source.id);
                  }}
                  className="group/pill absolute z-10 h-0 w-0 focus-within:z-20 hover:z-20"
                  style={{ left: `calc(50% + ${home.x}px)`, top: home.y }}
                >
                  {item.source.href ? (
                    <a href={item.source.href} {...link}>
                      {item.source.label}
                    </a>
                  ) : (
                    <button type="button" {...link}>
                      {item.source.label}
                    </button>
                  )}
                  {item.source.snippet ? (
                    <span
                      className={cn(
                        "pointer-events-none absolute w-52 -translate-x-1/2 opacity-0 transition-opacity duration-150",
                        below ? "top-3 pt-2" : "bottom-3 pb-2",
                        dismissed !== item.source.id &&
                          "group-focus-within/pill:pointer-events-auto group-focus-within/pill:opacity-100 group-hover/pill:pointer-events-auto group-hover/pill:opacity-100",
                      )}
                      style={{ left: nudge }}
                    >
                      <span
                        role="tooltip"
                        id={tipId}
                        className="block rounded-xl border border-black/10 bg-white px-3 py-2 text-xs leading-relaxed text-[#26222e] shadow-lg dark:border-white/10 dark:bg-[#2a2731] dark:text-[#e6e3ea]"
                      >
                        {item.source.snippet}
                      </span>
                    </span>
                  ) : null}
                </motion.li>
              );
            })}
          </ul>
        ) : null}

        {bubbleText ? (
          <div
            className="pointer-events-none absolute z-10"
            style={
              compact
                ? { left: "calc(50% - 96px)", bottom: stageHeight - figureTop + 4, width: 232 }
                : { left: "calc(50% + 62px)", top: figureTop - 8, width: 188 }
            }
          >
            <svg aria-hidden="true" viewBox="0 0 240 90" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
              <path d={bubblePath(seed)} fill="var(--beam-bg)" stroke="currentColor" strokeWidth="1.3" vectorEffect="non-scaling-stroke" />
            </svg>
            <p className="relative min-h-16 py-3 pr-4 pl-7 text-[13px] leading-snug">
              <span className="sr-only">{state === "empty" ? query : `Question: ${query}`}</span>
              {/* The full text holds the bubble's size; typing plays over it unless motion is reduced. */}
              <span aria-hidden="true" className="invisible motion-reduce:visible">
                {bubbleText}
              </span>
              <span ref={typedRef} aria-hidden="true" className="absolute top-3 right-4 left-7 motion-reduce:hidden" />
            </p>
          </div>
        ) : null}

        {wide ? card : null}
      </div>

      {wide ? null : card}

      {title ? (
        <div className="mx-auto mt-6 max-w-xl px-6 text-center font-serif text-3xl leading-tight text-balance sm:text-4xl">{title}</div>
      ) : null}
    </div>
  );
}
