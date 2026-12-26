import type { Page } from "playwright";
import { focused, tour, type Log, type Shot } from "../keys.ts";

export default async (page: Page, shot: Shot, log: Log) => {
  await shot("building");
  await tour(page, log, 40);
  await page.locator('button[aria-label^="Open the Brand colors"]').focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(900);
  await shot("large");
  log(`open: ${await focused(page)}`);
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(400);
  log(`ArrowRight: ${await page.locator('[role="dialog"] h2').textContent()}`);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(700);
  log(`closed: ${await focused(page)}`);
};
