/**
 * Framework-free TypeScript twin of the #291 Dithered Object ray-marcher, used for:
 * 1. The no-WebGL2 / software-WebGL 2D canvas fallback (renders one crisp still frame at dot
 *    resolution well under 100 ms, supporting all 5 built-in objects, custom JS SDFs, explode,
 *    wear and arbitrary ink palettes without shipping 24 bulky pre-drawn frames per object).
 * 2. JavaScript-only `custom` SDF functions supplied directly by consumers.
 */

import type { Vec3 } from "@/lib/color";
import type { DitheredObjectKind } from "@/lib/dither-object/shader.glsl";

/** Dynamic state passed to a custom TypeScript signed-distance function. */
export interface DitheredSdfState {
  /** Animation clock in seconds. */
  time: number;
  /** Axial explosion factor from 0 (assembled) to 1 (pulled apart). */
  explode: number;
  /** Mechanical fault/wear intensity from 0 to 1. */
  wear: number;
  /** Deterministic seed. */
  seed: number;
}

/**
 * Custom signed-distance evaluator returning `[distance, partId]`, where `partId` is
 * `0` (recessed/base structure), `1` (primary machined faces) or `2` (focal/accent elements).
 */
export type DitheredSdfFn = (x: number, y: number, z: number, state: DitheredSdfState) => readonly [number, number];

/** Render parameters shared by the 2D canvas fallback and offline proof renderer. */
export interface DitheredRenderParams {
  /** Target pixel width. */
  width: number;
  /** Target pixel height. */
  height: number;
  /** Dot grid pitch in target pixels (>= 3). */
  cellPx: number;
  /** Object preset or `"custom"`. */
  object: DitheredObjectKind;
  /** Optional custom JS SDF (used when `object === "custom"`). */
  customSdf?: DitheredSdfFn;
  /** Turntable yaw angle in radians. */
  yaw: number;
  /** Elevation pitch angle in radians. */
  pitch: number;
  /** Internal mechanism spin clock in seconds. */
  spin: number;
  /** Axial explode amount, 0 to 1. */
  explode: number;
  /** Wear/fault amount, 0 to 1. */
  wear: number;
  /** Deterministic seed. */
  seed: number;
  /** Pointer-driven light offset in [-1, 1]. */
  lightOffsetX: number;
  /** Pointer-driven light offset in [-1, 1]. */
  lightOffsetY: number;
  /** Background color as 0-255 RGB. */
  background: Vec3;
  /** One to three ink colors as 0-255 RGB. */
  inks: readonly Vec3[];
  /** Maximum march steps (default 44; lower e.g. 28 for snappy 2D fallback). */
  maxSteps?: number;
  /** Number of soft-shadow steps (default 10; 0 skips soft shadows for fast CPU fallback). */
  shadowSteps?: number;
  /** Number of ambient occlusion taps (default 4; 2 for fast CPU fallback). */
  aoSteps?: number;
}

/** Default resting elevation pitch (radians) tailored to each object's silhouette. */
export function defaultObjectPitch(object: DitheredObjectKind): number {
  switch (object) {
    case "bearing":
      return 0.72; // ~41 deg elevation: opens center bore window & shows crisp outer skirt
    case "gear":
      return 0.80; // open oblique view showing both meshing spur gears & teeth
    case "valve":
      return 0.36;
    case "coil":
      return 0.34;
    case "bulb":
      return 0.24;
    case "custom":
      return 0.60;
  }
}

const PI = Math.PI;
const TAU = Math.PI * 2;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const fract = (v: number) => v - Math.floor(v);
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const modPos = (a: number, m: number) => ((a % m) + m) % m;

// Precomputed 8x8 Bayer threshold table matching GLSL_BAYER's bayer8(mod(cellIdx, 8.0)) + 0.5/64.
const BAYER_8_GLSL = (() => {
  const b2 = (x: number, y: number) => fract(Math.floor(x) * 0.5 + Math.floor(y) * Math.floor(y) * 0.75);
  const b4 = (x: number, y: number) => b2(0.5 * x, 0.5 * y) * 0.25 + b2(x, y);
  const tbl = new Float32Array(64);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      tbl[y * 8 + x] = b4(0.5 * x, 0.5 * y) * 0.25 + b2(x, y) + 0.5 / 64;
    }
  }
  return tbl;
})();

const bayer8Threshold = (cx: number, cy: number) => BAYER_8_GLSL[((cy & 7) << 3) | (cx & 7)];

function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

function sdBox(px: number, py: number, pz: number, bx: number, by: number, bz: number): number {
  const qx = Math.abs(px) - bx;
  const qy = Math.abs(py) - by;
  const qz = Math.abs(pz) - bz;
  const ox = qx > 0 ? qx : 0;
  const oy = qy > 0 ? qy : 0;
  const oz = qz > 0 ? qz : 0;
  return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, qy, qz), 0);
}

function sdCylinder(px: number, py: number, pz: number, r: number, h: number): number {
  const dx = Math.sqrt(px * px + pz * pz) - r;
  const dy = Math.abs(py) - h;
  const ox = dx > 0 ? dx : 0;
  const oy = dy > 0 ? dy : 0;
  return Math.min(Math.max(dx, dy), 0) + Math.sqrt(ox * ox + oy * oy);
}

function sdRing(px: number, py: number, pz: number, rIn: number, rOut: number, h: number, bevel: number): number {
  const r = Math.sqrt(px * px + pz * pz);
  const midR = 0.5 * (rIn + rOut);
  const halfW = 0.5 * (rOut - rIn);
  const qx = Math.abs(r - midR) - (halfW - bevel);
  const qy = Math.abs(py) - (h - bevel);
  const ox = qx > 0 ? qx : 0;
  const oy = qy > 0 ? qy : 0;
  return Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0) - bevel;
}

function sdTorus(px: number, py: number, pz: number, tx: number, ty: number): number {
  const qx = Math.sqrt(px * px + pz * pz) - tx;
  return Math.sqrt(qx * qx + py * py) - ty;
}

function sdCapsule(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  r: number,
): number {
  const pax = px - ax;
  const pay = py - ay;
  const paz = pz - az;
  const bax = bx - ax;
  const bay = by - ay;
  const baz = bz - az;
  const h = clamp((pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz), 0, 1);
  const dx = pax - bax * h;
  const dy = pay - bay * h;
  const dz = paz - baz * h;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
}

function sdHexPrism(px: number, py: number, pz: number, hx: number, hy: number): number {
  const kx = -0.8660254;
  const ky = 0.5;
  const kz = 0.57735;
  let x = Math.abs(px);
  let y = Math.abs(py);
  const z = Math.abs(pz);
  const m = 2 * Math.min(kx * x + ky * y, 0);
  x -= m * kx;
  y -= m * ky;
  const ux = x - clamp(x, -kz * hx, kz * hx);
  const uy = y - hx;
  const dx = Math.sqrt(ux * ux + uy * uy) * (uy < 0 ? -1 : 1);
  const dy = z - hy;
  const ox = dx > 0 ? dx : 0;
  const oy = dy > 0 ? dy : 0;
  return Math.min(Math.max(dx, dy), 0) + Math.sqrt(ox * ox + oy * oy);
}

function sdSpurGear(
  px: number,
  py: number,
  pz: number,
  pitchR: number,
  teeth: number,
  toothDepth: number,
  halfH: number,
  boreR: number,
  spoked: boolean,
): number {
  const r = Math.sqrt(px * px + pz * pz);
  const a = Math.atan2(pz, px);
  const toothWave = clamp(Math.cos(a * teeth) * 2.25, -1, 1);
  const outerR = pitchR + toothDepth * 0.5 * toothWave;

  const dRadial = (r - outerR) * 0.66;
  const dVert = Math.abs(py) - halfH;
  const bevel = 0.024;
  const qx = dRadial + bevel;
  const qy = dVert + bevel;
  const ox = qx > 0 ? qx : 0;
  const oy = qy > 0 ? qy : 0;
  let gear = Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0) - bevel;

  gear = Math.max(gear, -(r - boreR));

  const webOuter = pitchR - toothDepth * 0.85;
  const webInner = boreR + 0.11;
  if (webOuter > webInner + 0.04) {
    const webCut = sdRing(px, py, pz, webInner, webOuter, halfH + 0.02, 0.006);
    const webFloor = Math.abs(py) - halfH * 0.42;
    gear = Math.max(gear, -Math.max(webCut, -webFloor));

    if (spoked) {
      const ha = Math.floor(a / (PI * 0.5) + 0.5) * (PI * 0.5);
      const holeR = 0.5 * (webInner + webOuter);
      const hx = px - Math.cos(ha) * holeR;
      const hz = pz - Math.sin(ha) * holeR;
      const hole = Math.sqrt(hx * hx + hz * hz) - 0.095;
      gear = Math.max(gear, -hole);
    }
  }

  const hub = sdRing(px, py, pz, boreR, boreR + 0.125, halfH + 0.055, 0.02);
  return Math.min(gear, hub);
}

/** Per-frame precomputed kinematic constants so `evalScene` skips redundant trig per march step. */
interface FrameCache {
  ci: number;
  si: number;
  cc: number;
  sc: number;
  cbb: number;
  sbb: number;
  csBall: number;
  ssBall: number;
  stutterBall: number;
  chatterY: number;
  chatterR: number;
  c1: number;
  s1: number;
  c2: number;
  s2: number;
  cw: number;
  sw: number;
  stemLift: number;
  coilPitch: number;
  coilHalfH: number;
  coilJitter: number;
  bulbJitter: number;
  bulbFlicker: number;
  csCustom: number;
  ssCustom: number;
}

function makeFrameCache(spin: number, explode: number, wear: number, seed: number): FrameCache {
  const innerAngle = spin * 1.15;
  const cageAngle = innerAngle * (0.485 / (0.485 + 0.835));
  const spinBall = -cageAngle * (0.835 / 0.150);

  let stutterBall = 0;
  let chatterY = 0;
  let chatterR = 0;
  if (wear > 0.001) {
    const s1 = Math.sin(spin * 15 + seed * 3.1);
    const s2 = Math.sin(spin * 23 + seed * 1.7);
    stutterBall = -wear * 0.16 * (0.35 + 0.65 * smoothstep(-0.3, 0.7, s1 * s2));
    chatterY = -wear * 0.032;
    chatterR = wear * 0.022 * Math.cos(spin * 13 + seed);
  }

  const w1 = spin * 0.9;
  const meshPass = Math.pow(0.5 + 0.5 * Math.cos(w1), 10);
  const a1 = w1 - wear * 0.15 * meshPass * Math.sin(spin * 21 + seed);
  const a2 = -a1 * (12 / 8) + PI / 8;

  const wAngle =
    Math.sin(spin * 0.85) * 1.1 +
    wear * 0.18 * Math.sin(spin * 18 + seed) * smoothstep(0.2, 0.9, Math.abs(Math.cos(spin * 0.85)));

  const coilPitch = (0.245 + 0.075 * explode) * (1 + 0.025 * Math.sin(spin * 1.4));
  const stutterCustom = wear * 0.09 * Math.sin(spin * 15) * Math.sin(spin * 6.3);

  return {
    ci: Math.cos(innerAngle),
    si: Math.sin(innerAngle),
    cc: Math.cos(cageAngle),
    sc: Math.sin(cageAngle),
    cbb: Math.cos(cageAngle - 1.18),
    sbb: Math.sin(cageAngle - 1.18),
    csBall: Math.cos(spinBall),
    ssBall: Math.sin(spinBall),
    stutterBall,
    chatterY,
    chatterR,
    c1: Math.cos(a1),
    s1: Math.sin(a1),
    c2: Math.cos(a2),
    s2: Math.sin(a2),
    cw: Math.cos(wAngle),
    sw: Math.sin(wAngle),
    stemLift: 0.035 * Math.sin(spin * 0.85),
    coilPitch,
    coilHalfH: coilPitch * 2.25,
    coilJitter: wear * 0.026 * Math.sin(spin * 22 + seed) * smoothstep(0, 1, Math.abs(Math.sin(spin * 5))),
    bulbJitter: wear * 0.02 * Math.sin(spin * 26 + seed),
    bulbFlicker: wear * (0.5 + 0.5 * Math.sin(spin * 29 + seed)),
    csCustom: Math.cos(stutterCustom),
    ssCustom: Math.sin(stutterCustom),
  };
}

interface HitOut {
  d: number;
  part: number;
  wear: number;
}

function evalScene(
  px: number,
  py: number,
  pz: number,
  object: DitheredObjectKind,
  spin: number,
  explode: number,
  wear: number,
  seed: number,
  fc: FrameCache,
  customSdf: DitheredSdfFn | undefined,
  out: HitOut,
): void {
  if (object === "bearing") {
    const rOuter = 1.04;
    const rOuterTrack = 0.835;
    const rInnerTrack = 0.485;
    const rBore = 0.31;
    const ringH = 0.172;
    const pitchR = 0.66;
    const ballR = 0.150;
    const nBalls = 10;

    const sepOuter = -0.42 * explode;
    const sepInner = 0.44 * explode;
    const sepCage = -0.15 * explode;

    // Outer ring
    const poy = py - sepOuter;
    let outerRing = sdRing(px, poy, pz, rOuterTrack, rOuter, ringH, 0.032);
    outerRing = Math.max(outerRing, -sdTorus(px, poy - 0.02, pz, pitchR, ballR + 0.022));

    // Inner ring
    const pix = fc.ci * px + fc.si * pz;
    const piz = -fc.si * px + fc.ci * pz;
    const piy = py - sepInner;
    let innerRing = sdRing(pix, piy, piz, rBore, rInnerTrack, ringH, 0.032);
    innerRing = Math.max(innerRing, -sdTorus(pix, piy - 0.02, piz, pitchR, ballR + 0.022));
    const keyway = sdBox(pix - rBore, piy, piz, 0.045, ringH + 0.05, 0.044);
    innerRing = Math.max(innerRing, -keyway);

    // Retainer cage floor
    const pcx = fc.cc * px + fc.sc * pz;
    const pcz = -fc.sc * px + fc.cc * pz;
    const pcy = py - (sepCage - 0.068);
    let cageRing = sdRing(pcx, pcy, pcz, rInnerTrack + 0.014, rOuterTrack - 0.014, 0.044, 0.014);

    // 10 rolling balls (rotated so ball #0 sits front-right at rest)
    const seg = TAU / nBalls;
    const pbx = fc.cbb * px + fc.sbb * pz;
    const pbz = -fc.sbb * px + fc.cbb * pz;
    const ab = Math.atan2(pbz, pbx);
    const bIdx = Math.floor(ab / seg + 0.5);
    const bWrap = modPos(bIdx + nBalls, nBalls);
    const bWorn = Math.abs(bWrap) < 0.5 ? 1 : 0;

    // Carve pockets in retainer ring
    const aCage = Math.atan2(pcz, pcx);
    const cIdx = Math.floor((aCage + 1.18) / seg + 0.5);
    const cLocal = aCage + 1.18 - cIdx * seg;
    const rCage = Math.sqrt(pcx * pcx + pcz * pcz);
    const pkx = rCage * Math.cos(cLocal) - pitchR;
    const pky = pcy + 0.11;
    const pkz = rCage * Math.sin(cLocal);
    cageRing = Math.max(cageRing, -(Math.sqrt(pkx * pkx + pky * pky + pkz * pkz) - (ballR + 0.025)));

    const bAngle = bIdx * seg + (bWorn > 0.5 ? fc.stutterBall : 0);
    const bRadius = pitchR + explode * 0.055 + (bWorn > 0.5 ? fc.chatterR : 0);
    const cb = Math.cos(bAngle);
    const sb = Math.sin(bAngle);
    const qx = pbx - cb * bRadius;
    const qy = py - (0.006 + (bWorn > 0.5 ? fc.chatterY : 0));
    const qz = pbz - sb * bRadius;
    let pitting = 0;
    if (bWorn > 0.5 && wear > 0.001) {
      const radialQ = qx * cb + qz * sb;
      const tangQ = -qx * sb + qz * cb;
      const sx = fc.csBall * tangQ + fc.ssBall * qy;
      const sy = -fc.ssBall * tangQ + fc.csBall * qy;
      pitting = wear * 0.015 * Math.sin(sx * 26) * Math.sin(radialQ * 26) * Math.sin(sy * 26);
    }
    const dBall = Math.sqrt(qx * qx + qy * qy + qz * qz) - (ballR - bWorn * wear * 0.012) + pitting;

    let d = cageRing;
    let part = 0;
    let w = 0;
    if (outerRing < d) {
      d = outerRing;
      part = 1;
    }
    if (innerRing < d) {
      d = innerRing;
      part = 1;
    }
    if (dBall < d) {
      d = dBall;
      part = 2;
      w = bWorn * wear;
    }
    out.d = d;
    out.part = part;
    out.wear = w;
    return;
  }

  if (object === "gear") {
    const r1 = 0.58;
    const r2 = 0.386;
    const sepY = explode * 0.30;
    const sepX = explode * 0.12;

    const dx1 = px - (-0.39 - sepX);
    const dy1 = py + sepY;
    const p1x = fc.c1 * dx1 + fc.s1 * pz;
    const p1z = -fc.s1 * dx1 + fc.c1 * pz;
    let d1 = sdSpurGear(p1x, dy1, p1z, r1, 12, 0.118, 0.155, 0.135, true);
    let wornTooth = 0;
    if (wear > 0.001) {
      const ang1 = Math.atan2(p1z, p1x);
      wornTooth = smoothstep(0.28, 0.08, Math.abs(ang1)) * smoothstep(r1 - 0.08, r1 + 0.02, Math.sqrt(p1x * p1x + p1z * p1z));
      d1 += wornTooth * wear * 0.032;
    }

    const dx2 = px - (0.576 + sepX);
    const dy2 = py - sepY;
    const p2x = fc.c2 * dx2 + fc.s2 * pz;
    const p2z = -fc.s2 * dx2 + fc.c2 * pz;
    const d2 = sdSpurGear(p2x, dy2, p2z, r2, 8, 0.114, 0.155, 0.11, false);

    const shaft1 = sdCylinder(dx1, py + sepY * 1.85, pz, 0.115, 0.30) - 0.012;
    const shaft2 = sdCylinder(dx2, py - sepY * 1.85, pz, 0.095, 0.28) - 0.012;

    let d = Math.min(shaft1, shaft2);
    let part = 0;
    let w = 0;
    if (d1 < d) {
      d = d1;
      part = 1;
      w = wornTooth * wear;
    }
    if (d2 < d) {
      d = d2;
      part = 2;
      w = 0;
    }
    out.d = d;
    out.part = part;
    out.wear = w;
    return;
  }

  if (object === "valve") {
    const sepBody = -0.24 * explode;
    const sepBonnet = 0.11 * explode;
    const sepWheel = 0.36 * explode;

    const pby = py - (sepBody - 0.22);
    const pipe = sdCylinder(pby, px, pz, 0.245, 0.66) - 0.018;
    const globe = Math.sqrt(px * px + pby * pby + pz * pz) - 0.39;
    let body = smin(pipe, globe, 0.10);
    const bore = Math.sqrt(pby * pby + pz * pz) - 0.135;
    body = Math.max(body, -bore);

    const pfx = Math.abs(px) - 0.64;
    let flange = sdCylinder(pby, pfx, pz, 0.42, 0.068) - 0.022;
    flange = Math.max(flange, -bore);
    const fa = Math.atan2(pz, pby);
    const fSector = Math.floor(fa / (PI * 0.5) + 0.5) * (PI * 0.5);
    const bolts = sdCylinder(pby - Math.cos(fSector) * 0.32, Math.abs(pfx) - 0.075, pz - Math.sin(fSector) * 0.32, 0.044, 0.032);
    body = Math.min(body, flange, bolts);

    const pny = py - (sepBonnet + 0.17);
    const bonnet = sdCylinder(px, pny + 0.09, pz, 0.22, 0.13) - 0.018;
    const hexNut = sdHexPrism(px, pz, pny - 0.11, 0.21, 0.08) - 0.016;
    const packing = Math.min(bonnet, hexNut);

    const stem = sdCylinder(px, py - (sepBonnet * 0.5 + 0.39 + fc.stemLift), pz, 0.074, 0.27) - 0.01;

    const pwy = py - (sepWheel + 0.64 + fc.stemLift);
    const pwx = fc.cw * px + fc.sw * pz;
    const pwz = -fc.sw * px + fc.cw * pz;
    const rim = sdTorus(pwx, pwy, pwz, 0.55, 0.078);
    const hub = sdCylinder(pwx, pwy, pwz, 0.145, 0.088) - 0.018;
    const capNut = Math.sqrt(pwx * pwx + (pwy - 0.075) * (pwy - 0.075) + pwz * pwz) - 0.078;

    const wa = Math.atan2(pwz, pwx);
    const wSeg = TAU / 5;
    const wIdx = Math.floor(wa / wSeg + 0.5);
    const wLoc = wa - wIdx * wSeg;
    const rW = Math.sqrt(pwx * pwx + pwz * pwz);
    const spoke = sdCapsule(rW * Math.cos(wLoc), pwy, rW * Math.sin(wLoc), 0.12, -0.01, 0, 0.52, 0, 0, 0.045);
    const wheel = Math.min(rim, hub, spoke, capNut);
    const wornSpoke = Math.abs(modPos(wIdx + 5, 5)) < 0.5 ? wear : 0;

    let d = packing;
    let part = 0;
    let w = 0;
    if (body < d) {
      d = body;
      part = 1;
    }
    if (stem < d) {
      d = stem;
      part = 0;
    }
    if (wheel < d) {
      d = wheel;
      part = 2;
      w = wornSpoke;
    }
    out.d = d;
    out.part = part;
    out.wear = w;
    return;
  }

  if (object === "coil") {
    const pitch = fc.coilPitch;
    const coilR = 0.56;
    const wireR = 0.078;
    const coilHalfH = fc.coilHalfH;

    const r = Math.sqrt(px * px + pz * pz);
    const a = Math.atan2(pz, px);
    const turnPos = (py - (a / TAU) * pitch) / pitch;
    const k0 = clamp(Math.floor(turnPos + 0.5), -3, 2);
    const k1 = clamp(k0 + (turnPos >= k0 ? 1 : -1), -3, 2);

    const y0 = (k0 + a / TAU) * pitch;
    const y1 = (k1 + a / TAU) * pitch;
    const dr0 = r - (coilR + (Math.abs(k0) < 0.5 ? fc.coilJitter : 0));
    const dy0 = py - y0;
    const d0 = Math.sqrt(dr0 * dr0 + dy0 * dy0) - wireR;
    const dr1 = r - (coilR + (Math.abs(k1) < 0.5 ? fc.coilJitter : 0));
    const dy1 = py - y1;
    const d1 = Math.sqrt(dr1 * dr1 + dy1 * dy1) - wireR;
    const dHelix = Math.max(Math.min(d0, d1), Math.abs(py) - (coilHalfH + wireR * 0.85));
    const isWornTurn = smoothstep(0.16, 0.04, Math.abs(py)) * wear;

    const capY = coilHalfH + 0.11 + explode * 0.25;
    const pcy = Math.abs(py) - capY;
    let caps = sdRing(px, pcy, pz, 0.26, 0.65, 0.082, 0.024);
    const lug = sdBox(px - 0.72, pcy, pz, 0.13, 0.046, 0.095) - 0.014;
    caps = Math.min(caps, lug);

    const pCoreY = py - explode * 0.16;
    const core = sdCylinder(px, pCoreY, pz, 0.255 + 0.015 * Math.sin(pCoreY * 30), coilHalfH + 0.22) - 0.02;

    let d = caps;
    let part = 0;
    let w = 0;
    if (dHelix < d) {
      d = dHelix;
      part = 1;
      w = isWornTurn;
    }
    if (core < d) {
      d = core;
      part = 2;
      w = 0;
    }
    out.d = d;
    out.part = part;
    out.wear = w;
    return;
  }

  if (object === "bulb") {
    const sepGlass = 0.42 * explode;
    const sepBase = -0.26 * explode;

    const pgy = py - (sepGlass + 0.28);
    const rXZ = Math.sqrt(px * px + pz * pz);
    const dome = Math.sqrt(px * px + pgy * pgy + pz * pz) - 0.56;
    const neckTaper = 0.28 + (0.50 - 0.28) * clamp((pgy + 0.56) / 0.52, 0, 1);
    const neck = Math.max(rXZ - neckTaper, Math.abs(pgy + 0.31) - 0.29);
    let glass = smin(dome, neck, 0.17);
    if (explode > 0.05) {
      const cy = pgy - 0.02;
      const cavity = Math.sqrt(px * px + cy * cy + pz * pz) - 0.47;
      const bottomOpen = -(pgy + 0.50);
      glass = Math.max(glass, -Math.min(cavity, Math.max(rXZ - 0.24, bottomOpen)));
    }

    const pfy = py - (sepGlass * 0.10 - 0.05);
    const stem = sdCylinder(px, pfy + 0.19, pz, 0.088, 0.21) - 0.012;
    const wireL = sdCapsule(px, pfy, pz, -0.05, 0, 0, -0.20, 0.30, 0, 0.022);
    const wireR = sdCapsule(px, pfy, pz, 0.05, 0, 0, 0.20, 0.30, 0, 0.022);
    const archY = pfy - (0.30 + fc.bulbJitter);
    const arch = Math.max(Math.abs(Math.sqrt(px * px + archY * archY) - 0.20) - 0.032, -archY, Math.abs(pz) - 0.034);
    const filament = Math.min(stem, wireL, wireR, arch);

    const pby = py - (sepBase - 0.52);
    const baseA = Math.atan2(pz, px);
    const thread = 0.032 * Math.sin(pby * 44 + baseA);
    const screwCyl = Math.max(rXZ - (0.275 + thread), Math.abs(pby) - 0.22) * 0.72;
    const collar = sdCylinder(px, pby - 0.23, pz, 0.305, 0.046) - 0.014;
    const cby = pby + 0.27;
    const contact = Math.sqrt(px * px + cby * cby + pz * pz) - 0.155;
    const base = Math.min(screwCyl, collar, contact);

    const sdx = px - 0.16;
    const sdy = pgy - 0.42;
    const sdz = pz - 0.24;
    const scorch = smoothstep(0.32, 0.05, Math.sqrt(sdx * sdx + sdy * sdy + sdz * sdz)) * wear;

    let d = base;
    let part = 0;
    let w = 0;
    if (glass < d) {
      d = glass;
      part = 1;
      w = scorch;
    }
    if (filament < d) {
      d = filament;
      part = 2;
      w = fc.bulbFlicker;
    }
    out.d = d;
    out.part = part;
    out.wear = w;
    return;
  }

  // Custom SDF
  if (customSdf) {
    const [d, part] = customSdf(px, py, pz, { time: spin, explode, wear, seed });
    out.d = d;
    out.part = part;
    out.wear = 0;
    return;
  }

  // Default custom preset: machined hex flange coupling
  const sep = explode * 0.34;
  const tpx = fc.csCustom * px + fc.ssCustom * pz;
  const tpz = -fc.ssCustom * px + fc.csCustom * pz;
  const tpy = py - (sep + 0.16);
  let topPart = Math.max(sdHexPrism(tpx, tpz, tpy, 0.76, 0.11) - 0.028, -(Math.sqrt(tpx * tpx + tpz * tpz) - 0.27));
  const a = Math.atan2(tpz, tpx);
  const sector = Math.floor((a + PI) / 1.04719755 + 0.5) * 1.04719755 - PI;
  const bx = tpx - Math.cos(sector) * 0.54;
  const bz = tpz - Math.sin(sector) * 0.54;
  topPart = Math.max(topPart, -(Math.sqrt(bx * bx + bz * bz) - 0.075));

  const sleeve = sdRing(px, py, pz, 0.27, 0.46, 0.27, 0.022);
  const baseFlange = sdRing(px, py - (-sep - 0.17), pz, 0.27, 0.72, 0.12, 0.028);

  let d = baseFlange;
  let part = 0;
  if (topPart < d) {
    d = topPart;
    part = 1;
  }
  if (sleeve < d) {
    d = sleeve;
    part = 2;
  }
  out.d = d;
  out.part = part;
  out.wear = 0;
}

const luma255 = (c: Vec3) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;

/**
 * Ray-marches and Bayer-dithers one frame into a caller-provided RGBA byte buffer
 * (`width * height * 4`). Used both by the in-browser 2D fallback and offline proof scripts.
 */
export function renderDitheredObjectRGBA(pixels: Uint8ClampedArray, params: DitheredRenderParams): void {
  const {
    width,
    height,
    object,
    customSdf,
    yaw,
    pitch,
    spin,
    explode,
    wear,
    seed,
    lightOffsetX,
    lightOffsetY,
    background,
    inks,
    maxSteps = 44,
    shadowSteps = 10,
    aoSteps = 4,
  } = params;

  const minDim = Math.max(Math.min(width, height), 1);
  const cellPx = Math.max(3, Math.round(params.cellPx));
  const inkCount = Math.max(1, Math.min(3, inks.length));
  const ink0 = inks[0] ?? ([237, 232, 214] as Vec3);
  const ink1 = inks[1] ?? ink0;
  const ink2 = inks[2] ?? ink1;

  const gapRatio = inkCount >= 2 ? 0.28 : 0.22;
  const gapPx = cellPx >= 5 ? Math.max(1, Math.round(cellPx * gapRatio)) : 1;
  const dotPx = cellPx - gapPx;

  const [bgR, bgG, bgB] = background;
  for (let i = 0; i < width * height * 4; i += 4) {
    pixels[i] = bgR;
    pixels[i + 1] = bgG;
    pixels[i + 2] = bgB;
    pixels[i + 3] = 255;
  }

  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);

  const zoom = 1 + 0.28 * explode;
  const roZ0 = 3.05 * zoom;
  const roY1 = sp * roZ0;
  const roZ1 = cp * roZ0;
  const roX = sy * roZ1;
  const roY = roY1;
  const roZ = cy * roZ1;

  // Sculptural overhead-left studio key light rotated ONLY by yaw (matches shader.glsl.ts)
  const kx0 = -0.36 + lightOffsetX * 0.45;
  const ky0 = 0.88 + lightOffsetY * 0.25;
  const kz0 = 0.30;
  const kLen = Math.sqrt(kx0 * kx0 + ky0 * ky0 + kz0 * kz0);
  const kvnX = kx0 / kLen;
  const kvnY = ky0 / kLen;
  const kvnZ = kz0 / kLen;
  const keyX = cy * kvnX + sy * kvnZ;
  const keyY = kvnY;
  const keyZ = -sy * kvnX + cy * kvnZ;

  const rLen = Math.sqrt(-0.65 * -0.65 + 0.15 * 0.15 + 0.55 * 0.55);
  const rvnX = -0.65 / rLen;
  const rvnY = 0.15 / rLen;
  const rvnZ = 0.55 / rLen;
  const rimDirX = cy * rvnX + sy * rvnZ;
  const rimDirY = rvnY;
  const rimDirZ = -sy * rvnX + cy * rvnZ;

  const boundR = 1.36 + 0.58 * explode;
  const cSphere = roX * roX + roY * roY + roZ * roZ - boundR * boundR;
  const darkBg = luma255(background) < 0.45;
  const lightOnDark = luma255(ink0) > luma255(background);
  const bulbGlowY = 0.28 + 0.42 * explode;
  const bulbGlowAtten = 1 - wear * 0.6 * (0.5 + 0.5 * Math.sin(spin * 27 + seed));
  const sideKickWeight = object === "valve" || object === "coil" || object === "bulb" ? 0.30 : 0.11;

  const fc = makeFrameCache(spin, explode, wear, seed);
  const cols = Math.ceil(width / cellPx);
  const rows = Math.ceil(height / cellPx);
  const tmp: HitOut = { d: 0, part: 0, wear: 0 };

  for (let row = 0; row < rows; row++) {
    const y0 = row * cellPx;
    const glRow = rows - 1 - row;
    const glCenterY = (glRow + 0.5) * cellPx;
    const uvY = (glCenterY - 0.5 * height) / (0.5 * minDim);

    for (let col = 0; col < cols; col++) {
      const x0 = col * cellPx;
      const glCenterX = (col + 0.5) * cellPx;
      const uvX = (glCenterX - 0.5 * width) / (0.5 * minDim);

      const rvx = uvX * 1.12;
      const rvy = uvY * 1.12;
      const rvz = -2.85;
      const rLen = Math.sqrt(rvx * rvx + rvy * rvy + rvz * rvz);
      const d0x = rvx / rLen;
      const d0y = rvy / rLen;
      const d0z = rvz / rLen;

      const d1y = cp * d0y + sp * d0z;
      const d1z = -sp * d0y + cp * d0z;
      const rdX = cy * d0x + sy * d1z;
      const rdY = d1y;
      const rdZ = -sy * d0x + cy * d1z;

      const bSphere = roX * rdX + roY * rdY + roZ * rdZ;
      const disc = bSphere * bSphere - cSphere;
      if (disc < 0) continue;

      const sqrtDisc = Math.sqrt(disc);
      let t = Math.max(0, -bSphere - sqrtDisc);
      const tMax = -bSphere + sqrtDisc;
      let partId = -1;
      let hitWear = 0;

      for (let i = 0; i < maxSteps; i++) {
        evalScene(roX + rdX * t, roY + rdY * t, roZ + rdZ * t, object, spin, explode, wear, seed, fc, customSdf, tmp);
        if (tmp.d < 0.002) {
          partId = tmp.part;
          hitWear = tmp.wear;
          break;
        }
        t += tmp.d;
        if (t > tMax) break;
      }

      if (partId < 0) continue;

      const px = roX + rdX * t;
      const py = roY + rdY * t;
      const pz = roZ + rdZ * t;

      const e = 0.0025;
      evalScene(px + e, py - e, pz - e, object, spin, explode, wear, seed, fc, customSdf, tmp);
      const n1 = tmp.d;
      evalScene(px - e, py - e, pz + e, object, spin, explode, wear, seed, fc, customSdf, tmp);
      const n2 = tmp.d;
      evalScene(px - e, py + e, pz - e, object, spin, explode, wear, seed, fc, customSdf, tmp);
      const n3 = tmp.d;
      evalScene(px + e, py + e, pz + e, object, spin, explode, wear, seed, fc, customSdf, tmp);
      const n4 = tmp.d;
      let nx = n1 - n2 - n3 + n4;
      let ny = -n1 - n2 + n3 + n4;
      let nz = -n1 + n2 - n3 + n4;
      const nLen = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nx /= nLen;
      ny /= nLen;
      nz /= nLen;

      // AO
      let occ = 0;
      let weight = 1;
      for (let i = 0; i < aoSteps; i++) {
        const h = 0.032 + 0.088 * i;
        evalScene(px + nx * h, py + ny * h, pz + nz * h, object, spin, explode, wear, seed, fc, customSdf, tmp);
        occ += (h - tmp.d) * weight;
        weight *= 0.62;
      }
      const ao = clamp(1 - (aoSteps <= 2 ? 2.55 : 2.1) * occ, 0, 1);

      // Soft shadow
      let sh = 1;
      if (shadowSteps > 0) {
        let st = 0.045;
        const sroX = px + nx * 0.018;
        const sroY = py + ny * 0.018;
        const sroZ = pz + nz * 0.018;
        for (let i = 0; i < shadowSteps; i++) {
          evalScene(sroX + keyX * st, sroY + keyY * st, sroZ + keyZ * st, object, spin, explode, wear, seed, fc, customSdf, tmp);
          sh = Math.min(sh, (5.2 * tmp.d) / st);
          st += clamp(tmp.d, 0.03, 0.16);
          if (sh < 0.04 || st > 1.45) break;
        }
        sh = clamp(sh, 0, 1);
      }

      const ndl = Math.max(nx * keyX + ny * keyY + nz * keyZ, 0);
      const leftKick = Math.max(nx * rimDirX + ny * rimDirY + nz * rimDirZ, 0);
      let hx = keyX - rdX;
      let hy = keyY - rdY;
      let hz = keyZ - rdZ;
      const hLen = Math.sqrt(hx * hx + hy * hy + hz * hz) || 1;
      hx /= hLen;
      hy /= hLen;
      hz /= hLen;
      const spec = Math.pow(Math.max(nx * hx + ny * hy + nz * hz, 0), 26) * (0.45 + 0.55 * sh);
      const ndv = Math.max(-(nx * rdX + ny * rdY + nz * rdZ), 0);
      const rim = Math.pow(1 - ndv, 2.6);

      let bulbGlow = 0;
      if (object === "bulb" && partId > 0.5 && partId < 1.5) {
        const dyG = py - bulbGlowY;
        bulbGlow = smoothstep(0.28, 0.04, Math.sqrt(px * px + dyG * dyG)) * smoothstep(-0.1, 0.4, ndv) * 0.45 * bulbGlowAtten;
      }

      const rimLift = object === "valve" || object === "bulb" ? rim * 0.14 : 0;
      const skyLift = smoothstep(-0.25, 0.85, ny) * 0.14;
      let shade = ndl * (0.34 + 0.66 * sh) * 0.94 + leftKick * sideKickWeight + skyLift + rimLift + 0.04 * ao + bulbGlow;
      shade *= 0.18 + 0.82 * ao;
      shade += spec * 0.55;
      if (partId < 0.5) shade *= object === "bearing" ? 0.44 : 0.84;
      if (partId > 1.5) {
        if (object === "bearing") {
          shade = shade * 0.80 + spec * 0.62;
        } else if (object === "coil") {
          shade = shade * 1.18 + 0.14 + spec * 0.32;
        } else {
          shade = shade * 1.04 + spec * 0.36;
        }
      }
      shade *= 1 - hitWear * 0.86;
      shade = clamp(shade, 0, 1);

      const threshold = bayer8Threshold(col, glRow);
      let chosen: Vec3 | null = null;

      if (inkCount <= 1) {
        const density = lightOnDark
          ? clamp(smoothstep(0.06, 0.90, shade) * 1.02, 0, 0.995)
          : clamp(Math.pow(1 - shade, 1.05) * 0.92 + 0.06 + rim * 0.12, 0, 0.96);
        if (density > threshold) chosen = ink0;
      } else if (inkCount === 2) {
        const tSplit = bayer8Threshold(col + 3, glRow + 5);
        if (darkBg) {
          const coverage = clamp(smoothstep(0.06, 0.86, shade), 0, 0.99);
          if (coverage > threshold) {
            const accentMix = clamp(partId * 0.45 + shade * 0.45 - hitWear * 0.8, 0, 1);
            chosen = accentMix > tSplit ? ink1 : ink0;
          }
        } else {
          const inkCoverage = clamp(0.92 - shade * 0.36 + (1 - ao) * 0.18, 0.18, 0.96);
          if (inkCoverage > threshold) {
            const litWeight = clamp((shade - 0.28) * 1.45 + (partId > 1.5 ? 0.35 : 0) - hitWear * 0.85, 0, 1);
            chosen = litWeight > tSplit ? ink1 : ink0;
          }
        }
      } else {
        const tInk = bayer8Threshold(col + 3, glRow + 5);
        if (darkBg) {
          const coverage = clamp(smoothstep(0.06, 0.86, shade), 0, 0.99);
          if (coverage > threshold) {
            if (partId > 1.5 && hitWear < 0.45) {
              chosen = shade + spec * 0.45 > tInk ? ink2 : ink1;
            } else if (partId > 0.5) {
              chosen = shade > 0.30 + 0.25 * tInk ? ink1 : ink0;
            } else {
              chosen = ink0;
            }
          }
        } else if (partId > 1.5) {
          const accentBias = object === "bearing" ? 0.50 : 0.34;
          const accentAmt = clamp((shade - accentBias) * 2.5 + spec * 1.15 - hitWear * 1.6, 0, 1);
          const darkAmt = clamp((0.44 - shade) * 2.3 + (1 - ao) * 0.45 + hitWear * 1.0, 0, 1);
          const totalInk = clamp(0.84 - spec * 0.16 + darkAmt * 0.14, 0.40, 0.94);
          if (totalInk > threshold) {
            chosen = accentAmt > tInk ? ink2 : darkAmt > tInk ? ink0 : ink1;
          }
        } else if (partId > 0.5) {
          const verticalSkirt = object === "bearing" ? (1 - smoothstep(0.28, 0.72, ny)) * 0.52 : 0;
          const darkZone = clamp((0.50 - shade) * 2.35 + (1 - ao) * 0.42 + verticalSkirt + hitWear * 1.0, 0, 1);
          const rimGlint =
            object === "bulb"
              ? clamp(bulbGlow * 2.2 - hitWear, 0, 0.92)
              : object === "bearing"
                ? clamp((spec - 0.72) * 2.4 * smoothstep(0.70, 0.92, ny) * smoothstep(0.75, 0.52, Math.sqrt(px * px + pz * pz)), 0, 0.45)
                : 0;
          const litMask = smoothstep(0.32, 0.62, shade) * (1 - verticalSkirt * 0.75);
          const shadowCov = clamp(0.24 + (1 - shade) * 0.44 + (1 - ao) * 0.24, 0.18, 0.80);
          const litCov = clamp(0.82 - Math.max(shade - 0.84, 0) * 0.65, 0.48, 0.84);
          const coverage = shadowCov + (litCov - shadowCov) * litMask;
          if (coverage > threshold) {
            chosen = rimGlint > tInk ? ink2 : darkZone > tInk ? ink0 : ink1;
          }
        } else {
          const darkDensity =
            object === "bearing"
              ? clamp(0.34 + (1 - ao) * 0.36 - shade * 0.16, 0.20, 0.66)
              : clamp((1 - shade * 0.72) * 0.84 + (1 - ao) * 0.16, 0.18, 0.88);
          if (darkDensity > threshold) {
            chosen = object !== "bearing" && shade > 0.68 && tInk < 0.32 ? ink1 : ink0;
          }
        }
      }

      if (!chosen) continue;
      const [cr, cg, cb] = chosen;
      const yEnd = Math.min(height, y0 + dotPx);
      const xEnd = Math.min(width, x0 + dotPx);
      for (let pyIdx = y0; pyIdx < yEnd; pyIdx++) {
        let off = (pyIdx * width + x0) * 4;
        for (let pxIdx = x0; pxIdx < xEnd; pxIdx++) {
          pixels[off] = cr;
          pixels[off + 1] = cg;
          pixels[off + 2] = cb;
          off += 4;
        }
      }
    }
  }
}

/**
 * Draws a single fallback frame onto a 2D `<canvas>` at low dot resolution so it completes well
 * under 100 ms while preserving separate crisp square dots and clean gaps.
 */
export function drawDitheredObjectFallback(
  canvas: HTMLCanvasElement,
  cssWidth: number,
  cssHeight: number,
  cellCssPx: number,
  options: Omit<DitheredRenderParams, "width" | "height" | "cellPx" | "maxSteps" | "shadowSteps" | "aoSteps">,
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx || cssWidth <= 0 || cssHeight <= 0) return;

  // Keep fallback grid around 48-60 dots across with 2-tap AO and 0 shadow steps -> well under 100 ms on CPU.
  const minCss = Math.max(Math.min(cssWidth, cssHeight), 1);
  const targetDots = clamp(Math.round(minCss / Math.max(3, cellCssPx)), 48, 60);
  const sub = 4; // 4x4 pixels per dot cell -> 3x3 crisp square dot + 1px gap
  const scale = (targetDots * sub) / minCss;
  const w = Math.max(1, Math.round(cssWidth * scale));
  const h = Math.max(1, Math.round(cssHeight * scale));

  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }

  const image = ctx.createImageData(w, h);
  renderDitheredObjectRGBA(image.data, {
    ...options,
    width: w,
    height: h,
    cellPx: sub,
    maxSteps: 28,
    shadowSteps: 0,
    aoSteps: 2,
  });
  ctx.putImageData(image, 0, 0);
}
