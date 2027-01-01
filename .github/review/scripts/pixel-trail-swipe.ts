import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  const tracks = page.locator("main [data-state]");
  const count = await tracks.count();
  log(`tracks: ${count}`);
  const drag = async (i: number, to: number, release = true) => {
    const box = await tracks.nth(i).boundingBox();
    if (!box) return;
    await page.mouse.move(box.x + 30, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 30 + (box.width - 60) * to, box.y + box.height / 2 + 4, { steps: 18 });
    if (release) await page.mouse.up();
  };
  await drag(0, 0.55, false);
  await shot("dragging");
  await page.mouse.up();
  await page.waitForTimeout(700);
  log(`after early release: ${await tracks.nth(0).getAttribute("data-state")}`);
  for (let i = 0; i < count; i++) await drag(i, 1.3);
  await page.waitForTimeout(350);
  await shot("stamping");
  await page.waitForTimeout(1500);
  await shot("done");
  log(`after full swipe: ${(await tracks.evaluateAll((all) => all.map((el) => el.getAttribute("data-state")))).join(", ")}`);
};
