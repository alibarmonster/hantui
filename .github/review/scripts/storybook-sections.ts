import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  log(`height: ${height}`);
  for (let y = 0, i = 0; y < height; y += 800, i++) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(1300);
    await shot(`y${i}`);
  }
  await page.waitForTimeout(2500);
  await shot("plane");
};
