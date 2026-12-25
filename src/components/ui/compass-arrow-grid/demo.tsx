"use client";

import { useState } from "react";
import { CompassArrowGrid, type CompassCell } from "@/components/ui/compass-arrow-grid/compass-arrow-grid";

/** Dark editorial card in auto mode — news travelling outward as a wave. */
export function Default() {
  return (
    <div className="flex w-full max-w-[396px] flex-col items-center gap-3">
      <div
        data-theme="dark"
        className="w-full rounded-[28px] border border-black/15 bg-[#050506] p-6 text-[#fafaf9] shadow-md sm:p-7 dark:border-white/[0.11]"
      >
        <h2 className="mb-6 font-display text-[2.05rem] leading-[1.06] font-normal tracking-[-0.02em] text-[#fafaf9] sm:mb-7 sm:text-[2.45rem]">
          Everyone noticed
          <br />
          at once.
        </h2>
        <CompassArrowGrid
          target="auto"
          columns={6}
          rows={7}
          interval={2400}
          accent="#ff007a"
          seed="compass-wave-95"
          className="max-w-none"
        />
      </div>
      <p className="text-center text-xs text-muted-foreground">
        Click any disc to pin the target. Click it again to release.
      </p>
    </div>
  );
}

/** Light pointer-tracking card with interactive grid semantics and keyboard navigation. */
export function PointerField() {
  const [cell, setCell] = useState<CompassCell>({ x: 2, y: 3 });

  return (
    <div className="flex w-full max-w-[396px] flex-col items-center gap-3">
      <div
        data-theme="light"
        className="w-full rounded-[28px] border border-black/[0.08] bg-[#fafaf9] p-6 text-[#1c1917] shadow-sm sm:p-7 dark:border-white/[0.14]"
      >
        <div className="mb-5 flex items-end justify-between gap-4 sm:mb-6">
          <div>
            <p className="font-mono text-[11px] tracking-[0.14em] text-[#6b635d] uppercase">Pointer field</p>
            <h2 className="mt-1 font-display text-[1.7rem] leading-[1.08] font-normal tracking-[-0.02em] text-[#1c1917] sm:text-[1.95rem]">
              Turn toward the signal.
            </h2>
          </div>
          <span className="shrink-0 rounded-full border border-black/[0.08] bg-[#f5f5f4] px-2.5 py-1 font-mono text-[11px] text-[#57534e] tabular-nums">
            {cell.x + 1},{cell.y + 1}
          </span>
        </div>
        <CompassArrowGrid
          target="pointer"
          columns={6}
          rows={6}
          accent="#c2410c"
          seed="pointer-field-115"
          onTargetChange={setCell}
          label="Interactive compass arrow field"
          className="max-w-none"
        />
      </div>
      <p className="text-center text-xs text-muted-foreground">
        Move across the grid, click to pin, or Tab in and use arrow keys.
      </p>
    </div>
  );
}

/** High-density grid (> 200 cells) rendered automatically on a single 2D canvas. */
export function DenseCanvas() {
  return (
    <div className="flex w-full max-w-[680px] flex-col items-center gap-3">
      <div
        data-theme="dark"
        className="w-full rounded-[28px] border border-black/15 bg-[#09090b] p-5 text-[#fafaf9] shadow-md sm:p-6 dark:border-white/[0.1]"
      >
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h2 className="font-display text-2xl leading-tight font-normal tracking-[-0.02em] text-[#fafaf9]">
            208 compasses, one canvas.
          </h2>
          <span className="shrink-0 font-mono text-[11px] text-[#9a928b]">Canvas mode</span>
        </div>
        <CompassArrowGrid
          target="auto"
          columns={16}
          rows={13}
          interval={2600}
          accent="#ff007a"
          seed="dense-canvas-field"
          className="max-w-none"
        />
      </div>
      <p className="text-center text-xs text-muted-foreground">
        Above 200 cells, the grid switches automatically to a single batched canvas.
      </p>
    </div>
  );
}
