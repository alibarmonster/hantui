import type { Page } from "playwright";

export default async (page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) => {
  const handles = page.getByRole("slider");
  const values = async (label: string) => log(`${label}: ${(await handles.evaluateAll((all) => all.slice(0, 2).map((el) => el.getAttribute("aria-valuetext") ?? el.getAttribute("aria-valuenow")))).join(" / ")}`);
  await values("start");
  const a = await handles.nth(0).boundingBox();
  const b = await handles.nth(1).boundingBox();
  if (!a || !b) return log("no handles");
  const mid = (r: { x: number; y: number; width: number; height: number }) => [r.x + r.width / 2, r.y + r.height / 2] as const;
  await page.mouse.move(...mid(b));
  await page.mouse.down();
  await page.mouse.move(mid(a)[0] + 70, mid(a)[1], { steps: 12 });
  await shot("dragging");
  await page.mouse.move(mid(a)[0] - 400, mid(a)[1] + 200, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(800);
  await shot("merged");
  await values("pushed past");
  await handles.nth(0).focus();
  await page.keyboard.press("Home");
  await handles.nth(1).focus();
  await page.keyboard.press("End");
  await page.waitForTimeout(900);
  await values("home and end");
  await shot("ends");
};
