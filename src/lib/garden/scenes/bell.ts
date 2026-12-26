/**
 * The `bell` scene: bell flowers hanging from an arching stem, and a striped cord that runs to the
 * button. Pull the cord (or press a bell) and they swing one after another, and `chimes()` hands
 * back their pitches. Periwinkle ground: put dark text on it.
 *
 * The component must call `actor.paint` before the parts, the still picture included, or the cord is
 * missing.
 */
import type { CrayonContext, CrayonPaint, CrayonSpec } from "@/lib/crayon";
import type { GardenPose } from "@/lib/garden/draw";
import { createGarden, GARDEN_PAINT, type Garden } from "@/lib/garden/flowers";
import type { GardenActionOffset, GardenActor, GardenInput, GardenModule, GardenMood } from "@/lib/garden/motion";
import type { GardenPart, GardenPiece, GardenRect, GardenScene } from "@/lib/garden/types";
import { createRandom, type Random } from "@/lib/random";

const NARROW = 640;
const BACKGROUND = "#9aa0dc";
const SCARLET: CrayonPaint = { base: "#d8481a", strokes: ["#f46d12", "#a8241f", "#ffa02a", "#3a2050"] };
const WINE: CrayonPaint = { base: "#7a2233", strokes: ["#a83226", "#4c1a3a", "#d8481a", "#2b2d5e"] };
const CORD = ["#c8341c", "#f7efe0"] as const;
const BELLS = [GARDEN_PAINT.orange, SCARLET, WINE, GARDEN_PAINT.violet] as const;
const LINING = [GARDEN_PAINT.sun, GARDEN_PAINT.orange, GARDEN_PAINT.flame, GARDEN_PAINT.navy] as const;
/** A major pentatonic, low to high: big bells ring low. */
const PITCHES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760] as const;
const SILENT: readonly number[] = [];

const round = (value: number) => Math.round(value * 100) / 100;
const piece = (spec: CrayonSpec, x = 0, y = 0, rotation = 0): GardenPiece => ({ spec, x: round(x), y: round(y), rotation: round(rotation) });

/** A petal of `length` hanging from `x`, `y`, turned `lean` from straight down. */
function hanging(seed: string, length: number, width: number, paint: CrayonPaint, lean: number, x = 0, y = 0, bend = 0): GardenPiece {
  return piece({ kind: "petal", length: round(length), width: round(width), bend: round(bend), seed, paint }, x, y, Math.PI + lean);
}

/** A bell 200 design units tall, hung from the top of its own little stalk. */
function bell(random: Random, variant: number, s: number): GardenPiece[] {
  const paint = BELLS[variant];
  const inner = LINING[variant];
  const pieces: GardenPiece[] = [
    piece({ kind: "stem", points: [0, 0, round(6 * s), round(16 * s), 0, round(36 * s)], width: round(9 * s), taper: 0.9, seed: `neck${variant}`, paint: GARDEN_PAINT.deep }),
  ];
  // The dark back of the mouth, then the stamens peeping out below.
  pieces.push(hanging(`back${variant}`, 142 * s, 128 * s, WINE, 0, 0, 40 * s));
  for (const x of [-20, 5, 24]) {
    const tip = round((204 + random.range(-8, 18)) * s);
    pieces.push(piece({ kind: "stem", points: [round(x * 0.4 * s), round(140 * s), round(x * s), tip], width: round(5 * s), taper: 0.9, seed: `st${variant}${x}`, paint: GARDEN_PAINT.sun }, x * 0.4 * s, 140 * s));
    pieces.push(piece({ kind: "petal", shape: "round", length: round(18 * s), width: round(16 * s), wax: 2.4, seed: `an${variant}${x}`, paint: x > 0 ? GARDEN_PAINT.navy : GARDEN_PAINT.sun }, x * s, tip + 12 * s));
  }
  // Pointed lips curling out all round the mouth.
  [-1, 1, -0.5, 0.52, 0.02].forEach((side, i) => {
    pieces.push(hanging(`lip${variant}-${i}`, (i < 2 ? 74 : 62) * s, 38 * s, i % 3 === 2 ? inner : paint, -side * 0.82, side * 42 * s, (i < 2 ? 132 : 146) * s, side * 0.22));
  });
  // The waisted body: narrow at the shoulder, widening to the mouth.
  pieces.push(piece({ kind: "petal", shape: "fan", length: round(146 * s), width: round(122 * s), seed: `body${variant}`, paint }, 0, 36 * s, Math.PI));
  for (const [x, tone] of [[-24, inner], [22, WINE]] as const) {
    pieces.push(hanging(`rib${variant}${x}`, 108 * s, 24 * s, tone, -x * 0.006, x * 0.3 * s, 56 * s, x * 0.002));
  }
  // Rounded shoulders, so it reads as a bell and not a tassel.
  pieces.push(piece({ kind: "petal", shape: "round", length: round(70 * s), width: round(78 * s), seed: `crown${variant}`, paint }, 0, 98 * s));
  for (const lean of [-0.8, 0, 0.8]) pieces.push(hanging(`cap${variant}${lean}`, 44 * s, 24 * s, GARDEN_PAINT.leaf, lean, 0, 30 * s));
  return pieces;
}

/** x and size in shares of the art box; drop is how far below the stem the stalk begins. */
type Hung = [x: number, size: number, drop: number, variant: number];

/** Left to right. */
const WIDE: readonly Hung[] = [
  [0.06, 0.56, 4, 1],
  [0.13, 0.64, 44, 0],
  [0.21, 0.58, 2, 2],
  [0.3, 0.74, 18, 1],
  [0.39, 0.66, 0, 3],
  [0.475, 0.84, 36, 0],
  [0.56, 0.9, 0, 2],
  [0.65, 1.06, 96, 1],
  [0.74, 1.14, 12, 0],
  [0.84, 1.46, 128, 2],
  [0.945, 1.3, 44, 1],
];

const NARROW_HUNG: readonly Hung[] = [
  [0.09, 0.66, 14, 0],
  [0.27, 0.88, 108, 2],
  [0.45, 0.74, 6, 3],
  [0.63, 1.1, 130, 1],
  [0.86, 0.9, 34, 0],
];

interface Geometry {
  s: number;
  action: GardenRect;
  /** The action sits under the words. */
  stacked: boolean;
  /** Where the cord is tied to the stem. */
  tie: { x: number; y: number };
}

const layouts = new WeakMap<GardenScene, Geometry>();

function layout(width: number, height: number, seed: string | number, action?: GardenRect): GardenScene {
  const narrow = width < NARROW;
  const copy: GardenRect = narrow
    ? { x: 20, y: Math.round(height * 0.638), width: width - 40, height: Math.round(height * 0.345) }
    : { x: Math.round(width * 0.06), y: Math.round(height * 0.46), width: Math.round(Math.min(470, width * 0.36)), height: Math.round(height * 0.46) };
  const tag = action ?? { x: copy.x, y: copy.y + copy.height * (narrow ? 0.55 : 0.6), width: narrow ? copy.width : 230, height: 48 };
  // `s` is how big a full-size bell is: bounded by the width and by the room above the words.
  const s = narrow ? Math.min(width / 450, copy.y / 520) : Math.min(width / 1440, height / 900) * 1.18;
  const stacked = tag.y > copy.y + 40 && tag.x < copy.x + copy.width;

  const garden: Garden = createGarden(seed);
  const random = garden.random.fork("bell");
  const place = (name: string, sprite: string, kind: "plant" | "bloom", layer: GardenPart["layer"], x: number, y: number, rotation = 0, scale = 1, order = 0) => {
    const group = garden.group(name, kind, x, y, order);
    garden.place(sprite, group, layer, x, y, rotation, scale);
  };

  // The arch: low at the left, high in the middle, down again into the leaves on the right.
  const top = narrow ? height * 0.055 : height * 0.075;
  const arch = (t: number): [number, number] => {
    const x = -30 + t * (width + 70);
    const y = top + (narrow ? 70 : 110) * s * (t - 0.58) ** 2 * 3 + (t > 0.8 ? ((t - 0.8) / 0.2) ** 2 * 90 * s : 0);
    return [x, y];
  };
  const pieces = 5;
  for (let i = 0; i < pieces; i++) {
    const [ax, ay] = arch(i / pieces);
    const points: number[] = [];
    for (let k = 0; k <= 3; k++) {
      const [x, y] = arch((i + (k / 3) * 1.03) / pieces);
      points.push(Math.round(x - ax), Math.round(y - ay));
    }
    const spec: CrayonSpec = { kind: "stem", points, width: round((13 + i * 4) * s), taper: 1.12, seed: `arch-${i}`, paint: GARDEN_PAINT.leaf };
    const twin: CrayonSpec = { ...spec, width: round((5 + i * 1.6) * s), seed: `arch2-${i}`, paint: GARDEN_PAINT.teal };
    place(`arch-${i}`, garden.sprite(`arch-${i}`, [piece(spec), piece(twin, 0, 6 * s)]), "plant", "stem", ax, ay);
  }

  // Leaves: small ones along the stem, big ones where it comes from.
  const greens = [GARDEN_PAINT.leaf, GARDEN_PAINT.deep, GARDEN_PAINT.teal, GARDEN_PAINT.lime];
  greens.forEach((paint, i) => {
    garden.sprite(`leaf-${i}`, [piece({ kind: "leaf", length: round(190 * s), width: round((i % 2 ? 68 : 84) * s), bend: i % 2 ? 0.16 : -0.12, seed: `leaf-${i}`, paint, vein: i === 1 ? "#7accc2" : "#a8d88a" })]);
  });
  const big: [number, number, number, number][] = [
    [0.985, 0.14, 3.5, 1.5],
    [0.97, 0.1, 4.3, 1.25],
    [0.99, 0.2, 2.75, 1.35],
    [0.93, 0.04, 4.9, 0.9],
    [1.0, 0.04, -0.7, 0.85],
  ];
  big.forEach(([x, y, turn, size], i) => {
    place(`big-${i}`, `leaf-${i % 4}`, "plant", "back", x * width, top + y * height * (narrow ? 0.5 : 1), turn, size * (narrow ? 0.8 : 1), i);
  });
  for (let i = 0; i < 14; i++) {
    const t = (i + random.range(0.2, 0.8)) / 14;
    const [x, y] = arch(t);
    const up = i % 3 !== 0;
    place(`small-${i}`, `leaf-${random.int(0, 3)}`, "plant", "leaf", x, y, (up ? 0 : Math.PI) + random.range(-1.1, 1.1), random.range(0.26, 0.46), i);
  }

  for (let v = 0; v < BELLS.length; v++) garden.sprite(`bell-${v}`, bell(random.fork(`v${v}`), v, s));
  // Twigs with berries and buds at the tips.
  [0, 1].forEach((v) => {
    const tone = v ? GARDEN_PAINT.sky : GARDEN_PAINT.navy;
    garden.sprite(`sprig-${v}`, Array.from({ length: 5 }, (_, i) => {
      const x = round((i - 2) * 16 * s + random.range(-5, 5) * s);
      const y = round(random.range(46, 92) * s);
      return [
        piece({ kind: "stem", points: [0, 0, x * 0.35, y * 0.65, x, y], width: round(4 * s), taper: 0.9, seed: `sp${v}-${i}`, paint: GARDEN_PAINT.deep }),
        piece({ kind: "petal", shape: "round", length: round(19 * s), width: round(17 * s), wax: 2.4, seed: `bd${v}-${i}`, paint: i % 2 ? GARDEN_PAINT.violet : tone }, x, y + 10 * s),
      ];
    }).flat());
  });

  const hung = narrow ? NARROW_HUNG : WIDE;
  hung.forEach(([x, size, drop, variant], i) => {
    const [ax, ay] = arch((x * width + 30) / (width + 70));
    const y = ay + drop * s;
    // A stalk down to the bells that hang low.
    if (drop > 8) {
      const stalk = garden.sprite(`stalk-${i}`, [piece({ kind: "stem", points: [0, 0, round(9 * s), round(drop * s * 0.5), 0, round(drop * s + 6)], width: round(8 * s), taper: 0.9, seed: `stalk-${i}`, paint: GARDEN_PAINT.deep })]);
      place(`stalk-${i}`, stalk, "plant", "stem", ax, ay);
    }
    place(`bell-${i}`, `bell-${variant}`, "bloom", "bloom", ax, y, (i % 2 ? 1 : -1) * random.range(0.02, 0.12), size, i);
    if (i % 3 === 2 || i === 0) place(`sprig-${i}`, `sprig-${i % 2}`, "plant", "front", ax + 46 * s * size, ay + 4, random.range(-0.3, 0.3), random.range(0.8, 1.2), i);
  });

  // Tie the cord just right of the button when the words are in its way.
  const aim = stacked ? (narrow ? width - 14 : Math.min(width * 0.52, copy.x + copy.width + 30)) : tag.x + tag.width / 2;
  const [tx, ty] = arch((aim + 30) / (width + 70));

  const scene = garden.scene("bell", width, height, BACKGROUND, copy);
  layouts.set(scene, { s, action: tag, stacked, tie: { x: tx, y: ty } });
  return scene;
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

interface Bell {
  x: number;
  y: number;
  size: number;
  swing: Spring;
  /** Seconds until it is struck, or -1. */
  due: number;
  force: number;
  pitch: number;
}

const SAMPLES = 48;

function act(scene: GardenScene, seed: string | number): GardenActor {
  const geometry = layouts.get(scene) ?? {
    s: scene.height / 900,
    action: { x: scene.copy.x, y: scene.copy.y + scene.copy.height * 0.6, width: 230, height: 48 },
    stacked: true,
    tie: { x: scene.width * 0.5, y: scene.height * 0.1 },
  };
  const { s, action, stacked, tie } = geometry;
  const random = createRandom(`${seed}:cord`);
  const bells: Bell[] = [];
  const info = new Map<GardenPart, { bell: Bell | null; bloom: boolean; sway: number }>();
  for (const part of scene.parts) {
    const group = scene.groups[part.group];
    let own: Bell | null = null;
    if (group.kind === "bloom") {
      own = { x: part.x, y: part.y, size: part.scale, swing: { value: 0, speed: 0 }, due: -1, force: 0, pitch: 0 };
      bells.push(own);
    }
    // Sprigs and leaves tremble with the stem.
    info.set(part, { bell: own, bloom: !!own, sway: part.group.startsWith("sprig") ? 1 : part.group.startsWith("small") ? 0.45 : 0 });
  }
  // Deeper notes for bigger bells.
  [...bells].sort((a, b) => b.size - a.size).forEach((item, i) => (item.pitch = PITCHES[i % PITCHES.length]));

  const jitter = Float32Array.from({ length: SAMPLES + 1 }, () => random.range(-0.7, 0.7));
  const curve = new Float32Array((SAMPLES + 1) * 4);
  const pullX: Spring = { value: 0, speed: 0 };
  const pullY: Spring = { value: 0, speed: 0 };
  const tremble: Spring = { value: 0, speed: 0 };
  const droop: Spring = { value: 0, speed: 0 };
  let mood: GardenMood = "idle";
  let celebrate = -1;
  let held = false;
  let startX = 0;
  let startY = 0;
  let wantX = 0;
  let wantY = 0;
  let struck = 0;
  let ringing: number[] = [];
  const offset: GardenActionOffset = { x: 0, y: 0, rotation: 0 };
  const out: GardenPose = { x: 0, y: 0, rotation: 0, scale: 1 };

  /** Sends a wave along the bells, starting at the one nearest `x`. */
  const ring = (x: number, force: number) => {
    let first = 0;
    bells.forEach((item, i) => {
      if (Math.abs(item.x - x) < Math.abs(bells[first].x - x)) first = i;
    });
    bells.forEach((item, i) => {
      item.due = Math.abs(i - first) * 0.11;
      item.force = force * (1 - Math.abs(i - first) * 0.035) * (i < first ? -1 : 1);
    });
  };

  /** The cord's line for this frame, from the stem to the button. */
  const shape = () => {
    const x0 = tie.x;
    const y0 = tie.y;
    const x3 = (stacked ? action.x + action.width - 6 : action.x + action.width / 2) + offset.x;
    const y3 = action.y + (stacked ? action.height * 0.5 : 4) + offset.y;
    const far = scene.width < NARROW ? scene.width - 3 : x0;
    const x1 = (stacked ? far : x0) + pullX.value * 1.33;
    const y1 = y0 + (y3 - y0) * (stacked ? 0.66 : 0.4) + pullY.value * 1.33;
    const x2 = (stacked ? far : x3) + pullX.value * 1.33;
    const y2 = (stacked ? y3 + 10 : y3 - (y3 - y0) * 0.3) + pullY.value * 1.33;
    for (let i = 0; i <= SAMPLES; i++) {
      const t = i / SAMPLES;
      const m = 1 - t;
      const x = m * m * m * x0 + 3 * m * m * t * x1 + 3 * m * t * t * x2 + t * t * t * x3;
      const y = m * m * m * y0 + 3 * m * m * t * y1 + 3 * m * t * t * y2 + t * t * t * y3;
      const tx = m * m * (x1 - x0) + 2 * m * t * (x2 - x1) + t * t * (x3 - x2);
      const ty = m * m * (y1 - y0) + 2 * m * t * (y2 - y1) + t * t * (y3 - y2);
      const d = Math.hypot(tx, ty) || 1;
      curve[i * 4] = x;
      curve[i * 4 + 1] = y;
      curve[i * 4 + 2] = -ty / d;
      curve[i * 4 + 3] = tx / d;
    }
  };
  shape();

  return {
    step({ dt, mood: next }: GardenInput) {
      if (next !== mood) {
        if (next === "success") {
          celebrate = 0;
          ring(scene.width * 0.1, 2.6);
        }
        mood = next;
      }
      const calm = mood === "waiting";
      let moving = held;
      moving = advance(pullX, held ? wantX : 0, 220, 11, dt) || moving;
      moving = advance(pullY, held ? wantY : 0, 220, 11, dt) || moving;
      moving = advance(tremble, 0, 90, 4, dt) || moving;
      moving = advance(droop, mood === "error" ? 1 : 0, 40, 11, dt) || moving;
      if (celebrate >= 0) {
        celebrate += dt;
        if (celebrate > 1.8) celebrate = -1;
        moving = true;
      }
      for (const item of bells) {
        if (item.due >= 0) {
          item.due -= dt;
          moving = true;
          if (item.due < 0) {
            item.swing.speed += item.force * (calm ? 0.3 : 1);
            tremble.speed += 0.1;
            // A calm or wilted garden stays quiet.
            if (!calm && mood !== "error") ringing.push(item.pitch);
          }
        }
        moving = advance(item.swing, 0, 34 / item.size, calm ? 5 : 1.9, dt) || moving;
      }
      offset.x = Math.max(-8, Math.min(8, pullX.value * 0.12));
      offset.y = Math.max(-5, Math.min(12, pullY.value * 0.16));
      offset.rotation = Math.max(-0.05, Math.min(0.05, pullX.value * 0.0006));
      shape();
      return moving;
    },
    pose(part) {
      const item = info.get(part);
      if (!item) return part;
      let rotation = part.rotation;
      let y = part.y;
      let scale = part.scale;
      if (item.bell) {
        rotation += item.bell.swing.value;
        if (droop.value) {
          rotation += 0.1 * droop.value * Math.sign(part.rotation || 1);
          y += 22 * s * droop.value;
          scale *= 1 - 0.12 * droop.value;
        }
        if (celebrate >= 0) {
          const t = (celebrate - (part.x / scene.width) * 0.6) / 0.9;
          if (t > 0 && t < 1) scale *= 1 + Math.sin(Math.PI * t) * 0.18;
        }
      } else {
        rotation += tremble.value * item.sway;
        if (item.sway) rotation += Math.sin(Math.PI - rotation) * 0.2 * droop.value;
      }
      out.x = part.x;
      out.y = y;
      out.rotation = rotation;
      out.scale = scale;
      return out;
    },
    paint(ctx: CrayonContext) {
      const half = Math.max(3.5, 7 * s);
      // Short bands of two colors, each with ragged sides.
      for (let c = 0; c < CORD.length; c++) {
        ctx.fillStyle = CORD[c];
        ctx.beginPath();
        for (let i = 0; i < SAMPLES; i++) {
          if (Math.floor(i / 2) % 2 !== c) continue;
          const a = i * 4;
          const b = a + 4;
          const wa = half + jitter[i];
          const wb = half + jitter[i + 1];
          ctx.moveTo(curve[a] + curve[a + 2] * wa, curve[a + 1] + curve[a + 3] * wa);
          ctx.lineTo(curve[b] + curve[b + 2] * wb, curve[b + 1] + curve[b + 3] * wb);
          ctx.lineTo(curve[b] - curve[b + 2] * wb, curve[b + 1] - curve[b + 3] * wb);
          ctx.lineTo(curve[a] - curve[a + 2] * wa, curve[a + 1] - curve[a + 3] * wa);
          ctx.closePath();
        }
        ctx.fill();
      }
      // A dark drag down one side, so the cord is round.
      ctx.fillStyle = "#4c1a3a";
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      for (let i = 0; i <= SAMPLES; i++) {
        const a = i * 4;
        if (i) ctx.lineTo(curve[a] + curve[a + 2] * half, curve[a + 1] + curve[a + 3] * half);
        else ctx.moveTo(curve[a] + curve[a + 2] * half, curve[a + 1] + curve[a + 3] * half);
      }
      for (let i = SAMPLES; i >= 0; i--) {
        const a = i * 4;
        const w = half * (0.45 + jitter[i] * 0.2);
        ctx.lineTo(curve[a] + curve[a + 2] * w, curve[a + 1] + curve[a + 3] * w);
      }
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    },
    press(x, y) {
      let onCord = false;
      for (let i = 0; i <= SAMPLES; i++) {
        if (Math.hypot(curve[i * 4] - x, curve[i * 4 + 1] - y) < 30) onCord = true;
      }
      if (onCord) {
        held = true;
        struck = 0;
        startX = x;
        startY = y;
        wantX = 0;
        wantY = 8;
        return true;
      }
      // A bell tapped by hand rings from there.
      const hit = bells.some((item) => Math.abs(item.x - x) < 70 * s * item.size && y > item.y && y < item.y + 200 * s * item.size);
      if (hit) ring(x, 2.2);
      return false;
    },
    drag(x, y) {
      if (!held) return;
      wantX = Math.max(-70, Math.min(70, x - startX));
      wantY = Math.max(-30, Math.min(90, y - startY));
      struck = Math.max(struck, Math.hypot(wantX, wantY));
    },
    release() {
      if (!held) return;
      held = false;
      ring(tie.x, 1.5 + Math.min(1.8, struck / 45));
    },
    action: () => offset,
    chimes() {
      if (!ringing.length) return SILENT;
      const due = ringing;
      ringing = [];
      return due;
    },
  };
}

/** Bell flowers to ring by pulling the cord that leads to the button. */
export const scene: GardenModule = { layout, act };
