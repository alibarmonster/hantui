/**
 * The shape of Fold Layer Map: a stack of wavy paper layers around a star flower (`bloom`) or
 * climbing one side of the picture (`slope`, `cliff`). The constants live here once and are written
 * into the GLSL, and every GLSL function has a TypeScript twin, so a marker placed in TypeScript
 * sits on the same edge the shader draws. `scripts/checks/fold-field.ts` runs both side by side.
 *
 * Coordinates are "field units": 1 is the square root of the view's area, the origin is the center
 * of the picture and y points down.
 */

import { createRandom } from "@/lib/random";

/** How the layers are laid out. */
export type FoldForm = "bloom" | "slope" | "cliff";

/** Numbers the shader and the TypeScript field share. */
export const FOLD = {
  /** Distinct layer outlines before they repeat. */
  identities: 8,
  /** Sine waves that make up one outline. */
  waves: 6,
  minLayers: 3,
  maxLayers: 8,
  maxStrips: 12,
  /** Seconds a layer takes to reach the next one's place. */
  period: 12,
  starPoints: 10,
  starRadius: 0.17,
  /** Domain warp: two sines per axis, each [amplitude, frequency along, frequency across, phase]. */
  warpX: [0.022, 5.3, 0, 1.3, 0.011, 11.7, -3.1, 4],
  warpY: [0.022, 4.7, 0, 2.9, 0.011, 10.9, 3.7, 0.6],
  /** Wave phase per field unit along an edge, for slope and cliff. */
  slopeRate: 5.2,
  cliffRate: 3.1,
  /** Outward directions: up and left for slope, right for cliff. */
  slopeDir: [-0.6, -0.8],
  cliffDir: [0.986, -0.167],
} as const;

const FORM_INDEX: Record<FoldForm, number> = { bloom: 0, slope: 1, cliff: 2 };

/** Where the origin of the field sits in the view, as fractions of its width and height. */
export const FOLD_CENTER: Record<FoldForm, readonly [number, number]> = {
  bloom: [0.64, 0.34],
  slope: [0.5, 0.5],
  cliff: [0.5, 0.5],
};

/** One laid-out picture: the outlines drawn from a seed, ready to upload as uniforms. */
export interface FoldScene {
  form: FoldForm;
  formIndex: number;
  layers: number;
  /** identities × waves vec4: frequency, amplitude, phase, and one extra number per wave. */
  waves: Float32Array;
  /** identities vec4: petal count, petal depth, petal phase, tone. */
  shapes: Float32Array;
}

/** Which identity sits in the first place, and how far every layer is on its way to the next. */
export interface FoldClock {
  cycle: number;
  tau: number;
}

const finite = (value: number, fallback: number) => (Number.isFinite(value) ? value : fallback);
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const mod = (value: number, by: number) => value - by * Math.floor(value / by);
const smoothstep = (a: number, b: number, value: number) => {
  const t = clamp((value - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** The clock after `seconds` of breathing. It repeats after `period × identities` seconds. */
export function foldClock(seconds: number): FoldClock {
  const turns = finite(seconds, 0) / FOLD.period;
  const cycle = Math.floor(turns);
  return { cycle: mod(cycle, FOLD.identities), tau: turns - cycle };
}

const FREQUENCIES = [2, 4, 7, 12, 23, 41];
const AMPLITUDES = [0.064, 0.05, 0.027, 0.013, 0.0058, 0.0024];

/** Draws the outlines of one picture from a seed. */
export function foldScene({ form, layers, seed }: { form: FoldForm; layers: number; seed: number }): FoldScene {
  const random = createRandom(`fold:${finite(seed, 1)}`);
  const waves = new Float32Array(FOLD.identities * FOLD.waves * 4);
  const shapes = new Float32Array(FOLD.identities * 4);
  for (let id = 0; id < FOLD.identities; id++) {
    for (let i = 0; i < FOLD.waves; i++) {
      // Whole frequencies, so an outline closes on itself.
      const frequency = FREQUENCIES[i] + (i < 2 ? random.int(0, 1) : random.int(-1, 2));
      waves.set([frequency, AMPLITUDES[i] * random.range(0.6, 1.35), random.range(0, Math.PI * 2), random.range(-1, 1)], (id * FOLD.waves + i) * 4);
    }
    shapes.set([random.int(5, 8), random.range(0.085, 0.17), random.range(0, Math.PI * 2), random.range(-1, 1)], id * 4);
  }
  const count = Math.round(clamp(finite(layers, 6), FOLD.minLayers, FOLD.maxLayers));
  return { form, formIndex: FORM_INDEX[form] ?? 0, layers: count, waves, shapes };
}

/* ------------------------------------------------------------------------- the field, TypeScript */

function warpX(x: number, y: number): number {
  const [a, f, g, p, b, h, i, q] = FOLD.warpX;
  return x + a * Math.sin(f * y + g * x + p) + b * Math.sin(h * y + i * x + q);
}

function warpY(x: number, y: number): number {
  const [a, f, g, p, b, h, i, q] = FOLD.warpY;
  return y + a * Math.sin(f * x + g * y + p) + b * Math.sin(h * x + i * y + q);
}

/** Where the edge of the layer `age` places from the middle rests, before its waves. */
export function foldReach(scene: FoldScene, age: number): number {
  if (scene.formIndex === 0) {
    const t = (age * 6) / scene.layers;
    return 0.05 + 0.1 * t + 0.015 * t * t;
  }
  const t = age / scene.layers;
  if (scene.formIndex === 1) return -0.7 + 1.24 * t;
  return -0.62 + 0.92 * Math.pow(Math.max(0, t), 1.25);
}

/** How strongly the waves push an edge of that size. */
function gain(scene: FoldScene, base: number): number {
  if (scene.formIndex === 0) return Math.min(base, 0.54);
  return scene.formIndex === 1 ? 0.25 : 0.4;
}

function wave(scene: FoldScene, id: number, phi: number): number {
  const w = scene.waves;
  let sum = 0;
  for (let i = 0; i < FOLD.waves; i++) {
    const k = (id * FOLD.waves + i) * 4;
    sum += w[k + 1] * Math.sin(w[k] * phi + w[k + 2]);
  }
  const s = scene.shapes;
  const c = Math.sin(phi * s[id * 4] * 0.5 + s[id * 4 + 2]);
  return sum + s[id * 4 + 1] * (Math.sqrt(c * c + 0.02) - 0.66);
}

function waveSlope(scene: FoldScene, id: number, phi: number): number {
  const w = scene.waves;
  let sum = 0;
  for (let i = 0; i < FOLD.waves; i++) {
    const k = (id * FOLD.waves + i) * 4;
    sum += w[k + 1] * w[k] * Math.cos(w[k] * phi + w[k + 2]);
  }
  const s = scene.shapes;
  const angle = phi * s[id * 4] * 0.5 + s[id * 4 + 2];
  const c = Math.sin(angle);
  return sum + (s[id * 4 + 1] * c * Math.cos(angle) * s[id * 4] * 0.5) / Math.sqrt(c * c + 0.02);
}

const identityAt = (clock: FoldClock, slot: number) => Math.trunc(mod(clock.cycle - slot, FOLD.identities));
const driftX = (scene: FoldScene, id: number, age: number) => (scene.waves[id * FOLD.waves * 4 + 3] * 0.17 * age) / scene.layers;
const driftY = (scene: FoldScene, id: number, age: number) => (scene.waves[(id * FOLD.waves + 1) * 4 + 3] * 0.17 * age) / scene.layers;

/**
 * Signed distance from a point to the edge of the layer in `slot` (0 is the newest), in field
 * units and positive inside the layer.
 */
export function foldLayer(scene: FoldScene, slot: number, x: number, y: number, clock: FoldClock): number {
  const age = slot + clock.tau;
  const id = identityAt(clock, slot);
  const wx = warpX(x, y) - driftX(scene, id, age);
  const wy = warpY(x, y) - driftY(scene, id, age);
  let v: number;
  let phi: number;
  let rate: number;
  if (scene.formIndex === 0) {
    v = Math.sqrt(wx * wx + wy * wy);
    phi = Math.atan2(wy, wx);
    rate = 1 / Math.max(v, 0.06);
  } else {
    const [dx, dy] = scene.formIndex === 1 ? FOLD.slopeDir : FOLD.cliffDir;
    rate = scene.formIndex === 1 ? FOLD.slopeRate : FOLD.cliffRate;
    v = wx * dx + wy * dy;
    phi = (wy * dx - wx * dy) * rate;
  }
  const base = foldReach(scene, age);
  const g = gain(scene, base);
  const edge = base + g * wave(scene, id, phi);
  const slope = g * waveSlope(scene, id, phi) * rate;
  const raw = edge - v;
  return raw / Math.sqrt(1 + slope * slope * Math.exp(-Math.abs(raw) / 0.035));
}

function starReach(theta: number, tau: number): number {
  const c = Math.cos(theta * FOLD.starPoints * 0.5 + 0.9);
  const petal = Math.pow(c * c + 0.01, 0.74);
  const length = 1 + 0.11 * Math.sin(2 * theta + 1.1) + 0.07 * Math.sin(5 * theta + 2.3);
  return FOLD.starRadius * (0.7 + 0.43 * petal) * length * (1 + 0.03 * Math.sin(tau * 6.2831853));
}

/** Signed distance to the edge of the star flower in the middle of a bloom, positive inside. */
export function foldStarDistance(_scene: FoldScene, x: number, y: number, clock: FoldClock): number {
  const wx = x + (warpX(x, y) - x) * 0.45;
  const wy = y + (warpY(x, y) - y) * 0.45;
  const r = Math.sqrt(wx * wx + wy * wy);
  const theta = Math.atan2(wy, wx);
  const slope = (starReach(theta + 0.01, clock.tau) - starReach(theta - 0.01, clock.tau)) / (0.02 * Math.max(r, 0.05));
  const raw = starReach(theta, clock.tau) - r;
  return raw / Math.sqrt(1 + slope * slope * Math.exp(-Math.abs(raw) / 0.025));
}

/** The height of the field at a point: how many layers, the star included, cover it. */
export function foldHeight(scene: FoldScene, x: number, y: number, clock: FoldClock): number {
  let height = 0;
  for (let slot = 0; slot < scene.layers; slot++) if (foldLayer(scene, slot, x, y, clock) > 0) height++;
  if (scene.formIndex === 0 && foldStarDistance(scene, x, y, clock) > 0) height++;
  return height;
}

/* ------------------------------------------------------------------------------- the field, GLSL */

const float = (n: number) => (Number.isInteger(n) ? `${n}.0` : `${n}`);
const warpGlsl = (k: readonly number[], along: string, across: string) =>
  `${float(k[0])} * sin(${float(k[1])} * ${along} + ${float(k[2])} * ${across} + ${float(k[3])}) + ${float(k[4])} * sin(${float(k[5])} * ${along} + ${float(k[6])} * ${across} + ${float(k[7])})`;

/**
 * The same field for the shader, scalar math only. It declares its own uniforms: `u_wave`,
 * `u_shape`, `u_form`, `u_layers`, `u_cycle` and `u_tau`.
 */
export const FOLD_FIELD_GLSL = /* glsl */ `
const int FOLD_IDENTITIES = ${FOLD.identities};
const int FOLD_WAVES = ${FOLD.waves};
uniform vec4 u_wave[${FOLD.identities * FOLD.waves}];
uniform vec4 u_shape[${FOLD.identities}];
uniform int u_form;
uniform int u_layers;
uniform float u_cycle;
uniform float u_tau;

float foldWarpX(float x, float y) {
  return x + ${warpGlsl(FOLD.warpX, "y", "x")};
}
float foldWarpY(float x, float y) {
  return y + ${warpGlsl(FOLD.warpY, "x", "y")};
}
float foldReach(float age) {
  if (u_form == 0) {
    float s = age * 6.0 / float(u_layers);
    return 0.05 + 0.1 * s + 0.015 * s * s;
  }
  float t = age / float(u_layers);
  if (u_form == 1) {
    return -0.7 + 1.24 * t;
  }
  return -0.62 + 0.92 * pow(max(0.0, t), 1.25);
}
float foldGain(float base) {
  if (u_form == 0) {
    return min(base, 0.54);
  }
  if (u_form == 1) {
    return 0.25;
  }
  return 0.4;
}
float foldWave(int id, float phi) {
  float sum = 0.0;
  for (int i = 0; i < FOLD_WAVES; i++) {
    vec4 w = u_wave[id * FOLD_WAVES + i];
    sum += w.y * sin(w.x * phi + w.z);
  }
  vec4 s = u_shape[id];
  float c = sin(phi * s.x * 0.5 + s.z);
  return sum + s.y * (sqrt(c * c + 0.02) - 0.66);
}
float foldWaveSlope(int id, float phi) {
  float sum = 0.0;
  for (int i = 0; i < FOLD_WAVES; i++) {
    vec4 w = u_wave[id * FOLD_WAVES + i];
    sum += w.y * w.x * cos(w.x * phi + w.z);
  }
  vec4 s = u_shape[id];
  float angle = phi * s.x * 0.5 + s.z;
  float c = sin(angle);
  return sum + s.y * c * cos(angle) * s.x * 0.5 / sqrt(c * c + 0.02);
}
int foldIdentity(int slot) {
  return int(mod(u_cycle - float(slot), float(FOLD_IDENTITIES)));
}
float foldLayer(int slot, float x, float y) {
  float age = float(slot) + u_tau;
  int id = foldIdentity(slot);
  float wx = foldWarpX(x, y) - u_wave[id * FOLD_WAVES].w * 0.17 * age / float(u_layers);
  float wy = foldWarpY(x, y) - u_wave[id * FOLD_WAVES + 1].w * 0.17 * age / float(u_layers);
  float v = 0.0;
  float phi = 0.0;
  float rate = 0.0;
  if (u_form == 0) {
    v = sqrt(wx * wx + wy * wy);
    phi = atan(wy, wx);
    rate = 1.0 / max(v, 0.06);
  } else {
    float dx = ${float(FOLD.slopeDir[0])};
    float dy = ${float(FOLD.slopeDir[1])};
    rate = ${float(FOLD.slopeRate)};
    if (u_form == 2) {
      dx = ${float(FOLD.cliffDir[0])};
      dy = ${float(FOLD.cliffDir[1])};
      rate = ${float(FOLD.cliffRate)};
    }
    v = wx * dx + wy * dy;
    phi = (wy * dx - wx * dy) * rate;
  }
  float base = foldReach(age);
  float g = foldGain(base);
  float edge = base + g * foldWave(id, phi);
  float slope = g * foldWaveSlope(id, phi) * rate;
  float raw = edge - v;
  return raw / sqrt(1.0 + slope * slope * exp(-abs(raw) / 0.035));
}
float foldStarReach(float theta) {
  float c = cos(theta * ${float(FOLD.starPoints)} * 0.5 + 0.9);
  float petal = pow(c * c + 0.01, 0.74);
  float span = 1.0 + 0.11 * sin(2.0 * theta + 1.1) + 0.07 * sin(5.0 * theta + 2.3);
  return ${float(FOLD.starRadius)} * (0.7 + 0.43 * petal) * span * (1.0 + 0.03 * sin(u_tau * 6.2831853));
}
float foldStar(float x, float y) {
  float wx = x + (foldWarpX(x, y) - x) * 0.45;
  float wy = y + (foldWarpY(x, y) - y) * 0.45;
  float r = sqrt(wx * wx + wy * wy);
  float theta = atan(wy, wx);
  float slope = (foldStarReach(theta + 0.01) - foldStarReach(theta - 0.01)) / (0.02 * max(r, 0.05));
  float raw = foldStarReach(theta) - r;
  return raw / sqrt(1.0 + slope * slope * exp(-abs(raw) / 0.025));
}
`;

/* -------------------------------------------------------------------------------------- outlines */

/**
 * The outline of one layer (or of the star) as a closed polygon in field units, found on the field
 * itself. For drawing without a shader.
 */
export function foldOutline(scene: FoldScene, slot: number | "star", clock: FoldClock, steps = 120): [number, number][] {
  const inside = (x: number, y: number) => (slot === "star" ? foldStarDistance(scene, x, y, clock) : foldLayer(scene, slot, x, y, clock)) > 0;
  const radial = scene.formIndex === 0;
  const [dx, dy] = scene.formIndex === 1 ? FOLD.slopeDir : FOLD.cliffDir;
  const points: [number, number][] = [];
  for (let i = 0; i < steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    const u = (i / (steps - 1)) * 2.4 - 1.2;
    const at = (v: number): [number, number] => (radial ? [v * Math.cos(theta), v * Math.sin(theta)] : [v * dx - u * dy, v * dy + u * dx]);
    let low = radial ? 0 : -1.8;
    let high = 1.8;
    for (let step = 0; step < 18; step++) {
      const middle = (low + high) / 2;
      if (inside(...at(middle))) low = middle;
      else high = middle;
    }
    points.push(at(low));
  }
  // An open edge is closed far behind it.
  if (!radial) points.push([-1.8 * dx - 1.2 * dy, -1.8 * dy + 1.2 * dx], [-1.8 * dx + 1.2 * dy, -1.8 * dy - 1.2 * dx]);
  return points;
}

/* --------------------------------------------------------------------------------------- markers */

/** A place in the layers. */
export interface FoldPlace {
  /** Which layer from the middle, 0 for the star or the front-most layer. */
  layer: number;
  /** Degrees clockwise from the right. In `slope` and `cliff`, the position along the edge. */
  angle: number;
}

/** Where the edge a marker rides on is right now, and the point on it. */
export function foldMarkerPoint(scene: FoldScene, place: FoldPlace, clock: FoldClock, width: number, height: number): { x: number; y: number; slot: number } {
  const slot = Math.round(clamp(finite(place.layer, 0), 0, scene.layers - 1));
  const angle = finite(place.angle, 0);
  // A marker rides its edge outward, then glides back to the layer that is arriving.
  const back = smoothstep(0.72, 1, clock.tau);
  const age = slot + clock.tau * (1 - back);
  const now = identityAt(clock, slot);
  const next = identityAt({ cycle: mod(clock.cycle + 1, FOLD.identities), tau: 0 }, slot);
  const base = foldReach(scene, age);
  const inset = (foldReach(scene, slot + 1) - foldReach(scene, slot)) * 0.42;
  const g = gain(scene, base);
  const mix = (a: number, b: number) => a + (b - a) * back;
  const drift = [mix(driftX(scene, now, age), driftX(scene, next, age)), mix(driftY(scene, now, age), driftY(scene, next, age))];

  let qx: number;
  let qy: number;
  if (scene.formIndex === 0) {
    const theta = (mod(angle + 180, 360) - 180) * (Math.PI / 180);
    const edge = base + g * mix(wave(scene, now, theta), wave(scene, next, theta));
    const r = slot === 0 ? Math.min(Math.max(0, edge - inset), FOLD.starRadius * 0.3) : Math.max(0, edge - inset);
    qx = drift[0] + r * Math.cos(theta);
    qy = drift[1] + r * Math.sin(theta);
  } else {
    const [dx, dy] = scene.formIndex === 1 ? FOLD.slopeDir : FOLD.cliffDir;
    const rate = scene.formIndex === 1 ? FOLD.slopeRate : FOLD.cliffRate;
    const u = ((mod(angle + 180, 360) - 180) / 180) * 0.44;
    const v = base + g * mix(wave(scene, now, u * rate), wave(scene, next, u * rate)) - inset;
    qx = drift[0] + v * dx - u * dy;
    qy = drift[1] + v * dy + u * dx;
  }
  // Undo the warp: the point whose warped position is q.
  let x = qx;
  let y = qy;
  for (let i = 0; i < 8; i++) {
    const nx = qx - (warpX(x, y) - x);
    y = qy - (warpY(x, y) - y);
    x = nx;
  }

  const w = Math.max(0, finite(width, 0));
  const h = Math.max(0, finite(height, 0));
  const unit = Math.sqrt(w * h);
  const [cx, cy] = FOLD_CENTER[scene.form] ?? FOLD_CENTER.bloom;
  const padX = Math.min(24, w / 2);
  const padY = Math.min(24, h / 2);
  return { x: clamp(cx * w + x * unit, padX, w - padX), y: clamp(cy * h + y * unit, padY, h - padY), slot };
}

/* ---------------------------------------------------------------------------------------- strips */

/** Upright strips cut from the picture. */
export interface FoldStrips {
  /** How many strips, 2 to 12. Fewer is off. */
  count: number;
  /** How far each one slides toward its neighbors, 0 to 1. 0 is off. */
  shift: number;
}

/**
 * How far each strip looks sideways for its piece of the picture, as fractions of the width.
 * Everything is 0 at `align` 1. Pulling toward the center is what makes the flower repeat.
 */
export function foldStripShifts(strips: FoldStrips | undefined, align: number, center: number, seed: number): { count: number; shifts: number[] } {
  const wanted = Math.round(clamp(finite(strips?.count ?? 0, 0), 0, FOLD.maxStrips));
  const shift = clamp(finite(strips?.shift ?? 0, 0), 0, 1);
  const count = wanted >= 2 && shift > 0 ? wanted : 0;
  const open = 1 - clamp(finite(align, 0), 0, 1);
  const random = createRandom(`strips:${finite(seed, 1)}`);
  const shifts = Array.from({ length: FOLD.maxStrips }, (_, i) => {
    const jitter = random.range(-0.7, 0.7);
    if (i >= count) return 0;
    return ((center - (i + 0.5) / count) * shift * 0.52 + (jitter * shift) / count) * open + 0;
  });
  return { count, shifts };
}

/** Where on screen (0 to 1) the piece of picture at `x` shows up once the strips are shifted. */
export function foldStripPlace({ count, shifts }: { count: number; shifts: readonly number[] }, x: number): number {
  if (count === 0) return x;
  const strip = (at: number) => clamp(Math.floor(at * count), 0, count - 1);
  let best: number | null = null;
  for (let i = 0; i < count; i++) {
    const at = x - shifts[i];
    if (strip(at) === i && at >= 0 && at <= 1 && (best === null || Math.abs(at - x) < Math.abs(best - x))) best = at;
  }
  return best ?? clamp(x - shifts[strip(x)], 0, 1);
}
