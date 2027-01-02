import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  const source = page.locator("main li button, main li a").first();
  if (await source.count()) {
    await source.hover();
    await page.waitForTimeout(500);
    await shot("source-hover");
  }
  await page.locator("main button").filter({ hasText: "?" }).first().click();
  await page.waitForTimeout(700);
  await shot("follow-up");
  await page.waitForTimeout(1500);
  await shot("reading");
  await page.waitForTimeout(3500);
  await shot("answered");
  log(`busy: ${await page.locator('main [aria-busy="true"]').count()}`);
};
