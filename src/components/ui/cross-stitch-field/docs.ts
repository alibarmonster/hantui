import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { useRef } from "react";
import { CrossStitchField } from "@/components/ui/cross-stitch-field/cross-stitch-field";

// Embroidered valley hero with a clear pocket around your prompt box.
const boxRef = useRef<HTMLDivElement>(null);
<CrossStitchField mode="field" shape="valley" clear={boxRef} className="min-h-[480px] rounded-2xl">
  <div ref={boxRef} className="rounded-xl bg-card p-4">Your hero controls</div>
</CrossStitchField>

// Stitched progress meter (12 of 60 filled).
<CrossStitchField mode="meter" value={12} total={60} label="12 minutes now, 48 back" />

// Stacked stitch bars and wordmark (use · to mark mobile syllable breaks).
<CrossStitchField mode="bars" data={[{ label: "Mon", value: 18 }, { label: "Tue", value: 34 }]} />
<CrossStitchField mode="word" text="Bright·loom" />`,
  a11y: [
    "In field mode the shader canvas and its 2D fallback are decorative and marked aria-hidden; pass clear to keep stitches away from foreground text.",
    "Meter mode exposes role=\"meter\" with aria-valuemin, aria-valuemax, aria-valuenow and a screen-reader summary.",
    "Bars mode exposes role=\"img\" and a visually hidden list containing every bar label and value.",
    "Word mode renders the real text in an sr-only span so screen readers announce the word directly.",
    "Under prefers-reduced-motion, all modes render their finished stitching immediately without sewing animation or pointer twist.",
  ],
  notes: [
    "Field mode runs a single-pass WebGL2 fragment shader (src/lib/cross-stitch/shader.glsl.ts) where each × is an analytical signed distance function of two crossed diagonal bars matching MARK_ID.cross in src/lib/dot-grid/paint.ts.",
    "Meter, bars, word and gather modes run on src/lib/dot-grid with mark=\"cross\" and share the exact same resolved palette, Aida cloth weave and cell pitch (12 px desktop, 10 px below 640 px) so every mode matches.",
    "Stitches sew in row by row as two strokes, first / then \\, over 1.4 s. Updating value, data or text unpicks changed rows and re-sews the new stitches cleanly even if interrupted halfway.",
    "Moving the pointer pulls stitches within 92 px slightly upward and rotates them 45 degrees into + marks before easing them back.",
    "Loose rim stitches blink calmly below 0.5 Hz, with 2% rendered in the accent thread. A TypeScript 2D twin provides a matching static fallback when WebGL2 is unavailable.",
  ],
};
