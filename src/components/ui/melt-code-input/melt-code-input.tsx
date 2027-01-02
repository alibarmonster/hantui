"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ChangeEvent, type ClipboardEvent, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Check } from "lucide-react";
import { createMeltSpring, meltRow, type MeltSpring } from "@/lib/melt";
import { duration, ease, stagger } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** Where the field is: waiting for digits, checking them, rejected or accepted. */
export type MeltCodeState = "idle" | "checking" | "error" | "verified";

export interface MeltCodeHelp {
  /** Line under the boxes while waiting for digits. */
  idle?: string;
  /** Line while the code is being checked. */
  checking?: string;
  /** Line once the code is accepted. */
  verified?: string;
}

export interface MeltCodeResend {
  /** Seconds before a new code can be asked for. */
  after: number;
  /** Called when the person asks for a new code. A rejected promise lets them try again at once. */
  onResend: () => void | Promise<unknown>;
}

export interface MeltCodeInputProps {
  /** Number of digits. @default 6 */
  length?: number;
  /** Controlled digits. */
  value?: string;
  /** Digits at first when uncontrolled. @default "" */
  defaultValue?: string;
  /** Called with the digits on every change. */
  onValueChange?: (value: string) => void;
  /** Called once every box is filled. Resolve a returned promise to true to accept the code, or to false to reject it. */
  onComplete?: (code: string) => void | Promise<boolean>;
  /** Controlled state. */
  state?: MeltCodeState;
  /** Called when a check starts or ends, and when a rejected code has been cleared. */
  onStateChange?: (state: MeltCodeState) => void;
  /** Title of the field. @default "Enter your code" */
  label?: string;
  /** Line under the boxes. A string is the line while waiting; an object also sets the checking and accepted lines. */
  help?: string | MeltCodeHelp;
  /** Line after a wrong code. @default "That is not the code. Try again." */
  errorText?: string;
  /** Word in the pill after a right code. @default "Verified" */
  verifiedText?: string;
  /** Show the Paste button. @default true */
  pasteButton?: boolean;
  /** Offer a new code after a countdown. */
  resend?: MeltCodeResend;
  /** Name of the input in a form. */
  name?: string;
  /** Turn the field off. */
  disabled?: boolean;
  /** Additional classes for the card. */
  className?: string;
}

/* -------------------------------------------------------------------------- the ink (no React) */

/** Space between two empty boxes, in px. */
const GAP = 5;
/** Join thickness of the beads after a wrong code, as a share of the box height. */
const BEAD_LINK = 0.53;
/** Seconds for the checking bump to run across once. */
const BUMP_PERIOD = 1.15;
/** How far the checking bump swells above and below, in px. */
const BUMP_GROW = 5;

interface InkFrame {
  length: number;
  /** Number of boxes that hold a digit. */
  filled: number;
  phase: MeltCodeState;
  /** A wrong code is on screen: thin the joins into beads. */
  beads: boolean;
  /** The beads are shrinking away. */
  leaving: boolean;
  /** Reduced motion: be there at once. */
  still: boolean;
}

const clamp01 = (v: number) => (v > 0 ? (v < 1 ? v : 1) : 0);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const fixed = (v: number) => Math.round(v * 100) / 100;

/**
 * Springs for every box, join and the final pill, drawn as one path. One animation frame loop, running
 * only while something moves; the checking bump also stops while the field is off screen.
 */
function createCodeInk(stage: () => HTMLElement | null) {
  const boxes: MeltSpring[] = [];
  const links: MeltSpring[] = [];
  const pill = createMeltSpring(0, { overshoot: 0.3, settle: 0.5 });
  const swell = createMeltSpring(0, { overshoot: 0, settle: 0.3 });
  let clock = 0;
  let frame = 0;
  let last = 0;
  let onScreen = true;
  let started = false;
  let observed: HTMLElement | null = null;
  let parts: { ink: Element; light: HTMLElement; pale: HTMLElement; done: HTMLElement } | null = null;
  let digits: HTMLElement[] = [];

  const resize = new ResizeObserver(() => draw());
  const watch = new IntersectionObserver((entries) => {
    onScreen = entries[entries.length - 1]?.isIntersecting ?? true;
    if (onScreen && swell.target > 0) start();
  });

  function read() {
    const node = stage();
    if (!node) return;
    if (node !== observed) {
      resize.disconnect();
      watch.disconnect();
      resize.observe(node);
      watch.observe(node);
      observed = node;
    }
    const ink = node.querySelector('[data-melt="ink"]');
    const light = node.querySelector<HTMLElement>('[data-melt="light"]');
    const pale = node.querySelector<HTMLElement>('[data-melt="pale"]');
    const done = node.querySelector<HTMLElement>('[data-melt="done"]');
    parts = ink && light && pale && done ? { ink, light, pale, done } : null;
    digits = Array.from(node.querySelectorAll<HTMLElement>('[data-melt="digit"]'));
  }

  function draw() {
    if (!parts || !observed) return;
    const width = observed.offsetWidth;
    const height = observed.offsetHeight;
    const n = boxes.length;
    const slot = (width - GAP * (n - 1)) / n;
    if (!(slot > 0 && height > 0)) return;
    const radius = Math.min(24, slot * 0.28);
    const t = Math.max(0, pill.value);
    const full = clamp01(t);
    const pillWidth = Math.min(width, Math.max(height * 1.7, parts.done.offsetWidth + height * 0.65));
    const pillLeft = (width - pillWidth) / 2;
    const xs: number[] = [];
    const widths: number[] = [];
    for (let i = 0; i < n; i++) {
      xs.push(mix(i * (slot + GAP), pillLeft + (i * pillWidth) / n, t));
      widths.push(Math.max(0, mix(slot, pillWidth / n, t)));
    }
    const amount = Math.max(0, swell.value);
    const bumps: { x: number; width: number; grow: number; radius: number }[] = [];
    if (amount > 0.01) {
      const p = (clock % BUMP_PERIOD) / BUMP_PERIOD;
      const hump = slot * 0.9;
      bumps.push({ x: hump / 2 + (width - hump) * p, width: hump, grow: BUMP_GROW * amount * Math.min(1, Math.sin(Math.PI * p) * 2.4), radius: hump / 2 });
    }
    const d = meltRow(widths, {
      height,
      xs,
      radius: mix(radius, height / 2, full),
      scales: boxes.map((box) => box.value),
      links: links.map((link) => link.value),
      pinch: radius * 0.4,
      bumps,
    });
    parts.ink.setAttribute("d", d);
    parts.light.style.clipPath = d ? `path("${d}")` : "inset(50%)";
    parts.pale.style.opacity = String(fixed(1 - clamp01(t * 2.2)));
    for (let i = 0; i < digits.length && i < n; i++) {
      const scale = boxes[i].value;
      const shift = xs[i] + widths[i] / 2 - (i * (slot + GAP) + slot / 2);
      digits[i].style.opacity = String(fixed(clamp01((scale - 0.3) / 0.45) * (1 - clamp01(t * 1.9))));
      digits[i].style.transform = `translateX(${fixed(shift)}px) scale(${fixed(Math.max(0.5, Math.min(1.08, scale)))})`;
    }
    parts.done.style.opacity = String(fixed(clamp01((t - 0.35) / 0.45)));
    parts.done.style.transform = `scale(${fixed(0.8 + 0.2 * full)})`;
  }

  function tick(now: number) {
    const dt = last ? Math.min(0.064, (now - last) / 1000) : 1 / 60;
    last = now;
    let moving = false;
    for (const spring of [...boxes, ...links, pill, swell]) if (spring.step(dt)) moving = true;
    const running = onScreen && (swell.target > 0 || swell.value > 0.01);
    if (running) clock += dt;
    draw();
    frame = moving || running ? requestAnimationFrame(tick) : 0;
  }

  function start() {
    if (frame) return;
    last = 0;
    frame = requestAnimationFrame(tick);
  }

  return {
    draw,
    /** Head for a new picture, from wherever the shape is now. */
    sync({ length, filled, phase, beads, leaving, still }: InkFrame) {
      read();
      const jump = still || !started;
      started = true;
      while (boxes.length < length) boxes.push(createMeltSpring(0, { overshoot: 0.55 }));
      while (links.length < length - 1) links.push(createMeltSpring(1, { overshoot: 0.35 }));
      boxes.length = length;
      links.length = Math.max(0, length - 1);

      const verified = phase === "verified";
      const want = (i: number) => (verified || (!leaving && i < filled) ? 1 : 0);
      // New digits flow in from the left; the ones that go leave from the right.
      let order = 0;
      boxes.forEach((box, i) => {
        if (want(i) !== 1 || box.target === 1) return;
        if (jump) box.jump(1);
        else box.set(1, verified ? 0 : order++ * stagger.loose);
      });
      order = 0;
      for (let i = boxes.length - 1; i >= 0; i--) {
        const box = boxes[i];
        if (want(i) !== 0) continue;
        if (jump) box.jump(0);
        else if (box.target !== 0) box.set(0, order++ * stagger.base);
      }
      for (const link of links) {
        const to = beads && !still ? BEAD_LINK : 1;
        if (jump) link.jump(to);
        else if (link.target !== to) link.set(to);
      }
      const round = verified ? 1 : 0;
      if (jump) pill.jump(round);
      else if (pill.target !== round) pill.set(round);
      // The bump waits for the last box to arrive.
      const bump = phase === "checking" && filled >= length && !still ? 1 : 0;
      if (still) swell.jump(0);
      else if (swell.target !== bump) {
        if (bump && swell.value < 0.01) clock = 0;
        swell.set(bump, bump ? 0.25 : 0);
      }
      draw();
      if (!jump) start();
    },
    dispose() {
      cancelAnimationFrame(frame);
      frame = 0;
      resize.disconnect();
      watch.disconnect();
    },
  };
}

type CodeInk = ReturnType<typeof createCodeInk>;

/* -------------------------------------------------------------------------- component */

/** Shortest time the checking bump shows, so an instant answer does not cut off the filling boxes. */
const MIN_CHECK = 550;
/** Milliseconds the beads stay before they shrink away. */
const BEADS_FOR = 950;
const CHECKING_LINE = "Just a moment.";
const VERIFIED_LINE = "Welcome back.";

const onlyDigits = (raw: string, length: number) => raw.replace(/\D/g, "").slice(0, length);
const timeLeft = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
const prefersStill = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const isThenable = (value: unknown): value is PromiseLike<unknown> => typeof (value as PromiseLike<unknown> | undefined)?.then === "function";

const PILL =
  "relative h-8 cursor-pointer rounded-full bg-foreground/[0.07] px-4 text-[13px] font-medium outline-none transition-[background-color,transform,opacity] duration-150 after:absolute after:-inset-1.5 hover:bg-foreground/[0.12] focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.96] aria-disabled:cursor-default aria-disabled:opacity-50 aria-disabled:hover:bg-foreground/[0.07] aria-disabled:active:scale-100";

const BOX = "aspect-[100/117] min-h-[52px] rounded-[28%/24%]";
const DIGIT = "flex items-center justify-center text-[26px] font-medium tabular-nums @[27rem]:text-[33px]";

/** A code field as one drop of ink: digits join it, a wrong code shakes it into beads, the right one pulls it into a check. */
export function MeltCodeInput({
  length = 6,
  value,
  defaultValue = "",
  onValueChange,
  onComplete,
  state,
  onStateChange,
  label = "Enter your code",
  help,
  errorText = "That is not the code. Try again.",
  verifiedText = "Verified",
  pasteButton = true,
  resend,
  name,
  disabled = false,
  className,
}: MeltCodeInputProps) {
  const id = useId();
  const count = Math.max(1, Math.floor(length) || 1);
  const [internal, setInternal] = useState(() => onlyDigits(defaultValue, count));
  const code = onlyDigits(value ?? internal, count);
  const [internalState, setInternalState] = useState<MeltCodeState>("idle");
  const phase = state ?? internalState;

  /** The code that was turned down, while it is still in the boxes. */
  const [turned, setTurned] = useState({ phase, code: phase === "error" ? code : "" });
  if (turned.phase !== phase) setTurned({ phase, code: phase === "error" ? code : "" });
  const failing = phase === "error" && code !== "" && turned.code === code;

  /** The beads are on their way out. */
  const [leaving, setLeaving] = useState(false);
  if (leaving && !failing) setLeaving(false);
  /** Keeps the error line after the beads have gone, until the next digit. */
  const [linger, setLinger] = useState(false);
  const [note, setNote] = useState("");

  // Digits that have left stay written until their box has shrunk over them.
  const [written, setWritten] = useState(code);
  const shown = code + written.slice(code.length);
  if (written !== shown) setWritten(shown);

  const locked = phase === "checking" || phase === "verified";
  const [focused, setFocused] = useState(false);
  const [caret, setCaret] = useState(code.length);
  const active = focused && !disabled && !locked && !failing ? Math.max(0, Math.min(caret, code.length, count - 1)) : -1;

  const after = Math.max(0, Math.round(resend?.after ?? 0));
  const resendable = resend !== undefined;
  const [timer, setTimer] = useState({ round: 0, seconds: after });
  const [left, setLeft] = useState(after);

  const inputRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const shakeRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const inkRef = useRef<CodeInk | null>(null);
  /** Counts checks, so the answer to an old one is dropped. */
  const attempt = useRef(0);
  const pending = useRef(0);
  const alive = useRef(true);
  /** The latest render's values, for timeouts and promises, which outlive a render. */
  const live = useRef<{ code: string; move: (next: MeltCodeState) => void; emit: (next: string) => void; take: (raw: string) => string } | null>(null);

  const emit = (next: string) => {
    if (value === undefined) setInternal(next);
    onValueChange?.(next);
  };
  const move = (next: MeltCodeState) => {
    if (next === phase) return;
    if (state === undefined) setInternalState(next);
    onStateChange?.(next);
  };
  const drop = () => {
    attempt.current += 1;
    window.clearTimeout(pending.current);
  };

  const check = (full: string) => {
    drop();
    const ticket = attempt.current;
    let result: unknown;
    try {
      result = onComplete?.(full);
    } catch {
      result = Promise.reject(new Error("onComplete failed"));
    }
    if (!isThenable(result)) return;
    move("checking");
    const since = performance.now();
    const settle = (next: MeltCodeState) => {
      if (!alive.current || attempt.current !== ticket) return;
      pending.current = window.setTimeout(
        () => {
          if (attempt.current !== ticket) return;
          // The parent changed the code in the meantime: the answer is about another one.
          const same = live.current?.code === full;
          live.current?.move(same ? next : "idle");
          if (same && next === "error") setTurned((current) => ({ ...current, code: full }));
        },
        Math.max(0, MIN_CHECK - (performance.now() - since)),
      );
    };
    result.then(
      (ok) => settle(ok === true ? "verified" : ok === false ? "error" : "idle"),
      () => settle("error"),
    );
  };

  /** Take what was typed, pasted or filled in. */
  const take = (raw: string) => {
    if (disabled || locked) return code;
    // Typing over a rejected code starts a new one.
    const fresh = failing && raw.length > code.length && raw.startsWith(code) ? raw.slice(code.length) : raw;
    const next = onlyDigits(fresh, count);
    if (next === code) return code;
    drop();
    setLinger(false);
    setNote("");
    setTurned((current) => ({ ...current, code: "" }));
    move("idle");
    emit(next);
    if (next.length === count) check(next);
    return next;
  };

  useLayoutEffect(() => {
    live.current = { code, move, emit, take };
  });

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      window.clearTimeout(pending.current);
    };
  }, []);

  useLayoutEffect(() => {
    const ink = createCodeInk(() => stageRef.current);
    inkRef.current = ink;
    rootRef.current?.setAttribute("data-melted", "");
    // The pill is sized by its word, which changes width when the web font arrives.
    let mounted = true;
    void document.fonts?.ready.then(() => mounted && ink.draw());
    return () => {
      mounted = false;
      ink.dispose();
      inkRef.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    inkRef.current?.sync({ length: count, filled: code.length, phase, beads: failing, leaving, still: prefersStill() });
  }, [count, code.length, phase, failing, leaving, verifiedText]);

  // A wrong code: shake, let the beads hang a moment, shrink them away and start again.
  const rejected = failing ? code : "";
  useEffect(() => {
    if (!rejected) return;
    const still = prefersStill();
    const shake = still
      ? undefined
      : shakeRef.current?.animate(
          [0, -10, 9, -7, 5, -3, 1, 0].map((x) => ({ transform: `translateX(${x}px)` })),
          { duration: duration.slow * 1000, easing: `cubic-bezier(${ease.inOut.join(",")})` },
        );
    const out = window.setTimeout(() => setLeaving(true), still ? BEADS_FOR * 1.4 : BEADS_FOR);
    const gone = window.setTimeout(
      () => {
        setLeaving(false);
        setLinger(true);
        live.current?.emit("");
        live.current?.move("idle");
      },
      still ? BEADS_FOR * 1.4 : BEADS_FOR + count * stagger.base * 1000 + duration.base * 1000,
    );
    return () => {
      shake?.cancel();
      window.clearTimeout(out);
      window.clearTimeout(gone);
    };
  }, [rejected, count]);

  useEffect(() => {
    if (!resendable || timer.seconds <= 0) return;
    const end = Date.now() + timer.seconds * 1000;
    const tick = window.setInterval(() => {
      const seconds = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(seconds);
      if (seconds === 0) window.clearInterval(tick);
    }, 250);
    return () => window.clearInterval(tick);
  }, [resendable, timer]);

  const askAgain = () => {
    if (!resend || left > 0 || disabled || phase === "verified") return;
    drop();
    setLinger(false);
    setNote("A new code is on its way.");
    emit("");
    move("idle");
    setLeft(after);
    setTimer((current) => ({ round: current.round + 1, seconds: after }));
    inputRef.current?.focus();
    const failed = () => {
      if (!alive.current) return;
      setNote("Could not send a new code. Try again.");
      setLeft(0);
      setTimer((current) => ({ round: current.round + 1, seconds: 0 }));
    };
    try {
      const sent = resend.onResend();
      if (isThenable(sent)) sent.then(undefined, failed);
    } catch {
      failed();
    }
  };

  /* ---- input */

  /** Select one digit, so that typing replaces it, or put the caret after the last one. */
  const place = (index: number, length = code.length) => {
    const input = inputRef.current;
    const at = Math.max(0, Math.min(index, length));
    input?.setSelectionRange(at, Math.min(at + 1, length));
    setCaret(at);
  };

  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const at = input.selectionStart ?? input.value.length;
    const next = take(input.value);
    setCaret(Math.min(at, next.length));
  };

  const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    const text = event.clipboardData.getData("text");
    const digits = text.replace(/\D/g, "");
    if (!digits) {
      setNote("There are no digits in what you copied.");
      return;
    }
    const input = event.currentTarget;
    // A whole code replaces everything; a piece goes where the caret is.
    const start = input.selectionStart ?? code.length;
    const end = input.selectionEnd ?? start;
    const next = take(digits.length >= count || failing ? digits : code.slice(0, start) + digits + code.slice(end));
    setCaret(next.length);
  };

  const pasteFromClipboard = async () => {
    if (disabled || locked) return;
    inputRef.current?.focus();
    try {
      if (!navigator.clipboard?.readText) throw new Error("No clipboard");
      const text = await navigator.clipboard.readText();
      if (!alive.current) return;
      const digits = text.replace(/\D/g, "");
      if (!digits) setNote("There are no digits to paste. Copy the code first.");
      else setCaret(live.current?.take(digits).length ?? 0);
    } catch {
      if (alive.current) setNote("Pasting was blocked. Press and hold the boxes, or use your keyboard's paste keys.");
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key.length === 1 && !/\d/.test(event.key) && event.key !== " " && event.key !== "-") {
      event.preventDefault();
      return;
    }
    if (event.shiftKey) return;
    const input = event.currentTarget;
    const from = input.selectionStart ?? code.length;
    const targets: Record<string, number | undefined> = { ArrowLeft: from - 1, ArrowRight: from + 1, Home: 0, End: code.length };
    const to = targets[event.key];
    if (to === undefined) return;
    event.preventDefault();
    place(to);
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    if (input.selectionStart === 0 && input.selectionEnd === code.length && code.length > 1) return;
    const box = input.getBoundingClientRect();
    const index = box.width ? Math.floor(((event.clientX - box.left) / box.width) * count) : code.length;
    place(index);
  };

  /* ---- words */

  const lines: MeltCodeHelp | undefined = typeof help === "string" ? { idle: help } : help;
  const wrong = phase === "error" || linger;
  const line = phase === "verified"
    ? (lines?.verified ?? VERIFIED_LINE)
    : phase === "checking"
      ? (lines?.checking ?? CHECKING_LINE)
      : note || (wrong ? errorText : (lines?.idle ?? `Enter the ${count}-digit code we sent you.`));

  const columns = { gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`, columnGap: GAP };

  return (
    <div
      ref={rootRef}
      className={cn("group/code @container w-full max-w-[520px] rounded-[22px] border-[6px] border-foreground/[0.07] bg-background text-foreground", disabled && "opacity-50", className)}
    >
      <div className="px-3 pt-2.5 pb-3.5 @[27rem]:px-3.5 @[27rem]:pt-3 @[27rem]:pb-4">
        <div className="flex min-h-9 items-center justify-between gap-3 px-1 @[27rem]:px-2">
          <label htmlFor={`${id}-input`} className="min-w-0 text-[17px] font-semibold tracking-tight @[27rem]:text-lg">
            {label}
          </label>
          {pasteButton ? (
            <button type="button" onClick={pasteFromClipboard} aria-disabled={disabled || locked || undefined} className={cn(PILL, "shrink-0")}>
              Paste
            </button>
          ) : null}
        </div>

        <div ref={stageRef} data-error={wrong || undefined} className="group/stage relative mx-auto mt-3.5 w-full @[27rem]:mt-4" style={{ maxWidth: count * 76 + (count - 1) * GAP }}>
          <div data-melt="pale" aria-hidden="true" className="grid" style={columns}>
            {Array.from({ length: count }, (_, i) => (
              <div
                key={i}
                className={cn(
                  BOX,
                  "bg-foreground/[0.07] motion-reduce:group-data-error/stage:ring-2 motion-reduce:group-data-error/stage:ring-destructive",
                  // Before the shape is drawn (server render), typed digits still show.
                  i < code.length && "bg-foreground group-data-melted/code:bg-foreground/[0.07]",
                )}
              />
            ))}
          </div>

          <div ref={shakeRef} aria-hidden="true" className="pointer-events-none absolute inset-0">
            <svg className="absolute inset-0 size-full overflow-visible">
              <path data-melt="ink" className="fill-foreground motion-reduce:group-data-error/stage:stroke-destructive motion-reduce:group-data-error/stage:stroke-[3px]" />
            </svg>
            <div data-melt="light" className="absolute inset-0 text-background" style={{ clipPath: "inset(50%)" }}>
              <div className="grid h-full" style={columns}>
                {Array.from({ length: count }, (_, i) => (
                  <span key={i} data-melt="digit" className={cn(DIGIT, "relative")}>
                    {shown[i] ?? ""}
                    {/* The digit the caret is on, when it is not the next empty box. */}
                    {i === active && i < code.length && code.length > 0 && caret < code.length ? <span className="absolute bottom-[18%] h-0.5 w-4 rounded-full bg-current" /> : null}
                  </span>
                ))}
              </div>
              <div className="absolute inset-0 grid place-items-center">
                <span data-melt="done" className="flex items-center gap-2 text-lg font-medium whitespace-nowrap @[27rem]:text-[22px]" style={{ opacity: 0 }}>
                  <Check className="size-5 @[27rem]:size-6" strokeWidth={2.4} />
                  {verifiedText}
                </span>
              </div>
            </div>
          </div>

          <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid" style={columns}>
            {Array.from({ length: count }, (_, i) => (
              <div key={i} className={cn("flex items-center justify-center rounded-[28%/24%]", i === active && "ring-2 ring-ring")}>
                {i === active && i === code.length ? <span className="h-7 w-0.5 animate-pulse rounded-full bg-foreground motion-reduce:animate-none" /> : null}
              </div>
            ))}
          </div>

          {/* Server render: the digits of a default value, before the shape exists. */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid text-background group-data-melted/code:hidden" style={columns}>
            {Array.from({ length: count }, (_, i) => (
              <span key={i} className={DIGIT}>
                {code[i] ?? ""}
              </span>
            ))}
          </div>

          {/* One real input over the boxes: typing, paste, autofill and codes from the phone all work. */}
          <input
            ref={inputRef}
            id={`${id}-input`}
            name={name}
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            spellCheck={false}
            value={code}
            disabled={disabled}
            readOnly={locked}
            aria-busy={phase === "checking" || undefined}
            aria-invalid={phase === "error" || undefined}
            aria-describedby={`${id}-help`}
            onChange={onChange}
            onPaste={onPaste}
            onKeyDown={onKeyDown}
            onPointerUp={onPointerUp}
            onSelect={(event) => setCaret(event.currentTarget.selectionStart ?? code.length)}
            onFocus={(event) => {
              setFocused(true);
              const end = event.currentTarget.value.length;
              event.currentTarget.setSelectionRange(end, end);
              setCaret(end);
            }}
            onBlur={() => setFocused(false)}
            className={cn(
              "absolute inset-0 size-full cursor-text appearance-none border-0 bg-transparent p-0 text-base text-transparent caret-transparent outline-none selection:bg-transparent disabled:cursor-not-allowed",
              // The boxes carry the focus ring while typing; once locked the whole field does.
              locked && "cursor-default rounded-[18px] focus-visible:ring-2 focus-visible:ring-ring",
            )}
          />
        </div>

        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-1 @[27rem]:mt-4 @[27rem]:px-2">
          <p id={`${id}-help`} aria-live="polite" className="min-w-0 text-sm text-muted-foreground">
            {phase === "verified" ? <span className="sr-only">{verifiedText}. </span> : null}
            {line}
          </p>
          {resend && phase !== "verified" ? (
            <button
              type="button"
              onClick={askAgain}
              aria-disabled={left > 0 || disabled || undefined}
              className="relative cursor-pointer rounded text-sm font-medium underline underline-offset-4 outline-none after:absolute after:-inset-x-1 after:-inset-y-3 focus-visible:ring-2 focus-visible:ring-ring aria-disabled:cursor-default aria-disabled:font-normal aria-disabled:text-muted-foreground aria-disabled:no-underline"
            >
              {left > 0 ? `New code in ${timeLeft(left)}` : "Send a new code"}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
