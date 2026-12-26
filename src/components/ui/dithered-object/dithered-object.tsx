"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { cn } from "@/lib/utils";
import { cssColorToRgb, hexToRgb, observeTheme, type Vec3 } from "@/lib/color";
import { createRandom } from "@/lib/random";
import {
  buildDitheredObjectShader,
  DITHERED_OBJECT_ID,
  type DitheredObjectKind,
  type DitheredObjectPreset,
} from "@/lib/dither-object/shader.glsl";
import {
  defaultObjectPitch,
  drawDitheredObjectFallback,
  type DitheredSdfFn,
  type DitheredSdfState,
} from "@/lib/dither-object/fallback";
import {
  mountDitheredWebGL,
  type DitheredFrameSnapshot,
  type DitheredWebGLController,
} from "@/lib/dither-object/webgl";

export type { DitheredObjectKind, DitheredObjectPreset, DitheredSdfFn, DitheredSdfState };

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const AUTO_TURN_RAD_PER_SEC = (Math.PI * 2) / 20; // One full turn every 20 seconds.
const RESUME_DELAY_MS = 3000;
const STATIC_SPIN = 1.2;
const DEFAULT_BACKGROUND = "#161b1a";
const DEFAULT_INKS: readonly string[] = ["#ede8d6"];

const DEFAULT_LABELS: Record<DitheredObjectKind, string> = {
  bearing: "Dithered 3D ball bearing",
  gear: "Dithered 3D meshing gear pair",
  valve: "Dithered 3D handwheel valve",
  coil: "Dithered 3D helical induction coil",
  bulb: "Dithered 3D incandescent bulb",
  custom: "Dithered 3D mechanical part",
};

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const normalizeDeg = (deg: number) => {
  const m = deg % 360;
  return Math.round((m < 0 ? m + 360 : m) * 10) / 10;
};

function resolveColor(color: string, fallbackHex: string, element: Element | null): Vec3 {
  const trimmed = color.trim();
  if (/^#[\da-f]{3,8}$/i.test(trimmed)) return hexToRgb(trimmed);
  if (element && typeof document !== "undefined") return cssColorToRgb(trimmed, element);
  return hexToRgb(fallbackHex);
}

function useNearViewport(ref: RefObject<HTMLElement | null>): boolean {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const last = entries[entries.length - 1];
        if (last) setNear(last.isIntersecting);
      },
      { rootMargin: "160px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return near;
}

/* ---------------------------------------------------------------------------- Props interfaces */

export interface DitheredObjectProps extends Omit<ComponentProps<"div">, "children"> {
  /** Which 3D machine part to ray-march, or a custom TypeScript SDF function. @default "bearing" */
  object?: DitheredObjectKind | DitheredSdfFn;
  /** Optional GLSL ES 3.00 snippet defining `vec2 mapCustom(vec3 p, float t, float explode, float wear)` when `object="custom"`. */
  customGlsl?: string;
  /** Optional TypeScript twin SDF used for the no-WebGL fallback (or when `object="custom"` has no `customGlsl`). */
  customSdf?: DitheredSdfFn;
  /** One to three ink colors (hex or CSS color). One ink renders mono; two or three inks map parts to separate print inks. @default ["#ede8d6"] */
  inks?: readonly string[];
  /** Background color behind the dot grid (hex or CSS color). @default "#161b1a" */
  background?: string;
  /** Fixed dot grid pitch in CSS pixels (2 to 12). Defaults to 4 on pointer devices and 3 on touch screens. */
  cell?: number;
  /** Rotation speed multiplier where 1 equals one full turn every 20 seconds. @default 1 */
  speed?: number;
  /** Controlled yaw angle in degrees. */
  angle?: number;
  /** Initial yaw angle in degrees when uncontrolled. @default 20 */
  defaultAngle?: number;
  /** Called when the user rotates the object by dragging or pressing arrow keys. */
  onAngleChange?: (angle: number) => void;
  /** Pulls the object's parts apart along its main axis, from 0 (assembled) to 1 (exploded). @default 0 */
  explode?: number;
  /** Fault and wear intensity from 0 to 1, darkening and stuttering a single part (such as one bearing ball). @default 0 */
  wear?: number;
  /** Enable horizontal drag with momentum, 15-degree arrow-key steps, and subtle pointer-reactive lighting. @default true */
  interactive?: boolean;
  /** Deterministic seed for subtle fault stutter timing. @default 1 */
  seed?: number;
  /** Freeze automatic rotation; dragging and keyboard controls remain active. @default false */
  paused?: boolean;
  /** Accessible label describing the object for assistive technology. */
  label?: string;
}

/** One overlapping tactile sample card displayed behind the main card in `DitheredCollage`. */
export interface DitheredCollageSample {
  /** Stable unique identifier for the sample tile. */
  id: string;
  /** Visual style of the sample tile. */
  kind: "wave" | "block" | "numeral" | "spectrum" | "custom";
  /** Optional text or custom content inside the tile (such as a cropped giant numeral). */
  content?: ReactNode;
  /** Optional background color for the tile. */
  color?: string;
  /** Optional foreground accent or ink color for patterns and numerals. */
  ink?: string;
  /** Parallax multiplier relative to pointer movement (default varies per slot). */
  depth?: number;
  /** Positioning and sizing classes applied to the sample tile. */
  className?: string;
}

/** One line of monospace machine telemetry in the `DitheredCollage` log sheet. */
export interface DitheredCollageLogEntry {
  /** Timestamp text, e.g. `"03:40"`. */
  time: string;
  /** Unit identifier, e.g. `"press-04"`. */
  unit: string;
  /** Short machine status note, e.g. `"bearing wear"` or `"nominal"`. */
  message: string;
  /** Optional emphasis flag for fault lines. */
  highlight?: boolean;
}

export interface DitheredCollageProps extends Omit<ComponentProps<"section">, "title"> {
  /** Primary headline rendered at the top of the dark centerpiece card. */
  title: ReactNode;
  /** Short description displayed below the title inside the centerpiece card. */
  description?: ReactNode;
  /** Optional custom sample cards layered behind the centerpiece card. */
  samples?: readonly DitheredCollageSample[];
  /** Monospace log entries added one line every 2 seconds in the lower-left sample sheet. */
  log?: readonly (DitheredCollageLogEntry | string)[];
  /** Props forwarded to the centerpiece `DitheredObject`. */
  object?: DitheredObjectProps;
  /** Small uppercase mono status caption along the lower-left edge of the centerpiece card. @default "MONITORING SINCE 00:00" */
  statusLabel?: string;
  /** Optional brand mark or wordmark rendered at the lower-right corner of the centerpiece card. */
  brand?: ReactNode;
  /** Pause the 3D object rotation, parallax motion, and 2-second log feed. @default false */
  paused?: boolean;
  /** Deterministic seed for the ASCII character paper ground. @default 1 */
  seed?: number;
}

/* ---------------------------------------------------------------------------- Stage component */

interface MotionState {
  yaw: number;
  targetYaw: number | null;
  pitchOffset: number;
  velYaw: number;
  spin: number;
  dragging: boolean;
  resumeAutoAt: number;
  lightX: number;
  lightY: number;
  lightTargetX: number;
  lightTargetY: number;
  bgRgb: Vec3;
  inkRgbs: Vec3[];
}

interface StageConfig {
  objectKind: DitheredObjectKind;
  customGlsl: string | undefined;
  customSdf: DitheredSdfFn | undefined;
  cell: number | undefined;
  speed: number;
  explode: number;
  wear: number;
  seed: number;
  paused: boolean;
  controlled: boolean;
  interactive: boolean;
}

interface WebGLStageProps {
  /** Fragment shader source compiled for this stage. */
  fragmentShader: string;
  /** Advances kinematic state by `dt` seconds and returns uniforms to draw. */
  onStep: (dt: number, now: number, reducedMotion: boolean, coarsePointer: boolean) => DitheredFrameSnapshot;
  /** Registers imperative `wake` and `redraw` handlers with the parent component. */
  onRegister: (controller: Pick<DitheredWebGLController, "wake" | "redraw">) => void;
  /** Called if WebGL2 is unavailable, software-rendered, or fails to compile. */
  onFallback: () => void;
}

const NOOP_CONTROLLER: Pick<DitheredWebGLController, "wake" | "redraw"> = { wake: () => {}, redraw: () => {} };

/**
 * Holds the WebGL2 context. Mounted only while the host is within 160 px of the viewport so
 * leaving the viewport releases the GPU context immediately (matching `LightSceneGradient`).
 */
function DitheredWebGLStage({ fragmentShader, onStep, onRegister, onFallback }: WebGLStageProps) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const ctrl = mountDitheredWebGL({ host, fragmentShader, onStep, onFallback });
    onRegister({ wake: ctrl.wake, redraw: ctrl.redraw });
    return () => {
      onRegister(NOOP_CONTROLLER);
      ctrl.dispose();
    };
  }, [fragmentShader, onStep, onRegister, onFallback]);

  return <div ref={hostRef} aria-hidden="true" className="pointer-events-none absolute inset-0" />;
}

/* ------------------------------------------------------------------------------- DitheredObject */

/**
 * A ray-marched 3D machine part rendered purely as separate small square dots with clean gaps on a
 * fixed Bayer-dithered screen grid. Supports five built-in parts (`bearing` with kinematically
 * accurate rolling balls, `gear` pair, `valve`, `coil`, `bulb`) plus `custom` GLSL or TypeScript
 * distance functions, mono and three-ink prints, axial `explode`, mechanical `wear`, momentum drag
 * returning to a slow 20-second turn after 3 seconds, and 15-degree keyboard steps.
 *
 * ```tsx
 * <DitheredObject object="bearing" className="max-w-sm rounded-xl" />
 * ```
 */
export function DitheredObject({
  object = "bearing",
  customGlsl,
  customSdf,
  inks = DEFAULT_INKS,
  background = DEFAULT_BACKGROUND,
  cell,
  speed = 1,
  angle,
  defaultAngle = 20,
  onAngleChange,
  explode = 0,
  wear = 0,
  interactive = true,
  seed = 1,
  paused = false,
  label,
  className,
  style,
  ...props
}: DitheredObjectProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const fallbackCanvasRef = useRef<HTMLCanvasElement>(null);
  const near = useNearViewport(rootRef);

  const isCustomFn = typeof object === "function";
  const objectKind: DitheredObjectKind = isCustomFn ? "custom" : object;
  const resolvedCustomSdf: DitheredSdfFn | undefined = isCustomFn ? object : customSdf;
  const forceFallback = isCustomFn || (objectKind === "custom" && Boolean(resolvedCustomSdf) && !customGlsl?.trim());

  const [webglFailed, setWebglFailed] = useState(false);
  const showFallback = forceFallback || webglFailed;

  const controlled = angle !== undefined;
  const [ariaAngle, setAriaAngle] = useState(() => normalizeDeg(angle ?? defaultAngle));
  const displayedAngle = controlled ? normalizeDeg(angle) : ariaAngle;

  const clampedExplode = clamp(explode, 0, 1);
  const clampedWear = clamp(wear, 0, 1);
  const inksKey = inks.slice(0, 3).join("|");

  const fragmentShader = useMemo(
    () => (objectKind === "custom" && customGlsl?.trim() ? buildDitheredObjectShader(customGlsl) : buildDitheredObjectShader()),
    [objectKind, customGlsl],
  );

  const motionRef = useRef<MotionState>({
    yaw: (angle ?? defaultAngle) * DEG_TO_RAD,
    targetYaw: null,
    pitchOffset: 0,
    velYaw: 0,
    spin: STATIC_SPIN,
    dragging: false,
    resumeAutoAt: -10000,
    lightX: 0,
    lightY: 0,
    lightTargetX: 0,
    lightTargetY: 0,
    bgRgb: hexToRgb(DEFAULT_BACKGROUND),
    inkRgbs: [hexToRgb(DEFAULT_INKS[0])],
  });

  const configRef = useRef<StageConfig>({
    objectKind,
    customGlsl,
    customSdf: resolvedCustomSdf,
    cell,
    speed,
    explode: clampedExplode,
    wear: clampedWear,
    seed,
    paused,
    controlled,
    interactive,
  });

  const controllerRef = useRef<Pick<DitheredWebGLController, "wake" | "redraw">>(NOOP_CONTROLLER);
  const fallbackRedrawRef = useRef<() => void>(() => {});

  const handleFallback = useCallback(() => {
    setWebglFailed(true);
  }, []);

  const handleRegister = useCallback((controller: Pick<DitheredWebGLController, "wake" | "redraw">) => {
    controllerRef.current = controller;
  }, []);

  const stepFrame = useCallback(
    (dt: number, now: number, reducedMotion: boolean, coarsePointer: boolean): DitheredFrameSnapshot => {
      const m = motionRef.current;
      const cfg = configRef.current;

      if (dt > 0 && !reducedMotion) {
        const lightEase = 1 - Math.exp(-dt * 7);
        m.lightX += (m.lightTargetX - m.lightX) * lightEase;
        m.lightY += (m.lightTargetY - m.lightY) * lightEase;
        if (Math.abs(m.lightTargetX - m.lightX) < 0.002) m.lightX = m.lightTargetX;
        if (Math.abs(m.lightTargetY - m.lightY) < 0.002) m.lightY = m.lightTargetY;

        if (m.targetYaw !== null) {
          const stepEase = 1 - Math.exp(-dt * 14);
          m.yaw += (m.targetYaw - m.yaw) * stepEase;
          if (Math.abs(m.targetYaw - m.yaw) < 0.002) {
            m.yaw = m.targetYaw;
            m.targetYaw = null;
          }
        } else if (!m.dragging) {
          if (Math.abs(m.velYaw) > 0.002) {
            m.yaw += m.velYaw * dt;
            m.velYaw *= Math.exp(-dt * 3.4);
          } else {
            m.velYaw = 0;
          }

          if (!cfg.paused && Math.abs(cfg.speed) > 0.0001) {
            if (!cfg.controlled) {
              const sinceResume = (now - m.resumeAutoAt) / 1000;
              if (sinceResume > 0) {
                const ramp = clamp(sinceResume / 0.8, 0, 1);
                const smoothRamp = ramp * ramp * (3 - 2 * ramp);
                m.yaw += AUTO_TURN_RAD_PER_SEC * cfg.speed * smoothRamp * dt;
              }
            }
            m.spin += dt * cfg.speed;
          }
        }
      }

      const lightMoving = Math.abs(m.lightTargetX - m.lightX) > 0.003 || Math.abs(m.lightTargetY - m.lightY) > 0.003;
      const keyAnimating = m.targetYaw !== null && Math.abs(m.targetYaw - m.yaw) > 0.002;
      const coasting = Math.abs(m.velYaw) > 0.002;
      const autoActive = !reducedMotion && !cfg.paused && Math.abs(cfg.speed) > 0.0001;
      const waitingResume = autoActive && !cfg.controlled && now < m.resumeAutoAt;
      const active = !reducedMotion && (m.dragging || coasting || keyAnimating || lightMoving || autoActive || waitingResume);

      const inkCount = Math.max(1, Math.min(3, m.inkRgbs.length));
      const ink0 = m.inkRgbs[0] ?? ([237, 232, 214] as Vec3);
      const ink1 = m.inkRgbs[1] ?? ink0;
      const ink2 = m.inkRgbs[2] ?? ink1;

      return {
        objectId: DITHERED_OBJECT_ID[cfg.objectKind],
        yaw: m.yaw,
        pitch: clamp(defaultObjectPitch(cfg.objectKind) + m.pitchOffset, 0.08, 1.32),
        spin: reducedMotion ? STATIC_SPIN : m.spin,
        explode: cfg.explode,
        wear: cfg.wear,
        cell: clamp(cfg.cell ?? (coarsePointer ? 3 : 4), 2, 12),
        seed: cfg.seed,
        lightX: m.lightX,
        lightY: m.lightY,
        bgRgb: m.bgRgb,
        inkCount,
        ink0,
        ink1,
        ink2,
        active,
      };
    },
    [],
  );

  useEffect(() => {
    configRef.current = {
      objectKind,
      customGlsl,
      customSdf: resolvedCustomSdf,
      cell,
      speed,
      explode: clampedExplode,
      wear: clampedWear,
      seed,
      paused,
      controlled,
      interactive,
    };
    if (angle !== undefined) {
      motionRef.current.yaw = angle * DEG_TO_RAD;
      motionRef.current.targetYaw = null;
      motionRef.current.velYaw = 0;
    }
    controllerRef.current.redraw();
    fallbackRedrawRef.current();
  }, [objectKind, customGlsl, resolvedCustomSdf, cell, speed, angle, clampedExplode, clampedWear, seed, paused, controlled, interactive]);

  useEffect(() => {
    const syncColors = () => {
      const host = rootRef.current;
      const list = inksKey ? inksKey.split("|") : [...DEFAULT_INKS];
      motionRef.current.bgRgb = resolveColor(background, DEFAULT_BACKGROUND, host);
      motionRef.current.inkRgbs = list.map((ink, idx) =>
        resolveColor(ink, idx === 0 ? DEFAULT_INKS[0] : "#6491a6", host),
      );
      controllerRef.current.redraw();
      fallbackRedrawRef.current();
    };
    syncColors();
    return observeTheme(syncColors);
  }, [background, inksKey]);

  // TypeScript 2D canvas fallback with rAF-coalesced repainting so drags stay responsive.
  useEffect(() => {
    if (!showFallback) return;
    const host = rootRef.current;
    const canvas = fallbackCanvasRef.current;
    if (!host || !canvas) return;

    const coarse = window.matchMedia("(pointer: coarse)");
    let pendingRaf = 0;

    const paint = () => {
      pendingRaf = 0;
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (w <= 0 || h <= 0) return;
      const m = motionRef.current;
      const cfg = configRef.current;
      const effectiveCell = clamp(cfg.cell ?? (coarse.matches ? 3 : 4), 2, 12);
      const pitch = clamp(defaultObjectPitch(cfg.objectKind) + m.pitchOffset, 0.08, 1.32);

      drawDitheredObjectFallback(canvas, w, h, effectiveCell, {
        object: cfg.objectKind,
        customSdf: cfg.customSdf,
        yaw: m.yaw,
        pitch,
        spin: m.spin,
        explode: cfg.explode,
        wear: cfg.wear,
        seed: cfg.seed,
        lightOffsetX: m.lightX,
        lightOffsetY: m.lightY,
        background: m.bgRgb,
        inks: m.inkRgbs,
      });
    };

    const schedulePaint = () => {
      if (!pendingRaf) pendingRaf = requestAnimationFrame(paint);
    };

    fallbackRedrawRef.current = schedulePaint;
    schedulePaint();
    const ro = new ResizeObserver(schedulePaint);
    ro.observe(host);

    return () => {
      if (pendingRaf) cancelAnimationFrame(pendingRaf);
      fallbackRedrawRef.current = () => {};
      ro.disconnect();
    };
  }, [showFallback]);

  const dragRef = useRef<{
    pointerId: number | null;
    mode: "idle" | "pending" | "dragging";
    pointerType: string;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    lastTime: number;
    accumYaw: number;
  }>({
    pointerId: null,
    mode: "idle",
    pointerType: "",
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
    accumYaw: 0,
  });

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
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
      accumYaw: motionRef.current.yaw,
    };
    if (!isTouch) {
      motionRef.current.dragging = true;
      motionRef.current.targetYaw = null;
      motionRef.current.velYaw = 0;
      event.currentTarget.setPointerCapture(event.pointerId);
      controllerRef.current.wake();
    }
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    const host = rootRef.current;
    if (!host) return;
    const rect = host.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const drag = dragRef.current;

    if (drag.mode === "idle" && event.pointerType !== "touch") {
      motionRef.current.lightTargetX = clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
      motionRef.current.lightTargetY = clamp(1 - ((event.clientY - rect.top) / rect.height) * 2, -1, 1);
      controllerRef.current.wake();
      return;
    }

    if (drag.pointerId !== event.pointerId) return;

    // On touch, yield to native vertical page scrolling when vertical movement leads.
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
        motionRef.current.targetYaw = null;
        motionRef.current.velYaw = 0;
        drag.lastX = event.clientX;
        drag.lastY = event.clientY;
        drag.lastTime = performance.now();
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Pointer capture may not be allowed after gesture recognition on some mobile browsers.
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

    const deltaYaw = (dx / Math.max(rect.width, 160)) * Math.PI * 1.8;
    drag.accumYaw += deltaYaw;

    if (drag.pointerType !== "touch") {
      const deltaPitch = (dy / Math.max(rect.height, 160)) * 1.15;
      motionRef.current.pitchOffset = clamp(motionRef.current.pitchOffset + deltaPitch, -0.36, 0.42);
    }

    if (controlled) {
      onAngleChange?.(normalizeDeg(drag.accumYaw * RAD_TO_DEG));
    } else {
      motionRef.current.yaw = drag.accumYaw;
      const instVel = clamp(deltaYaw / dt, -12, 12);
      motionRef.current.velYaw = motionRef.current.velYaw * 0.45 + instVel * 0.55;
      controllerRef.current.redraw();
      if (showFallback) fallbackRedrawRef.current();
    }
  };

  const finishDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (drag.pointerId !== event.pointerId) return;
    const wasDragging = drag.mode === "dragging";
    drag.mode = "idle";
    drag.pointerId = null;

    if (!wasDragging) return;
    motionRef.current.dragging = false;
    motionRef.current.resumeAutoAt = performance.now() + RESUME_DELAY_MS;
    if (!controlled) {
      const deg = normalizeDeg(motionRef.current.yaw * RAD_TO_DEG);
      setAriaAngle(deg);
      onAngleChange?.(deg);
    }
    controllerRef.current.wake();
    if (showFallback) fallbackRedrawRef.current();
  };

  const onPointerLeave = () => {
    motionRef.current.lightTargetX = 0;
    motionRef.current.lightTargetY = 0;
    controllerRef.current.wake();
  };

  const stepAngle = (deltaDeg: number, absoluteDeg?: number) => {
    const m = motionRef.current;
    const baseRad = m.targetYaw ?? m.yaw;
    const nextRad = absoluteDeg !== undefined ? absoluteDeg * DEG_TO_RAD : baseRad + deltaDeg * DEG_TO_RAD;
    const nextDeg = normalizeDeg(nextRad * RAD_TO_DEG);

    m.velYaw = 0;
    m.resumeAutoAt = performance.now() + RESUME_DELAY_MS;

    if (controlled) {
      onAngleChange?.(nextDeg);
      return;
    }

    const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || showFallback) {
      m.yaw = nextRad;
      m.targetYaw = null;
    } else {
      m.targetYaw = nextRad;
    }

    setAriaAngle(nextDeg);
    onAngleChange?.(nextDeg);
    controllerRef.current.redraw();
    if (showFallback) fallbackRedrawRef.current();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!interactive) return;
    if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      event.preventDefault();
      stepAngle(15);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      event.preventDefault();
      stepAngle(-15);
    } else if (event.key === "PageUp") {
      event.preventDefault();
      stepAngle(45);
    } else if (event.key === "PageDown") {
      event.preventDefault();
      stepAngle(-45);
    } else if (event.key === "Home") {
      event.preventDefault();
      stepAngle(0, defaultAngle);
    } else if (event.key === "End") {
      event.preventDefault();
      stepAngle(0, defaultAngle + 180);
    }
  };

  const resolvedLabel = label ?? DEFAULT_LABELS[objectKind];
  const containerStyle: CSSProperties = { backgroundColor: background, ...style };

  return (
    <div
      ref={rootRef}
      role={interactive ? "slider" : "img"}
      tabIndex={interactive ? 0 : undefined}
      aria-label={resolvedLabel}
      aria-valuemin={interactive ? 0 : undefined}
      aria-valuemax={interactive ? 360 : undefined}
      aria-valuenow={interactive ? Math.round(displayedAngle) : undefined}
      aria-valuetext={interactive ? `${Math.round(displayedAngle)} degrees` : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onPointerLeave={onPointerLeave}
      onKeyDown={onKeyDown}
      data-dithered-object={objectKind}
      className={cn(
        "relative isolate aspect-square min-h-48 w-full min-w-0 select-none overflow-hidden",
        interactive &&
          "cursor-grab touch-pan-y active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        className,
      )}
      style={containerStyle}
      {...props}
    >
      {showFallback ? (
        <canvas
          ref={fallbackCanvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 size-full [image-rendering:pixelated]"
        />
      ) : near ? (
        <DitheredWebGLStage
          fragmentShader={fragmentShader}
          onStep={stepFrame}
          onRegister={handleRegister}
          onFallback={handleFallback}
        />
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------------------ DitheredCollage */

const DEFAULT_LOG_ENTRIES: readonly DitheredCollageLogEntry[] = [
  { time: "02:10", unit: "press-04", message: "nominal" },
  { time: "02:25", unit: "press-04", message: "nominal" },
  { time: "02:40", unit: "press-04", message: "nominal" },
  { time: "02:55", unit: "fan-11", message: "nominal" },
  { time: "03:10", unit: "press-04", message: "drift +0.3 dB" },
  { time: "03:25", unit: "press-04", message: "watching" },
  { time: "03:40", unit: "press-04", message: "bearing wear", highlight: true },
  { time: "03:41", unit: "alert", message: "queued shift B", highlight: true },
  { time: "03:42", unit: "press-04", message: "watching" },
  { time: "03:55", unit: "press-04", message: "watching" },
  { time: "04:10", unit: "fan-11", message: "nominal" },
  { time: "04:25", unit: "pump-07", message: "nominal" },
  { time: "04:40", unit: "press-04", message: "bearing wear", highlight: true },
  { time: "04:55", unit: "mill-09", message: "nominal" },
];

const DEFAULT_SAMPLES: readonly DitheredCollageSample[] = [
  {
    id: "numeral",
    kind: "numeral",
    content: "04",
    color: "#5f889b",
    ink: "#eae5d6",
    depth: 1.25,
    className: "right-2 top-0 h-44 w-28 sm:right-4 sm:h-60 sm:w-44",
  },
  {
    id: "wave",
    kind: "wave",
    color: "#5f889b",
    ink: "#d7e5ea",
    depth: 0.95,
    className: "left-0 top-24 h-28 w-24 sm:top-32 sm:h-40 sm:w-44",
  },
  {
    id: "block",
    kind: "block",
    color: "#dfb946",
    depth: 0.65,
    className: "left-0 top-56 h-24 w-24 sm:top-80 sm:h-28 sm:w-44",
  },
  {
    id: "spectrum",
    kind: "spectrum",
    color: "#1f302c",
    ink: "#a7c3bd",
    depth: 1.15,
    className: "bottom-3 right-2 h-24 w-36 sm:bottom-5 sm:right-5 sm:h-36 sm:w-64",
  },
];

const ASCII_CHARS = [".", ":", "-", "=", "+"];

function buildAsciiGroundRows(seed: number, rowCount: number, colCount: number): string[] {
  const rng = createRandom(seed);
  const phaseA = rng.range(0, Math.PI * 2);
  const phaseB = rng.range(0, Math.PI * 2);
  const rows: string[] = [];
  for (let r = 0; r < rowCount; r++) {
    let line = "";
    for (let c = 0; c < colCount; c++) {
      const wave =
        0.48 +
        0.28 * Math.sin(c * 0.11 + r * 0.22 + phaseA) +
        0.24 * Math.cos(c * 0.07 - r * 0.16 + phaseB);
      const idx = clamp(Math.floor(wave * ASCII_CHARS.length), 0, ASCII_CHARS.length - 1);
      line += ASCII_CHARS[idx];
    }
    rows.push(line);
  }
  return rows;
}

interface PatternDot {
  x: number;
  y: number;
  o: number;
}

const WAVE_DOTS: readonly PatternDot[] = (() => {
  const dots: PatternDot[] = [];
  for (let y = 4; y < 120; y += 6) {
    for (let x = 4; x < 140; x += 6) {
      const dist = Math.hypot(x - 36, y - 94);
      const ring = 0.5 + 0.5 * Math.sin(dist * 0.24);
      const o = Math.round((0.18 + ring * 0.65) * 100) / 100;
      dots.push({ x, y, o });
    }
  }
  return dots;
})();

const SPECTRUM_DOTS: readonly PatternDot[] = (() => {
  const dots: PatternDot[] = [];
  for (let row = 0; row < 18; row++) {
    const y = 4 + row * 6;
    for (let col = 0; col < 34; col++) {
      const x = 4 + col * 6;
      const band1 = Math.abs(row - (5 + 1.6 * Math.sin(col * 0.32)));
      const band2 = Math.abs(row - (12 + 1.4 * Math.cos(col * 0.26 + 1.1)));
      const strength = Math.max(Math.max(0, 1 - band1 * 0.42), Math.max(0, 1 - band2 * 0.42));
      const base = ((row + col) & 1) === 0 ? 0.22 : 0.1;
      const o = Math.round(clamp(base + strength * 0.72, 0.1, 0.94) * 100) / 100;
      dots.push({ x, y, o });
    }
  }
  return dots;
})();

function WavePatternSvg({ ink }: { ink: string }) {
  return (
    <svg viewBox="0 0 140 120" className="size-full" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {WAVE_DOTS.map((d, idx) => (
        <rect key={idx} x={d.x} y={d.y} width={3.6} height={3.6} fill={ink} fillOpacity={d.o} />
      ))}
    </svg>
  );
}

function SpectrumPatternSvg({ ink }: { ink: string }) {
  return (
    <svg viewBox="0 0 208 112" className="size-full" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {SPECTRUM_DOTS.map((d, idx) => (
        <rect key={idx} x={d.x} y={d.y} width={3.5} height={3.5} fill={ink} fillOpacity={d.o} />
      ))}
    </svg>
  );
}

function normalizeLogEntries(input: readonly (DitheredCollageLogEntry | string)[] | undefined): DitheredCollageLogEntry[] {
  if (!input || input.length === 0) return [...DEFAULT_LOG_ENTRIES];
  return input.map((entry, idx) => {
    if (typeof entry !== "string") return entry;
    const parts = entry.trim().split(/\s+/);
    if (parts.length >= 3) {
      return { time: parts[0], unit: parts[1], message: parts.slice(2).join(" ") };
    }
    return { time: `00:${String(idx * 5).padStart(2, "0")}`, unit: "unit-01", message: entry };
  });
}

/**
 * Editorial collage framing a dark `DitheredObject` centerpiece card over overlapping tactile
 * samples: an ASCII character-row paper ground, concentric wave dots, a flat color block, a
 * cropped giant numeral, an acoustic strip, and a monospace log that adds a new line every 2 s.
 * Samples glide at distinct depths with the pointer without blocking touch scroll.
 *
 * ```tsx
 * <DitheredCollage
 *   title="Listen while it still whispers."
 *   description="Continuous acoustic tracking flags bearing wear days before downtime."
 * />
 * ```
 */
export function DitheredCollage({
  title,
  description,
  samples,
  log,
  object,
  statusLabel = "MONITORING SINCE 00:00",
  brand,
  paused = false,
  seed = 1,
  className,
  ...props
}: DitheredCollageProps) {
  const rootRef = useRef<HTMLElement>(null);
  const sampleElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const logSheetRef = useRef<HTMLDivElement>(null);

  const sampleList = samples ?? DEFAULT_SAMPLES;
  const entries = useMemo(() => normalizeLogEntries(log), [log]);
  const asciiRows = useMemo(() => buildAsciiGroundRows(seed, 38, 72), [seed]);

  const visibleWindow = 9;
  const [logStep, setLogStep] = useState(0);

  useEffect(() => {
    if (paused || entries.length <= 1) return;
    const host = rootRef.current;
    if (!host) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let inView = true;
    let timer = 0;

    const sync = () => {
      if (timer) window.clearInterval(timer);
      timer = 0;
      if (inView && !document.hidden && !reducedMotion.matches) {
        timer = window.setInterval(() => {
          setLogStep((prev) => (prev + 1) % entries.length);
        }, 2000);
      }
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        inView = entry?.isIntersecting ?? true;
        sync();
      },
      { rootMargin: "80px" },
    );
    observer.observe(host);
    document.addEventListener("visibilitychange", sync);
    reducedMotion.addEventListener("change", sync);
    sync();

    return () => {
      if (timer) window.clearInterval(timer);
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      reducedMotion.removeEventListener("change", sync);
    };
  }, [paused, entries.length]);

  const parallaxRef = useRef<{
    x: number;
    y: number;
    tx: number;
    ty: number;
    wake: () => void;
  }>({ x: 0, y: 0, tx: 0, ty: 0, wake: () => {} });

  useEffect(() => {
    const host = rootRef.current;
    if (!host) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const coarse = window.matchMedia("(pointer: coarse)");

    let raf = 0;
    let last = 0;
    let disposed = false;

    const applyTransforms = (px: number, py: number) => {
      for (const sample of sampleList) {
        const el = sampleElsRef.current.get(sample.id);
        if (!el) continue;
        const depth = sample.depth ?? 1;
        const sx = Math.round(px * 12 * depth * 100) / 100;
        const sy = Math.round(py * 10 * depth * 100) / 100;
        el.style.transform = `translate3d(${sx}px, ${sy}px, 0)`;
      }
      const logEl = logSheetRef.current;
      if (logEl) {
        const lx = Math.round(px * 9 * 100) / 100;
        const ly = Math.round(py * 8 * 100) / 100;
        logEl.style.transform = `translate3d(${lx}px, ${ly}px, 0)`;
      }
    };

    const tick = (now: number) => {
      raf = 0;
      if (disposed || paused || reducedMotion.matches || coarse.matches || document.hidden) {
        last = 0;
        return;
      }
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      const p = parallaxRef.current;
      const ease = 1 - Math.exp(-dt * 6);
      p.x += (p.tx - p.x) * ease;
      p.y += (p.ty - p.y) * ease;

      if (Math.abs(p.tx - p.x) < 0.002 && Math.abs(p.ty - p.y) < 0.002) {
        p.x = p.tx;
        p.y = p.ty;
        applyTransforms(p.x, p.y);
        last = 0;
        return;
      }

      applyTransforms(p.x, p.y);
      raf = requestAnimationFrame(tick);
    };

    const wake = () => {
      if (disposed || paused || reducedMotion.matches || coarse.matches || document.hidden) return;
      if (!raf) raf = requestAnimationFrame(tick);
    };

    const parallax = parallaxRef.current;
    parallax.wake = wake;
    const onMotionChange = () => {
      if (reducedMotion.matches) {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        applyTransforms(0, 0);
      }
    };
    reducedMotion.addEventListener("change", onMotionChange);

    return () => {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      parallax.wake = () => {};
      reducedMotion.removeEventListener("change", onMotionChange);
    };
  }, [paused, sampleList]);

  const onCollagePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType === "touch") return;
    const host = rootRef.current;
    if (!host) return;
    const rect = host.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    parallaxRef.current.tx = clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
    parallaxRef.current.ty = clamp(((event.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
    parallaxRef.current.wake();
  };

  const onCollagePointerLeave = () => {
    parallaxRef.current.tx = 0;
    parallaxRef.current.ty = 0;
    parallaxRef.current.wake();
  };

  const visibleLogs = useMemo(() => {
    const count = Math.min(visibleWindow, entries.length);
    const out: DitheredCollageLogEntry[] = [];
    for (let i = 0; i < count; i++) {
      out.push(entries[(logStep + i) % entries.length]);
    }
    return out;
  }, [entries, logStep]);

  const objectProps: DitheredObjectProps = {
    object: "bearing",
    inks: DEFAULT_INKS,
    background: DEFAULT_BACKGROUND,
    wear: 0.55,
    paused,
    ...object,
  };

  return (
    <section
      ref={rootRef}
      onPointerMove={onCollagePointerMove}
      onPointerLeave={onCollagePointerLeave}
      className={cn(
        "relative isolate w-full min-w-0 overflow-hidden rounded-2xl border border-border bg-[#ece7d8] px-4 py-8 text-[#181e1c] sm:px-10 sm:pt-12 sm:pb-24 dark:bg-[#1e2220] dark:text-[#ece8dc]",
        className,
      )}
      {...props}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-20 select-none overflow-hidden font-mono text-[10px] leading-[1.35] tracking-[0.18em] text-[#9b9682]/55 dark:text-[#66706b]/45"
      >
        {asciiRows.map((row, idx) => (
          <div key={idx} className="whitespace-nowrap">
            {row}
          </div>
        ))}
      </div>

      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        {sampleList.map((sample) => (
          <div
            key={sample.id}
            ref={(node) => {
              if (node) sampleElsRef.current.set(sample.id, node);
              else sampleElsRef.current.delete(sample.id);
            }}
            className={cn("absolute overflow-hidden will-change-transform", sample.className)}
            style={sample.color ? { backgroundColor: sample.color } : undefined}
          >
            {sample.kind === "wave" ? (
              <WavePatternSvg ink={sample.ink ?? "#dce9ed"} />
            ) : sample.kind === "spectrum" ? (
              <SpectrumPatternSvg ink={sample.ink ?? "#a7c3bd"} />
            ) : sample.kind === "numeral" ? (
              <span
                className="block select-none pl-2 pt-1 font-sans text-[5.5rem] leading-[0.82] font-semibold tracking-[-0.06em] sm:text-[8rem]"
                style={{ color: sample.ink ?? "#eae5d6" }}
              >
                {sample.content ?? "04"}
              </span>
            ) : sample.kind === "custom" ? (
              sample.content
            ) : null}
          </div>
        ))}
      </div>

      <div className="relative z-10 mx-auto flex w-full max-w-[430px] flex-col justify-between rounded-sm bg-[#161b1a] px-6 py-7 text-[#ede8d6] shadow-2xl sm:ml-auto sm:mr-6 sm:px-8 sm:py-8">
        <div>
          <h3 className="text-[2rem] leading-[1.04] font-semibold tracking-[-0.03em] text-[#f1ece0] sm:text-[2.6rem]">
            {title}
          </h3>
          {description ? (
            <p className="mt-3 max-w-xs text-xs leading-relaxed text-[#b9bfb8] sm:text-sm">
              {description}
            </p>
          ) : null}
        </div>

        <div className="my-4 sm:my-5">
          <DitheredObject
            {...objectProps}
            className={cn("mx-auto max-w-[320px] rounded-none", objectProps.className)}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="font-mono text-[10px] tracking-[0.14em] text-[#e3bc52] uppercase">
            {statusLabel}
          </span>
          {brand ? <div className="text-sm font-medium text-[#f1ece0]">{brand}</div> : null}
        </div>
      </div>

      <div
        ref={logSheetRef}
        className="relative z-20 mt-4 w-full max-w-[272px] rounded-xs bg-[#bdd1d4] px-3.5 py-3 font-mono text-[11px] leading-[1.55] text-[#172426] shadow-md will-change-transform sm:absolute sm:bottom-5 sm:left-5 sm:z-0 sm:mt-0 sm:w-[276px] sm:max-w-none dark:bg-[#27383b] dark:text-[#d8e6e8]"
      >
        <ul aria-label="Machine acoustic log" className="space-y-0.5">
          {visibleLogs.map((entry, idx) => (
            <li
              key={`${entry.time}-${entry.unit}-${idx}`}
              className={cn(
                "grid grid-cols-[3.2rem_4.8rem_1fr] gap-1.5 whitespace-nowrap",
                entry.highlight && "font-semibold text-[#101819] dark:text-[#f6d06b]",
              )}
            >
              <span className="tabular-nums opacity-75">{entry.time}</span>
              <span className="truncate">{entry.unit}</span>
              <span className="truncate">{entry.message}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
