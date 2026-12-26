/**
 * How a garden scene moves. A scene module supplies its layout and an actor; the component owns the
 * canvas, the loop, the pointer and the text, and never knows what is growing in the garden.
 */
import type { CrayonContext } from "@/lib/crayon";
import type { GardenPose } from "@/lib/garden/draw";
import type { GardenPart, GardenScene } from "@/lib/garden/types";

/** What the sign-in is doing, so the garden can react. */
export type GardenMood = "idle" | "waiting" | "success" | "error";

/** Everything an actor learns each frame, in scene pixels and seconds. */
export interface GardenInput {
  /** Seconds since the previous frame, at most 0.05. */
  dt: number;
  /** Seconds the scene has been running. */
  time: number;
  /** Where the pointer is, or `null` when it is away. */
  pointer: { x: number; y: number } | null;
  /** What the sign-in is doing. */
  mood: GardenMood;
}

/** How far the action has moved from its resting place in the page. */
export interface GardenActionOffset {
  /** Pixels to the right. */
  x: number;
  /** Pixels down. */
  y: number;
  /** Turn in radians; keep it under 0.1 so the label stays readable. */
  rotation: number;
}

/** A running scene. Created on the client, once per layout. */
export interface GardenActor {
  /** Advances the springs. Returns `false` when everything is still, so the loop can sleep. */
  step(input: GardenInput): boolean;
  /** Where a part is now. Reuse one object; this runs for every part on every frame. */
  pose(part: GardenPart): GardenPose | null;
  /** Lines that change shape, such as a cord to the button. Painted before the parts. */
  paint?(ctx: CrayonContext): void;
  /** A press began. Return `true` to receive the drag that follows. */
  press?(x: number, y: number): boolean;
  /** The held press moved. */
  drag?(x: number, y: number): void;
  /** The held press ended. */
  release?(): void;
  /** For scenes where the button hangs from the art. */
  action?(): GardenActionOffset;
  /** Pitches in hertz to ring since the last call, for the optional sound. */
  chimes?(): readonly number[];
}

/** One scene, loaded only when it is shown. */
export interface GardenModule {
  /**
   * Places the art. `action` is where the button sits, when it is known, so a tag, stem or cord can
   * reach it. Nothing may stand on `scene.copy`.
   */
  layout(width: number, height: number, seed: string | number, action?: { x: number; y: number; width: number; height: number }): GardenScene;
  /** Starts the scene. */
  act(scene: GardenScene, seed: string | number): GardenActor;
}
