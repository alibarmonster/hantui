import type { Page } from "playwright";
import { focused, status, tour, type Log, type Shot } from "../keys.ts";

const mix = (page: Page) =>
  page.evaluate(() => {
    const checked = [...document.querySelectorAll('main [role="radio"][aria-checked="true"]')].map((n) => n.textContent?.trim());
    return `${checked.join("+")} | blocks ${document.querySelectorAll("main [data-current]").length}`;
  });

export default async (page: Page, shot: Shot, log: Log) => {
  await tour(page, log, 12);
  await page.locator('[role="radio"][aria-checked="true"]').first().focus();
  // Radix chooses on focus only while the arrow key is still down, as under a real finger.
  await page.keyboard.press("ArrowRight", { delay: 80 });
  await page.waitForTimeout(200);
  await shot("mid-swap");
  log(`arrow right: ${await focused(page)} | ${await mix(page)}`);
  await page.waitForTimeout(700);
  await page.getByRole("button", { name: "Next Memory" }).focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(800);
  log(`next memory: ${await focused(page)} | ${await mix(page)}`);
  const shuffle = page.getByRole("button", { name: "Shuffle" });
  for (let i = 0; i < 6; i++) {
    await shuffle.click();
    await page.waitForTimeout(90);
  }
  await page.waitForTimeout(1200);
  log(`six fast shuffles: ${await mix(page)} | ${await status(page)}`);
  await shot("shuffled");
  const row = page.locator("main .cursor-grab").first();
  await row.scrollIntoViewIfNeeded();
  const box = await row.boundingBox();
  if (box) {
    const x = box.x + box.width / 2;
    const y = box.y + box.height * 0.7;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 20, y, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(400);
    log(`short drag: ${await mix(page)}`);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 90, y, { steps: 8 });
    await shot("dragging");
    await page.mouse.up();
    await page.waitForTimeout(900);
    log(`long drag: ${await mix(page)}`);
  }
};
