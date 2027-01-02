import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  const dialog = page.getByRole("dialog");
  await page.locator("main button").last().click();
  await page.waitForTimeout(1100);
  await shot("choose");
  log(`focus: ${await page.evaluate(() => document.activeElement?.textContent?.slice(0, 60))}`);
  await dialog.getByRole("button").filter({ hasText: "money" }).first().click();
  await page.waitForTimeout(1000);
  await shot("explain");
  await dialog.getByRole("button", { name: /^connect$/i }).click();
  await page.waitForTimeout(600);
  await shot("connecting");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  await shot("asks");
  await page.waitForTimeout(2400);
  await shot("done");
  await dialog.getByRole("button", { name: /done/i }).click({ timeout: 4000 }).catch(() => log("no done button"));
  await page.waitForTimeout(1200);
  await shot("page");
  log(`dialogs left: ${await dialog.count()}`);
};
