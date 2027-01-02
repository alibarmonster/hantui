"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { useInView, useReducedMotion } from "motion/react";
import { ArrowRight } from "lucide-react";
import { RollingDigits } from "@/components/ui/rolling-digits/rolling-digits";
import { duration } from "@/lib/motion";
import { BillingToggle } from "@/lib/pricing/billing-toggle";
import type { Billing, Plan } from "@/lib/pricing/types";
import { hasBillingPrices, planAmount, useBilling, type PlanPrice } from "@/lib/pricing/use-billing";
import { cn } from "@/lib/utils";

export interface CapacityPlan extends Plan {
  /** How many units the plan covers. Use Infinity for no limit. */
  capacity: number;
}

export interface DotCapacityPlansProps {
  /** The plans, smallest first. A plan with `tone: "ink"` is the dark card; otherwise the middle one of three or more. */
  plans?: readonly CapacityPlan[];
  /** What is counted, in the plural. One trailing "s" is dropped for a count of 1. @default "looms" */
  unit?: string;
  /** Dots per row of each grid. @default 24 */
  columns?: number;
  /** Rows of each grid. @default 7 */
  rows?: number;
  /** Controlled number of units the reader runs. */
  need?: number;
  /** Starting number when uncontrolled. @default 12, or 0 without the slider */
  defaultNeed?: number;
  /** Called when the slider moves. */
  onNeedChange?: (need: number) => void;
  /** Show the slider above the cards. @default true */
  showSlider?: boolean;
  /** Billing period to price the plans in. Without it, plans with a price per period get a monthly/yearly toggle. */
  billing?: Billing;
  /** Color of your dots, the rings and the picked button, as any CSS color. White text sits on it, so keep it dark enough for 4.5:1. @default "#2757e6" */
  accent?: string;
  /** Extra classes for the outer element. */
  className?: string;
}

const PLANS: readonly CapacityPlan[] = [
  {
    id: "bench",
    name: "Bench",
    capacity: 5,
    price: { amount: 0, currency: "USD", period: "always" },
    features: ["Forty patterns to start from", "A note when a thread snaps", "Last week, loom by loom"],
    cta: { label: "Start on the bench", href: "#bench" },
  },
  {
    id: "floor",
    name: "Floor",
    capacity: 40,
    price: { amount: { monthly: 12, yearly: 10 }, currency: "USD", period: "per loom, a month" },
    features: ["All of Bench", "Notes that pass between shifts", "Every season since you joined"],
    cta: { label: "Try a fortnight on Floor", href: "#floor" },
  },
  {
    id: "mill",
    name: "Mill",
    capacity: 400,
    customPrice: "Ask us",
    features: ["All of Floor", "Kept in your own building", "Keys for every foreman"],
    cta: { label: "Come and see it run", href: "#mill" },
  },
];

const PITCH = 10;
const DOT = 3.7;
/** A ring's stroke sits half outside it, so its radius is smaller. */
const RING = 3;
/** Milliseconds between two dots as the grids fill. */
const FILL = 6;
const RIPPLE_SECONDS = 0.8;

const LAYOUTS = [
  { grid: "mx-auto max-w-sm", sticky: "mx-auto max-w-sm" },
  { grid: "@[34rem]/plans:grid-cols-2", sticky: "@[34rem]/plans:static @[34rem]/plans:bg-transparent" },
  { grid: "@max-[42rem]/plans:mx-auto @max-[42rem]/plans:max-w-sm @[42rem]/plans:grid-cols-3", sticky: "@[42rem]/plans:static @[42rem]/plans:bg-transparent" },
  { grid: "@[34rem]/plans:grid-cols-2 @[60rem]/plans:grid-cols-4", sticky: "@[34rem]/plans:static @[34rem]/plans:bg-transparent" },
];

type DotState = "off" | "spare" | "yours" | "over";

const whole = (value: number, fallback: number) => (Number.isFinite(value) ? Math.max(0, Math.round(value)) : fallback);
const format = (value: number) => value.toLocaleString("en-US");
const unitFor = (count: number, unit: string) => (count === 1 ? unit.replace(/s$/, "") : unit);

/** How many units one dot stands for, so that `count` units fit in the grid: 1, 5, 10, 50, 100, 500 and so on. */
function perDot(count: number, total: number) {
  for (let power = 1; power < 1e15; power *= 10) {
    for (const step of [power, power * 5]) if (Math.ceil(count / step) <= total) return step;
  }
  return 1e15;
}

/** The slider's stops: fine for small numbers, wider as they grow, with every plan's limit and the first number past it. */
function stopsFor(limits: readonly number[], need: number) {
  const largest = Math.max(0, ...limits);
  const power = 10 ** Math.floor(Math.log10(Math.max(1, largest)));
  const round = ([1, 2, 5, 10].find((step) => step * power >= largest * 1.2) ?? 10) * power;
  const top = Math.max(need, largest > 0 ? round : 100);
  const stops = new Set<number>([0, top, need]);
  for (let value = 0; value < top && stops.size < 400; ) {
    stops.add(value);
    const rough = Math.max(1, value / 10);
    const scale = 10 ** Math.floor(Math.log10(rough));
    const step = (rough >= 5 * scale ? 5 : rough >= 2 * scale ? 2 : 1) * scale;
    value = (Math.floor(value / step) + 1) * step;
  }
  for (const limit of limits) {
    stops.add(limit);
    if (limit < top) stops.add(limit + 1);
  }
  return [...stops].sort((a, b) => a - b);
}

/** Which dot shows what, for one plan. */
function dotStates(capacity: number, need: number, total: number, scale: number): DotState[] {
  const covered = Number.isFinite(capacity) ? Math.min(total, Math.ceil(capacity / scale)) : total;
  const over = need > capacity;
  // Being over shows at least one ring, even when rounding or a full grid would hide it.
  const end = over ? Math.min(total, Math.max(Math.ceil(need / scale), covered + 1)) : 0;
  const yours = Math.min(Math.ceil(need / scale), covered, over && covered === total ? total - 1 : total);
  return Array.from({ length: total }, (_, i) => {
    if (i < yours) return "yours";
    if (over && covered === total && i === total - 1) return "over";
    if (i < covered) return "spare";
    return i < end ? "over" : "off";
  });
}

interface GridProps {
  /** What each dot shows, in reading order. */
  states: readonly DotState[];
  /** Dots per row. */
  columns: number;
  /** Rows of dots. */
  rows: number;
  /** Milliseconds this grid waits, so it fills after the cards before it. */
  before: number;
  /** Fill as one slanted wave instead of dot by dot. */
  wave: boolean;
  /** Where the first fill stands. */
  phase: "hidden" | "filling" | "done";
  /** The grid in words. */
  label: string;
}

/** One grid of dots. The pale dots are a single path; the others are circles that grow in. */
function Grid({ states, columns, rows, before, wave, phase, label }: GridProps) {
  let pale = "";
  for (let i = 0; i < states.length; i++) {
    const x = (i % columns) * PITCH + PITCH / 2;
    const y = Math.floor(i / columns) * PITCH + PITCH / 2;
    pale += `M${x - 1.3} ${y}a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0-2.6 0`;
  }
  return (
    <svg viewBox={`0 0 ${columns * PITCH} ${rows * PITCH}`} role="img" aria-label={label} data-phase={phase} className="block w-full overflow-visible">
      <path d={pale} className="fill-current opacity-25" />
      {states.map((state, i) => {
        const x = i % columns;
        const y = Math.floor(i / columns);
        const delay = phase === "done" ? 0 : before + (wave ? x * 16 + y * 28 : i * FILL);
        return (
          <circle
            key={i}
            cx={x * PITCH + PITCH / 2}
            cy={y * PITCH + PITCH / 2}
            r={state === "over" ? RING : DOT}
            strokeWidth={1.4}
            style={{ transitionDelay: `${Math.round(delay)}ms`, transitionDuration: `${duration.base}s` }}
            className={cn(
              "[transform-box:fill-box] [transform-origin:center] transition-[transform,opacity] ease-out motion-reduce:transition-none",
              "motion-safe:[[data-phase=hidden]_&]:[transform:scale(0)]",
              state === "off" && "[transform:scale(0)] opacity-0",
              state === "spare" && "fill-(--plan-spare)",
              state === "yours" && "fill-(--plan-mark)",
              state === "over" && "fill-transparent stroke-(--plan-mark)",
            )}
          />
        );
      })}
    </svg>
  );
}

interface Ripple {
  svg: SVGSVGElement;
  x: number;
  y: number;
  start: number;
}

/** A wave through the dots from where the pointer came in. One frame loop for all cards; no re-renders. */
function useRipple(columns: number) {
  const reduceMotion = useReducedMotion();
  const ripples = useRef(new Map<SVGSVGElement, Ripple>());
  const frame = useRef(0);

  useEffect(() => {
    const running = ripples.current;
    return () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      running.clear();
    };
  }, []);

  function tick(now: number) {
    for (const [svg, ripple] of ripples.current) {
      const age = (now - ripple.start) / 1000;
      const done = age >= RIPPLE_SECONDS;
      svg.querySelectorAll("circle").forEach((circle, i) => {
        const distance = Math.hypot((i % columns) * PITCH + PITCH / 2 - ripple.x, Math.floor(i / columns) * PITCH + PITCH / 2 - ripple.y);
        const lift = done ? 0 : 0.42 * (1 - age / RIPPLE_SECONDS) * Math.exp(-(((distance - age * 420) / 18) ** 2));
        circle.style.scale = lift > 0.01 ? String(Math.round((1 + lift) * 100) / 100) : "";
      });
      if (done) ripples.current.delete(svg);
    }
    frame.current = ripples.current.size ? requestAnimationFrame(tick) : 0;
  }

  return function start(event: PointerEvent<HTMLElement>) {
    if (reduceMotion) return;
    const svg = event.currentTarget.querySelector("svg");
    const rect = svg?.getBoundingClientRect();
    if (!svg || !rect?.width || ripples.current.has(svg)) return;
    const unit = svg.viewBox.baseVal.width / rect.width;
    ripples.current.set(svg, { svg, x: (event.clientX - rect.left) * unit, y: (event.clientY - rect.top) * unit, start: performance.now() });
    if (!frame.current) frame.current = requestAnimationFrame(tick);
  };
}

interface PriceLineProps {
  /** The plan being priced. */
  plan: CapacityPlan;
  /** Its price for the billing period, or null for a custom price. */
  price: PlanPrice | null;
  /** Roll the digits, for plans whose price changes with the billing period. */
  rolling: boolean;
}

function PriceLine({ plan, price, rolling }: PriceLineProps) {
  const figure = "font-serif text-[clamp(2rem,15cqw,2.75rem)] leading-none tracking-[-0.02em] lining-nums";
  return (
    <p className="mt-3 flex min-h-11 flex-wrap items-baseline gap-x-2 gap-y-1">
      {price ? (
        <span className={figure}>
          {price.symbolFirst ? price.symbol : null}
          {rolling ? <RollingDigits {...price.rolling} animateOnMount={false} className="lining-nums" /> : price.digits}
          {price.symbolFirst ? null : ` ${price.symbol}`}
        </span>
      ) : (
        <span className={figure}>{plan.customPrice ?? "Custom"}</span>
      )}
      {price && plan.price?.period ? <span className="text-xs opacity-75">{plan.price.period}</span> : null}
      {plan.priceNote ? <span className="w-full text-xs opacity-75">{plan.priceNote}</span> : null}
    </p>
  );
}

/** A price table where every plan shows its limit as dots, and one slider picks the plan. */
export function DotCapacityPlans({
  plans = PLANS,
  unit = "looms",
  columns = 24,
  rows = 7,
  need,
  defaultNeed,
  onNeedChange,
  showSlider = true,
  billing,
  accent = "#2757e6",
  className,
}: DotCapacityPlansProps) {
  const id = useId();
  const stage = useRef<HTMLDivElement>(null);
  const inView = useInView(stage, { once: true, amount: 0.2 });
  const { billing: period, setBilling, priceFor } = useBilling({ billing });
  const across = Math.min(48, Math.max(1, whole(columns, 24)));
  const startRipple = useRipple(across);

  const [internal, setInternal] = useState(defaultNeed ?? (showSlider ? 12 : 0));
  const [touched, setTouched] = useState(false);
  const [filled, setFilled] = useState(false);
  const [spoken, setSpoken] = useState("");
  const [counting, setCounting] = useState<{ id: string; by: "hover" | "focus" | "press" } | null>(null);

  const down = Math.min(16, Math.max(1, whole(rows, 7)));
  const total = across * down;
  const wanted = whole(need ?? internal, 0);
  const limits = plans.map((plan) => (plan.capacity === Infinity ? Infinity : whole(plan.capacity, 0)));
  const stops = stopsFor(limits.filter(Number.isFinite), wanted);
  const top = stops[stops.length - 1];

  // The cheapest plan that fits; a plan without a public price counts as the dearest.
  const cost = (plan: CapacityPlan) => planAmount(plan, period) ?? Number.MAX_VALUE;
  const picked =
    wanted > 0
      ? (plans
          .map((plan, i) => ({ plan, limit: limits[i] }))
          .filter((item) => item.limit >= wanted)
          .sort((a, b) => cost(a.plan) - cost(b.plan) || a.limit - b.limit)[0]?.plan ?? null)
      : null;
  const darkId = plans.find((plan) => plan.tone === "ink")?.id ?? (plans.length >= 3 && !plans.some((plan) => plan.tone) ? plans[Math.floor((plans.length - 1) / 2)].id : null);

  const message = wanted === 0 ? "" : picked ? `${picked.name} fits ${format(wanted)} ${unitFor(wanted, unit)}.` : `No plan here covers ${format(wanted)} ${unitFor(wanted, unit)}.`;
  const grids = plans.map((plan, i) => {
    const limit = limits[i];
    // The grid has to hold both the plan's limit and your number, so one dot may stand for more.
    const scale = perDot(Number.isFinite(limit) ? Math.max(limit, wanted) : top, total);
    return { scale, limit, states: dotStates(limit, wanted, total, scale) };
  });
  // When each card starts filling: after the dots of the cards before it.
  const starts = grids.map((_, i) => grids.slice(0, i).reduce((sum, grid) => sum + grid.states.filter((state) => state !== "off").length * FILL, 0));

  const shown = inView || touched;
  const phase = !shown ? "hidden" : filled || touched ? "done" : "filling";
  const fillTime = (starts.at(-1) ?? 0) + Math.max(total * FILL, across * 16 + down * 28) + duration.base * 1000;

  useEffect(() => {
    if (!inView) return;
    const timer = window.setTimeout(() => setFilled(true), fillTime);
    return () => window.clearTimeout(timer);
  }, [inView, fillTime]);

  // Name the plan once the slider stops.
  useEffect(() => {
    if (!touched) return;
    const timer = window.setTimeout(() => setSpoken(message), 600);
    return () => window.clearTimeout(timer);
  }, [message, touched]);

  const layout = LAYOUTS[Math.min(4, Math.max(1, plans.length)) - 1];
  const toggle = billing === undefined && plans.some(hasBillingPrices);

  return (
    <div className={cn("@container/plans w-full", className)} style={{ "--plan-accent": accent } as CSSProperties}>
      {showSlider || toggle ? (
        <div className={cn("sticky top-0 z-10 flex flex-wrap items-end justify-between gap-x-8 gap-y-3 bg-background py-3 text-foreground", layout.sticky)}>
          {showSlider ? (
            <div className="min-w-0 flex-1 basis-64">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <label htmlFor={id} className="text-sm">
                  How many {unit} do you run?
                </label>
                <span aria-hidden="true" className="font-serif text-2xl leading-none lining-nums tabular-nums">
                  {format(wanted)}
                </span>
              </div>
              <input
                id={id}
                type="range"
                min={0}
                max={stops.length - 1}
                step={1}
                value={stops.indexOf(wanted)}
                aria-valuetext={`${format(wanted)} ${unitFor(wanted, unit)}`}
                onChange={(event) => {
                  const next = stops[Number(event.target.value)] ?? 0;
                  setTouched(true);
                  if (need === undefined) setInternal(next);
                  if (next !== wanted) onNeedChange?.(next);
                }}
                className="h-11 w-full cursor-pointer rounded-sm accent-(--plan-accent) focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
          ) : null}
          {toggle ? <BillingToggle value={period} onValueChange={setBilling} className="mb-1.5" /> : null}
        </div>
      ) : null}

      {wanted > 0 && !picked && plans.length > 0 ? <p className="mt-1 text-sm text-foreground">{message}</p> : null}

      <div ref={stage} className={cn("mt-4 grid grid-cols-1 gap-4 pt-2", layout.grid)}>
        {plans.map((plan, index) => {
          const { scale, limit, states } = grids[index];
          const dark = plan.id === darkId;
          const best = plan.id === picked?.id;
          const short = wanted > limit ? wanted - limit : 0;
          const limitText = Number.isFinite(limit) ? `Up to ${format(limit)} ${unitFor(limit, unit)}` : `Unlimited ${unit}`;
          const scaleText = scale > 1 ? `1 dot = ${format(scale)} ${unit}` : "";
          const label = [
            `${states.filter((state) => state === "spare" || state === "yours").length} of ${total} dots: ${limitText.charAt(0).toLowerCase()}${limitText.slice(1)}`,
            scale > 1 ? `, ${format(scale)} ${unit} per dot` : "",
            wanted > 0 ? `. You run ${format(wanted)}${short ? `, ${format(short)} more than this plan covers` : ""}.` : "",
          ].join("");
          const numbers = counting?.id === plan.id;
          return (
            <div
              key={plan.id}
              onPointerEnter={startRipple}
              // The dark card swaps the page's two colors, so it stands out on both themes.
              style={
                {
                  // Mixed toward the card's text color, so the dots stay clear on a dark ground.
                  "--plan-mark": dark ? "color-mix(in oklab, var(--plan-accent) 66%, var(--background))" : "color-mix(in oklab, var(--plan-accent) 82%, var(--foreground))",
                  "--plan-spare": dark && wanted === 0 ? "var(--plan-mark)" : "currentColor",
                  "--plan-ground": dark ? "var(--foreground)" : "var(--card)",
                } as CSSProperties
              }
              className={cn(
                "@container/plan flex min-w-0 flex-col rounded-xl border p-5 transition-[translate,scale] duration-300 ease-out motion-reduce:transition-none",
                dark ? "border-foreground bg-foreground text-background" : "border-border bg-card text-card-foreground",
                best && "-translate-y-2 shadow-[0_22px_40px_-22px_rgb(0_0_0/0.45)]",
                !best && short > 0 && "scale-[0.97]",
              )}
            >
              <div className="flex min-h-6 items-center justify-between gap-2">
                <h3 className="min-w-0 truncate text-base font-medium">{plan.name}</h3>
                {best ? (
                  <span className="shrink-0 rounded-full bg-(--plan-accent) px-2.5 py-0.5 text-xs font-medium text-white">Fits you</span>
                ) : short ? (
                  <span className="shrink-0 rounded-full border border-dashed border-current/50 px-2.5 py-0.5 text-xs">{format(short)} short</span>
                ) : plan.badge ? (
                  <span className="shrink-0 rounded-full border border-current/30 px-2.5 py-0.5 text-xs">{plan.badge}</span>
                ) : null}
              </div>
              {plan.description ? <p className="mt-1 text-sm opacity-80">{plan.description}</p> : null}

              <div className="relative mt-4">
                <div className={cn("origin-left transition-transform duration-200 motion-reduce:transition-none", numbers && "scale-[0.86]")}>
                  <Grid states={states} columns={across} rows={down} before={starts[index]} wave={plans.length > 1 && index === plans.length - 1} phase={phase} label={label} />
                </div>
                {numbers ? (
                  <div aria-hidden="true" className="absolute inset-x-0 inset-y-[7%] grid justify-items-end text-[min(10px,3.8cqw)] leading-none tabular-nums" style={{ gridTemplateRows: `repeat(${down}, minmax(0, 1fr))` }}>
                    {Array.from({ length: down }, (_, row) => (
                      <span key={row} className="self-center">
                        {format((row + 1) * across * scale)}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
              <button
                type="button"
                aria-pressed={numbers}
                aria-label={`${limitText}${scaleText ? `, ${scaleText}` : ""}. Show the count on each row`}
                onPointerEnter={(event) => {
                  if (event.pointerType !== "touch") setCounting({ id: plan.id, by: "hover" });
                }}
                onPointerLeave={() => setCounting((now) => (now?.id === plan.id && now.by === "hover" ? null : now))}
                onFocus={(event) => {
                  if (event.currentTarget.matches(":focus-visible")) setCounting({ id: plan.id, by: "focus" });
                }}
                onBlur={() => setCounting((now) => (now?.id === plan.id ? null : now))}
                onClick={() => setCounting((now) => (now?.id === plan.id && now.by === "press" ? null : { id: plan.id, by: "press" }))}
                className="mt-1 flex min-h-11 w-full cursor-help flex-wrap items-center gap-x-2 rounded-sm text-left text-xs focus-visible:ring-2 focus-visible:ring-current"
              >
                <span className="underline decoration-current/40 decoration-dotted underline-offset-4">{limitText}</span>
                {scaleText ? <span className="opacity-75">· {scaleText}</span> : null}
              </button>

              <PriceLine plan={plan} price={priceFor(plan)} rolling={hasBillingPrices(plan)} />
              <hr className="my-4 border-current/20" />
              <ul className="mb-6 space-y-2 text-sm">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-baseline gap-2.5">
                    <span aria-hidden="true" className="size-1.5 shrink-0 -translate-y-px rounded-full bg-(--plan-mark)" />
                    {feature}
                  </li>
                ))}
              </ul>

              {/* With nothing marked, the dark card's button carries the accent. */}
              <PlanButton plan={plan} filled={best || (wanted === 0 && dark)} />
            </div>
          );
        })}
      </div>

      <span role="status" className="sr-only">
        {spoken}
      </span>
    </div>
  );
}

interface PlanButtonProps {
  /** The plan whose call to action this is. */
  plan: CapacityPlan;
  /** Fill it with the accent color. */
  filled: boolean;
}

function PlanButton({ plan, filled }: PlanButtonProps) {
  const className = cn(
    "mt-auto flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-md border px-4 py-2 text-sm font-medium transition-transform active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-(--plan-mark) focus-visible:ring-offset-2 focus-visible:ring-offset-(--plan-ground) motion-reduce:transition-none",
    filled ? "border-(--plan-accent) bg-(--plan-accent) text-white" : "border-current/40 hover:border-current",
  );
  const body = (
    <>
      <span>{plan.cta.label}</span>
      <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
    </>
  );
  return plan.cta.href ? (
    <a href={plan.cta.href} data-plan={plan.id} className={className}>
      {body}
    </a>
  ) : (
    <button type="button" data-plan={plan.id} className={className}>
      {body}
    </button>
  );
}
