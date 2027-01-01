"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { animate, motion, useMotionValue, useTransform, type MotionStyle } from "motion/react";
import { Check } from "lucide-react";
import { writeClipboard } from "@/lib/clipboard";
import { hexToRgb, mixOklch, type Vec3 } from "@/lib/color";
import { contrastRatio, readableOn } from "@/lib/specimen-palettes";
import { createResident, RESIDENT_CANVAS, type Resident } from "@/lib/swatch-drawer/controller";
import { cn } from "@/lib/utils";

/** How tall a row is: the big neutrals, the tall section colors or the small ones. */
export type SwatchRowSize = "lg" | "md" | "sm";

/** Which way of writing a color is shown first. */
export type SwatchFormat = "hex" | "rgb" | "cmyk";

export interface SwatchColor {
  /** Unique id, used by `openId`. */
  id: string;
  /** Name on the card. */
  name: string;
  /** The color as #rrggbb. */
  hex: string;
  /** One line under the name, on large and tall cards. */
  note?: string;
  /** Strength of each tint strip in percent, mixed with the paper. @default [60, 40, 22, 13] */
  tints?: readonly number[];
}

export interface SwatchRow {
  /** Height of the row. In a "lg" row of three or more, the last card is the narrow accent. */
  size: SwatchRowSize;
  /** Cards from left to right. */
  colors: readonly SwatchColor[];
}

export interface SwatchCopy {
  /** Id of the color the value came from. */
  colorId: string;
  /** What was copied. */
  kind: SwatchFormat | "tint";
  /** The text now on the clipboard. */
  value: string;
}

export interface SwatchDrawerBoardProps {
  /** The color system, row by row. Defaults to 18 sample colors. */
  rows?: readonly SwatchRow[];
  /** Controlled open card, or null for none. */
  openId?: string | null;
  /** Starting open card when uncontrolled. @default null */
  defaultOpenId?: string | null;
  /** Called when a card should open, or with null when all should close. */
  onOpenChange?: (openId: string | null) => void;
  /** Which value is listed first on every card. @default "hex" */
  format?: SwatchFormat;
  /** Show the little solid that hops to the open card. @default true */
  resident?: boolean;
  /** Called after a value or a tint is copied. */
  onCopy?: (copy: SwatchCopy) => void;
  /** Color of the board as #rrggbb. Tints are mixed with it. @default "#f0eee9" */
  paper?: string;
  /** Heading above the board. @default "Every color, numbered and measured." */
  title?: ReactNode;
  /** Text at the top right. Defaults to the number of colors. */
  meta?: ReactNode;
  /** Additional classes for the wrapper. */
  className?: string;
}

const DEFAULT_ROWS: readonly SwatchRow[] = [
  {
    size: "lg",
    colors: [
      { id: "chalk", name: "Chalk", hex: "#f7f5ef", note: "The ground. Pages and sheets" },
      { id: "basalt", name: "Basalt", hex: "#15161b", note: "Type and fine rules" },
      { id: "iris", name: "Iris", hex: "#5a36e8", note: "The one accent" },
    ],
  },
  {
    size: "md",
    colors: [
      { id: "canvas", name: "Canvas", hex: "#c2440e" },
      { id: "insight", name: "Insight", hex: "#0f766e" },
      { id: "circuit", name: "Circuit", hex: "#1d55d6" },
      { id: "grove", name: "Grove", hex: "#3c7a22" },
      { id: "ledger", name: "Ledger", hex: "#86269e" },
      { id: "relay", name: "Relay", hex: "#c01f55" },
    ],
  },
  {
    size: "sm",
    colors: [
      { id: "sky", name: "Sky", hex: "#86c1ee" },
      { id: "mint", name: "Mint", hex: "#4cc3a0" },
      { id: "clay", name: "Clay", hex: "#c98a56" },
      { id: "peach", name: "Peach", hex: "#f5a78c" },
      { id: "sun", name: "Sun", hex: "#f4c22b" },
      { id: "orchid", name: "Orchid", hex: "#dd74bd" },
      { id: "heather", name: "Heather", hex: "#a595d4" },
      { id: "lime", name: "Lime", hex: "#a9ca45" },
      { id: "coral", name: "Coral", hex: "#f27a7c" },
    ],
  },
];

const TINTS = [60, 40, 22, 13] as const;
const COPIED_MS = 1400;
const CLOSE_MS = 220;
const LABELS: Record<SwatchFormat, string> = { hex: "Hex", rgb: "RGB", cmyk: "CMYK" };
const HEIGHTS: Record<SwatchRowSize, string> = {
  lg: "@[46rem]/board:h-37 @[46rem]/board:pointer-coarse:h-48",
  md: "@[46rem]/board:h-64",
  sm: "@[46rem]/board:h-34 @[46rem]/board:pointer-coarse:h-48",
};

const round2 = (value: number) => Math.round(value * 100) / 100;

const toHex = (rgb: Vec3) => `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`;

const shade = (rgb: Vec3, toward: number, amount: number) =>
  rgb.map((c) => c + (toward - c) * amount) as Vec3;

/** The text color on a fill: the fill's own dark, white or black, whichever reads best. */
function inkOn(hex: string): string {
  const own = toHex(shade(hexToRgb(hex), 0, 0.8));
  const dark = contrastRatio(own, hex);
  const white = contrastRatio("#ffffff", hex);
  if (dark >= 4.5 && dark >= white) return own;
  return white >= 4.5 ? "#ffffff" : readableOn(hex);
}

/** The resident's body color: a card's own, pushed apart from the paper or from black. */
function bodyOf(hex: string, paper: string): Vec3 {
  const rgb = hexToRgb(hex);
  if (contrastRatio(hex, paper) < 1.6) return shade(rgb, 0, 0.28);
  return contrastRatio(hex, "#000000") < 1.5 ? shade(rgb, 255, 0.16) : rgb;
}

function cmykOf([r, g, b]: Vec3): number[] {
  const key = 1 - Math.max(r, g, b) / 255;
  if (key >= 1) return [0, 0, 0, 100];
  return [...[r, g, b].map((c) => (1 - c / 255 - key) / (1 - key)), key].map((part) => Math.round(part * 100));
}

/** What a card shows and what it copies, per format. */
function valuesOf(hex: string): Record<SwatchFormat, { shown: string; copied: string }> {
  const rgb = hexToRgb(hex);
  const full = toHex(rgb).toUpperCase();
  const cmyk = cmykOf(rgb);
  return {
    hex: { shown: full.slice(1), copied: full },
    rgb: { shown: rgb.join(" "), copied: `rgb(${rgb.join(", ")})` },
    cmyk: { shown: cmyk.join(" "), copied: `cmyk(${cmyk.map((part) => `${part}%`).join(", ")})` },
  };
}

interface Layout {
  /** Flex grow while closed. */
  weight: number;
  /** Flex grow while open. */
  openGrow: number;
  /** Share of the open card taken by the tint strips. */
  strip: number;
}

/** Flex numbers of a row: the open card takes about 2.1 times its share, its neighbors pay. */
function layoutRow(size: SwatchRowSize, count: number): Layout[] {
  const weights = Array.from({ length: count }, (_, i) => (size === "lg" && count > 2 && i < count - 1 ? 3.3 : 1));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return weights.map((weight) => {
    if (count === 1) return { weight, openGrow: weight, strip: 0.4 };
    const share = weight / total;
    // Nine small cards need a wider drawer than six tall ones.
    const open = Math.min(share * (size === "sm" ? 2.5 : 2.1), share + 0.22);
    return {
      weight,
      openGrow: round2((open * (total - weight)) / (1 - open)),
      strip: round2(Math.min(0.6, 1 - share / open)),
    };
  });
}

interface CardProps {
  color: SwatchColor;
  number: string;
  size: SwatchRowSize;
  shape: number;
  layout: Layout;
  paper: string;
  format: SwatchFormat;
  open: boolean;
  focusable: boolean;
  copiedKey: string | null;
  onEnter: (id: string) => void;
  onPress: (id: string, viaPointer: boolean) => void;
  onKey: (event: KeyboardEvent<HTMLButtonElement>, id: string) => void;
  onKeyboardFocus: (id: string, visible: boolean) => void;
  onCopy: (color: SwatchColor, kind: SwatchCopy["kind"], value: string, key: string) => void;
}

function SwatchCard({
  color,
  number,
  size,
  shape,
  layout,
  paper,
  format,
  open,
  focusable,
  copiedKey,
  onEnter,
  onPress,
  onKey,
  onKeyboardFocus,
  onCopy,
}: CardProps) {
  const drawerId = useId();
  const touchRef = useRef(false);
  const { weight, openGrow, strip } = layout;
  // One number drives the width, the drawer and the face, so they can never disagree.
  const openness = useMotionValue(open ? 1 : 0);
  const grow = useTransform(openness, (p) => round2(weight + (openGrow - weight) * p));

  useEffect(() => {
    const target = open ? 1 : 0;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) openness.jump(target);
    // No bounce: flex-grow must not overshoot below zero, and a retarget keeps its speed.
    else animate(openness, target, { type: "spring", duration: 0.42, bounce: 0 });
  }, [open, openness]);

  useEffect(() => () => openness.stop(), [openness]);

  const ink = inkOn(color.hex);
  const values = valuesOf(color.hex);
  const order: SwatchFormat[] = [format, ...(["hex", "rgb", "cmyk"] as const).filter((kind) => kind !== format)];
  const tints = (color.tints ?? TINTS).filter(Number.isFinite).map((t) => Math.min(100, Math.max(0, t)));
  const ground = hexToRgb(paper);
  const small = size === "sm";

  return (
    <motion.div
      data-swatch={color.id}
      data-shape={shape}
      data-body={bodyOf(color.hex, paper).map(Math.round).join(",")}
      data-strip={strip}
      onPointerEnter={(event: PointerEvent<HTMLDivElement>) => {
        if (event.pointerType !== "touch") onEnter(color.id);
      }}
      style={
        {
          flexGrow: grow,
          "--p": openness,
          "--f": `${round2(strip * 100)}%`,
          backgroundColor: color.hex,
          color: ink,
        } as MotionStyle
      }
      className={cn(
        "relative min-w-0 overflow-hidden rounded-[6px] @[46rem]/board:basis-0",
        contrastRatio(color.hex, paper) < 1.25 && "shadow-[inset_0_0_0_1px_rgb(0_0_0/0.12)]",
        HEIGHTS[size],
      )}
    >
      <div className="@container/face relative flex flex-col justify-between gap-3 p-2.5 @[46rem]/board:absolute @[46rem]/board:inset-y-0 @[46rem]/board:left-0 @[46rem]/board:[right:calc(var(--p)*var(--f))]">
        <button
          type="button"
          data-cover=""
          tabIndex={focusable ? 0 : -1}
          aria-expanded={open}
          aria-controls={drawerId}
          aria-label={`${color.name}, color ${number}${color.note ? `. ${color.note}` : ""}`}
          onPointerDown={(event) => {
            touchRef.current = event.pointerType === "touch";
          }}
          onClick={(event) => onPress(color.id, event.detail > 0 && !touchRef.current)}
          onKeyDown={(event) => onKey(event, color.id)}
          onFocus={(event) => onKeyboardFocus(color.id, event.currentTarget.matches(":focus-visible"))}
          className="absolute inset-0 rounded-[6px] focus-visible:ring-2 focus-visible:ring-current focus-visible:ring-inset"
        />

        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none relative flex items-start justify-between gap-2",
            small && "@[46rem]/board:justify-end",
          )}
        >
          <div className={cn("min-w-0", small && "@[46rem]/board:hidden")}>
            <p className="text-base leading-tight font-medium break-words @[8rem]/face:text-lg">{color.name}</p>
            {color.note && !small && <p className="mt-0.5 text-[11px] leading-snug">{color.note}</p>}
          </div>
          <span className={cn("leading-tight tabular-nums", small ? "text-[11px] font-medium" : "text-base @[8rem]/face:text-lg")}>
            {number}
          </span>
        </div>

        <div className="relative">
          {small && (
            <p
              aria-hidden="true"
              className="pointer-events-none hidden truncate pb-1 text-[11px] font-medium @[46rem]/board:block"
            >
              {color.name}
            </p>
          )}
          <ul className="grid grid-cols-3 gap-x-2 border-t border-current/30 pt-1 @[46rem]/board:grid-cols-1">
            {order.map((kind, i) => {
              const key = `${color.id}:${kind}`;
              return (
                <li key={kind} className={cn("min-w-0", i > 0 && "@[46rem]/board:@max-[5.75rem]/face:hidden")}>
                  <button
                    type="button"
                    tabIndex={open ? 0 : -1}
                    aria-label={`Copy ${LABELS[kind]} of ${color.name}: ${values[kind].copied}`}
                    onClick={() => onCopy(color, kind, values[kind].copied, key)}
                    className="flex min-h-11 w-full flex-col justify-center rounded-[3px] text-left text-[10px] leading-[14px] tabular-nums underline-offset-2 hover:underline focus-visible:ring-1 focus-visible:ring-current @[46rem]/board:min-h-[18px] @[46rem]/board:flex-row @[46rem]/board:items-center @[46rem]/board:justify-start @[46rem]/board:pointer-coarse:min-h-10"
                  >
                    <span className="shrink-0 @[46rem]/board:w-9 @[46rem]/board:@max-[5.75rem]/face:hidden">{LABELS[kind]}</span>
                    <span className="truncate font-medium">{copiedKey === key ? "Copied" : values[kind].shown}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <div
        id={drawerId}
        data-drawer=""
        inert={!open}
        className="relative h-[calc(var(--p)*6rem)] overflow-hidden @[46rem]/board:absolute @[46rem]/board:inset-y-0 @[46rem]/board:right-0 @[46rem]/board:h-auto @[46rem]/board:w-(--f) @[46rem]/board:[translate:calc((1_-_var(--p))*100%)_0]"
      >
        <div className="flex h-24 @[46rem]/board:h-full">
          {tints.map((tint, i) => {
            const hex = toHex(mixOklch(ground, hexToRgb(color.hex), tint / 100));
            const key = `${color.id}:tint:${i}`;
            return (
              <button
                key={key}
                type="button"
                aria-label={`Copy the ${tint}% tint of ${color.name}: ${hex.toUpperCase()}`}
                onClick={() => onCopy(color, "tint", hex.toUpperCase(), key)}
                style={{ backgroundColor: hex, color: inkOn(hex) }}
                className="flex min-w-0 flex-1 flex-col items-center gap-1 pt-2.5 text-[11px] font-medium tabular-nums focus-visible:ring-2 focus-visible:ring-current focus-visible:ring-inset"
              >
                {tint}
                {copiedKey === key && <Check className="size-3.5" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </div>
    </motion.div>
  );
}

export function SwatchDrawerBoard({
  rows = DEFAULT_ROWS,
  openId,
  defaultOpenId = null,
  onOpenChange,
  format = "hex",
  resident = true,
  onCopy,
  paper = "#f0eee9",
  title = "Every color, numbered and measured.",
  meta,
  className,
}: SwatchDrawerBoardProps) {
  const [inner, setInner] = useState<string | null>(defaultOpenId);
  const [cursor, setCursor] = useState<string | null>(null);
  const [copied, setCopied] = useState<{ key: string | null; message: string }>({ key: null, message: "" });
  const [cheers, setCheers] = useState(0);

  const filled = rows.filter((row) => row.colors.length > 0);
  const ids = filled.flatMap((row) => row.colors.map((color) => color.id));
  const requested = openId !== undefined ? openId : inner;
  const open = requested !== null && ids.includes(requested) ? requested : null;
  const focusId = cursor !== null && ids.includes(cursor) ? cursor : (open ?? ids[0]);
  const lastId = ids.at(-1) ?? null;
  const idsKey = ids.join("|");

  const boardRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const snoreRef = useRef<HTMLSpanElement>(null);
  const residentRef = useRef<Resident | null>(null);
  const closeTimer = useRef<number | undefined>(undefined);
  const copyTimer = useRef<number | undefined>(undefined);
  const mountedRef = useRef(true);
  const latest = useRef({ open, controlled: openId !== undefined, onOpenChange });

  useEffect(() => {
    latest.current = { open, controlled: openId !== undefined, onOpenChange };
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      window.clearTimeout(closeTimer.current);
      window.clearTimeout(copyTimer.current);
    };
  }, []);

  useEffect(() => {
    const board = boardRef.current;
    const layer = layerRef.current;
    const canvas = canvasRef.current;
    const shadow = shadowRef.current;
    const snore = snoreRef.current;
    if (!resident || !board || !layer || !canvas || !shadow || !snore) return;
    const controller = createResident({ board, layer, canvas, shadow, snore });
    residentRef.current = controller;
    return () => {
      controller.dispose();
      residentRef.current = null;
    };
  }, [resident]);

  useEffect(() => {
    residentRef.current?.moveTo(open, lastId);
  }, [open, lastId, idsKey, paper, resident]);

  useEffect(() => {
    if (cheers > 0) residentRef.current?.cheer();
  }, [cheers]);

  function setOpen(next: string | null) {
    window.clearTimeout(closeTimer.current);
    // Always hand React the newest target: in a fast sweep the ref can be a render behind, and
    // React drops a repeat by itself.
    if (!latest.current.controlled) setInner(next);
    if (next !== latest.current.open) latest.current.onOpenChange?.(next);
    latest.current.open = next;
  }

  function press(id: string, viaPointer: boolean) {
    // A mouse has already opened the card by hovering; a tap or a key toggles it.
    setOpen(!viaPointer && latest.current.open === id ? null : id);
  }

  function keyboardFocus(id: string, visible: boolean) {
    setCursor(id);
    // A tap focuses too, but must be left to the click, or it would close what focus just opened.
    if (visible) setOpen(id);
  }

  function move(event: KeyboardEvent<HTMLButtonElement>, id: string) {
    const board = boardRef.current;
    if (!board || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const row = filled.findIndex((candidate) => candidate.colors.some((color) => color.id === id));
    const at = ids.indexOf(id);
    const covers = [...board.querySelectorAll<HTMLButtonElement>("[data-cover]")];
    const own = covers[at];
    // In one column the rows run into each other, so up and down are previous and next.
    const drawer = own?.closest("[data-swatch]")?.querySelector<HTMLElement>("[data-drawer]");
    const stacked = (drawer?.offsetTop ?? 0) > 1;
    const before = filled.slice(0, Math.max(0, row)).reduce((sum, item) => sum + item.colors.length, 0);
    let next = at;
    if (event.key === "ArrowLeft" || (stacked && event.key === "ArrowUp")) next = at - 1;
    else if (event.key === "ArrowRight" || (stacked && event.key === "ArrowDown")) next = at + 1;
    else if (event.key === "Home") next = before;
    else if (event.key === "End") next = before + (filled[row]?.colors.length ?? 1) - 1;
    else {
      const to = row + (event.key === "ArrowUp" ? -1 : 1);
      if (to < 0 || to >= filled.length) return;
      const start = filled.slice(0, to).reduce((sum, item) => sum + item.colors.length, 0);
      const middle = (element: Element) => {
        const rect = element.getBoundingClientRect();
        return rect.left + rect.width / 2;
      };
      const x = own ? middle(own) : 0;
      next = start;
      for (let i = start; i < start + filled[to].colors.length; i++) {
        if (covers[i] && covers[next] && Math.abs(middle(covers[i]) - x) < Math.abs(middle(covers[next]) - x)) next = i;
      }
    }
    next = Math.min(ids.length - 1, Math.max(0, next));
    covers[next]?.focus();
    setCursor(ids[next]);
    setOpen(ids[next]);
  }

  function onBoardKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Escape" || latest.current.open === null) return;
    const target = event.target as HTMLElement;
    target.closest("[data-swatch]")?.querySelector<HTMLButtonElement>("[data-cover]")?.focus();
    setOpen(null);
  }

  function onBoardBlur(event: FocusEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(null);
  }

  function say(key: string | null, message: string) {
    window.clearTimeout(copyTimer.current);
    setCopied({ key, message });
    copyTimer.current = window.setTimeout(() => setCopied({ key: null, message: "" }), COPIED_MS);
  }

  function copy(color: SwatchColor, kind: SwatchCopy["kind"], value: string, key: string) {
    writeClipboard(value).then(
      () => {
        if (!mountedRef.current) return;
        say(key, `${color.name}: ${value} copied`);
        setCheers((count) => count + 1);
        onCopy?.({ colorId: color.id, kind, value });
      },
      () => {
        if (mountedRef.current) say(null, "Copy failed");
      },
    );
  }

  return (
    <div className={cn("@container/board w-full max-w-6xl", className)}>
      <div
        ref={boardRef}
        onKeyDown={onBoardKeyDown}
        onBlur={onBoardBlur}
        onPointerEnter={() => window.clearTimeout(closeTimer.current)}
        onPointerLeave={(event) => {
          if (event.pointerType === "touch") return;
          window.clearTimeout(closeTimer.current);
          // A short grace, so slipping off the edge and back does not wake the whole board.
          closeTimer.current = window.setTimeout(() => setOpen(null), CLOSE_MS);
        }}
        style={{ backgroundColor: paper, color: inkOn(paper) }}
        className="relative isolate overflow-clip rounded-xl p-3 @[46rem]/board:p-5"
      >
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 pb-4">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold">{title}</h3>
            <p className="text-xs">Each card is set in whatever reads best on it. Hex, RGB and CMYK at its foot.</p>
          </div>
          <div className="text-xs font-medium">{meta ?? `${ids.length} ${ids.length === 1 ? "color" : "colors"}`}</div>
        </header>

        <div className="flex flex-col gap-1.5">
          {filled.map((row, r) => {
            const layouts = layoutRow(row.size, row.colors.length);
            const start = filled.slice(0, r).reduce((sum, item) => sum + item.colors.length, 0);
            return (
              <div key={r} className="flex flex-col gap-1.5 @[46rem]/board:flex-row">
                {row.colors.map((color, i) => (
                  <SwatchCard
                    key={color.id}
                    color={color}
                    number={String(start + i + 1).padStart(2, "0")}
                    size={row.size}
                    shape={(start + i + 2) % 5}
                    layout={layouts[i]}
                    paper={paper}
                    format={format}
                    open={open === color.id}
                    focusable={focusId === color.id}
                    copiedKey={copied.key}
                    onEnter={setOpen}
                    onPress={press}
                    onKey={move}
                    onKeyboardFocus={keyboardFocus}
                    onCopy={copy}
                  />
                ))}
              </div>
            );
          })}
        </div>

        {resident && (
          <div ref={layerRef} aria-hidden="true" className="pointer-events-none absolute inset-0">
            <div ref={shadowRef} className="absolute top-0 left-0 rounded-[50%] bg-black opacity-0" />
            <canvas
              ref={canvasRef}
              style={{ width: RESIDENT_CANVAS, height: RESIDENT_CANVAS }}
              className="absolute top-0 left-0 opacity-0"
            />
            <span ref={snoreRef} className="absolute top-0 left-0 text-xs font-semibold italic opacity-0">
              z<span className="relative -top-1 text-[10px]">z</span>
            </span>
          </div>
        )}
        <span role="status" className="sr-only">
          {copied.message}
        </span>
      </div>
    </div>
  );
}
