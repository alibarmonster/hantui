import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  const box = await page.locator("main canvas").first().boundingBox();
  if (!box) return log("no canvas");
  await page.mouse.move(box.x + box.width * 0.35, box.y + box.height * 0.4);
  await page.waitForTimeout(500);
  await shot("hover");
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.42, box.y + box.height * 0.65, { steps: 8 });
  await page.waitForTimeout(300);
  await shot("time");
  await page.mouse.up();
  await page.mouse.move(4, 4);
  await page.locator('main [tabindex="0"]').first().focus();
  for (const key of ["ArrowRight", "ArrowRight", "ArrowDown"]) await page.keyboard.press(key);
  await page.waitForTimeout(500);
  await shot("keyboard");
  log(`focus: ${await page.evaluate(() => `${document.activeElement?.getAttribute("role")} ${document.activeElement?.getAttribute("aria-label")?.slice(0, 120)}`)}`);
};
