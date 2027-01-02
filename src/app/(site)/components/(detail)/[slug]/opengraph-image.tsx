import { ImageResponse } from "next/og";
import { categories, getComponent, readyComponents } from "@/content/components";
import { OG_COLORS, OG_DISPLAY, OG_SIZE, OgFrame, ogFonts } from "@/lib/og";

export const alt = "Component preview from hantui";
export const size = OG_SIZE;
export const contentType = "image/png";

export function generateStaticParams() {
  return readyComponents.map((entry) => ({ slug: entry.slug }));
}

export default async function ComponentImage({ params }: { params: Promise<{ slug: string }> }) {
  const entry = getComponent((await params).slug);
  const category = categories.find((c) => c.id === entry?.category)?.name ?? "Component";
  return new ImageResponse(
    (
      <OgFrame>
        <div style={{ display: "flex", fontSize: 30, color: OG_COLORS.ghost }}>{category}</div>
        <div style={{ display: "flex", marginTop: 14, fontFamily: OG_DISPLAY, fontSize: 108, fontWeight: 600, letterSpacing: "-0.04em", lineHeight: 1.02 }}>{entry?.name ?? "hantui"}</div>
        <div style={{ display: "flex", marginTop: 24, fontSize: 32, color: OG_COLORS.muted, maxWidth: 940, lineHeight: 1.35 }}>{entry?.description ?? ""}</div>
        <div
          style={{
            display: "flex",
            alignSelf: "flex-start",
            marginTop: 40,
            padding: "12px 20px",
            borderRadius: 999,
            background: "#00452f",
            fontFamily: "Geist Mono",
            fontSize: 22,
          }}
        >
          <span style={{ color: OG_COLORS.muted }}>$&nbsp;</span>npx shadcn@latest add @hantui/{entry?.slug}
        </div>
      </OgFrame>
    ),
    { ...size, fonts: await ogFonts() },
  );
}
