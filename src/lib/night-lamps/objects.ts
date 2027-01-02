/**
 * The drawings of the night lamp row: the lamp, its pull cord and the work that lies under it.
 * Everything is described in a 56 by 92 design box (the desk top is at y = 88, the middle of
 * the lamp at x = 28) and sampled onto dots by `Art`, so one drawing prints at any size.
 * Shapes are painted as if fully lit; `scene.ts` takes the light away again.
 */

import { Art, clamp01, dither, lerp, smooth, span, type Paint } from "@/lib/dot-pictograms/art";

/** What lies on a desk. */
export type LampProp = "letter" | "coins" | "sheet" | "calendar" | "parcel";

/** What the agent at a desk is doing. */
export type LampState = "working" | "waiting" | "done" | "off" | "error";

/** Color numbers of the row, from the darkest warm tone to the brightest. */
export const TONE = { dim: 1, shade: 2, mid: 3, bright: 4, glow: 5, cream: 6, alertDim: 7, alert: 8, dawnLow: 9, dawnMid: 10, dawnHigh: 11 } as const;

const { dim: DIM, shade: SHADE, mid: MID, bright: BRIGHT, glow: GLOW, cream: CREAM } = TONE;

export const DESIGN_WIDTH = 56;
export const DESIGN_HEIGHT = 92;
/** Dark air kept above the lamps, in design units. */
export const HEADROOM = 8;
/** Middle of the lamp head. */
export const LAMP_X = 28;
/** The desk top. */
export const DESK_Y = 88;
/** Where the shade ends and the light begins. */
export const RIM_Y = 23;
/** The pull cord hangs here; its knob rests at `CORD_Y`. */
export const CORD_X = 11.5;
export const CORD_Y = 43;

const POLE_X = 50;

/** Half width of the shade at a height between the collar and the rim. */
const shadeHalf = (y: number) => 5 + 15 * Math.sqrt(1 - (1 - clamp01((y - 10) / 12.4)) ** 2.1);

/** Polished metal: a bright stripe left of the middle, falling into shadow on both edges. */
const metal = (half: (y: number) => number, middle: number): Paint => (x, y, i, j) => {
  const u = (x - middle) / Math.max(1, half(y));
  if (u < -0.84) return dither(MID, SHADE, clamp01((-0.84 - u) * 5), i, j);
  if (u < -0.64) return dither(MID, BRIGHT, clamp01((u + 0.84) * 5), i, j);
  if (u < -0.42) return dither(BRIGHT, CREAM, clamp01(0.9 - Math.abs(u + 0.53) * 8), i, j);
  if (u < -0.08) return dither(BRIGHT, MID, clamp01((u + 0.42) * 3), i, j);
  if (u < 0.55) return dither(MID, SHADE, clamp01((u - 0.02) * 1.9), i, j);
  if (u < 0.82) return SHADE;
  return dither(SHADE, BRIGHT, clamp01((u - 0.84) * 5), i, j);
};

/** The shade, its arm, the pole and the foot. `x` swings the head; the foot never moves. */
export function drawLamp(art: Art, x: number) {
  const cx = LAMP_X + x;
  // The foot: a weighted disc with a lit top.
  art.rect(POLE_X - 7, 85.4, 14, 2.6, (px, _y, i, j) => dither(MID, SHADE, clamp01((px - POLE_X + 5) / 12), i, j), 1.2);
  art.ellipse(POLE_X, 85.4, 7, 2.2, (px, _y, i, j) => dither(BRIGHT, MID, clamp01((px - POLE_X + 6) / 12), i, j));
  art.ellipse(POLE_X - 2.4, 84.9, 3.6, 0.9, GLOW);
  art.rect(POLE_X - 2.4, 81.6, 4.8, 3.6, (px, _y, i, j) => dither(BRIGHT, SHADE, clamp01((px - POLE_X + 1) / 3), i, j), 0.8);
  // The pole and the arm that bends over to the shade.
  art.rect(POLE_X - 1, 17, 1.1, 66, GLOW);
  art.rect(POLE_X + 0.1, 17, 1.1, 66, MID);
  const steps = 14;
  let fromX: number = POLE_X;
  let fromY = 17;
  for (let k = 1; k <= steps; k++) {
    const t = k / steps;
    const u = 1 - t;
    const toX = u * u * POLE_X + 2 * u * t * (POLE_X - 2) + t * t * cx;
    const toY = u * u * 17 + 2 * u * t * -3 + t * t * 5.5;
    art.limb(fromX, fromY, 1.05, toX, toY, 1.05, (_x, py, i, j) => dither(BRIGHT, GLOW, clamp01((7 - py) / 5), i, j));
    fromX = toX;
    fromY = toY;
  }
  // A knuckle where the arm leaves the pole.
  art.ellipse(POLE_X + 0.1, 17.4, 2.2, 2.2, MID);
  art.ellipse(POLE_X - 0.5, 16.8, 1.1, 1.1, CREAM);

  // Collar and finial.
  art.rect(cx - 2.2, 4.6, 4.4, 3, (px, _y, i, j) => dither(BRIGHT, SHADE, clamp01((px - cx) / 2), i, j), 1);
  art.rect(cx - 5, 6.8, 10, 3.8, metal(() => 5, cx), 1.2);
  art.rect(cx - 5, 10, 10, 1, SHADE);
  // The dome.
  art.fill(cx - 21, 10.6, cx + 21, 22, (px, py) => py >= 10.6 && py <= 22 && Math.abs(px - cx) <= shadeHalf(py), metal(shadeHalf, cx));
  // A rolled rim that catches the light.
  art.rect(cx - 21.5, 21.2, 43, 2.2, (px, _y, i, j) => dither(GLOW, MID, clamp01((px - cx - 6) / 16), i, j), 1);
  art.rect(cx - 18, 21.2, 12, 1, CREAM);
}

/** What shows under the rim: a lit bulb, or the dark inside of a cold shade. Never dimmed. */
export function drawBulb(art: Art, x: number, level: number, red: boolean) {
  const cx = LAMP_X + x;
  const inside = (_x: number, py: number) => py >= RIM_Y - 0.2;
  if (level <= 0.06) {
    art.fill(cx - 17, RIM_Y, cx + 17, RIM_Y + 4, (px, py) => inside(px, py) && ((px - cx) / 17) ** 2 + ((py - RIM_Y) / 4) ** 2 <= 1, DIM);
    art.ellipse(cx, RIM_Y + 1.6, 4.2, 2, SHADE);
    art.rect(cx - 2, RIM_Y + 0.8, 2, 1, MID);
    return;
  }
  const strong = level > 0.6;
  const core = red ? TONE.alert : strong ? CREAM : GLOW;
  const halo = red ? TONE.alertDim : strong ? GLOW : BRIGHT;
  art.fill(cx - 17, RIM_Y, cx + 17, RIM_Y + 4, (px, py) => inside(px, py) && ((px - cx) / 17) ** 2 + ((py - RIM_Y) / 4) ** 2 <= 1, (px, _y, i, j) =>
    dither(halo, red ? TONE.alert : BRIGHT, clamp01((Math.abs(px - cx) - 9) / 8), i, j),
  );
  art.fill(cx - 12, RIM_Y, cx + 12, RIM_Y + 7, (px, py) => inside(px, py) && ((px - cx) / 11.5) ** 2 + ((py - RIM_Y) / 6.4) ** 2 <= 1, halo);
  art.fill(cx - 9, RIM_Y, cx + 9, RIM_Y + 6, (px, py) => inside(px, py) && ((px - cx) / 8.4) ** 2 + ((py - RIM_Y) / 5) ** 2 <= 1, core);
}

/** The pull cord with its knob; `pull` is how far down it is, 0 to 1. */
export function drawCord(art: Art, x: number, pull: number) {
  const cx = CORD_X + x * 0.4;
  const y = CORD_Y + pull * 6;
  art.line(CORD_X + x, RIM_Y, cx, y - 2, (_x, _y, i, j) => dither(BRIGHT, GLOW, 0.3, i, j));
  art.ellipse(cx, y, 2.1, 2.4, (px, py, i, j) => dither(GLOW, MID, clamp01((px - cx + (py - y)) / 3), i, j));
  art.dot(cx - 0.8, y - 0.8, CREAM);
}

/** A lit face: pale at the top left corner, dark toward the bottom right. */
const face = (x0: number, y0: number, w: number, h: number, high: number, body: number, low: number): Paint => (x, y, i, j) => {
  const t = ((x - x0) / w) * 0.45 + ((y - y0) / h) * 0.55;
  if (t < 0.45) return dither(body, high, clamp01((0.45 - t) * 2), i, j);
  return dither(body, low, clamp01((t - 0.5) * 1.6), i, j);
};

function envelope(art: Art, x: number, y: number, w: number, h: number) {
  art.poly([[x, y], [x + 3, y - 2.6], [x + w + 3, y - 2.6], [x + w, y]], SHADE);
  art.poly([[x + w, y], [x + w + 3, y - 2.6], [x + w + 3, y + h - 2.6], [x + w, y + h]], (_x, _y, i, j) => dither(SHADE, MID, 0.35, i, j));
  art.rect(x, y, w, h, face(x, y, w, h, GLOW, BRIGHT, MID));
  art.rect(x, y, w, 1, CREAM);
}

function flapLines(art: Art, x: number, y: number, w: number, h: number) {
  const mx = x + w / 2;
  const my = y + h * 0.58;
  art.limb(x, y, 0.75, mx, my, 0.75, SHADE);
  art.limb(x + w, y, 0.75, mx, my, 0.75, SHADE);
  art.line(x + 1, y + h - 1, x + w * 0.34, y + h * 0.48, MID);
  art.line(x + w - 1, y + h - 1, x + w * 0.66, y + h * 0.48, MID);
}

function letter(art: Art, t: number, done: boolean) {
  const x = 8;
  const w = 28;
  const h = 17;
  if (done) {
    // Three sealed letters, squared up.
    envelope(art, x + 0.5, 83, w, 5);
    envelope(art, x, 78.6, w, 5);
    envelope(art, x, 62, w, h - 1);
    flapLines(art, x, 62, w, h - 1);
    art.ellipse(x + w / 2, 71.6, 2.6, 2.6, CREAM);
    art.ellipse(x + w / 2, 71.6, 1.2, 1.2, SHADE);
    return;
  }
  const y = DESK_Y - h;
  const p = (t % 3.6) / 3.6;
  const drop = smooth(span(p, 0.08, 0.6));
  const close = smooth(span(p, 0.62, 0.8));
  const open = 1 - close;
  // The raised flap stands behind the letter.
  if (open > 0.02) art.poly([[x, y], [x + w / 2, y - 12 * open], [x + w, y]], face(x, y - 12, w, 12, BRIGHT, MID, SHADE));
  if (p < 0.62) {
    const fold = span(p, 0.26, 0.4);
    const sheet = lerp(17, 10.5, fold);
    const top = lerp(39, y + 1, drop);
    art.rect(x + 4, top, w - 8, Math.min(sheet, y + h - top - 2), face(x + 4, top, w - 8, sheet, CREAM, CREAM, GLOW));
    for (let k = 0; k < 3; k++) art.rect(x + 6.5, top + 2.6 + k * 2.8, k === 2 ? 9 : 14, 1, MID);
    if (fold > 0.2) art.rect(x + 4, top + sheet / 2 - 0.5, w - 8, 1, BRIGHT);
  }
  envelope(art, x, y, w, h);
  if (close > 0.02) {
    art.poly([[x + 0.5, y + 0.6], [x + w - 0.5, y + 0.6], [x + w / 2, y + 0.6 + h * 0.56 * close]], face(x, y, w, h, GLOW, GLOW, BRIGHT));
  }
  flapLines(art, x, y, w, h);
  if (p > 0.82) {
    art.ellipse(x + w / 2, y + h * 0.58, 2.6, 2.6, CREAM);
    art.ellipse(x + w / 2, y + h * 0.58, 1.1, 1.1, SHADE);
  }
}

const COIN = 3.4;

function coinStack(art: Art, x: number, count: number, rx: number) {
  if (count <= 0) return;
  // A dark gap keeps neighboring stacks apart.
  art.rect(x - rx - 1.1, DESK_Y - count * COIN - 1, rx * 2 + 2.2, count * COIN + 1, DIM, 1.5);
  for (let k = 0; k < count; k++) {
    const top = DESK_Y - (k + 1) * COIN;
    art.rect(x - rx, top, rx * 2, COIN, (px, py, i, j) => {
      if (py > top + COIN - 1.2) return DIM;
      const u = (px - x) / rx;
      if (u < -0.5) return dither(GLOW, CREAM, clamp01((-0.5 - u) * 2), i, j);
      if (u < 0.2) return dither(GLOW, BRIGHT, clamp01((u + 0.5) * 1.6), i, j);
      return dither(BRIGHT, MID, clamp01((u - 0.2) * 1.8), i, j);
    });
  }
  coinTop(art, x, DESK_Y - count * COIN, rx);
}

function coinTop(art: Art, x: number, y: number, rx: number) {
  art.ellipse(x, y, rx, 2.1, CREAM);
  art.ellipse(x + 0.3, y + 0.1, rx * 0.62, 1.15, BRIGHT);
}

function coins(art: Art, t: number, done: boolean) {
  if (done) {
    coinStack(art, 11, 6, 5);
    coinStack(art, 23, 6, 5);
    coinStack(art, 35, 6, 5);
    return;
  }
  const beat = 0.9;
  const landed = Math.floor(t / beat) % 5;
  const p = (t % beat) / beat;
  coinStack(art, 10.5, 4, 4.8);
  coinStack(art, 35.5, 2, 4.8);
  const height = 3 + landed;
  coinStack(art, 23, height, 6);
  // The next coin on its way down.
  const land = DESK_Y - (height + 1) * COIN;
  const fall = span(p, 0.15, 0.8);
  const y = lerp(39, land, fall * fall);
  art.rect(17, y, 12, COIN - 1, (px, _y, i, j) => dither(GLOW, MID, clamp01((px - 20) / 10), i, j));
  coinTop(art, 23, y, 6);
}

const LINES = [15, 12, 16, 10, 13];

function sheet(art: Art, t: number, done: boolean) {
  const x = 10;
  const top = 57;
  // Board, its thickness, then the paper.
  art.poly([[x + 25, top], [x + 27.5, top - 2], [x + 27.5, DESK_Y - 2], [x + 25, DESK_Y]], SHADE);
  art.rect(x, top, 25, DESK_Y - top, face(x, top, 25, 31, BRIGHT, MID, SHADE), 1.4);
  art.rect(x + 2, top + 3, 21, 26, (px, py, i, j) => {
    const v = (py - top - 3) / 26 + (px - x - 2) / 90;
    return v < 0.4 ? dither(GLOW, CREAM, clamp01((0.4 - v) * 3.4), i, j) : dither(GLOW, BRIGHT, clamp01((v - 0.48) * 1.5), i, j);
  });
  art.rect(x + 7.5, top - 3, 10, 6, face(x + 7.5, top - 3, 10, 6, CREAM, GLOW, MID), 1.4);
  art.rect(x + 11, top - 1.6, 3, 1.4, SHADE);

  const p = done ? 1 : (t % 5) / 5;
  const total = LINES.reduce((sum, length) => sum + length, 0);
  let left = total * clamp01(p / 0.9);
  let penX = x + 4.5;
  let penY = top + 7.5;
  for (let k = 0; k < LINES.length; k++) {
    const y = top + 7 + k * 4.2;
    const length = Math.min(left, LINES[k]);
    left -= length;
    if (length <= 0.5) continue;
    art.rect(x + 4.5, y, length, 1.5, (_x, _y, i, j) => dither(SHADE, DIM, 0.3, i, j));
    penX = x + 4.5 + length;
    penY = y + 0.6;
  }
  if (done) {
    art.ellipse(x + 20, top + 25, 5, 5, CREAM);
    art.limb(x + 17.4, top + 25, 0.9, x + 19.4, top + 27, 0.9, SHADE);
    art.limb(x + 19.4, top + 27, 0.9, x + 22.8, top + 23, 0.9, SHADE);
    return;
  }
  art.limb(penX + 1, penY - 1, 1.5, penX + 8, penY - 9, 1.5, DIM);
  art.limb(penX + 1.6, penY - 1.6, 0.7, penX + 7.6, penY - 8.6, 0.7, CREAM);
  art.dot(penX, penY, DIM);
}

function calendar(art: Art, t: number, done: boolean) {
  const x = 7;
  const top = 60;
  const w = 31;
  art.poly([[x + w, top], [x + w + 3, top - 2.6], [x + w + 3, DESK_Y - 3], [x + w, DESK_Y]], SHADE);
  art.poly([[x, top], [x + 3, top - 2.6], [x + w + 3, top - 2.6], [x + w, top]], MID);
  art.rect(x, top, w, DESK_Y - top, face(x, top, w, 28, GLOW, BRIGHT, MID));
  art.rect(x, top, w, 6, (px, _y, i, j) => dither(MID, SHADE, clamp01((px - x) / w), i, j));
  art.rect(x + 2, top + 1.4, w - 4, 1, BRIGHT);
  for (const ring of [x + 7, x + w - 7]) {
    art.arc(ring, top - 0.8, 1.6, 3.1, Math.PI, Math.PI * 2, CREAM);
    art.rect(ring - 3.1, top - 0.8, 1.5, 3.4, CREAM);
    art.rect(ring + 1.6, top - 0.8, 1.5, 3.4, CREAM);
    art.rect(ring - 1.5, top + 1.2, 3, 1.4, DIM);
  }
  const crossed = done ? 12 : Math.floor((t % 6.5) / 0.5);
  for (let day = 0; day < 12; day++) {
    const dx = x + 3.4 + (day % 4) * 6.5;
    const dy = top + 8.4 + Math.floor(day / 4) * 6.4;
    if (day < crossed) {
      art.rect(dx, dy, 5, 5, CREAM);
      art.limb(dx + 0.7, dy + 0.7, 0.72, dx + 4.3, dy + 4.3, 0.72, DIM);
      art.limb(dx + 4.3, dy + 0.7, 0.72, dx + 0.7, dy + 4.3, 0.72, DIM);
    } else {
      art.rect(dx, dy, 5, 5, (_x, _y, i, j) => dither(SHADE, DIM, 0.25, i, j));
      art.rect(dx, dy, 5, 1, MID);
    }
  }
}

function box(art: Art, x: number, y: number, w: number, h: number, d: number) {
  art.poly([[x, y], [x + d, y - d * 0.8], [x + w + d, y - d * 0.8], [x + w, y]], face(x, y - d, w + d, d, CREAM, GLOW, GLOW));
  art.poly([[x + w, y], [x + w + d, y - d * 0.8], [x + w + d, y + h - d * 0.8], [x + w, y + h]], (_x, py, i, j) => dither(MID, SHADE, clamp01((py - y) / h + 0.15), i, j));
  art.rect(x, y, w, h, face(x, y, w, h, GLOW, BRIGHT, MID));
  art.rect(x, y, w, 0.9, CREAM);
}

function parcel(art: Art, t: number, done: boolean) {
  const x = 8;
  const w = 24;
  const h = 18;
  const y = DESK_Y - h;
  const p = done ? 1 : (t % 4.4) / 4.4;
  const shut = done ? 1 : smooth(span(p, 0.04, 0.3));
  const tape = done ? 1 : span(p, 0.36, 0.78);
  box(art, x, y, w, h, 7);
  if (shut < 0.98) {
    const lift = 1 - shut;
    // The two long flaps still stand open.
    art.poly([[x, y], [x + w, y], [x + w - 2, y - 11 * lift], [x - 3 * lift, y - 11 * lift]], face(x, y - 11, w, 11, BRIGHT, MID, SHADE));
    art.poly([[x + 7, y - 5.6], [x + w + 7, y - 5.6], [x + w + 9, y - 5.6 - 10 * lift], [x + 9, y - 5.6 - 10 * lift]], SHADE);
  } else {
    art.line(x + 3.5, y - 2.8, x + w + 3.5, y - 2.8, MID);
  }
  const strap: Paint = (_x, _y, i, j) => dither(GLOW, CREAM, 0.4, i, j);
  if (tape > 0) {
    const over = clamp01(tape * 2);
    const down = clamp01(tape * 2 - 1);
    const tx = x + w * 0.44;
    art.poly([[tx + 7, y - 5.6], [tx + 10.4, y - 5.6], [tx + 10.4 - 7 * over, y - 5.6 + 5.6 * over], [tx + 7 - 7 * over, y - 5.6 + 5.6 * over]], strap);
    if (down > 0) art.rect(tx, y, 3.4, h * 0.55 * down, strap);
  }
  // The address label.
  art.rect(x + 3, y + h - 7.5, 9, 5.5, CREAM);
  art.rect(x + 4, y + h - 6.2, 7, 0.9, MID);
  art.rect(x + 4, y + h - 4.2, 5, 0.9, MID);
  if (done) {
    // A second parcel, squared up on the first.
    art.rect(x + 3.6, y - 12.6, 21.2, 12.6, DIM, 0.8);
    box(art, x + 5, y - 11.4, 16, 11, 5);
    art.rect(x + 11.6, y - 11.4, 2.8, 11, strap);
    art.poly([[x + 11.6, y - 11.4], [x + 15.6, y - 15.4], [x + 18.4, y - 15.4], [x + 14.4, y - 11.4]], strap);
  }
}

const WORK: Record<LampProp, (art: Art, t: number, done: boolean) => void> = { letter, coins, sheet, calendar, parcel };

/** Seconds into each action that make a good still picture. */
const STILL: Record<LampProp, number> = { letter: 1.3, coins: 3.2, sheet: 2.9, calendar: 3.6, parcel: 2.9 };

/** The work under a lamp at a moment. `moving` false holds a telling pose. */
export function drawWork(art: Art, prop: LampProp, state: LampState, t: number, moving: boolean) {
  WORK[prop]?.(art, state === "working" && moving ? Math.max(0, t) : STILL[prop], state === "done");
}

/** A small card on a stick: the agent has a question. `bob` lifts it by a cell. */
export function drawCard(art: Art, bob: number) {
  const y = 53 - bob;
  art.rect(4.6, y + 11, 1.2, DESK_Y - y - 11, MID);
  art.ellipse(5.2, DESK_Y - 0.6, 3.4, 1.2, BRIGHT);
  art.rect(-0.5, y - 0.5, 14, 12.5, DIM, 2);
  art.rect(0.5, y + 0.5, 12, 10.5, CREAM, 1.4);
  // A question mark.
  art.arc(6.5, y + 4.2, 1.4, 3, Math.PI, Math.PI * 2.4, SHADE);
  art.limb(7.9, y + 5.6, 0.8, 6.5, y + 7.2, 0.8, SHADE);
  art.rect(5.6, y + 8.8, 1.8, 1.8, SHADE);
}

/** Your own desk: a name plate in front and a mug that has gone cold. */
export function drawPlate(art: Art) {
  art.arc(4, 81.6, 2.2, 4, Math.PI * 0.5, Math.PI * 1.5, BRIGHT);
  art.rect(4, 75, 9, 13, face(4, 75, 9, 13, CREAM, GLOW, BRIGHT), 1.4);
  art.ellipse(8.5, 75.4, 4.5, 1.5, CREAM);
  art.ellipse(8.5, 75.7, 3.2, 0.9, SHADE);
  art.rect(4, 80, 9, 1.4, MID);
}

/** The plate itself stays pale in the dark, so it is drawn with the accents. */
export function drawNamePlate(art: Art) {
  art.poly([[14, 88], [16.5, 77], [40, 77], [42.5, 88]], (_x, y, i, j) => dither(CREAM, GLOW, clamp01((y - 83) / 6), i, j));
  art.rect(16.5, 77, 23.5, 1, CREAM);
  art.rect(20.5, 80.8, 15.5, 1.5, SHADE);
  art.rect(23.5, 84, 9.5, 1.2, MID);
  art.rect(14, 87.2, 28.5, 0.8, BRIGHT);
}
