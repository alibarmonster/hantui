/**
 * The twelve working animals of the dot critter loaders: their drawings, the order of their
 * frames and a painter that puts one frame on the stage. Pure, no DOM.
 */

import { armadillo, gator, hamster, ram, snail } from "@/lib/critters/land";
import { owl, salamander } from "@/lib/critters/more";
import { CRITTER_COLS, Stage, type CritterArt, type Pose } from "@/lib/critters/stage";
import { hippo, pelican, puffer, seal, whale } from "@/lib/critters/water";

export { CRITTER_COLORS, CRITTER_COLS, CRITTER_ROWS } from "@/lib/critters/stage";
export type { CritterArt, Gaze, Pose } from "@/lib/critters/stage";

export const CRITTERS = { owl, gator, ram, armadillo, hippo, salamander, puffer, whale, pelican, hamster, snail, seal } satisfies Record<string, CritterArt>;

export type CritterName = keyof typeof CRITTERS;

/** Color numbers of one frame. `progress` (0 to 1) moves the animal along its line. */
export function critterFrame(name: CritterName, pose: Pose, progress?: number): Uint8Array {
  const art = CRITTERS[name];
  const stage = new Stage();
  if (progress !== undefined) stage.shift = Math.round((Math.min(1, Math.max(0, progress || 0)) - 0.5) * 2 * art.reach);
  art.draw(stage, pose);
  return stage.data;
}
