import { ImageResponse } from "next/og";
import { readyComponents } from "@/content/components";
import { OG_COLORS, OG_DISPLAY, OG_SIZE, OgFrame, ogFonts } from "@/lib/og";

export const alt = "hantui: animated, accessible React components";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function OpenGraphImage() {
  return new ImageResponse(
    (
      <OgFrame>
        <div style={{ display: "flex", flexWrap: "wrap", fontFamily: OG_DISPLAY, fontSize: 112, fontWeight: 600, letterSpacing: "-0.04em", lineHeight: 0.98 }}>
          Interfaces with a little&nbsp;<span style={{ color: OG_COLORS.ghost }}>ghost</span>&nbsp;in them.
        </div>
        <div style={{ display: "flex", marginTop: 26, fontSize: 30, color: OG_COLORS.muted, maxWidth: 900, lineHeight: 1.35 }}>
          {readyComponents.length} animated, accessible React components. Copy the source or install with the shadcn CLI.
        </div>
      </OgFrame>
    ),
    { ...size, fonts: await ogFonts() },
  );
}
