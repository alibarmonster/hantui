/**
 * The data of a garden scene. A scene is finished crayon pictures (sprites) placed as parts, and
 * parts gathered into groups that each have a pivot, so motion only has to move pictures.
 */
import type { CrayonSpec } from "@/lib/crayon";

/** One crayon drawing inside a sprite, placed relative to the sprite's pivot. */
export interface GardenPiece {
  /** What `crayon.ts` draws. */
  spec: CrayonSpec;
  /** Offset of the piece's pivot from the sprite's pivot, in CSS pixels. */
  x: number;
  /** Offset of the piece's pivot from the sprite's pivot, in CSS pixels. */
  y: number;
  /** Turn around the piece's pivot, in radians. */
  rotation: number;
}

/** A picture rendered once. Several parts may share one. */
export interface GardenSprite {
  /** Stable id. */
  id: string;
  /** Painted in order. */
  pieces: readonly GardenPiece[];
}

/** Paint order, back to front. */
export type GardenLayer = "back" | "ground" | "stem" | "leaf" | "bloom" | "front" | "rain";

/** Things that move together around one point. */
export interface GardenGroup {
  /** Stable id. */
  id: string;
  /** What it is, so a scene can animate each kind its own way. */
  kind: "plant" | "bloom" | "drop" | "splash" | "ground";
  /** Group it rides on, for example a bloom on its plant. */
  parent?: string;
  /** Point the group sways, opens, grows or falls from, in scene pixels. */
  pivot: { x: number; y: number };
  /** Place in the growing order; the first plant to appear is 0. */
  order: number;
}

/** A placed sprite, at rest. */
export interface GardenPart {
  /** Stable id. */
  id: string;
  /** Key in {@link GardenScene.sprites}. */
  sprite: string;
  /** Key in {@link GardenScene.groups}. */
  group: string;
  /** Paint order. */
  layer: GardenLayer;
  /** Where the sprite's pivot sits, in scene pixels. */
  x: number;
  /** Where the sprite's pivot sits, in scene pixels. */
  y: number;
  /** Turn around the pivot, in radians. */
  rotation: number;
  /** Size relative to the sprite. */
  scale: number;
}

/** A rectangle in scene pixels. */
export interface GardenRect {
  /** Left edge. */
  x: number;
  /** Top edge. */
  y: number;
  /** Width. */
  width: number;
  /** Height. */
  height: number;
}

/** A whole picture at one size. */
export interface GardenScene {
  /** Scene name. */
  id: string;
  /** Width the scene was laid out for. */
  width: number;
  /** Height the scene was laid out for. */
  height: number;
  /** The flat color behind everything, painted by the page, not the canvas. */
  background: string;
  /** Kept free of standing art for the headline and button. */
  copy: GardenRect;
  /** Pictures to render. */
  sprites: Record<string, GardenSprite>;
  /** Groups by id. */
  groups: Record<string, GardenGroup>;
  /** Placed sprites, already in paint order. */
  parts: GardenPart[];
}
