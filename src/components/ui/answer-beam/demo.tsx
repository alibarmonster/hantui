"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AnswerBeam, type AnswerBeamSource, type AnswerBeamState } from "@/components/ui/answer-beam/answer-beam";

const PAGES: readonly AnswerBeamSource[] = [
  { id: "pets", label: "Pets on board", href: "#pets-on-board", snippet: "Dogs travel free on a short lead on the open decks." },
  { id: "cabin", label: "Cabin rules", href: "#cabin-rules", snippet: "Pet cabins can be added to any night sailing." },
  ...[
    "Timetable",
    "Tickets",
    "Fares",
    "Routes",
    "Terminal maps",
    "Parking",
    "Bikes",
    "Freight",
    "Food on board",
    "Lost property",
    "Refunds",
    "Weather",
    "Contact",
    "Careers",
    "Press",
    "Accessibility",
    "Group travel",
    "Gift cards",
    "Deck plan",
    "Wi-Fi",
    "Luggage",
    "Status",
  ].map((label) => ({ id: label, label })),
];

const QUESTION = "Can I bring my dog on the ferry?";
const HITS = [{ id: "pets" }, { id: "cabin" }];
const MISSES: { id: string }[] = [];

/** Tessaly help search. Ask about dogs to get two pages; ask about anything else to get none. */
export function Default() {
  const [draft, setDraft] = useState(QUESTION);
  const [query, setQuery] = useState(QUESTION);
  const [state, setState] = useState<AnswerBeamState>("scanning");
  const [run, setRun] = useState(0);
  const matches = /\b(dogs?|pets?|cats?)\b/i.test(query) ? HITS : MISSES;
  const hasMatch = matches.length > 0;

  useEffect(() => {
    if (state !== "scanning") return;
    const timer = window.setTimeout(() => setState(hasMatch ? "found" : "empty"), 2800);
    return () => window.clearTimeout(timer);
  }, [state, run, hasMatch]);

  const ask = (event: FormEvent) => {
    event.preventDefault();
    if (!draft.trim()) return;
    setQuery(draft.trim());
    setState("scanning");
    setRun((value) => value + 1);
  };

  return (
    <div className="w-full">
      <AnswerBeam
        state={state}
        query={query}
        sources={PAGES}
        matches={matches}
        seed={3}
        title="Only the pages that matter."
        answer={
          <>
            <p className="font-semibold">Yes, dogs can sail.</p>
            <p>Keep them on a lead outside, or book a pet cabin overnight.</p>
          </>
        }
      />
      <form onSubmit={ask} className="mx-auto mt-3 flex w-full max-w-md gap-2 px-3">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          aria-label="Question for Tessaly help"
          className="h-11 min-w-0 flex-1 rounded-full border border-border bg-background px-4 text-base text-foreground focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
        />
        <button
          type="submit"
          className="h-11 cursor-pointer rounded-full bg-foreground px-5 text-sm font-medium text-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          Ask
        </button>
      </form>
    </div>
  );
}

/** Left to itself: one sweep, then the pages that answer. */
export function Uncontrolled() {
  return <AnswerBeam sources={PAGES} seed={11} rows={12} />;
}
