import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { WaveformFootnoteCard } from "@/components/ui/waveform-footnote-card/waveform-footnote-card";

<WaveformFootnoteCard
  headline="9, 14, 22."
  footnote="Minutes three teams needed to agree. Listen to the last one."
  duration={24}
  defaultRange={[11.6, 16.0]}
  onRangeChange={(range) => console.log(range)}
/>`,
  a11y: [
    "Both trim handles are real sliders (`role=\"slider\"`) with human-readable `aria-valuetext`. Arrow keys move by 0.1 s, Shift+Arrow moves by 1 s, and Home/End jump to the allowed bounds.",
    "Pressing Space while focus is inside the card (or on either handle) toggles playback without scrolling the page and without intercepting Space on buttons or links.",
    "The superscript asterisk is a real anchor link pointing to the footnote, and the footnote ends with a back link that returns focus to the asterisk.",
    "The full footnote text is always present in server-rendered HTML via a visually hidden span while the visible copy types in during the intro.",
    "Under `prefers-reduced-motion: reduce`, the intro animation, hover bar lift, and asterisk rotation are disabled while trimming and playback keep working.",
  ],
  notes: [
    "The waveform is rendered as a single SVG with three clipped bar layers (unselected grey, selected dark, played accent). Dragging handles and moving the playhead update clip rects and transforms straight in the DOM without per-frame React renders.",
    "When `src` is provided, audio is fetched and decoded with `decodeAudioData` only after the user presses play. If decoding fails or is unavailable, the card falls back to seeded peaks and simulated playhead motion when `simulate` is enabled.",
    "Handles snap to 0.1 s increments, enforce a 0.5 s minimum selection, and cannot cross each other. Dragging the tinted selection block shifts the whole clip while keeping its length.",
    "Default peaks are seeded with `src/lib/random.ts` so server rendering and the first client frame match.",
    "Both the floating white card and its dark ink preserve high contrast in light and dark themes; the optional `background` prop renders any custom backdrop behind the card.",
  ],
};
