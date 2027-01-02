import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  const slider = page.locator('main input[type="range"]').first();
  if (await slider.count()) {
    await slider.fill("100");
    await page.waitForTimeout(1400);
    await shot("full");
    await slider.fill("20");
    await page.waitForTimeout(900);
    await shot("back");
  }
  log(`bars: ${(await page.locator('main [role="progressbar"]').evaluateAll((all) => all.map((el) => el.getAttribute("aria-valuenow")))).join(", ")}`);
};
