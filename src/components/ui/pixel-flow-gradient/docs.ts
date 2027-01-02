import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { useRef } from "react";
import { PixelFlowGradient } from "@/components/ui/pixel-flow-gradient/pixel-flow-gradient";

// Square looping tile (default look is "strata").
<PixelFlowGradient look="strata" className="aspect-square rounded-xl" />

// Valley hero that carves a calm clear pocket around a prompt card.
const boxRef = useRef<HTMLDivElement>(null);
<PixelFlowGradient look="valley" loop={20} clear={boxRef} className="min-h-[540px] rounded-2xl">
  <div ref={boxRef} className="rounded-xl bg-card p-4">
    Your hero controls stay on calm ground.
  </div>
</PixelFlowGradient>`,
  a11y: [
    "The WebGL canvas and its 2D fallback are decorative and marked aria-hidden so screen readers focus on real DOM children.",
    "Use the calm prop (softened contrast, no drops) or a solid card surface whenever text sits over the gradient so contrast remains at least 4.5:1.",
    "In valley mode, pass a ref to clear so pixels carve away cleanly behind foreground content.",
    "Under prefers-reduced-motion, the shader draws a single still frame at progress 0.1 without animating.",
  ],
  notes: [
    "Five looks share one single-pass WebGL2 fragment shader in src/lib/pixel-flow/shader.glsl.ts: strata (stepped color layers with drop events), ember (heat-driven round dots), dune (seamed square tiles with wandering warm light), cells (clumping round dots with bright cores) and valley (corner-hugging pixel amphitheater).",
    "All noise orbits travel on closed circular paths in noise space, making phase 0 and phase 1 identical for a seamless loop at any duration (5 s default, 20 s recommended for large backgrounds).",
    "Clicking or tapping adds an opposing drop at the pointer (up to 3 active simultaneously) that opens, drags along the field and breaks into loose pixels.",
    "Cells automatically scale 20% larger on viewports narrower than 640 px or on coarse pointers. Offscreen surfaces release their WebGL context while preserving the loop clock.",
    "When WebGL2 is unavailable or running on a software renderer, a pure TypeScript twin in src/lib/pixel-flow/field.ts paints the matching frame onto a 2D canvas.",
  ],
};
