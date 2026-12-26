/** Stamps a scene's parts in paint order, with an optional pose from the motion layer. */
import type { CrayonContext, CrayonPart } from "@/lib/crayon";
import type { GardenPart, GardenScene } from "@/lib/garden/types";

/** Where a part is this frame. */
export interface GardenPose {
  /** Pivot position in scene pixels. */
  x: number;
  /** Pivot position in scene pixels. */
  y: number;
  /** Turn in radians. */
  rotation: number;
  /** Size relative to the sprite; 0 hides it. */
  scale: number;
}

/**
 * Draws every part whose sprite is ready. Without `pose` the parts sit at rest, which is the still
 * picture for reduced motion. `pose` returns the part itself or a moved copy, or `null` to skip it.
 */
export function drawGarden(
  ctx: CrayonContext,
  scene: GardenScene,
  pictures: ReadonlyMap<string, CrayonPart>,
  pose?: (part: GardenPart) => GardenPose | null,
) {
  for (const part of scene.parts) {
    const at = pose ? pose(part) : part;
    if (at && at.scale > 0) pictures.get(part.sprite)?.draw(ctx, at.x, at.y, at.rotation, at.scale);
  }
}
