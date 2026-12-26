"use client";

import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { cubicBezier } from "motion/react";
import { cn } from "@/lib/utils";
import { hexToVec3 } from "@/lib/color";
import { ease } from "@/lib/motion";
import { contourPath, contourTear, GLSL_CONTOUR } from "@/lib/webgl/contour.glsl";
import { useShaderCanvas } from "@/lib/webgl/use-shader-canvas";

export interface ContourLogoRevealProps extends Omit<ComponentProps<"div">, "children"> {
  /** The logo shown on top, as real DOM or SVG. Give a graphic-only logo its own text alternative. */
  logo?: ReactNode;
  /** Shape the lines wrap around: SVG path data, or plain text. It is fitted into the logo's box. @default "Orbiq" */
  mask?: string;
  /** Controlled map size, from a small rectangle around the logo (0) to the full frame (1). Omit to reveal on view. */
  progress?: number;
  /** Draw the map back and grow it again, over and over. Ignored when `progress` is set. @default false */
  loop?: boolean;
  /** How densely the ground is contoured: the number of levels across the slow noise. @default 6 */
  lines?: number;
  /** Line and pixel color (hex). @default "#f4f7ff" */
  lineColor?: string;
  /** Ground color (hex). @default "#2d46c8" */
  background?: string;
  /** Size of the pixels at the growing front, in CSS px. @default 8 */
  cell?: number;
  /** The pointer raises a small hill and a click drops a stone that sends rings through the lines. @default true */
  interactive?: boolean;
  /** Seed for the ground and the pixel edge. @default 1 */
  seed?: number;
  /** Freeze the map. @default false */
  paused?: boolean;
}

/* ----------------------------------------------------------------------------------- constants */

/** Samples per side of the logo distance field. */
const FIELD = 256;
const REVEAL_SECONDS = 1.6;
const HOLD_SECONDS = 4.4;
const RETRACT_SECONDS = 1.1;
const REST_SECONDS = 0.7;
const STONES = 4;
const STONE_LIFE = 2.6;
const STILL_TIME = 6;

const easeOut = cubicBezier(...ease.out);
const easeInOut = cubicBezier(...ease.inOut);

/* ------------------------------------------------------------------------------ distance field */

interface LogoField {
  /** Distance to the logo encoded in the red and green channels, for the shader. */
  texture: HTMLCanvasElement;
  /** The same distances in field samples, for the SVG fallback. */
  distance: Float32Array;
  /** Side of the square the field covers, in CSS px, centered on the logo. */
  side: number;
}

interface Layout {
  width: number;
  height: number;
  /** Logo center. */
  x: number;
  y: number;
  logoWidth: number;
  logoHeight: number;
}

/** One pass of the exact squared-distance transform (Felzenszwalb and Huttenlocher). */
function transform1d(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array) {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    v[++k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
  }
}

/** Distance in samples from every sample to the nearest inside one, softened so lines stay round. */
function distanceFrom(inside: Uint8Array, n: number): Float32Array {
  const grid = new Float64Array(n * n);
  for (let i = 0; i < n * n; i++) grid[i] = inside[i] ? 0 : 1e12;
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  for (let x = 0; x < n; x++) {
    for (let y = 0; y < n; y++) f[y] = grid[y * n + x];
    transform1d(f, n, d, v, z);
    for (let y = 0; y < n; y++) grid[y * n + x] = d[y];
  }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) f[x] = grid[y * n + x];
    transform1d(f, n, d, v, z);
    for (let x = 0; x < n; x++) grid[y * n + x] = d[x];
  }
  let out: Float32Array<ArrayBuffer> = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) out[i] = Math.min(Math.sqrt(grid[i]), FIELD - 1);
  // Two passes of a small box blur, across then down.
  for (let pass = 0; pass < 4; pass++) {
    const next = new Float32Array(n * n);
    const step = pass % 2 ? n : 1;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const along = pass % 2 ? y : x;
        let sum = 0;
        for (let k = -3; k <= 3; k++) sum += out[y * n + x + (Math.min(n - 1, Math.max(0, along + k)) - along) * step];
        next[y * n + x] = sum / 7;
      }
    }
    out = next;
  }
  return out;
}

const isPathData = (mask: string) => /^\s*[Mm]\s*-?\.?\d/.test(mask);

/** Fills the mask, fitted and centered, into a `width × height` box around the canvas center. */
function paintMask(context: CanvasRenderingContext2D, mask: string, width: number, height: number) {
  const center = FIELD / 2;
  context.fillStyle = "#000";
  if (isPathData(mask)) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", mask);
    svg.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
    svg.appendChild(path);
    document.body.appendChild(svg);
    const box = path.getBBox();
    svg.remove();
    if (box.width <= 0 || box.height <= 0) return;
    const scale = Math.min(width / box.width, height / box.height);
    context.translate(center - (box.x + box.width / 2) * scale, center - (box.y + box.height / 2) * scale);
    context.scale(scale, scale);
    context.fill(new Path2D(mask));
    return;
  }
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = "700 100px ui-sans-serif, system-ui, sans-serif";
  const metrics = context.measureText(mask);
  const ascent = metrics.actualBoundingBoxAscent;
  const descent = metrics.actualBoundingBoxDescent;
  if (metrics.width <= 0) return;
  const scale = Math.min(width / metrics.width, height / Math.max(1, ascent + descent));
  context.translate(center, center);
  context.scale(scale, scale);
  context.fillText(mask, 0, (ascent - descent) / 2);
}

function buildField(mask: string, layout: Layout): LogoField | null {
  const texture = document.createElement("canvas");
  texture.width = FIELD;
  texture.height = FIELD;
  const context = texture.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  const reach = Math.max(120, Math.min(layout.width, layout.height) * 0.42);
  const side = Math.max(layout.logoWidth, layout.logoHeight, 1) + 2 * reach;
  const perPixel = FIELD / side;
  context.save();
  paintMask(context, mask, layout.logoWidth * perPixel, layout.logoHeight * perPixel);
  context.restore();
  const image = context.getImageData(0, 0, FIELD, FIELD);
  const inside = new Uint8Array(FIELD * FIELD);
  for (let i = 0; i < inside.length; i++) inside[i] = image.data[i * 4 + 3] > 96 ? 1 : 0;
  const distance = distanceFrom(inside, FIELD);
  for (let i = 0; i < inside.length; i++) {
    const value = Math.round((distance[i] / FIELD) * 65535);
    image.data[i * 4] = value >> 8;
    image.data[i * 4 + 1] = value & 255;
    image.data[i * 4 + 2] = 0;
    image.data[i * 4 + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  return { texture, distance, side };
}

/* ----------------------------------------------------------------------------------- the shader */

const FRAGMENT = /* glsl */ `${GLSL_CONTOUR}
uniform sampler2D u_field;
uniform vec2 u_size;
uniform vec2 u_logo;
uniform vec2 u_logoSize;
uniform float u_side;
uniform float u_clock;
uniform float u_progress;
uniform float u_lines;
uniform float u_cell;
uniform float u_seed;
uniform vec3 u_line;
uniform vec3 u_ground;
uniform vec3 u_hill;
uniform vec3 u_stones[${STONES}];

float fieldTexel(ivec2 p) {
  p = clamp(p, ivec2(0), ivec2(${FIELD - 1}));
  vec2 v = texelFetch(u_field, ivec2(p.x, ${FIELD - 1} - p.y), 0).rg;
  return dot(floor(v * 255.0 + 0.5), vec2(256.0, 1.0)) / 65535.0 * ${FIELD}.0;
}

float logoDistance(vec2 p) {
  vec2 uv = (p - u_logo) / u_side + 0.5;
  vec2 inside = clamp(uv, 0.0, 1.0);
  vec2 g = inside * ${FIELD}.0 - 0.5;
  vec2 base = floor(g);
  vec2 f = g - base;
  ivec2 i = ivec2(base);
  float top = mix(fieldTexel(i), fieldTexel(i + ivec2(1, 0)), f.x);
  float bottom = mix(fieldTexel(i + ivec2(0, 1)), fieldTexel(i + ivec2(1, 1)), f.x);
  return (mix(top, bottom, f.y) / ${FIELD}.0 + length(uv - inside)) * u_side;
}

float height(vec2 p) {
  float unit = clamp(min(u_size.x, u_size.y) / 560.0, 0.7, 1.4);
  vec2 q = (p - u_logo) / unit;
  highp uint seed = uint(u_seed);
  float t = u_clock;
  q += 46.0 * (vec2(
    contourValueNoise(q / vec2(90.0, 70.0) + vec2(t * 0.05, 0.0), seed + 11u),
    contourValueNoise(q / vec2(70.0, 120.0) - vec2(0.0, t * 0.04), seed + 23u)) - 0.5);
  float n = contourValueNoise(q / vec2(190.0, 105.0) + vec2(t * 0.022, t * 0.009), seed)
    + 0.42 * contourValueNoise(q / vec2(48.0, 104.0) - vec2(t * 0.03, t * 0.018), seed + 7u);
  float level = n * u_lines;
  // Steep banks: a few lines bunch together along them.
  level += 2.6 * smoothstep(0.52, 0.6, contourValueNoise(q / vec2(230.0, 84.0) + vec2(t * 0.014, 0.0), seed + 17u));

  float reach = max(120.0, min(u_size.x, u_size.y) * 0.42);
  float near = 1.0 - clamp((logoDistance(p) - 14.0) / (reach - 14.0), 0.0, 1.0);
  level = mix(level, floor(0.72 * u_lines + 6.0) + 0.5, near * near);

  vec2 away = p - u_hill.xy;
  level += u_hill.z * 1.6 * exp(-dot(away, away) / 3600.0);
  for (int i = 0; i < ${STONES}; i++) {
    vec3 stone = u_stones[i];
    if (stone.z < 0.0) continue;
    float wave = length(p - stone.xy) - stone.z * 220.0;
    float envelope = exp(-wave * wave / 1200.0) * exp(-stone.z * 1.2) * min(1.0, stone.z * 8.0);
    level += 0.4 * sin(wave * 0.12) * envelope;
  }
  return level;
}

float stoneRings(vec2 p, float scale) {
  float ink = 0.0;
  for (int i = 0; i < ${STONES}; i++) {
    vec3 stone = u_stones[i];
    if (stone.z < 0.0) continue;
    float distance = length(p - stone.xy);
    for (int k = 0; k < 3; k++) {
      float radius = stone.z * 220.0 - float(k) * 20.0;
      if (radius <= 0.0) continue;
      float line = clamp((0.7 - abs(distance - radius)) * scale + 0.5, 0.0, 1.0);
      ink = max(ink, line * exp(-stone.z * 1.4) * (1.0 - 0.3 * float(k)));
    }
  }
  return ink;
}

// Cells behind the front, negative outside it.
float frontDepth(vec2 center) {
  float grow = u_progress;
  vec2 small = 0.5 * u_logoSize + vec2(32.0, max(64.0, 0.45 * u_logoSize.x));
  vec2 full = max(u_logo, u_size - u_logo) - 2.0 * u_cell;
  vec2 halfSize = mix(small, max(small, full), grow);
  vec2 room = (halfSize - abs(center - u_logo)) / u_cell;
  float ragged = smoothstep(0.0, 0.2, grow);
  highp uint seed = uint(u_seed);
  highp ivec2 block = ivec2(floor(center / (u_cell * vec2(7.0, 5.0))));
  highp ivec2 cellId = ivec2(floor(center / u_cell));
  float steps = floor((contourHash(block, seed + 31u) - 0.4) * 4.0);
  return min(room.x, room.y) + ragged * (steps - 1.4 * contourHash(cellId, seed + 37u));
}

void main() {
  vec2 scale = u_resolution / u_size;
  vec2 p = vec2(gl_FragCoord.x, u_resolution.y - gl_FragCoord.y) / scale;

  float level = height(p);
  float strength = mix(0.78, 0.95, step(mod(floor(level + 0.5), 4.0), 0.5));
  float thin = contourLines(level, 1.0, 1.2 * scale.x, 4.0) * strength;

  vec2 center = (floor(p / u_cell) + 0.5) * u_cell;
  float depth = frontDepth(center);
  float band = 4.0 * smoothstep(0.0, 0.25, u_progress);

  float ink = 0.0;
  float glow = 0.0;
  if (depth >= band) {
    ink = max(thin, stoneRings(p, scale.x));
    float d = logoDistance(p);
    glow = 0.09 * exp(-d * d / 5200.0);
  } else if (depth >= 0.0 && band > 0.0) {
    highp uint seed = uint(u_seed);
    highp ivec2 cellId = ivec2(floor(p / u_cell));
    float c = height(center);
    vec2 gradient = vec2(height(center + vec2(1.0, 0.0)) - c, height(center + vec2(0.0, 1.0)) - c);
    float dist = abs(c - floor(c + 0.5)) / max(length(gradient), 0.0005);
    highp ivec2 block = ivec2(floor(center / (u_cell * 3.0)));
    bool edge = depth < 1.0 && contourHash(cellId, seed + 41u) > 0.12;
    bool cluster = depth < 2.5 && contourHash(block, seed + 43u) > 0.84;
    if (edge || cluster || dist < u_cell * 0.55) {
      bool small = !cluster && contourHash(cellId, seed + 47u) < 0.55;
      float halfSide = small ? u_cell * 0.22 : u_cell * 0.5 - 0.6;
      vec2 off = abs(p - center);
      ink = clamp((halfSide - max(off.x, off.y)) * scale.x + 0.5, 0.0, 1.0);
    }
  }
  vec3 ground = mix(u_ground, u_line, glow);
  fragColor = vec4(mix(ground, u_line, ink), 1.0);
}`;

/* ----------------------------------------------------------------------- twin for the fallback */

const hash = (x: number, y: number, seed: number): number => {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(seed, 0x9e3779b9);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 8) / 16777216;
};

const noise = (x: number, y: number, seed: number): number => {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const top = hash(ix, iy, seed) + (hash(ix + 1, iy, seed) - hash(ix, iy, seed)) * ux;
  const bottom = hash(ix, iy + 1, seed) + (hash(ix + 1, iy + 1, seed) - hash(ix, iy + 1, seed)) * ux;
  return top + (bottom - top) * uy;
};

function sampleDistance(field: LogoField, layout: Layout, x: number, y: number): number {
  const u = (x - layout.x) / field.side + 0.5;
  const v = (y - layout.y) / field.side + 0.5;
  const cu = Math.min(1, Math.max(0, u));
  const cv = Math.min(1, Math.max(0, v));
  const gx = Math.min(FIELD - 1, Math.max(0, cu * FIELD - 0.5));
  const gy = Math.min(FIELD - 1, Math.max(0, cv * FIELD - 0.5));
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const x1 = Math.min(FIELD - 1, x0 + 1);
  const y1 = Math.min(FIELD - 1, y0 + 1);
  const d = field.distance;
  const top = d[y0 * FIELD + x0] + (d[y0 * FIELD + x1] - d[y0 * FIELD + x0]) * (gx - x0);
  const bottom = d[y1 * FIELD + x0] + (d[y1 * FIELD + x1] - d[y1 * FIELD + x0]) * (gx - x0);
  return ((top + (bottom - top) * (gy - y0)) / FIELD + Math.hypot(u - cu, v - cv)) * field.side;
}

/** Ground height in levels at a point, without the pointer hill and stones. */
function groundLevel(field: LogoField, layout: Layout, x: number, y: number, lines: number, seed: number): number {
  const unit = Math.min(1.4, Math.max(0.7, Math.min(layout.width, layout.height) / 560));
  let qx = (x - layout.x) / unit;
  let qy = (y - layout.y) / unit;
  const t = STILL_TIME;
  const wx = 46 * (noise(qx / 90 + t * 0.05, qy / 70, seed + 11) - 0.5);
  const wy = 46 * (noise(qx / 70, qy / 120 - t * 0.04, seed + 23) - 0.5);
  qx += wx;
  qy += wy;
  const n =
    noise(qx / 190 + t * 0.022, qy / 105 + t * 0.009, seed) +
    0.42 * noise(qx / 48 - t * 0.03, qy / 104 - t * 0.018, seed + 7);
  const reach = Math.max(120, Math.min(layout.width, layout.height) * 0.42);
  const near = 1 - Math.min(1, Math.max(0, (sampleDistance(field, layout, x, y) - 14) / (reach - 14)));
  const bank = Math.min(1, Math.max(0, (noise(qx / 230 + t * 0.014, qy / 84, seed + 17) - 0.52) / 0.08));
  const level = n * lines + 2.6 * bank * bank * (3 - 2 * bank);
  return level + (Math.floor(0.72 * lines + 6) + 0.5 - level) * near * near;
}

interface FallbackProps {
  layout: Layout;
  field: LogoField;
  progress: number;
  lines: number;
  seed: number;
  cell: number;
  color: string;
}

/** The still map as SVG: marching squares over the same ground, cut at the front. */
function FallbackMap({ layout, field, progress, lines, seed, cell, color }: FallbackProps) {
  const clip = useId();
  const step = 5;
  const cols = Math.max(2, Math.ceil(layout.width / step) + 1);
  const rows = Math.max(2, Math.ceil(layout.height / step) + 1);
  const values = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      values[j * cols + i] = groundLevel(field, layout, (i * layout.width) / (cols - 1), (j * layout.height) / (rows - 1), lines, seed);
    }
  }
  const grid = { values, cols, rows, width: layout.width, height: layout.height };
  let min = Infinity;
  let max = -Infinity;
  for (const value of values) {
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  let path = "";
  for (let level = Math.ceil(min); level <= max; level++) path += contourPath(grid, level);

  const smallX = layout.logoWidth / 2 + 32;
  const smallY = layout.logoHeight / 2 + Math.max(64, 0.45 * layout.logoWidth);
  const fullX = Math.max(layout.x, layout.width - layout.x) - 2 * cell;
  const fullY = Math.max(layout.y, layout.height - layout.y) - 2 * cell;
  const halfX = smallX + (Math.max(smallX, fullX) - smallX) * progress;
  const halfY = smallY + (Math.max(smallY, fullY) - smallY) * progress;
  const left = Math.round(layout.x - halfX);
  const top = Math.round(layout.y - halfY);
  const width = Math.round(halfX * 2);
  const height = Math.round(halfY * 2);
  const squares: ReactNode[] = [];
  for (let x = left; x < left + width; x += cell) {
    if (contourTear(x, top, seed) > -0.1) squares.push(<rect key={`t${x}`} x={x} y={top - cell} width={cell - 1} height={cell - 1} />);
    if (contourTear(x, top + height, seed) > -0.1) squares.push(<rect key={`b${x}`} x={x} y={top + height} width={cell - 1} height={cell - 1} />);
  }
  return (
    <svg className="absolute inset-0 size-full" viewBox={`0 0 ${layout.width} ${layout.height}`} preserveAspectRatio="none">
      <clipPath id={clip}>
        <rect x={left} y={top} width={width} height={height} />
      </clipPath>
      <path d={path} clipPath={`url(#${clip})`} fill="none" stroke={color} strokeWidth={1.2} strokeOpacity={0.8} />
      <g fill={color}>{progress > 0.05 && squares}</g>
    </svg>
  );
}

/* ------------------------------------------------------------------------------------ the layer */

interface Stone {
  x: number;
  y: number;
  age: number;
}

interface MapState {
  /** Seconds since the map first came into view. */
  played: number;
  clock: number;
  shown: number;
  hill: number;
  hillTarget: number;
  x: number;
  y: number;
  last: number;
  seen: boolean;
  stones: Stone[];
}

interface MapLayerProps {
  layout: Layout;
  field: LogoField;
  progress: number | undefined;
  loop: boolean;
  lines: number;
  lineColor: string;
  background: string;
  cell: number;
  interactive: boolean;
  seed: number;
  paused: boolean;
}

/** Target map size `seconds` after it came into view. */
function revealAt(seconds: number, loop: boolean): number {
  const cycle = REVEAL_SECONDS + HOLD_SECONDS + RETRACT_SECONDS + REST_SECONDS;
  const t = loop ? seconds % cycle : seconds;
  if (t < REVEAL_SECONDS) return easeOut(t / REVEAL_SECONDS);
  if (!loop || t < REVEAL_SECONDS + HOLD_SECONDS) return 1;
  if (t < REVEAL_SECONDS + HOLD_SECONDS + RETRACT_SECONDS) return 1 - easeInOut((t - REVEAL_SECONDS - HOLD_SECONDS) / RETRACT_SECONDS);
  return 0;
}

/** Holds the WebGL context. It is only mounted near the viewport, so unmounting frees it. */
function MapLayer({ layout, field, progress, loop, lines, lineColor, background, cell, interactive, seed, paused }: MapLayerProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const state = useRef<MapState>({ played: 0, clock: 0, shown: 0, hill: 0, hillTarget: 0, x: 0, y: 0, last: 0, seen: false, stones: [] });
  const stoneData = useRef(new Float32Array(STONES * 3));
  // Only ever rendered on the client.
  const [reducedMotion] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)"));
  // Phones get wider spacing with the same line width.
  const density = layout.width < 520 ? lines * 0.75 : lines;

  const { ref, status } = useShaderCanvas<HTMLDivElement>({
    fragmentShader: FRAGMENT,
    paused,
    staticTime: STILL_TIME,
    uniforms: () => {
      const s = state.current;
      const now = performance.now();
      const dt = s.last ? Math.min((now - s.last) / 1000, 0.1) : 0;
      s.last = now;
      const still = paused || reducedMotion.matches;
      if (!still) {
        s.clock += dt;
        if (s.seen) s.played += dt;
        s.hill += (s.hillTarget - s.hill) * (1 - Math.exp(-dt * 5));
        for (const stone of s.stones) stone.age += dt;
        s.stones = s.stones.filter((stone) => stone.age < STONE_LIFE);
      }
      const target = progress === undefined ? (still ? 1 : revealAt(s.played, loop)) : Math.min(1, Math.max(0, progress));
      s.shown = still || progress === undefined ? target : s.shown + (target - s.shown) * (1 - Math.exp(-dt * 6));
      stoneData.current.fill(-1);
      s.stones.forEach((stone, i) => stoneData.current.set([stone.x, stone.y, stone.age], i * 3));
      return {
        u_field: field.texture,
        u_size: [layout.width, layout.height],
        u_logo: [layout.x, layout.y],
        u_logoSize: [layout.logoWidth, layout.logoHeight],
        u_side: field.side,
        u_clock: still ? STILL_TIME : s.clock,
        u_progress: s.shown,
        u_lines: density,
        u_cell: cell,
        u_seed: Math.abs(Math.round(seed)) % 997,
        u_line: hexToVec3(lineColor),
        u_ground: hexToVec3(background),
        u_hill: [s.x, s.y, still ? 0 : s.hill],
        u_stones: stoneData.current,
      };
    },
  });

  useEffect(() => {
    const element = rootRef.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[entries.length - 1].isIntersecting) state.current.seen = true;
      },
      { threshold: 0.25 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const element = rootRef.current;
    if (!element || !interactive) return;
    const at = (event: PointerEvent) => {
      const box = element.getBoundingClientRect();
      const x = event.clientX - box.left;
      const y = event.clientY - box.top;
      return { x, y, inside: x >= 0 && y >= 0 && x <= box.width && y <= box.height };
    };
    const move = (event: PointerEvent) => {
      const point = at(event);
      state.current.hillTarget = point.inside ? 1 : 0;
      if (!point.inside) return;
      state.current.x = point.x;
      state.current.y = point.y;
    };
    const down = (event: PointerEvent) => {
      const point = at(event);
      if (!point.inside) return;
      move(event);
      state.current.stones = [...state.current.stones.slice(1 - STONES), { x: point.x, y: point.y, age: 0 }];
    };
    const release = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") state.current.hillTarget = 0;
    };
    const leave = () => {
      state.current.hillTarget = 0;
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", down, { passive: true });
    window.addEventListener("pointerup", release, { passive: true });
    window.addEventListener("pointercancel", leave);
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", leave);
      document.documentElement.removeEventListener("pointerleave", leave);
    };
  }, [interactive]);

  return (
    <div ref={rootRef} className="absolute inset-0">
      <div ref={ref} className="absolute inset-0" />
      {status === "fallback" && (
        <FallbackMap
          layout={layout}
          field={field}
          progress={progress === undefined ? 1 : Math.min(1, Math.max(0, progress))}
          lines={density}
          seed={Math.abs(Math.round(seed)) % 997}
          cell={cell}
          color={lineColor}
        />
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------------- the component */

function DefaultLogo() {
  return (
    <span className="inline-flex items-center gap-2 text-4xl font-bold tracking-tight sm:text-5xl">
      <svg viewBox="0 0 24 24" className="size-[1.1em]" fill="none" stroke="currentColor" strokeWidth={2.4} aria-hidden="true">
        <circle cx="12" cy="12" r="8" />
        <circle cx="17.5" cy="6.5" r="2.5" fill="currentColor" stroke="none" />
      </svg>
      Orbiq
    </span>
  );
}

/**
 * A logo that shapes the ground around it: contour lines spread out from it like a sea chart, and
 * the front of the spread is made of pixels.
 *
 * ```tsx
 * <ContourLogoReveal mask="Orbiq" logo={<OrbiqLogo />} loop className="h-96" />
 * ```
 */
export function ContourLogoReveal({
  logo,
  mask = "Orbiq",
  progress,
  loop = false,
  lines = 6,
  lineColor = "#f4f7ff",
  background = "#2d46c8",
  cell = 8,
  interactive = true,
  seed = 1,
  paused = false,
  className,
  style,
  ...props
}: ContourLogoRevealProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const logoRef = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [scene, setScene] = useState<{ layout: Layout; field: LogoField } | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const observer = new IntersectionObserver((entries) => setNear(entries[entries.length - 1].isIntersecting), { rootMargin: "160px" });
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  // The distance field is only made again when the mask or the sizes change.
  useEffect(() => {
    const root = rootRef.current;
    const mark = logoRef.current;
    if (!near || !root || !mark) return;
    let key = "";
    let alive = true;
    const measure = () => {
      if (!alive) return;
      const layout: Layout = {
        width: root.clientWidth,
        height: root.clientHeight,
        x: mark.offsetLeft + mark.offsetWidth / 2,
        y: mark.offsetTop + mark.offsetHeight / 2,
        logoWidth: mark.offsetWidth,
        logoHeight: mark.offsetHeight,
      };
      const next = Object.values(layout).join(" ");
      if (next === key || layout.width === 0 || layout.height === 0) return;
      const field = buildField(mask, layout);
      if (!field) return;
      key = next;
      setScene({ layout, field });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    observer.observe(mark);
    void document.fonts.ready.then(() => {
      key = "";
      measure();
    });
    return () => {
      alive = false;
      observer.disconnect();
    };
  }, [near, mask]);

  return (
    <div
      ref={rootRef}
      className={cn("relative isolate grid min-h-80 w-full place-items-center overflow-hidden", className)}
      style={{ background, color: lineColor, ...style }}
      {...props}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        {near && scene && (
          <MapLayer
            layout={scene.layout}
            field={scene.field}
            progress={progress}
            loop={loop}
            lines={lines}
            lineColor={lineColor}
            background={background}
            cell={Math.max(4, cell)}
            interactive={interactive}
            seed={seed}
            paused={paused}
          />
        )}
      </div>
      <div ref={logoRef} className="relative max-w-[70%]">
        {logo ?? <DefaultLogo />}
      </div>
    </div>
  );
}
