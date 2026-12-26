import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { CutoutAgentRun } from "@/components/ui/cutout-agent-run/cutout-agent-run";

<CutoutAgentRun
  request={{ title: "Send 3 invoices to Halvane?", detail: "Sample data · $4,280.00 in total" }}
  onApprove={() => agent.approve()}
  onDeny={() => agent.deny()}
  onPause={() => agent.pause()}
  onResume={() => agent.resume()}
/>`,
  a11y: [
    "The status and the request are real text, and each state is announced once through one polite status region. The torn-paper scene is aria-hidden.",
    "Buttons are named for what they do, such as \"Approve: send 3 invoices to Halvane\". They are 48 px tall and full width on phones and 44 px tall on wider screens.",
    "When a focused button leaves because the state changed, focus moves to the Pause button if there is one, otherwise to the group of agent controls, and on to Pause when it appears.",
    "Holding the picture is a pointer shortcut only; Pause and Resume do the same from the keyboard. A vertical swipe on the picture still scrolls the page.",
    "Under prefers-reduced-motion each state shows one still pose and nothing boils; buttons and state changes work the same.",
  ],
  notes: [
    "Every pose is its own drawing with three torn variants, stepped on the shared 8 fps clock from torn-paper. Big moves get one smeared in-between frame and nothing is tweened.",
    "The six states are asking, approved, denied, running, paused and done. After an approval the card asks for running about 3 seconds later; done is yours to set when the work ends.",
    "In controlled use every change goes through onStateChange, including the move from approved to running and both ends of a hold.",
    "Holding the picture calls onPause and letting go calls onResume. Pressing Pause during a hold keeps the run paused.",
    "The clock stops while the card is offscreen or the tab is hidden. The palette prop repaints grounds and cast; keep the text color at 4.5:1 against each ground.",
  ],
};
