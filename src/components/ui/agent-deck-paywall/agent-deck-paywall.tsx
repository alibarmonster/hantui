"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform, type PanInfo } from "motion/react";
import { Check, LoaderCircle, Lock, LockOpen } from "lucide-react";
import { RollingDigits } from "@/components/ui/rolling-digits/rolling-digits";
import { duration, ease, spring } from "@/lib/motion";
import type { Plan } from "@/lib/pricing/types";
import { useBilling } from "@/lib/pricing/use-billing";
import { cn } from "@/lib/utils";

/** How the small squares of a sign move. Each pattern also has its own shape. */
export type SignPattern = "walk" | "spin" | "scan" | "stack" | "blink";

export interface PaywallAgent {
  /** Stable id, used for keys. */
  id: string;
  /** Name shown on the card. */
  name: string;
  /** One short line under the name. */
  description: string;
  /** Color of the squares and the glow, as any CSS color. */
  color: string;
  /** Shape and movement of the sign. */
  pattern: SignPattern;
  /** Things this agent does, listed on the back of the card. Without them the card does not flip. */
  abilities?: string[];
}

export interface PaywallLink {
  /** Link text. */
  label: string;
  /** Where the link goes. Without it the item is a button. */
  href?: string;
  /** Called when the item is pressed. */
  onSelect?: () => void;
}

export interface AgentDeckPaywallProps {
  /** The agents in the deck, in order. */
  agents?: PaywallAgent[];
  /** Controlled index of the front card. */
  index?: number;
  /** Called when the front card changes, by hand or by the clock. */
  onIndexChange?: (index: number) => void;
  /** Milliseconds between automatic turns; 0 turns them off. @default 3000 */
  interval?: number;
  /** Headline under the deck. A line break in a string is kept. @default "Bring in\nthe whole team" */
  title?: ReactNode;
  /** One line under the headline. */
  description?: ReactNode;
  /** Plans to choose from. With more than one they become a radio group. */
  plans?: Plan[];
  /** Controlled id of the selected plan. Defaults to the first plan. */
  planId?: string;
  /** Called when another plan is chosen. */
  onPlanChange?: (planId: string) => void;
  /** Starts the trial. The button waits for the promise; a rejection shows "Try again". */
  onStart?: () => Promise<unknown>;
  /** Called by the Skip button, which is there from the start. */
  onSkip?: () => void;
  /** Price, when it starts and how to cancel. Shown above the button. */
  terms?: string;
  /** Small links under the button, such as restore, terms and privacy. */
  links?: PaywallLink[];
  /** Additional classes for the outer element. */
  className?: string;
}

const AGENTS: PaywallAgent[] = [
  {
    id: "pip",
    name: "Pip",
    description: "Sorts the post and flags what can’t wait",
    color: "#2563eb",
    pattern: "walk",
    abilities: ["Groups mail by sender", "Drafts the short replies", "Holds newsletters for Friday"],
  },
  {
    id: "moss",
    name: "Moss",
    description: "Waters the numbers so nothing wilts",
    color: "#0f9f6e",
    pattern: "stack",
    abilities: ["Matches receipts to rows", "Points at odd totals", "Writes a Monday summary"],
  },
  {
    id: "juno",
    name: "Juno",
    description: "Books the room and tells everyone",
    color: "#e4740e",
    pattern: "spin",
    abilities: ["Finds a free hour", "Reserves the room", "Moves it when plans change"],
  },
  {
    id: "tack",
    name: "Tack",
    description: "Finds the file you half remember",
    color: "#8b47e8",
    pattern: "scan",
    abilities: ["Searches every shared folder", "Reads inside attachments", "Remembers what you opened"],
  },
  {
    id: "ola",
    name: "Ola",
    description: "Writes it down while you talk",
    color: "#db2f78",
    pattern: "blink",
    abilities: ["Takes notes in meetings", "Lists who does what", "Sends the recap after"],
  },
];

const PLANS: Plan[] = [
  {
    id: "pro",
    name: "Pro",
    badge: "Pro",
    description: "All five agents, no limits",
    price: { amount: 9.99, currency: "USD", period: "a month" },
    features: [],
    cta: { label: "Start 3-day free trial" },
  },
];

const LINKS: PaywallLink[] = [{ label: "Restore" }, { label: "Terms", href: "#terms" }, { label: "Privacy", href: "#privacy" }];

/* -------------------------------------------------------------------------- signs */

/** Cells of the 3 × 3 grid, row by row, that each pattern lights. */
const SHAPES: Record<SignPattern, readonly number[]> = {
  walk: [0, 2, 3, 4, 5, 7],
  spin: [0, 1, 2, 3, 5, 6, 7, 8],
  scan: [0, 2, 3, 4, 5, 6, 8],
  stack: [1, 3, 4, 5, 6, 7, 8],
  blink: [0, 2, 4, 6, 8],
};
const ROUTES: Record<"walk" | "spin", readonly number[]> = {
  walk: [0, 3, 4, 7, 4, 5, 2],
  spin: [0, 1, 2, 5, 8, 7, 6, 3],
};
const SIGN_MS = 125;

/** Opacity of each of the nine cells at frame `frame` of an 8 fps clock. */
function signFrame(pattern: SignPattern, frame: number): number[] {
  return Array.from({ length: 9 }, (_, cell) => {
    if (!SHAPES[pattern].includes(cell)) return 0;
    if (pattern === "walk") {
      const route = ROUTES.walk;
      const head = Math.floor(frame / 2) % route.length;
      if (route[head] === cell) return 0.25;
      return route[(head + route.length - 1) % route.length] === cell ? 0.55 : 1;
    }
    if (pattern === "spin") {
      const behind = ((frame % 8) - ROUTES.spin.indexOf(cell) + 8) % 8;
      return [1, 0.72, 0.5, 0.36][behind] ?? 0.24;
    }
    if (pattern === "scan") return cell % 3 === Math.floor(frame / 2) % 4 ? 0.28 : 1;
    if (pattern === "stack") {
      const filled = Math.floor(frame / 4) % 4;
      return Math.floor(cell / 3) >= 2 - filled ? 1 : 0.2;
    }
    const beat = Math.floor(frame / 3) % 4;
    if (beat === 1) return cell === 4 ? 1 : 0.3;
    if (beat === 3) return cell === 4 ? 0.3 : 1;
    return 1;
  });
}

/** The still frame: the whole shape, with its last square a little softer. */
function signRest(pattern: SignPattern): number[] {
  const shape = SHAPES[pattern];
  return Array.from({ length: 9 }, (_, cell) => (shape.includes(cell) ? (cell === shape[shape.length - 1] ? 0.45 : 1) : 0));
}

function Sign({ pattern, color, running }: { pattern: SignPattern; color: string; running: boolean }) {
  const cells = useRef<(HTMLSpanElement | null)[]>([]);
  const kind: SignPattern = SHAPES[pattern] ? pattern : "blink";

  useEffect(() => {
    if (!running) return;
    const nodes = cells.current;
    const paint = (levels: number[]) => {
      levels.forEach((level, i) => {
        const node = nodes[i];
        if (node) node.style.opacity = String(level);
      });
    };
    let frame = 0;
    const timer = window.setInterval(() => paint(signFrame(kind, ++frame)), SIGN_MS);
    return () => {
      window.clearInterval(timer);
      paint(signRest(kind));
    };
  }, [kind, running]);

  return (
    <span className="relative grid grid-cols-[repeat(3,14px)] gap-2">
      {signRest(kind).map((level, i) => (
        <span
          key={i}
          ref={(node) => {
            cells.current[i] = node;
          }}
          className="size-3.5 rounded-[3px] transition-opacity duration-100 motion-reduce:transition-none"
          style={{ background: color, opacity: level }}
        />
      ))}
    </span>
  );
}

/* -------------------------------------------------------------------------- deck */

/** False while the element is scrolled away or the tab is hidden. */
function useSeen(ref: RefObject<HTMLElement | null>) {
  const [seen, setSeen] = useState(true);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let inView = true;
    const update = () => setSeen(inView && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      update();
    });
    observer.observe(element);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, [ref]);
  return seen;
}

/** Where a card stands, by its distance from the front: negative is to the left. */
function pose(offset: number) {
  if (offset === 0) return { x: "0%", y: "0%", rotate: 0, scale: 1, opacity: 1 };
  const side = Math.sign(offset);
  if (Math.abs(offset) > 1) return { x: `${side * 50}%`, y: side > 0 ? "11%" : "-6%", rotate: side * 11, scale: 0.8, opacity: 0 };
  return { x: `${side * 41}%`, y: side > 0 ? "8%" : "-6%", rotate: side * 8, scale: 0.9, opacity: 1 };
}

const WAIT_AFTER_HAND = 6000;

interface CardProps {
  agent: PaywallAgent;
  offset: number;
  position: number;
  total: number;
  flipped: boolean;
  open: boolean;
  openDelay: number;
  running: boolean;
  still: boolean;
  backId: string;
  onPick: () => void;
}

function AgentCard({ agent, offset, position, total, flipped, open, openDelay, running, still, backId, onPick }: CardProps) {
  const front = offset === 0;
  const hidden = Math.abs(offset) > 1;
  const face =
    "absolute inset-0 overflow-hidden rounded-[26px] border border-border/60 bg-popover p-1.5 text-popover-foreground shadow-[0_26px_44px_-22px_rgb(0_0_0/0.3),0_3px_10px_-4px_rgb(0_0_0/0.1)] [backface-visibility:hidden]";
  const glow = `radial-gradient(closest-side, color-mix(in oklab, ${agent.color} 40%, transparent), color-mix(in oklab, ${agent.color} 17%, transparent) 56%, transparent)`;

  return (
    <motion.div
      className={cn("relative [grid-area:1/1] h-[calc(var(--card)*1.35)] w-(--card)", front ? "z-30" : offset === -1 ? "z-20" : hidden ? "z-0" : "z-10", !front && !hidden && "cursor-pointer")}
      style={{ perspective: 900 }}
      initial={false}
      animate={pose(offset)}
      transition={
        still
          ? { duration: 0 }
          : hidden
            ? { default: { delay: duration.base, duration: 0 }, opacity: { duration: duration.base } }
            : spring.smooth
      }
      role="group"
      aria-roledescription="slide"
      aria-label={`${agent.name}, ${position} of ${total}`}
      aria-hidden={!front || undefined}
      onClick={front || hidden ? undefined : onPick}
    >
      <motion.div
        className="relative size-full [transform-style:preserve-3d]"
        initial={false}
        animate={{ rotateY: flipped ? 180 : 0 }}
        transition={still ? { duration: 0 } : { duration: duration.slow, ease: ease.inOut }}
      >
        <div className={cn(face, "flex flex-col")} aria-hidden={flipped || undefined}>
          <span className="relative grid min-h-0 flex-1 place-items-center overflow-hidden rounded-[20px] bg-muted" aria-hidden="true">
            <span className="absolute -inset-[7%]" style={{ background: glow }} />
            <Sign pattern={agent.pattern} color={agent.color} running={running} />
          </span>
          <span className="block px-2 pt-2.5 pb-2 text-center">
            <span className="block truncate text-[17px] leading-6 font-semibold tracking-tight">{agent.name}</span>
            <span className="line-clamp-2 min-h-9 text-[13px] leading-[18px] text-balance text-muted-foreground">{agent.description}</span>
          </span>
          <span className="absolute top-3.5 left-3.5 grid size-8 place-items-center rounded-full border border-border/50 bg-popover shadow-sm">
            <span className="sr-only">{open ? "Unlocked" : "Locked"}</span>
            <Lock
              aria-hidden="true"
              className={cn("col-start-1 row-start-1 size-3.5 transition-[opacity,transform] duration-300 motion-reduce:transition-none", open && "scale-50 -rotate-12 opacity-0")}
              style={{ transitionDelay: `${openDelay}ms` }}
              strokeWidth={2.25}
            />
            <LockOpen
              aria-hidden="true"
              className={cn("col-start-1 row-start-1 size-3.5 transition-[opacity,transform] duration-300 motion-reduce:transition-none", !open && "scale-50 rotate-12 opacity-0")}
              style={{ transitionDelay: `${openDelay}ms`, color: agent.color }}
              strokeWidth={2.5}
            />
          </span>
          <span
            aria-hidden="true"
            className={cn("pointer-events-none absolute inset-0 bg-popover transition-opacity duration-300 motion-reduce:transition-none", front || open ? "opacity-0" : "opacity-45")}
          />
        </div>

        {agent.abilities?.length ? (
          <div id={backId} className={cn(face, "flex flex-col justify-center px-4 [transform:rotateY(180deg)]")} aria-hidden={!flipped || undefined}>
            <span aria-hidden="true" className="pointer-events-none absolute -inset-x-1/4 -top-1/3 h-2/3" style={{ background: glow }} />
            <p className="relative text-[17px] font-semibold tracking-tight">{agent.name}</p>
            <p className="relative mt-0.5 border-b border-border pb-3 text-xs leading-4 text-muted-foreground">{agent.description}</p>
            <ul className="relative mt-3 space-y-2.5">
              {agent.abilities.slice(0, 3).map((ability) => (
                <li key={ability} className="flex gap-2.5 text-[13px] leading-[18px]">
                  <span aria-hidden="true" className="mt-1 size-2 shrink-0 rounded-[2px]" style={{ background: agent.color }} />
                  {ability}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </motion.div>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- paywall */

type Status = "idle" | "starting" | "started" | "error";

const focusRing = "focus-visible:ring-2 focus-visible:ring-ring";

export function AgentDeckPaywall({
  agents = AGENTS,
  index,
  onIndexChange,
  interval = 3000,
  title = "Bring in\nthe whole team",
  description = "Each agent has one job and gets on with it while you do yours.",
  plans = PLANS,
  planId,
  onPlanChange,
  onStart = () => Promise.resolve(),
  onSkip,
  terms = "3 days free, then $9.99 a month until you cancel. Cancel any time in Settings. Sample data.",
  links = LINKS,
  className,
}: AgentDeckPaywallProps) {
  const reduce = useReducedMotion() ?? false;
  const id = useId();
  const total = agents.length;

  const [internalIndex, setInternalIndex] = useState(0);
  const wanted = index ?? internalIndex;
  const front = total && Number.isFinite(wanted) ? ((Math.trunc(wanted) % total) + total) % total : 0;
  const agent: PaywallAgent | undefined = agents[front];

  const [internalPlan, setInternalPlan] = useState<string>();
  const plan: Plan | undefined = plans.find((item) => item.id === (planId ?? internalPlan)) ?? plans[0];
  const price = useBilling().priceFor;
  const shown = plan ? price(plan) : null;

  const [status, setStatus] = useState<Status>("idle");
  const [turn, setTurn] = useState({ count: 0, byHand: false });
  const [flip, setFlip] = useState({ front, on: false });
  // A new front card always shows its face, however it got there.
  if (flip.front !== front) setFlip({ front, on: false });
  const flipped = flip.on && flip.front === front && Boolean(agent?.abilities?.length);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [said, setSaid] = useState("");

  const deckRef = useRef<HTMLDivElement>(null);
  const fanRef = useRef<HTMLDivElement>(null);
  const panned = useRef(false);
  const busy = useRef(false);
  const alive = useRef(true);
  const seen = useSeen(deckRef);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const go = (next: number, byHand: boolean) => {
    if (total < 2) return;
    const to = ((next % total) + total) % total;
    setTurn((current) => ({ count: current.count + 1, byHand }));
    if (index === undefined) setInternalIndex(to);
    onIndexChange?.(to);
    if (byHand) setSaid(`${agents[to].name}, ${to + 1} of ${total}. ${agents[to].description}`);
  };

  const goRef = useRef(go);
  useEffect(() => {
    goRef.current = go;
  });

  const playing = seen && interval > 0 && total > 1 && !hovered && !focused && !flipped && (status === "idle" || status === "error");
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => goRef.current(front + 1, false), turn.byHand ? WAIT_AFTER_HAND : interval);
    return () => window.clearTimeout(timer);
  }, [playing, front, turn, interval]);

  // With reduced motion the cards jump to their places, so the fan fades in instead.
  const lastFront = useRef(front);
  useEffect(() => {
    if (lastFront.current === front) return;
    lastFront.current = front;
    if (!reduce || !fanRef.current) return;
    const fade = animate(fanRef.current, { opacity: [0.2, 1] }, { duration: duration.slow });
    return () => fade.complete();
  }, [front, reduce]);

  const dragX = useMotionValue(0);
  const nudge = useTransform(dragX, (value) => Math.max(-70, Math.min(70, value * 0.45)));
  const tilt = useTransform(nudge, (value) => value * 0.05);

  const onPanEnd = (_: PointerEvent, info: PanInfo) => {
    const far = Math.abs(info.offset.x) > 40 || Math.abs(info.velocity.x) > 420;
    if (far && info.offset.x !== 0) go(front + (info.offset.x < 0 ? 1 : -1), true);
    if (reduce) dragX.set(0);
    else animate(dragX, 0, spring.smooth);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    go(front + (event.key === "ArrowRight" ? 1 : -1), true);
  };

  const onBlur = (event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
  };

  const start = async () => {
    if (busy.current || status === "started") return;
    busy.current = true;
    setStatus("starting");
    setFlip({ front, on: false });
    let result: Status = "started";
    try {
      await onStart();
    } catch {
      result = "error";
    }
    busy.current = false;
    if (alive.current) setStatus(result);
  };

  const choose = (next: string) => {
    if (next === plan?.id) return;
    if (planId === undefined) setInternalPlan(next);
    if (status === "error") setStatus("idle");
    onPlanChange?.(next);
  };

  const onPlanKey = (event: KeyboardEvent<HTMLButtonElement>, at: number) => {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (at + step + plans.length) % plans.length;
    choose(plans[next].id);
    const radios = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]');
    radios?.[next]?.focus();
  };

  const planRow = `${id}-plan`;
  const termsRow = `${id}-terms`;
  const backId = `${id}-back`;
  const started = status === "started";
  const buttonClass = cn(
    "flex h-12 w-full items-center justify-center gap-2 rounded-full bg-foreground px-5 text-[15px] font-semibold text-background transition-[transform,opacity] duration-150 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    focusRing,
  );

  return (
    <div className={cn("@container w-full", className)}>
      <div className="relative mx-auto w-full max-w-[390px] overflow-hidden rounded-[34px] border border-border bg-background text-foreground @[46rem]:max-w-[880px]">
        <div className="relative z-10 flex h-14 items-center justify-end px-4 pt-1">
          <button
            type="button"
            onClick={() => onSkip?.()}
            className={cn("h-11 min-w-14 cursor-pointer rounded-full px-3 text-sm font-medium text-muted-foreground hover:text-foreground", focusRing)}
          >
            {started ? "Done" : "Skip"}
          </button>
        </div>

        <div className="grid @[46rem]:grid-cols-[1.05fr_1fr] @[46rem]:items-center @[46rem]:gap-2 @[46rem]:pb-10">
          <section
            aria-roledescription="carousel"
            aria-label="Your agents"
            className="@container min-w-0"
            onKeyDown={onKeyDown}
            onFocus={(event) => {
              if (event.target.matches(":focus-visible")) setFocused(true);
            }}
            onBlur={onBlur}
          >
            <motion.div
              ref={deckRef}
              className="relative touch-pan-y select-none [--card:min(202px,52cqw)] @[26rem]:[--card:232px]"
              onPointerEnter={(event) => {
                if (event.pointerType === "mouse") setHovered(true);
              }}
              onPointerLeave={() => setHovered(false)}
              onPointerDownCapture={() => {
                panned.current = false;
              }}
              onPanStart={() => {
                panned.current = true;
              }}
              onPan={(_, info) => dragX.set(info.offset.x)}
              onPanEnd={onPanEnd}
            >
              {/* The glows of every agent run together once the trial has started. */}
              <div
                aria-hidden="true"
                className={cn("pointer-events-none absolute inset-0 transition-opacity duration-700 motion-reduce:transition-none", started ? "opacity-100 delay-500" : "opacity-0")}
              >
                {agents.slice(0, 5).map((item, i) => (
                  <span
                    key={item.id}
                    className="absolute -top-[4%] h-[108%] w-[64%]"
                    style={{ left: `${Math.round(((i + 0.5) / Math.min(total, 5)) * 60 - 12)}%`, background: `radial-gradient(closest-side, color-mix(in oklab, ${item.color} 48%, transparent), transparent)` }}
                  />
                ))}
              </div>

              <div ref={fanRef}>
                <motion.div
                  className="relative grid h-[calc(var(--card)*1.72)] place-items-center"
                  style={{ x: nudge, rotate: tilt }}
                >
                  {agents.map((item, i) => {
                    const after = (((i - front) % total) + total) % total;
                    const offset = after <= Math.floor(total / 2) ? after : after - total;
                    return (
                      <AgentCard
                        key={item.id}
                        agent={item}
                        offset={offset}
                        position={i + 1}
                        total={total}
                        flipped={offset === 0 && flipped}
                        open={started}
                        openDelay={started ? after * 220 : 0}
                        running={offset === 0 && seen && !reduce && !flipped}
                        still={reduce}
                        backId={`${backId}-${item.id}`}
                        onPick={() => {
                          if (!panned.current) go(i, true);
                        }}
                      />
                    );
                  })}
                </motion.div>
              </div>

              {agent ? (
                // One button that stays put over the front card, so focus survives every turn.
                <button
                  type="button"
                  className={cn(
                    "absolute top-1/2 left-1/2 z-40 h-[calc(var(--card)*1.35)] w-(--card) -translate-x-1/2 -translate-y-1/2 rounded-[26px] focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                    focusRing,
                    agent.abilities?.length ? "cursor-pointer" : "cursor-grab",
                  )}
                  aria-label={agent.abilities?.length ? `What ${agent.name} does` : `${agent.name}. Use the arrow keys to see the others`}
                  aria-expanded={agent.abilities?.length ? flipped : undefined}
                  aria-controls={agent.abilities?.length ? `${backId}-${agent.id}` : undefined}
                  onClick={(event) => {
                    // detail is 0 for Enter and Space, which no earlier swipe may swallow.
                    const swiped = event.detail > 0 && panned.current;
                    if (!swiped && agent.abilities?.length) setFlip({ front, on: !flipped });
                  }}
                />
              ) : null}
            </motion.div>
            <p className="sr-only" aria-live="polite">
              {said}
            </p>
          </section>

          <div className="flex min-w-0 flex-col px-5 pb-3 text-center @[46rem]:pr-10 @[46rem]:pb-0 @[46rem]:pl-2">
            <p className="flex items-center justify-center gap-2 text-[13px] font-semibold">
              {plan ? <span className="rounded-full bg-primary px-2.5 py-0.5 text-xs text-primary-foreground">{plan.badge ?? plan.name}</span> : null}
              {total} {total === 1 ? "agent" : "agents"}
            </p>
            <h2 className="mt-2.5 text-[26px] leading-[1.12] font-semibold tracking-[-0.025em] text-balance whitespace-pre-line">{title}</h2>
            <p className="mx-auto mt-2 max-w-[34ch] text-[13px] leading-5 text-balance text-muted-foreground">{description}</p>

            {plan ? (
              <div className="mt-4 rounded-2xl bg-muted p-1 text-left">
                {plans.length > 1 ? (
                  <div role="radiogroup" aria-label="Plan" className="grid auto-cols-fr grid-flow-col gap-1">
                    {plans.map((item, i) => (
                      <button
                        key={item.id}
                        type="button"
                        role="radio"
                        aria-checked={item.id === plan.id}
                        tabIndex={item.id === plan.id ? 0 : -1}
                        onClick={() => choose(item.id)}
                        onKeyDown={(event) => onPlanKey(event, i)}
                        className={cn(
                          "h-11 min-w-0 cursor-pointer truncate rounded-xl px-3 text-[13px] font-medium",
                          focusRing,
                          item.id === plan.id ? "bg-background text-foreground shadow-sm" : "text-foreground/70 hover:text-foreground",
                        )}
                      >
                        {item.name}
                      </button>
                    ))}
                  </div>
                ) : null}
                <div id={planRow} className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2">
                  <p className="min-w-0">
                    <span className="block text-sm font-semibold">{plan.name}</span>
                    {plan.description ? <span className="block text-xs text-muted-foreground">{plan.description}</span> : null}
                  </p>
                  <p className="flex items-baseline gap-1 whitespace-nowrap">
                    {shown ? (
                      <span className="text-lg font-semibold tracking-tight">
                        {shown.symbolFirst ? shown.symbol : null}
                        <RollingDigits {...shown.rolling} animateOnMount={false} />
                        {shown.symbolFirst ? null : ` ${shown.symbol}`}
                      </span>
                    ) : (
                      <span className="text-sm font-semibold">{plan.customPrice}</span>
                    )}
                    {shown && plan.price?.period ? <span className="text-xs text-muted-foreground">{plan.price.period}</span> : null}
                  </p>
                </div>
              </div>
            ) : null}

            <p id={termsRow} className="mx-auto mt-3 max-w-[44ch] text-xs leading-[18px] text-balance text-muted-foreground">
              {terms}
            </p>

            <div className="mt-3">
              {plan?.cta.href ? (
                <a href={plan.cta.href} aria-describedby={`${planRow} ${termsRow}`} className={cn(buttonClass, "active:scale-[0.98]")}>
                  {plan.cta.label}
                </a>
              ) : (
                <button
                  type="button"
                  onClick={start}
                  aria-disabled={status === "starting" || started || undefined}
                  aria-describedby={plan ? `${planRow} ${termsRow}` : termsRow}
                  className={cn(buttonClass, status === "starting" || started ? "cursor-default" : "cursor-pointer active:scale-[0.98]", status === "starting" && "opacity-80")}
                >
                  {status === "starting" ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" /> : null}
                  {started ? <Check aria-hidden="true" className="size-4" strokeWidth={3} /> : null}
                  {status === "starting" ? "Starting…" : started ? "Trial started" : status === "error" ? "Try again" : (plan?.cta.label ?? "Start free trial")}
                </button>
              )}
            </div>
            <p role="status" className={cn("text-xs leading-[18px] font-medium text-destructive-text", status === "error" && "pt-2")}>
              {status === "error" ? "The trial didn’t start. Check your connection and try again." : ""}
              {started ? <span className="sr-only">Trial started. Every agent is unlocked.</span> : null}
            </p>

            {links.length ? (
              <ul className="mt-1 flex flex-wrap justify-center gap-x-2">
                {links.map((link) => {
                  const look = cn("inline-flex h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg px-2.5 text-xs text-muted-foreground hover:text-foreground", focusRing);
                  return (
                    <li key={link.label}>
                      {link.href ? (
                        <a href={link.href} onClick={link.onSelect} className={look}>
                          {link.label}
                        </a>
                      ) : (
                        <button type="button" onClick={link.onSelect} className={look}>
                          {link.label}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
