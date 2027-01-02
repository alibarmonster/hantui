/**
 * Low-poly 3D faceted solid math: independent per-shape triangle lists with equal triangle counts,
 * precomputed flat-pose nearest-centroid triangle pairing for edge-on paper morphs, rotation and
 * projection (reusing `@/lib/dot-sphere`), 4-tone flat shading, depth sorting, and screen-space
 * bounds. Zero per-frame allocations when buffers are reused.
 */

import { project, rotate } from "@/lib/dot-sphere";

/** A 3D point in normalized model space (roughly within `[-1, 1]` on each axis). */
export type Vec3 = readonly [x: number, y: number, z: number];

/** One independent 3D triangle with outward counter-clockwise winding and logical part name. */
export interface FacetTriangle {
  /** First corner in normalized 3D model space. */
  readonly a: Vec3;
  /** Second corner in normalized 3D model space. */
  readonly b: Vec3;
  /** Third corner in normalized 3D model space. */
  readonly c: Vec3;
  /** Logical sub-part identifier (e.g. `"body"`, `"ear-l"`, `"hull"`, `"main-sail"`). */
  readonly part: string;
  /** When true, triangle is hidden inside the body at rest and skipped when rendering that shape. */
  readonly hidden?: boolean;
}

/** One named 3D landmark position tracked by an annotation frame. */
export interface FacetLandmark {
  /** Human-readable anatomical or structural landmark name. */
  readonly name: string;
  /** 3D position in normalized model space. */
  readonly position: Vec3;
}

/** Identifiers for the six built-in folded-paper solids. */
export type FacetShapeId = "hare" | "whale" | "balloon" | "bear" | "boat" | "crane";

/** One 3D folded-paper solid defined by its own independent triangle list and landmarks. */
export interface FacetShape {
  /** Stable identifier matching `FacetShapeId`. */
  readonly id: FacetShapeId;
  /** Human-readable name displayed in the bounding tag and accessible label. */
  readonly name: string;
  /** Independent outward-wound 3D triangles; all shapes share the same triangle count. */
  readonly triangles: readonly FacetTriangle[];
  /** Four named 3D landmark positions tracked by the small annotation boxes. */
  readonly landmarks: readonly [FacetLandmark, FacetLandmark, FacetLandmark, FacetLandmark];
  /** Four deterministic three-character hex tags for the annotation boxes. */
  readonly codes: readonly [string, string, string, string];
  /** Preferred resting yaw angle in radians for three-quarter still display. */
  readonly defaultYaw: number;
}

/** Precomputed 1-to-1 triangle correspondence between a source and target triangle set. */
export interface FacetTrianglePairing {
  /** Target triangle index `indices[i]` paired with source triangle `i`. */
  readonly indices: Uint16Array;
  /** Cyclic corner shift (`0 | 1 | 2`) minimizing corner travel while preserving CCW winding. */
  readonly rotations: Uint8Array;
}

/** Reusable typed-array buffers for allocation-free per-frame transforms. */
export interface FacetFrameBuffers {
  /** Number of triangles represented by these buffers. */
  readonly triangleCount: number;
  /** Current interpolated 3D triangle corners (`triangleCount * 9` floats). */
  readonly morphed: Float32Array;
  /** Rotated 3D camera-space triangle corners (`triangleCount * 9` floats). */
  readonly rotated: Float32Array;
  /** Projected `[screenX, screenY, depth]` triangle corners (`triangleCount * 9` floats). */
  readonly projected: Float32Array;
  /** Current interpolated 4 landmark 3D positions (`12` floats). */
  readonly landmarkMorphed: Float32Array;
  /** Rotated 4 landmark 3D positions (`12` floats). */
  readonly landmarkRotated: Float32Array;
  /** Projected 4 landmark `[screenX, screenY, depth]` triples (`12` floats). */
  readonly landmarkProjected: Float32Array;
}

/** Projection parameters for a single rendered frame. */
export interface ProjectMeshOptions {
  /** Rotation around the vertical Y axis in radians. */
  yaw: number;
  /** Rotation around the horizontal X axis in radians. @default 0.14 */
  pitch?: number;
  /** Rotation around the Z axis in radians. @default 0 */
  roll?: number;
  /** Screen X center in CSS pixels. */
  centerX: number;
  /** Screen Y center in CSS pixels. */
  centerY: number;
  /** Scale radius in CSS pixels. */
  radius: number;
  /** Perspective strength (`0` = orthographic, `0.24` = gentle foreshortening). @default 0.24 */
  perspective?: number;
  /** Optional triangle list whose `hidden` flags suppress hidden triangles when resting. */
  hiddenSource?: readonly FacetTriangle[];
}

/** One visible, depth-sorted screen-space triangle ready to paint. */
export interface ProjectedFace {
  /** Triangle index in the morphed buffer. */
  index: number;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  cx: number;
  cy: number;
  /** Average camera-space Z depth (larger is closer to the viewer). */
  depth: number;
  /** Quantized flat shading band: `0` lightest, `3` darkest. */
  toneIndex: 0 | 1 | 2 | 3;
}

/** Screen-space bounding box of the projected solid. */
export interface ProjectedBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Output of `projectMesh`: visible faces sorted back-to-front and tight screen bounds. */
export interface ProjectedMeshResult {
  faces: ProjectedFace[];
  bounds: ProjectedBounds;
}

// Normalized directional key light from upper-front-left for crisp origami facet contrast.
const LIGHT_RAW_X = -0.46;
const LIGHT_RAW_Y = 0.64;
const LIGHT_RAW_Z = 0.61;
const LIGHT_LEN = Math.hypot(LIGHT_RAW_X, LIGHT_RAW_Y, LIGHT_RAW_Z);
const LIGHT_X = LIGHT_RAW_X / LIGHT_LEN;
const LIGHT_Y = LIGHT_RAW_Y / LIGHT_LEN;
const LIGHT_Z = LIGHT_RAW_Z / LIGHT_LEN;

// Edge-on flat pose scale factors used both during morphing and for flat-pose triangle pairing.
const FLAT_SCALE_X = 1.08;
const FLAT_SCALE_Y = 0.028;
const FLAT_SCALE_Z = 0.16;

const LANDMARK_COUNT = 4;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Allocates reusable Float32Arrays for a mesh of `triangleCount` independent triangles. */
export function createFrameBuffers(triangleCount: number): FacetFrameBuffers {
  const count = Math.max(0, Math.floor(triangleCount));
  const cornerFloats = count * 9;
  const landmarkFloats = LANDMARK_COUNT * 3;
  return {
    triangleCount: count,
    morphed: new Float32Array(cornerFloats),
    rotated: new Float32Array(cornerFloats),
    projected: new Float32Array(cornerFloats),
    landmarkMorphed: new Float32Array(landmarkFloats),
    landmarkRotated: new Float32Array(landmarkFloats),
    landmarkProjected: new Float32Array(landmarkFloats),
  };
}

/** Computes the 3D surface area of triangle `(a, b, c)`. */
export function triangleArea3D(a: Vec3, b: Vec3, c: Vec3): number {
  const e1x = b[0] - a[0];
  const e1y = b[1] - a[1];
  const e1z = b[2] - a[2];
  const e2x = c[0] - a[0];
  const e2y = c[1] - a[1];
  const e2z = c[2] - a[2];
  const cx = e1y * e2z - e1z * e2y;
  const cy = e1z * e2x - e1x * e2z;
  const cz = e1x * e2y - e1y * e2x;
  return 0.5 * Math.hypot(cx, cy, cz);
}

/**
 * Copies a shape's triangle corners into `cornersOut` (`triangleCount * 9` floats) and
 * optionally its 4 landmark positions into `landmarksOut` (`12` floats).
 */
export function copyShapeToBuffers(
  shape: FacetShape,
  cornersOut: Float32Array,
  landmarksOut?: Float32Array,
): void {
  const count = Math.min(shape.triangles.length, Math.floor(cornersOut.length / 9));
  for (let i = 0; i < count; i++) {
    const tri = shape.triangles[i];
    const o = i * 9;
    cornersOut[o] = tri.a[0];
    cornersOut[o + 1] = tri.a[1];
    cornersOut[o + 2] = tri.a[2];
    cornersOut[o + 3] = tri.b[0];
    cornersOut[o + 4] = tri.b[1];
    cornersOut[o + 5] = tri.b[2];
    cornersOut[o + 6] = tri.c[0];
    cornersOut[o + 7] = tri.c[1];
    cornersOut[o + 8] = tri.c[2];
  }

  if (landmarksOut && landmarksOut.length >= LANDMARK_COUNT * 3) {
    for (let i = 0; i < LANDMARK_COUNT; i++) {
      const p = shape.landmarks[i].position;
      const o = i * 3;
      landmarksOut[o] = p[0];
      landmarksOut[o + 1] = p[1];
      landmarksOut[o + 2] = p[2];
    }
  }
}

/**
 * Computes a minimum-distance 1-to-1 triangle pairing between a packed source corner array
 * (`N * 9` floats) and a target `FacetShape` (`N` triangles) by nearest centroid in the flat
 * edge-on pose, refined with 2-opt swaps and cyclic corner alignment.
 */
export function pairSnapshotToShape(
  fromCorners: Float32Array,
  to: FacetShape,
): FacetTrianglePairing {
  const n = Math.min(Math.floor(fromCorners.length / 9), to.triangles.length);
  const indices = new Uint16Array(n);
  const rotations = new Uint8Array(n);
  if (n === 0) return { indices, rotations };

  // Flat-pose centroids for source and target triangles.
  const ax = new Float64Array(n);
  const ay = new Float64Array(n);
  const az = new Float64Array(n);
  const bx = new Float64Array(n);
  const by = new Float64Array(n);
  const bz = new Float64Array(n);

  for (let i = 0; i < n; i++) {
    const o = i * 9;
    ax[i] = ((fromCorners[o] + fromCorners[o + 3] + fromCorners[o + 6]) / 3) * FLAT_SCALE_X;
    ay[i] = ((fromCorners[o + 1] + fromCorners[o + 4] + fromCorners[o + 7]) / 3) * FLAT_SCALE_Y;
    az[i] = ((fromCorners[o + 2] + fromCorners[o + 5] + fromCorners[o + 8]) / 3) * FLAT_SCALE_Z;

    const t = to.triangles[i];
    bx[i] = ((t.a[0] + t.b[0] + t.c[0]) / 3) * FLAT_SCALE_X;
    by[i] = ((t.a[1] + t.b[1] + t.c[1]) / 3) * FLAT_SCALE_Y;
    bz[i] = ((t.a[2] + t.b[2] + t.c[2]) / 3) * FLAT_SCALE_Z;
  }

  // Initial pairing sorted along the dominant flat-pose horizontal axis X, then Z, then Y.
  const orderA = Array.from({ length: n }, (_, i) => i).sort(
    (u, v) => ax[u] - ax[v] || az[u] - az[v] || ay[u] - ay[v] || u - v,
  );
  const orderB = Array.from({ length: n }, (_, i) => i).sort(
    (u, v) => bx[u] - bx[v] || bz[u] - bz[v] || by[u] - by[v] || u - v,
  );

  for (let k = 0; k < n; k++) {
    indices[orderA[k]] = orderB[k];
  }

  const dist2 = (i: number, j: number): number => {
    const dx = ax[i] - bx[j];
    const dy = ay[i] - by[j];
    const dz = az[i] - bz[j];
    return dx * dx + dy * dy + dz * dz;
  };

  // 2-opt pairwise swap refinement to converge to a tight nearest-neighbor bijection.
  for (let pass = 0; pass < 32; pass++) {
    let improved = false;
    for (let i = 0; i < n - 1; i++) {
      const pi = indices[i];
      for (let j = i + 1; j < n; j++) {
        const pj = indices[j];
        const curr = dist2(i, pi) + dist2(j, pj);
        const swapped = dist2(i, pj) + dist2(j, pi);
        if (swapped + 1e-12 < curr) {
          indices[i] = pj;
          indices[j] = pi;
          improved = true;
          break;
        }
      }
    }
    if (!improved) break;
  }

  // Choose optimal cyclic corner rotation (0, 1, 2) preserving CCW winding for each pair.
  for (let i = 0; i < n; i++) {
    const o = i * 9;
    const t = to.triangles[indices[i]];
    const bCorners: readonly [Vec3, Vec3, Vec3] = [t.a, t.b, t.c];

    let bestRot = 0;
    let bestCost = Infinity;
    for (let rot = 0; rot < 3; rot++) {
      let cost = 0;
      for (let c = 0; c < 3; c++) {
        const bc = bCorners[(c + rot) % 3];
        const co = o + c * 3;
        const dx = (fromCorners[co] - bc[0]) * FLAT_SCALE_X;
        const dy = (fromCorners[co + 1] - bc[1]) * FLAT_SCALE_Y;
        const dz = (fromCorners[co + 2] - bc[2]) * FLAT_SCALE_Z;
        cost += dx * dx + dy * dy + dz * dz;
      }
      if (cost < bestCost) {
        bestCost = cost;
        bestRot = rot;
      }
    }
    rotations[i] = bestRot;
  }

  return { indices, rotations };
}

const pairingCache = new Map<string, FacetTrianglePairing>();

/**
 * Returns the precomputed flat-pose nearest-position triangle pairing from `from` to `to`.
 * Computed once per ordered `(from.id, to.id)` pair and cached for subsequent morphs.
 */
export function getTrianglePairing(from: FacetShape, to: FacetShape): FacetTrianglePairing {
  const key = `${from.id}->${to.id}`;
  const cached = pairingCache.get(key);
  if (cached) return cached;

  if (from.id === to.id) {
    const n = from.triangles.length;
    const indices = new Uint16Array(n);
    const rotations = new Uint8Array(n);
    for (let i = 0; i < n; i++) indices[i] = i;
    const identity = { indices, rotations };
    pairingCache.set(key, identity);
    return identity;
  }

  const fromBuf = new Float32Array(from.triangles.length * 9);
  copyShapeToBuffers(from, fromBuf);
  const pairing = pairSnapshotToShape(fromBuf, to);
  pairingCache.set(key, pairing);
  return pairing;
}

/**
 * Interpolates from packed snapshot buffers (`fromCorners`, `fromLandmarks`) to `to` using
 * `pairing`, flattening cleanly into a thin horizontal edge-on sheet at `progress = 0.5`
 * before unfolding into `to`. Allocation-free during animation.
 */
export function morphFromSnapshot(
  fromCorners: Float32Array,
  fromLandmarks: Float32Array,
  to: FacetShape,
  pairing: FacetTrianglePairing,
  progress: number,
  cornersOut: Float32Array,
  landmarksOut: Float32Array,
): void {
  const count = Math.min(
    Math.floor(fromCorners.length / 9),
    to.triangles.length,
    pairing.indices.length,
    Math.floor(cornersOut.length / 9),
  );
  const u = Number.isFinite(progress) ? clamp01(progress) : 0;

  if (u <= 0) {
    const floatCount = count * 9;
    for (let i = 0; i < floatCount; i++) cornersOut[i] = fromCorners[i];
    const lmCount = Math.min(LANDMARK_COUNT * 3, fromLandmarks.length, landmarksOut.length);
    for (let i = 0; i < lmCount; i++) landmarksOut[i] = fromLandmarks[i];
    return;
  }

  if (u >= 1) {
    copyShapeToBuffers(to, cornersOut, landmarksOut);
    return;
  }

  // Hold shape A while flattening, glide paired triangle corners while razor-thin, then unfold B.
  const blend = smoothstep(0.32, 0.68, u);
  const bell = Math.sin(Math.PI * u);
  const fold = bell * bell;

  const scaleX = 1 + (FLAT_SCALE_X - 1) * fold;
  const scaleY = 1 - (1 - FLAT_SCALE_Y) * fold;
  const scaleZ = 1 - (1 - FLAT_SCALE_Z) * fold;

  for (let i = 0; i < count; i++) {
    const targetTri = to.triangles[pairing.indices[i]];
    const rot = pairing.rotations[i];
    const o = i * 9;

    const b0 = rot === 0 ? targetTri.a : rot === 1 ? targetTri.b : targetTri.c;
    const b1 = rot === 0 ? targetTri.b : rot === 1 ? targetTri.c : targetTri.a;
    const b2 = rot === 0 ? targetTri.c : rot === 1 ? targetTri.a : targetTri.b;

    cornersOut[o] = (fromCorners[o] + (b0[0] - fromCorners[o]) * blend) * scaleX;
    cornersOut[o + 1] = (fromCorners[o + 1] + (b0[1] - fromCorners[o + 1]) * blend) * scaleY;
    cornersOut[o + 2] = (fromCorners[o + 2] + (b0[2] - fromCorners[o + 2]) * blend) * scaleZ;

    cornersOut[o + 3] = (fromCorners[o + 3] + (b1[0] - fromCorners[o + 3]) * blend) * scaleX;
    cornersOut[o + 4] = (fromCorners[o + 4] + (b1[1] - fromCorners[o + 4]) * blend) * scaleY;
    cornersOut[o + 5] = (fromCorners[o + 5] + (b1[2] - fromCorners[o + 5]) * blend) * scaleZ;

    cornersOut[o + 6] = (fromCorners[o + 6] + (b2[0] - fromCorners[o + 6]) * blend) * scaleX;
    cornersOut[o + 7] = (fromCorners[o + 7] + (b2[1] - fromCorners[o + 7]) * blend) * scaleY;
    cornersOut[o + 8] = (fromCorners[o + 8] + (b2[2] - fromCorners[o + 8]) * blend) * scaleZ;
  }

  const lmPairs = Math.min(
    LANDMARK_COUNT,
    Math.floor(fromLandmarks.length / 3),
    Math.floor(landmarksOut.length / 3),
  );
  for (let i = 0; i < lmPairs; i++) {
    const o = i * 3;
    const targetPos = to.landmarks[i].position;
    landmarksOut[o] = (fromLandmarks[o] + (targetPos[0] - fromLandmarks[o]) * blend) * scaleX;
    landmarksOut[o + 1] =
      (fromLandmarks[o + 1] + (targetPos[1] - fromLandmarks[o + 1]) * blend) * scaleY;
    landmarksOut[o + 2] =
      (fromLandmarks[o + 2] + (targetPos[2] - fromLandmarks[o + 2]) * blend) * scaleZ;
  }
}

/**
 * Convenience helper morphing directly between two canonical `FacetShape` solids using their
 * precomputed flat-pose triangle pairing.
 */
export function morphShapes(
  from: FacetShape,
  to: FacetShape,
  progress: number,
  cornersOut: Float32Array,
  landmarksOut?: Float32Array,
): void {
  const u = Number.isFinite(progress) ? clamp01(progress) : 0;
  if (u <= 0) {
    copyShapeToBuffers(from, cornersOut, landmarksOut);
    return;
  }
  if (u >= 1) {
    copyShapeToBuffers(to, cornersOut, landmarksOut);
    return;
  }

  const pairing = getTrianglePairing(from, to);
  const count = Math.min(
    from.triangles.length,
    to.triangles.length,
    pairing.indices.length,
    Math.floor(cornersOut.length / 9),
  );

  const blend = smoothstep(0.32, 0.68, u);
  const bell = Math.sin(Math.PI * u);
  const fold = bell * bell;
  const scaleX = 1 + (FLAT_SCALE_X - 1) * fold;
  const scaleY = 1 - (1 - FLAT_SCALE_Y) * fold;
  const scaleZ = 1 - (1 - FLAT_SCALE_Z) * fold;

  for (let i = 0; i < count; i++) {
    const aTri = from.triangles[i];
    const bTri = to.triangles[pairing.indices[i]];
    const rot = pairing.rotations[i];
    const o = i * 9;

    const b0 = rot === 0 ? bTri.a : rot === 1 ? bTri.b : bTri.c;
    const b1 = rot === 0 ? bTri.b : rot === 1 ? bTri.c : bTri.a;
    const b2 = rot === 0 ? bTri.c : rot === 1 ? bTri.a : bTri.b;

    cornersOut[o] = (aTri.a[0] + (b0[0] - aTri.a[0]) * blend) * scaleX;
    cornersOut[o + 1] = (aTri.a[1] + (b0[1] - aTri.a[1]) * blend) * scaleY;
    cornersOut[o + 2] = (aTri.a[2] + (b0[2] - aTri.a[2]) * blend) * scaleZ;

    cornersOut[o + 3] = (aTri.b[0] + (b1[0] - aTri.b[0]) * blend) * scaleX;
    cornersOut[o + 4] = (aTri.b[1] + (b1[1] - aTri.b[1]) * blend) * scaleY;
    cornersOut[o + 5] = (aTri.b[2] + (b1[2] - aTri.b[2]) * blend) * scaleZ;

    cornersOut[o + 6] = (aTri.c[0] + (b2[0] - aTri.c[0]) * blend) * scaleX;
    cornersOut[o + 7] = (aTri.c[1] + (b2[1] - aTri.c[1]) * blend) * scaleY;
    cornersOut[o + 8] = (aTri.c[2] + (b2[2] - aTri.c[2]) * blend) * scaleZ;
  }

  if (landmarksOut && landmarksOut.length >= LANDMARK_COUNT * 3) {
    for (let i = 0; i < LANDMARK_COUNT; i++) {
      const aPos = from.landmarks[i].position;
      const bPos = to.landmarks[i].position;
      const o = i * 3;
      landmarksOut[o] = (aPos[0] + (bPos[0] - aPos[0]) * blend) * scaleX;
      landmarksOut[o + 1] = (aPos[1] + (bPos[1] - aPos[1]) * blend) * scaleY;
      landmarksOut[o + 2] = (aPos[2] + (bPos[2] - aPos[2]) * blend) * scaleZ;
    }
  }
}

/**
 * Returns the camera pitch multiplier in `[0.08, 1]` during a morph so the solid aligns edge-on
 * as a razor-thin horizontal ribbon at `progress = 0.5`.
 */
export function morphPitchScale(progress: number): number {
  const u = Number.isFinite(progress) ? clamp01(progress) : 0;
  const bell = Math.sin(Math.PI * u);
  return 1 - 0.92 * bell * bell;
}

/** Quantizes a directional light dot product into one of 4 crisp flat-shading bands. */
export function quantizeTone(dot: number): 0 | 1 | 2 | 3 {
  if (dot >= 0.74) return 0;
  if (dot >= 0.44) return 1;
  if (dot >= 0.14) return 2;
  return 3;
}

/**
 * Rotates and projects `buffers.morphed` and `buffers.landmarkMorphed`, performs back-face
 * culling and 4-tone flat shading, sorts visible faces back-to-front, and computes the tight
 * 2D screen bounding box.
 */
export function projectMesh(
  buffers: FacetFrameBuffers,
  options: ProjectMeshOptions,
): ProjectedMeshResult {
  const {
    yaw,
    pitch = 0.14,
    roll = 0,
    centerX,
    centerY,
    radius,
    perspective = 0.24,
    hiddenSource,
  } = options;

  rotate(buffers.morphed, buffers.rotated, yaw, pitch, roll);
  project(buffers.rotated, buffers.projected, centerX, centerY, radius, perspective);

  rotate(buffers.landmarkMorphed, buffers.landmarkRotated, yaw, pitch, roll);
  project(
    buffers.landmarkRotated,
    buffers.landmarkProjected,
    centerX,
    centerY,
    radius,
    perspective,
  );

  const rot = buffers.rotated;
  const proj = buffers.projected;
  const triCount = buffers.triangleCount;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const faces: ProjectedFace[] = [];

  for (let i = 0; i < triCount; i++) {
    if (hiddenSource?.[i]?.hidden) continue;

    const oa = i * 9;
    const ob = oa + 3;
    const oc = oa + 6;

    const ax = proj[oa];
    const ay = proj[oa + 1];
    const bx = proj[ob];
    const by = proj[ob + 1];
    const cx = proj[oc];
    const cy = proj[oc + 1];

    if (ax < minX) minX = ax;
    if (ax > maxX) maxX = ax;
    if (bx < minX) minX = bx;
    if (bx > maxX) maxX = bx;
    if (cx < minX) minX = cx;
    if (cx > maxX) maxX = cx;

    if (ay < minY) minY = ay;
    if (ay > maxY) maxY = ay;
    if (by < minY) minY = by;
    if (by > maxY) maxY = by;
    if (cy < minY) minY = cy;
    if (cy > maxY) maxY = cy;

    // `project()` flips Y so screen-space CW (cross2D < 0) corresponds to outward CCW in 3D.
    const cross2D = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (cross2D >= 1e-4) continue;

    // 3D rotated face normal for flat shading.
    const rax = rot[oa];
    const ray = rot[oa + 1];
    const raz = rot[oa + 2];
    const e1x = rot[ob] - rax;
    const e1y = rot[ob + 1] - ray;
    const e1z = rot[ob + 2] - raz;
    const e2x = rot[oc] - rax;
    const e2y = rot[oc + 1] - ray;
    const e2z = rot[oc + 2] - raz;

    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;
    const nLen = Math.hypot(nx, ny, nz);
    const dot = nLen > 1e-8 ? (nx * LIGHT_X + ny * LIGHT_Y + nz * LIGHT_Z) / nLen : 0.75;

    const depth = (raz + rot[ob + 2] + rot[oc + 2]) / 3;
    faces.push({
      index: i,
      ax,
      ay,
      bx,
      by,
      cx,
      cy,
      depth,
      toneIndex: quantizeTone(dot),
    });
  }

  // Fallback when all triangles are edge-on (exact morph midpoint): render front-most slivers.
  if (faces.length === 0 && triCount > 0) {
    for (let i = 0; i < triCount; i++) {
      if (hiddenSource?.[i]?.hidden) continue;
      const oa = i * 9;
      const ob = oa + 3;
      const oc = oa + 6;
      const depth = (rot[oa + 2] + rot[ob + 2] + rot[oc + 2]) / 3;
      faces.push({
        index: i,
        ax: proj[oa],
        ay: proj[oa + 1],
        bx: proj[ob],
        by: proj[ob + 1],
        cx: proj[oc],
        cy: proj[oc + 1],
        depth,
        toneIndex: 0,
      });
    }
  }

  if (!Number.isFinite(minX)) {
    minX = centerX;
    maxX = centerX;
    minY = centerY;
    maxY = centerY;
  }

  faces.sort((a, b) => a.depth - b.depth || a.index - b.index);

  return {
    faces,
    bounds: { minX, minY, maxX, maxY },
  };
}

/** Reads a projected landmark slot (`0..3`) from `buffers.landmarkProjected`. */
export function getProjectedLandmark(
  buffers: FacetFrameBuffers,
  slotIndex: number,
): { x: number; y: number; depth: number } {
  const o = slotIndex * 3;
  return {
    x: buffers.landmarkProjected[o] ?? 0,
    y: buffers.landmarkProjected[o + 1] ?? 0,
    depth: buffers.landmarkProjected[o + 2] ?? 0,
  };
}
