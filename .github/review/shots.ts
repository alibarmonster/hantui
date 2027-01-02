/**
 * Temporary: screenshots every demo of the slugs passed as arguments, for review. Reports console output and
 * horizontal overflow. An optional `scripts/<slug>.ts` adds interaction checks:
 * `export default async (page, shot, log) => {}`.
 */
import { chromium, type Page } from "playwright";
import { existsSync, mkdirSync, readFileSync } from "node:fs";

const repo = process.env.GITHUB_WORKSPACE ?? process.cwd();
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const report: string[] = [];

type Job = { slug: string; variant: string; theme: "light" | "dark"; width: number; reduced?: boolean; script?: string };

async function run({ slug, variant, theme, width, reduced, script }: Job) {
  const name = [variant, theme, width, reduced && "reduced", script && "script"].filter(Boolean).join("-");
  const out = `${repo}/shots/${slug}`;
  mkdirSync(out, { recursive: true });
  const context = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 900 }, hasTouch: width < 600, isMobile: width < 600, colorScheme: theme, reducedMotion: reduced ? "reduce" : "no-preference" });
  // Components switch to their fallback on software WebGL. The runner has nothing else, so hide the renderer's name.
  await context.addInitScript(() => {
    const read = WebGL2RenderingContext.prototype.getParameter;
    WebGL2RenderingContext.prototype.getParameter = function (key: number) {
      const value = read.call(this, key);
      return typeof value === "string" ? value.replace(/swiftshader|llvmpipe|software/gi, "GPU") : value;
    };
  });
  const page: Page = await context.newPage();
  const log = new Set<string>();
  page.on("console", (m) => ["error", "warning"].includes(m.type()) && !/Reduced Motion enabled|GPU stall/.test(m.text()) && log.add(`${m.type()}: ${m.text().slice(0, 400)}`));
  page.on("pageerror", (e) => log.add(`pageerror: ${e.message.slice(0, 400)}`));
  try {
    await page.goto(`http://localhost:3000/preview/${slug}?theme=${theme}&variant=${variant}`, { waitUntil: "load", timeout: 90000 });
    await page.waitForFunction(() => (document.querySelector("main")?.children.length ?? 0) > 1, null, { timeout: 30000 });
    const shot = (label: string) => page.screenshot({ path: `${out}/${name}-${label}.png` });
    // The dev server can remount the page once after its first compile.
    if (script) await page.waitForTimeout(2500);
    if (script) await (await import(script)).default(page, shot, (line: string) => report.push(`${slug} ${line}`));
    else {
      await page.waitForTimeout(6500);
      await shot("6500");
    }
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    report.push(`${slug} ${name}: overflowX=${over} console=${log.size ? [...log].join(" | ") : "clean"}`);
  } catch (error) {
    report.push(`${slug} ${name}: FAILED ${String(error).slice(0, 300)}`);
  }
  await context.close();
}

const jobs: Job[] = process.argv.slice(2).flatMap((slug) => {
  const demo = readFileSync(`${repo}/src/components/ui/${slug}/demo.tsx`, "utf8");
  const variants = [...demo.matchAll(/^export function (\w+)/gm)].map((m) => m[1]);
  const script = `${import.meta.dirname}/scripts/${slug}.ts`;
  return [
    ...variants.flatMap((variant): Job[] => [
      { slug, variant, theme: "light", width: 1200 },
      { slug, variant, theme: "dark", width: 1200 },
      { slug, variant, theme: "light", width: 390 },
    ]),
    { slug, variant: variants[0], theme: "dark", width: 390 } as Job,
    { slug, variant: variants[0], theme: "light", width: 360 } as Job,
    { slug, variant: variants[0], theme: "light", width: 1200, reduced: true } as Job,
    ...(existsSync(script) ? [{ slug, variant: variants[0], theme: "light", width: 1200, script } as Job] : []),
  ];
});

await Promise.all([0, 1].map(async () => {
  for (let job = jobs.shift(); job; job = jobs.shift()) await run(job);
}));
await browser.close();
console.log(report.sort().join("\n"));
