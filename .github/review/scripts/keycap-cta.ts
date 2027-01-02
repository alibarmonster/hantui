import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  await page.keyboard.down("s");
  await page.keyboard.down("e");
  await page.waitForTimeout(90);
  await shot("typing");
  await page.keyboard.up("s");
  await page.keyboard.up("e");
  await page.goto(page.url().replace("variant=Default", "variant=LampSpotlight"), { waitUntil: "load" });
  await page.waitForTimeout(1500);
  await page.mouse.move(700, 400);
  await page.mouse.move(980, 420, { steps: 8 });
  await page.waitForTimeout(700);
  await shot("lamp-swing");
  log("done");
};
