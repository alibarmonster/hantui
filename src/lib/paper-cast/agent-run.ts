/**
 * The cast of the approval card (#278): a gloved hand with an eye in its palm, a small blob
 * helper, a running hound and their scraps. Each pose is its own drawing with three torn variants;
 * a component shows one pose at a time and steps the variants on the 8 fps clock.
 */

import type { TornShape } from "@/lib/torn-paper";
import { curve, oval, poly, tear, tube, type Cut, type Joint, type PaperDrawing } from "@/lib/paper-cast/shapes";

/* ───────────────────────── the glove ───────────────────────── */

export type HandPose = "open" | "folding" | "thumbs-up" | "stop" | "opening-smear";
export type PalmEye = "eye-open" | "eye-blink" | "eye-down" | "bits";

const HAND_BOX = "0 0 200 248";

const cuff = (): Cut[] => [
  { id: "cuff", role: "paper", shapes: [poly(70, 194, 138, 194, 152, 236, 130, 239, 104, 241, 78, 239, 56, 236)], still: true },
  { id: "band", role: "accent", shapes: [tube([[68, 202, 6], [104, 200, 6], [140, 202, 6]])], still: true },
  { id: "ribs", role: "shade", shapes: [tube([[80, 215, 1.6], [74, 231, 2.4]]), tube([[96, 216, 1.6], [94, 233, 2.4]]), tube([[112, 216, 1.6], [114, 233, 2.4]]), tube([[128, 215, 1.6], [134, 231, 2.4]])], still: true },
];

/** Short stitches along a line, so the shape reads as sewn cloth. */
function stitches(x1: number, y1: number, x2: number, y2: number, count: number): TornShape[] {
  return Array.from({ length: count }, (_, i) => {
    const a = (i + 0.2) / count;
    const b = (i + 0.7) / count;
    return tube([
      [x1 + (x2 - x1) * a, y1 + (y2 - y1) * a, 1.5],
      [x1 + (x2 - x1) * b, y1 + (y2 - y1) * b, 1.5],
    ]);
  });
}

function openHand(): Cut[] {
  const palm = curve(66, 122, 104, 112, 142, 124, 147, 160, 137, 192, 104, 199, 72, 193, 58, 164);
  return [
    { id: "backing", role: "accent", shapes: [curve(112, 118, 148, 128, 162, 154, 170, 182, 150, 194, 118, 196)] },
    {
      id: "glove",
      role: "paper",
      shapes: [
        palm,
        tube([[80, 140, 13], [70, 98, 12], [59, 56, 14]]),
        tube([[99, 134, 13], [96, 84, 12], [95, 34, 14.5]]),
        tube([[118, 136, 13], [125, 90, 12], [133, 45, 14]]),
        tube([[132, 150, 13], [148, 118, 11], [167, 82, 12.5]]),
        tube([[82, 180, 19], [50, 158, 15], [27, 121, 14]]),
      ],
    },
    { id: "seam", role: "shade", shapes: stitches(68, 188, 140, 188, 7), rough: 0, still: true },
    ...cuff(),
  ];
}

/** A curled finger laid over the palm, edged so it reads on its own. */
function curled(id: string, joints: Joint[]): Cut[] {
  return [
    { id: `${id}-edge`, role: "shade", shapes: [tube(joints.map(([x, y, r]): Joint => [x, y, r + 2.6]))] },
    { id, role: "paper", shapes: [tube(joints)] },
  ];
}

function foldingHand(): Cut[] {
  return [
    { id: "backing", role: "accent", shapes: [curve(116, 124, 150, 134, 161, 158, 168, 184, 150, 195, 118, 196)] },
    {
      id: "glove",
      role: "paper",
      shapes: [
        curve(64, 130, 104, 112, 144, 130, 147, 164, 137, 192, 104, 199, 72, 193, 58, 164),
        tube([[80, 140, 13], [72, 88, 13.5]]),
        tube([[102, 130, 13], [99, 72, 14]]),
        tube([[123, 134, 13], [128, 78, 13.5]]),
        tube([[137, 150, 12], [153, 104, 12]]),
        tube([[82, 180, 19], [46, 162, 15], [34, 130, 14]]),
      ],
    },
    // The finger pads coming down over the palm: caught halfway to a fist.
    ...curled("finger-1", [[72, 90, 13.5], [85, 126, 12]]),
    ...curled("finger-2", [[99, 74, 14], [108, 120, 12.5]]),
    ...curled("finger-3", [[128, 80, 13.5], [130, 124, 12]]),
    ...curled("finger-4", [[153, 106, 12], [147, 138, 10.5]]),
    ...cuff(),
    { id: "snap-lines", role: "paper", shapes: [tube([[52, 74, 1], [66, 60, 3.5]]), tube([[88, 48, 1], [94, 36, 3.5]]), tube([[140, 52, 3.5], [152, 42, 1]])] },
  ];
}

function thumbsUp(): Cut[] {
  return [
    { id: "backing", role: "accent", shapes: [curve(124, 126, 162, 136, 170, 162, 170, 188, 152, 197, 122, 196)] },
    {
      id: "glove",
      role: "paper",
      shapes: [curve(78, 122, 104, 106, 140, 104, 156, 134, 154, 176, 138, 196, 100, 199, 76, 192), tube([[138, 132, 25], [126, 92, 19], [119, 62, 17.5], [112, 36, 17]])],
    },
    { id: "knuckle", role: "shade", shapes: [tube([[108, 68, 1], [119, 71, 2.2], [132, 66, 1]])] },
    ...curled("finger-1", [[112, 123, 12.5], [62, 126, 12.5]]),
    ...curled("finger-2", [[112, 147, 12.5], [52, 149, 13]]),
    ...curled("finger-3", [[112, 170, 12], [57, 171, 12]]),
    ...curled("finger-4", [[112, 190, 10], [70, 190, 10.5]]),
    ...cuff(),
    { id: "cheer", role: "sun", shapes: [tube([[78, 50, 5], [58, 40, 1.5]]), tube([[84, 24, 5], [72, 8, 1.5]]), tube([[148, 30, 5], [162, 14, 1.5]]), tube([[154, 56, 5], [176, 48, 1.5]])] },
  ];
}

function stopHand(): Cut[] {
  return [
    { id: "backing", role: "accent", shapes: [curve(122, 108, 160, 112, 166, 154, 170, 186, 150, 196, 118, 196)] },
    {
      id: "glove",
      role: "paper",
      shapes: [
        curve(66, 108, 104, 100, 148, 112, 150, 160, 140, 192, 104, 199, 70, 193, 62, 160),
        tube([[77, 130, 13], [75, 48, 13.5]]),
        tube([[100, 126, 13], [100, 30, 14]]),
        tube([[123, 128, 13], [125, 40, 13.5]]),
        tube([[143, 140, 12], [149, 66, 12]]),
        tube([[82, 182, 19], [52, 164, 15], [44, 130, 14], [46, 112, 13]]),
      ],
    },
    {
      id: "creases",
      role: "shade",
      shapes: [
        tube([[88, 50, 1], [88, 82, 2.4], [89, 112, 1.2]]),
        tube([[112.5, 44, 1], [112, 80, 2.4], [111.5, 112, 1.2]]),
        tube([[136.5, 62, 1], [135, 90, 2.4], [133, 120, 1.2]]),
        tube([[57, 128, 1], [61, 150, 2.6], [70, 168, 1.2]]),
        tube([[72, 124, 1.5], [104, 118, 2.6], [138, 124, 1.5]]),
      ],
    },
    { id: "patch", role: "accent", shapes: [poly(92, 134, 116, 134, 132, 150, 132, 172, 116, 187, 92, 187, 77, 172, 77, 150)] },
    { id: "bar", role: "paper", shapes: [tube([[89, 161, 6], [120, 161, 6]])] },
    ...cuff(),
    { id: "halt", role: "accent", shapes: [tube([[44, 66, 5], [22, 56, 2]]), tube([[48, 38, 5], [34, 18, 2]]), tube([[166, 40, 5], [180, 20, 2]]), tube([[174, 70, 5], [194, 60, 2]])] },
  ];
}

/** Eyes sit on the open palm and share its viewBox. */
function palmEye(eye: Exclude<PalmEye, "bits">): Cut[] {
  if (eye === "eye-blink") {
    return [
      { id: "socket", role: "accent", shapes: [curve(64, 157, 84, 152, 104, 150, 126, 152, 144, 156, 124, 164, 104, 167, 84, 164)] },
      { id: "lid", role: "ink", shapes: [tube([[70, 158, 1], [88, 159.5, 2.2], [104, 158, 2.6], [122, 159.5, 2.2], [138, 157, 1]])], rough: 0.3 },
    ];
  }
  const down = eye === "eye-down";
  const [x, y] = down ? [93, 162] : [104, 157];
  return [
    { id: "socket", role: "accent", shapes: [curve(63, 157, 82, 140, 104, 134, 128, 140, 146, 156, 127, 174, 104, 181, 81, 173)] },
    { id: "iris", role: "paper", shapes: [oval(x, y, down ? 13 : 16)], eye: 0 },
    { id: "pupil", role: "ink", shapes: [oval(down ? x - 4 : x + 1, down ? y + 2.5 : y + 1, 7.5)], eye: 0 },
    { id: "glint", role: "paper", shapes: [oval(down ? x - 6.5 : x + 4, down ? y + 0.5 : y - 2, 2.4)], eye: 0, rough: 0 },
    ...(down ? [{ id: "lid", role: "accent" as const, shapes: [curve(66, 155, 84, 141, 104, 136, 126, 141, 143, 155, 122, 154, 100, 154, 80, 158)] }, { id: "lid-edge", role: "ink" as const, shapes: [tube([[68, 157, 1], [90, 154, 2.4], [112, 154, 2.4], [141, 155, 1]])], rough: 0.3 }] : []),
  ];
}

/** Loose scraps drifting off the fingertips of the open hand. */
const looseBits: Cut[] = [
  {
    id: "bits",
    role: "paper",
    shapes: [
      tube([[54, 34, 3], [49, 20, 6], [48, 12, 2]]),
      tube([[95, 11, 4.5], [97, 2, 2]]),
      tube([[139, 22, 2.5], [145, 8, 6]]),
      tube([[177, 62, 3], [186, 48, 5.5]]),
      poly(14, 94, 8, 82, 20, 87),
    ],
  },
];

/** The glove, its palm eyes and the loose scraps, all in one 200 × 248 box. */
export function handDrawing(pose: HandPose | PalmEye): PaperDrawing {
  const settings = { seed: "glove", grain: 0.85 };
  switch (pose) {
    case "open":
      return tear(pose, HAND_BOX, openHand(), settings);
    case "folding":
      return tear(pose, HAND_BOX, foldingHand(), settings);
    case "thumbs-up":
      return tear(pose, HAND_BOX, thumbsUp(), settings);
    case "stop":
      return tear(pose, HAND_BOX, stopHand(), settings);
    case "opening-smear":
      // Only the glove itself drags; the cuff is the pivot.
      return tear(pose, HAND_BOX, openHand().map((c) => (c.id === "glove" ? c : { ...c, still: true })), { ...settings, smear: { dx: -8, dy: 38 } });
    case "bits":
      return tear(pose, HAND_BOX, looseBits, settings);
    default:
      return tear(pose, HAND_BOX, palmEye(pose), settings);
  }
}

/* ───────────────────────── the helper ───────────────────────── */

export type HelperPose = "walk-1" | "walk-2" | "walk-3" | "walk-4" | "plead" | "jump" | "sit" | "walk-smear" | "jump-smear" | "sit-smear";

const HELPER_BOX = "0 0 100 124";

interface HelperRig {
  /** Body center and half sizes. */
  body: [number, number, number, number];
  legs: Joint[][];
  arms: Joint[][];
  /** Three sprigs of hair, as tip offsets from the crown. */
  tuft: [number, number][];
  face: "look" | "beg" | "joy" | "glum";
}

const leg = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number): Joint[] => [
  [x1, y1, 6],
  [x2, y2, 5],
  [x3, y3, 4.5],
  [x3 + 7, y3 + 0.5, 4],
];

const arm = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number): Joint[] => [
  [x1, y1, 4.6],
  [x2, y2, 3.6],
  [x3, y3, 5.2],
];

const up: [number, number][] = [[-13, -14], [1, -21], [15, -13]];
const swept: [number, number][] = [[-19, -9], [-9, -19], [9, -15]];

const RIGS: Record<Exclude<HelperPose, "walk-smear" | "jump-smear" | "sit-smear">, HelperRig> = {
  "walk-1": { body: [50, 70, 24, 26], tuft: swept, face: "look", legs: [leg(44, 90, 34, 102, 24, 112), leg(56, 90, 68, 101, 72, 113)], arms: [arm(30, 74, 22, 82, 22, 92), arm(70, 74, 80, 78, 86, 70)] },
  "walk-2": { body: [50, 65, 23, 27], tuft: up, face: "look", legs: [leg(46, 86, 30, 95, 30, 104), leg(54, 88, 56, 101, 54, 113)], arms: [arm(30, 70, 24, 82, 28, 92), arm(70, 70, 76, 80, 76, 90)] },
  "walk-3": { body: [50, 70, 24, 26], tuft: swept, face: "look", legs: [leg(54, 90, 68, 101, 72, 113), leg(46, 90, 34, 102, 24, 112)], arms: [arm(30, 72, 20, 74, 16, 64), arm(70, 74, 76, 84, 72, 92)] },
  "walk-4": { body: [50, 65, 23, 27], tuft: up, face: "look", legs: [leg(54, 88, 72, 94, 70, 105), leg(46, 88, 46, 101, 44, 113)], arms: [arm(30, 70, 24, 80, 26, 90), arm(70, 70, 77, 80, 78, 89)] },
  plead: { body: [46, 78, 24, 24], tuft: swept, face: "beg", legs: [leg(38, 94, 40, 111, 22, 113), leg(52, 96, 66, 110, 46, 114)], arms: [arm(62, 80, 78, 68, 82, 46), arm(34, 82, 62, 92, 85, 52)] },
  jump: { body: [50, 54, 21, 28], tuft: [[-8, -20], [2, -24], [12, -18]], face: "joy", legs: [leg(43, 74, 32, 86, 34, 98), leg(57, 74, 70, 84, 68, 96)], arms: [arm(31, 54, 16, 38, 13, 16), arm(69, 54, 84, 38, 87, 16)] },
  sit: { body: [42, 90, 27, 21], tuft: [[-18, 0], [-10, -12], [16, -3]], face: "glum", legs: [leg(48, 104, 66, 104, 82, 108), leg(36, 106, 54, 114, 70, 115)], arms: [arm(20, 90, 12, 102, 14, 113), arm(58, 90, 70, 96, 68, 104)] },
};

function helperCuts({ body: [cx, cy, rx, ry], legs, arms, tuft, face }: HelperRig): Cut[] {
  const crown = cy - ry + 3;
  const silhouette = curve(cx - rx * 0.6, cy - ry * 0.82, cx + 1, cy - ry, cx + rx * 0.72, cy - ry * 0.72, cx + rx, cy + ry * 0.12, cx + rx * 0.82, cy + ry * 0.82, cx, cy + ry, cx - rx * 0.82, cy + ry * 0.84, cx - rx, cy + ry * 0.1);
  const hair = tuft.map(([dx, dy]) => tube([[cx + dx * 0.15, crown, 4.5], [cx + dx * 0.45, crown + dy * 0.75, 2.6], [cx + dx, crown + dy, 1]]));
  const cuts: Cut[] = [
    { id: "far", role: "shade", shapes: [tube(legs[0]), tube(arms[0])] },
    { id: "body", role: "accent", shapes: [silhouette, ...hair] },
    { id: "near", role: "accent", shapes: [tube(legs[1])] },
  ];
  const [ex, ey] = face === "beg" ? [cx + 6, cy - 7] : [cx + 5, cy - 6];
  const eyes = [ex - 8.5, ex + 8.5];
  if (face === "joy") {
    cuts.push(
      { id: "eyes", role: "ink", shapes: eyes.map((x) => tube([[x - 5, ey + 2, 1.4], [x, ey - 4, 2.4], [x + 5, ey + 2, 1.4]])), rough: 0.2 },
      { id: "mouth", role: "ink", shapes: [curve(ex - 9, ey + 8, ex, ey + 9.5, ex + 9, ey + 8, ex + 5, ey + 16, ex, ey + 18, ex - 5, ey + 16)], rough: 0.2 },
      { id: "tongue", role: "rose", shapes: [oval(ex, ey + 14.5, 4, 2.5)], rough: 0 },
    );
  } else {
    const r = face === "beg" ? 8 : 7;
    const [px, py] = face === "beg" ? [2, -2.2] : face === "glum" ? [-0.5, 2.6] : [2.2, 0.4];
    cuts.push({ id: "eyes", role: "paper", shapes: eyes.map((x) => oval(x, ey, r, face === "glum" ? r - 1 : r)), rough: 0.2 });
    eyes.forEach((x, i) => {
      cuts.push({ id: `pupil-${i}`, role: "ink", shapes: [oval(x + px, ey + py, face === "beg" ? 4.6 : 3.2)], eye: i, rough: 0 });
    });
    if (face === "beg") cuts.push({ id: "glints", role: "paper", shapes: eyes.map((x) => oval(x + px + 1.4, ey + py - 1.6, 1.6)), rough: 0 });
    if (face === "glum") {
      cuts.push(
        { id: "lids", role: "accent", shapes: [poly(ex - 18, ey - 10, ex, ey - 10, ex - 1, ey - 3, ex - 17, ey + 1), poly(ex, ey - 10, ex + 18, ey - 10, ex + 17, ey + 1, ex + 1, ey - 3)], rough: 0.2 },
        { id: "mouth", role: "ink", shapes: [tube([[ex - 6, ey + 14, 1.2], [ex, ey + 10, 1.8], [ex + 6, ey + 14, 1.2]])], rough: 0.2 },
      );
    } else {
      cuts.push({ id: "mouth", role: "ink", shapes: [face === "beg" ? oval(ex + 1, ey + 13, 2.8, 3.6) : tube([[ex - 4, ey + 11, 1.2], [ex, ey + 13, 1.8], [ex + 5, ey + 10.5, 1.2]])], rough: 0.2 });
    }
  }
  cuts.push({ id: "arm", role: "accent", shapes: [tube(arms[1])] });
  if (face === "beg") cuts.push({ id: "sweat", role: "sky", shapes: [curve(16, 48, 21, 56, 19, 62, 13, 61, 12, 56)], rough: 0.2 });
  return cuts;
}

/** The blob helper, facing right, feet on y = 113 of a 100 × 124 box. */
export function helperDrawing(pose: HelperPose): PaperDrawing {
  const settings = { seed: "helper", grain: 0.45 };
  // Smears drag the body and limbs; the face stays sharp.
  const dragged = (rig: HelperRig, dx: number, dy: number) => {
    const cuts = helperCuts(rig).map((c) => (c.role === "accent" || c.role === "shade" ? c : { ...c, still: true }));
    return tear(pose, HELPER_BOX, cuts, { ...settings, smear: { dx, dy } });
  };
  if (pose === "walk-smear") return dragged(RIGS["walk-2"], 20, 0);
  if (pose === "jump-smear") return dragged(RIGS.jump, 0, -22);
  if (pose === "sit-smear") return dragged(RIGS.sit, 0, 18);
  return tear(pose, HELPER_BOX, helperCuts(RIGS[pose]), settings);
}

/* ───────────────────────── the hound ───────────────────────── */

export type HoundPose = "gallop-1" | "gallop-2" | "gallop-3" | "gallop-4" | "gallop-5" | "gallop-6" | "rear" | "stand" | "paw" | "rear-smear" | "drop-smear" | "gallop-smear";

/** Starts above zero: the head goes past the top when the hound rears. */
const HOUND_BOX = "0 -32 320 264";

type Spot = [number, number];

interface HoundRig {
  /** Lifts or drops the whole body. */
  lift: number;
  /** Tilts chest, neck and head around the hips, in degrees; negative rears up. */
  tilt: number;
  /** Extra nod of the head alone. */
  nod: number;
  /** Elbow or knee, then ankle, then paw: far hind, near hind, far fore, near fore. */
  legs: [Spot[], Spot[], Spot[], Spot[]];
  /** Middle and tip of the tail. */
  tail: [Spot, Spot];
  /** How far the ear flies: tip offset from its root. */
  ear: Spot;
}

const HIP: Spot = [108, 118];

const GALLOP: HoundRig[] = [
  // Stretched flat in the air.
  { lift: -10, tilt: 0, nod: 0, ear: [-38, -12], tail: [[62, 96], [22, 88]], legs: [[[76, 132], [52, 134], [34, 148]], [[84, 144], [56, 152], [42, 170]], [[222, 138], [252, 140], [272, 134]], [[214, 150], [240, 162], [264, 162]]] },
  // Front paws land.
  { lift: 2, tilt: 7, nod: -4, ear: [-34, -24], tail: [[68, 84], [36, 58]], legs: [[[82, 142], [54, 136], [34, 122]], [[98, 154], [70, 160], [52, 148]], [[216, 148], [236, 172], [246, 196]], [[196, 160], [198, 186], [206, 208]]] },
  // Weight rolls over the front, hind legs swing in.
  { lift: 0, tilt: 3, nod: 3, ear: [-28, -30], tail: [[66, 92], [32, 76]], legs: [[[130, 152], [104, 168], [96, 188]], [[146, 154], [128, 178], [134, 198]], [[190, 160], [166, 176], [144, 172]], [[182, 164], [180, 190], [176, 208]]] },
  // Gathered up, all four tucked under.
  { lift: -16, tilt: -3, nod: 2, ear: [-36, -4], tail: [[70, 112], [44, 136]], legs: [[[150, 140], [134, 160], [152, 174]], [[164, 146], [158, 172], [184, 178]], [[180, 156], [156, 162], [140, 148]], [[196, 158], [176, 176], [156, 166]]] },
  // Hind paws plant ahead.
  { lift: -2, tilt: -11, nod: 6, ear: [-38, -14], tail: [[64, 112], [28, 118]], legs: [[[136, 152], [128, 180], [142, 202]], [[152, 148], [156, 178], [172, 206]], [[222, 120], [224, 148], [208, 158]], [[228, 130], [246, 144], [244, 164]]] },
  // Push off, front reaching.
  { lift: -12, tilt: -7, nod: 0, ear: [-40, -6], tail: [[62, 104], [24, 100]], legs: [[[86, 148], [80, 180], [62, 196]], [[104, 154], [98, 184], [84, 208]], [[220, 128], [248, 122], [270, 114]], [[222, 144], [250, 150], [272, 144]]] },
];

const HOUND: Record<Exclude<HoundPose, "rear-smear" | "drop-smear" | "gallop-smear">, HoundRig> = {
  "gallop-1": GALLOP[0],
  "gallop-2": GALLOP[1],
  "gallop-3": GALLOP[2],
  "gallop-4": GALLOP[3],
  "gallop-5": GALLOP[4],
  "gallop-6": GALLOP[5],
  rear: { lift: 8, tilt: -46, nod: 12, ear: [-22, 26], tail: [[70, 162], [34, 178]], legs: [[[132, 158], [96, 184], [112, 206]], [[154, 160], [124, 186], [142, 208]], [[206, 98], [232, 100], [236, 122]], [[196, 120], [226, 126], [224, 150]]] },
  stand: { lift: 0, tilt: -4, nod: 2, ear: [-14, 30], tail: [[68, 100], [56, 62]], legs: [[[82, 152], [90, 184], [98, 208]], [[102, 158], [118, 184], [116, 208]], [[194, 154], [192, 182], [196, 208]], [[176, 158], [174, 184], [176, 208]]] },
  paw: { lift: 2, tilt: 9, nod: 18, ear: [-6, 34], tail: [[70, 90], [60, 52]], legs: [[[84, 154], [86, 186], [92, 208]], [[104, 160], [116, 186], [112, 208]], [[194, 158], [200, 184], [204, 208]], [[224, 140], [258, 146], [256, 174]]] },
};

/** Turns a point around a center, in degrees. */
function turn([x, y]: Spot, [cx, cy]: Spot, degrees: number): Spot {
  const a = (degrees * Math.PI) / 180;
  return [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)];
}

function houndCuts({ lift, tilt, nod, legs, tail, ear }: HoundRig): Cut[] {
  const hip: Spot = [HIP[0], HIP[1] + lift];
  const body = (x: number, y: number) => turn([x, y + lift], hip, tilt);
  const neckBase = body(194, 104);
  const head = (x: number, y: number) => turn(body(x, y), body(214, 82), nod);
  const j = (p: Spot, r: number): Joint => [p[0], p[1], r];
  const moved = ([x, y]: Spot): Spot => [x, y + lift * 0.5];

  const chest = body(180, 114);
  const belly = body(146, 116);
  const hindRoot: Spot = [hip[0] + 2, hip[1] + 8];
  const foreRoot = body(184, 130);
  const hind = (leg: Spot[]) => tube([j(hindRoot, 19), j(moved(leg[0]), 8.5), j(moved(leg[1]), 5.5), j(moved(leg[2]), 6.5)], false, 0.4);
  const fore = (leg: Spot[]) => tube([j(foreRoot, 15), j(moved(leg[0]), 8), j(moved(leg[1]), 5.5), j(moved(leg[2]), 6.5)], false, 0.4);

  const earRoot = head(220, 56);
  const earTip: Spot = [earRoot[0] + ear[0], earRoot[1] + ear[1]];
  const earMid: Spot = [earRoot[0] + ear[0] * 0.55, earRoot[1] + ear[1] * 0.55 - 5];
  const eye = head(232, 63);
  const nose = head(276, 75);
  const tongueA = head(252, 76);
  const tongueB = head(251, 93);
  const tongueC = head(239, 100);

  return [
    { id: "far-legs", role: "shade", shapes: [hind(legs[0]), fore(legs[2])] },
    { id: "tongue", role: "rose", shapes: [tube([j(tongueA, 4), j(tongueB, 5.5), j(tongueC, 4)])], rough: 0.3, still: true },
    {
      id: "body",
      role: "ink",
      shapes: [
        tube([j([hip[0] - 2, hip[1] - 2], 25), j(belly, 20), j(chest, 33)]),
        tube([j(neckBase, 20), j(head(222, 72), 14)]),
        oval(...head(230, 68), 21, 18, tilt + nod),
        tube([j(head(240, 72), 13), j(head(260, 75), 9), j(head(272, 77), 7.5)]),
        oval(...nose, 6.5),
        tube([j([hip[0] - 16, hip[1] - 6], 10), j(moved(tail[0]), 6), j(moved(tail[1]), 2.5)]),
      ],
    },
    { id: "near-legs", role: "ink", shapes: [hind(legs[1]), fore(legs[3])] },
    { id: "collar", role: "accent", shapes: [tube([j(head(201, 80), 5), j(head(212, 90), 5.5), j(head(222, 93), 5)])], rough: 0.3, still: true },
    { id: "tag", role: "sun", shapes: [oval(...head(217, 101), 5.5)], rough: 0.3, still: true },
    { id: "ear", role: "shade", shapes: [tube([j(earRoot, 7), j(earMid, 10), j(earTip, 4)])], still: true },
    { id: "eye", role: "paper", shapes: [oval(eye[0], eye[1], 8)], rough: 0.2, still: true },
    { id: "pupil", role: "ink", shapes: [oval(eye[0] + 2.4, eye[1] + 0.4, 3.6)], eye: 0, rough: 0, still: true },
  ];
}

/** The running hound, facing right, ground at y = 214 of a 320 wide box. */
export function houndDrawing(pose: HoundPose): PaperDrawing {
  const settings = { seed: "hound", grain: 0.9 };
  if (pose === "rear-smear") return tear(pose, HOUND_BOX, houndCuts({ ...HOUND.rear, tilt: -24, nod: 4 }), { ...settings, smear: { dx: 8, dy: -36 } });
  // Coming down from the rear, and the first leap out of a standstill.
  if (pose === "drop-smear") return tear(pose, HOUND_BOX, houndCuts({ ...HOUND.rear, tilt: -18, nod: 4 }), { ...settings, smear: { dx: -4, dy: 22 } });
  if (pose === "gallop-smear") return tear(pose, HOUND_BOX, houndCuts(HOUND["gallop-6"]), { ...settings, smear: { dx: 40, dy: 0 } });
  return tear(pose, HOUND_BOX, houndCuts(HOUND[pose]), settings);
}

/* ───────────────────────── speed, dust, sun ───────────────────────── */

export type ScrapPose = "speed-1" | "speed-2" | "speed-3" | "dust-1" | "dust-2" | "dust-3" | "scuff" | "sun";

const streak = (x: number, y: number, length: number): TornShape => tube([[x, y, 1], [x + length * 0.45, y - 3, 4], [x + length, y, 6]]);
const puff = (x: number, y: number, r: number): TornShape[] => [oval(x, y, r), oval(x - r * 0.9, y + r * 0.35, r * 0.65), oval(x + r * 0.9, y + r * 0.3, r * 0.7)];

const SCRAPS: Record<ScrapPose, Cut[]> = {
  "speed-1": [{ id: "lines", role: "paper", shapes: [streak(14, 82, 42), streak(2, 114, 56), streak(28, 196, 34), streak(84, 218, 26)] }],
  "speed-2": [{ id: "lines", role: "paper", shapes: [streak(4, 68, 30), streak(20, 130, 50), streak(4, 170, 38), streak(120, 222, 34)] }],
  "speed-3": [{ id: "lines", role: "paper", shapes: [streak(24, 58, 36), streak(0, 100, 34), streak(6, 190, 52), streak(56, 220, 22)] }],
  "dust-1": [{ id: "dust", role: "paper", shapes: [...puff(92, 208, 9), ...puff(170, 212, 6)] }],
  "dust-2": [{ id: "dust", role: "paper", shapes: [...puff(72, 202, 14), oval(108, 210, 7), oval(46, 184, 5), ...puff(182, 210, 8), oval(206, 196, 3.5)] }],
  "dust-3": [{ id: "dust", role: "paper", shapes: [oval(54, 190, 8), oval(34, 170, 5), oval(78, 178, 4), oval(96, 208, 6), oval(198, 188, 5), oval(214, 206, 3.5), oval(22, 206, 4)] }],
  scuff: [
    { id: "lines", role: "paper", shapes: [tube([[222, 214, 1], [252, 216, 3]]), tube([[212, 224, 1], [240, 226, 2.5]])] },
    { id: "clods", role: "ink", shapes: [oval(266, 200, 5), oval(282, 210, 3.5), oval(276, 186, 3)] },
  ],
  sun: [{ id: "sun", role: "sun", shapes: [curve(96, 74, 140, 42, 188, 50, 222, 86, 212, 140, 170, 168, 118, 158, 90, 120)] }],
};

/** Scraps that share the hound's box. The sun goes behind it, lines and dust in front. */
export function scrapDrawing(pose: ScrapPose): PaperDrawing {
  return tear(pose, HOUND_BOX, SCRAPS[pose], { seed: "scrap", grain: 0.8 });
}

export const HAND_POSES: readonly (HandPose | PalmEye)[] = ["open", "folding", "thumbs-up", "stop", "opening-smear", "eye-open", "eye-blink", "eye-down", "bits"];
export const HELPER_POSES: readonly HelperPose[] = ["walk-1", "walk-2", "walk-3", "walk-4", "plead", "jump", "sit", "walk-smear", "jump-smear", "sit-smear"];
export const HOUND_POSES: readonly HoundPose[] = ["gallop-1", "gallop-2", "gallop-3", "gallop-4", "gallop-5", "gallop-6", "rear-smear", "rear", "stand", "paw", "drop-smear", "gallop-smear"];
export const SCRAP_POSES: readonly ScrapPose[] = ["speed-1", "speed-2", "speed-3", "dust-1", "dust-2", "dust-3", "scuff", "sun"];

/** The card grounds and cast colors, our own. */
export const AGENT_PALETTE = {
  ground: { asking: "#2b4a73", approved: "#2b4a73", denied: "#73303c", running: "#c95f28", paused: "#c95f28", done: "#5a3a2a" },
  ink: "#1c1720",
  paper: "#f4ecda",
  accent: "#ea7a33",
  sun: "#f6c453",
  sky: "#9fd0dc",
  rose: "#e56b7d",
  /** Far limbs and creases; each cast member has its own tone. */
  shade: { hand: "#cdbfa6", helper: "#b9551f", hound: "#3d2a2e" },
} as const;
