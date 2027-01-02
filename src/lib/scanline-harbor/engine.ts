/**
 * Runs the scanline harbor: one loop drives the water, the swell, the crane that carries the
 * tracked box, the sliding view, the tiled border and the bobbing word. Browser only; no React.
 */

import { cssColorToRgb, observeTheme } from "@/lib/color";
import { runCanvasLoop } from "@/lib/glyph/canvas-loop";
import { resolveCanvasColors } from "@/lib/glyph/glyph-atlas";
import { createRandom } from "@/lib/random";
import {
  drawBox,
  drawCrane,
  drawFront,
  drawShip,
  drawStatic,
  drawTruck,
  drawWater,
  findBox,
  makeLayout,
  ROW,
  type BoxStage,
  type HarborColors,
  type HarborLayout,
} from "@/lib/scanline-harbor/scene";

export interface HarborSettings {
  /** Where the tracked box should be. */
  stage: BoxStage;
  /** Number of the tracked box. */
  tracked: number;
  /** Number of a stacked box picked with the search, or null. */
  found: number | null;
  ink: string;
  highlight: string;
  paper: string;
  border: string;
  seed: number;
}

export interface HarborElements {
  /** Whole section: tiles and sheet. */
  host: HTMLElement;
  /** Tiled border canvas, as large as the host. */
  tiles: HTMLCanvasElement;
  /** The paper sheet. */
  sheet: HTMLElement;
  /** Harbor canvas, as large as the sheet. */
  canvas: HTMLCanvasElement;
  /** Space in the sheet left for the scene. */
  area: HTMLElement;
  /** Label of the highlighted box. Positioned only while its CSS position is absolute. */
  label: HTMLElement;
  /** Line from the label to the box. */
  leader: HTMLElement;
  /** Small count shown over a pointed stack. */
  tally: HTMLElement;
  /** The headline word that bobs, if the title has one. */
  bob: () => HTMLElement | null;
}

export interface HarborEngine {
  update(): void;
  relayout(): void;
  /** Number of boxes in the stack that holds this box, or null if the port has no such box. */
  has(number: number): { stack: string } | null;
  /** Pointer position in client px; ripples the border or counts a stack. */
  point(clientX: number, clientY: number): void;
  leave(): void;
  dispose(): void;
}

interface Ripple {
  x: number;
  y: number;
  born: number;
}

const TILE = 10;
const REVEAL = 1.2;
// The scene is repainted at most about 30 times a second.
const FRAME = 1 / 30;

export function createHarborEngine(elements: HarborElements, read: () => HarborSettings): HarborEngine {
  const { host, tiles, sheet, canvas, area, label, leader, tally } = elements;
  const ctx = canvas.getContext("2d");
  const tileCtx = tiles.getContext("2d");
  const backdrop = document.createElement("canvas");
  const back = backdrop.getContext("2d");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  let settings = read();
  let layout: HarborLayout | null = null;
  let colors: HarborColors = { ink: settings.ink, highlight: settings.highlight, paper: settings.paper };
  let ramp: string[] = [];
  let dpr = 1;
  let clock = 0;
  let isStill = reducedMotion.matches;

  // The carrying crane.
  let tip = 0;
  let tipSpeed = 0;
  let hook = 0;
  let hookSpeed = 0;
  let swing = 0;
  let swingSpeed = 0;
  let carrying = false;
  let resting: BoxStage = settings.stage;
  let drive = 0;
  let pan = 0;
  let panSpeed = 0;
  let hovered: { name: string; since: number } | null = null;
  let ripples: Ripple[] = [];
  let tileState = new Float32Array(0);
  let tileCols = 0;
  let tileRows = 0;
  // The sheet inside the host, in host px.
  let inner = { x: 0, y: 0, w: 0, h: 0 };
  let lastDrawn = -1;
  let dirty = true;
  let tilesDirty = true;
  let placed = "";

  const resolve = () => {
    const [ink, highlight, paper, border] = resolveCanvasColors([settings.ink, settings.highlight, settings.paper, settings.border], host);
    colors = { ink, highlight, paper };
    const [r, g, b] = cssColorToRgb(border, host);
    // Seven shades of the border color, from deep water to foam.
    ramp = [-0.5, -0.3, -0.1, 0.12, 0.38, 0.62, 0.84].map((t) => {
      const to = t < 0 ? 0 : 255;
      const k = Math.abs(t);
      return `rgb(${Math.round(r + (to - r) * k)} ${Math.round(g + (to - g) * k)} ${Math.round(b + (to - b) * k)})`;
    });
    dirty = true;
    tilesDirty = true;
  };

  /* ------------------------------------------------------------------------------ geometry */

  const swell = () => (isStill ? 0 : Math.round(Math.sin(clock * 1.25) * 2));

  /** Top-left of the tracked box at a stage, with the swell and the truck's drive. */
  const spot = (stage: BoxStage) => {
    if (!layout) return { x: 0, y: 0 };
    const at = layout.spots[stage];
    return { x: at.x + (stage === "road" ? drive : 0), y: at.y + (stage === "sea" ? swell() : 0) };
  };

  const safeHeight = () => (layout ? layout.crane.tipY + 24 : 0);
  /** Where the trolley waits between jobs: out over the river, clear of the label. */
  const parking = () => (layout ? layout.crane.x - (layout.crane.x - layout.crane.left) * 0.4 : 0);

  /** Puts everything where it belongs, without travel. */
  const park = () => {
    if (!layout) return;
    carrying = false;
    resting = settings.stage;
    drive = resting === "road" ? layout.drive : 0;
    tip = parking();
    tipSpeed = hookSpeed = swing = swingSpeed = 0;
    hook = safeHeight();
    pan = panGoal();
    panSpeed = 0;
  };

  function panGoal(): number {
    if (!layout || settings.found === null) return 0;
    const hit = findBox(layout, settings.found);
    if (!hit) return 0;
    const offset = hit.box.x + layout.boxWidth / 2 - layout.width / 2;
    return Math.max(-layout.margin, Math.min(layout.margin, offset * 0.6));
  }

  const measure = () => {
    const outer = host.getBoundingClientRect();
    const scale = outer.width > 0 ? host.clientWidth / outer.width : 1;
    const box = sheet.getBoundingClientRect();
    inner = { x: (box.left - outer.left) * scale, y: (box.top - outer.top) * scale, w: sheet.clientWidth, h: sheet.clientHeight };
    const room = area.getBoundingClientRect();
    // The scene stands on the bottom of its space, so a label stacked underneath never covers it.
    return { top: (room.top - box.top) * scale, bottom: Math.min(inner.h, (room.top + room.height - box.top) * scale) };
  };

  const rebuild = () => {
    const { top, bottom } = measure();
    layout = makeLayout({ width: inner.w, height: Math.round(bottom), top, tracked: settings.tracked, seed: settings.seed });
    canvas.width = Math.max(1, Math.round(inner.w * dpr));
    canvas.height = Math.max(1, Math.round(inner.h * dpr));
    backdrop.width = Math.max(1, Math.round((inner.w + layout.margin * 2) * dpr));
    backdrop.height = Math.max(1, Math.round(layout.height * dpr));
    // After a resize the box keeps its stage and the crane starts above it.
    park();
    dirty = true;
    tilesDirty = true;
    placed = "";
  };

  const paintBackdrop = () => {
    if (!back || !layout) return;
    back.setTransform(1, 0, 0, 1, 0, 0);
    back.clearRect(0, 0, backdrop.width, backdrop.height);
    back.setTransform(dpr, 0, 0, dpr, layout.margin * dpr, 0);
    drawStatic(back, layout, colors, settings.seed);
    dirty = false;
  };

  /* ------------------------------------------------------------------------------- motion */

  /** Accelerates toward `goal` and brakes in time. Returns the new position and speed. */
  const approach = (at: number, speed: number, goal: number, dt: number, top: number, accel: number): [number, number] => {
    const left = goal - at;
    const wanted = Math.sign(left) * Math.min(top, Math.abs(left) * 4, Math.sqrt(2 * accel * Math.abs(left)));
    const next = speed + Math.max(-accel * dt, Math.min(accel * dt, wanted - speed));
    const moved = at + next * dt;
    if (Math.abs(goal - moved) < 0.6 && Math.abs(next) < 24) return [goal, 0];
    return [moved, next];
  };

  /** The crane's job: fetch the box if it is in the wrong place, then set it down. */
  const work = (dt: number) => {
    if (!layout) return;
    const target = settings.stage;
    const half = layout.boxWidth / 2;
    const safe = safeHeight();
    const wanted = target === "road" && resting === "road" && !carrying ? layout.drive : 0;
    drive += (wanted - drive) * (1 - Math.exp(-3 * dt));
    if (Math.abs(wanted - drive) < 0.3) drive = wanted;

    const before = tipSpeed;
    let settled = false;
    const errand = carrying ? target : resting !== target ? resting : null;
    if (errand === null) {
      [hook, hookSpeed] = approach(hook, hookSpeed, safe, dt, 200, 480);
      [tip, tipSpeed] = approach(tip, tipSpeed, parking(), dt, 130, 260);
    } else {
      const at = spot(errand);
      const goalX = at.x + half;
      const goalY = at.y - 2 * ROW;
      if (Math.abs(tip - goalX) > 0.8) {
        // Lift clear of the stacks before swinging across.
        if (hook > safe + 1) [hook, hookSpeed] = approach(hook, hookSpeed, safe, dt, 220, 560);
        else {
          hook = safe;
          hookSpeed = 0;
          [tip, tipSpeed] = approach(tip, tipSpeed, goalX, dt, 250, 340);
        }
      } else {
        tip = goalX;
        tipSpeed = 0;
        settled = true;
        const calm = Math.abs(Math.sin(swing) * (hook - layout.crane.tipY)) < 2.5;
        if (calm) [hook, hookSpeed] = approach(hook, hookSpeed, goalY, dt, 210, 520);
        if (hook === goalY && calm) {
          if (carrying) {
            carrying = false;
            resting = target;
          } else carrying = true;
        }
      }
    }
    // A pendulum under the jib's tip: starting and stopping set it swinging.
    const length = Math.max(36, hook - layout.crane.tipY);
    const push = dt > 0 ? (tipSpeed - before) / dt : 0;
    const damping = settled ? 5 : 1.3;
    swingSpeed += ((-900 / length) * Math.sin(swing) - (push / length) * Math.cos(swing) * 0.6 - damping * swingSpeed) * dt;
    swing += swingSpeed * dt;
    swing = Math.max(-0.32, Math.min(0.32, swing));
    if (Math.abs(swing) < 0.002 && Math.abs(swingSpeed) < 0.01) swing = swingSpeed = 0;
  };

  /** Where the tracked box is drawn now, in scene px. */
  const boxNow = () => {
    if (!layout) return { x: 0, y: 0 };
    if (!carrying) return spot(resting);
    const length = hook - layout.crane.tipY;
    return { x: tip + Math.sin(swing) * length - layout.boxWidth / 2, y: hook + 2 * ROW };
  };

  /* ------------------------------------------------------------------------------ drawing */

  /**
   * The lines are drawn from the middle to both sides, bottom to top: erases what isn't there yet.
   * One erase at the end is far cheaper than drawing everything through a clip of hundreds of strips.
   */
  const hideUndrawn = (width: number, height: number) => {
    if (!ctx) return;
    const rows = Math.ceil(height / ROW);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = "#000";
    for (let k = 0; k < rows; k++) {
      const start = ((rows - 1 - k) / rows) * REVEAL * 1.15;
      const p = Math.max(0, Math.min(1, (clock - start) / (REVEAL * 0.4)));
      const reach = Math.round((1 - (1 - p) ** 3) * (width / 2 + 2) * dpr);
      const middle = Math.round((width / 2) * dpr);
      if (reach >= middle) continue;
      const y = k * ROW * dpr;
      ctx.fillRect(0, y, middle - reach, ROW * dpr);
      ctx.fillRect(middle + reach, y, canvas.width - middle - reach, ROW * dpr);
    }
    ctx.globalCompositeOperation = "source-over";
  };

  const paintScene = () => {
    if (!ctx || !layout) return;
    if (dirty) paintBackdrop();
    const { boxWidth, boxHeight, width, height, margin } = layout;
    const time = isStill ? 0 : Math.floor(clock * 9) / 9;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const shift = Math.round(pan);
    ctx.setTransform(dpr, 0, 0, dpr, -shift * dpr, 0);
    drawWater(ctx, layout, colors, time);
    ctx.drawImage(backdrop, -margin, 0, backdrop.width / dpr, backdrop.height / dpr);

    const stack = hovered ? layout.stacks.find((item) => item.name === hovered?.name) : undefined;
    const counted = stack && hovered ? (isStill ? stack.boxes.length : Math.min(stack.boxes.length, 1 + Math.floor((clock - hovered.since) * 26))) : 0;
    if (stack) for (let i = 0; i < counted; i++) drawBox(ctx, stack.boxes[i].x, stack.boxes[i].y, boxWidth, boxHeight, "solid", colors.ink, colors.paper);

    const dy = swell();
    drawShip(ctx, layout, colors, dy);
    drawTruck(ctx, layout, colors, Math.round(drive));

    if (layout.idle) {
      const idle = layout.idle;
      const idleTip = idle.left + (idle.x - idle.left) * 0.4;
      const sway = isStill ? 0 : Math.sin(clock * 0.9) * 3;
      const hookY = idle.tipY + 45;
      drawCrane(ctx, layout, idle, idleTip, idleTip + sway, hookY, colors);
      drawBox(ctx, idleTip + sway - boxWidth / 2, hookY + 2 * ROW, boxWidth, boxHeight, "dense", colors.ink, colors.paper);
    }
    const tipX = Math.max(layout.crane.left, Math.min(layout.crane.right, tip));
    drawCrane(ctx, layout, layout.crane, tipX, tipX + Math.sin(swing) * (hook - layout.crane.tipY), hook, colors);
    drawFront(ctx, layout, colors);

    const now = boxNow();
    const found = settings.found === null ? null : findBox(layout, settings.found);
    // Only one box wears the highlight: the searched one, else the tracked one.
    drawBox(ctx, Math.round(now.x), Math.round(now.y), boxWidth, boxHeight, "solid", found ? colors.ink : colors.highlight, colors.paper);
    if (found) drawBox(ctx, found.box.x, found.box.y, boxWidth, boxHeight, "solid", colors.highlight, colors.paper);
    if (!isStill && clock < REVEAL) hideUndrawn(width, height);
    ctx.restore();

    placeLabel(found ? found.box : now, shift);
    placeTally(stack, counted, shift);
  };

  const placeLabel = (box: { x: number; y: number }, shift: number) => {
    if (!layout) return;
    if (window.getComputedStyle(label).position !== "absolute") {
      label.style.transform = "";
      leader.style.opacity = "0";
      return;
    }
    const w = label.offsetWidth;
    const h = label.offsetHeight;
    const x = Math.round(box.x - shift);
    const middle = Math.round(box.y + layout.boxHeight / 2);
    // Beside the box, on the left where it fits, so the cable and the trolley above stay in view.
    const onLeft = x - w - 26 >= 12;
    const left = onLeft ? x - w - 26 : Math.max(12, Math.min(layout.width - w - 12, x + layout.boxWidth + 26));
    const top = Math.round(Math.max(8, Math.min(layout.height - h - 8, middle - h / 2)));
    const key = `${left},${top},${x},${middle}`;
    if (key === placed) return;
    placed = key;
    label.style.transform = `translate(${left}px, ${top}px)`;
    const from = onLeft ? left + w : x + layout.boxWidth;
    const to = onLeft ? x : left;
    leader.style.transform = `translate(${from}px, ${middle - 1}px) scaleX(${Math.max(0, to - from)})`;
    leader.style.opacity = "1";
  };

  const placeTally = (stack: HarborLayout["stacks"][number] | undefined, counted: number, shift: number) => {
    if (!layout || !stack) {
      tally.style.opacity = "0";
      return;
    }
    tally.style.opacity = "1";
    const text = `Stack ${stack.name}: ${counted}`;
    if (tally.textContent !== text) tally.textContent = text;
    const middle = (Math.max(0, stack.left - shift) + Math.min(layout.width, stack.right - shift)) / 2;
    const x = Math.round(Math.max(8, Math.min(layout.width - tally.offsetWidth - 8, middle - tally.offsetWidth / 2)));
    tally.style.transform = `translate(${x}px, ${Math.round(stack.top - tally.offsetHeight - 9)}px)`;
  };

  /** Water seen from above: square tiles whose shade rolls with noise and ripples. */
  const paintTiles = () => {
    if (!tileCtx || !ramp.length) return;
    const cols = Math.ceil(host.clientWidth / TILE);
    const rows = Math.ceil(host.clientHeight / TILE);
    if (cols !== tileCols || rows !== tileRows) {
      tileCols = cols;
      tileRows = rows;
      tileState = new Float32Array(cols * rows);
      const random = createRandom(`tiles:${settings.seed}`);
      const coarse = Array.from({ length: 256 }, () => random.next());
      const at = (x: number, y: number) => coarse[((x & 15) << 4) | (y & 15)];
      const noise = (x: number, y: number) => {
        const ix = Math.floor(x);
        const iy = Math.floor(y);
        const u = (x - ix) ** 2 * (3 - 2 * (x - ix));
        const v = (y - iy) ** 2 * (3 - 2 * (y - iy));
        return (at(ix, iy) * (1 - u) + at(ix + 1, iy) * u) * (1 - v) + (at(ix, iy + 1) * (1 - u) + at(ix + 1, iy + 1) * u) * v;
      };
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const big = noise(x / 11 + noise(x / 7, y / 7) * 1.6, y / 6);
          tileState[y * cols + x] = (big - 0.5) * 7.4 + (noise(x / 2.6, y / 2.2) - 0.5) * 2.2 + random.next() * 0.9 + 2.5;
        }
      }
    }
    tileCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const live = ripples.filter((ripple) => clock - ripple.born < 1.8);
    ripples = live;
    for (let y = 0; y < tileRows; y++) {
      for (let x = 0; x < tileCols; x++) {
        const px = x * TILE;
        const py = y * TILE;
        // Tiles fully under the sheet are never seen.
        if (px >= inner.x && py >= inner.y && px + TILE <= inner.x + inner.w && py + TILE <= inner.y + inner.h) continue;
        let value = tileState[y * tileCols + x];
        for (const ripple of live) {
          const age = clock - ripple.born;
          const ring = Math.hypot(px + TILE / 2 - ripple.x, py + TILE / 2 - ripple.y) - age * 110;
          if (ring > -26 && ring < 26) value += Math.cos((ring / 26) * Math.PI * 1.5) * 2.6 * (1 - age / 1.8);
        }
        tileCtx.fillStyle = ramp[Math.max(0, Math.min(ramp.length - 1, Math.round(value)))];
        tileCtx.fillRect(px, py, TILE, TILE);
        tileCtx.fillStyle = "rgb(255 255 255 / 0.22)";
        tileCtx.fillRect(px, py, TILE - 1, 1);
        tileCtx.fillRect(px, py + 1, 1, TILE - 2);
        tileCtx.fillStyle = "rgb(0 0 0 / 0.2)";
        tileCtx.fillRect(px, py + TILE - 1, TILE, 1);
        tileCtx.fillRect(px + TILE - 1, py, 1, TILE - 1);
      }
    }
    tilesDirty = false;
  };

  const bob = () => {
    const word = elements.bob();
    if (!word) return;
    word.style.transform = isStill ? "" : `translateY(${(Math.sin(clock * 2.1) * 3.5).toFixed(2)}px) rotate(${(Math.sin(clock * 1.3 + 1) * 2.4).toFixed(2)}deg)`;
  };

  /* -------------------------------------------------------------------------------- loop */

  let size = "";
  // Time that has passed since the last frame that did any work.
  let waiting = 0;
  let drawnDrive = 0;
  const loop = runCanvasLoop({
    host,
    canvas: tiles,
    resize: (frame) => {
      dpr = frame.dpr;
      size = `${frame.width}x${frame.height}x${frame.dpr}`;
      resolve();
      rebuild();
    },
    render: (frame) => {
      isStill = frame.still;
      dpr = frame.dpr;
      if (!layout) return;
      let dt = 0;
      if (frame.dt > 0) {
        waiting += frame.dt;
        if (waiting < FRAME - 0.004) return;
        // Capped so the crane and its swing stay stable after a slow frame.
        dt = Math.min(0.04, waiting);
        waiting = 0;
      }
      if (isStill) park();
      else if (dt > 0) {
        clock += dt;
        work(dt);
        [pan, panSpeed] = approach(pan, panSpeed, panGoal(), dt, 420, 900);
      }
      // Water alone only needs a new frame nine times a second.
      const step = Math.floor(clock * 9);
      const busy =
        dt === 0 ||
        clock < REVEAL + 0.5 ||
        carrying ||
        resting !== settings.stage ||
        tipSpeed !== 0 ||
        hookSpeed !== 0 ||
        swing !== 0 ||
        panSpeed !== 0 ||
        drive !== drawnDrive ||
        hovered !== null ||
        dirty;
      if (busy || step !== lastDrawn) {
        lastDrawn = step;
        drawnDrive = drive;
        paintScene();
      }
      if (tilesDirty || ripples.length || dt === 0) paintTiles();
      bob();
    },
  });

  const kick = () => {
    loop.wake();
    loop.redraw();
  };

  const relayout = () => {
    resolve();
    rebuild();
    kick();
  };

  const areaObserver = new ResizeObserver(() => {
    const key = `${area.offsetTop},${area.offsetHeight},${sheet.clientWidth},${sheet.clientHeight}`;
    if (key === areaKey) return;
    const first = areaKey === "";
    areaKey = key;
    if (!first && size) relayout();
  });
  let areaKey = "";
  areaObserver.observe(area);

  const unobserveTheme = observeTheme(() => {
    resolve();
    kick();
  });

  return {
    update() {
      const next = read();
      const before = settings;
      settings = next;
      if (next.ink !== before.ink || next.highlight !== before.highlight || next.paper !== before.paper || next.border !== before.border) resolve();
      if (next.seed !== before.seed || next.tracked !== before.tracked) {
        relayout();
        return;
      }
      placed = "";
      kick();
    },
    relayout,
    has(number) {
      const hit = layout ? findBox(layout, number) : null;
      return hit ? { stack: hit.stack.name } : null;
    },
    point(clientX, clientY) {
      if (!layout) return;
      const outer = host.getBoundingClientRect();
      const scale = outer.width > 0 ? host.clientWidth / outer.width : 1;
      const x = (clientX - outer.left) * scale;
      const y = (clientY - outer.top) * scale;
      const sx = x - inner.x;
      const sy = y - inner.y;
      if (sx < 0 || sy < 0 || sx > inner.w || sy > inner.h) {
        const last = ripples[ripples.length - 1];
        if (!isStill && (!last || clock - last.born > 0.12 || Math.hypot(last.x - x, last.y - y) > 36)) {
          ripples = [...ripples.slice(-5), { x, y, born: clock }];
          loop.wake();
        }
        if (hovered) {
          hovered = null;
          kick();
        }
        return;
      }
      const at = sx + Math.round(pan);
      const stack = layout.stacks.find((item) => at >= item.left && at <= item.right && sy >= item.top - 6 && sy <= (layout?.ground ?? 0));
      const name = stack?.name ?? null;
      if (name !== (hovered?.name ?? null)) {
        hovered = name ? { name, since: clock } : null;
        kick();
      }
    },
    leave() {
      if (!hovered) return;
      hovered = null;
      kick();
    },
    dispose() {
      areaObserver.disconnect();
      unobserveTheme();
      loop.dispose();
    },
  };
}
