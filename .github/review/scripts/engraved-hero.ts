import type { Page } from "playwright";
import { tour, type Log, type Shot } from "../keys.ts";

const url = (variant: string, theme = "light") => `http://localhost:3000/preview/engraved-hero?theme=${theme}&variant=${variant}`;

const state = (page: Page) =>
  page.evaluate(() => {
    const layers = [...document.querySelectorAll<HTMLElement>("[data-draw]")];
    const running = document.getAnimations().filter((a) => a.playState === "running").length;
    return `draw ${layers.map((l) => l.dataset.draw)} | paths ${document.querySelectorAll("[data-draw] path").length} | running ${running} | far ${document.querySelector<HTMLElement>('[data-depth="far"]')?.style.transform} near ${document.querySelector<HTMLElement>('[data-depth="near"]')?.style.transform} | overflow ${document.documentElement.scrollWidth - innerWidth}`;
  });

export default async function check(page: Page, shot: Shot, log: Log) {
  log(`settled: ${await state(page)}`);
  await tour(page, log, 10);
  await page.mouse.move(1150, 700);
  await page.waitForTimeout(900);
  log(`pointer: ${await state(page)}`);
  await page.getByRole("link", { name: "Start a survey" }).hover();
  await page.waitForTimeout(500);
  log(`hover: ${await state(page)}`);
  await shot("pulse");

  await page.goto(url("Default"), { waitUntil: "commit" });
  await page.waitForFunction(() => document.querySelector('[data-draw="running"]'), undefined, { timeout: 30000 }).catch(() => log("never saw the drawing run"));
  await page.waitForTimeout(350);
  await shot("drawing");
  await page.waitForFunction(() => document.querySelector('[data-draw="done"]'), undefined, { timeout: 30000 });
  log(`drawn: ${await state(page)}`);

  for (const [width, height] of [[640, 1000], [768, 900], [1024, 800], [1440, 900]] as const) {
    await page.setViewportSize({ width, height });
    for (const variant of ["Default", "Terrain", "Greenhouse", "Cranes", "LighthouseCheck"]) {
      await page.goto(url(variant), { waitUntil: "load" });
      await page.waitForFunction(() => document.querySelector('[data-draw="done"]'), undefined, { timeout: 30000 });
      await page.mouse.move(2, 2);
      await page.waitForTimeout(300);
      await shot(`${width}-${variant}`);
      log(`${width} ${variant}: ${await state(page)}`);
    }
  }

  await page.setViewportSize({ width: 360, height: 760 });
  await page.goto(url("Default"), { waitUntil: "load" });
  await page.waitForTimeout(1500);
  await page.locator("summary").click();
  await page.waitForTimeout(300);
  await shot("phone-menu");
  await page.keyboard.press("Escape");
  log(`menu open after Escape: ${await page.locator("details").evaluate((d) => (d as HTMLDetailsElement).open)}`);
}
