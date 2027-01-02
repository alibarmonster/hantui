import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  const buttons = page.locator("main button");
  const names = await buttons.evaluateAll((all) => all.map((el) => (el.getAttribute("aria-label") ?? el.textContent ?? "").slice(0, 30)));
  log(`buttons: ${names.join(" | ")}`);
  await page.locator("main button[aria-expanded]").nth(1).hover();
  await page.waitForTimeout(900);
  await shot("layer-hover");
  await buttons.last().click({ force: true });
  await page.waitForTimeout(1500);
  await shot("last-button");
};
