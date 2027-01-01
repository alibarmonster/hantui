import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  const button = page.locator("main button").first();
  log(`buttons: ${(await page.locator("main button").allInnerTexts()).join(" | ")}`);
  await button.click();
  await page.waitForTimeout(450);
  await shot("approved-wave");
  await page.waitForTimeout(1500);
  await shot("approved");
  const block = page.locator("main svg g polygon, main svg g path").nth(60);
  await block.hover({ force: true }).catch(() => log("no block to hover"));
  await page.waitForTimeout(500);
  await shot("hover");
};
