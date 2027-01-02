"use client";

import { useEffect, useState } from "react";
import {
  SourcedAnswerCards,
  SourcedPart,
  type AnswerFigure,
  type SourcedAnswer,
  type SourcedAnswerState,
} from "@/components/ui/sourced-answer-cards/sourced-answer-cards";

interface Entry {
  answer: SourcedAnswer;
  figure?: AnswerFigure;
  followUps: readonly string[];
}

const THURSDAY = "Why was Thursday quiet?";
const EARLY = "Who comes in before ten?";
const FIRST = "What should I bake first?";

const ENTRIES: Record<string, Entry> = {
  [THURSDAY]: {
    answer: {
      sentence: (
        <>
          <SourcedPart source="oven">The oven was off</SourcedPart> until ten.
        </>
      ),
      detail: (
        <>
          <SourcedPart source="till">Half the usual morning sales</SourcedPart> never happened.
        </>
      ),
      chart: [
        { label: "Mon", value: 118, source: "till", display: "118 loaves" },
        { label: "Tue", value: 126, source: "till", display: "126 loaves" },
        { label: "Wed", value: 122, source: "till", display: "122 loaves" },
        { label: "Thu", value: 61, source: "oven", marked: true, display: "61 loaves" },
        { label: "Fri", value: 140, source: "till", display: "140 loaves" },
        { label: "Sat", value: 171, source: "till", display: "171 loaves" },
        { label: "Sun", value: 96, source: "till", display: "96 loaves" },
      ],
    },
    figure: { label: "Loaves sold", value: "50% less" },
    followUps: [EARLY, FIRST],
  },
  [EARLY]: {
    answer: {
      sentence: (
        <>
          Mostly people after <SourcedPart source="till">one coffee and one roll</SourcedPart>.
        </>
      ),
      detail: (
        <>
          <SourcedPart source="rota">One person is at the counter</SourcedPart> when they arrive.
        </>
      ),
      chart: [
        { label: "7", value: 34, source: "till", display: "34 receipts" },
        { label: "8", value: 58, source: "till", marked: true, display: "58 receipts" },
        { label: "9", value: 41, source: "till", display: "41 receipts" },
        { label: "10", value: 29, source: "till", display: "29 receipts" },
        { label: "11", value: 24, source: "till", display: "24 receipts" },
        { label: "12", value: 37, source: "till", display: "37 receipts" },
      ],
    },
    figure: { label: "Busiest hour", value: "8 to 9" },
    followUps: [THURSDAY, FIRST],
  },
  [FIRST]: {
    answer: {
      sentence: (
        <>
          Rye rolls. <SourcedPart source="till">They are gone by nine.</SourcedPart>
        </>
      ),
      detail: (
        <>
          <SourcedPart source="oven">They also need the longest bake</SourcedPart> of the morning trays.
        </>
      ),
      chart: [
        { label: "Rye", value: 92, source: "till", marked: true, display: "92% sold by nine" },
        { label: "Seed", value: 64, source: "till", display: "64% sold by nine" },
        { label: "Plain", value: 57, source: "till", display: "57% sold by nine" },
        { label: "Bun", value: 38, source: "till", display: "38% sold by nine" },
        { label: "Loaf", value: 22, source: "till", display: "22% sold by nine" },
      ],
    },
    figure: { label: "Rye left at nine", value: "Almost none" },
    followUps: [THURSDAY, EARLY],
  },
};

const UNKNOWN: Entry = {
  answer: {
    sentence: "I cannot tell from these tables.",
    detail: "Nothing here records that. Keep a short note of it and ask again.",
  },
  followUps: [THURSDAY, EARLY],
};

/** The bakery desk. Ask a follow-up, or type something the tables cannot answer. */
export function Default() {
  const [question, setQuestion] = useState(THURSDAY);
  const [state, setState] = useState<SourcedAnswerState>("answered");
  const entry = ENTRIES[question] ?? UNKNOWN;
  return (
    <SourcedAnswerCards
      badge="Halvane bakery desk · Sample data"
      question={question}
      state={state}
      answer={entry.answer}
      figure={entry.figure}
      followUps={entry.followUps}
      onAsk={(next) => {
        setQuestion(next);
        setState(ENTRIES[next] ? "answered" : "unsure");
      }}
    />
  );
}

const STREAM = "The oven was off until ten.".split(" ");

/** Starts idle. Asking ticks the sources, streams the sentence in word by word, then draws the bars. */
export function Streaming() {
  const [state, setState] = useState<SourcedAnswerState>("idle");
  const [words, setWords] = useState(0);

  useEffect(() => {
    if (state !== "reading") return;
    const timer = window.setTimeout(
      () => (words < STREAM.length ? setWords(words + 1) : setState("answered")),
      words === 0 ? 1200 : words < STREAM.length ? 160 : 600,
    );
    return () => window.clearTimeout(timer);
  }, [state, words]);

  const base = ENTRIES[THURSDAY];
  return (
    <SourcedAnswerCards
      badge="Halvane bakery desk · Sample data"
      question={THURSDAY}
      state={state}
      answer={state === "answered" ? base.answer : { ...base.answer, sentence: STREAM.slice(0, words).join(" ") }}
      figure={base.figure}
      followUps={base.followUps}
      onAsk={() => {
        setWords(0);
        setState("reading");
      }}
    />
  );
}

const STATES: readonly SourcedAnswerState[] = ["idle", "reading", "answered", "unsure", "error"];

/** Every state, one button each. */
export function States() {
  const [state, setState] = useState<SourcedAnswerState>("unsure");
  const entry = state === "unsure" ? UNKNOWN : ENTRIES[THURSDAY];
  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div role="group" aria-label="State" className="flex flex-wrap justify-center gap-1.5">
        {STATES.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={state === name}
            onClick={() => setState(name)}
            className="min-h-10 cursor-pointer rounded-lg border border-border bg-background px-3 text-sm text-foreground capitalize outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-accent pointer-coarse:min-h-11"
          >
            {name}
          </button>
        ))}
      </div>
      <SourcedAnswerCards
        badge="Halvane bakery desk · Sample data"
        question={state === "unsure" ? "Did the rain keep people away?" : THURSDAY}
        state={state}
        answer={state === "reading" ? { ...entry.answer, sentence: "" } : entry.answer}
        figure={entry.figure}
        followUps={entry.followUps}
        onAsk={() => setState("answered")}
      />
    </div>
  );
}
