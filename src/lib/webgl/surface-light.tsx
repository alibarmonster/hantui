"use client";

import { useEffect, useRef } from "react";
import { isMotionValue, type MotionValue } from "motion/react";
import { cn } from "@/lib/utils";
import { GLSL_STUDIO } from "@/lib/webgl/studio.glsl";

export type SurfaceFinish = "gloss" | "satin" | "metal" | "foil";

export interface SurfaceLightProps {
  /** The surface's turn in degrees, as in CSS. Motion values redraw the light as they move. @default 0 */
  rotateX?: number | MotionValue<number>;
  rotateY?: number | MotionValue<number>;
  /**
   * What the surface is made of: a clear glossy coat, a soft satin one, brushed metal, or foil that
   * splits the reflection into color. @default "gloss"
   */
  finish?: SurfaceFinish;
  /** How strong the reflections and shading are (0–1). @default 1 */
  strength?: number;
  /** Viewing distance in px; match the CSS `perspective`. @default 900 */
  perspective?: number;
  /** How much the surface bulges: 0 is flat, 0.24 a card, 1 and up an inflated pouch. @default 0.24 */
  bow?: number;
  /** Corner radius in px. @default the parent's, or the previous sibling's when the parent has none */
  radius?: number;
  /** Classes for the canvas. */
  className?: string;
}

interface Surface {
  width: number;
  height: number;
  radius: number;
  rotateX: number;
  rotateY: number;
  perspective: number;
  finish: SurfaceFinish;
  strength: number;
  bow: number;
}

const FINISH: Record<SurfaceFinish, number> = { gloss: 0, satin: 1, metal: 2, foil: 3 };

const VERTEX = /* glsl */ `#version 300 es
out vec2 v_uv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  v_uv = vec2(p.x, 1.0 - p.y);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

/*
 * Draws only light: what the surface reflects and how much its own color darkens as it turns away.
 * Laid over any DOM content, the result composites like a real coat on top of the print.
 */
const FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
uniform vec2 u_size;
uniform float u_radius;
uniform vec2 u_turn;
uniform float u_distance;
uniform float u_strength;
uniform float u_bow;
uniform int u_finish;
in vec2 v_uv;
out vec4 fragColor;
${GLSL_STUDIO}
float outline(vec2 p) {
  vec2 q = abs(p) - u_size * 0.5 + u_radius;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - u_radius;
}
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
void main() {
  // CSS y points down; light y points up.
  vec2 p = (v_uv - 0.5) * u_size * vec2(1.0, -1.0);
  float d = outline(p);
  float inside = 1.0 - smoothstep(-0.9, 0.0, d);
  if (inside <= 0.0) { fragColor = vec4(0.0); return; }

  float cx = cos(u_turn.x), sx = sin(u_turn.x), cy = cos(u_turn.y), sy = sin(u_turn.y);
  mat3 rx = mat3(1.0, 0.0, 0.0, 0.0, cx, -sx, 0.0, sx, cx);
  mat3 ry = mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy);
  mat3 turn = rx * ry;

  vec2 e = vec2(0.75, 0.0);
  vec2 rim = vec2(outline(p + e.xy) - outline(p - e.xy), outline(p + e.yx) - outline(p - e.yx));
  rim /= max(length(rim), 1e-3);
  float bevel = smoothstep(-2.4, 0.0, d);
  vec3 n = vec3(rim * bevel * 1.1, 1.0);

  float rough = u_finish == 1 ? 0.46 : u_finish == 2 ? 0.3 : u_finish == 3 ? 0.2 : 0.12;
  float f0 = u_finish == 1 ? 0.045 : u_finish == 2 ? 0.34 : u_finish == 3 ? 0.2 : 0.085;
  // Nothing printed is perfectly flat: a slight bow bends the edge of the softbox across the card.
  n.xy += p / max(u_size.x, u_size.y) * u_bow;
  // An inflated surface also creases toward its seams.
  if (u_bow > 0.5) n.xy += vec2(sin(p.y * 0.21 + sin(p.x * 0.13) * 2.0), sin(p.x * 0.17 + p.y * 0.09)) * 0.16 * smoothstep(0.1, 0.5, abs(p.y) / u_size.y);
  float grain = hash(floor(p * 1.5)) - 0.5;
  n.xy += grain * (u_finish == 1 ? 0.05 : 0.012);
  // Brushed from top to bottom, so each stroke tips the surface a little sideways.
  float brush = hash(vec2(floor(p.x * 1.6), 3.0)) - 0.5;
  if (u_finish == 2 && u_bow < 0.5) n.x += brush * 0.16;
  n = normalize(turn * n);

  vec3 at = turn * vec3(p, 0.0);
  vec3 v = normalize(vec3(0.0, 0.0, u_distance) - at);
  float cosine = max(dot(n, v), 0.0);
  float f = fresnel(f0, cosine);
  vec3 r = reflect(-v, n);
  vec3 light;
  if (u_finish == 3) {
    // Foil: a fine grating sends each color off at its own angle.
    float phase = dot(r.xy, vec2(2.6, 1.9)) + (p.x + p.y) / u_size.x * 0.55;
    vec3 split = 0.5 + 0.5 * cos(6.2832 * (phase + vec3(0.0, 0.33, 0.67)));
    light = studio(r, rough) * mix(vec3(1.0), split * 1.5, 0.75) + split * 0.35;
  } else if (u_finish == 2) {
    light = vec3(0.0);
    for (int i = -2; i <= 2; i++) light += studio(normalize(r + vec3(float(i) * 0.14, 0.0, 0.0)), rough);
    light /= 5.0;
  } else {
    light = studio(r, rough);
  }
  // The even room light is already in the printed colors; only what stands out of it is added.
  light = max(light - 0.42, 0.0) * f;
  light = 1.0 - exp(-light * 1.15 * u_strength);

  float shade = clamp(1.0 - studioShade(n) + 0.02, 0.0, 0.7) * 0.75 * u_strength;
  shade = max(shade, bevel * 0.10 * u_strength);
  float gloss = max(light.r, max(light.g, light.b));
  fragColor = vec4(light, gloss + shade * (1.0 - gloss)) * inside;
}`;

/* One WebGL context lights every surface on the page; browsers only allow a handful of them. */
interface Studio {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  uniforms: Record<string, WebGLUniformLocation | null>;
}
let shared: Studio | null | undefined;

function createStudio(): Studio | null {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
  if (!gl) return null;
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      if (process.env.NODE_ENV !== "production") console.error(`SurfaceLight: shader failed to compile\n${gl.getShaderInfoLog(shader)}`);
      return null;
    }
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const uniforms: Studio["uniforms"] = {};
  for (const name of ["u_size", "u_radius", "u_turn", "u_distance", "u_strength", "u_finish", "u_bow"]) uniforms[name] = gl.getUniformLocation(program, name);
  // A lost context is rebuilt the next time something asks for light.
  canvas.addEventListener("webglcontextlost", () => (shared = undefined), { once: true });
  return { canvas, gl, uniforms };
}

function light(target: CanvasRenderingContext2D, surface: Surface) {
  if (shared === undefined) shared = createStudio();
  const { width, height } = target.canvas;
  if (!shared || !width || !height) return;
  const { canvas, gl, uniforms: u } = shared;
  if (canvas.width < width) canvas.width = width;
  if (canvas.height < height) canvas.height = height;
  gl.viewport(0, canvas.height - height, width, height);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.uniform2f(u.u_size, surface.width, surface.height);
  gl.uniform1f(u.u_radius, Math.min(surface.radius, surface.width / 2, surface.height / 2));
  gl.uniform2f(u.u_turn, (surface.rotateX * Math.PI) / 180, (surface.rotateY * Math.PI) / 180);
  gl.uniform1f(u.u_distance, surface.perspective);
  gl.uniform1f(u.u_strength, surface.strength);
  gl.uniform1f(u.u_bow, surface.bow);
  gl.uniform1i(u.u_finish, FINISH[surface.finish]);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  target.clearRect(0, 0, width, height);
  target.drawImage(canvas, 0, 0, width, height, 0, 0, width, height);
}

const read = (value: number | MotionValue<number>) => (isMotionValue(value) ? value.get() : value);

/**
 * Studio light for a card: lay it over any DOM content and the surface reflects a softbox that slides
 * as it turns, catches a bright line along its edges and darkens when it faces away. Nothing is drawn
 * without WebGL2. The parent needs `position: relative` and the card's own rotation passed in.
 */
export function SurfaceLight({ rotateX = 0, rotateY = 0, finish = "gloss", strength = 1, perspective = 900, bow = 0.24, radius, className }: SurfaceLightProps) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    let frame = 0;
    const size = { width: 0, height: 0, radius: 0 };

    const draw = () => {
      frame = 0;
      if (!size.width || !size.height) return;
      light(context, { ...size, rotateX: read(rotateX), rotateY: read(rotateY), perspective, finish, strength, bow });
    };
    const request = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const measure = () => {
      // Layout size: the CSS transform on the card must not change it.
      const width = canvas.offsetWidth;
      const height = canvas.offsetHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      const corner = (element: Element | null) => {
        if (!element) return 0;
        const value = getComputedStyle(element).borderTopLeftRadius;
        return value.includes("%") ? (parseFloat(value) / 100) * width : parseFloat(value) || 0;
      };
      Object.assign(size, { width, height, radius: radius ?? (corner(canvas.parentElement) || corner(canvas.previousElementSibling)) });
      request();
    };
    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    const stops = [rotateX, rotateY].filter((value) => isMotionValue(value)).map((value) => value.on("change", request));
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      stops.forEach((stop) => stop());
    };
  }, [rotateX, rotateY, finish, strength, perspective, bow, radius]);

  return <canvas ref={ref} aria-hidden="true" className={cn("pointer-events-none absolute inset-0 block size-full", className)} />;
}
