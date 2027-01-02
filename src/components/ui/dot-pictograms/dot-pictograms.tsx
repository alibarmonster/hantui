"use client";

import { useEffect, useRef } from "react";
import { observeTheme } from "@/lib/color";
import { createDotGrid } from "@/lib/dot-grid";
import { fieldSource, PICTOGRAM_SIZE, pictogramDuration, pictogramSource, type PictogramFinish, type PictogramMoment, type PictogramName } from "@/lib/dot-pictograms/render";
import { runCanvasLoop, type CanvasLoop } from "@/lib/glyph/canvas-loop";
import { duration as motionDuration } from "@/lib/motion";
import { cn } from "@/lib/utils";

export type { PictogramFinish, PictogramName } from "@/lib/dot-pictograms/render";

/** The flat colors of a picture. Any CSS color works, theme variables too. */
export interface PictogramColors {
  /** The tile behind the dots. Use "transparent" to show what is under it. */
  ground: string;
  /** Outlines, sides in shadow and dark faces. */
  ink: string;
  /** The main color of the objects. */
  base: string;
  /** Highlights, paper and the dog's coat. */
  light: string;
  /** The one thing to look at: sparks, hands, letters, the target. */
  accent: string;
  /** The pale dots of the field. */
  field: string;
}

export interface DotPictogramProps {
  /** Which picture to show. Changing it makes the dots travel to the next one. @default "padlock" */
  name?: PictogramName;
  /** "icon" is 16 by 16 dots, "spot" 40 by 32, "scene" 120 by 60. A change of finish swaps without travel. @default "spot" */
  finish?: PictogramFinish;
  /** Text shown by `bubble` and printed by `stamp`. @default "HI!" for the bubble, "MIRA" for the stamp */
  text?: string;
  /** Time shown by `clock`, as "H:MM" or a Date. @default "10:08" */
  time?: string | Date;
  /** Where the hound points and the eye looks, as shares of the width and height (0 to 1). The eye follows the pointer without it. */
  target?: { x: number; y: number };
  /** Colors to change; the rest keep their defaults. */
  colors?: Partial<PictogramColors>;
  /** Dot diameter in CSS px at full size. @default 5 */
  dot?: number;
  /** Space between dots in CSS px at full size. @default 1 */
  gap?: number;
  /** Pale dots around the picture, thinning toward the edges. @default true, false for icons */
  field?: boolean;
  /** When the action plays: once on view, on hover or focus, over and over, or never. @default "view" */
  play?: "view" | "hover" | "loop" | "none";
  /** Names the picture for screen readers. Without it the picture is decorative. */
  label?: string;
  /** Additional classes for the outer box. */
  className?: string;
}

const COLORS: PictogramColors = { ground: "#2c7173", ink: "#181a2b", base: "#ee6a45", light: "#fff0d2", accent: "#ffd23f", field: "#3f8183" };

/** Seconds of stillness between two runs of a looping action. */
const REST = 1.8;
const FRAME_RATE = 12;
const TRAVEL = 0.6;

function readTime(time: string | Date): { hours: number; minutes: number } {
  if (typeof time !== "string") {
    const hours = time.getHours();
    const minutes = time.getMinutes();
    return Number.isNaN(hours) ? { hours: 10, minutes: 8 } : { hours, minutes };
  }
  const match = /^\s*(\d{1,2})[:.](\d{2})/.exec(time);
  return match ? { hours: Number(match[1]) % 24, minutes: Number(match[2]) % 60 } : { hours: 10, minutes: 8 };
}

interface Settings {
  name: PictogramName;
  text: string;
  hours: number;
  minutes: number;
  target: { x: number; y: number } | undefined;
  colors: PictogramColors;
  play: NonNullable<DotPictogramProps["play"]>;
  share: number;
}

interface Controller {
  update(next: Settings): void;
}

export function DotPictogram({
  name = "padlock",
  finish = "spot",
  text,
  time = "10:08",
  target,
  colors,
  dot = 5,
  gap = 1,
  field: fieldProp,
  play = "view",
  label,
  className,
}: DotPictogramProps) {
  const field = fieldProp ?? finish !== "icon";
  const words = text ?? (name === "stamp" ? "MIRA" : "HI!");
  const { hours, minutes } = readTime(time);
  const { cols, rows } = PICTOGRAM_SIZE[finish];
  const size = dot > 0 ? dot : 5;
  const cell = size + (gap > 0 ? gap : 0);
  const share = size / cell;
  // On a narrow screen a scene keeps its dots readable and crops toward its subject.
  const smallest = finish === "scene" ? Math.min(cell, 3.5) : Math.min(cell, 1);
  const { ground, ink, base, light, accent, field: pale } = { ...COLORS, ...colors };
  const targetX = target?.x;
  const targetY = target?.y;

  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fieldRef = useRef<HTMLCanvasElement>(null);
  const settingsRef = useRef<Settings | null>(null);
  const controllerRef = useRef<Controller | null>(null);

  // Declared before the canvas effect, so that a new canvas starts from the current props.
  useEffect(() => {
    const next: Settings = {
      name,
      text: words,
      hours,
      minutes,
      target: targetX === undefined || targetY === undefined ? undefined : { x: targetX, y: targetY },
      colors: { ground, ink, base, light, accent, field: pale },
      play,
      share,
    };
    settingsRef.current = next;
    controllerRef.current?.update(next);
  }, [name, words, hours, minutes, targetX, targetY, ground, ink, base, light, accent, pale, play, share]);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    const back = fieldRef.current;
    const first = settingsRef.current;
    if (!host || !canvas || !back || !first) return;
    let s: Settings = first;
    const inks = (c: PictogramColors) => [c.ink, c.base, c.light, c.accent];
    const { cols, rows } = PICTOGRAM_SIZE[finish];
    const grid = createDotGrid(canvas, { cols, rows, cell: 1, colors: inks(s.colors), dot: s.share });
    const backdrop = createDotGrid(back, { cols, rows, cell: 1, colors: [s.colors.field], dot: s.share });
    if (field) backdrop.set(fieldSource(cols, rows));

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const length = () => pictogramDuration(s.name, finish);
    let clock = s.play === "hover" || s.play === "none" ? length() : 0;
    let drawn = "";
    let blinkStart = -1;
    let seconds = 0;
    let lookX = 0;
    let lookY = 0;
    let blinkTimer = 0;
    let loop: CanvasLoop | null = null;

    const clamp = (v: number) => Math.max(-1, Math.min(1, v));
    const blink = () => {
      const p = blinkStart < 0 ? 1 : (seconds - blinkStart) / 0.25;
      return p < 1 ? 1 - Math.abs(p * 2 - 1) : 0;
    };
    const moment = (): PictogramMoment => ({
      text: s.text,
      hours: s.hours,
      minutes: s.minutes,
      lookX: s.target ? clamp((s.target.x - 0.5) * 2) : lookX,
      lookY: s.target ? clamp((s.target.y - 0.5) * 2) : lookY,
      // In thirds, so that the picture drawn for a value is exactly the one its key stands for.
      blink: Math.round(blink() * 3) / 3,
      target: s.target ?? { x: 0.92, y: 0.29 },
    });
    /** The moment of the action on screen, stepped at 12 frames a second. */
    const at = () => (clock >= length() ? length() : Math.floor(clock * FRAME_RATE + 0.001) / FRAME_RATE);
    const key = (t: number, m: PictogramMoment) => [s.name, t, m.text, m.hours, m.minutes, m.lookX, m.lookY, m.blink, m.target.x, m.target.y].join("|");
    const paint = (t: number) => {
      const m = moment();
      const next = key(t, m);
      if (next === drawn) return;
      drawn = next;
      grid.set(pictogramSource(s.name, finish, t, m));
    };
    const running = () => s.play === "loop" || (s.play !== "none" && clock < length());

    const scheduleBlink = () => {
      window.clearTimeout(blinkTimer);
      blinkStart = -1;
      if (s.name !== "eye" || s.play === "none" || reduced.matches) return;
      blinkTimer = window.setTimeout(() => {
        // Book the next blink first: booking clears the one in progress.
        scheduleBlink();
        blinkStart = seconds;
        loop?.wake();
      }, 3400);
    };

    let box = { width: 0, height: 0, dpr: 1 };
    const layout = () => {
      const { width, height } = box;
      // The height follows the width through CSS, so the height gives the cell size.
      const size = height / rows;
      const wide = cols * size;
      const focus = s.name === "hound" ? 0.54 : 0.5;
      const x = wide > width ? Math.max(width - wide, Math.min(0, width / 2 - wide * focus)) : (width - wide) / 2;
      grid.place({ cell: size, x, y: 0 });
      backdrop.place({ cell: size, x, y: 0 });
    };

    loop = runCanvasLoop({
      host,
      canvas,
      rootMargin: "0px",
      isPaused: () => !grid.busy && !running() && blink() === 0 && !(blinkStart >= 0 && seconds - blinkStart < 0.3),
      resize: ({ width, height, dpr }) => {
        box = { width, height, dpr };
        back.width = canvas.width;
        back.height = canvas.height;
        layout();
        backdrop.draw({ dpr, force: true });
      },
      render: ({ dt, still, dpr }) => {
        seconds += dt;
        if (still || s.play === "none") {
          blinkStart = -1;
          grid.finish();
          clock = length();
          paint(clock);
        } else if (grid.busy) {
          // Text or time may have changed on the way: catch up as the dots land.
          if (!grid.step(dt)) paint(at());
        } else {
          clock += dt;
          if (s.play === "loop" && clock > length() + REST) clock = 0;
          paint(at());
        }
        grid.draw({ dpr });
      },
    });

    const refresh = () => {
      grid.refresh();
      backdrop.refresh();
      grid.draw();
      backdrop.draw({ force: true });
      loop?.redraw();
    };
    const stopTheme = observeTheme(refresh);

    controllerRef.current = {
      update(next) {
        const before = s;
        s = next;
        grid.setColors(inks(s.colors));
        backdrop.setColors([s.colors.field]);
        grid.place({ dot: s.share });
        backdrop.place({ dot: s.share });
        layout();
        const still = reduced.matches || s.play === "none";
        if (before.name !== s.name) {
          // Travel to the finished pose of the next picture; a loop plays on from there.
          clock = length();
          const m = moment();
          drawn = key(at(), m);
          const picture = pictogramSource(s.name, finish, at(), m);
          if (still) {
            grid.set(picture);
            if (reduced.matches) canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: motionDuration.slow * 1000, easing: "ease-out" });
          } else {
            grid.settle(picture, { travel: true, duration: TRAVEL, stagger: 0.08 });
          }
          scheduleBlink();
        } else if (before.play !== s.play) {
          clock = s.play === "view" || s.play === "loop" ? 0 : length();
          scheduleBlink();
        }
        backdrop.draw();
        loop?.wake();
        loop?.redraw();
      },
    };

    const trigger = host.closest<HTMLElement>("a[href], button, [data-pictogram-trigger]") ?? host;
    const replay = () => {
      if (s.play !== "hover" || reduced.matches || grid.busy || clock < length()) return;
      clock = 0;
      loop?.wake();
    };
    trigger.addEventListener("pointerenter", replay);
    trigger.addEventListener("pointerdown", replay);
    trigger.addEventListener("focusin", replay);

    const look = (event: PointerEvent) => {
      if (s.name !== "eye" || s.target || s.play === "none" || reduced.matches) return;
      const rect = host.getBoundingClientRect();
      // Quarter steps: the iris moves a whole dot or two at a time, and repaints only then.
      const x = Math.round(clamp((event.clientX - rect.left - rect.width / 2) / Math.max(1, rect.width)) * 4) / 4;
      const y = Math.round(clamp((event.clientY - rect.top - rect.height / 2) / Math.max(1, rect.height)) * 4) / 4;
      if (x === lookX && y === lookY) return;
      lookX = x;
      lookY = y;
      if (!grid.busy && !running()) {
        paint(at());
        grid.draw();
      }
    };
    window.addEventListener("pointermove", look, { passive: true });
    scheduleBlink();

    return () => {
      controllerRef.current = null;
      window.clearTimeout(blinkTimer);
      window.removeEventListener("pointermove", look);
      trigger.removeEventListener("pointerenter", replay);
      trigger.removeEventListener("pointerdown", replay);
      trigger.removeEventListener("focusin", replay);
      stopTheme();
      loop?.dispose();
    };
  }, [finish, field]);

  const detail = name === "bubble" || name === "stamp" ? words : name === "clock" ? `${hours}:${String(minutes).padStart(2, "0")}` : "";
  const spoken = label && detail && !label.includes(detail) ? `${label}: ${detail}` : label;

  return (
    <div
      className={cn("max-w-full [container-type:inline-size]", className)}
      style={{ width: cols * cell }}
      role={spoken ? "img" : undefined}
      aria-label={spoken || undefined}
      aria-hidden={spoken ? undefined : true}
      // A Date can read differently on the server, which may sit in another time zone.
      suppressHydrationWarning
    >
      <div
        ref={hostRef}
        className="relative w-full overflow-hidden rounded-lg"
        style={{ height: `clamp(${rows * smallest}px, ${Math.round((10000 * rows) / cols) / 100}cqw, ${rows * cell}px)`, backgroundColor: ground }}
      >
        <canvas ref={fieldRef} className="pointer-events-none absolute inset-0 size-full" />
        <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 size-full" />
      </div>
    </div>
  );
}
