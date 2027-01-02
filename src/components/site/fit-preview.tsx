"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { CategoryId } from "@/content/components";
import { cn } from "@/lib/utils";
import { DemoRenderer } from "./demo-renderer";
import { InPreviewTile } from "./html-canvas-demo";

/**
 * How each category sits in a preview tile. `width` is the width the demo is laid out at before it is
 * scaled to the tile: small for a button, so it reads; wide for a hero, so it looks like a page.
 * `cover` fills the tile edge to edge, otherwise the whole demo fits inside it with some air.
 * `plate` is the ground behind it (--plate-1 to --plate-6).
 */
const FIT: Record<CategoryId, { width: number; cover?: boolean; plate: number }> = {
  buttons: { width: 300, plate: 1 },
  inputs: { width: 400, plate: 4 },
  toggles: { width: 360, plate: 5 },
  overlays: { width: 420, plate: 6 },
  navigation: { width: 520, plate: 1 },
  navbars: { width: 960, cover: true, plate: 4 },
  text: { width: 520, plate: 3 },
  data: { width: 480, plate: 4 },
  cards: { width: 520, plate: 2 },
  media: { width: 640, plate: 3 },
  ai: { width: 480, plate: 5 },
  "web3-wallet": { width: 440, plate: 1 },
  "web3-defi": { width: 480, plate: 1 },
  marketing: { width: 1040, cover: true, plate: 6 },
  shaders: { width: 680, cover: true, plate: 4 },
  orbits: { width: 540, plate: 5 },
  galleries: { width: 900, cover: true, plate: 3 },
  surfaces: { width: 480, plate: 2 },
  markets: { width: 480, plate: 3 },
  billing: { width: 500, plate: 6 },
  "html-canvas": { width: 680, plate: 5 },
  studio: { width: 900, cover: true, plate: 2 },
};

/** Components whose demo is a different size from the rest of their category. */
const OVERRIDES: Record<string, { width?: number; cover?: boolean; plate?: number }> = {
  dock: { width: 420 },
  "icon-headline": { width: 1040, cover: false },
  "foil-ticket-reel": { width: 560 },
};

/** The narrowest a wide demo is laid out on a phone, where its own breakpoints give the phone layout. */
const PHONE_WIDTH = 400;
/** Air around a demo that fits inside its tile, in px. Small tiles get less. */
const MAX_PAD = 20;

/** Runs a callback when the browser has nothing better to do, soon enough not to be noticed. */
function whenIdle(run: () => void) {
  if (typeof window.requestIdleCallback !== "function") {
    const timer = window.setTimeout(run, 60);
    return () => window.clearTimeout(timer);
  }
  const id = window.requestIdleCallback(run, { timeout: 1000 });
  return () => window.cancelIdleCallback(id);
}

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * A live demo, laid out at its own size and scaled to fill the box it's given. It mounts when it comes
 * near the viewport and unmounts when it leaves: a page of these never holds more WebGL contexts
 * than the browser allows, and nothing off screen keeps animating.
 */
export function FitPreview({
  slug,
  variant,
  category,
  className,
  eager = false,
}: {
  slug: string;
  variant: string;
  category: CategoryId;
  className?: string;
  /** Mount straight away (a preview that is always on screen, like the palette's). */
  eager?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const fitted = useRef<{ for: number; width: number } | null>(null);
  const [near, setNear] = useState(eager);
  const [layout, setLayout] = useState<{ width: number; scale: number; top: number; left: number } | null>(null);
  const spec = { ...FIT[category], ...OVERRIDES[slug] };
  const { width: wanted, cover = false, plate } = spec;

  useEffect(() => {
    const el = box.current;
    if (!el || eager) return;
    // A tile has to stay near for a moment, so a fast scroll doesn't start everything it passes.
    // Then it waits for the page to be idle, so demos never hold up the page's own first paint.
    let timer = 0;
    let cancelIdle = () => {};
    const observer = new IntersectionObserver(
      ([entry]) => {
        window.clearTimeout(timer);
        cancelIdle();
        timer = window.setTimeout(
          () => {
            if (entry.isIntersecting) cancelIdle = whenIdle(() => setNear(true));
            else setNear(false);
          },
          entry.isIntersecting ? 90 : 0,
        );
      },
      { rootMargin: "160px 0px" },
    );
    observer.observe(el);
    return () => {
      window.clearTimeout(timer);
      cancelIdle();
      observer.disconnect();
    };
  }, [eager]);

  useIsoLayoutEffect(() => {
    const outer = box.current;
    const inner = content.current;
    if (!near || !outer || !inner) return;
    const measure = () => {
      const w = outer.clientWidth;
      const h = outer.clientHeight;
      if (!w || !h) return;
      const pad = Math.min(MAX_PAD, w * 0.06);
      const natural = inner.offsetHeight;
      const full = window.innerWidth < 640 ? Math.min(wanted, PHONE_WIDTH) : wanted;
      // A short demo of a fixed height is laid out narrower, so it fills the tile without losing its
      // sides. Decided once per tile size: a demo whose height follows its width would never settle.
      if (cover && natural > 40 && fitted.current?.for !== w * h) {
        fitted.current = { for: w * h, width: Math.round(Math.min(full, Math.max(full * 0.62, (natural * w) / h))) };
      }
      const width = (cover && fitted.current?.width) || full;
      let scale: number;
      if (cover) {
        // Edge to edge; a short demo may grow a little to reach the top and bottom.
        scale = Math.max(w / width, natural > 40 ? Math.min(h / natural, (w / width) * 1.4) : 0);
      } else {
        scale = Math.min((w - pad * 2) / width, natural > 40 ? (h - pad * 2) / natural : Infinity);
        // A very tall demo is cropped at the bottom instead of shrinking until it can't be read.
        scale = Math.max(scale, ((w - pad * 2) / width) * 0.62);
      }
      const tall = natural * scale > h - (cover ? 0 : pad);
      const next = { width, scale, left: (w - width * scale) / 2, top: tall ? (cover ? 0 : pad) : (h - natural * scale) / 2 };
      setLayout((prev) =>
        prev && prev.width === next.width && Math.abs(prev.scale - next.scale) < 0.004 && Math.abs(prev.top - next.top) < 1 && Math.abs(prev.left - next.left) < 1 ? prev : next,
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(outer);
    observer.observe(inner);
    return () => observer.disconnect();
  }, [near, wanted, cover]);

  return (
    <div
      ref={box}
      data-preview-card=""
      className={cn("relative isolate overflow-hidden bg-(--plate) [contain:strict]", className)}
      style={{ "--plate": `var(--plate-${plate})` } as CSSProperties}
    >
      {near ? (
        <div
          ref={content}
          className={cn("absolute top-0 left-0 flex origin-top-left items-center justify-center", layout ? "preview-in" : "opacity-0")}
          style={{
            width: layout?.width ?? wanted,
            transform: layout ? `translate(${layout.left}px, ${layout.top}px) scale(${layout.scale})` : undefined,
          }}
        >
          <InPreviewTile value={true}>
            <DemoRenderer slug={slug} name={variant} />
          </InPreviewTile>
        </div>
      ) : null}
    </div>
  );
}
