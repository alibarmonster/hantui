import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  const bar = page.getByRole("toolbar").first();
  const tools = bar.getByRole("button");
  log(`tools: ${(await tools.evaluateAll((all) => all.map((el) => el.getAttribute("aria-label") ?? el.textContent))).join(" | ")}`);
  await tools.nth(4).hover();
  await page.waitForTimeout(900);
  await shot("name");
  await tools.nth(0).click();
  await page.waitForTimeout(700);
  await shot("size");
  await tools.nth(1).click();
  await page.waitForTimeout(120);
  await shot("moving");
  await page.waitForTimeout(700);
  await shot("weight");
  for (const i of [2, 3, 1, 0, 2, 0]) await tools.nth(i).click({ delay: 5 });
  await page.waitForTimeout(800);
  log(`expanded: ${await bar.locator('[aria-expanded="true"]').count()}`);
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(500);
  await shot("keyboard");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(700);
  log(`after escape: ${await bar.locator('[aria-expanded="true"]').count()}, focus on ${await page.evaluate(() => document.activeElement?.getAttribute("aria-label"))}`);
};
