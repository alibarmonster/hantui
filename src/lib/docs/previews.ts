import { cache } from "react";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { readyComponents } from "@/content/components";
import { componentFiles, extractDemoVariants, readProjectFile } from "./source";

/** The demo each component shows in the gallery: the first variant in its demo.tsx. */
export const firstVariant = cache(async (slug: string) => extractDemoVariants(await readProjectFile(componentFiles(slug).demo))[0]?.name ?? "");

export const allPreviews = cache(async (): Promise<Record<string, string>> =>
  Object.fromEntries(await Promise.all(readyComponents.map(async (entry) => [entry.slug, await firstVariant(entry.slug)] as const))),
);

/** How a component is made or used, read from its source, so the filters can't drift from the code. */
export type Technique = "webgl" | "canvas" | "drag" | "scroll";

const withoutComments = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

async function techniquesOf(slug: string): Promise<Technique[]> {
  const own = withoutComments(await readProjectFile(componentFiles(slug).component));
  // One level down: the engine a component imports decides whether it draws on a canvas or the GPU.
  const libs = [...own.matchAll(/from "@\/lib\/([^"]+)"/g)].map((m) => m[1]).filter((p) => !/^(utils|motion)$/.test(p));
  const files = libs.flatMap((p) => [`src/lib/${p}.ts`, `src/lib/${p}.tsx`]).filter((f) => existsSync(join(process.cwd(), f)));
  const engine = withoutComments((await Promise.all(files.map(readProjectFile))).join("\n"));
  const all = `${own}\n${engine}`;
  const found: Technique[] = [];
  if (/getContext\(\s*"webgl|WebGLRenderer|WebGL2RenderingContext|lib\/webgl/.test(all)) found.push("webgl");
  else if (/getContext\(\s*"2d"|<canvas\b/.test(all)) found.push("canvas");
  if (/setPointerCapture|\bdrag(?:=\{|=")|\bdrag\n|onPan=|onDragEnd=|useDragControls\(/.test(own)) found.push("drag");
  if (/useScroll\(|scrollContainer|animation-timeline|animationTimeline/.test(own)) found.push("scroll");
  return found;
}

export const allTechniques = cache(async (): Promise<Record<string, Technique[]>> =>
  Object.fromEntries((await Promise.all(readyComponents.map(async (entry) => [entry.slug, await techniquesOf(entry.slug)] as const))).filter(([, t]) => t.length)),
);
