"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "motion/react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { duration, ease, spring } from "@/lib/motion";
import { paperGrain } from "@/lib/paper-grain";

/** Lifecycle state of a {@link SkeletonConfirmCard}. */
export type SkeletonConfirmState = "idle" | "working" | "done" | "error";

/** Surface palette presets for {@link TaskReelTile}. */
export type TaskReelTone = "olive" | "blue" | "lilac";

/** Button label copy for each card state. */
export interface SkeletonConfirmActionLabels {
  /** Label shown when the task is ready to start. @default "Confirm" */
  idle: string;
  /** Label shown while the task is running. @default "Scheduling" */
  working: string;
  /** Label shown once the task finishes. @default "Scheduled" */
  done: string;
  /** Label shown when the task fails so the user can retry. @default "Try again" */
  error: string;
}

/** Props for {@link SkeletonConfirmCard}. */
export interface SkeletonConfirmCardProps extends Omit<ComponentProps<"div">, "children"> {
  /** Controlled lifecycle state. Leave undefined to manage state internally. */
  state?: SkeletonConfirmState;
  /** Initial state when uncontrolled. @default "idle" */
  defaultState?: SkeletonConfirmState;
  /** Called whenever the card moves to a new state. */
  onStateChange?: (state: SkeletonConfirmState) => void;
  /** Optional progress from `0` to `1`. When omitted while working, the fill eases toward `0.9` and waits. */
  progress?: number;
  /** Button labels for each state. Partial objects merge onto the defaults. */
  action?: Partial<SkeletonConfirmActionLabels>;
  /** Real content nodes revealed on `done`. Skeleton bars are measured from these exact rendered lines. */
  lines?: ReactNode[];
  /** Optional muted footer line rendered below `lines` (for example a date and time). */
  meta?: ReactNode;
  /** Message shown when the skeleton bars collapse in `error` state. @default "Could not complete this request. Please try again." */
  errorMessage?: ReactNode;
  /** Runs when the button is clicked. Return a promise to transition through working, done, and error automatically. */
  onAction?: () => void | Promise<unknown>;
  /** Show the three decorative window dots at the top-left of the card. @default true */
  windowDots?: boolean;
  /** Play the beat-1 blur-to-sharp entrance when the card mounts. @default false */
  focusIn?: boolean;
  /** Accessible label for the card region. @default "Task confirmation" */
  label?: string;
}

/** Tile definition rendered inside a {@link TaskReel}. */
export interface TaskReelTile {
  /** Unique stable id for the tile. */
  id: string;
  /** Brand header placed above the card at the top-left of the tile. */
  brand: ReactNode;
  /** Editorial caption placed below the card at the bottom-left of the tile. */
  caption: ReactNode;
  /** Matte surface palette preset. @default "olive" */
  tone?: TaskReelTone;
  /** Optional CSS background color overriding `tone` (ensure >= 4.5:1 text contrast). */
  background?: string;
  /** Optional CSS color for the soft sweeping background arc. */
  arcColor?: string;
  /** Card content placed at the center of the tile (typically a {@link SkeletonConfirmCard}). */
  content: ReactNode;
  /** Accessible name describing the tile. */
  label?: string;
}

/** Props for {@link TaskReel}. */
export interface TaskReelProps extends Omit<ComponentProps<"section">, "children"> {
  /** Tiles shown in the horizontal reel. Defaults to three matte tiles in blue, olive, and lilac. */
  tiles?: TaskReelTile[];
  /** Controlled active tile index. */
  index?: number;
  /** Initial active tile index when uncontrolled. @default 1 */
  defaultIndex?: number;
  /** Called whenever the active tile changes. */
  onIndexChange?: (index: number) => void;
  /** When `true`, the active tile pulls back into the rounded tile row with neighbors peeking. @default true */
  pulledBack?: boolean;
  /** Accessible label for the reel carousel. @default "Task reel" */
  label?: string;
}

interface LineBand {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  barTop: number;
  barHeight: number;
  isMeta: boolean;
}

const DEFAULT_ACTION_LABELS: SkeletonConfirmActionLabels = {
  idle: "Confirm",
  working: "Scheduling",
  done: "Scheduled",
  error: "Try again",
};

const DEFAULT_LINES: ReactNode[] = [
  <span key="summary">
    Your table for four is set at{" "}
    <span className="underline decoration-[#22241f]/45 underline-offset-2">Harbor Room, Pier 9</span>.
  </span>,
  <span key="link" className="font-medium text-[#1c6799]">
    See the route
  </span>,
];

const DEFAULT_META: ReactNode = "14 Mar, 7:30 PM";

const DEFAULT_ERROR_MESSAGE = "Could not complete this request. Please try again.";

// Measured contrast ratios vs #ffffff: track #185d8e (7.01:1), fill #2476b0 (4.89:1),
// error track #a62b2b (7.00:1), error fill #c23737 (5.39:1).
const COLORS = {
  paper: "#f5f4f0",
  paperBorder: "rgba(34, 36, 31, 0.12)",
  ink: "#22241f",
  mutedInk: "#5f6159",
  link: "#1c6799",
  errorInk: "#a62b2b",
  bar: "#dad9d2",
  metaBar: "#e3e2dc",
  btnTrack: "#185d8e",
  btnFill: "#2476b0",
  errTrack: "#a62b2b",
  errFill: "#c23737",
} as const;

// Measured contrast ratios vs #faf9f5: base and soft arc both stay >= 4.7:1.
const TONE_PALETTE: Record<TaskReelTone, { bg: string; arc: string }> = {
  olive: { bg: "#666b2d", arc: "rgba(255, 255, 255, 0.06)" },
  blue: { bg: "#1e68a3", arc: "rgba(255, 255, 255, 0.06)" },
  lilac: { bg: "#704d86", arc: "rgba(255, 255, 255, 0.06)" },
};

const CARD_GRAIN_URI = paperGrain({ seed: "skeleton-confirm-paper", scale: 1.15, opacity: 0.04 });
const TILE_GRAIN_URI = paperGrain({ seed: "skeleton-confirm-tile", scale: 1.2, opacity: 0.055 });

const REVEAL_STAGGER_S = 0.09;
const REVEAL_DURATION_S = 0.42;
const BAR_EXIT_DURATION_S = 0.34;
const CHAR_STAGGER_S = 0.018;

const DEFAULT_TILES: TaskReelTile[] = [
  {
    id: "driftwell",
    tone: "blue",
    label: "Driftwell studio sync confirmation",
    brand: (
      <span className="inline-flex items-center gap-1.5 text-[15px] font-medium tracking-[-0.03em]">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="size-4" aria-hidden="true">
          <path d="M3 9c3-3 6 3 9 0s6 3 9 0" />
          <path d="M3 15c3-3 6 3 9 0s6 3 9 0" />
        </svg>
        driftwell
      </span>
    ),
    caption: "Keep studio reviews moving without thread sprawl",
    content: (
      <SkeletonConfirmCard
        defaultState="done"
        action={{ idle: "Move review", working: "Updating", done: "Review moved", error: "Try again" }}
        lines={[
          <span key="summary">
            Your design review is moved to{" "}
            <span className="underline decoration-[#22241f]/45 underline-offset-2">Room 4B, North Wing</span>.
          </span>,
          <span key="link" className="font-medium text-[#1c6799]">
            Open calendar
          </span>,
        ]}
        meta="16 Mar, 10:00 AM"
      />
    ),
  },
  {
    id: "brightloom",
    tone: "olive",
    label: "Brightloom table confirmation",
    brand: (
      <span className="inline-flex items-center gap-1.5 text-[15px] font-medium tracking-tight">
        <svg viewBox="0 0 24 24" fill="currentColor" className="size-4" aria-hidden="true">
          <path d="M12 2c.6 4.6 2.4 6.4 7 7-4.6.6-6.4 2.4-7 7-.6-4.6-2.4-6.4-7-7 4.6-.6 6.4-2.4 7-7Z" />
          <path d="M18.5 15c.3 2.1 1.1 2.9 3.2 3.2-2.1.3-2.9 1.1-3.2 3.2-.3-2.1-1.1-2.9-3.2-3.2 2.1-.3 2.9-1.1 3.2-3.2Z" opacity="0.7" />
        </svg>
        Brightloom
      </span>
    ),
    caption: "Book tables with your team, minus the threads",
    content: (
      <SkeletonConfirmCard
        defaultState="done"
        action={{ idle: "Book table", working: "Scheduling", done: "Scheduled", error: "Try again" }}
        lines={DEFAULT_LINES}
        meta={DEFAULT_META}
      />
    ),
  },
  {
    id: "nimbra",
    tone: "lilac",
    label: "Nimbra invoice confirmation",
    brand: (
      <span className="inline-flex items-center gap-1.5 text-[15px] font-semibold tracking-tight">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="size-4" aria-hidden="true">
          <path d="M7 18a4 4 0 0 1-.6-7.96A5.5 5.5 0 0 1 17 9a4.5 4.5 0 0 1 .5 9Z" />
        </svg>
        nimbra
      </span>
    ),
    caption: "Queue team invoices before the day wraps up",
    content: (
      <SkeletonConfirmCard
        defaultState="done"
        action={{ idle: "Send invoice", working: "Sending", done: "Invoice sent", error: "Try again" }}
        lines={[
          <span key="summary">
            Invoice #4082 is queued for{" "}
            <span className="underline decoration-[#22241f]/45 underline-offset-2">Harbor Press, Net 15</span>.
          </span>,
          <span key="link" className="font-medium text-[#1c6799]">
            View receipt
          </span>,
        ]}
        meta="18 Mar, 4:15 PM"
      />
    ),
  },
];

function extractPlainText(node: ReactNode): string {
  const raw = readRawText(node);
  return raw.replace(/\s+/g, " ").replace(/\s+([.,!?;:])/g, "$1").trim();
}

function readRawText(node: ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(readRawText).filter(Boolean).join(" ");
  if (typeof node === "object" && "props" in node) {
    const props = (node as { props?: { children?: ReactNode } }).props;
    return readRawText(props?.children);
  }
  return "";
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function measureLineBands(host: HTMLElement): { bands: LineBand[]; height: number } {
  const hostRect = host.getBoundingClientRect();
  const scaleX = host.offsetWidth > 0 ? hostRect.width / host.offsetWidth : 1;
  const scaleY = host.offsetHeight > 0 ? hostRect.height / host.offsetHeight : 1;
  const safeSX = scaleX > 0.01 ? scaleX : 1;
  const safeSY = scaleY > 0.01 ? scaleY : 1;

  const blocks = host.querySelectorAll<HTMLElement>("[data-scc-block]");
  const bands: LineBand[] = [];
  let idCounter = 0;

  blocks.forEach((block) => {
    const isMeta = block.dataset.sccMeta === "true";
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    const rawRects: { left: number; right: number; top: number; bottom: number; height: number }[] = [];

    let node = walker.nextNode();
    while (node) {
      if (node.textContent && node.textContent.trim().length > 0) {
        const range = document.createRange();
        range.selectNodeContents(node);
        const clientRects = range.getClientRects();
        for (let i = 0; i < clientRects.length; i++) {
          const r = clientRects[i];
          if (r.width < 1 || r.height < 1) continue;
          const left = (r.left - hostRect.left) / safeSX;
          const right = (r.right - hostRect.left) / safeSX;
          const top = (r.top - hostRect.top) / safeSY;
          const bottom = (r.bottom - hostRect.top) / safeSY;
          rawRects.push({ left, right, top, bottom, height: bottom - top });
        }
      }
      node = walker.nextNode();
    }

    if (rawRects.length === 0) return;

    rawRects.sort((a, b) => a.top - b.top || a.left - b.left);
    const merged: typeof rawRects = [];

    for (const r of rawRects) {
      const center = (r.top + r.bottom) / 2;
      const last = merged[merged.length - 1];
      if (last) {
        const lastCenter = (last.top + last.bottom) / 2;
        const tol = Math.max(4, Math.min(r.height, last.height) * 0.55);
        if (Math.abs(center - lastCenter) <= tol) {
          last.left = Math.min(last.left, r.left);
          last.right = Math.max(last.right, r.right);
          last.top = Math.min(last.top, r.top);
          last.bottom = Math.max(last.bottom, r.bottom);
          last.height = last.bottom - last.top;
          continue;
        }
      }
      merged.push({ ...r });
    }

    const computed = window.getComputedStyle(block);
    const fontSize = Number.parseFloat(computed.fontSize) || 14;
    const barHeight = Math.round(Math.max(7, Math.min(12, fontSize * (isMeta ? 0.58 : 0.64))));

    for (const line of merged) {
      bands.push({
        id: idCounter++,
        x: line.left,
        y: line.top,
        width: Math.max(12, line.right - line.left),
        height: line.height,
        barTop: line.top + (line.height - barHeight) / 2,
        barHeight,
        isMeta,
      });
    }
  });

  return { bands, height: host.offsetHeight };
}

function bandsEqual(a: LineBand[], b: LineBand[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (
      Math.abs(x.x - y.x) > 0.5 ||
      Math.abs(x.y - y.y) > 0.5 ||
      Math.abs(x.width - y.width) > 0.5 ||
      Math.abs(x.height - y.height) > 0.5 ||
      x.isMeta !== y.isMeta
    ) {
      return false;
    }
  }
  return true;
}

function BouncingDots({ reduceMotion }: { reduceMotion: boolean | null }) {
  return (
    <span aria-hidden="true" className="ml-1 inline-flex items-center gap-[3px] align-middle">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="inline-block size-[3.5px] rounded-full bg-white"
          initial={{ opacity: 0.7, y: 0 }}
          animate={
            reduceMotion
              ? { opacity: [0.55, 1, 0.55], y: 0 }
              : { y: [0, -3.5, 0], opacity: [0.55, 1, 0.55] }
          }
          transition={{
            duration: 0.78,
            repeat: Infinity,
            repeatDelay: 0.24,
            delay: i * 0.14,
            ease: ease.inOut,
          }}
        />
      ))}
    </span>
  );
}

function DrawnCheckCircle({ reduceMotion, error = false }: { reduceMotion: boolean | null; error?: boolean }) {
  const stroke = error ? COLORS.errTrack : COLORS.btnTrack;
  return (
    <motion.svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="size-[17px] shrink-0"
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.55 }}
      animate={reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
      transition={reduceMotion ? { duration: duration.quick } : spring.snappy}
    >
      <circle cx="12" cy="12" r="10" fill="#ffffff" />
      <motion.path
        d={error ? "M8.8 8.8l6.4 6.4M15.2 8.8l-6.4 6.4" : "M7.6 12.2l3 3 5.8-6.1"}
        stroke={stroke}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={reduceMotion ? { pathLength: 1 } : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: reduceMotion ? 0 : duration.base, ease: ease.out, delay: reduceMotion ? 0 : 0.08 }}
      />
    </motion.svg>
  );
}

function RollingLabel({
  text,
  stateKey,
  reduceMotion,
}: {
  text: string;
  stateKey: SkeletonConfirmState;
  reduceMotion: boolean | null;
}) {
  const chars = useMemo(() => Array.from(text), [text]);
  const maxDelay = 0.18;

  return (
    <span className="relative inline-flex items-center whitespace-nowrap">
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="inline-flex">
        {chars.map((char, index) => {
          const delay = Math.min(index * CHAR_STAGGER_S, maxDelay);
          const display = char === " " ? "\u00A0" : char;
          return (
            <span
              key={`${stateKey}-${index}-${display}`}
              className="relative inline-flex overflow-hidden leading-[1.35]"
            >
              <motion.span
                className="inline-block"
                initial={reduceMotion ? { opacity: 0 } : { y: "105%", opacity: 0 }}
                animate={reduceMotion ? { opacity: 1 } : { y: "0%", opacity: 1 }}
                exit={reduceMotion ? { opacity: 0 } : { y: "-105%", opacity: 0 }}
                transition={{
                  duration: reduceMotion ? duration.quick : duration.base,
                  ease: ease.out,
                  delay: reduceMotion ? 0 : delay,
                }}
              >
                {display}
              </motion.span>
            </span>
          );
        })}
      </span>
    </span>
  );
}

function ContentBlocks({
  lines,
  meta,
  measure = false,
}: {
  lines: ReactNode[];
  meta?: ReactNode;
  measure?: boolean;
}) {
  return (
    <div className="flex flex-col">
      <div className="flex flex-col gap-3">
        {lines.map((line, i) => (
          <div
            key={i}
            {...(measure ? { "data-scc-block": String(i) } : {})}
            className="text-[14.5px] leading-[1.48] font-normal tracking-[-0.006em] text-[#22241f]"
          >
            {line}
          </div>
        ))}
      </div>
      {meta != null ? (
        <div
          {...(measure ? { "data-scc-block": "meta", "data-scc-meta": "true" } : {})}
          className="mt-4 text-[12px] leading-[1.4] tracking-[0.005em] text-[#5f6159]"
        >
          {meta}
        </div>
      ) : null}
    </div>
  );
}

/**
 * A matte printed confirmation window whose skeleton bars are measured from the real rendered
 * lines so nothing shifts when content arrives. Supports async promise actions, controlled and
 * uncontrolled state, progress fill inside the button, letter-by-letter rolling labels, and
 * staggered per-line blur-to-sharp reveals.
 */
export function SkeletonConfirmCard({
  state,
  defaultState = "idle",
  onStateChange,
  progress,
  action,
  lines = DEFAULT_LINES,
  meta = DEFAULT_META,
  errorMessage = DEFAULT_ERROR_MESSAGE,
  onAction,
  windowDots = true,
  focusIn = false,
  label = "Task confirmation",
  className,
  style,
  ...props
}: SkeletonConfirmCardProps) {
  const [internalState, setInternalState] = useState<SkeletonConfirmState>(defaultState);
  const current = state ?? internalState;
  const reduceMotion = useReducedMotion();

  const labels = useMemo<SkeletonConfirmActionLabels>(
    () => ({ ...DEFAULT_ACTION_LABELS, ...action }),
    [action],
  );

  const bodyRef = useRef<HTMLDivElement>(null);
  const [lineBands, setLineBands] = useState<LineBand[]>([]);
  const [bodyHeight, setBodyHeight] = useState(0);
  const [revealPhase, setRevealPhase] = useState<"hidden" | "revealing" | "settled">(
    defaultState === "done" || state === "done" ? "settled" : "hidden",
  );
  const [announcement, setAnnouncement] = useState("");
  const prevStateRef = useRef<SkeletonConfirmState>(current);
  const mountedRef = useRef(true);
  const runIdRef = useRef(0);
  const onStateChangeRef = useRef(onStateChange);
  const buttonId = useId();

  useEffect(() => {
    onStateChangeRef.current = onStateChange;
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      runIdRef.current += 1;
    };
  }, []);

  const progressMV = useMotionValue(current === "done" || current === "error" ? 1 : progress !== undefined ? clamp01(progress) : 0);
  const progressScaleX = useTransform(progressMV, (v) => clamp01(v));

  const commitState = useCallback(
    (next: SkeletonConfirmState) => {
      if (!mountedRef.current) return;
      if (state === undefined) setInternalState(next);
      onStateChangeRef.current?.(next);
    },
    [state],
  );

  // Measure real visual lines inside the body container.
  const remeasure = useCallback(() => {
    const host = bodyRef.current;
    if (!host) return;
    const result = measureLineBands(host);
    setLineBands((prev) => (bandsEqual(prev, result.bands) ? prev : result.bands));
    setBodyHeight((prev) => (Math.abs(prev - result.height) < 0.5 ? prev : result.height));
  }, []);

  useLayoutEffect(() => {
    remeasure();
  }, [remeasure, lines, meta]);

  useEffect(() => {
    const host = bodyRef.current;
    if (!host) return;

    let rafId = 0;
    const schedule = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        remeasure();
      });
    };

    const observer = new ResizeObserver(schedule);
    observer.observe(host);

    let cancelled = false;
    if (typeof document !== "undefined" && "fonts" in document && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) schedule();
      });
    }

    return () => {
      cancelled = true;
      observer.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [remeasure]);

  // Drive the progress fill smoothly without React re-renders per frame.
  useEffect(() => {
    let controls: ReturnType<typeof animate> | undefined;

    if (current === "idle") {
      if (progress !== undefined) {
        controls = animate(progressMV, clamp01(progress), {
          duration: reduceMotion ? 0 : duration.quick,
          ease: ease.out,
        });
      } else {
        progressMV.set(0);
      }
    } else if (current === "working") {
      if (progress !== undefined) {
        controls = animate(progressMV, clamp01(progress), {
          duration: reduceMotion ? 0 : duration.base,
          ease: ease.out,
        });
      } else {
        if (progressMV.get() >= 0.89 || progressMV.get() === 0) {
          progressMV.set(0.06);
        }
        controls = animate(progressMV, 0.9, {
          duration: reduceMotion ? 0.4 : 2.8,
          ease: [0.16, 1, 0.3, 1],
        });
      }
    } else if (current === "done") {
      controls = animate(progressMV, 1, {
        duration: reduceMotion ? 0 : duration.base,
        ease: ease.out,
      });
    } else if (current === "error") {
      controls = animate(progressMV, 1, {
        duration: reduceMotion ? 0 : duration.quick,
        ease: ease.out,
      });
    }

    return () => {
      controls?.stop();
    };
  }, [current, progress, progressMV, reduceMotion]);

  // Handle state transition announcements and the staggered line reveal lifecycle.
  // Content is read through a ref: a parent that re-renders with new inline `lines` mid-reveal must not
  // re-run this effect, because its cleanup would cancel the reveal and leave the answer hidden.
  const contentRef = useRef({ lines, errorMessage, labels, bandCount: lineBands.length });
  useEffect(() => {
    contentRef.current = { lines, errorMessage, labels, bandCount: lineBands.length };
  });

  useEffect(() => {
    const { lines, errorMessage, labels, bandCount } = contentRef.current;
    const prev = prevStateRef.current;
    prevStateRef.current = current;

    if (prev === current) return;

    let settleTimer: number | undefined;
    let rafReveal = 0;

    if (current === "done") {
      const contentSummary = lines.map(extractPlainText).filter(Boolean).join(" ");
      const message = contentSummary ? `${labels.done}. ${contentSummary}` : labels.done;
      const shouldSettleNow = reduceMotion || bandCount === 0;

      rafReveal = window.requestAnimationFrame(() => {
        setAnnouncement(message);
        setRevealPhase(shouldSettleNow ? "settled" : "revealing");
      });

      if (!shouldSettleNow) {
        const totalMs = Math.round(((bandCount - 1) * REVEAL_STAGGER_S + REVEAL_DURATION_S) * 1000) + 60;
        settleTimer = window.setTimeout(() => {
          if (mountedRef.current) setRevealPhase("settled");
        }, totalMs);
      }
    } else if (current === "error") {
      const errText = extractPlainText(errorMessage);
      const message = errText ? `${labels.error}. ${errText}` : labels.error;
      rafReveal = window.requestAnimationFrame(() => {
        setAnnouncement(message);
        setRevealPhase("hidden");
      });
    } else if (current === "working") {
      const message = labels.working;
      rafReveal = window.requestAnimationFrame(() => {
        setAnnouncement(message);
        setRevealPhase("hidden");
      });
    } else {
      rafReveal = window.requestAnimationFrame(() => {
        setAnnouncement("");
        setRevealPhase("hidden");
      });
    }

    return () => {
      if (rafReveal) window.cancelAnimationFrame(rafReveal);
      if (settleTimer) window.clearTimeout(settleTimer);
    };
  }, [current, reduceMotion]);

  // Invalidate in-flight promise results if controlled state moves externally away from working.
  useEffect(() => {
    if (state !== undefined && state !== "working") {
      runIdRef.current += 1;
    }
  }, [state]);

  async function handleActionClick() {
    if (current === "working" || current === "done") return;

    const runId = ++runIdRef.current;
    let result: void | Promise<unknown>;
    try {
      result = onAction?.();
    } catch {
      if (mountedRef.current && runId === runIdRef.current) {
        commitState("error");
      }
      return;
    }

    if (!result || typeof (result as Promise<unknown>).then !== "function") {
      return;
    }

    commitState("working");
    try {
      await result;
      if (mountedRef.current && runId === runIdRef.current) {
        commitState("done");
      }
    } catch {
      if (mountedRef.current && runId === runIdRef.current) {
        commitState("error");
      }
    }
  }

  const isWorking = current === "working";
  const isDone = current === "done";
  const isError = current === "error";
  const showSettledRealText = isDone && (revealPhase === "settled" || reduceMotion || lineBands.length === 0);
  const showRevealingBands = isDone && revealPhase === "revealing" && !reduceMotion && lineBands.length > 0;
  const showSkeletonBars = current === "idle" || current === "working" || showRevealingBands;
  const centerY = bodyHeight > 0 ? bodyHeight / 2 : 52;

  const activeButtonLabel = isWorking
    ? labels.working
    : isDone
      ? labels.done
      : isError
        ? labels.error
        : labels.idle;

  const cardStyle: CSSProperties = {
    backgroundColor: COLORS.paper,
    backgroundImage: `url("${CARD_GRAIN_URI}")`,
    borderColor: COLORS.paperBorder,
    ...style,
  };

  return (
    <motion.div
      role="region"
      aria-label={label}
      data-state={current}
      initial={focusIn ? (reduceMotion ? { opacity: 0 } : { opacity: 0.72, filter: "blur(24px)" }) : false}
      animate={{ opacity: 1, filter: "blur(0px)" }}
      transition={{ duration: reduceMotion ? duration.base : 0.5, ease: ease.out }}
      style={cardStyle}
      className={cn(
        "relative flex min-h-[292px] w-full max-w-[420px] flex-col rounded-[8px] border px-6 pt-5 pb-6 text-[#22241f]",
        "shadow-[0_1px_2px_rgba(0,0,0,0.05),0_8px_22px_-14px_rgba(0,0,0,0.16)]",
        className,
      )}
      {...(props as Omit<ComponentProps<typeof motion.div>, "children">)}
    >
      {windowDots ? (
        <div aria-hidden="true" className="mb-10 flex items-center gap-[5px]">
          <span className="size-[9.5px] rounded-full bg-[#e6685c]" />
          <span className="size-[9.5px] rounded-full bg-[#e6b348]" />
          <span className="size-[9.5px] rounded-full bg-[#5cb85c]" />
        </div>
      ) : null}

      <div ref={bodyRef} className="relative min-h-[112px] flex-1">
        {/* Real DOM content remains in normal flow so card height never shifts by a pixel. */}
        <motion.div
          aria-hidden={!isDone}
          inert={!isDone}
          initial={false}
          animate={{ opacity: showSettledRealText ? 1 : 0 }}
          transition={{ duration: reduceMotion ? duration.base : showSettledRealText && revealPhase === "settled" ? 0 : 0.01 }}
          className={cn(!showSettledRealText && "pointer-events-none select-none")}
        >
          <ContentBlocks lines={lines} meta={meta} measure />
        </motion.div>

        {/* Per-line blurred-to-sharp visual slices during the done reveal wave. */}
        {showRevealingBands
          ? lineBands.map((band, index) => {
              const top = Math.max(0, band.y - 2);
              const bottom = Math.max(0, bodyHeight - (band.y + band.height + 2));
              return (
                <motion.div
                  key={`reveal-${band.id}`}
                  aria-hidden="true"
                  inert
                  className="pointer-events-none absolute inset-0 select-none"
                  style={{ clipPath: `inset(${top}px 0px ${bottom}px 0px)` }}
                  initial={{ opacity: 0, filter: "blur(8px)" }}
                  animate={{ opacity: 1, filter: "blur(0px)" }}
                  transition={{
                    duration: REVEAL_DURATION_S,
                    ease: ease.out,
                    delay: index * REVEAL_STAGGER_S,
                  }}
                >
                  <ContentBlocks lines={lines} meta={meta} />
                </motion.div>
              );
            })
          : null}

        {/* Measured skeleton bars (exact width and line position, one bar per visual line). */}
        <AnimatePresence initial={false}>
          {showSkeletonBars ? (
            <motion.div
              key="skeleton-bars"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              initial={{ opacity: 1 }}
              exit={{ opacity: 1, transition: { duration: duration.base } }}
            >
              {lineBands.length > 0 ? (
                lineBands.map((band, index) => (
                  <motion.div
                    key={band.id}
                    className="absolute overflow-hidden rounded-full"
                    style={{
                      left: band.x,
                      top: band.barTop,
                      width: band.width,
                      height: band.barHeight,
                      backgroundColor: band.isMeta ? COLORS.metaBar : COLORS.bar,
                    }}
                    initial={{ opacity: 1, y: 0, scaleX: 1, filter: "blur(0px)" }}
                    animate={
                      showRevealingBands
                        ? {
                            opacity: 0,
                            filter: "blur(6px)",
                            transition: {
                              duration: BAR_EXIT_DURATION_S,
                              ease: ease.out,
                              delay: index * REVEAL_STAGGER_S,
                            },
                          }
                        : { opacity: 1, y: 0, scaleX: 1, filter: "blur(0px)" }
                    }
                    exit={
                      reduceMotion
                        ? { opacity: 0, transition: { duration: duration.quick } }
                        : {
                            opacity: 0,
                            y: centerY - (band.barTop + band.barHeight / 2),
                            scaleX: 0.55,
                            transition: { duration: duration.base, ease: ease.out },
                          }
                    }
                  >
                    {isWorking ? (
                      <motion.span
                        className="absolute inset-0 motion-reduce:hidden"
                        style={{
                          background:
                            "linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.58) 50%, rgba(255,255,255,0) 100%)",
                        }}
                        initial={{ x: "-100%" }}
                        animate={{ x: "100%" }}
                        transition={{
                          duration: 1.5,
                          repeat: Infinity,
                          ease: ease.inOut,
                          delay: index * 0.08,
                        }}
                      />
                    ) : null}
                  </motion.div>
                ))
              ) : (
                // Clean first-paint fallback before useLayoutEffect measures exact DOM rects.
                <div className="flex flex-col gap-3.5 pt-1">
                  <div className="h-[10px] w-[96%] rounded-full bg-[#e1e0da]" />
                  <div className="h-[10px] w-[82%] rounded-full bg-[#e1e0da]" />
                  <div className="h-[10px] w-[42%] rounded-full bg-[#e1e0da]" />
                  {meta != null ? <div className="mt-2 h-[8px] w-[36%] rounded-full bg-[#e8e7e2]" /> : null}
                </div>
              )}
            </motion.div>
          ) : null}
        </AnimatePresence>

        {/* Single collapsed error message shown in place of the skeleton bars. */}
        <AnimatePresence>
          {isError ? (
            <motion.div
              key="error-message"
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 6, filter: "blur(6px)" }}
              animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4, filter: "blur(4px)" }}
              transition={{ duration: duration.base, ease: ease.out, delay: reduceMotion ? 0 : 0.06 }}
              className="absolute inset-0 flex items-center text-[14.5px] leading-[1.48] font-medium text-[#a62b2b]"
            >
              {errorMessage}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      {/* Flat matte action button that doubles as the progress bar. */}
      <div className="mt-8">
        <motion.button
          id={buttonId}
          type="button"
          onClick={handleActionClick}
          aria-busy={isWorking || undefined}
          aria-disabled={isWorking || undefined}
          animate={
            isError && !reduceMotion
              ? { x: [0, -5, 5, -3, 3, 0] }
              : { x: 0 }
          }
          transition={{ x: { duration: 0.38, ease: ease.out } }}
          style={{ backgroundColor: COLORS.btnTrack }}
          className={cn(
            "relative isolate inline-flex h-11 w-full cursor-pointer items-center justify-center overflow-hidden rounded-[4px] px-4 text-[13.5px] font-medium tracking-[-0.005em] text-white outline-none select-none",
            "transition-transform duration-150 active:scale-[0.985] motion-reduce:active:scale-100",
            "focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f5f4f0]",
            isError ? "focus-visible:ring-[#a62b2b]" : "focus-visible:ring-[#185d8e]",
            "aria-disabled:cursor-progress",
            isDone && "cursor-default",
          )}
        >
          {/* Error track crossfade (avoids animating background-color). */}
          <motion.span
            aria-hidden="true"
            className="absolute inset-0 -z-20"
            style={{ backgroundColor: COLORS.errTrack }}
            initial={false}
            animate={{ opacity: isError ? 1 : 0 }}
            transition={{ duration: duration.base }}
          />

          {/* Progress fill layer moving from left to right behind the label. */}
          <motion.span
            aria-hidden="true"
            className="absolute inset-0 -z-10 origin-left will-change-transform"
            style={{ scaleX: progressScaleX, backgroundColor: COLORS.btnFill }}
          >
            <motion.span
              className="absolute inset-0"
              style={{ backgroundColor: COLORS.errFill }}
              initial={false}
              animate={{ opacity: isError ? 1 : 0 }}
              transition={{ duration: duration.base }}
            />
          </motion.span>

          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={current}
              className="inline-flex items-center justify-center gap-2"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: duration.instant }}
            >
              <RollingLabel text={activeButtonLabel} stateKey={current} reduceMotion={reduceMotion} />
              {isWorking ? <BouncingDots reduceMotion={reduceMotion} /> : null}
              {isDone ? <DrawnCheckCircle reduceMotion={reduceMotion} /> : null}
            </motion.span>
          </AnimatePresence>
        </motion.button>
      </div>

      {/* Polite status region announces transitions once per state change. */}
      <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement}
      </span>
    </motion.div>
  );
}

function cyclicOffset(index: number, active: number, length: number): number {
  if (length <= 1) return 0;
  let diff = index - active;
  if (length >= 3) {
    if (diff > length / 2) diff -= length;
    if (diff < -length / 2) diff += length;
  }
  return diff;
}

/**
 * Wrapper for beats 4 and 5: pulls the confirmation card back to ~80%, sharpens the brand and
 * caption around it, and frames the background as a rounded matte tile in a horizontal row with
 * neighboring tiles peeking from both sides on desktop (and a sliver of the next on mobile).
 */
export function TaskReel({
  tiles = DEFAULT_TILES,
  index,
  defaultIndex = 1,
  onIndexChange,
  pulledBack = true,
  label = "Task reel",
  className,
  ...props
}: TaskReelProps) {
  const safeDefault = tiles.length > 0 ? Math.min(Math.max(0, defaultIndex), tiles.length - 1) : 0;
  const [internalIndex, setInternalIndex] = useState(safeDefault);
  const count = tiles.length;
  const rawIndex = index ?? internalIndex;
  const activeIndex = count > 0 ? ((rawIndex % count) + count) % count : 0;
  const reduceMotion = useReducedMotion();

  const selectIndex = useCallback(
    (next: number) => {
      if (count === 0) return;
      const wrapped = ((next % count) + count) % count;
      if (index === undefined) setInternalIndex(wrapped);
      onIndexChange?.(wrapped);
    },
    [count, index, onIndexChange],
  );

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (!pulledBack || count <= 1) return;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      selectIndex(activeIndex - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      selectIndex(activeIndex + 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      selectIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      selectIndex(count - 1);
    }
  }

  if (count === 0) return null;

  const activeTile = tiles[activeIndex];
  const activePalette = TONE_PALETTE[activeTile.tone ?? "olive"];

  return (
    <section
      aria-roledescription="carousel"
      aria-label={label}
      onKeyDown={handleKeyDown}
      className={cn(
        "relative mx-auto flex w-full max-w-[760px] flex-col",
        className,
      )}
      {...props}
    >
      {/* Viewport container: full-bleed matte stage during beats 1-3, rounded tile row in beats 4-5. */}
      <div
        className={cn(
          "relative mx-auto flex h-[500px] w-full items-center overflow-hidden rounded-[20px] sm:h-[520px]",
          pulledBack ? "justify-start px-4 py-5 sm:justify-center sm:px-0 sm:py-6" : "justify-center px-4 py-5 sm:px-0 sm:py-6",
        )}
      >
        {/* Seamless full-bleed matte background for beats 1-3 (eliminates tile scaling seams). */}
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
          initial={false}
          animate={{ opacity: pulledBack ? 0 : 1 }}
          transition={{ duration: reduceMotion ? duration.quick : 0.42, ease: ease.out }}
          style={{
            backgroundColor: activeTile.background ?? activePalette.bg,
            backgroundImage: `url("${TILE_GRAIN_URI}")`,
          }}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-[22%] -left-[22%] h-[135%] w-[82%] rounded-full"
            style={{ backgroundColor: activeTile.arcColor ?? activePalette.arc }}
          />
        </motion.div>

        {/* Subtle matte ground layer revealed as the active tile pulls back (beats 4-5). */}
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[#e6e5e1] dark:bg-[#18181a]"
          initial={false}
          animate={{ opacity: pulledBack ? 1 : 0 }}
          transition={{ duration: reduceMotion ? duration.quick : 0.42, ease: ease.out }}
        />

        {/* Tiles positioned relative to the active index for smooth cyclic horizontal travel. */}
        <div
          className={cn(
            "relative h-full shrink-0",
            pulledBack ? "w-[82%] max-w-[460px] sm:w-[460px]" : "w-full max-w-[360px] sm:w-[460px] sm:max-w-none",
          )}
        >
          {tiles.map((tile, i) => {
            const offset = cyclicOffset(i, activeIndex, count);
            const isActive = offset === 0;
            const isVisibleNeighbor = Math.abs(offset) <= 1;
            const palette = TONE_PALETTE[tile.tone ?? "olive"];
            const tileBg = tile.background ?? palette.bg;
            const tileArc = tile.arcColor ?? palette.arc;

            // Translate by full tile width + gap (22px).
            const targetX = isActive ? "0%" : `calc(${offset * 100}% + ${offset * 22}px)`;

            return (
              <motion.article
                key={tile.id}
                role="group"
                aria-roledescription="slide"
                aria-label={`${i + 1} of ${count}: ${tile.label ?? tile.id}`}
                aria-hidden={!isVisibleNeighbor}
                initial={false}
                animate={
                  reduceMotion
                    ? {
                        x: targetX,
                        opacity: pulledBack ? (isVisibleNeighbor ? 1 : 0) : isActive ? 1 : 0,
                      }
                    : {
                        x: targetX,
                        opacity: pulledBack ? (isVisibleNeighbor ? 1 : 0) : isActive ? 1 : 0,
                      }
                }
                transition={
                  reduceMotion
                    ? { duration: duration.quick }
                    : {
                        x: spring.smooth,
                        opacity: { duration: 0.38, ease: ease.out },
                      }
                }
                style={{ zIndex: isActive ? 10 : 5 }}
                className={cn(
                  "absolute inset-0 flex flex-col justify-between overflow-hidden rounded-[22px] p-6 text-[#faf9f5] sm:p-7",
                  !isActive && "pointer-events-auto",
                )}
              >
                {/* Tile matte backdrop (transparent during beats 1-3 so full-bleed stage shines through seamlessly). */}
                <motion.div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 overflow-hidden rounded-[22px]"
                  initial={false}
                  animate={{ opacity: pulledBack || !isActive ? 1 : 0 }}
                  transition={{ duration: reduceMotion ? duration.quick : 0.42, ease: ease.out }}
                  style={{
                    backgroundColor: tileBg,
                    backgroundImage: `url("${TILE_GRAIN_URI}")`,
                  }}
                >
                  {/* Single large soft printed circle sweeping across the tile background. */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-[18%] -left-[34%] h-[118%] w-[108%] rounded-full"
                    style={{ backgroundColor: tileArc }}
                  />
                </motion.div>

                {/* Top brand name (sharpens in when pulled back into beats 4-5). */}
                <motion.div
                  initial={false}
                  animate={
                    reduceMotion
                      ? { opacity: pulledBack ? 1 : 0 }
                      : {
                          opacity: pulledBack ? 1 : 0,
                          filter: pulledBack ? "blur(0px)" : "blur(10px)",
                          y: pulledBack ? 0 : -8,
                        }
                  }
                  transition={{
                    duration: reduceMotion ? duration.quick : 0.45,
                    ease: ease.out,
                    delay: pulledBack && !reduceMotion ? 0.14 : 0,
                  }}
                  className="relative z-10 text-[#faf9f5]"
                >
                  {tile.brand}
                </motion.div>

                {/* Centered confirmation card: 100% scale during beats 1-3, pulls back to ~80% in beats 4-5. */}
                <motion.div
                  inert={!isActive}
                  initial={false}
                  animate={{ scale: pulledBack ? 0.8 : 1 }}
                  transition={
                    reduceMotion
                      ? { duration: duration.quick }
                      : { duration: 0.52, ease: ease.out }
                  }
                  className={cn(
                    "relative z-10 flex w-full items-center justify-center",
                    !isActive && "pointer-events-none select-none",
                  )}
                >
                  <div className="w-full max-w-[310px]">{tile.content}</div>
                </motion.div>

                {/* Bottom editorial caption (sharpens in when pulled back into beats 4-5). */}
                <motion.p
                  initial={false}
                  animate={
                    reduceMotion
                      ? { opacity: pulledBack ? 1 : 0 }
                      : {
                          opacity: pulledBack ? 1 : 0,
                          filter: pulledBack ? "blur(0px)" : "blur(10px)",
                          y: pulledBack ? 0 : 8,
                        }
                  }
                  transition={{
                    duration: reduceMotion ? duration.quick : 0.45,
                    ease: ease.out,
                    delay: pulledBack && !reduceMotion ? 0.18 : 0,
                  }}
                  className="relative z-10 max-w-[26ch] text-[18px] leading-[1.2] font-semibold tracking-[-0.02em] text-[#faf9f5] sm:text-[20px]"
                >
                  {tile.caption}
                </motion.p>

                {/* Accessible overlay button on peeking neighbors avoids invalid nested interactive buttons. */}
                {!isActive && pulledBack ? (
                  <button
                    type="button"
                    aria-label={`Show ${tile.label ?? tile.id}`}
                    onClick={() => selectIndex(i)}
                    className="absolute inset-0 z-20 cursor-pointer rounded-[22px] bg-transparent outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-inset"
                  />
                ) : null}
              </motion.article>
            );
          })}
        </div>
      </div>

      {/* Minimal keyboard & touch navigation controls outside the clipped viewport. */}
      {count > 1 && pulledBack ? (
        <div className="mt-3 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => selectIndex(activeIndex - 1)}
            aria-label="Previous tile"
            className="inline-flex size-10 cursor-pointer items-center justify-center rounded-full border border-border bg-background text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>

          <div role="tablist" aria-label="Choose tile" className="flex items-center gap-1 px-1">
            {tiles.map((tile, i) => {
              const selected = i === activeIndex;
              return (
                <button
                  key={tile.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-label={tile.label ?? tile.id}
                  onClick={() => selectIndex(i)}
                  className="inline-flex size-10 cursor-pointer items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "block h-2 rounded-full transition-all duration-200",
                      selected ? "w-6 bg-foreground" : "w-2 bg-foreground/25 hover:bg-foreground/45",
                    )}
                  />
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => selectIndex(activeIndex + 1)}
            aria-label="Next tile"
            className="inline-flex size-10 cursor-pointer items-center justify-center rounded-full border border-border bg-background text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </section>
  );
}
