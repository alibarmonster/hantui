import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  const input = page.locator('main input:not([type="range"])').first();
  for (const value of ["0", "1", "987654321", "12.345", "abc", ""]) {
    await input.fill(value);
    await page.waitForTimeout(900);
    log(`"${value}": ${(await page.locator("main output").allInnerTexts()).join(" / ").replace(/\s+/g, " ").slice(0, 200)}`);
    if (value === "0" || value === "987654321") await shot(`amount-${value}`);
  }
};
