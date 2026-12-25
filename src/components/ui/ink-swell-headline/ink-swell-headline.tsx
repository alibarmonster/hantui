"use client";

import {
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type Ref,
} from "react";
import { ease } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** Heading or block element tag supported by `InkSwellHeadline`. */
export type InkSwellTag = "h1" | "h2" | "h3" | "h4" | "p" | "div" | "span";

/** Imperative controls exposed through the component `ref`. */
export interface InkSwellHeadlineHandle {
  /** Cancels any active pass or hover pulse and replays the three beats from the start. */
  replay: () => void;
}

/** Props for {@link InkSwellHeadline}. */
export interface InkSwellHeadlineProps
  extends Omit<ComponentPropsWithoutRef<"h2">, "children" | "ref"> {
  /** Headline copy. Explicit line breaks (`\n`) are preserved. @default "Many hands.\nOne table.\nRoom for\nyou" */
  children?: string;
  /** Semantic element rendered as the root. @default "h2" */
  as?: InkSwellTag;
  /** Colored rim glow around letters under the wave. Defaults to terracotta on light themes and lime on dark themes. */
  glow?: string;
  /** Ink swell intensity and final weight gain, from 0 (subtle) to 1 (heavy). @default 0.6 */
  spread?: number;
  /** Total animation length in seconds. Mobile viewports (<640px) play 30% faster. @default 2.4 */
  duration?: number;
  /** When playback starts automatically. Ignored when `progress` is set. @default "view" */
  trigger?: "view" | "mount" | "manual";
  /** Scrubbed normalized timeline position (0–1). Overrides `trigger` when defined. */
  progress?: number;
  /** Send one small ink swell out from the hovered letter after the headline finishes. @default true */
  hoverSwell?: boolean;
  /** Optional imperative handle exposing `replay()`. */
  ref?: Ref<InkSwellHeadlineHandle>;
}

const DEFAULT_TEXT = "Many hands.\nOne table.\nRoom for\nyou";

/** Beat boundaries in normalized time (defaults correspond to 0–0.9s, 0.9–1.9s, 1.9–2.4s at 2.4s). */
const WAVE_START = 0.28;
const WAVE_END = 0.92;
const RISE_LINE_STAGGER = 0.11 / 2.4;
const RISE_CHAR_STAGGER = 0.018 / 2.4;
const RISE_CHAR_SPAN = 0.44 / 2.4;
const RISE_TILT_SPAN = 0.5 / 2.4;
const MAX_LINE_TILT_DEG = 2.8;
const HOVER_DURATION_MS = 680;
const HOVER_COOLDOWN_MS = 240;

interface CharMetric {
  left: number;
  top: number;
  width: number;
  height: number;
  line: number;
  index: number;
  cx: number;
  cy: number;
  char: string;
}

interface LineMetric {
  width: number;
  height: number;
  top: number;
  chars: CharMetric[];
}

interface FontWeightInfo {
  variable: boolean;
  hasNativeBold: boolean;
  startWeight: number;
  endWeight: number;
}

interface FilterGeometry {
  width: number;
  height: number;
  fontSize: number;
  pad: number;
  coreBlur: number;
  coreSlope: number;
  coreIntercept: number;
  rimBlur: number;
  rimSlope: number;
  rimIntercept: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function cubicBezierY(x: number, p1x: number, p1y: number, p2x: number, p2y: number): number {
  const t0 = clamp(x, 0, 1);
  if (t0 === 0 || t0 === 1) return t0;
  let lo = 0;
  let hi = 1;
  let t = t0;
  for (let i = 0; i < 10; i++) {
    const inv = 1 - t;
    const cx = 3 * inv * inv * t * p1x + 3 * inv * t * t * p2x + t * t * t;
    if (Math.abs(cx - t0) < 0.001) break;
    if (cx < t0) lo = t;
    else hi = t;
    t = (lo + hi) * 0.5;
  }
  const inv = 1 - t;
  return 3 * inv * inv * t * p1y + 3 * inv * t * t * p2y + t * t * t;
}

const easeOutCurve = (t: number) =>
  cubicBezierY(t, ease.out[0], ease.out[1], ease.out[2], ease.out[3]);

const easeInOutCurve = (t: number) =>
  cubicBezierY(t, ease.inOut[0], ease.inOut[1], ease.inOut[2], ease.inOut[3]);

function splitGraphemes(text: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    return Array.from(
      new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text),
      (s) => s.segment,
    );
  }
  return Array.from(text);
}

function normalizeFamily(raw: string): string {
  return raw.trim().replace(/^["']|["']$/g, "").toLowerCase();
}

function measureFontBoldDelta(computed: CSSStyleDeclaration): boolean {
  if (typeof document === "undefined") return false;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  const size = Math.max(24, Math.min(72, parseFloat(computed.fontSize) || 48));
  const family = computed.fontFamily;
  const sample = "Hamburgefonstiv";
  ctx.font = `400 ${size}px ${family}`;
  const w400 = ctx.measureText(sample).width;
  ctx.font = `700 ${size}px ${family}`;
  const w700 = ctx.measureText(sample).width;
  return Math.abs(w700 - w400) > 1.2;
}

function detectFontWeightInfo(el: HTMLElement, spread: number): FontWeightInfo {
  const computed = window.getComputedStyle(el);
  const families = computed.fontFamily.split(",").map(normalizeFamily).filter(Boolean);
  let minW = Number.POSITIVE_INFINITY;
  let maxW = 0;
  let foundVariable = false;

  if (typeof document !== "undefined" && "fonts" in document) {
    for (const face of document.fonts) {
      if (face.status !== "loaded") continue;
      const fam = normalizeFamily(face.family);
      if (!families.some((f) => f === fam || fam.includes(f) || f.includes(fam))) continue;
      const parts = face.weight.trim().split(/\s+/);
      if (parts.length === 2) {
        const a = Number(parts[0]);
        const b = Number(parts[1]);
        if (Number.isFinite(a) && Number.isFinite(b) && b > a) {
          foundVariable = true;
          minW = Math.min(minW, a);
          maxW = Math.max(maxW, b);
        }
      }
    }
  }

  if (foundVariable && Number.isFinite(minW) && maxW > minW) {
    const startWeight = clamp(minW <= 300 ? 350 : 400, minW, maxW);
    const target = Math.round(startWeight + 230 + spread * 240);
    const endWeight = clamp(target, startWeight, Math.min(900, maxW));
    return { variable: true, hasNativeBold: true, startWeight, endWeight };
  }

  const hasNativeBold = measureFontBoldDelta(computed);
  return {
    variable: false,
    hasNativeBold,
    startWeight: 400,
    endWeight: 700,
  };
}

function computeFilterGeometry(
  fontSize: number,
  width: number,
  height: number,
  spread: number,
): FilterGeometry {
  const s = clamp(spread, 0, 1);
  const k = 0.72 + s * 0.56;
  const coreBlur = Math.max(0.85, Math.min(4.2, fontSize * 0.025 * k));
  const rimBlur = Math.max(1.8, Math.min(11, fontSize * 0.068 * k));
  const pad = Math.ceil(Math.max(24, rimBlur * 3.1));
  return {
    width: Math.max(1, Math.ceil(width)),
    height: Math.max(1, Math.ceil(height)),
    fontSize,
    pad,
    coreBlur: Number(coreBlur.toFixed(2)),
    coreSlope: Number((9.5 + s * 3.2).toFixed(2)),
    coreIntercept: Number((-2.45 - s * 0.35).toFixed(2)),
    rimBlur: Number(rimBlur.toFixed(2)),
    rimSlope: Number((5.2 + s * 1.8).toFixed(2)),
    rimIntercept: Number((-0.78 - s * 0.1).toFixed(2)),
  };
}

function setMask(el: HTMLElement | null, value: string) {
  if (!el) return;
  el.style.maskImage = value;
  el.style.setProperty("-webkit-mask-image", value);
}

/**
 * A headline that rises light, floods with wet ink from left to right and dries heavier and rounder.
 *
 * Beat 1 lifts each line from behind an invisible edge with per-letter stagger and a slight right-low
 * tilt. Beat 2 sweeps a shared wave across all lines: beneath it, letters swell and fuse through a
 * cached SVG blur-plus-threshold filter wrapped in a colored glow rim. Beat 3 dries behind the wave
 * into crisp, heavier, filter-free selectable text with zero layout shift.
 */
export function InkSwellHeadline({
  children = DEFAULT_TEXT,
  as = "h2",
  glow,
  spread = 0.6,
  duration = 2.4,
  trigger = "view",
  progress,
  hoverSwell = true,
  ref,
  className,
  style,
  onPointerMove,
  onPointerLeave,
  ...props
}: InkSwellHeadlineProps) {
  const uid = useId().replace(/:/g, "");
  const swellFilterId = `${uid}-swell`;
  const glowFilterId = `${uid}-glow`;
  const clampedSpread = clamp(spread, 0, 1);
  const safeDuration = Math.max(0.4, duration);
  const isControlled = progress !== undefined;

  const lines = useMemo(() => children.split("\n"), [children]);
  const lineChars = useMemo(() => lines.map((line) => splitGraphemes(line)), [lines]);

  const rootRef = useRef<HTMLElement>(null);
  const measureRef = useRef<HTMLSpanElement>(null);
  const thinLayerRef = useRef<HTMLSpanElement>(null);
  const finalLayerRef = useRef<HTMLSpanElement>(null);
  const glowLayerRef = useRef<HTMLSpanElement>(null);
  const swellLayerRef = useRef<HTMLSpanElement>(null);

  const lineTiltRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const charRefs = useRef<(HTMLSpanElement | null)[][]>([]);
  const metricsRef = useRef<{ lines: LineMetric[]; allChars: CharMetric[] }>({
    lines: [],
    allChars: [],
  });

  const [fontInfo, setFontInfo] = useState<FontWeightInfo>({
    variable: true,
    hasNativeBold: true,
    startWeight: 400,
    endWeight: 774,
  });
  const [filterGeom, setFilterGeom] = useState<FilterGeometry>(() =>
    computeFilterGeometry(64, 480, 280, clampedSpread),
  );
  /** The same geometry for the animation loop, so a resize never restarts it. */
  const geomRef = useRef(filterGeom);

  const engineRef = useRef<{
    replay: () => void;
    applyProgress: (u: number) => void;
    triggerHover: (clientX: number, clientY: number) => void;
    clearHover: () => void;
  } | null>(null);

  const settingsRef = useRef({
    duration: safeDuration,
    spread: clampedSpread,
    hoverSwell,
    isControlled,
    progress,
    trigger,
    fontInfo,
  });

  useEffect(() => {
    settingsRef.current = {
      duration: safeDuration,
      spread: clampedSpread,
      hoverSwell,
      isControlled,
      progress,
      trigger,
      fontInfo,
    };
  });

  useImperativeHandle(ref, () => ({
    replay: () => engineRef.current?.replay(),
  }));

  // Compute weight CSS values for the thin start and heavy final layers.
  const thinWeightStyle: CSSProperties = fontInfo.variable
    ? { fontVariationSettings: `"wght" ${fontInfo.startWeight}`, fontWeight: fontInfo.startWeight }
    : { fontWeight: fontInfo.startWeight };

  const heavyGainShadow = useMemo(() => {
    if (fontInfo.variable || fontInfo.hasNativeBold || clampedSpread <= 0) return undefined;
    const r = (0.008 + clampedSpread * 0.014).toFixed(4);
    const d = (Number(r) * 0.7).toFixed(4);
    return `${r}em 0 0 currentColor, -${r}em 0 0 currentColor, 0 ${r}em 0 currentColor, 0 -${r}em 0 currentColor, ${d}em ${d}em 0 currentColor, -${d}em ${d}em 0 currentColor, ${d}em -${d}em 0 currentColor, -${d}em -${d}em 0 currentColor`;
  }, [fontInfo.variable, fontInfo.hasNativeBold, clampedSpread]);

  const heavyWeightStyle: CSSProperties = fontInfo.variable
    ? { fontVariationSettings: `"wght" ${fontInfo.endWeight}`, fontWeight: fontInfo.endWeight }
    : { fontWeight: fontInfo.endWeight, textShadow: heavyGainShadow };

  // Measure line boxes, glyph x/y positions (kerning-accurate) and font axis once ready + on resize.
  useLayoutEffect(() => {
    const root = rootRef.current;
    const measure = measureRef.current;
    if (!root || !measure) return;

    let resizeTimer = 0;
    let cancelled = false;

    const runMeasure = () => {
      if (cancelled || !rootRef.current || !measureRef.current) return;
      const host = rootRef.current;
      const mEl = measureRef.current;
      const computed = window.getComputedStyle(host);
      const fontSize = parseFloat(computed.fontSize) || 64;
      const rootRect = host.getBoundingClientRect();

      const nextFontInfo = detectFontWeightInfo(mEl, clampedSpread);
      setFontInfo((prev) =>
        prev.variable === nextFontInfo.variable &&
        prev.hasNativeBold === nextFontInfo.hasNativeBold &&
        prev.startWeight === nextFontInfo.startWeight &&
        prev.endWeight === nextFontInfo.endWeight
          ? prev
          : nextFontInfo,
      );

      geomRef.current = computeFilterGeometry(fontSize, rootRect.width, rootRect.height, clampedSpread);
      setFilterGeom(geomRef.current);

      const lineEls = Array.from(mEl.querySelectorAll<HTMLElement>("[data-ish-mline]"));
      const nextLines: LineMetric[] = [];
      const allChars: CharMetric[] = [];
      const range = document.createRange();

      lineEls.forEach((lineEl, li) => {
        const lineRect = lineEl.getBoundingClientRect();
        const chars: CharMetric[] = [];
        const textNode = lineEl.firstChild;
        const graphemes = lineChars[li] ?? [];

        if (textNode && textNode.nodeType === Node.TEXT_NODE) {
          let offset = 0;
          graphemes.forEach((ch, ci) => {
            const len = ch.length;
            try {
              range.setStart(textNode, offset);
              range.setEnd(textNode, offset + len);
              const rect = range.getBoundingClientRect();
              const metric: CharMetric = {
                left: rect.left - lineRect.left,
                top: rect.top - lineRect.top,
                width: rect.width,
                height: rect.height || lineRect.height,
                line: li,
                index: ci,
                cx: rect.left - rootRect.left + rect.width * 0.5,
                cy: rect.top - rootRect.top + (rect.height || lineRect.height) * 0.5,
                char: ch,
              };
              chars.push(metric);
              allChars.push(metric);
            } catch {
              // Skip invalid range boundaries if text updated mid-frame.
            }
            offset += len;
          });
        }

        nextLines.push({
          width: lineRect.width,
          height: lineRect.height,
          top: lineRect.top - rootRect.top,
          chars,
        });
      });

      metricsRef.current = { lines: nextLines, allChars };

      // Position thin character slots directly over their exact final-weight positions.
      nextLines.forEach((lm, li) => {
        const refs = charRefs.current[li];
        if (!refs) return;
        lm.chars.forEach((cm, ci) => {
          const slot = refs[ci];
          if (!slot) return;
          slot.style.position = "absolute";
          slot.style.left = `${cm.left.toFixed(2)}px`;
          slot.style.top = `${cm.top.toFixed(2)}px`;
          slot.style.width = `${Math.max(0.5, cm.width).toFixed(2)}px`;
          slot.style.textAlign = "center";
        });
        const tiltEl = lineTiltRefs.current[li];
        if (tiltEl) {
          tiltEl.style.height = `${Math.max(1, lm.height).toFixed(2)}px`;
        }
      });

    };

    runMeasure();

    if (typeof document !== "undefined" && "fonts" in document) {
      document.fonts.ready.then(() => {
        if (!cancelled) runMeasure();
      });
    }

    const ro = new ResizeObserver(() => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(runMeasure, 60);
    });
    ro.observe(root);

    return () => {
      cancelled = true;
      window.clearTimeout(resizeTimer);
      ro.disconnect();
    };
  }, [lineChars, clampedSpread]);

  // Main animation engine: one rAF loop driving Rise, Swell, Dry, and Hover Swell directly via DOM.
  useEffect(() => {
    const root = rootRef.current;
    const thinLayer = thinLayerRef.current;
    const finalLayer = finalLayerRef.current;
    const glowLayer = glowLayerRef.current;
    const swellLayer = swellLayerRef.current;
    if (!root || !thinLayer || !finalLayer || !glowLayer || !swellLayer) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduceMotion = motionQuery.matches;
    let inView = false;
    let raf = 0;
    let lastTs = 0;

    type Phase = "waiting" | "playing" | "done" | "hover";
    let phase: Phase = "done";
    let elapsed = 0;
    let hasPlayedView = false;

    let hoverElapsed = 0;
    let hoverCx = 0;
    let hoverCy = 0;
    let hoverLastKey = "";
    let hoverLastTs = 0;

    const clearFilters = () => {
      glowLayer.style.filter = "";
      swellLayer.style.filter = "";
      glowLayer.style.visibility = "hidden";
      swellLayer.style.visibility = "hidden";
      glowLayer.style.opacity = "0";
      swellLayer.style.opacity = "0";
      setMask(glowLayer, "none");
      setMask(swellLayer, "none");
    };

    const showFinalClean = () => {
      clearFilters();
      thinLayer.style.visibility = "hidden";
      thinLayer.style.opacity = "0";
      setMask(thinLayer, "none");
      finalLayer.style.visibility = "visible";
      finalLayer.style.opacity = "1";
      setMask(finalLayer, "none");
      lineTiltRefs.current.forEach((el) => {
        if (el) el.style.transform = "";
      });
      charRefs.current.forEach((row) =>
        row?.forEach((el) => {
          if (el) {
            el.style.transform = "";
            el.style.opacity = "";
          }
        }),
      );
    };

    const applyRiseTransforms = (u: number) => {
      const lineCount = lineChars.length;
      for (let li = 0; li < lineCount; li++) {
        const lineStart = li * RISE_LINE_STAGGER;
        const tiltT = clamp((u - lineStart) / RISE_TILT_SPAN, 0, 1);
        const tiltDeg = (1 - easeOutCurve(tiltT)) * MAX_LINE_TILT_DEG;
        const tiltEl = lineTiltRefs.current[li];
        if (tiltEl) {
          tiltEl.style.transform = tiltDeg > 0.02 ? `rotate(${tiltDeg.toFixed(2)}deg)` : "";
        }

        const chars = charRefs.current[li];
        if (!chars) continue;
        for (let ci = 0; ci < chars.length; ci++) {
          const el = chars[ci];
          if (!el) continue;
          const charStart = lineStart + ci * RISE_CHAR_STAGGER;
          const ct = clamp((u - charStart) / RISE_CHAR_SPAN, 0, 1);
          const eased = easeOutCurve(ct);
          const yPct = (1 - eased) * 116;
          el.style.transform = yPct > 0.1 ? `translate3d(0, ${yPct.toFixed(2)}%, 0)` : "";
          el.style.opacity = ct <= 0 ? "0" : "1";
        }
      }
    };

    const applyProgress = (rawU: number) => {
      const u = clamp(rawU, 0, 1);

      if (reduceMotion) {
        showFinalClean();
        return;
      }

      if (u >= 0.999) {
        showFinalClean();
        return;
      }

      applyRiseTransforms(u);

      if (u <= WAVE_START) {
        clearFilters();
        thinLayer.style.visibility = "visible";
        thinLayer.style.opacity = "1";
        setMask(thinLayer, "none");
        finalLayer.style.visibility = "hidden";
        finalLayer.style.opacity = "0";
        setMask(finalLayer, "none");
        return;
      }

      // Asymmetric wave band traveling left to right across all lines simultaneously.
      const waveRaw = clamp((u - WAVE_START) / (WAVE_END - WAVE_START), 0, 1);
      const waveT = easeInOutCurve(waveRaw);
      const boxW = Math.max(1, geomRef.current.width);
      const padPx = geomRef.current.pad;
      const leadPx = boxW * 0.16;
      const trailPx = boxW * 0.56;
      // Wave crest `wPx` crosses the middle (~52–58% of boxW) right around u ≈ 0.54–0.58.
      const wPx = -leadPx * 0.4 + waveT * (boxW + trailPx + leadPx * 0.9);

      // Edge-in and edge-out fade so the wave enters and exits with zero pop.
      const enterEnv = clamp(waveRaw / 0.1, 0, 1);
      const exitEnv = clamp((1 - waveRaw) / 0.12, 0, 1);
      const env = Math.min(enterEnv, exitEnv);

      // 1. Thin layer: crisp ahead of the wave crest.
      thinLayer.style.visibility = "visible";
      thinLayer.style.opacity = "1";
      setMask(
        thinLayer,
        `linear-gradient(90deg, transparent ${(wPx - leadPx * 0.15).toFixed(1)}px, #000 ${(wPx + leadPx * 0.72).toFixed(1)}px)`,
      );

      // 2. Final heavy layer: crisp behind the wave crest, revealed as glow fades off.
      finalLayer.style.visibility = "visible";
      finalLayer.style.opacity = "1";
      setMask(
        finalLayer,
        `linear-gradient(90deg, #000 ${(wPx - trailPx * 0.2).toFixed(1)}px, transparent ${(wPx + leadPx * 0.2).toFixed(1)}px)`,
      );

      // 3. Glow rim layer (padded box: shift coordinates by +padPx so halo never clips at edges).
      const gWave = wPx + padPx;
      const gLeft = gWave - trailPx * 1.05;
      const gPeakStart = gWave - trailPx * 0.42;
      const gPeakEnd = gWave + leadPx * 0.14;
      const gRight = gWave + leadPx * 0.78;
      glowLayer.style.visibility = "visible";
      glowLayer.style.filter = `url(#${glowFilterId})`;
      glowLayer.style.opacity = env.toFixed(3);
      setMask(
        glowLayer,
        `linear-gradient(90deg, transparent ${gLeft.toFixed(1)}px, #000 ${gPeakStart.toFixed(1)}px, #000 ${gPeakEnd.toFixed(1)}px, transparent ${gRight.toFixed(1)}px)`,
      );

      // 4. Swell core layer: fat, softly fused wet-ink core sitting squarely over the glow rim.
      const cLeft = gWave - trailPx * 0.68;
      const cPeakStart = gWave - trailPx * 0.24;
      const cPeakEnd = gWave + leadPx * 0.1;
      const cRight = gWave + leadPx * 0.65;
      swellLayer.style.visibility = "visible";
      swellLayer.style.filter = `url(#${swellFilterId})`;
      swellLayer.style.opacity = (env * 0.98).toFixed(3);
      setMask(
        swellLayer,
        `linear-gradient(90deg, transparent ${cLeft.toFixed(1)}px, #000 ${cPeakStart.toFixed(1)}px, #000 ${cPeakEnd.toFixed(1)}px, transparent ${cRight.toFixed(1)}px)`,
      );
    };

    const applyHoverFrame = (t: number) => {
      const env = Math.sin(t * Math.PI);
      const padPx = geomRef.current.pad;
      const cx = hoverCx + padPx;
      const cy = hoverCy + padPx;
      const maxR = Math.max(58, Math.min(115, geomRef.current.fontSize * 1.15));
      const radius = (0.28 + easeOutCurve(t) * 0.72) * maxR;
      const inner = radius * 0.35;
      const outer = radius * 1.12;

      finalLayer.style.visibility = "visible";
      finalLayer.style.opacity = "1";
      setMask(finalLayer, "none");
      thinLayer.style.visibility = "hidden";

      glowLayer.style.visibility = "visible";
      glowLayer.style.filter = `url(#${glowFilterId})`;
      glowLayer.style.opacity = (env * 0.95).toFixed(3);
      setMask(
        glowLayer,
        `radial-gradient(circle at ${cx.toFixed(1)}px ${cy.toFixed(1)}px, #000 ${inner.toFixed(1)}px, transparent ${(outer * 1.15).toFixed(1)}px)`,
      );

      swellLayer.style.visibility = "visible";
      swellLayer.style.filter = `url(#${swellFilterId})`;
      swellLayer.style.opacity = (env * 0.92).toFixed(3);
      setMask(
        swellLayer,
        `radial-gradient(circle at ${cx.toFixed(1)}px ${cy.toFixed(1)}px, #000 ${(inner * 0.8).toFixed(1)}px, transparent ${outer.toFixed(1)}px)`,
      );
    };

    const getEffectiveDurationMs = () => {
      const mobileScale = window.innerWidth < 640 ? 0.7 : 1;
      return settingsRef.current.duration * mobileScale * 1000;
    };

    const shouldTick = () => !document.hidden && (phase === "playing" || phase === "hover") && inView;

    const tick = (now: number) => {
      raf = 0;
      if (!shouldTick()) return;
      const dt = lastTs ? Math.min(64, now - lastTs) : 0;
      lastTs = now;

      if (phase === "playing") {
        elapsed += dt;
        const u = elapsed / getEffectiveDurationMs();
        if (u >= 1) {
          phase = "done";
          applyProgress(1);
          return;
        }
        applyProgress(u);
      } else if (phase === "hover") {
        hoverElapsed += dt;
        const t = hoverElapsed / HOVER_DURATION_MS;
        if (t >= 1) {
          phase = "done";
          showFinalClean();
          return;
        }
        applyHoverFrame(t);
      }

      raf = requestAnimationFrame(tick);
    };

    const wake = () => {
      if (!raf && shouldTick()) {
        lastTs = 0;
        raf = requestAnimationFrame(tick);
      }
    };

    const stopRaf = () => {
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      lastTs = 0;
    };

    const startReplay = () => {
      stopRaf();
      if (reduceMotion) {
        phase = "done";
        showFinalClean();
        return;
      }
      phase = "playing";
      elapsed = 0;
      hoverElapsed = 0;
      hoverLastKey = "";
      applyProgress(0);
      wake();
    };

    const triggerHover = (clientX: number, clientY: number) => {
      if (
        reduceMotion ||
        settingsRef.current.isControlled ||
        !settingsRef.current.hoverSwell ||
        phase === "playing" ||
        phase === "waiting"
      ) {
        return;
      }
      const chars = metricsRef.current.allChars;
      if (!chars.length) return;
      const rect = root.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;

      let best: CharMetric | null = null;
      let bestDist = Number.POSITIVE_INFINITY;
      for (let i = 0; i < chars.length; i++) {
        const c = chars[i];
        if (!c.char.trim()) continue;
        const dx = px - c.cx;
        const dy = py - c.cy;
        const d = dx * dx + dy * dy;
        if (d < bestDist) {
          bestDist = d;
          best = c;
        }
      }
      if (!best) return;
      const key = `${best.line}:${best.index}`;
      const now = performance.now();
      if (key === hoverLastKey && phase === "hover") return;
      if (now - hoverLastTs < HOVER_COOLDOWN_MS && phase === "hover") return;

      hoverLastKey = key;
      hoverLastTs = now;
      hoverCx = best.cx;
      hoverCy = best.cy;
      hoverElapsed = 0;
      phase = "hover";
      applyHoverFrame(0.02);
      wake();
    };

    const clearHover = () => {
      hoverLastKey = "";
    };

    engineRef.current = {
      replay: startReplay,
      applyProgress,
      triggerHover,
      clearHover,
    };

    // Initial state resolution.
    if (settingsRef.current.isControlled) {
      phase = "done";
      applyProgress(settingsRef.current.progress ?? 1);
    } else if (reduceMotion) {
      phase = "done";
      showFinalClean();
      if (typeof root.animate === "function") {
        root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "ease-out" });
      }
    } else if (settingsRef.current.trigger === "manual") {
      phase = "done";
      showFinalClean();
    } else if (settingsRef.current.trigger === "mount") {
      phase = "playing";
      elapsed = 0;
      applyProgress(0);
    } else {
      // trigger === "view": stay readable until observed; play as soon as visible.
      phase = "waiting";
      showFinalClean();
    }

    const io = new IntersectionObserver(
      ([entry]) => {
        inView = entry?.isIntersecting ?? false;
        if (!inView) {
          stopRaf();
          return;
        }
        if (
          settingsRef.current.trigger === "view" &&
          !settingsRef.current.isControlled &&
          !reduceMotion &&
          !hasPlayedView &&
          phase === "waiting"
        ) {
          hasPlayedView = true;
          phase = "playing";
          elapsed = 0;
          applyProgress(0);
        }
        wake();
      },
      { threshold: 0.15 },
    );
    io.observe(root);

    const onVisibility = () => {
      if (document.hidden) stopRaf();
      else wake();
    };
    document.addEventListener("visibilitychange", onVisibility);

    const onMotionChange = (e: MediaQueryListEvent) => {
      reduceMotion = e.matches;
      if (reduceMotion) {
        stopRaf();
        phase = "done";
        showFinalClean();
      }
    };
    motionQuery.addEventListener("change", onMotionChange);

    return () => {
      stopRaf();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      motionQuery.removeEventListener("change", onMotionChange);
      engineRef.current = null;
      showFinalClean();
    };
  }, [lineChars, glowFilterId, swellFilterId]);

  // Sync controlled `progress` updates without restarting the effect.
  useEffect(() => {
    if (!isControlled) return;
    engineRef.current?.applyProgress(progress ?? 1);
  }, [isControlled, progress, filterGeom]);

  const Root = as;
  const rootStyle: CSSProperties = {
    ...(glow ? { "--ish-glow": glow } : {}),
    ...style,
  } as CSSProperties;

  const filterRegion = {
    filterUnits: "userSpaceOnUse" as const,
    x: 0,
    y: 0,
    width: filterGeom.width + filterGeom.pad * 2,
    height: filterGeom.height + filterGeom.pad * 2,
  };

  const paddedLayerStyle: CSSProperties = {
    boxSizing: "border-box",
    top: -filterGeom.pad,
    right: -filterGeom.pad,
    bottom: -filterGeom.pad,
    left: -filterGeom.pad,
    padding: filterGeom.pad,
  };

  const renderLines = (keyPrefix: string) =>
    lines.map((line, i) => (
      <span key={`${keyPrefix}-${i}`} className="block">
        {line || "\u00a0"}
      </span>
    ));

  return (
    <Root
      ref={rootRef as Ref<never>}
      className={cn(
        "relative isolate inline-block max-w-full align-top leading-[1.02] tracking-[-0.025em] [--ish-glow:#e05a2b] dark:[--ish-glow:#d2f24b]",
        className,
      )}
      style={rootStyle}
      onPointerMove={(e) => {
        if (e.pointerType === "mouse") {
          engineRef.current?.triggerHover(e.clientX, e.clientY);
        }
        onPointerMove?.(e);
      }}
      onPointerLeave={(e) => {
        engineRef.current?.clearHover();
        onPointerLeave?.(e);
      }}
      {...props}
    >
      {/* Single accessible name for screen readers; split visual copies are aria-hidden. */}
      <span className="sr-only select-none">
        {lines.map((line, i) => (
          <span key={`sr-${i}`}>
            {line}
            {i < lines.length - 1 ? " " : ""}
          </span>
        ))}
      </span>

      {/* Hidden sizing copy at final heavy weight: reserves exact box width & height at every frame. */}
      <span
        ref={measureRef}
        aria-hidden="true"
        className="invisible block select-none pointer-events-none"
        style={heavyWeightStyle}
      >
        {lines.map((line, i) => (
          <span key={`m-${i}`} data-ish-mline="" className="block whitespace-pre-wrap">
            {line || "\u00a0"}
          </span>
        ))}
      </span>

      {/* Filter definitions capped to the measured headline bounds (two blur passes total). */}
      <svg aria-hidden="true" className="pointer-events-none absolute size-0 overflow-hidden">
        <defs>
          <filter
            id={swellFilterId}
            colorInterpolationFilters="sRGB"
            {...filterRegion}
          >
            <feGaussianBlur
              in="SourceGraphic"
              stdDeviation={filterGeom.coreBlur}
              result="blurred"
            />
            <feColorMatrix
              in="blurred"
              type="matrix"
              values={`1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${filterGeom.coreSlope} ${filterGeom.coreIntercept}`}
            />
          </filter>
          <filter
            id={glowFilterId}
            colorInterpolationFilters="sRGB"
            {...filterRegion}
          >
            <feGaussianBlur
              in="SourceGraphic"
              stdDeviation={filterGeom.rimBlur}
              result="rimBlur"
            />
            <feColorMatrix
              in="rimBlur"
              type="matrix"
              values={`1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${filterGeom.rimSlope} ${filterGeom.rimIntercept}`}
            />
          </filter>
        </defs>
      </svg>

      {/* Layer 1: Colored glow rim behind all text so interiors stay pure white/ink while halo radiates outside. */}
      <span
        ref={glowLayerRef}
        aria-hidden="true"
        className="pointer-events-none invisible absolute block select-none opacity-0"
        style={{
          ...paddedLayerStyle,
          ...heavyWeightStyle,
          color: "var(--ish-glow)",
        }}
      >
        {renderLines("g")}
      </span>

      {/* Layer 2: Thin rising letters (Beat 1 + ahead of wave in Beat 2). */}
      <span
        ref={thinLayerRef}
        aria-hidden="true"
        className="pointer-events-none invisible absolute inset-0 block select-none opacity-0"
        style={thinWeightStyle}
      >
        {lineChars.map((chars, li) => (
          <span
            key={`l-${li}`}
            className="block overflow-hidden"
            style={{
              margin: "-0.14em -0.08em",
              padding: "0.14em 0.08em",
            }}
          >
            <span
              ref={(el) => {
                lineTiltRefs.current[li] = el;
              }}
              className="relative block origin-bottom-left will-change-transform"
            >
              {chars.length === 0 ? (
                "\u00a0"
              ) : (
                chars.map((ch, ci) => (
                  <span
                    key={`c-${li}-${ci}`}
                    ref={(el) => {
                      if (!charRefs.current[li]) charRefs.current[li] = [];
                      charRefs.current[li][ci] = el;
                    }}
                    className="inline-block whitespace-pre will-change-transform"
                  >
                    {ch === " " ? "\u00a0" : ch}
                  </span>
                ))
              )}
            </span>
          </span>
        ))}
      </span>

      {/* Layer 3: Crisp, selectable final heavy copy (zero filter; default visible SSR state). */}
      <span
        ref={finalLayerRef}
        aria-hidden="true"
        className="absolute inset-0 block select-text"
        style={heavyWeightStyle}
      >
        {renderLines("f")}
      </span>

      {/* Layer 4: Fat, softly fused wet-ink core under the wave crest (padded to match filter region). */}
      <span
        ref={swellLayerRef}
        aria-hidden="true"
        className="pointer-events-none invisible absolute block select-none opacity-0"
        style={{
          ...paddedLayerStyle,
          ...heavyWeightStyle,
        }}
      >
        {renderLines("s")}
      </span>
    </Root>
  );
}
