import type { Page } from "playwright";
import { tour, type Log, type Shot } from "../keys.ts";

export default async (page: Page, shot: Shot, log: Log) => {
  await tour(page, log);
  await page.locator('main a[href="#archive"]').focus();
  await page.waitForTimeout(900);
  await shot("doors");
  await page.getByRole("button", { name: "night" }).click();
  await page.waitForTimeout(2200);
  await shot("night");
};
