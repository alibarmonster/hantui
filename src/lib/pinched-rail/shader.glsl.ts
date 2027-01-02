import { RAIL } from "@/lib/pinched-rail/lens";

/**
 * Pinched Cover Rail's one pass (GLSL ES 3.00). All covers lie on one flat plane; each pixel looks
 * back through the lens to find which point of that plane it shows. Near both edges the plane is
 * magnified vertically (the funnel), stretched sideways (glass pulling the picture out), and
 * softened, each by a slightly different amount per color channel: three samples, one per channel.
 *
 * Cover textures live in a 2D array: layer i is cover i with its labels, layer count + i is the
 * same cover without them, shown while DOM text sits on top of it.
 */

const f = (value: number) => value.toFixed(5);

export const RAIL_VERTEX = /* glsl */ `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const RAIL_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2DArray;

uniform sampler2DArray u_covers;
uniform vec2 u_size;
uniform float u_dpr;
uniform float u_position;
uniform float u_count;
uniform float u_loop;
uniform float u_card;
uniform float u_zone;
uniform float u_flare;
uniform float u_split;
uniform float u_land;
uniform float u_landSlot;
uniform float u_cleanSlot;
uniform float u_texWidth;
uniform vec3 u_background;

out vec4 fragColor;

/* Signed distance to a rounded box, and the outward normal in the positive quadrant. */
vec3 box(vec2 p, vec2 halfSize, float radius) {
  vec2 q = abs(p) - halfSize + radius;
  vec2 outside = max(q, 0.0);
  float d = length(outside) + min(max(q.x, q.y), 0.0) - radius;
  vec2 n = q.x > 0.0 && q.y > 0.0 ? outside / max(length(outside), 1e-4) : (q.x > q.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0));
  return vec3(d, n);
}

/* What one color channel sees at \`at\` (from the middle, y down): the color there and how much of a cover. */
vec4 look(vec2 at, float side) {
  float reach = max(1.0, u_zone * u_size.x);
  float t = clamp((abs(at.x) - (u_size.x * 0.5 - reach)) / reach, 0.0, 1.0);
  float strength = clamp((u_flare - 1.0) / 0.7, 0.0, 1.5);

  float open = (u_flare - 1.0) * (1.0 + side * ${f(RAIL.channelFlare)} * u_split);
  float m = 1.0 + open * t * t;
  float dm = open * 2.0 * t / reach;

  float pull = ${f(RAIL.pull)} * strength * (1.0 + side * ${f(RAIL.channelShift)} * u_split);
  float u = at.x - sign(at.x) * pull * reach * t * t * t / 3.0;
  float du = 1.0 - pull * t * t;

  float y = at.y / m;
  float soft = ${f(RAIL.blur)} * u_card * strength * t * t * sqrt(t);
  float pitch = u_card * ${f(RAIL.pitch)};
  float first = floor(u / pitch + u_position);

  float cover = 0.0;
  vec3 uvw = vec3(0.0);
  float texels = 1.0;
  for (int k = 0; k < 2; k++) {
    float slot = first + float(k);
    if (u_loop < 0.5 && (slot < 0.0 || slot > u_count - 1.0)) continue;
    float offset = slot - u_position;
    float away = min(abs(offset), 1.0);
    float scale = mix(1.0, ${f(RAIL.side)}, away);
    if (abs(slot - u_landSlot) < 0.5) scale *= 1.0 + ${f(RAIL.grow)} * u_land * (1.0 - away);
    vec2 halfSize = vec2(0.5, ${f(0.5 * RAIL.aspect)}) * u_card * scale;
    vec2 local = vec2(u - offset * pitch, y);
    vec3 b = box(local, halfSize, ${f(RAIL.radius)} * u_card * scale);
    /* How fast that distance changes per screen pixel, so the outline stays even inside the lens. */
    float gx = b.y * sign(local.x) * du - b.z * abs(at.y) * dm * sign(at.x) / (m * m);
    float gy = b.z / m;
    float dist = b.x / max(length(vec2(gx, gy)), 1e-3);
    float edge = 0.6 / u_dpr + soft;
    float here = 1.0 - smoothstep(-edge, edge, dist);
    if (here <= cover) continue;
    cover = here;
    float item = mod(slot, u_count);
    float layer = abs(slot - u_cleanSlot) < 0.5 ? u_count + item : item;
    uvw = vec3(clamp(local / (halfSize * 2.0) + 0.5, 0.0, 1.0), layer);
    texels = u_texWidth / (u_card * scale) * max(1.0 / u_dpr, soft * 1.1);
  }
  if (cover <= 0.0) return vec4(0.0);
  return vec4(textureLod(u_covers, uvw, max(0.0, log2(texels))).rgb, cover);
}

void main() {
  vec2 at = vec2(gl_FragCoord.x / u_dpr - u_size.x * 0.5, u_size.y * 0.5 - gl_FragCoord.y / u_dpr);
  vec3 color = u_background;
  float reach = max(1.0, u_zone * u_size.x);
  if (abs(at.x) <= u_size.x * 0.5 - reach || u_flare <= 1.0) {
    vec4 seen = look(at, 0.0);
    color = mix(color, seen.rgb, seen.a);
  } else {
    vec4 red = look(at, 1.0);
    vec4 green = look(at, 0.0);
    vec4 blue = look(at, -1.0);
    color = vec3(mix(color.r, red.r, red.a), mix(color.g, green.g, green.a), mix(color.b, blue.b, blue.a));
  }
  fragColor = vec4(color, 1.0);
}
`;
