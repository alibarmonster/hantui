import type { LightScene } from "@/lib/light-scenes/common.glsl";

/** Large melting shapes in strong colors with one dark hole. */
export const lava: LightScene = {
  colors: ["#120a28", "#1d2bd0", "#f62f17", "#ff62b4", "#fbe34a"],
  fallback: (c) =>
    `radial-gradient(ellipse 34% 9% at 76% 27%, ${c[0]} 55%, transparent 100%), radial-gradient(ellipse 90% 36% at 0% 34%, ${c[4]} 0%, ${c[3]} 34%, transparent 72%), linear-gradient(176deg, ${c[1]} 8%, ${c[0]} 20%, ${c[2]} 36%, ${c[2]} 68%, ${c[3]} 86%, ${c[1]} 100%)`,
  glsl: /* glsl */ `
vec3 scene(vec2 uv, vec2 p, float t) {
  float aspect = p.x / max(uv.x, 0.0001);
  float drift = t * 0.11 + u_seed * 2.0;
  vec2 w = vec2(noise(p * 3.0 + vec2(drift * 0.3, 0.0)), noise(p * 3.0 + vec2(5.2, -drift * 0.25))) - 0.5;
  vec2 q = uv + w * vec2(0.14, 0.09);
  float melt = (u_progress - 0.5) * 0.2;

  float top = 0.27 + melt - 0.06 * sin(q.x * 3.4 + 0.6 + 0.2 * sin(drift)) + 0.2 * (q.x - 0.5) * (q.x - 0.5);
  float d = q.y - top;
  vec3 col = stop(2);
  col = mix(col, stop(3), bell(d - 0.23, 0.07) * smoothstep(0.95, 0.1, q.x));
  col = mix(col, stop(3), bell(d - 0.165, 0.035) * smoothstep(0.9, 0.3, q.x) * 0.45);
  col = mix(col, stop(3), bell(d - 0.005, 0.035) * 0.9);

  vec3 cool = mix(stop(1), stop(0), smoothstep(-0.17, -0.02, d));
  cool = mix(cool, mix(stop(1), vec3(0.0, 0.82, 0.8), 0.75), bell(length((q - vec2(0.0, 0.0)) * vec2(1.0, 2.2)), 0.42));
  col = mix(col, cool, smoothstep(0.025, -0.045, d));
  col = mix(col, stop(0), bell(length((q - vec2(0.88, top - 0.05)) * vec2(1.6, 5.0)), 0.75) * 0.9);

  vec2 hole = vec2(0.8 + 0.04 * sin(drift * 0.8), 0.28 + melt + 0.015 * cos(drift));
  vec2 h = (q - hole) * vec2(aspect, 1.0);
  h = mat2(0.94, 0.34, -0.34, 0.94) * h;
  float k = length(h / (vec2(clamp(0.6 * aspect, 0.09, 0.17), 0.07) * (1.0 + clamp(aspect - 0.5, 0.0, 1.1))));
  col = mix(col, mix(stop(2), stop(0), 0.2), bell(k - 1.05, 0.24));
  col = mix(col, stop(0), smoothstep(1.18, 0.55, k));

  float band = d - 0.12 - 0.05 * q.x;
  col = mix(col, stop(4), bell(band, 0.058) * smoothstep(0.82, 0.22, q.x));
  col = mix(col, mix(stop(4), vec3(0.1, 0.82, 0.62), 0.6), bell(band + 0.005, 0.045) * smoothstep(0.34, -0.02, q.x));

  float low = q.y - 0.86 + 0.14 * q.x - 0.03 * sin(q.x * 5.0 + drift);
  col = mix(col, stop(3), bell(low, 0.075));
  float foot = smoothstep(0.04, 0.17, low);
  col = mix(col, mix(stop(1), stop(0), smoothstep(0.4, 1.0, q.x)), foot * smoothstep(0.15, 0.8, q.x));
  col = mix(col, mix(stop(3), stop(4), 0.5), bell(low - 0.085, 0.022) * smoothstep(0.7, 0.3, q.x) * 0.6);
  return col;
}
`,
};
