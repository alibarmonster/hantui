import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  const chips = page.locator("main button");
  log(`buttons: ${(await chips.allInnerTexts()).map((t) => t.replace(/\s+/g, " ")).join(" | ")}`);
  await chips.first().hover();
  await page.waitForTimeout(700);
  await shot("hover");
  await chips.first().click();
  await page.waitForTimeout(600);
  await shot("menu");
  const option = page.getByRole("menuitemradio").or(page.getByRole("option")).nth(1);
  if (await option.count()) await option.click({ timeout: 4000 });
  await page.waitForTimeout(900);
  await shot("changed");
  await page.evaluate(() => document.querySelector("main")?.setAttribute("data-theme", "dark"));
  await page.waitForTimeout(400);
  await shot("dark-stage");
};
