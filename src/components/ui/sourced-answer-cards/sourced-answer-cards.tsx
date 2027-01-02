"use client";

import {
  cloneElement,
  createContext,
  Fragment,
  isValidElement,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { animate, AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowUp, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { duration, ease, spring, stagger } from "@/lib/motion";

/** Where the question stands. */
export type SourcedAnswerState = "idle" | "reading" | "answered" | "unsure" | "error";

export interface SourcedAnswerBar {
  /** Name under the bar, such as a day. */
  label: string;
  /** Height of the bar. Bars start at zero; negative and non-finite values count as zero. */
  value: number;
  /** True for the bar that explains the answer. It is colored last. */
  marked?: boolean;
  /** Id of the source this bar came from, so hovering that source lights it. */
  source?: string;
  /** Text shown for the value on hover, such as "61 loaves". Defaults to the number. */
  display?: string;
}

export interface SourcedAnswer {
  /** The answer as a plain sentence. It may grow while `state` is "reading". Wrap phrases in `SourcedPart`. */
  sentence: ReactNode;
  /** One line of explanation under the sentence. */
  detail?: ReactNode;
  /** Bars under the explanation. */
  chart?: readonly SourcedAnswerBar[];
}

export interface AnswerSource {
  /** Stable identity, referred to by `SourcedPart` and by chart bars. */
  id: string;
  /** Name of the table or file. */
  name: string;
  /** How much of it was read, such as "8 weeks". */
  range: string;
  /** Makes the source a link. Without it the source is a button that keeps its marks on. */
  href?: string;
}

export interface AnswerFigure {
  /** What the figure measures. */
  label: string;
  /** The figure itself, written out. */
  value: string;
}

export interface SourcedPartProps {
  /** Id of the source this phrase came from. */
  source: string;
  /** The phrase. */
  children: ReactNode;
}

export interface SourcedAnswerCardsProps {
  /** Controlled question: the one the cards are about. */
  question?: string;
  /** Initial question when uncontrolled. An empty string starts at "idle". @default "Why was Thursday quiet?" */
  defaultQuestion?: string;
  /** Called with the asked question. Uncontrolled, a returned promise keeps the cards reading and a rejection shows "error". */
  onAsk?: (question: string) => void | Promise<unknown>;
  /** Controlled state. Left out, asking moves through the states by itself. */
  state?: SourcedAnswerState;
  /** The answer. While reading, pass an empty sentence until the first new words arrive. */
  answer?: SourcedAnswer;
  /** What was read, ticked off in this order. */
  sources?: readonly AnswerSource[];
  /** A small figure above the follow-up questions. */
  figure?: AnswerFigure;
  /** Questions to ask next. Choosing one moves it into the bar and asks it. */
  followUps?: readonly string[];
  /** Headline above the bar. */
  title?: ReactNode;
  /** Small label above the headline. @default "Shop desk · Sample data" */
  badge?: ReactNode;
  /** Classes for the root. */
  className?: string;
}

const ActiveSource = createContext<string | null>(null);

/** A phrase of the answer that is underlined while its source is hovered, focused or pinned. */
export function SourcedPart({ source, children }: SourcedPartProps) {
  const active = useContext(ActiveSource) === source;
  return (
    <span
      data-source={source}
      className={cn("underline decoration-[3px] underline-offset-[5px] transition-colors duration-200", active ? "decoration-[#2453e6]" : "decoration-transparent")}
    >
      {children}
    </span>
  );
}

const SAMPLE_QUESTION = "Why was Thursday quiet?";

const SAMPLE_ANSWER: SourcedAnswer = {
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
};

const SAMPLE_SOURCES: readonly AnswerSource[] = [
  { id: "till", name: "Till receipts", range: "8 weeks" },
  { id: "oven", name: "Oven log", range: "every hour" },
  { id: "rota", name: "Staff rota", range: "this week" },
];

const SAMPLE_FIGURE: AnswerFigure = { label: "Loaves sold", value: "50% less" };

const SAMPLE_FOLLOW_UPS: readonly string[] = ["Who comes in before ten?", "What should I bake first?"];

const TICK_MS = 430;
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

/** The plain words of a node, for announcements and for telling a new answer from an old one. */
function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

/** Splits every string inside a node into words and wraps each, keeping the elements around them. */
function wrapWords(node: ReactNode, wrap: (word: string, index: number) => ReactNode, counter: { at: number }): ReactNode {
  if (typeof node === "string" || typeof node === "number") {
    return String(node)
      .split(/(\s+)/)
      .map((chunk, i) => <Fragment key={i}>{chunk.trim() ? wrap(chunk, counter.at++) : chunk}</Fragment>);
  }
  if (Array.isArray(node)) return node.map((child: ReactNode, i) => <Fragment key={i}>{wrapWords(child, wrap, counter)}</Fragment>);
  if (isValidElement<{ children?: ReactNode }>(node) && node.props.children !== undefined) {
    return cloneElement(node, undefined, wrapWords(node.props.children, wrap, counter));
  }
  return node;
}

interface Flight {
  key: number;
  text: string;
  from: { x: number; y: number };
  to: { x: number; y: number };
  width: number;
}

export function SourcedAnswerCards({
  question,
  defaultQuestion = SAMPLE_QUESTION,
  onAsk,
  state,
  answer,
  sources = SAMPLE_SOURCES,
  figure,
  followUps = SAMPLE_FOLLOW_UPS,
  title,
  badge = "Shop desk · Sample data",
  className,
}: SourcedAnswerCardsProps) {
  const reduceMotion = useReducedMotion();
  const uid = useId();
  const shownAnswer = answer ?? SAMPLE_ANSWER;
  const shownFigure = figure ?? (answer === undefined ? SAMPLE_FIGURE : undefined);

  const [ownQuestion, setOwnQuestion] = useState(defaultQuestion);
  const [ownState, setOwnState] = useState<SourcedAnswerState>(() => (defaultQuestion.trim() ? "answered" : "idle"));
  const asked = question ?? ownQuestion;
  const status = state ?? ownState;

  const [draft, setDraft] = useState(asked);
  const [draftFor, setDraftFor] = useState(asked);
  if (draftFor !== asked) {
    setDraftFor(asked);
    setDraft(asked);
  }

  // The run counter restarts the sequence when the same question is asked again.
  const [turn, setTurn] = useState(0);
  const text = textOf(shownAnswer.sentence);
  const signature = `${turn}|${asked}`;
  const [seen, setSeen] = useState({ signature, status, text, ran: false, stale: "" });
  // Infinity means "everything is shown"; it is clamped to the number of steps below.
  const [stage, setStage] = useState(() => (status === "answered" || status === "unsure" ? Number.POSITIVE_INFINITY : 0));

  if (seen.signature !== signature || seen.status !== status || (status !== "reading" && seen.text !== text)) {
    const restart =
      seen.signature !== signature ||
      (seen.status !== status && (status === "idle" || status === "error" || status === "reading"));
    setSeen({
      signature,
      status,
      text: status === "reading" ? seen.text : text,
      ran: seen.ran || restart || seen.status !== status,
      stale: status === "reading" && restart ? seen.text : seen.stale,
    });
    if (restart) setStage(0);
  }

  const count = sources.length;
  const last = count + 4;
  const streaming = status === "reading" && text.trim() !== "" && text !== seen.stale;
  const finished = status === "answered" || status === "unsure";
  const target = finished ? last : status === "reading" ? (streaming ? count + 1 : Math.max(0, count - 1)) : 0;
  const step = Math.min(stage, last);

  useEffect(() => {
    if (step >= target) return;
    const wait = reduceMotion ? 0 : step < count ? TICK_MS : step === count ? 260 : step === count + 1 ? 460 : step === count + 2 ? 620 : 240;
    const timer = window.setTimeout(() => setStage(reduceMotion ? target : step + 1), wait);
    return () => window.clearTimeout(timer);
  }, [step, target, count, reduceMotion]);

  const ticked = Math.min(step, count);
  const written = (streaming || finished) && step >= count + 1;
  const grown = finished && step >= count + 2;
  const markedOn = finished && step >= count + 3;
  const sideOn = finished && step >= count + 4;
  const busy = status === "reading" || (finished && step < last);
  const idle = status === "idle";
  const failed = status === "error";

  // Promises from onAsk: only the newest one may change the state, and none after unmount.
  const request = useRef(0);
  useEffect(
    () => () => {
      request.current = -1;
    },
    [],
  );

  const ask = (next: string) => {
    const clean = next.trim();
    if (!clean) return;
    if (question === undefined) setOwnQuestion(clean);
    setDraft(clean);
    setTurn((n) => n + 1);
    const id = Math.max(0, request.current) + 1;
    request.current = id;
    const settle = (result: SourcedAnswerState) => {
      if (state === undefined && request.current === id) setOwnState(result);
    };
    let result: void | Promise<unknown>;
    try {
      result = onAsk?.(clean);
    } catch {
      settle("error");
      return;
    }
    if (result && typeof result.then === "function") {
      settle("reading");
      result.then(
        () => settle("answered"),
        () => settle("error"),
      );
    } else {
      settle("answered");
    }
  };

  const rootRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const [flight, setFlight] = useState<Flight | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setFlight(null);
    ask(draft);
  };

  const follow = (next: string, event: MouseEvent<HTMLButtonElement>) => {
    const root = rootRef.current;
    const input = inputRef.current;
    if (root && input && !reduceMotion) {
      const base = root.getBoundingClientRect();
      const from = event.currentTarget.getBoundingClientRect();
      const to = input.getBoundingClientRect();
      setFlight((prev) => ({
        key: (prev?.key ?? 0) + 1,
        text: next,
        from: { x: from.left - base.left, y: from.top - base.top },
        to: { x: to.left - base.left, y: to.top - base.top + (to.height - from.height) / 2 },
        width: from.width,
      }));
    }
    resultsRef.current?.focus({ preventScroll: true });
    ask(next);
  };

  // A new question turns the cards over. Cards that are only now sliding in are left alone.
  const turned = useRef({ signature, idle });
  useEffect(() => {
    const before = turned.current;
    turned.current = { signature, idle };
    if (before.signature === signature || before.idle || idle || reduceMotion) return;
    const cards = resultsRef.current?.querySelectorAll<HTMLElement>("[data-card]") ?? [];
    const runs = Array.from(cards, (card, i) =>
      animate(card, { transformPerspective: [900, 900], rotateX: [-22, 0], opacity: [0.25, 1] }, { duration: duration.slow, ease: ease.out, delay: i * 0.05 }),
    );
    return () => runs.forEach((run) => run.complete());
  }, [signature, idle, reduceMotion]);

  const [hovered, setHovered] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const activeSource = written ? (hovered ?? focused ?? pinned) : null;

  const announcement = failed
    ? "The question could not be answered."
    : seen.ran && finished && step >= last
      ? `${status === "unsure" ? "Not sure yet. " : ""}${text} ${textOf(shownAnswer.detail)}`.trim()
      : "";

  const cardMotion = (index: number) => ({
    initial: { opacity: 0, y: 56 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: 24, transition: { duration: reduceMotion ? 0 : duration.quick } },
    transition: reduceMotion ? { duration: 0 } : { ...spring.smooth, delay: index * 0.09 },
  });

  const words = (node: ReactNode) =>
    wrapWords(
      node,
      (word, index) => (
        <motion.span
          // Words streamed in after the reveal fade in too; the first render never does.
          initial={seen.ran && written ? { opacity: 0 } : false}
          animate={{ opacity: written ? 1 : 0 }}
          transition={reduceMotion || !written ? { duration: 0 } : { duration: duration.base, delay: Math.min(index, 12) * stagger.loose }}
        >
          {word}
        </motion.span>
      ),
      { at: 0 },
    );

  return (
    <ActiveSource.Provider value={activeSource}>
      <section
        ref={rootRef}
        aria-label="Sourced answer"
        className={cn(
          "@container relative isolate flex min-h-[36rem] w-full flex-col overflow-hidden rounded-[28px] bg-[#2a5ce2] text-left text-[#0c1440]",
          className,
        )}
      >
        <Backdrop narrow={!idle} />

        <motion.div layout="position" transition={reduceMotion ? { duration: 0 } : spring.smooth} className={cn("relative flex flex-col items-center px-4 pt-10 text-center @xl:pt-14", idle && "my-auto pb-12")}>
          {badge ? (
            <span className="mb-4 inline-flex min-h-7 items-center rounded-full border border-white bg-white/60 px-5 py-1 text-[12.5px] font-medium text-[#0c1440]">
              {badge}
            </span>
          ) : null}
          <h2 className="max-w-3xl text-[clamp(1.9rem,6.2cqw,3.5rem)] leading-[1.14] font-bold tracking-[-0.03em] text-balance text-[#0a1445]">
            {title ?? (
              <>
                <span className="block">An odd day always</span>
                <span className="block">
                  has <GlossyMark /> <em className="font-serif font-normal tracking-[-0.02em] italic">its reasons</em>
                </span>
              </>
            )}
          </h2>
          <motion.form
            layout
            transition={reduceMotion ? { duration: 0 } : spring.smooth}
            aria-label="Ask a question"
            onSubmit={submit}
            style={{ borderRadius: 999 }}
            className={cn(
              "mt-6 flex w-full items-center gap-2 bg-[#edf3ff] p-1.5 shadow-[0_10px_30px_-12px_rgb(10_30_110/0.45)] ring-1 ring-white/80 focus-within:ring-2 focus-within:ring-[#0c1440]",
              idle ? "min-h-16 max-w-[34rem]" : "min-h-14 max-w-[26rem]",
            )}
          >
            <label htmlFor={`${uid}q`} className="sr-only">
              Your question
            </label>
            <motion.input
              layout="position"
              ref={inputRef}
              id={`${uid}q`}
              type="text"
              autoComplete="off"
              value={draft}
              placeholder={SAMPLE_QUESTION}
              onChange={(event) => setDraft(event.target.value)}
              className={cn(
                "h-11 min-w-0 flex-1 bg-transparent pl-4 text-[15px] text-[#0c1440] outline-none placeholder:text-[#55618c]",
                flight && "text-transparent",
              )}
            />
            <motion.button
              layout="position"
              type="submit"
              whileTap={reduceMotion ? undefined : { scale: 0.96 }}
              className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full bg-[#0c1648] px-6 text-[14px] font-semibold text-white outline-none hover:bg-[#1a2a73] focus-visible:ring-2 focus-visible:ring-[#2453e6] focus-visible:ring-offset-2"
            >
              Ask
              <ArrowUp className="size-4" aria-hidden="true" />
            </motion.button>
          </motion.form>
        </motion.div>

        <div
          ref={resultsRef}
          tabIndex={-1}
          role="region"
          aria-label="Answer and evidence"
          aria-busy={busy}
          className={cn("relative outline-none", !idle && "mt-8 flex flex-1 flex-col @3xl:mt-10")}
        >
          <AnimatePresence initial={false}>
            {idle ? null : (
              <div key="cards" className="mx-auto grid w-full max-w-[60rem] flex-1 grid-cols-1 gap-3 px-3 pb-3 @xl:px-6 @xl:pb-6 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1.16fr)_minmax(0,1fr)] @3xl:px-6 @3xl:pb-0">
                <motion.div key="answer" {...cardMotion(1)} className="flex min-w-0 flex-col @3xl:order-2">
                  <div data-card className="flex flex-1 flex-col rounded-[20px] bg-white p-4 @xl:p-5 shadow-[0_24px_50px_-24px_rgb(6_20_90/0.55)] @3xl:rounded-b-none @3xl:px-6 @3xl:pt-5">
                    <p className="flex items-center gap-2 text-[13px] text-[#55618c]">
                      {status === "unsure" && sideOn ? <span aria-hidden="true" className="size-2 rounded-full bg-[#b86a00]" /> : null}
                      {status === "unsure" ? "Not sure yet" : "The answer"}
                    </p>
                    {failed ? (
                      <div className="mt-2">
                        <p className="text-[22px] leading-[1.22] font-semibold tracking-[-0.015em] text-[#0c1440]">That did not go through.</p>
                        <p className="mt-2 text-[13.5px] leading-5 text-[#55618c]">Nothing was changed. Try again, or ask about a shorter stretch.</p>
                        <button
                          type="button"
                          onClick={() => ask(asked)}
                          className="mt-4 inline-flex h-11 cursor-pointer items-center rounded-full bg-[#0c1648] px-5 text-[14px] font-semibold text-white outline-none hover:bg-[#1a2a73] focus-visible:ring-2 focus-visible:ring-[#2453e6] focus-visible:ring-offset-2"
                        >
                          Try again
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="mt-1.5 grid min-h-[3.4rem] *:[grid-area:1/1]">
                          <p className={cn("max-w-[15rem] text-[22px] leading-[1.22] font-semibold tracking-[-0.015em] text-balance text-[#0c1440] @3xl:text-[23px]", !written && "invisible")}>
                            {words(shownAnswer.sentence)}
                          </p>
                          <Skeleton show={!written} lines={["w-11/12", "w-3/5"]} tall />
                        </div>
                        <div className="mt-2.5 grid min-h-5 *:[grid-area:1/1]">
                          <p
                            className={cn(
                              "text-[13.5px] leading-5 text-[#55618c] transition-opacity duration-300 motion-reduce:transition-none",
                              written && !streaming ? "opacity-100" : "invisible opacity-0",
                            )}
                          >
                            {shownAnswer.detail}
                          </p>
                          <Skeleton show={!written || streaming} lines={["w-3/4"]} />
                        </div>
                      </>
                    )}
                    {shownAnswer.chart?.length && !failed ? (
                      <Bars
                        bars={shownAnswer.chart}
                        grown={grown}
                        marked={markedOn}
                        active={activeSource}
                        unsure={status === "unsure"}
                        reduceMotion={reduceMotion === true}
                      />
                    ) : null}
                  </div>
                </motion.div>

                <motion.div key="sources" {...cardMotion(0)} className="flex min-w-0 flex-col gap-2 @3xl:order-1 @3xl:pt-16">
                  <div data-card className="flex min-h-12 items-center gap-2.5 rounded-2xl bg-white px-4 shadow-[0_18px_40px_-24px_rgb(6_20_90/0.55)]">
                    <span aria-hidden="true" className="relative inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[#dde8fd] text-[#1a46d0]">
                      {busy && ticked < count ? (
                        <span className="size-3 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none" />
                      ) : failed || count === 0 ? (
                        <span className="h-0.5 w-2 rounded bg-current" />
                      ) : (
                        <Check className="size-3" strokeWidth={3} />
                      )}
                    </span>
                    <p className="text-[14px] font-semibold text-[#0c1440] tabular-nums">
                      {failed || count === 0
                        ? "Nothing was read"
                        : ticked < count
                          ? `Reading ${ticked + 1} of ${count} tables`
                          : `Read ${count} ${count === 1 ? "table" : "tables"}`}
                    </p>
                  </div>
                  <div data-card className="flex-1 rounded-[20px] bg-white px-2 pt-4 pb-3 shadow-[0_24px_50px_-24px_rgb(6_20_90/0.55)] @3xl:rounded-b-none">
                    <h3 id={`${uid}from`} className="px-2.5 pb-1.5 text-[13px] font-normal text-[#55618c]">
                      Where it came from
                    </h3>
                    <ul aria-labelledby={`${uid}from`}>
                      {sources.map((source, i) => {
                        const done = !failed && i < ticked;
                        const ticking = busy && ticked < count;
                        const describedBy = `${uid}r${i} ${uid}hint`;
                        const inner = (
                          <>
                            <span aria-hidden="true" className={cn("absolute left-2.5 flex size-4 items-center justify-center text-[#1a46d0] transition-opacity duration-200 motion-reduce:transition-none", ticking ? "opacity-100" : "opacity-0")}>
                              {done ? <Check className="size-3.5" strokeWidth={3} /> : <span className="size-1.5 rounded-full bg-[#aebfe8]" />}
                            </span>
                            <span className={cn("min-w-0 flex-1 truncate text-[14px] font-semibold transition-[translate,opacity] duration-300 motion-reduce:transition-none", ticking && "translate-x-6", done ? "opacity-100" : "opacity-70")}>
                              {source.name}
                            </span>
                            <span id={`${uid}r${i}`} className={cn("shrink-0 text-[14px] text-[#55618c] transition-opacity duration-300 motion-reduce:transition-none", done ? "opacity-100" : "opacity-0")}>
                              {source.range}
                            </span>
                          </>
                        );
                        const shared = {
                          "aria-describedby": describedBy,
                          onPointerEnter: () => setHovered(source.id),
                          onPointerLeave: () => setHovered(null),
                          onFocus: () => setFocused(source.id),
                          onBlur: () => setFocused(null),
                          className: cn(
                            "relative flex min-h-10 w-full items-center gap-3 rounded-xl px-2.5 text-left text-[#0c1440] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#2453e6] pointer-coarse:min-h-11",
                            activeSource === source.id ? "bg-[#e8effd]" : "bg-transparent",
                          ),
                        };
                        return (
                          <li key={source.id}>
                            {source.href ? (
                              <a href={source.href} {...shared}>
                                {inner}
                              </a>
                            ) : (
                              <button type="button" aria-pressed={pinned === source.id} onClick={() => setPinned((p) => (p === source.id ? null : source.id))} {...shared}>
                                {inner}
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                    <span id={`${uid}hint`} className="sr-only">
                      Marks the parts of the answer that came from this source.
                    </span>
                  </div>
                </motion.div>

                <motion.div key="next" {...cardMotion(2)} className="flex min-w-0 flex-col gap-2 @3xl:order-3 @3xl:pt-16">
                  {shownFigure ? (
                    <div data-card className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl bg-white py-2 pr-2.5 pl-4 shadow-[0_18px_40px_-24px_rgb(6_20_90/0.55)]">
                      <p className="text-[14px] font-semibold text-[#0c1440]">{shownFigure.label}</p>
                      <p
                        className={cn(
                          "rounded-full bg-[#dde8fd] px-3 py-1 text-[13px] font-semibold text-[#1538b8] transition-[opacity,scale] duration-300 motion-reduce:transition-none",
                          sideOn ? "scale-100 opacity-100" : "invisible scale-90 opacity-0",
                        )}
                      >
                        {shownFigure.value}
                      </p>
                    </div>
                  ) : null}
                  <div data-card className="flex-1 rounded-[20px] bg-white px-3 pt-4 pb-3 shadow-[0_24px_50px_-24px_rgb(6_20_90/0.55)] @3xl:rounded-b-none">
                    <h3 id={`${uid}next`} className="px-1.5 pb-2.5 text-[13px] font-normal text-[#55618c]">
                      Ask next
                    </h3>
                    <ul aria-labelledby={`${uid}next`} className="grid gap-2">
                      {followUps.map((next, i) => (
                        <li
                          key={`${i}${next}`}
                          className={cn(
                            "transition-[opacity,translate] duration-300 motion-reduce:transition-none",
                            sideOn || failed ? "translate-y-0 opacity-100" : "invisible translate-y-2 opacity-0",
                          )}
                        >
                          <button
                            type="button"
                            onClick={(event) => follow(next, event)}
                            className="flex min-h-11 w-full cursor-pointer items-center justify-center rounded-xl bg-[#e9f0fe] px-3 py-2 text-center text-[13.5px] leading-5 font-semibold text-[#0c1440] outline-none transition-colors hover:bg-[#d9e5fd] focus-visible:ring-2 focus-visible:ring-[#2453e6]"
                          >
                            {next}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>
        </div>

        {flight ? (
          <motion.span
            key={flight.key}
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 z-20 flex min-h-11 items-center justify-center rounded-full bg-[#e9f0fe] px-4 text-[13.5px] font-semibold whitespace-nowrap text-[#0c1440] shadow-lg"
            style={{ width: flight.width }}
            initial={{ x: flight.from.x, y: flight.from.y, opacity: 1 }}
            animate={{ x: flight.to.x, y: flight.to.y, opacity: [1, 1, 0] }}
            transition={{ duration: duration.slow, ease: ease.inOut, opacity: { duration: duration.slow, times: [0, 0.75, 1] } }}
            onAnimationComplete={() => setFlight(null)}
          >
            <span className="truncate">{flight.text}</span>
          </motion.span>
        ) : null}
        <p role="status" className="sr-only">
          {announcement}
        </p>
      </section>
    </ActiveSource.Provider>
  );
}

/** Placeholder lines while a card is still being filled. */
function Skeleton({ show, lines, tall = false }: { show: boolean; lines: readonly string[]; tall?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={cn("pointer-events-none flex flex-col gap-2 pt-1 transition-opacity duration-200 motion-reduce:transition-none", show ? "opacity-100" : "opacity-0")}
    >
      {lines.map((width) => (
        <span key={width} className={cn("rounded-full bg-[#e6ecfa]", tall ? "h-4" : "h-3", width)} />
      ))}
    </div>
  );
}

function Bars({
  bars,
  grown,
  marked,
  active,
  unsure,
  reduceMotion,
}: {
  bars: readonly SourcedAnswerBar[];
  grown: boolean;
  marked: boolean;
  active: string | null;
  unsure: boolean;
  reduceMotion: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const [focus, setFocus] = useState(-1);
  const safe = (value: number) => (Number.isFinite(value) ? Math.max(0, value) : 0);
  const top = Math.max(0, ...bars.map((bar) => safe(bar.value)));
  const share = (value: number) => (top > 0 ? Math.round((safe(value) / top) * 10000) / 100 : 0);
  // A bar that is zero or not yet grown keeps a small stub, so its slot stays visible.
  const clip = (value: number) => `inset(${grown ? Math.min(97, Math.round((100 - share(value)) * 100) / 100) : 97}% 0% 0% 0% round 8px 8px 3px 3px)`;
  const lit = active !== null && bars.some((bar) => bar.source === active);
  const stop = focus >= 0 && focus < bars.length ? focus : 0;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const n = bars.length;
    const next =
      event.key === "ArrowRight" ? (stop + 1) % n : event.key === "ArrowLeft" ? (stop - 1 + n) % n : event.key === "Home" ? 0 : event.key === "End" ? n - 1 : null;
    if (event.key === "Escape") setHover(null);
    if (next === null) return;
    event.preventDefault();
    setFocus(next);
    event.currentTarget.querySelectorAll("button")[next]?.focus();
  };

  return (
    <figure className={cn("mt-auto pt-8", !grown && "pointer-events-none")}>
      <div role="group" aria-label="Bars behind the answer. Arrow keys move between them." onKeyDown={onKeyDown} className="flex h-36 gap-1 @xl:gap-1.5 @3xl:h-40">
        {bars.map((bar, i) => {
          const value = bar.display ?? number.format(safe(bar.value));
          const explains = marked && bar.marked === true;
          const dim = lit && bar.source !== active;
          return (
            <button
              key={`${i}${bar.label}`}
              type="button"
              tabIndex={grown && i === stop ? 0 : -1}
              aria-label={`${bar.label}: ${value}${bar.marked ? ", explains the answer" : ""}`}
              onPointerEnter={() => setHover(i)}
              onPointerLeave={() => setHover(null)}
              onFocus={() => {
                setFocus(i);
                setHover(i);
              }}
              onBlur={() => setHover(null)}
              className="group relative h-full min-w-0 flex-1 cursor-default rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-[#2453e6]"
            >
              <motion.span
                aria-hidden="true"
                className="absolute inset-x-0 top-5 bottom-0 mx-auto max-w-7"
                initial={false}
                animate={{ opacity: dim ? 0.3 : 1 }}
                transition={{ duration: reduceMotion ? 0 : duration.quick }}
              >
                <motion.span
                  className="absolute inset-0 bg-[#d3e1fd]"
                  initial={false}
                  animate={{ clipPath: clip(bar.value) }}
                  transition={reduceMotion ? { duration: 0 } : { ...spring.smooth, delay: i * stagger.base }}
                />
                <motion.span
                  className={cn("absolute inset-0", unsure ? "bg-[#b86a00]" : "bg-[#1743d6]")}
                  initial={false}
                  animate={{
                    clipPath: clip(bar.value),
                    opacity: explains ? 1 : lit && bar.source === active ? 0.45 : 0,
                  }}
                  transition={reduceMotion ? { duration: 0 } : { ...spring.smooth, delay: i * stagger.base, opacity: { duration: duration.slow } }}
                />
              </motion.span>
              {hover === i && grown ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute top-0 z-10 -translate-y-1/2 rounded-md bg-[#0c1648] px-2 py-1 text-[12px] font-semibold whitespace-nowrap text-white tabular-nums",
                    i === 0 ? "left-0" : i === bars.length - 1 ? "right-0" : "left-1/2 -translate-x-1/2",
                  )}
                >
                  {value}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      <div aria-hidden="true" className="mt-2 flex gap-1 @xl:gap-1.5">
        {bars.map((bar, i) => (
          <span key={`${i}${bar.label}`} className={cn("min-w-0 flex-1 truncate text-center text-[11.5px]", marked && bar.marked ? "font-semibold text-[#0c1440]" : "text-[#55618c]")}>
            {bar.label}
          </span>
        ))}
      </div>
      <table className={cn("sr-only", !grown && "invisible")}>
        <caption>Bars behind the answer</caption>
        <thead>
          <tr>
            <th scope="col">Label</th>
            <th scope="col">Value</th>
          </tr>
        </thead>
        <tbody>
          {bars.map((bar, i) => (
            <tr key={`${i}${bar.label}`}>
              <th scope="row">{bar.label}</th>
              <td>{`${bar.display ?? number.format(safe(bar.value))}${bar.marked ? " (explains the answer)" : ""}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** A glossy tile with a quotation mark: the answer quotes what it read. */
function GlossyMark() {
  const id = useId().replace(/[^\w-]/g, "");
  return (
    <svg viewBox="0 0 64 60" aria-hidden="true" className="inline-block h-[0.94em] w-[1em] -rotate-6 align-[-0.14em] drop-shadow-[0_8px_10px_rgb(8_30_130/0.35)]">
      <defs>
        <linearGradient id={`${id}body`} x1="0.15" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#7fb0ff" />
          <stop offset="0.45" stopColor="#2f5fe8" />
          <stop offset="1" stopColor="#0d2388" />
        </linearGradient>
        <linearGradient id={`${id}shine`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.85" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d="M20 3h24c11 0 17 6 17 17v13c0 11-6 17-17 17H31L15 58l2-9C8 47 3 41 3 33V20C3 9 9 3 20 3Z" fill={`url(#${id}body)`} />
      <path d="M21 6h22c8 0 13 3 14 10-8 6-36 6-50 1 1-7 6-11 14-11Z" fill={`url(#${id}shine)`} />
      <path
        d="M30 19c-8 2-12 8-12 16a7 7 0 1 0 7-7c0-3 2-5 6-6ZM49 19c-8 2-12 8-12 16a7 7 0 1 0 7-7c0-3 2-5 6-6Z"
        fill="#fff"
      />
    </svg>
  );
}

/** One side of the static glass: two thick rounded panes with a bright rim. */
function Glass({ className }: { className: string }) {
  const id = useId().replace(/[^\w-]/g, "");
  const panes = [
    { x: -72, y: 24, size: 232, turn: -11 },
    { x: -118, y: 172, size: 224, turn: -6 },
  ];
  return (
    <svg viewBox="0 0 220 360" preserveAspectRatio="xMinYMax meet" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={`${id}fill`} x1="0.2" y1="0" x2="0.7" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.36" />
          <stop offset="0.4" stopColor="#fff" stopOpacity="0.12" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.02" />
        </linearGradient>
        <linearGradient id={`${id}rim`} x1="0.9" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.95" />
          <stop offset="0.5" stopColor="#d6e8ff" stopOpacity="0.5" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.08" />
        </linearGradient>
        <filter id={`${id}soft`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="3.5" />
        </filter>
      </defs>
      {panes.map((pane) => (
        <g key={pane.y} transform={`rotate(${pane.turn} ${pane.x + pane.size / 2} ${pane.y + pane.size / 2})`}>
          <rect x={pane.x} y={pane.y} width={pane.size} height={pane.size} rx="50" fill={`url(#${id}fill)`} stroke={`url(#${id}rim)`} strokeWidth="1.6" />
          <rect x={pane.x + 11} y={pane.y + 11} width={pane.size - 22} height={pane.size - 22} rx="40" fill="none" stroke={`url(#${id}rim)`} strokeWidth="8" opacity="0.75" filter={`url(#${id}soft)`} />
        </g>
      ))}
    </svg>
  );
}

/** Ground, light from above, a faint grid and the glass at both sides. All still. */
function Backdrop({ narrow }: { narrow: boolean }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
      <div className="absolute inset-0 bg-[linear-gradient(180deg,#d8eaff_0,#b6d5fe_7rem,#84b1fb_19rem,#5189f7_29rem,#326cf0_40rem,#2a5ce2_100%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(rgb(255_255_255/0.13)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255/0.13)_1px,transparent_1px)] bg-size-[36px_36px] bg-position-[center_top] [mask-image:linear-gradient(180deg,transparent_6rem,#000_18rem,transparent_100%)]" />
      <div
        className={cn(
          "absolute inset-x-0 top-0 h-[34rem] origin-top transition-transform duration-700 ease-out motion-reduce:transition-none",
          narrow ? "scale-x-75" : "scale-x-125",
        )}
      >
        <div className="absolute inset-0 bg-[radial-gradient(60%_75%_at_50%_0%,rgb(255_255_255/0.92),rgb(255_255_255/0.3)_45%,transparent_100%)]" />
        <div className="absolute inset-0 bg-[conic-gradient(from_118deg_at_50%_-14%,transparent_0deg,rgb(255_255_255/0.28)_9deg,transparent_18deg,rgb(255_255_255/0.16)_29deg,transparent_37deg,rgb(255_255_255/0.5)_47deg,transparent_56deg,rgb(255_255_255/0.2)_66deg,transparent_75deg,rgb(255_255_255/0.42)_84deg,transparent_93deg,rgb(255_255_255/0.22)_104deg,transparent_124deg)] [mask-image:linear-gradient(180deg,#000_10%,transparent_90%)]" />
      </div>
      <Glass className="absolute bottom-0 left-0 h-[22rem] w-[13.4rem] @max-3xl:top-40 @max-3xl:bottom-auto @max-3xl:h-56 @max-3xl:w-34 @max-3xl:opacity-60 @5xl:h-[29rem] @5xl:w-[17.75rem]" />
      <Glass className="absolute right-0 bottom-0 h-[21rem] w-[12.8rem] -scale-x-100 @max-3xl:top-52 @max-3xl:bottom-auto @max-3xl:h-52 @max-3xl:w-32 @max-3xl:opacity-60 @5xl:h-[28rem] @5xl:w-[17.1rem]" />
    </div>
  );
}
