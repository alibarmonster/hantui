/**
 * Moves the resident of the Swatch Drawer Board around the DOM: finds the open card, measures it
 * again on every frame of a hop (the row is still moving while the solid is in the air), draws the
 * solid and its shadow, and lets it fall asleep behind the last card. Browser only.
 */

import { animate, type AnimationPlaybackControls } from "motion/react";
import type { Vec3 } from "@/lib/color";
import {
  blendColor,
  blendShape,
  footDepth,
  HOP_TAKEOFF,
  hopFrame,
  paintResident,
  residentPicture,
  SHAPES,
} from "@/lib/swatch-drawer/resident";

/** Side of the resident's canvas in CSS pixels, large enough for the biggest stretch. */
export const RESIDENT_CANVAS = 220;

export interface ResidentElements {
  /** The positioned box the resident moves over. Cards inside it carry `data-swatch`. */
  board: HTMLElement;
  /** A layer covering the board; it is clipped while the resident is behind a card. */
  layer: HTMLElement;
  /** Canvas of `RESIDENT_CANVAS` square, absolutely placed at the layer's top left. */
  canvas: HTMLCanvasElement;
  /** Round shadow, absolutely placed at the layer's top left. */
  shadow: HTMLElement;
  /** Small sleep mark, absolutely placed at the layer's top left. */
  snore: HTMLElement;
}

export interface Resident {
  /** Hop to the open card, or to sleep behind the card `sleepId` when `openId` is null. */
  moveTo(openId: string | null, sleepId: string | null): void;
  /** A small hop on the spot, to answer a copy. */
  cheer(): void;
  /** Stops every animation, timer and observer. */
  dispose(): void;
}

interface Pose {
  x: number;
  ground: number;
  lift: number;
  size: number;
  points: readonly number[];
  color: Vec3;
  spin: number;
  /** Everything below this board height is hidden: the card it sleeps behind. */
  clip: number | null;
}

interface Goal {
  x: number;
  ground: number;
  size: number;
  clip: number | null;
  points: readonly number[];
  color: Vec3;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function createResident({ board, layer, canvas, shadow, snore }: ResidentElements): Resident {
  const context = canvas.getContext("2d");
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(RESIDENT_CANVAS * dpr);
  canvas.height = Math.round(RESIDENT_CANVAS * dpr);

  let openId: string | null = null;
  let sleepId: string | null = null;
  let pose: Pose | null = null;
  let hop: AnimationPlaybackControls | null = null;
  let blinkTimer = 0;
  let blinkEnd = 0;
  let disposed = false;

  const card = (id: string) => board.querySelector<HTMLElement>(`[data-swatch="${CSS.escape(id)}"]`);

  /** Where the resident belongs right now, measured from the live layout. */
  const goal = (): Goal | null => {
    const id = openId ?? sleepId;
    const element = id === null ? null : card(id);
    if (!element) return null;
    const outer = board.getBoundingClientRect();
    const scale = board.offsetWidth > 0 ? outer.width / board.offsetWidth || 1 : 1;
    const rect = element.getBoundingClientRect();
    const left = (rect.left - outer.left) / scale;
    const top = (rect.top - outer.top) / scale;
    const width = rect.width / scale;
    const height = rect.height / scale;
    const body = (element.dataset.body ?? "128,128,128").split(",").map(Number) as Vec3;
    const points = SHAPES[Number(element.dataset.shape ?? 0) % SHAPES.length];

    if (openId === null) {
      // Asleep: it keeps the look it had, peeking over the last card.
      const size = clamp(Math.min(width * 0.4, height * 0.4), 24, 50);
      return {
        x: left + width - size * 0.68,
        ground: top + size * 0.24,
        size,
        clip: top,
        points: pose?.points ?? points,
        color: pose?.color ?? body,
      };
    }

    const drawer = element.querySelector<HTMLElement>("[data-drawer]");
    const strips = Math.max(0.3, Number(element.dataset.strip ?? 0.4));
    // Stacked layout: the strips lie under the card instead of beside it.
    if (drawer && drawer.offsetTop > 1) {
      return {
        x: left + width * 0.8,
        ground: top + height - 10,
        size: clamp(drawer.offsetHeight * 0.52, 20, 50),
        clip: null,
        points,
        color: body,
      };
    }
    return {
      x: left + width * (1 - strips / 2),
      ground: top + height - Math.max(12, height * 0.11),
      size: clamp(Math.min(width * strips * 0.62, height * 0.4), 24, 88),
      clip: null,
      points,
      color: body,
    };
  };

  const draw = (current: Pose, sx: number, sy: number, shut: boolean) => {
    if (!context) return;
    const foot = footDepth(current.points, current.size);
    const centerY = current.ground - current.lift - foot;
    const half = RESIDENT_CANVAS / 2;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, RESIDENT_CANVAS, RESIDENT_CANVAS);
    const picture = residentPicture({
      points: current.points,
      color: current.color,
      spin: current.spin,
      size: current.size,
      shut,
    });
    paintResident(context, picture, half, half, { sx, sy }, foot);
    canvas.style.transform = `translate(${current.x - half}px, ${centerY - half}px)`;
    canvas.style.opacity = "1";

    // The shadow stays on the ground and fades as the solid leaves it.
    const width = current.size * 0.86 * sx * clamp(1 - current.lift / 300, 0.45, 1);
    const height = current.size * 0.24;
    shadow.style.width = `${width}px`;
    shadow.style.height = `${height}px`;
    shadow.style.transform = `translate(${current.x - width / 2}px, ${current.ground - height / 2}px)`;
    shadow.style.opacity = String(0.2 * clamp(1 - current.lift / 170, 0.2, 1));

    layer.style.clipPath =
      current.clip === null ? "none" : `inset(-200px -200px ${Math.max(-200, board.offsetHeight - current.clip)}px -200px)`;
  };

  const hide = () => {
    canvas.style.opacity = "0";
    shadow.style.opacity = "0";
    snore.style.opacity = "0";
    pose = null;
  };

  const rest = () => {
    const target = goal();
    if (!target) {
      hide();
      return;
    }
    pose = { ...target, lift: 0, spin: 0 };
    const asleep = openId === null;
    draw(pose, 1, 1, asleep);
    snore.style.transform = `translate(${pose.x + pose.size * 0.42}px, ${pose.ground - pose.size * 1.25}px)`;
    snore.style.opacity = asleep ? "1" : "0";
  };

  const scheduleBlink = (delay: number) => {
    window.clearTimeout(blinkTimer);
    window.clearTimeout(blinkEnd);
    blinkTimer = window.setTimeout(() => {
      if (pose && openId !== null && !hop && !document.hidden && !still()) {
        draw(pose, 1, 1, true);
        blinkEnd = window.setTimeout(() => {
          if (pose && !hop) draw(pose, 1, 1, false);
        }, 130);
      }
      scheduleBlink(2600 + ((delay * 7) % 2300));
    }, delay);
  };

  const stop = () => {
    hop?.stop();
    hop = null;
  };

  const jump = (cheering: boolean) => {
    const first = goal();
    if (!first) {
      stop();
      hide();
      return;
    }
    if (!pose) {
      rest();
      return;
    }
    const running = hop !== null;
    if (still()) {
      stop();
      rest();
      // Reduced motion: a fade from place to place.
      animate(canvas, { opacity: [0, 1] }, { duration: 0.24 });
      return;
    }
    stop();
    snore.style.opacity = "0";
    const from: Pose = { ...pose };
    // Already well off the ground: it only needs a little more height to change course.
    const inAir = from.lift > 12;
    const distance = Math.hypot(first.x - from.x, first.ground - from.ground);
    const arc = cheering
      ? from.size * 0.45
      : inAir
        ? Math.min(60, distance * 0.2)
        : clamp(34 + distance * 0.22 + Math.max(0, from.ground - first.ground) * 0.35, 34, 160);
    // One forward somersault, finishing upright wherever it was in the last one.
    const turn = Math.PI * 2;
    const spin = cheering ? 0 : turn * Math.ceil((from.spin + turn * 0.45) / turn);

    hop = animate(0, 1, {
      duration: cheering ? 0.46 : clamp(0.56 + distance / 2600, 0.56, 0.82),
      ease: "linear",
      onUpdate: (u) => {
        const target = goal();
        if (!target) return;
        // Redirected during a hop: no second crouch, so a fast sweep cannot pin it to the spot.
        const at = running ? HOP_TAKEOFF + u * (1 - HOP_TAKEOFF) : u;
        const frame = hopFrame(at);
        // On its way to bed it keeps the look it has.
        const keeps = cheering || openId === null;
        const clip = at > 0.62 && target.clip !== null ? target.clip : at < 0.32 ? from.clip : null;
        pose = {
          x: from.x + (target.x - from.x) * frame.travel,
          ground: from.ground + (target.ground - from.ground) * frame.travel,
          lift: from.lift * (1 - frame.travel) + arc * frame.lift,
          size: from.size + (target.size - from.size) * frame.blend,
          points: keeps ? from.points : blendShape(from.points, target.points, frame.blend),
          color: keeps ? from.color : blendColor(from.color, target.color, frame.blend),
          spin: from.spin + (spin - from.spin) * frame.turn,
          clip,
        };
        // A redirected hop eases into its stretch from the round shape it had in the air.
        const soft = running ? Math.min(1, u * 4) : 1;
        draw(pose, 1 + (frame.sx - 1) * soft, 1 + (frame.sy - 1) * soft, frame.shut);
      },
      onComplete: () => {
        hop = null;
        rest();
      },
    });
  };

  // Cards change width while a row springs and when the board is resized.
  const observer = new ResizeObserver(() => {
    if (!hop) rest();
  });
  const watch = () => {
    observer.observe(board);
    for (const element of board.querySelectorAll("[data-swatch]")) observer.observe(element);
  };

  watch();
  scheduleBlink(2400);

  return {
    moveTo(nextOpen, nextSleep) {
      if (disposed) return;
      const changed = nextOpen !== openId;
      openId = nextOpen;
      sleepId = nextSleep;
      watch();
      if (changed && pose) jump(false);
      else if (!hop) rest();
    },
    cheer() {
      if (!disposed && openId !== null && !hop && !still()) jump(true);
    },
    dispose() {
      disposed = true;
      stop();
      observer.disconnect();
      window.clearTimeout(blinkTimer);
      window.clearTimeout(blinkEnd);
    },
  };
}
