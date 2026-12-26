"use client";

import {
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type RefObject,
} from "react";
import { cn } from "@/lib/utils";
import { cssColorToRgb, hexToRgb, observeTheme, type Vec3 } from "@/lib/color";
import {
  ARROW_FLOCK_FRAGMENT_SHADER,
  ARROW_FLOCK_VERTEX_SHADER,
  buildFlockAttributes,
  buildFlockBuffers,
  BURST_DURATION,
  DEFAULT_ARROW_SIZE,
  DEFAULT_DESKTOP_COUNT,
  evaluateFlockArrow,
  FALLBACK_COUNT,
  FLOCK_PATH_ID,
  MAX_BURSTS,
  MOBILE_COUNT_CAP,
  seedToFlockPhase,
  SOFTWARE_COUNT_CAP,
  STATIC_FLOCK_TIME,
  type ArrowFlockPath,
  type FlockBox,
  type FlockBurst,
  type FlockFrameParams,
} from "@/lib/arrow-flock/flock";
import {
  usePointsCanvas,
  type PointsFrameContext,
  type PointsUniformValue,
} from "@/lib/webgl/use-points-canvas";

export type { ArrowFlockPath };

/** Reference to a DOM element measured relative to `ArrowFlockField` (for `clear` or `target`). */
export type ArrowFlockElementRef = RefObject<HTMLElement | null>;

/** Props for `ArrowFlockField`. */
export interface ArrowFlockFieldProps extends Omit<ComponentProps<"div">, "children" | "color"> {
  /** Number of arrowheads on desktop hardware GPUs (capped to 3,500 on phones and 3,000 on software renderers). @default 9000 */
  count?: number;
  /** Ribbon flight path: horizontal twisted `"wave"`, diagonal ascending `"rise"`, or seamless `"loop"`. @default "wave" */
  path?: ArrowFlockPath;
  /** Single arrowhead color as hex or any CSS color. Defaults to a theme-aware cobalt blue. */
  color?: string;
  /** Base arrowhead length in CSS pixels; at `6.5`, arrows span roughly 4 to 9 px. @default 6.5 */
  size?: number;
  /** Ribbon cohesion from `0` (loose swirling cloud) to `1` (tight braided ribbon). @default 1 */
  gather?: number;
  /** Flight speed multiplier; at `1`, arrows cross the ribbon in 12 to 18 seconds. @default 1 */
  speed?: number;
  /** Optional element ref where the stream converges and fades out on arrival. */
  target?: ArrowFlockElementRef;
  /** Optional element ref defining a protected box that the flock softly parts around. */
  clear?: ArrowFlockElementRef;
  /** Split the flock within 120 px of the pointer and scatter arrows for 2 seconds on click. @default true */
  interactive?: boolean;
  /** Deterministic seed controlling arrow layout, ribbon phase and scatter angles. @default 1 */
  seed?: number;
  /** Freeze the flock on its current frame and sleep the animation loop. @default false */
  paused?: boolean;
  /** Real DOM content (headlines, cards, actions) rendered above the decorative flock. */
  children?: ReactNode;
}

/* ----------------------------------------------------------------------------------- constants */

const DEFAULT_LIGHT_COLOR = "#1e46d6";
const DEFAULT_DARK_COLOR = "#7ca2ff";
const FALLBACK_BUCKETS = 6;
const EMPTY_BOX_VEC = [0, 0, 0, 0] as const;

/* ---------------------------------------------------------------------------- color & box utils */

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function isDarkContext(element: Element | null): boolean {
  if (typeof document === "undefined") return false;
  const themed = element?.closest("[data-theme]");
  if (themed) return themed.getAttribute("data-theme") === "dark";
  const rootTheme = document.documentElement.getAttribute("data-theme");
  if (rootTheme) return rootTheme === "dark";
  return document.documentElement.classList.contains("dark");
}

function resolveArrowColorRgb(color: string | undefined, element: Element | null): Vec3 {
  const dark = isDarkContext(element);
  if (!color) return hexToRgb(dark ? DEFAULT_DARK_COLOR : DEFAULT_LIGHT_COLOR);
  const trimmed = color.trim();
  if (/^#[\da-f]{3,8}$/i.test(trimmed)) return hexToRgb(trimmed);
  if (element && typeof document !== "undefined") return cssColorToRgb(trimmed, element);
  return hexToRgb(dark ? DEFAULT_DARK_COLOR : DEFAULT_LIGHT_COLOR);
}

function measureRelativeBox(container: DOMRect, el: HTMLElement | null): FlockBox | null {
  if (!el) return null;
  const box = el.getBoundingClientRect();
  if (box.width <= 0 || box.height <= 0) return null;
  return {
    cx: round2(box.left - container.left + box.width * 0.5),
    cy: round2(box.top - container.top + box.height * 0.5),
    halfW: round2(box.width * 0.5),
    halfH: round2(box.height * 0.5),
  };
}

function boxToVec4(box: FlockBox | null): readonly [number, number, number, number] {
  if (!box || box.halfW <= 0 || box.halfH <= 0) return EMPTY_BOX_VEC;
  return [box.cx, box.cy, box.halfW, box.halfH];
}

function boxKey(box: FlockBox | null): string {
  if (!box) return "none";
  return `${box.cx},${box.cy},${box.halfW},${box.halfH}`;
}

/* ---------------------------------------------------------------------------- 2D canvas fallback */

function drawFlockFallback(
  canvas: HTMLCanvasElement,
  cssWidth: number,
  cssHeight: number,
  path: ArrowFlockPath,
  gather: number,
  arrowSize: number,
  seed: number,
  count: number,
  colorRgb: Vec3,
  clear: FlockBox | null,
  target: FlockBox | null,
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx || cssWidth <= 0 || cssHeight <= 0) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const backingW = Math.max(1, Math.round(cssWidth * dpr));
  const backingH = Math.max(1, Math.round(cssHeight * dpr));
  if (canvas.width !== backingW || canvas.height !== backingH) {
    canvas.width = backingW;
    canvas.height = backingH;
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssWidth, cssHeight);

  const safeCount = Math.max(1, Math.min(Math.floor(count), FALLBACK_COUNT));
  const buffers = buildFlockBuffers(safeCount, seed);
  const params: FlockFrameParams = {
    width: cssWidth,
    height: cssHeight,
    path,
    time: STATIC_FLOCK_TIME,
    gather,
    size: arrowSize,
    seedPhase: seedToFlockPhase(seed),
    pointerX: 0,
    pointerY: 0,
    pointerActive: 0,
    clear,
    target,
    bursts: [],
  };

  const xs = new Float32Array(safeCount);
  const ys = new Float32Array(safeCount);
  const angles = new Float32Array(safeCount);
  const sizes = new Float32Array(safeCount);
  const head = new Int32Array(FALLBACK_BUCKETS).fill(-1);
  const next = new Int32Array(safeCount);

  for (let i = 0; i < safeCount; i++) {
    const sample = evaluateFlockArrow(buffers, i, params);
    if (sample.alpha <= 0.02) continue;
    xs[i] = sample.x;
    ys[i] = sample.y;
    angles[i] = sample.angle;
    sizes[i] = sample.size;
    const bucket = Math.min(FALLBACK_BUCKETS - 1, Math.floor(clamp(sample.alpha, 0, 0.999) * FALLBACK_BUCKETS));
    next[i] = head[bucket];
    head[bucket] = i;
  }

  const [r, g, b] = colorRgb;
  ctx.fillStyle = `rgb(${r},${g},${b})`;

  for (let bucket = 0; bucket < FALLBACK_BUCKETS; bucket++) {
    let idx = head[bucket];
    if (idx === -1) continue;
    ctx.globalAlpha = (bucket + 0.55) / FALLBACK_BUCKETS;
    ctx.beginPath();
    while (idx !== -1) {
      const cx = xs[idx];
      const cy = ys[idx];
      const half = sizes[idx] * 0.5;
      const cosA = Math.cos(angles[idx]);
      const sinA = Math.sin(angles[idx]);

      // Symmetric notched arrowhead matching `notchedArrowSdf`:
      // nose (+0.95, 0), upper wing (-0.80, +0.64), notch (-0.14, 0), lower wing (-0.80, -0.64).
      const tipX = cx + 0.95 * half * cosA;
      const tipY = cy + 0.95 * half * sinA;
      const upX = cx + (-0.8 * cosA - 0.64 * sinA) * half;
      const upY = cy + (-0.8 * sinA + 0.64 * cosA) * half;
      const notchX = cx - 0.14 * half * cosA;
      const notchY = cy - 0.14 * half * sinA;
      const loX = cx + (-0.8 * cosA + 0.64 * sinA) * half;
      const loY = cy + (-0.8 * sinA - 0.64 * cosA) * half;

      ctx.moveTo(tipX, tipY);
      ctx.lineTo(upX, upY);
      ctx.lineTo(notchX, notchY);
      ctx.lineTo(loX, loY);
      ctx.closePath();

      idx = next[idx];
    }
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/* ---------------------------------------------------------------------------- WebGL flock layer */

interface FlockLayerProps {
  /** Requested desktop arrow count. */
  count: number;
  /** Flight trajectory mode. */
  path: ArrowFlockPath;
  /** Resolved RGB ink color (`0..255`). */
  colorRgb: Vec3;
  /** Base arrow size in CSS pixels. */
  size: number;
  /** Ribbon gather amount in `[0, 1]`. */
  gather: number;
  /** Clock multiplier. */
  speed: number;
  /** Deterministic seed. */
  seed: number;
  /** Pause the flock animation. */
  paused: boolean;
  /** Enable pointer parting and click scatter. */
  interactive: boolean;
  /** Measured clear zone box in container CSS pixels. */
  clearBox: FlockBox | null;
  /** Measured arrival target box in container CSS pixels. */
  targetBox: FlockBox | null;
  /** Container width in CSS pixels. */
  width: number;
  /** Container height in CSS pixels. */
  height: number;
}

interface FlockAnimState {
  pointerX: number;
  pointerY: number;
  pointerTargetX: number;
  pointerTargetY: number;
  pointerActive: number;
  pointerTargetActive: number;
  gatherCurrent: number;
  bursts: FlockBurst[];
  burstCursor: number;
  burstUniform: Float32Array;
}

/** Ends every running click scatter. */
function clearBursts(anim: FlockAnimState): void {
  for (const burst of anim.bursts) {
    burst.age = BURST_DURATION + 1;
    burst.strength = 0;
  }
}

/** Eases the pointer and gather amount, ages click scatters and packs them for the shader. */
function advanceFlock(anim: FlockAnimState, dt: number, gather: number, still: boolean, reduced: boolean): void {
  if (still) {
    anim.gatherCurrent = gather;
    if (reduced) {
      anim.pointerActive = 0;
      clearBursts(anim);
    }
  } else {
    const pointerEase = 1 - Math.exp(-dt * 11);
    anim.pointerX += (anim.pointerTargetX - anim.pointerX) * pointerEase;
    anim.pointerY += (anim.pointerTargetY - anim.pointerY) * pointerEase;
    anim.pointerActive += (anim.pointerTargetActive - anim.pointerActive) * (1 - Math.exp(-dt * 8));
    anim.gatherCurrent += (gather - anim.gatherCurrent) * (1 - Math.exp(-dt * 7));

    for (const burst of anim.bursts) {
      if (burst.strength > 0 && burst.age < BURST_DURATION) {
        burst.age += dt;
        if (burst.age >= BURST_DURATION) burst.strength = 0;
      }
    }
  }

  anim.bursts.forEach((burst, i) => {
    anim.burstUniform.set([burst.x, burst.y, burst.age, burst.strength], i * 4);
  });
}

/**
 * Holds the WebGL2 points context. Only mounted while `ArrowFlockField` is near the viewport
 * so scrolling away frees the GPU context cleanly.
 */
function FlockLayer({
  count,
  path,
  colorRgb,
  size,
  gather,
  speed,
  seed,
  paused,
  interactive,
  clearBox,
  targetBox,
  width,
  height,
}: FlockLayerProps) {
  const layerRef = useRef<HTMLDivElement>(null);
  const fallbackCanvasRef = useRef<HTMLCanvasElement>(null);

  // Only mounted on the client after IntersectionObserver reports viewport proximity.
  const [isMobile] = useState(
    () =>
      typeof window !== "undefined" &&
      (window.matchMedia("(pointer: coarse)").matches ||
        window.matchMedia("(max-width: 640px)").matches),
  );
  const [reducedMotionQuery] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null,
  );

  const animRef = useRef<FlockAnimState>({
    pointerX: 0,
    pointerY: 0,
    pointerTargetX: 0,
    pointerTargetY: 0,
    pointerActive: 0,
    pointerTargetActive: 0,
    gatherCurrent: gather,
    bursts: Array.from({ length: MAX_BURSTS }, () => ({ x: 0, y: 0, age: BURST_DURATION + 1, strength: 0 })),
    burstCursor: 0,
    burstUniform: new Float32Array(MAX_BURSTS * 4),
  });

  // Track pointer movement and click scatter via passive window listeners so DOM children stay interactive
  // and mobile touch scrolling is never blocked.
  useEffect(() => {
    if (!interactive) {
      const anim = animRef.current;
      anim.pointerTargetActive = 0;
      anim.pointerActive = 0;
      clearBursts(anim);
      return;
    }

    const onPointerMove = (event: PointerEvent) => {
      const host = layerRef.current;
      if (!host) return;
      const rect = host.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      const inside = x >= 0 && y >= 0 && x <= rect.width && y <= rect.height;
      const anim = animRef.current;
      if (inside) {
        if (anim.pointerActive < 0.04) {
          anim.pointerX = x;
          anim.pointerY = y;
        }
        anim.pointerTargetX = x;
        anim.pointerTargetY = y;
        anim.pointerTargetActive = 1;
      } else {
        anim.pointerTargetActive = 0;
      }
    };

    const onPointerRelease = (event: PointerEvent) => {
      if (event.pointerType === "mouse") return;
      animRef.current.pointerTargetActive = 0;
    };

    const onLeave = () => {
      animRef.current.pointerTargetActive = 0;
    };

    const onClick = (event: MouseEvent) => {
      if (paused || reducedMotionQuery?.matches) return;
      if (event.target instanceof Element && event.target.closest('input, textarea, select, [role="slider"]')) {
        return;
      }
      const host = layerRef.current;
      if (!host) return;
      const rect = host.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      if (x < 0 || y < 0 || x > rect.width || y > rect.height) return;
      const anim = animRef.current;
      const slot = anim.bursts[anim.burstCursor];
      slot.x = x;
      slot.y = y;
      slot.age = 0.001;
      slot.strength = 1;
      anim.burstCursor = (anim.burstCursor + 1) % MAX_BURSTS;
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onPointerRelease, { passive: true });
    window.addEventListener("pointercancel", onLeave, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave, { passive: true });
    window.addEventListener("click", onClick, { passive: true });

    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerMove);
      window.removeEventListener("pointerup", onPointerRelease);
      window.removeEventListener("pointercancel", onLeave);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("click", onClick);
    };
  }, [interactive, paused, reducedMotionQuery]);

  const seedPhase = seedToFlockPhase(seed);
  const pathId = FLOCK_PATH_ID[path];
  const colorVec: readonly [number, number, number] = [
    colorRgb[0] / 255,
    colorRgb[1] / 255,
    colorRgb[2] / 255,
  ];
  const clearVec = boxToVec4(clearBox);
  const targetVec = boxToVec4(targetBox);

  const redrawKey = `${path}:${colorRgb.join(",")}:${round2(size)}:${round2(gather)}:${boxKey(clearBox)}:${boxKey(targetBox)}:${width}x${height}`;

  const sampleUniforms = (ctx: PointsFrameContext): Record<string, PointsUniformValue> => {
    const anim = animRef.current;
    const reduced = reducedMotionQuery?.matches ?? false;
    advanceFlock(anim, ctx.dt, gather, ctx.dt <= 0 || paused || reduced, reduced);

    const cssW = Math.max(1, ctx.width / Math.max(ctx.dpr, 0.5));
    const cssH = Math.max(1, ctx.height / Math.max(ctx.dpr, 0.5));

    return {
      u_size: [cssW, cssH],
      u_path: pathId,
      u_gather: clamp(anim.gatherCurrent, 0, 1),
      u_arrowSize: size,
      u_seedPhase: seedPhase,
      u_color: colorVec,
      u_pointerCss: [anim.pointerX, anim.pointerY],
      u_pointerActive: interactive && !reduced ? anim.pointerActive : 0,
      u_clear: clearVec,
      u_target: targetVec,
      u_bursts: anim.burstUniform,
    };
  };

  const lowPowerCap = isMobile
    ? Math.min(count, MOBILE_COUNT_CAP)
    : Math.min(count, SOFTWARE_COUNT_CAP);

  const { ref: pointsRef, status } = usePointsCanvas<HTMLDivElement>({
    vertexShader: ARROW_FLOCK_VERTEX_SHADER,
    fragmentShader: ARROW_FLOCK_FRAGMENT_SHADER,
    count,
    lowPowerCount: lowPowerCap,
    buildAttributes: (activeCount) => buildFlockAttributes(activeCount, seed),
    geometryKey: seed,
    redrawKey,
    uniforms: sampleUniforms,
    clearColor: [0, 0, 0, 0],
    blend: "premultiplied",
    speed,
    paused,
    maxDpr: 2,
    pointer: false,
    staticTime: STATIC_FLOCK_TIME,
  });

  const [cr, cg, cb] = colorRgb;

  // Render the 1,500-arrow 2D canvas still whenever WebGL2 is unavailable or context is lost.
  useEffect(() => {
    if (status !== "fallback") return;
    const canvas = fallbackCanvasRef.current;
    if (!canvas || width <= 0 || height <= 0) return;
    drawFlockFallback(canvas, width, height, path, gather, size, seed, count, [cr, cg, cb], clearBox, targetBox);
  }, [status, width, height, path, gather, size, seed, count, cr, cg, cb, clearBox, targetBox]);

  return (
    <div
      ref={layerRef}
      data-flock-status={status}
      data-flock-renderer={status === "fallback" ? "fallback" : "webgl"}
      className="absolute inset-0"
    >
      {status === "fallback" ? (
        <canvas
          ref={fallbackCanvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 block size-full"
        />
      ) : null}
      <div ref={pointsRef} className="absolute inset-0" />
    </div>
  );
}

/* ---------------------------------------------------------------------------- ArrowFlockField */

interface LayoutSnapshot {
  width: number;
  height: number;
  clearBox: FlockBox | null;
  targetBox: FlockBox | null;
}

/**
 * Thousands of small notched arrowheads flying as one twisting ribbon flock across a hero or panel.
 *
 * Powered by a single-pass WebGL2 `gl.POINTS` shader (`use-points-canvas`) with zero per-frame
 * buffer uploads, automatic 3,500-arrow mobile / 3,000-arrow software-renderer caps, viewport-gated
 * WebGL context allocation and a 1,500-arrow 2D canvas fallback. Moving the pointer parts the stream
 * within 120 px, clicking scatters arrows for 2 seconds, `clear` protects headline text and `target`
 * lets the flock converge smoothly into a card.
 *
 * ```tsx
 * <ArrowFlockField path="wave" className="min-h-[34rem]">
 *   <h2 className="p-8 text-center text-4xl">Every voice, flying the same <em>way</em></h2>
 * </ArrowFlockField>
 * ```
 */
export function ArrowFlockField({
  count = DEFAULT_DESKTOP_COUNT,
  path = "wave",
  color,
  size = DEFAULT_ARROW_SIZE,
  gather = 1,
  speed = 1,
  target,
  clear,
  interactive = true,
  seed = 1,
  paused = false,
  children,
  className,
  ...props
}: ArrowFlockFieldProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [colorRgb, setColorRgb] = useState<Vec3>(() =>
    color && /^#[\da-f]{3,8}$/i.test(color.trim()) ? hexToRgb(color) : hexToRgb(DEFAULT_LIGHT_COLOR),
  );
  const [layout, setLayout] = useState<LayoutSnapshot>({
    width: 0,
    height: 0,
    clearBox: null,
    targetBox: null,
  });

  const safeCount = Number.isFinite(count) ? clamp(Math.round(count), 100, 20000) : DEFAULT_DESKTOP_COUNT;
  const safeSize = Number.isFinite(size) ? clamp(size, 3.5, 16) : DEFAULT_ARROW_SIZE;
  const safeGather = Number.isFinite(gather) ? clamp(gather, 0, 1) : 1;
  const safeSpeed = Number.isFinite(speed) ? clamp(speed, 0, 4) : 1;

  // Hold the WebGL2 context only while near the viewport so pages with multiple shaders never run out.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const observer = new IntersectionObserver(
      (entries) => {
        setNear(entries[entries.length - 1].isIntersecting);
      },
      { rootMargin: "160px" },
    );
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  // Resolve explicit CSS colors and theme-aware defaults without restarting the WebGL program.
  useEffect(() => {
    const syncColor = () => {
      const next = resolveArrowColorRgb(color, rootRef.current);
      setColorRgb((prev) =>
        prev[0] === next[0] && prev[1] === next[1] && prev[2] === next[2] ? prev : next,
      );
    };
    const raf = requestAnimationFrame(syncColor);
    const unobserve = observeTheme(syncColor);
    const ancestorObserver = new MutationObserver(syncColor);
    let node: HTMLElement | null = rootRef.current?.parentElement ?? null;
    while (node && node !== document.body && node !== document.documentElement) {
      ancestorObserver.observe(node, {
        attributes: true,
        attributeFilter: ["class", "data-theme"],
      });
      node = node.parentElement;
    }
    return () => {
      cancelAnimationFrame(raf);
      unobserve();
      ancestorObserver.disconnect();
    };
  }, [color]);

  // Measure container size plus optional `clear` and `target` refs outside of render.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    let frame = 0;
    let alive = true;
    let lastKey = "";
    const watched = new Set<Element>();
    const ro = new ResizeObserver(() => schedule());

    const measure = () => {
      frame = 0;
      const rect = root.getBoundingClientRect();
      const clearEl = clear?.current ?? null;
      const targetEl = target?.current ?? null;

      if (clearEl && !watched.has(clearEl)) {
        watched.add(clearEl);
        ro.observe(clearEl);
      }
      if (targetEl && !watched.has(targetEl)) {
        watched.add(targetEl);
        ro.observe(targetEl);
      }

      const next: LayoutSnapshot = {
        width: Math.max(0, Math.round(rect.width)),
        height: Math.max(0, Math.round(rect.height)),
        clearBox: measureRelativeBox(rect, clearEl),
        targetBox: measureRelativeBox(rect, targetEl),
      };
      const sig = `${next.width}x${next.height}|${boxKey(next.clearBox)}|${boxKey(next.targetBox)}`;
      if (sig === lastKey) return;
      lastKey = sig;
      setLayout(next);
    };

    function schedule() {
      if (alive && !frame) frame = requestAnimationFrame(measure);
    }

    const around = root.parentElement ?? root;
    const mutation = new MutationObserver(schedule);
    mutation.observe(around, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["class", "style", "hidden", "open"],
    });
    ro.observe(root);
    around.addEventListener("transitionend", schedule);
    around.addEventListener("animationend", schedule);
    window.addEventListener("resize", schedule);
    if (typeof document !== "undefined" && document.fonts?.ready) {
      void document.fonts.ready.then(schedule);
    }
    schedule();

    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      ro.disconnect();
      mutation.disconnect();
      around.removeEventListener("transitionend", schedule);
      around.removeEventListener("animationend", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [clear, target]);

  return (
    <div
      ref={rootRef}
      data-arrow-flock-path={path}
      className={cn("relative isolate min-h-80 w-full overflow-hidden", className)}
      {...props}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        {near ? (
          <FlockLayer
            count={safeCount}
            path={path}
            colorRgb={colorRgb}
            size={safeSize}
            gather={safeGather}
            speed={safeSpeed}
            seed={seed}
            paused={paused}
            interactive={interactive}
            clearBox={layout.clearBox}
            targetBox={layout.targetBox}
            width={layout.width}
            height={layout.height}
          />
        ) : null}
      </div>
      {children}
    </div>
  );
}
