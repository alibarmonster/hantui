import type { Page } from "playwright";
import { reach, status, tour, type Log, type Shot } from "../keys.ts";

export default async (page: Page, shot: Shot, log: Log) => {
  await tour(page, log);
  await reach(page, 'main [role="group"][tabindex="0"]');
  for (const key of ["ArrowLeft", "Enter", "Shift+ArrowLeft", "Shift+ArrowLeft", "Shift+ArrowDown", "Enter"]) await page.keyboard.press(key);
  await page.waitForTimeout(200);
  await shot("marked");
  await page.keyboard.press("Space");
  await page.waitForTimeout(100);
  log(`after Space: ${await page.locator('main button[aria-label$="the signal"]').first().getAttribute("aria-label")} | ${await status(page)}`);
};
