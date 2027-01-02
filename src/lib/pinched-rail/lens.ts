/**
 * The numbers behind Pinched Cover Rail: where the covers sit on their flat plane, and how the
 * lens at both edges bends that plane. The shader is built from these constants, and the DOM
 * layer (labels, hit area, the no-WebGL cards) places itself with the same functions.
 * Lengths are CSS px; positions are in items. Framework-free and safe on the server.
 */

export const RAIL = {
  /** Card width as a share of the rail's width. */
  cardShare: 0.506,
  /** Widest card, in px, on large screens. */
  cardMax: 440,
  /** Card height over card width. */
  aspect: 9 / 16,
  /** Distance between two cover centers, in card widths. */
  pitch: 1.05,
  /** Size of the covers beside the middle one. */
  side: 0.82,
  /** How much the middle cover grows once it has landed. */
  grow: 0.12,
  /** Corner radius in card widths. */
  radius: 0.062,
  /** How much the lens stretches the picture sideways at the very edge; below 1 so it never folds. */
  pull: 0.45,
  /** Red opens this much wider than green, and blue this much narrower, at split 1. */
  channelFlare: 0.18,
  /** Sideways color separation, as a share of the pull, at split 1. */
  channelShift: 0.35,
  /** Softness of the outline at the very edge, in card widths. */
  blur: 0.048,
  /** Extra zone width at full speed, as a share of the rail. */
  zoneBoost: 0.12,
  /** Speed, in items per second, at which the zone is widest. */
  fullSpeed: 6,
} as const;

/** Card width for a rail of the given width. */
export const cardWidth = (railWidth: number) => Math.min(railWidth * RAIL.cardShare, RAIL.cardMax);

/** The same as a CSS length, for an ancestor with `container-type: inline-size`. */
export const CARD_CSS = `min(${Math.round(RAIL.cardShare * 10000) / 100}cqw, ${RAIL.cardMax}px)`;

/** Signed distance from the middle, in items, taking the short way round a looping rail. */
export function offsetFrom(index: number, position: number, count: number, loop: boolean): number {
  const raw = index - position;
  if (!loop || count <= 0) return raw;
  return ((((raw + count / 2) % count) + count) % count) - count / 2;
}

/** Scale of a cover `offset` items from the middle; `land` (0 to 1) is the grow after arrival. */
export function coverScale(offset: number, land: number): number {
  const away = Math.min(Math.abs(offset), 1);
  return (1 + (RAIL.side - 1) * away) * (1 + RAIL.grow * land * (1 - away));
}

/** 0 in the flat middle, 1 at the very edge. `x` is measured from the middle of the rail. */
export function edgeness(x: number, railWidth: number, zone: number): number {
  const reach = Math.max(1, zone * railWidth);
  return Math.min(1, Math.max(0, (Math.abs(x) - (railWidth / 2 - reach)) / reach));
}

/** Height of the stage over the card width, tall enough for the widest flare. */
export function stageRatio(flare: number, split: number): number {
  // A cover passing at mid size, opened by the widest channel, plus its soft outline.
  const opened = ((1 + RAIL.side) / 2) * Math.max(1, flare) * (1 + RAIL.channelFlare * split) + 0.18;
  return Math.round(RAIL.aspect * Math.max(1.3, opened) * 1000) / 1000;
}
