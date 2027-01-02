import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { DiamondTeamRail } from "@/components/ui/diamond-team-rail/diamond-team-rail";

<DiamondTeamRail
  people={[
    {
      id: "mara",
      name: "Mara Lindqvist",
      role: "Co-founder, product",
      src: "/team/mara-face.webp",
      cutout: "/team/mara.webp",
      ask: "Ask Mara why the doors are green.",
    },
  ]}
  onWrite={(id) => openMessage(id)}
/>`,
  a11y: [
    "The list is a tablist and the panel its tabpanel, headed by the person's name. Arrow keys, Home and End move and choose; Tab goes on to the card's button.",
    "Autoplay stops for good once someone is chosen. It also waits while the pointer or focus is inside, offscreen and in hidden tabs, and a button pauses and restarts it.",
    "Autoplay changes are not announced. Only the visible card can be focused or read.",
    "The portraits, diamonds and lines are decorative. Names, roles, questions and buttons are real text.",
    "Under prefers-reduced-motion people change with a fade instead of sliding, and the lines hold still. Pause the rotation with its button.",
  ],
  notes: [
    "Each cutout is drawn twice: once clipped to its diamond and once more above the diamond's middle line, so head and shoulders stand out while the lower edges cut them off. Use transparent images of about 14:15 with the shoulders on the bottom edge.",
    "The row always turns the short way, including from the last person to the first. Portraits trail their diamonds on a second spring.",
    "Pointing at a name shows that person after 120 ms without choosing them; leaving the list and panel goes back.",
    "White text sits on accent, so keep accent dark enough for it. Portraits tinted in advance will not change color with it.",
    "The edges use Comb Fringe Edge. Below 42rem the panel moves on top and the list becomes a row of small portraits.",
  ],
};
