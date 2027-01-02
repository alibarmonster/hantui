"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
import { RollingDigits } from "@/components/ui/rolling-digits/rolling-digits";
import { duration, ease, spring, stagger } from "@/lib/motion";
import { formatPrice } from "@/lib/pricing/format";
import { cn } from "@/lib/utils";

export interface DollarSplitTier {
  /** The tier applies from this amount, that amount included. */
  from: number;
  /** Your fee from there on, in percent of the whole amount. */
  share: number;
  /** Line shown while the tier applies. A sentence is written for you otherwise. */
  note?: string;
}

export interface DollarSplitLabels {
  /** Under each strip the customer keeps. */
  yours: string;
  /** Under each strip you take. */
  ours: string;
}

export interface DollarSplitColors {
  /** The first strip the customer keeps. */
  from: string;
  /** The last strip the customer keeps. Strips in between are mixed. */
  to: string;
  /** Text on the customer's strips. */
  fromInk: string;
  /** Your strip. */
  ours: string;
  /** Text on your strip. */
  oursInk: string;
  /** The corner square, slider and marker. */
  accent: string;
}

export interface DollarSplitPricingProps {
  /** Your fee in percent of the amount, 0 to 100. @default 10 */
  share?: number;
  /** How many strips to cut the amount into, 1 to 40. @default 10 */
  strips?: number;
  /** Controlled amount: what you saved the customer. */
  amount?: number;
  /** Starting amount when uncontrolled. @default 1000 */
  defaultAmount?: number;
  /** Called when the amount is typed or dragged. */
  onAmountChange?: (amount: number) => void;
  /** ISO 4217 currency code. @default "USD" */
  currency?: string;
  /** Locale for money and for reading what is typed. @default "en-US" */
  locale?: string;
  /** Fees that change with the amount. The highest tier reached applies to the whole amount. */
  tiers?: readonly DollarSplitTier[];
  /** Text at the bottom of the strips. @default { yours: "yours", ours: "ours" } */
  labels?: DollarSplitLabels;
  /** Show the amount input, slider and the two sums. @default true */
  calculator?: boolean;
  /** Your own strip colors. Check the contrast of the inks. */
  colors?: Partial<DollarSplitColors>;
  /** Headline. Line breaks in a string are kept. */
  title?: ReactNode;
  /** Short text beside the headline. */
  description?: ReactNode;
  /** Extra classes for the outer element. */
  className?: string;
}

const COLORS: DollarSplitColors = {
  from: "#ffe0c3",
  to: "#f9637f",
  fromInk: "#2b0a15",
  ours: "#2b0a15",
  oursInk: "#ffc3d1",
  accent: "#ee3e5c",
};
const LABELS: DollarSplitLabels = { yours: "yours", ours: "ours" };
const NOTHING = "Nothing found, nothing to pay.";
const MAX_AMOUNT = 1e15;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const finite = (value: number, fallback: number) => (Number.isFinite(value) ? value : fallback);

/** The currency code if Intl knows it, with its minor-unit digits. */
function currencyInfo(currency: string, locale: string) {
  try {
    const options = new Intl.NumberFormat(locale, { style: "currency", currency }).resolvedOptions();
    return { code: currency, digits: options.maximumFractionDigits ?? 2 };
  } catch {
    return { code: "USD", digits: 2 };
  }
}

/** Reads a typed amount in the locale's own notation. Letters and signs are ignored. */
function parseAmount(raw: string, locale: string) {
  const mark = new Intl.NumberFormat(locale).formatToParts(1.5).find((part) => part.type === "decimal")?.value ?? ".";
  const ascii = raw
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/\u066b/g, mark);
  const [whole, ...rest] = ascii.split(mark);
  const fraction = rest.join("").replace(/\D/g, "");
  const value = Number(`${whole.replace(/\D/g, "")}${fraction ? `.${fraction}` : ""}`);
  return Number.isFinite(value) ? Math.min(value, MAX_AMOUNT) : 0;
}

/** The next 1, 2, 5 or 10 step at or above a number. */
function niceCeil(value: number) {
  const power = 10 ** Math.floor(Math.log10(Math.max(value, 1)));
  return ([1, 2, 5, 10].find((step) => step * power >= value) ?? 10) * power;
}

type PieceProps = {
  ours: boolean;
  fraction: number;
  amount: string;
  label: string;
  chars: number;
  background: string;
  ink: string;
  corner: string | null;
  flat: boolean;
};

/** One color block of a strip: a whole strip, or one half of the split one. */
function Piece({ ours, fraction, amount, label, chars, background, ink, corner, flat }: PieceProps) {
  // A sliver has no room for words; the sums below still say what it is worth.
  const roomy = fraction >= 0.3;
  return (
    <div
      className="relative flex min-h-0 min-w-0 basis-0 items-center justify-between gap-2 overflow-hidden px-3 @[34rem]/split:flex-col @[34rem]/split:items-start @[34rem]/split:px-[min(12px,14cqw)] @[34rem]/split:py-2.5"
      // The dark strip gets a faint edge, so it does not sink into a dark page.
      style={{ flexGrow: fraction, background, color: ink, boxShadow: ours ? `inset 0 0 0 1px color-mix(in srgb, ${ink} 28%, transparent)` : undefined }}
    >
      {roomy ? (
        <>
          <span
            className={cn("font-serif text-[length:min(1.5rem,calc(132cqw/var(--chars)))] leading-tight whitespace-nowrap lining-nums tabular-nums transition-opacity duration-150", flat && "opacity-0")}
            style={{ "--chars": chars } as CSSProperties}
          >
            {amount}
          </span>
          <span className={cn("font-mono text-[11px] leading-none tracking-[0.04em] whitespace-nowrap transition-opacity duration-150", ours && "opacity-90", flat && "opacity-0")}>
            {label}
          </span>
        </>
      ) : null}
      {corner && !flat ? <span className="absolute top-0 right-0 size-[clamp(7px,13cqw,11px)]" style={{ background: corner }} /> : null}
    </div>
  );
}

export function DollarSplitPricing({
  share = 10,
  strips = 10,
  amount,
  defaultAmount = 1000,
  onAmountChange,
  currency = "USD",
  locale = "en-US",
  tiers,
  labels = LABELS,
  calculator = true,
  colors,
  title,
  description,
  className,
}: DollarSplitPricingProps) {
  const id = useId();
  const reduceMotion = useReducedMotion() ?? false;
  const stage = useRef<HTMLDivElement>(null);
  const shown = useInView(stage, { once: true, amount: 0.3 });

  const [internal, setInternal] = useState(defaultAmount);
  const [draft, setDraft] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [hovered, setHovered] = useState<number | null>(null);
  const [spoken, setSpoken] = useState("");
  // The slider's range is set once, so its thumb does not jump around while typing.
  const [sliderMax] = useState(() => {
    const start = clamp(finite(amount ?? defaultAmount, 0), 0, MAX_AMOUNT);
    const highest = Math.max(0, ...(tiers ?? []).map((tier) => finite(tier.from, 0)));
    return niceCeil(Math.max(start * 5, highest * 2, 1000));
  });

  const paint = { ...COLORS, ...colors };
  const count = clamp(Math.round(finite(strips, 10)), 1, 40);
  const value = clamp(finite(amount ?? internal, 0), 0, MAX_AMOUNT);
  const baseShare = clamp(finite(share, 10), 0, 100);
  const { code, digits } = currencyInfo(currency, locale);
  const minor = 10 ** digits;
  const round = (n: number) => Math.round(n * minor) / minor;

  const money = (n: number) => formatPrice(round(n), code, locale).text;
  const short = (n: number) => {
    const text = money(n);
    if (text.length <= 8) return text;
    return new Intl.NumberFormat(locale, { style: "currency", currency: code, notation: "compact", minimumFractionDigits: 0, maximumFractionDigits: 1 }).format(round(n));
  };
  const plain = (n: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(n);

  const ladder = [...(tiers ?? [])].filter((tier) => Number.isFinite(tier.from) && Number.isFinite(tier.share)).sort((a, b) => a.from - b.from);
  const reached = ladder.filter((tier) => value >= tier.from).at(-1);
  const upcoming = ladder.find((tier) => value < tier.from);
  const fee = reached ? clamp(reached.share, 0, 100) : baseShare;
  const tierNote = reached
    ? (reached.note ?? `At ${money(reached.from)} and up our share is ${plain(fee)}%.`)
    : upcoming
      ? `From ${money(upcoming.from)} our share is ${plain(clamp(upcoming.share, 0, 100))}%.`
      : null;

  const flat = value === 0;
  const oursUnits = (count * fee) / 100;
  const yoursUnits = count - oursUnits;
  const ours = round((value * fee) / 100);
  const keep = round(value - ours);
  const each = value / count;
  const fractions = Array.from({ length: count }, (_, i) => Math.round(clamp(yoursUnits - i, 0, 1) * 10000) / 10000);

  const summary = flat ? NOTHING : `You keep ${money(keep)}, we get ${money(ours)}.`;
  const picture = flat
    ? NOTHING
    : `${plain(count)} strips of ${money(value)}: ${plain(yoursUnits)} ${labels.yours}, ${plain(oursUnits)} ${labels.ours}. ${summary}`;
  const announcement = tierNote && reached ? `${summary} ${tierNote}` : summary;

  // Say the result once the typing or dragging stops.
  useEffect(() => {
    if (!touched) return;
    const timer = window.setTimeout(() => setSpoken(announcement), 700);
    return () => window.clearTimeout(timer);
  }, [announcement, touched]);

  function change(next: number) {
    setTouched(true);
    if (amount === undefined) setInternal(next);
    if (next !== value) onAmountChange?.(next);
  }

  const heading =
    title ?? (baseShare === 10 && count === 10 ? "Nine for you.\nOne for us." : `You keep ${plain(100 - baseShare)}%.\nWe take ${plain(baseShare)}%.`);
  const blurb =
    description ??
    `Our fee is ${baseShare === 10 ? "a tenth" : `${plain(baseShare)}%`} of what we get back for you, and there is nothing else to pay. No refund found, no fee.`;

  const symbol = formatPrice(0, code, locale);
  const typed = draft !== null && parseAmount(draft, locale) === value ? draft : new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(value);

  const amountChars = Math.max(4, ...fractions.map((f) => (f === 0 || f === 1 ? short(each).length : Math.max(short(each * f).length, short(each * (1 - f)).length))));
  const sumChars = Math.max(6, money(keep).length, money(ours).length);
  const dropAt = count * stagger.base + 0.12;
  const still = { duration: 0 };

  return (
    <div className={cn("@container/split w-full", className)}>
      <div className="grid gap-4 @[34rem]/split:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)] @[34rem]/split:gap-10">
        <h2 className="font-serif text-[clamp(2rem,5.4cqw,3.25rem)] leading-[1.14] font-normal tracking-[-0.025em] whitespace-pre-line lining-nums text-balance">
          {heading}
        </h2>
        <p className="max-w-[34ch] self-center text-[clamp(0.875rem,1.7cqw,1rem)] leading-relaxed text-pretty opacity-80 @[34rem]/split:justify-self-end">{blurb}</p>
      </div>

      <div
        ref={stage}
        role="img"
        aria-label={picture}
        onPointerLeave={(event) => {
          // A finger "leaves" as soon as it lifts; a tapped strip stays open.
          if (event.pointerType !== "touch") setHovered(null);
        }}
        onPointerCancel={() => setHovered(null)}
        className="mt-[clamp(1.75rem,6cqw,3.5rem)] flex flex-col gap-0.5 @[34rem]/split:h-[clamp(10rem,23.5cqw,16rem)] @[34rem]/split:flex-row"
      >
        {fractions.map((fraction, index) => {
          const kind = fraction === 1 ? "yours" : fraction === 0 ? "ours" : "split";
          const dropped = kind === "ours";
          const active = hovered === index && !flat;
          const format = active ? money : short;
          const mix = count > 1 ? Math.round((index / (count - 1)) * 100) : 0;
          const yoursColor = `color-mix(in oklab, ${paint.to} ${mix}%, ${paint.from})`;
          // The last strip lands and everything before it gives way for a moment.
          const nudged = shown && !reduceMotion && !dropped && !flat && fractions.at(-1) === 0;
          return (
            <motion.div
              key={index}
              className="relative h-11 min-w-0 shrink-0 @[34rem]/split:h-full @[34rem]/split:shrink @[34rem]/split:basis-0"
              initial={false}
              animate={{ flexGrow: active ? 1.5 : 1, x: nudged ? [0, -6, 0] : 0 }}
              transition={{
                flexGrow: reduceMotion ? still : spring.smooth,
                x: reduceMotion ? still : { delay: dropAt + 0.14, duration: duration.slow, ease: ease.out },
              }}
              onPointerEnter={(event) => {
                if (event.pointerType !== "touch") setHovered(index);
              }}
              onPointerUp={(event) => {
                // A mouse already hovers; a tap opens the strip and a second tap closes it.
                if (event.pointerType === "touch") setHovered((open) => (open === index ? null : index));
              }}
            >
              <motion.div
                className="@container/strip size-full origin-bottom [perspective:700px]"
                initial={{ opacity: 0, y: dropped ? -72 : 28, scaleY: 1 }}
                animate={shown ? { opacity: 1, y: 0, scaleY: flat ? 0.04 : 1 } : { opacity: 0, y: dropped ? -72 : 28, scaleY: 1 }}
                transition={
                  reduceMotion
                    ? still
                    : {
                        y: { ...(dropped ? spring.snappy : spring.smooth), delay: dropped ? dropAt : index * stagger.base },
                        opacity: { duration: duration.base, delay: dropped ? dropAt : index * stagger.base },
                        scaleY: spring.smooth,
                      }
                }
              >
                {/* A new tier turns the strip over. */}
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={kind}
                    className="flex size-full @[34rem]/split:flex-col"
                    initial={reduceMotion ? { opacity: 0 } : { rotateY: -90 }}
                    animate={reduceMotion ? { opacity: 1 } : { rotateY: 0 }}
                    exit={reduceMotion ? { opacity: 0 } : { rotateY: 90 }}
                    transition={{ duration: reduceMotion ? 0 : duration.quick, ease: ease.inOut }}
                  >
                    {fraction > 0 ? (
                      <Piece
                        ours={false}
                        fraction={fraction}
                        amount={format(each * fraction)}
                        label={labels.yours}
                        chars={active ? Math.max(4, format(each * fraction).length) : amountChars}
                        background={yoursColor}
                        ink={paint.fromInk}
                        corner={null}
                        flat={flat}
                      />
                    ) : null}
                    {fraction < 1 ? (
                      <Piece
                        ours
                        fraction={1 - fraction}
                        amount={format(each * (1 - fraction))}
                        label={labels.ours}
                        chars={active ? Math.max(4, format(each * (1 - fraction)).length) : amountChars}
                        background={paint.ours}
                        ink={paint.oursInk}
                        corner={index === count - 1 ? paint.accent : null}
                        flat={flat}
                      />
                    ) : null}
                  </motion.div>
                </AnimatePresence>
              </motion.div>
            </motion.div>
          );
        })}
      </div>

      {tierNote || flat ? (
        <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 text-sm">
          {flat ? <p className="font-serif text-xl">{NOTHING}</p> : null}
          {tierNote ? (
            <p className="flex items-baseline gap-2">
              <span aria-hidden="true" className="size-2 shrink-0 self-center" style={{ background: paint.accent }} />
              {tierNote}
            </p>
          ) : null}
        </div>
      ) : null}

      {calculator ? (
        <div className="mt-8 grid grid-cols-2 gap-x-6 gap-y-6 border-t border-current/15 pt-6 @[34rem]/split:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,1fr)] @[34rem]/split:gap-x-10">
          <div className="col-span-2 min-w-0 @[34rem]/split:col-span-1">
            <label htmlFor={id} className="block text-sm">
              What did we save you?
            </label>
            <div className="mt-1 flex items-baseline gap-1.5 border-b-2 border-current/45 font-serif text-[2rem] leading-tight lining-nums focus-within:border-current">
              {symbol.symbolFirst ? <span aria-hidden="true">{symbol.symbol}</span> : null}
              <input
                id={id}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={typed}
                aria-describedby={`${id}-currency`}
                onChange={(event) => {
                  setDraft(event.target.value);
                  change(parseAmount(event.target.value, locale));
                }}
                onBlur={() => setDraft(null)}
                className="h-12 w-full min-w-0 rounded-sm bg-transparent tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              {symbol.symbolFirst ? null : <span aria-hidden="true">{symbol.symbol}</span>}
              <span id={`${id}-currency`} hidden>
                In {code}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={sliderMax}
              step={niceCeil(sliderMax / 200)}
              value={Math.min(value, sliderMax)}
              aria-label="Amount saved"
              aria-valuetext={money(value)}
              onChange={(event) => {
                setDraft(null);
                change(Number(event.target.value));
              }}
              className="mt-1 h-11 w-full cursor-pointer rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              style={{ accentColor: paint.accent }}
            />
          </div>
          {/* aria-live off: the sentence below speaks once the number settles. */}
          <output htmlFor={id} aria-live="off" className="contents">
            {[
              { caption: "You keep", sum: keep, dot: paint.to },
              { caption: "We get", sum: ours, dot: paint.ours },
            ].map((item) => (
              <div key={item.caption} className="@container/sum min-w-0">
                <span className="flex items-center gap-2 text-sm">
                  <span aria-hidden="true" className="size-2.5 shrink-0 ring-1 ring-current/30" style={{ background: item.dot }} />
                  {item.caption}
                </span>
                <span
                  className="mt-2 block font-serif text-[length:min(3rem,calc(168cqw/var(--chars)))] leading-[1.25] tracking-[-0.02em] lining-nums"
                  style={{ "--chars": sumChars } as CSSProperties}
                >
                  <RollingDigits
                    value={item.sum}
                    decimals={Number.isInteger(item.sum) ? 0 : 2}
                    format={{ style: "currency", currency: code, minimumFractionDigits: Number.isInteger(item.sum) ? 0 : 2, maximumFractionDigits: Number.isInteger(item.sum) ? 0 : 2 }}
                    locale={locale}
                    animateOnMount={false}
                    className="lining-nums"
                  />
                </span>
              </div>
            ))}
          </output>
          <span role="status" className="sr-only">
            {spoken}
          </span>
        </div>
      ) : null}
    </div>
  );
}
