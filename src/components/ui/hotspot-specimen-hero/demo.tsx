"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  HotspotSpecimenHero,
  type HotspotSpecimenItem,
  type HotspotSpecimenState,
} from "@/components/ui/hotspot-specimen-hero/hotspot-specimen-hero";

const SCAN_PRESETS: readonly (readonly HotspotSpecimenItem[])[] = [
  [
    {
      id: "left-ocellus",
      x: 0.246,
      y: 0.315,
      size: 0.29,
      mode: "noise",
      color: "#e6ecea",
      label: "19 contrast misses",
      detail: "Muted helper labels drop below 4.5:1 across four checkout panels on small viewports.",
    },
    {
      id: "thorax-bridge",
      x: 0.5,
      y: 0.295,
      size: 0.27,
      mode: "bayer",
      color: "#e8c45a",
      label: "Header shift +14px",
      detail: "Unreserved banner height pushes primary navigation downward after initial paint.",
    },
    {
      id: "right-hindwing",
      x: 0.692,
      y: 0.675,
      size: 0.28,
      mode: "blocks",
      color: "#e26348",
      label: "1 broken redirect",
      detail: "Legacy pricing route returns 404 whenever the trailing slash is omitted.",
    },
  ],
  [
    {
      id: "upper-right-ocellus",
      x: 0.758,
      y: 0.312,
      size: 0.29,
      mode: "noise",
      color: "#e6ecea",
      label: "6 trapped focus loops",
      detail: "Modal drawers on account settings keep Tab focus behind the backdrop.",
    },
    {
      id: "abdomen-axis",
      x: 0.5,
      y: 0.58,
      size: 0.26,
      mode: "bayer",
      color: "#e8c45a",
      label: "Slow font swap 380ms",
      detail: "Serif display face loads after first render without fallback metric matching.",
    },
    {
      id: "lower-left-ocellus",
      x: 0.308,
      y: 0.658,
      size: 0.28,
      mode: "blocks",
      color: "#e26348",
      label: "3 stale cache rules",
      detail: "Product thumbnails reuse last week's header after asset hash rotation.",
    },
  ],
];

/** Default Tessaly site checker hero with nocturnal moth specimen and interactive scan sweep. */
export function Default() {
  const [scanIndex, setScanIndex] = useState(0);
  const [scanState, setScanState] = useState<HotspotSpecimenState>("idle");
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (timerRef.current !== undefined) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleInspect = useCallback(() => {
    if (timerRef.current !== undefined) window.clearTimeout(timerRef.current);
    setScanState("loading");
    timerRef.current = window.setTimeout(() => {
      setScanIndex((prev) => (prev + 1) % SCAN_PRESETS.length);
      setScanState("ready");
    }, 1500);
  }, []);

  return (
    <div className="mx-auto w-full max-w-6xl">
      <HotspotSpecimenHero
        subject="moth"
        hotspots={SCAN_PRESETS[scanIndex]}
        title={"Small things show\nin good light."}
        description="Give Tessaly an address. It looks at every page up close and marks what you would have walked past."
        state={scanState}
        input={{
          label: "Site address to inspect",
          placeholder: "https://tessaly.example.com",
          action: "Inspect site",
          onSubmit: handleInspect,
        }}
      />
    </div>
  );
}

/** Jewel beetle specimen with half-open wing cases, veined hindwings and engraved line/edge lenses. */
export function JewelBeetle() {
  return (
    <div className="mx-auto w-full max-w-6xl">
      <HotspotSpecimenHero
        subject="beetle"
        title={"Trace every vein\nbefore launch."}
        description="Inspect layout shifts, missing descriptions and heavy assets across every route."
        ink="#9ec8c0"
        ground="#0b1315"
        hotspots={[
          {
            id: "elytron-left",
            x: 0.27,
            y: 0.28,
            size: 0.27,
            mode: "edges",
            color: "#dceae4",
            label: "12 missing alt tags",
            detail: "Product plates share empty descriptions where captions were expected.",
          },
          {
            id: "pronotum-center",
            x: 0.5,
            y: 0.32,
            size: 0.26,
            mode: "lines",
            color: "#e8c45a",
            label: "Layout shift +9px",
            detail: "Promo ribbon mounts late above the main hero container.",
          },
          {
            id: "hindwing-right",
            x: 0.72,
            y: 0.62,
            size: 0.28,
            mode: "blocks",
            color: "#e26348",
            label: "2 slow assets",
            detail: "Hero textures exceed 400 kB on standard mobile connections.",
          },
        ]}
        input={{
          label: "Preview deployment URL",
          placeholder: "https://preview.tessaly.example.com",
          action: "Run audit",
        }}
      />
    </div>
  );
}

/** Warm light-paper specimen stage showing automatic contrast adaptation on a pale ground. */
export function LightPaper() {
  return (
    <div className="mx-auto w-full max-w-6xl">
      <HotspotSpecimenHero
        subject="moth"
        ground="#f4f1ea"
        ink="#263656"
        title={"Every detail holds\nin daylight too."}
        description="Switch ground and ink to any fixed swatch or theme token while keeping crisp 4.5:1 copy."
        hotspots={[
          {
            id: "paper-left",
            x: 0.246,
            y: 0.315,
            size: 0.28,
            mode: "noise",
            color: "#d4dce8",
            label: "8 small tap targets",
            detail: "Toolbar icon buttons measure 32 px on coarse touch pointers.",
          },
          {
            id: "paper-center",
            x: 0.5,
            y: 0.295,
            size: 0.26,
            mode: "bayer",
            color: "#e3b448",
            label: "Heading order skip",
            detail: "Section cards jump directly from h1 to h4.",
          },
          {
            id: "paper-right",
            x: 0.692,
            y: 0.675,
            size: 0.27,
            mode: "blocks",
            color: "#d95b3f",
            label: "1 unlabelled input",
            detail: "Footer newsletter field relies on placeholder text alone.",
          },
        ]}
        input={null}
      />
    </div>
  );
}
