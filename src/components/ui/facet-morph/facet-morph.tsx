"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { observeTheme } from "@/lib/color";
import {
  copyShapeToBuffers,
  createFrameBuffers,
  getProjectedLandmark,
  getTrianglePairing,
  morphFromSnapshot,
  morphPitchScale,
  pairSnapshotToShape,
  projectMesh,
  type FacetShapeId,
  type FacetTrianglePairing,
} from "@/lib/facets/mesh";
import { FACET_SHAPE_IDS, FACET_TRIANGLE_COUNT, getFacetShape } from "@/lib/facets/shapes";
import { runCanvasLoop, type CanvasLoop } from "@/lib/glyph/canvas-loop";
import { resolveCanvasColors } from "@/lib/glyph/glyph-atlas";
import { createRandom } from "@/lib/random";
import { cn } from "@/lib/utils";

export type { FacetShapeId };

/** Default four crisp flat-shading tones from brightest highlight to deepest facet shadow. */
export const DEFAULT_FACET_TONES: readonly [string, string, string, string] = [
  "#f5f5f3",
  "#cbcbc9",
  "#8e8e8c",
  "#4b4b49",
];

/** Default studio micro-copy placed along the two broken concentric rings. */
export const DEFAULT_FACET_RINGS: readonly [string, string] = [
  "SINGLE SHEET · SIXTY-FOUR PLANES · ZERO CUTS · FOLDED SOLID · PAPER TOPOLOGY · CONTINUOUS MORPH",
  "EDGE-ON TRANSITION · FOUR-TONE SHADE · LIVE PROJECTION · FLAT FACETS",
];

const AUTO_TURN_RAD_PER_SEC = (Math.PI * 2) / 18;
const MORPH_DURATION_SEC = 0.9;
const SCRAMBLE_DURATION_SEC = 0.44;
const RESUME_DELAY_SEC = 1.6;
const BASE_PITCH = 0.14;
const HEX_DIGITS = "0123456789ABCDEF";
const BOX_LAG_RATES = [9.6, 8.2, 7.2, 6.4] as const;

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const approach = (dt: number, rate: number): number => 1 - Math.exp(-dt * rate);

export interface FacetMorphProps extends Omit<ComponentProps<"div">, "children"> {
  /** Controlled active shape identifier. When provided, changes trigger an edge-on morph to the new solid. */
  shape?: FacetShapeId;
  /** Initial shape identifier when uncontrolled. @default "hare" */
  defaultShape?: FacetShapeId;
  /** Called whenever the active shape changes via autoplay, arrow keys, or previous/next controls. */
  onShapeChange?: (shape: FacetShapeId) => void;
  /** Ordered sequence of shapes cycled during autoplay and keyboard stepping. @default ["hare", "whale", "balloon", "bear", "boat", "crane"] */
  shapes?: readonly FacetShapeId[];
  /** Automatically morph through `shapes` after each hold interval. @default true */
  autoplay?: boolean;
  /** Milliseconds spent turning each solid before morphing through its edge-on pose. @default 3500 */
  interval?: number;
  /** Continuous turntable rotation speed multiplier (`1` equals one turn every 18 seconds). @default 1 */
  speed?: number;
  /** Four flat-shading tones ordered from lightest (`tones[0]`) to darkest (`tones[3]`). @default ["#f5f5f3", "#cbcbc9", "#8e8e8c", "#4b4b49"] */
  tones?: readonly [string, string, string, string];
  /** Show the outer bounding frame, shape name tag, and lagging landmark boxes with hatched overlaps. @default true */
  annotations?: boolean;
  /** Up to two short strings curved along broken circular text rings behind the solid. Pass `[]` to hide rings. */
  rings?: readonly string[];
  /** Enable drag-to-turn, arrow-key shape stepping, and previous/next controls. @default true */
  interactive?: boolean;
  /** Pause automatic rotation and cycling while keeping drag and keyboard controls responsive. @default false */
  paused?: boolean;
  /** Accessible label for the stage. Defaults to a description naming the current shape. */
  label?: string;
  /** Additional classes applied to the outer stage container. */
  className?: string;
}

interface BoxTracker {
  x: number;
  y: number;
  initialized: boolean;
}

interface BoundsTracker {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  initialized: boolean;
}

interface MotionState {
  currentId: FacetShapeId;
  targetId: FacetShapeId;
  morphing: boolean;
  morphElapsed: number;
  holdElapsed: number;
  yaw: number;
  pitchOffset: number;
  velYaw: number;
  dragging: boolean;
  resumeTimer: number;
  ringOuterDeg: number;
  ringInnerDeg: number;
  scrambleRemaining: number;
  scrambleSeed: number;
  lastScrambleTick: number;
  boxesSettled: boolean;
  boxes: [BoxTracker, BoxTracker, BoxTracker, BoxTracker];
  bounds: BoundsTracker;
}

interface LiveSettings {
  shapes: readonly FacetShapeId[];
  autoplay: boolean;
  intervalSec: number;
  speed: number;
  tones: readonly [string, string, string, string];
  annotations: boolean;
  interactive: boolean;
  paused: boolean;
  controlled: boolean;
}

/** Builds a crisp fine 45-degree diagonal hatching pattern for box-over-solid overlaps. */
function createHatchPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (typeof document === "undefined") return null;
  const tile = document.createElement("canvas");
  const size = 4;
  tile.width = size;
  tile.height = size;
  const tctx = tile.getContext("2d");
  if (!tctx) return null;

  tctx.fillStyle = "#0a0a0c";
  tctx.fillRect(0, 0, size, size);
  tctx.strokeStyle = "#f2f2f0";
  tctx.lineWidth = 1.05;
  tctx.beginPath();
  tctx.moveTo(-1, size + 1);
  tctx.lineTo(size + 1, -1);
  tctx.moveTo(-1, 1);
  tctx.lineTo(1, -1);
  tctx.moveTo(size - 1, size + 1);
  tctx.lineTo(size + 1, size - 1);
  tctx.stroke();

  return ctx.createPattern(tile, "repeat");
}

/** Generates a circular arc SVG path centered at `(cx, cy)` with radius `r`. */
function describeArc(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const startRad = ((startDeg - 90) * Math.PI) / 180;
  const endRad = ((endDeg - 90) * Math.PI) / 180;
  const x1 = cx + r * Math.cos(startRad);
  const y1 = cy + r * Math.sin(startRad);
  const x2 = cx + r * Math.cos(endRad);
  const y2 = cy + r * Math.sin(endRad);
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

/** Splits a ring string cleanly into `arcCount` balanced phrases for broken ring arcs. */
function splitRingText(text: string, arcCount: number): string[] {
  const cleaned = text.trim();
  if (!cleaned) return [];
  const parts = cleaned
    .split("·")
    .map((segment) => segment.trim())
    .filter(Boolean);
  if (parts.length >= arcCount) {
    const out: string[] = [];
    for (let i = 0; i < arcCount; i++) {
      const start = Math.floor((i * parts.length) / arcCount);
      const end = Math.floor(((i + 1) * parts.length) / arcCount);
      out.push(parts.slice(start, end).join(" · "));
    }
    return out;
  }
  return Array.from({ length: arcCount }, () => cleaned);
}

const OUTER_RING_ARCS = [
  describeArc(200, 200, 166, 8, 108),
  describeArc(200, 200, 166, 128, 228),
  describeArc(200, 200, 166, 248, 348),
] as const;

const INNER_RING_ARCS = [
  describeArc(200, 200, 112, 22, 162),
  describeArc(200, 200, 112, 202, 342),
] as const;

function sanitizeShapes(shapes?: readonly FacetShapeId[]): readonly FacetShapeId[] {
  if (!shapes || shapes.length === 0) return FACET_SHAPE_IDS;
  const valid = shapes.filter((id) => Boolean(getFacetShape(id)));
  return valid.length > 0 ? valid : FACET_SHAPE_IDS;
}

function resolveInitialId(
  controlledShape: FacetShapeId | undefined,
  defaultShape: FacetShapeId | undefined,
  list: readonly FacetShapeId[],
): FacetShapeId {
  if (controlledShape) return getFacetShape(controlledShape).id;
  if (defaultShape) return getFacetShape(defaultShape).id;
  return list[0] ?? "hare";
}

function scrambleCode(seed: number, slot: number, tick: number): string {
  const rng = createRandom(`facet:${seed}:${slot}:${tick}`);
  const a = HEX_DIGITS[rng.int(0, 15)];
  const b = HEX_DIGITS[rng.int(0, 15)];
  const c = HEX_DIGITS[rng.int(0, 15)];
  return `#${a}${b}${c}`;
}

/**
 * A low-poly folded-paper 3D solid that turns smoothly, flattens edge-on into a crisp horizontal
 * sheet, and unfolds into the next silhouette (`hare`, `whale`, `balloon`, `bear`, `boat`, `crane`).
 * Includes lagging screen-space annotation frames with diagonal hatched overlaps, scrambling hex
 * tags, two broken rings of circular studio text, drag-to-turn momentum, and keyboard stepping.
 *
 * ```tsx
 * <FacetMorph defaultShape="hare" className="max-w-md rounded-xl" />
 * ```
 */
export function FacetMorph({
  shape,
  defaultShape = "hare",
  onShapeChange,
  shapes,
  autoplay = true,
  interval = 3500,
  speed = 1,
  tones = DEFAULT_FACET_TONES,
  annotations = true,
  rings = DEFAULT_FACET_RINGS,
  interactive = true,
  paused = false,
  label,
  className,
  ...props
}: FacetMorphProps) {
  const uid = useId().replace(/:/g, "");
  const safeShapes = useMemo(() => sanitizeShapes(shapes), [shapes]);
  const isControlled = shape !== undefined;

  const [uncontrolledId, setUncontrolledId] = useState<FacetShapeId>(() =>
    resolveInitialId(shape, defaultShape, safeShapes),
  );
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const activeId: FacetShapeId = isControlled ? getFacetShape(shape).id : uncontrolledId;
  const activeShape = getFacetShape(activeId);

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const outerRingRef = useRef<SVGSVGElement>(null);
  const innerRingRef = useRef<SVGSVGElement>(null);
  const nameTagRef = useRef<HTMLSpanElement>(null);
  const codeTag0Ref = useRef<HTMLSpanElement>(null);
  const codeTag1Ref = useRef<HTMLSpanElement>(null);
  const codeTag2Ref = useRef<HTMLSpanElement>(null);
  const codeTag3Ref = useRef<HTMLSpanElement>(null);

  const buffersRef = useRef(createFrameBuffers(FACET_TRIANGLE_COUNT));
  const snapCornersRef = useRef(new Float32Array(FACET_TRIANGLE_COUNT * 9));
  const snapLandmarksRef = useRef(new Float32Array(12));
  const activePairingRef = useRef<FacetTrianglePairing | null>(null);
  const loopRef = useRef<CanvasLoop | null>(null);
  const onShapeChangeRef = useRef(onShapeChange);

  const resolvedIntervalSec = Number.isFinite(interval) ? Math.max(0.6, interval / 1000) : 3.5;
  const resolvedSpeed = Number.isFinite(speed) ? clamp(speed, -4, 4) : 1;

  const settingsRef = useRef<LiveSettings>({
    shapes: safeShapes,
    autoplay,
    intervalSec: resolvedIntervalSec,
    speed: resolvedSpeed,
    tones,
    annotations,
    interactive,
    paused,
    controlled: isControlled,
  });

  const motionRef = useRef<MotionState>({
    currentId: activeId,
    targetId: activeId,
    morphing: false,
    morphElapsed: 0,
    holdElapsed: 0,
    yaw: activeShape.defaultYaw,
    pitchOffset: 0,
    velYaw: 0,
    dragging: false,
    resumeTimer: 0,
    ringOuterDeg: 0,
    ringInnerDeg: 0,
    scrambleRemaining: 0,
    scrambleSeed: 1,
    lastScrambleTick: -1,
    boxesSettled: true,
    boxes: [
      { x: 0, y: 0, initialized: false },
      { x: 0, y: 0, initialized: false },
      { x: 0, y: 0, initialized: false },
      { x: 0, y: 0, initialized: false },
    ],
    bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0, initialized: false },
  });

  const resolvedTonesRef = useRef<string[]>([...DEFAULT_FACET_TONES]);

  const triggerMorphTo = useCallback((nextId: FacetShapeId) => {
    const m = motionRef.current;
    if (m.targetId === nextId && !m.morphing && m.currentId === nextId) return;

    const buffers = buffersRef.current;
    const snapCorners = snapCornersRef.current;
    const snapLandmarks = snapLandmarksRef.current;
    const nextShape = getFacetShape(nextId);
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduced) {
      m.currentId = nextId;
      m.targetId = nextId;
      m.morphing = false;
      m.morphElapsed = 0;
      m.holdElapsed = 0;
      m.scrambleRemaining = 0;
      copyShapeToBuffers(nextShape, buffers.morphed, buffers.landmarkMorphed);
      copyShapeToBuffers(nextShape, snapCorners, snapLandmarks);
      activePairingRef.current = null;
      m.yaw = nextShape.defaultYaw;
      m.pitchOffset = 0;
      loopRef.current?.redraw();
      const canvas = canvasRef.current;
      if (canvas && typeof canvas.animate === "function") {
        canvas.animate([{ opacity: 0.35 }, { opacity: 1 }], {
          duration: 220,
          easing: "ease-out",
        });
      }
      return;
    }

    // Snapshot the current interpolated triangles so mid-flight interruptions never jump.
    if (m.morphing) {
      snapCorners.set(buffers.morphed);
      snapLandmarks.set(buffers.landmarkMorphed);
      activePairingRef.current = pairSnapshotToShape(snapCorners, nextShape);
    } else {
      const fromShape = getFacetShape(m.currentId);
      copyShapeToBuffers(fromShape, snapCorners, snapLandmarks);
      activePairingRef.current = getTrianglePairing(fromShape, nextShape);
    }

    m.targetId = nextId;
    m.morphing = true;
    m.morphElapsed = 0;
    m.holdElapsed = 0;
    m.scrambleRemaining = SCRAMBLE_DURATION_SEC;
    m.scrambleSeed += 1;
    m.lastScrambleTick = -1;
    m.boxesSettled = false;
    loopRef.current?.wake();
  }, []);

  useEffect(() => {
    onShapeChangeRef.current = onShapeChange;
    settingsRef.current = {
      shapes: safeShapes,
      autoplay,
      intervalSec: resolvedIntervalSec,
      speed: resolvedSpeed,
      tones,
      annotations,
      interactive,
      paused,
      controlled: isControlled,
    };
  });

  // React to controlled or uncontrolled shape changes smoothly.
  useEffect(() => {
    const m = motionRef.current;
    if (m.targetId !== activeId) {
      triggerMorphTo(activeId);
    }
    loopRef.current?.redraw();
    loopRef.current?.wake();
  }, [activeId, triggerMorphTo]);

  // Repaint when visual props change.
  const tonesKey = tones.join("|");
  useEffect(() => {
    const host = stageRef.current;
    const syncColors = () => {
      if (!host) return;
      resolvedTonesRef.current = resolveCanvasColors(settingsRef.current.tones, host);
      loopRef.current?.redraw();
    };
    syncColors();
    const stopTheme = observeTheme(syncColors);
    loopRef.current?.wake();
    return stopTheme;
  }, [tonesKey, annotations, autoplay, paused, resolvedSpeed, resolvedIntervalSec, safeShapes]);

  // Single rAF render loop via shared `runCanvasLoop` (pause offscreen, hidden tab, DPR cap, reduced motion).
  useEffect(() => {
    const host = stageRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!host || !canvas || !ctx) return;

    const buffers = buffersRef.current;
    const snapCorners = snapCornersRef.current;
    const snapLandmarks = snapLandmarksRef.current;
    const initialShape = getFacetShape(motionRef.current.currentId);
    copyShapeToBuffers(initialShape, buffers.morphed, buffers.landmarkMorphed);
    copyShapeToBuffers(initialShape, snapCorners, snapLandmarks);
    resolvedTonesRef.current = resolveCanvasColors(settingsRef.current.tones, host);

    let hatchPattern = createHatchPattern(ctx);

    const loop = runCanvasLoop({
      host,
      canvas,
      isPaused: () => {
        const s = settingsRef.current;
        const m = motionRef.current;
        const coasting = Math.abs(m.velYaw) > 0.004 || Math.abs(m.pitchOffset) > 0.003;
        const scrambling = m.scrambleRemaining > 0;
        const settling = s.annotations && !m.boxesSettled;
        const canAutoTurn = !s.paused && Math.abs(s.speed) > 0.0005;
        const canAutoMorph = !s.paused && s.autoplay && s.shapes.length > 1;
        return (
          !m.dragging &&
          !coasting &&
          !m.morphing &&
          !scrambling &&
          !settling &&
          !canAutoTurn &&
          !canAutoMorph
        );
      },
      render: ({ dt, still, width, height, dpr }) => {
        const s = settingsRef.current;
        const m = motionRef.current;
        const palette = resolvedTonesRef.current;

        if (!hatchPattern) hatchPattern = createHatchPattern(ctx);

        // 1. Advance kinematics when live.
        if (dt > 0 && !still) {
          if (m.morphing) {
            m.morphElapsed += dt;
            const progress = clamp(m.morphElapsed / MORPH_DURATION_SEC, 0, 1);
            const targetShape = getFacetShape(m.targetId);
            const pairing =
              activePairingRef.current ??
              getTrianglePairing(getFacetShape(m.currentId), targetShape);
            morphFromSnapshot(
              snapCorners,
              snapLandmarks,
              targetShape,
              pairing,
              progress,
              buffers.morphed,
              buffers.landmarkMorphed,
            );
            if (progress >= 0.5 && m.currentId !== m.targetId) {
              m.currentId = m.targetId;
            }
            if (progress >= 1) {
              m.morphing = false;
              m.morphElapsed = 0;
              m.currentId = m.targetId;
              copyShapeToBuffers(targetShape, buffers.morphed, buffers.landmarkMorphed);
              copyShapeToBuffers(targetShape, snapCorners, snapLandmarks);
              activePairingRef.current = null;
            }
          } else {
            copyShapeToBuffers(
              getFacetShape(m.currentId),
              buffers.morphed,
              buffers.landmarkMorphed,
            );
            if (!s.paused && s.autoplay && !m.dragging && s.shapes.length > 1) {
              m.holdElapsed += dt;
              if (m.holdElapsed >= s.intervalSec) {
                m.holdElapsed = 0;
                const idx = s.shapes.indexOf(m.currentId);
                const nextId = s.shapes[(idx + 1) % s.shapes.length] ?? s.shapes[0];
                if (nextId && nextId !== m.currentId) {
                  if (s.controlled) {
                    onShapeChangeRef.current?.(nextId);
                  } else {
                    const fromShape = getFacetShape(m.currentId);
                    const nextShape = getFacetShape(nextId);
                    copyShapeToBuffers(fromShape, snapCorners, snapLandmarks);
                    activePairingRef.current = getTrianglePairing(fromShape, nextShape);
                    m.targetId = nextId;
                    m.morphing = true;
                    m.morphElapsed = 0;
                    m.scrambleRemaining = SCRAMBLE_DURATION_SEC;
                    m.scrambleSeed += 1;
                    m.lastScrambleTick = -1;
                    setUncontrolledId(nextId);
                    onShapeChangeRef.current?.(nextId);
                  }
                }
              }
            }
          }

          if (!m.dragging) {
            if (Math.abs(m.velYaw) > 0.002) {
              m.yaw += m.velYaw * dt;
              m.velYaw *= Math.exp(-dt * 3.6);
            } else {
              m.velYaw = 0;
            }

            if (Math.abs(m.pitchOffset) > 0.001) {
              m.pitchOffset *= Math.exp(-dt * 4.2);
              if (Math.abs(m.pitchOffset) < 0.001) m.pitchOffset = 0;
            }

            if (m.resumeTimer > 0) {
              m.resumeTimer = Math.max(0, m.resumeTimer - dt);
            }

            if (!s.paused && Math.abs(s.speed) > 0.0005) {
              const ramp = m.resumeTimer > 0 ? 0.15 : 1;
              const morphBoost = m.morphing ? 1.55 : 1;
              m.yaw += AUTO_TURN_RAD_PER_SEC * s.speed * ramp * morphBoost * dt;
            }
          }

          if (!s.paused) {
            const ringStep = dt * s.speed;
            m.ringOuterDeg = (m.ringOuterDeg + ringStep * 7.5) % 360;
            m.ringInnerDeg = (m.ringInnerDeg - ringStep * 10.5) % 360;
          }

          if (m.scrambleRemaining > 0) {
            m.scrambleRemaining = Math.max(0, m.scrambleRemaining - dt);
          }
        } else if (still) {
          const stillShape = getFacetShape(m.targetId);
          m.currentId = stillShape.id;
          m.morphing = false;
          m.scrambleRemaining = 0;
          copyShapeToBuffers(stillShape, buffers.morphed, buffers.landmarkMorphed);
        }

        // Update circular ring rotation transforms directly (no React re-render).
        if (outerRingRef.current) {
          outerRingRef.current.style.transform = `rotate(${(still ? 0 : m.ringOuterDeg).toFixed(2)}deg)`;
        }
        if (innerRingRef.current) {
          innerRingRef.current.style.transform = `rotate(${(still ? 0 : m.ringInnerDeg).toFixed(2)}deg)`;
        }

        // 2. Project 3D solid to 2D canvas coordinates.
        const displayShape = getFacetShape(
          m.morphing && m.morphElapsed / MORPH_DURATION_SEC >= 0.5 ? m.targetId : m.currentId,
        );
        const minSide = Math.min(width, height);
        const radius = clamp(minSide * 0.31, 56, 175);
        const centerX = width / 2;
        const centerY = height / 2 + 2;
        const morphProgress = m.morphing ? clamp(m.morphElapsed / MORPH_DURATION_SEC, 0, 1) : 0;
        const effectivePitch =
          (BASE_PITCH + m.pitchOffset) * (m.morphing ? morphPitchScale(morphProgress) : 1);

        const { faces, bounds } = projectMesh(buffers, {
          yaw: m.yaw,
          pitch: effectivePitch,
          centerX,
          centerY,
          radius,
          perspective: 0.24,
          hiddenSource: m.morphing ? undefined : displayShape.triangles,
        });

        // 3. Paint the crisp 4-tone folded-paper solid.
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);

        ctx.lineJoin = "round";
        ctx.lineWidth = 0.72;
        for (let i = 0; i < faces.length; i++) {
          const f = faces[i];
          const fill = palette[f.toneIndex] ?? DEFAULT_FACET_TONES[f.toneIndex];
          ctx.fillStyle = fill;
          ctx.strokeStyle = fill;
          ctx.beginPath();
          ctx.moveTo(f.ax, f.ay);
          ctx.lineTo(f.bx, f.by);
          ctx.lineTo(f.cx, f.cy);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }

        // 4. Paint annotations: hatched overlap patches, 1px hairline frames, and transform-driven DOM tags.
        if (!s.annotations) return;

        const padX = clamp(minSide * 0.045, 10, 22);
        const padY = clamp(minSide * 0.045, 10, 22);
        const goalMinX = clamp(bounds.minX - padX, 10, width - 26);
        const goalMinY = clamp(bounds.minY - padY, 24, height - 26);
        const goalMaxX = clamp(bounds.maxX + padX, goalMinX + 20, width - 10);
        const goalMaxY = clamp(bounds.maxY + padY, goalMinY + 14, height - 10);

        const snapNow = still || dt === 0 || !m.bounds.initialized;
        const bEase = snapNow ? 1 : approach(dt, 11);
        m.bounds.minX = snapNow ? goalMinX : m.bounds.minX + (goalMinX - m.bounds.minX) * bEase;
        m.bounds.minY = snapNow ? goalMinY : m.bounds.minY + (goalMinY - m.bounds.minY) * bEase;
        m.bounds.maxX = snapNow ? goalMaxX : m.bounds.maxX + (goalMaxX - m.bounds.maxX) * bEase;
        m.bounds.maxY = snapNow ? goalMaxY : m.bounds.maxY + (goalMaxY - m.bounds.maxY) * bEase;
        m.bounds.initialized = true;

        const boxCount = width < 400 ? 2 : 4;
        const boxSize = Math.round(clamp(minSide * 0.145, 36, 58));
        const halfBox = boxSize / 2;
        const aimShape = getFacetShape(m.targetId);

        const boxRects: Array<{ x: number; y: number }> = [];
        let settled =
          Math.abs(goalMinX - m.bounds.minX) < 0.4 &&
          Math.abs(goalMinY - m.bounds.minY) < 0.4 &&
          Math.abs(goalMaxX - m.bounds.maxX) < 0.4 &&
          Math.abs(goalMaxY - m.bounds.maxY) < 0.4;
        for (let i = 0; i < 4; i++) {
          const lm = getProjectedLandmark(buffers, i);
          const goalX = clamp(lm.x, halfBox + 8, Math.max(halfBox + 8, width - halfBox - 8));
          const goalY = clamp(lm.y, halfBox + 22, Math.max(halfBox + 22, height - halfBox - 8));
          const tracker = m.boxes[i];
          const instantBox = still || !tracker.initialized;
          const k = instantBox ? 1 : approach(dt, BOX_LAG_RATES[i]);
          tracker.x = instantBox ? goalX : tracker.x + (goalX - tracker.x) * k;
          tracker.y = instantBox ? goalY : tracker.y + (goalY - tracker.y) * k;
          tracker.initialized = true;
          if (Math.abs(goalX - tracker.x) >= 0.4 || Math.abs(goalY - tracker.y) >= 0.4) {
            settled = false;
          }
          boxRects.push({ x: Math.round(tracker.x - halfBox), y: Math.round(tracker.y - halfBox) });
        }
        m.boxesSettled = still || settled;

        // Hatched overlap patches: clip to active annotation boxes, then fill the solid silhouette.
        if (hatchPattern && faces.length > 0) {
          ctx.save();
          ctx.beginPath();
          for (let i = 0; i < boxCount; i++) {
            ctx.rect(boxRects[i].x, boxRects[i].y, boxSize, boxSize);
          }
          ctx.clip();

          ctx.beginPath();
          for (let i = 0; i < faces.length; i++) {
            const f = faces[i];
            ctx.moveTo(f.ax, f.ay);
            ctx.lineTo(f.bx, f.by);
            ctx.lineTo(f.cx, f.cy);
            ctx.closePath();
          }
          ctx.fillStyle = hatchPattern;
          ctx.fill();
          ctx.restore();
        }

        // Outer hairline bounding frame.
        const bx0 = Math.round(m.bounds.minX);
        const by0 = Math.round(m.bounds.minY);
        const bw = Math.max(12, Math.round(m.bounds.maxX - m.bounds.minX));
        const bh = Math.max(10, Math.round(m.bounds.maxY - m.bounds.minY));
        ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
        ctx.lineWidth = 1;
        ctx.strokeRect(bx0 + 0.5, by0 + 0.5, bw, bh);

        // Small landmark frames.
        ctx.strokeStyle = "rgba(255, 255, 255, 0.42)";
        for (let i = 0; i < boxCount; i++) {
          ctx.strokeRect(boxRects[i].x + 0.5, boxRects[i].y + 0.5, boxSize, boxSize);
        }

        // Position real DOM tags via GPU transform only.
        if (nameTagRef.current) {
          const tx = clamp(bx0, 6, Math.max(6, width - 84));
          const ty = clamp(by0 - 18, 4, Math.max(4, height - 22));
          nameTagRef.current.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
          nameTagRef.current.style.opacity = "1";
          if (nameTagRef.current.textContent !== displayShape.name) {
            nameTagRef.current.textContent = displayShape.name;
          }
        }

        const scrambleTick =
          !still && m.scrambleRemaining > 0 ? Math.floor(m.scrambleRemaining * 18) : -1;
        const shouldWriteCodes =
          scrambleTick !== m.lastScrambleTick || m.scrambleRemaining === 0;
        if (shouldWriteCodes) m.lastScrambleTick = scrambleTick;

        const tagEls = [
          codeTag0Ref.current,
          codeTag1Ref.current,
          codeTag2Ref.current,
          codeTag3Ref.current,
        ];
        for (let i = 0; i < 4; i++) {
          const tagEl = tagEls[i];
          if (!tagEl) continue;
          const rx = clamp(boxRects[i].x, 4, Math.max(4, width - 46));
          const ry = clamp(boxRects[i].y - 16, 4, Math.max(4, height - 20));
          tagEl.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
          tagEl.style.opacity = "1";
          if (shouldWriteCodes) {
            const nextCode =
              scrambleTick >= 0
                ? scrambleCode(m.scrambleSeed, i, scrambleTick)
                : aimShape.codes[i];
            if (tagEl.textContent !== nextCode) {
              tagEl.textContent = nextCode;
            }
          }
        }
      },
    });

    loopRef.current = loop;
    return () => {
      loopRef.current = null;
      loop.dispose();
    };
  }, []);

  const stepShape = useCallback(
    (delta: number) => {
      const list = settingsRef.current.shapes;
      if (list.length <= 1) return;
      const current = motionRef.current.targetId;
      const idx = list.indexOf(current);
      const base = idx >= 0 ? idx : 0;
      const nextId = list[(base + delta + list.length) % list.length];
      if (!nextId || nextId === current) return;

      motionRef.current.holdElapsed = 0;
      const nextName = getFacetShape(nextId).name;
      setLiveAnnouncement(`Showing ${nextName}`);

      if (!isControlled) {
        setUncontrolledId(nextId);
      }
      onShapeChangeRef.current?.(nextId);
      triggerMorphTo(nextId);
    },
    [isControlled, triggerMorphTo],
  );

  const jumpToIndex = useCallback(
    (index: number) => {
      const list = settingsRef.current.shapes;
      const nextId = list[clamp(index, 0, list.length - 1)];
      if (!nextId || nextId === motionRef.current.targetId) return;
      motionRef.current.holdElapsed = 0;
      setLiveAnnouncement(`Showing ${getFacetShape(nextId).name}`);
      if (!isControlled) {
        setUncontrolledId(nextId);
      }
      onShapeChangeRef.current?.(nextId);
      triggerMorphTo(nextId);
    },
    [isControlled, triggerMorphTo],
  );

  // Pointer drag state (mouse + touch with vertical scroll yield).
  const dragRef = useRef<{
    pointerId: number | null;
    mode: "idle" | "pending" | "dragging";
    pointerType: string;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    lastTime: number;
  }>({
    pointerId: null,
    mode: "idle",
    pointerType: "",
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
  });

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (event.target instanceof Element && event.target.closest("button")) return;

    const now = performance.now();
    const isTouch = event.pointerType === "touch";
    dragRef.current = {
      pointerId: event.pointerId,
      mode: isTouch ? "pending" : "dragging",
      pointerType: event.pointerType,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      lastTime: now,
    };

    if (!isTouch) {
      motionRef.current.dragging = true;
      motionRef.current.velYaw = 0;
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Ignore capture denial on detached pointers.
      }
      loopRef.current?.wake();
    }
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    const drag = dragRef.current;
    if (drag.pointerId !== event.pointerId) return;

    const host = stageRef.current;
    if (!host) return;
    const rect = host.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    if (drag.mode === "pending") {
      const totalDx = event.clientX - drag.startX;
      const totalDy = event.clientY - drag.startY;
      if (Math.abs(totalDy) > 6 && Math.abs(totalDy) >= Math.abs(totalDx)) {
        drag.mode = "idle";
        drag.pointerId = null;
        return;
      }
      if (Math.abs(totalDx) > 6 && Math.abs(totalDx) > Math.abs(totalDy) * 1.15) {
        drag.mode = "dragging";
        motionRef.current.dragging = true;
        motionRef.current.velYaw = 0;
        drag.lastX = event.clientX;
        drag.lastY = event.clientY;
        drag.lastTime = performance.now();
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Pointer capture may be rejected on touch gestures.
        }
      } else {
        return;
      }
    }

    if (drag.mode !== "dragging") return;

    const now = performance.now();
    const dt = Math.max(0.004, (now - drag.lastTime) / 1000);
    const dx = event.clientX - drag.lastX;
    const dy = event.clientY - drag.lastY;
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
    drag.lastTime = now;

    const deltaYaw = (dx / Math.max(rect.width, 160)) * Math.PI * 1.85;
    motionRef.current.yaw += deltaYaw;

    if (drag.pointerType !== "touch") {
      const deltaPitch = (dy / Math.max(rect.height, 160)) * 1.05;
      motionRef.current.pitchOffset = clamp(
        motionRef.current.pitchOffset + deltaPitch,
        -0.38,
        0.38,
      );
    }

    const instVel = clamp(deltaYaw / dt, -11, 11);
    motionRef.current.velYaw = motionRef.current.velYaw * 0.45 + instVel * 0.55;
    loopRef.current?.redraw();
    loopRef.current?.wake();
  };

  const finishDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (drag.pointerId !== event.pointerId) return;
    const wasDragging = drag.mode === "dragging";
    drag.mode = "idle";
    drag.pointerId = null;

    if (!wasDragging) return;
    motionRef.current.dragging = false;
    motionRef.current.resumeTimer = RESUME_DELAY_SEC;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore if already released.
      }
    }
    loopRef.current?.wake();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!interactive) return;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      stepShape(1);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      stepShape(-1);
    } else if (event.key === "Home") {
      event.preventDefault();
      jumpToIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      jumpToIndex(safeShapes.length - 1);
    }
  };

  const outerSegments = useMemo(
    () => (rings && rings.length > 0 ? splitRingText(rings[0], OUTER_RING_ARCS.length) : []),
    [rings],
  );
  const innerSegments = useMemo(
    () => (rings && rings.length > 1 ? splitRingText(rings[1], INNER_RING_ARCS.length) : []),
    [rings],
  );

  const resolvedLabel = label ?? `Folded paper 3D solid showing ${activeShape.name}`;
  const activeIndex = Math.max(0, safeShapes.indexOf(activeId));

  return (
    <div
      ref={stageRef}
      role={interactive ? "group" : "img"}
      aria-roledescription={interactive ? "interactive 3D solid" : undefined}
      aria-label={resolvedLabel}
      tabIndex={interactive ? 0 : undefined}
      onPointerDown={interactive ? onPointerDown : undefined}
      onPointerMove={interactive ? onPointerMove : undefined}
      onPointerUp={interactive ? finishDrag : undefined}
      onPointerCancel={interactive ? finishDrag : undefined}
      onKeyDown={interactive ? onKeyDown : undefined}
      data-facet-morph={activeId}
      className={cn(
        "@container relative isolate aspect-square min-h-[260px] w-full min-w-0 select-none overflow-hidden bg-[#09090b] text-[#f5f5f3] border border-white/12",
        interactive &&
          "cursor-grab touch-pan-y active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-white/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090b]",
        className,
      )}
      {...props}
    >
      {/* Subtle architectural reticle lines */}
      <svg
        aria-hidden="true"
        viewBox="0 0 400 400"
        className="pointer-events-none absolute inset-0 size-full text-white/[0.045]"
      >
        <line x1="200" y1="0" x2="200" y2="400" stroke="currentColor" strokeWidth="1" />
        <line x1="0" y1="200" x2="400" y2="200" stroke="currentColor" strokeWidth="1" />
        <line x1="40" y1="40" x2="360" y2="360" stroke="currentColor" strokeWidth="1" />
        <line x1="360" y1="40" x2="40" y2="360" stroke="currentColor" strokeWidth="1" />
      </svg>

      {/* Two broken concentric rings of tiny studio text (hidden below 400px) */}
      {(outerSegments.length > 0 || innerSegments.length > 0) && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 hidden @[400px]:block"
        >
          {outerSegments.length > 0 && (
            <svg
              ref={outerRingRef}
              viewBox="0 0 400 400"
              className="absolute inset-0 size-full will-change-transform"
            >
              <defs>
                {OUTER_RING_ARCS.map((d, idx) => (
                  <path key={idx} id={`${uid}-o-${idx}`} d={d} fill="none" />
                ))}
              </defs>
              {outerSegments.map((segment, idx) => (
                <text
                  key={idx}
                  fill="rgba(255, 255, 255, 0.48)"
                  fontSize="8"
                  letterSpacing="0.14em"
                  className="font-mono uppercase"
                >
                  <textPath
                    href={`#${uid}-o-${idx}`}
                    startOffset="50%"
                    textAnchor="middle"
                  >
                    {segment}
                  </textPath>
                </text>
              ))}
            </svg>
          )}
          {innerSegments.length > 0 && (
            <svg
              ref={innerRingRef}
              viewBox="0 0 400 400"
              className="absolute inset-0 size-full will-change-transform"
            >
              <defs>
                {INNER_RING_ARCS.map((d, idx) => (
                  <path key={idx} id={`${uid}-i-${idx}`} d={d} fill="none" />
                ))}
              </defs>
              {innerSegments.map((segment, idx) => (
                <text
                  key={idx}
                  fill="rgba(255, 255, 255, 0.38)"
                  fontSize="7.2"
                  letterSpacing="0.14em"
                  className="font-mono uppercase"
                >
                  <textPath
                    href={`#${uid}-i-${idx}`}
                    startOffset="50%"
                    textAnchor="middle"
                  >
                    {segment}
                  </textPath>
                </text>
              ))}
            </svg>
          )}
        </div>
      )}

      {/* 3D folded-paper solid, hatched box overlaps and hairline measuring boxes */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 size-full"
      />

      {/* DOM annotation tags positioned strictly via GPU transforms */}
      {annotations && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <span
            ref={nameTagRef}
            className="absolute left-0 top-0 inline-flex h-[18px] items-center bg-[#f5f5f3] px-1.5 font-mono text-[10px] font-semibold leading-none tracking-[0.02em] text-[#09090b] opacity-0 will-change-transform"
          >
            {activeShape.name}
          </span>
          <span
            ref={codeTag0Ref}
            className="absolute left-0 top-0 inline-flex h-[16px] items-center bg-[#f5f5f3] px-1 font-mono text-[9.5px] font-medium leading-none tracking-[0.03em] text-[#09090b] opacity-0 will-change-transform"
          >
            {activeShape.codes[0]}
          </span>
          <span
            ref={codeTag1Ref}
            className="absolute left-0 top-0 inline-flex h-[16px] items-center bg-[#f5f5f3] px-1 font-mono text-[9.5px] font-medium leading-none tracking-[0.03em] text-[#09090b] opacity-0 will-change-transform"
          >
            {activeShape.codes[1]}
          </span>
          <span
            ref={codeTag2Ref}
            className="absolute left-0 top-0 hidden h-[16px] items-center bg-[#f5f5f3] px-1 font-mono text-[9.5px] font-medium leading-none tracking-[0.03em] text-[#09090b] opacity-0 will-change-transform @[400px]:inline-flex"
          >
            {activeShape.codes[2]}
          </span>
          <span
            ref={codeTag3Ref}
            className="absolute left-0 top-0 hidden h-[16px] items-center bg-[#f5f5f3] px-1 font-mono text-[9.5px] font-medium leading-none tracking-[0.03em] text-[#09090b] opacity-0 will-change-transform @[400px]:inline-flex"
          >
            {activeShape.codes[3]}
          </span>
        </div>
      )}

      {/* Minimal architectural controls for keyboard & touch stepping when interactive */}
      {interactive && safeShapes.length > 1 && (
        <div className="absolute bottom-2.5 right-2.5 z-10 flex items-center gap-1">
          <span className="mr-1 hidden font-mono text-[10px] tabular-nums tracking-[0.08em] text-white/60 @[340px]:inline">
            {String(activeIndex + 1).padStart(2, "0")}/{String(safeShapes.length).padStart(2, "0")}
          </span>
          <button
            type="button"
            aria-label="Previous shape"
            onClick={() => stepShape(-1)}
            className="inline-flex size-11 items-center justify-center rounded-sm border border-white/20 bg-[#09090b]/80 text-[#f5f5f3] transition-colors hover:border-white/50 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white/85 sm:size-10"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Next shape"
            onClick={() => stepShape(1)}
            className="inline-flex size-11 items-center justify-center rounded-sm border border-white/20 bg-[#09090b]/80 text-[#f5f5f3] transition-colors hover:border-white/50 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white/85 sm:size-10"
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Polite live region for explicit user shape steps */}
      {interactive && (
        <span className="sr-only" aria-live="polite" aria-atomic="true">
          {liveAnnouncement}
        </span>
      )}
    </div>
  );
}
