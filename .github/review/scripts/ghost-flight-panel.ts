import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>) => {
  for (let i = 0; i < 6; i++) {
    await page.waitForTimeout(1700);
    await shot(`t${i}`);
  }
};
