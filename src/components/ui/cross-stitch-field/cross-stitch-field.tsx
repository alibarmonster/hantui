"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { cssColorToRgb, observeTheme } from "@/lib/color";
import {
  buildBarsPlan,
  buildGatherPlan,
  buildMeterPlan,
  buildWordPlan,
  cellSewProgress,
  drawCrossStitchFallback,
  type CrossStitchClearRect,
  type StitchGridPlan,
} from "@/lib/cross-stitch/field";
import {
  CROSS_STITCH_CONSTANTS,
  CROSS_STITCH_SHAPE_ID,
  resolveCrossStitchPalette,
  rgbToCss,
  toDotGridColors,
  type CrossStitchBarItem,
  type CrossStitchMode,
  type CrossStitchShape,
  type ResolvedCrossStitchPalette,
} from "@/lib/cross-stitch/palettes";
import { CROSS_STITCH_FRAGMENT_SHADER } from "@/lib/cross-stitch/shader.glsl";
import { createDotGrid, functionSource, type DotGrid } from "@/lib/dot-grid";
import { runCanvasLoop } from "@/lib/glyph/canvas-loop";
import { createRandom } from "@/lib/random";
import { cn } from "@/lib/utils";
import { useShaderCanvas, type UniformValue } from "@/lib/webgl/use-shader-canvas";

export type {
  CrossStitchBarItem,
  CrossStitchMode,
  CrossStitchShape,
} from "@/lib/cross-stitch/palettes";

export interface CrossStitchFieldProps extends Omit<ComponentProps<"div">, "children"> {
  /** Display mode: stitched landscape `field`, progress `meter`, stacked `bars`, embroidered `word`, or converging `gather`. @default "field" */
  mode?: CrossStitchMode;
  /** Landscape silhouette used when `mode` is `"field"`. @default "valley" */
  shape?: CrossStitchShape;
  /** Filled stitch count when `mode` is `"meter"`. @default 12 */
  value?: number;
  /** Total stitch count when `mode` is `"meter"`. @default 60 */
  total?: number;
  /** Bar values or `{ label, value }` items when `mode` is `"bars"`. */
  data?: readonly (CrossStitchBarItem | number)[];
  /** Text stitched when `mode` is `"word"`. Use `·` or soft hyphens (`\u00ad`) to mark syllable breaks on narrow screens. @default "Bright·loom" */
  text?: string;
  /** Element ref that loose stitches line up toward when `mode` is `"gather"`. Defaults to center. */
  target?: RefObject<HTMLElement | null>;
  /** Custom palette `[ground, ...steps, accent]` (3 to 7 hex or CSS colors). Defaults to theme-aware sashiko indigo and warm accent. */
  colors?: readonly string[];
  /** Stitch cell pitch in CSS pixels (6 to 28). Defaults to 12 (10 on narrow screens under 640 px). */
  cell?: number;
  /** Sew stitches in row by row (`/` then `\`) over 1.4 s on mount. @default true */
  reveal?: boolean;
  /** Pointer pulls nearby stitches upward and rotates them from `×` to `+` and back. @default true */
  interactive?: boolean;
  /** Element ref whose bounding box stays clear of stitches in `mode="field"`. */
  clear?: RefObject<HTMLElement | null>;
  /** Deterministic seed for rim scatter, accent placement and gather layout. @default 1 */
  seed?: number;
  /** Freeze animation on the current frame. @default false */
  paused?: boolean;
  /** Accessible label for `meter`, `bars`, `word` or `gather`. */
  label?: string;
  /** Optional real DOM content rendered above `field` or `gather` modes. */
  children?: ReactNode;
}

const DEFAULT_BARS: readonly CrossStitchBarItem[] = [
  { label: "Mon", value: 18 },
  { label: "Tue", value: 34 },
  { label: "Wed", value: 26 },
  { label: "Thu", value: 48 },
  { label: "Fri", value: 39 },
];

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

function isDarkInTree(element: Element | null): boolean {
  if (typeof document === "undefined") return false;
  const themed = element?.closest("[data-theme]");
  if (themed) return themed.getAttribute("data-theme") === "dark";
  const rootTheme = document.documentElement.getAttribute("data-theme");
  if (rootTheme) return rootTheme === "dark";
  return document.documentElement.classList.contains("dark");
}

function measureClearRect(host: HTMLElement | null, targetEl: HTMLElement | null): CrossStitchClearRect {
  if (!host || !targetEl) return [0, 0, 0, 0];
  const hr = host.getBoundingClientRect();
  if (hr.width <= 0 || hr.height <= 0) return [0, 0, 0, 0];
  const br = targetEl.getBoundingClientRect();
  const left = clamp((br.left - hr.left) / hr.width, 0, 1);
  const right = clamp((br.right - hr.left) / hr.width, 0, 1);
  const bottom = clamp(1 - (br.bottom - hr.top) / hr.height, 0, 1);
  const top = clamp(1 - (br.top - hr.top) / hr.height, 0, 1);
  return right > left && top > bottom ? [left, bottom, right, top] : [0, 0, 0, 0];
}

function measureTargetUv(host: HTMLElement | null, targetEl: HTMLElement | null): readonly [number, number] {
  if (!host || !targetEl) return [0.5, 0.5];
  const hr = host.getBoundingClientRect();
  if (hr.width <= 0 || hr.height <= 0) return [0.5, 0.5];
  const br = targetEl.getBoundingClientRect();
  const cx = clamp((br.left + br.width * 0.5 - hr.left) / hr.width, 0.15, 0.85);
  const cy = clamp((br.top + br.height * 0.5 - hr.top) / hr.height, 0.15, 0.85);
  return [cx, cy];
}

function normalizeBars(data: readonly (CrossStitchBarItem | number)[] | undefined): CrossStitchBarItem[] {
  const source = data ?? DEFAULT_BARS;
  return source.map((entry, idx) =>
    typeof entry === "number"
      ? { label: `Series ${idx + 1}`, value: Number.isFinite(entry) ? Math.max(0, entry) : 0 }
      : { label: entry.label, value: Number.isFinite(entry.value) ? Math.max(0, entry.value) : 0 },
  );
}

/** Draw one two-stroke (`/` then `\`) or twisted (`× -> +`) cross directly on a 2D canvas, matching `MARK_ID.cross`. */
function drawCanvasStitch(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  progress: number,
  twist: number,
  color: string,
) {
  if (progress <= 0.005 || radius <= 0.25) return;
  const p1 = clamp(progress * 2, 0, 1);
  const p2 = clamp(progress * 2 - 1, 0, 1);
  const armW = CROSS_STITCH_CONSTANTS.armRatio * radius;
  const halfLen = ((2 - CROSS_STITCH_CONSTANTS.armRatio) * radius) * Math.SQRT1_2;
  const halfThick = armW * Math.SQRT1_2;

  ctx.save();
  ctx.translate(cx, cy);
  if (twist > 0.001) ctx.rotate(twist * (Math.PI / 4));
  ctx.fillStyle = color;

  // Stroke 1: `/` (bottom-left to top-right in canvas coords -> angle -45 deg).
  if (p1 > 0.005) {
    ctx.save();
    ctx.rotate(-Math.PI / 4);
    ctx.fillRect(-halfLen, -halfThick, halfLen * 2 * p1, halfThick * 2);
    ctx.restore();
  }

  // Stroke 2: `\` (top-left to bottom-right -> angle +45 deg).
  if (p2 > 0.005) {
    ctx.save();
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-halfLen, -halfThick, halfLen * 2 * p2, halfThick * 2);
    ctx.restore();
  }

  ctx.restore();
}

function useNearViewport() {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: "120px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return { ref, near };
}

/* ----------------------------------------------------------- mode="field" WebGL surface */

interface FieldPointerState {
  x: number;
  y: number;
  inside: boolean;
}

interface FieldSurfaceProps {
  shape: CrossStitchShape;
  colors: readonly string[] | undefined;
  cellProp: number | undefined;
  reveal: boolean;
  interactive: boolean;
  clear: RefObject<HTMLElement | null> | undefined;
  seed: number;
  paused: boolean;
  themeTick: number;
  getHost: () => HTMLDivElement | null;
  getPointer: () => FieldPointerState;
}

function FieldSurface({
  shape,
  colors,
  cellProp,
  reveal,
  interactive,
  clear,
  seed,
  paused,
  themeTick,
  getHost,
  getPointer,
}: FieldSurfaceProps) {
  const fallbackRef = useRef<HTMLCanvasElement>(null);
  const paletteCache = useRef<{ key: string; value: ResolvedCrossStitchPalette } | null>(null);
  const clearRectRef = useRef<CrossStitchClearRect>([0, 0, 0, 0]);
  const effectiveCellRef = useRef<number>(cellProp ?? CROSS_STITCH_CONSTANTS.defaultCell);
  const revealStartRef = useRef<number | null>(null);
  const revealProgressRef = useRef<number>(reveal ? 0 : 1);
  const ptrSmoothRef = useRef({ x: 0, y: 0, strength: 0, at: 0 });
  const stepsFlatRef = useRef(new Float32Array(12));

  const resolve = useCallback(
    (host: HTMLElement): ResolvedCrossStitchPalette => {
      const dark = isDarkInTree(host);
      const key = `${themeTick}|${dark}|${colors?.join(",") ?? ""}`;
      if (paletteCache.current?.key !== key) {
        paletteCache.current = {
          key,
          value: resolveCrossStitchPalette({
            isDark: dark,
            colors,
            parseColor: (css) => cssColorToRgb(css, host),
          }),
        };
      }
      return paletteCache.current.value;
    },
    [themeTick, colors],
  );

  useEffect(() => {
    const host = getHost();
    if (!host) return;
    const sync = () => {
      const narrow = host.clientWidth > 0 && host.clientWidth < 640;
      const baseCell = cellProp ?? (narrow ? CROSS_STITCH_CONSTANTS.mobileCell : CROSS_STITCH_CONSTANTS.defaultCell);
      effectiveCellRef.current = clamp(baseCell, 6, 28);
      clearRectRef.current = measureClearRect(host, clear?.current ?? null);
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(host);
    if (clear?.current) ro.observe(clear.current);
    return () => ro.disconnect();
  }, [getHost, cellProp, clear]);

  useEffect(() => {
    if (!reveal) {
      revealStartRef.current = null;
      revealProgressRef.current = 1;
    } else {
      revealStartRef.current = null;
      revealProgressRef.current = 0;
    }
  }, [reveal, shape]);

  const { ref, status } = useShaderCanvas({
    fragmentShader: CROSS_STITCH_FRAGMENT_SHADER,
    paused,
    maxDpr: 2,
    staticTime: 2.0,
    uniforms: (): Record<string, UniformValue> => {
      const host = getHost();
      if (!host) return {};
      const resolved = resolve(host);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const now = performance.now() / 1000;

      if (reduced || !reveal) {
        revealProgressRef.current = 1;
      } else {
        if (revealStartRef.current === null) revealStartRef.current = now;
        revealProgressRef.current = clamp((now - revealStartRef.current) / CROSS_STITCH_CONSTANTS.revealDuration, 0, 1);
      }

      const ptr = getPointer();
      const smooth = ptrSmoothRef.current;
      const dt = smooth.at ? Math.min(0.1, now - smooth.at) : 0.016;
      smooth.at = now;
      const ease = 1 - Math.exp(-dt * 11);
      const targetStr = interactive && ptr.inside && !reduced ? 1 : 0;
      smooth.strength += (targetStr - smooth.strength) * ease;
      if (ptr.inside) {
        smooth.x += (ptr.x * dpr - smooth.x) * (smooth.strength < 0.05 ? 1 : ease);
        smooth.y += (ptr.y * dpr - smooth.y) * (smooth.strength < 0.05 ? 1 : ease);
      }

      if (clear?.current) {
        clearRectRef.current = measureClearRect(host, clear.current);
      }

      const flat = stepsFlatRef.current;
      for (let i = 0; i < 4; i++) {
        flat[i * 3] = resolved.steps[i][0] / 255;
        flat[i * 3 + 1] = resolved.steps[i][1] / 255;
        flat[i * 3 + 2] = resolved.steps[i][2] / 255;
      }

      return {
        u_shape: CROSS_STITCH_SHAPE_ID[shape],
        u_ground: [resolved.ground[0] / 255, resolved.ground[1] / 255, resolved.ground[2] / 255],
        u_weave: [resolved.weave[0] / 255, resolved.weave[1] / 255, resolved.weave[2] / 255],
        u_steps: flat,
        u_highlight: [resolved.highlight[0] / 255, resolved.highlight[1] / 255, resolved.highlight[2] / 255],
        u_accent: [resolved.accent[0] / 255, resolved.accent[1] / 255, resolved.accent[2] / 255],
        u_cell: effectiveCellRef.current,
        u_dpr: dpr,
        u_reveal: revealProgressRef.current,
        u_seed: seed % 97,
        u_clearRect: clearRectRef.current,
        u_ptr: [smooth.x, smooth.y, smooth.strength],
      };
    },
  });

  const isFallback = status === "fallback";

  useEffect(() => {
    const canvas = fallbackRef.current;
    const host = getHost();
    if (!isFallback || !canvas || !host) return;
    const paint = () => {
      const resolved = resolve(host);
      const clearRect = measureClearRect(host, clear?.current ?? null);
      drawCrossStitchFallback(canvas, {
        shape,
        palette: resolved,
        cell: effectiveCellRef.current,
        dpr: 1,
        time: 2.0,
        revealProgress: 1,
        seed: seed % 97,
        clearRect,
      });
    };
    paint();
    const ro = new ResizeObserver(paint);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [isFallback, getHost, resolve, clear, shape, seed, themeTick, cellProp]);

  return (
    <div ref={ref} aria-hidden="true" className="absolute inset-0">
      {isFallback ? <canvas ref={fallbackRef} aria-hidden="true" className="absolute inset-0 size-full" /> : null}
    </div>
  );
}

/* ------------------------------------------- dot-grid surface (meter, bars, word, gather) */

interface GridSurfaceProps {
  mode: Exclude<CrossStitchMode, "field">;
  value: number;
  total: number;
  bars: readonly CrossStitchBarItem[];
  text: string;
  target: RefObject<HTMLElement | null> | undefined;
  colors: readonly string[] | undefined;
  cellProp: number | undefined;
  reveal: boolean;
  interactive: boolean;
  seed: number;
  paused: boolean;
  themeTick: number;
  gatherPulse: number;
  getHost: () => HTMLDivElement | null;
}

function GridSurface({
  mode,
  value,
  total,
  bars,
  text,
  target,
  colors,
  cellProp,
  reveal,
  interactive,
  seed,
  paused,
  themeTick,
  gatherPulse,
  getHost,
}: GridSurfaceProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointerRef = useRef({ x: -9999, y: -9999, inside: false });
  const latestRef = useRef({
    mode,
    value,
    total,
    bars,
    text,
    target,
    colors,
    cellProp,
    reveal,
    interactive,
    seed,
    paused,
    themeTick,
    gatherPulse,
  });

  useEffect(() => {
    latestRef.current = {
      mode,
      value,
      total,
      bars,
      text,
      target,
      colors,
      cellProp,
      reveal,
      interactive,
      seed,
      paused,
      themeTick,
      gatherPulse,
    };
  });

  const planSignature = useMemo(() => {
    if (mode === "meter") return `m:${value}:${total}`;
    if (mode === "bars") return `b:${bars.map((b) => `${b.label}=${b.value}`).join(",")}`;
    if (mode === "word") return `w:${text}:${seed}`;
    return `g:${seed}:${gatherPulse}`;
  }, [mode, value, total, bars, text, seed, gatherPulse]);

  const triggerUpdateRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    triggerUpdateRef.current?.();
  }, [planSignature, themeTick, colors, cellProp, paused, interactive]);

  useEffect(() => {
    const host = getHost();
    const canvas = canvasRef.current;
    if (!host || !canvas) return;

    let grid: DotGrid | null = null;
    let plan: StitchGridPlan = { cols: 1, rows: 1, color: new Uint8Array(1) };
    let prevColor = new Uint8Array(1);
    let twist = new Float32Array(1);
    let resolvedPalette: ResolvedCrossStitchPalette = resolveCrossStitchPalette({
      isDark: isDarkInTree(host),
      colors: latestRef.current.colors,
      parseColor: (css) => cssColorToRgb(css, host),
    });
    let paletteCss = toDotGridColors(resolvedPalette);
    let cellCss: number = CROSS_STITCH_CONSTANTS.defaultCell;
    let offsetX = 0;
    let offsetY = 0;

    // Transition phases: "idle" | "unpick" | "sew"
    let animPhase: "idle" | "unpick" | "sew" = "idle";
    let animElapsed = 0;
    let animDuration = 0.9;
    let firstMount = true;
    let lastPlanKey = "";

    const computePlan = (width: number, height: number): StitchGridPlan => {
      const s = latestRef.current;
      const narrow = width < 640;
      const desiredCell = clamp(
        s.cellProp ?? (narrow ? CROSS_STITCH_CONSTANTS.mobileCell : CROSS_STITCH_CONSTANTS.defaultCell),
        6,
        28,
      );
      if (s.mode === "meter") {
        const maxCols = Math.max(6, Math.floor((width - 16) / desiredCell));
        return buildMeterPlan(s.value, s.total, maxCols);
      }
      if (s.mode === "bars") {
        const maxRows = Math.max(6, Math.min(12, Math.floor((height - 20) / desiredCell)));
        return buildBarsPlan(s.bars, maxRows);
      }
      if (s.mode === "word") {
        return buildWordPlan(s.text, { stackSyllables: narrow, seed: s.seed, bold: true });
      }
      const cols = Math.max(12, Math.floor(width / desiredCell));
      const rows = Math.max(8, Math.floor(height / desiredCell));
      const targetUv = measureTargetUv(host, s.target?.current ?? null);
      return buildGatherPlan(cols, rows, targetUv, s.seed);
    };

    const rebuildGrid = (width: number, height: number, isTransition: boolean) => {
      const s = latestRef.current;
      const narrow = width < 640;
      const baseCell: number = clamp(
        s.cellProp ?? (narrow ? CROSS_STITCH_CONSTANTS.mobileCell : CROSS_STITCH_CONSTANTS.defaultCell),
        6,
        28,
      );
      resolvedPalette = resolveCrossStitchPalette({
        isDark: isDarkInTree(host),
        colors: s.colors,
        parseColor: (css) => cssColorToRgb(css, host),
      });
      paletteCss = toDotGridColors(resolvedPalette);

      const nextPlan = computePlan(width, height);
      // Fit cleanly without horizontal overflow while keeping the matching cell size whenever space allows.
      const fitCell = Math.min(
        baseCell,
        Math.max(4, Math.floor((width - 8) / Math.max(1, nextPlan.cols))),
        s.mode === "word" || s.mode === "meter"
          ? baseCell
          : Math.max(4, Math.floor((height - 8) / Math.max(1, nextPlan.rows))),
      );
      cellCss = fitCell;
      offsetX = Math.max(0, Math.round((width - nextPlan.cols * cellCss) / 2));
      offsetY = Math.max(0, Math.round((height - nextPlan.rows * cellCss) / 2));

      const sameDims = grid && grid.cols === nextPlan.cols && grid.rows === nextPlan.rows;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (!sameDims || !grid) {
        prevColor = new Uint8Array(nextPlan.color.length);
        twist = new Float32Array(nextPlan.color.length);
        grid = createDotGrid(canvas, {
          cols: nextPlan.cols,
          rows: nextPlan.rows,
          cell: cellCss,
          colors: paletteCss,
          mark: "cross",
          dot: CROSS_STITCH_CONSTANTS.dotShare,
        });
      } else {
        prevColor = plan.color.slice();
        grid.setColors(paletteCss);
      }

      plan = nextPlan;
      grid.place({ cell: cellCss, x: offsetX, y: offsetY, dot: CROSS_STITCH_CONSTANTS.dotShare });

      const planSrc = functionSource(plan.cols, plan.rows, (x, y) => plan.color[y * plan.cols + x]);

      if (s.mode === "gather") {
        // Populate scattered loose stitches first, then travel into neat rows around `target`.
        const rng = createRandom(`gather-start:${s.seed}:${s.gatherPulse}`);
        const loose = functionSource(plan.cols, plan.rows, (x, y) => {
          const i = y * plan.cols + x;
          if (!plan.color[i] && rng.chance(0.14)) return rng.chance(0.25) ? 6 : rng.chance(0.6) ? 5 : 3;
          return 0;
        });
        if (reduced || !s.reveal) {
          grid.set(planSrc);
          animPhase = "idle";
        } else {
          grid.set(loose);
          grid.settle(planSrc, {
            travel: true,
            duration: 1.15,
            stagger: 0.3,
            order: "reading",
            seed: s.seed + s.gatherPulse,
          });
          animPhase = "idle";
        }
        return;
      }

      grid.set(planSrc);
      if (reduced || (!s.reveal && firstMount)) {
        animPhase = "idle";
        animElapsed = 1;
      } else if (isTransition && sameDims) {
        // Unpick changed rows first, then sew the updated stitches in row by row.
        animPhase = "unpick";
        animElapsed = 0;
        animDuration = 0.36;
      } else if (s.reveal) {
        animPhase = "sew";
        animElapsed = 0;
        animDuration = s.mode === "word" ? 1.1 : 0.85;
      } else {
        animPhase = "idle";
      }
      firstMount = false;
    };

    const drawWeaveBackground = (ctx: CanvasRenderingContext2D, width: number, height: number, dpr: number) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = rgbToCss(resolvedPalette.ground);
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Subtle Aida weave crosses across the whole canvas so modes match `field` seamlessly.
      const stepPx = Math.max(4, Math.round(cellCss * dpr));
      const r = (stepPx * CROSS_STITCH_CONSTANTS.dotShare) / 2;
      const w = r * CROSS_STITCH_CONSTANTS.armRatio;
      const startX = Math.round(offsetX * dpr) % stepPx;
      const startY = Math.round(offsetY * dpr) % stepPx;
      ctx.fillStyle = rgbToCss(resolvedPalette.weave);
      ctx.globalAlpha = 0.52;
      ctx.beginPath();
      let count = 0;
      for (let py = startY - stepPx; py < height * dpr + stepPx; py += stepPx) {
        const cy = py + stepPx * 0.5;
        for (let px = startX - stepPx; px < width * dpr + stepPx; px += stepPx) {
          const cx = px + stepPx * 0.5;
          ctx.moveTo(cx, cy - w);
          ctx.lineTo(cx + r - w, cy - r);
          ctx.lineTo(cx + r, cy - r + w);
          ctx.lineTo(cx + w, cy);
          ctx.lineTo(cx + r, cy + r - w);
          ctx.lineTo(cx + r - w, cy + r);
          ctx.lineTo(cx, cy + w);
          ctx.lineTo(cx - r + w, cy + r);
          ctx.lineTo(cx - r, cy + r - w);
          ctx.lineTo(cx - w, cy);
          ctx.lineTo(cx - r, cy - r + w);
          ctx.lineTo(cx - r + w, cy - r);
          ctx.closePath();
          if (++count >= 600) {
            ctx.fill();
            ctx.beginPath();
            count = 0;
          }
        }
      }
      if (count > 0) ctx.fill();
      ctx.globalAlpha = 1;
    };

    let activeTwist = false;

    const loop = runCanvasLoop({
      host,
      canvas,
      maxDpr: 2,
      isPaused: () => {
        if (latestRef.current.paused) return true;
        const gridBusy = grid?.busy ?? false;
        const ptrInside = latestRef.current.interactive && pointerRef.current.inside;
        return animPhase === "idle" && !gridBusy && !activeTwist && !ptrInside;
      },
      resize: (frame) => {
        const s = latestRef.current;
        const key = `${s.mode}:${s.value}:${s.total}:${s.text}:${s.seed}:${s.gatherPulse}:${s.bars.map((b) => b.value).join(",")}`;
        lastPlanKey = key;
        rebuildGrid(frame.width, frame.height, false);
      },
      render: (frame) => {
        if (!grid) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        if (frame.still) {
          grid.finish();
          animPhase = "idle";
          twist.fill(0);
          activeTwist = false;
        } else {
          if (grid.busy) grid.step(frame.dt);
          if (animPhase !== "idle") {
            animElapsed += frame.dt;
            if (animElapsed >= animDuration) {
              if (animPhase === "unpick") {
                animPhase = "sew";
                animElapsed = 0;
                animDuration = 0.65;
              } else {
                animPhase = "idle";
              }
            }
          }
        }

        // Update pointer `× -> +` twist per cell.
        const ptr = pointerRef.current;
        const ease = frame.dt > 0 ? 1 - Math.exp(-frame.dt * 12) : 0;
        const radius = CROSS_STITCH_CONSTANTS.pointerRadiusPx;
        let anyTwist = false;
        const n = plan.color.length;

        const overlayQueue: { cx: number; cy: number; prog: number; tw: number; col: string }[] = [];
        const s = cellCss * frame.dpr;
        const rPx = (s * CROSS_STITCH_CONSTANTS.dotShare) / 2;
        const leftPx = offsetX * frame.dpr;
        const topPx = offsetY * frame.dpr;

        for (let i = 0; i < n; i++) {
          const x = i % plan.cols;
          const y = (i - x) / plan.cols;
          const cellCenterX = offsetX + (x + 0.5) * cellCss;
          const cellCenterY = offsetY + (y + 0.5) * cellCss;

          let targetTwist = 0;
          if (!frame.still && latestRef.current.interactive && ptr.inside) {
            const dist = Math.hypot(cellCenterX - ptr.x, cellCenterY - ptr.y);
            if (dist < radius) {
              const t = 1 - dist / radius;
              targetTwist = t * t * (3 - 2 * t);
            }
          }
          if (ease > 0) twist[i] += (targetTwist - twist[i]) * ease;
          if (twist[i] < 0.008 && targetTwist === 0) twist[i] = 0;
          if (twist[i] > 0.008) anyTwist = true;

          // Determine sewing / unpicking state for this cell.
          let drawCustom = false;
          let customProg = 1;
          let customColorId = plan.color[i];

          if (animPhase === "unpick") {
            const changed = prevColor[i] !== plan.color[i];
            if (changed) {
              // In 2D dot-grid y=0 is top, so topDown=false sweeps row 0 -> rows-1 (reading order).
              const p = cellSewProgress(x, y, plan.cols, plan.rows, clamp(animElapsed / animDuration, 0, 1), false);
              customProg = 1 - p;
              customColorId = prevColor[i];
              drawCustom = true;
            }
          } else if (animPhase === "sew") {
            const onlyChanged = prevColor.length === n && prevColor.some((v) => v > 0);
            const changed = !onlyChanged || prevColor[i] !== plan.color[i];
            if (changed && plan.color[i] > 0) {
              const p = cellSewProgress(x, y, plan.cols, plan.rows, clamp(animElapsed / animDuration, 0, 1), false);
              if (p < 0.999) {
                customProg = p;
                customColorId = plan.color[i];
                drawCustom = true;
              }
            }
          }

          if (twist[i] > 0.008 && plan.color[i] > 0 && !drawCustom) {
            drawCustom = true;
            customProg = 1;
            customColorId = plan.color[i];
          }

          if (drawCustom) {
            grid.size[i] = 0;
            grid.target[i] = 0;
            if (customColorId > 0 && customProg > 0.005) {
              const lift = twist[i] * 2.5 * frame.dpr;
              overlayQueue.push({
                cx: leftPx + (x + 0.5) * s + grid.ox[i] * s,
                cy: topPx + (y + 0.5) * s + grid.oy[i] * s - lift,
                prog: customProg,
                tw: twist[i],
                col: paletteCss[(customColorId - 1) % paletteCss.length] ?? "#000",
              });
            }
          } else if (!grid.busy) {
            grid.size[i] = 1;
            grid.target[i] = 1;
          }
        }
        activeTwist = anyTwist;

        // Paint woven Aida ground, then let `dot-grid` batch-paint all completed crosses,
        // then paint only the active needle frontier / lifted `+` crosses on top!
        drawWeaveBackground(ctx, frame.width, frame.height, frame.dpr);
        grid.draw({ dpr: frame.dpr, force: true, clear: false });

        for (let k = 0; k < overlayQueue.length; k++) {
          const item = overlayQueue[k];
          drawCanvasStitch(ctx, item.cx, item.cy, rPx, item.prog, item.tw, item.col);
        }
      },
    });

    triggerUpdateRef.current = () => {
      const s = latestRef.current;
      const key = `${s.mode}:${s.value}:${s.total}:${s.text}:${s.seed}:${s.gatherPulse}:${s.bars.map((b) => b.value).join(",")}`;
      const changedPlan = key !== lastPlanKey;
      lastPlanKey = key;
      rebuildGrid(Math.max(1, host.clientWidth), Math.max(1, host.clientHeight), changedPlan);
      loop.wake();
      loop.redraw();
    };

    const onMove = (event: PointerEvent) => {
      if (!latestRef.current.interactive) return;
      const rect = host.getBoundingClientRect();
      pointerRef.current.x = event.clientX - rect.left;
      pointerRef.current.y = event.clientY - rect.top;
      pointerRef.current.inside = true;
      loop.wake();
    };
    const onLeave = () => {
      pointerRef.current.inside = false;
      loop.wake();
    };

    host.addEventListener("pointermove", onMove, { passive: true });
    host.addEventListener("pointerleave", onLeave);
    host.addEventListener("pointercancel", onLeave);

    return () => {
      triggerUpdateRef.current = null;
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerleave", onLeave);
      host.removeEventListener("pointercancel", onLeave);
      loop.dispose();
    };
  }, [getHost]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 size-full"
    />
  );
}

/* ----------------------------------------------------------- main component */

/**
 * Embroidered cross-stitch surface rendered either as a single-pass WebGL2 distance-field landscape
 * (`mode="field"` with `valley`, `arch`, `hill`, `border`) or as structured `dot-grid` embroidery
 * (`meter`, `bars`, `word`, `gather`) sharing the exact same cross geometry, cell pitch and palette.
 * Stitches sew in row by row (`/` then `\`), unpick and re-sew when data changes, and lift into `+`
 * under the pointer.
 */
export function CrossStitchField({
  mode = "field",
  shape = "valley",
  value = 12,
  total = 60,
  data,
  text = "Bright·loom",
  target,
  colors,
  cell,
  reveal = true,
  interactive = true,
  clear,
  seed = 1,
  paused = false,
  label,
  children,
  className,
  style,
  onPointerMove,
  onPointerLeave,
  onPointerCancel,
  onClick,
  ...props
}: CrossStitchFieldProps) {
  const { ref, near } = useNearViewport();
  const [themeTick, setThemeTick] = useState(0);
  const [gatherPulse, setGatherPulse] = useState(0);
  const pointerRef = useRef<FieldPointerState>({ x: 0, y: 0, inside: false });

  const getHost = useCallback(() => ref.current, [ref]);
  const getPointer = useCallback(() => pointerRef.current, []);

  useEffect(() => {
    const bump = () => setThemeTick((t) => t + 1);
    const stopGlobal = observeTheme(bump);
    const host = ref.current;
    const ancestor = host?.closest("[data-theme]");
    let localObserver: MutationObserver | null = null;
    if (ancestor && ancestor !== document.documentElement && ancestor !== document.body) {
      localObserver = new MutationObserver(bump);
      localObserver.observe(ancestor, { attributes: true, attributeFilter: ["data-theme", "class"] });
    }
    return () => {
      stopGlobal();
      localObserver?.disconnect();
    };
  }, [ref]);

  const safeTotal = Math.max(1, Math.round(total) || 1);
  const safeValue = clamp(Math.round(value) || 0, 0, safeTotal);
  const bars = useMemo(() => normalizeBars(data), [data]);
  const plainWord = useMemo(() => (text.trim() || "Brightloom").replace(/[·\u00ad]/g, ""), [text]);

  const explicitGround = colors?.[0];

  const defaultHeightClass =
    mode === "meter"
      ? "min-h-[84px]"
      : mode === "bars"
        ? "min-h-[168px]"
        : mode === "word"
          ? "min-h-[120px]"
          : mode === "gather"
            ? "min-h-[200px]"
            : "min-h-64";

  const a11yProps =
    mode === "meter"
      ? {
          role: "meter" as const,
          "aria-valuemin": 0,
          "aria-valuemax": safeTotal,
          "aria-valuenow": safeValue,
          "aria-label": label ?? `${safeValue} of ${safeTotal}`,
        }
      : mode === "bars"
        ? {
            role: "img" as const,
            "aria-label": label ?? `Stitched bar chart with ${bars.length} series`,
          }
        : mode === "word"
          ? {
              "aria-label": label ?? plainWord,
            }
          : mode === "gather" && label
            ? {
                role: "img" as const,
                "aria-label": label,
              }
            : {};

  return (
    <div
      {...props}
      {...a11yProps}
      ref={ref}
      className={cn(
        "relative isolate overflow-hidden bg-[#f6f2e8] dark:bg-[#0f1726]",
        defaultHeightClass,
        className,
      )}
      style={explicitGround ? { backgroundColor: explicitGround, ...style } : style}
      onPointerMove={(event: ReactPointerEvent<HTMLDivElement>) => {
        onPointerMove?.(event);
        if (!interactive || mode !== "field") return;
        const rect = event.currentTarget.getBoundingClientRect();
        pointerRef.current.x = event.clientX - rect.left;
        pointerRef.current.y = rect.height - (event.clientY - rect.top);
        pointerRef.current.inside = true;
      }}
      onPointerLeave={(event: ReactPointerEvent<HTMLDivElement>) => {
        onPointerLeave?.(event);
        pointerRef.current.inside = false;
      }}
      onPointerCancel={(event: ReactPointerEvent<HTMLDivElement>) => {
        onPointerCancel?.(event);
        pointerRef.current.inside = false;
      }}
      onClick={(event) => {
        onClick?.(event);
        if (mode === "gather" && interactive) {
          setGatherPulse((n) => n + 1);
        }
      }}
    >
      {mode === "field" ? (
        near ? (
          <div className="pointer-events-none absolute inset-0 -z-10">
            <FieldSurface
              shape={shape}
              colors={colors}
              cellProp={cell}
              reveal={reveal}
              interactive={interactive}
              clear={clear}
              seed={seed}
              paused={paused}
              themeTick={themeTick}
              getHost={getHost}
              getPointer={getPointer}
            />
          </div>
        ) : null
      ) : (
        <div className="pointer-events-none absolute inset-0 -z-10">
          <GridSurface
            mode={mode}
            value={safeValue}
            total={safeTotal}
            bars={bars}
            text={text}
            target={target}
            colors={colors}
            cellProp={cell}
            reveal={reveal}
            interactive={interactive}
            seed={seed}
            paused={paused}
            themeTick={themeTick}
            gatherPulse={gatherPulse}
            getHost={getHost}
          />
        </div>
      )}

      {mode === "meter" ? (
        <span className="sr-only">
          {label ?? `${safeValue} of ${safeTotal} filled`}
        </span>
      ) : null}

      {mode === "bars" ? (
        <ul className="sr-only">
          {bars.map((item) => (
            <li key={item.label}>
              {item.label}: {item.value}
            </li>
          ))}
        </ul>
      ) : null}

      {mode === "word" ? <span className="sr-only">{plainWord}</span> : null}

      {children}
    </div>
  );
}
