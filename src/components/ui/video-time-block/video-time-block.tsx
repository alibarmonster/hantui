"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ComponentProps,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, ArrowUp, Eye, EyeOff, Pause, Play, RotateCcw, RotateCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { duration as motionDuration, ease } from "@/lib/motion";
import {
  clamp,
  computeBlockMetrics,
  computeBlockPolygons,
  computeSlicePlane,
  computeTrackFences,
  DEFAULT_ANGLE,
  DEFAULT_DURATION,
  dragDeltaToScrubDelta,
  easeOutCubic,
  formatTime,
  frameIndexAtTime,
  MAX_ANGLE,
  MIN_ANGLE,
  nearestTrackTime,
  pointsToPolygonPath,
  r2,
  SLICE_SEEK_THROTTLE_MS,
  TRACK_DRAW_MS,
  type TrackFenceGeometry,
  type TrackSample,
} from "@/lib/video-time-block/geometry";
import { createDefaultClips, type ProceduralClip } from "@/lib/video-time-block/scenes";

/** One sampled point along a tracked subject over the video's timeline. */
export interface VideoTimeTrackPoint extends TrackSample {
  /** Timestamp in seconds along the clip duration (`0` to `duration`). */
  t: number;
  /** Normalized horizontal subject position on the video frame (`0` left to `1` right). */
  x: number;
  /** Normalized vertical subject position on the video frame (`0` top to `1` bottom). */
  y: number;
  /** Confidence or presence score (`0` to `1`) controlling the track fence height. */
  value: number;
}

/** One detected or searched entity rendered as a standing glass fence above the time block. */
export interface VideoTimeTrack {
  /** Stable identifier for this track. */
  id: string;
  /** Human-readable label shown on the floating pill and in the accessible track list. */
  label: string;
  /** Accent color (hex or CSS color) for the track curve, glass fence tint and subject reticle. */
  color: string;
  /** Ordered time-series samples defining where the subject moves and how sure the match is. */
  points: readonly VideoTimeTrackPoint[];
}

/** One clip entry displayed in the skewed bottom shelf row. */
export interface VideoTimeClip {
  /** Unique identifier for this clip. */
  id: string;
  /** Short accessible title for the clip. */
  title: string;
  /** Duration of the clip in seconds. */
  duration: number;
  /** Optional video URL for this clip. */
  src?: string;
  /** Optional array of frame image URLs or data URIs spanning `duration`. */
  frames?: readonly string[];
  /** Optional poster image URL or data URI shown in the shelf and prompt bar thumbnail. */
  poster?: string;
  /** Optional tracks displayed when this clip is analyzed. */
  tracks?: readonly VideoTimeTrack[];
  /** Optional suggested query for this clip. */
  prompt?: string;
}

/** Visual lifecycle state of the Video Time Block stage. */
export type VideoTimeBlockState = "empty" | "ready" | "processing" | "done" | "error";

export interface VideoTimeBlockProps extends Omit<ComponentProps<"section">, "children" | "title"> {
  /** Video source URL played on the front face of the block. */
  src?: string;
  /** Ordered frame image URLs or data URIs spanning `duration`; used when `src` is omitted and for instant slice previews. */
  frames?: readonly string[];
  /** Poster image URL or data URI shown before playback and inside the prompt bar thumbnail. */
  poster?: string;
  /** Total duration of the clip in seconds. @default 8 */
  duration?: number;
  /** Controlled playback and scrub position in seconds. */
  time?: number;
  /** Initial playback position in seconds when uncontrolled. @default 0 */
  defaultTime?: number;
  /** Called whenever the scrub or playback time is committed by user interaction or state change. */
  onTimeChange?: (time: number) => void;
  /** Tracked subjects drawn as curved standing glass fences on top of the extruded block. */
  tracks?: readonly VideoTimeTrack[];
  /** Controlled visual stage (`"empty"`, `"ready"`, `"processing"`, `"done"`, or `"error"`). */
  state?: VideoTimeBlockState;
  /** Initial visual stage when uncontrolled. Defaults to `"done"` so `<VideoTimeBlock />` renders a complete block out of the box. @default "done" */
  defaultState?: VideoTimeBlockState;
  /** Called when an uncontrolled block transitions between stages. */
  onStateChange?: (state: VideoTimeBlockState) => void;
  /** Controlled or initial prompt text shown in the query bar. */
  prompt?: string;
  /** Placeholder text inside the query input. @default "Ask your footage anything..." */
  placeholder?: string;
  /** Called when the user submits a prompt query. */
  onPromptSubmit?: (prompt: string) => void;
  /** Clips displayed along the skewed bottom shelf row. Defaults to six built-in procedural scenes. */
  clips?: readonly VideoTimeClip[];
  /** Called when a clip from the bottom shelf is selected. */
  onClipSelect?: (clip: VideoTimeClip) => void;
  /** Controlled horizontal viewing angle in degrees (`20` to `50`). */
  angle?: number;
  /** Initial horizontal viewing angle in degrees when uncontrolled (`20` to `50`). @default 34 */
  defaultAngle?: number;
  /** Called when the viewing angle changes via drag or keyboard controls. */
  onAngleChange?: (angle: number) => void;
  /** Optional eyebrow or brand mark rendered above the title. */
  eyebrow?: ReactNode;
  /** Optional display heading rendered above the prompt bar. */
  title?: ReactNode;
  /** Message displayed in the `"error"` state. @default "Could not index this footage. Try another query or clip." */
  errorMessage?: string;
  /** Deterministic seed for built-in procedural demo clips. @default 1 */
  seed?: number;
}

interface HoverSliceState {
  t: number;
  trackId: string;
}

interface FlyingCardState {
  id: number;
  poster: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

interface FenceDomHandles {
  group: SVGGElement | null;
  pastFill: SVGPathElement | null;
  pastStroke: SVGPathElement | null;
  futureFill: SVGPathElement | null;
  futureStroke: SVGPathElement | null;
  tether: SVGLineElement | null;
  activeTop: SVGCircleElement | null;
  activeBase: SVGCircleElement | null;
  reticleOuter: SVGCircleElement | null;
  reticleInner: SVGCircleElement | null;
}

/** A plain picture: clips may be data URIs or any URL the consumer passes. */
function Still(props: ComponentProps<"img">) {
  // eslint-disable-next-line @next/next/no-img-element -- plain img keeps the component framework-agnostic
  return <img alt="" draggable={false} {...props} />;
}

/** Finds a fence's moving parts from its group, because children mount before the group does. */
function readFence(group: SVGGElement): FenceDomHandles {
  const part = <T extends SVGElement>(name: string) => group.querySelector<T>(`[data-fence="${name}"]`);
  return {
    group,
    pastFill: part("pastFill"),
    pastStroke: part("pastStroke"),
    futureFill: part("futureFill"),
    futureStroke: part("futureStroke"),
    tether: part("tether"),
    activeTop: part("activeTop"),
    activeBase: part("activeBase"),
    reticleOuter: part("reticleOuter"),
    reticleInner: part("reticleInner"),
  };
}

const PROCESSING_AUTO_MS = 1350;
const SHELF_SPEED_PX = 16;
const SHELF_CARD_STEP_DESKTOP = 62;
const SHELF_CARD_STEP_MOBILE = 52;

function toVideoTimeClip(clip: ProceduralClip): VideoTimeClip {
  return {
    id: clip.id,
    title: clip.title,
    duration: clip.duration,
    frames: clip.frames,
    poster: clip.poster,
    tracks: clip.tracks.map((tr) => ({
      id: tr.id,
      label: tr.label,
      color: tr.color,
      points: tr.points,
    })),
    prompt: clip.prompt,
  };
}

/**
 * Turns a video clip into a 3D extruded block of time: the front face displays the current frame,
 * depth represents every moment ahead, already-seen footage becomes a translucent glass outline,
 * and searched entities rise across the top face as curved glass fences with slice previews.
 */
export function VideoTimeBlock({
  src,
  frames,
  poster,
  duration: durationProp,
  time: timeProp,
  defaultTime = 0,
  onTimeChange,
  tracks: tracksProp,
  state: stateProp,
  defaultState = "done",
  onStateChange,
  prompt: promptProp,
  placeholder = "Ask your footage anything...",
  onPromptSubmit,
  clips: clipsProp,
  onClipSelect,
  angle: angleProp,
  defaultAngle = DEFAULT_ANGLE,
  onAngleChange,
  eyebrow,
  title,
  errorMessage = "Could not index this footage. Try another query or clip.",
  seed = 1,
  className,
  ...props
}: VideoTimeBlockProps) {
  const uid = useId().replace(/:/g, "");

  // Built-in seeded procedural clips (zero external media, deterministic on SSR & client)
  const defaultClips = useMemo(() => createDefaultClips(seed).map(toVideoTimeClip), [seed]);
  const shelfClips = clipsProp ?? defaultClips;

  // Uncontrolled internal states
  const [selectedClipId, setSelectedClipId] = useState<string>(() => shelfClips[0]?.id ?? "harbor-boats");
  const [internalState, setInternalState] = useState<VideoTimeBlockState>(defaultState);
  const [internalAngle, setInternalAngle] = useState<number>(() => clamp(defaultAngle, MIN_ANGLE, MAX_ANGLE));
  const [internalTime, setInternalTime] = useState<number>(() => Math.max(0, defaultTime));
  const [promptEdit, setPromptEdit] = useState<{
    base: string | undefined;
    clipId: string;
    value: string;
  } | null>(null);
  const [hiddenTrackIds, setHiddenTrackIds] = useState<readonly string[]>([]);
  const [hoveredSlice, setHoveredSlice] = useState<HoverSliceState | null>(null);
  const [playing, setPlaying] = useState<boolean>(false);
  const [hasAutoStarted, setHasAutoStarted] = useState<boolean>(false);
  const [announcement, setAnnouncement] = useState<string>("");
  const [containerWidth, setContainerWidth] = useState<number>(760);
  const [flyingCard, setFlyingCard] = useState<FlyingCardState | null>(null);

  // Resolve active clip & media sources
  const selectedClip = useMemo(
    () => shelfClips.find((c) => c.id === selectedClipId) ?? shelfClips[0],
    [shelfClips, selectedClipId],
  );

  const activeState = stateProp ?? internalState;
  const activeSrc = src ?? selectedClip?.src;
  const activeFrames = useMemo(
    () => frames ?? selectedClip?.frames ?? defaultClips[0]?.frames ?? [],
    [frames, selectedClip, defaultClips],
  );
  const activePoster = poster ?? selectedClip?.poster ?? activeFrames[0] ?? "";
  const activeDuration = Math.max(
    0.5,
    durationProp ?? selectedClip?.duration ?? DEFAULT_DURATION,
  );
  const activeAngle = clamp(angleProp ?? internalAngle, MIN_ANGLE, MAX_ANGLE);
  const activeTracks = useMemo(() => {
    const raw = tracksProp ?? selectedClip?.tracks ?? defaultClips[0]?.tracks ?? [];
    return containerWidth < 520 ? raw.slice(0, 2) : raw;
  }, [tracksProp, selectedClip, defaultClips, containerWidth]);

  const visibleTracks = useMemo(
    () => activeTracks.filter((tr) => !hiddenTrackIds.includes(tr.id)),
    [activeTracks, hiddenTrackIds],
  );

  const displayTime = clamp(timeProp ?? internalTime, 0, activeDuration);
  const basePromptText =
    promptProp ?? (activeState === "empty" ? "" : (selectedClip?.prompt ?? "Follow both boats"));
  const promptInputValue =
    promptEdit && promptEdit.base === promptProp && promptEdit.clipId === selectedClipId
      ? promptEdit.value
      : basePromptText;

  // Derived 3D layout metrics and projected geometries
  const extrusion = activeState === "ready" ? 0 : activeState === "processing" ? 0.56 : 1;
  const metrics = useMemo(
    () => computeBlockMetrics(containerWidth, activeAngle, extrusion),
    [containerWidth, activeAngle, extrusion],
  );
  const blockPolys = useMemo(
    () => computeBlockPolygons(metrics, activeDuration, displayTime),
    [metrics, activeDuration, displayTime],
  );
  const trackFences = useMemo(
    () =>
      activeState === "done" || activeState === "processing"
        ? computeTrackFences(visibleTracks, metrics, activeDuration, displayTime)
        : [],
    [activeState, visibleTracks, metrics, activeDuration, displayTime],
  );
  const allTrackSummaries = useMemo(
    () => computeTrackFences(activeTracks, metrics, activeDuration, displayTime),
    [activeTracks, metrics, activeDuration, displayTime],
  );
  const slicePlane = useMemo(
    () =>
      hoveredSlice && activeState === "done"
        ? computeSlicePlane(visibleTracks, metrics, activeDuration, hoveredSlice.t, displayTime)
        : null,
    [hoveredSlice, activeState, visibleTracks, metrics, activeDuration, displayTime],
  );

  // DOM refs (never read/written during render)
  const rootRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const promptThumbRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const sliceVideoRef = useRef<HTMLVideoElement>(null);
  const frontImgRef = useRef<HTMLImageElement>(null);
  const frontFaceRef = useRef<HTMLDivElement>(null);
  const solidTopRef = useRef<HTMLDivElement>(null);
  const solidRightRef = useRef<HTMLDivElement>(null);
  const glassFrontRef = useRef<HTMLDivElement>(null);
  const glassTopRef = useRef<HTMLDivElement>(null);
  const glassRightRef = useRef<HTMLDivElement>(null);
  const glassLeftLineRef = useRef<SVGLineElement>(null);
  const scanBeamRef = useRef<HTMLDivElement>(null);
  const shelfTrackRef = useRef<HTMLDivElement>(null);
  const scrubberRef = useRef<HTMLInputElement>(null);
  const timeReadoutRef = useRef<HTMLSpanElement>(null);
  const fenceDomRef = useRef<Map<string, FenceDomHandles>>(new Map());

  // Mutable animation & gesture state refs (touched only inside effects / event handlers)
  const playTimeRef = useRef<number>(displayTime);
  const lastFrameIdxRef = useRef<number>(-1);
  const shelfOffsetRef = useRef<number>(0);
  const shelfPausedRef = useRef<boolean>(false);
  const scanPhaseRef = useRef<number>(0);
  const drawStartRef = useRef<number>(0);
  const drawDoneRef = useRef<boolean>(true);
  const drawKeyRef = useRef<string>("");
  const lastSliceSeekRef = useRef<number>(0);
  const sliceSeekTimerRef = useRef<number | null>(null);
  const flyCounterRef = useRef<number>(0);
  const wakeLoopRef = useRef<(() => void) | null>(null);
  const dragRef = useRef<{
    mode: "scrub" | "turn";
    pointerId: number;
    startX: number;
    startY: number;
    startTime: number;
    startAngle: number;
    engaged: boolean;
  } | null>(null);

  const onTimeChangeRef = useRef(onTimeChange);
  const onStateChangeRef = useRef(onStateChange);
  const onAngleChangeRef = useRef(onAngleChange);

  useEffect(() => {
    onTimeChangeRef.current = onTimeChange;
    onStateChangeRef.current = onStateChange;
    onAngleChangeRef.current = onAngleChange;
  }, [onTimeChange, onStateChange, onAngleChange]);

  // Sync playTimeRef, video element and uncontrolled range slider when committed displayTime updates
  useEffect(() => {
    playTimeRef.current = displayTime;
    if (scrubberRef.current) {
      scrubberRef.current.value = displayTime.toFixed(2);
      scrubberRef.current.setAttribute(
        "aria-valuetext",
        `${formatTime(displayTime)} of ${formatTime(activeDuration)}`,
      );
    }
    const vid = videoRef.current;
    if (vid && activeSrc && vid.readyState >= 1 && Math.abs(vid.currentTime - displayTime) > 0.12) {
      vid.currentTime = displayTime;
    }
  }, [displayTime, activeSrc, activeDuration]);

  // Observe container width for responsive 3D prism scaling (down to 360px)
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[entries.length - 1]?.contentRect.width;
      if (w && w > 0) setContainerWidth(Math.round(w));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Gentle auto-play on mount in ready/done when motion is not reduced and time is uncontrolled
  useEffect(() => {
    if (hasAutoStarted || timeProp !== undefined) return;
    if (activeState !== "ready" && activeState !== "done") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) return;
    const timer = window.setTimeout(() => {
      setHasAutoStarted(true);
      setPlaying(true);
    }, 320);
    return () => window.clearTimeout(timer);
  }, [activeState, hasAutoStarted, timeProp]);

  // Auto-finish uncontrolled "processing" stage after the scan light sweeps across the block
  useEffect(() => {
    if (stateProp !== undefined || activeState !== "processing") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const delay = mq.matches ? 120 : PROCESSING_AUTO_MS;
    const timer = window.setTimeout(() => {
      setInternalState("done");
      onStateChangeRef.current?.("done");
      setAnnouncement(
        `Analysis complete. Found ${activeTracks.length} ${activeTracks.length === 1 ? "track" : "tracks"}.`,
      );
    }, delay);
    return () => window.clearTimeout(timer);
  }, [stateProp, activeState, activeTracks.length]);

  // Throttle HTMLVideoElement slice preview seeking to at most once per 150ms when no frames are passed
  useEffect(() => {
    if (!hoveredSlice || activeFrames.length > 0 || !activeSrc) return;
    const targetT = clamp(hoveredSlice.t, 0, activeDuration);
    const seek = () => {
      const v = sliceVideoRef.current;
      if (!v || v.readyState < 1) return;
      lastSliceSeekRef.current = performance.now();
      if (Math.abs(v.currentTime - targetT) > 0.04) {
        v.currentTime = targetT;
      }
    };
    const elapsed = performance.now() - lastSliceSeekRef.current;
    if (elapsed >= SLICE_SEEK_THROTTLE_MS) {
      seek();
      return;
    }
    if (sliceSeekTimerRef.current !== null) window.clearTimeout(sliceSeekTimerRef.current);
    sliceSeekTimerRef.current = window.setTimeout(() => {
      sliceSeekTimerRef.current = null;
      seek();
    }, SLICE_SEEK_THROTTLE_MS - elapsed);
    return () => {
      if (sliceSeekTimerRef.current !== null) {
        window.clearTimeout(sliceSeekTimerRef.current);
        sliceSeekTimerRef.current = null;
      }
    };
  }, [hoveredSlice, activeFrames.length, activeSrc, activeDuration]);

  // Track-set signature to trigger 700ms draw-on when entering done or adding tracks
  const trackDrawSignature = useMemo(
    () => (activeState === "done" ? visibleTracks.map((t) => t.id).join("|") : ""),
    [activeState, visibleTracks],
  );

  // Sync HTMLVideoElement play/pause state with `playing`
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !activeSrc) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (playing && !reduced && (activeState === "ready" || activeState === "done")) {
      void v.play().catch(() => {});
    } else {
      v.pause();
    }
  }, [playing, activeSrc, activeState]);

  // Single rAF loop: drives playback DOM updates, processing scan beam, 700ms track draw-on, and shelf drift.
  // Pauses automatically when offscreen, when tab is hidden, under reduced motion, or when everything is still.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const reducedMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0;
    let lastNow = 0;
    let inView = false;

    if (trackDrawSignature && trackDrawSignature !== drawKeyRef.current) {
      drawKeyRef.current = trackDrawSignature;
      if (reducedMq.matches) {
        drawDoneRef.current = true;
      } else {
        drawStartRef.current = performance.now();
        drawDoneRef.current = false;
      }
    } else if (!trackDrawSignature) {
      drawKeyRef.current = "";
      drawDoneRef.current = true;
    }

    const shelfStep = metrics.compact ? SHELF_CARD_STEP_MOBILE : SHELF_CARD_STEP_DESKTOP;
    const shelfPeriod = Math.max(1, shelfClips.length * shelfStep);
    const hw = metrics.width / 2;
    const hh = metrics.height / 2;
    const hd = metrics.depth / 2;

    const applyTimeVisuals = (t: number) => {
      const scrubU = clamp(t / activeDuration, 0, 1);
      const frontZ = activeState === "ready" ? hd : r2(hd - scrubU * metrics.depth);

      if (frontFaceRef.current) {
        frontFaceRef.current.style.transform = `translate3d(${r2(-hw)}px, ${r2(-hh)}px, ${frontZ}px)`;
      }
      if (activeState !== "ready") {
        const pct = r2(scrubU * 100);
        const invPct = r2((1 - scrubU) * 100);
        const showGlass = scrubU > 0.005 ? "1" : "0";
        if (solidTopRef.current) solidTopRef.current.style.clipPath = `inset(0 0 ${pct}% 0)`;
        if (solidRightRef.current) solidRightRef.current.style.clipPath = `inset(0 0 0 ${pct}%)`;
        if (glassFrontRef.current) glassFrontRef.current.style.opacity = showGlass;
        if (glassTopRef.current) {
          glassTopRef.current.style.clipPath = `inset(${invPct}% 0 0 0)`;
          glassTopRef.current.style.opacity = showGlass;
        }
        if (glassRightRef.current) {
          glassRightRef.current.style.clipPath = `inset(0 ${invPct}% 0 0)`;
          glassRightRef.current.style.opacity = showGlass;
        }
        if (glassLeftLineRef.current) {
          const poly = computeBlockPolygons(metrics, activeDuration, t);
          glassLeftLineRef.current.setAttribute("x1", String(poly.glassLeftEdge[0].x));
          glassLeftLineRef.current.setAttribute("y1", String(poly.glassLeftEdge[0].y));
          glassLeftLineRef.current.setAttribute("x2", String(poly.glassLeftEdge[1].x));
          glassLeftLineRef.current.setAttribute("y2", String(poly.glassLeftEdge[1].y));
          glassLeftLineRef.current.style.opacity = showGlass;
        }
      }

      if (activeFrames.length > 0 && frontImgRef.current) {
        const idx = frameIndexAtTime(t, activeDuration, activeFrames.length);
        if (idx !== lastFrameIdxRef.current) {
          lastFrameIdxRef.current = idx;
          frontImgRef.current.src = activeFrames[idx];
        }
      }

      if (scrubberRef.current) {
        scrubberRef.current.value = t.toFixed(2);
        scrubberRef.current.setAttribute(
          "aria-valuetext",
          `${formatTime(t)} of ${formatTime(activeDuration)}`,
        );
      }
      if (timeReadoutRef.current) {
        timeReadoutRef.current.textContent = `${formatTime(t)} / ${formatTime(activeDuration, false)}`;
      }

      if (activeState === "done" && visibleTracks.length > 0) {
        const updatedFences = computeTrackFences(visibleTracks, metrics, activeDuration, t);
        for (const f of updatedFences) {
          const h = fenceDomRef.current.get(f.id);
          if (!h) continue;
          if (h.pastFill) h.pastFill.setAttribute("d", f.pastFillPath);
          if (h.pastStroke) h.pastStroke.setAttribute("d", f.pastStrokePath);
          if (h.futureFill) h.futureFill.setAttribute("d", f.futureFillPath);
          if (h.futureStroke) h.futureStroke.setAttribute("d", f.futureStrokePath);
          if (h.tether) {
            h.tether.setAttribute("x1", String(f.activeTop.x));
            h.tether.setAttribute("y1", String(f.activeTop.y));
            h.tether.setAttribute("x2", String(f.reticle.x));
            h.tether.setAttribute("y2", String(f.reticle.y));
          }
          if (h.activeTop) {
            h.activeTop.setAttribute("cx", String(f.activeTop.x));
            h.activeTop.setAttribute("cy", String(f.activeTop.y));
          }
          if (h.activeBase) {
            h.activeBase.setAttribute("cx", String(f.activeBase.x));
            h.activeBase.setAttribute("cy", String(f.activeBase.y));
          }
          if (h.reticleOuter) {
            h.reticleOuter.setAttribute("cx", String(f.reticle.x));
            h.reticleOuter.setAttribute("cy", String(f.reticle.y));
          }
          if (h.reticleInner) {
            h.reticleInner.setAttribute("cx", String(f.reticle.x));
            h.reticleInner.setAttribute("cy", String(f.reticle.y));
          }
        }
      }
    };

    const applyDrawProgress = (p: number) => {
      const eased = easeOutCubic(p);
      const rightClip = r2((1 - eased) * 100);
      for (const [, h] of fenceDomRef.current) {
        if (!h.group) continue;
        h.group.style.clipPath = p >= 0.999 ? "" : `inset(0 ${rightClip}% 0 0)`;
        h.group.style.opacity = p >= 0.999 ? "" : String(r2(0.15 + 0.85 * eased));
      }
    };

    const needsAnimation = () => {
      if (reducedMq.matches) return false;
      const isPlayingUncontrolled =
        playing && timeProp === undefined && (activeState === "ready" || activeState === "done");
      const isScanning = activeState === "processing";
      const isDrawing = !drawDoneRef.current && activeState === "done";
      const isShelfDrifting = shelfClips.length > 0 && !shelfPausedRef.current && activeState === "empty";
      return isPlayingUncontrolled || isScanning || isDrawing || isShelfDrifting;
    };

    const step = (now: number) => {
      raf = 0;
      if (!inView || document.hidden || !needsAnimation()) return;

      const dt = lastNow ? Math.min(0.05, (now - lastNow) / 1000) : 0;
      lastNow = now;

      // 1. Playback advancement (zero React state updates per frame)
      if (playing && timeProp === undefined && (activeState === "ready" || activeState === "done")) {
        const vid = videoRef.current;
        if (vid && activeSrc && !vid.paused && Number.isFinite(vid.currentTime)) {
          playTimeRef.current = clamp(vid.currentTime, 0, activeDuration);
        } else {
          let next = playTimeRef.current + dt;
          if (next >= activeDuration) next -= activeDuration;
          playTimeRef.current = next;
        }
        applyTimeVisuals(playTimeRef.current);
      }

      // 2. Processing scan light sweep across block depth
      if (activeState === "processing" && scanBeamRef.current) {
        scanPhaseRef.current = (scanPhaseRef.current + dt * 0.72) % 1;
        const scanZ = r2(hd - scanPhaseRef.current * metrics.depth);
        const edgeFade = Math.sin(scanPhaseRef.current * Math.PI);
        scanBeamRef.current.style.transform = `translate3d(${r2(-hw)}px, ${r2(-hh)}px, ${scanZ}px)`;
        scanBeamRef.current.style.opacity = String(r2(0.25 + 0.65 * edgeFade));
      }

      // 3. 700ms track draw-on reveal
      if (!drawDoneRef.current && activeState === "done") {
        const elapsed = now - drawStartRef.current;
        const p = clamp(elapsed / TRACK_DRAW_MS, 0, 1);
        applyDrawProgress(p);
        if (p >= 1) drawDoneRef.current = true;
      }

      // 4. Slow leftward bottom clip shelf drift in empty state
      if (shelfClips.length > 0 && !shelfPausedRef.current && activeState === "empty" && shelfTrackRef.current) {
        shelfOffsetRef.current = (shelfOffsetRef.current + dt * SHELF_SPEED_PX) % shelfPeriod;
        shelfTrackRef.current.style.transform = `translate3d(${r2(-shelfOffsetRef.current)}px, 0, 0)`;
      }

      if (needsAnimation()) {
        raf = requestAnimationFrame(step);
      }
    };

    const wake = () => {
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      lastNow = 0;
      if (reducedMq.matches) {
        drawDoneRef.current = true;
        applyDrawProgress(1);
        return;
      }
      if (inView && !document.hidden && needsAnimation()) {
        raf = requestAnimationFrame(step);
      }
    };

    if (!drawDoneRef.current && !reducedMq.matches) {
      applyDrawProgress(0);
    } else {
      applyDrawProgress(1);
    }

    // Playback moves the DOM without React, so put it back in step whenever playing, state or layout changes.
    lastFrameIdxRef.current = -1;
    applyTimeVisuals(playTimeRef.current);

    wakeLoopRef.current = wake;

    const io = new IntersectionObserver(
      (entries) => {
        inView = entries[entries.length - 1]?.isIntersecting ?? true;
        wake();
      },
      { rootMargin: "120px" },
    );
    io.observe(root);
    document.addEventListener("visibilitychange", wake);
    reducedMq.addEventListener("change", wake);

    return () => {
      wakeLoopRef.current = null;
      if (raf) cancelAnimationFrame(raf);
      io.disconnect();
      document.removeEventListener("visibilitychange", wake);
      reducedMq.removeEventListener("change", wake);
    };
  }, [
    playing,
    timeProp,
    activeState,
    activeDuration,
    activeFrames,
    activeSrc,
    metrics,
    visibleTracks,
    shelfClips.length,
    trackDrawSignature,
  ]);

  // Helpers to commit time, angle, and state cleanly
  const commitTime = useCallback(
    (next: number, announceText?: string) => {
      const clamped = r2(clamp(next, 0, activeDuration));
      playTimeRef.current = clamped;
      if (timeProp === undefined) setInternalTime(clamped);
      onTimeChangeRef.current?.(clamped);
      if (announceText) setAnnouncement(announceText);
    },
    [activeDuration, timeProp],
  );

  const commitAngle = useCallback(
    (next: number, announceText?: string) => {
      const clamped = Math.round(clamp(next, MIN_ANGLE, MAX_ANGLE));
      if (angleProp === undefined) setInternalAngle(clamped);
      onAngleChangeRef.current?.(clamped);
      if (announceText) setAnnouncement(announceText);
    },
    [angleProp],
  );

  const commitState = useCallback(
    (next: VideoTimeBlockState) => {
      if (stateProp === undefined) setInternalState(next);
      onStateChangeRef.current?.(next);
    },
    [stateProp],
  );

  const togglePlayback = () => {
    if (playing) {
      commitTime(playTimeRef.current, `Playback paused at ${formatTime(playTimeRef.current)}.`);
    } else {
      setAnnouncement("Playback started.");
    }
    setPlaying(!playing);
  };

  const handlePromptSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = promptInputValue.trim();
    if (!trimmed) return;
    onPromptSubmit?.(trimmed);
    if (stateProp === undefined) {
      if (activeState === "empty") {
        commitState("ready");
        setAnnouncement(`Loaded ${selectedClip?.title ?? "clip"}.`);
      } else {
        commitState("processing");
        setHoveredSlice(null);
        setAnnouncement(`Analyzing footage for ${trimmed}.`);
      }
    }
  };

  const handleClipPick = (clip: VideoTimeClip, buttonEl: HTMLButtonElement) => {
    const rootEl = rootRef.current;
    const thumbEl = promptThumbRef.current;
    const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!reduced && rootEl) {
      const rootRect = rootEl.getBoundingClientRect();
      const btnRect = buttonEl.getBoundingClientRect();
      const targetRect = thumbEl?.getBoundingClientRect();
      const fromX = r2(btnRect.left - rootRect.left + btnRect.width / 2);
      const fromY = r2(btnRect.top - rootRect.top + btnRect.height / 2);
      const toX = r2(
        targetRect ? targetRect.left - rootRect.left + targetRect.width / 2 : rootRect.width / 2 - 132,
      );
      const toY = r2(targetRect ? targetRect.top - rootRect.top + targetRect.height / 2 : 120);
      flyCounterRef.current += 1;
      setFlyingCard({
        id: flyCounterRef.current,
        poster: clip.poster ?? clip.frames?.[0] ?? activePoster,
        fromX,
        fromY,
        toX,
        toY,
      });
    }

    setSelectedClipId(clip.id);
    setHiddenTrackIds([]);
    setHoveredSlice(null);
    setPlaying(false);
    commitTime(0);
    if (clip.prompt) {
      setPromptEdit({ base: promptProp, clipId: clip.id, value: clip.prompt });
    }
    onClipSelect?.(clip);
    if (stateProp === undefined) {
      commitState("ready");
    }
    setAnnouncement(`Loaded ${clip.title}, ${formatTime(clip.duration, false)}.`);
  };

  const toggleTrackVisibility = (track: VideoTimeTrack) => {
    setHiddenTrackIds((prev) => {
      const hiding = !prev.includes(track.id);
      setAnnouncement(hiding ? `${track.label} hidden.` : `${track.label} shown.`);
      if (hiding && hoveredSlice?.trackId === track.id) setHoveredSlice(null);
      return hiding ? [...prev, track.id] : prev.filter((id) => id !== track.id);
    });
  };

  const jumpToTime = (t: number, label?: string, score?: number) => {
    setPlaying(false);
    const desc =
      label !== undefined && score !== undefined
        ? `Jumped to ${formatTime(t)}, ${label} at ${Math.round(score * 100)}%.`
        : `Jumped to ${formatTime(t)}.`;
    commitTime(t, desc);
  };

  // Stage pointer drag: scrub along timeline face (or on mobile), or turn angle (20..50 deg)
  const handleStagePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (activeState === "empty") return;
    if ((event.target as HTMLElement).closest("button, input, a")) return;

    const target = event.target as HTMLElement;
    const isScrubZone = Boolean(target.closest("[data-scrub-zone]"));
    const mode: "scrub" | "turn" = metrics.compact || isScrubZone ? "scrub" : "turn";

    dragRef.current = {
      mode,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startTime: playTimeRef.current,
      startAngle: activeAngle,
      engaged: false,
    };
  };

  const handleStagePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;

    if (!drag.engaged) {
      // Allow vertical touch page scrolling cleanly before horizontal drag locks in
      if (Math.hypot(dx, dy) < 6) return;
      if (event.pointerType === "touch" && Math.abs(dy) > Math.abs(dx) * 1.15) {
        dragRef.current = null;
        return;
      }
      drag.engaged = true;
      setPlaying(false);
      stageRef.current?.setPointerCapture(event.pointerId);
    }

    if (drag.mode === "scrub") {
      const deltaU = metrics.compact
        ? dx / Math.max(120, metrics.stageWidth * 0.65)
        : dragDeltaToScrubDelta(dx, dy, metrics);
      commitTime(drag.startTime + deltaU * activeDuration);
    } else {
      commitAngle(drag.startAngle + dx * 0.16);
    }
  };

  const handleStagePointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (drag.engaged) {
      if (stageRef.current?.hasPointerCapture(event.pointerId)) {
        stageRef.current.releasePointerCapture(event.pointerId);
      }
      if (drag.mode === "scrub") {
        setAnnouncement(`Scrubbed to ${formatTime(playTimeRef.current)}.`);
      } else {
        setAnnouncement(`Viewing angle ${Math.round(activeAngle)} degrees.`);
      }
    }
    dragRef.current = null;
  };

  const handleFencePointerMove = (fence: TrackFenceGeometry, event: ReactPointerEvent<SVGPathElement>) => {
    const stageEl = stageRef.current;
    if (!stageEl || dragRef.current?.engaged) return;
    const rect = stageEl.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    const hit = nearestTrackTime(fence, px, py);
    setHoveredSlice({ t: hit.t, trackId: fence.id });
  };

  const handleFenceClick = (fence: TrackFenceGeometry, event: ReactMouseEvent<SVGPathElement>) => {
    event.stopPropagation();
    const stageEl = stageRef.current;
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    const hit = nearestTrackTime(fence, event.clientX - rect.left, event.clientY - rect.top);
    jumpToTime(hit.t, fence.label, hit.value);
  };

  const handleScrubberChange = (event: ChangeEvent<HTMLInputElement>) => {
    const next = Number.parseFloat(event.target.value);
    if (!Number.isFinite(next)) return;
    setPlaying(false);
    commitTime(next);
  };

  const handleScrubberKeyUp = (event: KeyboardEvent<HTMLInputElement>) => {
    if (["ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"].includes(event.key)) {
      setAnnouncement(`Scrubbed to ${formatTime(playTimeRef.current)}.`);
    }
  };

  // Current static frame index for SSR and non-playing state
  const currentFrameSrc =
    activeFrames.length > 0
      ? activeFrames[frameIndexAtTime(displayTime, activeDuration, activeFrames.length)]
      : activePoster;

  const sliceFrameSrc =
    slicePlane && activeFrames.length > 0
      ? activeFrames[frameIndexAtTime(slicePlane.t, activeDuration, activeFrames.length)]
      : activePoster;

  const primarySliceMarker = slicePlane
    ? (slicePlane.markers.find((mk) => mk.id === hoveredSlice?.trackId) ?? slicePlane.markers[0])
    : undefined;

  const scrubPct = r2(blockPolys.scrubU * 100);
  const invScrubPct = r2((1 - blockPolys.scrubU) * 100);
  const showGlassOutline = blockPolys.scrubU > 0.005 && activeState !== "ready";
  const hw = r2(metrics.width / 2);
  const hh = r2(metrics.height / 2);
  const hd = r2(metrics.depth / 2);
  const frontZ = activeState === "ready" ? hd : blockPolys.frontZ;

  // Duplicate shelf items once so leftward drift wraps seamlessly
  const repeatedShelf = useMemo(
    () =>
      shelfClips.length > 0
        ? [
            ...shelfClips.map((c, idx) => ({ clip: c, key: `a-${c.id}-${idx}`, duplicate: false })),
            ...shelfClips.map((c, idx) => ({ clip: c, key: `b-${c.id}-${idx}`, duplicate: true })),
          ]
        : [],
    [shelfClips],
  );

  // Subtle architectural down-right diagonal stripes matching our proven layout
  const backdropStyle = useMemo(
    () => ({
      backgroundImage:
        "repeating-linear-gradient(-36deg, transparent 0px, transparent 34px, var(--vtb-stripe) 34px, var(--vtb-stripe) 64px)",
    }),
    [],
  );

  // Preview card coordinates clamped safely inside the stage
  const sliceCardPos = useMemo(() => {
    if (!slicePlane) return null;
    const cardW = metrics.compact ? 140 : 168;
    const cardH = metrics.compact ? 116 : 132;
    const left = r2(clamp(slicePlane.cardAnchor.x - cardW * 1.05, 10, metrics.stageWidth - cardW - 10));
    const top = r2(clamp(slicePlane.cardAnchor.y - cardH * 0.35, 8, metrics.stageHeight - cardH - 12));
    return { left, top, width: cardW, height: cardH };
  }, [slicePlane, metrics]);

  const inputId = `${uid}-query`;
  const scrubberId = `${uid}-scrubber`;
  const isEmpty = activeState === "empty";

  return (
    <section
      ref={rootRef}
      aria-label="Video time block"
      className={cn(
        "relative isolate flex w-full flex-col overflow-hidden rounded-2xl border border-border",
        "bg-[#efeeec] text-foreground dark:bg-[#151312]",
        "[--vtb-stripe:rgba(28,25,23,0.016)] dark:[--vtb-stripe:rgba(255,255,255,0.02)]",
        "[--vtb-top-a:#ffffff] [--vtb-top-b:#f8f7f5] dark:[--vtb-top-a:#312c29] dark:[--vtb-top-b:#272320]",
        "[--vtb-side-a:#edeae6] [--vtb-side-b:#e4e1dc] dark:[--vtb-side-a:#231f1c] dark:[--vtb-side-b:#1c1916]",
        "[--vtb-side-line:#d8d4ce] dark:[--vtb-side-line:#46403b]",
        "[--vtb-rim:#ffffff] dark:[--vtb-rim:#544d47]",
        className,
      )}
      style={backdropStyle}
      {...props}
    >
      {/* Single polite announcement region updated only on discrete actions */}
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {/* Optional Eyebrow + Display Title */}
      {(eyebrow || title) && (
        <header className="relative z-20 mx-auto flex max-w-xl flex-col items-center px-4 pt-6 text-center sm:pt-8">
          {eyebrow ? (
            <div className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              {eyebrow}
            </div>
          ) : null}
          {title ? (
            <h2 className="text-xl font-normal tracking-[-0.02em] text-foreground sm:text-[28px] sm:leading-tight">
              {title}
            </h2>
          ) : null}
        </header>
      )}

      {/* Flying clip card animation when choosing a clip from the bottom shelf */}
      <AnimatePresence>
        {flyingCard ? (
          <motion.div
            key={flyingCard.id}
            aria-hidden="true"
            initial={{
              x: flyingCard.fromX - 42,
              y: flyingCard.fromY - 28,
              scale: 1,
              rotateY: -30,
              opacity: 0.96,
            }}
            animate={{
              x: flyingCard.toX - 18,
              y: flyingCard.toY - 12,
              scale: 0.44,
              rotateY: 0,
              opacity: 0,
            }}
            transition={{ duration: motionDuration.slow, ease: ease.out }}
            onAnimationComplete={() => setFlyingCard(null)}
            className="pointer-events-none absolute top-0 left-0 z-40 h-14 w-21 overflow-hidden rounded-md border-2 border-white shadow-lg"
          >
            <Still src={flyingCard.poster} alt="" className="size-full object-cover" />
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Query Prompt Bar (centered in empty state, docked compactly above the block otherwise) */}
      <div
        className={cn(
          "relative z-20 mx-auto w-full px-4 transition-transform duration-300 ease-out motion-reduce:transition-none",
          isEmpty ? "my-16 max-w-[428px] sm:my-24" : "mt-4 max-w-[388px] sm:mt-5",
        )}
      >
        <form
          onSubmit={handlePromptSubmit}
          aria-label="Video footage query"
          className="flex items-center gap-2 rounded-xl border border-border/90 bg-background p-1.5 shadow-sm transition-shadow focus-within:ring-2 focus-within:ring-ring dark:bg-card"
        >
          {!isEmpty ? (
            <div
              ref={promptThumbRef}
              className="relative h-7 w-10 shrink-0 overflow-hidden rounded-md border border-border bg-muted"
            >
              {activePoster ? (
                <Still
                  src={activePoster}
                  alt=""
                  className="size-full object-cover"
                  draggable={false}
                />
              ) : null}
            </div>
          ) : null}

          <label htmlFor={inputId} className="sr-only">
            Footage search prompt
          </label>
          <input
            id={inputId}
            type="text"
            value={promptInputValue}
            onChange={(event) =>
              setPromptEdit({ base: promptProp, clipId: selectedClipId, value: event.target.value })
            }
            placeholder={placeholder}
            className="min-h-9 min-w-0 flex-1 bg-transparent px-2 text-sm text-foreground outline-none placeholder:text-muted-foreground"
          />

          <button
            type="submit"
            aria-label="Run footage query"
            disabled={!promptInputValue.trim()}
            className="relative inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-foreground text-background transition-opacity after:absolute after:-inset-1.5 hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ArrowUp className="size-4" aria-hidden="true" />
          </button>
        </form>
      </div>

      {/* Main 3D Time Block Stage */}
      {!isEmpty ? (
        <div
          ref={stageRef}
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerEnd}
          onPointerCancel={handleStagePointerEnd}
          onPointerLeave={() => setHoveredSlice(null)}
          className={cn(
            "relative z-10 mx-auto mt-3 w-full touch-pan-y select-none sm:mt-0",
            activeState === "done" || activeState === "ready" ? "cursor-grab active:cursor-grabbing" : "",
          )}
          style={{
            height: metrics.stageHeight,
            perspective: `${metrics.perspective}px`,
            perspectiveOrigin: `${metrics.pivotX}px ${metrics.pivotY}px`,
          }}
        >
          {/* Decorative CSS 3D Prism (aria-hidden; all semantic info lives in real DOM below) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute [transform-style:preserve-3d] transition-transform duration-200 ease-out motion-reduce:transition-none"
            style={{
              left: metrics.pivotX,
              top: metrics.pivotY,
              transform: `rotateX(${-metrics.pitch}deg) rotateY(${-metrics.angle}deg)`,
            }}
          >
            {/* Floor shadow directly beneath the prism */}
            <div
              className="absolute rounded-[2px] bg-stone-900/12 blur-[5px] dark:bg-black/45"
              style={{
                width: metrics.width,
                height: metrics.depth,
                transformOrigin: "0 0 0",
                transform: `translate3d(${r2(-hw + (metrics.compact ? 14 : 22))}px, ${r2(hh + 4)}px, ${r2(-hd - (metrics.compact ? 12 : 20))}px) rotateX(90deg)`,
              }}
            />

            {/* Solid Top Roof Plane (clipped from front back to frontZ using clip-path only) */}
            <div
              ref={solidTopRef}
              data-scrub-zone="true"
              className="pointer-events-auto absolute cursor-ew-resize border border-(--vtb-side-line)"
              style={{
                width: metrics.width,
                height: metrics.depth,
                transformOrigin: "0 0 0",
                transform: `translate3d(${-hw}px, ${-hh}px, ${-hd}px) rotateX(90deg)`,
                background: "linear-gradient(15deg, var(--vtb-top-a) 0%, var(--vtb-top-b) 100%)",
                clipPath: activeState === "ready" ? undefined : `inset(0 0 ${scrubPct}% 0)`,
                opacity: activeState === "error" ? 0.45 : 1,
              }}
            />

            {/* Solid Right Side Plane with equal time-step lines derived from duration */}
            <div
              ref={solidRightRef}
              data-scrub-zone="true"
              className="pointer-events-auto absolute cursor-ew-resize overflow-hidden border border-(--vtb-side-line)"
              style={{
                width: metrics.depth,
                height: metrics.height,
                transformOrigin: "0 0 0",
                transform: `translate3d(${hw}px, ${-hh}px, ${hd}px) rotateY(90deg)`,
                background: "linear-gradient(90deg, var(--vtb-side-a) 0%, var(--vtb-side-b) 100%)",
                clipPath: activeState === "ready" ? undefined : `inset(0 0 0 ${scrubPct}%)`,
                opacity: activeState === "error" ? 0.45 : 1,
              }}
            >
              {activeState !== "ready"
                ? blockPolys.steps.map((step, idx) => (
                    <span
                      key={step.t}
                      className="absolute top-0 bottom-0"
                      style={{
                        left: `${r2(step.u * 100)}%`,
                        width: idx % 2 === 0 ? `${r2((1 / Math.max(1, blockPolys.steps.length + 1)) * 100)}%` : "1px",
                        borderLeft: `${step.major ? 1 : 0.75}px solid var(--vtb-side-line)`,
                        backgroundColor: idx % 2 === 0 ? "rgba(28, 25, 23, 0.028)" : "transparent",
                        opacity: step.major ? 0.85 : 0.55,
                      }}
                    />
                  ))
                : null}
            </div>

            {/* Active Front Video / Frame Plane sliding along Z as time advances */}
            <div
              ref={frontFaceRef}
              className="pointer-events-auto absolute overflow-hidden bg-stone-900 shadow-sm"
              style={{
                width: metrics.width,
                height: metrics.height,
                transformOrigin: "0 0 0",
                transform: `translate3d(${-hw}px, ${-hh}px, ${frontZ}px)`,
                border: "2.5px solid var(--vtb-rim)",
                outline: "1px solid var(--vtb-side-line)",
                opacity: activeState === "error" ? 0.52 : 1,
              }}
            >
              {activeSrc ? (
                <video
                  ref={videoRef}
                  src={activeSrc}
                  poster={activePoster || undefined}
                  muted
                  playsInline
                  loop
                  preload="auto"
                  className="size-full object-cover"
                />
              ) : (
                <Still
                  ref={frontImgRef}
                  src={currentFrameSrc}
                  alt=""
                  draggable={false}
                  className="size-full object-cover"
                />
              )}
            </div>

            {/* Processing Scan Light Plane sweeping through the extruding prism */}
            {activeState === "processing" ? (
              <div
                ref={scanBeamRef}
                className="pointer-events-none absolute border border-amber-500/70 bg-amber-400/18 dark:border-amber-300/70 dark:bg-amber-300/16"
                style={{
                  width: metrics.width,
                  height: metrics.height,
                  transformOrigin: "0 0 0",
                  transform: `translate3d(${-hw}px, ${-hh}px, ${r2(hd * 0.25)}px)`,
                }}
              />
            ) : null}

            {/* Already-Seen Glass Outline Box (0..time) */}
            {activeState !== "ready" ? (
              <>
                <div
                  ref={glassTopRef}
                  className="pointer-events-none absolute border border-stone-900/22 bg-white/25 dark:border-stone-100/32 dark:bg-white/6"
                  style={{
                    width: metrics.width,
                    height: metrics.depth,
                    transformOrigin: "0 0 0",
                    transform: `translate3d(${-hw}px, ${-hh}px, ${-hd}px) rotateX(90deg)`,
                    clipPath: `inset(${invScrubPct}% 0 0 0)`,
                    opacity: showGlassOutline ? 1 : 0,
                  }}
                />
                <div
                  ref={glassRightRef}
                  className="pointer-events-none absolute border border-stone-900/22 bg-white/20 dark:border-stone-100/32 dark:bg-white/5"
                  style={{
                    width: metrics.depth,
                    height: metrics.height,
                    transformOrigin: "0 0 0",
                    transform: `translate3d(${hw}px, ${-hh}px, ${hd}px) rotateY(90deg)`,
                    clipPath: `inset(0 ${invScrubPct}% 0 0)`,
                    opacity: showGlassOutline ? 1 : 0,
                  }}
                >
                  {blockPolys.steps.map((step) => (
                    <span
                      key={`g-${step.t}`}
                      className="absolute top-0 bottom-0 border-l border-dashed border-stone-900/20 dark:border-stone-100/22"
                      style={{ left: `${r2(step.u * 100)}%` }}
                    />
                  ))}
                </div>
                <div
                  ref={glassFrontRef}
                  className="pointer-events-none absolute border border-stone-900/28 bg-white/12 dark:border-stone-100/38 dark:bg-white/4"
                  style={{
                    width: metrics.width,
                    height: metrics.height,
                    transformOrigin: "0 0 0",
                    transform: `translate3d(${-hw}px, ${-hh}px, ${hd}px)`,
                    opacity: showGlassOutline ? 1 : 0,
                  }}
                />
              </>
            ) : null}
          </div>

          {/* Mathematically Matched 3D-Projected SVG Layer: Glass Wireframe Rail, Curved Track Fences & Slice Blade */}
          <svg
            aria-hidden="true"
            width={metrics.stageWidth}
            height={metrics.stageHeight}
            viewBox={`0 0 ${metrics.stageWidth} ${metrics.stageHeight}`}
            className="pointer-events-none absolute inset-0 overflow-visible"
          >
            <defs>
              {trackFences.map((fence) => (
                <g key={`defs-${fence.id}`}>
                  <linearGradient id={`${uid}-fg-${fence.id}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={fence.color} stopOpacity="0.44" />
                    <stop offset="65%" stopColor={fence.color} stopOpacity="0.15" />
                    <stop offset="100%" stopColor={fence.color} stopOpacity="0.04" />
                  </linearGradient>
                  <linearGradient id={`${uid}-fgp-${fence.id}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={fence.color} stopOpacity="0.14" />
                    <stop offset="100%" stopColor={fence.color} stopOpacity="0.02" />
                  </linearGradient>
                </g>
              ))}
            </defs>

            {/* Hidden bottom-left dashed wireframe rail of the glass outline */}
            {activeState !== "ready" ? (
              <line
                ref={glassLeftLineRef}
                x1={blockPolys.glassLeftEdge[0].x}
                y1={blockPolys.glassLeftEdge[0].y}
                x2={blockPolys.glassLeftEdge[1].x}
                y2={blockPolys.glassLeftEdge[1].y}
                stroke="currentColor"
                strokeOpacity="0.26"
                strokeWidth="1"
                strokeDasharray="3 3"
                style={{ opacity: showGlassOutline ? 1 : 0 }}
              />
            ) : null}

            {/* Curved standing glass track fences, ribs, and vertical subject drop tethers */}
            {trackFences.map((fence) => (
              <g
                key={fence.id}
                opacity={activeState === "processing" ? 0.65 : 1}
                ref={(el) => {
                  if (el) fenceDomRef.current.set(fence.id, readFence(el));
                  else fenceDomRef.current.delete(fence.id);
                }}
              >
                {/* Base trace sitting on top roof */}
                <path
                  d={fence.basePath}
                  fill="none"
                  stroke={fence.color}
                  strokeOpacity="0.34"
                  strokeWidth="1"
                />

                {/* Past faded glass fence (0..time) */}
                <path
                  data-fence="pastFill"
                  d={fence.pastFillPath}
                  fill={`url(#${uid}-fgp-${fence.id})`}
                />
                <path
                  data-fence="pastStroke"
                  d={fence.pastStrokePath}
                  fill="none"
                  stroke={fence.color}
                  strokeOpacity="0.38"
                  strokeWidth="1.4"
                  strokeDasharray="3 3"
                />

                {/* Future active glass fence (time..duration) */}
                <path
                  data-fence="futureFill"
                  d={fence.futureFillPath}
                  fill={`url(#${uid}-fg-${fence.id})`}
                />

                {/* Vertical translucent glass ribs */}
                {fence.ribs.map((rib, idx) => (
                  <line
                    key={`${fence.id}-r-${idx}`}
                    x1={rib.base.x}
                    y1={rib.base.y}
                    x2={rib.top.x}
                    y2={rib.top.y}
                    stroke={fence.color}
                    strokeOpacity={rib.past ? 0.1 : 0.24}
                    strokeWidth="0.8"
                  />
                ))}

                {/* Crisp smooth top curve */}
                <path
                  data-fence="futureStroke"
                  d={fence.futureStrokePath}
                  fill="none"
                  stroke={fence.color}
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {/* Active vertical tether dropping straight onto the subject on the front video face */}
                <line
                  data-fence="tether"
                  x1={fence.activeTop.x}
                  y1={fence.activeTop.y}
                  x2={fence.reticle.x}
                  y2={fence.reticle.y}
                  stroke={fence.color}
                  strokeWidth="1.2"
                  strokeOpacity="0.84"
                />
                <circle
                  data-fence="activeTop"
                  cx={fence.activeTop.x}
                  cy={fence.activeTop.y}
                  r="3.4"
                  fill={fence.color}
                  stroke="var(--background)"
                  strokeWidth="1.5"
                />
                <circle
                  data-fence="activeBase"
                  cx={fence.activeBase.x}
                  cy={fence.activeBase.y}
                  r="2"
                  fill={fence.color}
                  fillOpacity="0.85"
                />
                <circle
                  data-fence="reticleOuter"
                  cx={fence.reticle.x}
                  cy={fence.reticle.y}
                  r="4.8"
                  fill={fence.color}
                  fillOpacity="0.22"
                  stroke={fence.color}
                  strokeWidth="1.4"
                />
                <circle
                  data-fence="reticleInner"
                  cx={fence.reticle.x}
                  cy={fence.reticle.y}
                  r="2"
                  fill="var(--background)"
                />

                {/* Interactive hover & click hit zone over this glass fence */}
                {activeState === "done" ? (
                  <path
                    d={fence.hitPath}
                    fill="transparent"
                    className="pointer-events-auto cursor-pointer"
                    onPointerMove={(event) => handleFencePointerMove(fence, event)}
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={(event) => handleFenceClick(fence, event)}
                  />
                ) : null}
              </g>
            ))}

            {/* Standing Hovered Time Slice Plane */}
            {slicePlane && primarySliceMarker ? (
              <g>
                {slicePlane.inGlassZone ? (
                  <path
                    d={pointsToPolygonPath(slicePlane.fullFrame)}
                    fill={primarySliceMarker.color}
                    fillOpacity="0.06"
                    stroke={primarySliceMarker.color}
                    strokeWidth="1.1"
                    strokeDasharray="3 2"
                  />
                ) : null}
                <path
                  d={pointsToPolygonPath(slicePlane.roofBlade)}
                  fill={primarySliceMarker.color}
                  fillOpacity="0.11"
                  stroke={primarySliceMarker.color}
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
                <line
                  x1={slicePlane.sideEdge[0].x}
                  y1={slicePlane.sideEdge[0].y}
                  x2={slicePlane.sideEdge[1].x}
                  y2={slicePlane.sideEdge[1].y}
                  stroke={primarySliceMarker.color}
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
                {slicePlane.markers.map((mk) => (
                  <g key={`sm-${mk.id}`}>
                    <line
                      x1={mk.base.x}
                      y1={mk.base.y}
                      x2={mk.point.x}
                      y2={mk.point.y}
                      stroke={mk.color}
                      strokeWidth="1.4"
                      strokeDasharray="2 2"
                    />
                    <circle
                      cx={mk.point.x}
                      cy={mk.point.y}
                      r="4.4"
                      fill={mk.color}
                      stroke="var(--background)"
                      strokeWidth="1.6"
                    />
                  </g>
                ))}
                {sliceCardPos ? (
                  <>
                    <line
                      x1={r2(sliceCardPos.left + sliceCardPos.width)}
                      y1={r2(sliceCardPos.top + sliceCardPos.height * 0.45)}
                      x2={slicePlane.roofBlade[0].x}
                      y2={slicePlane.roofBlade[0].y}
                      stroke={primarySliceMarker.color}
                      strokeWidth="1.1"
                      strokeDasharray="2.5 2.5"
                      strokeOpacity="0.78"
                    />
                    <circle
                      cx={slicePlane.roofBlade[0].x}
                      cy={slicePlane.roofBlade[0].y}
                      r="2.8"
                      fill={primarySliceMarker.color}
                    />
                  </>
                ) : null}
              </g>
            ) : null}
          </svg>

          {/* Real DOM Floating Track Toggle Pills positioned cleanly above each fence crest */}
          {activeState === "done" && allTrackSummaries.length > 0 ? (
            <div className="pointer-events-none absolute inset-0 z-20">
              {allTrackSummaries.map((tr) => {
                const isVisible = !hiddenTrackIds.includes(tr.id);
                const left = r2(clamp(tr.labelAnchor.x, 48, metrics.stageWidth - 48));
                const top = r2(clamp(tr.labelAnchor.y - 12, 14, metrics.stageHeight - 40));
                const sourceTrack = activeTracks.find((item) => item.id === tr.id);
                if (!sourceTrack) return null;

                return (
                  <button
                    key={tr.id}
                    type="button"
                    aria-pressed={isVisible}
                    aria-label={`${tr.label}, active ${formatTime(tr.range[0], false)} to ${formatTime(tr.range[1], false)}, peak ${Math.round(tr.peak.value * 100)}%. ${isVisible ? "Hide track" : "Show track"}.`}
                    onClick={() => toggleTrackVisibility(sourceTrack)}
                    onPointerEnter={() => {
                      if (isVisible) setHoveredSlice({ t: tr.peak.t, trackId: tr.id });
                    }}
                    onFocus={() => {
                      if (isVisible) setHoveredSlice({ t: tr.peak.t, trackId: tr.id });
                    }}
                    onBlur={() => setHoveredSlice(null)}
                    className={cn(
                      "pointer-events-auto absolute inline-flex -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium shadow-sm transition-opacity after:absolute after:-inset-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                      isVisible
                        ? "bg-foreground text-background hover:opacity-90"
                        : "border border-border bg-background/85 text-muted-foreground line-through opacity-75 hover:opacity-100 dark:bg-card/85",
                    )}
                    style={{ left, top }}
                  >
                    <span
                      aria-hidden="true"
                      className="size-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: tr.color, opacity: isVisible ? 1 : 0.4 }}
                    />
                    <span className="whitespace-nowrap">{tr.label}</span>
                  </button>
                );
              })}
            </div>
          ) : null}

          {/* Floating Slice Preview Card (appears on track hover or focus) */}
          {slicePlane && sliceCardPos && primarySliceMarker ? (
            <div
              className="pointer-events-none absolute z-30 rounded-xl border border-border bg-background p-1.5 shadow-md dark:bg-card"
              style={{
                left: sliceCardPos.left,
                top: sliceCardPos.top,
                width: sliceCardPos.width,
              }}
            >
              <div className="aspect-[16/10] w-full overflow-hidden rounded-md bg-muted">
                {activeFrames.length > 0 ? (
                  <Still
                    src={sliceFrameSrc}
                    alt=""
                    className="size-full object-cover"
                    draggable={false}
                  />
                ) : activeSrc ? (
                  <video
                    ref={sliceVideoRef}
                    src={activeSrc}
                    muted
                    playsInline
                    preload="metadata"
                    className="size-full object-cover"
                  />
                ) : null}
              </div>
              <div className="mt-1.5 flex items-center justify-between px-0.5 font-mono text-[10px] font-semibold tabular-nums">
                <span className="text-foreground">{formatTime(slicePlane.t)}</span>
                <span style={{ color: primarySliceMarker.color }}>
                  {Math.round(primarySliceMarker.value * 100)}%
                </span>
              </div>
              <p className="truncate px-0.5 text-[10px] text-muted-foreground">
                {primarySliceMarker.label} · Click to jump
              </p>
            </div>
          ) : null}

          {/* Error Banner Overlay */}
          {activeState === "error" ? (
            <div
              role="alert"
              className="absolute inset-x-4 bottom-4 z-30 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-background/95 px-3.5 py-2.5 text-xs text-foreground shadow-md dark:bg-card/95"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="size-4 shrink-0 text-destructive-text" aria-hidden="true" />
                <span>{errorMessage}</span>
              </div>
              {stateProp === undefined ? (
                <button
                  type="button"
                  onClick={() => {
                    commitState("ready");
                    setAnnouncement("Ready to run another query.");
                  }}
                  className="min-h-11 shrink-0 cursor-pointer rounded-md border border-border bg-muted px-3 text-xs font-medium text-foreground hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Retry
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Accessible Playback, Timeline Scrubber & Track Range List */}
      {!isEmpty ? (
        <div className="relative z-20 mx-auto mb-3 flex w-full max-w-[500px] flex-col gap-2 px-4">
          <div className="flex items-center gap-2 rounded-xl border border-border/90 bg-background/95 px-2 py-1 shadow-xs dark:bg-card/95">
            <button
              type="button"
              onClick={togglePlayback}
              aria-pressed={playing}
              aria-label={playing ? "Pause playback" : "Play clip"}
              className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-foreground text-background transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              {playing ? (
                <Pause className="size-4" aria-hidden="true" />
              ) : (
                <Play className="size-4 translate-x-px" aria-hidden="true" />
              )}
            </button>

            <label htmlFor={scrubberId} className="sr-only">
              Timeline scrubber
            </label>
            <input
              ref={scrubberRef}
              id={scrubberId}
              type="range"
              min={0}
              max={activeDuration}
              step={0.1}
              defaultValue={displayTime}
              onChange={handleScrubberChange}
              onKeyUp={handleScrubberKeyUp}
              aria-label="Timeline scrubber"
              aria-valuetext={`${formatTime(displayTime)} of ${formatTime(activeDuration)}`}
              className="h-11 min-w-0 flex-1 cursor-pointer accent-foreground focus-visible:ring-2 focus-visible:ring-ring"
            />

            <span
              ref={timeReadoutRef}
              className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground"
            >
              {`${formatTime(displayTime)} / ${formatTime(activeDuration, false)}`}
            </span>

            {/* Keyboard-accessible angle rotation controls */}
            <div className="hidden items-center gap-0.5 border-l border-border pl-1.5 sm:flex">
              <button
                type="button"
                aria-label="Turn block flatter"
                disabled={activeAngle <= MIN_ANGLE}
                onClick={() =>
                  commitAngle(activeAngle - 5, `Viewing angle ${Math.max(MIN_ANGLE, Math.round(activeAngle - 5))} degrees.`)
                }
                className="relative inline-flex size-9 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors after:absolute after:-inset-1 hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-35"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
              </button>
              <span className="w-7 text-center font-mono text-[10px] tabular-nums text-muted-foreground">
                {Math.round(activeAngle)}°
              </span>
              <button
                type="button"
                aria-label="Turn block steeper"
                disabled={activeAngle >= MAX_ANGLE}
                onClick={() =>
                  commitAngle(activeAngle + 5, `Viewing angle ${Math.min(MAX_ANGLE, Math.round(activeAngle + 5))} degrees.`)
                }
                className="relative inline-flex size-9 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors after:absolute after:-inset-1 hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-35"
              >
                <RotateCw className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Accessible Track List with time ranges & keyboard jump-to-peak */}
          {activeState === "done" && allTrackSummaries.length > 0 ? (
            <ul
              aria-label="Detected tracks"
              className="flex flex-wrap items-center justify-center gap-1.5"
            >
              {allTrackSummaries.map((tr) => {
                const isVisible = !hiddenTrackIds.includes(tr.id);
                const sourceTrack = activeTracks.find((item) => item.id === tr.id);
                if (!sourceTrack) return null;

                return (
                  <li
                    key={`row-${tr.id}`}
                    className="inline-flex items-center overflow-hidden rounded-lg border border-border/80 bg-background/85 text-[11px] dark:bg-card/85"
                  >
                    <button
                      type="button"
                      aria-label={`${tr.label}, ${formatTime(tr.range[0], false)} to ${formatTime(tr.range[1], false)}. Jump to its peak.`}
                      onClick={() => jumpToTime(tr.peak.t, tr.label, tr.peak.value)}
                      onFocus={() => isVisible && setHoveredSlice({ t: tr.peak.t, trackId: tr.id })}
                      onBlur={() => setHoveredSlice(null)}
                      className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 px-2.5 text-left transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                    >
                      <span
                        aria-hidden="true"
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: tr.color, opacity: isVisible ? 1 : 0.35 }}
                      />
                      <span className={cn("font-medium text-foreground", !isVisible && "line-through opacity-60")}>
                        {tr.label}
                      </span>
                      <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
                        {formatTime(tr.range[0], false)}-{formatTime(tr.range[1], false)}
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={isVisible}
                      aria-label={isVisible ? `Hide ${tr.label}` : `Show ${tr.label}`}
                      onClick={() => toggleTrackVisibility(sourceTrack)}
                      className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center border-l border-border/70 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                    >
                      {isVisible ? (
                        <Eye className="size-3.5" aria-hidden="true" />
                      ) : (
                        <EyeOff className="size-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
      ) : null}

      {/* Skewed Bottom Clip Shelf Row (stands like angled plates, drifts smoothly in empty state) */}
      {shelfClips.length > 0 ? (
        <div
          role="region"
          aria-label="Footage clips"
          onPointerEnter={() => {
            shelfPausedRef.current = true;
          }}
          onPointerLeave={() => {
            shelfPausedRef.current = false;
            wakeLoopRef.current?.();
          }}
          onFocus={() => {
            shelfPausedRef.current = true;
          }}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
              shelfPausedRef.current = false;
              wakeLoopRef.current?.();
            }
          }}
          className="relative z-10 mt-auto h-[66px] w-full overflow-hidden pt-2 sm:h-[78px]"
        >
          <div
            ref={shelfTrackRef}
            className="flex items-end pl-3 will-change-transform"
            style={{ width: "max-content" }}
          >
            {repeatedShelf.map(({ clip, key, duplicate }) => {
              const isSelected = clip.id === selectedClip?.id && !isEmpty;
              const thumb = clip.poster ?? clip.frames?.[0] ?? "";
              return (
                <button
                  key={key}
                  type="button"
                  tabIndex={duplicate ? -1 : 0}
                  aria-hidden={duplicate || undefined}
                  aria-current={isSelected && !duplicate ? "true" : undefined}
                  aria-label={
                    duplicate ? undefined : `Load ${clip.title}, ${formatTime(clip.duration, false)}`
                  }
                  onClick={(event) => handleClipPick(clip, event.currentTarget)}
                  className={cn(
                    "group relative -mr-4 h-14 w-21 shrink-0 cursor-pointer rounded-[4px] border-2 border-(--vtb-rim) bg-muted shadow-md transition-transform duration-200 ease-out hover:z-20 hover:-translate-y-2.5 focus-visible:z-20 focus-visible:-translate-y-2.5 focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none sm:-mr-5 sm:h-16 sm:w-24",
                    isSelected && "ring-2 ring-primary/80",
                  )}
                  style={{
                    transform: "perspective(600px) rotateX(-16deg) rotateY(-36deg) skewY(12deg)",
                  }}
                >
                  {thumb ? (
                    <Still
                      src={thumb}
                      alt=""
                      draggable={false}
                      className="size-full rounded-[2px] object-cover"
                    />
                  ) : null}
                  <span className="sr-only">{clip.title}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </section>
  );
}
