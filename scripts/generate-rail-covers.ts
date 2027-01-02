import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { hexToRgb, mixOklch } from "../src/lib/color";
import { arc } from "../src/lib/light-scenes/arc.glsl";
import { aurora } from "../src/lib/light-scenes/aurora.glsl";
import { brush } from "../src/lib/light-scenes/brush.glsl";
import { LIGHT_RAMP_SIZE, type LightScene } from "../src/lib/light-scenes/common.glsl";
import { haze } from "../src/lib/light-scenes/haze.glsl";
import { horizon } from "../src/lib/light-scenes/horizon.glsl";
import { silk } from "../src/lib/light-scenes/silk.glsl";

/**
 * Renders the six still covers of Pinched Cover Rail (#307) into `public/studio/covers/<id>.webp`.
 *
 * Each cover is one frame of a Light Scene Gradient (#276) scene, computed here
 * on the CPU with the same math as the GLSL, so no browser is needed. 960×540, at most 30 kB each.
 * Run with `bun scripts/generate-rail-covers.ts`.
 */

const OUT = path.join(process.cwd(), "public/studio/covers");
const W = 960;
const H = 540;
const MAX_BYTES = 30 * 1024;
const ASPECT = W / H;

type Vec3 = [number, number, number];

const fract = (x: number) => x - Math.floor(x);
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const bell = (x: number, w: number) => Math.exp(-(x * x) / (w * w));

function hash(x: number, y: number): number {
  let rx = fract(x * 0.1031);
  let ry = fract(y * 0.1031);
  let rz = fract(x * 0.1031);
  const d = rx * (ry + 33.33) + ry * (rz + 33.33) + rz * (rx + 33.33);
  rx += d;
  ry += d;
  rz += d;
  return fract((rx + ry) * rz);
}

function noise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smoothstep(0, 1, x - ix);
  const fy = smoothstep(0, 1, y - iy);
  return lerp(lerp(hash(ix, iy), hash(ix + 1, iy), fx), lerp(hash(ix, iy + 1), hash(ix + 1, iy + 1), fx), fy);
}

interface Sample {
  u: number;
  v: number;
  px: number;
  py: number;
  t: number;
  seed: number;
  stop: (i: number) => Vec3;
  ramp: (v: number) => Vec3;
}

function horizonScene({ v, px, py, t, seed, stop }: Sample): Vec3 {
  const sunX = 0.7 * ASPECT;
  const edgeY = 0.5;
  const radius = 2.2 * Math.max(1, ASPECT * 1.5);
  const tilt = 0.34 / Math.max(1, ASPECT * 1.6);
  const inside = radius - Math.hypot(px - (sunX + radius * Math.sin(tilt)), py - (edgeY + radius * Math.cos(tilt)));
  const high = Math.max(-inside, 0);
  const rise = clamp(0.5 + 0.03 * Math.sin(t * 0.14), 0, 1);
  const light = smoothstep(0, 0.5, rise) * (0.55 + 0.9 * rise);
  const breathe = 1 + 0.1 * Math.sin(t * 0.7);
  const near = 0.55 + 0.45 * bell(Math.abs(px - sunX), 0.5 + 0.35 * ASPECT);

  let sky = mix(stop(0), stop(1), 0.72);
  sky = mix(sky, stop(1), bell(high - 0.2, 0.25));
  sky = mix(sky, stop(2), clamp(Math.exp(-high / (0.17 * (0.4 + light))) * near * 1.1, 0, 1));
  sky = mix(sky, stop(3), clamp(Math.exp(-high / (0.06 * (0.4 + light))) * near * light, 0, 1));
  sky = mix(sky, stop(4), clamp(Math.exp(-high / 0.014) * near * (0.35 + light), 0, 1));
  sky = mix(sky, stop(0), smoothstep(0.3, 0, v) * 0.35);

  const deep = Math.max(inside, 0);
  let ground = mix(stop(0), stop(1), smoothstep(0.55, 1.05, v) * 0.65);
  const s4 = stop(4);
  const warm = mix(stop(0), [s4[0] * 0.52, s4[1] * 0.27, s4[2] * 0.17], 0.8);
  ground = mix(ground, warm, clamp(Math.exp(-deep / 0.07) * near * (0.3 + light), 0, 1));
  const grit = 1 + 0.09 * (noise(px * 9 + seed, py * 26 + seed) - 0.5) * Math.exp(-deep / 0.2);
  ground = [ground[0] * grit, ground[1] * grit, ground[2] * grit];
  const col = mix(sky, ground, smoothstep(-0.0025, 0.0035, inside));

  const add = (c: Vec3, k: number) => {
    col[0] += c[0] * k;
    col[1] += c[1] * k;
    col[2] += c[2] * k;
  };
  const unitPx = Math.max(1.4 / H, 0.0011);
  const cx = px * 46 + seed * 7;
  const cy = py * 46 + seed * 7;
  const ix = Math.floor(cx);
  const iy = Math.floor(cy);
  const pick = hash(ix, iy);
  if (pick > 0.93) {
    const ax = hash(ix + 3.1, iy + 3.1) * 0.7 + 0.15;
    const ay = hash(ix + 9.7, iy + 9.7) * 0.7 + 0.15;
    const d = Math.hypot(cx - ix - ax, cy - iy - ay) / 46;
    const twinkle = 0.65 + 0.35 * Math.sin(t * (0.5 + pick) + pick * 40);
    const show = inside >= 0 ? 0.6 : smoothstep(0.08, 0.3, high);
    add(s4, smoothstep(unitPx * (pick > 0.985 ? 2.1 : 1.15), 0, d) * twinkle * show);
  }

  const dx = px - sunX;
  const dy = py - (edgeY - (rise - 0.5) * 0.07);
  const r = Math.hypot(dx, dy);
  const power = smoothstep(0.02, 0.35, rise) * breathe;
  const unit = Math.min(1.7, ASPECT + 0.6);
  const glow = mix(s4, [1, 1, 1], 0.6);
  add(glow, power * (Math.exp(-(r * r) / (0.00009 * unit)) * 1.25 + Math.exp(-r / (0.019 * unit)) * 0.45));
  let spikes = Math.exp(-Math.abs(dy) / (0.0011 * unit)) * Math.exp(-Math.abs(dx) / (0.085 * unit));
  spikes += Math.exp(-Math.abs(dx) / (0.0011 * unit)) * Math.exp(-Math.abs(dy) / (0.11 * unit));
  const qx = (dx + dy) * 0.7071;
  const qy = (dx - dy) * 0.7071;
  spikes += 0.4 * (Math.exp(-Math.abs(qy) / 0.0009) * Math.exp(-Math.abs(qx) / 0.028) + Math.exp(-Math.abs(qx) / 0.0009) * Math.exp(-Math.abs(qy) / 0.028));
  add(glow, spikes * power * 0.85);
  return col;
}

function silkScene({ v, px, py, t, seed, stop }: Sample): Vec3 {
  const fold = (s: number, at: number, before: number, after: number) => bell(s - at, s < at ? before : after);
  const drift = t * 0.13 + seed;
  let s = py - 0.36 * px - (0.1 * px * px) / (1 + px);
  s += 0.045 * Math.sin(px * 4.2 + v * 4 + drift) + 0.05 * (noise(px * 2.3 + seed, py * 2.3 + seed) - 0.5);
  s += 0.018 * Math.sin(drift * 0.9);
  const pinch = 1 + 0.25 * Math.sin(px * 6 + v * 3 - drift * 0.7);
  let col = mix(stop(1), stop(0), smoothstep(-0.05, 0.11, s));
  col = mix(col, stop(2), fold(s, 0.14, 0.035, 0.022) * 0.7);
  col = mix(col, stop(4), fold(s, 0.165, 0.028 * pinch, 0.014));
  col = mix(col, stop(3), fold(s, 0.37, 0.022, 0.085));
  col = mix(col, stop(2), fold(s, 0.46, 0.09, 0.07));
  col = mix(col, stop(3), fold(s, 0.355, 0.012, 0.035 * pinch) * 0.9);
  col = mix(col, stop(1), fold(s, 0.56, 0.05, 0.11) * 0.75);
  col = mix(col, stop(2), fold(s, 0.73, 0.09 * pinch, 0.02));
  col = mix(col, stop(4), fold(s, 0.735, 0.028, 0.012) * 0.8);
  col = mix(col, stop(0), fold(s, 0.8, 0.024, 0.09));
  col = mix(col, mix(stop(3), [0.93, 0.5, 0.55], 0.55), smoothstep(0.82, 0.99, s + 0.03 * Math.sin(px * 5)));
  col = mix(col, stop(2), fold(s, -0.14, 0.1, 0.07) * 0.6);
  const k = 0.94 + 0.12 * noise(px * 1.4, s * 9);
  return [col[0] * k, col[1] * k, col[2] * k];
}

function hazeScene({ u, v, px, py, t, seed, stop }: Sample): Vec3 {
  const drift = t * 0.11 + seed;
  const y = v + 0.05 * (noise(px * 2 + drift * 0.2, py * 2 + drift * 0.2) - 0.5);
  let col = mix(stop(0), stop(1), smoothstep(0.02, 0.3, y));
  col = mix(col, stop(2), smoothstep(0.26, 0.68, y));
  col = mix(col, stop(3), smoothstep(0.66, 0.84, y));
  col = mix(col, stop(4), smoothstep(0.82, 1.02, y));
  const cx = 1.34 + 0.05 * Math.sin(drift * 0.7);
  const cy = 0.46 + 0.03 * Math.cos(drift);
  const k = Math.hypot((u - cx) / 1.2, (y - cy) / 0.36);
  const inside = smoothstep(1.1, 0.8, k);
  const body = mix(stop(1), stop(0), smoothstep(0.85, 0.2, k) * 0.4 + smoothstep(0.6, 0.15, y) * 0.55);
  col = mix(col, body, inside * smoothstep(1, 0.55, y));
  col = mix(col, stop(2), bell(k - 1.13, 0.2) * smoothstep(0.92, 0.45, y) * smoothstep(0.12, 0.45, y) * 0.65);
  return mix(col, stop(0), bell(y - 0.14 - 0.1 * u, 0.07) * 0.45);
}

function brushScene({ u, v, px, t, seed, stop, ramp }: Sample): Vec3 {
  const drift = t * 0.09 + seed;
  const depth = v - (0.6 - 0.035 * u - 0.012 * Math.sin(u * 3.14));
  const bend = 0.045 * Math.sin(px * 4 - v * 5 + drift) + 0.035 * Math.sin(px * 9 + v * 3 - drift * 0.6) * smoothstep(0, 0.3, depth);
  const s = depth + bend + (0.06 * px) / (1 + px);
  const broad = noise(px * 2.2 + drift * 0.4, s * 24);
  const thin = noise(px * 5 - drift * 0.3, s * 75 + broad * 2);
  const hair = noise(px * 11, s * 190);
  let val = 0.67 - 0.5 * smoothstep(0.05, 0.46, depth);
  val += (broad - 0.5) * 0.3 + (thin - 0.5) * 0.24 + (hair - 0.5) * 0.12;
  val += 0.2 * bell(depth - 0.045, 0.06);
  const night = mix(stop(0), stop(1), bell(depth + 0.01, 0.055) * 0.55);
  const soft = 0.006 + 0.012 * noise(px * 8, drift * 0.3);
  return mix(night, ramp(val), smoothstep(-soft, soft * 1.6, depth));
}

function arcScene({ u, v, px, py, t, seed, stop }: Sample): Vec3 {
  const drift = t * 0.12 + seed;
  const dx = u - 0.3 - 0.03 * Math.sin(drift * 0.8);
  const line = 0.79 - 0.19 * dx * dx + 0.008 * Math.sin(drift);
  const h = line - v;
  const warp = 0.06 * (noise(px * 2 + drift * 0.2, py * 2) - 0.5);
  const q = v + warp + 0.3 * (0.45 - u) * smoothstep(0.75, 0.3, v) + 0.09 * Math.sin(u * 2.6 + 0.4) - 0.05;
  let col = stop(2);
  col = mix(col, mix(stop(2), stop(3), 0.55), smoothstep(0.1, 0.27, q));
  col = mix(col, stop(3), smoothstep(0.24, 0.42, q));
  col = mix(col, stop(4), smoothstep(0.46, 0.72, q));
  col = mix(col, mix(stop(4), [1, 0.92, 0.55], 0.6), bell(h - 0.028, 0.014) * 0.9);
  const mint = mix(stop(4), [0.62, 1, 0.83], 0.85);
  col = mix(col, mint, bell(h - 0.009, 0.0065 + 0.004 * bell(u - 0.55, 0.4)));
  col = mix(col, [1, 0.97, 0.85], bell(h - 0.006, 0.0032) * (0.55 + 0.45 * Math.sin(u * 3 + drift * 0.5)));
  let under = mix(stop(3), stop(2), smoothstep(0.008, 0.035, -h));
  under = mix(under, stop(1), smoothstep(0.03, 0.075, -h));
  under = mix(under, stop(0), smoothstep(0.055, 0.17, -h));
  under = mix(under, stop(4), bell(h + 0.006, 0.006) * 0.8);
  return mix(col, under, smoothstep(0.004, -0.005, h));
}

function auroraScene({ u, v, px, py, t, seed, stop }: Sample): Vec3 {
  const drift = t * 0.12 + seed * 3;
  const rays = noise(px * 17 - v * 3 + drift * 0.5, v * 2.2);
  const fine = noise(px * 55 + v * 9, v * 5 - drift * 0.3);
  const wave = 0.025 * Math.sin(u * 4 + drift) + 0.03 * (noise(px * 2.5 + drift * 0.15, py * 2.5 + drift * 0.15) - 0.5);
  const a = v - (0.11 + 0.17 * u + 0.06 * u * u) + wave;
  const b = v - (0.82 - 0.11 * u - 0.06 * u * u) - wave;
  let col = mix(stop(0), stop(1), smoothstep(0.75, 0.2, v) * 0.45 + 0.2 * noise(px * 4 + drift * 0.1, py * 4 + drift * 0.1));
  const one = bell(a, a < 0 ? 0.17 : 0.085);
  col = mix(col, stop(2), clamp(one * (0.85 + 0.4 * rays), 0, 1));
  col = mix(col, stop(3), bell(a - 0.015, a < 0.015 ? 0.08 : 0.04) * (0.55 + 0.6 * rays));
  col = mix(col, stop(1), smoothstep(0.1, 0, v) * 0.4);
  const curtain = smoothstep(-0.014, 0.02, b);
  let low = mix(stop(3), stop(2), smoothstep(0.02, 0.14, b));
  low = mix(low, stop(1), smoothstep(0.13, 0.32, b));
  const k = 0.84 + 0.3 * rays;
  col = mix(col, [low[0] * k, low[1] * k, low[2] * k], curtain);
  col = mix(col, stop(2), bell(b + 0.07, 0.07) * 0.45 * (0.5 + rays));
  col = mix(col, stop(4), bell(b + 0.012, b < -0.012 ? 0.045 : 0.018) * (0.45 + 0.5 * rays) * smoothstep(-0.2, 0.7, u));
  const g = 0.92 + 0.16 * fine;
  col = [col[0] * g, col[1] * g, col[2] * g];
  const cx = px * 70 + seed * 5;
  const cy = py * 70 + seed * 5;
  const ix = Math.floor(cx);
  const iy = Math.floor(cy);
  const pick = hash(ix, iy);
  if (pick > 0.95) {
    const ax = hash(ix + 3.1, iy + 3.1) * 0.7 + 0.15;
    const ay = hash(ix + 9.7, iy + 9.7) * 0.7 + 0.15;
    const d = Math.hypot(cx - ix - ax, cy - iy - ay) / 70;
    const twinkle = 0.55 + 0.45 * Math.sin(t * (0.4 + pick) + pick * 60);
    const speck = mix(stop(4), [1, 1, 1], 0.4);
    const amount = smoothstep(Math.max(1.5 / H, 0.0012), 0, d) * twinkle * (pick > 0.985 ? 1 : 0.5);
    col = [col[0] + speck[0] * amount, col[1] + speck[1] * amount, col[2] + speck[2] * amount];
  }
  return col;
}

/** `colors` replaces a scene's own five stops where its defaults are too pale to carry a cover. */
const COVERS: { id: string; scene: LightScene; render: (s: Sample) => Vec3; seed: number; t: number; colors?: readonly string[] }[] = [
  { id: "early-edge", scene: horizon, render: horizonScene, seed: 1, t: 2 },
  { id: "plum-cloth", scene: silk, render: silkScene, seed: 4, t: 6 },
  { id: "quiet-air", scene: haze, render: hazeScene, seed: 2, t: 3, colors: ["#5f74d9", "#8ea6f2", "#ddd6f7", "#f7aeb2", "#ee8577"] },
  { id: "tide-comb", scene: brush, render: brushScene, seed: 5, t: 4 },
  // The bright line rides higher than on the live scene, so the label sits on the dark side of it.
  { id: "kiln-line", scene: arc, render: (s) => arcScene({ ...s, v: s.v + 0.11, py: s.py + 0.11 }), seed: 1, t: 1 },
  { id: "green-drift", scene: aurora, render: auroraScene, seed: 3, t: 5 },
];

function buildRamp(colors: readonly string[]): Vec3[] {
  return Array.from({ length: LIGHT_RAMP_SIZE }, (_, i) => {
    const from = Math.min(Math.floor(i / 4), 3);
    const [r, g, b] = mixOklch(hexToRgb(colors[from]), hexToRgb(colors[from + 1]), i / 4 - from);
    return [r / 255, g / 255, b / 255];
  });
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  for (const cover of COVERS) {
    const table = buildRamp(cover.colors ?? cover.scene.colors);
    const stop = (i: number): Vec3 => [...table[i * 4]] as Vec3;
    const ramp = (value: number): Vec3 => {
      const x = clamp(value, 0, 1) * (LIGHT_RAMP_SIZE - 1);
      const i = Math.min(Math.floor(x), LIGHT_RAMP_SIZE - 2);
      return mix(table[i], table[i + 1], x - i);
    };
    const data = Buffer.alloc(W * H * 3);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const u = (x + 0.5) / W;
        const v = (y + 0.5) / H;
        const col = cover.render({ u, v, px: u * ASPECT, py: v, t: cover.t, seed: cover.seed, stop, ramp });
        // A fine film grain, as on the live scenes but light enough to stay small as WebP.
        const grain = (hash(x + cover.seed * 131, y) - 0.5) * (3 / 255);
        for (let c = 0; c < 3; c++) data[(y * W + x) * 3 + c] = Math.round(clamp(col[c] + grain, 0, 1) * 255);
      }
    }
    let quality = 82;
    let webp = await sharp(data, { raw: { width: W, height: H, channels: 3 } }).webp({ quality, effort: 6 }).toBuffer();
    while (webp.length > MAX_BYTES && quality > 30) {
      quality -= 6;
      webp = await sharp(data, { raw: { width: W, height: H, channels: 3 } }).webp({ quality, effort: 6 }).toBuffer();
    }
    if (webp.length > MAX_BYTES) throw new Error(`${cover.id} is ${webp.length} bytes, over the ${MAX_BYTES} limit`);
    fs.writeFileSync(path.join(OUT, `${cover.id}.webp`), webp);
    process.stdout.write(`${cover.id}.webp ${(webp.length / 1024).toFixed(1)} kB at quality ${quality}\n`);
  }
}

void main();
