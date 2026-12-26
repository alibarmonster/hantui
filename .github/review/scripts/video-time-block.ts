import type { Page } from "playwright";
import { focused, status, tour, type Log, type Shot } from "../keys.ts";

export default async (page: Page, shot: Shot, log: Log) => {
  const fence = () => page.locator('[data-fence="futureStroke"]').first().getAttribute("d");
  const before = await fence();
  await page.waitForTimeout(1500);
  log(`tracks move while playing: ${before !== (await fence())}`);
  await tour(page, log);
  const pause = page.getByRole("button", { name: /pause playback|play clip/i });
  await pause.focus();
  await page.keyboard.press("Enter");
  log(`Enter: ${await status(page)} | ${await focused(page)}`);
  const slider = page.getByLabel("Timeline scrubber");
  await slider.focus();
  for (const key of ["Home", "PageUp", "ArrowRight", "End"]) {
    await page.keyboard.press(key);
    log(`${key}: ${await slider.getAttribute("aria-valuetext")} | shown ${await page.getByText(/^\d:\d\d\.\d \/ /).innerText()}`);
  }
  await page.getByRole("button", { name: /^Boat 1, .*Jump/ }).focus();
  await page.waitForTimeout(400);
  await shot("slice");
  await page.keyboard.press("Enter");
  log(`jump: ${await status(page)}`);
  await page.getByRole("button", { name: "Hide Boat 2" }).click();
  log(`hide: ${await status(page)}`);
  await page.waitForTimeout(500);
  await shot("scrubbed");
  await page.getByLabel("Footage search prompt").focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(500);
  await shot("processing");
  await page.waitForTimeout(2500);
  log(`done: ${await status(page)}`);
};
