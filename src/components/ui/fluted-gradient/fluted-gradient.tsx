"use client";

import { useEffect, useMemo, useRef, type ComponentProps, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { cssColorToVec3, hexToVec3, observeTheme, type Vec3 } from "@/lib/color";
import { GLSL_NOISE } from "@/lib/webgl/noise.glsl";
import { useShaderCanvas } from "@/lib/webgl/use-shader-canvas";

/** Available procedural base scenes behind the fluted glass. */
export type FlutedScene = "wave" | "sun" | "beam" | "mesh";

/** Three or four color stops accepted by fluted scenes. */
export type FlutedPalette = [string, string, string] | [string, string, string, string];

export interface FlutedGradientProps extends Omit<ComponentProps<"div">, "children"> {
  /** Base gradient composition behind the fluted glass. @default "wave" */
  scene?: FlutedScene;
  /** Three or four palette colors (hex or CSS color) for the scene. Defaults to a curated palette per scene. */
  colors?: FlutedPalette;
  /** Hard luminous contour highlight along color boundaries. Pass a color string to customize, or false to disable. @default true for "wave", false otherwise */
  contour?: boolean | string;
  /** Width of each glass rib in CSS pixels. Clamped automatically so at least 14 ribs always fit. @default 12 */
  ribWidth?: number;
  /** Refraction and rib relief intensity from 0 (flat glass) to 1.5. @default 0.95 */
  strength?: number;
  /** Tilt angle of the glass ribs in degrees (0 is vertical). @default 0 */
  angle?: number;
  /** Optical diffusion / softness of the glass from 0 (crisp) to 1 (frosted). @default 0.12 */
  softness?: number;
  /** Chromatic dispersion split across ribs in CSS pixels, clamped to 0–3. @default 1.5 */
  split?: number;
  /** Drift speed multiplier for the underlying gradient. @default 1 */
  speed?: number;
  /** Move the scene's light source toward the pointer with ~300 ms lag. @default true */
  interactive?: boolean;
  /** Grow the ribs smoothly from flat glass to full strength over 800 ms on first view. @default true */
  reveal?: boolean;
  /** Seed for static film grain and organic rib variation. @default 7 */
  seed?: number;
  /** Freeze animation on the current frame. @default false */
  paused?: boolean;
  /** Real DOM content rendered above the fluted glass. */
  children?: ReactNode;
}

export interface FlutedBand {
  /** Stable identifier for the band. */
  id: string;
  /** Base gradient composition for this band. @default "wave" */
  scene?: FlutedScene;
  /** Three or four palette colors (hex or CSS color) for this band. Defaults to the scene's palette. */
  colors?: FlutedPalette;
  /** Hard luminous contour highlight. Pass a color string to customize, or false to disable. @default true for "wave", false otherwise */
  contour?: boolean | string;
  /** Render fluted glass ribs over this band; set false for calm flat glass. @default true */
  ribbed?: boolean;
  /** Explicit CSS height for the band (e.g. "120px" or "24%"). Omit to size with `className` or content. */
  height?: string;
  /** Rib width override in CSS pixels for this band. Inherits from `FlutedBands.ribWidth`. */
  ribWidth?: number;
  /** Refraction strength override (0–1.5) for this band when `ribbed` is true. Inherits from `FlutedBands.strength`. */
  strength?: number;
  /** Rib angle override in degrees for this band. Inherits from `FlutedBands.angle`. */
  angle?: number;
  /** Glass softness override (0–1) for this band. Inherits from `FlutedBands.softness`. */
  softness?: number;
  /** Chromatic split override (0–3 px) for this band. Inherits from `FlutedBands.split`. */
  split?: number;
  /** Vertical slice offset in normalized scene space (-1 to 1) for cropping into part of a scene. @default 0 */
  offsetY?: number;
  /** Vertical slice zoom factor (smaller values zoom into a narrower vertical strip of the scene). @default 1 */
  scaleY?: number;
  /** Real DOM content rendered inside this band. */
  children?: ReactNode;
  /** Classes applied to the band's DOM container. */
  className?: string;
}

export interface FlutedBandsProps extends Omit<ComponentProps<"div">, "children"> {
  /** Ordered stack of bands (up to 8) rendered in one shared WebGL canvas. @default a six-band editorial poster */
  bands?: FlutedBand[];
  /** Default rib width in CSS pixels across ribbed bands. Clamped so at least 14 ribs always fit. @default 8 */
  ribWidth?: number;
  /** Default refraction strength (0–1.5) across ribbed bands. @default 1.0 */
  strength?: number;
  /** Default rib tilt angle in degrees across ribbed bands. @default 0 */
  angle?: number;
  /** Default optical softness (0–1) across bands. @default 0.12 */
  softness?: number;
  /** Default chromatic split (0–3 px) across ribbed bands. @default 1.3 */
  split?: number;
  /** Drift speed multiplier shared across all bands. @default 1 */
  speed?: number;
  /** Move the bands' light sources toward the pointer with ~300 ms lag. @default true */
  interactive?: boolean;
  /** Grow ribs smoothly from flat glass over 800 ms on first view. @default true */
  reveal?: boolean;
  /** Seed for static film grain and organic rib variation. @default 7 */
  seed?: number;
  /** Freeze animation on the current frame. @default false */
  paused?: boolean;
}

/* ------------------------------------------------------------------------------- scene presets */

const MAX_BANDS = 8;

const SCENE_ID: Record<FlutedScene, number> = {
  wave: 0,
  sun: 1,
  beam: 2,
  mesh: 3,
};

const DEFAULT_PALETTES: Record<FlutedScene, [string, string, string, string]> = {
  wave: ["#120709", "#a91463", "#ff4f22", "#fff5ce"],
  sun: ["#cdd2d8", "#ff2c85", "#ff591e", "#ffd4b8"],
  beam: ["#25272c", "#4b031c", "#ff1ef2", "#ff2058"],
  mesh: ["#06070b", "#7c8eff", "#a9e114", "#3b1405"],
};

const DEFAULT_CONTOUR_COLOR = "#fff6d6";

const DEFAULT_BANDS: FlutedBand[] = [
  {
    id: "top-wave",
    scene: "wave",
    ribbed: true,
    offsetY: -0.02,
    scaleY: 0.72,
    contour: "#fff5ce",
    className: "h-14 sm:h-[68px]",
  },
  {
    id: "upper-sun",
    scene: "sun",
    ribbed: false,
    offsetY: -0.26,
    scaleY: 0.64,
    className: "flex h-52 items-end px-6 pb-5 sm:h-[248px] sm:px-8 sm:pb-6",
    children: (
      <p className="text-xl font-light tracking-[-0.02em] text-[#111215] sm:text-[26px]">
        Notes from a warm room.
      </p>
    ),
  },
  {
    id: "upper-study",
    scene: "mesh",
    ribbed: true,
    offsetY: 0.04,
    scaleY: 0.9,
    className: "flex h-12 items-center justify-end px-6 sm:h-[56px] sm:px-8",
    children: (
      <span className="font-mono text-[11px] font-medium tracking-[0.14em] text-[#f5f6f8] uppercase sm:text-xs">
        STUDY 07
      </span>
    ),
  },
  {
    id: "hero-wave",
    scene: "wave",
    ribbed: true,
    offsetY: 0.0,
    scaleY: 1.0,
    contour: "#fff6d4",
    className: "h-40 sm:h-[184px]",
  },
  {
    id: "lower-sun",
    scene: "sun",
    colors: ["#cdd2d8", "#ff591e", "#ff2c85", "#ffb4d6"],
    ribbed: false,
    offsetY: 0.54,
    scaleY: 0.34,
    className: "h-28 sm:h-[126px]",
  },
  {
    id: "lower-study",
    scene: "mesh",
    ribbed: true,
    offsetY: 0.02,
    scaleY: 0.96,
    className: "h-20 sm:h-[94px]",
  },
];

/* ---------------------------------------------------------------------------- color resolution */

function normalizePalette(scene: FlutedScene, colors?: FlutedPalette): [string, string, string, string] {
  if (!colors) return DEFAULT_PALETTES[scene];
  if (colors.length === 4) return colors;
  return [colors[0], colors[1], colors[2], DEFAULT_PALETTES[scene][3]];
}

function resolveContour(scene: FlutedScene, contour?: boolean | string): { enabled: boolean; color: string } {
  if (contour === false) return { enabled: false, color: DEFAULT_CONTOUR_COLOR };
  if (typeof contour === "string") return { enabled: true, color: contour };
  if (contour === true) return { enabled: true, color: DEFAULT_CONTOUR_COLOR };
  return { enabled: scene === "wave", color: DEFAULT_CONTOUR_COLOR };
}

function parseColor(color: string, el: Element | null): Vec3 {
  if (/^#[\da-f]{3,8}$/i.test(color.trim())) return hexToVec3(color);
  if (el && typeof document !== "undefined") return cssColorToVec3(color, el);
  return hexToVec3(color);
}

/* -------------------------------------------------------------------------------- CSS fallback */

function buildSceneFallback(
  scene: FlutedScene,
  palette: [string, string, string, string],
  contour: { enabled: boolean; color: string },
  offsetY = 0,
): string {
  const [c0, c1, c2, c3] = palette;
  if (scene === "sun") {
    const cy = offsetY > 0.2 ? 120 : offsetY < -0.1 ? 6 : 50;
    const rx = offsetY > 0.2 ? "54% 90%" : "62% 84%";
    return `radial-gradient(ellipse ${rx} at 50% ${cy}%, ${c2} 0%, ${c1} 42%, transparent 72%), ${c0}`;
  }
  if (scene === "beam") {
    return `radial-gradient(ellipse 68% 42% at 62% 52%, ${c1} 0%, ${c2} 40%, ${c3} 60%, transparent 80%), radial-gradient(ellipse 64% 52% at 28% 76%, ${c2}55 0%, transparent 68%), linear-gradient(180deg, ${c0} 0%, #3d4047 100%)`;
  }
  if (scene === "mesh") {
    return `radial-gradient(ellipse 52% 60% at 48% 58%, ${c3} 0%, ${c2} 42%, ${c1} 72%, transparent 94%), linear-gradient(90deg, ${c0} 0%, ${c0} 100%)`;
  }
  const contourStop = contour.enabled ? `${contour.color} 46%, ` : "";
  return `linear-gradient(195deg, ${c0} 6%, ${c2} 34%, ${contourStop}${c1} 66%, ${c2} 96%)`;
}

function buildFallbackStyle(
  scene: FlutedScene,
  palette: [string, string, string, string],
  contour: { enabled: boolean; color: string },
  ribbed: boolean,
  ribWidth: number,
  strength: number,
  angle: number,
  offsetY = 0,
): CSSProperties {
  const base = buildSceneFallback(scene, palette, contour, offsetY);
  if (!ribbed || strength <= 0.01) {
    return { background: base };
  }
  const effectiveW = Math.max(7, Math.min(ribWidth, 24));
  const ribAngle = 90 + angle;
  const edgeAlpha = Math.min(0.28, 0.14 * strength).toFixed(2);
  const darkAlpha = Math.min(0.36, 0.22 * strength).toFixed(2);
  const ribs = `repeating-linear-gradient(${ribAngle}deg, rgba(255,255,255,${edgeAlpha}) 0px, rgba(255,255,255,${edgeAlpha}) 1.5px, rgba(255,255,255,0.02) 3px, rgba(0,0,0,0.03) ${Math.max(4, effectiveW - 2)}px, rgba(0,0,0,${darkAlpha}) ${effectiveW}px)`;
  return {
    backgroundImage: `${ribs}, ${base}`,
  };
}

/* ------------------------------------------------------------------------------ GLSL core math */

const GLSL_FLUTED_CORE = /* glsl */ `${GLSL_NOISE}

vec3 evalWave(
  vec2 uv,
  float t,
  vec2 lightShift,
  vec3 c0,
  vec3 c1,
  vec3 c2,
  vec3 c3,
  float hasContour,
  vec3 contourCol,
  float seed,
  float softness
) {
  vec2 p = clamp(uv, vec2(0.0), vec2(1.0));
  float drift = t * 0.16;
  float n1 = snoise(vec2(p.x * 1.65 + drift * 0.5 + seed * 0.13, p.y * 1.2 - drift * 0.25));
  float n2 = snoise(vec2(p.x * 3.1 - drift * 0.35 + seed * 0.31, p.y * 2.1 + drift * 0.28));

  float lx = lightShift.x * 0.18;
  float ly = lightShift.y * 0.16;

  // Sweeping S-curved diagonal contour running from upper-left to lower-right
  float ridge = 0.88 - 0.72 * pow(clamp(p.x - lx * 0.45, 0.0, 1.0), 0.94)
    + 0.085 * sin(p.x * 3.8 + drift * 0.65 + seed * 0.5)
    + 0.05 * n1
    + 0.022 * n2
    + ly;

  float d = p.y - ridge;
  float soft = mix(0.025, 0.13, softness);

  // Lower-left rich magenta-plum -> fiery orange upper slope
  vec3 col = mix(c1, c2, smoothstep(-0.07 - soft, 0.16 + soft, d));

  // Upper-center-right deep near-black shadow trough
  float darkPocket = smoothstep(0.14, 0.56, p.x - lx * 0.55)
    * smoothstep(0.12, 0.44, d)
    * (1.0 - 0.5 * smoothstep(0.76, 1.02, p.x + 0.12 * sin(p.y * 3.2 + drift)));
  float darkCore = smoothstep(0.28, 0.70, p.y + 0.11 * n1)
    * smoothstep(0.32, 0.66, p.x - lx * 0.35)
    * smoothstep(0.98, 0.64, p.x + 0.24 * (1.0 - p.y));
  col = mix(col, c0, clamp(darkPocket * 0.92 + darkCore * 0.82, 0.0, 0.97));

  // Fiery right-edge flame sweeping back into the upper-right
  float rightFlame = smoothstep(0.60, 0.98, p.x) * smoothstep(0.30, 0.82, p.y + 0.09 * n2) * smoothstep(1.06, 0.60, p.y);
  col = mix(col, mix(c2, c3, 0.14), rightFlame * 0.78);

  // Luminous pale cream contour along the main diagonal boundary
  if (hasContour > 0.5) {
    float w = mix(0.06, 0.12, softness);
    float band = exp(-pow((d - 0.01) / w, 2.0));
    float weight = smoothstep(1.04, 0.12, p.x) * 0.78 + 0.32;
    vec3 glow = mix(c3, contourCol, 0.65);
    col = mix(col, glow, clamp(band * weight * 1.2, 0.0, 0.98));
    // Warm orange bloom immediately above the cream ridge
    float halo = exp(-pow((d - 0.11) / (w * 1.75), 2.0)) * 0.46;
    col = mix(col, c2, halo * (1.0 - darkCore * 0.68));
  }

  // Luminous fiery cream-to-orange horizon contour along the bottom edge
  float horizonY = 0.075 + 0.018 * sin(p.x * 5.8 + drift * 0.75 + seed) + 0.015 * n2;
  float hd = p.y - horizonY;
  float bottomOrange = smoothstep(0.13, 0.0, p.y);
  col = mix(col, c2, bottomOrange * 0.92);
  if (hasContour > 0.5) {
    float rim = exp(-pow(hd / mix(0.028, 0.058, softness), 2.0));
    col = mix(col, mix(contourCol, c3, 0.45), rim * 0.9);
  }

  // Deepen the magenta field in lower-left so it contrasts against the cream contour
  float magentaDepth = smoothstep(0.56, 0.0, p.x) * smoothstep(0.48, 0.12, p.y) * smoothstep(0.06, 0.15, p.y);
  col = mix(col, c1, magentaDepth * 0.55);

  return col;
}

vec3 evalSun(
  vec2 uv,
  float t,
  vec2 lightShift,
  float aspect,
  float scaleY,
  vec3 c0,
  vec3 c1,
  vec3 c2,
  vec3 c3,
  float seed,
  float softness
) {
  float drift = t * 0.14;
  vec2 center = vec2(
    0.5 + 0.03 * sin(drift * 0.85 + seed) + lightShift.x * 0.14,
    0.52 + 0.02 * cos(drift * 0.7 + seed * 1.3) + lightShift.y * 0.10
  );

  // Keep the sun genuinely circular across arbitrary band heights via aspect * scaleY
  float effAspect = max(aspect * scaleY, 0.6);
  vec2 delta = vec2((uv.x - center.x) * effAspect, uv.y - center.y);

  float dist = length(delta);
  float radius = 0.43 + 0.015 * sin(drift * 0.6 + seed * 0.7);
  float blur = mix(0.19, 0.34, softness);

  // Creamy, softly diffused studio halo dissolving cleanly into calm grey
  float mask = 1.0 - smoothstep(radius - blur * 0.9, radius + blur * 0.85, dist);
  float softHalo = exp(-pow(dist / (radius + blur * 0.35), 3.0)) * 0.26;
  float sunWeight = clamp(mask + softHalo * (1.0 - mask), 0.0, 1.0);

  // Vertical gradient inside the sun: radiant tangerine-orange upper half -> hot coral-pink lower half
  float vGrad = smoothstep(-radius * 0.58, radius * 0.24, delta.y);
  vec3 sunCol = mix(c1, c2, vGrad);
  float inner = exp(-pow(dist / (radius * 0.55), 2.0)) * 0.14;
  sunCol = mix(sunCol, c3, inner * vGrad);

  return mix(c0, sunCol, sunWeight);
}

vec3 evalBeam(
  vec2 uv,
  float t,
  vec2 lightShift,
  vec3 c0,
  vec3 c1,
  vec3 c2,
  vec3 c3,
  float seed,
  float softness
) {
  vec2 p = clamp(uv, vec2(0.0), vec2(1.0));
  float drift = t * 0.17;
  float n1 = snoise(vec2(p.x * 3.0 + drift * 0.4 + seed * 0.21, p.y * 2.4 - drift * 0.2));
  float n2 = snoise(vec2(p.x * 7.8 - drift * 0.32 + seed * 0.47, p.y * 4.5 + drift * 0.22));

  // Crisp neutral studio graphite backdrop: darker top corners, cool silvery charcoal below
  float bgLit = smoothstep(0.96, 0.14, p.y) * 0.55 + smoothstep(0.68, 0.05, abs(p.x - 0.54)) * 0.45;
  vec3 bg = mix(c0 * 0.65, c0 * 2.15 + vec3(0.065), bgLit);

  // Horizontal beam sweeping in from right-center toward left-center
  float axisY = 0.44 + lightShift.y * 0.15 + 0.028 * sin(p.x * 4.2 + drift * 0.65 + seed) + 0.025 * n2;
  float dy = p.y - axisY;

  // Beam narrows cleanly toward the left and flares open toward the right
  float xRamp = smoothstep(0.08, 0.78, p.x - lightShift.x * 0.14);
  float edgeWave = 0.055 * n1 + 0.036 * n2;
  float spread = mix(0.075, 0.185, xRamp) + edgeWave + softness * 0.045;

  // Tight luminous magenta envelope with sharper boundary so ribs cut dramatic saw-tooth flames
  float xVis = smoothstep(0.08, 0.46, p.x - lightShift.x * 0.16);
  float coreMask = exp(-pow(abs(dy) / max(spread, 0.03), 2.7)) * xVis;
  float haloMask = exp(-pow(abs(dy) / max(spread * 1.32, 0.045), 2.3)) * smoothstep(0.04, 0.40, p.x - lightShift.x * 0.12);

  // Deep crimson-burgundy optical hollow on the right side of the beam
  float hollowX = smoothstep(0.58, 0.92, p.x - lightShift.x * 0.15);
  float hollowY = exp(-pow(abs(dy) / max(spread * 0.56, 0.025), 2.4));
  float hollow = hollowX * hollowY;

  // Blazing electric hot-pink focal core in the middle
  float hotCore = exp(-pow((p.x - (0.48 + lightShift.x * 0.16)) / 0.21, 2.0))
    * exp(-pow(abs(dy) / max(spread * 0.52, 0.026), 2.4));

  // Soft downward magenta spill along the bottom-left glass below the beam
  float lowerWash = smoothstep(0.46, 0.0, p.y)
    * smoothstep(0.64, 0.02, p.x)
    * smoothstep(0.0, 0.18, p.x + 0.08)
    * (0.46 + 0.2 * sin(p.x * 3.8 + drift * 0.45));

  vec3 col = bg;
  col = mix(col, mix(c2, vec3(0.75, 0.16, 0.72), 0.35), lowerWash * 0.55);
  col = mix(col, c3, clamp(haloMask * 0.82, 0.0, 0.94));
  col = mix(col, c2, clamp(coreMask * 1.08, 0.0, 0.99));
  col += vec3(0.55, 0.25, 0.48) * hotCore * (1.0 - hollow * 0.85);
  col = mix(col, c1, hollow * 0.94);

  // Blazing magenta-crimson caustic rims framing top and bottom of the right-side dark core
  float rimGlow = hollowX * exp(-pow((abs(dy) - spread * 0.74) / 0.032, 2.0));
  col += mix(c2, c3, 0.42) * rimGlow * 0.75;

  return clamp(col, 0.0, 1.0);
}

vec3 evalMesh(
  vec2 uv,
  float t,
  vec2 lightShift,
  vec3 c0,
  vec3 c1,
  vec3 c2,
  vec3 c3,
  float seed,
  float softness
) {
  vec2 p = clamp(uv, vec2(0.0), vec2(1.0));
  float drift = t * 0.15;
  float n1 = snoise(vec2(p.x * 2.0 + drift * 0.4 + seed * 0.17, p.y * 1.8 - drift * 0.28));

  vec2 cPos = vec2(0.45 + 0.045 * sin(drift * 0.8 + seed) + lightShift.x * 0.12, 0.48 + lightShift.y * 0.1);
  float archY = 0.62 - 0.52 * pow(p.x - cPos.x, 2.0) * 2.5 + 0.07 * n1;
  float dy = p.y - archY;

  float soft = mix(0.06, 0.18, softness);
  // Keep far left and right edges dark obsidian so light DOM labels pass 4.5:1 cleanly
  float xEnv = smoothstep(0.0, 0.22, p.x) * smoothstep(0.92, 0.60, p.x);

  // Vivid electric periwinkle-blue lower pools (strongest bottom-left and bottom-right of arch)
  float blueLeft = exp(-pow((p.x - 0.27) / 0.13, 2.0)) * smoothstep(0.68, 0.02, p.y);
  float blueRight = exp(-pow((p.x - 0.65) / 0.14, 2.0)) * smoothstep(0.54, 0.0, p.y);
  float blueUnder = smoothstep(0.08 + soft, -0.26, dy) * smoothstep(0.06, 0.28, p.x) * smoothstep(0.84, 0.46, p.x);

  // Luminous chartreuse-lime arch
  float limeBand = exp(-pow((dy + 0.03) / (0.24 + soft), 2.0)) * xEnv;
  // Crisp warm dark umber-espresso core bar nested inside the upper-middle of the chartreuse arch
  float umberCore = exp(-pow((dy - 0.01) / (0.12 + soft * 0.35), 2.0))
    * exp(-pow((p.x - (cPos.x + 0.04)) / 0.27, 2.0));

  vec3 col = c0;
  col = mix(col, c2, clamp(limeBand * 1.15, 0.0, 0.96));
  col = mix(col, c1, clamp((blueLeft * 0.92 + blueRight * 0.78 + blueUnder * 0.45), 0.0, 0.94));
  // Keep chartreuse glowing cleanly over the middle of the arch
  float midLime = exp(-pow((dy + 0.15) / 0.15, 2.0)) * exp(-pow((p.x - 0.47) / 0.20, 2.0));
  col = mix(col, c2, clamp(midLime * 0.85, 0.0, 0.92));
  col = mix(col, c3, clamp(umberCore * 0.95, 0.0, 0.95));

  return clamp(col, 0.0, 1.0);
}

vec3 evalScene(
  int sceneId,
  vec2 uv,
  float t,
  vec2 lightShift,
  float aspect,
  float scaleY,
  vec3 c0,
  vec3 c1,
  vec3 c2,
  vec3 c3,
  float hasContour,
  vec3 contourCol,
  float seed,
  float softness
) {
  if (sceneId == 1) return evalSun(uv, t, lightShift, aspect, scaleY, c0, c1, c2, c3, seed, softness);
  if (sceneId == 2) return evalBeam(uv, t, lightShift, c0, c1, c2, c3, seed, softness);
  if (sceneId == 3) return evalMesh(uv, t, lightShift, c0, c1, c2, c3, seed, softness);
  return evalWave(uv, t, lightShift, c0, c1, c2, c3, hasContour, contourCol, seed, softness);
}

vec2 refractRibUv(
  vec2 bandCssSize,
  float ribCenter,
  float ribW,
  float u,
  float ribRand,
  float s,
  float rPosY,
  mat2 invRot
) {
  // Cylindrical glass lens transfer curve:
  // Squeezes ~4.8 rib widths of background into each rib with Snell-like grazing steepness ->
  // turns diagonal contours into tall, razor-sharp photographic saw-teeth!
  float lensU = u * (0.62 + 1.85 * u * u) + 0.34 * sin(u * 3.14159265);
  float refractedX = ribCenter + ribW * mix(0.5 * u, lensU * 1.95, s);

  // Optical vertical lens displacement + subtle static glass-cast per-rib character ->
  // creates jagged vertical lens flames even on horizontal beams and horizons!
  float cylThickness = sqrt(max(0.0, 1.0 - u * u));
  float dyCss = s * ribW * (0.95 * (u * 0.48 + (cylThickness - 0.62) * 0.92) + 0.52 * ribRand);
  float refractedY = rPosY + dyCss;

  vec2 unrot = invRot * vec2(refractedX, refractedY);
  return unrot / bandCssSize + 0.5;
}

vec3 renderFluted(
  vec2 bandUv,
  vec2 bandCssSize,
  int sceneId,
  float ribWidth,
  float strength,
  float angleRad,
  float softness,
  float split,
  float t,
  vec2 lightShift,
  vec3 c0,
  vec3 c1,
  vec3 c2,
  vec3 c3,
  float hasContour,
  vec3 contourCol,
  float seed,
  float offsetY,
  float scaleY
) {
  float aspect = bandCssSize.x / max(bandCssSize.y, 1.0);
  float s = clamp(strength, 0.0, 1.5);

  vec2 mappedUv = vec2(bandUv.x, (bandUv.y - 0.5) * scaleY + 0.5 + offsetY);

  vec3 col;
  if (s <= 0.001) {
    col = evalScene(sceneId, mappedUv, t, lightShift, aspect, scaleY, c0, c1, c2, c3, hasContour, contourCol, seed, softness);
  } else {
    float ca = cos(angleRad);
    float sa = sin(angleRad);
    mat2 rot = mat2(ca, -sa, sa, ca);
    mat2 invRot = mat2(ca, sa, -sa, ca);

    // Never fewer than 14 ribs across the span perpendicular to the ribs
    float span = abs(ca) * bandCssSize.x + abs(sa) * bandCssSize.y;
    float ribW = min(max(ribWidth, 4.0), max(1.0, span / 14.0));

    vec2 centeredCss = (bandUv - 0.5) * bandCssSize;
    vec2 rPos = rot * centeredCss;

    float ribCoord = rPos.x / ribW;
    float ribIdx = floor(ribCoord);
    float local = fract(ribCoord);
    float u = local * 2.0 - 1.0;
    float ribCenter = (ribIdx + 0.5) * ribW;
    float ribRand = hash12(vec2(ribIdx, seed * 1.37 + 19.1)) - 0.5;

    float splitPx = clamp(split, 0.0, 3.0) * min(s, 1.0);
    vec2 uvG = refractRibUv(bandCssSize, ribCenter, ribW, u, ribRand, s, rPos.y, invRot);
    uvG.y = (uvG.y - 0.5) * scaleY + 0.5 + offsetY;

    if (splitPx > 0.02) {
      // Prismatic dispersion scales with local cylinder slope so edges split into vivid R/B fringes
      float du = (splitPx / max(ribW, 4.0)) * (1.85 + 1.15 * u * u);
      float dyDisp = (splitPx / max(bandCssSize.y, 1.0)) * 3.5 * u;
      float uR = clamp(u + du, -1.0, 1.0);
      float uB = clamp(u - du, -1.0, 1.0);
      vec2 uvR = refractRibUv(bandCssSize, ribCenter, ribW, uR, ribRand, s, rPos.y, invRot);
      vec2 uvB = refractRibUv(bandCssSize, ribCenter, ribW, uB, ribRand, s, rPos.y, invRot);
      uvR.y = (uvR.y - 0.5) * scaleY + 0.5 + offsetY + dyDisp;
      uvB.y = (uvB.y - 0.5) * scaleY + 0.5 + offsetY - dyDisp;

      float rCh = evalScene(sceneId, uvR, t, lightShift, aspect, scaleY, c0, c1, c2, c3, hasContour, contourCol, seed, softness).r;
      float gCh = evalScene(sceneId, uvG, t, lightShift, aspect, scaleY, c0, c1, c2, c3, hasContour, contourCol, seed, softness).g;
      float bCh = evalScene(sceneId, uvB, t, lightShift, aspect, scaleY, c0, c1, c2, c3, hasContour, contourCol, seed, softness).b;
      col = vec3(rCh, gCh, bCh);
    } else {
      col = evalScene(sceneId, uvG, t, lightShift, aspect, scaleY, c0, c1, c2, c3, hasContour, contourCol, seed, softness);
    }

    // Translucent crystal glass edge lighting: crisp bright ridge on one side, refined dark groove on the other
    float cylThickness = sqrt(max(0.0, 1.0 - u * u));
    float edgeStrength = smoothstep(0.0, 0.35, s) * mix(0.62, 1.0, clamp(s, 0.0, 1.0));

    // Razor-thin specular ridge along left edge of each glass flute
    float lightEdge = exp(-pow((local - 0.085) / 0.042, 2.0));
    // Crisp dark refractive edge on the opposite side (subtle on flat areas, glossy rather than black bars)
    float darkEdge = clamp(
      exp(-pow((local - 0.94) / 0.068, 2.0)) + 0.42 * exp(-pow(local / 0.036, 2.0)),
      0.0,
      1.0
    );

    float luma = dot(col, vec3(0.299, 0.587, 0.114));

    // Gentle 3D cylindrical glass shading across the flute body
    float cylShade = mix(1.0, 0.90 + 0.14 * cylThickness - 0.07 * u, clamp(s, 0.0, 1.0));
    col *= mix(1.0, cylShade, edgeStrength);

    // Groove shadow adapts gently so solid bright fields stay luminous and glowing
    float grooveFactor = mix(0.56, 0.68, clamp(luma * 1.1, 0.0, 1.0));
    col *= mix(1.0, grooveFactor, darkEdge * edgeStrength);

    // Luminous specular highlight: cool crisp glass line on dark charcoal, colored internal caustic on bright glow
    vec3 specularTint = mix(vec3(0.84, 0.87, 0.92), col * 1.45 + vec3(0.22), clamp(luma * 1.35, 0.0, 1.0));
    col += specularTint * (0.14 + 0.24 * luma) * lightEdge * edgeStrength;

    // Subtle secondary glass sheen along the back curve
    float innerSheen = exp(-pow((local - 0.70) / 0.14, 2.0)) * 0.045 * edgeStrength;
    col += (col * 0.4 + vec3(0.12)) * innerSheen;
  }

  // Fine static triangular-PDF film grain (eliminates 8-bit banding, never animates)
  float g1 = hash12(gl_FragCoord.xy + vec2(seed * 17.31, seed * 43.17));
  float g2 = hash12(gl_FragCoord.xy + vec2(seed * 71.83 + 11.0, seed * 23.41 + 7.0));
  float grain = (g1 + g2 - 1.0) * 0.022;
  return clamp(col + grain, 0.0, 1.0);
}
`;

const SINGLE_FRAGMENT = /* glsl */ `${GLSL_FLUTED_CORE}
uniform int u_scene;
uniform vec2 u_cssSize;
uniform float u_ribWidth;
uniform float u_strength;
uniform float u_angle;
uniform float u_softness;
uniform float u_split;
uniform float u_interactive;
uniform float u_reveal;
uniform float u_seed;
uniform float u_hasContour;
uniform vec3 u_c0;
uniform vec3 u_c1;
uniform vec3 u_c2;
uniform vec3 u_c3;
uniform vec3 u_contour;

void main() {
  vec2 lightShift = (u_mouse - 0.5) * u_pointer * u_interactive;
  vec3 col = renderFluted(
    v_uv,
    max(u_cssSize, vec2(1.0)),
    u_scene,
    u_ribWidth,
    u_strength * u_reveal,
    u_angle,
    u_softness,
    u_split,
    u_time,
    lightShift,
    u_c0,
    u_c1,
    u_c2,
    u_c3,
    u_hasContour,
    u_contour,
    u_seed,
    0.0,
    1.0
  );
  fragColor = vec4(col, 1.0);
}
`;

const BANDS_FRAGMENT = /* glsl */ `${GLSL_FLUTED_CORE}
uniform int u_bandCount;
uniform vec2 u_cssSize;
uniform float u_interactive;
uniform float u_reveal;
uniform float u_seed;
uniform vec4 u_bandBounds[${MAX_BANDS}];
uniform vec4 u_bandMeta[${MAX_BANDS}];
uniform vec4 u_bandExtra[${MAX_BANDS}];
uniform vec3 u_bandC0[${MAX_BANDS}];
uniform vec3 u_bandC1[${MAX_BANDS}];
uniform vec3 u_bandC2[${MAX_BANDS}];
uniform vec3 u_bandC3[${MAX_BANDS}];
uniform vec3 u_bandContour[${MAX_BANDS}];

void main() {
  vec2 totalCss = max(u_cssSize, vec2(1.0));
  vec2 lightShift = (u_mouse - 0.5) * u_pointer * u_interactive;
  vec3 col = vec3(0.08);

  for (int i = 0; i < ${MAX_BANDS}; i++) {
    if (i >= u_bandCount) break;
    vec4 bounds = u_bandBounds[i];
    bool inBand = v_uv.y >= bounds.x && (v_uv.y <= bounds.y || i == 0);
    if (inBand) {
      float spanUv = max(bounds.y - bounds.x, 0.0001);
      vec2 bandUv = vec2(v_uv.x, clamp((v_uv.y - bounds.x) / spanUv, 0.0, 1.0));
      vec2 bandCss = vec2(totalCss.x, max(totalCss.y * spanUv, 1.0));
      vec4 meta = u_bandMeta[i];
      vec4 extra = u_bandExtra[i];
      col = renderFluted(
        bandUv,
        bandCss,
        int(meta.x + 0.5),
        meta.y,
        meta.z * u_reveal,
        extra.x,
        extra.y,
        meta.w,
        u_time,
        lightShift,
        u_bandC0[i],
        u_bandC1[i],
        u_bandC2[i],
        u_bandC3[i],
        extra.z,
        u_bandContour[i],
        u_seed + extra.w,
        bounds.z,
        bounds.w
      );
      break;
    }
  }

  fragColor = vec4(col, 1.0);
}
`;

/* ---------------------------------------------------------------------------- shared reveal hook */

function useRevealFactor(hostRef: React.RefObject<HTMLElement | null>, reveal: boolean, paused: boolean) {
  const startRef = useRef<number | null>(null);
  const reducedRef = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedRef.current = mq.matches;
    const onChange = () => {
      reducedRef.current = mq.matches;
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (!reveal) {
      startRef.current = null;
      return;
    }
    const host = hostRef.current;
    if (!host) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting && startRef.current === null) {
          startRef.current = performance.now();
          io.disconnect();
        }
      },
      { threshold: 0.05 },
    );
    io.observe(host);
    return () => io.disconnect();
  }, [hostRef, reveal]);

  return () => {
    if (!reveal || paused || reducedRef.current) return 1;
    if (startRef.current === null) return 0;
    const raw = Math.min(1, Math.max(0, (performance.now() - startRef.current) / 800));
    return 1 - (1 - raw) ** 3;
  };
}

/* ------------------------------------------------------------------------------- FlutedGradient */

/**
 * A luminous procedural gradient seen through vertical (or angled) ribbed glass. Each rib refracts
 * the scene through a cylindrical lens curve, turning soft diagonal contours into crisp glowing
 * saw-teeth with thin light edges, dark grooves, chromatic split and fine static film grain.
 *
 * Decorative canvas (`aria-hidden`); real DOM `children` render above it. Supports reduced motion
 * (single still frame at full rib strength) and a layered CSS fallback without WebGL2.
 */
export function FlutedGradient({
  scene = "wave",
  colors,
  contour,
  ribWidth = 12,
  strength = 0.95,
  angle = 0,
  softness = 0.12,
  split = 1.5,
  speed = 1,
  interactive = true,
  reveal = true,
  seed = 7,
  paused = false,
  children,
  className,
  style,
  ...props
}: FlutedGradientProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const sizeRef = useRef<[number, number]>([640, 360]);

  const palette = useMemo(() => normalizePalette(scene, colors), [scene, colors]);
  const contourSpec = useMemo(() => resolveContour(scene, contour), [scene, contour]);

  const colorsRef = useRef<{ c0: Vec3; c1: Vec3; c2: Vec3; c3: Vec3; contour: Vec3 }>({
    c0: hexToVec3(palette[0]),
    c1: hexToVec3(palette[1]),
    c2: hexToVec3(palette[2]),
    c3: hexToVec3(palette[3]),
    contour: hexToVec3(contourSpec.color),
  });

  useEffect(() => {
    const resolveAll = () => {
      const el = rootRef.current;
      colorsRef.current = {
        c0: parseColor(palette[0], el),
        c1: parseColor(palette[1], el),
        c2: parseColor(palette[2], el),
        c3: parseColor(palette[3], el),
        contour: parseColor(contourSpec.color, el),
      };
    };
    resolveAll();
    const needsThemeWatch = [...palette, contourSpec.color].some((c) => !/^#[\da-f]{3,8}$/i.test(c.trim()));
    return needsThemeWatch ? observeTheme(resolveAll) : undefined;
  }, [palette, contourSpec.color]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const sync = () => {
      sizeRef.current = [Math.max(1, el.clientWidth), Math.max(1, el.clientHeight)];
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const getReveal = useRevealFactor(rootRef, reveal, paused);

  const { ref: shaderRef } = useShaderCanvas<HTMLDivElement>({
    fragmentShader: SINGLE_FRAGMENT,
    renderScale: 1,
    maxDpr: 2,
    speed,
    paused,
    pointer: interactive,
    staticTime: 4.5,
    uniforms: () => ({
      u_scene: SCENE_ID[scene],
      u_cssSize: sizeRef.current,
      u_ribWidth: ribWidth,
      u_strength: strength,
      u_angle: (angle * Math.PI) / 180,
      u_softness: softness,
      u_split: Math.min(3, Math.max(0, split)),
      u_interactive: interactive ? 1 : 0,
      u_reveal: getReveal(),
      u_seed: seed,
      u_hasContour: contourSpec.enabled ? 1 : 0,
      u_c0: colorsRef.current.c0,
      u_c1: colorsRef.current.c1,
      u_c2: colorsRef.current.c2,
      u_c3: colorsRef.current.c3,
      u_contour: colorsRef.current.contour,
    }),
  });

  const fallbackStyle = useMemo(
    () => buildFallbackStyle(scene, palette, contourSpec, strength > 0, ribWidth, strength, angle),
    [scene, palette, contourSpec, ribWidth, strength, angle],
  );

  return (
    <div
      ref={rootRef}
      className={cn("relative isolate min-h-64 w-full overflow-hidden", className)}
      style={{ ...fallbackStyle, ...style }}
      {...props}
    >
      <div ref={shaderRef} aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10" />
      {children}
    </div>
  );
}

/* ---------------------------------------------------------------------------------- FlutedBands */

/**
 * Stacks up to 8 plain or fluted-glass bands of arbitrary heights rendered by a single shared
 * WebGL2 canvas (one GPU context). Each band can choose its own scene, palette, crop and rib
 * parameters while hosting real DOM typography on top.
 */
export function FlutedBands({
  bands = DEFAULT_BANDS,
  ribWidth = 8,
  strength = 1.0,
  angle = 0,
  softness = 0.12,
  split = 1.3,
  speed = 1,
  interactive = true,
  reveal = true,
  seed = 7,
  paused = false,
  className,
  style,
  ...props
}: FlutedBandsProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const bandRefs = useRef<(HTMLDivElement | null)[]>([]);
  const sizeRef = useRef<[number, number]>([600, 760]);

  const activeBands = useMemo(() => bands.slice(0, MAX_BANDS), [bands]);

  const buffersRef = useRef({
    bounds: new Float32Array(MAX_BANDS * 4),
    meta: new Float32Array(MAX_BANDS * 4),
    extra: new Float32Array(MAX_BANDS * 4),
    c0: new Float32Array(MAX_BANDS * 3),
    c1: new Float32Array(MAX_BANDS * 3),
    c2: new Float32Array(MAX_BANDS * 3),
    c3: new Float32Array(MAX_BANDS * 3),
    contour: new Float32Array(MAX_BANDS * 3),
  });

  useEffect(() => {
    const resolveBands = () => {
      const el = rootRef.current;
      const b = buffersRef.current;
      for (let i = 0; i < activeBands.length; i++) {
        const band = activeBands[i];
        const scene = band.scene ?? "wave";
        const palette = normalizePalette(scene, band.colors);
        const contourSpec = resolveContour(scene, band.contour);
        const isRibbed = band.ribbed ?? true;

        b.meta[i * 4 + 0] = SCENE_ID[scene];
        b.meta[i * 4 + 1] = band.ribWidth ?? ribWidth;
        b.meta[i * 4 + 2] = isRibbed ? (band.strength ?? strength) : 0;
        b.meta[i * 4 + 3] = Math.min(3, Math.max(0, band.split ?? split));

        b.extra[i * 4 + 0] = ((band.angle ?? angle) * Math.PI) / 180;
        b.extra[i * 4 + 1] = band.softness ?? softness;
        b.extra[i * 4 + 2] = contourSpec.enabled ? 1 : 0;
        b.extra[i * 4 + 3] = i * 3.7;

        b.bounds[i * 4 + 2] = band.offsetY ?? 0;
        b.bounds[i * 4 + 3] = band.scaleY ?? 1;

        const rgb0 = parseColor(palette[0], el);
        const rgb1 = parseColor(palette[1], el);
        const rgb2 = parseColor(palette[2], el);
        const rgb3 = parseColor(palette[3], el);
        const rgbC = parseColor(contourSpec.color, el);
        for (let k = 0; k < 3; k++) {
          b.c0[i * 3 + k] = rgb0[k];
          b.c1[i * 3 + k] = rgb1[k];
          b.c2[i * 3 + k] = rgb2[k];
          b.c3[i * 3 + k] = rgb3[k];
          b.contour[i * 3 + k] = rgbC[k];
        }
      }
    };
    resolveBands();
    const needsThemeWatch = activeBands.some((band) => {
      const list = [...(band.colors ?? []), typeof band.contour === "string" ? band.contour : ""];
      return list.some((c) => c && !/^#[\da-f]{3,8}$/i.test(c.trim()));
    });
    return needsThemeWatch ? observeTheme(resolveBands) : undefined;
  }, [activeBands, ribWidth, strength, angle, softness, split]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const syncLayout = () => {
      const totalW = Math.max(1, root.clientWidth);
      const totalH = Math.max(1, root.clientHeight);
      sizeRef.current = [totalW, totalH];
      const bounds = buffersRef.current.bounds;
      for (let i = 0; i < activeBands.length; i++) {
        const row = bandRefs.current[i];
        if (!row) continue;
        const topFrac = row.offsetTop / totalH;
        const botFrac = (row.offsetTop + row.offsetHeight) / totalH;
        bounds[i * 4 + 0] = Math.max(0, 1 - botFrac);
        bounds[i * 4 + 1] = Math.min(1, 1 - topFrac);
      }
    };
    syncLayout();
    const ro = new ResizeObserver(syncLayout);
    ro.observe(root);
    for (let i = 0; i < activeBands.length; i++) {
      const row = bandRefs.current[i];
      if (row) ro.observe(row);
    }
    return () => ro.disconnect();
  }, [activeBands]);

  const getReveal = useRevealFactor(rootRef, reveal, paused);

  const { ref: shaderRef } = useShaderCanvas<HTMLDivElement>({
    fragmentShader: BANDS_FRAGMENT,
    renderScale: 1,
    maxDpr: 2,
    speed,
    paused,
    pointer: interactive,
    staticTime: 4.5,
    uniforms: () => ({
      u_bandCount: activeBands.length,
      u_cssSize: sizeRef.current,
      u_interactive: interactive ? 1 : 0,
      u_reveal: getReveal(),
      u_seed: seed,
      u_bandBounds: buffersRef.current.bounds,
      u_bandMeta: buffersRef.current.meta,
      u_bandExtra: buffersRef.current.extra,
      u_bandC0: buffersRef.current.c0,
      u_bandC1: buffersRef.current.c1,
      u_bandC2: buffersRef.current.c2,
      u_bandC3: buffersRef.current.c3,
      u_bandContour: buffersRef.current.contour,
    }),
  });

  return (
    <div
      ref={rootRef}
      className={cn("relative isolate flex w-full flex-col overflow-hidden", className)}
      style={style}
      {...props}
    >
      {/* Single shared WebGL2 canvas sits at -z-10, above per-band -z-20 CSS fallbacks and below +z-10 DOM text */}
      <div ref={shaderRef} aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10" />
      {activeBands.map((band, idx) => {
        const scene = band.scene ?? "wave";
        const palette = normalizePalette(scene, band.colors);
        const contourSpec = resolveContour(scene, band.contour);
        const isRibbed = band.ribbed ?? true;
        const fallbackStyle = buildFallbackStyle(
          scene,
          palette,
          contourSpec,
          isRibbed,
          band.ribWidth ?? ribWidth,
          isRibbed ? (band.strength ?? strength) : 0,
          band.angle ?? angle,
          band.offsetY ?? 0,
        );
        return (
          <div
            key={band.id}
            ref={(node) => {
              bandRefs.current[idx] = node;
            }}
            className="relative w-full"
            style={band.height ? { height: band.height } : undefined}
          >
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-20" style={fallbackStyle} />
            <div className={cn("relative z-10 w-full", band.className)}>{band.children}</div>
          </div>
        );
      })}
    </div>
  );
}
