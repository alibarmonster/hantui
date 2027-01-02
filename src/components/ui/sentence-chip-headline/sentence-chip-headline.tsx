"use client";

import {
  Fragment,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { animate, AnimatePresence, motion, useInView, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { Dialog, DropdownMenu } from "radix-ui";
import { Check, Coins, MapPin, Pause, Play, Plug, User, type LucideIcon } from "lucide-react";
import { RollingDigits } from "@/components/ui/rolling-digits/rolling-digits";
import { duration, ease, spring } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** What a chip stands for. Each kind has its own block color. */
export type SentenceChipKind = "person" | "thing" | "place" | "amount";

/** A chip's value. Numbers are formatted with the chip's `format` and roll digit by digit. */
export type SentenceValue = string | number;

/** Chip values by chip name. */
export type SentenceValues = Record<string, SentenceValue>;

export interface SentenceOption {
  /** The value this choice sets. */
  value: SentenceValue;
  /** Text to show instead of the value. */
  label?: string;
  /** Details shown while this choice is the current one. */
  detail?: ReactNode;
}

export interface SentenceChip {
  /** The starting value: the word on the block, or a number. */
  value: SentenceValue;
  /** Sets the block color. */
  kind: SentenceChipKind;
  /** What the chip is about. Every chip with the same `ref` on the page lights up together. */
  ref?: string;
  /** Shown in a small card on hover, focus or tap. */
  detail?: ReactNode;
  /** Other values to choose from. A chip with options opens a menu. */
  options?: readonly (SentenceValue | SentenceOption)[];
  /** Icon inside the block, used at the `inline` size. Each kind has a default. */
  icon?: ReactNode;
  /** Name of the slot for the menu title and screen readers, e.g. "Day". Defaults to the kind. */
  label?: string;
  /** Number format for numeric values, e.g. { style: "currency", currency: "EUR" }. */
  format?: Intl.NumberFormatOptions;
}

export interface SentenceColor {
  /** The block behind the word. */
  block: string;
  /** The word on the block. */
  text: string;
  /** The small square in the upper right corner. */
  corner: string;
}

export interface SentenceStory {
  /** Another sentence. Defaults to the `template` prop. */
  template?: string;
  /** Extra or replaced chips for this story, merged over the `chips` prop. */
  chips?: Record<string, SentenceChip>;
  /** Chip values for this story. */
  values?: SentenceValues;
}

export interface SentenceChipHeadlineProps {
  /** The element that holds the sentence. @default "h2" at the display size, otherwise "p" */
  as?: "h1" | "h2" | "h3" | "h4" | "p" | "div";
  /** The sentence, with chip names in braces: "{who} left {what} on". @default the energy example */
  template?: string;
  /** The chips named in the template. @default the energy example */
  chips?: Record<string, SentenceChip>;
  /** Controlled chip values by name. */
  values?: SentenceValues;
  /** Starting values when uncontrolled. */
  defaultValues?: SentenceValues;
  /** Called with all values, resolved ones included, when a choice is made or a story changes. */
  onValuesChange?: (values: SentenceValues) => void;
  /** Computes values that depend on others, e.g. an amount. Must be pure. */
  resolve?: (values: SentenceValues) => SentenceValues;
  /** `display` for a headline, `line` for rows with the amount at the right edge, `inline` inside body text. @default "display" */
  size?: "display" | "line" | "inline";
  /** Stories to tell one after another, with a pause button. */
  stories?: readonly SentenceStory[];
  /** Milliseconds each story stays. @default 4000 */
  interval?: number;
  /** Your own block, text and corner colors per kind. Check their contrast. */
  colors?: Partial<Record<SentenceChipKind, Partial<SentenceColor>>>;
  /** Locale for numeric values. @default "en-US" */
  locale?: string;
  /** Extra classes for the outer element. */
  className?: string;
}

const COLORS: Record<SentenceChipKind, SentenceColor> = {
  person: { block: "#c5bcff", text: "#24133a", corner: "#e4324f" },
  thing: { block: "#ffbdd6", text: "#3a0f21", corner: "#e4324f" },
  place: { block: "#ffd092", text: "#361a08", corner: "#e4324f" },
  amount: { block: "#c92c49", text: "#fff7f2", corner: "#2a0b16" },
};

const KIND_NAME: Record<SentenceChipKind, string> = { person: "Person", thing: "Thing", place: "Place", amount: "Amount" };
const KIND_ICON: Record<SentenceChipKind, LucideIcon> = { person: User, thing: Plug, place: MapPin, amount: Coins };

const DEFAULT_TEMPLATE = "{who} left {what} on since {when}. That is {cost}.";

const DEVICES = [
  { value: "the heater", kilowatts: 2, detail: "A 2 kW panel heater under the window." },
  { value: "the tea urn", kilowatts: 1.5, detail: "1.5 kW to keep ten liters hot." },
  { value: "the projector", kilowatts: 0.4, detail: "400 W, lamp and fan running." },
];
const DAYS = [
  { value: "Friday", hours: 60, detail: "60 hours until Monday at seven." },
  { value: "Saturday", hours: 36, detail: "36 hours until Monday at seven." },
  { value: "Sunday", hours: 13, detail: "13 hours until Monday at seven." },
];
const PRICE_PER_KWH = 0.26;

const DEFAULT_CHIPS: Record<string, SentenceChip> = {
  who: {
    value: "Theo",
    kind: "person",
    ref: "theo",
    options: [
      { value: "Theo", detail: "Stays late on Fridays and is usually the last one out." },
      { value: "Mira", detail: "Has the desk by the window. Feels the cold first." },
      { value: "Jonah", detail: "In early, out early. Keeps the spare key." },
    ],
  },
  what: { value: "the heater", kind: "thing", ref: "heater", options: DEVICES },
  when: { value: "Friday", kind: "place", label: "Day", ref: "friday", options: DAYS },
  cost: {
    value: 31,
    kind: "amount",
    ref: "cost",
    detail: "At 0.26 euros per kWh, counted until Monday morning.",
    format: { style: "currency", currency: "EUR", maximumFractionDigits: 0 },
  },
};

function defaultResolve(values: SentenceValues): SentenceValues {
  const device = DEVICES.find((item) => item.value === values.what);
  const day = DAYS.find((item) => item.value === values.when);
  return device && day ? { cost: Math.round(device.kilowatts * day.hours * PRICE_PER_KWH) } : {};
}

type Part = { text: string; chip?: string };

/** Splits the template into clusters that never break apart: a chip and its punctuation stay together. */
function parseTemplate(template: string): Part[][] {
  const clusters: Part[][] = [];
  let current: Part[] = [];
  for (const match of template.matchAll(/\{([^{}]+)\}|(\s+)|([^\s{}]+|[{}])/g)) {
    const [, chip, space, word] = match;
    if (space !== undefined) {
      if (current.length) clusters.push(current);
      current = [];
    } else if (chip !== undefined) current.push({ text: `{${chip}}`, chip });
    else current.push({ text: word });
  }
  if (current.length) clusters.push(current);
  return clusters;
}

const toOption = (option: SentenceValue | SentenceOption): SentenceOption => (typeof option === "object" ? option : { value: option });

function numberParts(value: number, format: Intl.NumberFormatOptions | undefined) {
  const safe = Number.isFinite(value) ? value : 0;
  const decimals = format?.maximumFractionDigits ?? (Number.isInteger(safe) ? 0 : 2);
  const options: Intl.NumberFormatOptions = {
    ...format,
    minimumFractionDigits: Math.min(format?.minimumFractionDigits ?? decimals, decimals),
    maximumFractionDigits: decimals,
  };
  return { safe, decimals, options };
}

function chipText(chip: SentenceChip, value: SentenceValue, locale: string) {
  const option = chip.options?.map(toOption).find((item) => item.value === value);
  if (option?.label) return option.label;
  if (typeof value === "string") return value;
  const { safe, options } = numberParts(value, chip.format);
  return new Intl.NumberFormat(locale, options).format(safe);
}

const subscribeMedia = (notify: () => void) => {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
};
const prefersReduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const subscribeVisibility = (notify: () => void) => {
  document.addEventListener("visibilitychange", notify);
  return () => document.removeEventListener("visibilitychange", notify);
};
const isPageVisible = () => document.visibilityState !== "hidden";

/** Every chip on the page that is about the same thing as `source`. */
function relatives(source: Element) {
  const ref = source.getAttribute("data-chip-ref");
  if (!ref) return [];
  return Array.from(source.ownerDocument.querySelectorAll("[data-chip-ref]")).filter((el) => el.getAttribute("data-chip-ref") === ref);
}

function light(source: Element) {
  relatives(source).forEach((el) => el.setAttribute("data-lit", ""));
}

/** Turns the group off, unless another of its chips is still hovered or has keyboard focus. */
function dim(source: Element, leaving = false) {
  const group = relatives(source);
  if (group.some((el) => (!leaving || el !== source) && el.matches(":hover, :focus-visible"))) return;
  group.forEach((el) => el.removeAttribute("data-lit"));
}

const REVEAL = "transition-[clip-path] delay-(--chip-delay) duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none";

type ChipViewProps = ComponentProps<"button"> & {
  chip: SentenceChip;
  value: SentenceValue;
  text: string;
  swatch: SentenceColor;
  interactive: boolean;
  showIcon: boolean;
  locale: string;
  order: number;
};

/** A number laid out like RollingDigits, every digit as wide as a zero, so the block matches the reels above it. */
function DigitCells({ text }: { text: string }) {
  return (
    <span className="inline-block whitespace-nowrap">
      {Array.from(text).map((char, i) => (
        <span key={i} className="relative inline-block">
          {/\d/.test(char) ? (
            <>
              <span className="invisible">0</span>
              <span className="absolute inset-x-0 top-0 text-center">{char}</span>
            </>
          ) : (
            char
          )}
        </span>
      ))}
    </span>
  );
}

/**
 * One chip. The same text is laid out three times in one grid cell, so a long chip wraps the same way
 * in each: the block (with `box-decoration-break: clone`), the plain ink word that shows before the
 * block arrives, and the word on the block.
 */
function ChipView({ chip, value, text, swatch, interactive, showIcon, locale, order, className, style, ...rest }: ChipViewProps) {
  const reduceMotion = useReducedMotion();
  const block = useRef<HTMLSpanElement>(null);
  const width = useRef<number | null>(null);
  const scaleX = useMotionValue(1);
  // The square sits inside the stretching block, so it follows the edge; this keeps it square.
  const counterScale = useTransform(scaleX, (v) => (v > 0 ? 1 / v : 1));

  useLayoutEffect(() => {
    const el = block.current;
    if (!el) return;
    const next = el.offsetWidth;
    const previous = width.current;
    width.current = next;
    if (previous === null || !next || previous === next || reduceMotion) {
      scaleX.jump(1);
      return;
    }
    // Start from the width on screen right now, so a second change halfway through does not jump.
    scaleX.jump((previous * scaleX.get()) / next);
    const controls = animate(scaleX, 1, spring.smooth);
    return () => controls.stop();
  }, [text, reduceMotion, scaleX]);

  useEffect(() => {
    const el = block.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      width.current = el.offsetWidth;
    });
    observer.observe(el);
    const host = el.closest("[data-chip-ref]");
    return () => {
      observer.disconnect();
      if (host?.hasAttribute("data-lit")) dim(host, true);
    };
  }, []);

  const Icon = KIND_ICON[chip.kind];
  const icon = showIcon ? (
    <span aria-hidden="true" className="mr-[0.25em] inline-block size-[0.9em] align-[-0.1em] [&>svg]:size-full">
      {chip.icon ?? <Icon strokeWidth={2} />}
    </span>
  ) : null;
  // A number rolls digit by digit, unless its option gives it words instead.
  const labelled = chip.options?.map(toOption).some((option) => option.value === value && option.label);
  const number = typeof value === "number" && !labelled ? numberParts(value, chip.format) : null;
  const Element = (interactive ? "button" : "span") as "button";

  return (
    <Element
      {...rest}
      type={interactive ? "button" : undefined}
      data-chip-ref={chip.ref}
      style={{ "--chip-delay": `${order * 90}ms`, "--chip-corner": swatch.corner, ...style } as CSSProperties}
      className={cn(
        "group/chip relative inline-grid max-w-[calc(100cqw-0.5em)] rounded-[0.06em] align-baseline whitespace-normal lining-nums tabular-nums [text-align:inherit]",
        interactive &&
          "cursor-pointer outline-none after:absolute after:inset-x-0 after:top-1/2 after:h-11 after:-translate-y-1/2 after:content-[''] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        className,
      )}
    >
      <span className="sr-only">{text}</span>

      <motion.span
        ref={block}
        aria-hidden="true"
        style={{ scaleX }}
        className="col-start-1 row-start-1 block origin-left transition-[filter] duration-150 select-none group-data-lit/chip:drop-shadow-[0_0.08em_0_var(--chip-corner)]"
      >
        <span className={cn("block [clip-path:inset(-0.3em_100%_-0.3em_0)] group-data-shown/sentence:[clip-path:inset(-0.3em_0)] motion-reduce:[clip-path:none]!", REVEAL)}>
          <span
            className="box-decoration-clone bg-no-repeat px-[0.23em]"
            style={{
              backgroundImage: `linear-gradient(${swatch.block}, ${swatch.block})`,
              backgroundSize: "100% 1.12em",
              backgroundPosition: "0 calc(50% + 0.06em)",
            }}
          >
            <span className="invisible">
              {icon}
              {number ? <DigitCells text={text} /> : text}
            </span>
            {/* A zero-width anchor, so the square stays with the last line of a wrapped chip. */}
            <span className="relative inline-block w-0">
              <motion.span
                data-square=""
                style={{ scaleX: counterScale }}
                className="absolute right-[-0.23em] bottom-[0.765em] block size-[max(5px,0.15em)] origin-right"
              >
                <span className="block size-full origin-top-right scale-0 transition-[scale] delay-[calc(var(--chip-delay)+380ms)] duration-200 ease-[cubic-bezier(0.3,1.6,0.5,1)] group-data-shown/sentence:scale-100 motion-reduce:scale-100 motion-reduce:transition-none">
                  <span
                    className="block size-full origin-top-right transition-[scale] duration-200 group-hover/chip:scale-[1.45] group-focus-visible/chip:scale-[1.45] group-data-lit/chip:scale-[1.8] motion-reduce:transition-none"
                    style={{ background: swatch.corner }}
                  />
                </span>
              </motion.span>
            </span>
          </span>
        </span>
      </motion.span>

      {/* Plain words first: this copy is wiped away by the same edge that brings the block. */}
      <span
        aria-hidden="true"
        className={cn(
          "col-start-1 row-start-1 block px-[0.23em] select-none [clip-path:inset(-0.3em_0)] group-data-shown/sentence:[clip-path:inset(-0.3em_0_-0.3em_100%)] motion-reduce:hidden",
          REVEAL,
        )}
      >
        {icon}
        {number ? <DigitCells text={text} /> : text}
      </span>

      <span
        aria-hidden="true"
        className={cn(
          "relative col-start-1 row-start-1 block px-[0.23em] select-none [clip-path:inset(-0.3em_100%_-0.3em_0)] group-data-shown/sentence:[clip-path:inset(-0.3em_0)] motion-reduce:[clip-path:none]!",
          REVEAL,
        )}
        style={{ color: swatch.text }}
      >
        {number ? (
          <>
            {icon}
            <RollingDigits value={number.safe} decimals={number.decimals} format={number.options} locale={locale} animateOnMount={false} className="lining-nums" />
          </>
        ) : (
          <span className="relative block [clip-path:inset(-0.12em_-0.23em)]">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={text}
                className="block"
                initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: "0.8em" }}
                animate={{ opacity: 1, y: "0em" }}
                exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: "-0.8em" }}
                transition={reduceMotion ? { duration: 0 } : { duration: duration.base, ease: ease.out }}
              >
                {icon}
                {text}
              </motion.span>
            </AnimatePresence>
          </span>
        )}
      </span>
    </Element>
  );
}

type Slot = {
  id: string;
  name: string;
  chip: SentenceChip;
  value: SentenceValue;
  text: string;
  options: SentenceOption[] | null;
  detail: ReactNode;
  order: number;
};

type ChipSlotProps = {
  slot: Slot;
  color: SentenceColor;
  describedBy: string | undefined;
  showIcon: boolean;
  locale: string;
  menuOpen: boolean;
  anyMenuOpen: boolean;
  cardOpen: boolean;
  onCardOpen: (element: HTMLElement, chipId: string, name: string) => void;
  onCardClose: () => void;
  onCardCloseSoon: () => void;
  onMenuOpen: (element: HTMLElement, chipId: string, name: string) => void;
  onMenuClose: () => void;
  onPick: (name: string, value: SentenceValue) => void;
};

const isNarrow = () => window.matchMedia("(max-width: 479px)").matches;

const MENU_ITEM =
  "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 font-sans text-[15px] outline-none data-highlighted:bg-[#f5e4dc] focus-visible:ring-2 focus-visible:ring-[#c92c49]";

/** One chip with its pointer, keyboard and menu behavior. */
function ChipSlot({
  slot,
  color,
  describedBy,
  showIcon,
  locale,
  menuOpen,
  anyMenuOpen,
  cardOpen,
  onCardOpen,
  onCardClose,
  onCardCloseSoon,
  onMenuOpen,
  onMenuClose,
  onPick,
}: ChipSlotProps) {
  const reduceMotion = useReducedMotion();
  const pointerKind = useRef("mouse");
  const anchor = useRef<HTMLButtonElement>(null);
  const { id, name, chip, value, text, options, detail, order } = slot;

  const view = (
    <ChipView
      ref={anchor}
      chip={chip}
      value={value}
      text={text}
      swatch={color}
      interactive={Boolean(options || detail)}
      showIcon={showIcon}
      locale={locale}
      order={order}
      data-chip-id={id}
      aria-describedby={describedBy}
      onPointerEnter={(event: PointerEvent<HTMLButtonElement>) => {
        if (event.pointerType === "touch") return;
        light(event.currentTarget);
        if (detail && !anyMenuOpen) onCardOpen(event.currentTarget, id, name);
      }}
      onPointerLeave={(event: PointerEvent<HTMLButtonElement>) => {
        if (event.pointerType === "touch") return;
        dim(event.currentTarget);
        onCardCloseSoon();
      }}
      onPointerDown={(event: PointerEvent<HTMLButtonElement>) => {
        pointerKind.current = event.pointerType;
        // A finger that starts a scroll on a chip must not open its menu; wait for the click.
        if (options && (event.pointerType === "touch" || isNarrow())) event.preventDefault();
      }}
      onClick={(event: MouseEvent<HTMLButtonElement>) => {
        if (options) {
          if (pointerKind.current === "touch" || isNarrow()) onMenuOpen(event.currentTarget, id, name);
        } else if (detail) {
          if (cardOpen && pointerKind.current === "touch") {
            onCardClose();
            dim(event.currentTarget, true);
          } else {
            light(event.currentTarget);
            onCardOpen(event.currentTarget, id, name);
          }
        }
      }}
      onKeyDown={(event: KeyboardEvent<HTMLButtonElement>) => {
        pointerKind.current = "keyboard";
        if (event.key === "Escape") onCardClose();
      }}
      onFocus={(event: FocusEvent<HTMLButtonElement>) => {
        if (!event.currentTarget.matches(":focus-visible")) return;
        light(event.currentTarget);
        if (detail && !anyMenuOpen) onCardOpen(event.currentTarget, id, name);
      }}
      onBlur={(event: FocusEvent<HTMLButtonElement>) => {
        dim(event.currentTarget, true);
        onCardCloseSoon();
      }}
    />
  );

  if (!options) return view;

  return (
    <DropdownMenu.Root
      modal={false}
      open={menuOpen}
      onOpenChange={(next) => {
        if (!next) onMenuClose();
        else if (anchor.current) onMenuOpen(anchor.current, id, name);
      }}
    >
      <DropdownMenu.Trigger asChild>{view}</DropdownMenu.Trigger>
      <AnimatePresence>
        {menuOpen ? (
          <DropdownMenu.Portal forceMount>
            <DropdownMenu.Content forceMount asChild align="start" sideOffset={8} collisionPadding={12}>
              <motion.div
                initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
                transition={{ duration: duration.quick, ease: ease.out }}
                className="z-50 max-h-(--radix-dropdown-menu-content-available-height) min-w-52 origin-(--radix-dropdown-menu-content-transform-origin) overflow-y-auto rounded-xl border border-[#24101a]/15 bg-[#fffaf6] p-1.5 text-[#24101a] shadow-[0_18px_44px_-18px_rgb(36_16_26/0.45)]"
              >
                <DropdownMenu.Label className="px-3 pt-1.5 pb-1 font-mono text-[11px] tracking-[0.12em] text-[#6d4f5b] uppercase">
                  {chip.label ?? KIND_NAME[chip.kind]}
                </DropdownMenu.Label>
                <DropdownMenu.RadioGroup
                  value={String(options.findIndex((item) => item.value === value))}
                  onValueChange={(index) => onPick(name, options[Number(index)].value)}
                >
                  {options.map((option, index) => (
                    <DropdownMenu.RadioItem key={String(option.value)} value={String(index)} className={MENU_ITEM}>
                      <span aria-hidden="true" className="size-2.5 shrink-0" style={{ background: color.block }} />
                      <span className="flex-1">{chipText(chip, option.value, locale)}</span>
                      <DropdownMenu.ItemIndicator>
                        <Check aria-hidden="true" className="size-4" />
                      </DropdownMenu.ItemIndicator>
                    </DropdownMenu.RadioItem>
                  ))}
                </DropdownMenu.RadioGroup>
              </motion.div>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        ) : null}
      </AnimatePresence>
    </DropdownMenu.Root>
  );
}

type Card = { id: string; chip: string; left: number; top: number; width: number; originX: number; originY: number };
type Menu = { id: string; chip: string; sheet: boolean };

export function SentenceChipHeadline({
  as,
  template = DEFAULT_TEMPLATE,
  chips = DEFAULT_CHIPS,
  values,
  defaultValues,
  onValuesChange,
  resolve,
  size = "display",
  stories,
  interval = 4000,
  colors,
  locale = "en-US",
  className,
}: SentenceChipHeadlineProps) {
  const id = useId();
  const reduceMotion = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const sentence = useRef<HTMLDivElement>(null);
  const shown = useInView(sentence, { once: true, amount: 0.4 });
  const onScreen = useInView(root);
  const reduced = useSyncExternalStore(subscribeMedia, prefersReduced, () => false);
  const pageVisible = useSyncExternalStore(subscribeVisibility, isPageVisible, () => true);

  const [storyIndex, setStoryIndex] = useState(0);
  const [picked, setPicked] = useState<SentenceValues>(defaultValues ?? {});
  const [playChoice, setPlayChoice] = useState<boolean | null>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [card, setCard] = useState<Card | null>(null);
  const closeTimer = useRef(0);
  const returnFocus = useRef<HTMLElement | null>(null);

  const storyCount = stories?.length ?? 0;
  const storyAt = storyCount ? storyIndex % storyCount : 0;

  function storyState(index: number, overrides: SentenceValues) {
    const story = stories?.[index];
    const all = story?.chips ? { ...chips, ...story.chips } : chips;
    const base: SentenceValues = {};
    for (const [name, chip] of Object.entries(all)) base[name] = story?.values?.[name] ?? chip.value;
    const chosen = { ...base, ...(values ?? overrides) };
    return { all, chosen, template: story?.template ?? template };
  }

  const resolver = resolve ?? (chips === DEFAULT_CHIPS ? defaultResolve : undefined);
  const state = storyState(storyAt, picked);
  const current: SentenceValues = { ...state.chosen, ...resolver?.(state.chosen) };
  const allChips = state.all;

  function pick(name: string, value: SentenceValue) {
    setCard(null);
    setPlayChoice(false);
    if (current[name] === value) return;
    if (values === undefined) setPicked((previous) => ({ ...previous, [name]: value }));
    const next = { ...state.chosen, [name]: value };
    onValuesChange?.({ ...next, ...resolver?.(next) });
  }

  const playing = playChoice ?? !reduced;
  const running = storyCount > 1 && playing && onScreen && pageVisible && !hovered && !focused && !menu && !card;
  const advance = useRef<() => void>(() => {});
  useLayoutEffect(() => {
    advance.current = () => {
      const next = (storyAt + 1) % storyCount;
      setStoryIndex(next);
      setPicked({});
      if (onValuesChange) {
        const following = storyState(next, {}).chosen;
        onValuesChange({ ...following, ...resolver?.(following) });
      }
    };
  });
  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => advance.current(), Number.isFinite(interval) ? Math.max(1000, interval) : 4000);
    return () => window.clearTimeout(timer);
  }, [running, storyAt, interval]);

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  const cardOpen = card !== null;
  useEffect(() => {
    if (!cardOpen) return;
    const close = () => setCard(null);
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    const onPointer = (event: globalThis.PointerEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target?.closest("[data-sentence-card], [data-chip-id]") || !root.current?.contains(target)) close();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("resize", close);
    };
  }, [cardOpen]);

  function openCard(element: HTMLElement, chipId: string, name: string) {
    window.clearTimeout(closeTimer.current);
    const host = root.current;
    if (!host) return;
    const bounds = host.getBoundingClientRect();
    const box = element.getBoundingClientRect();
    const square = element.querySelector("[data-square]")?.getBoundingClientRect() ?? box;
    const width = Math.min(248, bounds.width);
    const left = Math.max(0, Math.min(square.right - bounds.left - width + 20, bounds.width - width));
    const top = box.bottom - bounds.top + 6;
    setCard({
      id: chipId,
      chip: name,
      left,
      top,
      width,
      originX: square.left + square.width / 2 - bounds.left - left,
      originY: square.top + square.height / 2 - bounds.top - top,
    });
  }

  function closeCardSoon() {
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setCard(null), 140);
  }

  function openMenu(element: HTMLElement, chipId: string, name: string) {
    window.clearTimeout(closeTimer.current);
    setCard(null);
    returnFocus.current = element;
    setMenu({ id: chipId, chip: name, sheet: isNarrow() });
  }

  const clusters = parseTemplate(state.template);
  // Every chip in reading order, with what it shows right now.
  const seen = new Map<string, number>();
  const slots: Slot[] = [];
  const pieces = clusters.map((parts) =>
    parts.map((part) => {
      const chip = part.chip ? allChips[part.chip] : undefined;
      if (!part.chip || !chip) return { text: part.text, slot: null };
      const occurrence = seen.get(part.chip) ?? 0;
      seen.set(part.chip, occurrence + 1);
      const value = current[part.chip] ?? chip.value;
      const options = chip.options?.length ? chip.options.map(toOption) : null;
      const slot: Slot = {
        id: `${part.chip}-${occurrence}`,
        name: part.chip,
        chip,
        value,
        text: chipText(chip, value, locale),
        options,
        detail: options?.find((item) => item.value === value)?.detail ?? chip.detail,
        order: slots.length,
      };
      slots.push(slot);
      return { text: slot.text, slot };
    }),
  );
  const signature = pieces.map((parts) => parts.map((piece) => piece.text).join("")).join(" ");
  const flow = { layout: "position" as const, layoutDependency: signature, transition: { layout: reduceMotion ? { duration: 0 } : spring.smooth } };

  const rendered = pieces.map((parts, index) => {
    if (parts.every((piece) => !piece.slot)) {
      return (
        <motion.span key={index} {...flow} className="inline-block max-w-full [overflow-wrap:anywhere]">
          {parts.map((piece) => piece.text).join("")}
        </motion.span>
      );
    }
    return (
      <motion.span key={index} {...flow} className="inline-block whitespace-nowrap">
        {parts.map((piece, at) =>
          piece.slot ? (
            <ChipSlot
              key={piece.slot.id}
              slot={piece.slot}
              color={{ ...COLORS[piece.slot.chip.kind], ...colors?.[piece.slot.chip.kind] }}
              describedBy={piece.slot.options || piece.slot.detail ? `${id}-${piece.slot.id}` : undefined}
              showIcon={size === "inline"}
              locale={locale}
              menuOpen={menu?.id === piece.slot.id && !menu.sheet}
              anyMenuOpen={menu !== null}
              cardOpen={card?.id === piece.slot.id}
              onCardOpen={openCard}
              onCardClose={() => setCard(null)}
              onCardCloseSoon={closeCardSoon}
              onMenuOpen={openMenu}
              onMenuClose={() => setMenu(null)}
              onPick={pick}
            />
          ) : (
            <motion.span key={at} {...flow} className="inline-block">
              {piece.text}
            </motion.span>
          ),
        )}
      </motion.span>
    );
  });

  // At the line size, an amount that ends the sentence moves to the right edge of the row.
  const last = clusters.at(-1);
  const splitAmount = size === "line" && clusters.length > 1 && last?.some((part) => part.chip && allChips[part.chip]?.kind === "amount");
  const words = (list: ReactNode[]) =>
    list.map((node, index) => (
      <Fragment key={index}>
        {index ? " " : null}
        {node}
      </Fragment>
    ));

  const Tag = as ?? (size === "display" ? "h2" : "p");
  const sheetChip = menu?.sheet ? allChips[menu.chip] : undefined;
  const cardChip = card ? allChips[card.chip] : undefined;
  const cardValue = card && cardChip ? (current[card.chip] ?? cardChip.value) : undefined;
  const cardDetail = cardChip ? (cardChip.options?.map(toOption).find((item) => item.value === cardValue)?.detail ?? cardChip.detail) : null;

  return (
    <div ref={root} className={cn("@container relative w-full", className)}>
      <div
        ref={sentence}
        data-shown={shown ? "" : undefined}
        className="group/sentence"
        onPointerEnter={(event) => {
          if (event.pointerType !== "touch") setHovered(true);
        }}
        onPointerLeave={() => setHovered(false)}
        onFocus={(event) => {
          if (event.target.matches(":focus-visible")) setFocused(true);
        }}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
        }}
      >
        <Tag
          className={cn(
            size === "display" && "text-center font-serif lining-nums text-[clamp(2.25rem,9.8cqw,4.5rem)] leading-[1.22] font-normal tracking-[-0.022em] text-balance",
            size === "line" && "flex flex-wrap items-baseline gap-x-5 border-b border-current/15 py-[0.45em] font-serif lining-nums text-[clamp(1.25rem,4.2cqw,1.875rem)] leading-[1.5] font-normal tracking-[-0.018em]",
            size === "inline" && "leading-[2]",
          )}
        >
          {splitAmount ? (
            <>
              <span className="min-w-0 flex-[1_1_60%]">{words(rendered.slice(0, -1))}</span>{" "}
              <span className="ml-auto">{rendered.at(-1)}</span>
            </>
          ) : size === "line" ? (
            <span className="min-w-0">{words(rendered)}</span>
          ) : (
            words(rendered)
          )}
        </Tag>
      </div>

      {slots.map((slot) =>
        slot.options || slot.detail ? (
          // Read as the chip's description, and kept outside the sentence so the sentence stays clean.
          <span key={slot.id} id={`${id}-${slot.id}`} hidden>
            {slot.chip.label ?? KIND_NAME[slot.chip.kind]}. {slot.detail} {slot.options ? "Press to choose another." : null}
          </span>
        ) : null,
      )}

      {storyCount > 1 ? (
        <div className={cn("mt-4 flex", size === "display" ? "justify-center" : "justify-end")}>
          <button
            type="button"
            onClick={() => setPlayChoice(!playing)}
            aria-label={playing ? "Pause the stories" : "Play the stories"}
            className="inline-flex size-11 cursor-pointer items-center justify-center rounded-full border border-current/45 outline-none transition-transform duration-150 active:scale-95 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            {playing ? <Pause aria-hidden="true" className="size-4" fill="currentColor" /> : <Play aria-hidden="true" className="size-4" fill="currentColor" />}
          </button>
        </div>
      ) : null}

      <AnimatePresence>
        {card && cardChip && cardDetail && cardValue !== undefined ? (
          <motion.div
            key={card.id}
            data-sentence-card=""
            aria-hidden="true"
            onPointerEnter={() => window.clearTimeout(closeTimer.current)}
            onPointerLeave={closeCardSoon}
            style={{ left: card.left, top: card.top, width: card.width, originX: `${card.originX}px`, originY: `${card.originY}px` }}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.06 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.06, transition: { duration: duration.quick } }}
            transition={reduceMotion ? { duration: duration.quick } : spring.snappy}
            className="absolute z-30 bg-[#24101a] p-4 pr-6 ring-1 ring-[#fff4ee]/15 text-left font-sans text-[#fff4ee] shadow-[0_18px_44px_-18px_rgb(36_16_26/0.6)]"
          >
            <span className="absolute top-0 right-0 size-2.5" style={{ background: colors?.[cardChip.kind]?.block ?? COLORS[cardChip.kind].block }} />
            <span className="block font-mono text-[11px] tracking-[0.12em] text-[#d6b9c4] uppercase">{cardChip.label ?? KIND_NAME[cardChip.kind]}</span>
            <span className="mt-1 block font-serif text-2xl leading-tight">{chipText(cardChip, cardValue, locale)}</span>
            <span className="mt-1.5 block text-sm leading-snug">{cardDetail}</span>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <Dialog.Root
        open={Boolean(menu?.sheet)}
        onOpenChange={(next) => {
          if (!next) setMenu(null);
        }}
      >
        <AnimatePresence>
          {menu?.sheet && sheetChip ? (
            <Dialog.Portal forceMount>
              <Dialog.Overlay forceMount asChild>
                <motion.div className="fixed inset-0 z-50 bg-[#12060c]/45" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: duration.base }} />
              </Dialog.Overlay>
              <Dialog.Content
                forceMount
                asChild
                aria-describedby={undefined}
                onOpenAutoFocus={(event) => {
                  event.preventDefault();
                  document.querySelector<HTMLElement>("[data-sentence-sheet] [aria-pressed='true']")?.focus();
                }}
                onCloseAutoFocus={(event) => {
                  event.preventDefault();
                  returnFocus.current?.focus();
                }}
              >
                <motion.div
                  data-sentence-sheet=""
                  initial={reduceMotion ? { opacity: 0 } : { y: "100%" }}
                  animate={reduceMotion ? { opacity: 1 } : { y: "0%" }}
                  exit={reduceMotion ? { opacity: 0 } : { y: "100%" }}
                  transition={{ duration: duration.slow, ease: ease.drawer }}
                  className="fixed inset-x-0 bottom-0 z-50 max-h-[80dvh] overflow-y-auto rounded-t-2xl bg-[#fffaf6] p-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-[#24101a] outline-none"
                >
                  <Dialog.Title className="px-3 pt-3 pb-2 font-mono text-xs tracking-[0.12em] text-[#6d4f5b] uppercase">
                    {sheetChip.label ?? KIND_NAME[sheetChip.kind]}
                  </Dialog.Title>
                  {sheetChip.options?.map(toOption).map((option) => {
                    const active = current[menu.chip] === option.value;
                    return (
                      <button
                        key={String(option.value)}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          pick(menu.chip, option.value);
                          setMenu(null);
                        }}
                        className="flex min-h-13 w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-left font-sans text-base outline-none focus-visible:ring-2 focus-visible:ring-[#c92c49] aria-pressed:bg-[#f5e4dc]"
                      >
                        <span aria-hidden="true" className="size-3 shrink-0" style={{ background: colors?.[sheetChip.kind]?.block ?? COLORS[sheetChip.kind].block }} />
                        <span className="flex-1">{chipText(sheetChip, option.value, locale)}</span>
                        {active ? <Check aria-hidden="true" className="size-4" /> : null}
                      </button>
                    );
                  })}
                </motion.div>
              </Dialog.Content>
            </Dialog.Portal>
          ) : null}
        </AnimatePresence>
      </Dialog.Root>
    </div>
  );
}
