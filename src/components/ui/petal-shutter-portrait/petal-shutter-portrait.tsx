"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { animate, useInView, useMotionValue, useMotionValueEvent, useReducedMotion } from "motion/react";
import { Pause, Play, SkipForward } from "lucide-react";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import { createRandom } from "@/lib/random";

/** How far the shutter is open. */
export type ShutterState = "closed" | "peek" | "open";

export interface ShutterPerson {
  /** Stable id, used for keys. */
  id: string;
  /** Name in the caption and in the button's label. */
  name: string;
  /** Role in the caption. */
  role: string;
  /** Square portrait picture. A drawn figure stands in when it is missing or fails to load. */
  src?: string;
  /** Alt text for the portrait. @default the name and role */
  alt?: string;
}

export interface PetalFanProps {
  /** Cool, middle and hot colors, in the order they run around the fan. @default ["#2fa3cc", "#8c2414", "#ff5a1f"] */
  colors?: [string, string, string];
  /** Classes for the root element. */
  className?: string;
}

export interface PetalShutterPortraitProps {
  /** People behind the shutter. With more than one, they take turns. @default three drawn people */
  people?: ShutterPerson[];
  /** Controlled shutter state. Without `onStateChange` the shutter is a picture, not a button. */
  state?: ShutterState;
  /** Shutter state at first when uncontrolled. A closed shutter opens to a peek when first seen. @default "closed" */
  defaultState?: ShutterState;
  /** Called when hover, focus, a tap or first sight changes the state. */
  onStateChange?: (state: ShutterState) => void;
  /** Controlled index of the person shown. */
  index?: number;
  /** Person shown at first when uncontrolled. @default 0 */
  defaultIndex?: number;
  /** Called when the person changes. */
  onIndexChange?: (index: number) => void;
  /** Milliseconds each person stays before the next. @default 3000 */
  interval?: number;
  /** Flat color of the six wedges. @default "#ff5a1f" */
  color?: string;
  /** Draws the petal fan and stem behind the shutter. @default true */
  fan?: boolean;
  /** Cool, middle and hot colors of the fan. @default ["#2fa3cc", "#8c2414", "#ff5a1f"] */
  fanColors?: [string, string, string];
  /** Classes for the root element. */
  className?: string;
}

const FAN_COLORS: [string, string, string] = ["#2fa3cc", "#8c2414", "#ff5a1f"];

const DEFAULT_PEOPLE: ShutterPerson[] = [
  { id: "ari", name: "Ari Calloway", role: "Design lead" },
  { id: "june", name: "June Okafor", role: "Research" },
  { id: "sol", name: "Sol Ibarra", role: "Engineering" },
];

const PHASE: Record<ShutterState, number> = { closed: 0, peek: 1, open: 2 };
/** Seconds to shut before a swap, and to open back to the peek. */
const SHUT = 0.26;
const PEEK_TIME = 0.7;

/** A 60 degree wedge along +x with its apex at the origin and a tip rounded by 6 units. */
const WEDGE = "M120 -69.28L9 -5.196A6 6 0 0 0 9 5.196L120 69.28Z";
const WEDGE_ANGLES = [-176, -117, -58, 2, 63, 122];
/** Per wedge at the peek: distance from the middle, widening, and a slight tilt. */
const PEEK = [
  [15, 1.2, 2],
  [20, 1.25, -3],
  [16, 1.18, 3],
  [17, 1.22, -2],
  [12, 1.2, 2],
  [19, 1.16, -3],
] as const;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mod = (value: number, n: number) => ((value % n) + n) % n;
const round = (value: number) => Math.round(value * 100) / 100;

/**
 * Where wedge `i` sits at `phase` (0 closed, 1 peek, 2 open). Closed pushes each wedge past the
 * middle by twice its tip radius, so the rounded tips overlap and leave no hole.
 */
function wedgeTransform(i: number, phase: number) {
  const [peekD, peekS, tilt] = PEEK[i];
  const opening = phase > 1;
  const t = opening ? phase - 1 : phase;
  const d = opening ? lerp(peekD, 70, t) : lerp(-12, peekD, t);
  const s = opening ? lerp(peekS, 1.2, t) : lerp(1, peekS, t);
  const twist = opening ? lerp(tilt, 20, t) : lerp(0, tilt, t);
  return `translate(50 50) rotate(${round(WEDGE_ANGLES[i] + twist)}) translate(${round(d)} 0) scale(1 ${round(s)})`;
}

const subscribeVisibility = (notify: () => void) => {
  document.addEventListener("visibilitychange", notify);
  return () => document.removeEventListener("visibilitychange", notify);
};
const useTabHidden = () =>
  useSyncExternalStore(
    subscribeVisibility,
    () => document.hidden,
    () => false,
  );

const useSvgId = () => useId().replace(/[^\w-]/g, "");

const mix = (from: string, to: string, t: number) => `color-mix(in srgb, ${to} ${Math.round(t * 100)}%, ${from})`;
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** The petal's main color at `angle` degrees clockwise from the top. */
function petalColor(angle: number, [cool, middle, hot]: [string, string, string]) {
  const stops: [number, string][] = [
    [-180, cool],
    [-45, cool],
    [0, mix(cool, "#071c22", 0.45)],
    [30, middle],
    [68, mix(middle, hot, 0.72)],
    [100, hot],
    [128, hot],
    [158, mix(middle, cool, 0.5)],
    [180, cool],
  ];
  const next = stops.findIndex(([at]) => angle <= at);
  if (next <= 0) return cool;
  const [a, from] = stops[next - 1];
  const [b, to] = stops[next];
  return mix(from, to, (angle - a) / (b - a));
}

interface Petal {
  angle: number;
  /** Unit vector pointing down the screen, in the petal's own frame. */
  down: [number, number];
  warm: number;
  blue: number;
}

function petals(count: number): Petal[] {
  const step = 360 / count;
  return Array.from({ length: count }, (_, k) => {
    const angle = round(-180 + (k + 0.35) * step);
    const turn = (angle * Math.PI) / 180;
    return {
      angle,
      down: [round(Math.sin(turn)), round(Math.cos(turn))],
      warm: clamp01(1 - Math.abs(angle - 95) / 95),
      blue: clamp01(angle < 100 ? (30 - angle) / 55 : (angle - 135) / 30),
    };
  });
}

/** Thirteen petals on wide layouts, nine on narrow ones. */
const WIDE = petals(13);
const NARROW = petals(9);

const SWAY = "@keyframes petal-sway{from{transform:rotate(-1.5deg)}to{transform:rotate(1.5deg)}}";

/** A fan of glossy petals on a curved stem. It unfolds when first seen and sways while in view. */
export function PetalFan({ colors = FAN_COLORS, className }: PetalFanProps) {
  const id = useSvgId();
  const ref = useRef<HTMLDivElement>(null);
  const unfolded = useInView(ref, { once: true, amount: 0.2 });
  const inView = useInView(ref);
  const hidden = useTabHidden();
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const root = ref.current;
    const area = root?.parentElement;
    if (!root || !area || reduceMotion) return;
    const move = (event: PointerEvent) => {
      const box = root.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const x = Math.max(-0.5, Math.min(0.5, (event.clientX - box.left) / box.width - 0.5)) * 16;
      const y = Math.max(-0.5, Math.min(0.5, (event.clientY - box.top) / box.height - 0.5)) * 16;
      root.querySelectorAll<SVGGElement>("[data-shine]").forEach((node) => {
        // Screen offset turned back into the petal's frame.
        const sin = Number(node.dataset.sin);
        const cos = Number(node.dataset.cos);
        node.style.transform = `translate(${round(x * cos + y * sin)}px, ${round(y * cos - x * sin)}px)`;
      });
    };
    area.addEventListener("pointermove", move);
    return () => area.removeEventListener("pointermove", move);
  }, [reduceMotion]);

  const paused = !inView || hidden;

  const ring = (list: Petal[], prefix: string) =>
    list.map((petal, k) => {
      const key = `${id}${prefix}${k}`;
      const {
        angle,
        down: [dx, dy],
        warm,
        blue,
      } = petal;
      const base = petalColor(angle, colors);
      const top = mix(mix(base, "#ffc48f", 0.14 + warm * 0.42), "#06161a", blue * 0.66);
      const upper = mix(base, mix(base, "#08252e", 0.34), blue);
      const deep = mix(warm > 0.4 ? mix(base, "#e01f06", 0.45) : mix(base, "#160a0c", 0.22), base, blue);
      const low = mix(mix(deep, "#2f8fb3", warm < 0.3 ? 0.5 : 0.12), "#54bcdc", blue);
      const length = Math.abs(dx) * 30 + Math.abs(dy) * 50;
      const stops: [number, string][] = [
        [0, top],
        [0.4, upper],
        [0.62, deep],
        [0.76, low],
        [0.89, "#7fd2ea"],
        [1, "#d4f1f8"],
      ];
      return (
        <g
          key={key}
          className="transition-[transform,opacity] duration-700 ease-[cubic-bezier(0.34,1.45,0.64,1)] motion-reduce:transition-[opacity]"
          style={{
            transform: unfolded ? `rotate(${angle}deg) scale(1)` : `rotate(${round(angle * 0.12)}deg) scale(0.35)`,
            opacity: unfolded ? 1 : 0,
            transitionDelay: `${k * 35}ms`,
          }}
        >
          <g
            className="[animation:petal-sway_2.6s_ease-in-out_infinite_alternate] motion-reduce:[animation:none]!"
            style={{ animationDelay: `${round(-k * 0.4)}s`, animationPlayState: paused ? "paused" : "running" }}
          >
            <defs>
              <linearGradient
                id={`${key}g`}
                gradientUnits="userSpaceOnUse"
                x1={round(-dx * length)}
                y1={round(-60 - dy * length)}
                x2={round(dx * length)}
                y2={round(-60 + dy * length)}
              >
                {stops.map(([offset, stopColor]) => (
                  <stop key={offset} offset={offset} style={{ stopColor }} />
                ))}
              </linearGradient>
              <radialGradient
                id={`${key}s`}
                gradientUnits="userSpaceOnUse"
                cx={round(-dx * 14 - dy * 6)}
                cy={round(-60 - dy * 26 + dx * 6)}
                r="50"
              >
                <stop offset="0" stopColor="#04141a" stopOpacity="0.5" />
                <stop offset="1" stopColor="#04141a" stopOpacity="0" />
              </radialGradient>
              <radialGradient id={`${key}h`}>
                <stop offset="0" stopOpacity="0.9" style={{ stopColor: mix(base, "#ffe2bd", 0.62) }} />
                <stop offset="1" stopOpacity="0" style={{ stopColor: mix(base, "#ffe2bd", 0.62) }} />
              </radialGradient>
            </defs>
            {/* The soft shadow this petal drops on the one before it. */}
            <ellipse cx="-5" cy="-60" rx="33" ry="50" fill={`url(#${id}shadow)`} />
            <ellipse cx="0" cy="-60" rx="30" ry="48" fill={`url(#${key}g)`} stroke="#bfe9f5" strokeOpacity="0.2" strokeWidth="0.5" />
            <ellipse cx="0" cy="-60" rx="30" ry="48" fill={`url(#${key}s)`} opacity={round(1 - warm * 0.8)} />
            <g data-shine="" data-sin={dx} data-cos={dy} className="transition-transform duration-500 ease-out">
              <ellipse
                cx={round(-dx * 11 + dy * 5)}
                cy={round(-60 - dy * 22 - dx * 5)}
                rx="20"
                ry="26"
                fill={`url(#${key}h)`}
                opacity={round(0.22 + warm * 0.78)}
              />
            </g>
          </g>
        </g>
      );
    });

  return (
    <div ref={ref} aria-hidden="true" className={cn("@container aspect-[236/280] w-full", className)}>
      <style href="petal-fan" precedence="default">
        {SWAY}
      </style>
      <svg viewBox="-118 -124 236 280" className="size-full">
        <defs>
          <radialGradient id={`${id}shadow`}>
            <stop offset="0.55" stopColor="#06222c" stopOpacity="0.32" />
            <stop offset="1" stopColor="#06222c" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${id}stem`} gradientUnits="userSpaceOnUse" x1="0" y1="50" x2="0" y2="150">
            <stop offset="0" stopColor="#efe0b4" />
            <stop offset="0.4" stopColor="#2f7a2e" />
            <stop offset="0.78" style={{ stopColor: mix(colors[2], "#2f7a2e", 0.18) }} />
            <stop offset="1" style={{ stopColor: colors[2] }} />
          </linearGradient>
        </defs>
        <g fill="none" strokeLinecap="round">
          <path d="M36 30C70 62 76 112 36 172" stroke={`url(#${id}stem)`} strokeWidth="22" />
          <path d="M36 30C70 62 76 112 36 172" stroke="#1a1206" strokeOpacity="0.12" strokeWidth="7" transform="translate(6 1)" />
          <path d="M36 30C70 62 76 112 36 172" stroke="#fff" strokeOpacity="0.13" strokeWidth="6" transform="translate(-5 -1)" />
        </g>
        <g transform="translate(0 -12) scale(1.04 1)">
          <g className="@max-[26rem]:hidden">{ring(WIDE, "w")}</g>
          <g className="hidden @max-[26rem]:inline">{ring(NARROW, "n")}</g>
        </g>
      </svg>
    </div>
  );
}

/** Backdrop, stroke, skin, shade, hair, top and hair style of the drawn stand-in people. */
const LOOKS = [
  ["#1f4a3d", "#2c6150", "#c98a66", "#a96d4d", "#1d1412", "#2e4fb0", "curl"],
  ["#3b2f63", "#4c3f7c", "#f0c2a0", "#d79f7d", "#7a3418", "#e0a42f", "crop"],
  ["#124455", "#1c5a6d", "#8d5a3f", "#73452f", "#151013", "#d9564a", "bun"],
] as const;

const BRUSH = LOOKS.map((_, look) => {
  const random = createRandom(`petal-brush-${look}`);
  return Array.from({ length: 22 }, () => ({
    d: `M${round(random.range(-10, 100))} ${round(random.range(0, 100))}q9 -7 20 -2`,
    width: round(random.range(3, 6)),
  }));
});

const CURLS = [
  [31, 32, 9],
  [36, 22, 10],
  [48, 18, 11],
  [61, 21, 10],
  [69, 31, 9],
  [28, 42, 6],
  [72, 42, 6],
  [43, 25, 7],
  [57, 26, 7],
] as const;

function DrawnPerson({ look }: { look: number }) {
  const [backdrop, stroke, skin, shade, hair, top, style] = LOOKS[look];
  return (
    <g>
      <rect width="100" height="100" fill={backdrop} />
      <g fill="none" stroke={stroke} strokeLinecap="round">
        {BRUSH[look].map((brush) => (
          <path key={brush.d} d={brush.d} strokeWidth={brush.width} />
        ))}
      </g>
      {style === "bun" ? <circle cx="50" cy="15" r="11" fill={hair} /> : null}
      <path d="M12 100C14 80 30 73 50 73S86 80 88 100Z" fill={top} />
      <path d="M62 75C78 79 87 87 88 100H68C72 90 70 80 62 75Z" opacity="0.18" />
      <path d="M42 58H58V74Q50 82 42 74Z" fill={shade} />
      <ellipse cx="29" cy="47" rx="4" ry="5.5" fill={skin} />
      <ellipse cx="71" cy="47" rx="4" ry="5.5" fill={shade} />
      <path d="M29 43C29 27 37 20 50 20S71 27 71 43C71 58 61 70 50 70S29 58 29 43Z" fill={skin} />
      <path d="M60 24C68 29 71 35 71 43C71 58 61 70 50 70C61 62 66 50 60 24Z" fill={shade} opacity="0.55" />
      {style === "curl" ? CURLS.map(([cx, cy, r]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} fill={hair} />) : null}
      {style === "crop" ? <path d="M28 45C24 24 38 14 53 15C68 16 76 27 72 45C70 36 68 32 63 29C55 35 42 35 34 31C31 35 29 39 28 45Z" fill={hair} /> : null}
      {style === "bun" ? <path d="M28 46C26 27 36 19 50 19S74 27 72 46C68 36 60 30 52 26C46 33 36 37 30 37Z" fill={hair} /> : null}
      <path d="M37 41q5 -3 9 0M54 41q4 -3 9 0" fill="none" stroke={hair} strokeWidth="1.8" strokeLinecap="round" />
      <ellipse cx="41.5" cy="46.5" rx="2.2" ry="2.6" fill="#1a1110" />
      <ellipse cx="58.5" cy="46.5" rx="2.2" ry="2.6" fill="#1a1110" />
      <path d="M50 47l-2 9h4" fill="none" stroke={shade} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M43 61q7 5 14 0" fill="none" stroke="#7c2e2a" strokeWidth="2.2" strokeLinecap="round" />
    </g>
  );
}

export function PetalShutterPortrait({
  people = DEFAULT_PEOPLE,
  state,
  defaultState = "closed",
  onStateChange,
  index,
  defaultIndex = 0,
  onIndexChange,
  interval = 3000,
  color = "#ff5a1f",
  fan = true,
  fanColors = FAN_COLORS,
  className,
}: PetalShutterPortraitProps) {
  const list = people.length ? people : DEFAULT_PEOPLE;
  const count = list.length;
  const id = useSvgId();
  const reduceMotion = useReducedMotion();
  const tabHidden = useTabHidden();
  const rootRef = useRef<HTMLDivElement>(null);
  const inView = useInView(rootRef, { amount: 0.3 });

  const [internalState, setInternalState] = useState(defaultState);
  const shutter = state ?? internalState;
  const interactive = state === undefined || onStateChange !== undefined;
  const [internalIndex, setInternalIndex] = useState(defaultIndex);
  const current = mod(index ?? internalIndex, count);
  /** The person on screen. It follows `current` only once the shutter has closed. */
  const [shownIndex, setShownIndex] = useState(current);
  const shown = mod(shownIndex, count);

  const [playing, setPlaying] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  const [startPhase] = useState(() => PHASE[shutter]);
  const phase = useMotionValue(startPhase);
  const veil = useMotionValue(1);
  const wedges = useRef<(SVGPathElement | null)[]>([]);
  const blades = useRef<SVGGElement>(null);
  const focusOpened = useRef(false);
  const seen = useRef(false);

  useMotionValueEvent(phase, "change", (value) => wedges.current.forEach((node, i) => node?.setAttribute("transform", wedgeTransform(i, value))));
  useMotionValueEvent(veil, "change", (value) => blades.current?.setAttribute("opacity", String(value)));

  const setShutter = (next: ShutterState) => {
    if (next === shutter) return;
    if (state === undefined) setInternalState(next);
    onStateChange?.(next);
  };
  const select = (next: number) => {
    if (index === undefined) setInternalIndex(next);
    if (next !== current) onIndexChange?.(next);
  };

  const latest = useRef({ setShutter, select });
  useEffect(() => {
    latest.current = { setShutter, select };
  });

  useEffect(() => {
    if (!inView || seen.current || state !== undefined) return;
    const timer = window.setTimeout(() => {
      seen.current = true;
      if (defaultState === "closed" && internalState === "closed") latest.current.setShutter("peek");
    }, 120);
    return () => window.clearTimeout(timer);
  }, [inView, state, defaultState, internalState]);

  const swapping = current !== shown;
  useEffect(() => {
    let live = true;
    const done = () => {
      if (live && swapping) setShownIndex(current);
    };
    if (reduceMotion) {
      // Still wedges at the peek; opening fades them away and people crossfade.
      phase.set(PHASE.peek);
      const fade = animate(veil, shutter === "open" ? 0 : 1, { duration: duration.base });
      const timer = window.setTimeout(done, 0);
      return () => {
        live = false;
        fade.stop();
        window.clearTimeout(timer);
      };
    }
    veil.set(1);
    const target = swapping ? PHASE.closed : PHASE[shutter];
    if (phase.get() === target) {
      const timer = window.setTimeout(done, 0);
      return () => {
        live = false;
        window.clearTimeout(timer);
      };
    }
    const seconds = target === PHASE.closed ? SHUT : target === PHASE.peek ? PEEK_TIME : duration.slow;
    const move = animate(phase, target, { duration: seconds, ease: target === PHASE.closed ? ease.inOut : ease.out });
    void move.then(done);
    return () => {
      live = false;
      move.stop();
    };
  }, [shutter, swapping, current, reduceMotion, phase, veil]);

  const rotating = count > 1 && playing && !hovered && !focused && !tabHidden && inView && !reduceMotion && !swapping;
  useEffect(() => {
    if (!rotating) return;
    const timer = window.setTimeout(() => latest.current.select(mod(current + 1, count)), Math.max(1200, interval));
    return () => window.clearTimeout(timer);
  }, [rotating, interval, current, count]);

  const control =
    "grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border border-border bg-background text-foreground transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground active:scale-[0.96]";

  const square = (
    <div
      className={fan ? "absolute top-[26.43%] left-[28.81%] aspect-square w-[42.37%]" : "relative aspect-square w-full"}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse" && interactive) setShutter("open");
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse" && interactive && !focusOpened.current) setShutter("peek");
      }}
    >
      <svg viewBox="0 0 100 100" className="block size-full">
        <clipPath id={`${id}frame`}>
          <rect width="100" height="100" />
        </clipPath>
        <clipPath id={`${id}picture`}>
          {/* Inset a hair so the picture never fringes past the closed wedges. */}
          <rect x="0.3" y="0.3" width="99.4" height="99.4" />
        </clipPath>
        <g clipPath={`url(#${id}picture)`}>
          {list.map((item, i) => (
            <g
              key={item.id}
              role={i === shown ? "img" : undefined}
              aria-label={i === shown ? (item.alt ?? `${item.name}, ${item.role}`) : undefined}
              aria-hidden={i === shown ? undefined : true}
              className="motion-reduce:transition-opacity motion-reduce:duration-500"
              opacity={i === shown ? 1 : 0}
            >
              <DrawnPerson look={i % LOOKS.length} />
              {item.src ? <image href={item.src} width="100" height="100" preserveAspectRatio="xMidYMid slice" /> : null}
            </g>
          ))}
        </g>
        <g clipPath={`url(#${id}frame)`} aria-hidden="true">
          <g ref={blades} fill={color}>
            {WEDGE_ANGLES.map((angle, i) => (
              <path
                key={angle}
                ref={(node) => {
                  wedges.current[i] = node;
                }}
                d={WEDGE}
                transform={wedgeTransform(i, startPhase)}
              />
            ))}
          </g>
        </g>
      </svg>
      {interactive ? (
        <button
          type="button"
          aria-label={`Open the shutter on ${list[shown].name}`}
          aria-pressed={shutter === "open"}
          onClick={() => setShutter(shutter === "open" ? "peek" : "open")}
          onFocus={(event) => {
            if (!event.currentTarget.matches(":focus-visible")) return;
            focusOpened.current = true;
            setShutter("open");
          }}
          onBlur={() => {
            if (!focusOpened.current) return;
            focusOpened.current = false;
            setShutter("peek");
          }}
          className="absolute inset-0 cursor-pointer touch-manipulation focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-foreground"
        />
      ) : null}
    </div>
  );

  return (
    <div
      ref={rootRef}
      className={cn("relative mx-auto flex w-full flex-col gap-3", fan ? "max-w-[34rem]" : "max-w-[22rem]", className)}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") setHovered(true);
      }}
      onPointerLeave={() => setHovered(false)}
      // Only keyboard focus pauses, so a mouse click on Play does not leave the rotation stuck.
      onFocus={(event) => setFocused(event.target.matches(":focus-visible"))}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
    >
      {fan ? (
        <div className="relative">
          <PetalFan colors={fanColors} />
          {square}
        </div>
      ) : (
        square
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p className="min-w-0 flex-1 basis-28 text-sm leading-snug">
          <span className="block truncate font-medium text-foreground">{list[shown].name}</span>
          <span className="block truncate text-muted-foreground">{list[shown].role}</span>
        </p>
        {count > 1 ? (
          <div className="flex gap-2">
            <button type="button" aria-label={playing ? "Pause rotation" : "Play rotation"} onClick={() => setPlaying((value) => !value)} className={cn(control, "motion-reduce:hidden")}>
              {playing ? <Pause aria-hidden="true" className="size-4" /> : <Play aria-hidden="true" className="size-4" />}
            </button>
            <button
              type="button"
              aria-label="Next person"
              onClick={() => {
                const next = mod(current + 1, count);
                setAnnouncement(`${list[next].name}, ${list[next].role}`);
                select(next);
              }}
              className={control}
            >
              <SkipForward aria-hidden="true" className="size-4" />
            </button>
          </div>
        ) : null}
      </div>
      <span aria-live="polite" className="sr-only">
        {announcement}
      </span>
    </div>
  );
}
