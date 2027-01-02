import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  const next = page.getByRole("button", { name: /next/i }).first();
  await next.click();
  await page.waitForTimeout(430);
  await shot("edge");
  await page.waitForTimeout(1200);
  await shot("second");
  for (let i = 0; i < 5; i++) await next.click({ delay: 5 });
  await page.waitForTimeout(1600);
  await shot("after-fast-clicks");
  const box = await page.locator("main canvas").first().boundingBox();
  if (box) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 160, box.y + box.height / 2 - 40, { steps: 8 });
    await shot("dragged");
    await page.mouse.up();
  }
  log(`label: ${await page.locator('main [role="img"], main [role="group"]').first().getAttribute("aria-label")}`);
};
