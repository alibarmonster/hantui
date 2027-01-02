import assert from "node:assert/strict";
import {
  FOLD,
  FOLD_FIELD_GLSL,
  foldClock,
  foldHeight,
  foldLayer,
  foldMarkerPoint,
  foldScene,
  foldStarDistance,
  foldStripShifts,
  type FoldForm,
  type FoldScene,
} from "../../src/lib/fold-field/field";

const FORMS: readonly FoldForm[] = ["bloom", "slope", "cliff"];

/**
 * Turns the scalar-only GLSL of the field into JavaScript. The field is written without vector math
 * so this stays a handful of renames, and what runs here is the code the shader compiles.
 */
function transliterate(glsl: string, uniforms: Record<string, unknown>) {
  const names: string[] = [];
  const body = glsl
    .replace(/\/\/[^\n]*/g, "")
    .replace(/^uniform [^;]+;$/gm, "")
    .replace(/const (?:float|int) (\w+) =/g, "const $1 =")
    .replace(/^(?:float|int) (\w+)\(([^)]*)\)\s*\{/gm, (_, name: string, params: string) => {
      names.push(name);
      return `function ${name}(${params.replace(/\b(?:float|int) /g, "")}) {`;
    })
    .replace(/\b(?:float|int|vec4) (\w+) =/g, "let $1 =")
    .replace(/\bfloat\(/g, "Number(")
    .replace(/\bint\(/g, "Math.trunc(");
  const builtins = `
    const { sin, cos, sqrt, abs, min, max, floor, pow, exp } = Math;
    const atan = (y, x) => Math.atan2(y, x);
    const mod = (x, y) => x - y * Math.floor(x / y);
    const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
    const mix = (a, b, t) => a + (b - a) * t;
    const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  `;
  const factory = new Function(...Object.keys(uniforms), `${builtins}\n${body}\nreturn { ${names.join(", ")} };`) as (...values: unknown[]) => Record<string, (...args: number[]) => number>;
  return factory(...Object.values(uniforms));
}

const vectors = (data: Float32Array) => Array.from({ length: data.length / 4 }, (_, i) => ({ x: data[i * 4], y: data[i * 4 + 1], z: data[i * 4 + 2], w: data[i * 4 + 3] }));

function glslOf(scene: FoldScene, seconds: number) {
  const clock = foldClock(seconds);
  return transliterate(FOLD_FIELD_GLSL, {
    u_wave: vectors(scene.waves),
    u_shape: vectors(scene.shapes),
    u_form: scene.formIndex,
    u_layers: scene.layers,
    u_cycle: clock.cycle,
    u_tau: clock.tau,
  });
}

export function run(): void {
  // The TypeScript field and the GLSL agree at 64 points, for every form.
  for (const form of FORMS) {
    for (const [seed, layers, seconds] of [
      [1, 6, 0],
      [9, 3, 5.5],
      [4, 8, 250.25],
    ]) {
      const scene = foldScene({ form, layers, seed });
      const clock = foldClock(seconds);
      const glsl = glslOf(scene, seconds);
      for (let i = 0; i < 64; i++) {
        const x = ((i % 8) - 3.5) * 0.17 + 0.011;
        const y = (Math.floor(i / 8) - 3.5) * 0.15 - 0.007;
        for (let slot = 0; slot < layers; slot++) {
          const here = foldLayer(scene, slot, x, y, clock);
          const there = glsl.foldLayer(slot, x, y);
          assert.ok(Number.isFinite(here), `${form} layer ${slot} at ${x},${y} is ${here}`);
          assert.ok(Math.abs(here - there) < 1e-6, `${form} layer ${slot} at ${x},${y}: ${here} in TypeScript, ${there} in GLSL`);
        }
        const height = foldHeight(scene, x, y, clock);
        assert.ok(height >= 0 && height <= layers + 1, `height ${height}`);
        if (form === "bloom") assert.ok(Math.abs(foldStarDistance(scene, x, y, clock) - glsl.foldStar(x, y)) < 1e-6, "star");
      }
    }
  }

  // The shared constants are in the GLSL text, not retyped in it.
  assert.ok(FOLD_FIELD_GLSL.includes(`const int FOLD_IDENTITIES = ${FOLD.identities};`));
  assert.ok(FOLD_FIELD_GLSL.includes(`const int FOLD_WAVES = ${FOLD.waves};`));

  // The loop is seamless: one full turn of identities later, the field is the same.
  const loop = FOLD.period * FOLD.identities;
  for (const form of FORMS) {
    const scene = foldScene({ form, layers: 6, seed: 3 });
    for (let slot = 0; slot < 6; slot++) {
      assert.ok(Math.abs(foldLayer(scene, slot, 0.2, -0.1, foldClock(2)) - foldLayer(scene, slot, 0.2, -0.1, foldClock(2 + loop))) < 1e-9);
      // And one period later a layer has moved out by exactly one place.
      if (slot < 5) assert.ok(Math.abs(foldLayer(scene, slot, 0.2, -0.1, foldClock(FOLD.period - 1e-7)) - foldLayer(scene, slot + 1, 0.2, -0.1, foldClock(FOLD.period))) < 1e-5);
    }
  }

  // Markers stay inside the view and are never NaN, including odd input.
  const sizes = [
    [1200, 900],
    [390, 500],
    [900, 320],
    [360, 640],
    [0, 0],
  ];
  for (const form of FORMS) {
    const scene = foldScene({ form, layers: 6, seed: 2 });
    for (const [width, height] of sizes) {
      for (const seconds of [0, 6, 10.5, 11.999, 12, 95.9]) {
        for (const layer of [0, 1, 3, 5, 99, -2, Number.NaN]) {
          for (const angle of [0, 47, 135, 222, 315, -90, 725, Number.NaN]) {
            const point = foldMarkerPoint(scene, { layer, angle }, foldClock(seconds), width, height);
            assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y), `marker ${form} ${layer} ${angle} is NaN`);
            assert.ok(point.x >= 0 && point.x <= Math.max(0, width) && point.y >= 0 && point.y <= Math.max(0, height), `marker ${form} ${layer} ${angle} leaves ${width}x${height}: ${point.x},${point.y}`);
          }
        }
      }
    }
    // A marker moves smoothly through the moment the layers hand over.
    const before = foldMarkerPoint(scene, { layer: 2, angle: 160 }, foldClock(FOLD.period - 1e-4), 1200, 900);
    const after = foldMarkerPoint(scene, { layer: 2, angle: 160 }, foldClock(FOLD.period + 1e-4), 1200, 900);
    assert.ok(Math.hypot(before.x - after.x, before.y - after.y) < 0.5, `marker jumps at the hand-over in ${form}`);
  }

  // Strips: nothing moves when aligned, and zero, one or silly counts are off.
  assert.deepEqual(foldStripShifts({ count: 7, shift: 0.5 }, 1, 0.6, 1).shifts.slice(0, 7), Array.from({ length: 7 }, () => 0));
  assert.equal(foldStripShifts(undefined, 0, 0.6, 1).count, 0);
  assert.equal(foldStripShifts({ count: 1, shift: 1 }, 0, 0.6, 1).count, 0);
  assert.equal(foldStripShifts({ count: Number.NaN, shift: Number.NaN }, Number.NaN, 0.6, 1).count, 0);
  for (const value of foldStripShifts({ count: 400, shift: 9 }, -3, 0.6, 1).shifts) assert.ok(Number.isFinite(value));

  assert.equal(foldClock(Number.NaN).cycle, 0);
}
