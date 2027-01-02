import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { VoxelGardenLayers } from "@/components/ui/voxel-garden-layers/voxel-garden-layers";

<VoxelGardenLayers
  palette="bright"
  defaultTraceId="summer-trip"
/>

// Custom layers with health values
<VoxelGardenLayers
  palette="soft"
  layers={[
    { id: "good-days", kind: "lawn", label: "Good days", description: "Calm months that bloom." },
    { id: "savings", kind: "cubes", label: "Savings", description: "Buckets stacked from surpluses." },
    { id: "habits", kind: "stairs", label: "Habits", description: "Weekly transfer steps.", health: 0.7 },
    { id: "receipts", kind: "sheets", label: "Receipts", description: "Every slip kept sorted.", health: 0.5 },
    { id: "rooms", kind: "beds", label: "Rooms", description: "One bed per household fund." },
  ]}
/>`,
  a11y: [
    "The isometric voxel drawing is marked aria-hidden; every layer is exposed through a real ordered list of buttons with aria-expanded and 44 px minimum touch height.",
    "Flower traces are selectable via dedicated toggle buttons with aria-pressed and describe the full dependency path in visible text as well as a polite live region.",
    "Pressing Escape collapses an expanded layer and returns focus to its button, or clears an active trace.",
    "Under prefers-reduced-motion, all slabs and flowers render in their settled resting state immediately and trace paths appear without travel.",
  ],
  notes: [
    "Built on src/lib/iso-solid.ts with geometry helpers in src/lib/voxel-garden/scene.ts. The default five-layer stack emits 297 isometric SVG polygons in total.",
    "On entering view, slabs drop in from above lowest-first at 140 ms intervals, followed by flower stems rising and petals appearing cube by cube.",
    "Hovering, focusing, or expanding any layer slides it 32 px forward and lifts upper layers to make room while animating its internal pieces (turning sheets, rising cubes, stepping stair highlights, and swaying blooms) inside a single rAF loop with zero React re-renders per frame.",
    "Choosing a flower draws a thin trace beam downward through the vertical gaps at 160 ms per layer, linking the top bloom to the shared highlight cube and bed.",
    "Layers with health below 1 fade and desaturate smoothly, causing flowers whose traces depend on them to droop.",
    "Containers narrower than 640 px keep the full-width isometric stack on top and flow the ordered layer list cleanly below it.",
  ],
};
