import type { Page } from "playwright";

/** Places the clouds at either end of their drift and photographs every scene that has them. */
export default async (page: Page, shot: (label: string) => Promise<unknown>) => {
  const url = new URL(page.url());
  url.searchParams.set("variant", "SceneSwitcher");
  for (const width of [1200, 390]) {
    await page.setViewportSize({ width, height: width < 600 ? 1100 : 900 });
    await page.goto(url.href, { waitUntil: "load" });
    await page.waitForTimeout(2500);
    await page.addStyleTag({ content: "[data-meadow-cloud]{transform:translate3d(-14%,-1.1%,0) scale(1.032,.98)!important}" });
    const scenes = page.getByRole("group", { name: "Landscape scene" }).getByRole("button");
    for (const i of [2, 4, 1, 0, 5]) {
      await scenes.nth(i).click();
      await page.waitForTimeout(1500);
      await shot(`left-${width}-${i}`);
    }
  }
};
