import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  const input = page.locator("main input").first();
  await input.click();
  await page.keyboard.type("27a4", { delay: 60 });
  await page.waitForTimeout(500);
  await shot("typed");
  log(`after 27a4: ${await input.inputValue()}`);
  await page.keyboard.type("911", { delay: 30 });
  await page.waitForTimeout(350);
  await shot("checking");
  await page.waitForTimeout(1400);
  await shot("wrong");
  await page.waitForTimeout(2200);
  log(`after wrong: "${await input.inputValue()}" invalid=${await input.getAttribute("aria-invalid")}`);
  await input.fill("");
  await page.evaluate(() => {
    const el = document.querySelector<HTMLInputElement>("main input");
    const data = new DataTransfer();
    data.setData("text/plain", "274 916");
    el?.focus();
    el?.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await page.waitForTimeout(450);
  await shot("pasted");
  await page.waitForTimeout(3200);
  await shot("verified");
  log(`status: ${(await page.locator('main [role="status"], main [aria-live]').allInnerTexts()).join(" | ").slice(0, 200)}`);
};
