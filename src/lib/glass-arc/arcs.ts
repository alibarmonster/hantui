/**
 * Geometry, timing and shader for the glass domes of Glass Arc Hero (#289). Everything here is
 * pure: the component feeds it a clock and a size, so the WebGL panel, the SVG fallback and the
 * pill in the headline all draw the same circles.
 */

/** One dome in panel units, where the panel is `aspect` wide and 1 tall, y growing downwards. */
export interface GlassArc {
  cx: number;
  cy: number;
  r: number;
}

export interface GlassArcState {
  /** Panel width divided by its height. */
  aspect: number;
  /** Seconds since the panel first came into view. */
  time: number;
  /** How far the domes spread, 0–1. Undefined leaves the designed spread. */
  level?: number;
  /** Clock value at which the domes last started to lean, or a negative number. */
  leanAt?: number;
}

export const ARC_COUNT = 6;
/** Seconds between one dome starting to rise and the next. */
export const ARC_STAGGER = 0.09;
export const ARC_RISE = 0.9;
export const ARC_BREATH = 9;
export const ARC_LEAN = 1.4;
/** A moment with every dome risen and the breathing at rest, used for still frames. */
export const ARC_STILL_TIME = ARC_BREATH;

/** Small irregularities per dome, so the row reads as blown glass and not as a ruler. */
const NUDGE_X = [0, -0.012, 0.012, -0.008, 0.02, 0];
const NUDGE_Y = [0, 0.018, -0.012, 0.022, -0.026, 0];

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** The domes from front-left (small) to back-right (large). Draw them last to first. */
export function glassArcs({ aspect, time, level, leanAt = -1 }: GlassArcState): GlassArc[] {
  // 0 on a tall panel, 1 on a wide one.
  const wide = clamp((aspect - 0.9) / 1.5);
  const spread = level === undefined ? 1 : 0.45 + clamp(level) * 0.7;
  const firstX = aspect * mix(0.04, 0.03, wide);
  const firstY = mix(0.55, 0.77, wide);
  const lean = leanAt >= 0 ? Math.sin(Math.PI * clamp((time - leanAt) / ARC_LEAN)) : 0;

  return Array.from({ length: ARC_COUNT }, (_, i) => {
    const k = i / (ARC_COUNT - 1);
    const rise = easeOut(clamp((time - i * ARC_STAGGER) / ARC_RISE));
    const breath = Math.sin((time / ARC_BREATH) * Math.PI * 2 - i * 0.55) * clamp(time - ARC_RISE);
    const r = mix(mix(0.28, 0.56, k), mix(0.66, 1.3, k), wide) * (1 + 0.016 * breath);
    let x = firstX + (aspect * mix(0.72, 0.68, wide) - firstX) * k + NUDGE_X[i] * aspect;
    let y = firstY + (mix(0.13, 0.22, wide) - firstY) * k + NUDGE_Y[i];
    x = firstX + (x - firstX) * spread * mix(0.55, 1, rise) + breath * 0.012 * aspect * k + lean * 0.03 * aspect * (0.35 + k);
    y = firstY + (y - firstY) * spread + breath * 0.022 + (1 - rise) * (1.15 - firstY + 0.2);
    return { cx: x, cy: y + r, r };
  });
}

/**
 * The part of the panel the headline pill shows, in panel units: a tight window over the crests of
 * the middle domes, so their rims stay visible at text size.
 */
export function glassArcCrop(aspect: number, pillAspect: number) {
  const still = glassArcs({ aspect, time: ARC_STILL_TIME });
  const width = Math.min(aspect, 1.15);
  const height = Math.min(1, width / pillAspect);
  const mid = still[2];
  const x = clamp(mid.cx - width * 0.45, 0, aspect - width);
  const y = clamp(mid.cy - mid.r - height * 0.4, 0, 1 - height);
  return { x, y, width, height };
}

export const GLASS_ARC_SHADER = /* glsl */ `
uniform vec3 u_arcs[${ARC_COUNT}];
uniform vec3 u_deep;
uniform vec3 u_mid;
uniform vec3 u_haze;
uniform vec3 u_corner;

float line(float x, float w) {
  float q = x / w;
  return exp(-q * q);
}

void main() {
  float aspect = u_resolution.x / u_resolution.y;
  vec2 p = vec2(v_uv.x * aspect, 1.0 - v_uv.y);
  float px = 1.0 / u_resolution.y;
  float w = max(0.0036, 1.3 * px);

  vec3 col = mix(u_deep, u_mid, smoothstep(0.0, 1.0, v_uv.x * 0.75 + v_uv.y * 0.55 - 0.15));
  col = mix(col, u_haze, 0.85 * exp(-dot(p - vec2(aspect * 0.2, -0.05), p - vec2(aspect * 0.2, -0.05)) / 0.3));
  vec2 c0 = p - vec2(aspect, 0.0);
  col = mix(col, u_corner, exp(-dot(c0, c0) / (0.42 * clamp(aspect * 0.5, 0.3, 1.0))));

  // The light drifts on its own and follows the pointer while it is over the panel.
  vec2 idle = vec2(aspect * (0.42 + 0.22 * sin(u_time * 0.35)), -0.45);
  vec2 light = mix(idle, vec2(u_mouse.x * aspect, 1.0 - u_mouse.y), u_pointer);

  for (int i = ${ARC_COUNT - 1}; i >= 0; i--) {
    vec2 c = u_arcs[i].xy;
    float r = u_arcs[i].z;
    vec2 q = p - c;
    float dist = length(q);
    float depth = r - dist;
    if (depth < -6.0 * w) continue;
    vec2 n = q / max(dist, 0.0001);
    float up = clamp(-n.y, 0.0, 1.0);
    float inside = smoothstep(-px, px, depth);

    // Body: the glass deepens away from the rim and glows just inside it.
    col = mix(col, u_deep, inside * 0.5 * smoothstep(0.0, r * 0.36, depth));
    float glow = exp(-max(depth, 0.0) / (r * 0.11));
    col = mix(col, u_haze, inside * glow * (0.14 + 0.68 * up));

    vec2 l = normalize(light - c);
    float spec = pow(max(dot(n, l), 0.0), 40.0);
    float power = 0.45 + 0.4 * up + 0.6 * spec;
    col = mix(col, vec3(1.0, 0.68, 0.84), clamp(line(depth + 1.7 * w, w) * power * 0.7, 0.0, 1.0));
    col = mix(col, vec3(0.74, 1.0, 0.76), clamp(line(depth - 1.7 * w, w) * power * 0.65, 0.0, 1.0));
    col = mix(col, vec3(1.0), clamp(line(depth, w) * (power + 0.15), 0.0, 1.0));
    col = mix(col, vec3(1.0), inside * spec * 0.5 * line(depth, r * 0.04));
  }
  fragColor = vec4(col, 1.0);
}
`;
