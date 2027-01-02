import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  const stages = page.locator("main li button");
  log(`stages: ${(await stages.allInnerTexts()).join(" | ").replace(/\s+/g, " ")}`);
  await stages.first().click();
  await page.waitForTimeout(2500);
  await shot("sea");
  await stages.nth(2).click();
  await page.waitForTimeout(900);
  await shot("carried");
  await page.waitForTimeout(3000);
  await shot("stacked");
  await page.locator("main input").first().fill("304");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(1500);
  await shot("found");
  await page.locator("main input").first().fill("9999");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(500);
  log(`miss: ${(await page.locator('main [role="status"], main [role="alert"], main [aria-live]').allInnerTexts()).join(" | ").slice(0, 200)}`);
};
