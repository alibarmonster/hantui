import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ReactNode } from "react";
import { siteConfig } from "@/config/site";
import { GHOST_OFFSET, H_PATH } from "@/components/site/logo";

/** Open Graph images are 1200 × 630. */
export const OG_SIZE = { width: 1200, height: 630 };

const font = (file: string) => readFile(join(process.cwd(), "node_modules/geist/dist/fonts", file));

let display: Promise<ArrayBuffer | null> | null = null;

/**
 * Host Grotesk 600 for the wordmark and headlines, fetched once per build from Google Fonts (which serves
 * TrueType to plain clients, the format next/og reads). Null when offline: Geist stands in.
 */
function loadDisplay() {
  display ??= (async () => {
    try {
      const css = await (await fetch("https://fonts.googleapis.com/css2?family=Host+Grotesk:wght@600", { signal: AbortSignal.timeout(8000) })).text();
      const url = css.match(/src: url\((.+?)\) format\('truetype'\)/)?.[1];
      return url ? await (await fetch(url, { signal: AbortSignal.timeout(8000) })).arrayBuffer() : null;
    } catch {
      return null;
    }
  })();
  return display;
}

/** Fonts for next/og images: Geist for text, Host Grotesk for the wordmark and headlines when it can be fetched. */
export async function ogFonts() {
  const [regular, semibold, mono, grotesk] = await Promise.all([
    font("geist-sans/Geist-Regular.ttf"),
    font("geist-sans/Geist-SemiBold.ttf"),
    font("geist-mono/GeistMono-Regular.ttf"),
    loadDisplay(),
  ]);
  return [
    { name: "Geist", data: regular, weight: 400 as const, style: "normal" as const },
    { name: "Geist", data: semibold, weight: 600 as const, style: "normal" as const },
    { name: "Geist Mono", data: mono, weight: 400 as const, style: "normal" as const },
    ...(grotesk ? [{ name: "Host Grotesk", data: grotesk, weight: 600 as const, style: "normal" as const }] : []),
  ];
}

const host = siteConfig.url.replace(/^https?:\/\//, "");

/** The colors of the field, as hex: next/og can't read the site's tokens. */
export const OG_COLORS = { field: "#00593f", text: "#ffffff", muted: "#b9dccd", ghost: "#ffb0d9" };
export const OG_DISPLAY = "Host Grotesk, Geist";

/** The green field, the logo top-left and the site address bottom-right. */
export function OgFrame({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        background: OG_COLORS.field,
        fontFamily: "Geist",
        color: OG_COLORS.text,
      }}
    >
      <div style={{ position: "relative", display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: "64px 72px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <svg width="47" height="48" viewBox="2.6 2 19.4 19.8">
            <path d={H_PATH} transform={`translate(${GHOST_OFFSET} 0)`} fill={OG_COLORS.ghost} />
            <path d={H_PATH} fill={OG_COLORS.text} />
          </svg>
          <div style={{ display: "flex", fontFamily: OG_DISPLAY, fontSize: 36, fontWeight: 600, letterSpacing: "-0.03em" }}>
            {siteConfig.name}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>{children}</div>
        <div style={{ display: "flex", justifyContent: "flex-end", fontFamily: "Geist Mono", fontSize: 22, color: OG_COLORS.muted }}>{host}</div>
      </div>
    </div>
  );
}
