import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  const buttons = page.locator("main button");
  log(`buttons: ${(await buttons.evaluateAll((all) => all.map((el) => `${el.getAttribute("aria-label") ?? el.textContent} ${el.getAttribute("aria-pressed") ?? ""}`))).join(" | ")}`);
  await buttons.first().hover();
  await page.waitForTimeout(700);
  await shot("hover");
  await buttons.first().click();
  await page.waitForTimeout(900);
  await shot("paused");
  log(`after: ${await buttons.first().getAttribute("aria-pressed")}`);
};
