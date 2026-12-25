import type { Page } from "playwright";

export default async function run(page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) {
  const wait = (ms: number) => page.waitForTimeout(ms);

  await wait(700);
  await page.mouse.move(2, 2);
  await wait(250);
  await shot("rest");

  const hero = page.locator("section").first();
  const heroBox = await hero.boundingBox();
  if (!heroBox) return log("missing hero bounding box");

  // Tilt to two opposite corners.
  await page.mouse.move(heroBox.x + 36, heroBox.y + 36);
  await wait(450);
  await shot("tilt-top-left");

  await page.mouse.move(heroBox.x + heroBox.width - 36, heroBox.y + heroBox.height - 36);
  await wait(450);
  await shot("tilt-bottom-right");

  await page.mouse.move(2, 2);
  await wait(350);

  // Drag the stamp and verify a drag never postmarks it.
  const stamp = page.getByRole("button", { name: "Postmark the stamp" }).first();
  const startBox = await stamp.boundingBox();
  if (!startBox) return log("missing stamp bounding box");
  const cx = startBox.x + startBox.width / 2;
  const cy = startBox.y + startBox.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 110, cy - 45, { steps: 12 });
  await page.mouse.up();
  await wait(300);
  const postmarkAfterDrag = await page.locator("[data-postmark]").count();
  log(`drag postmarked stamp (expect 0): ${postmarkAfterDrag}`);
  await shot("after-drag");

  // Drag far past the corner: the stamp must stop inside the hero.
  const again = await stamp.boundingBox();
  if (again) {
    await page.mouse.move(again.x + again.width / 2, again.y + again.height / 2);
    await page.mouse.down();
    await page.mouse.move(heroBox.x + heroBox.width + 260, heroBox.y + heroBox.height + 200, { steps: 24 });
    await page.mouse.up();
    await wait(400);
    const end = await page.locator("[data-stamp-position]").first().boundingBox();
    const inside = end && end.x + end.width <= heroBox.x + heroBox.width + 1 && end.y + end.height <= heroBox.y + heroBox.height + 1;
    log(`stamp stays inside the hero after a far drag: ${Boolean(inside)}`);
    await shot("far-drag");
  }

  // Move keyboard focus onto the stamp via Tab from the eyebrow link so :focus-visible shows cleanly.
  const eyebrowLink = hero.locator("a").first();
  await eyebrowLink.focus();
  await page.keyboard.press("Tab");
  await wait(200);
  const beforeArrows = await stamp.boundingBox();
  await shot("keyboard-focus");

  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await wait(200);
  const afterArrows = await stamp.boundingBox();
  log(
    `position before arrows: (${Math.round(beforeArrows?.x ?? 0)}, ${Math.round(beforeArrows?.y ?? 0)}) -> after arrows: (${Math.round(afterArrows?.x ?? 0)}, ${Math.round(afterArrows?.y ?? 0)})`,
  );
  await shot("after-arrows");

  // Click via coordinates (stamp is a moving target) to capture mid-stamp and settled postmark.
  const clickBox = afterArrows ?? startBox;
  await page.mouse.click(clickBox.x + clickBox.width / 2, clickBox.y + clickBox.height / 2);
  await wait(70);
  await shot("postmark-mid");
  await wait(450);
  await shot("postmark-settled");
  log(`postmark visible after click: ${await page.locator("[data-postmark]").count()}`);

  // Push hero offscreen and measure rAF calls per second (must pause offscreen).
  const offscreenFrames = await page.evaluate(async () => {
    const main = document.querySelector("main");
    const spacer = document.createElement("div");
    spacer.style.height = "2400px";
    main?.parentElement?.appendChild(spacer);
    window.scrollTo(0, 2400);
    await new Promise((resolve) => setTimeout(resolve, 300));
    const original = window.requestAnimationFrame;
    let count = 0;
    window.requestAnimationFrame = (cb) => {
      count++;
      return original.call(window, cb);
    };
    await new Promise((resolve) => setTimeout(resolve, 1000));
    window.requestAnimationFrame = original;
    window.scrollTo(0, 0);
    spacer.remove();
    return count;
  });
  log(`rAF calls per second when offscreen: ${offscreenFrames}`);

  // Visit SceneSwitcher to capture terminal and bloom scenes plus rapid switching.
  await page.goto("http://localhost:3000/preview/postage-window-hero?theme=light&variant=SceneSwitcher", { waitUntil: "load" });
  await page.waitForFunction(() => (document.querySelector("main")?.children.length ?? 0) > 1, null, { timeout: 20000 });
  await wait(400);

  await page.getByRole("button", { name: "Terminal", exact: true }).click();
  await wait(120);
  await shot("scene-leaving");
  await wait(600);
  await shot("scene-terminal");

  await page.getByRole("button", { name: "Bloom", exact: true }).click();
  await wait(650);
  await shot("scene-bloom");

  // Rapid switches must always land cleanly on the last scene ("wing").
  await page.getByRole("button", { name: "Terminal", exact: true }).click();
  await wait(70);
  await page.getByRole("button", { name: "Bloom", exact: true }).click();
  await wait(70);
  await page.getByRole("button", { name: "Wing", exact: true }).click();
  await wait(700);
  const landedScene = await page.locator("[data-stamp-scene]").first().getAttribute("data-stamp-scene");
  log(`rapid scene switch landed on (expect wing): ${landedScene ?? "none"}`);

  // Scroll expansion at three depths.
  await page.goto("http://localhost:3000/preview/postage-window-hero?theme=light&variant=ExpandOnScroll", { waitUntil: "load" });
  const frame = page.locator("div.overflow-y-auto:has(section)").first();
  await frame.waitFor({ timeout: 20000 });
  for (const top of [160, 340, 640]) {
    await frame.evaluate((node, y) => node.scrollTo(0, y), top);
    await wait(400);
    await shot(`expand-${top}`);
  }
}
