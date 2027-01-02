import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  const box = await page.locator("main canvas").first().boundingBox();
  if (!box) return log("no canvas");
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.6);
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5, { steps: 10 });
  await page.waitForTimeout(350);
  await shot("lit");
  await page.mouse.move(box.x + box.width + 14, box.y + box.height * 0.5, { steps: 8 });
  await page.waitForTimeout(250);
  await shot("gap");
  await page.mouse.move(2, 2);
  await page.waitForTimeout(1500);
  await shot("rest");
};
