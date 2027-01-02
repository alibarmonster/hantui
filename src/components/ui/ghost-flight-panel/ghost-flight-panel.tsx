"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { Pause, Play } from "lucide-react";
import { observeTheme } from "@/lib/color";
import { createDotGrid, type DotGrid } from "@/lib/dot-grid";
import { createSmearCache, paintMigrant, type SmearCache } from "@/lib/ghost-flight/bird";
import {
  DEFAULT_GHOST_FLIGHT_COLORS,
  DUSK_LAYERS,
  FORMULA_COUNT,
  MAX_STEER_PX,
  NARROW_STAGE_PX,
  SCRIPT_SCALE,
  STILL_TIME,
  buildDotGridPalette,
  clamp,
  composeFlightDotGrid,
  createOrderCache,
  evaluateFlightScene,
  formulaLayout,
  formulaPieces,
  paintBirdDotWash,
  paintDuskLayers,
  paintTrajectoryCurve,
  round2,
  sampleFormulaDots,
  scriptShift,
  wrapLoopTime,
  type ActiveFormula,
  type FlightSnapshot,
  type FormulaDotSample,
  type FormulaLayout,
  type GhostFlightPanelColors,
  type MathRun,
} from "@/lib/ghost-flight/scene";
import { runCanvasLoop, type CanvasLoop } from "@/lib/glyph/canvas-loop";
import { resolveCanvasColors } from "@/lib/glyph/glyph-atlas";
import { hashSeed } from "@/lib/random";
import { cn } from "@/lib/utils";

export type { GhostFlightPanelColors } from "@/lib/ghost-flight/scene";

/** One monospace telemetry reading displayed at the bottom of the side panel. */
export interface GhostFlightReading {
  /** Short uppercase label, e.g. `"GUST"` or `"SAMPLE DATA"`. */
  label: string;
  /** Reading value paired with `label`, e.g. `"4.2 M/S"`. Leave empty for a standalone note. */
  value: string;
}

/** Props of `GhostFlightPanel`. Remaining attributes pass through to the outer section. */
export interface GhostFlightPanelProps extends Omit<ComponentProps<"section">, "title" | "children" | "ref"> {
  /** Short display title at the top of the side panel. @default "/Reading the air." */
  title?: string;
  /** Supporting copy in the middle of the side panel. @default "Twelve sensors sit on the ridge and wait for weather. When a gust comes through, Pylonix tells you which way to lean." */
  description?: string;
  /** Monospace telemetry readings in the lower panel. Defaults to live beat, speed and lift readings. */
  readings?: readonly GhostFlightReading[];
  /** Optional short labels shown in place of the built-in flight motion formulas. */
  tags?: readonly string[];
  /** Wing-beat rate multiplier (`0.25..3`). @default 1 */
  beat?: number;
  /** Wind and ghost drift speed multiplier (`0.2..3`). @default 1 */
  speed?: number;
  /** Vertical heave and wing-tip curve amplitude multiplier (`0..2.5`). @default 1 */
  lift?: number;
  /** Controlled loop time in seconds (`0..12`). Omit to run the 12-second loop automatically. */
  time?: number;
  /** Called with the beat timestamp (`0..12`) when the user scrubs by clicking or activating a ghost. */
  onTimeChange?: (time: number) => void;
  /** Enables vertical pointer steering (`±40 px`) and ghost hover/click scrubbing. @default true */
  interactive?: boolean;
  /** Palette overrides for the side panel, dot grid, curve and bird tones. */
  colors?: GhostFlightPanelColors;
  /** Deterministic seed for dot breakup order and shimmer patterns. @default 1 */
  seed?: string | number;
  /** Pauses the loop on the current frame when true. @default false */
  paused?: boolean;
  /** Additional classes merged onto the outer section. */
  className?: string;
}

/** Inspected ghost telemetry shown while hovering or focusing a ghost beat. */
interface InspectedGhost {
  id: number;
  stampedAt: number;
  wingAngle: number;
  badgeLeft: number;
  badgeTop: number;
}

const FORMULA_SLOTS = Array.from({ length: FORMULA_COUNT }, (_, slot) => slot);
const GHOST_SLOTS = [0, 1, 2, 3, 4] as const;
/** The canvas redraws at most 30 times a second; the slack absorbs timer jitter. */
const FRAME_SECONDS = 1 / 30 - 0.003;

/** Formats a single reading line cleanly whether `value` is present or empty. */
function formatReadingLine(reading: GhostFlightReading): string {
  const label = reading.label.trim();
  const value = reading.value.trim();
  if (!label) return value;
  if (!value) return label;
  return `${label} ${value}`;
}

/** Renders math runs as SVG `<tspan>` elements, with sub and superscripts set by `dy`. */
function renderMathRuns(runs: readonly MathRun[], size: number, color: string) {
  return runs.map((run, index) => {
    const runSize = size * (run.sub || run.sup ? SCRIPT_SCALE : 1);
    const shift = (scriptShift(run) - scriptShift(runs[index - 1])) * size;
    return (
      <tspan
        key={index}
        fontStyle={run.italic ? "italic" : "normal"}
        fontSize={`${round2(runSize)}em`}
        dy={shift === 0 ? undefined : `${round2(shift / runSize)}em`}
        style={{ fill: color }}
      >
        {run.text}
      </tspan>
    );
  });
}

/** One formula (`inline`, `fraction` or custom `tag`) as SVG text around `(0, 0)`. */
function FormulaSvgContent({ layout, color }: { layout: FormulaLayout; color: string }) {
  const pieces = formulaPieces(layout);
  const tag = layout.kind === "tag";

  return (
    <g fontFamily={tag ? undefined : 'Georgia, "Times New Roman", serif'} className={tag ? "font-mono tracking-[0.14em]" : undefined}>
      {pieces.texts.map((line, index) => (
        <text
          key={index}
          x={`${round2(line.x)}em`}
          y={`${round2(line.y)}em`}
          textAnchor={line.anchor}
          dominantBaseline="central"
          xmlSpace="preserve"
          style={{ fill: color }}
        >
          {renderMathRuns(line.runs, line.size, color)}
        </text>
      ))}
      {pieces.bar ? (
        <line
          data-from={round2(pieces.bar.x1)}
          data-to={round2(pieces.bar.x2)}
          y1={0}
          y2={0}
          strokeWidth="1.2"
          style={{ stroke: color }}
        />
      ) : null}
    </g>
  );
}

interface LiveConfig {
  beat: number;
  speed: number;
  lift: number;
  controlledTime: number | undefined;
  interactive: boolean;
  tags: readonly string[] | undefined;
  seedNum: number;
  paused: boolean;
  colors: Required<GhostFlightPanelColors>;
}

/**
 * A dusk flight telemetry stage paired with a calm dark side panel: a slender dark bird of
 * passage beats its long wings over twilight mountain ridges, leaving one white dotted ghost a
 * beat, a thin curve through the wing tips, formulas that write themselves and fall into dots,
 * and an expanding pulse ring cycle.
 */
export function GhostFlightPanel({
  title = "/Reading the air.",
  description = "Twelve sensors sit on the ridge and wait for weather. When a gust comes through, Pylonix tells you which way to lean.",
  readings,
  tags,
  beat = 1,
  speed = 1,
  lift = 1,
  time,
  onTimeChange,
  interactive = true,
  colors,
  seed = 1,
  paused = false,
  className,
  style,
  ...props
}: GhostFlightPanelProps) {
  const uid = useId().replace(/:/g, "");
  const safeBeat = Number.isFinite(beat) ? clamp(beat, 0.25, 3) : 1;
  const safeSpeed = Number.isFinite(speed) ? clamp(speed, 0.2, 3) : 1;
  const safeLift = Number.isFinite(lift) ? clamp(lift, 0, 2.5) : 1;
  const seedNum = hashSeed(seed);

  const panelColor = colors?.panel ?? DEFAULT_GHOST_FLIGHT_COLORS.panel;
  const panelInkColor = colors?.panelInk ?? DEFAULT_GHOST_FLIGHT_COLORS.panelInk;
  const panelMutedColor = colors?.panelMuted ?? DEFAULT_GHOST_FLIGHT_COLORS.panelMuted;
  const dotColor = colors?.dot ?? DEFAULT_GHOST_FLIGHT_COLORS.dot;
  const dotMutedColor = colors?.dotMuted ?? DEFAULT_GHOST_FLIGHT_COLORS.dotMuted;
  const curveColor = colors?.curve ?? DEFAULT_GHOST_FLIGHT_COLORS.curve;
  const birdColor = colors?.bird ?? DEFAULT_GHOST_FLIGHT_COLORS.bird;
  const birdRimColor = colors?.birdRim ?? DEFAULT_GHOST_FLIGHT_COLORS.birdRim;

  const [userPaused, setUserPaused] = useState(false);
  const [inspected, setInspected] = useState<InspectedGhost | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const effectivePaused = Boolean(paused) || userPaused;

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const loopRef = useRef<CanvasLoop | null>(null);

  const formulaGroupRefs = useRef<(SVGGElement | null)[]>([null, null, null, null, null]);
  const formulaClipRefs = useRef<(SVGRectElement | null)[]>([null, null, null, null, null]);
  const formulaInkRefs = useRef<(SVGGElement | null)[]>([null, null, null, null, null]);
  const formulaPenRefs = useRef<(SVGCircleElement | null)[]>([null, null, null, null, null]);
  const ghostBtnRefs = useRef<(HTMLButtonElement | null)[]>([null, null, null, null, null]);
  const ghostMetaRef = useRef<({ id: number; stampedAt: number; wingAngle: number; x: number; y: number } | null)[]>([
    null,
    null,
    null,
    null,
    null,
  ]);

  const clockRef = useRef(time !== undefined ? wrapLoopTime(time) : 0);
  // The beat last scrubbed to, which a still picture shows.
  const scrubbedRef = useRef<number | null>(null);
  const targetSteerRef = useRef(0);
  const steerRef = useRef(0);
  const inspectedIdRef = useRef<number | null>(null);

  const liveRef = useRef<LiveConfig>({
    beat: safeBeat,
    speed: safeSpeed,
    lift: safeLift,
    controlledTime: time !== undefined && Number.isFinite(time) ? wrapLoopTime(time) : undefined,
    interactive,
    tags,
    seedNum,
    paused: effectivePaused,
    colors: {
      panel: panelColor,
      panelInk: panelInkColor,
      panelMuted: panelMutedColor,
      dot: dotColor,
      dotMuted: dotMutedColor,
      curve: curveColor,
      bird: birdColor,
      birdRim: birdRimColor,
    },
  });

  // Sync reactive props into the mutable loop config inside an effect (React Compiler safe).
  useEffect(() => {
    const controlled = time !== undefined && Number.isFinite(time) ? wrapLoopTime(time) : undefined;
    liveRef.current = {
      beat: safeBeat,
      speed: safeSpeed,
      lift: safeLift,
      controlledTime: controlled,
      interactive,
      tags,
      seedNum,
      paused: effectivePaused,
      colors: {
        panel: panelColor,
        panelInk: panelInkColor,
        panelMuted: panelMutedColor,
        dot: dotColor,
        dotMuted: dotMutedColor,
        curve: curveColor,
        bird: birdColor,
        birdRim: birdRimColor,
      },
    };
    if (controlled !== undefined) {
      clockRef.current = controlled;
    }
    if (!interactive) {
      targetSteerRef.current = 0;
      inspectedIdRef.current = null;
    }
    loopRef.current?.wake();
    loopRef.current?.redraw();
  }, [
    safeBeat,
    safeSpeed,
    safeLift,
    time,
    interactive,
    tags,
    seedNum,
    effectivePaused,
    panelColor,
    panelInkColor,
    panelMutedColor,
    dotColor,
    dotMutedColor,
    curveColor,
    birdColor,
    birdRimColor,
  ]);

  // Main single-rAF canvas engine (dusk WebP layers, sine curve, DotGrid, shaded bird, SVG formula sync).
  useEffect(() => {
    const host = stageRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let disposed = false;
    let cellPx = 4;
    let grid: DotGrid | null = null;
    let orderCache = createOrderCache(1024, liveRef.current.seedNum);
    let orderSeed = liveRef.current.seedNum;
    let smear: SmearCache = createSmearCache(150, liveRef.current.colors.bird);
    // Seconds gathered since the last drawn frame, to hold the canvas at 30 redraws a second.
    let pending = 0;

    let resolvedDot = DEFAULT_GHOST_FLIGHT_COLORS.dot;
    let resolvedDotMuted = DEFAULT_GHOST_FLIGHT_COLORS.dotMuted;
    let resolvedCurve = DEFAULT_GHOST_FLIGHT_COLORS.curve;
    let resolvedBird = DEFAULT_GHOST_FLIGHT_COLORS.bird;
    let resolvedRim = DEFAULT_GHOST_FLIGHT_COLORS.birdRim;

    const formulaSampleCache = new Map<string, FormulaDotSample>();
    const activeFormulaSamples = new Map<number, FormulaDotSample>();

    const refreshColors = () => {
      const c = liveRef.current.colors;
      const [dot, dotMuted, curve, bird, rim] = resolveCanvasColors(
        [c.dot, c.dotMuted, c.curve, c.bird, c.birdRim],
        host,
      );
      resolvedDot = dot;
      resolvedDotMuted = dotMuted;
      resolvedCurve = curve;
      resolvedBird = bird;
      resolvedRim = rim;
      if (grid) {
        grid.setColors(buildDotGridPalette(resolvedDot, resolvedDotMuted));
        grid.refresh();
      }
    };

    // Load the five generated transparent WebP dusk layers asynchronously; fallback paints immediately.
    const images: (HTMLImageElement | null)[] = DUSK_LAYERS.map(() => null);
    DUSK_LAYERS.forEach((layer, idx) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        if (!disposed) loopRef.current?.redraw();
      };
      img.src = layer.src;
      images[idx] = img;
    });

    const rebuildGrid = (width: number, height: number) => {
      const stageW = Math.max(120, width);
      const stageH = Math.max(120, height);
      cellPx = stageW < NARROW_STAGE_PX ? 3.25 : 4;
      const cols = Math.max(24, Math.ceil(stageW / cellPx));
      const rows = Math.max(24, Math.ceil(stageH / cellPx));
      grid = createDotGrid(canvas, {
        cols,
        rows,
        cell: cellPx,
        colors: buildDotGridPalette(resolvedDot, resolvedDotMuted),
        mark: "round",
        dot: 0.8,
      });
      orderSeed = liveRef.current.seedNum;
      orderCache = createOrderCache(cols * rows, orderSeed);
      formulaSampleCache.clear();
    };

    // Width and height of each written formula, measured once per size and wording.
    const inkBoxes = new Map<string, DOMRect>();

    const syncFormulaDom = (formulas: readonly ActiveFormula[]) => {
      const bySlot = new Map<number, ActiveFormula>();
      for (const f of formulas) bySlot.set(f.slot, f);

      for (const slot of FORMULA_SLOTS) {
        const g = formulaGroupRefs.current[slot];
        const rect = formulaClipRefs.current[slot];
        const ink = formulaInkRefs.current[slot];
        const pen = formulaPenRefs.current[slot];
        if (!g || !rect || !ink || !pen) continue;
        const item = bySlot.get(slot);
        if (!item || item.svgOpacity <= 0.01) {
          g.style.opacity = "0";
          continue;
        }
        g.setAttribute("transform", `translate(${round2(item.x)} ${round2(item.y)})`);
        g.style.fontSize = `${item.fontSize}px`;
        // Lines don't follow a changed font size on their own, so the fraction bar is set in px.
        const bar = g.querySelector<SVGLineElement>("line[data-from]");
        bar?.setAttribute("x1", String(round2(Number(bar.dataset.from) * item.fontSize)));
        bar?.setAttribute("x2", String(round2(Number(bar.dataset.to) * item.fontSize)));
        g.style.opacity = String(round2(item.svgOpacity));

        const key = `${slot}@${item.fontSize}@${item.layout.plain}`;
        let box = inkBoxes.get(key);
        if (!box) {
          box = ink.getBBox();
          if (box.width > 0) inkBoxes.set(key, box);
        }
        // The wording appears from left to right behind a small point of light.
        const written = (box.width + 12) * item.reveal;
        rect.setAttribute("x", String(round2(box.x - 6)));
        rect.setAttribute("y", String(round2(box.y - 8)));
        rect.setAttribute("width", String(round2(written)));
        rect.setAttribute("height", String(round2(box.height + 16)));
        pen.setAttribute("cx", String(round2(box.x - 6 + written)));
        pen.setAttribute("cy", String(round2(Math.sin(item.reveal * 34) * item.fontSize * 0.28)));
        pen.style.opacity = item.reveal > 0.02 && item.reveal < 0.98 ? "1" : "0";
      }
    };

    const syncGhostButtons = (snapshot: FlightSnapshot) => {
      const enabled = liveRef.current.interactive;
      for (const slot of GHOST_SLOTS) {
        const btn = ghostBtnRefs.current[slot];
        const ghost = enabled ? snapshot.ghosts[slot] : undefined;
        if (!btn) continue;
        // A ghost that has mostly left the stage takes no focus.
        if (!ghost || ghost.opacity < 0.16 || ghost.breakup > 0.72 || ghost.x < ghost.length * 0.25) {
          btn.style.display = "none";
          ghostMetaRef.current[slot] = null;
          continue;
        }
        const boxW = Math.max(48, Math.round(ghost.length));
        const boxH = Math.max(48, Math.round(ghost.length * 1.3));
        const left = round2(ghost.x - boxW * 0.55);
        const top = round2(ghost.pose.tip.y < 0 ? ghost.y - boxH * 0.8 : ghost.y - boxH * 0.2);
        btn.style.display = "block";
        btn.style.width = `${boxW}px`;
        btn.style.height = `${boxH}px`;
        btn.style.transform = `translate3d(${left}px, ${top}px, 0)`;

        const prev = ghostMetaRef.current[slot];
        const nextAngle = Math.round(ghost.pose.wingAngle);
        if (!prev || prev.stampedAt !== ghost.stampedAt || prev.id !== ghost.id) {
          btn.setAttribute(
            "aria-label",
            `Inspect ghost beat at ${ghost.stampedAt.toFixed(1)} seconds, wing angle ${nextAngle >= 0 ? "+" : ""}${nextAngle} degrees. Activate to scrub.`,
          );
        }
        ghostMetaRef.current[slot] = {
          id: ghost.id,
          stampedAt: ghost.stampedAt,
          wingAngle: nextAngle,
          x: ghost.x,
          y: ghost.y - ghost.length * 0.35,
        };
      }
    };

    refreshColors();

    const loop = runCanvasLoop({
      host,
      canvas,
      isPaused: () => {
        const cfg = liveRef.current;
        const steerSettled = Math.abs(steerRef.current - targetSteerRef.current) < 0.15;
        if (inspectedIdRef.current !== null) return steerSettled;
        if (cfg.controlledTime !== undefined) return steerSettled;
        return cfg.paused && steerSettled;
      },
      resize: (frame) => {
        refreshColors();
        rebuildGrid(frame.width, frame.height);
      },
      render: (frame) => {
        // Running frames are gathered up to a thirtieth of a second; redraws (dt 0) draw at once.
        let dt = 0;
        if (frame.dt > 0) {
          pending += frame.dt;
          if (pending < FRAME_SECONDS) return;
          dt = pending;
          pending = 0;
        }
        if (!grid) rebuildGrid(frame.width, frame.height);
        const activeGrid = grid;
        if (!activeGrid) return;

        const cfg = liveRef.current;
        if (cfg.seedNum !== orderSeed) {
          orderSeed = cfg.seedNum;
          orderCache = createOrderCache(activeGrid.length, orderSeed);
        }
        // Smooth vertical pointer steering (±40 px) without React re-renders.
        if (frame.still) {
          steerRef.current = 0;
        } else if (dt > 0) {
          const alpha = 1 - Math.exp(-dt / 0.13);
          steerRef.current += (targetSteerRef.current - steerRef.current) * alpha;
        }

        // Advance internal 12-second loop unless paused, inspecting a ghost, controlled or still.
        const runningClock =
          !frame.still &&
          !cfg.paused &&
          cfg.controlledTime === undefined &&
          inspectedIdRef.current === null;

        if (runningClock && dt > 0) {
          clockRef.current = wrapLoopTime(clockRef.current + dt);
        }

        const evalTime =
          cfg.controlledTime !== undefined
            ? cfg.controlledTime
            : frame.still
              ? (scrubbedRef.current ?? STILL_TIME)
              : clockRef.current;

        const maxGhosts = frame.still || frame.width < NARROW_STAGE_PX ? 3 : 5;
        const snapshot = evaluateFlightScene({
          time: evalTime,
          width: frame.width,
          height: frame.height,
          beat: cfg.beat,
          speed: cfg.speed,
          lift: cfg.lift,
          steerY: steerRef.current,
          maxGhosts,
          still: frame.still,
          tags: cfg.tags,
          seedNum: cfg.seedNum,
        });

        // Lazily sample dissolving formulas into dot-grid offsets.
        activeFormulaSamples.clear();
        for (const f of snapshot.formulas) {
          if (f.dissolve <= 0.02) continue;
          const key = `${f.layout.plain}@${cellPx}@${f.fontSize}`;
          let sample = formulaSampleCache.get(key);
          if (!sample) {
            sample = sampleFormulaDots(f.layout, cellPx, f.fontSize);
            formulaSampleCache.set(key, sample);
          }
          activeFormulaSamples.set(f.slot, sample);
        }

        // 1. Dusk sky & parallax mountain layers + thin wing-tip sine curve.
        ctx.save();
        ctx.setTransform(frame.dpr, 0, 0, frame.dpr, 0, 0);
        ctx.clearRect(0, 0, frame.width, frame.height);
        paintDuskLayers(ctx, frame.width, frame.height, snapshot.windOffset, images);
        paintTrajectoryCurve(ctx, snapshot, resolvedCurve);
        ctx.restore();

        // 2. Shared DotGrid layer (expanding rings, drifting dotted ghosts, dissolving formulas).
        composeFlightDotGrid(
          activeGrid,
          snapshot,
          cellPx,
          cfg.seedNum,
          inspectedIdRef.current,
          activeFormulaSamples,
          orderCache,
        );
        activeGrid.draw({ dpr: frame.dpr, force: true, clear: false });

        // 3. Solid dark bird with soft wing blur and horizon rim light, plus the dot wash on top.
        ctx.save();
        ctx.setTransform(frame.dpr, 0, 0, frame.dpr, 0, 0);
        const { bird } = snapshot;
        if (smear.length !== bird.length || smear.color !== resolvedBird) {
          smear = createSmearCache(bird.length, resolvedBird);
        }
        paintMigrant(ctx, snapshot.birdPose, bird, {
          color: resolvedBird,
          rim: resolvedRim,
          alpha: snapshot.birdOpacity,
          smear,
        });
        paintBirdDotWash(ctx, snapshot, cellPx, resolvedDot, resolvedDotMuted, orderCache);
        ctx.restore();

        // 4. Sync crisp SVG formula overlay & accessible ghost hit targets via DOM refs.
        syncFormulaDom(snapshot.formulas);
        syncGhostButtons(snapshot);
      },
    });

    loopRef.current = loop;
    // The written formulas are measured, so measure again once web fonts have arrived.
    void document.fonts.ready.then(() => {
      if (disposed) return;
      inkBoxes.clear();
      loop.redraw();
    });
    const unobserve = observeTheme(() => {
      refreshColors();
      loop.redraw();
    });

    return () => {
      disposed = true;
      loopRef.current = null;
      loop.dispose();
      unobserve();
      for (const img of images) {
        if (img) img.onload = null;
      }
    };
  }, []);

  const handleStagePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    if (event.pointerType === "touch") return;
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.height <= 0) return;
    const normY = clamp(((event.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
    targetSteerRef.current = normY * MAX_STEER_PX;
    loopRef.current?.wake();
    loopRef.current?.redraw();
  };

  const handleStagePointerLeave = () => {
    targetSteerRef.current = 0;
    inspectedIdRef.current = null;
    setInspected(null);
    loopRef.current?.wake();
    loopRef.current?.redraw();
  };

  const inspectGhostSlot = (slot: number) => {
    if (!interactive) return;
    const meta = ghostMetaRef.current[slot];
    if (!meta) return;
    const hostW = stageRef.current?.clientWidth ?? 360;
    const margin = Math.min(92, hostW * 0.28);
    inspectedIdRef.current = meta.id;
    setInspected({
      id: meta.id,
      stampedAt: meta.stampedAt,
      wingAngle: meta.wingAngle,
      badgeLeft: round2(clamp(meta.x, margin, Math.max(margin, hostW - margin))),
      badgeTop: round2(Math.max(14, meta.y - 76)),
    });
    loopRef.current?.wake();
    loopRef.current?.redraw();
  };

  const clearGhostInspection = (slot: number) => {
    const meta = ghostMetaRef.current[slot];
    if (meta && inspectedIdRef.current !== meta.id) return;
    inspectedIdRef.current = null;
    setInspected(null);
    loopRef.current?.wake();
    loopRef.current?.redraw();
  };

  const scrubToGhostSlot = (slot: number) => {
    if (!interactive) return;
    const meta = ghostMetaRef.current[slot];
    if (!meta) return;
    const targetTime = wrapLoopTime(meta.stampedAt);
    clockRef.current = targetTime;
    scrubbedRef.current = targetTime;
    inspectedIdRef.current = null;
    setInspected(null);
    onTimeChange?.(targetTime);
    setAnnouncement(
      `Scrubbed to ${targetTime.toFixed(1)} seconds, wing angle ${meta.wingAngle >= 0 ? "+" : ""}${meta.wingAngle} degrees.`,
    );
    loopRef.current?.wake();
    loopRef.current?.redraw();
  };

  const handleGhostKeyDown = (slot: number, event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      clearGhostInspection(slot);
      event.currentTarget.blur();
    }
  };

  const togglePause = () => {
    if (paused) return;
    setUserPaused((prev) => {
      const next = !prev;
      setAnnouncement(next ? "Flight animation paused." : "Flight animation playing.");
      return next;
    });
  };

  const visibleInspected = interactive ? inspected : null;

  const displayedReadings: readonly GhostFlightReading[] =
    readings && readings.length > 0
      ? readings
      : [
          { label: "BEAT", value: `${safeBeat.toFixed(2)} HZ` },
          { label: "SPEED", value: `${safeSpeed.toFixed(1)} M/S` },
          { label: "LIFT", value: `${safeLift.toFixed(2)} G` },
        ];

  const panelStyle: CSSProperties = {
    backgroundColor: panelColor,
    color: panelInkColor,
  };

  return (
    <section
      aria-label={title.replace(/^\//, "").trim() || "Ghost flight panel"}
      className={cn(
        "@container relative w-full overflow-hidden rounded-xl border border-white/10 shadow-sm",
        className,
      )}
      style={style}
      {...props}
    >
      <div className="grid grid-cols-1 @[680px]:grid-cols-[minmax(0,1.62fr)_minmax(240px,1fr)]">
        {/* Left / Top: Dusk alpine flight stage */}
        <div
          ref={stageRef}
          onPointerMove={handleStagePointerMove}
          onPointerLeave={handleStagePointerLeave}
          onPointerCancel={handleStagePointerLeave}
          className="relative aspect-[4/3] min-h-[290px] w-full overflow-hidden bg-[#182946] select-none @[680px]:aspect-auto @[680px]:min-h-[480px] @[960px]:min-h-[540px]"
        >
          <canvas
            ref={canvasRef}
            role="img"
            aria-label="A dark bird flying over layered blue mountain ridges at dusk, leaving white dotted ghost copies of each wing beat, a thin sine curve through the wing tips, and small motion formulas."
            className="block h-full w-full"
          />

          {/* Crisp vector SVG formulas that write themselves in and fade out as dots take over */}
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
          >
            <defs>
              {FORMULA_SLOTS.map((slot) => (
                <clipPath key={slot} id={`${uid}-fclip-${slot}`}>
                  <rect
                    ref={(node) => {
                      formulaClipRefs.current[slot] = node;
                    }}
                    width={0}
                    height={0}
                  />
                </clipPath>
              ))}
            </defs>
            {FORMULA_SLOTS.map((slot) => (
              <g
                key={slot}
                ref={(node) => {
                  formulaGroupRefs.current[slot] = node;
                }}
                style={{
                  opacity: 0,
                  filter: "drop-shadow(0 0 3px rgba(214, 230, 255, 0.85)) drop-shadow(0 0 10px rgba(150, 185, 255, 0.5))",
                }}
              >
                <g clipPath={`url(#${uid}-fclip-${slot})`}>
                  <g
                    ref={(node) => {
                      formulaInkRefs.current[slot] = node;
                    }}
                  >
                    <FormulaSvgContent layout={formulaLayout(slot, tags)} color={dotColor} />
                  </g>
                </g>
                <circle
                  ref={(node) => {
                    formulaPenRefs.current[slot] = node;
                  }}
                  r={1.8}
                  style={{ fill: dotColor, opacity: 0 }}
                />
              </g>
            ))}
          </svg>

          {/* Interactive ghost hit targets (hover to inspect beat, click/Enter to scrub) */}
          {interactive
            ? GHOST_SLOTS.map((slot) => (
                <button
                  key={slot}
                  ref={(node) => {
                    ghostBtnRefs.current[slot] = node;
                  }}
                  type="button"
                  onPointerEnter={() => inspectGhostSlot(slot)}
                  onPointerLeave={() => clearGhostInspection(slot)}
                  onFocus={() => inspectGhostSlot(slot)}
                  onBlur={() => clearGhostInspection(slot)}
                  onClick={() => scrubToGhostSlot(slot)}
                  onKeyDown={(event) => handleGhostKeyDown(slot, event)}
                  style={{ display: "none" }}
                  className="absolute top-0 left-0 min-h-11 min-w-11 cursor-pointer rounded-md border border-transparent bg-transparent transition-colors hover:border-white/30 focus-visible:border-white/60 focus-visible:ring-2 focus-visible:ring-sky-200/90"
                />
              ))
            : null}

          {/* Floating beat readout badge when a ghost is hovered or keyboard-focused */}
          {visibleInspected ? (
            <div
              aria-hidden="true"
              style={{
                left: `${visibleInspected.badgeLeft}px`,
                top: `${visibleInspected.badgeTop}px`,
              }}
              className="pointer-events-none absolute -translate-x-1/2 rounded-md border border-white/20 bg-[#142038]/90 px-2.5 py-1.5 font-mono text-[11px] leading-tight tracking-[0.08em] text-[#f1f5fa] shadow-md backdrop-blur-xs"
            >
              <div className="flex items-center gap-2 whitespace-nowrap tabular-nums">
                <span>T {visibleInspected.stampedAt.toFixed(2)}S</span>
                <span className="opacity-45">/</span>
                <span>
                  WING {visibleInspected.wingAngle >= 0 ? "+" : ""}
                  {visibleInspected.wingAngle}°
                </span>
              </div>
              <div className="mt-0.5 text-[10px] tracking-[0.06em] text-[#b7c4d8]">CLICK TO SCRUB</div>
            </div>
          ) : null}
        </div>

        {/* Right / Bottom: Calm dark telemetry panel */}
        <div
          style={panelStyle}
          className="flex flex-col justify-between gap-8 px-6 py-6 @[680px]:px-8 @[680px]:py-8 @[960px]:px-10 @[960px]:py-9"
        >
          <div className="flex items-start justify-between gap-3">
            <h2
              className="font-serif text-[clamp(1.3rem,2.4cqi,1.75rem)] font-normal leading-tight tracking-[-0.015em]"
              style={{ color: panelInkColor }}
            >
              {title}
            </h2>

            <button
              type="button"
              onClick={togglePause}
              disabled={Boolean(paused)}
              aria-pressed={effectivePaused}
              aria-label={effectivePaused ? "Play flight animation" : "Pause flight animation"}
              title={effectivePaused ? "Play" : "Pause"}
              style={{ color: panelInkColor }}
              className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/14 bg-white/[0.04] transition-colors hover:bg-white/[0.10] focus-visible:ring-2 focus-visible:ring-sky-200/90 disabled:cursor-default disabled:opacity-50"
            >
              {effectivePaused ? <Play className="h-4 w-4" aria-hidden="true" /> : <Pause className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>

          <p
            className="max-w-[34ch] text-[13.5px] leading-[1.58] @[960px]:text-[14px]"
            style={{ color: panelMutedColor }}
          >
            {description}
          </p>

          <div className="space-y-2.5">
            {visibleInspected ? (
              <div
                className="inline-flex items-center gap-2 rounded border border-white/15 bg-white/[0.06] px-2.5 py-1 font-mono text-[11px] tracking-[0.1em] uppercase tabular-nums"
                style={{ color: panelInkColor }}
              >
                <span>BEAT {visibleInspected.stampedAt.toFixed(1)}S</span>
                <span className="opacity-45">·</span>
                <span>
                  ANGLE {visibleInspected.wingAngle >= 0 ? "+" : ""}
                  {visibleInspected.wingAngle}°
                </span>
              </div>
            ) : null}

            <ul className="space-y-1.5 font-mono text-[11px] leading-snug tracking-[0.11em] uppercase tabular-nums">
              {displayedReadings.map((reading, index) => (
                <li
                  key={`${reading.label}-${index}`}
                  className="flex items-center gap-2.5"
                  style={{ color: panelMutedColor }}
                >
                  <span
                    aria-hidden="true"
                    className="h-1 w-1 shrink-0 rounded-full"
                    style={{ backgroundColor: panelInkColor }}
                  />
                  <span>{formatReadingLine(reading)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Live region announces scrubbing and pause toggles once per user action */}
      <span className="sr-only" role="status" aria-live="polite">
        {announcement}
      </span>
    </section>
  );
}
