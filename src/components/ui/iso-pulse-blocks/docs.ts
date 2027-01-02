import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { IsoPulseBlocks } from "@/components/ui/iso-pulse-blocks/iso-pulse-blocks";

// Rising step blocks with an approval gate
<IsoPulseBlocks
  scene="steps"
  approve
  approved={approved}
  onApprove={() => setApproved(true)}
/>

// Wired hub cube fed by floor tool icons
<IsoPulseBlocks
  scene="hub"
  sources={[
    { id: "calendar", icon: "calendar", label: "Calendar", connected: true },
    { id: "mail", icon: "mail", label: "Inbox", connected: true },
    { id: "notes", icon: "notes", label: "Notes", connected: false },
  ]}
/>`,
  a11y: [
    "The isometric SVG is decorative and marked aria-hidden so screen readers never wade through polygon geometry.",
    "Every labeled block in steps and every tool source in hub is mirrored in a visually hidden list outside the SVG, including approval or connection status.",
    "When approve or onApprove is provided, a real button with a 44 px minimum hit area sits beside the block and announces state changes once through a polite live region.",
    "Under prefers-reduced-motion, the rAF loop stops and the diagram renders a still frame of the current active, progress, or approved state.",
  ],
  notes: [
    "Built on src/lib/iso-solid.ts, sharing the exact orthographic camera projection of iso-line.ts. Renders at most 40 blocks and mutates only three SVG polygons per moving block inside a single rAF loop with zero React re-renders per frame.",
    "In steps, hovering a block lifts it by 10 px via spring physics and projects its label flat onto the top face in matching isometric perspective. Floor tiles sit flush at z = 0 and fade softly into the stage through a radial SVG mask.",
    "In hub, connected sources send a light streak along the floor grid lines and straight up a vertical edge of the wire cube; when the signal reaches the corner knob, the knob swells and the six perspective dots on the front-left face advance one step. Disconnected sources render dashed paths.",
    "Narrow containers under 460 px automatically crop to the 9 core tiles around the accent block (steps) or the hub cube and primary sources (hub).",
    "Loops pause automatically when offscreen (IntersectionObserver), when the tab is hidden, or once all springs settle.",
  ],
};
