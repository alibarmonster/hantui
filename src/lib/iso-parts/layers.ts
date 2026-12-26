/**
 * Pure isometric line-art drawings for `#272 Exploded Layers`.
 *
 * Provides five hardware layer kinds (`plate`, `pads`, `sensor`, `board`, `frame`) that share a
 * single chamfered rectangular footprint (`LAYER_FOOTPRINT`) and matching corner mounting holes so
 * any combination stacks cleanly. Each layer returns its own `IsoGroup` and path list with a
 * stable `id` and projected marker anchor so components can animate layers independently.
 */

import {
  DETAIL_WEIGHT,
  OUTLINE_WEIGHT,
  box,
  boxFaceFrame,
  compose,
  cylinder,
  faceCircle,
  faceGrooves,
  facePolygon,
  facePolyline,
  faceRecess,
  group,
  plate,
  project,
  ribbon,
  ring,
  type IsoCamera,
  type IsoGroup,
  type IsoItem,
  type IsoPath,
  type ProjectedPoint,
  type Vec2,
  type Vec3,
} from "@/lib/iso-line";

/** The five stackable layer kinds supported by `#272 Exploded Layers`. */
export type LayerKind = "plate" | "pads" | "sensor" | "board" | "frame";

/** Shared physical footprint dimensions (world units) common to all five layer kinds. */
export const LAYER_FOOTPRINT = {
  /** Width along the world X axis (down-right in default isometric view). */
  width: 140,
  /** Length along the world Y axis (up-right in default isometric view). */
  length: 168,
  /** Corner chamfer size along the horizontal perimeter. */
  corner: 11,
  /** Absolute `[x, y]` offsets of the four shared corner mounting holes and posts. */
  mountOffset: [56, 70] as readonly [number, number],
} as const;

/** Nominal stacked thickness (in world Z units) of each layer kind. */
export const LAYER_THICKNESS: Readonly<Record<LayerKind, number>> = {
  plate: 9,
  pads: 19,
  sensor: 5,
  board: 42,
  frame: 22,
};

/** Options for building a single stackable layer. */
export interface LayerOptions {
  /** Stable identifier for the returned part and its `IsoGroup` tag (defaults to `kind`). */
  readonly id?: string;
  /** Vertical offset along world Z for exploded stacking (defaults to `0`). */
  readonly zOffset?: number;
  /** Explicit painter-sort order bucket for the layer group (defaults to `0`). */
  readonly order?: number;
  /** Optional horizontal `[x, y]` origin shift (defaults to `[0, 0]`). */
  readonly offsetXY?: Vec2;
}

/** A single projected hardware layer ready for independent SVG grouping and motion. */
export interface LayerPart {
  /** Stable identifier matching the layer entry. */
  readonly id: string;
  /** Hardware layer kind. */
  readonly kind: LayerKind;
  /** Applied world Z elevation. */
  readonly zOffset: number;
  /** Nominal physical height of this layer in world Z units. */
  readonly thickness: number;
  /** Atomic `IsoGroup` containing all paths for this layer. */
  readonly group: IsoGroup;
  /** Flattened painter-sorted paths belonging to this layer. */
  readonly paths: readonly IsoPath[];
  /** 3D point on the layer where a callout ring marker attaches cleanly. */
  readonly markerAnchor: Vec3;
  /** Projected 2D marker position in SVG user coordinates. */
  readonly markerPoint: ProjectedPoint;
}

/** One layer entry inside a multi-layer exploded stack. */
export interface LayerStackEntry {
  /** Stable identifier for this layer in the stack. */
  readonly id: string;
  /** Hardware layer kind to draw. */
  readonly kind: LayerKind;
  /** Optional explicit Z elevation overriding automatic gap spacing. */
  readonly zOffset?: number;
}

/** Options for composing a multi-layer exploded assembly. */
export interface ExplodedLayersOptions {
  /** Ordered list of layers from bottom to top (defaults to `frame`, `sensor`, `pads`). */
  readonly layers?: readonly LayerStackEntry[];
  /** Vertical separation gap between consecutive layers at `progress = 1` (defaults to `176`). */
  readonly gap?: number;
  /** Explosion progress from `0` (stacked) to `1` (pulled apart, defaults to `1`). */
  readonly progress?: number;
}

/** Complete exploded assembly containing both per-layer groups and composed paths. */
export interface ExplodedLayersScene {
  /** Individual layer parts ordered bottom-to-top for separate DOM transforms. */
  readonly parts: readonly LayerPart[];
  /** All layer paths composed in back-to-front painter order. */
  readonly paths: readonly IsoPath[];
}

const DEFAULT_STACK: readonly LayerStackEntry[] = [
  { id: "frame", kind: "frame" },
  { id: "sensor", kind: "sensor" },
  { id: "pads", kind: "pads" },
];

const MOUNT_SIGNS: readonly (readonly [number, number])[] = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
];

const PAD_COLS = [-28, 0, 28] as const;
const PAD_ROWS = [-42, -14, 14, 42] as const;

function cornerHoles(radius: number, padRadius: number) {
  const [mx, my] = LAYER_FOOTPRINT.mountOffset;
  return MOUNT_SIGNS.map(([sx, sy]) => ({
    at: [sx * mx, sy * my] as Vec2,
    radius,
    padRadius,
  }));
}

function addWallDetails(
  cam: IsoCamera,
  cx: number,
  cy: number,
  cz: number,
  thickness: number,
  order: number,
): IsoPath[] {
  const target = {
    center: [cx, cy, cz] as Vec3,
    size: [LAYER_FOOTPRINT.width, LAYER_FOOTPRINT.length, thickness] as Vec3,
  };
  const rightWall = boxFaceFrame(target, "+x");
  const frontWall = boxFaceFrame(target, "-y");
  const out: IsoPath[] = [];

  // Bright recessed registration bars cut into the dark solid-ink +x wall
  out.push(
    ...faceGrooves(cam, rightWall, {
      at: [0, 0],
      count: 1,
      length: 36,
      spacing: 4,
      along: "u",
      barWidth: Math.min(2.4, thickness * 0.28),
      kind: "body",
      order,
    }),
  );
  // Subtle horizontal seam line along the lit -y front wall
  out.push(
    ...facePolyline(
      cam,
      frontWall,
      [
        [-LAYER_FOOTPRINT.width * 0.36, 0],
        [LAYER_FOOTPRINT.width * 0.36, 0],
      ],
      { kind: "detail", order },
    ),
  );
  return out;
}

/** Builds the machined protective cover `plate` layer. */
function buildCoverPlateItems(
  cam: IsoCamera,
  cx: number,
  cy: number,
  z: number,
): { items: IsoItem[]; markerAnchor: Vec3 } {
  const thick = LAYER_THICKNESS.plate;
  const center: Vec3 = [cx, cy, z];
  const centerVents = Array.from({ length: 6 }, (_, i) => ({
    at: [0, (i - 2.5) * 15.5] as Vec2,
    length: 62,
    width: 5.4,
    along: "x" as const,
    through: true,
    depth: thick,
  }));
  const base = plate(cam, {
    center,
    size: [LAYER_FOOTPRINT.width, LAYER_FOOTPRINT.length, thick],
    corner: LAYER_FOOTPRINT.corner,
    cornerStyle: "chamfer",
    grooveInset: 5.5,
    holes: cornerHoles(4.4, 8.2),
    slots: [
      { at: [-58, -26], length: 28, width: 4.2, along: "y" },
      { at: [-58, 26], length: 28, width: 4.2, along: "y" },
      { at: [58, -26], length: 28, width: 4.2, along: "y" },
      { at: [58, 26], length: 28, width: 4.2, along: "y" },
      { at: [0, -72], length: 42, width: 4.2, along: "x" },
      { at: [0, 72], length: 42, width: 4.2, along: "x" },
      ...centerVents,
    ],
    order: 0,
  });

  // Recessed chamfered bezel border and calibration ticks framing the central vent array
  const topFrame = boxFaceFrame(
    { center, size: [LAYER_FOOTPRINT.width, LAYER_FOOTPRINT.length, thick] },
    "+z",
  );
  const hw = 43;
  const hl = 56;
  const ch = 6.5;
  const bezelDetails: IsoPath[] = [
    ...facePolyline(
      cam,
      topFrame,
      [
        [-hw + ch, -hl],
        [hw - ch, -hl],
        [hw, -hl + ch],
        [hw, hl - ch],
        [hw - ch, hl],
        [-hw + ch, hl],
        [-hw, hl - ch],
        [-hw, -hl + ch],
      ],
      { closed: true, kind: "detail", order: 1 },
    ),
    ...facePolyline(
      cam,
      topFrame,
      [
        [-(hw + 3.5) + ch, -(hl + 3.5)],
        [hw + 3.5 - ch, -(hl + 3.5)],
        [hw + 3.5, -(hl + 3.5) + ch],
        [hw + 3.5, hl + 3.5 - ch],
        [hw + 3.5 - ch, hl + 3.5],
        [-(hw + 3.5) + ch, hl + 3.5],
        [-(hw + 3.5), hl + 3.5 - ch],
        [-(hw + 3.5), -(hl + 3.5) + ch],
      ],
      { closed: true, kind: "detail", order: 1 },
    ),
  ];
  for (let i = -2; i <= 2; i++) {
    const ty = i * 16;
    bezelDetails.push(
      ...facePolyline(cam, topFrame, [[-51, ty], [-48, ty]], { kind: "detail", order: 1 }),
      ...facePolyline(cam, topFrame, [[48, ty], [51, ty]], { kind: "detail", order: 1 }),
    );
  }
  // Polarity index triangle notch near front -Y margin
  bezelDetails.push(
    ...facePolygon(
      cam,
      topFrame,
      [
        [0, -64.5],
        [-3.4, -60.5],
        [3.4, -60.5],
      ],
      { kind: "ink", width: DETAIL_WEIGHT, order: 1 },
    ),
  );

  return {
    items: [base, bezelDetails, addWallDetails(cam, cx, cy, z, thick, 1)],
    markerAnchor: [cx, cy + 14, z + thick / 2],
  };
}

/** Builds the tactile elastomer `pads` matrix layer. */
function buildPadsItems(
  cam: IsoCamera,
  cx: number,
  cy: number,
  z: number,
): { items: IsoItem[]; markerAnchor: Vec3 } {
  const plateThick = 9;
  const baseCenter: Vec3 = [cx, cy, z];
  const carrier = plate(cam, {
    center: baseCenter,
    size: [LAYER_FOOTPRINT.width, LAYER_FOOTPRINT.length, plateThick],
    corner: LAYER_FOOTPRINT.corner,
    cornerStyle: "chamfer",
    grooveInset: 5,
    holes: cornerHoles(4.4, 8.2),
    slots: [
      { at: [-58, -28], length: 32, width: 4.2, along: "y" },
      { at: [-58, 28], length: 32, width: 4.2, along: "y" },
      { at: [58, -28], length: 32, width: 4.2, along: "y" },
      { at: [58, 28], length: 32, width: 4.2, along: "y" },
      { at: [0, -72], length: 40, width: 4.2, along: "x" },
      { at: [0, 72], length: 40, width: 4.2, along: "x" },
    ],
    order: 0,
  });

  // Raised molded elastomer deck
  const islandThick = 5.5;
  const islandZ = z + plateThick / 2 + islandThick / 2;
  const island = plate(cam, {
    center: [cx, cy, islandZ],
    size: [94, 122, islandThick],
    corner: 9,
    cornerStyle: "round",
    grooveInset: 3.4,
    order: 1,
  });

  // Subtle molded registration dots between pad rows on the elastomer deck
  const islandFrame = boxFaceFrame({ center: [cx, cy, islandZ], size: [94, 122, islandThick] }, "+z");
  const deckDetails: IsoPath[] = [];
  for (const dx of [-14, 14]) {
    for (const dy of [-28, 0, 28]) {
      deckDetails.push(...faceCircle(cam, islandFrame, [dx, dy], 1.5, { kind: "detail", order: 1 }));
    }
  }

  // 3 x 4 stepped tactile ring pads matching the sensor cell pitch below
  const padThick = 5.4;
  const padZ = islandZ + islandThick / 2 + padThick / 2;
  const padGroups: IsoGroup[] = [];
  for (const col of PAD_COLS) {
    for (const row of PAD_ROWS) {
      const px = cx + col;
      const py = cy + row;
      padGroups.push(
        group(
          cam,
          [
            ring(cam, {
              center: [px, py, padZ],
              axis: "z",
              outerRadius: 10.4,
              innerRadius: 3.7,
              thickness: padThick,
              boreThrough: false,
              boreDepth: 4.0,
              grooves: [7.8, 5.6],
            }),
          ],
          { order: 2, anchor: [px, py, padZ] },
        ),
      );
    }
  }

  return {
    items: [carrier, addWallDetails(cam, cx, cy, z, plateThick, 1), island, deckDetails, ...padGroups],
    markerAnchor: [cx, cy + 14, padZ + padThick / 2],
  };
}

/** Builds a dense 5-leg serpentine meander path inside one pressure-sensing cell. */
function cellSerpentine(ux: number, uy: number): Vec2[] {
  const hw = 7.0;
  const hh = 7.0;
  const ys = [uy - hh, uy - hh * 0.5, uy, uy + hh * 0.5, uy + hh];
  return [
    [ux - hw, ys[0]],
    [ux + hw, ys[0]],
    [ux + hw, ys[1]],
    [ux - hw, ys[1]],
    [ux - hw, ys[2]],
    [ux + hw, ys[2]],
    [ux + hw, ys[3]],
    [ux - hw, ys[3]],
    [ux - hw, ys[4]],
    [ux + hw, ys[4]],
  ];
}

/** Builds the flexible `sensor` sheet layer with serpentine cells, traces and flat ribbon cable. */
function buildSensorItems(
  cam: IsoCamera,
  cx: number,
  cy: number,
  z: number,
): { items: IsoItem[]; markerAnchor: Vec3 } {
  const thick = 4.6;
  const center: Vec3 = [cx, cy, z];
  const substrate = plate(cam, {
    center,
    size: [LAYER_FOOTPRINT.width, LAYER_FOOTPRINT.length, thick],
    corner: LAYER_FOOTPRINT.corner,
    cornerStyle: "chamfer",
    grooveInset: 4.2,
    holes: cornerHoles(4.4, 7.6),
    order: 0,
  });

  const topFrame = boxFaceFrame(
    { center, size: [LAYER_FOOTPRINT.width, LAYER_FOOTPRINT.length, thick] },
    "+z",
  );
  const traces: IsoPath[] = [];

  // 3 x 4 sensing cells aligned directly beneath the 12 tactile pads
  for (const col of PAD_COLS) {
    for (const row of PAD_ROWS) {
      const hw = 9.5;
      const hh = 9.5;
      const c = 2.4;
      const border: Vec2[] = [
        [col - hw + c, row - hh],
        [col + hw - c, row - hh],
        [col + hw, row - hh + c],
        [col + hw, row + hh - c],
        [col + hw - c, row + hh],
        [col - hw + c, row + hh],
        [col - hw, row + hh - c],
        [col - hw, row - hh + c],
      ];
      traces.push(
        ...facePolyline(cam, topFrame, border, { closed: true, kind: "detail", tag: "trace", order: 1 }),
        ...facePolyline(cam, topFrame, cellSerpentine(col, row), { kind: "detail", tag: "trace", order: 1 }),
      );
    }
  }

  // Routed 45-degree collector traces running cleanly to the +X ribbon stiffener edge
  const busRoutes: readonly (readonly Vec2[])[] = [
    [[37.5, -42], [47, -42], [58, -31], [66, -31]],
    [[37.5, -14], [49, -14], [58, -14], [66, -14]],
    [[37.5, 14], [49, 14], [58, 14], [66, 14]],
    [[37.5, 42], [47, 42], [58, 31], [66, 31]],
    [[9.5, -51.5], [42, -51.5], [56, -37.5], [66, -37.5]],
    [[9.5, 51.5], [42, 51.5], [56, 37.5], [66, 37.5]],
    [[-18.5, -56], [40, -56], [56, -24], [66, -24]],
    [[-18.5, 56], [40, 56], [56, 24], [66, 24]],
    [[0, -51.5], [0, -61], [38, -61], [54, -44], [66, -44]],
    [[0, 51.5], [0, 61], [38, 61], [54, 44], [66, 44]],
    [[-37.5, -42], [-45, -42], [-45, -62], [-36.25, -71]],
    [[-37.5, -14], [-49, -14], [-49, -54], [-21.75, -71]],
    [[-28, -51.5], [-28, -60], [-17, -71], [-7.25, -71]],
    [[0, -51.5], [0, -63.75], [7.25, -71]],
    [[-37.5, 14], [-47, 14], [-47, 46], [-34, 59]],
    [[-37.5, 42], [-43, 42], [-43, 56], [-28, 68]],
  ];
  for (const route of busRoutes) {
    traces.push(...facePolyline(cam, topFrame, route, { kind: "detail", tag: "trace", order: 1 }));
  }

  // Test-point via row along the front -Y margin
  for (let i = 0; i < 6; i++) {
    const vx = (i - 2.5) * 14.5;
    traces.push(...faceCircle(cam, topFrame, [vx, -71], 2.5, { kind: "detail", order: 1 }));
  }
  // Upper-left diagnostic via pair
  for (const vp of [[-34, 59], [-28, 68]] as readonly Vec2[]) {
    traces.push(...faceCircle(cam, topFrame, vp, 2.2, { kind: "body", width: DETAIL_WEIGHT, order: 1 }));
  }
  // Calibration bar strip along the left -X margin
  traces.push(
    ...faceGrooves(cam, topFrame, {
      at: [-56, 16],
      count: 6,
      length: 9.5,
      spacing: 4.6,
      along: "u",
      barWidth: 2.0,
      kind: "ink",
      order: 1,
    }),
  );

  // Strain-relief stiffener collar at the +X ribbon junction
  const stiffener = box(cam, {
    center: [cx + 67.5, cy, z + 3.2],
    size: [7, 48, 2.8],
    chamfer: 1.2,
    chamferAxis: "z",
    order: 2,
  });

  // Flat flexible ribbon cable sweeping smoothly from +X and curving up-right along +Y
  // widthAxis [-0.707, 0.707, 0] keeps the ribbon flat in the horizontal plane across the 90 deg turn
  const ribbonPoints: readonly Vec3[] = [
    [cx + 69, cy, z + 0.4],
    [cx + 102, cy - 2, z - 8],
    [cx + 132, cy + 12, z - 12],
    [cx + 150, cy + 40, z - 6],
    [cx + 154, cy + 72, z + 2],
  ];
  const flexCable = ribbon(cam, {
    points: ribbonPoints,
    width: 38,
    widthAxis: [-0.7071, 0.7071, 0],
    thickness: 2.0,
    traces: 7,
    samples: 36,
    tag: "trace",
    order: 0,
  });

  // Rigid contact tongue at the free end of the ribbon (aligned cleanly with +Y)
  const tipCenter: Vec3 = [cx + 154, cy + 83, z + 2.4];
  const tipSize: Vec3 = [40, 22, 3.2];
  const contactTongue = group(
    cam,
    [
      box(cam, {
        center: tipCenter,
        size: tipSize,
        chamfer: 1.6,
        chamferAxis: "z",
        shade: "ink",
        order: 0,
      }),
      // Small side locking ears on the FPC terminator
      box(cam, {
        center: [tipCenter[0] - 20.5, tipCenter[1] - 4, tipCenter[2]],
        size: [3.6, 8, 3.0],
        shade: "ink",
        order: 0,
      }),
      box(cam, {
        center: [tipCenter[0] + 20.5, tipCenter[1] - 4, tipCenter[2]],
        size: [3.6, 8, 3.0],
        shade: "ink",
        order: 0,
      }),
      // Eight bright metallic contact fingers on the dark stiffener tab
      ...faceGrooves(cam, boxFaceFrame({ center: tipCenter, size: tipSize }, "+z"), {
        at: [0, 1],
        count: 8,
        length: 14,
        spacing: 4.1,
        along: "v",
        barWidth: 1.7,
        kind: "body",
        order: 1,
      }),
    ],
    { order: 1, anchor: tipCenter },
  );

  // Ribbon sits in order -1 so the substrate edge overlaps the root cleanly
  const ribbonGroup = group(cam, [flexCable, contactTongue], {
    order: -1,
    anchor: [cx + 120, cy + 24, z - 5],
  });

  return {
    items: [ribbonGroup, substrate, traces, stiffener],
    markerAnchor: [cx, cy + 14, z + thick / 2],
  };
}

/** Builds the heavy structural support `frame` layer with six chamfered windows and four corner posts. */
function buildFrameItems(
  cam: IsoCamera,
  cx: number,
  cy: number,
  z: number,
): { items: IsoItem[]; markerAnchor: Vec3 } {
  const thick = 14;
  const center: Vec3 = [cx, cy, z];

  const windows = ([-22, 22] as const).flatMap((wx) =>
    ([-38, 0, 38] as const).map((wy) => ({
      at: [wx, wy] as Vec2,
      size: [34, 29] as Vec2,
      corner: 5.5,
      cornerStyle: "chamfer" as const,
      through: true,
      depth: thick,
      bevel: 2.2,
    })),
  );

  const chassis = plate(cam, {
    center,
    size: [LAYER_FOOTPRINT.width, LAYER_FOOTPRINT.length, thick],
    corner: LAYER_FOOTPRINT.corner,
    cornerStyle: "chamfer",
    grooveInset: 5,
    slots: [
      { at: [-58, 0], length: 48, width: 4.6, along: "y" },
      { at: [58, 0], length: 48, width: 4.6, along: "y" },
      { at: [0, -72], length: 44, width: 4.6, along: "x" },
      { at: [0, 72], length: 44, width: 4.6, along: "x" },
    ],
    windows,
    order: 0,
  });

  // Recessed inner deck border + countersunk screw bosses around the perimeter web
  const topFrame = boxFaceFrame(
    { center, size: [LAYER_FOOTPRINT.width, LAYER_FOOTPRINT.length, thick] },
    "+z",
  );
  const deckDetails: IsoPath[] = [];
  const iw = 47;
  const il = 60.5;
  const ic = 6.5;
  deckDetails.push(
    ...facePolyline(
      cam,
      topFrame,
      [
        [-iw + ic, -il],
        [iw - ic, -il],
        [iw, -il + ic],
        [iw, il - ic],
        [iw - ic, il],
        [-iw + ic, il],
        [-iw, il - ic],
        [-iw, -il + ic],
      ],
      { closed: true, kind: "detail", order: 1 },
    ),
  );

  const screwBosses: readonly Vec2[] = [
    [-58, -40],
    [-58, 40],
    [58, -40],
    [58, 40],
    [-34, -72],
    [34, -72],
    [-34, 72],
    [34, 72],
  ];
  for (const pt of screwBosses) {
    deckDetails.push(
      ...faceCircle(cam, topFrame, pt, 3.3, { kind: "detail", order: 1 }),
      ...faceCircle(cam, topFrame, pt, 1.3, { kind: "ink", width: DETAIL_WEIGHT, order: 1 }),
    );
  }

  // Four stepped corner alignment standoffs matching the shared mounting holes
  const [mx, my] = LAYER_FOOTPRINT.mountOffset;
  const posts: IsoGroup[] = MOUNT_SIGNS.map(([sx, sy]) => {
    const px = cx + sx * mx;
    const py = cy + sy * my;
    const topZ = z + thick / 2;
    return group(
      cam,
      [
        cylinder(cam, {
          center: [px, py, topZ + 1.3],
          axis: "z",
          radius: 7.4,
          length: 2.6,
          order: 0,
        }),
        cylinder(cam, {
          center: [px, py, topZ + 6.4],
          axis: "z",
          radius: 4.3,
          innerRadius: 2.0,
          length: 7.8,
          boreThrough: false,
          boreDepth: 4.5,
          order: 1,
        }),
      ],
      { order: 2, anchor: [px, py, topZ + 5] },
    );
  });

  // Twin side weight-relief bars on the dark +x wall and machined crease on -y
  const sideTarget = {
    center,
    size: [LAYER_FOOTPRINT.width, LAYER_FOOTPRINT.length, thick] as Vec3,
  };
  const sideDetails = [
    ...faceGrooves(cam, boxFaceFrame(sideTarget, "+x"), {
      at: [-36, 0],
      count: 1,
      length: 34,
      spacing: 4,
      along: "u",
      barWidth: 3.0,
      kind: "body",
      order: 1,
    }),
    ...faceGrooves(cam, boxFaceFrame(sideTarget, "+x"), {
      at: [36, 0],
      count: 1,
      length: 34,
      spacing: 4,
      along: "u",
      barWidth: 3.0,
      kind: "body",
      order: 1,
    }),
    ...facePolyline(
      cam,
      boxFaceFrame(sideTarget, "-y"),
      [
        [-52, 0],
        [52, 0],
      ],
      { kind: "detail", order: 1 },
    ),
  ];

  return {
    items: [chassis, deckDetails, sideDetails, ...posts],
    markerAnchor: [cx - 22, cy + 14.5, z + thick / 2],
  };
}

/** Builds a beveled QFP IC package with gull-wing SMD leads ordered back-to-front. */
function buildQfpChip(
  cam: IsoCamera,
  cx: number,
  cy: number,
  boardTopZ: number,
  size: number,
  height: number,
  leadsPerSide: number,
  order: number,
): IsoGroup {
  const items: IsoPath[] = [];
  const chipCenter: Vec3 = [cx, cy, boardTopZ + height / 2];
  const leadW = 2.3;
  const leadL = 5.4;
  const leadH = 2.6;
  const span = size * 0.74;
  const step = leadsPerSide > 1 ? span / (leadsPerSide - 1) : 0;

  // Back-side leads (-x and +y) paint before the IC package
  for (let i = 0; i < leadsPerSide; i++) {
    const off = (i - (leadsPerSide - 1) / 2) * step;
    items.push(
      ...box(cam, {
        center: [cx - size / 2 - leadL / 2 + 0.6, cy + off, boardTopZ + leadH / 2],
        size: [leadL, leadW, leadH],
        order: 0,
      }),
      ...box(cam, {
        center: [cx + off, cy + size / 2 + leadL / 2 - 0.6, boardTopZ + leadH / 2],
        size: [leadW, leadL, leadH],
        order: 0,
      }),
    );
  }

  // Chamfered IC package skirt + dark solid-ink center die + bright Pin-1 index dimple
  items.push(
    ...box(cam, {
      center: chipCenter,
      size: [size, size, height],
      chamfer: 1.8,
      chamferAxis: "z",
      order: 1,
    }),
  );
  const topFace = boxFaceFrame({ center: chipCenter, size: [size, size, height] }, "+z");
  const inset = size / 2 - 2.6;
  items.push(
    ...facePolygon(
      cam,
      topFace,
      [
        [-inset, -inset],
        [inset, -inset],
        [inset, inset],
        [-inset, inset],
      ],
      { kind: "ink", order: 2 },
    ),
    ...faceCircle(cam, topFace, [-inset + 4.2, -inset + 4.2], 2.0, {
      kind: "body",
      width: 0,
      order: 3,
    }),
  );

  // Front-side leads (+x and -y) paint over the IC package lower edge
  for (let i = 0; i < leadsPerSide; i++) {
    const off = (i - (leadsPerSide - 1) / 2) * step;
    items.push(
      ...box(cam, {
        center: [cx + size / 2 + leadL / 2 - 0.6, cy + off, boardTopZ + leadH / 2],
        size: [leadL, leadW, leadH],
        order: 4,
      }),
      ...box(cam, {
        center: [cx + off, cy - size / 2 - leadL / 2 + 0.6, boardTopZ + leadH / 2],
        size: [leadW, leadL, leadH],
        order: 4,
      }),
    );
  }

  return group(cam, items, { order, anchor: chipCenter });
}

/** Builds the control `board` layer with dual QFP chips, traces, passives and 8-way connector. */
function buildBoardItems(
  cam: IsoCamera,
  cx: number,
  cy: number,
  z: number,
): { items: IsoItem[]; markerAnchor: Vec3 } {
  const pcbThick = 7.5;
  const boardTopZ = z + pcbThick / 2;
  const center: Vec3 = [cx, cy, z];

  const pcb = plate(cam, {
    center,
    size: [LAYER_FOOTPRINT.width, LAYER_FOOTPRINT.length, pcbThick],
    corner: LAYER_FOOTPRINT.corner,
    cornerStyle: "chamfer",
    grooveInset: 4,
    holes: cornerHoles(4.8, 9.2),
    order: 0,
  });

  const topFrame = boxFaceFrame(
    { center, size: [LAYER_FOOTPRINT.width, LAYER_FOOTPRINT.length, pcbThick] },
    "+z",
  );

  // Clean 45-degree Manhattan copper traces (every endpoint lands cleanly with zero overlapping vias)
  const traces: IsoPath[] = [];
  const traceRoutes: readonly (readonly Vec2[])[] = [
    // Connector rear bus to primary MCU & secondary IC
    [[-34, -15], [-34, 16], [-18, 32], [-6, 32]],
    [[-26, -15], [-26, 12], [-10, 28], [-4, 28]],
    [[-18, -15], [-18, 8], [-4, 22], [2, 22]],
    [[-10, -15], [-10, 4], [4, 18], [10, 18]],
    [[0, -15], [0, -2], [14, 12], [22, 12]],
    [[10, -15], [10, -6], [24, 8], [36, 8], [36, 36]],
    [[20, -15], [20, -10], [34, 4], [48, 4], [48, 32]],
    // Connector to tactile diagnostic switch and front-right return bus
    [[28, -35], [40, -35]],
    [[46, -42], [46, -54], [38, -62]],
    [[52, -35], [58, -41], [58, -54]],
    // Upper MCU to top-right plated via fanout
    [[-12, 46], [-12, 60], [-22, 70]],
    [[-2, 46], [-2, 62], [-10, 70]],
    [[8, 46], [8, 64], [18, 74]],
    [[20, 44], [32, 56], [32, 68]],
    [[30, 36], [44, 50], [44, 62]],
    // Secondary IC to dedicated upper-left 4-pad test header
    [[-34, 55], [-42, 63], [-48, 63]],
    [[-34, 50], [-42, 58], [-48, 56]],
    [[-34, 45], [-42, 53], [-48, 49]],
    [[-34, 40], [-42, 48], [-48, 42]],
    // Shield crystal to secondary IC
    [[-40, 24], [-30, 34]],
  ];

  // Routes that terminate at an open board via pad (indices with free visible ends)
  const viaEndIndices = new Set([8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]);
  traceRoutes.forEach((route, idx) => {
    traces.push(...facePolyline(cam, topFrame, route, { kind: "detail", tag: "trace", order: 1 }));
    if (viaEndIndices.has(idx)) {
      const end = route[route.length - 1];
      traces.push(
        ...faceCircle(cam, topFrame, end, 2.5, {
          kind: "body",
          width: DETAIL_WEIGHT,
          order: 1,
        }),
      );
    }
  });

  // Dedicated 2x2 debug via matrix between the two ICs
  const viaPoints: readonly Vec2[] = [
    [-11, 11],
    [-5, 11],
    [-11, 5],
    [-5, 5],
  ];
  for (const vp of viaPoints) {
    traces.push(...faceCircle(cam, topFrame, vp, 2.0, { kind: "detail", order: 1 }));
  }

  // Primary MCU and secondary driver IC
  const mainChip = buildQfpChip(cam, cx + 16, cy + 28, boardTopZ, 36, 6.8, 7, 2);
  const subChip = buildQfpChip(cam, cx - 22, cy + 48, boardTopZ, 21, 5.6, 4, 2);

  // Quartz oscillator crystal can
  const crystalCenter: Vec3 = [cx - 46, cy + 16, boardTopZ + 2.6];
  const crystalSize: Vec3 = [11, 18, 5.2];
  const crystal = group(
    cam,
    [
      box(cam, { center: crystalCenter, size: crystalSize, chamfer: 1.0, chamferAxis: "z", order: 0 }),
      ...facePolyline(
        cam,
        boxFaceFrame({ center: crystalCenter, size: crystalSize }, "+z"),
        [
          [-3.2, -5.8],
          [-3.2, 5.8],
        ],
        { kind: "detail", order: 1 },
      ),
    ],
    { order: 2, anchor: crystalCenter },
  );

  // Row of 5 SMD passive capacitors/resistors with matched MCU traces & plated return vias
  const passives: IsoGroup[] = [];
  for (let i = 0; i < 5; i++) {
    const px = cx + 32 + i * 6.4;
    const py = cy - 12 + i * 2.2;
    const pCenter: Vec3 = [px, py, boardTopZ + 2.3];
    const pSize: Vec3 = [4.4, 7.6, 4.6];
    const lx = px - cx;
    const ly = py - cy;
    // Copper stub linking each passive to the MCU edge on top and to a clean plated via below
    traces.push(
      ...facePolyline(
        cam,
        topFrame,
        [
          [lx, ly + 3.8],
          [lx, ly + 9.2],
        ],
        { kind: "detail", tag: "trace", order: 1 },
      ),
      ...facePolyline(
        cam,
        topFrame,
        [
          [lx, ly - 3.8],
          [lx, ly - 8.2],
        ],
        { kind: "detail", tag: "trace", order: 1 },
      ),
      ...faceCircle(cam, topFrame, [lx, ly - 9.8], 1.7, {
        kind: "body",
        width: DETAIL_WEIGHT,
        order: 1,
      }),
    );
    passives.push(
      group(
        cam,
        [
          box(cam, { center: pCenter, size: pSize, order: 0 }),
          ...facePolygon(
            cam,
            boxFaceFrame({ center: pCenter, size: pSize }, "+z"),
            [
              [-2.2, 1.6],
              [2.2, 1.6],
              [2.2, 3.8],
              [-2.2, 3.8],
            ],
            { kind: "ink", width: DETAIL_WEIGHT, order: 1 },
          ),
        ],
        { order: 2, anchor: pCenter },
      ),
    );
  }

  // Tactile diagnostic micro-switch cleanly spaced beside the connector lug
  const swCenter: Vec3 = [cx + 46, cy - 35, boardTopZ + 2.8];
  const switchPart = group(
    cam,
    [
      box(cam, { center: swCenter, size: [13, 13, 5.6], chamfer: 1.6, chamferAxis: "z", order: 0 }),
      cylinder(cam, {
        center: [swCenter[0], swCenter[1], boardTopZ + 6.8],
        axis: "z",
        radius: 3.6,
        length: 2.8,
        order: 1,
      }),
    ],
    { order: 2, anchor: swCenter },
  );

  // Heavy 8-way shrouded board-edge connector at the -Y front-left side
  const connX = cx - 8;
  const connZ = boardTopZ + 18;
  const rearBody = { center: [connX, cy - 28, connZ] as Vec3, size: [70, 26, 36] as Vec3 };
  const midBand = { center: [connX, cy - 46, connZ + 0.5] as Vec3, size: [75, 10, 38] as Vec3 };
  const frontShroud = { center: [connX, cy - 64, connZ] as Vec3, size: [70, 26, 36] as Vec3 };
  const latchRail = { center: [connX, cy - 41, connZ + 21.5] as Vec3, size: [28, 34, 7] as Vec3 };
  const latchCatch = { center: [connX, cy - 55, connZ + 26] as Vec3, size: [24, 13, 7.5] as Vec3 };

  const frontFace = boxFaceFrame(frontShroud, "-y");
  const sockets: IsoPath[] = [
    ...facePolyline(
      cam,
      frontFace,
      [
        [-29.5, -14.5],
        [29.5, -14.5],
        [29.5, 14.5],
        [-29.5, 14.5],
      ],
      { closed: true, kind: "detail", order: 3 },
    ),
  ];
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 2; row++) {
      const u = (col - 1.5) * 14;
      const v = (row - 0.5) * 13.5;
      sockets.push(
        ...faceRecess(cam, frontFace, {
          at: [u, v],
          shape: "rect",
          size: [11, 11],
          corner: 2.3,
          cornerStyle: "chamfer",
          depth: 8.5,
          floorKind: "ink",
          wallShade: "auto",
          bevel: 1.2,
          order: 4,
        }),
        ...facePolygon(
          cam,
          frontFace,
          [
            [u - 1.8, v - 1.6],
            [u + 1.8, v - 1.6],
            [u + 1.8, v + 1.6],
            [u - 1.8, v + 1.6],
          ],
          { kind: "body", width: DETAIL_WEIGHT, order: 5 },
        ),
      );
    }
  }

  // PCB hold-down mounting ear on the visible +x side of the connector
  const mountLugCenter: Vec3 = [connX + 41, cy - 48, boardTopZ + 3.2];
  const connector = group(
    cam,
    [
      box(cam, { center: mountLugCenter, size: [14, 24, 6.4], chamfer: 1.8, chamferAxis: "z", order: 0 }),
      cylinder(cam, {
        center: [mountLugCenter[0] + 1, mountLugCenter[1], boardTopZ + 7.6],
        axis: "z",
        radius: 3.8,
        innerRadius: 1.7,
        length: 3.0,
        order: 1,
      }),
      // Rear terminal housing with twin outboard inspection slots and dark-wall side vents
      box(cam, { ...rearBody, chamfer: 5.5, chamferAxis: "y", order: 1 }),
      ...faceRecess(cam, boxFaceFrame(rearBody, "+z"), {
        at: [-22, 1],
        size: [10, 11],
        corner: 1.4,
        depth: 4,
        floorKind: "ink",
        order: 2,
      }),
      ...faceRecess(cam, boxFaceFrame(rearBody, "+z"), {
        at: [22, 1],
        size: [10, 11],
        corner: 1.4,
        depth: 4,
        floorKind: "ink",
        order: 2,
      }),
      ...faceGrooves(cam, boxFaceFrame(rearBody, "+x"), {
        at: [0, 0],
        count: 2,
        length: 14,
        spacing: 9,
        along: "u",
        barWidth: 2.6,
        kind: "body",
        order: 2,
      }),
      // Solid-ink central clamping collar
      box(cam, { ...midBand, chamfer: 6, chamferAxis: "y", shade: "ink", order: 2 }),
      // Front chamfered shroud with side grip bars and 8 contact chambers
      box(cam, { ...frontShroud, chamfer: 5.5, chamferAxis: "y", order: 3 }),
      ...faceGrooves(cam, boxFaceFrame(frontShroud, "+x"), {
        at: [0, 0],
        count: 4,
        length: 14,
        spacing: 4.8,
        along: "u",
        barWidth: 1.6,
        kind: "body",
        order: 4,
      }),
      ...sockets,
      // Top spring-latch assembly
      box(cam, { ...latchRail, chamfer: 1.8, chamferAxis: "z", order: 6 }),
      ...faceGrooves(cam, boxFaceFrame(latchRail, "+z"), {
        at: [0, 5],
        count: 5,
        length: 18,
        spacing: 3.2,
        along: "u",
        order: 7,
      }),
      box(cam, { ...latchCatch, chamfer: 1.6, chamferAxis: "z", order: 8 }),
      ...faceRecess(cam, boxFaceFrame(latchCatch, "+z"), {
        at: [0, 0],
        size: [13, 6.5],
        corner: 1.2,
        depth: 4,
        floorKind: "ink",
        order: 9,
      }),
    ],
    { order: 3, anchor: [connX, cy - 48, connZ] },
  );

  // Subtle side detail on PCB edge
  const edgeLine = facePolyline(
    cam,
    boxFaceFrame({ center, size: [LAYER_FOOTPRINT.width, LAYER_FOOTPRINT.length, pcbThick] }, "-y"),
    [
      [28, 0],
      [58, 0],
    ],
    { kind: "detail", width: OUTLINE_WEIGHT * 0.5, order: 1 },
  );

  return {
    items: [pcb, edgeLine, traces, crystal, subChip, mainChip, ...passives, switchPart, connector],
    markerAnchor: [cx + 16, cy + 28, boardTopZ + 6.8],
  };
}

/**
 * Builds a single isometric hardware layer (`plate`, `pads`, `sensor`, `board`, or `frame`)
 * sharing `LAYER_FOOTPRINT`. Returns an atomic `IsoGroup`, flattened paths, and projected marker.
 */
export function buildLayer(
  cam: IsoCamera,
  kind: LayerKind,
  options: LayerOptions = {},
): LayerPart {
  const id = options.id ?? kind;
  const zOffset = options.zOffset ?? 0;
  const order = options.order ?? 0;
  const [cx, cy] = options.offsetXY ?? [0, 0];

  let built: { items: IsoItem[]; markerAnchor: Vec3 };
  switch (kind) {
    case "plate":
      built = buildCoverPlateItems(cam, cx, cy, zOffset);
      break;
    case "pads":
      built = buildPadsItems(cam, cx, cy, zOffset);
      break;
    case "sensor":
      built = buildSensorItems(cam, cx, cy, zOffset);
      break;
    case "board":
      built = buildBoardItems(cam, cx, cy, zOffset);
      break;
    case "frame":
      built = buildFrameItems(cam, cx, cy, zOffset);
      break;
  }

  const layerGroup = group(cam, built.items, {
    order,
    anchor: [cx, cy, zOffset],
    tag: id,
  });

  return {
    id,
    kind,
    zOffset,
    thickness: LAYER_THICKNESS[kind],
    group: layerGroup,
    paths: layerGroup.paths,
    markerAnchor: built.markerAnchor,
    markerPoint: project(cam, built.markerAnchor),
  };
}

/**
 * Builds a multi-layer exploded assembly ordered bottom-to-top, returning both individual
 * `LayerPart` entries (for independent CSS/Motion transforms) and the composed `IsoPath[]`.
 */
export function buildExplodedLayers(
  cam: IsoCamera,
  options: ExplodedLayersOptions = {},
): ExplodedLayersScene {
  const entries = options.layers ?? DEFAULT_STACK;
  const gap = options.gap ?? 176;
  const progress = Math.max(0, Math.min(1, options.progress ?? 1));
  const mid = (entries.length - 1) / 2;

  const parts: LayerPart[] = entries.map((entry, index) => {
    const stackedStep = (index - mid) * 16;
    const explodedStep = (index - mid) * gap;
    const zOffset = entry.zOffset ?? stackedStep + (explodedStep - stackedStep) * progress;
    return buildLayer(cam, entry.kind, {
      id: entry.id,
      zOffset,
      order: index,
    });
  });

  return {
    parts,
    paths: compose(...parts.map((part) => part.group)),
  };
}
