import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { CallAgentStage } from "@/components/ui/call-agent-stage/call-agent-stage";

<CallAgentStage
  participants={[
    { id: "mara", name: "Mara Lin", src: "/studio/portraits/mara.webp", speaking: true },
    { id: "kenji", name: "Kenji Sato", src: "/studio/portraits/kenji.webp", muted: true },
    { id: "priya", name: "Priya Nair", src: "/studio/portraits/priya.webp" },
  ]}
  agent={{ name: "Maris", state: "listening", creature: "fish" }}
  level={0.55}
  onPauseAgent={(paused) => setAgentPaused(paused)}
  onRemoveAgent={() => setAgentPresent(false)}
/>`,
  a11y: [
    "The creature canvas is aria-hidden. What the agent is doing is real text in a status line that is announced when it changes.",
    "The tag on the creature is a real button with a 44 px hit area. Enter, Space or a mouse hover holds the creature still and opens Pause and Remove; Escape closes the card and returns focus to the tag.",
    "After Remove, focus moves to Invite back. Leaving the call moves focus to Rejoin, and rejoining moves it back to the leave button.",
    "The built-in call controls are 44 px buttons with pressed states. Pass controls to replace them.",
    "Under prefers-reduced-motion the creature does not swim: a still picture of it sits beside whoever is speaking, and the status text and tag still report the state. A removed agent simply disappears.",
  ],
  notes: [
    "Each creature is a body of 24 cross-sections with fins and wings drawn as outlines, turned in 3D, depth tested into a dot-grid buffer and painted as horizontal strips: dim cells are dots, bright ones join into dashes.",
    "States: listening patrols beside the speaker with a pulse running down the stripes at the given level; noting circles the speaker's tile and drops dots that land as note lines; speaking comes to open water and turns toward you, its tail following the level; idle drifts at the edges; leaving swims out.",
    "Resting places are found from the measured tiles. The creature passes over a tile's edge and goes behind it before it can reach a face.",
    "Below a 672 px wide container the tiles form a 2 by 2 grid, and the smaller creature swims behind them.",
    "The note lines are fixed sample text. It redraws about 30 times a second, and stops offscreen, in hidden tabs, while paused and after the creature has left.",
    "The stage is always dark, with its own fixed colors in both themes. The colors prop accepts CSS variables.",
  ],
};
