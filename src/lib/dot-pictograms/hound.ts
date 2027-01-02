/**
 * The hound: a spotted pointing dog in a 120 by 60 design box. It walks in from the left,
 * stops, lifts a front paw, straightens its tail and stretches its nose at the target.
 */

import { ACCENT, Art, BASE, clamp01, dither, INK, lerp, LIGHT, smooth, span, type Paint, type Point } from "@/lib/dot-pictograms/art";
import { createRandom } from "@/lib/random";

export interface HoundEnv {
  /** Where the dog points, in design units. */
  targetX: number;
  targetY: number;
}

/** Seconds from stepping in to holding the point. */
export const HOUND_DURATION = 3.2;
const WALK = 2;

/** Coat ticking: small flecks kept at fixed places on the dog. */
const FLECKS: readonly Point[] = (() => {
  const random = createRandom("hound-coat");
  return Array.from({ length: 90 }, () => [random.range(38, 78), random.range(21, 44)] as const);
})();

type Joint = readonly [x: number, y: number, r: number];

const chain = (art: Art, joints: readonly Joint[], paint: Paint) => {
  for (let i = 0; i + 1 < joints.length; i++) {
    const [ax, ay, ar] = joints[i];
    const [bx, by, br] = joints[i + 1];
    art.limb(ax, ay, ar, bx, by, br, paint);
  }
};

export function drawHound(art: Art, t: number, env: HoundEnv) {
  const walk = span(t, 0, WALK);
  // Eases into the stop without slowing to a crawl first.
  const arrived = 1 - (1 - walk) ** 2;
  const dx = lerp(-104, 0, arrived);
  const phase = dx / 5.2;
  const moving = 1 - smooth(span(t, WALK - 0.35, WALK));
  const lift = smooth(span(t, WALK + 0.15, WALK + 0.65));
  const point = smooth(span(t, WALK + 0.05, WALK + 0.9));
  const bob = moving * Math.abs(Math.sin(phase)) * 1.1;

  /** A leg: hip or shoulder, then the joints below it, swung while walking. */
  const leg = (joints: readonly Joint[], offset: number): Joint[] =>
    joints.map(([x, y, r], index) => {
      const reach = index / (joints.length - 1);
      const swing = Math.sin(phase + offset) * 7 * reach * moving;
      const raise = Math.max(0, Math.cos(phase + offset)) * 4 * reach * reach * moving;
      return [x + dx + swing, y - raise - (index === 0 ? bob : 0), r];
    });

  // Ground shadow.
  art.ellipse(55 + dx, 57.6, 30, 1.2, (_x, _y, i, j) => dither(0, INK, 0.5, i, j));

  const dog = new Art(art.buffer.cols, art.buffer.rows, art.scale, art.left, art.top);
  const coat: Paint = LIGHT;
  const farCoat: Paint = (_x, y) => (y > 54.6 ? LIGHT : INK);
  const inside = (paint: Paint): Paint => (x, y, i, j) =>
    dog.buffer.color[j * dog.buffer.cols + i] ? (typeof paint === "number" ? paint : paint(x, y, i, j)) : 0;

  // Far legs sit behind the body, in shade.
  chain(dog, leg([[47, 31, 5.4], [54.5, 40.5, 3.2], [49.5, 47, 2.1], [53, 55, 1.9], [56, 55.8, 1.6]], Math.PI), farCoat);
  chain(dog, leg([[66, 32, 4.6], [65.5, 43, 2.4], [64, 53.5, 1.8], [66.5, 55.8, 1.7]], 0), farCoat);

  // Tail: hangs and swings while walking, then goes stiff and level.
  const wag = Math.sin(phase * 1.4) * 2.4 * moving;
  const tail: Joint[] = [
    [42 + dx, 25.5 - bob, 3.4],
    [29 + dx, lerp(28, 22.4, point) + wag * 0.4 - bob, 2.3],
    [14.5 + dx, lerp(35, 17.6, point) + wag - bob, 1.1],
  ];
  chain(dog, tail, coat);
  // Feathering under the tail.
  dog.poly(
    [[tail[0][0] - 1, tail[0][1] + 2], [tail[1][0] - 2, tail[1][1] + 1], [tail[1][0] + 2, tail[1][1] + 4.4], [tail[1][0] + 5, tail[1][1] + 3], [tail[0][0] - 3, tail[0][1] + 5]],
    coat,
  );

  // Trunk: deep chest, tucked belly, round haunch.
  const y0 = -bob;
  dog.limb(48 + dx, 28.4 + y0, 8, 66 + dx, 29.6 + y0, 10.6, coat);
  dog.ellipse(46.5 + dx, 29 + y0, 9, 8.8, coat);
  dog.ellipse(67 + dx, 29 + y0, 9, 11.2, coat);

  // Neck and head turn together toward the target.
  const pivot: Point = [69 + dx, 26 + y0];
  const aim = Math.max(-0.5, Math.min(0.42, Math.atan2(env.targetY - 17, Math.max(10, env.targetX - 80)))) * point;
  const cos = Math.cos(aim);
  const sin = Math.sin(aim);
  const carry = 1 - point;
  const h = (x: number, y: number): Point => {
    const u = x + dx - pivot[0] - carry * 2.5;
    const v = y + y0 - pivot[1] - carry * 2.5;
    return [pivot[0] + u * cos - v * sin, pivot[1] + u * sin + v * cos];
  };
  const limbAt = (a: Point, ar: number, b: Point, br: number, paint: Paint) => dog.limb(a[0], a[1], ar, b[0], b[1], br, paint);
  limbAt(pivot, 8, h(79.5, 17), 4.8, coat);
  const skull = h(82.5, 15.4);
  dog.ellipse(skull[0], skull[1], 6.6, 5.5, coat, aim);
  limbAt(h(85, 17), 4, h(94.5, 17.6), 2.9, coat);
  dog.poly([h(86, 18), h(96.5, 18), h(95.5, 21), h(89, 21.4)], coat);

  // Near hind leg, set back and braced.
  chain(dog, leg([[44, 30, 6.8], [46.5, 41.5, 3.5], [36, 47.5, 2.2], [33.5, 55, 2], [37, 56, 1.8]], 0), coat);

  // Near front leg: standing while it walks in, then folded up with the paw hanging.
  const front: readonly Joint[] = [
    [70, 32, 5.4],
    [lerp(70.5, 74.5, lift), lerp(43, 40.5, lift), 3],
    [lerp(71.5, 85, lift), lerp(53.5, 41.5, lift), 2.1],
    [lerp(73.5, 83.5, lift), lerp(56, 48.5, lift), 2.2],
  ];
  const near = leg(front, Math.PI);

  // Liver patches over the cream coat.
  const liver: Paint = (_x, y, i, j) => dither(BASE, INK, clamp01((y - 34) / 24), i, j);
  dog.ellipse(53 + dx, 23.5 + y0, 10.5, 6.4, inside(liver), -0.08);
  dog.ellipse(59 + dx, 29 + y0, 5, 4.6, inside(liver), 0.5);
  dog.ellipse(40.5 + dx, 25.5 + y0, 5.4, 4.2, inside(liver), 0.4);
  dog.ellipse(71.5 + dx, 36 + y0, 2.8, 2.4, inside(liver));
  dog.ellipse(tail[0][0] - 2, tail[0][1], 3.6, 2.6, inside(liver), 0.25);
  for (const [fx, fy] of FLECKS) dog.dot(fx + dx, fy + y0, inside(BASE));

  // Head markings: liver mask with a pale blaze down the muzzle.
  const mask = h(81.5, 14.6);
  dog.ellipse(mask[0], mask[1], 5.6, 4.8, inside(BASE), aim);
  limbAt(h(83.5, 10.5), 1.1, h(95, 15.2), 0.9, inside(LIGHT));

  // Shade along the underside, darker the lower the belly goes.
  {
    const { cols, rows, color } = dog.buffer;
    const source = color.slice();
    const depth = Math.max(1, Math.round(2.6 * art.scale));
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const at = j * cols + i;
        if (!source[at]) continue;
        let below = 1;
        while (below <= depth && j + below < rows && source[at + below * cols]) below++;
        if (below <= depth && (j + 0.5 - art.top) / art.scale < 43 && dither(0, 1, 0.7 - (below / depth) * 0.55, i, j)) color[at] = BASE;
      }
    }
  }

  chain(dog, near, coat);
  // A dark seam keeps the front leg apart from the chest and the far leg.
  for (let i = 1; i + 1 < near.length; i++) {
    const [ax, ay, ar] = near[i];
    const [bx, by, br] = near[i + 1];
    dog.line(ax - ar, ay + 0.6, bx - br, by + 0.6, INK);
  }
  dog.ellipse(near[1][0] - 0.4, near[1][1] - 1, 1.6, 1.6, BASE);

  // Ear, eye, nose, lip and collar.
  limbAt(h(79.5, 12.6), 2.8, h(76.5, 22), 3.5, (_x, y, i, j) => dither(BASE, INK, clamp01((y - 19) / 9), i, j));
  const ear = [h(82.4, 11.4), h(80.6, 21), h(78.4, 25.4), h(75, 25.2), h(73.4, 21.6), h(75.6, 14)];
  for (let i = 0; art.scale >= 0.8 && i + 1 < ear.length; i++) dog.line(ear[i][0], ear[i][1], ear[i + 1][0], ear[i + 1][1], INK);
  const eyeAt = h(85.4, 14);
  dog.ellipse(eyeAt[0], eyeAt[1], 1.2, 1.2, INK);
  dog.dot(eyeAt[0] - 0.6, eyeAt[1] - 1.8, LIGHT);
  const nose = h(96.4, 16.8);
  dog.ellipse(nose[0], nose[1], 1.7, 1.6, INK);
  const lipA = h(95, 20.2);
  const lipB = h(90, 20.6);
  dog.line(lipA[0], lipA[1], lipB[0], lipB[1], INK);
  limbAt(h(72.5, 19.4), 1.2, h(77.5, 25.4), 1.2, ACCENT);
  const tag = h(77.6, 27.6);
  dog.ellipse(tag[0], tag[1], 1.4, 1.4, ACCENT);

  dog.extrude(1.4, INK);
  for (let i = 0; i < dog.buffer.color.length; i++) if (dog.buffer.color[i]) art.buffer.color[i] = dog.buffer.color[i];

  // The thing it found.
  const found = span(t, WALK - 0.3, WALK);
  const radius = art.scale < 0.6 ? 3.4 : 2.2;
  art.ellipse(env.targetX, env.targetY, radius * (1 + Math.sin(Math.PI * span(t, WALK, WALK + 0.4)) * 0.5), radius, found < 0.5 ? INK : ACCENT);
  if (t > WALK + 0.9 && art.scale >= 0.6) {
    const ping = span(t, WALK + 0.9, HOUND_DURATION);
    const r = ping < 1 ? 3 + ping * 3.4 : 4.6;
    art.arc(env.targetX, env.targetY, r, r + 0.9, 0, Math.PI * 2, (_x, _y, i, j) => dither(0, ACCENT, 0.5, i, j));
  }
}
