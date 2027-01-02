"use client";

import type { ComponentProps, PointerEvent } from "react";
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import { cn } from "@/lib/utils";
import { SurfaceLight, type SurfaceFinish } from "@/lib/webgl/surface-light";

export interface TiltCardProps
  extends Omit<ComponentProps<"div">, "onAnimationStart" | "onDrag" | "onDragStart" | "onDragEnd"> {
  /** Tilt in degrees at the card's edges. @default 10 */
  maxTilt?: number;
  /** Perspective distance in px; smaller is more dramatic. @default 900 */
  perspective?: number;
  /** Scale while the pointer is over the card. @default 1.02 */
  hoverScale?: number;
  /** Light the card: reflections slide across it and its edges catch the light as it tilts. @default true */
  glare?: boolean;
  /** Strength of the light, from 0 to 0.5. @default 0.3 */
  glareOpacity?: number;
  /** What the surface is made of. @default "gloss" */
  finish?: SurfaceFinish;
}

const FOLLOW = { stiffness: 260, damping: 24, mass: 0.6 };

export function TiltCard({
  maxTilt = 10,
  perspective = 900,
  hoverScale = 1.02,
  glare = true,
  glareOpacity = 0.3,
  finish = "gloss",
  className,
  style,
  children,
  onPointerMove,
  onPointerLeave,
  ...props
}: TiltCardProps) {
  const reduceMotion = useReducedMotion();
  // Pointer position over the card, from -0.5 to 0.5 on each axis.
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const hover = useMotionValue(0);
  const x = useSpring(px, FOLLOW);
  const y = useSpring(py, FOLLOW);
  const h = useSpring(hover, FOLLOW);
  const rotateY = useTransform(x, (v) => v * maxTilt * 2);
  const rotateX = useTransform(y, (v) => -v * maxTilt * 2);
  const scale = useTransform(h, (v) => 1 + (hoverScale - 1) * v);

  const handleMove = (event: PointerEvent<HTMLDivElement>) => {
    onPointerMove?.(event);
    if (reduceMotion || event.pointerType !== "mouse") return;
    const card = event.currentTarget;
    // The bounding box's center doesn't move while the card tilts, and offset sizes ignore transforms,
    // so the mapping stays stable mid-tilt.
    const rect = card.getBoundingClientRect();
    px.set(Math.max(-0.5, Math.min(0.5, (event.clientX - (rect.left + rect.width / 2)) / card.offsetWidth)));
    py.set(Math.max(-0.5, Math.min(0.5, (event.clientY - (rect.top + rect.height / 2)) / card.offsetHeight)));
    hover.set(1);
  };

  const handleLeave = (event: PointerEvent<HTMLDivElement>) => {
    onPointerLeave?.(event);
    px.set(0);
    py.set(0);
    hover.set(0);
  };

  return (
    <motion.div
      className={cn("relative [transform-style:preserve-3d]", className)}
      style={{ ...style, transformPerspective: perspective, rotateX, rotateY, scale }}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      {...props}
    >
      {children}
      {/* Studio light on the card's own surface; under reduced motion the card rests, still lit. */}
      {glare ? <SurfaceLight rotateX={rotateX} rotateY={rotateY} finish={finish} perspective={perspective} strength={Math.min(1.4, glareOpacity / 0.3)} className="rounded-[inherit]" /> : null}
    </motion.div>
  );
}
