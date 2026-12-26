import type { LightScene } from "@/lib/light-scenes/common.glsl";

/** Two or three very pale colors with almost nothing happening. */
export const haze: LightScene = {
  colors: ["#b7c3f6", "#c8d9fc", "#f3f4fc", "#fbdfda", "#f9c6b9"],
  fallback: (c) => `radial-gradient(ellipse 110% 44% at 108% 38%, ${c[0]} 0%, ${c[1]} 58%, transparent 74%), linear-gradient(180deg, ${c[0]} 0%, ${c[1]} 34%, ${c[2]} 62%, ${c[3]} 80%, ${c[4]} 100%)`,
  glsl: /* glsl */ `
vec3 scene(vec2 uv, vec2 p, float t) {
  float drift = t * 0.11 + u_seed;
  float y = uv.y + 0.05 * (noise(p * 2.0 + drift * 0.2) - 0.5) + (u_progress - 0.5) * 0.22;
  vec3 col = mix(stop(0), stop(1), smoothstep(0.02, 0.3, y));
  col = mix(col, stop(2), smoothstep(0.26, 0.68, y));
  col = mix(col, stop(3), smoothstep(0.66, 0.84, y));
  col = mix(col, stop(4), smoothstep(0.82, 1.02, y));
  vec2 c = vec2(1.34 + 0.05 * sin(drift * 0.7), 0.46 + 0.03 * cos(drift));
  float k = length((vec2(uv.x, y) - c) / vec2(1.2, 0.36));
  float inside = smoothstep(1.1, 0.8, k);
  vec3 body = mix(stop(1), stop(0), smoothstep(0.85, 0.2, k) * 0.4 + smoothstep(0.6, 0.15, y) * 0.55);
  col = mix(col, body, inside * smoothstep(1.0, 0.55, y));
  col = mix(col, stop(2), bell(k - 1.13, 0.2) * smoothstep(0.92, 0.45, y) * smoothstep(0.12, 0.45, y) * 0.65);
  col = mix(col, stop(0), bell(y - 0.14 - 0.1 * uv.x, 0.07) * 0.45);
  return col;
}
`,
};
