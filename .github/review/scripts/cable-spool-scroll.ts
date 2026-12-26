import type { Page } from "playwright";
import { focused, reach, type Log, type Shot } from "../keys.ts";

const state = (page: Page) =>
  page.evaluate(() => `current ${document.querySelector('[aria-current="step"]')?.textContent?.slice(0, 40)} | y ${Math.round(scrollY)} | plugged ${document.querySelector("[data-plugged]")?.getAttribute("data-plugged")}`);

export default async function check(page: Page, shot: Shot, log: Log) {
  log(`top: ${await state(page)}`);
  await reach(page, "main nav a");
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press("Enter");
    await page.waitForTimeout(1500);
    log(`stop ${i + 1}: ${await focused(page)} | ${await state(page)}`);
    if (i === 2) await shot("stop-3");
    await page.keyboard.press("Tab");
  }
  await page.mouse.move(600, 400);
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(1200);
  await page.mouse.wheel(0, 700);
  await page.waitForTimeout(180);
  await shot("swinging");
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(1500);
  log(`bottom: ${await state(page)}`);
  await shot("bottom");
  await page.setViewportSize({ width: 360, height: 760 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight * 0.45));
  await page.waitForTimeout(1200);
  await shot("phone-middle");
  await page.goto("http://localhost:3000/preview/cable-spool-scroll?theme=light&variant=ScrollingBox", { waitUntil: "load" });
  await page.waitForTimeout(2500);
  await page.setViewportSize({ width: 1200, height: 860 });
  await page.waitForTimeout(800);
  await page.getByRole("region").evaluate((box) => box.scrollTo(0, 420));
  await page.waitForTimeout(1200);
  log(`box: ${await state(page)}`);
  await shot("box");
}
