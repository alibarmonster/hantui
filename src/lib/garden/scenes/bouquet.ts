/**
 * The `bouquet` scene: a wrapped bunch with a bow, and a ribbon that runs from the bow to the tag,
 * which is the button. Dragging turns the bunch: every head has a depth, so near and far flowers
 * slide past each other. Dark ground: put light text on it.
 *
 * The component must call `actor.paint` before the parts, the still picture included, or the ribbon
 * is missing.
 */
import type { CrayonContext, CrayonPaint, CrayonSpec } from "@/lib/crayon";
import type { GardenPose } from "@/lib/garden/draw";
import { addHead, createGarden, GARDEN_PAINT, type Garden, type GardenColor, type GardenHead } from "@/lib/garden/flowers";
import type { GardenActionOffset, GardenActor, GardenInput, GardenModule, GardenMood } from "@/lib/garden/motion";
import type { GardenPart, GardenPiece, GardenRect, GardenScene } from "@/lib/garden/types";
import { createRandom } from "@/lib/random";

const NARROW = 640;
const BACKGROUND = "#6f2431";
const MAX_YAW = 0.75;
const RIBBON = ["#ee6418", "#fb8a12", "#ffad2b", "#c8341c"] as const;
const PAPER: CrayonPaint = { base: "#eee9dc", strokes: ["#fffdf6", "#dcd7ea", "#cfdff0", "#f4e8cf"] };
const WRAP: CrayonPaint = { base: "#b9cdee", strokes: ["#d3e1f7", "#96b2e2", "#eef3fc", "#aea2ee"] };
const STRIPE: CrayonPaint = { base: "#4f6fbc", strokes: ["#6d8ed4", "#3b539c", "#6c5cbe"] };
const SATIN: CrayonPaint = { base: "#ee6418", strokes: ["#fb8a12", "#ffad2b", "#d94316"] };

const round = (value: number) => Math.round(value * 100) / 100;

/** x and y from the neck of the bunch, depth towards the viewer, radius; all in design units. */
type Bloom = [x: number, y: number, z: number, radius: number, head: GardenHead, color: GardenColor, tilt: number, open?: boolean];

/** Back to front. */
const BLOOMS: readonly Bloom[] = [
  [-170, -610, -170, 112, "lily", "violet", -0.5],
  [40, -660, -180, 118, "daisy", "teal", 0.1],
  [215, -590, -160, 116, "pinwheel", "flame", 0.5],
  [-70, -675, -140, 100, "spike", "violet", -0.15],
  [130, -690, -130, 96, "spike", "teal", 0.2],
  [-270, -500, -100, 112, "sunburst", "flame", -0.6],
  [300, -485, -90, 110, "daisy", "violet", 0.6],
  [-120, -560, -30, 128, "sunburst", "orange", -0.2, true],
  [105, -555, -10, 122, "daisy", "sun", 0.15],
  [250, -420, 20, 116, "sunburst", "orange", 0.45, true],
  [-255, -395, 30, 108, "daisy", "violet", -0.5],
  [10, -485, 70, 134, "lily", "violet", 0],
  [-155, -450, 90, 100, "star", "teal", -0.3],
  [175, -480, 90, 90, "cup", "orange", 0.3],
  [-45, -370, 130, 128, "sunburst", "orange", -0.1, true],
  [140, -355, 140, 96, "daisy", "flame", 0.2],
  [-190, -320, 120, 76, "berries", "flame", -0.7],
  [265, -320, 100, 74, "berries", "flame", 0.8],
  [65, -290, 165, 76, "daisy", "sun", 0.1],
  [-95, -270, 160, 80, "star", "violet", -0.2],
  [30, -590, 40, 76, "bud", "violet", 0.05],
  [-225, -560, -40, 80, "bud", "navy", -0.55],
];

interface Geometry {
  narrow: boolean;
  cx: number;
  neck: number;
  s: number;
  action: GardenRect;
}

const layouts = new WeakMap<GardenScene, Geometry>();

const piece = (spec: CrayonSpec, x = 0, y = 0, rotation = 0): GardenPiece => ({ spec, x: round(x), y: round(y), rotation: round(rotation) });

const leafPiece = (seed: string, length: number, width: number, paint: CrayonPaint, turn: number, bend = 0, x = 0, y = 0) =>
  piece({ kind: "leaf", length: round(length), width: round(width), bend, seed, paint, vein: "#8fcf8a" }, x, y, turn);

const line = (seed: string, points: number[], width: number, paint: CrayonPaint, kind: "stem" | "ribbon" = "stem") => {
  const rounded = points.map(Math.round);
  const spec: CrayonSpec =
    kind === "stem" ? { kind, points: rounded, width: round(width), taper: 0.85, seed, paint } : { kind, points: rounded, width: round(width), seed, paint };
  return piece(spec, rounded[0], rounded[1]);
};

/** The paper cone: a flared sheet with wavy stripes and two folds. */
function cone(s: number): GardenPiece[] {
  const length = 400 * s;
  const width = 520 * s;
  const half = (u: number) => (width / 2) * (0.1 + 0.9 * (Math.min(u, 0.76) / 0.76) ** 0.9);
  const pieces = [piece({ kind: "petal", shape: "fan", length: round(length), width: round(width), seed: "cone", paint: WRAP }, 0, 30 * s)];
  [0.14, 0.26, 0.39, 0.52, 0.66].forEach((u, i) => {
    const w = half(u) * 0.88;
    const y = -u * length + 30 * s;
    const dip = (14 + u * 30) * s;
    pieces.push(line(`stripe-${i}`, [-w, y - dip * 0.6, -w * 0.45, y + dip * 0.4, w * 0.15, y + dip * 0.2, w * 0.6, y - dip * 0.1, w, y - dip], (13 + u * 12) * s, STRIPE));
  });
  // The front fold crossing over.
  pieces.push(line("fold-a", [-half(0.72) * 0.9, -0.72 * length, -90 * s, -130 * s, 6 * s, 14 * s], 11 * s, PAPER));
  pieces.push(line("fold-b", [half(0.7) * 0.8, -0.68 * length, 70 * s, -120 * s, -2 * s, 14 * s], 8 * s, STRIPE));
  return pieces;
}

/** The knot with two loops and two tails, pivot at the knot. */
function bow(s: number): GardenPiece[] {
  const loop = (seed: string, side: number) =>
    line(seed, [0, 0, side * 55 * s, -52 * s, side * 118 * s, -44 * s, side * 120 * s, 6 * s, side * 70 * s, 28 * s, 0, 4 * s], 25 * s, SATIN, "ribbon");
  return [
    line("tail-a", [-6 * s, 4 * s, -34 * s, 56 * s, -22 * s, 104 * s, -62 * s, 158 * s], 24 * s, SATIN, "ribbon"),
    line("tail-b", [8 * s, 4 * s, 46 * s, 50 * s, 40 * s, 112 * s, 82 * s, 140 * s], 22 * s, SATIN, "ribbon"),
    loop("loop-a", -1),
    loop("loop-b", 1),
    piece({ kind: "petal", shape: "round", length: round(52 * s), width: round(46 * s), seed: "knot", paint: GARDEN_PAINT.flame }, 0, 26 * s),
  ];
}

function layout(width: number, height: number, seed: string | number, action?: GardenRect): GardenScene {
  const narrow = width < NARROW;
  const copy: GardenRect = narrow
    ? { x: 20, y: Math.round(height * 0.638), width: width - 40, height: Math.round(height * 0.345) }
    : { x: Math.round(width * 0.06), y: Math.round(height * 0.24), width: Math.round(Math.min(470, width * 0.36)), height: Math.round(height * 0.62) };
  const left = narrow ? 0 : copy.x + copy.width + 10;
  const regionW = width - left;
  const regionH = narrow ? copy.y - 8 : height;
  const s = Math.min(regionW / (narrow ? 760 : 940), regionH / (narrow ? 965 : 1000));
  const cx = left + regionW * (narrow ? 0.5 : 0.56);
  const neck = narrow ? regionH - 176 * s : Math.min(height - 185 * s, height * 0.5 + 290 * s);
  const tag = action ?? { x: copy.x, y: copy.y + copy.height * (narrow ? 0.55 : 0.6), width: narrow ? copy.width : 230, height: 48 };

  const garden: Garden = createGarden(seed);
  const random = garden.random.fork("bouquet");
  const at = (name: string, layer: GardenPart["layer"], x: number, y: number, pieces: GardenPiece[], z: number, rotation = 0, scale = 1) => {
    const group = garden.group(name, name.startsWith("bow") ? "ground" : "plant", x, y, Math.round(z));
    garden.place(garden.sprite(name, pieces), group, layer, x, y, rotation, scale);
  };

  // White paper points standing behind the flowers.
  const sheets: [number, number, number, number][] = [
    [-1.12, 468, 190, -16],
    [-0.62, 690, 230, -10],
    [0.66, 700, 240, 12],
    [1.14, 540, 200, 30],
    [0.05, 650, 260, 0],
  ];
  sheets.forEach(([turn, length, wide, dx], i) => {
    at(`sheet-${i}`, "back", cx + dx * s, neck - 90 * s, [piece({ kind: "petal", length: round(length * s), width: round(wide * s), bend: round(turn * 0.07), seed: `sheet-${i}`, paint: PAPER })], -40, turn);
  });

  // Foliage fanning out between the paper and the flowers.
  const greens = [GARDEN_PAINT.deep, GARDEN_PAINT.leaf, GARDEN_PAINT.teal, GARDEN_PAINT.lime];
  for (let i = 0; i < 4; i++) {
    garden.sprite(`green-${i}`, [leafPiece(`green-${i}`, 210 * s, 96 * s, greens[i], 0, i % 2 ? 0.1 : -0.1)]);
  }
  for (let i = 0; i < 18; i++) {
    const turn = (i / 17 - 0.5) * 3.1 + random.range(-0.1, 0.1);
    const reach = random.range(230, 330);
    const x = cx + Math.sin(turn) * reach * s;
    const y = neck - (250 + Math.cos(turn) * reach) * s;
    const group = garden.group(`leaf-${i}`, "plant", x, y, -100);
    garden.place(`green-${i % 4}`, group, "leaf", x, y, turn, random.range(0.75, 1.15));
  }

  // The stems below the bow.
  const stems = [-58, -34, -12, 12, 36, 60].map((x, i) =>
    line(`stem-${i}`, [x * 0.25 * s, -10 * s, x * 0.7 * s, 80 * s, x * 1.25 * s, (150 + (i % 3) * 12) * s], 15 * s, greens[i % 3]),
  );
  at("stems", "stem", cx, neck, stems, 0);
  at("cone", "stem", cx, neck, cone(s), 0);

  BLOOMS.forEach(([x, y, z, radius, head, color, tilt, open], i) => {
    addHead(garden, `bloom-${i}`, head, { x: cx + x * s, y: neck + y * s, radius: radius * s, color, tilt, open: open && !narrow, order: z });
  });

  // Paper lips folded over the lowest flowers.
  for (const side of [-1, 1]) {
    at(`lip-${side}`, "front", cx + side * 34 * s, neck - 24 * s, [piece({ kind: "petal", length: round(300 * s), width: round(78 * s), bend: round(side * 0.1), seed: `lip-${side}`, paint: PAPER })], 190, side * 0.9);
  }
  at("bow", "front", cx, neck, bow(s), 180);

  const scene = garden.scene("bouquet", width, height, BACKGROUND, copy);
  layouts.set(scene, { narrow, cx, neck, s, action: tag });
  return scene;
}

interface Spring {
  value: number;
  speed: number;
}

function advance(spring: Spring, target: number, stiffness: number, damping: number, dt: number): boolean {
  spring.speed += ((target - spring.value) * stiffness - spring.speed * damping) * dt;
  spring.value += spring.speed * dt;
  if (Math.abs(spring.speed) < 0.002 && Math.abs(target - spring.value) < 0.001) {
    spring.value = target;
    spring.speed = 0;
    return false;
  }
  return true;
}

interface Info {
  /** Pivot of the whole group at rest. */
  x: number;
  y: number;
  z: number;
  /** How it moves when the bunch turns. */
  turns: "orbit" | "tilt" | "still";
  petal: boolean;
  bloom: boolean;
  delay: number;
}

const SAMPLES = 44;
const MARKS = 150;

function act(scene: GardenScene, seed: string | number): GardenActor {
  const geometry = layouts.get(scene) ?? {
    narrow: scene.width < NARROW,
    cx: scene.width * 0.7,
    neck: scene.height * 0.75,
    s: scene.height / 965,
    action: { x: scene.copy.x, y: scene.copy.y + scene.copy.height * 0.6, width: 230, height: 48 },
  };
  const { narrow, cx, neck, s, action } = geometry;
  const info = new Map<GardenPart, Info>();
  scene.parts.forEach((part) => {
    const group = scene.groups[part.group];
    const name = part.group;
    const bloom = group.kind === "bloom";
    const turns = bloom || name.startsWith("sheet") || name.startsWith("leaf") ? "orbit" : name.startsWith("lip") || name.startsWith("bow") ? "still" : "tilt";
    info.set(part, { x: group.pivot.x, y: group.pivot.y, z: group.order, turns, petal: bloom && part.sprite !== part.group && !part.sprite.endsWith("-heart"), bloom, delay: ((group.pivot.x - cx) / (900 * s) + 0.5) * 0.35 });
  });

  const random = createRandom(`${seed}:ribbon`);
  const edge = Float32Array.from({ length: (SAMPLES + 1) * 2 }, () => random.range(-1, 1));
  const marks = Float32Array.from({ length: MARKS * 3 }, (_, i) => (i % 3 === 0 ? random.next() : i % 3 === 1 ? random.range(-0.85, 0.85) : random.range(0.5, 1.4)));
  const path = new Float32Array((SAMPLES + 1) * 4);

  const yaw: Spring = { value: 0, speed: 0 };
  const tugX: Spring = { value: 0, speed: 0 };
  const tugY: Spring = { value: 0, speed: 0 };
  const droop: Spring = { value: 0, speed: 0 };
  let mood: GardenMood = "idle";
  let celebrate = -1;
  let held = false;
  let startX = 0;
  let startY = 0;
  let pullX = 0;
  let pullY = 0;
  let startYaw = 0;
  let aim = 0;
  const offset: GardenActionOffset = { x: 0, y: 0, rotation: 0 };
  const out: GardenPose = { x: 0, y: 0, rotation: 0, scale: 1 };

  return {
    step({ dt, mood: next }: GardenInput) {
      if (next !== mood) {
        if (next === "success") celebrate = 0;
        if (next === "waiting") aim = 0;
        mood = next;
      }
      const calm = mood === "waiting";
      let moving = held;
      moving = advance(yaw, aim, held ? 140 : 22, held ? 20 : 6, dt) || moving;
      const pull = calm ? 0.02 : 0.08;
      moving = advance(tugX, held ? Math.max(-26, Math.min(26, pullX * pull)) : 0, 160, 9, dt) || moving;
      moving = advance(tugY, held ? Math.max(-14, Math.min(14, pullY * pull)) : 0, 160, 9, dt) || moving;
      moving = advance(droop, mood === "error" ? 1 : 0, 40, 11, dt) || moving;
      if (celebrate >= 0) {
        celebrate += dt;
        if (celebrate > 1.4) celebrate = -1;
        moving = true;
      }
      offset.x = tugX.value;
      offset.y = tugY.value;
      offset.rotation = Math.max(-0.07, Math.min(0.07, tugY.value * 0.004 - tugX.value * 0.001));
      return moving;
    },
    pose(part) {
      const item = info.get(part);
      if (!item) return part;
      let x = part.x;
      let y = part.y;
      let rotation = part.rotation;
      let scale = part.scale;
      const turn = yaw.value;
      if (item.turns === "orbit") {
        const dx = item.x - cx;
        const depth = item.z * s;
        const cos = Math.cos(turn);
        const sin = Math.sin(turn);
        const near = depth * cos - dx * sin;
        const grow = 1 + ((near - depth) / (s * 1800)) * 0.9;
        x = cx + dx * cos + depth * sin + (part.x - item.x) * grow;
        y = item.y + (part.y - item.y) * grow + (item.y - neck) * (grow - 1) * 0.1;
        scale *= grow;
        rotation += turn * 0.12;
      } else if (item.turns === "tilt") {
        const lean = turn * 0.05;
        const cos = Math.cos(lean);
        const sin = Math.sin(lean);
        x = cx + (part.x - cx) * cos - (part.y - neck) * sin;
        y = neck + (part.x - cx) * sin + (part.y - neck) * cos;
        rotation += lean;
      } else {
        x += turn * (part.group.startsWith("bow") ? 26 : 14) * s;
      }
      if (droop.value) {
        const d = droop.value;
        if (item.petal) {
          rotation += Math.sin(Math.PI - rotation) * 0.55 * d;
          scale *= 1 - 0.08 * d;
        }
        if (item.bloom) {
          y += (36 + Math.abs(x - cx) * 0.16) * s * d;
          rotation += ((x - cx) / (300 * s)) * 0.34 * d;
          scale *= 1 - 0.07 * d;
        }
      }
      if (celebrate >= 0 && (item.bloom || item.turns === "orbit")) {
        const t = (celebrate - item.delay) / 0.9;
        if (t > 0 && t < 1) {
          const swell = Math.sin(Math.PI * t) * 0.17;
          x += (x - cx) * swell * 0.5;
          y += (y - (neck - 430 * s)) * swell * 0.5;
          scale *= 1 + swell * (item.petal ? 1.3 : 1);
        }
      }
      out.x = x;
      out.y = y;
      out.rotation = rotation;
      out.scale = scale;
      return out;
    },
    paint(ctx: CrayonContext) {
      // From the knot, down and across to the tag.
      const x0 = cx + yaw.value * 26 * s;
      const y0 = neck + 4 * s;
      const x3 = action.x + action.width - 6 + offset.x;
      const y3 = action.y + action.height * 0.5 + offset.y;
      const sag = Math.max(20, 90 * s);
      // Narrow boxes have words between the bow and the tag: run down the right margin.
      const x1 = narrow ? scene.width - 2 : x0 - (x0 - x3) * 0.3;
      const y1 = narrow ? y0 + (y3 - y0) * 0.02 : Math.max(y0, y3) + sag;
      const x2 = narrow ? scene.width + 1 : x3 + (x0 - x3) * 0.3;
      const y2 = narrow ? y3 - 4 : y3 - sag * 0.6 - tugY.value * 2;
      const half = Math.max(3.5, (narrow ? 9 : 12) * s);
      for (let i = 0; i <= SAMPLES; i++) {
        const t = i / SAMPLES;
        const m = 1 - t;
        const x = m * m * m * x0 + 3 * m * m * t * x1 + 3 * m * t * t * x2 + t * t * t * x3;
        const y = m * m * m * y0 + 3 * m * m * t * y1 + 3 * m * t * t * y2 + t * t * t * y3;
        const tx = m * m * (x1 - x0) + 2 * m * t * (x2 - x1) + t * t * (x3 - x2);
        const ty = m * m * (y1 - y0) + 2 * m * t * (y2 - y1) + t * t * (y3 - y2);
        const d = Math.hypot(tx, ty) || 1;
        path[i * 4] = x;
        path[i * 4 + 1] = y;
        path[i * 4 + 2] = -ty / d;
        path[i * 4 + 3] = tx / d;
      }
      ctx.fillStyle = RIBBON[0];
      ctx.beginPath();
      for (let i = 0; i <= SAMPLES; i++) {
        const w = half * (0.75 + 0.3 * Math.abs(Math.cos(i * 0.19))) + edge[i] * 1.4;
        const x = path[i * 4] + path[i * 4 + 2] * w;
        const y = path[i * 4 + 1] + path[i * 4 + 3] * w;
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      for (let i = SAMPLES; i >= 0; i--) {
        const w = half * (0.75 + 0.3 * Math.abs(Math.cos(i * 0.19))) + edge[SAMPLES + 1 + i] * 1.4;
        ctx.lineTo(path[i * 4] - path[i * 4 + 2] * w, path[i * 4 + 1] - path[i * 4 + 3] * w);
      }
      ctx.closePath();
      ctx.fill();
      for (let c = 1; c < RIBBON.length; c++) {
        ctx.fillStyle = RIBBON[c];
        ctx.beginPath();
        for (let i = c - 1; i < MARKS; i += RIBBON.length - 1) {
          const j = Math.min(SAMPLES - 1, Math.floor(marks[i * 3] * SAMPLES)) * 4;
          const nx = path[j + 2];
          const ny = path[j + 3];
          const x = path[j] + nx * marks[i * 3 + 1] * half;
          const y = path[j + 1] + ny * marks[i * 3 + 1] * half;
          const long = half * 1.6 * marks[i * 3 + 2];
          ctx.moveTo(x - ny * long, y + nx * long);
          ctx.lineTo(x + nx * 1.6, y + ny * 1.6);
          ctx.lineTo(x + ny * long, y - nx * long);
          ctx.lineTo(x - nx * 1.6, y - ny * 1.6);
          ctx.closePath();
        }
        ctx.fill();
      }
    },
    press(x, y) {
      // The bunch itself, not the empty ground or the words.
      if (Math.abs(x - cx) > 420 * s || y < neck - 780 * s || y > neck + 190 * s) return false;
      held = true;
      startX = x;
      startY = y;
      pullX = 0;
      pullY = 0;
      startYaw = yaw.value;
      aim = yaw.value;
      return true;
    },
    drag(x, y) {
      pullX = x - startX;
      pullY = y - startY;
      const reach = mood === "waiting" ? 0.3 : 1;
      aim = Math.max(-MAX_YAW, Math.min(MAX_YAW, startYaw + (pullX / (300 * s)) * reach));
    },
    release() {
      held = false;
      // Coasts a little past where the hand let go.
      aim = Math.max(-MAX_YAW, Math.min(MAX_YAW, aim + yaw.speed * 0.15));
    },
    action: () => offset,
  };
}

/** A wrapped bunch that turns, tied by its ribbon to the button. */
export const scene: GardenModule = { layout, act };
