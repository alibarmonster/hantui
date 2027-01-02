"use client";

import { useState, type ComponentProps } from "react";
import Link from "next/link";

/**
 * A link that prefetches its page on intent: pointer over it, a touch or keyboard focus. next/link alone
 * prefetches every link on screen, and with lists of 300+ components that means hundreds of requests per page.
 */
export function SiteLink({ onPointerEnter, onTouchStart, onFocus, ...props }: ComponentProps<typeof Link>) {
  const [wanted, setWanted] = useState(false);
  return (
    <Link
      {...props}
      prefetch={wanted ? null : false}
      onPointerEnter={(event) => {
        onPointerEnter?.(event);
        setWanted(true);
      }}
      onTouchStart={(event) => {
        onTouchStart?.(event);
        setWanted(true);
      }}
      onFocus={(event) => {
        onFocus?.(event);
        setWanted(true);
      }}
    />
  );
}
