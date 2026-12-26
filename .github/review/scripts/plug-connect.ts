import type { Page } from "playwright";
import { focused, reach, status, type Log, type Shot } from "../keys.ts";

const ACTION = "main [aria-describedby]";

async function drag(page: Page, dx: number, dy: number, release = true) {
  const box = await page.locator("main svg rect.cursor-grab").boundingBox();
  if (!box) throw new Error("no plug to grab");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 14 });
  if (release) await page.mouse.up();
}

export default async function check(page: Page, shot: Shot, log: Log) {
  const say = async (label: string) =>
    log(`${label}: ${await focused(page)} | ${await page.locator("main p.truncate").allTextContents()} | ${await status(page)}`);

  await reach(page, ACTION);
  await say("start");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(450);
  await say("connecting");
  await shot("connecting");
  await page.waitForTimeout(2200);
  await say("connected");
  await shot("connected");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(1500);
  await say("disconnected");

  await page.getByRole("switch").click();
  await page.locator(ACTION).click();
  await page.waitForTimeout(2600);
  await say("refused");
  await shot("refused");
  await page.getByRole("switch").click();
  await page.locator(ACTION).click();
  await page.waitForTimeout(2600);
  await say("retried");

  await drag(page, -30, 17);
  await page.waitForTimeout(1500);
  await say("small pull");
  await drag(page, -170, 98);
  await page.waitForTimeout(1500);
  await say("pulled out");
  await shot("pulled-out");
  await drag(page, 40, -23, false);
  await page.waitForTimeout(200);
  await shot("dragging");
  await page.mouse.up();
  await page.waitForTimeout(900);
  await say("let go early");
  await drag(page, 170, -98);
  await page.waitForTimeout(2600);
  await say("dragged home");

  await page.goto("http://localhost:3000/preview/plug-connect?theme=dark&variant=Controlled", { waitUntil: "load" });
  await page.waitForTimeout(1500);
  for (const name of ["Connecting", "Connected", "Error", "Disconnected"]) {
    await page.getByRole("button", { name, exact: true }).click();
    await page.waitForTimeout(1300);
    await say(`controlled ${name}`);
    if (name === "Error") await shot("controlled-error-dark");
  }
}
