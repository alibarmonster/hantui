import type { Page } from "playwright";
import { focused, reach, tour, type Log, type Shot } from "../keys.ts";

export default async (page: Page, shot: Shot, log: Log) => {
  await tour(page, log);
  await reach(page, '[role="slider"]');
  for (const key of ["Home", "ArrowRight", "ArrowRight", "End", "Escape"]) {
    await page.keyboard.press(key);
    await page.waitForTimeout(500);
    log(`${key}: ${await page.locator('[role="slider"]').first().getAttribute("aria-valuetext")}`);
    if (key === "End") await shot("probe");
  }
  await page.getByRole("button", { name: "Show table" }).click();
  await page.waitForTimeout(200);
  log(`table rows: ${await page.locator("main tbody tr").count()} | ${await focused(page)}`);
};
