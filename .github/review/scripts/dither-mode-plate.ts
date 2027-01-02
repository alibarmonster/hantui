import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  for (let i = 0; i < 4; i++) {
    await page.waitForTimeout(1500);
    await shot(`t${i}`);
  }
  const buttons = page.locator("main button");
  log(`buttons: ${(await buttons.evaluateAll((all) => all.map((el) => el.getAttribute("aria-label") ?? el.textContent))).slice(0, 8).join(" | ")}`);
  await page.locator("main [data-plate-ui] button").last().hover({ force: true });
  await page.waitForTimeout(700);
  await shot("swatch-hover");
};
