import type { Page } from "playwright";

export default async function run(
  page: Page,
  shot: (label: string) => Promise<unknown>,
  log: (line: string) => void,
) {
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const scrollTop = () => page.evaluate(() => window.scrollY);
  const wheelTo = async (target: number) => {
    for (let i = 0; i < 20; i++) {
      const left = target - (await scrollTop());
      if (Math.abs(left) < 4) break;
      await page.mouse.wheel(0, Math.sign(left) * Math.min(300, Math.abs(left)));
      await page.waitForTimeout(60);
    }
    await page.waitForTimeout(250);
  };
  const writes = () =>
    page.evaluate(async () => {
      let count = 0;
      const observer = new MutationObserver((records) => (count += records.length));
      observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["style"] });
      await new Promise((resolve) => setTimeout(resolve, 1000));
      observer.disconnect();
      return count;
    });

  await page.mouse.move(600, 430);
  await page.waitForTimeout(1500);
  log(`style writes/s at rest: ${await writes()}`);
  log(`overflowX at 1200: ${await overflow()}`);

  // The scatter sheet pins: its box should stop moving with the scroll.
  const scatter = page.locator("#drawers + section");
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let step = 0, y = 0; y < height - 860 && step < 6; step++, y += 600) {
    await wheelTo(y);
    await shot(`scroll-${step}`);
    const box = await scatter.boundingBox();
    log(`at ${await scrollTop()} scatter top=${Math.round(box?.y ?? 0)} position=${await scatter.evaluate((node) => getComputedStyle(node).position)}`);
  }

  await page.locator("#ask").evaluate((node) => node.scrollIntoView());
  await page.mouse.move(5, 5);
  await page.waitForTimeout(500);
  await shot("ask-typing");
  await page.waitForTimeout(1600);
  await shot("ask-card");

  const line = page.getByRole("region", { name: "The year at a glance" });
  await line.evaluate((node) => node.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(700);
  await shot("year-running");
  await page.waitForTimeout(2600);
  await shot("year-done");

  // A link in the pinned hero, covered by everything after it.
  await wheelTo(700);
  await page.locator('#top + div a[href="#ask"]').first().focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await page.waitForTimeout(400);
  const spot = await page.evaluate(() => {
    const node = document.activeElement;
    if (!node) return "none";
    const box = node.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return `${node.textContent?.trim()} at y=${Math.round(box.top)} uncovered=${node.contains(hit)}`;
  });
  log(`focused in covered sheet: ${spot}`);
  await shot("focus-revealed");

  // A link back to a pinned sheet must still scroll there.
  await page.locator('a[href="#drawers"]').last().click();
  await page.waitForTimeout(600);
  log(`after the footer link to the pinned scatter: sheet top=${Math.round((await scatter.boundingBox())?.y ?? 0)} (expect about 0 or a little below)`);

  await page.setViewportSize({ width: 360, height: 780 });
  await page.waitForTimeout(500);
  log(`overflowX at 360: ${await overflow()}`);
  const narrow = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
  for (let i = 0; i < 5; i++) {
    await page.evaluate((y) => window.scrollTo(0, y), Math.round((narrow * i) / 4));
    await page.waitForTimeout(350);
    await shot(`narrow-${i}`);
  }
}
