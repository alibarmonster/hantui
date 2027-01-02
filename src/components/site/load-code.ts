export interface LoadedCode {
  /** Highlighted markup. */
  html: string;
  /** The exact source, for copying. */
  text: string;
}

const cache = new Map<string, Promise<LoadedCode>>();

/** Loads highlighted code from app/code once per page visit. A failed load can be tried again. */
export function loadCode(url: string) {
  let code = cache.get(url);
  if (!code) {
    code = fetch(url).then(async (response) => {
      if (!response.ok) throw new Error(`${url} answered ${response.status}`);
      const html = await response.text();
      return { html, text: new DOMParser().parseFromString(html, "text/html").querySelector("pre")?.textContent ?? "" };
    });
    code.catch(() => cache.delete(url));
    cache.set(url, code);
  }
  return code;
}

/** Starts loading on hover or focus, so a click usually finds the code ready. */
export function preloadCode(url: string) {
  loadCode(url).catch(() => {});
}
