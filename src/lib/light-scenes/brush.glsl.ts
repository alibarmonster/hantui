import type { LightScene } from "@/lib/light-scenes/common.glsl";

/** Dark above; below, fine streaks combed in curves. */
export const brush: LightScene = {
  colors: ["#0a101c", "#143a62", "#1e79b6", "#4fabda", "#a9e2f2"],
  fallback: (c) =>
    `repeating-linear-gradient(172deg, transparent 0 9px, ${c[4]}22 12px, transparent 16px), linear-gradient(176deg, ${c[0]} 0%, ${c[0]} 54%, ${c[1]} 58%, ${c[3]} 62%, ${c[2]} 82%, ${c[1]} 100%)`,
  glsl: /* glsl */ `
vec3 scene(vec2 uv, vec2 p, float t) {
  float drift = t * 0.09 + u_seed;
  float edge = 0.6 - 0.035 * uv.x - 0.012 * sin(uv.x * 3.14) - (u_progress - 0.5) * 0.24;
  float depth = uv.y - edge;
  float bend = 0.045 * sin(p.x * 4.0 - uv.y * 5.0 + drift) + 0.035 * sin(p.x * 9.0 + uv.y * 3.0 - drift * 0.6) * smoothstep(0.0, 0.3, depth);
  float s = depth + bend + 0.06 * p.x / (1.0 + p.x);
  float broad = noise(vec2(p.x * 2.2 + drift * 0.4, s * 24.0));
  float thin = noise(vec2(p.x * 5.0 - drift * 0.3, s * 75.0 + broad * 2.0));
  float hair = noise(vec2(p.x * 11.0, s * 190.0));
  float v = 0.67 - 0.5 * smoothstep(0.05, 0.46, depth);
  v += (broad - 0.5) * 0.3 + (thin - 0.5) * 0.24 + (hair - 0.5) * 0.12;
  v += 0.2 * bell(depth - 0.045, 0.06);
  vec3 lit = ramp(v);
  vec3 night = mix(stop(0), stop(1), bell(depth + 0.01, 0.055) * 0.55);
  float soft = 0.006 + 0.012 * noise(vec2(p.x * 8.0, drift * 0.3));
  return mix(night, lit, smoothstep(-soft, soft * 1.6, depth));
}
`,
};
