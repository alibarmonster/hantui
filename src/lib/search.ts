import { categories, getCategory, readyComponents, type CategoryId, type ComponentEntry } from "@/content/components";

/**
 * The one search used by the components page, the command palette and the 404. Every word in the
 * query has to match something (name, category, description or a synonym); names count most.
 */

/** What people call things, and what the catalog calls them. */
const SYNONYMS: Record<string, string[]> = {
  modal: ["dialog", "popup", "lightbox"],
  dialog: ["modal"],
  popup: ["modal", "toast", "tooltip", "popover"],
  popover: ["tooltip", "dropdown"],
  notification: ["toast", "banner"],
  alert: ["toast", "banner"],
  snackbar: ["toast"],
  drawer: ["sheet"],
  dropdown: ["select", "menu"],
  combobox: ["select"],
  carousel: ["gallery", "slider", "reel", "marquee"],
  slideshow: ["gallery", "carousel"],
  slider: ["range", "carousel"],
  header: ["navbar", "nav"],
  navbar: ["nav", "header"],
  menu: ["nav", "dropdown"],
  tab: ["tabs", "segmented"],
  checkbox: ["toggle"],
  switch: ["toggle"],
  loading: ["loader", "skeleton", "spinner"],
  spinner: ["loader"],
  loader: ["spinner", "skeleton", "loading"],
  skeleton: ["loader"],
  chart: ["graph", "sparkline"],
  graph: ["chart", "network"],
  table: ["list", "data"],
  wallet: ["web3"],
  crypto: ["web3", "token", "wallet"],
  swap: ["defi"],
  background: ["shader", "gradient"],
  shader: ["gpu", "webgl"],
  hero: ["landing", "headline"],
  pricing: ["plan", "price"],
  login: ["sign", "password"],
  signup: ["sign", "invite"],
  signin: ["sign"],
  chat: ["message", "ai"],
  accordion: ["faq"],
  animation: ["animated", "motion"],
  "3d": ["three", "tilt"],
  retro: ["pixel", "crt", "ascii", "dither"],
  terminal: ["crt", "ascii"],
  upload: ["dropzone", "file"],
  date: ["datetime", "calendar"],
  calendar: ["datetime", "heatmap"],
  rating: ["star"],
  avatar: ["identity", "profile"],
  testimonial: ["review", "quote"],
  review: ["testimonial", "rating"],
  cta: ["button", "action"],
};

/** Words that say nothing about which component is meant. Ignored unless they are the whole query. */
const STOP = new Set(["a", "an", "the", "with", "for", "and", "of", "to", "in", "component", "components", "react", "ui"]);

const words = (text: string) => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

export function queryTokens(query: string) {
  const all = words(query);
  const kept = all.filter((w) => !STOP.has(w));
  return kept.length ? kept : all;
}

interface Indexed {
  entry: ComponentEntry;
  name: string;
  nameWords: string[];
  categoryWords: string[];
  descriptionWords: string[];
}

const index: Indexed[] = readyComponents.map((entry) => {
  const category = getCategory(entry.category);
  return {
    entry,
    name: entry.name.toLowerCase(),
    nameWords: words(`${entry.name} ${entry.slug}`),
    categoryWords: words(`${category.name} ${category.group ?? ""}`),
    descriptionWords: words(entry.description),
  };
});

/** "cards" and "card" are the same question. */
function stem(w: string) {
  if (w.length > 4 && w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  return w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w;
}

function wordScore(token: string, item: Indexed) {
  const t = stem(token);
  let best = 0;
  for (const w of item.nameWords) {
    if (stem(w) === t) best = Math.max(best, 12);
    else if (w.startsWith(t)) best = Math.max(best, 9);
    else if (t.length > 2 && w.includes(t)) best = Math.max(best, 6);
  }
  for (const w of item.categoryWords) if (stem(w) === t || (t.length > 2 && w.startsWith(t))) best = Math.max(best, 5);
  for (const w of item.descriptionWords) {
    if (stem(w) === t) best = Math.max(best, 4);
    else if (t.length > 2 && w.startsWith(t)) best = Math.max(best, 3);
  }
  return best;
}

function tokenScore(token: string, item: Indexed) {
  const direct = wordScore(token, item);
  if (direct >= 4) return direct;
  const related = SYNONYMS[token] ?? SYNONYMS[stem(token)] ?? [];
  return Math.max(direct, ...related.map((s) => wordScore(s, item) * 0.4));
}

/** Components that match the whole query, best first. An empty query returns the catalog as it is. */
export function searchComponents(query: string): ComponentEntry[] {
  const tokens = queryTokens(query);
  if (!tokens.length) return readyComponents;
  const phrase = query.trim().toLowerCase();
  return index
    .map((item, order) => {
      let score = 0;
      for (const token of tokens) {
        const s = tokenScore(token, item);
        if (!s) return { item, order, score: 0 };
        score += s;
      }
      if (item.name === phrase) score += 40;
      else if (item.name.startsWith(phrase)) score += 14;
      else if (item.name.includes(phrase)) score += 7;
      return { item, order, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map((r) => r.item.entry);
}

/** Edit distance, capped: enough to tell a typo from another word. */
function distance(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

/** For a search with no results: components that match part of it, or a name one typo away. */
export function closestComponents(query: string, limit = 3): ComponentEntry[] {
  const tokens = queryTokens(query);
  return index
    .map((item, order) => {
      let score = 0;
      for (const token of tokens) {
        const s = tokenScore(token, item);
        if (s) score += s;
        else if (token.length > 3) {
          const max = token.length > 6 ? 2 : 1;
          if (item.nameWords.some((w) => distance(token, w, max) <= max)) score += 5;
        }
      }
      return { item, order, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, limit)
    .map((r) => r.item.entry);
}

/** Splits a label into matched and unmatched runs, for highlighting. */
export function splitMatches(text: string, query: string): { text: string; match: boolean }[] {
  const tokens = queryTokens(query).map(stem).filter((t) => t.length > 1 || query.trim().length === 1);
  if (!tokens.length) return [{ text, match: false }];
  const lower = text.toLowerCase();
  const hit = new Array<boolean>(text.length).fill(false);
  for (const token of tokens) {
    for (let at = lower.indexOf(token); at !== -1; at = lower.indexOf(token, at + token.length)) hit.fill(true, at, at + token.length);
  }
  const parts: { text: string; match: boolean }[] = [];
  for (let i = 0; i < text.length; i++) {
    const last = parts[parts.length - 1];
    if (last && last.match === hit[i]) last.text += text[i];
    else parts.push({ text: text[i], match: hit[i] });
  }
  return parts;
}

/** The order the catalog opens in: the pieces that show what the library can do come first. */
const FEATURED = [
  "street-poster-wall",
  "card-wallet",
  "ascii-koi-pond",
  "clothesline-cards",
  "glyph-map-card",
  "wallet-agent-chat",
  "foil-ticket-reel",
  "engraved-hero",
  "halftone-bloom",
  "dynamic-island",
  "market-card",
  "ring-reel",
  "coin-drop-bank",
  "crt-terminal",
  "dither-year-landscape",
  "token-swap-widget",
  "retro-desktop-hero",
  "material-mascot",
  "island-nav",
  "ink-swell-headline",
  "hold-to-confirm-button",
  "dithered-object",
  "liquid-glass-overlay",
  "notch-datetime-picker",
];

/** Featured first, then one from each category in turn, so a page of results is never all one thing. */
export const featuredOrder: ReadonlyMap<string, number> = (() => {
  const order = new Map<string, number>();
  for (const slug of FEATURED) order.set(slug, order.size);
  const queues = new Map<CategoryId, ComponentEntry[]>(categories.map((c) => [c.id, readyComponents.filter((r) => r.category === c.id && !order.has(r.slug))]));
  for (let left = true; left; ) {
    left = false;
    for (const queue of queues.values()) {
      const entry = queue.shift();
      if (entry) {
        order.set(entry.slug, order.size);
        left = true;
      }
    }
  }
  return order;
})();
