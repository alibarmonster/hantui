/** Copies text, also when it is still loading. Resolves with what was copied. */
export async function writeClipboard(value: string | Promise<string>) {
  // Safari only allows a copy inside the click itself, so a pending text goes in as a promise.
  if (typeof value !== "string" && typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ "text/plain": value.then((text) => new Blob([text], { type: "text/plain" })) })]);
      return await value;
    } catch {
      // A browser without promise support in ClipboardItem: wait for the text and copy it below.
    }
  }
  const text = await value;
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return text;
  }
  // Fallback for insecure contexts where the async Clipboard API is unavailable.
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand("copy");
  textarea.remove();
  if (!ok) throw new Error("Copy command was rejected");
  return text;
}
