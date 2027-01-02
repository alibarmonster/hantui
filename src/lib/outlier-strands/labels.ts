/**
 * Where the text of a strand chart goes: score tags that never overlap, the card of the
 * drifting strand, the card of a picked one and the labels of the time scale. No DOM; widths
 * are estimated from the monospace text.
 */

import { formatScore, scoreAt, type StrandData } from "@/lib/outlier-strands/data";
import { arcAt, overlaps, placeFanTags, pointAt, ROOT_GAP, type Rect, type StrandLayout } from "@/lib/outlier-strands/geometry";

/** Width of one character of the 11 px monospace labels. */
const CHAR = 6.7;

const clamp = (v: number, low: number, high: number) => Math.min(Math.max(v, low), Math.max(low, high));

export interface StrandCard extends Rect {
  /** Body text of the card. */
  lines: string[];
}

export interface StrandLabels {
  /** Score tags; `strand` is a position in `layout.strands`. */
  tags: (Rect & { strand: number })[];
  /** Time labels: period index and the point the pill is placed at (left edge, middle). */
  pills: { index: number; x: number; y: number }[];
  /** The card of the drifting strand. */
  alert: StrandCard | null;
  /** The card of another picked strand. */
  card: Rect | null;
  /** Position of the picked strand in `layout.strands`, or -1. */
  activeStrand: number;
}

const CARD_WIDTH = 204;

const bodyLines = (note: string, recovered: boolean) => (recovered ? ["Back with the others"] : note.split("\n").filter(Boolean).slice(0, 2));

/** Height of the drifting strand's card, which the rows layout keeps free under its plot. */
export function alertCardHeight(note: string, recovered: boolean, extra = 0): number {
  const rows = bodyLines(note, recovered).reduce((sum, line) => sum + Math.max(1, Math.ceil((line.length * CHAR) / (CARD_WIDTH - 20))), extra);
  return 28 + (rows ? rows * 16 + 12 : 0);
}

function alertCard(layout: StrandLayout, note: string, recovered: boolean): StrandCard | null {
  const strand = layout.strands.find((s) => s.alert);
  if (!strand) return null;
  const w = CARD_WIDTH;
  const lines = bodyLines(note, recovered);
  const h = alertCardHeight(note, recovered);
  // Flat rows have no room to spare: the card sits under the time scale.
  if (layout.mode === "rows") return { x: layout.left, y: layout.root.y + 40, w, h, lines };
  // At the strand's end, where it stopped.
  const at = pointAt(strand, strand.length);
  const x = clamp(at.x - 22, layout.left + 4, layout.width - w - 6);
  const y = clamp(at.y - h - 9, 6, layout.height - h - 6);
  return { x, y, w, h, lines };
}

/** A place for the card of a picked strand, clear of the alert card. */
function pickCard(layout: StrandLayout, index: number, name: string, blocked: Rect | null): Rect | null {
  const strand = layout.strands[index];
  if (!strand || strand.alert) return null;
  const fan = layout.mode === "fan";
  const w = clamp(name.length * 7.4 + 24, 148, layout.width - 12);
  const h = 48;
  let rect: Rect | null = null;
  for (const t of fan ? [0.66, 0.5, 0.82, 0.36, 0.24] : [0.62, 0.35, 0.8, 0.15]) {
    const at = pointAt(strand, arcAt(strand, t));
    const x = clamp(fan ? at.x + (at.x > layout.root.x ? 10 : -w - 10) : at.x, layout.left + 4, layout.width - w - 6);
    const y = clamp(fan ? at.y - h / 2 : at.y > h + 16 ? at.y - h - 8 : at.y + 10, 6, layout.height - h - 6);
    rect = { x, y, w, h };
    if (!blocked || !overlaps(rect, blocked, 6)) break;
  }
  return rect;
}

export function arrangeLabels(layout: StrandLayout | null, data: StrandData, options: { marker: number; recovered: boolean; active: string | null }): StrandLabels {
  const { marker, recovered, active } = options;
  if (!layout) return { tags: [], pills: [], alert: null, card: null, activeStrand: -1 };
  const { width, height, left, mode } = layout;
  const drifting = data.items[data.outlier];
  const alert = drifting ? alertCard(layout, drifting.note, recovered) : null;
  const activeStrand = active === null ? -1 : layout.strands.findIndex((s) => data.items[s.item].id === active);
  const card = activeStrand >= 0 ? pickCard(layout, activeStrand, data.items[layout.strands[activeStrand].item].name, alert) : null;

  // Beside some strands of the fan, at the end of every calm row.
  const tagWidth = Math.max(3, ...data.items.map((item) => formatScore(scoreAt(item, marker), data.decimals).length)) * CHAR + 12;
  const tags: StrandLabels["tags"] = [];
  if (mode === "fan") {
    const blocked: Rect[] = [...(alert ? [alert] : []), { x: 0, y: 0, w: left, h: height }];
    // No tag sits on the drifting strand.
    const drift = layout.strands.find((strand) => strand.alert);
    if (drift) for (let k = 0; k < drift.xs.length; k += 3) blocked.push({ x: drift.xs[k] - 3, y: drift.ys[k] - 3, w: 6, h: 6 });
    const limit = Math.min(20, Math.max(1, Math.round(layout.strands.length * 0.5)));
    placeFanTags(layout, { w: tagWidth, h: 19 }, blocked, limit).forEach((rect, strand) => tags.push({ ...rect, strand }));
  } else {
    layout.strands.forEach((strand, s) => {
      if (strand.alert) return;
      const end = pointAt(strand, strand.length);
      const rect = { x: width - tagWidth - 4, y: end.y - 9, w: tagWidth, h: 18, strand: s };
      if (!tags.some((other) => overlaps(other, rect, 0.5)) && !(alert && overlaps(alert, rect, 2))) tags.push(rect);
    });
  }

  // The marked period first, then the latest ones, skipping any that would crowd a neighbor.
  const pills: StrandLabels["pills"] = [];
  const steps = data.steps;
  const order = [marker, ...Array.from({ length: steps }, (_, i) => steps - 1 - i).filter((i) => i !== marker)];
  for (const index of order) {
    const t = steps > 1 ? index / (steps - 1) : 1;
    const x = mode === "fan" ? 8 : clamp(left + t * layout.rx - 22, 2, width - 48);
    const y = mode === "fan" ? clamp(layout.root.y - layout.ry * (ROOT_GAP + (1 - ROOT_GAP) * t), 20, height - 22) : layout.root.y + 20;
    if (!pills.some((p) => (mode === "fan" ? Math.abs(p.y - y) < 32 : Math.abs(p.x - x) < 50))) pills.push({ index, x, y });
  }
  pills.sort((a, b) => a.index - b.index);
  return { tags, pills, alert, card, activeStrand };
}
