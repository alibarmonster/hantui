import type { Page } from "playwright";
import { focused, reach, status, tour, type Log, type Shot } from "../keys.ts";

export default async function check(page: Page, shot: Shot, log: Log) {
  await page.waitForTimeout(1800);
  await tour(page, log, 8);
  await reach(page, "main ul button[aria-expanded]");
  await page.waitForTimeout(700);
  await shot("focused");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(1200);
  log(`inspect: ${await focused(page)} | ${await status(page)}`);
  await shot("inspect");
  await page.keyboard.press("Tab");
  log(`next stop: ${await focused(page)}`);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(900);
  log(`escape: ${await focused(page)} | ${await status(page)}`);

  await shot("closed");

  // The drawing is clickable too.
  await page.mouse.move(5, 5);
  const layer = page.locator("main svg > g").nth(2);
  await layer.hover();
  await page.waitForTimeout(700);
  await shot("hover");
  await layer.click();
  await page.waitForTimeout(1200);
  log(`clicked drawing: ${await status(page)}`);
  await shot("inspect-first");

  await page.setViewportSize({ width: 360, height: 900 });
  await page.waitForTimeout(1200);
  await shot("phone-inspect");

  await page.setViewportSize({ width: 1200, height: 900 });
  await page.goto("http://localhost:3000/preview/exploded-layers?theme=light&variant=ManualScrub", { waitUntil: "load" });
  await page.waitForTimeout(1500);
  await reach(page, 'main input[type="range"]');
  await page.keyboard.press("Home");
  await page.waitForTimeout(1200);
  log(`slider home: ${await focused(page)} | ${await page.locator('main input[type="range"]').getAttribute("aria-valuetext")}`);
  await shot("assembled");
  for (let i = 0; i < 4; i++) await page.keyboard.press("PageUp");
  await page.waitForTimeout(900);
  await shot("halfway");
  await page.getByRole("button", { name: "Inspect control board" }).click();
  await page.waitForTimeout(1200);
  await shot("board");
}
