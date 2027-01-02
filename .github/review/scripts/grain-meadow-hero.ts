import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>) => {
  await page.mouse.move(900, 200);
  await page.waitForTimeout(1500);
  await shot("parallax");
  const url = new URL(page.url());
  url.searchParams.set("variant", "SceneSwitcher");
  await page.goto(url.href, { waitUntil: "load" });
  await page.waitForTimeout(2500);
  await page.getByRole("group", { name: "Landscape scene" }).getByRole("button").nth(2).click();
  await page.waitForTimeout(1500);
  await shot("scene");
  await page.getByRole("group", { name: "Time of day" }).getByRole("button").last().click();
  await page.waitForTimeout(1500);
  await shot("time");
};
