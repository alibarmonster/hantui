import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  const covers = page.locator("main [data-cover]");
  const count = await covers.count();
  log(`cards: ${count}`);
  await covers.nth(4).hover();
  await page.waitForTimeout(1100);
  await shot("open-middle");
  for (let round = 0; round < 2; round++) {
    for (let i = 0; i < count; i++) {
      const box = await covers.nth(i).boundingBox();
      if (box) await page.mouse.move(box.x + box.width / 2, box.y + 20);
      await page.waitForTimeout(25);
    }
  }
  await shot("sweeping");
  await page.waitForTimeout(1200);
  await shot("settled");
  log(`open cards: ${await page.locator('main [data-cover][aria-expanded="true"]').count()}`);
  await covers.nth(5).focus();
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(260);
  await shot("hop");
  await page.waitForTimeout(900);
  await shot("keyboard");
};
