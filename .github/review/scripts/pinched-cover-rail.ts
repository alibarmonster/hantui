import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  const next = page.getByRole("button", { name: /next/i }).first();
  await next.click();
  await page.waitForTimeout(160);
  await shot("moving");
  await page.waitForTimeout(1400);
  await shot("landed");
  for (let i = 0; i < 5; i++) await next.click({ delay: 5 });
  await page.waitForTimeout(2200);
  await shot("after-fast-clicks");
  const box = await page.locator("main canvas").first().boundingBox();
  if (box) {
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(900);
    await shot("open");
    log(`dialogs: ${await page.getByRole("dialog").count()}`);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(600);
    log(`after escape: ${await page.getByRole("dialog").count()}`);
  }
};
