"use client";

import { useState, type ReactNode } from "react";
import { Bookmark, Check } from "lucide-react";
import { FlutedGradient } from "@/components/ui/fluted-gradient/fluted-gradient";
import { MoodboardBurst, type MoodboardMood } from "@/components/ui/moodboard-burst/moodboard-burst";
import { getPlaceholderBrand, PlaceholderLogo } from "@/components/site/placeholder-logos";
import { cn } from "@/lib/utils";

function SwatchMatrix({ bg, colors }: { bg: string; colors: string[] }) {
  return (
    <div className="grid size-full grid-cols-4 grid-rows-3 gap-[7%] p-[9%]" style={{ background: bg }}>
      {colors.map((c, idx) => (
        <span
          key={idx}
          className="rounded-full"
          style={{
            background: `radial-gradient(circle at 35% 35%, ${c}, ${colors[(idx + 4) % colors.length]} 76%, transparent 100%)`,
          }}
        />
      ))}
    </div>
  );
}

function RibbonCard({ bg, bands }: { bg: string; bands: [string, string][] }) {
  return (
    <div className="flex size-full flex-col justify-between p-[10%]" style={{ background: bg }}>
      {bands.map(([from, to], idx) => (
        <span
          key={idx}
          className="h-[14%] w-full rounded-full"
          style={{
            backgroundImage: `repeating-radial-gradient(circle at 0% 50%, rgba(255,255,255,0.2) 0 9px, transparent 9px 16px), linear-gradient(90deg, ${from}, ${to})`,
          }}
        />
      ))}
    </div>
  );
}

function SoftWash({ bg, a, b }: { bg: string; a: string; b: string }) {
  return (
    <div
      className="relative flex size-full flex-col justify-end p-[8%]"
      style={{
        backgroundColor: bg,
        backgroundImage: `radial-gradient(ellipse 92% 84% at 68% 46%, ${a} 0%, ${b} 46%, transparent 76%)`,
      }}
    >
      <span className="h-px w-full bg-black/20" />
    </div>
  );
}

function PrismColumn({ bg, top, mid, low }: { bg: string; top: string; mid: string; low: string }) {
  return (
    <div className="relative size-full overflow-hidden" style={{ background: bg }}>
      <div
        className="absolute inset-x-[16%] top-[10%] h-[36%]"
        style={{
          backgroundImage: `repeating-linear-gradient(90deg, transparent 0 3px, ${bg} 3px 5px), linear-gradient(180deg, ${top}, ${mid})`,
        }}
      />
      <div
        className="absolute inset-x-[12%] bottom-[12%] h-[36%]"
        style={{
          backgroundImage: `repeating-linear-gradient(90deg, transparent 0 3px, ${bg} 3px 5px), linear-gradient(180deg, ${mid}, ${low})`,
        }}
      />
    </div>
  );
}

function FlutedCard({
  scene,
  colors,
  ribWidth,
}: {
  scene: "wave" | "sun" | "beam";
  colors: [string, string, string, string];
  ribWidth: number;
}) {
  return (
    <FlutedGradient
      scene={scene}
      colors={colors}
      ribWidth={ribWidth}
      strength={0.95}
      split={1.4}
      interactive={false}
      reveal={false}
      paused
      className="size-full"
    />
  );
}

function nodeStudy(
  id: string,
  alt: string,
  caption: string,
  width: number,
  height: number,
  node: ReactNode,
) {
  return { id, alt, caption, width, height, node };
}

const DEMO_MOODS: MoodboardMood[] = [
  {
    id: "warm-static",
    title: "Warm Static",
    images: [
      { id: "ws-coral", src: "/studio/projects/01-coral-bloom.webp", alt: "Coral bloom study", caption: "Coral bloom", width: 200, height: 260 },
      nodeStudy(
        "ws-fluted",
        "Ribbed magenta and orange wave glass study",
        "Fluted wave 07",
        210,
        250,
        <FlutedCard scene="wave" colors={["#16080c", "#b01564", "#ff5324", "#fff4ce"]} ribWidth={10} />,
      ),
      nodeStudy(
        "ws-ribbons",
        "Stacked gradient ribbons on soft stone paper",
        "Band study",
        195,
        255,
        <RibbonCard
          bg="#f7f5f0"
          bands={[
            ["#2dd4bf", "#facc15"],
            ["#ec4899", "#3b1d5e"],
            ["#fb923c", "#f43f5e"],
            ["#38bdf8", "#818cf8"],
            ["#facc15", "#14b8a6"],
          ]}
        />,
      ),
      { id: "ws-red", src: "/studio/projects/11-red-desert.webp", alt: "Red desert horizon plate", caption: "Red desert", width: 260, height: 185 },
      { id: "ws-paper", src: "/gallery/02-paper-sun.webp", alt: "Paper sun print", caption: "Paper sun", width: 210, height: 210 },
      nodeStudy(
        "ws-matrix",
        "Twelve-cell swatch matrix in warm coral, gold and cobalt",
        "Swatch grid",
        255,
        190,
        <SwatchMatrix
          bg="#f2f1ec"
          colors={[
            "#ef4444", "#f97316", "#f59e0b", "#ec4899",
            "#3b82f6", "#6366f1", "#14b8a6", "#f43f5e",
            "#eab308", "#8b5cf6", "#06b6d4", "#d97706",
          ]}
        />,
      ),
      { id: "ws-after", src: "/gallery/23-afterglow.webp", alt: "Afterglow light gradient", caption: "Afterglow", width: 190, height: 260 },
      nodeStudy(
        "ws-wash",
        "Soft tangerine glow drifting into cool grey",
        "Undertone 01",
        265,
        185,
        <SoftWash bg="#d7dfe0" a="#ff6b45" b="#fb923c" />,
      ),
      { id: "ws-amber", src: "/gallery/12-amber-loop.webp", alt: "Amber loop composition", caption: "Amber loop", width: 220, height: 250 },
      nodeStudy(
        "ws-prism",
        "Vertical chromatic prism bars on warm cream",
        "Prism split",
        185,
        265,
        <PrismColumn bg="#f3f1ea" top="#0f766e" mid="#38bdf8" low="#65a30d" />,
      ),
    ],
  },
  {
    id: "slow-water",
    title: "Slow Water",
    images: [
      { id: "sw-harbor", src: "/studio/projects/10-quiet-harbor.webp", alt: "Quiet harbor light study", caption: "Quiet harbor", width: 260, height: 185 },
      nodeStudy(
        "sw-beam",
        "Refracted cool beam through vertical glass ribs",
        "Refractive beam",
        220,
        255,
        <FlutedCard scene="beam" colors={["#101826", "#1d4ed8", "#38bdf8", "#a5f3fc"]} ribWidth={11} />,
      ),
      { id: "sw-tide", src: "/gallery/01-low-tide.webp", alt: "Low tide surface reflection", caption: "Low tide", width: 205, height: 255 },
      nodeStudy(
        "sw-matrix",
        "Mineral swatch matrix in cerulean, teal and slate",
        "Mineral grid",
        250,
        195,
        <SwatchMatrix
          bg="#edf2f5"
          colors={[
            "#0284c7", "#0ea5e9", "#14b8a6", "#334155",
            "#1d4ed8", "#2dd4bf", "#64748b", "#38bdf8",
            "#0f766e", "#60a5fa", "#475569", "#93c5fd",
          ]}
        />,
      ),
      { id: "sw-blue", src: "/gallery/08-blue-hour.webp", alt: "Blue hour horizon", caption: "Blue hour", width: 210, height: 210 },
      { id: "sw-polar", src: "/gallery/18-polar-drift.webp", alt: "Polar drift haze", caption: "Polar drift", width: 265, height: 185 },
      nodeStudy(
        "sw-ribbons",
        "Lagoon and slate gradient bands",
        "Depth strips",
        190,
        265,
        <RibbonCard
          bg="#f1f5f7"
          bands={[
            ["#0369a1", "#38bdf8"],
            ["#0f766e", "#5eead4"],
            ["#1e293b", "#64748b"],
            ["#312e81", "#60a5fa"],
            ["#0284c7", "#99f6e4"],
          ]}
        />,
      ),
      { id: "sw-lines", src: "/gallery/21-northern-lines.webp", alt: "Northern lines study", caption: "Northern lines", width: 195, height: 260 },
      nodeStudy(
        "sw-wash",
        "Pale mist wash with cerulean core",
        "Low swell",
        255,
        185,
        <SoftWash bg="#dce7ed" a="#0284c7" b="#7dd3fc" />,
      ),
    ],
  },
  {
    id: "paper-noon",
    title: "Paper Noon",
    images: [
      { id: "pn-salt", src: "/studio/projects/09-salt-flats.webp", alt: "Salt flats tone study", caption: "Salt flats", width: 260, height: 190 },
      nodeStudy(
        "pn-sun",
        "Warm coral sun diffused through matte glass",
        "Noon sun",
        215,
        245,
        <FlutedCard scene="sun" colors={["#d4d0c7", "#c2410c", "#f59e0b", "#fef3c7"]} ribWidth={12} />,
      ),
      { id: "pn-copper", src: "/gallery/07-copper-field.webp", alt: "Copper field texture", caption: "Copper field", width: 205, height: 255 },
      nodeStudy(
        "pn-prism",
        "Ochre and olive vertical prism bands",
        "Press proof",
        190,
        260,
        <PrismColumn bg="#f6f2ea" top="#b45309" mid="#ca8a04" low="#588157" />,
      ),
      { id: "pn-window", src: "/studio/projects/12-window-light.webp", alt: "Window light interior study", caption: "Window light", width: 215, height: 215 },
      nodeStudy(
        "pn-ribbons",
        "Folded paper strips in clay, linen and sage",
        "Paper stack",
        255,
        190,
        <RibbonCard
          bg="#f6f2ea"
          bands={[
            ["#c2410c", "#f59e0b"],
            ["#588157", "#a3b18a"],
            ["#9c6644", "#d6ccc2"],
            ["#57534e", "#a8a29e"],
            ["#b45309", "#fde68a"],
          ]}
        />,
      ),
      { id: "pn-sundial", src: "/gallery/22-sundial.webp", alt: "Sundial shadow study", caption: "Sundial", width: 200, height: 260 },
      { id: "pn-bloom", src: "/gallery/15-slow-bloom.webp", alt: "Slow bloom light study", caption: "Slow bloom", width: 255, height: 190 },
    ],
  },
];

/** Editorial constellation combining studio photography, paused `FlutedGradient` studies and CSS color plates. */
export function Default() {
  const [saved, setSaved] = useState(false);
  const lumivo = getPlaceholderBrand("Lumivo");

  return (
    <div className="mx-auto w-full max-w-6xl">
      <MoodboardBurst
        moods={DEMO_MOODS}
        brand={<PlaceholderLogo brand={lumivo} className="text-sm text-foreground" />}
        action={
          <button
            type="button"
            aria-pressed={saved}
            onClick={() => setSaved((s) => !s)}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-background/90 px-3 text-xs font-medium text-foreground transition-colors outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none sm:text-[13px] pointer-coarse:min-h-11"
          >
            {saved ? <Check className="size-3.5" aria-hidden="true" /> : <Bookmark className="size-3.5" aria-hidden="true" />}
            {saved ? "Saved" : "Save board"}
          </button>
        }
      />
    </div>
  );
}

/** Zero-prop usage showcasing the self-contained built-in CSS and SVG study moods. */
export function Standalone() {
  return (
    <div className="mx-auto w-full max-w-6xl">
      <MoodboardBurst />
    </div>
  );
}

/** Controlled mood switching paired with an external selector bar. */
export function Controlled() {
  const [moodId, setMoodId] = useState("slow-water");
  const current = DEMO_MOODS.find((m) => m.id === moodId) ?? DEMO_MOODS[0];

  return (
    <div className="mx-auto w-full max-w-6xl space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-2.5 text-foreground">
        <p className="text-sm">
          Active mood: <span className="font-semibold">{current.title}</span>{" "}
          <span className="text-muted-foreground">({current.images.length} items)</span>
        </p>
        <div role="group" aria-label="External mood switch" className="flex flex-wrap gap-1.5">
          {DEMO_MOODS.map((mood) => (
            <button
              key={mood.id}
              type="button"
              aria-pressed={moodId === mood.id}
              onClick={() => setMoodId(mood.id)}
              className={cn(
                "min-h-10 cursor-pointer rounded-md px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none pointer-coarse:min-h-11",
                moodId === mood.id
                  ? "bg-foreground text-background"
                  : "border border-border bg-background text-foreground hover:bg-surface-2",
              )}
            >
              {mood.title}
            </button>
          ))}
        </div>
      </div>

      <MoodboardBurst moods={DEMO_MOODS} moodId={moodId} onMoodChange={setMoodId} />
    </div>
  );
}
