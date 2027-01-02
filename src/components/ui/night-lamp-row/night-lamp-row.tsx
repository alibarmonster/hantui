"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { observeTheme } from "@/lib/color";
import { createDotGrid, type DotGrid } from "@/lib/dot-grid";
import { runCanvasLoop, type CanvasLoop } from "@/lib/glyph/canvas-loop";
import { composeScene, CORD_X, CORD_Y, DESIGN_HEIGHT, DESIGN_WIDTH, HEADROOM, type LampDesk, type LampProp, type LampState } from "@/lib/night-lamps/scene";
import { createRandom } from "@/lib/random";
import { cn } from "@/lib/utils";

export type { LampProp, LampState } from "@/lib/night-lamps/scene";

export interface LampAgent {
  /** Stable key, passed to `onToggle`. */
  id: string;
  /** Short name shown under the lamp. */
  name: string;
  /** One line about what the agent is doing. */
  status: string;
  /** "working", "waiting", "done", "off" or "error". It decides the light and the motion. */
  state: LampState;
  /** The work that lies on the desk. */
  prop: LampProp;
  /** What it did, oldest first. The last three show while the lamp is hovered or focused. */
  steps?: string[];
}

export interface NightLampYou {
  /** Name of your own desk. */
  label: string;
  /** One line under it. */
  note: string;
}

/** The warm tones of the row. Any CSS color works, theme variables too. */
export interface NightLampColors {
  /** The night behind everything, and the ground under the captions. */
  ground: string;
  /** The faintest dots. */
  dim: string;
  /** Shadows and the body of the light cones. */
  shade: string;
  /** Lit metal in half shadow. */
  mid: string;
  /** The main orange. */
  bright: string;
  /** Highlights, and the status lines. */
  glow: string;
  /** Bulbs, paper, the name plate and the headline. */
  cream: string;
  /** The body of a red light. */
  alertDim: string;
  /** The red of a lamp that stopped on an error. */
  alert: string;
  /** Top of the dawn, where it meets the night. */
  dawnLow: string;
  /** Middle of the dawn. */
  dawnMid: string;
  /** The dawn along the desks. */
  dawnHigh: string;
}

export interface NightLampRowProps {
  /** One desk per agent, left to right. Your desk is placed in the middle. */
  agents?: LampAgent[];
  /** Your own desk: its name plate lamp stays dark until morning. */
  you?: NightLampYou;
  /** 0 is night, 1 is morning: the sky warms, the lamps go off one by one and yours goes on. @default 0 */
  dawn?: number;
  /** Called when a cord is pulled, with the agent's id and whether its lamp is now on. */
  onToggle?: (id: string, on: boolean) => void;
  /** Headline above the row. Split lines with "\n"; the last one breaks up into dots. Empty hides it. */
  title?: string;
  /** Tones to change; the rest keep their defaults. */
  colors?: Partial<NightLampColors>;
  /** Space from one dot to the next in CSS px. Narrow desks use one px less. @default 4 */
  cell?: number;
  /** Additional classes for the outer box. */
  className?: string;
}

const AGENTS: LampAgent[] = [
  { id: "post", name: "Post", status: "Sorting the late mail", state: "working", prop: "letter", steps: ["Read the new messages", "Filed the receipts", "Drafting two replies"] },
  { id: "tills", name: "Tills", status: "Needs a yes from you", state: "waiting", prop: "coins", steps: ["Counted both registers", "Matched the card slips", "Asked about a float"] },
  { id: "books", name: "Books", status: "March is closed out", state: "done", prop: "sheet", steps: ["Pulled the supplier bills", "Checked every total", "Wrote the summary"] },
  { id: "rota", name: "Rota", status: "Moving next week around", state: "working", prop: "calendar", steps: ["Read the swap requests", "Found cover for Friday", "Updating the rota"] },
];

const COLORS: NightLampColors = {
  ground: "#0c0704",
  dim: "#2c1108",
  shade: "#621f0a",
  mid: "#a8390c",
  bright: "#f4661b",
  glow: "#ffa844",
  cream: "#fff0d0",
  alertDim: "#6d1016",
  alert: "#f04a45",
  dawnLow: "#2b1428",
  dawnMid: "#6b2d42",
  dawnHigh: "#b4604a",
};

const WORD: Record<LampState, string> = { working: "Working", waiting: "Waiting", done: "Done", off: "Off", error: "Stopped" };

const FRAME = 1 / 15;
/** Seconds before the first lamp comes on, and between neighbors. */
const BOOT_DELAY = 0.2;
const BOOT_STEP = 0.22;
const SWING = 1.5;
const PULL = 0.42;
const YOU = "\u0000you";
/** An error blinks twice: on, out, on, out, then low and red. */
const FLICKER: readonly (readonly [until: number, level: number])[] = [[0.18, 0.9], [0.34, 0], [0.56, 0.9], [0.72, 0]];
const STARS = (() => {
  const random = createRandom("night-lamp-title");
  return Array.from({ length: 18 }, (_, i) => {
    // Stars keep to the sides, so that none sits in the headline.
    const edge = random.range(1, 17);
    return { left: Math.round((i % 2 ? 100 - edge : edge) * 100) / 100, top: Math.round(random.range(6, 92) * 100) / 100, faint: random.chance(0.5) };
  });
})();

interface DeskView {
  id: string;
  kind: "agent" | "you";
  prop: LampProp;
  state: LampState;
}

interface Settings {
  desks: readonly DeskView[];
  active: string | null;
  dawn: number;
  colors: NightLampColors;
  cell: number;
}

interface Motion {
  state: LampState;
  /** Clock time at which this state began to show. */
  since: number;
  level: number;
  spread: number;
  dim: number;
  swungAt: number;
  pulledAt: number;
}

interface Controller {
  update(next: Settings): void;
  pull(id: string): void;
}

const inks = (c: NightLampColors) => [c.dim, c.shade, c.mid, c.bright, c.glow, c.cream, c.alertDim, c.alert, c.dawnLow, c.dawnMid, c.dawnHigh];

const approach = (from: number, to: number, dt: number) => {
  const next = from + (to - from) * (1 - Math.exp(-11 * dt));
  return Math.abs(next - to) < 0.01 ? to : next;
};

export function NightLampRow({
  agents = AGENTS,
  you = { label: "Your desk", note: "Dark until 8:30" },
  dawn = 0,
  onToggle,
  title = "Lights on.\nShoes off.",
  colors,
  cell = 4,
  className,
}: NightLampRowProps) {
  const tones = { ...COLORS, ...colors };
  const morning = Math.min(1, Math.max(0, dawn || 0));
  const pitch = cell >= 2 ? cell : 4;

  // A pulled cord holds until the agent's own state changes.
  const [held, setHeld] = useState<Record<string, { from: LampState; on: boolean }>>({});
  const stale = Object.keys(held).filter((id) => agents.find((a) => a.id === id)?.state !== held[id].from);
  if (stale.length) setHeld(Object.fromEntries(Object.entries(held).filter(([id]) => !stale.includes(id))));

  const [hovered, setHovered] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [tapped, setTapped] = useState<string | null>(null);
  const wanted = focused ?? hovered ?? tapped;
  const active = agents.some((a) => a.id === wanted) ? wanted : null;

  const rows = agents.map((agent, index) => {
    const hold = held[agent.id]?.from === agent.state ? held[agent.id] : undefined;
    // The lamps go out in turn as the morning comes.
    const until = 0.2 + 0.6 * (agents.length > 1 ? index / (agents.length - 1) : 0.5);
    const state: LampState = hold ? (hold.on ? (agent.state === "off" ? "working" : agent.state) : "off") : morning >= until ? "off" : agent.state;
    return { agent, state, word: hold && !hold.on ? "Paused" : WORD[state] };
  });
  const middle = Math.floor(rows.length / 2);
  const yourState: LampState = morning >= 0.85 ? "done" : "off";
  const desks: DeskView[] = rows.map((row) => ({ id: row.agent.id, kind: "agent", prop: row.agent.prop, state: row.state }));
  desks.splice(middle, 0, { id: YOU, kind: "you", prop: "letter", state: yourState });
  const columns: ((typeof rows)[number] | null)[] = [...rows.slice(0, middle), null, ...rows.slice(middle)];

  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLParagraphElement>(null);
  const spokenRef = useRef<Map<string, string> | null>(null);
  const settingsRef = useRef<Settings | null>(null);
  const controllerRef = useRef<Controller | null>(null);

  // Declared before the canvas effect, so that a new canvas starts from the current props.
  useEffect(() => {
    const next: Settings = { desks, active, dawn: morning, colors: tones, cell: pitch };
    settingsRef.current = next;
    controllerRef.current?.update(next);
  });

  // One announcement for each change of state, however the change came about.
  const signature = JSON.stringify(rows.map((row) => [row.agent.id, row.agent.name, row.word]));
  useEffect(() => {
    const now = JSON.parse(signature) as [string, string, string][];
    const before = spokenRef.current;
    spokenRef.current = new Map(now.map(([id, , word]) => [id, word]));
    if (!before || !liveRef.current) return;
    const changed = now.filter(([id, , word]) => before.has(id) && before.get(id) !== word);
    if (changed.length) liveRef.current.textContent = changed.map(([, name, word]) => `${name}: ${word}.`).join(" ");
  }, [signature]);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    const first = settingsRef.current;
    if (!host || !canvas || !first) return;
    let s: Settings = first;
    let grid: DotGrid | null = null;
    let buffer = new Uint8Array(0);
    let box = { width: 0, height: 0, column: 0, cell: s.cell, scale: 1, left: 0 };
    let clock = 0;
    let owed = 0;
    /** Clock time the lamps started to come on, or -1 while the row has not been seen. */
    let bootedAt = -1;
    let loop: CanvasLoop | null = null;
    const motions = new Map<string, Motion>();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

    const onAt = (index: number) => bootedAt + BOOT_DELAY + index * BOOT_STEP;
    const isLit = (index: number) => bootedAt >= 0 && clock >= onAt(index);
    const motionOf = (desk: DeskView) => {
      let m = motions.get(desk.id);
      if (!m) {
        m = { state: desk.state, since: -10, level: 0, spread: 0, dim: 0, swungAt: -10, pulledAt: -10 };
        motions.set(desk.id, m);
      }
      return m;
    };

    const flickering = (desk: DeskView, m: Motion, index: number) => desk.state === "error" && clock - Math.max(m.since, onAt(index)) < FLICKER[FLICKER.length - 1][0];

    const goal = (desk: DeskView, m: Motion, index: number) => {
      if (desk.state === "off") return 0;
      if (desk.state === "working") return 1;
      if (desk.state === "done") return 0.85;
      if (desk.state === "waiting") return 0.55 + 0.14 * Math.sin((clock * Math.PI * 2) / 2.8);
      const age = clock - Math.max(m.since, onAt(index));
      return FLICKER.find(([until]) => age < until)?.[1] ?? 0.5;
    };

    const restless = () =>
      bootedAt < 0 ||
      s.desks.some((desk, index) => {
        const m = motionOf(desk);
        if (!isLit(index) || m.state !== desk.state) return true;
        if (desk.kind === "agent" && (desk.state === "working" || desk.state === "waiting" || flickering(desk, m, index))) return true;
        const looked = s.active === desk.id;
        return m.level !== goal(desk, m, index) || m.spread !== (looked ? 1 : 0) || m.dim !== (s.active && !looked ? 1 : 0) || clock - m.swungAt < SWING || clock - m.pulledAt < PULL;
      });

    const compose = (dt: number, still: boolean) => {
      if (!grid) return;
      const scene: LampDesk[] = s.desks.map((desk, index) => {
        const m = motionOf(desk);
        if (m.state !== desk.state) {
          // Coming on or going out gives the head a nudge.
          if ((m.state === "off") !== (desk.state === "off") && isLit(index)) m.swungAt = clock;
          m.state = desk.state;
          m.since = clock;
        }
        const looked = s.active === desk.id;
        const lit = still || isLit(index);
        if (!still && lit && m.level === 0 && desk.state !== "off" && clock - onAt(index) < FRAME * 2) m.swungAt = clock;
        if (still) {
          m.level = desk.state === "error" ? 0.5 : desk.state === "waiting" ? 0.55 : goal(desk, m, index);
          m.spread = looked ? 1 : 0;
          m.dim = s.active && !looked ? 1 : 0;
        } else {
          const target = lit ? goal(desk, m, index) : 0;
          // A failing bulb cuts straight out; everything else fades.
          m.level = flickering(desk, m, index) && lit ? target : approach(m.level, target, dt);
          m.spread = approach(m.spread, looked ? 1 : 0, dt);
          m.dim = approach(m.dim, s.active && !looked ? 1 : 0, dt);
        }
        const swung = clock - m.swungAt;
        const pulled = clock - m.pulledAt;
        return {
          kind: desk.kind,
          prop: desk.prop,
          state: desk.state,
          center: ((index + 0.5) * box.column - box.left) / box.cell,
          level: m.level,
          red: desk.state === "error" && (still || clock - Math.max(m.since, onAt(index)) >= FLICKER[FLICKER.length - 1][0]),
          spread: m.spread,
          dim: m.dim,
          time: clock + index * 0.7,
          swing: !still && swung < SWING ? 2.4 * Math.sin(swung * 9) * Math.exp(-swung * 3) : 0,
          pull: !still && pulled < PULL ? (pulled < 0.12 ? pulled / 0.12 : 1 - (pulled - 0.12) / (PULL - 0.12)) : 0,
          moving: !still,
        };
      });
      composeScene(buffer, { cols: grid.cols, rows: grid.rows, scale: box.scale, desks: scene, dawn: s.dawn });
      grid.color.set(buffer);
    };

    const layout = () => {
      const { width, height } = box;
      if (!width || !height) return;
      const column = width / Math.max(1, s.desks.length);
      // Smaller dots keep the drawings readable when the desks are close together.
      const size = column < 190 ? Math.max(2, s.cell - 1) : s.cell;
      const cols = Math.max(1, Math.floor(width / size));
      const lines = Math.max(1, Math.floor(height / size));
      const left = Math.floor((width - cols * size) / 2);
      box = { ...box, column, cell: size, left, scale: Math.min(column / DESIGN_WIDTH, height / (DESIGN_HEIGHT + HEADROOM)) / size };
      if (!grid || grid.cols !== cols || grid.rows !== lines) {
        grid = createDotGrid(canvas, { cols, rows: lines, cell: size, colors: inks(s.colors), mark: "square", dot: 0.75 });
        buffer = new Uint8Array(cols * lines);
      }
      grid.place({ cell: size, x: left, y: height - lines * size });
    };

    loop = runCanvasLoop({
      host,
      canvas,
      rootMargin: "0px",
      isPaused: () => !restless(),
      resize: ({ width, height }) => {
        box = { ...box, width, height };
        layout();
      },
      render: ({ dt, still, dpr }) => {
        if (dt > 0) {
          if (bootedAt < 0) bootedAt = clock;
          owed += dt;
          // The picture steps at 15 frames a second, like the dots it is made of.
          if (owed < FRAME) return;
          clock += owed;
          compose(owed, false);
          owed = 0;
        } else {
          compose(0, still);
        }
        grid?.draw({ dpr });
      },
    });

    const stopTheme = observeTheme(() => {
      grid?.refresh();
      loop?.redraw();
    });

    controllerRef.current = {
      update(next) {
        const resized = next.desks.length !== s.desks.length || next.cell !== s.cell;
        s = next;
        grid?.setColors(inks(s.colors));
        if (resized) layout();
        if (reduced.matches) {
          loop?.redraw();
          return;
        }
        loop?.wake();
        loop?.redraw();
      },
      pull(id) {
        const m = motions.get(id);
        if (m) m.pulledAt = clock;
      },
    };

    return () => {
      controllerRef.current = null;
      stopTheme();
      loop?.dispose();
    };
  }, []);

  const toggle = (agent: LampAgent, on: boolean) => {
    setHeld((now) => ({ ...now, [agent.id]: { from: agent.state, on } }));
    controllerRef.current?.pull(agent.id);
    onToggle?.(agent.id, on);
  };

  const escape = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !active) return;
    setFocused(null);
    setHovered(null);
    setTapped(null);
  };

  const lines = title.split("\n").filter((line) => line.trim() !== "");

  const vars = {
    "--nl-n": columns.length,
    "--nl-ground": tones.ground,
    "--nl-cream": tones.cream,
    "--nl-glow": tones.glow,
    "--nl-bright": tones.bright,
    "--nl-alert": tones.alert,
    "--nl-dim": tones.dim,
    "--nl-x": CORD_X - DESIGN_WIDTH / 2,
    "--nl-y": DESIGN_HEIGHT - CORD_Y,
    "--nl-span": DESIGN_HEIGHT + HEADROOM,
  } as CSSProperties;

  return (
    <div className={cn("w-full overflow-hidden rounded-xl bg-(--nl-ground) text-(--nl-cream) [container-type:inline-size]", className)} style={vars} onKeyDown={escape}>
      {lines.length > 0 && (
        <div className="relative px-5 pt-10 pb-3 text-center @[640px]:pt-14">
          <div aria-hidden className="pointer-events-none absolute inset-0" style={{ opacity: 1 - morning }}>
            {STARS.map((star, i) => (
              <span key={i} className={cn("absolute size-[3px] bg-(--nl-cream)", star.faint && "opacity-45")} style={{ left: `${star.left}%`, top: `${star.top}%` }} />
            ))}
          </div>
          <h2 className="relative text-[clamp(2.25rem,8.4cqw,4.75rem)] leading-[1.04] font-bold tracking-[-0.035em] text-balance">
            {lines.map((line, i) =>
              i < lines.length - 1 ? (
                <span key={i} className="block">
                  {line}{" "}
                </span>
              ) : (
                <span key={i} className="block">
                  {/* Solid at the start, falling apart into dots toward the end. The text stays text. */}
                  <span className="inline-block px-[0.04em] pb-[0.08em] text-(--nl-bright) [mask-composite:add] [mask-image:linear-gradient(90deg,#000_30%,transparent_84%),radial-gradient(circle_closest-side,#000_76%,transparent_100%)] [mask-size:100%_100%,max(4px,0.075em)_max(4px,0.075em)]">
                    {line}
                  </span>
                </span>
              ),
            )}
          </h2>
        </div>
      )}

      {/* On a narrow screen: which of the other lamps are lit. */}
      <div aria-hidden className={cn("flex justify-center gap-2 pb-2 @[640px]:hidden", !lines.length && "pt-4")}>
        {desks.map((desk) => (
          <span key={desk.id} className={cn("size-2 border border-(--nl-glow)", desk.state !== "off" && "bg-(--nl-glow)")} />
        ))}
      </div>

      <div className="snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [--nl-h:20rem] [scrollbar-width:none] @[960px]:[--nl-h:22.5rem] [&::-webkit-scrollbar]:hidden">
        <div className="relative w-[max(100%,calc(var(--nl-n)*62.5cqw))] @[640px]:w-[max(100%,calc(var(--nl-n)*7.5rem))]">
          <div ref={hostRef} className="pointer-events-none absolute inset-x-0 top-0 h-(--nl-h)">
            <canvas ref={canvasRef} aria-hidden className="absolute inset-0 size-full" />
          </div>
          <ul aria-label="Desks" className="relative grid grid-cols-[repeat(var(--nl-n),minmax(0,1fr))]">
            {columns.map((row) => {
              if (!row) {
                return (
                  <li key={YOU} className="snap-start px-1.5 pt-(--nl-h) pb-4 text-center font-mono">
                    <p className="pt-3 text-[0.8125rem] font-semibold text-(--nl-glow)">{you.label}</p>
                    <p className="mt-0.5 text-xs leading-snug opacity-75">{you.note}</p>
                  </li>
                );
              }
              const { agent, state, word } = row;
              const on = state !== "off";
              const looked = active === agent.id;
              return (
                <li
                  key={agent.id}
                  className="relative snap-start px-1.5 pt-(--nl-h) pb-4 text-center font-mono [container-type:inline-size]"
                  onPointerEnter={(event) => event.pointerType === "mouse" && setHovered(agent.id)}
                  onPointerLeave={(event) => event.pointerType === "mouse" && setHovered(null)}
                  onPointerUp={(event) => event.pointerType !== "mouse" && setTapped((now) => (now === agent.id ? null : agent.id))}
                >
                  <button
                    type="button"
                    aria-pressed={on}
                    aria-label={`${agent.name} lamp`}
                    // The same measure the canvas draws with: one design unit of this desk.
                    className="absolute top-[calc(var(--nl-h)_-_var(--nl-y)*var(--nl-u)_-_1.375rem)] left-[calc(50%_+_var(--nl-x)*var(--nl-u)_-_1.375rem)] size-11 [--nl-u:min(calc((100cqw_+_0.75rem)/56),calc(var(--nl-h)/var(--nl-span)))] cursor-pointer touch-manipulation rounded-full focus-visible:ring-2 focus-visible:ring-(--nl-cream)"
                    onClick={() => toggle(agent, !on)}
                    onPointerUp={(event) => event.stopPropagation()}
                    onFocus={(event) => event.currentTarget.matches(":focus-visible") && setFocused(agent.id)}
                    onBlur={() => setFocused(null)}
                  />
                  <p className="pt-3 text-[0.8125rem] font-semibold break-words">{agent.name}</p>
                  <p className="mt-0.5 text-xs leading-snug break-words text-(--nl-glow)">{agent.status}</p>
                  <p className={cn("mt-1.5 inline-flex items-center gap-1.5 text-[0.6875rem] tracking-[0.12em] uppercase", state === "error" ? "text-(--nl-alert)" : "text-(--nl-cream)/70")}>
                    <span aria-hidden className={cn("size-1.5", state === "off" ? "border border-current" : state === "error" ? "bg-(--nl-alert)" : "bg-(--nl-bright)")} />
                    <span className="sr-only">State: </span>
                    {word}
                  </p>
                  {agent.steps && agent.steps.length > 0 && (
                    // Always in the flow, so that showing it moves nothing.
                    <ol
                      aria-label={`Last steps of ${agent.name}`}
                      className={cn(
                        "mx-auto mt-2 max-w-56 rounded-md bg-(--nl-cream) px-2.5 py-2 text-left text-[0.6875rem] leading-[1.45] text-(--nl-ground) transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none",
                        looked ? "opacity-100" : "pointer-events-none -translate-y-1 opacity-0",
                      )}
                    >
                      {agent.steps.slice(-3).map((step, i) => (
                        <li key={i} className="flex gap-1.5">
                          <span aria-hidden className="mt-[0.45em] size-1 shrink-0 bg-current" />
                          <span className="min-w-0 break-words">{step}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <p ref={liveRef} role="status" className="sr-only" />
    </div>
  );
}
