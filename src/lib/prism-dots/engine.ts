/**
 * Runs the dotted forms on one or several canvases: a cached still layer per canvas, and over it
 * the zone of colored dots that follows one shared pointer. One frame loop for all of them, which
 * sleeps when no dot is lit. Browser only: create it in an effect and call the disposer.
 */

import { createDotGrid } from "@/lib/dot-grid";
import { samplePrismShape, type PrismDot, type PrismShape } from "@/lib/prism-dots/shapes";
import { createRandom } from "@/lib/random";

export type PrismTone = "dark" | "light";

export interface PrismFieldSpec {
  /** The canvas to draw on. Its parent is the visible box; a canvas larger than it is cropped. */
  canvas: HTMLCanvasElement;
  /** Which dotted form to draw. */
  shape: PrismShape;
  /** Seed of the dots and their colors. */
  seed: number | string;
}

export interface PrismStageOptions {
  /** Light dots on black, or dark dots on paper. */
  tone: PrismTone;
  /** Reach of the colored zone in CSS px. */
  radius: number;
  /** Dots per canvas that hold a color at rest. */
  idleSparks: number;
}

interface Palette {
  greys: readonly string[];
  /** Punched into every resting dot to make it a ring. */
  hollow: string;
  colors: readonly string[];
  /** The two sides of a split dot. */
  red: string;
  blue: string;
  blend: GlobalCompositeOperation;
}

const PALETTES: Record<PrismTone, Palette> = {
  dark: {
    greys: ["#36363b", "#4b4b52", "#66666d", "#85858c", "#ababb1", "#d6d6da", "#ffffff"],
    hollow: "rgba(0,0,0,0.38)",
    colors: ["#ff6b78", "#ffab52", "#ffe477", "#6ee9a4", "#6fe0ee", "#7d97ff", "#bd8bff", "#ff8cda"],
    red: "#ff3d55",
    blue: "#3f6bff",
    blend: "lighter",
  },
  light: {
    greys: ["#cbc6bc", "#b4afa4", "#999389", "#7d786e", "#5f5a53", "#403c37", "#1c1a18"],
    hollow: "rgba(244,241,234,0.52)",
    colors: ["#d92d4a", "#d9650a", "#a87c00", "#11884a", "#0a839a", "#3455db", "#7c3fd1", "#c2267f"],
    red: "#e5243f",
    blue: "#2552e0",
    blend: "multiply",
  },
};

const MAX_DOTS = 1800;
/** Seconds the zone trails behind the pointer. */
const LAG = 0.12;
const PUSH = 3;
const SWEEP = 1.7;
const TAU = Math.PI * 2;
/** Dot diameter as a share of a grid cell. Neighbors on the diagonal lattice are 1.41 cells apart. */
const SHARE = 1.34;

interface Field {
  spec: PrismFieldSpec;
  box: HTMLElement;
  ctx: CanvasRenderingContext2D;
  still: HTMLCanvasElement;
  width: number;
  height: number;
  /** How far the canvas reaches past its box on each side. */
  padX: number;
  padY: number;
  dpr: number;
  cell: number;
  visible: boolean;
  /** The card is in the middle band of the screen. */
  middle: boolean;
  stale: boolean;
  /** Something other than the still picture is on the canvas. */
  painted: boolean;
  dots: readonly PrismDot[];
  x: Float32Array;
  y: Float32Array;
  r: Float32Array;
  grey: Uint8Array;
  hue: Uint8Array;
  ring: Uint8Array;
  /** Per dot: seconds of life after the zone leaves, reach factor, seconds per color, offset in time. */
  life: Float32Array;
  reach: Float32Array;
  beat: Float32Array;
  phase: Float32Array;
  until: Float32Array;
  ox: Float32Array;
  oy: Float32Array;
  /** Distance from the zone's center as a share of its reach, 0 outside it. */
  rim: Float32Array;
  /** Points along the form for the keyboard sweep, left to right. */
  path: { x: number; y: number }[];
  sway: Animation | null;
}

const disc = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  ctx.moveTo(x + r, y);
  ctx.arc(x, y, r, 0, TAU);
};

/** Points along a form: the mean height of its dots in columns from left to right. */
function spine(x: Float32Array, y: Float32Array, width: number) {
  const bins = Array.from({ length: 12 }, () => ({ x: 0, y: 0, n: 0 }));
  for (let i = 0; i < x.length; i++) {
    const bin = bins[Math.min(11, Math.max(0, Math.floor((x[i] / width) * 12)))];
    bin.x += x[i];
    bin.y += y[i];
    bin.n++;
  }
  return bins.filter((bin) => bin.n > 0).map((bin) => ({ x: bin.x / bin.n, y: bin.y / bin.n }));
}

/**
 * Draws the forms and runs their colored zone. `root` takes the pointer, touch and focus events;
 * each canvas sits in its own box inside it. Returns the disposer.
 */
export function createPrismStage(root: HTMLElement, specs: readonly PrismFieldSpec[], options: PrismStageOptions): () => void {
  const palette = PALETTES[options.tone];
  const radius = Math.max(0, options.radius) || 0;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const coarse = window.matchMedia("(pointer: coarse)");

  const fields: Field[] = [];
  for (const spec of specs) {
    const ctx = spec.canvas.getContext("2d");
    const box = spec.canvas.parentElement;
    if (!ctx || !box) continue;
    const none = new Float32Array(0);
    const bytes = new Uint8Array(0);
    fields.push({
      spec,
      box,
      ctx,
      still: document.createElement("canvas"),
      width: 0,
      height: 0,
      padX: 0,
      padY: 0,
      dpr: 1,
      cell: 0,
      visible: false,
      middle: false,
      stale: true,
      painted: false,
      dots: [],
      x: none,
      y: none,
      r: none,
      grey: bytes,
      hue: bytes,
      ring: bytes,
      life: none,
      reach: none,
      beat: none,
      phase: none,
      until: none,
      ox: none,
      oy: none,
      rim: none,
      path: [],
      sway: null,
    });
  }

  let disposed = false;
  let raf = 0;
  let buildRaf = 0;
  let last = 0;
  let clock = 0;
  // The pointer in client coordinates, and where the zone is on its way to it.
  let present = false;
  // Whether the keyboard sweep has put the zone on its path yet.
  let placed = false;
  let targetX = 0;
  let targetY = 0;
  let zoneX = 0;
  let zoneY = 0;
  let sweep: { field: Field; at: number } | null = null;

  function build(field: Field) {
    field.stale = false;
    const { canvas, shape, seed } = field.spec;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width < 2 || height < 2) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    field.width = width;
    field.height = height;
    field.dpr = dpr;
    field.padX = Math.max(0, (width - field.box.clientWidth) / 2);
    field.padY = Math.max(0, (height - field.box.clientHeight) / 2);
    let cell = Math.min(6.2, Math.max(3.8, Math.max(width / 0.8, height) / 78));
    let cols = 0;
    let rows = 0;
    let dots: PrismDot[] = [];
    for (let tries = 0; tries < 6; tries++) {
      cols = Math.ceil(width / cell);
      rows = Math.ceil(height / cell);
      dots = samplePrismShape(shape, cols, rows, width, height, seed);
      if (dots.length <= MAX_DOTS) break;
      cell *= Math.max(1.06, Math.sqrt(dots.length / MAX_DOTS));
    }
    if (dots.length > MAX_DOTS) dots = dots.slice(0, MAX_DOTS);
    field.cell = cell;
    field.dots = dots;

    const n = dots.length;
    const random = createRandom(`${shape}:${seed}:zone`);
    field.x = new Float32Array(n);
    field.y = new Float32Array(n);
    field.r = new Float32Array(n);
    field.grey = new Uint8Array(n);
    field.hue = new Uint8Array(n);
    field.ring = new Uint8Array(n);
    field.life = new Float32Array(n);
    field.reach = new Float32Array(n);
    field.beat = new Float32Array(n);
    field.phase = new Float32Array(n);
    field.until = new Float32Array(n);
    field.ox = new Float32Array(n);
    field.oy = new Float32Array(n);
    field.rim = new Float32Array(n);
    dots.forEach((dot, i) => {
      field.x[i] = (dot.col + 0.5) * cell;
      field.y[i] = (dot.row + 0.5) * cell;
      field.r[i] = (cell * SHARE * dot.size) / 2;
      field.grey[i] = Math.min(6, Math.floor(dot.level * 7));
      field.hue[i] = random.int(0, palette.colors.length - 1);
      field.ring[i] = random.chance(0.3) ? 1 : 0;
      field.life[i] = random.range(0.3, 0.9);
      field.reach[i] = random.range(0.72, 1.14);
      field.beat[i] = random.range(0.34, 0.7);
      field.phase[i] = random.range(0, 5);
    });
    field.path = spine(field.x, field.y, width);

    const w = Math.max(1, Math.round(width * dpr));
    const h = Math.max(1, Math.round(height * dpr));
    canvas.width = w;
    canvas.height = h;
    field.still.width = w;
    field.still.height = h;

    // Three passes of the dot grid make each dot a ring with its own center.
    const passes: [readonly string[], number][] = [
      [palette.greys, SHARE],
      [[palette.hollow], SHARE * 0.56],
      [palette.greys, SHARE * 0.24],
    ];
    passes.forEach(([colors, share], pass) => {
      const grid = createDotGrid(field.still, { cols, rows, cell, colors, dot: share });
      dots.forEach((dot, i) => {
        const at = dot.row * cols + dot.col;
        grid.color[at] = pass === 1 ? 1 : field.grey[i] + 1;
        grid.size[at] = dot.size;
        grid.target[at] = dot.size;
      });
      grid.draw({ dpr, force: true, clear: pass === 0 });
    });

    // A few single dots hold a color even at rest.
    const ink = field.still.getContext("2d");
    const bright = dots.map((_, i) => i).filter((i) => field.grey[i] >= 2);
    if (ink && bright.length) {
      ink.setTransform(dpr, 0, 0, dpr, 0, 0);
      const pick = createRandom(`${shape}:${seed}:sparks`);
      for (let k = 0; k < Math.min(options.idleSparks, bright.length); k++) {
        const i = bright[pick.int(0, bright.length - 1)];
        ink.fillStyle = palette.colors[pick.int(0, palette.colors.length - 1)];
        ink.beginPath();
        disc(ink, field.x[i], field.y[i], field.r[i] * 1.05);
        ink.fill();
        ink.fillStyle = palette.hollow;
        ink.beginPath();
        disc(ink, field.x[i], field.y[i], field.r[i] * 0.42);
        ink.fill();
      }
    }
    field.painted = false;
    blit(field);
  }

  function blit(field: Field) {
    const { ctx, still } = field;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    if (still.width && still.height) ctx.drawImage(still, 0, 0);
  }

  /** One field per frame, so that several cards do not block the page together. */
  function buildNext() {
    buildRaf = 0;
    if (disposed) return;
    const field = fields.find((f) => f.stale && f.visible);
    if (!field) return;
    build(field);
    if (reduced.matches) paintStill();
    else if (field.middle && coarse.matches) cross(field);
    else wake();
    scheduleBuild();
  }
  function scheduleBuild() {
    if (!disposed && !buildRaf && fields.some((f) => f.stale && f.visible)) buildRaf = requestAnimationFrame(buildNext);
  }

  /** The zone in the field's own coordinates. */
  function local(field: Field, clientX: number, clientY: number) {
    const rect = field.box.getBoundingClientRect();
    return {
      x: (clientX - rect.left) * (rect.width ? field.box.clientWidth / rect.width : 1) + field.padX,
      y: (clientY - rect.top) * (rect.height ? field.box.clientHeight / rect.height : 1) + field.padY,
    };
  }

  /** Lights, pushes and ages the dots, then draws them. Returns true while any dot is away from rest. */
  function step(field: Field, dt: number, moving: boolean): boolean {
    const n = field.dots.length;
    if (!n) return false;
    const zone = present || sweep ? local(field, zoneX, zoneY) : null;
    const near = zone && zone.x > -radius * 1.2 && zone.y > -radius * 1.2 && zone.x < field.width + radius * 1.2 && zone.y < field.height + radius * 1.2 ? zone : null;
    const ease = moving ? 1 - Math.exp(-14 * dt) : 1;
    const awake: number[] = [];
    for (let i = 0; i < n; i++) {
      let pushX = 0;
      let pushY = 0;
      // Only a dot at the rim right now splits; the trail behind keeps whole colors.
      field.rim[i] = 0;
      if (near) {
        const dx = field.x[i] - near.x;
        const dy = field.y[i] - near.y;
        const distance = Math.hypot(dx, dy);
        const reach = radius * field.reach[i];
        if (distance < reach) {
          field.until[i] = clock + (moving ? field.life[i] : 1);
          field.rim[i] = distance / reach;
          if (moving && distance > 0.01) {
            const force = (PUSH * (1 - distance / reach)) / distance;
            pushX = dx * force;
            pushY = dy * force;
          }
        }
      }
      if (moving) {
        field.ox[i] += (pushX - field.ox[i]) * ease;
        field.oy[i] += (pushY - field.oy[i]) * ease;
        if (!pushX && Math.abs(field.ox[i]) < 0.05) field.ox[i] = 0;
        if (!pushY && Math.abs(field.oy[i]) < 0.05) field.oy[i] = 0;
      }
      if (field.until[i] > clock || field.ox[i] || field.oy[i]) awake.push(i);
    }
    if (!awake.length) {
      if (field.painted) blit(field);
      field.painted = false;
      return false;
    }
    draw(field, awake, moving);
    return true;
  }

  function draw(field: Field, awake: readonly number[], moving: boolean) {
    const { ctx, dpr } = field;
    blit(field);
    field.painted = true;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Lift the resting dots that are about to be redrawn.
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = "#000";
    ctx.beginPath();
    for (const i of awake) disc(ctx, field.x[i], field.y[i], field.r[i] + 0.35);
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";

    const lit: number[] = [];
    const split: number[] = [];
    const resting: number[] = [];
    for (const i of awake) {
      if (field.until[i] <= clock) resting.push(i);
      else if (moving && field.rim[i] > 0.84) split.push(i);
      else lit.push(i);
    }
    const px = (i: number) => field.x[i] + field.ox[i];
    const py = (i: number) => field.y[i] + field.oy[i];
    const hue = (i: number) => {
      const turn = moving ? Math.floor((clock + field.phase[i]) / field.beat[i]) : 0;
      return (field.hue[i] + turn * 3) % palette.colors.length;
    };
    const fill = (color: string, list: readonly number[], share: number, shift = 0, only?: (i: number) => boolean) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (const i of list) {
        if (only && !only(i)) continue;
        // A split dot's two halves part along the push, away from the center and toward it.
        const length = shift ? Math.hypot(field.ox[i], field.oy[i]) || 1 : 1;
        disc(ctx, px(i) + (field.ox[i] / length) * shift, py(i) + (field.oy[i] / length) * shift, field.r[i] * share);
      }
      ctx.fill();
    };

    palette.greys.forEach((grey, g) => {
      if (resting.some((i) => field.grey[i] === g)) fill(grey, resting, 1, 0, (i) => field.grey[i] === g);
    });
    // Colored dots are a little fuller than grey ones, so the zone glows.
    palette.colors.forEach((color, k) => fill(color, lit, 1.12, 0, (i) => hue(i) === k));
    fill(palette.hollow, lit, 0.56, 0, (i) => !field.ring[i]);
    palette.colors.forEach((color, k) => fill(color, lit, 0.24, 0, (i) => !field.ring[i] && hue(i) === k));
    // Some are rings around another color.
    palette.colors.forEach((color, k) => fill(color, lit, 0.5, 0, (i) => field.ring[i] === 1 && (hue(i) + 3) % palette.colors.length === k));

    ctx.globalCompositeOperation = palette.blend;
    fill(palette.red, split, 0.72, 1.3);
    fill(palette.blue, split, 0.72, -1.3);
    ctx.globalCompositeOperation = "source-over";
  }

  function tick(now: number) {
    raf = 0;
    if (disposed || document.hidden || reduced.matches) return;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    clock += dt;

    if (sweep) {
      sweep.at += dt / SWEEP;
      const { field, at } = sweep;
      const path = field.path;
      if (at >= 1 || !path.length) sweep = null;
      else {
        const p = at * (path.length - 1);
        const a = path[Math.floor(p)];
        const b = path[Math.min(path.length - 1, Math.floor(p) + 1)];
        const t = p - Math.floor(p);
        const rect = field.box.getBoundingClientRect();
        targetX = rect.left + a.x + (b.x - a.x) * t - field.padX;
        targetY = rect.top + a.y + (b.y - a.y) * t - field.padY;
        if (!placed) {
          zoneX = targetX;
          zoneY = targetY;
          placed = true;
        }
      }
    }
    const blend = 1 - Math.exp(-dt / LAG);
    zoneX += (targetX - zoneX) * blend;
    zoneY += (targetY - zoneY) * blend;

    let lit = false;
    for (const field of fields) {
      if (field.visible && !field.stale) lit = step(field, dt, true) || lit;
    }
    if (lit || sweep || (present && Math.hypot(targetX - zoneX, targetY - zoneY) > 0.5)) raf = requestAnimationFrame(tick);
    else last = 0;
  }

  function wake() {
    if (!disposed && !raf && !document.hidden && !reduced.matches && fields.some((f) => f.visible)) {
      last = 0;
      raf = requestAnimationFrame(tick);
    }
  }

  /** Reduced motion: color the zone where the pointer is, and nothing else moves. */
  function paintStill() {
    zoneX = targetX;
    zoneY = targetY;
    for (const field of fields) {
      if (!field.visible || field.stale) continue;
      field.until.fill(0);
      field.ox.fill(0);
      field.oy.fill(0);
      step(field, 0, false);
    }
  }

  function move(clientX: number, clientY: number) {
    sweep = null;
    targetX = clientX;
    targetY = clientY;
    // A pointer that arrives starts the zone where it is, without a flight across the page.
    if (!present) {
      zoneX = clientX;
      zoneY = clientY;
    }
    present = true;
    if (reduced.matches) paintStill();
    else wake();
  }

  function leave() {
    if (!present && !sweep) return;
    present = false;
    sweep = null;
    if (reduced.matches) paintStill();
    else wake();
  }

  function cross(field: Field) {
    if (present || reduced.matches || field.stale || !field.path.length) return;
    sweep = { field, at: 0 };
    placed = false;
    wake();
  }

  const onPointer = (event: PointerEvent) => {
    if (event.pointerType !== "touch") move(event.clientX, event.clientY);
  };
  const onPointerOut = (event: PointerEvent) => {
    if (event.pointerType !== "touch") leave();
  };
  // Touch events keep coming while the page scrolls; pointer events would be cancelled.
  const onTouch = (event: TouchEvent) => {
    const touch = event.touches[0];
    if (touch) move(touch.clientX, touch.clientY);
  };
  const onFocus = (event: FocusEvent) => {
    const target = event.target;
    if (!(target instanceof Element) || !target.matches(":focus-visible")) return;
    const field = fields.find((f) => target.contains(f.box));
    if (!field || field.stale) return;
    if (!reduced.matches) {
      leave();
      cross(field);
      return;
    }
    const middle = field.path[Math.floor(field.path.length / 2)];
    if (!middle) return;
    const rect = field.box.getBoundingClientRect();
    move(rect.left + middle.x - field.padX, rect.top + middle.y - field.padY);
  };
  const onBlur = () => leave();

  root.addEventListener("pointermove", onPointer, { passive: true });
  root.addEventListener("pointerdown", onPointer, { passive: true });
  root.addEventListener("pointerleave", onPointerOut);
  root.addEventListener("pointercancel", onPointerOut);
  root.addEventListener("touchstart", onTouch, { passive: true });
  root.addEventListener("touchmove", onTouch, { passive: true });
  root.addEventListener("touchend", leave);
  root.addEventListener("touchcancel", leave);
  root.addEventListener("focusin", onFocus);
  root.addEventListener("focusout", onBlur);

  /** A slow turn of the whole picture; the compositor does it, so the still layer stays cached. */
  function sway(field: Field) {
    const moving = field.visible && !document.hidden && !reduced.matches;
    if (!moving) {
      if (reduced.matches) {
        field.sway?.cancel();
        field.sway = null;
      } else field.sway?.pause();
      return;
    }
    if (!field.sway) {
      const turn = fields.indexOf(field) % 2 ? -0.9 : 0.9;
      field.sway = field.spec.canvas.animate(
        [{ transform: `rotate(${-turn}deg) translate3d(-2px, 1px, 0)` }, { transform: `rotate(${turn}deg) translate3d(2px, -1px, 0)` }],
        { duration: 10000, iterations: Infinity, direction: "alternate", easing: "ease-in-out", iterationStart: 0.5 },
      );
    }
    field.sway.play();
  }

  const seen = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const field = fields.find((f) => f.box === entry.target);
      if (!field) continue;
      field.visible = entry.isIntersecting;
      sway(field);
    }
    scheduleBuild();
    wake();
  });
  // On touch screens the zone crosses a card once as it scrolls into the middle.
  const middle = new IntersectionObserver(
    (entries) => {
      if (!coarse.matches) return;
      for (const entry of entries) {
        const field = fields.find((f) => f.box === entry.target);
        if (!field) continue;
        field.middle = entry.isIntersecting;
        if (field.middle) cross(field);
      }
    },
    { rootMargin: "-40% 0px -40% 0px" },
  );

  let resizeTimer = 0;
  // Sizes are read again after a resize, and after a zoom that only changes the pixel ratio.
  const onResize = () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      for (const field of fields) {
        const { canvas } = field.spec;
        if (canvas.clientWidth !== field.width || canvas.clientHeight !== field.height || dpr !== field.dpr) field.stale = true;
      }
      scheduleBuild();
    }, 120);
  };
  const resized = new ResizeObserver(onResize);
  window.addEventListener("resize", onResize);

  for (const field of fields) {
    seen.observe(field.box);
    middle.observe(field.box);
    resized.observe(field.box);
  }

  const onEnvironment = () => {
    for (const field of fields) {
      sway(field);
      if (reduced.matches && !field.stale) {
        field.until.fill(0);
        field.ox.fill(0);
        field.oy.fill(0);
        field.painted = false;
        blit(field);
      }
    }
    wake();
  };
  document.addEventListener("visibilitychange", onEnvironment);
  reduced.addEventListener("change", onEnvironment);

  return () => {
    disposed = true;
    cancelAnimationFrame(raf);
    cancelAnimationFrame(buildRaf);
    window.clearTimeout(resizeTimer);
    window.removeEventListener("resize", onResize);
    seen.disconnect();
    middle.disconnect();
    resized.disconnect();
    root.removeEventListener("pointermove", onPointer);
    root.removeEventListener("pointerdown", onPointer);
    root.removeEventListener("pointerleave", onPointerOut);
    root.removeEventListener("pointercancel", onPointerOut);
    root.removeEventListener("touchstart", onTouch);
    root.removeEventListener("touchmove", onTouch);
    root.removeEventListener("touchend", leave);
    root.removeEventListener("touchcancel", leave);
    root.removeEventListener("focusin", onFocus);
    root.removeEventListener("focusout", onBlur);
    document.removeEventListener("visibilitychange", onEnvironment);
    reduced.removeEventListener("change", onEnvironment);
    for (const field of fields) {
      field.sway?.cancel();
      field.still.width = 0;
      field.still.height = 0;
    }
  };
}
