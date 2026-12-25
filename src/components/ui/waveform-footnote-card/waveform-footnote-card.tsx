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
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { CornerUpLeft, Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { createRandom } from "@/lib/random";
import { ease } from "@/lib/motion";

export interface WaveformFootnoteCardProps extends Omit<ComponentProps<"figure">, "children"> {
  /** Large headline set at the top of the card before the superscript asterisk. @default "9, 14, 22." */
  headline?: ReactNode;
  /** Footnote copy shown in mono capitals at the bottom. A leading asterisk is added if omitted. @default "Minutes three teams needed to agree. Listen to the last one." */
  footnote?: string;
  /** Optional normalized waveform amplitudes (0–1). When omitted, seeded bars are generated. */
  peaks?: number[];
  /** Optional audio URL. Fetched and decoded with decodeAudioData only after a user presses play. */
  src?: string;
  /** Total recording length in seconds. @default 24 */
  duration?: number;
  /** Controlled selection range `[start, end]` in seconds. */
  range?: [number, number];
  /** Initial uncontrolled selection range `[start, end]` in seconds. @default [11.6, 16.0] */
  defaultRange?: [number, number];
  /** Called with the snapped `[start, end]` range in seconds when trimmed or moved. */
  onRangeChange?: (range: [number, number]) => void;
  /** Controlled playback state. */
  playing?: boolean;
  /** Called when playback starts or pauses. */
  onPlayingChange?: (playing: boolean) => void;
  /** Simulate playback by sweeping and looping the playhead without an audio file. @default true */
  simulate?: boolean;
  /** Accent color for the asterisk, handles, selection tint, and played bars. @default "#f04e23" */
  accent?: string;
  /** Optional backdrop rendered behind the floating white card. */
  background?: ReactNode;
  /** Seed used for deterministic default peaks when `peaks` is not provided. @default "waveform-footnote" */
  seed?: string | number;
  /** Whether to play the bar, handle, and footnote intro animation on mount. @default true */
  intro?: boolean;
}

const BAR_COUNT = 72;
const BAR_PITCH = 6;
const BAR_WIDTH = 3;
const VIEW_W = BAR_COUNT * BAR_PITCH;
const VIEW_H = 196;
const MID_Y = VIEW_H / 2;
const MAX_HALF_H = 88;
const MIN_SPAN = 0.5;
const STEP_FINE = 0.1;
const STEP_COARSE = 1.0;

/** Selection box vertical inset as percentages of the waveform box height. */
const SEL_TOP_PCT = 14;
const SEL_HEIGHT_PCT = 72;

const DEFAULT_HEADLINE = "9, 14, 22.";
const DEFAULT_FOOTNOTE = "Minutes three teams needed to agree. Listen to the last one.";
const DEFAULT_DURATION = 24;
const DEFAULT_RANGE: [number, number] = [11.6, 16.0];
const DEFAULT_ACCENT = "#f04e23";

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const snapTenth = (value: number) => Math.round(value * 10) / 10;

function normalizeRange(range: [number, number], dur: number): [number, number] {
  const safeDur = Math.max(MIN_SPAN, dur);
  let start = snapTenth(clamp(range[0], 0, Math.max(0, safeDur - MIN_SPAN)));
  let end = snapTenth(clamp(range[1], start + MIN_SPAN, safeDur));
  if (end - start < MIN_SPAN) {
    end = snapTenth(Math.min(safeDur, start + MIN_SPAN));
    start = snapTenth(Math.max(0, end - MIN_SPAN));
  }
  return [start, end];
}

function formatClock(seconds: number): string {
  const safe = Math.max(0, seconds);
  const totalTenths = Math.round(safe * 10);
  const tenths = totalTenths % 10;
  const totalSeconds = Math.floor(totalTenths / 10);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  const ss = String(secs).padStart(2, "0");
  return `${mins}:${ss}.${tenths}`;
}

function formatAriaTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const rounded = snapTenth(safe);
  const mins = Math.floor(rounded / 60);
  const rem = snapTenth(rounded - mins * 60);
  const secStr = Number.isInteger(rem) ? String(rem) : rem.toFixed(1);
  if (mins === 0) return `${secStr} seconds`;
  return `${mins} ${mins === 1 ? "minute" : "minutes"} ${secStr} seconds`;
}

function evalCubicBezier(x: number, p1x: number, p1y: number, p2x: number, p2y: number): number {
  const t0 = clamp(x, 0, 1);
  let lo = 0;
  let hi = 1;
  let t = t0;
  for (let i = 0; i < 8; i++) {
    const inv = 1 - t;
    const bx = 3 * inv * inv * t * p1x + 3 * inv * t * t * p2x + t * t * t;
    if (bx < t0) lo = t;
    else hi = t;
    t = (lo + hi) * 0.5;
  }
  const inv = 1 - t;
  return 3 * inv * inv * t * p1y + 3 * inv * t * t * p2y + t * t * t;
}

const easeOut = (t: number) => evalCubicBezier(t, ease.out[0], ease.out[1], ease.out[2], ease.out[3]);

function buildSeededPeaks(seed: string | number, count: number): number[] {
  const rand = createRandom(seed);
  const out = new Array<number>(count);
  const s1 = rand.range(0.18, 0.28);
  const s2 = rand.range(0.32, 0.41);
  const s3 = rand.range(0.54, 0.62);
  const s4 = rand.range(0.76, 0.87);
  const phase = rand.range(0, Math.PI * 2);

  for (let i = 0; i < count; i++) {
    const u = i / Math.max(1, count - 1);
    const bell = (center: number, spread: number, amp: number) => {
      const d = (u - center) / spread;
      return amp * Math.exp(-d * d);
    };
    const envelope =
      0.18 +
      bell(s1, 0.085, 0.52) +
      bell(s2, 0.095, 0.68) +
      bell(s3, 0.075, 0.36) +
      bell(s4, 0.09, 0.64);
    const rhythm = 0.72 + 0.28 * Math.sin(u * Math.PI * 15 + phase);
    const jitter = rand.range(0.56, 1.1);
    // Keep the middle phrase slightly quieter so the selection sits cleanly inside the frame.
    const dip = 1 - bell(0.57, 0.065, 0.24);
    const edgeTaper = 0.78 + 0.22 * Math.sin(u * Math.PI);
    out[i] = clamp(envelope * rhythm * jitter * dip * edgeTaper, 0.16, 1);
  }
  return out;
}

function resamplePeaks(values: number[], count: number): number[] {
  if (values.length === 0) return buildSeededPeaks("waveform-empty", count);
  const out = new Array<number>(count);
  const step = values.length / count;
  let maxVal = 0;
  for (let i = 0; i < count; i++) {
    const start = Math.floor(i * step);
    const end = Math.max(start + 1, Math.min(values.length, Math.floor((i + 1) * step)));
    let peak = 0;
    for (let j = start; j < end; j++) {
      const v = Math.abs(values[j] ?? 0);
      if (v > peak) peak = v;
    }
    out[i] = peak;
    if (peak > maxVal) maxVal = peak;
  }
  const scale = maxVal > 0 ? 1 / maxVal : 1;
  return out.map((v) => clamp(v * scale, 0.12, 1));
}

function decodePeaksFromBuffer(buffer: AudioBuffer, count: number): number[] {
  const channel = buffer.getChannelData(0);
  const hasSecond = buffer.numberOfChannels > 1;
  const second = hasSecond ? buffer.getChannelData(1) : null;
  const bucketSize = Math.max(1, Math.floor(channel.length / count));
  const raw = new Array<number>(count);
  let maxVal = 0;
  for (let i = 0; i < count; i++) {
    const offset = i * bucketSize;
    const end = Math.min(channel.length, offset + bucketSize);
    let peak = 0;
    const stride = Math.max(1, Math.floor((end - offset) / 128));
    for (let j = offset; j < end; j += stride) {
      const a = Math.abs(channel[j]);
      const b = second ? Math.abs(second[j]) : 0;
      const v = Math.max(a, b);
      if (v > peak) peak = v;
    }
    raw[i] = peak;
    if (peak > maxVal) maxVal = peak;
  }
  const scale = maxVal > 0 ? 1 / maxVal : 1;
  return raw.map((v) => clamp(v * scale, 0.12, 1));
}

/** Six bold, slightly uneven hand-cut arms forming an editorial asterisk. */
function HandCutAsterisk({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M19.8 2.4 L28.4 3.6 L26.5 19.2 L40.6 9.8 L45.3 17.1 L29.4 23.6 L44.9 31.8 L39.8 39.2 L26.8 28.4 L28.5 45.4 L20.1 46.2 L21.7 28.6 L7.8 38.6 L2.9 31.2 L18.8 24.4 L3.6 16.5 L8.6 9.1 L21.2 19.1 Z" />
    </svg>
  );
}

export function WaveformFootnoteCard({
  headline = DEFAULT_HEADLINE,
  footnote = DEFAULT_FOOTNOTE,
  peaks: peaksProp,
  src,
  duration = DEFAULT_DURATION,
  range: rangeProp,
  defaultRange = DEFAULT_RANGE,
  onRangeChange,
  playing: playingProp,
  onPlayingChange,
  simulate = true,
  accent = DEFAULT_ACCENT,
  background,
  seed = "waveform-footnote",
  intro = true,
  className,
  style,
  onKeyDown,
  ...props
}: WaveformFootnoteCardProps) {
  const uid = useId();
  const fnRefId = `${uid}-fnref`;
  const fnId = `${uid}-fn`;

  const cleanFootnote = useMemo(() => footnote.trim().replace(/^\*\s*/, ""), [footnote]);
  const fullFootnoteText = `* ${cleanFootnote}`;
  const safeDuration = Math.max(MIN_SPAN, duration);

  const [internalRange, setInternalRange] = useState<[number, number]>(() =>
    normalizeRange(defaultRange, safeDuration),
  );
  const currentRange = useMemo(
    () => normalizeRange(rangeProp ?? internalRange, safeDuration),
    [rangeProp, internalRange, safeDuration],
  );

  const [internalPlaying, setInternalPlaying] = useState(false);
  const isPlaying = playingProp ?? internalPlaying;

  const [decodedPeaks, setDecodedPeaks] = useState<number[] | null>(null);
  const [decodedDuration, setDecodedDuration] = useState<number | null>(null);
  const effectiveDuration = decodedDuration && !peaksProp ? Math.max(MIN_SPAN, decodedDuration) : safeDuration;

  const bars = useMemo(() => {
    if (peaksProp && peaksProp.length > 0) return resamplePeaks(peaksProp, BAR_COUNT);
    if (decodedPeaks && decodedPeaks.length > 0) return decodedPeaks;
    return buildSeededPeaks(seed, BAR_COUNT);
  }, [peaksProp, decodedPeaks, seed]);

  const [asteriskHot, setAsteriskHot] = useState(false);
  const [fnFlash, setFnFlash] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  const cardRef = useRef<HTMLDivElement>(null);
  const waveformRef = useRef<HTMLDivElement>(null);
  const asteriskRef = useRef<HTMLAnchorElement>(null);
  const backLinkRef = useRef<HTMLAnchorElement>(null);
  const fnTextRef = useRef<HTMLSpanElement>(null);
  const fnCursorRef = useRef<HTMLSpanElement>(null);
  const selectionRef = useRef<HTMLDivElement>(null);
  const leftHandleRef = useRef<HTMLDivElement>(null);
  const rightHandleRef = useRef<HTMLDivElement>(null);
  const leftLabelRef = useRef<HTMLSpanElement>(null);
  const rightLabelRef = useRef<HTMLSpanElement>(null);
  const selClipRef = useRef<SVGRectElement>(null);
  const playClipRef = useRef<SVGRectElement>(null);
  const playheadRef = useRef<HTMLDivElement>(null);

  const greyBarRefs = useRef<(SVGRectElement | null)[]>([]);
  const darkBarRefs = useRef<(SVGRectElement | null)[]>([]);
  const playedBarRefs = useRef<(SVGRectElement | null)[]>([]);

  const stateRef = useRef({
    range: currentRange,
    duration: effectiveDuration,
    playing: isPlaying,
    playhead: currentRange[0],
    visible: true,
    tabVisible: true,
    introDone: !intro,
    hoverIndex: -1,
    dragging: false,
  });

  const latestRef = useRef({
    onRangeChange,
    onPlayingChange,
    rangeControlled: rangeProp !== undefined,
    playingControlled: playingProp !== undefined,
    src,
    simulate,
    fullFootnoteText,
  });

  useEffect(() => {
    latestRef.current = {
      onRangeChange,
      onPlayingChange,
      rangeControlled: rangeProp !== undefined,
      playingControlled: playingProp !== undefined,
      src,
      simulate,
      fullFootnoteText,
    };
  });

  const audioRef = useRef<{
    ctx: AudioContext | null;
    buffer: AudioBuffer | null;
    source: AudioBufferSourceNode | null;
    startedAtCtx: number;
    startOffset: number;
    loading: boolean;
    failed: boolean;
    url: string | undefined;
  }>({
    ctx: null,
    buffer: null,
    source: null,
    startedAtCtx: 0,
    startOffset: 0,
    loading: false,
    failed: false,
    url: undefined,
  });

  const rafRef = useRef<number>(0);
  /** Restarts the playback loop after it stopped offscreen or in a hidden tab. */
  const resumeRef = useRef<() => void>(() => {});
  const introRafRef = useRef<number>(0);
  const flashTimerRef = useRef<number>(0);

  /** Writes selection box, handle positions, labels, and SVG clip rects directly to the DOM. */
  const applyRangeDOM = useCallback((r: [number, number], dur: number, playheadVal?: number) => {
    const startPct = (clamp(r[0], 0, dur) / dur) * 100;
    const endPct = (clamp(r[1], 0, dur) / dur) * 100;
    const spanPct = Math.max(0, endPct - startPct);

    if (selectionRef.current) {
      selectionRef.current.style.left = `${startPct}%`;
      selectionRef.current.style.width = `${spanPct}%`;
    }
    if (leftHandleRef.current) {
      leftHandleRef.current.style.left = `${startPct}%`;
      leftHandleRef.current.setAttribute("aria-valuenow", String(r[0]));
      leftHandleRef.current.setAttribute("aria-valuemax", String(snapTenth(Math.max(0, r[1] - MIN_SPAN))));
      leftHandleRef.current.setAttribute("aria-valuetext", formatAriaTime(r[0]));
    }
    if (rightHandleRef.current) {
      rightHandleRef.current.style.left = `${endPct}%`;
      rightHandleRef.current.setAttribute("aria-valuenow", String(r[1]));
      rightHandleRef.current.setAttribute("aria-valuemin", String(snapTenth(Math.min(dur, r[0] + MIN_SPAN))));
      rightHandleRef.current.setAttribute("aria-valuemax", String(snapTenth(dur)));
      rightHandleRef.current.setAttribute("aria-valuetext", formatAriaTime(r[1]));
    }
    if (leftLabelRef.current) {
      leftLabelRef.current.textContent = formatClock(r[0]);
    }
    if (rightLabelRef.current) {
      rightLabelRef.current.textContent = formatClock(r[1]);
    }
    if (selClipRef.current) {
      selClipRef.current.setAttribute("x", String((startPct / 100) * VIEW_W));
      selClipRef.current.setAttribute("width", String((spanPct / 100) * VIEW_W));
    }

    const head = playheadVal ?? clamp(stateRef.current.playhead, r[0], r[1]);
    const headPct = (clamp(head, r[0], r[1]) / dur) * 100;
    const playedWidthPct = Math.max(0, headPct - startPct);
    if (playClipRef.current) {
      playClipRef.current.setAttribute("x", String((startPct / 100) * VIEW_W));
      playClipRef.current.setAttribute("width", String((playedWidthPct / 100) * VIEW_W));
    }
    if (playheadRef.current) {
      playheadRef.current.style.transform = `translateX(${headPct}%)`;
    }
  }, []);

  const applyBarScale = useCallback((index: number, scale: number) => {
    const t = `scaleY(${scale.toFixed(3)})`;
    const g = greyBarRefs.current[index];
    const d = darkBarRefs.current[index];
    const p = playedBarRefs.current[index];
    if (g) g.style.transform = t;
    if (d) d.style.transform = t;
    if (p) p.style.transform = t;
  }, []);

  const finishIntroImmediately = useCallback(() => {
    if (introRafRef.current) {
      cancelAnimationFrame(introRafRef.current);
      introRafRef.current = 0;
    }
    stateRef.current.introDone = true;
    for (let i = 0; i < BAR_COUNT; i++) {
      applyBarScale(i, 1);
    }
    if (selectionRef.current) {
      selectionRef.current.style.opacity = "1";
    }
    if (leftHandleRef.current) {
      leftHandleRef.current.style.opacity = "1";
      leftHandleRef.current.style.transform = "translate3d(-50%, 0, 0)";
    }
    if (rightHandleRef.current) {
      rightHandleRef.current.style.opacity = "1";
      rightHandleRef.current.style.transform = "translate3d(-50%, 0, 0)";
    }
    if (fnTextRef.current) {
      fnTextRef.current.textContent = latestRef.current.fullFootnoteText;
    }
    if (fnCursorRef.current) {
      fnCursorRef.current.style.opacity = "0";
    }
    if (backLinkRef.current) {
      backLinkRef.current.style.opacity = "1";
    }
  }, [applyBarScale]);

  const stopAudioSource = useCallback(() => {
    const a = audioRef.current;
    if (a.source) {
      a.source.onended = null;
      try {
        a.source.stop();
      } catch {
        // Source may have already stopped.
      }
      a.source.disconnect();
      a.source = null;
    }
  }, []);

  const setPlayingState = useCallback(
    (next: boolean, announce = false) => {
      stateRef.current.playing = next;
      if (!latestRef.current.playingControlled) {
        setInternalPlaying(next);
      }
      latestRef.current.onPlayingChange?.(next);
      if (announce) {
        setAnnouncement(next ? "Playing selection" : "Paused");
      }
    },
    [],
  );

  const commitRange = useCallback(
    (next: [number, number], forceEmit = false) => {
      const normalized = normalizeRange(next, stateRef.current.duration);
      const prev = stateRef.current.range;
      const changed = normalized[0] !== prev[0] || normalized[1] !== prev[1];
      stateRef.current.range = normalized;
      stateRef.current.playhead = clamp(stateRef.current.playhead, normalized[0], normalized[1]);
      applyRangeDOM(normalized, stateRef.current.duration, stateRef.current.playhead);

      if (changed || forceEmit) {
        if (!latestRef.current.rangeControlled) {
          setInternalRange(normalized);
        }
        latestRef.current.onRangeChange?.(normalized);
      }
    },
    [applyRangeDOM],
  );

  /** Starts real AudioBuffer playback looping the current selection window. */
  const startAudioSegment = useCallback(
    (fromSec?: number) => {
      const launch = (seekSec?: number) => {
        const a = audioRef.current;
        if (!a.ctx || !a.buffer) return false;
        stopAudioSource();
        const [start, end] = stateRef.current.range;
        const offset = clamp(seekSec ?? start, start, Math.max(start, end - 0.02));
        const segDuration = Math.max(0.05, end - offset);
        const source = a.ctx.createBufferSource();
        source.buffer = a.buffer;
        source.connect(a.ctx.destination);
        a.source = source;
        a.startedAtCtx = a.ctx.currentTime;
        a.startOffset = offset;
        source.onended = () => {
          if (audioRef.current.source !== source) return;
          if (stateRef.current.playing && stateRef.current.visible && stateRef.current.tabVisible) {
            launch(stateRef.current.range[0]);
          }
        };
        source.start(0, offset, segDuration);
        return true;
      };
      return launch(fromSec);
    },
    [stopAudioSource],
  );

  /** Fetches and decodes `src` strictly on user play action; falls back cleanly on error. */
  const ensureAudioLoaded = useCallback(async () => {
    const url = latestRef.current.src;
    if (!url) return false;
    const a = audioRef.current;
    if (a.url !== url) {
      stopAudioSource();
      a.buffer = null;
      a.failed = false;
      a.url = url;
    }
    if (a.buffer) return true;
    if (a.failed || a.loading) return false;
    a.loading = true;
    try {
      const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) throw new Error("AudioContext unavailable");
      if (!a.ctx) a.ctx = new AudioCtor();
      if (a.ctx.state === "suspended") await a.ctx.resume();
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const arrayBuf = await res.arrayBuffer();
      const decoded = await a.ctx.decodeAudioData(arrayBuf);
      a.buffer = decoded;
      a.loading = false;
      const nextPeaks = decodePeaksFromBuffer(decoded, BAR_COUNT);
      setDecodedPeaks(nextPeaks);
      if (!peaksProp) {
        const dur = Math.max(MIN_SPAN, snapTenth(decoded.duration));
        setDecodedDuration(dur);
        stateRef.current.duration = dur;
        const clamped = normalizeRange(stateRef.current.range, dur);
        stateRef.current.range = clamped;
        applyRangeDOM(clamped, dur, clamped[0]);
      }
      return true;
    } catch {
      a.loading = false;
      a.failed = true;
      return false;
    }
  }, [applyRangeDOM, peaksProp, stopAudioSource]);

  /** Keep refs in sync when controlled props change externally. */
  useEffect(() => {
    stateRef.current.range = currentRange;
    stateRef.current.duration = effectiveDuration;
    stateRef.current.playhead = clamp(stateRef.current.playhead, currentRange[0], currentRange[1]);
    applyRangeDOM(currentRange, effectiveDuration, stateRef.current.playhead);
  }, [currentRange, effectiveDuration, applyRangeDOM]);

  useEffect(() => {
    stateRef.current.playing = isPlaying;
    if (playheadRef.current) {
      playheadRef.current.style.opacity = isPlaying ? "1" : "0";
    }
    if (!isPlaying) {
      stopAudioSource();
    }
  }, [isPlaying, stopAudioSource]);

  /** Reset decoded cache when `src` changes. */
  useEffect(() => {
    const a = audioRef.current;
    if (a.url && a.url !== src) {
      stopAudioSource();
      a.buffer = null;
      a.failed = false;
      a.url = src;
      setDecodedPeaks(null);
      setDecodedDuration(null);
    }
  }, [src, stopAudioSource]);

  /** Mount intro: bars grow from middle line (6 ms apart), handles slide in, footnote types in. */
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!intro || reduced) {
      finishIntroImmediately();
      return;
    }

    const start = performance.now();
    const BAR_STAGGER = 6;
    const BAR_DUR = 280;
    const HANDLE_START = 320;
    const HANDLE_DUR = 420;
    const FN_START = 620;
    const FN_DUR = Math.min(900, Math.max(420, latestRef.current.fullFootnoteText.length * 14));
    const TOTAL = Math.max(BAR_COUNT * BAR_STAGGER + BAR_DUR, HANDLE_START + HANDLE_DUR, FN_START + FN_DUR);

    stateRef.current.introDone = false;
    if (selectionRef.current) selectionRef.current.style.opacity = "0";
    if (leftHandleRef.current) {
      leftHandleRef.current.style.opacity = "0";
      leftHandleRef.current.style.transform = "translate3d(calc(-50% - 96px), 0, 0)";
    }
    if (rightHandleRef.current) {
      rightHandleRef.current.style.opacity = "0";
      rightHandleRef.current.style.transform = "translate3d(calc(-50% + 96px), 0, 0)";
    }
    if (fnTextRef.current) fnTextRef.current.textContent = "";
    if (fnCursorRef.current) fnCursorRef.current.style.opacity = "1";
    if (backLinkRef.current) backLinkRef.current.style.opacity = "0";

    const tick = (now: number) => {
      const elapsed = now - start;

      // 1. Bars grow outward from midline, 6 ms apart.
      for (let i = 0; i < BAR_COUNT; i++) {
        const local = clamp((elapsed - i * BAR_STAGGER) / BAR_DUR, 0, 1);
        const s = 0.04 + 0.96 * easeOut(local);
        applyBarScale(i, s);
      }

      // 2. Handles slide in from the edges to their selection positions.
      const hp = clamp((elapsed - HANDLE_START) / HANDLE_DUR, 0, 1);
      const he = easeOut(hp);
      if (selectionRef.current) {
        selectionRef.current.style.opacity = String(he);
      }
      if (leftHandleRef.current) {
        leftHandleRef.current.style.opacity = String(Math.min(1, hp * 1.6));
        leftHandleRef.current.style.transform = `translate3d(calc(-50% - ${(1 - he) * 96}px), 0, 0)`;
      }
      if (rightHandleRef.current) {
        rightHandleRef.current.style.opacity = String(Math.min(1, hp * 1.6));
        rightHandleRef.current.style.transform = `translate3d(calc(-50% + ${(1 - he) * 96}px), 0, 0)`;
      }

      // 3. Footnote types in cleanly (screen-reader text stays complete in the DOM).
      const text = latestRef.current.fullFootnoteText;
      const fp = clamp((elapsed - FN_START) / FN_DUR, 0, 1);
      if (fnTextRef.current) {
        const chars = Math.round(fp * text.length);
        fnTextRef.current.textContent = text.slice(0, chars);
      }
      if (fnCursorRef.current) {
        fnCursorRef.current.style.opacity = fp > 0 && fp < 1 ? (Math.floor(elapsed / 260) % 2 === 0 ? "1" : "0.25") : "0";
      }
      if (backLinkRef.current) {
        backLinkRef.current.style.opacity = fp >= 0.96 ? "1" : "0";
      }

      if (elapsed < TOTAL) {
        introRafRef.current = requestAnimationFrame(tick);
      } else {
        finishIntroImmediately();
      }
    };

    introRafRef.current = requestAnimationFrame(tick);
    return () => {
      if (introRafRef.current) {
        cancelAnimationFrame(introRafRef.current);
        introRafRef.current = 0;
      }
    };
  }, [intro, applyBarScale, finishIntroImmediately]);

  /** Pause offscreen and in hidden tabs. */
  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;

    const io = new IntersectionObserver(
      ([entry]) => {
        stateRef.current.visible = entry.isIntersecting;
        if (entry.isIntersecting) resumeRef.current();
        else stopAudioSource();
      },
      { threshold: 0.05 },
    );
    io.observe(el);

    const onVisibility = () => {
      stateRef.current.tabVisible = document.visibilityState === "visible";
      if (stateRef.current.tabVisible) resumeRef.current();
      else stopAudioSource();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [stopAudioSource]);

  /** Playback rAF loop — runs only while playing, writes straight to DOM, loops the selection. */
  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
      return;
    }

    let last = performance.now();
    if (playheadRef.current) playheadRef.current.style.opacity = "1";

    const tick = (now: number) => {
      const s = stateRef.current;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;

      if (!s.playing || !s.visible || !s.tabVisible) {
        rafRef.current = 0;
        return;
      }

      const [start, end] = s.range;
      const span = Math.max(MIN_SPAN, end - start);
      const a = audioRef.current;
      if (a.source && a.ctx && a.buffer) {
        const pos = a.startOffset + (a.ctx.currentTime - a.startedAtCtx);
        s.playhead = start + (((pos - start) % span) + span) % span;
      } else {
        const next = s.playhead + dt;
        s.playhead = next >= end ? start : next;
      }

      const startPct = (start / s.duration) * 100;
      const headPct = (clamp(s.playhead, start, end) / s.duration) * 100;
      const widthPct = Math.max(0, headPct - startPct);

      if (playClipRef.current) {
        playClipRef.current.setAttribute("x", String((startPct / 100) * VIEW_W));
        playClipRef.current.setAttribute("width", String((widthPct / 100) * VIEW_W));
      }
      if (playheadRef.current) {
        playheadRef.current.style.transform = `translateX(${headPct}%)`;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    resumeRef.current = () => {
      const s = stateRef.current;
      if (rafRef.current || !s.playing || !s.visible || !s.tabVisible) return;
      if (audioRef.current.buffer && !audioRef.current.source) startAudioSegment(s.playhead);
      last = performance.now();
      rafRef.current = requestAnimationFrame(tick);
    };
    resumeRef.current();
    return () => {
      resumeRef.current = () => {};
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, [isPlaying, startAudioSegment]);

  /** Clean up AudioContext and timers on unmount. */
  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (introRafRef.current) cancelAnimationFrame(introRafRef.current);
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      if (audio.source) {
        audio.source.onended = null;
        try {
          audio.source.stop();
        } catch {
          // Already stopped.
        }
        audio.source = null;
      }
      if (audio.ctx) {
        void audio.ctx.close().catch(() => undefined);
        audio.ctx = null;
      }
    };
  }, []);

  const togglePlay = useCallback(async () => {
    finishIntroImmediately();
    const s = stateRef.current;
    if (s.playing) {
      stopAudioSource();
      setPlayingState(false, true);
      return;
    }

    s.playhead = s.range[0];
    applyRangeDOM(s.range, s.duration, s.range[0]);
    const hasSrc = Boolean(latestRef.current.src);

    if (hasSrc) {
      const ok = await ensureAudioLoaded();
      if (ok) {
        startAudioSegment(s.range[0]);
        setPlayingState(true, true);
        return;
      }
      // Decode failed — fall back to simulated playhead sweep if allowed.
      if (latestRef.current.simulate) {
        setPlayingState(true, true);
        return;
      }
      setAnnouncement("Audio unavailable");
      return;
    }

    if (latestRef.current.simulate) {
      setPlayingState(true, true);
    }
  }, [applyRangeDOM, ensureAudioLoaded, finishIntroImmediately, setPlayingState, startAudioSegment, stopAudioSource]);

  /** Pointer dragging for left handle, right handle, or the whole selection block. */
  const startDrag = useCallback(
    (mode: "start" | "end" | "block", event: ReactPointerEvent<HTMLElement>) => {
      if (event.button !== 0 && event.pointerType === "mouse") return;
      const track = waveformRef.current;
      if (!track) return;

      finishIntroImmediately();
      event.preventDefault();
      event.stopPropagation();

      const target = event.currentTarget;
      target.setPointerCapture?.(event.pointerId);

      const rect = track.getBoundingClientRect();
      const pointerStartX = event.clientX;
      const dur = stateRef.current.duration;
      const initialRange: [number, number] = [...stateRef.current.range];
      const initialSpan = initialRange[1] - initialRange[0];
      stateRef.current.dragging = true;

      let lastSnappedStart = initialRange[0];
      let lastSnappedEnd = initialRange[1];

      const onMove = (ev: PointerEvent) => {
        const dx = ev.clientX - pointerStartX;
        const deltaSec = (dx / Math.max(1, rect.width)) * dur;

        let rawStart = initialRange[0];
        let rawEnd = initialRange[1];
        if (mode === "start") {
          rawStart = clamp(initialRange[0] + deltaSec, 0, Math.max(0, initialRange[1] - MIN_SPAN));
        } else if (mode === "end") {
          rawEnd = clamp(initialRange[1] + deltaSec, Math.min(dur, initialRange[0] + MIN_SPAN), dur);
        } else {
          rawStart = clamp(initialRange[0] + deltaSec, 0, Math.max(0, dur - initialSpan));
          rawEnd = rawStart + initialSpan;
        }

        // Direct DOM update at pointer frequency (zero React render).
        stateRef.current.playhead = clamp(stateRef.current.playhead, rawStart, rawEnd);
        applyRangeDOM([rawStart, rawEnd], dur, stateRef.current.playhead);

        const sStart = snapTenth(rawStart);
        const sEnd = snapTenth(rawEnd);
        if (leftLabelRef.current) leftLabelRef.current.textContent = formatClock(sStart);
        if (rightLabelRef.current) rightLabelRef.current.textContent = formatClock(sEnd);

        // Emit state only when snapped 0.1 s value actually changes.
        if (sStart !== lastSnappedStart || sEnd !== lastSnappedEnd) {
          lastSnappedStart = sStart;
          lastSnappedEnd = sEnd;
          const snapped = normalizeRange([sStart, sEnd], dur);
          stateRef.current.range = snapped;
          if (!latestRef.current.rangeControlled) {
            setInternalRange(snapped);
          }
          latestRef.current.onRangeChange?.(snapped);
        }
      };

      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        stateRef.current.dragging = false;

        const finalRange = normalizeRange([lastSnappedStart, lastSnappedEnd], dur);
        commitRange(finalRange, true);

        if (stateRef.current.playing && audioRef.current.source) {
          startAudioSegment(finalRange[0]);
        }
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    },
    [applyRangeDOM, commitRange, finishIntroImmediately, startAudioSegment],
  );

  /** Keyboard trim controls for either handle slider. */
  const onHandleKeyDown = useCallback(
    (which: "start" | "end", event: KeyboardEvent<HTMLDivElement>) => {
      const step = event.shiftKey ? STEP_COARSE : STEP_FINE;
      const [start, end] = stateRef.current.range;
      const dur = stateRef.current.duration;
      let next: [number, number] | null = null;

      if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
        event.preventDefault();
        next = which === "start" ? [start - step, end] : [start, end - step];
      } else if (event.key === "ArrowRight" || event.key === "ArrowUp") {
        event.preventDefault();
        next = which === "start" ? [start + step, end] : [start, end + step];
      } else if (event.key === "Home") {
        event.preventDefault();
        next = which === "start" ? [0, end] : [start, start + MIN_SPAN];
      } else if (event.key === "End") {
        event.preventDefault();
        next = which === "start" ? [end - MIN_SPAN, end] : [start, dur];
      } else if (event.key === " " || event.key === "Spacebar") {
        event.preventDefault();
        event.stopPropagation();
        void togglePlay();
        return;
      }

      if (next) {
        finishIntroImmediately();
        const clamped: [number, number] =
          which === "start"
            ? [clamp(next[0], 0, Math.max(0, end - MIN_SPAN)), end]
            : [start, clamp(next[1], Math.min(dur, start + MIN_SPAN), dur)];
        commitRange(clamped, true);
        if (stateRef.current.playing && audioRef.current.source) {
          startAudioSegment(stateRef.current.range[0]);
        }
      }
    },
    [commitRange, finishIntroImmediately, startAudioSegment, togglePlay],
  );

  /** Subtle hover lift on bars closest to the pointer (no React state per move). */
  const onWaveformPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (stateRef.current.dragging || !stateRef.current.introDone) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const rect = event.currentTarget.getBoundingClientRect();
      const u = clamp((event.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
      const center = u * (BAR_COUNT - 1);
      if (Math.abs(center - stateRef.current.hoverIndex) < 0.25) return;
      stateRef.current.hoverIndex = center;
      for (let i = 0; i < BAR_COUNT; i++) {
        const d = Math.abs(i - center);
        const lift = d < 4.5 ? 1 + 0.14 * Math.cos((d / 4.5) * (Math.PI / 2)) : 1;
        applyBarScale(i, lift);
      }
    },
    [applyBarScale],
  );

  const onWaveformPointerLeave = useCallback(() => {
    if (stateRef.current.hoverIndex === -1) return;
    stateRef.current.hoverIndex = -1;
    if (!stateRef.current.introDone) return;
    for (let i = 0; i < BAR_COUNT; i++) {
      applyBarScale(i, 1);
    }
  }, [applyBarScale]);

  /** Card-level Space toggles play without scrolling or stealing Space from buttons/links. */
  const handleCardKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      onKeyDown?.(event);
      if (event.defaultPrevented) return;
      if (event.key !== " " && event.key !== "Spacebar") return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("button, a, input, textarea, select, [contenteditable]")) return;
      event.preventDefault();
      void togglePlay();
    },
    [onKeyDown, togglePlay],
  );

  const handleAsteriskClick = useCallback(
    (event: React.MouseEvent<HTMLAnchorElement>) => {
      event.preventDefault();
      finishIntroImmediately();
      setFnFlash(true);
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = window.setTimeout(() => setFnFlash(false), 1600);
      backLinkRef.current?.focus({ preventScroll: false });
    },
    [finishIntroImmediately],
  );

  const handleBackClick = useCallback((event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    asteriskRef.current?.focus({ preventScroll: false });
  }, []);

  const startPct = (currentRange[0] / effectiveDuration) * 100;
  const endPct = (currentRange[1] / effectiveDuration) * 100;
  const spanPct = Math.max(0, endPct - startPct);
  const selClipId = `${uid}-sel-clip`;
  const playClipId = `${uid}-play-clip`;
  const clipDuration = snapTenth(Math.max(0, currentRange[1] - currentRange[0]));

  const cardStyle = {
    "--wf-accent": accent,
    "--wf-tint": `color-mix(in oklab, ${accent} 20%, white)`,
    "--wf-dark-bar": `color-mix(in oklab, ${accent} 18%, #1a0f0c)`,
    ...style,
  } as CSSProperties;

  const renderBars = (
    fill: string,
    refs: RefObject<(SVGRectElement | null)[]>,
  ) =>
    bars.map((amp, i) => {
      const cx = i * BAR_PITCH + BAR_PITCH / 2;
      const halfH = Math.max(5, Math.round(amp * MAX_HALF_H * 10) / 10);
      return (
        <g key={i} transform={`translate(${cx} ${MID_Y})`}>
          <rect
            ref={(node) => {
              refs.current[i] = node;
            }}
            x={-BAR_WIDTH / 2}
            y={-halfH}
            width={BAR_WIDTH}
            height={halfH * 2}
            fill={fill}
            style={{ transform: "scaleY(1)", transformOrigin: "0px 0px" }}
          />
        </g>
      );
    });

  return (
    <figure
      onKeyDown={handleCardKeyDown}
      style={cardStyle}
      className={cn(
        "relative flex w-full items-center justify-center",
        background ? "overflow-x-clip px-5 py-10 sm:px-10 sm:py-12" : "px-4 py-4 sm:px-6",
        className,
      )}
      {...props}
    >
      {background ? (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          {background}
        </div>
      ) : null}

      <div
        ref={cardRef}
        role="group"
        tabIndex={0}
        aria-label="Waveform quote card. Press Space to play or pause the selected segment."
        className={cn(
          "relative z-10 flex aspect-[8/9] w-full max-w-[420px] flex-col justify-between rounded-[36px] bg-white p-7 text-[#141210] outline-none [container-type:inline-size]",
          "focus-visible:ring-2 focus-visible:ring-[#c2410c] focus-visible:ring-offset-4",
          background
            ? "shadow-[0_28px_72px_-20px_rgb(0_0_0/0.55),0_4px_18px_rgb(0_0_0/0.18)]"
            : "border border-black/[0.08] shadow-[0_2px_8px_rgb(0_0_0/0.04),0_24px_56px_-24px_rgb(0_0_0/0.18)] dark:border-white/10 dark:shadow-[0_28px_70px_-24px_rgb(0_0_0/0.65)]",
        )}
      >
        {/* Top: large tight headline + hand-cut six-arm accent asterisk link */}
        <header className="relative z-20 pt-0.5">
          <div className="flex items-start justify-start text-[clamp(2.6rem,20cqi,5rem)] leading-[0.9] font-bold tracking-[-0.045em] whitespace-nowrap text-[#141210] tabular-nums">
            <span>{headline}</span>
            <a
              ref={asteriskRef}
              id={fnRefId}
              href={`#${fnId}`}
              aria-describedby={fnId}
              aria-label="Jump to footnote"
              onClick={handleAsteriskClick}
              onMouseEnter={() => setAsteriskHot(true)}
              onMouseLeave={() => setAsteriskHot(false)}
              onFocus={() => setAsteriskHot(true)}
              onBlur={() => setAsteriskHot(false)}
              className="group relative -top-[0.12em] ml-[0.06em] inline-flex size-[0.72em] min-h-[28px] min-w-[28px] shrink-0 items-center justify-center rounded-md text-(--wf-accent) outline-none after:absolute after:top-1/2 after:left-1/2 after:min-h-[44px] after:min-w-[44px] after:-translate-x-1/2 after:-translate-y-1/2 after:content-[''] focus-visible:ring-2 focus-visible:ring-[#c2410c] focus-visible:ring-offset-2 focus-visible:ring-offset-white"
            >
              <HandCutAsterisk className="size-full transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-[60deg] group-focus:rotate-[60deg] group-focus-visible:rotate-[60deg] motion-reduce:rotate-0 motion-reduce:transition-none" />
            </a>
          </div>
        </header>

        {/* Middle: waveform that bleeds past both card edges. The padding keeps room for the time labels. */}
        <div className="my-auto py-5">
          <div
            ref={waveformRef}
            onPointerMove={onWaveformPointerMove}
            onPointerLeave={onWaveformPointerLeave}
            className="relative z-20 -mx-7 flex select-none items-center"
          >
            {/* Tinted selection block — draggable to move the whole window */}
            <div
              ref={selectionRef}
              onPointerDown={(e) => startDrag("block", e)}
              style={{
                left: `${startPct}%`,
                width: `${spanPct}%`,
                top: `${SEL_TOP_PCT}%`,
                height: `${SEL_HEIGHT_PCT}%`,
                backgroundColor: "var(--wf-tint)",
              }}
              aria-hidden="true"
              className="absolute z-10 cursor-grab touch-none rounded-[1px] active:cursor-grabbing"
            />

            {/* Single SVG with 3 clipped bar layers: grey outside, dark selected, accent played */}
            <svg
              viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
              preserveAspectRatio="xMidYMid meet"
              aria-hidden="true"
              className="pointer-events-none relative z-20 block aspect-[432/196] w-full overflow-visible"
            >
              <defs>
                <clipPath id={selClipId}>
                  <rect
                    ref={selClipRef}
                    x={(startPct / 100) * VIEW_W}
                    y={0}
                    width={(spanPct / 100) * VIEW_W}
                    height={VIEW_H}
                  />
                </clipPath>
                <clipPath id={playClipId}>
                  <rect
                    ref={playClipRef}
                    x={(startPct / 100) * VIEW_W}
                    y={0}
                    width={0}
                    height={VIEW_H}
                  />
                </clipPath>
              </defs>

              <g>{renderBars("#cdccca", greyBarRefs)}</g>
              <g clipPath={`url(#${selClipId})`}>{renderBars("var(--wf-dark-bar)", darkBarRefs)}</g>
              <g clipPath={`url(#${playClipId})`}>{renderBars("var(--wf-accent)", playedBarRefs)}</g>
            </svg>

            {/* Subtle playhead hairline shown only during playback. Clipped, since the strip slides past the card. */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-30 overflow-x-clip">
              <div
                ref={playheadRef}
                aria-hidden="true"
                style={{ top: `${SEL_TOP_PCT - 2}%`, height: `${SEL_HEIGHT_PCT + 4}%`, opacity: 0 }}
                className="pointer-events-none absolute inset-x-0 z-30 transition-opacity duration-150 motion-reduce:transition-none"
              >
                <span className="absolute inset-y-0 -left-px w-[1.5px] bg-(--wf-accent)" />
              </div>
            </div>

            {/* Left trim handle: knob on TOP, time label BELOW */}
            <div
              ref={leftHandleRef}
              role="slider"
              tabIndex={0}
              aria-label="Selection start"
              aria-orientation="horizontal"
              aria-valuemin={0}
              aria-valuemax={snapTenth(Math.max(0, currentRange[1] - MIN_SPAN))}
              aria-valuenow={currentRange[0]}
              aria-valuetext={formatAriaTime(currentRange[0])}
              onPointerDown={(e) => startDrag("start", e)}
              onKeyDown={(e) => onHandleKeyDown("start", e)}
              style={{
                left: `${startPct}%`,
                top: `${SEL_TOP_PCT - 7}%`,
                height: `${SEL_HEIGHT_PCT + 14}%`,
                transform: "translate3d(-50%, 0, 0)",
              }}
              className="group absolute z-40 flex w-11 cursor-ew-resize touch-none flex-col items-center justify-start outline-none"
            >
              {/* Tight visual focus ring wraps only the handle bar & knob, keeping the 44px hit area invisible */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-2 -bottom-1 left-1/2 w-[18px] -translate-x-1/2 rounded-full ring-[#c2410c] ring-offset-2 ring-offset-white transition-shadow group-focus-visible:ring-2"
              />
              {/* Top knob */}
              <span
                aria-hidden="true"
                className="relative -top-1.5 size-[11px] shrink-0 rounded-[2.5px] bg-(--wf-accent) shadow-[0_1px_2px_rgb(0_0_0/0.16)] transition-transform duration-150 group-hover:scale-120 group-active:scale-110 motion-reduce:transition-none"
              />
              {/* Vertical bar */}
              <span
                aria-hidden="true"
                className="absolute top-0 bottom-0 left-1/2 w-[3.5px] -translate-x-1/2 rounded-full bg-(--wf-accent)"
              />
              {/* Time label below */}
              <span
                ref={leftLabelRef}
                aria-hidden="true"
                className="pointer-events-none absolute top-full mt-2.5 font-mono text-[11px] leading-none font-medium tracking-[0.01em] whitespace-nowrap text-[#24201c] tabular-nums"
              >
                {formatClock(currentRange[0])}
              </span>
            </div>

            {/* Right trim handle: knob on BOTTOM, time label ABOVE */}
            <div
              ref={rightHandleRef}
              role="slider"
              tabIndex={0}
              aria-label="Selection end"
              aria-orientation="horizontal"
              aria-valuemin={snapTenth(Math.min(effectiveDuration, currentRange[0] + MIN_SPAN))}
              aria-valuemax={snapTenth(effectiveDuration)}
              aria-valuenow={currentRange[1]}
              aria-valuetext={formatAriaTime(currentRange[1])}
              onPointerDown={(e) => startDrag("end", e)}
              onKeyDown={(e) => onHandleKeyDown("end", e)}
              style={{
                left: `${endPct}%`,
                top: `${SEL_TOP_PCT - 7}%`,
                height: `${SEL_HEIGHT_PCT + 14}%`,
                transform: "translate3d(-50%, 0, 0)",
              }}
              className="group absolute z-40 flex w-11 cursor-ew-resize touch-none flex-col items-center justify-end outline-none"
            >
              {/* Tight visual focus ring wraps only the handle bar & knob, keeping the 44px hit area invisible */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-1 -bottom-2 left-1/2 w-[18px] -translate-x-1/2 rounded-full ring-[#c2410c] ring-offset-2 ring-offset-white transition-shadow group-focus-visible:ring-2"
              />
              {/* Time label above */}
              <span
                ref={rightLabelRef}
                aria-hidden="true"
                className="pointer-events-none absolute bottom-full mb-2.5 font-mono text-[11px] leading-none font-medium tracking-[0.01em] whitespace-nowrap text-[#24201c] tabular-nums"
              >
                {formatClock(currentRange[1])}
              </span>
              {/* Vertical bar */}
              <span
                aria-hidden="true"
                className="absolute top-0 bottom-0 left-1/2 w-[3.5px] -translate-x-1/2 rounded-full bg-(--wf-accent)"
              />
              {/* Bottom knob */}
              <span
                aria-hidden="true"
                className="relative -bottom-1.5 size-[11px] shrink-0 rounded-[2.5px] bg-(--wf-accent) shadow-[0_1px_2px_rgb(0_0_0/0.16)] transition-transform duration-150 group-hover:scale-120 group-active:scale-110 motion-reduce:transition-none"
              />
            </div>
          </div>
        </div>

        {/* Bottom: mono capital footnote with back link + minimal play button */}
        <figcaption id={fnId} className="relative z-20 flex items-end justify-between gap-3 pt-1">
          <div className="grid min-w-0 flex-1 *:[grid-area:1/1]">
            {/* Phantom full text reserves final height so the typing intro causes zero layout shift */}
            <p
              aria-hidden="true"
              className="invisible pointer-events-none font-mono text-[11px] leading-[1.6] tracking-[0.03em] uppercase select-none sm:text-[12px]"
            >
              {fullFootnoteText}
              <span className="ml-1.5 inline-block size-5 align-middle" />
            </p>
            <p
              className={cn(
                "font-mono text-[11px] leading-[1.6] tracking-[0.03em] text-[#24201c] uppercase transition-colors sm:text-[12px]",
                (asteriskHot || fnFlash) && "underline decoration-(--wf-accent) decoration-[1.5px] underline-offset-4",
              )}
            >
              <span className="sr-only">{fullFootnoteText}</span>
              <span ref={fnTextRef} aria-hidden="true">
                {fullFootnoteText}
              </span>
              <span
                ref={fnCursorRef}
                aria-hidden="true"
                style={{ opacity: 0 }}
                className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[0.15em] bg-(--wf-accent)"
              />
              <a
                ref={backLinkRef}
                href={`#${fnRefId}`}
                onClick={handleBackClick}
                aria-label="Back to reference asterisk"
                className="relative ml-1.5 inline-flex size-5 items-center justify-center rounded align-middle text-[#57534e] outline-none transition-[color,opacity] duration-150 after:absolute after:top-1/2 after:left-1/2 after:min-h-[44px] after:min-w-[44px] after:-translate-x-1/2 after:-translate-y-1/2 after:content-[''] hover:text-[#141210] focus-visible:text-[#141210] focus-visible:ring-2 focus-visible:ring-[#c2410c] focus-visible:ring-offset-1 focus-visible:ring-offset-white motion-reduce:transition-none"
              >
                <CornerUpLeft aria-hidden="true" className="size-3" strokeWidth={2.25} />
              </a>
            </p>
          </div>

          <button
            type="button"
            onClick={() => void togglePlay()}
            aria-label={isPlaying ? "Pause selected clip" : `Play selected clip, ${clipDuration.toFixed(1)} seconds`}
            aria-pressed={isPlaying}
            className="relative flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#141210]/15 bg-white text-[#141210] outline-none transition-[transform,background-color,border-color] duration-150 after:absolute after:top-1/2 after:left-1/2 after:min-h-[44px] after:min-w-[44px] after:-translate-x-1/2 after:-translate-y-1/2 after:content-[''] hover:border-[#141210]/30 hover:bg-[#f5f4f2] active:scale-95 focus-visible:ring-2 focus-visible:ring-[#c2410c] focus-visible:ring-offset-2 focus-visible:ring-offset-white motion-reduce:transition-none"
          >
            {isPlaying ? (
              <Pause aria-hidden="true" className="size-3.5" fill="currentColor" strokeWidth={0} />
            ) : (
              <Play aria-hidden="true" className="size-3.5 translate-x-[0.5px]" fill="currentColor" strokeWidth={0} />
            )}
          </button>
        </figcaption>

        <span role="status" aria-live="polite" className="sr-only">
          {announcement}
        </span>
      </div>
    </figure>
  );
}
