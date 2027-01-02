import fs from "node:fs/promises";
import path from "node:path";
import { compile, optimize } from "@tailwindcss/node";
import { Scanner } from "@tailwindcss/oxide";
import { componentFiles, readProjectFile } from "./source";

/*
 * Only the demo's classes, all below `.demo-gate`, in a layer above the site's and below full.css. The page's own
 * elements never match them, and full.css takes over when it loads.
 */
const INPUT = `
@layer theme, base, components, site, demo, utilities;
@import "tailwindcss/theme.css" layer(theme);
@reference "./globals.css";
@layer demo {
  .demo-gate {
    display: contents;
    @tailwind utilities;
  }
  .demo-wait {
    display: none;
  }
}
`;

const ROOT = path.join(/*turbopackIgnore: true*/ process.cwd(), "src");

async function findModule(base: string) {
  for (const end of [".tsx", ".ts", "/index.ts", "/index.tsx"]) {
    const file = base + end;
    if (await fs.access(path.join(/*turbopackIgnore: true*/ ROOT, file)).then(() => true, () => false)) return file;
  }
  return null;
}

/** Every project file a module imports, directly or through others. Paths are relative to src. */
async function collect(file: string, seen = new Map<string, string>()) {
  if (seen.has(file)) return seen;
  const source = await readProjectFile(`src/${file}`);
  seen.set(file, source);
  for (const [, target] of source.matchAll(/(?:from|import\()\s*"((?:@\/|\.{1,2}\/)[^"]+)"/g)) {
    const next = await findModule(target.startsWith("@/") ? target.slice(2) : path.posix.join(path.posix.dirname(file), target));
    if (next) await collect(next, seen);
  }
  return seen;
}

/**
 * The styles one component's demos need, small enough to travel inside its page (2-6 kB compressed). The
 * server-rendered demo is then complete at the first paint instead of waiting for full.css.
 */
export async function demoCss(slug: string) {
  const files = await collect(componentFiles(slug).demo.replace(/^src\//, ""));
  const compiler = await compile(INPUT, { base: path.join(/*turbopackIgnore: true*/ ROOT, "app"), onDependency: () => {} });
  const candidates = new Scanner({}).scanFiles([...files].map(([file, content]) => ({ content, extension: path.extname(file).slice(1) })));
  return optimize(compiler.build(candidates), { minify: true }).code;
}
