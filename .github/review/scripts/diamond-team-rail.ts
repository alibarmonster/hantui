import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  const tabs = page.getByRole("tab");
  log(`tabs: ${await tabs.count()}`);
  await tabs.nth(3).click();
  await page.waitForTimeout(250);
  await shot("sliding");
  for (const i of [5, 0, 4, 1, 2]) await tabs.nth(i).click();
  await page.waitForTimeout(1200);
  await shot("settled");
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(900);
  log(`selected: ${(await page.locator('[role="tab"][aria-selected="true"]').allInnerTexts()).join("|").replace(/\s+/g, " ")}`);
  await shot("keyboard");
};
