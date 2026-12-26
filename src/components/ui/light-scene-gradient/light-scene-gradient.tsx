"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode, type RefObject } from "react";
import { cn } from "@/lib/utils";
import { hexToRgb, mixOklch } from "@/lib/color";
import { arc } from "@/lib/light-scenes/arc.glsl";
import { aurora } from "@/lib/light-scenes/aurora.glsl";
import { brush } from "@/lib/light-scenes/brush.glsl";
import { LIGHT_RAMP_SIZE, lightSceneShader, type LightScene } from "@/lib/light-scenes/common.glsl";
import { dusk } from "@/lib/light-scenes/dusk.glsl";
import { haze } from "@/lib/light-scenes/haze.glsl";
import { horizon } from "@/lib/light-scenes/horizon.glsl";
import { lava } from "@/lib/light-scenes/lava.glsl";
import { silk } from "@/lib/light-scenes/silk.glsl";
import { paperGrain } from "@/lib/paper-grain";
import { contrastRatio, specimenPalette } from "@/lib/specimen-palettes";
import { useShaderCanvas } from "@/lib/webgl/use-shader-canvas";

const SCENES = { horizon, silk, lava, haze, aurora, arc, brush, dusk } satisfies Record<string, LightScene>;

/** The eight light situations. */
export type LightSceneId = keyof typeof SCENES;

/** Five hex colors in the order a scene reads them, base first. */
export type LightSceneStops = readonly [string, string, string, string, string];

/** Every scene id, in display order. */
export const lightSceneIds = Object.keys(SCENES) as LightSceneId[];

/** The default five colors of a scene, for swatches beside it. */
export const lightSceneColors = (scene: LightSceneId): LightSceneStops => SCENES[scene].colors;

const SHADERS = Object.fromEntries(Object.entries(SCENES).map(([id, scene]) => [id, lightSceneShader(scene)])) as Record<LightSceneId, string>;

export interface LightSceneGradientProps extends Omit<ComponentProps<"div">, "children"> {
  /** Which light situation to draw. @default "horizon" */
  scene?: LightSceneId;
  /** Five hex colors, base first. Wins over `palette`. Defaults to the scene's own. */
  colors?: LightSceneStops;
  /** Id of a specimen palette; its five roles are used from darkest to lightest. */
  palette?: string;
  /** Film grain amount, 0 to 1, strongest in the mid tones. @default 0.5 */
  grain?: number;
  /** Move the grain at 12 frames a second. @default false */
  grainMotion?: boolean;
  /** Speed of the slow movement; 0 holds the light still. @default 1 */
  speed?: number;
  /** Main change of the scene, 0 to 1: the sunrise, the folds sliding, the line rising. @default 0.5 */
  progress?: number;
  /** Shift the light toward the pointer by at most 3% of the size. @default true */
  interactive?: boolean;
  /** Shade behind text at the top or bottom so it reaches 4.5:1 over any color. @default "none" */
  scrim?: "top" | "bottom" | "none";
  /** Seed for noise, stars and grain. @default 1 */
  seed?: number;
  /** Freeze the current frame. @default false */
  paused?: boolean;
  /** Real content above the light. Its text color follows the scene. */
  children?: ReactNode;
}

/** The five stops plus three OKLCH mixes between each pair, as the shader's vec3 array. */
function buildRamp(colors: readonly string[]): Float32Array {
  const ramp = new Float32Array(LIGHT_RAMP_SIZE * 3);
  for (let i = 0; i < LIGHT_RAMP_SIZE; i++) {
    const from = Math.min(Math.floor(i / 4), 3);
    const rgb = mixOklch(hexToRgb(colors[from]), hexToRgb(colors[from + 1]), i / 4 - from);
    ramp.set([rgb[0] / 255, rgb[1] / 255, rgb[2] / 255], i * 3);
  }
  return ramp;
}

function paletteStops(id: string): LightSceneStops {
  const { background, surface, primary, accent, text } = specimenPalette(id);
  const [a, b, c, d, e] = [background, surface, primary, accent, text].sort((x, y) => contrastRatio(x, "#000000") - contrastRatio(y, "#000000"));
  return [a, b, c, d, e];
}

interface LightCanvasProps {
  /** Scene to draw. */
  scene: LightSceneId;
  /** Color ramp for the shader. */
  ramp: Float32Array;
  /** Clock multiplier. */
  speed: number;
  /** Freeze the frame. */
  paused: boolean;
  /** Follow the pointer. */
  interactive: boolean;
  /** Main change, 0 to 1. */
  progress: number;
  /** Noise seed. */
  seed: number;
  /** Called on every drawn frame. */
  onFrame: () => void;
}

/** Holds the WebGL context. It is only mounted near the viewport, so unmounting frees it. */
function LightCanvas({ scene, ramp, speed, paused, interactive, progress, seed, onFrame }: LightCanvasProps) {
  // Only ever rendered on the client. Phones draw at half resolution; the grain layer stays sharp.
  // Scenes with stars keep full resolution, where half would swell every star into a blob.
  const [coarse] = useState(() => window.matchMedia("(pointer: coarse)").matches);
  const { ref } = useShaderCanvas<HTMLDivElement>({
    fragmentShader: SHADERS[scene],
    speed,
    paused,
    pointer: interactive,
    renderScale: coarse && scene !== "horizon" && scene !== "aurora" ? 0.5 : 1,
    staticTime: 0,
    uniforms: () => {
      onFrame();
      return { u_ramp: ramp, u_progress: progress, u_seed: seed % 97, u_interactive: interactive ? 1 : 0 };
    },
  });
  return <div ref={ref} className="absolute inset-0" />;
}

function useNearViewport(ref: RefObject<HTMLElement | null>) {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver((entries) => setNear(entries[entries.length - 1].isIntersecting), { rootMargin: "160px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return near;
}

const SCRIM = {
  light: "0,0,0",
  dark: "255,255,255",
};

/**
 * Gradients that look like photographs of light: a sunrise on a planet's edge, silk, heat, aurora,
 * all made from math and all grainy. Decorative; real content goes in `children`.
 *
 * ```tsx
 * <LightSceneGradient scene="horizon" scrim="top" className="min-h-96">
 *   <h2 className="p-8 text-4xl">Morning, everywhere.</h2>
 * </LightSceneGradient>
 * ```
 */
export function LightSceneGradient({
  scene = "horizon",
  colors,
  palette,
  grain = 0.5,
  grainMotion = false,
  speed = 1,
  progress = 0.5,
  interactive = true,
  scrim = "none",
  seed = 1,
  paused = false,
  children,
  className,
  style,
  ...props
}: LightSceneGradientProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const grainRef = useRef<HTMLDivElement>(null);
  const near = useNearViewport(rootRef);

  // Compare by value, so an inline `colors` array does not rebuild the ramp on every render.
  const key = (colors ?? (palette ? paletteStops(palette) : SCENES[scene].colors)).join(" ");
  const { stops, ramp, tone } = useMemo(() => {
    const list = key.split(" ");
    const lightness = list.reduce((sum, color) => sum + contrastRatio(color, "#000000"), 0) / list.length;
    // 10 is about the middle of black-to-white contrast: above it the scene reads as pale.
    return { stops: list, ramp: buildRamp(list), tone: lightness > 10 ? ("dark" as const) : ("light" as const) };
  }, [key]);

  const tile = useMemo(() => paperGrain({ seed, opacity: 1 }), [seed]);

  const moveGrain = useCallback(() => {
    const layer = grainRef.current;
    if (!layer) return;
    const frame = grainMotion ? Math.floor(performance.now() / (1000 / 12)) % 16 : 0;
    const transform = `translate(${(frame * 37) % 64}px, ${(frame * 23) % 64}px)`;
    if (layer.style.transform !== transform) layer.style.transform = transform;
  }, [grainMotion]);

  const shade = SCRIM[tone];

  return (
    <div
      ref={rootRef}
      className={cn("relative isolate min-h-64 w-full overflow-hidden", tone === "light" ? "text-white" : "text-neutral-950", className)}
      style={{ background: SCENES[scene].fallback(stops), ...style }}
      {...props}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        {near && (
          <LightCanvas
            scene={scene}
            ramp={ramp}
            speed={speed}
            paused={paused}
            interactive={interactive}
            progress={Math.min(1, Math.max(0, progress))}
            seed={seed}
            onFrame={moveGrain}
          />
        )}
        {grain > 0 && (
          <div
            ref={grainRef}
            className="absolute -inset-16 mix-blend-overlay"
            style={{ backgroundImage: `url("${tile}")`, opacity: Math.round(Math.min(1, grain) * 90) / 100 }}
          />
        )}
        {scrim !== "none" && (
          <div
            className="absolute inset-0"
            style={{ background: `linear-gradient(${scrim === "top" ? "180deg" : "0deg"}, rgba(${shade},0.62) 0%, rgba(${shade},0.58) 30%, rgba(${shade},0) 58%)` }}
          />
        )}
      </div>
      {children}
    </div>
  );
}
