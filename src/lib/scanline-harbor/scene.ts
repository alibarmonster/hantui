/**
 * A river port drawn only with horizontal strokes: layout and drawing for the scanline harbor.
 * Everything sits on rows 3 px apart; how thick and how broken a stroke is gives the shade.
 * No DOM beyond the 2D context it is handed.
 */

import { createRandom } from "@/lib/random";

/** Distance between strokes in CSS px. */
export const ROW = 3;

/** Where the tracked box is on its way. */
export type BoxStage = "sea" | "quay" | "stack" | "road";

export type Shade = "solid" | "dense" | "lines" | "light";

export interface StackedBox {
  /** Number painted into the search index. */
  number: number;
  /** Left edge in scene px. */
  x: number;
  /** Top edge in scene px. */
  y: number;
  shade: Shade;
}

export interface Stack {
  /** Letter used in the hover count and the label. */
  name: string;
  boxes: StackedBox[];
  left: number;
  right: number;
  top: number;
}

export interface CraneSpot {
  /** Middle of the mast. */
  x: number;
  /** Height of the level jib. */
  tipY: number;
  /** Ends of the jib; the trolley runs between them. */
  left: number;
  right: number;
}

export interface HarborLayout {
  width: number;
  height: number;
  narrow: boolean;
  /** How far the view may slide either way; the scene is drawn that much wider. */
  margin: number;
  /** Top of the quays. */
  ground: number;
  /** Far end of the river. */
  horizon: number;
  /** River edges. The left one is off screen in the narrow layout. */
  quayLeft: number;
  quayRight: number;
  boxWidth: number;
  boxHeight: number;
  ship: { x: number; half: number; hull: number; waterline: number; tiers: number };
  /** The crane that carries the tracked box. */
  crane: CraneSpot;
  /** A second crane with a load of its own. */
  idle: CraneSpot | null;
  truck: { x: number; bedY: number; width: number };
  stacks: Stack[];
  /** Top-left corner of the tracked box at each stage. */
  spots: Record<BoxStage, { x: number; y: number }>;
  /** How far the truck pulls forward with the box on its bed. */
  drive: number;
}

export interface HarborColors {
  ink: string;
  highlight: string;
  paper: string;
}

const snap = (v: number) => Math.round(v / ROW) * ROW;

export interface LayoutRequest {
  width: number;
  height: number;
  /** Top of the space left for the scene; cranes stay below it. */
  top: number;
  /** Number of the tracked box, so no stacked box repeats it. */
  tracked: number;
  seed: number | string;
}

export function makeLayout({ width, height, top, tracked, seed }: LayoutRequest): HarborLayout {
  const narrow = width < 600;
  const compact = width < 900;
  const random = createRandom(`harbor:${seed}`);
  const ground = snap(height - (narrow ? 48 : 66));
  const boxWidth = narrow ? 30 : Math.round(Math.min(60, Math.max(44, width * 0.047)));
  const boxHeight = narrow ? 18 : 24;
  const pitch = boxHeight + ROW;
  const step = boxWidth + ROW;
  const margin = Math.round(width * (narrow ? 0.14 : 0.18));
  const quayLeft = narrow ? -margin - 40 : Math.round(width * (compact ? 0.27 : 0.355));
  const quayRight = Math.round(width * (narrow ? 0.39 : compact ? 0.52 : 0.588));
  const tipY = snap(Math.max(top + 45, ground - (narrow ? 180 : 246)));
  const ship = {
    x: narrow ? Math.round(width * 0.225) : Math.round((quayLeft + quayRight) / 2) + 6,
    half: narrow ? 40 : Math.round(Math.min(92, Math.max(58, width * 0.076))),
    hull: narrow ? 30 : 48,
    waterline: snap(ground + (narrow ? 6 : 12)),
    tiers: narrow ? 1 : 2,
  };

  // Along the right quay: the crane, the spot where a box is set down, the road, then the stacks.
  const px = quayRight + (narrow ? 14 : 32);
  const quayX = px + (narrow ? 32 : compact ? 46 : 54);
  const truck = { x: quayX + Math.ceil(boxWidth / 2) + (narrow ? 72 : 14), bedY: ground - (narrow ? 12 : 18), width: boxWidth + (narrow ? 14 : 24) };
  const drive = narrow ? 6 : 18;
  // On phones the stack stands between the set-down spot and the truck, which waits at the edge.
  const start = narrow ? quayX + Math.ceil(boxWidth / 2) + 5 : truck.x + truck.width + (compact ? 40 : 46);

  let number = 300;
  const nextNumber = () => {
    number += 1;
    if (number === tracked) number += 1;
    return number;
  };
  const shade = (): Shade => {
    const roll = random.next();
    return roll < 0.32 ? "solid" : roll < 0.68 ? "dense" : roll < 0.9 ? "lines" : "light";
  };
  // No stack may reach above the height the crane carries its box at.
  const room = Math.max(1, Math.floor((ground - tipY - boxHeight - 36) / pitch));
  const stacks: Stack[] = [];
  const addStack = (name: string, columns: readonly { x: number; count: number }[]) => {
    const boxes: StackedBox[] = [];
    for (const column of columns) {
      for (let level = 0; level < column.count; level++) {
        boxes.push({ number: nextNumber(), x: column.x + (level % 3 === 2 ? 2 : 0), y: ground - (level + 1) * pitch + ROW, shade: shade() });
      }
    }
    if (!boxes.length) return;
    stacks.push({
      name,
      boxes,
      left: Math.min(...boxes.map((box) => box.x)),
      right: Math.max(...boxes.map((box) => box.x)) + boxWidth,
      top: Math.min(...boxes.map((box) => box.y)),
    });
  };

  const heights = (narrow ? [4, 5] : compact ? [4, 5] : [4, 5, 6]).map((count) => Math.min(count, Math.max(1, room - 1)));
  addStack(
    "B",
    heights.map((count, i) => ({ x: start + i * step, count })),
  );
  // More boxes further along, revealed when the view slides.
  const far: { x: number; count: number }[] = [];
  for (let x = narrow ? truck.x + truck.width + 40 : start + heights.length * step, i = 0; x < width + margin; x += step, i++) {
    far.push({ x, count: Math.min([6, 5, 7, 4][i % 4], room + 1) });
  }
  addStack("C", far);

  const leftPivot = narrow ? 0 : quayLeft - 34;
  if (!narrow) {
    const columns: { x: number; count: number }[] = [];
    const counts = [3, 4, 6, 5, 6, 8, 7, 8, 6, 7, 8, 6];
    for (let i = 0; ; i++) {
      const x = leftPivot - 22 - (i + 1) * step;
      if (x + boxWidth < -margin) break;
      columns.push({ x, count: Math.min(counts[i % counts.length], room + 2) });
    }
    addStack("A", columns);
  }

  const shipSlot = { x: ship.x - boxWidth / 2, y: snap(ship.waterline - ship.hull - ship.tiers * (boxHeight * 0.75 + ROW) - boxHeight) };
  const spots: HarborLayout["spots"] = {
    sea: shipSlot,
    quay: { x: quayX - boxWidth / 2, y: ground - boxHeight },
    stack: { x: start + step, y: ground - ((heights[1] ?? 0) + 1) * pitch + ROW },
    road: { x: truck.x + 6, y: truck.bedY - boxHeight },
  };

  return {
    width,
    height,
    narrow,
    margin,
    ground,
    horizon: snap(ground - (narrow ? 51 : 78)),
    quayLeft,
    quayRight,
    boxWidth,
    boxHeight,
    ship,
    crane: { x: px, tipY, left: ship.x - (narrow ? 30 : 62), right: Math.max(truck.x + drive + truck.width, start + step + boxWidth) + (narrow ? 2 : 24) },
    idle: narrow ? null : { x: leftPivot, tipY: snap(tipY + 27), left: leftPivot - width * 0.17, right: leftPivot + width * (compact ? 0.08 : 0.11) },
    truck,
    stacks,
    spots,
    drive,
  };
}

/* ------------------------------------------------------------------------------------ strokes */

/** One stroke on the row that holds `y`. */
function stroke(ctx: CanvasRenderingContext2D, x0: number, x1: number, y: number, weight: number) {
  if (x1 > x0) ctx.fillRect(x0, y, x1 - x0, weight);
}

/** A broken stroke: `on` px of ink, `off` px of paper. */
function dashes(ctx: CanvasRenderingContext2D, x0: number, x1: number, y: number, weight: number, on: number, off: number, shift = 0) {
  const period = on + off;
  if (period <= 0) return;
  for (let x = x0 - (((shift % period) + period) % period); x < x1; x += period) {
    const a = Math.max(x0, x);
    const b = Math.min(x1, x + on);
    if (b > a) ctx.fillRect(a, y, b - a, weight);
  }
}

/** A box seen end on: paper behind it, then its strokes. `ctx.fillStyle` is left as the ink. */
export function drawBox(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, shade: Shade, ink: string, paper: string) {
  ctx.fillStyle = paper;
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = ink;
  const count = Math.max(1, Math.round(h / ROW));
  for (let k = 0; k < count; k++) {
    const row = y + k * ROW;
    const edge = k === 0 || k === count - 1;
    if (shade === "solid") stroke(ctx, x, x + w, row, edge || k % 2 === 0 ? 2.8 : 2);
    else if (shade === "dense") {
      if (edge) stroke(ctx, x, x + w, row, 2.4);
      else dashes(ctx, x, x + w, row, 2.2, 6, 1.5, k % 2 ? 3 : 0);
    } else if (shade === "lines") {
      if (edge || k % 2 === 0) stroke(ctx, x, x + w, row, 1.9);
    } else if (edge) stroke(ctx, x, x + w, row, 1.6);
    else if (k % 2 === 0) dashes(ctx, x, x + w, row, 1.2, 9, 2.5, k);
  }
  if (shade === "solid") {
    // Corrugation: small nicks of paper in a regular grid.
    ctx.fillStyle = paper;
    for (let k = 2; k < count - 1; k += 2) dashes(ctx, x + 3, x + w - 2, y + k * ROW + 0.6, 1.4, 1.6, 4.4);
    ctx.fillStyle = ink;
  }
}

/** Mast, level jib with its ties, cab, the trolley at `tipX` and the cable down to the hook. */
export function drawCrane(ctx: CanvasRenderingContext2D, layout: HarborLayout, crane: CraneSpot, tipX: number, hookX: number, hookY: number, colors: HarborColors) {
  const { ground, narrow } = layout;
  const { x, tipY, left, right } = crane;
  const s = narrow ? 0.72 : 1;
  ctx.fillStyle = colors.ink;
  // Foot: a stepped plinth.
  for (let i = 0; i < 6; i++) stroke(ctx, x - (9 + i * 2.4) * s, x + (9 + i * 2.4) * s, ground - (6 - i) * ROW, 2.4);
  // Mast: two legs with a rung every fourth row.
  const foot = ground - 6 * ROW;
  for (let y = tipY + 3 * ROW, k = 0; y < foot; y += ROW, k++) {
    stroke(ctx, x - 9 * s, x - 3.5 * s, y, 2.4);
    stroke(ctx, x + 3.5 * s, x + 9 * s, y, 2.4);
    if (k % 4 === 2) stroke(ctx, x - 3.5 * s, x + 3.5 * s, y, 1.6);
  }
  // The jib: a heavy chord, a light one, and posts between them.
  stroke(ctx, left, right, tipY, 2.9);
  dashes(ctx, left, right, tipY + ROW, 2.2, 3, 9);
  stroke(ctx, left, right, tipY + 2 * ROW, 2);
  // Peak and the ties, laid as short strokes that step down to the jib.
  const peak = snap(tipY - 36 * s);
  for (let y = peak; y < tipY; y += ROW) stroke(ctx, x - 3.5 * s, x + 3.5 * s, y, 2.4);
  for (const end of [left + (x - left) * 0.14, right - (right - x) * 0.14]) {
    const count = Math.max(3, Math.min(7, Math.round(Math.abs(end - x) / 40)));
    const half = Math.min(11, Math.abs(end - x) / count / 2.6);
    for (let i = 1; i <= count; i++) {
      const t = i / (count + 0.6);
      const at = x + (end - x) * t;
      stroke(ctx, at - half, at + half, snap(peak + (tipY - peak) * t), 2.6);
    }
  }
  // Counterweight, under the short end of the jib.
  const short = x - left < right - x ? left : right;
  const weight = short === left ? left : right - 20 * s;
  for (let i = 3; i < 7; i++) stroke(ctx, weight, weight + 20 * s, tipY + i * ROW, 2.7);
  // Cab under the jib, with a window.
  for (let i = 3; i < 9; i++) stroke(ctx, x - 14 * s, x + 14 * s, tipY + i * ROW, 2.7);
  ctx.fillStyle = colors.paper;
  ctx.fillRect(x - 10 * s, tipY + 4 * ROW, 9 * s, 8);
  // Trolley, cable and hook block.
  ctx.fillStyle = colors.ink;
  stroke(ctx, tipX - 11 * s, tipX + 11 * s, tipY + 3 * ROW, 2.8);
  const length = hookY - tipY;
  for (let y = tipY + 4 * ROW; y < hookY; y += ROW) {
    const at = tipX + ((hookX - tipX) * (y - tipY)) / (length || 1);
    ctx.fillRect(at - 1.5, y, 3, 2.2);
  }
  stroke(ctx, hookX - 5, hookX + 5, hookY - ROW, 2.6);
  stroke(ctx, hookX - layout.boxWidth * 0.4, hookX + layout.boxWidth * 0.4, hookY, 2.8);
}

/** Far bank, quays, road and every stacked box. Nothing here moves. */
export function drawStatic(ctx: CanvasRenderingContext2D, layout: HarborLayout, colors: HarborColors, seed: number | string) {
  const { width, height, margin, ground, horizon, quayLeft, quayRight, narrow, boxWidth, boxHeight } = layout;
  const random = createRandom(`bank:${seed}`);
  ctx.fillStyle = colors.ink;

  // Far bank: sheds and trees as a few pale strokes.
  const from = Math.max(-margin, quayLeft);
  for (let x = from + 6; x < quayRight - 20; ) {
    const w = random.int(narrow ? 14 : 22, narrow ? 34 : 58);
    const rows = random.int(1, narrow ? 3 : 5);
    for (let k = 0; k < rows; k++) {
      const inset = k === rows - 1 ? random.int(3, 7) : 0;
      dashes(ctx, x + inset, Math.min(quayRight - 6, x + w - inset), horizon - (k + 1) * ROW * 2, 1.5, 8, 2, k * 3);
    }
    x += w + random.int(5, 16);
  }
  dashes(ctx, from + 10, quayRight - 14, horizon - ROW, 1.6, 46, 5);
  // Quay walls: heavy strokes with a fender line, notched like masonry.
  const wall = (x0: number, x1: number, edge: "left" | "right") => {
    for (let y = ground, k = 0; y < height; y += ROW, k++) {
      if (k === 1) continue;
      if (k < 4) stroke(ctx, x0, x1, y, 2.6);
      else dashes(ctx, x0, x1, y, 2.3, 22, 2, Math.floor((k - 4) / 3) % 2 ? 12 : 0);
    }
    // Fenders hang on the river side.
    const fx = edge === "left" ? x1 : x0 - 7;
    for (let y = ground + ROW * 5; y < height - ROW * 8; y += ROW) stroke(ctx, fx, fx + 7, y, y % (ROW * 4) === 0 ? 2.8 : 1.4);
  };
  if (quayLeft > -margin) wall(-margin, quayLeft, "left");
  wall(quayRight, width + margin, "right");

  for (const stack of layout.stacks) for (const box of stack.boxes) drawBox(ctx, box.x, box.y, boxWidth, boxHeight, box.shade, colors.ink, colors.paper);
}

/** The river: broken strokes that grow longer and heavier toward the viewer and drift with `time`. */
export function drawWater(ctx: CanvasRenderingContext2D, layout: HarborLayout, colors: HarborColors, time: number) {
  const { margin, horizon, height, quayLeft, quayRight, ship } = layout;
  const x0 = Math.max(-margin, quayLeft);
  const x1 = quayRight;
  ctx.fillStyle = colors.ink;
  const rows = Math.max(1, Math.round((height - horizon) / ROW));
  for (let k = 0; k < rows; k++) {
    const depth = k / rows;
    if (depth < 0.3 && k % 2) continue;
    const y = horizon + k * ROW;
    const h = Math.imul(k + 11, 2654435761) >>> 0;
    const period = 18 + depth * 46 + (h % 17);
    const on = period * (0.22 + depth * 0.5);
    const weight = depth < 0.3 ? 0.9 : depth < 0.66 ? 1.3 : 2.1;
    const way = h & 64 ? 1 : -1;
    // Above the quays each row stops short by its own amount, so the river has no ruled edge.
    const above = y < layout.ground;
    const from = above ? x0 + ((h >>> 8) % 34) : x0;
    const to = above ? x1 - ((h >>> 16) % 34) : x1;
    dashes(ctx, from, to, y, weight, on, period - on, way * time * (3 + depth * 11) + (h % 101));
  }
  // The ship's reflection: short, broken and heavier than the water around it.
  for (let k = 1; k < 9; k++) {
    const y = ship.waterline + k * ROW;
    if (y >= height) break;
    const half = ship.half * (0.78 - k * 0.055);
    const sway = Math.round(Math.sin(time * 1.6 + k * 1.1) * 3);
    dashes(ctx, ship.x - half + sway, ship.x + half + sway, y, 2.2, 14 - k, 3 + k, k * 5);
  }
}

/** A river freighter coming toward us, with its deck load, wheelhouse and mast. `dy` is the swell. */
export function drawShip(ctx: CanvasRenderingContext2D, layout: HarborLayout, colors: HarborColors, dy: number) {
  const { ship, boxWidth, boxHeight, narrow } = layout;
  const { x, half, hull, tiers } = ship;
  const waterline = ship.waterline + dy;
  const deck = waterline - hull;
  const tierHeight = boxHeight * 0.75;
  const loadTop = deck - tiers * (tierHeight + ROW);

  // Wheelhouse behind the load, with a band of windows.
  const houseHalf = half * 0.5;
  const houseTop = snap(loadTop - (narrow ? 18 : 30));
  ctx.fillStyle = colors.paper;
  ctx.fillRect(x - houseHalf, houseTop, houseHalf * 2, deck - houseTop);
  ctx.fillStyle = colors.ink;
  stroke(ctx, x - houseHalf - 6, x + houseHalf + 6, houseTop, 2.8);
  for (let y = houseTop + ROW, k = 0; y < deck; y += ROW, k++) {
    if (k === 2 || k === 3) dashes(ctx, x - houseHalf, x + houseHalf, y, 2.4, 4, 5);
    else stroke(ctx, x - houseHalf, x + houseHalf, y, 1.9);
  }
  // Mast with two yards.
  for (let y = houseTop - (narrow ? 18 : 30); y < houseTop; y += ROW) stroke(ctx, x - 1.5, x + 1.5, y, 2.4);
  stroke(ctx, x - half * 0.3, x + half * 0.3, houseTop - (narrow ? 12 : 21), 2.4);
  stroke(ctx, x - half * 0.16, x + half * 0.16, houseTop - (narrow ? 18 : 30), 2.4);

  // Deck load.
  const across = 3;
  const cw = (half * 2 - 10) / across;
  const shades: readonly Shade[] = ["lines", "solid", "dense", "solid", "lines", "light"];
  for (let tier = 0; tier < tiers; tier++) {
    for (let col = 0; col < across; col++) {
      if (tier === tiers - 1 && tiers > 1 && col === 2) continue;
      drawBox(ctx, x - half + 5 + col * cw, snap(deck - (tier + 1) * (tierHeight + ROW) + ROW) , cw - 3, tierHeight, shades[(tier * across + col) % shades.length], colors.ink, colors.paper);
    }
  }
  // Deck rail and posts.
  ctx.fillStyle = colors.ink;
  stroke(ctx, x - half - 10, x + half + 10, deck, 2.8);
  stroke(ctx, x - half - 10, x - half - 7, deck - ROW, 3);
  stroke(ctx, x + half + 7, x + half + 10, deck - ROW, 3);
  // Hull: flared at the deck, tucked at the water, with a paper stem line down the middle.
  const rows = Math.round(hull / ROW);
  for (let k = 1; k <= rows; k++) {
    const t = k / rows;
    const wide = half + 8 - (half * 0.46) * t ** 1.7;
    const y = snap(deck + k * ROW);
    ctx.fillStyle = colors.paper;
    ctx.fillRect(x - wide - 2, y, wide * 2 + 4, ROW);
    ctx.fillStyle = colors.ink;
    const weight = k === 2 ? 1 : k % 2 ? 2.8 : 2.3;
    stroke(ctx, x - wide, x - 2, y, weight);
    stroke(ctx, x + 2, x + wide, y, weight);
  }
  // Anchor eyes and the bow wave.
  ctx.fillStyle = colors.paper;
  ctx.fillRect(x - half * 0.52, deck + ROW * 4, 7, 5);
  ctx.fillRect(x + half * 0.52 - 7, deck + ROW * 4, 7, 5);
  ctx.fillStyle = colors.ink;
  stroke(ctx, x - half * 0.86, x - half * 0.5, waterline + ROW, 2.6);
  stroke(ctx, x + half * 0.5, x + half * 0.86, waterline + ROW, 2.6);
}

/** A truck facing right on the quay; `drive` moves it along the road. */
export function drawTruck(ctx: CanvasRenderingContext2D, layout: HarborLayout, colors: HarborColors, drive: number) {
  const { truck, ground, narrow } = layout;
  const x = truck.x + drive;
  const s = narrow ? 0.7 : 1;
  ctx.fillStyle = colors.ink;
  const bed = truck.bedY;
  stroke(ctx, x, x + truck.width - 6, bed, 2.8);
  stroke(ctx, x, x + truck.width - 6, bed + ROW, 2.2);
  const cab = x + truck.width - 4;
  const cabTop = bed - snap(27 * s);
  ctx.fillStyle = colors.paper;
  ctx.fillRect(cab - 1, cabTop - 1, 30 * s + 2, bed - cabTop + ROW * 2);
  ctx.fillStyle = colors.ink;
  for (let y = cabTop, k = 0; y <= bed + ROW; y += ROW, k++) {
    const nose = k < 3 ? 20 * s : 30 * s;
    stroke(ctx, cab, cab + nose, y, 2.6);
  }
  ctx.fillStyle = colors.paper;
  ctx.fillRect(cab + 7 * s, cabTop + ROW * 1.5, 11 * s, 9 * s);
  ctx.fillStyle = colors.ink;
  const wheel = (at: number) => {
    const rows = Math.max(3, Math.round((ground - bed - ROW * 2) / ROW));
    for (let k = 0; k < rows; k++) {
      const t = (k + 0.5) / rows;
      const half = 7 * s * Math.sin(Math.PI * (0.18 + t * 0.64));
      stroke(ctx, at - half, at + half, ground - (rows - k) * ROW, 2.6);
    }
  };
  wheel(x + 9 * s);
  wheel(x + 25 * s);
  wheel(cab + 18 * s);
}

/** The road under the truck and the last strokes of water in front of everything. */
export function drawFront(ctx: CanvasRenderingContext2D, layout: HarborLayout, colors: HarborColors) {
  const { width, height, margin } = layout;
  ctx.fillStyle = colors.ink;
  const rows = layout.narrow ? 5 : 8;
  ctx.fillStyle = colors.paper;
  ctx.fillRect(-margin, height - rows * ROW - ROW, width + margin * 2, ROW);
  ctx.fillStyle = colors.ink;
  for (let k = 0; k < rows; k++) stroke(ctx, -margin, width + margin, height - (rows - k) * ROW, k === 0 ? 1.6 : k === 1 ? 2.2 : 2.6);
}

/** Box by number, with the stack it stands in. */
export function findBox(layout: HarborLayout, number: number): { box: StackedBox; stack: Stack } | null {
  for (const stack of layout.stacks) {
    const box = stack.boxes.find((item) => item.number === number);
    if (box) return { box, stack };
  }
  return null;
}
