/**
 * The moving side of the mosaic bloom: a dot grid holds the still picture, and a second canvas
 * draws only the marks that are on their way (growing in, looping, or carrying a new question).
 * It also lifts petals and steers the thin line to the card. Browser only; no React.
 */

import { observeTheme } from "@/lib/color";
import { createDotGrid, MARK_ID, type DotGrid, type DotSource } from "@/lib/dot-grid";
import { runCanvasLoop } from "@/lib/glyph/canvas-loop";
import { resolveCanvasColors } from "@/lib/glyph/glyph-atlas";
import {
  BLOOM_HEART,
  BLOOM_PETALS,
  buildBloom,
  PART_CLOUD,
  PART_HEART,
  PART_LEAF,
  PART_SEPAL,
  PART_STEM,
  type BloomFlower,
  type BloomScene,
} from "@/lib/mosaic-bloom/flower";
import { spring } from "@/lib/motion";
import { createRandom } from "@/lib/random";

export interface BloomSettings {
  /** Which flower is growing. */
  flower: BloomFlower;
  /** 0 bud, 1 full flower. */
  progress: number;
  /** Cell size in CSS px on wide layouts. */
  cell: number;
  /** Seed of the cloud and the flight paths. */
  seed: number;
  /** Color of the marks. */
  ink: string;
  /** Color of the heart and of new marks. */
  heart: string;
  /** One bit per petal that should stand up. */
  lifted: number;
}

export interface BloomElements {
  /** The whole hero; its size is the size of both canvases. */
  host: HTMLElement;
  /** Marks at rest. */
  still: HTMLCanvasElement;
  /** Marks on the move. */
  moving: HTMLCanvasElement;
  /** The line to the card and the wider ground-colored line under it. */
  lines: readonly SVGPathElement[];
  /** The square where the line starts. */
  pin: SVGRectElement;
  /** The box the flower head grows in. */
  area: HTMLElement;
  /** The card the line leads to, if there is one. */
  card: () => HTMLElement | null;
}

export interface BloomEngine {
  /** Re-reads the settings and moves whatever changed. */
  update(): void;
  /** Measures everything again, e.g. after fonts load. */
  relayout(): void;
  /** Petal under a client point: 0 to 5, -1 inside the head but on no petal, -2 outside it. */
  petalAt(clientX: number, clientY: number): number;
  /** Lets one new mark travel from an element to the flower. */
  send(from: Element): void;
  dispose(): void;
}

interface Flyer {
  fromX: number;
  fromY: number;
  ctrlX: number;
  ctrlY: number;
  toX: number;
  toY: number;
  /** Cell it lands in. */
  cell: number;
  start: number;
  span: number;
  /** Mark while in the air. */
  mark: number;
  /** Size in cells while in the air. */
  size: number;
  color: number;
  /** Radius of the little circle for loose marks that return. */
  loop: number;
}

const INTRO = 2.5;
// Marks are repainted about 30 times a second, not on every display frame.
const FRAME = 1 / 30;
const TAU = Math.PI * 2;
const AIR = [MARK_ID.cross, MARK_ID.ring, MARK_ID.hole, MARK_ID.square] as const;

const easeInOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);

/** The same five marks the grid draws, for the ones in the air. */
function traceMark(ctx: CanvasRenderingContext2D, mark: number, cx: number, cy: number, r: number) {
  if (mark === MARK_ID.square) {
    ctx.rect(cx - r, cy - r, r * 2, r * 2);
  } else if (mark === MARK_ID.hole) {
    ctx.rect(cx - r, cy - r, r * 2, r * 2);
    ctx.moveTo(cx + r * 0.5, cy);
    ctx.arc(cx, cy, r * 0.5, 0, TAU, true);
  } else if (mark === MARK_ID.cross) {
    const w = r * 0.38;
    ctx.moveTo(cx, cy - w);
    ctx.lineTo(cx + r - w, cy - r);
    ctx.lineTo(cx + r, cy - r + w);
    ctx.lineTo(cx + w, cy);
    ctx.lineTo(cx + r, cy + r - w);
    ctx.lineTo(cx + r - w, cy + r);
    ctx.lineTo(cx, cy + w);
    ctx.lineTo(cx - r + w, cy + r);
    ctx.lineTo(cx - r, cy + r - w);
    ctx.lineTo(cx - w, cy);
    ctx.lineTo(cx - r, cy - r + w);
    ctx.lineTo(cx - r + w, cy - r);
    ctx.closePath();
  } else {
    ctx.moveTo(cx + r, cy);
    ctx.arc(cx, cy, r, 0, TAU);
    if (mark === MARK_ID.ring) {
      ctx.moveTo(cx + r * 0.52, cy);
      ctx.arc(cx, cy, r * 0.52, 0, TAU, true);
    }
  }
}

/** Starts the bloom in its elements. Call in an effect and dispose in the cleanup. */
export function createBloomEngine(elements: BloomElements, read: () => BloomSettings): BloomEngine {
  const { host, still: stillCanvas, moving, lines, pin, area } = elements;
  const ctx = moving.getContext("2d");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let settings = read();
  let scene: BloomScene | null = null;
  let grid: DotGrid | null = null;
  let cell = settings.cell;
  let flyers: Flyer[] = [];
  let clock = 0;
  let introDone = false;
  let isStill = reducedMotion.matches;
  let planted = 0;
  let order: number[] = [];
  // Position of each petal cell in `order`, so planted marks are a simple comparison.
  let rank = new Int32Array(0);
  let colors: string[] = [];
  let dpr = 1;
  let loops = 0;
  const lift = new Float32Array(BLOOM_PETALS);
  const speed = new Float32Array(BLOOM_PETALS);
  let liftMoving = false;
  // The line's start, easing between the heart and a lifted petal.
  const anchor = { x: 0, y: 0, vx: 0, vy: 0, set: false, moving: false };
  let card: { left: number; right: number; top: number; bottom: number } | null = null;

  /** Client px to host CSS px, also when an ancestor is scaled. */
  const toHost = () => {
    const box = host.getBoundingClientRect();
    const scale = box.width > 0 ? host.clientWidth / box.width : 1;
    return { x: (v: number) => (v - box.left) * scale, y: (v: number) => (v - box.top) * scale, scale };
  };

  const resolveColors = () => {
    colors = resolveCanvasColors([settings.ink, settings.heart], host);
  };

  const measureCard = () => {
    const element = elements.card();
    if (!element) {
      card = null;
      return;
    }
    const map = toHost();
    const box = element.getBoundingClientRect();
    card = { left: map.x(box.left), right: map.x(box.right), top: map.y(box.top), bottom: map.y(box.bottom) };
  };

  const build = (): BloomScene => {
    const map = toHost();
    const box = area.getBoundingClientRect();
    const narrow = box.width * map.scale > host.clientWidth * 0.8;
    const base = Math.round(settings.cell) || 8;
    cell = Math.max(3, narrow ? Math.round(base * 0.75) : base);
    const budget = narrow ? 2500 : 6000;
    const clear = Array.from(host.querySelectorAll("[data-bloom-clear]"), (element) => element.getBoundingClientRect());
    let next: BloomScene;
    for (;;) {
      const inCells = (rect: DOMRect, pad: number) => ({
        x: (map.x(rect.left) - pad) / cell,
        y: (map.y(rect.top) - pad) / cell,
        w: (rect.width * map.scale + pad * 2) / cell,
        h: (rect.height * map.scale + pad * 2) / cell,
      });
      next = buildBloom({
        cols: Math.ceil(host.clientWidth / cell),
        rows: Math.ceil(host.clientHeight / cell),
        area: inCells(box, 0),
        clear: clear.map((rect) => inCells(rect, 10)),
        flower: settings.flower,
        progress: settings.progress,
        seed: settings.seed,
        narrow,
        budget,
      });
      // Over budget means the box is huge: coarser cells, same picture.
      if (next.count <= budget || cell >= 24) break;
      cell += 1;
    }
    host.style.setProperty("--bloom-cell", `${cell}px`);
    const random = createRandom(`plant:${settings.seed}`);
    order = next.petals.flat();
    for (let i = order.length - 1; i > 0; i--) {
      const j = random.int(0, i);
      [order[i], order[j]] = [order[j], order[i]];
    }
    rank = new Int32Array(next.color.length).fill(-1);
    order.forEach((cellIndex, position) => {
      rank[cellIndex] = position;
    });
    return next;
  };

  /** Scene plus the marks people have added. */
  const colorAt = (i: number) => {
    if (!scene) return 0;
    return rank[i] >= 0 && rank[i] < planted ? BLOOM_HEART : scene.color[i];
  };
  const markAt = (i: number) => (scene ? (colorAt(i) !== scene.color[i] ? MARK_ID.square : scene.mark[i]) : 0);

  const place = (i: number) => {
    if (!grid || !scene || i < 0 || i >= grid.length) return;
    const color = colorAt(i);
    const size = color !== scene.color[i] ? 1 : scene.size[i];
    grid.color[i] = color;
    grid.size[i] = size;
    grid.target[i] = size;
    grid.mark[i] = markAt(i);
  };

  /** Fills the grid; during the entrance, marks that have not landed become flyers again. */
  const populate = () => {
    if (!scene) return;
    const { cols, color, part } = scene;
    grid = createDotGrid(stillCanvas, { cols, rows: scene.rows, cell, colors: [settings.ink, settings.heart], dot: 1 });
    flyers = [];
    const random = createRandom(`intro:${settings.seed}`);
    const petalOrder = [0, 3, 1, 4, 2, 5];
    const from = scene.source;
    const heart = scene.heart;
    const stemTop = heart.y;
    const stemDrop = Math.max(1, scene.rows - stemTop);
    // One shared start and bend per group, so marks arrive in flocks.
    const groups = Array.from({ length: 12 }, () => ({
      t: random.range(0.08, 0.5),
      bend: random.range(-0.34, 0.22),
    }));
    for (let i = 0; i < grid.length; i++) {
      if (!color[i]) continue;
      const kind = part[i];
      if (kind === PART_CLOUD || isStill || introDone) {
        place(i);
        continue;
      }
      const col = i % cols;
      const row = Math.floor(i / cols);
      let start: number;
      if (kind === PART_STEM) start = 0.6 * Math.max(0, 1 - (row - stemTop) / stemDrop) + random.range(0, 0.12);
      else if (kind === PART_LEAF) start = random.range(0.4, 0.85);
      else if (kind === PART_SEPAL) start = random.range(0.65, 0.95);
      else if (kind === PART_HEART) start = random.range(1.55, 1.85);
      else start = 0.72 + petalOrder[kind] * 0.13 + random.range(0, 0.26);
      const span = random.range(0.44, 0.62);
      if (clock >= start + span) {
        place(i);
        continue;
      }
      const group = groups[kind >= 0 ? kind : 0];
      const fromX = from.x + (heart.x - from.x) * group.t + random.range(-7, 7);
      const fromY = from.y + (heart.y - from.y) * group.t * 0.7 + random.range(-7, 7);
      const toX = col + 0.5;
      const toY = row + 0.5;
      flyers.push({
        fromX,
        fromY,
        ctrlX: (fromX + toX) / 2 - (toY - fromY) * group.bend,
        ctrlY: (fromY + toY) / 2 + (toX - fromX) * group.bend,
        toX,
        toY,
        cell: i,
        start,
        span,
        mark: AIR[(col + row * 3) % AIR.length],
        size: 0.82,
        color: color[i],
        loop: 0,
      });
    }
    anchor.set = false;
    applyLift(true);
  };

  const liftGoal = (k: number) => (settings.lifted & (1 << k) ? 1 : 0);

  function applyLift(all: boolean, changed = 0) {
    if (!grid || !scene) return;
    const { cols, heart } = scene;
    for (let k = 0; k < BLOOM_PETALS; k++) {
      if (!all && !(changed & (1 << k))) continue;
      const way = scene.directions[k] ?? { x: 0, y: -1 };
      const amount = lift[k];
      for (const i of scene.petals[k]) {
        const x = (way.x * 1.2 + ((i % cols) + 0.5 - heart.x) * 0.075) * cell * amount;
        const y = (way.y * 1.2 + (Math.floor(i / cols) + 0.5 - heart.y) * 0.075 - 0.6) * cell * amount;
        grid.dx[i] = Math.round(x * dpr) / dpr;
        grid.dy[i] = Math.round(y * dpr) / dpr;
      }
    }
  }

  const stepLift = (dt: number) => {
    let changed = 0;
    liftMoving = false;
    for (let k = 0; k < BLOOM_PETALS; k++) {
      const goal = liftGoal(k);
      const before = lift[k];
      if (isStill) {
        lift[k] = goal;
        speed[k] = 0;
      } else if (dt > 0) {
        speed[k] += ((goal - lift[k]) * spring.smooth.stiffness - speed[k] * spring.smooth.damping) * dt;
        lift[k] += speed[k] * dt;
        if (Math.abs(goal - lift[k]) < 0.003 && Math.abs(speed[k]) < 0.03) {
          lift[k] = goal;
          speed[k] = 0;
        }
      }
      if (lift[k] !== goal) liftMoving = true;
      if (lift[k] !== before) changed |= 1 << k;
    }
    if (changed) applyLift(false, changed);
  };

  const anchorGoal = () => {
    if (!scene) return { x: 0, y: 0 };
    let x = 0;
    let y = 0;
    let count = 0;
    for (let k = 0; k < BLOOM_PETALS; k++) {
      if (!liftGoal(k) || !scene.petals[k].length) continue;
      x += scene.centers[k].x + scene.directions[k].x * 2;
      y += scene.centers[k].y + scene.directions[k].y * 2 - 1;
      count++;
    }
    const at = count ? { x: x / count, y: y / count } : scene.heart;
    return { x: at.x * cell, y: at.y * cell };
  };

  const stepLine = (dt: number) => {
    const goal = anchorGoal();
    if (isStill || !anchor.set) {
      anchor.x = goal.x;
      anchor.y = goal.y;
      anchor.vx = anchor.vy = 0;
      anchor.set = true;
      anchor.moving = false;
    } else if (dt > 0) {
      const { stiffness, damping } = spring.smooth;
      anchor.vx += ((goal.x - anchor.x) * stiffness - anchor.vx * damping) * dt;
      anchor.vy += ((goal.y - anchor.y) * stiffness - anchor.vy * damping) * dt;
      anchor.x += anchor.vx * dt;
      anchor.y += anchor.vy * dt;
      anchor.moving = Math.hypot(goal.x - anchor.x, goal.y - anchor.y) > 0.4 || Math.hypot(anchor.vx, anchor.vy) > 4;
      if (!anchor.moving) {
        anchor.x = goal.x;
        anchor.y = goal.y;
      }
    } else {
      anchor.moving = Math.hypot(goal.x - anchor.x, goal.y - anchor.y) > 0.4;
    }
    drawLine();
  };

  const drawLine = () => {
    const shown = card && (introDone || isStill);
    let d = "";
    if (card && shown) {
      const x = Math.round(anchor.x);
      const y = Math.round(anchor.y);
      const end = Math.round(Math.min(card.right - 12, Math.max(card.left + 12, x)));
      d = `M${x} ${y}L${end} ${Math.round(card.top > y ? card.top : card.bottom)}`;
    }
    for (const path of lines) path.setAttribute("d", d);
    pin.setAttribute("x", String(Math.round(anchor.x) - 4));
    pin.setAttribute("y", String(Math.round(anchor.y) - 4));
    pin.style.opacity = d ? "1" : "0";
  };

  let airDrawn = false;
  const drawFlyers = () => {
    if (!ctx || (!flyers.length && !airDrawn)) return;
    airDrawn = flyers.length > 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, moving.width, moving.height);
    if (!flyers.length) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (let color = 1; color <= 2; color++) {
      ctx.fillStyle = colors[color - 1] ?? "#fff";
      ctx.beginPath();
      let pending = 0;
      for (const f of flyers) {
        if (f.color !== color || clock < f.start) continue;
        const p = Math.min(1, (clock - f.start) / f.span);
        let x: number;
        let y: number;
        if (f.loop) {
          const a = f.ctrlX + TAU * easeInOut(p);
          const out = Math.sin(Math.PI * p) * f.loop;
          x = f.toX + (Math.cos(a) - Math.cos(f.ctrlX)) * f.loop + Math.cos(f.ctrlY) * out * 1.6;
          y = f.toY + (Math.sin(a) - Math.sin(f.ctrlX)) * f.loop + Math.sin(f.ctrlY) * out * 1.6;
        } else {
          const t = easeInOut(p);
          const u = 1 - t;
          x = u * u * f.fromX + 2 * u * t * f.ctrlX + t * t * f.toX;
          y = u * u * f.fromY + 2 * u * t * f.ctrlY + t * t * f.toY;
        }
        traceMark(ctx, f.mark, x * cell, y * cell, (f.size * cell) / 2);
        if (++pending === 600) {
          ctx.fill();
          ctx.beginPath();
          pending = 0;
        }
      }
      ctx.fill();
    }
  };

  const busy = () => !introDone || flyers.length > 0 || !!grid?.busy || liftMoving || anchor.moving;

  const landAll = () => {
    for (const f of flyers) place(f.cell);
    flyers = [];
    introDone = true;
  };

  let pixels = "";
  // Time that has passed since the last painted frame.
  let waiting = 0;
  const loop = runCanvasLoop({
    host,
    canvas: moving,
    resize: (frame) => {
      dpr = frame.dpr;
      stillCanvas.width = moving.width;
      stillCanvas.height = moving.height;
      const key = `${frame.width}x${frame.height}x${frame.dpr}`;
      if (key === pixels && scene) grid?.invalidate();
      else {
        pixels = key;
        resolveColors();
        scene = build();
        populate();
        measureCard();
      }
    },
    render: (frame) => {
      isStill = frame.still;
      dpr = frame.dpr;
      let dt = 0;
      if (frame.dt > 0) {
        waiting += frame.dt;
        if (waiting < FRAME - 0.004) return;
        // Capped so the springs stay stable after a slow frame.
        dt = Math.min(0.04, waiting);
        waiting = 0;
      }
      if (isStill) {
        landAll();
        grid?.finish();
      } else if (dt > 0) {
        clock += dt;
        if (flyers.length) {
          const flying: Flyer[] = [];
          for (const f of flyers) {
            if (clock >= f.start + f.span) place(f.cell);
            else flying.push(f);
          }
          flyers = flying;
        }
        if (clock >= INTRO) introDone = true;
        grid?.step(dt);
      }
      stepLift(dt);
      stepLine(dt);
      grid?.draw({ dpr: frame.dpr });
      drawFlyers();
    },
    isPaused: () => !busy(),
  });

  const kick = () => {
    loop.wake();
    loop.redraw();
  };

  const relayout = () => {
    resolveColors();
    scene = build();
    populate();
    measureCard();
    kick();
  };

  let areaKey = "";
  // The box can move without the hero changing size, e.g. when the title's font arrives.
  const areaObserver = new ResizeObserver(() => {
    const key = `${area.offsetLeft},${area.offsetTop},${area.offsetWidth},${area.offsetHeight}`;
    if (key === areaKey) return;
    const first = areaKey === "";
    areaKey = key;
    if (!first) relayout();
  });
  areaObserver.observe(area);

  const unobserveTheme = observeTheme(() => {
    resolveColors();
    grid?.refresh();
    kick();
  });

  // Now and then a few marks come loose, fly a small circle and return.
  const timer = window.setInterval(() => {
    if (!scene || !grid || isStill || document.hidden || !introDone || flyers.length) return;
    const pool = order;
    if (!pool.length) return;
    const random = createRandom(`loose:${settings.seed}:${loops++}`);
    const picked = new Set<number>();
    for (let k = 0; k < 11; k++) picked.add(pool[random.int(0, pool.length - 1)]);
    for (const i of picked) {
      const col = (i % scene.cols) + 0.5;
      const row = Math.floor(i / scene.cols) + 0.5;
      flyers.push({
        fromX: col,
        fromY: row,
        // For loose marks the control point holds the start angle and the drift direction.
        ctrlX: random.range(0, TAU),
        ctrlY: random.range(Math.PI * 0.7, Math.PI * 1.9),
        toX: col,
        toY: row,
        cell: i,
        start: clock,
        span: random.range(1.5, 2),
        mark: markAt(i) || MARK_ID.square,
        size: 0.95,
        color: colorAt(i),
        loop: random.range(1.6, 3.6),
      });
      grid.color[i] = 0;
    }
    loop.wake();
  }, 10000);

  return {
    update() {
      const next = read();
      const before = settings;
      settings = next;
      if (next.ink !== before.ink || next.heart !== before.heart) {
        resolveColors();
        grid?.setColors([next.ink, next.heart]);
      }
      if (next.cell !== before.cell || next.seed !== before.seed) {
        relayout();
        return;
      }
      if (next.flower !== before.flower || next.progress !== before.progress) {
        if (isStill || !grid) {
          relayout();
          return;
        }
        landAll();
        clock = Math.max(clock, INTRO);
        const built = build();
        const old = scene;
        scene = built;
        if (!old || old.cols !== built.cols || old.rows !== built.rows || grid.cell !== cell) {
          populate();
        } else {
          grid.dx.fill(0);
          grid.dy.fill(0);
          const source: DotSource = {
            cols: built.cols,
            rows: built.rows,
            read(out) {
              for (let i = 0; i < out.color.length; i++) {
                out.color[i] = colorAt(i);
                out.size[i] = colorAt(i) !== built.color[i] ? 1 : built.size[i];
              }
            },
          };
          grid.settle(source, { travel: true, duration: 0.6, stagger: 0.25, seed: next.seed });
          for (let i = 0; i < grid.length; i++) if (colorAt(i)) grid.mark[i] = markAt(i);
          applyLift(true);
        }
      }
      measureCard();
      // Wake for a changed lift or a line that now has somewhere else to start.
      stepLift(0);
      stepLine(0);
      kick();
    },
    relayout,
    petalAt(clientX, clientY) {
      if (!scene) return -2;
      const map = toHost();
      const col = Math.floor(map.x(clientX) / cell);
      const row = Math.floor(map.y(clientY) / cell);
      if (col < 0 || row < 0 || col >= scene.cols || row >= scene.rows) return -2;
      const part = scene.part[row * scene.cols + col];
      if (part >= 0 && part < BLOOM_PETALS) return part;
      return Math.hypot(col - scene.heart.x, row - scene.heart.y) < scene.radius * 1.12 ? -1 : -2;
    },
    send(from) {
      if (!scene || !grid || !order.length || planted >= order.length) return;
      const i = order[planted];
      planted++;
      if (isStill) {
        place(i);
        kick();
        return;
      }
      const map = toHost();
      const box = from.getBoundingClientRect();
      const fromX = map.x(box.left + box.width / 2) / cell;
      const fromY = map.y(box.top + box.height / 2) / cell;
      const toX = (i % scene.cols) + 0.5;
      const toY = Math.floor(i / scene.cols) + 0.5;
      grid.color[i] = 0;
      flyers.push({
        fromX,
        fromY,
        ctrlX: (fromX + toX) / 2,
        ctrlY: Math.min(fromY, toY) - Math.abs(toX - fromX) * 0.28,
        toX,
        toY,
        cell: i,
        start: clock,
        span: 1.15,
        mark: MARK_ID.square,
        size: 2.2,
        color: BLOOM_HEART,
        loop: 0,
      });
      loop.wake();
    },
    dispose() {
      window.clearInterval(timer);
      areaObserver.disconnect();
      unobserveTheme();
      loop.dispose();
    },
  };
}
