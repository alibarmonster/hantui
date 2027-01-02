"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { SiteCopyButton } from "@/components/site/site-copy-button";
import { COLLAPSE_AFTER_LINES } from "@/lib/docs/code-preview";
import { cn } from "@/lib/utils";
import { loadCode, preloadCode } from "./load-code";

export function CodeFrame({
  html,
  src,
  lines,
  title,
  icon,
  collapsible = false,
  className,
}: {
  /** Highlighted code. With `src`, only its first lines; leave it out to load everything when the frame mounts. */
  html?: string;
  /** Where the full highlighted code loads from, once it is opened or copied. */
  src?: string;
  /** Line count of the source, used to decide whether to collapse it. */
  lines: number;
  title?: string;
  icon?: ReactNode;
  collapsible?: boolean;
  className?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const frameRef = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState<{ src: string; html: string } | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "failed">("idle");
  const shown = full && full.src === src ? full.html : html;
  const collapsed = collapsible && lines > COLLAPSE_AFTER_LINES && !expanded;
  // The highlighted <pre> holds the exact source, so the raw text never ships a second time.
  const readCode = () => (src ? loadCode(src).then((code) => code.text) : (frameRef.current?.querySelector("pre")?.textContent ?? ""));
  const preload = src ? () => preloadCode(src) : undefined;

  const open = async () => {
    if (src && full?.src !== src) {
      setState("loading");
      try {
        const code = await loadCode(src);
        setFull({ src, html: code.html });
      } catch {
        setState("failed");
        return;
      }
      setState("idle");
    }
    setExpanded(true);
  };

  useEffect(() => {
    if (html !== undefined || !src) return;
    let gone = false;
    loadCode(src).then(
      (code) => {
        if (!gone) setFull({ src, html: code.html });
      },
      () => {
        if (!gone) setState("failed");
      },
    );
    return () => {
      gone = true;
    };
  }, [html, src]);

  return (
    <div
      ref={frameRef}
      // A short preview of a long file keeps the wide line-number column, so nothing moves when it opens.
      data-long={lines >= 100 ? "" : undefined}
      className={cn("code-block relative overflow-hidden rounded-lg border border-border bg-code", className)}
    >
      {title ? (
        <div className="flex h-11 items-center justify-between gap-3 border-b border-border bg-surface pr-1.5 pl-4">
          <span className="flex min-w-0 items-center gap-2 font-mono text-xs text-muted-foreground">
            {icon}
            <span className="truncate">{title}</span>
          </span>
          <SiteCopyButton value={readCode} variant="ghost" size="sm" aria-label={`Copy ${title}`} onPointerEnter={preload} onFocus={preload} />
        </div>
      ) : (
        <SiteCopyButton
          value={readCode}
          variant="ghost"
          size="sm"
          className="absolute top-2 right-2 z-10 bg-background/80 backdrop-blur"
        />
      )}

      <div className={cn("relative", collapsed && "max-h-[22rem] overflow-hidden", !title && "[&_pre]:pr-14")}>
        {shown === undefined ? (
          <p role="status" className="px-4 py-3.5 text-[13px] text-muted-foreground" style={{ minHeight: `${Math.min(lines, COLLAPSE_AFTER_LINES) * 1.3 + 2}rem` }}>
            {state === "failed" ? "The code didn't load. Check your connection and open this tab again." : "Loading the code…"}
          </p>
        ) : (
          <div dangerouslySetInnerHTML={{ __html: shown }} />
        )}
        {collapsed ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-code via-code/80 to-transparent" />
        ) : null}
      </div>

      {collapsible && lines > COLLAPSE_AFTER_LINES ? (
        <div className={cn("flex justify-center", collapsed ? "absolute inset-x-0 bottom-3" : "border-t border-border py-2")}>
          <button
            type="button"
            aria-expanded={expanded}
            onPointerEnter={preload}
            onFocus={preload}
            onClick={() => {
              if (!expanded) {
                void open();
                return;
              }
              setExpanded(false);
              frameRef.current?.scrollIntoView({ block: "nearest" });
            }}
            className="focus-ring touch-target inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-background px-3.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:bg-surface"
          >
            {expanded ? "Collapse" : state === "loading" ? "Loading…" : state === "failed" ? "Didn't load. Try again" : `Show all ${lines} lines`}
            <ChevronDown className={cn("size-3.5 transition-transform", expanded && "rotate-180")} aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
