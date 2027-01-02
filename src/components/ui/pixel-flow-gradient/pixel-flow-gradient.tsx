"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { cssColorToRgb, observeTheme } from "@/lib/color";
import {
  drawPixelFlowFallback,
  type PixelFlowClearRect,
  type PixelFlowUserDrop,
} from "@/lib/pixel-flow/field";
import {
  PIXEL_FLOW_CONSTANTS,
  PIXEL_FLOW_DEFAULT_CELL,
  PIXEL_FLOW_LOOK_ID,
  PIXEL_FLOW_MAX_COLORS,
  PIXEL_FLOW_MAX_USER_DROPS,
  resolvePixelFlowPalette,
  type PixelFlowLook,
  type ResolvedPixelFlowPalette,
} from "@/lib/pixel-flow/palettes";
import { PIXEL_FLOW_FRAGMENT_SHADER } from "@/lib/pixel-flow/shader.glsl";
import type { SpecimenPalette } from "@/lib/specimen-palettes";
import { cn } from "@/lib/utils";
import { useShaderCanvas, type UniformValue } from "@/lib/webgl/use-shader-canvas";

export type { PixelFlowLook } from "@/lib/pixel-flow/palettes";

export interface PixelFlowGradientProps extends Omit<ComponentProps<"div">, "children"> {
  /** Visual style: stepped `strata`, dotted `ember`, tiled `dune`, organic `cells`, or corner-hugging `valley`. @default "strata" */
  look?: PixelFlowLook;
  /** Custom color ramp (2 to 8 hex or CSS colors). Wins over `palette`. */
  colors?: readonly string[];
  /** Specimen palette used to derive a multi-step ramp when `colors` is omitted. */
  palette?: SpecimenPalette;
  /** Cell pitch in CSS pixels (4 to 36). Scales 20% larger on small screens. Defaults by look. */
  cell?: number;
  /** Seconds for one seamless loop. Use 20 or higher for calm page backgrounds. @default 5 */
  loop?: number;
  /** Scrub point in the loop from `0` to `1`. Omit to animate continuously. */
  progress?: number;
  /** Run seeded drop events that open, drag along the field and break into loose pixels. Disabled when `calm` is true. @default true */
  drops?: boolean;
  /** Clicking or tapping adds a drop at the pointer (up to 3 active at once). @default true */
  interactive?: boolean;
  /** Soften contrast and turn off drops for calmer use behind foreground text. @default false */
  calm?: boolean;
  /** Element ref whose box stays clear of pixels in `valley` mode so content sits on calm ground. */
  clear?: RefObject<HTMLElement | null>;
  /** Deterministic seed for the noise field, border specks and drop schedule. @default 1 */
  seed?: number;
  /** Freeze the animation on the current frame. @default false */
  paused?: boolean;
  /** Real DOM content rendered above the gradient. */
  children?: ReactNode;
}

interface StoredDrop {
  ox: number;
  oy: number;
  tx: number;
  ty: number;
  startedAt: number;
  radius: number;
  polarity: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const fract = (value: number) => value - Math.floor(value);

function isDarkInTree(element: Element | null): boolean {
  if (typeof document === "undefined") return false;
  const themed = element?.closest("[data-theme]");
  if (themed) return themed.getAttribute("data-theme") === "dark";
  const rootTheme = document.documentElement.getAttribute("data-theme");
  if (rootTheme) return rootTheme === "dark";
  return document.documentElement.classList.contains("dark");
}

function measureClearRect(
  host: HTMLElement | null,
  clearEl: HTMLElement | null,
): PixelFlowClearRect {
  if (!host || !clearEl) return [0, 0, 0, 0];
  const hostRect = host.getBoundingClientRect();
  if (hostRect.width <= 0 || hostRect.height <= 0) return [0, 0, 0, 0];
  const box = clearEl.getBoundingClientRect();
  const left = clamp((box.left - hostRect.left) / hostRect.width, 0, 1);
  const right = clamp((box.right - hostRect.left) / hostRect.width, 0, 1);
  // Flip Y to match GLSL bottom-left UV origin.
  const bottom = clamp(1 - (box.bottom - hostRect.top) / hostRect.height, 0, 1);
  const top = clamp(1 - (box.top - hostRect.top) / hostRect.height, 0, 1);
  return right > left && top > bottom ? [left, bottom, right, top] : [0, 0, 0, 0];
}

function useNearViewport() {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => setNear(entry.isIntersecting),
      { rootMargin: "120px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, near };
}

interface SurfaceProps {
  look: PixelFlowLook;
  colors: readonly string[] | undefined;
  palette: SpecimenPalette | undefined;
  cell: number;
  loop: number;
  progress: number | undefined;
  drops: boolean;
  calm: boolean;
  seed: number;
  sleep: boolean;
  themeTick: number;
  clear: RefObject<HTMLElement | null> | undefined;
  getHost: () => HTMLDivElement | null;
  getUserDrops: () => StoredDrop[];
  getClock: () => number;
  addClock: (seconds: number) => void;
}

function PixelFlowSurface({
  look,
  colors,
  palette,
  cell,
  loop,
  progress,
  drops,
  calm,
  seed,
  sleep,
  themeTick,
  clear,
  getHost,
  getUserDrops,
  getClock,
  addClock,
}: SurfaceProps) {
  const fallbackRef = useRef<HTMLCanvasElement>(null);
  const paletteCache = useRef<{ key: string; value: ResolvedPixelFlowPalette } | null>(null);
  const clearRectRef = useRef<PixelFlowClearRect>([0, 0, 0, 0]);
  const mobileScaleRef = useRef(1);
  const stepBufRef = useRef(new Float32Array(PIXEL_FLOW_MAX_COLORS * 3));
  const dropPosBufRef = useRef(new Float32Array(PIXEL_FLOW_MAX_USER_DROPS * 4));
  const dropMetaBufRef = useRef(new Float32Array(PIXEL_FLOW_MAX_USER_DROPS * 4));

  const resolve = useCallback(
    (host: HTMLElement): ResolvedPixelFlowPalette => {
      const dark = isDarkInTree(host);
      const key = `${themeTick}|${dark}|${look}|${calm}|${palette?.id ?? ""}|${colors?.join(",") ?? ""}`;
      if (paletteCache.current?.key !== key) {
        paletteCache.current = {
          key,
          value: resolvePixelFlowPalette({
            look,
            isDark: dark,
            colors,
            palette,
            calm,
            parseColor: (css) => cssColorToRgb(css, host),
          }),
        };
      }
      return paletteCache.current.value;
    },
    [themeTick, look, calm, palette, colors],
  );

  // Track responsive cell size (+20% on mobile / narrow hosts) and optional `clear` element rect.
  useEffect(() => {
    const host = getHost();
    if (!host) return;
    const coarse = window.matchMedia("(pointer: coarse)");
    const updateMetrics = () => {
      const narrow = host.clientWidth > 0 && host.clientWidth < 640;
      mobileScaleRef.current = narrow || coarse.matches ? 1.2 : 1;
      clearRectRef.current = measureClearRect(host, clear?.current ?? null);
    };
    updateMetrics();
    const ro = new ResizeObserver(updateMetrics);
    ro.observe(host);
    if (clear?.current) ro.observe(clear.current);
    coarse.addEventListener("change", updateMetrics);
    return () => {
      ro.disconnect();
      coarse.removeEventListener("change", updateMetrics);
    };
  }, [getHost, clear]);

  const { ref, status, time } = useShaderCanvas({
    fragmentShader: PIXEL_FLOW_FRAGMENT_SHADER,
    paused: sleep,
    maxDpr: 2,
    staticTime: PIXEL_FLOW_CONSTANTS.stillProgress * loop,
    uniforms: (): Record<string, UniformValue> => {
      const host = getHost();
      if (!host) return {};
      const resolved = resolve(host);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const stepsBuf = stepBufRef.current;
      stepsBuf.fill(0);
      resolved.steps.forEach((rgb, i) => {
        stepsBuf[i * 3] = rgb[0] / 255;
        stepsBuf[i * 3 + 1] = rgb[1] / 255;
        stepsBuf[i * 3 + 2] = rgb[2] / 255;
      });

      const posBuf = dropPosBufRef.current;
      const metaBuf = dropMetaBufRef.current;
      posBuf.fill(0);
      metaBuf.fill(0);
      const now = performance.now() / 1000;
      const list = getUserDrops();
      const lifeSec = PIXEL_FLOW_CONSTANTS.userDropSeconds;
      for (let i = 0; i < list.length && i < PIXEL_FLOW_MAX_USER_DROPS; i++) {
        const d = list[i];
        const age = (now - d.startedAt) / lifeSec;
        if (age >= 0 && age < 1) {
          posBuf[i * 4] = d.ox;
          posBuf[i * 4 + 1] = d.oy;
          posBuf[i * 4 + 2] = d.tx;
          posBuf[i * 4 + 3] = d.ty;
          metaBuf[i * 4] = age;
          metaBuf[i * 4 + 1] = d.radius;
          metaBuf[i * 4 + 2] = d.polarity;
          metaBuf[i * 4 + 3] = 1;
        }
      }

      if (clear?.current) {
        clearRectRef.current = measureClearRect(host, clear.current);
      }

      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const [gr, gg, gb] = resolved.ground;
      const [ar, ag, ab] = resolved.accent;

      return {
        u_look: PIXEL_FLOW_LOOK_ID[look],
        u_ground: [gr / 255, gg / 255, gb / 255],
        u_steps: stepsBuf,
        u_stepCount: resolved.steps.length,
        u_accent: [ar / 255, ag / 255, ab / 255],
        u_cell: clamp(cell * mobileScaleRef.current, 4, 44),
        u_dpr: dpr,
        u_loop: loop,
        u_progress: progress === undefined ? -1 : fract(progress),
        u_offset: reduced ? 0 : getClock(),
        u_seed: seed % 97,
        u_drops: drops && !calm ? 1 : 0,
        u_clearRect: clearRectRef.current,
        u_userPos: posBuf,
        u_userMeta: metaBuf,
      };
    },
  });

  // Preserve loop offset across offscreen unmounts so scrolling back never jumps.
  useEffect(() => {
    const clockRef = time;
    return () => {
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        addClock(clockRef.current);
      }
    };
  }, [addClock, time]);

  const isFallback = status === "fallback";

  // 2D canvas fallback renders one crisp frame using the exact TypeScript field twin.
  useEffect(() => {
    const canvas = fallbackRef.current;
    const host = getHost();
    if (!isFallback || !canvas || !host) return;
    const paint = () => {
      const resolved = resolve(host);
      const clearRect = measureClearRect(host, clear?.current ?? null);
      const now = performance.now() / 1000;
      const userDrops: PixelFlowUserDrop[] = [];
      for (const d of getUserDrops()) {
        const age = (now - d.startedAt) / PIXEL_FLOW_CONSTANTS.userDropSeconds;
        if (age >= 0 && age < 1) {
          userDrops.push({
            ox: d.ox,
            oy: d.oy,
            tx: d.tx,
            ty: d.ty,
            age,
            radius: d.radius,
            polarity: d.polarity,
          });
        }
      }
      drawPixelFlowFallback(canvas, {
        look,
        palette: resolved,
        cell: clamp(cell * mobileScaleRef.current, 4, 44),
        dpr: 1,
        phase: fract(progress ?? PIXEL_FLOW_CONSTANTS.stillProgress),
        seed: seed % 97,
        drops: drops && !calm,
        userDrops,
        clearRect,
      });
    };
    paint();
    const ro = new ResizeObserver(paint);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [isFallback, getHost, resolve, clear, getUserDrops, look, cell, progress, seed, drops, calm, themeTick]);

  return (
    <div ref={ref} aria-hidden="true" className="absolute inset-0">
      {isFallback ? <canvas ref={fallbackRef} aria-hidden="true" className="absolute inset-0 size-full" /> : null}
    </div>
  );
}

const LOOK_GROUND_CLASS: Readonly<Record<PixelFlowLook, string>> = {
  strata: "bg-[#fbf1dc] dark:bg-[#18141c]",
  ember: "bg-[#f5e356] dark:bg-[#e0c43c]",
  dune: "bg-[#f1f0e6] dark:bg-[#1e1620]",
  cells: "bg-[#e8f3ee] dark:bg-[#0d1716]",
  valley: "bg-background",
};

/**
 * A stepped pixel gradient that loops seamlessly across five distinct looks (`strata`, `ember`,
 * `dune`, `cells`, `valley`). Drops open inside the field, drag along the flow and break into
 * loose pixels; clicking injects a drop at the pointer. Decorative; real DOM content sits on top.
 */
export function PixelFlowGradient({
  look = "strata",
  colors,
  palette,
  cell,
  loop = 5,
  progress,
  drops = true,
  interactive = true,
  calm = false,
  clear,
  seed = 1,
  paused = false,
  children,
  className,
  style,
  onPointerDown,
  ...props
}: PixelFlowGradientProps) {
  const { ref, near } = useNearViewport();
  const [themeTick, setThemeTick] = useState(0);
  const clockRef = useRef(0);
  const userDropsRef = useRef<StoredDrop[]>([]);
  const dropCursorRef = useRef(0);

  const getHost = useCallback(() => ref.current, [ref]);
  const getUserDrops = useCallback(() => userDropsRef.current, []);
  const getClock = useCallback(() => clockRef.current, []);
  const addClock = useCallback((seconds: number) => {
    clockRef.current += seconds;
  }, []);

  // Re-resolve colors when either page theme or a local `[data-theme]` ancestor changes.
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

  const effectiveCell = clamp(cell ?? PIXEL_FLOW_DEFAULT_CELL[look], 4, 36);
  const effectiveLoop = Math.max(0.5, loop);
  const effectiveDrops = drops && !calm;
  const explicitGround = colors?.[0] ?? palette?.background;

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    onPointerDown?.(event);
    if (!interactive || calm) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const ox = clamp((event.clientX - rect.left) / rect.width, 0.04, 0.96);
    const oy = clamp(1 - (event.clientY - rect.top) / rect.height, 0.04, 0.96);
    // Pull toward the opposing half of the field so the drop always contrasts and drifts naturally.
    const inWarmHalf = ox * 0.75 + oy * 0.42 < 0.56;
    const polarity = inWarmHalf ? 1 : -1;
    const tx = clamp(ox + (inWarmHalf ? 0.34 : -0.34), 0.08, 0.92);
    const ty = clamp(oy + (inWarmHalf ? 0.36 : -0.28), 0.08, 0.92);
    const idx = dropCursorRef.current % PIXEL_FLOW_MAX_USER_DROPS;
    dropCursorRef.current += 1;
    userDropsRef.current[idx] = {
      ox,
      oy,
      tx,
      ty,
      startedAt: performance.now() / 1000,
      radius: look === "valley" ? 0.14 : 0.155,
      polarity,
    };
  };

  return (
    <div
      {...props}
      ref={ref}
      className={cn("relative isolate min-h-48 overflow-hidden", LOOK_GROUND_CLASS[look], className)}
      style={explicitGround ? { backgroundColor: explicitGround, ...style } : style}
      onPointerDown={handlePointerDown}
    >
      {near ? (
        <div className="pointer-events-none absolute inset-0 -z-10">
          <PixelFlowSurface
            look={look}
            colors={colors}
            palette={palette}
            cell={effectiveCell}
            loop={effectiveLoop}
            progress={progress}
            drops={effectiveDrops}
            calm={calm}
            seed={seed}
            sleep={paused || (progress !== undefined && !interactive)}
            themeTick={themeTick}
            clear={clear}
            getHost={getHost}
            getUserDrops={getUserDrops}
            getClock={getClock}
            addClock={addClock}
          />
        </div>
      ) : null}
      {children}
    </div>
  );
}
