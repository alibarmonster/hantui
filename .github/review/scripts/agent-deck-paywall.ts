import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  log(`buttons: ${(await page.locator("main button, main a").evaluateAll((all) => all.map((el) => el.getAttribute("aria-label") ?? el.textContent))).join(" | ").slice(0, 400)}`);
  await page.waitForTimeout(1000);
  await shot("turning");
  const start = page.getByRole("button", { name: /trial|try them/i }).last();
  await start.click();
  await page.waitForTimeout(300);
  await shot("starting");
  await page.waitForTimeout(3000);
  await shot("started");
};
