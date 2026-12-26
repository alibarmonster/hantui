/**
 * The `welcome` scene: one flower large enough to fill the screen, closed in a swirl. Its petals
 * unwind around a flat heart where the words and button sit, and lean away from the pointer. The
 * petals never cross the heart, so the words stay readable the whole way.
 */
import type { CrayonContext, CrayonSpec } from "@/lib/crayon";
import type { GardenPose } from "@/lib/garden/draw";
import { addHead, createGarden, GARDEN_PAINT, type GardenColor } from "@/lib/garden/flowers";
import type { GardenActor, GardenMood, GardenModule } from "@/lib/garden/motion";
import type { GardenPart, GardenRect, GardenScene } from "@/lib/garden/types";
import { createRandom } from "@/lib/random";

const TAU = Math.PI * 2;
const NARROW = 640;
const BACKGROUND = "#f4eee0";
const HEART = "#f9c440";

const approach = (value: number, target: number, rate: number, dt: number) => value + (target - value) * (1 - Math.exp(-rate * dt));
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Where the flower sits and how big its flat heart is. */
function measure(width: number, height: number) {
  if (width < NARROW) {
    const floor = height * 0.6;
    const radius = Math.min(width * 0.19, floor * 0.18);
    return { narrow: true, x: width / 2, y: floor * 0.5, radius, reach: Math.min(width * 0.52, floor * 0.5 - radius * 0.7) };
  }
  const radius = Math.max(190, Math.min(300, height * 0.33, width * 0.24));
  return { narrow: false, x: width / 2, y: height / 2, radius, reach: Math.min(640, Math.hypot(width, height) / 2 - radius * 0.6) };
}

function layout(width: number, height: number, seed: string | number): GardenScene {
  const garden = createGarden(seed);
  const at = measure(width, height);
  const random = garden.random.fork("rings");
  const copy: GardenRect = at.narrow
    ? { x: 20, y: Math.round(height * 0.62), width: width - 40, height: Math.round(height * 0.36) }
    : { x: Math.round(width / 2 - 200), y: Math.round(height / 2 - 160), width: 400, height: 320 };
  const rings: { name: string; count: number; from: number; length: number; wide: number; colors: GardenColor[]; shape: "pointed" | "round"; turn: number }[] = [
    { name: "outer", count: 13, from: 0.96, length: at.reach, wide: 0.44, colors: ["violet", "teal", "flame"], shape: "pointed", turn: 0 },
    { name: "middle", count: 12, from: 0.94, length: at.reach * 0.66, wide: 0.42, colors: ["orange", "navy", "orange", "flame"], shape: "pointed", turn: 0.26 },
    { name: "inner", count: 24, from: 0.95, length: at.radius * 0.44, wide: 0.5, colors: ["violet", "orange", "teal"], shape: "round", turn: 0.1 },
    { name: "dabs", count: 38, from: 0.93, length: at.radius * 0.13, wide: 0.7, colors: ["navy", "flame", "violet"], shape: "round", turn: 0.03 },
  ];
  const group = garden.group("flower", "bloom", at.x, at.y);
  for (const ring of rings) {
    ring.colors.forEach((color, i) => {
      const spec: CrayonSpec = {
        kind: "petal",
        shape: ring.shape,
        length: Math.round(ring.length),
        width: Math.round(ring.length * ring.wide),
        seed: `${seed}-${ring.name}-${i}`,
        paint: GARDEN_PAINT[color],
      };
      garden.sprite(`${ring.name}-${i}`, [{ spec, x: 0, y: 0, rotation: 0 }]);
    });
    for (let i = 0; i < ring.count; i++) {
      const angle = ring.turn + (i / ring.count) * TAU + random.range(-0.09, 0.09);
      const from = at.radius * ring.from;
      garden.place(`${ring.name}-${i % ring.colors.length}`, group, ring.name === "dabs" ? "front" : ring.name === "inner" ? "bloom" : ring.name === "middle" ? "leaf" : "stem", at.x + Math.sin(angle) * from, at.y - Math.cos(angle) * from, angle, random.range(0.86, 1.06));
    }
  }
  // On a phone the words are below, so the heart can be drawn in wax.
  if (at.narrow) addHead(garden, "heart", "daisy", { x: at.x, y: at.y, radius: at.radius * 1.05, color: "sun", layer: "front" });
  return garden.scene("welcome", width, height, BACKGROUND, copy);
}

function act(scene: GardenScene, seed: string | number): GardenActor {
  const at = measure(scene.width, scene.height);
  const random = createRandom(`${seed}:heart`);
  // A round heart with the edge of a hand-colored one.
  const edge = Array.from({ length: 140 }, (_, i) => {
    const angle = (i / 140) * TAU;
    const reach = at.radius * (1 + random.range(-0.018, 0.022));
    return [at.x + Math.cos(angle) * reach, at.y + Math.sin(angle) * reach] as const;
  });
  const pose: GardenPose = { x: 0, y: 0, rotation: 0, scale: 1 };
  const lean = new Map<string, number>(scene.parts.map((part) => [part.id, 0]));
  const petals = scene.parts.filter((part) => part.group === "flower");
  let time = 0;
  let mood: GardenMood = "idle";
  let bloom = 9;
  let droop = 0;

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
      let moving = time < 2.4 || bloom < 1.2 || Math.abs(droop - sag) > 0.004;
      const distance = pointer ? Math.hypot(pointer.x - at.x, pointer.y - at.y) : 0;
      const toward = pointer ? Math.atan2(pointer.x - at.x, at.y - pointer.y) : 0;
      const strength = !pointer || mood === "waiting" ? 0 : clamp01(distance / at.radius);
      for (const part of petals) {
        const apart = wrap(part.rotation - toward);
        const target = strength * Math.sign(apart) * Math.exp(-(apart * apart) / 0.5) * 0.16;
        const value = approach(lean.get(part.id)!, target, 7, dt);
        lean.set(part.id, value);
        if (Math.abs(value - target) > 0.002) moving = true;
      }
      return moving;
    },
    pose(part: GardenPart) {
      pose.x = part.x;
      pose.y = part.y;
      pose.rotation = part.rotation;
      pose.scale = part.scale;
      if (part.group !== "flower") {
        pose.scale *= 0.6 + 0.4 * easeOut(clamp01((time - 0.4) / 1.2));
        return pose;
      }
      const delay = part.layer === "front" ? 0.55 : part.layer === "bloom" ? 0.45 : part.layer === "leaf" ? 0.3 : 0.15;
      const open = easeOut(clamp01((time - delay) / 1.7));
      const pulse = bloom < 1 ? Math.sin(Math.PI * bloom) * 0.11 : 0;
      const from = Math.hypot(part.x - at.x, part.y - at.y);
      // Wilting turns every petal towards the floor and draws it in.
      const sag = droop * Math.sin(part.rotation) * 0.34;
      const turn = (1 - open) * 1.25 + lean.get(part.id)! + sag;
      const around = part.rotation + (1 - open) * 0.7;
      pose.x = at.x + Math.sin(around) * from * (1 + pulse * 0.4);
      pose.y = at.y - Math.cos(around) * from * (1 + pulse * 0.4) + droop * 16;
      pose.rotation = part.rotation + (1 - open) * 0.7 + turn;
      pose.scale *= (0.62 + 0.38 * open) * (1 + pulse - droop * 0.12);
      return pose;
    },
    paint(ctx: CrayonContext) {
      if (at.narrow) return;
      ctx.fillStyle = HEART;
      ctx.beginPath();
      ctx.moveTo(edge[0][0], edge[0][1]);
      for (let i = 1; i < edge.length; i++) ctx.lineTo(edge[i][0], edge[i][1]);
      ctx.closePath();
      ctx.fill();
    },
  };
}

/** One huge flower that opens around the sign-in. */
export const scene: GardenModule = { layout, act };
