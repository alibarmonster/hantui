import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  await page.waitForTimeout(1500);
  await shot("mid");
  await page.waitForTimeout(6000);
  await shot("later");
  await page.waitForTimeout(6000);
  await shot("end");
  log(`status: ${(await page.locator('main [role="status"]').allInnerTexts()).join(" | ").replace(/\s+/g, " ").slice(0, 400)}`);
};
