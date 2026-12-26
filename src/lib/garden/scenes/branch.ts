/**
 * The `branch` scene: a blossoming branch reaching in from the right, with the button hanging from
 * it on a stem. Drag or press to shake it: petals come loose, fall and gather at the bottom. Pale
 * teal ground: put dark text on it.
 *
 * The component must call `actor.paint` before the parts, the still picture included, or the stem
 * to the button is missing.
 */
import type { CrayonContext, CrayonPaint, CrayonSpec } from "@/lib/crayon";
import type { GardenPose } from "@/lib/garden/draw";
import { createGarden, GARDEN_PAINT, type Garden } from "@/lib/garden/flowers";
import type { GardenActionOffset, GardenActor, GardenInput, GardenModule, GardenMood } from "@/lib/garden/motion";
import type { GardenPart, GardenPiece, GardenRect, GardenScene } from "@/lib/garden/types";
import { createRandom, type Random } from "@/lib/random";

const NARROW = 640;
const BACKGROUND = "#93cbc3";
const TAU = Math.PI * 2;
const BARK: CrayonPaint = { base: "#5a2a2c", strokes: ["#7c3a2a", "#3a1a26", "#a8522c", "#2b2d5e"] };
const WHITE: CrayonPaint = { base: "#f4ecdc", strokes: ["#fffaf0", "#e8d9e8", "#f8dcc0", "#cfdff0"] };
const APRICOT: CrayonPaint = { base: "#f58a2c", strokes: ["#ffab45", "#ee6418", "#ffd27a", "#f4ecdc"] };
/** Petal colors: blossom and loose petals share them. */
const PETALS = [GARDEN_PAINT.orange, APRICOT, GARDEN_PAINT.flame, WHITE, GARDEN_PAINT.violet] as const;
const HEARTS = [GARDEN_PAINT.navy, GARDEN_PAINT.flame, GARDEN_PAINT.sun, GARDEN_PAINT.orange, GARDEN_PAINT.sun] as const;
const STEM_COLORS = ["#145c48", "#2f9a5b"] as const;
const POOL = 44;
const RESTING = 18;

const round = (value: number) => Math.round(value * 100) / 100;
const piece = (spec: CrayonSpec, x = 0, y = 0, rotation = 0): GardenPiece => ({ spec, x: round(x), y: round(y), rotation: round(rotation) });

/** A point on the branch in shares of the art box, and the thickness there in design units. */
type Node = [x: number, y: number];
interface Limb {
  points: readonly Node[];
  width: number;
}

const WIDE_LIMBS: readonly Limb[] = [
  { points: [[1.04, 0.14], [0.82, 0.19], [0.6, 0.15], [0.36, 0.25], [0.12, 0.33]], width: 68 },
  { points: [[0.82, 0.19], [0.74, 0.34], [0.79, 0.49], [0.7, 0.62]], width: 40 },
  { points: [[0.6, 0.155], [0.48, 0.08], [0.3, 0.07], [0.16, 0.11]], width: 30 },
  { points: [[1.02, 0.15], [0.94, 0.35], [0.99, 0.52], [0.93, 0.74]], width: 36 },
  { points: [[0.36, 0.25], [0.36, 0.36], [0.27, 0.45]], width: 32 },
];

const NARROW_LIMBS: readonly Limb[] = [
  { points: [[1.05, 0.2], [0.8, 0.27], [0.56, 0.23], [0.34, 0.34], [0.1, 0.4]], width: 68 },
  { points: [[0.8, 0.27], [0.66, 0.44], [0.72, 0.58], [0.56, 0.72]], width: 42 },
  { points: [[0.56, 0.235], [0.44, 0.12], [0.24, 0.12], [0.1, 0.18]], width: 32 },
  { points: [[1.02, 0.21], [0.9, 0.46], [0.94, 0.66], [0.86, 0.8]], width: 36 },
  { points: [[0.34, 0.34], [0.3, 0.52], [0.16, 0.62]], width: 24 },
];

/** Five petals round a heart of dabs and threads. */
function blossom(random: Random, color: number): GardenPiece[] {
  const pieces: GardenPiece[] = [];
  const paint = PETALS[color];
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * TAU + random.range(-0.18, 0.18);
    const length = 62 * random.range(0.86, 1.14);
    pieces.push(piece({ kind: "petal", shape: i % 2 ? "round" : "fan", length: round(length), width: round(length * 0.84), seed: `bl${color}-${i}`, paint }, Math.sin(angle) * 4, -Math.cos(angle) * 4, angle));
  }
  // A few inner strokes of a second color.
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * TAU + 0.6 + random.range(-0.2, 0.2);
    pieces.push(piece({ kind: "petal", length: round(30 * random.range(0.8, 1.2)), width: 11, seed: `in${color}-${i}`, paint: HEARTS[color] }, 0, 0, angle));
  }
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * TAU + random.range(-0.3, 0.3);
    const reach = random.range(14, 29);
    const x = round(Math.cos(angle) * reach);
    const y = round(Math.sin(angle) * reach);
    pieces.push(piece({ kind: "stem", points: [0, 0, x, y], width: 3.5, taper: 0.8, seed: `th${color}-${i}`, paint: i % 2 ? GARDEN_PAINT.navy : GARDEN_PAINT.flame }));
    pieces.push(piece({ kind: "petal", shape: "round", length: 10, width: 9, wax: 2.4, seed: `an${color}-${i}`, paint: i % 2 ? GARDEN_PAINT.navy : GARDEN_PAINT.sun }, x, y + 5));
  }
  return pieces;
}

/** Dark berries on fine stalks, hanging under the branch. */
function berries(random: Random, variant: number): GardenPiece[] {
  return Array.from({ length: 4 }, (_, i) => {
    const x = round((i - 1.5) * 17 + random.range(-6, 6));
    const y = round(random.range(44, 82));
    const tone = variant ? (i % 2 ? GARDEN_PAINT.sun : GARDEN_PAINT.flame) : i % 2 ? GARDEN_PAINT.navy : GARDEN_PAINT.violet;
    return [
      piece({ kind: "stem", points: [0, 0, x * 0.3, y * 0.6, x, y], width: 3.6, taper: 0.8, seed: `bs${variant}-${i}`, paint: GARDEN_PAINT.deep }),
      piece({ kind: "petal", shape: "round", length: 17, width: 15, wax: 2.4, seed: `bb${variant}-${i}`, paint: tone }, x, y + 9),
    ];
  }).flat();
}

interface Geometry {
  s: number;
  root: { x: number; y: number };
  action: GardenRect;
  /** The button is under the words, so the stem reaches it from the right. */
  stacked: boolean;
  /** Where the hanging stem leaves the branch. */
  hang: { x: number; y: number };
  floor: number;
  floorFrom: number;
  /** Places petals can come loose from. */
  sources: readonly { x: number; y: number }[];
}

const layouts = new WeakMap<GardenScene, Geometry>();

/** A point `t` along a limb, straight between its nodes. */
function onLimb(points: readonly (readonly [number, number])[], t: number): [number, number] {
  const spot = Math.min(points.length - 1.001, t * (points.length - 1));
  const i = Math.floor(spot);
  const f = spot - i;
  return [points[i][0] + (points[i + 1][0] - points[i][0]) * f, points[i][1] + (points[i + 1][1] - points[i][1]) * f];
}

function layout(width: number, height: number, seed: string | number, action?: GardenRect): GardenScene {
  const narrow = width < NARROW;
  const copy: GardenRect = narrow
    ? { x: 20, y: Math.round(height * 0.638), width: width - 40, height: Math.round(height * 0.345) }
    : { x: Math.round(width * 0.06), y: Math.round(height * 0.4), width: Math.round(Math.min(470, width * 0.36)), height: Math.round(height * 0.52) };
  // Wide: the branch spans the whole top and comes down only to the right of the words.
  const left = narrow ? 0 : copy.x + copy.width * 0.42;
  const box = { x: left, width: width - left, height: narrow ? copy.y - 10 : height };
  const s = Math.min(box.width / (narrow ? 620 : 1080), box.height / (narrow ? 760 : 900));
  const tag = action ?? { x: copy.x, y: copy.y + copy.height * (narrow ? 0.55 : 0.6), width: narrow ? copy.width : 230, height: 48 };

  const garden: Garden = createGarden(seed);
  const random = garden.random.fork("branch");
  const place = (name: string, sprite: string, kind: "plant" | "bloom" | "drop", layer: GardenPart["layer"], x: number, y: number, rotation: number, scale: number, order = 0) => {
    const group = garden.group(name, kind, x, y, order);
    garden.place(sprite, group, layer, x, y, rotation, scale);
  };

  // On wide boxes, nothing may come down into the words.
  const clear = copy.x + copy.width + 40;
  const ceiling = copy.y - 70 * s;
  const limbs = (narrow ? NARROW_LIMBS : WIDE_LIMBS).map(({ points, width: thick }) => ({
    thick,
    points: points.map(([px, py]): [number, number] => {
      const x = box.x + px * box.width;
      const y = py * box.height;
      return [x, !narrow && x < clear ? Math.min(y, ceiling) : y];
    }),
  }));

  limbs.forEach((limb, i) => {
    const [ax, ay] = limb.points[0];
    const bent = limb.points.flatMap(([x, y], k) => [Math.round(x - ax), Math.round(y - ay + (k % 2 ? 1 : -1) * 6 * s)]);
    const spec: CrayonSpec = { kind: "stem", points: bent, width: round(limb.thick * s), taper: 0.3, seed: `limb-${i}`, paint: BARK };
    const twin: CrayonSpec = { kind: "stem", points: bent.map((v, k) => (k % 2 ? Math.round(v + limb.thick * s * 0.2) : v)), width: round(limb.thick * s * 0.36), taper: 0.35, seed: `limb2-${i}`, paint: GARDEN_PAINT.navy };
    place(`limb-${i}`, garden.sprite(`limb-${i}`, [piece(spec), piece(twin)]), "plant", "stem", ax, ay, 0, 1);
  });

  for (let i = 0; i < 6; i++) garden.sprite(`blossom-${i}`, blossom(random.fork(`b${i}`), i % PETALS.length).map((p) => scaled(p, s)));
  const leafPaints = [GARDEN_PAINT.deep, GARDEN_PAINT.violet, GARDEN_PAINT.leaf, GARDEN_PAINT.flame, GARDEN_PAINT.navy];
  leafPaints.forEach((paint, i) => {
    garden.sprite(`leaf-${i}`, [piece({ kind: "leaf", length: round(96 * s), width: round(48 * s), bend: i % 2 ? 0.12 : -0.1, seed: `leaf-${i}`, paint, vein: i === 0 || i === 2 ? "#8fcf8a" : "#ffd27a" })]);
  });
  garden.sprite("berry-0", berries(random.fork("k0"), 0).map((p) => scaled(p, s)));
  garden.sprite("berry-1", berries(random.fork("k1"), 1).map((p) => scaled(p, s)));

  const sources: { x: number; y: number }[] = [];
  // Blossoms in clusters along each limb, leaves behind them.
  const clusters = [11, 7, 6, 6, 3];
  let flower = 0;
  let leaf = 0;
  limbs.forEach((limb, i) => {
    const count = clusters[i];
    for (let k = 0; k < count; k++) {
      const t = 0.1 + ((k + random.range(0.2, 0.8)) / count) * 0.9;
      const [x, y] = onLimb(limb.points, t);
      const side = (k + i) % 2 ? 1 : -1;
      const fx = x + random.range(-24, 24) * s;
      const fy = y + side * random.range(8, 44) * s;
      const size = random.range(0.7, 1.18) * (i === 4 ? 0.8 : 1);
      // Colors keep to their cluster's neighborhood, so the branch reads in patches.
      const tone = random.chance(0.6) ? (Math.floor(k / 3) + i * 2) % 6 : random.int(0, 5);
      for (let j = 0; j < 2; j++) {
        const turn = random.range(0, TAU);
        const lx = fx + Math.sin(turn) * 40 * s;
        const ly = fy - Math.cos(turn) * 40 * s;
        if (leaf < 40) place(`leaf-${leaf}`, `leaf-${random.int(0, 4)}`, "plant", "leaf", lx, !narrow && lx < clear ? Math.min(ly, copy.y - 90 * s) : ly, turn, random.range(0.75, 1.25), leaf++);
      }
      place(`bloom-${flower}`, `blossom-${tone}`, "bloom", "bloom", fx, fy, random.range(-0.6, 0.6), size, flower++);
      sources.push({ x: fx, y: fy });
      // A smaller companion on most.
      if (flower < 52 && random.chance(0.6)) {
        const turn = random.range(0, TAU);
        const nx = fx + Math.cos(turn) * 56 * s;
        const ny = fy + Math.sin(turn) * 46 * s;
        place(`bloom-${flower}`, `blossom-${random.int(0, 5)}`, "bloom", "bloom", nx, !narrow && nx < clear ? Math.min(ny, ceiling) : ny, random.range(-1, 1), random.range(0.44, 0.66), flower++);
      }
      if (k % 3 === 1 && (narrow || fx > clear)) place(`berry-${i}-${k}`, `berry-${k % 2}`, "plant", "front", fx + random.range(-20, 20) * s, fy + 20 * s, random.range(-0.2, 0.2), random.range(0.8, 1.15), k);
    }
  });

  // Loose petals: some already in the air and on the ground, the rest wait unseen.
  PETALS.forEach((paint, i) => {
    garden.sprite(`petal-${i}`, [piece({ kind: "petal", shape: i % 2 ? "round" : "fan", length: round(38 * s), width: round(30 * s), bend: 0.14, seed: `loose-${i}`, paint }, 0, 19 * s)]);
  });
  const floor = narrow ? box.height - 4 : height - 12;
  const floorFrom = narrow ? 12 : clear;
  for (let i = 0; i < POOL; i++) {
    let x = 0;
    let y = 0;
    if (i < 12) {
      x = floorFrom + ((i + random.next()) / 12) * (width - floorFrom - 12);
      y = floor - random.range(0, 62 * s);
    } else if (i < RESTING) {
      x = floorFrom + random.range(0, Math.max(10, width - floorFrom - 40));
      y = box.height * random.range(0.5, 0.82);
    }
    place(`fall-${i}`, `petal-${i % PETALS.length}`, "drop", "rain", x, y, random.range(-1.6, 1.6), i < RESTING ? random.range(0.7, 1.2) : 0, i);
  }

  // Under the branch, above the button; a stacked button is reached from its right end.
  const stacked = tag.y > copy.y + 40 && tag.x < copy.x + copy.width;
  const aim = stacked ? (narrow ? width - 26 : Math.max(tag.x + tag.width + 130 * s, copy.x + copy.width * 0.9)) : tag.x + tag.width / 2;
  let hang = { x: limbs[0].points[0][0], y: limbs[0].points[0][1] };
  let best = Infinity;
  for (const limb of [limbs[0], limbs[4]]) {
    for (let k = 0; k <= 20; k++) {
      const [x, y] = onLimb(limb.points, k / 20);
      if (Math.abs(x - aim) < best) {
        best = Math.abs(x - aim);
        hang = { x, y };
      }
    }
  }

  const scene = garden.scene("branch", width, height, BACKGROUND, copy);
  layouts.set(scene, { s, root: { x: width + 30, y: limbs[0].points[0][1] }, action: tag, stacked, hang, floor, floorFrom, sources });
  return scene;
}

/** A sprite piece drawn in design units, brought to the box's size. */
function scaled(p: GardenPiece, s: number): GardenPiece {
  const spec = p.spec;
  const sized: CrayonSpec =
    spec.kind === "stem" || spec.kind === "ribbon"
      ? { ...spec, points: spec.points.map((v) => round(v * s)), width: round(spec.width * s) }
      : { ...spec, length: round(spec.length * s), width: round(spec.width * s), wax: spec.wax && round(Math.max(1.6, spec.wax * s)) };
  return { spec: sized, x: round(p.x * s), y: round(p.y * s), rotation: p.rotation };
}

interface Spring {
  value: number;
  speed: number;
}

function advance(spring: Spring, target: number, stiffness: number, damping: number, dt: number): boolean {
  spring.speed += ((target - spring.value) * stiffness - spring.speed * damping) * dt;
  spring.value += spring.speed * dt;
  if (Math.abs(spring.speed) < 0.004 && Math.abs(target - spring.value) < 0.002) {
    spring.value = target;
    spring.speed = 0;
    return false;
  }
  return true;
}

interface Info {
  /** Index into the loose petals, or -1. */
  petal: number;
  bloom: boolean;
  limb: boolean;
  phase: number;
}

const SAMPLES = 24;

function act(scene: GardenScene, seed: string | number): GardenActor {
  const geometry = layouts.get(scene) ?? {
    s: scene.height / 900,
    root: { x: scene.width, y: scene.height * 0.15 },
    action: { x: scene.copy.x, y: scene.copy.y + scene.copy.height * 0.6, width: 230, height: 48 },
    stacked: false,
    hang: { x: scene.width * 0.6, y: scene.height * 0.2 },
    floor: scene.height - 12,
    floorFrom: scene.copy.x + scene.copy.width,
    sources: [{ x: scene.width * 0.7, y: scene.height * 0.2 }],
  };
  const { s, root, action, stacked, hang, floor, floorFrom, sources } = geometry;
  const random = createRandom(`${seed}:fall`);
  const info = new Map<GardenPart, Info>();
  // Loose petals: position, speed, turn, floor line and whether they are falling.
  const x = new Float32Array(POOL);
  const y = new Float32Array(POOL);
  const vx = new Float32Array(POOL);
  const vy = new Float32Array(POOL);
  const turn = new Float32Array(POOL);
  const size = new Float32Array(POOL);
  const rest = new Float32Array(POOL);
  const falling = new Uint8Array(POOL);
  for (const part of scene.parts) {
    const group = scene.groups[part.group];
    const petal = group.kind === "drop" ? group.order : -1;
    info.set(part, { petal, bloom: group.kind === "bloom", limb: part.sprite.startsWith("limb"), phase: (group.order * 2.4 + part.x * 0.02) % TAU });
    if (petal >= 0) {
      x[petal] = part.x;
      y[petal] = part.y;
      turn[petal] = part.rotation;
      size[petal] = part.scale;
    }
  }

  const sway: Spring = { value: 0, speed: 0 };
  const shiver: Spring = { value: 0, speed: 0 };
  const droop: Spring = { value: 0, speed: 0 };
  let mood: GardenMood = "idle";
  let celebrate = -1;
  let held = false;
  let startY = 0;
  let lastX = 0;
  let lastY = 0;
  let shaken = 0;
  let bend = 0;
  let next = RESTING;
  let time = 0;
  const offset: GardenActionOffset = { x: 0, y: 0, rotation: 0 };
  const out: GardenPose = { x: 0, y: 0, rotation: 0, scale: 1 };
  const curve = new Float32Array((SAMPLES + 1) * 4);

  const shed = (count: number) => {
    for (let n = 0; n < count && next < POOL; n++, next++) {
      const from = sources[random.int(0, sources.length - 1)];
      x[next] = Math.max(floorFrom, from.x + random.range(-20, 20) * s);
      y[next] = from.y;
      vx[next] = random.range(-60, 60) * s;
      vy[next] = random.range(-80, 30) * s;
      rest[next] = floor - random.range(0, 30 * s);
      size[next] = random.range(0.7, 1.2);
      falling[next] = 1;
    }
  };

  /** Where a point of the branch is after it has swung. */
  const swing = (px: number, py: number) => (px - root.x) * Math.sin(sway.value) + (py - root.y) * (Math.cos(sway.value) - 1);

  return {
    step({ dt, mood: wanted }: GardenInput) {
      time += dt;
      if (wanted !== mood) {
        if (wanted === "success") {
          celebrate = 0;
          shed(6);
        }
        mood = wanted;
      }
      const calm = mood === "waiting";
      let moving = advance(sway, bend, 90, calm ? 16 : 5, dt);
      moving = advance(shiver, 0, 160, calm ? 20 : 4.5, dt) || moving;
      moving = advance(droop, mood === "error" ? 1 : 0, 40, 11, dt) || moving;
      if (celebrate >= 0) {
        celebrate += dt;
        if (celebrate > 1.4) celebrate = -1;
        moving = true;
      }
      for (let i = 0; i < POOL; i++) {
        if (!falling[i]) continue;
        moving = true;
        vy[i] += (270 * s - vy[i]) * 2.2 * dt;
        vx[i] += (Math.sin(time * 3.1 + i) * 55 * s - vx[i]) * 1.8 * dt;
        x[i] = Math.max(floorFrom, Math.min(scene.width - 8, x[i] + vx[i] * dt));
        y[i] += vy[i] * dt;
        turn[i] += Math.sin(time * 4 + i * 1.7) * 2.4 * dt;
        if (y[i] >= rest[i]) {
          y[i] = rest[i];
          falling[i] = 0;
        }
      }
      offset.x = swing(hang.x, hang.y) * 0.25;
      offset.y = (hang.x - root.x) * Math.sin(sway.value) * 0.16;
      offset.rotation = Math.max(-0.06, Math.min(0.06, -sway.value * 0.7));
      return moving;
    },
    pose(part) {
      const item = info.get(part);
      if (!item) return part;
      if (item.petal >= 0) {
        const i = item.petal;
        out.x = x[i];
        out.y = y[i];
        out.rotation = turn[i];
        out.scale = size[i];
        return out;
      }
      const angle = sway.value;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      let px = root.x + (part.x - root.x) * cos - (part.y - root.y) * sin;
      let py = root.y + (part.x - root.x) * sin + (part.y - root.y) * cos;
      let rotation = part.rotation + angle;
      let scale = part.scale;
      if (!item.limb) {
        const wobble = shiver.value * Math.sin(item.phase);
        rotation += wobble * 2;
        px += wobble * 30 * s;
        py += shiver.value * Math.cos(item.phase) * 24 * s;
      }
      if (droop.value && !item.limb) {
        py += (10 + (item.phase % 1) * 16) * s * droop.value;
        rotation += Math.sin(Math.PI - rotation) * 0.35 * droop.value;
        if (item.bloom) scale *= 1 - 0.1 * droop.value;
      }
      if (celebrate >= 0 && item.bloom) {
        const t = (celebrate - (1 - part.x / scene.width) * 0.4) / 0.8;
        if (t > 0 && t < 1) scale *= 1 + Math.sin(Math.PI * t) * 0.35;
      }
      out.x = px;
      out.y = py;
      out.rotation = rotation;
      out.scale = scale;
      return out;
    },
    paint(ctx: CrayonContext) {
      const x0 = hang.x + swing(hang.x, hang.y);
      const y0 = hang.y + (hang.x - root.x) * Math.sin(sway.value);
      const x3 = (stacked ? action.x + action.width - 6 : action.x + action.width / 2) + offset.x;
      const y3 = action.y + (stacked ? action.height * 0.5 : 4) + offset.y;
      // Under the words the stem keeps to their right, then turns in along the button.
      const far = scene.width < NARROW ? scene.width - 3 : x0;
      const x1 = stacked ? far : x0 + 16 * s;
      const y1 = y0 + (y3 - y0) * (stacked ? 0.75 : 0.4);
      const x2 = stacked ? far : x3 - 14 * s;
      const y2 = stacked ? y3 + 14 : y3 - (y3 - y0) * 0.35;
      for (let i = 0; i <= SAMPLES; i++) {
        const t = i / SAMPLES;
        const m = 1 - t;
        const px = m * m * m * x0 + 3 * m * m * t * x1 + 3 * m * t * t * x2 + t * t * t * x3;
        const py = m * m * m * y0 + 3 * m * m * t * y1 + 3 * m * t * t * y2 + t * t * t * y3;
        const tx = m * m * (x1 - x0) + 2 * m * t * (x2 - x1) + t * t * (x3 - x2);
        const ty = m * m * (y1 - y0) + 2 * m * t * (y2 - y1) + t * t * (y3 - y2);
        const d = Math.hypot(tx, ty) || 1;
        curve[i * 4] = px;
        curve[i * 4 + 1] = py;
        curve[i * 4 + 2] = -ty / d;
        curve[i * 4 + 3] = tx / d;
      }
      const thick = Math.max(2.6, 5 * s);
      for (let c = 0; c < 2; c++) {
        // A dark stalk, then a broken lighter stroke beside its middle.
        ctx.fillStyle = STEM_COLORS[c];
        ctx.beginPath();
        for (let i = c; i < SAMPLES; i += c + 1) {
          const a = i * 4;
          const b = a + 4;
          const w = (c ? thick * 0.45 : thick) * (i % 3 ? 1 : 0.82);
          ctx.moveTo(curve[a] + curve[a + 2] * w, curve[a + 1] + curve[a + 3] * w);
          ctx.lineTo(curve[b] + curve[b + 2] * w, curve[b + 1] + curve[b + 3] * w);
          ctx.lineTo(curve[b] - curve[b + 2] * w * (c ? 0 : 1), curve[b + 1] - curve[b + 3] * w * (c ? 0 : 1));
          ctx.lineTo(curve[a] - curve[a + 2] * w * (c ? 0 : 1), curve[a + 1] - curve[a + 3] * w * (c ? 0 : 1));
          ctx.closePath();
        }
        ctx.fill();
      }
    },
    press(px, py) {
      // Anywhere on the flowering part: not the words, not the button.
      const { copy } = scene;
      if (px > copy.x && px < copy.x + copy.width && py > copy.y && py < copy.y + copy.height) return false;
      held = true;
      startY = py;
      lastX = px;
      lastY = py;
      const give = mood === "waiting" ? 0.25 : 1;
      shiver.speed += 3.2 * give;
      sway.speed += 0.16 * give;
      if (give === 1) shed(3);
      return true;
    },
    drag(px, py) {
      if (!held) return;
      const give = mood === "waiting" ? 0.25 : 1;
      const dx = px - lastX;
      const dy = py - lastY;
      lastX = px;
      lastY = py;
      bend = Math.max(-0.05, Math.min(0.05, ((py - startY) / -(900 * s)) * 0.3)) * give;
      const travel = Math.hypot(dx, dy);
      shiver.speed = Math.max(-5, Math.min(5, shiver.speed + dx * 0.035 * give));
      shaken += travel * give;
      if (shaken > 70) {
        shaken = 0;
        shed(1 + (travel > 20 ? 1 : 0));
      }
    },
    release() {
      held = false;
      bend = 0;
    },
    action: () => offset,
  };
}

/** A blossoming branch to shake, with the button hanging from it. */
export const scene: GardenModule = { layout, act };
