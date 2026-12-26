import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { AnswerBeam } from "@/components/ui/answer-beam/answer-beam";

<AnswerBeam
  state={state}
  query="Can I bring my dog on the ferry?"
  sources={[
    { id: "pets", label: "Pets on board", href: "/help/pets", snippet: "Dogs travel on a lead." },
    { id: "cabin", label: "Cabin rules", href: "/help/cabins" },
    { id: "fares", label: "Fares" },
  ]}
  matches={[{ id: "pets" }, { id: "cabin" }]}
  onSelect={(source) => track(source.id)}
/>`,
  a11y: [
    "The beam, lines and figure are decorative. A status region announces each state once: scanning, how many pages answer, or that none do.",
    "Found pages are a real list of links or buttons in match order. Tab reaches each one, Enter opens it, and its snippet shows on focus or hover; Escape hides the snippet.",
    "The question is real text, read in full rather than as it types.",
    "Under prefers-reduced-motion nothing drifts, sweeps or types: each state appears with a short fade.",
  ],
  notes: [
    "Set `state` from your own search. Uncontrolled, a beam that starts scanning sweeps once and then shows the matches, or `empty` when there are none.",
    "Rows of DOM pills, one transform per row, inside a rough trapezoid: at most 16 rows, 10 below 520px. Matches light 180ms apart after the question has typed.",
    "One loop handles drift, sweep and typing. It stops once everything is at rest, offscreen and in hidden tabs.",
    "Layout and timing are pure functions in src/lib/answer-beam/layout.ts.",
  ],
};
