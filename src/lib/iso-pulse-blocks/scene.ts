/**
 * Pure geometry, palette, and choreography helpers for `IsoPulseBlocks` (#319).
 * Builds `steps` and `hub` scene data on top of `@/lib/iso-solid` with zero React or DOM state.
 */

import {
  ISO_PITCH,
  createCamera,
  fmt,
  isoCirclePath,
  project,
  solidBox,
  sortSolids,
  tones,
  type IsoCamera,
  type SolidColor,
  type SolidFace,
  type Vec2,
  type Vec3,
} from "@/lib/iso-solid";
import { createRandom } from "@/lib/random";

/** Visual scene rendered by `IsoPulseBlocks`. */
export type IsoPulseScene = "steps" | "hub";

/** Role of a single grid block in the `steps` scene. */
export type IsoPulseBlockTone = "floor" | "muted" | "accent";

/** One isometric block placed on the integer floor grid in the `steps` scene. */
export interface IsoPulseBlock {
  /** Stable unique identifier for this block. */
  readonly id: string;
  /** Integer grid column coordinate (`+x` runs down-right). */
  readonly x: number;
  /** Integer grid row coordinate (`+y` runs up-right). */
  readonly y: number;
  /** Short label displayed on top of the block on hover and listed for assistive tech. */
  readonly label?: string;
  /** Surface tone: flat `"floor"` tile, raised `"muted"` step, or tall `"accent"` block. @default "floor" */
  readonly tone?: IsoPulseBlockTone;
}

/** Built-in minimalist line icon names for floor tiles in the `hub` scene. */
export type IsoPulseIconName = "calendar" | "mail" | "chat" | "docs" | "tasks" | "notes";

/** Optional color overrides for `IsoPulseBlocks`. */
export interface IsoPulseColors {
  /** Stage background fill. Defaults to theme surface (`steps`) or deep cobalt (`hub`). */
  readonly background?: string;
  /** Flat floor tile color in `steps`. */
  readonly floor?: string;
  /** Hairline edge color (`steps`) or floor grid line color (`hub`). */
  readonly grid?: string;
  /** Raised neutral step block color in `steps`. */
  readonly muted?: string;
  /** Tall accent block color in `steps`, or stage/cube tint in `hub`. */
  readonly accent?: string;
  /** Six-dot loader, wire cube lines, corner knobs, icons, and light pulse color. */
  readonly signal?: string;
}

/** Minimal source shape required for hub floor layout and route calculation. */
export interface HubRouteSourceLike {
  /** Stable unique identifier for this source. */
  readonly id: string;
  /** Whether this source is connected (`false` renders a dashed floor line). @default true */
  readonly connected?: boolean;
}

/** Resolved CSS/hex color set for the `steps` scene. */
export interface ResolvedStepsPalette {
  readonly background: string;
  readonly floor: SolidColor;
  readonly floorEdge: string;
  readonly muted: SolidColor;
  readonly accent: SolidColor;
  readonly signal: string;
  readonly labelText: string;
}

/** Resolved CSS/hex color set for the `hub` scene. */
export interface ResolvedHubPalette {
  readonly background: string;
  readonly grid: string;
  readonly signal: string;
}

/** Prepared block entry in deterministic back-to-front draw order. */
export interface PreparedBlock {
  readonly block: IsoPulseBlock;
  readonly wx: number;
  readonly wy: number;
  readonly tone: IsoPulseBlockTone;
  readonly heroIndex: number;
  readonly distToAccent: number;
  readonly inMobileCore: boolean;
  readonly initialHeight: number;
}

/** Prepared geometry for the `steps` scene. */
export interface PreparedStepsScene {
  readonly cam: IsoCamera;
  readonly items: readonly PreparedBlock[];
  readonly heroOrder: readonly number[];
  readonly accentIndex: number;
  readonly mobileViewBox: string;
}

/** Prepared floor-to-corner signal route for one source in the `hub` scene. */
export interface PreparedHubRoute<TSource extends HubRouteSourceLike> {
  readonly source: TSource;
  readonly tileCenter: Vec3;
  readonly knobIdx: number;
  readonly d: string;
  readonly pts2: readonly Vec2[];
  readonly totalLen: number;
  readonly connected: boolean;
}

/** Prepared geometry for the `hub` scene. */
export interface PreparedHubScene<TSource extends HubRouteSourceLike> {
  readonly cam: IsoCamera;
  readonly gridLines: readonly { readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number }[];
  readonly cubeFaces: readonly SolidFace[];
  readonly frontEdges: readonly string[];
  readonly knobs: readonly { readonly x: number; readonly y: number; readonly isUpper: boolean }[];
  readonly sixDots: readonly string[];
  readonly routes: readonly PreparedHubRoute<TSource>[];
  readonly mobileViewBox: string;
}

export const MAX_BLOCKS = 40;
export const VB_W = 640;
export const VB_H = 420;
export const STEP_MS = 900;

export const STEPS_PITCH = 68;
export const STEPS_TILE = 62;
export const STEPS_SCALE = 1.48;
export const STEPS_Z_TO_Y = Math.cos(ISO_PITCH) * STEPS_SCALE;

export const H_FLOOR = 9;
export const H_MUTED_LOW = 18;
export const H_MUTED_HIGH = 56;
export const H_ACCENT_WAIT = 16;
export const H_ACCENT_LOW = 44;
export const H_ACCENT_HIGH = 80;
export const H_ACCENT_APPROVED = 90;
export const HOVER_LIFT_WORLD = 10 / STEPS_Z_TO_Y;

export const HUB_SCALE = 1.18;
export const HUB_CUBE_SIZE = 108;
export const HUB_KNOB_BASE_R = 3.8;
export const HUB_KNOB_PEAK_R = 7.2;

export const DEFAULT_ACCENT_HEX = "#1a4ce0";
export const DEFAULT_HUB_BG = "#1644cf";
export const DEFAULT_SIGNAL = "#ffffff";

/** Default 6x6 floor grid (36 tiles) with two raised neutral steps leading to one tall accent block. */
export const DEFAULT_STEPS_BLOCKS: readonly IsoPulseBlock[] = (() => {
  const list: IsoPulseBlock[] = [];
  for (let x = 0; x < 6; x++) {
    for (let y = 0; y < 6; y++) {
      if (x === 2 && y === 2) {
        list.push({ id: "draft", x, y, label: "Draft", tone: "muted" });
      } else if (x === 2 && y === 3) {
        list.push({ id: "review", x, y, label: "Review", tone: "muted" });
      } else if (x === 2 && y === 4) {
        list.push({ id: "approve", x, y, label: "Approve", tone: "accent" });
      } else {
        list.push({ id: `tile-${x}-${y}`, x, y, tone: "floor" });
      }
    }
  }
  return list;
})();

const HUB_SLOTS: readonly {
  readonly gx: number;
  readonly gy: number;
  readonly knobIdx: number;
  readonly buildRoute: (s: number) => readonly Vec3[];
}[] = [
  {
    gx: 0,
    gy: -1,
    knobIdx: 0,
    buildRoute: (s) => {
      const h = s / 2;
      return [
        [0, -s * 0.84, 0],
        [0, -h, 0],
        [-h, -h, 0],
        [-h, -h, s],
      ];
    },
  },
  {
    gx: 1,
    gy: 0,
    knobIdx: 1,
    buildRoute: (s) => {
      const h = s / 2;
      return [
        [s * 0.84, 0, 0],
        [h, 0, 0],
        [h, -h, 0],
        [h, -h, s],
      ];
    },
  },
  {
    gx: -1,
    gy: -1,
    knobIdx: 0,
    buildRoute: (s) => {
      const h = s / 2;
      return [
        [-s * 0.76, -s, 0],
        [-h, -s, 0],
        [-h, -h, 0],
        [-h, -h, s],
      ];
    },
  },
  {
    gx: 1,
    gy: 1,
    knobIdx: 2,
    buildRoute: (s) => {
      const h = s / 2;
      return [
        [s, s * 0.76, 0],
        [s, h, 0],
        [h, h, 0],
        [h, h, s],
      ];
    },
  },
  {
    gx: 1,
    gy: -1,
    knobIdx: 1,
    buildRoute: (s) => {
      const h = s / 2;
      return [
        [s * 0.84, -s * 0.84, 0],
        [h, -s * 0.84, 0],
        [h, -h, 0],
        [h, -h, s],
      ];
    },
  },
  {
    gx: 0,
    gy: -2,
    knobIdx: 0,
    buildRoute: (s) => {
      const h = s / 2;
      return [
        [0, -s * 1.84, 0],
        [-h, -s * 1.84, 0],
        [-h, -h, 0],
        [-h, -h, s],
      ];
    },
  },
];

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/** Resolves theme-aware or overridden colors for the `steps` scene. */
export function resolveStepsPalette(colors?: IsoPulseColors): ResolvedStepsPalette {
  const accentHex = colors?.accent ?? DEFAULT_ACCENT_HEX;
  const accentTones = tones(accentHex, { contrast: 1.05 });

  const floor: SolidColor = colors?.floor
    ? tones(colors.floor, { contrast: 0.62 })
    : {
        top: "color-mix(in oklab, var(--card, #fafaf9) 93%, white)",
        left: "color-mix(in oklch, var(--card, #fafaf9) 94%, black)",
        right: "color-mix(in oklch, var(--card, #fafaf9) 89%, black)",
      };

  const muted: SolidColor = colors?.muted
    ? tones(colors.muted, { contrast: 0.72 })
    : {
        top: "color-mix(in oklab, color-mix(in oklab, var(--muted-foreground, #6b635d) 22%, var(--background, #fafaf9)) 82%, white)",
        left: "color-mix(in oklab, color-mix(in oklab, var(--muted-foreground, #6b635d) 22%, var(--background, #fafaf9)) 97%, white)",
        right: "color-mix(in oklab, color-mix(in oklab, var(--muted-foreground, #6b635d) 22%, var(--background, #fafaf9)) 90%, black)",
      };

  const floorEdge =
    colors?.grid ??
    (colors?.floor
      ? tones(colors.floor, { contrast: 1.12 }).right
      : "color-mix(in oklch, var(--border, #d6d3d1) 66%, var(--card, #fafaf9))");

  return {
    background: colors?.background ?? "var(--surface, #f5f5f4)",
    floor,
    floorEdge,
    muted,
    accent: accentTones,
    signal: colors?.signal ?? DEFAULT_SIGNAL,
    labelText: "var(--foreground, #1c1917)",
  };
}

/** Resolves colors for the `hub` scene. */
export function resolveHubPalette(colors?: IsoPulseColors): ResolvedHubPalette {
  const signal = colors?.signal ?? DEFAULT_SIGNAL;
  return {
    background: colors?.background ?? colors?.accent ?? DEFAULT_HUB_BG,
    grid: colors?.grid ?? signal,
    signal,
  };
}

/** Computes target block heights for the current beat, active/progress state, approval gate, and hover. */
export function computeStepTargetHeights(
  scene: PreparedStepsScene,
  opts: {
    readonly beat: number;
    readonly active?: string | number;
    readonly progress?: number;
    readonly approve: boolean;
    readonly approved: boolean;
    readonly waveElapsedSec: number;
    readonly hoveredId: string | null;
    readonly seed: number;
  },
): number[] {
  const { items, heroOrder, accentIndex } = scene;
  const targets = items.map((item): number => {
    if (item.tone === "floor") return H_FLOOR;
    if (item.tone === "accent") return opts.approve && !opts.approved ? H_ACCENT_WAIT : H_ACCENT_HIGH;
    return H_MUTED_HIGH;
  });

  const mutedIndices = heroOrder.filter((idx) => items[idx].tone === "muted");
  const hasActive = opts.active !== undefined;
  const hasProgress = opts.progress !== undefined && Number.isFinite(opts.progress);

  if (hasActive) {
    let matchedIdx = -1;
    if (typeof opts.active === "string") {
      matchedIdx = items.findIndex((it) => it.block.id === opts.active);
    } else if (typeof opts.active === "number" && Number.isFinite(opts.active)) {
      const clamped = clamp(Math.round(opts.active), 0, Math.max(0, heroOrder.length - 1));
      matchedIdx = heroOrder[clamped] ?? -1;
    }
    for (let i = 0; i < heroOrder.length; i++) {
      const idx = heroOrder[i];
      const it = items[idx];
      if (idx === matchedIdx) {
        targets[idx] = it.tone === "accent" ? H_ACCENT_APPROVED : H_MUTED_HIGH + 12;
      } else if (it.tone === "accent") {
        targets[idx] = opts.approve && !opts.approved ? H_ACCENT_WAIT : H_ACCENT_LOW;
      } else {
        const activeOrderPos = heroOrder.indexOf(matchedIdx);
        targets[idx] = activeOrderPos >= 0 && i < activeOrderPos ? H_MUTED_LOW + 12 : H_MUTED_LOW;
      }
    }
  } else if (hasProgress) {
    const p = clamp(opts.progress!, 0, 1);
    const total = Math.max(1, heroOrder.length);
    for (let i = 0; i < heroOrder.length; i++) {
      const idx = heroOrder[i];
      const it = items[idx];
      const segStart = i / total;
      const segEnd = (i + 1) / total;
      const local = clamp((p - segStart) / Math.max(0.001, segEnd - segStart), 0, 1);
      if (it.tone === "accent") {
        const hi = opts.approve && !opts.approved ? H_ACCENT_WAIT : H_ACCENT_HIGH;
        targets[idx] = H_ACCENT_WAIT + (hi - H_ACCENT_WAIT) * local;
      } else {
        targets[idx] = H_MUTED_LOW + (H_MUTED_HIGH - H_MUTED_LOW) * local;
      }
    }
  } else {
    const phase = ((opts.beat % 4) + 4) % 4;
    const rng = createRandom(opts.seed + Math.floor(opts.beat / 4) * 17);
    const activeMutedPick = mutedIndices.length > 2 ? rng.int(0, mutedIndices.length - 1) : -1;

    if (phase === 0) {
      for (const idx of mutedIndices) targets[idx] = H_MUTED_HIGH;
      if (accentIndex >= 0) targets[accentIndex] = opts.approve && !opts.approved ? H_ACCENT_WAIT : H_ACCENT_HIGH;
    } else if (phase === 1) {
      for (const idx of mutedIndices) targets[idx] = H_MUTED_LOW;
      if (accentIndex >= 0) targets[accentIndex] = opts.approve && !opts.approved ? H_ACCENT_WAIT : H_ACCENT_HIGH;
    } else if (phase === 2) {
      for (let m = 0; m < mutedIndices.length; m++) {
        const idx = mutedIndices[m];
        targets[idx] = activeMutedPick === m ? H_MUTED_HIGH + 8 : H_MUTED_HIGH;
      }
      if (accentIndex >= 0) targets[accentIndex] = opts.approve && !opts.approved ? H_ACCENT_WAIT : H_ACCENT_LOW;
    } else {
      for (let m = 0; m < mutedIndices.length; m++) {
        const idx = mutedIndices[m];
        targets[idx] = m === 0 ? H_MUTED_LOW + 4 : H_MUTED_LOW + 12;
      }
      if (accentIndex >= 0) targets[accentIndex] = opts.approve && !opts.approved ? H_ACCENT_WAIT : H_ACCENT_HIGH + 4;
    }
  }

  if (opts.approve) {
    if (!opts.approved) {
      if (accentIndex >= 0) targets[accentIndex] = H_ACCENT_WAIT;
    } else {
      if (accentIndex >= 0) targets[accentIndex] = H_ACCENT_APPROVED;
      if (opts.waveElapsedSec >= 0 && opts.waveElapsedSec < 2.4) {
        for (const idx of mutedIndices) {
          const dist = items[idx].distToAccent;
          const waveStart = dist * 0.09;
          if (opts.waveElapsedSec >= waveStart) {
            const settle = clamp((opts.waveElapsedSec - waveStart) / 1.4, 0, 1);
            targets[idx] = H_MUTED_LOW + 8 * settle;
          }
        }
      }
    }
  }

  if (opts.hoveredId) {
    const hIdx = items.findIndex((it) => it.block.id === opts.hoveredId);
    if (hIdx >= 0) targets[hIdx] += HOVER_LIFT_WORLD;
  }

  return targets;
}

/** Prepares camera, back-to-front draw order, mobile 9-tile core, and framing for the `steps` scene. */
export function buildStepsScene(rawBlocks: readonly IsoPulseBlock[]): PreparedStepsScene {
  const limited = rawBlocks.slice(0, MAX_BLOCKS);
  if (limited.length === 0) {
    return {
      cam: createCamera({ scale: STEPS_SCALE, origin: [VB_W * 0.5, VB_H * 0.62] }),
      items: [],
      heroOrder: [],
      accentIndex: -1,
      mobileViewBox: `0 0 ${VB_W} ${VB_H}`,
    };
  }

  const heroes = limited.filter((b) => (b.tone ?? "floor") !== "floor");
  const accentBlock = limited.find((b) => b.tone === "accent") ?? heroes[heroes.length - 1] ?? limited[0];

  const anchorList = heroes.length > 0 ? heroes : limited;
  let cx = 0;
  let cy = 0;
  for (const b of anchorList) {
    cx += b.x;
    cy += b.y;
  }
  cx /= anchorList.length;
  cy /= anchorList.length;

  const cam = createCamera({ scale: STEPS_SCALE, origin: [VB_W * 0.54, VB_H * 0.65] });
  const ordered = [...limited].sort((a, b) => a.x - a.y - (b.x - b.y) || a.x - b.x || b.y - a.y);

  const byDist = ordered
    .map((b, i) => ({
      i,
      d: Math.hypot(b.x - accentBlock.x, b.y - accentBlock.y) + (b.tone === "accent" ? -10 : b.tone === "muted" ? -5 : 0),
    }))
    .sort((a, b) => a.d - b.d);
  const mobileSet = new Set(byDist.slice(0, 9).map((e) => e.i));

  let heroCounter = 0;
  const items: PreparedBlock[] = ordered.map((block, i) => {
    const tone = block.tone ?? "floor";
    const wx = (block.x - cx) * STEPS_PITCH;
    const wy = (block.y - cy) * STEPS_PITCH;
    const heroIndex = tone === "floor" ? -1 : heroCounter++;
    const distToAccent = Math.hypot(block.x - accentBlock.x, block.y - accentBlock.y);
    return {
      block,
      wx,
      wy,
      tone,
      heroIndex,
      distToAccent,
      inMobileCore: mobileSet.has(i),
      initialHeight: tone === "floor" ? H_FLOOR : tone === "accent" ? H_ACCENT_HIGH : H_MUTED_HIGH,
    };
  });

  const heroOrder = items
    .map((it, idx) => ({ it, idx }))
    .filter((e) => e.it.tone !== "floor")
    .sort((a, b) => {
      if (a.it.tone === "accent" && b.it.tone !== "accent") return 1;
      if (b.it.tone === "accent" && a.it.tone !== "accent") return -1;
      return b.it.distToAccent - a.it.distToAccent;
    })
    .map((e) => e.idx);

  const accentIndex = items.findIndex((it) => it.tone === "accent");

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const it of items) {
    if (!it.inMobileCore) continue;
    const pBase = project(cam, [it.wx, it.wy, 0]);
    const pTop = project(cam, [it.wx, it.wy, it.tone === "accent" ? H_ACCENT_APPROVED + 14 : it.initialHeight + 14]);
    minX = Math.min(minX, pBase.x - 56);
    maxX = Math.max(maxX, pBase.x + 56);
    minY = Math.min(minY, pTop.y - 42);
    maxY = Math.max(maxY, pBase.y + 44);
  }
  const mobileViewBox =
    Number.isFinite(minX) && maxX > minX
      ? `${fmt(minX)} ${fmt(minY)} ${fmt(maxX - minX)} ${fmt(maxY - minY)}`
      : `0 0 ${VB_W} ${VB_H}`;

  return { cam, items, heroOrder, accentIndex, mobileViewBox };
}

/**
 * Builds the 3 visible SVG faces (`left`, `right`, `top`) for one block.
 * Floor tiles recess below `z = 0` (`[-H_FLOOR, 0]`) so their top sits flush at `z = 0`.
 */
export function blockFacePaths(
  cam: IsoCamera,
  wx: number,
  wy: number,
  height: number,
  isFloor: boolean,
  color: SolidColor,
  edgeColor?: string,
  edgeWidth?: number,
) {
  const baseZ = isFloor ? -H_FLOOR : 0;
  const faces = solidBox(cam, {
    base: [wx, wy, baseZ],
    size: [STEPS_TILE, STEPS_TILE, Math.max(2, height)],
    color,
    edge: edgeColor ? { color: edgeColor, width: edgeWidth ?? 0.65 } : undefined,
  });
  return {
    left: faces.find((f) => f.shade === "left"),
    right: faces.find((f) => f.shade === "right"),
    top: faces.find((f) => f.shade === "top"),
  };
}

/** Projects the 6 circular loader dots onto a block's top face (`+z`) or the hub's left face (`-y`). */
export function buildSixDots(
  cam: IsoCamera,
  center: Vec3,
  ringRadius: number,
  dotRadius: number,
  face: "top" | "left",
): readonly string[] {
  const paths: string[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
    const dc: Vec3 =
      face === "top"
        ? [center[0] + Math.cos(a) * ringRadius, center[1] + Math.sin(a) * ringRadius, center[2]]
        : [center[0] + Math.cos(a) * ringRadius, center[1], center[2] + Math.sin(a) * ringRadius];
    paths.push(isoCirclePath(cam, dc, dotRadius, face));
  }
  return paths;
}

/** Opacity for dot `i` (0..5) given the active loader step (1 to 2 consecutive dots dim). */
export function dotOpacity(i: number, step: number): number {
  const dimA = ((step % 6) + 6) % 6;
  const dimB = (dimA + 5) % 6;
  if (i === dimA) return 0.28;
  if (i === dimB) return 0.62;
  return 0.98;
}

/** Samples a 2D point at normalized arc-length `t` (`0..1`) along a polyline. */
export function samplePolyline(pts: readonly Vec2[], totalLen: number, t: number): Vec2 {
  if (pts.length === 0) return [0, 0];
  if (pts.length === 1 || totalLen <= 1e-4) return pts[0];
  let dist = clamp(t, 0, 1) * totalLen;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (dist <= seg || i === pts.length - 2) {
      const f = seg > 1e-4 ? clamp(dist / seg, 0, 1) : 0;
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    }
    dist -= seg;
  }
  return pts[pts.length - 1];
}

/** Prepares the wire cube, fading floor grid, corner knobs, 6-dot face ring, and source routes for `hub`. */
export function buildHubScene<TSource extends HubRouteSourceLike>(
  rawSources: readonly TSource[],
): PreparedHubScene<TSource> {
  const cam = createCamera({ scale: HUB_SCALE, origin: [VB_W * 0.5, VB_H * 0.58] });
  const s = HUB_CUBE_SIZE;
  const h = s / 2;

  const gridLines: { x1: number; y1: number; x2: number; y2: number }[] = [];
  const span = 4.5 * s;
  for (let k = -4; k <= 4; k++) {
    const c = (k - 0.5) * s;
    const ax0 = project(cam, [c, -span, 0]);
    const ax1 = project(cam, [c, span, 0]);
    gridLines.push({ x1: ax0.x, y1: ax0.y, x2: ax1.x, y2: ax1.y });
    const ay0 = project(cam, [-span, c, 0]);
    const ay1 = project(cam, [span, c, 0]);
    gridLines.push({ x1: ay0.x, y1: ay0.y, x2: ay1.x, y2: ay1.y });
  }

  const cubeFaces = sortSolids(
    solidBox(cam, {
      base: [0, 0, 0],
      size: [s, s, s],
      color: { top: "#ffffff", left: "#ffffff", right: "#ffffff" },
    }),
    cam,
  );

  const v = (dx: number, dy: number, dz: number): Vec2 => {
    const p = project(cam, [dx * h, dy * h, dz * s]);
    return [p.x, p.y];
  };
  const seg = (a: Vec2, b: Vec2) => `M${fmt(a[0])} ${fmt(a[1])}L${fmt(b[0])} ${fmt(b[1])}`;

  const bFL = v(-1, -1, 0);
  const bFC = v(1, -1, 0);
  const bBR = v(1, 1, 0);
  const tFL = v(-1, -1, 1);
  const tFC = v(1, -1, 1);
  const tBR = v(1, 1, 1);
  const tBL = v(-1, 1, 1);

  const frontEdges = [
    seg(tFL, tFC),
    seg(tFC, tBR),
    seg(tBR, tBL),
    seg(tBL, tFL),
    seg(bFL, bFC),
    seg(bFC, bBR),
    seg(bFL, tFL),
    seg(bFC, tFC),
    seg(bBR, tBR),
  ];

  const knobs = [
    { x: tFL[0], y: tFL[1], isUpper: true },
    { x: tFC[0], y: tFC[1], isUpper: true },
    { x: tBR[0], y: tBR[1], isUpper: true },
    { x: tBL[0], y: tBL[1], isUpper: true },
    { x: bFL[0], y: bFL[1], isUpper: false },
    { x: bFC[0], y: bFC[1], isUpper: false },
    { x: bBR[0], y: bBR[1], isUpper: false },
  ];

  const sixDots = buildSixDots(cam, [0, -h, s * 0.5], s * 0.215, s * 0.072, "left");

  const limitedSources = rawSources.slice(0, HUB_SLOTS.length);
  const routes: PreparedHubRoute<TSource>[] = limitedSources.map((source, idx) => {
    const slot = HUB_SLOTS[idx];
    const pts3 = slot.buildRoute(s);
    const pts2: Vec2[] = pts3.map((pt) => {
      const p = project(cam, pt);
      return [p.x, p.y];
    });
    let totalLen = 0;
    for (let i = 0; i < pts2.length - 1; i++) {
      totalLen += Math.hypot(pts2[i + 1][0] - pts2[i][0], pts2[i + 1][1] - pts2[i][1]);
    }
    const d = pts2.map((p, i) => `${i === 0 ? "M" : "L"}${fmt(p[0])} ${fmt(p[1])}`).join("");
    return {
      source,
      tileCenter: [slot.gx * s, slot.gy * s, 0],
      knobIdx: slot.knobIdx,
      d,
      pts2,
      totalLen,
      connected: source.connected !== false,
    };
  });

  return {
    cam,
    gridLines,
    cubeFaces,
    frontEdges,
    knobs,
    sixDots,
    routes,
    mobileViewBox: "112 46 416 336",
  };
}
