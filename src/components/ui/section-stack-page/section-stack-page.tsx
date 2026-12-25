"use client";

import { createContext, useContext, useEffect, useId, useRef, useState, type CSSProperties, type FocusEvent, type ReactNode, type RefObject } from "react";
import { animate, motion, useMotionValue, useScroll, useTransform, type MotionStyle, type MotionValue } from "motion/react";
import { Pause, Play, Search } from "lucide-react";
import { Envelope, Key, Leaf, Letter, PayCard, PocketEyes, Snapshot, Tag, Ticket, type PocketObjectName } from "@/components/ui/peek-pocket-cards/peek-pocket-cards";
import { createGaze } from "@/lib/gaze";
import { duration, ease, spring } from "@/lib/motion";
import { cn } from "@/lib/utils";

/* --------------------------------------------------------------------------------------- palette */

const INK = "#0f1c3f";
const CREAM = "#fff8ea";
const VIOLET = "#5533c9";
const TANGERINE = "#ff8a4c";
const BUTTER = "#ffd23f";
const MINT = "#5fdb9f";
const NIGHT = "#171238";
const PINK = "#ff9fc0";
const BLUE = "#4fb4ff";
const DEEP = "#1b6fd4";

/** Below this width of the stack, sheets stop pinning and the radius shrinks. */
const WIDE = 640;
/** How far a peeking object rises out from behind the next edge. */
const RISE = 60;
/** Share of the scroll that a pinned sheet still creeps up by while it is being covered. */
const CREEP = 0.15;
const SHRINK = 0.03;

const DRAWINGS = { tag: Tag, ticket: Ticket, key: Key, envelope: Envelope, snapshot: Snapshot, paycard: PayCard, leaf: Leaf, letter: Letter };

const FOCUS = "focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-current";
const DISPLAY = "font-sans font-black tracking-[-0.045em]";
/** The overlap: the radius, at most 28 px while the stack is narrow. */
const OVERLAP = "[--ss-r:min(var(--ss-radius,48px),28px)] @[640px]:[--ss-r:var(--ss-radius,48px)]";
const PILL = cn("inline-flex min-h-11 items-center justify-center rounded-full px-5 py-2 text-[15px] font-bold", FOCUS);

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const still = () => window.matchMedia("(prefers-reduced-motion: reduce)");

interface StackSettings {
  sticky: boolean;
  parallax: boolean;
}

const StackContext = createContext<StackSettings>({ sticky: true, parallax: true });

/* ----------------------------------------------------------------------------------------- shell */

export interface SectionStackProps {
  /** `StackSection`s or blocks, in reading order. Each one slides over the one before it. */
  children: ReactNode;
  /** Corner radius of every sheet, which is also how far each overlaps the last. At most 28 px when the stack is under 640 px wide. @default 48 */
  radius?: number;
  /** Lets sections that ask for it pin while the next one slides over. Off when narrow and under reduced motion. @default true */
  sticky?: boolean;
  /** Ties peeking and drifting objects to the scroll position. @default true */
  parallax?: boolean;
  /** Eyes inside the stack follow the pointer and blink. @default true */
  gaze?: boolean;
  /** Element to render. Use "main" when the stack is the page. @default "div" */
  as?: "div" | "main";
  /** Classes for the root element. */
  className?: string;
}

/** Full-width sheets with round shoulders, each sliding up over the one before. */
export function SectionStack({ children, radius = 48, sticky = true, parallax = true, gaze = true, as: Root = "div", className }: SectionStackProps) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!gaze || !host) return;
    const pairs = new Map<string, Element>();
    const eyes = Array.from(host.querySelectorAll<SVGSVGElement>("[data-eyes]")).flatMap((svg, index) => {
      const group = `${svg.dataset.eyes ?? "eyes"}-${index}`;
      pairs.set(group, svg);
      return Array.from(svg.querySelectorAll<SVGGElement>("[data-pupil]"), (pupil) => ({
        pupil,
        origin: pupil.closest("[data-eye]")?.querySelector("[data-sclera]") ?? svg,
        group,
      }));
    });
    const instance = createGaze({
      host,
      eyes,
      maxOffset: 15,
      seed: "section-stack",
      onLid: (group, closed) => pairs.get(group)?.toggleAttribute("data-blink", closed),
    });
    return () => instance.dispose();
  }, [gaze]);

  return (
    <StackContext.Provider value={{ sticky, parallax }}>
      <Root className={cn("@container relative isolate w-full font-sans", className)} style={{ "--ss-radius": `${radius}px`, background: NIGHT } as CSSProperties}>
        <div ref={hostRef} className="overflow-clip">
          {children}
        </div>
      </Root>
    </StackContext.Provider>
  );
}

/* --------------------------------------------------------------------------------------- section */

export interface StackSectionProps {
  /** Flat background colour of the sheet. */
  color: string;
  /** Text colour on the sheet. @default "#0f1c3f" */
  ink?: string;
  /** Content of the sheet. */
  children?: ReactNode;
  /** Objects sitting behind the next sheet's edge, positioned against the bottom of this one. They rise as the edge enters the screen. */
  peek?: ReactNode;
  /** Pins this sheet while the next one slides over it. @default false */
  sticky?: boolean;
  /** Element to render. @default "section" */
  as?: "section" | "div" | "footer";
  /** Anchor id, for links. */
  id?: string;
  /** Id of the heading that names this section. */
  labelledBy?: string;
  /** Classes for the sheet. */
  className?: string;
}

/** One sheet of the stack. */
export function StackSection({ color, ink = INK, children, peek, sticky = false, as = "section", id, labelledBy, className }: StackSectionProps) {
  const stack = useContext(StackContext);
  const sheetRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const height = useMotionValue(0);
  const view = useMotionValue(0);
  const pins = sticky && stack.sticky;
  const Sheet = (as === "footer" ? motion.footer : as === "div" ? motion.div : motion.section) as typeof motion.div;

  const { scrollYProgress: leaving } = useScroll({ target: endRef, offset: ["start end", "start start"] });
  const { scrollYProgress: arriving } = useScroll({ target: endRef, offset: ["start end", "start 0.7"] });

  /** 0 until the sheet pins, 1 once the next one has covered it. */
  const covered = useTransform([leaving, height, view], ([progress, h, vh]: number[]) => {
    const span = Math.min(h, vh);
    return span > 0 ? clamp((progress * vh - (vh - span)) / span) : 0;
  });
  const y = useTransform([covered, height, view], ([amount, h, vh]: number[]) => -amount * CREEP * Math.min(h, vh));
  const scale = useTransform(covered, (amount) => 1 - amount * SHRINK);
  const rise = useTransform(arriving, (progress) => (stack.parallax ? (1 - progress) * RISE : 0));

  useEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet || !pins) return;
    const reduced = still();
    const release = () => {
      sheet.style.position = "";
      sheet.style.top = "";
      sheet.style.transformOrigin = "";
      height.set(0);
    };
    const measure = () => {
      const h = sheet.offsetHeight;
      const vh = window.innerHeight;
      if (reduced.matches || sheet.offsetWidth < WIDE) return release();
      // A tall sheet pins by its bottom edge; a short one at the top, where a positive offset would push it out of place.
      sheet.style.position = "sticky";
      sheet.style.top = `${Math.min(0, vh - h)}px`;
      sheet.style.transformOrigin = `50% ${h - Math.min(h, vh) / 2}px`;
      view.set(vh);
      height.set(h);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(sheet);
    window.addEventListener("resize", measure);
    reduced.addEventListener("change", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      reduced.removeEventListener("change", measure);
      release();
    };
  }, [pins, height, view]);

  /** A pinned sheet counts as on screen even while covered, so scroll a focused control back out. */
  const reveal = (event: FocusEvent) => {
    const sheet = sheetRef.current;
    const end = endRef.current;
    if (!sheet || !end || sheet.style.position !== "sticky" || !event.target.matches(":focus-visible")) return;
    const box = event.target.getBoundingClientRect();
    const next = end.nextElementSibling;
    if (!next || (box.top >= 0 && next.getBoundingClientRect().top >= box.bottom)) return;
    const natural = end.getBoundingClientRect().top - (sheet.getBoundingClientRect().bottom - (box.top + box.height / 2));
    window.scrollBy({ top: natural - window.innerHeight / 2, behavior: "instant" });
  };

  return (
    <>
      {/* The link target stays in the flow: a pinned sheet counts as already in view. */}
      <div id={id} className={cn("relative top-[calc(var(--ss-r)*-1)] h-0", OVERLAP)} />
      <Sheet
        ref={sheetRef}
        aria-labelledby={labelledBy}
        onFocus={reveal}
        className={cn(
          "relative mt-[calc(var(--ss-r)*-1)] overflow-clip rounded-t-(--ss-r) motion-reduce:transform-none! [&:nth-child(2)]:mt-0 [&:nth-child(2)]:rounded-t-none",
          OVERLAP,
          className,
        )}
        style={{ background: color, color: ink, y, scale }}
      >
        {peek ? (
          <motion.div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 motion-reduce:transform-none!" style={{ y: rise }}>
            {peek}
          </motion.div>
        ) : null}
        <div className="relative">{children}</div>
        <div aria-hidden="true" className="h-(--ss-r)" />
      </Sheet>
      {/* Stays in the flow, so scroll maths is unaffected by pinning. */}
      <div ref={endRef} aria-hidden="true" className="h-0" />
    </>
  );
}

/* ------------------------------------------------------------------------------------ characters */

interface FolderProps {
  name: string;
  shut?: boolean;
  items?: boolean;
  className?: string;
}

/** The folder with eyes: a tabbed back, papers, eyes over the edge and a front flap. */
function Folder({ name, shut = false, items = true, className }: FolderProps) {
  return (
    <div className={cn("relative aspect-square", className)}>
      <span className="absolute top-[26%] left-[5%] h-[14%] w-[40%] rounded-t-[14%] bg-[#1b6fd4]" />
      <span className="absolute inset-x-[5%] top-[34%] bottom-0 rounded-[10%] rounded-tl-none bg-[#1b6fd4]" />
      {items ? (
        <>
          <Letter className="absolute top-[2%] left-[13%] w-[33%] -rotate-12" />
          <Ticket color="#ff6f4e" className="absolute top-[6%] right-[12%] w-[31%] rotate-12" />
        </>
      ) : null}
      <PocketEyes name={name} rim={DEEP} smiling={shut} className="absolute top-[41%] left-[19%] w-[62%]" />
      <span className="absolute inset-x-0 top-[60%] bottom-0 rounded-t-[12%] bg-[#4fb4ff]" />
    </div>
  );
}

/** Asleep, with one eye that can be opened from outside. */
function SleepingFolder({ peek, className }: { peek: MotionValue<number>; className?: string }) {
  const lid = useTransform(peek, (value) => 1 - value);
  return (
    <svg viewBox="0 0 260 190" className={cn("block h-auto overflow-visible", className)} aria-hidden="true" focusable="false">
      <path d="M14 46a16 16 0 0 1 16-16h56q8 0 13 7l9 13h122a16 16 0 0 1 16 16v124H14z" fill={DEEP} />
      <path d="M0 108a18 18 0 0 1 18-18h224a18 18 0 0 1 18 18v82H0z" fill={BLUE} />
      <motion.g style={{ opacity: lid }}>
        <path d="M140 128q22 22 44 0" fill="none" stroke={INK} strokeWidth="9" strokeLinecap="round" />
      </motion.g>
      <path d="M76 128q22 22 44 0" fill="none" stroke={INK} strokeWidth="9" strokeLinecap="round" />
      <motion.g style={{ opacity: peek }}>
        <circle cx="162" cy="126" r="24" fill="#fff" />
        <circle cx="156" cy="128" r="12" fill={INK} />
        <circle cx="160" cy="123" r="4" fill="#fff" />
      </motion.g>
      <path d="M192 22h16l-16 17h16M218-8h22l-22 24h22" fill="none" stroke={CREAM} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** "driftwell" in letters drawn for this component, with eyes living in the bowl of the d. */
function Wordmark() {
  return (
    <div role="img" aria-label="driftwell" className="relative w-full">
      <svg viewBox="0 0 866 172" className="block h-auto w-full" aria-hidden="true" focusable="false">
        <path
          fill="currentColor"
          fillRule="evenodd"
          d="M128 12a12 12 0 0 1 12-12h12a12 12 0 0 1 12 12v146a12 12 0 0 1-12 12H62C25 170 0 146 0 110S25 50 62 50h66zM54 80c-13 0-22 9-22 22v18c0 13 9 22 22 22h62c7 0 12-5 12-12V92c0-7-5-12-12-12z"
        />
        <path d="M54 80h62c7 0 12 5 12 12v38c0 7-5 12-12 12H54c-13 0-22-9-22-22v-18c0-13 9-22 22-22z" fill={DEEP} />
        <g fill="none" stroke="currentColor" strokeWidth="34" strokeLinecap="round" strokeLinejoin="round">
          <path d="M195 153V67M195 104c0-28 22-39 48-36" />
          <path d="M283 153V67" />
          <path d="M347 153V46c0-24 17-31 39-28M329 76h50" />
          <path d="M429 29v94c0 24 13 32 36 29M417 76h42" />
          <path d="M502 67l28 86 28-72 28 72 28-86" />
          <path d="M655 111h86c0-27-18-44-43-44s-43 19-43 43 19 43 45 43c16 0 29-5 38-15" />
          <path d="M790 153V17M845 153V17" />
        </g>
        <circle cx="283" cy="23" r="20" fill="currentColor" />
      </svg>
      <span aria-hidden="true" className="absolute top-[52%] left-[4.45%] w-[9.6%]">
        <PocketEyes name="word" rim={INK} className="w-full" />
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------ hero */

export interface StackLink {
  /** Link text. */
  label: string;
  /** Where it goes. */
  href: string;
}

export interface StackHeroProps {
  /** The one giant word, cut off by the next sheet. */
  word?: string;
  /** The rest of the sentence, on the next sheet. Read as part of the h1. */
  rest?: string;
  /** Small supporting text, set far to the side. */
  lede?: string;
  /** Name shown in the top bar. */
  brand?: string;
  /** Links in the top bar, hidden when narrow. */
  links?: StackLink[];
  /** Filled button under the supporting text. */
  action?: StackLink;
  /** Outlined button beside it. */
  secondary?: StackLink;
  /** Colour of the first sheet. @default "#5533c9" */
  color?: string;
  /** Text colour on the first sheet. @default "#fff8ea" */
  ink?: string;
  /** Colour of the second sheet. @default "#ff8a4c" */
  restColor?: string;
  /** Text colour on the second sheet. @default "#0f1c3f" */
  restInk?: string;
  /** Pins the first sheet while the second slides over the word. @default true */
  sticky?: boolean;
  /** Anchor id of the first sheet. @default "top" */
  id?: string;
}

const NAV: StackLink[] = [
  { label: "The drawers", href: "#drawers" },
  { label: "Ask it", href: "#ask" },
  { label: "Reminders", href: "#reminders" },
];

/** One giant word cut by the next sheet, and the rest of the sentence on that sheet. */
export function StackHero({
  word = "Paper,",
  rest = "put to bed.",
  lede = "Driftwell keeps the bills, warranties and mystery letters. You keep the table.",
  brand = "driftwell",
  links = NAV,
  action = { label: "Try asking it", href: "#ask" },
  secondary = { label: "Where it all is now", href: "#drawers" },
  color = VIOLET,
  ink = CREAM,
  restColor = TANGERINE,
  restInk = INK,
  sticky = true,
  id = "top",
}: StackHeroProps) {
  return (
    <>
      <StackSection
        as="div"
        id={id}
        color={color}
        ink={ink}
        sticky={sticky}
        peek={<Folder name="hero" className="absolute right-[5cqw] bottom-0 w-[44cqw] @[640px]:right-[3cqw] @[640px]:w-[23cqw]" />}
      >
        <header className="flex min-h-22 items-center justify-between gap-4 px-5 @[640px]:px-12">
          <a href={`#${id}`} className={cn("inline-flex min-h-11 items-center rounded-sm text-2xl font-black tracking-[-0.04em]", FOCUS)}>
            {brand}
          </a>
          <nav aria-label={brand} className="hidden gap-7 @[900px]:flex">
            {links.map((link) => (
              <a key={link.label} href={link.href} className={cn("inline-flex min-h-11 items-center rounded-sm text-[15px] font-semibold underline-offset-4 hover:underline", FOCUS)}>
                {link.label}
              </a>
            ))}
          </nav>
          <a href={action.href} className={cn(PILL, "bg-[#fff8ea] text-[#0f1c3f] focus-visible:outline-[#fff8ea]")}>
            {action.label}
          </a>
        </header>
        <div className="px-5 pt-[8cqw] pb-[34cqw] @[640px]:px-10 @[640px]:pb-0">
          <h1 className={cn(DISPLAY, "text-[31cqw] leading-[0.8] text-nowrap @[640px]:text-[27cqw]")}>
            {word}
            <span className="sr-only"> {rest}</span>
          </h1>
        </div>
      </StackSection>
      <StackSection
        as="div"
        color={restColor}
        ink={restInk}
        peek={
          <div className="relative h-0">
            <Letter className="absolute bottom-0 left-[9cqw] w-[17cqw] -rotate-12 @[640px]:bottom-0 @[640px]:w-[9cqw]" />
            <Key color={BLUE} accent={DEEP} className="absolute -bottom-[1cqw] left-[29cqw] w-[15cqw] rotate-12 @[640px]:left-[20cqw] @[640px]:w-[8cqw]" />
            <Envelope className="absolute right-[9cqw] -bottom-[2cqw] w-[19cqw] rotate-6 @[640px]:right-auto @[640px]:left-[30cqw] @[640px]:w-[10cqw]" />
          </div>
        }
      >
        <div className="flex flex-col gap-6 px-5 pt-10 pb-[16cqw] @[640px]:flex-row @[640px]:items-start @[640px]:justify-between @[640px]:px-12 @[640px]:pt-16 @[640px]:pb-[11cqw]">
          <p aria-hidden="true" className={cn(DISPLAY, "text-[15cqw] leading-[0.88] text-nowrap @[640px]:text-[10.5cqw]")}>
            {rest}
          </p>
          <div className="max-w-72 @[640px]:pt-2">
            <p className="text-lg leading-6 font-semibold">{lede}</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <a href={action.href} className={cn(PILL, "bg-[#0f1c3f] text-white focus-visible:outline-[#0f1c3f]")}>
                {action.label}
              </a>
              <a href={secondary.href} className={cn(PILL, "border-2 border-current")}>
                {secondary.label}
              </a>
            </div>
          </div>
        </div>
      </StackSection>
    </>
  );
}

/* --------------------------------------------------------------------------------------- scatter */

export interface StackScatterObject {
  /** Which drawing to use. */
  kind: PocketObjectName;
  /** Small label pill above the drawing. */
  label: string;
  /** Main colour override. */
  color?: string;
  /** Detail colour override. */
  accent?: string;
  /** Left edge, in % of the field, when wide. */
  x: number;
  /** Top edge, in % of the field, when wide. */
  y: number;
  /** Tilt in degrees. */
  tilt?: number;
  /** Place when narrow, in %. Objects without one are hidden under 640 px. */
  narrow?: { x: number; y: number };
}

export interface StackScatterProps {
  /** Headline lines, centred between the objects. */
  heading?: string[];
  /** Small line under the headline. */
  note?: string;
  /** Six to ten objects with labels. @default nine things from around the house */
  objects?: StackScatterObject[];
  /** Colour of the sheet. @default "#ffd23f" */
  color?: string;
  /** Text colour. @default "#0f1c3f" */
  ink?: string;
  /** Pins the sheet while the next slides over it. @default true */
  sticky?: boolean;
  /** Anchor id. @default "drawers" */
  id?: string;
}

const THINGS: StackScatterObject[] = [
  { kind: "letter", label: "fridge door", x: 4, y: 9, tilt: -9, narrow: { x: 5, y: 4 } },
  { kind: "tag", label: "coat pocket", x: 22, y: 3, tilt: 7 },
  { kind: "paycard", label: "other wallet", x: 43, y: 8, tilt: -5 },
  { kind: "key", label: "nobody knows", color: VIOLET, accent: "#34208f", x: 64, y: 2, tilt: 14, narrow: { x: 66, y: 7 } },
  { kind: "snapshot", label: "shoebox", x: 84, y: 11, tilt: 8 },
  { kind: "ticket", label: "a library book", x: 9, y: 79, tilt: 10, narrow: { x: 10, y: 80 } },
  { kind: "envelope", label: "the car, somehow", color: "#ff9fc0", accent: "#7a1f4b", x: 29, y: 85, tilt: -7 },
  { kind: "leaf", label: "under the fern", x: 60, y: 82, tilt: -16 },
  { kind: "letter", label: "mum has it", color: "#bfe6ff", accent: VIOLET, x: 81, y: 76, tilt: 6, narrow: { x: 64, y: 78 } },
];

function ScatterObject({ thing, progress }: { thing: StackScatterObject; progress: MotionValue<number> }) {
  const Art = DRAWINGS[thing.kind];
  const x = useTransform(progress, (value) => (thing.x < 44 ? -1 : 1) * 24 * value);
  const y = useTransform(progress, (value) => (thing.y < 40 ? -1 : 1) * 24 * value);
  const narrow = thing.narrow ?? thing;
  return (
    <motion.li
      className={cn(
        "absolute top-(--ny) left-(--nx) flex w-[26cqw] flex-col items-center gap-2 motion-reduce:transform-none! @[640px]:top-(--y) @[640px]:left-(--x) @[640px]:flex @[640px]:w-[11cqw]",
        !thing.narrow && "hidden",
      )}
      style={{ x, y, "--x": `${thing.x}%`, "--y": `${thing.y}%`, "--nx": `${narrow.x}%`, "--ny": `${narrow.y}%` } as unknown as MotionStyle}
    >
      <span className="rounded-full bg-[#fff8ea] px-3 py-1 text-center text-[13px] leading-4 font-bold text-[#0f1c3f]">{thing.label}</span>
      <span aria-hidden="true" className="block w-[78%]" style={{ rotate: `${thing.tilt ?? 0}deg` }}>
        <Art color={thing.color} accent={thing.accent} />
      </span>
    </motion.li>
  );
}

/** A centred headline with things scattered around it, drifting apart as you scroll. */
export function StackScatter({
  heading = ["It’s in one of", "nine drawers."],
  note = "Or the car. It is quite often the car.",
  objects = THINGS,
  color = BUTTER,
  ink = INK,
  sticky = true,
  id = "drawers",
}: StackScatterProps) {
  const stack = useContext(StackContext);
  const headingId = useId();
  const fieldRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: fieldRef, offset: ["start end", "end start"] });
  const drift = useTransform(scrollYProgress, (value) => (stack.parallax ? value : 0));

  return (
    <StackSection id={id} color={color} ink={ink} sticky={sticky} labelledBy={headingId}>
      <div ref={fieldRef} className="relative grid min-h-[150cqw] place-items-center px-5 @[640px]:min-h-[60cqw]">
        <div className="relative z-10 text-center">
          <h2 id={headingId} className={cn(DISPLAY, "text-[11.5cqw] leading-[0.92] text-nowrap @[640px]:text-[7cqw]")}>
            {heading.map((line) => (
              <span key={line} className="block">
                {line}{" "}
              </span>
            ))}
          </h2>
          <p className="mx-auto mt-4 max-w-72 text-base font-semibold">{note}</p>
        </div>
        <ul className="absolute inset-0 m-0 list-none p-0">
          {objects.map((thing) => (
            <ScatterObject key={thing.label} thing={thing} progress={drift} />
          ))}
        </ul>
      </div>
    </StackSection>
  );
}

/* ------------------------------------------------------------------------------------------- ask */

export interface StackQuestion {
  /** What gets typed into the search pill. */
  question: string;
  /** Headline of the answer card. */
  answer: string;
  /** Line under it. */
  detail: string;
  /** Two short facts that follow the card. */
  facts: [string, string];
}

export interface StackAskProps {
  /** Headline lines. */
  heading?: string[];
  /** Small text under the headline. */
  note?: string;
  /** Questions typed in turn, four seconds each. */
  questions?: StackQuestion[];
  /** Colour of the sheet. @default "#5fdb9f" */
  color?: string;
  /** Text colour. @default "#0f1c3f" */
  ink?: string;
  /** Anchor id. @default "ask" */
  id?: string;
}

const QUESTIONS: StackQuestion[] = [
  {
    question: "the boiler thing",
    answer: "Boiler service record",
    detail: "Last serviced in March. The next one is due in spring.",
    facts: ["Engineer: 555 0142", "Cost last time: $90"],
  },
  {
    question: "when did we paint the hall",
    answer: "Paint receipt, the hall",
    detail: "Two tins of Oat Biscuit, bought one rainy May.",
    facts: ["Half a tin left", "It’s in the shed"],
  },
  {
    question: "is the toaster still covered",
    answer: "Toaster warranty",
    detail: "Covered until October. Keep the crumbs to yourself.",
    facts: ["Receipt attached", "7 months left"],
  },
];

/** A search pill that types a question, then an answer card that rises with eyes behind it. */
export function StackAsk({
  heading = ["Ask like you", "forgot."],
  note = "No file names. Say what you half remember and Driftwell does the rummaging.",
  questions = QUESTIONS,
  color = MINT,
  ink = INK,
  id = "ask",
}: StackAskProps) {
  const headingId = useId();
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState(true);
  const [paused, setPaused] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const typedRef = useRef<HTMLSpanElement>(null);
  const questionsRef = useRef(questions);
  const position = useRef({ index: 0, chars: 0, phase: "type" as "type" | "think" | "hold" });
  const flags = useRef({ paused: false, hover: false, focus: false });
  const syncRef = useRef<() => void>(() => {});

  useEffect(() => {
    questionsRef.current = questions;
  });

  useEffect(() => {
    const stage = stageRef.current;
    const typed = typedRef.current;
    if (!stage || !typed) return;
    const reduced = still();
    let timer = 0;
    let visible = false;
    let primed = false;

    const current = () => {
      const list = questionsRef.current;
      return list[position.current.index % list.length]?.question ?? "";
    };

    /** Does one step and returns how long to wait before the next. */
    const step = () => {
      const at = position.current;
      const text = current();
      if (at.phase === "type") {
        if (at.chars < text.length) {
          at.chars += 1;
          typed.textContent = text.slice(0, at.chars);
          return 45;
        }
        at.phase = "think";
        return 300;
      }
      if (at.phase === "think") {
        at.phase = "hold";
        setShown(true);
        return Math.max(1500, 4000 - text.length * 45 - 300);
      }
      at.index = (at.index + 1) % Math.max(1, questionsRef.current.length);
      at.chars = 0;
      at.phase = "type";
      typed.textContent = "";
      setIndex(at.index);
      setShown(false);
      return duration.slow * 1000;
    };

    const loop = () => {
      timer = window.setTimeout(loop, step());
    };

    const sync = () => {
      const { paused: stopped, hover, focus } = flags.current;
      const run = visible && !document.hidden && !reduced.matches && !stopped && !hover && !focus;
      if (run && !timer) timer = window.setTimeout(loop, 120);
      if (!run && timer) {
        window.clearTimeout(timer);
        timer = 0;
      }
    };
    syncRef.current = sync;

    const onMotion = () => {
      if (reduced.matches) {
        typed.textContent = current();
        position.current.chars = current().length;
        setShown(true);
      }
      sync();
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;
        visible = entry.intersectionRatio >= 0.5;
        // Clear the finished state once, before anyone has had a proper look at it.
        if (!primed && !reduced.matches) {
          primed = true;
          position.current = { index: position.current.index, chars: 0, phase: "type" };
          typed.textContent = "";
          setShown(false);
        }
        sync();
      },
      { threshold: [0, 0.5] },
    );
    observer.observe(stage);
    document.addEventListener("visibilitychange", sync);
    reduced.addEventListener("change", onMotion);
    return () => {
      window.clearTimeout(timer);
      timer = 0;
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      reduced.removeEventListener("change", onMotion);
    };
  }, []);

  const hold = (key: "hover" | "focus", value: boolean) => {
    flags.current[key] = value;
    syncRef.current();
  };

  const entry = questions[index % questions.length];
  const rising = cn("transition-[opacity,translate] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:translate-y-0 motion-reduce:opacity-100 motion-reduce:transition-none", shown ? "translate-y-0 opacity-100" : "translate-y-10 opacity-0");

  return (
    <StackSection
      id={id}
      color={color}
      ink={ink}
      labelledBy={headingId}
      peek={<Folder name="tuck" shut items={false} className="absolute bottom-[4cqw] left-[7cqw] w-[30cqw] @[640px]:bottom-0 @[640px]:w-[20cqw]" />}
    >
      <div className="grid gap-10 px-5 pt-14 pb-[26cqw] @[640px]:grid-cols-[5fr_6fr] @[640px]:gap-12 @[640px]:px-12 @[640px]:pt-20 @[640px]:pb-[9cqw]">
        <div>
          <h2 id={headingId} className={cn(DISPLAY, "text-[13cqw] leading-[0.9] text-nowrap @[640px]:text-[6.6cqw]")}>
            {heading.map((line) => (
              <span key={line} className="block">
                {line}{" "}
              </span>
            ))}
          </h2>
          <p className="mt-5 max-w-72 text-lg leading-6 font-semibold">{note}</p>
          <button
            type="button"
            onClick={() => {
              flags.current.paused = !flags.current.paused;
              setPaused(flags.current.paused);
              syncRef.current();
            }}
            className={cn(PILL, "mt-5 cursor-pointer gap-2 border-2 border-current motion-reduce:hidden")}
          >
            {paused ? <Play aria-hidden="true" className="size-4" /> : <Pause aria-hidden="true" className="size-4" />}
            {paused ? "Play the questions" : "Pause the questions"}
          </button>
          <dl className="sr-only">
            {questions.map((item) => (
              <div key={item.question}>
                <dt>{item.question}</dt>
                <dd>
                  {item.answer}. {item.detail} {item.facts.join(". ")}.
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <div
          ref={stageRef}
          role="group"
          aria-label="Example questions, paused while focused"
          tabIndex={0}
          onPointerEnter={(event) => event.pointerType !== "touch" && hold("hover", true)}
          onPointerLeave={() => hold("hover", false)}
          onFocus={() => hold("focus", true)}
          onBlur={() => hold("focus", false)}
          className={cn("min-w-0 rounded-3xl", FOCUS)}
        >
          <div aria-hidden="true">
            <div className="flex min-h-16 items-center gap-3 rounded-full bg-white py-2 pr-2 pl-5 text-[#0f1c3f]">
              <span className="min-w-0 grow text-[17px] leading-5 font-bold @[640px]:text-xl">
                <span ref={typedRef}>{questions[0]?.question}</span>
                <span className="ml-0.5 inline-block h-5 w-0.5 translate-y-1 bg-[#0f1c3f]" />
              </span>
              <span className="grid size-12 shrink-0 place-items-center rounded-full bg-[#0f1c3f] text-white">
                <Search className="size-5" strokeWidth={3} />
              </span>
            </div>
            <div className="relative mt-[17cqw] @[640px]:mt-[10cqw]">
              <div className={cn("absolute -top-[13cqw] right-[6cqw] w-[30cqw] @[640px]:-top-[7.6cqw] @[640px]:w-[17cqw]", rising)}>
                <PocketEyes name="ask" rim={INK} className="w-full" />
              </div>
              <div className={cn("absolute -top-[18cqw] left-[5cqw] w-[20cqw] @[640px]:-top-[9cqw] @[640px]:w-[10cqw]", rising)}>
                <Tag className="-rotate-12" />
              </div>
              <div className={cn("relative min-h-36 rounded-3xl bg-white p-6 text-[#0f1c3f]", rising)}>
                <p className="text-2xl leading-7 font-black tracking-tight">{entry?.answer}</p>
                <p className="mt-2 text-base leading-6 font-semibold">{entry?.detail}</p>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                {entry?.facts.map((fact, i) => (
                  <p key={i} className={cn("min-h-16 rounded-2xl bg-[#0f1c3f] p-4 text-sm leading-5 font-bold text-white", rising)} style={{ transitionDelay: shown ? `${(i + 1) * 80}ms` : "0ms" }}>
                    {fact}
                  </p>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </StackSection>
  );
}

/* -------------------------------------------------------------------------------------- timeline */

export interface StackTimelineProps {
  /** Headline lines. */
  heading?: string[];
  /** Small text set to the side. */
  note?: string;
  /** Highlighted month, 0 for January to 11 for December. @default 7 */
  month?: number;
  /** Title of the reminder card. */
  reminder?: string;
  /** Line under the title. */
  reminderNote?: string;
  /** Colour of the sheet. @default "#171238" */
  color?: string;
  /** Text colour. @default "#fff8ea" */
  ink?: string;
  /** Anchor id. @default "reminders" */
  id?: string;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const STARS = [
  [6, 4], [17, 55], [29, 5], [46, 22], [52, 9], [63, 33], [72, 8], [90, 44], [96, 12], [38, 47], [8, 62],
];

/** Plays the year once: the marker travels, the card pops, one eye opens and shuts again. */
function useYear(lineRef: RefObject<HTMLDivElement | null>) {
  const travel = useMotionValue(1);
  const pop = useMotionValue(1);
  const eye = useMotionValue(0);

  useEffect(() => {
    const line = lineRef.current;
    if (!line) return;
    const reduced = still();
    const controls: { stop: () => void }[] = [];
    let armed = false;

    const finish = () => {
      controls.splice(0).forEach((control) => control.stop());
      travel.set(1);
      pop.set(1);
      eye.set(0);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (!entry || reduced.matches) return;
        if (entry.intersectionRatio >= 0.6) {
          if (!armed) return;
          armed = false;
          observer.disconnect();
          controls.push(
            animate(travel, 1, { duration: 1.2, ease: ease.inOut }),
            animate(pop, 1, { ...spring.bouncy, delay: 1.2 }),
            animate(eye, [0, 1, 1, 0], { duration: 1.6, times: [0, 0.12, 0.8, 1], delay: 1.45 }),
          );
        } else if (!armed && !entry.isIntersecting) {
          // Rewind only while out of sight.
          armed = true;
          travel.set(0);
          pop.set(0);
        }
      },
      { threshold: [0, 0.6] },
    );
    // The region, not the line: when narrow only part of the line can ever be on screen.
    observer.observe(line.parentElement ?? line);
    reduced.addEventListener("change", finish);
    return () => {
      observer.disconnect();
      reduced.removeEventListener("change", finish);
      finish();
    };
  }, [lineRef, travel, pop, eye]);

  return { travel, pop, eye };
}

/** A night sheet with a year on a line, one month lit, and a character asleep. */
export function StackTimeline({
  heading = ["It naps until", "it matters."],
  note = "One nudge, early enough to do something. No streaks. No guilt.",
  month = 7,
  reminder = "Insurance renews in August",
  reminderNote = "Three weeks’ notice. Shop around if you like.",
  color = NIGHT,
  ink = CREAM,
  id = "reminders",
}: StackTimelineProps) {
  const headingId = useId();
  const lineRef = useRef<HTMLDivElement>(null);
  const { travel, pop, eye } = useYear(lineRef);
  const lit = Math.min(11, Math.max(0, Math.round(month)));
  const share = (lit / 11) * 100;
  const x = useTransform(travel, (value) => `${value * share}%`);
  const scale = useTransform(pop, (value) => 0.8 + value * 0.2);
  const opacity = useTransform(pop, (value) => clamp(value));

  // When the line scrolls sideways, start with the lit month in view.
  useEffect(() => {
    const line = lineRef.current;
    const region = line?.parentElement;
    if (!line || !region) return;
    region.scrollTo({ left: line.offsetLeft + (share / 100) * line.offsetWidth - region.clientWidth / 2, behavior: "instant" });
  }, [share]);

  return (
    <StackSection
      id={id}
      color={color}
      ink={ink}
      labelledBy={headingId}
      peek={<SleepingFolder peek={eye} className="absolute right-[6cqw] bottom-[7cqw] w-[42cqw] @[640px]:bottom-[1cqw] @[640px]:w-[27cqw]" />}
    >
      <svg aria-hidden="true" className="absolute inset-0 size-full">
        {STARS.map(([cx, cy], i) => (
          <circle key={i} className={cn(cy > 8 && cy < 36 && "hidden @[640px]:block")} cx={`${cx}%`} cy={`${cy}%`} r={i % 3 === 0 ? 3.5 : 2} fill={i % 4 === 0 ? BUTTER : BLUE} />
        ))}
      </svg>
      <div className="relative flex flex-col gap-5 px-5 pt-14 @[640px]:flex-row @[640px]:items-end @[640px]:justify-between @[640px]:px-12 @[640px]:pt-20">
        <h2 id={headingId} className={cn(DISPLAY, "text-[13cqw] leading-[0.9] text-nowrap @[640px]:text-[7cqw]")}>
          {heading.map((line) => (
            <span key={line} className="block">
              {line}{" "}
            </span>
          ))}
        </h2>
        <p className="max-w-64 text-lg leading-6 font-semibold">{note}</p>
      </div>
      <div role="region" aria-label="The year at a glance" tabIndex={0} className={cn("relative mt-8 overflow-x-auto rounded-2xl px-5 @[640px]:px-12", FOCUS, "focus-visible:-outline-offset-4")}>
        <div ref={lineRef} className="relative h-52 min-w-[640px] px-7">
          <div className="relative h-full">
            <motion.div
              className="absolute top-2 w-72 -translate-x-1/2 rounded-3xl bg-[#fff8ea] p-4 text-[#0f1c3f] motion-reduce:transform-none! motion-reduce:opacity-100!"
              style={{ left: `clamp(144px, ${share}%, calc(100% - 144px))`, scale, opacity }}
            >
              <p className="text-base leading-5 font-black tracking-tight">{reminder}</p>
              <p className="mt-1 text-sm leading-5 font-semibold">{reminderNote}</p>
            </motion.div>
            <span aria-hidden="true" className="absolute inset-x-0 top-[138px] h-1 rounded-full bg-[#fff8ea]/30" />
            <ol className="m-0 list-none p-0">
              {MONTHS.map((name, i) => (
                <li key={name} aria-current={i === lit ? "date" : undefined} className="absolute top-[132px] flex w-12 -translate-x-1/2 flex-col items-center gap-3" style={{ left: `${(i / 11) * 100}%` }}>
                  <span aria-hidden="true" className="size-4 rounded-full bg-[#4fb4ff]" />
                  <span className={cn("text-sm font-bold", i === lit && "rounded-full bg-[#ff8a4c] px-3 py-0.5 text-[#0f1c3f]")}>{name}</span>
                </li>
              ))}
            </ol>
            <motion.div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-[126px] motion-reduce:hidden" style={{ x }}>
              <span className="absolute -left-3.5 size-7 rounded-full border-4 border-[#fff8ea] bg-[#ff8a4c]" />
            </motion.div>
            {/* The resting marker for reduced motion, where the travelling one is hidden. */}
            <span aria-hidden="true" className="absolute top-[126px] -ml-3.5 hidden size-7 rounded-full border-4 border-[#fff8ea] bg-[#ff8a4c] motion-reduce:block" style={{ left: `${share}%` }} />
          </div>
        </div>
      </div>
      <div className="h-[34cqw] @[640px]:h-[18cqw]" />
    </StackSection>
  );
}

/* ---------------------------------------------------------------------------------------- footer */

export interface StackFooterColumn {
  /** Small heading over the links. */
  title: string;
  /** The links. */
  links: StackLink[];
}

export interface StackFooterProps {
  /** Short line at the top left. */
  tagline?: string;
  /** Link columns above the wordmark. */
  columns?: StackFooterColumn[];
  /** The giant mark at the bottom. @default "driftwell" drawn with eyes in the d */
  wordmark?: ReactNode;
  /** Small print under the wordmark. */
  colophon?: string;
  /** Colour of the sheet. @default "#ff9fc0" */
  color?: string;
  /** Text colour, also the colour of the drawn wordmark. @default "#0f1c3f" */
  ink?: string;
  /** Anchor id. @default "small-print" */
  id?: string;
}

const COLUMNS: StackFooterColumn[] = [
  { title: "Around", links: [{ label: "Top of page", href: "#top" }, { label: "The drawers", href: "#drawers" }] },
  { title: "Doing", links: [{ label: "Ask it", href: "#ask" }, { label: "Reminders", href: "#reminders" }] },
  { title: "Small print", links: [{ label: "This bit", href: "#small-print" }, { label: "Back up", href: "#top" }] },
];

/** Link columns above a giant wordmark. */
export function StackFooter({
  tagline = "For the drawer with the dead batteries in it.",
  columns = COLUMNS,
  wordmark,
  colophon = "Driftwell is a made-up company. Your drawer is real.",
  color = PINK,
  ink = INK,
  id = "small-print",
}: StackFooterProps) {
  return (
    <StackSection as="footer" id={id} color={color} ink={ink}>
      <div className="flex flex-col gap-8 px-5 pt-12 @[640px]:flex-row @[640px]:justify-between @[640px]:px-12 @[640px]:pt-16">
        <p className="max-w-64 text-2xl leading-7 font-black tracking-tight">{tagline}</p>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-10 gap-y-6 @[640px]:grid-cols-3">
          {columns.map((column) => (
            <div key={column.title}>
              <p className="text-sm font-black">{column.title}</p>
              <ul className="m-0 mt-1 list-none p-0">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <a href={link.href} className={cn("inline-flex min-h-11 min-w-11 items-center rounded-sm text-[15px] font-semibold underline-offset-4 hover:underline", FOCUS)}>
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="px-5 pt-10 @[640px]:px-12">{wordmark ?? <Wordmark />}</div>
      <p className="px-5 pt-6 text-sm font-semibold @[640px]:px-12">{colophon}</p>
      <div className="h-6" />
    </StackSection>
  );
}

/* ------------------------------------------------------------------------------------------ page */

export interface SectionStackPageProps {
  /** Corner radius of every sheet. @default 48 */
  radius?: number;
  /** Lets the hero and scatter sheets pin while the next slides over. @default true */
  sticky?: boolean;
  /** Ties peeking and drifting objects to the scroll position. @default true */
  parallax?: boolean;
  /** Element to render. Use "main" when this is the page. @default "div" */
  as?: "div" | "main";
  /** Classes for the root element. */
  className?: string;
}

/** A whole landing page for a made-up home-paperwork app, built from the blocks above. */
export function SectionStackPage({ radius, sticky, parallax, as, className }: SectionStackPageProps) {
  return (
    <SectionStack radius={radius} sticky={sticky} parallax={parallax} as={as} className={className}>
      <StackHero />
      <StackScatter />
      <StackAsk />
      <StackTimeline />
      <StackFooter />
    </SectionStack>
  );
}
