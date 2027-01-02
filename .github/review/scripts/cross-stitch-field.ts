import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>) => {
  await page.reload({ waitUntil: "load" });
  await page.waitForTimeout(700);
  await shot("sewing");
  await page.waitForTimeout(2000);
  await page.mouse.move(300, 760);
  await page.mouse.move(700, 800, { steps: 12 });
  await shot("pointer");
};
