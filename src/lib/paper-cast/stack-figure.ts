/**
 * The toy-block creature of the part swapper (#279): three slots, four materials each (crate,
 * button, spring, tuft). Every block is 120 wide with a flat underside and two studs on top
 * (except the top slot, which wears the hat or hair), so any mix fits. Eyes carry their pupils in
 * separate layers that a component may move inside the travel given for each eye.
 */

import type { TornShape } from "@/lib/torn-paper";
import { box, curve, oval, poly, tear, tube, type Cut, type PaperDrawing } from "@/lib/paper-cast/shapes";

export type StackSlot = "top" | "middle" | "base";
export type StackMaterial = "crate" | "button" | "spring" | "tuft";

/** An eye that can look around. */
export interface StackEye {
  x: number;
  y: number;
  /** How far the pupil may move from where it is drawn. */
  travel: number;
}

/** One block for one slot. */
export interface StackPart extends PaperDrawing {
  slot: StackSlot;
  material: StackMaterial;
  /** In the order used by the `eye` index of the pupil layers. */
  eyes: StackEye[];
}

/** Where each slot's viewBox sits inside the whole figure. */
export const STACK_LAYOUT = {
  width: 200,
  height: 272,
  slots: {
    top: { y: 0, height: 112 },
    middle: { y: 104, height: 78 },
    base: { y: 170, height: 102 },
  },
} as const;

interface Design {
  cuts: Cut[];
  eyes: StackEye[];
}

/** The white of an eye with its movable pupil. */
function eyes(list: readonly [x: number, y: number, r: number][], rim = true): Design {
  return {
    eyes: list.map(([x, y, r]) => ({ x, y, travel: Math.round(r * 35) / 100 })),
    cuts: [
      ...(rim ? [{ id: "eye-rims", role: "ink" as const, shapes: list.map(([x, y, r]) => oval(x, y, r + 2.6)), rough: 0.3, still: true }] : []),
      { id: "eye-whites", role: "paper", shapes: list.map(([x, y, r]) => oval(x, y, r)), rough: 0.3, still: true },
      ...list.flatMap(([x, y, r], i): Cut[] => [
        { id: `pupil-${i}`, role: "ink", shapes: [oval(x + r * 0.1, y + r * 0.1, r * 0.5)], eye: i, rough: 0.2, still: true },
        { id: `glint-${i}`, role: "paper", shapes: [oval(x + r * 0.28, y - r * 0.1, r * 0.16)], eye: i, rough: 0, still: true },
      ]),
    ],
  };
}

/** Two studs, the same on every block that carries another. */
const studs = (role: Cut["role"]): Cut => ({ id: "studs", role, shapes: [box(62, 2, 24, 14, 4), box(114, 2, 24, 14, 4)] });

/** A coil seen from the front: separate slanted turns from `top` to `bottom`, with daylight between. */
function coil(cx: number, top: number, bottom: number, half: number, turns: number, width: number): TornShape[] {
  const step = (bottom - top) / turns;
  return Array.from({ length: turns }, (_, i) => {
    const y = top + step * i;
    return tube([
      [cx - half, y + step * 0.75, width],
      [cx + half, y + step * 0.25, width],
    ]);
  });
}

/** A sewing button: a disc, a pressed ring and four thread holes crossed with a stitch. */
function sewn(id: string, x: number, y: number, r: number, role: Cut["role"], thread: Cut["role"]): Cut[] {
  const d = r * 0.28;
  return [
    { id, role, shapes: [oval(x, y, r)], rough: 0.35, still: true },
    { id: `${id}-holes`, role: "ink", shapes: [oval(x - d, y - d, r * 0.14), oval(x + d, y - d, r * 0.14), oval(x - d, y + d, r * 0.14), oval(x + d, y + d, r * 0.14)], rough: 0, still: true },
    { id: `${id}-thread`, role: thread, shapes: [tube([[x - d, y - d, r * 0.07], [x + d, y + d, r * 0.07]]), tube([[x + d, y - d, r * 0.07], [x - d, y + d, r * 0.07]])], rough: 0, still: true },
  ];
}

const smile = (x: number, y: number, half: number, depth: number, width = 2.6): Cut => ({
  id: "mouth",
  role: "ink",
  shapes: [tube([[x - half, y, width * 0.5], [x, y + depth, width], [x + half, y, width * 0.5]])],
  rough: 0.3,
  still: true,
});

/* ───────────────────────── top ───────────────────────── */

const TOPS: Record<StackMaterial, () => Design> = {
  // A crate that peeks out from under its own lid.
  crate: () => {
    const look = eyes([[82, 58, 9.5], [115, 53, 11.5]], false);
    return {
      eyes: look.eyes,
      cuts: [
        { id: "body", role: "sun", shapes: [box(40, 68, 120, 40, 6)] },
        { id: "dark", role: "ink", shapes: [poly(46, 68, 46, 50, 154, 26, 154, 68)] },
        ...look.cuts,
        { id: "lid", role: "sun", shapes: [poly(36, 40, 160, 10, 164, 26, 40, 56)] },
        { id: "lid-planks", role: "shade", shapes: [tube([[50, 44, 1.4], [150, 20, 1.4]]), oval(48, 46, 3), oval(152, 21, 3)], rough: 0.3 },
        { id: "planks", role: "shade", shapes: [tube([[46, 82, 1.8], [154, 82, 1.8]]), oval(50, 96, 3), oval(150, 96, 3)], rough: 0.3 },
        { id: "tongue", role: "rose", shapes: [curve(88, 92, 100, 89, 114, 92, 110, 103, 100, 105, 92, 102)], rough: 0.3 },
        { id: "mouth", role: "ink", shapes: [tube([[78, 89, 2], [100, 94, 3], [124, 88, 2]])], rough: 0.3 },
      ],
    };
  },
  // A round cushion wearing one big button as a beret.
  button: () => {
    const look = eyes([[76, 74, 11], [124, 74, 11]]);
    return {
      eyes: look.eyes,
      cuts: [
        { id: "body", role: "rose", shapes: [curve(40, 100, 42, 68, 62, 46, 100, 38, 138, 46, 158, 68, 160, 100, 154, 108, 100, 108, 46, 108)] },
        ...sewn("beret", 112, 30, 23, "sun", "paper"),
        ...look.cuts,
        smile(100, 93, 13, 8),
        { id: "cheeks", role: "accent", shapes: [oval(58, 90, 7, 4.5), oval(142, 90, 7, 4.5)] },
      ],
    };
  },
  // Eyes on the ends of two springs, and a very pleased grin.
  spring: () => {
    const look = eyes([[68, 24, 13], [134, 18, 13]]);
    return {
      eyes: look.eyes,
      cuts: [
        { id: "coils", role: "paper", shapes: [...coil(74, 36, 62, 10, 3, 2.9), ...coil(128, 30, 62, 10, 4, 2.9)] },
        { id: "body", role: "sky", shapes: [box(40, 60, 120, 48, 12)] },
        { id: "sockets", role: "ink", shapes: [box(62, 57, 24, 8, 3), box(116, 57, 24, 8, 3)] },
        ...look.cuts,
        { id: "grin", role: "ink", shapes: [curve(68, 79, 100, 82, 132, 78, 121, 96, 100, 101, 80, 97)], still: true },
        { id: "teeth", role: "paper", shapes: [poly(84, 80, 98, 81, 97, 89, 85, 88), poly(102, 81, 116, 80, 115, 88, 103, 89)], rough: 0.2, still: true },
      ],
    };
  },
  // A sleepy block under a mop of yarn.
  tuft: () => {
    const look = eyes([[78, 76, 11], [122, 76, 11]]);
    return {
      eyes: look.eyes,
      cuts: [
        {
          id: "hair",
          role: "accent",
          shapes: [
            tube([[70, 56, 10], [46, 34, 6], [28, 42, 1.5]]),
            tube([[82, 54, 11], [72, 24, 6], [54, 12, 1.5]]),
            tube([[100, 54, 12], [106, 24, 7], [94, 4, 1.5]]),
            tube([[118, 54, 11], [134, 28, 6], [156, 20, 1.5]]),
            tube([[130, 56, 9], [156, 44, 5], [172, 54, 1.5]]),
          ],
        },
        { id: "body", role: "paper", shapes: [box(40, 52, 120, 56, 10)] },
        { id: "fringe", role: "accent", shapes: [curve(46, 54, 70, 46, 100, 44, 132, 46, 156, 56, 140, 62, 128, 55, 114, 66, 98, 54, 84, 64, 70, 55, 56, 64)] },
        ...look.cuts,
        { id: "lids", role: "rose", shapes: [curve(65, 76, 68, 66, 78, 63, 89, 66, 91, 75, 78, 73), curve(109, 75, 111, 66, 122, 63, 133, 66, 135, 76, 122, 73)], rough: 0.2, still: true },
        { id: "nose", role: "rose", shapes: [oval(100, 88, 6, 5)] },
        smile(100, 98, 9, 3, 2.2),
      ],
    };
  },
};

/* ───────────────────────── middle ───────────────────────── */

const MIDDLES: Record<StackMaterial, () => Design> = {
  // One big eye in a bolted porthole.
  crate: () => {
    const look = eyes([[100, 43, 19]]);
    return {
      eyes: look.eyes,
      cuts: [
        studs("sun"),
        { id: "handles", role: "paper", shapes: [tube([[42, 34, 4.5], [24, 34, 4.5], [24, 54, 4.5], [42, 54, 4.5]], false, 0.2), tube([[158, 34, 4.5], [176, 34, 4.5], [176, 54, 4.5], [158, 54, 4.5]], false, 0.2)] },
        { id: "body", role: "sun", shapes: [box(40, 12, 120, 62, 6)] },
        { id: "planks", role: "shade", shapes: [tube([[56, 16, 1.8], [56, 70, 1.8]]), tube([[144, 16, 1.8], [144, 70, 1.8]])], rough: 0.3 },
        { id: "port", role: "shade", shapes: [oval(100, 43, 28)], still: true },
        { id: "bolts", role: "ink", shapes: [oval(48, 21, 3), oval(152, 21, 3), oval(48, 65, 3), oval(152, 65, 3)], rough: 0 },
        ...look.cuts,
      ],
    };
  },
  // Two button eyes of different sizes, a wide smile and mitten hands.
  button: () => {
    const look = eyes([[75, 37, 16], [127, 39, 12]]);
    return {
      eyes: look.eyes,
      cuts: [
        studs("rose"),
        { id: "arms", role: "rose", shapes: [tube([[46, 48, 6], [26, 46, 5], [18, 28, 5]]), oval(17, 22, 11, 12), oval(27, 26, 5), tube([[154, 48, 6], [174, 54, 5], [182, 70, 5]]), oval(183, 72, 11, 11), oval(173, 68, 5)] },
        { id: "body", role: "rose", shapes: [box(40, 12, 120, 62, 18)] },
        ...look.cuts,
        { id: "mouth", role: "ink", shapes: [tube([[82, 60, 1.6], [90, 67, 2.4], [101, 70, 2.8], [112, 66.5, 2.4], [120, 59, 1.6]])], rough: 0.2, still: true },
      ],
    };
  },
  // Two plates, a fat spring and a visor riding on it.
  spring: () => {
    const look = eyes([[82, 43, 11], [118, 43, 11]]);
    return {
      eyes: look.eyes,
      cuts: [
        studs("sky"),
        { id: "coil", role: "paper", shapes: [...coil(100, 23, 63, 46, 3, 4.6)] },
        { id: "plates", role: "sky", shapes: [box(40, 11, 120, 13, 5), box(40, 62, 120, 13, 5)] },
        { id: "visor", role: "sky", shapes: [box(60, 26, 80, 34, 17)], still: true },
        ...look.cuts,
      ],
    };
  },
  // Round and fuzzy, waving with its side tufts.
  tuft: () => {
    const look = eyes([[80, 37, 12], [120, 37, 12]]);
    return {
      eyes: look.eyes,
      cuts: [
        studs("paper"),
        {
          id: "whiskers",
          role: "accent",
          shapes: [
            tube([[46, 34, 9], [22, 24, 4], [12, 8, 1.5]]),
            tube([[46, 46, 9], [20, 44, 4], [6, 34, 1.5]]),
            tube([[46, 56, 8], [24, 62, 3.5], [12, 58, 1.5]]),
            tube([[154, 34, 9], [176, 30, 4], [194, 36, 1.5]]),
            tube([[154, 46, 9], [180, 50, 4], [190, 64, 1.5]]),
            tube([[154, 56, 8], [170, 66, 3.5], [184, 76, 1.5]]),
          ],
        },
        { id: "body", role: "paper", shapes: [box(40, 12, 120, 62, 12)] },
        ...look.cuts,
        { id: "cheeks", role: "rose", shapes: [oval(60, 56, 9, 6), oval(140, 56, 9, 6)] },
        { id: "mouth", role: "ink", shapes: [curve(88, 55, 100, 57, 112, 55, 107, 68, 100, 70, 93, 68)], still: true },
        { id: "tongue", role: "rose", shapes: [oval(100, 65, 6, 3.5)], rough: 0, still: true },
      ],
    };
  },
};

/* ───────────────────────── base ───────────────────────── */

const BASES: Record<StackMaterial, () => Design> = {
  // A braced crate on two wheels.
  crate: () => ({
    eyes: [],
    cuts: [
      studs("sun"),
      { id: "body", role: "sun", shapes: [box(40, 12, 120, 62, 6)] },
      { id: "brace", role: "shade", shapes: [tube([[50, 66, 5], [150, 22, 5]]), box(46, 17, 108, 6, 2), box(46, 63, 108, 6, 2)], rough: 0.3 },
      ...sewn("wheel-left", 60, 80, 17, "paper", "ink"),
      ...sewn("wheel-right", 140, 80, 17, "paper", "ink"),
    ],
  }),
  // A button-fronted drawer standing on turned-out feet.
  button: () => ({
    eyes: [],
    cuts: [
      studs("rose"),
      { id: "feet", role: "sun", shapes: [curve(44, 96, 48, 80, 68, 74, 84, 80, 86, 96), curve(114, 96, 116, 80, 132, 74, 152, 80, 156, 96)] },
      { id: "body", role: "rose", shapes: [box(40, 12, 120, 66, 14)] },
      ...sewn("button-big", 100, 45, 22, "paper", "rose"),
      ...sewn("button-left", 60, 34, 9, "sun", "ink"),
      ...sewn("button-right", 141, 56, 10, "sky", "ink"),
    ],
  }),
  // A block bouncing on a great big spring.
  spring: () => ({
    eyes: [],
    cuts: [
      studs("sky"),
      { id: "coil", role: "paper", shapes: [...coil(100, 57, 87, 38, 3, 4)] },
      { id: "plate", role: "sky", shapes: [box(46, 86, 108, 12, 6)] },
      { id: "body", role: "sky", shapes: [box(40, 12, 120, 46, 8)] },
      { id: "vents", role: "ink", shapes: [tube([[70, 24, 3.6], [68, 46, 3.6]]), tube([[90, 24, 3.6], [90, 46, 3.6]]), tube([[110, 24, 3.6], [110, 46, 3.6]]), tube([[130, 24, 3.6], [132, 46, 3.6]])], rough: 0.3 },
    ],
  }),
  // Shaggy hem over two big slippers.
  tuft: () => ({
    eyes: [],
    cuts: [
      studs("paper"),
      { id: "body", role: "paper", shapes: [box(40, 12, 120, 58, 8)] },
      { id: "hem", role: "accent", shapes: [curve(38, 56, 70, 52, 100, 56, 132, 52, 162, 56, 166, 84, 152, 72, 142, 86, 128, 72, 114, 86, 100, 72, 86, 86, 72, 72, 58, 86, 48, 72, 34, 84)] },
      { id: "slippers", role: "rose", shapes: [curve(30, 94, 36, 82, 58, 80, 86, 86, 88, 97, 50, 99), curve(170, 94, 164, 82, 142, 80, 114, 86, 112, 97, 150, 99)] },
      { id: "pompoms", role: "sun", shapes: [oval(44, 80, 7), oval(156, 80, 7)] },
      { id: "belly", role: "ink", shapes: [oval(100, 34, 5.5, 7)], rough: 0.3 },
    ],
  }),
};

const DESIGNS: Record<StackSlot, Record<StackMaterial, () => Design>> = { top: TOPS, middle: MIDDLES, base: BASES };

export const STACK_SLOTS: readonly StackSlot[] = ["top", "middle", "base"];
export const STACK_MATERIALS: readonly StackMaterial[] = ["crate", "button", "spring", "tuft"];

/** One of the twelve blocks, in a `0 0 200 height` box (see `STACK_LAYOUT`). */
export function stackPart(slot: StackSlot, material: StackMaterial): StackPart {
  const design = DESIGNS[slot][material]();
  const drawing = tear(`${slot}-${material}`, `0 0 200 ${STACK_LAYOUT.slots[slot].height}`, design.cuts, { seed: `${slot}-${material}`, grain: 0.85 });
  return { ...drawing, slot, material, eyes: design.eyes };
}

/**
 * The single in-between frame of a block shooting in: its silhouette dragged behind it with two
 * speed lines, faces kept readable. `direction` is the way it travels, 1 rightwards.
 */
export function smearedPart(slot: StackSlot, material: StackMaterial, direction: 1 | -1 = 1): StackPart {
  const design = DESIGNS[slot][material]();
  const settings = { seed: `${slot}-${material}`, grain: 0.85 };
  const { height } = STACK_LAYOUT.slots[slot];
  const viewBox = `0 0 200 ${height}`;
  const id = `${slot}-${material}-smear`;
  const dragged = ["studs", "body", "arms", "coil", "coils", "plate", "plates", "whiskers", "handles", "lid", "dark", "hair", "hem", "feet", "slippers"];
  const cuts = design.cuts.map((c) => (dragged.includes(c.id) ? c : { ...c, still: true }));
  const body = tear(id, viewBox, cuts, { ...settings, smear: { dx: 34 * direction, dy: 0 } });
  const x = (left: number) => (direction === 1 ? left : 200 - left);
  // The blocks hang from the bottom of their boxes, so the lines do too.
  const y = (up: number) => height - up;
  const lines = tear(id, viewBox, [{ id: "speed", role: "paper", shapes: [tube([[x(-36), y(48), 1], [x(-10), y(51), 3], [x(16), y(48), 2]]), tube([[x(-24), y(20), 1], [x(2), y(16), 3], [x(22), y(20), 2]])] }], settings);
  return { ...body, layers: [...lines.layers, ...body.layers], slot, material, eyes: design.eyes };
}

/** The card ground and block colors, our own. */
export const STACK_PALETTE = {
  ground: "#1f4a45",
  ink: "#1c1a24",
  paper: "#f6eedb",
  accent: "#f08a3c",
  sun: "#f4c14f",
  sky: "#8fcfd6",
  rose: "#ea6f7c",
  shade: "#b9812c",
} as const;
