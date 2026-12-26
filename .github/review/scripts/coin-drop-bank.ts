import type { Page } from "playwright";
import { focused, reach, status, tour, type Log, type Shot } from "../keys.ts";

export default async (page: Page, shot: Shot, log: Log) => {
  await tour(page, log);
  await reach(page, 'button[aria-label="Deposit $25"]');
  await page.keyboard.press("Enter");
  await page.waitForTimeout(350);
  await shot("flight");
  await page.waitForTimeout(1500);
  log(`after Enter: ${await status(page)} | ${await focused(page)}`);
  await page.locator('button[aria-label^="Withdraw"]').focus();
  await page.keyboard.press("Space");
  await page.waitForTimeout(300);
  await shot("withdraw");
  await page.waitForTimeout(1500);
  log(`after Space: ${await status(page)}`);
  const button = await page.locator('button[aria-label="Deposit $50"]').boundingBox();
  const bank = await page.locator("main section").first().boundingBox();
  if (button && bank) {
    await page.mouse.move(button.x + 30, button.y + 20);
    await page.mouse.down();
    await page.mouse.move(bank.x + bank.width / 2, bank.y + bank.height * 0.55, { steps: 12 });
    await shot("drag");
    await page.mouse.up();
    await page.waitForTimeout(2000);
    log(`after drag: ${await status(page)}`);
  }
};
