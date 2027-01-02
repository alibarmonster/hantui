/** The paint of Fold Layer Map: every layer of the field drawn back to front like torn paper. */

import { hexToVec3, type Vec3 } from "@/lib/color";
import { FOLD, FOLD_FIELD_GLSL, type FoldClock, type FoldScene } from "@/lib/fold-field/field";

const MAX_STOPS = 6;

/** The fixed colors around the layer colors, which differ between a light and a dark page. */
export interface FoldTheme {
  /** What the inner layers and the far side fade into. */
  paper: string;
  /** The pale wash just inside an edge, and how strong it is. */
  wash: string;
  washAmount: number;
  /** The bright rim. */
  glow: string;
  /** Multiplied into whatever a layer casts its shadow on. */
  shade: string;
}

export const FOLD_THEMES: Record<"light" | "dark", FoldTheme> = {
  light: { paper: "#f7f0e2", wash: "#fdf2da", washAmount: 0.86, glow: "#fffcf2", shade: "#bd8f84" },
  dark: { paper: "#17131f", wash: "#d9c7d6", washAmount: 0.3, glow: "#ffe9d2", shade: "#4a3a66" },
};

/** The default layer colors: persimmon and marigold running into jade and deep teal. */
export const FOLD_COLORS: Record<"light" | "dark", readonly string[]> = {
  light: ["#d63a0c", "#f26c08", "#fbae12", "#a6c330", "#079c72", "#08698c"],
  dark: ["#8f2418", "#b34d14", "#a97412", "#4d7a1e", "#08705a", "#0b4258"],
};

export const FOLD_SHADER = /* glsl */ `
${FOLD_FIELD_GLSL}
uniform float u_unit;
uniform vec2 u_center;
uniform float u_px;
uniform int u_strips;
uniform float u_strip[${FOLD.maxStrips}];
uniform float u_cut;
uniform float u_lift[${FOLD.maxLayers}];
uniform vec3 u_stops[${MAX_STOPS}];
uniform int u_stopCount;
uniform vec3 u_paper;
uniform vec3 u_wash;
uniform float u_washAmount;
uniform vec3 u_glow;
uniform vec3 u_shade;
uniform float u_rim;
uniform float u_grain;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec3 ramp(float t) {
  float at = clamp(t, 0.0, 1.0) * float(u_stopCount - 1);
  int i = int(min(floor(at), float(u_stopCount - 2)));
  return mix(u_stops[i], u_stops[i + 1], smoothstep(0.0, 1.0, at - float(i)));
}

// Where the color of a spot sits on the ramp: warm on the left, cool on the right, in soft pools.
float hue(float x, float y) {
  float across = u_form == 0 ? 0.57 + x * 0.92 - y * 0.12 : u_form == 1 ? 0.52 + x * 0.55 + y * 0.5 : 0.6 + x * 1.15 + y * 0.42;
  return across + 0.15 * sin(4.3 * x + 2.1 * y + 1.0) * sin(3.6 * y - 1.9 * x + 0.4) + 0.07 * sin(9.0 * x - 5.0 * y);
}

// The color inside a layer. d is the distance from its own edge, in field units.
vec3 fill(int id, float age, float x, float y, float d, float live) {
  float far = clamp(age / float(u_layers), 0.0, 1.0);
  float tone = u_shape[id].w * live * (1.0 - far);
  vec3 color = ramp(hue(x, y) + tone * 0.16);
  // Pools of deeper color, away from the edge.
  float pool = sin(6.1 * x + float(id) * 2.3) * sin(5.3 * y - float(id) * 1.7);
  color = mix(color, color * color, max(0.0, pool) * 0.3 * live * smoothstep(0.03, 0.12, d));
  color = mix(color, u_paper, (1.0 - far) * (1.0 - far) * 0.2 + max(0.0, -pool) * 0.16 * live);
  if (u_form != 0) {
    float dx = u_form == 1 ? ${FOLD.slopeDir[0].toFixed(3)} : ${FOLD.cliffDir[0].toFixed(3)};
    float dy = u_form == 1 ? ${FOLD.slopeDir[1].toFixed(3)} : ${FOLD.cliffDir[1].toFixed(3)};
    float open = x * dx + y * dy;
    color = mix(color, u_paper, smoothstep(u_form == 1 ? 0.08 : -0.08, u_form == 1 ? 0.56 : 0.44, open) * 0.94);
  }
  float pale = 0.74 * exp(-max(d, 0.0) / 0.043) + 0.22 * exp(-max(d, 0.0) / 0.13);
  pale *= 0.5 + 0.5 * smoothstep(0.4, 2.2, age);
  return mix(color, u_wash, pale * u_washAmount * live);
}

// One sheet laid over what is already there: its shadow first, then the sheet and its torn rim.
vec3 lay(vec3 under, vec3 sheet, float d, float lit, float lift, float born, float live, vec2 at) {
  float unit = u_unit / u_px;
  float dpx = d * unit;
  vec2 css = at / u_px;
  dpx += (noise(css * 0.16) - 0.5) * 2.8 + (noise(css * 0.55) - 0.5) * 1.1 + (hash(floor(at)) - 0.5) * 0.4;
  if (dpx < 1.0) {
    float below = min(dpx, 0.0);
    float reach = (8.0 + 0.032 * unit) * (1.0 + 0.9 * lift) * (1.0 + 0.5 * lit);
    float soft = exp(below / reach);
    float contact = exp(below / 4.0);
    float fall = clamp((soft * 0.62 + contact * 0.36) * (1.08 + 0.18 * lit + 0.55 * lift), 0.0, 1.0);
    vec3 deep = under * mix(vec3(1.0), under, 0.5) * mix(vec3(1.0), u_shade, 0.5);
    under = mix(under, deep, fall * born * live);
  }
  if (dpx > -4.0) {
    float rag = noise(css * 0.09 + 31.0);
    float width = 3.6 + 5.4 * rag * rag + 1.8 * lift;
    float core = 1.0 - smoothstep(0.0, width * 1.3, dpx);
    float halo = exp(-max(dpx, 0.0) / ((7.0 + 0.022 * unit) * (1.0 + 0.7 * lift)));
    float rim = clamp((core * 0.9 + halo * 0.62) * u_rim * (1.0 + 0.35 * lift), 0.0, 1.0) * live;
    vec3 color = mix(sheet, u_glow, max(rim, 0.07 * lift));
    float cover = smoothstep(-1.7, 1.5, dpx);
    // Loose fibers just past the edge.
    float fiber = step(hash(floor(at / max(1.0, u_px * 0.9)) + 17.0), exp(min(dpx, 0.0) / 1.5) * 0.24) * step(-4.0, dpx);
    cover = max(cover, fiber * 0.6 * min(1.0, u_rim) * live);
    under = mix(under, color, cover);
  }
  return under;
}

void main() {
  vec2 frag = vec2(gl_FragCoord.x, u_resolution.y - gl_FragCoord.y);
  vec2 at = frag;
  int strip = 0;
  if (u_strips > 1) {
    strip = int(min(floor(frag.x / u_resolution.x * float(u_strips)), float(u_strips - 1)));
    at.x += u_strip[strip];
  }
  float x = (at.x - u_center.x) / u_unit;
  float y = (at.y - u_center.y) / u_unit;
  float r = max(sqrt(x * x + y * y), 0.001);
  float count = float(u_layers);
  float lit = u_form == 0 ? (x * 0.55 + y * 0.835) / r : u_form == 1 ? -0.5 : 0.4;

  vec3 color = fill(foldIdentity(u_layers), count, x, y, 1.0, 0.0);
  for (int j = u_layers - 1; j >= 0; j--) {
    float d = foldLayer(j, x, y);
    if (d < -0.22) continue;
    float age = float(j) + u_tau;
    float live = 1.0 - smoothstep(count - 1.0, count, age);
    float born = smoothstep(0.0, 0.35, age);
    vec3 sheet = d * u_unit / u_px > -12.0 ? fill(foldIdentity(j), age, x, y, d, live) : color;
    color = lay(color, sheet, d, lit, u_lift[j], born, live, at);
  }
  if (u_form == 0) {
    float d = foldStar(x, y);
    if (d > -0.22) {
      float theta = atan(y, x);
      vec3 sheet = mix(ramp(hue(x, y)), u_wash, u_washAmount * 0.74);
      float vein = 0.5 + 0.5 * cos(theta * ${FOLD.starPoints.toFixed(1)} + 1.8 + 1.4 * sin(theta * 3.0));
      vec3 tint = mix(ramp(0.12), ramp(0.86), smoothstep(-0.09, 0.09, x + 0.5 * y));
      float ring = smoothstep(0.012, 0.075, r) * (1.0 - smoothstep(0.075, 0.18, r));
      sheet = mix(sheet, tint, (0.12 + 0.3 * vein * vein) * ring);
      sheet = mix(sheet, u_glow, exp(-r / 0.022) * 0.7);
      color = lay(color, sheet, d, lit, u_lift[0], 1.0, 1.0, at);
    }
  }

  // Static grain, fixed to the screen.
  vec2 cell = floor(frag / max(1.0, u_px * 0.85));
  float g = hash(cell) - 0.5;
  float speck = hash(cell + 91.7);
  color += g * 0.09 * u_grain;
  color = mix(color, color * u_shade, step(0.9, speck) * 0.24 * u_grain);
  color = mix(color, u_glow, step(speck, 0.06) * 0.18 * u_grain);

  if (u_strips > 1 && u_cut > 0.001) {
    float wide = u_resolution.x / float(u_strips);
    float from = (frag.x - float(strip) * wide) / u_px;
    float cut = min(1.0, u_cut * 2.4) * step(0.5, float(strip));
    color = mix(color, color * u_shade, 0.55 * cut * exp(-from / 6.0));
    color = mix(color, u_glow, 0.5 * cut * (1.0 - step(1.0, from)));
  }
  fragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`;

/** Resamples any list of hex colors to the shader's stops. */
export function foldStops(colors: readonly string[]): { stops: Float32Array; count: number } {
  const list = colors.length > 0 ? colors : FOLD_COLORS.light;
  const count = Math.min(MAX_STOPS, Math.max(2, list.length));
  const stops = new Float32Array(MAX_STOPS * 3);
  for (let i = 0; i < count; i++) {
    const from = list.length === 1 ? 0 : Math.round((i / (count - 1)) * (list.length - 1));
    stops.set(hexToVec3(list[from]), i * 3);
  }
  return { stops, count };
}

/** What one frame needs. Lengths are in CSS px except the shifts, which are fractions of the width. */
export interface FoldFrame {
  scene: FoldScene;
  clock: FoldClock;
  width: number;
  /** Canvas pixels per CSS px. */
  px: number;
  unit: number;
  center: readonly [number, number];
  strips: { count: number; shifts: readonly number[] };
  /** How far the strips are from whole, 0 to 1. */
  cut: number;
  lift: Float32Array;
  stops: { stops: Float32Array; count: number };
  theme: { paper: Vec3; wash: Vec3; washAmount: number; glow: Vec3; shade: Vec3 };
  rim: number;
  grain: number;
}

/** A theme with its colors parsed, ready for `foldUniforms`. */
export function foldThemeVectors(theme: FoldTheme): FoldFrame["theme"] {
  return { paper: hexToVec3(theme.paper), wash: hexToVec3(theme.wash), washAmount: theme.washAmount, glow: hexToVec3(theme.glow), shade: hexToVec3(theme.shade) };
}

/** The shader's uniforms for one frame. */
export function foldUniforms({ scene, clock, width, px, unit, center, strips, cut, lift, stops, theme, rim, grain }: FoldFrame) {
  return {
    u_wave: scene.waves,
    u_shape: scene.shapes,
    u_form: scene.formIndex,
    u_layers: scene.layers,
    u_cycle: clock.cycle,
    u_tau: clock.tau,
    u_unit: unit * px,
    u_center: [center[0] * px, center[1] * px],
    u_px: px,
    u_strips: strips.count,
    u_strip: Float32Array.from({ length: FOLD.maxStrips }, (_, i) => (strips.shifts[i] ?? 0) * width * px),
    u_cut: cut,
    u_lift: lift,
    u_stops: stops.stops,
    u_stopCount: stops.count,
    u_paper: theme.paper,
    u_wash: theme.wash,
    u_washAmount: theme.washAmount,
    u_glow: theme.glow,
    u_shade: theme.shade,
    u_rim: rim,
    u_grain: grain,
  };
}
