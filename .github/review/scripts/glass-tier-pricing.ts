import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  const box = await page.locator('[data-tier="agency"]').boundingBox();
  if (box) await page.mouse.move(box.x + box.width * 0.7, box.y + 120, { steps: 8 });
  await page.waitForTimeout(900);
  await shot("hover");
  await page.mouse.move(5, 5);
  await page.locator('[data-tier="solo"] button').focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await page.waitForTimeout(900);
  await shot("focus");
  await page.getByRole("radio", { name: "Yearly" }).click();
  await page.waitForTimeout(1200);
  log(`yearly: ${(await page.locator('[data-tier="studio"] h3 ~ p').last().innerText()).replace(/\s+/g, " ")}`);
  await page.evaluate(() => document.querySelector("main")?.setAttribute("data-theme", "dark"));
  await page.locator('[data-tier="agency"]').hover();
  await page.waitForTimeout(900);
  await shot("hover-dark");
  await page.evaluate(() => {
    document.documentElement.setAttribute("data-theme", "dark");
    document.querySelector("main")?.setAttribute("data-theme", "light");
  });
  await page.waitForTimeout(400);
  await shot("light-on-dark");
};
