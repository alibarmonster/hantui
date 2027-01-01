import assert from "node:assert/strict";
import { createCamera, project } from "../../src/lib/iso-line";
import {
  isoCirclePath,
  isoFaceTransform,
  solidBox,
  solidKeycap,
  solidPrism,
  solidSlab,
  solidStairs,
  solidVoxel,
  sortSolids,
  tones,
  type SolidFace,
} from "../../src/lib/iso-solid";

function assertValidFaces(faces: readonly SolidFace[], label: string) {
  assert.ok(faces.length > 0, `${label}: expected at least one face`);
  for (const face of faces) {
    assert.ok(face.points.length >= 3, `${label}: face should have at least 3 points`);
    assert.ok(face.d.startsWith("M") && face.d.endsWith("Z"), `${label}: path should start with M and close with Z`);
    assert.ok(!face.d.includes("NaN") && !face.d.includes("Infinity"), `${label}: path contains non-finite value`);
    assert.ok(Number.isFinite(face.depth), `${label}: face depth must be finite`);
    assert.ok(face.fill.length > 0, `${label}: face fill must be non-empty`);
    for (const [x, y] of face.points) {
      assert.ok(Number.isFinite(x) && Number.isFinite(y), `${label}: point coordinates must be finite`);
    }
  }
}

export function run(): void {
  const cam = createCamera({ scale: 1.5, origin: [200, 160] });

  // 1. tones() returns { top, left, right } with three distinct tones
  for (const hex of ["#ffffff", "#d8d5ce", "#2563eb", "#181a20"]) {
    const t = tones(hex);
    assert.ok(typeof t.top === "string" && t.top.length > 0, `tones(${hex}).top`);
    assert.ok(typeof t.left === "string" && t.left.length > 0, `tones(${hex}).left`);
    assert.ok(typeof t.right === "string" && t.right.length > 0, `tones(${hex}).right`);
    assert.notEqual(t.top, t.right, `tones(${hex}) top and right should differ`);
    assert.notEqual(t.left, t.right, `tones(${hex}) left and right should differ`);
  }
  const cssTones = tones("var(--primary)");
  assert.ok(cssTones.top.includes("var(--primary)"));
  assert.ok(cssTones.left.includes("var(--primary)"));
  assert.ok(cssTones.right.includes("var(--primary)"));

  // 2. A box gives three visible faces (top, left, right) and matches iso-line projection
  const boxFaces = solidBox(cam, { center: [0, 0, 12], size: [40, 40, 24], color: "#3b82f6" });
  assert.equal(boxFaces.length, 3, "solidBox should produce 3 visible faces in isometric view");
  assertValidFaces(boxFaces, "solidBox");
  const shades = new Set(boxFaces.map((f) => f.shade));
  assert.deepEqual(shades, new Set(["top", "left", "right"]), "solidBox should include top, left, and right shades");

  // Top face vertices should match iso-line project()
  const topFace = boxFaces.find((f) => f.shade === "top");
  assert.ok(topFace, "top face should exist");
  const expectedCorner = project(cam, [20, 20, 24]);
  assert.ok(
    topFace.points.some(([x, y]) => Math.abs(x - expectedCorner.x) < 0.05 && Math.abs(y - expectedCorner.y) < 0.05),
    "solidBox should share exact projection with iso-line",
  );

  // 3. sortSolids puts a block in front after the block behind it, without mutating input
  const behind = solidBox(cam, { base: [0, 48, 0], size: [40, 40, 100], color: "#94a3b8", tag: "behind" });
  const inFront = solidBox(cam, { base: [0, 0, 0], size: [40, 40, 12], color: "#2563eb", tag: "front" });
  const input: SolidFace[] = [...inFront, ...behind];
  const snapshot = input.map((f) => `${f.tag}:${f.shade}`);

  const sorted = sortSolids(input, cam);
  assert.deepEqual(
    input.map((f) => `${f.tag}:${f.shade}`),
    snapshot,
    "sortSolids must not mutate its input array",
  );
  assert.equal(sorted.length, input.length, "sortSolids must preserve all faces");

  const lastBehindIdx = sorted.findLastIndex((f) => f.tag === "behind");
  const firstFrontIdx = sorted.findIndex((f) => f.tag === "front");
  assert.ok(
    lastBehindIdx < firstFrontIdx,
    `Expected all faces of behind tall block (last=${lastBehindIdx}) before front short block (first=${firstFrontIdx})`,
  );

  // Also test sortSolids with default camera (1 argument)
  const behindX = solidBox(cam, { base: [0, 0, 0], size: [30, 30, 60], color: "#cbd5e1", tag: "back-x" });
  const frontX = solidBox(cam, { base: [36, 0, 0], size: [30, 30, 10], color: "#1d4ed8", tag: "front-x" });
  const sortedDefault = sortSolids([...frontX, ...behindX]);
  assert.ok(
    sortedDefault.findLastIndex((f) => f.tag === "back-x") < sortedDefault.findIndex((f) => f.tag === "front-x"),
    "sortSolids(faces) without camera argument should order +x front block after behind block",
  );

  // 4. Rounded slab, keycap, prism, stairs, voxel all emit valid geometry
  const slabFaces = solidSlab(cam, { base: [0, 0, 0], size: [80, 60, 12], radius: 8, color: "#dbeafe", edge: true });
  assertValidFaces(slabFaces, "solidSlab(rounded)");
  assert.ok(slabFaces.every((f) => f.stroke && (f.strokeWidth ?? 0) > 0), "edge: true should attach hairline strokes");

  const keycapFaces = solidKeycap(cam, { base: [0, 0, 0], size: [42, 42, 16], radius: 6, color: "#93c5fd" });
  assertValidFaces(keycapFaces, "solidKeycap");
  assert.ok(keycapFaces.some((f) => f.shade === "top"), "solidKeycap should have a top face");

  const prismFaces = solidPrism(cam, { base: [0, 0, 0], sides: 6, radius: 24, height: 30, color: "#34d399" });
  assertValidFaces(prismFaces, "solidPrism");

  const stairsFaces = solidStairs(cam, { base: [0, 0, 0], size: [60, 60, 36], steps: 4, color: "#93c5fd" });
  assertValidFaces(stairsFaces, "solidStairs");
  assert.equal(stairsFaces.length, 12, "4-step stairs should have 12 visible faces (3 per step)");

  const voxelFaces = solidVoxel(cam, { at: [1, 2, 0], unit: 16, color: "#f59e0b" });
  assertValidFaces(voxelFaces, "solidVoxel");
  assert.equal(voxelFaces.length, 3, "solidVoxel should emit 3 visible faces");

  // 5. Perspective helpers
  const circle = isoCirclePath(cam, [0, 0, 24], 8, "top");
  assert.ok(circle.startsWith("M") && circle.endsWith("Z") && !circle.includes("NaN"), "isoCirclePath should be valid");
  const tf = isoFaceTransform(cam, [0, 0, 24], [1, 0, 0], [0, 1, 0]);
  assert.ok(tf.startsWith("matrix(") && !tf.includes("NaN"), "isoFaceTransform should return a valid SVG matrix");
}
