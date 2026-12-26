import type { Page } from "playwright";
import { focused, status, tour, type Log, type Shot } from "../keys.ts";

export default async (page: Page, shot: Shot, log: Log) => {
  await page.waitForTimeout(2500);
  await tour(page, log, 5);
  await shot("asking");
  await page.getByRole("button", { name: /^Approve/ }).focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(700);
  log(`approved: ${await status(page)} | ${await focused(page)}`);
  await shot("approved");
  await page.waitForTimeout(3500);
  log(`running: ${await status(page)} | ${await focused(page)}`);
  await page.keyboard.press("Space");
  await page.waitForTimeout(500);
  log(`paused: ${await status(page)} | ${await focused(page)}`);
  await shot("rearing");
  await page.keyboard.press("Space");
  await page.waitForTimeout(300);
  log(`resumed: ${await status(page)}`);
  const box = await page.locator("article svg").first().boundingBox();
  if (box) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(400);
    log(`held: ${await status(page)}`);
    await page.mouse.up();
    await page.waitForTimeout(300);
    log(`let go: ${await status(page)}`);
  }
  await page.getByRole("button", { name: "denied" }).click();
  await page.waitForTimeout(600);
  await shot("denied");
};
