import type { Page } from "playwright";
import { focused, reach, status, tour, type Log, type Shot } from "../keys.ts";

export default async (page: Page, shot: Shot, log: Log) => {
  await tour(page, log, 8);
  await reach(page, 'button[aria-label^="Copy primary"]');
  await page.keyboard.press("Enter");
  await page.waitForTimeout(400);
  log(`copy: ${await status(page)} | ${await focused(page)}`);
  await shot("copied");
};
