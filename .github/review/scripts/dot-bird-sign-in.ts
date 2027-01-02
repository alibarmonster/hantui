import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  const form = page.locator("main form").first();
  await form.locator('button[type="submit"]').click();
  await page.waitForTimeout(900);
  await shot("empty-submit");
  log(`focused: ${await page.evaluate(() => `${document.activeElement?.tagName} ${document.activeElement?.getAttribute("autocomplete")} invalid=${document.activeElement?.getAttribute("aria-invalid")}`)}`);
  await form.locator('input[type="email"], input[autocomplete="username"], input[autocomplete="email"]').first().fill("mara@example.com");
  await form.locator('input[type="password"]').first().fill("windy-day");
  await page.waitForTimeout(900);
  await shot("password");
  await form.locator('button[type="submit"]').click();
  await page.waitForTimeout(700);
  await shot("pending");
  await page.waitForTimeout(1800);
  await shot("after");
};
