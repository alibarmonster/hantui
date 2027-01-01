import assert from "node:assert/strict";
import { createDotBuffer, DotModel, dissolveOrder, dotText, functionSource, imageSource, spriteSource, type DotBuffer, type DotSource } from "@/lib/dot-grid";

function read(source: DotSource, t = 0): DotBuffer {
  const out = createDotBuffer(source.cols, source.rows);
  source.read(out, t);
  return out;
}

const rowsOf = (buffer: DotBuffer, chars: string) =>
  Array.from({ length: buffer.rows }, (_, y) => Array.from({ length: buffer.cols }, (_, x) => chars[buffer.color[y * buffer.cols + x]]).join(""));

function settleAll(model: DotModel) {
  let frames = 0;
  while (model.step(1 / 60)) {
    assert.ok(++frames < 600, "the grid never settled");
  }
  return frames;
}

/** Assertions for the shared dot grid: sources, settle, dissolve order and scatter. */
export function run(): void {
  const art = [".aa.", "abba", ".aa."];
  const sprite = spriteSource(art, { a: 1, b: 2 });
  assert.deepEqual([sprite.cols, sprite.rows, sprite.frames], [4, 3, 1]);
  assert.deepEqual(rowsOf(read(sprite), ".ab"), art, "a sprite source round-trips");

  const two = spriteSource([["1."], [".2"]]);
  assert.deepEqual(rowsOf(read(two, 1), ".12"), [".2"]);
  assert.deepEqual(rowsOf(read(two, 2), ".12"), ["1."], "frames wrap");

  assert.deepEqual(rowsOf(read(functionSource(3, 1, (x) => x)), ".ab"), [".ab"]);
  const pixels = { width: 2, height: 1, data: new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 255, 255]) };
  assert.deepEqual([...read(imageSource(pixels, { cols: 2, rows: 1, colors: ["#0000ff", "#ff0000"] })).color], [2, 1]);

  const time = dotText("2:41");
  assert.equal(time.rows, 7);
  assert.ok(time.cols > 15 && read(time).color.some((c) => c === 1));
  assert.equal(dotText("").cols, 0);

  assert.deepEqual([...dissolveOrder(50, 7)], [...dissolveOrder(50, 7)], "the same seed gives the same order");
  assert.notDeepEqual([...dissolveOrder(50, 7)], [...dissolveOrder(50, 8)]);

  const grid = new DotModel(8, 6);
  grid.set(sprite, { x: 2, y: 1 });
  const dots = grid.count();
  assert.equal(dots, 8);
  assert.equal(grid.step(1 / 60), false, "a set picture is already settled");

  grid.dissolve(1, { seed: 3 });
  assert.equal(grid.count(), 0, "dissolve at 1 leaves no dots");
  grid.dissolve(0);
  assert.equal(grid.count(), dots);
  grid.dissolve(1, { duration: 0.2 });
  assert.ok(grid.step(0.05));
  settleAll(grid);
  assert.equal(grid.count(), 0);
  grid.dissolve(0);

  grid.settle(sprite, { x: 0, y: 3, travel: true });
  assert.ok(grid.step(1 / 60), "settle moves");
  // Interrupt halfway: no dot may jump.
  for (let i = 0; i < 12; i++) grid.step(1 / 60);
  const where = () => {
    const out: string[] = [];
    for (let i = 0; i < grid.length; i++) if (grid.isShown(i)) out.push(`${(i % grid.cols) + grid.ox[i]},${Math.floor(i / grid.cols) + grid.oy[i]}`);
    return out.map((p) => p.split(",").map((v) => Number(v).toFixed(2)).join(",")).sort();
  };
  const before = where();
  grid.settle(sprite, { x: 2, y: 1, travel: true });
  const after = where();
  assert.equal(after.length, before.length);
  assert.deepEqual(after, before, "an interrupted travel starts from where the dots are");
  settleAll(grid);
  assert.equal(grid.step(1 / 60), false, "step returns false once settled");
  assert.equal(grid.count(), dots);
  assert.ok(grid.ox.every((v) => v === 0) && grid.oy.every((v) => v === 0));

  grid.settle(dotText("!"), { duration: 0.3 });
  settleAll(grid);
  assert.equal(grid.count(), read(dotText("!")).color.slice(0, 6).filter(Boolean).length, "vanished dots are gone");

  grid.set(sprite);
  grid.scatter({ seed: 2, distance: 5 });
  assert.ok(grid.step(0.3));
  assert.ok(grid.ox.some((v) => Math.abs(v) > 0.5), "scatter throws dots off");
  settleAll(grid);
  assert.ok(grid.ox.every((v) => v === 0) && grid.count() === 8, "and they come back");

  grid.settle(dotText("1"), { travel: true });
  grid.finish();
  assert.equal(grid.busy, false);

  const empty = new DotModel(0, 0);
  empty.set(sprite);
  empty.settle(sprite, { travel: true });
  empty.scatter();
  empty.dissolve(1);
  assert.equal(empty.step(1), false);
  assert.equal(empty.count(), 0);
}
