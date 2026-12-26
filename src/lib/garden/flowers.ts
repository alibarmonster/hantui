/**
 * Our garden's plants: paints, flower heads, stems, leaves and tufts, written as scene data. Seeded,
 * so the same call always gives the same plant. Also the single large flower used as a proof.
 */
import type { CrayonPaint, CrayonSpec } from "@/lib/crayon";
import type { GardenGroup, GardenLayer, GardenPart, GardenPiece, GardenRect, GardenScene, GardenSprite } from "@/lib/garden/types";
import { createRandom, type Random } from "@/lib/random";

const TAU = Math.PI * 2;
const LAYERS: readonly GardenLayer[] = ["back", "ground", "stem", "leaf", "bloom", "front", "rain"];
const round = (value: number) => Math.round(value * 100) / 100;

/** Our own wax box. */
export const GARDEN_PAINT = {
  orange: { base: "#ee6418", strokes: ["#fb8a12", "#d94316", "#ffad2b", "#3a2850"] },
  flame: { base: "#c8341c", strokes: ["#e4501a", "#8f1f2c", "#fb8a12", "#27244a"] },
  sun: { base: "#f4ad16", strokes: ["#ffc42e", "#ee7d14", "#ffd966", "#d94316"] },
  violet: { base: "#6c5cbe", strokes: ["#8d7ddb", "#4c3f96", "#aea2ee", "#27244a"] },
  navy: { base: "#2b2d5e", strokes: ["#3d4488", "#1c1a36", "#6c5cbe", "#c8341c"] },
  teal: { base: "#1f877f", strokes: ["#35a99d", "#14655f", "#7accc2", "#27305c"] },
  sky: { base: "#5b92d6", strokes: ["#83b4e8", "#4470bc", "#b9d8f4"] },
  leaf: { base: "#1f7a4c", strokes: ["#2f9a5b", "#125c42", "#5bb377", "#1f877f"] },
  deep: { base: "#145446", strokes: ["#1f7a55", "#0d3c38", "#2f9a7a", "#27305c"] },
  lime: { base: "#4f9a3c", strokes: ["#73b548", "#2f7a3c", "#a8c94a", "#1f877f"] },
} satisfies Record<string, CrayonPaint>;

/** A paint name of {@link GARDEN_PAINT}. */
export type GardenColor = keyof typeof GARDEN_PAINT;

/** Heads a plant can carry. */
export type GardenHead = "sunburst" | "daisy" | "lily" | "cup" | "star" | "spike" | "bud" | "pinwheel" | "berries";

/** Collects sprites, groups and parts, then hands back a scene. */
export function createGarden(seed: string | number) {
  const sprites: Record<string, GardenSprite> = {};
  const groups: Record<string, GardenGroup> = {};
  const parts: GardenPart[] = [];
  const random = createRandom(seed);

  const sprite = (id: string, pieces: GardenPiece[]) => {
    sprites[id] ??= { id, pieces };
    return id;
  };
  const group = (id: string, kind: GardenGroup["kind"], x: number, y: number, order = 0, parent?: string) => {
    groups[id] = { id, kind, pivot: { x: round(x), y: round(y) }, order, ...(parent ? { parent } : {}) };
    return id;
  };
  const place = (name: string, groupId: string, layer: GardenLayer, x: number, y: number, rotation = 0, scale = 1) => {
    parts.push({ id: `${groupId}/${parts.length}`, sprite: name, group: groupId, layer, x: round(x), y: round(y), rotation: round(rotation), scale: round(scale) });
  };
  const scene = (id: string, width: number, height: number, background: string, copy: GardenRect): GardenScene => ({
    id,
    width,
    height,
    background,
    copy,
    sprites,
    groups,
    parts: [...parts].sort((a, b) => LAYERS.indexOf(a.layer) - LAYERS.indexOf(b.layer)),
  });
  return { random, sprite, group, place, scene };
}

/** The builder made by {@link createGarden}. */
export type Garden = ReturnType<typeof createGarden>;

const piece = (spec: CrayonSpec, x = 0, y = 0, rotation = 0): GardenPiece => ({ spec, x: round(x), y: round(y), rotation: round(rotation) });

interface Petal {
  angle: number;
  length: number;
  width: number;
  color: GardenColor;
  shape?: "pointed" | "round" | "fan";
  bend?: number;
  /** Distance from the heart at which it starts. */
  inset?: number;
}

/** A ring of petals with a hand's unevenness in angle and size. */
function ring(random: Random, count: number, petal: Omit<Petal, "angle">, turn = 0): Petal[] {
  return Array.from({ length: count }, (_, i) => ({
    ...petal,
    angle: turn + (i / count) * TAU + random.range(-0.17, 0.17),
    length: petal.length * random.range(0.8, 1.16),
    width: petal.width * random.range(0.86, 1.14),
    bend: (petal.bend ?? 0) + random.range(-0.13, 0.13),
  }));
}

function petalPiece(petal: Petal, seed: string): GardenPiece {
  const { angle, length, width, color, shape = "pointed", bend = 0, inset = 0 } = petal;
  const spec: CrayonSpec = { kind: "petal", length: round(length), width: round(width), shape, bend: round(bend), seed, paint: GARDEN_PAINT[color] };
  return piece(spec, Math.sin(angle) * inset, -Math.cos(angle) * inset, angle);
}

/** Dabs of wax for the heart of a flower. */
function heart(random: Random, radius: number, seed: string, disc: GardenColor, dots: readonly GardenColor[]): GardenPiece[] {
  const pieces = [0, 2.1, 4.2].map((angle, i) =>
    piece(
      { kind: "petal", shape: "round", length: round(radius * 1.85), width: round(radius * 1.65), seed: `${seed}d${i}`, paint: GARDEN_PAINT[disc] },
      -Math.sin(angle) * radius * 0.9,
      Math.cos(angle) * radius * 0.9,
      angle,
    ),
  );
  // Stamens: crooked threads that break the round edge of the disc.
  const threads = Math.round(Math.min(17, Math.max(5, radius / 4)));
  for (let i = 0; i < threads; i++) {
    const angle = (i / threads) * TAU + random.range(-0.25, 0.25);
    const from = radius * 0.75;
    const to = radius * random.range(1.15, 1.75);
    const bend = random.range(-0.18, 0.18);
    const end = [round(Math.cos(angle + bend) * to), round(Math.sin(angle + bend) * to)];
    const points = [round(Math.cos(angle) * from), round(Math.sin(angle) * from), round(Math.cos(angle) * (from + to) * 0.5), round(Math.sin(angle) * (from + to) * 0.5), end[0], end[1]];
    const tone = i % 3 === 0 ? "navy" : "flame";
    pieces.push(piece({ kind: "stem", points, width: round(Math.max(3, radius * 0.085)), taper: 0.7, seed: `${seed}t${i}`, paint: GARDEN_PAINT[tone] }, points[0], points[1]));
    const knob = Math.max(5, radius * 0.17);
    pieces.push(piece({ kind: "petal", shape: "round", length: round(knob), width: round(knob * 0.9), wax: 2.4, seed: `${seed}k${i}`, paint: GARDEN_PAINT[i % 3 === 0 ? "sun" : "navy"] }, end[0], end[1] + knob * 0.5));
  }
  const count = Math.round(Math.min(26, Math.max(6, radius / 2.6)));
  for (let i = 0; i < count; i++) {
    // A sunflower spiral, loosened by hand.
    const angle = i * 2.39996 + random.range(-0.2, 0.2);
    const reach = Math.sqrt((i + 0.5) / count) * radius * 0.82;
    const size = radius * random.range(0.17, 0.3);
    pieces.push(
      piece(
        { kind: "petal", shape: "round", length: round(size * 1.3), width: round(size), wax: 2.4, seed: `${seed}p${i}`, paint: GARDEN_PAINT[dots[i % dots.length]] },
        Math.cos(angle) * reach,
        Math.sin(angle) * reach + size * 0.6,
        random.range(-0.6, 0.6),
      ),
    );
  }
  return pieces;
}

/** The petals of each head, back to front, and the radius and colors of its heart. */
function headPetals(random: Random, kind: GardenHead, r: number, color: GardenColor) {
  if (kind === "sunburst") {
    return {
      petals: [
        ...ring(random, 11, { length: r, width: r * 0.4, color }),
        ...ring(random, 9, { length: r * 0.74, width: r * 0.33, color: "violet", inset: r * 0.06 }, 0.3),
        ...ring(random, 8, { length: r * 0.5, width: r * 0.27, color: "sun", shape: "round", inset: r * 0.04 }, 0.1),
      ],
      core: { radius: r * 0.21, disc: "teal" as GardenColor, dots: ["navy", "sun", "flame"] as GardenColor[] },
    };
  }
  if (kind === "daisy") {
    return {
      petals: ring(random, 11, { length: r, width: r * 0.38, color, shape: "round", inset: r * 0.14 }),
      core: { radius: r * 0.33, disc: (color === "sun" ? "flame" : "sun") as GardenColor, dots: ["orange", "navy"] as GardenColor[] },
    };
  }
  if (kind === "star") {
    return {
      petals: ring(random, 5, { length: r, width: r * 0.78, color, shape: "fan", inset: r * 0.08 }, 0.2),
      core: { radius: r * 0.24, disc: "sun" as GardenColor, dots: ["flame", "navy"] as GardenColor[] },
    };
  }
  if (kind === "lily") {
    const spread = [-1.85, 1.85, -1.1, 1.1, 0.05, -0.45, 0.5];
    return {
      petals: spread.map((angle, i): Petal => ({
        angle: angle + random.range(-0.08, 0.08),
        length: r * (Math.abs(angle) > 1.5 ? 0.82 : i > 4 ? 0.78 : 1) * random.range(0.94, 1.08),
        width: r * 0.36,
        color: i > 4 ? "navy" : color,
        bend: angle * 0.12,
      })),
      core: { radius: r * 0.14, disc: "flame" as GardenColor, dots: ["sun"] as GardenColor[] },
    };
  }
  if (kind === "pinwheel") {
    return {
      petals: [
        ...ring(random, 9, { length: r, width: r * 0.44, color, bend: 0.3 }),
        ...ring(random, 6, { length: r * 0.56, width: r * 0.3, color: color === "flame" ? "sun" : "flame", bend: 0.26 }, 0.5),
      ],
      core: { radius: r * 0.19, disc: "navy" as GardenColor, dots: ["sun", "teal"] as GardenColor[] },
    };
  }
  if (kind === "cup") {
    const spread = [0.02, -0.52, 0.55, -0.22, 0.24];
    return {
      petals: spread.map((angle, i): Petal => ({
        angle: angle + random.range(-0.07, 0.07),
        length: r * (i === 0 ? 1.12 : i > 2 ? 0.8 : 0.96),
        width: r * (i > 2 ? 0.56 : 0.62),
        color: i === 0 ? "flame" : i > 2 && color === "orange" ? "sun" : color,
        bend: -angle * 0.2,
      })),
      core: null,
    };
  }
  return {
    petals: [
      { angle: -0.16, length: r, width: r * 0.5, color, bend: 0.06 },
      { angle: 0.18, length: r * 0.92, width: r * 0.46, color: "navy" as GardenColor, bend: -0.08 },
      { angle: -0.62, length: r * 0.66, width: r * 0.3, color: "leaf" as GardenColor, bend: 0.1 },
      { angle: 0.66, length: r * 0.62, width: r * 0.3, color: "lime" as GardenColor, bend: -0.1 },
    ] satisfies Petal[],
    core: null,
  };
}

/**
 * A flower head at `x`, `y`. With `open`, outer petals are their own parts turning around the
 * heart (`"all"` frees every ring), so the head can open, lean and droop; otherwise it is one
 * picture, much cheaper to move.
 */
export function addHead(
  garden: Garden,
  id: string,
  kind: GardenHead,
  { x, y, radius, color, open = false, layer = "bloom" as GardenLayer, tilt = 0, order = 0, parent }: {
    x: number;
    y: number;
    radius: number;
    color: GardenColor;
    open?: boolean | "all";
    layer?: GardenLayer;
    tilt?: number;
    order?: number;
    parent?: string;
  },
) {
  const random = garden.random.fork(id);
  const group = garden.group(id, "bloom", x, y, order, parent);
  if (kind === "spike") {
    // A column of florets climbing the last stretch of the stem.
    const tints: GardenColor[] = [color, color === "teal" ? "sky" : "violet", "navy"];
    const pieces: GardenPiece[] = [];
    const rows = 9;
    for (let i = rows; i >= 0; i--) {
      const up = i / rows;
      const size = radius * (0.5 - up * 0.24);
      for (const side of i === rows ? [0] : [-1, 1]) {
        pieces.push(
          piece(
            { kind: "petal", shape: "fan", length: round(size * random.range(0.85, 1.2)), width: round(size * 0.66), seed: `${id}f${i}${side}`, paint: GARDEN_PAINT[tints[(i + (side > 0 ? 1 : 0)) % 3]] },
            side * radius * 0.07,
            radius * 0.8 - up * radius * 1.7 + random.range(-3, 3),
            side * (1.25 - up * 0.7) + random.range(-0.2, 0.2),
          ),
        );
      }
    }
    garden.place(garden.sprite(id, pieces), group, layer, x, y, tilt);
    return;
  }
  if (kind === "berries") {
    // Round fruit on short stalks, a loose fan of them.
    const pieces: GardenPiece[] = [];
    const tips = 11;
    for (let i = 0; i < tips; i++) {
      const angle = (i / (tips - 1) - 0.5) * 3.6 + random.range(-0.14, 0.14);
      const reach = radius * random.range(0.55, 1) * (i % 2 ? 0.68 : 1);
      const end = [round(Math.sin(angle) * reach), round(-Math.cos(angle) * reach)];
      pieces.push(piece({ kind: "stem", points: [0, 0, round(end[0] * 0.4), round(end[1] * 0.62), end[0], end[1]], width: 4.5, taper: 0.7, seed: `${id}s${i}`, paint: GARDEN_PAINT.deep }));
      const size = radius * random.range(0.27, 0.36);
      const tone = i % 4 === 3 ? "sun" : i % 4 === 1 ? "orange" : color;
      for (const turn of [0, Math.PI]) {
        pieces.push(piece({ kind: "petal", shape: "round", length: round(size), width: round(size * 0.92), seed: `${id}b${i}${turn}`, paint: GARDEN_PAINT[tone] }, end[0] - Math.sin(angle + turn) * size * 0.42, end[1] + Math.cos(angle + turn) * size * 0.42, angle + turn));
      }
    }
    garden.place(garden.sprite(id, pieces), group, layer, x, y, tilt);
    return;
  }
  const { petals, core } = headPetals(random, kind, radius, color);
  const heartPieces = core ? heart(random, core.radius, id, core.disc, core.dots) : [];
  const drawn = petals.map((petal, i) => petalPiece(petal, `${id}-${i}`));
  // Only the outer ring moves on its own; the inner petals ride on the heart.
  const free = !open ? 0 : open === "all" ? petals.length : Math.min(petals.length, kind === "sunburst" ? 11 : 7);
  for (let i = 0; i < free; i++) {
    const petal = petals[i];
    const name = garden.sprite(`${id}-${i}`, [petalPiece({ ...petal, angle: 0, inset: 0 }, `${id}-${i}`)]);
    const inset = petal.inset ?? 0;
    garden.place(name, group, layer, x + Math.sin(petal.angle + tilt) * inset, y - Math.cos(petal.angle + tilt) * inset, petal.angle + tilt);
  }
  const rest = [...drawn.slice(free), ...heartPieces];
  if (rest.length) garden.place(garden.sprite(free ? `${id}-heart` : id, rest), group, layer, x, y, tilt);
}

/** A point on the gently bent line of a stem, `t` from root to tip. */
function onStem(lean: number, sway: number, height: number, t: number): [number, number] {
  return [lean * t + sway * Math.sin(Math.PI * t), -height * t];
}

/** A plant standing at `x`, `y`: stem, leaves in pairs and a head, all swaying from the root. */
export function addPlant(
  garden: Garden,
  id: string,
  { x, y, height, head, radius, color, lean = 0, leaves = 3, stem = "leaf", open = false, merge = false, order = 0, layer }: {
    x: number;
    y: number;
    height: number;
    head: GardenHead;
    radius: number;
    color: GardenColor;
    lean?: number;
    leaves?: number;
    stem?: GardenColor;
    open?: boolean | "all";
    /** Stem and leaves become one picture. */
    merge?: boolean;
    order?: number;
    layer?: GardenLayer;
  },
) {
  const random = garden.random.fork(`${id}-plant`);
  const plant = garden.group(id, "plant", x, y, order);
  const sway = random.range(-0.07, 0.07) * height;
  const points = [0, 0.33, 0.66, 1].flatMap((t) => onStem(lean, sway, height, t).map(round));
  const width = Math.max(6, Math.min(26, height / 24));
  const stemSpec: CrayonSpec = { kind: "stem", points, width: round(width), taper: 0.55, seed: `${id}-stem`, paint: GARDEN_PAINT[stem] };
  const beside: CrayonSpec = { kind: "stem", points: points.map((value, i) => (i % 2 ? value : round(value + Math.sin(i) * width * 0.3))), width: round(width * 0.45), taper: 0.6, seed: `${id}-stem2`, paint: GARDEN_PAINT.deep };
  const foliage: GardenPiece[] = [piece(stemSpec), piece(beside, width * 0.32, 0)];
  if (!merge) garden.place(garden.sprite(`${id}-stem`, foliage), plant, "stem", x, y);

  for (let i = 0; i < leaves; i++) {
    const t = 0.08 + (i / Math.max(1, leaves)) * 0.55 + random.range(-0.04, 0.04);
    const [px, py] = onStem(lean, sway, height, t);
    const side = i % 2 === 0 ? -1 : 1;
    const length = Math.max(34, Math.min(Math.max(170, radius * 0.95), height * 0.34)) * random.range(0.8, 1.15) * (1 - t * 0.35);
    const tone: GardenColor = i % 3 === 2 ? "deep" : i % 3 === 1 ? "lime" : "leaf";
    const leaf: CrayonSpec = { kind: "leaf", length: round(length), width: round(length * random.range(0.42, 0.58)), bend: round(side * random.range(0.08, 0.22)), seed: `${id}-l${i}`, paint: GARDEN_PAINT[tone], vein: tone === "lime" ? "#145446" : "#8fcf8a" };
    const turn = side * random.range(0.55, 1.05);
    if (merge) foliage.push(piece(leaf, px, py, turn));
    else garden.place(garden.sprite(`${id}-l${i}`, [piece(leaf)]), plant, "leaf", x + px, y + py, turn);
  }
  if (merge) garden.place(garden.sprite(`${id}-foliage`, foliage), plant, "stem", x, y);

  const [tx, ty] = onStem(lean, sway, height, 1);
  addHead(garden, `${id}-head`, head, { x: x + tx, y: y + ty, radius, color, open, tilt: (lean / height) * 1.2, order, parent: plant, layer });
}

/** A tuft of blades fanning from one root, one of a few shared pictures. */
export function addTuft(garden: Garden, id: string, x: number, y: number, size: number, variant: number, layer: GardenLayer = "front") {
  const v = variant % 4;
  const tone = (["leaf", "deep", "lime", "teal"] as const)[v];
  const random = createRandom(`tuft-${v}`);
  const blades = 7;
  const pieces = Array.from({ length: blades }, (_, i) => {
    const angle = (i / (blades - 1) - 0.5) * 2.1 + random.range(-0.12, 0.12);
    const length = 100 * random.range(0.62, 1.05) * (1 - Math.abs(angle) * 0.2);
    const paint = GARDEN_PAINT[i % 3 === 1 ? (v === 3 ? "deep" : "leaf") : tone];
    return piece({ kind: "leaf", length: round(length), width: round(length * (v === 1 ? 0.42 : 0.26)), bend: round(angle * 0.12), seed: `t${v}-${i}`, paint }, (i - 3) * 6, 0, angle);
  });
  const group = garden.group(id, "plant", x, y);
  garden.place(garden.sprite(`tuft-${v}`, pieces), group, layer, x, y, 0, size / 100);
}

/** A low clump of broad round leaves behind the flowers, one of a few shared pictures. */
export function addBush(garden: Garden, id: string, x: number, y: number, size: number, variant: number) {
  const v = variant % 3;
  const random = createRandom(`bush-${v}`);
  const tones = ([["deep", "teal"], ["leaf", "lime"], ["teal", "deep"]] as const)[v];
  const pieces = [-1, 1, -0.55, 0.6, 0.04].map((lean, i) => {
    const length = 100 * random.range(0.72, 1.08) * (i === 4 ? 1.15 : 1);
    return piece({ kind: "leaf", length: round(length), width: round(length * random.range(0.42, 0.56)), bend: round(lean * 0.12), vein: i % 2 ? "#7accc2" : "#a8c94a", seed: `b${v}-${i}`, paint: GARDEN_PAINT[tones[i % 2]] }, lean * 14, 0, lean * 0.82 + random.range(-0.1, 0.1));
  });
  const group = garden.group(id, "plant", x, y);
  garden.place(garden.sprite(`bush-${v}`, pieces), group, "back", x, y, 0, size / 100);
}

/** The proof flower: one large open head on its stem, centered in the box. */
export function layoutFlower(width = 900, height = 1000, seed: string | number = "hero"): GardenScene {
  const garden = createGarden(seed);
  const radius = Math.min(width, height) * 0.36;
  addPlant(garden, "hero", { x: width * 0.47, y: height - 20, height: height * 0.56, head: "sunburst", radius, color: "orange", lean: width * 0.035, leaves: 3, open: "all" });
  addPlant(garden, "side", { x: width * 0.44, y: height - 16, height: height * 0.27, head: "bud", radius: radius * 0.36, color: "violet", lean: -width * 0.2, leaves: 2 });
  addTuft(garden, "foot-a", width * 0.36, height - 8, 150, 1);
  addTuft(garden, "foot-b", width * 0.6, height - 8, 120, 2);
  return garden.scene("flower", width, height, "#f8f3e7", { x: 0, y: 0, width: 0, height: 0 });
}
