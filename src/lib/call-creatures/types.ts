/**
 * Types and constants for 3D parametric call-stage creatures (fish, ray, moth).
 * Pure math and typed arrays, with no DOM or React dependencies.
 */

/** Number of cross-sections along every creature's spine. */
export const CREATURE_SECTIONS = 24;

/** Shape of the swimming dot creature. */
export type CallCreatureKind = "fish" | "ray" | "moth";

/** Activity state of the call agent creature. */
export type CallAgentState = "listening" | "noting" | "speaking" | "idle" | "leaving";

/** One cross-section along the 3D spine, already transformed into world space. */
export interface SpineSection {
  /** Normalized arc parameter from snout (0) to tail base (1). */
  readonly u: number;
  /** World-space spine center coordinates. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Unit tangent along the spine (pointing toward tail). */
  readonly tx: number;
  readonly ty: number;
  readonly tz: number;
  /** Unit lateral right axis of the cross-section. */
  readonly rx: number;
  readonly ry: number;
  readonly rz: number;
  /** Unit dorsal up axis of the cross-section. */
  readonly ux: number;
  readonly uy: number;
  readonly uz: number;
  /** Lateral half-width of the cross-section. */
  readonly halfWidth: number;
  /** Vertical half-height of the cross-section. */
  readonly halfHeight: number;
}

/** Style of marking on a fin or wing. */
export type FinMarkStyle = "fin" | "tail" | "wing" | "fore" | "hind" | "thin";

/** One fin or wing surface stored as a regular (rows x cols) world-space grid. */
export interface FinSurface {
  /** Descriptive name for debugging and checks. */
  readonly name: string;
  /** Marking pattern of this fin. */
  readonly style: FinMarkStyle;
  /** Grid rows, leading to trailing edge. */
  readonly rows: number;
  /** Grid columns, root to tip. */
  readonly cols: number;
  /** Brightness relative to the body (0..1). */
  readonly density: number;
  /** Packed world-space xyz coordinates: length = rows * cols * 3. */
  readonly points: Float32Array;
}

/** An eye on the head: where it is, which way it looks, and its radius. */
export interface EyeSpot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly nx: number;
  readonly ny: number;
  readonly nz: number;
  readonly radius: number;
}

/** Input parameters for evaluating a creature's 3D pose. */
export interface CreaturePoseOptions {
  /** Seamless swim/beat phase, wrapping modulo 1. */
  phase: number;
  /** World-space yaw heading in radians (0 = swimming right, PI/2 = facing viewer, PI = swimming left). */
  heading?: number;
  /** Local pitch tilt in radians (positive = nose up). */
  pitch?: number;
  /** Local roll bank in radians (positive = tilt dorsal toward viewer when heading = 0). */
  roll?: number;
  /** Audio/activity level in [0, 1] modulating vigor and pulse. */
  level?: number;
}

/** Complete 3D geometric pose of a creature at a single instant. */
export interface CreaturePose {
  readonly kind: CallCreatureKind;
  /** Normalized phase wrapped into [0, 1). */
  readonly phase: number;
  readonly heading: number;
  readonly pitch: number;
  readonly roll: number;
  readonly level: number;
  /** Exactly `CREATURE_SECTIONS` (24) cross-sections from snout to tail base. */
  readonly sections: readonly SpineSection[];
  /** Articulated 3D fins, wings, tail, or antennae. */
  readonly fins: readonly FinSurface[];
  /** Eyes on both sides of the head. */
  readonly eyes: readonly EyeSpot[];
  /** World-space body anchor for floating UI tags (near mid-torso). */
  readonly tagAnchor: { readonly x: number; readonly y: number; readonly z: number };
}

/** Options for rasterizing a 3D creature pose into a `DotBuffer`. */
export interface CreatureRasterOptions {
  /** Horizontal center on the dot grid (in cell units). */
  cx: number;
  /** Vertical center on the dot grid (in cell units). */
  cy: number;
  /** World units to columns. */
  scale: number;
  /** Column pitch divided by row pitch. @default 1 */
  aspect?: number;
  /** Travelling pulse phase [0, 1) along body stripes (for listening state). @default 0 */
  pulsePhase?: number;
  /** Strength of listening stripe pulse [0, 1]. @default 0 */
  pulseStrength?: number;
  /** Overall opacity / dot-size multiplier [0, 1] (for leaving fade). @default 1 */
  opacity?: number;
  /** Perspective camera distance in world units. @default 4.8 */
  cameraDistance?: number;
  /** Camera elevation angle in radians (looks gently down onto the creature at all headings). */
  cameraElevation?: number;
  /** Clear the buffer before drawing. @default true */
  clear?: boolean;
}

/** Summary statistics from a raster pass (for checks and tag projection). */
export interface CreatureRasterStats {
  /** Number of non-empty dots written. */
  readonly drawn: number;
  /** Bounding box of drawn dots in cell units. */
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  /** Projected tag anchor position in cell units. */
  readonly tagX: number;
  readonly tagY: number;
}

/** Measured video tile rectangle in stage CSS pixels. */
export interface TileBox {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly radius: number;
  readonly speaking?: boolean;
}

/** A resting place in open water, in stage CSS pixels. */
export interface GapAnchor {
  readonly x: number;
  readonly y: number;
  /** Heading that looks back toward the middle of the stage. */
  readonly heading: number;
  /** 1 when it is clear enough to swim in front of tiles, -1 otherwise. */
  readonly depth: number;
  /** How much of the creature would cover tiles there: 0 is open water. */
  readonly score: number;
}

/** Half the size of the creature on screen, in CSS pixels. */
export interface BodySize {
  readonly halfWidth: number;
  readonly halfHeight: number;
}

/** Whether one tile is drawn over the creature, eased so a change never pops. */
export interface TileLayer {
  under: boolean;
  /** 0 the creature is over the tile, 1 the tile is cut out of the creature. */
  amount: number;
}

/** One note dot on its way from the creature to the notes strip. */
export interface NoteDrop {
  readonly fromX: number;
  readonly fromY: number;
  readonly toX: number;
  readonly toY: number;
  age: number;
  readonly life: number;
}

/** Mutable navigation state stepped by the frame loop (no React state). */
export interface CreatureNavigator {
  x: number;
  y: number;
  /** 1 in front of the tiles, -1 behind them. */
  z: number;
  vx: number;
  vy: number;
  heading: number;
  /** Which way it last swam: 0 right, PI left. */
  side: number;
  pitch: number;
  roll: number;
  phase: number;
  clock: number;
  pulsePhase: number;
  tagOpacity: number;
  /** Size relative to the stage's base size. */
  size: number;
  orbitAngle: number;
  idleTimer: number;
  idleIndex: number;
  noteTimer: number;
  /** Note dots that have reached the notes strip. */
  landed: number;
  drops: NoteDrop[];
}
