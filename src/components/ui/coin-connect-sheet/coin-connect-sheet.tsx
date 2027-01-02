"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type Ref,
} from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useDragControls,
  useIsPresent,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  type MotionStyle,
  type PanInfo,
} from "motion/react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { RollingDigits } from "@/components/ui/rolling-digits/rolling-digits";
import { duration, ease, spring } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** Where the sheet is in the flow. */
export type ConnectStep = "choose" | "explain" | "connecting" | "done" | "error";

export interface ConnectService {
  /** Stable id. */
  id: string;
  /** Service name. */
  name: string;
  /** What is printed on the coin: a letter or an icon drawn in currentColor. */
  mark: ReactNode;
  /** Coin color, as any CSS color. The mark is white, so keep it fairly dark. */
  color: string;
}

export interface ConnectGroup {
  /** Passed to onConnect. */
  id: string;
  /** Row title and heading of the next step. */
  title: string;
  /** One line under the title. */
  description: string;
  /** Services shown on the coins. */
  services: ConnectService[];
}

export interface ConnectStepText {
  /** Step title. */
  title: string;
  /** One or two lines about the step. */
  text: string;
}

export interface ConnectSuccess {
  /** Heading of the last step. */
  title: string;
  /** Short text under it. */
  text: string;
}

export interface ConnectState {
  /** Step the sheet is on. */
  step: ConnectStep;
  /** Whether the sheet is open. */
  open: boolean;
  /** True once any group has connected. */
  connected: boolean;
  /** Ids of the connected groups. */
  connectedIds: string[];
  /** Opens the sheet. */
  openSheet: () => void;
}

export interface CoinConnectSheetProps {
  /** Controlled open state. */
  open?: boolean;
  /** Called when the sheet opens or closes. */
  onOpenChange?: (open: boolean) => void;
  /** Controlled step. */
  step?: ConnectStep;
  /** First step when uncontrolled. @default "choose" */
  defaultStep?: ConnectStep;
  /** Called when the step changes. */
  onStepChange?: (step: ConnectStep) => void;
  /** Kinds of accounts to choose from. */
  groups?: ConnectGroup[];
  /** Numbered steps shown before connecting. */
  steps?: ConnectStepText[];
  /** Connects the chosen group. A rejection shows the error step. */
  onConnect?: (groupId: string) => Promise<unknown>;
  /** Heading and text of the last step. */
  success?: ConnectSuccess;
  /** The page behind the sheet. Call state.openSheet() to open it. */
  children?: (state: ConnectState) => ReactNode;
  /** Classes for the element around the page. */
  className?: string;
}

const letter = (id: string, name: string, mark: string, color: string): ConnectService => ({ id, name, mark, color });

const GROUPS: ConnectGroup[] = [
  {
    id: "money",
    title: "Bank accounts",
    description: "Balances and payments",
    services: [
      letter("corvane", "Corvane Bank", "C", "#1d6b57"),
      letter("pylonix", "Pylonix Credit", "P", "#c2410c"),
      letter("fernwick", "Fernwick Savings", "F", "#a16207"),
      letter("halvane", "Halvane Pay", "H", "#4f46e5"),
      letter("orbiq", "Orbiq Card", "O", "#0e7490"),
      letter("lumivo", "Lumivo Wallet", "L", "#be185d"),
    ],
  },
  {
    id: "tools",
    title: "Work tools",
    description: "Subscriptions and invoices",
    services: [
      letter("mosaiq", "Mosaiq", "M", "#7c3aed"),
      letter("tessaly", "Tessaly", "T", "#15803d"),
      letter("quorvex", "Quorvex", "Q", "#1d4ed8"),
      letter("brightloom", "Brightloom", "B", "#b45309"),
      letter("nimbra", "Nimbra", "N", "#334155"),
      letter("driftwell", "Driftwell", "D", "#0f766e"),
    ],
  },
];

const STEPS: ConnectStepText[] = [
  { title: "Choose where to look", text: "Sign in once. Passwords stay with the service." },
  { title: "See it add up", text: "New entries appear as soon as they are booked." },
];

const SUCCESS: ConnectSuccess = { title: "You’re connected", text: "Your page is filling in behind this sheet." };

const connectLater = () => new Promise<void>((resolve) => window.setTimeout(resolve, 1800));

/* -------------------------------------------------------------------------- default page */

const ROWS = [
  { label: "Market stall", note: "Saturdays", amount: "$1,280.00" },
  { label: "Workshop rent", note: "Due on the fifth", amount: "$760.00" },
  { label: "Flour and seeds", note: "Two deliveries", amount: "$214.40" },
  { label: "Van repair", note: "Paid in two parts", amount: "$325.00" },
];

const focusRing = "focus-visible:ring-2 focus-visible:ring-ring";
const primaryButton = cn(
  "flex h-12 w-full cursor-pointer items-center justify-center rounded-full bg-foreground px-5 text-[15px] font-semibold text-background transition-transform active:scale-[0.98] focus-visible:ring-offset-2 focus-visible:ring-offset-background",
  focusRing,
);

function DefaultPage({ state }: { state: ConnectState }) {
  return (
    <div className="mx-auto flex min-h-[600px] w-full max-w-[390px] flex-col rounded-[34px] border border-border bg-background px-5 pt-14 pb-6 text-foreground">
      <p className="text-center text-sm text-muted-foreground">Balance</p>
      <p className="mt-1 text-center text-4xl font-semibold tracking-tight">
        <RollingDigits value={state.connected ? 18640.2 : 0} decimals={2} format={{ style: "currency", currency: "USD" }} animateOnMount={false} />
      </p>
      {state.connected ? (
        <>
          <p className="mt-10 text-xs text-muted-foreground">This month</p>
          <ul className="mt-2">
            {ROWS.map((row) => (
              <li key={row.label} className="flex items-center justify-between gap-3 py-2.5">
                <span>
                  <span className="block text-sm font-semibold">{row.label}</span>
                  <span className="block text-xs text-muted-foreground">{row.note}</span>
                </span>
                <span className="text-sm tabular-nums">{row.amount}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className="mt-16 text-center">
          <p className="text-[15px] font-semibold">No accounts here yet</p>
          <p className="mx-auto mt-1 max-w-[30ch] text-[13px] leading-5 text-balance text-muted-foreground">Add the first one and this page fills itself.</p>
        </div>
      )}
      <div className="mt-auto pt-6">
        <button type="button" onClick={state.openSheet} className={primaryButton}>
          {state.connected ? "Connect another" : "Connect an account"}
        </button>
        <p className="mt-3 text-center text-xs text-muted-foreground">Sample data</p>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- coins */

type StageMode = "ring" | "orbit" | "fallen" | "gather";

interface Pose {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  s: number;
}

const COIN = 92;
const THICK = 9;
const SEGMENTS = 20;
const MAX_COINS = 12;
const SPEED: Record<StageMode, number> = { ring: 72, orbit: 26, fallen: 0, gather: 0 };
const CONNECTING_SPEED = 66;
const TO_RAD = Math.PI / 180;
const POSE_KEYS = ["x", "y", "z", "rx", "ry", "rz", "s"] as const;

const round = (value: number) => Math.round(value * 100) / 100;

interface Arrangement {
  mode: StageMode;
  /** Slots that stay on stage once the ring has broken up. */
  picked: readonly number[];
  count: number;
  /** Reduced motion: coins stand in a fan. */
  still: boolean;
}

/** Where coin `slot` wants to be, `since` seconds after the arrangement began. */
function targetPose(slot: number, { mode, picked, count, still }: Arrangement, phase: number, since: number): Pose {
  const pose: Pose = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1 };
  const order = picked.indexOf(slot);

  if (mode === "gather") {
    pose.z = slot * 0.6;
    pose.s = still ? 0 : 0.82 * Math.max(0, Math.min(1, 1 - (since - 0.42) / 0.26));
    return pose;
  }

  if (still) {
    const list = mode === "ring" ? Math.min(count, 7) : picked.length;
    const at = mode === "ring" ? (slot < list ? slot : -1) : order;
    if (at < 0) return { ...pose, z: -80, s: 0 };
    const from = at - (list - 1) / 2;
    const gap = mode === "ring" ? 34 : Math.min(54, 200 / Math.max(1, list - 1));
    pose.x = from * gap;
    pose.y = from * from * 1.6;
    pose.z = at * 3;
    pose.rz = from * 5;
    pose.s = mode === "ring" ? 0.94 : 1.04;
  } else if (mode === "ring") {
    // Every coin is a spoke of a wheel: edge-on in front, face-on at the sides.
    const angle = phase + (slot * 360) / count;
    pose.x = Math.sin(angle * TO_RAD) * 98;
    pose.z = Math.cos(angle * TO_RAD) * 98;
    pose.ry = angle + 90;
    return pose;
  } else {
    if (order < 0) return { ...pose, z: -90, s: 0 };
    const angle = phase + (order * 360) / picked.length;
    pose.x = Math.sin(angle * TO_RAD) * (picked.length > 1 ? 86 : 0);
    pose.z = Math.cos(angle * TO_RAD) * 70;
    pose.ry = Math.sin(angle * TO_RAD) * 24;
    pose.s = 1.12;
  }

  if (mode === "fallen" && order === 0) {
    pose.y += 34;
    pose.rx = 70;
    pose.rz = -18;
  }
  return pose;
}

interface Engine {
  phase: number;
  velocity: number;
  /** Seconds since the arrangement changed. */
  since: number;
  current: Pose[];
  delta: Pose[];
  arrangement: Arrangement | null;
  dragging: boolean;
  lastX: number;
  lastTime: number;
}

function wrapAngle(value: number) {
  return ((((value + 180) % 360) + 360) % 360) - 180;
}

function transformOf(pose: Pose) {
  return `translate3d(${round(pose.x)}px, ${round(pose.y)}px, ${round(pose.z)}px) rotateZ(${round(pose.rz)}deg) rotateY(${round(pose.ry)}deg) rotateX(${round(pose.rx)}deg) scale3d(${round(pose.s)}, ${round(pose.s)}, ${round(pose.s)})`;
}

function Coin({ service, coinRef }: { service: ConnectService; coinRef: Ref<HTMLDivElement> }) {
  const radius = COIN / 2;
  // Slat corners meet the faces' edge, so the rim never pokes out past them.
  const width = round(2 * radius * Math.sin(Math.PI / SEGMENTS) + 0.6);
  const reach = round(radius * Math.cos(Math.PI / SEGMENTS));
  const face = "absolute inset-0 grid place-items-center rounded-full text-[38px] font-bold text-white [backface-visibility:hidden]";
  const paint = {
    background: `linear-gradient(140deg, rgb(255 255 255 / 0.24), rgb(255 255 255 / 0) 46%, rgb(0 0 0 / 0.14)), ${service.color}`,
    boxShadow: `inset 0 0 0 2px rgb(0 0 0 / 0.12), inset 0 0 0 7px rgb(255 255 255 / 0.13), inset 0 0 0 8px rgb(0 0 0 / 0.14)`,
  };

  return (
    <div ref={coinRef} className="absolute [transform-style:preserve-3d]" style={{ width: COIN, height: COIN, left: -radius, top: -radius, visibility: "hidden" }}>
      {Array.from({ length: SEGMENTS }, (_, i) => {
        const angle = (i * 360) / SEGMENTS;
        const shade = Math.round(72 + Math.cos((angle + 35) * TO_RAD) * 14);
        return (
          <span
            key={i}
            className="absolute top-1/2 left-1/2"
            style={{
              width,
              height: THICK,
              marginLeft: -width / 2,
              marginTop: -THICK / 2,
              background: `color-mix(in oklab, ${service.color} ${shade}%, black)`,
              transform: `rotateZ(${angle}deg) translateY(${-reach}px) rotateX(90deg)`,
            }}
          />
        );
      })}
      {[0, 180].map((turn) => (
        <span key={turn} className={face} style={{ ...paint, transform: `rotateY(${turn}deg) translateZ(${THICK / 2 + 0.2}px)` }}>
          <span className="grid size-11 place-items-center leading-none [&>svg]:size-full">{service.mark}</span>
        </span>
      ))}
    </div>
  );
}

interface CoinStageProps {
  coins: ConnectService[];
  picked: readonly number[];
  mode: StageMode;
  hurried: boolean;
  still: boolean;
}

function CoinStage({ coins, picked, mode, hurried, still }: CoinStageProps) {
  const stage = useRef<HTMLDivElement>(null);
  const nodes = useRef<(HTMLDivElement | null)[]>([]);
  const engine = useRef<Engine>({ phase: 8, velocity: 0, since: 10, current: [], delta: [], arrangement: null, dragging: false, lastX: 0, lastTime: 0 });
  const wake = useRef<() => void>(() => {});
  const pickedKey = picked.join(",");
  const count = coins.length;
  const ringKey = coins.map((service) => service.id).join(",");
  const speed = mode === "orbit" && hurried ? CONNECTING_SPEED : SPEED[mode];

  useEffect(() => {
    const state = engine.current;
    const arrangement: Arrangement = { mode, picked: pickedKey ? pickedKey.split(",").map(Number) : [], count, still };
    const previous = state.arrangement;
    const changed = !previous || previous.mode !== mode || previous.count !== count || previous.picked.join(",") !== pickedKey || previous.still !== still;
    if (changed) {
      // Keep whatever is on screen and let the difference to the new places die away.
      state.since = previous && !still ? 0 : 10;
      state.delta = Array.from({ length: count }, (_, slot) => {
        const to = targetPose(slot, arrangement, state.phase, 0);
        const from = state.current[slot] ?? to;
        const delta = { ...to };
        for (const key of POSE_KEYS) delta[key] = from[key] - to[key];
        delta.rx = wrapAngle(delta.rx);
        delta.ry = wrapAngle(delta.ry);
        delta.rz = wrapAngle(delta.rz);
        return delta;
      });
      state.arrangement = arrangement;
    }

    const paint = () => {
      const t = state.since;
      for (let slot = 0; slot < count; slot++) {
        const node = nodes.current[slot];
        const delta = state.delta[slot];
        if (!node || !delta) continue;
        const pose = targetPose(slot, arrangement, state.phase, t);
        const bounces = mode === "fallen" && arrangement.picked[0] === slot;
        const left = t >= 10 ? 0 : bounces ? Math.exp(-6 * t) * Math.cos(11 * t) : (1 + 10 * t) * Math.exp(-10 * t);
        for (const key of POSE_KEYS) pose[key] += delta[key] * left;
        state.current[slot] = pose;
        node.style.transform = transformOf(pose);
        node.style.visibility = pose.s < 0.03 ? "hidden" : "visible";
      }
    };

    let frame = 0;
    let last = 0;
    let inView = true;
    const tick = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      state.since += dt;
      if (!state.dragging) {
        state.velocity += (speed - state.velocity) * (1 - Math.exp(-dt * 2.4));
        state.phase = (state.phase + state.velocity * dt) % 360;
      }
      paint();
      const busy = state.dragging || speed > 0 || Math.abs(state.velocity) > 1 || state.since < 1.4;
      frame = busy && inView && !document.hidden ? requestAnimationFrame(tick) : 0;
    };
    const start = () => {
      if (still) {
        paint();
        return;
      }
      if (frame || !inView || document.hidden) return;
      last = 0;
      frame = requestAnimationFrame(tick);
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };
    const onVisibility = () => (document.hidden ? stop() : start());
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      if (inView) start();
      else stop();
    });
    if (stage.current) observer.observe(stage.current);
    document.addEventListener("visibilitychange", onVisibility);
    wake.current = start;
    paint();
    start();

    return () => {
      stop();
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      wake.current = () => {};
    };
    // ringKey: new coin elements start hidden and have to be placed again.
  }, [mode, pickedKey, ringKey, count, speed, still]);

  const release = () => {
    const state = engine.current;
    if (!state.dragging) return;
    state.dragging = false;
    // A finger that rested before lifting throws nothing.
    if (performance.now() - state.lastTime > 90) state.velocity = 0;
    wake.current();
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (still || event.button !== 0) return;
    const state = engine.current;
    state.dragging = true;
    state.velocity = 0;
    state.lastX = event.clientX;
    state.lastTime = performance.now();
    event.currentTarget.setPointerCapture(event.pointerId);
    wake.current();
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = engine.current;
    if (!state.dragging) return;
    const now = performance.now();
    const turned = (event.clientX - state.lastX) * 0.6;
    state.phase = (state.phase + turned) % 360;
    state.velocity = Math.max(-480, Math.min(480, turned / Math.max(0.008, (now - state.lastTime) / 1000)));
    state.lastX = event.clientX;
    state.lastTime = now;
  };

  return (
    <div
      ref={stage}
      aria-hidden="true"
      className="relative h-[152px] w-full touch-pan-y select-none"
      style={{ perspective: 720 }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      <div className="absolute top-1/2 left-1/2 [transform-style:preserve-3d]">
        {coins.map((service, slot) => (
          <Coin
            key={`${slot}-${service.id}`}
            service={service}
            coinRef={(node) => {
              nodes.current[slot] = node;
            }}
          />
        ))}
      </div>
      <AnimatePresence>
        {mode === "gather" ? (
          <motion.span
            key="badge"
            className="absolute top-1/2 left-1/2 -mt-12 -ml-12 grid size-24 place-items-center rounded-full border border-primary/25 bg-primary/10"
            initial={still ? { opacity: 0 } : { opacity: 0, scale: 0.4 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, transition: { duration: duration.quick } }}
            transition={still ? { duration: duration.base } : { ...spring.bouncy, delay: 0.46, opacity: { delay: 0.46, duration: duration.quick } }}
          >
            <span className="grid grid-cols-3 gap-[5px]">
              {Array.from({ length: 9 }, (_, i) => (
                <motion.span
                  key={i}
                  className="size-2.5 rounded-[3px] bg-primary"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: i === 7 ? 0 : 1 }}
                  transition={{ delay: still ? 0 : 0.56 + i * 0.035, duration: duration.quick }}
                />
              ))}
            </span>
          </motion.span>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/** One of each service, the groups taking turns, up to `MAX_COINS`, repeated until the ring looks full. */
function ringOf(groups: ConnectGroup[]): ConnectService[] {
  const unique = new Map<string, ConnectService>();
  const longest = Math.max(0, ...groups.map((group) => group.services.length));
  for (let i = 0; i < longest && unique.size < MAX_COINS; i++) {
    for (const group of groups) {
      const service = group.services[i];
      if (service && unique.size < MAX_COINS) unique.set(service.id, service);
    }
  }
  const list = [...unique.values()];
  if (!list.length) return [];
  return Array.from({ length: Math.max(list.length, 10) }, (_, i) => list[i % list.length]);
}

/** The ring slots that stay for one group: three to five coins, its own services first. */
function pickedOf(ring: ConnectService[], group: ConnectGroup | undefined): number[] {
  if (!group) return [];
  const ids = new Set(group.services.map((service) => service.id));
  const seen = new Set<string>();
  const first: number[] = [];
  const again: number[] = [];
  ring.forEach((service, slot) => {
    if (!ids.has(service.id)) return;
    (seen.has(service.id) ? again : first).push(slot);
    seen.add(service.id);
  });
  const chosen = first.slice(0, 5);
  while (chosen.length < 3 && again.length) chosen.push(again.shift() ?? 0);
  return chosen;
}

/* -------------------------------------------------------------------------- sheet */

function subscribeWide(callback: () => void) {
  const query = window.matchMedia("(min-width: 640px)");
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}
const readWide = () => window.matchMedia("(min-width: 640px)").matches;

function subscribeTheme(callback: () => void) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributes: true, subtree: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

function Panel({ ref, still, children }: { ref?: Ref<HTMLDivElement>; still: boolean; children: ReactNode }) {
  const present = useIsPresent();
  return (
    <motion.div
      ref={ref}
      inert={!present}
      className="w-full px-4 pb-4 text-center"
      initial={{ opacity: 0, y: still ? 0 : 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: still ? 0 : -8, pointerEvents: "none" }}
      transition={{ duration: duration.base, ease: ease.out }}
    >
      {children}
    </motion.div>
  );
}

/** The heading of a step. It is the dialog's title while its panel is the current one. */
function Heading({ headingRef, children }: { headingRef: (node: HTMLHeadingElement | null) => void; children: ReactNode }) {
  const present = useIsPresent();
  const className = cn("mx-auto w-fit rounded-md px-2 text-[19px] leading-7 font-semibold tracking-tight text-balance", focusRing);
  return present ? (
    <Dialog.Title ref={headingRef} tabIndex={-1} className={className}>
      {children}
    </Dialog.Title>
  ) : (
    <h2 className={className}>{children}</h2>
  );
}

const sub = "mx-auto mt-1 max-w-[34ch] text-[13px] leading-5 text-balance text-muted-foreground";

interface SheetProps {
  step: ConnectStep;
  groups: ConnectGroup[];
  group: ConnectGroup | undefined;
  steps: ConnectStepText[];
  success: ConnectSuccess;
  theme: string | undefined;
  asked: boolean;
  onChoose: (id: string) => void;
  onBack: () => void;
  onConnect: () => void;
  onKeep: () => void;
  onRequestClose: () => void;
}

function Sheet({ step, groups, group, steps, success, theme, asked, onChoose, onBack, onConnect, onKeep, onRequestClose }: SheetProps) {
  const still = useReducedMotion() ?? false;
  const wide = useSyncExternalStore(subscribeWide, readWide, () => false);
  const drag = useDragControls();
  const heading = useRef<HTMLHeadingElement | null>(null);
  // There is no Dialog.Trigger: whatever had focus when the sheet opened gets it back.
  const opener = useRef<HTMLElement | null>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const [body, setBody] = useState<HTMLDivElement | null>(null);
  const height = useMotionValue(0);
  const heightPx = useMotionTemplate`${height}px`;

  useEffect(() => {
    if (!body) return;
    let first = true;
    let controls: { stop: () => void } | undefined;
    const follow = () => {
      const next = body.offsetHeight;
      controls?.stop();
      if (first || still) height.jump(next);
      else controls = animate(height, next, { type: "spring", stiffness: 320, damping: 32 });
      first = false;
    };
    const observer = new ResizeObserver(follow);
    follow();
    observer.observe(body);
    return () => {
      observer.disconnect();
      controls?.stop();
    };
  }, [body, height, still]);

  useEffect(() => {
    // After the dialog's own focus handling on the first open, and at every step after.
    const frame = requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [step]);

  const wasAsked = useRef(false);
  useEffect(() => {
    if (asked) keep.current?.focus();
    else if (wasAsked.current) heading.current?.focus({ preventScroll: true });
    wasAsked.current = asked;
  }, [asked]);

  const ring = useMemo(() => ringOf(groups), [groups]);
  const picked = pickedOf(ring, group);
  const mode: StageMode = step === "choose" ? "ring" : step === "done" ? "gather" : step === "error" ? "fallen" : "orbit";
  const panel = step === "connecting" ? "explain" : step;
  const setHeading = (node: HTMLHeadingElement | null) => {
    if (node) heading.current = node;
  };
  const roundButton = cn(
    "absolute top-5 z-10 grid size-11 cursor-pointer place-items-center rounded-full border border-border/60 bg-popover text-foreground shadow-[0_4px_14px_-6px_rgb(0_0_0/0.25)] transition-transform active:scale-95",
    focusRing,
  );

  const onDragEnd = (_: PointerEvent, info: PanInfo) => {
    if (info.offset.y > 90 || info.velocity.y > 550) onRequestClose();
  };

  const closed = wide || still ? { opacity: 0, y: still ? 0 : 24 } : { opacity: 1, y: "100%" };

  return (
    <Dialog.Portal forceMount>
      <Dialog.Overlay asChild forceMount>
        <motion.div
          data-theme={theme}
          className="fixed inset-0 z-50 bg-black/40"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: duration.base }}
        />
      </Dialog.Overlay>
      <Dialog.Content
        asChild
        forceMount
        aria-describedby={undefined}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          const active = document.activeElement;
          if (active instanceof HTMLElement && !(event.target instanceof Node && event.target.contains(active))) opener.current = active;
          heading.current?.focus({ preventScroll: true });
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          opener.current?.focus({ preventScroll: true });
        }}
      >
        <motion.div
          data-theme={theme}
          drag={still ? false : "y"}
          dragListener={false}
          dragControls={drag}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 0.7 }}
          onDragEnd={onDragEnd}
          initial={closed}
          animate={{ opacity: 1, y: 0 }}
          exit={closed}
          transition={{ type: "spring", stiffness: 340, damping: 36, opacity: { duration: duration.base } }}
          style={{ "--h": heightPx } as MotionStyle}
          className="fixed inset-x-2 bottom-2 z-50 mx-auto h-[min(760px,calc(100dvh_-_1rem))] max-w-[420px] bg-popover text-popover-foreground outline-none [--share:1] [clip-path:inset(calc((100%_-_min(var(--h),100%))*var(--share))_0px_calc((100%_-_min(var(--h),100%))*(1_-_var(--share)))_0px_round_30px)] sm:top-2 sm:my-auto sm:[--share:0.5]"
        >
          <div className="absolute inset-x-0 top-[calc((100%_-_min(var(--h),100%))*var(--share))] max-h-full overflow-x-hidden overflow-y-auto overscroll-contain">
            <div ref={setBody} className="relative">
              <div className="flex h-6 cursor-grab touch-none items-center justify-center active:cursor-grabbing" onPointerDown={(event) => drag.start(event)}>
                <span aria-hidden="true" className="h-1 w-9 rounded-full bg-foreground/15 sm:invisible" />
              </div>
              {step === "explain" || step === "error" ? (
                <button type="button" aria-label="Back" onClick={onBack} className={cn(roundButton, "left-3")}>
                  <ChevronLeft aria-hidden="true" className="size-4" />
                </button>
              ) : null}
              <button type="button" aria-label="Close" onClick={onRequestClose} className={cn(roundButton, "right-3")}>
                <X aria-hidden="true" className="size-4" />
              </button>

              <div className="pt-8">
                <CoinStage coins={ring} picked={picked} mode={mode} hurried={step === "connecting"} still={still} />
              </div>

              <div className="relative mt-4">
                <AnimatePresence mode="popLayout" initial={false}>
                  {panel === "choose" ? (
                    <Panel key="choose" still={still}>
                      <Heading headingRef={setHeading}>Connect your accounts</Heading>
                      <p className={sub}>{groups.length ? "Choose what may be read. Nothing can be moved." : "There is nothing to connect yet."}</p>
                      <ul className="mt-4 space-y-2 text-left">
                        {groups.map((item) => (
                          <li key={item.id}>
                            <button
                              type="button"
                              onClick={() => onChoose(item.id)}
                              className={cn("flex w-full cursor-pointer items-center gap-3 rounded-2xl bg-foreground/[0.045] px-4 py-3 text-left hover:bg-foreground/[0.08]", focusRing)}
                            >
                              <span className="min-w-0 flex-1">
                                <span className="block text-sm font-semibold">{item.title}</span>
                                <span className="block text-xs leading-[18px] text-muted-foreground">{item.description}</span>
                                <span className="mt-2 flex items-center">
                                  {item.services.slice(0, 3).map((service) => (
                                    <span
                                      key={service.id}
                                      aria-hidden="true"
                                      className="-mr-1.5 grid size-6 place-items-center rounded-full border-2 border-popover text-[10px] font-bold text-white [&>svg]:size-3"
                                      style={{ background: service.color }}
                                    >
                                      {service.mark}
                                    </span>
                                  ))}
                                  {item.services.length > 3 ? <span className="ml-3.5 text-xs font-medium text-muted-foreground">+{item.services.length - 3}</span> : null}
                                  <span className="sr-only">{item.services.map((service) => service.name).join(", ")}</span>
                                </span>
                              </span>
                              <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    </Panel>
                  ) : null}

                  {panel === "explain" && group ? (
                    <Panel key="explain" still={still}>
                      <Heading headingRef={setHeading}>Connect your {group.title.toLowerCase()}</Heading>
                      <p className={sub}>{group.description}, all in one place.</p>
                      {steps.length ? (
                        <ol className="mt-4 divide-y divide-border/70 rounded-2xl bg-foreground/[0.045] px-4 text-left">
                          {steps.map((item, i) => (
                            <li key={item.title} className="flex gap-3 py-3">
                              <span aria-hidden="true" className="grid size-5 shrink-0 place-items-center rounded-full bg-popover text-[11px] font-semibold">
                                {i + 1}
                              </span>
                              <span>
                                <span className="block text-sm font-semibold">{item.title}</span>
                                <span className="block text-xs leading-[18px] text-muted-foreground">{item.text}</span>
                              </span>
                            </li>
                          ))}
                        </ol>
                      ) : null}
                      {asked && step === "connecting" ? (
                        <div role="group" aria-label="Stop connecting?" className="mt-4">
                          <p className="text-[13px] font-semibold">Stop connecting? Nothing will be saved.</p>
                          <div className="mt-2 flex gap-2">
                            <button
                              ref={keep}
                              type="button"
                              onClick={onKeep}
                              className={cn("h-12 flex-1 cursor-pointer rounded-full bg-foreground/[0.07] text-sm font-semibold", focusRing)}
                            >
                              Keep waiting
                            </button>
                            <button type="button" onClick={onRequestClose} className={cn(primaryButton, "flex-1 text-sm")}>
                              Stop
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <p className="mt-3 text-xs text-muted-foreground">Remove it whenever you like</p>
                          <button
                            type="button"
                            onClick={onConnect}
                            aria-disabled={step === "connecting" || undefined}
                            className={cn(primaryButton, "mt-3", step === "connecting" && "cursor-default opacity-85 active:scale-100")}
                          >
                            {step === "connecting" ? "Connecting…" : "Connect"}
                          </button>
                        </>
                      )}
                    </Panel>
                  ) : null}

                  {panel === "done" ? (
                    <Panel key="done" still={still}>
                      <Heading headingRef={setHeading}>{success.title}</Heading>
                      <p className={sub}>{success.text}</p>
                      <button type="button" onClick={onRequestClose} className={cn(primaryButton, "mt-5")}>
                        Done
                      </button>
                    </Panel>
                  ) : null}

                  {panel === "error" && group ? (
                    <Panel key="error" still={still}>
                      <Heading headingRef={setHeading}>That didn’t connect</Heading>
                      <p className={sub}>No answer came from your {group.title.toLowerCase()}. Nothing was changed.</p>
                      <button type="button" onClick={onConnect} className={cn(primaryButton, "mt-5")}>
                        Try again
                      </button>
                    </Panel>
                  ) : null}
                </AnimatePresence>
              </div>
              <p role="status" className="sr-only">
                {step === "connecting" ? "Connecting…" : ""}
              </p>
            </div>
          </div>
        </motion.div>
      </Dialog.Content>
    </Dialog.Portal>
  );
}

export function CoinConnectSheet({
  open,
  onOpenChange,
  step,
  defaultStep = "choose",
  onStepChange,
  groups = GROUPS,
  steps = STEPS,
  onConnect = connectLater,
  success = SUCCESS,
  children,
  className,
}: CoinConnectSheetProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [internalStep, setInternalStep] = useState<ConnectStep>(defaultStep);
  const [groupId, setGroupId] = useState<string>();
  const [connectedIds, setConnectedIds] = useState<string[]>([]);
  const [asked, setAsked] = useState(false);
  const [host, setHost] = useState<HTMLDivElement | null>(null);

  const isOpen = open ?? internalOpen;
  const group = groups.find((item) => item.id === groupId) ?? groups[0];
  const wanted = step ?? internalStep;
  const current: ConnectStep = group || wanted === "done" ? wanted : "choose";

  // A sheet that finished starts over the next time it opens.
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (wasOpen !== isOpen) {
    setWasOpen(isOpen);
    if (isOpen) {
      setAsked(false);
      if (internalStep === "done") setInternalStep("choose");
    }
  }

  const theme = useSyncExternalStore(
    subscribeTheme,
    () => host?.closest("[data-theme]")?.getAttribute("data-theme") ?? undefined,
    () => undefined,
  );

  const attempt = useRef(0);
  const alive = useRef(true);
  const stepNow = useRef(current);
  useEffect(() => {
    stepNow.current = current;
  });
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const goTo = (next: ConnectStep) => {
    stepNow.current = next;
    if (step === undefined) setInternalStep(next);
    onStepChange?.(next);
  };

  const setOpen = (next: boolean) => {
    if (open === undefined) setInternalOpen(next);
    onOpenChange?.(next);
  };

  const connect = async () => {
    if (!group || stepNow.current === "connecting") return;
    const id = group.id;
    const mine = ++attempt.current;
    setAsked(false);
    goTo("connecting");
    let ok = true;
    try {
      await onConnect(id);
    } catch {
      ok = false;
    }
    // Dropped when the sheet was closed, unmounted or moved elsewhere in the meantime.
    if (!alive.current || mine !== attempt.current || stepNow.current !== "connecting") return;
    setAsked(false);
    if (ok) setConnectedIds((ids) => (ids.includes(id) ? ids : [...ids, id]));
    goTo(ok ? "done" : "error");
  };

  const requestClose = () => {
    if (current === "connecting") {
      if (!asked) {
        setAsked(true);
        return;
      }
      attempt.current++;
      goTo("explain");
    }
    setOpen(false);
  };

  const filled = current === "done" && group && !connectedIds.includes(group.id) ? [...connectedIds, group.id] : connectedIds;
  const state: ConnectState = {
    step: current,
    open: isOpen,
    connected: filled.length > 0 || current === "done",
    connectedIds: filled,
    openSheet: () => setOpen(true),
  };

  return (
    <div ref={setHost} className={cn("w-full", className)}>
      {children ? children(state) : <DefaultPage state={state} />}
      <Dialog.Root
        open={isOpen}
        onOpenChange={(next) => {
          if (next) setOpen(true);
          else requestClose();
        }}
      >
        <AnimatePresence>
          {isOpen ? (
            <Sheet
              key="sheet"
              step={current}
              groups={groups}
              group={group}
              steps={steps}
              success={success}
              theme={theme}
              asked={asked}
              onChoose={(id) => {
                setGroupId(id);
                goTo("explain");
              }}
              onBack={() => goTo(current === "error" ? "explain" : "choose")}
              onConnect={connect}
              onKeep={() => setAsked(false)}
              onRequestClose={requestClose}
            />
          ) : null}
        </AnimatePresence>
      </Dialog.Root>
    </div>
  );
}
