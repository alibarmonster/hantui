import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  await page.evaluate(() => {
    const spacer = document.createElement("div");
    spacer.style.cssText = "height:1400px;width:1px;flex:none";
    const main = document.querySelector("main");
    main?.before(spacer);
  });
  for (const left of [260, 130, 0]) {
    await page.evaluate((rest) => window.scrollTo(0, document.documentElement.scrollHeight - innerHeight - rest), left);
    await page.waitForTimeout(700);
    await shot(`left-${left}`);
  }
  log(`scrollY at the end: ${await page.evaluate(() => Math.round(scrollY))}`);
};
