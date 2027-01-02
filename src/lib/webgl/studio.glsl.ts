/**
 * A small photo studio in GLSL ES 3.00, shared by the components that need objects to look lit
 * instead of painted. Directions are in view space: +x right, +y up, +z toward the camera.
 *
 * - `studio(dir, rough)`: what a surface sees in `dir`. Three soft panels and a strip in a neutral room;
 *   their edges melt together as `rough` goes from 0 (mirror) to 1 (chalk).
 * - `fresnel(f0, cosine)`: how much of it bounces off; everything turns into a mirror at a grazing angle.
 * - `studioShade(n)`: matte light on a surface, 1 when it faces the camera.
 * - `shoulder(color)`: rolls highlights off toward white without shifting midtones.
 */
export const GLSL_STUDIO = /* glsl */ `
const vec3 STUDIO_KEY = vec3(-0.3417, 0.4422, 0.8293);

float studioPanel(vec3 d, vec3 axis, vec3 side, vec2 halfSize, float soft) {
  float t = dot(d, axis);
  if (t <= 0.02) return 0.0;
  vec3 up = cross(axis, side);
  vec2 q = abs(vec2(dot(d, side), dot(d, up)) / t) - halfSize;
  vec2 edge = 1.0 - smoothstep(vec2(-soft), vec2(soft), q);
  return edge.x * edge.y * smoothstep(0.02, 0.3, t);
}

vec3 studio(vec3 d, float rough) {
  float soft = mix(0.05, 1.3, rough);
  float level = mix(1.0, 0.5, rough);
  vec3 col = mix(vec3(0.16, 0.16, 0.18), vec3(0.62, 0.64, 0.68), smoothstep(-0.8, 0.9, d.y));
  // Key: a large softbox up and to the left, close to the camera.
  col += vec3(1.0, 0.985, 0.96) * 5.2 * level * studioPanel(d, STUDIO_KEY, normalize(vec3(0.9246, 0.0, 0.3810)), vec2(0.4, 0.19), soft);
  // A tall strip on the right, which draws the long streak on curved metal.
  col += vec3(0.94, 0.97, 1.0) * 3.4 * level * studioPanel(d, normalize(vec3(0.86, 0.1, 0.5)), vec3(0.0, 1.0, 0.0), vec2(1.1, 0.1), soft);
  // A rim light behind and above.
  col += vec3(1.0) * 3.8 * level * studioPanel(d, normalize(vec3(0.25, 0.72, -0.65)), vec3(0.9333, -0.3592, 0.0), vec2(0.9, 0.24), soft);
  // The floor bounces a little warmth back.
  col += vec3(1.0, 0.96, 0.9) * 0.42 * (1.0 - smoothstep(-0.9, 0.1, d.y)) * (0.4 + 0.6 * rough);
  return col;
}

float fresnel(float f0, float cosine) {
  return f0 + (1.0 - f0) * pow(clamp(1.0 - cosine, 0.0, 1.0), 5.0);
}

float studioShade(vec3 n) {
  float lit = 0.5 + 0.5 * dot(n, STUDIO_KEY);
  float front = 0.5 + 0.5 * STUDIO_KEY.z;
  return clamp(lit / front, 0.0, 1.16);
}

vec3 shoulder(vec3 c) {
  vec3 over = max(c - 0.8, 0.0);
  return min(c, 0.8) + 0.2 * (1.0 - exp(-over / 0.2));
}
`;
