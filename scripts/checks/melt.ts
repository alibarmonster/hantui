import assert from "node:assert/strict";
import { createMeltSpring, meltGrid, meltNeck, meltRow, meltTab, type MeltCell, type MeltGridOptions } from "../../src/lib/melt";

/** Path data flattened to one polygon per subpath. Understands the absolute M, L, C and Z that melt writes. */
function flatten(d: string): [number, number][][] {
  const polygons: [number, number][][] = [];
  let points: [number, number][] = [];
  for (const [, command, body] of d.matchAll(/([MLCZ])([^MLCZ]*)/g)) {
    const n = (body.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
    if (command === "M") points = [[n[0], n[1]]];
    else if (command === "L") points.push([n[0], n[1]]);
    else if (command === "C") {
      const [x0, y0] = points[points.length - 1];
      for (let step = 1; step <= 16; step++) {
        const t = step / 16;
        const u = 1 - t;
        points.push([
          u * u * u * x0 + 3 * u * u * t * n[0] + 3 * u * t * t * n[2] + t * t * t * n[4],
          u * u * u * y0 + 3 * u * u * t * n[1] + 3 * u * t * t * n[3] + t * t * t * n[5],
        ]);
      }
    } else polygons.push(points);
  }
  return polygons;
}

/** Filled area. Holes run the other way round, so signed areas cancel them. */
function area(d: string): number {
  let total = 0;
  for (const points of flatten(d)) {
    for (let i = 0; i < points.length; i++) {
      const [x0, y0] = points[i];
      const [x1, y1] = points[(i + 1) % points.length];
      total += (x0 * y1 - x1 * y0) / 2;
    }
  }
  return Math.abs(total);
}

const subpaths = (d: string) => (d.match(/M/g) ?? []).length;

/** Every subpath is closed and every number is finite. */
function sound(d: string, label: string): string {
  assert.equal((d.match(/Z/g) ?? []).length, subpaths(d), `${label}: every subpath closes`);
  assert.doesNotMatch(d, /NaN|Infinity|undefined/, `${label}: only finite numbers`);
  return d;
}

const grid: MeltGridOptions = { size: { width: 64, height: 52 }, gap: 4, radius: 15 };
const cells = (...at: [number, number][]): MeltCell[] => at.map(([col, row]) => ({ col, row }));
const draw = (list: MeltCell[], opts: MeltGridOptions = grid) => sound(meltGrid(list, opts), "meltGrid");

/** Largest change in area between two neighboring frames. A pop shows up as a jump. */
function largestStep(frames: number, path: (t: number) => string): number {
  let largest = 0;
  let previous = area(path(0));
  for (let i = 1; i <= frames; i++) {
    const next = area(path(i / frames));
    largest = Math.max(largest, Math.abs(next - previous));
    previous = next;
  }
  return largest;
}

function checkGrid() {
  assert.equal(meltGrid([], grid), "", "no cells, no path");
  assert.equal(subpaths(draw(cells([0, 0], [1, 0]))), 1, "neighbors in a row join");
  assert.equal(subpaths(draw(cells([0, 0], [0, 1]))), 1, "neighbors in a column join");
  assert.equal(subpaths(draw(cells([0, 0], [2, 0]))), 2, "cells apart stay apart");
  assert.equal(subpaths(draw(cells([0, 0], [1, 1]))), 2, "diagonal cells stay apart");
  assert.equal(subpaths(draw(cells([0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [0, 2], [1, 2], [2, 2]))), 2, "a ring of eight has one hole");
  assert.equal(subpaths(draw(cells([0, 0], [1, 0], [0, 1], [1, 1]))), 1, "a block of four leaves no pinhole");
  assert.equal(subpaths(draw(cells([0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]))), 1, "a block of nine is solid");

  // One cell alone is a rounded rectangle: less than the box, more than the box minus its corners.
  const one = area(draw(cells([0, 0])));
  assert.ok(one < 64 * 52 && one > 64 * 52 - 4 * 15 * 15 * 0.25, "a single cell has round corners");
  // The joined pair is wider than two cells, because the gap between them fills.
  assert.ok(area(draw(cells([0, 0], [1, 0]))) > 2 * one + 4 * 52 * 0.9, "the gap between neighbors fills");
  // An L turns its inner corner with a curve, which adds ink compared to the sharp corner.
  const sharp = area(draw(cells([0, 0], [1, 0], [1, 1]), { ...grid, innerRadius: 0 }));
  assert.ok(area(draw(cells([0, 0], [1, 0], [1, 1]))) > sharp + 20, "inner corners are filled with a curve");

  assert.equal(meltGrid([{ col: 0, row: 0, scale: 0 }], grid), "", "a cell at scale 0 is gone");
  assert.equal(meltGrid([{ col: 0, row: 0, scale: Number.NaN }], grid), "", "a bad scale draws nothing");
  assert.equal(meltGrid(cells([0, 0]), { ...grid, size: 0 }), "", "a zero size draws nothing");

  // Joining: the second cell grows in. Apart first, then linked, with no jump on the way.
  const joining = (t: number) => draw([{ col: 0, row: 0 }, { col: 1, row: 0, scale: t * 1.2 }]);
  assert.equal(subpaths(joining(0.3)), 2, "a small drop is still apart");
  assert.equal(subpaths(joining(0.65)), 1, "halfway the neck is open");
  assert.ok(area(joining(0.65)) < area(joining(0.8)), "the neck widens");
  assert.ok(largestStep(600, joining) < 40, "joining never pops");

  // Closing the pinhole in a block of four is gradual too.
  const closing = (t: number) => draw([...cells([0, 0], [1, 0], [0, 1]), { col: 1, row: 1, scale: t }]);
  assert.ok(largestStep(600, closing) < 40, "the fourth cell of a block never pops");

  // Tearing the middle out of three leaves two pieces.
  assert.equal(subpaths(draw([{ col: 0, row: 0 }, { col: 1, row: 0, scale: 0 }, { col: 2, row: 0 }])), 2, "removing the middle tears the row");

  // A free blob that does not link stays a separate shape even right next to a cell.
  const extra = [{ x: 68, y: 0, width: 64, height: 52 }];
  assert.equal(subpaths(draw(cells([0, 0]), { ...grid, extra })), 2, "a free blob stays free");
  assert.equal(subpaths(draw(cells([0, 0]), { ...grid, extra: [{ ...extra[0], link: 1 }] })), 1, "a linking blob melts in");

  // Tearing a cell out of a junction, and clearing a shape, are gradual too.
  const tearing = (t: number) => draw([{ col: 0, row: 0 }, { col: 1, row: 0, scale: 1.2 * (1 - t) }, { col: 2, row: 0 }, { col: 1, row: 1 }]);
  assert.ok(largestStep(900, tearing) < 60, "tearing a junction never pops");
  assert.equal(subpaths(tearing(1)), 3, "the junction tears into three");
  const clearing = (t: number) => draw(cells([0, 0], [1, 0], [1, 1]).map((cell) => ({ ...cell, scale: 1 - t })));
  assert.ok(largestStep(900, clearing) < 80, "clearing never pops");
  assert.equal(subpaths(draw([...cells([0, 0], [1, 0], [0, 1]), { col: 1, row: 1, scale: 0.9 }])), 1, "a nearly full block has no pinholes");

  // Overshoot never fuses cells that only meet at a corner, not even for a frame.
  const popped = (t: number) => draw([{ col: 0, row: 0 }, { col: 1, row: 1, scale: 1.2 * t }]);
  assert.equal(subpaths(popped(1)), 2, "an overshooting diagonal stays apart");
  assert.ok(largestStep(900, popped) < 60, "overshoot beside a diagonal never pops");

  // Custom link strength: 0 keeps two neighbors apart.
  assert.equal(subpaths(draw(cells([0, 0], [1, 0]), { ...grid, link: () => 0 })), 2, "link 0 keeps neighbors apart");
}

function checkRow() {
  const opts = { height: 72, gap: 8, radius: 16 };
  assert.equal(meltRow([], opts), "", "an empty row is an empty path");
  assert.equal(meltRow([0, 0], opts), "", "a row of nothing is an empty path");
  const joined = sound(meltRow([56, 56, 56], opts), "meltRow");
  assert.equal(subpaths(joined), 1, "a row is one shape");
  assert.equal(subpaths(sound(meltRow([56, 56, 56], { ...opts, links: 0 }), "meltRow apart")), 3, "without links the boxes are apart");
  const beads = sound(meltRow([56, 56, 56], { ...opts, links: 0.4 }), "meltRow beads");
  assert.equal(subpaths(beads), 1, "beads hang on one string");
  assert.ok(area(beads) < area(joined), "a bead string has less ink than a solid row");
  assert.ok(largestStep(600, (t) => sound(meltRow([56, 56, 56], { ...opts, links: t }), "meltRow links")) < 40, "a link opens without popping");
  const pinched = sound(meltRow([56, 56, 56], { ...opts, links: 0.4, pinch: 6 }), "meltRow pinch");
  assert.ok(area(pinched) < area(beads), "pinching widens the notches");
  assert.equal(meltRow([56, 56, 56], { ...opts, pinch: 6 }), joined, "a solid row does not pinch");
  const bumped = sound(meltRow([56, 56, 56], { ...opts, bumps: [{ x: 92, width: 30, grow: 5 }] }), "meltRow bump");
  assert.equal(subpaths(bumped), 1);
  assert.ok(area(bumped) > area(joined) + 100, "a bump adds ink");
  assert.equal(subpaths(sound(meltRow([56, 56], { ...opts, scales: [1, 0] }), "meltRow scales")), 1, "a scale of 0 hides a box");
}

function checkNeck() {
  const a = { x: 0, y: 0, width: 80, height: 44 };
  const pill = sound(meltNeck(a, a, 2), "meltNeck zero distance");
  assert.equal(subpaths(pill), 1, "a neck with no distance is one pill");
  const circleCorners = 80 * 44 - (4 - Math.PI) * 22 * 22;
  assert.ok(Math.abs(area(pill) - circleCorners) < 6, "the pill has round ends");

  const far = { ...a, x: 300 };
  assert.equal(subpaths(sound(meltNeck(a, far, 0), "meltNeck cut")), 2, "no thickness, no string");
  const string = sound(meltNeck(a, far, 2), "meltNeck thread");
  assert.equal(subpaths(string), 1, "two blobs on a thread are one shape");
  assert.ok(area(sound(meltNeck(a, far, 10), "meltNeck band")) > area(string), "a thicker band has more ink");
  const full = sound(meltNeck(a, far, 44), "meltNeck full");
  assert.ok(Math.abs(area(full) - (380 * 44 - (4 - Math.PI) * 22 * 22)) < 6, "a full band is one long pill");
  assert.equal(meltNeck(far, a, 2), string, "the order of the blobs does not matter");
  assert.ok(largestStep(900, (t) => sound(meltNeck(a, { ...a, x: 300 * (1 - t) }, 2), "meltNeck approach")) < 40, "two blobs melt together without popping");
  assert.ok(largestStep(900, (t) => sound(meltNeck(a, far, t * 44), "meltNeck thicken")) < 40, "the band thickens without popping");
  assert.ok(largestStep(300, (t) => sound(meltNeck(a, far, t * 3), "meltNeck snap")) < 40, "the thread snaps without popping");
  const down = sound(meltNeck({ x: 0, y: 0, width: 44, height: 44 }, { x: 0, y: 160, width: 44, height: 44 }, 4), "meltNeck vertical");
  assert.equal(subpaths(down), 1, "blobs one above the other join too");
}

function checkTab() {
  const base = { x: 0, y: 100, width: 328, height: 54 };
  const opts = { radius: 20, tabRadius: 14 };
  const tab = (x: number, width: number, height: number) => sound(meltTab(base, { x, y: 100 - height, width, height }, opts), "meltTab");
  const alone = tab(120, 90, 0);
  assert.equal(subpaths(alone), 1, "a tab of no height leaves the bar");
  assert.ok(Math.abs(area(alone) - (328 * 54 - (4 - Math.PI) * 20 * 20)) < 10, "the bar keeps its own radius");
  assert.equal(subpaths(tab(120, 90, 34)), 1, "bar and tab are one outline");
  assert.ok(area(tab(120, 90, 34)) > area(alone) + 90 * 34 * 0.9);
  assert.ok(largestStep(400, (t) => tab(120, 90, t * 120)) < 160, "the tab grows out without popping");
  assert.ok(largestStep(1200, (t) => tab(t * 238, 90, 34)) < 60, "the tab slides, also past the bar's corners, without popping");
  const below = sound(meltTab(base, { x: 40, y: 154, width: 120, height: 80 }, opts), "meltTab below");
  assert.equal(subpaths(below), 1, "a tab can hang below the bar");
}

function checkSpring() {
  const spring = createMeltSpring(0, { overshoot: 0.5 });
  spring.set(1);
  let peak = 0;
  let time = 0;
  while (spring.step(1 / 60) && time < 3) {
    time += 1 / 60;
    peak = Math.max(peak, spring.value);
  }
  assert.equal(spring.value, 1, "the spring lands on its target");
  assert.ok(peak > 1.04 && peak < 1.16, `overshoot 0.5 bulges a little, got ${peak}`);
  assert.ok(time > 0.25 && time < 0.65, `settles in about 420 ms, got ${time}`);
  assert.equal(spring.step(1 / 60), false, "a settled spring sleeps");

  const calm = createMeltSpring(0, { overshoot: 0 });
  calm.set(1);
  let highest = 0;
  for (let i = 0; i < 90; i++) {
    calm.step(1 / 60);
    highest = Math.max(highest, calm.value);
  }
  assert.ok(highest <= 1.001, "overshoot 0 never passes the target");

  const kicked = createMeltSpring(1);
  assert.equal(kicked.step(1 / 60), false);
  kicked.kick(2);
  assert.equal(kicked.step(1 / 60), true, "a kick wakes the spring");
  assert.ok(kicked.value > 1);
  kicked.jump(3);
  assert.equal(kicked.value, 3);
  assert.equal(kicked.step(1 / 60), false);

  const slow = createMeltSpring(0);
  slow.set(1);
  slow.step(5);
  assert.ok(Number.isFinite(slow.value) && Math.abs(slow.value - 1) < 0.01, "a long frame stays stable");
}

export function run(): void {
  checkGrid();
  checkRow();
  checkNeck();
  checkTab();
  checkSpring();
}
