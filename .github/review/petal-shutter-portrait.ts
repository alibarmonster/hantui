import type { Page } from "playwright";

export default async function run(page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) {
  await page.waitForTimeout(1800);
  await shot("peek");

  const shutter = page.getByRole("button", { name: /^Open the shutter/ }).first();
  await shutter.hover();
  await page.waitForTimeout(800);
  await shot("hover-open");

  await page.mouse.move(2, 2);
  await page.getByRole("button", { name: "Pause rotation" }).click();
  await page.mouse.move(2, 2);
  await page.getByRole("button", { name: "Next person" }).click();
  await page.waitForTimeout(200);
  await shot("closing");
  await page.waitForTimeout(1200);
  await page.mouse.move(2, 2);
  await shot("second-person");

  await shutter.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await page.waitForTimeout(700);
  await shot("focus-open");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(900);
  await shot("enter-peek");
  log(`after Enter: pressed=${await shutter.getAttribute("aria-pressed")} focused=${await shutter.evaluate((node) => node === document.activeElement)}`);

  const frames = await page.evaluate(async () => {
    let count = 0;
    const raf = window.requestAnimationFrame;
    window.requestAnimationFrame = (cb) => (count++, raf.call(window, cb));
    await new Promise((resolve) => setTimeout(resolve, 1000));
    window.requestAnimationFrame = raf;
    return count;
  });
  log(`rAF calls in one second at rest: ${frames}`);

  await page.setViewportSize({ width: 360, height: 800 });
  await page.waitForTimeout(600);
  await shot("360");
}
