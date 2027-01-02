import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  const day = (n: number) => page.locator('main [role="gridcell"] button, main button[role="gridcell"]').filter({ hasText: new RegExp(`^${n}$`) }).first();
  const at = async (n: number) => {
    const box = await day(n).boundingBox();
    return box ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : { x: 0, y: 0 };
  };
  const count = async () => log(`selected: ${await page.locator('main [aria-selected="true"]').count()}`);
  await count();
  await day(11).click();
  await page.waitForTimeout(90);
  await shot("joining");
  const a = await at(23);
  const b = await at(25);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 10 });
  await page.mouse.move(b.x + 900, b.y + 60, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(700);
  await shot("painted");
  await count();
  for (const n of [10, 17, 10, 17, 10, 11, 11, 10]) await day(n).click({ delay: 5 });
  await page.waitForTimeout(900);
  await shot("after-fast-clicks");
  await count();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Space");
  await page.waitForTimeout(600);
  await count();
  await shot("keyboard");
};
