import assert from "node:assert/strict";
import { createDotBuffer } from "@/lib/dot-grid";
import {
  CREATURE_SECTIONS,
  computeGapAnchors,
  createNavigator,
  creaturePose,
  dropPoint,
  faceRect,
  layerTiles,
  paintStrips,
  rasterizeCreature,
  stepNavigator,
  type CallAgentState,
  type CallCreatureKind,
  type TileBox,
  type TileLayer,
} from "@/lib/call-creatures";

const KINDS: readonly CallCreatureKind[] = ["fish", "ray", "moth"];
const STATES: readonly CallAgentState[] = ["listening", "noting", "speaking", "idle", "leaving"];

function assertFinite(value: number, label: string) {
  assert.ok(Number.isFinite(value), `expected finite number for ${label}, got ${value}`);
}

function approxEqual(a: number, b: number, eps: number, label: string) {
  assert.ok(Math.abs(a - b) <= eps, `${label}: ${a} !== ${b} (diff ${Math.abs(a - b)})`);
}

/** Assertions for 3D call creatures (`src/lib/call-creatures/`): anatomy, seamless loop, rasterization, and paths. */
export function run(): void {
  assert.equal(CREATURE_SECTIONS, 24, "creature spine must have exactly 24 cross-sections");

  const phases = [-0.5, -0.25, 0, 0.125, 0.25, 0.5, 0.75, 1, 1.37, 2.5];
  const headings = [-Math.PI, -Math.PI / 2, 0, Math.PI / 4, Math.PI / 2, Math.PI, Math.PI * 1.75];
  const levels = [-0.2, 0, 0.35, 0.75, 1, 1.4];

  for (const kind of KINDS) {
    // Seamless swim loop: phase 0 === phase 1, and negative phase wraps modulo 1.
    const pose0 = creaturePose(kind, { phase: 0, heading: 0.35, pitch: 0.1, roll: -0.08, level: 0.5 });
    const pose1 = creaturePose(kind, { phase: 1, heading: 0.35, pitch: 0.1, roll: -0.08, level: 0.5 });
    const poseNeg = creaturePose(kind, { phase: -0.25, heading: 0.6, level: 0.4 });
    const posePos = creaturePose(kind, { phase: 0.75, heading: 0.6, level: 0.4 });

    assert.equal(pose0.sections.length, CREATURE_SECTIONS, `${kind} pose0 section count`);
    assert.equal(pose1.sections.length, CREATURE_SECTIONS, `${kind} pose1 section count`);
    assert.equal(pose0.fins.length, pose1.fins.length, `${kind} fin count changed across loop`);
    assert.ok(pose0.fins.length >= 2, `${kind} must have articulated fins or wings`);
    assert.equal(pose0.eyes.length, 2, `${kind} needs an eye on each side`);

    for (let i = 0; i < CREATURE_SECTIONS; i++) {
      const a = pose0.sections[i];
      const b = pose1.sections[i];
      approxEqual(a.x, b.x, 1e-5, `${kind} loop section[${i}].x`);
      approxEqual(a.y, b.y, 1e-5, `${kind} loop section[${i}].y`);
      approxEqual(a.z, b.z, 1e-5, `${kind} loop section[${i}].z`);
      approxEqual(a.halfWidth, b.halfWidth, 1e-5, `${kind} loop section[${i}].halfWidth`);
      approxEqual(a.halfHeight, b.halfHeight, 1e-5, `${kind} loop section[${i}].halfHeight`);

      const n = poseNeg.sections[i];
      const p = posePos.sections[i];
      approxEqual(n.x, p.x, 1e-5, `${kind} negative phase wrap section[${i}].x`);
      approxEqual(n.y, p.y, 1e-5, `${kind} negative phase wrap section[${i}].y`);
      approxEqual(n.z, p.z, 1e-5, `${kind} negative phase wrap section[${i}].z`);
    }

    // No NaN across any phase, heading, or level; section count always constant.
    for (const phase of phases) {
      for (const heading of headings) {
        for (const level of levels) {
          const pose = creaturePose(kind, { phase, heading, pitch: 0.12, roll: -0.05, level });
          assert.equal(pose.sections.length, CREATURE_SECTIONS, `${kind} section count drifted`);
          for (let i = 0; i < pose.sections.length; i++) {
            const s = pose.sections[i];
            assertFinite(s.x, `${kind}.s[${i}].x`);
            assertFinite(s.y, `${kind}.s[${i}].y`);
            assertFinite(s.z, `${kind}.s[${i}].z`);
            assertFinite(s.tx, `${kind}.s[${i}].tx`);
            assertFinite(s.ty, `${kind}.s[${i}].ty`);
            assertFinite(s.tz, `${kind}.s[${i}].tz`);
            assertFinite(s.rx, `${kind}.s[${i}].rx`);
            assertFinite(s.ry, `${kind}.s[${i}].ry`);
            assertFinite(s.rz, `${kind}.s[${i}].rz`);
            assertFinite(s.ux, `${kind}.s[${i}].ux`);
            assertFinite(s.uy, `${kind}.s[${i}].uy`);
            assertFinite(s.uz, `${kind}.s[${i}].uz`);
            assertFinite(s.halfWidth, `${kind}.s[${i}].halfWidth`);
            assertFinite(s.halfHeight, `${kind}.s[${i}].halfHeight`);
          }
          for (let f = 0; f < pose.fins.length; f++) {
            const fin = pose.fins[f];
            assert.ok(fin.rows >= 2 && fin.cols >= 2, `${kind} fin[${f}] grid too small`);
            assert.equal(fin.points.length, fin.rows * fin.cols * 3, `${kind} fin[${f}] point buffer length`);
            for (let k = 0; k < fin.points.length; k++) {
              assertFinite(fin.points[k], `${kind}.fin[${f}].points[${k}]`);
            }
          }
        }
      }
    }

    // Rasterization produces rich two-color shaded dots with soft size variation and no NaN.
    const cols = 84;
    const rows = 56;
    const buf = createDotBuffer(cols, rows);
    const sidePose = creaturePose(kind, { phase: 0.2, heading: 0, level: 0.6 });
    const statsSide = rasterizeCreature(buf, sidePose, {
      cx: cols / 2,
      cy: rows / 2,
      scale: 24,
      level: 0.6,
    });
    assert.ok(statsSide.drawn > 120, `${kind} side raster too sparse (${statsSide.drawn})`);
    let c1 = 0;
    let c2 = 0;
    let minSize = Infinity;
    let maxSize = 0;
    for (let i = 0; i < buf.color.length; i++) {
      assertFinite(buf.size[i], `${kind} dot size[${i}]`);
      if (buf.color[i] === 1) c1++;
      else if (buf.color[i] === 2) c2++;
      if (buf.color[i] > 0) {
        if (buf.size[i] < minSize) minSize = buf.size[i];
        if (buf.size[i] > maxSize) maxSize = buf.size[i];
      }
    }
    assert.ok(c1 > 40, `${kind} missing primary color dots (${c1})`);
    assert.ok(c2 > 20, `${kind} missing secondary color dots (${c2})`);
    assert.ok(maxSize - minSize > 0.35, `${kind} lacks soft shading size range (${minSize}..${maxSize})`);

    // The strip painter draws one path per color, with joined strips for bright runs.
    const ops = { fills: 0, arcs: 0, rects: 0, bad: 0 };
    const see = (...values: number[]) => {
      if (values.some((v) => !Number.isFinite(v))) ops.bad++;
    };
    paintStrips(
      {
        fillStyle: "",
        beginPath() {},
        moveTo: see,
        arc(x, y, r) {
          ops.arcs++;
          see(x, y, r);
        },
        rect(x, y, w, h) {
          ops.rects++;
          see(x, y, w, h);
        },
        fill() {
          ops.fills++;
        },
      },
      buf,
      { cellWidth: 4, cellHeight: 5, colors: ["#fff", "#f00"] },
    );
    assert.equal(ops.fills, 2, `${kind} paints one path per color`);
    assert.ok(ops.arcs > 100 && ops.rects > 5, `${kind} needs dots and strips (${ops.arcs}, ${ops.rects})`);
    assert.equal(ops.bad, 0, `${kind} painted a non-finite number`);

    // Turning toward the viewer foreshortens the fish spine strongly along screen X.
    if (kind === "fish") {
      let headSwing = 0;
      let tailSwing = 0;
      for (let step = 0; step < 16; step++) {
        const p = creaturePose("fish", { phase: step / 16, heading: 0, level: 0.5 });
        headSwing = Math.max(headSwing, Math.abs(p.sections[1].z));
        tailSwing = Math.max(tailSwing, Math.abs(p.sections[CREATURE_SECTIONS - 1].z));
      }
      assert.ok(tailSwing > headSwing * 2.2, `fish wave must grow toward tail (head=${headSwing}, tail=${tailSwing})`);

      const frontBuf = createDotBuffer(cols, rows);
      const frontPose = creaturePose("fish", { phase: 0.2, heading: Math.PI / 2, level: 0.6 });
      const statsFront = rasterizeCreature(frontBuf, frontPose, {
        cx: cols / 2,
        cy: rows / 2,
        scale: 24,
        level: 0.6,
      });
      const sideWidth = statsSide.maxX - statsSide.minX;
      const frontWidth = statsFront.maxX - statsFront.minX;
      assert.ok(frontWidth < sideWidth * 0.78, `fish front view must foreshorten (front=${frontWidth}, side=${sideWidth})`);
    }
  }

  // Path & gap anchor checks: anchors stay out of tile face centers, and all states run cleanly.
  const tiles: TileBox[] = [
    { id: "p1", x: 56, y: 72, width: 320, height: 200, radius: 16, speaking: true },
    { id: "p2", x: 500, y: 150, width: 320, height: 200, radius: 16, speaking: false },
    { id: "p3", x: 96, y: 340, width: 320, height: 200, radius: 16, speaking: false },
  ];
  const anchors = computeGapAnchors(900, 620, tiles);
  assert.ok(anchors.length >= 3, "must compute at least 3 gap anchors");
  for (const a of anchors) {
    assertFinite(a.x, "anchor.x");
    assertFinite(a.y, "anchor.y");
    for (const t of tiles) {
      const faceLeft = t.x + t.width * 0.22;
      const faceRight = t.x + t.width * 0.78;
      const faceTop = t.y + t.height * 0.14;
      const faceBottom = t.y + t.height * 0.78;
      const insideFace = a.x > faceLeft && a.x < faceRight && a.y > faceTop && a.y < faceBottom;
      assert.equal(insideFace, false, `anchor (${a.x}, ${a.y}) rests on face of tile ${t.id}`);
    }
  }

  // Empty tiles & degenerate stage sizes never throw or emit NaN.
  for (const empty of [computeGapAnchors(0, 0, []), computeGapAnchors(Number.NaN, -4, tiles)]) {
    assert.ok(empty.length >= 1, "empty stage should still return a place");
    for (const a of empty) {
      assertFinite(a.x, "empty anchor.x");
      assertFinite(a.y, "empty anchor.y");
    }
  }
  for (const state of STATES) {
    for (const [list, mobile] of [
      [tiles, false],
      [tiles, true],
      [[], false],
    ] as const) {
      const nav = createNavigator(900, 620, list);
      for (let f = 0; f < 240; f++) {
        stepNavigator(nav, 1 / 30, { state, tiles: list, stageWidth: 900, stageHeight: 620, level: 0.65, holdStill: false, mobile });
        for (const key of ["x", "y", "z", "heading", "pitch", "roll", "phase", "size", "tagOpacity"] as const) {
          assertFinite(nav[key], `nav.${key} (${state})`);
        }
        for (const drop of nav.drops) {
          const at = dropPoint(drop, drop.age);
          assertFinite(at.x, "drop.x");
          assertFinite(at.y, "drop.y");
        }
      }
      if (state === "leaving") {
        assert.ok(nav.tagOpacity < 0.25, `leaving state should fade tag (got ${nav.tagOpacity})`);
        assert.ok(nav.x < 0 || nav.x > 900, `leaving should swim out (x=${nav.x})`);
      } else {
        assert.ok(nav.x > -200 && nav.x < 1100 && nav.y > -100 && nav.y < 720, `${state} stays near the stage`);
      }
      if (state === "noting") assert.ok(nav.landed > 0, "noting lands note dots");
    }
  }

  // A hovered tag holds the creature where it is.
  const held = createNavigator(900, 620, tiles);
  const from = { x: held.x, y: held.y };
  for (let f = 0; f < 60; f++) {
    stepNavigator(held, 1 / 30, { state: "listening", tiles, stageWidth: 900, stageHeight: 620, level: 1, holdStill: true, mobile: false });
  }
  assert.ok(Math.hypot(held.x - from.x, held.y - from.y) < 2, "held creature must not move");

  // Layering: a tile goes in front as soon as the body reaches its face, and always on mobile.
  const layers = new Map<string, TileLayer>();
  const tile = tiles[0];
  const face = faceRect(tile);
  const away = { minX: 700, minY: 500, maxX: 800, maxY: 560 };
  const edge = { minX: tile.x - 40, minY: tile.y, maxX: tile.x + 20, maxY: tile.y + 40 };
  layerTiles(layers, { tiles: [tile], body: away, dotsIn: () => 0, z: 1, mobile: false, dt: 0 });
  layerTiles(layers, { tiles: [tile], body: edge, dotsIn: () => 0, z: 1, mobile: false, dt: 1 / 30 });
  assert.equal(layers.get(tile.id)?.amount, 0, "the creature passes over a tile's edge");
  const onFace = { minX: face.x, minY: face.y, maxX: face.x + 40, maxY: face.y + 40 };
  layerTiles(layers, { tiles: [tile], body: onFace, dotsIn: () => 40, z: 1, mobile: false, dt: 1 / 30 });
  const midway = layers.get(tile.id)?.amount ?? 0;
  assert.ok(midway > 0 && midway < 1, "the change is eased");
  for (let f = 0; f < 20; f++) layerTiles(layers, { tiles: [tile], body: onFace, dotsIn: () => 40, z: 1, mobile: false, dt: 1 / 30 });
  assert.equal(layers.get(tile.id)?.amount, 1, "a face is never covered");
  layerTiles(layers, { tiles: [tile], body: away, dotsIn: () => 0, z: 1, mobile: true, dt: 0 });
  assert.equal(layers.get(tile.id)?.amount, 1, "on mobile every tile is in front");
}
