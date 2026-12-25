import type { Page } from "playwright";

export default async function run(
  page: Page,
  shot: (label: string) => Promise<unknown>,
  log: (line: string) => void,
) {
  const wall = page.locator("[data-street-poster-wall]").first();
  await wall.scrollIntoViewIfNeeded();

  // Animation frames asked for by anything on the page, per second.
  const frames = () =>
    page.evaluate(async () => {
      const original = window.requestAnimationFrame.bind(window);
      let calls = 0;
      window.requestAnimationFrame = (callback) => {
        calls += 1;
        return original(callback);
      };
      await new Promise((resolve) => setTimeout(resolve, 1000));
      window.requestAnimationFrame = original;
      return calls;
    });
  const focused = () => page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.tagName ?? "none");

  await shot("rest");
  await page.waitForTimeout(3200);
  await shot("cyclist-midway");
  log(`rAF/s with a passer-by: ${await frames()}`);
  // The first rider is gone after about nine seconds; the next is due 8 to 14 seconds after the first set off.
  await page.waitForTimeout(4600);
  log(`rAF/s between passers-by (expect about 0): ${await frames()}`);

  const second = wall.locator('[data-poster-id="as-you-are"]');
  await second.hover();
  await page.waitForTimeout(500);
  await shot("hover");

  await wall.locator('[data-poster-id="odd-ones"] button').first().focus();
  await page.keyboard.press("Tab");
  await page.waitForTimeout(300);
  log(`focused after Tab: ${await focused()}`);
  await shot("keyboard-focus");

  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  await shot("mid-flight");
  await page.waitForTimeout(900);
  log(`focus in dialog: ${await focused()}`);
  await shot("zoomed");
  await page.waitForTimeout(1500);
  await shot("zoomed-later");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(900);
  log(`focus after Escape (expect the second panel): ${await focused()}`);

  // Offscreen, with a tall spacer so the preview page can scroll the wall away.
  await page.evaluate(() => {
    const spacer = document.createElement("div");
    spacer.style.cssText = "height:4000px;width:1px;flex:none";
    document.body.append(spacer);
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  await page.waitForTimeout(500);
  log(`rAF/s offscreen (expect 0): ${await frames()}`);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(400);
  log(`rAF/s under reduced motion (expect 0): ${await frames()}`);
  await shot("reduced-motion");
  await page.emulateMedia({ reducedMotion: "no-preference" });

  // The other demos live at their own preview address.
  const open = async (variant: string) => {
    const url = new URL(page.url());
    url.searchParams.set("variant", variant);
    await page.goto(url.href, { waitUntil: "load" });
    const next = page.locator("[data-street-poster-wall]").first();
    await next.waitFor();
    return next;
  };

  const editable = await open("PasteYourOwn");
  await page.waitForTimeout(600);
  await editable.locator("li").nth(2).evaluate(async (panel) => {
    const canvas = document.createElement("canvas");
    canvas.width = 240;
    canvas.height = 320;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.fillStyle = "#6a4f9e";
    context.fillRect(0, 0, 240, 320);
    context.fillStyle = "#f2b934";
    context.beginPath();
    context.arc(120, 160, 80, 0, Math.PI * 2);
    context.fill();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
    if (!blob) return;
    const data = new DataTransfer();
    data.items.add(new File([blob], "swatch.png", { type: "image/png" }));
    panel.dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true }));
  });
  await page.waitForTimeout(350);
  await shot("paste-midway");
  await page.waitForTimeout(700);
  await shot("pasted");

  await open("AfterDark");
  await page.waitForTimeout(2500);
  await shot("night");
}
