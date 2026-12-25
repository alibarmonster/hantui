import type { Page } from "playwright";

export default async function run(page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) {
  await page.waitForTimeout(3500);
  const badge = page.getByRole("button", { name: /^Flip badge/ }).first();
  const box = await badge.boundingBox();
  if (!box) return log("no badge");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 190, y - 40, { steps: 12 });
  await page.waitForTimeout(300);
  await shot("drag");
  await page.mouse.up();
  await page.waitForTimeout(4000);
  await badge.focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(1500);
  await shot("flipped");
  const frames = await page.evaluate(async () => {
    await new Promise((resolve) => setTimeout(resolve, 5000));
    let count = 0;
    const raf = window.requestAnimationFrame;
    window.requestAnimationFrame = (cb) => (count++, raf.call(window, cb));
    await new Promise((resolve) => setTimeout(resolve, 1000));
    window.requestAnimationFrame = raf;
    return count;
  });
  log(`rAF calls in one second at rest: ${frames}`);
}
