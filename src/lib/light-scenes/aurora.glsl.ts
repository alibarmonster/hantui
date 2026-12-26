import type { LightScene } from "@/lib/light-scenes/common.glsl";

/** Two glowing curtains with dark between them and bright specks. */
export const aurora: LightScene = {
  colors: ["#111a16", "#244a28", "#47973a", "#93da55", "#b2ecdc"],
  fallback: (c) =>
    `linear-gradient(197deg, ${c[1]} 0%, ${c[3]} 16%, ${c[1]} 26%, ${c[0]} 36%, ${c[0]} 56%, ${c[1]} 68%, ${c[4]} 75%, ${c[3]} 82%, ${c[2]} 90%, ${c[1]} 100%)`,
  glsl: /* glsl */ `
vec3 scene(vec2 uv, vec2 p, float t) {
  float drift = t * 0.12 + u_seed * 3.0;
  float rays = noise(vec2(p.x * 17.0 - uv.y * 3.0 + drift * 0.5, uv.y * 2.2));
  float fine = noise(vec2(p.x * 55.0 + uv.y * 9.0, uv.y * 5.0 - drift * 0.3));
  float lift = (u_progress - 0.5) * 0.2;
  float wave = 0.025 * sin(uv.x * 4.0 + drift) + 0.03 * (noise(p * 2.5 + drift * 0.15) - 0.5);

  float a = uv.y - (0.11 + 0.17 * uv.x + 0.06 * uv.x * uv.x) + lift + wave;
  float b = uv.y - (0.82 - 0.11 * uv.x - 0.06 * uv.x * uv.x) + lift - wave;

  vec3 col = mix(stop(0), stop(1), smoothstep(0.75, 0.2, uv.y) * 0.45 + 0.2 * noise(p * 4.0 + drift * 0.1));
  float one = bell(a, a < 0.0 ? 0.17 : 0.085);
  col = mix(col, stop(2), clamp(one * (0.85 + 0.4 * rays), 0.0, 1.0));
  col = mix(col, stop(3), bell(a - 0.015, a < 0.015 ? 0.08 : 0.04) * (0.55 + 0.6 * rays));
  col = mix(col, stop(1), smoothstep(0.1, 0.0, uv.y) * 0.4);

  float curtain = smoothstep(-0.014, 0.02, b);
  vec3 low = mix(stop(3), stop(2), smoothstep(0.02, 0.14, b));
  low = mix(low, stop(1), smoothstep(0.13, 0.32, b));
  low *= 0.84 + 0.3 * rays;
  col = mix(col, low, curtain);
  col = mix(col, stop(2), bell(b + 0.07, 0.07) * 0.45 * (0.5 + rays));
  col = mix(col, stop(4), bell(b + 0.012, b < -0.012 ? 0.045 : 0.018) * (0.45 + 0.5 * rays) * smoothstep(-0.2, 0.7, uv.x));
  col *= 0.92 + 0.16 * fine;

  vec2 cell = p * 70.0 + u_seed * 5.0;
  vec2 id = floor(cell);
  float pick = hash(id);
  if (pick > 0.95) {
    vec2 at = vec2(hash(id + 3.1), hash(id + 9.7)) * 0.7 + 0.15;
    float d = length(cell - id - at) / 70.0;
    float twinkle = 0.55 + 0.45 * sin(t * (0.4 + pick) + pick * 60.0);
    col += mix(stop(4), vec3(1.0), 0.4) * smoothstep(max(1.5 / u_resolution.y, 0.0012), 0.0, d) * twinkle * (pick > 0.985 ? 1.0 : 0.5);
  }
  return col;
}
`,
};
