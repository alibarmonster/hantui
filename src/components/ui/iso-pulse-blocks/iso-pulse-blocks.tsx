"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  DEFAULT_ACCENT_HEX,
  DEFAULT_STEPS_BLOCKS,
  H_FLOOR,
  HUB_KNOB_BASE_R,
  HUB_KNOB_PEAK_R,
  STEP_MS,
  STEPS_TILE,
  STEPS_Z_TO_Y,
  VB_H,
  VB_W,
  blockFacePaths,
  buildHubScene,
  buildSixDots,
  buildStepsScene,
  clamp,
  computeStepTargetHeights,
  dotOpacity,
  resolveHubPalette,
  resolveStepsPalette,
  samplePolyline,
  type IsoPulseBlock,
  type IsoPulseBlockTone,
  type IsoPulseColors,
  type IsoPulseIconName,
  type IsoPulseScene,
} from "@/lib/iso-pulse-blocks/scene";
import { fmt, isoFaceTransform, solidFaceProps, type Vec3 } from "@/lib/iso-solid";
import { createRandom } from "@/lib/random";
import { cn } from "@/lib/utils";

export { DEFAULT_STEPS_BLOCKS };
export type { IsoPulseBlock, IsoPulseBlockTone, IsoPulseColors, IsoPulseIconName, IsoPulseScene };

/** One tool source lying on a neighbouring floor tile in the `hub` scene. */
export interface IsoPulseSource {
  /** Stable unique identifier for this source. */
  readonly id: string;
  /** Built-in icon name (`"calendar"`, `"mail"`, `"chat"`, `"docs"`, `"tasks"`, `"notes"`) or custom SVG/React node. */
  readonly icon: IsoPulseIconName | ReactNode;
  /** Short accessible name for this source (e.g. `"Calendar"`, `"Inbox"`). */
  readonly label: string;
  /** Whether the source is connected. Disconnected sources render dashed floor paths and stay quiet. @default true */
  readonly connected?: boolean;
}

/** Props for `IsoPulseBlocks` (#319). */
export interface IsoPulseBlocksProps {
  /** Which isometric scene to render: rising `"steps"` blocks or a wire-cube `"hub"`. @default "steps" */
  readonly scene?: IsoPulseScene;
  /** Grid blocks for the `steps` scene (at most 40 rendered). Defaults to a 36-tile floor with 2 raised steps and 1 accent block. */
  readonly blocks?: readonly IsoPulseBlock[];
  /** Neighbouring floor sources for the `hub` scene. Defaults to 4 tool sources (3 connected, 1 disconnected). */
  readonly sources?: readonly IsoPulseSource[];
  /** Controlled active block id / step index (`steps`) or active source id / index (`hub`). */
  readonly active?: string | number;
  /** Optional normalized progress (`0`–`1`) for driving step heights continuously in `steps`. */
  readonly progress?: number;
  /** When `true` in `steps`, the accent block waits down until approved; clicking it or its button approves it. @default false */
  readonly approve?: boolean;
  /** Controlled approved state when `approve` is `true`. Omit for uncontrolled toggle behavior. */
  readonly approved?: boolean;
  /** Called when the user approves the waiting accent block via click or its accessible button. */
  readonly onApprove?: () => void;
  /** Optional color overrides for the stage, tiles, blocks, grid, and signal dots. */
  readonly colors?: IsoPulseColors;
  /** Runs the 900 ms seeded step/pulse cycle automatically when `active` and `progress` are unset. @default true */
  readonly autoplay?: boolean;
  /** Seed for deterministic block order and pulse sequence (identical on server and first client frame). @default 1 */
  readonly seed?: number;
  /** Additional classes merged onto the root container. */
  readonly className?: string;
}

/** Default four floor sources around the wire cube in `hub` (3 connected, 1 disconnected). */
export const DEFAULT_HUB_SOURCES: readonly IsoPulseSource[] = [
  { id: "calendar", icon: "calendar", label: "Calendar", connected: true },
  { id: "mail", icon: "mail", label: "Inbox", connected: true },
  { id: "chat", icon: "chat", label: "Threads", connected: true },
  { id: "notes", icon: "notes", label: "Notes", connected: false },
];

/** Minimalist white line icons drawn in local 2D space `[-15..15]` for isometric floor tiles. */
function renderFloorIconGlyph(icon: IsoPulseIconName | ReactNode, color: string): ReactNode {
  if (typeof icon !== "string") {
    return (
      <g color={color} transform="translate(-12 -12)">
        {icon}
      </g>
    );
  }
  switch (icon) {
    case "calendar":
      return (
        <g fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="-12" y="-10" width="24" height="21" rx="2.5" />
          <path d="M-12 -3H12M-5 -14V-8M5 -14V-8" />
          <path d="M-6 3H-2M2 3H6M-6 7.5H1" strokeWidth="1.7" />
        </g>
      );
    case "mail":
      return (
        <g fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="-13" y="-9.5" width="26" height="19" rx="2.5" />
          <path d="M-12 -7.5L0 2L12 -7.5" />
        </g>
      );
    case "chat":
      return (
        <g fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M-12 -9.5H12A2 2 0 0 1 14 -7.5V5.5A2 2 0 0 1 12 7.5H-2L-9.5 13V7.5H-12A2 2 0 0 1 -14 5.5V-7.5A2 2 0 0 1 -12 -9.5Z" />
          <path d="M-6.5 -2H6.5M-6.5 2.5H2" strokeWidth="1.7" />
        </g>
      );
    case "docs":
      return (
        <g fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M-9.5 -13H3.5L10 -6.5V13H-9.5Z" />
          <path d="M3.5 -13V-6.5H10M-5 0H5.5M-5 5.5H2.5" strokeWidth="1.7" />
        </g>
      );
    case "tasks":
      return (
        <g fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="-12" y="-11" width="24" height="22" rx="2.5" />
          <path d="M-6.5 -3.5L-3.5 -0.5L1 -5.5M-6.5 4.5L-3.5 7.5L1 2.5M4.5 -3H8.5M4.5 5H8.5" strokeWidth="1.7" />
        </g>
      );
    case "notes":
    default:
      return (
        <g fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="-11" y="-11" width="22" height="22" rx="2.5" />
          <path d="M-6.5 -3.5H6.5M-6.5 2H6.5M-6.5 7.5H1.5" strokeWidth="1.7" />
        </g>
      );
  }
}

/**
 * Isometric animated feature diagram built on `iso-solid.ts`.
 *
 * Supports two scenes:
 * - `steps`: a fading isometric floor of flat tiles with rising neutral step blocks and one tall
 *   accent block carrying a perspective six-dot loader, optional hover labels, and an approval wave.
 * - `hub`: a see-through wire cube with corner knobs and perspective floor tool icons that send
 *   pulses along the floor grid lines and up the cube edges to step the six-dot face loader.
 */
export function IsoPulseBlocks({
  scene = "steps",
  blocks = DEFAULT_STEPS_BLOCKS,
  sources = DEFAULT_HUB_SOURCES,
  active,
  progress,
  approve = false,
  approved,
  onApprove,
  colors,
  autoplay = true,
  seed = 1,
  className,
}: IsoPulseBlocksProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const rootRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [internalApproved, setInternalApproved] = useState(false);
  const isApproved = approved !== undefined ? approved : internalApproved;
  const [announcement, setAnnouncement] = useState("");
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const stepsPalette = useMemo(() => resolveStepsPalette(colors), [colors]);
  const hubPalette = useMemo(() => resolveHubPalette(colors), [colors]);
  const stepsScene = useMemo(() => buildStepsScene(blocks), [blocks]);
  const hubScene = useMemo(() => buildHubScene(sources), [sources]);

  const initialStepHeights = useMemo(
    () =>
      computeStepTargetHeights(stepsScene, {
        beat: 0,
        active,
        progress,
        approve,
        approved: isApproved,
        waveElapsedSec: isApproved ? 2.5 : -1,
        hoveredId: null,
        seed,
      }),
    [stepsScene, active, progress, approve, isApproved, seed],
  );

  // DOM refs for direct per-frame SVG mutation (zero React re-renders during animation).
  const leftRefs = useRef<(SVGPathElement | null)[]>([]);
  const rightRefs = useRef<(SVGPathElement | null)[]>([]);
  const topRefs = useRef<(SVGPathElement | null)[]>([]);
  const topOverlayRefs = useRef<(SVGGElement | null)[]>([]);
  const stepDotRefs = useRef<(SVGPathElement | null)[]>([]);

  const hubStreakRefs = useRef<(SVGPathElement | null)[]>([]);
  const hubGlowRefs = useRef<(SVGPathElement | null)[]>([]);
  const hubSparkRefs = useRef<(SVGCircleElement | null)[]>([]);
  const hubKnobRefs = useRef<(SVGCircleElement | null)[]>([]);
  const hubHaloRefs = useRef<(SVGCircleElement | null)[]>([]);
  const hubDotRefs = useRef<(SVGPathElement | null)[]>([]);

  const animConfigRef = useRef({
    scene,
    active,
    progress,
    approve,
    approved: isApproved,
    autoplay,
    seed,
    hoveredId,
    stepsScene,
    stepsPalette,
    hubScene,
  });

  const waveStartTimeRef = useRef<number>(-1);
  const prevApprovedRef = useRef<boolean>(isApproved);
  const wakeRef = useRef<() => void>(() => {});
  const triggerHubSourceRef = useRef<(sourceIndex: number) => void>(() => {});

  useEffect(() => {
    const prevApproved = prevApprovedRef.current;
    prevApprovedRef.current = isApproved;
    if (isApproved && !prevApproved) {
      waveStartTimeRef.current = performance.now();
    } else if (!isApproved && prevApproved) {
      waveStartTimeRef.current = -1;
    }
    animConfigRef.current = {
      scene,
      active,
      progress,
      approve,
      approved: isApproved,
      autoplay,
      seed,
      hoveredId,
      stepsScene,
      stepsPalette,
      hubScene,
    };
    wakeRef.current();
  }, [scene, active, progress, approve, isApproved, autoplay, seed, hoveredId, stepsScene, stepsPalette, hubScene]);

  // Responsive SVG viewBox crop on narrow (< 460px) containers without hydration mismatch.
  useEffect(() => {
    const root = rootRef.current;
    const svg = svgRef.current;
    if (!root || !svg) return;

    const applyViewBox = (width: number) => {
      const compact = width > 0 && width < 460;
      const vb = compact
        ? scene === "steps"
          ? stepsScene.mobileViewBox
          : hubScene.mobileViewBox
        : `0 0 ${VB_W} ${VB_H}`;
      svg.setAttribute("viewBox", vb);
    };

    applyViewBox(root.clientWidth);
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? root.clientWidth;
      applyViewBox(w);
    });
    ro.observe(root);
    return () => ro.disconnect();
  }, [scene, stepsScene.mobileViewBox, hubScene.mobileViewBox]);

  // Single rAF loop handling `steps` springs and `hub` pulses; pauses offscreen, hidden, idle, and reduced-motion.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const mq = typeof window !== "undefined" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    let reduced = mq?.matches ?? false;
    let visible = true;
    let hidden = typeof document !== "undefined" ? document.hidden : false;
    let rafId = 0;
    let lastTs = 0;

    let stepHeights = stepsScene.items.map((_, i) => initialStepHeights[i] ?? H_FLOOR);
    let stepVels = new Array<number>(stepsScene.items.length).fill(0);
    let beatElapsed = 0;
    let beatCount = 0;
    let dotElapsed = 0;
    let dotStep = 0;

    interface ActivePulse {
      routeIdx: number;
      progress: number;
      arrived: boolean;
    }
    let activePulses: ActivePulse[] = [];
    const knobEnergy = new Float32Array(7);
    let hubBeatElapsed = 0;
    let hubSourceCursor = 0;
    let hubDotStep = 0;
    const hubRng = createRandom(seed + 31);

    const applyStepsDOM = () => {
      const cfg = animConfigRef.current;
      const sc = cfg.stepsScene;
      const pal = cfg.stepsPalette;
      const n = sc.items.length;
      for (let i = 0; i < n; i++) {
        const it = sc.items[i];
        const h = stepHeights[i] ?? it.initialHeight;
        const isFloor = it.tone === "floor";
        const color = it.tone === "accent" ? pal.accent : it.tone === "muted" ? pal.muted : pal.floor;
        const faces = blockFacePaths(sc.cam, it.wx, it.wy, h, isFloor, color, isFloor ? pal.floorEdge : undefined, 0.65);
        if (faces.left && leftRefs.current[i]) leftRefs.current[i]!.setAttribute("d", faces.left.d);
        if (faces.right && rightRefs.current[i]) rightRefs.current[i]!.setAttribute("d", faces.right.d);
        if (faces.top && topRefs.current[i]) topRefs.current[i]!.setAttribute("d", faces.top.d);
        const overlay = topOverlayRefs.current[i];
        if (overlay) {
          const dy = -(h - it.initialHeight) * STEPS_Z_TO_Y;
          overlay.setAttribute("transform", `translate(0 ${fmt(dy)})`);
        }
      }
      for (let d = 0; d < 6; d++) {
        const el = stepDotRefs.current[d];
        if (el) el.setAttribute("opacity", fmt(dotOpacity(d, dotStep)));
      }
    };

    const applyHubDOM = () => {
      const cfg = animConfigRef.current;
      const hsc = cfg.hubScene;
      for (let r = 0; r < hsc.routes.length; r++) {
        const route = hsc.routes[r];
        const streak = hubStreakRefs.current[r];
        const glow = hubGlowRefs.current[r];
        const spark = hubSparkRefs.current[r];
        const pulse = activePulses.find((p) => p.routeIdx === r && !p.arrived);
        if (!pulse || route.totalLen <= 1) {
          if (streak) streak.setAttribute("opacity", "0");
          if (glow) glow.setAttribute("opacity", "0");
          if (spark) spark.setAttribute("opacity", "0");
          continue;
        }
        const segLen = Math.min(58, route.totalLen * 0.34);
        const headDist = pulse.progress * (route.totalLen + segLen);
        const offset = segLen - headDist;
        const fade = pulse.progress < 0.08 ? pulse.progress / 0.08 : pulse.progress > 0.9 ? (1 - pulse.progress) / 0.1 : 1;
        const dash = `${fmt(segLen)} ${fmt(route.totalLen + segLen + 40)}`;
        if (streak) {
          streak.setAttribute("stroke-dasharray", dash);
          streak.setAttribute("stroke-dashoffset", fmt(offset));
          streak.setAttribute("opacity", fmt(fade * 0.96));
        }
        if (glow) {
          glow.setAttribute("stroke-dasharray", dash);
          glow.setAttribute("stroke-dashoffset", fmt(offset));
          glow.setAttribute("opacity", fmt(fade * 0.38));
        }
        if (spark) {
          const sparkT = headDist / route.totalLen;
          if (sparkT <= 1) {
            const pt = samplePolyline(route.pts2, route.totalLen, sparkT);
            spark.setAttribute("cx", fmt(pt[0]));
            spark.setAttribute("cy", fmt(pt[1]));
            spark.setAttribute("opacity", fmt(fade));
          } else {
            spark.setAttribute("opacity", "0");
          }
        }
      }
      for (let k = 0; k < hsc.knobs.length; k++) {
        const e = knobEnergy[k] ?? 0;
        const knob = hubKnobRefs.current[k];
        const halo = hubHaloRefs.current[k];
        if (knob) knob.setAttribute("r", fmt(HUB_KNOB_BASE_R + (HUB_KNOB_PEAK_R - HUB_KNOB_BASE_R) * e));
        if (halo) {
          halo.setAttribute("r", fmt(HUB_KNOB_BASE_R + 13 * (1 - e * 0.55)));
          halo.setAttribute("opacity", fmt(e * 0.58));
        }
      }
      for (let d = 0; d < 6; d++) {
        const el = hubDotRefs.current[d];
        if (el) el.setAttribute("opacity", fmt(dotOpacity(d, hubDotStep)));
      }
    };

    const launchHubPulse = (routeIdx: number) => {
      const hsc = animConfigRef.current.hubScene;
      const route = hsc.routes[routeIdx];
      if (!route || !route.connected) return;
      activePulses = activePulses.filter((p) => p.routeIdx !== routeIdx);
      activePulses.push({ routeIdx, progress: 0, arrived: false });
      schedule();
    };

    const schedule = () => {
      if (rafId || !visible || hidden) return;
      lastTs = 0;
      rafId = requestAnimationFrame(tick);
    };

    const snapReduced = () => {
      const cfg = animConfigRef.current;
      if (cfg.scene === "steps") {
        const waveSec = waveStartTimeRef.current >= 0 ? 2.5 : -1;
        stepHeights = computeStepTargetHeights(cfg.stepsScene, {
          beat: 0,
          active: cfg.active,
          progress: cfg.progress,
          approve: cfg.approve,
          approved: cfg.approved,
          waveElapsedSec: waveSec,
          hoveredId: cfg.hoveredId,
          seed: cfg.seed,
        });
        stepVels = new Array<number>(stepHeights.length).fill(0);
        applyStepsDOM();
      } else {
        activePulses = [];
        knobEnergy.fill(0);
        applyHubDOM();
      }
    };

    const tick = (ts: number) => {
      rafId = 0;
      if (!visible || hidden) return;
      if (reduced) {
        snapReduced();
        return;
      }

      const dt = lastTs === 0 ? 1 / 60 : Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      const cfg = animConfigRef.current;

      if (cfg.scene === "steps") {
        const sc = cfg.stepsScene;
        if (stepHeights.length !== sc.items.length) {
          stepHeights = sc.items.map((it) => it.initialHeight);
          stepVels = new Array<number>(sc.items.length).fill(0);
        }

        const autoRunning = cfg.autoplay && cfg.active === undefined && cfg.progress === undefined;
        if (autoRunning) {
          beatElapsed += dt * 1000;
          if (beatElapsed >= STEP_MS) {
            beatElapsed %= STEP_MS;
            beatCount++;
          }
          dotElapsed += dt * 1000;
          if (dotElapsed >= 420) {
            dotElapsed %= 420;
            dotStep = (dotStep + 1) % 6;
          }
        }

        const waveSec = waveStartTimeRef.current >= 0 ? (ts - waveStartTimeRef.current) / 1000 : -1;
        const targets = computeStepTargetHeights(sc, {
          beat: beatCount,
          active: cfg.active,
          progress: cfg.progress,
          approve: cfg.approve,
          approved: cfg.approved,
          waveElapsedSec: waveSec,
          hoveredId: cfg.hoveredId,
          seed: cfg.seed,
        });

        let moving = autoRunning || (waveSec >= 0 && waveSec < 2.2);
        const stiffness = 240;
        const damping = 22;

        for (let i = 0; i < sc.items.length; i++) {
          const target = targets[i] ?? H_FLOOR;
          const x = stepHeights[i];
          const v = stepVels[i];
          const acc = (target - x) * stiffness - v * damping;
          const nextV = v + acc * dt;
          const nextX = x + nextV * dt;
          stepHeights[i] = nextX;
          stepVels[i] = nextV;
          if (Math.abs(target - nextX) > 0.08 || Math.abs(nextV) > 0.08) {
            moving = true;
          } else {
            stepHeights[i] = target;
            stepVels[i] = 0;
          }
        }

        applyStepsDOM();
        if (moving) rafId = requestAnimationFrame(tick);
      } else {
        const hsc = cfg.hubScene;
        const connectedIndices = hsc.routes
          .map((r, i) => (r.connected ? i : -1))
          .filter((i) => i >= 0);

        const autoRunning = cfg.autoplay && connectedIndices.length > 0 && cfg.active === undefined;
        if (autoRunning) {
          hubBeatElapsed += dt * 1000;
          if (hubBeatElapsed >= STEP_MS) {
            hubBeatElapsed %= STEP_MS;
            const pickIdx =
              connectedIndices.length === 1
                ? connectedIndices[0]
                : connectedIndices[(hubSourceCursor++ + hubRng.int(0, 1)) % connectedIndices.length];
            launchHubPulse(pickIdx);
          }
        } else if (cfg.active !== undefined && activePulses.length === 0 && connectedIndices.length > 0) {
          let targetRoute = -1;
          if (typeof cfg.active === "string") {
            targetRoute = hsc.routes.findIndex((r) => r.source.id === cfg.active);
          } else if (typeof cfg.active === "number" && Number.isFinite(cfg.active)) {
            targetRoute = clamp(Math.round(cfg.active), 0, Math.max(0, hsc.routes.length - 1));
          }
          if (targetRoute >= 0 && hsc.routes[targetRoute]?.connected) {
            hubBeatElapsed += dt * 1000;
            if (hubBeatElapsed >= STEP_MS) {
              hubBeatElapsed %= STEP_MS;
              launchHubPulse(targetRoute);
            }
          }
        }

        let moving = autoRunning || cfg.active !== undefined;
        for (const p of activePulses) {
          p.progress += dt / 0.72;
          if (p.progress >= 1 && !p.arrived) {
            p.arrived = true;
            const kIdx = hsc.routes[p.routeIdx]?.knobIdx ?? 0;
            knobEnergy[kIdx] = 1;
            hubDotStep = (hubDotStep + 1) % 6;
          }
        }
        activePulses = activePulses.filter((p) => !p.arrived);
        if (activePulses.length > 0) moving = true;

        for (let k = 0; k < knobEnergy.length; k++) {
          if (knobEnergy[k] > 0.01) {
            knobEnergy[k] *= Math.exp(-dt * 4.5);
            moving = true;
          } else {
            knobEnergy[k] = 0;
          }
        }

        applyHubDOM();
        if (moving) rafId = requestAnimationFrame(tick);
      }
    };

    triggerHubSourceRef.current = (sourceIdx: number) => {
      if (reduced) {
        hubDotStep = (hubDotStep + 1) % 6;
        applyHubDOM();
        return;
      }
      launchHubPulse(sourceIdx);
    };

    wakeRef.current = () => {
      if (reduced) {
        snapReduced();
        return;
      }
      schedule();
    };

    if (scene === "hub" && !reduced && autoplay && hubScene.routes.some((r) => r.connected)) {
      const firstConn = hubScene.routes.findIndex((r) => r.connected);
      if (firstConn >= 0) launchHubPulse(firstConn);
    } else if (!reduced) {
      schedule();
    } else {
      snapReduced();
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

    const onMotionChange = (e: MediaQueryListEvent) => {
      reduced = e.matches;
      if (reduced) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        snapReduced();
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
    mq?.addEventListener("change", onMotionChange);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      io?.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      mq?.removeEventListener("change", onMotionChange);
      wakeRef.current = () => {};
      triggerHubSourceRef.current = () => {};
    };
  }, [scene, stepsScene, hubScene, initialStepHeights, autoplay, seed]);

  const handleApprove = useCallback(() => {
    if (!approve && !onApprove) return;
    if (approved === undefined) {
      setInternalApproved((prev) => {
        const next = !prev;
        setAnnouncement(next ? "Step approved." : "Approval reset.");
        return next;
      });
    } else {
      setAnnouncement(approved ? "Step confirmed." : "Approval requested.");
    }
    onApprove?.();
  }, [approve, approved, onApprove]);

  const accentItem = stepsScene.accentIndex >= 0 ? stepsScene.items[stepsScene.accentIndex] : null;
  const accentLabel = accentItem?.block.label ?? "Approve";
  const showApproveButton = scene === "steps" && (approve || Boolean(onApprove));
  const labeledBlocks = stepsScene.items.filter((it) => Boolean(it.block.label));

  return (
    <div
      ref={rootRef}
      className={cn(
        "@container relative w-full overflow-hidden rounded-2xl select-none",
        scene === "steps" ? "border border-border/60" : "",
        className,
      )}
      style={{
        backgroundColor: scene === "steps" ? stepsPalette.background : hubPalette.background,
      }}
    >
      {/* Decorative SVG art stage */}
      <svg
        ref={svgRef}
        aria-hidden="true"
        viewBox={`0 0 ${VB_W} ${VB_H}`}
        className="block aspect-[16/10] @max-[460px]:aspect-[4/3] w-full h-auto"
        onPointerLeave={() => setHoveredId(null)}
        onPointerCancel={() => setHoveredId(null)}
      >
        {scene === "steps" ? (
          <>
            <defs>
              <radialGradient id={`${uid}-floor-fade`} cx="58%" cy="60%" r="63%" fx="58%" fy="60%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
                <stop offset="56%" stopColor="#ffffff" stopOpacity="0.95" />
                <stop offset="84%" stopColor="#ffffff" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
              </radialGradient>
              <mask
                id={`${uid}-floor-mask`}
                maskUnits="userSpaceOnUse"
                x="0"
                y="0"
                width={VB_W}
                height={VB_H}
              >
                <rect x="0" y="0" width={VB_W} height={VB_H} fill={`url(#${uid}-floor-fade)`} />
              </mask>
            </defs>

            {stepsScene.items.map((item, i) => {
              const h = initialStepHeights[i] ?? item.initialHeight;
              const isFloor = item.tone === "floor";
              const isAccent = item.tone === "accent";
              const color = isAccent
                ? stepsPalette.accent
                : item.tone === "muted"
                  ? stepsPalette.muted
                  : stepsPalette.floor;
              const faces = blockFacePaths(
                stepsScene.cam,
                item.wx,
                item.wy,
                h,
                isFloor,
                color,
                isFloor ? stepsPalette.floorEdge : undefined,
                0.65,
              );
              const leftProps = faces.left ? solidFaceProps(faces.left) : null;
              const rightProps = faces.right ? solidFaceProps(faces.right) : null;
              const topProps = faces.top ? solidFaceProps(faces.top) : null;

              const isHovered = hoveredId === item.block.id;
              const canApproveClick = isAccent && (approve || Boolean(onApprove));
              const topCenter: Vec3 = [item.wx, item.wy, isFloor ? 0 : item.initialHeight];
              const dots = isAccent
                ? buildSixDots(stepsScene.cam, topCenter, STEPS_TILE * 0.255, STEPS_TILE * 0.088, "top")
                : null;
              const labelTransform = item.block.label
                ? isoFaceTransform(stepsScene.cam, topCenter, [0, 1, 0], [1, 0, 0])
                : undefined;

              return (
                <g
                  key={item.block.id}
                  mask={isFloor ? `url(#${uid}-floor-mask)` : undefined}
                  className={cn(
                    !item.inMobileCore && "@max-[460px]:hidden",
                    (canApproveClick || Boolean(item.block.label) || !isFloor) && "cursor-pointer",
                  )}
                  onPointerEnter={() => setHoveredId(item.block.id)}
                  onPointerLeave={() => setHoveredId((prev) => (prev === item.block.id ? null : prev))}
                  onClick={canApproveClick ? handleApprove : undefined}
                >
                  {leftProps ? (
                    <path
                      ref={(el) => {
                        leftRefs.current[i] = el;
                      }}
                      {...leftProps}
                    />
                  ) : null}
                  {rightProps ? (
                    <path
                      ref={(el) => {
                        rightRefs.current[i] = el;
                      }}
                      {...rightProps}
                    />
                  ) : null}
                  {topProps ? (
                    <path
                      ref={(el) => {
                        topRefs.current[i] = el;
                      }}
                      {...topProps}
                    />
                  ) : null}

                  {dots || item.block.label ? (
                    <g
                      ref={(el) => {
                        topOverlayRefs.current[i] = el;
                      }}
                      transform={`translate(0 ${fmt(-(h - item.initialHeight) * STEPS_Z_TO_Y)})`}
                      className="pointer-events-none"
                    >
                      {dots && !isHovered
                        ? dots.map((dPath, dIdx) => (
                            <path
                              key={dIdx}
                              ref={(el) => {
                                stepDotRefs.current[dIdx] = el;
                              }}
                              d={dPath}
                              fill={stepsPalette.signal}
                              opacity={dotOpacity(dIdx, 0)}
                            />
                          ))
                        : null}

                      {item.block.label && isHovered && labelTransform ? (
                        <g transform={labelTransform}>
                          <text
                            textAnchor="middle"
                            dominantBaseline="central"
                            fontSize="10.5"
                            fontWeight="600"
                            letterSpacing="0.02em"
                            fill={isAccent ? stepsPalette.signal : stepsPalette.labelText}
                          >
                            {item.block.label}
                          </text>
                        </g>
                      ) : null}
                    </g>
                  ) : null}
                </g>
              );
            })}
          </>
        ) : (
          <>
            <defs>
              <radialGradient id={`${uid}-hub-fade`} cx="50%" cy="62%" r="54%" fx="50%" fy="62%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
                <stop offset="62%" stopColor="#ffffff" stopOpacity="0.82" />
                <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
              </radialGradient>
              <mask
                id={`${uid}-hub-mask`}
                maskUnits="userSpaceOnUse"
                x="0"
                y="0"
                width={VB_W}
                height={VB_H}
              >
                <rect x="0" y="0" width={VB_W} height={VB_H} fill={`url(#${uid}-hub-fade)`} />
              </mask>
            </defs>

            {/* Generous fading isometric floor grid */}
            <g mask={`url(#${uid}-hub-mask)`}>
              {hubScene.gridLines.map((line, idx) => (
                <line
                  key={idx}
                  x1={fmt(line.x1)}
                  y1={fmt(line.y1)}
                  x2={fmt(line.x2)}
                  y2={fmt(line.y2)}
                  stroke={hubPalette.grid}
                  strokeOpacity={0.22}
                  strokeWidth={1}
                />
              ))}
            </g>

            {/* Source guide lines along the floor and up the cube edge */}
            {hubScene.routes.map((route) => (
              <path
                key={`route-${route.source.id}`}
                d={route.d}
                fill="none"
                stroke={hubPalette.signal}
                strokeWidth={1.15}
                strokeOpacity={route.connected ? 0.34 : 0.42}
                strokeDasharray={route.connected ? undefined : "4 4"}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}

            {/* Floor source icons lying flat in true isometric perspective */}
            {hubScene.routes.map((route, idx) => {
              const iconTf = isoFaceTransform(hubScene.cam, route.tileCenter, [0, 1, 0], [1, 0, 0]);
              return (
                <g
                  key={`src-${route.source.id}`}
                  transform={iconTf}
                  className={cn(route.connected ? "cursor-pointer" : "opacity-55")}
                  onPointerEnter={() => {
                    setHoveredId(route.source.id);
                    if (route.connected) triggerHubSourceRef.current(idx);
                  }}
                  onPointerLeave={() => setHoveredId((prev) => (prev === route.source.id ? null : prev))}
                  onClick={() => {
                    if (route.connected) triggerHubSourceRef.current(idx);
                  }}
                >
                  <rect x="-34" y="-34" width="68" height="68" fill="transparent" />
                  {renderFloorIconGlyph(route.source.icon, hubPalette.signal)}
                </g>
              );
            })}

            {/* Translucent frosted cube faces */}
            {hubScene.cubeFaces.map((face, i) => {
              const opacity = face.shade === "top" ? 0.24 : face.shade === "left" ? 0.14 : 0.08;
              return <path key={i} d={face.d} fill={hubPalette.signal} fillOpacity={opacity} stroke="none" />;
            })}

            {/* Six perspective dots on the front-left vertical face */}
            <g>
              {hubScene.sixDots.map((dPath, dIdx) => (
                <path
                  key={dIdx}
                  ref={(el) => {
                    hubDotRefs.current[dIdx] = el;
                  }}
                  d={dPath}
                  fill={hubPalette.signal}
                  opacity={dotOpacity(dIdx, 0)}
                />
              ))}
            </g>

            {/* Crisp outer wireframe edges */}
            <g fill="none" stroke={hubPalette.signal} strokeOpacity={0.85} strokeWidth={1.3} strokeLinejoin="round">
              {hubScene.frontEdges.map((dPath, i) => (
                <path key={i} d={dPath} />
              ))}
            </g>

            {/* Animated light streaks + sparks climbing floor lines and vertical cube edges */}
            {hubScene.routes.map((route, idx) =>
              route.connected ? (
                <g key={`pulse-${route.source.id}`} className="pointer-events-none">
                  <path
                    ref={(el) => {
                      hubGlowRefs.current[idx] = el;
                    }}
                    d={route.d}
                    fill="none"
                    stroke={hubPalette.signal}
                    strokeWidth={5.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={0}
                  />
                  <path
                    ref={(el) => {
                      hubStreakRefs.current[idx] = el;
                    }}
                    d={route.d}
                    fill="none"
                    stroke={hubPalette.signal}
                    strokeWidth={2.4}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={0}
                  />
                  <circle
                    ref={(el) => {
                      hubSparkRefs.current[idx] = el;
                    }}
                    cx={0}
                    cy={0}
                    r={3.4}
                    fill={hubPalette.signal}
                    opacity={0}
                  />
                </g>
              ) : null,
            )}

            {/* Seven visible corner knobs with pulse halos */}
            {hubScene.knobs.map((knob, kIdx) => (
              <g key={kIdx}>
                <circle
                  ref={(el) => {
                    hubHaloRefs.current[kIdx] = el;
                  }}
                  cx={fmt(knob.x)}
                  cy={fmt(knob.y)}
                  r={HUB_KNOB_BASE_R}
                  fill="none"
                  stroke={hubPalette.signal}
                  strokeWidth={1.3}
                  opacity={0}
                />
                <circle
                  ref={(el) => {
                    hubKnobRefs.current[kIdx] = el;
                  }}
                  cx={fmt(knob.x)}
                  cy={fmt(knob.y)}
                  r={HUB_KNOB_BASE_R}
                  fill={hubPalette.signal}
                />
              </g>
            ))}
          </>
        )}
      </svg>

      {/* Real accessible approval control beside the accent block when approve/onApprove is used */}
      {showApproveButton ? (
        <div className="absolute right-4 bottom-4 z-10">
          <button
            type="button"
            onClick={handleApprove}
            aria-pressed={approve ? isApproved : undefined}
            className={cn(
              "inline-flex min-h-11 min-w-11 items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium tracking-tight shadow-xs transition-colors",
              "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
              isApproved
                ? "border-border bg-background text-foreground hover:bg-muted"
                : "border-transparent bg-foreground text-background hover:opacity-90",
            )}
          >
            <span
              aria-hidden="true"
              className="size-2 rounded-full"
              style={{ backgroundColor: colors?.accent ?? DEFAULT_ACCENT_HEX }}
            />
            {isApproved ? "Approved" : accentLabel}
          </button>
        </div>
      ) : null}

      {/* Accessible text list of block/source labels outside aria-hidden SVG */}
      {scene === "steps" && labeledBlocks.length > 0 ? (
        <ul className="sr-only" aria-label="Workflow steps">
          {labeledBlocks.map((item) => (
            <li key={item.block.id}>
              {item.block.label}
              {item.tone === "accent" && approve ? (isApproved ? " (approved)" : " (awaiting approval)") : ""}
            </li>
          ))}
        </ul>
      ) : null}

      {scene === "hub" && sources.length > 0 ? (
        <ul className="sr-only" aria-label="Connected tool sources">
          {sources.map((src) => (
            <li key={src.id}>
              {src.label} ({src.connected === false ? "disconnected" : "connected"})
            </li>
          ))}
        </ul>
      ) : null}

      <span className="sr-only" aria-live="polite">
        {announcement}
      </span>
    </div>
  );
}
