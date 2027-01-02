import assert from "node:assert/strict";
import { printMode, type Gray, type PrintMode } from "../../src/lib/render-modes";

const MODES: readonly PrintMode[] = ["bayer", "noise", "solid", "edges", "blocks", "lines"];

function makeUniform(width: number, height: number, value: number): Gray {
  const data = new Float32Array(width * height);
  data.fill(value);
  return { width, height, data };
}

function makeRamp(width: number, height: number): Gray {
  const data = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const gx = x / Math.max(1, width - 1);
      const gy = y / Math.max(1, height - 1);
      const ring = Math.hypot(gx - 0.5, gy - 0.5) < 0.28 ? 0.92 : 0.12;
      data[y * width + x] = gx * 0.55 + gy * 0.2 + ring * 0.25;
    }
  }
  return { width, height, data };
}

/** Verifies render-modes length preservation, uniform stability, determinism, and ink bounds. */
export function run(): void {
  const width = 32;
  const height = 24;
  const total = width * height;
  const black = makeUniform(width, height, 0);
  const white = makeUniform(width, height, 1);
  const ramp = makeRamp(width, height);

  for (const mode of MODES) {
    for (const levels of [2, 3] as const) {
      // Same length in and out, valid ink indices.
      const out = printMode(ramp, mode, { levels, seed: 42 });
      assert.equal(out.length, total, `${mode} (levels=${levels}) must preserve length`);
      for (let i = 0; i < out.length; i++) {
        assert.ok(out[i] >= 0 && out[i] < levels, `${mode} value ${out[i]} out of [0, ${levels - 1}]`);
      }

      // All-black and all-white stay uniform in every mode.
      const outBlack = printMode(black, mode, { levels, seed: 42 });
      const outWhite = printMode(white, mode, { levels, seed: 42 });
      assert.equal(outBlack.length, total, `${mode} black length mismatch`);
      assert.equal(outWhite.length, total, `${mode} white length mismatch`);
      const firstBlack = outBlack[0];
      const firstWhite = outWhite[0];
      for (let i = 1; i < total; i++) {
        assert.equal(outBlack[i], firstBlack, `${mode} (levels=${levels}) all-black must stay uniform`);
        assert.equal(outWhite[i], firstWhite, `${mode} (levels=${levels}) all-white must stay uniform`);
      }

      // Same seed gives identical output.
      const repeat = printMode(ramp, mode, { levels, seed: 42 });
      assert.deepEqual(out, repeat, `${mode} (levels=${levels}) must be deterministic for the same seed`);
    }
  }

  // Different seeds must produce different noise output on a textured source.
  const noiseA = printMode(ramp, "noise", { levels: 3, seed: 11 });
  const noiseB = printMode(ramp, "noise", { levels: 3, seed: 99 });
  assert.notDeepEqual(noiseA, noiseB, "noise mode should vary with seed");

  // Empty source returns empty output without crashing.
  const empty = printMode({ width: 0, height: 0, data: new Float32Array(0) }, "bayer");
  assert.equal(empty.length, 0, "empty input should return empty output");
}
