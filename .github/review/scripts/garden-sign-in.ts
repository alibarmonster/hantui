import type { Page } from "playwright";
import { focused, status, type Log, type Shot } from "../keys.ts";

const SCENES = ["welcome", "bouquet", "rain", "path", "seed", "branch", "bell", "hare"];

export default async (page: Page, shot: Shot, log: Log) => {
  const garden = page.locator("section[data-state]");
  const pick = (name: string) => page.getByRole("button", { name, exact: true }).click();
  const play = async () => {
    const box = await garden.boundingBox();
    if (!box) return;
    const at = (x: number, y: number) => [box.x + box.width * x, box.y + box.height * y] as const;
    await page.mouse.move(...at(0.55, 0.3));
    await page.mouse.move(...at(0.75, 0.4), { steps: 12 });
    await page.mouse.down();
    await page.mouse.move(...at(0.68, 0.55), { steps: 12 });
    await page.waitForTimeout(250);
    await page.mouse.up();
    await page.waitForTimeout(500);
  };

  // The keyboard flow, in the first scene.
  await garden.scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "Continue in browser" }).focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(400);
  log(`waiting: ${await status(page)} | ${await focused(page)}`);
  await page.keyboard.press("Tab");
  log(`next stop: ${await focused(page)}`);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(400);
  log(`cancelled: ${await status(page)} | ${await focused(page)}`);
  await page.keyboard.press("Tab");
  log(`then: ${await focused(page)}`);

  for (const scene of SCENES) {
    await pick(scene);
    await garden.scrollIntoViewIfNeeded();
    if (scene === "rain") {
      await page.waitForTimeout(1500);
      await shot("rain-early");
    }
    await page.waitForTimeout(7000);
    await shot(`${scene}-rest`);
    await play();
    await shot(`${scene}-play`);
    log(`${scene}: sound switch ${await page.getByRole("button", { name: "Sound" }).count()}`);
  }
  await pick("bouquet");
  await pick("error");
  await page.waitForTimeout(7000);
  log(`error: ${await status(page)}`);
  await shot("bouquet-error");
  await pick("bell");
  await pick("success");
  await page.waitForTimeout(7000);
  log(`success: ${await status(page)}`);
  await shot("bell-success");
  await pick("idle");

  await page.setViewportSize({ width: 360, height: 760 });
  for (const scene of SCENES) {
    await pick(scene);
    await garden.evaluate((node) => node.scrollIntoView({ block: "start" }));
    await page.waitForTimeout(6500);
    await shot(`phone-${scene}`);
  }
};
