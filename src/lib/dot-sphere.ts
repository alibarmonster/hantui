/**
 * Unit-sphere point generation, rotation and screen projection for dotted spheres and particle
 * lenses. All loops operate on caller-owned `Float32Array` buffers of packed `[x, y, z]` triples,
 * so animating 2,000+ points allocates nothing per frame.
 */

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/**
 * Generates `count` evenly distributed points on the unit sphere using a Fibonacci spiral.
 * Deterministic and free of pole clumping: returns a packed `Float32Array` of length `count * 3`
 * (`[x0, y0, z0, ...]`). Non-positive or non-finite counts return an empty array; `count === 1`
 * returns `(1, 0, 0)` without `NaN`.
 */
export function fibonacciSphere(count: number): Float32Array {
  const n = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  const out = new Float32Array(n * 3);
  if (n === 0) return out;

  for (let i = 0; i < n; i++) {
    // Midpoint latitude stays strictly inside (-1, 1), avoiding 0/0 when n === 1 and pole collapse.
    const y = 1 - ((i + 0.5) / n) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = GOLDEN_ANGLE * i;
    const offset = i * 3;
    out[offset] = Math.cos(theta) * r;
    out[offset + 1] = y;
    out[offset + 2] = Math.sin(theta) * r;
  }

  return out;
}

/**
 * Rotates packed `[x, y, z]` triples from `input` into `output` with angles in radians.
 * Applies right-handed rotation around Y (`yaw`, turning `+z` toward `+x`), then X (`pitch`),
 * then Z (`roll`).
 *
 * `input` and `output` may safely be the same `Float32Array` for in-place rotation, though for
 * long-running animations it is better to keep an untouched base buffer so float32 rounding does
 * not drift. Only whole triples fitting inside both buffers are processed.
 */
export function rotate(
  input: Float32Array,
  output: Float32Array,
  yaw: number,
  pitch = 0,
  roll = 0,
): void {
  const len = Math.floor(Math.min(input.length, output.length) / 3) * 3;
  if (len === 0) return;

  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);

  // R = Rz(roll) * Rx(pitch) * Ry(yaw), matching DottedGlobe when roll is 0.
  const r10 = sp * sy;
  const r11 = cp;
  const r12 = -sp * cy;

  const m00 = cr * cy - sr * r10;
  const m01 = -sr * r11;
  const m02 = cr * sy - sr * r12;
  const m10 = sr * cy + cr * r10;
  const m11 = cr * r11;
  const m12 = sr * sy + cr * r12;
  const m20 = -cp * sy;
  const m21 = sp;
  const m22 = cp * cy;

  for (let i = 0; i < len; i += 3) {
    const x = input[i];
    const y = input[i + 1];
    const z = input[i + 2];
    output[i] = m00 * x + m01 * y + m02 * z;
    output[i + 1] = m10 * x + m11 * y + m12 * z;
    output[i + 2] = m20 * x + m21 * y + m22 * z;
  }
}

/**
 * Projects packed `[x, y, z]` triples from `points` into `[screenX, screenY, depth]` triples in
 * `output`, centered at `(centerX, centerY)` with sphere `radius` in the same units. Y is flipped
 * so `+y` points up in 3D and down on screen.
 *
 * `depth` is the rotated `z` coordinate (`+1` closest to the viewer, `0` at the silhouette, `-1`
 * farthest on the unit sphere), left un-clamped for shading and dot sizing even when points are
 * displaced off the shell.
 *
 * `perspective` is the inverse camera distance (`1 / distance`): `0` (default) is orthographic,
 * while values like `0.2`–`0.45` add gentle-to-strong foreshortening via `radius / (1 - z * p)`.
 * Clamped to `[0, 0.9]` (non-finite values become `0`), with the denominator floored at `0.1` so
 * displaced points never invert or divide by zero. `points` and `output` may be the same array.
 */
export function project(
  points: Float32Array,
  output: Float32Array,
  centerX: number,
  centerY: number,
  radius: number,
  perspective = 0,
): void {
  const len = Math.floor(Math.min(points.length, output.length) / 3) * 3;
  if (len === 0) return;

  const p = Number.isFinite(perspective) ? Math.min(0.9, Math.max(0, perspective)) : 0;

  if (p === 0) {
    for (let i = 0; i < len; i += 3) {
      const x = points[i];
      const y = points[i + 1];
      const z = points[i + 2];
      output[i] = centerX + x * radius;
      output[i + 1] = centerY - y * radius;
      output[i + 2] = z;
    }
    return;
  }

  for (let i = 0; i < len; i += 3) {
    const x = points[i];
    const y = points[i + 1];
    const z = points[i + 2];
    const denom = 1 - z * p;
    const scale = radius / (denom > 0.1 ? denom : 0.1);
    output[i] = centerX + x * scale;
    output[i + 1] = centerY - y * scale;
    output[i + 2] = z;
  }
}
