/**
 * The `hare` scene: a white hare on ringed orange sand. It hops to where you point or tap, and the
 * bands bend round after it. The words belong on a dark card at `copy`: put light text on it, never
 * on the sand.
 *
 * The component must call `actor.paint` before the parts, the still picture included, or the sand
 * bands and the card are missing. `paint` draws the card with a ragged edge; a component that wants
 * the words readable before the art arrives should also color `copy` with {@link HARE_CARD}.
 */
import type { CrayonContext, CrayonPaint, CrayonSpec } from "@/lib/crayon";
import type { GardenPose } from "@/lib/garden/draw";
import { createGarden, GARDEN_PAINT, type Garden } from "@/lib/garden/flowers";
import type { GardenActor, GardenInput, GardenModule, GardenMood } from "@/lib/garden/motion";
import type { GardenPart, GardenPiece, GardenRect, GardenScene } from "@/lib/garden/types";
import { createRandom } from "@/lib/random";

const NARROW = 640;
const BACKGROUND = "#e2560f";
/** The color of the card under the words. */
export const HARE_CARD = "#221d27";
const SAND = "#f5a41d";
const GRAINS = ["#ffc13d", "#ee7a14", "#c94310"] as const;
const TAU = Math.PI * 2;
const FUR: CrayonPaint = { base: "#f3f0ea", strokes: ["#ffffff", "#e4e2f2", "#f8efe2", "#cbc8e6"] };
const SHADE: CrayonPaint = { base: "#cfcbe6", strokes: ["#e4e2f2", "#b5b0da", "#f3f0ea"] };
const PINK: CrayonPaint = { base: "#e9929a", strokes: ["#f4b4b4", "#d96f7f"] };
const INK: CrayonPaint = { base: "#241c30", strokes: ["#3a2850", "#1c1a36"] };
const SHADOW: CrayonPaint = { base: "#a83a12", strokes: ["#8f2c18", "#b8480f", "#6e2440"] };

const round = (value: number) => Math.round(value * 100) / 100;
const piece = (spec: CrayonSpec, x = 0, y = 0, rotation = 0): GardenPiece => ({ spec, x: round(x), y: round(y), rotation: round(rotation) });

/** An egg of wax `length` long and `width` wide, centered at `x`, `y`, its broad end toward `turn`. */
function oval(seed: string, s: number, x: number, y: number, width: number, length: number, turn: number, paint: CrayonPaint): GardenPiece {
  return piece(
    { kind: "petal", shape: "round", length: round(length * s), width: round(width * s), wax: round(Math.max(1.8, Math.min(6, Math.min(width, length) * s * 0.09))), seed, paint },
    (x - (Math.sin(turn) * length) / 2) * s,
    (y + (Math.cos(turn) * length) / 2) * s,
    turn,
  );
}

/** Twice over, so the sand does not show through the fur. */
function solid(seed: string, s: number, x: number, y: number, width: number, length: number, turn: number, paint: CrayonPaint = FUR) {
  return [1, 0.86, 0.66].map((share, i) => oval(`${seed}${i}`, s, x, y, width * share, length * (0.14 + share * 0.86), turn, paint));
}

/** The same drawing facing the other way. */
function mirror(p: GardenPiece): GardenPiece {
  const spec = p.spec;
  const flipped: CrayonSpec =
    spec.kind === "stem" || spec.kind === "ribbon" ? { ...spec, points: spec.points.map((v, i) => (i % 2 ? v : -v)) } : { ...spec, bend: -(spec.bend ?? 0) };
  return { spec: flipped, x: -p.x, y: p.y, rotation: -p.rotation };
}

/** Sitting, facing right, standing on the origin. */
function sitting(s: number): GardenPiece[] {
  return [
    ...solid("tail", s, -84, -40, 46, 46, -1.6),
    ...solid("far-leg", s, 56, -36, 22, 76, 3.1, SHADE),
    ...solid("body", s, -6, -82, 100, 150, 0.6),
    ...solid("chest", s, 30, -84, 68, 102, 0.12),
    oval("rim", s, -35, -61, 112, 122, -0.35, SHADE),
    ...solid("haunch", s, -39, -54, 104, 112, -0.35),
    oval("fold", s, -20, -44, 22, 84, 1.05, SHADE),
    ...solid("foot", s, -12, -11, 30, 98, 1.6),
    ...solid("leg", s, 36, -38, 26, 82, 3.22),
    ...solid("paw", s, 46, -8, 22, 36, 1.57),
  ];
}

/** Stretched out mid-hop, facing right, over the same ground point. */
function leaping(s: number): GardenPiece[] {
  return [
    ...solid("l-tail", s, -108, -96, 42, 44, -1.2),
    ...solid("l-far", s, -100, -46, 26, 100, -2.2, SHADE),
    ...solid("l-reach", s, 80, -54, 20, 92, 2.0, SHADE),
    ...solid("l-body", s, -4, -82, 92, 184, 1.36),
    oval("l-rim", s, -52, -80, 86, 110, 1.1, SHADE),
    ...solid("l-haunch", s, -57, -74, 78, 102, 1.1),
    ...solid("l-hind", s, -106, -54, 30, 110, -1.95),
    ...solid("l-fore", s, 64, -52, 24, 92, 2.35),
  ];
}

/** The head, turning on the neck. */
function head(s: number): GardenPiece[] {
  return [
    ...solid("skull", s, 18, -28, 76, 92, 1.0),
    ...solid("muzzle", s, 40, -18, 42, 50, 1.9),
    oval("cheek", s, 16, -10, 30, 52, 1.5, SHADE),
    oval("eye", s, 28, -38, 15, 18, 0.25, INK),
    oval("eye2", s, 28, -38, 11, 14, 0.25, INK),
    oval("glint", s, 31, -42, 6, 7, 0, FUR),
    oval("nose", s, 63, -24, 14, 11, 1.8, PINK),
    ...[-6, 8].map((dy, i) =>
      piece({ kind: "stem", points: [0, 0, round(20 * s), round(dy * 0.4 * s), round(38 * s), round(dy * s)], width: round(Math.max(1.4, 2.4 * s)), taper: 0.5, seed: `whisker-${i}`, paint: SHADE }, 56 * s, -16 * s),
    ),
  ];
}

/** One long ear standing on its root, dark at the tip. */
function ear(s: number): GardenPiece[] {
  return [
    ...solid("ear", s, 0, -60, 36, 126, 0),
    oval("ear-in", s, 2, -58, 15, 84, 0, PINK),
    piece({ kind: "petal", length: round(36 * s), width: round(24 * s), seed: "ear-tip", paint: INK }, 0, -92 * s),
  ];
}

interface Geometry {
  s: number;
  home: { x: number; y: number };
}

const layouts = new WeakMap<GardenScene, Geometry>();

function layout(width: number, height: number, seed: string | number): GardenScene {
  const narrow = width < NARROW;
  const copy: GardenRect = narrow
    ? { x: 12, y: Math.round(height * 0.6), width: width - 24, height: Math.round(height * 0.385) }
    : { x: Math.round(width * 0.04), y: Math.round(height * 0.4), width: Math.round(Math.min(440, width * 0.36)), height: Math.round(height * 0.53) };
  const s = narrow ? Math.min(width / 450, copy.y / 560) : Math.min(width / 1440, height / 900) * 1.05;
  const home = narrow
    ? { x: Math.round(width * 0.48), y: Math.round(copy.y * 0.66) }
    : { x: Math.round((copy.x + copy.width + width) / 2), y: Math.round(height * 0.6) };

  const garden: Garden = createGarden(seed);
  const place = (name: string, pieces: GardenPiece[], layer: GardenPart["layer"], x: number, y: number, rotation = 0, shown = true) => {
    const group = garden.group(name, "plant", home.x, home.y);
    garden.place(garden.sprite(name, pieces), group, layer, x, y, rotation, shown ? 1 : 0);
  };

  place("shadow", [oval("shadow", s, 0, 0, 46, 200, Math.PI / 2, SHADOW), oval("shadow2", s, -10, 2, 34, 160, Math.PI / 2, SHADOW)], "ground", home.x, home.y + 2 * s);
  // Both ways round, sitting and leaping; the actor shows one set.
  for (const [way, side] of [
    ["right", 1],
    ["left", -1],
  ] as const) {
    const face = (pieces: GardenPiece[]) => (side > 0 ? pieces : pieces.map(mirror));
    const shown = way === "left";
    const x = (dx: number) => home.x + side * dx * s;
    // Far ear first, then body, head, near ear.
    place(`${way}-ear-far`, face(ear(s)), "stem", x(46), home.y - 184 * s, side * -0.42, shown);
    place(`${way}-sit`, face(sitting(s)), "leaf", home.x, home.y, 0, shown);
    place(`${way}-leap`, face(leaping(s)), "leaf", home.x, home.y, 0, false);
    place(`${way}-head`, face(head(s)), "bloom", x(34), home.y - 130 * s, 0, shown);
    place(`${way}-ear`, face(ear(s)), "front", x(52), home.y - 186 * s, side * -0.02, shown);
  }
  // A few pale stones and dry tufts for the eye to measure the hops against.
  const random = garden.random.fork("tufts");
  const tufts: [number, number][] = narrow
    ? [
        [0.14, 0.2],
        [0.87, 0.86],
      ]
    : [
        [0.43, 0.14],
        [0.93, 0.78],
        [0.5, 0.9],
      ];
  tufts.forEach(([px, py], i) => {
    const blades = Array.from({ length: 6 }, (_, k) => {
      const turn = (k / 5 - 0.5) * 2 + random.range(-0.15, 0.15);
      const length = 54 * s * random.range(0.6, 1.1);
      return piece({ kind: "leaf", length: round(length), width: round(length * 0.22), bend: round(turn * 0.1), seed: `tuft${i}-${k}`, paint: k % 2 ? GARDEN_PAINT.deep : GARDEN_PAINT.teal }, (k - 2.5) * 5 * s, 0, turn);
    });
    const group = garden.group(`tuft-${i}`, "ground", px * width, py * (narrow ? copy.y : height));
    garden.place(garden.sprite(`tuft-${i}`, blades), group, "back", px * width, py * (narrow ? copy.y : height));
  });

  const scene = garden.scene("hare", width, height, BACKGROUND, copy);
  layouts.set(scene, { s, home });
  return scene;
}

interface Spring {
  value: number;
  speed: number;
}

function advance(spring: Spring, target: number, stiffness: number, damping: number, dt: number): boolean {
  spring.speed += ((target - spring.value) * stiffness - spring.speed * damping) * dt;
  spring.value += spring.speed * dt;
  if (Math.abs(spring.speed) < 0.01 && Math.abs(target - spring.value) < 0.01) {
    spring.value = target;
    spring.speed = 0;
    return false;
  }
  return true;
}

interface Info {
  way: number;
  role: "shadow" | "sit" | "leap" | "head" | "ear" | "still";
  /** Offset from the ground point at rest. */
  dx: number;
  dy: number;
}

const POINTS = 90;

function act(scene: GardenScene, seed: string | number): GardenActor {
  const { s, home } = layouts.get(scene) ?? { s: scene.height / 900, home: { x: scene.width * 0.66, y: scene.height * 0.6 } };
  const narrow = scene.width < NARROW;
  const { copy, width, height } = scene;
  const info = new Map<GardenPart, Info>();
  for (const part of scene.parts) {
    const [first, second] = part.group.split("-");
    const way = first === "left" ? -1 : first === "right" ? 1 : 0;
    const role: Info["role"] = way ? (second as Info["role"]) : first === "shadow" ? "shadow" : "still";
    info.set(part, { way, role, dx: part.x - home.x, dy: part.y - home.y });
  }

  const gap = Math.max(46, Math.max(width, height) / 17);
  const reach = Math.hypot(width, height) * 0.86;
  const rings = Math.ceil(reach / gap);
  const random = createRandom(`${seed}:sand`);
  const shape = new Float32Array((rings + 1) * (POINTS + 1));
  for (let k = 0; k <= rings; k++) {
    const a = random.range(0, TAU);
    const b = random.range(0, TAU);
    for (let i = 0; i < POINTS; i++) {
      const t = (i / POINTS) * TAU;
      shape[k * (POINTS + 1) + i] = Math.sin(t * 3 + a) * 0.3 + Math.sin(t * 5 + b) * 0.17 + Math.sin(t * 11 + a * 2) * 0.05 + random.range(-0.055, 0.055);
    }
  }
  const grains = Float32Array.from({ length: rings * 60 * 4 }, (_, i) => (i % 4 === 0 ? random.int(0, POINTS - 1) : i % 4 === 1 ? random.range(-0.5, 0.5) : random.range(0.5, 1.5)));
  const card = Float32Array.from({ length: 200 }, () => random.range(-3.5, 3.5));

  // The hare.
  let x = home.x;
  let y = home.y;
  let facing = -1;
  let wantX = home.x;
  let wantY = home.y;
  let fromX = 0;
  let fromY = 0;
  let toX = 0;
  let toY = 0;
  let air = -1;
  let tall = 0;
  let lift = 0;
  let pause = 0;
  let seenX = -1;
  let seenY = -1;
  // The middle of the sand lags behind the hare, so the bands bend after it.
  const midX: Spring = { value: home.x, speed: 0 };
  const midY: Spring = { value: home.y, speed: 0 };
  const squash: Spring = { value: 0, speed: 0 };
  const ears: Spring = { value: 0, speed: 0 };
  const droop: Spring = { value: 0, speed: 0 };
  let mood: GardenMood = "idle";
  let ripple = -1;
  const out: GardenPose = { x: 0, y: 0, rotation: 0, scale: 1 };

  const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
  /** Sends the hare to a spot, kept inside the box and off the card. */
  const aim = (px: number, py: number) => {
    const side = 120 * s;
    let tx = clamp(px, side, width - side);
    let ty = clamp(py + 80 * s, 250 * s, narrow ? copy.y - 14 : height - 24);
    if (!narrow && tx < copy.x + copy.width + side && ty > copy.y - 10) {
      // Out of the card by the shorter way: over its top or past its right side.
      if (ty - copy.y < copy.x + copy.width + side - tx && copy.y - 10 > 250 * s) ty = copy.y - 10;
      else tx = copy.x + copy.width + side;
    }
    wantX = tx;
    wantY = ty;
  };

  const jump = (dx: number, dy: number, rise: number) => {
    fromX = x;
    fromY = y;
    toX = x + dx;
    toY = y + dy;
    tall = rise;
    air = 0;
    if (Math.abs(dx) > 6 * s) facing = Math.sign(dx);
  };

  const ringPath = (ctx: CrayonContext, k: number, cx: number, cy: number) => {
    const radius = (k - 0.4) * gap;
    const wave = ripple >= 0 ? Math.sin(clamp(ripple * 3.2 - k * 0.22, 0, 1) * Math.PI) * gap * 0.3 : 0;
    ctx.beginPath();
    for (let i = 0; i < POINTS; i++) {
      const t = (i / POINTS) * TAU;
      const r = radius + shape[k * (POINTS + 1) + i] * gap * 0.62 * Math.min(1, k / 3) + wave;
      const px = cx + Math.cos(t) * r * 1.18;
      const py = cy + Math.sin(t) * r * 0.74;
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    ctx.closePath();
  };

  return {
    step({ dt, pointer, mood: next }: GardenInput) {
      if (next !== mood) {
        mood = next;
        if (next === "success") {
          ripple = 0;
          if (air < 0) jump(0, 0, 170 * s);
        }
        if (next === "waiting") {
          wantX = x;
          wantY = y;
        }
      }
      const calm = mood === "waiting";
      if (pointer && !calm && (Math.abs(pointer.x - seenX) > 3 || Math.abs(pointer.y - seenY) > 3)) {
        seenX = pointer.x;
        seenY = pointer.y;
        const overCard = pointer.x > copy.x && pointer.x < copy.x + copy.width && pointer.y > copy.y && pointer.y < copy.y + copy.height;
        if (!overCard) aim(pointer.x, pointer.y);
      }
      let moving = false;
      if (air >= 0) {
        moving = true;
        air += dt / 0.4;
        const t = Math.min(1, air);
        x = fromX + (toX - fromX) * t;
        y = fromY + (toY - fromY) * t;
        lift = Math.sin(Math.PI * t) * tall;
        if (air >= 1) {
          air = -1;
          lift = 0;
          pause = 0.07;
          squash.speed -= 1.3;
          ears.speed -= 5;
        }
      } else {
        const dx = wantX - x;
        const dy = wantY - y;
        const far = Math.hypot(dx, dy);
        if (far > 26 * s && !calm) {
          moving = true;
          pause -= dt;
          if (pause <= 0) {
            const step = Math.min(1, (250 * s) / far);
            jump(dx * step, dy * step, clamp(far * 0.5, 36 * s, 105 * s));
          }
        }
      }
      moving = advance(midX, x, 26, 9, dt) || moving;
      moving = advance(midY, y, 26, 9, dt) || moving;
      moving = advance(squash, 0, 220, 14, dt) || moving;
      moving = advance(ears, 0, 120, 7, dt) || moving;
      moving = advance(droop, mood === "error" ? 1 : 0, 40, 11, dt) || moving;
      if (ripple >= 0) {
        ripple += dt;
        if (ripple > 1.6) ripple = -1;
        moving = true;
      }
      return moving;
    },
    pose(part) {
      const item = info.get(part);
      if (!item || item.role === "still") return part;
      const flying = air > 0.06 && air < 0.9;
      const tilt = flying ? (air - 0.5) * 0.45 * facing : 0;
      let px = x + item.dx;
      let py = y + item.dy - lift;
      let rotation = part.rotation;
      let scale = 1;
      if (item.role === "shadow") {
        py = y + item.dy;
        scale = 1 - Math.min(0.45, lift / (260 * s));
      } else if (item.way !== facing || (item.role === "sit" && flying) || (item.role === "leap" && !flying)) {
        scale = 0;
      } else if (item.role === "sit" || item.role === "leap") {
        rotation += tilt;
        scale = 1 + squash.value * 0.12;
      } else {
        const way = item.way;
        const isHead = item.role === "head";
        // The head and ears ride higher and further forward in the air.
        if (flying) {
          const ox = item.dx + way * 30 * s;
          const oy = item.dy + 26 * s;
          px = x + ox * Math.cos(tilt) - (oy + 80 * s) * Math.sin(tilt);
          py = y - lift - 80 * s + ox * Math.sin(tilt) + (oy + 80 * s) * Math.cos(tilt);
          rotation += tilt;
        }
        py += squash.value * 40 * s + droop.value * 16 * s;
        if (isHead) rotation += way * droop.value * 0.24;
        else {
          rotation += way * ((flying ? -0.75 : 0) + ears.value * 0.14 - droop.value * 1.35);
          px -= way * droop.value * 14 * s;
          py += droop.value * 12 * s;
        }
      }
      out.x = px;
      out.y = py;
      out.rotation = rotation;
      out.scale = scale;
      return out;
    },
    paint(ctx: CrayonContext) {
      const sway = (k: number) => {
        const near = Math.max(0, 1 - (k - 1) / 9);
        return near * near * (3 - 2 * near);
      };
      // Discs from the outside in: every other one is pale sand.
      for (let k = rings; k >= 1; k--) {
        const near = sway(k);
        ringPath(ctx, k, home.x + (midX.value - home.x) * near, home.y + (midY.value - home.y) * near - 70 * s);
        ctx.fillStyle = k % 2 ? BACKGROUND : SAND;
        ctx.fill();
      }
      // Crayon drags along the edges.
      const long = Math.max(7, gap * 0.16);
      for (let c = 0; c < GRAINS.length; c++) {
        ctx.fillStyle = GRAINS[c];
        ctx.beginPath();
        for (let k = 1; k <= rings; k++) {
          const near = sway(k);
          const cx = home.x + (midX.value - home.x) * near;
          const cy = home.y + (midY.value - home.y) * near - 70 * s;
          for (let n = c; n < 60; n += GRAINS.length) {
            const at = ((k - 1) * 60 + n) * 4;
            const i = grains[at];
            const t = (i / POINTS) * TAU;
            const r = (k - 0.4) * gap + shape[k * (POINTS + 1) + i] * gap * 0.62 * Math.min(1, k / 3) + grains[at + 1] * gap * 0.36;
            const px = cx + Math.cos(t) * r * 1.18;
            const py = cy + Math.sin(t) * r * 0.74;
            if (px < -30 || px > width + 30 || py < -30 || py > height + 30) continue;
            const dx = -Math.sin(t) * 1.18;
            const dy = Math.cos(t) * 0.74;
            const d = Math.hypot(dx, dy) || 1;
            const l = long * grains[at + 2];
            const w = grains[at + 3] * 1.8;
            ctx.moveTo(px - (dx / d) * l, py - (dy / d) * l);
            ctx.lineTo(px - (dy / d) * w, py + (dx / d) * w);
            ctx.lineTo(px + (dx / d) * l, py + (dy / d) * l);
            ctx.lineTo(px + (dy / d) * w, py - (dx / d) * w);
            ctx.closePath();
          }
        }
        ctx.fill();
      }
      // The card: a dark sheet with a torn edge, just outside the words' box.
      ctx.fillStyle = HARE_CARD;
      ctx.beginPath();
      const steps = 50;
      for (let side = 0; side < 4; side++) {
        for (let i = 0; i < steps; i++) {
          const t = i / steps;
          const jag = card[side * steps + i];
          const px = side === 0 ? copy.x + copy.width * t : side === 1 ? copy.x + copy.width + jag : side === 2 ? copy.x + copy.width * (1 - t) : copy.x + jag;
          const py = side === 0 ? copy.y + jag : side === 1 ? copy.y + copy.height * t : side === 2 ? copy.y + copy.height + jag : copy.y + copy.height * (1 - t);
          if (side || i) ctx.lineTo(px, py);
          else ctx.moveTo(px, py);
        }
      }
      ctx.closePath();
      ctx.fill();
    },
    press(px, py) {
      if (mood === "waiting" || (px > copy.x && px < copy.x + copy.width && py > copy.y && py < copy.y + copy.height)) return false;
      aim(px, py);
      pause = 0;
      return true;
    },
    drag(px, py) {
      aim(px, py);
    },
    release() {},
  };
}

/** A white hare that hops after the pointer across ringed sand. */
export const scene: GardenModule = { layout, act };
