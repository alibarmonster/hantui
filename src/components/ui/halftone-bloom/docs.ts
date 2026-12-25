import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { HalftoneBloom, SelectionFrame } from "@/components/ui/halftone-bloom/halftone-bloom";

<SelectionFrame>
  <HalftoneBloom variant="flower" petals={6} className="min-h-[420px] grid place-items-center">
    <div className="relative z-10 border border-border bg-background px-6 py-3 text-center">
      <p className="text-lg font-medium">Nimbra</p>
      <p className="font-mono text-xs text-muted-foreground">v 2.0</p>
    </div>
  </HalftoneBloom>
</SelectionFrame>`,
  a11y: [
    "The WebGL2 canvas and 2D fallback canvas are strictly decorative (aria-hidden); all labels, cards and controls passed via children stay in real DOM.",
    "Give any text overlaid on the bloom a solid paper backing (such as bg-background or bg-card) so foreground copy clears 4.5:1 contrast across all halftone densities.",
    "Touch drags push the field via passive pointer listeners so vertical page scrolling is never blocked on mobile.",
    "Under prefers-reduced-motion, the bloom shows a single static frame at its most open pose, and updating variant or progress redraws that frame immediately.",
  ],
  notes: [
    "Single-pass WebGL2 fragment shader powered by useShaderCanvas, GLSL_NOISE and GLSL_HALFTONE. The density field is evaluated once per screen-locked cell center so dots switch cleanly on and off across three tiers (small dots, touching checker, solid ink with paper holes) without sliding.",
    "The flower and field variants combine two counter-drifting polar fBm domain-warped petal layers with gradient-based fold darkening and detached fringe spray; the ring variant renders a faster-turning torn annulus with a clean center hole and one sweeping dark arc.",
    "Pointer wakes are tracked in a 16-slot uniform ring buffer inside the same single pass, pushing cells outward within 120 CSS px and healing smoothly over 1.2 s without a second render pass or per-frame React state.",
    "When WebGL2 is unavailable (or on software rendering), a 2D canvas renders the matching TypeScript density function once through halftoneCoverage so the fallback matches the shader's cell geometry and silhouette.",
    "SelectionFrame is exported independently and wraps any content in a hairline border with 8 round handles and 12 px corner guide extensions contained inside its own padding.",
  ],
};
