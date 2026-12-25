import type { Page } from "playwright";

export default async function run(page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) {
  await page.waitForTimeout(1500);
  const live = () => page.locator("article").nth(3).locator("p[aria-live]").first().textContent();
  const map = page.locator("article").nth(3).locator("[role=group]");
  await map.focus();
  await page.keyboard.press("ArrowRight");
  log(`arrow: ${await live()}`);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Shift+ArrowRight");
  log(`arrow after pin: ${await live()}`);
  await shot("keyboard");
  await page.keyboard.press("Escape");
  await map.hover({ position: { x: 90, y: 60 } });
  await page.waitForTimeout(200);
  await shot("hover");
  const frames = await page.evaluate(async () => {
    let count = 0;
    const raf = window.requestAnimationFrame;
    window.requestAnimationFrame = (cb) => (count++, raf.call(window, cb));
    await new Promise((resolve) => setTimeout(resolve, 1000));
    window.requestAnimationFrame = raf;
    return count;
  });
  log(`rAF calls in one second at rest: ${frames}`);
  await page.locator("button[aria-expanded]").first().click();
  await page.waitForTimeout(200);
  await page.locator("table").first().scrollIntoViewIfNeeded();
  await shot("table");
}
