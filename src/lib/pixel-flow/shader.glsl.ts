/**
 * Single-pass GLSL ES 3.00 fragment shader for Pixel Flow Gradient (#297).
 * Shares all constants with `palettes.ts` and mirrors `field.ts` line for line.
 * Uses `GLSL_DOT_SCREEN` from `@/lib/webgl/dot-screen.glsl` for the round-dot looks (`ember`, `cells`).
 */

import {
  PIXEL_FLOW_CONSTANTS,
  PIXEL_FLOW_MAX_COLORS,
  PIXEL_FLOW_MAX_USER_DROPS,
} from "@/lib/pixel-flow/palettes";
import { GLSL_DOT_SCREEN } from "@/lib/webgl/dot-screen.glsl";

const f = (n: number) => (Number.isInteger(n) ? `${n}.0` : n.toFixed(6));

export const PIXEL_FLOW_FRAGMENT_SHADER = /* glsl */ `${GLSL_DOT_SCREEN}
const float PF_TAU = 6.28318530718;
const float PF_ORBIT = ${f(PIXEL_FLOW_CONSTANTS.orbit)};
const float PF_STRATA_DROP_START = ${f(PIXEL_FLOW_CONSTANTS.strataDropStart)};
const float PF_STRATA_DROP_LIFE = ${f(PIXEL_FLOW_CONSTANTS.strataDropLife)};

uniform int u_look;
uniform vec3 u_ground;
uniform vec3 u_steps[${PIXEL_FLOW_MAX_COLORS}];
uniform int u_stepCount;
uniform vec3 u_accent;
uniform float u_cell;
uniform float u_dpr;
uniform float u_loop;
uniform float u_progress;
uniform float u_offset;
uniform float u_seed;
uniform int u_drops;
uniform vec4 u_clearRect;
uniform vec4 u_userPos[${PIXEL_FLOW_MAX_USER_DROPS}];
uniform vec4 u_userMeta[${PIXEL_FLOW_MAX_USER_DROPS}];

float pfHash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float pfNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 fr = p - i;
  vec2 s = fr * fr * (3.0 - 2.0 * fr);
  return mix(
    mix(pfHash12(i), pfHash12(i + vec2(1.0, 0.0)), s.x),
    mix(pfHash12(i + vec2(0.0, 1.0)), pfHash12(i + vec2(1.0, 1.0)), s.x),
    s.y
  );
}

float pfFbm(vec2 p, vec2 orbit) {
  float a = pfNoise(p + orbit);
  float b = pfNoise(p * 2.04 + vec2(-orbit.y, orbit.x) * 1.1 + vec2(7.3, 13.7));
  float c = pfNoise(p * 4.1 + vec2(orbit.x, -orbit.y) * 0.8 + vec2(19.1, 4.9));
  return a * 0.62 + b * 0.28 + c * 0.1;
}

vec3 pfStepColor(int idx) {
  int k = clamp(idx, 0, max(0, u_stepCount - 1));
  vec3 outCol = u_steps[0];
  for (int i = 1; i < ${PIXEL_FLOW_MAX_COLORS}; i++) {
    if (i == k) outCol = u_steps[i];
  }
  return outCol;
}

vec2 pfEvalDrop(vec2 uv, vec2 cid, vec2 origin, vec2 target, float u, float radius, float polarity, float seed) {
  if (u <= 0.0 || u >= 1.0) return vec2(0.0);

  float openEnv = smoothstep(0.0, 0.2, u);
  float closeEnv = 1.0 - smoothstep(0.7, 0.96, u);
  float travel = smoothstep(0.28, 0.86, u);
  float drag = sin(clamp((u - 0.26) / 0.62, 0.0, 1.0) * 3.14159265359);

  float arc = sin(travel * 3.14159265359) * 0.11;
  vec2 center = mix(origin, target, travel) + vec2(-arc * 0.75, arc * 1.1);

  vec2 delta = target - origin;
  float dlen = max(length(delta), 0.0001);
  vec2 dir = delta / dlen;
  vec2 rel = uv - center;
  float along = dot(rel, dir);
  float across = -rel.x * dir.y + rel.y * dir.x;

  float stretch = 1.0 + drag * 0.52;
  float pinch = 1.0 - drag * 0.14;
  float wobble = (pfNoise(uv * 7.5 + vec2(seed * 3.1, -u * 1.8)) - 0.5) * 0.025;
  float rNow = radius * openEnv * (0.55 + 0.45 * closeEnv);
  float dist = length(vec2(along / stretch, across / pinch)) + wobble;

  float core = (1.0 - smoothstep(rNow * 0.42, max(0.001, rNow), dist)) * closeEnv;

  float breakPhase = smoothstep(0.38, 0.56, u) * (1.0 - smoothstep(0.74, 0.94, u));
  float specks = 0.0;
  if (breakPhase > 0.01) {
    float bridgeAlong = (along - rNow * 1.15) / max(0.001, rNow * 1.25);
    float bridgeAcross = across / max(0.001, rNow * 0.72);
    float bridgeDist = length(vec2(bridgeAlong, bridgeAcross));
    float wakeBand = (1.0 - smoothstep(0.15, 1.15, bridgeDist)) * breakPhase;
    float rimBand = smoothstep(rNow * 0.75, rNow * 1.05, dist) * (1.0 - smoothstep(rNow * 1.05, rNow * 1.55, dist)) * breakPhase * 0.55;
    float cellHash = pfHash12(cid + vec2(floor(u * 12.0) * 0.37 + seed * 11.3, seed * 5.7));
    float density = max(wakeBand * 0.58, rimBand);
    if (density > 0.16 && cellHash < density) {
      specks = polarity;
    }
  }
  return vec2(core * polarity, specks);
}

vec3 pfEvalStrata(vec2 uv, vec2 cid, float phase) {
  float turn = PF_TAU * phase;
  vec2 orbit = vec2(cos(turn), sin(turn)) * PF_ORBIT;
  vec2 s = vec2(fract(u_seed * 0.317) * 19.7, fract(u_seed * 0.731) * 23.1);

  float warpX = pfFbm(uv * 1.2 + s, orbit) - 0.5;
  float warpY = pfFbm(uv * 1.2 + s + vec2(5.7, 9.2), vec2(-orbit.y, orbit.x)) - 0.5;
  vec2 w = uv + vec2(warpX * 0.34, warpY * 0.3);

  float sWave = sin(w.y * 4.2 - w.x * 1.4 + sin(turn) * 0.55) * 0.14;
  float field = w.x * 0.74 + w.y * 0.42 - 0.13 + sWave + (pfFbm(w * 1.45 + s + vec2(2.1, 3.4), orbit * 0.65) - 0.5) * 0.28;
  field = clamp(field, 0.0, 1.0);

  float speckHit = 0.0;
  if (u_drops == 1) {
    float rawAge = fract(phase - PF_STRATA_DROP_START);
    if (rawAge < PF_STRATA_DROP_LIFE) {
      float u = rawAge / PF_STRATA_DROP_LIFE;
      vec2 res = pfEvalDrop(uv, cid, vec2(0.28, 0.29), vec2(0.64, 0.76), u, 0.165, 1.0, u_seed);
      if (res.x > 0.001) field = clamp(mix(field, 0.87, clamp(res.x * 1.18, 0.0, 1.0)), 0.0, 1.0);
      if (res.y != 0.0) speckHit = res.y;
    }
  }

  for (int i = 0; i < ${PIXEL_FLOW_MAX_USER_DROPS}; i++) {
    vec4 meta = u_userMeta[i];
    if (meta.w > 0.5) {
      vec4 pos = u_userPos[i];
      vec2 res = pfEvalDrop(uv, cid, pos.xy, pos.zw, meta.x, meta.y, meta.z, u_seed + float(i) * 3.7 + 1.0);
      if (abs(res.x) > 0.001) {
        float targetVal = res.x > 0.0 ? 0.88 : 0.14;
        field = clamp(mix(field, targetVal, clamp(abs(res.x) * 1.18, 0.0, 1.0)), 0.0, 1.0);
      }
      if (res.y != 0.0) speckHit = res.y;
    }
  }

  float fn = float(u_stepCount);
  float scaled = field * fn;
  int band = int(floor(scaled));
  float frac = scaled - float(band);

  float bh = pfHash12(cid * 1.13 + vec2(u_seed * 4.7, u_seed * 9.1));
  if (frac > 0.91 && bh < 0.16) band += 1;
  else if (frac < 0.09 && bh > 0.84) band -= 1;
  band = clamp(band, 0, max(0, u_stepCount - 1));

  if (speckHit > 0.0) {
    float sh = pfHash12(cid + vec2(u_seed * 2.3, 17.1));
    band = sh > 0.42 ? max(0, u_stepCount - 2) : max(0, u_stepCount - 3);
  } else if (speckHit < 0.0) {
    float sh = pfHash12(cid + vec2(u_seed * 2.3, 17.1));
    band = sh > 0.42 ? 2 : 3;
  }

  vec3 col = pfStepColor(band);

  float strayPhase = floor(fract(phase) * 10.0);
  float strayRoll = pfHash12(cid + vec2(strayPhase * 0.19 + u_seed * 7.1, -strayPhase * 0.13 + u_seed * 3.3));
  if (band >= u_stepCount - 2 && strayRoll > 0.9965) {
    col = u_accent;
  } else if (band == u_stepCount - 1) {
    float checker = mod(floor(cid.x) + floor(cid.y), 2.0);
    float txNoise = pfHash12(cid * 0.7 + vec2(u_seed, 0.0));
    if (checker < 0.5 && txNoise > 0.65) {
      col = mix(col, pfStepColor(max(0, u_stepCount - 2)), 0.24);
    }
  }
  return col;
}

float pfEvalEmberHeat(vec2 uv, float phase) {
  float turn = PF_TAU * phase;
  vec2 orbit = vec2(cos(turn), sin(turn)) * (PF_ORBIT * 1.15);
  vec2 s = vec2(fract(u_seed * 0.419) * 17.3, fract(u_seed * 0.823) * 21.7);

  float wx = pfFbm(uv * 2.25 + s, orbit) - 0.5;
  float wy = pfFbm(uv * 2.25 + s + vec2(8.1, 4.3), vec2(-orbit.y, orbit.x)) - 0.5;
  vec2 q = uv + vec2(wx, wy) * 0.42;

  float heat = pfFbm(q * 2.75 + s + vec2(3.1, 6.7), vec2(-orbit.x, orbit.y) * 0.85) * 0.92;
  for (int k = 0; k < 4; k++) {
    float fk = float(k);
    float kSeed = u_seed * 1.7 + fk * 2.39;
    float dir = mod(fk, 2.0) < 0.5 ? 1.0 : -1.0;
    float a = turn * dir + fk * 1.5708 + pfHash12(vec2(kSeed, 1.3)) * PF_TAU;
    vec2 b = vec2(0.5 + cos(a) * (0.34 + 0.08 * sin(turn + fk)), 0.5 + sin(a + fk * 0.9) * 0.34);
    float pulse = 0.42 + 0.58 * (0.5 + 0.5 * sin(turn + fk * 1.7));
    heat += (1.0 - smoothstep(0.02, 0.25, length(uv - b))) * 0.42 * pulse;
  }

  if (u_drops == 1) {
    float u = fract(phase - 0.15) / 0.55;
    if (u < 1.0) {
      float env = sin(u * 3.14159265359);
      vec2 b = vec2(mix(0.24, 0.76, u), 0.35 + env * 0.25);
      heat += (1.0 - smoothstep(0.02, 0.19, length(uv - b))) * 0.34 * env;
    }
  }

  for (int i = 0; i < ${PIXEL_FLOW_MAX_USER_DROPS}; i++) {
    vec4 meta = u_userMeta[i];
    if (meta.w > 0.5) {
      vec4 pos = u_userPos[i];
      float env = sin(meta.x * 3.14159265359);
      vec2 c = mix(pos.xy, pos.zw, meta.x);
      heat += (1.0 - smoothstep(0.02, meta.y * 1.35, length(uv - c))) * 0.48 * env * meta.z;
    }
  }
  float shaped = clamp((heat - 0.18) * 1.42, 0.0, 1.0);
  return pow(shaped, 1.06);
}

vec3 pfEvalDune(vec2 uv, vec2 cid, float phase) {
  float turn = PF_TAU * phase;
  vec2 orbit = vec2(cos(turn), sin(turn)) * 0.55;
  vec2 s = vec2(fract(u_seed * 0.271) * 15.1, fract(u_seed * 0.619) * 19.3);

  float ridgeNear = 0.26 + 0.13 * sin(uv.x * 4.4 + cos(turn) * 1.35 + s.x)
    + 0.055 * cos(uv.x * 8.2 - sin(turn) * 1.5 + s.y);
  float ridgeMid = 0.44 + 0.1 * sin(uv.x * 3.4 - sin(turn) * 1.15 + s.y + 1.4)
    + (pfNoise(vec2(uv.x * 2.8 + orbit.x + s.x, s.y + 2.1)) - 0.5) * 0.1;
  float ridgeFar = 0.6 + 0.07 * cos(uv.x * 2.9 + cos(turn) * 0.9 + s.x)
    + (pfNoise(vec2(uv.x * 2.2 - orbit.y + s.x, s.y + 7.4)) - 0.5) * 0.11;

  float skyMist = (pfFbm(vec2(uv.x * 1.85 + s.x, uv.y * 2.4 + s.y), vec2(orbit.x * 0.7, orbit.y * 0.55)) - 0.5) * 0.22;
  float inFar = smoothstep(ridgeFar + 0.2, ridgeFar - 0.14, uv.y);
  float inMid = smoothstep(ridgeMid + 0.15, ridgeMid - 0.12, uv.y);
  float inNear = smoothstep(ridgeNear + 0.12, ridgeNear - 0.14, uv.y);
  float flankLift = smoothstep(0.0, 0.24, ridgeNear - uv.y) * (0.15 * (0.5 + 0.5 * sin(uv.x * 5.0 + turn)));
  float depth = clamp((1.0 - uv.y) * 0.38 + skyMist + inFar * 0.22 + inMid * 0.26 + inNear * 0.32 - flankLift, 0.0, 1.0);

  vec2 lightPos = vec2(0.5 + sin(turn) * 0.38, 0.56 + cos(turn * 2.0) * 0.08);
  float lightDist = length((uv - lightPos) * vec2(0.78, 1.2));
  float warmGlow = (1.0 - smoothstep(0.04, 0.58, lightDist)) * (1.0 - inNear * 0.45);
  depth = clamp(depth - warmGlow * 0.16, 0.0, 1.0);

  if (u_drops == 1) {
    float u = fract(phase - 0.3) / 0.5;
    if (u < 1.0) {
      float env = sin(u * 3.14159265359);
      vec2 p = vec2(mix(0.75, 0.28, u), 0.52 + env * 0.1);
      warmGlow = clamp(warmGlow + (1.0 - smoothstep(0.02, 0.26, length(uv - p))) * 0.38 * env, 0.0, 1.0);
    }
  }

  for (int i = 0; i < ${PIXEL_FLOW_MAX_USER_DROPS}; i++) {
    vec4 meta = u_userMeta[i];
    if (meta.w > 0.5) {
      vec4 pos = u_userPos[i];
      float env = sin(meta.x * 3.14159265359);
      vec2 c = mix(pos.xy, pos.zw, meta.x);
      warmGlow = clamp(warmGlow + (1.0 - smoothstep(0.02, meta.y * 1.5, length(uv - c))) * 0.55 * env, 0.0, 1.0);
    }
  }

  float scaled = depth * float(max(1, u_stepCount - 1));
  int band = int(floor(scaled));
  float frac = scaled - float(band);
  float bayer = (mod(floor(cid.x), 2.0) * 2.0 + mod(floor(cid.y), 2.0)) * 0.25;
  if (frac > 0.68 + bayer * 0.22) band = min(u_stepCount - 1, band + 1);
  vec3 col = pfStepColor(band);
  vec3 nextCol = pfStepColor(min(u_stepCount - 1, band + 1));
  col = mix(col, nextCol, smoothstep(0.4, 0.95, frac) * 0.38);
  return mix(col, u_accent, warmGlow * 0.46);
}

vec2 pfEvalCells(vec2 uv, float phase) {
  float turn = PF_TAU * phase;
  vec2 orbit = vec2(cos(turn), sin(turn)) * 0.45;
  vec2 s = vec2(fract(u_seed * 0.513) * 13.7, fract(u_seed * 0.917) * 17.9);

  float wx = (pfNoise(uv * 3.4 + orbit + s) - 0.5) * 0.14;
  float wy = (pfNoise(uv * 3.4 + vec2(-orbit.y, orbit.x) + s + vec2(4.1, 8.3)) - 0.5) * 0.14;
  vec2 p = uv + vec2(wx, wy);

  float field = 0.0;
  float core = 0.0;
  for (int k = 0; k < 6; k++) {
    float fk = float(k);
    float a0 = fk * 1.0472 + fract(u_seed * 0.37 + fk * 0.19) * PF_TAU;
    float freqX = mod(fk, 2.0) < 0.5 ? 1.0 : -1.0;
    float freqY = mod(fk, 3.0) < 0.5 ? 1.0 : 2.0;
    vec2 c = vec2(
      0.5 + cos(turn * freqX + a0) * (0.4 + 0.08 * sin(a0 * 2.1)),
      0.5 + sin(turn * freqY + a0 * 1.3) * (0.4 + 0.08 * cos(a0 * 1.7))
    );
    float r = 0.145 + 0.03 * sin(turn + fk * 1.9);
    vec2 dp = p - c;
    field += (r * r) / (dot(dp, dp) + 0.014);
    core = max(core, 1.0 - smoothstep(0.012, 0.044, length(dp)));
  }

  if (u_drops == 1) {
    float u = fract(phase - 0.25) / 0.5;
    if (u < 1.0) {
      float env = sin(u * 3.14159265359);
      vec2 c = vec2(mix(0.16, 0.84, u), 0.68 - env * 0.24);
      vec2 dp = p - c;
      field += ((0.11 * 0.11) / (dot(dp, dp) + 0.012)) * env;
      core = max(core, (1.0 - smoothstep(0.01, 0.038, length(dp))) * env);
    }
  }

  for (int i = 0; i < ${PIXEL_FLOW_MAX_USER_DROPS}; i++) {
    vec4 meta = u_userMeta[i];
    if (meta.w > 0.5) {
      vec4 pos = u_userPos[i];
      float env = sin(meta.x * 3.14159265359);
      vec2 c = mix(pos.xy, pos.zw, meta.x);
      vec2 dp = p - c;
      field += ((meta.y * meta.y * 0.8) / (dot(dp, dp) + 0.012)) * env;
      core = max(core, (1.0 - smoothstep(0.012, 0.042, length(dp))) * env);
    }
  }

  return vec2(clamp((field - 0.37) * 0.54, 0.0, 1.0), core);
}

vec3 pfEvalValley(vec2 uv, vec2 cid, float phase) {
  float turn = PF_TAU * phase;
  vec2 orbit = vec2(cos(turn), sin(turn)) * 0.55;
  vec2 s = vec2(fract(u_seed * 0.389) * 17.1, fract(u_seed * 0.743) * 23.7);

  float dx = (uv.x - 0.5) * 2.0;
  float uCurve = dx * dx;
  float wave = (pfFbm(vec2(uv.x * 2.4 + s.x, uv.y * 2.0 + s.y), orbit) - 0.5) * 0.16;
  float rimHeight = 0.25 + 0.44 * pow(uCurve, 0.92) + wave;
  float fill = rimHeight - uv.y;

  if (u_clearRect.z > u_clearRect.x && u_clearRect.w > u_clearRect.y) {
    float padX = 0.025;
    float padY = 0.03;
    float dxBox = max(max(u_clearRect.x - padX - uv.x, 0.0), uv.x - (u_clearRect.z + padX));
    float dyBox = max(max(u_clearRect.y - padY - uv.y, 0.0), uv.y - (u_clearRect.w + padY));
    float carve = 1.0 - smoothstep(0.0, 0.14, length(vec2(dxBox, dyBox)));
    fill -= carve * carve * 0.36;
  }

  for (int i = 0; i < ${PIXEL_FLOW_MAX_USER_DROPS}; i++) {
    vec4 meta = u_userMeta[i];
    if (meta.w > 0.5) {
      vec4 pos = u_userPos[i];
      float env = sin(meta.x * 3.14159265359);
      vec2 c = mix(pos.xy, pos.zw, meta.x);
      fill += (1.0 - smoothstep(0.02, meta.y * 1.1, length(uv - c))) * 0.24 * env;
    }
  }

  float h = pfHash12(cid + vec2(u_seed * 5.1, u_seed * 9.3));
  float hTime = pfHash12(cid + vec2(u_seed * 2.7, floor(fract(phase) * 8.0) * 0.31));
  if (fill <= 0.0) {
    float rimZone = smoothstep(-0.22, 0.0, fill);
    float drift = u_drops == 1 ? 0.5 + 0.5 * sin(turn + h * PF_TAU) : 0.65;
    if (rimZone > 0.04 && h < rimZone * rimZone * 0.72 * (0.62 + 0.38 * drift)) {
      int paleIdx = clamp(u_stepCount - 1 - int(floor(rimZone * 2.2 + hTime * 1.1)), 0, max(0, u_stepCount - 1));
      return pfStepColor(paleIdx);
    }
    return u_ground;
  }

  float norm = clamp(1.0 - fill / max(0.26, rimHeight), 0.0, 1.0);
  float scaled = norm * float(u_stepCount);
  int band = int(floor(scaled));
  float frac = scaled - float(band);
  if (frac > 0.72 && h < 0.32) band += 1;
  else if (frac < 0.28 && h > 0.68) band -= 1;
  if (norm > 0.76 && h > 0.85) return u_ground;
  return pfStepColor(clamp(band, 0, max(0, u_stepCount - 1)));
}

vec3 pfCompositeDot(vec3 under, DotScreenCell item, float phase) {
  float ink;
  vec3 dotCol;
  if (u_look == 1) {
    float heat = pfEvalEmberHeat(item.centerUv, phase);
    ink = mix(0.22, 0.76, smoothstep(0.02, 0.96, heat));
    int band = min(max(0, u_stepCount - 1), int(floor(heat * float(u_stepCount))));
    dotCol = pfStepColor(band);
  } else {
    vec2 res = pfEvalCells(item.centerUv, phase);
    ink = mix(0.07, 0.75, smoothstep(0.0, 0.92, res.x));
    int band = min(max(0, u_stepCount - 1), int(floor(res.x * float(u_stepCount))));
    dotCol = pfStepColor(band);
    if (res.y > 0.48 && res.x > 0.54) {
      dotCol = u_accent;
      ink = max(ink, 0.62);
    }
  }
  float cov = dotScreenCoverage(ink, item);
  return mix(under, dotCol, cov);
}

void main() {
  float phase = u_progress >= 0.0 ? fract(u_progress) : fract((u_time + u_offset) / max(0.1, u_loop));

  if (u_look == 1 || u_look == 3) {
    DotScreenCell cell = dotScreenCell(gl_FragCoord.xy, u_resolution, u_cell, 0.0, u_dpr);
    vec2 side = dotScreenSide(cell);
    DotScreenCell nx = dotScreenNeighbor(cell, vec2(side.x, 0.0), u_resolution);
    DotScreenCell ny = dotScreenNeighbor(cell, vec2(0.0, side.y), u_resolution);
    vec3 color = u_ground;
    color = pfCompositeDot(color, nx, phase);
    color = pfCompositeDot(color, ny, phase);
    color = pfCompositeDot(color, cell, phase);
    fragColor = vec4(color, 1.0);
    return;
  }

  float cellPx = max(2.0, floor(u_cell * max(u_dpr, 0.5) + 0.5));
  vec2 cid = floor(gl_FragCoord.xy / cellPx);
  vec2 centerUv = (cid + 0.5) * cellPx / max(u_resolution, vec2(1.0));
  vec2 localPx = gl_FragCoord.xy - cid * cellPx;

  vec3 color;
  if (u_look == 0) {
    color = pfEvalStrata(centerUv, cid, phase);
  } else if (u_look == 2) {
    color = pfEvalDune(centerUv, cid, phase);
    if (localPx.x < 1.0 || localPx.y < 1.0) color *= 0.93;
  } else {
    color = pfEvalValley(centerUv, cid, phase);
  }
  fragColor = vec4(color, 1.0);
}
`;
