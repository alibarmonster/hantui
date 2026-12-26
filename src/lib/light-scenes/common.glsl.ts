/**
 * What the eight light scenes share: the scene shape, the uniforms, value noise and the color ramp.
 * A scene's GLSL defines `vec3 scene(vec2 uv, vec2 p, float t)`: `uv` is 0 to 1 with y pointing
 * down, `p` is the same point measured in heights of the box (so circles stay round), `t` seconds.
 */

/** Number of colors in the ramp: the five stops with three OKLCH mixes between each pair. */
export const LIGHT_RAMP_SIZE = 17;

/** One light scene: its shader function, its five default colors and a CSS stand-in. */
export interface LightScene {
  /** GLSL ES 3.00 that defines `vec3 scene(vec2 uv, vec2 p, float t)`. */
  glsl: string;
  /** Five hex stops in the order the scene reads them, base first. */
  colors: readonly [string, string, string, string, string];
  /** Layered CSS gradients used when WebGL2 is not available. */
  fallback: (colors: readonly string[]) => string;
}

const HEAD = /* glsl */ `
uniform vec3 u_ramp[${LIGHT_RAMP_SIZE}];
uniform float u_progress;
uniform float u_seed;
uniform float u_interactive;

float hash(vec2 q) {
  vec3 r = fract(vec3(q.xyx) * 0.1031);
  r += dot(r, r.yzx + 33.33);
  return fract((r.x + r.y) * r.z);
}

float noise(vec2 q) {
  vec2 i = floor(q);
  vec2 f = fract(q);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y);
}

vec3 ramp(float v) {
  float x = clamp(v, 0.0, 1.0) * ${LIGHT_RAMP_SIZE - 1}.0;
  int i = int(min(floor(x), ${LIGHT_RAMP_SIZE - 2}.0));
  return mix(u_ramp[i], u_ramp[i + 1], x - float(i));
}

vec3 stop(int i) {
  return u_ramp[i * 4];
}

float bell(float x, float w) {
  return exp(-(x * x) / (w * w));
}
`;

const MAIN = /* glsl */ `
void main() {
  float aspect = u_resolution.x / max(u_resolution.y, 1.0);
  vec2 uv = vec2(v_uv.x, 1.0 - v_uv.y);
  vec2 shift = (u_mouse - 0.5) * u_pointer * u_interactive * 0.06;
  uv += vec2(-shift.x, shift.y);
  vec3 col = scene(uv, vec2(uv.x * aspect, uv.y), u_time);
  col += (hash(gl_FragCoord.xy) - 0.5) / 160.0;
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

/** The full fragment shader for one scene, ready for `useShaderCanvas`. */
export const lightSceneShader = (scene: LightScene): string => `${HEAD}${scene.glsl}${MAIN}`;
