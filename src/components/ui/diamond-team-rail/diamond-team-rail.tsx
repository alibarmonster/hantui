"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { animate, motion, useInView, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from "motion/react";
import { ArrowRight, Pause, Play } from "lucide-react";
import { CombFringeEdge } from "@/components/ui/comb-fringe-edge/comb-fringe-edge";
import { duration, ease, spring } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** One member of the team. */
export interface DiamondTeamPerson {
  /** Stable id, used for selection and `onWrite`. */
  id: string;
  /** Full name. The first word is used in the button and on narrow screens. */
  name: string;
  /** Role under the name. */
  role: string;
  /** Small square portrait for the list. Initials show while it is empty or missing. */
  src: string;
  /** Head-and-shoulders portrait on a transparent ground, about 14:15, shoulders at the bottom edge. A drawn figure stands in when it is empty or missing. */
  cutout: string;
  /** The question on the card, e.g. "Ask Mara why the doors are green." */
  ask: string;
  /** Where the button leads. Without it the button only calls `onWrite`. */
  href?: string;
}

export interface DiamondTeamRailProps {
  /** The team, in order. @default six people with drawn stand-ins */
  people?: DiamondTeamPerson[];
  /** Controlled id of the chosen person. */
  activeId?: string;
  /** Id chosen at first when uncontrolled. @default the first person */
  defaultActiveId?: string;
  /** Called when a person is chosen, and when autoplay moves on. */
  onActiveChange?: (id: string) => void;
  /** Milliseconds each person stays during autoplay, at least 800. @default 2500 */
  interval?: number;
  /** Move to the next person on a timer until someone is chosen. @default true */
  autoplay?: boolean;
  /** Color of the panel, the arrow box and the button. White text has to read on it. @default "#0d7453" */
  accent?: string;
  /** Fringe the top and bottom of the panel with moving lines. @default true */
  fringe?: boolean;
  /** Heading above the list. @default "Lumivo is six people. Ask the right one." */
  title?: ReactNode;
  /** Line beside the heading. Pass an empty string to leave it out. */
  description?: ReactNode;
  /** Called with the person's id when the card's button is pressed. */
  onWrite?: (id: string) => void;
  /** Additional classes for the section. */
  className?: string;
}

const drawn = (id: string, name: string, role: string, ask: string): DiamondTeamPerson => ({ id, name, role, ask, src: "", cutout: "" });

const DEFAULT_PEOPLE: DiamondTeamPerson[] = [
  drawn("mara", "Mara Lindqvist", "Co-founder, product", "Ask Mara why the doors are green."),
  drawn("idris", "Idris Okoye", "Co-founder, platform", "Ask Idris how the queue stays short."),
  drawn("noor", "Noor Haddad", "Research", "Ask Noor what people said last week."),
  drawn("teo", "Teo Marsh", "Customer help", "Ask Teo where to start on Monday."),
  drawn("priya", "Priya Raman", "Engineering lead", "Ask Priya what ships on Thursday."),
  drawn("kenji", "Kenji Sato", "Data and privacy", "Ask Kenji what the numbers leave out."),
];

/** Distance from one diamond to the next, in diamond widths. */
const PITCH = 1.035;
/** Height of a diamond over its width. */
const SLOPE = 0.56;
const PREVIEW_MS = 120;

const mod = (value: number, n: number) => ((value % n) + n) % n;
/** Signed distance around a ring of `n`, so the row always takes the short way. */
const wrap = (value: number, n: number) => mod(value + n / 2, n) - n / 2;
const round = (value: number) => Math.round(value * 100) / 100;
const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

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

/** Addresses that failed to load. Checked from script, so a failure before hydration counts too. */
function useBrokenImages(sources: string) {
  const [broken, setBroken] = useState<readonly string[]>([]);
  useEffect(() => {
    const probes = (JSON.parse(sources) as string[]).map((source) => {
      const probe = new Image();
      probe.onerror = () => setBroken((list) => (list.includes(source) ? list : [...list, source]));
      probe.src = source;
      return probe;
    });
    return () => {
      for (const probe of probes) probe.onerror = null;
    };
  }, [sources]);
  return broken;
}

/* -------------------------------------------------------------------------------------- the row */

const HAIR = [
  "M296 500C250 250 380 200 500 200S750 250 704 500C690 380 640 330 590 310C520 370 400 390 320 380C305 415 300 455 296 500Z",
  "M280 660C250 340 340 200 500 200S750 340 720 660C680 690 650 680 640 650C690 500 660 380 590 320C510 380 390 390 340 370C320 470 320 560 360 650C340 690 300 690 280 660Z",
  "M300 460C280 270 390 235 500 235S720 270 700 460C670 350 600 300 500 300S330 350 300 460ZM500 80a95 95 0 1 1-1 0Z",
  "M300 450C250 420 260 320 320 300C310 220 410 180 460 215C500 160 610 170 630 240C710 240 750 330 700 380C730 420 710 450 690 460C670 350 600 320 500 320S340 340 300 450Z",
];

/** A plain figure for a person with no portrait, in tints of the accent. */
function StandIn({ look }: { look: number }) {
  const tint = (amount: number, toward: string) => ({ fill: `color-mix(in srgb, var(--rail-accent) ${amount}%, ${toward})` });
  return (
    <g>
      <path d="M20 1093C50 900 250 790 500 790S950 900 980 1093Z" style={tint(70, "black")} />
      <path d="M420 600H580V800Q500 870 420 800Z" style={tint(40, "white")} />
      <ellipse cx="500" cy="462" rx="185" ry="228" style={tint(20, "white")} />
      <path d={HAIR[look % HAIR.length]} style={tint(40, "black")} />
    </g>
  );
}

interface SlotProps {
  person: DiamondTeamPerson;
  broken: boolean;
  look: number;
  index: number;
  total: number;
  position: MotionValue<number>;
  trail: MotionValue<number>;
  clip: string;
}

/** One diamond and its person: drawn once inside the diamond, once more above its middle. */
function Slot({ person, broken, look, index, total, position, trail, clip }: SlotProps) {
  const offset = useTransform(position, (p) => wrap(index - p, total));
  const x = useTransform(offset, (o) => `${round(o * PITCH * 100)}%`);
  const lit = useTransform(offset, (o) => round(Math.max(0, 1 - Math.abs(o))));
  // Only the people near the middle stand out of their diamonds.
  const out = useTransform(offset, (o) => round(Math.min(1, Math.max(0, (1 - Math.abs(o)) * 3))));
  // A short pull, never so long that the diamond stands empty.
  const lag = useTransform(() => round(Math.max(-0.12, Math.min(0.12, position.get() - trail.get())) * PITCH * 1000));
  const inside = `${clip}-in-${index}`;
  const above = `${clip}-up-${index}`;
  const figure =
    person.cutout && !broken ? (
      <image href={person.cutout} x="-10" y="0" width="1020" height="1093" preserveAspectRatio="xMidYMax meet" />
    ) : (
      <StandIn look={look} />
    );
  return (
    <motion.div className="absolute top-[calc(var(--mid)-var(--w)*0.813)] left-[calc(50%-var(--w)/2)] h-[calc(var(--w)*1.093)] w-(--w)" style={{ x }}>
      <svg viewBox="0 0 1000 1093" overflow="visible" className="block size-full">
        <defs>
          <clipPath id={inside}>
            <path d="M500 533L1000 813L500 1093L0 813Z" />
          </clipPath>
          <clipPath id={above}>
            <rect x="-200" y="-100" width="1400" height="913" />
          </clipPath>
        </defs>
        <path d="M500 533L1000 813L500 1093L0 813Z" fill="white" fillOpacity="0.1" />
        <motion.path d="M500 533L1000 813L500 1093L0 813Z" style={{ opacity: lit, fill: "color-mix(in srgb, var(--rail-accent) 20%, white)" }} />
        <g clipPath={`url(#${inside})`}>
          <motion.g style={{ x: lag }}>{figure}</motion.g>
        </g>
        <motion.g style={{ opacity: out }}>
          <g clipPath={`url(#${above})`}>
            <motion.g style={{ x: lag }}>{figure}</motion.g>
          </g>
        </motion.g>
      </svg>
    </motion.div>
  );
}

/** The faint floor of rhombi the diamonds sit on, sliding with them. */
function Lattice({ position }: { position: MotionValue<number> }) {
  // Six periods wide, so moving by less than one never shows an end.
  const x = useTransform(position, (p) => `${round((-mod(p, 1) * 100) / 6)}%`);
  const lines = Array.from({ length: 12 }, (_, k) => {
    const at = (k - 6) * 1000 + 500;
    const rise = round(3000 * SLOPE);
    return `M${at - 3000} ${-rise}L${at + 3000} ${rise}M${at - 3000} ${rise}L${at + 3000} ${-rise}`;
  }).join("");
  return (
    <motion.div className="absolute top-[calc(var(--mid)-var(--w)*1.739)] left-[calc(50%-var(--w)*3.105)] h-[calc(var(--w)*3.478)] w-[calc(var(--w)*6.21)]" style={{ x }}>
      <svg viewBox="-3000 -1680 6000 3360" className="block size-full">
        <path d={lines} fill="none" stroke="white" strokeOpacity="0.16" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      </svg>
    </motion.div>
  );
}

/* ------------------------------------------------------------------------------------ component */

/**
 * A team section: pick a name and that person steps into the light, standing out of a diamond,
 * with a question ready to ask them.
 */
export function DiamondTeamRail({
  people = DEFAULT_PEOPLE,
  activeId,
  defaultActiveId,
  onActiveChange,
  interval = 2500,
  autoplay = true,
  accent = "#0d7453",
  fringe = true,
  title = "Lumivo is six people. Ask the right one.",
  description = "Pick a name and write to that person. Your note lands with them, not in a queue.",
  onWrite,
  className,
}: DiamondTeamRailProps) {
  const id = useId().replace(/[^\w-]/g, "");
  const rootRef = useRef<HTMLElement>(null);
  const tabsRef = useRef<(HTMLButtonElement | null)[]>([]);
  const previewTimer = useRef(0);
  const count = people.length;
  const find = (wanted: string | undefined) => Math.max(0, people.findIndex((p) => p.id === wanted));

  const [own, setOwn] = useState(defaultActiveId);
  const [preview, setPreview] = useState<string | null>(null);
  const [stopped, setStopped] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [focused, setFocused] = useState(false);

  const chosen = find(activeId ?? own);
  const previewed = preview === null ? -1 : people.findIndex((p) => p.id === preview);
  const shown = previewed >= 0 ? previewed : chosen;
  const current = people[shown];

  // Small teams repeat, so a diamond wraps round only while it is far outside the panel.
  const copies = count > 1 ? Math.ceil(5 / count) : 1;
  const total = count * copies;

  const [start] = useState(shown);
  const target = useRef(start);
  const position = useMotionValue(start);
  const trail = useSpring(position, spring.snappy);
  const fade = useMotionValue(1);
  const reduced = useReducedMotion();
  const inView = useInView(rootRef, { amount: 0.3 });
  const hidden = useTabHidden();
  const broken = useBrokenImages(JSON.stringify(people.map((p) => p.cutout).filter(Boolean)));

  const playing = autoplay && !stopped && count > 1;
  const running = playing && !hovering && !focused && inView && !hidden;
  const wait = Number.isFinite(interval) ? Math.max(800, interval) : 2500;
  const nextId = count > 1 ? people[(chosen + 1) % count].id : undefined;

  // The timer restarts on every change of person, so each one gets the full stay.
  const advance = useRef<() => void>(() => {});
  useEffect(() => {
    advance.current = () => {
      if (nextId === undefined) return;
      if (activeId === undefined) setOwn(nextId);
      onActiveChange?.(nextId);
    };
  });
  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => advance.current(), wait);
    return () => window.clearTimeout(timer);
  }, [running, shown, wait]);

  useEffect(() => {
    if (count === 0) return;
    const step = wrap(shown - mod(target.current, count), count);
    if (step === 0) return;
    // Half way round counts as forward.
    const next = target.current + (step === -count / 2 ? count / 2 : step);
    target.current = next;
    if (reduced) {
      position.jump(next);
      trail.jump(next);
      fade.set(0);
      animate(fade, 1, { duration: duration.slow, ease: ease.out });
      return;
    }
    animate(position, next, spring.smooth);
  }, [shown, count, reduced, position, trail, fade]);

  useEffect(
    () => () => {
      window.clearTimeout(previewTimer.current);
      position.stop();
      fade.stop();
    },
    [position, fade],
  );

  const choose = (index: number) => {
    const next = people[index];
    if (!next) return;
    window.clearTimeout(previewTimer.current);
    setPreview(null);
    setStopped(true);
    if (index === chosen) return;
    if (activeId === undefined) setOwn(next.id);
    onActiveChange?.(next.id);
  };

  const onKeyDown = (event: KeyboardEvent, index: number) => {
    const moves: Record<string, number> = { ArrowDown: index + 1, ArrowRight: index + 1, ArrowUp: index - 1, ArrowLeft: index - 1, Home: 0, End: count - 1 };
    if (!(event.key in moves)) return;
    event.preventDefault();
    // Focusing the tab chooses it.
    tabsRef.current[mod(moves[event.key], count)]?.focus();
  };

  const hoverRow = (event: PointerEvent, wanted: string) => {
    if (event.pointerType === "touch") return;
    window.clearTimeout(previewTimer.current);
    previewTimer.current = window.setTimeout(() => setPreview(wanted), PREVIEW_MS);
  };

  const panelId = `${id}-panel`;
  const panelClass = "min-h-[28rem] bg-(--rail-accent) text-white @2xl/team:min-h-[36rem]";

  const stage = (
    <div
      id={panelId}
      role="tabpanel"
      aria-labelledby={current ? `${id}-tab-${chosen}` : undefined}
      className="absolute inset-0 [--mid:54cqh] [--w:min(68.5cqw,64cqh)] [container-type:size] @2xl/team:[--mid:58cqh]"
      onFocus={() => setFocused(true)}
      onBlur={(event) => setFocused(event.currentTarget.contains(event.relatedTarget))}
    >
      {current ? (
        <h3 className="sr-only">
          {current.name}, {current.role}
        </h3>
      ) : null}
      <motion.div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden" style={{ opacity: fade }}>
        <Lattice position={position} />
        {Array.from({ length: total }, (_, index) => (
          <Slot
            key={`${people[index % count].id}-${index}`}
            person={people[index % count]}
            broken={broken.includes(people[index % count].cutout)}
            look={index % count}
            index={index}
            total={total}
            position={position}
            trail={trail}
            clip={id}
          />
        ))}
      </motion.div>

      {current ? (
        <div className="absolute inset-x-3 bottom-3 grid min-h-[5.5rem] items-center bg-white text-[#17191c]">
          {people.map((p, index) => {
            const on = index === shown;
            const label = (
              <>
                <span className="px-3.5">Write to {firstName(p.name)}</span>
                <span aria-hidden="true" className="grid size-9 place-items-center bg-white text-(--rail-accent)">
                  <ArrowRight className="size-4" />
                </span>
              </>
            );
            const button =
              "inline-flex min-h-11 shrink-0 cursor-pointer items-center bg-(--rail-accent) p-1 text-[13px] font-medium whitespace-nowrap text-white focus-visible:ring-2 focus-visible:ring-(--rail-accent) focus-visible:ring-offset-2 focus-visible:ring-offset-white focus-visible:outline-hidden";
            const write = () => {
              setStopped(true);
              onWrite?.(p.id);
            };
            return (
              <div
                key={p.id}
                inert={!on}
                className={cn(
                  "col-start-1 row-start-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 p-4 transition-[opacity,transform] ease-out motion-reduce:translate-y-0",
                  on ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-1 opacity-0",
                )}
                // The old question leaves first, so the card is briefly empty before the new one.
                style={{ transitionDuration: `${on ? duration.base : duration.quick}s`, transitionDelay: `${on ? duration.base : 0}s` }}
              >
                <p className="max-w-[14rem] min-w-[7.5rem] flex-1 text-[15px] leading-snug text-pretty">{p.ask}</p>
                {p.href ? (
                  <a href={p.href} className={button} onClick={write}>
                    {label}
                  </a>
                ) : (
                  <button type="button" className={button} onClick={write}>
                    {label}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );

  return (
    <section
      ref={rootRef}
      aria-labelledby={`${id}-title`}
      className={cn("@container/team bg-background text-foreground border-border w-full overflow-hidden border", className)}
      style={{ "--rail-accent": accent } as CSSProperties}
    >
      <header className="grid items-end gap-x-8 gap-y-4 px-5 pt-8 pb-7 @2xl/team:grid-cols-[3fr_2fr] @2xl/team:px-8 @2xl/team:pt-10">
        <div>
          <p className="bg-foreground/5 inline-block px-2 py-1 text-xs">Team</p>
          <h2 id={`${id}-title`} className="mt-5 max-w-md text-3xl leading-[1.08] font-medium tracking-tight text-balance @2xl/team:text-4xl">
            {title}
          </h2>
        </div>
        {description ? <p className="text-muted-foreground max-w-xs text-sm leading-6 @2xl/team:justify-self-end">{description}</p> : null}
      </header>

      <div
        className="border-border grid border-t @2xl/team:grid-cols-2"
        onPointerEnter={(event) => {
          if (event.pointerType !== "touch") setHovering(true);
        }}
        onPointerLeave={() => {
          window.clearTimeout(previewTimer.current);
          setHovering(false);
          setPreview(null);
        }}
      >
        <div
          role="tablist"
          aria-label="Team members"
          className="bg-foreground/5 flex overflow-x-auto @2xl/team:flex-col @2xl/team:overflow-visible"
          onFocus={() => setFocused(true)}
          onBlur={(event) => setFocused(event.currentTarget.contains(event.relatedTarget))}
        >
          {people.map((p, index) => {
            const on = index === shown;
            return (
              <button
                key={p.id}
                ref={(node) => {
                  tabsRef.current[index] = node;
                }}
                type="button"
                role="tab"
                id={`${id}-tab-${index}`}
                aria-selected={index === chosen}
                aria-controls={panelId}
                tabIndex={index === chosen ? 0 : -1}
                onClick={() => choose(index)}
                onFocus={(event) => {
                  // Keyboard focus chooses; a pointer press is handled by the click that follows it.
                  if (event.currentTarget.matches(":focus-visible")) choose(index);
                }}
                onKeyDown={(event) => onKeyDown(event, index)}
                onPointerEnter={(event) => hoverRow(event, p.id)}
                onPointerLeave={() => window.clearTimeout(previewTimer.current)}
                className={cn(
                  "border-border focus-visible:ring-ring flex min-w-14 flex-[1_0_0] cursor-pointer flex-col items-center gap-1.5 px-1 py-3 text-center transition-colors focus-visible:ring-2 focus-visible:outline-hidden focus-visible:ring-inset",
                  "@2xl/team:min-h-24 @2xl/team:flex-row @2xl/team:gap-4 @2xl/team:border-b @2xl/team:px-5 @2xl/team:text-left @2xl/team:last:border-b-0",
                  on ? "bg-background" : "hover:bg-background/60",
                )}
              >
                <span
                  aria-hidden="true"
                  className="relative grid size-11 shrink-0 place-items-center overflow-hidden text-sm font-medium text-[#17191c] @2xl/team:size-14"
                  style={{ background: "color-mix(in srgb, var(--rail-accent) 20%, white)" }}
                >
                  {firstName(p.name).charAt(0)}
                  {p.src ? <span className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${JSON.stringify(p.src)})` }} /> : null}
                </span>
                <span className="min-w-0 max-w-full @2xl/team:flex-1">
                  <span aria-hidden="true" className="block truncate text-xs @2xl/team:hidden">
                    {firstName(p.name)}
                  </span>
                  <span className="sr-only @2xl/team:not-sr-only @2xl/team:block @2xl/team:text-[15px] @2xl/team:leading-5">{p.name}</span>
                  <span className="text-muted-foreground sr-only @2xl/team:not-sr-only @2xl/team:mt-0.5 @2xl/team:block @2xl/team:text-xs">{p.role}</span>
                </span>
                <span
                  aria-hidden="true"
                  className={cn("hidden size-8 shrink-0 place-items-center transition-colors @2xl/team:grid", on ? "bg-(--rail-accent) text-white" : "bg-background text-foreground")}
                >
                  <ArrowRight className="size-3.5" />
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative order-first grid @2xl/team:order-none">
          {fringe ? (
            <CombFringeEdge height={56} seed={17} className={panelClass}>
              {stage}
            </CombFringeEdge>
          ) : (
            <div className={cn("relative overflow-hidden", panelClass)}>{stage}</div>
          )}
          {autoplay && count > 1 ? (
            <button
              type="button"
              onClick={() => setStopped(playing)}
              aria-label={playing ? "Pause the team rotation" : "Play the team rotation"}
              className="absolute top-3 right-3 grid size-11 cursor-pointer place-items-center bg-white text-[#17191c] focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-(--rail-accent) focus-visible:outline-hidden"
            >
              {playing ? <Pause aria-hidden="true" className="size-4" /> : <Play aria-hidden="true" className="size-4" />}
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
}
