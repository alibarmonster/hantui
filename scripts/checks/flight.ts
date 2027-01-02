import assert from "node:assert/strict";
import {
  BIRD_MASK,
  FLIGHT_STEPS,
  birdMask,
  birdOutline,
  birdPose,
  type BirdHeadPose,
} from "../../src/lib/flight";

/** Assertions for the shared bird-flight helper (`src/lib/flight.ts`). */
export function run(): void {
  assert.equal(FLIGHT_STEPS, 24, "wing-beat cycle must have 24 steps");

  // Step 24 equals step 0 (seamless loop).
  const pose0 = birdPose(0);
  const pose24 = birdPose(24);
  assert.deepEqual(pose24.joints, pose0.joints, "step 24 joints must equal step 0");
  assert.equal(birdOutline(pose24), birdOutline(pose0), "step 24 outline must equal step 0");
  assert.deepEqual(pose24.paths, pose0.paths, "step 24 separate part paths must equal step 0");

  // Joint count stays constant (~14) and contains no NaN across all 24 steps and fractional steps.
  const expectedJointCount = pose0.joints.length;
  assert.ok(
    expectedJointCount >= 12 && expectedJointCount <= 16,
    `expected about 14 joints, got ${expectedJointCount}`,
  );

  let minBodyY = Infinity;
  let maxBodyY = -Infinity;
  let minWingY = Infinity;
  let maxWingY = -Infinity;

  for (let s = 0; s <= FLIGHT_STEPS; s++) {
    const pose = birdPose(s);
    assert.equal(pose.joints.length, expectedJointCount, `joint count changed at step ${s}`);

    for (const joint of pose.joints) {
      assert.ok(Number.isFinite(joint.x) && Number.isFinite(joint.y), `non-finite joint ${joint.id} at step ${s}`);
    }

    assert.ok(Number.isFinite(pose.wingAngle), `non-finite wingAngle at step ${s}`);
    assert.ok(Number.isFinite(pose.anchors.beak.x) && Number.isFinite(pose.anchors.beak.y), `non-finite beak anchor at step ${s}`);
    assert.ok(Number.isFinite(pose.anchors.wingTip.x) && Number.isFinite(pose.anchors.wingTip.y), `non-finite wingTip anchor at step ${s}`);
    assert.ok(Number.isFinite(pose.anchors.tail.x) && Number.isFinite(pose.anchors.tail.y), `non-finite tail anchor at step ${s}`);

    const chest = pose.joints.find((j) => j.id === "chest");
    const nearTip = pose.joints.find((j) => j.id === "nearTip");
    assert.ok(chest && nearTip, "expected chest and nearTip joints");
    minBodyY = Math.min(minBodyY, chest.y);
    maxBodyY = Math.max(maxBodyY, chest.y);
    minWingY = Math.min(minWingY, nearTip.y);
    maxWingY = Math.max(maxWingY, nearTip.y);

    // Outline and separate fills (body, nearWing, farWing) must be non-empty, valid, NaN-free SVG paths.
    const outline = birdOutline(pose);
    assert.ok(outline.length > 20, `outline too short at step ${s}`);
    assert.ok(!outline.includes("NaN") && !outline.includes("Infinity"), `outline has non-finite values at step ${s}`);
    for (const [partName, d] of Object.entries(pose.paths)) {
      assert.ok(d.length > 20, `part path ${partName} too short at step ${s}`);
      assert.ok(!d.includes("NaN") && !d.includes("Infinity"), `part path ${partName} has non-finite values at step ${s}`);
      assert.ok(d.includes("Z"), `part path ${partName} should close with Z at step ${s}`);
    }

    // Mask is never empty and contains both edge and interior stripe classes.
    const cols = 48;
    const rows = 48;
    const mask = birdMask(pose, cols, rows);
    assert.equal(mask.length, cols * rows, `mask size mismatch at step ${s}`);
    let nonZero = 0;
    let edges = 0;
    let stripes = 0;
    for (let i = 0; i < mask.length; i++) {
      const v = mask[i];
      if (v > 0) nonZero++;
      if (v === BIRD_MASK.edge) edges++;
      if (v === BIRD_MASK.stripeLight || v === BIRD_MASK.stripeFine) stripes++;
    }
    assert.ok(nonZero > 40, `mask nearly empty (${nonZero} cells) at step ${s}`);
    assert.ok(edges > 10, `mask missing edge class at step ${s}`);
    assert.ok(stripes > 10, `mask missing interior stripe classes at step ${s}`);
  }

  // Body heaves vertically and wings sweep through a real downstroke and upstroke.
  assert.ok(maxBodyY - minBodyY > 1.2, `body should rise and fall across beat, delta=${maxBodyY - minBodyY}`);
  assert.ok(maxWingY - minWingY > 28, `wingtip should sweep strongly across beat, delta=${maxWingY - minWingY}`);

  // Head poses ("forward", "right", "away", "peek") must be distinct and valid.
  const headPoses: readonly BirdHeadPose[] = ["forward", "right", "away", "peek"];
  const beakPositions = new Set<string>();
  for (const head of headPoses) {
    const pose = birdPose(4, { head });
    assert.equal(pose.joints.length, expectedJointCount, `joint count changed for head=${head}`);
    const beak = pose.anchors.beak;
    assert.ok(Number.isFinite(beak.x) && Number.isFinite(beak.y), `non-finite beak for head=${head}`);
    beakPositions.add(`${beak.x.toFixed(1)},${beak.y.toFixed(1)}`);
  }
  assert.ok(beakPositions.size >= 3, "head poses must visibly move the head/beak");

  // The wing never flattens to a thread between keys, and the drawing stays inside its box.
  const size = 80;
  for (let quarter = 0; quarter < FLIGHT_STEPS * 4; quarter++) {
    const pose = birdPose(quarter / 4, { tilt: -40 });
    const { nearWing, farWing, body, head } = pose.polygons;
    let area = 0;
    for (let i = 0; i < nearWing.length; i++) {
      const a = nearWing[i];
      const b = nearWing[(i + 1) % nearWing.length];
      area += a.x * b.y - b.x * a.y;
    }
    assert.ok(Math.abs(area / 2) > 200, `near wing is a sliver at step ${quarter / 4}`);
    for (const p of [...nearWing, ...farWing, ...body, ...head]) {
      assert.ok(p.x > -1 && p.x < 101 && p.y > -1 && p.y < 101, `outside the box at step ${quarter / 4}`);
    }

    // A turned head keeps its eye and its own outline in front of the wings.
    const away = birdMask(birdPose(quarter / 4, { head: "away", tilt: -40 }), size, size);
    assert.ok(away.includes(BIRD_MASK.eye), `eye lost at step ${quarter / 4}`);
  }

  // Negative and fractional phases wrap cleanly without NaN.
  const neg = birdPose(-6);
  const pos = birdPose(18);
  assert.deepEqual(neg.joints, pos.joints, "negative phase must wrap modulo 24");
  const mid = birdPose(3.5);
  for (const j of mid.joints) {
    assert.ok(Number.isFinite(j.x) && Number.isFinite(j.y), "fractional phase produced non-finite joint");
  }
}
