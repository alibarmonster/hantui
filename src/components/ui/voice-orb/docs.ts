import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { VoiceOrb } from "@/components/ui/voice-orb/voice-orb";

// Give it a microphone stream…
const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
<VoiceOrb state="listening" stream={stream} />

// …or a level you measure yourself (0–1)
<VoiceOrb state="speaking" level={outputLevel} />`,
  a11y: [
    "Exposed as an image named with the current state (“Voice assistant: listening”). Pair it with visible text or controls for the state.",
    "With reduced motion enabled, the orb doesn't wobble on its own; it only swells with the audio level.",
  ],
  notes: [
    "A glass ball drawn in WebGL2 (src/lib/webgl/glass-orb.glsl.ts) with your three colors moving inside it. The level swells it and ripples its skin; an SVG blob stands in without WebGL2.",
    "The blob is a smooth closed curve whose wobble grows with the level; the whole orb swells and its glow brightens as the level rises.",
    "With `stream`, the level is measured with a Web Audio analyser. Requesting the microphone is up to you, so the browser's permission prompt stays under your control.",
    "The shape is redrawn every frame directly in the DOM (no React re-renders) by a single loop that also reads the analyser. The loop pauses while the orb is offscreen, so a live stream isn't measured there.",
  ],
};
