/**
 * Eleven of the pictures, drawn in a 40 by 32 design box. Each one takes the time since its
 * action began and draws that moment; at `duration` and beyond it shows its finished pose.
 */

import { dotText } from "@/lib/dot-grid";
import { ACCENT, Art, BASE, clamp01, dither, INK, lerp, LIGHT, smooth, span, type Paint } from "@/lib/dot-pictograms/art";

export interface PictureEnv {
  /** Text shown by `bubble` and printed by `stamp`. */
  text: string;
  /** Time shown by `clock`. */
  hours: number;
  minutes: number;
  /** Where the eye looks, each axis -1 to 1. */
  lookX: number;
  lookY: number;
  /** 0 open, 1 shut. */
  blink: number;
}

export interface Picture {
  /** Seconds the action takes. */
  duration: number;
  draw(art: Art, t: number, env: PictureEnv): void;
}

const TAU = Math.PI * 2;

/** Lit from the top left: pale at the lit corner, plain in the middle, dark toward the far one. */
const lit = (x0: number, y0: number, w: number, h: number, body = BASE): Paint => (x, y, i, j) => {
  const t = ((x - x0) / w) * 0.55 + ((y - y0) / h) * 0.45;
  if (t < 0.3) return dither(body, LIGHT, (0.3 - t) * 2.6, i, j);
  return dither(body, INK, clamp01((t - 0.52) * 1.5), i, j);
};

/** A ball: highlight up and left of the middle, shade on the far side. */
const ball = (cx: number, cy: number, r: number, body: number, high: number): Paint => (x, y, i, j) => {
  const near = Math.hypot(x - (cx - r * 0.4), y - (cy - r * 0.45)) / r;
  if (near < 0.55) return dither(body, high, clamp01((0.55 - near) * 3), i, j);
  return dither(body, INK, clamp01((near - 0.95) * 1.4), i, j);
};

const padlock: Picture = {
  duration: 1.2,
  draw(art, t) {
    const fall = span(t, 0.25, 0.6);
    const lift = (1 - fall * fall) * 3.4;
    const shake = t > 0.6 && t < 0.9 ? (Math.floor(t * 12) % 2 ? 0.6 : -0.6) : 0;
    const x = shake;
    // The shackle is a steel tube: bright along its outer curve, dark along the inner one.
    const steel = (cx: number, cy: number): Paint => (px, py, i, j) => {
      const across = clamp01((Math.hypot(px - cx, Math.min(0, py - cy)) - 5.4) / 4);
      if (across > 0.62) return dither(LIGHT, BASE, clamp01((px - cx) / 12 + 0.15), i, j);
      return dither(LIGHT, INK, clamp01(0.85 - across * 1.2), i, j);
    };
    const cy = 11 - lift;
    art.arc(20 + x, cy, 5.2, 9.4, Math.PI, TAU, steel(20 + x, cy));
    art.rect(10.6 + x, cy, 4.2, 16 - cy, steel(20 + x, cy));
    // The right leg lifts clear of the body while the lock is open.
    art.rect(25.2 + x, cy, 4.2, 16 - cy - lift * 1.5, steel(20 + x, cy));

    art.rect(6 + x, 14.5, 27, 16, lit(6 + x, 14.5, 27, 16), 3.2);
    art.rect(8 + x, 15, 23, 1, (_x, _y, i, j) => dither(BASE, LIGHT, 0.75, i, j));
    art.rect(6.4 + x, 17, 1.2, 10, LIGHT);
    art.ellipse(20 + x, 20.5, 3.6, 3.6, INK);
    art.poly([[17.4 + x, 21], [22.6 + x, 21], [24 + x, 28.2], [16 + x, 28.2]], INK);
    art.ellipse(20 + x, 20.5, 2.5, 2.5, ACCENT);
    art.poly([[19 + x, 21], [21 + x, 21], [22.2 + x, 27], [17.8 + x, 27]], ACCENT);
    art.extrude(1.6, INK);
  },
};

const safe: Picture = {
  duration: 1.8,
  draw(art, t) {
    const turn = smooth(span(t, 0.2, 1.35));
    const angle = -Math.PI / 2 + turn * TAU * (2 / 3);
    const open = t > 1.4;
    art.rect(7, 27.5, 5, 4, INK);
    art.rect(26, 27.5, 5, 4, INK);
    // Top and side faces of the box.
    art.poly([[4, 4], [8, 1], [37, 1], [33, 4]], (_x, _y, i, j) => dither(BASE, LIGHT, 0.6, i, j));
    art.poly([[33, 4], [37, 1], [37, 25], [33, 29]], (_x, _y, i, j) => dither(INK, BASE, 0.28, i, j));
    art.rect(4, 4, 29, 25, lit(4, 4, 34, 30), 1);
    art.rect(4, 4, 29, 1, LIGHT);
    art.rect(4, 4, 1, 25, (_x, _y, i, j) => dither(BASE, LIGHT, 0.7, i, j));
    // The door, sunk into the front.
    art.rect(7, 7, 23, 19, INK, 2);
    art.rect(8.4, 8.4, 20.6, 16.6, (x, y, i, j) => dither(INK, BASE, clamp01(0.2 - (x - 8) / 44 - (y - 8) / 40), i, j), 1.4);
    art.rect(8.4, 24, 20.6, 1, (_x, _y, i, j) => dither(BASE, LIGHT, 0.6, i, j));
    art.rect(28, 8.4, 1, 16.6, (_x, _y, i, j) => dither(BASE, LIGHT, 0.6, i, j));
    art.rect(5, 10, 2, 3, LIGHT);
    art.rect(5, 20, 2, 3, LIGHT);
    // The wheel: a rim, three spokes and a knob past the rim at the end of each.
    const cx = 17.6;
    const cy = 17.2;
    art.arc(cx, cy, 3.8, 5.1, 0, TAU, ACCENT);
    for (let k = 0; k < 3; k++) {
      const a = angle + (k * TAU) / 3;
      const ex = cx + Math.cos(a) * 8.2;
      const ey = cy + Math.sin(a) * 8.2;
      art.line(cx, cy, ex, ey, ACCENT);
      art.ellipse(ex, ey, 1.6, 1.6, ACCENT);
    }
    art.ellipse(cx, cy, 2.1, 2.1, ACCENT);
    art.dot(cx, cy, INK);
    art.rect(25.6, 10, 2, 2, open ? ACCENT : INK);
  },
};

const stamp: Picture = {
  duration: 1.6,
  draw(art, t, env) {
    const down = smooth(span(t, 0.15, 0.45));
    const up = smooth(span(t, 0.75, 1.15));
    const y = lerp(0, 8.6, down) - lerp(0, 8.6, up);
    const printed = t > 0.5;
    // The paper, and what the rubber leaves on it.
    art.rect(3, 22.5, 34, 9.5, LIGHT, 1);
    if (printed) {
      const name = [...env.text.trim()].slice(0, Math.max(1, Math.floor((32 * art.scale) / 6))).join("");
      const zoom = Math.max(1, Math.floor((9 * art.scale) / 8));
      art.text(name, 20, 27.3, { color: INK, scaleX: Math.max(1, Math.min(zoom, Math.floor((32 * art.scale) / Math.max(1, name.length * 6)))), scaleY: zoom });
      art.rect(4, 22.8, 32, 0.9, ACCENT);
    }
    const body = new Art(art.buffer.cols, art.buffer.rows, art.scale, art.left, art.top);
    body.rect(9, 18.4 + y, 22, 2.4, INK, 0.8);
    body.rect(8, 13.6 + y, 24, 5.2, lit(8, 10 + y, 24, 10), 1.4);
    body.rect(9, 14 + y, 22, 1, (_x, _y, i, j) => dither(BASE, LIGHT, 0.7, i, j));
    body.rect(12.5, 11.6 + y, 15, 2.4, lit(8, 9 + y, 24, 6), 0.8);
    body.poly([[17.2, 7 + y], [22.8, 7 + y], [25, 12 + y], [15, 12 + y]], (x, _y, i, j) => dither(x < 19 ? LIGHT : BASE, INK, clamp01((x - 20) / 5), i, j));
    body.ellipse(20, 4.6 + y, 6.2, 4.6, ball(20, 4.6 + y, 5.8, BASE, LIGHT));
    body.extrude(1.2, INK);
    // The stamp passes in front of the paper.
    for (let i = 0; i < body.buffer.color.length; i++) if (body.buffer.color[i]) art.buffer.color[i] = body.buffer.color[i];
  },
};

const clock: Picture = {
  duration: 2.4,
  draw(art, t, env) {
    const ringing = t > 0.35 && t < 2;
    const beat = Math.floor(t * 12);
    const shake = ringing ? (beat % 2 ? 0.7 : -0.7) : 0;
    const cx = 20 + shake;
    const cy = 18;
    // Legs and the hammer sit behind the case.
    art.limb(cx - 7, cy + 8, 1.3, cx - 10.5, cy + 12.6, 1.3, LIGHT);
    art.limb(cx + 7, cy + 8, 1.3, cx + 10.5, cy + 12.6, 1.3, BASE);
    art.rect(cx - 0.6, 2.5, 1.2, 6, INK);
    art.ellipse(cx + (ringing ? (beat % 2 ? 2 : -2) : 0), 2.6, 2.2, 2, ball(cx, 2.6, 2.2, BASE, LIGHT));
    // Two bells, tipped outward.
    for (const side of [-1, 1]) {
      const bx = cx + side * 9.4 - shake * 0.5;
      const by = 7.4;
      const tilt = side * 0.62;
      const cos = Math.cos(tilt);
      const sin = Math.sin(tilt);
      art.fill(bx - 7, by - 7, bx + 7, by + 7, (x, y) => {
        const u = (x - bx) * cos + (y - by) * sin;
        const v = (y - by) * cos - (x - bx) * sin;
        return v <= 1 && (u / 5.8) ** 2 + (v / 4.8) ** 2 <= 1;
      }, ball(bx, by - 1.5, 5.6, side < 0 ? LIGHT : BASE, LIGHT));
      art.limb(bx - cos * 5.4 - sin * 0.8, by - sin * 5.4 + cos * 0.8, 0.6, bx + cos * 5.4 - sin * 0.8, by + sin * 5.4 + cos * 0.8, 0.6, INK);
    }
    // The case: a round tube around a dark face.
    art.ellipse(cx, cy, 11.6, 11.6, (x, y, i, j) => {
      const light = -((x - cx) + (y - cy)) / 16;
      if (light > 0.12) return dither(BASE, LIGHT, clamp01(light * 1.9), i, j);
      return dither(BASE, INK, clamp01(-light * 1.3 - 0.15), i, j);
    });
    art.ellipse(cx, cy, 9, 9, INK);
    art.arc(cx, cy, 8.1, 9, 0.15, Math.PI * 0.85, (_x, _y, i, j) => dither(INK, BASE, 0.5, i, j));
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU;
      const cardinal = k % 3 === 0;
      const r0 = cardinal ? 5.9 : 7.1;
      art.line(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, cx + Math.cos(a) * 7.2, cy + Math.sin(a) * 7.2, LIGHT);
    }
    const minute = ((env.minutes % 60) / 60) * TAU - Math.PI / 2;
    const hour = (((env.hours % 12) + (env.minutes % 60) / 60) / 12) * TAU - Math.PI / 2;
    art.limb(cx, cy, 1.15, cx + Math.cos(hour) * 4.6, cy + Math.sin(hour) * 4.6, 0.9, ACCENT);
    art.limb(cx, cy, 0.7, cx + Math.cos(minute) * 7, cy + Math.sin(minute) * 7, 0.55, ACCENT);
    art.ellipse(cx, cy, 1.3, 1.3, ACCENT);
    art.dot(cx, cy, INK);
    // Sound leaves the case while it rings, and two quiet arcs stay.
    const reach = ringing ? (beat % 4 < 2 ? 0 : 1.2) : 0;
    const marks = ringing || t >= 2;
    if (marks) {
      for (const side of [0, Math.PI]) {
        const ox = cx + (side ? -1 : 1) * (11.6 + reach);
        art.arc(ox, cy - 3, 3.2, 4.3, side - 0.85, side + 0.85, ACCENT);
        art.arc(ox, cy - 3, 6, 7.1, side - 0.75, side + 0.75, ACCENT);
      }
    }
  },
};

const plug: Picture = {
  duration: 1.5,
  draw(art, t) {
    const meet = span(t, 0.2, 0.75);
    const apart = (1 - meet * meet) * 6;
    const kick = t > 0.75 && t < 1 ? 0.8 : 0;
    const left = -apart + kick;
    const right = apart - kick;
    const body = (top: number, tall: number): Paint => (x, y, i, j) => {
      const v = (y - top) / tall;
      if (v < 0.24) return dither(BASE, LIGHT, (0.24 - v) * 4, i, j);
      return dither(BASE, INK, clamp01((v - 0.55) * 1.8), i, j);
    };
    const cord: Paint = (_x, y, i, j) => (y < 16 ? dither(INK, BASE, 0.5, i, j) : INK);
    // The plug: a tapered grip with two long prongs.
    art.rect(-14, 14.4, 17 + left, 3.4, cord);
    art.poly([[2 + left, 13.6], [7 + left, 11], [7 + left, 21], [2 + left, 18.4]], INK);
    art.rect(6 + left, 8.6, 7.4, 14.8, body(8.6, 14.8), 3);
    art.rect(12.6 + left, 7.4, 2.4, 17.2, (_x, y, i, j) => dither(LIGHT, BASE, clamp01((y - 12) / 10), i, j), 1);
    art.rect(15 + left, 10.8, 5.6, 2.2, LIGHT);
    art.rect(15 + left, 19, 5.6, 2.2, LIGHT);

    // The socket: a wide face with two slots, and a short neck behind it.
    art.rect(37 + right, 14.4, 20, 3.4, cord);
    art.poly([[33 + right, 11], [38 + right, 13.6], [38 + right, 18.4], [33 + right, 21]], INK);
    art.rect(27 + right, 8.6, 7.6, 14.8, body(8.6, 14.8), 3);
    art.rect(23.6 + right, 6.4, 5.6, 19.2, lit(23.6 + right, 6.4, 8, 22), 2);
    art.rect(23.6 + right, 7.6, 1.2, 16.8, LIGHT);
    art.rect(23.6 + right, 10.8, 3, 2.2, INK);
    art.rect(23.6 + right, 19, 3, 2.2, INK);
    art.extrude(1.2, INK);

    if (t > 0.72) {
      const fly = span(t, 0.72, 1.2);
      const reach = t >= 1.2 ? 0.8 : fly * 1.6;
      for (const up of [-1, 1]) {
        for (const lean of [-0.75, 0, 0.75]) {
          const x = 22 + lean * (reach * 2 + 0.5);
          const y = 16 + up * (6.6 + reach * 2);
          art.line(x, y, x + lean * 2.4, y + up * (lean ? 2 : 3), ACCENT);
        }
      }
      art.ellipse(21.6, 16, 1.2, 1.2, ACCENT);
    }
  },
};

const eye: Picture = {
  duration: 1.4,
  draw(art, t, env) {
    const wake = smooth(span(t, 0.1, 0.55));
    const wink = t > 0.85 && t < 1.15 ? 1 - Math.abs(t - 1) / 0.15 : 0;
    const open = clamp01(wake * (1 - Math.max(wink, env.blink)));
    const half = (x: number) => Math.max(0, 1 - ((x - 20) / 18) ** 2) ** 0.82;
    const topLid = (x: number) => 16.5 - lerp(-6, 10.2, open) * half(x);
    const low = (x: number) => 16.5 + 9 * half(x);
    const inside = (x: number, y: number) => x > 2 && x < 38 && y >= topLid(x) && y <= low(x);
    // The socket: lid above and rim below.
    art.fill(0, 2, 40, 30, (x, y) => x > 1 && x < 39 && y >= 16.5 - 13.2 * half(x * 0.97 + 0.6) && y <= 16.5 + 11.2 * half(x * 0.97 + 0.6), (x, y, i, j) =>
      dither(BASE, INK, clamp01((y - 20) / 14 + (x - 20) / 60), i, j),
    );
    art.fill(2, 5, 38, 27, inside, (x, y, i, j) => {
      const edge = Math.abs(x - 20) / 18;
      const shade = clamp01(0.7 - (y - topLid(x)) / 4) + clamp01((edge - 0.5) * 1.4);
      return dither(LIGHT, BASE, clamp01(shade), i, j);
    });
    const ix = 20 + env.lookX * 5.4;
    const iy = 16.6 + env.lookY * 2.6;
    const clip = (paint: Paint): Paint => (x, y, i, j) => (inside(x, y) ? (typeof paint === "number" ? paint : paint(x, y, i, j)) : 0);
    art.ellipse(ix, iy, 7.4, 7.4, clip(INK));
    art.ellipse(ix, iy, 6.2, 6.2, clip((x, y, i, j) => dither(BASE, INK, clamp01((iy - y) / 7), i, j)));
    art.ellipse(ix, iy, 4.2, 4.2, clip(ACCENT));
    art.ellipse(ix, iy, 2.8, 2.8, clip(INK));
    art.rect(ix - 3.4, iy - 3.6, 2.4, 2.4, clip(LIGHT), 0.6);
    art.dot(ix + 2, iy + 2, clip(LIGHT));
    // Lid lines and lashes.
    for (let x = 2; x < 38; x += 0.5) {
      art.limb(x, topLid(x), 0.85, x + 0.5, topLid(x + 0.5), 0.85, INK);
      art.line(x, low(x), x + 0.5, low(x + 0.5), INK);
    }
    for (const x of [7, 13.5, 20, 26.5, 33]) {
      const y = topLid(x);
      const lean = (x - 20) / 18;
      const down = open < 0.2 ? 1 : -1;
      art.line(x, y + down, x + lean * 2.6, y + down * 3.4, INK);
    }
  },
};

const bubble: Picture = {
  duration: 1.5,
  draw(art, t, env) {
    const pop = smooth(span(t, 0, 0.3));
    const s = lerp(0.35, 1, pop) + Math.sin(Math.PI * span(t, 0.2, 0.45)) * 0.05;
    const X = (x: number) => 20 + (x - 20) * s;
    const Y = (y: number) => 13.5 + (y - 13.5) * s;
    art.poly([[X(9), Y(22)], [X(18), Y(22)], [X(8.5), Y(30)]], INK);
    art.rect(X(2), Y(2.5), 36 * s, 22 * s, INK, 5 * s);
    art.rect(X(4), Y(3.4), 31 * s, 1, (_x, _y, i, j) => dither(INK, BASE, 0.75, i, j));
    art.rect(X(2.8), Y(6), 1, 14 * s, (_x, _y, i, j) => dither(INK, BASE, 0.5, i, j));
    art.extrude(1.4, BASE);
    if (pop < 1) return;

    const wide = Math.floor(32 * art.scale);
    const tall = Math.floor(19 * art.scale);
    const value = env.text.trim();
    const letters = [...value];
    // One line at the biggest size that fits; otherwise two or three small ones.
    const measure = (line: string, bold: boolean) => dotText(line, { bold }).cols;
    let lines = [value];
    let sx = 0;
    let sy = 1;
    let bold = true;
    for (const heavy of [true, false]) {
      const width = measure(value, heavy);
      if (width && width <= wide) {
        bold = heavy;
        sy = Math.max(1, Math.min(Math.floor(tall / 8), Math.floor(wide / width) + 1));
        sx = Math.max(1, Math.min(Math.floor(wide / width), sy));
        break;
      }
    }
    if (!sx) {
      bold = false;
      sx = 1;
      const words = value.split(/\s+/).flatMap((word) => {
        const size = Math.max(1, Math.floor((wide + 1) / 6));
        const out: string[] = [];
        for (let k = 0; k < word.length; k += size) out.push(word.slice(k, k + size));
        return out;
      });
      lines = [];
      for (const word of words) {
        const joined = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
        if (lines.length && measure(joined, false) <= wide) lines[lines.length - 1] = joined;
        else lines.push(word);
      }
      const room = Math.max(1, Math.floor((tall + 1) / 8));
      if (lines.length > room) {
        lines = lines.slice(0, room);
        lines[room - 1] = `${lines[room - 1].slice(0, Math.max(0, Math.floor((wide + 1) / 6) - 2))}..`;
      }
    }
    // Letters arrive one by one.
    let budget = t >= 1.3 ? letters.length : Math.floor(span(t, 0.4, 1.3) * letters.length);
    const height = 8 / art.scale;
    lines.forEach((line, index) => {
      const shown = line.slice(0, Math.max(0, budget));
      budget -= line.length + 1;
      if (!shown) return;
      // Keep the left edge of the full line, so typing does not make the text slide.
      const full = dotText(line, { bold, scaleX: sx }).cols;
      const part = dotText(shown, { bold, scaleX: sx }).cols;
      const cx = 20 - (full - part) / 2 / art.scale;
      art.text(shown, cx, 13.6 + (index - (lines.length - 1) / 2) * height, { color: ACCENT, bold, scaleX: sx, scaleY: sy });
    });
    if (budget <= 0 && t > 0.3 && t < 0.5) art.text("...", 20, 14, { color: ACCENT });
  },
};

const question: Picture = {
  duration: 1.6,
  draw(art, t) {
    const hop = (from: number, to: number, high: number) => Math.sin(Math.PI * span(t, from, to)) * high;
    const up = hop(0.2, 0.75, 5) + hop(0.75, 1.15, 2.4) + hop(1.15, 1.4, 0.8);
    const squash = up < 0.35 && t > 0.2 && t < 1.5 ? 1 : 0;
    const press = squash && t > 0.4 ? 0.8 : 0;
    const body: Paint = lit(9, 0, 24, 26);
    const y = press - up * 0.25;
    art.arc(20, 10 + y, 4.2, 9.6, Math.PI * 0.94, Math.PI * 2.14, body);
    art.limb(26.2, 13 + y, 2.9, 20.4, 18 + y, 2.7, body);
    art.limb(20.4, 18 + y, 2.7, 20.2, 20.6 + y, 2.7, body);
    art.ellipse(13.1, 11.6 + y, 2.8, 2.5, body);
    art.arc(20, 10 + y, 7.6, 8.7, Math.PI * 1.05, Math.PI * 1.5, LIGHT);
    const dy = 27.6 - up;
    art.ellipse(20.2, dy + squash * 0.4, 3.4 + squash * 1, 3.4 - squash * 0.9, ball(20.2, dy, 3.4, ACCENT, LIGHT));
    art.extrude(1.6, INK);
    if (up > 0.6) art.rect(20.5 - (3.4 - up * 0.3), 31, 2 * (3.4 - up * 0.3), 1, (_x, _y, i, j) => dither(0, INK, 0.5, i, j));
  },
};

const flag: Picture = {
  duration: 2.4,
  draw(art, t) {
    const phase = Math.min(t, 2.4) * 5.5 + 0.9;
    const turn = (x: number) => (x - 11) / 4.2 - phase;
    const wave = (x: number) => Math.sin(turn(x)) * (0.3 + (x - 11) / 11);
    // Mound and pole.
    art.ellipse(8.8, 31.2, 7.6, 3.4, (x, y, i, j) => dither(INK, BASE, clamp01((30.4 - y) / 2.4 - (x - 6) / 18), i, j));
    art.rect(7.4, 3, 2.8, 26, (x, _y, i, j) => dither(LIGHT, BASE, clamp01((x - 8.4) / 1.2), i, j));
    art.ellipse(8.8, 2.8, 2.6, 2.6, ball(8.8, 2.8, 2.6, ACCENT, LIGHT));
    const top = (x: number) => 4.4 + wave(x) + (x - 11) * 0.06;
    art.fill(10, 0, 37, 28, (x, y) => {
      if (x < 10.2 || x > 36) return false;
      const y0 = top(x);
      const notch = Math.max(0, x - 30) * 1.05;
      return y >= y0 && y <= y0 + 15 && !(Math.abs(y - (y0 + 7.5)) < notch);
    }, (x, y, i, j) => {
      const slope = Math.cos(turn(x));
      // A sun on the cloth.
      if (Math.hypot(x - 20.5, y - top(20.5) - 7.4) < 4.1) return slope < -0.5 ? dither(ACCENT, BASE, 0.35, i, j) : ACCENT;
      if (y - top(x) < 1.1) return LIGHT;
      if (slope > 0.45) return dither(BASE, LIGHT, clamp01((slope - 0.45) * 1.3), i, j);
      return dither(BASE, INK, clamp01((-slope - 0.15) * 1.1), i, j);
    });
    art.extrude(1.2, INK);
  },
};

const stack: Picture = {
  duration: 1.5,
  draw(art, t) {
    const open = smooth(span(t, 0.3, 0.95)) + Math.sin(Math.PI * span(t, 0.95, 1.25)) * 0.08;
    const disc = (cy: number, cap: number) => {
      const rx = 14.5;
      const ry = 3.3;
      const thick = 2.8;
      const part = new Art(art.buffer.cols, art.buffer.rows, art.scale, art.left, art.top);
      const side: Paint = (x, _y, i, j) => {
        const u = (x - 20) / rx;
        if (u < -0.45) return dither(BASE, LIGHT, clamp01((-0.45 - u) * 1.2), i, j);
        return dither(BASE, INK, clamp01((u - 0.1) * 1.1), i, j);
      };
      part.rect(20 - rx, cy, rx * 2, thick, side);
      part.ellipse(20, cy + thick, rx, ry, side);
      part.ellipse(20, cy, rx, ry, LIGHT);
      part.ellipse(20, cy, rx * 0.74, ry * 0.62, (x, y, i, j) => dither(LIGHT, BASE, clamp01(0.4 + (x - 20) / 20 + (y - cy) / 8), i, j));
      part.ellipse(20, cy, rx * 0.26, ry * 0.3, cap);
      // A seam under the rim keeps the discs apart while they touch.
      for (let x = 20 - rx; x <= 20 + rx; x += 0.5) {
        const y = cy + thick + ry * Math.sqrt(Math.max(0, 1 - ((x - 20) / rx) ** 2));
        part.dot(x, y, INK);
      }
      for (let i = 0; i < part.buffer.color.length; i++) if (part.buffer.color[i]) art.buffer.color[i] = part.buffer.color[i];
    };
    disc(lerp(18.4, 24.4, open), INK);
    disc(14.4, INK);
    disc(lerp(10.4, 4.4, open), ACCENT);
  },
};

const switchboard: Picture = {
  duration: 1.8,
  draw(art, t) {
    const from = [0.25, 0.85, 0.35, 0.7];
    const to = [0.72, 0.3, 0.82, 0.18];
    art.rect(3, 2, 33, 27, lit(3, 2, 40, 34), 3.4);
    art.rect(5, 2.4, 29, 1, LIGHT);
    art.rect(3.4, 5, 1, 21, (_x, _y, i, j) => dither(BASE, LIGHT, 0.7, i, j));
    art.rect(5.5, 5, 28, 21, INK, 1.4);
    for (let k = 0; k < 4; k++) {
      const x = 9.4 + k * 6.8;
      const move = smooth(span(t, 0.2 + k * 0.22, 0.75 + k * 0.22));
      const value = lerp(from[k], to[k], move);
      const y = 20.5 - value * 11;
      // Scale marks, groove, filled part and cap.
      for (let m = 0; m < 5; m++) art.dot(x - 2.6, 9.5 + m * 2.75, (_x, _y, i, j) => dither(BASE, LIGHT, 0.25, i, j));
      art.rect(x - 0.6, 9, 1.4, 13, (_x, _y, i, j) => dither(INK, BASE, 0.55, i, j));
      art.rect(x - 0.6, y, 1.4, 22 - y, ACCENT);
      art.rect(x - 2.4, y - 1.6, 5, 3.4, LIGHT, 0.8);
      art.rect(x - 2.4, y - 0.1, 5, 1, INK);
      art.rect(x - 2.4, y + 1.8, 5, 1, BASE);
      art.ellipse(x, 24, 1.1, 1.1, t >= 0.75 + k * 0.22 && k !== 1 ? ACCENT : BASE);
      art.dot(x, 6.5, t >= 0.75 + k * 0.22 ? LIGHT : BASE);
    }
    art.extrude(1.8, INK);
  },
};

export const OBJECTS = { plug, eye, bubble, padlock, safe, stamp, clock, question, flag, stack, switchboard } as const;
