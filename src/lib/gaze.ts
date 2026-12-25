/**
 * Eyes that watch: any number of pupils on one pointer listener and one spring loop. Each eye
 * aims from its own position; with no pointer they glance around, and each group (one character)
 * blinks on its own seeded schedule. Runs only while the host is on screen, the tab is visible and
 * the user hasn't asked for reduced motion, and sleeps between blinks once the pupils settle.
 * Framework-free: start it in an effect and dispose it in the cleanup. Browser only.
 *
 * It moves a pupil with the CSS `translate` property only, so `transform`, `scale` and `rotate`
 * stay yours. On an HTML pupil one unit is a CSS pixel; inside an SVG it is a viewBox unit.
 */

import { spring } from "@/lib/motion";
import { createRandom, type Random } from "@/lib/random";

/** A point in viewport coordinates, like `event.clientX` and `event.clientY`. */
export interface GazePoint {
  x: number;
  y: number;
}

export interface GazeEye {
  /** The element that moves. Give it no `translate` of its own; wrap it if you need one. */
  pupil: HTMLElement | SVGElement;
  /** The eye aims from the centre of this element, which should not move with the pupil. @default the pupil's parent */
  origin?: Element;
  /** Eyes with the same group are one character: they blink, glance and look together. @default "" */
  group?: string;
  /** Overrides `maxOffset` for this eye. */
  maxOffset?: number;
}

export interface GazeOptions {
  /** Element observed for size and visibility. The pointer is followed across the whole window. */
  host: Element;
  /** The pupils to move. The list is read once: create a new gaze when it changes. */
  eyes: readonly GazeEye[];
  /** How far a pupil travels from its resting place (CSS px in HTML, viewBox units in SVG). */
  maxOffset: number;
  /**
   * Glancing around while there is no pointer: never moved, left the window, or touch. Pass
   * `[min, max]` seconds between glances, or false to rest in the middle. @default [1.2, 3.2]
   */
  idle?: boolean | readonly [number, number];
  /** Seed for the blink and glance schedules. @default "gaze" */
  seed?: string | number;
  /**
   * Called when a group's eyes shut (`closed` true) or open again, whether from a scheduled
   * blink, `blink()` or `close()`. The gaze draws no lids: show the closed eyes here, for example
   * with a data attribute or a scale on the eye.
   */
  onLid?: (group: string, closed: boolean) => void;
}

export interface Gaze {
  /**
   * Shuts a group's eyes (all groups when omitted) for `ms` milliseconds, 120 by default. Ignored
   * while the gaze is stopped: offscreen, in a hidden tab or under reduced motion.
   */
  blink(group?: string, ms?: number): void;
  /** Holds the eyes shut until `open()`. It is a state, not motion, so it also works while stopped. */
  close(group?: string): void;
  /** Ends `close()` and any blink in progress. */
  open(group?: string): void;
  /**
   * Makes a group (all groups when omitted) look at an element's centre or a viewport point
   * instead of the pointer. Pass null to let go. Pupils stay centered under reduced motion.
   */
  lookAt(target: Element | GazePoint | null, group?: string): void;
  /** Measures positions again. Scrolling and resizing do this already; call it after other layout changes. */
  refresh(): void;
  /** Stops everything, removes every listener, observer and timer, and leaves the eyes open and centered. */
  dispose(): void;
}

const BLINK_MS = 120;
/** Shortest and longest wait between a group's blinks, in milliseconds. */
const BLINK_EVERY = [2500, 6000] as const;
/** Open-eyed time kept between one group's blink and another's scheduled one. */
const BLINK_GAP = 60;
/** Pointer distance, in CSS px, at which a pupil is fully turned. */
const REACH = 160;

interface Group {
  name: string;
  blinks: Random;
  glances: Random;
  nextBlink: number;
  /** End of a timed blink, or 0. */
  blinkUntil: number;
  held: boolean;
  closed: boolean;
  nextGlance: number;
  /** Idle direction, inside the unit circle. */
  glanceX: number;
  glanceY: number;
  look: Element | GazePoint | null;
  lookX: number;
  lookY: number;
}

interface Eye {
  pupil: HTMLElement | SVGElement;
  origin: Element;
  group: Group;
  max: number;
  originX: number;
  originY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Last offset written, in hundredths. */
  writtenX: number;
  writtenY: number;
}

export function createGaze(options: GazeOptions): Gaze {
  const { host, maxOffset, onLid } = options;
  const glanceEvery = options.idle === false ? null : typeof options.idle === "object" ? options.idle : ([1.2, 3.2] as const);
  const random = createRandom(options.seed ?? "gaze");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const groups: Group[] = [];
  const eyes: Eye[] = options.eyes.map((source) => {
    const name = source.group ?? "";
    let group = groups.find((g) => g.name === name);
    if (!group) {
      group = {
        name,
        blinks: random.fork(`blink:${name}`),
        glances: random.fork(`glance:${name}`),
        nextBlink: 0,
        blinkUntil: 0,
        held: false,
        closed: false,
        nextGlance: 0,
        glanceX: 0,
        glanceY: 0,
        look: null,
        lookX: 0,
        lookY: 0,
      };
      groups.push(group);
    }
    return {
      pupil: source.pupil,
      origin: source.origin ?? source.pupil.parentElement ?? source.pupil,
      group,
      max: source.maxOffset ?? maxOffset,
      originX: 0,
      originY: 0,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      writtenX: 0,
      writtenY: 0,
    };
  });

  let inView = false;
  let active = false;
  let disposed = false;
  let raf = 0;
  let timer = 0;
  let last = 0;
  /** True when cached positions are out of date. */
  let stale = true;
  let hasPointer = false;
  let pointerX = 0;
  let pointerY = 0;
  /** No scheduled blink starts before this, so two groups never blink at once. */
  let blinkFreeAt = 0;

  const syncLid = (group: Group) => {
    const closed = group.held || group.blinkUntil > 0;
    if (closed === group.closed) return;
    group.closed = closed;
    onLid?.(group.name, closed);
  };

  const shut = (group: Group, now: number, ms: number) => {
    group.blinkUntil = Math.max(group.blinkUntil, now + ms);
    blinkFreeAt = Math.max(blinkFreeAt, group.blinkUntil + BLINK_GAP);
    syncLid(group);
  };

  const scheduleBlink = (group: Group, now: number) => {
    group.nextBlink = now + group.blinks.range(BLINK_EVERY[0], BLINK_EVERY[1]);
  };

  const runSchedules = (now: number) => {
    for (let i = 0; i < groups.length; i++) {
      const group = groups[i];
      if (group.blinkUntil > 0 && now >= group.blinkUntil) {
        group.blinkUntil = 0;
        syncLid(group);
      }
      if (now >= group.nextBlink) {
        if (group.held) scheduleBlink(group, now);
        else if (now >= blinkFreeAt) {
          scheduleBlink(group, now);
          shut(group, now, BLINK_MS);
        }
      }
      if (glanceEvery && !hasPointer && now >= group.nextGlance) {
        const rng = group.glances;
        // Now and then back to the middle; otherwise a look to one side, more sideways than up or down.
        const reach = rng.chance(0.25) ? 0 : rng.range(0.5, 1);
        const angle = rng.range(0, Math.PI * 2);
        group.glanceX = Math.cos(angle) * reach;
        group.glanceY = Math.sin(angle) * reach * 0.6;
        group.nextGlance = now + rng.range(glanceEvery[0], glanceEvery[1]) * 1000;
      }
    }
  };

  const measure = () => {
    stale = false;
    for (let i = 0; i < eyes.length; i++) {
      const eye = eyes[i];
      const rect = eye.origin.getBoundingClientRect();
      eye.originX = rect.left + rect.width / 2;
      eye.originY = rect.top + rect.height / 2;
    }
    for (let i = 0; i < groups.length; i++) {
      const group = groups[i];
      const look = group.look;
      if (!look) continue;
      if ("getBoundingClientRect" in look) {
        const rect = look.getBoundingClientRect();
        group.lookX = rect.left + rect.width / 2;
        group.lookY = rect.top + rect.height / 2;
      } else {
        group.lookX = look.x;
        group.lookY = look.y;
      }
    }
  };

  const write = (eye: Eye) => {
    const x = Math.round(eye.x * 100);
    const y = Math.round(eye.y * 100);
    if (x === eye.writtenX && y === eye.writtenY) return;
    eye.writtenX = x;
    eye.writtenY = y;
    eye.pupil.style.translate = x || y ? `${x / 100}px ${y / 100}px` : "";
  };

  /** Steps every pupil toward what it is looking at. Returns true while any is still moving. */
  const step = (dt: number) => {
    let moving = false;
    for (let i = 0; i < eyes.length; i++) {
      const eye = eyes[i];
      const group = eye.group;
      let targetX = 0;
      let targetY = 0;
      if (group.look || hasPointer) {
        const dx = (group.look ? group.lookX : pointerX) - eye.originX;
        const dy = (group.look ? group.lookY : pointerY) - eye.originY;
        const distance = Math.hypot(dx, dy);
        const scale = distance > 0 ? (Math.min(1, distance / REACH) * eye.max) / distance : 0;
        targetX = dx * scale;
        targetY = dy * scale;
      } else if (glanceEvery) {
        targetX = group.glanceX * eye.max;
        targetY = group.glanceY * eye.max;
      }
      eye.vx += ((targetX - eye.x) * spring.smooth.stiffness - eye.vx * spring.smooth.damping) * dt;
      eye.vy += ((targetY - eye.y) * spring.smooth.stiffness - eye.vy * spring.smooth.damping) * dt;
      eye.x += eye.vx * dt;
      eye.y += eye.vy * dt;
      if (Math.abs(targetX - eye.x) < 0.02 && Math.abs(targetY - eye.y) < 0.02 && Math.abs(eye.vx) < 0.2 && Math.abs(eye.vy) < 0.2) {
        eye.x = targetX;
        eye.y = targetY;
        eye.vx = 0;
        eye.vy = 0;
      } else moving = true;
      write(eye);
    }
    return moving;
  };

  /** While the pupils rest, one timer covers the next blink, reopening or glance. */
  const sleep = (now: number) => {
    let due = Infinity;
    for (let i = 0; i < groups.length; i++) {
      const group = groups[i];
      if (group.blinkUntil > 0) due = Math.min(due, group.blinkUntil);
      due = Math.min(due, Math.max(group.nextBlink, blinkFreeAt));
      if (glanceEvery && !hasPointer && !group.look) due = Math.min(due, group.nextGlance);
    }
    if (due < Infinity) timer = window.setTimeout(wake, Math.max(0, Math.ceil(due - now)));
  };

  const tick = () => {
    raf = 0;
    if (!active) return;
    const now = performance.now();
    const dt = last ? Math.min(1 / 30, (now - last) / 1000) : 1 / 60;
    runSchedules(now);
    if (stale) measure();
    if (step(dt)) {
      last = now;
      raf = requestAnimationFrame(tick);
    } else {
      last = 0;
      sleep(now);
    }
  };

  function wake() {
    window.clearTimeout(timer);
    if (active && !raf) raf = requestAnimationFrame(tick);
  }

  const halt = () => {
    window.clearTimeout(timer);
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    last = 0;
    for (let i = 0; i < groups.length; i++) {
      groups[i].blinkUntil = 0;
      syncLid(groups[i]);
    }
  };

  const center = () => {
    for (let i = 0; i < eyes.length; i++) {
      const eye = eyes[i];
      eye.x = eye.y = eye.vx = eye.vy = 0;
      write(eye);
    }
  };

  /** Starts or stops to match visibility and the motion setting. */
  const update = () => {
    const run = !disposed && inView && !document.hidden && !reducedMotion.matches;
    if (reducedMotion.matches) center();
    if (run === active) return;
    active = run;
    if (!run) {
      halt();
      return;
    }
    const now = performance.now();
    blinkFreeAt = now;
    for (let i = 0; i < groups.length; i++) {
      const group = groups[i];
      scheduleBlink(group, now);
      group.nextGlance = now + group.glances.range(300, 1200);
    }
    stale = true;
    wake();
  };

  const losePointer = () => {
    if (!hasPointer) return;
    hasPointer = false;
    const now = performance.now();
    // Each character drifts off at its own moment.
    for (let i = 0; i < groups.length; i++) groups[i].nextGlance = now + groups[i].glances.range(400, 1400);
    wake();
  };

  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType === "touch") {
      losePointer();
      return;
    }
    hasPointer = true;
    pointerX = event.clientX;
    pointerY = event.clientY;
    wake();
  };

  const onLayout = () => {
    stale = true;
    wake();
  };

  const resizeObserver = new ResizeObserver(onLayout);
  const intersection = new IntersectionObserver((entries) => {
    inView = entries[entries.length - 1]?.isIntersecting ?? true;
    update();
  });

  resizeObserver.observe(host);
  intersection.observe(host);
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  document.documentElement.addEventListener("pointerleave", losePointer);
  // Capture, so scrolling any ancestor of the eyes counts.
  window.addEventListener("scroll", onLayout, { capture: true, passive: true });
  window.addEventListener("resize", onLayout);
  document.addEventListener("visibilitychange", update);
  reducedMotion.addEventListener("change", update);

  /** Runs `apply` on the named group, or on all of them. */
  const each = (name: string | undefined, apply: (group: Group) => void) => {
    if (disposed) return;
    for (const group of groups) if (name === undefined || group.name === name) apply(group);
  };

  return {
    blink(name, ms = BLINK_MS) {
      if (!active) return;
      const now = performance.now();
      each(name, (group) => shut(group, now, ms));
      wake();
    },
    close(name) {
      each(name, (group) => {
        group.held = true;
        syncLid(group);
      });
    },
    open(name) {
      each(name, (group) => {
        group.held = false;
        group.blinkUntil = 0;
        syncLid(group);
      });
      wake();
    },
    lookAt(target, name) {
      each(name, (group) => {
        group.look = target;
      });
      onLayout();
    },
    refresh: onLayout,
    dispose() {
      if (disposed) return;
      disposed = true;
      active = false;
      for (const group of groups) group.held = false;
      halt();
      center();
      resizeObserver.disconnect();
      intersection.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      document.documentElement.removeEventListener("pointerleave", losePointer);
      window.removeEventListener("scroll", onLayout, { capture: true });
      window.removeEventListener("resize", onLayout);
      document.removeEventListener("visibilitychange", update);
      reducedMotion.removeEventListener("change", update);
    },
  };
}
