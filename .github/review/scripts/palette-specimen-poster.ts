import type { Page } from "playwright";
import { focused, reach, status, tour, type Log, type Shot } from "../keys.ts";

export default async (page: Page, shot: Shot, log: Log) => {
  await tour(page, log, 8);
  await reach(page, 'button[aria-label^="Copy primary"]');
  await page.keyboard.press("Enter");
  await page.waitForTimeout(400);
  log(`copy: ${await status(page)} | ${await focused(page)}`);
  await shot("copied");

  // Twelve shader posters: scroll through them twice and look for lost or missing WebGL contexts.
  await page.addInitScript(() => {
    (window as unknown as { lost: number }).lost = 0;
    addEventListener("webglcontextlost", () => (window as unknown as { lost: number }).lost++, true);
  });
  await page.goto("http://localhost:3000/preview/palette-specimen-poster?theme=light&variant=TwelvePosters", { waitUntil: "load" });
  await page.waitForTimeout(4000);
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (const [i, at] of [0, 0.33, 0.66, 1, 0.5, 0].entries()) {
    await page.evaluate((y) => window.scrollTo(0, y), at * height);
    await page.waitForTimeout(2500);
    const seen = await page.evaluate(() => {
      const all = [...document.querySelectorAll("canvas")];
      const shown = all.filter((c) => { const b = c.getBoundingClientRect(); return b.bottom > 0 && b.top < innerHeight; });
      return `canvases ${all.length}, on screen ${shown.length}, lost ${(window as unknown as { lost: number }).lost}`;
    });
    log(`twelve posters at ${at}: ${seen}`);
    await shot(`twelve-${i}`);
  }
};
