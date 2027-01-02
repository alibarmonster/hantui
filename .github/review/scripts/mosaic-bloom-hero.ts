import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  await page.reload({ waitUntil: "load" });
  await page.waitForTimeout(1300);
  await shot("growing");
  await page.waitForTimeout(3500);
  const themes = page.locator("main li button, main [role=radio], main button[aria-pressed]");
  log(`themes: ${await themes.count()}`);
  await themes.nth(2).hover();
  await page.waitForTimeout(700);
  await shot("theme");
  await page.getByRole("button", { name: /ask something/i }).first().click();
  await page.waitForTimeout(600);
  await shot("asked");
};
