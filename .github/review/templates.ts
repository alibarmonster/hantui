/** Temporary: walks one website template at several sizes, takes a screenshot per screen and tries its controls. */
import { chromium, type Page } from "playwright";
import { mkdirSync } from "node:fs";

const site = process.argv[2];
const out = `${process.env.GITHUB_WORKSPACE}/shots`;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const url = `http://localhost:3000/templates/${site}`;

async function open(name: string, width: number, height: number, theme: "light" | "dark", reduced: boolean, work: (page: Page, log: (line: string) => void) => Promise<void>) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 600, isMobile: width < 600, colorScheme: theme, reducedMotion: reduced ? "reduce" : "no-preference" });
  await context.addInitScript(() => {
    const read = WebGL2RenderingContext.prototype.getParameter;
    WebGL2RenderingContext.prototype.getParameter = function (key: number) {
      const value = read.call(this, key);
      return typeof value === "string" ? value.replace(/swiftshader|llvmpipe|software/gi, "GPU") : value;
    };
  });
  const page = await context.newPage();
  const problems = new Set<string>();
  page.on("console", (m) => ["error", "warning"].includes(m.type()) && !/Reduced Motion enabled|GPU stall/.test(m.text()) && problems.add(`${m.type()}: ${m.text().slice(0, 300)}`));
  page.on("pageerror", (e) => problems.add(`pageerror: ${e.message.slice(0, 300)}`));
  const log = (line: string) => console.log(`${name}: ${line}`);
  try {
    await page.goto(url, { waitUntil: "load", timeout: 60000 });
    await work(page, log);
    log(`overflowX=${await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)} console=${problems.size ? [...problems].join(" | ") : "clean"}`);
  } catch (error) {
    log(`FAILED ${String(error).slice(0, 400)}`);
  }
  await context.close();
}

const walk = (name: string, settle: number) => async (page: Page) => {
  await page.waitForTimeout(4500);
  const total = await page.evaluate(() => document.documentElement.scrollHeight);
  const step = page.viewportSize()!.height;
  for (let y = 0, i = 0; y < total && i < 40; y += step, i++) {
    await page.evaluate((top) => scrollTo({ top, behavior: "instant" }), y);
    await page.waitForTimeout(i ? settle : 200);
    await page.screenshot({ path: `${out}/${name}-${String(i).padStart(2, "0")}.png` });
  }
};

const controls = async (page: Page, log: (line: string) => void) => {
  const shot = (label: string) => page.screenshot({ path: `${out}/use-${label}.png` });
  await page.waitForTimeout(7000);
  await shot("preview");
  const small = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("a, button")].filter((n) => n.offsetParent && n.getBoundingClientRect().height < 24).map((n) => `${n.textContent?.trim().slice(0, 24)}:${Math.round(n.getBoundingClientRect().height)}`));
  log(`controls under 24px: ${small.join(", ") || "none"}`);
  const broken = await page.evaluate(() => [...document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')].filter((a) => a.hash && !document.querySelector(a.hash)).map((a) => a.hash));
  log(`dead anchors: ${broken.join(", ") || "none"}`);
  log(`headings: ${await page.evaluate(() => [...document.querySelectorAll("h1,h2")].map((h) => `${h.tagName} ${h.textContent?.trim().slice(0, 40)}`).join(" / "))}`);
  const stops: string[] = [];
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press("Tab");
    stops.push(await page.evaluate(() => {
      const node = document.activeElement as HTMLElement;
      const style = getComputedStyle(node);
      return `${(node.getAttribute("aria-label") ?? node.textContent ?? "").trim().slice(0, 20)}${style.boxShadow !== "none" || style.outlineStyle !== "none" ? "" : " (NO RING)"}`;
    }));
  }
  log(`tab: ${stops.join(" > ")}`);
  if (site === "orbiq") {
    await page.locator("#ask").scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: "When does the spring release ship?" }).click();
    await page.waitForTimeout(6000);
    await shot("ask");
    log(`answer: ${await page.getByText("Tuesday, March 9.", { exact: true }).count()}`);
    await page.locator("#ask textarea").fill("What is the wifi password?");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(5000);
    await shot("ask-empty");
    await page.getByRole("button", { name: /^Approve:/ }).click();
    await page.waitForTimeout(6000);
    await shot("approve");
    await page.getByRole("button", { name: "Ask again" }).waitFor({ timeout: 20000 });
    log("run finished");
    await page.locator("#connect").getByRole("button", { name: /nimbra/i }).click();
    await page.locator("#connect").getByRole("button", { name: /^Connect/ }).first().click();
    await page.waitForTimeout(4000);
    await shot("connect");
  }
  if (site === "halvane") {
    await page.locator("#shop").getByRole("button", { name: /increase.*Sundial/i }).click();
    await page.getByRole("button", { name: "Print my order" }).click();
    await page.waitForTimeout(6000);
    await page.getByRole("button", { name: "Print my order" }).scrollIntoViewIfNeeded();
    await shot("shop");
    await page.getByRole("button", { name: /View poster: Two colors/ }).click();
    await page.waitForTimeout(2500);
    await shot("poster");
    await page.keyboard.press("Escape");
  }
  if (site === "fernwick") {
    await page.locator("#deck").scrollIntoViewIfNeeded();
    await page.waitForTimeout(3000);
    await page.locator("#deck").getByRole("button", { name: /Weighing sheet/ }).first().click();
    await page.waitForTimeout(2000);
    await shot("deck");
    await page.getByRole("button", { name: "Do you need a road to the site?" }).first().click();
    await page.waitForTimeout(900);
    await shot("faq");
  }
};

const edges = async (page: Page, log: (line: string) => void) => {
  for (const width of [360, 640, 768, 1024, 1280, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(700);
    log(`${width} overflow ${await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)}`);
    if (width === 768 || width === 1024) await page.screenshot({ path: `${out}/edge-${width}.png` });
  }
};

// One at a time, on its own runner per view, so slow software WebGL can't starve a page.
const views: Record<string, () => Promise<void>> = {
  light: () => open("light", 1440, 900, "light", false, walk("light", 2200)),
  use: () => open("use", 1440, 900, "light", false, controls),
  phone: () => open("phone", 390, 844, "light", false, walk("phone", 1200)),
  dark: () => open("dark", 1440, 900, "dark", false, walk("dark", 1500)),
  reduced: () => open("reduced", 1440, 900, "light", true, walk("reduced", 500)),
  edges: () => open("edges", 1440, 900, "light", false, edges),
};
await views[process.argv[3]]();
if (process.argv[3] === "edges") {
  for (const theme of ["light", "dark"] as const) {
    const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, colorScheme: theme });
    await page.goto("http://localhost:3000/templates", { waitUntil: "networkidle" });
    await page.evaluate(() => document.querySelectorAll("img").forEach((image) => (image.loading = "eager")));
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${out}/index-${theme}.png`, fullPage: true });
    console.log(`index ${theme}: ${await page.evaluate(() => [...document.images].filter((i) => !i.naturalWidth).length)} broken images`);
  }
}
await browser.close();
