import type { Page } from "playwright";

export type Log = (line: string) => void;
export type Shot = (label: string) => Promise<unknown>;

/** Name of the focused element, and whether it shows a focus ring. */
export const focused = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return "body";
    const style = getComputedStyle(el);
    const ring = style.boxShadow !== "none" || (style.outlineStyle !== "none" && style.outlineWidth !== "0px");
    const box = el.getBoundingClientRect();
    const name = el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 40) ?? "";
    return `${el.tagName.toLowerCase()}[${name}] ${Math.round(box.width)}x${Math.round(box.height)} ring=${ring}`;
  });

/** Tabs through the page and logs each stop once. */
export async function tour(page: Page, log: Log, stops = 24) {
  const seen = new Set<string>();
  for (let i = 0; i < stops; i++) {
    await page.keyboard.press("Tab");
    const name = await focused(page);
    if (name === "body" || seen.has(name)) break;
    seen.add(name);
    log(`tab ${i + 1}: ${name}`);
  }
}

/** Focuses the first match with the keyboard's focus style. */
export async function reach(page: Page, selector: string) {
  await page.keyboard.press("Tab");
  await page.locator(selector).first().focus();
}

export const status = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll('main [role="status"], main [aria-live]')].map((n) => n.textContent?.trim()).filter(Boolean).join(" / "));
