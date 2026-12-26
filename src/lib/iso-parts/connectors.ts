/**
 * Pure isometric line-art drawing for `#273 Plug Connect`.
 *
 * Builds an eight-pin industrial connector pair aligned on the world Y diagonal: a sliding cable
 * plug with an articulated thumb latch and eight multi-core cables facing a stationary eight-pin
 * socket with a recessed status indicator light. Every sub-assembly is returned as its own
 * `IsoGroup` with a stable `id` so components can drag the plug, snap the latch, flex the cables,
 * and tint the status light independently.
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
  facePoint,
  facePolyline,
  faceRecess,
  group,
  pin,
  project,
  tube,
  type IsoCamera,
  type IsoGroup,
  type IsoPath,
  type ProjectedPoint,
  type Vec2,
  type Vec3,
} from "@/lib/iso-line";

/** Default axial separation (in world Y units) between the unmated plug and socket front faces. */
export const CONNECTOR_DEFAULT_GAP = 82;

/** A single named sub-assembly of the connector pair. */
export interface ConnectorPart {
  /** Stable identifier for DOM grouping and animation targeting. */
  readonly id: string;
  /** Atomic painter-sorted `IsoGroup` for this part. */
  readonly group: IsoGroup;
  /** Flattened SVG paths belonging to this part. */
  readonly paths: readonly IsoPath[];
}

/** One individual cable leaving the rear grommets of the left plug. */
export interface CablePart extends ConnectorPart {
  /** Zero-based cable index (`0..7`). */
  readonly index: number;
  /** Pin-matrix row (`0` bottom, `1` top). */
  readonly row: number;
  /** Pin-matrix column (`0..3`, left to right). */
  readonly col: number;
  /** 3D point where the cable exits its rear grommet on the plug. */
  readonly anchor: Vec3;
  /** 3D control points used to construct the cable tube. */
  readonly points: readonly Vec3[];
}

/** Recessed status indicator light mounted on the stationary socket shoulder. */
export interface StatusLightPart extends ConnectorPart {
  /** Dedicated lens path (`tag: "status-light-lens"`) for dynamic state fills. */
  readonly lensPath: IsoPath;
  /** 3D center of the status light lens. */
  readonly center: Vec3;
  /** Projected 2D center of the status light lens in SVG coordinates. */
  readonly projectedCenter: ProjectedPoint;
}

/** Parameters controlling the pose of the connector pair. */
export interface ConnectorsOptions {
  /**
   * Normalized engagement along the mating axis (`0` = separated by `gap`, `1` = fully seated).
   * Values slightly below `0` represent error recoil; values above `1` clamp to `1.04`.
   */
  readonly plugOffset?: number;
  /** World Y separation between the unmated plug and socket front faces (defaults to `78`). */
  readonly gap?: number;
  /** Latch depression from `0` (resting/open) to `1` (clicked/engaged, defaults to `0`). */
  readonly latchPress?: number;
  /** Vertical catenary droop applied to the eight cables in world Z units (defaults to `26`). */
  readonly cableSag?: number;
  /** Total cable run length along `-Y` in world units (defaults to `195`). */
  readonly cableLength?: number;
  /** Optional custom 3D endpoint coordinates for each of the eight cables. */
  readonly cableEnds?: readonly Vec3[];
}

/** Complete connector scene exposing both individual movable parts and composed paths. */
export interface ConnectorsScene {
  /** Stationary right socket housing with locking catch bridge and pin seats. */
  readonly socket: ConnectorPart;
  /** Separate status light bezel and tintable lens mounted on the socket. */
  readonly statusLight: StatusLightPart;
  /** Eight individual contact pins (`pin-0` .. `pin-7`) ordered back-to-front. */
  readonly pins: readonly ConnectorPart[];
  /** Sliding left plug housing with stepped collar, ribs, and rear cable grommets. */
  readonly plug: ConnectorPart;
  /** Separate articulated spring latch (`plug-latch`) sitting on top of the plug. */
  readonly latch: ConnectorPart;
  /** Eight individual cables (`cable-0` .. `cable-7`) exiting the plug grommets. */
  readonly cables: readonly CablePart[];
  /** All parts composed in back-to-front painter order. */
  readonly paths: readonly IsoPath[];
  /** Unit 2D screen vector along the mating axis (pointing from plug toward socket). */
  readonly axis2D: Vec2;
  /** Full mating travel distance in SVG screen units from `plugOffset = 0` to `1`. */
  readonly travelPx: number;
}

const PIN_COLS = 4;
const PIN_ROWS = 2;
const PIN_PITCH_U = 14.5;
const PIN_PITCH_V = 14.5;

/** Computes the unit 2D screen direction vector for dragging the plug along the world `+Y` axis. */
export function connectorAxisVector(cam: IsoCamera): Vec2 {
  const p0 = project(cam, [0, 0, 0]);
  const p1 = project(cam, [0, 1, 0]);
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const len = Math.hypot(dx, dy) || 1;
  return [dx / len, dy / len];
}

/** Builds the stationary right socket housing and its separate status indicator light. */
function buildRightSocket(cam: IsoCamera): {
  socket: ConnectorPart;
  statusLight: StatusLightPart;
  pins: ConnectorPart[];
} {
  const nose = { center: [0, 56, 0] as Vec3, size: [72, 16, 48] as Vec3 };
  const collar = { center: [0, 73, 0] as Vec3, size: [80, 18, 54] as Vec3 };
  const rearBody = { center: [0, 97, 0] as Vec3, size: [74, 30, 48] as Vec3 };
  const rearCap = { center: [0, 117, 0] as Vec3, size: [78, 10, 52] as Vec3 };
  const catchBridge = { center: [-6, 68, 31.5] as Vec3, size: [30, 22, 10] as Vec3 };
  const sideRail = { center: [39.5, 57, -5] as Vec3, size: [7, 16, 15] as Vec3 };

  // Front -y face with recessed perimeter frame, polarization notch, and 8 polarized square pin-seat pockets
  const noseFront = boxFaceFrame(nose, "-y");
  const pinSeats: IsoPath[] = [
    ...facePolyline(
      cam,
      noseFront,
      [
        [-31, -18],
        [31, -18],
        [31, 18],
        [-31, 18],
      ],
      { closed: true, kind: "detail", order: 2 },
    ),
    ...faceRecess(cam, noseFront, {
      at: [0, -21],
      size: [14, 3.2],
      corner: 0.6,
      depth: 3,
      floorKind: "ink",
      order: 2,
    }),
  ];

  const pins: ConnectorPart[] = [];
  let pinIdx = 0;
  for (let row = 0; row < PIN_ROWS; row++) {
    for (let col = 0; col < PIN_COLS; col++) {
      const u = (col - 1.5) * PIN_PITCH_U;
      const v = (row - 0.5) * PIN_PITCH_V;
      pinSeats.push(
        ...faceRecess(cam, noseFront, {
          at: [u, v],
          shape: "rect",
          size: [11.4, 11.4],
          corner: 2.2,
          cornerStyle: "chamfer",
          depth: 6,
          floorKind: "ink",
          wallShade: "auto",
          bevel: 1.0,
          order: 3,
        }),
      );

      const basePt = facePoint(noseFront, u, v, -1);
      const id = `pin-${pinIdx}`;
      const pinPaths = pin(cam, {
        base: basePt,
        axis: "y",
        direction: -1,
        radius: 2.45,
        length: 52,
        collarRadius: 4.1,
        collarLength: 8.0,
        tipLength: 11.0,
        tipRadius: 0.7,
        tag: id,
      });
      const pinGroup = group(cam, [pinPaths], {
        order: 2,
        anchor: [basePt[0], basePt[1] - 24, basePt[2]],
        tag: id,
      });
      pins.push({ id, group: pinGroup, paths: pinGroup.paths });
      pinIdx++;
    }
  }
  // Sort pins back-to-front by their 3D depth so consumers iterating `scene.pins` get clean order
  pins.sort((a, b) => a.group.depth - b.group.depth);

  // Rear top cooling/grip ribs framed inside a subtle machined inset border
  const rearTop = boxFaceFrame(rearBody, "+z");
  const rearTopDetails: IsoPath[] = [
    ...facePolyline(
      cam,
      rearTop,
      [
        [-27, -11.5],
        [27, -11.5],
        [27, 11.5],
        [-27, 11.5],
      ],
      { closed: true, kind: "detail", order: 1 },
    ),
    ...faceGrooves(cam, rearTop, {
      at: [0, -1],
      count: 5,
      length: 40,
      spacing: 4.3,
      along: "u",
      barWidth: 1.8,
      kind: "ink",
      order: 1,
    }),
  ];

  // Three recessed contact-inspection windows on the rear cap top face
  const capTop = boxFaceFrame(rearCap, "+z");
  const rearSlots: IsoPath[] = [-18, 0, 18].flatMap((sx) =>
    faceRecess(cam, capTop, {
      at: [sx, 0],
      size: [11, 5.2],
      corner: 0.8,
      depth: 3.5,
      floorKind: "ink",
      order: 1,
    }),
  );

  // Top shoulder ribs on the center collar flanking the catch bridge
  const collarTop = boxFaceFrame(collar, "+z");
  const collarTopLines = [
    ...facePolyline(cam, collarTop, [[-32, -7], [-32, 7]], { kind: "detail", order: 2 }),
    ...facePolyline(cam, collarTop, [[-26, -7], [-26, 7]], { kind: "detail", order: 2 }),
  ];

  const socketGroup = group(
    cam,
    [
      // Rear end bumper cap
      box(cam, { ...rearCap, chamfer: 6.5, chamferAxis: "y", order: 0 }),
      ...rearSlots,
      // Rear body with top ribs and dark-wall side vents
      box(cam, { ...rearBody, chamfer: 6, chamferAxis: "y", order: 1 }),
      ...rearTopDetails,
      ...faceGrooves(cam, boxFaceFrame(rearBody, "+x"), {
        at: [0, 0],
        count: 3,
        length: 18,
        spacing: 7.2,
        along: "u",
        barWidth: 2.2,
        kind: "body",
        order: 2,
      }),
      // Heavy center collar flange
      box(cam, { ...collar, chamfer: 7, chamferAxis: "y", order: 2 }),
      ...collarTopLines,
      ...faceGrooves(cam, boxFaceFrame(collar, "+x"), {
        at: [0, 0],
        count: 2,
        length: 11,
        spacing: 11,
        along: "u",
        barWidth: 2.4,
        kind: "body",
        order: 3,
      }),
      // Front shrouded pin bay
      box(cam, { ...nose, chamfer: 6.5, chamferAxis: "y", order: 3 }),
      ...pinSeats,
      // Side mechanical polarization rail on +x
      box(cam, { ...sideRail, chamfer: 1.8, chamferAxis: "y", order: 4 }),
      ...faceRecess(cam, boxFaceFrame(sideRail, "-y"), {
        at: [0, 0],
        size: [3.2, 8],
        corner: 0.6,
        depth: 3,
        floorKind: "ink",
        order: 5,
      }),
      // Top locking catch bridge with deep recessed catch slot
      box(cam, { ...catchBridge, chamfer: 2.2, chamferAxis: "z", order: 5 }),
      ...faceRecess(cam, boxFaceFrame(catchBridge, "+z"), {
        at: [0, 0],
        size: [16, 11],
        corner: 1.6,
        depth: 6,
        floorKind: "ink",
        bevel: 1.6,
        order: 6,
      }),
    ],
    { order: 1, anchor: [0, 82, 0], tag: "socket" },
  );

  // Separate status indicator light bezel + lens mounted on the right shoulder of the collar
  const lightCenter: Vec3 = [23, 73, 29.4];
  const lightBaseFlange = cylinder(cam, {
    center: [lightCenter[0], lightCenter[1], lightCenter[2] - 2.3],
    axis: "z",
    radius: 8.2,
    length: 1.4,
    order: 0,
    tag: "status-light",
  });
  const lightBezel = cylinder(cam, {
    center: [lightCenter[0], lightCenter[1], lightCenter[2] - 0.5],
    axis: "z",
    radius: 6.6,
    innerRadius: 4.4,
    length: 3.4,
    boreThrough: false,
    boreDepth: 2.4,
    grooves: [5.6],
    order: 1,
    tag: "status-light",
  });
  const lensFrame = boxFaceFrame({ center: [lightCenter[0], lightCenter[1], lightCenter[2] - 0.5], size: [12, 12, 3.4] }, "+z");
  const lensPaths = faceCircle(cam, lensFrame, [0, 0], 4.2, {
    kind: "body",
    width: DETAIL_WEIGHT,
    order: 2,
    tag: "status-light-lens",
  });
  const lensHighlight = facePolyline(
    cam,
    lensFrame,
    [
      [-2.1, -0.6],
      [-1.3, 1.4],
      [0.6, 2.0],
    ],
    { kind: "detail", lift: 0.2, order: 3, tag: "status-light" },
  );
  const statusLightGroup = group(cam, [lightBaseFlange, lightBezel, lensPaths, lensHighlight], {
    order: 2,
    anchor: lightCenter,
    tag: "status-light",
  });

  const statusLight: StatusLightPart = {
    id: "status-light",
    group: statusLightGroup,
    paths: statusLightGroup.paths,
    lensPath: lensPaths[0],
    center: lightCenter,
    projectedCenter: project(cam, lightCenter),
  };

  return {
    socket: { id: "socket", group: socketGroup, paths: socketGroup.paths },
    statusLight,
    pins,
  };
}

/** Builds the sliding left plug housing, separate spring latch, and eight curved cables. */
function buildLeftPlug(
  cam: IsoCamera,
  shiftY: number,
  latchPress: number,
  cableSag: number,
  cableLength: number,
  cableEnds?: readonly Vec3[],
): {
  plug: ConnectorPart;
  latch: ConnectorPart;
  cables: CablePart[];
} {
  // Base Y coordinates when plugOffset = 0 (nose front face at y = -34, 82 units from socket y = 48)
  const nose = { center: [0, -43 + shiftY, 0] as Vec3, size: [66, 18, 44] as Vec3 };
  const collar = { center: [0, -63 + shiftY, 0] as Vec3, size: [78, 22, 52] as Vec3 };
  const boot = { center: [0, -87 + shiftY, 0] as Vec3, size: [72, 26, 46] as Vec3 };

  // Twin upper latch-guard rails flanking the latch bay on top of the collar (centered on latch x=-6)
  const leftGuard = { center: [-25, -63 + shiftY, 28.5] as Vec3, size: [8, 20, 5] as Vec3 };
  const rightGuard = { center: [14, -63 + shiftY, 28.5] as Vec3, size: [9, 20, 5] as Vec3 };

  // Front nose top guide grooves
  const noseTop = boxFaceFrame(nose, "+z");
  const noseLines: IsoPath[] = [
    ...facePolyline(cam, noseTop, [[-21, -7], [-21, 7]], { kind: "detail", order: 1 }),
    ...facePolyline(cam, noseTop, [[21, -7], [21, 7]], { kind: "detail", order: 1 }),
  ];

  // Rear -y cable entry plate with recessed border and 8 circular strain-relief grommets
  const bootBack = boxFaceFrame(boot, "-y");
  const grommets: IsoPath[] = [
    ...facePolyline(
      cam,
      bootBack,
      [
        [-31, -17.5],
        [31, -17.5],
        [31, 17.5],
        [-31, 17.5],
      ],
      { closed: true, kind: "detail", order: 3 },
    ),
  ];

  const cables: CablePart[] = [];
  let cableIdx = 0;
  for (let row = 0; row < PIN_ROWS; row++) {
    for (let col = 0; col < PIN_COLS; col++) {
      const u = (col - 1.5) * PIN_PITCH_U;
      const v = (row - 0.5) * PIN_PITCH_V;
      grommets.push(
        ...faceRecess(cam, bootBack, {
          at: [u, v],
          shape: "circle",
          radius: 5.0,
          depth: 8.5,
          floorKind: "ink",
          bevel: 1.5,
          order: 4,
        }),
      );

      const p0 = facePoint(bootBack, u, v, -1);
      // Expressive concave-up flexible harness curve: straight strain-relief exit along -Y,
      // sweeping smoothly left into a relaxed fanned bundle toward the lower-left edge
      const colBias = 3 - col; // 3 for upper-leftmost cable, 0 for lower-rightmost
      const sagScale = cableSag / 26;
      const customEnd = cableEnds?.[cableIdx];
      const p3: Vec3 = customEnd ?? [
        p0[0] - 88 - colBias * 11,
        p0[1] - cableLength,
        p0[2] - 8 * sagScale - row * 5 - colBias * 2.5,
      ];
      const spanY = p3[1] - p0[1];
      const p1: Vec3 = [
        p0[0] - 1.5,
        p0[1] + spanY * 0.16,
        p0[2] - 0.5,
      ];
      const p2: Vec3 = [
        p0[0] - 26 - colBias * 5.5,
        p0[1] + spanY * 0.52,
        p0[2] + (row === 1 ? 8 : 1) * sagScale - colBias * 1.2,
      ];

      const points: readonly Vec3[] = [p0, p1, p2, p3];
      const id = `cable-${cableIdx}`;
      const cablePaths = tube(cam, {
        points,
        width: 9.8,
        startCap: "flat",
        endCap: "flat",
        detailLine: true,
        samples: 42,
        tag: id,
      });
      const cableGroup = group(cam, [cablePaths], {
        order: 6,
        anchor: [p0[0], p0[1] - 26, p0[2]],
        tag: id,
      });
      cables.push({
        id,
        index: cableIdx,
        row,
        col,
        anchor: p0,
        points,
        group: cableGroup,
        paths: cableGroup.paths,
      });
      cableIdx++;
    }
  }
  cables.sort((a, b) => a.group.depth - b.group.depth);

  // Rear boot shoulder ribbing on +z
  const bootTop = boxFaceFrame(boot, "+z");
  const bootTopLines = [
    ...facePolyline(cam, bootTop, [[-28, -9], [-28, 9]], { kind: "detail", order: 3 }),
    ...facePolyline(cam, bootTop, [[28, -9], [28, 9]], { kind: "detail", order: 3 }),
  ];

  const plugGroup = group(
    cam,
    [
      // Front mating shroud
      box(cam, { ...nose, chamfer: 6, chamferAxis: "y", order: 0 }),
      ...noseLines,
      ...faceGrooves(cam, boxFaceFrame(nose, "+x"), {
        at: [0, 0],
        count: 1,
        length: 10,
        spacing: 4,
        along: "u",
        barWidth: 4.0,
        kind: "body",
        order: 1,
      }),
      // Center grip collar with recessed side grip bars
      box(cam, { ...collar, chamfer: 7, chamferAxis: "y", order: 1 }),
      ...faceGrooves(cam, boxFaceFrame(collar, "+x"), {
        at: [0, 0],
        count: 4,
        length: 13,
        spacing: 5.2,
        along: "u",
        barWidth: 1.8,
        kind: "body",
        order: 2,
      }),
      // Guard rails flanking the top latch bay
      box(cam, { ...leftGuard, chamfer: 1.4, chamferAxis: "z", order: 2 }),
      box(cam, { ...rightGuard, chamfer: 1.4, chamferAxis: "z", order: 2 }),
      // Rear boot housing and grommets
      box(cam, { ...boot, chamfer: 6.5, chamferAxis: "y", order: 3 }),
      ...bootTopLines,
      ...faceGrooves(cam, boxFaceFrame(boot, "+x"), {
        at: [0, 0],
        count: 3,
        length: 16,
        spacing: 6.2,
        along: "u",
        barWidth: 1.8,
        kind: "body",
        order: 4,
      }),
      ...grommets,
    ],
    { order: 4, anchor: [0, -62 + shiftY, 0], tag: "plug" },
  );

  // Separate articulated spring latch sitting atop the left plug (aligned with catchBridge x = -6)
  const pressDrop = Math.max(0, Math.min(1, latchPress)) * 3.4;
  const latchBeam = {
    center: [-6, -65 + shiftY, 29.8 - pressDrop * 0.5] as Vec3,
    size: [24, 36, 6.2] as Vec3,
  };
  const latchThumb = {
    center: [-6, -80 + shiftY, 32.5 - pressDrop] as Vec3,
    size: [26, 13, 5.6] as Vec3,
  };
  const latchHook = {
    center: [-6, -49 + shiftY, 33.4 - pressDrop * 0.35] as Vec3,
    size: [18, 8.5, 6.5] as Vec3,
  };

  const latchGroup = group(
    cam,
    [
      // Undercut shadow neck connecting the cantilever lever to the housing
      box(cam, {
        center: [-6, -62 + shiftY, 25.8],
        size: [18, 12, 4.5],
        shade: "ink",
        order: 0,
      }),
      box(cam, { ...latchBeam, chamfer: 1.6, chamferAxis: "z", order: 1 }),
      box(cam, { ...latchHook, chamfer: 1.4, chamferAxis: "z", order: 2 }),
      box(cam, { ...latchThumb, chamfer: 1.6, chamferAxis: "z", order: 3 }),
      ...faceGrooves(cam, boxFaceFrame(latchThumb, "+z"), {
        at: [0, 0],
        count: 4,
        length: 17,
        spacing: 2.7,
        along: "u",
        order: 4,
      }),
      ...facePolyline(
        cam,
        boxFaceFrame(latchBeam, "+z"),
        [
          [-7, -6],
          [-7, 9],
        ],
        { kind: "detail", width: OUTLINE_WEIGHT * 0.5, order: 2 },
      ),
      ...facePolyline(
        cam,
        boxFaceFrame(latchBeam, "+z"),
        [
          [7, -6],
          [7, 9],
        ],
        { kind: "detail", width: OUTLINE_WEIGHT * 0.5, order: 2 },
      ),
    ],
    { order: 5, anchor: [-6, -65 + shiftY, 31], tag: "plug-latch" },
  );

  return {
    plug: { id: "plug", group: plugGroup, paths: plugGroup.paths },
    latch: { id: "plug-latch", group: latchGroup, paths: latchGroup.paths },
    cables,
  };
}

/**
 * Builds the complete isometric eight-pin connector assembly (`#273 Plug Connect`) on the world Y
 * mating diagonal, returning separately addressable groups for the socket, status light, pins,
 * sliding plug, spring latch, and eight cables.
 */
export function buildConnectors(
  cam: IsoCamera,
  options: ConnectorsOptions = {},
): ConnectorsScene {
  const gap = options.gap ?? CONNECTOR_DEFAULT_GAP;
  const offset = Math.max(-0.55, Math.min(1.04, options.plugOffset ?? 0));
  const latchPress = options.latchPress ?? 0;
  const cableSag = options.cableSag ?? 26;
  const cableLength = options.cableLength ?? 195;

  // Base gap between socket front face (y = +48) and plug front face (y = -30) is 78 units
  const gapDelta = CONNECTOR_DEFAULT_GAP - gap;
  const shiftY = gapDelta + offset * gap;

  const { socket, statusLight, pins } = buildRightSocket(cam);
  const { plug, latch, cables } = buildLeftPlug(
    cam,
    shiftY,
    latchPress,
    cableSag,
    cableLength,
    options.cableEnds,
  );

  const p0 = project(cam, [0, 0, 0]);
  const p1 = project(cam, [0, gap, 0]);
  const travelPx = Math.hypot(p1.x - p0.x, p1.y - p0.y);

  const paths = compose(
    socket.group,
    statusLight.group,
    ...pins.map((item) => item.group),
    plug.group,
    latch.group,
    ...cables.map((item) => item.group),
  );

  return {
    socket,
    statusLight,
    pins,
    plug,
    latch,
    cables,
    paths,
    axis2D: connectorAxisVector(cam),
    travelPx,
  };
}
