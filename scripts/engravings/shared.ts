/** Light, tone and simple solids shared by the engraved scenes. */

import { add3, cross3, dot3, lerp3, norm3, scale3, sub3, type EngravingEngine, type EngravingGroupName, type Vec3 } from "../../src/lib/hatch";

export interface SolidStyle {
  readonly group: EngravingGroupName;
  readonly bias?: number;
  /** Lay strokes across the member (parallel to the bottom edge) instead of up its sides. */
  readonly across?: boolean;
}

export const EYE: Vec3 = [0, 5, 0];
export const SUN = norm3([-0.66, 0.56, 0.5]);
export const ramp = (v: number) => Math.min(1, Math.max(0, v));
export const darkness = (n: Vec3) => ramp(0.86 - Math.max(0, dot3(n, SUN)) * 1.02);
/** Stroke gap in px for a tone from `0` paper to `1` near black. */
export const gapFor = (tone: number) => 1.25 + 6 * (1 - ramp(tone)) ** 2;

export const mean = (points: readonly Vec3[]): Vec3 =>
  scale3(points.reduce<Vec3>((sum, p) => add3(sum, p), [0, 0, 0]), 1 / points.length);

/** A six-faced solid from a bottom and a top quad, both listed in the same turning order. */
export function solid(engine: EngravingEngine, bottom: readonly Vec3[], top: readonly Vec3[], style: SolidStyle): void {
  const inside = mean([...bottom, ...top]);
  const faces: Vec3[][] = [0, 1, 2, 3].map((i) => [bottom[i], bottom[(i + 1) % 4], top[(i + 1) % 4], top[i]]);
  faces.push([bottom[0], bottom[1], bottom[2], bottom[3]], [top[0], top[1], top[2], top[3]]);
  for (const face of faces) {
    const [a, b, c, d] = face;
    engine.surface((u, v) => lerp3(lerp3(a, b, u), lerp3(d, c, u), v), {
      group: style.group,
      inside,
      hatch: false,
      edges: ["u0", "u1", "v0", "v1"],
    });
    let n = norm3(cross3(sub3(b, a), sub3(d, a)));
    if (dot3(n, sub3(mean(face), inside)) < 0) n = scale3(n, -1);
    if (dot3(n, sub3(EYE, a)) <= 0) continue;
    const tone = ramp(darkness(n) + (style.bias ?? 0));
    const from = engine.project(a);
    const to = engine.project(style.across ? b : d);
    if (!from || !to) continue;
    const angle = (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI + (style.across ? 4 : 0);
    engine.plane(face, { group: style.group, angle, spacing: gapFor(tone), width: 0.45, opacity: 0.5 + tone * 0.4 });
    if (tone > 0.6) engine.plane(face, { group: style.group, angle: angle + 40, spacing: gapFor(tone) * 1.5, width: 0.45, opacity: 0.7, role: "shade" });
  }
}

/** A square-section member from `a` to `b`, tapering from `ra` to `rb`. */
export function beam(engine: EngravingEngine, a: Vec3, b: Vec3, ra: number, rb: number, style: SolidStyle): void {
  const axis = norm3(sub3(b, a));
  const side = norm3(cross3(axis, Math.abs(axis[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]));
  const other = norm3(cross3(axis, side));
  const ring = (center: Vec3, r: number): Vec3[] =>
    [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ].map(([s, o]) => add3(center, add3(scale3(side, s * r), scale3(other, o * r))));
  solid(engine, ring(a, ra), ring(b, rb), { across: true, ...style });
}
