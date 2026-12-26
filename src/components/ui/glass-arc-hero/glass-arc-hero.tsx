"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from "react";
import { animate, motion, MotionConfig, useInView, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { Check, Pause, Play } from "lucide-react";
import { hexToVec3 } from "@/lib/color";
import { ARC_COUNT, ARC_STILL_TIME, GLASS_ARC_SHADER, glassArcCrop, glassArcs } from "@/lib/glass-arc/arcs";
import { duration, ease, spring, stagger } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { useShaderCanvas, type UniformValue } from "@/lib/webgl/use-shader-canvas";

export interface GlassArcColors {
  /** Darkest glass color, as hex. @default "#12646f" */
  deep?: string;
  /** Main panel color, as hex. @default "#2f9c9a" */
  mid?: string;
  /** Glow inside the rims and at the top left, as hex. @default "#b4e3ea" */
  haze?: string;
  /** Warm wash in the top right corner, as hex. @default "#f4bf8c" */
  corner?: string;
  /** Page edge around the sheet, as hex. @default "#f4c9a4" */
  edge?: string;
}

export interface GlassArcStat {
  /** The big number on the card; it counts up when shown. */
  value: number;
  /** What the number counts. */
  label: string;
  /** A short quote under the label. */
  quote?: string;
  /** Line shown in the small pill at the lower left of the panel. */
  note?: string;
}

export interface GlassArcHeroProps extends Omit<ComponentProps<"section">, "title"> {
  /** Headline. Place a `GlassArcPill` inside it to show the live art as a word. */
  title?: ReactNode;
  /** Supporting text beside the headline. */
  description?: ReactNode;
  /** Short promises shown with check marks. */
  checks?: string[];
  /** Call to action under the checks. */
  action?: ReactNode;
  /** Small outlined label above the headline. */
  badge?: ReactNode;
  /** Content of the floating navigation pill. Pass `null` to hide the pill. */
  nav?: ReactNode;
  /** Numbers for the frosted card. With more than one, the card turns on its own. */
  stats?: GlassArcStat[];
  /** How far the domes spread, 0–1, so they can follow a real value. Omit for the designed spread. */
  level?: number;
  /** Panel and page edge colors. */
  colors?: GlassArcColors;
  /** Seconds each stat stays on the card. @default 5 */
  interval?: number;
  /** The pointer moves the light along the rims. @default true */
  interactive?: boolean;
}

const DEFAULT_COLORS: Required<GlassArcColors> = {
  deep: "#12646f",
  mid: "#2f9c9a",
  haze: "#b4e3ea",
  corner: "#f4bf8c",
  edge: "#f4c9a4",
};

const DEFAULT_STATS: GlassArcStat[] = [
  { value: 128, label: "guests asked for later breakfast", quote: "“Nine is too early to be done with eggs.” Sample quote.", note: "2,416 reviews read, sample data" },
  { value: 74, label: "praised the quiet rooms at the back", quote: "“Slept through for the first time in weeks.” Sample quote.", note: "Sample data, last 30 days" },
  { value: 31, label: "mentioned a slow check-in on Fridays", quote: "“The queue reached the door.” Sample quote.", note: "Sample data, Friday arrivals" },
];

const DEFAULT_CHECKS = ["Every theme links to its quotes", "You approve each reply"];
const PILL_ASPECT = 2.4;
const f = (n: number) => Math.round(n * 100) / 100;

interface PillContextValue {
  colors: Required<GlassArcColors>;
  register: (canvas: HTMLCanvasElement) => () => void;
}

const PillContext = createContext<PillContextValue | null>(null);

interface ArcsSvgProps {
  colors: Required<GlassArcColors>;
  /** Panel width divided by height that the domes are laid out for. */
  aspect: number;
  /** Window in panel units to show; the whole panel by default. */
  crop?: { x: number; y: number; width: number; height: number };
  className?: string;
}

/** The still domes as SVG: the fallback without WebGL and the first paint of the headline pill. */
function ArcsSvg({ colors, aspect, crop, className }: ArcsSvgProps) {
  const id = useId();
  const box = crop ?? { x: 0, y: 0, width: aspect, height: 1 };
  const arcs = glassArcs({ aspect, time: ARC_STILL_TIME });
  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox={`${f(box.x * 100)} ${f(box.y * 100)} ${f(box.width * 100)} ${f(box.height * 100)}`}
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor={colors.deep} />
          <stop offset="1" stopColor={colors.mid} />
        </linearGradient>
        <radialGradient id={`${id}corner`} cx="1" cy="0" r="0.7">
          <stop offset="0" stopColor={colors.corner} />
          <stop offset="1" stopColor={colors.corner} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}glass`}>
          <stop offset="0.55" stopColor={colors.deep} stopOpacity="0.55" />
          <stop offset="0.88" stopColor={colors.mid} stopOpacity="0.35" />
          <stop offset="1" stopColor={colors.haze} stopOpacity="0.75" />
        </radialGradient>
      </defs>
      <rect x={f(box.x * 100)} y={f(box.y * 100)} width={f(box.width * 100)} height={f(box.height * 100)} fill={`url(#${id}bg)`} />
      <rect x="0" y="0" width={f(aspect * 100)} height="100" fill={`url(#${id}corner)`} />
      {arcs
        .map((arc, i) => (
          <g key={i}>
            <circle cx={f(arc.cx * 100)} cy={f(arc.cy * 100)} r={f(arc.r * 100)} fill={`url(#${id}glass)`} />
            <circle cx={f(arc.cx * 100)} cy={f(arc.cy * 100)} r={f(arc.r * 100 + 0.5)} fill="none" stroke="#ffadd6" strokeOpacity="0.6" strokeWidth="0.5" />
            <circle cx={f(arc.cx * 100)} cy={f(arc.cy * 100)} r={f(arc.r * 100)} fill="none" stroke="#ffffff" strokeOpacity="0.85" strokeWidth="0.55" />
          </g>
        ))
        .reverse()}
    </svg>
  );
}

export interface GlassArcPillProps {
  /** Classes for the pill; it is sized in `em`, so it follows the headline. */
  className?: string;
}

/**
 * A word-sized window onto the hero's art, for use inside `GlassArcHero`'s `title`. It copies a
 * crop of the panel's canvas, so it shares the clock and colors without a second WebGL context.
 * Decorative: the sentence reads without it.
 */
export function GlassArcPill({ className }: GlassArcPillProps) {
  const context = useContext(PillContext);
  const colors = context?.colors ?? DEFAULT_COLORS;
  const register = context?.register;
  const canvasRef = useCallback((node: HTMLCanvasElement | null) => (node && register ? register(node) : undefined), [register]);
  return (
    <span aria-hidden="true" className={cn("relative mr-[0.18em] inline-block h-[0.78em] w-[1.87em] overflow-hidden rounded-full align-[-0.04em]", className)}>
      <ArcsSvg colors={colors} aspect={2.9} crop={glassArcCrop(2.9, PILL_ASPECT)} className="absolute inset-0 size-full" />
      <canvas ref={canvasRef} className="absolute inset-0 size-full" />
    </span>
  );
}

/** A number that counts up from zero each time `run` turns on. The final value is always readable. */
function CountUp({ value, run }: { value: number; run: boolean }) {
  const reduceMotion = useReducedMotion();
  const shown = useMotionValue(value);
  const text = useTransform(shown, (v) => Math.round(v).toLocaleString("en-US"));
  useEffect(() => {
    if (!run || reduceMotion) {
      shown.set(value);
      return;
    }
    shown.set(0);
    const controls = animate(shown, value, { duration: duration.slow * 2, delay: duration.base, ease: ease.out });
    return () => controls.stop();
  }, [run, value, reduceMotion, shown]);
  return (
    <span className="relative inline-block">
      <span className="sr-only">{value.toLocaleString("en-US")}</span>
      <motion.span aria-hidden="true">{text}</motion.span>
    </span>
  );
}

const DEFAULT_TITLE = (
  <>
    Every review,
    <br />
    <GlassArcPill /> read with <em className="font-serif font-normal italic">care.</em>
  </>
);

const DEFAULT_NAV = (
  <>
    <span className="flex items-center gap-2 text-lg font-semibold tracking-tight">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-5" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <circle cx="14.5" cy="9.5" r="2.5" fill="currentColor" stroke="none" />
      </svg>
      lumivo
    </span>
    <span className="hidden gap-7 text-sm @3xl:flex">
      <span>Themes</span>
      <span>Replies</span>
      <span>Digest</span>
      <span>Pricing</span>
    </span>
    <button type="button" className="min-h-11 cursor-pointer rounded-full bg-[#10262b] px-5 text-sm font-medium text-white focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 dark:bg-[#e6f2f1] dark:text-[#10262b]">
      Start free
    </button>
  </>
);

const DEFAULT_ACTION = (
  <button type="button" className="min-h-12 cursor-pointer rounded-full bg-[#10262b] px-7 text-sm font-medium text-white transition-transform focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-[0.97] motion-reduce:transition-none dark:bg-[#e6f2f1] dark:text-[#10262b]">
    Try it on your reviews
  </button>
);

/**
 * A hero panel of overlapping glass domes that rise from the lower left and breathe over nine
 * seconds, with a frosted stat card and a copy of the same art set into the headline. One WebGL2
 * shader draws the panel; without WebGL an SVG of the same circles stands in.
 */
export function GlassArcHero({
  title = DEFAULT_TITLE,
  description = "Lumivo reads reviews, surveys and front desk notes, then shows you what to fix first.",
  checks = DEFAULT_CHECKS,
  action = DEFAULT_ACTION,
  badge = "New: weekly digest",
  nav = DEFAULT_NAV,
  stats = DEFAULT_STATS,
  level,
  colors,
  interval = 5,
  interactive = true,
  className,
  style,
  ...props
}: GlassArcHeroProps) {
  const palette = useMemo<Required<GlassArcColors>>(() => ({ ...DEFAULT_COLORS, ...colors }), [colors]);
  const reduceMotion = useReducedMotion();
  const [picked, setPicked] = useState(0);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const index = stats.length ? picked % stats.length : 0;

  const pills = useRef(new Set<HTMLCanvasElement>());
  const clockRef = useRef<{ host: { current: HTMLDivElement | null }; time: { current: number } } | null>(null);
  const leanRef = useRef(-1);
  const spreadRef = useRef<{ value: number; time: number } | null>(null);

  const register = useCallback((canvas: HTMLCanvasElement) => {
    const set = pills.current;
    set.add(canvas);
    return () => {
      set.delete(canvas);
    };
  }, []);

  const { ref, status, time } = useShaderCanvas<HTMLDivElement>({
    fragmentShader: GLASS_ARC_SHADER,
    paused,
    pointer: interactive,
    maxDpr: 2,
    staticTime: ARC_STILL_TIME,
    uniforms: (): Record<string, UniformValue> => {
      const host = clockRef.current?.host.current;
      const now = clockRef.current?.time.current ?? 0;
      const aspect = host && host.clientHeight ? host.clientWidth / host.clientHeight : 2.9;

      // A changing level eases over; a still frame jumps straight to it.
      let spread = level;
      const last = spreadRef.current;
      if (spread !== undefined && last && now > last.time) spread = last.value + (spread - last.value) * Math.min(1, (now - last.time) * 4);
      spreadRef.current = spread === undefined ? null : { value: spread, time: now };

      const arcs = new Float32Array(ARC_COUNT * 3);
      glassArcs({ aspect, time: now, level: spread, leanAt: leanRef.current }).forEach((arc, i) => arcs.set([arc.cx, arc.cy, arc.r], i * 3));

      // The pills copy the panel right after this frame is drawn, while its buffer is still there.
      if (host && now > 0) {
        queueMicrotask(() => {
          const source = host.querySelector<HTMLCanvasElement>(":scope > canvas");
          if (!source) return;
          const crop = glassArcCrop(aspect, PILL_ASPECT);
          const scale = source.height;
          for (const pill of pills.current) {
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            const width = Math.max(1, Math.round(pill.clientWidth * dpr));
            const height = Math.max(1, Math.round(pill.clientHeight * dpr));
            if (pill.width !== width) pill.width = width;
            if (pill.height !== height) pill.height = height;
            pill.getContext("2d")?.drawImage(source, crop.x * scale, crop.y * scale, crop.width * scale, crop.height * scale, 0, 0, width, height);
          }
        });
      }
      return {
        u_arcs: arcs,
        u_deep: hexToVec3(palette.deep),
        u_mid: hexToVec3(palette.mid),
        u_haze: hexToVec3(palette.haze),
        u_corner: hexToVec3(palette.corner),
      };
    },
  });

  useEffect(() => {
    clockRef.current = { host: ref, time };
  }, [ref, time]);

  const inView = useInView(ref, { amount: 0.25 });
  const seen = useInView(ref, { once: true, amount: 0.25 });
  const rotating = stats.length > 1 && inView && !paused && !held && !reduceMotion;

  useEffect(() => {
    if (!rotating) return;
    let timer = 0;
    const start = () => {
      window.clearTimeout(timer);
      if (document.hidden) return;
      timer = window.setTimeout(() => {
        leanRef.current = time.current;
        setPicked((i) => i + 1);
      }, Math.max(2, interval) * 1000);
    };
    start();
    document.addEventListener("visibilitychange", start);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", start);
    };
  }, [rotating, picked, interval, time]);

  const pillContext = useMemo(() => ({ colors: palette, register }), [palette, register]);
  const active = stats[index];

  return (
    <MotionConfig reducedMotion="user">
      <PillContext.Provider value={pillContext}>
        <section
          className={cn(
            "@container w-full rounded-[28px] bg-(--gah-edge) p-2 text-[#10262b] dark:bg-[color-mix(in_oklab,var(--gah-edge)_28%,#0b0f10)] dark:text-[#e6f2f1] sm:p-4",
            className,
          )}
          style={{ "--gah-edge": palette.edge, ...style } as CSSProperties}
          {...props}
        >
          <div className="rounded-[20px] bg-[#f7f6f2] p-3 dark:bg-[#101618] sm:p-5 lg:p-7">
            {nav ? (
              <div className="flex min-h-16 items-center justify-between gap-4 rounded-[22px] bg-white py-2 pr-2 pl-5 dark:bg-[#1a2326]">{nav}</div>
            ) : null}

            <div className="grid gap-6 py-7 @3xl:grid-cols-[1.4fr_1fr] @3xl:items-end @3xl:gap-10 @3xl:py-10">
              <div className="min-w-0">
                {badge ? (
                  <span className="inline-block rounded-full border border-current px-4 py-1.5 text-xs">{badge}</span>
                ) : null}
                <h2 className="mt-4 text-[clamp(2.1rem,7.4cqw,4.25rem)] leading-[1.08] font-normal tracking-[-0.025em] text-balance">
                  {title}
                </h2>
              </div>
              <div className="flex min-w-0 flex-col items-start gap-4">
                {description ? <p className="max-w-md text-base leading-relaxed text-[#4a6065] dark:text-[#a9bfc0]">{description}</p> : null}
                {checks.length ? (
                  <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
                    {checks.map((check) => (
                      <li key={check} className="flex items-center gap-1.5">
                        <Check className="size-3.5" aria-hidden="true" />
                        {check}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {action}
              </div>
            </div>

            <div className="relative isolate aspect-[4/5] w-full overflow-hidden rounded-3xl @2xl:aspect-[5/2] @2xl:min-h-[300px] @4xl:aspect-[2.9/1]" style={{ backgroundColor: palette.mid }}>
              <div className={cn("absolute inset-0 -z-10", status !== "fallback" && "invisible")} aria-hidden="true">
                <ArcsSvg colors={palette} aspect={0.8} className="size-full @2xl:hidden" />
                <ArcsSvg colors={palette} aspect={2.9} className="hidden size-full @2xl:block" />
              </div>
              <div ref={ref} aria-hidden="true" className="absolute inset-0 -z-10" />

              {active?.note ? (
                <p className="absolute top-3 left-3 max-w-[calc(100%-5rem)] rounded-full bg-white px-4 py-2.5 text-xs text-[#10262b] @2xl:top-auto @2xl:bottom-5 @2xl:left-5">
                  {active.note}
                </p>
              ) : null}

              <button
                type="button"
                aria-label={paused ? "Play the animation" : "Pause the animation"}
                onClick={() => setPaused((value) => !value)}
                className="absolute top-2 right-2 grid size-11 cursor-pointer place-items-center rounded-full bg-white/90 text-[#10262b] focus-visible:ring-2 focus-visible:ring-[#10262b] focus-visible:ring-offset-2 motion-reduce:hidden @2xl:top-3 @2xl:right-auto @2xl:left-3"
              >
                {paused ? <Play className="size-4" aria-hidden="true" /> : <Pause className="size-4" aria-hidden="true" />}
              </button>

              {stats.length ? (
                <motion.div
                  initial={{ opacity: 0, y: 24 }}
                  animate={seen ? { opacity: 1, y: 0 } : undefined}
                  transition={{ ...spring.smooth, delay: stagger.loose * ARC_COUNT }}
                  onPointerEnter={(event) => event.pointerType === "mouse" && setHeld(true)}
                  onPointerLeave={() => setHeld(false)}
                  onFocus={() => setHeld(true)}
                  onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && setHeld(false)}
                  className="absolute inset-x-3 bottom-3 flex flex-col rounded-2xl bg-white/90 p-5 text-[#10262b] backdrop-blur-md [perspective:900px] @2xl:inset-x-auto @2xl:top-4 @2xl:right-4 @2xl:bottom-4 @2xl:w-[min(19rem,42%)]"
                >
                  <div className="grid flex-1">
                    {stats.map((stat, i) => (
                      <motion.div
                        key={`${i}-${stat.label}`}
                        aria-hidden={i !== index}
                        inert={i !== index}
                        initial={false}
                        animate={{ opacity: i === index ? 1 : 0, rotateY: i === index ? 0 : -55 }}
                        transition={{ duration: duration.slow, ease: ease.inOut }}
                        className="flex min-w-0 flex-col justify-between gap-3 [grid-area:1/1]"
                      >
                        <div>
                          <p className="text-5xl leading-none tracking-[-0.03em] tabular-nums @4xl:text-6xl">
                            <CountUp value={stat.value} run={seen && i === index} />
                          </p>
                          <p className="mt-2 text-base leading-snug">{stat.label}</p>
                        </div>
                        {stat.quote ? <p className="text-xs leading-relaxed text-[#3d5358]">{stat.quote}</p> : null}
                      </motion.div>
                    ))}
                  </div>
                  {stats.length > 1 ? (
                    <div className="-mb-3 -ml-3 flex" role="group" aria-label="Choose a number">
                      {stats.map((stat, i) => (
                        <button
                          key={`${i}-${stat.label}`}
                          type="button"
                          aria-label={`Show ${stat.value} ${stat.label}`}
                          aria-pressed={i === index}
                          onClick={() => {
                            leanRef.current = time.current;
                            setPicked(i);
                          }}
                          className="grid size-11 cursor-pointer place-items-center rounded-full focus-visible:ring-2 focus-visible:ring-[#10262b] focus-visible:ring-inset"
                        >
                          <span className={cn("h-1.5 w-6 origin-center rounded-full bg-[#10262b] transition-[scale,opacity] motion-reduce:transition-none", i === index ? "scale-x-100 opacity-100" : "scale-x-[0.35] opacity-40")} />
                        </button>
                      ))}
                    </div>
                  ) : null}
                </motion.div>
              ) : null}
            </div>
          </div>
        </section>
      </PillContext.Provider>
    </MotionConfig>
  );
}
