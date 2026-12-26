import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { useRef } from "react";
import { ArrowFlockField } from "@/components/ui/arrow-flock-field/arrow-flock-field";

export function Hero() {
  const headlineRef = useRef<HTMLDivElement>(null);

  return (
    <ArrowFlockField path="wave" clear={headlineRef} className="min-h-[34rem] bg-background">
      <div ref={headlineRef} className="mx-auto max-w-xl px-6 pt-16 text-center">
        <h2 className="text-4xl font-semibold tracking-tight">
          Every voice, flying the same <em className="font-serif font-normal italic">way</em>
        </h2>
      </div>
    </ArrowFlockField>
  );
}`,
  a11y: [
    "The WebGL2 canvas and 2D fallback canvas are decorative (aria-hidden) and use pointer-events-none so headlines, links and cards placed in children remain fully keyboard-accessible and selectable.",
    "Pass a ref to clear around overlaid text blocks so the flock softly parts and feathers away from letters, keeping foreground copy readable at 4.5:1 or higher.",
    "Pointer tracking and click scatter use passive listeners with no touch-action locks, so vertical touch scrolling on mobile stays uninterrupted.",
    "Under prefers-reduced-motion, the animation loop sleeps on a single still frame; changing path, gather, color or theme redraws that static frame immediately.",
  ],
  notes: [
    "Powered by usePointsCanvas with all static per-arrow seeds uploaded once into a VAO and zero per-frame buffer uploads. Arrow positions, braided sheet twists, clear-zone deflection, target arrival, pointer splitting and click bursts are evaluated purely in the vertex shader.",
    "The fragment shader cuts out a sharp, anti-aliased notched arrowhead using an exact symmetric two-segment SDF rotated to each arrow's local flight heading.",
    "To preserve browser WebGL context limits on shader-heavy pages, the GPU layer mounts only while near the viewport (IntersectionObserver with 160 px margin) and releases its context when scrolled away.",
    "Automatically caps arrow density to 3,500 on phones (coarse pointer or narrow viewport) and 3,000 on software WebGL renderers. When WebGL2 is unavailable or context is lost, a 2D canvas draws a matching 1,500-arrow still frame from the shared pure math module in src/lib/arrow-flock/flock.ts.",
    "Set gather from 0 (loose swirling cloud) to 1 (tight twisted ribbon) to animate convergence on scroll or state changes, or pass target to funnel the stream smoothly into a card where arrows fade on arrival.",
  ],
};
