import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  await page.mouse.move(700, 300);
  await page.mouse.move(820, 330, { steps: 8 });
  await page.waitForTimeout(500);
  await shot("pointer-lens");
  const spots = page.locator("main ul button, main ol button, main li button");
  log(`hotspots: ${await spots.count()}`);
  if (await spots.count()) {
    await spots.first().focus();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(700);
    await shot("open-card");
    await page.keyboard.press("Escape");
  }
  const input = page.locator("main input").first();
  await input.fill("example.com");
  await input.press("Enter");
  await page.waitForTimeout(700);
  await shot("submitted");
};
