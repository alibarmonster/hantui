"use client";

import { useState } from "react";
import {
  DEFAULT_VOXEL_LAYERS,
  VoxelGardenLayers,
  type VoxelGardenLayer,
  type VoxelGardenPalette,
} from "@/components/ui/voxel-garden-layers/voxel-garden-layers";

/** Driftwell household budget diagram with bright/soft palette toggle and interactive traces. */
export function Default() {
  const [palette, setPalette] = useState<VoxelGardenPalette>("bright");

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">Driftwell household map</span>
        <div className="inline-flex rounded-full border border-border bg-background p-0.5" role="group" aria-label="Color palette">
          {(["bright", "soft"] as const).map((preset) => (
            <button
              key={preset}
              type="button"
              aria-pressed={palette === preset}
              onClick={() => setPalette(preset)}
              className={
                palette === preset
                  ? "min-h-11 rounded-full bg-foreground px-4 text-xs font-medium text-background capitalize focus-visible:ring-2 focus-visible:ring-ring"
                  : "min-h-11 rounded-full px-4 text-xs font-medium text-muted-foreground capitalize hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              }
            >
              {preset}
            </button>
          ))}
        </div>
      </div>

      <VoxelGardenLayers
        palette={palette}
        title={
          <h3 className="text-3xl leading-[1.06] font-semibold tracking-[-0.03em] text-foreground sm:text-4xl">
            <span className="block font-normal text-muted-foreground">How a budget</span>
            grows steady.
          </h3>
        }
      />
    </div>
  );
}

/** Soft editorial colorway with a pre-selected flower trace down to the highlighted room bed. */
export function SoftTraced() {
  return (
    <div className="mx-auto w-full max-w-4xl">
      <VoxelGardenLayers palette="soft" defaultTraceId="summer-trip" />
    </div>
  );
}

/** Interactive health sliders showing weak layers fading and dependent flowers drooping. */
export function HealthState() {
  const [receiptsHealth, setReceiptsHealth] = useState(0.45);
  const [habitsHealth, setHabitsHealth] = useState(0.85);

  const layers: readonly VoxelGardenLayer[] = DEFAULT_VOXEL_LAYERS.map((layer) => {
    if (layer.id === "receipts") return { ...layer, health: receiptsHealth };
    if (layer.id === "habits") return { ...layer, health: habitsHealth };
    return layer;
  });

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <div className="grid gap-3 rounded-xl border border-border bg-background p-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-xs font-medium text-foreground">
          <span className="flex justify-between">
            <span>Receipts health</span>
            <span className="text-muted-foreground tabular-nums">{Math.round(receiptsHealth * 100)}%</span>
          </span>
          <input
            type="range"
            min={0.2}
            max={1}
            step={0.05}
            value={receiptsHealth}
            onChange={(e) => setReceiptsHealth(Number(e.target.value))}
            className="h-6 w-full accent-foreground"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-xs font-medium text-foreground">
          <span className="flex justify-between">
            <span>Habits health</span>
            <span className="text-muted-foreground tabular-nums">{Math.round(habitsHealth * 100)}%</span>
          </span>
          <input
            type="range"
            min={0.2}
            max={1}
            step={0.05}
            value={habitsHealth}
            onChange={(e) => setHabitsHealth(Number(e.target.value))}
            className="h-6 w-full accent-foreground"
          />
        </label>
      </div>

      <VoxelGardenLayers layers={layers} defaultTraceId="summer-trip" />
    </div>
  );
}
