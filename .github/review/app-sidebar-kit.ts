import type { Page } from "playwright";

const PRESETS = ["Workflows", "Analytics", "Research", "Voice", "Hiring", "Evals", "Deals", "Orders", "Projects", "Calendar"];

export default async function run(page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) {
  const wait = (ms: number) => page.waitForTimeout(ms);
  // The demo frame is 852 px tall; show all of it.
  await page.setViewportSize({ width: 1200, height: 1000 });
  const kit = page.locator("[data-sk-kit]");
  const picker = page.getByRole("radiogroup", { name: "Sidebar preset" });
  const focused = () => page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.tagName ?? "none");
  const choose = async (name: string, settle = 900) => {
    await picker.getByRole("radio", { name, exact: true }).click();
    await page.mouse.move(2, 2);
    await wait(settle);
  };

  await wait(800);
  log(`picker height at 1200: ${Math.round((await picker.boundingBox())?.height ?? 0)}`);
  for (const name of PRESETS) {
    await choose(name);
    const over = await kit.locator("[data-sk-column]").evaluate((el) => el.scrollHeight - el.clientHeight);
    log(`${name}: column overflow ${over}px`);
    await shot(name.toLowerCase());
  }

  const handle = page.getByRole("separator", { name: "Resize sidebar" });

  await choose("Evals", 400);
  await handle.focus();
  await page.keyboard.press("Home");
  await wait(600);
  await shot("evals-collapsed");

  await choose("Hiring", 400);
  await kit.getByRole("tab", { name: "People" }).click();
  await page.mouse.move(2, 2);
  await wait(500);
  await shot("hiring-people-tab");

  await choose("Calendar", 600);
  await kit.locator('[data-day="2026-05-14"]').focus();
  await page.keyboard.press("ArrowRight");
  await wait(250);
  await shot("calendar-day-tooltip");

  await choose("Deals", 500);
  await handle.focus();
  for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowLeft");
  log(`aria-valuenow after 6 x ArrowLeft: ${await handle.getAttribute("aria-valuenow")}`);
  await wait(450);
  await shot("deals-240");

  await choose("Research", 300);
  await page.setViewportSize({ width: 360, height: 800 });
  await wait(500);
  const trigger = page.getByRole("button", { name: "Open fernwick sidebar" });
  await trigger.scrollIntoViewIfNeeded();
  await trigger.click();
  await wait(600);
  await shot("drawer-360");
  const drawer = page.locator("[data-sk-drawer]");
  log(`drawer width at 360: ${Math.round((await drawer.boundingBox())?.width ?? 0)}`);
  log(`focus inside drawer: ${await drawer.evaluate((el) => el.contains(document.activeElement))}`);
  await page.keyboard.press("Escape");
  await wait(500);
  log(`focus after Escape: ${await focused()}`);
  log(`page overflow at 360: ${await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)}px`);
}
