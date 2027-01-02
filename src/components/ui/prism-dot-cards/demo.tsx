"use client";

import { PrismDotCards, PrismDots, type PrismItem } from "@/components/ui/prism-dot-cards/prism-dot-cards";

/** Four Tessaly cards. One pointer is shared, so the colors cross from card to card. */
export function Default() {
  return (
    <div className="mx-auto w-full max-w-2xl px-1 py-4">
      <PrismDotCards />
    </div>
  );
}

const PAPER: readonly PrismItem[] = [
  { id: "knot", title: "Ties it together", description: "One place for every queue and model.", shape: "knot", href: "#ties-it-together" },
  { id: "fern", title: "Grows quietly", description: "New regions appear as you need them.", shape: "fern", href: "#grows-quietly" },
];

/** The paper tone with the other two forms. */
export function Paper() {
  return (
    <div className="mx-auto w-full max-w-2xl px-1 py-4">
      <PrismDotCards items={PAPER} tone="light" />
    </div>
  );
}

/** The part on its own, filling a wide box with a wider zone. */
export function AnyBox() {
  return (
    <div className="mx-auto w-full max-w-2xl px-1 py-4">
      <PrismDots shape="rings" radius={90} idleSparks={16} className="h-80" />
    </div>
  );
}
