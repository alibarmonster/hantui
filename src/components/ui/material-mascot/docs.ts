import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { MaterialMascot } from "@/components/ui/material-mascot/material-mascot";

<MaterialMascot state="thinking" />

<MaterialMascot material="matrix" body="octo" size={96} />

<MaterialMascot material="sticker" body="pocong" onPoke={() => openChat()} />

// Cycles states and outlines by itself
<MaterialMascot autoplay />`,
  a11y: [
    "The drawing is one `role=\"img\"` with a label such as \"Assistant, thinking\". Set `label` to your assistant's name.",
    "With `onPoke` it is a real button (\"Poke Assistant, idle\") with a visible focus ring and a hit area of at least 44 px. Enter and Space poke it.",
    "`announce` adds a polite live region that speaks once per state change. Leave it off when nearby text already says the same thing.",
    "Under reduced motion each state is one still pose, changes crossfade, the eyes stay centred and `autoplay` waits.",
  ],
  notes: [
    "All five outlines are one closed path with the same number of curves, so a body change interpolates point by point over 450 ms while the face stays put.",
    "Jelly and sticker are inline SVG with gradients and static blur. Matrix adds one canvas for its LEDs. Below 48 px every material switches to a simpler SVG drawing.",
    "Eyes use `@/lib/gaze`. Each instance runs one animation loop of its own, stopped offscreen and in hidden tabs; sticker and small sizes also stop once they settle.",
    "`autoplay` calls `onStateChange` and `onBodyChange`. If you control `state` or `body`, update it there; otherwise that prop stays as you set it.",
    "The thinking bubbles belong to the jelly, the lit blocks to the matrix and the further peel to the sticker.",
  ],
};
