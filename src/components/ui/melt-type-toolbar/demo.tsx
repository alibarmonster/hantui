"use client";

import { useRef, useState, type CSSProperties } from "react";
import { MeltTypeToolbar, type MeltToolbarValue } from "@/components/ui/melt-type-toolbar/melt-type-toolbar";

const START: MeltToolbarValue = { size: "m", weight: "regular", align: "left", leading: "normal", caps: false };
const SIZE: Record<string, number> = { s: 22, m: 30, l: 37, xl: 44 };
const WEIGHT: Record<string, number> = { light: 300, regular: 400, heavy: 800 };
const LEADING: Record<string, number> = { tight: 1.05, normal: 1.2, loose: 1.5 };

/** The settings of the toolbar as text styles. */
const styleOf = (value: MeltToolbarValue): CSSProperties => ({
  fontSize: `min(${SIZE[String(value.size)] ?? 30}px, ${(SIZE[String(value.size)] ?? 30) / 3.6}cqw)`,
  fontWeight: WEIGHT[String(value.weight)] ?? 400,
  textAlign: value.align === "center" ? "center" : value.align === "right" ? "right" : "left",
  lineHeight: LEADING[String(value.leading)] ?? 1.2,
  textTransform: value.caps === true ? "uppercase" : "none",
});

const CARD = "@container relative w-full max-w-[520px] rounded-[22px] border-[6px] border-foreground/[0.07] bg-background text-foreground";

/** A text card set with the toolbar: hover for a name, press for a panel that grows out of the bar. */
export function Default() {
  const [value, setValue] = useState(START);
  return (
    <div className={`${CARD} mx-auto flex min-h-[340px] flex-col justify-between gap-6 px-2 pt-4 pb-2 sm:px-3 sm:pb-3`}>
      <p className="px-2 tracking-tight break-words" style={styleOf(value)}>
        The ferry is late
        <br />
        and nobody minds.
      </p>
      <MeltTypeToolbar value={value} defaultValue={START} onValueChange={setValue} className="self-center" />
    </div>
  );
}

/** Selection mode: select some of the text and the bar rises above it. */
export function FloatingOnSelection() {
  const [value, setValue] = useState<MeltToolbarValue>({ ...START, size: "s" });
  const text = useRef<HTMLParagraphElement>(null);
  return (
    <div className={`${CARD} mx-auto px-5 pt-24 pb-6`}>
      <p ref={text} className="tracking-tight break-words" style={styleOf(value)}>
        Nobody on the pier is in a hurry. The kiosk sells one kind of soup, and the timetable is a suggestion.
      </p>
      <p className="mt-4 text-[13px] text-muted-foreground">Select some of the text. Alt+F10 moves into the toolbar.</p>
      <MeltTypeToolbar selection={text} value={value} defaultValue={{ ...START, size: "s" }} onValueChange={setValue} />
    </div>
  );
}
