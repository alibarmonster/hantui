/**
 * Turns a picture name, a finish and a moment into a dot grid source. The drawings live next
 * to this file: `objects` and `hound` are sampled shapes, `icons` are typed by hand.
 */

import { createDotBuffer, dotText, functionSource, spriteSource, type DotSource } from "@/lib/dot-grid";
import { ACCENT, Art } from "@/lib/dot-pictograms/art";
import { drawHound, HOUND_DURATION } from "@/lib/dot-pictograms/hound";
import { ICONS } from "@/lib/dot-pictograms/icons";
import { OBJECTS, type PictureEnv } from "@/lib/dot-pictograms/objects";
import { bayerThreshold } from "@/lib/glyph/bayer";

export type PictogramName = keyof typeof ICONS;

/** 16 by 16, 40 by 32 or 120 by 60 dots. */
export type PictogramFinish = "icon" | "spot" | "scene";

export const PICTOGRAM_NAMES: readonly PictogramName[] = ["plug", "eye", "bubble", "padlock", "safe", "stamp", "clock", "question", "flag", "stack", "switchboard", "hound"];

export const PICTOGRAM_SIZE: Readonly<Record<PictogramFinish, { cols: number; rows: number }>> = {
  icon: { cols: 16, rows: 16 },
  spot: { cols: 40, rows: 32 },
  scene: { cols: 120, rows: 60 },
};

export interface PictogramMoment extends PictureEnv {
  /** Where the hound points, as shares of the picture's width and height. */
  target: { x: number; y: number };
}

const ICON_RATE = 6;

/** Seconds the picture's action takes at this finish. */
export function pictogramDuration(name: PictogramName, finish: PictogramFinish): number {
  if (finish === "icon") return ICONS[name].play.length / ICON_RATE;
  return name === "hound" ? HOUND_DURATION : OBJECTS[name].duration;
}

function drawIcon(name: PictogramName, t: number, moment: PictogramMoment): DotSource {
  const { frames, play } = ICONS[name];
  const step = Math.min(play.length - 1, Math.max(0, Math.floor(t * ICON_RATE + 0.001)));
  let frame: number = play[step];
  if (name === "eye" && moment.blink > 0.5) frame = 1;
  // A short word fits inside the little bubble; anything longer stays as typing dots.
  const word = name === "bubble" ? moment.text.trim() : "";
  const letters = dotText(word, { color: ACCENT });
  const fits = word !== "" && letters.cols <= 14;
  const sprite = spriteSource(frames);
  return {
    cols: sprite.cols,
    rows: sprite.rows,
    read(out) {
      sprite.read(out, fits ? 0 : frame);
      if (!fits) return;
      const part = createDotBuffer(letters.cols, letters.rows);
      letters.read(part);
      const left = Math.floor((16 - part.cols) / 2);
      for (let y = 0; y < part.rows; y++) {
        for (let x = 0; x < part.cols; x++) if (part.color[y * part.cols + x]) out.color[(y + 4) * 16 + left + x] = ACCENT;
      }
    },
  };
}

/** The picture at `t` seconds into its action, as a source the size of the finish. */
export function pictogramSource(name: PictogramName, finish: PictogramFinish, t: number, moment: PictogramMoment): DotSource {
  if (finish === "icon") return drawIcon(name, t, moment);
  const { cols, rows } = PICTOGRAM_SIZE[finish];
  const scene = finish === "scene";
  let art: Art;
  if (name === "hound") {
    art = scene ? new Art(cols, rows) : new Art(cols, rows, 0.4, -5, 5);
    const aim = { targetX: (moment.target.x * cols - art.left) / art.scale, targetY: (moment.target.y * rows - art.top) / art.scale };
    drawHound(art, t, aim);
  } else {
    // The 40 by 32 drawing, printed 1.875 times as large in the middle of a scene.
    art = scene ? new Art(cols, rows, 1.875, 22.5, 0) : new Art(cols, rows);
    OBJECTS[name].draw(art, t, moment);
  }
  const { color } = art.buffer;
  return { cols, rows, read: (out) => out.color.set(color) };
}

/** The pale dots behind a picture: dense in the middle, thinning out toward the edges. */
export function fieldSource(cols: number, rows: number): DotSource {
  return functionSource(cols, rows, (x, y) => {
    const d = Math.hypot((x + 0.5) / cols - 0.5, (y + 0.5) / rows - 0.5) * 2;
    return bayerThreshold(x, y, 8) < (1.12 - d) * 2.4 ? 1 : 0;
  });
}
