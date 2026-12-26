"use client";

import { useEffect, useId, useRef, useState, type ComponentProps, type CSSProperties, type ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import {
  DOME_BASE,
  DOME_COIN,
  DOME_EMBLEM,
  DOME_GLASS,
  DOME_PLANT,
  domeShade,
  doorPaths,
  EMBLEM_MARK,
  FACADE_PALETTES,
  HALL_CROWN,
  HALL_CROWN_CLIP,
  HALL_CROWN_FRONT,
  HALL_EMBLEM,
  HALL_FANLIGHT,
  HALL_FRONT,
  HALL_LIGHTS,
  HALL_MULLIONS,
  HALL_RECESS_CLIP,
  HALL_SILHOUETTE,
  HALL_STEPS,
  HALL_WALL_CLIP,
  HALL_WALLS,
  HALL_WINDOW_CLIP,
  HALL_WINDOWS,
  hallShadows,
  WALKER_ARM,
  WALKER_BODY,
  WALKER_HIPS,
  WALKER_LEG,
  WALKER_REST,
  walkerPose,
  warmth,
  type FacadeLight,
  type FacadePalette,
  type FacadeShape,
  type FacadeTime,
  type WalkerPose,
} from "@/lib/facade/scene";
import { cn } from "@/lib/utils";

/** The small caps link above the headline. */
export interface FacadeLightLink {
  /** Link text. */
  label: string;
  /** Destination. */
  href: string;
}

export interface FacadeLightHeroProps extends Omit<ComponentProps<"section">, "title" | "children" | "ref"> {
  /** The archive hall, or a flower under a glass dome with a small visitor. @default "hall" */
  scene?: "hall" | "dome";
  /** A resting sun: `x` from -1 (left) to 1 (right), `y` from 0 (low) to 1 (high). Setting it stops the slow sweep. */
  light?: FacadeLight;
  /** Let the pointer move the sun, or the scroll position on phones. @default true */
  followPointer?: boolean;
  /** Time of day. At night the windows light one by one. @default "day" */
  time?: FacadeTime;
  /** Link above the headline; hovering or focusing it opens the doors. Pass `null` to leave it out. @default { label: "Visit the archive", href: "#archive" } */
  eyebrow?: FacadeLightLink | null;
  /** Headline. @default "Everything we kept, open to everyone." */
  title?: ReactNode;
  /** Heading element for `title`. @default "h1" */
  as?: "h1" | "h2" | "h3";
  /** Brand in the top left corner. @default a "halvane" wordmark */
  brand?: ReactNode;
  /** Line in the top right corner. Pass `null` to leave it out. @default "A public archive." */
  tagline?: ReactNode;
  /** Color overrides, applied on top of the palette for `time`. */
  palette?: Partial<FacadePalette>;
  /** Classes for the section. */
  className?: string;
}

const REST_LIGHT: FacadeLight = { x: -0.72, y: 0.55 };
const DEFAULT_EYEBROW: FacadeLightLink = { label: "Visit the archive", href: "#archive" };
const SWEEP_SECONDS = 40;
const IDLE_SECONDS = 3;
const WARM = "#ff8a3d";

const r2 = (n: number) => Math.round(n * 100) / 100;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const color = (role: keyof FacadePalette) => `var(--fc-${role})`;
const FADE = "transition-[fill,stroke] duration-700";

function Shapes({ list }: { list: readonly FacadeShape[] }) {
  return list.map((shape, index) => (
    <path
      key={index}
      d={shape.d}
      className={FADE}
      style={{ fill: shape.fill ? color(shape.fill) : "none", stroke: shape.stroke ? color(shape.stroke) : "none" }}
      strokeWidth={shape.width}
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity={shape.opacity}
    />
  ));
}

/** A coin of radius 19 around 0,0. */
function Coin() {
  return (
    <>
      <circle r="19" style={{ fill: color("accent") }} />
      <circle r="12" fill="none" strokeWidth="3" style={{ stroke: color("top") }} />
    </>
  );
}

function walkerTransform(pose: WalkerPose) {
  return `translate(${pose.x} ${r2(590 - pose.bob)}) scale(${pose.face * 1.12} 1.12)`;
}

const legTransform = (index: number, swing: number) => `translate(${WALKER_HIPS[index].x} ${WALKER_HIPS[index].y}) rotate(${index ? -swing : swing})`;

/** Shared by the dark tint behind the glass and the lamp that comes on at night. */
const switched = (on: boolean) => cn("transition-opacity duration-700", on ? "opacity-100" : "opacity-0");

/**
 * A hero with a flat, symmetrical building whose shadows are computed from one sun. The pointer (or
 * the scroll position on phones) moves it, a slow sweep runs when nobody does, night lights the
 * windows one by one, and the headline link swings the doors open. The "dome" scene puts a flower
 * under glass and sends a small visitor to leave a coin.
 */
export function FacadeLightHero({
  scene = "hall",
  light,
  followPointer = true,
  time = "day",
  eyebrow = DEFAULT_EYEBROW,
  title = (
    <>
      Everything we kept,
      <br />
      open to everyone.
    </>
  ),
  as: Heading = "h1",
  brand,
  tagline = "A public archive.",
  palette,
  className,
  style,
  ...props
}: FacadeLightHeroProps) {
  const uid = useId().replace(/[^\w-]/g, "");
  const colors: FacadePalette = { ...FACADE_PALETTES[time], ...palette };
  const night = time === "night";
  // What the server draws. The loop takes over from here, so later renders never overwrite it.
  const [first] = useState(() => {
    const sun = light ?? REST_LIGHT;
    return { hall: hallShadows(sun), dome: domeShade(sun), doors: doorPaths(0), warm: r2(warmth(sun) * 0.16) };
  });

  const rootRef = useRef<HTMLElement>(null);
  const emblemRef = useRef<SVGGElement>(null);
  const ringRef = useRef<SVGCircleElement>(null);
  const doorRef = useRef({ door: false, link: false });
  const wakeRef = useRef<() => void>(() => {});

  const lightX = light?.x;
  const lightY = light?.y;

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const coarse = window.matchMedia("(hover: none), (pointer: coarse)");
    const fixed = lightX === undefined || lightY === undefined ? null : { x: lightX, y: lightY };
    const rest = fixed ?? REST_LIGHT;
    const sun = { ...rest };

    let pointer: FacadeLight | null = null;
    let scrolled: FacadeLight | null = null;
    let idleSince = -IDLE_SECONDS;
    let inView = false;
    let raf = 0;
    let last = 0;
    let clock = 0;
    let walk = 4.5;
    let open = 0;
    let drawn = "";
    let drawnOpen = -1;

    // The moving parts of this scene, found once: the effect runs again when the scene changes.
    const parts = new Map(Array.from(root.querySelectorAll<SVGElement>("[data-part]"), (el) => [el.dataset.part, el]));
    const attr = (name: string, key: string, value: string) => parts.get(name)?.setAttribute(key, value);

    const paintLight = () => {
      const key = `${r2(sun.x)} ${r2(sun.y)}`;
      if (key === drawn) return;
      drawn = key;
      if (scene === "hall") {
        const shadows = hallShadows(sun);
        for (const part of ["wall", "crown", "windows", "recess", "steps"] as const) attr(part, "d", shadows[part]);
        attr("warm", "opacity", String(r2(warmth(sun) * 0.16)));
      } else {
        const shade = domeShade(sun);
        attr("floor", "d", shade.floor);
        attr("drums", "d", shade.drums);
        attr("bloom", "d", shade.bloom);
        attr("shine", "transform", `translate(${shade.shine} 0)`);
      }
    };

    const paintDoors = () => {
      if (scene !== "hall" || r2(open) === drawnOpen) return;
      drawnOpen = r2(open);
      const doors = doorPaths(open);
      attr("leafLeft", "d", doors.left);
      attr("leafRight", "d", doors.right);
      attr("leafDetail", "d", doors.detail);
      attr("gap", "d", doors.gap);
      attr("spill", "d", doors.spill);
      attr("spill", "opacity", String(r2(open * 0.55)));
      attr("gap", "opacity", String(r2(open)));
    };

    const paintWalker = (pose: WalkerPose) => {
      if (scene !== "dome") return;
      attr("walker", "transform", walkerTransform(pose));
      attr("leg0", "transform", legTransform(0, pose.swing));
      attr("leg1", "transform", legTransform(1, pose.swing));
      attr("carried", "opacity", pose.carrying ? "1" : "0");
      attr("coin", "opacity", String(pose.coin?.opacity ?? 0));
      if (pose.coin) attr("coin", "transform", `translate(${pose.coin.x} ${pose.coin.y})`);
    };

    const canRun = () => inView && !document.hidden && !media.matches;

    /** Where the sun is heading. */
    const aim = (): FacadeLight => {
      if (pointer) return pointer;
      if (scrolled) return scrolled;
      if (fixed || clock - idleSince < IDLE_SECONDS) return rest;
      const turn = (clock / SWEEP_SECONDS) * Math.PI * 2;
      return { x: -Math.cos(turn) * 0.85, y: 0.5 + Math.sin(turn) * 0.3 };
    };

    const tick = (now: number) => {
      raf = 0;
      if (!canRun()) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      clock += dt;
      const target = aim();
      const k = 1 - Math.exp(-5 * dt);
      sun.x += (target.x - sun.x) * k;
      sun.y += (target.y - sun.y) * k;
      const openTo = doorRef.current.door || doorRef.current.link ? 1 : 0;
      open += (openTo - open) * (1 - Math.exp(-9 * dt));
      if (Math.abs(openTo - open) < 0.005) open = openTo;
      paintLight();
      paintDoors();
      if (scene === "dome") {
        walk += dt;
        paintWalker(walkerPose(walk));
      }
      const still =
        scene === "hall" && open === openTo && (fixed || pointer || scrolled) !== null && Math.abs(target.x - sun.x) < 0.004 && Math.abs(target.y - sun.y) < 0.004;
      if (!still) raf = requestAnimationFrame(tick);
    };

    const wake = () => {
      if (media.matches) {
        // A fixed sun; only the doors answer, at once.
        sun.x = rest.x;
        sun.y = rest.y;
        open = doorRef.current.door || doorRef.current.link ? 1 : 0;
        paintLight();
        paintDoors();
        paintWalker(WALKER_REST);
        return;
      }
      if (!raf && canRun()) {
        last = 0;
        raf = requestAnimationFrame(tick);
      }
    };
    wakeRef.current = wake;

    const onMove = (event: PointerEvent) => {
      if (!followPointer || event.pointerType === "touch") return;
      const box = root.getBoundingClientRect();
      if (!box.width || !box.height) return;
      pointer = {
        x: clamp(((event.clientX - box.left) / box.width) * 2 - 1, -1, 1),
        y: clamp(1 - (event.clientY - box.top) / box.height, 0.05, 1),
      };
      wake();
    };
    const onLeave = () => {
      pointer = null;
      idleSince = clock;
      wake();
    };
    const onScroll = () => {
      if (!followPointer || !inView || !(coarse.matches || root.clientWidth < 640)) return;
      const box = root.getBoundingClientRect();
      // 0 as the hero enters from below, 1 as it leaves at the top: the sun crosses the sky.
      const p = clamp((window.innerHeight - box.top) / (window.innerHeight + box.height), 0, 1);
      scrolled = { x: p * 2 - 1, y: 0.2 + Math.sin(p * Math.PI) * 0.65 };
      wake();
    };
    const update = () => {
      if (canRun() || media.matches) {
        wake();
        return;
      }
      cancelAnimationFrame(raf);
      raf = 0;
    };

    const io = new IntersectionObserver(([entry]) => {
      inView = entry?.isIntersecting ?? true;
      if (inView) onScroll();
      update();
    });
    io.observe(root);
    root.addEventListener("pointermove", onMove, { passive: true });
    root.addEventListener("pointerleave", onLeave);
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    document.addEventListener("visibilitychange", update);
    media.addEventListener("change", update);
    paintLight();
    paintDoors();

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("scroll", onScroll, { capture: true });
      document.removeEventListener("visibilitychange", update);
      media.removeEventListener("change", update);
      wakeRef.current = () => {};
    };
  }, [scene, lightX, lightY, followPointer]);

  const setOpen = (key: "door" | "link", value: boolean) => {
    doorRef.current[key] = value;
    wakeRef.current();
  };

  const emblem = scene === "hall" ? HALL_EMBLEM : DOME_EMBLEM;

  const flare = () => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still) {
      ringRef.current?.animate([{ opacity: 0 }, { opacity: 0.9 }, { opacity: 0 }], { duration: 600 });
      return;
    }
    emblemRef.current?.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], { duration: 700, easing: "cubic-bezier(0.65, 0, 0.35, 1)" });
    ringRef.current?.animate(
      [
        { transform: "scale(1)", opacity: 0.9 },
        { transform: "scale(9)", opacity: 0 },
      ],
      { duration: 900, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
  };

  const origin: CSSProperties = { transformOrigin: `${emblem.x}px ${emblem.y}px` };
  const variables = Object.fromEntries(Object.entries(colors).map(([role, value]) => [`--fc-${role}`, value]));
  const ring = "outline-none focus-visible:ring-2 focus-visible:ring-[var(--fc-accent)]";

  const emblemArt = (
    <>
      <g ref={emblemRef} style={origin}>
        {scene === "hall" ? <circle cx={emblem.x} cy={emblem.y} r={emblem.r + 8} className={FADE} style={{ fill: color("top") }} /> : null}
        <circle cx={emblem.x} cy={emblem.y} r={emblem.r} className={FADE} style={{ fill: color("dark") }} />
        <path d={EMBLEM_MARK} transform={`translate(${emblem.x} ${emblem.y}) scale(${scene === "hall" ? 1 : 0.72})`} style={{ fill: color("accent") }} />
      </g>
      <circle ref={ringRef} cx={emblem.x} cy={emblem.y} r={emblem.r + 8} fill="none" strokeWidth="6" vectorEffect="non-scaling-stroke" opacity="0" style={{ ...origin, stroke: color("glow") }} />
    </>
  );

  return (
    <section
      ref={rootRef}
      className={cn("@container relative isolate w-full overflow-hidden rounded-3xl transition-colors duration-700", className)}
      style={{ ...variables, backgroundColor: color("ground"), color: color("text"), ...style } as CSSProperties}
      {...props}
    >
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 pt-5 sm:px-10 sm:pt-7">
        <div className="min-w-0">
          {brand ?? (
            <span className="inline-flex items-center gap-2 text-[22px] font-bold tracking-[-0.03em]">
              <svg aria-hidden="true" viewBox="-24 -20 48 40" className="h-5 w-6" style={{ fill: color("accent") }}>
                <path d={EMBLEM_MARK} />
              </svg>
              halvane
            </span>
          )}
        </div>
        {tagline ? <p className="text-right text-[13px] font-medium sm:text-sm">{tagline}</p> : null}
      </div>

      {/* The drawing keeps its proportions and crops to its middle when the hero is narrow. */}
      <div className="relative aspect-[1000/700] min-h-[380px] w-full [container-type:size]">
        <div className="absolute bottom-0 left-1/2 aspect-[1000/700] w-[max(100cqw,142.857cqh)] -translate-x-1/2">
          <svg aria-hidden="true" viewBox="0 0 1000 700" className="absolute inset-0 size-full">
            {scene === "hall" ? (
              <g key="hall">
                <defs>
                  <clipPath id={`${uid}-crown`}>
                    <path d={HALL_CROWN_CLIP} />
                  </clipPath>
                  <clipPath id={`${uid}-walls`}>
                    <path d={HALL_WALL_CLIP} />
                  </clipPath>
                  <clipPath id={`${uid}-windows`}>
                    <path d={HALL_WINDOW_CLIP} />
                  </clipPath>
                  <clipPath id={`${uid}-recess`}>
                    <path d={HALL_RECESS_CLIP} />
                  </clipPath>
                  <linearGradient id={`${uid}-fade`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopOpacity="0" style={{ stopColor: color("ground") }} />
                    <stop offset="1" style={{ stopColor: color("ground") }} />
                  </linearGradient>
                </defs>
                <Shapes list={HALL_CROWN} />
                <g clipPath={`url(#${uid}-crown)`}>
                  <path data-part="crown" d={first.hall.crown} opacity={0.75} className={FADE} style={{ fill: color("shade") }} />
                </g>
                <Shapes list={HALL_CROWN_FRONT} />
                <Shapes list={HALL_WALLS} />
                <g clipPath={`url(#${uid}-walls)`}>
                  <path data-part="wall" d={first.hall.wall} opacity={0.85} className={FADE} style={{ fill: color("shade") }} />
                </g>
                <Shapes list={HALL_WINDOWS} />
                <g clipPath={`url(#${uid}-windows)`}>
                  <path data-part="windows" d={first.hall.windows} fillRule="evenodd" className={FADE} style={{ fill: color("shade") }} />
                </g>
                {HALL_LIGHTS.map((d, index) => (
                  <path
                    key={index}
                    d={d}
                    className={cn("transition-opacity duration-300 [transition-delay:var(--wait)] motion-reduce:[transition-delay:0ms]", night ? "opacity-100" : "opacity-0")}
                    style={{ fill: color("glow"), "--wait": `${night ? index * 60 : 0}ms` } as CSSProperties}
                  />
                ))}
                <Shapes list={HALL_MULLIONS} />
                <Shapes list={HALL_FRONT} />
                <path data-part="leafLeft" d={first.doors.left} className={FADE} style={{ fill: color("mid") }} />
                <path data-part="leafRight" d={first.doors.right} className={FADE} style={{ fill: color("mid") }} />
                <path data-part="leafDetail" d={first.doors.detail} fill="none" strokeWidth="2.5" className={FADE} style={{ stroke: color("dark") }} />
                <g clipPath={`url(#${uid}-recess)`}>
                  <path data-part="recess" d={first.hall.recess} fillRule="evenodd" opacity={0.8} className={FADE} style={{ fill: color("shade") }} />
                </g>
                <path data-part="gap" d={first.doors.gap} opacity={0} style={{ fill: color("glow") }} />
                <path d={HALL_FANLIGHT} className={FADE} style={{ fill: color(night ? "glow" : "mid") }} />
                {emblemArt}
                <Shapes list={HALL_STEPS} />
                <path data-part="steps" d={first.hall.steps} opacity={0.75} className={FADE} style={{ fill: color("shade") }} />
                <path data-part="spill" d={first.doors.spill} opacity={0} style={{ fill: color("glow") }} />
                <g className={switched(!night)}>
                  <path data-part="warm" d={HALL_SILHOUETTE} fill={WARM} opacity={first.warm} />
                </g>
                <rect x="-200" y="598" width="1400" height="103" fill={`url(#${uid}-fade)`} />
                <rect
                  x="424"
                  y="304"
                  width="152"
                  height="286"
                  fill="transparent"
                  onPointerEnter={() => setOpen("door", true)}
                  onPointerLeave={() => setOpen("door", false)}
                />
              </g>
            ) : (
              <g key="dome">
                <defs>
                  <clipPath id={`${uid}-glass`}>
                    <path d={DOME_GLASS} />
                  </clipPath>
                </defs>
                <path data-part="floor" d={first.dome.floor} opacity={0.9} className={FADE} style={{ fill: color("shade") }} />
                <Shapes list={DOME_BASE} />
                <path data-part="drums" d={first.dome.drums} className={FADE} style={{ fill: color("dark") }} />
                <path d={DOME_GLASS} opacity={0.32} className={FADE} style={{ fill: color("light") }} />
                <g clipPath={`url(#${uid}-glass)`}>
                  <path data-part="bloom" d={first.dome.bloom} opacity={0.3} className={FADE} style={{ fill: color("dark") }} />
                  <g className={switched(night)}>
                    <ellipse cx="500" cy="300" rx="120" ry="140" opacity={0.18} style={{ fill: color("glow") }} />
                  </g>
                </g>
                <Shapes list={DOME_PLANT} />
                {emblemArt}
                <path d={DOME_GLASS} fill="none" strokeWidth="5" opacity={0.7} className={FADE} style={{ stroke: color("top") }} />
                <g data-part="shine" transform={`translate(${first.dome.shine} 0)`} fill="none" strokeLinecap="round" className={FADE} style={{ stroke: color("top") }}>
                  <path d="M386 290C386 222 420 172 470 152M386 322V352" strokeWidth="13" opacity="0.8" />
                  <path d="M620 250Q628 278 628 318V420" strokeWidth="6" opacity="0.55" />
                </g>
                <circle cx="500" cy="118" r="14" className={FADE} style={{ fill: color("top") }} />
                <g data-part="walker" transform={walkerTransform(WALKER_REST)}>
                  {WALKER_HIPS.map((_, index) => (
                    <g key={index} data-part={`leg${index}`} transform={legTransform(index, WALKER_REST.swing)}>
                      <Shapes list={WALKER_LEG} />
                    </g>
                  ))}
                  <Shapes list={WALKER_BODY} />
                  <Shapes list={[WALKER_ARM]} />
                  <g data-part="carried" opacity={0}>
                    <g transform="translate(-48 -40)">
                      <Coin />
                    </g>
                  </g>
                </g>
                <g data-part="coin" transform={`translate(${DOME_COIN.x} ${DOME_COIN.y})`}>
                  <Coin />
                </g>
              </g>
            )}
          </svg>
          <button
            type="button"
            aria-label="Flash the emblem"
            onClick={flare}
            className={cn("absolute aspect-square min-h-11 min-w-11 -translate-1/2 cursor-pointer rounded-full", ring)}
            style={{ left: `${emblem.x / 10}%`, top: `${r2(emblem.y / 7)}%`, width: `${(emblem.r + 8) / 5}%` }}
          />
        </div>
      </div>

      <div className="relative z-10 px-5 pt-1 pb-7 sm:px-10 sm:pb-10">
        {eyebrow ? (
          <a
            href={eyebrow.href}
            onPointerEnter={() => setOpen("link", true)}
            onPointerLeave={() => setOpen("link", false)}
            onFocus={() => setOpen("link", true)}
            onBlur={() => setOpen("link", false)}
            className={cn("inline-flex min-h-11 items-center gap-1.5 rounded-sm text-[12px] font-bold tracking-[0.16em] uppercase hover:opacity-80", ring)}
          >
            {eyebrow.label}
            <ArrowUpRight aria-hidden="true" className="size-3.5" />
          </a>
        ) : null}
        <Heading className="text-[clamp(1.9rem,6.4cqi,4rem)] leading-[1.03] font-bold tracking-[-0.035em]" style={{ color: color("text") }}>
          {title}
        </Heading>
      </div>
    </section>
  );
}
