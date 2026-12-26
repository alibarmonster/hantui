/**
 * Turns garden sprites into pictures. `crayon.ts` lays the thick wax; this adds what makes it read
 * as a hand on paper: thin overlapping drags of uneven pressure, flicks past the edge and paper
 * tooth where the crayon skipped. Also a paper grain tile to press over the finished canvas.
 */
import { renderCrayonPart, type CrayonContext, type CrayonPart, type CrayonRenderOptions, type CrayonSpec, type CrayonSurface } from "@/lib/crayon";
import type { GardenSprite } from "@/lib/garden/types";
import { createRandom, type Random } from "@/lib/random";

type XY = readonly [number, number];

/** Side of the square grain tile, in CSS pixels. */
export const GARDEN_GRAIN_SIZE = 240;

function mix(color: string, other: string, share: number): string {
  const a = parseInt(color.slice(1), 16);
  const b = parseInt(other.slice(1), 16);
  const channel = (shift: number) => Math.round(((a >> shift) & 255) * (1 - share) + ((b >> shift) & 255) * share);
  return `#${((1 << 24) | (channel(16) << 16) | (channel(8) << 8) | channel(0)).toString(16).slice(1)}`;
}

/** Smooth seeded noise, 0 to 1: where the hand pressed hard and where it skated. */
function pressure(random: Random, cell: number) {
  const table = Array.from({ length: 256 }, () => random.next());
  const value = (x: number, y: number) => table[(Math.imul(x, 73) ^ Math.imul(y, 151)) & 255];
  return (x: number, y: number) => {
    const gx = Math.floor(x / cell);
    const gy = Math.floor(y / cell);
    const fx = x / cell - gx;
    const fy = y / cell - gy;
    const top = value(gx, gy) * (1 - fx) + value(gx + 1, gy) * fx;
    const bottom = value(gx, gy + 1) * (1 - fx) + value(gx + 1, gy + 1) * fx;
    return top * (1 - fy) + bottom * fy;
  };
}

/** A thin, slightly crooked drag: one filled sliver along `angle`. */
function sliver(ctx: CrayonContext, x: number, y: number, angle: number, length: number, width: number, random: Random) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const at = (t: number, s: number): XY => [x + dx * t * length - dy * s * width, y + dy * t * length + dx * s * width];
  const wobble = () => random.range(-0.45, 0.45);
  const points = [at(-0.5, wobble()), at(-0.2, -0.5 + wobble()), at(0.2, -0.5 + wobble()), at(0.5, wobble()), at(0.18, 0.5 + wobble()), at(-0.22, 0.5 + wobble())];
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
}

/** The area a spec covers around its pivot, and which way the hand moves at a point. */
function frame(spec: CrayonSpec) {
  if (spec.kind === "petal" || spec.kind === "leaf") {
    const bend = spec.bend ?? 0;
    const reach = spec.width / 2 + Math.abs(bend) * spec.length;
    return {
      box: [-reach, -spec.length, reach, 0] as const,
      // Petals are colored from the heart outwards, leaves slant away from the middle vein.
      angle: (x: number, y: number) => {
        const up = Math.atan2(-spec.length * 0.7, x * 0.9);
        return spec.kind === "leaf" ? up + (x < 0 ? -0.55 : 0.55) : up + (bend * -y) / spec.length;
      },
    };
  }
  const xs = spec.points.filter((_, i) => i % 2 === 0).map((x) => x - spec.points[0]);
  const ys = spec.points.filter((_, i) => i % 2 === 1).map((y) => y - spec.points[1]);
  const pad = spec.width;
  const end = xs.length - 1;
  const overall = Math.atan2(ys[end] - ys[0], xs[end] - xs[0]);
  return { box: [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad] as const, angle: () => overall };
}

/** Hand-made wear on top of a finished part. The context still has the part's own origin. */
function weather(ctx: CrayonContext, spec: CrayonSpec, random: Random) {
  const { box, angle } = frame(spec);
  const [left, top, right, bottom] = box;
  const area = (right - left) * (bottom - top);
  const size = Math.max(right - left, bottom - top);
  const press = pressure(random, Math.max(9, Math.min(34, size / 7)));
  const { base, strokes } = spec.paint;
  const lead = strokes[0] ?? base;
  const tones = [mix(lead, "#ffffff", 0.4), mix(lead, "#1c1830", 0.45), strokes[strokes.length - 1] ?? base, strokes[1] ?? lead, mix(base, "#ffe9a8", 0.3)];
  const long = Math.max(7, Math.min(64, size * 0.2));
  const drags = Math.min(900, Math.round(area / 210));
  const point = (): XY => [random.range(left, right), random.range(top, bottom)];

  ctx.save();
  // Overlapping drags, only where there is already wax.
  ctx.globalCompositeOperation = "source-atop";
  for (const tone of tones) {
    ctx.fillStyle = tone;
    ctx.globalAlpha = random.range(0.55, 0.85);
    ctx.beginPath();
    for (let i = 0; i < drags / tones.length; i++) {
      const [x, y] = point();
      sliver(ctx, x, y, angle(x, y) + random.range(-0.14, 0.14), long * random.range(0.35, 1.25), random.range(0.7, 2.5), random);
    }
    ctx.fill();
  }

  // A few fat strokes on top, all leaning the same way, so the hand shows.
  for (const tone of [tones[1], tones[0], base]) {
    ctx.fillStyle = tone;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    for (let i = 0; i < Math.min(16, area / 2600); i++) {
      const [x, y] = point();
      sliver(ctx, x, y, angle(x, y) + 0.22 + random.range(-0.06, 0.06), long * random.range(0.8, 1.5), random.range(2.4, 4.6), random);
    }
    ctx.fill();
  }

  // Paper tooth: flecks and skips, thickest where the pressure was light.
  ctx.globalCompositeOperation = "destination-out";
  for (const alpha of [0.9, 0.5]) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#000000";
    ctx.beginPath();
    for (let i = 0; i < Math.min(2200, area / 44); i++) {
      const [x, y] = point();
      if (press(x, y) > random.range(0.2, 0.6)) continue;
      sliver(ctx, x, y, angle(x, y) + random.range(-0.12, 0.12), random.range(2.5, 8), random.range(0.6, 1.6), random);
    }
    ctx.fill();
  }

  // A few long skips where two passes of the crayon never met.
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  for (let i = 0; i < Math.min(60, area / 1500); i++) {
    const [x, y] = point();
    sliver(ctx, x, y, angle(x, y) + random.range(-0.1, 0.1), long * random.range(0.5, 1.1), random.range(0.6, 1.5), random);
  }
  ctx.fill();

  // Flicks where the hand ran past the edge.
  if ((spec.kind === "petal" || spec.kind === "leaf") && spec.length > 56) {
    // A broken darker line drawn round part of the edge, never closing.
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = tones[1];
    ctx.beginPath();
    const profile = (u: number) => (spec.width / 2) * Math.sin(Math.PI * Math.min(0.96, u ** (spec.kind === "petal" && spec.shape && spec.shape !== "pointed" ? 1.35 : 0.8))) ** 0.8;
    const steps = Math.max(5, Math.round(spec.length / 9));
    for (const side of [-1, 1]) {
      const from = random.range(0.05, 0.4);
      const to = random.range(0.68, 0.99);
      for (let i = 0; i < steps; i++) {
        const u = from + ((to - from) * i) / steps;
        const next = from + ((to - from) * (i + 1)) / steps;
        const lean = (t: number) => (spec.bend ?? 0) * spec.length * t * t;
        const ax = side * profile(u) + lean(u);
        const bx = side * profile(next) + lean(next);
        const ay = -u * spec.length;
        const by = -next * spec.length;
        if (random.chance(0.18)) continue;
        sliver(ctx, (ax + bx) / 2 + random.range(-1.5, 1.5), (ay + by) / 2, Math.atan2(by - ay, bx - ax), Math.hypot(bx - ax, by - ay) * 1.5, random.range(1.4, 3.2), random);
      }
    }
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = lead;
    ctx.beginPath();
    const flicks = Math.round(Math.max(3, Math.min(26, spec.length / 7)));
    for (let i = 0; i < flicks; i++) {
      const u = random.range(0.3, 0.97);
      const side = random.chance(0.5) ? 1 : -1;
      const x = (side * spec.width * Math.sin(Math.PI * u ** 0.8) * 0.45) + (spec.bend ?? 0) * spec.length * u * u;
      const y = -u * spec.length;
      sliver(ctx, x, y, angle(x, y) + side * random.range(0, 0.25), long * random.range(0.25, 0.6), random.range(0.8, 2), random);
    }
    ctx.fill();
  }
  ctx.restore();
}

function canvasSurface(width: number, height: number): CrayonSurface | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  return context ? { image: canvas, context, release: () => void (canvas.width = canvas.height = 0) } : null;
}

/** One weathered crayon piece. */
function renderPiece(spec: CrayonSpec, options: CrayonRenderOptions): CrayonPart | null {
  const make = options.createSurface ?? canvasSurface;
  const captured: { context?: CrayonContext } = {};
  const part = renderCrayonPart(spec, {
    ...options,
    createSurface: (width, height) => {
      const surface = make(width, height);
      captured.context = surface?.context;
      return surface;
    },
  });
  if (part && captured.context) weather(captured.context, spec, createRandom(`${spec.seed ?? 1}:hand`));
  return part;
}

/**
 * Renders a sprite to one picture whose pivot is the sprite's origin. Returns `null` when no canvas
 * can be made. Render in idle time, a few at a time.
 */
export function renderGardenSprite(sprite: GardenSprite, options: CrayonRenderOptions = {}): CrayonPart | null {
  const [first] = sprite.pieces;
  if (!first) return null;
  if (sprite.pieces.length === 1 && !first.x && !first.y && !first.rotation) return renderPiece(first.spec, options);

  const dpr = Math.min(2, Math.max(0.5, options.dpr || 1));
  const done = sprite.pieces.map((piece) => ({ piece, part: renderPiece(piece.spec, options) }));
  let left = 0;
  let top = 0;
  let right = 0;
  let bottom = 0;
  for (const { piece, part } of done) {
    if (!part) continue;
    const cos = Math.cos(piece.rotation);
    const sin = Math.sin(piece.rotation);
    for (const cx of [-part.pivot.x, part.width - part.pivot.x]) {
      for (const cy of [-part.pivot.y, part.height - part.pivot.y]) {
        const x = piece.x + cx * cos - cy * sin;
        const y = piece.y + cx * sin + cy * cos;
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x);
        bottom = Math.max(bottom, y);
      }
    }
  }
  left = Math.floor(left);
  top = Math.floor(top);
  const pixelWidth = Math.max(1, Math.ceil((right - left) * dpr));
  const pixelHeight = Math.max(1, Math.ceil((bottom - top) * dpr));
  let surface = (options.createSurface ?? canvasSurface)(pixelWidth, pixelHeight);
  if (surface) {
    surface.context.setTransform(dpr, 0, 0, dpr, -left * dpr, -top * dpr);
    for (const { piece, part } of done) part?.draw(surface.context, piece.x, piece.y, piece.rotation);
  }
  const strokes = done.reduce((sum, { part }) => sum + (part?.strokes ?? 0), 0);
  for (const { part } of done) part?.dispose();
  if (!surface) return null;
  const { image } = surface;
  const width = pixelWidth / dpr;
  const height = pixelHeight / dpr;
  const pivot = { x: -left, y: -top };
  return {
    width,
    height,
    pivot,
    strokes,
    draw(ctx, x, y, rotation = 0, scale = 1) {
      if (!surface) return;
      ctx.save();
      ctx.translate(x, y);
      if (rotation) ctx.rotate(rotation);
      if (scale !== 1) ctx.scale(scale, scale);
      ctx.drawImage(image, -pivot.x, -pivot.y, width, height);
      ctx.restore();
    },
    dispose() {
      surface?.release?.();
      surface = null;
    },
  };
}

/** A seamless tile of paper pits. Render once and press it over the art with {@link pressGrain}. */
export function renderGrainTile(options: CrayonRenderOptions = {}): CrayonSurface | null {
  const dpr = Math.min(2, Math.max(0.5, options.dpr || 1));
  const size = GARDEN_GRAIN_SIZE;
  const surface = (options.createSurface ?? canvasSurface)(Math.ceil(size * dpr), Math.ceil(size * dpr));
  if (!surface) return null;
  const ctx = surface.context;
  const random = createRandom("garden-paper");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#000000";
  const tooth = pressure(random, 6);
  for (const [count, alpha, length, width] of [
    [2600, 0.5, 3.2, 1.6],
    [1300, 0.25, 6, 2.4],
    [520, 0.85, 3, 1.8],
  ]) {
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      // Kept off the border so the tile repeats without cut flecks.
      const x = random.range(5, size - 5);
      const y = random.range(5, size - 5);
      if (tooth(x, y) < 0.42) continue;
      sliver(ctx, x, y, random.range(-0.75, -0.5), length * random.range(0.5, 1.3), width * random.range(0.6, 1.2), random);
    }
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  return surface;
}

/**
 * Bites the paper grain out of everything drawn so far. The canvas must be transparent over the
 * flat background color, so the pits show paper. `width` and `height` are in the context's units.
 */
export function pressGrain(ctx: CrayonContext, tile: CrayonSurface, width: number, height: number) {
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  ctx.globalAlpha = 0.66;
  for (let y = 0; y < height; y += GARDEN_GRAIN_SIZE) {
    for (let x = 0; x < width; x += GARDEN_GRAIN_SIZE) ctx.drawImage(tile.image, x, y, GARDEN_GRAIN_SIZE, GARDEN_GRAIN_SIZE);
  }
  ctx.restore();
}
