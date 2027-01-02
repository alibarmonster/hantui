"use client";

import { DitherModePlate, type DitherModePlateProps } from "@/components/ui/dither-mode-plate/dither-mode-plate";

const WALL_PLATES: readonly DitherModePlateProps[] = [
  {
    art: "heron",
    palette: [
      { code: "PL 01-A", name: "Abyss Ink", hex: "#0b0e17" },
      { code: "PL 01-B", name: "Tide Cyan", hex: "#27c6dc" },
      { code: "PL 01-C", name: "Peony Chalk", hex: "#f29be2" },
    ],
    words: ["Sharp.", "Still.", "Nocturnal."],
    sequence: ["bayer", "noise", "solid", "blocks", "edges", "lines"],
    interval: 1700,
    seed: 11,
  },
  {
    art: "carp",
    palette: [
      { code: "PL 02-A", name: "Washi Cream", hex: "#efe7d6" },
      { code: "PL 02-B", name: "Carmine Pop", hex: "#e63278" },
      { code: "PL 02-C", name: "Harbor Teal", hex: "#0b6b72" },
    ],
    words: ["Fluid.", "Bold.", "Pressed."],
    sequence: ["noise", "solid", "bayer", "lines", "edges", "blocks"],
    interval: 1900,
    seed: 22,
  },
  {
    art: "stag-beetle",
    palette: [
      { code: "PL 03-A", name: "Lacquer Dark", hex: "#1e060b" },
      { code: "PL 03-B", name: "Vermilion", hex: "#bf1e2e" },
      { code: "PL 03-C", name: "Ochre Brass", hex: "#e8b44c" },
    ],
    words: ["Armored.", "Warm.", "Heavy."],
    sequence: ["blocks", "bayer", "edges", "solid", "noise", "lines"],
    interval: 2100,
    seed: 33,
  },
  {
    art: "sea-serpent",
    palette: [
      { code: "PL 04-A", name: "Trench Black", hex: "#080d14" },
      { code: "PL 04-B", name: "Glacier Mist", hex: "#9ad9ec" },
      { code: "PL 04-C", name: "Flare Coral", hex: "#ec3e2e" },
    ],
    words: ["Deep.", "Quick.", "Electric."],
    sequence: ["edges", "lines", "bayer", "noise", "solid", "blocks"],
    interval: 1850,
    seed: 44,
  },
];

/** A wall of four specimen plates, each pairing an original grayscale creature with its own press sequence and ink set. */
export function Default() {
  return (
    <div className="mx-auto grid w-full max-w-4xl gap-5 sm:grid-cols-2">
      {WALL_PLATES.map((plate, index) => (
        <DitherModePlate key={index} {...plate} />
      ))}
    </div>
  );
}

/** Two-ink monochrome press plate in rice paper and sumi ink. */
export function TwoInkPress() {
  return (
    <div className="mx-auto w-full max-w-[380px]">
      <DitherModePlate
        art="carp"
        palette={[
          { code: "PL 09-A", name: "Rice Paper", hex: "#f1ece0" },
          { code: "PL 09-B", name: "Sumi Ink", hex: "#141414" },
        ]}
        words={["Quiet.", "Honest.", "Raw."]}
        sequence={["bayer", "solid", "edges", "lines", "noise", "blocks"]}
        interval={2000}
        seed={9}
      />
    </div>
  );
}

/** Single plate using default props alone. */
export function SinglePlate() {
  return (
    <div className="mx-auto w-full max-w-[380px]">
      <DitherModePlate />
    </div>
  );
}
