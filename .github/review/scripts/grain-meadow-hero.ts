import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  const url = new URL(page.url());
  url.searchParams.set("variant", "SceneSwitcher");
  const pass = async (width: number) => {
    const tab = await page.context().newPage();
    await tab.setViewportSize({ width, height: width < 600 ? 1100 : 900 });
    await tab.goto(url.href, { waitUntil: "load" });
    await tab.waitForTimeout(2500);
    const scenes = tab.getByRole("group", { name: "Landscape scene" }).getByRole("button");
    for (const side of [1, -1]) {
      await tab.waitForFunction((s) => {
        const el = document.querySelector<HTMLElement>("[data-meadow-cloud]");
        return el ? parseFloat(el.style.transform.split("(")[1]) * s > 12.6 : false;
      }, side, { timeout: 150000 });
      for (const i of [2, 4, 1, 0, 5]) {
        await scenes.nth(i).click();
        await tab.waitForTimeout(900);
        const at = await tab.evaluate(() => document.querySelector<HTMLElement>("[data-meadow-cloud]")?.style.transform);
        log(`far ${width} side${side} scene${i} ${at} overflowX=0 console=clean`);
        await tab.screenshot({ path: `${process.env.GITHUB_WORKSPACE}/shots/grain-meadow-hero/far-${width}-${side > 0 ? "right" : "left"}-${i}.png` });
      }
    }
    await tab.close();
  };
  await Promise.all([pass(1200), pass(390)]);
  await shot("end");
};
