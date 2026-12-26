/**
 * Single-pass WebGL2 ray-marched fragment shader for #291 Dithered Object.
 *
 * Ray-marches five procedural 3D machine parts (`bearing`, `gear`, `valve`, `coil`, `bulb`) plus
 * an extensible `custom` slot at dot-grid resolution (at most 48 march steps), lights them with
 * directional key light, soft self-shadows, 4-tap SDF ambient occlusion and specular highlights,
 * and dithers onto a screen-locked square dot grid using `GLSL_BAYER` from `@/lib/webgl/noise.glsl`.
 *
 * Each dot is drawn as a separate crisp square with uniform gaps on the fixed grid, never
 * blending two ink colors inside one dot.
 */

import { GLSL_BAYER } from "@/lib/webgl/noise.glsl";

/** Built-in 3D mechanical object presets. */
export type DitheredObjectPreset = "bearing" | "gear" | "valve" | "coil" | "bulb";

/** All object identifiers accepted by `DitheredObject`. */
export type DitheredObjectKind = DitheredObjectPreset | "custom";

/** Numeric preset IDs matching the `u_object` shader uniform. */
export const DITHERED_OBJECT_ID: Record<DitheredObjectKind, number> = {
  bearing: 0,
  gear: 1,
  valve: 2,
  coil: 3,
  bulb: 4,
  custom: 5,
};

/** Default GLSL custom SDF (a machined hex flange coupling) used when `object="custom"` has no `customGlsl`. */
export const DEFAULT_CUSTOM_GLSL = /* glsl */ `
vec2 mapCustom(vec3 p, float t, float explode, float wear) {
  float sep = explode * 0.34;
  float stutter = wear * 0.09 * sin(t * 15.0) * sin(t * 6.3);
  vec3 pTop = p - vec3(0.0, sep + 0.16, 0.0);
  pTop.xz = rot2(stutter) * pTop.xz;
  float hexFlange = sdHexPrism(pTop.xzy, vec2(0.76, 0.11)) - 0.028;
  float bore = length(pTop.xz) - 0.27;
  float topPart = max(hexFlange, -bore);

  // Six bolt recesses on the hex flange
  float a = atan(pTop.z, pTop.x);
  float sector = floor((a + 3.14159265) / 1.04719755 + 0.5) * 1.04719755 - 3.14159265;
  vec2 bPos = vec2(cos(sector), sin(sector)) * 0.54;
  float bolts = length(pTop.xz - bPos) - 0.075;
  topPart = max(topPart, -bolts);

  float sleeve = sdRing(p, 0.27, 0.46, 0.27, 0.022);
  vec3 pBot = p - vec3(0.0, -sep - 0.17, 0.0);
  float baseFlange = sdRing(pBot, 0.27, 0.72, 0.12, 0.028);

  vec2 res = vec2(baseFlange, 0.0);
  res = opU(res, vec2(topPart, 1.0));
  res = opU(res, vec2(sleeve, 2.0));
  return res;
}
`;

const SHADER_BODY = /* glsl */ `
uniform int u_object;
uniform float u_yaw;
uniform float u_pitch;
uniform float u_spin;
uniform float u_explode;
uniform float u_wear;
uniform float u_cell;
uniform float u_dpr;
uniform float u_seed;
uniform vec2 u_lightOffset;
uniform vec3 u_bg;
uniform int u_inkCount;
uniform vec3 u_ink0;
uniform vec3 u_ink1;
uniform vec3 u_ink2;

const float PI = 3.14159265359;
const float TAU = 6.28318530718;

mat2 rot2(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c);
}

vec2 opU(vec2 a, vec2 b) {
  return a.x < b.x ? a : b;
}

float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}

float sdSphere(vec3 p, float r) {
  return length(p) - r;
}

float sdBox(vec3 p, vec3 b) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
}

float sdCylinder(vec3 p, float r, float h) {
  vec2 d = abs(vec2(length(p.xz), p.y)) - vec2(r, h);
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0));
}

float sdRing(vec3 p, float rIn, float rOut, float h, float bevel) {
  float r = length(p.xz);
  float midR = 0.5 * (rIn + rOut);
  float halfW = 0.5 * (rOut - rIn);
  vec2 q = vec2(abs(r - midR) - (halfW - bevel), abs(p.y) - (h - bevel));
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - bevel;
}

float sdTorus(vec3 p, vec2 t) {
  vec2 q = vec2(length(p.xz) - t.x, p.y);
  return length(q) - t.y;
}

float sdCapsule(vec3 p, vec3 a, vec3 b, float r) {
  vec3 pa = p - a;
  vec3 ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - r;
}

float sdHexPrism(vec3 p, vec2 h) {
  const vec3 k = vec3(-0.8660254, 0.5, 0.57735);
  p = abs(p);
  p.xy -= 2.0 * min(dot(k.xy, p.xy), 0.0) * k.xy;
  vec2 d = vec2(
    length(p.xy - vec2(clamp(p.x, -k.z * h.x, k.z * h.x), h.x)) * sign(p.y - h.x),
    p.z - h.y
  );
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0));
}

// Track wear hit factor across SDF evaluation so the worn element renders darker.
float g_wearMask = 0.0;

// ----------------------------------------------------------------- 0: Ball Bearing
vec2 mapBearing(vec3 p, float spin, float explode, float wear) {
  // Proportions tuned for crisp rings, clear raceway gap around every ball, prominent spheres and clean bore.
  const float rOuter = 1.04;
  const float rOuterTrack = 0.835;
  const float rInnerTrack = 0.485;
  const float rBore = 0.31;
  const float ringH = 0.172;
  const float pitchR = 0.5 * (rOuterTrack + rInnerTrack); // 0.66
  const float ballR = 0.150;
  const float nBalls = 10.0;

  // True rolling kinematics with stationary outer race:
  // inner ring rotates at w_i, cage orbits at w_c = rInner / (rInner + rOuter) * w_i.
  float innerAngle = spin * 1.15;
  float cageAngle = innerAngle * (rInnerTrack / (rInnerTrack + rOuterTrack));

  float sepOuter = -0.42 * explode;
  float sepInner = 0.44 * explode;
  float sepCage = -0.15 * explode;

  // Outer ring with concave raceway channel + crisp beveled rim
  vec3 po = p - vec3(0.0, sepOuter, 0.0);
  float outerRing = sdRing(po, rOuterTrack, rOuter, ringH, 0.032);
  float outerGroove = sdTorus(po - vec3(0.0, 0.02, 0.0), vec2(pitchR, ballR + 0.022));
  outerRing = max(outerRing, -outerGroove);

  // Inner ring rotating at innerAngle with bore keyway notch
  vec3 pi = p - vec3(0.0, sepInner, 0.0);
  pi.xz = rot2(innerAngle) * pi.xz;
  float innerRing = sdRing(pi, rBore, rInnerTrack, ringH, 0.032);
  float innerGroove = sdTorus(pi - vec3(0.0, 0.02, 0.0), vec2(pitchR, ballR + 0.022));
  innerRing = max(innerRing, -innerGroove);
  float keyway = sdBox(pi - vec3(rBore, 0.0, 0.0), vec3(0.045, ringH + 0.05, 0.044));
  innerRing = max(innerRing, -keyway);

  // Recessed retainer cage ring tucked cleanly below the ball crowns
  vec3 pc = p - vec3(0.0, sepCage - 0.068, 0.0);
  pc.xz = rot2(cageAngle) * pc.xz;
  float cageRing = sdRing(pc, rInnerTrack + 0.014, rOuterTrack - 0.014, 0.044, 0.014);

  // 10 rolling balls (orbiting at cageAngle, phased so ball #0 sits front-right at rest)
  float seg = TAU / nBalls;
  vec3 pb = p;
  pb.xz = rot2(cageAngle - 1.18) * pb.xz;
  float ab = atan(pb.z, pb.x);
  float bIdx = floor(ab / seg + 0.5);
  float bWrap = mod(bIdx + nBalls, nBalls);
  float bWorn = step(abs(bWrap), 0.5);

  // Carve spherical pockets out of the retainer ring around each ball
  float aCage = atan(pc.z, pc.x);
  float cIdx = floor((aCage + 1.18) / seg + 0.5);
  float cLocal = (aCage + 1.18) - cIdx * seg;
  float rCage = length(pc.xz);
  float pocket = sdSphere(vec3(rCage * cos(cLocal) - pitchR, pc.y + 0.11, rCage * sin(cLocal)), ballR + 0.025);
  cageRing = max(cageRing, -pocket);

  // Worn ball #0 stutters in angular orbit and chatters slightly
  float stutter = 0.0;
  float chatterY = 0.0;
  float chatterR = 0.0;
  if (wear > 0.001 && bWorn > 0.5) {
    float s1 = sin(spin * 15.0 + u_seed * 3.1);
    float s2 = sin(spin * 23.0 + u_seed * 1.7);
    float stick = 0.35 + 0.65 * smoothstep(-0.3, 0.7, s1 * s2);
    stutter = -wear * 0.16 * stick;
    chatterY = -wear * 0.032;
    chatterR = wear * 0.022 * cos(spin * 13.0 + u_seed);
  }

  float bAngle = bIdx * seg + (bWorn > 0.5 ? stutter : 0.0);
  float bRadius = pitchR + explode * 0.055 + (bWorn > 0.5 ? chatterR : 0.0);
  vec3 ballCenter = vec3(cos(bAngle) * bRadius, 0.006 + (bWorn > 0.5 ? chatterY : 0.0), sin(bAngle) * bRadius);
  vec3 qBall = pb - ballCenter;
  float spinBall = -cageAngle * (rOuterTrack / ballR);
  float radialQ = qBall.x * cos(bAngle) + qBall.z * sin(bAngle);
  float tangQ = -qBall.x * sin(bAngle) + qBall.z * cos(bAngle);
  vec2 spun = rot2(spinBall) * vec2(tangQ, qBall.y);
  float pitting = bWorn * wear * 0.015 * sin(spun.x * 26.0) * sin(radialQ * 26.0) * sin(spun.y * 26.0);
  float dBall = length(qBall) - (ballR - bWorn * wear * 0.012) + pitting;

  // Semantic part IDs: 0 = dark recessed cage, 1 = inner/outer rings, 2 = rolling balls
  vec2 res = vec2(cageRing, 0.0);
  res = opU(res, vec2(outerRing, 1.0));
  res = opU(res, vec2(innerRing, 1.0));
  if (dBall < res.x) {
    res = vec2(dBall, 2.0);
    g_wearMask = bWorn * wear;
  } else {
    g_wearMask = 0.0;
  }
  return res;
}

// ----------------------------------------------------------------- 1: Spur Gear Pair
float sdSpurGear(vec3 p, float pitchR, float teeth, float toothDepth, float halfH, float boreR, bool spoked) {
  float r = length(p.xz);
  float a = atan(p.z, p.x);
  float toothWave = clamp(cos(a * teeth) * 2.25, -1.0, 1.0);
  float outerR = pitchR + toothDepth * 0.5 * toothWave;

  float dRadial = (r - outerR) * 0.66;
  float dVert = abs(p.y) - halfH;
  float bevel = 0.024;
  vec2 q = vec2(dRadial + bevel, dVert + bevel);
  float gear = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - bevel;

  gear = max(gear, -(r - boreR));

  float webOuter = pitchR - toothDepth * 0.85;
  float webInner = boreR + 0.11;
  if (webOuter > webInner + 0.04) {
    float webCut = sdRing(p, webInner, webOuter, halfH + 0.02, 0.006);
    float webFloor = abs(p.y) - (halfH * 0.42);
    gear = max(gear, -max(webCut, -webFloor));

    if (spoked) {
      float ha = floor(a / (PI * 0.5) + 0.5) * (PI * 0.5);
      float holeR = 0.5 * (webInner + webOuter);
      vec2 hc = vec2(cos(ha), sin(ha)) * holeR;
      float hole = length(p.xz - hc) - 0.095;
      gear = max(gear, -hole);
    }
  }

  float hub = sdRing(p, boreR, boreR + 0.125, halfH + 0.055, 0.02);
  return min(gear, hub);
}

vec2 mapGear(vec3 p, float spin, float explode, float wear) {
  float r1 = 0.58;
  float r2 = 0.386;
  float z1 = 12.0;
  float z2 = 8.0;

  float w1 = spin * 0.9;
  float meshPass = pow(0.5 + 0.5 * cos(w1), 10.0);
  float stutter = -wear * 0.15 * meshPass * sin(spin * 21.0 + u_seed);
  float a1 = w1 + stutter;
  float a2 = -a1 * (z1 / z2) + PI / z2;

  float sepY = explode * 0.30;
  float sepX = explode * 0.12;

  vec3 p1 = p - vec3(-0.39 - sepX, -sepY, 0.0);
  p1.xz = rot2(a1) * p1.xz;
  float d1 = sdSpurGear(p1, r1, z1, 0.118, 0.155, 0.135, true);

  float ang1 = atan(p1.z, p1.x);
  float wornTooth = smoothstep(0.28, 0.08, abs(ang1)) * smoothstep(r1 - 0.08, r1 + 0.02, length(p1.xz));
  d1 += wornTooth * wear * 0.032;

  vec3 p2 = p - vec3(0.576 + sepX, sepY, 0.0);
  p2.xz = rot2(a2) * p2.xz;
  float d2 = sdSpurGear(p2, r2, z2, 0.114, 0.155, 0.11, false);

  vec3 s1p = p - vec3(-0.39 - sepX, -sepY * 1.85, 0.0);
  float shaft1 = sdCylinder(s1p, 0.115, 0.30) - 0.012;
  vec3 s2p = p - vec3(0.576 + sepX, sepY * 1.85, 0.0);
  float shaft2 = sdCylinder(s2p, 0.095, 0.28) - 0.012;

  vec2 res = vec2(min(shaft1, shaft2), 0.0);
  g_wearMask = 0.0;
  if (d1 < res.x) {
    res = vec2(d1, 1.0);
    g_wearMask = wornTooth * wear;
  }
  if (d2 < res.x) {
    res = vec2(d2, 2.0);
    g_wearMask = 0.0;
  }
  return res;
}

// ----------------------------------------------------------------- 2: Handwheel Valve
vec2 mapValve(vec3 p, float spin, float explode, float wear) {
  float sepBody = -0.24 * explode;
  float sepBonnet = 0.11 * explode;
  float sepWheel = 0.36 * explode;

  vec3 pb = p - vec3(0.0, sepBody - 0.22, 0.0);
  float pipe = sdCylinder(pb.yxz, 0.245, 0.66) - 0.018;
  float globe = sdSphere(pb, 0.39);
  float body = smin(pipe, globe, 0.10);
  float bore = length(pb.yz) - 0.135;
  body = max(body, -bore);

  vec3 pf = vec3(abs(pb.x) - 0.64, pb.y, pb.z);
  float flange = sdCylinder(pf.yxz, 0.42, 0.068) - 0.022;
  flange = max(flange, -bore);
  float fa = atan(pf.z, pf.y);
  float fSector = floor(fa / (PI * 0.5) + 0.5) * (PI * 0.5);
  vec2 fBolt = vec2(cos(fSector), sin(fSector)) * 0.32;
  float bolts = sdCylinder(vec3(pf.y - fBolt.x, abs(pf.x) - 0.075, pf.z - fBolt.y), 0.044, 0.032);
  body = min(body, min(flange, bolts));

  vec3 pn = p - vec3(0.0, sepBonnet + 0.17, 0.0);
  float bonnet = sdCylinder(pn + vec3(0.0, 0.09, 0.0), 0.22, 0.13) - 0.018;
  float hexNut = sdHexPrism((pn - vec3(0.0, 0.11, 0.0)).xzy, vec2(0.21, 0.08)) - 0.016;
  float packing = min(bonnet, hexNut);

  float wheelTurn = sin(spin * 0.85) * 1.1;
  float wStutter = wear * 0.18 * sin(spin * 18.0 + u_seed) * smoothstep(0.2, 0.9, abs(cos(spin * 0.85)));
  float wAngle = wheelTurn + wStutter;
  float stemLift = 0.035 * sin(spin * 0.85);

  vec3 ps = p - vec3(0.0, sepBonnet * 0.5 + 0.39 + stemLift, 0.0);
  float stem = sdCylinder(ps, 0.074, 0.27) - 0.01;

  vec3 pw = p - vec3(0.0, sepWheel + 0.64 + stemLift, 0.0);
  pw.xz = rot2(wAngle) * pw.xz;
  float rim = sdTorus(pw, vec2(0.55, 0.078));
  float hub = sdCylinder(pw, 0.145, 0.088) - 0.018;
  float capNut = sdSphere(pw - vec3(0.0, 0.075, 0.0), 0.078);

  float wa = atan(pw.z, pw.x);
  float wSeg = TAU / 5.0;
  float wIdx = floor(wa / wSeg + 0.5);
  float wLoc = wa - wIdx * wSeg;
  vec3 pSpoke = vec3(length(pw.xz) * cos(wLoc), pw.y, length(pw.xz) * sin(wLoc));
  float spoke = sdCapsule(pSpoke, vec3(0.12, -0.01, 0.0), vec3(0.52, 0.0, 0.0), 0.045);
  float wheel = min(min(rim, hub), min(spoke, capNut));

  float wornSpoke = step(abs(mod(wIdx + 5.0, 5.0)), 0.5) * wear;

  vec2 res = vec2(packing, 0.0);
  g_wearMask = 0.0;
  if (body < res.x) {
    res = vec2(body, 1.0);
  }
  if (stem < res.x) {
    res = vec2(stem, 0.0);
  }
  if (wheel < res.x) {
    res = vec2(wheel, 2.0);
    g_wearMask = wornSpoke;
  }
  return res;
}

// ----------------------------------------------------------------- 3: Helical Coil
vec2 mapCoil(vec3 p, float spin, float explode, float wear) {
  float pulse = 1.0 + 0.025 * sin(spin * 1.4);
  float pitch = (0.245 + 0.075 * explode) * pulse;
  float coilR = 0.56;
  float wireR = 0.078;
  float coilHalfH = pitch * 2.25;

  float r = length(p.xz);
  float a = atan(p.z, p.x);
  float turnPos = (p.y - (a / TAU) * pitch) / pitch;
  float k0 = clamp(floor(turnPos + 0.5), -3.0, 2.0);
  float k1 = clamp(k0 + (turnPos >= k0 ? 1.0 : -1.0), -3.0, 2.0);

  float y0 = (k0 + a / TAU) * pitch;
  float y1 = (k1 + a / TAU) * pitch;

  float wJitter = wear * 0.026 * sin(spin * 22.0 + u_seed) * smoothstep(0.0, 1.0, abs(sin(spin * 5.0)));
  float d0 = length(vec2(r - (coilR + (abs(k0) < 0.5 ? wJitter : 0.0)), p.y - y0)) - wireR;
  float d1 = length(vec2(r - (coilR + (abs(k1) < 0.5 ? wJitter : 0.0)), p.y - y1)) - wireR;
  float dHelix = max(min(d0, d1), abs(p.y) - (coilHalfH + wireR * 0.85));
  float isWornTurn = smoothstep(0.16, 0.04, abs(p.y)) * wear;

  float capY = coilHalfH + 0.11 + explode * 0.25;
  vec3 pc = vec3(p.x, abs(p.y) - capY, p.z);
  float caps = sdRing(pc, 0.26, 0.65, 0.082, 0.024);
  float lug = sdBox(vec3(p.x - 0.72, abs(p.y) - capY, p.z), vec3(0.13, 0.046, 0.095)) - 0.014;
  caps = min(caps, lug);

  vec3 pCore = p - vec3(0.0, explode * 0.16, 0.0);
  float coreGroove = 0.015 * sin(pCore.y * 30.0);
  float core = sdCylinder(pCore, 0.255 + coreGroove, coilHalfH + 0.22) - 0.02;

  vec2 res = vec2(caps, 0.0);
  g_wearMask = 0.0;
  if (dHelix < res.x) {
    res = vec2(dHelix, 1.0);
    g_wearMask = isWornTurn;
  }
  if (core < res.x) {
    res = vec2(core, 2.0);
    g_wearMask = 0.0;
  }
  return res;
}

// ----------------------------------------------------------------- 4: Industrial Bulb
vec2 mapBulb(vec3 p, float spin, float explode, float wear) {
  float sepGlass = 0.42 * explode;
  float sepBase = -0.26 * explode;

  vec3 pg = p - vec3(0.0, sepGlass + 0.28, 0.0);
  float dome = sdSphere(pg, 0.56);
  float neckTaper = mix(0.28, 0.50, clamp((pg.y + 0.56) / 0.52, 0.0, 1.0));
  float neck = max(length(pg.xz) - neckTaper, abs(pg.y + 0.31) - 0.29);
  float glass = smin(dome, neck, 0.17);

  if (explode > 0.05) {
    float cavity = sdSphere(pg - vec3(0.0, 0.02, 0.0), 0.47);
    float bottomOpen = -(pg.y + 0.50);
    glass = max(glass, -min(cavity, max(length(pg.xz) - 0.24, bottomOpen)));
  }

  vec3 pf = p - vec3(0.0, sepGlass * 0.10 - 0.05, 0.0);
  float stem = sdCylinder(pf + vec3(0.0, 0.19, 0.0), 0.088, 0.21) - 0.012;
  float wireL = sdCapsule(pf, vec3(-0.05, 0.0, 0.0), vec3(-0.20, 0.30, 0.0), 0.022);
  float wireR = sdCapsule(pf, vec3(0.05, 0.0, 0.0), vec3(0.20, 0.30, 0.0), 0.022);
  float fJitter = wear * 0.02 * sin(spin * 26.0 + u_seed);
  vec3 pArch = pf - vec3(0.0, 0.30 + fJitter, 0.0);
  float arch = abs(length(pArch.xy) - 0.20) - 0.032;
  arch = max(arch, max(-pArch.y, abs(pArch.z) - 0.034));
  float filament = min(min(stem, min(wireL, wireR)), arch);

  vec3 pb = p - vec3(0.0, sepBase - 0.52, 0.0);
  float baseA = atan(pb.z, pb.x);
  float thread = 0.032 * sin(pb.y * 44.0 + baseA);
  float screwCyl = max(length(pb.xz) - (0.275 + thread), abs(pb.y) - 0.22) * 0.72;
  float collar = sdCylinder(pb - vec3(0.0, 0.23, 0.0), 0.305, 0.046) - 0.014;
  float contact = sdSphere(pb + vec3(0.0, 0.27, 0.0), 0.155);
  float base = min(min(screwCyl, collar), contact);

  float scorch = smoothstep(0.32, 0.05, length(pg - vec3(0.16, 0.42, 0.24))) * wear;

  vec2 res = vec2(base, 0.0);
  g_wearMask = 0.0;
  if (glass < res.x) {
    res = vec2(glass, 1.0);
    g_wearMask = scorch;
  }
  if (filament < res.x) {
    res = vec2(filament, 2.0);
    g_wearMask = wear * (0.5 + 0.5 * sin(spin * 29.0 + u_seed));
  }
  return res;
}

vec2 mapScene(vec3 p) {
  if (u_object == 0) return mapBearing(p, u_spin, u_explode, u_wear);
  if (u_object == 1) return mapGear(p, u_spin, u_explode, u_wear);
  if (u_object == 2) return mapValve(p, u_spin, u_explode, u_wear);
  if (u_object == 3) return mapCoil(p, u_spin, u_explode, u_wear);
  if (u_object == 4) return mapBulb(p, u_spin, u_explode, u_wear);
  return mapCustom(p, u_spin, u_explode, u_wear);
}

vec3 calcNormal(vec3 p) {
  const float e = 0.0025;
  const vec2 k = vec2(1.0, -1.0);
  return normalize(
    k.xyy * mapScene(p + k.xyy * e).x +
    k.yyx * mapScene(p + k.yyx * e).x +
    k.yxy * mapScene(p + k.yxy * e).x +
    k.xxx * mapScene(p + k.xxx * e).x
  );
}

float calcAO(vec3 p, vec3 n) {
  float occ = 0.0;
  float weight = 1.0;
  for (int i = 0; i < 4; i++) {
    float h = 0.032 + 0.088 * float(i);
    float d = mapScene(p + n * h).x;
    occ += (h - d) * weight;
    weight *= 0.62;
  }
  return clamp(1.0 - 2.1 * occ, 0.0, 1.0);
}

float calcSoftShadow(vec3 ro, vec3 rd) {
  float res = 1.0;
  float t = 0.045;
  for (int i = 0; i < 10; i++) {
    float h = mapScene(ro + rd * t).x;
    res = min(res, 5.2 * h / t);
    t += clamp(h, 0.03, 0.16);
    if (res < 0.04 || t > 1.45) break;
  }
  return clamp(res, 0.0, 1.0);
}

float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

void main() {
  // Snap cell grid pitch to whole device pixels so every square dot and gap is razor sharp.
  float minDim = max(min(u_resolution.x, u_resolution.y), 1.0);
  float rawCellPx = max(3.0, floor(u_cell * u_dpr + 0.5));
  float minCellPx = ceil(minDim / 168.0);
  float cellPx = max(rawCellPx, minCellPx);

  vec2 cellIdx = floor(gl_FragCoord.xy / cellPx);
  vec2 localPx = gl_FragCoord.xy - cellIdx * cellPx;

  // Separate crisp small square dot with clean uniform gap on the fixed grid.
  float gapRatio = u_inkCount >= 2 ? 0.28 : 0.22;
  float gapPx = cellPx >= 5.0 ? max(1.0, floor(cellPx * gapRatio + 0.5)) : 1.0;
  float dotPx = cellPx - gapPx;

  if (localPx.x >= dotPx || localPx.y >= dotPx) {
    fragColor = vec4(u_bg, 1.0);
    return;
  }

  vec2 cellCenter = (cellIdx + 0.5) * cellPx;
  vec2 uv = (cellCenter - 0.5 * u_resolution) / (0.5 * minDim);

  // Mild telephoto perspective framed so every object fills ~82% of the square cleanly.
  float zoom = 1.0 + 0.28 * u_explode;
  vec3 ro = vec3(0.0, 0.0, 3.05 * zoom);
  vec3 rd = normalize(vec3(uv * 1.12, -2.85));

  ro.yz = rot2(u_pitch) * ro.yz;
  rd.yz = rot2(u_pitch) * rd.yz;
  ro.xz = rot2(u_yaw) * ro.xz;
  rd.xz = rot2(u_yaw) * rd.xz;

  // Early bounding sphere rejection: empty background takes 0 march steps.
  float boundR = 1.36 + 0.58 * u_explode;
  float bSphere = dot(ro, rd);
  float cSphere = dot(ro, ro) - boundR * boundR;
  float disc = bSphere * bSphere - cSphere;
  if (disc < 0.0) {
    fragColor = vec4(u_bg, 1.0);
    return;
  }

  float tMin = max(0.0, -bSphere - sqrt(disc));
  float tMax = -bSphere + sqrt(disc);
  float t = tMin;
  float partId = -1.0;
  float hitWear = 0.0;

  // At most 48 ray-march steps.
  for (int i = 0; i < 48; i++) {
    vec3 pos = ro + rd * t;
    vec2 h = mapScene(pos);
    if (h.x < 0.002) {
      partId = h.y;
      hitWear = g_wearMask;
      break;
    }
    t += h.x;
    if (t > tMax) break;
  }

  if (partId < -0.5) {
    fragColor = vec4(u_bg, 1.0);
    return;
  }

  vec3 pos = ro + rd * t;
  vec3 n = calcNormal(pos);

  // Sculptural overhead-left studio key light: lights top flats nearly solid, rolls curved front
  // skirts smoothly through checkerboard into single shadow dots!
  vec3 keyWorld = normalize(vec3(-0.36 + u_lightOffset.x * 0.45, 0.88 + u_lightOffset.y * 0.25, 0.30));
  vec3 rimWorld = normalize(vec3(-0.65, 0.15, 0.55));
  vec3 keyDir = keyWorld;
  keyDir.xz = rot2(u_yaw) * keyDir.xz;
  vec3 rimDir = rimWorld;
  rimDir.xz = rot2(u_yaw) * rimDir.xz;

  float ndl = max(dot(n, keyDir), 0.0);
  float leftKick = max(dot(n, rimDir), 0.0);
  float ao = calcAO(pos, n);
  float sh = calcSoftShadow(pos + n * 0.018, keyDir);
  vec3 halfVec = normalize(keyDir - rd);
  float spec = pow(max(dot(n, halfVec), 0.0), 26.0) * (0.45 + 0.55 * sh);
  float ndv = max(dot(n, -rd), 0.0);
  float rim = pow(1.0 - ndv, 2.6);

  // Bulb filament core glow visible through the front center of the globe.
  float bulbGlow = 0.0;
  if (u_object == 4 && partId > 0.5 && partId < 1.5) {
    float coreDist = length(vec2(pos.x, pos.y - (0.28 + 0.42 * u_explode)));
    bulbGlow = smoothstep(0.28, 0.04, coreDist) * smoothstep(-0.1, 0.4, ndv) * 0.45;
    bulbGlow *= 1.0 - u_wear * 0.6 * (0.5 + 0.5 * sin(u_spin * 27.0 + u_seed));
  }

  // Upright objects (valve, coil, bulb) catch a touch more front-left side light and subtle silhouette rim
  // so curved vertical flanks taper cleanly into single shadow dots without losing form.
  float sideKickWeight = (u_object >= 2 && u_object <= 4) ? 0.30 : 0.11;
  float rimLift = (u_object == 2 || u_object == 4) ? rim * 0.14 : 0.0;
  float skyLift = smoothstep(-0.25, 0.85, n.y) * 0.14;

  float shade = ndl * (0.34 + 0.66 * sh) * 0.94 + leftKick * sideKickWeight + skyLift + rimLift + 0.04 * ao + bulbGlow;
  shade *= (0.18 + 0.82 * ao);
  shade += spec * 0.55;
  if (partId < 0.5) shade *= (u_object == 0 ? 0.44 : 0.84);
  if (partId > 1.5) {
    if (u_object == 0) {
      // Spherical bearing balls: sculpted midtone dome + crisp bright specular crown so every ball
      // separates cleanly from both the inner and outer ring lips!
      shade = shade * 0.80 + spec * 0.62;
    } else if (u_object == 3) {
      // Gleaming central core peeking through coil turns
      shade = shade * 1.18 + 0.14 + spec * 0.32;
    } else {
      shade = shade * 1.04 + spec * 0.36;
    }
  }
  // Worn element darkens dramatically so the fault is unmistakable.
  shade *= (1.0 - hitWear * 0.86);
  shade = clamp(shade, 0.0, 1.0);

  // Screen-locked 8x8 Bayer threshold in (0, 1), wrapped to [0, 8) for precision safety.
  float threshold = bayer8(mod(cellIdx, 8.0)) + 0.5 / 64.0;
  vec3 outColor = u_bg;

  if (u_inkCount <= 1) {
    bool lightOnDark = luma(u_ink0) > luma(u_bg);
    float density;
    if (lightOnDark) {
      // High-contrast print curve: top lit planes & specular crowns hit 0.96-1.0 (nearly solid),
      // curved bevels & ball flanks hit ~0.50 (checkerboard), shadow skirts taper to sparse single dots!
      density = clamp(smoothstep(0.06, 0.90, shade) * 1.02, 0.0, 0.995);
    } else {
      density = clamp(pow(1.0 - shade, 1.05) * 0.92 + 0.06 + rim * 0.12, 0.0, 0.96);
    }
    if (density > threshold) {
      outColor = u_ink0;
    }
  } else if (u_inkCount == 2) {
    float tSplit = bayer8(mod(cellIdx + vec2(3.0, 5.0), 8.0)) + 0.5 / 64.0;
    bool darkBg = luma(u_bg) < 0.45;
    if (darkBg) {
      float coverage = clamp(smoothstep(0.06, 0.86, shade), 0.0, 0.99);
      if (coverage > threshold) {
        float accentMix = clamp(partId * 0.45 + shade * 0.45 - hitWear * 0.8, 0.0, 1.0);
        outColor = accentMix > tSplit ? u_ink1 : u_ink0;
      }
    } else {
      float inkCoverage = clamp(0.92 - shade * 0.36 + (1.0 - ao) * 0.18, 0.18, 0.96);
      if (inkCoverage > threshold) {
        float litWeight = clamp((shade - 0.28) * 1.45 + (partId > 1.5 ? 0.35 : 0.0) - hitWear * 0.85, 0.0, 1.0);
        outColor = litWeight > tSplit ? u_ink1 : u_ink0;
      }
    }
  } else {
    // Three-ink specimen print (ink0 = dark shadow, ink1 = mid/blue body, ink2 = accent/orange focal):
    // Clean, airy, disciplined ink roles matching editorial three-color screen prints!
    float tCov = threshold;
    float tInk = bayer8(mod(cellIdx + vec2(3.0, 5.0), 8.0)) + 0.5 / 64.0;
    bool darkBg = luma(u_bg) < 0.45;

    if (darkBg) {
      float coverage = clamp(smoothstep(0.06, 0.86, shade), 0.0, 0.99);
      if (coverage > tCov) {
        if (partId > 1.5 && hitWear < 0.45) {
          outColor = (shade + spec * 0.45 > tInk) ? u_ink2 : u_ink1;
        } else if (partId > 0.5) {
          outColor = (shade > 0.30 + 0.25 * tInk) ? u_ink1 : u_ink0;
        } else {
          outColor = u_ink0;
        }
      }
    } else {
      if (partId > 1.5) {
        // Focal elements: on bearing balls, warm orange sits cleanly on the bright crown/core
        // surrounded by a crisp blue spherical collar and dark shadow pocket underneath!
        float accentBias = u_object == 0 ? 0.50 : 0.34;
        float accentAmt = clamp((shade - accentBias) * 2.5 + spec * 1.15 - hitWear * 1.6, 0.0, 1.0);
        float darkAmt = clamp((0.44 - shade) * 2.3 + (1.0 - ao) * 0.45 + hitWear * 1.0, 0.0, 1.0);
        float totalInk = clamp(0.84 - spec * 0.16 + darkAmt * 0.14, 0.40, 0.94);
        if (totalInk > tCov) {
          if (accentAmt > tInk) {
            outColor = u_ink2;
          } else if (darkAmt > tInk) {
            outColor = u_ink0;
          } else {
            outColor = u_ink1;
          }
        }
      } else if (partId > 0.5) {
        // Primary machined faces: crisp blue dots on lit upward/front faces;
        // steep outer skirts, inner bore walls and undersides cleanly become dark ink dots over airy paper!
        float verticalSkirt = u_object == 0 ? (1.0 - smoothstep(0.28, 0.72, n.y)) * 0.52 : 0.0;
        float darkZone = clamp((0.50 - shade) * 2.35 + (1.0 - ao) * 0.42 + verticalSkirt + hitWear * 1.0, 0.0, 1.0);
        // Subtle orange accent strictly on the bulb's glowing filament core or inner raceway bevel.
        float rimGlint = u_object == 4
          ? clamp(bulbGlow * 2.2 - hitWear, 0.0, 0.92)
          : (u_object == 0 ? clamp((spec - 0.72) * 2.4 * smoothstep(0.70, 0.92, n.y) * smoothstep(0.75, 0.52, length(pos.xz)), 0.0, 0.45) : 0.0);
        float litMask = smoothstep(0.32, 0.62, shade) * (1.0 - verticalSkirt * 0.75);
        float shadowCov = clamp(0.24 + (1.0 - shade) * 0.44 + (1.0 - ao) * 0.24, 0.18, 0.80);
        float litCov = clamp(0.82 - max(shade - 0.84, 0.0) * 0.65, 0.48, 0.84);
        float coverage = mix(shadowCov, litCov, litMask);
        if (coverage > tCov) {
          if (rimGlint > tInk) {
            outColor = u_ink2;
          } else if (darkZone > tInk) {
            outColor = u_ink0;
          } else {
            outColor = u_ink1;
          }
        }
      } else {
        // Recessed raceway channel, valve packing, bulb screw base: crisp dark ink over clean paper.
        float darkDensity = u_object == 0
          ? clamp(0.34 + (1.0 - ao) * 0.36 - shade * 0.16, 0.20, 0.66)
          : clamp((1.0 - shade * 0.72) * 0.84 + (1.0 - ao) * 0.16, 0.18, 0.88);
        if (darkDensity > tCov) {
          outColor = (u_object != 0 && shade > 0.68 && tInk < 0.32) ? u_ink1 : u_ink0;
        }
      }
    }
  }

  fragColor = vec4(outColor, 1.0);
}
`;

/** Builds the complete GLSL ES 3.00 fragment shader for `DitheredObject`, optionally embedding custom SDF GLSL. */
export function buildDitheredObjectShader(customGlsl?: string): string {
  const custom = customGlsl?.trim() ? customGlsl : DEFAULT_CUSTOM_GLSL;
  return /* glsl */ `#version 300 es
precision highp float;
uniform float u_time;
uniform vec2 u_resolution;
in vec2 v_uv;
out vec4 fragColor;
${GLSL_BAYER}
${SHADER_BODY.replace(
  "vec2 mapScene(vec3 p) {",
  `${custom}\nvec2 mapScene(vec3 p) {`,
)}`;
}

/** Fullscreen-triangle vertex shader paired with `buildDitheredObjectShader`. */
export const DITHERED_OBJECT_VERTEX_SHADER = /* glsl */ `#version 300 es
out vec2 v_uv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  v_uv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;
