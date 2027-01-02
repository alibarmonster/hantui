import type { HtmlCanvasSupport } from "@/lib/html-canvas/support";

/* eslint-disable @typescript-eslint/no-explicit-any -- the API is not in lib.dom yet */

/**
 * Attributes that make a canvas lay out and paint its children, for use in JSX so the canvas is
 * drawable from its first layout: `content="drawable"` on 155+, `layoutsubtree` before that.
 */
export function drawableCanvasAttributes(support: HtmlCanvasSupport): Record<string, string> {
  if (support.version === "155+") return { content: "drawable" };
  if (support.version === "none") return {};
  return { layoutsubtree: "" };
}

/**
 * Marks an element the canvas draws on its own. On 155+ the snapshot calls throw without `drawable`,
 * so every adapter marks what it draws. Returns true when the attribute was just added: the element
 * has no snapshot until the next `paint` event.
 */
export function markDrawable(element: Element, support: HtmlCanvasSupport) {
  if (support.version !== "155+" || element.hasAttribute("drawable")) return false;
  element.setAttribute("drawable", "");
  return true;
}

const drawn = new WeakMap<HTMLCanvasElement, { ok: number; failed: number }>();

/** Records whether an element made it onto the canvas, so `useHtmlCanvas` can fall back instead of showing a blank one. */
export function reportDraw(canvas: HTMLCanvasElement, ok: boolean) {
  const entry = drawn.get(canvas) ?? { ok: 0, failed: 0 };
  entry[ok ? "ok" : "failed"] += 1;
  drawn.set(canvas, entry);
  return ok;
}

/** What `reportDraw` has seen for a canvas so far. */
export function drawReport(canvas: HTMLCanvasElement) {
  return drawn.get(canvas) ?? { ok: 0, failed: 0 };
}

/** Makes a canvas drawable after the fact (idempotent). */
export function prepareDrawableCanvas(canvas: HTMLCanvasElement) {
  const c = canvas as any;
  if ("content" in HTMLCanvasElement.prototype) {
    if (canvas.getAttribute("content") !== "drawable") canvas.setAttribute("content", "drawable");
    for (const child of canvas.children) if (!child.hasAttribute("drawable")) child.setAttribute("drawable", "");
  } else if (!canvas.hasAttribute("layoutsubtree")) {
    canvas.setAttribute("layoutsubtree", "");
    if ("layoutSubtree" in c) c.layoutSubtree = true;
  }
}

/**
 * Attributes for an element the canvas draws on its own. On 155+ it must carry `drawable`; on older
 * versions it must instead be a direct child of the canvas, which callers arrange in their markup.
 */
export function drawableElementAttributes(support: HtmlCanvasSupport): Record<string, string> {
  return support.version === "155+" ? { drawable: "" } : {};
}

/** Asks the canvas for a `paint` event on the next frame, where supported. */
export function requestCanvasPaint(canvas: HTMLCanvasElement) {
  const c = canvas as any;
  if (typeof c.requestPaint === "function") c.requestPaint();
}
/* eslint-enable @typescript-eslint/no-explicit-any */
