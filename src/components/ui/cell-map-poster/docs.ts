import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { CellMapPoster, PosterStrip } from "@/components/ui/cell-map-poster/cell-map-poster";

// Standalone poster with built-in sample data
<CellMapPoster />

// Set of posters aligned across every row via CSS subgrid
<PosterStrip
  posters={[
    {
      index: "01",
      total: "02",
      category: "NOISE",
      title: "Hear where the street stays loud",
      description: "Overnight microphone readings across 40-meter blocks.",
      tone: "paper",
      map: {
        title: "Nighttime street noise, 02:00",
        cols: 44,
        rows: 92,
        values: myFloat32Array,
        scale: {
          type: "sequential",
          colors: ["#1e2331", "#26495c", "#eb6a2b", "#f8da95"],
          min: 36,
          max: 78,
          minLabel: "36 dB",
          maxLabel: "78 dB",
          unit: "dB",
        },
      },
      stat: { label: "PEAK GAP", value: 42, unit: "dB", note: "One courtyard wall cuts traffic hum in half." },
      facts: [
        { value: "40 m", label: "SPACING" },
        { value: "4,048", label: "NODES" },
        { value: "02:00", label: "WINDOW" },
      ],
      steps: [
        { text: "Sample every block edge" },
        { text: "Flag blocks above 64 dB", highlight: true, match: [64, 78] },
      ],
      statement: "Quiet is one courtyard wall back.",
      sample: { label: "TRY IT", code: "GET /v1/sound?hour=02" },
      avoid: "Averaging a whole district into one decibel number.",
    },
  ]}
/>`,
  a11y: [
    "All headlines, numbers, facts, steps, legends, tooltips and copy chips are real DOM text; the canvas draws only the cell grid and is marked aria-hidden.",
    "The map viewport supports keyboard inspection without trapping focus: Tab in, move the crosshair with arrow keys (hold Shift for 5-cell steps), press Enter or Space to pin the cell/category highlight, and press Escape to clear.",
    "Legend entries on stepped and categorical scales, as well as steps with a `match` range, are real toggle buttons (`aria-pressed`) so touch and keyboard users have the same dimming highlight as hover.",
    "Compare mode renders a `role=\"slider\"` handle supporting pointer drag, touch drag (without blocking vertical page scroll outside the handle), Left/Right/Home/End keys and Shift+arrow 10% steps.",
    "The rolling hero stat reserves its final dimensions with an invisible sizer so layout never shifts, and exposes the final formatted value once to screen readers.",
    "A \"View as table\" disclosure beneath every map renders a downsampled (max 12×12) HTML table with row and column headers.",
    "Under `prefers-reduced-motion: reduce`, the map and hero stat render immediately in their final state with zero animation frames.",
  ],
  notes: [
    "All cell rendering runs in a single 2D canvas per map (two in compare mode), batched by color bucket and aligned to whole device pixels at DPR 1, 1.5 and 2 (capped at 2).",
    "One requestAnimationFrame loop drives the 900 ms radial fill-in and rolling number once on first view, pauses or finishes cleanly when hidden/offscreen, and stops completely at rest (zero rAF callbacks when idle). Resizes, unrelated parent re-renders and inline `map` objects never replay the entrance.",
    "Rows across sibling posters align via CSS subgrid inside `PosterStrip`. Outside a strip, `CellMapPoster` uses a 10-row grid of its own so it renders standalone at any width down to 360px.",
    "Built-in tones (`paper`, `coral`, `navy`, `charcoal`, `sage`, `blush`, `amber`, `lilac`) use fixed editorial palettes checked to clear 4.5:1 text contrast on both light and dark site themes.",
    "Demo data is seeded and fictional (Pylonix urban sensor network) and visibly labeled \"Sample data\".",
  ],
};
