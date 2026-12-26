import type { Page } from "playwright";
import { focused, reach, tour, type Log, type Shot } from "../keys.ts";

const angle = (page: Page) => page.locator('main [role="slider"]').first().getAttribute("aria-valuetext");

export default async (page: Page, shot: Shot, log: Log) => {
  await tour(page, log);
  await reach(page, 'main [role="slider"]');
  log(`start: ${await angle(page)} | ${await focused(page)}`);
  for (const key of ["ArrowRight", "ArrowRight", "ArrowLeft", "PageUp", "End", "Home"]) {
    await page.keyboard.press(key);
    log(`${key}: ${await angle(page)}`);
  }
  await page.keyboard.press("PageUp");
  await page.waitForTimeout(600);
  await shot("turned");
  const box = await page.locator('main [role="slider"]').first().boundingBox();
  if (!box) return;
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  log(`after drag: ${await angle(page)}`);
};
