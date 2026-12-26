/**
 * Pure isometric line-art drawing for `#274 Cable Spool Scroll`.
 *
 * Builds a six-window industrial cable reel with a rotating hub, 24 individually toggleable cable
 * windings (`winding-0` .. `winding-23`), a grooved inner core barrel visible as coils unwind,
 * radial spoke ribs and rivets that rotate with `hubAngle`, and a separate loose cable end with a
 * stepped industrial plug.
 */

import {
  DETAIL_WEIGHT,
  OUTLINE_WEIGHT,
  compose,
  cylinder,
  disc,
  faceCircle,
  facePolyline,
  group,
  pin,
  polyPath,
  project,
  tube,
  windingRows,
  type FaceFrame,
  type IsoCamera,
  type IsoGroup,
  type IsoPath,
  type ProjectedPoint,
  type Vec2,
  type Vec3,
} from "@/lib/iso-line";

/** Total number of discrete cable winding rows on the spool drum. */
export const SPOOL_WINDING_COUNT = 24;

/** A named sub-assembly of the cable spool. */
export interface SpoolPart {
  /** Stable identifier for independent SVG grouping and motion. */
  readonly id: string;
  /** Atomic painter-sorted `IsoGroup` for this sub-assembly. */
  readonly group: IsoGroup;
  /** Flattened SVG paths belonging to this sub-assembly. */
  readonly paths: readonly IsoPath[];
}

/** One individually addressable cable winding turn (`winding-0` .. `winding-23`). */
export interface SpoolWindingPart extends SpoolPart {
  /** Zero-based winding index (`0` = back flange side, `23` = front flange side). */
  readonly index: number;
  /** Whether this winding is currently wound on the spool for the given `visibleWindings`. */
  readonly active: boolean;
  /** Center position of this coil along the spool Y axis. */
  readonly y: number;
}

/** Parameters controlling spool rotation, remaining windings, and loose cable routing. */
export interface SpoolOptions {
  /** Rotation angle of the spool flanges, windows, spokes, rivets, and hub in radians (defaults to `0`). */
  readonly hubAngle?: number;
  /** Number of remaining active windings from `0` to `24` (defaults to `24`). */
  readonly visibleWindings?: number;
  /** Which end of the drum unwinds first (defaults to `"front"`). */
  readonly unwindFrom?: "front" | "back";
  /** Whether to include the default loose cable loop and plug in `scene.paths` (defaults to `true`). */
  readonly includeLooseCable?: boolean;
  /** Optional custom 3D spine points for the loose cable starting near `cableExitAnchor`. */
  readonly cablePoints?: readonly Vec3[];
  /** Optional outward unit direction for the plug at the end of the loose cable. */
  readonly plugDirection?: Vec3;
}

/** Complete cable spool assembly exposing every movable/toggleable part and composed paths. */
export interface SpoolScene {
  /** Rear stepped flange disc (`spool-back-flange`). */
  readonly backFlange: SpoolPart;
  /** Grooved inner core barrel exposed as windings pay out (`spool-core`). */
  readonly core: SpoolPart;
  /** All 24 individual windings (`winding-0` .. `winding-23`) in back-to-front order. */
  readonly windings: readonly SpoolWindingPart[];
  /** Concentric dark-and-bright wound coil end-face visible through the six front windows. */
  readonly windingFace: SpoolPart;
  /** Front six-window flange with radial spoke ribs and fastener rivets (`spool-front-flange`). */
  readonly frontFlange: SpoolPart;
  /** Multi-tiered stepped central hub with rotating keyway and index bolts (`spool-hub`). */
  readonly hub: SpoolPart;
  /** Loose cable segment peeling off the active winding stack (`spool-loose-cable`). */
  readonly looseCable: SpoolPart;
  /** Stepped industrial plug with ribbed strain relief at the free cable end (`spool-plug`). */
  readonly plug: SpoolPart;
  /** 3D tangent anchor where the loose cable peels away from the active coil pack. */
  readonly cableExitAnchor: Vec3;
  /** Projected 2D tangent point where `#274` can join its scroll-driven page cable. */
  readonly cableExitPoint: ProjectedPoint;
  /** Complete painter-sorted SVG paths for rendering the current spool state. */
  readonly paths: readonly IsoPath[];
}

const TAU = Math.PI * 2;
const FLANGE_R = 88;
const FLANGE_Y = 46;
const FLANGE_THICK = 10;
const COIL_R = 71;
const COIL_LEN = 80;
const WIRE_R = 1.75;
const CORE_R = 32;
const BASE_WINDOW_ROT = 0.26;

/** Builds a thin annular body ring (`fillRule: "evenodd"`) on a FaceFrame so bright coil bands show inside dark windows. */
function annularRingPath(
  cam: IsoCamera,
  frame: FaceFrame,
  rOuter: number,
  rInner: number,
  depth: number,
  order: number,
  tag: string,
): IsoPath {
  const segs = 36;
  const ringPts = (r: number, reverse = false): Vec2[] => {
    const out: Vec2[] = [];
    for (let i = 0; i < segs; i++) {
      const a = ((reverse ? segs - i : i) / segs) * TAU;
      const p3 = project(cam, [
        frame.origin[0] + (frame.u[0] * Math.cos(a) + frame.v[0] * Math.sin(a)) * r,
        frame.origin[1] + (frame.u[1] * Math.cos(a) + frame.v[1] * Math.sin(a)) * r,
        frame.origin[2] + (frame.u[2] * Math.cos(a) + frame.v[2] * Math.sin(a)) * r,
      ]);
      out.push([p3.x, p3.y]);
    }
    return out;
  };
  return {
    d: `${polyPath(ringPts(rOuter, false), true)}${polyPath(ringPts(rInner, true), true)}`,
    kind: "body",
    depth,
    order,
    width: 0,
    fillRule: "evenodd",
    tag,
  };
}

/**
 * Builds the isometric six-window cable spool (`#274 Cable Spool Scroll`) with 24 individually
 * toggleable windings, a rotating hub/flange driven by `hubAngle`, and a loose cable end with plug.
 */
export function buildSpool(cam: IsoCamera, options: SpoolOptions = {}): SpoolScene {
  const hubAngle = options.hubAngle ?? 0;
  const visibleWindings = Math.max(
    0,
    Math.min(SPOOL_WINDING_COUNT, Math.round(options.visibleWindings ?? SPOOL_WINDING_COUNT)),
  );
  const unwindFrom = options.unwindFrom ?? "front";
  const includeLooseCable = options.includeLooseCable ?? true;
  const winRot = BASE_WINDOW_ROT + hubAngle;

  // 1. Back stepped flange
  const backFlangeGroup = group(
    cam,
    [
      disc(cam, {
        center: [0, FLANGE_Y, 0],
        axis: "y",
        radius: FLANGE_R,
        thickness: FLANGE_THICK,
        grooves: [83, 77],
        order: 0,
      }),
      disc(cam, {
        center: [0, FLANGE_Y - 6.5, 0],
        axis: "y",
        radius: 75,
        thickness: 3.5,
        order: 1,
      }),
    ],
    { order: 0, anchor: [0, FLANGE_Y, 0], tag: "spool-back-flange" },
  );

  // 2. Grooved inner core barrel (back segment behind windings; exposed front segment added below)
  const buildCoreSegment = (yStart: number, yEnd: number, order: number): IsoPath[] => {
    const segLen = Math.abs(yEnd - yStart);
    if (segLen < 1) return [];
    const midY = (yStart + yEnd) / 2;
    const out: IsoPath[] = [
      ...cylinder(cam, {
        center: [0, midY, 0],
        axis: "y",
        radius: CORE_R,
        length: segLen,
        order: 0,
        tag: "spool-core",
      }),
    ];
    for (let i = 0; i < 6; i++) {
      const a = winRot + (i / 6) * TAU;
      const nx = Math.sin(a);
      const nz = Math.cos(a);
      if (nx * cam.view[0] + nz * cam.view[2] > 0.08) {
        const pBack = project(cam, [nx * CORE_R, Math.max(yStart, yEnd), nz * CORE_R]);
        const pFront = project(cam, [nx * CORE_R, Math.min(yStart, yEnd), nz * CORE_R]);
        out.push({
          d: polyPath(
            [
              [pBack.x, pBack.y],
              [pFront.x, pFront.y],
            ],
            false,
          ),
          kind: "detail",
          depth: (pBack.depth + pFront.depth) / 2 + 0.01,
          order: 1,
          width: DETAIL_WEIGHT,
          tag: "spool-core",
        });
      }
    }
    return out.map((p) => ({ ...p, order: (p.order ?? 0) + order }));
  };

  const fullCorePaths = buildCoreSegment(COIL_LEN / 2 + 2, -COIL_LEN / 2 - 2, 0);
  const coreGroup = group(cam, [fullCorePaths], {
    order: 1,
    anchor: [0, 0, 0],
    tag: "spool-core",
  });

  // 3. Twenty-four individually addressable cable windings (back-to-front)
  const rawCoils = windingRows(cam, {
    center: [0, 0, 0],
    axis: "y",
    radius: COIL_R,
    wireRadius: WIRE_R,
    length: COIL_LEN,
    count: SPOOL_WINDING_COUNT,
    visibleCount: SPOOL_WINDING_COUNT,
    radialLayers: 1,
    shadowBand: false,
    order: 2,
  });

  const pitch = (COIL_LEN - WIRE_R * 2) / (SPOOL_WINDING_COUNT - 1);
  const startY = COIL_LEN / 2 - WIRE_R; // back (+Y) to front (-Y)
  const firstActive = unwindFrom === "back" ? SPOOL_WINDING_COUNT - visibleWindings : 0;
  const lastActive = unwindFrom === "back" ? SPOOL_WINDING_COUNT - 1 : visibleWindings - 1;

  const windings: SpoolWindingPart[] = rawCoils.map((coilPath, index) => {
    const y = startY - index * pitch;
    const active = visibleWindings > 0 && index >= firstActive && index <= lastActive;
    const id = `winding-${index}`;
    const taggedPath: IsoPath = {
      ...coilPath,
      width: index === firstActive ? OUTLINE_WEIGHT : DETAIL_WEIGHT,
      tag: id,
    };
    const wGroup = group(cam, [taggedPath], {
      order: 2,
      anchor: [0, y, 0],
      tag: id,
    });
    return {
      id,
      index,
      active,
      y,
      group: wGroup,
      paths: wGroup.paths,
    };
  });

  // 4. Wound coil end-face at the frontmost active coil:
  //    - When coils reach the front flange (>= 20 active): shadowed ink cavity with crisp bright
  //      concentric wire arcs visible through the six transparent front flange windows.
  //    - When partially unwound (< 20 active): lit body coil cross-section with concentric wire
  //      grooves, plus the exposed front section of the grooved inner core protruding forward.
  const frontCoilY = visibleWindings > 0 ? windings[lastActive].y - WIRE_R : COIL_LEN / 2;
  const nearFrontFlange = visibleWindings > 0 && lastActive >= SPOOL_WINDING_COUNT - 4;
  const windingFacePaths: IsoPath[] = [];
  if (visibleWindings > 0) {
    if (nearFrontFlange) {
      const wfFrame: FaceFrame = {
        origin: [0, frontCoilY, 0],
        u: [0, 0, 1],
        v: [-1, 0, 0],
        normal: [0, -1, 0],
        size: [COIL_R * 2, COIL_R * 2],
      };
      const wfDepth = project(cam, wfFrame.origin).depth;
      windingFacePaths.push(
        ...cylinder(cam, {
          center: [0, frontCoilY + 1, 0],
          axis: "y",
          radius: COIL_R - 1.5,
          innerRadius: CORE_R - 2,
          length: 2,
          capShade: "ink",
          sideShade: "ink",
          order: 0,
          tag: "spool-winding-face",
        }),
      );
      for (const r of [41, 46, 51, 56, 61, 66]) {
        windingFacePaths.push(
          annularRingPath(cam, wfFrame, r + 1.15, r - 1.15, wfDepth + 0.02, 1, "spool-winding-face"),
        );
      }
    } else {
      // Exposed coil-stack cross-section in sunlit open drum space
      windingFacePaths.push(
        ...cylinder(cam, {
          center: [0, frontCoilY + 0.8, 0],
          axis: "y",
          radius: COIL_R - 1.2,
          innerRadius: CORE_R,
          length: 1.6,
          grooves: [66, 61, 56, 51, 46, 41, 36],
          capShade: "body",
          sideShade: "auto",
          order: 0,
          tag: "spool-winding-face",
        }),
      );
      // Exposed front portion of the inner core barrel emerging cleanly in front of the coils
      windingFacePaths.push(...buildCoreSegment(frontCoilY, -FLANGE_Y + FLANGE_THICK / 2, 2));
    }
  }
  const windingFaceGroup = group(cam, [windingFacePaths], {
    order: 3,
    anchor: [0, frontCoilY, 0],
    tag: "spool-winding-face",
  });

  // 5. Front six-window flange with rotating spoke ribs, rim grooves, and countersunk rivets
  const frontFaceY = -FLANGE_Y - FLANGE_THICK / 2;
  // Matches cylinder() cap frame for axis="y" when viewing -y cap: u=[0,0,1], v=[-1,0,0]
  const flangeFrontFrame: FaceFrame = {
    origin: [0, frontFaceY, 0],
    u: [0, 0, 1],
    v: [-1, 0, 0],
    normal: [0, -1, 0],
    size: [FLANGE_R * 2, FLANGE_R * 2],
  };

  const capHoles = Array.from({ length: 6 }, (_, i) => ({
    radius: 56,
    angle: winRot + ((i + 0.5) / 6) * TAU,
    holeRadius: 2.3,
    padRadius: 5.2,
  }));

  const frontDisc = disc(cam, {
    center: [0, -FLANGE_Y, 0],
    axis: "y",
    radius: FLANGE_R,
    innerRadius: 29,
    thickness: FLANGE_THICK,
    grooves: [83.5, 78, 73.5, 34],
    windows: {
      count: 6,
      innerRadius: 39,
      outerRadius: 68,
      spanAngle: 0.65,
      cornerRadius: 7,
      rotation: winRot,
      through: true,
      depth: FLANGE_THICK + 1,
      bevel: 3.0,
    },
    capHoles,
    order: 0,
  });

  // Radial twin-rib structural spokes between the six windows (rotating with hubAngle)
  const spokeDetails: IsoPath[] = [];
  for (let i = 0; i < 6; i++) {
    const a = winRot + ((i + 0.5) / 6) * TAU;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const px = -sa;
    const py = ca;
    const ribOff = 2.0;
    for (const side of [-1, 1] as const) {
      const ox = px * ribOff * side;
      const oy = py * ribOff * side;
      spokeDetails.push(
        ...facePolyline(
          cam,
          flangeFrontFrame,
          [
            [ca * 35.0 + ox, sa * 35.0 + oy],
            [ca * 49.5 + ox, sa * 49.5 + oy],
          ],
          { kind: "detail", order: 1 },
        ),
        ...facePolyline(
          cam,
          flangeFrontFrame,
          [
            [ca * 62.5 + ox, sa * 62.5 + oy],
            [ca * 73.2 + ox, sa * 73.2 + oy],
          ],
          { kind: "detail", order: 1 },
        ),
      );
    }
    // Rim alignment index ticks rotating around the outer bevel ring
    spokeDetails.push(
      ...facePolyline(
        cam,
        flangeFrontFrame,
        [
          [ca * 78.2, sa * 78.2],
          [ca * 83.2, sa * 83.2],
        ],
        { kind: "detail", order: 1 },
      ),
    );
  }

  const frontFlangeGroup = group(cam, [frontDisc, spokeDetails], {
    order: 4,
    anchor: [0, -FLANGE_Y, 0],
    tag: "spool-front-flange",
  });

  // 6. Multi-tiered stepped central hub with rotating drive keyway and three hex-socket bolts
  const hubCollarY = -FLANGE_Y - 7;
  const hubMidY = -FLANGE_Y - 14.5;
  const hubNoseY = -FLANGE_Y - 21.5;

  const hubMidFrame: FaceFrame = {
    origin: [0, hubMidY - 4.5, 0],
    u: [0, 0, 1],
    v: [-1, 0, 0],
    normal: [0, -1, 0],
    size: [48, 48],
  };
  const hubNoseFrame: FaceFrame = {
    origin: [0, hubNoseY - 3, 0],
    u: [0, 0, 1],
    v: [-1, 0, 0],
    normal: [0, -1, 0],
    size: [34, 34],
  };

  // Three index bolts cleanly inside the mid hub shoulder + machined keyway slot on the front arbor face
  const hubDetails: IsoPath[] = [];
  for (let i = 0; i < 3; i++) {
    const ba = winRot + (i / 3) * TAU;
    hubDetails.push(
      ...faceCircle(cam, hubMidFrame, [Math.cos(ba) * 18.8, Math.sin(ba) * 18.8], 1.6, {
        kind: "ink",
        width: DETAIL_WEIGHT,
        order: 3,
      }),
    );
  }
  const kwA = winRot;
  const kc = Math.cos(kwA);
  const ks = Math.sin(kwA);
  const perpC = -ks;
  const perpS = kc;
  const kwW = 2.0;
  hubDetails.push(
    ...facePolyline(
      cam,
      hubNoseFrame,
      [
        [kc * 9.0 - perpC * kwW, ks * 9.0 - perpS * kwW],
        [kc * 13.8 - perpC * kwW, ks * 13.8 - perpS * kwW],
        [kc * 13.8 + perpC * kwW, ks * 13.8 + perpS * kwW],
        [kc * 9.0 + perpC * kwW, ks * 9.0 + perpS * kwW],
      ],
      { closed: true, kind: "ink", width: DETAIL_WEIGHT, order: 4 },
    ),
  );

  const hubGroup = group(
    cam,
    [
      cylinder(cam, {
        center: [0, hubCollarY, 0],
        axis: "y",
        radius: 31,
        innerRadius: 23,
        length: 6,
        grooves: [27.5],
        order: 0,
      }),
      cylinder(cam, {
        center: [0, hubMidY, 0],
        axis: "y",
        radius: 24,
        innerRadius: 15,
        length: 9,
        grooves: [21.5],
        order: 1,
      }),
      cylinder(cam, {
        center: [0, hubNoseY, 0],
        axis: "y",
        radius: 16.5,
        innerRadius: 9.6,
        length: 6,
        boreThrough: false,
        boreDepth: 16,
        grooves: [13.5],
        order: 2,
      }),
      ...hubDetails,
    ],
    { order: 5, anchor: [0, hubMidY, 0], tag: "spool-hub" },
  );

  // 7. Loose cable peeling seamlessly out from behind the upper-right rim of the front flange
  //    (order 3.5 sits over the windings and behind the front flange so the origin tucks cleanly)
  const activeLeaveY = visibleWindings > 0 ? windings[Math.min(lastActive, 17)].y : 0;
  const cableExitAnchor: Vec3 = [34, activeLeaveY - 2, 62];
  const defaultEnd: Vec3 = [-16, -78, -94];
  const cablePoints: readonly Vec3[] = options.cablePoints ?? [
    [-36, activeLeaveY + 2, 60],
    [4, activeLeaveY, 70.5],
    [42, activeLeaveY - 4, 58],
    [82, -14, 24],
    [102, -34, -24],
    [78, -58, -80],
    [28, -72, -101],
    defaultEnd,
  ];
  const looseEnd = cablePoints[cablePoints.length - 1];
  const prevPt = cablePoints[cablePoints.length - 2] ?? [0, 0, 0];
  // Compute exact collinear plug tangent from the final cable segment unless explicitly overridden
  const autoDir: Vec3 = [
    looseEnd[0] - prevPt[0],
    looseEnd[1] - prevPt[1],
    looseEnd[2] - prevPt[2],
  ];
  const plugDir: Vec3 = options.plugDirection ?? autoDir;
  const dirLen = Math.hypot(plugDir[0], plugDir[1], plugDir[2]) || 1;
  const dn: Vec3 = [plugDir[0] / dirLen, plugDir[1] / dirLen, plugDir[2] / dirLen];
  const stepAlong = (base: Vec3, dist: number): Vec3 => [
    base[0] + dn[0] * dist,
    base[1] + dn[1] * dist,
    base[2] + dn[2] * dist,
  ];

  const looseCableGroup = group(
    cam,
    [
      tube(cam, {
        points: cablePoints,
        width: 7.4,
        startCap: "flat",
        endCap: "flat",
        detailLine: true,
        samples: 48,
        tag: "spool-loose-cable",
      }),
    ],
    { order: 3.5, anchor: [42, -52, -46], tag: "spool-loose-cable" },
  );

  // Detailed plug: tapered strain-relief boot + stepped rib + molded grip sleeve + metallic pin
  // Segments order back-to-front along plug direction (tip away from camera paints first)
  const plugGroup = group(
    cam,
    [
      // Contact barrel and tapered tip (farthest along -X/+Z, paints behind grip sleeve)
      pin(cam, {
        base: stepAlong(looseEnd, 21.5),
        axis: dn,
        direction: 1,
        radius: 2.35,
        length: 20,
        collarRadius: 3.9,
        collarLength: 4.5,
        tipLength: 6.2,
        tipRadius: 0.75,
        order: 0,
      }),
      // Molded cylindrical grip sleeve
      cylinder(cam, {
        center: stepAlong(looseEnd, 15.8),
        axis: dn,
        radius: 5.6,
        length: 12.2,
        capShade: "body",
        order: 1,
      }),
      // Stepped mid strain-relief collar ring
      cylinder(cam, {
        center: stepAlong(looseEnd, 8.2),
        axis: dn,
        radius: 4.9,
        length: 3.2,
        capShade: "body",
        order: 2,
      }),
      // Tapered flexible strain-relief boot meeting the loose cable end cleanly
      cylinder(cam, {
        center: stepAlong(looseEnd, 3.4),
        axis: dn,
        radius: 3.5,
        topRadius: 4.5,
        length: 6.4,
        capShade: "body",
        order: 3,
      }),
    ],
    { order: 6, anchor: stepAlong(looseEnd, 15), tag: "spool-plug" },
  );

  const activeWindingGroups = windings.filter((w) => w.active).map((w) => w.group);
  const sceneItems: IsoGroup[] = [
    backFlangeGroup,
    coreGroup,
    ...activeWindingGroups,
    windingFaceGroup,
    frontFlangeGroup,
    hubGroup,
  ];
  if (includeLooseCable) {
    sceneItems.push(looseCableGroup, plugGroup);
  }

  return {
    backFlange: { id: "spool-back-flange", group: backFlangeGroup, paths: backFlangeGroup.paths },
    core: { id: "spool-core", group: coreGroup, paths: coreGroup.paths },
    windings,
    windingFace: {
      id: "spool-winding-face",
      group: windingFaceGroup,
      paths: windingFaceGroup.paths,
    },
    frontFlange: {
      id: "spool-front-flange",
      group: frontFlangeGroup,
      paths: frontFlangeGroup.paths,
    },
    hub: { id: "spool-hub", group: hubGroup, paths: hubGroup.paths },
    looseCable: { id: "spool-loose-cable", group: looseCableGroup, paths: looseCableGroup.paths },
    plug: { id: "spool-plug", group: plugGroup, paths: plugGroup.paths },
    cableExitAnchor,
    cableExitPoint: project(cam, cableExitAnchor),
    paths: compose(...sceneItems),
  };
}
