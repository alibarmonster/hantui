/**
 * 3D parametric call-stage creatures (`fish`, `ray`, `moth`):
 * 24-section articulated spine kinematics, perspective dot-grid halftone rasterization,
 * and gap-aware video-call stage navigation.
 */

export { CREATURE_SECTIONS } from "@/lib/call-creatures/types";
export type {
  BodySize,
  CallAgentState,
  CallCreatureKind,
  CreatureNavigator,
  CreaturePose,
  CreaturePoseOptions,
  CreatureRasterOptions,
  CreatureRasterStats,
  EyeSpot,
  FinMarkStyle,
  FinSurface,
  GapAnchor,
  NoteDrop,
  SpineSection,
  TileBox,
  TileLayer,
} from "@/lib/call-creatures/types";
export { creaturePose } from "@/lib/call-creatures/anatomy";
export { rasterizeCreature, STRIP_SIZE } from "@/lib/call-creatures/raster";
export { paintStrips, type StripContext, type StripPaintOptions } from "@/lib/call-creatures/paint";
export {
  anchorNear,
  computeGapAnchors,
  createNavigator,
  dropPoint,
  faceRect,
  isInsideAnyFace,
  layerTiles,
  stepNavigator,
  type LayerInput,
  type StepNavigatorInput,
} from "@/lib/call-creatures/paths";
