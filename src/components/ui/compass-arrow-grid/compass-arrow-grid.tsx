"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { cssColorToRgb, observeTheme, type Vec3 } from "@/lib/color";
import { runCanvasLoop, type CanvasLoop } from "@/lib/glyph/canvas-loop";
import { spring } from "@/lib/motion";
import { createRandom } from "@/lib/random";
import { cn } from "@/lib/utils";

/** Zero-based coordinates of a cell in the compass grid. */
export interface CompassCell {
  /** Zero-based column index. */
  x: number;
  /** Zero-based row index. */
  y: number;
}

/** Target mode for the compass field: automatic wave jumps, pointer tracking, or a controlled cell. */
export type CompassTarget = "auto" | "pointer" | CompassCell;

export interface CompassArrowGridProps {
  /** Preferred number of columns at full width; reduces automatically on narrow containers so discs stay readable. @default 6 */
  columns?: number;
  /** Number of rows in the grid. @default 7 */
  rows?: number;
  /** Target mode: `"auto"` jumps to a seeded cell on an interval, `"pointer"` follows the pointer, or pass `{ x, y }` for controlled use. @default "auto" */
  target?: CompassTarget;
  /** Called when the user selects or moves the target cell. Providing this enables `role="grid"` semantics with roving focus and arrow-key navigation. */
  onTargetChange?: (cell: CompassCell) => void;
  /** Milliseconds between automatic target jumps when `target="auto"`. @default 2400 */
  interval?: number;
  /** Fill color of the active target disc; accepts any CSS color or variable. @default "#ff007a" */
  accent?: string;
  /** Custom arrow glyph pointing straight up (`0deg`) at rest. Rendered inside each disc in DOM mode. */
  icon?: ReactNode;
  /** Seed for deterministic auto-mode target order so SSR and the first client frame match. @default "compass-arrow-grid" */
  seed?: string | number;
  /** Accessible label for the grid when interactive (`onTargetChange` is provided). @default "Compass arrow grid" */
  label?: string;
  /** Additional classes for the root container. */
  className?: string;
}

const TAU = Math.PI * 2;
const GAP_RATIO = 0.06;
const WAVE_DELAY_PER_CELL = 0.035;
const PROXIMITY_RADIUS = 1.5;
const CANVAS_CELL_THRESHOLD = 200;
const SPRING_K = spring.smooth.stiffness;
const SPRING_C = spring.smooth.damping;
const REST_ARROW_OPACITY = 0.38;
const NEAR_ARROW_OPACITY = 0.88;
const DRAG_THRESHOLD_PX = 6;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normalizeAngle(rad: number): number {
  let a = (((rad + Math.PI) % TAU) + TAU) % TAU - Math.PI;
  if (a <= -Math.PI) a += TAU;
  return a;
}

/** Signed shortest angular distance in (-π, π] from `from` to `to`. */
function shortestDelta(from: number, to: number): number {
  let d = (((to - from + Math.PI) % TAU) + TAU) % TAU - Math.PI;
  if (d <= -Math.PI) d += TAU;
  return d;
}

/** Clockwise angle in radians from straight up (`0`) so the arrow at `(col, row)` points toward `(tx, ty)`. */
function angleToTarget(col: number, row: number, tx: number, ty: number, isTargetCell: boolean): number {
  if (isTargetCell) return 0;
  const dx = tx - col;
  const dy = ty - row;
  if (dx === 0 && dy === 0) return 0;
  return normalizeAngle(Math.atan2(dy, dx) + Math.PI / 2);
}

/** Brightness boost (0–1) for discs within 1.5 cells of the target, fading with distance. */
function proximityWeight(dist: number, isTargetCell: boolean): number {
  if (isTargetCell || dist > PROXIMITY_RADIUS) return 0;
  return clamp((1.55 - dist) / 0.65, 0, 1);
}

function isControlledTarget(target: CompassTarget): target is CompassCell {
  return typeof target === "object" && target !== null;
}

function getInitialCell(cols: number, rows: number, target: CompassTarget, seed: string | number): CompassCell {
  if (isControlledTarget(target)) {
    return {
      x: clamp(Math.round(target.x), 0, cols - 1),
      y: clamp(Math.round(target.y), 0, rows - 1),
    };
  }
  const rng = createRandom(seed);
  return {
    x: rng.int(0, cols - 1),
    y: rng.int(0, rows - 1),
  };
}

function pickNextSeededCell(
  rng: ReturnType<typeof createRandom>,
  cols: number,
  rows: number,
  prev: CompassCell,
): CompassCell {
  const total = cols * rows;
  if (total <= 1) return { x: 0, y: 0 };
  const minDist = Math.min(2, Math.max(1, Math.hypot(cols - 1, rows - 1) * 0.4));
  let fallback: CompassCell = prev;
  for (let attempt = 0; attempt < 16; attempt++) {
    const x = rng.int(0, cols - 1);
    const y = rng.int(0, rows - 1);
    if (x === prev.x && y === prev.y) continue;
    fallback = { x, y };
    if (Math.hypot(x - prev.x, y - prev.y) >= minDist) return fallback;
  }
  return fallback;
}

function relativeLuminance([r, g, b]: Vec3): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function computeFitLayout(width: number, requestedCols: number, minDiameter: number) {
  if (width <= 0) return { cols: requestedCols, gap: 3, diameter: minDiameter };
  const maxFit = Math.max(1, Math.floor((width + minDiameter * GAP_RATIO) / (minDiameter * (1 + GAP_RATIO))));
  const cols = Math.min(requestedCols, maxFit);
  const diameter = width / (cols * (1 + GAP_RATIO) - GAP_RATIO);
  const gap = Math.max(2, Math.round(diameter * GAP_RATIO));
  return { cols, gap, diameter };
}

interface FieldArrays {
  count: number;
  currentAngle: Float32Array;
  velocity: Float32Array;
  goalAngle: Float32Array;
  pendingAngle: Float32Array;
  delayLeft: Float32Array;
  hasPending: Uint8Array;
  currentProx: Float32Array;
  goalProx: Float32Array;
  pendingProx: Float32Array;
  currentActive: Float32Array;
  goalActive: Float32Array;
}

function createFieldArrays(cols: number, rows: number, initial: CompassCell): FieldArrays {
  const count = cols * rows;
  const currentAngle = new Float32Array(count);
  const velocity = new Float32Array(count);
  const goalAngle = new Float32Array(count);
  const pendingAngle = new Float32Array(count);
  const delayLeft = new Float32Array(count);
  const hasPending = new Uint8Array(count);
  const currentProx = new Float32Array(count);
  const goalProx = new Float32Array(count);
  const pendingProx = new Float32Array(count);
  const currentActive = new Float32Array(count);
  const goalActive = new Float32Array(count);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const isTarget = c === initial.x && r === initial.y;
      const a = angleToTarget(c, r, initial.x, initial.y, isTarget);
      const p = proximityWeight(Math.hypot(c - initial.x, r - initial.y), isTarget);
      currentAngle[i] = a;
      goalAngle[i] = a;
      pendingAngle[i] = a;
      currentProx[i] = p;
      goalProx[i] = p;
      pendingProx[i] = p;
      currentActive[i] = isTarget ? 1 : 0;
      goalActive[i] = isTarget ? 1 : 0;
    }
  }

  return {
    count,
    currentAngle,
    velocity,
    goalAngle,
    pendingAngle,
    delayLeft,
    hasPending,
    currentProx,
    goalProx,
    pendingProx,
    currentActive,
    goalActive,
  };
}

/** Schedules a target change into the field arrays. */
function applyFieldTarget(
  field: FieldArrays,
  cols: number,
  rows: number,
  cell: CompassCell,
  aimX: number,
  aimY: number,
  options: { wave: boolean; instant: boolean },
): void {
  const tx = clamp(cell.x, 0, cols - 1);
  const ty = clamp(cell.y, 0, rows - 1);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const isTarget = c === tx && r === ty;
      const rawAngle = angleToTarget(c, r, aimX, aimY, isTarget);
      const dist = Math.hypot(c - tx, r - ty);
      const prox = proximityWeight(dist, isTarget);
      const active = isTarget ? 1 : 0;

      field.goalActive[i] = active;
      field.pendingAngle[i] = rawAngle;
      field.pendingProx[i] = prox;

      if (options.instant) {
        field.delayLeft[i] = 0;
        field.hasPending[i] = 0;
        field.currentAngle[i] = rawAngle;
        field.goalAngle[i] = rawAngle;
        field.velocity[i] = 0;
        field.currentProx[i] = prox;
        field.goalProx[i] = prox;
        field.currentActive[i] = active;
        continue;
      }

      if (options.wave && dist > 0) {
        field.delayLeft[i] = dist * WAVE_DELAY_PER_CELL;
        field.hasPending[i] = 1;
      } else {
        field.delayLeft[i] = 0;
        field.hasPending[i] = 0;
        const delta = shortestDelta(field.currentAngle[i], rawAngle);
        if (options.wave && field.velocity[i] * delta < 0) {
          field.velocity[i] *= 0.35;
        }
        field.goalAngle[i] = field.currentAngle[i] + delta;
        field.goalProx[i] = prox;
      }
    }
  }
}

/** Advances every cell's spring by `dt` seconds. Returns `true` when every cell has settled. */
function stepField(field: FieldArrays, dt: number): boolean {
  if (dt <= 0) return false;
  const substeps = dt > 0.02 ? 2 : 1;
  const h = dt / substeps;
  const proxLerp = 1 - Math.exp(-14 * dt);
  const activeLerp = 1 - Math.exp(-20 * dt);
  let settled = true;

  for (let i = 0; i < field.count; i++) {
    if (field.delayLeft[i] > 0) {
      field.delayLeft[i] = Math.max(0, field.delayLeft[i] - dt);
      if (field.delayLeft[i] === 0 && field.hasPending[i]) {
        field.hasPending[i] = 0;
        const delta = shortestDelta(field.currentAngle[i], field.pendingAngle[i]);
        if (field.velocity[i] * delta < 0) {
          field.velocity[i] *= 0.35;
        }
        field.goalAngle[i] = field.currentAngle[i] + delta;
        field.goalProx[i] = field.pendingProx[i];
      }
      settled = false;
    }

    let angle = field.currentAngle[i];
    let vel = field.velocity[i];
    const goal = field.goalAngle[i];

    for (let s = 0; s < substeps; s++) {
      const acc = SPRING_K * (goal - angle) - SPRING_C * vel;
      vel += acc * h;
      angle += vel * h;
    }

    let prox = field.currentProx[i] + (field.goalProx[i] - field.currentProx[i]) * proxLerp;
    let active = field.currentActive[i] + (field.goalActive[i] - field.currentActive[i]) * activeLerp;

    const angleDone = field.delayLeft[i] === 0 && Math.abs(goal - angle) < 0.0015 && Math.abs(vel) < 0.006;
    const proxDone = Math.abs(field.goalProx[i] - prox) < 0.004;
    const activeDone = Math.abs(field.goalActive[i] - active) < 0.004;

    if (angleDone && proxDone && activeDone) {
      const wrapped = normalizeAngle(goal);
      angle = wrapped;
      field.goalAngle[i] = wrapped;
      vel = 0;
      prox = field.goalProx[i];
      active = field.goalActive[i];
    } else {
      settled = false;
    }

    field.currentAngle[i] = angle;
    field.velocity[i] = vel;
    field.currentProx[i] = prox;
    field.currentActive[i] = active;
  }

  return settled;
}

function DefaultArrow() {
  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      aria-hidden="true"
      className="size-full shrink-0"
    >
      <path
        d="M50 73V27M31 46L50 27L69 46"
        stroke="currentColor"
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Draws one arrow centered at `(cx, cy)` with angle `rad` (0 = pointing up) directly into an active path. */
function traceArrow(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, rad: number) {
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const px = (x: number, y: number) => cx + (x * cos - y * sin) * size;
  const py = (x: number, y: number) => cy + (x * sin + y * cos) * size;

  const tipX = px(0, -0.23);
  const tipY = py(0, -0.23);
  ctx.moveTo(px(0, 0.23), py(0, 0.23));
  ctx.lineTo(tipX, tipY);
  ctx.moveTo(px(-0.19, -0.04), py(-0.19, -0.04));
  ctx.lineTo(tipX, tipY);
  ctx.lineTo(px(0.19, -0.04), py(0.19, -0.04));
}

export function CompassArrowGrid({
  columns = 6,
  rows = 7,
  target = "auto",
  onTargetChange,
  interval = 2400,
  accent = "#ff007a",
  icon,
  seed = "compass-arrow-grid",
  label = "Compass arrow grid",
  className,
}: CompassArrowGridProps) {
  const requestedCols = Math.max(1, Math.floor(columns));
  const safeRows = Math.max(1, Math.floor(rows));
  const useCanvas = requestedCols * safeRows > CANVAS_CELL_THRESHOLD;
  const isInteractive = Boolean(onTargetChange);
  const controlled = isControlledTarget(target);
  const targetModeKey = controlled ? "controlled" : target;

  // Responsive layout starts at requestedCols so SSR and first client frame match with zero mismatch.
  const [layout, setLayout] = useState<{ cols: number; gap: number }>({
    cols: requestedCols,
    gap: 3,
  });
  const activeCols = Math.min(requestedCols, layout.cols);

  // Immutable mount target so SSR styles match the first frame and never clobber rAF-driven styles on re-renders.
  const [mountCell] = useState<CompassCell>(() => getInitialCell(requestedCols, safeRows, target, seed));
  const [displayCell, setDisplayCell] = useState<CompassCell>(() => mountCell);
  const [pinnedState, setPinnedState] = useState<{ modeKey: string; cell: CompassCell } | null>(null);
  const pinnedCell = pinnedState && pinnedState.modeKey === targetModeKey ? pinnedState.cell : null;
  const [announcement, setAnnouncement] = useState("");

  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const arrowRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const nearBgRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const activeBgRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const cellButtonRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const accentInkRef = useRef("#ffffff");
  const activeCellRef = useRef<CompassCell>(mountCell);
  const pinnedRef = useRef<CompassCell | null>(null);
  const fieldRef = useRef<FieldArrays | null>(null);
  const fieldDimsRef = useRef<{ cols: number; rows: number }>({ cols: 0, rows: 0 });
  const settledRef = useRef<boolean>(true);
  const reducedMotionRef = useRef<boolean>(false);
  const inViewRef = useRef<boolean>(true);
  const isFocusedRef = useRef<boolean>(false);
  const dragStateRef = useRef<{ downX: number; downY: number; moved: boolean; active: boolean }>({
    downX: 0,
    downY: 0,
    moved: false,
    active: false,
  });
  const canvasLoopRef = useRef<CanvasLoop | null>(null);
  const wakeDomLoopRef = useRef<() => void>(() => {});
  const onTargetChangeRef = useRef(onTargetChange);
  const targetModeRef = useRef(target);

  // Keep callback and mode refs synchronized outside render.
  useEffect(() => {
    onTargetChangeRef.current = onTargetChange;
    targetModeRef.current = target;
    pinnedRef.current = pinnedCell;
  }, [onTargetChange, target, pinnedCell]);

  // Write current field arrays directly to DOM elements (transform + opacity only).
  const flushDom = useCallback(() => {
    const field = fieldRef.current;
    if (!field) return;
    const count = field.count;
    for (let i = 0; i < count; i++) {
      const arrowEl = arrowRefs.current[i];
      if (arrowEl) {
        arrowEl.style.transform = `rotate(${field.currentAngle[i].toFixed(4)}rad)`;
        const opacity = Math.max(
          REST_ARROW_OPACITY + (NEAR_ARROW_OPACITY - REST_ARROW_OPACITY) * field.currentProx[i],
          field.currentActive[i],
        );
        arrowEl.style.opacity = opacity.toFixed(3);
        arrowEl.style.color = field.currentActive[i] > 0.5 ? accentInkRef.current : "";
      }
      const nearEl = nearBgRefs.current[i];
      if (nearEl) {
        nearEl.style.opacity = field.currentProx[i].toFixed(3);
      }
      const activeEl = activeBgRefs.current[i];
      if (activeEl) {
        activeEl.style.opacity = field.currentActive[i].toFixed(3);
      }
    }
  }, []);

  // Ensure field arrays exist and match `(activeCols, safeRows)` outside render.
  const ensureField = useCallback((cols: number, rowsCount: number): FieldArrays => {
    if (fieldRef.current && fieldDimsRef.current.cols === cols && fieldDimsRef.current.rows === rowsCount) {
      return fieldRef.current;
    }
    const clamped: CompassCell = {
      x: clamp(activeCellRef.current.x, 0, cols - 1),
      y: clamp(activeCellRef.current.y, 0, rowsCount - 1),
    };
    activeCellRef.current = clamped;
    const next = createFieldArrays(cols, rowsCount, clamped);
    fieldRef.current = next;
    fieldDimsRef.current = { cols, rows: rowsCount };
    settledRef.current = true;
    return next;
  }, []);

  // Resolve contrasting arrow ink for custom accent colors (stays #ffffff during SSR).
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const updateInk = () => {
      const rgb = cssColorToRgb(accent, host);
      accentInkRef.current = relativeLuminance(rgb) > 0.55 ? "#111111" : "#ffffff";
      if (!useCanvas) flushDom();
    };
    updateInk();
    return observeTheme(updateInk);
  }, [accent, useCanvas, flushDom]);

  // Responsive column reduction so discs stay >= 36px (40px interactive, 44px on touch).
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const coarse = window.matchMedia("(pointer: coarse)");

    const measure = () => {
      const width = host.clientWidth;
      if (width <= 0) return;
      const minDiameter = isInteractive ? (coarse.matches ? 44 : 40) : 36;
      const fit = computeFitLayout(width, requestedCols, minDiameter);
      setLayout((prev) => (prev.cols === fit.cols && prev.gap === fit.gap ? prev : { cols: fit.cols, gap: fit.gap }));
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(host);
    coarse.addEventListener("change", measure);
    return () => {
      ro.disconnect();
      coarse.removeEventListener("change", measure);
    };
  }, [requestedCols, isInteractive]);

  const wake = useCallback(() => {
    if (useCanvas) {
      const loop = canvasLoopRef.current;
      if (!loop) return;
      if (reducedMotionRef.current || settledRef.current) {
        loop.redraw();
      } else {
        loop.wake();
      }
    } else if (reducedMotionRef.current || settledRef.current) {
      flushDom();
    } else {
      wakeDomLoopRef.current();
    }
  }, [useCanvas, flushDom]);

  const setFieldTarget = useCallback(
    (
      next: CompassCell,
      aimX: number,
      aimY: number,
      options: { wave: boolean; commitState?: boolean },
    ) => {
      const cols = fieldDimsRef.current.cols || activeCols;
      const rowsCount = fieldDimsRef.current.rows || safeRows;
      const field = ensureField(cols, rowsCount);
      const clamped: CompassCell = {
        x: clamp(next.x, 0, cols - 1),
        y: clamp(next.y, 0, rowsCount - 1),
      };
      const prev = activeCellRef.current;
      const cellChanged = prev.x !== clamped.x || prev.y !== clamped.y;
      activeCellRef.current = clamped;

      const instant = reducedMotionRef.current;
      applyFieldTarget(field, cols, rowsCount, clamped, aimX, aimY, {
        wave: options.wave,
        instant,
      });
      settledRef.current = instant;

      if (cellChanged && options.commitState !== false) {
        setDisplayCell(clamped);
      }
      wake();
    },
    [activeCols, safeRows, ensureField, wake],
  );

  // Sync controlled `{ x, y }` target changes.
  const controlledX = controlled ? target.x : null;
  const controlledY = controlled ? target.y : null;
  useEffect(() => {
    if (controlledX === null || controlledY === null) return;
    ensureField(activeCols, safeRows);
    const clamped: CompassCell = {
      x: clamp(Math.round(controlledX), 0, activeCols - 1),
      y: clamp(Math.round(controlledY), 0, safeRows - 1),
    };
    setFieldTarget(clamped, clamped.x, clamped.y, { wave: true });
  }, [controlledX, controlledY, activeCols, safeRows, ensureField, setFieldTarget]);

  // DOM-mode single rAF loop (sleeps completely once settled, pauses offscreen and in hidden tabs).
  useEffect(() => {
    if (useCanvas) return;
    const host = hostRef.current;
    if (!host) return;

    ensureField(activeCols, safeRows);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotionRef.current = reduced.matches;
    let raf = 0;
    let last = 0;
    let disposed = false;

    const canRun = () =>
      !disposed && inViewRef.current && !document.hidden && !reducedMotionRef.current && !settledRef.current;

    const tick = (now: number) => {
      raf = 0;
      if (!canRun() || !fieldRef.current) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      const done = stepField(fieldRef.current, dt);
      flushDom();
      if (done) {
        settledRef.current = true;
        last = 0;
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    const wakeLoop = () => {
      if (disposed) return;
      if (canRun()) {
        if (!raf) {
          last = 0;
          raf = requestAnimationFrame(tick);
        }
        return;
      }
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      last = 0;
    };

    wakeDomLoopRef.current = wakeLoop;
    flushDom();

    const io = new IntersectionObserver(
      ([entry]) => {
        inViewRef.current = entry?.isIntersecting ?? true;
        wakeLoop();
      },
      { rootMargin: "120px" },
    );
    io.observe(host);

    const onVisibility = () => wakeLoop();
    const onMotionChange = () => {
      reducedMotionRef.current = reduced.matches;
      if (reduced.matches && fieldRef.current) {
        const c = activeCellRef.current;
        applyFieldTarget(fieldRef.current, fieldDimsRef.current.cols, fieldDimsRef.current.rows, c, c.x, c.y, {
          wave: false,
          instant: true,
        });
        settledRef.current = true;
        flushDom();
      }
      wakeLoop();
    };

    document.addEventListener("visibilitychange", onVisibility);
    reduced.addEventListener("change", onMotionChange);

    return () => {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      reduced.removeEventListener("change", onMotionChange);
      wakeDomLoopRef.current = () => {};
    };
  }, [useCanvas, activeCols, safeRows, ensureField, flushDom]);

  // Canvas-mode renderer (> 200 cells) using shared runCanvasLoop + observeTheme.
  useEffect(() => {
    if (!useCanvas) return;
    const host = hostRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!host || !canvas || !ctx) return;

    ensureField(activeCols, safeRows);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotionRef.current = reduced.matches;

    let fgRgb: Vec3 = [28, 25, 23];
    let accentRgb: Vec3 = [255, 0, 122];
    let ringRgb: Vec3 = [194, 65, 12];
    let isDarkSurface = false;

    const refreshColors = () => {
      fgRgb = cssColorToRgb(getComputedStyle(host).color || "rgb(28,25,23)", host);
      accentRgb = cssColorToRgb(accent, host);
      ringRgb = cssColorToRgb("var(--ring)", host);
      isDarkSurface = relativeLuminance(fgRgb) > 0.5;
    };
    refreshColors();

    const drawCanvas = (width: number, height: number, dpr: number) => {
      const field = fieldRef.current;
      if (!field) return;
      const cols = fieldDimsRef.current.cols;
      const rowsCount = fieldDimsRef.current.rows;
      const diameter = width / (cols * (1 + GAP_RATIO) - GAP_RATIO);
      const gap = Math.max(2, Math.round(diameter * GAP_RATIO));
      const actualPitch = cols > 1 ? (width - diameter) / (cols - 1) : diameter + gap;
      const r = diameter * 0.5;
      const strokeW = Math.max(1.25, diameter * 0.035);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const baseDiscAlpha = isDarkSurface ? 0.15 : 0.08;
      const nearDiscBoost = isDarkSurface ? 0.14 : 0.11;
      const arrowInkOnAccent = relativeLuminance(accentRgb) > 0.55 ? "rgb(17,17,17)" : "rgb(255,255,255)";

      // Batch 1: resting discs in a single path.
      const litIndices: number[] = [];
      ctx.beginPath();
      for (let row = 0; row < rowsCount; row++) {
        const cy = r + row * actualPitch;
        for (let col = 0; col < cols; col++) {
          const i = row * cols + col;
          const cx = r + col * actualPitch;
          if (field.currentProx[i] < 0.01 && field.currentActive[i] < 0.01) {
            ctx.moveTo(cx + r, cy);
            ctx.arc(cx, cy, r, 0, TAU);
          } else {
            litIndices.push(i);
          }
        }
      }
      ctx.fillStyle = `rgba(${fgRgb[0]},${fgRgb[1]},${fgRgb[2]},${baseDiscAlpha})`;
      ctx.fill();

      // Highlighted & active discs.
      for (const i of litIndices) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const cx = r + col * actualPitch;
        const cy = r + row * actualPitch;
        const prox = field.currentProx[i];
        const act = field.currentActive[i];

        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, TAU);
        ctx.fillStyle = `rgba(${fgRgb[0]},${fgRgb[1]},${fgRgb[2]},${baseDiscAlpha + prox * nearDiscBoost})`;
        ctx.fill();

        if (act > 0.01) {
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, TAU);
          ctx.fillStyle = `rgba(${accentRgb[0]},${accentRgb[1]},${accentRgb[2]},${act})`;
          ctx.fill();
        }
      }

      // Batch 2: resting arrows in a single stroke call.
      ctx.lineWidth = strokeW;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      for (let row = 0; row < rowsCount; row++) {
        const cy = r + row * actualPitch;
        for (let col = 0; col < cols; col++) {
          const i = row * cols + col;
          if (field.currentProx[i] < 0.01 && field.currentActive[i] < 0.01) {
            const cx = r + col * actualPitch;
            traceArrow(ctx, cx, cy, diameter, field.currentAngle[i]);
          }
        }
      }
      ctx.strokeStyle = `rgba(${fgRgb[0]},${fgRgb[1]},${fgRgb[2]},${REST_ARROW_OPACITY})`;
      ctx.stroke();

      // Highlighted & active arrows.
      for (const i of litIndices) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const cx = r + col * actualPitch;
        const cy = r + row * actualPitch;
        const act = field.currentActive[i];
        const prox = field.currentProx[i];

        ctx.beginPath();
        traceArrow(ctx, cx, cy, diameter, field.currentAngle[i]);
        if (act > 0.5) {
          ctx.strokeStyle = arrowInkOnAccent;
        } else {
          const op = REST_ARROW_OPACITY + (NEAR_ARROW_OPACITY - REST_ARROW_OPACITY) * prox;
          ctx.strokeStyle = `rgba(${fgRgb[0]},${fgRgb[1]},${fgRgb[2]},${op})`;
        }
        ctx.stroke();
      }

      // Subtle pin halo when pinned.
      const pin = pinnedRef.current;
      if (pin) {
        const cx = r + clamp(pin.x, 0, cols - 1) * actualPitch;
        const cy = r + clamp(pin.y, 0, rowsCount - 1) * actualPitch;
        ctx.beginPath();
        ctx.arc(cx, cy, r - 1.5, 0, TAU);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = arrowInkOnAccent === "rgb(255,255,255)" ? "rgba(255,255,255,0.45)" : "rgba(17,17,17,0.35)";
        ctx.stroke();
      }

      // Keyboard focus ring on active cell when canvas grid is focused.
      if (isInteractive && isFocusedRef.current) {
        const c = activeCellRef.current;
        const cx = r + clamp(c.x, 0, cols - 1) * actualPitch;
        const cy = r + clamp(c.y, 0, rowsCount - 1) * actualPitch;
        ctx.beginPath();
        ctx.arc(cx, cy, r - 1, 0, TAU);
        ctx.lineWidth = 2;
        ctx.strokeStyle = `rgb(${ringRgb[0]},${ringRgb[1]},${ringRgb[2]})`;
        ctx.stroke();
      }
    };

    const loop = runCanvasLoop({
      host,
      canvas,
      isPaused: () => settledRef.current,
      render(frame) {
        const field = fieldRef.current;
        if (!field) return;
        if (frame.still) {
          if (!settledRef.current) {
            const c = activeCellRef.current;
            applyFieldTarget(field, fieldDimsRef.current.cols, fieldDimsRef.current.rows, c, c.x, c.y, {
              wave: false,
              instant: true,
            });
            settledRef.current = true;
          }
          drawCanvas(frame.width, frame.height, frame.dpr);
          return;
        }
        if (frame.dt > 0 && !settledRef.current) {
          const done = stepField(field, frame.dt);
          if (done) settledRef.current = true;
        }
        drawCanvas(frame.width, frame.height, frame.dpr);
      },
    });
    canvasLoopRef.current = loop;

    const unobserveTheme = observeTheme(() => {
      refreshColors();
      loop.redraw();
    });

    const onMotionChange = () => {
      reducedMotionRef.current = reduced.matches;
      loop.redraw();
    };
    reduced.addEventListener("change", onMotionChange);

    return () => {
      unobserveTheme();
      reduced.removeEventListener("change", onMotionChange);
      loop.dispose();
      canvasLoopRef.current = null;
    };
  }, [useCanvas, accent, activeCols, safeRows, isInteractive, ensureField]);

  // Auto-mode timer: jumps to a new seeded cell every `interval` ms unless pinned, hidden, offscreen, or reduced motion.
  useEffect(() => {
    if (target !== "auto") return;
    const safeInterval = Math.max(400, interval);
    const rng = createRandom(`${seed}:auto`);
    rng.int(0, 1);

    const timer = window.setInterval(() => {
      if (pinnedRef.current || document.hidden || !inViewRef.current || reducedMotionRef.current) return;
      const cols = fieldDimsRef.current.cols || activeCols;
      const rowsCount = fieldDimsRef.current.rows || safeRows;
      const next = pickNextSeededCell(rng, cols, rowsCount, activeCellRef.current);
      setFieldTarget(next, next.x, next.y, { wave: true });
    }, safeInterval);

    return () => window.clearInterval(timer);
  }, [target, interval, seed, activeCols, safeRows, setFieldTarget]);

  // Map pointer client coordinates to continuous cell-space and discrete cell indices.
  const pointerToCell = useCallback(
    (clientX: number, clientY: number) => {
      const host = hostRef.current;
      if (!host) return null;
      const rect = host.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const cols = fieldDimsRef.current.cols || activeCols;
      const rowsCount = fieldDimsRef.current.rows || safeRows;
      const diameter = rect.width / (cols * (1 + GAP_RATIO) - GAP_RATIO);
      const pitch = cols > 1 ? (rect.width - diameter) / (cols - 1) : diameter;
      const aimX = (clientX - rect.left - diameter * 0.5) / Math.max(1, pitch);
      const aimY = (clientY - rect.top - diameter * 0.5) / Math.max(1, pitch);
      const cell: CompassCell = {
        x: clamp(Math.round(aimX), 0, cols - 1),
        y: clamp(Math.round(aimY), 0, rowsCount - 1),
      };
      return { aimX, aimY, cell };
    },
    [activeCols, safeRows],
  );

  const toggleOrSelectCell = useCallback(
    (cell: CompassCell, announce: boolean) => {
      if (isControlledTarget(targetModeRef.current)) {
        onTargetChangeRef.current?.(cell);
        if (announce) setAnnouncement(`Target set to column ${cell.x + 1}, row ${cell.y + 1}`);
        return;
      }

      const currentPin = pinnedRef.current;
      if (currentPin && currentPin.x === cell.x && currentPin.y === cell.y) {
        pinnedRef.current = null;
        setPinnedState(null);
        if (announce) setAnnouncement("Target released");
        if (useCanvas) canvasLoopRef.current?.redraw();
        return;
      }

      pinnedRef.current = cell;
      setPinnedState({ modeKey: targetModeKey, cell });
      setFieldTarget(cell, cell.x, cell.y, { wave: true });
      onTargetChangeRef.current?.(cell);
      if (announce) setAnnouncement(`Target pinned to column ${cell.x + 1}, row ${cell.y + 1}`);
    },
    [setFieldTarget, targetModeKey, useCanvas],
  );

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0 && event.pointerType === "mouse") return;
      dragStateRef.current = {
        downX: event.clientX,
        downY: event.clientY,
        moved: false,
        active: true,
      };
      if (targetModeRef.current === "pointer" && event.pointerType === "touch" && !pinnedRef.current) {
        const hit = pointerToCell(event.clientX, event.clientY);
        if (hit) setFieldTarget(hit.cell, hit.aimX, hit.aimY, { wave: false });
      }
    },
    [pointerToCell, setFieldTarget],
  );

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const drag = dragStateRef.current;
      if (drag.active && !drag.moved) {
        if (Math.hypot(event.clientX - drag.downX, event.clientY - drag.downY) >= DRAG_THRESHOLD_PX) {
          drag.moved = true;
        }
      }
      if (targetModeRef.current !== "pointer" || pinnedRef.current) return;
      if (event.pointerType === "touch" && !drag.active) return;

      const hit = pointerToCell(event.clientX, event.clientY);
      if (!hit) return;
      const prev = activeCellRef.current;
      const changed = prev.x !== hit.cell.x || prev.y !== hit.cell.y;
      setFieldTarget(hit.cell, hit.aimX, hit.aimY, { wave: false, commitState: isInteractive });
      if (changed) onTargetChangeRef.current?.(hit.cell);
    },
    [pointerToCell, setFieldTarget, isInteractive],
  );

  const handlePointerUp = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const drag = dragStateRef.current;
      const wasMoved = drag.moved;
      drag.active = false;
      drag.moved = false;
      if (wasMoved) return;
      const hit = pointerToCell(event.clientX, event.clientY);
      if (!hit) return;
      toggleOrSelectCell(hit.cell, isInteractive);
    },
    [pointerToCell, toggleOrSelectCell, isInteractive],
  );

  const handlePointerLeave = useCallback(() => {
    dragStateRef.current.active = false;
    if (targetModeRef.current !== "pointer" || pinnedRef.current) return;
    // Settle cleanly onto the last hovered cell's center so the rAF loop sleeps.
    const c = activeCellRef.current;
    setFieldTarget(c, c.x, c.y, { wave: false });
  }, [setFieldTarget]);

  const moveKeyboardCell = useCallback(
    (next: CompassCell) => {
      const cols = fieldDimsRef.current.cols || activeCols;
      const rowsCount = fieldDimsRef.current.rows || safeRows;
      const clamped: CompassCell = {
        x: clamp(next.x, 0, cols - 1),
        y: clamp(next.y, 0, rowsCount - 1),
      };
      if (isControlledTarget(targetModeRef.current)) {
        onTargetChangeRef.current?.(clamped);
      } else {
        pinnedRef.current = clamped;
        setPinnedState({ modeKey: targetModeKey, cell: clamped });
        setFieldTarget(clamped, clamped.x, clamped.y, { wave: true });
        onTargetChangeRef.current?.(clamped);
      }
      setAnnouncement(`Column ${clamped.x + 1}, row ${clamped.y + 1}`);
      if (!useCanvas) {
        const idx = clamped.y * cols + clamped.x;
        cellButtonRefs.current[idx]?.focus();
      }
    },
    [activeCols, safeRows, setFieldTarget, targetModeKey, useCanvas],
  );

  const handleKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (!isInteractive) return;
      const cols = fieldDimsRef.current.cols || activeCols;
      const rowsCount = fieldDimsRef.current.rows || safeRows;
      const curr = activeCellRef.current;

      switch (event.key) {
        case "ArrowRight":
          event.preventDefault();
          moveKeyboardCell({ x: curr.x + 1, y: curr.y });
          break;
        case "ArrowLeft":
          event.preventDefault();
          moveKeyboardCell({ x: curr.x - 1, y: curr.y });
          break;
        case "ArrowDown":
          event.preventDefault();
          moveKeyboardCell({ x: curr.x, y: curr.y + 1 });
          break;
        case "ArrowUp":
          event.preventDefault();
          moveKeyboardCell({ x: curr.x, y: curr.y - 1 });
          break;
        case "Home":
          event.preventDefault();
          moveKeyboardCell({ x: 0, y: event.ctrlKey || event.metaKey ? 0 : curr.y });
          break;
        case "End":
          event.preventDefault();
          moveKeyboardCell({ x: cols - 1, y: event.ctrlKey || event.metaKey ? rowsCount - 1 : curr.y });
          break;
        case "Escape":
          if (pinnedRef.current && !isControlledTarget(targetModeRef.current)) {
            event.preventDefault();
            pinnedRef.current = null;
            setPinnedState(null);
            setAnnouncement("Target released");
            if (useCanvas) canvasLoopRef.current?.redraw();
          }
          break;
        case "Enter":
        case " ":
          if (useCanvas) {
            event.preventDefault();
            toggleOrSelectCell(curr, true);
          }
          break;
      }
    },
    [activeCols, safeRows, isInteractive, moveKeyboardCell, toggleOrSelectCell, useCanvas],
  );

  const activeTargetX = clamp(displayCell.x, 0, activeCols - 1);
  const activeTargetY = clamp(displayCell.y, 0, safeRows - 1);
  const mountTargetX = clamp(mountCell.x, 0, activeCols - 1);
  const mountTargetY = clamp(mountCell.y, 0, safeRows - 1);

  const canvasAspect = `${activeCols * (1 + GAP_RATIO) - GAP_RATIO} / ${safeRows * (1 + GAP_RATIO) - GAP_RATIO}`;

  return (
    <div
      ref={hostRef}
      role={isInteractive ? "grid" : undefined}
      aria-label={isInteractive ? label : undefined}
      aria-rowcount={isInteractive ? safeRows : undefined}
      aria-colcount={isInteractive ? activeCols : undefined}
      aria-hidden={isInteractive ? undefined : true}
      tabIndex={useCanvas && isInteractive ? 0 : undefined}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerLeave}
      onKeyDown={handleKeyDown}
      onFocus={() => {
        isFocusedRef.current = true;
        if (useCanvas) canvasLoopRef.current?.redraw();
      }}
      onBlur={() => {
        isFocusedRef.current = false;
        if (useCanvas) canvasLoopRef.current?.redraw();
      }}
      className={cn(
        "relative w-full select-none text-foreground",
        requestedCols <= 8 && "max-w-[360px]",
        target === "pointer" ? "touch-none" : "touch-pan-y",
        useCanvas &&
          isInteractive &&
          "rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        "cursor-pointer",
        className,
      )}
    >
      {useCanvas ? (
        <div className="relative w-full" style={{ aspectRatio: canvasAspect }}>
          <canvas ref={canvasRef} aria-hidden="true" className="block size-full" />
        </div>
      ) : (
        <div className="flex flex-col" style={{ gap: `${layout.gap}px` }}>
          {Array.from({ length: safeRows }, (_, row) => (
            <div
              key={row}
              role={isInteractive ? "row" : undefined}
              className="grid"
              style={{
                gridTemplateColumns: `repeat(${activeCols}, minmax(0, 1fr))`,
                gap: `${layout.gap}px`,
              }}
            >
              {Array.from({ length: activeCols }, (_, col) => {
                const idx = row * activeCols + col;
                const isTarget = col === activeTargetX && row === activeTargetY;
                const isPinned = Boolean(pinnedCell && pinnedCell.x === col && pinnedCell.y === row);

                // Initial SSR/mount pose stays stable across re-renders so React never overwrites rAF-driven styles.
                const isMountTarget = col === mountTargetX && row === mountTargetY;
                const initAngle = angleToTarget(col, row, mountTargetX, mountTargetY, isMountTarget);
                const initProx = proximityWeight(Math.hypot(col - mountTargetX, row - mountTargetY), isMountTarget);
                const initActive = isMountTarget ? 1 : 0;
                const initOpacity = Math.max(
                  REST_ARROW_OPACITY + (NEAR_ARROW_OPACITY - REST_ARROW_OPACITY) * initProx,
                  initActive,
                );

                const discContent = (
                  <>
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-full bg-foreground/[0.08] dark:bg-foreground/[0.15]"
                    />
                    <span
                      ref={(el) => {
                        nearBgRefs.current[idx] = el;
                      }}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-full bg-foreground/[0.11] dark:bg-foreground/[0.14]"
                      style={{ opacity: initProx }}
                    />
                    <span
                      ref={(el) => {
                        activeBgRefs.current[idx] = el;
                      }}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-full"
                      style={{ backgroundColor: accent, opacity: initActive }}
                    />
                    {isPinned ? (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-[2px] rounded-full border border-white/45"
                      />
                    ) : null}
                    <span
                      ref={(el) => {
                        arrowRefs.current[idx] = el;
                      }}
                      aria-hidden="true"
                      className="pointer-events-none relative z-10 flex size-full items-center justify-center will-change-transform"
                      style={{
                        transform: `rotate(${initAngle.toFixed(4)}rad)`,
                        opacity: initOpacity,
                        color: isMountTarget ? "#ffffff" : undefined,
                      }}
                    >
                      {icon ?? <DefaultArrow />}
                    </span>
                  </>
                );

                if (isInteractive) {
                  return (
                    <button
                      key={col}
                      ref={(el) => {
                        cellButtonRefs.current[idx] = el;
                      }}
                      type="button"
                      role="gridcell"
                      tabIndex={isTarget ? 0 : -1}
                      aria-selected={isTarget}
                      aria-label={`Column ${col + 1}, row ${row + 1}${isTarget ? (isPinned ? ", pinned target" : ", active target") : ""}`}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          toggleOrSelectCell({ x: col, y: row }, true);
                        }
                      }}
                      className="relative aspect-square w-full cursor-pointer rounded-full focus-visible:z-20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                    >
                      {discContent}
                    </button>
                  );
                }

                return (
                  <div key={col} className="relative aspect-square w-full rounded-full">
                    {discContent}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}

      {isInteractive ? (
        <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {announcement}
        </span>
      ) : null}
    </div>
  );
}
