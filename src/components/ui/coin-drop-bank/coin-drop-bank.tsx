"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { ArrowUpRight, Minus } from "lucide-react";
import { RollingDigits } from "@/components/ui/rolling-digits/rolling-digits";
import {
  BANK_VIEW,
  BELLY,
  BODY_PATH,
  BODY_SHAPES,
  chartBars,
  COIN_BANK_PALETTE,
  COIN_EDGE_PATH,
  COIN_SHAPES,
  EAR_PIVOT,
  EYES,
  FAR_EAR_SHAPES,
  FAR_LEG_SHAPES,
  GROUND_Y,
  HOVER,
  MOUTH_SHAPE,
  NEAR_EAR_SHAPES,
  NEAR_LEG_SHAPES,
  SHADOW_SHAPES,
  SLOT,
  SLOT_SHAPES,
  SNOUT_SHAPES,
  tailPath,
  TILTED_COIN_SHAPES,
  type CoinBankPalette,
  type CoinBankShape,
} from "@/lib/coin-bank/art";
import { createGaze } from "@/lib/gaze";
import { cn } from "@/lib/utils";

/** The small caps link above the headline. */
export interface CoinDropBankLink {
  /** Link text. */
  label: string;
  /** Destination. */
  href: string;
}

export interface CoinDropBankProps extends Omit<ComponentProps<"section">, "title" | "children" | "defaultValue" | "ref"> {
  /** Amount saved, in whole currency units (controlled). A rise drops a coin in; a fall slides one out. */
  value?: number;
  /** Starting amount when uncontrolled. @default 640 */
  defaultValue?: number;
  /** Called with the new amount when a button is pressed or a coin is dropped on the bank. */
  onValueChange?: (value: number) => void;
  /** The savings goal, in the same units. @default 1200 */
  goal?: number;
  /** ISO 4217 currency. @default "USD" */
  currency?: string;
  /** Locale for money. @default "en-US" */
  locale?: string;
  /** Deposit buttons, up to three, smallest first. The first is also what Withdraw takes out. @default [10, 25, 50] */
  amounts?: number[];
  /** Past balances, oldest first. They set the heights of the faint bars behind the bank. */
  history?: number[];
  /** Headline. It also names the meter. @default "Boat fund, coin by coin." */
  title?: ReactNode;
  /** Link above the headline. Pass `null` to leave it out. @default { label: "Add to the fund", href: "#fund" } */
  eyebrow?: CoinDropBankLink | null;
  /** Small print in the corner. Pass `null` to leave it out. @default "Sample data" */
  note?: ReactNode;
  /** Color overrides. The card keeps these colors in light and dark themes. */
  palette?: Partial<CoinBankPalette>;
  /** Called when a deposit takes the amount from below the goal to the goal or past it. */
  onGoalReached?: () => void;
  /** Classes for the card. */
  className?: string;
}

const DEFAULT_AMOUNTS = [10, 25, 50];
const DEFAULT_EYEBROW: CoinDropBankLink = { label: "Add to the fund", href: "#fund" };
const COIN_RADII = [44, 52, 60];
/** Deposit coins in the air at once; the last two pool slots are the dragged and the withdrawn coin. */
const QUEUE = 4;
const DRAG_COIN = 4;
const OUT_COIN = 5;
const RISE_MS = 560;
const HOLD_MS = 110;
const DROP_MS = 170;
const GAP_MS = 120;
const OUT_MS = 850;
const TOUCH_HOLD_MS = 150;
/** Big coins cut off by the card edges: center as a share of the stage, size and tilt. */
const BIG_COINS = [
  { x: 0, y: 14, size: 23, tilt: -20 },
  { x: 100, y: 0, size: 27, tilt: 18 },
  { x: 0, y: 90, size: 22, tilt: 14 },
  { x: 99, y: 81, size: 20, tilt: -12 },
];
const EMPTY_POOL = [0, 1, 2, 3, DRAG_COIN, OUT_COIN];

const r2 = (n: number) => Math.round(n * 100) / 100;
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const easeInOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const levelTop = (value: number, goal: number) => r2(BELLY.bottom - (BELLY.bottom - BELLY.top) * clamp01(goal > 0 ? value / goal : 0));
const WAVE = "M40 0q30 -7 60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0";

function moneyParts(value: number, currency: string, locale: string) {
  const decimals = Number.isInteger(value) ? 0 : 2;
  const format: Intl.NumberFormatOptions = { style: "currency", currency };
  const text = new Intl.NumberFormat(locale, { ...format, minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value);
  return { decimals, format, text };
}

function Shapes({ list, colors }: { list: CoinBankShape[]; colors: CoinBankPalette }) {
  return list.map((shape, index) => (
    <path
      key={index}
      d={shape.d}
      fill={shape.fill ? colors[shape.fill] : "none"}
      stroke={shape.stroke ? colors[shape.stroke] : undefined}
      strokeWidth={shape.width}
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity={shape.opacity}
    />
  ));
}

/** A coin of radius 50 around 0,0, with its thickness showing on the left. */
function Coin({ colors }: { colors: CoinBankPalette }) {
  return (
    <>
      <path d={COIN_EDGE_PATH} fill={colors.edge} transform="translate(-9 3)" />
      <path d={COIN_EDGE_PATH} fill={colors.rim} transform="translate(-5 1.5)" />
      <Shapes list={COIN_SHAPES} colors={colors} />
    </>
  );
}

interface Point {
  x: number;
  y: number;
}

interface Flight {
  slot: number;
  from: Point;
  radius: number;
  /** Milliseconds since it was thrown; negative while it waits its turn. */
  t: number;
  /** The amount once it lands, and what it adds. */
  after: number;
  delta: number;
}

interface Engine {
  sync(value: number): void;
  setGoal(goal: number): void;
  /** Shows or moves the coin being dragged; null puts it away. */
  drag(client: Point | null, radius: number): void;
  /** True when a viewport point is on the bank. */
  hits(client: Point): boolean;
}

/**
 * A savings goal as a faceted piggy bank. A deposit throws a coin that turns twice, stands over the
 * slot and drops in; the bank squashes, flicks its ears and blinks while the amount rolls up and the
 * line in its belly rises. A withdrawal tips the bank and slides a coin out, and reaching the goal
 * spins the big coins and uncurls the tail. Coins can also be dragged from the tray onto the bank.
 */
export function CoinDropBank({
  value: valueProp,
  defaultValue = 640,
  onValueChange,
  goal = 1200,
  currency = "USD",
  locale = "en-US",
  amounts = DEFAULT_AMOUNTS,
  history,
  title = (
    <>
      Boat fund,
      <br />
      coin by coin.
    </>
  ),
  eyebrow = DEFAULT_EYEBROW,
  note = "Sample data",
  palette,
  onGoalReached,
  className,
  style,
  ...props
}: CoinDropBankProps) {
  const uid = useId().replace(/[^\w-]/g, "");
  const colors: CoinBankPalette = { ...COIN_BANK_PALETTE, ...palette };
  const [inner, setInner] = useState(defaultValue);
  const value = valueProp ?? inner;
  const [shown, setShown] = useState(value);
  const [initialTop] = useState(() => levelTop(value, goal));
  const [message, setMessage] = useState("");

  const cardRef = useRef<HTMLElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const bankRef = useRef<SVGGElement>(null);
  const nearEarRef = useRef<SVGGElement>(null);
  const farEarRef = useRef<SVGGElement>(null);
  const tailRefs = useRef<(SVGPathElement | null)[]>([]);
  const levelRef = useRef<SVGGElement>(null);
  const slotRef = useRef<SVGGElement>(null);
  const restRef = useRef<SVGGElement>(null);
  const flyRefs = useRef<(SVGGElement | null)[]>([]);
  const pupilRefs = useRef<(SVGGElement | null)[]>([]);
  const lidRefs = useRef<(SVGGElement | null)[]>([]);
  const bigRefs = useRef<(HTMLDivElement | null)[]>([]);
  const amountRef = useRef<HTMLDivElement>(null);
  const trayRef = useRef<HTMLDivElement>(null);
  const originRef = useRef<Point | null>(null);
  const engineRef = useRef<Engine | null>(null);
  const dragRef = useRef({ id: -1, x: 0, y: 0, armed: false, moved: false, suppress: false, timer: 0, suppressTimer: 0 });
  const live = useRef({ value, goal, currency, locale, amounts, onGoalReached });

  useEffect(() => {
    live.current = { value, goal, currency, locale, amounts, onGoalReached };
  });

  useEffect(() => {
    const card = cardRef.current;
    const svg = svgRef.current;
    if (!card || !svg) return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");

    let inView = false;
    let raf = 0;
    let last = 0;
    let clock = 0;
    let target = live.current.value;
    let reported = target;
    let goalNow = live.current.goal;
    let level = levelTop(target, goalNow);
    let levelVelocity = 0;
    let flights: Flight[] = [];
    let landedAt = -1e9;
    let emptiedAt = -1e9;
    let outAt = -1e9;
    let outRadius = COIN_RADII[0];
    let partyAt = -1e9;
    let slotOpen = 1;
    let dragNear = false;
    let disposed = false;

    const animated = () => inView && !document.hidden && !media.matches;

    /** Viewport point to viewBox units. */
    const toStage = (client: Point): Point => {
      const matrix = svg.getScreenCTM();
      if (!matrix) return { x: HOVER.x, y: BANK_VIEW.y + BANK_VIEW.height };
      const point = new DOMPoint(client.x, client.y).matrixTransform(matrix.inverse());
      return { x: point.x, y: point.y };
    };

    /** Draws one pooled coin; `clip` hides what has gone below the slot. */
    const coin = (slot: number, at: Point | null, radius = 0, turn = 1, clip = false, opacity = 1) => {
      const node = flyRefs.current[slot];
      const body = node?.firstElementChild;
      if (!node || !body) return;
      if (!at) {
        node.style.display = "none";
        return;
      }
      node.style.display = "";
      node.style.opacity = String(r2(opacity));
      if (clip) node.setAttribute("clip-path", `url(#${uid}-slot)`);
      else node.removeAttribute("clip-path");
      const sx = Math.abs(turn) < 0.08 ? 0.08 : turn;
      body.setAttribute("transform", `translate(${r2(at.x)} ${r2(at.y)}) scale(${r2((radius / 50) * sx)} ${r2(radius / 50)})`);
    };

    const paintLevel = () => levelRef.current?.setAttribute("transform", `translate(0 ${r2(level)})`);

    const fade = () => {
      for (const node of [levelRef.current, amountRef.current]) node?.animate?.([{ opacity: 0.2 }, { opacity: 1 }], { duration: 260, easing: "ease-out" });
    };

    /** Moves the number on: rolls it, announces it once and celebrates a reached goal. */
    const report = (after: number, delta: number) => {
      const before = reported;
      reported = after;
      const { currency: code, locale: tag, goal: total } = live.current;
      const money = (n: number) => moneyParts(n, code, tag).text;
      setShown(after);
      setMessage(`${delta >= 0 ? "Deposited" : "Withdrew"} ${money(Math.abs(delta))}. ${money(after)} of ${money(total)} saved.`);
      if (before < total && after >= total) {
        if (animated()) partyAt = clock;
        live.current.onGoalReached?.();
      }
      if (!animated()) {
        level = levelTop(after, goalNow);
        levelVelocity = 0;
        paintLevel();
        fade();
      }
    };

    /** Lands everything in the air at once, for when nobody can watch. */
    const flush = () => {
      const queued = flights;
      flights = [];
      for (const slot of EMPTY_POOL) coin(slot, null);
      outAt = -1e9;
      if (queued.length) report(queued[queued.length - 1].after, queued.reduce((sum, f) => sum + f.delta, 0));
    };

    /** Puts every moving part back where it rests. */
    const settle = () => {
      landedAt = outAt = partyAt = -1e9;
      slotOpen = 1;
      level = levelTop(reported, goalNow);
      levelVelocity = 0;
      paintLevel();
      bankRef.current?.removeAttribute("transform");
      nearEarRef.current?.removeAttribute("transform");
      farEarRef.current?.removeAttribute("transform");
      slotRef.current?.removeAttribute("transform");
      for (const node of tailRefs.current) node?.setAttribute("d", tailPath(0));
      for (const node of bigRefs.current) if (node) node.style.transform = "";
      const rest = restRef.current;
      if (rest) {
        rest.style.opacity = "1";
        rest.removeAttribute("transform");
      }
    };

    const paint = (dt: number) => {
      // Deposits.
      let landing = false;
      for (const flight of flights) {
        flight.t += dt * 1000;
        const t = flight.t;
        if (t < 0) {
          coin(flight.slot, null);
          continue;
        }
        if (t < RISE_MS) {
          const p = t / RISE_MS;
          const e = easeInOut(p);
          coin(
            flight.slot,
            { x: flight.from.x + (HOVER.x - flight.from.x) * e, y: flight.from.y + (HOVER.y - flight.from.y) * e - Math.sin(Math.PI * p) * 70 },
            flight.radius * (0.55 + 0.45 * e),
            Math.cos(p * Math.PI * 4),
          );
        } else if (t < RISE_MS + HOLD_MS) {
          landing = true;
          coin(flight.slot, HOVER, flight.radius);
        } else {
          landing = true;
          const q = clamp01((t - RISE_MS - HOLD_MS) / DROP_MS);
          coin(flight.slot, { x: HOVER.x, y: HOVER.y + (SLOT.y + flight.radius + 8 - HOVER.y) * q * q }, flight.radius, 1, true);
        }
      }
      while (flights.length && flights[0].t >= RISE_MS + HOLD_MS + DROP_MS) {
        const flight = flights.shift();
        if (!flight) break;
        coin(flight.slot, null);
        landedAt = clock;
        if (!flights.length) emptiedAt = clock;
        gaze.blink(undefined, 160);
        report(flight.after, flight.delta);
      }

      // Withdrawal: the bank tips and a coin slides out.
      const out = (clock - outAt) * 1000;
      let lean = 0;
      if (out >= 0 && out < OUT_MS) {
        const p = out / OUT_MS;
        lean = Math.sin(Math.PI * clamp01(p / 0.8)) * 7;
        if (p < 0.25) coin(OUT_COIN, { x: SLOT.x, y: SLOT.y + 40 - (p / 0.25) * 100 }, outRadius, 1, true);
        else {
          const q = (p - 0.25) / 0.75;
          coin(
            OUT_COIN,
            { x: SLOT.x + 232 * q, y: SLOT.y - 60 + 340 * q * q - 60 * Math.sin(Math.PI * q) },
            outRadius,
            Math.cos(q * Math.PI * 2),
            false,
            1 - clamp01((q - 0.75) / 0.25),
          );
        }
      } else coin(OUT_COIN, null);

      // Squash 4%, ears flick.
      const since = clock - landedAt;
      const squash = since < 1 ? 0.04 * Math.exp(-since * 6) * Math.cos(since * 19) : 0;
      const flick = since < 1 ? Math.exp(-since * 6) * Math.sin(since * 22) * 16 : 0;
      bankRef.current?.setAttribute(
        "transform",
        `rotate(${r2(lean)} 370 ${GROUND_Y}) translate(270 ${GROUND_Y}) scale(${Math.round((1 + squash * 0.7) * 1000) / 1000} ${Math.round((1 - squash) * 1000) / 1000}) translate(-270 ${-GROUND_Y})`,
      );
      nearEarRef.current?.setAttribute("transform", `rotate(${r2(flick)} ${EAR_PIVOT.near.x} ${EAR_PIVOT.near.y})`);
      farEarRef.current?.setAttribute("transform", `rotate(${r2(flick * 0.7)} ${EAR_PIVOT.far.x} ${EAR_PIVOT.far.y})`);

      // The level line, on a soft spring.
      const goalTop = levelTop(reported, goalNow);
      levelVelocity += ((goalTop - level) * 90 - levelVelocity * 14) * dt;
      level += levelVelocity * dt;
      paintLevel();

      // The slot opens as a coin comes near.
      slotOpen += ((dragNear || landing ? 1.9 : 1) - slotOpen) * (1 - Math.exp(-14 * dt));
      slotRef.current?.setAttribute("transform", `translate(0 ${r2(SLOT.y * (1 - slotOpen))}) scale(1 ${r2(slotOpen)})`);

      // The coin standing in the slot comes back once the queue is empty.
      const rest = restRef.current;
      if (rest) {
        const back = flights.length || (out >= 0 && out < OUT_MS) ? 0 : clamp01((clock - emptiedAt - 0.45) / 0.3);
        rest.style.opacity = back > 0 ? "1" : "0";
        rest.setAttribute("transform", `translate(0 ${r2((1 - back) * (1 - back) * 76)})`);
      }

      // Reached goal: the big coins spin once, the tail uncurls and curls back.
      const party = clock - partyAt;
      const spin = party >= 0 && party < 1.1 ? Math.cos(easeInOut(party / 1.1) * Math.PI * 2) : 1;
      const open = party >= 0 && party < 1.6 ? Math.sin((Math.PI * party) / 1.6) : 0;
      const tail = tailPath(open);
      for (const node of tailRefs.current) node?.setAttribute("d", tail);
      bigRefs.current.forEach((node, index) => {
        if (node) node.style.transform = `translate3d(0, ${r2(Math.sin(clock * 0.9 + index * 1.7) * 6)}px, 0) scaleX(${r2(spin)})`;
      });
    };

    const tick = (now: number) => {
      raf = 0;
      if (disposed || !animated()) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      clock += dt;
      paint(dt);
      raf = requestAnimationFrame(tick);
    };

    const update = () => {
      if (animated()) {
        if (!raf) {
          last = 0;
          raf = requestAnimationFrame(tick);
        }
        return;
      }
      cancelAnimationFrame(raf);
      raf = 0;
      flush();
      settle();
    };

    const gaze = createGaze({
      host: card,
      maxOffset: 4,
      seed: "coin-drop-bank",
      eyes: pupilRefs.current.flatMap((pupil) => (pupil ? [{ pupil }] : [])),
      onLid: (_group, closed) => {
        for (const lid of lidRefs.current) if (lid) lid.style.scale = closed ? "1 0.12" : "";
      },
    });

    const io = new IntersectionObserver(([entry]) => {
      inView = entry?.isIntersecting ?? true;
      update();
    });
    io.observe(card);
    document.addEventListener("visibilitychange", update);
    media.addEventListener("change", update);

    engineRef.current = {
      sync(next) {
        if (next === target) return;
        const delta = next - target;
        target = next;
        const origin = originRef.current;
        originRef.current = null;
        if (!animated()) {
          flights = [];
          report(next, next - reported);
          return;
        }
        const steps = live.current.amounts;
        const size = Math.abs(delta) <= (steps[0] ?? 0) ? 0 : Math.abs(delta) <= (steps[1] ?? Infinity) ? 1 : 2;
        if (delta < 0) {
          flush();
          outAt = clock;
          outRadius = COIN_RADII[size];
          emptiedAt = clock + OUT_MS / 1000 - 0.45;
          report(next, delta);
          return;
        }
        const newest = flights[flights.length - 1];
        const used = new Set(flights.map((f) => f.slot));
        const slot = [0, 1, 2, 3].find((s) => !used.has(s));
        if (flights.length >= QUEUE || slot === undefined) {
          if (newest) {
            newest.after = next;
            newest.delta += delta;
            newest.radius = COIN_RADII[2];
          }
          return;
        }
        const tray = trayRef.current?.getBoundingClientRect();
        const from = toStage(origin ?? (tray ? { x: tray.left + tray.width / 2, y: tray.top } : { x: 0, y: 0 }));
        const wait = newest ? Math.max(0, GAP_MS - newest.t) : 0;
        flights.push({ slot, from, radius: COIN_RADII[size], t: -wait, after: next, delta });
      },
      setGoal(next) {
        if (next === goalNow) return;
        goalNow = next;
        if (!animated()) {
          level = levelTop(reported, goalNow);
          paintLevel();
          fade();
        }
      },
      drag(client, radius) {
        if (!client) {
          dragNear = false;
          coin(DRAG_COIN, null);
          return;
        }
        const at = toStage(client);
        dragNear = Math.hypot(at.x - SLOT.x, at.y - SLOT.y) < 150;
        coin(DRAG_COIN, at, radius);
      },
      hits(client) {
        const at = toStage(client);
        return Math.hypot((at.x - 276) / 220, (at.y - 300) / 220) < 1;
      },
    };

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      io.disconnect();
      document.removeEventListener("visibilitychange", update);
      media.removeEventListener("change", update);
      gaze.dispose();
      engineRef.current = null;
    };
  }, [uid]);

  // Runs after the effect above, so the engine exists. It reports back from a frame or right away.
  useEffect(() => {
    engineRef.current?.setGoal(goal);
  }, [goal]);

  useEffect(() => {
    engineRef.current?.sync(value);
  }, [value]);

  // A touch drag only starts after a short hold, so a swipe over the tray still scrolls the page.
  useEffect(() => {
    const tray = trayRef.current;
    const drag = dragRef.current;
    if (!tray) return;
    const onTouchMove = (event: TouchEvent) => {
      if (drag.armed && event.cancelable) event.preventDefault();
    };
    tray.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => {
      tray.removeEventListener("touchmove", onTouchMove);
      window.clearTimeout(drag.timer);
      window.clearTimeout(drag.suppressTimer);
    };
  }, []);

  const change = (next: number, origin: Point | null) => {
    originRef.current = origin;
    if (valueProp === undefined) setInner(next);
    onValueChange?.(next);
  };

  const radiusOf = (index: number) => COIN_RADII[Math.min(index, COIN_RADII.length - 1)];

  const onPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!event.isPrimary || event.button !== 0) return;
    const drag = dragRef.current;
    window.clearTimeout(drag.timer);
    Object.assign(drag, { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false, suppress: false, armed: event.pointerType !== "touch" });
    if (event.pointerType === "touch") {
      drag.timer = window.setTimeout(() => {
        drag.armed = drag.id === event.pointerId;
      }, TOUCH_HOLD_MS);
    } else {
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // A synthetic pointer can't be captured; the drag still works inside the button.
      }
    }
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLButtonElement>, index: number) => {
    const drag = dragRef.current;
    if (event.pointerId !== drag.id) return;
    const distance = Math.hypot(event.clientX - drag.x, event.clientY - drag.y);
    if (!drag.armed) {
      if (distance > 8) {
        window.clearTimeout(drag.timer);
        drag.id = -1;
      }
      return;
    }
    if (!drag.moved) {
      if (distance < 6) return;
      drag.moved = true;
      drag.suppress = true;
      if (event.pointerType === "touch") {
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Already released.
        }
      }
    }
    engineRef.current?.drag({ x: event.clientX, y: event.clientY }, radiusOf(index));
  };

  const endDrag = (event: ReactPointerEvent<HTMLButtonElement>, amount: number, drop: boolean) => {
    const drag = dragRef.current;
    if (event.pointerId !== drag.id) return;
    window.clearTimeout(drag.timer);
    drag.id = -1;
    drag.armed = false;
    if (!drag.moved) return;
    drag.moved = false;
    const client = { x: event.clientX, y: event.clientY };
    const engine = engineRef.current;
    engine?.drag(null, 0);
    if (drop && engine?.hits(client)) change(value + amount, client);
    // The click that follows a drag is not a second deposit.
    drag.suppressTimer = window.setTimeout(() => {
      drag.suppress = false;
    }, 60);
  };

  const total = moneyParts(goal, currency, locale);
  const saved = moneyParts(shown, currency, locale);
  const take = amounts[0] ?? 0;
  const bars = chartBars(history);
  const ratio = clamp01(goal > 0 ? shown / goal : 0);
  const ring = "cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[var(--bank-accent)]";

  return (
    <section
      ref={cardRef}
      aria-labelledby={`${uid}-title`}
      className={cn("@container relative isolate w-full max-w-[560px] overflow-hidden rounded-3xl", className)}
      style={{ backgroundColor: colors.ground, color: colors.text, "--bank-accent": colors.accent, ...style } as CSSProperties}
      {...props}
    >
      <header className="relative z-10 px-5 pt-4 sm:px-8 sm:pt-6">
        {eyebrow ? (
          <a href={eyebrow.href} className={cn("inline-flex min-h-11 items-center gap-1.5 rounded-sm text-[12px] font-bold tracking-[0.16em] uppercase hover:opacity-80", ring)}>
            {eyebrow.label}
            <ArrowUpRight aria-hidden="true" className="size-3.5" />
          </a>
        ) : null}
        <h2 id={`${uid}-title`} className="text-[clamp(1.9rem,8cqi,2.75rem)] leading-[1.02] font-bold tracking-[-0.035em]" style={{ color: colors.text }}>
          {title}
        </h2>
        <div
          role="meter"
          aria-labelledby={`${uid}-title`}
          aria-valuemin={0}
          aria-valuemax={goal}
          aria-valuenow={Math.min(goal, Math.max(0, shown))}
          aria-valuetext={`${saved.text} of ${total.text} saved`}
          className="mt-4 w-56 max-w-full"
        >
          <div ref={amountRef} className="flex items-baseline gap-2">
            <RollingDigits value={shown} decimals={saved.decimals} format={saved.format} locale={locale} animateOnMount={false} className="text-3xl font-bold" />
            <span className="text-[15px] font-medium opacity-80">of {total.text}</span>
          </div>
          <div aria-hidden="true" className="mt-1.5 h-1.5 overflow-hidden rounded-full" style={{ backgroundColor: colors.shadow }}>
            <div
              className="h-full w-full origin-left transition-transform duration-500 ease-out motion-reduce:transition-none"
              style={{ backgroundColor: colors.accent, transform: `scaleX(${r2(ratio)})` }}
            />
          </div>
        </div>
      </header>

      <div className="relative aspect-[540/480] w-full">
        <div aria-hidden="true" className="absolute inset-x-0 top-[56%] bottom-0" style={{ backgroundColor: colors.floor }} />
        <svg aria-hidden="true" viewBox="0 0 1000 200" preserveAspectRatio="none" className="absolute inset-x-0 top-[38%] h-[36%] w-full">
          {bars.map((bar, index) => (
            <rect key={index} x={bar.x - 6} y={bar.y} width={12} height={bar.height} fill={colors.text} opacity={0.08} />
          ))}
        </svg>
        {BIG_COINS.map((big, index) => (
          <div
            key={index}
            ref={(node) => {
              bigRefs.current[index] = node;
            }}
            aria-hidden="true"
            className="pointer-events-none absolute"
            style={{ left: `${big.x - big.size / 2}%`, top: `calc(${big.y}% - ${r2(big.size * 0.4)}cqi)`, width: `${big.size}%` }}
          >
            <svg viewBox="-80 -62 160 140" className="block w-full overflow-visible">
              <g transform={`rotate(${big.tilt})`}>
                <Shapes list={TILTED_COIN_SHAPES} colors={colors} />
              </g>
            </svg>
          </div>
        ))}
        <svg
          ref={svgRef}
          aria-hidden="true"
          viewBox={`${BANK_VIEW.x} ${BANK_VIEW.y} ${BANK_VIEW.width} ${BANK_VIEW.height}`}
          className="pointer-events-none absolute inset-0 size-full overflow-visible"
        >
          <defs>
            <clipPath id={`${uid}-body`}>
              <path d={BODY_PATH} />
            </clipPath>
            <clipPath id={`${uid}-slot`}>
              <rect x="-200" y="-600" width="1000" height={600 + SLOT.y} />
            </clipPath>
          </defs>
          <Shapes list={SHADOW_SHAPES} colors={colors} />
          <g ref={bankRef}>
            <Shapes list={FAR_LEG_SHAPES} colors={colors} />
            <path
              ref={(node) => {
                tailRefs.current[0] = node;
              }}
              d={tailPath(0)}
              fill="none"
              stroke={colors.dark}
              strokeWidth={16}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              ref={(node) => {
                tailRefs.current[1] = node;
              }}
              d={tailPath(0)}
              transform="translate(1.5 -3)"
              fill="none"
              stroke={colors.light}
              strokeWidth={9}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <Shapes list={NEAR_LEG_SHAPES} colors={colors} />
            <g ref={farEarRef}>
              <Shapes list={FAR_EAR_SHAPES} colors={colors} />
            </g>
            <Shapes list={BODY_SHAPES} colors={colors} />
            <g clipPath={`url(#${uid}-body)`}>
              <g ref={levelRef} transform={`translate(0 ${initialTop})`}>
                <path d={`${WAVE}V300H40Z`} fill={colors.dark} opacity={0.22} />
                <path d={WAVE} fill="none" stroke={colors.accent} strokeWidth={4} />
              </g>
            </g>
            <Shapes list={[MOUTH_SHAPE]} colors={colors} />
            <Shapes list={SNOUT_SHAPES} colors={colors} />
            <g ref={nearEarRef}>
              <Shapes list={NEAR_EAR_SHAPES} colors={colors} />
            </g>
            {EYES.map((eye, index) => (
              <g key={index}>
                <g
                  ref={(node) => {
                    pupilRefs.current[index] = node;
                  }}
                >
                  <g
                    ref={(node) => {
                      lidRefs.current[index] = node;
                    }}
                    style={{ transformBox: "fill-box", transformOrigin: "center" }}
                  >
                    <ellipse cx={eye.x} cy={eye.y} rx={eye.rx} ry={eye.ry} fill={colors.shadow} />
                    <circle cx={r2(eye.x + eye.rx * 0.3)} cy={r2(eye.y - eye.ry * 0.4)} r={r2(eye.rx * 0.3)} fill={colors.highlight} />
                  </g>
                </g>
              </g>
            ))}
            <g ref={slotRef}>
              <Shapes list={SLOT_SHAPES} colors={colors} />
            </g>
          </g>
          <g clipPath={`url(#${uid}-slot)`}>
            <g ref={restRef}>
              <g transform={`translate(${SLOT.x} ${SLOT.y - 20}) scale(0.94 1.04)`}>
                <Coin colors={colors} />
              </g>
            </g>
          </g>
          {EMPTY_POOL.map((slot) => (
            <g
              key={slot}
              ref={(node) => {
                flyRefs.current[slot] = node;
              }}
              style={{ display: "none" }}
            >
              <g>
                <Coin colors={colors} />
              </g>
            </g>
          ))}
        </svg>
      </div>

      <div className="relative px-5 pt-1 pb-3 sm:px-8 sm:pb-4" style={{ backgroundColor: colors.floor }}>
        <div ref={trayRef} role="group" aria-label="Deposit" className="grid grid-cols-3 gap-2 sm:gap-3">
          {amounts.slice(0, 3).map((amount, index) => {
            const text = moneyParts(amount, currency, locale).text;
            return (
              <button
                key={`${index}-${amount}`}
                type="button"
                aria-label={`Deposit ${text}`}
                onClick={(event) => {
                  const drag = dragRef.current;
                  if (drag.suppress) {
                    drag.suppress = false;
                    return;
                  }
                  const box = event.currentTarget.getBoundingClientRect();
                  change(value + amount, { x: box.left + box.width / 2, y: box.top });
                }}
                onPointerDown={onPointerDown}
                onPointerMove={(event) => onPointerMove(event, index)}
                onPointerUp={(event) => endDrag(event, amount, true)}
                onPointerCancel={(event) => endDrag(event, amount, false)}
                onDragStart={(event) => event.preventDefault()}
                className={cn(
                  "flex h-13 min-w-0 touch-pan-y items-center justify-center gap-1.5 rounded-full px-2 text-[15px] font-bold tabular-nums transition-transform select-none [-webkit-touch-callout:none] active:scale-[0.96] motion-reduce:transition-none sm:gap-2.5",
                  ring,
                )}
                style={{ backgroundColor: colors.shadow }}
              >
                <svg aria-hidden="true" viewBox="-62 -55 116 110" className="size-7 shrink-0 @max-[22rem]:hidden">
                  <Coin colors={colors} />
                </svg>
                <span className="truncate">+{text}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={value <= 0 || take <= 0}
            aria-label={`Withdraw ${moneyParts(Math.min(take, Math.max(0, value)), currency, locale).text}`}
            onClick={() => change(Math.max(0, value - take), null)}
            className={cn("inline-flex min-h-11 items-center gap-1.5 rounded-full pr-2 text-[13px] font-medium opacity-85 hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-40", ring)}
          >
            <Minus aria-hidden="true" className="size-3.5" />
            Withdraw {moneyParts(take, currency, locale).text}
          </button>
          {note ? <p className="text-right text-[12px] opacity-75">{note}</p> : null}
        </div>
      </div>
      <p aria-live="polite" className="sr-only">
        {message}
      </p>
    </section>
  );
}
