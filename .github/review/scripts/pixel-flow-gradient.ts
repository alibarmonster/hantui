import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>) => {
  for (let i = 0; i < 4; i++) {
    await page.waitForTimeout(900);
    await shot(`t${i}`);
  }
};
