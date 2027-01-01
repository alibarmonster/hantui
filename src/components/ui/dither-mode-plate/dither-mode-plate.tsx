"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, Pause, Play } from "lucide-react";
import { writeClipboard } from "@/lib/clipboard";
import { hexToRgb, type Vec3 } from "@/lib/color";
import { runCanvasLoop, type CanvasLoop } from "@/lib/glyph/canvas-loop";
import { sampleImage } from "@/lib/glyph/sample-image";
import { createRandom } from "@/lib/random";
import { PRINT_MODES, printMode, type Gray, type PrintMode } from "@/lib/render-modes";
import { readableOn } from "@/lib/specimen-palettes";
import { cn } from "@/lib/utils";

/** Built-in grayscale creature plates generated into `public/studio/creatures/`. */
export type CreatureArtId = "heron" | "carp" | "stag-beetle" | "sea-serpent";

/** Custom grayscale or photographic artwork source for `DitherModePlate`. */
export interface CustomPlateArt {
  /** Same-origin or CORS-enabled image URL sampled into luminance. */
  src: string;
  /** Accessible description of the artwork. */
  alt: string;
}

/** One flat ink color displayed on the swatch plate. */
export interface DitherPlateSwatch {
  /** Specimen plate code printed above the color name, e.g. "PL 01-A". */
  code: string;
  /** Display name of the ink color, e.g. "Abyss Ink". */
  name: string;
  /** Hex color value, e.g. "#0b0e17". */
  hex: string;
}

export interface DitherModePlateProps {
  /** Built-in creature id or a custom `{ src, alt }` image source. @default "heron" */
  art?: CreatureArtId | CustomPlateArt;
  /** Two or three flat ink swatches; index 0 is the resting ground. */
  palette?: readonly DitherPlateSwatch[];
  /** Three short words printed in the white strip below the swatches. @default ["Sharp.", "Still.", "Nocturnal."] */
  words?: readonly [string, string, string];
  /** Ordered print modes cycled automatically on the canvas. @default ["bayer", "noise", "solid", "blocks", "edges", "lines"] */
  sequence?: readonly PrintMode[];
  /** Milliseconds each mode holds before transitioning to the next. @default 1800 */
  interval?: number;
  /** Printed cell size in CSS pixels. @default 3 */
  cell?: number;
  /** Rotate which swatch acts as the ground color (at most once every 2 s, with a 300 ms crossfade on light/dark shifts). @default true */
  swapColors?: boolean;
  /** Called after a swatch hex value is copied to the clipboard. */
  onCopy?: (swatch: DitherPlateSwatch) => void;
  /** Seed for band glitch order, offsets and noise dithering. @default 1 */
  seed?: number | string;
  /** Pause automatic mode and color cycling. @default false */
  paused?: boolean;
  /** Additional classes for the outer poster container. */
  className?: string;
}

const CREATURE_META: Record<CreatureArtId, { src: string; alt: string }> = {
  heron: {
    src: "/studio/creatures/heron.webp",
    alt: "Dithered studio plate of a heron in profile with dagger bill, crest plumes and layered neck feathers",
  },
  carp: {
    src: "/studio/creatures/carp.webp",
    alt: "Dithered studio plate of a curved carp with overlapping sculpted scales and flowing ribbed fins",
  },
  "stag-beetle": {
    src: "/studio/creatures/stag-beetle.webp",
    alt: "Dithered studio plate of a stag beetle with curved serrated mandibles and ribbed wing cases",
  },
  "sea-serpent": {
    src: "/studio/creatures/sea-serpent.webp",
    alt: "Dithered studio plate of a coiled sea serpent with a ribbed dorsal sail crest and armored scales",
  },
};

const DEFAULT_PALETTE: readonly DitherPlateSwatch[] = [
  { code: "PL 01-A", name: "Abyss Ink", hex: "#0b0e17" },
  { code: "PL 01-B", name: "Tide Cyan", hex: "#27c6dc" },
  { code: "PL 01-C", name: "Peony Chalk", hex: "#f29be2" },
];

const DEFAULT_WORDS: readonly [string, string, string] = ["Sharp.", "Still.", "Nocturnal."];

const DEFAULT_SEQUENCE: readonly PrintMode[] = ["bayer", "noise", "solid", "blocks", "edges", "lines"];

const MODE_LABELS: Record<PrintMode, string> = {
  bayer: "Bayer",
  noise: "Noise",
  solid: "Solid",
  edges: "Edges",
  blocks: "Blocks",
  lines: "Lines",
};

const TRANSITION_SEC = 0.26;
const COLOR_FADE_SEC = 0.3;
const MIN_AUTO_SWAP_SEC = 2.0;
const COPIED_RESET_MS = 1800;
const TAU = Math.PI * 2;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOutCubic = (t: number) => 1 - (1 - clamp01(t)) ** 3;

function normalizeHex(hex: string): string {
  const clean = hex.trim().replace(/^#/, "");
  if (/^[\da-f]{3}$/i.test(clean)) {
    return `#${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`.toUpperCase();
  }
  if (/^[\da-f]{6}$/i.test(clean)) {
    return `#${clean}`.toUpperCase();
  }
  return "#0B0E17";
}

function rgbToCmyk([r, g, b]: Vec3): [number, number, number, number] {
  const rf = r / 255;
  const gf = g / 255;
  const bf = b / 255;
  const k = 1 - Math.max(rf, gf, bf);
  if (k >= 0.999) return [0, 0, 0, 100];
  const inv = 1 - k;
  return [
    Math.round(((1 - rf - k) / inv) * 100),
    Math.round(((1 - gf - k) / inv) * 100),
    Math.round(((1 - bf - k) / inv) * 100),
    Math.round(k * 100),
  ];
}

function relativeLuminance(rgb: Vec3): number {
  const lin = (c: number) => {
    const n = c / 255;
    return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
}

function resolvePalette(input?: readonly DitherPlateSwatch[]): readonly DitherPlateSwatch[] {
  if (!input || input.length === 0) return DEFAULT_PALETTE;
  const valid = input.slice(0, 3).map((s) => ({
    code: s.code || "PL 00",
    name: s.name || "Ink",
    hex: normalizeHex(s.hex),
  }));
  if (valid.length === 1) {
    const companion = readableOn(valid[0].hex);
    valid.push({ code: "PL 00-B", name: companion === "#ffffff" ? "Chalk" : "Ink", hex: companion.toUpperCase() });
  }
  return valid;
}

function resolveSequence(input?: readonly PrintMode[]): readonly PrintMode[] {
  if (!input || input.length === 0) return DEFAULT_SEQUENCE;
  const valid = input.filter((m): m is PrintMode => PRINT_MODES.includes(m));
  return valid.length > 0 ? valid : DEFAULT_SEQUENCE;
}

function orderedInks(swatches: readonly DitherPlateSwatch[], groundIndex: number): Vec3[] {
  const safeIdx = ((groundIndex % swatches.length) + swatches.length) % swatches.length;
  const order: Vec3[] = [hexToRgb(swatches[safeIdx].hex)];
  for (let i = 0; i < swatches.length; i++) {
    if (i !== safeIdx) order.push(hexToRgb(swatches[i].hex));
  }
  return order;
}

function paintModeCanvas(
  ink: Uint8Array,
  cols: number,
  rows: number,
  colors: readonly Vec3[],
  reuse?: HTMLCanvasElement,
): HTMLCanvasElement {
  const canvas = reuse ?? document.createElement("canvas");
  if (canvas.width !== cols) canvas.width = cols;
  if (canvas.height !== rows) canvas.height = rows;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const img = ctx.createImageData(cols, rows);
  const out = img.data;
  const last = colors.length - 1;
  for (let i = 0; i < ink.length; i++) {
    const rgb = colors[ink[i] > last ? last : ink[i]];
    const o = i * 4;
    out[o] = rgb[0];
    out[o + 1] = rgb[1];
    out[o + 2] = rgb[2];
    out[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

interface GlitchBand {
  /** Top fraction in [0, 1]. */
  y0: number;
  /** Bottom fraction in [0, 1]. */
  y1: number;
  /** Horizontal shift magnitude in CSS pixels (8 to 24). */
  shift: number;
  /** Slide direction (-1 or 1). */
  dir: -1 | 1;
  /** Stagger start within the 260 ms transition [0, 0.38]. */
  delay: number;
}

function makeGlitchBands(seed: string | number, step: number): GlitchBand[] {
  const rnd = createRandom(`${seed}:bands:${step}`);
  const count = rnd.int(6, 10);
  const weights: number[] = [];
  let sum = 0;
  for (let i = 0; i < count; i++) {
    const w = 0.65 + rnd.next() * 0.85;
    weights.push(w);
    sum += w;
  }
  // Seeded order for staggered band flips.
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = rnd.int(0, i);
    const tmp = order[i];
    order[i] = order[j];
    order[j] = tmp;
  }
  const rank = new Array<number>(count);
  order.forEach((bandIndex, pos) => {
    rank[bandIndex] = pos;
  });

  const bands: GlitchBand[] = [];
  let acc = 0;
  for (let i = 0; i < count; i++) {
    const y0 = acc / sum;
    acc += weights[i];
    const y1 = i === count - 1 ? 1 : acc / sum;
    bands.push({
      y0,
      y1,
      shift: rnd.range(10, 24),
      dir: rnd.chance(0.5) ? 1 : -1,
      delay: (rank[i] / Math.max(1, count - 1)) * 0.38,
    });
  }
  return bands;
}

interface PlateSettings {
  src: string;
  swatches: readonly DitherPlateSwatch[];
  sequence: readonly PrintMode[];
  intervalSec: number;
  cell: number;
  swapColors: boolean;
  seed: number | string;
  paused: boolean;
  hoveredSwatch: number | null;
  manualMode: PrintMode | null;
}

/**
 * A studio poster where one grayscale creature cycles through flat-ink print modes
 * (ordered Bayer, grain noise, hard solid, chunky blocks, crisp edges, and engraved lines)
 * with horizontal band-glitch transitions, while a calm color plate sits in front.
 */
export function DitherModePlate({
  art = "heron",
  palette,
  words = DEFAULT_WORDS,
  sequence,
  interval = 1800,
  cell = 3,
  swapColors = true,
  onCopy,
  seed = 1,
  paused = false,
  className,
}: DitherModePlateProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const copyTimerRef = useRef<number | undefined>(undefined);
  const mountedRef = useRef(true);
  const wakeRef = useRef<() => void>(() => {});
  const redrawRef = useRef<() => void>(() => {});

  const swatches = useMemo(() => resolvePalette(palette), [palette]);
  const modes = useMemo(() => resolveSequence(sequence), [sequence]);
  const artInfo = typeof art === "string" ? CREATURE_META[art] ?? CREATURE_META.heron : art;
  const safeCell = Number.isFinite(cell) ? Math.min(16, Math.max(2, Math.round(cell))) : 3;
  const safeIntervalSec = Number.isFinite(interval) ? Math.max(0.4, interval / 1000) : 1.8;

  const [userPaused, setUserPaused] = useState(false);
  const [hoveredSwatch, setHoveredSwatch] = useState<number | null>(null);
  const [manualMode, setManualMode] = useState<PrintMode | null>(null);
  const [copiedSwatch, setCopiedSwatch] = useState<DitherPlateSwatch | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const labelId = useId();

  const isPaused = paused || userPaused;
  const activeMode = manualMode && modes.includes(manualMode) ? manualMode : modes[0];
  const restingGroundHex = swatches[hoveredSwatch ?? 0]?.hex ?? swatches[0].hex;
  const restingAccentHex = swatches[(hoveredSwatch ?? 0) === 0 ? 1 : 0]?.hex ?? swatches[1].hex;
  const chromeFg = readableOn(restingGroundHex);

  const settingsRef = useRef<PlateSettings>({
    src: artInfo.src,
    swatches,
    sequence: modes,
    intervalSec: safeIntervalSec,
    cell: safeCell,
    swapColors,
    seed,
    paused: isPaused,
    hoveredSwatch,
    manualMode,
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    settingsRef.current = {
      src: artInfo.src,
      swatches,
      sequence: modes,
      intervalSec: safeIntervalSec,
      cell: safeCell,
      swapColors,
      seed,
      paused: isPaused,
      hoveredSwatch,
      manualMode,
    };
    redrawRef.current();
    wakeRef.current();
  }, [artInfo.src, swatches, modes, safeIntervalSec, safeCell, swapColors, seed, isPaused, hoveredSwatch, manualMode]);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!host || !canvas || !ctx) return;

    let loop: CanvasLoop | null = null;
    let disposed = false;
    let sampleTicket = 0;

    // Sampled grayscale source and per-mode cached ink indices + offscreen canvases.
    let gray: Gray | null = null;
    let sampleKey = "";
    const inkCache = new Map<PrintMode, Uint8Array>();
    const currCanvases = new Map<PrintMode, HTMLCanvasElement>();
    const prevCanvases = new Map<PrintMode, HTMLCanvasElement>();
    let cachedLevels = 0;
    let cachedSeed: string | number = "";
    let cachedColorKey = "";
    let currGroundRgb: Vec3 = hexToRgb(settingsRef.current.swatches[0].hex);
    let prevGroundRgb: Vec3 = currGroundRgb;

    // Playback & transition state (all non-React, zero re-renders per frame).
    let modeIndex = 0;
    let fromMode: PrintMode = settingsRef.current.sequence[0];
    let toMode: PrintMode = fromMode;
    let modeTimer = 0;
    let transProgress = 1; // 1 = idle, < 1 = active 260 ms band glitch
    let bands: GlitchBand[] = [];
    let transitionCount = 0;

    // Ground color swap & safety crossfade state.
    let autoGroundIndex = 0;
    let activeGroundIndex = 0;
    let sinceAutoSwap = 0;
    let colorFade = 1; // 1 = settled, < 1 = active 300 ms crossfade
    let lastHovered: number | null = settingsRef.current.hoveredSwatch;

    // Pointer round spotlight window state.
    let pointerInside = false;
    let pointerX = 0;
    let pointerY = 0;
    let lensWeight = 0;

    // Reusable scratch canvas for band compositing during crossfades.
    const compositeCanvas = document.createElement("canvas");
    let compositeCtx: CanvasRenderingContext2D | null = null;

    const clearCanvasMap = (map: Map<PrintMode, HTMLCanvasElement>) => {
      for (const c of map.values()) {
        c.width = 0;
        c.height = 0;
      }
      map.clear();
    };

    const ensureModesPrinted = (s: PlateSettings) => {
      if (!gray) return;
      const levels = s.swatches.length;
      if (cachedLevels !== levels || cachedSeed !== s.seed) {
        inkCache.clear();
        cachedLevels = levels;
        cachedSeed = s.seed;
        cachedColorKey = "";
      }
      const needed = new Set<PrintMode>(s.sequence);
      if (s.manualMode) needed.add(s.manualMode);
      // Ensure spotlight mode is also cached even when sequence has length 1.
      if (needed.size < 2) {
        needed.add(needed.has("edges") ? "bayer" : "edges");
      }
      for (const mode of needed) {
        if (!inkCache.has(mode)) {
          inkCache.set(mode, printMode(gray, mode, { levels, seed: s.seed }));
        }
      }
    };

    const rebuildColorCanvases = (s: PlateSettings, targetGround: number, allowFade: boolean) => {
      if (!gray) return;
      ensureModesPrinted(s);
      const inks = orderedInks(s.swatches, targetGround);
      const key = `${gray.width}x${gray.height}|${inks.map((c) => c.join(",")).join(";")}`;
      if (key === cachedColorKey && currCanvases.size > 0) return;

      const nextGround = inks[0];
      const lumDelta = Math.abs(relativeLuminance(nextGround) - relativeLuminance(currGroundRgb));
      const hadPrev = currCanvases.size > 0;

      if (allowFade && hadPrev) {
        // Snapshot current canvases into prevCanvases for a smooth 300 ms crossfade (never a light/dark flash).
        prevGroundRgb = currGroundRgb;
        for (const [m, c] of currCanvases.entries()) {
          const copy = prevCanvases.get(m) ?? document.createElement("canvas");
          copy.width = c.width;
          copy.height = c.height;
          copy.getContext("2d")?.drawImage(c, 0, 0);
          prevCanvases.set(m, copy);
        }
        // Always crossfade on light/dark luminance shifts or any ground swap for visual calm.
        colorFade = lumDelta > 0.01 ? 0 : 1;
      } else {
        colorFade = 1;
      }

      currGroundRgb = nextGround;
      cachedColorKey = key;

      for (const [mode, ink] of inkCache.entries()) {
        const existing = currCanvases.get(mode);
        currCanvases.set(mode, paintModeCanvas(ink, gray.width, gray.height, inks, existing));
      }
    };

    const requestSample = (width: number, height: number) => {
      const s = settingsRef.current;
      const cols = Math.max(24, Math.ceil(width / s.cell));
      const rows = Math.max(32, Math.ceil(height / s.cell));
      const key = `${s.src}|${cols}x${rows}`;
      if (key === sampleKey && gray) return;
      sampleKey = key;
      const ticket = ++sampleTicket;

      sampleImage(s.src, cols, rows, "cover")
        .then((sampled) => {
          if (disposed || ticket !== sampleTicket) return;
          gray = { width: sampled.cols, height: sampled.rows, data: sampled.luminance };
          inkCache.clear();
          cachedColorKey = "";
          rebuildColorCanvases(settingsRef.current, activeGroundIndex, false);
          loop?.redraw();
          loop?.wake();
        })
        .catch(() => {
          // Image failed to load: fall back gracefully to the calm ground color.
        });
    };

    const drawLayer = (
      targetCtx: CanvasRenderingContext2D,
      canvasMap: Map<PrintMode, HTMLCanvasElement>,
      groundRgb: Vec3,
      width: number,
      height: number,
      displayMode: PrintMode,
      prevMode: PrintMode,
      tProgress: number,
      spotlightMode: PrintMode,
    ) => {
      targetCtx.fillStyle = `rgb(${groundRgb[0]},${groundRgb[1]},${groundRgb[2]})`;
      targetCtx.fillRect(0, 0, width, height);
      targetCtx.imageSmoothingEnabled = false;

      const currImg = canvasMap.get(displayMode);
      const prevImg = canvasMap.get(prevMode) ?? currImg;
      if (!currImg || !prevImg) return;

      if (tProgress >= 1 || bands.length === 0) {
        targetCtx.drawImage(currImg, 0, 0, width, height);
      } else {
        const iw = currImg.width;
        const ih = currImg.height;
        for (const band of bands) {
          const local = clamp01((tProgress - band.delay) / 0.62);
          const dy = Math.round(band.y0 * height);
          const dh = Math.max(1, Math.round(band.y1 * height) - dy);
          const sy = Math.round(band.y0 * ih);
          const sh = Math.max(1, Math.round(band.y1 * ih) - sy);

          if (local <= 0) {
            targetCtx.drawImage(prevImg, 0, sy, iw, sh, 0, dy, width, dh);
          } else if (local >= 1) {
            targetCtx.drawImage(currImg, 0, sy, iw, sh, 0, dy, width, dh);
          } else {
            const half = local < 0.5 ? local * 2 : (1 - local) * 2;
            const offset = Math.round(easeOutCubic(half) * band.shift * band.dir);
            const srcImg = local < 0.5 ? prevImg : currImg;
            targetCtx.drawImage(srcImg, 0, sy, iw, sh, offset, dy, width, dh);
          }
        }
      }

      // Pointer round-window spotlight showing another print mode.
      if (lensWeight > 0.01) {
        const lensImg = canvasMap.get(spotlightMode);
        if (lensImg) {
          const baseRadius = Math.min(88, Math.max(54, Math.min(width, height) * 0.19));
          const r = baseRadius * easeOutCubic(lensWeight);
          targetCtx.save();
          targetCtx.beginPath();
          targetCtx.arc(pointerX, pointerY, r, 0, TAU);
          targetCtx.clip();
          targetCtx.drawImage(lensImg, 0, 0, width, height);
          targetCtx.restore();

          targetCtx.save();
          targetCtx.beginPath();
          targetCtx.arc(pointerX, pointerY, r, 0, TAU);
          targetCtx.lineWidth = 1.5;
          targetCtx.strokeStyle =
            relativeLuminance(groundRgb) > 0.45 ? "rgba(12,12,12,0.45)" : "rgba(255,255,255,0.55)";
          targetCtx.stroke();
          targetCtx.restore();
        }
      }
    };

    const needsAnimation = (): boolean => {
      const s = settingsRef.current;
      if (colorFade < 1 || transProgress < 1) return true;
      if (pointerInside && lensWeight < 1) return true;
      if (!pointerInside && lensWeight > 0.005) return true;
      return !s.paused && s.sequence.length > 1;
    };

    loop = runCanvasLoop({
      host,
      canvas,
      isPaused: () => !needsAnimation(),
      resize: ({ width, height }) => {
        requestSample(width, height);
      },
      render: ({ dt, still, width, height, dpr }) => {
        const s = settingsRef.current;
        requestSample(width, height);

        // React to swatch hover/focus change immediately (with safe 300 ms crossfade when animated).
        if (s.hoveredSwatch !== lastHovered) {
          lastHovered = s.hoveredSwatch;
          const nextGround = s.hoveredSwatch !== null ? s.hoveredSwatch : autoGroundIndex;
          if (nextGround !== activeGroundIndex) {
            activeGroundIndex = nextGround;
            rebuildColorCanvases(s, activeGroundIndex, !still);
          }
        }

        // Keep mode index valid if `sequence` prop changed.
        if (modeIndex >= s.sequence.length) modeIndex = 0;

        if (still) {
          // Reduced motion: calm single still frame in the selected mode, no transitions or swaps.
          const picked = s.manualMode && s.sequence.includes(s.manualMode) ? s.manualMode : s.sequence[0];
          fromMode = picked;
          toMode = picked;
          transProgress = 1;
          colorFade = 1;
          lensWeight = 0;
          const targetGround = s.hoveredSwatch !== null ? s.hoveredSwatch : 0;
          activeGroundIndex = targetGround;
          rebuildColorCanvases(s, activeGroundIndex, false);
        } else {
          // Ensure canvases exist for current colors/sequence.
          if (gray && currCanvases.size === 0) {
            rebuildColorCanvases(s, activeGroundIndex, false);
          } else if (gray) {
            rebuildColorCanvases(s, activeGroundIndex, true);
          }

          // Advance smooth lens open/close.
          const lensGoal = pointerInside ? 1 : 0;
          if (dt > 0) {
            const step = dt / (pointerInside ? 0.16 : 0.22);
            lensWeight = pointerInside ? Math.min(1, lensWeight + step) : Math.max(0, lensWeight - step);
            if (Math.abs(lensWeight - lensGoal) < 0.005) lensWeight = lensGoal;
          }

          // Advance 300 ms safety color crossfade.
          if (colorFade < 1 && dt > 0) {
            colorFade = Math.min(1, colorFade + dt / COLOR_FADE_SEC);
          }

          // Advance 260 ms horizontal band-glitch transition.
          if (transProgress < 1 && dt > 0) {
            transProgress = Math.min(1, transProgress + dt / TRANSITION_SEC);
          }

          // Automatic sequence & safe >= 2 s ground color swap when not paused.
          if (!s.paused && gray) {
            modeTimer += dt;
            sinceAutoSwap += dt;

            if (s.sequence.length > 1 && transProgress >= 1 && modeTimer >= s.intervalSec) {
              modeTimer = 0;
              fromMode = s.sequence[modeIndex];
              modeIndex = (modeIndex + 1) % s.sequence.length;
              toMode = s.sequence[modeIndex];
              transitionCount++;
              bands = makeGlitchBands(s.seed, transitionCount);
              transProgress = 0;
            }

            // Safety rule: automatic color swap at most once every 2 s (and never fights hovered swatch).
            const swapInterval = Math.max(MIN_AUTO_SWAP_SEC, s.intervalSec * 2);
            if (s.swapColors && s.swatches.length > 1 && s.hoveredSwatch === null && sinceAutoSwap >= swapInterval) {
              sinceAutoSwap = 0;
              autoGroundIndex = (autoGroundIndex + 1) % s.swatches.length;
              activeGroundIndex = autoGroundIndex;
              rebuildColorCanvases(s, activeGroundIndex, true);
            }
          }
        }

        const currentMode = still
          ? (s.manualMode && s.sequence.includes(s.manualMode) ? s.manualMode : s.sequence[0])
          : toMode;
        const nextIdx = (s.sequence.indexOf(currentMode) + 1) % s.sequence.length;
        const spotlightMode: PrintMode =
          s.sequence.length > 1 ? s.sequence[nextIdx] : currentMode === "edges" ? "bayer" : "edges";

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        if (colorFade < 1 && prevCanvases.size > 0) {
          // Crossfade between previous color map and new color map over 300 ms so light/dark swaps never flash.
          drawLayer(ctx, prevCanvases, prevGroundRgb, width, height, currentMode, fromMode, transProgress, spotlightMode);

          const cw = Math.max(1, Math.round(width * dpr));
          const ch = Math.max(1, Math.round(height * dpr));
          if (compositeCanvas.width !== cw || compositeCanvas.height !== ch) {
            compositeCanvas.width = cw;
            compositeCanvas.height = ch;
            compositeCtx = compositeCanvas.getContext("2d");
          }
          if (compositeCtx) {
            compositeCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
            drawLayer(
              compositeCtx,
              currCanvases,
              currGroundRgb,
              width,
              height,
              currentMode,
              fromMode,
              transProgress,
              spotlightMode,
            );
            ctx.save();
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.globalAlpha = easeOutCubic(colorFade);
            ctx.drawImage(compositeCanvas, 0, 0);
            ctx.restore();
          }
        } else {
          drawLayer(ctx, currCanvases, currGroundRgb, width, height, currentMode, fromMode, transProgress, spotlightMode);
        }
      },
    });

    wakeRef.current = () => loop?.wake();
    redrawRef.current = () => {
      loop?.redraw();
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-plate-ui]")) {
        if (pointerInside) {
          pointerInside = false;
          loop?.wake();
        }
        return;
      }
      const rect = host.getBoundingClientRect();
      pointerX = event.clientX - rect.left;
      pointerY = event.clientY - rect.top;
      pointerInside = true;
      loop?.wake();
    };

    const onPointerLeave = () => {
      if (pointerInside) {
        pointerInside = false;
        loop?.wake();
      }
    };

    host.addEventListener("pointermove", onPointerMove, { passive: true });
    host.addEventListener("pointerleave", onPointerLeave);
    host.addEventListener("pointercancel", onPointerLeave);

    return () => {
      disposed = true;
      sampleTicket++;
      wakeRef.current = () => {};
      redrawRef.current = () => {};
      loop?.dispose();
      host.removeEventListener("pointermove", onPointerMove);
      host.removeEventListener("pointerleave", onPointerLeave);
      host.removeEventListener("pointercancel", onPointerLeave);
      clearCanvasMap(currCanvases);
      clearCanvasMap(prevCanvases);
      compositeCanvas.width = 0;
      compositeCanvas.height = 0;
    };
  }, []);

  const handleCopy = useCallback(
    async (swatch: DitherPlateSwatch) => {
      const hex = swatch.hex.toUpperCase();
      let ok = true;
      try {
        await writeClipboard(hex);
      } catch {
        ok = false;
      }
      if (!mountedRef.current) return;
      if (ok) {
        setCopiedSwatch(swatch);
        setAnnouncement(`Copied ${swatch.name} ${hex}`);
        onCopy?.(swatch);
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = window.setTimeout(() => {
          if (mountedRef.current) setCopiedSwatch(null);
        }, COPIED_RESET_MS);
      } else {
        setAnnouncement(`Unable to copy ${hex}`);
      }
    },
    [onCopy],
  );

  const stripText = copiedSwatch
    ? `Copied · ${copiedSwatch.hex.toUpperCase()}`
    : words.map((w) => w.trim()).filter(Boolean).join(" ");

  return (
    <article
      ref={hostRef}
      aria-labelledby={labelId}
      style={{ backgroundColor: restingGroundHex, color: chromeFg }}
      className={cn(
        "@container relative isolate aspect-[3/4] w-full overflow-hidden rounded-xl ring-1 ring-black/10 select-none dark:ring-white/15",
        className,
      )}
    >
      {/* Printed creature art canvas */}
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={artInfo.alt}
        className="pointer-events-none absolute inset-0 size-full"
      />
      <span id={labelId} className="sr-only">
        {artInfo.alt}
      </span>

      {/* Top specimen mark and playback / reduced-motion mode controls */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 p-3.5 @sm:p-5">
        {/* Crisp press registration mark */}
        <svg
          aria-hidden="true"
          width="18"
          height="18"
          viewBox="0 0 18 18"
          className="mt-1.5 shrink-0"
          style={{ color: restingAccentHex }}
        >
          <path d="M9 1L11.8 6.2L17 9L11.8 11.8L9 17L6.2 11.8L1 9L6.2 6.2Z" fill="currentColor" />
        </svg>

        {/* Pause / play toggle: visible during animated playback, hidden under prefers-reduced-motion */}
        {!paused ? (
          <button
            type="button"
            data-plate-ui=""
            aria-label={userPaused ? "Resume print mode cycle" : "Pause print mode cycle"}
            aria-pressed={userPaused}
            onClick={() => setUserPaused((p) => !p)}
            style={{
              backgroundColor: chromeFg === "#ffffff" ? "rgba(8, 10, 14, 0.72)" : "rgba(255, 255, 255, 0.84)",
              color: chromeFg,
              borderColor: chromeFg === "#ffffff" ? "rgba(255, 255, 255, 0.22)" : "rgba(0, 0, 0, 0.16)",
            }}
            className="pointer-events-auto inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border backdrop-blur-xs transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:hidden"
          >
            {userPaused ? <Play className="size-4" aria-hidden="true" /> : <Pause className="size-4" aria-hidden="true" />}
          </button>
        ) : null}

        {/* Reduced-motion mode picker: replaces automatic sequence via CSS media query (no hydration mismatch) */}
        <div
          role="group"
          aria-label="Print mode"
          data-plate-ui=""
          style={{
            backgroundColor: chromeFg === "#ffffff" ? "rgba(8, 10, 14, 0.82)" : "rgba(255, 255, 255, 0.9)",
            borderColor: chromeFg === "#ffffff" ? "rgba(255, 255, 255, 0.22)" : "rgba(0, 0, 0, 0.16)",
          }}
          className="pointer-events-auto hidden flex-wrap justify-end gap-1 rounded-lg border p-1 backdrop-blur-xs motion-reduce:flex"
        >
          {modes.map((mode) => {
            const selected = activeMode === mode;
            return (
              <button
                key={mode}
                type="button"
                aria-pressed={selected}
                onClick={() => setManualMode(mode)}
                style={
                  selected
                    ? { backgroundColor: chromeFg, color: restingGroundHex }
                    : { color: chromeFg }
                }
                className="min-h-10 rounded-md px-2.5 text-xs font-medium tracking-wide uppercase transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring"
              >
                {MODE_LABELS[mode]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Calm color swatch plate: full-width at bottom on narrow screens, floating inset above bottom edge on wider posters */}
      <div
        data-plate-ui=""
        className={cn(
          "absolute z-10 overflow-hidden shadow-[0_14px_34px_rgba(0,0,0,0.34)] ring-1 ring-black/15",
          "inset-x-0 bottom-0 @sm:inset-x-6 @sm:bottom-8 @sm:rounded-[2px]",
        )}
      >
        <div
          className={cn(
            "grid",
            swatches.length === 2 ? "grid-cols-2" : "grid-cols-2 @sm:grid-cols-3",
          )}
        >
          {swatches.map((swatch, index) => {
            const rgb = hexToRgb(swatch.hex);
            const cmyk = rgbToCmyk(rgb);
            const fg = readableOn(swatch.hex);
            const isCopied = copiedSwatch?.code === swatch.code && copiedSwatch?.hex === swatch.hex;
            const isActiveGround = hoveredSwatch === index;
            const spanThirdOnMobile = swatches.length === 3 && index === 2;

            return (
              <button
                key={`${swatch.code}-${index}`}
                type="button"
                aria-label={`${swatch.code} ${swatch.name}, ${swatch.hex}. Copy hex value`}
                onPointerEnter={() => setHoveredSwatch(index)}
                onPointerLeave={() => setHoveredSwatch((prev) => (prev === index ? null : prev))}
                onFocus={() => setHoveredSwatch(index)}
                onBlur={() => setHoveredSwatch((prev) => (prev === index ? null : prev))}
                onClick={() => void handleCopy(swatch)}
                style={{ backgroundColor: swatch.hex, color: fg }}
                className={cn(
                  "group relative flex min-h-24 flex-col justify-between p-2.5 text-left transition-opacity focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring @sm:min-h-36 @sm:p-3",
                  spanThirdOnMobile && "col-span-2 @sm:col-span-1",
                )}
              >
                <div className="flex items-start justify-between gap-1">
                  <div className="min-w-0">
                    <div className="truncate font-mono text-[11px] font-semibold tracking-tight leading-tight">
                      {swatch.code}
                    </div>
                    <div className="mt-0.5 truncate text-[9px] font-medium tracking-[0.06em] uppercase opacity-95">
                      {swatch.name}
                    </div>
                  </div>
                  {isCopied ? (
                    <Check className="size-3.5 shrink-0" aria-hidden="true" />
                  ) : isActiveGround ? (
                    <span
                      aria-hidden="true"
                      className="mt-0.5 size-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: fg }}
                    />
                  ) : null}
                </div>

                <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 font-mono text-[8px] leading-tight tabular-nums @sm:text-[8.5px]">
                  <dt className="font-semibold">HEX</dt>
                  <dd className="truncate">{swatch.hex}</dd>
                  <dt className="font-semibold">CMYK</dt>
                  <dd className="truncate">{cmyk.join(" ")}</dd>
                  <dt className="font-semibold">RGB</dt>
                  <dd className="truncate">{rgb.join(" ")}</dd>
                </dl>
              </button>
            );
          })}
        </div>

        {/* Calm white specimen strip under the swatches (fixed light ground + dark text for >18:1 contrast) */}
        <div
          style={{ backgroundColor: "#ffffff", color: "#111111" }}
          className="flex min-h-7 items-center justify-center border-t border-black/10 px-3 py-1.5 text-center font-mono text-[9.5px] font-medium tracking-[0.14em] uppercase"
        >
          {stripText}
        </div>
      </div>

      {/* Live announcement for copy confirmation */}
      <span className="sr-only" role="status" aria-live="polite">
        {announcement}
      </span>
    </article>
  );
}
