import type { Page } from "playwright";
import { focused, reach, status, tour, type Log, type Shot } from "../keys.ts";

export default async (page: Page, shot: Shot, log: Log) => {
  await tour(page, log);
  await reach(page, '[aria-roledescription="carousel"]');
  await page.waitForTimeout(1500);
  for (const key of ["ArrowDown", "ArrowDown", "ArrowUp"]) {
    await page.keyboard.press(key);
    await page.waitForTimeout(700);
    log(`${key}: ${await status(page)} | ${await focused(page)}`);
  }
  await shot("keys");
};
