import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  const slider = page.locator('main input[type="range"], main [role="slider"]').first();
  for (const keys of [["End"], ["Home"], ["ArrowRight", "ArrowRight", "ArrowRight", "ArrowRight", "ArrowRight", "ArrowRight"]]) {
    await slider.focus();
    for (const key of keys) await page.keyboard.press(key);
    await page.waitForTimeout(1400);
    log(`${keys[0]}: ${await slider.getAttribute("aria-valuetext")} | ${(await page.locator('main [aria-live="polite"], main [role="status"]').allInnerTexts()).join(" / ")}`);
    await shot(`need-${keys[0].toLowerCase()}`);
  }
};
