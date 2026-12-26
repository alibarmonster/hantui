"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type RefObject,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { HalftoneRibbon } from "@/components/ui/halftone-ribbon/halftone-ribbon";
import { writeClipboard } from "@/lib/clipboard";
import { hexToRgb, rgbToOklch } from "@/lib/color";
import { duration, ease, spring } from "@/lib/motion";
import {
  contrastRatio,
  readableOn,
  specimenPalette,
  specimenPalettes,
  type SpecimenPalette,
} from "@/lib/specimen-palettes";
import { cn } from "@/lib/utils";

/** One of the five color roles of a palette. */
export type SpecimenRole = "background" | "surface" | "primary" | "accent" | "text";

/** How color values are written. */
export type SpecimenFormat = "hex" | "rgb" | "oklch";

/** What the art slot receives. */
export interface SpecimenArtContext {
  /** The palette of the poster. */
  palette: SpecimenPalette;
  /** Point in the loop, 0 to 1, once the scrubber holds one. Undefined lets the art play. */
  progress: number | undefined;
  /** The role whose row is hovered or focused, or null. */
  highlight: SpecimenRole | null;
}

/** One label and value line above the scrubber. */
export interface SpecimenFact {
  /** Short label, shown in small capitals. */
  label: string;
  /** Its value. */
  value: ReactNode;
}

export interface PaletteSpecimenPosterProps extends Omit<ComponentProps<"article">, "children" | "onCopy"> {
  /** The palette on show. @default the Inkwell specimen palette */
  palette?: SpecimenPalette;
  /** Number of this palette in its set, from 1. @default 1 */
  index?: number;
  /** Size of the set. @default 12 */
  total?: number;
  /** Draws the art. Defaults to a Halftone Ribbon in the palette. */
  art?: (context: SpecimenArtContext) => ReactNode;
  /** Label and value lines above the scrubber. */
  facts?: readonly SpecimenFact[];
  /** Length of the art's loop in seconds. Set it to show the scrubber. */
  loop?: number;
  /** Controlled point in the loop, 0 to 1. */
  progress?: number;
  /** Starting point when uncontrolled. Leave it out to let the art play until it is scrubbed. */
  defaultProgress?: number;
  /** Called while the scrubber moves. */
  onProgressChange?: (progress: number) => void;
  /** How the values in the rows are written. A click always copies hex. @default "hex" */
  format?: SpecimenFormat;
  /** Let the rows melt into each other instead of meeting at a hard edge. @default false */
  blend?: boolean;
  /** Controlled contrast chips: the ratio of the Text color on each fill. */
  showContrast?: boolean;
  /** Whether the contrast chips start on. @default false */
  defaultShowContrast?: boolean;
  /** Called when the contrast toggle is pressed. */
  onShowContrastChange?: (show: boolean) => void;
  /** Where "Try it" sets the CSS variables: an element ref or a CSS selector. Without it and `onApply` the button is hidden. */
  target?: RefObject<HTMLElement | null> | string;
  /** Called after a value is copied. */
  onCopy?: (role: SpecimenRole, hex: string) => void;
  /** Called when the palette is tried on. */
  onApply?: (palette: SpecimenPalette) => void;
}

const ROLES: readonly { role: SpecimenRole; label: string }[] = [
  { role: "background", label: "Background" },
  { role: "surface", label: "Surface" },
  { role: "primary", label: "Primary" },
  { role: "accent", label: "Accent" },
  { role: "text", label: "Text" },
];

const ROW = 64;
const GROWTH = 12;
const COPIED_MS = 1600;
const FADE_MS = 400;
const MAX_LIVE = 12;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** Black or the palette's own color, whichever keeps 4.5:1 on `fill`. */
const inkOn = (fill: string, preferred: string) =>
  contrastRatio(preferred, fill) >= 4.5 ? preferred : readableOn(fill);

function formatColor(hex: string, format: SpecimenFormat): string {
  if (format === "hex") return hex.toUpperCase();
  if (format === "rgb") return hexToRgb(hex).join(" ");
  const [lightness, chroma, hue] = rgbToOklch(hexToRgb(hex));
  const degrees = chroma < 0.001 ? 0 : Math.round((hue * 180) / Math.PI + 360) % 360;
  return `${(lightness * 100).toFixed(1)}% ${chroma.toFixed(3)} ${degrees}`;
}

const clockLabel = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0")}.${Math.floor((seconds * 10) % 10)}`;

/* ------------------------------------------------------------------------------- try it on */

/** Sets the palette as CSS variables and returns what puts the element back exactly as it was. */
function applyPalette(element: HTMLElement, palette: SpecimenPalette): () => void {
  const values: Record<string, string> = {
    "--background": palette.background,
    "--foreground": palette.text,
    "--card": palette.surface,
    "--card-foreground": palette.text,
    "--primary": palette.primary,
    "--primary-foreground": inkOn(palette.primary, palette.text),
    "--accent": palette.accent,
    "--accent-foreground": readableOn(palette.accent),
  };
  const hadStyle = element.hasAttribute("style");
  const before = Object.keys(values).map(
    (name) => [name, element.style.getPropertyValue(name), element.style.getPropertyPriority(name)] as const,
  );
  for (const [name, value] of Object.entries(values)) element.style.setProperty(name, value);
  return () => {
    for (const [name, value, priority] of before) {
      if (value) element.style.setProperty(name, value, priority);
      else element.style.removeProperty(name);
    }
    if (!hadStyle && !element.getAttribute("style")) element.removeAttribute("style");
  };
}

/** Runs `change` while the element and its children cross-fade their colors. Returns a cancel. */
function withColorFade(element: HTMLElement, change: () => void): () => void {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    change();
    return () => {};
  }
  const sheet = document.createElement("style");
  const rule = ["background-color", "color", "border-color", "fill", "stroke"]
    .map((property) => `${property} ${FADE_MS}ms ease`)
    .join(",");
  sheet.textContent = `[data-palette-fade],[data-palette-fade] *{transition:${rule}!important}`;
  document.head.appendChild(sheet);
  element.setAttribute("data-palette-fade", "");
  // Commit the transition before the values change, or there is nothing to fade from.
  void element.offsetWidth;
  change();
  const done = () => {
    window.clearTimeout(timer);
    element.removeAttribute("data-palette-fade");
    sheet.remove();
  };
  const timer = window.setTimeout(done, FADE_MS + 50);
  return done;
}

/* ----------------------------------------------------------------------------- visibility */

interface Gate {
  /** A poster says whether it is on screen. */
  report: (id: string, visible: boolean) => void;
  /** The posters that may run their art. */
  live: ReadonlySet<string>;
}

/** A wall caps how many of its posters run art at once, so WebGL contexts do not run out. */
const GateContext = createContext<Gate | null>(null);

/** True while the element is on screen. Scroll containers clip it, so a snap row only counts the posters in view. */
function useArtAllowed(ref: RefObject<HTMLElement | null>) {
  const id = useId();
  const gate = useContext(GateContext);
  const report = gate?.report;
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const next = entries[entries.length - 1].isIntersecting;
        setVisible(next);
        report?.(id, next);
      },
      { rootMargin: "100px 0px" },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      report?.(id, false);
    };
  }, [ref, id, report]);
  return visible && (!gate || gate.live.has(id));
}

/* ------------------------------------------------------------------------------ component */

/** A color palette as a poster: big name, living art and five rows that copy their value. */
export function PaletteSpecimenPoster({
  palette = specimenPalette("inkwell"),
  index = 1,
  total = 12,
  art,
  facts,
  loop,
  progress,
  defaultProgress,
  onProgressChange,
  format = "hex",
  blend = false,
  showContrast,
  defaultShowContrast = false,
  onShowContrastChange,
  target,
  onCopy,
  onApply,
  className,
  style,
  ...props
}: PaletteSpecimenPosterProps) {
  const reduceMotion = useReducedMotion();
  const artRef = useRef<HTMLDivElement>(null);
  const live = useArtAllowed(artRef);
  const [innerProgress, setInnerProgress] = useState<number | undefined>(defaultProgress);
  const [innerContrast, setInnerContrast] = useState(defaultShowContrast);
  const [highlight, setHighlight] = useState<SpecimenRole | null>(null);
  const [copy, setCopy] = useState<{ role: SpecimenRole; ok: boolean } | null>(null);
  const [applied, setApplied] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const copyTimer = useRef(0);
  const undo = useRef<{ restore: () => void; element: HTMLElement | null } | null>(null);
  const endFade = useRef<() => void>(() => {});

  useEffect(
    () => () => {
      window.clearTimeout(copyTimer.current);
      endFade.current();
    },
    [],
  );

  const at = progress ?? innerProgress;
  const contrast = showContrast ?? innerContrast;
  const scrubbed = at === undefined ? undefined : clamp01(at);
  const seconds = loop ? (scrubbed ?? 0) * loop : 0;
  const muted = `color-mix(in srgb, ${palette.text} 72%, ${palette.background})`;
  const hairline = `color-mix(in srgb, ${palette.text} 22%, transparent)`;
  const two = (value: number) => value.toString().padStart(2, "0");

  const copyRole = async (role: SpecimenRole, label: string) => {
    const hex = palette[role].toUpperCase();
    let ok = true;
    try {
      await writeClipboard(hex);
    } catch {
      ok = false;
    }
    window.clearTimeout(copyTimer.current);
    setCopy({ role, ok });
    setAnnouncement(ok ? `${label} copied, ${hex}` : `Could not copy ${label}. The value is ${hex}`);
    copyTimer.current = window.setTimeout(() => setCopy(null), COPIED_MS);
    if (ok) onCopy?.(role, hex);
  };

  const toggleApply = () => {
    const current = undo.current;
    if (applied && current) {
      endFade.current();
      if (current.element) endFade.current = withColorFade(current.element, current.restore);
      undo.current = null;
      setApplied(false);
      setAnnouncement("Previous colors restored");
      return;
    }
    const element =
      typeof target === "string" ? document.querySelector<HTMLElement>(target) : (target?.current ?? null);
    if (element) {
      endFade.current();
      endFade.current = withColorFade(element, () => {
        undo.current = { restore: applyPalette(element, palette), element };
      });
    } else {
      undo.current = { restore: () => {}, element: null };
    }
    setApplied(true);
    setAnnouncement(`${palette.name} applied`);
    onApply?.(palette);
  };

  const rowHeight = (role: SpecimenRole) => {
    if (!copy || reduceMotion) return ROW;
    return copy.role === role ? ROW + GROWTH : ROW - GROWTH / (ROLES.length - 1);
  };

  const rowBackground = (i: number) => {
    const own = palette[ROLES[i].role];
    if (!blend) return own;
    const half = (other: number) =>
      ROLES[other] ? `color-mix(in oklab, ${own} 50%, ${palette[ROLES[other].role]})` : own;
    return `linear-gradient(180deg, ${half(i - 1)} 0%, ${own} 30%, ${own} 70%, ${half(i + 1)} 100%)`;
  };

  const context: SpecimenArtContext = { palette, progress: scrubbed, highlight };

  return (
    <article
      aria-label={`${palette.name} palette`}
      {...props}
      className={cn("@container relative mx-auto flex w-full max-w-md min-w-0 flex-col", className)}
      style={{ backgroundColor: palette.background, color: palette.text, ...style }}
    >
      <div className="flex items-center justify-between gap-3 px-6 pt-6 text-[13px]">
        <span className="flex items-center gap-2 font-semibold">
          <span aria-hidden="true" className="flex gap-0.5">
            {ROLES.map(({ role }) => (
              <span
                key={role}
                className="h-5 w-1 rounded-full"
                style={{ backgroundColor: palette[role], boxShadow: `0 0 0 1px ${hairline}` }}
              />
            ))}
          </span>
          Palette {two(index)}
        </span>
        <span className="font-mono tabular-nums" style={{ color: muted }}>
          {two(index)} / {two(total)}
        </span>
      </div>
      <h3 className="px-6 pt-10 text-[clamp(2rem,14cqi,4.5rem)] leading-none font-semibold tracking-tight break-words">
        {palette.name}
      </h3>
      <p className="min-h-[3.75rem] px-6 pt-3 text-sm" style={{ color: muted }}>
        {palette.use}
      </p>

      <div ref={artRef} className="relative h-[clamp(18rem,120cqi,27rem)] overflow-hidden">
        {live ? (
          art ? (
            art(context)
          ) : (
            <HalftoneRibbon
              palette={palette}
              progress={scrubbed}
              highlight={highlight}
              className="absolute inset-0 min-h-0"
            />
          )
        ) : null}
      </div>

      {facts?.length || loop ? (
        <div className="mx-6 border-t py-4" style={{ borderColor: hairline }}>
          {facts?.length ? (
            <dl className="space-y-1.5 text-sm">
              {facts.map((fact) => (
                <div key={fact.label} className="flex items-baseline justify-between gap-4">
                  <dt className="font-mono text-[11px] tracking-widest uppercase" style={{ color: muted }}>
                    {fact.label}
                  </dt>
                  <dd className="min-w-0 text-right font-semibold">{fact.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {loop ? (
            <div className="pt-1">
              <input
                type="range"
                aria-label="Loop position"
                aria-valuetext={
                  scrubbed === undefined
                    ? `Playing, ${loop} second loop`
                    : `${clockLabel(seconds)} of ${clockLabel(loop)}`
                }
                min={0}
                max={Math.round(loop * 10)}
                step={1}
                value={Math.round(seconds * 10)}
                onChange={(event) => {
                  const next = clamp01(Number(event.target.value) / Math.round(loop * 10));
                  if (progress === undefined) setInnerProgress(next);
                  onProgressChange?.(next);
                }}
                className="h-11 w-full cursor-pointer appearance-none rounded-sm bg-transparent focus-visible:ring-2 focus-visible:ring-current [&::-moz-range-thumb]:size-3.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-current [&::-webkit-slider-thumb]:size-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-current"
                style={{
                  backgroundImage: `linear-gradient(90deg, currentColor ${((scrubbed ?? 0) * 100).toFixed(2)}%, ${hairline} ${((scrubbed ?? 0) * 100).toFixed(2)}%)`,
                  backgroundSize: "100% 2px",
                  backgroundPosition: "center",
                  backgroundRepeat: "no-repeat",
                }}
              />
              <div className="flex items-center justify-between font-mono text-[11px] tabular-nums" style={{ color: muted }}>
                <span>{scrubbed === undefined ? "Playing" : clockLabel(seconds)}</span>
                {progress === undefined && innerProgress !== undefined ? (
                  <button
                    type="button"
                    onClick={() => setInnerProgress(undefined)}
                    className="min-h-11 cursor-pointer rounded-md px-3 font-semibold underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-current"
                  >
                    Play
                  </button>
                ) : null}
                <span>{clockLabel(loop)}</span>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 px-6 py-3 text-[13px] font-medium">
        <button
          type="button"
          aria-pressed={contrast}
          onClick={() => {
            if (showContrast === undefined) setInnerContrast(!contrast);
            onShowContrastChange?.(!contrast);
          }}
          className="min-h-11 cursor-pointer rounded-full border px-4 focus-visible:ring-2 focus-visible:ring-current"
          style={{
            borderColor: hairline,
            backgroundColor: contrast ? palette.text : "transparent",
            color: contrast ? inkOn(palette.text, palette.background) : palette.text,
          }}
        >
          Contrast
        </button>
        {target !== undefined || onApply ? (
          <button
            type="button"
            onClick={toggleApply}
            className="min-h-11 cursor-pointer rounded-full border px-4 focus-visible:ring-2 focus-visible:ring-current"
            style={{ borderColor: hairline }}
          >
            {applied ? "Undo" : "Try it"}
          </button>
        ) : null}
      </div>

      <div className="flex flex-col">
        {ROLES.map(({ role, label }, i) => {
          const fill = palette[role];
          const ink = inkOn(fill, role === "text" ? palette.background : palette.text);
          const ratio = contrastRatio(palette.text, fill);
          const verdict = ratio >= 4.5 ? "AA" : "Low";
          const state = copy?.role === role ? copy : null;
          return (
            <motion.button
              key={role}
              layout
              transition={reduceMotion ? { duration: 0 } : spring.smooth}
              type="button"
              aria-label={`Copy ${label.toLowerCase()}, ${fill.toUpperCase()}${
                contrast && role !== "text" ? `. Text on it is ${ratio.toFixed(1)} to 1, ${verdict}` : ""
              }`}
              onClick={() => void copyRole(role, label)}
              onPointerEnter={(event) => {
                if (event.pointerType === "mouse") setHighlight(role);
              }}
              onPointerLeave={() => setHighlight(null)}
              onFocus={(event) => {
                if (event.currentTarget.matches(":focus-visible")) setHighlight(role);
              }}
              onBlur={() => setHighlight(null)}
              className="relative flex w-full cursor-pointer items-center overflow-hidden text-left focus-visible:z-10 focus-visible:ring-4 focus-visible:ring-current focus-visible:ring-inset"
              style={{ height: rowHeight(role), background: rowBackground(i), color: ink }}
            >
              <motion.span layout="position" className="flex w-full items-center justify-between gap-2 px-6">
                <span className="flex min-w-0 flex-col items-start @[20rem]:flex-row @[20rem]:items-center @[20rem]:gap-2">
                  <span className="text-[15px] font-semibold">{label}</span>
                  {contrast && role !== "text" ? (
                    <span className="rounded-full border border-current px-1.5 font-mono text-[10px] leading-4 whitespace-nowrap">
                      {ratio.toFixed(1)}:1 {verdict}
                    </span>
                  ) : null}
                </span>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={state ? "copied" : format}
                    initial={{ opacity: 0, filter: reduceMotion ? "blur(0px)" : "blur(4px)" }}
                    animate={{ opacity: 1, filter: "blur(0px)" }}
                    exit={{ opacity: 0, filter: reduceMotion ? "blur(0px)" : "blur(4px)" }}
                    transition={{ duration: duration.quick, ease: ease.out }}
                    className="flex shrink-0 flex-col items-end font-mono tabular-nums"
                  >
                    {state ? (
                      <span className="text-[15px] font-semibold">{state.ok ? "Copied" : "Copy failed"}</span>
                    ) : (
                      <>
                        <span className="text-[13px] font-medium @[20rem]:text-[15px]">{formatColor(fill, format)}</span>
                        <span className="text-[10px] tracking-wide">
                          {format === "hex" ? `RGB ${formatColor(fill, "rgb")}` : `${format.toUpperCase()} · ${fill.toUpperCase()}`}
                        </span>
                      </>
                    )}
                  </motion.span>
                </AnimatePresence>
              </motion.span>
            </motion.button>
          );
        })}
      </div>
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </article>
  );
}

/* ------------------------------------------------------------------------------------ wall */

export interface SpecimenWallProps
  extends Pick<
    PaletteSpecimenPosterProps,
    "format" | "blend" | "showContrast" | "defaultShowContrast" | "target" | "onCopy" | "onApply"
  > {
  /** The palettes, in order. @default the first six specimen palettes */
  palettes?: readonly SpecimenPalette[];
  /** Posters side by side on wide containers; narrow ones show one per view in a snap row. @default 3 */
  columns?: number;
  /** Draws the art of each poster. Defaults to a Halftone Ribbon. */
  renderArt?: (context: SpecimenArtContext) => ReactNode;
  /** Classes for the root element. */
  className?: string;
}

/** Specimen posters edge to edge; the hovered one widens. */
export function SpecimenWall({
  palettes = specimenPalettes.slice(0, 6),
  columns = 3,
  renderArt,
  className,
  ...poster
}: SpecimenWallProps) {
  const reduceMotion = useReducedMotion();
  const [wide, setWide] = useState<string | null>(null);
  const [onScreen, setOnScreen] = useState<readonly string[]>([]);
  const report = useCallback((id: string, visible: boolean) => {
    setOnScreen((list) => {
      if (list.includes(id) === visible) return list;
      return visible ? [...list, id] : list.filter((other) => other !== id);
    });
  }, []);
  const gate = useMemo<Gate>(() => ({ report, live: new Set(onScreen.slice(0, MAX_LIVE)) }), [report, onScreen]);

  const size = Math.max(1, Math.round(columns));
  const rows: SpecimenPalette[][] = [];
  for (let i = 0; i < palettes.length; i += size) rows.push(palettes.slice(i, i + size));

  return (
    <GateContext.Provider value={gate}>
      <div className={cn("@container w-full", className)}>
        <div
          role="group"
          aria-label="Palettes"
          className="flex snap-x snap-mandatory overflow-x-auto @2xl:flex-col @2xl:overflow-visible"
        >
          {rows.map((row, r) => (
            <div key={row[0].id} className="contents @2xl:flex">
              {row.map((palette, c) => (
                <motion.div
                  key={palette.id}
                  layout
                  layoutDependency={wide}
                  transition={reduceMotion ? { duration: 0 } : spring.smooth}
                  data-wide={wide === palette.id || undefined}
                  onPointerEnter={(event) => {
                    if (event.pointerType === "mouse") setWide(palette.id);
                  }}
                  onPointerLeave={() => setWide(null)}
                  className="flex w-full min-w-0 shrink-0 snap-center @2xl:w-auto @2xl:shrink @2xl:basis-0 @2xl:grow @2xl:data-wide:grow-[1.4]"
                  style={{ backgroundColor: palette.background }}
                >
                  <motion.div layout="position" layoutDependency={wide} className="w-full min-w-0">
                    <PaletteSpecimenPoster
                      {...poster}
                      palette={palette}
                      index={r * size + c + 1}
                      total={palettes.length}
                      art={renderArt}
                      className="h-full max-w-none"
                    />
                  </motion.div>
                </motion.div>
              ))}
              {/* Keep a short last row on the same column width. */}
              {r > 0
                ? Array.from({ length: size - row.length }, (_, i) => (
                    <div key={i} aria-hidden="true" className="hidden @2xl:block @2xl:basis-0 @2xl:grow" />
                  ))
                : null}
            </div>
          ))}
        </div>
      </div>
    </GateContext.Provider>
  );
}
