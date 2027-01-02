import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { DotCapacityPlans } from "@/components/ui/dot-capacity-plans/dot-capacity-plans";

<DotCapacityPlans
  unit="looms"
  plans={[
    { id: "bench", name: "Bench", capacity: 5, price: { amount: 0, currency: "USD" }, features: ["Pattern library"], cta: { label: "Start", href: "/start" } },
    { id: "mill", name: "Mill", capacity: 400, customPrice: "Ask us", features: ["Single sign-on"], cta: { label: "Talk to us", href: "/talk" } },
  ]}
/>`,
  a11y: [
    "Each grid is one image with a sentence: how many dots are filled, the plan's limit, what a dot stands for and how many you run.",
    "The slider is a native range input with a visible label and aria-valuetext. Arrow keys move one stop; Home and End go to the ends.",
    "The plan that fits is named in a polite status message once the slider stops. It also carries the words Fits you, and a plan that is too small says how far short it is, so color is not the only sign.",
    "The limit line is a button: hover, focus or press it to show the running count at the end of each row.",
    "Under prefers-reduced-motion the dots are filled at once and there is no ripple.",
  ],
  notes: [
    "Each grid counts on its own scale: one dot stands for 1, 5, 10, 50 or more, whatever lets both the plan's limit and your number fit, and the line under the grid says so.",
    "Your units are marked in the accent color. Units past a plan's limit are hollow rings, and that card steps back. The cheapest plan that fits lifts and its button fills; a plan with a custom price counts as the dearest.",
    "Plans are the types of lib/pricing with a capacity added. Plans with monthly and yearly prices get a billing toggle unless you set billing.",
    "The dark card is the plan with tone ink, or the middle one of three or more. It swaps the theme's background and foreground.",
    "Below 42rem three cards stack and the slider stays at the top while they scroll by.",
    "Give every cta an href. Without one the button carries data-plan with the plan's id, for a click handler on a parent.",
  ],
};
