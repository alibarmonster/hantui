import type { Page } from "playwright";

export default async function run(page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) {
  const wait = (ms: number) => page.waitForTimeout(ms);
  // The demo frame is 852 px tall; show all of it.
  await page.setViewportSize({ width: 1200, height: 1000 });
  const kit = page.locator("[data-sk-kit]");
  const row = (name: RegExp) => kit.getByRole("button", { name }).first();
  const focused = () => page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.tagName ?? "none");

  await wait(1500);
  await shot("rest");
  log(
    `animation frames/s at rest: ${await page.evaluate(async () => {
      const original = window.requestAnimationFrame;
      let count = 0;
      window.requestAnimationFrame = (callback) => {
        count++;
        return original(callback);
      };
      await new Promise((resolve) => setTimeout(resolve, 1000));
      window.requestAnimationFrame = original;
      return count;
    })}`,
  );
  log(`tab stops in the bars chart: ${await kit.locator('[data-sk-bars] [tabindex="0"]').count()}`);

  await row(/Assistants/).hover();
  await wait(300);
  await shot("hover-row");
  await row(/Integrations/).click();
  await wait(450);
  await shot("other-row-active");

  await kit.locator('[data-sk-bars] [tabindex="0"]').focus();
  await page.keyboard.press("ArrowLeft");
  await wait(250);
  await shot("chart-tooltip-keyboard");

  await page.keyboard.press("Control+k");
  await wait(150);
  log(`focus after Ctrl+K: ${await focused()}`);

  await page.keyboard.press("Tab");
  await wait(200);
  await shot("row-focus-ring");

  const handle = page.getByRole("separator", { name: "Resize sidebar" });
  await handle.focus();
  for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowLeft");
  log(`aria-valuenow after 6 x ArrowLeft: ${await handle.getAttribute("aria-valuenow")}`);
  await wait(450);
  await shot("narrow-240");

  await page.keyboard.press("[");
  await wait(600);
  log(`collapsed after [: ${await kit.getAttribute("data-collapsed")}, width ${Math.round((await kit.boundingBox())?.width ?? 0)}`);
  await page.mouse.move(2, 2);
  await handle.focus();
  await kit.getByRole("button", { name: /Assistants/ }).first().focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await wait(250);
  await shot("rail-tooltip");

  await page.getByRole("radio", { name: "Research" }).click();
  await wait(1200);
  await page.mouse.move(2, 2);
  await shot("research");
  const tree = kit.getByRole("button", { name: /Urban cooling/ });
  await tree.click();
  await wait(500);
  await shot("tree-closed");
  await tree.click();
  await wait(700);
  await shot("tree-open");
}
