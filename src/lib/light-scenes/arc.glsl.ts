import type { LightScene } from "@/lib/light-scenes/common.glsl";

/** A hot field that ends in one bright curved line, black below. */
export const arc: LightScene = {
  colors: ["#07050f", "#2a14a0", "#7420f4", "#f8303a", "#ff9e1f"],
  fallback: (c) =>
    `radial-gradient(ellipse 150% 62% at 30% 17%, transparent 0 96%, ${c[1]} 108%, ${c[0]} 122%), linear-gradient(170deg, ${c[2]} 8%, ${c[3]} 40%, ${c[4]} 72%, ${c[0]} 86%)`,
  glsl: /* glsl */ `
vec3 scene(vec2 uv, vec2 p, float t) {
  float drift = t * 0.12 + u_seed;
  float dx = uv.x - 0.3 - 0.03 * sin(drift * 0.8);
  float line = 0.79 - 0.19 * dx * dx - (u_progress - 0.5) * 0.24 + 0.008 * sin(drift);
  float h = line - uv.y;
  float warp = 0.06 * (noise(p * 2.0 + vec2(drift * 0.2, 0.0)) - 0.5);

  float q = uv.y + warp + 0.3 * (0.45 - uv.x) * smoothstep(0.75, 0.3, uv.y) + 0.09 * sin(uv.x * 2.6 + 0.4) - 0.05;
  vec3 col = stop(2);
  col = mix(col, mix(stop(2), stop(3), 0.55), smoothstep(0.1, 0.27, q));
  col = mix(col, stop(3), smoothstep(0.24, 0.42, q));
  col = mix(col, stop(4), smoothstep(0.46, 0.72, q));
  col = mix(col, mix(stop(2), stop(1), 0.3), smoothstep(0.34, 0.02, h + 0.4 * (1.0 - uv.x)) * smoothstep(0.5, 0.9, uv.x) * 0.0);
  col = mix(col, mix(stop(4), vec3(1.0, 0.92, 0.55), 0.6), bell(h - 0.028, 0.014) * 0.9);

  vec3 mint = mix(stop(4), vec3(0.62, 1.0, 0.83), 0.85);
  float thick = 0.0065 + 0.004 * bell(uv.x - 0.55, 0.4);
  col = mix(col, mint, bell(h - 0.009, thick));
  col = mix(col, vec3(1.0, 0.97, 0.85), bell(h - 0.006, 0.0032) * (0.55 + 0.45 * sin(uv.x * 3.0 + drift * 0.5)));

  vec3 under = mix(stop(3), stop(2), smoothstep(0.008, 0.035, -h));
  under = mix(under, stop(1), smoothstep(0.03, 0.075, -h));
  under = mix(under, stop(0), smoothstep(0.055, 0.17, -h));
  under = mix(under, stop(4), bell(h + 0.006, 0.006) * 0.8);
  col = mix(col, under, smoothstep(0.004, -0.005, h));
  return col;
}
`,
};
