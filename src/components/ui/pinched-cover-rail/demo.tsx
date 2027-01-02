"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { PlaceholderLogo, getPlaceholderBrand } from "@/components/site/placeholder-logos";
import { PinchedCoverRail, type PinchedCover } from "@/components/ui/pinched-cover-rail/pinched-cover-rail";

const COVERS: PinchedCover[] = [
  { id: "early-edge", title: "Early Edge", caption: "A thin rim of sun, just before the day starts." },
  { id: "kiln-line", title: "Kiln Line", caption: "Heat gathered into one bright curve." },
  { id: "plum-cloth", title: "Plum Cloth", caption: "Violet folds with light caught along the ridges." },
  { id: "quiet-air", title: "Quiet Air", caption: "Pale blue easing into blush, in no hurry at all." },
  { id: "tide-comb", title: "Tide Comb", caption: "Combed water under a sky with no moon." },
  { id: "green-drift", title: "Green Drift", caption: "Two soft curtains and a few specks between them." },
].map((cover) => ({ ...cover, meta: "960 × 540", tag: "WEBP", src: `/studio/covers/${cover.id}.webp` }));

/** Six covers for Brightloom, with save and variation buttons that act on the middle one. */
export function Default() {
  const [status, setStatus] = useState("");
  return (
    <div className="mx-auto w-full max-w-[1200px] overflow-hidden rounded-2xl border border-border bg-background pt-6 pb-3 text-foreground">
      <header className="mx-auto flex w-full max-w-md flex-col items-start gap-3 px-4 pb-3">
        <p className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-xs">
          <PlaceholderLogo brand={getPlaceholderBrand("Brightloom")} />
          <span className="text-muted-foreground">6 covers</span>
        </p>
        <h3 className="max-w-[14ch] text-2xl leading-tight font-semibold tracking-tight text-balance">Your covers are ready</h3>
      </header>
      <PinchedCoverRail
        items={COVERS}
        primaryAction={{
          label: "Save cover",
          icon: <Download aria-hidden="true" className="size-4" />,
          onSelect: (item) => {
            if (item.src === undefined) return;
            const link = document.createElement("a");
            link.href = item.src;
            link.download = `${item.id}.webp`;
            link.click();
            setStatus(`Saving ${item.title}`);
          },
        }}
        secondaryAction={{ label: "Make variations", onSelect: (item) => setStatus(`Variations of ${item.title} would start here`) }}
      />
      <p role="status" className="min-h-5 px-4 text-center text-xs text-muted-foreground">
        {status}
      </p>
    </div>
  );
}

/** The main size, a phone 390 px wide, opened on the third cover. */
export function Phone() {
  return (
    <div className="mx-auto w-full max-w-[390px] overflow-hidden rounded-3xl border border-border bg-background py-4 text-foreground">
      <PinchedCoverRail items={COVERS} defaultIndex={2} autoplay={false} />
    </div>
  );
}

const STRIPES: { id: string; title: string; caption: string; from: string; to: string; line: string }[] = [
  { id: "coral", title: "Coral Seam", caption: "Drawn in code: a gradient and one slanted line.", from: "#ff7a59", to: "#b3246b", line: "#ffe2c2" },
  { id: "mint", title: "Mint Seam", caption: "Cool greens joined by a near white stitch.", from: "#6ee7b7", to: "#0f5d73", line: "#f2fff6" },
  { id: "dusk", title: "Amber Thread", caption: "Indigo dusk held together in amber.", from: "#4f46e5", to: "#17133d", line: "#fbbf24" },
  { id: "sand", title: "Ink Thread", caption: "Warm ochre with a dark diagonal.", from: "#f6d28b", to: "#c96f3b", line: "#2b2350" },
];

const DRAWN = STRIPES.map(({ id, title, caption, from, to, line }): PinchedCover => ({
  id,
  title,
  caption,
  tag: "DRAWN",
  render: (ctx, width, height) => {
    const fill = ctx.createLinearGradient(0, 0, width, height);
    fill.addColorStop(0, from);
    fill.addColorStop(1, to);
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = line;
    ctx.lineWidth = height * 0.05;
    ctx.beginPath();
    ctx.moveTo(width * 0.44, -height * 0.1);
    ctx.lineTo(width * 0.66, height * 1.1);
    ctx.stroke();
  },
}));

/** Covers drawn in code with `render`, and a stronger split of color at the edges. */
export function Drawn() {
  return (
    <div className="mx-auto w-full max-w-3xl overflow-hidden rounded-2xl border border-border bg-background py-4 text-foreground">
      <PinchedCoverRail items={DRAWN} split={1} interval={2600} />
    </div>
  );
}
