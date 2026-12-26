"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { cssColorToRgb, observeTheme, type Vec3 } from "@/lib/color";
import type { SpecimenPalette } from "@/lib/specimen-palettes";
import { cn } from "@/lib/utils";
import {
  GLSL_DOT_SCREEN,
  dotScreenCell,
  dotScreenRadius,
} from "@/lib/webgl/dot-screen.glsl";
import { useShaderCanvas, type UniformValue } from "@/lib/webgl/use-shader-canvas";

/** `tint`: one screen whose dots take the field color. `plates`: separate inks printed over each other. */
export type RisoDotScreenMode = "tint" | "plates";

/** Where the dots shrink away into bare paper. */
export type RisoDotScreenFade = "none" | "y" | "edges";

export interface RisoDotScreenProps extends Omit<ComponentProps<"div">, "children"> {
  /** Two to five inks, from the faintest to the strongest. Wins over `palette`. Hex or any CSS color. */
  colors?: readonly string[];
  /** A specimen palette: its background is the paper and its roles are the inks. */
  palette?: SpecimenPalette;
  /** Paper color. Defaults to the palette background, or a warm paper that follows the theme. */
  paper?: string;
  /** How inks are printed. `plates` uses the first three colors. @default "tint" */
  mode?: RisoDotScreenMode;
  /** Dot pitch in CSS pixels (3 to 24). @default 7 */
  pitch?: number;
  /** Screen angle in degrees. @default 15 */
  angle?: number;
  /** Seconds for one seamless loop of the gradient. @default 20 */
  loop?: number;
  /** Point in the loop, 0 to 1. Set it to scrub; omit it to play. */
  progress?: number;
  /** Where the dots fade to paper: not at all, top and bottom, or all four edges. @default "y" */
  fade?: RisoDotScreenFade;
  /** Pressing swells the dots around the pointer and moving it bends the field. @default true */
  interactive?: boolean;
  /** Changes the shapes of the gradient. @default 1 */
  seed?: number;
  /** Freezes the current frame. @default false */
  paused?: boolean;
  /** Real content drawn above the screen. Give text a flat panel behind it. */
  children?: ReactNode;
}

const STILL_PROGRESS = 0.3;
const PRESS_RADIUS = 140;
const PRESS_SECONDS = 0.9;
const MAX_COLORS = 5;
/** How far the field travels in noise space during one loop. */
const ORBIT = 0.55;

const LIGHT = { paper: "#f8f1e4", colors: ["#f6c343", "#ee6a3c", "#3f5fc4"] };
const DARK = { paper: "#14111c", colors: ["#3b3f9e", "#e2584d", "#ffc56b"] };

/* ------------------------------------------------------------------------------------ shader */

const FRAGMENT_SHADER = /* glsl */ `${GLSL_DOT_SCREEN}
uniform vec3 u_colors[${MAX_COLORS}];
uniform int u_count;
uniform vec3 u_paper;
uniform float u_dpr;
uniform float u_pitch;
uniform float u_angle;
uniform float u_loop;
uniform float u_progress;
uniform float u_offset;
uniform float u_seed;
uniform int u_plates;
uniform int u_fade;
uniform float u_screen;
uniform vec2 u_bend;
uniform vec3 u_press;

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

// Domain-warped value noise, 0..1. The offsets travel on circles, so phase 0 and 1 are identical.
float field(vec2 p, float phase, float salt) {
  float turn = 6.28318530718 * phase;
  vec2 orbit = vec2(cos(turn), sin(turn)) * ${ORBIT.toFixed(3)};
  vec2 seeded = p + u_bend + vec2(salt * 7.31, salt * 3.17);
  vec2 warp = vec2(vnoise(seeded * 0.9 + orbit), vnoise(seeded * 0.9 + vec2(5.2, 1.3) - orbit.yx));
  vec2 q = seeded + (warp - 0.5) * 2.4;
  float body = vnoise(q * 1.15 + orbit * 0.5);
  float detail = vnoise(q * 2.3 - orbit.yx);
  float value = body * 0.82 + detail * 0.18;
  // One sharp fold, so the blur has an edge to lean against.
  float fold = vnoise(q * 0.8 + vec2(11.0, 4.0) + orbit.yx);
  value += 0.2 * (smoothstep(0.49, 0.54, fold) - 0.5);
  return clamp((value - 0.5) * 1.7 + 0.5, 0.0, 1.0);
}

vec3 ramp(float value) {
  float at = clamp(value, 0.0, 1.0) * float(u_count - 1);
  vec3 color = u_colors[0];
  for (int i = 1; i < ${MAX_COLORS}; i++) {
    if (i < u_count) color = mix(color, u_colors[i], clamp(at - float(i - 1), 0.0, 1.0));
  }
  return color;
}

// Extra ink and paper fade at a point given in device pixels.
float shape(float ink, vec2 centerPx) {
  vec2 size = u_resolution;
  if (u_fade > 0) {
    float fade = smoothstep(0.0, 0.2 * size.y, min(centerPx.y, size.y - centerPx.y));
    if (u_fade == 2) fade *= smoothstep(0.0, 0.2 * size.x, min(centerPx.x, size.x - centerPx.x));
    ink *= fade;
  }
  if (u_press.z > 0.0) {
    vec2 at = vec2(centerPx.x / u_dpr, (size.y - centerPx.y) / u_dpr);
    float fall = 1.0 - smoothstep(0.0, ${PRESS_RADIUS.toFixed(1)}, length(at - u_press.xy));
    ink += u_press.z * fall * 0.5;
  }
  return clamp(ink, 0.0, 1.0);
}

vec3 printDot(vec3 under, DotScreenCell cell, float phase, float salt, int plate) {
  float unit = max(sqrt(u_resolution.x * u_resolution.y) / u_dpr, 240.0);
  vec2 p = vec2(cell.centerPx.x, u_resolution.y - cell.centerPx.y) / u_dpr / unit * 1.75;
  float value = field(p, phase, salt);
  float ink = plate < 0 ? mix(0.05, 0.9, smoothstep(0.08, 0.9, value)) : 0.9 * smoothstep(0.3, 0.85, value);
  float cover = dotScreenCoverage(shape(ink, cell.centerPx), cell);
  if (plate < 0) return mix(under, ramp(smoothstep(0.1, 0.92, value)), cover);
  vec3 color = u_colors[plate];
  // Inks multiply on light paper and add light on dark paper.
  vec3 printed = u_screen > 0.5 ? 1.0 - (1.0 - under) * (1.0 - color) : under * color;
  return mix(under, printed, cover);
}

vec3 printScreen(vec3 under, vec2 frag, float angle, float phase, float salt, int plate) {
  DotScreenCell cell = dotScreenCell(frag, u_resolution, u_pitch, angle, u_dpr);
  vec2 side = dotScreenSide(cell);
  DotScreenCell nx = dotScreenNeighbor(cell, vec2(side.x, 0.0), u_resolution);
  DotScreenCell ny = dotScreenNeighbor(cell, vec2(0.0, side.y), u_resolution);
  vec3 color = printDot(under, nx, phase, salt, plate);
  color = printDot(color, ny, phase, salt, plate);
  return printDot(color, cell, phase, salt, plate);
}

void main() {
  float phase = u_progress >= 0.0 ? u_progress : fract((u_time + u_offset) / u_loop);
  vec3 color = u_paper;
  if (u_plates == 1) {
    for (int i = 0; i < 3; i++) {
      if (i >= u_count) break;
      float turn = float(i);
      vec2 shift = vec2(turn, -turn * 0.7) * 1.5 * u_dpr;
      color = printScreen(color, gl_FragCoord.xy + shift, u_angle + turn * 0.5236, phase, u_seed + turn * 1.9, i);
    }
  } else {
    color = printScreen(color, gl_FragCoord.xy, u_angle, phase, u_seed, -1);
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

function fieldAt(px: number, py: number, phase: number, salt: number): number {
  const turn = Math.PI * 2 * phase;
  const ox = Math.cos(turn) * ORBIT;
  const oy = Math.sin(turn) * ORBIT;
  const x = px + salt * 7.31;
  const y = py + salt * 3.17;
  const wx = vnoise(x * 0.9 + ox, y * 0.9 + oy);
  const wy = vnoise(x * 0.9 + 5.2 - oy, y * 0.9 + 1.3 - ox);
  const qx = x + (wx - 0.5) * 2.4;
  const qy = y + (wy - 0.5) * 2.4;
  const body = vnoise(qx * 1.15 + ox * 0.5, qy * 1.15 + oy * 0.5);
  const detail = vnoise(qx * 2.3 - oy, qy * 2.3 - ox);
  const fold = vnoise(qx * 0.8 + 11 + oy, qy * 0.8 + 4 + ox);
  const value = body * 0.82 + detail * 0.18 + 0.2 * (smooth(0.49, 0.54, fold) - 0.5);
  return clamp((value - 0.5) * 1.7 + 0.5);
}

interface Look {
  inks: readonly Vec3[];
  paper: Vec3;
  plates: boolean;
  pitch: number;
  angle: number;
  fade: RisoDotScreenFade;
  seed: number;
}

function rampAt(inks: readonly Vec3[], value: number): Vec3 {
  const at = clamp(value) * (inks.length - 1);
  const i = Math.min(inks.length - 2, Math.floor(at));
  const t = at - i;
  const a = inks[i];
  const b = inks[i + 1];
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

/** One frame of the shader as dots: calls `dot` with CSS-pixel position, radius and 0–255 color. */
function paintScreen(
  look: Look,
  width: number,
  height: number,
  phase: number,
  dot: (x: number, y: number, radius: number, color: Vec3, plate: boolean) => void,
) {
  const unit = Math.max(Math.sqrt(width * height), 240);
  const layers = look.plates ? Math.min(3, look.inks.length) : 1;
  const [pr, pg, pb] = look.paper;
  const darkPaper = pr * 0.299 + pg * 0.587 + pb * 0.114 < 110;
  for (let layer = 0; layer < layers; layer++) {
    const angle = look.angle + (look.plates ? layer * 0.5236 : 0);
    const salt = look.seed + (look.plates ? layer * 1.9 : 0);
    const probe = dotScreenCell(0.5, 0.5, width, height, look.pitch, angle);
    const pitch = probe.pitchPx;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const reach = Math.ceil(Math.hypot(width, height) / pitch) + 1;
    for (let j = -reach; j <= reach; j++) {
      for (let i = -reach; i <= reach; i++) {
        const mx = (i + 0.5) * pitch;
        const my = (j + 0.5) * pitch;
        // y up, like gl_FragCoord.
        const cx = mx * cos - my * sin - (look.plates ? layer * 1.5 : 0);
        const cy = mx * sin + my * cos + (look.plates ? layer * 1.05 : 0);
        if (cx < -pitch || cy < -pitch || cx > width + pitch || cy > height + pitch) continue;
        const value = fieldAt((cx / unit) * 1.75, ((height - cy) / unit) * 1.75, phase, salt);
        let ink = look.plates ? 0.9 * smooth(0.3, 0.85, value) : lerp(0.05, 0.9, smooth(0.08, 0.9, value));
        if (look.fade !== "none") {
          ink *= smooth(0, 0.2 * height, Math.min(cy, height - cy));
          if (look.fade === "edges") ink *= smooth(0, 0.2 * width, Math.min(cx, width - cx));
        }
        const radius = dotScreenRadius(ink, pitch) * pitch;
        if (radius < 0.25) continue;
        const color = look.plates ? look.inks[layer] : rampAt(look.inks, smooth(0.1, 0.92, value));
        dot(cx, height - cy, radius, color, look.plates && !darkPaper);
      }
    }
  }
}

/* -------------------------------------------------------------------------------------- hooks */

const readDark = () => document.documentElement.dataset.theme === "dark";

/** True while the element is in or near the viewport, so only those screens hold a WebGL context. */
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
  pressX: number;
  pressY: number;
  pressedAt: number;
}

interface SurfaceProps {
  colors: readonly string[];
  paper: string;
  plates: boolean;
  pitch: number;
  angle: number;
  loop: number;
  progress: number | undefined;
  fade: RisoDotScreenFade;
  seed: number;
  sleep: boolean;
  isDark: boolean;
  getHost: () => HTMLDivElement | null;
  getPointer: () => Pointer;
  getClock: () => number;
  addClock: (seconds: number) => void;
}

/** The canvas. Mounted only near the viewport; unmounting releases the GPU context. */
function Surface(props: SurfaceProps) {
  const { colors, paper, plates, pitch, angle, loop, progress, fade, seed, sleep, isDark, getHost, getPointer, getClock, addClock } = props;
  const cache = useRef<{ key: string; inks: Vec3[]; paper: Vec3 } | null>(null);
  const bend = useRef({ x: 0, y: 0, at: 0 });
  const fallbackRef = useRef<HTMLCanvasElement>(null);

  const resolve = (element: Element) => {
    const key = `${isDark}|${paper}|${colors.join("|")}`;
    if (cache.current?.key !== key) {
      const inks = colors.slice(0, MAX_COLORS).map((color) => cssColorToRgb(color, element));
      if (inks.length === 1) inks.push(inks[0]);
      cache.current = { key, inks, paper: cssColorToRgb(paper, element) };
    }
    return cache.current;
  };

  const { ref, status, time } = useShaderCanvas({
    fragmentShader: FRAGMENT_SHADER,
    paused: sleep,
    maxDpr: 2,
    staticTime: STILL_PROGRESS * loop,
    uniforms: (): Record<string, UniformValue> => {
      const host = getHost();
      if (!host) return {};
      const look = resolve(host);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pointer = getPointer();
      const now = performance.now() / 1000;
      const dt = Math.min(0.1, now - bend.current.at);
      bend.current.at = now;
      const ease = 1 - Math.exp(-dt * 1.6);
      bend.current.x += ((pointer.inside ? (pointer.x - 0.5) * 0.5 : 0) - bend.current.x) * ease;
      bend.current.y += ((pointer.inside ? (pointer.y - 0.5) * 0.5 : 0) - bend.current.y) * ease;
      const age = now - pointer.pressedAt;
      const press = age < PRESS_SECONDS ? Math.min(1, age / 0.09) * (1 - age / PRESS_SECONDS) ** 2 : 0;
      const flat = new Float32Array(MAX_COLORS * 3);
      look.inks.forEach((ink, i) => flat.set([ink[0] / 255, ink[1] / 255, ink[2] / 255], i * 3));
      const [r, g, b] = look.paper;
      return {
        u_colors: flat,
        u_count: look.inks.length,
        u_paper: [r / 255, g / 255, b / 255],
        u_screen: r * 0.299 + g * 0.587 + b * 0.114 < 110 ? 1 : 0,
        u_dpr: dpr,
        u_pitch: pitch,
        u_angle: (angle * Math.PI) / 180,
        u_loop: loop,
        u_progress: progress === undefined ? -1 : fract(progress),
        u_offset: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : getClock(),
        u_seed: seed % 97,
        u_plates: plates ? 1 : 0,
        u_fade: fade === "y" ? 1 : fade === "edges" ? 2 : 0,
        u_bend: [bend.current.x, bend.current.y],
        u_press: [pointer.pressX, pointer.pressY, press],
      };
    },
  });

  // Keep the loop point across unmounts, so scrolling back does not restart the gradient.
  useEffect(() => {
    const clock = time;
    return () => {
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) addClock(clock.current);
    };
  }, [addClock, time]);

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
      const element = canvas.parentElement ?? document.body;
      const look: Look = {
        inks: colors.slice(0, MAX_COLORS).map((color) => cssColorToRgb(color, element)),
        paper: cssColorToRgb(paper, element),
        plates,
        pitch: Math.round(pitch),
        angle: (angle * Math.PI) / 180,
        fade,
        seed: seed % 97,
      };
      if (look.inks.length === 1) look.inks = [look.inks[0], look.inks[0]];
      context.fillStyle = `rgb(${look.paper.join(" ")})`;
      context.fillRect(0, 0, width, height);
      paintScreen(look, width, height, fract(progress ?? STILL_PROGRESS), (x, y, radius, color, multiply) => {
        context.globalCompositeOperation = multiply ? "multiply" : "source-over";
        context.fillStyle = `rgb(${color.map(Math.round).join(" ")})`;
        context.beginPath();
        context.arc(x, y, radius, 0, Math.PI * 2);
        context.fill();
      });
    };
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [fallback, colors, paper, plates, pitch, angle, fade, seed, progress, isDark]);

  return (
    <div ref={ref} aria-hidden="true" className="absolute inset-0">
      {fallback ? <canvas ref={fallbackRef} className="absolute inset-0 size-full" /> : null}
    </div>
  );
}

/* ---------------------------------------------------------------------------------- component */

/** A looping soft gradient printed through a rotated dot screen. Decorative; content goes on top. */
export function RisoDotScreen({
  colors,
  palette,
  paper,
  mode = "tint",
  pitch = 7,
  angle = 15,
  loop = 20,
  progress,
  fade = "y",
  interactive = true,
  seed = 1,
  paused = false,
  children,
  className,
  style,
  onPointerDown,
  onPointerMove,
  onPointerLeave,
  ...props
}: RisoDotScreenProps) {
  const { ref, near } = useNearViewport();
  const isDark = useSyncExternalStore(observeTheme, readDark, () => false);
  const clock = useRef(0);
  const pointer = useRef<Pointer>({ x: 0.5, y: 0.5, inside: false, pressX: 0, pressY: 0, pressedAt: -10 });
  const getHost = useCallback(() => ref.current, [ref]);
  const getPointer = useCallback(() => pointer.current, []);
  const getClock = useCallback(() => clock.current, []);
  const addClock = useCallback((seconds: number) => {
    clock.current += seconds;
  }, []);

  const theme = isDark ? DARK : LIGHT;
  const fromPalette = palette
    ? [`color-mix(in srgb, ${palette.primary} 70%, ${palette.background})`, palette.primary, palette.accent]
    : null;
  const inks = colors?.length ? colors : (fromPalette ?? theme.colors);
  const sheet = paper ?? palette?.background;

  const track = (event: ReactPointerEvent<HTMLDivElement>, press: boolean) => {
    if (!interactive) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const state = pointer.current;
    state.x = (event.clientX - rect.left) / rect.width;
    state.y = (event.clientY - rect.top) / rect.height;
    state.inside = true;
    if (press) {
      state.pressX = event.clientX - rect.left;
      state.pressY = event.clientY - rect.top;
      state.pressedAt = performance.now() / 1000;
    }
  };

  return (
    <div
      {...props}
      ref={ref}
      className={cn("relative isolate min-h-48 overflow-hidden bg-[#f8f1e4] dark:bg-[#14111c]", className)}
      style={sheet ? { backgroundColor: sheet, ...style } : style}
      onPointerDown={(event) => {
        onPointerDown?.(event);
        track(event, true);
      }}
      onPointerMove={(event) => {
        onPointerMove?.(event);
        track(event, false);
      }}
      onPointerLeave={(event) => {
        onPointerLeave?.(event);
        pointer.current.inside = false;
      }}
    >
      {near ? (
        <div className="absolute inset-0 -z-10">
          <Surface
            colors={inks}
            paper={sheet ?? theme.paper}
            plates={mode === "plates"}
            pitch={clamp(pitch, 3, 24)}
            angle={angle}
            loop={Math.max(1, loop)}
            progress={progress}
            fade={fade}
            seed={seed}
            sleep={paused || (progress !== undefined && !interactive)}
            isDark={isDark}
            getHost={getHost}
            getPointer={getPointer}
            getClock={getClock}
            addClock={addClock}
          />
        </div>
      ) : null}
      {children}
    </div>
  );
}
