import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  await shot("t0");
  await page.waitForTimeout(2500);
  await shot("t1");
  await page.waitForTimeout(6500);
  await shot("held");
  log(`del ${await page.locator("main del").count()} ins ${await page.locator("main ins").count()}`);
  await page.locator("main ins").first().hover();
  await page.waitForTimeout(400);
  await shot("change-menu");
  const accept = page.getByRole("button", { name: /accept/i }).first();
  if (await accept.count()) await accept.click({ timeout: 4000 }).catch(() => log("accept not clickable"));
  await page.waitForTimeout(700);
  await page.getByRole("button", { name: /sign/i }).last().click({ timeout: 4000 }).catch(() => log("sign not clickable"));
  await page.waitForTimeout(1600);
  await shot("signed");
};
