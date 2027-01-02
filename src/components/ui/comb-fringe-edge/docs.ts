import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { CombFringeEdge } from "@/components/ui/comb-fringe-edge/comb-fringe-edge";

<CombFringeEdge className="bg-muted text-foreground">
  <div className="px-8 py-24">Your section</div>
</CombFringeEdge>

// A card with lines on all four sides, and a fringe that follows a sound level.
<CombFringeEdge edge="frame" height={48} className="border" />
<CombFringeEdge edge="bottom" level={volume} />`,
  a11y: [
    "The lines are decorative canvases hidden from assistive technology. Your content is ordinary DOM above them.",
    "The fringe takes no focus and no keyboard input, and never blocks a click: the canvases ignore the pointer.",
    "Under prefers-reduced-motion the fringe is a still picture: no wave, no entrance and no combing.",
    "The lines use the section's text color at low opacity. Keep your own text clear of them with padding of about the fringe height.",
    "A chart made with values is only a picture. Say what it shows in text as well.",
  ],
  notes: [
    "Give the background and text color to the component itself, not to a child: the lines sit between that background and your content, and take its currentColor.",
    "One canvas per edge, all painted by one loop at 20 frames a second. The loop stops offscreen, in hidden tabs, while paused and, with speed 0, once the lines have settled.",
    "Lines are cut in 8 px steps on whole device pixels. The same seed always cuts the same pattern.",
    "Below 480 px of width the fringe is half as deep, with 1.5 px lines a third farther apart.",
    "In a frame the ends are cut on the diagonal, so lines from two sides never cross.",
    "A pointer near an edge draws the lines toward it by up to 24 px. Touch combs while the finger is down and leaves scrolling to the browser.",
  ],
};
