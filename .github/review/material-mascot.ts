import type { Page } from "playwright";

export default async function run(page: Page, shot: (label: string) => Promise<unknown>, log: (line: string) => void) {
  const pick = (group: string, name: string) => page.getByRole("group", { name: group }).getByRole("button", { name, exact: true }).click();
  const wait = (ms: number) => page.waitForTimeout(ms);
  /** Animation frames requested by the page over one second. */
  const frames = () =>
    page.evaluate(async () => {
      const original = window.requestAnimationFrame;
      let count = 0;
      window.requestAnimationFrame = (callback) => {
        count++;
        return original(callback);
      };
      await new Promise((resolve) => setTimeout(resolve, 1000));
      window.requestAnimationFrame = original;
      return count;
    });

  await page.getByRole("switch", { name: "Autoplay" }).click();
  await pick("State", "Idle");
  await wait(900);
  await shot("ghost-idle");
  log(`frames/s with three large mascots at rest: ${await frames()}`);

  await pick("State", "Thinking");
  await wait(1100);
  await shot("ghost-thinking");

  await pick("State", "Notify");
  await wait(1400);
  await shot("ghost-notify");
  await wait(1500);
  await shot("ghost-notify-later");
  log(`faces while notifying: ${await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("[data-face]")].map((el) => el.dataset.face).join(" "))}`);

  await pick("Body", "Pocong");
  await pick("State", "Wink");
  await wait(900);
  await shot("pocong-wink");

  await pick("Body", "Octo");
  await wait(180);
  await shot("morphing");

  await pick("State", "Thinking");
  await pick("State", "Notify");
  await pick("State", "Idle");
  await pick("Body", "Peak");
  await wait(1200);
  await shot("after-quick-changes");
  log(
    `badges still visible when idle: ${await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("[data-badge]")].filter((el) => Number(getComputedStyle(el).opacity) > 0.05).length)}, bubbles visible: ${await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("[data-bubble]")].filter((el) => Number(el.style.opacity) > 0.05).length)}`,
  );

  const poke = page.getByRole("button", { name: /^Poke/ }).first();
  await poke.focus();
  await page.keyboard.press("Enter");
  await wait(120);
  await shot("keyboard-poke");
  log(`focus after Enter: ${await page.evaluate(() => document.activeElement?.getAttribute("aria-label"))}`);
}
