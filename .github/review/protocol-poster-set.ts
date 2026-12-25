import type { Page } from "playwright";

export default async function run(
  page: Page,
  shot: (label: string) => Promise<unknown>,
  log: (line: string) => void,
) {
  const set = page.locator("[data-poster-set]").first();
  await page.waitForTimeout(2000);
  await page.evaluate(() => window.scrollTo(0, 700));
  await page.waitForTimeout(1500);
  await shot("second-row-1.5s");
  await page.waitForTimeout(1500);
  await shot("second-row-3s");
  await page.evaluate(() => window.scrollTo(0, 0));

  // Capture rest moments across the staggered wave.
  await page.waitForTimeout(500);
  await shot("rest-0.5s");
  await page.waitForTimeout(1500);
  await shot("rest-2s");
  await page.waitForTimeout(2000);
  await shot("rest-4s");

  // Hover widening (use coordinates so Motion layout widening does not block stability check).
  const oracleTile = set.locator('[data-poster-id="oracle"]');
  const oBox = await oracleTile.boundingBox();
  const heightBefore = (await set.boundingBox())?.height;
  if (!oBox) {
    log("missing oracle bounding box");
  } else {
    await page.mouse.move(oBox.x + oBox.width / 2, oBox.y + oBox.height / 2);
    await page.waitForTimeout(450);
    await shot("hover-oracle");
    log(`wall height before ${heightBefore}, hovered ${(await set.boundingBox())?.height}`);
    log(`poster text cut off: ${await page.evaluate(() => [...document.querySelectorAll("[data-poster-set] [data-poster-id]")].filter((el) => { const face = el.firstElementChild; return face && face.scrollHeight > face.clientHeight + 1; }).map((el) => el.getAttribute("data-poster-id")).join(",") || "none")}`);
    await page.mouse.move(2, 2);
    await page.waitForTimeout(350);
  }

  // Keyboard focus widening and inset two-tone ring.
  const stakeBtn = set.locator('[data-poster-id="stake"] button');
  await stakeBtn.focus();
  await page.waitForTimeout(400);
  await shot("focus-stake");

  // Open reading view with Enter and confirm focus moves inside dialog.
  await page.keyboard.press("Enter");
  await page.waitForTimeout(400);
  const inDialog = await page.evaluate(() => {
    const dialog = document.querySelector("[data-poster-dialog]");
    return Boolean(dialog && dialog.contains(document.activeElement));
  });
  const titleBefore = (await page.locator("[data-poster-dialog] h2").textContent())?.trim() ?? "none";
  log(`focus inside dialog: ${inDialog}`);
  log(`title before ArrowRight: ${titleBefore}`);
  await shot("dialog-open");

  // Step to next poster with ArrowRight.
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(400);
  const titleAfter = (await page.locator("[data-poster-dialog] h2").textContent())?.trim() ?? "none";
  log(`title after ArrowRight: ${titleAfter}`);
  await shot("dialog-after-right");

  // Close with Escape and verify focus returns to the current poster button (ORACLE after ArrowRight).
  log(`focus still inside after stepping: ${await page.evaluate(() => Boolean(document.activeElement?.closest("[data-poster-dialog]")))}`);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(700);
  const returnPoster = await page.evaluate(() => {
    return document.activeElement?.closest("[data-poster-id]")?.getAttribute("data-poster-id") ?? "none";
  });
  log(`focus return poster after Escape (expect oracle): ${returnPoster}`);

  // Measure rAF/DOM animation activity when scrolled offscreen.
  const measureMutations = () =>
    page.evaluate(async () => {
      const target = document.querySelector("[data-poster-set]");
      if (!target) return "no target";
      const seen: Record<string, number> = {};
      const mo = new MutationObserver((records) => {
        for (const record of records) {
          const key = `${(record.target as Element).closest?.("[data-poster-id]")?.getAttribute("data-poster-id") ?? record.target.nodeName}.${record.attributeName ?? record.type}`;
          seen[key] = (seen[key] ?? 0) + 1;
        }
      });
      mo.observe(target, { attributes: true, characterData: true, subtree: true });
      await new Promise((resolve) => setTimeout(resolve, 900));
      mo.disconnect();
      const box = target.getBoundingClientRect();
      return `${JSON.stringify(seen)} (wall ${Math.round(box.top)} to ${Math.round(box.bottom)} of ${window.innerHeight})`;
    });

  await page.evaluate(() => {
    const spacer = document.createElement("div");
    spacer.id = "pps-review-spacer";
    spacer.style.cssText = "height:4000px;width:1px;flex:none";
    document.body.append(spacer);
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  await page.waitForTimeout(1200);
  const offscreenWrites = await measureMutations();
  log(`offscreen animation writes (expect 0): ${offscreenWrites}`);
  await page.evaluate(() => {
    document.getElementById("pps-review-spacer")?.remove();
    window.scrollTo(0, 0);
  });

  // Measure with reduced motion enabled (simulates paused/still clock = 0 writes).
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForTimeout(400);
  const reducedWrites = await measureMutations();
  log(`reduced-motion animation writes (expect 0): ${reducedWrites}`);
  await shot("reduced-motion");
}
