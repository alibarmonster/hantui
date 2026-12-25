import type { Page } from "playwright";

export default async function run(page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) {
  const eye = page.locator('svg[data-cutout="eye"]').first();
  await eye.scrollIntoViewIfNeeded();
  for (let i = 0; i < 4; i++) {
    await shot(`moment-${i}`);
    await page.waitForTimeout(900);
  }

  // One second of attribute writes: how many ticks, how many writes, how many cuts of one outline.
  const measure = () =>
    page.evaluate(async () => {
      const ring = document.querySelector('svg[data-cutout="eye"] [data-part="ring"]');
      const cuts = new Set<string>();
      let writes = 0;
      let ticks = 0;
      const observer = new MutationObserver((records) => {
        ticks++;
        writes += records.length;
        const d = ring?.getAttribute("d");
        if (d) cuts.add(d);
      });
      for (const svg of document.querySelectorAll("svg[data-cutout]")) observer.observe(svg, { attributes: true, subtree: true });
      await new Promise((resolve) => setTimeout(resolve, 1000));
      observer.disconnect();
      return `ticks=${ticks} writes=${writes} distinctRingD=${cuts.size}`;
    });
  log(`on screen, one second (expect about 8 ticks, 3 cuts): ${await measure()}`);

  // Wait for the closed part of the story, so a restart is visible as the eye snapping open.
  const slit = () => eye.locator('[data-part="slit"]').getAttribute("opacity");
  await page.waitForFunction(
    () => document.querySelector('svg[data-cutout="eye"] [data-part="slit"]')?.getAttribute("opacity") === "1",
    null,
    { timeout: 8000, polling: 50 },
  );
  log(`before hover: slit opacity=${await slit()}`);
  await eye.hover();
  await page.waitForTimeout(40);
  log(`just after hover: slit opacity=${await slit()} (0 = restarted on the open eye)`);
  await shot("hover-restart");
  await page.mouse.move(2, 2);

  await page.evaluate(() => {
    const spacer = document.createElement("div");
    spacer.id = "review-spacer";
    spacer.style.cssText = "height:4000px;flex:none;width:1px";
    document.body.append(spacer);
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  await page.waitForTimeout(500);
  log(`icons scrolled away (expect 0 writes): ${await measure()}`);
  await page.evaluate(() => {
    document.getElementById("review-spacer")?.remove();
    window.scrollTo(0, 0);
  });

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForTimeout(400);
  log(`reduced motion (expect 0 writes): ${await measure()}`);
  await shot("reduced");
}
