import type { LightScene } from "@/lib/light-scenes/common.glsl";

/** A flat glowing line low in the frame that falls off both ways. */
export const dusk: LightScene = {
  colors: ["#090a1d", "#2c1f54", "#5f4484", "#b06f8e", "#ffd2cd"],
  fallback: (c) => `linear-gradient(180deg, ${c[0]} 4%, ${c[1]} 40%, ${c[2]} 58%, ${c[3]} 68%, ${c[4]} 71%, ${c[3]} 74%, ${c[2]} 84%, ${c[0]} 112%)`,
  glsl: /* glsl */ `
vec3 scene(vec2 uv, vec2 p, float t) {
  float line = 0.71 - (u_progress - 0.5) * 0.28 + 0.006 * sin(t * 0.12 + u_seed);
  float h = line - uv.y + 0.004 * (noise(vec2(p.x * 3.0 + t * 0.03, u_seed)) - 0.5);
  float swell = 0.86 + 0.14 * bell(uv.x - 0.45 - 0.1 * sin(t * 0.11 + u_seed), 0.55);
  vec3 col;
  if (h > 0.0) {
    col = mix(stop(0), stop(1), exp(-h / 0.34));
    col = mix(col, stop(2), exp(-h / 0.13) * swell);
    col = mix(col, stop(3), exp(-h / 0.075) * swell);
  } else {
    col = mix(stop(0), stop(1), exp(h / 0.3));
    col = mix(col, stop(2), exp(h / 0.16) * 0.75);
    col = mix(col, mix(stop(3), vec3(0.72, 0.42, 0.38), 0.4), exp(h / 0.11) * swell);
  }
  col = mix(col, stop(4), (bell(h, h > 0.0 ? 0.036 : 0.016) * 0.85 + bell(h, 0.008) * 0.15) * swell);
  return col;
}
`,
};
