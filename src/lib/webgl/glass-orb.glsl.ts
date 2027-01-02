import { GLSL_STUDIO } from "@/lib/webgl/studio.glsl";

/**
 * A glass ball with light moving inside it, for the assistant orbs. Each pixel bends into the ball,
 * walks through the cloud it holds, and adds what the surface reflects of the studio around it.
 *
 * Uniforms: `u_inner`, `u_middle`, `u_outer` (colors), `u_size` (radius as a fraction of the shorter
 * side), `u_wobble` (how far the outline swings), `u_level` (0–1, loudness), `u_activity` (pace) and
 * `u_glow` (halo strength). Output is premultiplied.
 */
export const GLASS_ORB_FRAGMENT = /* glsl */ `
uniform vec3 u_inner;
uniform vec3 u_middle;
uniform vec3 u_outer;
uniform float u_size;
uniform float u_wobble;
uniform float u_level;
uniform float u_activity;
uniform float u_glow;
${GLSL_STUDIO}
/* Smooth 3D turbulence out of folded sines: no lattice, no textures. Roughly [-1, 1]. */
float cloud(vec3 p, float t) {
  float sum = 0.0;
  float amount = 0.55;
  for (int i = 0; i < 4; i++) {
    p += 0.72 * sin(p.yzx * 1.3 + vec3(t * 0.31, -t * 0.23, t * 0.19) + float(i) * 1.7);
    sum += amount * dot(sin(p), cos(p.zxy)) * 0.6;
    p = p.zxy * 1.72;
    amount *= 0.55;
  }
  return sum;
}

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
  float t = u_time * u_activity;
  float angle = atan(p.y, p.x);
  float swing = 0.5 * sin(2.0 * angle + t * 1.1) + 0.3 * sin(3.0 * angle - t * 1.6 + 1.3) + 0.2 * sin(5.0 * angle + t * 2.1);
  float radius = u_size * (1.0 + 0.012 * sin(t * 1.9) + u_level * 0.16 + swing * u_wobble);
  float dist = length(p);
  float aa = 1.2 / min(u_resolution.x, u_resolution.y);
  float body = 1.0 - smoothstep(radius - aa, radius + aa, dist);

  vec3 col = vec3(0.0);
  if (body > 0.0) {
    vec2 q = p / radius;
    q /= max(1.0, length(q) * 1.0005);
    vec3 n = vec3(q, sqrt(max(1.0 - dot(q, q), 0.0)));
    // The skin ripples with the voice.
    float ripple = 0.035 + u_level * 0.1;
    vec3 skin = n + ripple * vec3(cloud(n * 1.6 + 3.0, t), cloud(n * 1.6 - 5.0, t), 0.0);
    skin = normalize(skin);
    vec3 v = vec3(0.0, 0.0, 1.0);
    float cosine = max(dot(skin, v), 0.0);

    // Through the ball.
    vec3 ray = refract(-v, skin, 0.74);
    vec3 at = n;
    float through = max(-2.0 * dot(n, ray), 0.05);
    float stepSize = through / 12.0;
    vec3 glowing = vec3(0.0);
    float clear = 1.0;
    for (int i = 0; i < 12; i++) {
      at += ray * stepSize;
      float c = cloud(at * 1.9 + vec3(0.0, -t * 0.12, 0.0), t);
      float density = smoothstep(-0.25, 0.75, c + 0.25 * (1.0 - dot(at, at)));
      float hue = clamp(0.5 + 0.55 * c + 0.3 * at.y - 0.15 * at.x, 0.0, 1.0);
      vec3 tint = hue < 0.5 ? mix(u_outer, u_middle, hue * 2.0) : mix(u_middle, u_inner, hue * 2.0 - 1.0);
      // Light enters at the key side and gathers on the far one.
      float lit = 0.55 + 0.75 * smoothstep(-0.6, 0.9, dot(at, -STUDIO_KEY)) + 0.35 * smoothstep(0.2, 1.0, dot(at, STUDIO_KEY));
      float amount = density * stepSize * 2.5;
      glowing += clear * tint * lit * amount * 1.25;
      clear *= exp(-amount * 1.15);
    }
    vec3 deep = mix(u_outer * 0.42, u_outer * 0.8, 0.5 + 0.5 * n.y);
    col = glowing + deep * clear;
    // Light bent through the ball pools along the edge opposite the key.
    float pool = pow(max(dot(n, normalize(vec3(-STUDIO_KEY.xy, 0.25))), 0.0), 3.0) * smoothstep(0.45, 0.95, length(q));
    col += mix(u_inner, vec3(1.0), 0.15) * pool * 0.36;
    // A darker band just inside the outline gives the glass its thickness, on light pages too.
    col *= 1.0 - 0.4 * smoothstep(0.76, 1.0, length(q)) * (1.0 - 0.45 * pool);
    col += studio(reflect(-v, skin), 0.05) * fresnel(0.05, cosine) * vec3(0.95, 0.98, 1.0);
    col *= 1.0 + u_level * 0.25;
    col = shoulder(col);
  }

  float reach = max(dist - radius * 0.94, 0.0) / u_size;
  float halo = exp(-reach * 3.6) * u_glow * (0.5 + u_level * 0.45) * (1.0 - smoothstep(0.36, 0.5, dist));
  fragColor = vec4(mix(u_outer, u_middle, 0.35) * halo * (1.0 - body) + col * body, halo * (1.0 - body) + body);
}`;
