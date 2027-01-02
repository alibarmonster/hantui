/**
 * Pure isometric geometry, palettes, and trace-routing helpers for `VoxelGardenLayers` (#320).
 * Built on `@/lib/iso-solid` with zero React or DOM state; keeps total polygon count <= 300.
 */

import {
  ISO_PITCH,
  createCamera,
  fmt,
  project,
  solidBox,
  solidVoxel,
  sortSolids,
  tones,
  type IsoCamera,
  type SolidColor,
  type SolidFace,
  type SolidTones,
  type Vec2,
  type Vec3,
} from "@/lib/iso-solid";

/** Built-in isometric slab content kinds for `VoxelGardenLayers`. */
export type VoxelGardenKind = "beds" | "sheets" | "stairs" | "cubes" | "lawn";

/** Visual color palette preset for `VoxelGardenLayers`. */
export type VoxelGardenPalette = "bright" | "soft";

/** Complete color tokens for one palette preset. */
export interface VoxelPaletteColors {
  /** Shared highlight color linking the featured bed (bottom) and featured cube (cubes layer). */
  readonly highlight: string;
  /** Default slab color per built-in kind. */
  readonly slab: Record<VoxelGardenKind, string>;
  /** Lawn light checker tile color. */
  readonly lawnLight: string;
  /** Flower stem green color. */
  readonly stem: string;
  /** Three flower petal colors (cycled across blooms). */
  readonly petals: readonly [string, string, string];
  /** Three flower center colors (matching the three petal colors). */
  readonly centers: readonly [string, string, string];
  /** Low maze cube fill on the cubes layer. */
  readonly cubeLow: string;
  /** Raised accent cube fill on the cubes layer. */
  readonly cubeHigh: string;
  /** Ascending stair step color on the stairs layer. */
  readonly stairStep: string;
  /** Crisp paper sheet fill on the sheets layer. */
  readonly paper: string;
  /** Recessed bed pit tones on the beds layer. */
  readonly bedPit: string;
  /** Thin trace beam color connecting a flower downward through layers. */
  readonly traceStroke: string;
}

/** Palette definitions (original bright and soft colorways). */
export const VOXEL_PALETTES: Record<VoxelGardenPalette, VoxelPaletteColors> = {
  bright: {
    highlight: "#f43f72",
    slab: {
      lawn: "#22a866",
      cubes: "#f59e0b",
      stairs: "#3898f5",
      sheets: "#a855f7",
      beds: "#634132",
    },
    lawnLight: "#86e4ae",
    stem: "#166840",
    petals: ["#f43f72", "#fbbf24", "#f8fafc"],
    centers: ["#fde047", "#7c2d12", "#f59e0b"],
    cubeLow: "#fde68a",
    cubeHigh: "#ea580c",
    stairStep: "#dbeafe",
    paper: "#ffffff",
    bedPit: "#3e261c",
    traceStroke: "#f43f72",
  },
  soft: {
    highlight: "#5c7eb8",
    slab: {
      lawn: "#7a9581",
      cubes: "#d7a87e",
      stairs: "#8fa6c2",
      sheets: "#c4bdb0",
      beds: "#3f5048",
    },
    lawnLight: "#bccdc0",
    stem: "#4a6453",
    petals: ["#6b8bc2", "#e2ad8c", "#f3f1eb"],
    centers: ["#f0cfa0", "#694d3b", "#d99d66"],
    cubeLow: "#f1dcc4",
    cubeHigh: "#b67c54",
    stairStep: "#dde6f1",
    paper: "#f9f8f4",
    bedPit: "#2b3831",
    traceStroke: "#5c7eb8",
  },
};

/** ViewBox dimensions for the centered vertical isometric stack. */
export const VG_VB_W = 420;
export const VG_VB_H = 740;
/** Orthographic scale applied to all 5 slabs. */
export const VG_SCALE = 1.36;
/** World-space square footprint of each slab (`144 x 144`). */
export const VG_SLAB_SIZE = 144;
/** World-space slab thickness. */
export const VG_SLAB_H = 15;
/** Screen-space Y offset per world unit of Z. */
export const VG_Z_TO_Y = Math.cos(ISO_PITCH) * VG_SCALE;
/** Vertical screen spacing between consecutive slab centers (leaves crisp open gaps). */
export const VG_LAYER_STEP_Y = 126;
/** Vertical screen Y of the top slab (index 0) in a 5-layer stack. */
export const VG_TOP_Y = 128;

/** Single voxel flower geometry, split into stem and 5 ordered bloom voxels for cube-by-cube growth. */
export interface BuiltFlower {
  /** Stable flower slot index (0..6). */
  readonly index: number;
  /** Optional trace ID mapped to this flower slot. */
  readonly traceId?: string;
  /** Projected 2D anchor at the base of the stem on the lawn top (local to slab origin `[0, 0]`). */
  readonly basePt: Vec2;
  /** Projected 2D anchor at the center of the bloom head (local to slab origin `[0, 0]`). */
  readonly headPt: Vec2;
  /** World XY center on the lawn slab. */
  readonly worldXY: Vec2;
  /** Stem faces (3 faces). */
  readonly stemFaces: readonly SolidFace[];
  /** Five bloom voxel face groups in deterministic cube-by-cube growth order (center, then 4 petals). */
  readonly bloomVoxels: readonly (readonly SolidFace[])[];
}

/** Single paper stack on the `sheets` layer, with static lower sheets and an animated top sheet. */
export interface BuiltSheetStack {
  readonly index: number;
  readonly baseFaces: readonly SolidFace[];
  readonly topFaces: readonly SolidFace[];
  readonly pivot: Vec2;
}

/** Single cube group on the `cubes` layer, separating static cubes from animated hero/raised cubes. */
export interface BuiltCubeItem {
  readonly key: string;
  readonly isHighlight: boolean;
  readonly isRaised: boolean;
  readonly faces: readonly SolidFace[];
  readonly topPt: Vec2;
}

/** Single stair step group on the `stairs` layer for step-by-step hover lighting. */
export interface BuiltStairStep {
  readonly stepIndex: number;
  readonly faces: readonly SolidFace[];
  readonly topFaceD: string;
  readonly topPt: Vec2;
}

/** Built geometry for one isometric slab (local to its own `[0, 0]` center). */
export interface BuiltSlabLayer {
  /** Built-in kind, or `"custom"` when a ReactNode was passed. */
  readonly kind: VoxelGardenKind | "custom";
  /** Resolved primary color for swatch and accents. */
  readonly swatchColor: string;
  /** Base slab faces (3 faces) and static base content (already depth-sorted back-to-front). */
  readonly baseFaces: readonly SolidFace[];
  /** Optional flowers (present when `kind === "lawn"`). */
  readonly flowers?: readonly BuiltFlower[];
  /** Optional paper stacks (present when `kind === "sheets"`). */
  readonly sheetStacks?: readonly BuiltSheetStack[];
  /** Optional stair steps (present when `kind === "stairs"`). */
  readonly stairSteps?: readonly BuiltStairStep[];
  /** Optional cubes (present when `kind === "cubes"`). */
  readonly cubeItems?: readonly BuiltCubeItem[];
  /** Optional highlighted bed faces (present when `kind === "beds"`). */
  readonly highlightBedFaces?: readonly SolidFace[];
  /** Local anchor point `[x, y]` used when routing a vertical trace line through this layer. */
  readonly traceAnchor: Vec2;
  /** Alternative local anchor points by trace index (`0..2`) so different flowers trace distinct lines. */
  readonly traceAnchors: readonly [Vec2, Vec2, Vec2];
  /** Exact SVG polygon count emitted by this layer. */
  readonly polygonCount: number;
}

/** Creates the shared local isometric camera centered at `[0, 0]`. */
export function createVoxelCamera(): IsoCamera {
  return createCamera({ scale: VG_SCALE, origin: [0, 0] });
}

/** Computes the resting vertical center Y in the SVG viewBox for layer `index` out of `count`. */
export function layerRestY(index: number, count: number): number {
  if (count <= 1) return VG_VB_H * 0.5;
  const step = count <= 5 ? VG_LAYER_STEP_Y : Math.min(VG_LAYER_STEP_Y, 510 / (count - 1));
  const totalH = (count - 1) * step;
  const startY = (VG_VB_H - totalH) * 0.5 + 14;
  return Math.round((startY + index * step) * 100) / 100;
}

/** Projects a 3D world point using the local slab camera. */
function p2(cam: IsoCamera, pt: Vec3): Vec2 {
  const q = project(cam, pt);
  return [q.x, q.y];
}

/** Builds a flat horizontal diamond face at `z` (1 polygon, used for lawn checkers and bed floors). */
function flatTopQuad(
  cam: IsoCamera,
  cx: number,
  cy: number,
  sx: number,
  sy: number,
  z: number,
  fill: string,
  order: number,
): SolidFace {
  const hx = sx / 2;
  const hy = sy / 2;
  const pts: Vec2[] = [
    p2(cam, [cx - hx, cy - hy, z]),
    p2(cam, [cx + hx, cy - hy, z]),
    p2(cam, [cx + hx, cy + hy, z]),
    p2(cam, [cx - hx, cy + hy, z]),
  ];
  const d = `M${fmt(pts[0][0])} ${fmt(pts[0][1])}L${fmt(pts[1][0])} ${fmt(pts[1][1])}L${fmt(pts[2][0])} ${fmt(pts[2][1])}L${fmt(pts[3][0])} ${fmt(pts[3][1])}Z`;
  return {
    points: pts,
    d,
    fill,
    shade: "top",
    depth: cx - cy + z * 0.5,
    order,
    bounds: { min: [cx - hx, cy - hy, z - 0.1], max: [cx + hx, cy + hy, z] },
    faceOrder: 1,
  };
}

/** Builds a single recessed bed pit (floor + two visible inner recessed walls = 3 faces). */
function recessedBedWell(
  cam: IsoCamera,
  cx: number,
  cy: number,
  size: number,
  topZ: number,
  depth: number,
  pitTones: SolidTones,
  wallTones: SolidTones,
): SolidFace[] {
  const h = size / 2;
  const zBot = topZ - depth;
  const mkD = (pts: readonly Vec2[]) =>
    `M${fmt(pts[0][0])} ${fmt(pts[0][1])}L${fmt(pts[1][0])} ${fmt(pts[1][1])}L${fmt(pts[2][0])} ${fmt(pts[2][1])}L${fmt(pts[3][0])} ${fmt(pts[3][1])}Z`;

  // Exact visible bottom of a recessed well of depth `d` in isometric projection:
  // A point (x, y, topZ - d) projects identically to (x + d, y - d, topZ) when view is (+1, -1, +1),
  // so clipping the recessed floor to [cx - h + d, cx + h] x [cy - h, cy + h - d] at z = topZ keeps it exact.
  const dClamped = Math.min(depth, size * 0.42);
  const floorPts: Vec2[] = [
    p2(cam, [cx - h + dClamped, cy - h, topZ]),
    p2(cam, [cx + h, cy - h, topZ]),
    p2(cam, [cx + h, cy + h - dClamped, topZ]),
    p2(cam, [cx - h + dClamped, cy + h - dClamped, topZ]),
  ];
  const backLeftWall: Vec2[] = [
    p2(cam, [cx - h, cy - h, topZ]),
    p2(cam, [cx - h, cy + h, topZ]),
    p2(cam, [cx - h + dClamped, cy + h - dClamped, topZ]),
    p2(cam, [cx - h + dClamped, cy - h, topZ]),
  ];
  const backRightWall: Vec2[] = [
    p2(cam, [cx - h, cy + h, topZ]),
    p2(cam, [cx + h, cy + h, topZ]),
    p2(cam, [cx + h, cy + h - dClamped, topZ]),
    p2(cam, [cx - h + dClamped, cy + h - dClamped, topZ]),
  ];

  const baseDepth = cx - cy;
  const bounds = { min: [cx - h, cy - h, zBot] as Vec3, max: [cx + h, cy + h, topZ] as Vec3 };
  return [
    {
      points: floorPts,
      d: mkD(floorPts),
      fill: pitTones.top,
      shade: "top",
      depth: baseDepth,
      order: 1,
      bounds,
      faceOrder: 0,
    },
    {
      points: backLeftWall,
      d: mkD(backLeftWall),
      fill: wallTones.right,
      shade: "right",
      depth: baseDepth + 0.01,
      order: 1,
      bounds,
      faceOrder: 1,
    },
    {
      points: backRightWall,
      d: mkD(backRightWall),
      fill: wallTones.left,
      shade: "left",
      depth: baseDepth + 0.02,
      order: 1,
      bounds,
      faceOrder: 2,
    },
  ];
}

/** Builds Layer 4 (`beds`): a 4x4 tray of recessed garden beds with one featured bed in the highlight color. */
function buildBedsLayer(cam: IsoCamera, slabHex: string, pal: VoxelPaletteColors): BuiltSlabLayer {
  const slabFaces = solidBox(cam, {
    base: [0, 0, 0],
    size: [VG_SLAB_SIZE, VG_SLAB_SIZE, VG_SLAB_H],
    color: slabHex,
    toneContrast: 1.05,
    order: 0,
  });

  const pitTones = tones(pal.bedPit, { contrast: 0.9 });
  const wallTones = tones(slabHex, { contrast: 1.15 });
  const margin = 13;
  const usable = VG_SLAB_SIZE - margin * 2;
  const pitch = usable / 4;
  const wellSize = pitch - 6.5;

  const wellFaces: SolidFace[] = [];
  let highlightBedFaces: SolidFace[] = [];
  let anchor0: Vec2 = [0, 0];
  let anchor1: Vec2 = [0, 0];
  let anchor2: Vec2 = [0, 0];

  // Featured highlight bed sits in the front-right quadrant (gx = 3, gy = 1), balancing the front-left hero cube.
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      const cx = -usable / 2 + (gx + 0.5) * pitch;
      const cy = -usable / 2 + (gy + 0.5) * pitch;
      if (gx === 3 && gy === 1) {
        highlightBedFaces = solidBox(cam, {
          base: [cx, cy, VG_SLAB_H - 1.5],
          size: [wellSize + 1.2, wellSize + 1.2, 6],
          color: pal.highlight,
          toneContrast: 1.04,
          order: 2,
        });
        anchor0 = p2(cam, [cx, cy, VG_SLAB_H + 4.5]);
      } else {
        wellFaces.push(...recessedBedWell(cam, cx, cy, wellSize, VG_SLAB_H, 5.5, pitTones, wallTones));
        if (gx === 1 && gy === 1) anchor1 = p2(cam, [cx, cy, VG_SLAB_H]);
        if (gx === 2 && gy === 2) anchor2 = p2(cam, [cx, cy, VG_SLAB_H]);
      }
    }
  }

  const baseFaces = sortSolids([...slabFaces, ...wellFaces], cam);
  return {
    kind: "beds",
    swatchColor: slabHex,
    baseFaces,
    highlightBedFaces,
    traceAnchor: anchor0,
    traceAnchors: [anchor0, anchor1, anchor2],
    polygonCount: baseFaces.length + highlightBedFaces.length,
  };
}

/** Builds Layer 3 (`sheets`): a 2x2 grid of crisp stacked paper sheets on a tinted slab. */
function buildSheetsLayer(cam: IsoCamera, slabHex: string, pal: VoxelPaletteColors): BuiltSlabLayer {
  const slabFaces = solidBox(cam, {
    base: [0, 0, 0],
    size: [VG_SLAB_SIZE, VG_SLAB_SIZE, VG_SLAB_H],
    color: slabHex,
    toneContrast: 1.02,
    order: 0,
  });

  const paperTones: SolidTones = {
    top: pal.paper,
    left: tones(pal.paper, { contrast: 1.1 }).left,
    right: tones(pal.paper, { contrast: 1.25 }).right,
  };
  const edgeTint = tones(slabHex, { contrast: 0.75 }).left;

  // Four 2x2 stacks ordered back-to-front in world space: (-x, +y), (+x, +y), (-x, -y), (+x, -y)
  const positions: readonly { cx: number; cy: number; count: number }[] = [
    { cx: -32, cy: 32, count: 2 },
    { cx: 32, cy: 32, count: 3 },
    { cx: -32, cy: -32, count: 3 },
    { cx: 32, cy: -32, count: 3 },
  ];

  const sheetStacks: BuiltSheetStack[] = [];
  let polyCount = slabFaces.length;

  for (let i = 0; i < positions.length; i++) {
    const pos = positions[i];
    const lower: SolidFace[] = [];
    let top: SolidFace[] = [];
    const sheetW = 54;
    const sheetH = 3.8;

    for (let s = 0; s < pos.count; s++) {
      // Crisp offset per page so stacked sheets read cleanly from every angle
      const ox = pos.cx + (s === 1 ? -1.8 : s === 2 ? 1.1 : 0);
      const oy = pos.cy + (s === 1 ? 1.5 : s === 2 ? -1.0 : 0);
      const z = VG_SLAB_H + s * (sheetH + 0.8);
      const faces = solidBox(cam, {
        base: [ox, oy, z],
        size: [sheetW, sheetW, sheetH],
        color: paperTones,
        edge: { color: edgeTint, width: 0.6 },
        order: 1 + s,
      });
      if (s === pos.count - 1) {
        top = faces;
      } else {
        lower.push(...faces);
      }
      polyCount += faces.length;
    }

    sheetStacks.push({
      index: i,
      baseFaces: sortSolids(lower, cam),
      topFaces: top,
      pivot: p2(cam, [pos.cx, pos.cy, VG_SLAB_H + pos.count * 4.6]),
    });
  }

  const anchor0 = p2(cam, [32, -32, VG_SLAB_H + 12]);
  const anchor1 = p2(cam, [-32, -32, VG_SLAB_H + 12]);
  const anchor2 = p2(cam, [32, 32, VG_SLAB_H + 12]);

  return {
    kind: "sheets",
    swatchColor: slabHex,
    baseFaces: slabFaces,
    sheetStacks,
    traceAnchor: anchor0,
    traceAnchors: [anchor0, anchor1, anchor2],
    polygonCount: polyCount,
  };
}

/** Builds Layer 2 (`stairs`): architectural ascending solid steps on a crisp slab. */
function buildStairsLayer(cam: IsoCamera, slabHex: string, pal: VoxelPaletteColors): BuiltSlabLayer {
  const slabFaces = solidBox(cam, {
    base: [0, 0, 0],
    size: [VG_SLAB_SIZE, VG_SLAB_SIZE, VG_SLAB_H],
    color: slabHex,
    toneContrast: 1.02,
    order: 0,
  });

  // Six crisp non-overlapping terraced step blocks climbing from front-right (+x) toward back-left (-x),
  // with a clean parallel front terrace and generous headroom below the upper slab.
  const stepSpecs: readonly { bx: number; by: number; sx: number; sy: number; sz: number }[] = [
    { bx: -42, by: 8, sx: 20, sy: 90, sz: 38 },
    { bx: -21, by: 8, sx: 20, sy: 90, sz: 31 },
    { bx: 0, by: 8, sx: 20, sy: 90, sz: 24 },
    { bx: 21, by: 8, sx: 20, sy: 90, sz: 17 },
    { bx: 42, by: 8, sx: 18, sy: 90, sz: 10 },
    { bx: 6, by: -48, sx: 78, sy: 14, sz: 9 },
  ];

  // Order back-to-front along +x (closer) and -y (closer)
  const sortedSpecs = [...stepSpecs].sort((a, b) => a.bx - a.by - (b.bx - b.by));

  const baseStepTones = tones(pal.stairStep, { contrast: 1.08 });
  const slabTones = tones(slabHex, { contrast: 0.92 });
  // Blend step side shading slightly with the slab's hue so the stairs feel carved from the same sky block
  const stepColor: SolidColor = {
    top: baseStepTones.top,
    left: tones(pal.stairStep, { contrast: 1.18 }).left,
    right: slabTones.left,
  };

  const stairSteps: BuiltStairStep[] = sortedSpecs.map((spec, idx) => {
    const faces = solidBox(cam, {
      base: [spec.bx, spec.by, VG_SLAB_H],
      size: [spec.sx, spec.sy, spec.sz],
      color: stepColor,
      order: 1,
    });
    const topFace = faces.find((f) => f.shade === "top");
    return {
      stepIndex: idx,
      faces,
      topFaceD: topFace?.d ?? "",
      topPt: p2(cam, [spec.bx, spec.by, VG_SLAB_H + spec.sz]),
    };
  });

  const polyCount = slabFaces.length + stairSteps.reduce((sum, s) => sum + s.faces.length, 0);
  const anchor0 = stairSteps[3]?.topPt ?? [0, 0];
  const anchor1 = stairSteps[1]?.topPt ?? [0, 0];
  const anchor2 = stairSteps[2]?.topPt ?? [0, 0];

  return {
    kind: "stairs",
    swatchColor: slabHex,
    baseFaces: slabFaces,
    stairSteps,
    traceAnchor: anchor0,
    traceAnchors: [anchor0, anchor1, anchor2],
    polygonCount: polyCount,
  };
}

/** Builds Layer 1 (`cubes`): a 5x5 mosaic field of voxel cubes with raised blocks and 1 highlight cube. */
function buildCubesLayer(cam: IsoCamera, slabHex: string, pal: VoxelPaletteColors): BuiltSlabLayer {
  const slabFaces = solidBox(cam, {
    base: [0, 0, 0],
    size: [VG_SLAB_SIZE, VG_SLAB_SIZE, VG_SLAB_H],
    color: slabHex,
    toneContrast: 1.04,
    order: 0,
  });

  // 15 curated voxel cubes across a 5x5 grid (leaving open alleys so the warm slab shines through)
  // Coordinates gx, gy in 0..4: (-x, -y) is screen-left; (+x, -y) is screen-bottom; (-x, +y) is screen-top.
  const layout: readonly { gx: number; gy: number; h: number; role: "low" | "high" | "highlight" }[] = [
    // Separated raised terracotta cubes along the left-back ridge (each reads as a distinct block)
    { gx: 0, gy: 1, h: 21, role: "high" },
    { gx: 0, gy: 3, h: 19, role: "high" },
    { gx: 2, gy: 3, h: 18, role: "high" },
    // Mid-field stepped mosaic with breathing alleys
    { gx: 0, gy: 2, h: 9, role: "low" },
    { gx: 1, gy: 2, h: 10, role: "low" },
    { gx: 1, gy: 3, h: 9, role: "low" },
    { gx: 3, gy: 3, h: 10, role: "low" },
    { gx: 3, gy: 4, h: 9, role: "low" },
    { gx: 1, gy: 0, h: 9, role: "low" },
    { gx: 2, gy: 2, h: 10, role: "low" },
    { gx: 3, gy: 2, h: 9, role: "low" },
    { gx: 4, gy: 2, h: 10, role: "low" },
    // Front edge
    { gx: 3, gy: 0, h: 10, role: "low" },
    { gx: 4, gy: 1, h: 9, role: "low" },
    // Featured highlight cube matching the featured bed below (prominent front-left/center)
    { gx: 2, gy: 0, h: 22, role: "highlight" },
  ];

  // Exact back-to-front order for axis-aligned grid cells viewed from (+x, -y, +z):
  // back is small gx and large gy -> sort ascending by (gx - gy), then gx ascending, gy descending
  const sorted = [...layout].sort((a, b) => a.gx - a.gy - (b.gx - b.gy) || a.gx - b.gx || b.gy - a.gy);

  const unit = 24;
  const origin: Vec3 = [-(unit * 5) / 2, -(unit * 5) / 2, VG_SLAB_H];
  const cubeItems: BuiltCubeItem[] = [];
  let polyCount = slabFaces.length;

  let anchor0: Vec2 = [0, 0];
  let anchor1: Vec2 = [0, 0];
  let anchor2: Vec2 = [0, 0];

  for (const cell of sorted) {
    const colorHex =
      cell.role === "highlight" ? pal.highlight : cell.role === "high" ? pal.cubeHigh : pal.cubeLow;
    const faces = solidVoxel(cam, {
      at: [cell.gx, cell.gy, 0],
      span: [1, 1, cell.h / unit],
      unit,
      gap: 2.2,
      origin,
      color: colorHex,
      toneContrast: cell.role === "low" ? 0.85 : 1.05,
      order: 1,
    });
    const wx = origin[0] + (cell.gx + 0.5) * unit;
    const wy = origin[1] + (cell.gy + 0.5) * unit;
    const topPt = p2(cam, [wx, wy, VG_SLAB_H + cell.h]);

    if (cell.role === "highlight") anchor0 = topPt;
    if (cell.gx === 0 && cell.gy === 1) anchor1 = topPt;
    if (cell.gx === 2 && cell.gy === 2) anchor2 = topPt;

    cubeItems.push({
      key: `c-${cell.gx}-${cell.gy}`,
      isHighlight: cell.role === "highlight",
      isRaised: cell.role === "high",
      faces,
      topPt,
    });
    polyCount += faces.length;
  }

  return {
    kind: "cubes",
    swatchColor: slabHex,
    baseFaces: slabFaces,
    cubeItems,
    traceAnchor: anchor0,
    traceAnchors: [anchor0, anchor1, anchor2],
    polygonCount: polyCount,
  };
}

/** Builds Layer 0 (`lawn`): checkered isometric lawn with 7 voxel flowers on crisp stems. */
function buildLawnLayer(
  cam: IsoCamera,
  slabHex: string,
  pal: VoxelPaletteColors,
  traceIds: readonly string[],
): BuiltSlabLayer {
  const slabFaces = solidBox(cam, {
    base: [0, 0, 0],
    size: [VG_SLAB_SIZE, VG_SLAB_SIZE, VG_SLAB_H],
    color: slabHex,
    toneContrast: 1.05,
    order: 0,
  });

  // 5x5 checkered lawn: draw only the 12 alternating light squares (base slab top forms the 13 darker squares!)
  const tile = VG_SLAB_SIZE / 5;
  const checkerFaces: SolidFace[] = [];
  for (let gx = 0; gx < 5; gx++) {
    for (let gy = 0; gy < 5; gy++) {
      if ((gx + gy) % 2 === 1) {
        const cx = -VG_SLAB_SIZE / 2 + (gx + 0.5) * tile;
        const cy = -VG_SLAB_SIZE / 2 + (gy + 0.5) * tile;
        checkerFaces.push(flatTopQuad(cam, cx, cy, tile + 0.35, tile + 0.35, VG_SLAB_H, pal.lawnLight, 1));
      }
    }
  }

  // 7 crisp voxel flowers distributed across the 5x5 lawn in balanced diamond rhythm
  const flowerSpecs: readonly { gx: number; gy: number; colorIdx: 0 | 1 | 2; stemH: number; traceSlot?: number }[] = [
    { gx: 0, gy: 4, colorIdx: 0, stemH: 25 },
    { gx: 0, gy: 2, colorIdx: 2, stemH: 26, traceSlot: 1 },
    { gx: 2, gy: 4, colorIdx: 1, stemH: 24 },
    { gx: 0, gy: 0, colorIdx: 1, stemH: 22 },
    { gx: 2, gy: 2, colorIdx: 0, stemH: 28, traceSlot: 0 },
    { gx: 4, gy: 3, colorIdx: 0, stemH: 23, traceSlot: 2 },
    { gx: 2, gy: 0, colorIdx: 2, stemH: 24 },
  ];

  // Sort flowers back-to-front by (gx - gy) so nearer flowers always paint over farther ones
  const sortedSpecs = [...flowerSpecs].sort((a, b) => a.gx - a.gy - (b.gx - b.gy) || a.gx - b.gx || b.gy - a.gy);

  const flowers: BuiltFlower[] = [];
  let polyCount = slabFaces.length + checkerFaces.length;

  for (let i = 0; i < sortedSpecs.length; i++) {
    const spec = sortedSpecs[i];
    const wx = -VG_SLAB_SIZE / 2 + (spec.gx + 0.5) * tile;
    const wy = -VG_SLAB_SIZE / 2 + (spec.gy + 0.5) * tile;
    const stemW = 4.6;
    const petalS = 7.4;
    const petalH = 6.2;
    const headZ = VG_SLAB_H + spec.stemH;

    const stemFaces = solidBox(cam, {
      base: [wx, wy, VG_SLAB_H],
      size: [stemW, stemW, spec.stemH],
      color: pal.stem,
      toneContrast: 1.05,
      order: 2,
    });

    const petalColor = pal.petals[spec.colorIdx];
    const centerColor = pal.centers[spec.colorIdx];

    // Five bloom voxels in isometric back-to-front order:
    // back-left (-x), back-right (+y), center (0, 0), front-left (-y), front-right (+x)
    const offsets: readonly { dx: number; dy: number; dz: number; color: string }[] = [
      { dx: -petalS, dy: 0, dz: 0, color: petalColor },
      { dx: 0, dy: petalS, dz: 0, color: petalColor },
      { dx: 0, dy: 0, dz: 0.6, color: centerColor },
      { dx: 0, dy: -petalS, dz: 0, color: petalColor },
      { dx: petalS, dy: 0, dz: 0, color: petalColor },
    ];

    const bloomVoxels = offsets.map((o) =>
      solidBox(cam, {
        base: [wx + o.dx, wy + o.dy, headZ + o.dz],
        size: [petalS - 0.3, petalS - 0.3, petalH],
        color: o.color,
        toneContrast: 0.96,
        order: 3,
      }),
    );

    polyCount += stemFaces.length + bloomVoxels.reduce((sum, v) => sum + v.length, 0);

    flowers.push({
      index: i,
      traceId: spec.traceSlot !== undefined ? traceIds[spec.traceSlot] : undefined,
      basePt: p2(cam, [wx, wy, VG_SLAB_H]),
      headPt: p2(cam, [wx, wy, headZ + petalH * 0.5]),
      worldXY: [wx, wy],
      stemFaces,
      bloomVoxels,
    });
  }

  const f0 = flowers.find((f) => f.traceId === traceIds[0]) ?? flowers[4] ?? flowers[0];
  const f1 = flowers.find((f) => f.traceId === traceIds[1]) ?? flowers[1] ?? flowers[0];
  const f2 = flowers.find((f) => f.traceId === traceIds[2]) ?? flowers[5] ?? flowers[0];

  const baseFaces = [...slabFaces, ...checkerFaces];
  return {
    kind: "lawn",
    swatchColor: slabHex,
    baseFaces,
    flowers,
    traceAnchor: f0?.basePt ?? [0, 0],
    traceAnchors: [f0?.basePt ?? [0, 0], f1?.basePt ?? [0, 0], f2?.basePt ?? [0, 0]],
    polygonCount: polyCount,
  };
}

/** Builds a fallback neutral slab for custom ReactNode layers. */
function buildCustomSlab(cam: IsoCamera, slabHex: string): BuiltSlabLayer {
  const slabFaces = solidBox(cam, {
    base: [0, 0, 0],
    size: [VG_SLAB_SIZE, VG_SLAB_SIZE, VG_SLAB_H],
    color: slabHex,
    toneContrast: 1.0,
    order: 0,
  });
  const centerTop = p2(cam, [0, 0, VG_SLAB_H]);
  return {
    kind: "custom",
    swatchColor: slabHex,
    baseFaces: slabFaces,
    traceAnchor: centerTop,
    traceAnchors: [centerTop, centerTop, centerTop],
    polygonCount: slabFaces.length,
  };
}

/** Builds a single slab layer for any built-in `VoxelGardenKind` or custom node. */
export function buildVoxelLayer(
  cam: IsoCamera,
  kind: VoxelGardenKind | "custom",
  palette: VoxelGardenPalette,
  colorOverride?: string,
  traceIds: readonly string[] = [],
): BuiltSlabLayer {
  const pal = VOXEL_PALETTES[palette];
  const resolvedColor =
    colorOverride ?? (kind === "custom" ? pal.slab.stairs : pal.slab[kind]);

  switch (kind) {
    case "beds":
      return buildBedsLayer(cam, resolvedColor, pal);
    case "sheets":
      return buildSheetsLayer(cam, resolvedColor, pal);
    case "stairs":
      return buildStairsLayer(cam, resolvedColor, pal);
    case "cubes":
      return buildCubesLayer(cam, resolvedColor, pal);
    case "lawn":
      return buildLawnLayer(cam, resolvedColor, pal, traceIds);
    default:
      return buildCustomSlab(cam, resolvedColor);
  }
}

/** Computes a smooth stepped SVG path connecting trace anchor nodes across the vertical gaps. */
export function buildTracePolyline(points: readonly Vec2[]): {
  readonly d: string;
  readonly totalLength: number;
} {
  if (points.length < 2) return { d: "", totalLength: 0 };
  const pts: Vec2[] = [];
  for (let i = 0; i < points.length; i++) {
    const cur = points[i];
    if (i === 0) {
      pts.push(cur);
    } else {
      const prev = points[i - 1];
      const midY = (prev[1] + cur[1]) * 0.5;
      // Clean vertical drop, crisp horizontal jog in the gap, vertical entry into next layer
      if (Math.abs(cur[0] - prev[0]) > 2) {
        pts.push([prev[0], midY]);
        pts.push([cur[0], midY]);
      }
      pts.push(cur);
    }
  }
  let totalLength = 0;
  let d = `M${fmt(pts[0][0])} ${fmt(pts[0][1])}`;
  for (let i = 1; i < pts.length; i++) {
    totalLength += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    d += `L${fmt(pts[i][0])} ${fmt(pts[i][1])}`;
  }
  return { d, totalLength };
}
