"use client";

import { TextureField, TextureTileCards, type TextureId } from "@/components/ui/texture-tile-cards/texture-tile-cards";

const CARDS: readonly { texture: TextureId; label: string; title: string; description: string; stage: string }[] = [
  { texture: "blocks", label: "Scale", title: "Stacks up.", description: "Mosaiq keeps every layer you add in plain sight.", stage: "#ffe3c4" },
  { texture: "glyphs", label: "Context", title: "Reads the room.", description: "Mosaiq puts its attention where you are working.", stage: "#bfe7dc" },
  { texture: "mesh", label: "Resilience", title: "Bends, never breaks.", description: "Load shifts and the whole net takes it together.", stage: "#1d3310" },
  { texture: "shards", label: "Cleanup", title: "Lets things go.", description: "Old drafts fall away and come back when asked.", stage: "#f6ddd3" },
  { texture: "hive", label: "Focus", title: "Makes space.", description: "Noise steps aside for the thing in the middle.", stage: "#1c1454" },
];

/** Five cards for Mosaiq, one per material, each on its own tinted stage. */
export function Default() {
  return (
    <div className="mx-auto grid w-full max-w-5xl gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {CARDS.map((card, index) => (
        <TextureTileCards key={card.texture} {...card} seed={index + 1} />
      ))}
    </div>
  );
}

/** A single card as a link: tab to it and the effect centers itself. */
export function Linked() {
  return (
    <div className="mx-auto w-full max-w-[340px]">
      <TextureTileCards texture="hive" title="Makes space." description="Read how Mosaiq handles focus." href="#focus" />
    </div>
  );
}

/** `TextureField` alone, filling a wide box with custom colors. */
export function Field() {
  return (
    <div className="mx-auto h-72 w-full max-w-3xl overflow-hidden rounded-xl">
      <TextureField texture="mesh" color="#101828" ink="#7dd3fc" density={0.9} />
    </div>
  );
}
