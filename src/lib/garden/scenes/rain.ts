/**
 * The `rain` scene in motion: a shower falls, one bud comes up, then the whole bed grows. Every
 * press waters that spot, and the plants near it spring up.
 */
import type { GardenPose } from "@/lib/garden/draw";
import type { GardenActor, GardenMood, GardenModule } from "@/lib/garden/motion";
import { layoutRain } from "@/lib/garden/rain";
import type { GardenPart, GardenScene } from "@/lib/garden/types";
import { createRandom } from "@/lib/random";

const POOL = 3;
const SHOWER = 5.5;

const approach = (value: number, target: number, rate: number, dt: number) => value + (target - value) * (1 - Math.exp(-rate * dt));
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
/** Ease out with a small overshoot, for things that push out of the ground. */
const sprout = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;

function layout(width: number, height: number, seed: string | number): GardenScene {
  const scene = layoutRain(width, height, seed);
  // Water for the presses, waiting out of sight.
  for (let i = 0; i < POOL * 2; i++) {
    const id = `pool-${i}`;
    scene.groups[id] = { id, kind: "drop", pivot: { x: 0, y: 0 }, order: 0 };
    scene.parts.push({ id, sprite: i < POOL ? `drop-${i % 3}` : "bead", group: id, layer: "rain", x: 0, y: 0, rotation: 0, scale: 0 });
  }
  return scene;
}

interface Water {
  x: number;
  y: number;
  vx: number;
  vy: number;
  floor: number;
  life: number;
}

function act(scene: GardenScene, seed: string | number): GardenActor {
  const random = createRandom(`${seed}:water`);
  const pose: GardenPose = { x: 0, y: 0, rotation: 0, scale: 1 };
  const plants = Object.values(scene.groups).filter((group) => group.kind === "plant");
  const spring = new Map(plants.map((group) => [group.id, { lean: 0, speed: 0, boost: 0, lift: 0 }]));
  const water: Water[] = Array.from({ length: POOL * 2 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, floor: 0, life: 0 }));
  const delay = new Map(
    plants.map((group) => [group.id, group.id.startsWith("tuft") || group.id.startsWith("bush") ? 1.5 : 0.7 + (group.order ? 0.9 + group.order * 0.13 : 0)]),
  );
  const dropSpan = scene.height * 0.56;
  let time = 0;
  let mood: GardenMood = "idle";
  let bloom = 9;
  let droop = 0;
  let next = 0;
  let pointerX: number | null = null;

  return {
    step({ dt, pointer, mood: now }) {
      time += dt;
      if (now !== mood) {
        mood = now;
        if (now === "success") bloom = 0;
      }
      bloom += dt;
      const sag = mood === "error" ? 1 : 0;
      droop = approach(droop, sag, 4, dt);
      let moving = time < SHOWER + 1.5 || bloom < 1.2 || Math.abs(droop - sag) > 0.004;
      // A passing pointer brushes the plants aside.
      const brush = pointer && pointerX !== null ? pointer.x - pointerX : 0;
      pointerX = pointer?.x ?? null;
      for (const group of plants) {
        const s = spring.get(group.id)!;
        if (pointer && brush && mood !== "waiting" && Math.abs(pointer.x - group.pivot.x) < 70 && pointer.y > scene.height * 0.3) {
          s.speed += Math.max(-0.5, Math.min(0.5, brush * 0.006));
        }
        s.speed += (-s.lean * 40 - s.speed * 5) * dt;
        s.lean += s.speed * dt;
        s.lift += (-(s.boost * 60) - s.lift * 7) * dt;
        s.boost += s.lift * dt;
        if (Math.abs(s.lean) + Math.abs(s.speed) + Math.abs(s.boost) + Math.abs(s.lift) > 0.004) moving = true;
      }
      for (let i = 0; i < water.length; i++) {
        const w = water[i];
        if (w.life <= 0) continue;
        moving = true;
        w.vy += 1300 * dt;
        w.x += w.vx * dt;
        w.y += w.vy * dt;
        w.life -= dt;
        if (i < POOL && w.y >= w.floor) {
          w.life = 0;
          const bead = water[i + POOL];
          Object.assign(bead, { x: w.x, y: w.floor, vx: random.range(-110, 110), vy: random.range(-320, -180), floor: w.floor, life: 0.42 });
        }
      }
      return moving;
    },
    pose(part: GardenPart) {
      const group = scene.groups[part.group];
      pose.x = part.x;
      pose.y = part.y;
      pose.rotation = part.rotation;
      pose.scale = part.scale;
      if (part.group.startsWith("pool-")) {
        const i = Number(part.group.slice(5));
        const w = water[i];
        if (w.life <= 0) return null;
        pose.x = w.x;
        pose.y = w.y;
        pose.scale = i < POOL ? 0.8 : 0.9;
        pose.rotation = i < POOL ? 0 : Math.atan2(w.vx, -w.vy);
        return pose;
      }
      if (group.kind === "drop") {
        const fade = 1 - clamp01(time - SHOWER);
        if (fade <= 0) return null;
        const top = -30;
        pose.y = top + ((((part.y - top + time * (150 + (group.order % 3) * 40)) % dropSpan) + dropSpan) % dropSpan);
        pose.scale = part.scale * fade * clamp01((pose.y - top) / 60);
        return pose;
      }
      if (group.kind === "splash") {
        const t = (time - 0.4 - (part.group === "splash-cup" ? 1.6 : 0)) / 0.9;
        if (t <= 0 || t >= 1) return null;
        pose.x = group.pivot.x + (part.x - group.pivot.x) * (0.4 + t);
        pose.y = group.pivot.y + (part.y - group.pivot.y) * (0.4 + t) + t * t * 24;
        pose.scale = part.scale * Math.sin(Math.PI * t);
        return pose;
      }
      if (group.kind === "ground") return pose;
      const plant = group.kind === "bloom" && group.parent ? scene.groups[group.parent] : group;
      const s = spring.get(plant.id);
      if (!s) return pose;
      const grown = clamp01((time - delay.get(plant.id)!) / 0.8);
      if (grown <= 0) return null;
      const size = sprout(grown) * (1 + s.boost);
      let x = part.x;
      let y = part.y;
      let turn = 0;
      if (group.kind === "bloom") {
        const away = group.pivot.x < plant.pivot.x ? -1 : 1;
        const pulse = bloom < 1 ? Math.sin(Math.PI * bloom) * 0.16 : 0;
        const open = 1 + pulse - droop * 0.08;
        turn = away * droop * 0.45;
        const cos = Math.cos(turn);
        const sin = Math.sin(turn);
        const dx = (part.x - group.pivot.x) * open;
        const dy = (part.y - group.pivot.y) * open;
        x = group.pivot.x + dx * cos - dy * sin;
        y = group.pivot.y + dx * sin + dy * cos + droop * (plant.pivot.y - group.pivot.y) * 0.08;
        pose.scale *= open;
      }
      const cos = Math.cos(s.lean);
      const sin = Math.sin(s.lean);
      const dx = (x - plant.pivot.x) * size;
      const dy = (y - plant.pivot.y) * size;
      pose.x = plant.pivot.x + dx * cos - dy * sin;
      pose.y = plant.pivot.y + dx * sin + dy * cos;
      pose.rotation += turn + s.lean;
      pose.scale *= size;
      return pose;
    },
    press(x, y) {
      for (let i = 0; i < 3; i++) {
        const w = water[next];
        next = (next + 1) % POOL;
        Object.assign(w, { x: x + (i - 1) * 16 + random.range(-6, 6), y: y - 150 - random.range(0, 60), vx: 0, vy: 120, floor: y + random.range(-4, 8), life: 1.4 });
      }
      for (const group of plants) {
        const reach = Math.abs(group.pivot.x - x);
        if (reach < 110) spring.get(group.id)!.lift += (1 - reach / 110) * 0.9;
      }
      return false;
    },
  };
}

/** A bed of flowers that grows under falling water. */
export const scene: GardenModule = { layout, act };
