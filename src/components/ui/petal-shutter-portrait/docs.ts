import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { PetalShutterPortrait } from "@/components/ui/petal-shutter-portrait/petal-shutter-portrait";

<PetalShutterPortrait
  people={[
    { id: "a", name: "Ada Ferris", role: "Design", src: "/team/ada.webp", alt: "Portrait of Ada Ferris, designer" },
    { id: "b", name: "Ben Osei", role: "Data", src: "/team/ben.webp" },
  ]}
/>

// The shutter on its own
<PetalShutterPortrait people={[person]} fan={false} />

// The fan on its own
<PetalFan className="max-w-sm" />`,
  a11y: [
    "Each portrait is an image with your alt text, or the name and role. The name and role are also written below it.",
    "The shutter is a toggle button: keyboard focus opens it, Enter and Space switch between open and peek. A tap does the same on touch screens, and a mouse opens it by hovering.",
    "With more than one person there is a pause button and a next button. The rotation also waits on hover, keyboard focus, offscreen and in hidden tabs. Only a person picked with the next button is announced.",
    "Under reduced motion the wedges stay at the peek, opening fades them out, people crossfade, the petals do not sway and there is no rotation.",
  ],
  notes: [
    "The portrait is swapped only after the shutter has fully closed, including when you control `index`.",
    "The wedges are one path placed six times. Only their transforms move; closed pushes them past the middle so the rounded tips overlap.",
    "`state` without `onStateChange` makes a still picture with no button.",
    "A missing or broken `src` leaves a drawn figure in its place.",
    "Below 26rem of width the fan uses nine petals instead of thirteen. The fan colors accept any CSS color.",
  ],
};
