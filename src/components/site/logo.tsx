import { cn } from "@/lib/utils";
import { siteConfig } from "@/config/site";

/**
 * A grotesque lowercase "h" in a 24-unit box: a stem, an arch and a right leg. Shared by the mark,
 * the favicon (src/app/icon.svg) and the OG images.
 */
export const H_PATH = "M8.4 3.6 H11.7 V10 C12.6 8.7 14 7.95 15.7 7.95 C18.7 7.95 20.4 9.9 20.4 13.1 V20.2 H17.1 V13.7 C17.1 11.8 16.2 10.75 14.6 10.75 C12.8 10.75 11.7 12.05 11.7 14.1 V20.2 H8.4 Z";
/** How far the afterimage sits behind the letter. */
export const GHOST_OFFSET = -4.2;

/** The mark: the "h" in front of its pink afterimage. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="2.6 2 19.4 19.8" aria-hidden="true" className={cn("h-7 w-auto", className)}>
      <path d={H_PATH} transform={`translate(${GHOST_OFFSET} 0)`} fill="var(--ghost)" />
      <path d={H_PATH} fill="currentColor" />
    </svg>
  );
}

/** Mark and wordmark. Takes its color from the text around it. */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-foreground", className)}>
      <LogoMark />
      <span className="text-[20px] leading-none font-semibold tracking-[-0.03em]">{siteConfig.name}</span>
    </span>
  );
}
