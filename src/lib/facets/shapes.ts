/**
 * Six folded-paper low-poly 3D solids (`hare`, `whale`, `balloon`, `bear`, `boat`, `crane`).
 * Each shape owns its own multi-part triangle geometry and named 3D landmarks while sharing
 * an identical triangle count (`FACET_TRIANGLE_COUNT = 64`) for seamless edge-on morphing.
 */

import type { FacetShape, FacetShapeId, FacetTriangle, Vec3 } from "@/lib/facets/mesh";

/** Ordered identifiers for all six built-in shapes. */
export const FACET_SHAPE_IDS: readonly FacetShapeId[] = [
  "hare",
  "whale",
  "balloon",
  "bear",
  "boat",
  "crane",
];

/** Exact triangle count shared by every built-in folded-paper solid. */
export const FACET_TRIANGLE_COUNT = 64;

type IndexTri = readonly [number, number, number];

function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function scale(v: Vec3, s: number): Vec3 {
  return [v[0] * s, v[1] * s, v[2] * s];
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v[0], v[1], v[2]);
  return len > 1e-8 ? [v[0] / len, v[1] / len, v[2] / len] : [0, 0, 1];
}

function mirrorZ(v: Vec3): Vec3 {
  return [v[0], v[1], -v[2]];
}

function midpoint(a: Vec3, b: Vec3): Vec3 {
  return [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5];
}

function distSq(a: Vec3, b: Vec3): number {
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  const dz = a[2] - b[2];
  return dx * dx + dy * dy + dz * dz;
}

/**
 * Builds a bilaterally symmetric closed part from a `z = 0` centerline spine, `+z` paired
 * vertices, and outward-wound `+z` half triangles (automatically mirrored to `-z`).
 */
function buildBilateralPart(
  part: string,
  spine: readonly (readonly [number, number])[],
  paired: readonly Vec3[],
  frontHalfTris: readonly IndexTri[],
): FacetTriangle[] {
  const sLen = spine.length;
  const pLen = paired.length;
  const verts: Vec3[] = [
    ...spine.map(([x, y]): Vec3 => [x, y, 0]),
    ...paired,
    ...paired.map(mirrorZ),
  ];

  const mirrorIdx = (i: number): number => (i >= sLen ? i + pLen : i);
  const out: FacetTriangle[] = [];

  for (const [ia, ib, ic] of frontHalfTris) {
    out.push({ a: verts[ia], b: verts[ib], c: verts[ic], part });
  }
  for (const [ia, ib, ic] of frontHalfTris) {
    out.push({
      a: verts[mirrorIdx(ia)],
      b: verts[mirrorIdx(ic)],
      c: verts[mirrorIdx(ib)],
      part,
    });
  }
  return out;
}

/**
 * Builds a closed 3D sub-part from vertices and outward CCW index triples, optionally mirroring
 * it across `z = 0` into a symmetric right-hand part.
 */
function buildPart(
  part: string,
  verts: readonly Vec3[],
  tris: readonly IndexTri[],
): FacetTriangle[] {
  return tris.map(([ia, ib, ic]) => ({
    a: verts[ia],
    b: verts[ib],
    c: verts[ic],
    part,
  }));
}

function mirrorPart(tris: readonly FacetTriangle[], mirroredPartName: string): FacetTriangle[] {
  return tris.map((t) => ({
    a: mirrorZ(t.a),
    b: mirrorZ(t.c),
    c: mirrorZ(t.b),
    part: mirroredPartName,
  }));
}

/**
 * Builds a thin two-sided folded origami sheet from vertices and front-facing triangles.
 * Smooth vertex-normal offset separates front and back faces by `thickness` with zero cracks
 * along fold ridges and crisp outward shading from every viewing angle.
 */
function buildFoldedSheet(
  part: string,
  verts: readonly Vec3[],
  frontTris: readonly IndexTri[],
  thickness = 0.016,
): FacetTriangle[] {
  const accum: [number, number, number][] = verts.map(() => [0, 0, 0]);
  for (const [ia, ib, ic] of frontTris) {
    const n = normalize(cross(sub(verts[ib], verts[ia]), sub(verts[ic], verts[ia])));
    for (const idx of [ia, ib, ic]) {
      accum[idx][0] += n[0];
      accum[idx][1] += n[1];
      accum[idx][2] += n[2];
    }
  }

  const half = thickness * 0.5;
  const frontVerts = verts.map((v, i) => add(v, scale(normalize(accum[i]), half)));
  const backVerts = verts.map((v, i) => add(v, scale(normalize(accum[i]), -half)));

  const out: FacetTriangle[] = [];
  for (const [ia, ib, ic] of frontTris) {
    out.push({ a: frontVerts[ia], b: frontVerts[ib], c: frontVerts[ic], part });
  }
  for (const [ia, ib, ic] of frontTris) {
    out.push({ a: backVerts[ia], b: backVerts[ic], c: backVerts[ib], part });
  }
  return out;
}

/** Splits selected triangles coplanarly along their longest edge, preserving exact shading. */
function splitCoplanar(
  tris: readonly FacetTriangle[],
  indicesToSplit: ReadonlySet<number>,
): FacetTriangle[] {
  const out: FacetTriangle[] = [];
  for (let i = 0; i < tris.length; i++) {
    const t = tris[i];
    if (!indicesToSplit.has(i)) {
      out.push(t);
      continue;
    }
    const dab = distSq(t.a, t.b);
    const dbc = distSq(t.b, t.c);
    const dca = distSq(t.c, t.a);
    if (dab >= dbc && dab >= dca) {
      const m = midpoint(t.a, t.b);
      out.push({ a: t.a, b: m, c: t.c, part: t.part });
      out.push({ a: m, b: t.b, c: t.c, part: t.part });
    } else if (dbc >= dab && dbc >= dca) {
      const m = midpoint(t.b, t.c);
      out.push({ a: t.a, b: t.b, c: m, part: t.part });
      out.push({ a: t.a, b: m, c: t.c, part: t.part });
    } else {
      const m = midpoint(t.c, t.a);
      out.push({ a: t.a, b: t.b, c: m, part: t.part });
      out.push({ a: m, b: t.b, c: t.c, part: t.part });
    }
  }
  return out;
}

// =============================================================================
// 1. HARE (64 triangles)
// Poised sitting hare: two long upright ears clearly apart, blunt muzzle,
// rounded arched back, big muscular haunches with grounded hind feet, slender
// tucked front forelegs with small grounded paws, and a short perky cottontail.
// =============================================================================
function buildHareTriangles(): FacetTriangle[] {
  // Torso + big haunches + grounded hind feet (24 triangles: 12 per side).
  const body = buildBilateralPart(
    "body",
    [
      [0.32, 0.14], // 0 neckFront
      [0.08, 0.25], // 1 neckBack
      [-0.22, 0.35], // 2 backPeak (graceful rounded arched hare back)
      [-0.62, 0.06], // 3 rumpTop
      [-0.67, -0.32], // 4 tailBase
      [-0.52, -0.66], // 5 heel (back of grounded hind foot)
      [0.06, -0.65], // 6 hindFootFront (long grounded hind foot sole)
      [0.33, -0.24], // 7 chest
    ],
    [
      [0.16, -0.02, 0.21], // 8 shoulder
      [-0.25, -0.02, 0.37], // 9 haunchPeak (big muscular haunch)
      [-0.36, -0.45, 0.36], // 10 thighLow (deep folded thigh near ground)
    ],
    [
      [0, 1, 8],
      [1, 2, 8],
      [2, 9, 8],
      [2, 3, 9],
      [3, 4, 9],
      [4, 10, 9],
      [4, 5, 10],
      [5, 6, 10],
      [6, 7, 10],
      [7, 8, 10],
      [7, 0, 8],
      [8, 9, 10],
    ],
  );

  // Alert head with blunt muzzle and full rounded cheeks (12 triangles: 6 per side).
  const head = buildBilateralPart(
    "head",
    [
      [0.68, 0.19], // 0 muzzleLow (blunt flat nose bottom)
      [0.70, 0.33], // 1 muzzleTop (blunt flat nose top)
      [0.48, 0.51], // 2 brow
      [0.18, 0.52], // 3 crown
      [0.08, 0.21], // 4 nape
      [0.35, 0.11], // 5 jaw
    ],
    [
      [0.45, 0.28, 0.21], // 6 cheek (fuller blunt muzzle from front view)
    ],
    [
      [0, 1, 6],
      [1, 2, 6],
      [2, 3, 6],
      [3, 4, 6],
      [4, 5, 6],
      [5, 0, 6],
    ],
  );

  // Two long upright hare ears clearly apart with graceful tapered hare ear shape (6 + 6 = 12).
  const earL = buildPart(
    "ear-l",
    [
      [0.33, 0.45, 0.08], // 0 baseFront
      [0.13, 0.44, 0.09], // 1 baseBack
      [0.11, 0.82, 0.24], // 2 outerRidge (higher fuller hare ear silhouette)
      [0.26, 0.81, 0.13], // 3 innerRidge (crisp forward-facing inner hollow)
      [0.05, 1.08, 0.22], // 4 tip (tall upright hare ear tip)
    ],
    [
      // Outer (+z) faces
      [0, 4, 2],
      [4, 1, 2],
      [1, 0, 2],
      // Inner (-z) faces
      [4, 0, 3],
      [1, 4, 3],
      [0, 1, 3],
    ],
  );
  const earR = mirrorPart(earL, "ear-r");

  // Compact tucked front forelegs ending in small grounded paws (6 + 6 = 12 triangles).
  const pawL = buildPart(
    "paw-l",
    [
      [0.22, -0.18, 0.105], // 0 forelegTop (tucked seamlessly into lower chest)
      [0.29, -0.58, 0.145], // 1 wristOuter (compact foreleg & paw pad)
      [0.29, -0.58, 0.055], // 2 wristInner
      [0.43, -0.66, 0.10], // 3 pawToe (small grounded front paw)
      [0.21, -0.66, 0.10], // 4 pawHeel (grounded paw heel)
    ],
    [
      // Outer (+z) faces
      [0, 4, 1],
      [4, 3, 1],
      [3, 0, 1],
      // Inner (-z) faces
      [4, 0, 2],
      [3, 4, 2],
      [0, 3, 2],
    ],
  );
  const pawR = mirrorPart(pawL, "paw-r");

  // Short perky cottontail puff at lower rump (4 triangles).
  const tail = buildPart(
    "tail",
    [
      [-0.58, -0.12, 0.0], // 0 top
      [-0.81, -0.19, 0.0], // 1 tip (short plump puff, visible in 3/4 view)
      [-0.61, -0.38, 0.0], // 2 bottom
      [-0.65, -0.25, 0.15], // 3 left (+z)
      [-0.65, -0.25, -0.15], // 4 right (-z)
    ],
    [
      [0, 1, 3],
      [1, 2, 3],
      [1, 0, 4],
      [2, 1, 4],
    ],
  );

  return [...body, ...head, ...earL, ...earR, ...pawL, ...pawR, ...tail];
}

// =============================================================================
// 2. WHALE (64 triangles)
// Streamlined faceted whale body with bold blunt brow, a real two-part notched
// sweeping tail fluke, and a clearer pair of broad swept pectoral side fins.
// =============================================================================
function buildWhaleTriangles(): FacetTriangle[] {
  // Streamlined body from blunt nose to tail peduncle (36 triangles: 18 per side).
  const body = buildBilateralPart(
    "body",
    [
      [0.78, -0.15], // 0 chin
      [1.00, 0.03], // 1 nose
      [0.76, 0.36], // 2 brow
      [0.26, 0.38], // 3 crown
      [-0.22, 0.27], // 4 dorsal
      [-0.64, 0.09], // 5 peduncleTop
      [-0.84, 0.01], // 6 tailRoot
      [-0.62, -0.06], // 7 peduncleLow
      [-0.18, -0.15], // 8 belly
      [0.34, -0.20], // 9 chest
    ],
    [
      [0.54, 0.26, 0.26], // 10 browSide
      [0.02, 0.23, 0.27], // 11 dorsalSide
      [0.62, 0.02, 0.31], // 12 cheek
      [0.10, 0.00, 0.33], // 13 flankMid
      [-0.44, 0.03, 0.16], // 14 tailSide
    ],
    [
      // Upper head & back
      [1, 2, 10],
      [2, 3, 10],
      [3, 11, 10],
      [3, 4, 11],
      [4, 5, 11],
      [5, 14, 11],
      [5, 6, 14],
      // Mid flanks
      [1, 10, 12],
      [10, 11, 12],
      [11, 13, 12],
      [11, 14, 13],
      // Lower jaw, belly & peduncle
      [0, 1, 12],
      [9, 0, 12],
      [9, 12, 13],
      [8, 9, 13],
      [8, 13, 14],
      [7, 8, 14],
      [6, 7, 14],
    ],
  );

  // Real two-part sweeping tail fluke with deep central V-notch and wide lifted lobes (8 + 8 = 16).
  const flukeL = buildPart(
    "fluke-l",
    [
      [-0.64, 0.06, 0.06], // 0 rootFront (leading edge root)
      [-0.84, -0.02, 0.03], // 1 notchInner (deep central V-notch between lobes)
      [-1.00, 0.09, 0.38], // 2 trailingMid (broad sculpted crescent trailing edge)
      [-1.15, 0.25, 0.62], // 3 flukeTip (lifted & swept back so both lobes separate cleanly)
      [-0.86, 0.16, 0.28], // 4 upperRidge
      [-0.86, 0.06, 0.28], // 5 lowerRidge
    ],
    [
      // Upper (+y) faces
      [0, 1, 4],
      [1, 2, 4],
      [2, 3, 4],
      [3, 0, 4],
      // Lower (-y) faces
      [1, 0, 5],
      [2, 1, 5],
      [3, 2, 5],
      [0, 3, 5],
    ],
  );
  const flukeR = mirrorPart(flukeL, "fluke-r");

  // Clearer pair of broad swept whale pectoral flippers (6 + 6 = 12 triangles).
  const finL = buildPart(
    "fin-l",
    [
      [0.36, -0.10, 0.28], // 0 rootFront
      [-0.04, -0.12, 0.26], // 1 rootRear
      [-0.35, -0.32, 0.64], // 2 finTip (swept gracefully back & out, full whale flipper)
      [-0.04, -0.18, 0.50], // 3 upperRidge (fuller mid-blade chord)
      [-0.04, -0.25, 0.46], // 4 lowerRidge
    ],
    [
      // Upper/outer faces
      [0, 1, 3],
      [1, 2, 3],
      [2, 0, 3],
      // Lower/inner faces
      [1, 0, 4],
      [2, 1, 4],
      [0, 2, 4],
    ],
  );
  const finR = mirrorPart(finL, "fin-r");

  return [...body, ...flukeL, ...flukeR, ...finL, ...finR];
}

// =============================================================================
// 3. BALLOON (64 triangles)
// Octagonal faceted teardrop envelope (48 tris) over a crisp flat-bottomed
// square gondola basket (16 tris).
// =============================================================================
function buildBalloonTriangles(): FacetTriangle[] {
  const N = 8;
  const ring = (y: number, r: number): Vec3[] =>
    Array.from({ length: N }, (_, k) => {
      const a = ((k + 0.5) * Math.PI * 2) / N;
      return [Math.cos(a) * r, y, Math.sin(a) * r] as const;
    });

  const topPole: Vec3 = [0, 0.98, 0];
  const throatCenter: Vec3 = [0, -0.54, 0];
  const rCrown = ring(0.78, 0.48);
  const rEq = ring(0.34, 0.76);
  const rThroat = ring(-0.52, 0.16);

  const envelope: FacetTriangle[] = [];
  for (let k = 0; k < N; k++) {
    const kn = (k + 1) % N;
    // Note: increasing angle k -> kn moves from +x toward +z (CW from above),
    // so outward CCW facing up/outward uses (topPole, rCrown[kn], rCrown[k]).
    envelope.push({ a: topPole, b: rCrown[kn], c: rCrown[k], part: "envelope" });

    envelope.push({ a: rCrown[k], b: rCrown[kn], c: rEq[kn], part: "envelope" });
    envelope.push({ a: rCrown[k], b: rEq[kn], c: rEq[k], part: "envelope" });

    envelope.push({ a: rEq[k], b: rEq[kn], c: rThroat[kn], part: "envelope" });
    envelope.push({ a: rEq[k], b: rThroat[kn], c: rThroat[k], part: "envelope" });

    envelope.push({ a: throatCenter, b: rThroat[k], c: rThroat[kn], part: "envelope" });
  }

  // Crisp 4-sided tapered flat-bottomed gondola basket (16 triangles).
  const bTop: readonly Vec3[] = [
    [0.17, -0.58, 0.17],
    [-0.17, -0.58, 0.17],
    [-0.17, -0.58, -0.17],
    [0.17, -0.58, -0.17],
  ];
  const bBot: readonly Vec3[] = [
    [0.15, -0.92, 0.15],
    [-0.15, -0.92, 0.15],
    [-0.15, -0.92, -0.15],
    [0.15, -0.92, -0.15],
  ];
  const bTopCenter: Vec3 = [0, -0.58, 0];
  const bBotCenter: Vec3 = [0, -0.92, 0];

  const basket: FacetTriangle[] = [];
  for (let k = 0; k < 4; k++) {
    const kn = (k + 1) % 4;
    // bTop order (+x,+z) -> (-x,+z) -> (-x,-z) -> (+x,-z) is CCW when viewed from +y.
    basket.push({ a: bTopCenter, b: bTop[k], c: bTop[kn], part: "basket" });
    basket.push({ a: bTop[k], b: bBot[k], c: bBot[kn], part: "basket" });
    basket.push({ a: bTop[k], b: bBot[kn], c: bTop[kn], part: "basket" });
    basket.push({ a: bBotCenter, b: bBot[kn], c: bBot[k], part: "basket" });
  }

  return [...envelope, ...basket];
}

// =============================================================================
// 4. BEAR (64 triangles)
// Approved heavy-shouldered bear silhouette (52 base facets + 12 coplanar splits
// preserving identical geometry, normals, and shading).
// =============================================================================
function buildBearTriangles(): FacetTriangle[] {
  const base = buildBilateralPart(
    "body",
    [
      [0.84, -0.08], // 0 chin
      [0.96, 0.12], // 1 nose
      [0.64, 0.38], // 2 brow
      [0.26, 0.44], // 3 crown
      [-0.10, 0.54], // 4 back
      [-0.56, 0.38], // 5 rump
      [-0.86, 0.14], // 6 tail
      [-0.76, -0.14], // 7 rearThroat
      [-0.48, -0.24], // 8 groin
      [-0.06, -0.28], // 9 belly
      [0.38, -0.24], // 10 chest
      [0.64, -0.08], // 11 frontThroat
    ],
    [
      [0.44, 0.58, 0.27], // 12 topFront (ears)
      [0.28, 0.32, 0.36], // 13 topBack (shoulder hump)
      [0.60, 0.18, 0.29], // 14 eqFront (cheek)
      [0.32, 0.14, 0.44], // 15 eqMid (heavy shoulder)
      [-0.52, 0.14, 0.40], // 16 eqBack (hip)
      [-0.10, -0.02, 0.42], // 17 lowMid (mid flank)
      [0.38, -0.74, 0.26], // 18 limbFront
      [-0.54, -0.74, 0.26], // 19 limbBack
    ],
    [
      // Top cap (8)
      [2, 3, 12],
      [3, 13, 12],
      [3, 4, 13],
      [2, 12, 14],
      [12, 15, 14],
      [12, 13, 15],
      [13, 16, 15],
      [4, 16, 13],
      // Front & rear upper profiles (4)
      [1, 2, 14],
      [0, 1, 14],
      [4, 5, 16],
      [5, 6, 16],
      // Mid-band (6)
      [11, 0, 14],
      [11, 14, 17],
      [14, 15, 17],
      [15, 16, 17],
      [16, 7, 17],
      [6, 7, 16],
      // Lower limbs (8)
      [10, 11, 18],
      [11, 17, 18],
      [9, 10, 18],
      [9, 18, 17],
      [8, 9, 19],
      [9, 17, 19],
      [7, 8, 19],
      [7, 19, 17],
    ],
  );

  // Coplanarly split 6 large facets on +z (indices 6, 7, 15, 19, 23, 25) and their -z mirrors (+26).
  const toSplit = new Set<number>([6, 7, 15, 19, 23, 25, 32, 33, 41, 45, 49, 51]);
  return splitCoplanar(base, toSplit);
}

// =============================================================================
// 5. BOAT (64 triangles)
// Small sailing boat: crisp hull with pointed bow and flat transom stern (36),
// clear gap, sleek vertical mast (8), one tall cambered main sail (12), and
// one smaller cambered jib (8) as thin two-sided folded sheets.
// =============================================================================
function buildBoatTriangles(): FacetTriangle[] {
  // Hull: pointed bow (+x), flat vertical transom stern (-x), sleek sheer & sharp chine (36).
  const hull = buildBilateralPart(
    "hull",
    [
      [0.98, -0.23], // 0 bowTip (crisp raised pointed bow)
      [0.38, -0.29], // 1 deckC1
      [-0.20, -0.32], // 2 deckC2
      [-0.80, -0.29], // 3 deckC3 (stern deck top)
      [-0.78, -0.66], // 4 keel3 (stern keel)
      [-0.22, -0.72], // 5 keel2
      [0.24, -0.72], // 6 keel1
      [0.54, -0.67], // 7 bowKeel
    ],
    [
      [0.38, -0.30, 0.27], // 8 deck1
      [-0.20, -0.33, 0.34], // 9 deck2 (widest beam)
      [-0.80, -0.30, 0.24], // 10 deck3 (stern corner)
      [0.32, -0.52, 0.21], // 11 chine1
      [-0.20, -0.54, 0.25], // 12 chine2
      [-0.80, -0.51, 0.16], // 13 chine3 (stern chine)
    ],
    [
      // Deck (+y facing)
      [0, 1, 8],
      [1, 2, 8],
      [8, 2, 9],
      [2, 3, 9],
      [9, 3, 10],
      // Upper topsides (+z facing)
      [0, 8, 11],
      [8, 9, 11],
      [9, 12, 11],
      [9, 10, 12],
      [10, 13, 12],
      // Lower hull / chine-to-keel (+z/-y facing)
      [0, 11, 7],
      [7, 11, 6],
      [11, 12, 6],
      [12, 5, 6],
      [12, 13, 5],
      [13, 4, 5],
      // Flat transom stern (-x facing)
      [3, 4, 10],
      [10, 4, 13],
    ],
  );

  // Sleek vertical mast rising from hull deck through the gap between sails (8 triangles).
  const mBot: readonly Vec3[] = [
    [0.070, -0.31, 0.014],
    [0.042, -0.31, 0.014],
    [0.042, -0.31, -0.014],
    [0.070, -0.31, -0.014],
  ];
  const mTop: readonly Vec3[] = [
    [0.063, 1.06, 0.009],
    [0.049, 1.06, 0.009],
    [0.049, 1.06, -0.009],
    [0.063, 1.06, -0.009],
  ];
  const mast: FacetTriangle[] = [];
  for (let k = 0; k < 4; k++) {
    const kn = (k + 1) % 4;
    mast.push({ a: mTop[k], b: mBot[k], c: mBot[kn], part: "mast" });
    mast.push({ a: mTop[k], b: mBot[kn], c: mTop[kn], part: "mast" });
  }

  // Tall main sail aft of mast, with clear horizontal gap above hull (12 triangles: 6 + 6).
  const mainSail = buildFoldedSheet(
    "main-sail",
    [
      [-0.01, -0.14, 0.01], // 0 footLuff (clear gap above -0.32 deck)
      [-0.40, -0.14, 0.11], // 1 footMid
      [-0.80, -0.13, 0.04], // 2 clew (subtle reach curve so 90°/270° read dimensionally)
      [-0.45, 0.50, 0.09], // 3 leechMid (graceful roach)
      [-0.01, 1.05, 0.01], // 4 head (tall masthead peak)
      [-0.01, 0.44, 0.04], // 5 midLuff
      [-0.25, 0.29, 0.22], // 6 belly (wind-billowed origami crease peak)
    ],
    [
      // CCW when viewed from +z (front side)
      [0, 5, 6],
      [5, 4, 6],
      [4, 3, 6],
      [3, 2, 6],
      [2, 1, 6],
      [1, 0, 6],
    ],
    0.015,
  );

  // Smaller jib forward of mast, clear vertical channel to mast & gap above bow (8 tris: 4 + 4).
  const jib = buildFoldedSheet(
    "jib",
    [
      [0.13, -0.15, 0.03], // 0 clew (aft-bottom, clear of mast at 0.056)
      [0.90, -0.15, 0.01], // 1 tack (near pointed bow, clear gap above deck)
      [0.51, 0.31, 0.05], // 2 luffMid (forestay midpoint)
      [0.13, 0.77, 0.01], // 3 head (clearly shorter than main sail)
      [0.38, 0.16, 0.18], // 4 belly (wind-filled origami fold)
    ],
    [
      // CCW when viewed from +z (front side)
      [1, 2, 4],
      [2, 3, 4],
      [3, 0, 4],
      [0, 1, 4],
    ],
    0.015,
  );

  return [...hull, ...mast, ...mainSail, ...jib];
}

// =============================================================================
// 6. CRANE (64 triangles)
// Classic origami paper crane: small faceted diamond body (16), two big raised
// spread triangular wings with classic gull-fold crease (12 + 12), long thin
// neck with crisp bent head (16), and long thin soaring tail (8).
// =============================================================================
function buildCraneTriangles(): FacetTriangle[] {
  // Small faceted origami diamond body with raised central peak (16 triangles: 8 per side).
  const body = buildBilateralPart(
    "body",
    [
      [0.27, -0.05], // 0 chestFront (neck root)
      [0.00, 0.25], // 1 backPeak (classic inflated origami diamond peak)
      [-0.27, -0.05], // 2 rumpBack (tail root)
      [-0.17, -0.28], // 3 keelRear
      [0.00, -0.36], // 4 keelBottom
      [0.17, -0.28], // 5 keelFront
    ],
    [
      [0.12, -0.02, 0.20], // 6 sideFront
      [-0.12, -0.02, 0.20], // 7 sideRear
    ],
    [
      [0, 1, 6],
      [1, 7, 6],
      [1, 2, 7],
      [2, 3, 7],
      [3, 4, 7],
      [4, 6, 7],
      [4, 5, 6],
      [5, 0, 6],
    ],
  );

  // Two BIG, broad, raised & spread triangular origami wings with soaring gull-fold crease (12 + 12 = 24).
  const wingL = buildFoldedSheet(
    "wing-l",
    [
      [0.25, -0.05, 0.14], // 0 rootFront
      [0.00, 0.09, 0.18], // 1 rootMid
      [-0.25, -0.05, 0.14], // 2 rootRear
      [-0.34, 0.34, 0.56], // 3 trailMid (broad origami trailing edge)
      [-0.12, 0.60, 1.04], // 4 wingTip (high & wide spread, crisp above body at 0°/180°!)
      [0.24, 0.38, 0.56], // 5 leadMid (broad swept leading edge)
      [-0.02, 0.46, 0.54], // 6 creaseMid (crisp gull-fold ridge catching contrasting greys!)
    ],
    [
      // Upper (+y) outward CCW faces
      [0, 1, 6],
      [1, 2, 6],
      [2, 3, 6],
      [3, 4, 6],
      [4, 5, 6],
      [5, 0, 6],
    ],
    0.016,
  );
  const wingR = mirrorPart(wingL, "wing-r");

  // Long thin origami neck rising steeply + crisp bent head & beak (16 triangles: 8 per side).
  const neck = buildBilateralPart(
    "neck",
    [
      [0.24, -0.17], // 0 neckBaseFront
      [0.64, 0.66], // 1 throatBend (sharp under-head reverse fold)
      [0.98, 0.58], // 2 beakTip (pointed downward-angled crane beak)
      [0.66, 0.86], // 3 headCrown (crisp bent crown corner)
      [0.42, 0.36], // 4 neckBackMid
      [0.16, 0.04], // 5 neckBaseBack
    ],
    [
      [0.37, 0.26, 0.052], // 6 neckRidge
      [0.66, 0.74, 0.042], // 7 headCheek
    ],
    [
      [0, 1, 6],
      [1, 7, 6],
      [1, 2, 7],
      [2, 3, 7],
      [3, 4, 7],
      [4, 6, 7],
      [4, 5, 6],
      [5, 0, 6],
    ],
  );

  // Long thin origami tail rising steeply opposite the neck (8 triangles: 4 per side).
  const tail = buildBilateralPart(
    "tail",
    [
      [-0.16, 0.04], // 0 tailBaseTop
      [-0.94, 0.88], // 1 tailTip (high slender origami tail)
      [-0.50, 0.16], // 2 tailMidLow
      [-0.24, -0.17], // 3 tailBaseLow
    ],
    [
      [-0.42, 0.18, 0.052], // 4 tailRidge
    ],
    [
      [0, 1, 4],
      [1, 2, 4],
      [2, 3, 4],
      [3, 0, 4],
    ],
  );

  return [...body, ...wingL, ...wingR, ...neck, ...tail];
}

/** Catalog of all six folded-paper 3D solids. */
export const FACET_SHAPES: Record<FacetShapeId, FacetShape> = {
  hare: {
    id: "hare",
    name: "Hare",
    triangles: buildHareTriangles(),
    landmarks: [
      { name: "Left ear tip", position: [0.05, 1.05, 0.22] },
      { name: "Front paws", position: [0.38, -0.62, 0.10] },
      { name: "Haunch", position: [-0.36, -0.26, 0.36] },
      { name: "Blunt muzzle", position: [0.69, 0.28, 0.0] },
    ],
    codes: ["#2A4", "#5C8", "#B30", "#9E1"],
    defaultYaw: -0.52,
  },
  whale: {
    id: "whale",
    name: "Whale",
    triangles: buildWhaleTriangles(),
    landmarks: [
      { name: "Crown", position: [0.26, 0.38, 0.0] },
      { name: "Pectoral fin", position: [-0.30, -0.30, 0.60] },
      { name: "Tail fluke", position: [-0.94, 0.04, 0.36] },
      { name: "Blunt nose", position: [1.00, 0.03, 0.0] },
    ],
    codes: ["#3D7", "#E4A", "#19C", "#7B2"],
    defaultYaw: -0.36,
  },
  balloon: {
    id: "balloon",
    name: "Balloon",
    triangles: buildBalloonTriangles(),
    landmarks: [
      { name: "Crown", position: [0.0, 0.98, 0.0] },
      { name: "Basket", position: [0.16, -0.84, 0.16] },
      { name: "Front equator", position: [0.54, 0.34, 0.54] },
      { name: "Rear equator", position: [-0.54, 0.34, 0.54] },
    ],
    codes: ["#4F2", "#91A", "#C60", "#28E"],
    defaultYaw: -0.48,
  },
  bear: {
    id: "bear",
    name: "Bear",
    triangles: buildBearTriangles(),
    landmarks: [
      { name: "Ear", position: [0.44, 0.58, 0.27] },
      { name: "Hind leg", position: [-0.54, -0.74, 0.26] },
      { name: "Shoulder", position: [0.32, 0.14, 0.44] },
      { name: "Front leg", position: [0.38, -0.74, 0.26] },
    ],
    codes: ["#6C3", "#A54", "#1E8", "#D09"],
    defaultYaw: -0.54,
  },
  boat: {
    id: "boat",
    name: "Boat",
    triangles: buildBoatTriangles(),
    landmarks: [
      { name: "Main sail peak", position: [-0.01, 1.04, 0.01] },
      { name: "Bow", position: [0.92, -0.28, 0.0] },
      { name: "Jib forestay", position: [0.51, 0.31, 0.05] },
      { name: "Transom stern", position: [-0.80, -0.42, 0.20] },
    ],
    codes: ["#5A9", "#314", "#B7E", "#8D0"],
    defaultYaw: -0.52,
  },
  crane: {
    id: "crane",
    name: "Crane",
    triangles: buildCraneTriangles(),
    landmarks: [
      { name: "Bent beak", position: [0.96, 0.58, 0.0] },
      { name: "Near wingtip", position: [-0.12, 0.62, 1.00] },
      { name: "Diamond keel", position: [0.0, -0.34, 0.0] },
      { name: "Far wing ridge", position: [-0.02, 0.36, -0.56] },
    ],
    codes: ["#7E4", "#2B6", "#48A", "#C39"],
    defaultYaw: -0.64,
  },
};

/** Returns a built-in shape by id, falling back to `"hare"` for unknown input. */
export function getFacetShape(id: FacetShapeId): FacetShape {
  return FACET_SHAPES[id] ?? FACET_SHAPES.hare;
}
