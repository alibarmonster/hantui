import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  await page.goto(page.url().replace("variant=Default", "variant=Picker"), { waitUntil: "load" });
  await page.waitForTimeout(2500);
  await shot("picker");
  const buttons = page.locator("main button, main [role=radio]");
  const count = await buttons.count();
  log(`controls: ${count}`);
  await buttons.nth(3).click();
  await page.waitForTimeout(250);
  await shot("travel");
  for (let i = 0; i < count; i++) await buttons.nth(i).click({ delay: 10 });
  await page.waitForTimeout(1200);
  await shot("after-fast-clicks");
};
