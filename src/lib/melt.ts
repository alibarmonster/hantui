/**
 * Melt: rounded shapes that flow into one outline, like drops of ink.
 *
 * Everything here returns SVG path data, computed by geometry (no blur filter), so edges stay sharp
 * at any zoom: the boxes are united into one outline, then every corner of that outline is rounded
 * on its own. Outer corners get `radius`, inner corners get a concave curve of `radius * 0.9`, and
 * holes come out with round corners. Where two corners share an edge that is too short for both,
 * the edge is split between them, so a small step turns into a soft S and no shape ever pops while
 * it animates.
 *
 * Pick the helper by layout:
 * - `meltGrid`  cells of a grid (calendar days, dot matrix), plus free blobs such as a hover drop.
 * - `meltRow`   boxes side by side (code fields): links that thin into beads, and travelling bumps.
 * - `meltNeck`  two blobs on a band (range handles): thread far apart, one pill close together.
 * - `meltTab`   a panel or name tag that grows out of a bar and slides along it.
 *
 * Animating: keep one `createMeltSpring()` per number that moves (a cell's scale, a tab's x or
 * height, a link's thickness), step them all in a single requestAnimationFrame loop while any of
 * them returns true, build the path and write it straight to the DOM. No React state per frame.
 *
 * ```ts
 * const grow = createMeltSpring(0, { overshoot: 0.5 });
 * grow.set(1);
 * const tick = (dt: number) => {
 *   const moving = grow.step(dt);
 *   const d = meltGrid([{ col: 0, row: 0 }, { col: 1, row: 0, scale: grow.value }], { size: 56, gap: 4, radius: 15 });
 *   path.setAttribute("d", d);                 // the ink
 *   label.style.clipPath = `path("${d}")`;     // white text clipped to the ink, same coordinates
 *   return moving;
 * };
 * ```
 *
 * Recipes:
 * - **Code boxes** (`meltRow`): grow a typed box with a spring on `scales[i]` (it starts as a drop
 *   and joins its left neighbor by itself). Wrong code: spring `links` from 1 to about 0.5 with
 *   `pinch: radius * 0.4` for beads on a string, and shake by translating the whole `<path>`.
 *   Checking: move one `bumps` entry along the row. Verified: lerp `xs` and `widths` toward the
 *   middle and `radius` toward `height / 2` for one pill. Pale empty slots are `links: 0`.
 * - **Toolbar** (`meltTab`): the bar is `base`, the name tag or panel is `tab`, placed with
 *   `y: base.y - height` (or `base.y + base.height` below). Spring x, width and height; height 0
 *   sinks it into the bar. Near the bar's ends the sides melt into each other by themselves. Keep
 *   the tab inside the bar's left and right edges.
 * - **Range handles** (`meltNeck`): give both handle pills the same height and pick the band from
 *   their distance yourself, e.g. `thickness = distance < 96 ? height : 2`, then spring it. Blobs
 *   closing in melt into one pill on their own. To stretch a handle backwards, widen its rect.
 * - **White text over the ink**: draw the labels twice and clip the light copy with the same path,
 *   with the SVG and the copy sharing one box so the coordinates match.
 *
 * All paths use absolute `M`, `L`, `C`, `Z` with numbers rounded to 2 decimals (same on server and
 * client) and fill correctly with the default nonzero rule. An empty shape is `""`; use
 * `d ? \`path("${d}")\` : "inset(50%)"` for a clip-path.
 */

/* -------------------------------------------------------------------------------------- types */

/** A box in CSS px. */
export interface MeltRect {
  /** Left edge. */
  x: number;
  /** Top edge. */
  y: number;
  /** Width. Zero or less draws nothing. */
  width: number;
  /** Height. Zero or less draws nothing. */
  height: number;
}

/** A free box added to a grid shape: a hover drop, a dent, a bump. */
export interface MeltBlob extends MeltRect {
  /** Corner radius of this box. Defaults to the grid's `radius`. */
  radius?: number;
  /**
   * How strongly the box melts into cells and other linking blobs next to it, 0 to 1. At 0 it only
   * merges where it overlaps or touches them. @default 0
   */
  link?: number;
}

/** One cell of a grid. */
export interface MeltCell {
  /** Column, from 0. */
  col: number;
  /** Row, from 0. */
  row: number;
  /**
   * Size as a share of the full cell, around its center. 0 is gone, 1 fills the cell, above 1
   * bulges. Neighbors stay apart below about 0.55, then the neck between them opens and is full at
   * 1, so a spring from 0 to 1 grows a drop and melts it into the shape. @default 1
   */
  scale?: number;
  /** Extra px on single sides, to lean or stretch a cell. Negative values pull a side in. */
  grow?: { top?: number; right?: number; bottom?: number; left?: number };
}

export interface MeltGridOptions {
  /** Size of one cell in px, without the gap. A number means square cells. */
  size: number | { width: number; height: number };
  /** Space between cells in px. Joined neighbors fill it. */
  gap: number | { x: number; y: number };
  /** Outer corner radius in px. */
  radius: number;
  /** Radius of the concave inner corners. @default radius * 0.9 */
  innerRadius?: number;
  /** Share of a cell's scale above 1 that is drawn, 0 to 1. 0 keeps cells inside their slot. @default 1 */
  overshoot?: number;
  /** Left of column 0 in px. @default 0 */
  x?: number;
  /** Top of row 0 in px. @default 0 */
  y?: number;
  /** Thickness of the join between two neighboring cells, 0 to 1, to keep some of them apart. Called for neighbors only. @default 1 */
  link?: (a: MeltCell, b: MeltCell) => number;
  /** Free boxes united with the cells. */
  extra?: readonly MeltBlob[];
}

export interface MeltRowOptions {
  /** Height of every box in px. */
  height: number;
  /** Space between the slots in px. @default 0 */
  gap?: number;
  /** Outer corner radius in px. */
  radius: number;
  /** Radius of the concave inner corners. @default radius * 0.9 */
  innerRadius?: number;
  /** Left of the first slot. @default 0 */
  x?: number;
  /** Top of the row. @default 0 */
  y?: number;
  /** Left edge of each slot, to move boxes yourself (for example to pull them into one pill). Missing entries are laid out in order. */
  xs?: readonly number[];
  /** Size of each box as a share of its slot, around the slot center: 0 hides it, above 1 bulges. @default 1 */
  scales?: readonly number[];
  /**
   * Thickness of the join after each box, as a share of the box height: one number for all, or one
   * per pair. 1 is one solid shape, about 0.4 is beads on a string, 0 is apart. @default 1
   */
  links?: number | readonly number[];
  /**
   * Px each facing side pulls in as its link thins, so beads get room for a round notch. At 1 the
   * link is solid and nothing moves. About `radius * 0.4` suits a string of beads. @default 0
   */
  pinch?: number;
  /** Humps that swell the top and bottom edge: `x` is the center, `grow` the px added above and below. */
  bumps?: readonly { x: number; width: number; grow: number; radius?: number }[];
}

export interface MeltNeckOptions {
  /** Corner radius of the two blobs. Half their height (the default) makes pills with flared necks. */
  radius?: number;
  /** How far the neck flares along the band, in px. @default 0.6 * the blob height */
  flare?: number;
}

export interface MeltTabOptions {
  /** Corner radius of the base bar. */
  radius: number;
  /** Corner radius of the tab. @default radius */
  tabRadius?: number;
  /** Radius of the concave corners where the tab leaves the bar. @default tabRadius * 0.9 */
  innerRadius?: number;
}

export interface MeltSpringOptions {
  /** How far past its target the value swings: 0 none, 1 about 20% of the jump. @default 0.5 */
  overshoot?: number;
  /** Seconds until the swing has settled. @default 0.42 */
  settle?: number;
  /** Distance from the target at which the spring snaps to it and sleeps, in the value's own unit. Use about 0.1 for px. @default 0.004 */
  rest?: number;
}

/** A number on a spring. Read `value`; call `step` once per frame while it returns true. */
export interface MeltSpring {
  /** Current value. May pass the target while it swings. */
  readonly value: number;
  /** Where it is heading, also while a delay runs. */
  readonly target: number;
  /** Head to a new target, keeping the current speed, after `delay` seconds. */
  set(target: number, delay?: number): void;
  /** Be there now, standing still. */
  jump(value: number): void;
  /** Add speed (units per second), to make a resting value bulge and settle. */
  kick(velocity: number): void;
  /** Advance by `dt` seconds. Returns false once at rest. */
  step(dt: number): boolean;
}

/* ------------------------------------------------------------------------------------- outline */

/** A box on its way into the union: corners, convex radius and concave radius. */
interface Piece {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  r: number;
  f: number;
}

/** Cubic that draws a quarter circle (or a quarter ellipse). */
const K = 0.5523;
/** Headings in screen coordinates: east, south, west, north. */
const DX = [1, 0, -1, 0] as const;
const DY = [0, 1, 0, -1] as const;

const round = (v: number) => {
  const rounded = Math.round(v * 100) / 100;
  return rounded === 0 ? 0 : rounded;
};
const clamp01 = (v: number) => (v > 0 ? (v < 1 ? v : 1) : 0);
const smooth = (v: number) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};
const finite = (v: number) => (Number.isFinite(v) ? v : 0);

/** Sorted distinct values. */
function axis(values: number[]): number[] {
  values.sort((a, b) => a - b);
  return values.filter((v, i) => i === 0 || v !== values[i - 1]);
}

/** A straight run of the outline and the radii its two end corners would like. */
interface Run {
  dir: number;
  /** Start point. */
  x: number;
  y: number;
  length: number;
  headR: number;
  headF: number;
  tailR: number;
  tailF: number;
}

/** Right turn, straight on, left turn. */
const TURNS = [1, 0, 3] as const;

/** Scratch for the side radii, kept between calls so a redraw every frame allocates little. */
let scratch = { convex: new Float64Array(0), concave: new Float64Array(0) };
/** The scratch arrays with their first `size` entries zeroed. */
function buffers(size: number) {
  if (scratch.convex.length < size) scratch = { convex: new Float64Array(size * 2), concave: new Float64Array(size * 2) };
  scratch.convex.fill(0, 0, size);
  scratch.concave.fill(0, 0, size);
  return scratch;
}

/** Unites the boxes and returns the outline with every corner rounded. */
function outline(input: readonly Piece[]): string {
  const pieces: Piece[] = [];
  for (const p of input) {
    const piece = { x0: round(p.x0), y0: round(p.y0), x1: round(p.x1), y1: round(p.y1), r: Math.max(0, finite(p.r)), f: Math.max(0, finite(p.f)) };
    if (Number.isFinite(piece.x0 + piece.y0 + piece.x1 + piece.y1) && piece.x1 > piece.x0 && piece.y1 > piece.y0) pieces.push(piece);
  }
  if (!pieces.length) return "";

  // Cut the plane along every box edge, then each small tile is either ink or not.
  const xs = axis(pieces.flatMap((p) => [p.x0, p.x1]));
  const ys = axis(pieces.flatMap((p) => [p.y0, p.y1]));
  const columns = xs.length - 1;
  const rows = ys.length - 1;
  const ink = new Uint8Array(columns * rows);
  // Radii of the box side lying on each side of a tile: top, right, bottom, left.
  const { convex, concave } = buffers(columns * rows * 4);
  const xAt = new Map(xs.map((v, i) => [v, i]));
  const yAt = new Map(ys.map((v, i) => [v, i]));
  const tag = (i: number, j: number, side: number, p: Piece) => {
    const k = (j * columns + i) * 4 + side;
    if (p.r > convex[k]) convex[k] = p.r;
    if (p.f > concave[k]) concave[k] = p.f;
  };
  for (const p of pieces) {
    const i0 = xAt.get(p.x0)!;
    const i1 = xAt.get(p.x1)!;
    const j0 = yAt.get(p.y0)!;
    const j1 = yAt.get(p.y1)!;
    for (let j = j0; j < j1; j++) {
      ink.fill(1, j * columns + i0, j * columns + i1);
      tag(i0, j, 3, p);
      tag(i1 - 1, j, 1, p);
    }
    for (let i = i0; i < i1; i++) {
      tag(i, j0, 0, p);
      tag(i, j1 - 1, 2, p);
    }
  }

  // The outline runs along tile sides with ink on the right: side 0 (top) heads east, 1 south,
  // 2 west, 3 north. A side is on it when it belongs to an inked tile and the tile across is empty.
  const open = new Uint8Array(columns * rows);
  for (let j = 0, t = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++, t++) {
      if (!ink[t]) continue;
      open[t] =
        (j > 0 && ink[t - columns] ? 0 : 1) | (i < columns - 1 && ink[t + 1] ? 0 : 2) | (j < rows - 1 && ink[t + columns] ? 0 : 4) | (i > 0 && ink[t - 1] ? 0 : 8);
    }
  }

  let d = "";
  for (let first = 0; first < open.length * 4; first++) {
    let tile = first >> 2;
    let dir = first & 3;
    if (!(open[tile] & (1 << dir))) continue;
    const runs: Run[] = [];
    let i = tile % columns;
    let j = (tile - i) / columns;
    // The vertex the side starts at.
    let vi = dir === 1 || dir === 2 ? i + 1 : i;
    let vj = dir >= 2 ? j + 1 : j;
    for (;;) {
      open[tile] &= ~(1 << dir);
      const length = dir % 2 === 0 ? xs[i + 1] - xs[i] : ys[j + 1] - ys[j];
      const r = convex[tile * 4 + dir];
      const f = concave[tile * 4 + dir];
      const last = runs[runs.length - 1];
      if (last && last.dir === dir) {
        last.length += length;
        last.tailR = r;
        last.tailF = f;
      } else {
        runs.push({ dir, x: xs[vi], y: ys[vj], length, headR: r, headF: f, tailR: r, tailF: f });
      }
      vi += DX[dir];
      vj += DY[dir];
      // Turn right first, so two tiles that only touch at a point stay separate loops.
      let found = false;
      for (const turn of TURNS) {
        const way = (dir + turn) % 4;
        const ti = way === 0 || way === 3 ? vi : vi - 1;
        const tj = way < 2 ? vj : vj - 1;
        if (ti < 0 || tj < 0 || ti >= columns || tj >= rows || !(open[tj * columns + ti] & (1 << way))) continue;
        i = ti;
        j = tj;
        tile = tj * columns + ti;
        dir = way;
        found = true;
        break;
      }
      if (!found) break;
    }
    // The walk may have started in the middle of a side.
    if (runs.length > 1 && runs[0].dir === runs[runs.length - 1].dir) {
      const head = runs.pop()!;
      runs[0] = { ...head, length: head.length + runs[0].length, tailR: runs[0].tailR, tailF: runs[0].tailF };
    }
    d += roundLoop(runs);
  }
  return d;
}

/** Rounds every corner of one closed rectilinear loop. */
function roundLoop(runs: Run[]): string {
  const n = runs.length;
  if (n < 4) return "";
  // Corner k sits at the start of run k.
  const turnsOut = runs.map((run, k) => (run.dir - runs[(k + n - 1) % n].dir + 4) % 4 === 1);
  const wanted = runs.map((run, k) => {
    const before = runs[(k + n - 1) % n];
    return turnsOut[k] ? Math.min(before.tailR, run.headR) : Math.min(before.tailF, run.headF);
  });
  // A hairline step (an outer and an inner corner almost on top of each other) barely exists: its
  // corners ask for little room beside it, and the curves at the far ends may push it along. So a
  // shape with a step closing to nothing arrives at the shape without it, with no jump. Two hairlines
  // in a row are a nub instead, which the rule below folds away.
  const limit = runs.map((_, k) => (wanted[k] + wanted[(k + 1) % n]) * 0.05);
  const grown = runs.map((run, k) => (limit[k] > 0 ? smooth(run.length / limit[k]) : 1));
  const solid = grown.map((own, k) => (turnsOut[k] === turnsOut[(k + 1) % n] ? 1 : 1 - (1 - own) * grown[(k + n - 1) % n] * grown[(k + 1) % n]));
  // What the two corners of side k ask of it: the one it starts at and the one it ends at.
  const head = (k: number) => wanted[k % n] * solid[(k + n - 1) % n];
  const tail = (k: number) => wanted[(k + 1) % n] * solid[(k + 1) % n];
  solid.forEach((weight, k) => {
    if (weight === 1) return;
    const a = runs[(k + n - 1) % n];
    const b = runs[(k + 1) % n];
    const forward = Math.max(0, Math.min(head(k + n - 1) - a.length, (1 - weight) * b.length));
    const back = Math.max(0, Math.min(tail(k + 1) - b.length, (1 - weight) * a.length));
    const moved = forward - back;
    a.length += moved;
    b.length -= moved;
    for (const run of [runs[k], b]) {
      run.x += DX[a.dir] * moved;
      run.y += DY[a.dir] * moved;
    }
  });
  const leaving = new Array<number>(n);
  const arriving = new Array<number>(n);
  for (let k = 0; k < n; k++) {
    const need = head(k) + tail(k);
    const share = need > runs[k].length ? Math.max(0, runs[k].length) / need : 1;
    leaving[k] = head(k) * share;
    arriving[(k + 1) % n] = tail(k) * share;
  }

  const corners: Corner[] = runs.map((run, k) => ({
    x: run.x,
    y: run.y,
    inward: runs[(k + n - 1) % n].dir,
    out: run.dir,
    arrive: arriving[k],
    leave: leaving[k],
    radius: wanted[k],
  }));
  const at = (k: number) => corners[k % n];
  const length = (k: number) => runs[k % n].length;
  const outer = (c: Corner) => (c.out - c.inward + 4) % 4 === 1;
  const taken = new Array<boolean>(n).fill(false);
  const claim = (k: number, size: number) => {
    for (let i = 0; i < size; i++) if (taken[(k + i) % n]) return false;
    for (let i = 0; i < size; i++) taken[(k + i) % n] = true;
    return true;
  };

  // A corner of a shrinking box poking out between its two joins: in, out, in, around short sides.
  const nubs = corners.map((c, k) => {
    const tip = at(k + 1);
    if (outer(c) || !outer(tip) || outer(at(k + 2))) return 0;
    // A join that is only a hairline has almost no curve of its own, and folds almost nothing.
    const joined = smooth(c.radius / (tip.radius * 0.6)) * smooth(at(k + 2).radius / (tip.radius * 0.6));
    const fold = joined * (1 - smooth(Math.max(length(k), length(k + 1)) / (tip.radius * 1.6)));
    return fold > 0 && claim(k, 3) ? fold : 0;
  });
  // A short side between an outer and an inner corner: a neck still opening, a bulge, or a tab close
  // to the end of its bar. The shortest sides choose first.
  const steps = new Array<boolean>(n).fill(false);
  corners
    .map((c, k) => ({ k, fits: outer(c) !== outer(at(k + 1)) && length(k) < c.radius + at(k + 1).radius }))
    .filter((pair) => pair.fits)
    .sort((a, b) => length(a.k) - length(b.k))
    .forEach(({ k }) => {
      steps[k] = claim(k, 2);
    });
  // Start the loop on a corner that is not in the middle of a group.
  const inside = (k: number) => nubs[(k + n - 1) % n] > 0 || nubs[(k + n - 2) % n] > 0 || steps[(k + n - 1) % n];
  let from = 0;
  while (from < n && inside(from)) from++;

  let pen: Point = { x: 0, y: 0 };
  let d = "";
  const line = (to: Point) => {
    if (!d) d = `M${pair(to)}`;
    else if (round(to.x) !== round(pen.x) || round(to.y) !== round(pen.y)) d += `L${pair(to)}`;
    pen = to;
  };
  const curve = ([c1, c2, to]: Cubic) => {
    if (Math.abs(to.x - pen.x) > 0.005 || Math.abs(to.y - pen.y) > 0.005) d += `C${pair(c1)} ${pair(c2)} ${pair(to)}`;
    pen = to;
  };
  for (let m = 0; m < n; ) {
    const k = (from + m) % n;
    const c = corners[k];
    if (nubs[k] > 0) {
      const [tip, last] = [at(k + 1), at(k + 2)];
      const join = c.inward % 2 === 1 ? { x: c.x, y: last.y } : { x: last.x, y: c.y };
      const prev = at(k + n - 1);
      const next = at(k + 3);
      const room = Math.min(length(k + n - 1) - prev.leave + length(k + 1), length(k + 2) - next.arrive + length(k));
      const radius = Math.max(0, Math.min(c.radius, room));
      const folded = { ...join, inward: c.inward, out: last.out, arrive: radius, leave: radius, radius };
      const parts = thirds(before(folded), quarter(folded));
      const nub = [quarter(c), quarter(tip), quarter(last)];
      line(blend(before(c), before(folded), nubs[k]));
      for (let i = 0; i < 3; i++) curve([blend(nub[i][0], parts[i][0], nubs[k]), blend(nub[i][1], parts[i][1], nubs[k]), blend(nub[i][2], parts[i][2], nubs[k])]);
      m += 3;
      continue;
    }
    line(before(c));
    if (steps[k]) {
      const next = at(k + 1);
      for (const part of half(before(c), after(next), c.inward % 2 === 0, smooth(length(k) / (c.radius + next.radius)), quarter(c), quarter(next))) curve(part);
      m += 2;
      continue;
    }
    curve(quarter(c));
    m += 1;
  }
  return `${d}Z`;
}

/** One cubic cut into three equal spans of its parameter, as the same curve. */
function thirds(start: Point, [c1, c2, end]: Cubic): [Cubic, Cubic, Cubic] {
  const cut = (p0: Point, p1: Point, p2: Point, p3: Point, t: number) => {
    const a = blend(p0, p1, t);
    const b = blend(p1, p2, t);
    const c = blend(p2, p3, t);
    const ab = blend(a, b, t);
    const bc = blend(b, c, t);
    const m = blend(ab, bc, t);
    return { left: [a, ab, m] as Cubic, right: [bc, c, p3] as Cubic };
  };
  const one = cut(start, c1, c2, end, 1 / 3);
  const two = cut(one.left[2], one.right[0], one.right[1], one.right[2], 1 / 2);
  return [one.left, two.left, two.right];
}

interface Point {
  x: number;
  y: number;
}

interface Corner extends Point {
  inward: number;
  out: number;
  /** Tangent lengths on the side before and after the corner. */
  arrive: number;
  leave: number;
  radius: number;
}

type Cubic = [c1: Point, c2: Point, to: Point];

const pair = (p: Point) => `${round(p.x)} ${round(p.y)}`;
const toward = (p: Point, dir: number, length: number): Point => ({ x: p.x + DX[dir] * length, y: p.y + DY[dir] * length });
const blend = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const before = (c: Corner) => toward(c, c.inward, -c.arrive);
const after = (c: Corner) => toward(c, c.out, c.leave);
/** The rounded corner walked forward. */
const quarter = (c: Corner): Cubic => [toward(c, c.inward, -c.arrive * (1 - K)), toward(c, c.out, c.leave * (1 - K)), after(c)];

/**
 * Two corners on a short side, from `start` to `end`: at depth 1 their quarter circles, at depth 0 one
 * smooth S split in two, so both shapes can be blended. `flat` means the S starts out horizontally.
 */
function half(start: Point, end: Point, flat: boolean, deep: number, a: Cubic, b: Cubic): [Cubic, Cubic] {
  const c1 = flat ? { x: (start.x + end.x) / 2, y: start.y } : { x: start.x, y: (start.y + end.y) / 2 };
  const c2 = flat ? { x: (start.x + end.x) / 2, y: end.y } : { x: end.x, y: (start.y + end.y) / 2 };
  const mix = (p: number, q: number, r: number, s: number): Point => ({
    x: (p * start.x + q * c1.x + r * c2.x + s * end.x) / (p + q + r + s),
    y: (p * start.y + q * c1.y + r * c2.y + s * end.y) / (p + q + r + s),
  });
  const center = mix(1, 3, 3, 1);
  const first: Cubic = [mix(1, 1, 0, 0), mix(1, 2, 1, 0), center];
  const second: Cubic = [mix(0, 1, 2, 1), mix(0, 0, 1, 1), end];
  return [
    [blend(first[0], a[0], deep), blend(first[1], a[1], deep), blend(first[2], a[2], deep)],
    [blend(second[0], b[0], deep), blend(second[1], b[1], deep), blend(second[2], b[2], deep)],
  ];
}

/**
 * The band between two boxes that face each other, `share` (0 to 1) of the side they overlap on. Boxes
 * that already overlap get a band with no area: it draws nothing, but still tells where the join runs.
 */
function bridge(a: Piece, b: Piece, share: number, reachX: number, reachY: number): Piece | null {
  if (!(share > 0)) return null;
  const overlapY = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  const overlapX = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const between = (overlap: number) => {
    const thickness = overlap * Math.min(1, share);
    return { thickness, f: Math.min(Math.max(a.f, b.f), thickness * 2.5), r: Math.min(a.r, b.r) };
  };
  if (overlapY > 0) {
    const [left, right] = a.x0 <= b.x0 ? [a, b] : [b, a];
    const gap = right.x0 - left.x1;
    if (gap > reachX) return null;
    const { thickness, f, r } = between(overlapY);
    const middle = (Math.max(a.y0, b.y0) + Math.min(a.y1, b.y1)) / 2;
    return { x0: left.x1, x1: right.x0, y0: middle - thickness / 2, y1: middle + thickness / 2, r, f };
  }
  if (overlapX > 0) {
    const [top, bottom] = a.y0 <= b.y0 ? [a, b] : [b, a];
    const gap = bottom.y0 - top.y1;
    if (gap > reachY) return null;
    const { thickness, f, r } = between(overlapX);
    const middle = (Math.max(a.x0, b.x0) + Math.min(a.x1, b.x1)) / 2;
    return { x0: middle - thickness / 2, x1: middle + thickness / 2, y0: top.y1, y1: bottom.y0, r, f };
  }
  return null;
}

/** How ready a box is to join its neighbors at a given scale: apart while small, fully joined at 1. */
const presence = (scale: number) => {
  const t = clamp01((Math.min(1, scale) - 0.6) / 0.4);
  // Quick to open, so a hairline never lingers, and easing into the full side.
  return t * (2 - t);
};

/* ---------------------------------------------------------------------------------------- grid */

/**
 * One path for the chosen cells of a grid. Neighbors in a row or column melt together, a block of
 * four closes the pinhole in its middle, and diagonal cells stay apart.
 */
export function meltGrid(cells: readonly MeltCell[], opts: MeltGridOptions): string {
  const { width, height } = typeof opts.size === "number" ? { width: opts.size, height: opts.size } : opts.size;
  const { x: gapX, y: gapY } = typeof opts.gap === "number" ? { x: opts.gap, y: opts.gap } : opts.gap;
  const r = opts.radius;
  const f = opts.innerRadius ?? r * 0.9;
  const over = clamp01(opts.overshoot ?? 1);
  const pieces: Piece[] = [];
  const linking: { piece: Piece; share: number; cell: MeltCell | null }[] = [];

  if (width > 0 && height > 0) {
    for (const cell of cells) {
      const scale = Math.max(0, finite(cell.scale ?? 1));
      if (!(scale > 0.001)) continue;
      const shown = scale > 1 ? 1 + (scale - 1) * over : scale;
      const cx = (opts.x ?? 0) + cell.col * (width + gapX) + width / 2;
      const cy = (opts.y ?? 0) + cell.row * (height + gapY) + height / 2;
      const piece: Piece = {
        x0: cx - (width * shown) / 2 - finite(cell.grow?.left ?? 0),
        y0: cy - (height * shown) / 2 - finite(cell.grow?.top ?? 0),
        x1: cx + (width * shown) / 2 + finite(cell.grow?.right ?? 0),
        y1: cy + (height * shown) / 2 + finite(cell.grow?.bottom ?? 0),
        r,
        f,
      };
      pieces.push(piece);
      linking.push({ piece, share: presence(scale), cell });
    }
  }
  // Overshoot never fuses two cells that only meet at a corner: both pull their facing sides back by
  // as much as it takes to stay apart, which starts at nothing.
  for (let i = 0; i < linking.length; i++) {
    for (let j = i + 1; j < linking.length; j++) {
      const a = linking[i];
      const b = linking[j];
      if (!a.cell || !b.cell || Math.abs(a.cell.col - b.cell.col) !== 1 || Math.abs(a.cell.row - b.cell.row) !== 1) continue;
      const [left, right] = a.cell.col < b.cell.col ? [a.piece, b.piece] : [b.piece, a.piece];
      const [top, bottom] = a.cell.row < b.cell.row ? [a.piece, b.piece] : [b.piece, a.piece];
      const over = Math.min(left.x1 - right.x0, top.y1 - bottom.y0) + 0.5;
      if (!(over > 0)) continue;
      left.x1 -= over / 2;
      right.x0 += over / 2;
      top.y1 -= over / 2;
      bottom.y0 += over / 2;
    }
  }
  for (const blob of opts.extra ?? []) {
    if (!(blob.width > 0 && blob.height > 0)) continue;
    const piece: Piece = { x0: blob.x, y0: blob.y, x1: blob.x + blob.width, y1: blob.y + blob.height, r: blob.radius ?? r, f };
    pieces.push(piece);
    if (blob.link) linking.push({ piece, share: clamp01(blob.link), cell: null });
  }

  // Far enough for a shrunken neighbor, too short to skip a whole cell.
  const reachX = gapX + Math.max(0, width) * 0.5;
  const reachY = gapY + Math.max(0, height) * 0.5;
  const shares = new Map<string, number>();
  const bands = new Map<string, Piece>();
  const at = new Map<string, Piece>();
  const key = (col: number, row: number) => `${col},${row}`;
  for (const item of linking) if (item.cell) at.set(key(item.cell.col, item.cell.row), item.piece);
  for (let i = 0; i < linking.length; i++) {
    const a = linking[i];
    for (let j = i + 1; j < linking.length; j++) {
      const b = linking[j];
      // Only cells side by side or one above the other join; diagonals never do.
      if (a.cell && b.cell && Math.abs(a.cell.col - b.cell.col) + Math.abs(a.cell.row - b.cell.row) > 1.5) continue;
      let share = Math.min(a.share, b.share);
      if (a.cell && b.cell && opts.link) share *= clamp01(opts.link(a.cell, b.cell));
      const band = bridge(a.piece, b.piece, share, reachX, reachY);
      if (a.cell && b.cell) {
        const pair = `${key(a.cell.col, a.cell.row)}|${key(b.cell.col, b.cell.row)}`;
        shares.set(pair, share);
        shares.set(pair.split("|").reverse().join("|"), share);
        if (band) bands.set(pair, band).set(pair.split("|").reverse().join("|"), band);
      }
      if (band) pieces.push(band);
    }
  }

  // Four joined cells leave a small hole in their middle. Close it from all sides as the joins fill.
  for (const item of linking) {
    if (!item.cell) continue;
    const { col, row } = item.cell;
    const keys = [key(col, row), key(col + 1, row), key(col, row + 1), key(col + 1, row + 1)];
    const [a, b, c, d] = keys.map((k) => at.get(k));
    if (!a || !b || !c || !d) continue;
    const share = (from: number, to: number) => shares.get(`${keys[from]}|${keys[to]}`) ?? 0;
    const closed = smooth((Math.min(share(0, 1), share(2, 3), share(0, 2), share(1, 3)) - 0.55) / 0.35);
    if (!(closed > 0)) continue;
    // A join is missing where two cells already overlap; their own edge bounds the hole then.
    const band = (from: number, to: number) => bands.get(`${keys[from]}|${keys[to]}`);
    const left = round(band(0, 2)?.x1 ?? Math.min(a.x1, c.x1));
    const right = round(band(1, 3)?.x0 ?? Math.max(b.x0, d.x0));
    const top = round(band(0, 1)?.y1 ?? Math.min(a.y1, b.y1));
    const bottom = round(band(2, 3)?.y0 ?? Math.max(c.y0, d.y0));
    if (right <= left || bottom <= top) continue;
    const midX = round((left + right) / 2);
    const midY = round((top + bottom) / 2);
    const inLeft = closed === 1 ? midX : left + (midX - left) * closed;
    const inRight = closed === 1 ? midX : right - (right - midX) * closed;
    const inTop = closed === 1 ? midY : top + (midY - top) * closed;
    const inBottom = closed === 1 ? midY : bottom - (bottom - midY) * closed;
    const plug = (x0: number, y0: number, x1: number, y1: number) => pieces.push({ x0, y0, x1, y1, r, f });
    plug(left - 0.5, top - 0.5, inLeft, bottom + 0.5);
    plug(inRight, top - 0.5, right + 0.5, bottom + 0.5);
    plug(left - 0.5, top - 0.5, right + 0.5, inTop);
    plug(left - 0.5, inBottom, right + 0.5, bottom + 0.5);
  }

  // Where a cell joins one neighbor beside it and one above or below, carry their edges into the
  // corner as the joins fill, so a cell that is not full size yet leaves no keyhole there.
  for (const item of linking) {
    if (!item.cell) continue;
    const { col, row } = item.cell;
    const here = key(col, row);
    const x = (item.piece.x0 + item.piece.x1) / 2;
    const y = (item.piece.y0 + item.piece.y1) / 2;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      const beside = key(col + sx, row);
      const stacked = key(col, row + sy);
      const h = at.get(beside);
      const v = at.get(stacked);
      const across = bands.get(`${here}|${beside}`);
      const down = bands.get(`${here}|${stacked}`);
      if (!h || !v || !across || !down) continue;
      const full = smooth((Math.min(shares.get(`${here}|${beside}`) ?? 0, shares.get(`${here}|${stacked}`) ?? 0) - 0.5) / 0.5);
      if (!(full > 0)) continue;
      const from = sy > 0 ? across.y1 : across.y0;
      const reachedY = from + ((sy > 0 ? h.y1 : h.y0) - from) * full;
      const side = sx > 0 ? down.x1 : down.x0;
      const reachedX = side + ((sx > 0 ? v.x1 : v.x0) - side) * full;
      const web = (x0: number, y0: number, x1: number, y1: number) => pieces.push({ x0: Math.min(x0, x1), y0: Math.min(y0, y1), x1: Math.max(x0, x1), y1: Math.max(y0, y1), r, f });
      web(sx > 0 ? h.x0 : h.x1, y, x, reachedY);
      web(x, sy > 0 ? v.y0 : v.y1, reachedX, y);
    }
  }

  return outline(pieces);
}

/* ----------------------------------------------------------------------------------------- row */

/**
 * One path for boxes side by side, `widths` wide each. A width or scale of 0 leaves the slot empty.
 * `links` thins the join between two boxes, from solid down to beads on a string.
 */
export function meltRow(widths: readonly number[], opts: MeltRowOptions): string {
  const r = opts.radius;
  const f = opts.innerRadius ?? r * 0.9;
  const gap = opts.gap ?? 0;
  const top = opts.y ?? 0;
  const pieces: Piece[] = [];
  const boxes: ({ piece: Piece; share: number } | null)[] = [];
  let cursor = opts.x ?? 0;
  const linkAfter = (i: number) => clamp01(typeof opts.links === "number" ? opts.links : (opts.links?.[i] ?? 1));
  widths.forEach((width, i) => {
    const slot = opts.xs?.[i] ?? cursor;
    cursor = slot + Math.max(0, finite(width)) + gap;
    const scale = Math.max(0, finite(opts.scales?.[i] ?? 1));
    if (!(width > 0) || !(scale > 0.001) || !(opts.height > 0)) {
      boxes.push(null);
      return;
    }
    const cx = slot + width / 2;
    const cy = top + opts.height / 2;
    const pinch = Math.max(0, finite(opts.pinch ?? 0));
    const inLeft = i > 0 && widths[i - 1] > 0 ? pinch * (1 - linkAfter(i - 1)) : 0;
    const inRight = widths[i + 1] > 0 ? pinch * (1 - linkAfter(i)) : 0;
    const piece = { x0: cx - (width * scale) / 2 + inLeft, x1: cx + (width * scale) / 2 - inRight, y0: cy - (opts.height * scale) / 2, y1: cy + (opts.height * scale) / 2, r, f };
    pieces.push(piece);
    boxes.push({ piece, share: presence(scale) });
  });
  if (!pieces.length) return "";
  const first = Math.min(...pieces.map((p) => p.x0));
  const last = Math.max(...pieces.map((p) => p.x1));
  for (let i = 0; i + 1 < boxes.length; i++) {
    const a = boxes[i];
    const b = boxes[i + 1];
    if (!a || !b) continue;
    const band = bridge(a.piece, b.piece, linkAfter(i) * Math.min(a.share, b.share), Number.POSITIVE_INFINITY, 0);
    if (band) pieces.push(band);
  }
  for (const bump of opts.bumps ?? []) {
    if (!(bump.grow > 0)) continue;
    pieces.push({
      x0: Math.max(first, bump.x - bump.width / 2),
      x1: Math.min(last, bump.x + bump.width / 2),
      y0: top - bump.grow,
      y1: top + opts.height + bump.grow,
      r: bump.radius ?? r,
      f,
    });
  }
  return outline(pieces);
}

/* ---------------------------------------------------------------------------------------- neck */

/** A rounded box as one closed path. */
function capsule(x: number, y: number, width: number, height: number, radius: number): string {
  return outline([{ x0: x, y0: y, x1: x + width, y1: y + height, r: radius, f: radius }]);
}

/**
 * Two blobs joined by a band `thickness` px thick, with ends that flare into it. Blobs side by side
 * or one above the other; give them the same size across the band. Far apart the band is a thread,
 * and as the blobs close in they melt into one pill. A thickness of 0 leaves them apart, and a
 * thickness of the full height gives one long pill.
 */
export function meltNeck(a: MeltRect, b: MeltRect, thickness: number, opts: MeltNeckOptions = {}): string {
  if (!(a.width > 0 && a.height > 0 && b.width > 0 && b.height > 0)) return "";
  const vertical = Math.abs(b.y + b.height / 2 - (a.y + a.height / 2)) > Math.abs(b.x + b.width / 2 - (a.x + a.width / 2));
  // Work sideways; a vertical pair is turned on its side and the result turned back.
  const turn = (rect: MeltRect): MeltRect => (vertical ? { x: rect.y, y: rect.x, width: rect.height, height: rect.width } : rect);
  const [p, q] = [turn(a), turn(b)].sort((m, n) => m.x + m.width / 2 - (n.x + n.width / 2));
  const top = Math.min(p.y, q.y);
  const height = Math.max(p.y + p.height, q.y + q.height) - top;
  const gap = q.x - (p.x + p.width);
  const flare = Math.max(0, opts.flare ?? height * 0.6);
  const cap = (rect: MeltRect) => Math.max(0, Math.min(opts.radius ?? height / 2, rect.width / 2, height / 2));
  const rp = cap(p);
  const rq = cap(q);

  let band = Math.max(0, Math.min(height, finite(thickness)));
  const solid = Math.min(1, band / 2);
  if (flare > 0) band += (height - band) * smooth(1 - gap / flare) * solid;

  let d: string;
  if (gap <= 0 || band >= height - 0.01) {
    const right = Math.max(p.x + p.width, q.x + q.width);
    d = capsule(p.x, top, right - p.x, height, gap <= 0 ? Math.max(rp, rq) : rp);
  } else if (band <= 0.005) {
    d = capsule(p.x, top, p.width, height, rp) + capsule(q.x, top, q.width, height, rq);
  } else if (Math.min(rp, rq) < height / 2 - 0.5) {
    // Rounded boxes keep their straight sides: unite them with a straight band.
    const cy = top + height / 2;
    const r = Math.min(rp, rq);
    d = outline([
      { x0: p.x, y0: top, x1: p.x + p.width, y1: top + height, r, f: r * 0.9 },
      { x0: q.x, y0: top, x1: q.x + q.width, y1: top + height, r, f: r * 0.9 },
      { x0: p.x + p.width, y0: cy - band / 2, x1: q.x, y1: cy + band / 2, r, f: Math.min(r * 0.9, band * 0.8) },
    ]);
  } else {
    d = flared(p, q, top, height, band, Math.min(flare * solid, gap / 2), rp, rq, solid);
  }
  return vertical ? d.replace(/(-?[\d.]+) (-?[\d.]+)/g, "$2 $1") : d;
}

/** Two pills whose facing ends pour into the band along an S curve. */
function flared(p: MeltRect, q: MeltRect, top: number, height: number, band: number, reach: number, rp: number, rq: number, solid: number): string {
  const bottom = top + height;
  const cy = top + height / 2;
  const drop = (height - band) / 2;
  const pr = p.x + p.width;
  const ql = q.x;
  const qr = q.x + q.width;
  const pt = (x: number, y: number) => `${round(x)} ${round(y)}`;
  const mix = (a: number, b: number) => a + (b - a) * solid;
  // Controls of the S from a cap's top (`edge`, toward `out`) to the band: a quarter circle when there is no band.
  const s = (edge: number, out: number, r: number, side: 1 | -1) => {
    const flat = side === 1 ? top : bottom;
    const inner = cy - side * (band / 2);
    const start = { x: edge - out * r, y: flat };
    const end = { x: edge + out * reach, y: inner };
    const c1 = { x: start.x + out * r * mix(K, 0.62), y: flat };
    const c2 = { x: mix(end.x, end.x - out * (r + reach) * 0.48), y: mix(inner - side * K * drop, inner) };
    return { start, c1, c2, end };
  };
  const down = s(pr, 1, rp, 1);
  const up = s(ql, -1, rq, 1);
  const upBottom = s(ql, -1, rq, -1);
  const downBottom = s(pr, 1, rp, -1);
  const cp = rp * K;
  const cq = rq * K;
  return (
    `M${pt(p.x + rp, top)}L${pt(down.start.x, top)}` +
    `C${pt(down.c1.x, down.c1.y)} ${pt(down.c2.x, down.c2.y)} ${pt(down.end.x, down.end.y)}` +
    `L${pt(up.end.x, up.end.y)}` +
    `C${pt(up.c2.x, up.c2.y)} ${pt(up.c1.x, up.c1.y)} ${pt(up.start.x, up.start.y)}` +
    `L${pt(qr - rq, top)}C${pt(qr - rq + cq, top)} ${pt(qr, top + rq - cq)} ${pt(qr, top + rq)}` +
    `L${pt(qr, bottom - rq)}C${pt(qr, bottom - rq + cq)} ${pt(qr - rq + cq, bottom)} ${pt(qr - rq, bottom)}` +
    `L${pt(upBottom.start.x, bottom)}` +
    `C${pt(upBottom.c1.x, upBottom.c1.y)} ${pt(upBottom.c2.x, upBottom.c2.y)} ${pt(upBottom.end.x, upBottom.end.y)}` +
    `L${pt(downBottom.end.x, downBottom.end.y)}` +
    `C${pt(downBottom.c2.x, downBottom.c2.y)} ${pt(downBottom.c1.x, downBottom.c1.y)} ${pt(downBottom.start.x, downBottom.start.y)}` +
    `L${pt(p.x + rp, bottom)}C${pt(p.x + rp - cp, bottom)} ${pt(p.x, bottom - rp + cp)} ${pt(p.x, bottom - rp)}` +
    `L${pt(p.x, top + rp)}C${pt(p.x, top + rp - cp)} ${pt(p.x + rp - cp, top)} ${pt(p.x + rp, top)}Z`
  );
}

/* ----------------------------------------------------------------------------------------- tab */

/**
 * A bar with a panel or name tag growing out of it, as one outline. Place `tab` against the top or
 * bottom edge of `base` and animate its x, width and height: at height 0 only the bar is left, and
 * near the bar's ends the sides run straight into each other. A tab that does not reach the bar is
 * drawn on its own.
 */
export function meltTab(base: MeltRect, tab: MeltRect, opts: MeltTabOptions): string {
  const r = opts.radius;
  const tabRadius = opts.tabRadius ?? r;
  const f = opts.innerRadius ?? tabRadius * 0.9;
  const bar: Piece = { x0: base.x, y0: base.y, x1: base.x + base.width, y1: base.y + base.height, r, f };
  const panel: Piece = { x0: tab.x, y0: tab.y, x1: tab.x + tab.width, y1: tab.y + tab.height, r: tabRadius, f };
  if (!(tab.width > 0 && tab.height > 0)) return outline([bar]);
  // Close hairline gaps left by rounding.
  if (Math.abs(panel.y1 - bar.y0) < 0.5) panel.y1 = bar.y0;
  if (Math.abs(panel.y0 - bar.y1) < 0.5) panel.y0 = bar.y1;
  return outline([bar, panel]);
}

/* -------------------------------------------------------------------------------------- spring */

/** A damped spring that settles in about 420 ms. It is exact for any frame length, so slow frames cannot blow it up. */
export function createMeltSpring(initial = 0, opts: MeltSpringOptions = {}): MeltSpring {
  const peak = clamp01(opts.overshoot ?? 0.5) * 0.2;
  const zeta = peak > 0 ? -Math.log(peak) / Math.hypot(Math.PI, Math.log(peak)) : 1;
  const settle = Math.max(0.05, opts.settle ?? 0.42);
  const omega = zeta < 1 ? 4 / (zeta * settle) : 5.8 / settle;
  const rest = opts.rest ?? 0.004;

  let value = finite(initial);
  let velocity = 0;
  let target = value;
  let next = value;
  let wait = 0;

  return {
    get value() {
      return value;
    },
    get target() {
      return next;
    },
    set(to, delay = 0) {
      next = finite(to);
      wait = Math.max(0, delay);
      if (wait === 0) target = next;
    },
    jump(to) {
      value = target = next = finite(to);
      velocity = 0;
      wait = 0;
    },
    kick(speed) {
      velocity += finite(speed);
    },
    step(dt) {
      const time = Math.max(0, finite(dt));
      if (wait > 0) {
        wait = Math.max(0, wait - time);
        if (wait === 0) target = next;
      }
      const y = value - target;
      if (y === 0 && velocity === 0) return wait > 0;
      const decay = Math.exp(-zeta * omega * time);
      let moved: number;
      if (zeta < 1) {
        const damped = omega * Math.sqrt(1 - zeta * zeta);
        const cos = Math.cos(damped * time);
        const sin = Math.sin(damped * time);
        moved = decay * (y * cos + ((velocity + zeta * omega * y) / damped) * sin);
        velocity = decay * (velocity * cos - ((omega * omega * y + zeta * omega * velocity) / damped) * sin);
      } else {
        const slope = velocity + omega * y;
        moved = decay * (y + slope * time);
        velocity = decay * (velocity - omega * slope * time);
      }
      value = target + moved;
      if (Math.abs(moved) < rest && Math.abs(velocity) < rest * omega) {
        value = target;
        velocity = 0;
        return wait > 0;
      }
      return true;
    },
  };
}
