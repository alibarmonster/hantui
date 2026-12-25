import type { Page } from "playwright";

export default async function (
  page: Page,
  shot: (label: string) => Promise<unknown>,
  log: (line: string) => void,
) {
  const pickTone = (name: string) =>
    page.getByRole("group", { name: "Ink tone" }).getByRole("button", { name, exact: true }).click();
  const wait = (ms: number) => page.waitForTimeout(ms);

  const countFrames = () =>
    page.evaluate(async () => {
      const original = window.requestAnimationFrame;
      let count = 0;
      window.requestAnimationFrame = (callback) => {
        count++;
        return original.call(window, callback);
      };
      await new Promise((resolve) => setTimeout(resolve, 1000));
      window.requestAnimationFrame = original;
      return count;
    });

  // Let WebGL initialize and the typed logs complete.
  await wait(9000);

  const plate = page.locator("[data-lens-plate]").first();
  const initialRenderer = await plate.getAttribute("data-lens-renderer");
  const initialStatus = await plate.getAttribute("data-lens-status");
  log(`initial renderer=${initialRenderer} status=${initialStatus}`);

  // Trigger a parent re-render with inline log arrays and verify typed log stays complete (no restart).
  const exportButton = page.getByRole("button", { name: /Export route trace/i });
  await exportButton.click();
  await wait(120);
  const logAfterRerender = await page.evaluate(() => {
    const spans = [...document.querySelectorAll<HTMLElement>("[data-variant='field'] [data-lens-log] li > span:last-child")];
    return spans.map((el) => el.textContent ?? "").join(" | ");
  });
  log(`field log after parent re-render (no cursor/reset): ${logAfterRerender.includes("▍") ? "RESTARTED" : "intact"}`);

  // Capture each ink tone (200 ms crossfade settled).
  await pickTone("Plum");
  await wait(380);
  await shot("tone-plum");

  await pickTone("Indigo");
  await wait(380);
  await shot("tone-indigo");

  await pickTone("Blue");
  await wait(380);
  await shot("tone-blue");

  // Hover magnifying lens over the specimen plate.
  const box = await plate.boundingBox();
  if (box) {
    await page.mouse.move(box.x + box.width * 0.56, box.y + box.height * 0.42);
    await wait(450);
    await shot("hover-lens");
    await page.mouse.move(10, 10);
    await wait(250);
  }

  // Pause and verify the animation loop sleeps (0 rAF calls/s).
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await wait(250);
  const pausedFrames = await countFrames();
  log(`rAF calls in 1s while paused: ${pausedFrames}`);

  // While still asleep, change tone and seed and verify the plate redraws without waking the loop.
  await pickTone("Plum");
  await page.getByRole("button", { name: "New seed", exact: true }).click();
  await wait(220);
  await shot("paused-tone-seed-redraw");
  const stillAsleepFrames = await countFrames();
  log(`rAF calls in 1s after paused tone+seed change: ${stillAsleepFrames}`);

  // Keyboard-only check on card action button.
  const cycleButton = page.getByRole("button", { name: "Cycle ink tone", exact: true });
  await cycleButton.focus();
  await page.keyboard.press("Enter");
  await wait(180);
  const focusedLabel = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? "");
  log(`focused after Enter on card action: ${focusedLabel}`);

  // Simulate WebGL context loss to verify the 4,000-point 2D canvas fallback activates cleanly.
  await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>("[data-lens-plate] canvas");
    if (canvas) {
      canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
    }
  });
  await wait(350);
  const fallbackRenderer = await plate.getAttribute("data-lens-renderer");
  log(`renderer after webglcontextlost: ${fallbackRenderer}`);
  await shot("fallback-2d");
}
