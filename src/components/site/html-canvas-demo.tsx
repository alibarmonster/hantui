"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { DemoStateSwitcher } from "@/components/site/demo-state-switcher";
import { HtmlCanvasStatusChip } from "@/components/site/html-canvas-status";
import type { HtmlCanvasMode } from "@/lib/html-canvas/use-html-canvas";

/** True inside a preview tile (see FitPreview). Kept here so a tile's demo can read it. */
export const InPreviewTile = createContext(false);

/**
 * Demo-only frame for HTML in Canvas components: a Native / Fallback switch (so the fallback can be
 * compared even where the API works) and a chip with the mode the component actually rendered in.
 */
export function HtmlCanvasDemo({ children, className }: { children: (props: { rendering: HtmlCanvasMode; onModeChange: (native: boolean) => void }) => ReactNode; className?: string }) {
  const [mode, setMode] = useState<"auto" | "fallback">("auto");
  const [native, setNative] = useState(false);
  // A scaled-down tile shows the CSS version, which draws everywhere, without the switch.
  if (useContext(InPreviewTile)) return <div className={className ?? "flex w-full flex-col items-center gap-4"}>{children({ rendering: "fallback", onModeChange: setNative })}</div>;
  return (
    <div className={className ?? "flex w-full flex-col items-center gap-4"}>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <DemoStateSwitcher<"auto" | "fallback">
          label="Rendering"
          states={[
            { value: "auto", label: "Native" },
            { value: "fallback", label: "Fallback" },
          ]}
          value={mode}
          onChange={setMode}
        />
        <HtmlCanvasStatusChip native={native} />
      </div>
      {children({ rendering: mode, onModeChange: setNative })}
    </div>
  );
}
