/**
 * Cleans the series of a strand chart: lines them up on the periods, fills the holes, finds the
 * one that dropped the most and answers "what was it then". No DOM.
 */

export interface StrandSeries {
  /** Stable key. */
  id: string;
  /** Name in the tag, the card and the list. */
  name: string;
  /** One value per period, oldest first. A shorter list ends at the latest period. */
  values: number[];
  /** The score today. */
  score: number;
  /** Why it matters, shown on the card of the drifting strand. Up to two lines split by "\n". */
  note?: string;
}

export interface StrandItem {
  id: string;
  name: string;
  note: string;
  /** One value per period, or NaN throughout when nothing is known. */
  values: number[];
  /** Today's score, or NaN. */
  score: number;
}

export interface StrandData {
  items: StrandItem[];
  /** Index of the drifting item, or -1. */
  outlier: number;
  /** Number of periods, at least 1. */
  steps: number;
  /** Range of all values, never 0. */
  span: number;
  /** Decimals the scores are written with. */
  decimals: number;
}

export const MAX_STRANDS = 60;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

function align(raw: readonly number[], steps: number, score: number): number[] {
  const offset = steps - raw.length;
  const values = Array.from({ length: steps }, (_, i) => {
    const v = raw[i - offset];
    return Number.isFinite(v) ? v : Number.NaN;
  });
  const known = values.flatMap((v, i) => (Number.isNaN(v) ? [] : [i]));
  if (!known.length) return values.fill(Number.isFinite(score) ? score : Number.NaN);
  return values.map((v, i) => {
    if (!Number.isNaN(v)) return v;
    const after = known.find((k) => k > i);
    let before: number | undefined;
    for (const k of known) if (k < i) before = k;
    if (before === undefined) return values[after as number];
    if (after === undefined) return values[before];
    return values[before] + ((values[after] - values[before]) * (i - before)) / (after - before);
  });
}

/** First value minus last: how far an item has fallen. */
export const dropOf = (item: StrandItem) => {
  const drop = item.values[0] - item.values[item.values.length - 1];
  return Number.isFinite(drop) ? drop : 0;
};

export function prepareStrands(series: readonly StrandSeries[], periods: readonly string[], outlierId?: string): StrandData {
  const steps = Math.max(1, periods.length || Math.max(0, ...series.map((s) => s.values.length)));
  let items: StrandItem[] = series.map((s) => {
    const values = align(s.values, steps, s.score);
    return { id: s.id, name: s.name, note: s.note ?? "", values, score: Number.isFinite(s.score) ? s.score : values[steps - 1] };
  });

  let outlier = items.findIndex((item) => item.id === outlierId);
  if (outlier < 0) {
    let most = 1e-9;
    items.forEach((item, i) => {
      if (dropOf(item) > most) {
        most = dropOf(item);
        outlier = i;
      }
    });
  }
  if (items.length > MAX_STRANDS) {
    const kept = items.slice(0, MAX_STRANDS);
    if (outlier >= MAX_STRANDS) {
      kept[MAX_STRANDS - 1] = items[outlier];
      outlier = MAX_STRANDS - 1;
    }
    items = kept;
  }

  let low = Infinity;
  let high = -Infinity;
  let small = true;
  let whole = true;
  for (const item of items) {
    for (const v of [...item.values, item.score]) {
      if (!Number.isFinite(v)) continue;
      low = Math.min(low, v);
      high = Math.max(high, v);
      if (Math.abs(v) > 1) small = false;
      if (!Number.isInteger(v)) whole = false;
    }
  }
  return { items, outlier, steps, span: high > low ? high - low : 1, decimals: whole ? 0 : small ? 2 : 1 };
}

/** The value at a moment from 0 (first period) to 1 (latest), on a curve that never overshoots. */
export function valueAt(item: StrandItem, t: number): number {
  const { values } = item;
  const last = values.length - 1;
  if (last <= 0) return values[0];
  const x = clamp01(t) * last;
  const i = Math.min(Math.floor(x), last - 1);
  const p = clamp01(x - i);
  const step = (k: number) => values[k + 1] - values[k];
  const slope = (k: number) => {
    if (k <= 0) return step(0);
    if (k >= last) return step(last - 1);
    const a = step(k - 1);
    const b = step(k);
    return a * b > 0 ? (2 * a * b) / (a + b) : 0;
  };
  const p2 = p * p;
  const p3 = p2 * p;
  return (2 * p3 - 3 * p2 + 1) * values[i] + (p3 - 2 * p2 + p) * slope(i) + (3 * p2 - 2 * p3) * values[i + 1] + (p3 - p2) * slope(i + 1);
}

export function formatScore(value: number, decimals: number): string {
  return Number.isFinite(value) ? value.toFixed(decimals) : "n/a";
}

/** The score at a period: today's score for the latest one. */
export const scoreAt = (item: StrandItem, index: number) => (index >= item.values.length - 1 ? item.score : item.values[Math.max(0, index)]);

/** "down 0.31", "up 4" or "steady", since the first period. */
export function trendOf(item: StrandItem, index: number, decimals: number): string {
  const change = scoreAt(item, index) - item.values[0];
  if (!Number.isFinite(change)) return "no trend";
  const amount = Math.abs(change).toFixed(decimals);
  if (Number(amount) === 0) return "steady";
  return `${change < 0 ? "down" : "up"} ${amount}`;
}
