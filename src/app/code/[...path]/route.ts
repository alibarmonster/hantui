import { readyComponents } from "@/content/components";
import { demoUrl, sourceUrl } from "@/lib/docs/code-url";
import { highlight } from "@/lib/docs/highlight";
import { getInstallInfo } from "@/lib/docs/install";
import { componentFiles, extractDemoVariants, readProjectFile } from "@/lib/docs/source";

/**
 * Highlighted code as static HTML fragments: every component, the shared helpers components install, and each
 * demo variant. Component pages show the first lines and load the rest from here on demand.
 */
export const dynamic = "force-static";
export const dynamicParams = false;

const MOTION = "src/lib/motion.ts";
const segments = (url: string) => ({ path: url.split("/").slice(2) });

export async function generateStaticParams() {
  const urls = new Set([sourceUrl(MOTION)]);
  await Promise.all(
    readyComponents.map(async ({ slug }) => {
      const files = componentFiles(slug);
      const [install, demo] = await Promise.all([getInstallInfo(slug), readProjectFile(files.demo)]);
      for (const file of [files.component, ...install.libFiles]) urls.add(sourceUrl(file));
      for (const variant of extractDemoVariants(demo)) urls.add(demoUrl(slug, variant.name));
    }),
  );
  return [...urls].map(segments);
}

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const [kind, slug, name] = path;
  let html: string;
  if (kind === "demo") {
    const variant = extractDemoVariants(await readProjectFile(componentFiles(slug).demo)).find((v) => v.name === name);
    if (!variant) return new Response("Not found", { status: 404 });
    html = await highlight(variant.code);
  } else {
    const file = `src/${path.join("/")}`;
    html = await highlight(await readProjectFile(file), file.endsWith(".ts") ? "ts" : "tsx");
  }
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex" } });
}
