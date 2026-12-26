/**
 * The `rain` scene: a bed that grows under falling water. Wide boxes keep the upper left for the
 * words and let the bed climb on the right; narrow boxes put the garden on top and the words below.
 * Every plant has a growing `order`, order 0 being the single bud that comes up first.
 */
import { addBush, addPlant, addTuft, createGarden, GARDEN_PAINT, type Garden, type GardenColor, type GardenHead } from "@/lib/garden/flowers";
import type { GardenPiece, GardenRect, GardenScene } from "@/lib/garden/types";

/** Below this width the narrow arrangement is used. */
export const RAIN_NARROW = 640;

type Bed = [x: number, height: number, head: GardenHead, radius: number, color: GardenColor, lean: number, order: number];

/** x as a share of the width; height and radius in pixels of the 1440 × 900 box. */
const WIDE: readonly Bed[] = [
  [0.03, 200, "daisy", 72, "orange", -16, 6],
  [0.105, 135, "cup", 74, "flame", 12, 9],
  [0.19, 188, "spike", 82, "violet", -8, 4],
  [0.27, 100, "berries", 54, "flame", 14, 11],
  [0.355, 196, "star", 70, "teal", -22, 7],
  [0.45, 132, "bud", 82, "violet", 8, 0],
  [0.535, 300, "cup", 112, "orange", -30, 2],
  [0.622, 452, "lily", 178, "violet", -26, 1],
  [0.69, 214, "daisy", 92, "sun", 14, 8],
  [0.778, 588, "sunburst", 166, "orange", 18, 3],
  [0.862, 322, "spike", 122, "teal", 30, 5],
  [0.925, 462, "daisy", 126, "violet", 20, 10],
  [0.975, 232, "pinwheel", 100, "flame", 4, 12],
  [0.83, 150, "berries", 70, "flame", -18, 13],
];

/** x as a share of the width; height and radius in pixels of a 360 × 470 garden. */
const NARROW: readonly Bed[] = [
  [0.05, 128, "daisy", 40, "orange", -8, 4],
  [0.18, 214, "spike", 58, "violet", -10, 2],
  [0.33, 66, "bud", 44, "violet", 4, 0],
  [0.45, 158, "cup", 56, "orange", -12, 3],
  [0.62, 288, "sunburst", 80, "orange", 4, 1],
  [0.76, 108, "star", 40, "teal", 10, 6],
  [0.89, 228, "daisy", 58, "violet", 6, 5],
  [0.985, 140, "pinwheel", 46, "flame", -6, 7],
];

/** A water drop with a pale glint, hanging from its tail: the pivot is the thin top end. */
function dropPieces(variant: number): GardenPiece[] {
  const [length, belly] = ([[42, 0.6], [52, 0.46], [32, 0.68]] as const)[variant % 3];
  const bend = variant === 1 ? 0.07 : -0.04;
  return [
    { spec: { kind: "petal", shape: "round", length, width: length * belly, wax: 1.6, bend, seed: `drop-${variant}`, paint: GARDEN_PAINT.sky }, x: 0, y: 0, rotation: Math.PI },
    { spec: { kind: "petal", shape: "fan", length: length * 0.34, width: length * belly * 0.2, wax: 2, seed: `glint-${variant}`, paint: { base: "#d9ecfb", strokes: ["#eef7ff", "#b9d8f4"] } }, x: -length * belly * 0.16, y: length * 0.48, rotation: Math.PI - 0.12 },
  ];
}

function addRain(garden: Garden, width: number, floor: number, copy: GardenRect, narrow: boolean) {
  const random = garden.random.fork("drops");
  for (let i = 0; i < 3; i++) garden.sprite(`drop-${i}`, dropPieces(i));
  // Columns of a jittered grid, so rain is even but never ruled.
  const from = narrow ? 8 : copy.x + copy.width + 40;
  const columns = narrow ? 7 : 10;
  const rows = 3;
  const top = narrow ? 8 : 20;
  const span = floor * (narrow ? 0.5 : 0.56);
  for (let c = 0; c < columns; c++) {
    for (let r = 0; r < rows; r++) {
      if (random.chance(narrow ? 0.4 : 0.22)) continue;
      const x = from + ((c + random.range(0.1, 0.9)) / columns) * (width - from - 10);
      const y = top + ((r + ((c * 0.37) % 1) + random.range(-0.2, 0.2)) / rows) * span;
      const group = garden.group(`drop-${c}-${r}`, "drop", x, y, c);
      garden.place(`drop-${random.int(0, 2)}`, group, "rain", x, y, random.range(0, 0.14), random.range(0.55, 1.15) * (narrow ? 0.66 : 1));
    }
  }
}

/** Droplets thrown up where water landed, in a crown around the point. */
function addSplash(garden: Garden, id: string, x: number, y: number, size: number) {
  const random = garden.random.fork(id);
  garden.sprite("bead", [{ spec: { kind: "petal", shape: "round", length: 17, width: 12, wax: 1.6, seed: "bead", paint: GARDEN_PAINT.sky }, x: 0, y: 0, rotation: 0 }]);
  const group = garden.group(id, "splash", x, y);
  for (const angle of [-1.62, -0.95, -0.22, 0.58, 1.02, 1.7]) {
    const reach = size * random.range(0.65, 1.55);
    // Turned so the round end leads, away from the hit.
    garden.place("bead", group, "rain", x + Math.sin(angle) * reach * 0.6, y - Math.cos(angle) * reach * 0.45, angle, random.range(0.5, 1.15) * (size / 44));
  }
  // Two broken arcs where the water spread.
  for (const [i, way] of [-1, 1].entries()) {
    const points = [0, 0, way * 16, -5, way * 34, -2, way * 46, 8];
    const name = garden.sprite(`ripple-${i}`, [{ spec: { kind: "stem", points, width: 7, taper: 0.35, wax: 2.4, seed: `ripple-${i}`, paint: GARDEN_PAINT.sky }, x: 0, y: 0, rotation: 0 }]);
    garden.place(name, group, "rain", x + way * size * 0.3, y + size * 0.5, 0, size / 52);
  }
}

/** Lays out the scene for a box. The same box and seed always give the same garden. */
export function layoutRain(width: number, height: number, seed: string | number = "rain"): GardenScene {
  const narrow = width < RAIN_NARROW;
  const garden = createGarden(seed);
  const copy: GardenRect = narrow
    ? { x: 20, y: Math.round(height * 0.638), width: width - 40, height: Math.round(height * 0.345) }
    : { x: Math.round(width * 0.06), y: Math.round(height * 0.13), width: Math.round(Math.min(470, width * 0.36)), height: Math.round(height * 0.47) };
  const floor = narrow ? Math.round(height * 0.594) : height - 22;
  const scale = narrow ? Math.min(width / 360, floor / 462) : Math.min(width / 1440, height / 900);
  const bed = narrow ? NARROW : WIDE;

  // Soil: long loose sweeps of dark wax, overlapping.
  const soil = garden.random.fork("soil");
  const sweeps = narrow ? 3 : 6;
  for (let i = 0; i < sweeps * 2; i++) {
    const front = i >= sweeps;
    const length = (width / sweeps) * 1.45;
    const x = ((i % sweeps) * width) / sweeps - length * soil.range(0.1, 0.28);
    const y = floor + (front ? 13 : -2) * (narrow ? 0.6 : 1) + soil.range(-3, 5);
    const thick = Math.round((front ? 38 : 40) * (narrow ? 0.55 : 1));
    const points = [0, 0, length * 0.34, soil.range(-12, 4), length * 0.68, soil.range(-8, 8), length, soil.range(-6, 6)].map(Math.round);
    const name = garden.sprite(`soil-${i}`, [
      { spec: { kind: "stem", points, width: thick, taper: 0.8, wax: narrow ? 4 : 7, seed: `soil-${i}`, paint: GARDEN_PAINT[front ? "deep" : i % 2 ? "leaf" : "teal"] }, x: 0, y: 0, rotation: 0 },
    ]);
    const group = garden.group(`soil-${i}`, "ground", x, y);
    garden.place(name, group, front ? "front" : "ground", x, y);
  }

  bed.forEach(([x, tall, head, radius, color, lean, order], i) => {
    addPlant(garden, `plant-${i}`, {
      x: x * width,
      y: floor,
      height: tall * scale,
      head,
      radius: radius * scale,
      color,
      lean: lean * scale,
      leaves: head === "bud" ? 2 : tall * scale > 250 ? 4 : 3,
      merge: tall * scale < 280,
      stem: color === "violet" && head === "lily" ? "deep" : "leaf",
      open: !narrow && (head === "lily" || head === "sunburst"),
      order,
    });
  });

  // Broad leaves at the back close the gaps in the thick side of the bed.
  const bushes = narrow ? [0.1, 0.52, 0.82] : [0.075, 0.6, 0.735, 0.83, 0.955];
  bushes.forEach((x, i) => addBush(garden, `bush-${i}`, x * width, floor + 4, (narrow ? 70 : i === 0 ? 105 : 160) * Math.max(0.6, scale), i));

  // Undergrowth between the stems, then a low fringe in front.
  const random = garden.random.fork("tufts");
  const tufts = narrow ? 8 : 15;
  for (let i = 0; i < tufts; i++) {
    const x = ((i + random.range(0.2, 0.8)) / tufts) * width;
    const tall = (narrow ? 52 : 92) * random.range(0.7, 1.2) * (x > width * 0.6 && !narrow ? 1.35 : 1);
    addTuft(garden, `tuft-${i}`, x, floor + (narrow ? 2 : 6), tall, i, i % 2 ? "front" : "leaf");
  }
  // Small flowers hugging the ground.
  const low = narrow ? 5 : 9;
  for (let i = 0; i < low; i++) {
    const x = ((i + random.range(0.25, 0.75)) / low) * width;
    const colors: GardenColor[] = ["orange", "violet", "sun", "teal", "flame"];
    addPlant(garden, `low-${i}`, {
      x,
      y: floor + (narrow ? 6 : 14),
      height: (narrow ? 28 : 54) * random.range(0.75, 1.3),
      head: i % 3 === 2 ? "star" : "daisy",
      radius: (narrow ? 15 : 26) * random.range(0.85, 1.2),
      color: colors[i % colors.length],
      lean: random.range(-10, 10),
      leaves: 1,
      merge: true,
      order: 13 + i,
      layer: "front",
    });
  }

  addRain(garden, width, floor, copy, narrow);
  const bud = bed.find((plant) => plant[2] === "bud");
  if (bud) addSplash(garden, "splash-bud", bud[0] * width + bud[5] * scale, floor - (bud[1] + bud[3] * 1.15) * scale, 44 * Math.max(0.62, scale));

  // A second hit, on the open cup under the thickest rain.
  const cup = bed.find((plant) => plant[2] === "cup" && plant[1] > 140);
  if (cup && !narrow) addSplash(garden, "splash-cup", cup[0] * width + cup[5] * scale, floor - (cup[1] + cup[3] * 1.2) * scale, 38 * Math.max(0.62, scale));

  return garden.scene("rain", width, height, "#f8f3e7", copy);
}
