"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
} from "react";
import { cssColorToRgb, observeTheme, type Vec3 } from "@/lib/color";
import { createRandom } from "@/lib/random";
import { specimenPalette, type SpecimenPalette } from "@/lib/specimen-palettes";
import { cn } from "@/lib/utils";
import { GLSL_DOT_SCREEN, dotScreenCell, dotScreenRadius } from "@/lib/webgl/dot-screen.glsl";
import { useShaderCanvas, type UniformValue } from "@/lib/webgl/use-shader-canvas";

/** `banded`: one ribbon of color steps. `braided`: strands that cross each other. */
export type HalftoneRibbonVariant = "banded" | "braided";

/** A palette role to keep at full strength while the others fade. */
export type HalftoneRibbonHighlight = "background" | "surface" | "primary" | "accent" | "text";

export interface HalftoneRibbonProps extends ComponentProps<"div"> {
  /** Shape of the ribbon. @default "banded" */
  variant?: HalftoneRibbonVariant;
  /** Colors: background is the paper, primary and accent are the ribbon. Defaults to a theme-aware pair. */
  palette?: SpecimenPalette;
  /** Dot pitch in CSS pixels (4 to 20). Defaults to one that follows the width, 5.5 to 8. */
  pitch?: number;
  /** Multiplier for the wave height. @default 1 */
  amplitude?: number;
  /** Multiplier for the ribbon width. @default 1 */
  thickness?: number;
  /** Number of dot stars (0 to 32). Narrower than 480 px shows at most 12. @default 20 */
  stars?: number;
  /** Clock multiplier for the wave. At 1 a full wave passes in 14 seconds. @default 1 */
  speed?: number;
  /** Point in the 28 second loop, 0 to 1. Set it to scrub; omit it to play. */
  progress?: number;
  /** Grow the ribbon from left to right on first view, then pop the stars in. @default true */
  reveal?: boolean;
  /** Lift the ribbon near the pointer, like a finger under cloth. @default true */
  interactive?: boolean;
  /** Keeps this palette role at full strength and fades the other colors to 25%. */
  highlight?: HalftoneRibbonHighlight | null;
  /** Changes the wave phases, the ragged edge and the stars. @default 1 */
  seed?: number;
  /** Freezes the current frame. @default false */
  paused?: boolean;
}

/** Every period in the drawing divides this, so `progress` 0 and 1 are the same frame. */
const LOOP_SECONDS = 28;
const STILL_SECONDS = 4;
const REVEAL_SECONDS = 1.1;
const MAX_STARS = 32;
const LIFT_PX = 30;

/* ------------------------------------------------------------------------------------ shader */

const FRAGMENT_SHADER = /* glsl */ `${GLSL_DOT_SCREEN}
uniform vec3 u_paper;
uniform vec3 u_primary;
uniform vec3 u_tint;
uniform vec3 u_accent;
uniform float u_dpr;
uniform float u_pitch;
uniform float u_t;
uniform float u_front;
uniform int u_braided;
uniform vec4 u_shape; // center y, amplitude, half thickness, wavelength (CSS px)
uniform vec3 u_phase;
uniform vec3 u_lift; // x, y, pixels
uniform int u_starCount;
uniform vec4 u_star[${MAX_STARS}];

const float TAU = 6.28318530718;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  vec2 s = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), s.x),
             mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), s.x), s.y);
}

// Ink (x) and color role (y: 0 primary, 1 tint, 2 accent) of the cell centered at p (CSS px, y down).
vec2 ribbon(vec2 p) {
  float wave = u_shape.w;
  float a = TAU * (p.x / wave - u_t / 14.0) + u_phase.x;
  float b = TAU * (p.x / (wave * 0.55) + u_t / 28.0) + u_phase.y;
  float spine = u_shape.x + u_shape.y * (0.72 * sin(a) + 0.28 * sin(b));
  float slope = u_shape.y * TAU / wave * (0.72 * cos(a) + 0.28 / 0.55 * cos(b));
  if (u_lift.z > 0.0) {
    float nx = (p.x - u_lift.x) / 80.0;
    float ny = (u_lift.y - spine) / (u_shape.z + 50.0);
    spine -= u_lift.z * exp(-nx * nx - ny * ny);
  }
  float d = (p.y - spine) / sqrt(1.0 + 0.45 * slope * slope);
  float thick = u_shape.z * (0.86 + 0.2 * sin(TAU * (p.x / (wave * 0.8) + u_t / 28.0) + u_phase.z));
  float turn = TAU * u_t / 28.0;
  float rag = vnoise(p / 13.0 + vec2(cos(turn), sin(turn)) * 1.5 + u_phase.xy) - 0.5;
  vec2 result = vec2(0.0);
  if (u_braided == 0) {
    float s = d / thick;
    float lower = 0.24 + 0.14 * sin(TAU * p.x / (wave * 0.7) + u_phase.y);
    float role = s < -0.4 || s > lower + 0.32 ? 2.0 : s > lower ? 1.0 : 0.0;
    result = vec2(1.0 - smoothstep(0.36, 1.24, abs(s) + rag * 0.26), role);
  } else {
    for (int i = 0; i < 4; i++) {
      // amplitude, wavelength factor, period, half width
      vec4 k = i == 0 ? vec4(0.62, 1.1, 28.0, 0.46) : i == 1 ? vec4(-0.62, 1.1, 28.0, 0.4)
             : i == 2 ? vec4(0.82, 0.7, 14.0, 0.22) : vec4(0.3, 0.85, -28.0, 0.21);
      float offset = thick * k.x * sin(TAU * (p.x / (wave * k.y) + u_t / k.z) + u_phase.z + (i == 2 ? 2.0 : 0.0));
      float ink = 1.0 - smoothstep(0.28, 1.22, abs(d - offset) / (k.w * thick) + rag * 0.3);
      if (i < 3 && ink > result.x) result = vec2(ink, 0.0);
      if (i == 3 && (ink > 0.45 || ink > result.x)) result = vec2(ink, 2.0);
    }
  }
  result.x *= 1.0 - smoothstep(u_front - 60.0, u_front, p.x);
  return result;
}

float disk(vec2 at, vec2 center, float radius) {
  return radius > 0.0 ? clamp(0.5 + (radius - length(at - center)) * u_dpr, 0.0, 1.0) : 0.0;
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  vec2 css = vec2(frag.x, u_resolution.y - frag.y) / u_dpr;
  vec3 color = u_paper;

  DotScreenCell own = dotScreenCell(frag, u_resolution, u_pitch, 0.0, u_dpr);
  vec2 side = dotScreenSide(own);
  float occupied = 0.0;
  for (int i = 0; i < 3; i++) {
    DotScreenCell cell = own;
    if (i == 0) cell = dotScreenNeighbor(own, vec2(side.x, 0.0), u_resolution);
    if (i == 1) cell = dotScreenNeighbor(own, vec2(0.0, side.y), u_resolution);
    vec2 r = ribbon(vec2(cell.centerPx.x, u_resolution.y - cell.centerPx.y) / u_dpr);
    vec3 ink = r.y > 1.5 ? u_accent : r.y > 0.5 ? u_tint : u_primary;
    color = mix(color, ink, dotScreenCoverage(r.x, cell));
    occupied = max(occupied, r.x);
  }

  if (occupied < 0.02) {
    for (int i = 0; i < ${MAX_STARS}; i++) {
      if (i >= u_starCount) break;
      vec4 star = u_star[i];
      float radius = star.z;
      if (radius <= 0.0 || abs(css.x - star.x) > radius * 3.0 || abs(css.y - star.y) > radius * 3.0) continue;
      float cover = disk(css, star.xy, radius);
      if (star.w > 2.5) {
        vec2 away = abs(css - star.xy);
        vec2 folded = away.x > away.y ? away : away.yx;
        cover = max(cover, disk(folded, vec2(radius * 2.2, 0.0), radius * 0.38));
      }
      bool accent = star.w == 2.0 || star.w == 4.0;
      color = mix(color, accent ? u_accent : u_primary, cover);
    }
  }
  fragColor = vec4(color, 1.0);
}
`;

/* ------------------------------------------------------------------ TypeScript twin (2D fallback) */

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const fract = (value: number) => value - Math.floor(value);
const smooth = (edge0: number, edge1: number, x: number) => {
  const t = clamp((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const TAU = Math.PI * 2;

function hash12(x: number, y: number): number {
  let a = fract(x * 0.1031);
  let b = fract(y * 0.1031);
  let c = a;
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d;
  b += d;
  c += d;
  return fract((a + b) * c);
}

function vnoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  return lerp(lerp(hash12(ix, iy), hash12(ix + 1, iy), sx), lerp(hash12(ix, iy + 1), hash12(ix + 1, iy + 1), sx), sy);
}

interface Layout {
  centerY: number;
  amplitude: number;
  half: number;
  wave: number;
  pitch: number;
}

function layoutFor(width: number, height: number, pitch: number | undefined, amplitude: number, thickness: number): Layout {
  return {
    centerY: height / 2,
    amplitude: Math.min(width * 0.42, height * 0.16) * amplitude,
    half: Math.max(1, Math.min(width * 0.42, height * 0.145) * thickness),
    wave: clamp(width * 1.5, 300, 900),
    pitch: pitch === undefined ? clamp(width / 30, 5.5, 8) : clamp(pitch, 4, 20),
  };
}

const phasesFor = (seed: number): Vec3 => {
  const random = createRandom(`ribbon:${seed}`);
  return [random.range(0, TAU), random.range(0, TAU), random.range(0, TAU)];
};

function ribbonAt(x: number, y: number, t: number, braided: boolean, shape: Layout, phase: Vec3): [ink: number, role: number] {
  const { wave } = shape;
  const a = TAU * (x / wave - t / 14) + phase[0];
  const b = TAU * (x / (wave * 0.55) + t / 28) + phase[1];
  const spine = shape.centerY + shape.amplitude * (0.72 * Math.sin(a) + 0.28 * Math.sin(b));
  const slope = ((shape.amplitude * TAU) / wave) * (0.72 * Math.cos(a) + (0.28 / 0.55) * Math.cos(b));
  const d = (y - spine) / Math.sqrt(1 + 0.45 * slope * slope);
  const thick = shape.half * (0.86 + 0.2 * Math.sin(TAU * (x / (wave * 0.8) + t / 28) + phase[2]));
  const turn = (TAU * t) / 28;
  const rag = vnoise(x / 13 + Math.cos(turn) * 1.5 + phase[0], y / 13 + Math.sin(turn) * 1.5 + phase[1]) - 0.5;
  if (!braided) {
    const s = d / thick;
    const lower = 0.24 + 0.14 * Math.sin((TAU * x) / (wave * 0.7) + phase[1]);
    const role = s < -0.4 || s > lower + 0.32 ? 2 : s > lower ? 1 : 0;
    return [1 - smooth(0.36, 1.24, Math.abs(s) + rag * 0.26), role];
  }
  let ink = 0;
  let role = 0;
  const strands = [
    [0.62, 1.1, 28, 0.46],
    [-0.62, 1.1, 28, 0.4],
    [0.82, 0.7, 14, 0.22],
    [0.3, 0.85, -28, 0.21],
  ];
  strands.forEach(([amp, factor, period, width], i) => {
    const offset = thick * amp * Math.sin(TAU * (x / (wave * factor) + t / period) + phase[2] + (i === 2 ? 2 : 0));
    const own = 1 - smooth(0.28, 1.22, Math.abs(d - offset) / (width * thick) + rag * 0.3);
    if (i < 3 && own > ink) ink = own;
    if (i === 3 && (own > 0.45 || own > ink)) {
      ink = own;
      role = 2;
    }
  });
  return [ink, role];
}

interface Star {
  x: number;
  top: boolean;
  y: number;
  plus: boolean;
  accent: boolean;
  offset: number;
  step: number;
}

function makeStars(seed: number): Star[] {
  const random = createRandom(`ribbon-stars:${seed}`);
  // Four-step periods of 2.8, 3.5, 4 and 7 seconds, all of which divide the loop.
  return Array.from({ length: MAX_STARS }, (_, i) => ({
    // Spread evenly across the width, then jittered, so stars do not clump.
    x: fract(i * 0.618034 + random.range(-0.04, 0.04)),
    top: i % 2 === 0,
    y: random.next(),
    plus: random.chance(0.45),
    accent: random.chance(0.35),
    offset: random.range(0, 7),
    step: random.pick([0.7, 0.875, 1, 1.75]),
  }));
}

/** Stars in CSS pixels as `[x, y, radius, kind]`, kept clear of everywhere the ribbon can reach. */
function placeStars(list: readonly Star[], count: number, width: number, height: number, shape: Layout, t: number, age: number) {
  const reach = Math.abs(shape.amplitude) + shape.half * 1.42 + shape.pitch;
  const margin = shape.pitch * 1.2;
  const room = shape.centerY - reach - margin;
  const total = Math.min(MAX_STARS, Math.max(0, Math.round(width < 480 ? Math.min(count, 12) : count)));
  const out: [number, number, number, number][] = [];
  if (room <= 0) return out;
  for (let i = 0; i < total; i++) {
    const star = list[i];
    const size = [0, 1, 2, 1][Math.floor((t + star.offset) / star.step) & 3];
    const pop = clamp((age - REVEAL_SECONDS - i * 0.03) / 0.25);
    const base = star.plus ? [0.26, 0.34, 0.43] : [0.16, 0.24, 0.33];
    const y = margin + star.y * room;
    out.push([
      margin + star.x * Math.max(0, width - margin * 2),
      star.top ? y : height - y,
      base[size] * shape.pitch * pop,
      (star.plus ? 3 : 1) + (star.accent ? 1 : 0),
    ]);
  }
  return out;
}

interface Inks {
  paper: Vec3;
  primary: Vec3;
  tint: Vec3;
  accent: Vec3;
}

const mixRgb = (a: Vec3, b: Vec3, t: number): Vec3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** How strongly primary and accent print for a highlighted role. */
const weightsFor = (highlight: HalftoneRibbonHighlight | null | undefined): [number, number] =>
  !highlight ? [1, 1] : [highlight === "primary" ? 1 : 0.25, highlight === "accent" ? 1 : 0.25];

function inksFor(palette: SpecimenPalette, element: Element, weights: readonly [number, number]): Inks {
  const paper = cssColorToRgb(palette.background, element);
  const primary = cssColorToRgb(palette.primary, element);
  const accent = cssColorToRgb(palette.accent, element);
  return {
    paper,
    primary: mixRgb(paper, primary, weights[0]),
    tint: mixRgb(paper, mixRgb(primary, [255, 255, 255], 0.42), weights[0]),
    accent: mixRgb(paper, accent, weights[1]),
  };
}

/** One frame of the shader as dots and stars, for 2D canvas. */
function paintRibbon(
  width: number,
  height: number,
  options: { t: number; braided: boolean; shape: Layout; seed: number; stars: number; inks: Inks },
  dot: (x: number, y: number, radius: number, color: Vec3) => void,
) {
  const { t, braided, shape, seed, stars, inks } = options;
  const phase = phasesFor(seed);
  const pitch = dotScreenCell(0.5, 0.5, width, height, shape.pitch).pitchPx;
  for (let cy = pitch / 2; cy < height + pitch; cy += pitch) {
    for (let cx = pitch / 2; cx < width + pitch; cx += pitch) {
      const y = height - cy;
      const [ink, role] = ribbonAt(cx, y, t, braided, shape, phase);
      const radius = dotScreenRadius(ink, pitch) * pitch;
      if (radius >= 0.25) dot(cx, y, radius, role === 2 ? inks.accent : role === 1 ? inks.tint : inks.primary);
    }
  }
  for (const [x, y, radius, kind] of placeStars(makeStars(seed), stars, width, height, shape, t, Infinity)) {
    const color = kind === 2 || kind === 4 ? inks.accent : inks.primary;
    dot(x, y, radius, color);
    if (kind > 2) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        dot(x + dx * radius * 2.2, y + dy * radius * 2.2, radius * 0.38, color);
      }
    }
  }
}

/* -------------------------------------------------------------------------------------- hooks */

const readDark = () => document.documentElement.dataset.theme === "dark";

/** True while the element is in or near the viewport, so only those ribbons hold a WebGL context. */
function useNearViewport() {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: "120px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, near };
}

interface Pointer {
  x: number;
  y: number;
  inside: boolean;
}

interface SurfaceProps {
  braided: boolean;
  palette: SpecimenPalette;
  pitch: number | undefined;
  amplitude: number;
  thickness: number;
  stars: number;
  speed: number;
  progress: number | undefined;
  reveal: boolean;
  highlight: HalftoneRibbonHighlight | null | undefined;
  seed: number;
  interactive: boolean;
  paused: boolean;
  getHost: () => HTMLDivElement | null;
  getPointer: () => Pointer;
  /** Adds seconds to the ribbon's own clock, which outlives the canvas, and returns the total. */
  advance: (seconds: number) => number;
}

/** The canvas. Mounted only near the viewport; unmounting releases the GPU context. */
function Surface(props: SurfaceProps) {
  const { braided, palette, pitch, amplitude, thickness, stars, speed, progress, reveal, highlight, seed, interactive } = props;
  const { getHost, getPointer, advance, paused } = props;
  const cache = useRef<{ palette: SpecimenPalette; inks: Inks } | null>(null);
  const starCache = useRef<{ seed: number; list: Star[]; phase: Vec3 } | null>(null);
  const eased = useRef({ primary: -1, accent: 1, x: 0, y: 0, lift: 0, at: 0 });
  const fallbackRef = useRef<HTMLCanvasElement>(null);

  // Sleep only once nothing is left to move: a scrubbed ribbon still has its reveal and pointer lift.
  const sleep = paused || (progress !== undefined && !interactive && !reveal);
  const { ref, status } = useShaderCanvas({
    fragmentShader: FRAGMENT_SHADER,
    paused: sleep,
    maxDpr: 2,
    staticTime: STILL_SECONDS,
    uniforms: (): Record<string, UniformValue> => {
      const host = getHost();
      if (!host) return {};
      const width = host.clientWidth;
      const height = host.clientHeight;
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (cache.current?.palette !== palette) cache.current = { palette, inks: inksFor(palette, host, [1, 1]) };
      if (starCache.current?.seed !== seed) starCache.current = { seed, list: makeStars(seed), phase: phasesFor(seed) };
      const full = cache.current.inks;
      const now = performance.now() / 1000;
      const state = eased.current;
      const dt = now - state.at;
      state.at = now;
      // A long gap means a single redraw (paused or reduced motion): jump straight to the target.
      const ease = still || dt > 0.2 || state.primary < 0 ? 1 : 1 - Math.exp(-dt * 12);
      const [toPrimary, toAccent] = weightsFor(highlight);
      state.primary = state.primary < 0 ? toPrimary : lerp(state.primary, toPrimary, ease);
      state.accent = lerp(state.accent, toAccent, ease);
      const pointer = getPointer();
      const follow = 1 - Math.exp(-Math.min(dt, 0.1) * 7);
      if (pointer.inside) {
        state.x = state.lift < 1 ? pointer.x : lerp(state.x, pointer.x, follow);
        state.y = state.lift < 1 ? pointer.y : lerp(state.y, pointer.y, follow);
      }
      state.lift = still ? 0 : lerp(state.lift, pointer.inside ? LIFT_PX : 0, follow);

      const shape = layoutFor(width, height, pitch, amplitude, thickness);
      const total = advance(still || paused ? 0 : Math.min(dt, 0.1));
      // Paused or reduced motion shows the finished drawing, never a half-grown one.
      const grows = reveal && !still && !paused;
      const seconds = still || (paused && total < 0.05) ? STILL_SECONDS : total;
      const t = progress === undefined ? seconds * speed : fract(progress) * LOOP_SECONDS;
      const growth = grows ? clamp(total / REVEAL_SECONDS) : 1;
      const starAge = grows ? total : Infinity;
      const placed = placeStars(starCache.current.list, stars, width, height, shape, t, starAge);
      const flat = new Float32Array(MAX_STARS * 4);
      placed.forEach((star, i) => flat.set(star, i * 4));
      const unit = (color: Vec3) => [color[0] / 255, color[1] / 255, color[2] / 255];
      return {
        u_paper: unit(full.paper),
        u_primary: unit(mixRgb(full.paper, full.primary, state.primary)),
        u_tint: unit(mixRgb(full.paper, full.tint, state.primary)),
        u_accent: unit(mixRgb(full.paper, full.accent, state.accent)),
        u_dpr: Math.min(window.devicePixelRatio || 1, 2),
        u_pitch: shape.pitch,
        u_t: t % (LOOP_SECONDS * 100),
        u_front: growth >= 1 ? 1e6 : (1 - (1 - growth) ** 3) * (width + 60),
        u_braided: braided ? 1 : 0,
        u_shape: [shape.centerY, shape.amplitude, shape.half, shape.wave],
        u_phase: starCache.current.phase,
        u_lift: [state.x, state.y, state.lift],
        u_starCount: placed.length,
        u_star: flat,
      };
    },
  });

  const fallback = status === "fallback";

  useEffect(() => {
    const canvas = fallbackRef.current;
    if (!fallback || !canvas) return;
    const draw = () => {
      const context = canvas.getContext("2d");
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!context || !width || !height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      const inks = inksFor(palette, canvas.parentElement ?? document.body, weightsFor(highlight));
      context.fillStyle = `rgb(${inks.paper.join(" ")})`;
      context.fillRect(0, 0, width, height);
      const t = progress === undefined ? STILL_SECONDS * speed : fract(progress) * LOOP_SECONDS;
      const shape = layoutFor(width, height, pitch === undefined ? undefined : Math.round(pitch), amplitude, thickness);
      paintRibbon(width, height, { t, braided, shape, seed, stars, inks }, (x, y, radius, color) => {
        context.fillStyle = `rgb(${color.map(Math.round).join(" ")})`;
        context.beginPath();
        context.arc(x, y, radius, 0, TAU);
        context.fill();
      });
    };
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [fallback, braided, palette, pitch, amplitude, thickness, stars, speed, progress, highlight, seed]);

  return (
    <div ref={ref} aria-hidden="true" className="absolute inset-0">
      {fallback ? <canvas ref={fallbackRef} className="absolute inset-0 size-full" /> : null}
    </div>
  );
}

/* ---------------------------------------------------------------------------------- component */

/** A wide ribbon of dots waving across its box, with dot stars around it. Decorative. */
export function HalftoneRibbon({
  variant = "banded",
  palette,
  pitch,
  amplitude = 1,
  thickness = 1,
  stars = 20,
  speed = 1,
  progress,
  reveal = true,
  interactive = true,
  highlight,
  seed = 1,
  paused = false,
  children,
  className,
  style,
  onPointerMove,
  onPointerLeave,
  ...props
}: HalftoneRibbonProps) {
  const { ref, near } = useNearViewport();
  const isDark = useSyncExternalStore(observeTheme, readDark, () => false);
  const clock = useRef(0);
  const pointer = useRef<Pointer>({ x: 0, y: 0, inside: false });
  const getHost = useCallback(() => ref.current, [ref]);
  const getPointer = useCallback(() => pointer.current, []);
  const advance = useCallback((seconds: number) => (clock.current += seconds), []);
  const inks = palette ?? specimenPalette(isDark ? "inkwell" : "cornflower");

  return (
    <div
      {...props}
      ref={ref}
      className={cn("relative isolate min-h-48 overflow-hidden bg-[#ecf1fd] dark:bg-[#0d0f22]", className)}
      style={palette ? { backgroundColor: palette.background, ...style } : style}
      onPointerMove={(event) => {
        onPointerMove?.(event);
        if (!interactive) return;
        const rect = event.currentTarget.getBoundingClientRect();
        pointer.current.x = event.clientX - rect.left;
        pointer.current.y = event.clientY - rect.top;
        pointer.current.inside = true;
      }}
      onPointerLeave={(event) => {
        onPointerLeave?.(event);
        pointer.current.inside = false;
      }}
    >
      {near ? (
        <div className="absolute inset-0 -z-10">
          <Surface
            braided={variant === "braided"}
            palette={inks}
            pitch={pitch}
            amplitude={amplitude}
            thickness={thickness}
            stars={stars}
            speed={speed}
            progress={progress}
            reveal={reveal}
            highlight={highlight}
            seed={seed}
            interactive={interactive}
            paused={paused}
            getHost={getHost}
            getPointer={getPointer}
            advance={advance}
          />
        </div>
      ) : null}
      {children}
    </div>
  );
}
