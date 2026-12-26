"use client";

import { useState } from "react";
import { getPlaceholderBrand, PlaceholderLogo } from "@/components/site/placeholder-logos";
import {
  ExplodedLayers,
  type ExplodedLayerItem,
} from "@/components/ui/exploded-layers/exploded-layers";

const PYLONIX = getPlaceholderBrand("Pylonix");

const PRESSURE_MAT_LAYERS: readonly ExplodedLayerItem[] = [
  {
    id: "skin",
    kind: "pads",
    label: "Skin",
    description: "A soft elastomer deck meets the contact load.",
    detail:
      "Twelve stepped tactile rings distribute vertical load evenly across the array while keeping lateral shear away from the sensing cells below.",
  },
  {
    id: "sensor",
    kind: "sensor",
    label: "Sensing sheet",
    description: "Resistance shifts across twelve cells as load moves.",
    detail:
      "Serpentine sensing cells route through 45-degree bus traces into an eight-conductor flexible ribbon ending in rigid contact fingers.",
  },
  {
    id: "base",
    kind: "frame",
    label: "Base",
    description: "A rigid frame holds the stack in alignment.",
    detail:
      "Six chamfered relief windows shed mass without losing stiffness, and four stepped corner standoffs register every upper sheet within tight tolerances.",
  },
];

const FULL_STACK_LAYERS: readonly ExplodedLayerItem[] = [
  {
    id: "cover",
    kind: "plate",
    label: "Shield plate",
    description: "Machined vents guard the upper contact surface.",
    detail:
      "Six stadium slots vent trapped air under fast load cycles while chamfered corner holes align over the base standoffs.",
  },
  {
    id: "pads",
    kind: "pads",
    label: "Pad matrix",
    description: "Twelve molded rings transfer force cleanly.",
    detail:
      "Each concentric ring compresses smoothly over its matched sensor cell and rebounds without sticking.",
  },
  {
    id: "sensor",
    kind: "sensor",
    label: "Sensing sheet",
    description: "Flexible traces carry twelve channels off-board.",
    detail:
      "Printed collector buses combine all twelve serpentine cells into a single strain-relieved flat ribbon cable.",
  },
  {
    id: "board",
    kind: "board",
    label: "Control board",
    description: "Dual microcontrollers sample and bridge the bus.",
    detail:
      "An eight-way shrouded board-edge connector links the dual QFP processor stage, quartz reference, and diagnostic micro-switch to the host.",
  },
  {
    id: "frame",
    kind: "frame",
    label: "Support chassis",
    description: "Windowed base anchors every mounting corner.",
    detail:
      "Four stepped alignment posts carry clamping loads straight through the stack without stressing the circuit board.",
  },
];

const CONTROL_BOARD_LAYERS: readonly ExplodedLayerItem[] = [
  {
    id: "shield",
    kind: "plate",
    label: "Top shroud",
    description: "Slotted cover vents heat above the processor.",
    detail:
      "A brushed top cover shields the control stage from debris while six milled slots keep airflow moving over the main QFP package.",
  },
  {
    id: "controller",
    kind: "board",
    label: "Control board",
    description: "Eight shrouded contacts feed dual logic stages.",
    detail:
      "Signals enter through an eight-chamber latching socket, route across 45-degree Manhattan traces into dual QFP packages, and verify latch seating through a side micro-switch.",
  },
];

export function Default() {
  return (
    <div className="mx-auto w-full max-w-[760px]">
      <ExplodedLayers
        layers={PRESSURE_MAT_LAYERS}
        title={
          <>
            Under the
            <br />
            surface
          </>
        }
        brand={<PlaceholderLogo brand={PYLONIX} className="text-[18px]" />}
        caption="Exploded view"
      />
    </div>
  );
}

export function ManualScrub() {
  const [progress, setProgress] = useState(1);
  const [activeId, setActiveId] = useState<string | null>(null);

  return (
    <div className="mx-auto flex w-full max-w-[820px] flex-col gap-3">
      <ExplodedLayers
        layers={FULL_STACK_LAYERS}
        trigger="manual"
        progress={progress}
        onProgressChange={setProgress}
        gap={158}
        activeId={activeId}
        onActiveChange={setActiveId}
        title={
          <>
            Five layers,
            <br />
            one footprint
          </>
        }
        brand={<PlaceholderLogo brand={PYLONIX} className="text-[17px]" />}
        caption="Full stack"
      />
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => {
            setActiveId(null);
            setProgress(0);
          }}
          className="h-11 cursor-pointer rounded-full border border-border bg-background px-4 text-xs font-medium text-foreground transition-colors outline-none hover:bg-surface focus-visible:ring-2 focus-visible:ring-ring"
        >
          Assemble (0%)
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveId(null);
            setProgress(1);
          }}
          className="h-11 cursor-pointer rounded-full border border-border bg-background px-4 text-xs font-medium text-foreground transition-colors outline-none hover:bg-surface focus-visible:ring-2 focus-visible:ring-ring"
        >
          Pull apart (100%)
        </button>
        <button
          type="button"
          aria-pressed={activeId === "board"}
          onClick={() => setActiveId((cur) => (cur === "board" ? null : "board"))}
          className="h-11 cursor-pointer rounded-full border border-border bg-background px-4 text-xs font-medium text-foreground transition-colors outline-none hover:bg-surface focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-foreground aria-pressed:text-background"
        >
          {activeId === "board" ? "Close board view" : "Inspect control board"}
        </button>
      </div>
    </div>
  );
}

export function ScrollReveal() {
  return (
    <div className="mx-auto w-full max-w-[760px]">
      <ExplodedLayers
        layers={CONTROL_BOARD_LAYERS}
        trigger="scroll"
        gap={168}
        ink="#18212b"
        body="#cad6e0"
        markerColor="#e69b24"
        title={
          <>
            Inside the
            <br />
            housing
          </>
        }
        brand={<PlaceholderLogo brand={PYLONIX} className="text-[18px]" />}
        caption="Control board"
        className="[--el-ground:#e8e5dc] [--el-text:#18212b] [--el-muted:#414e5c] [--el-leader:#18212b] dark:[--el-ground:#20252c] dark:[--el-text:#edf2f7] dark:[--el-muted:#a7b4c4] dark:[--el-leader:#edf2f7] dark:[--el-leader-halo:#0f141a]"
      />
    </div>
  );
}
