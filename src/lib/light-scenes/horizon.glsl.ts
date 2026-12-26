import type { LightScene } from "@/lib/light-scenes/common.glsl";

/** A dark planet edge with a thin bright rim, one star flare with long spikes and fine stars. */
export const horizon: LightScene = {
  colors: ["#141722", "#17327a", "#2d66c9", "#8db4f2", "#f6f0e2"],
  fallback: (c) =>
    `radial-gradient(circle at 70% 50%, ${c[4]} 0, ${c[3]} 3%, transparent 24%), linear-gradient(166deg, ${c[0]} 0%, ${c[1]} 26%, ${c[2]} 42%, ${c[3]} 49%, ${c[4]} 50%, #3a2620 50.6%, ${c[0]} 66%, ${c[1]} 130%)`,
  glsl: /* glsl */ `
vec3 scene(vec2 uv, vec2 p, float t) {
  float aspect = p.x / max(uv.x, 0.0001);
  float sunX = 0.7 * aspect;
  float edgeY = 0.5;
  float radius = 2.2 * max(1.0, aspect * 1.5);
  float tilt = 0.34 / max(1.0, aspect * 1.6);
  vec2 center = vec2(sunX + radius * sin(tilt), edgeY + radius * cos(tilt));
  float inside = radius - length(p - center);
  float high = max(-inside, 0.0);
  float rise = clamp(u_progress + 0.03 * sin(t * 0.14), 0.0, 1.0);
  float light = smoothstep(0.0, 0.5, rise) * (0.55 + 0.9 * rise);
  float breathe = 1.0 + 0.1 * sin(t * 0.7);
  float along = abs(p.x - sunX);
  float near = 0.55 + 0.45 * bell(along, 0.5 + 0.35 * aspect);

  vec3 sky = mix(stop(0), stop(1), 0.72);
  sky = mix(sky, stop(1), bell(high - 0.2, 0.25));
  sky = mix(sky, stop(2), clamp(exp(-high / (0.17 * (0.4 + light))) * near * 1.1, 0.0, 1.0));
  sky = mix(sky, stop(3), clamp(exp(-high / (0.06 * (0.4 + light))) * near * light, 0.0, 1.0));
  sky = mix(sky, stop(4), clamp(exp(-high / 0.014) * near * (0.35 + light), 0.0, 1.0));
  sky = mix(sky, stop(0), smoothstep(0.3, 0.0, uv.y) * 0.35);

  float deep = max(inside, 0.0);
  vec3 ground = mix(stop(0), stop(1), smoothstep(0.55, 1.05, uv.y) * 0.65);
  vec3 warm = mix(stop(0), stop(4) * vec3(0.52, 0.27, 0.17), 0.8);
  ground = mix(ground, warm, clamp(exp(-deep / 0.07) * near * (0.3 + light), 0.0, 1.0));
  ground *= 1.0 + 0.09 * (noise(p * vec2(9.0, 26.0) + u_seed) - 0.5) * exp(-deep / 0.2);
  vec3 col = mix(sky, ground, smoothstep(-0.0025, 0.0035, inside));

  float px = max(1.4 / u_resolution.y, 0.0011);
  vec2 cell = p * 46.0 + u_seed * 7.0;
  vec2 id = floor(cell);
  float pick = hash(id);
  if (pick > 0.93) {
    vec2 at = vec2(hash(id + 3.1), hash(id + 9.7)) * 0.7 + 0.15;
    float d = length(cell - id - at) / 46.0;
    float twinkle = 0.65 + 0.35 * sin(t * (0.5 + pick) + pick * 40.0);
    float show = mix(smoothstep(0.08, 0.3, high), 0.6, step(0.0, inside));
    col += stop(4) * smoothstep(px * (pick > 0.985 ? 2.1 : 1.15), 0.0, d) * twinkle * show;
  }

  vec2 sun = vec2(sunX, edgeY - (rise - 0.5) * 0.07);
  vec2 d = p - sun;
  float r = length(d);
  float power = smoothstep(0.02, 0.35, rise) * breathe;
  float unit = min(1.7, aspect + 0.6);
  vec3 glow = mix(stop(4), vec3(1.0), 0.6);
  col += glow * power * (exp(-r * r / (0.00009 * unit)) * 1.25 + exp(-r / (0.019 * unit)) * 0.45);
  float spikes = exp(-abs(d.y) / (0.0011 * unit)) * exp(-abs(d.x) / (0.085 * unit));
  spikes += exp(-abs(d.x) / (0.0011 * unit)) * exp(-abs(d.y) / (0.11 * unit));
  vec2 q = vec2(d.x + d.y, d.x - d.y) * 0.7071;
  spikes += 0.4 * (exp(-abs(q.y) / 0.0009) * exp(-abs(q.x) / 0.028) + exp(-abs(q.x) / 0.0009) * exp(-abs(q.y) / 0.028));
  col += glow * spikes * power * 0.85;
  return col;
}
`,
};
