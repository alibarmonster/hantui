import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { AgentDeckPaywall } from "@/components/ui/agent-deck-paywall/agent-deck-paywall";

<AgentDeckPaywall
  agents={[
    { id: "pip", name: "Pip", description: "Sorts the post", color: "#2563eb", pattern: "walk", abilities: ["Groups mail", "Drafts replies", "Holds newsletters"] },
  ]}
  plans={[
    { id: "pro", name: "Pro", price: { amount: 9.99, currency: "USD", period: "a month" }, features: [], cta: { label: "Start 3-day free trial" } },
  ]}
  terms="3 days free, then $9.99 a month until you cancel. Cancel any time in Settings."
  onStart={() => startTrial()}
  onSkip={() => router.back()}
/>`,
  a11y: [
    "The deck is a labelled carousel. One button stays over the front card: press it to turn the card over, and use the left and right arrow keys to see the other agents.",
    "Turning the deck yourself announces the new agent. Automatic turns stay quiet.",
    "The deck stops turning while it is hovered, has keyboard focus, shows the back of a card, is offscreen or is in a hidden tab, and for 6 seconds after you turn it.",
    "The plan and the terms describe the start button through aria-describedby. Price, start and cancellation are 12 px or larger and stand above the button. Skip is there from the start.",
    "With more than one plan the choices are a radio group with arrow keys. A failed start is announced and the button says Try again.",
    "Under prefers-reduced-motion the cards swap places with a fade, the signs hold a still frame and a card turns over at once.",
  ],
  notes: [
    "onStart may reject. The button ignores further presses while it waits, and a result that arrives after unmount is dropped.",
    "The terms are your text: change them with onPlanChange when each plan has its own price or trial. The button label comes from the plan's cta, and a cta with href renders a link instead of calling onStart.",
    "Signs are 3 by 3 grids on an 8 frames per second clock that runs only for the front card.",
    "Set interval to 0 to turn the automatic turns off.",
  ],
};
