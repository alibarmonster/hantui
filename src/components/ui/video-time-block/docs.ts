import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { VideoTimeBlock } from "@/components/ui/video-time-block/video-time-block";

<VideoTimeBlock
  title="Ask your footage anything."
  prompt="Follow both boats"
  defaultState="done"
  onPromptSubmit={(query) => runVideoSearch(query)}
/>`,
  a11y: [
    "The 3D extruded prism and SVG track fences are decorative (aria-hidden). All interactive controls, query input, playback buttons, scrubber, track labels, and time ranges stay in real DOM.",
    "The query bar is a labelled form; the timeline scrubber is a native range input announcing formatted time via aria-valuetext; play and pause use an aria-pressed button.",
    "Every detected track is listed with its active time range, peak jump button, and show/hide toggle. Focusing a track pill or row highlights its peak slice preview on the block.",
    "A single polite status region announces discrete changes once (clip loaded, query submitted, tracks found, playback toggled, scrubbed, jumped, or angle rotated) and never fires on animation frames.",
    "Vertical page scrolling stays responsive on touch devices via touch-pan-y; horizontal drags scrub on compact screens without locking vertical swipes.",
    "Under prefers-reduced-motion, clip flight transitions, shelf drift, scan sweeps, and autoplay stay still while scrubbing, slice previews, and track toggles continue to work normally.",
  ],
  notes: [
    "Built with CSS 3D planes (front video or frame sequence, top roof, right side with equal duration steps, floor shadow, and translucent glass outline for already-seen time) paired with a mathematically matched 3D-projected SVG layer for curved glass track fences and slice blades. No WebGL required.",
    "Pure geometry, monotone cubic track interpolation, and seeded 24-frame procedural demo scenes live in src/lib/video-time-block/geometry.ts and src/lib/video-time-block/scenes.ts.",
    "One requestAnimationFrame loop drives playback updates, processing scan light sweeps, 700 ms track draw-on reveals, and bottom shelf drift via direct DOM transform, opacity, and clip-path writes with zero per-frame React re-renders. The loop pauses offscreen, in hidden tabs, under reduced motion, and whenever idle.",
    "When a video URL is supplied via src without a frames array, hovered slice previews seek a hidden preview video element throttled to at most once per 150 ms.",
    "Below 520 px wide, the prism adopts a steeper viewing angle, caps visible tracks to two, and routes horizontal block drags to timeline scrubbing so the layout stays crisp down to 360 px.",
  ],
};
