"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { observeTheme } from "@/lib/color";
import { createMeltSpring, meltGrid, type MeltBlob, type MeltCell, type MeltSpring } from "@/lib/melt";
import { duration, ease } from "@/lib/motion";
import { createRandom } from "@/lib/random";
import { cn } from "@/lib/utils";

/** A built-in stepped shape. */
export type SteppedShapeName = "notch" | "tulip" | "one" | "step" | "crown" | "key" | "pocong";

/**
 * The built-in grids. Every character is one cell: "." or a space is empty, anything else is filled.
 * `notch` and `step` are edges and stretch to the frame; the signs keep square cells.
 */
export const STEPPED_SHAPES: Record<SteppedShapeName, readonly string[]> = {
  notch: ["...XXXXX..", "XXXXXXXXXX", "XXXXXXXXXX", "XXXXXXXXXX", "XXXXXXXXXX", "XXXXXXXXXX", "XXXXXXXXXX", "XXXXXXXXXX", "..XXXXX..."],
  tulip: [".X...X.", ".XX.XX.", ".XXXXX.", ".XXXXX.", "..XXX..", "...X...", "X..X..X", "XX.X.XX", ".XXXXX.", "...X..."],
  one: ["...XX..", "..XXX..", ".XXXX..", "...XX..", "...XX..", "...XX..", "...XX..", "...XX..", ".XXXXXX", ".XXXXXX"],
  step: [".....XXX", "...XXXXX", ".XXXXXXX", "XXXXXXXX", "XXXXXXXX", "XXXXXXX.", "XXXXX...", "XXX....."],
  crown: [".......", ".......", "X..X..X", "XX.X.XX", "XXXXXXX", "XXXXXXX", ".......", "XXXXXXX", ".......", "......."],
  key: ["..XXX..", ".XXXXX.", ".XX.XX.", ".XXXXX.", "..XXX..", "...X...", "...X...", "...XXX.", "...X...", "...XXX."],
  pocong: ["..X.X..", "..XXX..", "...X...", ".XXXXX.", ".X.X.X.", ".XXXXX.", "..XXX..", "...X...", ".XXXXX.", ".XXXXX.", "..XXX..", "...X...", "..XXX..", "..X.X.."],
};

/** The shapes that stretch to the frame instead of keeping square cells. */
const STRETCHED: readonly SteppedShapeName[] = ["notch", "step"];

export interface SteppedMaskFrameProps {
  /** Built-in shape of the window. @default "tulip" */
  shape?: SteppedShapeName;
  /** What the window looks into, such as an image or a gradient box. Without it the shape is a solid sign in the current text color. */
  children?: ReactNode;
  /** Roundness of outer and inner corners, as a share of one cell from 0 to 0.5. @default 0.28 */
  radius?: number;
  /** Your own grid, one string per row ("." or a space is empty). Wins over `shape`. */
  cells?: readonly string[];
  /** "crumble" breaks the bottom edge into 4 px pixels that come back on hover or focus. Parallax is off then. @default "clean" */
  edge?: "clean" | "crumble";
  /** Open the window from one cell the first time it is seen. @default true */
  reveal?: boolean;
  /** How far the picture moves against the pointer, in px. 0 turns it off. @default 10 */
  parallax?: number;
  /** Accessible name. A sign without one and without children is decorative. */
  label?: string;
  /** Classes for the frame. It is 4:5 and full width unless you say otherwise; a solid sign takes the text color. */
  className?: string;
}

export interface ShapeFieldProps {
  /** Built-in sign that is repeated. @default "tulip" */
  shape?: SteppedShapeName;
  /** Your own grid for the sign, one string per row. Wins over `shape`. */
  cells?: readonly string[];
  /** Signs per row. Narrow containers show at most 4. @default 6 */
  columns?: number;
  /** Rows of signs at full width. @default 4 */
  rows?: number;
  /** The lit sign (controlled). Pass it without `onActiveChange` for a static picture. */
  activeIndex?: number;
  /** The sign lit at first when uncontrolled. @default 9 */
  defaultActiveIndex?: number;
  /** Called when a sign is chosen by click or keyboard. */
  onActiveChange?: (index: number) => void;
  /** Color of the resting signs, as any CSS color. The default is a faint tint of the surrounding text color. */
  color?: string;
  /** Color of the chosen sign, as any CSS color. */
  activeColor?: string;
  /** Accessible name of the group. A static field without one is decorative. */
  label?: string;
  /** Additional classes for the field. */
  className?: string;
}

/* ------------------------------------------------------------------------------------ geometry */

interface Grid {
  cols: number;
  rows: number;
  fit: "fill" | "contain";
  filled: readonly { col: number; row: number }[];
  /** Same string, same picture. */
  signature: string;
}

function readGrid(shape: SteppedShapeName, cells?: readonly string[]): Grid {
  const own = cells && cells.length > 0;
  const lines = own ? cells : (STEPPED_SHAPES[shape] ?? STEPPED_SHAPES.tulip);
  const cols = Math.max(1, ...lines.map((line) => line.length));
  const rows = Math.max(1, lines.length);
  const fit = !own && STRETCHED.includes(shape) ? "fill" : "contain";
  const filled: { col: number; row: number }[] = [];
  lines.forEach((line, row) => {
    for (let col = 0; col < line.length; col++) if (line[col] !== "." && line[col] !== " ") filled.push({ col, row });
  });
  return { cols, rows, fit, filled, signature: `${cols}x${rows}:${fit}:${lines.join("/")}` };
}

interface Layout {
  cellWidth: number;
  cellHeight: number;
  x: number;
  y: number;
}

/** Cell sizes are kept on 1/64 px so neighbors share their edges exactly. */
const snap = (value: number) => Math.floor(value * 64) / 64;

function layout(cols: number, rows: number, fit: Grid["fit"], width: number, height: number): Layout {
  if (fit === "fill") return { cellWidth: snap(width / cols), cellHeight: snap(height / rows), x: 0, y: 0 };
  const size = snap(Math.min(width / cols, height / rows));
  return { cellWidth: size, cellHeight: size, x: snap((width - size * cols) / 2), y: snap((height - size * rows) / 2) };
}

const radiusShare = (radius: number) => (Number.isFinite(radius) ? Math.min(0.5, Math.max(0, radius)) : 0.28);

/** The whole grid as one path, in a box of the given size. */
function gridPath(grid: Grid, width: number, height: number, radius: number, only?: readonly { col: number; row: number }[]): string {
  const at = layout(grid.cols, grid.rows, grid.fit, width, height);
  const r = Math.min(at.cellWidth, at.cellHeight) * radiusShare(radius);
  return meltGrid(only ?? grid.filled, { size: { width: at.cellWidth, height: at.cellHeight }, gap: 0, x: at.x, y: at.y, radius: r, innerRadius: r });
}

/** The filled cell nearest the middle: where the window opens from. */
function seedCell(grid: Grid) {
  let best = grid.filled[0];
  let distance = Number.POSITIVE_INFINITY;
  for (const cell of grid.filled) {
    const d = (cell.col + 0.5 - grid.cols / 2) ** 2 + (cell.row + 0.5 - grid.rows / 2) ** 2;
    if (d < distance) {
      distance = d;
      best = cell;
    }
  }
  return best;
}

/* -------------------------------------------------------------------------- frame (no React) */

interface Tile {
  cols: number;
  rows: number;
  fit: Grid["fit"];
  col: number;
  row: number;
  spring: MeltSpring;
}

interface FrameOptions {
  grid: Grid;
  radius: number;
  edge: "clean" | "crumble";
  parallax: number;
}

interface FrameElements {
  host: HTMLElement;
  clip: HTMLElement;
  band: HTMLElement;
  inner: HTMLElement;
  fallback: SVGPathElement;
  canvas: () => HTMLCanvasElement | null;
}

/** Wave length of a shape change in seconds; with the 0.42 s settle it takes about 600 ms. */
const WAVE = 0.18;
const PIXEL = 4;
const BAND_ROWS = 7;
const FALL = 44;
const HEAL = duration.slow;
const HEAL_SPREAD = 0.18;

interface Pixels {
  x: Float32Array;
  y: Float32Array;
  dx: Float32Array;
  dy: Float32Array;
  delay: Float32Array;
  from: Float32Array;
  /** 1 is home, 0 is fallen. */
  at: Float32Array;
  count: number;
}

function createFrame(els: FrameElements, initial: FrameOptions, opens: boolean) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const usesPath = typeof CSS !== "undefined" && CSS.supports("clip-path", 'path("M0 0H1V1Z")');
  let options = initial;
  let width = 0;
  let height = 0;
  let raf = 0;
  let last = 0;
  let opened = !opens || reduced.matches;
  let settled = false;
  let hovering = false;
  let focused = false;
  let pixels: Pixels | null = null;
  let healGoal = 1;
  let healClock = 0;
  let fade: Animation | null = null;
  let tiles = new Map<string, Tile>();

  const keyOf = (grid: Grid, col: number, row: number) => `${grid.cols}x${grid.rows}${grid.fit}:${col},${row}`;
  const makeTile = (grid: Grid, col: number, row: number, value: number): Tile => ({
    cols: grid.cols,
    rows: grid.rows,
    fit: grid.fit,
    col,
    row,
    spring: createMeltSpring(value, { overshoot: 0.25 }),
  });

  /** Tiles for the current grid with no motion; before opening only the seed shows. */
  const rebuild = () => {
    const { grid } = options;
    const seed = seedCell(grid);
    tiles = new Map(grid.filled.map((c) => [keyOf(grid, c.col, c.row), makeTile(grid, c.col, c.row, opened || c === seed ? 1 : 0)]));
  };

  const path = () => {
    if (!width || !height) return null;
    const { grid } = options;
    const here = layout(grid.cols, grid.rows, grid.fit, width, height);
    const cells: MeltCell[] = [];
    const extra: MeltBlob[] = [];
    for (const tile of tiles.values()) {
      const scale = tile.spring.value;
      if (scale <= 0.001) continue;
      if (tile.cols === grid.cols && tile.rows === grid.rows && tile.fit === grid.fit) {
        cells.push({ col: tile.col, row: tile.row, scale });
        continue;
      }
      // A tile of the previous grid, on its way out.
      const old = layout(tile.cols, tile.rows, tile.fit, width, height);
      const w = old.cellWidth * Math.min(1, scale);
      const h = old.cellHeight * Math.min(1, scale);
      extra.push({
        x: old.x + tile.col * old.cellWidth + (old.cellWidth - w) / 2,
        y: old.y + tile.row * old.cellHeight + (old.cellHeight - h) / 2,
        width: w,
        height: h,
        radius: Math.min(old.cellWidth, old.cellHeight) * radiusShare(options.radius),
        link: Math.max(0, (scale - 0.6) / 0.4),
      });
    }
    const r = Math.min(here.cellWidth, here.cellHeight) * radiusShare(options.radius);
    return meltGrid(cells, { size: { width: here.cellWidth, height: here.cellHeight }, gap: 0, x: here.x, y: here.y, radius: r, innerRadius: r, overshoot: 0.6, extra });
  };

  const writeClip = () => {
    const d = path();
    if (d === null) return;
    if (usesPath) els.clip.style.clipPath = d ? `path("${d}")` : "inset(50%)";
    else {
      els.fallback.setAttribute("d", d);
      els.fallback.setAttribute("transform", `scale(${1 / width} ${1 / height})`);
    }
  };

  /* ---- crumbling edge ---- */

  const clearPixels = () => {
    pixels = null;
    els.band.style.clipPath = "";
    const canvas = els.canvas();
    canvas?.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
  };

  /** Cuts the lowest rows of every column out of the picture and hands them to the canvas. */
  const buildPixels = () => {
    clearPixels();
    const canvas = els.canvas();
    const ctx = canvas?.getContext("2d");
    if (options.edge !== "crumble" || !canvas || !ctx || !width || !height) return;
    const d = path();
    if (!d) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round((height + FALL) * dpr);

    const { grid } = options;
    const at = layout(grid.cols, grid.rows, grid.fit, width, height);
    const shape = new Path2D(d);
    const random = createRandom(grid.signature);
    const columns = Math.ceil(width / PIXEL);
    const total = columns * BAND_ROWS;
    const next: Pixels = {
      x: new Float32Array(total),
      y: new Float32Array(total),
      dx: new Float32Array(total),
      dy: new Float32Array(total),
      delay: new Float32Array(total),
      from: new Float32Array(total),
      at: new Float32Array(total),
      count: 0,
    };
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    let stair = `M0 0H${width}`;
    // Walk right to left so the outline of the kept part runs clockwise.
    for (let i = columns - 1; i >= 0; i--) {
      const x = i * PIXEL;
      const middle = x + PIXEL / 2;
      let bottom = 0;
      for (const cell of grid.filled) {
        const left = at.x + cell.col * at.cellWidth;
        if (middle >= left && middle < left + at.cellWidth) bottom = Math.max(bottom, at.y + (cell.row + 1) * at.cellHeight);
      }
      const edge = bottom ? Math.round(bottom) : height + PIXEL;
      const top = edge - BAND_ROWS * PIXEL;
      stair += `V${Math.max(0, bottom ? top : height)}H${x}`;
      if (!bottom) continue;
      for (let row = 0; row < BAND_ROWS; row++) {
        const y = top + row * PIXEL;
        if (!ctx.isPointInPath(shape, middle, y + PIXEL / 2)) continue;
        const depth = (row + 1) / BAND_ROWS;
        const falls = random.next() < depth ** 1.4;
        const n = next.count++;
        next.x[n] = x;
        next.y[n] = y;
        next.dx[n] = falls ? Math.round(random.range(-1.6, 1.6)) * PIXEL * 0.5 : 0;
        next.dy[n] = falls ? Math.round(random.range(2, FALL - 4) * (0.25 + 0.75 * depth * random.next())) : 0;
        next.delay[n] = random.next() * HEAL_SPREAD;
        next.at[n] = 1;
        next.from[n] = 1;
      }
    }
    els.band.style.clipPath = `path("${stair}Z")`;
    pixels = next;
    healGoal = 1;
    healClock = HEAL + HEAL_SPREAD;
    paint();
    setHeal();
  };

  const paint = () => {
    const canvas = els.canvas();
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !pixels) return;
    const dpr = canvas.width / width;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height + FALL);

    const image = els.inner.querySelector("img");
    let source: { image: HTMLImageElement; x: number; y: number; sx: number; sy: number } | null = null;
    if (image && image.complete && image.naturalWidth > 0) {
      const host = els.host.getBoundingClientRect();
      const box = image.getBoundingClientRect();
      const zoom = host.width / width || 1;
      const boxWidth = box.width / zoom;
      const boxHeight = box.height / zoom;
      const style = getComputedStyle(image);
      let sx = boxWidth / image.naturalWidth;
      let sy = boxHeight / image.naturalHeight;
      if (style.objectFit === "cover") sx = sy = Math.max(sx, sy);
      if (style.objectFit === "contain") sx = sy = Math.min(sx, sy);
      const [px = 50, py = 50] = style.objectPosition.split(" ").map((v) => (v.endsWith("%") ? parseFloat(v) : 50));
      source = {
        image,
        sx,
        sy,
        x: (box.left - host.left) / zoom + (boxWidth - image.naturalWidth * sx) * (px / 100),
        y: (box.top - host.top) / zoom + (boxHeight - image.naturalHeight * sy) * (py / 100),
      };
    }
    ctx.fillStyle = getComputedStyle(els.host).color;
    for (let i = 0; i < pixels.count; i++) {
      const away = 1 - pixels.at[i];
      const x = pixels.x[i] + pixels.dx[i] * away;
      const y = pixels.y[i] + Math.round(pixels.dy[i] * away);
      ctx.globalAlpha = 1 - (away * pixels.dy[i]) / (FALL * 1.25);
      if (source) ctx.drawImage(source.image, (pixels.x[i] - source.x) / source.sx, (pixels.y[i] - source.y) / source.sy, PIXEL / source.sx, PIXEL / source.sy, x, y, PIXEL, PIXEL);
      // Half a pixel of overlap hides the seams between resting pixels.
      else ctx.fillRect(x, y, away ? PIXEL : PIXEL + 0.5, away ? PIXEL : PIXEL + 0.5);
    }
    ctx.globalAlpha = 1;
  };

  const stepPixels = (dt: number) => {
    if (!pixels || healClock >= HEAL + HEAL_SPREAD) return false;
    healClock += dt;
    for (let i = 0; i < pixels.count; i++) {
      const t = Math.min(1, Math.max(0, (healClock - pixels.delay[i]) / HEAL));
      // Falling speeds up, coming home slows down.
      const eased = healGoal ? 1 - (1 - t) ** 3 : t * t;
      pixels.at[i] = pixels.from[i] + (healGoal - pixels.from[i]) * eased;
    }
    paint();
    return healClock < HEAL + HEAL_SPREAD;
  };

  const setHeal = () => {
    const goal = hovering || focused ? 1 : 0;
    if (!pixels || goal === healGoal) return;
    healGoal = goal;
    pixels.from.set(pixels.at);
    healClock = 0;
    if (reduced.matches) {
      pixels.at.fill(goal);
      healClock = HEAL + HEAL_SPREAD;
      paint();
      return;
    }
    wake();
  };

  /* ---- the one loop ---- */

  const tick = (now: number) => {
    raf = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    let moving = false;
    if (!settled) {
      let cells = false;
      for (const [key, tile] of tiles) {
        if (tile.spring.step(dt)) cells = true;
        else if (tile.spring.target === 0 && opened) tiles.delete(key);
      }
      writeClip();
      if (cells) moving = true;
      else {
        settled = true;
        buildPixels();
      }
    }
    if (stepPixels(dt)) moving = true;
    if (moving || (pixels && healClock < HEAL + HEAL_SPREAD)) wake();
  };

  const wake = () => {
    if (!raf) raf = requestAnimationFrame(tick);
  };

  const still = () => {
    settled = true;
    writeClip();
    buildPixels();
  };

  /** Runs the wave: every tile that changes gets a delay by its distance from the top left. */
  const wave = (from: { x: number; y: number }, changes: { tile: Tile; target: number }[]) => {
    const distance = ({ tile }: { tile: Tile }) => Math.hypot((tile.col + 0.5) / tile.cols - from.x, (tile.row + 0.5) / tile.rows - from.y);
    const furthest = Math.max(0.001, ...changes.map(distance));
    for (const change of changes) change.tile.spring.set(change.target, (distance(change) / furthest) * WAVE);
    settled = false;
    clearPixels();
    last = 0;
    wake();
  };

  const open = () => {
    if (opened) return;
    opened = true;
    const seed = seedCell(options.grid);
    if (!seed) return still();
    wave(
      { x: (seed.col + 0.5) / options.grid.cols, y: (seed.row + 0.5) / options.grid.rows },
      [...tiles.values()].map((tile) => ({ tile, target: 1 })),
    );
  };

  const change = (grid: Grid) => {
    options = { ...options, grid };
    if (!opened) {
      rebuild();
      writeClip();
      return;
    }
    if (reduced.matches) {
      rebuild();
      still();
      fade?.cancel();
      fade = els.clip.animate([{ opacity: 0 }, { opacity: 1 }], { duration: duration.base * 1000, easing: `cubic-bezier(${ease.out.join(",")})` });
      return;
    }
    const changes: { tile: Tile; target: number }[] = [];
    const wanted = new Set<string>();
    for (const cell of grid.filled) {
      const key = keyOf(grid, cell.col, cell.row);
      wanted.add(key);
      let tile = tiles.get(key);
      if (!tile) {
        tile = makeTile(grid, cell.col, cell.row, 0);
        tiles.set(key, tile);
      }
      if (tile.spring.value !== 1 || tile.spring.target !== 1) changes.push({ tile, target: 1 });
    }
    for (const [key, tile] of tiles) if (!wanted.has(key)) changes.push({ tile, target: 0 });
    wave({ x: 0, y: 0 }, changes);
  };

  /* ---- listeners ---- */

  const measure = () => {
    const w = els.host.offsetWidth;
    const h = els.host.offsetHeight;
    if (w === width && h === height) return;
    width = w;
    height = h;
    writeClip();
    if (settled) buildPixels();
  };

  const move = (event: PointerEvent) => {
    if (reduced.matches || event.pointerType === "touch" || options.edge === "crumble" || !options.parallax) return;
    const rect = els.host.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.min(1, Math.max(-1, ((event.clientX - rect.left) / rect.width) * 2 - 1));
    const y = Math.min(1, Math.max(-1, ((event.clientY - rect.top) / rect.height) * 2 - 1));
    els.inner.style.transform = `translate3d(${(-x * options.parallax).toFixed(2)}px, ${(-y * options.parallax).toFixed(2)}px, 0)`;
  };
  const enter = () => {
    hovering = true;
    setHeal();
  };
  const leave = () => {
    hovering = false;
    els.inner.style.transform = "";
    setHeal();
  };
  const focusIn = () => {
    focused = true;
    setHeal();
  };
  const focusOut = () => {
    focused = false;
    setHeal();
  };
  // Pictures that arrive late still have to be sampled.
  const loaded = () => paint();

  rebuild();
  width = els.host.offsetWidth;
  height = els.host.offsetHeight;
  if (opened) still();
  else writeClip();

  const resizer = new ResizeObserver(measure);
  resizer.observe(els.host);
  const viewer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      viewer.disconnect();
      open();
    },
    { threshold: 0.25 },
  );
  if (!opened) viewer.observe(els.host);
  const unthemed = observeTheme(() => paint());
  els.host.addEventListener("pointermove", move);
  els.host.addEventListener("pointerenter", enter);
  els.host.addEventListener("pointerleave", leave);
  els.host.addEventListener("pointercancel", leave);
  els.host.addEventListener("focusin", focusIn);
  els.host.addEventListener("focusout", focusOut);
  els.inner.addEventListener("load", loaded, true);

  return {
    update(next: FrameOptions) {
      const reshaped = next.grid.signature !== options.grid.signature;
      const restyled = next.radius !== options.radius || next.edge !== options.edge;
      options = { ...next, grid: options.grid };
      if (!next.parallax || next.edge === "crumble") els.inner.style.transform = "";
      if (reshaped) change(next.grid);
      else if (restyled) {
        writeClip();
        if (settled) buildPixels();
      }
    },
    dispose() {
      if (raf) cancelAnimationFrame(raf);
      fade?.cancel();
      resizer.disconnect();
      viewer.disconnect();
      unthemed();
      els.host.removeEventListener("pointermove", move);
      els.host.removeEventListener("pointerenter", enter);
      els.host.removeEventListener("pointerleave", leave);
      els.host.removeEventListener("pointercancel", leave);
      els.host.removeEventListener("focusin", focusIn);
      els.host.removeEventListener("focusout", focusOut);
      els.inner.removeEventListener("load", loaded, true);
      els.band.style.clipPath = "";
    },
  };
}

/* ----------------------------------------------------------------------------------- component */

/** Size of the stand-in box used until the frame is measured: the default 4:5. */
const VIRTUAL = { width: 400, height: 500 };

export function SteppedMaskFrame({ shape = "tulip", children, radius = 0.28, cells, edge = "clean", reveal = true, parallax = 10, label, className }: SteppedMaskFrameProps) {
  const id = `stepped-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const grid = readGrid(shape, cells);
  // What the server draws; the effect takes over with measured sizes.
  const [first] = useState(() => {
    const seed = reveal ? seedCell(grid) : undefined;
    return gridPath(grid, VIRTUAL.width, VIRTUAL.height, radius, seed ? [seed] : undefined);
  });
  const hostRef = useRef<HTMLDivElement>(null);
  const clipRef = useRef<HTMLDivElement>(null);
  const bandRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const fallbackRef = useRef<SVGPathElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<ReturnType<typeof createFrame> | null>(null);
  const latest = useRef<{ options: FrameOptions; reveal: boolean } | null>(null);
  const drift = Number.isFinite(parallax) && edge === "clean" ? Math.max(0, parallax) : 0;
  const solid = children === undefined || children === null || children === false;

  useEffect(() => {
    latest.current = { options: { grid, radius, edge, parallax: drift }, reveal };
    frameRef.current?.update(latest.current.options);
  });

  useEffect(() => {
    const host = hostRef.current;
    const clip = clipRef.current;
    const band = bandRef.current;
    const inner = innerRef.current;
    const fallback = fallbackRef.current;
    const start = latest.current;
    if (!host || !clip || !band || !inner || !fallback || !start) return;
    const frame = createFrame({ host, clip, band, inner, fallback, canvas: () => canvasRef.current }, start.options, start.reveal);
    frameRef.current = frame;
    return () => {
      frameRef.current = null;
      frame.dispose();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      role={label ? (solid ? "img" : "group") : undefined}
      aria-label={label}
      aria-hidden={solid && !label ? true : undefined}
      className={cn("relative isolate aspect-[4/5] w-full", solid && "text-primary", className)}
    >
      <svg aria-hidden="true" focusable="false" width="0" height="0" className="pointer-events-none absolute">
        <clipPath id={id} clipPathUnits="objectBoundingBox">
          <path ref={fallbackRef} d={first} transform={`scale(${1 / VIRTUAL.width} ${1 / VIRTUAL.height})`} />
        </clipPath>
      </svg>
      <div ref={clipRef} className="absolute inset-0 overflow-hidden" style={{ clipPath: `url(#${id})` }}>
        <div ref={bandRef} className="absolute inset-0">
          <div
            ref={innerRef}
            className="absolute transition-transform duration-500 ease-out motion-reduce:transition-none [&>img]:size-full [&>img]:object-cover [&>svg]:size-full"
            style={{ inset: -drift }}
          >
            {solid ? <div className="size-full bg-current" /> : children}
          </div>
        </div>
      </div>
      {edge === "crumble" && <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 w-full" style={{ height: `calc(100% + ${FALL}px)` }} />}
    </div>
  );
}

/* --------------------------------------------------------------------------------------- field */

const count = (value: number, fallback: number) => (Number.isFinite(value) ? Math.min(16, Math.max(0, Math.floor(value))) : fallback);

export function ShapeField({
  shape = "tulip",
  cells,
  columns = 6,
  rows = 4,
  activeIndex,
  defaultActiveIndex = 9,
  onActiveChange,
  color = "color-mix(in oklab, currentColor 16%, transparent)",
  activeColor = "var(--primary)",
  label,
  className,
}: ShapeFieldProps) {
  const grid = readGrid(shape, cells);
  const across = count(columns, 6);
  const total = across * count(rows, 4);
  const [own, setOwn] = useState(defaultActiveIndex);
  const wanted = activeIndex ?? own;
  const active = Number.isInteger(wanted) && wanted >= 0 && wanted < total ? wanted : -1;
  const selects = onActiveChange !== undefined || activeIndex === undefined;
  // Signs are drawn once, in units of 100 per cell.
  const d = gridPath({ ...grid, fit: "contain" }, grid.cols * 100, grid.rows * 100, 0.3);
  const gridRef = useRef<HTMLDivElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const flight = useRef<Animation | null>(null);

  useEffect(() => () => flight.current?.cancel(), []);

  const choose = (index: number) => {
    if (activeIndex === undefined) setOwn(index);
    onActiveChange?.(index);
  };

  /** The clicked sign swells into a big one over the field and fades. */
  const grow = (button: HTMLElement) => {
    const layer = ghostRef.current;
    const sign = button.querySelector("svg");
    flight.current?.cancel();
    if (!layer || !sign || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const from = sign.getBoundingClientRect();
    const to = layer.getBoundingClientRect();
    if (!from.width || !from.height) return;
    const ghost = sign.cloneNode(true) as SVGSVGElement;
    // The lit sign's own scale must not stack on the flight.
    ghost.removeAttribute("class");
    ghost.style.cssText = `position:absolute;left:${from.left - to.left}px;top:${from.top - to.top}px;width:${from.width}px;height:${from.height}px;color:${activeColor}`;
    layer.replaceChildren(ghost);
    const scale = Math.max(1, Math.min(to.width / from.width, to.height / from.height) * 0.92);
    const x = to.left + to.width / 2 - (from.left + from.width / 2);
    const y = to.top + to.height / 2 - (from.top + from.height / 2);
    const animation = ghost.animate(
      [
        { transform: "translate(0px, 0px) scale(1)", opacity: 1 },
        { transform: `translate(${x}px, ${y}px) scale(${scale})`, opacity: 0.9, offset: 0.6 },
        { transform: `translate(${x}px, ${y}px) scale(${scale * 1.06})`, opacity: 0 },
      ],
      { duration: 800, easing: `cubic-bezier(${ease.out.join(",")})`, fill: "forwards" },
    );
    flight.current = animation;
    animation.onfinish = () => ghost.remove();
    animation.oncancel = () => ghost.remove();
  };

  const keyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const node = gridRef.current;
    if (!node) return;
    // Narrow containers wrap earlier than `columns` says, so read what is on screen.
    const perRow = getComputedStyle(node).gridTemplateColumns.split(" ").length;
    const step: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: perRow, ArrowUp: -perRow, Home: -index, End: total - 1 - index };
    if (!(event.key in step)) return;
    event.preventDefault();
    const next = index + step[event.key];
    if (next < 0 || next >= total) return;
    choose(next);
    node.querySelectorAll("button")[next]?.focus();
  };

  const sign = (lit: boolean) => (
    <svg
      viewBox={`0 0 ${grid.cols * 100} ${grid.rows * 100}`}
      aria-hidden="true"
      focusable="false"
      className={cn("h-full w-full transition-[transform,color] duration-300 ease-out motion-reduce:transition-none", lit && "scale-[1.18]")}
      style={{ color: lit ? activeColor : color }}
    >
      <path d={d} fill="currentColor" />
    </svg>
  );

  return (
    <div
      role={selects ? undefined : label ? "img" : undefined}
      aria-label={selects ? undefined : label}
      aria-hidden={!selects && !label ? true : undefined}
      className={cn("@container relative w-full", className)}
    >
      <div
        ref={gridRef}
        role={selects ? "radiogroup" : undefined}
        aria-label={selects ? (label ?? "Choose a sign") : undefined}
        className="grid grid-cols-[repeat(var(--narrow),minmax(0,1fr))] gap-1 @sm:grid-cols-[repeat(var(--across),minmax(0,1fr))]"
        style={{ "--across": Math.max(1, across), "--narrow": Math.max(1, Math.min(4, across)) } as CSSProperties}
      >
        {Array.from({ length: total }, (_, index) =>
          selects ? (
            <button
              key={index}
              type="button"
              role="radio"
              aria-checked={index === active}
              aria-label={`Sign ${index + 1} of ${total}`}
              tabIndex={index === Math.max(0, active) ? 0 : -1}
              onClick={(event) => {
                choose(index);
                grow(event.currentTarget);
              }}
              onKeyDown={(event) => keyDown(event, index)}
              className="flex aspect-square min-h-11 cursor-pointer items-center justify-center rounded-md p-[14%] focus-visible:ring-2 focus-visible:ring-ring"
            >
              {sign(index === active)}
            </button>
          ) : (
            <span key={index} className="flex aspect-square items-center justify-center p-[14%]">
              {sign(index === active)}
            </span>
          ),
        )}
      </div>
      <div ref={ghostRef} aria-hidden="true" className="pointer-events-none absolute inset-0" />
    </div>
  );
}
