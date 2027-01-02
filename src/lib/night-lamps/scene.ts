/**
 * Composes one moment of the night lamp row into a flat buffer of color numbers: the sky and
 * dawn, the dithered cones of light, then each lamp with its work. No DOM, so a picture can be
 * printed anywhere.
 */

import { Art, clamp01 } from "@/lib/dot-pictograms/art";
import { bayerThreshold } from "@/lib/glyph/bayer";
import { hashSeed, mulberry32 } from "@/lib/random";
import {
  DESIGN_HEIGHT,
  DESIGN_WIDTH,
  DESK_Y,
  drawBulb,
  drawCard,
  drawCord,
  drawLamp,
  drawNamePlate,
  drawPlate,
  drawWork,
  LAMP_X,
  RIM_Y,
  TONE,
  type LampProp,
  type LampState,
} from "@/lib/night-lamps/objects";

export { CORD_X, CORD_Y, DESIGN_HEIGHT, DESIGN_WIDTH, HEADROOM, TONE, type LampProp, type LampState } from "@/lib/night-lamps/objects";

export interface LampDesk {
  /** "you" is the desk with a name plate instead of work. */
  kind: "agent" | "you";
  /** What lies on the desk; ignored for "you". */
  prop: LampProp;
  state: LampState;
  /** Column of the middle of this desk, in cells. */
  center: number;
  /** How brightly the lamp burns, 0 to 1. */
  level: number;
  /** True once the light has turned red. */
  red: boolean;
  /** 0 to 1: the cone opens wider while the lamp is looked at. */
  spread: number;
  /** 0 to 1: how far this desk steps back while another is looked at. */
  dim: number;
  /** Seconds of work, for the moving object. */
  time: number;
  /** Sideways swing of the head, in design units. */
  swing: number;
  /** 0 to 1: how far the cord is pulled down. */
  pull: number;
  /** False holds a still pose. */
  moving: boolean;
}

export interface LampScene {
  cols: number;
  rows: number;
  /** Cells per design unit. */
  scale: number;
  desks: readonly LampDesk[];
  /** 0 is night, 1 is morning. */
  dawn: number;
}

const { dim: DIM, shade: SHADE, mid: MID, bright: BRIGHT } = TONE;

/** One step darker, for cold lamps and desks that step back. */
const COLD = [0, DIM, DIM, SHADE, MID, MID, BRIGHT, TONE.alertDim, TONE.alertDim];
/** The same picture under a red bulb. */
const RED = [0, DIM, TONE.alertDim, TONE.alertDim, TONE.alert, TONE.alert, TONE.glow, TONE.alertDim, TONE.alert];

/** The sky: a thin field of dots that warms from the desk upward as morning comes. */
function sky(out: Uint8Array, cols: number, rows: number, dawn: number) {
  const reach = dawn * rows * 1.25;
  for (let y = 0; y < rows; y++) {
    // Nothing at the very top, so the field has no edge against the page above it.
    const field = 0.2 * clamp01((y / rows) * 1.8 - 0.12);
    const light = clamp01((reach - (rows - 1 - y)) / (rows * 0.75)) * 3;
    const step = Math.floor(light);
    for (let x = 0; x < cols; x++) {
      const at = y * cols + x;
      let color = bayerThreshold(x, y, 8) < field ? DIM : 0;
      if (light > 0) {
        const level = step + (light - step > bayerThreshold(x, y, 4) ? 1 : 0);
        if (level > 0) color = TONE.dawnLow + Math.min(3, level) - 1;
      }
      out[at] = color;
    }
  }
  // A few stars, which the morning puts out one by one.
  const random = mulberry32(hashSeed("night-lamp-row"));
  const count = Math.round(cols / 9);
  for (let k = 0; k < count; k++) {
    const x = Math.floor(random() * cols);
    const y = Math.floor(random() * random() * rows * 0.6);
    const faint = random() < 0.55;
    if (random() >= dawn) out[y * cols + x] = faint ? MID : TONE.cream;
  }
}

/** The cone under a lamp and the pool where it lands. */
function light(out: Uint8Array, scene: LampScene, desk: LampDesk, top: number) {
  const { cols, rows, scale } = scene;
  // A lamp being looked at shines up, unless it is out.
  const level = (desk.level > 0.05 ? Math.max(desk.level, desk.spread * 0.9) : desk.level) * (1 - desk.dim * 0.5);
  if (level <= 0.03) return;
  const ramp = desk.red ? [0, DIM, TONE.alertDim, TONE.alertDim, TONE.alert] : [0, DIM, SHADE, MID, BRIGHT];
  const foot = 27 + desk.spread * 13;
  const reach = Math.ceil((foot + 8) * scale);
  const y0 = Math.max(0, Math.floor(top + RIM_Y * scale));
  const y1 = Math.min(rows, Math.ceil(top + DESIGN_HEIGHT * scale));
  for (let j = y0; j < y1; j++) {
    const y = (j + 0.5 - top) / scale;
    const down = clamp01((y - RIM_Y) / (DESK_Y - RIM_Y));
    const half = 11 + desk.spread * 3 + (foot - 11 - desk.spread * 3) * down + desk.swing * down * 0.6;
    const middle = desk.center + desk.swing * (1 - down) * scale;
    const pool = ((y - DESK_Y + 0.5) / 5) ** 2;
    for (let i = Math.max(0, Math.floor(middle - reach)); i < Math.min(cols, Math.ceil(middle + reach)); i++) {
      const dx = (i + 0.5 - middle) / scale;
      const across = Math.abs(dx) / half;
      // A soft edge on the cone, and a brighter heart just under the bulb.
      let strength = across < 1.12 ? clamp01((1.12 - across) * 3.6) * (3.25 - down * 1.15 + clamp01(1 - down * 3.4) * 0.7 - across * 0.35) : 0;
      const spot = (dx / (foot + 5)) ** 2 + pool;
      if (spot < 1) strength = Math.max(strength, 2.2 + (1 - spot) * 1.8);
      strength *= 0.35 + level * 0.65;
      if (strength <= 0.04) continue;
      const step = Math.floor(strength);
      const index = Math.min(4, step + (strength - step > bayerThreshold(i, j, 4) ? 1 : 0));
      const color = ramp[index];
      const at = j * cols + i;
      // The light never paints a darker dot over a brighter neighbor's cone.
      if (color && (out[at] >= TONE.dawnLow ? index > 1 : color > out[at])) out[at] = color;
    }
  }
}

/** How much larger than the lamp the work is printed, around the middle of the desk. */
const WORK_SIZE = 1.18;
const WORK_X = 23;

/** A dark dot around every shape, so that it stands clear of the light behind it. */
function outline(art: Art) {
  const { cols, rows, color } = art.buffer;
  const solid = color.slice();
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const at = j * cols + i;
      if (solid[at]) continue;
      if ((i > 0 && solid[at - 1]) || (i < cols - 1 && solid[at + 1]) || (j > 0 && solid[at - cols]) || (j < rows - 1 && solid[at + cols])) color[at] = DIM;
    }
  }
}

/** Copies a desk's drawing into the scene, taking light away as the lamp demands. */
function print(out: Uint8Array, scene: LampScene, part: Art, x: number, cold: number, red: boolean) {
  const { cols, rows } = scene;
  const { color } = part.buffer;
  const width = part.buffer.cols;
  for (let j = 0; j < part.buffer.rows && j < rows; j++) {
    for (let i = 0; i < width; i++) {
      let tone = color[j * width + i];
      const column = x + i;
      if (!tone || column < 0 || column >= cols) continue;
      if (red) tone = RED[tone] ?? tone;
      // Two passes of the threshold: above 1 every dot is a step darker, above 2 two steps.
      const threshold = bayerThreshold(column, j, 4);
      if (cold > threshold) tone = COLD[tone] ?? tone;
      if (cold - 1 > threshold) tone = COLD[tone] ?? tone;
      out[j * cols + column] = tone;
    }
  }
}

/** Writes the whole scene into `out`, which holds `cols * rows` color numbers. */
export function composeScene(out: Uint8Array, scene: LampScene): void {
  const { cols, rows, scale, desks } = scene;
  if (cols <= 0 || rows <= 0) return;
  sky(out, cols, rows, clamp01(scene.dawn || 0));
  const top = Math.round(rows - DESIGN_HEIGHT * scale);
  for (const desk of desks) light(out, scene, desk, top);
  // The desk edge, one dim line under everything.
  const edge = Math.min(rows - 1, Math.max(0, Math.round(top + DESK_Y * scale)));
  for (let x = 0; x < cols; x++) {
    if (out[edge * cols + x] <= DIM) out[edge * cols + x] = (x + edge) % 2 ? SHADE : DIM;
  }

  const width = Math.ceil((DESIGN_WIDTH + 16) * scale);
  for (const desk of desks) {
    const x = Math.round(desk.center - (LAMP_X + 8) * scale);
    const left = 8 * scale + (desk.center - (LAMP_X + 8) * scale - x);
    // One sheet per desk for the lamp's own layers, wiped between them.
    const part = new Art(width, rows, scale, left, top);
    const art = () => {
      part.buffer.color.fill(0);
      return part;
    };
    // 0 is fully lit; 1 is a lamp that is out.
    // Your own desk never goes fully black: it is where the eye comes back to.
    const cold = Math.min(desk.kind === "you" ? 0.75 : 1, clamp01((0.75 - desk.level) / 0.7)) + desk.dim * 0.85;

    const lamp = art();
    drawLamp(lamp, desk.swing);
    print(out, scene, lamp, x, cold, desk.red);

    if (desk.kind === "agent") {
      const grow = scale * WORK_SIZE;
      const work = new Art(width, rows, grow, left + WORK_X * (scale - grow), top + DESK_Y * (scale - grow));
      drawWork(work, desk.prop, desk.state, desk.time, desk.moving);
      outline(work);
      print(out, scene, work, x, cold, desk.red);
    }

    const accents = art();
    drawBulb(accents, desk.swing, desk.level * (1 - desk.dim * 0.6), desk.red);
    print(out, scene, accents, x, 0, false);

    const front = art();
    if (desk.kind === "agent") {
      drawCord(front, desk.swing, desk.pull);
      if (desk.state === "waiting") drawCard(front, desk.moving && Math.floor(desk.time * 1.2) % 2 ? 1 : 0);
      // A cold cord stays easy to find: it is the switch.
      print(out, scene, front, x, Math.min(0.55, cold), desk.red);
    } else {
      drawPlate(front);
      outline(front);
      print(out, scene, front, x, desk.dim * 0.85 + Math.min(0.4, cold), false);
      const plate = art();
      drawNamePlate(plate);
      print(out, scene, plate, x, desk.dim * 0.85, false);
    }
  }
}
