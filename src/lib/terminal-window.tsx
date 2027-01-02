/**
 * The window shell shared by the dot loaders: three neutral window buttons, a title, a command
 * typed after the prompt, and lines that appear one by one. Our own look, with fixed dark
 * colors for both the ground and the text, so it reads the same on light and dark pages.
 * Typing and line entrances are plain CSS, so the server render and the client match.
 */

import { Children, type CSSProperties, type ReactNode } from "react";
import { duration, ease } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** The fixed colors of the window. Text on `ground` stays above 4.5:1. */
export const TERMINAL_COLORS = {
  ground: "#232327",
  bar: "#2f2f35",
  text: "#ececef",
  muted: "#9b9ba5",
  done: "#4ade80",
  error: "#ff8a80",
} as const;

export const TERMINAL_PROMPT = "you@studio ~ %";

const KEY_MS = 34;
const AFTER_COMMAND_MS = 160;
const LINE_MS = 90;

/** Milliseconds after mount at which line `index` starts to appear. */
export function terminalLineDelay(command: string, index: number, lineDelay = LINE_MS): number {
  return command.length * KEY_MS + AFTER_COMMAND_MS + index * lineDelay;
}

const STYLES = [
  "@keyframes hantui-term-key{from{opacity:0}to{opacity:1}}",
  "@keyframes hantui-term-line{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}",
  "@keyframes hantui-term-blink{50%{opacity:0}}",
  ".hantui-term-key{animation:hantui-term-key 1ms steps(1,end) both}",
  `.hantui-term-line{animation:hantui-term-line ${duration.base}s cubic-bezier(${ease.out.join(",")}) both}`,
  ".hantui-term-cursor{animation:hantui-term-key 1ms steps(1,end) both,hantui-term-blink 1s steps(1,end) 4}",
  "@media (prefers-reduced-motion:reduce){.hantui-term-key,.hantui-term-line,.hantui-term-cursor{animation:none}}",
].join("");

export interface TerminalWindowProps {
  /** Text in the title bar. @default "studio" */
  title?: string;
  /** The command typed after the prompt. */
  command: string;
  /** The prompt before the command. @default "you@studio ~ %" */
  prompt?: string;
  /** The output: one line per child, shown one by one. */
  children?: ReactNode;
  /** Milliseconds between two lines. @default 90 */
  lineDelay?: number;
  /** Additional classes for the window. */
  className?: string;
  /** Classes for the box around the output lines, e.g. a grid. */
  bodyClassName?: string;
}

const delayed = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` });

export function TerminalWindow({ title = "studio", command, prompt = TERMINAL_PROMPT, children, lineDelay = LINE_MS, className, bodyClassName }: TerminalWindowProps) {
  const keys = [...command];
  return (
    <div
      className={cn("w-full min-w-0 overflow-hidden rounded-xl border border-white/10 font-mono text-[13px] leading-5 shadow-2xl shadow-black/25 [container-type:inline-size]", className)}
      style={{ backgroundColor: TERMINAL_COLORS.ground, color: TERMINAL_COLORS.text }}
    >
      <style href="hantui-terminal-window" precedence="hantui">
        {STYLES}
      </style>
      <div className="relative flex h-9 items-center justify-center px-16" style={{ backgroundColor: TERMINAL_COLORS.bar }}>
        <span aria-hidden="true" className="absolute left-3.5 flex gap-2">
          {[0, 1, 2].map((dot) => (
            <span key={dot} className="size-2.5 rounded-full bg-[#66666f]" />
          ))}
        </span>
        <span className="truncate text-xs font-semibold" style={{ color: TERMINAL_COLORS.muted }}>
          {title}
        </span>
      </div>
      <div className="px-3 pt-3 pb-4 @[30rem]:px-4">
        <p className="break-words">
          <span style={{ color: TERMINAL_COLORS.muted }}>{prompt}</span> <span className="sr-only">{command}</span>
          <span aria-hidden="true">
            {keys.map((key, index) => (
              <span key={index} className="hantui-term-key" style={delayed(index * KEY_MS)}>
                {key}
              </span>
            ))}
            <span className="hantui-term-cursor ml-px inline-block h-4 w-[0.55em] translate-y-[3px] bg-current opacity-80" style={delayed(keys.length * KEY_MS)} />
          </span>
        </p>
        <div className={cn("mt-2 flex flex-col gap-2", bodyClassName)}>
          {Children.toArray(children).map((child, index) => (
            <div key={index} className="hantui-term-line min-w-0" style={delayed(terminalLineDelay(command, index, lineDelay))}>
              {child}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
