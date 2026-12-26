"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";
import { subscribeBoil } from "@/lib/torn-paper";
import { AGENT_PALETTE, handDrawing, helperDrawing, houndDrawing, scrapDrawing, type HelperPose, type HoundPose } from "@/lib/paper-cast/agent-run";
import type { PaperDrawing, PaperRole } from "@/lib/paper-cast/shapes";

/** Where the agent is: asking for a yes, answered, at work, halted or finished. */
export type CutoutAgentState = "asking" | "approved" | "denied" | "running" | "paused" | "done";

/** What the agent wants to do. */
export interface CutoutAgentRequest {
  /** One line that says what the agent wants, e.g. "Send 3 invoices to Halvane?". */
  title: string;
  /** A second, quieter line: amounts, limits or where the data goes. */
  detail?: string;
}

/** Colors of the card and its paper cast. Anything left out keeps the default. */
export interface CutoutAgentPalette {
  /** Card ground per state. Keep `paper` at 4.5:1 or better against each one. */
  ground?: Partial<Record<CutoutAgentState, string>>;
  /** The hound, pupils and the text of the light button. */
  ink?: string;
  /** Text, the glove, speed lines and the light button. */
  paper?: string;
  /** The helper, the eye and trim on the glove and collar. */
  accent?: string;
  /** The sun behind the hound and the cheer marks. */
  sun?: string;
  /** The helper's bead of sweat. */
  sky?: string;
  /** Tongues. */
  rose?: string;
  /** Far limbs and creases of each cast member. */
  shade?: { hand?: string; helper?: string; hound?: string };
}

export interface CutoutAgentRunProps {
  /** Controlled state. Use with `onStateChange`. */
  state?: CutoutAgentState;
  /** Starting state when uncontrolled. @default "asking" */
  defaultState?: CutoutAgentState;
  /** Called when a button, a hold on the picture or the end of the approval scene asks for another state. */
  onStateChange?: (state: CutoutAgentState) => void;
  /** What the agent wants to do. @default { title: "Send 3 invoices to Halvane?", detail: "Sample data · $4,280.00 in total" } */
  request?: CutoutAgentRequest;
  /** Called when Approve is pressed. */
  onApprove?: () => void;
  /** Called when Deny is pressed. */
  onDeny?: () => void;
  /** Called when the run is paused, by the button or by holding the picture. */
  onPause?: () => void;
  /** Called when the run resumes, by the button or by letting go of the picture. */
  onResume?: () => void;
  /** The brand line at the top of the card. @default "Quorvex" */
  brand?: ReactNode;
  /** Replaces some or all of the card and cast colors. */
  palette?: CutoutAgentPalette;
  /** Classes for the card. */
  className?: string;
}

/* ───────────────────────── colors and copy ───────────────────────── */

type Colors = Required<Omit<CutoutAgentPalette, "ground" | "shade">> & {
  ground: Record<CutoutAgentState, string>;
  shade: { hand: string; helper: string; hound: string };
};

/** A deeper orange than the artwork sheet, so cream text stays readable on it. */
const RUN_GROUND = "#a8491b";

function colorsOf(palette: CutoutAgentPalette | undefined): Colors {
  return {
    ...AGENT_PALETTE,
    ...palette,
    ground: { ...AGENT_PALETTE.ground, running: RUN_GROUND, paused: RUN_GROUND, ...palette?.ground },
    shade: { ...AGENT_PALETTE.shade, ...palette?.shade },
  };
}

const STATUS: Record<CutoutAgentState, [string, string]> = {
  asking: ["Your agent is asking.", "You decide."],
  approved: ["You said yes.", "Starting now."],
  denied: ["You said no.", "Nothing will run."],
  running: ["Your agent is running.", "Stop it any time."],
  paused: ["Your agent is paused.", "It waits for you."],
  done: ["Your agent is done.", "The run is over."],
};

const DEFAULT_REQUEST: CutoutAgentRequest = { title: "Send 3 invoices to Halvane?", detail: "Sample data · $4,280.00 in total" };

/** "Send 3 invoices?" becomes "send 3 invoices", to finish a button name. */
function actionOf(title: string) {
  const text = title.trim().replace(/[?.!]+$/, "");
  return /^[A-Z][a-z\s]/.test(text) ? text[0].toLowerCase() + text.slice(1) : text;
}

/* ───────────────────────── the scene ───────────────────────── */

/** Back to front. */
const SLOTS = ["sun", "hound", "speed", "dust", "hand", "eye", "bits", "helper"] as const;
type Slot = (typeof SLOTS)[number];

interface Placed {
  drawing: PaperDrawing;
  x: number;
  y: number;
}
type Frame = Partial<Record<Slot, Placed>>;

const cache = new Map<string, PaperDrawing>();

/** Drawings are pure, so each is torn once and kept. */
function cut(key: string, make: () => PaperDrawing) {
  let drawing = cache.get(key);
  if (!drawing) {
    drawing = make();
    cache.set(key, drawing);
  }
  return drawing;
}

type HandName = Parameters<typeof handDrawing>[0];
type ScrapName = Parameters<typeof scrapDrawing>[0];

const hand = (pose: HandName): Placed => ({ drawing: cut(`hand:${pose}`, () => handDrawing(pose)), x: 120, y: 0 });
const helper = (pose: HelperPose, x: number, dy = 0): Placed => ({ drawing: cut(`helper:${pose}`, () => helperDrawing(pose)), x, y: 123 + dy });
const hound = (pose: HoundPose): Placed => ({ drawing: cut(`hound:${pose}`, () => houndDrawing(pose)), x: 20, y: 26 });
const scrap = (pose: ScrapName): Placed => ({ drawing: cut(`scrap:${pose}`, () => scrapDrawing(pose)), x: 20, y: 26 });

const openHand = (eye: "eye-open" | "eye-blink" | "eye-down", bits = true): Frame => ({
  hand: hand("open"),
  eye: hand(eye),
  bits: bits ? hand("bits") : undefined,
});

const WALK = ["walk-1", "walk-2", "walk-3", "walk-4"] as const;
const GALLOP = ["gallop-1", "gallop-2", "gallop-3", "gallop-4", "gallop-5", "gallop-6"] as const;
const SPEED = ["speed-1", "speed-2", "speed-3"] as const;
/** Where the helper stands to plead. */
const PLEAD_X = 24;

/** A tick late enough for every entrance to be over. */
const SETTLED = 80;

/**
 * What the scene shows `t` frames after `state` began. `from` is the state before, which picks the
 * in-between drawing. Each big pose gets one smeared frame; nothing is tweened.
 */
function frameAt(state: CutoutAgentState, from: CutoutAgentState, t: number): Frame {
  if (state === "asking") {
    // Coming back from an answer, the glove opens through its smear.
    if (t === 0 && (from === "approved" || from === "denied")) return { hand: hand("opening-smear") };
    if (t < 8) return openHand("eye-open");
    if (t < 24) return { ...openHand("eye-open"), helper: helper(WALK[(t - 8) % 4], -96 + (t - 8) * 8) };
    const eye = t < 30 ? "eye-open" : t < 32 || t % 28 < 2 ? "eye-blink" : "eye-down";
    return { ...openHand(eye), helper: t === 24 ? helper("walk-smear", PLEAD_X) : helper("plead", PLEAD_X) };
  }
  if (state === "approved") {
    if (t === 0) return { hand: hand("folding"), helper: helper("plead", PLEAD_X) };
    if (t < 11) {
      const hop = [-14, -20, -12, 0][(t - 2) % 4] ?? 0;
      return { hand: hand("thumbs-up"), helper: t === 1 ? helper("jump-smear", PLEAD_X, -8) : helper("jump", PLEAD_X, hop) };
    }
    if (t === 11) return { hand: hand("opening-smear"), helper: helper("walk-smear", PLEAD_X) };
    const x = 222 + (t - 12) * 14;
    return { ...openHand(t < 16 ? "eye-blink" : "eye-open", false), helper: x < 362 ? helper(WALK[t % 4], x) : undefined };
  }
  if (state === "denied") {
    if (t === 0) return { hand: hand("opening-smear"), helper: helper("sit-smear", PLEAD_X) };
    return { hand: hand("stop"), helper: helper("sit", PLEAD_X) };
  }

  const sun = scrap("sun");
  if (state === "running") {
    if (t === 0) return { sun, hound: hound("gallop-smear"), speed: scrap("speed-2"), dust: scrap("dust-2") };
    const step = (t - 1) % 6;
    const dust = step === 1 || step === 4 ? scrap("dust-1") : step === 5 ? scrap("dust-2") : undefined;
    return { sun, hound: hound(GALLOP[step]), speed: scrap(SPEED[t % 3]), dust };
  }
  if (state === "paused") {
    if (t === 0) return { sun, hound: hound("rear-smear"), dust: scrap("dust-1") };
    if (t < 8) return { sun, hound: hound("rear"), dust: scrap(t < 3 ? "dust-1" : t < 5 ? "dust-2" : "dust-3") };
    if (t === 8) return { sun, hound: hound("drop-smear"), dust: scrap("dust-2") };
    // Stands, then scrapes the ground twice.
    const beat = (t - 9) % 24;
    const pawing = (beat >= 10 && beat < 13) || (beat >= 16 && beat < 19);
    return { sun, hound: hound(pawing ? "paw" : "stand"), dust: pawing ? scrap("scuff") : undefined };
  }
  if (t === 0 && (from === "running" || from === "paused")) return { sun, hound: hound("drop-smear"), dust: scrap("dust-1") };
  return { sun, hound: hound("stand") };
}

/** The one frame that stands for a state when motion is not welcome. */
function stillFrame(state: CutoutAgentState): Frame {
  if (state === "asking") return { ...openHand("eye-down"), helper: helper("plead", PLEAD_X) };
  if (state === "approved") return { hand: hand("thumbs-up"), helper: helper("jump", PLEAD_X) };
  if (state === "denied") return { hand: hand("stop"), helper: helper("sit", PLEAD_X) };
  if (state === "running") return { sun: scrap("sun"), hound: hound("gallop-1"), speed: scrap("speed-1") };
  return { sun: scrap("sun"), hound: hound("stand") };
}

function fillOf(role: PaperRole, slot: Slot, colors: Colors) {
  if (role !== "shade") return colors[role];
  return slot === "helper" ? colors.shade.helper : slot === "hound" ? colors.shade.hound : colors.shade.hand;
}

const SVG_NS = "http://www.w3.org/2000/svg";

/** Writes a frame into the slot groups, adding paths when a drawing needs more than are there. */
function paint(svg: SVGSVGElement, frame: Frame, variant: number, colors: Colors) {
  const set = (node: Element, name: string, value: string) => {
    if (node.getAttribute(name) !== value) node.setAttribute(name, value);
  };
  for (const slot of SLOTS) {
    const group = svg.querySelector(`[data-slot="${slot}"]`);
    if (!group) continue;
    const placed = frame[slot];
    set(group, "display", placed ? "inline" : "none");
    if (!placed) continue;
    set(group, "transform", `translate(${placed.x} ${placed.y})`);
    const { layers } = placed.drawing;
    while (group.childElementCount < layers.length) group.appendChild(document.createElementNS(SVG_NS, "path"));
    Array.from(group.children).forEach((node, i) => {
      const layer = layers[i];
      set(node, "display", layer ? "inline" : "none");
      if (!layer) return;
      set(node, "d", layer.d[variant]);
      set(node, "fill", fillOf(layer.role, slot, colors));
    });
  }
}

interface SceneProps {
  state: CutoutAgentState;
  colors: Colors;
}

function Scene({ state, colors }: SceneProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  // The server picture and the first client frame. Later frames are written straight to the DOM.
  const [first] = useState(() => {
    const t = state === "asking" ? 0 : SETTLED;
    return { state, t, colors, frame: state === "asking" ? frameAt(state, state, t) : stillFrame(state) };
  });
  const story = useRef({ state: first.state, from: first.state, t: first.t });
  const colorsRef = useRef(colors);

  useEffect(() => {
    colorsRef.current = colors;
  });

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    if (story.current.state !== state) story.current = { state, from: story.current.state, t: 0 };
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let leave: (() => void) | undefined;
    let visible = false;
    const draw = (variant: number) => {
      const { from, t } = story.current;
      paint(svg, reduced.matches ? stillFrame(state) : frameAt(state, from, t), variant, colorsRef.current);
    };
    const sync = () => {
      const run = visible && !reduced.matches;
      if (run && !leave) {
        leave = subscribeBoil((tick) => {
          story.current.t++;
          draw(tick % 3);
        });
      } else if (!run && leave) {
        leave();
        leave = undefined;
      }
    };
    const onMotion = () => {
      draw(0);
      sync();
    };
    draw(0);
    const observer = new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1]?.isIntersecting ?? false;
      sync();
    });
    observer.observe(svg);
    reduced.addEventListener("change", onMotion);
    return () => {
      leave?.();
      observer.disconnect();
      reduced.removeEventListener("change", onMotion);
    };
  }, [state]);

  // A new palette repaints the frame on show.
  const paletteKey = JSON.stringify(colors);
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const { state: shown, from, t } = story.current;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    paint(svg, still ? stillFrame(shown) : frameAt(shown, from, t), 0, colorsRef.current);
  }, [paletteKey]);

  return (
    <svg ref={svgRef} viewBox="0 0 360 248" className="block h-auto w-full" aria-hidden="true" focusable="false">
      {SLOTS.map((slot) => {
        const placed = first.frame[slot];
        return (
          <g key={slot} data-slot={slot} display={placed ? "inline" : "none"} transform={placed && `translate(${placed.x} ${placed.y})`}>
            {placed?.drawing.layers.map((layer) => <path key={layer.id} d={layer.d[0]} fill={fillOf(layer.role, slot, first.colors)} />)}
          </g>
        );
      })}
    </svg>
  );
}

/* ───────────────────────── the card ───────────────────────── */

const GRAIN = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='g'><feTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='2' seed='4' stitchTiles='stitch'/><feColorMatrix type='saturate' values='0'/></filter><rect width='160' height='160' filter='url(#g)' opacity='.11'/></svg>",
)}")`;

const BUTTON =
  "inline-flex min-h-12 w-full cursor-pointer touch-manipulation items-center justify-center rounded-full border-2 border-(--car-paper) px-5 text-sm font-semibold transition-transform duration-100 focus-visible:ring-2 focus-visible:ring-(--car-paper) focus-visible:ring-offset-2 focus-visible:ring-offset-(--car-ground) active:scale-[0.96] motion-reduce:transition-none motion-reduce:active:scale-100 sm:min-h-11 sm:flex-1";
const SOLID = "bg-(--car-paper) text-(--car-ink)";
const HOLLOW = "bg-transparent text-(--car-paper)";

/** How long the thumbs-up scene plays before the run starts. */
const APPROVAL_MS = 3200;
/** A finger must rest this long before it counts as a hold, so scrolling does not halt the run. */
const TOUCH_HOLD_MS = 160;

/**
 * An approval card for an AI agent, told with torn paper at eight frames a second: a gloved hand
 * hears the request out, gives a thumbs up or a flat stop, and a hound gallops while the agent
 * works. Holding the picture reins the run in until you let go.
 */
export function CutoutAgentRun({
  state: stateProp,
  defaultState = "asking",
  onStateChange,
  request = DEFAULT_REQUEST,
  onApprove,
  onDeny,
  onPause,
  onResume,
  brand = "Quorvex",
  palette,
  className,
}: CutoutAgentRunProps) {
  const [inner, setInner] = useState(defaultState);
  const state = stateProp ?? inner;
  // True while the run is paused only because the picture is being held.
  const [held, setHeld] = useState(false);
  const controlsRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const focusLost = useRef(false);
  const focusParked = useRef(false);
  const hold = useRef<{ timer?: number; pointer?: number; x: number; y: number; active: boolean }>({ x: 0, y: 0, active: false });
  const latest = useRef<{ state: CutoutAgentState; change: (next: CutoutAgentState) => void }>({ state, change: () => {} });

  const change = (next: CutoutAgentState) => {
    if (next === state) return;
    if (stateProp === undefined) setInner(next);
    onStateChange?.(next);
  };

  useEffect(() => {
    latest.current = { state, change };
  });

  // The approval scene ends by setting the agent to work.
  useEffect(() => {
    if (state !== "approved") return;
    const timer = window.setTimeout(() => latest.current.change("running"), APPROVAL_MS);
    return () => window.clearTimeout(timer);
  }, [state]);

  useEffect(() => {
    const current = hold.current;
    return () => window.clearTimeout(current.timer);
  }, []);

  /** Notes that a focused button is about to leave the page. Runs before it is removed. */
  const watchFocus = useCallback((node: HTMLButtonElement | null) => {
    if (!node) return;
    return () => {
      if (document.activeElement === node) focusLost.current = true;
    };
  }, []);

  const toggleButton = useCallback(
    (node: HTMLButtonElement | null) => {
      if (!node) return;
      toggleRef.current = node;
      const release = watchFocus(node);
      return () => {
        release?.();
        toggleRef.current = null;
      };
    },
    [watchFocus],
  );

  useLayoutEffect(() => {
    const controls = controlsRef.current;
    if (focusLost.current) {
      focusLost.current = false;
      focusParked.current = true;
      if (toggleRef.current) toggleRef.current.focus();
      else controls?.focus();
    }
    // Focus that was parked on the empty controls goes on to Pause when it appears.
    if (focusParked.current && toggleRef.current && document.activeElement === controls) toggleRef.current.focus();
    if (document.activeElement !== controls) focusParked.current = false;
  }, [state]);

  const beginHold = () => {
    if (latest.current.state !== "running") return;
    hold.current.active = true;
    setHeld(true);
    latest.current.change("paused");
    onPause?.();
  };

  const endHold = () => {
    const current = hold.current;
    window.clearTimeout(current.timer);
    current.timer = undefined;
    current.pointer = undefined;
    if (!current.active) return;
    current.active = false;
    setHeld(false);
    const now = latest.current.state;
    if (now !== "paused" && now !== "running") return;
    latest.current.change("running");
    onResume?.();
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const current = hold.current;
    if (state !== "running" || event.button !== 0 || current.pointer !== undefined) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    current.pointer = event.pointerId;
    current.x = event.clientX;
    current.y = event.clientY;
    if (event.pointerType === "touch") current.timer = window.setTimeout(beginHold, TOUCH_HOLD_MS);
    else beginHold();
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const current = hold.current;
    if (current.pointer !== event.pointerId || current.active) return;
    if (Math.hypot(event.clientX - current.x, event.clientY - current.y) > 10) endHold();
  };

  const onPointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (hold.current.pointer === event.pointerId) endHold();
  };

  const halted = state === "paused" && !held;
  const toggle = () => {
    if (hold.current.active) {
      // Pause pressed during a hold: the run stays paused after the pointer lets go.
      hold.current.active = false;
      setHeld(false);
      if (state === "running") {
        change("paused");
        onPause?.();
      }
      return;
    }
    change(halted ? "running" : "paused");
    if (halted) onResume?.();
    else onPause?.();
  };

  const colors = colorsOf(palette);
  const [line1, line2] = STATUS[state];
  const action = actionOf(request.title);
  const running = state === "running" || state === "paused";
  const style = {
    "--car-ground": colors.ground[state],
    "--car-paper": colors.paper,
    "--car-ink": colors.ink,
    backgroundColor: colors.ground[state],
    backgroundImage: GRAIN,
    color: colors.paper,
  } as CSSProperties;

  return (
    <article
      className={cn("flex w-full max-w-sm flex-col overflow-hidden rounded-2xl border border-transparent p-5 dark:border-white/15 sm:p-6", className)}
      style={style}
      data-state={state}
    >
      <div className="text-sm font-extrabold uppercase tracking-tight">{brand}</div>
      <h3 className="mt-2 text-2xl font-semibold leading-[1.15] tracking-tight">
        <span className="block">{line1}</span>
        <span className="block">{line2}</span>
      </h3>
      <p role="status" className="sr-only">
        {`${line1} ${line2} ${request.title}`}
      </p>

      <div
        aria-hidden="true"
        // Its own layer, so redrawing the scene does not repaint the card's grain.
        className={cn("my-3 will-change-transform touch-pan-y select-none [-webkit-touch-callout:none]", state === "running" && "cursor-grab", held && "cursor-grabbing")}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onLostPointerCapture={onPointerEnd}
        onContextMenu={(event) => {
          if (state === "running" || held) event.preventDefault();
        }}
      >
        <Scene state={state} colors={colors} />
      </div>

      <div className="border-t border-(--car-paper)/35 pt-3">
        <p className="text-base font-semibold leading-snug break-words">{request.title}</p>
        {request.detail ? <p className="mt-0.5 text-sm break-words">{request.detail}</p> : null}
      </div>

      <div
        ref={controlsRef}
        role="group"
        aria-label="Agent controls"
        tabIndex={-1}
        // Room for the tallest set of buttons, so the card keeps its height between states.
        className="mt-4 flex min-h-26 flex-col gap-2 rounded-3xl focus-visible:ring-2 focus-visible:ring-(--car-paper) sm:min-h-11 sm:flex-row sm:items-start"
      >
        {state === "asking" ? (
          <>
            <button
              key="approve"
              ref={watchFocus}
              type="button"
              className={cn(BUTTON, SOLID)}
              aria-label={`Approve: ${action}`}
              onClick={() => {
                onApprove?.();
                change("approved");
              }}
            >
              Approve
            </button>
            <button
              key="deny"
              ref={watchFocus}
              type="button"
              className={cn(BUTTON, HOLLOW)}
              aria-label={`Deny: ${action}`}
              onClick={() => {
                onDeny?.();
                change("denied");
              }}
            >
              Deny
            </button>
          </>
        ) : null}
        {running ? (
          <button
            key="toggle"
            ref={toggleButton}
            type="button"
            className={cn(BUTTON, halted ? SOLID : HOLLOW)}
            aria-label={`${halted ? "Resume" : "Pause"}: ${action}`}
            onClick={toggle}
          >
            {halted ? "Resume" : "Pause"}
          </button>
        ) : null}
      </div>
    </article>
  );
}
