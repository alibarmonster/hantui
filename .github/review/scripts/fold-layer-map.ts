import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  const markers = page.locator("main li button, main button[aria-expanded]");
  log(`markers: ${(await markers.evaluateAll((all) => all.map((el) => el.getAttribute("aria-label") ?? el.textContent))).join(" | ")}`);
  await markers.nth(1).hover({ force: true });
  await page.waitForTimeout(700);
  await shot("note");
  await markers.nth(2).click({ force: true });
  await page.waitForTimeout(1600);
  await shot("chosen");
};
