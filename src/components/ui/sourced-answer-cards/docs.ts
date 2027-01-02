import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { SourcedAnswerCards, SourcedPart } from "@/components/ui/sourced-answer-cards/sourced-answer-cards";

<SourcedAnswerCards
  defaultQuestion="Why was Thursday quiet?"
  onAsk={(question) => fetchAnswer(question)} // a promise keeps the cards reading
  answer={{
    sentence: (
      <>
        <SourcedPart source="oven">The oven was off</SourcedPart> until ten.
      </>
    ),
    detail: "Half the usual morning sales never happened.",
    chart: [
      { label: "Wed", value: 122, source: "till" },
      { label: "Thu", value: 61, source: "oven", marked: true },
    ],
  }}
  sources={[
    { id: "till", name: "Till receipts", range: "8 weeks" },
    { id: "oven", name: "Oven log", range: "every hour" },
  ]}
  figure={{ label: "Loaves sold", value: "50% less" }}
  followUps={["Who comes in before ten?"]}
/>`,
  a11y: [
    "The bar is a labelled form. The answer area is a region with aria-busy while it is being filled, and the finished answer is announced once.",
    "Sources are links when they have an href, otherwise toggle buttons. Each is described by its range and by what it marks, and hover, focus or a press underlines its phrases and lights its bars.",
    "The bars are one tab stop: arrow keys, Home and End move between them and show each value. The same numbers are in a table for screen readers.",
    "Choosing a follow-up moves focus to the answer region, then the new answer is announced when it is complete. The failed state keeps a Try again button.",
    "Under prefers-reduced-motion the cards and the finished answer appear at once, with no flight, flip or growing bars.",
  ],
  notes: [
    "The order is fixed: sources tick off one by one, the sentence is written, the bars grow, the bar that explains it is colored, and only then the follow-ups appear. The steps are timers, not a frame loop.",
    "To stream an answer, set state to \"reading\" and grow answer.sentence. Keep the sentence empty until the first new words arrive; it shows once the sources are read and new words fade in as they land.",
    "Without a state prop, asking moves through the states by itself. A promise returned from onAsk keeps the cards reading, a rejection shows the error state, and only the newest ask can change anything. Use the state prop for \"unsure\".",
    "SourcedPart ties a phrase of the sentence or the detail to a source id; chart items take the same id in their source field.",
    "The ground is a fixed blue with fixed text colors, so it looks the same in light and dark themes. The light, grid and glass panes are CSS gradients and one static SVG per side. Cards stack as answer, sources and next questions on narrow widths.",
  ],
};
