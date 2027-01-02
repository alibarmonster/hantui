import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { DotPictogram } from "@/components/ui/dot-pictograms/dot-pictograms";

<DotPictogram name="padlock" label="Locked until you approve" />

// Text and time are live, and changing the name makes the dots travel.
<DotPictogram name="bubble" text="2:41" />
<DotPictogram name="clock" time="9:30" />

// The wide finish: the hound walks in and points at the target.
<DotPictogram name="hound" finish="scene" target={{ x: 0.87, y: 0.3 }} />`,
  a11y: [
    "A picture is decorative and aria-hidden unless label is set. With a label it is one image, and the text of a bubble or stamp and the time of a clock are part of its name.",
    "Nothing in a picture is the only way to reach information or to act. Put the same words next to it as real text.",
    "With play=\"hover\", focusing the surrounding link or button replays the action, the same as hovering it.",
    "Under prefers-reduced-motion every picture shows its finished pose, the eye stops blinking and following, and a change of name fades in.",
    "Motion is stepped at 12 frames a second and nothing flashes more than three times a second.",
  ],
  notes: [
    "Each picture is drawn on two 2D canvases: a still field of pale dots and the picture itself, which repaints only when a frame differs. The loop sleeps once the action ends, and pauses offscreen and in hidden tabs.",
    "The spot and scene finishes are sampled from the same drawings; the icons are typed dot by dot. Shading swaps the color of dots by a 4 by 4 ordered dither, never their size or opacity.",
    "Below about 420 px a scene keeps its dots at 3.5 px and crops toward the subject. Smaller finishes just scale down.",
    "Changing finish builds a new grid, so it swaps without travel. Give a picker one finish for all its pictures.",
    "The hound's target and the eye's target are shares of the picture's width and height. Add data-pictogram-trigger to a card to replay a hover picture from anywhere on it.",
    "The bubble and stamp use a built-in dot font with capitals, digits and common punctuation. Long text wraps in the bubble and is cut short on the stamp.",
  ],
};
