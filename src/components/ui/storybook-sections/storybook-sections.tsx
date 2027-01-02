"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import {
  motion,
  MotionConfig,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
} from "motion/react";
import { ArrowLeft, ArrowRight, Check, Leaf } from "lucide-react";
import { MEADOW_SCENES, type MeadowSceneId } from "@/lib/meadow";
import { BillingToggle } from "@/lib/pricing/billing-toggle";
import type { Billing, Plan } from "@/lib/pricing/types";
import { hasBillingPrices, useBilling } from "@/lib/pricing/use-billing";
import { Onlooker, PlaneArt, SceneEvent } from "@/lib/storybook/drawings";
import { cn } from "@/lib/utils";

/* ---------------------------------------------------------------------------- shared painted scene */

interface PaintedSceneProps {
  /** Painted scene to show. */
  scene: MeadowSceneId;
  /** Announces the picture when set; otherwise it is decorative. */
  alt?: string;
  /** Distance in px that the foreground trees part as the scene scrolls past. */
  part?: number;
  /** Which edge of the painting stays when the box is wider than it. */
  align?: "center" | "bottom";
  /** Draws the scene's small hover event. */
  event?: boolean;
  /** Extra classes for every layer image. */
  imageClassName?: string;
}

/**
 * The layers of one meadow scene filling its positioned parent. Near layers drift up to 8 px with
 * scroll, written to CSS variables so nothing re-renders.
 */
function PaintedScene({ scene, alt, part = 0, align = "center", event = true, imageClassName }: PaintedSceneProps) {
  const ref = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const meta = MEADOW_SCENES[scene] ?? MEADOW_SCENES.meadow;
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });

  const apply = useCallback(
    (progress: number) => {
      const node = ref.current;
      if (!node) return;
      const drift = reduceMotion ? 0 : (progress - 0.5) * 8;
      const open = reduceMotion ? 0 : Math.min(1, Math.max(0, (progress - 0.22) / 0.4));
      node.style.setProperty("--scene-drift", `${drift.toFixed(2)}px`);
      node.style.setProperty("--scene-part", `${(open * part).toFixed(2)}px`);
    },
    [part, reduceMotion],
  );

  useMotionValueEvent(scrollYProgress, "change", apply);
  useEffect(() => {
    apply(scrollYProgress.get());
  }, [apply, scrollYProgress]);

  // Every layer gets the same box, so they stay registered with each other and with the event.
  const box = cn("absolute", part > 0 ? "-inset-x-8 -inset-y-1.5" : "-inset-1.5");

  return (
    <div
      ref={ref}
      role={alt ? "img" : undefined}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : true}
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      style={{ backgroundColor: meta.backdrop }}
    >
      {meta.layers.map((layer) => {
        const side = layer.role === "props" ? -1 : layer.role === "field" ? 1 : 0;
        return (
          <div
            key={layer.src}
            className={cn(box, "motion-reduce:transform-none!")}
            style={{
              transform: `translate3d(calc(var(--scene-part, 0px) * ${side}), calc(var(--scene-drift, 0px) * ${layer.depth}), 0)`,
            }}
          >
            <picture className="contents">
              <img
                src={layer.src}
                alt=""
                draggable={false}
                width={meta.width}
                height={meta.height}
                loading="lazy"
                decoding="async"
                className={cn("size-full object-cover", align === "bottom" && "object-bottom", imageClassName)}
              />
            </picture>
          </div>
        );
      })}
      {event ? (
        <svg
          viewBox={`0 0 ${meta.width} ${meta.height}`}
          preserveAspectRatio={align === "bottom" ? "xMidYMax slice" : "xMidYMid slice"}
          aria-hidden="true"
          className={cn(box, part > 0 ? "h-[calc(100%+0.75rem)] w-[calc(100%+4rem)]" : "h-[calc(100%+0.75rem)] w-[calc(100%+0.75rem)]")}
        >
          <SceneEvent scene={meta.id} />
        </svg>
      ) : null}
    </div>
  );
}

function BlockTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="mx-auto mb-6 max-w-[28ch] text-center text-[1.375rem] leading-tight font-semibold tracking-[-0.02em] text-balance text-foreground @2xl:mb-8 @2xl:text-[1.75rem]">
      {children}
    </h2>
  );
}

/**
 * Motion props that start a scene's small event on hover or press. `tabIndex` keeps these cards out
 * of the tab order, which Motion would otherwise put them in because of the press gesture.
 */
const SCENE_HOVER = { initial: "rest", animate: "rest", whileHover: "event", whileTap: "event", tabIndex: -1 } as const;

/* ---------------------------------------------------------------------------- SceneSplit */

/** One card of `SceneSplit`. */
export interface SceneSplitItem {
  /** Stable key for the card. */
  id: string;
  /** Painted scene shown in the card. */
  scene: MeadowSceneId;
  /** Card heading. */
  title: string;
  /** Short paragraph under the heading. */
  body: string;
  /** Description of the picture, when the text does not already say what matters. */
  alt?: string;
}

export interface SceneSplitProps {
  /** Heading above the two cards. */
  title?: ReactNode;
  /** The two cards, in order. Only the first two are shown; one card takes the full width. */
  items?: readonly SceneSplitItem[];
  /** "beside" is a wide card with text beside its picture next to a narrow one with text below. "tall" is two tall cards with text above and below. @default "beside" */
  layout?: "beside" | "tall";
  /** Extra classes for the section. */
  className?: string;
}

const SPLIT_ITEMS: readonly SceneSplitItem[] = [
  {
    id: "season",
    scene: "coast",
    title: "The whole season on one page",
    body: "Draw your beds once. Fernwick remembers where the tomatoes stood last year, suggests what should follow them and keeps a sowing date beside every row. When something fails, say so: the next plan moves it to a better spot and tells you why.",
  },
  {
    id: "frost",
    scene: "meadow",
    title: "Frost notes that name the bed",
    body: "When a cold night is coming you get a short list of what to cover first, starting with the youngest seedlings.",
  },
];

/** Two cards of different shape, each pairing a painted scene with a short text. */
export function SceneSplit({ title = "Your garden, bed by bed", items = SPLIT_ITEMS, layout = "beside", className }: SceneSplitProps) {
  const cards = items.slice(0, 2);
  if (cards.length === 0) return null;
  const pair = cards.length === 2;
  const tall = layout === "tall";

  return (
    <MotionConfig reducedMotion="user">
      <section className={cn("@container w-full", className)}>
        {title ? <BlockTitle>{title}</BlockTitle> : null}
        <div className={cn("grid gap-3 @2xl:gap-4", pair && (tall ? "@xl:grid-cols-[1.05fr_1fr]" : "@2xl:grid-cols-[2.05fr_1fr]"))}>
          {cards.map((item, index) => {
            const beside = !tall && index === 0;
            const textFirst = tall && index === 0;
            return (
              <motion.article
                key={item.id}
                {...SCENE_HOVER}
                className={cn("flex min-w-0 flex-col gap-2 rounded-lg bg-muted p-2 outline-none @2xl:p-3", beside && "@2xl:flex-row @2xl:gap-3")}
              >
                <div
                  className={cn(
                    "relative isolate overflow-hidden rounded-md",
                    tall ? "min-h-64 flex-1 @2xl:min-h-[26rem] @4xl:min-h-[31rem]" : "aspect-[4/3]",
                    beside && "@2xl:aspect-auto @2xl:min-h-72 @2xl:w-1/2 @2xl:shrink-0",
                    !beside && !tall && "@2xl:aspect-[16/11]",
                    textFirst && "order-2",
                  )}
                >
                  <PaintedScene scene={item.scene} alt={item.alt} />
                </div>
                <div className={cn("min-w-0 px-2 py-2", beside && "@2xl:flex-1 @2xl:pt-3", tall && "@xl:min-h-[6.5rem]")}>
                  <h3 className="text-base leading-snug font-semibold tracking-[-0.01em] text-foreground @2xl:text-lg">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-pretty text-muted-foreground">{item.body}</p>
                </div>
              </motion.article>
            );
          })}
        </div>
      </section>
    </MotionConfig>
  );
}

/* ---------------------------------------------------------------------------- SceneBanner */

export interface SceneBannerProps {
  /** Painted scene behind the quote. The trees of "forest" part by 30 px on scroll. @default "forest" */
  scene?: MeadowSceneId;
  /** A short quote set in the middle of the scene. */
  quote?: string;
  /** Who said it, on a line under the quote. */
  cite?: string;
  /** Shows the small walker looking on from the corner. @default true */
  onlooker?: boolean;
  /** Description of the picture for assistive technology. Decorative when omitted. */
  alt?: string;
  /** Extra classes for the figure. */
  className?: string;
}

/** A wide painted forest with a short quote in the middle and a small figure watching from the corner. */
export function SceneBanner({
  scene = "forest",
  quote = "We sowed one narrow bed in March. By midsummer the neighbors were trading seedlings over the fence.",
  cite = "Mara Lin, allotment keeper",
  onlooker = true,
  alt,
  className,
}: SceneBannerProps) {
  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        {...SCENE_HOVER}
        className={cn("@container relative isolate flex min-h-[25rem] w-full flex-col overflow-hidden rounded-lg outline-none", className)}
      >
        <div className="absolute inset-0 -z-10">
          <PaintedScene scene={scene} alt={alt} part={30} align="bottom" />
          {/* Deepens the middle so the white quote stays above 4.5:1 on the sunlit slopes. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{ background: "radial-gradient(54% 50% at 50% 40%, rgba(2,38,26,0.5) 0%, rgba(2,38,26,0.34) 64%, rgba(2,38,26,0) 100%)" }}
          />
        </div>
        <figure className="flex flex-1 flex-col items-center justify-center px-6 pt-12 pb-32 text-center text-white [text-shadow:0_1px_12px_rgba(1,28,20,0.5)] @2xl:pt-14 @2xl:pb-36">
          <blockquote className="max-w-[34rem] text-xl leading-snug font-semibold tracking-[-0.015em] text-balance @2xl:text-[1.75rem]">
            <p>{quote}</p>
          </blockquote>
          {cite ? <figcaption className="mt-4 text-sm font-medium">{cite}</figcaption> : null}
        </figure>
        {onlooker ? (
          <Onlooker className="pointer-events-none absolute bottom-0 left-[5%] h-28 w-auto @2xl:right-[4%] @2xl:left-auto @2xl:h-44" />
        ) : null}
      </motion.div>
    </MotionConfig>
  );
}

/* ---------------------------------------------------------------------------- QuoteRow */

/** Flat card color of one quote. Each comes with a text color that reads on it. */
export type QuoteTone = "plum" | "marigold" | "brick" | "lagoon";

/** One card of `QuoteRow`. */
export interface QuoteItem {
  /** Stable key for the card. */
  id: string;
  /** The words, without quotation marks. */
  quote: string;
  /** Who said them. */
  name: string;
  /** Short line under the name. */
  role?: string;
  /** Portrait image URL. A first letter stands in when omitted. */
  portrait?: string;
  /** Card color. Cycles through the four by position when omitted. */
  tone?: QuoteTone;
}

export interface QuoteRowProps {
  /** Heading above the row. */
  title?: ReactNode;
  /** Quote cards, in order. */
  items?: readonly QuoteItem[];
  /** Accessible name of the list. @default "Notes from gardeners" */
  label?: string;
  /** Extra classes for the section. */
  className?: string;
}

const TONES: Record<QuoteTone, string> = {
  plum: "bg-[#4a3a9e] text-white",
  marigold: "bg-[#ffc443] text-[#2e1d00]",
  brick: "bg-[#ac3f28] text-white",
  lagoon: "bg-[#0b6670] text-white",
};
const TONE_ORDER: readonly QuoteTone[] = ["plum", "marigold", "brick", "lagoon"];

const QUOTES: readonly QuoteItem[] = [
  { id: "mara", name: "Mara Lin", role: "Allotment keeper", portrait: "/studio/portraits/mara.webp", quote: "The sowing plan is pinned to our shed door. Nobody has to ask me what goes in next anymore." },
  { id: "noor", name: "Noor Al-Mansoor", role: "Grows beans and squash", portrait: "/studio/portraits/noor.webp", quote: "I planted from memory for forty years. Now my granddaughter can open the plan and carry on." },
  { id: "teo", name: "Teo Morales", role: "Three balconies, twelve pots", portrait: "/studio/portraits/teo.webp", quote: "One short list each evening, and I finally stopped drowning the rosemary." },
  { id: "priya", name: "Priya Nair", role: "Runs a school garden", portrait: "/studio/portraits/priya.webp", quote: "The class that sows in spring hands the bed, notes and all, to the class that picks." },
  { id: "idris", name: "Idris Okafor", role: "Community plot, row four", portrait: "/studio/portraits/idris.webp", quote: "The frost note reached me at five. The peppers went under glass and they are still going." },
  { id: "kenji", name: "Kenji Sato", role: "Saves his own seed", portrait: "/studio/portraits/kenji.webp", quote: "It asks what failed. The next plan moved the lettuce out of the heat without my saying so." },
];

interface DragState {
  pointerId: number;
  startX: number;
  startLeft: number;
  moved: boolean;
}

const ARROW_BUTTON =
  "inline-flex size-11 cursor-pointer items-center justify-center rounded-full border border-border bg-background text-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring aria-disabled:cursor-default aria-disabled:opacity-40 aria-disabled:hover:bg-background";

/** Flat color cards with a portrait, a quote and a name in a row that drags sideways, cut by the edge. */
export function QuoteRow({ title = "Notes from the plots", items = QUOTES, label = "Notes from gardeners", className }: QuoteRowProps) {
  const listRef = useRef<HTMLUListElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const reduceMotion = useReducedMotion();
  const [edges, setEdges] = useState({ start: true, end: false });

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const measure = () => {
      const start = list.scrollLeft <= 2;
      const end = list.scrollLeft >= list.scrollWidth - list.clientWidth - 2;
      setEdges((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    list.addEventListener("scroll", measure, { passive: true });
    return () => {
      observer.disconnect();
      list.removeEventListener("scroll", measure);
    };
  }, [items.length]);

  if (items.length === 0) return null;

  const step = (direction: 1 | -1) => {
    const list = listRef.current;
    const card = list?.firstElementChild;
    if (!list || !(card instanceof HTMLElement)) return;
    list.scrollBy({ left: direction * (card.offsetWidth + 16), behavior: reduceMotion ? "auto" : "smooth" });
  };

  const endDrag = () => {
    dragRef.current = null;
    if (listRef.current) delete listRef.current.dataset.dragging;
  };

  const onPointerDown = (event: PointerEvent<HTMLUListElement>) => {
    // Touch and pen scroll natively; only a mouse needs help.
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    dragRef.current = { pointerId: event.pointerId, startX: event.clientX, startLeft: event.currentTarget.scrollLeft, moved: false };
  };

  const onPointerMove = (event: PointerEvent<HTMLUListElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (event.buttons === 0) {
      endDrag();
      return;
    }
    const list = event.currentTarget;
    const dx = event.clientX - drag.startX;
    if (!drag.moved) {
      if (Math.abs(dx) < 4) return;
      drag.moved = true;
      list.setPointerCapture(event.pointerId);
      list.dataset.dragging = "true";
    }
    list.scrollLeft = drag.startLeft - dx;
  };

  const scrollable = !(edges.start && edges.end);

  return (
    <section className={cn("@container w-full", className)}>
      {title ? <BlockTitle>{title}</BlockTitle> : null}
      <ul
        ref={listRef}
        aria-label={label}
        tabIndex={scrollable ? 0 : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
        onDragStart={(event) => event.preventDefault()}
        className={cn(
          "flex gap-3 overflow-x-auto overscroll-x-contain py-1 outline-none [scrollbar-width:none] focus-visible:ring-2 focus-visible:ring-ring @2xl:gap-4 [&::-webkit-scrollbar]:hidden",
          scrollable && "cursor-grab select-none data-[dragging=true]:cursor-grabbing",
        )}
      >
        {items.map((item, index) => {
          const tone = item.tone ?? TONE_ORDER[index % TONE_ORDER.length];
          return (
            <li key={item.id} className={cn("flex min-h-[19rem] w-[min(74cqw,16.5rem)] shrink-0 flex-col rounded-md p-5", TONES[tone])}>
              <figure className="flex h-full flex-col">
                <span aria-hidden="true" className="inline-flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/35 text-lg font-semibold">
                  {item.portrait ? (
                    <picture className="contents">
                      <img src={item.portrait} alt="" width={48} height={48} loading="lazy" draggable={false} className="size-full object-cover" />
                    </picture>
                  ) : (
                    item.name.charAt(0)
                  )}
                </span>
                <blockquote className="mt-4 text-[0.9375rem] leading-relaxed font-medium text-pretty">
                  <p>&ldquo;{item.quote}&rdquo;</p>
                </blockquote>
                <figcaption className="mt-auto pt-6 text-[0.8125rem] leading-snug">
                  <span className="block font-semibold">{item.name}</span>
                  {item.role ? <span className="mt-0.5 block">{item.role}</span> : null}
                </figcaption>
              </figure>
            </li>
          );
        })}
      </ul>
      {scrollable ? (
        <div className="mt-4 flex justify-center gap-2">
          <button type="button" aria-label="Previous quotes" aria-disabled={edges.start} onClick={() => step(-1)} className={ARROW_BUTTON}>
            <ArrowLeft aria-hidden="true" className="size-4" />
          </button>
          <button type="button" aria-label="Next quotes" aria-disabled={edges.end} onClick={() => step(1)} className={ARROW_BUTTON}>
            <ArrowRight aria-hidden="true" className="size-4" />
          </button>
        </div>
      ) : null}
    </section>
  );
}

/* ---------------------------------------------------------------------------- ScenePlans */

export interface ScenePlansProps {
  /** Heading above the plans. */
  title?: ReactNode;
  /** Plans, in the shared pricing shape. `tone: "accent"` gets the filled button. */
  plans?: readonly Plan[];
  /** Scene behind each plan, cycled by position. @default ["meadow", "flowers", "evening", "coast"] */
  scenes?: readonly MeadowSceneId[];
  /** Controlled billing period. A toggle shows when a plan has a price per period. */
  billing?: Billing;
  /** Initial billing period when uncontrolled. @default "monthly" */
  defaultBilling?: Billing;
  /** Called when the billing toggle changes. */
  onBillingChange?: (billing: Billing) => void;
  /** Locale for prices. @default "en-US" */
  locale?: string;
  /** Called when a plan's button is pressed (when its cta has no href). */
  onSelect?: (plan: Plan, billing: Billing) => void;
  /** Small line under the plans. @default "Sample data. Prices are made up." */
  note?: string;
  /** Extra classes for the section. */
  className?: string;
}

const PLANS: readonly Plan[] = [
  {
    id: "seed",
    name: "Seed",
    description: "For one small plot or a sunny windowsill.",
    price: { amount: 0, currency: "USD", period: "for as long as you like" },
    features: ["Up to three beds", "Sowing dates for your region", "Frost notes by email"],
    cta: { label: "Start with Seed" },
  },
  {
    id: "bed",
    name: "Bed",
    description: "For a kitchen garden you feed people from.",
    price: { amount: 9, currency: "USD", period: "per month" },
    features: ["Unlimited beds and rows", "Rotation that follows last year", "Share a plot with five people", "Shed sheets you can print"],
    cta: { label: "Choose Bed" },
    tone: "accent",
  },
];

const PLAN_SCENES: readonly MeadowSceneId[] = ["meadow", "flowers", "evening", "coast"];

const PLAN_BUTTON =
  "mt-auto inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-md px-4 text-sm font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#14532d] focus-visible:ring-offset-2 focus-visible:ring-offset-white";

/** Plans as white sheets lying on their own landscape, so only a painted frame shows until they lift. */
export function ScenePlans({
  title = "Pick the size of your patch",
  plans = PLANS,
  scenes = PLAN_SCENES,
  billing,
  defaultBilling,
  onBillingChange,
  locale = "en-US",
  onSelect,
  note = "Sample data. Prices are made up.",
  className,
}: ScenePlansProps) {
  const state = useBilling({ billing, defaultBilling, onBillingChange, locale });
  if (plans.length === 0) return null;
  const frames = scenes.length > 0 ? scenes : PLAN_SCENES;

  return (
    <MotionConfig reducedMotion="user">
      <section className={cn("@container w-full", className)}>
        {title ? <BlockTitle>{title}</BlockTitle> : null}
        {plans.some(hasBillingPrices) ? (
          <div className="mb-5 flex justify-center">
            <BillingToggle value={state.billing} onValueChange={state.setBilling} />
          </div>
        ) : null}
        <ul
          className={cn(
            "mx-auto grid gap-4 @xl:gap-5",
            plans.length === 1 ? "max-w-sm" : "max-w-[46rem] @xl:grid-cols-2",
            plans.length > 2 && "@3xl:max-w-[64rem] @3xl:grid-cols-3",
          )}
        >
          {plans.map((plan, index) => {
            const price = state.priceFor(plan);
            const filled = plan.tone === "accent";
            const buttonClass = cn(
              PLAN_BUTTON,
              filled ? "bg-[#17553a] text-white hover:bg-[#10422c]" : "border border-[#c9d3cc] bg-white text-[#17211b] hover:bg-[#f0f4f1]",
            );
            return (
              <motion.li key={plan.id} {...SCENE_HOVER} className="group relative isolate flex min-w-0 flex-col overflow-hidden rounded-lg px-5 pt-6 pb-16 outline-none">
                <div className="absolute inset-0 -z-10">
                  <PaintedScene scene={frames[index % frames.length]} />
                </div>
                <div className="flex flex-1 flex-col rounded-md bg-white p-5 text-[#17211b] shadow-[0_2px_6px_rgba(10,24,32,0.18)] transition-[transform,filter] duration-300 ease-out group-has-[:focus-visible]:-translate-y-3 group-has-[:focus-visible]:scale-[0.965] group-active:-translate-y-3 group-active:scale-[0.965] group-hover:-translate-y-3 group-hover:scale-[0.965] group-hover:drop-shadow-[0_18px_18px_rgba(8,20,40,0.28)] motion-reduce:transform-none motion-reduce:transition-none">
                  <h3 className="text-base font-semibold">{plan.name}</h3>
                  <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
                    <span className="text-[2.5rem] leading-none font-bold tracking-[-0.03em] tabular-nums">
                      {price ? price.text : (plan.customPrice ?? "Ask us")}
                    </span>
                    {price && plan.price?.period ? <span className="text-[0.8125rem] text-[#4d5a52]">{plan.price.period}</span> : null}
                  </p>
                  {plan.description ? <p className="mt-3 text-sm leading-relaxed text-[#4d5a52]">{plan.description}</p> : null}
                  <ul className="mt-4 mb-6 space-y-2.5 border-t border-[#e3e9e4] pt-4 text-sm">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2.5">
                        <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#17553a]" strokeWidth={2.5} />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                  {plan.cta.href ? (
                    <a href={plan.cta.href} className={buttonClass}>
                      {plan.cta.label}
                    </a>
                  ) : (
                    <button type="button" onClick={() => onSelect?.(plan, state.billing)} className={buttonClass}>
                      {plan.cta.label}
                    </button>
                  )}
                </div>
              </motion.li>
            );
          })}
        </ul>
        {note ? <p className="mt-4 text-center text-xs text-muted-foreground">{note}</p> : null}
      </section>
    </MotionConfig>
  );
}

/* ---------------------------------------------------------------------------- PlaneFooter */

/** One link in the footer. */
export interface FooterLink {
  /** Visible text. */
  label: string;
  /** Destination. */
  href: string;
}

/** One titled column of footer links. */
export interface FooterColumn {
  /** Column heading. */
  title: string;
  /** Links under the heading. */
  links: readonly FooterLink[];
}

export interface PlaneFooterProps {
  /** Painted water behind the footer. @default "harbor" */
  scene?: MeadowSceneId;
  /** Brand name or mark. The plane's trail underlines it. */
  brand?: ReactNode;
  /** One line under the brand. */
  tagline?: string;
  /** Link columns. */
  columns?: readonly FooterColumn[];
  /** Small line along the bottom. */
  legal?: string;
  /** Links at the end of the bottom line. */
  social?: readonly FooterLink[];
  /** Extra classes for the footer. */
  className?: string;
}

const COLUMNS: readonly FooterColumn[] = [
  { title: "Garden", links: [{ label: "Bed planner", href: "#beds" }, { label: "Sowing dates", href: "#sowing" }, { label: "Frost notes", href: "#frost" }] },
  { title: "People", links: [{ label: "Our story", href: "#story" }, { label: "Field journal", href: "#journal" }, { label: "Say hello", href: "#hello" }] },
  { title: "Help", links: [{ label: "Growing guides", href: "#guides" }, { label: "Seed library", href: "#seeds" }, { label: "Questions", href: "#questions" }] },
];

const SOCIAL: readonly FooterLink[] = [
  { label: "Newsletter", href: "#newsletter" },
  { label: "Feed", href: "#feed" },
];

const FOOTER_LINK =
  "inline-flex min-h-10 items-center rounded-sm text-sm text-white underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-white pointer-coarse:min-h-11";

const FLIGHT_SECONDS = 4.6;

/** Teal water and a wooded coast that a little plane crosses once per view, underlining the brand. */
export function PlaneFooter({
  scene = "harbor",
  brand = (
    <span className="inline-flex items-center gap-2 font-serif text-2xl font-semibold tracking-tight">
      <Leaf aria-hidden="true" className="size-6" />
      Fernwick
    </span>
  ),
  tagline = "A garden planner for beds, balconies and shared plots.",
  columns = COLUMNS,
  legal = "Fernwick is a made-up garden planner. Sample data.",
  social = SOCIAL,
  className,
}: PlaneFooterProps) {
  const rootRef = useRef<HTMLElement>(null);
  const brandRef = useRef<HTMLDivElement>(null);
  const taglineRef = useRef<HTMLParagraphElement>(null);
  const columnsRef = useRef<HTMLElement>(null);
  const baseRef = useRef<HTMLDivElement>(null);
  const trailRef = useRef<HTMLDivElement>(null);
  const planeRef = useRef<SVGGElement>(null);
  const upperRef = useRef<SVGPathElement>(null);
  const lowerRef = useRef<SVGPathElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    const trail = trailRef.current;
    const plane = planeRef.current;
    const upper = upperRef.current;
    const lower = lowerRef.current;
    if (!root || !trail || !plane || !upper || !lower) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let last = 0;
    let progress = 0;
    let phase: "waiting" | "flying" | "done" = "waiting";
    let width = 0;

    /** The route comes in from the left, runs under the brand, then leaves through open water. */
    const route = (): boolean => {
      const box = root.getBoundingClientRect();
      const mark = brandRef.current?.getBoundingClientRect();
      if (!mark || box.width === 0) return false;
      // Layout px, so a scaled or zoomed ancestor does not bend the route.
      const scale = box.width / (root.offsetWidth || box.width);
      const local = (rect: DOMRect) => ({
        left: (rect.left - box.left) / scale,
        right: (rect.right - box.left) / scale,
        top: (rect.top - box.top) / scale,
        bottom: (rect.bottom - box.top) / scale,
      });
      width = root.offsetWidth;
      const brandBox = local(mark);
      const y = brandBox.bottom + 9;
      const cols = columnsRef.current ? local(columnsRef.current.getBoundingClientRect()) : null;
      const line = taglineRef.current ? local(taglineRef.current.getBoundingClientRect()) : null;
      const base = baseRef.current ? local(baseRef.current.getBoundingClientRect()) : null;
      const f = (n: number) => n.toFixed(1);
      let d = `M -70 ${f(y + 54)} C ${f(brandBox.left - 44)} ${f(y + 44)} ${f(brandBox.left - 30)} ${f(y)} ${f(brandBox.left)} ${f(y)} L ${f(brandBox.right)} ${f(y)}`;
      if (cols && base && cols.top < brandBox.bottom) {
        const from = Math.max(brandBox.right, line?.right ?? 0) + 14;
        const to = Math.max(from + 60, cols.left);
        const low = Math.max(y, (cols.bottom + base.top) / 2);
        const span = to - from;
        d += ` L ${f(from)} ${f(y)} C ${f(from + span * 0.6)} ${f(y)} ${f(from + span * 0.4)} ${f(low)} ${f(to)} ${f(low)}`;
        d += ` C ${f(to + (width - to) * 0.4)} ${f(low)} ${f(width * 0.86)} ${f(low + 10)} ${f(width + 90)} ${f(low - 34)}`;
      } else {
        const rest = width - brandBox.right;
        d += ` C ${f(brandBox.right + rest * 0.4)} ${f(y)} ${f(brandBox.right + rest * 0.7)} ${f(y - 18)} ${f(width + 90)} ${f(y - 30)}`;
      }
      upper.setAttribute("d", d);
      lower.setAttribute("d", d);
      return true;
    };

    const place = (at: number) => {
      const total = upper.getTotalLength();
      if (total === 0) return;
      const s = total * at;
      const point = upper.getPointAtLength(s);
      const back = upper.getPointAtLength(Math.max(0, s - 3));
      const ahead = upper.getPointAtLength(Math.min(total, s + 3));
      const angle = (Math.atan2(ahead.y - back.y, ahead.x - back.x) * 180) / Math.PI;
      plane.setAttribute("transform", `translate(${point.x.toFixed(2)} ${point.y.toFixed(2)}) rotate(${angle.toFixed(2)})`);
      plane.setAttribute("opacity", "1");
      trail.style.clipPath = `inset(0 ${Math.max(0, width - point.x + 30).toFixed(2)}px 0 0)`;
    };

    /** The point of the route where the plane still shows whole at the right edge. */
    const restingProgress = () => {
      const total = upper.getTotalLength();
      let low = 0;
      let high = 1;
      for (let i = 0; i < 20; i++) {
        const mid = (low + high) / 2;
        if (upper.getPointAtLength(total * mid).x < width - 60) low = mid;
        else high = mid;
      }
      return low;
    };

    const stop = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
    };

    const clear = () => {
      stop();
      phase = "waiting";
      progress = 0;
      trail.style.transition = "none";
      trail.style.opacity = "0";
      plane.setAttribute("opacity", "0");
    };

    const stand = () => {
      stop();
      if (!route()) return;
      trail.style.transition = "none";
      trail.style.opacity = "1";
      place(restingProgress());
    };

    const tick = (time: number) => {
      // Clamped steps, so a hidden tab resumes the flight where it was.
      const dt = last ? Math.min(0.05, (time - last) / 1000) : 0;
      last = time;
      progress = Math.min(1, progress + dt / FLIGHT_SECONDS);
      place(progress);
      if (progress < 1) {
        frame = requestAnimationFrame(tick);
        return;
      }
      frame = 0;
      phase = "done";
      plane.setAttribute("opacity", "0");
      trail.style.transition = "opacity 6s linear";
      trail.style.opacity = "0";
    };

    const fly = () => {
      clear();
      if (!route()) return;
      phase = "flying";
      trail.style.opacity = "1";
      place(0);
      frame = requestAnimationFrame(tick);
    };

    const view = new IntersectionObserver(
      ([entry]) => {
        if (reduce.matches) return;
        if (!entry.isIntersecting) clear();
        else if (entry.intersectionRatio >= 0.35 && phase === "waiting") fly();
      },
      { threshold: [0, 0.35, 0.6] },
    );
    const size = new ResizeObserver(() => {
      if (reduce.matches) {
        stand();
        return;
      }
      route();
      if (phase === "flying") place(progress);
    });
    const onPreference = () => {
      view.unobserve(root);
      if (reduce.matches) stand();
      else clear();
      view.observe(root);
    };

    view.observe(root);
    for (const node of [root, brandRef.current, columnsRef.current]) if (node) size.observe(node);
    reduce.addEventListener("change", onPreference);
    return () => {
      clear();
      view.disconnect();
      size.disconnect();
      reduce.removeEventListener("change", onPreference);
    };
  }, []);

  return (
    <footer ref={rootRef} className={cn("@container relative isolate w-full overflow-hidden rounded-lg text-white", className)}>
      <div className="absolute inset-0 -z-20">
        <PaintedScene scene={scene} event={false} imageClassName="object-[72%_50%] @3xl:object-center" />
        <div aria-hidden="true" className="absolute inset-0 bg-[rgba(1,36,45,0.52)]" />
      </div>

      <div ref={trailRef} aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 opacity-0">
        <svg className="size-full overflow-visible" fill="none" stroke="#f4fffd" strokeLinecap="round">
          <path ref={upperRef} transform="translate(0 -4)" strokeWidth="2.6" strokeDasharray="18 5" />
          <path ref={lowerRef} transform="translate(0 5)" strokeWidth="2" strokeDasharray="12 6" opacity="0.75" />
        </svg>
      </div>

      <div className="px-6 pt-10 pb-5 [text-shadow:0_1px_8px_rgba(1,30,38,0.55)] @2xl:px-10 @2xl:pt-12">
        <div className="flex flex-col gap-10 @2xl:flex-row @2xl:justify-between">
          <div className="min-w-0 @2xl:max-w-[15rem]">
            <div ref={brandRef} className="inline-flex">
              {brand}
            </div>
            {tagline ? (
              <p ref={taglineRef} className="mt-7 max-w-[15rem] text-sm leading-relaxed">
                {tagline}
              </p>
            ) : null}
          </div>
          {columns.length > 0 ? (
            <nav ref={columnsRef} aria-label="Footer" className="grid grid-cols-2 gap-x-6 gap-y-6 @md:grid-cols-3 @2xl:gap-x-12">
              {columns.map((column) => (
                <div key={column.title}>
                  <h2 className="mb-1 text-[0.9375rem] font-semibold">{column.title}</h2>
                  <ul>
                    {column.links.map((link) => (
                      <li key={link.label}>
                        <a href={link.href} className={FOOTER_LINK}>
                          {link.label}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </nav>
          ) : null}
        </div>

        {/* Open water for the flight. */}
        <div aria-hidden="true" className="h-16 @2xl:h-36" />

        <div ref={baseRef} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-white/35 pt-3">
          {legal ? <p className="text-xs">{legal}</p> : <span />}
          {social.length > 0 ? (
            <ul className="flex gap-5">
              {social.map((link) => (
                <li key={link.label}>
                  <a href={link.href} className={cn(FOOTER_LINK, "min-w-10 justify-center text-xs pointer-coarse:min-w-11")}>
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>

      <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full">
        <g ref={planeRef} opacity="0">
          <PlaneArt />
        </g>
      </svg>
    </footer>
  );
}

/* ---------------------------------------------------------------------------- StorybookSections */

export interface StorybookSectionsProps {
  /** Props of the first pair of cards, or false to leave the block out. */
  split?: SceneSplitProps | false;
  /** Props of the wide quote scene, or false to leave the block out. */
  banner?: SceneBannerProps | false;
  /** Props of the quote row, or false to leave the block out. */
  quotes?: QuoteRowProps | false;
  /** Props of the second, tall pair of cards, or false to leave the block out. */
  story?: SceneSplitProps | false;
  /** Props of the plans, or false to leave the block out. */
  plans?: ScenePlansProps | false;
  /** Props of the footer, or false to leave the block out. */
  footer?: PlaneFooterProps | false;
  /** Extra classes for the page wrapper. */
  className?: string;
}

const STORY: SceneSplitProps = {
  title: "For shared plots and window boxes alike",
  layout: "tall",
  items: [
    {
      id: "bloom",
      scene: "flowers",
      title: "Nothing in flower this week?",
      body: "See the gaps in your bloom calendar before spring, and fill them so the bees always have somewhere to go.",
    },
    {
      id: "evening",
      scene: "evening",
      title: "Close the day in two taps",
      body: "Tick off the watering as you go. The evening note gathers what got done and what can wait until morning.",
    },
  ],
};

/** The five storybook blocks set one after another as a page about a garden planner. */
export function StorybookSections({
  split = {},
  banner = {},
  quotes = {},
  story = STORY,
  plans = {},
  footer = {},
  className,
}: StorybookSectionsProps) {
  return (
    <div className={cn("@container w-full bg-background text-foreground", className)}>
      <div className="mx-auto flex max-w-[68rem] flex-col gap-16 p-3 @2xl:gap-24 @2xl:p-6">
        {split ? <SceneSplit {...split} /> : null}
        {banner ? <SceneBanner {...banner} /> : null}
        {quotes ? <QuoteRow {...quotes} /> : null}
        {story ? <SceneSplit {...story} /> : null}
        {plans ? <ScenePlans {...plans} /> : null}
        {footer ? <PlaneFooter {...footer} /> : null}
      </div>
    </div>
  );
}
