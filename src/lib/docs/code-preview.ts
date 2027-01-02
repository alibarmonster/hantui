/** A collapsible code box starts closed when its code is longer than this. */
export const COLLAPSE_AFTER_LINES = 18;

/** The closed box shows about 17 lines under a fade, so this many are enough until it opens. */
const PREVIEW_LINES = 22;

/** The start of a long file, for a box that loads the rest from `src` later. */
export function previewOf(code: string) {
  const lines = code.trimEnd().split("\n");
  return lines.length > PREVIEW_LINES ? lines.slice(0, PREVIEW_LINES).join("\n") : null;
}
