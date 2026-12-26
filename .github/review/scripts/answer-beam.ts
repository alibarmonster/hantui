import type { Page } from "playwright";
import { focused, status, tour, type Log, type Shot } from "../keys.ts";

export default async (page: Page, shot: Shot, log: Log) => {
  await page.waitForTimeout(5000);
  log(`found: ${await status(page)}`);
  await tour(page, log);
  await page.locator('main a[href="#pets-on-board"]').focus();
  await page.waitForTimeout(400);
  await shot("snippet");
  await page.keyboard.press("Escape");
  log(`escape keeps focus: ${await focused(page)}`);
  await page.getByLabel("Question for Tessaly help").fill("Where is the lounge?");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(5000);
  log(`empty: ${await status(page)}`);
  await shot("empty");
};
