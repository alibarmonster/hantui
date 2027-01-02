import assert from "node:assert/strict";
import {
  copyShapeToBuffers,
  createFrameBuffers,
  getProjectedLandmark,
  getTrianglePairing,
  morphFromSnapshot,
  morphPitchScale,
  morphShapes,
  pairSnapshotToShape,
  projectMesh,
  triangleArea3D,
  type FacetShape,
  type FacetShapeId,
  type FacetTriangle,
  type Vec3,
} from "../../src/lib/facets/mesh";
import {
  FACET_SHAPE_IDS,
  FACET_SHAPES,
  FACET_TRIANGLE_COUNT,
} from "../../src/lib/facets/shapes";

const EXPECTED_SHAPES: readonly FacetShapeId[] = [
  "hare",
  "whale",
  "balloon",
  "bear",
  "boat",
  "crane",
];

type Vec2 = readonly [number, number];

function cross2(ax: number, ay: number, bx: number, by: number): number {
  return ax * by - ay * bx;
}

function orient2(a: Vec2, b: Vec2, c: Vec2): number {
  return cross2(b[0] - a[0], b[1] - a[1], c[0] - a[0], c[1] - a[1]);
}

function segmentsProperlyCross(a1: Vec2, a2: Vec2, b1: Vec2, b2: Vec2): boolean {
  const eps = 1e-6;
  const o1 = orient2(a1, a2, b1);
  const o2 = orient2(a1, a2, b2);
  const o3 = orient2(b1, b2, a1);
  const o4 = orient2(b1, b2, a2);
  return (
    ((o1 > eps && o2 < -eps) || (o1 < -eps && o2 > eps)) &&
    ((o3 > eps && o4 < -eps) || (o3 < -eps && o4 > eps))
  );
}

function pointStrictlyInsideTriangle(p: Vec2, a: Vec2, b: Vec2, c: Vec2): boolean {
  const eps = 1e-6;
  const o1 = orient2(a, b, p);
  const o2 = orient2(b, c, p);
  const o3 = orient2(c, a, p);
  return (o1 > eps && o2 > eps && o3 > eps) || (o1 < -eps && o2 < -eps && o3 < -eps);
}

function normalZ(a: Vec3, b: Vec3, c: Vec3): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function pointsClose2D(a: Vec2, b: Vec2): boolean {
  return Math.hypot(a[0] - b[0], a[1] - b[1]) <= 1e-5;
}

function sharesCorner2D(p1: readonly [Vec2, Vec2, Vec2], p2: readonly [Vec2, Vec2, Vec2]): boolean {
  for (const a of p1) {
    for (const b of p2) {
      if (pointsClose2D(a, b)) return true;
    }
  }
  return false;
}

function assertFiniteVec3(v: Vec3, label: string): void {
  assert.ok(
    Number.isFinite(v[0]) && Number.isFinite(v[1]) && Number.isFinite(v[2]),
    `${label}: non-finite coordinate`,
  );
}

/**
 * Checks that within each logical part, no two front-facing (`normalZ > 0`) visible triangles
 * cross each other or enclose each other's vertices in the canonical front view.
 */
function assertNoFrontViewCrossingsWithinParts(shape: FacetShape): void {
  const partTris = new Map<string, Array<{ idx: number; tri: FacetTriangle }>>();

  for (let i = 0; i < shape.triangles.length; i++) {
    const tri = shape.triangles[i];
    if (tri.hidden) continue;
    const list = partTris.get(tri.part) ?? [];
    list.push({ idx: i, tri });
    partTris.set(tri.part, list);
  }

  let totalFront = 0;
  for (const [partName, list] of partTris) {
    let hasPosZ = false;
    let hasNegZ = false;
    for (const { tri } of list) {
      for (const p of [tri.a, tri.b, tri.c]) {
        if (p[2] > 1e-4) hasPosZ = true;
        if (p[2] < -1e-4) hasNegZ = true;
      }
    }
    const spansBoth = hasPosZ && hasNegZ;

    const front: Array<{ idx: number; tri: FacetTriangle; pts: [Vec2, Vec2, Vec2] }> = [];
    for (const { idx, tri } of list) {
      const nz = normalZ(tri.a, tri.b, tri.c);
      if (nz <= 1e-5) continue;
      if (spansBoth && (tri.a[2] < -1e-6 || tri.b[2] < -1e-6 || tri.c[2] < -1e-6)) {
        continue;
      }
      front.push({
        idx,
        tri,
        pts: [
          [tri.a[0], tri.a[1]],
          [tri.b[0], tri.b[1]],
          [tri.c[0], tri.c[1]],
        ],
      });
    }

    totalFront += front.length;
    for (let i = 0; i < front.length; i++) {
      const fi = front[i];
      for (let j = i + 1; j < front.length; j++) {
        const fj = front[j];
        const edgesI: Array<[Vec2, Vec2]> = [
          [fi.pts[0], fi.pts[1]],
          [fi.pts[1], fi.pts[2]],
          [fi.pts[2], fi.pts[0]],
        ];
        const edgesJ: Array<[Vec2, Vec2]> = [
          [fj.pts[0], fj.pts[1]],
          [fj.pts[1], fj.pts[2]],
          [fj.pts[2], fj.pts[0]],
        ];

        for (const [a1, a2] of edgesI) {
          for (const [b1, b2] of edgesJ) {
            assert.ok(
              !segmentsProperlyCross(a1, a2, b1, b2),
              `${shape.id}[${partName}]: front-view triangles #${fi.idx} and #${fj.idx} cross`,
            );
          }
        }

        if (!sharesCorner2D(fi.pts, fj.pts)) {
          for (const p of fi.pts) {
            assert.ok(
              !pointStrictlyInsideTriangle(p, fj.pts[0], fj.pts[1], fj.pts[2]),
              `${shape.id}[${partName}]: corner of front-view triangle #${fi.idx} lies inside #${fj.idx}`,
            );
          }
          for (const p of fj.pts) {
            assert.ok(
              !pointStrictlyInsideTriangle(p, fi.pts[0], fi.pts[1], fi.pts[2]),
              `${shape.id}[${partName}]: corner of front-view triangle #${fj.idx} lies inside #${fi.idx}`,
            );
          }
        }
      }
    }
  }

  assert.ok(
    totalFront >= 10,
    `${shape.id}: expected at least 10 front-facing visible triangles, got ${totalFront}`,
  );
}

export function run(): void {
  // 1. All six expected shapes exist.
  assert.deepEqual(
    [...FACET_SHAPE_IDS],
    [...EXPECTED_SHAPES],
    "FACET_SHAPE_IDS must list all six shapes",
  );

  const shapes = EXPECTED_SHAPES.map((id) => {
    const shape = FACET_SHAPES[id];
    assert.ok(shape, `Missing shape: ${id}`);
    return shape;
  });

  // 2. Equal triangle counts across all six shapes, within [52, 64].
  const triangleCount = shapes[0].triangles.length;
  assert.equal(
    triangleCount,
    FACET_TRIANGLE_COUNT,
    `Shape triangle count ${triangleCount} != FACET_TRIANGLE_COUNT ${FACET_TRIANGLE_COUNT}`,
  );
  assert.ok(
    triangleCount >= 52 && triangleCount <= 64,
    `Expected triangle count between 52 and 64, got ${triangleCount}`,
  );

  for (const shape of shapes) {
    assert.equal(
      shape.triangles.length,
      triangleCount,
      `${shape.id}: triangle count ${shape.triangles.length} != ${triangleCount}`,
    );
    assert.equal(shape.landmarks.length, 4, `${shape.id}: expected 4 landmarks`);
    assert.equal(shape.codes.length, 4, `${shape.id}: expected 4 annotation codes`);
    assert.ok(Number.isFinite(shape.defaultYaw), `${shape.id}: non-finite defaultYaw`);

    for (let i = 0; i < shape.landmarks.length; i++) {
      const lm = shape.landmarks[i];
      assert.ok(lm.name.trim().length > 0, `${shape.id}: landmark #${i} has empty name`);
      assertFiniteVec3(lm.position, `${shape.id}: landmark #${i} (${lm.name})`);
    }

    // 3. Finite coordinates and no zero-area visible triangles.
    let visibleCount = 0;
    for (let t = 0; t < shape.triangles.length; t++) {
      const tri = shape.triangles[t];
      assert.ok(tri.part.trim().length > 0, `${shape.id}: triangle #${t} missing part name`);
      assertFiniteVec3(tri.a, `${shape.id}: tri #${t}.a`);
      assertFiniteVec3(tri.b, `${shape.id}: tri #${t}.b`);
      assertFiniteVec3(tri.c, `${shape.id}: tri #${t}.c`);
      if (!tri.hidden) {
        visibleCount++;
        const area = triangleArea3D(tri.a, tri.b, tri.c);
        assert.ok(
          Number.isFinite(area) && area > 1e-4,
          `${shape.id}[${tri.part}]: visible triangle #${t} has degenerate area ${area}`,
        );
      }
    }
    assert.ok(visibleCount >= 24, `${shape.id}: too few visible triangles (${visibleCount})`);

    // 4. No front-view crossings of visible faces within a part.
    assertNoFrontViewCrossingsWithinParts(shape);
  }

  // 5. Pairwise flat-pose pairing bijection + no NaN at any point of any pairwise morph.
  const buffers = createFrameBuffers(triangleCount);
  const angles = [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4, Math.PI];

  for (const from of shapes) {
    for (const to of shapes) {
      if (from.id === to.id) continue;

      const pairing = getTrianglePairing(from, to);
      assert.equal(
        pairing.indices.length,
        triangleCount,
        `Pairing ${from.id}->${to.id} length mismatch`,
      );
      const seen = new Set<number>();
      for (let i = 0; i < triangleCount; i++) {
        const idx = pairing.indices[i];
        const rot = pairing.rotations[i];
        assert.ok(idx >= 0 && idx < triangleCount, `Pairing index out of range: ${idx}`);
        assert.ok(!seen.has(idx), `Duplicate target index ${idx} in pairing ${from.id}->${to.id}`);
        assert.ok(rot === 0 || rot === 1 || rot === 2, `Invalid corner rotation: ${rot}`);
        seen.add(idx);
      }

      for (let step = 0; step <= 20; step++) {
        const progress = step / 20;
        morphShapes(from, to, progress, buffers.morphed, buffers.landmarkMorphed);
        for (let i = 0; i < buffers.morphed.length; i++) {
          assert.ok(
            Number.isFinite(buffers.morphed[i]),
            `NaN/Inf in morphed corners for ${from.id}->${to.id} at t=${progress}`,
          );
        }
        for (let i = 0; i < buffers.landmarkMorphed.length; i++) {
          assert.ok(
            Number.isFinite(buffers.landmarkMorphed[i]),
            `NaN/Inf in morphed landmarks for ${from.id}->${to.id} at t=${progress}`,
          );
        }

        const yaw = angles[step % angles.length];
        const { faces, bounds } = projectMesh(buffers, {
          yaw,
          pitch: 0.14 * morphPitchScale(progress),
          centerX: 200,
          centerY: 200,
          radius: 120,
        });
        assert.ok(faces.length > 0, `No visible faces for ${from.id}->${to.id} at t=${progress}`);
        assert.ok(
          Number.isFinite(bounds.minX) &&
            Number.isFinite(bounds.minY) &&
            Number.isFinite(bounds.maxX) &&
            Number.isFinite(bounds.maxY),
          `Non-finite bounds for ${from.id}->${to.id} at t=${progress}`,
        );
        for (const face of faces) {
          assert.ok(
            Number.isFinite(face.ax) &&
              Number.isFinite(face.ay) &&
              Number.isFinite(face.bx) &&
              Number.isFinite(face.by) &&
              Number.isFinite(face.cx) &&
              Number.isFinite(face.cy) &&
              Number.isFinite(face.depth),
            `Non-finite projected face for ${from.id}->${to.id} at t=${progress}`,
          );
          assert.ok(
            face.toneIndex === 0 ||
              face.toneIndex === 1 ||
              face.toneIndex === 2 ||
              face.toneIndex === 3,
            `Invalid toneIndex ${face.toneIndex}`,
          );
        }
        for (let slot = 0; slot < 4; slot++) {
          const lm = getProjectedLandmark(buffers, slot);
          assert.ok(
            Number.isFinite(lm.x) && Number.isFinite(lm.y) && Number.isFinite(lm.depth),
            `Non-finite projected landmark #${slot} for ${from.id}->${to.id} at t=${progress}`,
          );
        }
      }
    }
  }

  // 6. Mid-flight interrupted snapshot morphs produce finite corners, landmarks and valid pitch.
  const snapCorners = new Float32Array(triangleCount * 9);
  const snapLandmarks = new Float32Array(12);
  const interruptChains: ReadonlyArray<readonly [FacetShapeId, FacetShapeId, FacetShapeId]> = [
    ["hare", "whale", "boat"],
    ["boat", "crane", "balloon"],
    ["crane", "bear", "hare"],
  ];

  for (const [startId, midId, endId] of interruptChains) {
    const startShape = FACET_SHAPES[startId];
    const midShape = FACET_SHAPES[midId];
    const endShape = FACET_SHAPES[endId];

    copyShapeToBuffers(startShape, snapCorners, snapLandmarks);
    const firstPair = getTrianglePairing(startShape, midShape);
    morphFromSnapshot(
      snapCorners,
      snapLandmarks,
      midShape,
      firstPair,
      0.35,
      buffers.morphed,
      buffers.landmarkMorphed,
    );

    // Interrupt mid-flight and re-pair from live snapshot to endShape.
    snapCorners.set(buffers.morphed);
    snapLandmarks.set(buffers.landmarkMorphed);
    const secondPair = pairSnapshotToShape(snapCorners, endShape);

    for (let step = 0; step <= 12; step++) {
      const t = step / 12;
      const pitchScale = morphPitchScale(t);
      assert.ok(Number.isFinite(pitchScale) && pitchScale > 0 && pitchScale <= 1);
      morphFromSnapshot(
        snapCorners,
        snapLandmarks,
        endShape,
        secondPair,
        t,
        buffers.morphed,
        buffers.landmarkMorphed,
      );
      for (let i = 0; i < buffers.morphed.length; i++) {
        assert.ok(
          Number.isFinite(buffers.morphed[i]),
          `Non-finite corner in interrupted morph ${startId}->${midId}->${endId} at t=${t}`,
        );
      }
      for (let i = 0; i < buffers.landmarkMorphed.length; i++) {
        assert.ok(
          Number.isFinite(buffers.landmarkMorphed[i]),
          `Non-finite landmark in interrupted morph ${startId}->${midId}->${endId} at t=${t}`,
        );
      }
      const { faces } = projectMesh(buffers, {
        yaw: endShape.defaultYaw,
        pitch: 0.14 * pitchScale,
        centerX: 200,
        centerY: 200,
        radius: 120,
      });
      assert.ok(faces.length > 0, `No visible faces in interrupted morph at t=${t}`);
    }
  }
}
