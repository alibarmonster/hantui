"use client";

import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { hexToVec3 } from "@/lib/color";
import { GLASS_ORB_FRAGMENT } from "@/lib/webgl/glass-orb.glsl";
import { useShaderCanvas } from "@/lib/webgl/use-shader-canvas";

export type OrbState = "idle" | "listening" | "thinking" | "speaking";

export interface GlowOrbProps extends Omit<ComponentProps<"div">, "children"> {
  /** Assistant state; each one moves at its own pace. @default "idle" */
  state?: OrbState;
  /** Audio level from 0 to 1, e.g. microphone or speech volume. Swells the orb. @default 0 */
  level?: number;
  /** Color of the light inside the glass. @default "#93C5FD" */
  innerColor?: string;
  /** Color of the glass and its glow. @default "#6366F1" */
  outerColor?: string;
  /** Accessible label; announced with the state. @default "Assistant" */
  label?: string;
  /** Freeze on the current frame. @default false */
  paused?: boolean;
}

const ACTIVITY: Record<OrbState, number> = { idle: 0.55, listening: 1, thinking: 1.9, speaking: 1.3 };

export function GlowOrb({
  state = "idle",
  level = 0,
  innerColor = "#93C5FD",
  outerColor = "#6366F1",
  label = "Assistant",
  paused = false,
  className,
  style,
  ...props
}: GlowOrbProps) {
  const inner = hexToVec3(innerColor);
  const outer = hexToVec3(outerColor);
  const middle = inner.map((channel, i) => channel * 0.35 + outer[i] * 0.65);
  const { ref, status } = useShaderCanvas<HTMLDivElement>({
    fragmentShader: GLASS_ORB_FRAGMENT,
    maxDpr: 2,
    speed: ACTIVITY[state],
    paused,
    staticTime: 3,
    uniforms: {
      u_inner: inner,
      u_middle: middle,
      u_outer: outer,
      u_size: 0.3,
      u_wobble: 0.012 + Math.min(1, Math.max(0, level)) * 0.03,
      u_glow: 0.55,
      u_level: Math.min(1, Math.max(0, level)),
      u_activity: 1,
    },
  });
  return (
    <div
      role="img"
      aria-label={`${label}, ${state}`}
      className={cn("relative isolate aspect-square w-48 overflow-hidden", className)}
      style={{
        // Stands in for the glass until the shader runs, and wherever WebGL2 doesn't.
        background: status === "running" || status === "static" ? undefined : `radial-gradient(circle at 42% 40%, ${innerColor}, ${outerColor} 26%, color-mix(in oklab, ${outerColor} 25%, transparent) 30%, transparent 46%)`,
        ...style,
      }}
      {...props}
    >
      <div ref={ref} aria-hidden="true" className="absolute inset-0 -z-10" />
    </div>
  );
}
