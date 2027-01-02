/**
 * Single-pass GLSL ES 3.00 fragment shader for Cross Stitch Field (#325, `mode="field"`).
 *
 * Each `×` is an analytical signed distance function made of two crossed diagonal bars (`/` and `\`)
 * matching `MARK_ID.cross` in `src/lib/dot-grid/paint.ts` identically, with independent stroke
 * progress for hand-stitched sewing-in, smooth `× -> +` lift/rotation under the pointer, subtle
 * woven Aida cloth ground crosses, and stepped embroidery thread colors.
 */

import { CROSS_STITCH_CONSTANTS } from "@/lib/cross-stitch/palettes";

const f = (n: number) => (Number.isInteger(n) ? `${n}.0` : n.toFixed(6));

export const CROSS_STITCH_FRAGMENT_SHADER = /* glsl */ `
const float CS_TAU = 6.28318530718;
const float CS_SQRT1_2 = 0.70710678118;
const float CS_DOT_SHARE = ${f(CROSS_STITCH_CONSTANTS.dotShare)};
const float CS_ARM_RATIO = ${f(CROSS_STITCH_CONSTANTS.armRatio)};
const float CS_ACCENT_RATE = ${f(CROSS_STITCH_CONSTANTS.accentRate)};
const float CS_POINTER_RADIUS = ${f(CROSS_STITCH_CONSTANTS.pointerRadiusPx)};

uniform int u_shape;
uniform vec3 u_ground;
uniform vec3 u_weave;
uniform vec3 u_steps[4];
uniform vec3 u_highlight;
uniform vec3 u_accent;
uniform float u_cell;
uniform float u_dpr;
uniform float u_reveal;
uniform float u_seed;
uniform vec4 u_clearRect;
uniform vec3 u_ptr;

float csHash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float csNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 fr = p - i;
  vec2 s = fr * fr * (3.0 - 2.0 * fr);
  return mix(
    mix(csHash12(i), csHash12(i + vec2(1.0, 0.0)), s.x),
    mix(csHash12(i + vec2(0.0, 1.0)), csHash12(i + vec2(1.0, 1.0)), s.x),
    s.y
  );
}

float csSdBarProgress(float u, float v, float r, float progress) {
  if (progress <= 0.001) return 1e5;
  float halfLen = (2.0 - CS_ARM_RATIO) * r * CS_SQRT1_2;
  float halfThick = CS_ARM_RATIO * r * CS_SQRT1_2;
  float curLen = halfLen * clamp(progress, 0.0, 1.0);
  float uCenter = -halfLen + curLen;
  float du = abs(u - uCenter) - curLen;
  float dv = abs(v) - halfThick;
  return length(max(vec2(du, dv), 0.0)) + min(max(du, dv), 0.0);
}

float csCrossCoverage(vec2 local, float cellPx, float stitchProgress, float twist) {
  if (stitchProgress <= 0.001) return 0.0;
  float angle = twist * 0.78539816339;
  float ca = cos(angle);
  float sa = sin(angle);
  vec2 p = vec2(local.x * ca - local.y * sa, local.x * sa + local.y * ca);

  float r = 0.5 * CS_DOT_SHARE;
  float u1 = (p.x + p.y) * CS_SQRT1_2;
  float v1 = (p.x - p.y) * CS_SQRT1_2;
  float u2 = (p.x - p.y) * CS_SQRT1_2;
  float v2 = (p.x + p.y) * CS_SQRT1_2;

  float p1 = clamp(stitchProgress * 2.0, 0.0, 1.0);
  float p2 = clamp(stitchProgress * 2.0 - 1.0, 0.0, 1.0);

  float d1 = csSdBarProgress(u1, v1, r, p1);
  float d2 = csSdBarProgress(u2, v2, r, p2);
  float sdPx = min(d1, d2) * cellPx;
  return clamp(0.5 - sdPx, 0.0, 1.0);
}

int csEvalFieldCell(vec2 uv, vec2 cid) {
  vec2 s = vec2(fract(u_seed * 0.371) * 19.3, fract(u_seed * 0.719) * 23.7);
  float wave =
    (csNoise(vec2(uv.x * 4.2 + s.x, uv.y * 3.2 + s.y)) - 0.5) * 0.13 +
    (csNoise(vec2(uv.x * 9.5 + s.x + 4.1, uv.y * 7.5 + s.y + 2.3)) - 0.5) * 0.05;

  float depth = 0.0;
  float edgeSpan = 0.44;
  bool isArch = false;

  if (u_shape == 0) {
    float dx = (uv.x - 0.5) * 2.0;
    float rim = 0.36 + 0.34 * pow(abs(dx), 1.65) + wave;
    depth = rim - uv.y;
    edgeSpan = 0.46;
  } else if (u_shape == 1) {
    isArch = true;
    float dx = (uv.x - 0.5) * 2.0;
    float topRim = 0.94 - 0.08 * pow(abs(dx), 2.1) + wave * 0.55;
    float innerHollow = 0.72 - 0.56 * pow(abs(dx), 1.55) + wave * 0.65;
    if (uv.y > topRim) {
      depth = topRim - uv.y;
    } else if (uv.y < innerHollow - 0.08) {
      return 0;
    } else {
      depth = topRim - uv.y;
      edgeSpan = max(0.14, topRim - innerHollow);
    }
  } else if (u_shape == 2) {
    float dx = (uv.x - 0.5) * 2.0;
    float rim = 0.64 - 0.32 * pow(abs(dx), 1.55) + wave;
    depth = rim - uv.y;
    edgeSpan = 0.48;
  } else {
    float edgeDist = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
    depth = 0.28 + wave * 0.55 - edgeDist;
    edgeSpan = 0.28;
  }

  if (u_clearRect.z > u_clearRect.x && u_clearRect.w > u_clearRect.y) {
    float padX = 0.02;
    float padY = 0.025;
    float dxBox = max(max(u_clearRect.x - padX - uv.x, 0.0), uv.x - (u_clearRect.z + padX));
    float dyBox = max(max(u_clearRect.y - padY - uv.y, 0.0), uv.y - (u_clearRect.w + padY));
    float boxDist = length(vec2(dxBox, dyBox));
    float carve = 1.0 - smoothstep(0.0, 0.15, max(0.0, boxDist - wave * 0.32));
    depth -= carve * carve * 0.26;
  }

  float h = csHash12(cid + vec2(u_seed * 4.7, u_seed * 8.3));
  float hAccent = csHash12(cid * 1.37 + vec2(u_seed * 11.1, u_seed * 3.9));
  float hBlink = csHash12(cid * 0.83 + vec2(17.3, 5.9));

  if (depth <= 0.0) {
    float rimZone = smoothstep(-0.27, 0.0, depth);
    if (rimZone <= 0.03) return 0;
    float blinkWave = 0.5 + 0.5 * sin(u_time * (1.1 + hBlink * 0.8) + h * CS_TAU);
    float threshold = rimZone * rimZone * 0.9;
    if (blinkWave <= 0.16 || h >= threshold) return 0;
    if (hAccent < CS_ACCENT_RATE * 2.5 || (rimZone > 0.65 && hAccent < 0.28)) return 6;
    return rimZone > 0.48 && hAccent < 0.62 ? 5 : 4;
  }

  float norm = clamp(depth / max(0.08, edgeSpan), 0.0, 1.0);
  if (isArch && norm > 0.82) {
    float innerFade = smoothstep(1.06, 0.8, norm);
    if (h > innerFade * 0.85) return 0;
    return 1;
  }

  if (norm < 0.16 && h > 0.72 + norm * 1.45) return 0;

  if (norm < 0.15) {
    if (hAccent < 0.22) return 6;
    if (hAccent < 0.52) return 5;
    return 4;
  }

  float bandPos = (1.0 - norm) * 4.0;
  int band = int(floor(bandPos));
  float frac = bandPos - float(band);
  if (frac > 0.74 && h < 0.34) band += 1;
  else if (frac < 0.26 && h > 0.66) band -= 1;

  if (norm < 0.34 && hAccent < CS_ACCENT_RATE) return 6;
  return clamp(band + 1, 1, 4);
}

vec3 csColorForId(int id) {
  if (id == 1) return u_steps[0];
  if (id == 2) return u_steps[1];
  if (id == 3) return u_steps[2];
  if (id == 4) return u_steps[3];
  if (id == 5) return u_highlight;
  if (id == 6) return u_accent;
  return u_weave;
}

void main() {
  float cellPx = max(4.0, floor(u_cell * max(u_dpr, 0.5) + 0.5));
  vec2 cid = floor(gl_FragCoord.xy / cellPx);
  vec2 centerPx = (cid + 0.5) * cellPx;
  vec2 centerUv = centerPx / max(u_resolution, vec2(1.0));
  vec2 local = (gl_FragCoord.xy - centerPx) / cellPx;

  vec3 color = u_ground;
  float weaveCov = csCrossCoverage(local, cellPx, 1.0, 0.0);
  color = mix(color, u_weave, weaveCov * 0.72);

  int id = csEvalFieldCell(centerUv, cid);
  if (id > 0) {
    float twist = 0.0;
    vec2 stitchLocal = local;
    if (u_ptr.z > 0.001) {
      float radiusPx = CS_POINTER_RADIUS * max(u_dpr, 0.5);
      float pull = (1.0 - smoothstep(0.0, radiusPx, length(centerPx - u_ptr.xy))) * u_ptr.z;
      twist = pull;
      stitchLocal.y -= pull * 0.14;
    }

    float sew = 1.0;
    if (u_reveal < 0.999) {
      float cols = ceil(u_resolution.x / cellPx);
      float rows = ceil(u_resolution.y / cellPx);
      bool topDown = u_shape == 1 || u_shape == 3;
      float rowOrder = topDown ? rows - 1.0 - cid.y : cid.y;
      float rank = (rowOrder + (cid.x / max(1.0, cols)) * 0.7) / max(1.0, rows + 0.7);
      sew = clamp((u_reveal * 1.16 - rank) / 0.16, 0.0, 1.0);
    }

    float cov = csCrossCoverage(stitchLocal, cellPx, sew, twist);
    color = mix(color, csColorForId(id), cov);
  }

  fragColor = vec4(color, 1.0);
}
`;
