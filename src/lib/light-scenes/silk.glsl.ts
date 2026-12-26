import type { LightScene } from "@/lib/light-scenes/common.glsl";

/** Wide diagonal folds of cloth with soft highlights on the ridges. */
export const silk: LightScene = {
  colors: ["#1b0830", "#48126a", "#8f46b6", "#d474b4", "#e0ccff"],
  fallback: (c) =>
    `linear-gradient(160deg, ${c[1]} 0%, ${c[4]} 18%, ${c[0]} 26%, ${c[3]} 38%, ${c[2]} 52%, ${c[0]} 63%, ${c[4]} 72%, ${c[0]} 80%, ${c[3]} 100%)`,
  glsl: /* glsl */ `
float fold(float s, float at, float before, float after) {
  return bell(s - at, s < at ? before : after);
}

vec3 scene(vec2 uv, vec2 p, float t) {
  float drift = t * 0.13 + u_seed;
  float s = p.y - 0.36 * p.x - 0.1 * p.x * p.x / (1.0 + p.x);
  s += 0.045 * sin(p.x * 4.2 + uv.y * 4.0 + drift) + 0.05 * (noise(p * 2.3 + u_seed) - 0.5);
  s += (u_progress - 0.5) * 0.24 + 0.018 * sin(drift * 0.9);
  float pinch = 1.0 + 0.25 * sin(p.x * 6.0 + uv.y * 3.0 - drift * 0.7);

  vec3 col = mix(stop(1), stop(0), smoothstep(-0.05, 0.11, s));
  col = mix(col, stop(2), fold(s, 0.14, 0.035, 0.022) * 0.7);
  col = mix(col, stop(4), fold(s, 0.165, 0.028 * pinch, 0.014));
  col = mix(col, stop(3), fold(s, 0.37, 0.022, 0.085));
  col = mix(col, stop(2), fold(s, 0.46, 0.09, 0.07));
  col = mix(col, stop(3), fold(s, 0.355, 0.012, 0.035 * pinch) * 0.9);
  col = mix(col, stop(1), fold(s, 0.56, 0.05, 0.11) * 0.75);
  col = mix(col, stop(2), fold(s, 0.73, 0.09 * pinch, 0.02));
  col = mix(col, stop(4), fold(s, 0.735, 0.028, 0.012) * 0.8);
  col = mix(col, stop(0), fold(s, 0.8, 0.024, 0.09));
  col = mix(col, mix(stop(3), vec3(0.93, 0.5, 0.55), 0.55), smoothstep(0.82, 0.99, s + 0.03 * sin(p.x * 5.0)));
  col = mix(col, stop(2), fold(s, -0.14, 0.1, 0.07) * 0.6);
  return col * (0.94 + 0.12 * noise(vec2(p.x * 1.4, s * 9.0)));
}
`,
};
