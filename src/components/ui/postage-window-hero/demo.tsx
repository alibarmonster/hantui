"use client";

import { useRef, useState } from "react";
import { getPlaceholderBrand, PlaceholderLogo } from "@/components/site/placeholder-logos";
import {
  PostageStamp,
  PostageWindowHero,
  type PostageWindowSceneName,
} from "@/components/ui/postage-window-hero/postage-window-hero";

const NIMBRA = getPlaceholderBrand("Nimbra");

function NimbraMark() {
  return <PlaceholderLogo brand={NIMBRA} className="text-[22px] text-white" />;
}

export function Default() {
  return (
    <div className="w-full max-w-5xl">
      <PostageWindowHero
        as="h2"
        eyebrow={{ label: "Start a notebook", href: "#notebook" }}
        title={
          <>
            Send yourself
            <br />
            somewhere.
          </>
        }
        scene="wing"
        serial="NB-4082"
        brand={<NimbraMark />}
        tagline="Field notes for the road."
        postmark={{ top: "NIMBRA POST", bottom: "AIR MAIL", date: "14 OCT 26" }}
      />
    </div>
  );
}

const SCENES: {
  id: PostageWindowSceneName;
  label: string;
  eyebrow: string;
  line1: string;
  line2: string;
  serial: string;
  date: string;
  tagline: string;
}[] = [
  {
    id: "wing",
    label: "Wing",
    eyebrow: "Start a notebook",
    line1: "Send yourself",
    line2: "somewhere.",
    serial: "NB-4082",
    date: "14 OCT 26",
    tagline: "Field notes for the road.",
  },
  {
    id: "terminal",
    label: "Terminal",
    eyebrow: "Open departure log",
    line1: "Keep every gate",
    line2: "in one pocket.",
    serial: "NB-5190",
    date: "22 NOV 26",
    tagline: "Routes, timings and quiet benches.",
  },
  {
    id: "bloom",
    label: "Bloom",
    eyebrow: "Browse postcards",
    line1: "Collect places",
    line2: "as they bloom.",
    serial: "NB-6403",
    date: "08 APR 27",
    tagline: "Sketches saved from every stop.",
  },
];

export function SceneSwitcher() {
  const [scene, setScene] = useState<PostageWindowSceneName>("wing");
  const active = SCENES.find((item) => item.id === scene) ?? SCENES[0];

  return (
    <div className="flex w-full max-w-5xl flex-col items-center gap-4">
      <PostageWindowHero
        as="h2"
        eyebrow={{ label: active.eyebrow, href: `#${active.id}` }}
        title={
          <>
            {active.line1}
            <br />
            {active.line2}
          </>
        }
        scene={active.id}
        serial={active.serial}
        brand={<NimbraMark />}
        tagline={active.tagline}
        postmark={{ top: "NIMBRA POST", bottom: active.label.toUpperCase(), date: active.date }}
      />
      <div role="group" aria-label="Choose stamp scene" className="flex flex-wrap justify-center gap-2">
        {SCENES.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={scene === item.id}
            onClick={() => setScene(item.id)}
            className="h-11 cursor-pointer rounded-full border border-border bg-background px-5 text-[13px] font-medium text-foreground transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground aria-pressed:bg-foreground aria-pressed:text-background"
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const ROW_STAMPS: {
  scene: PostageWindowSceneName;
  serial: string;
  rotation: number;
  bottom: string;
  date: string;
  caption: string;
}[] = [
  { scene: "wing", serial: "NB-4082", rotation: -5, bottom: "AIR MAIL", date: "14 OCT 26", caption: "Window seat" },
  { scene: "terminal", serial: "NB-5190", rotation: 2, bottom: "GATE B12", date: "22 NOV 26", caption: "Concourse hall" },
  { scene: "bloom", serial: "NB-6403", rotation: -4, bottom: "GARDEN", date: "08 APR 27", caption: "Botanical room" },
];

export function ThreeStamps() {
  const stageRef = useRef<HTMLDivElement>(null);

  return (
    <div
      ref={stageRef}
      className="relative w-full max-w-5xl overflow-hidden rounded-3xl bg-[linear-gradient(160deg,#141724_0%,#1c2033_55%,#11131e_100%)] px-6 py-10 text-[#f4f6fc] sm:px-10 sm:py-12"
    >
      <div className="mb-8 flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-[12px] font-bold tracking-[0.16em] text-[#d8f238] uppercase">Nimbra Issue 04</p>
        <p className="text-[13px] text-[#c7cde2]">Tilt, drag or click any stamp to postmark it.</p>
      </div>
      <div className="grid grid-cols-1 items-center justify-items-center gap-10 sm:grid-cols-3 sm:gap-6">
        {ROW_STAMPS.map((item) => (
          <div key={item.scene} className="flex w-full flex-col items-center gap-5">
            <PostageStamp
              scene={item.scene}
              serial={item.serial}
              rotation={item.rotation}
              postmark={{ top: "NIMBRA POST", bottom: item.bottom, date: item.date }}
              boundsRef={stageRef}
              className="w-[64%] max-w-[270px] min-w-[190px] sm:w-full"
            />
            <span className="font-mono text-[11px] tracking-[0.14em] text-[#cbd1e6] uppercase">{item.caption}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ExpandOnScroll() {
  const frameRef = useRef<HTMLDivElement>(null);

  return (
    <div className="flex w-full max-w-5xl flex-col gap-2">
      <p className="text-[12px] font-medium text-muted-foreground">Scroll inside the frame to expand the stamp window.</p>
      <div
        ref={frameRef}
        className="relative h-[640px] w-full overflow-x-hidden overflow-y-auto rounded-3xl border border-border bg-[#10163b]"
      >
        <PostageWindowHero
          as="h2"
          scene="terminal"
          expandOnScroll
          scrollContainer={frameRef}
          eyebrow={{ label: "Open departure log", href: "#departure-log" }}
          title={
            <>
              Look through
              <br />
              the window.
            </>
          }
          serial="NB-5190"
          brand={<NimbraMark />}
          tagline="Scroll to step inside."
          postmark={{ top: "NIMBRA POST", bottom: "TERMINAL", date: "22 NOV 26" }}
          className="rounded-none"
        />
        <div className="flex min-h-36 items-center justify-between gap-4 bg-[#0c102d] px-6 py-8 text-[#d4defc] sm:px-10">
          <p className="text-sm font-medium">Next stop logged in Nimbra.</p>
          <span className="font-mono text-xs tracking-[0.14em] uppercase">Gate B12</span>
        </div>
      </div>
    </div>
  );
}
