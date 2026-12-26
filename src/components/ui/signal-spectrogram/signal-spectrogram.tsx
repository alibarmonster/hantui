"use client";

import { useEffect, useId, useRef, useState, type ComponentProps, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import { orderedDither } from "@/lib/glyph/bayer";
import { runCanvasLoop, type CanvasLoop } from "@/lib/glyph/canvas-loop";
import { hashSeed } from "@/lib/random";

/** One marked stretch of the signal. */
export interface SignalEvent {
  /** Stable identity. */
  id: string;
  /** Start in seconds of signal time. Leave out (with `end`) on a plain note that is always true. */
  start?: number;
  /** End in seconds of signal time. */
  end?: number;
  /** Lowest pitch in Hz. */
  low: number;
  /** Highest pitch in Hz. */
  high: number;
  /** Text on the label. */
  label: string;
  /** Plain words for the event list, e.g. "regular clicks". Falls back to `label`. */
  description?: string;
  /** "alert" draws a box that can be pressed; "plain" is only a label. @default "alert" */
  tone?: "alert" | "plain";
}

/** An area the reader marked by hand. */
export interface SignalSelection {
  /** Start in seconds of signal time. */
  start: number;
  /** End in seconds of signal time. */
  end: number;
  /** Lowest pitch in Hz. */
  low: number;
  /** Highest pitch in Hz. */
  high: number;
}

/** Colors of the band and its labels. */
export interface SignalSpectrogramColors {
  /** Behind the dots. */
  background: string;
  /** Quiet and middle dots. */
  dot: string;
  /** The loudest dots. */
  bright: string;
  /** Box and label of an alert. */
  accent: string;
  /** Text on the accent. */
  accentText: string;
  /** Plain labels and readouts. */
  paper: string;
  /** Text on paper. */
  paperText: string;
}

/** Where the columns come from. */
export type SignalSource =
  | "simulate"
  | {
      /** Columns of loudness 0 to 1, lowest pitch first. The data loops. */
      data: readonly (readonly number[])[];
      /** Columns per second of signal. @default 20 */
      rate?: number;
    }
  | {
      /** A microphone stream or an audio element you already hold. Nothing is requested here. */
      stream: MediaStream | HTMLMediaElement;
    };

export interface SignalSpectrogramProps extends Omit<ComponentProps<"div">, "children" | "onSelect" | "color"> {
  /** Where the columns come from. @default "simulate" */
  source?: SignalSource;
  /** Marked stretches. Simulate mode draws evenly spaced knocks inside each alert, and has two of its own by default. */
  events?: readonly SignalEvent[];
  /** Playback rate: 1 is real time. @default 1 */
  speed?: number;
  /** Rows of dots from low to high pitch; narrow screens use fewer. @default 64 */
  rows?: number;
  /** Colors of the band and labels. */
  colors?: Partial<SignalSpectrogramColors>;
  /** Dot cell size in px; narrow screens use one more. @default 6 */
  cell?: number;
  /** Pitch at the top edge in Hz. @default 8000 */
  maxFrequency?: number;
  /** Clock time of signal second zero, in seconds after midnight. @default 11400 */
  startAt?: number;
  /** Controlled pause. */
  paused?: boolean;
  /** Initial pause when uncontrolled. @default false */
  defaultPaused?: boolean;
  /** Called when the pause button or the Space key changes the pause. */
  onPausedChange?: (paused: boolean) => void;
  /** Called with the area a reader drags or marks with the keyboard. */
  onSelect?: (selection: SignalSelection) => void;
  /** Called when an alert box is pressed. */
  onEventClick?: (event: SignalEvent) => void;
  /** Announce each event once as it is found. @default false */
  live?: boolean;
  /** Changes the simulated noise. @default "hum" */
  seed?: string | number;
  /** Short summary of what the band shows. @default "Spectrogram: pitch over time, a steady hum with marked events" */
  label?: string;
}

const COLORS: SignalSpectrogramColors = {
  background: "#1b3631",
  dot: "#6f9d91",
  bright: "#cde8de",
  accent: "#f4bd43",
  accentText: "#2b1d02",
  paper: "#f1ebda",
  paperText: "#1b2622",
};

const DEFAULT_EVENTS: readonly SignalEvent[] = [
  { id: "knock", start: 9, end: 11.1, low: 3900, high: 6900, label: "listen here", description: "regular clicks" },
  { id: "hum", low: 150, high: 900, label: "normal running hum", tone: "plain" },
];

const NO_EVENTS: readonly SignalEvent[] = [];

/** Columns per second for the simulated and live signal. */
const RATE = 20;
/** Seconds between two simulated knocks. */
const KNOCK_GAP = 0.35;
const KNOCK_LEAD = 0.2;

const mod = (n: number, m: number) => ((n % m) + m) % m;

function noiseAt(x: number, y: number, seed: number) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ seed;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** The steady tones of the simulated machine: height 0–1, loudness, half thickness in rows, wobble. */
const TONES = [
  { at: 0.11, loud: 1, half: 0.8, wob: 0.5, pace: 0.11 },
  { at: 0.235, loud: 0.84, half: 0.35, wob: 1.3, pace: 0.075 },
  { at: 0.37, loud: 0.76, half: 0.35, wob: 0.6, pace: 0.05 },
  { at: 0.52, loud: 0.5, half: 0.3, wob: 0.9, pace: 0.13 },
] as const;

/** A knock stretch in columns and in 0–1 pitch. */
export interface SimulatedFault {
  start: number;
  end: number;
  low: number;
  high: number;
}

/** One simulated column, lowest pitch first: noise floor, wavy hum lines and evenly spaced knocks. */
export function simulateColumn(n: number, rows: number, seed: number, faults: readonly SimulatedFault[]): Float32Array {
  const out = new Float32Array(rows);
  for (let r = 0; r < rows; r++) out[r] = 0.07 + noiseAt(n, r, seed) * 0.17 + (1 - r / rows) * 0.05;
  TONES.forEach((tone, i) => {
    const center = tone.at * rows + Math.sin(n * tone.pace + i * 2.1) * tone.wob + Math.sin(n * tone.pace * 2.7 + i) * tone.wob * 0.5;
    for (let r = Math.max(0, Math.floor(center - 2)); r < Math.min(rows, center + 2); r++) {
      const off = Math.max(0, Math.abs(r + 0.5 - center) - tone.half);
      const v = tone.loud * Math.max(0, 1 - off * 0.75) - noiseAt(n, r, seed + i) * 0.08;
      if (v > out[r]) out[r] = v;
    }
  });
  for (const fault of faults) {
    if (n < fault.start || n >= fault.end) continue;
    const lo = fault.low * rows;
    const hi = fault.high * rows;
    const at = n - fault.start - Math.round(KNOCK_LEAD * RATE);
    const gap = Math.round(KNOCK_GAP * RATE);
    const knock = Math.floor((at + 1) / gap);
    const count = Math.max(1, Math.floor((fault.end - fault.start - KNOCK_LEAD * RATE) / gap) + 1);
    const offset = at - knock * gap;
    // A ringing line between the knocks.
    const ring = lo + (hi - lo) * 0.42 + Math.sin(n * 0.55) * 1.1 + Math.sin(n * 0.21) * 0.8;
    for (let r = 0; r < rows; r++) {
      const y = r + 0.5;
      if (Math.abs(y - ring) < 0.9 && at >= 0) out[r] = Math.max(out[r], 0.82);
      if (knock < 0 || knock >= count || offset < -1 || offset > 1) continue;
      // Height of the stroke, fading past both ends.
      const past = Math.max(lo - y, y - hi, 0);
      const reach = 1 - past / 4;
      if (reach <= 0) continue;
      const body = offset === 0 ? 1 : offset === 1 ? 0.64 : y > lo + (hi - lo) * 0.3 && y < hi - (hi - lo) * 0.25 ? 0.55 : 0.2;
      out[r] = Math.max(out[r], body * reach);
    }
  }
  return out;
}

/** The part of the canvas API the column painter needs, so it can be drawn outside a browser. */
export interface SpectrogramContext {
  fillStyle: string | CanvasGradient | CanvasPattern;
  fillRect(x: number, y: number, width: number, height: number): void;
}

/**
 * Paints one column of square dots at `x`: four loudness steps with ordered dithering over a faint
 * base pattern. `n` is the column's place in the signal, so the dither travels with the sound.
 */
export function paintColumn(
  ctx: SpectrogramContext,
  x: number,
  values: ArrayLike<number> | null,
  n: number,
  cell: number,
  rows: number,
  colors: SignalSpectrogramColors,
) {
  ctx.fillStyle = colors.background;
  ctx.fillRect(x, 0, cell, rows * cell);
  const sizes = [Math.max(1, Math.round(cell * 0.34)), Math.max(1, Math.round(cell * 0.48)), Math.max(2, Math.round(cell * 0.72)), cell];
  const levels = new Int8Array(rows);
  for (let r = 0; r < rows; r++) levels[r] = values ? orderedDither(values[r] ?? 0, n, r, 4) : -1;
  for (let level = -1; level < 4; level++) {
    ctx.fillStyle = level >= 2 ? colors.bright : colors.dot;
    for (let r = 0; r < rows; r++) {
      if (levels[r] !== level) continue;
      // Silence still shows a faint checker, so the band never looks empty.
      if (level <= 0 && mod(n + r, 2) !== 0) continue;
      const size = sizes[Math.max(0, level)];
      const pad = Math.floor((cell - size) / 2);
      ctx.fillRect(x + pad, (rows - 1 - r) * cell + pad, size, size);
    }
  }
}

const clock = (seconds: number) => {
  const s = mod(Math.floor(seconds), 86400);
  return `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}`;
};
const clockFine = (seconds: number) => `${clock(seconds)}:${String(mod(Math.floor(seconds), 60)).padStart(2, "0")}`;
const hz = (value: number) => (value >= 1000 ? `${(value / 1000).toFixed(1)} kHz` : `${Math.round(value)} Hz`);

/** One appearance of an event: simulated and looped signals bring it round again. */
interface Instance {
  key: string;
  event: SignalEvent;
  start: number | null;
  end: number | null;
}

interface Geometry {
  cell: number;
  rows: number;
  cols: number;
  width: number;
  head: number;
  rate: number;
}

interface Engine {
  step: (columns: number) => void;
  place: () => void;
  geometry: () => Geometry;
}

const elementSources = new WeakMap<HTMLMediaElement, { context: AudioContext; node: MediaElementAudioSourceNode }>();

/** Plays an audio element from `start` seconds. */
function playFrom(player: HTMLMediaElement, start: number) {
  player.currentTime = start;
  void player.play().catch(() => undefined);
}

function audioContext(): AudioContext | null {
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return Ctor ? new Ctor() : null;
}

export function SignalSpectrogram({
  source = "simulate",
  events: givenEvents,
  speed = 1,
  rows = 64,
  colors,
  cell = 6,
  maxFrequency = 8000,
  startAt = 11400,
  paused,
  defaultPaused = false,
  onPausedChange,
  onSelect,
  onEventClick,
  live = false,
  seed = "hum",
  label = "Spectrogram: pitch over time, a steady hum with marked events",
  className,
  style,
  ...props
}: SignalSpectrogramProps) {
  const reduceMotion = useReducedMotion();
  const events = givenEvents ?? (source === "simulate" ? DEFAULT_EVENTS : NO_EVENTS);
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const crossRef = useRef<HTMLDivElement>(null);
  const readoutRef = useRef<HTMLSpanElement>(null);
  const selectionRef = useRef<HTMLDivElement>(null);
  const noteRefs = useRef(new Map<string, HTMLDivElement>());
  const loopRef = useRef<CanvasLoop | null>(null);
  const engineRef = useRef<Engine | null>(null);
  const soundRef = useRef<AudioContext | null>(null);
  const stopRef = useRef(0);
  const hintId = useId();

  const [ownPaused, setOwnPaused] = useState(defaultPaused);
  const isPaused = paused ?? ownPaused;
  const [shown, setShown] = useState<Instance[]>([]);
  const [announcement, setAnnouncement] = useState("");
  const [pulse, setPulse] = useState<{ key: string; count: number }>({ key: "", count: 0 });

  const palette = { ...COLORS, ...colors };
  const paletteKey = JSON.stringify(palette);
  const eventsKey = JSON.stringify(events);
  const data = typeof source === "object" && "data" in source ? source.data : null;
  const stream = typeof source === "object" && "stream" in source ? source.stream : null;
  const rate = typeof source === "object" && "data" in source ? (source.rate ?? RATE) : RATE;

  /** Things the loop reads without restarting. */
  const liveRef = useRef({ paused: isPaused, speed, hover: false, focus: false, mark: null as SignalSelection | null, cursor: null as { x: number; y: number } | null, anchor: null as { time: number; pitch: number } | null });
  const propsRef = useRef({ events, live, startAt, maxFrequency });

  useEffect(() => {
    liveRef.current.paused = isPaused;
    liveRef.current.speed = speed;
    propsRef.current = { events, live, startAt, maxFrequency };
    loopRef.current?.wake();
  });

  useEffect(
    () => () => {
      window.clearTimeout(stopRef.current);
      void soundRef.current?.close();
      soundRef.current = null;
    },
    [],
  );

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const ring = document.createElement("canvas");
    const rctx = ring.getContext("2d");
    if (!host || !canvas || !ctx || !rctx) return;
    const tints = JSON.parse(paletteKey) as SignalSpectrogramColors;
    const list = JSON.parse(eventsKey) as SignalEvent[];
    const seedNumber = hashSeed(seed);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let disposed = false;

    const timed = list.filter((e) => e.start !== undefined && e.end !== undefined);
    const last = Math.max(0, ...timed.map((e) => e.end ?? 0));
    // Looped signals repeat their events; a live one does not.
    const period = stream ? 0 : data ? data.length / rate : Math.round((last + 4) * rate) / rate;
    const first = timed.find((e) => e.tone !== "plain") ?? timed[0];

    const history = new Map<number, Float32Array>();
    let analyser: AnalyserNode | null = null;
    let context: AudioContext | null = null;
    let tap: AudioNode | null = null;
    let ownContext = false;
    let bytes = new Uint8Array(0);
    if (stream) {
      if (stream instanceof HTMLMediaElement) {
        let cached = elementSources.get(stream);
        if (!cached) {
          const made = audioContext();
          if (made) {
            cached = { context: made, node: made.createMediaElementSource(stream) };
            cached.node.connect(made.destination);
            elementSources.set(stream, cached);
          }
        }
        context = cached?.context ?? null;
        tap = cached?.node ?? null;
      } else {
        context = audioContext();
        ownContext = true;
        tap = context?.createMediaStreamSource(stream) ?? null;
      }
      if (context && tap) {
        analyser = context.createAnalyser();
        analyser.fftSize = 2048;
        analyser.smoothingTimeConstant = 0.4;
        tap.connect(analyser);
        bytes = new Uint8Array(analyser.frequencyBinCount);
      }
    }
    const resume = () => void context?.resume();
    host.addEventListener("pointerdown", resume);
    if (stream instanceof HTMLMediaElement) stream.addEventListener("play", resume);

    const geo: Geometry = { cell, rows, cols: 1, width: 1, head: 0, rate };
    let dpr = 1;
    let device = cell;
    let position = !stream && first?.end !== undefined ? (first.end + 0.35) * rate : 0;
    geo.head = Math.floor(position);
    /** The newest column a live signal has delivered. */
    let heard = geo.head;
    let key = "?";
    const announced = new Set<string>();

    const faultsNear = (n: number) => {
      const out: SimulatedFault[] = [];
      const top = propsRef.current.maxFrequency;
      for (const e of timed) {
        if (e.tone === "plain") continue;
        const loop = period > 0 ? Math.floor(n / rate / period) : 0;
        for (let k = loop - 1; k <= loop + 1; k++) {
          const start = Math.round(((e.start ?? 0) + k * period) * rate);
          const end = Math.round(((e.end ?? 0) + k * period) * rate);
          if (n >= start && n < end) out.push({ start, end, low: e.low / top, high: e.high / top });
        }
      }
      return out;
    };

    const column = (n: number): Float32Array | null => {
      if (stream) return history.get(n) ?? null;
      if (!data) return simulateColumn(n, geo.rows, seedNumber, faultsNear(n));
      if (!data.length) return null;
      const values = data[mod(n, data.length)];
      return Float32Array.from({ length: geo.rows }, (_, r) => values[Math.floor((r / geo.rows) * values.length)] ?? 0);
    };

    const sample = (n: number) => {
      if (!analyser || !context) return;
      analyser.getByteFrequencyData(bytes);
      const top = Math.min(1, propsRef.current.maxFrequency / (context.sampleRate / 2)) * bytes.length;
      const values = new Float32Array(geo.rows);
      for (let r = 0; r < geo.rows; r++) {
        const from = Math.floor((r / geo.rows) * top);
        const to = Math.max(from + 1, Math.floor(((r + 1) / geo.rows) * top));
        let peak = 0;
        for (let i = from; i < to; i++) peak = Math.max(peak, bytes[i]);
        values[r] = Math.min(1, Math.max(0, (peak / 255 - 0.2) * 1.45));
      }
      history.set(n, values);
      history.delete(n - 2400);
    };

    const paint = (n: number) => paintColumn(rctx, mod(n, geo.cols) * device, column(n), n, device, geo.rows, tints);
    const paintAll = () => {
      for (let n = geo.head - geo.cols + 1; n <= geo.head; n++) paint(n);
    };

    /** Draws the ring buffer with its oldest column at the left edge. */
    const present = () => {
      const split = mod(geo.head + 1, geo.cols) * device;
      const w = geo.cols * device;
      const h = geo.rows * device;
      // The newest column sits flush with the right edge.
      const shift = canvas.width - w;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(ring, split, 0, w - split, h, shift, 0, w - split, h);
      if (split > 0) ctx.drawImage(ring, 0, 0, split, h, shift + w - split, 0, split, h);
    };

    const xOf = (time: number) => geo.width - (geo.head + 1 - time * rate) * geo.cell;
    const yOf = (pitch: number) => (1 - Math.min(1, Math.max(0, pitch / propsRef.current.maxFrequency))) * geo.rows * geo.cell;

    const place = () => {
      for (const node of noteRefs.current.values()) {
        const start = node.dataset.start ? Number(node.dataset.start) : null;
        const end = node.dataset.end ? Number(node.dataset.end) : null;
        const low = Number(node.dataset.low);
        const high = Number(node.dataset.high);
        const tag = node.querySelector<HTMLElement>("[data-tag]");
        if (node.dataset.tone === "plain") {
          const x = start === null ? 12 : xOf(start);
          const right = end === null ? geo.width : xOf(end);
          const w = tag?.offsetWidth ?? 0;
          node.style.transform = `translate(${Math.round(Math.min(Math.max(x, 12), Math.max(12, right - w)))}px, ${Math.round(Math.max(4, Math.min(geo.rows * geo.cell - 32, yOf(low) - 6)))}px)`;
          node.style.visibility = right < 24 || x > geo.width - 24 ? "hidden" : "visible";
          continue;
        }
        const x = Math.round(xOf(start ?? 0));
        const w = Math.round(((end ?? 0) - (start ?? 0)) * rate * geo.cell);
        const top = Math.round(yOf(high));
        node.style.transform = `translate(${x}px, ${top}px)`;
        node.style.width = `${w}px`;
        node.style.height = `${Math.round(yOf(low) - yOf(high))}px`;
        node.dataset.inside = top < 28 ? "true" : "false";
        if (tag) {
          const room = Math.max(0, w - tag.offsetWidth);
          // Keep the label inside the frame while the box slides out.
          const over = x + tag.offsetWidth - geo.width;
          tag.style.transform = `translateX(${Math.round(Math.max(-Math.max(0, over), Math.min(room, 4 - x)))}px)`;
        }
      }
      const state = liveRef.current;
      const mark = selectionRef.current;
      if (mark) {
        const area = state.mark;
        mark.style.visibility = area ? "visible" : "hidden";
        if (area) {
          mark.style.transform = `translate(${Math.round(xOf(area.start))}px, ${Math.round(yOf(area.high))}px)`;
          mark.style.width = `${Math.max(2, Math.round((area.end - area.start) * rate * geo.cell))}px`;
          mark.style.height = `${Math.max(2, Math.round(yOf(area.low) - yOf(area.high)))}px`;
        }
      }
      const cross = crossRef.current;
      if (cross) {
        const cursor = state.cursor;
        cross.style.visibility = cursor ? "visible" : "hidden";
        if (cursor) {
          cross.style.setProperty("--x", `${Math.round(cursor.x * geo.width)}px`);
          cross.style.setProperty("--y", `${Math.round(cursor.y * geo.rows * geo.cell)}px`);
          const time = (geo.head + 1 - ((1 - cursor.x) * geo.width) / geo.cell) / rate;
          const text = `${clockFine(propsRef.current.startAt + time)} · ${hz((1 - cursor.y) * propsRef.current.maxFrequency)}`;
          const readout = readoutRef.current;
          if (readout && readout.textContent !== text) readout.textContent = text;
        }
      }
    };

    /** Updates which events are on screen and found; React only hears about changes. */
    const scan = () => {
      const now = (geo.head + 1) / rate;
      const from = now - (geo.cols + 1) / rate;
      const next: Instance[] = [];
      for (const e of list) {
        if (e.start === undefined || e.end === undefined) {
          next.push({ key: e.id, event: e, start: null, end: null });
          continue;
        }
        const loop = period > 0 ? Math.floor(now / period) : 0;
        for (let k = period > 0 ? loop - 1 : 0; k <= loop; k++) {
          const start = e.start + k * period;
          const end = e.end + k * period;
          if (end <= from || end > now - 0.1) continue;
          next.push({ key: `${e.id}:${k}`, event: e, start, end });
        }
      }
      const joined = next.map((i) => i.key).join("|");
      if (joined === key) return;
      key = joined;
      let found = "";
      for (const item of next) {
        if (item.start === null || item.end === null || announced.has(item.key)) continue;
        announced.add(item.key);
        found = `${clock(propsRef.current.startAt + item.start)}, ${item.event.description ?? item.event.label}, ${(item.end - item.start).toFixed(1)} seconds`;
      }
      queueMicrotask(() => {
        if (disposed) return;
        // Don't drop keyboard focus when a box scrolls out.
        for (const [id, node] of noteRefs.current) {
          if (node.contains(document.activeElement) && !next.some((i) => i.key === id)) host.focus();
        }
        setShown(next);
        if (found && propsRef.current.live) setAnnouncement(found);
      });
    };

    const advance = (columns: number) => {
      const target = geo.head + columns;
      if (columns >= geo.cols || columns < 0) {
        geo.head = target;
        paintAll();
      } else {
        while (geo.head < target) {
          geo.head += 1;
          if (stream && geo.head > heard) sample((heard = geo.head));
          paint(geo.head);
        }
      }
      present();
      scan();
      place();
    };

    const resize = (width: number, height: number, ratio: number) => {
      const narrow = window.matchMedia("(max-width: 639px)").matches;
      dpr = ratio;
      device = Math.max(2, Math.round((narrow ? cell + 1 : cell) * dpr));
      geo.cell = device / dpr;
      const nextRows = Math.max(12, Math.round(narrow ? rows * 0.7 : rows));
      if (nextRows !== geo.rows) history.clear();
      geo.rows = nextRows;
      geo.cell = Math.min(geo.cell, height / geo.rows);
      device = Math.max(2, Math.round(geo.cell * dpr));
      geo.cell = device / dpr;
      geo.width = width;
      geo.cols = Math.max(1, Math.ceil((width * dpr) / device) + 1);
      ring.width = geo.cols * device;
      ring.height = geo.rows * device;
      paintAll();
    };

    const loop = runCanvasLoop({
      host,
      canvas,
      resize: (frame) => resize(frame.width, frame.height, frame.dpr),
      isPaused: () => liveRef.current.paused || liveRef.current.hover || liveRef.current.focus,
      render: (frame) => {
        if (frame.dt > 0) {
          position += frame.dt * rate * liveRef.current.speed;
          const columns = Math.floor(position) - geo.head;
          if (columns > 0) advance(columns);
          return;
        }
        present();
        scan();
        place();
      },
    });
    loopRef.current = loop;
    engineRef.current = {
      step: (columns) => {
        // A live signal can't go past what has been heard.
        const by = stream ? Math.min(columns, heard - geo.head) : columns;
        position = geo.head + by;
        advance(by);
      },
      place,
      geometry: () => geo,
    };

    // A live signal keeps being heard under reduced motion; the picture only moves when asked.
    let listener = 0;
    if (stream && reduced.matches) {
      listener = window.setInterval(() => {
        if (!document.hidden) sample(++heard);
      }, 1000 / rate);
    }

    return () => {
      disposed = true;
      loop.dispose();
      loopRef.current = null;
      engineRef.current = null;
      window.clearInterval(listener);
      host.removeEventListener("pointerdown", resume);
      if (stream instanceof HTMLMediaElement) stream.removeEventListener("play", resume);
      if (analyser) tap?.disconnect(analyser);
      if (ownContext) void context?.close();
    };
  }, [data, stream, rate, rows, cell, seed, paletteKey, eventsKey]);

  // Newly mounted labels need their place before the next column arrives.
  useEffect(() => {
    engineRef.current?.place();
  });

  const setPaused = (next: boolean) => {
    if (paused === undefined) setOwnPaused(next);
    onPausedChange?.(next);
  };

  const halt = (key: "hover" | "focus", value: boolean) => {
    liveRef.current[key] = value;
    loopRef.current?.wake();
  };

  /** Signal time and pitch under a point given as 0–1 across and down the band. */
  const pointAt = (x: number, y: number) => {
    const geo = engineRef.current?.geometry();
    if (!geo) return null;
    return { time: (geo.head + 1 - ((1 - x) * geo.width) / geo.cell) / geo.rate, pitch: (1 - y) * maxFrequency };
  };

  const setCursor = (cursor: { x: number; y: number } | null) => {
    liveRef.current.cursor = cursor;
    const anchor = liveRef.current.anchor;
    if (cursor && anchor) {
      const point = pointAt(cursor.x, cursor.y);
      if (point) liveRef.current.mark = { start: Math.min(anchor.time, point.time), end: Math.max(anchor.time, point.time), low: Math.min(anchor.pitch, point.pitch), high: Math.max(anchor.pitch, point.pitch) };
    }
    engineRef.current?.place();
  };

  const finishMark = () => {
    const state = liveRef.current;
    state.anchor = null;
    const area = state.mark;
    if (!area || area.end - area.start < 0.1) state.mark = null;
    else onSelect?.({ start: Math.round(area.start * 100) / 100, end: Math.round(area.end * 100) / 100, low: Math.round(area.low), high: Math.round(area.high) });
    engineRef.current?.place();
  };

  const locate = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)), y: Math.min(1, Math.max(0, (e.clientY - box.top) / box.height)) };
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const at = locate(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    halt("hover", true);
    liveRef.current.mark = null;
    liveRef.current.anchor = pointAt(at.x, at.y);
    setCursor(at);
  };

  const release = (e: PointerEvent<HTMLDivElement>) => {
    if (!liveRef.current.anchor) return;
    finishMark();
    if (e.pointerType !== "mouse") {
      setCursor(null);
      halt("hover", false);
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const state = liveRef.current;
    const big = e.shiftKey ? 5 : 1;
    const geo = engineRef.current?.geometry();
    if (!geo) return;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const move = moves[e.key];
    if (move) {
      e.preventDefault();
      halt("focus", true);
      const from = state.cursor ?? { x: 0.75, y: 0.4 };
      setCursor({
        x: Math.min(1, Math.max(0, from.x + (move[0] * big * 2 * geo.cell) / geo.width)),
        y: Math.min(1, Math.max(0, from.y + (move[1] * big * 2) / geo.rows)),
      });
    } else if (e.key === "Enter" && state.cursor) {
      e.preventDefault();
      if (state.anchor) finishMark();
      else {
        state.mark = null;
        state.anchor = pointAt(state.cursor.x, state.cursor.y);
      }
    } else if (e.key === " ") {
      e.preventDefault();
      setPaused(!isPaused);
    } else if (e.key === "Escape") {
      state.anchor = null;
      state.mark = null;
      setCursor(null);
      halt("focus", false);
    }
  };

  const press = (item: Instance) => {
    const event = item.event;
    onEventClick?.(event);
    setPulse((p) => ({ key: item.key, count: p.count + 1 }));
    window.clearTimeout(stopRef.current);
    const length = (item.end ?? 0) - (item.start ?? 0);
    if (stream instanceof HTMLMediaElement && event.start !== undefined) {
      playFrom(stream, event.start);
      stopRef.current = window.setTimeout(() => stream.pause(), length * 1000);
      return;
    }
    if (source !== "simulate") return;
    const context = (soundRef.current ??= audioContext());
    if (!context) return;
    void context.resume();
    for (let t = KNOCK_LEAD; t < length; t += KNOCK_GAP) {
      const at = context.currentTime + t;
      const tone = context.createOscillator();
      const gain = context.createGain();
      tone.type = "triangle";
      tone.frequency.setValueAtTime((event.low + event.high) / 6, at);
      tone.frequency.exponentialRampToValueAtTime(90, at + 0.08);
      gain.gain.setValueAtTime(0.22, at);
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.1);
      tone.connect(gain).connect(context.destination);
      tone.start(at);
      tone.stop(at + 0.11);
    }
  };

  const stepBy = (direction: number) => {
    const geo = engineRef.current?.geometry();
    if (geo) engineRef.current?.step(direction * Math.round(geo.cols / 2));
  };

  const found = shown.filter((item) => item.start !== null && item.end !== null);
  const control = "grid size-11 place-items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2";

  return (
    <div
      className={cn("relative isolate w-full overflow-hidden font-mono text-[13px]", className)}
      style={{ background: palette.background, ...style }}
      {...props}
    >
      <div
        ref={hostRef}
        role="group"
        tabIndex={0}
        aria-label={`${label}. ${found.length} marked in view.`}
        aria-describedby={hintId}
        className="relative h-(--band) touch-pan-y cursor-crosshair select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white max-sm:h-(--band-narrow)"
        style={{ "--band": `${rows * cell}px`, "--band-narrow": `${Math.max(12, Math.round(rows * 0.7)) * (cell + 1)}px` } as CSSProperties}
        onPointerEnter={(e) => e.pointerType === "mouse" && halt("hover", true)}
        onPointerLeave={(e) => {
          if (e.pointerType !== "mouse" || liveRef.current.anchor) return;
          setCursor(null);
          halt("hover", false);
        }}
        onPointerDown={onPointerDown}
        onPointerMove={(e) => (e.pointerType === "mouse" || liveRef.current.anchor) && setCursor(locate(e))}
        onPointerUp={release}
        onPointerCancel={release}
        onKeyDown={onKeyDown}
        onBlur={(e) => {
          if (e.currentTarget.contains(e.relatedTarget)) return;
          liveRef.current.anchor = null;
          if (liveRef.current.focus) setCursor(null);
          halt("focus", false);
        }}
      >
        <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full [image-rendering:pixelated]" />

        {shown.map((item) => {
          const { event } = item;
          const plain = event.tone === "plain";
          const pulsing = pulse.key === item.key;
          return (
            <div
              key={item.key}
              ref={(node) => {
                if (!node) return;
                const notes = noteRefs.current;
                notes.set(item.key, node);
                return () => void notes.delete(item.key);
              }}
              data-start={item.start ?? undefined}
              data-end={item.end ?? undefined}
              data-low={event.low}
              data-high={event.high}
              data-tone={plain ? "plain" : "alert"}
              className="group/note pointer-events-none absolute left-0 top-0"
            >
              {plain ? (
                <span data-tag className="block whitespace-nowrap px-3 py-1" style={{ background: palette.paper, color: palette.paperText }}>
                  {event.label}
                </span>
              ) : (
                <>
                  <button
                    type="button"
                    aria-label={`${event.description ?? event.label} at ${clock(startAt + (item.start ?? 0))}${source === "simulate" || stream instanceof HTMLMediaElement ? ", play" : ""}`}
                    className="pointer-events-auto absolute inset-0 min-h-11 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => press(item)}
                    onFocus={(e) => e.currentTarget.matches(":focus-visible") && halt("focus", true)}
                    onKeyDown={(e) => e.stopPropagation()}
                  >
                    {/* The box snaps in after the corner marks, and beats with the knocks when pressed. */}
                    <motion.span
                      key={pulsing ? pulse.count : 0}
                      aria-hidden="true"
                      className="absolute inset-0 border-2"
                      style={{ borderColor: palette.accent }}
                      initial={{ opacity: pulsing ? 1 : 0 }}
                      animate={pulsing && !reduceMotion ? { opacity: 1, scale: [1, 1.04, 1, 1.04, 1, 1.04, 1, 1.04, 1, 1.04, 1, 1.04, 1] } : { opacity: 1 }}
                      transition={{
                        opacity: { duration: duration.quick, delay: reduceMotion ? 0 : 0.3 },
                        scale: { duration: KNOCK_GAP * 6, delay: KNOCK_LEAD, ease: "easeOut" },
                      }}
                    />
                  </button>
                  {[
                    ["-left-1.5 -top-1.5 border-l-2 border-t-2", -1, -1],
                    ["-right-1.5 -top-1.5 border-r-2 border-t-2", 1, -1],
                    ["-bottom-1.5 -left-1.5 border-b-2 border-l-2", -1, 1],
                    ["-bottom-1.5 -right-1.5 border-b-2 border-r-2", 1, 1],
                  ].map(([corner, sx, sy]) => (
                    <motion.span
                      key={corner}
                      aria-hidden="true"
                      className={cn("absolute size-3", corner as string)}
                      style={{ borderColor: palette.accent }}
                      initial={{ x: (sx as number) * 18, y: (sy as number) * 18, opacity: 0 }}
                      animate={{ x: 0, y: 0, opacity: [0, 1, 1, 0] }}
                      transition={{ duration: reduceMotion ? 0 : 0.3, ease: ease.out, opacity: { duration: reduceMotion ? 0 : 0.7, times: [0, 0.2, 0.7, 1] } }}
                    />
                  ))}
                  <span data-tag className="absolute bottom-full left-0 block group-data-[inside=true]/note:bottom-auto group-data-[inside=true]/note:top-0">
                    <motion.span
                      aria-hidden="true"
                      className="block whitespace-nowrap px-3 py-1"
                      style={{ background: palette.accent, color: palette.accentText }}
                      initial={{ clipPath: "inset(0 100% 0 0)" }}
                      animate={{ clipPath: "inset(0 0% 0 0)" }}
                      transition={{
                        duration: reduceMotion ? 0 : duration.slow,
                        delay: reduceMotion ? 0 : 0.34,
                        ease: (t: number) => Math.ceil(t * event.label.length) / Math.max(1, event.label.length),
                      }}
                    >
                      {event.label}
                    </motion.span>
                  </span>
                </>
              )}
            </div>
          );
        })}

        <div ref={selectionRef} aria-hidden="true" className="pointer-events-none invisible absolute left-0 top-0 border border-dashed" style={{ borderColor: palette.paper }} />
        <div ref={crossRef} aria-hidden="true" className="pointer-events-none invisible absolute inset-0">
          <span className="absolute inset-y-0 left-0 w-px translate-x-(--x) opacity-70" style={{ background: palette.paper }} />
          <span className="absolute inset-x-0 top-0 h-px translate-y-(--y) opacity-70" style={{ background: palette.paper }} />
          <span ref={readoutRef} className="absolute left-2 top-2 px-2 py-1 tabular-nums" style={{ background: palette.paper, color: palette.paperText }} />
        </div>
      </div>

      <div className="absolute bottom-2 right-2 flex gap-2">
        <button
          type="button"
          className={cn(control, "motion-reduce:hidden")}
          style={{ background: palette.paper, color: palette.paperText }}
          aria-label={isPaused ? "Play the signal" : "Pause the signal"}
          onClick={() => setPaused(!isPaused)}
        >
          {isPaused ? <Play className="size-4" aria-hidden="true" /> : <Pause className="size-4" aria-hidden="true" />}
        </button>
        {[-1, 1].map((direction) => (
          <button
            key={direction}
            type="button"
            className={cn(control, "hidden motion-reduce:grid")}
            style={{ background: palette.paper, color: palette.paperText }}
            aria-label={direction < 0 ? "Earlier" : "Later"}
            onClick={() => stepBy(direction)}
          >
            {direction < 0 ? <ChevronLeft className="size-4" aria-hidden="true" /> : <ChevronRight className="size-4" aria-hidden="true" />}
          </button>
        ))}
      </div>

      <p id={hintId} className="sr-only">
        Arrow keys move a crosshair over time and pitch, Enter starts and ends a marked area, Space pauses, Escape clears.
      </p>
      <ul className="sr-only" aria-label="Marked events">
        {found.map((item) => (
          <li key={item.key}>
            {clock(startAt + (item.start ?? 0))}, {item.event.description ?? item.event.label}, {((item.end ?? 0) - (item.start ?? 0)).toFixed(1)} seconds
          </li>
        ))}
      </ul>
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}
