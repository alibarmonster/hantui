import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

/** Opacity of each copy, from the one nearest the word to the farthest. */
const COPIES = [0.5, 0.26, 0.12];

/**
 * A word with its afterimages: the copies part from it once as the page opens and trail to its left.
 * A parent can set --lean (0 is rest) to stretch or close the trail. Display sizes only; the styles
 * are in globals.css (.ghost-word).
 */
export function GhostWord({ children, className }: { children: string; className?: string }) {
  return (
    <span className={cn("ghost-word", className)}>
      {COPIES.map((o, i) => (
        // The copies are generated content, so the word appears once in the page's text.
        <span key={i} data-ghost={children} aria-hidden="true" style={{ "--step": i + 1, "--o": o } as CSSProperties} />
      ))}
      <span className="relative">{children}</span>
    </span>
  );
}
