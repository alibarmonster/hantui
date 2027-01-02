import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  const names = await page.locator("main button").evaluateAll((all) => all.map((el) => el.getAttribute("aria-label") ?? el.textContent));
  log(`buttons: ${names.join(" | ").slice(0, 400)}`);
  for (const state of [/^noting$/i, /^speaking$/i, /^idle$/i, /^leaving$/i, /^listening$/i]) {
    const button = page.getByRole("button", { name: state }).or(page.getByRole("radio", { name: state })).first();
    if (!(await button.count())) continue;
    await button.click();
    await page.waitForTimeout(3200);
    await shot(String(state).replace(/\W|i$/g, ""));
  }
};
