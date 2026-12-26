"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { Loader2 } from "lucide-react";
import {
  createCamera,
  fmt,
  isoPathProps,
  project,
  tube,
  type IsoPalette,
  type IsoPath,
  type Vec2,
  type Vec3,
} from "@/lib/iso-line";
import {
  buildConnectors,
  CONNECTOR_DEFAULT_GAP,
  connectorAxisVector,
} from "@/lib/iso-parts/connectors";
import { duration } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** Connection lifecycle state of `PlugConnect`. */
export type PlugConnectState = "disconnected" | "connecting" | "connected" | "error";

/** Service endpoint shown beside one side of the connector pair. */
export interface PlugConnectService {
  /** Human-readable service name displayed beside the connector and used in button labels. */
  name: string;
  /** Optional mark or icon rendered alongside the service name. */
  icon?: ReactNode;
}

/** Optional status copy overrides for each connection state. */
export interface PlugConnectMessages {
  /** Status label while unplugged. @default "Disconnected" */
  disconnected?: string;
  /** Status label while `onConnect` is pending. @default "Connecting..." */
  connecting?: string;
  /** Status label once mated and connected. @default "Connected" */
  connected?: string;
  /** Fallback error message when `onConnect` rejects without a message or `state="error"` is set externally. @default "Connection refused" */
  error?: string;
}

export interface PlugConnectProps
  extends Omit<
    ComponentProps<"div">,
    "children" | "defaultValue" | "onDrag" | "onDragStart" | "onDragEnd" | "onAnimationStart"
  > {
  /** Controlled connection state. Pair with `onStateChange` to drive state externally. */
  state?: PlugConnectState;
  /** Initial connection state when uncontrolled. @default "disconnected" */
  defaultState?: PlugConnectState;
  /** Called whenever the component moves to a new state. */
  onStateChange?: (state: PlugConnectState) => void;
  /** Source service shown on the sliding cable-plug side. @default { name: "Lumivo" } */
  from?: PlugConnectService;
  /** Destination service shown on the stationary socket side. @default { name: "Corvane" } */
  to?: PlugConnectService;
  /** Runs when the plug snaps in or the Connect button is activated. Return a Promise to stay in `connecting` until it resolves or rejects. */
  onConnect?: () => void | Promise<unknown>;
  /** Called when the user pulls a connected plug out or presses Disconnect. */
  onDisconnect?: () => void | Promise<unknown>;
  /** Number of populated pins and cables on the eight-bay connector (1 to 8). @default 8 */
  pins?: number;
  /** Stroke and shadow ink color for the isometric line drawing. Defaults to a theme-aware ink color. */
  ink?: string;
  /** Body fill color for lit connector faces and cables. Defaults to a theme-aware hardware fill. */
  body?: string;
  /** Custom status labels for each connection state. */
  messages?: PlugConnectMessages;
  /** Optional error detail shown in the `error` state when controlling state externally. */
  errorMessage?: string;
}

/* ----------------------------------------------------------------------------------- constants */

const VIEW_W = 560;
const VIEW_H = 380;
const CAM = createCamera({ scale: 1.84, origin: [276, 204] });
const CABLE_LENGTH = 260;
const CABLE_WIDTH = 9.8;
const BASE_SCENE = buildConnectors(CAM, {
  plugOffset: 0,
  latchPress: 0,
  cableSag: 26,
  cableLength: CABLE_LENGTH,
});
const AXIS_2D = connectorAxisVector(CAM);
const TRAVEL_PX = BASE_SCENE.travelPx;

/** SVG-unit distances for magnetic snap, snap recoil, error ejection and pull resistance. */
const SNAP_THRESHOLD_PX = 28;
const RECOIL_PX = 6;
const ERROR_POPOUT_PX = 40;
const DISCONNECT_PULL_PX = 50;
const DISCONNECT_RESISTANCE = 0.28;
const LATCH_DROP_PX = 3.8;

const SNAP_THRESHOLD_OFFSET = 1 - SNAP_THRESHOLD_PX / TRAVEL_PX;
const RECOIL_OFFSET = RECOIL_PX / TRAVEL_PX;
const ERROR_OFFSET = Math.max(0.15, 1 - ERROR_POPOUT_PX / TRAVEL_PX);

const BUTTON_CONNECT_MS = 700;
const BUTTON_DISCONNECT_MS = 420;
const DEFAULT_CONNECT_DELAY_MS = 520;
const SUCCESS_WAVE_DURATION = 1.05;
const TOUCH_DEADZONE_PX = 6;

const DEFAULT_FROM: PlugConnectService = { name: "Lumivo" };
const DEFAULT_TO: PlugConnectService = { name: "Corvane" };
const SVG_PALETTE: IsoPalette = { body: "var(--pc-body)", ink: "var(--pc-ink)" };

/** Symmetrical center-out order for populating 1..8 pins across the 2x4 bay matrix. */
const PIN_FILL_ORDER = [1, 5, 2, 6, 0, 4, 3, 7] as const;

const LENS_COLOR: Record<PlugConnectState, string> = {
  disconnected: "#8b99a8",
  connecting: "#f59e0b",
  connected: "#22c55e",
  error: "#ef4444",
};
const LENS_AMBER_DIM = "#a16207";
const PULSE_AMBER = "#f59e0b";
const PULSE_GREEN = "#16a34a";

/** Fixed left-side cable endpoints indexed by cable index (0..7) so cables flex as the plug slides. */
const FIXED_CABLE_ENDS: readonly Vec3[] = (() => {
  const ends: Vec3[] = new Array(8);
  for (const cable of BASE_SCENE.cables) {
    ends[cable.index] = cable.points[3];
  }
  return ends;
})();

/** Generous hit box around the plug housing and latch in offset=0 SVG space (> 95x85 CSS px at 320px wide). */
const PLUG_HIT_BOUNDS = (() => {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const path of [...BASE_SCENE.plug.paths, ...BASE_SCENE.latch.paths]) {
    const nums = path.d.match(/-?\d+(?:\.\d+)?/g);
    if (!nums) continue;
    for (let i = 0; i + 1 < nums.length; i += 2) {
      const x = Number(nums[i]);
      const y = Number(nums[i + 1]);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  const pad = 16;
  return {
    x: fmt(minX - pad),
    y: fmt(minY - pad),
    width: fmt(maxX - minX + pad * 2),
    height: fmt(maxY - minY + pad * 2),
  };
})();

/* ---------------------------------------------------------------------------- pure math helpers */

const clamp = (value: number, lo: number, hi: number): number =>
  value < lo ? lo : value > hi ? hi : value;

const easeOutCubic = (t: number): number => 1 - Math.pow(1 - clamp(t, 0, 1), 3);

const easeInOutCubic = (t: number): number => {
  const u = clamp(t, 0, 1);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
};

function activePinSet(count: number): Set<number> {
  const clamped = Math.max(1, Math.min(8, Math.round(count)));
  return new Set<number>(PIN_FILL_ORDER.slice(0, clamped));
}

function restingOffsetFor(state: PlugConnectState): number {
  if (state === "connecting" || state === "connected") return 1;
  if (state === "error") return ERROR_OFFSET;
  return 0;
}

function restingLatchFor(state: PlugConnectState): number {
  return state === "connecting" || state === "connected" ? 1 : 0;
}

function cableControlTargets(
  baseP0: Vec3,
  fixedP3: Vec3,
  row: number,
  col: number,
  offset: number,
): { p0: Vec3; p1: Vec3; p2: Vec3; p3: Vec3 } {
  const shiftY = offset * CONNECTOR_DEFAULT_GAP;
  const p0: Vec3 = [baseP0[0], baseP0[1] + shiftY, baseP0[2]];
  const sag = 26 - 14 * clamp(offset, 0, 1) + (offset < 0 ? -offset * 10 : 0);
  const sagScale = sag / 26;
  const colBias = 3 - col;
  const spanY = fixedP3[1] - p0[1];
  const p1: Vec3 = [p0[0] - 1.5, p0[1] + spanY * 0.16, p0[2] - 0.5];
  const p2: Vec3 = [
    p0[0] - 26 - colBias * 5.5,
    p0[1] + spanY * 0.52,
    p0[2] + (row === 1 ? 8 : 1) * sagScale - colBias * 1.2,
  ];
  return { p0, p1, p2, p3: fixedP3 };
}

/** Centripetal Catmull-Rom sampler matching `iso-line.ts` so pulses ride dead-center inside cables. */
function sampleCatmull3D(points: readonly Vec3[], samples: number): Vec3[] {
  const n = points.length;
  if (n < 2) return points.slice();
  const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
  const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
  const ext: Vec3[] = [
    sub(scale(points[0], 2), points[1]),
    ...points,
    sub(scale(points[n - 1], 2), points[n - 2]),
  ];
  const segs = n - 1;
  const per = Math.max(4, Math.round(samples / segs));
  const distPow = (a: Vec3, b: Vec3) =>
    Math.pow(Math.max(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), 1e-4), 0.5);
  const out: Vec3[] = [];
  for (let i = 0; i < segs; i++) {
    const [p0, p1, p2, p3] = [ext[i], ext[i + 1], ext[i + 2], ext[i + 3]];
    const t1 = distPow(p0, p1);
    const t2 = t1 + distPow(p1, p2);
    const t3 = t2 + distPow(p2, p3);
    for (let j = i === 0 ? 0 : 1; j <= per; j++) {
      const t = t1 + (j / per) * (t2 - t1);
      const a1 = lerp(p0, p1, t / t1);
      const a2 = lerp(p1, p2, (t - t1) / (t2 - t1));
      const a3 = lerp(p2, p3, (t - t2) / (t3 - t2));
      out.push(
        lerp(lerp(a1, a2, t / t2), lerp(a2, a3, (t - t1) / (t3 - t1)), (t - t1) / (t2 - t1)),
      );
    }
  }
  return out;
}

/** Projects a cable's 3D points into a 2D centerline ordered from left edge (`p3`) to grommet (`p0`). */
function buildCenterline2D(points: readonly Vec3[]): Vec2[] {
  const pts3 = sampleCatmull3D(points, 24);
  const out: Vec2[] = [];
  for (let i = pts3.length - 1; i >= 0; i--) {
    const pr = project(CAM, pts3[i]);
    out.push([pr.x, pr.y]);
  }
  return out;
}

/** Extracts an SVG path slice `[uCenter - uSpan/2, uCenter + uSpan/2]` along a projected cable centerline. */
function sliceCenterline(pts2: readonly Vec2[], uCenter: number, uSpan: number): string {
  const m = pts2.length - 1;
  if (m < 1) return "";
  const u0 = Math.max(0, uCenter - uSpan / 2);
  const u1 = Math.min(1, uCenter + uSpan / 2);
  if (u1 - u0 < 0.01) return "";
  const sampleAt = (u: number): Vec2 => {
    const f = u * m;
    const i0 = Math.min(m, Math.floor(f));
    const i1 = Math.min(m, i0 + 1);
    const frac = f - i0;
    return [
      pts2[i0][0] + (pts2[i1][0] - pts2[i0][0]) * frac,
      pts2[i0][1] + (pts2[i1][1] - pts2[i0][1]) * frac,
    ];
  };
  const segs = 8;
  let d = "";
  for (let i = 0; i <= segs; i++) {
    const [x, y] = sampleAt(u0 + (u1 - u0) * (i / segs));
    d += `${i === 0 ? "M" : "L"}${fmt(x)} ${fmt(y)}`;
  }
  return d;
}

function clientToSvg(svg: SVGSVGElement, clientX: number, clientY: number): Vec2 {
  const ctm = svg.getScreenCTM();
  if (ctm) {
    const inv = ctm.inverse();
    return [
      clientX * inv.a + clientY * inv.c + inv.e,
      clientX * inv.b + clientY * inv.d + inv.f,
    ];
  }
  const rect = svg.getBoundingClientRect();
  const scaleX = rect.width > 0 ? VIEW_W / rect.width : 1;
  const scaleY = rect.height > 0 ? VIEW_H / rect.height : 1;
  return [(clientX - rect.left) * scaleX, (clientY - rect.top) * scaleY];
}

function extractErrorReason(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message.trim();
  }
  if (typeof error === "string" && error.trim().length > 0) {
    return error.trim();
  }
  return fallback;
}

function renderIsoPath(path: IsoPath, key: string, fillOverride?: string) {
  const attrs = isoPathProps(path, SVG_PALETTE);
  return (
    <path
      key={key}
      d={attrs.d}
      fill={fillOverride ?? attrs.fill}
      stroke={attrs.stroke}
      strokeWidth={attrs.strokeWidth}
      strokeLinecap={attrs.strokeLinecap}
      strokeLinejoin={attrs.strokeLinejoin}
      fillRule={attrs.fillRule}
    />
  );
}

/* ---------------------------------------------------------------------------- simulation types */

interface Spring3 {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

interface CableSim {
  index: number;
  row: number;
  col: number;
  id: string;
  baseP0: Vec3;
  fixedP3: Vec3;
  p1: Spring3;
  p2: Spring3;
  centerline: Vec2[];
}

interface PendingDrag {
  pointerId: number;
  pointerType: string;
  startClientX: number;
  startClientY: number;
  startSvgX: number;
  startSvgY: number;
  startOffset: number;
  startedSeated: boolean;
  brokeFree: boolean;
  locked: boolean;
}

interface SimState {
  plugPos: number;
  plugVel: number;
  plugTarget: number;
  latchPos: number;
  latchVel: number;
  latchTarget: number;
  snapPhase: "idle" | "recoil" | "settle";
  snapTimer: number;
  driveMode: null | "connect" | "disconnect";
  driveElapsed: number;
  driveDuration: number;
  driveStartPos: number;
  pulseClock: number;
  successWaveTime: number;
  dragging: boolean;
  geomDirty: boolean;
  cables: CableSim[];
}

interface InitialPose {
  offset: number;
  latch: number;
  lensFill: string;
  plugTransform: string;
  latchTransform: string;
  cables: readonly (readonly IsoPath[])[];
}

function buildInitialPose(state: PlugConnectState): InitialPose {
  const offset = restingOffsetFor(state);
  const latch = restingLatchFor(state);
  const tx = AXIS_2D[0] * offset * TRAVEL_PX;
  const ty = AXIS_2D[1] * offset * TRAVEL_PX;
  return {
    offset,
    latch,
    lensFill: LENS_COLOR[state],
    plugTransform: `translate(${fmt(tx)} ${fmt(ty)})`,
    latchTransform: `translate(${fmt(tx)} ${fmt(ty + latch * LATCH_DROP_PX)})`,
    cables: BASE_SCENE.cables.map((cable) => {
      const targets = cableControlTargets(
        cable.anchor,
        FIXED_CABLE_ENDS[cable.index],
        cable.row,
        cable.col,
        offset,
      );
      return tube(CAM, {
        points: [targets.p0, targets.p1, targets.p2, targets.p3],
        width: CABLE_WIDTH,
        startCap: "flat",
        endCap: "flat",
        detailLine: true,
        samples: 26,
        tag: cable.id,
      });
    }),
  };
}

function createCableSims(initialOffset: number): CableSim[] {
  return BASE_SCENE.cables.map((cable) => {
    const fixedP3 = FIXED_CABLE_ENDS[cable.index];
    const targets = cableControlTargets(cable.anchor, fixedP3, cable.row, cable.col, initialOffset);
    return {
      index: cable.index,
      row: cable.row,
      col: cable.col,
      id: cable.id,
      baseP0: cable.anchor,
      fixedP3,
      p1: { x: targets.p1[0], y: targets.p1[1], z: targets.p1[2], vx: 0, vy: 0, vz: 0 },
      p2: { x: targets.p2[0], y: targets.p2[1], z: targets.p2[2], vx: 0, vy: 0, vz: 0 },
      centerline: buildCenterline2D([targets.p0, targets.p1, targets.p2, targets.p3]),
    };
  });
}

function stepSpring1D(
  pos: number,
  vel: number,
  target: number,
  stiffness: number,
  damping: number,
  dt: number,
): [number, number] {
  const nextVel = vel + ((target - pos) * stiffness - vel * damping) * dt;
  const nextPos = pos + nextVel * dt;
  return [nextPos, nextVel];
}

function stepSpring3D(s: Spring3, target: Vec3, stiffness: number, damping: number, dt: number): boolean {
  const ax = (target[0] - s.x) * stiffness - s.vx * damping;
  const ay = (target[1] - s.y) * stiffness - s.vy * damping;
  const az = (target[2] - s.z) * stiffness - s.vz * damping;
  s.vx += ax * dt;
  s.vy += ay * dt;
  s.vz += az * dt;
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.z += s.vz * dt;
  const posErr = Math.abs(target[0] - s.x) + Math.abs(target[1] - s.y) + Math.abs(target[2] - s.z);
  const speed = Math.abs(s.vx) + Math.abs(s.vy) + Math.abs(s.vz);
  return posErr < 0.08 && speed < 0.18;
}

/* ---------------------------------------------------------------------------------- component */

/**
 * Isometric two-connector button for linking two services by dragging the sliding cable plug
 * into the stationary socket or pressing the plain action button.
 *
 * Dragging projects pointer movement onto the isometric mating axis in SVG units while leaving
 * vertical page scrolling intact on touch screens. Within 28 SVG units the plug magnetically snaps
 * with a 6-unit recoil and latch click; `connecting` runs amber cable pulses and a blinking status
 * light; success sweeps green across the cables; rejection pops the plug out 40 units in red.
 */
export function PlugConnect({
  state: controlledState,
  defaultState = "disconnected",
  onStateChange,
  from = DEFAULT_FROM,
  to = DEFAULT_TO,
  onConnect,
  onDisconnect,
  pins = 8,
  ink,
  body,
  messages,
  errorMessage,
  className,
  style,
  ...props
}: PlugConnectProps) {
  const isControlled = controlledState !== undefined;
  const [internalState, setInternalState] = useState<PlugConnectState>(defaultState);
  const currentState: PlugConnectState = isControlled ? controlledState : internalState;

  // Frozen initial SSR pose so React re-renders never overwrite live DOM transforms or cable paths.
  const [initialPose] = useState<InitialPose>(() => buildInitialPose(currentState));
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [drivingConnect, setDrivingConnect] = useState(false);

  const hintId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const stageGroupRef = useRef<SVGGElement>(null);
  const plugGroupRef = useRef<SVGGElement>(null);
  const latchGroupRef = useRef<SVGGElement>(null);
  const hitRectRef = useRef<SVGRectElement>(null);
  const lensRef = useRef<SVGPathElement>(null);
  const liveRef = useRef<HTMLSpanElement>(null);

  const cableBodyRefs = useRef<(SVGPathElement | null)[]>([]);
  const cableDetailRefs = useRef<(SVGPathElement | null)[]>([]);
  const cablePulseRefs = useRef<(SVGPathElement | null)[]>([]);

  const mountedRef = useRef(false);
  const hasAnnouncedMountRef = useRef(false);
  const attemptRef = useRef(0);
  const pendingTimerRef = useRef<number | null>(null);
  const reducedMotionRef = useRef(false);
  const inViewRef = useRef(true);
  const rafIdRef = useRef(0);
  const lastFrameTimeRef = useRef(0);
  const pendingDragRef = useRef<PendingDrag | null>(null);

  const stateRef = useRef<PlugConnectState>(currentState);
  const lastCommittedStateRef = useRef<PlugConnectState>(currentState);
  const isControlledRef = useRef(isControlled);
  const onStateChangeRef = useRef(onStateChange);
  const onConnectRef = useRef(onConnect);
  const onDisconnectRef = useRef(onDisconnect);
  const errorFallbackRef = useRef(errorMessage ?? messages?.error ?? "Connection refused");
  const wakeRef = useRef<() => void>(() => {});

  const pinCount = Math.max(1, Math.min(8, Math.round(pins)));
  const activePins = useMemo(() => activePinSet(pinCount), [pinCount]);
  const activePinsRef = useRef<Set<number>>(activePins);

  const simRef = useRef<SimState | null>(null);
  const getSim = useCallback((): SimState => {
    if (!simRef.current) {
      simRef.current = {
        plugPos: initialPose.offset,
        plugVel: 0,
        plugTarget: initialPose.offset,
        latchPos: initialPose.latch,
        latchVel: 0,
        latchTarget: initialPose.latch,
        snapPhase: "idle",
        snapTimer: 0,
        driveMode: null,
        driveElapsed: 0,
        driveDuration: BUTTON_CONNECT_MS / 1000,
        driveStartPos: initialPose.offset,
        pulseClock: 0,
        successWaveTime: Infinity,
        dragging: false,
        geomDirty: true,
        cables: createCableSims(initialPose.offset),
      };
    }
    return simRef.current;
  }, [initialPose]);

  // Keep latest callback and prop refs synced outside render.
  useEffect(() => {
    stateRef.current = currentState;
    isControlledRef.current = isControlled;
    onStateChangeRef.current = onStateChange;
    onConnectRef.current = onConnect;
    onDisconnectRef.current = onDisconnect;
    errorFallbackRef.current = errorMessage ?? messages?.error ?? "Connection refused";
    activePinsRef.current = activePins;
  });

  const clearPendingTimer = useCallback(() => {
    if (pendingTimerRef.current !== null) {
      window.clearTimeout(pendingTimerRef.current);
      pendingTimerRef.current = null;
    }
  }, []);

  const triggerReducedFade = useCallback(() => {
    const group = stageGroupRef.current;
    if (!group || typeof group.animate !== "function") return;
    group.animate([{ opacity: 0.35 }, { opacity: 1 }], {
      duration: Math.round(duration.quick * 1000),
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    });
  }, []);

  const commitState = useCallback((next: PlugConnectState) => {
    if (!mountedRef.current) return;
    const prev = stateRef.current;
    lastCommittedStateRef.current = next;
    if (!isControlledRef.current) {
      stateRef.current = next;
      setInternalState(next);
    }
    if (prev !== next) {
      onStateChangeRef.current?.(next);
    }
  }, []);

  /** Writes live physics transforms, cable paths, pulses, and lens color directly to SVG DOM. */
  const paintScene = useCallback((sim: SimState, rebuildCables: boolean) => {
    const tx = AXIS_2D[0] * sim.plugPos * TRAVEL_PX;
    const ty = AXIS_2D[1] * sim.plugPos * TRAVEL_PX;
    const plugTransform = `translate(${fmt(tx)} ${fmt(ty)})`;
    if (plugGroupRef.current) {
      plugGroupRef.current.setAttribute("transform", plugTransform);
    }
    if (hitRectRef.current) {
      hitRectRef.current.setAttribute("transform", plugTransform);
    }
    if (latchGroupRef.current) {
      const latchDy = sim.latchPos * LATCH_DROP_PX;
      latchGroupRef.current.setAttribute(
        "transform",
        `translate(${fmt(tx)} ${fmt(ty + latchDy)})`,
      );
    }

    const active = activePinsRef.current;
    const state = stateRef.current;
    const reduced = reducedMotionRef.current;

    if (lensRef.current) {
      if (state === "connecting" && !reduced) {
        const blink = 0.5 + 0.5 * Math.sin(sim.pulseClock * Math.PI * 3.2);
        lensRef.current.setAttribute("fill", blink > 0.35 ? LENS_COLOR.connecting : LENS_AMBER_DIM);
      } else {
        lensRef.current.setAttribute("fill", LENS_COLOR[state]);
      }
    }

    for (let i = 0; i < sim.cables.length; i++) {
      const cable = sim.cables[i];
      if (!active.has(cable.index)) continue;

      if (rebuildCables) {
        const shiftY = sim.plugPos * CONNECTOR_DEFAULT_GAP;
        const p0: Vec3 = [cable.baseP0[0], cable.baseP0[1] + shiftY, cable.baseP0[2]];
        const p1: Vec3 = [cable.p1.x, cable.p1.y, cable.p1.z];
        const p2: Vec3 = [cable.p2.x, cable.p2.y, cable.p2.z];
        const pts: readonly Vec3[] = [p0, p1, p2, cable.fixedP3];
        const paths = tube(CAM, {
          points: pts,
          width: CABLE_WIDTH,
          startCap: "flat",
          endCap: "flat",
          detailLine: true,
          samples: 26,
          tag: cable.id,
        });
        const bodyNode = cableBodyRefs.current[i];
        const detailNode = cableDetailRefs.current[i];
        if (bodyNode && paths[0]) bodyNode.setAttribute("d", paths[0].d);
        if (detailNode && paths[1]) detailNode.setAttribute("d", paths[1].d);
        cable.centerline = buildCenterline2D(pts);
      }

      const pulseNode = cablePulseRefs.current[i];
      if (!pulseNode) continue;

      if (!reduced && state === "connecting") {
        const phase = (sim.pulseClock * 0.92 + cable.index * 0.145) % 1;
        const d = sliceCenterline(cable.centerline, phase, 0.17);
        if (d) {
          pulseNode.setAttribute("d", d);
          pulseNode.setAttribute("stroke", PULSE_AMBER);
          pulseNode.setAttribute("opacity", "0.94");
        } else {
          pulseNode.setAttribute("opacity", "0");
        }
      } else if (!reduced && state === "connected" && sim.successWaveTime < SUCCESS_WAVE_DURATION) {
        const start = cable.index * 0.062;
        const localT = (sim.successWaveTime - start) / 0.48;
        if (localT >= 0 && localT <= 1) {
          const d = sliceCenterline(cable.centerline, localT, 0.22);
          const alpha = Math.sin(localT * Math.PI);
          if (d && alpha > 0.02) {
            pulseNode.setAttribute("d", d);
            pulseNode.setAttribute("stroke", PULSE_GREEN);
            pulseNode.setAttribute("opacity", fmt(alpha * 0.95));
          } else {
            pulseNode.setAttribute("opacity", "0");
          }
        } else {
          pulseNode.setAttribute("opacity", "0");
        }
      } else {
        pulseNode.setAttribute("opacity", "0");
      }
    }
  }, []);

  const snapSimToPose = useCallback(
    (offset: number, latch: number) => {
      const sim = getSim();
      sim.plugPos = offset;
      sim.plugVel = 0;
      sim.plugTarget = offset;
      sim.latchPos = latch;
      sim.latchVel = 0;
      sim.latchTarget = latch;
      sim.snapPhase = "idle";
      sim.driveMode = null;
      sim.successWaveTime = Infinity;
      for (const cable of sim.cables) {
        const targets = cableControlTargets(
          cable.baseP0,
          cable.fixedP3,
          cable.row,
          cable.col,
          offset,
        );
        cable.p1.x = targets.p1[0];
        cable.p1.y = targets.p1[1];
        cable.p1.z = targets.p1[2];
        cable.p1.vx = 0;
        cable.p1.vy = 0;
        cable.p1.vz = 0;
        cable.p2.x = targets.p2[0];
        cable.p2.y = targets.p2[1];
        cable.p2.z = targets.p2[2];
        cable.p2.vx = 0;
        cable.p2.vy = 0;
        cable.p2.vz = 0;
      }
      sim.geomDirty = false;
      paintScene(sim, true);
    },
    [getSim, paintScene],
  );

  const handleConnectSuccess = useCallback(() => {
    if (!mountedRef.current) return;
    setDrivingConnect(false);
    setRuntimeError(null);
    commitState("connected");
    const sim = getSim();
    sim.driveMode = null;
    sim.snapPhase = "idle";
    sim.plugTarget = 1;
    sim.latchTarget = 1;
    if (reducedMotionRef.current) {
      snapSimToPose(1, 1);
      triggerReducedFade();
    } else {
      sim.successWaveTime = 0;
      sim.geomDirty = true;
      wakeRef.current();
    }
  }, [commitState, getSim, snapSimToPose, triggerReducedFade]);

  const handleConnectFailure = useCallback(
    (error: unknown) => {
      if (!mountedRef.current) return;
      setDrivingConnect(false);
      setRuntimeError(extractErrorReason(error, errorFallbackRef.current));
      commitState("error");
      const sim = getSim();
      sim.driveMode = null;
      sim.snapPhase = "idle";
      sim.successWaveTime = Infinity;
      if (reducedMotionRef.current) {
        snapSimToPose(ERROR_OFFSET, 0);
        triggerReducedFade();
      } else {
        sim.plugTarget = ERROR_OFFSET;
        sim.plugVel = -3.8;
        sim.latchTarget = 0;
        sim.latchVel = -6;
        sim.geomDirty = true;
        wakeRef.current();
      }
    },
    [commitState, getSim, snapSimToPose, triggerReducedFade],
  );

  const startConnectAttempt = useCallback(() => {
    if (!mountedRef.current) return;
    const attempt = ++attemptRef.current;
    clearPendingTimer();
    setDrivingConnect(false);
    setRuntimeError(null);
    commitState("connecting");

    const sim = getSim();
    sim.pulseClock = 0;
    sim.successWaveTime = Infinity;
    wakeRef.current();

    const connectFn = onConnectRef.current;
    if (connectFn) {
      let result: void | Promise<unknown>;
      try {
        result = connectFn();
      } catch (err) {
        if (!mountedRef.current || attemptRef.current !== attempt) return;
        handleConnectFailure(err);
        return;
      }
      if (result && typeof (result as PromiseLike<unknown>).then === "function") {
        Promise.resolve(result).then(
          () => {
            if (!mountedRef.current || attemptRef.current !== attempt) return;
            handleConnectSuccess();
          },
          (err: unknown) => {
            if (!mountedRef.current || attemptRef.current !== attempt) return;
            handleConnectFailure(err);
          },
        );
      } else {
        if (!mountedRef.current || attemptRef.current !== attempt) return;
        handleConnectSuccess();
      }
      return;
    }

    pendingTimerRef.current = window.setTimeout(() => {
      pendingTimerRef.current = null;
      if (!mountedRef.current || attemptRef.current !== attempt) return;
      handleConnectSuccess();
    }, DEFAULT_CONNECT_DELAY_MS);
  }, [clearPendingTimer, commitState, getSim, handleConnectFailure, handleConnectSuccess]);

  const triggerSnapIn = useCallback(() => {
    const sim = getSim();
    sim.dragging = false;
    sim.driveMode = null;
    if (reducedMotionRef.current) {
      snapSimToPose(1, 1);
      triggerReducedFade();
      startConnectAttempt();
      return;
    }
    sim.plugPos = 1;
    sim.plugVel = -2.1;
    sim.plugTarget = 1 - RECOIL_OFFSET;
    sim.latchTarget = 0.7;
    sim.latchVel = 4.5;
    sim.snapPhase = "recoil";
    sim.snapTimer = 0;
    sim.geomDirty = true;
    startConnectAttempt();
    wakeRef.current();
  }, [getSim, snapSimToPose, startConnectAttempt, triggerReducedFade]);

  const performDisconnect = useCallback(
    (animateOut: boolean) => {
      const wasConnected = stateRef.current === "connected";
      attemptRef.current += 1;
      clearPendingTimer();
      setDrivingConnect(false);
      setRuntimeError(null);
      commitState("disconnected");

      if (wasConnected && onDisconnectRef.current) {
        try {
          const maybePromise = onDisconnectRef.current();
          if (maybePromise && typeof (maybePromise as PromiseLike<unknown>).then === "function") {
            Promise.resolve(maybePromise).catch(() => {});
          }
        } catch {
          // Ignore synchronous disconnect callback errors after unplugging.
        }
      }

      const sim = getSim();
      sim.snapPhase = "idle";
      sim.successWaveTime = Infinity;
      sim.latchTarget = 0;
      sim.plugTarget = 0;

      if (reducedMotionRef.current) {
        snapSimToPose(0, 0);
        triggerReducedFade();
        return;
      }

      if (animateOut) {
        sim.driveMode = "disconnect";
        sim.driveElapsed = 0;
        sim.driveDuration = BUTTON_DISCONNECT_MS / 1000;
        sim.driveStartPos = sim.plugPos;
      } else {
        sim.driveMode = null;
      }
      sim.geomDirty = true;
      wakeRef.current();
    },
    [clearPendingTimer, commitState, getSim, snapSimToPose, triggerReducedFade],
  );

  const handleActionClick = useCallback(() => {
    const state = stateRef.current;
    const sim = getSim();

    // Ignore duplicate clicks during the automated 700ms plug-in travel.
    if (sim.driveMode === "connect") return;

    if (state === "connected" || state === "connecting") {
      performDisconnect(true);
      return;
    }

    // Disconnected or error: drive the plug in over 700ms (or instant fade under reduced motion).
    if (reducedMotionRef.current || !inViewRef.current || document.hidden) {
      triggerSnapIn();
      return;
    }

    setRuntimeError(null);
    setDrivingConnect(true);
    sim.dragging = false;
    sim.snapPhase = "idle";
    sim.successWaveTime = Infinity;
    sim.driveMode = "connect";
    sim.driveElapsed = 0;
    sim.driveDuration = BUTTON_CONNECT_MS / 1000;
    sim.driveStartPos = sim.plugPos;
    sim.plugVel = 0;
    sim.latchTarget = 0;
    sim.geomDirty = true;
    wakeRef.current();
  }, [getSim, performDisconnect, triggerSnapIn]);

  /* ------------------------------------------------------------------ single sleeping rAF loop */

  useEffect(() => {
    mountedRef.current = true;
    const sim = getSim();
    const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotionRef.current = reducedQuery.matches;

    const shouldAllowRaf = () =>
      mountedRef.current && inViewRef.current && !document.hidden && !reducedMotionRef.current;

    const step = (now: number) => {
      rafIdRef.current = 0;
      if (!shouldAllowRaf()) return;

      const dt = lastFrameTimeRef.current
        ? Math.min(0.05, Math.max(0.001, (now - lastFrameTimeRef.current) / 1000))
        : 1 / 60;
      lastFrameTimeRef.current = now;

      let geomChanged = sim.geomDirty;
      sim.geomDirty = false;

      // 1. Automated button travel (700ms connect / 420ms disconnect)
      if (sim.driveMode === "connect") {
        sim.driveElapsed += dt;
        const p = clamp(sim.driveElapsed / sim.driveDuration, 0, 1);
        if (sim.driveStartPos > 0.45) {
          // Retry from error pop-out: brief wind-up then firm slide home.
          const windSplit = 0.22;
          const pullPos = Math.max(0.18, sim.driveStartPos - 0.18);
          if (p < windSplit) {
            const u = easeOutCubic(p / windSplit);
            sim.plugPos = sim.driveStartPos + (pullPos - sim.driveStartPos) * u;
          } else {
            const u = easeInOutCubic((p - windSplit) / (1 - windSplit));
            sim.plugPos = pullPos + (1 - pullPos) * u;
          }
        } else {
          sim.plugPos = sim.driveStartPos + (1 - sim.driveStartPos) * easeInOutCubic(p);
        }
        sim.plugTarget = sim.plugPos;
        sim.plugVel = 0;
        sim.latchTarget = sim.plugPos > 0.85 ? 0.25 : 0;
        geomChanged = true;

        if (p >= 1) {
          triggerSnapIn();
        }
      } else if (sim.driveMode === "disconnect") {
        sim.driveElapsed += dt;
        const unlatchBeat = 0.06;
        const moveTime = Math.max(0.1, sim.driveDuration - unlatchBeat);
        const p = clamp((sim.driveElapsed - unlatchBeat) / moveTime, 0, 1);
        sim.latchTarget = 0;
        sim.plugPos = sim.driveStartPos * (1 - easeOutCubic(p));
        sim.plugTarget = sim.plugPos;
        sim.plugVel = 0;
        geomChanged = true;

        if (sim.driveElapsed >= sim.driveDuration) {
          sim.driveMode = null;
          sim.plugPos = 0;
          sim.plugTarget = 0;
        }
      } else if (!sim.dragging) {
        // 2. Snap recoil phase -> seated settle phase -> regular spring
        if (sim.snapPhase === "recoil") {
          sim.snapTimer += dt;
          const [nextPos, nextVel] = stepSpring1D(
            sim.plugPos,
            sim.plugVel,
            sim.plugTarget,
            480,
            26,
            dt,
          );
          sim.plugPos = clamp(nextPos, -0.1, 1.03);
          sim.plugVel = nextVel;
          geomChanged = true;
          if (sim.snapTimer >= 0.085 || sim.plugPos <= 1 - RECOIL_OFFSET * 0.85) {
            sim.snapPhase = "settle";
            sim.plugTarget = 1;
            sim.latchTarget = 1;
            sim.latchVel = 6.5;
          }
        } else {
          const plugErr = Math.abs(sim.plugPos - sim.plugTarget);
          const plugSpeed = Math.abs(sim.plugVel);
          if (plugErr > 0.0006 || plugSpeed > 0.002) {
            const stiffness = sim.snapPhase === "settle" ? 500 : 320;
            const damping = sim.snapPhase === "settle" ? 28 : 24;
            const [nextPos, nextVel] = stepSpring1D(
              sim.plugPos,
              sim.plugVel,
              sim.plugTarget,
              stiffness,
              damping,
              dt,
            );
            sim.plugPos = clamp(nextPos, -0.1, 1.04);
            sim.plugVel = nextVel;
            geomChanged = true;
          } else {
            if (sim.plugPos !== sim.plugTarget) geomChanged = true;
            sim.plugPos = sim.plugTarget;
            sim.plugVel = 0;
            if (sim.snapPhase === "settle") {
              sim.snapPhase = "idle";
              // Reconcile if a controlled parent kept the prior state after snap.
              if (isControlledRef.current) {
                sim.plugTarget = restingOffsetFor(stateRef.current);
                sim.latchTarget = restingLatchFor(stateRef.current);
              }
            }
          }
        }
      }

      // 3. Latch spring
      const latchErr = Math.abs(sim.latchPos - sim.latchTarget);
      const latchSpeed = Math.abs(sim.latchVel);
      if (latchErr > 0.0015 || latchSpeed > 0.004) {
        const [nextLatch, nextLatchVel] = stepSpring1D(
          sim.latchPos,
          sim.latchVel,
          sim.latchTarget,
          620,
          28,
          dt,
        );
        sim.latchPos = clamp(nextLatch, -0.15, 1.18);
        sim.latchVel = nextLatchVel;
        geomChanged = true;
      } else {
        if (sim.latchPos !== sim.latchTarget) geomChanged = true;
        sim.latchPos = sim.latchTarget;
        sim.latchVel = 0;
      }

      // 4. Eight cables (two 3D spring points each: p1 near grommet, p2 mid-span belly)
      let cablesResting = true;
      const active = activePinsRef.current;
      for (const cable of sim.cables) {
        if (!active.has(cable.index)) continue;
        const targets = cableControlTargets(
          cable.baseP0,
          cable.fixedP3,
          cable.row,
          cable.col,
          sim.plugPos,
        );
        const r1 = stepSpring3D(cable.p1, targets.p1, 220 + cable.row * 18, 19, dt);
        const r2 = stepSpring3D(cable.p2, targets.p2, 120 + cable.col * 9, 12.5, dt);
        if (!r1 || !r2) {
          cablesResting = false;
          geomChanged = true;
        }
      }

      // 5. Cable pulse clocks
      const state = stateRef.current;
      if (state === "connecting") {
        sim.pulseClock += dt;
      }
      if (state === "connected" && sim.successWaveTime < SUCCESS_WAVE_DURATION) {
        sim.successWaveTime += dt;
      }

      // Sleep completely once all springs and pulses have finished.
      const plugResting =
        Math.abs(sim.plugPos - sim.plugTarget) <= 0.0006 && Math.abs(sim.plugVel) <= 0.002;
      const latchResting =
        Math.abs(sim.latchPos - sim.latchTarget) <= 0.0015 && Math.abs(sim.latchVel) <= 0.004;
      const needsPulse =
        state === "connecting" ||
        (state === "connected" && sim.successWaveTime < SUCCESS_WAVE_DURATION);

      const keepRunning =
        sim.dragging ||
        sim.driveMode !== null ||
        sim.snapPhase !== "idle" ||
        !plugResting ||
        !latchResting ||
        !cablesResting ||
        needsPulse;

      if (!keepRunning) {
        sim.plugPos = sim.plugTarget;
        sim.plugVel = 0;
        sim.latchPos = sim.latchTarget;
        sim.latchVel = 0;
        for (const cable of sim.cables) {
          const targets = cableControlTargets(
            cable.baseP0,
            cable.fixedP3,
            cable.row,
            cable.col,
            sim.plugPos,
          );
          cable.p1.x = targets.p1[0];
          cable.p1.y = targets.p1[1];
          cable.p1.z = targets.p1[2];
          cable.p1.vx = 0;
          cable.p1.vy = 0;
          cable.p1.vz = 0;
          cable.p2.x = targets.p2[0];
          cable.p2.y = targets.p2[1];
          cable.p2.z = targets.p2[2];
          cable.p2.vx = 0;
          cable.p2.vy = 0;
          cable.p2.vz = 0;
        }
        paintScene(sim, true);
        return;
      }

      paintScene(sim, geomChanged);
      rafIdRef.current = window.requestAnimationFrame(step);
    };

    const wake = () => {
      if (!mountedRef.current) return;
      if (reducedMotionRef.current) {
        if (rafIdRef.current) {
          window.cancelAnimationFrame(rafIdRef.current);
          rafIdRef.current = 0;
        }
        if (sim.driveMode === "connect") {
          triggerSnapIn();
          return;
        }
        if (!sim.dragging) {
          snapSimToPose(restingOffsetFor(stateRef.current), restingLatchFor(stateRef.current));
        }
        return;
      }

      if (!inViewRef.current || document.hidden) {
        if (rafIdRef.current) {
          window.cancelAnimationFrame(rafIdRef.current);
          rafIdRef.current = 0;
        }
        if (sim.driveMode === "connect") {
          sim.driveMode = null;
          snapSimToPose(1, 1);
          startConnectAttempt();
        }
        return;
      }

      if (!rafIdRef.current) {
        lastFrameTimeRef.current = 0;
        rafIdRef.current = window.requestAnimationFrame(step);
      }
    };

    wakeRef.current = wake;

    const handleVisibility = () => wake();
    const handleReducedChange = () => {
      reducedMotionRef.current = reducedQuery.matches;
      wake();
    };

    const observer =
      typeof IntersectionObserver !== "undefined" && rootRef.current
        ? new IntersectionObserver(
            ([entry]) => {
              inViewRef.current = entry?.isIntersecting ?? true;
              wake();
            },
            { rootMargin: "80px" },
          )
        : null;
    if (observer && rootRef.current) observer.observe(rootRef.current);

    document.addEventListener("visibilitychange", handleVisibility);
    reducedQuery.addEventListener("change", handleReducedChange);

    paintScene(sim, true);
    if (stateRef.current === "connecting") wake();

    return () => {
      mountedRef.current = false;
      attemptRef.current += 1;
      clearPendingTimer();
      if (rafIdRef.current) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = 0;
      }
      observer?.disconnect();
      document.removeEventListener("visibilitychange", handleVisibility);
      reducedQuery.removeEventListener("change", handleReducedChange);
    };
  }, [clearPendingTimer, getSim, paintScene, snapSimToPose, startConnectAttempt, triggerSnapIn]);

  // Sync external controlled `state` changes (canceling stale promises and animating cleanly).
  useEffect(() => {
    if (!isControlled || controlledState === undefined) return;
    if (controlledState === lastCommittedStateRef.current) return;

    lastCommittedStateRef.current = controlledState;
    attemptRef.current += 1;
    clearPendingTimer();

    const sim = getSim();
    sim.dragging = false;
    sim.driveMode = null;
    sim.snapPhase = "idle";
    pendingDragRef.current = null;

    const targetOffset = restingOffsetFor(controlledState);
    const targetLatch = restingLatchFor(controlledState);

    if (reducedMotionRef.current) {
      snapSimToPose(targetOffset, targetLatch);
      triggerReducedFade();
      return;
    }

    sim.plugTarget = targetOffset;
    sim.latchTarget = targetLatch;
    if (controlledState === "error" && sim.plugPos > ERROR_OFFSET + 0.08) {
      sim.plugVel = -3.4;
      sim.latchVel = -5;
    }
    if (controlledState === "connected") {
      sim.successWaveTime = 0;
    } else if (controlledState === "connecting") {
      sim.pulseClock = 0;
      sim.successWaveTime = Infinity;
    } else {
      sim.successWaveTime = Infinity;
    }
    sim.geomDirty = true;
    wakeRef.current();
  }, [clearPendingTimer, controlledState, getSim, isControlled, snapSimToPose, triggerReducedFade]);

  // Keep status lens synced immediately on state changes even when reduced motion keeps rAF idle.
  useEffect(() => {
    if (lensRef.current) {
      lensRef.current.setAttribute("fill", LENS_COLOR[currentState]);
    }
    if (currentState === "connecting") {
      wakeRef.current();
    }
  }, [currentState]);

  // Repaint when pin count changes so newly populated cables match the live plug offset.
  useEffect(() => {
    const sim = getSim();
    sim.geomDirty = true;
    paintScene(sim, true);
  }, [getSim, paintScene, pinCount]);

  // Announce state transitions once in the polite live region (skip initial mount).
  const resolvedError =
    runtimeError ?? errorMessage ?? messages?.error ?? "Connection refused";
  const statusText =
    currentState === "connecting"
      ? (messages?.connecting ?? "Connecting...")
      : currentState === "connected"
        ? (messages?.connected ?? "Connected")
        : currentState === "error"
          ? resolvedError
          : (messages?.disconnected ?? "Disconnected");

  useEffect(() => {
    if (!hasAnnouncedMountRef.current) {
      hasAnnouncedMountRef.current = true;
      return;
    }
    const node = liveRef.current;
    if (!node) return;
    if (currentState === "connecting") {
      node.textContent = `Connecting ${from.name} to ${to.name}.`;
    } else if (currentState === "connected") {
      node.textContent = `Connected ${from.name} to ${to.name}.`;
    } else if (currentState === "error") {
      node.textContent = `Connection failed: ${resolvedError}.`;
    } else {
      node.textContent = `Disconnected ${from.name} from ${to.name}.`;
    }
  }, [currentState, from.name, resolvedError, to.name]);

  /* ------------------------------------------------------------------------- pointer dragging */

  const settleAfterDragEnd = useCallback(
    (canceled: boolean) => {
      const drag = pendingDragRef.current;
      pendingDragRef.current = null;
      const sim = getSim();
      if (!drag || !drag.locked) {
        sim.dragging = false;
        return;
      }

      sim.dragging = false;
      const state = stateRef.current;

      if (canceled) {
        sim.plugTarget = restingOffsetFor(state);
        sim.latchTarget = restingLatchFor(state);
        sim.geomDirty = true;
        wakeRef.current();
        return;
      }

      if (state === "disconnected" || state === "error") {
        if (sim.plugPos >= SNAP_THRESHOLD_OFFSET) {
          triggerSnapIn();
          return;
        }
        if (state === "error" && sim.plugPos < 0.35) {
          performDisconnect(false);
          return;
        }
        sim.plugTarget = restingOffsetFor(state);
        sim.latchTarget = 0;
        sim.geomDirty = true;
        wakeRef.current();
        return;
      }

      // Seated (`connected` or `connecting`) and released before breaking free: snap firmly back.
      sim.plugTarget = 1;
      sim.latchTarget = 1;
      sim.geomDirty = true;
      wakeRef.current();
    },
    [getSim, performDisconnect, triggerSnapIn],
  );

  const handlePlugPointerDown = useCallback(
    (event: ReactPointerEvent<SVGRectElement>) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      const svg = svgRef.current;
      if (!svg) return;

      const sim = getSim();
      const [svgX, svgY] = clientToSvg(svg, event.clientX, event.clientY);
      const isTouch = event.pointerType === "touch";
      const startedSeated = stateRef.current === "connected" || stateRef.current === "connecting";

      const drag: PendingDrag = {
        pointerId: event.pointerId,
        pointerType: event.pointerType,
        startClientX: event.clientX,
        startClientY: event.clientY,
        startSvgX: svgX,
        startSvgY: svgY,
        startOffset: sim.plugPos,
        startedSeated,
        brokeFree: false,
        locked: !isTouch,
      };
      pendingDragRef.current = drag;

      if (!isTouch) {
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Ignore environments without pointer capture support.
        }
        // Immediately interrupt any snap, error pop-out, or automated button travel.
        sim.driveMode = null;
        sim.snapPhase = "idle";
        sim.plugVel = 0;
        sim.dragging = true;
        setDrivingConnect(false);
        sim.geomDirty = true;
        wakeRef.current();
      }
    },
    [getSim],
  );

  const handlePlugPointerMove = useCallback(
    (event: ReactPointerEvent<SVGRectElement>) => {
      const drag = pendingDragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      const svg = svgRef.current;
      if (!svg) return;

      const sim = getSim();

      if (!drag.locked) {
        const dxClient = event.clientX - drag.startClientX;
        const dyClient = event.clientY - drag.startClientY;
        const dist = Math.hypot(dxClient, dyClient);
        if (dist < TOUCH_DEADZONE_PX) return;

        // Vertical swipe yields cleanly to native page scrolling on touch devices.
        if (Math.abs(dyClient) > Math.abs(dxClient) * 1.15) {
          pendingDragRef.current = null;
          return;
        }

        drag.locked = true;
        const [lockSvgX, lockSvgY] = clientToSvg(svg, event.clientX, event.clientY);
        drag.startSvgX = lockSvgX;
        drag.startSvgY = lockSvgY;
        drag.startOffset = sim.plugPos;
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Ignore environments without pointer capture support.
        }
        sim.driveMode = null;
        sim.snapPhase = "idle";
        sim.plugVel = 0;
        sim.dragging = true;
        setDrivingConnect(false);
      }

      const [curSvgX, curSvgY] = clientToSvg(svg, event.clientX, event.clientY);
      const dxSvg = curSvgX - drag.startSvgX;
      const dySvg = curSvgY - drag.startSvgY;
      // Exact projection onto the unit isometric mating axis in SVG units.
      const alongSvg = dxSvg * AXIS_2D[0] + dySvg * AXIS_2D[1];

      if (drag.startedSeated && !drag.brokeFree) {
        const pullSvg = Math.max(0, -alongSvg);
        if (pullSvg >= DISCONNECT_PULL_PX) {
          drag.brokeFree = true;
          drag.startSvgX = curSvgX;
          drag.startSvgY = curSvgY;
          drag.startOffset = sim.plugPos;
          performDisconnect(false);
          sim.dragging = true;
        } else {
          const resistedOffset = 1 - (pullSvg * DISCONNECT_RESISTANCE) / TRAVEL_PX;
          sim.plugPos = clamp(resistedOffset, 0.82, 1.01);
          sim.plugTarget = sim.plugPos;
          sim.latchTarget = clamp(1 - (pullSvg / DISCONNECT_PULL_PX) * 0.65, 0.35, 1);
          if (reducedMotionRef.current) {
            snapSimToPose(sim.plugPos, sim.latchTarget);
            sim.dragging = true;
          } else {
            sim.geomDirty = true;
            wakeRef.current();
          }
          return;
        }
      }

      const rawOffset = drag.startOffset + alongSvg / TRAVEL_PX;
      const dampedOffset =
        rawOffset < 0
          ? rawOffset * 0.22
          : rawOffset > 1
            ? 1 + (rawOffset - 1) * 0.14
            : rawOffset;
      sim.plugPos = clamp(dampedOffset, -0.06, 1.03);
      sim.plugTarget = sim.plugPos;
      sim.latchTarget = sim.plugPos > 0.84 ? 0.24 : 0;

      // Magnetic pull-in within 28 SVG units when connecting from disconnected or error.
      if (
        (stateRef.current === "disconnected" || stateRef.current === "error") &&
        sim.plugPos >= SNAP_THRESHOLD_OFFSET
      ) {
        pendingDragRef.current = null;
        try {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
        } catch {
          // Ignore pointer capture release errors.
        }
        triggerSnapIn();
        return;
      }

      if (reducedMotionRef.current) {
        snapSimToPose(sim.plugPos, sim.latchTarget);
        sim.dragging = true;
      } else {
        sim.geomDirty = true;
        wakeRef.current();
      }
    },
    [getSim, performDisconnect, snapSimToPose, triggerSnapIn],
  );

  const handlePlugPointerUp = useCallback(
    (event: ReactPointerEvent<SVGRectElement>) => {
      const drag = pendingDragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      try {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Ignore pointer capture release errors.
      }
      settleAfterDragEnd(false);
    },
    [settleAfterDragEnd],
  );

  const handlePlugPointerCancel = useCallback(
    (event: ReactPointerEvent<SVGRectElement>) => {
      const drag = pendingDragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      settleAfterDragEnd(true);
    },
    [settleAfterDragEnd],
  );

  /* ------------------------------------------------------------------------------------ markup */

  const isDriving =
    drivingConnect && (currentState === "disconnected" || currentState === "error");
  const isBusy = currentState === "connecting" || isDriving;

  const buttonVisibleLabel = isBusy
    ? "Connecting"
    : currentState === "connected"
      ? "Disconnect"
      : currentState === "error"
        ? "Retry"
        : "Connect";

  const buttonAriaLabel =
    currentState === "connecting"
      ? `Connecting ${from.name} to ${to.name}, activate to cancel`
      : isDriving
        ? `Connecting ${from.name} to ${to.name}`
        : currentState === "connected"
          ? `Disconnect ${from.name} from ${to.name}`
          : currentState === "error"
            ? `Retry connecting ${from.name} to ${to.name}`
            : `Connect ${from.name} to ${to.name}`;

  const helperCaption =
    currentState === "connected"
      ? "Pull plug out or press Disconnect"
      : isBusy
        ? `${from.name} to ${to.name}`
        : currentState === "error"
          ? "Push plug back in or press Retry"
          : "Drag plug in or press Connect";

  const statusTextClass =
    currentState === "connected"
      ? "text-success"
      : currentState === "connecting"
        ? "text-warning"
        : currentState === "error"
          ? "text-destructive-text"
          : "text-foreground";

  const dotClass =
    currentState === "connected"
      ? "bg-success"
      : currentState === "connecting"
        ? "bg-warning animate-pulse motion-reduce:animate-none"
        : currentState === "error"
          ? "bg-destructive"
          : "bg-muted-foreground/55";

  const customVars = {
    ...(ink ? { "--pc-ink": ink } : {}),
    ...(body ? { "--pc-body": body } : {}),
    ...style,
  } as CSSProperties;

  return (
    <div
      ref={rootRef}
      style={customVars}
      className={cn(
        "w-full max-w-[560px] overflow-hidden rounded-xl border border-border bg-card text-card-foreground",
        "[--pc-body:#cfd9e2] [--pc-ink:#18212b] dark:[--pc-body:#b8c5d0] dark:[--pc-ink:#11171f]",
        className,
      )}
      {...props}
    >
      {/* Interactive isometric connector stage */}
      <div className="relative overflow-hidden bg-[#f0eee8] select-none dark:bg-[#1e1d1b]">
        {/* Source service label above left plug */}
        <div className="pointer-events-none absolute top-3 left-3 z-10 max-w-[46%] sm:top-4 sm:left-4">
          <div className="flex items-center gap-1.5 text-sm font-semibold tracking-tight text-foreground sm:text-base">
            {from.icon ? (
              <span
                className="inline-flex size-4 shrink-0 items-center justify-center [&_svg]:size-4"
                aria-hidden="true"
              >
                {from.icon}
              </span>
            ) : null}
            <span className="truncate">{from.name}</span>
          </div>
          <p className="mt-0.5 font-mono text-[10px] tracking-[0.12em] text-text-secondary uppercase">
            {pinCount}-pin plug
          </p>
        </div>

        {/* Destination service label below right socket */}
        <div className="pointer-events-none absolute right-3 bottom-3 z-10 max-w-[46%] text-right sm:right-4 sm:bottom-3.5">
          <div className="flex items-center justify-end gap-1.5 text-sm font-semibold tracking-tight text-foreground sm:text-base">
            {to.icon ? (
              <span
                className="inline-flex size-4 shrink-0 items-center justify-center [&_svg]:size-4"
                aria-hidden="true"
              >
                {to.icon}
              </span>
            ) : null}
            <span className="truncate">{to.name}</span>
          </div>
          <p className="mt-0.5 font-mono text-[10px] tracking-[0.12em] text-text-secondary uppercase">
            Socket
          </p>
        </div>

        {/* Pure isometric line drawing (progressive drag surface; native button carries full a11y) */}
        <svg
          ref={svgRef}
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          aria-hidden="true"
          className="block h-auto w-full"
        >
          <g ref={stageGroupRef}>
            {/* 1. Stationary right socket housing */}
            <g>
              {BASE_SCENE.socket.paths.map((path, index) => renderIsoPath(path, `s-${index}`))}
            </g>

            {/* 2. Status indicator light bezel and tintable lens */}
            <g>
              {BASE_SCENE.statusLight.paths.map((path, index) => {
                if (path.tag === "status-light-lens") {
                  const attrs = isoPathProps(path, SVG_PALETTE);
                  return (
                    <path
                      key={`l-${index}`}
                      ref={lensRef}
                      d={attrs.d}
                      fill={initialPose.lensFill}
                      stroke={attrs.stroke}
                      strokeWidth={attrs.strokeWidth}
                      strokeLinecap={attrs.strokeLinecap}
                      strokeLinejoin={attrs.strokeLinejoin}
                    />
                  );
                }
                return renderIsoPath(path, `l-${index}`);
              })}
            </g>

            {/* 3. Populated contact pins (back-to-front painter order) */}
            <g>
              {BASE_SCENE.pins.map((pinItem) => {
                const pinIndex = Number(pinItem.id.slice(4));
                if (!activePins.has(pinIndex)) return null;
                return (
                  <g key={pinItem.id}>
                    {pinItem.paths.map((path, index) =>
                      renderIsoPath(path, `${pinItem.id}-${index}`),
                    )}
                  </g>
                );
              })}
            </g>

            {/* 4. Sliding left plug housing */}
            <g ref={plugGroupRef} transform={initialPose.plugTransform}>
              {BASE_SCENE.plug.paths.map((path, index) => renderIsoPath(path, `p-${index}`))}
            </g>

            {/* 5. Articulated top spring latch */}
            <g ref={latchGroupRef} transform={initialPose.latchTransform}>
              {BASE_SCENE.latch.paths.map((path, index) => renderIsoPath(path, `lt-${index}`))}
            </g>

            {/* 6. Populated cables with occluded per-cable signal pulses */}
            <g>
              {BASE_SCENE.cables.map((cable, i) => {
                if (!activePins.has(cable.index)) return null;
                const paths = initialPose.cables[i];
                const bodyAttrs = paths[0] ? isoPathProps(paths[0], SVG_PALETTE) : null;
                const detailAttrs = paths[1] ? isoPathProps(paths[1], SVG_PALETTE) : null;
                return (
                  <g key={cable.id}>
                    {bodyAttrs ? (
                      <path
                        ref={(node) => {
                          cableBodyRefs.current[i] = node;
                        }}
                        d={bodyAttrs.d}
                        fill={bodyAttrs.fill}
                        stroke={bodyAttrs.stroke}
                        strokeWidth={bodyAttrs.strokeWidth}
                        strokeLinecap={bodyAttrs.strokeLinecap}
                        strokeLinejoin={bodyAttrs.strokeLinejoin}
                      />
                    ) : null}
                    {detailAttrs ? (
                      <path
                        ref={(node) => {
                          cableDetailRefs.current[i] = node;
                        }}
                        d={detailAttrs.d}
                        fill={detailAttrs.fill}
                        stroke={detailAttrs.stroke}
                        strokeWidth={detailAttrs.strokeWidth}
                        strokeLinecap={detailAttrs.strokeLinecap}
                        strokeLinejoin={detailAttrs.strokeLinejoin}
                      />
                    ) : null}
                    <path
                      ref={(node) => {
                        cablePulseRefs.current[i] = node;
                      }}
                      d=""
                      fill="none"
                      stroke={PULSE_AMBER}
                      strokeWidth={4.2}
                      strokeLinecap="round"
                      opacity={0}
                    />
                  </g>
                );
              })}
            </g>

            {/* 7. Large pointer/touch grab target tracking the plug (pan-y preserves vertical scroll) */}
            <rect
              ref={hitRectRef}
              x={PLUG_HIT_BOUNDS.x}
              y={PLUG_HIT_BOUNDS.y}
              width={PLUG_HIT_BOUNDS.width}
              height={PLUG_HIT_BOUNDS.height}
              rx={16}
              fill="transparent"
              transform={initialPose.plugTransform}
              style={{ touchAction: "pan-y pinch-zoom" }}
              className="cursor-grab active:cursor-grabbing"
              onPointerDown={handlePlugPointerDown}
              onPointerMove={handlePlugPointerMove}
              onPointerUp={handlePlugPointerUp}
              onPointerCancel={handlePlugPointerCancel}
              onLostPointerCapture={handlePlugPointerCancel}
            />
          </g>
        </svg>
      </div>

      {/* Real DOM status readout and primary accessible action button */}
      <div className="flex items-center justify-between gap-3 border-t border-border bg-card px-4 py-3 sm:px-5 sm:py-3.5">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span
            aria-hidden="true"
            className={cn("size-2.5 shrink-0 rounded-full transition-colors", dotClass)}
          />
          <div className="min-w-0">
            <p className={cn("truncate text-sm font-semibold leading-tight", statusTextClass)}>
              {statusText}
            </p>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{helperCaption}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleActionClick}
          aria-label={buttonAriaLabel}
          aria-busy={isBusy || undefined}
          aria-describedby={hintId}
          className={cn(
            "inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors outline-none",
            "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
            currentState === "connected" || isBusy
              ? "border border-border bg-surface text-foreground hover:bg-surface-2"
              : "bg-foreground text-background hover:opacity-90",
          )}
        >
          {isBusy ? (
            <Loader2
              aria-hidden="true"
              className="size-4 shrink-0 animate-spin motion-reduce:animate-pulse"
            />
          ) : null}
          <span>{buttonVisibleLabel}</span>
        </button>
      </div>

      <span id={hintId} className="sr-only">
        Activate to connect or disconnect {from.name} and {to.name}. Pointer users may also drag the plug along its axis.
      </span>
      <span ref={liveRef} role="status" aria-live="polite" aria-atomic="true" className="sr-only" />
    </div>
  );
}
