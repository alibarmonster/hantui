"use client";

import { cloneElement, useEffect, useRef, type ReactElement, type ReactNode } from "react";

type Side = "top" | "bottom" | "left" | "right";

const DELAY = 150;
/** Moving to a neighbor within this long of the last tooltip shows the next one at once. */
const SKIP = 300;
const GAP = 6;
const EDGE = 8;

function place(tip: HTMLElement, control: HTMLElement) {
  const box = control.getBoundingClientRect();
  const side = (control.dataset.hintSide ?? "bottom") as Side;
  const { offsetWidth: w, offsetHeight: h } = tip;
  const beside = side === "left" || side === "right";
  let x = beside ? (side === "left" ? box.left - GAP - w : box.right + GAP) : box.left + box.width / 2 - w / 2;
  let y = beside ? box.top + box.height / 2 - h / 2 : side === "top" ? box.top - GAP - h : box.bottom + GAP;
  // Flip when there is no room on the asked side, then stay inside the window.
  if (side === "bottom" && y + h > window.innerHeight - EDGE) y = box.top - GAP - h;
  if (side === "top" && y < EDGE) y = box.bottom + GAP;
  x = Math.min(window.innerWidth - EDGE - w, Math.max(EDGE, x));
  y = Math.min(window.innerHeight - EDGE - h, Math.max(EDGE, y));
  tip.style.left = `${Math.round(x)}px`;
  tip.style.top = `${Math.round(y)}px`;
  tip.style.transformOrigin = `${Math.round(box.left + box.width / 2 - x)}px ${y >= box.bottom ? 0 : "100%"}`;
}

/**
 * Tooltips for the site's icon-only controls (DESIGN 9): 150ms before the first one, then instant on
 * neighbors. Only a delayed hover animates (125ms fade + scale from 0.97 at the trigger); keyboard focus
 * and neighbors show at once, and touch never opens one. One element serves every `Hint` on the page, so
 * tooltips cost no positioning library.
 */
export function HintProvider({ children }: { children: ReactNode }) {
  const tipRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const tip = tipRef.current;
    if (!tip) return;
    let control: HTMLElement | null = null;
    let timer = 0;
    let closedAt = -Infinity;
    const find = (target: EventTarget | null) => (target instanceof Element ? target.closest<HTMLElement>("[data-hint]") : null);

    const show = (state: "delayed-open" | "instant-open") => {
      if (!control?.isConnected) return;
      tip.textContent = control.dataset.hint ?? "";
      tip.dataset.state = state;
      tip.hidden = false;
      place(tip, control);
    };
    const hide = () => {
      window.clearTimeout(timer);
      if (tip.hidden) return;
      tip.hidden = true;
      closedAt = performance.now();
    };
    const leave = () => {
      hide();
      control = null;
    };

    const onOver = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const next = find(event.target);
      if (next === control) return;
      leave();
      control = next;
      if (!next) return;
      if (performance.now() - closedAt < SKIP) show("instant-open");
      else timer = window.setTimeout(() => show("delayed-open"), DELAY);
    };
    const onFocus = (event: FocusEvent) => {
      const next = find(event.target);
      if (!next?.matches(":focus-visible")) return;
      leave();
      control = next;
      show("instant-open");
    };
    const onBlur = (event: FocusEvent) => {
      if (find(event.target) === control) leave();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") hide();
    };

    const gone = new AbortController();
    const options = { signal: gone.signal, passive: true };
    document.addEventListener("pointerover", onOver, options);
    document.documentElement.addEventListener("pointerleave", leave, options);
    // A press hides the tooltip until the pointer leaves the control and comes back.
    document.addEventListener("pointerdown", hide, options);
    document.addEventListener("focusin", onFocus, options);
    document.addEventListener("focusout", onBlur, options);
    document.addEventListener("keydown", onKey, options);
    window.addEventListener("scroll", hide, { ...options, capture: true });
    return () => {
      gone.abort();
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <>
      {children}
      {/* Hidden from assistive tech: every control already carries the same words as its name. */}
      <div ref={tipRef} hidden aria-hidden="true" className="hint pointer-events-none fixed z-[70] w-max rounded-md bg-foreground px-2 py-1 text-[12px] leading-4 font-medium text-background shadow-sm select-none" />
    </>
  );
}

/** Gives one control a tooltip; `label` should match its accessible name. */
export function Hint({ label, side = "bottom", children }: { label: string; side?: Side; children: ReactElement }) {
  return cloneElement(children as ReactElement<Record<string, unknown>>, { "data-hint": label, "data-hint-side": side });
}
