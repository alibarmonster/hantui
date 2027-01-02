/**
 * Pure isometric geometry, layout, and lighting helpers for `KeycapCTA` (#301).
 * Builds the `board` corner keyboard and `lamp` single dark keycap on `@/lib/iso-solid`
 * with zero React or DOM state.
 */

import {
  createCamera,
  fmt,
  isoFaceTransform,
  isoShadow,
  project,
  solidKeycap,
  solidSlab,
  sortSolids,
  tones,
  type IsoCamera,
  type SolidColor,
  type SolidFace,
  type SolidTones,
  type Vec2,
  type Vec3,
} from "@/lib/iso-solid";

/** Visual scene rendered by `KeycapCTA`. */
export type KeycapScene = "board" | "lamp";

/** Optional color overrides for `KeycapCTA`. */
export interface KeycapColors {
  /** Outer card surface background override. */
  readonly surface?: string;
  /** Keyboard deck/chassis base color in `board`. */
  readonly chassis?: string;
  /** Standard alpha/number keycap color in `board`, or wide key color in `lamp`. */
  readonly key?: string;
  /** Left-column modifier keycap color in `board`. */
  readonly modifier?: string;
  /** Highlighted action key color in `board`. */
  readonly actionKey?: string;
  /** Legend text color on keycaps. */
  readonly legend?: string;
  /** Soft light cone and floor glow color in `lamp`. */
  readonly lampGlow?: string;
}

/** One rendered isometric keycap inside the `board` scene. */
export interface BuiltBoardKey {
  /** Unique key identifier. */
  readonly id: string;
  /** Primary display legend on the key top. */
  readonly label: string;
  /** Optional secondary upper legend (e.g. `"@"`, `"#"`, `"F1"`). */
  readonly subLabel?: string;
  /** Normalized keyboard match token(s) for physical key listening (lowercase). */
  readonly matchKeys: readonly string[];
  /** True when this key is a left-column modifier key. */
  readonly isModifier: boolean;
  /** True when this key carries `keyLabel` and triggers `action`. */
  readonly isAction: boolean;
  /** True when this key is inside the 12-key mobile crop. */
  readonly inMobileCrop: boolean;
  /** Soft contact shadow polygon sitting under the keycap skirt. */
  readonly shadow: SolidFace;
  /** Sculpted keycap faces (`left`, `right`, `top`) in draw order. */
  readonly faces: readonly SolidFace[];
  /** SVG `matrix(...)` transform placing legends flat in perspective on the key top. */
  readonly legendTransform: string;
  /** Center of the key top in SVG viewBox coordinates (used for cursor targeting). */
  readonly topScreen: Vec2;
  /** Keycap base width in world units (along `+y`, running up-right). */
  readonly widthWorld: number;
  /** Keycap base depth in world units (along `+x`, running down-right). */
  readonly depthWorld: number;
}

/** Complete prepared geometry for the `board` scene. */
export interface BuiltBoardScene {
  readonly cam: IsoCamera;
  readonly viewBox: string;
  readonly mobileViewBox: string;
  readonly chassisShadow: SolidFace;
  readonly chassisFaces: readonly SolidFace[];
  readonly wellRecess: SolidFace;
  readonly keys: readonly BuiltBoardKey[];
  readonly actionKeyId: string;
}

/** Complete prepared geometry for the `lamp` scene. */
export interface BuiltLampScene {
  readonly cam: IsoCamera;
  readonly viewBox: string;
  readonly keyShadow: SolidFace;
  readonly keyFaces: readonly SolidFace[];
  readonly keyTopRimD: string;
  readonly keyTopFillD: string;
  readonly legendTransform: string;
  readonly keyCenterScreen: Vec2;
  readonly lampPivot: Vec2;
  readonly lampBulbCenter: Vec2;
}

export const BOARD_VB_W = 540;
export const BOARD_VB_H = 440;
export const LAMP_VB_W = 520;
export const LAMP_VB_H = 380;

/** Default 5-row left-corner keyboard layout (`"__ACTION__"` is replaced by `keyLabel`). */
export const DEFAULT_BOARD_LAYOUT: readonly (readonly string[])[] = [
  ["Esc", "1", "2", "3", "4"],
  ["Tab", "Q", "W", "E", "R"],
  ["__ACTION__", "A", "S", "D", "F"],
  ["Ctrl", "Z", "X", "C", "V"],
  ["Shift", "Fn", "Alt", "Space"],
];

const SUB_LEGENDS: Record<string, string> = {
  "1": "!",
  "2": "@",
  "3": "#",
  "4": "$",
};

/** Default soft porcelain-glacier palette for `board` (original colors). */
export const BOARD_PALETTE = {
  chassis: { top: "#dce6f8", left: "#b2c3e8", right: "#9ab0df" } satisfies SolidTones,
  well: "#b9c9ea",
  key: { top: "#f7f9fd", left: "#d5e0f4", right: "#c3d2ec" } satisfies SolidTones,
  keyPressed: { top: "#ebf1fc", left: "#c4d3ee", right: "#b0c3e6" } satisfies SolidTones,
  modifier: { top: "#cfdcf5", left: "#adc1e8", right: "#98b0df" } satisfies SolidTones,
  modifierPressed: { top: "#bdd0f1", left: "#9bb3e2", right: "#87a1d8" } satisfies SolidTones,
  actionKey: { top: "#c7d8f7", left: "#9db7e9", right: "#84a3df" } satisfies SolidTones,
  actionKeyPressed: { top: "#b3c9f4", left: "#88a7e3", right: "#7193d9" } satisfies SolidTones,
  legend: "#3b4c6e",
  actionLegend: "#1f325c",
  shadow: "#6e84b4",
} as const;

/** Default moody obsidian-silver palette for `lamp` (original colors). */
export const LAMP_PALETTE = {
  surface: "#0c0b0f",
  key: { top: "#15151b", left: "#0c0c11", right: "#08080c" } satisfies SolidTones,
  keyPressed: { top: "#1c1c25", left: "#111117", right: "#0c0c11" } satisfies SolidTones,
  lampGlow: "#d8cce6",
  legend: "#ffffff",
} as const;

function normalizeMatchTokens(label: string, isAction: boolean): string[] {
  const clean = label.trim().toLowerCase();
  const tokens = new Set<string>();
  if (clean.length === 1) tokens.add(clean);
  if (clean === "esc") tokens.add("escape");
  if (clean === "tab") tokens.add("tab");
  if (clean === "ctrl" || clean === "control") tokens.add("control");
  if (clean === "shift") tokens.add("shift");
  if (clean === "alt" || clean === "opt") tokens.add("alt");
  if (clean === "space") tokens.add(" ");
  if (isAction) tokens.add("__action__");
  return [...tokens];
}

function keySpanU(label: string, colIdx: number, isAction: boolean): number {
  if (colIdx === 0) {
    if (isAction) return 1.85;
    if (label.toLowerCase() === "esc") return 1.7;
    if (label.toLowerCase() === "shift") return 1.95;
    return 1.78;
  }
  if (label.toLowerCase() === "space") return 2.45;
  return 1.0;
}

/** Resolves keycap three-tone shading from optional hex/CSS override or built-in tones. */
export function resolveKeyTones(override: string | undefined, fallback: SolidTones, contrast = 0.85): SolidColor {
  return override ? tones(override, { contrast }) : fallback;
}

/** Builds the entire sculpted isometric corner keyboard for the `board` scene. */
export function buildBoardScene(
  keyLabel: string,
  layout?: readonly (readonly string[])[],
  colors?: KeycapColors,
): BuiltBoardScene {
  const rows = layout && layout.length > 0 ? layout : DEFAULT_BOARD_LAYOUT;

  // Camera slightly elevated so keycap tops and legends read with dreamy tactile depth,
  // while the left chassis edge angles gracefully down-right and rows sweep up-right out of frame.
  const cam = createCamera({
    yaw: 0.72,
    pitch: 0.74,
    scale: 1.56,
    origin: [314, 224],
  });

  const unit = 48;
  const gap = 5.5;
  const keyH = 14;
  const deckH = 22;
  const padX = 16;
  const padY = 16;

  // Measure row widths so the chassis frames the whole corner cleanly and extends past the right edge.
  let maxRowU = 0;
  for (let r = 0; r < rows.length; r++) {
    let rowU = 0;
    for (let c = 0; c < rows[r].length; c++) {
      const raw = rows[r][c];
      const isAction = raw === "__ACTION__" || raw.toLowerCase() === keyLabel.toLowerCase();
      rowU += keySpanU(isAction ? keyLabel : raw, c, isAction);
    }
    if (rowU > maxRowU) maxRowU = rowU;
  }

  const totalX = rows.length * unit;
  const totalY = Math.max(5.5, maxRowU) * unit;
  const deckSx = totalX + padX * 2;
  const deckSy = totalY + padY * 2;
  const deckCenterX = 0;
  const deckCenterY = totalY * 0.5 - unit * 1.45;

  const chassisColor = resolveKeyTones(colors?.chassis, BOARD_PALETTE.chassis, 0.88);
  const keyColor = resolveKeyTones(colors?.key, BOARD_PALETTE.key, 0.65);
  const modColor = resolveKeyTones(colors?.modifier, BOARD_PALETTE.modifier, 0.82);
  const actColor = resolveKeyTones(colors?.actionKey ?? colors?.modifier, BOARD_PALETTE.actionKey, 0.88);

  const chassisShadow = isoShadow(cam, {
    center: [deckCenterX + 10, deckCenterY - 14, -4],
    size: [deckSx + 8, deckSy + 8],
    radius: 26,
    color: BOARD_PALETTE.shadow,
    opacity: 0.34,
    order: -2,
  });

  const chassisFaces = sortSolids(
    solidSlab(cam, {
      base: [deckCenterX, deckCenterY, 0],
      size: [deckSx, deckSy, deckH],
      radius: 22,
      segments: 8,
      color: chassisColor,
      order: -1,
    }),
    cam,
  );

  // Recessed key-well bevel plate resting on top of the deck
  const wellRecess = isoShadow(cam, {
    center: [deckCenterX, deckCenterY, deckH + 0.2],
    size: [totalX + 5, totalY + 5],
    radius: 13,
    color: colors?.chassis ? tones(colors.chassis, { contrast: 1.1 }).left : BOARD_PALETTE.well,
    opacity: 0.52,
    order: 0,
  });

  // Check if any cell is explicitly marked as the action key; otherwise assign row 2 col 0
  let hasExplicitAction = false;
  for (const row of rows) {
    for (const cell of row) {
      if (cell === "__ACTION__" || cell.toLowerCase() === keyLabel.toLowerCase()) {
        hasExplicitAction = true;
      }
    }
  }

  const rawKeys: {
    sortVal: number;
    key: BuiltBoardKey;
  }[] = [];

  let actionKeyId = "";
  const startX = -totalX / 2;
  const startY = deckCenterY - totalY / 2;

  for (let r = 0; r < rows.length; r++) {
    let cursorY = startY;
    const kx = startX + (r + 0.5) * unit;

    for (let c = 0; c < rows[r].length; c++) {
      const raw = rows[r][c];
      const isAction =
        raw === "__ACTION__" ||
        raw.toLowerCase() === keyLabel.toLowerCase() ||
        (!hasExplicitAction && r === Math.min(2, rows.length - 1) && c === 0);
      const label = isAction ? keyLabel : raw;
      const spanU = keySpanU(label, c, isAction);
      const ky = cursorY + (spanU * unit) / 2;
      cursorY += spanU * unit;

      const sx = unit - gap;
      const sy = spanU * unit - gap;
      const isModifier = c === 0;
      const id = `k-${r}-${c}`;
      if (isAction && !actionKeyId) actionKeyId = id;

      const capColor = isAction ? actColor : isModifier ? modColor : keyColor;

      const shadow = isoShadow(cam, {
        center: [kx + 2.2, ky - 2.6, deckH + 0.4],
        size: [sx + 2.5, sy + 2.5],
        radius: 10,
        color: BOARD_PALETTE.shadow,
        opacity: 0.42,
        order: 1,
      });

      const faces = sortSolids(
        solidKeycap(cam, {
          base: [kx, ky, deckH + 1],
          size: [sx, sy, keyH],
          radius: 9.5,
          topInset: 4.8,
          topRadius: 7.2,
          segments: 7,
          color: capColor,
          order: 2,
        }),
        cam,
      );

      const topZ = deckH + 1 + keyH;
      const topCenter: Vec3 = [kx, ky, topZ];
      const pTop = project(cam, topCenter);
      // Local +x runs along world +y (up-right along key row); local +y runs along world +x (down-right across rows)
      const legendTransform = isoFaceTransform(cam, topCenter, [0, 1, 0], [1, 0, 0]);

      // Keep the 12 core keys (rows 1..4, cols 0..2 -> 4 x 3 = 12 keys) highlighted for mobile crop
      const inMobileCrop = r >= 1 && r <= 4 && c <= 2;

      rawKeys.push({
        // Painter order back-to-front for (+x, -y, +z) camera: smaller x and larger y are farther back!
        sortVal: kx - ky,
        key: {
          id,
          label,
          subLabel: SUB_LEGENDS[label],
          matchKeys: normalizeMatchTokens(label, isAction),
          isModifier,
          isAction,
          inMobileCrop,
          shadow,
          faces,
          legendTransform,
          topScreen: [pTop.x, pTop.y],
          widthWorld: sy,
          depthWorld: sx,
        },
      });
    }
  }

  rawKeys.sort((a, b) => a.sortVal - b.sortVal);

  return {
    cam,
    viewBox: `0 0 ${BOARD_VB_W} ${BOARD_VB_H}`,
    mobileViewBox: "56 76 382 324",
    chassisShadow,
    chassisFaces,
    wellRecess,
    keys: rawKeys.map((e) => e.key),
    actionKeyId: actionKeyId || rawKeys[0]?.key.id || "",
  };
}

/** Builds the moody hanging-lamp and wide dark keycap geometry for the `lamp` scene. */
export function buildLampScene(colors?: KeycapColors): BuiltLampScene {
  // Isometric camera centered on the lower-right stage beneath the hanging lamp.
  const cam = createCamera({
    yaw: 0.72,
    pitch: 0.62,
    scale: 1.48,
    origin: [272, 266],
  });

  // Wide single dark keycap: long along +x (running down-right), narrower along +y (up-right).
  const keySx = 152;
  const keySy = 68;
  const keySz = 18;

  const keyColor = resolveKeyTones(colors?.key, LAMP_PALETTE.key, 0.95);

  const keyShadow = isoShadow(cam, {
    center: [6, -7, 0],
    size: [keySx + 18, keySy + 16],
    radius: 20,
    color: "#000000",
    opacity: 0.92,
    order: -1,
  });

  const keyFaces = sortSolids(
    solidKeycap(cam, {
      base: [0, 0, 2],
      size: [keySx, keySy, keySz],
      radius: 14,
      topInset: 5.5,
      topRadius: 11,
      segments: 8,
      color: keyColor,
      order: 1,
    }),
    cam,
  );

  const topFace = keyFaces.find((f) => f.shade === "top");
  const topCenter: Vec3 = [0, 0, 2 + keySz];
  const pCenter = project(cam, topCenter);

  // Legend reads down-right along the long +x axis of the wide keycap!
  // Local +x = [1, 0, 0] (down-right), local +y = [0, -1, 0] (down-left, upright text baseline).
  const legendTransform = isoFaceTransform(cam, topCenter, [1, 0, 0], [0, -1, 0]);

  return {
    cam,
    viewBox: `0 0 ${LAMP_VB_W} ${LAMP_VB_H}`,
    keyShadow,
    keyFaces,
    keyTopRimD: topFace?.d ?? "",
    keyTopFillD: topFace?.d ?? "",
    legendTransform,
    keyCenterScreen: [pCenter.x, pCenter.y],
    lampPivot: [262, 0],
    lampBulbCenter: [262, 114],
  };
}
