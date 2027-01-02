"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { Lock, Sparkles } from "lucide-react";
import { fmt, solidFaceProps } from "@/lib/iso-solid";
import {
  BOARD_PALETTE,
  BOARD_VB_H,
  BOARD_VB_W,
  DEFAULT_BOARD_LAYOUT,
  LAMP_PALETTE,
  buildBoardScene,
  buildLampScene,
  type KeycapColors,
  type KeycapScene,
} from "@/lib/keycaps/scene";
import { createRandom } from "@/lib/random";
import { cn } from "@/lib/utils";

export { DEFAULT_BOARD_LAYOUT };
export type { KeycapColors, KeycapScene };

/** Call-to-action button or link paired with the keycap artwork. */
export interface KeycapAction {
  /** Visible text on the CTA button or link. */
  readonly label: string;
  /** Optional destination URL; renders an `<a>` when provided and a `<button>` otherwise. */
  readonly href?: string;
  /** Click handler invoked by the CTA control or by clicking the highlighted action keycap. */
  readonly onClick?: () => void;
}

/** Named cursor that wanders over the isometric keyboard in the `board` scene. */
export interface KeycapCursor {
  /** Short fictional name displayed inside the floating cursor badge. */
  readonly name: string;
  /** Soft fill color for the cursor badge (hex or CSS color). */
  readonly color: string;
}

/** Props for the inline `KeycapWord` key tile placed inside a headline. */
export interface KeycapWordProps {
  /** Icon or short glyph rendered inside the inline keycap tile. Defaults to a crisp spark icon. */
  readonly children?: ReactNode;
  /** Rotation angle in degrees for a tactile resting tilt. @default 7 */
  readonly tilt?: number;
  /** Surface finish for the inline tile: `"dark"` (glossy obsidian) or `"light"` (porcelain). @default "dark" */
  readonly variant?: "dark" | "light";
  /** Accessible label when the tile conveys meaning; leave empty when decorative. */
  readonly "aria-label"?: string;
  /** Additional classes merged onto the inline tile wrapper. */
  readonly className?: string;
}

/** Props for `KeycapCTA` (#301). */
export interface KeycapCTAProps {
  /** Visual scene: isometric corner keyboard (`"board"`) or single dark key under a hanging lamp (`"lamp"`). @default "board" */
  readonly scene?: KeycapScene;
  /** Headline displayed beside the keycap art. Accepts `KeycapWord` tiles inline. */
  readonly title?: ReactNode;
  /** Optional supporting paragraph beneath the headline. */
  readonly description?: ReactNode;
  /** Primary call-to-action control triggered by the button/link or by pressing the action key. */
  readonly action?: KeycapAction;
  /** Word printed on the highlighted action key (`board`) or glowing on the wide key (`lamp`). */
  readonly keyLabel?: string;
  /** Up to three named cursors that wander and tap keys in the `board` scene. Pass `[]` for none. */
  readonly cursors?: readonly KeycapCursor[];
  /** Listens to global `keydown` events (outside form inputs, never calling `preventDefault`) to press matching caps. @default true */
  readonly listenKeys?: boolean;
  /** Custom 2D rows of key labels for the `board` scene (`"__ACTION__"` marks the `keyLabel` slot). */
  readonly layout?: readonly (readonly string[])[];
  /** Optional color overrides for surface, chassis, keycaps, modifiers, legends, and lamp glow. */
  readonly colors?: KeycapColors;
  /** Additional classes merged onto the root `<section>`. */
  readonly className?: string;
}

/** Default three fictional named cursors for the `board` scene. */
export const DEFAULT_KEYCAP_CURSORS: readonly KeycapCursor[] = [
  { name: "Nora", color: "#b7e4a8" },
  { name: "Bram", color: "#cbbbf7" },
  { name: "Tessa", color: "#f2d39c" },
];

const PRESS_DEPTH_PX = 4;
const PRESS_DOWN_SEC = 0.06;
const CURSOR_PAUSE_RADIUS_PX = 80;

/**
 * Inline 3D keycap tile designed to sit directly inside a display headline (`KeycapCTA`).
 */
export function KeycapWord({
  children,
  tilt = 7,
  variant = "dark",
  "aria-label": ariaLabel,
  className,
}: KeycapWordProps) {
  const isDecorative = !ariaLabel;
  return (
    <span
      aria-hidden={isDecorative ? "true" : undefined}
      aria-label={ariaLabel}
      style={{ transform: `rotate(${fmt(tilt)}deg)` }}
      className={cn(
        "mx-1.5 inline-flex size-[1.08em] translate-y-[-0.04em] items-center justify-center rounded-[0.26em] align-middle select-none",
        variant === "dark"
          ? "border border-[#383d4e] bg-gradient-to-b from-[#262a36] to-[#12141b] text-white shadow-[0_4px_0_#090a0e,0_10px_18px_rgba(10,12,20,0.28),inset_0_1px_0_rgba(255,255,255,0.2)]"
          : "border border-[#cfd8ec] bg-gradient-to-b from-[#ffffff] to-[#e9effb] text-[#1f2c47] shadow-[0_4px_0_#bccae6,0_10px_18px_rgba(78,100,148,0.22),inset_0_1px_0_rgba(255,255,255,0.9)]",
        className,
      )}
    >
      {children ?? <Sparkles className="size-[0.52em]" strokeWidth={1.9} aria-hidden="true" />}
    </span>
  );
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest("[contenteditable='true']"));
}

interface KeySpring {
  /** Current downward depression in SVG px (`0` = resting, `4` = pressed). */
  y: number;
  /** Spring velocity for bounce release. */
  v: number;
  /** Remaining hold time in the 60 ms downward phase. */
  pressTimer: number;
}

interface CursorMotion {
  x: number;
  y: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  keyIndex: number;
  travelT: number;
  travelDur: number;
  dwellLeft: number;
  pressedThisVisit: boolean;
}

/**
 * Interactive closing call-to-action paired with sculpted isometric keycaps built on `iso-solid.ts`.
 *
 * - `board`: a soft porcelain-glacier isometric keyboard corner running out of the frame, with deeper
 *   modifier keys, perspective legends, up to three wandering named cursors that pause within 80 px
 *   of your pointer, and live physical keyboard response.
 * - `lamp`: one wide obsidian key with a glowing word standing inside a soft swinging cone of light
 *   from a hanging dome lamp, with a lit floor pool and real shifting cast shadow.
 */
export function KeycapCTA({
  scene = "board",
  title,
  description,
  action,
  keyLabel,
  cursors = DEFAULT_KEYCAP_CURSORS,
  listenKeys = true,
  layout,
  colors,
  className,
}: KeycapCTAProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const rootRef = useRef<HTMLElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const actionControlRef = useRef<HTMLAnchorElement | HTMLButtonElement | null>(null);

  const resolvedKeyLabel = keyLabel ?? (scene === "lamp" ? "Tonight" : "Quiet");
  const resolvedAction = useMemo<KeycapAction>(
    () =>
      action ?? {
        label: scene === "lamp" ? "Finish it tonight" : "Start writing",
      },
    [action, scene],
  );
  const activeCursors = useMemo(() => cursors.slice(0, 3), [cursors]);

  const boardScene = useMemo(
    () => buildBoardScene(resolvedKeyLabel, layout, colors),
    [resolvedKeyLabel, layout, colors],
  );
  const lampScene = useMemo(() => buildLampScene(colors), [colors]);

  // Precompute resting cursor anchors outside key edges so legends remain completely clear.
  const cursorRestingSpots = useMemo(() => {
    const keys = boardScene.keys;
    if (keys.length === 0) return [];
    const pick = [
      keys.find((k) => k.label.toLowerCase() === "esc") ?? keys[0],
      keys.find((k) => k.isAction) ?? keys[Math.min(2, keys.length - 1)],
      keys.find((k) => k.label.toLowerCase() === "shift") ?? keys[keys.length - 1],
    ];
    const offsets: readonly [number, number, "br" | "tr" | "tl"][] = [
      [-86, -24, "br"],
      [-84, 14, "tr"],
      [24, 28, "tl"],
    ];
    return activeCursors.map((cursor, idx) => {
      const target = pick[idx % pick.length];
      const [dx, dy, tip] = offsets[idx % offsets.length];
      return {
        cursor,
        keyIdx: keys.indexOf(target),
        x: target.topScreen[0] + dx,
        y: target.topScreen[1] + dy,
        tip,
      };
    });
  }, [boardScene.keys, activeCursors]);

  // Imperative DOM refs for zero-re-render per-frame SVG animation.
  const boardKeyGroupRefs = useRef<(SVGGElement | null)[]>([]);
  const boardKeyShadowRefs = useRef<(SVGPathElement | null)[]>([]);
  const boardKeyToneRefs = useRef<(SVGPathElement | null)[]>([]);
  const cursorGroupRefs = useRef<(SVGGElement | null)[]>([]);

  const lampConeGroupRef = useRef<SVGGElement | null>(null);
  const lampHeadGroupRef = useRef<SVGGElement | null>(null);
  const lampFloorRef = useRef<SVGEllipseElement | null>(null);
  const lampShadowGroupRef = useRef<SVGGElement | null>(null);
  const lampKeyGroupRef = useRef<SVGGElement | null>(null);
  const lampRimRef = useRef<SVGPathElement | null>(null);
  const lampSheenRef = useRef<SVGPathElement | null>(null);
  const lampBulbRef = useRef<SVGEllipseElement | null>(null);
  const lampWordRef = useRef<SVGTextElement | null>(null);
  const lampKeyToneRef = useRef<SVGPathElement | null>(null);

  const [lampHot, setLampHot] = useState(false);

  // Shared mutable state read inside the single sleeping rAF loop.
  const pressKeyRef = useRef<(keyIndex: number) => void>(() => {});
  const pressLampKeyRef = useRef<() => void>(() => {});
  const pointerClientRef = useRef<{ x: number; y: number; active: boolean }>({
    x: -9999,
    y: -9999,
    active: false,
  });
  const lampTargetSwingRef = useRef<number>(0);
  const lampHotRef = useRef<boolean>(false);
  const wakeRef = useRef<() => void>(() => {});

  useEffect(() => {
    lampHotRef.current = lampHot;
    wakeRef.current();
  }, [lampHot]);

  // Responsive mobile viewBox crop (< 640px) for `board` without hydration mismatch.
  useEffect(() => {
    if (scene !== "board") return;
    const root = rootRef.current;
    const svg = svgRef.current;
    if (!root || !svg) return;

    const applyCrop = (width: number) => {
      const compact = width > 0 && width < 640;
      svg.setAttribute("viewBox", compact ? boardScene.mobileViewBox : boardScene.viewBox);
    };

    applyCrop(root.clientWidth);
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      applyCrop(entries[0]?.contentRect.width ?? root.clientWidth);
    });
    ro.observe(root);
    return () => ro.disconnect();
  }, [scene, boardScene.mobileViewBox, boardScene.viewBox]);

  const triggerAction = useCallback(() => {
    resolvedAction.onClick?.();
    if (resolvedAction.href && !resolvedAction.onClick && actionControlRef.current instanceof HTMLAnchorElement) {
      actionControlRef.current.click();
    }
  }, [resolvedAction]);

  // Physical keyboard listener: presses matching caps without ever calling preventDefault,
  // stops inside inputs, and triggers the action key on Enter only when the CTA has focus.
  useEffect(() => {
    if (!listenKeys) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || (event.ctrlKey && event.key !== "Control")) return;
      if (isEditableTarget(event.target)) return;

      const keyLower = event.key.toLowerCase();
      const root = rootRef.current;
      const focusedInsideCta =
        Boolean(root && document.activeElement && root.contains(document.activeElement));

      if (keyLower === "enter") {
        if (!focusedInsideCta) return;
        if (scene === "lamp") {
          pressLampKeyRef.current();
        } else {
          const actIdx = boardScene.keys.findIndex((k) => k.isAction);
          if (actIdx >= 0) pressKeyRef.current(actIdx);
        }
        return;
      }

      if (scene === "lamp") {
        if (event.key.length === 1) {
          pressLampKeyRef.current();
        }
        return;
      }

      const matchedIndex = boardScene.keys.findIndex((k) => k.matchKeys.includes(keyLower));
      if (matchedIndex >= 0) {
        pressKeyRef.current(matchedIndex);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [listenKeys, scene, boardScene.keys]);

  // Single sleeping rAF loop driving keycap presses, wandering cursors, and swinging lamp physics.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const mq = typeof window !== "undefined" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    let reduced = mq?.matches ?? false;
    let visible = true;
    let hidden = typeof document !== "undefined" ? document.hidden : false;
    let rafId = 0;
    let lastTs = 0;

    const rng = createRandom(`keycap-cta-${scene}`);

    // Board key springs
    const keySprings: KeySpring[] = boardScene.keys.map(() => ({ y: 0, v: 0, pressTimer: 0 }));
    const lampSpring: KeySpring = { y: 0, v: 0, pressTimer: 0 };

    // Lamp pendulum and brightness state
    let lampAngle = 0;
    let lampVel = 0;
    let lampBrightness = 0.6;

    // Wandering cursors state
    const cursorStates: CursorMotion[] = cursorRestingSpots.map((spot, idx) => ({
      x: spot.x,
      y: spot.y,
      fromX: spot.x,
      fromY: spot.y,
      toX: spot.x,
      toY: spot.y,
      keyIndex: spot.keyIdx,
      travelT: 1,
      travelDur: 1.1,
      dwellLeft: 0.9 + idx * 0.75,
      pressedThisVisit: true,
    }));

    const schedule = () => {
      if (rafId || !visible || hidden) return;
      lastTs = 0;
      rafId = requestAnimationFrame(tick);
    };

    const applyBoardDOM = () => {
      for (let i = 0; i < boardScene.keys.length; i++) {
        const sp = keySprings[i];
        const g = boardKeyGroupRefs.current[i];
        const sh = boardKeyShadowRefs.current[i];
        const toneEl = boardKeyToneRefs.current[i];
        if (reduced) {
          if (g) g.setAttribute("transform", "");
          if (toneEl) toneEl.style.opacity = sp.pressTimer > 0 ? "0.26" : "0";
        } else {
          const dy = Math.max(-0.8, Math.min(PRESS_DEPTH_PX + 0.4, sp.y));
          if (g) g.setAttribute("transform", dy !== 0 ? `translate(0 ${fmt(dy)})` : "");
          if (sh) {
            const baseOp = boardScene.keys[i].shadow.opacity ?? 0.42;
            const shrink = 1 - Math.max(0, dy / PRESS_DEPTH_PX) * 0.45;
            sh.setAttribute("fill-opacity", fmt(baseOp * shrink));
          }
          if (toneEl) toneEl.style.opacity = "0";
        }
      }

      for (let c = 0; c < cursorStates.length; c++) {
        const el = cursorGroupRefs.current[c];
        if (!el) continue;
        const st = cursorStates[c];
        el.setAttribute("transform", `translate(${fmt(st.x)} ${fmt(st.y)})`);
      }
    };

    const applyLampDOM = () => {
      const [px, py] = lampScene.lampPivot;
      const angle = reduced ? 0 : lampAngle;
      const bright = lampBrightness;
      const pressY = reduced ? 0 : Math.max(-0.8, Math.min(PRESS_DEPTH_PX + 0.4, lampSpring.y));

      if (lampConeGroupRef.current) {
        lampConeGroupRef.current.setAttribute("transform", `rotate(${fmt(angle)} ${fmt(px)} ${fmt(py)})`);
        lampConeGroupRef.current.setAttribute("opacity", fmt(bright));
      }
      if (lampHeadGroupRef.current) {
        lampHeadGroupRef.current.setAttribute("transform", `rotate(${fmt(angle)} ${fmt(px)} ${fmt(py)})`);
      }
      if (lampFloorRef.current) {
        lampFloorRef.current.setAttribute("cx", fmt(274 + angle * 2.3));
        lampFloorRef.current.setAttribute("opacity", fmt(bright));
      }
      if (lampShadowGroupRef.current) {
        const shadowShiftX = -angle * 1.5;
        const shadowShiftY = 6 - Math.max(0, pressY) * 0.4;
        lampShadowGroupRef.current.setAttribute("transform", `translate(${fmt(shadowShiftX)} ${fmt(shadowShiftY)})`);
      }
      if (lampKeyGroupRef.current) {
        lampKeyGroupRef.current.setAttribute("transform", pressY !== 0 ? `translate(0 ${fmt(pressY)})` : "");
      }
      if (lampSheenRef.current) {
        lampSheenRef.current.setAttribute("opacity", fmt(0.65 + 0.35 * bright));
      }
      if (lampRimRef.current) {
        lampRimRef.current.setAttribute("opacity", fmt(0.65 + 0.35 * bright));
      }
      if (lampBulbRef.current) {
        lampBulbRef.current.setAttribute("opacity", fmt(0.74 + 0.26 * bright));
      }
      if (lampWordRef.current) {
        lampWordRef.current.setAttribute("opacity", fmt(0.84 + 0.16 * bright));
      }
      if (lampKeyToneRef.current) {
        lampKeyToneRef.current.style.opacity = reduced && lampSpring.pressTimer > 0 ? "0.24" : "0";
      }
    };

    const stepSpring = (sp: KeySpring, dt: number): boolean => {
      if (sp.pressTimer > 0) {
        sp.pressTimer = Math.max(0, sp.pressTimer - dt);
        if (!reduced) {
          const stepRate = PRESS_DEPTH_PX / PRESS_DOWN_SEC;
          sp.y = Math.min(PRESS_DEPTH_PX, sp.y + stepRate * dt);
          sp.v = 0;
        }
        return true;
      }
      if (reduced) return false;
      if (Math.abs(sp.y) > 0.02 || Math.abs(sp.v) > 0.05) {
        const acc = -sp.y * 680 - sp.v * 20;
        sp.v += acc * dt;
        sp.y += sp.v * dt;
        return true;
      }
      sp.y = 0;
      sp.v = 0;
      return false;
    };

    const tick = (ts: number) => {
      rafId = 0;
      if (!visible || hidden) return;
      const dt = lastTs === 0 ? 0.016 : Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      let moving = false;

      if (scene === "board") {
        // 1. Check whether user pointer is within 80 px of any wandering cursor (matching xMaxYMid slice)
        let cursorsPaused = reduced || cursorStates.length === 0;
        if (!cursorsPaused && pointerClientRef.current.active && svgRef.current) {
          const rect = svgRef.current.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            const scale = Math.max(rect.width / BOARD_VB_W, rect.height / BOARD_VB_H);
            const offX = rect.right - BOARD_VB_W * scale;
            const offY = rect.top + (rect.height - BOARD_VB_H * scale) / 2;
            for (const c of cursorStates) {
              const cxClient = offX + (c.x + 28) * scale;
              const cyClient = offY + (c.y + 12) * scale;
              if (
                Math.hypot(cxClient - pointerClientRef.current.x, cyClient - pointerClientRef.current.y) <=
                CURSOR_PAUSE_RADIUS_PX
              ) {
                cursorsPaused = true;
                break;
              }
            }
          }
        }

        // 2. Step wandering cursors (only on wide desktop layouts where cursors are visible)
        const wideEnough = (root.clientWidth || 640) >= 640;
        if (!cursorsPaused && wideEnough && boardScene.keys.length > 0) {
          moving = true;
          for (let cIdx = 0; cIdx < cursorStates.length; cIdx++) {
            const st = cursorStates[cIdx];
            const tip = cursorRestingSpots[cIdx]?.tip ?? "br";
            if (st.travelT < 1) {
              st.travelT = Math.min(1, st.travelT + dt / st.travelDur);
              // Smooth cubic ease-in-out
              const u = st.travelT;
              const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
              st.x = st.fromX + (st.toX - st.fromX) * e;
              st.y = st.fromY + (st.toY - st.fromY) * e;
              if (st.travelT >= 1 && !st.pressedThisVisit) {
                st.pressedThisVisit = true;
                const sp = keySprings[st.keyIndex];
                if (sp) sp.pressTimer = PRESS_DOWN_SEC + 0.04;
              }
            } else {
              st.dwellLeft -= dt;
              if (st.dwellLeft <= 0) {
                const nextKeyIdx = rng.int(0, Math.max(0, boardScene.keys.length - 1));
                const targetKey = boardScene.keys[nextKeyIdx];
                const dx = tip === "tl" ? 20 : -80;
                const dy = tip === "br" ? -24 : 14;
                st.fromX = st.x;
                st.fromY = st.y;
                st.toX = Math.max(12, Math.min(BOARD_VB_W - 86, targetKey.topScreen[0] + dx));
                st.toY = Math.max(18, Math.min(BOARD_VB_H - 42, targetKey.topScreen[1] + dy));
                st.keyIndex = nextKeyIdx;
                st.travelT = 0;
                st.travelDur = rng.range(0.85, 1.35);
                st.dwellLeft = rng.range(1.2, 2.3);
                st.pressedThisVisit = false;
              }
            }
          }
        }

        // 3. Step keycap springs
        for (let i = 0; i < keySprings.length; i++) {
          if (stepSpring(keySprings[i], dt)) moving = true;
        }

        applyBoardDOM();
      } else {
        // Lamp scene: swing pendulum + brightness ease + wide key press spring
        const targetAngle = reduced ? 0 : lampTargetSwingRef.current;
        const targetBright = lampHotRef.current ? 1 : 0.6;

        if (reduced) {
          lampAngle = 0;
          lampVel = 0;
          lampBrightness = targetBright;
        } else {
          const acc = (targetAngle - lampAngle) * 38 - lampVel * 5.2;
          lampVel += acc * dt;
          lampAngle += lampVel * dt;
          if (Math.abs(targetAngle - lampAngle) > 0.04 || Math.abs(lampVel) > 0.05) {
            moving = true;
          } else {
            lampAngle = targetAngle;
            lampVel = 0;
          }

          const bAlpha = 1 - Math.exp(-dt * 11);
          lampBrightness += (targetBright - lampBrightness) * bAlpha;
          if (Math.abs(targetBright - lampBrightness) > 0.005) {
            moving = true;
          } else {
            lampBrightness = targetBright;
          }
        }

        if (stepSpring(lampSpring, dt)) moving = true;
        applyLampDOM();
      }

      if (moving) rafId = requestAnimationFrame(tick);
    };

    pressKeyRef.current = (keyIndex: number) => {
      const sp = keySprings[keyIndex];
      if (!sp) return;
      sp.pressTimer = reduced ? 0.16 : PRESS_DOWN_SEC;
      schedule();
    };

    pressLampKeyRef.current = () => {
      lampSpring.pressTimer = reduced ? 0.16 : PRESS_DOWN_SEC;
      schedule();
    };

    wakeRef.current = () => {
      schedule();
    };

    // Start wandering loop on desktop `board` or snap initial state
    if (scene === "board") {
      applyBoardDOM();
      if (!reduced && cursorStates.length > 0) schedule();
    } else {
      applyLampDOM();
    }

    const onVis = () => {
      hidden = document.hidden;
      if (hidden && rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!hidden && visible) {
        schedule();
      }
    };

    const onMotion = (e: MediaQueryListEvent) => {
      reduced = e.matches;
      if (reduced) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        lampAngle = 0;
        lampVel = 0;
        lampBrightness = lampHotRef.current ? 1 : 0.6;
        if (scene === "board") applyBoardDOM();
        else applyLampDOM();
      } else {
        schedule();
      }
    };

    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver(
        (entries) => {
          visible = entries[0]?.isIntersecting ?? true;
          if (!visible && rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
          } else if (visible && !hidden) {
            schedule();
          }
        },
        { threshold: 0.05 },
      );
      io.observe(root);
    }

    document.addEventListener("visibilitychange", onVis);
    mq?.addEventListener("change", onMotion);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      io?.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      mq?.removeEventListener("change", onMotion);
      pressKeyRef.current = () => {};
      pressLampKeyRef.current = () => {};
      wakeRef.current = () => {};
    };
  }, [scene, boardScene.keys, lampScene, cursorRestingSpots]);

  const handleStagePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      pointerClientRef.current = { x: event.clientX, y: event.clientY, active: true };
      if (scene === "lamp") {
        const rect = event.currentTarget.getBoundingClientRect();
        if (rect.width > 0) {
          const norm = ((event.clientX - rect.left) / rect.width) * 2 - 1;
          lampTargetSwingRef.current = Math.max(-13, Math.min(13, norm * 12));
          wakeRef.current();
        }
      }
    },
    [scene],
  );

  const handleStagePointerLeave = useCallback(() => {
    pointerClientRef.current.active = false;
    if (scene === "lamp") {
      lampTargetSwingRef.current = 0;
      setLampHot(false);
    }
    wakeRef.current();
  }, [scene]);

  const defaultTitle =
    scene === "lamp" ? (
      <>
        One light on,
        <br />
        one key to go.
      </>
    ) : (
      <>
        <span className="text-muted-foreground">
          Good notes
          <KeycapWord />
          need
        </span>
        <br />
        <span className="text-muted-foreground">a </span>
        <span className="text-foreground">quiet key.</span>
      </>
    );

  const defaultDescription =
    scene === "lamp"
      ? "Keep nightly wrap-ups and handoffs in one calm table with Driftwell."
      : "Built for calm drafts and clean handoffs at Fernwick, with every note staying local until you share it.";

  const renderedTitle = title !== undefined ? title : defaultTitle;
  const renderedDescription = description !== undefined ? description : defaultDescription;

  const isLamp = scene === "lamp";
  const legendColor = colors?.legend ?? (isLamp ? LAMP_PALETTE.legend : BOARD_PALETTE.legend);
  const actionLegendColor = colors?.legend ?? BOARD_PALETTE.actionLegend;
  const lampGlowColor = colors?.lampGlow ?? LAMP_PALETTE.lampGlow;

  const ctaClasses = cn(
    "inline-flex min-h-11 items-center justify-center rounded-xl px-5 py-2.5 text-sm font-semibold transition-transform active:scale-[0.98]",
    isLamp
      ? "bg-white text-[#0c0b0f] hover:bg-[#f2f1f6] focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0c0b0f]"
      : "bg-primary text-primary-foreground shadow-[0_10px_24px_-6px_color-mix(in_oklab,var(--primary)_45%,transparent)] hover:opacity-95 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
  );

  return (
    <section
      ref={rootRef}
      onPointerMove={handleStagePointerMove}
      onPointerLeave={handleStagePointerLeave}
      onPointerCancel={handleStagePointerLeave}
      style={
        isLamp
          ? { backgroundColor: colors?.surface ?? LAMP_PALETTE.surface }
          : colors?.surface
            ? { backgroundColor: colors.surface }
            : undefined
      }
      className={cn(
        "@container relative w-full overflow-hidden rounded-3xl border",
        isLamp
          ? "border-[#1f1d27] text-[#f7f7fa]"
          : "border-border bg-background text-foreground",
        className,
      )}
    >
      <div className="grid items-center gap-6 @min-[640px]:grid-cols-[minmax(0,1fr)_minmax(280px,49%)] @min-[640px]:gap-2">
        {/* Left copy + real accessible CTA control */}
        <div className="relative z-10 flex flex-col items-start gap-4 px-6 pt-8 pb-2 @min-[640px]:py-12 @min-[640px]:pr-4 @min-[640px]:pl-10">
          <h2
            className={cn(
              "text-3xl leading-[1.1] font-semibold tracking-[-0.03em] text-balance @min-[640px]:text-4xl",
              isLamp ? "text-[#f7f7fa]" : "text-foreground",
            )}
          >
            {renderedTitle}
          </h2>

          {renderedDescription ? (
            <p
              className={cn(
                "max-w-md text-sm leading-relaxed",
                isLamp ? "text-[#b6b3c2]" : "text-muted-foreground",
              )}
            >
              {renderedDescription}
            </p>
          ) : null}

          <div className="mt-2">
            {resolvedAction.href ? (
              <a
                ref={(el) => {
                  actionControlRef.current = el;
                }}
                href={resolvedAction.href}
                onClick={resolvedAction.onClick}
                onMouseEnter={isLamp ? () => setLampHot(true) : undefined}
                onMouseLeave={isLamp ? () => setLampHot(false) : undefined}
                onFocus={isLamp ? () => setLampHot(true) : undefined}
                onBlur={isLamp ? () => setLampHot(false) : undefined}
                className={ctaClasses}
              >
                {resolvedAction.label}
              </a>
            ) : (
              <button
                ref={(el) => {
                  actionControlRef.current = el;
                }}
                type="button"
                onClick={() => {
                  if (isLamp) {
                    pressLampKeyRef.current();
                  } else {
                    const actIdx = boardScene.keys.findIndex((k) => k.isAction);
                    if (actIdx >= 0) pressKeyRef.current(actIdx);
                  }
                  resolvedAction.onClick?.();
                }}
                onMouseEnter={isLamp ? () => setLampHot(true) : undefined}
                onMouseLeave={isLamp ? () => setLampHot(false) : undefined}
                onFocus={isLamp ? () => setLampHot(true) : undefined}
                onBlur={isLamp ? () => setLampHot(false) : undefined}
                className={ctaClasses}
              >
                {resolvedAction.label}
              </button>
            )}
          </div>
        </div>

        {/* Right interactive SVG stage (aria-hidden; CTA above carries semantics) */}
        <div className="relative flex w-full items-center justify-end self-stretch">
          {scene === "board" ? (
            <svg
              ref={svgRef}
              aria-hidden="true"
              viewBox={boardScene.viewBox}
              preserveAspectRatio="xMaxYMid slice"
              className="block h-[270px] w-full select-none @min-[640px]:h-full @min-[640px]:min-h-[370px]"
            >
              <defs>
                <filter id={`${uid}-deck-shadow`} x="-30%" y="-30%" width="160%" height="160%">
                  <feGaussianBlur stdDeviation="14" />
                </filter>
                <filter id={`${uid}-deck-wide`} x="-40%" y="-40%" width="180%" height="180%">
                  <feGaussianBlur stdDeviation="26" />
                </filter>
                <filter id={`${uid}-key-shadow`} x="-30%" y="-30%" width="160%" height="160%">
                  <feGaussianBlur stdDeviation="4.2" />
                </filter>
                <filter id={`${uid}-cursor-shadow`} x="-30%" y="-30%" width="160%" height="160%">
                  <feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#526799" floodOpacity="0.28" />
                </filter>
                <linearGradient id={`${uid}-key-sheen`} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0.58" />
                  <stop offset="52%" stopColor="#ffffff" stopOpacity="0.06" />
                  <stop offset="100%" stopColor="#8fa8db" stopOpacity="0.16" />
                </linearGradient>
              </defs>

              {/* Soft layered studio shadows under the keyboard chassis. Multiplied, so they never glow on a dark ground. */}
              <path
                d={boardScene.chassisShadow.d}
                transform="translate(-14 14)"
                fill={boardScene.chassisShadow.fill}
                fillOpacity="0.2"
                style={{ mixBlendMode: "multiply" }}
                filter={`url(#${uid}-deck-wide)`}
              />
              <path
                d={boardScene.chassisShadow.d}
                fill={boardScene.chassisShadow.fill}
                fillOpacity={boardScene.chassisShadow.opacity}
                style={{ mixBlendMode: "multiply" }}
                filter={`url(#${uid}-deck-shadow)`}
              />

              {/* Rounded keyboard chassis & recessed key well */}
              {boardScene.chassisFaces.map((face, idx) => (
                <path key={`ch-${idx}`} {...solidFaceProps(face)} />
              ))}
              <path
                d={boardScene.wellRecess.d}
                fill={boardScene.wellRecess.fill}
                fillOpacity={boardScene.wellRecess.opacity}
              />

              {/* Sculpted keycaps (each key is one SVG group) */}
              {boardScene.keys.map((key, idx) => {
                const topFace = key.faces.find((f) => f.shade === "top");
                const textFill = key.isAction ? actionLegendColor : legendColor;
                const fontSize = key.isAction ? 11.5 : key.isModifier ? 11.5 : 13.5;

                return (
                  <g
                    key={key.id}
                    className={cn("cursor-pointer", !key.inMobileCrop && "@max-[639px]:hidden")}
                    onPointerDown={() => {
                      pressKeyRef.current(idx);
                      if (key.isAction) triggerAction();
                    }}
                  >
                    <path
                      ref={(el) => {
                        boardKeyShadowRefs.current[idx] = el;
                      }}
                      d={key.shadow.d}
                      fill={key.shadow.fill}
                      fillOpacity={key.shadow.opacity}
                      filter={`url(#${uid}-key-shadow)`}
                    />
                    <g
                      ref={(el) => {
                        boardKeyGroupRefs.current[idx] = el;
                      }}
                    >
                      {key.faces.map((face, fIdx) => (
                        <path key={`kf-${fIdx}`} {...solidFaceProps(face)} />
                      ))}
                      {topFace ? (
                        <>
                          <path
                            d={topFace.d}
                            fill={`url(#${uid}-key-sheen)`}
                            stroke="#ffffff"
                            strokeOpacity={key.isAction ? 0.92 : 0.78}
                            strokeWidth={key.isAction ? 0.95 : 0.7}
                          />
                          <path
                            ref={(el) => {
                              boardKeyToneRefs.current[idx] = el;
                            }}
                            d={topFace.d}
                            fill="#3b5cc6"
                            opacity="0"
                            className="pointer-events-none"
                          />
                        </>
                      ) : null}

                      {/* Perspective legend lying flat on the keycap top */}
                      <g transform={key.legendTransform} className="pointer-events-none">
                        {key.subLabel ? (
                          <>
                            <text
                              x="0"
                              y="-5"
                              textAnchor="middle"
                              fontSize="9"
                              fontWeight="500"
                              fill={textFill}
                              opacity="0.72"
                            >
                              {key.subLabel}
                            </text>
                            <text
                              x="0"
                              y="9"
                              textAnchor="middle"
                              fontSize="11"
                              fontWeight="500"
                              fill={textFill}
                            >
                              {key.label}
                            </text>
                          </>
                        ) : key.isAction ? (
                          <>
                            <g transform="translate(-28 -6)" color={textFill}>
                              <Lock width={11} height={11} strokeWidth={2} />
                            </g>
                            <text
                              x="8"
                              y="4"
                              textAnchor="middle"
                              fontSize={fontSize}
                              fontWeight="600"
                              fill={textFill}
                            >
                              {key.label}
                            </text>
                          </>
                        ) : (
                          <text
                            x="0"
                            y="4.5"
                            textAnchor="middle"
                            fontSize={fontSize}
                            fontWeight="500"
                            fill={textFill}
                          >
                            {key.label}
                          </text>
                        )}
                      </g>
                    </g>
                  </g>
                );
              })}

              {/* Up to three wandering named cursors (desktop only) */}
              {cursorRestingSpots.map((spot, idx) => {
                const pillW = Math.max(54, spot.cursor.name.length * 7.8 + 24);
                const tipPath =
                  spot.tip === "br"
                    ? `M${fmt(pillW - 4)} 14 L${fmt(pillW + 8)} 26 L${fmt(pillW - 12)} 22 Z`
                    : spot.tip === "tr"
                      ? `M${fmt(pillW - 10)} 2 L${fmt(pillW + 8)} -8 L${fmt(pillW - 2)} 12 Z`
                      : "M10 2 L-8 -8 L2 12 Z";
                return (
                  <g
                    key={`${spot.cursor.name}-${idx}`}
                    ref={(el) => {
                      cursorGroupRefs.current[idx] = el;
                    }}
                    transform={`translate(${fmt(spot.x)} ${fmt(spot.y)})`}
                    filter={`url(#${uid}-cursor-shadow)`}
                    className="pointer-events-none @max-[639px]:hidden"
                  >
                    <path
                      d={tipPath}
                      fill={spot.cursor.color}
                      stroke="#ffffff"
                      strokeWidth="1.3"
                      strokeLinejoin="round"
                    />
                    <rect
                      x="0"
                      y="0"
                      width={fmt(pillW)}
                      height="24"
                      rx="12"
                      fill={spot.cursor.color}
                      stroke="#ffffff"
                      strokeWidth="1.3"
                    />
                    <text
                      x={fmt(pillW / 2)}
                      y="15.5"
                      textAnchor="middle"
                      fontSize="11.5"
                      fontWeight="600"
                      fill="#18202c"
                    >
                      {spot.cursor.name}
                    </text>
                  </g>
                );
              })}
            </svg>
          ) : (
            <svg
              ref={svgRef}
              aria-hidden="true"
              viewBox={lampScene.viewBox}
              className="block aspect-[520/380] w-full max-w-[520px] select-none"
            >
              <defs>
                <linearGradient id={`${uid}-cone-grad`} x1="50%" y1="0%" x2="50%" y2="100%">
                  <stop offset="0%" stopColor={lampGlowColor} stopOpacity="0.62" />
                  <stop offset="30%" stopColor={lampGlowColor} stopOpacity="0.3" />
                  <stop offset="74%" stopColor={lampGlowColor} stopOpacity="0.09" />
                  <stop offset="100%" stopColor={lampGlowColor} stopOpacity="0" />
                </linearGradient>
                <radialGradient id={`${uid}-floor-pool`} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor={lampGlowColor} stopOpacity="0.36" />
                  <stop offset="48%" stopColor={lampGlowColor} stopOpacity="0.14" />
                  <stop offset="100%" stopColor={LAMP_PALETTE.surface} stopOpacity="0" />
                </radialGradient>
                <radialGradient id={`${uid}-bulb-halo`} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0.44" />
                  <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
                </radialGradient>
                <linearGradient id={`${uid}-shade-grad`} x1="15%" y1="10%" x2="85%" y2="90%">
                  <stop offset="0%" stopColor="#3e3c47" />
                  <stop offset="42%" stopColor="#19181f" />
                  <stop offset="100%" stopColor="#09080c" />
                </linearGradient>
                <radialGradient id={`${uid}-bulb-glow`} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
                  <stop offset="74%" stopColor="#efe9f8" stopOpacity="0.96" />
                  <stop offset="100%" stopColor={lampGlowColor} stopOpacity="0.52" />
                </radialGradient>
                <linearGradient id={`${uid}-key-sheen`} x1="8%" y1="0%" x2="88%" y2="100%">
                  <stop offset="0%" stopColor="#443e52" stopOpacity="0.5" />
                  <stop offset="44%" stopColor="#1b1a23" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#07070a" stopOpacity="0.04" />
                </linearGradient>
                <linearGradient id={`${uid}-key-rim`} x1="0%" y1="0%" x2="85%" y2="95%">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0.92" />
                  <stop offset="32%" stopColor={lampGlowColor} stopOpacity="0.44" />
                  <stop offset="75%" stopColor="#464152" stopOpacity="0.14" />
                  <stop offset="100%" stopColor="#1a1820" stopOpacity="0.05" />
                </linearGradient>
                <filter id={`${uid}-cone-blur`} x="-30%" y="-20%" width="160%" height="160%">
                  <feGaussianBlur stdDeviation="16" />
                </filter>
                <filter id={`${uid}-lamp-shadow`} x="-40%" y="-40%" width="180%" height="180%">
                  <feGaussianBlur stdDeviation="14" />
                </filter>
                <filter id={`${uid}-word-glow`} x="-30%" y="-40%" width="160%" height="180%">
                  <feDropShadow dx="0" dy="0" stdDeviation="3.5" floodColor={lampGlowColor} floodOpacity="0.55" />
                </filter>
              </defs>

              {/* Static radial floor light gradient shifted horizontally with lamp swing */}
              <ellipse
                ref={lampFloorRef}
                cx="274"
                cy="284"
                rx="224"
                ry="88"
                fill={`url(#${uid}-floor-pool)`}
                opacity="0.6"
              />

              {/* Static volumetric cone gradient rotated around ceiling pivot */}
              <g ref={lampConeGroupRef} opacity="0.6" className="pointer-events-none">
                <polygon
                  points={`${fmt(lampScene.lampBulbCenter[0] - 36)},${fmt(lampScene.lampBulbCenter[1] + 2)} ${fmt(lampScene.lampBulbCenter[0] + 36)},${fmt(lampScene.lampBulbCenter[1] + 2)} ${fmt(lampScene.lampBulbCenter[0] + 202)},${fmt(lampScene.lampBulbCenter[1] + 232)} ${fmt(lampScene.lampBulbCenter[0] - 202)},${fmt(lampScene.lampBulbCenter[1] + 232)}`}
                  fill={`url(#${uid}-cone-grad)`}
                  filter={`url(#${uid}-cone-blur)`}
                />
                <ellipse
                  cx={fmt(lampScene.lampBulbCenter[0])}
                  cy={fmt(lampScene.lampBulbCenter[1] + 8)}
                  rx="56"
                  ry="22"
                  fill={`url(#${uid}-bulb-halo)`}
                />
              </g>

              {/* Real shifting cast shadow beneath the wide dark keycap */}
              <g ref={lampShadowGroupRef} transform="translate(0 6)" className="pointer-events-none">
                <path
                  d={lampScene.keyShadow.d}
                  fill="#020204"
                  fillOpacity="0.94"
                  filter={`url(#${uid}-lamp-shadow)`}
                />
              </g>

              {/* Wide dark sculpted keycap with glowing perspective word */}
              <g
                ref={lampKeyGroupRef}
                className="cursor-pointer"
                onPointerEnter={() => setLampHot(true)}
                onPointerLeave={() => setLampHot(false)}
                onPointerDown={() => {
                  pressLampKeyRef.current();
                  triggerAction();
                }}
              >
                {lampScene.keyFaces.map((face, fIdx) => (
                  <path key={`lk-${fIdx}`} {...solidFaceProps(face)} />
                ))}
                <path
                  ref={lampSheenRef}
                  d={lampScene.keyTopFillD}
                  fill={`url(#${uid}-key-sheen)`}
                  opacity="0.86"
                />
                <path
                  ref={lampRimRef}
                  d={lampScene.keyTopRimD}
                  fill="none"
                  stroke={`url(#${uid}-key-rim)`}
                  strokeWidth="1.35"
                  opacity="0.86"
                />
                <path
                  ref={lampKeyToneRef}
                  d={lampScene.keyTopFillD}
                  fill={lampGlowColor}
                  opacity="0"
                  className="pointer-events-none"
                />
                <g transform={lampScene.legendTransform} filter={`url(#${uid}-word-glow)`} className="pointer-events-none">
                  <text
                    ref={lampWordRef}
                    x="0"
                    y="9"
                    textAnchor="middle"
                    fontSize={resolvedKeyLabel.length > 10 ? 22 : 28}
                    fontWeight="500"
                    letterSpacing="-0.6"
                    fill={legendColor}
                    opacity="0.94"
                  >
                    {resolvedKeyLabel}
                  </text>
                </g>
              </g>

              {/* Hanging dome lamp pivoting smoothly on its cord */}
              <g ref={lampHeadGroupRef} className="pointer-events-none">
                <line
                  x1={fmt(lampScene.lampPivot[0])}
                  y1="0"
                  x2={fmt(lampScene.lampPivot[0])}
                  y2={fmt(lampScene.lampBulbCenter[1] - 40)}
                  stroke="#3e3c46"
                  strokeWidth="1.6"
                />
                <rect
                  x={fmt(lampScene.lampBulbCenter[0] - 6)}
                  y={fmt(lampScene.lampBulbCenter[1] - 46)}
                  width="12"
                  height="9"
                  rx="3"
                  fill="#26242c"
                />
                <path
                  d={`M${fmt(lampScene.lampBulbCenter[0] - 42)} ${fmt(lampScene.lampBulbCenter[1] - 2)} A42 39 0 0 1 ${fmt(lampScene.lampBulbCenter[0] + 42)} ${fmt(lampScene.lampBulbCenter[1] - 2)} Z`}
                  fill={`url(#${uid}-shade-grad)`}
                />
                <path
                  d={`M${fmt(lampScene.lampBulbCenter[0] - 33)} ${fmt(lampScene.lampBulbCenter[1] - 12)} A34 31 0 0 1 ${fmt(lampScene.lampBulbCenter[0] - 8)} ${fmt(lampScene.lampBulbCenter[1] - 34)}`}
                  fill="none"
                  stroke="#ffffff"
                  strokeOpacity="0.24"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <ellipse
                  cx={fmt(lampScene.lampBulbCenter[0])}
                  cy={fmt(lampScene.lampBulbCenter[1])}
                  rx="42"
                  ry="9"
                  fill="#18171d"
                />
                <ellipse
                  ref={lampBulbRef}
                  cx={fmt(lampScene.lampBulbCenter[0])}
                  cy={fmt(lampScene.lampBulbCenter[1])}
                  rx="37"
                  ry="6.8"
                  fill={`url(#${uid}-bulb-glow)`}
                  opacity="0.9"
                />
              </g>
            </svg>
          )}
        </div>
      </div>
    </section>
  );
}
