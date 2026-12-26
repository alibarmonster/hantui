/**
 * The `seed` scene: a giant dandelion bending over a small round world. Hold the stem or the head
 * and let go: it swings back, and a hard swing shakes seeds loose.
 */
import type { CrayonContext, CrayonPaint } from "@/lib/crayon";
import type { GardenPose } from "@/lib/garden/draw";
import { addHead, addPlant, createGarden, GARDEN_PAINT, type GardenColor, type GardenHead } from "@/lib/garden/flowers";
import type { GardenActor, GardenMood, GardenModule } from "@/lib/garden/motion";
import type { GardenPart, GardenPiece, GardenRect, GardenScene } from "@/lib/garden/types";
import { createRandom } from "@/lib/random";

const TAU = Math.PI * 2;
const NARROW = 640;
const BACKGROUND = "#8fcbe8";
const WORLD = "#1f7a4c";
const SEGMENTS = 9;
const FLUFF: CrayonPaint = { base: "#fbf9ff", strokes: ["#ffffff", "#e4ddfb", "#c9bff0"] };
const FLUFF_WARM: CrayonPaint = { base: "#fff3e0", strokes: ["#ffffff", "#ffd9a0", "#f4ad16"] };

const approach = (value: number, target: number, rate: number, dt: number) => value + (target - value) * (1 - Math.exp(-rate * dt));
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** The world, the dandelion's head and how the stem gets from one to the other. */
function measure(width: number, height: number) {
  const narrow = width < NARROW;
  const floor = narrow ? height * 0.6 : height + 20;
  const world = narrow
    ? { x: width * 0.54, y: floor + height * 0.05, r: height * 0.18 }
    : { x: width * 0.7, y: height * 1.14, r: Math.min(height * 0.46, width * 0.28) };
  const head = narrow
    ? { x: width * 0.42, y: height * 0.17, r: Math.min(width * 0.36, height * 0.15) }
    : { x: width * 0.66, y: height * 0.3, r: Math.min(height * 0.25, width * 0.16) };
  const lean = 0.34;
  const root = { x: world.x + world.r * Math.sin(lean), y: world.y - world.r * Math.cos(lean) };
  // The stem's resting angles: nearly upright at the root, bending over at the top.
  const angles = Array.from({ length: SEGMENTS }, (_, i) => 0.22 - ((i + 1) / SEGMENTS) ** 1.5 * 1.05);
  const rise = angles.reduce((sum, a) => sum + Math.cos(a), 0);
  const length = (root.y - head.y) / rise;
  const run = angles.reduce((sum, a) => sum + Math.sin(a) * length, 0);
  root.x = head.x - run;
  return { narrow, floor, world, head, root, angles, length };
}

function layout(width: number, height: number, seed: string | number): GardenScene {
  const garden = createGarden(seed);
  const at = measure(width, height);
  const { world, head, root, angles, length, floor } = at;
  const random = garden.random.fork("fluff");
  const copy: GardenRect = at.narrow
    ? { x: 20, y: Math.round(height * 0.62), width: width - 40, height: Math.round(height * 0.36) }
    : { x: Math.round(width * 0.06), y: Math.round(height * 0.13), width: Math.round(Math.min(470, width * 0.36)), height: Math.round(height * 0.47) };

  // Small flowers standing all round the rim of the world.
  const scratch = createGarden(`${seed}:kinds`);
  const kinds: readonly [GardenHead, GardenColor][] = [["daisy", "orange"], ["spike", "violet"], ["cup", "flame"], ["star", "teal"], ["pinwheel", "sun"]];
  kinds.forEach(([kind, color], i) => addPlant(scratch, `kind-${i}`, { x: 0, y: 0, height: 100, head: kind, radius: 34, color, leaves: 2, merge: true }));
  const small = scratch.scene("kinds", width, height, BACKGROUND, copy);
  for (const sprite of Object.values(small.sprites)) garden.sprite(sprite.id, [...sprite.pieces]);
  const size = clamp(world.r / 320, 0.4, 1.2);
  const rim = at.narrow ? 13 : 17;
  for (let i = 0; i < rim; i++) {
    const angle = -1.45 + (i / (rim - 1)) * 2.9 + random.range(-0.06, 0.06);
    const x = world.x + Math.sin(angle) * world.r * 0.97;
    const y = world.y - Math.cos(angle) * world.r * 0.97;
    if (y > floor - 6) continue;
    const s = size * random.range(0.62, 1.15);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const group = garden.group(`rim-${i}`, "plant", x, y);
    for (const part of small.parts.filter((p) => p.group === `kind-${i % 5}` || p.group === `kind-${i % 5}-head`)) {
      garden.place(part.sprite, group, "ground", x + (part.x * cos - part.y * sin) * s, y + (part.x * sin + part.y * cos) * s, part.rotation + angle, part.scale * s);
    }
  }
  // Blooms dotted over the ground of the world.
  const dots: readonly GardenColor[] = ["orange", "violet", "sun", "teal"];
  dots.forEach((color, i) => {
    addHead(scratch, `dot-${i}`, i % 2 ? "star" : "daisy", { x: 0, y: 0, radius: Math.round(30 * size), color });
  });
  const all = scratch.scene("dots", width, height, BACKGROUND, copy);
  const ground = garden.group("blooms", "ground", world.x, world.y);
  let placed = 0;
  for (let i = 0; i < 90 && placed < (at.narrow ? 18 : 30); i++) {
    const reach = Math.sqrt((i + 0.5) / 90) * world.r * 0.84;
    const x = world.x + Math.sin(i * 2.39996) * reach;
    const y = world.y - Math.cos(i * 2.39996) * reach;
    if (y > floor - 24 * size || x < -20 || x > width + 20) continue;
    const name = `dot-${placed % 4}`;
    garden.sprite(name, [...all.sprites[name].pieces]);
    garden.place(name, ground, "leaf", x, y, random.range(-1, 1), random.range(0.6, 1.1));
    placed++;
  }

  // The stem, as short overlapping lengths so it can bend.
  const thick = clamp(head.r * 0.14, 10, 30);
  for (let i = 0; i < 3; i++) {
    garden.sprite(`stem-${i}`, [
      { spec: { kind: "stem", points: [0, 6, 0, Math.round(-length - 6)], width: Math.round(thick * (1 - i * 0.2)), taper: 0.92, seed: `${seed}-stem-${i}`, paint: GARDEN_PAINT.orange }, x: 0, y: 0, rotation: 0 },
    ]);
  }
  const stem = garden.group("stem", "plant", root.x, root.y);
  let x = root.x;
  let y = root.y;
  angles.forEach((angle, i) => {
    garden.place(`stem-${Math.floor((i / SEGMENTS) * 3)}`, stem, "stem", x, y, angle);
    x += Math.sin(angle) * length;
    y -= Math.cos(angle) * length;
  });

  // Seeds: a hair of white with a little parachute, in a few shared pictures.
  for (let v = 0; v < 4; v++) {
    const reach = head.r * (v === 3 ? 0.8 : 1);
    const paint = v === 3 ? FLUFF_WARM : FLUFF;
    const pieces: GardenPiece[] = [
      { spec: { kind: "stem", points: [0, 0, 0, Math.round(-reach * 0.78)], width: Math.max(3, Math.round(reach * 0.022)), taper: 0.8, seed: `${seed}-hair-${v}`, paint }, x: 0, y: 0, rotation: 0 },
    ];
    for (let i = -2; i <= 2; i++) {
      pieces.push({
        spec: { kind: "petal", length: Math.round(reach * (0.3 - Math.abs(i) * 0.03)), width: Math.max(5, Math.round(reach * 0.05)), wax: 2, seed: `${seed}-tip-${v}-${i}`, paint: i === 0 && v === 1 ? GARDEN_PAINT.violet : paint },
        x: 0,
        y: Math.round(-reach * 0.74),
        rotation: i * 0.42,
      });
    }
    garden.sprite(`seed-${v}`, pieces);
  }
  const fluff = garden.group("fluff", "bloom", x, y, 0, stem);
  const count = at.narrow ? 54 : 72;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * TAU * 3 + random.range(-0.12, 0.12);
    const layer = Math.floor((i / count) * 3);
    garden.place(`seed-${random.chance(0.14) ? 3 : i % 3}`, fluff, "bloom", x, y, angle, random.range(0.82, 1.08) * (1 - layer * 0.14));
  }
  addHead(garden, "eye", "daisy", { x, y, radius: head.r * 0.2, color: "flame", layer: "front", parent: fluff });

  return garden.scene("seed", width, height, BACKGROUND, copy);
}

interface Loose {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
}

function act(scene: GardenScene, seed: string | number): GardenActor {
  const at = measure(scene.width, scene.height);
  const { world, root, angles, length, floor } = at;
  const random = createRandom(`${seed}:wind`);
  const rough = createRandom(`${seed}:rim`);
  const rim = Array.from({ length: 120 }, (_, i) => {
    const angle = (i / 120) * TAU;
    const reach = world.r * (1 + rough.range(-0.012, 0.016));
    return [world.x + Math.cos(angle) * reach, Math.min(floor, world.y + Math.sin(angle) * reach)] as const;
  });
  const stem = scene.parts.filter((part) => part.group === "stem");
  const seeds = scene.parts.filter((part) => part.group === "fluff");
  const index = new Map([...stem, ...seeds].map((part, i) => [part.id, part.group === "stem" ? i : i - stem.length]));
  const loose: (Loose | null)[] = seeds.map(() => null);
  const joints = angles.map(() => ({ x: 0, y: 0, angle: 0 }));
  const tip = { x: 0, y: 0 };
  const rest = { x: 0, y: 0 };
  const pose: GardenPose = { x: 0, y: 0, rotation: 0, scale: 1 };
  let theta = 0;
  let speed = 0;
  let held: number | null = null;
  /** Angle between the pointer and the stem when it was caught. */
  let grab = 0;
  let mood: GardenMood = "idle";
  let droop = 0;
  let bloom = 9;
  let time = 0;

  const bend = () => {
    let x = root.x;
    let y = root.y;
    angles.forEach((angle, i) => {
      const t = (i + 1) / SEGMENTS;
      const a = angle + theta * t ** 0.8 - droop * t ** 2 * 0.55;
      joints[i].x = x;
      joints[i].y = y;
      joints[i].angle = a;
      x += Math.sin(a) * length;
      y -= Math.cos(a) * length;
    });
    tip.x = x;
    tip.y = y;
  };
  bend();
  Object.assign(rest, tip);
  const aim = (x: number, y: number) => Math.atan2(x - root.x, root.y - y);
  const release = () => {
    if (held === null) return;
    held = null;
    // The further it was pulled, the more it sheds.
    const count = Math.min(16, Math.floor(Math.abs(theta) * 34));
    for (let n = 0; n < count; n++) {
      const i = random.int(0, seeds.length - 1);
      const angle = seeds[i].rotation;
      loose[i] ??= { x: tip.x, y: tip.y, vx: Math.sin(angle) * 90 - theta * 260 + random.range(-30, 30), vy: -Math.cos(angle) * 90 - random.range(10, 70), age: 0 };
    }
  };

  return {
    step({ dt, mood: now }) {
      time += dt;
      if (now !== mood) {
        mood = now;
        if (now === "success") bloom = 0;
      }
      bloom += dt;
      const sag = mood === "error" ? 1 : 0;
      droop = approach(droop, sag, 3, dt);
      // A breath of wind on arrival, then still.
      if (time < 0.1 && mood === "idle") speed += dt * 3.4;
      if (held === null) {
        speed += (-theta * 26 - speed * (mood === "waiting" ? 7 : 1.5)) * dt;
        theta += speed * dt;
      } else {
        const next = approach(theta, held, 18, dt);
        speed = dt ? (next - theta) / dt : 0;
        theta = next;
      }
      bend();
      let moving = held !== null || Math.abs(theta) + Math.abs(speed) > 0.004 || bloom < 1.3 || Math.abs(droop - sag) > 0.004;
      for (let i = 0; i < loose.length; i++) {
        const s = loose[i];
        if (!s) continue;
        moving = true;
        s.age += dt;
        s.vx = approach(s.vx, 46, 0.9, dt);
        s.vy = approach(s.vy, 34, 1.2, dt);
        s.x += (s.vx + Math.sin(s.age * 3 + i) * 18) * dt;
        s.y += s.vy * dt;
        if (s.age > 5) loose[i] = null;
      }
      return moving;
    },
    pose(part: GardenPart) {
      pose.x = part.x;
      pose.y = part.y;
      pose.rotation = part.rotation;
      pose.scale = part.scale;
      if (part.group === "stem") {
        const joint = joints[index.get(part.id)!];
        pose.x = joint.x;
        pose.y = joint.y;
        pose.rotation = joint.angle;
        return pose;
      }
      const turn = (tip.x - rest.x) / (at.head.r * 3);
      if (part.group === "fluff") {
        const i = index.get(part.id)!;
        const s = loose[i];
        if (s) {
          // Drifting off, and after a while a new one pushes out at home.
          if (s.age < 3.6) {
            pose.x = s.x;
            pose.y = s.y;
            pose.rotation = part.rotation + Math.sin(s.age * 2 + i) * 0.4;
            pose.scale = part.scale * clamp((3.6 - s.age) / 1.2, 0, 1) * 0.8;
            return pose;
          }
          pose.scale *= (s.age - 3.6) / 1.4;
        }
        const pulse = bloom < 1.2 ? Math.sin((Math.PI * bloom) / 1.2) * 0.2 : 0;
        const sway = Math.sin(part.rotation);
        pose.x = tip.x;
        pose.y = tip.y;
        // Wilting folds the parachutes downwards.
        pose.rotation = part.rotation + turn + sway * droop * 0.55;
        pose.scale *= 1 + pulse - droop * 0.16;
        return pose;
      }
      if (part.group === "eye") {
        pose.x = tip.x;
        pose.y = tip.y;
        pose.rotation += turn;
      }
      return pose;
    },
    paint(ctx: CrayonContext) {
      ctx.fillStyle = WORLD;
      ctx.beginPath();
      ctx.moveTo(rim[0][0], rim[0][1]);
      for (let i = 1; i < rim.length; i++) ctx.lineTo(rim[i][0], rim[i][1]);
      ctx.closePath();
      ctx.fill();
      // A thin river winding over the little world.
      ctx.fillStyle = "#c4e8e6";
      ctx.beginPath();
      const course = (t: number, side: number) => {
        const x = world.x - world.r * 0.5 + t * world.r * 0.34 + Math.sin(t * 7) * world.r * 0.07 + side * world.r * (0.015 + t * 0.05);
        const y = Math.min(floor, world.y - world.r * 0.86 + t * world.r * 0.9);
        return [x, y] as const;
      };
      ctx.moveTo(...course(0, -1));
      for (let i = 1; i <= 20; i++) ctx.lineTo(...course(i / 20, -1));
      for (let i = 20; i >= 0; i--) ctx.lineTo(...course(i / 20, 1));
      ctx.closePath();
      ctx.fill();
    },
    press(x, y) {
      const near = Math.hypot(x - tip.x, y - tip.y) < at.head.r * 1.15 || joints.some((joint) => Math.hypot(x - joint.x, y - joint.y) < Math.max(28, length * 0.6));
      if (!near) return false;
      held = theta;
      grab = aim(x, y) - theta;
      return true;
    },
    drag(x, y) {
      if (held !== null) held = clamp(aim(x, y) - grab, -0.62, 0.62);
    },
    release,
  };
}

/** A giant dandelion over a small round world. */
export const scene: GardenModule = { layout, act };
