/**
 * Where the creature goes on the call stage: open water found from the measured tiles, the motion
 * for each agent state, which tiles are cut out of it, and the note dots. No DOM.
 */

import type {
  BodySize,
  CallAgentState,
  CreatureNavigator,
  GapAnchor,
  NoteDrop,
  TileBox,
  TileLayer,
} from "@/lib/call-creatures/types";

const TAU = Math.PI * 2;
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const size = (v: number) => Math.max(1, Number.isFinite(v) ? v : 1);
/** Frame-rate independent smoothing factor. */
const damp = (dt: number, rate: number) => 1 - Math.exp(-dt * rate);
/** The same angle, in [from, from + 2 PI). */
const wrapFrom = (a: number, from: number) => ((((a - from) % TAU) + TAU) % TAU) + from;

interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The part of a tile where the face is. The creature never rests there. */
export function faceRect(tile: TileBox): Rect {
  return { x: tile.x + tile.width * 0.2, y: tile.y + tile.height * 0.1, width: tile.width * 0.6, height: tile.height * 0.74 };
}

/** True when point (`x`, `y`) sits on a face in any tile. */
export function isInsideAnyFace(x: number, y: number, tiles: readonly TileBox[]): boolean {
  return tiles.some((tile) => {
    const face = faceRect(tile);
    return x > face.x && x < face.x + face.width && y > face.y && y < face.y + face.height;
  });
}

function overlap(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/** How badly a creature at (`x`, `y`) would cover faces and tiles or be cut by the frame. */
function crowding(x: number, y: number, body: BodySize, w: number, h: number, tiles: readonly TileBox[]): number {
  const rect = { x: x - body.halfWidth, y: y - body.halfHeight, width: body.halfWidth * 2, height: body.halfHeight * 2 };
  const area = Math.max(1, rect.width * rect.height);
  let score = (1 - overlap(rect, { x: 0, y: 0, width: w, height: h }) / area) * 0.9;
  for (const tile of tiles) score += (overlap(rect, tile) * 0.6 + overlap(rect, faceRect(tile))) / area;
  return score;
}

const defaultBody = (w: number, h: number): BodySize => ({ halfWidth: Math.min(w, h) * 0.24, halfHeight: Math.min(w, h) * 0.12 });

/** Up to six resting places, the most open first. Never on a face; safe with no tiles or no size. */
export function computeGapAnchors(
  stageWidth: number,
  stageHeight: number,
  tiles: readonly TileBox[],
  body?: BodySize,
): GapAnchor[] {
  const w = size(stageWidth);
  const h = size(stageHeight);
  const shape = body ?? defaultBody(w, h);
  const padX = Math.min(w / 2, shape.halfWidth * 0.8);
  const padY = Math.min(h / 2, shape.halfHeight * 1.1);
  const spots: GapAnchor[] = [];
  for (let i = 0; i <= 14; i++) {
    for (let j = 0; j <= 10; j++) {
      const x = padX + ((w - padX * 2) * i) / 14;
      const y = padY + ((h - padY * 2) * j) / 10;
      if (isInsideAnyFace(x, y, tiles)) continue;
      // A small pull to the middle settles ties between equally open places.
      const score = crowding(x, y, shape, w, h, tiles) + Math.hypot(x / w - 0.5, y / h - 0.5) * 0.04;
      spots.push({ x, y, heading: x > w / 2 ? Math.PI : 0, depth: score < 0.12 ? 1 : -1, score });
    }
  }
  spots.sort((a, b) => a.score - b.score);
  const picked: GapAnchor[] = [];
  const apart = Math.max(Math.min(w, h) * 0.22, shape.halfWidth * 0.7);
  for (const spot of spots) {
    if (picked.every((p) => Math.hypot(p.x - spot.x, p.y - spot.y) > apart)) picked.push(spot);
    if (picked.length === 6) break;
  }
  return picked.length > 0 ? picked : [{ x: w / 2, y: h * 0.92, heading: 0, depth: -1, score: 1 }];
}

/** The open place nearest to a tile, or the most open one without a tile. */
export function anchorNear(anchors: readonly GapAnchor[], tile: TileBox | undefined, stageWidth: number): GapAnchor {
  if (!tile) return anchors[0];
  const cx = tile.x + tile.width / 2;
  const cy = tile.y + tile.height / 2;
  const cost = (a: GapAnchor) => a.score + (Math.hypot(a.x - cx, a.y - cy) / size(stageWidth)) * 0.7;
  return anchors.reduce((best, a) => (cost(a) < cost(best) ? a : best), anchors[0]);
}

/** A navigator resting in the most open place. */
export function createNavigator(
  stageWidth: number,
  stageHeight: number,
  tiles: readonly TileBox[],
  body?: BodySize,
): CreatureNavigator {
  const anchors = computeGapAnchors(stageWidth, stageHeight, tiles, body);
  const start = anchorNear(anchors, tiles.find((t) => t.speaking), stageWidth);
  return {
    x: start.x,
    y: start.y,
    z: start.depth,
    vx: 0,
    vy: 0,
    heading: start.heading === 0 ? 0.25 : Math.PI - 0.25,
    side: start.heading,
    pitch: 0,
    roll: 0,
    phase: 0.18,
    clock: 0,
    pulsePhase: 0,
    tagOpacity: 1,
    size: 1,
    orbitAngle: 0,
    idleTimer: 0,
    idleIndex: 0,
    noteTimer: 0,
    landed: 0,
    drops: [],
  };
}

export interface StepNavigatorInput {
  readonly state: CallAgentState;
  readonly tiles: readonly TileBox[];
  readonly stageWidth: number;
  readonly stageHeight: number;
  readonly level: number;
  /** Stay in place, for example while the tag is hovered. */
  readonly holdStill: boolean;
  /** Narrow stage: smaller creature, always behind the tiles. */
  readonly mobile: boolean;
  /** Half the creature's size on screen at size 1. */
  readonly body?: BodySize;
  /** Where note dots land. */
  readonly notesTarget?: { readonly x: number; readonly y: number };
}

/** How big each state draws the creature. */
const STATE_SIZE: Record<CallAgentState, number> = { listening: 1, noting: 0.58, speaking: 1.08, idle: 0.82, leaving: 0.9 };

/** Advances the creature by `dt` seconds. Changing state halfway steers on from the current motion. */
export function stepNavigator(nav: CreatureNavigator, dtRaw: number, input: StepNavigatorInput): void {
  const dt = clamp(Number.isFinite(dtRaw) ? dtRaw : 0, 0, 0.05);
  const w = size(input.stageWidth);
  const h = size(input.stageHeight);
  const level = clamp(Number.isFinite(input.level) ? input.level : 0, 0, 1);
  const { state, tiles } = input;
  const base = input.body ?? defaultBody(w, h);
  // A narrow stage has only open water to circle in, so noting does not need to shrink as much.
  const scale = input.mobile && state === "noting" ? 0.8 : STATE_SIZE[state];
  const body = { halfWidth: base.halfWidth * scale, halfHeight: base.halfHeight * scale };

  nav.clock += dt;
  stepDrops(nav, dt);
  nav.tagOpacity += ((state === "leaving" ? 0 : 1) - nav.tagOpacity) * damp(dt, 5);

  if (input.holdStill) {
    // It hovers where it is, fins working slowly.
    nav.phase = (nav.phase + dt * 0.24) % 1;
    nav.vx *= 1 - damp(dt, 8);
    nav.vy *= 1 - damp(dt, 8);
    nav.x += nav.vx * dt;
    nav.y += nav.vy * dt;
    return;
  }

  const beat = { listening: 0.5 + level * 0.25, noting: 0.75, speaking: 0.65 + level, idle: 0.36, leaving: 1.05 }[state];
  nav.phase = (nav.phase + dt * beat) % 1;
  nav.pulsePhase = (nav.pulsePhase + dt * (0.5 + level * 0.8)) % 1;

  const speaker = tiles.find((t) => t.speaking) ?? tiles[0];
  const anchors = computeGapAnchors(w, h, tiles, body);
  let targetX = nav.x;
  let targetY = nav.y;
  let depth = 1;
  /** A heading the state asks for; null follows the direction of travel. */
  let heading: number | null = null;
  let pitch = clamp(-nav.vy / (h * 0.5), -0.22, 0.22);
  let speed = w * 0.09;

  if (state === "listening") {
    const home = anchorNear(anchors, speaker, w);
    // A slow patrol beside the speaker, turning at each end.
    targetX = home.x + Math.sin(nav.clock * 0.4) * Math.min(w * 0.11, 130);
    // Now and then it dips lower, so it crosses the tiles' corners on the way.
    targetY = home.y + Math.sin(nav.clock * 0.27) * h * 0.04 + (0.5 - 0.5 * Math.cos(nav.clock * 0.17)) * h * 0.2 * (home.y > h / 2 ? -1 : 1);
    depth = Math.sin(nav.clock * 0.21) > -0.35 ? 1 : -1;
  } else if (state === "noting") {
    // Circles the speaker's tile: over the lower half, behind the upper half.
    nav.orbitAngle = (nav.orbitAngle + dt * 0.7) % TAU;
    const cos = Math.cos(nav.orbitAngle);
    const sin = Math.sin(nav.orbitAngle);
    // On a narrow stage it is always behind the tiles, so it circles in open water instead.
    const tile = input.mobile ? undefined : speaker;
    const cx = tile ? tile.x + tile.width / 2 : anchors[0].x;
    const cy = tile ? tile.y + tile.height / 2 : anchors[0].y;
    const rx = tile ? tile.width / 2 + body.halfWidth * 0.6 : w * 0.17;
    const ry = tile ? tile.height / 2 + body.halfHeight * 0.9 : Math.min(28, h * 0.05);
    // The frame flattens the circle where the tile sits close to an edge.
    const padX = Math.min(w / 2, body.halfWidth * 0.8);
    const padY = Math.min(h / 2, body.halfHeight);
    targetX = clamp(cx + cos * rx, padX, w - padX);
    targetY = clamp(cy + sin * ry, padY, h - padY);
    depth = sin >= 0 ? 1 : -1;
    heading = Math.atan2(cos * 0.9, -sin);
    speed = w * 0.3;
    nav.noteTimer += dt;
    if (nav.noteTimer >= 0.26 && nav.drops.length < 16) {
      nav.noteTimer = 0;
      const to = input.notesTarget ?? { x: w - 100, y: h - 60 };
      nav.drops.push({ fromX: nav.x, fromY: nav.y, toX: to.x, toY: to.y, age: 0, life: 1.5 });
    }
  } else if (state === "speaking") {
    // Comes to open water near the middle and turns three quarters toward the viewer.
    const middle = (a: GapAnchor) => a.score + Math.hypot(a.x / w - 0.5, a.y / h - 0.5) * 0.9;
    const home = anchors.reduce((best, a) => (middle(a) < middle(best) ? a : best), anchors[0]);
    targetX = home.x + Math.sin(nav.clock * 0.8) * Math.min(18, w * 0.02);
    targetY = home.y + Math.sin(nav.clock * 1.15) * 8 - level * 10;
    const toward = home.x > w / 2 ? 1 : -1;
    // A small creature on a narrow stage keeps more of its side in view, so it still reads.
    const turn = input.mobile ? 1.05 : 0.68;
    heading = Math.PI / 2 + toward * turn + Math.sin(nav.clock * 0.7) * (input.mobile ? 0.2 : 0.34);
    pitch = level * 0.07 * Math.sin(nav.clock * 2.6);
  } else if (state === "idle") {
    // Drifts along the edges, partly out of the frame.
    nav.idleTimer += dt;
    if (nav.idleTimer > 9) {
      nav.idleTimer = 0;
      nav.idleIndex += 1;
    }
    const edges = [
      [w - body.halfWidth * 0.55, h * 0.16],
      [body.halfWidth * 0.55, h * 0.52],
      [w - body.halfWidth * 0.55, h * 0.74],
      [w * 0.52, h - body.halfHeight * 0.7],
    ].filter(([x, y]) => !isInsideAnyFace(x, y, tiles));
    const pick = edges.length > 0 ? edges[nav.idleIndex % edges.length] : [anchors[0].x, anchors[0].y];
    targetX = pick[0] + Math.sin(nav.clock * 0.3) * 30;
    targetY = pick[1] + Math.sin(nav.clock * 0.22) * 18;
    speed = w * 0.045;
  } else {
    // Swims out past the nearer side, and stays out.
    const right = nav.x >= w / 2;
    targetX = right ? w + base.halfWidth * 1.5 : -base.halfWidth * 1.5;
    targetY = clamp(nav.y, h * 0.2, h * 0.8);
    heading = right ? 0.1 : Math.PI - 0.1;
    speed = w * 0.4;
  }

  // Steering: velocity eases toward the target, so a change of plan is a curve, not a jump.
  const dx = targetX - nav.x;
  const dy = targetY - nav.y;
  const distance = Math.hypot(dx, dy);
  const wanted = distance > 0.5 ? Math.min(speed, distance * 1.5) / distance : 0;
  nav.vx += (dx * wanted - nav.vx) * damp(dt, 2.6);
  nav.vy += (dy * wanted - nav.vy) * damp(dt, 2.6);
  nav.x += nav.vx * dt;
  nav.y += nav.vy * dt;
  nav.z = input.mobile ? -1 : depth;

  if (nav.vx > 12) nav.side = 0;
  else if (nav.vx < -12) nav.side = Math.PI;
  const circling = state === "noting";
  const sway = 0.24 + Math.sin(nav.clock * 0.55) * 0.22;
  const goal = heading ?? (nav.side === 0 ? sway : Math.PI - sway);
  // Turns between left and right pass through facing the viewer; circling takes the short way.
  const diff = circling ? wrapFrom(goal - nav.heading, -Math.PI) : wrapFrom(goal, -Math.PI / 2) - wrapFrom(nav.heading, -Math.PI / 2);
  const turn = clamp(diff * damp(dt, 3), -dt * 1.9, dt * 1.9);
  nav.heading = wrapFrom(nav.heading + turn, -Math.PI);

  nav.pitch += (pitch - nav.pitch) * damp(dt, 4);
  nav.roll += (clamp(diff * 0.16, -0.22, 0.22) - nav.roll) * damp(dt, 3);
  nav.size += (scale - nav.size) * damp(dt, 2.5);
}

/** Where a note dot is at `age`: a short fall, then a sweep under the tiles to the notes strip. */
export function dropPoint(drop: NoteDrop, age: number): { x: number; y: number } {
  const p = clamp(age / drop.life, 0, 1);
  const q = p * p * (3 - 2 * p);
  const midX = drop.fromX + (drop.toX - drop.fromX) * 0.15;
  const midY = Math.max(drop.fromY, drop.toY) + 60;
  const a = (1 - q) * (1 - q);
  const b = 2 * (1 - q) * q;
  return { x: a * drop.fromX + b * midX + q * q * drop.toX, y: a * drop.fromY + b * midY + q * q * drop.toY };
}

/** Moves note dots along their arcs and counts the ones that land. */
function stepDrops(nav: CreatureNavigator, dt: number): void {
  for (let i = nav.drops.length - 1; i >= 0; i--) {
    const drop = nav.drops[i];
    drop.age += dt;
    if (drop.age >= drop.life) {
      nav.drops.splice(i, 1);
      nav.landed += 1;
    }
  }
}

export interface LayerInput {
  readonly tiles: readonly TileBox[];
  /** Box of the drawn creature. */
  readonly body: { readonly minX: number; readonly minY: number; readonly maxX: number; readonly maxY: number };
  /** Number of the creature's dots inside a rectangle. */
  readonly dotsIn: (rect: Rect) => number;
  readonly z: number;
  readonly mobile: boolean;
  /** Where the creature is going, in CSS px per second, so a tile can choose early. */
  readonly velocity?: { readonly x: number; readonly y: number };
  /** Seconds since the last call; 0 applies at once. */
  readonly dt: number;
}

/**
 * Decides, tile by tile, whether the creature passes over it or behind it. The choice is made
 * before they touch and only ever flips to "behind", as soon as the body reaches the face.
 */
export function layerTiles(layers: Map<string, TileLayer>, input: LayerInput): void {
  const { body, dt } = input;
  // The core of the body, stretched along the next few seconds of travel.
  const ax = (input.velocity?.x ?? 0) * 3;
  const ay = (input.velocity?.y ?? 0) * 3;
  const insetX = (body.maxX - body.minX) * 0.12;
  const insetY = (body.maxY - body.minY) * 0.18;
  const path = {
    x: body.minX + insetX + Math.min(0, ax),
    y: body.minY + insetY + Math.min(0, ay),
    width: body.maxX - body.minX - insetX * 2 + Math.abs(ax),
    height: body.maxY - body.minY - insetY * 2 + Math.abs(ay),
  };
  for (const tile of input.tiles) {
    const layer = layers.get(tile.id) ?? { under: true, amount: 1 };
    const touching = body.maxX > tile.x && body.minX < tile.x + tile.width && body.maxY > tile.y && body.minY < tile.y + tile.height;
    const face = faceRect(tile);
    if (input.mobile) {
      layer.under = true;
    } else if (!touching) {
      layer.under = input.z < 0 || overlap(path, face) > 0;
    } else if (input.dotsIn(face) > 6) {
      layer.under = true;
    }
    const goal = layer.under ? 1 : 0;
    const step = dt > 0 && touching ? dt / 0.22 : 1;
    layer.amount += clamp(goal - layer.amount, -step, step);
    layers.set(tile.id, layer);
  }
}
