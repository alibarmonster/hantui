/**
 * The `path` scene: a walk along a stream between tall flowers. On arrival the garden comes towards
 * the viewer for a few seconds, past plants that end up behind; moving the pointer looks left and right.
 */
import type { CrayonContext } from "@/lib/crayon";
import type { GardenPose } from "@/lib/garden/draw";
import { addBush, addPlant, addTuft, createGarden, type GardenColor, type GardenHead } from "@/lib/garden/flowers";
import type { GardenActor, GardenMood, GardenModule } from "@/lib/garden/motion";
import type { GardenPart, GardenRect, GardenScene } from "@/lib/garden/types";

const NARROW = 640;
const BACKGROUND = "#0f4a3c";
const WATER = "#bfe3e0";
/** Height of the prototype plants every other plant is a smaller or larger copy of. */
const TALL = 300;
const WALK = 4.5;
/** How far the walk is, in depths. Phones start closer, where the ground ends above the words. */
const reach = (width: number) => (width < NARROW ? 0.8 : 2.4);
/** Plants closer than this are behind us. */
const BEHIND = 0.5;
/** Height of the plants we walk past, next to the tallest ones. */
const PASSING = 0.8;

const approach = (value: number, target: number, rate: number, dt: number) => value + (target - value) * (1 - Math.exp(-rate * dt));
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

const KINDS: readonly [GardenHead, GardenColor, number][] = [
  ["pinwheel", "orange", 82],
  ["daisy", "violet", 76],
  ["spike", "sky", 96],
  ["sunburst", "sun", 80],
  ["star", "teal", 66],
  ["cup", "flame", 84],
  ["berries", "orange", 66],
  ["lily", "violet", 100],
];

/** The camera: where the horizon is, how far the ground drops, and where the ground ends. */
function view(width: number, height: number) {
  const narrow = width < NARROW;
  const floor = narrow ? height * 0.6 : height;
  const horizon = narrow ? height * 0.27 : height * 0.57;
  return { narrow, floor, horizon, drop: floor - horizon, center: width / 2, base: narrow ? height * 0.27 : height * 0.52 };
}

/** The stream's middle and half width at a depth, in pixels at depth 1. */
const stream = (z: number, width: number) => ({ middle: Math.sin(z * 1.15) * width * 0.07, half: width * (width < NARROW ? 0.17 : 0.11) });

function layout(width: number, height: number, seed: string | number): GardenScene {
  const garden = createGarden(seed);
  const { narrow, floor, horizon, drop, center, base } = view(width, height);
  const copy: GardenRect = narrow
    ? { x: 20, y: Math.round(height * 0.62), width: width - 40, height: Math.round(height * 0.36) }
    : { x: Math.round(center - 250), y: Math.round(height * 0.04), width: 500, height: Math.round(Math.min(height * 0.5, 440)) };

  // Eight pictures drawn once, then repeated down the path.
  const scratch = createGarden(`${seed}:kinds`);
  KINDS.forEach(([head, color, radius], i) => addPlant(scratch, `kind-${i}`, { x: 0, y: 0, height: TALL, head, radius, color, lean: (i % 3 - 1) * 30, leaves: 3, merge: true }));
  const kinds = scratch.scene("kinds", width, height, BACKGROUND, copy);
  const pieces = KINDS.map((_, i) => kinds.parts.filter((part) => part.group === `kind-${i}` || part.group === `kind-${i}-head`));
  // Low leaves for the banks, drawn once too.
  [0, 1].forEach((v) => addBush(scratch, `bush-${v}`, 0, 0, 100, v));
  [0, 1].forEach((v) => addTuft(scratch, `tuft-${v}`, 0, 0, 100, v));
  const low = scratch.scene("low", width, height, BACKGROUND, copy);
  for (const sprite of Object.values(low.sprites)) garden.sprite(sprite.id, [...sprite.pieces]);

  const random = garden.random.fork("rows");
  const ceiling = copy.y + copy.height;
  let count = 0;
  /** Stands a copy of one picture on the ground, `x` across the screen at a depth. */
  const stand = (kind: number, x: number, depth: number, height: number) => {
    const y = horizon + drop / depth - (narrow ? 4 : 6);
    const radius = KINDS[kind][2];
    let size = height / depth / TALL;
    const wide = radius * size;
    // Nothing grows into the words.
    if (!narrow && x + wide > copy.x && x - wide < copy.x + copy.width) size = Math.min(size, Math.max(0, (y - ceiling) / (TALL + radius * 1.2)));
    if (narrow) size = Math.min(size, (y - 8) / (TALL + radius));
    if (size < 0.03 || x < -width * 0.08 || x > width * 1.08) return;
    const id = garden.group(`plant-${count++}`, "plant", x, y, Math.round(depth * 100));
    for (const part of pieces[kind]) garden.place(part.sprite, id, "stem", x + part.x * size, y + part.y * size, part.rotation, part.scale * size);
  };
  const clump = (name: string, x: number, depth: number, wide: number) => {
    const y = horizon + drop / depth;
    const id = garden.group(`clump-${count++}`, "plant", x, y, Math.round(depth * 100));
    garden.place(name, id, "stem", x, y, 0, wide / depth / 100);
  };
  const rows = 9;
  // Far rows first, so near plants paint over them.
  for (let row = rows - 1; row >= 0; row--) {
    const z = 1.12 * 1.27 ** row;
    const { middle, half } = stream(z, width);
    for (const side of [-1, 1]) {
      // Across the screen from the middle of the water to this bank, then out to the edge.
      const bank = center + (middle + side * half) / z;
      const room = side < 0 ? bank : width - bank;
      const beside = row > 1 ? (narrow ? 2 : 3) : 1;
      for (let i = 0; i < beside; i++) {
        const depth = z * random.range(0.95, 1.05);
        const x = bank + side * room * ((i + random.range(0.12, 0.7)) / beside) + side * 8;
        const kind = (row * 3 + i * 5 + (side > 0 ? 2 : 0)) % KINDS.length;
        stand(kind, x, depth, base * random.range(0.55, 1.2));
      }
      clump(`${(row + (side > 0 ? 1 : 0)) % 2 ? "tuft" : "bush"}-${row % 2}`, bank + side * room * random.range(0.08, 0.6), z * 0.97, (narrow ? 70 : 170) * random.range(0.7, 1.2));
    }
  }
  // Tall flowers right beside us, framing the walk.
  const near: readonly [x: number, kind: number, height: number][] = narrow
    ? [[0.03, 3, 0.9], [0.95, 0, 1]]
    : [[0.17, 2, 0.95], [0.04, 0, 1.3], [0.83, 4, 0.9], [0.95, 3, 1.35]];
  near.forEach(([x, kind, tall]) => stand(kind, x * width, 1.03, base * tall));
  [0.02, 0.14, 0.27, 0.74, 0.87, 0.99].forEach((x, i) => clump(`${i % 2 ? "tuft" : "bush"}-${i % 2}`, x * width, 1.01, (narrow ? 62 : 150) * random.range(0.8, 1.15)));
  // Plants we only pass on the way in. They rest behind us, so at size 0 and measured at depth 1.
  if (!narrow) {
    for (let z = 0.7; z > BEHIND - reach(width); z -= 0.2) {
      for (const side of [-1, 1]) {
        const order = Math.round(z * 100);
        const x = side * width * random.range(0.44, 0.7);
        const flower = garden.group(`flower-${count++}`, "plant", center + x, horizon + drop, order);
        const kind = random.int(0, KINDS.length - 1);
        const size = (base * PASSING) / TALL;
        for (const part of pieces[kind]) garden.place(part.sprite, flower, "stem", center + x + part.x * size, horizon + drop + part.y * size, part.rotation, 0);
        const leaves = garden.group(`leaves-${count++}`, "plant", center + x * 0.6, horizon + drop, order);
        garden.place(`${random.chance(0.5) ? "tuft" : "bush"}-${side < 0 ? 0 : 1}`, leaves, "stem", center + x * 0.6, horizon + drop, 0, 0);
      }
    }
  }
  return garden.scene("path", width, Math.max(height, floor), BACKGROUND, copy);
}

function act(scene: GardenScene): GardenActor {
  const { narrow, horizon, drop, center, floor, base } = view(scene.width, scene.height);
  const passing = { flower: (base * PASSING) / TALL, leaves: PASSING * 2 };
  const pose: GardenPose = { x: 0, y: 0, rotation: 0, scale: 1 };
  let time = 0;
  let mood: GardenMood = "idle";
  let look = 0;
  let droop = 0;
  let bloom = 9;
  /** How far there is still to walk. */
  const remaining = () => reach(scene.width) * (1 - clamp01(time / WALK)) ** 3;

  return {
    step({ dt, pointer, mood: now }) {
      time += dt;
      if (now !== mood) {
        mood = now;
        if (now === "success") bloom = 0;
      }
      bloom += dt;
      const sag = mood === "error" ? 1 : 0;
      droop = approach(droop, sag, 3.5, dt);
      const aim = pointer && mood !== "waiting" ? (0.5 - pointer.x / scene.width) * scene.width * 0.16 : 0;
      look = approach(look, aim, 4, dt);
      return time < WALK || bloom < 1.2 || Math.abs(look - aim) > 0.3 || Math.abs(droop - sag) > 0.004;
    },
    pose(part: GardenPart) {
      const group = scene.groups[part.group];
      const z = group.order / 100;
      const now = z + remaining();
      const passed = part.scale === 0;
      if (passed && now < BEHIND) return null;
      const ratio = passed ? 1 / now : z / now;
      const size = !passed ? part.scale : part.group.startsWith("flower") ? passing.flower : passing.leaves;
      const x = center + (group.pivot.x - center) * ratio + look / now;
      const y = horizon + (group.pivot.y - horizon) * ratio;
      const side = group.pivot.x < center ? -1 : 1;
      const lean = droop * side * 0.24;
      const cos = Math.cos(lean);
      const sin = Math.sin(lean);
      const dx = (part.x - group.pivot.x) * ratio;
      const dy = (part.y - group.pivot.y) * ratio * (1 - droop * 0.08);
      const head = part.sprite.endsWith("head");
      pose.x = x + dx * cos - dy * sin;
      pose.y = y + dx * sin + dy * cos;
      pose.rotation = part.rotation + lean;
      pose.scale = size * ratio * (head && bloom < 1 ? 1 + Math.sin(Math.PI * bloom) * 0.2 : 1);
      return pose;
    },
    paint(ctx: CrayonContext) {
      const rem = remaining();
      const bank = (side: number, z: number): [number, number] => {
        const { middle, half } = stream(z, scene.width);
        const now = z + rem;
        const rough = Math.sin(z * 23) * half * 0.09;
        return [center + (middle + side * (half + rough)) / now + look / now, horizon + drop / now];
      };
      const depths: number[] = [];
      for (let z = Math.ceil((0.78 - rem) * 10) / 10; z < 16; z += z < 2 ? 0.1 : z * 0.07) depths.push(z);
      ctx.fillStyle = WATER;
      ctx.beginPath();
      // Past the bottom of the screen on a wide one, cut off at the soil on a phone.
      const cap = (y: number) => Math.min(y, narrow ? floor : scene.height + 40);
      const points = [...depths.map((z) => bank(-1, z)), ...depths.reverse().map((z) => bank(1, z))];
      ctx.moveTo(points[0][0], cap(points[0][1]));
      for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], cap(points[i][1]));
      ctx.closePath();
      ctx.fill();
    },
  };
}

/** A walk along a stream between tall flowers. */
export const scene: GardenModule = { layout, act };
