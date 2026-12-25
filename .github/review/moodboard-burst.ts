import type { Page } from "playwright";

export default async function run(
  page: Page,
  shot: (label: string) => Promise<unknown>,
  log: (line: string) => void,
) {
  await page.waitForTimeout(1600);
  await shot("settled");

  const board = page.locator('[aria-roledescription="moodboard"]').first();
  const cards = board.locator("ul li button");
  const count = await cards.count();
  log(`initial card count: ${count}`);

  // Hover second card to check scale, caption and line highlighting.
  const target = cards.nth(1);
  const box = await target.boundingBox();
  if (!box) return log("missing card bounding box");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(350);
  await shot("hover");

  // Drag card outward and confirm it stays moved without opening lightbox.
  const sx = box.x + box.width / 2;
  const sy = box.y + box.height / 2;
  await page.mouse.down();
  await page.mouse.move(sx + 80, sy - 45, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(250);
  const dialogAfterDrag = await board.locator('[role="dialog"]').count();
  log(`dialog opened after drag (expect 0): ${dialogAfterDrag}`);
  await shot("drag");

  // Hop between cards: the caption must follow the newest one once the old one has faded.
  for (const index of [3, 4]) {
    const next = await cards.nth(index).boundingBox();
    if (next) await page.mouse.move(next.x + next.width / 2, next.y + next.height / 2);
    await page.waitForTimeout(400);
  }
  await shot("caption-hop");

  // Rapid mood switches should always land cleanly on the last selection ("Paper Noon").
  const radios = board.getByRole("radio");
  const radioCount = await radios.count();
  log(`filter radios: ${radioCount}`);
  await radios.nth(1).click();
  await page.waitForTimeout(90);
  await radios.nth(2).click();
  await page.waitForTimeout(1300);
  const titleAfterSwitch = await board.locator("h2").textContent();
  log(`title after rapid switch: ${titleAfterSwitch?.trim() ?? "none"}`);
  await shot("switched");

  // Click card to open expanded view, verify focus moved into close button, then Escape back.
  const firstCard = board.locator("ul li button").first();
  const openLabel = await firstCard.getAttribute("aria-label");
  // Floating cards never hold still, so skip the wait for a stable position.
  await firstCard.click({ force: true });
  await page.waitForTimeout(450);
  const focusedInDialog = await page.evaluate(() => document.activeElement?.getAttribute("aria-label"));
  log(`focused inside dialog: ${focusedInDialog ?? "none"}`);
  await shot("lightbox");

  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  const focusedAfterClose = await page.evaluate(() => document.activeElement?.getAttribute("aria-label"));
  log(`focus restored matches opener: ${focusedAfterClose === openLabel}`);

  // Tab advances clockwise to next card with visible focus ring.
  await page.keyboard.press("Tab");
  await page.waitForTimeout(200);
  await shot("keyboard-tab");

  // Check keyboard arrow switching on mood filter radiogroup.
  await radios.nth(2).focus();
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(1100);
  const wrappedTitle = await board.locator("h2").textContent();
  log(`title after ArrowRight wrap: ${wrappedTitle?.trim() ?? "none"}`);
}
