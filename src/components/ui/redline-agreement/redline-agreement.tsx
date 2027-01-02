"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { animate, motion, useMotionValue, useReducedMotion, type MotionValue } from "motion/react";
import { FileText, Pause, Play, RotateCcw, Signature } from "lucide-react";
import { cn } from "@/lib/utils";
import { duration, ease, spring } from "@/lib/motion";

/** What has been decided about a change. */
export type RedlineResolution = "accepted" | "rejected";

export interface RedlineChange {
  /** Stable identity, passed to `onResolve`. */
  id: string;
  /** Words struck out. Leave empty for a pure addition. */
  remove?: string;
  /** Words written in their place. Leave empty for a pure removal. */
  insert?: string;
  /** Id of the author who proposed it. */
  author: string;
  /** Controls the change from your data. Left out, the card keeps the decision itself. */
  state?: "pending" | RedlineResolution;
}

export interface RedlineClause {
  /** Stable identity. */
  id: string;
  /** Clause heading. It is numbered automatically. */
  heading: string;
  /** The clause text in order: plain strings and changes. */
  parts: readonly (string | RedlineChange)[];
}

export interface RedlineAuthor {
  /** Id that changes and the message refer to. */
  id: string;
  /** Name shown on the cursor, the avatar and the change. */
  name: string;
  /** Side of the agreement, shown with the name in the chat note. */
  side?: string;
  /** Cursor and avatar color, dark enough for white text. */
  color?: string;
  /** Portrait image. Without it the avatar shows the first letter. */
  avatar?: string;
}

export interface RedlineMessage {
  /** Id of the author who sends it. */
  author: string;
  /** A short line of text. */
  text: string;
}

export interface RedlineAgreementProps {
  /** Name of the document, on the card and as the accessible name. @default "Letting agreement" */
  title?: string;
  /** Numbered clauses with their changes. */
  clauses?: readonly RedlineClause[];
  /** The people who edit. Each one with a change gets a cursor in demo mode. */
  authors?: readonly RedlineAuthor[];
  /** "demo" plays the scene with moving cursors. "review" shows the marked-up document as it is. @default "demo" */
  mode?: "demo" | "review";
  /** Called when a change is accepted or rejected. */
  onResolve?: (id: string, resolution: RedlineResolution) => void;
  /** Called by the Sign button. A returned promise shows "Signing" until it settles; a rejection leaves the card unsigned. */
  onSign?: () => void | Promise<unknown>;
  /** Controlled signed state. A signed card is locked. */
  signed?: boolean;
  /** Lines of the headline. One is bright at a time, ending on the last. */
  headline?: readonly string[];
  /** A short chat note that overlaps the card's corner. */
  message?: RedlineMessage;
  /** Classes for the root. */
  className?: string;
}

const ACCENT = "#a8174a";
const AUTHOR_COLORS = ["#1b1320", ACCENT, "#1d4d8f", "#17603f"] as const;

const SAMPLE_AUTHORS: readonly RedlineAuthor[] = [
  { id: "lena", name: "Lena", side: "Corvane Bakery", color: AUTHOR_COLORS[0] },
  { id: "felix", name: "Felix", side: "Landlord", color: AUTHOR_COLORS[1] },
];

const SAMPLE_CLAUSES: readonly RedlineClause[] = [
  { id: "premises", heading: "The premises", parts: ["The corner shop on Mill Lane, with the back kitchen, the store room and the yard."] },
  {
    id: "rent",
    heading: "Rent",
    parts: ["Corvane Bakery pays the rent ", { id: "rent-when", remove: "every quarter in advance", insert: "on the first of each month", author: "lena" }, "."],
  },
  {
    id: "hours",
    heading: "Early baking",
    parts: ["The ovens may be lit from ", { id: "oven-hour", remove: "seven", insert: "five", author: "felix" }, " in the morning, with the vents kept clear."],
  },
  { id: "term", heading: "Term", parts: ["The lease runs for five years and may be renewed once by either side."] },
];

const SAMPLE_MESSAGE: RedlineMessage = { author: "felix", text: "Five is fine with us. Ready to sign." };

const SAMPLE_HEADLINE: readonly string[] = ["You ask.", "They answer.", "The words change.", "Then you both sign."];

const colorOf = (author: RedlineAuthor, authors: readonly RedlineAuthor[]) =>
  author.color ?? AUTHOR_COLORS[Math.max(0, authors.indexOf(author)) % AUTHOR_COLORS.length];
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const span = (value: number, from: number, to: number) => clamp((value - from) / (to - from));
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const round = (value: number) => Math.round(value * 100) / 100;
/** Words with their trailing spaces, so that a line breaks the same with or without spans. */
const tokens = (text: string) => text.match(/\s*\S+\s*|\s+/g) ?? [];

interface Point {
  x: number;
  y: number;
}

interface Scene {
  /** Which headline line is bright. */
  line: number;
  /** The chat note has arrived. */
  note: boolean;
  /** Both sides agree. */
  agreed: boolean;
  /** The clock has reached the end. */
  done: boolean;
}

/** Times of the scene in seconds: one slot per change, then the note, then agreement. */
function timeline(changes: number) {
  const slot = changes > 0 ? Math.min(2.8, 5.8 / changes) : 0;
  const written = 0.5 + changes * slot;
  const note = written + 0.6;
  const agreed = note + 0.9;
  return { slot, note, agreed, end: agreed + 0.8, start: (index: number) => 0.5 + index * slot };
}

interface CursorValues {
  x: MotionValue<number>;
  y: MotionValue<number>;
  opacity: MotionValue<number>;
}

interface Flip {
  rects: Map<string, DOMRect>;
  ghosts: { text: string; rect: DOMRect; color: string; struck: boolean }[];
  refocus: boolean;
}

export function RedlineAgreement({
  title = "Letting agreement",
  clauses = SAMPLE_CLAUSES,
  authors = SAMPLE_AUTHORS,
  mode = "demo",
  onResolve,
  onSign,
  signed,
  headline = SAMPLE_HEADLINE,
  message,
  className,
}: RedlineAgreementProps) {
  const reduceMotion = useReducedMotion();
  const uid = useId();
  const demo = mode === "demo";
  const note = message ?? (clauses === SAMPLE_CLAUSES ? SAMPLE_MESSAGE : undefined);

  const changes = clauses.flatMap((clause) => clause.parts.filter((part): part is RedlineChange => typeof part !== "string"));
  const [decided, setDecided] = useState<Record<string, RedlineResolution>>({});
  const statusOf = (change: RedlineChange) => change.state ?? decided[change.id] ?? "pending";
  const pending = changes.filter((change) => statusOf(change) === "pending");
  const statusKey = changes.map((change) => `${change.id}:${statusOf(change)}`).join("|");
  const changeKey = changes.map((change) => `${change.id}/${change.author}/${change.remove ?? ""}/${change.insert ?? ""}`).join("|");

  const [ownSigned, setOwnSigned] = useState(false);
  const [signing, setSigning] = useState(false);
  const [signFailed, setSignFailed] = useState(false);
  const isSigned = signed ?? ownSigned;

  const [scene, setScene] = useState<Scene>(() => ({ line: Math.max(0, headline.length - 1), note: true, agreed: true, done: true }));
  const [paused, setPaused] = useState(false);
  const [run, setRun] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const agreed = isSigned || (demo ? scene.agreed || pending.length === 0 : pending.length === 0);
  const line = demo ? scene.line : headline.length - 1;
  const noteShown = !demo || scene.note;

  const stageRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const signRef = useRef<HTMLButtonElement>(null);
  const time = useRef(0);
  const painter = useRef<(t: number) => void>(() => {});
  const flip = useRef<Flip | null>(null);
  const flights = useRef<{ stop: () => void; element: HTMLElement }[]>([]);
  const alive = useRef(true);

  const cursorAuthors = authors.filter((author) => changes.some((change) => change.author === author.id));
  const cursors = useRef(new Map<string, CursorValues>());

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // The clock reads the newest changes from here, so a new array identity does not restart it.
  const latest = useRef(changes);
  useLayoutEffect(() => {
    latest.current = changes;
  });

  // The scene: one clock, written straight to the DOM. State changes only at its few beats.
  useEffect(() => {
    const stage = stageRef.current;
    const body = bodyRef.current;
    if (!stage || !body) return;
    const list = latest.current;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const times = timeline(list.length);
    let frame = 0;
    let last = 0;
    let visible = false;

    const point = (element: Element | null | undefined, side: "start" | "end"): Point | null => {
      const rects = element?.getClientRects();
      const rect = rects && rects.length ? rects[side === "start" ? 0 : rects.length - 1] : undefined;
      if (!rect) return null;
      const base = stage.getBoundingClientRect();
      // A zoomed or scaled ancestor changes the rects but not the layout box.
      const scale = stage.offsetWidth ? base.width / stage.offsetWidth : 1;
      return { x: ((side === "start" ? rect.left : rect.right) - base.left) / scale, y: (rect.top + rect.height * 0.62 - base.top) / scale };
    };

    const paint = (t: number) => {
      const beat = headline.length > 1 ? times.agreed / (headline.length - 1) : Number.POSITIVE_INFINITY;
      const next: Scene = {
        line: Math.max(0, Math.min(headline.length - 1, Math.floor((t + 1e-6) / beat))),
        note: t >= times.note,
        agreed: t >= times.agreed,
        done: t >= times.end,
      };
      setScene((before) =>
        before.line === next.line && before.note === next.note && before.agreed === next.agreed && before.done === next.done ? before : next,
      );

      const places = new Map<string, Point>();
      list.forEach((change, index) => {
        const element = body.querySelector<HTMLElement>(`[data-change="${CSS.escape(change.id)}"]`);
        if (!element) return;
        const p = times.slot > 0 ? clamp((t - times.start(index)) / times.slot) : 1;
        const select = span(p, 0.3, 0.48);
        const strike = span(p, 0.48, 0.65);
        const typed = span(p, 0.65, 0.98);
        element.dataset.ready = p >= 0.98 ? "true" : "false";

        const struck = element.querySelectorAll<HTMLElement>("[data-strike]");
        struck.forEach((mark, i) => {
          mark.style.transform = `scaleX(${round(clamp(strike * struck.length - i))})`;
        });
        const picked = element.querySelectorAll<HTMLElement>("[data-select]");
        picked.forEach((mark, i) => {
          mark.style.transform = `scaleX(${round(clamp(select * picked.length - i))})`;
          mark.style.opacity = strike >= 1 ? "0" : "1";
        });
        const del = element.querySelector("del");
        if (del) del.dataset.struck = strike >= 1 ? "true" : "false";

        const words = element.querySelectorAll<HTMLElement>("[data-typed]");
        let budget = Math.round(typed * Array.from(words).reduce((sum, word) => sum + (word.dataset.typed?.length ?? 0), 0));
        words.forEach((word) => {
          const full = word.dataset.typed ?? "";
          const node = word.firstChild;
          if (node instanceof Text) {
            const text = full.slice(0, Math.max(0, budget));
            if (node.data !== text) node.data = text;
          }
          budget -= full.length;
        });

        // Where this author's cursor belongs during the slot.
        if (p <= 0) return;
        const box = element.querySelector("del") ?? element.querySelector("ins") ?? element;
        const from = point(box, "start");
        const to = point(box, "end");
        if (!from || !to) return;
        const written = Array.from(words).filter((word) => word.textContent).at(-1);
        const tip = point(written, "end") ?? point(element.querySelector("del") ? box : element, "end") ?? to;
        const home: Point = { x: index % 2 ? stage.offsetWidth + 24 : -24, y: stage.offsetHeight * (index % 2 ? 0.86 : 0.7) };
        const previous = places.get(change.author) ?? home;
        let at: Point;
        if (p < 0.3) {
          const k = inOut(p / 0.3);
          at = { x: previous.x + (from.x - previous.x) * k, y: previous.y + (from.y - previous.y) * k - Math.sin(k * Math.PI) * 18 };
        } else if (p < 0.48) {
          at = { x: from.x + (to.x - from.x) * inOut(select), y: from.y + (to.y - from.y) * inOut(select) };
        } else if (p < 0.65) {
          at = to;
        } else {
          const rest = inOut(span(p, 0.98, 1));
          at = { x: tip.x + rest * 10, y: tip.y + rest * 8 };
        }
        places.set(change.author, at);
      });

      cursors.current.forEach((cursor, author) => {
        const at = places.get(author);
        cursor.opacity.set(at ? 1 : 0);
        if (!at) return;
        cursor.x.set(round(Math.max(0, Math.min(at.x, stage.offsetWidth - 58))));
        cursor.y.set(round(at.y));
      });
    };
    painter.current = paint;

    const tick = (now: number) => {
      frame = 0;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      time.current = Math.min(times.end, time.current + dt);
      paint(time.current);
      if (time.current < times.end) schedule();
    };
    const schedule = () => {
      if (!frame && demo && visible && !paused && open === null && !document.hidden && !media.matches && time.current < times.end) {
        frame = requestAnimationFrame(tick);
      }
    };
    // Draws the current moment once, then keeps the clock going if it may.
    let once = 0;
    const wake = () => {
      last = 0;
      cancelAnimationFrame(once);
      once = requestAnimationFrame(() => {
        // Review mode and reduced motion show the finished document.
        if (!demo || media.matches) time.current = times.end;
        paint(time.current);
        schedule();
      });
    };

    const io = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
      if (!visible) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
      wake();
    }, { threshold: 0.25 });
    io.observe(stage);
    const ro = new ResizeObserver(wake);
    ro.observe(stage);
    document.addEventListener("visibilitychange", wake);
    media.addEventListener("change", wake);
    document.fonts?.ready.then(() => {
      if (alive.current && painter.current === paint) wake();
    });
    wake();
    return () => {
      painter.current = () => {};
      cancelAnimationFrame(frame);
      cancelAnimationFrame(once);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", wake);
      media.removeEventListener("change", wake);
    };
  }, [demo, paused, open, run, changeKey, statusKey, headline.length]);

  // Anything the reader does ends the show, so nothing moves under their hands.
  const finish = () => {
    if (!demo) return;
    time.current = timeline(changes.length).end;
    painter.current(time.current);
  };

  const resolve = (change: RedlineChange, resolution: RedlineResolution, event: MouseEvent<HTMLButtonElement>) => {
    if (isSigned) return;
    finish();
    const body = bodyRef.current;
    if (body) {
      const rects = new Map<string, DOMRect>();
      body.querySelectorAll<HTMLElement>("[data-key]").forEach((word) => rects.set(word.dataset.key ?? "", word.getBoundingClientRect()));
      const leaving = body.querySelectorAll<HTMLElement>(
        `[data-change="${CSS.escape(change.id)}"] ${resolution === "accepted" ? "del" : "ins"} [data-key]`,
      );
      flip.current = {
        rects,
        ghosts: Array.from(leaving, (word) => ({
          text: word.textContent ?? "",
          rect: word.getBoundingClientRect(),
          color: getComputedStyle(word).color,
          struck: resolution === "accepted",
        })),
        refocus: event.currentTarget.matches(":focus-visible"),
      };
    }
    setOpen(null);
    if (change.state === undefined) setDecided((before) => ({ ...before, [change.id]: resolution }));
    setNotice(resolution === "accepted" ? "Change accepted." : "Change rejected.");
    onResolve?.(change.id, resolution);
  };

  // After a decision the remaining words glide to their new places and the dropped ones fade away.
  useLayoutEffect(() => {
    const before = flip.current;
    flip.current = null;
    const body = bodyRef.current;
    const layer = ghostRef.current;
    const stage = stageRef.current;
    if (!before || !body || !layer || !stage) return;
    if (before.refocus) {
      (body.querySelector<HTMLElement>("[data-accept]") ?? signRef.current)?.focus({ preventScroll: true });
    }
    if (reduceMotion) return;
    flights.current.forEach((flight) => {
      flight.stop();
      flight.element.style.transform = "";
      flight.element.style.display = "";
    });
    flights.current = [];
    const words = Array.from(body.querySelectorAll<HTMLElement>("[data-key]"));
    const now = words.map((word) => word.getBoundingClientRect());
    words.forEach((word, i) => {
      const old = before.rects.get(word.dataset.key ?? "");
      const rect = now[i];
      if (!old || !rect) return;
      const dx = round(old.left - rect.left);
      const dy = round(old.top - rect.top);
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
      word.style.display = "inline-block";
      const controls = animate(word, { x: [dx, 0], y: [dy, 0] }, spring.smooth);
      flights.current.push({ stop: () => controls.stop(), element: word });
      controls.then(() => {
        word.style.display = "";
        word.style.transform = "";
      });
    });
    const base = stage.getBoundingClientRect();
    for (const ghost of before.ghosts) {
      const element = document.createElement("span");
      element.textContent = ghost.text;
      element.className = cn("absolute whitespace-pre text-[14px] leading-[1.7]", ghost.struck && "line-through");
      element.style.left = `${round(ghost.rect.left - base.left)}px`;
      element.style.top = `${round(ghost.rect.top - base.top)}px`;
      element.style.color = ghost.color;
      layer.append(element);
      const fade = element.animate(
        [
          { opacity: 1, transform: "translateY(0)" },
          { opacity: 0, transform: "translateY(10px)" },
        ],
        { duration: duration.slow * 1000, easing: `cubic-bezier(${ease.out.join(",")})`, fill: "forwards" },
      );
      fade.onfinish = () => element.remove();
    }
  }, [statusKey, reduceMotion]);

  // Keep the change menu inside the card, and close it on a press anywhere else.
  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!open || !body) return;
    const menu = body.querySelector<HTMLElement>(`[data-change="${CSS.escape(open)}"] [data-menu]`);
    if (!menu) return;
    menu.style.translate = "0px 0px";
    const rect = menu.getBoundingClientRect();
    const frame = body.getBoundingClientRect();
    const shift = Math.min(0, frame.right - 8 - rect.right) + Math.max(0, frame.left + 8 - rect.left);
    menu.style.translate = `${round(shift)}px 0px`;
    const change = menu.closest("[data-change]");
    const away = (event: PointerEvent) => {
      if (!(event.target instanceof Node) || !change?.contains(event.target)) setOpen(null);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const sign = () => {
    if (!agreed || isSigned || signing) return;
    finish();
    setOpen(null);
    setSignFailed(false);
    const done = () => {
      if (!alive.current) return;
      setSigning(false);
      if (signed === undefined) setOwnSigned(true);
      setNotice("Signed.");
    };
    const fail = () => {
      if (!alive.current) return;
      setSigning(false);
      setSignFailed(true);
      setNotice("Signing did not go through.");
    };
    let result: void | Promise<unknown>;
    try {
      result = onSign?.();
    } catch {
      fail();
      return;
    }
    if (result && typeof result.then === "function") {
      setSigning(true);
      result.then(done, fail);
    } else {
      done();
    }
  };

  const reviewNext = () => {
    finish();
    bodyRef.current?.querySelector<HTMLElement>("[data-accept]")?.focus();
  };

  const noteAuthor = note ? authors.find((author) => author.id === note.author) : undefined;
  const untouched = pending.length === changes.length && !isSigned;

  return (
    <section aria-label={title} className={cn("@container relative isolate w-full overflow-hidden rounded-[28px] bg-[#2b0820] text-left", className)}>
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-[radial-gradient(72%_36%_at_0%_103%,#fffaf8_0%,#fffaf8_36%,rgb(255_250_248/0)_100%),radial-gradient(78%_50%_at_103%_105%,#fffaf8_0%,#fffaf8_32%,rgb(255_250_248/0)_100%),radial-gradient(48%_34%_at_100%_52%,rgb(232_52_88/0.85),transparent),radial-gradient(70%_34%_at_56%_90%,rgb(255_150_120/0.9),transparent),linear-gradient(162deg,#1f0519_0%,#320822_30%,#640d34_49%,#c21c4e_64%,#ee5560_74%,#fba58a_84%,#fddfd2_93%,#fffaf8_100%)]"
      />
      <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-x-10 gap-y-10 px-3 py-10 @xl:px-8 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] @3xl:py-16 @5xl:px-14">
        <div className="min-w-0 px-2 @xl:px-0 @3xl:-mt-8">
          {headline.length ? (
            <h2 className="text-[clamp(2rem,5.1cqw,3.5rem)] leading-[1.17] font-normal tracking-[-0.03em] text-white">
              {headline.map((text, i) => (
                <span key={`${i}${text}`} className={cn("block transition-opacity duration-500 motion-reduce:transition-none", i === line ? "opacity-100" : "opacity-60")}>
                  {text}
                </span>
              ))}
            </h2>
          ) : null}
          {demo ? (
            <button
              type="button"
              disabled={scene.done && !untouched}
              onClick={() => {
                if (scene.done) {
                  time.current = 0;
                  setPaused(false);
                  setRun((n) => n + 1);
                } else {
                  setPaused((p) => !p);
                }
              }}
              className="mt-6 inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl bg-[#1b0514]/65 px-4 text-[14px] font-medium text-white ring-1 ring-white/25 outline-none hover:bg-[#1b0514]/80 focus-visible:ring-2 focus-visible:ring-white disabled:invisible motion-reduce:hidden"
            >
              {scene.done ? <RotateCcw className="size-4" aria-hidden="true" /> : paused ? <Play className="size-4" aria-hidden="true" /> : <Pause className="size-4" aria-hidden="true" />}
              {scene.done ? "Play again" : paused ? "Resume demo" : "Pause demo"}
            </button>
          ) : null}
        </div>

        <div ref={stageRef} className="relative mx-auto flex w-full max-w-[26rem] min-w-0 flex-col">
          <article aria-labelledby={`${uid}t`} className="rounded-2xl bg-white shadow-[0_40px_80px_-28px_rgb(60_6_35/0.55),0_8px_24px_-12px_rgb(60_6_35/0.3)]">
            <header className="flex items-center gap-2.5 border-b border-[#eee8ec] px-5 py-3.5">
              <FileText className="size-4 shrink-0 text-[#5d5560]" aria-hidden="true" />
              <p id={`${uid}t`} className="min-w-0 flex-1 truncate text-[14px] font-medium text-[#231a24]">
                {title}
              </p>
              <span className="flex shrink-0 -space-x-2">
                {authors.map((author) => (
                  <Avatar key={author.id} author={author} color={colorOf(author, authors)} />
                ))}
              </span>
            </header>
            <div className="grid px-5 py-5 *:[grid-area:1/1]">
              <div ref={bodyRef} className="relative space-y-4 self-start">
                <Clauses
                  live
                  clauses={clauses}
                  authors={authors}
                  statusOf={statusOf}
                  open={open}
                  locked={isSigned}
                  onOpen={setOpen}
                  onAct={finish}
                  onDecide={resolve}
                />
              </div>
              {/* The marked-up text, unseen, so the card never changes height while words come and go. */}
              <div aria-hidden="true" inert className="invisible space-y-4">
                <Clauses clauses={clauses} authors={authors} statusOf={() => "pending"} locked />
              </div>
            </div>
            <footer className="flex min-h-[4.5rem] flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-b-2xl border-t border-[#eee8ec] bg-[#faf7f8] px-5 py-3">
              <div className="flex min-h-11 items-center gap-2 text-[14px] text-[#231a24]">
                {agreed ? (
                  <>
                    <motion.svg
                      key={run}
                      viewBox="0 0 16 16"
                      aria-hidden="true"
                      className="size-4 shrink-0 text-[#a8174a]"
                      initial={{ clipPath: "inset(0% 100% 0% 0%)" }}
                      animate={{ clipPath: "inset(0% 0% 0% 0%)" }}
                      transition={{ duration: reduceMotion ? 0 : duration.slow, ease: ease.out }}
                    >
                      <path d="m2.5 8.5 3.6 3.6 7.4-8.2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                    </motion.svg>
                    <span>{isSigned ? "Agreed and locked" : "Both sides agree"}</span>
                  </>
                ) : demo ? (
                  <span className="text-[#5d5560]">Settling the wording</span>
                ) : (
                  <button
                    type="button"
                    onClick={reviewNext}
                    className="-ml-2 h-11 cursor-pointer rounded-lg px-2 text-left underline decoration-[#231a24]/30 underline-offset-4 outline-none hover:decoration-[#231a24] focus-visible:ring-2 focus-visible:ring-[#a8174a]"
                  >
                    {pending.length} {pending.length === 1 ? "change" : "changes"} to settle
                  </button>
                )}
              </div>
              {isSigned ? (
                <div className="ml-auto flex flex-col items-center">
                  <motion.svg
                    viewBox="0 0 128 40"
                    aria-hidden="true"
                    className="h-9 w-32 text-[#1b1320]"
                    initial={{ clipPath: "inset(0% 100% 0% 0%)" }}
                    animate={{ clipPath: "inset(0% 0% 0% 0%)" }}
                    transition={{ duration: reduceMotion ? 0 : 1.1, ease: ease.inOut }}
                  >
                    <path
                      d="M5 30C13 14 22 3 25 9s-9 24-13 22 7-15 17-14 3 13 10 12 9-13 15-12-3 13 4 12 10-9 15-8 1 9 8 8 8-14 14-13-4 11 2 11 12-5 26-11"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </motion.svg>
                  <span className="w-36 border-t border-[#231a24]/30 pt-0.5 text-center text-[12px] text-[#5d5560]">Signed</span>
                </div>
              ) : (
                <button
                  ref={signRef}
                  type="button"
                  disabled={!agreed || signing}
                  aria-busy={signing}
                  onClick={sign}
                  className="ml-auto inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl bg-[#a8174a] px-4 text-[14px] font-semibold text-white outline-none transition-colors hover:bg-[#8c103c] focus-visible:ring-2 focus-visible:ring-[#a8174a] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-[#ebe5e9] disabled:text-[#6d6470]"
                >
                  <Signature className="size-4" aria-hidden="true" />
                  {signing ? "Signing" : "Sign now"}
                </button>
              )}
              {signFailed && !isSigned ? <p className="w-full text-[13px] text-[#9d1239]">That did not go through. Try again.</p> : null}
            </footer>
          </article>

          {note ? (
            <div
              className={cn(
                "z-10 mt-3 flex w-fit max-w-full items-center gap-3 rounded-2xl bg-white py-3 pr-4 pl-3 shadow-[0_22px_44px_-18px_rgb(60_6_35/0.5)] ring-1 ring-[#231a24]/5 transition-[opacity,translate] duration-500 ease-out motion-reduce:transition-none @3xl:-mt-4 @3xl:-ml-28",
                noteShown ? "translate-x-0 opacity-100" : "invisible -translate-x-6 opacity-0",
              )}
            >
              {noteAuthor ? <Avatar author={noteAuthor} color={colorOf(noteAuthor, authors)} large /> : null}
              <p className="min-w-0 text-[13.5px] leading-5 text-[#231a24]">
                <span className="block text-[12px] text-[#6d6470]">{[noteAuthor?.name, noteAuthor?.side].filter(Boolean).join(", ")}</span>
                {note.text}
              </p>
            </div>
          ) : null}

          {demo
            ? cursorAuthors.map((author) => (
                <Cursor key={author.id} author={author} color={colorOf(author, authors)} cursorsRef={cursors} />
              ))
            : null}
          <div ref={ghostRef} aria-hidden="true" className="pointer-events-none absolute inset-0" />
        </div>
      </div>
      <p role="status" className="sr-only">
        {notice}
      </p>
    </section>
  );
}

function Avatar({ author, color, large = false }: { author: RedlineAuthor; color: string; large?: boolean }) {
  return (
    <span
      role="img"
      aria-label={author.name}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center rounded-full bg-cover bg-center font-semibold text-white ring-2 ring-white",
        large ? "size-9 text-[14px]" : "size-7 text-[12px]",
      )}
      style={{ backgroundColor: color, backgroundImage: author.avatar ? `url(${JSON.stringify(author.avatar)})` : undefined }}
    >
      {author.avatar ? null : <span aria-hidden="true">{author.name.slice(0, 1)}</span>}
    </span>
  );
}

/** A named pointer. The scene moves it through Motion values, so nothing re-renders. */
function Cursor({
  author,
  color,
  cursorsRef,
}: {
  author: RedlineAuthor;
  color: string;
  cursorsRef: RefObject<Map<string, CursorValues>>;
}) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const opacity = useMotionValue(0);
  // Layout effects run before the scene's effect, so the first frame already finds every cursor.
  useLayoutEffect(() => {
    const map = cursorsRef.current;
    map.set(author.id, { x, y, opacity });
    return () => {
      map.delete(author.id);
    };
  }, [author.id, cursorsRef, x, y, opacity]);
  return (
    <motion.div aria-hidden="true" className="pointer-events-none absolute top-0 left-0 z-20 select-none" style={{ x, y, opacity }}>
      <svg viewBox="0 0 16 18" className="h-[18px] w-4 drop-shadow-[0_2px_3px_rgb(0_0_0/0.25)]">
        <path d="M1.5 1.5 14 8.2 8.3 9.6 5.6 15.5Z" fill={color} stroke="#fff" strokeWidth="1.3" strokeLinejoin="round" />
      </svg>
      <span className="ml-3 -mt-0.5 block w-max rounded-md px-2 py-0.5 text-[12px] leading-4 font-medium text-white shadow-md" style={{ background: color }}>
        {author.name}
      </span>
    </motion.div>
  );
}

interface ClausesProps {
  /** False for the unseen copy that only reserves height. */
  live?: boolean;
  clauses: readonly RedlineClause[];
  authors: readonly RedlineAuthor[];
  statusOf: (change: RedlineChange) => "pending" | RedlineResolution;
  open?: string | null;
  locked: boolean;
  onOpen?: (update: string | null | ((id: string | null) => string | null)) => void;
  onAct?: () => void;
  onDecide?: (change: RedlineChange, resolution: RedlineResolution, event: MouseEvent<HTMLButtonElement>) => void;
}

/** The numbered clauses as real text, with struck and added words and a menu for each open change. */
function Clauses({ live = false, clauses, authors, statusOf, open = null, locked, onOpen, onAct, onDecide }: ClausesProps) {
  const close = (id: string) => onOpen?.((current) => (current === id ? null : current));

  return clauses.map((clause, c) => (
    <div key={clause.id}>
      <h3 className="text-[14px] leading-6 font-semibold text-[#231a24]">
        {c + 1}. {clause.heading}
      </h3>
      <p className="mt-0.5 text-[14px] leading-[1.7] text-[#5d5560]">
        {clause.parts.map((part, p) => {
          const key = `${clause.id}:${p}`;
          // Each word is its own span so it can be struck, typed and moved on its own.
          const words = (text: string, role: string, typed = false, marks?: ReactNode) =>
            tokens(text).map((word, i) => (
              <span key={`${role}${i}`} data-key={live ? `${key}:${role}:${i}` : undefined} data-typed={typed && live ? word : undefined} className="relative whitespace-pre-wrap">
                {word}
                {marks}
              </span>
            ));
          if (typeof part === "string") return <span key={key}>{words(part, "t")}</span>;

          const status = statusOf(part);
          if (status !== "pending") {
            const kept = status === "accepted" ? words(part.insert ?? "", "ins") : words(part.remove ?? "", "del");
            return (
              <span key={key} data-change={live ? part.id : undefined}>
                {kept}
              </span>
            );
          }

          const author = authors.find((a) => a.id === part.author);
          const name = author?.name ?? "Someone";
          const inserted = part.insert ? `${part.remove ? " " : ""}${part.insert}` : "";
          const summary = [part.remove ? `remove "${part.remove}"` : "", part.insert ? `add "${part.insert}"` : ""].filter(Boolean).join(", ");
          const shown = live && !locked && open === part.id;
          const show = (element: HTMLElement) => {
            // A change the scene has not written yet has nothing to decide.
            if (!locked && element.dataset.ready !== "false") onOpen?.(part.id);
          };
          return (
            <span
              key={key}
              data-change={live ? part.id : undefined}
              className={cn("relative rounded-[3px]", live && !locked && "cursor-pointer", shown && "bg-[#f7e9ef]")}
              onPointerEnter={(event) => {
                if (live && event.pointerType === "mouse") show(event.currentTarget);
              }}
              onPointerLeave={(event) => {
                if (live && event.pointerType === "mouse" && !event.currentTarget.contains(document.activeElement)) close(part.id);
              }}
              onClick={(event) => {
                if (live) show(event.currentTarget);
              }}
              onBlur={(event) => {
                if (live && !event.currentTarget.contains(event.relatedTarget)) close(part.id);
              }}
              onKeyDown={(event: KeyboardEvent<HTMLSpanElement>) => {
                if (event.key === "Escape") onOpen?.(null);
              }}
            >
              {part.remove ? (
                <del data-struck="true" className="text-[#5d5560] no-underline transition-colors duration-300 data-[struck=true]:text-[#766d78] motion-reduce:transition-none">
                  <span className="sr-only select-none">removed: </span>
                  {words(
                    part.remove,
                    "del",
                    false,
                    <>
                      <span data-select aria-hidden="true" className="pointer-events-none absolute inset-0 origin-left bg-[#a8174a]/15" style={{ transform: "scaleX(0)" }} />
                      <span data-strike aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-[54%] h-[1.5px] origin-left bg-current" />
                    </>,
                  )}
                  <span className="sr-only select-none">, end of removed text.</span>
                </del>
              ) : null}
              {part.insert ? (
                <ins className="font-medium text-[#a8174a] underline decoration-[#a8174a]/35 decoration-1 underline-offset-4">
                  <span className="sr-only select-none"> added: </span>
                  {words(inserted, "ins", true)}
                  <span className="sr-only select-none">, end of added text.</span>
                </ins>
              ) : null}
              {live && !locked ? (
                <span
                  data-menu
                  role="group"
                  aria-label={`Change by ${name}`}
                  className={cn(
                    "absolute bottom-full left-0 z-30 block w-max cursor-default pb-1.5 transition-opacity duration-150 select-none motion-reduce:transition-none",
                    shown ? "opacity-100" : "pointer-events-none opacity-0",
                  )}
                  onClick={(event) => event.stopPropagation()}
                >
                  <span className="flex items-center gap-1 rounded-xl bg-[#1b1320] p-1 pl-3 text-[13px] leading-5 font-medium text-white shadow-[0_12px_30px_-8px_rgb(30_5_20/0.5)]">
                    <span aria-hidden="true" className="mr-1 size-2 rounded-full ring-1 ring-white/60" style={{ background: author ? colorOf(author, authors) : ACCENT }} />
                    <span aria-hidden="true" className="mr-1.5">
                      {name}
                    </span>
                    {(["accepted", "rejected"] as const).map((resolution) => (
                      <button
                        key={resolution}
                        type="button"
                        data-accept={resolution === "accepted" ? true : undefined}
                        aria-label={`${resolution === "accepted" ? "Accept" : "Reject"} ${name}'s change: ${summary}`}
                        onFocus={() => {
                          onAct?.();
                          onOpen?.(part.id);
                        }}
                        onClick={(event) => onDecide?.(part, resolution, event)}
                        className={cn(
                          "h-10 cursor-pointer rounded-lg px-3 outline-none focus-visible:ring-2 focus-visible:ring-[#ffb3c9] pointer-coarse:h-11",
                          resolution === "accepted" ? "bg-white text-[#1b1320] hover:bg-[#fbe6ee]" : "text-white hover:bg-white/15",
                        )}
                      >
                        {resolution === "accepted" ? "Accept" : "Reject"}
                      </button>
                    ))}
                  </span>
                </span>
              ) : null}
            </span>
          );
        })}
      </p>
    </div>
  ));
}
