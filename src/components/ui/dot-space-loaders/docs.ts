import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { DotSpaceLoader, SpaceTerminal } from "@/components/ui/dot-space-loaders/dot-space-loaders";

<DotSpaceLoader scene="landing" value={progress} label="Uploading field-notes.zip" />

// No value: the scene runs back and forth.
<DotSpaceLoader scene="comet" label="Reading the archive" />

// The reason goes in the label.
<DotSpaceLoader scene="moon" value={56} state="error" label="Connection lost" />

<SpaceTerminal
  command="studio deploy"
  tasks={[
    { scene: "ringed", label: "Building", value: build },
    { scene: "landing", label: "Releasing", value: release },
  ]}
/>`,
  a11y: [
    "Each loader is a progressbar with the label as its name. An indeterminate one has no value.",
    "Completion and errors are announced once through a status region. The moving percentage is not read out.",
    "The scene is aria-hidden. The label, the percentage, done and the stopped line are real text next to it.",
    "The default card has fixed dark colors for ground and text, so it reads the same on light and dark pages. If you change ground or text, check the contrast.",
    "Under prefers-reduced-motion the scene jumps to the value, the stars do not twinkle and an indeterminate scene holds still.",
  ],
  notes: [
    "Every scene is a function of (x, y, value) on 64 by 16 dots, painted straight into the dot grid at most 15 times a second. Nothing re-renders while it moves.",
    "value is followed smoothly. At 100 the ending plays once over 700 ms, then the loop sleeps. Loops also stop offscreen and in hidden tabs.",
    "A loader that mounts at 100 shows the finished picture without replaying the ending.",
    "Stars are seeded, so the same seed draws the same sky. The error state drains the scene with a grayscale filter.",
  ],
};
