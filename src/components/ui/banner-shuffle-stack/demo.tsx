"use client";

import { BannerShuffleStack, type ShuffleBanner } from "@/components/ui/banner-shuffle-stack/banner-shuffle-stack";
import { HalftoneRibbon } from "@/components/ui/halftone-ribbon/halftone-ribbon";
import { LightSceneGradient } from "@/components/ui/light-scene-gradient/light-scene-gradient";
import { RisoDotScreen } from "@/components/ui/riso-dot-screen/riso-dot-screen";
import { specimenPalette } from "@/lib/specimen-palettes";

/** A made-up spectrogram: each column is a stack of cells whose strength follows two slow waves. */
const CELLS = Array.from({ length: 48 * 12 }, (_, i) => {
  const x = i % 48;
  const y = Math.floor(i / 48);
  const first = Math.exp(-(((y - 6 - 3.5 * Math.sin(x / 6)) / 1.6) ** 2));
  const second = Math.exp(-(((y - 3 - 2 * Math.cos(x / 4)) / 1.1) ** 2));
  return { x, y, level: Math.round(Math.min(1, 0.08 + first + second * 0.7) * 100) / 100 };
});

function Spectrogram() {
  return (
    <div className="relative size-full bg-[#0c150c] text-[#f1f8e8]">
      <svg aria-hidden="true" viewBox="0 0 480 120" preserveAspectRatio="none" className="absolute inset-0 size-full">
        {CELLS.map((cell) => (
          <rect key={`${cell.x}-${cell.y}`} x={cell.x * 10 + 1} y={cell.y * 10 + 1} width="8" height="8" fill="#cbe65a" opacity={cell.level} />
        ))}
      </svg>
      <p className="absolute bottom-[4cqi] left-[4cqi] bg-[#0c150c] px-[2cqi] py-[1cqi] text-[4cqi] font-semibold">
        Tessaly listens to every bearing
      </p>
    </div>
  );
}

const panel = "absolute bottom-[4cqi] left-[4cqi] rounded-[0.8cqi] px-[2.4cqi] py-[1.4cqi] text-[4cqi] font-semibold";

const BANNERS: ShuffleBanner[] = [
  {
    id: "lumivo",
    label: "Lumivo: color that moves",
    href: "#lumivo",
    content: (
      <>
        <HalftoneRibbon palette={specimenPalette("mulberry")} reveal={false} interactive={false} thickness={0.6} className="absolute inset-0 min-h-0" />
        <p className={`${panel} bg-[#180b1b] text-[#fceefd]`}>Lumivo: color that moves</p>
      </>
    ),
  },
  {
    id: "corvane",
    label: "Corvane: printed by the hour",
    href: "#corvane",
    content: (
      <>
        <RisoDotScreen interactive={false} fade="none" className="absolute inset-0 min-h-0" />
        <p className={`${panel} bg-[#14111c] text-white`}>Corvane: printed by the hour</p>
      </>
    ),
  },
  {
    id: "pylonix",
    label: "Pylonix: first light on every sensor",
    href: "#pylonix",
    content: (
      <>
        <LightSceneGradient scene="horizon" interactive={false} className="absolute inset-0 min-h-0" />
        <p className={`${panel} bg-black/80 text-white`}>Pylonix: first light on every sensor</p>
      </>
    ),
  },
  { id: "tessaly", label: "Tessaly listens to every bearing", href: "#tessaly", content: <Spectrogram /> },
  {
    id: "nimbra",
    label: "Nimbra: plain words, sent on time",
    href: "#nimbra",
    content: (
      <div className="flex size-full items-end justify-between bg-[#f2efe7] p-[5cqi] text-[#191713]">
        <p className="max-w-[14ch] text-[8cqi] leading-none font-semibold tracking-tight">Plain words, sent on time.</p>
        <span className="text-[3.2cqi] font-semibold">Nimbra</span>
      </div>
    ),
  },
];

/** Five banners at trailer pace. Hover to hold, then click an edge, drag, or use the arrow keys. */
export function Default() {
  return (
    <div className="mx-auto w-full max-w-3xl">
      <BannerShuffleStack items={BANNERS} label="Partner banners" />
    </div>
  );
}

/** Calm pace with three banners on show. */
export function Calm() {
  return (
    <div className="mx-auto w-full max-w-2xl">
      <BannerShuffleStack pace="calm" visible={3} />
    </div>
  );
}
