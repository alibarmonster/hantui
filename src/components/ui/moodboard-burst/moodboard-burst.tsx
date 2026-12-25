"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { duration, ease } from "@/lib/motion";
import { createRandom } from "@/lib/random";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ public types */

/** One card orbiting the center title inside a moodboard. */
export interface MoodboardImage {
  /** Stable identifier for this item within its mood. */
  id: string;
  /** Image URL rendered when `node` is not provided. */
  src?: string;
  /** Custom visual node (CSS/SVG study or paused shader). Takes precedence over `src`. */
  node?: ReactNode;
  /** Accessible description for the image button and expanded view. */
  alt: string;
  /** Intrinsic width used for aspect ratio and constellation sizing. */
  width: number;
  /** Intrinsic height used for aspect ratio and constellation sizing. */
  height: number;
  /** Optional caption shown on hover/focus and in the expanded view. */
  caption?: string;
}

/** One mood constellation with a centered title and orbiting items. */
export interface MoodboardMood {
  /** Stable identifier for this mood. */
  id: string;
  /** Centered display title and bottom-left active label. */
  title: string;
  /** Items radiating around the title. Mobile viewports (<640 px) display up to 6. */
  images: MoodboardImage[];
}

/** Props for `MoodboardBurst`. */
export interface MoodboardBurstProps {
  /** Moods users can switch between. @default three built-in study moods */
  moods?: MoodboardMood[];
  /** Controlled active mood id. */
  moodId?: string;
  /** Initial mood id when uncontrolled. @default first mood's id */
  defaultMoodId?: string;
  /** Called when the user selects a different mood. */
  onMoodChange?: (moodId: string) => void;
  /** Optional control rendered in the top-right corner. */
  action?: ReactNode;
  /** Optional brand mark or label rendered in the top-left corner. */
  brand?: ReactNode;
  /** Allow dragging cards and panning the canvas. @default true */
  draggable?: boolean;
  /** Allow Ctrl+wheel and two-finger pinch zooming between 0.6× and 2×. @default true */
  zoom?: boolean;
  /** Seed for deterministic ring placement and idle float phases. @default 251 */
  seed?: number | string;
  /** Classes merged onto the outer frame. */
  className?: string;
}

/* ------------------------------------------------------------------ built-in study plates */

type StudyKind =
  | "orb-grid" | "horizon-bars" | "stadium-dots" | "ribbon-stack" | "fluted-slice"
  | "split-bloom" | "mini-matrix" | "soft-spheres" | "prism-bars" | "mist-wash";

type StudyPalette = readonly [bg: string, c1: string, c2: string, c3: string, c4: string];

function StudyPlate({ kind, p: [bg, c1, c2, c3, c4] }: { kind: StudyKind; p: StudyPalette }) {
  switch (kind) {
    case "orb-grid": {
      const orbs = [c1, c2, c3, c4, c2, c1, c4, c3, c3, c4, c1, c2];
      return (
        <div className="grid size-full grid-cols-3 grid-rows-4 gap-[9%] p-[10%]" style={{ background: bg }}>
          {orbs.map((col, i) => (
            <span key={i} className="rounded-full" style={{ background: `radial-gradient(circle at 34% 32%, ${col}, ${orbs[(i + 2) % 12]} 72%, ${c4}55 100%)` }} />
          ))}
        </div>
      );
    }
    case "horizon-bars":
      return (
        <div className="flex size-full flex-col justify-between overflow-hidden" style={{ background: `linear-gradient(180deg, ${bg} 0%, ${c4} 100%)` }}>
          <div className="h-[46%] w-full" style={{ background: `radial-gradient(circle at 50% 92%, ${c1} 0%, ${c2} 42%, transparent 72%)` }} />
          <div className="h-[22%] w-full" style={{ backgroundImage: `repeating-linear-gradient(90deg, ${c4}55 0 2px, transparent 2px 5px), linear-gradient(90deg, ${c3}, ${c1}, ${c2})` }} />
          <div className="h-[18%] w-full" style={{ background: `linear-gradient(180deg, ${c2} 0%, ${c1} 55%, ${bg} 100%)` }} />
        </div>
      );
    case "stadium-dots":
      return (
        <div className="grid size-full place-items-center p-[8%]" style={{ background: bg }}>
          <div className="relative size-full rounded-[44%/50%]" style={{ background: c4, border: `1px solid ${c3}22` }}>
            <span className="absolute top-[16%] left-[14%] size-[28%] rounded-full" style={{ background: `radial-gradient(circle, ${c1} 28%, ${c2} 66%, transparent 74%)` }} />
            <span className="absolute top-[20%] right-[16%] size-[24%] rounded-full" style={{ background: `radial-gradient(circle, ${c2} 0%, ${c3} 65%, transparent 74%)` }} />
            <span className="absolute bottom-[14%] left-[22%] h-[22%] w-[44%] rounded-full" style={{ background: `linear-gradient(90deg, ${c1}, ${c2}, ${c3})` }} />
            <svg viewBox="0 0 100 100" aria-hidden="true" className="absolute inset-0 size-full">
              <circle cx="62" cy="54" r="18" fill="none" stroke={c3} strokeOpacity="0.32" strokeDasharray="1.5 3.5" />
              <circle cx="30" cy="58" r="2.6" fill={c1} />
              <circle cx="72" cy="70" r="3" fill={c2} />
              <circle cx="52" cy="24" r="2.2" fill={c3} />
            </svg>
          </div>
        </div>
      );
    case "ribbon-stack": {
      const pairs = [[c1, c2], [c3, c4], [c2, c1], [c4, c2], [c1, c3], [c3, c1]];
      return (
        <div className="flex size-full flex-col justify-between p-[11%]" style={{ background: bg }}>
          {pairs.map(([a, b], i) => (
            <span key={i} className="h-[13%] w-full rounded-full" style={{ backgroundImage: `repeating-radial-gradient(circle at 0% 50%, rgba(255,255,255,0.22) 0 10px, transparent 10px 18px), linear-gradient(90deg, ${a}, ${b})` }} />
          ))}
        </div>
      );
    }
    case "fluted-slice":
      return (
        <div className="relative size-full overflow-hidden" style={{ backgroundColor: bg, backgroundImage: `radial-gradient(ellipse 90% 42% at 50% 48%, ${c1} 0%, ${c2} 44%, transparent 74%), radial-gradient(ellipse 84% 26% at 50% 18%, ${c3} 0%, transparent 72%), radial-gradient(ellipse 84% 28% at 50% 82%, ${c4} 0%, transparent 72%)` }}>
          <div className="absolute inset-0" style={{ backgroundImage: "repeating-linear-gradient(0deg, rgba(255,255,255,0.24) 0px, rgba(255,255,255,0.04) 4px, rgba(0,0,0,0.42) 10px, rgba(0,0,0,0.12) 12px)" }} />
        </div>
      );
    case "split-bloom":
      return (
        <div className="grid size-full grid-cols-2 overflow-hidden" style={{ background: bg }}>
          <div style={{ background: `linear-gradient(180deg, ${c1} 0%, ${c2} 62%, ${c3} 100%)` }} />
          <div style={{ backgroundColor: bg, backgroundImage: `repeating-linear-gradient(90deg, rgba(0,0,0,0.28) 0 1.5px, transparent 1.5px 4px), radial-gradient(ellipse 100% 46% at 72% 52%, ${c1} 0%, ${c2} 48%, transparent 76%)` }} />
        </div>
      );
    case "mini-matrix": {
      const cells = [c1, c2, c3, c4, c3, c1, c4, c2, c2, c4, c1, c3, c4, c3, c2, c1];
      return (
        <div className="grid size-full grid-cols-4 grid-rows-4 gap-[7%] p-[9%]" style={{ background: bg }}>
          {cells.map((col, i) => (
            <span key={i} className="grid place-items-center rounded-[18%]" style={{ background: "rgba(255,255,255,0.52)" }}>
              <span className="size-[72%] rounded-full" style={{ background: `radial-gradient(circle at 38% 36%, ${col}, ${cells[(i + 3) % 16]} 76%, transparent 100%)` }} />
            </span>
          ))}
        </div>
      );
    }
    case "soft-spheres":
      return (
        <div className="relative size-full overflow-hidden" style={{ background: bg }}>
          <span className="absolute -top-[4%] right-[4%] size-[54%] rounded-full opacity-90" style={{ background: `radial-gradient(circle at 36% 36%, ${c1}, ${c2} 76%, transparent 100%)` }} />
          <span className="absolute top-[22%] left-[4%] size-[52%] rounded-full opacity-92" style={{ background: `radial-gradient(circle at 60% 34%, ${c3}, ${c4} 78%, transparent 100%)` }} />
          <span className="absolute right-[2%] bottom-[16%] size-[48%] rounded-full opacity-88" style={{ background: `radial-gradient(circle at 34% 62%, ${c3}, ${c1} 80%, transparent 100%)` }} />
          <span className="absolute -bottom-[6%] left-[6%] size-[46%] rounded-full opacity-85" style={{ background: `radial-gradient(circle at 46% 36%, ${c2}, ${c4} 82%, transparent 100%)` }} />
        </div>
      );
    case "prism-bars":
      return (
        <div className="relative size-full overflow-hidden" style={{ background: bg }}>
          <div className="absolute inset-x-[18%] top-[10%] h-[36%]" style={{ backgroundImage: `repeating-linear-gradient(90deg, transparent 0 3px, ${bg} 3px 5px), linear-gradient(180deg, ${c1}, ${c2}, ${c3})`, clipPath: "polygon(0 0, 100% 0, 100% 82%, 56% 82%, 56% 100%, 44% 100%, 44% 82%, 0 82%)" }} />
          <div className="absolute inset-x-[14%] bottom-[12%] h-[36%]" style={{ backgroundImage: `repeating-linear-gradient(90deg, transparent 0 3px, ${bg} 3px 5px), linear-gradient(180deg, ${c2}, ${c3}, ${c4})`, clipPath: "polygon(42% 0, 58% 0, 58% 26%, 94% 72%, 94% 100%, 6% 100%, 6% 72%, 42% 26%)" }} />
        </div>
      );
    default:
      return (
        <div className="flex size-full flex-col justify-end overflow-hidden p-[8%]" style={{ backgroundColor: bg, backgroundImage: `radial-gradient(ellipse 96% 88% at 72% 48%, ${c1} 0%, ${c2} 42%, transparent 74%), radial-gradient(ellipse 72% 62% at 24% 26%, ${c3} 0%, transparent 70%)` }}>
          <span className="h-px w-full" style={{ background: `${c4}55` }} />
        </div>
      );
  }
}

const study = (id: string, alt: string, caption: string, width: number, height: number, kind: StudyKind, p: StudyPalette): MoodboardImage => ({
  id, alt, caption, width, height, node: <StudyPlate kind={kind} p={p} />,
});

const DEFAULT_MOODS: MoodboardMood[] = [
  {
    id: "warm-static",
    title: "Warm Static",
    images: [
      study("ws-1", "Vertical orb chart in coral, cobalt and gold", "Orb cadence 01", 180, 270, "orb-grid", ["#f6f5f2", "#f16f4f", "#3b56d9", "#f0b429", "#b66898"]),
      study("ws-2", "Horizontal heat bands on pale stone", "Thermal horizon", 220, 260, "horizon-bars", ["#d9dad8", "#ff4f37", "#ff1f6d", "#b4d424", "#1c1a21"]),
      study("ws-3", "Rounded palette tray with glowing discs", "Chromatic wells", 260, 180, "stadium-dots", ["#f7f5f0", "#ff6b35", "#22d37c", "#252932", "#eceae3"]),
      study("ws-4", "Stacked gradient ribbons on bright paper", "Band study 04", 200, 250, "ribbon-stack", ["#f8f8f5", "#2dd4bf", "#facc15", "#ec4899", "#3b1d5e"]),
      study("ws-5", "Ribbed blue and coral prism column", "Slice refraction", 180, 280, "fluted-slice", ["#0d1018", "#fb923c", "#38bdf8", "#2563eb", "#c084fc"]),
      study("ws-6", "Split panel of violet wash and ribbed magenta", "Dual signal", 270, 190, "split-bloom", ["#27272e", "#e842f5", "#7c3aed", "#f6b47e", "#1f2026"]),
      study("ws-7", "Grid of sixteen pastel gradient spheres", "Swatch matrix", 210, 210, "mini-matrix", ["#f2f1ec", "#22b8cf", "#f59f00", "#d6336c", "#4c6ef5"]),
      study("ws-8", "Overlapping coral and periwinkle spheres", "Soft triad", 200, 260, "soft-spheres", ["#eceff7", "#ff7a59", "#6b78d6", "#f6b7a3", "#8fa4e6"]),
      study("ws-9", "Geometric cyan and emerald prism study", "Vertical split", 190, 250, "prism-bars", ["#f3f1ea", "#0f766e", "#38bdf8", "#65a30d", "#312e81"]),
      study("ws-10", "Blurred tangerine cloud fading into pale grey", "Afterimage wash", 270, 180, "mist-wash", ["#d5dfe0", "#ff6b45", "#fb923c", "#e8eff0", "#3f2f2b"]),
    ],
  },
  {
    id: "slow-water",
    title: "Slow Water",
    images: [
      study("sw-1", "Overlapping sea glass and indigo spheres", "Tidal overlap", 200, 260, "soft-spheres", ["#edf4f7", "#0ea5e9", "#312e81", "#99f6e4", "#60a5fa"]),
      study("sw-2", "Split slate panel with cyan refraction", "Harbor frequency", 260, 190, "split-bloom", ["#17202b", "#38bdf8", "#0f766e", "#bae6fd", "#0f172a"]),
      study("sw-3", "Sixteen cool mineral dot studies", "Bathymetry grid", 210, 210, "mini-matrix", ["#eef2f5", "#0284c7", "#14b8a6", "#475569", "#6366f1"]),
      study("sw-4", "Stacked lagoon and chalk ribbons", "Depth layers", 185, 275, "ribbon-stack", ["#f4f7f8", "#0369a1", "#5eead4", "#1e293b", "#93c5fd"]),
      study("sw-5", "Mist gradient drifting from slate to aqua", "Low swell", 270, 185, "mist-wash", ["#dbe7ec", "#0284c7", "#38bdf8", "#f1f5f9", "#0f172a"]),
      study("sw-6", "Dark fluted reflection in teal and cobalt", "Pier glass", 200, 250, "fluted-slice", ["#09131d", "#2dd4bf", "#0ea5e9", "#4338ca", "#93c5fd"]),
      study("sw-7", "Rounded tray with seafoam and navy discs", "Buoy notes", 240, 200, "stadium-dots", ["#f0f4f5", "#0ea5e9", "#14b8a6", "#1e293b", "#e2eaee"]),
      study("sw-8", "Vertical prism cut in cool blue and moss", "Rain line", 190, 265, "prism-bars", ["#eff3f4", "#1d4ed8", "#06b6d4", "#0f766e", "#334155"]),
      study("sw-9", "Horizontal slate bands with pale blue glow", "Night tide", 250, 185, "horizon-bars", ["#cbd5e1", "#0ea5e9", "#1e3a8a", "#5eead4", "#0f172a"]),
    ],
  },
  {
    id: "paper-noon",
    title: "Paper Noon",
    images: [
      study("pn-1", "Warm stone matrix of ochre and clay dots", "Pigment chart", 200, 260, "orb-grid", ["#f7f3eb", "#c2410c", "#ca8a04", "#65a30d", "#57534e"]),
      study("pn-2", "Soft cream and terracotta sunlit wash", "Plaster wall", 260, 185, "mist-wash", ["#ece5d8", "#d97706", "#c2410c", "#faf7f2", "#292524"]),
      study("pn-3", "Grid of sage, rust and sand discs", "Kiln samples", 215, 215, "mini-matrix", ["#f3efe7", "#b45309", "#6b705c", "#9a3412", "#a8a29e"]),
      study("pn-4", "Ribbed amber and olive glass slices", "Shutter noon", 190, 265, "fluted-slice", ["#1c1917", "#f59e0b", "#d97706", "#84a98c", "#e7e5e4"]),
      study("pn-5", "Stacked paper strips in sand, sage and clay", "Fold study", 255, 195, "ribbon-stack", ["#f8f5ef", "#b45309", "#d6ccc2", "#588157", "#9c6644"]),
      study("pn-6", "Overlapping blush, sage and stone spheres", "Chalk shadows", 205, 255, "soft-spheres", ["#f4f0e8", "#e07a5f", "#81b29a", "#f2cc8f", "#3d405b"]),
      study("pn-7", "Dual ochre and charcoal print panel", "Press proof", 260, 190, "split-bloom", ["#292524", "#f59e0b", "#c2410c", "#e7e5e4", "#1c1917"]),
      study("pn-8", "Rounded specimen tray in linen and umber", "Ink wells", 210, 210, "stadium-dots", ["#f6f2ea", "#c2410c", "#588157", "#292524", "#e9e3d5"]),
    ],
  },
];

/* ------------------------------------------------------------------ geometry & layout */

interface LayoutItem { image: MoodboardImage; x: number; y: number; w: number; h: number; floatPhase: number; order: number; }
interface CardMotion { progress: number; dragX: number; dragY: number; nudgeX: number; nudgeY: number; scale: number; renderedX: number; renderedY: number; renderedW: number; renderedH: number; }

const DOT_PITCH = 43;
const TOP_SAFE = 68;
const BOTTOM_SAFE = 72;
const TITLE_CLEAR = 28; // 24 px clear + 4 px idle float cushion
const FLOAT_AMP = 4;
const BURST_ITEM_MS = 380;
const BURST_STAGGER_MS = 40;
const EXIT_MS = 280;
const MIN_ZOOM = 0.6;
const MAX_ZOOM = 2.0;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const easeOutCubic = (t: number) => 1 - (1 - clamp(t, 0, 1)) ** 3;
const easeInCubic = (t: number) => clamp(t, 0, 1) ** 3;

/** Exact intersection of the ray from title center (0, 0) to card center with the card's nearest edge. */
function nearestEdgePoint(cx: number, cy: number, w: number, h: number) {
  const hw = w / 2;
  const hh = h / 2;
  const adx = Math.abs(cx);
  const ady = Math.abs(cy);
  if (adx <= hw && ady <= hh) return { x: cx, y: cy };
  const t = Math.min(adx > 1e-4 ? hw / adx : Infinity, ady > 1e-4 ? hh / ady : Infinity);
  return { x: cx - cx * t, y: cy - cy * t };
}

/** Keeps the canvas within reach, so a long drag never loses the board. */
function clampPan(view: { panX: number; panY: number; zoom: number }, width: number, height: number) {
  const reach = Math.max(1, view.zoom);
  const maxX = Math.max(width * 0.6, 360) * reach;
  const maxY = Math.max(height * 0.6, 320) * reach;
  view.panX = clamp(view.panX, -maxX, maxX);
  view.panY = clamp(view.panY, -maxY, maxY);
}

function usableBounds(width: number, height: number) {
  const isMobile = width < 640;
  const side = isMobile ? 16 : 32;
  return { isMobile, minX: -width / 2 + side, maxX: width / 2 - side, minY: -height / 2 + TOP_SAFE, maxY: height / 2 - BOTTOM_SAFE };
}

function computeLayout(images: MoodboardImage[], width: number, height: number, title: string, seed: number | string): LayoutItem[] {
  const { isMobile, minX, maxX, minY, maxY } = usableBounds(width, height);
  const visible = isMobile ? images.slice(0, 6) : images;
  const n = visible.length;
  if (!n) return [];

  const usableW = Math.max(120, maxX - minX);
  const usableH = Math.max(180, maxY - minY);
  const centerY = (minY + maxY) / 2;
  const fontSize = clamp(width * 0.036, 26, 44);
  const estTitleW = Math.max(120, title.length * fontSize * 0.62 + 30);
  const estTitleH = fontSize * 1.25;
  const tx = estTitleW / 2 + TITLE_CLEAR;
  const ty = estTitleH / 2 + TITLE_CLEAR;
  const gap = isMobile ? 12 : 20;
  const narrowSides = usableW < tx * 2 + 185;

  const solve = (scaleFactor: number) => {
    const rng = createRandom(`${seed}:${title}:${n}`);
    const base = (isMobile ? clamp(Math.min(usableW * 0.255, usableH * 0.175), 72, 96) : clamp(Math.min(usableW * 0.122, usableH * 0.222), 92, 152)) * scaleFactor;
    const startAngle = -Math.PI * 0.78 + (rng.next() - 0.5) * 0.2;
    const upperN = Math.ceil(n / 2);
    const lowerN = n - upperN;

    const placed = visible.map((image, i) => {
      const aspect = clamp(image.width / Math.max(1, image.height), 0.58, 1.9);
      const target = base * (0.92 + rng.next() * 0.16);
      let w = target * Math.sqrt(aspect);
      let h = target / Math.sqrt(aspect);
      const maxW = usableW * (isMobile ? 0.31 : 0.2);
      const maxH = usableH * (isMobile ? 0.26 : 0.34);
      if (w > maxW) { const r = maxW / w; w *= r; h *= r; }
      if (h > maxH) { const r = maxH / h; w *= r; h *= r; }

      let px = 0;
      let py = 0;
      if (narrowSides) {
        const isUpper = i < upperN;
        const halfCount = isUpper ? upperN : lowerN;
        const t = halfCount === 1 ? 0.5 : (isUpper ? i : i - upperN) / (halfCount - 1);
        const xSpan = usableW - w - 6;
        px = isUpper ? -xSpan / 2 + t * xSpan : xSpan / 2 - t * xSpan;
        const lo = ty + h / 2 + 4;
        const hi = (isUpper ? centerY - minY : maxY - centerY) - h / 2 - 4;
        const frac = clamp(0.24 + 0.54 * (1 - Math.abs(t - 0.5) * 1.4) + (rng.next() - 0.5) * 0.2, 0.08, 0.94);
        py = (isUpper ? -1 : 1) * (hi < lo ? lo : lo + frac * (hi - lo)) + centerY * 0.25;
      } else {
        const a = startAngle + (i / n) * Math.PI * 2 + (rng.next() - 0.5) * (n <= 10 ? 0.16 : 0.1);
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const rx = (usableW - w) * 0.36;
        const ry = (usableH - h) * 0.38;
        const jr = 0.86 + rng.next() * 0.28;
        let dx = ca * rx * jr;
        let dy = sa * ry * jr;
        if (Math.abs(dx) < tx + w / 2 && Math.abs(dy) < ty + h / 2) {
          const push = Math.min((tx + w / 2 + 18) / Math.max(Math.abs(ca), 0.15), (ty + h / 2 + 18) / Math.max(Math.abs(sa), 0.15)) / Math.max(1, Math.hypot(ca * rx, sa * ry));
          dx = ca * rx * Math.max(1.05, push);
          dy = sa * ry * Math.max(1.05, push);
        }
        px = dx;
        py = centerY + dy;
      }

      return { image, x: clamp(px, minX + w / 2, maxX - w / 2), y: clamp(py, minY + h / 2, maxY - h / 2), w, h, floatPhase: rng.next() * Math.PI * 2 };
    });

    for (let iter = 0; iter < 96; iter++) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const a = placed[i];
          const b = placed[j];
          const ox = (a.w + b.w) / 2 + gap - Math.abs(b.x - a.x);
          const oy = (a.h + b.h) / 2 + gap - Math.abs(b.y - a.y);
          if (ox > 0 && oy > 0) { if (ox < oy) { const s = (b.x >= a.x ? 1 : -1) * ox * 0.52; a.x -= s; b.x += s; } else { const s = (b.y >= a.y ? 1 : -1) * oy * 0.52; a.y -= s; b.y += s; } }
        }
      }
      for (const a of placed) {
        const ox = tx + a.w / 2 - Math.abs(a.x);
        const oy = ty + a.h / 2 - Math.abs(a.y);
        if (ox > 0 && oy > 0) { if (ox < oy && !narrowSides) a.x += (a.x >= 0 ? 1 : -1) * (ox + 1); else a.y += (a.y >= 0 ? 1 : -1) * (oy + 1); }
        a.x = clamp(a.x, minX + a.w / 2, maxX - a.w / 2);
        a.y = clamp(a.y, minY + a.h / 2, maxY - a.h / 2);
      }
    }

    let minPair = Infinity;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = placed[i];
        const b = placed[j];
        const ox = (a.w + b.w) / 2 - Math.abs(a.x - b.x);
        const oy = (a.h + b.h) / 2 - Math.abs(a.y - b.y);
        minPair = Math.min(minPair, ox > 0 && oy > 0 ? -Math.min(ox, oy) : Math.hypot(Math.max(-ox, 0), Math.max(-oy, 0)));
      }
    }
    let minTitle = Infinity;
    for (const a of placed) {
      const ox = a.w / 2 + estTitleW / 2 - Math.abs(a.x);
      const oy = a.h / 2 + estTitleH / 2 - Math.abs(a.y);
      minTitle = Math.min(minTitle, ox > 0 && oy > 0 ? -Math.min(ox, oy) : Math.max(-ox, -oy));
    }
    return { placed, ok: minPair >= 4 && minTitle >= TITLE_CLEAR };
  };

  let scale = 1;
  let res = solve(scale);
  for (let r = 0; r < 7 && !res.ok; r++) {
    scale *= 0.9;
    res = solve(scale);
  }

  const twoPi = Math.PI * 2;
  return [...res.placed]
    .sort((a, b) => ((Math.atan2(a.y, a.x) + Math.PI / 2 + twoPi) % twoPi) - ((Math.atan2(b.y, b.x) + Math.PI / 2 + twoPi) % twoPi))
    .map((item, order) => ({ ...item, order }));
}

/* ------------------------------------------------------------------ component */

/**
 * A moodboard constellation: a centered title linked by live hairlines to seeded, floating
 * cards around it. Cards can be dragged (neighbors make room), hovered, clicked open, or
 * navigated by keyboard. Pan by dragging the canvas (two fingers on touch) and zoom with
 * Ctrl+wheel or pinch. Switching moods retracts the current set and bursts out the next.
 */
export function MoodboardBurst({
  moods = DEFAULT_MOODS,
  moodId: controlledMoodId,
  defaultMoodId,
  onMoodChange,
  action,
  brand,
  draggable = true,
  zoom = true,
  seed = 251,
  className,
}: MoodboardBurstProps) {
  const safeMoods = moods.length > 0 ? moods : DEFAULT_MOODS;
  const [uncontrolledMoodId, setUncontrolledMoodId] = useState(defaultMoodId ?? safeMoods[0].id);
  const rawDesiredMoodId = controlledMoodId ?? uncontrolledMoodId;
  const desiredMoodId = safeMoods.some((m) => m.id === rawDesiredMoodId) ? rawDesiredMoodId : safeMoods[0].id;

  const [renderedMoodId, setRenderedMoodId] = useState(desiredMoodId);
  const [stageSize, setStageSize] = useState({ width: 960, height: 680 });
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const [openImage, setOpenImage] = useState<MoodboardImage | null>(null);
  const [lightboxOrigin, setLightboxOrigin] = useState({ dx: 0, dy: 0, scale: 0.4 });
  const [announcement, setAnnouncement] = useState("");

  const renderedMood = useMemo(() => safeMoods.find((m) => m.id === renderedMoodId) ?? safeMoods[0], [safeMoods, renderedMoodId]);
  const layout = useMemo(() => computeLayout(renderedMood.images, stageSize.width, stageSize.height, renderedMood.title, seed), [renderedMood.images, renderedMood.title, stageSize.width, stageSize.height, seed]);

  const rootRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const titleWrapRef = useRef<HTMLDivElement>(null);
  const captionRef = useRef<HTMLDivElement>(null);
  const cardElsRef = useRef<Map<string, HTMLButtonElement>>(new Map());
  const lineElsRef = useRef<Map<string, SVGLineElement>>(new Map());
  const filterRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const lastOpenerRef = useRef<string | null>(null);
  const focusTimerRef = useRef(0);
  const dragTimerRef = useRef(0);
  const suppressClickRef = useRef(false);
  const wakeRef = useRef<() => void>(() => {});
  const inViewRef = useRef(false);
  const touchesRef = useRef<Map<number, { x: number; y: number }>>(new Map());

  const layoutRef = useRef(layout);
  const stageSizeRef = useRef(stageSize);
  const renderedMoodIdRef = useRef(renderedMood.id);
  const desiredMoodIdRef = useRef(desiredMoodId);
  const moodsRef = useRef(safeMoods);
  const activeCardIdRef = useRef(activeCardId);
  const openImageRef = useRef(openImage);
  const draggableRef = useRef(draggable);
  const zoomEnabledRef = useRef(zoom);
  const reducedRef = useRef(false);

  const simRef = useRef({
    phase: "idle" as "entering" | "idle" | "exiting", phaseElapsed: 0,
    exitStart: [] as number[], enterStart: [] as number[],
    titleOpacity: 1, titleBlur: 0,
    panX: 0, panY: 0, targetPanX: null as number | null, targetPanY: null as number | null,
    velX: 0, velY: 0, zoom: 1, targetZoom: 1, floatTime: 0, hasEntered: false,
    cards: new Map<string, CardMotion>(),
    draggedKey: null as string | null, pendingKey: null as string | null,
    pointerId: -1, mode: "none" as "none" | "card" | "canvas",
    startX: 0, startY: 0, lastX: 0, lastY: 0, lastT: 0,
    moved: false, armed: false,
    pinchDist: 0, pinchZoom: 1, pinchMidX: 0, pinchMidY: 0,
  });

  useEffect(() => {
    layoutRef.current = layout;
    stageSizeRef.current = stageSize;
    renderedMoodIdRef.current = renderedMood.id;
    moodsRef.current = safeMoods;
    activeCardIdRef.current = activeCardId;
    openImageRef.current = openImage;
    draggableRef.current = draggable;
    zoomEnabledRef.current = zoom;
    wakeRef.current();
  });

  useEffect(() => {
    desiredMoodIdRef.current = desiredMoodId;
    const sim = simRef.current;
    if (desiredMoodId === renderedMoodIdRef.current) {
      if (sim.phase === "exiting") {
        sim.enterStart = layoutRef.current.map((it) => sim.cards.get(`${renderedMoodIdRef.current}:${it.image.id}`)?.progress ?? 0);
        sim.phase = "entering";
        sim.phaseElapsed = 0;
        wakeRef.current();
      }
      return;
    }
    if (!reducedRef.current && sim.phase !== "exiting") {
      sim.exitStart = layoutRef.current.map((it) => sim.cards.get(`${renderedMoodIdRef.current}:${it.image.id}`)?.progress ?? 1);
      sim.phase = "exiting";
      sim.phaseElapsed = 0;
    }
    wakeRef.current();
  }, [desiredMoodId]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const ro = new ResizeObserver(([entry]) => {
      const rect = entry?.contentRect;
      if (!rect || rect.width < 100 || rect.height < 100) return;
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      const prev = stageSizeRef.current;
      if (Math.abs(w - prev.width) < 2 && Math.abs(h - prev.height) < 2) return;
      // The ref follows after the render, together with the layout made for this size.
      setStageSize({ width: w, height: h });
    });
    ro.observe(root);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedRef.current = media.matches;
    let raf = 0;
    let lastNow = 0;

    const getCard = (key: string, fallback: number): CardMotion => {
      let st = simRef.current.cards.get(key);
      if (!st) {
        st = { progress: fallback, dragX: 0, dragY: 0, nudgeX: 0, nudgeY: 0, scale: fallback > 0.5 ? 1 : 0.16, renderedX: 0, renderedY: 0, renderedW: 0, renderedH: 0 };
        simRef.current.cards.set(key, st);
      }
      return st;
    };

    const resetView = () => {
      const s = simRef.current;
      s.panX = s.panY = s.velX = s.velY = 0;
      s.targetPanX = s.targetPanY = null;
      s.zoom = s.targetZoom = 1;
    };

    const paint = (dt: number) => {
      const s = simRef.current;
      const items = layoutRef.current;
      const { width, height } = stageSizeRef.current;
      const moodId = renderedMoodIdRef.current;
      const activeId = activeCardIdRef.current;
      const reduced = reducedRef.current;
      const modalOpen = Boolean(openImageRef.current);

      if (reduced && desiredMoodIdRef.current !== moodId) {
        const next = moodsRef.current.find((m) => m.id === desiredMoodIdRef.current) ?? moodsRef.current[0];
        resetView();
        s.phase = "idle";
        s.titleOpacity = 1;
        s.titleBlur = 0;
        renderedMoodIdRef.current = next.id;
        setRenderedMoodId(next.id);
        setAnnouncement(`${next.title}, ${next.images.length} images`);
        worldRef.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: duration.base * 1000, easing: "ease-out" });
        return false;
      }

      if (!s.hasEntered && inViewRef.current) {
        s.hasEntered = true;
        s.phase = reduced ? "idle" : "entering";
        s.phaseElapsed = 0;
        for (const it of items) getCard(`${moodId}:${it.image.id}`, reduced ? 1 : 0).progress = reduced ? 1 : 0;
      }

      let moving = false;
      if (reduced && s.mode !== "canvas") s.velX = s.velY = 0;

      if (s.phase === "entering") {
        s.phaseElapsed += dt * 1000;
        let done = true;
        items.forEach((it, idx) => {
          const lt = (s.phaseElapsed - idx * BURST_STAGGER_MS) / BURST_ITEM_MS;
          const sp = s.enterStart[idx] ?? 0;
          getCard(`${moodId}:${it.image.id}`, sp).progress = reduced ? 1 : sp + (1 - sp) * easeOutCubic(lt);
          if (lt < 1) done = false;
        });
        const tt = reduced ? 1 : easeOutCubic(s.phaseElapsed / 280);
        s.titleOpacity = tt;
        s.titleBlur = (1 - tt) * 6;
        if (done || reduced) { s.phase = "idle"; s.enterStart = []; s.titleOpacity = 1; s.titleBlur = 0; }
        else moving = true;
      } else if (s.phase === "exiting") {
        s.phaseElapsed += dt * 1000;
        const rt = clamp(s.phaseElapsed / EXIT_MS, 0, 1);
        const re = easeInCubic(rt);
        items.forEach((it, idx) => {
          const sp = s.exitStart[idx] ?? 1;
          getCard(`${moodId}:${it.image.id}`, sp).progress = sp * (1 - re);
        });
        s.titleOpacity = 1 - re;
        s.titleBlur = re * 8;
        if (rt >= 1) {
          const next = moodsRef.current.find((m) => m.id === desiredMoodIdRef.current) ?? moodsRef.current[0];
          resetView();
          s.phase = "entering";
          s.phaseElapsed = 0;
          s.enterStart = [];
          for (const img of next.images) {
            const st = getCard(`${next.id}:${img.id}`, 0);
            st.progress = st.dragX = st.dragY = st.nudgeX = st.nudgeY = 0;
          }
          renderedMoodIdRef.current = next.id;
          setRenderedMoodId(next.id);
          setActiveCardId(null);
          setAnnouncement(`${next.title}, ${next.images.length} images`);
        }
        moving = true;
      } else {
        for (const it of items) {
          const st = getCard(`${moodId}:${it.image.id}`, 1);
          if (st.progress < 1) st.progress = 1;
        }
        s.titleOpacity = 1;
        s.titleBlur = 0;
      }

      if (s.targetPanX !== null && s.targetPanY !== null) {
        const k = reduced ? 1 : 1 - Math.exp(-dt * 9);
        s.panX += (s.targetPanX - s.panX) * k;
        s.panY += (s.targetPanY - s.panY) * k;
        if (Math.hypot(s.targetPanX - s.panX, s.targetPanY - s.panY) < 0.5) {
          s.panX = s.targetPanX; s.panY = s.targetPanY; s.targetPanX = s.targetPanY = null;
        } else moving = true;
      } else if (s.mode !== "canvas" && (Math.abs(s.velX) > 1 || Math.abs(s.velY) > 1)) {
        s.panX += s.velX * dt;
        s.panY += s.velY * dt;
        clampPan(s, width, height);
        const d = Math.exp(-dt / 0.35);
        s.velX = Math.abs(s.velX * d) <= 1 ? 0 : s.velX * d;
        s.velY = Math.abs(s.velY * d) <= 1 ? 0 : s.velY * d;
        moving = true;
      }

      if (Math.abs(s.targetZoom - s.zoom) > 0.001) {
        s.zoom += (s.targetZoom - s.zoom) * (reduced ? 1 : 1 - Math.exp(-dt * 12));
        moving = true;
      } else s.zoom = s.targetZoom;

      const allowFloat = !reduced && !modalOpen && inViewRef.current && !document.hidden;
      if (allowFloat) { s.floatTime += dt; moving = true; }

      const relax = Math.exp(-dt * (s.draggedKey ? 6 : 7));
      const dragged = s.draggedKey ? items.find((it) => `${moodId}:${it.image.id}` === s.draggedKey) : undefined;
      const dst = s.draggedKey ? getCard(s.draggedKey, 1) : undefined;
      for (const it of items) {
        const key = `${moodId}:${it.image.id}`;
        const ost = getCard(key, 1);
        if (dragged && dst && key !== s.draggedKey) {
          const dx = it.x + ost.dragX + ost.nudgeX - (dragged.x + dst.dragX);
          const dy = it.y + ost.dragY + ost.nudgeY - (dragged.y + dst.dragY);
          const ox = (dragged.w + it.w) / 2 + 14 - Math.abs(dx);
          const oy = (dragged.h + it.h) / 2 + 14 - Math.abs(dy);
          if (ox > 0 && oy > 0) {
            if (ox < oy) ost.nudgeX += (dx >= 0 ? 1 : -1) * ox * 0.35;
            else ost.nudgeY += (dy >= 0 ? 1 : -1) * oy * 0.35;
            moving = true;
            continue;
          }
        }
        if (ost.nudgeX !== 0 || ost.nudgeY !== 0) {
          ost.nudgeX = Math.abs(ost.nudgeX * relax) < 0.2 ? 0 : ost.nudgeX * relax;
          ost.nudgeY = Math.abs(ost.nudgeY * relax) < 0.2 ? 0 : ost.nudgeY * relax;
          if (ost.nudgeX !== 0 || ost.nudgeY !== 0) moving = true;
        }
      }

      if (worldRef.current) worldRef.current.style.transform = `translate3d(${s.panX.toFixed(2)}px, ${s.panY.toFixed(2)}px, 0) scale(${s.zoom.toFixed(4)})`;
      if (gridRef.current) {
        const pitch = DOT_PITCH * s.zoom;
        const ox = (((width / 2 + s.panX) % pitch) + pitch) % pitch;
        const oy = (((height / 2 + s.panY) % pitch) + pitch) % pitch;
        gridRef.current.style.backgroundSize = `${pitch.toFixed(2)}px ${pitch.toFixed(2)}px`;
        gridRef.current.style.backgroundPosition = `${ox.toFixed(2)}px ${oy.toFixed(2)}px`;
      }
      if (titleWrapRef.current) {
        titleWrapRef.current.style.opacity = s.titleOpacity.toFixed(3);
        titleWrapRef.current.style.filter = s.titleBlur > 0.1 ? `blur(${s.titleBlur.toFixed(2)}px)` : "none";
      }

      const bounds = usableBounds(width, height);
      const scaleK = reduced ? 1 : 1 - Math.exp(-dt * 14);
      for (const it of items) {
        const key = `${moodId}:${it.image.id}`;
        const st = getCard(key, 1);
        if (s.mode !== "card") {
          st.dragX = clamp(it.x + st.dragX, bounds.minX + it.w / 2, bounds.maxX - it.w / 2) - it.x;
          st.dragY = clamp(it.y + st.dragY, bounds.minY + it.h / 2, bounds.maxY - it.h / 2) - it.y;
        }
        const isActive = activeId === it.image.id;
        const isDragged = s.draggedKey === key;
        const targetScale = (0.14 + 0.86 * st.progress) * (isDragged ? 1.04 : isActive ? 1.06 : 1);
        st.scale += (targetScale - st.scale) * scaleK;
        if (Math.abs(st.scale - targetScale) > 0.001) moving = true;

        const fx = allowFloat && !isDragged ? Math.sin(s.floatTime * 0.85 + it.floatPhase) * FLOAT_AMP * st.progress : 0;
        const fy = allowFloat && !isDragged ? Math.cos(s.floatTime * 0.68 + it.floatPhase * 1.37) * FLOAT_AMP * st.progress : 0;
        const cx = (it.x + st.dragX + st.nudgeX) * st.progress + fx;
        const cy = (it.y + st.dragY + st.nudgeY) * st.progress + fy;
        const sw = it.w * st.scale;
        const sh = it.h * st.scale;
        st.renderedX = cx; st.renderedY = cy; st.renderedW = sw; st.renderedH = sh;

        const cardEl = cardElsRef.current.get(it.image.id);
        if (cardEl) {
          cardEl.style.transform = `translate3d(${(cx - it.w / 2).toFixed(2)}px, ${(cy - it.h / 2).toFixed(2)}px, 0) scale(${st.scale.toFixed(4)})`;
          cardEl.style.opacity = (st.progress <= 0.01 ? 0 : Math.min(1, st.progress * 1.35)).toFixed(3);
          cardEl.style.zIndex = isDragged ? "40" : isActive ? "30" : "10";
        }
        if (isActive && captionRef.current) {
          captionRef.current.style.transform = `translate3d(${cx.toFixed(2)}px, ${(cy + sh / 2 + 10).toFixed(2)}px, 0) translateX(-50%)`;
        }
        const lineEl = lineElsRef.current.get(it.image.id);
        if (lineEl) {
          const edge = nearestEdgePoint(cx, cy, sw, sh);
          lineEl.setAttribute("x1", "0");
          lineEl.setAttribute("y1", "0");
          lineEl.setAttribute("x2", edge.x.toFixed(2));
          lineEl.setAttribute("y2", edge.y.toFixed(2));
          const op = st.progress <= 0.02 ? 0 : isActive || isDragged ? 1 : activeId ? 0.14 : 0.42;
          lineEl.setAttribute("stroke-opacity", (op * Math.min(1, st.progress * 1.2)).toFixed(3));
          lineEl.setAttribute("stroke-width", isActive || isDragged ? "1.35" : "1");
        }
      }

      return moving;
    };

    const tick = (now: number) => {
      raf = 0;
      const dt = lastNow ? Math.min(0.05, (now - lastNow) / 1000) : 1 / 60;
      lastNow = now;
      if (paint(dt) && inViewRef.current && !document.hidden) raf = requestAnimationFrame(tick);
      else lastNow = 0;
    };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; lastNow = 0; };
    const wake = () => { if (!raf && inViewRef.current && !document.hidden) raf = requestAnimationFrame(tick); };
    wakeRef.current = wake;

    const io = new IntersectionObserver(([entry]) => { inViewRef.current = entry?.isIntersecting ?? true; if (inViewRef.current) wake(); else stop(); }, { threshold: 0.02 });
    io.observe(root);
    const onVisibility = () => (document.hidden ? stop() : wake());
    const onMotionChange = () => { reducedRef.current = media.matches; stop(); paint(1 / 60); if (!media.matches) wake(); };
    const onWheel = (e: WheelEvent) => {
      if (!zoomEnabledRef.current || openImageRef.current || (!e.ctrlKey && !e.metaKey)) return;
      e.preventDefault();
      const s = simRef.current;
      const rect = root.getBoundingClientRect();
      const px = e.clientX - rect.left - rect.width / 2;
      const py = e.clientY - rect.top - rect.height / 2;
      const next = clamp(s.targetZoom * Math.exp(-e.deltaY * 0.0025), MIN_ZOOM, MAX_ZOOM);
      if (Math.abs(next - s.targetZoom) < 1e-4) return;
      const ratio = next / s.targetZoom;
      s.panX = px - (px - s.panX) * ratio;
      s.panY = py - (py - s.panY) * ratio;
      s.targetPanX = s.targetPanY = null;
      s.targetZoom = next;
      wake();
    };
    const onTouchStart = (e: TouchEvent) => {
      // Rebuilt from the live list: a card removed mid-touch never reports its touchend here.
      touchesRef.current.clear();
      for (let i = 0; i < e.touches.length; i++) { const t = e.touches[i]; touchesRef.current.set(t.identifier, { x: t.clientX, y: t.clientY }); }
      if (touchesRef.current.size === 2) {
        const [a, b] = [...touchesRef.current.values()];
        const s = simRef.current;
        s.pinchDist = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)); s.pinchZoom = s.targetZoom;
        s.pinchMidX = (a.x + b.x) / 2; s.pinchMidY = (a.y + b.y) / 2;
        s.targetPanX = s.targetPanY = null; s.velX = s.velY = 0;
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      const s = simRef.current;
      if (s.mode === "card" && s.armed && e.cancelable) { e.preventDefault(); return; }
      if (touchesRef.current.size < 2 || openImageRef.current || (!draggableRef.current && !zoomEnabledRef.current)) return;
      for (let i = 0; i < e.changedTouches.length; i++) { const t = e.changedTouches[i]; touchesRef.current.set(t.identifier, { x: t.clientX, y: t.clientY }); }
      const [a, b] = [...touchesRef.current.values()];
      if (!a || !b) return;
      if (e.cancelable) e.preventDefault();
      if (draggableRef.current) {
        s.panX += (a.x + b.x) / 2 - s.pinchMidX;
        s.panY += (a.y + b.y) / 2 - s.pinchMidY;
        clampPan(s, stageSizeRef.current.width, stageSizeRef.current.height);
      }
      s.pinchMidX = (a.x + b.x) / 2; s.pinchMidY = (a.y + b.y) / 2;
      if (zoomEnabledRef.current) s.targetZoom = clamp((s.pinchZoom * Math.max(1, Math.hypot(b.x - a.x, b.y - a.y))) / s.pinchDist, MIN_ZOOM, MAX_ZOOM);
      wake();
    };
    const onTouchEnd = (e: TouchEvent) => { for (let i = 0; i < e.changedTouches.length; i++) touchesRef.current.delete(e.changedTouches[i].identifier); };

    document.addEventListener("visibilitychange", onVisibility);
    media.addEventListener("change", onMotionChange);
    root.addEventListener("wheel", onWheel, { passive: false });
    root.addEventListener("touchstart", onTouchStart, { passive: true });
    root.addEventListener("touchmove", onTouchMove, { passive: false });
    root.addEventListener("touchend", onTouchEnd, { passive: true });
    root.addEventListener("touchcancel", onTouchEnd, { passive: true });
    paint(1 / 60);

    return () => {
      stop();
      window.clearTimeout(dragTimerRef.current); window.clearTimeout(focusTimerRef.current);
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility); media.removeEventListener("change", onMotionChange);
      root.removeEventListener("wheel", onWheel);
      root.removeEventListener("touchstart", onTouchStart); root.removeEventListener("touchmove", onTouchMove);
      root.removeEventListener("touchend", onTouchEnd); root.removeEventListener("touchcancel", onTouchEnd);
      wakeRef.current = () => {};
    };
  }, []);

  const closeLightbox = useCallback(() => {
    setOpenImage(null);
    const id = lastOpenerRef.current;
    if (!id) return;
    window.clearTimeout(focusTimerRef.current);
    focusTimerRef.current = window.setTimeout(() => { const el = cardElsRef.current.get(id); if (el?.isConnected) el.focus(); }, 0);
  }, []);

  useEffect(() => {
    if (!openImage) return;
    const t = window.setTimeout(() => closeBtnRef.current?.focus(), 0);
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); closeLightbox(); }
      else if (e.key === "Tab") { e.preventDefault(); closeBtnRef.current?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => { window.clearTimeout(t); window.removeEventListener("keydown", onKey); };
  }, [openImage, closeLightbox]);

  const selectMood = useCallback((nextId: string) => { if (controlledMoodId === undefined) setUncontrolledMoodId(nextId); onMoodChange?.(nextId); }, [controlledMoodId, onMoodChange]);

  const beginPointer = (mode: "card" | "canvas", e: PointerEvent<HTMLElement>, key: string | null) => {
    const s = simRef.current;
    window.clearTimeout(dragTimerRef.current);
    Object.assign(s, {
      pointerId: e.pointerId, mode, draggedKey: null, pendingKey: key,
      startX: e.clientX, startY: e.clientY, lastX: e.clientX, lastY: e.clientY,
      lastT: e.timeStamp, moved: false, armed: mode === "canvas" || e.pointerType !== "touch",
      targetPanX: null, targetPanY: null,
    });
    if (mode === "canvas") { s.velX = 0; s.velY = 0; }
    if (mode === "card" && e.pointerType === "touch") dragTimerRef.current = window.setTimeout(() => { s.armed = true; }, 140);
    else e.currentTarget.setPointerCapture(e.pointerId);
  };

  const startCardDrag = (item: MoodboardImage, e: PointerEvent<HTMLButtonElement>) => {
    if (!draggableRef.current || e.button !== 0 || openImageRef.current) return;
    if (e.pointerType === "touch" && touchesRef.current.size > 1) return;
    beginPointer("card", e, `${renderedMoodIdRef.current}:${item.id}`);
  };

  const startCanvasPan = (e: PointerEvent<HTMLDivElement>) => {
    if (!draggableRef.current || e.button !== 0 || e.pointerType === "touch" || openImageRef.current) return;
    if ((e.target as HTMLElement).closest("button, a, [data-mood-chrome]")) return;
    beginPointer("canvas", e, null);
  };

  const finishPointer = (e?: PointerEvent<HTMLElement>) => {
    const s = simRef.current;
    if (e && e.pointerId !== s.pointerId) return;
    window.clearTimeout(dragTimerRef.current);
    if (s.moved) { suppressClickRef.current = true; window.setTimeout(() => { suppressClickRef.current = false; }, 60); }
    // Neighbors keep the room they made, so nothing slides back under the dropped card.
    if (s.draggedKey) for (const st of s.cards.values()) { st.dragX += st.nudgeX; st.dragY += st.nudgeY; st.nudgeX = st.nudgeY = 0; }
    s.pointerId = -1; s.mode = "none"; s.draggedKey = null; s.pendingKey = null; s.armed = false; s.moved = false;
    wakeRef.current();
  };

  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    const s = simRef.current;
    if (e.pointerId !== s.pointerId || s.mode === "none") return;
    if (e.pointerType === "mouse" && !(e.buttons & 1)) return finishPointer(e);
    if (!s.moved && Math.hypot(e.clientX - s.startX, e.clientY - s.startY) < 6) return;
    if (!s.armed) {
      if (Math.abs(e.clientX - s.startX) <= Math.abs(e.clientY - s.startY)) return;
      s.armed = true;
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    }
    s.moved = true;
    const dx = e.clientX - s.lastX;
    const dy = e.clientY - s.lastY;
    const now = e.timeStamp;
    const dtSec = Math.max(0.008, (now - s.lastT) / 1000);
    s.lastX = e.clientX; s.lastY = e.clientY; s.lastT = now;
    if (s.mode === "card") {
      e.stopPropagation();
      if (s.pendingKey) { s.draggedKey = s.pendingKey; const st = s.cards.get(s.pendingKey); if (st) { st.dragX += dx / s.zoom; st.dragY += dy / s.zoom; } }
    } else { s.panX += dx; s.panY += dy; clampPan(s, stageSizeRef.current.width, stageSizeRef.current.height); s.velX = clamp(dx / dtSec, -2200, 2200); s.velY = clamp(dy / dtSec, -2200, 2200); }
    wakeRef.current();
  };

  const onCardClick = (item: MoodboardImage) => {
    if (suppressClickRef.current) return;
    lastOpenerRef.current = item.id;
    const s = simRef.current;
    const st = s.cards.get(`${renderedMoodIdRef.current}:${item.id}`);
    if (st) {
      const { width, height } = stageSizeRef.current;
      const fitW = Math.min(width * 0.84, (height * 0.72 * item.width) / Math.max(1, item.height));
      setLightboxOrigin({ dx: s.panX + st.renderedX * s.zoom, dy: s.panY + st.renderedY * s.zoom, scale: clamp(st.renderedW / Math.max(1, fitW), 0.18, 0.9) });
    } else setLightboxOrigin({ dx: 0, dy: 0, scale: 0.4 });
    setOpenImage(item);
  };

  const bringCardIntoView = (imageId: string) => {
    const s = simRef.current;
    const item = layoutRef.current.find((it) => it.image.id === imageId);
    if (!item) return;
    const st = s.cards.get(`${renderedMoodIdRef.current}:${imageId}`);
    const ready = st && st.progress >= 0.9;
    const cx = ready ? st.renderedX : item.x + (st?.dragX ?? 0);
    const cy = ready ? st.renderedY : item.y + (st?.dragY ?? 0);
    const hw = ((ready ? st.renderedW : item.w) * s.zoom) / 2;
    const hh = ((ready ? st.renderedH : item.h) * s.zoom) / 2;
    const { width, height } = stageSizeRef.current;
    const sx = width / 2 + s.panX + cx * s.zoom;
    const sy = height / 2 + s.panY + cy * s.zoom;
    const dx = sx - hw < 28 ? 28 - (sx - hw) : sx + hw > width - 28 ? width - 28 - (sx + hw) : 0;
    const dy = sy - hh < TOP_SAFE ? TOP_SAFE - (sy - hh) : sy + hh > height - BOTTOM_SAFE ? height - BOTTOM_SAFE - (sy + hh) : 0;
    if (dx || dy) { s.targetPanX = s.panX + dx; s.targetPanY = s.panY + dy; wakeRef.current(); }
  };

  const onFilterKeyDown = (index: number, e: KeyboardEvent<HTMLButtonElement>) => {
    const count = safeMoods.length;
    if (count <= 1) return;
    const nextIdx =
      e.key === "ArrowRight" || e.key === "ArrowDown" ? (index + 1) % count
        : e.key === "ArrowLeft" || e.key === "ArrowUp" ? (index - 1 + count) % count
          : e.key === "Home" ? 0
            : e.key === "End" ? count - 1
              : -1;
    if (nextIdx < 0) return;
    e.preventDefault();
    const nextMood = safeMoods[nextIdx];
    selectMood(nextMood.id);
    filterRefs.current.get(nextMood.id)?.focus();
  };

  const activeItem = activeCardId ? layout.find((it) => it.image.id === activeCardId) : undefined;
  const activeCaption = activeItem?.image.caption;
  const isModalOpen = Boolean(openImage);
  const titleFontSize = clamp(stageSize.width * 0.036, 26, 44);
  const dotStyle: CSSProperties = { backgroundImage: "radial-gradient(circle, var(--dot) 1.05px, transparent 1.05px)", backgroundSize: `${DOT_PITCH}px ${DOT_PITCH}px` };

  return (
    <div
      ref={rootRef}
      role="region"
      aria-roledescription="moodboard"
      aria-label={`${renderedMood.title} moodboard`}
      onPointerDown={startCanvasPan}
      onPointerMove={onPointerMove}
      onPointerUp={finishPointer}
      onPointerCancel={finishPointer}
      onLostPointerCapture={finishPointer}
      onClickCapture={(e) => { if (suppressClickRef.current) { e.preventDefault(); e.stopPropagation(); } }}
      className={cn("relative min-h-[660px] w-full touch-pan-y overflow-hidden rounded-xl border border-border bg-background text-foreground select-none sm:min-h-[680px]", draggable && "cursor-grab active:cursor-grabbing", className)}
    >
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">{announcement}</div>

      <div inert={isModalOpen} aria-hidden={isModalOpen || undefined} className="absolute inset-0">
        <div ref={gridRef} aria-hidden="true" className="pointer-events-none absolute inset-0" style={dotStyle} />

        <div ref={worldRef} className="pointer-events-none absolute top-1/2 left-1/2 size-0 origin-center will-change-transform">
          <svg aria-hidden="true" width="1" height="1" className="pointer-events-none absolute top-0 left-0 overflow-visible" fill="none">
            {layout.map((item) => {
              const edge = nearestEdgePoint(item.x, item.y, item.w, item.h);
              return (
                <line
                  key={`${renderedMood.id}-${item.image.id}`}
                  ref={(el) => { if (el) lineElsRef.current.set(item.image.id, el); else lineElsRef.current.delete(item.image.id); }}
                  x1="0" y1="0" x2={edge.x.toFixed(1)} y2={edge.y.toFixed(1)}
                  stroke="var(--foreground)" strokeOpacity="0.42" strokeWidth="1" strokeLinecap="round"
                />
              );
            })}
          </svg>

          <div ref={titleWrapRef} className="pointer-events-none absolute top-0 left-0 z-20 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap">
            <h2 className="text-nowrap rounded-md bg-background/85 px-3 py-1 font-sans font-semibold tracking-[-0.035em] text-foreground backdrop-blur-[1px]" style={{ fontSize: `${titleFontSize}px`, lineHeight: 1.08 }}>
              {renderedMood.title}
              <sup className="ml-1 font-mono text-[0.34em] font-medium text-muted-foreground tabular-nums">{renderedMood.images.length}</sup>
            </h2>
          </div>

          <ul role="list" aria-label={`Images in ${renderedMood.title}`} className="pointer-events-none m-0 list-none p-0">
            {layout.map((item) => {
              const { image } = item;
              return (
                <li key={`${renderedMood.id}-${image.id}`} className="m-0 p-0">
                  <button
                    type="button"
                    ref={(el) => { if (el) cardElsRef.current.set(image.id, el); else cardElsRef.current.delete(image.id); }}
                    aria-label={image.caption ? `${image.alt}. ${image.caption}` : image.alt}
                    onPointerDown={(e) => startCardDrag(image, e)}
                    onPointerMove={onPointerMove}
                    onPointerUp={finishPointer}
                    onPointerCancel={finishPointer}
                    onLostPointerCapture={finishPointer}
                    onPointerEnter={() => setActiveCardId(image.id)}
                    onPointerLeave={() => setActiveCardId((p) => (p === image.id ? null : p))}
                    onFocus={() => { setActiveCardId(image.id); bringCardIntoView(image.id); }}
                    onBlur={() => setActiveCardId((p) => (p === image.id ? null : p))}
                    onClick={() => onCardClick(image)}
                    className={cn("pointer-events-auto absolute top-0 left-0 min-h-10 min-w-10 origin-center overflow-hidden rounded-[6px] border border-border/70 bg-surface shadow-[0_8px_24px_rgb(28_25_23/0.08)] outline-none will-change-transform focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none", draggable ? "cursor-grab active:cursor-grabbing" : "cursor-pointer")}
                    style={{ width: `${item.w.toFixed(1)}px`, height: `${item.h.toFixed(1)}px`, transform: `translate3d(${(item.x - item.w / 2).toFixed(1)}px, ${(item.y - item.h / 2).toFixed(1)}px, 0)` }}
                  >
                    {image.node ? (
                      <div className="pointer-events-none size-full overflow-hidden">{image.node}</div>
                    ) : image.src ? (
                      // eslint-disable-next-line @next/next/no-img-element -- plain img keeps the component framework-agnostic
                      <img src={image.src} alt="" draggable={false} className="pointer-events-none size-full object-cover" />
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>

          <AnimatePresence>
            {activeCaption && activeItem ? (
              <motion.div
                ref={(el: HTMLDivElement | null) => { if (el) captionRef.current = el; }}
                key={`cap-${activeItem.image.id}`}
                aria-hidden="true"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: duration.quick, ease: ease.out }}
                className="pointer-events-none absolute top-0 left-0 z-50 rounded-full border border-border bg-background/95 px-2.5 py-1 text-xs font-medium whitespace-nowrap text-foreground shadow-sm"
                style={{ transform: `translate3d(${activeItem.x.toFixed(1)}px, ${(activeItem.y + activeItem.h / 2 + 10).toFixed(1)}px, 0) translateX(-50%)` }}
              >
                {activeCaption}
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>

        <div data-mood-chrome className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-3 px-4 py-3 sm:px-5 sm:py-4">
          <div className="pointer-events-auto flex min-h-10 items-center text-sm font-medium text-foreground">{brand ?? null}</div>
          <div className="pointer-events-auto flex min-h-10 items-center text-sm font-medium text-foreground">{action ?? null}</div>
        </div>

        <div data-mood-chrome className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 px-4 py-3 sm:px-5 sm:py-4">
          <p className="pointer-events-auto truncate text-sm font-semibold tracking-[-0.015em] text-foreground">{renderedMood.title}</p>
          <div role="radiogroup" aria-label="Mood filter" className="pointer-events-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
            {safeMoods.map((mood, idx) => {
              const selected = desiredMoodId === mood.id;
              const first = mood.title.split(" ")[0];
              const label = safeMoods.filter((m) => m.title.split(" ")[0] === first).length === 1 ? first : mood.title;
              return (
                <button
                  key={mood.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  tabIndex={selected ? 0 : -1}
                  ref={(el) => { if (el) filterRefs.current.set(mood.id, el); else filterRefs.current.delete(mood.id); }}
                  onClick={() => selectMood(mood.id)}
                  onKeyDown={(e) => onFilterKeyDown(idx, e)}
                  className={cn("min-h-10 cursor-pointer rounded-md px-2 text-xs transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none sm:px-2.5 sm:text-[13px] pointer-coarse:min-h-11", selected ? "font-semibold text-foreground" : "font-medium text-muted-foreground hover:text-foreground")}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <AnimatePresence>
        {openImage ? (
          <motion.div
            key={`open-${openImage.id}`} role="dialog" aria-modal="true" aria-label={openImage.alt}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: duration.quick, ease: ease.out }}
            onClick={(e) => { if (e.target === e.currentTarget) closeLightbox(); }}
            className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-background/95 p-5 backdrop-blur-sm sm:p-8"
          >
            <button ref={closeBtnRef} type="button" aria-label="Close image" onClick={closeLightbox} className="absolute top-3 right-3 grid size-11 cursor-pointer place-items-center rounded-full border border-border bg-background text-foreground shadow-sm transition-colors outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none sm:top-4 sm:right-4">
              <X className="size-4" aria-hidden="true" />
            </button>
            <motion.div
              initial={{ x: lightboxOrigin.dx, y: lightboxOrigin.dy, scale: lightboxOrigin.scale, opacity: 0.7 }}
              animate={{ x: 0, y: 0, scale: 1, opacity: 1 }}
              exit={{ x: lightboxOrigin.dx, y: lightboxOrigin.dy, scale: lightboxOrigin.scale, opacity: 0.4 }}
              transition={{ duration: duration.base, ease: ease.out }}
              className="relative max-h-[72%] max-w-[88%] overflow-hidden rounded-lg border border-border bg-surface shadow-xl motion-reduce:!transform-none"
              style={{ aspectRatio: `${openImage.width} / ${openImage.height}`, width: `${Math.round(Math.min(540, (480 * openImage.width) / Math.max(1, openImage.height)))}px` }}
            >
              {openImage.node ? (
                <div className="size-full overflow-hidden">{openImage.node}</div>
              ) : openImage.src ? (
                // eslint-disable-next-line @next/next/no-img-element -- plain img keeps the component framework-agnostic
                <img src={openImage.src} alt={openImage.alt} className="size-full object-cover" />
              ) : null}
            </motion.div>
            <p className="mt-4 max-w-md text-center text-sm font-medium text-foreground">{openImage.caption ?? openImage.alt}</p>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
