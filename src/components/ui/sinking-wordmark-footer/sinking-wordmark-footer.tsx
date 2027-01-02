"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AtSign, Globe, Mail, MessageCircle, Rss } from "lucide-react";
import { paperGrain } from "@/lib/paper-grain";
import { createRandom, type Random } from "@/lib/random";
import { cn } from "@/lib/utils";

/** The scene the wordmark sinks into. */
export type SinkingFooterEnding = "hills" | "fog" | "torch" | "ground";

export interface SinkingFooterLink {
  /** Link text. */
  label: string;
  /** Destination. */
  href: string;
}

export interface SinkingFooterColumn {
  /** Column heading. */
  title: string;
  /** Links under it. */
  links: SinkingFooterLink[];
}

export interface SinkingFooterSocial {
  /** Accessible name, such as "Newsletter". */
  label: string;
  /** Destination. */
  href: string;
  /** Icon of about 20 px. Without one a neutral icon is used. */
  icon?: ReactNode;
}

export interface SinkingFooterColors {
  /** Footer background. @default the page background */
  background?: string;
  /** Footer text. Pass it together with `background`. @default the page foreground */
  text?: string;
  /** The wordmark: its fill (hills, fog top, torch light, ground). */
  word?: string;
  /** The second color: grass (hills), bottom of the letters (fog), the tint of the light (torch), the side hatching (ground). */
  accent?: string;
}

export interface SinkingWordmarkFooterProps {
  /** The scene the word sinks into. @default "hills" */
  ending?: SinkingFooterEnding;
  /** The giant word. It is decoration, fitted to the width. @default "Driftwell" */
  wordmark?: string;
  /** Content of the brand link, such as a logo and name. @default the wordmark */
  brand?: ReactNode;
  /** One sentence under the brand. */
  description?: ReactNode;
  /** Three or four link columns. */
  columns?: SinkingFooterColumn[];
  /** Social links shown as icons under the description. */
  social?: SinkingFooterSocial[];
  /** Small print under the columns. */
  legal?: ReactNode;
  /** Colors that replace the defaults, as any CSS colors. */
  colors?: SinkingFooterColors;
  /** Let the word rise as the end of the page comes into view. @default true */
  rise?: boolean;
  /** Additional classes for the footer. */
  className?: string;
}

const DEFAULT_COLUMNS: SinkingFooterColumn[] = [
  { title: "Product", links: ["Overview", "Boards", "Pricing", "Changelog"].map((label) => ({ label, href: "#" })) },
  { title: "Resources", links: ["Guides", "Templates", "Help center", "Status"].map((label) => ({ label, href: "#" })) },
  { title: "Company", links: ["About", "Careers", "Journal", "Contact"].map((label) => ({ label, href: "#" })) },
  { title: "Legal", links: ["Privacy", "Terms", "Security"].map((label) => ({ label, href: "#" })) },
];

const SOCIAL_ICONS = [Globe, Rss, Mail, AtSign, MessageCircle];

/* ------------------------------------------------------------------------------------ lettering */

/** Width of the drawing in viewBox units. */
const VIEW = 1000;
/** Widest the word gets, and its largest size, so a short word does not become a wall. */
const SPAN = 912;
const MAX_SIZE = 340;
const TRACKING = -0.035;
const WEIGHT = 700;

const round = (value: number) => Math.round(value * 100) / 100;
const clamp01 = (value: number) => (value > 0 ? Math.min(1, value) : 0);

/** Rough advances of a bold sans in thousandths of an em, used until the real font is measured. */
const ADVANCES: readonly (readonly [string, number])[] = [
  ["ijlI.,':;!|", 280],
  [" ", 240],
  ["ftrJ()-", 390],
  ["cksvxyzL", 560],
  ["abdeghnopquEFTZ", 610],
  ["ABCKPRSVXY", 690],
  ["DGHNOQU", 750],
  ["w", 820],
  ["mM@", 900],
  ["W", 1000],
];

function advance(char: string): number {
  const known = ADVANCES.find(([letters]) => letters.includes(char));
  return (known ? known[1] : 620) / 1000;
}

interface Lettering {
  /** Font size in viewBox units. */
  size: number;
  /** Middle of each letter. */
  centers: number[];
  /** Left edge and width of the whole word. */
  left: number;
  width: number;
}

/** Places letters from their start offsets in em (one more entry than there are letters). */
function place(offsets: number[]): Lettering {
  const count = offsets.length - 1;
  const total = count > 0 ? offsets[count] + (count - 1) * TRACKING : 0;
  const size = total > 0 ? Math.min(MAX_SIZE, SPAN / total) : MAX_SIZE;
  const left = (VIEW - total * size) / 2;
  const centers = Array.from({ length: count }, (_, i) => round(left + ((offsets[i] + offsets[i + 1]) / 2 + i * TRACKING) * size));
  return { size: round(size), centers, left: round(left), width: round(total * size) };
}

function estimate(chars: string[]): Lettering {
  const offsets = [0];
  for (const char of chars) offsets.push(offsets[offsets.length - 1] + advance(char));
  return place(offsets);
}

function measure(chars: string[], family: string): Lettering | null {
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return null;
  ctx.font = `${WEIGHT} 100px ${family}`;
  return place(Array.from({ length: chars.length + 1 }, (_, i) => ctx.measureText(chars.slice(0, i).join("")).width / 100));
}

interface Frame {
  /** Height of ascenders and capitals, and of lowercase letters. */
  ascent: number;
  xHeight: number;
  /** Baseline and total height of the drawing. */
  base: number;
  height: number;
}

function frameOf(ending: SinkingFooterEnding, size: number): Frame {
  const ascent = size * 0.74;
  const [above, below] = {
    hills: [96 + Math.max(0, 130 - ascent), 158],
    fog: [24, size * 0.27 + 8],
    torch: [40, size * 0.25 + 24],
    ground: [28, size * 0.1],
  }[ending];
  const base = round(ascent + above);
  return { ascent: round(ascent), xHeight: round(size * 0.53), base, height: Math.round(base + below) };
}

/* ---------------------------------------------------------------------------------------- hills */

type Point = readonly [x: number, y: number];

/** A smooth ridge through the points (Catmull-Rom), with a sampled height for any x. */
function ridge(points: readonly Point[]) {
  const fixed = (n: number) => Math.round(n * 10) / 10;
  let line = `M${fixed(points[0][0])} ${fixed(points[0][1])}`;
  const samples: Point[] = [points[0]];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[Math.max(0, i - 1)];
    const b = points[i];
    const c = points[i + 1];
    const d = points[Math.min(points.length - 1, i + 2)];
    const one: Point = [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6];
    const two: Point = [c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6];
    line += `C${fixed(one[0])} ${fixed(one[1])} ${fixed(two[0])} ${fixed(two[1])} ${fixed(c[0])} ${fixed(c[1])}`;
    for (let step = 1; step <= 16; step++) {
      const t = step / 16;
      const u = 1 - t;
      const blend = (k: 0 | 1) => u * u * u * b[k] + 3 * u * u * t * one[k] + 3 * u * t * t * two[k] + t * t * t * c[k];
      samples.push([blend(0), blend(1)]);
    }
  }
  const yAt = (x: number) => {
    const next = samples.findIndex((sample) => sample[0] >= x);
    if (next <= 0) return samples[next === 0 ? 0 : samples.length - 1][1];
    const [x0, y0] = samples[next - 1];
    const [x1, y1] = samples[next];
    return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0 || 1);
  };
  return { line, yAt };
}

/** One grass blade as a short curve. */
function blade(x: number, y: number, length: number, lean: number): string {
  const n = (value: number) => Math.round(value * 10) / 10;
  return `M${n(x)} ${n(y)}q${n(lean * 0.2)} ${n(-length * 0.7)} ${n(lean)} ${n(-length)}`;
}

interface Hill {
  /** Height of the ridge at any x. */
  yAt: (x: number) => number;
  line: string;
  area: string;
  /** Hatching over the slope, lit and shaded. */
  lit: string;
  shade: string;
  /** Two sets of blades along the ridge, which sway apart. */
  fringe: [string, string];
}

function hill(points: readonly Point[], height: number, random: Random, hatch: number, scale: number): Hill {
  const { line, yAt } = ridge(points);
  let lit = "";
  let shade = "";
  for (let i = 0; i < hatch; i++) {
    const x = random.range(-8, VIEW + 8);
    const top = yAt(x);
    const depth = Math.max(0, height - top);
    // Denser and finer near the ridge, longer and sparser toward the viewer.
    const t = random.next() ** 1.5;
    const length = (3 + 9 * t) * scale * random.range(0.7, 1.3);
    const stroke = blade(x, top + 4 + t * depth, length, random.range(-0.15, 0.55) * length);
    if (random.next() < 0.62 - t * 0.35) lit += stroke;
    else shade += stroke;
  }
  const fringe: [string, string] = ["", ""];
  for (let x = -6, i = 0; x < VIEW + 6; x += random.range(1.4, 2.6), i++) {
    const length = random.range(3.5, random.chance(0.06) ? 15 : 9) * scale;
    fringe[i % 2] += blade(x, yAt(x) + random.range(1, 3.5), length, random.range(-2, 4.5) * scale);
  }
  return { yAt, line, area: `${line}L${VIEW + 40} ${height + 4}L-40 ${height + 4}Z`, lit, shade, fringe };
}

interface Land {
  far: Hill;
  middle: Hill;
  near: Hill;
}

/** Three ridges placed by the letters, so a long word is crossed as gently as a short one. */
function land({ base, height, xHeight }: Frame): Land {
  const random = createRandom("sinking-footer-hills");
  const x = Math.min(170, xHeight);
  // A small word gets hills that sit lower and shorter grass, so it stays readable.
  const small = Math.max(0, 110 - xHeight);
  const grass = Math.max(0.55, Math.min(1, xHeight / 110));
  const up = (share: number) => round(base - x * share + small * 0.24);
  const down = (share: number) => round(base + (height - base) * share);
  return {
    far: hill([[-60, up(0.6)], [110, up(0.68)], [300, up(0.26)], [500, up(0.12)], [700, up(0.3)], [880, up(0.72)], [1060, up(0.52)]], height, random.fork("far"), 260, 0.55),
    middle: hill([[-60, up(0.2)], [140, up(0.34)], [330, up(0.02)], [540, up(0.36)], [780, up(0.06)], [920, up(0.2)], [1060, up(0.14)]], height, random.fork("middle"), 1100, 0.85 * grass),
    near: hill([[-60, down(0.62)], [200, down(0.36)], [430, down(0.72)], [640, down(0.62)], [860, down(0.3)], [1060, down(0.5)]], height, random.fork("near"), 620, 1.15),
  };
}

const SKY = {
  top: "light-dark(#57bdec, #17294a)",
  middle: "light-dark(#96d8f4, #2f4d78)",
  low: "light-dark(#e4f6f7, #747fa6)",
  cloud: "light-dark(#ffffff, #55689a)",
  shade: "light-dark(#a8d4ee, #27396a)",
};

/** Stars that only show at dusk. */
const STARS = (() => {
  const random = createRandom("sinking-footer-stars");
  return Array.from({ length: 46 }, () => ({ x: Math.round(random.range(6, VIEW - 6)), y: random.next(), r: round(random.range(0.6, 1.7)) }));
})();

const mix = (a: string, percent: number, b: string) => `color-mix(in oklab, ${a} ${percent}%, ${b})`;

interface Palette {
  ridge: string;
  grass: string;
  deep: string;
  word: string;
  wordLow: string;
  accent: string;
}

function paletteOf(ending: SinkingFooterEnding, colors: SinkingFooterColors | undefined): Palette {
  const accent =
    colors?.accent ??
    {
      hills: "light-dark(#4f9c37, #2f6b45)",
      fog: "light-dark(#3a1fc4, #5b3fe0)",
      torch: "light-dark(#c2560c, #ffb86b)",
      ground: "var(--sw-text)",
    }[ending];
  const word =
    colors?.word ??
    {
      hills: "light-dark(#ffffff, #eef3fb)",
      fog: "light-dark(#8b6cf6, #b7a4ff)",
      torch: "var(--sw-text)",
      ground: mix("var(--sw-text)", 13, "var(--sw-bg)"),
    }[ending];
  return {
    word,
    accent,
    wordLow: ending === "hills" ? mix(word, 78, SKY.middle) : accent,
    grass: accent,
    ridge: mix(accent, 40, "light-dark(#f0f77c, #b4dca2)"),
    deep: mix(accent, 40, "light-dark(#05383a, #031512)"),
  };
}

interface Patch {
  x: number;
  /** Depth below the ridge at x. */
  depth: number;
  rx: number;
  ry: number;
  light: boolean;
}

const PATCHES: Record<"middle" | "near", readonly Patch[]> = {
  middle: [
    { x: 520, depth: 14, rx: 230, ry: 60, light: true },
    { x: 110, depth: 16, rx: 180, ry: 52, light: true },
    { x: 760, depth: 70, rx: 250, ry: 74, light: false },
    { x: 260, depth: 90, rx: 230, ry: 66, light: false },
    { x: 940, depth: 10, rx: 120, ry: 34, light: true },
  ],
  near: [
    { x: 180, depth: 10, rx: 200, ry: 40, light: true },
    { x: 860, depth: 8, rx: 150, ry: 30, light: true },
    { x: 520, depth: 44, rx: 300, ry: 60, light: false },
  ],
};

/** Puffs of one cloud: offset x and y, radius x and y. The later ones stand in front. */
const PUFFS: readonly (readonly [number, number, number, number])[] = [
  [-88, 10, 40, 17],
  [96, 12, 36, 15],
  [-52, -2, 40, 28],
  [58, 0, 42, 26],
  [-6, -24, 44, 38],
  [30, -8, 36, 30],
  [-30, 8, 48, 22],
  [22, 12, 58, 20],
];

const CLOUDS = [
  // [x, share of the letter height above the baseline, scale, layer]
  [96, 1.1, 1.05, 0],
  [905, 1.16, 0.85, 0],
  [470, 1.34, 0.62, 1],
  [1000, 0.62, 1.1, 1],
  [-6, 0.5, 1, 1],
  [668, 1.22, 0.36, 0],
] as const;

const SURFACE = "pointer-events-none absolute inset-0 size-full overflow-hidden";

function Layer({ height, className, style, sway, children }: { height: number; className?: string; style?: CSSProperties; sway?: string; children: ReactNode }) {
  return (
    <svg viewBox={`0 0 ${VIEW} ${height}`} aria-hidden="true" focusable="false" data-sway={sway} className={cn(SURFACE, className)} style={style}>
      {children}
    </svg>
  );
}

const stop = (offset: number, color: string, opacity = 1) => <stop offset={offset} style={{ stopColor: color, stopOpacity: opacity }} />;

/** Sky, clouds and the hazy far hill: everything behind the word. */
function Sky({ id, frame, terrain, palette }: { id: string; frame: Frame; terrain: Land; palette: Palette }) {
  const { height, base, ascent } = frame;
  const haze = mix(palette.grass, 46, SKY.middle);
  return (
    <>
      <Layer height={height}>
        <defs>
          <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2={height} gradientUnits="userSpaceOnUse">
            {stop(0, "var(--sw-bg)")}
            {stop(0.34, SKY.top)}
            {stop(0.6, SKY.middle)}
            {stop(0.86, SKY.low)}
          </linearGradient>
          <linearGradient id={`${id}-far`} x1="0" y1={round(base - ascent * 0.6)} x2="0" y2={round(base + 40)} gradientUnits="userSpaceOnUse">
            {stop(0, mix(palette.ridge, 40, haze))}
            {stop(1, haze)}
          </linearGradient>
        </defs>
        <rect width={VIEW} height={height} fill={`url(#${id}-sky)`} />
        <g style={{ fill: "light-dark(transparent, #e8eeff)" }} opacity="0.8">
          {STARS.map((star, i) => (
            <circle key={i} cx={star.x} cy={round(36 + star.y * Math.max(30, base - ascent * 0.4))} r={star.r} />
          ))}
        </g>
      </Layer>
      {[0, 1].map((layer) => (
        // Wider than the stage, so no cut edge drifts into view.
        <Layer key={layer} height={height} sway={layer ? "cloud-near" : "cloud-far"} className="-left-[4%] w-[108%]">
          <defs>
            {/* Lit from above: each puff is white at its crown and takes the sky's color underneath. */}
            <radialGradient id={`${id}-puff-${layer}`} cx="0.48" cy="0.34" r="0.66">
              {stop(0.2, SKY.cloud, 0.96)}
              {stop(0.62, mix(SKY.cloud, 62, SKY.shade), 0.78)}
              {stop(1, SKY.shade, 0)}
            </radialGradient>
            <radialGradient id={`${id}-under-${layer}`}>
              {stop(0.3, SKY.shade, 0.75)}
              {stop(1, SKY.shade, 0)}
            </radialGradient>
            <filter id={`${id}-haze-${layer}`} x="-30%" y="-60%" width="160%" height="220%">
              <feGaussianBlur stdDeviation="3.5" />
            </filter>
          </defs>
          {CLOUDS.filter((cloud) => cloud[3] === layer).map(([x, share, scale]) => (
            <g key={x} transform={`translate(${x} ${round(base - ascent * share)}) scale(${scale})`} opacity={layer ? 0.82 : 0.96} filter={`url(#${id}-haze-${layer})`}>
              <ellipse cx="6" cy="22" rx="150" ry="20" fill={`url(#${id}-under-${layer})`} />
              {PUFFS.map(([dx, dy, rx, ry]) => (
                <ellipse key={dx} cx={dx} cy={dy} rx={rx} ry={ry} fill={`url(#${id}-puff-${layer})`} />
              ))}
            </g>
          ))}
        </Layer>
      ))}
      <Layer height={height}>
        <path d={terrain.far.area} fill={`url(#${id}-far)`} />
        <path d={terrain.far.line} fill="none" strokeWidth="5" opacity="0.45" style={{ stroke: palette.ridge }} />
        <path d={terrain.far.lit} fill="none" strokeWidth="1.2" strokeLinecap="round" opacity="0.4" style={{ stroke: palette.ridge }} />
        <path d={terrain.far.shade} fill="none" strokeWidth="1.2" strokeLinecap="round" opacity="0.35" style={{ stroke: palette.deep }} />
        <path d={terrain.far.fringe.join("")} fill="none" strokeWidth="1" strokeLinecap="round" style={{ stroke: mix(palette.ridge, 45, haze) }} />
      </Layer>
    </>
  );
}

/** One of the two hills that cross in front of the word, with its light, hatching and fringe. */
function Slope({ id, frame, slope, which, palette }: { id: string; frame: Frame; slope: Hill; which: "middle" | "near"; palette: Palette }) {
  const { height, base } = frame;
  const near = which === "near";
  const top = near ? base + (height - base) * 0.3 : slope.yAt(540);
  const name = `${id}-${which}`;
  return (
    <>
      <Layer height={height}>
        <defs>
          <linearGradient id={name} x1="0" y1={round(top)} x2="0" y2={near ? height + 30 : height} gradientUnits="userSpaceOnUse">
            {stop(0, mix(palette.ridge, near ? 80 : 58, palette.grass))}
            {stop(near ? 0.4 : 0.28, palette.grass)}
            {stop(1, near ? mix(palette.grass, 45, palette.deep) : palette.deep)}
          </linearGradient>
          <radialGradient id={`${name}-sun`}>
            {stop(0, palette.ridge, 0.85)}
            {stop(1, palette.ridge, 0)}
          </radialGradient>
          <radialGradient id={`${name}-dusk`}>
            {stop(0, palette.deep, 0.75)}
            {stop(1, palette.deep, 0)}
          </radialGradient>
          <clipPath id={`${name}-clip`}>
            <path d={slope.area} />
          </clipPath>
        </defs>
        {/* The near ridge shades the foot of the hill behind it. */}
        {near && (
          <g fill="none" style={{ stroke: palette.deep }}>
            <path d={slope.line} strokeWidth="44" opacity="0.14" />
            <path d={slope.line} strokeWidth="20" opacity="0.2" />
          </g>
        )}
        <path d={slope.area} fill={`url(#${name})`} />
        <g clipPath={`url(#${name}-clip)`}>
          {PATCHES[which].map((patch) => (
            <ellipse key={patch.x} cx={patch.x} cy={round(slope.yAt(patch.x) + patch.depth)} rx={patch.rx} ry={patch.ry} fill={`url(#${name}-${patch.light ? "sun" : "dusk"})`} />
          ))}
          {/* The lit ridge: three strokes that fade into the slope. */}
          <path d={slope.line} fill="none" strokeWidth="26" opacity="0.18" style={{ stroke: palette.ridge }} />
          <path d={slope.line} fill="none" strokeWidth="12" opacity="0.3" style={{ stroke: palette.ridge }} />
          <path d={slope.line} fill="none" strokeWidth="4" opacity="0.65" style={{ stroke: palette.ridge }} />
          <path d={slope.shade} fill="none" strokeWidth="1.5" strokeLinecap="round" opacity="0.62" style={{ stroke: palette.deep }} />
          <path d={slope.lit} fill="none" strokeWidth="1.3" strokeLinecap="round" opacity="0.6" style={{ stroke: palette.ridge }} />
        </g>
      </Layer>
      {slope.fringe.map((d, i) => (
        <Layer key={i} height={height} sway={i ? "wind-late" : "wind"} style={{ transformOrigin: `50% ${round((base / height) * 100)}%` }}>
          <path d={d} fill="none" strokeWidth="1.35" strokeLinecap="round" style={{ stroke: i ? palette.ridge : mix(palette.ridge, 55, palette.grass) }} />
        </Layer>
      ))}
    </>
  );
}

/* ----------------------------------------------------------------------------------------- word */

/** Blur of the four fog copies, as shares of the font size: across and down. */
const FOG_BLUR = [
  [0, 0],
  [0.005, 0.014],
  [0.012, 0.04],
  [0.028, 0.095],
] as const;

function Word({ id, ending, chars, lettering, frame, palette }: { id: string; ending: SinkingFooterEnding; chars: string[]; lettering: Lettering; frame: Frame; palette: Palette }) {
  const { base, height, ascent } = frame;
  const { size, centers } = lettering;
  const top = base - ascent;
  // Paint goes in `style` so that variables and color functions resolve everywhere.
  const letters = ({ filter, ...paint }: { fill: string; stroke?: string; filter?: string }) =>
    chars.map((char, i) => (
      <g key={i} data-letter={i}>
        <text x={centers[i]} y={base} textAnchor="middle" fontSize={size} fontWeight={WEIGHT} filter={filter} style={paint} vectorEffect={paint.stroke ? "non-scaling-stroke" : undefined}>
          {char}
        </text>
      </g>
    ));
  const vertical = (name: string, from: number, to: number, children: ReactNode) => (
    <linearGradient id={`${id}-${name}`} x1="0" y1={round(from)} x2="0" y2={round(to)} gradientUnits="userSpaceOnUse">
      {children}
    </linearGradient>
  );

  if (ending === "fog") {
    // Where each copy fades in and out, as heights above the baseline in shares of the letters. A
    // copy leaves only after the next one has arrived, so no band of the word turns pale.
    const at = (share: number) => round(Math.min(1, (base - ascent * share - top) / (height - top)));
    const bands = [
      [0, 0, at(0.24), at(0.05)],
      [at(0.38), at(0.22), at(0.06), at(-0.07)],
      [at(0.18), at(0.04), at(-0.07), at(-0.19)],
      [at(0), at(-0.13), at(-0.15), 1],
    ];
    return (
      <>
        <defs>
          {vertical("fill", top, height, [
            <stop key="a" offset="0" style={{ stopColor: palette.word }} />,
            <stop key="b" offset="0.78" style={{ stopColor: palette.accent }} />,
          ])}
          {bands.map(([in0, in1, out0, out1], i) => (
            <g key={i}>
              {vertical(
                `band-${i}`,
                top,
                height,
                <>
                  {i > 0 && stop(in0, "#fff", 0)}
                  {i > 0 ? stop(in1, "#fff") : stop(0, "#fff")}
                  {stop(out0, "#fff")}
                  {stop(out1, "#fff", 0)}
                </>,
              )}
              <mask id={`${id}-mask-${i}`} maskUnits="userSpaceOnUse" x="0" y="0" width={VIEW} height={height}>
                <rect width={VIEW} height={height} fill={`url(#${id}-band-${i})`} />
              </mask>
              {i > 0 && (
                <filter id={`${id}-blur-${i}`} x="-40%" y="-40%" width="180%" height="180%" colorInterpolationFilters="sRGB">
                  <feGaussianBlur stdDeviation={`${round(size * FOG_BLUR[i][0])} ${round(size * FOG_BLUR[i][1])}`} />
                </filter>
              )}
            </g>
          ))}
        </defs>
        {bands.map((_, i) => (
          <g key={i} mask={`url(#${id}-mask-${i})`}>
            {letters({ fill: `url(#${id}-fill)`, filter: i ? `url(#${id}-blur-${i})` : undefined })}
          </g>
        ))}
      </>
    );
  }

  if (ending === "torch") {
    const reach = Math.round(Math.max(190, size * 0.85));
    const start = `translate(${round(lettering.left + lettering.width * 0.3)} ${round(base - ascent * 0.5)})`;
    return (
      <>
        <defs>
          {vertical("fill", top, base, [
            <stop key="a" offset="0" style={{ stopColor: palette.word }} />,
            <stop key="b" offset="1" style={{ stopColor: mix(palette.word, 55, palette.accent) }} />,
          ])}
          <radialGradient id={`${id}-beam`}>
            {stop(0.1, "#fff")}
            {stop(0.55, "#fff", 0.55)}
            {stop(1, "#fff", 0)}
          </radialGradient>
          <radialGradient id={`${id}-glow`}>
            {stop(0, palette.accent, 0.2)}
            {stop(1, palette.accent, 0)}
          </radialGradient>
          <mask id={`${id}-light`} maskUnits="userSpaceOnUse" x="0" y="0" width={VIEW} height={height}>
            <circle data-torch="" r={reach} fill={`url(#${id}-beam)`} transform={start} />
          </mask>
        </defs>
        {/* As flat as the room above the light allows, so the glow never ends in a straight edge. */}
        <ellipse data-torch="" rx={round(reach * 1.3)} ry={round(base - ascent * 0.74)} fill={`url(#${id}-glow)`} transform={start} />
        {letters({ fill: "none", stroke: mix("var(--sw-text)", 24, "var(--sw-bg)") })}
        <g mask={`url(#${id}-light)`}>{letters({ fill: `url(#${id}-fill)`, stroke: palette.word })}</g>
      </>
    );
  }

  const ground = ending === "ground";
  return (
    <>
      <defs>
        {vertical("fill", top, ground ? height : base, [
          <stop key="a" offset={ground ? 0 : 0.4} style={{ stopColor: palette.word }} />,
          <stop key="b" offset="1" style={{ stopColor: ground ? "var(--sw-bg)" : palette.wordLow }} />,
        ])}
        {ground &&
          vertical("edge", top, base, [
            <stop key="a" offset="0" style={{ stopColor: mix("var(--sw-text)", 26, "var(--sw-bg)") }} />,
            <stop key="b" offset="0.85" style={{ stopColor: "var(--sw-bg)", stopOpacity: 0 }} />,
          ])}
      </defs>
      {letters(ground ? { fill: `url(#${id}-fill)`, stroke: `url(#${id}-edge)` } : { fill: `url(#${id}-fill)` })}
    </>
  );
}

/* ------------------------------------------------------------------------------ scene (no React) */

/** Scroll distance over which the word rises, and the most one letter waits for the one before. */
const TRAVEL = 300;
const FOLLOW = 20;
/** How much of its height a letter is sunk before the rise. */
const SUNK = 0.7;

interface SceneOptions {
  ending: SinkingFooterEnding;
  rise: boolean;
  count: number;
  lettering: Lettering;
  frame: Frame;
}

/** The nearest ancestor that scrolls on its own, such as a preview box or a dialog. */
function scrollerOf(element: HTMLElement): HTMLElement | null {
  for (let node = element.parentElement; node && node !== document.body && node !== document.documentElement; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight - node.clientHeight > 1) return node;
  }
  return null;
}

/** How far the page still has to move before the bottom of the footer is in view. 0 when it cannot. */
function distanceToEnd(footer: HTMLElement): number {
  const page = document.scrollingElement ?? document.documentElement;
  const scroller = scrollerOf(footer);
  let remaining = page.scrollHeight - page.clientHeight - page.scrollTop;
  let bottom = page.clientHeight || window.innerHeight;
  if (scroller) {
    const box = scroller.getBoundingClientRect();
    remaining = Math.max(0, remaining) + scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop;
    bottom = Math.min(bottom, box.top + scroller.clientTop + scroller.clientHeight);
  }
  return Math.max(0, Math.min(footer.getBoundingClientRect().bottom - bottom, remaining));
}

function createScene(footer: HTMLElement, stage: HTMLElement, button: HTMLElement, options: SceneOptions) {
  const { ending, count, lettering, frame } = options;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const letters = Array.from({ length: count }, (_, i) => stage.querySelectorAll<SVGGElement>(`[data-letter="${i}"]`));
  const lights = stage.querySelectorAll<SVGElement>("[data-torch]");
  const swaying = Array.from(stage.querySelectorAll<SVGSVGElement>("[data-sway]"));
  const follow = count > 1 ? Math.min(FOLLOW, TRAVEL / 2 / (count - 1)) : 0;
  const span = TRAVEL - follow * Math.max(0, count - 1);
  const push = new Float32Array(count * 2);
  const written = new Array<string>(count).fill("");
  let unit = 1;
  let travelled = TRAVEL;
  let goal = TRAVEL;
  let hovered = -1;
  let visible = false;
  let raf = 0;
  let last = 0;
  let time = 0;
  let pointer: { x: number; y: number } | null = null;
  let light = { x: lettering.left + lettering.width * 0.3, y: frame.base - frame.ascent * 0.5 };
  let animations: Animation[] = [];

  const read = () => {
    goal = options.rise && !reduced.matches ? TRAVEL - Math.min(TRAVEL, distanceToEnd(footer)) : TRAVEL;
  };

  /** Moves letters and light toward where they belong. Returns true while something still moves. */
  const apply = (dt: number) => {
    const still = reduced.matches || dt <= 0;
    const ease = still ? 1 : 1 - Math.exp(-dt * 13);
    let moving = false;
    travelled += (goal - travelled) * ease;
    if (Math.abs(goal - travelled) < 0.5) travelled = goal;
    else moving = true;

    const lift = (ending === "fog" || ending === "ground" ? 1 : -1) * 8 * unit;
    for (let i = 0; i < count; i++) {
      const p = options.rise && !reduced.matches ? clamp01((travelled - i * follow) / span) : 1;
      const sunk = (1 - p) * (1 - p) * frame.ascent * SUNK;
      // The letter under the pointer moves most; its neighbors are nudged aside.
      const away = hovered < 0 ? 9 : i - hovered;
      const near = Math.abs(away);
      const wantX = near === 1 ? Math.sign(away) * 3 * unit : near === 2 ? Math.sign(away) * unit : 0;
      const wantY = near === 0 ? lift : near === 1 ? lift * 0.35 : 0;
      for (const [axis, want] of [wantX, wantY].entries()) {
        const at = i * 2 + axis;
        push[at] += (want - push[at]) * ease;
        if (Math.abs(want - push[at]) < 0.05) push[at] = want;
        else moving = true;
      }
      const transform = `translate(${push[i * 2].toFixed(2)} ${(sunk + push[i * 2 + 1]).toFixed(2)})`;
      if (transform === written[i]) continue;
      written[i] = transform;
      for (const node of letters[i]) node.setAttribute("transform", transform);
    }

    if (ending === "torch") {
      // The light only walks while it can be seen, so the loop sleeps offscreen.
      const walks = visible && !pointer && !reduced.matches;
      if (walks) time += Math.max(0, dt);
      const goalX = pointer ? pointer.x : lettering.left + lettering.width * (0.5 - 0.44 * Math.cos(time * 0.42 + 1.1));
      const goalY = pointer ? pointer.y : frame.base - frame.ascent * (0.5 + 0.22 * Math.sin(time * 0.9));
      const chase = still ? 1 : 1 - Math.exp(-dt * 9);
      light = { x: light.x + (goalX - light.x) * chase, y: light.y + (goalY - light.y) * chase };
      for (const node of lights) node.setAttribute("transform", `translate(${light.x.toFixed(1)} ${light.y.toFixed(1)})`);
      if (walks) moving = true;
      if (Math.hypot(goalX - light.x, goalY - light.y) > 0.5) moving = true;
    }
    return moving;
  };

  const tick = (now: number) => {
    raf = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    if (apply(dt)) wake();
    else last = 0;
  };
  const wake = () => {
    if (!raf) raf = requestAnimationFrame(tick);
  };

  const onScroll = () => {
    // Offscreen the word cannot be seen; the observer reads again when it can.
    if (!visible) return;
    read();
    if (goal !== travelled) wake();
  };

  const onResize = () => {
    unit = stage.clientWidth ? VIEW / stage.clientWidth : 1;
    onScroll();
    wake();
  };

  const toView = (event: PointerEvent) => {
    const box = stage.getBoundingClientRect();
    if (!box.width) return null;
    const scale = VIEW / box.width;
    return { x: (event.clientX - box.left) * scale, y: (event.clientY - box.top) * scale };
  };
  const onTorch = (event: PointerEvent) => {
    if (ending !== "torch" || event.pointerType === "touch") return;
    pointer = toView(event);
    wake();
  };
  const onTorchLeave = () => {
    pointer = null;
    wake();
  };
  const onHover = (event: PointerEvent) => {
    if (event.pointerType === "touch") return;
    const at = toView(event);
    if (!at) return;
    let best = -1;
    let distance = lettering.size * 0.45;
    lettering.centers.forEach((center, i) => {
      if (Math.abs(center - at.x) < distance) {
        distance = Math.abs(center - at.x);
        best = i;
      }
    });
    if (best !== hovered) {
      hovered = best;
      wake();
    }
  };
  const onLeave = () => {
    hovered = -1;
    wake();
  };

  /** Clouds drift and the grass leans, only while seen. */
  const animate = () => {
    for (const animation of animations) animation.cancel();
    animations = [];
    if (reduced.matches) return;
    animations = swaying.map((node, i) => {
      const cloud = node.dataset.sway?.startsWith("cloud");
      const reach = node.dataset.sway === "cloud-far" ? 1.2 : 2.4;
      const frames = cloud ? [{ transform: `translateX(-${reach}%)` }, { transform: `translateX(${reach}%)` }] : [{ transform: "skewX(-1.6deg)" }, { transform: "skewX(2.2deg) translateX(1px)" }];
      const animation = node.animate(frames, {
        duration: cloud ? 26000 + i * 9000 : 2600 + (i % 3) * 450,
        delay: cloud ? -9000 * (i + 1) : -700 * i,
        direction: "alternate",
        easing: "ease-in-out",
        iterations: Infinity,
      });
      if (!visible) animation.pause();
      return animation;
    });
  };

  const onMotionChange = () => {
    animate();
    onResize();
  };

  const viewer = new IntersectionObserver((entries) => {
    visible = entries.some((entry) => entry.isIntersecting);
    for (const animation of animations) {
      if (visible) animation.play();
      else animation.pause();
    }
    if (visible) onScroll();
    if (visible && ending === "torch") wake();
  });
  viewer.observe(stage);
  const resizer = new ResizeObserver(onResize);
  resizer.observe(footer);
  resizer.observe(document.body);

  // Start where the page already is, without a move.
  unit = stage.clientWidth ? VIEW / stage.clientWidth : 1;
  read();
  travelled = goal;
  apply(0);
  animate();

  window.addEventListener("scroll", onScroll, { capture: true, passive: true });
  window.addEventListener("resize", onResize);
  reduced.addEventListener("change", onMotionChange);
  stage.addEventListener("pointermove", onTorch);
  stage.addEventListener("pointerleave", onTorchLeave);
  stage.addEventListener("pointercancel", onTorchLeave);
  button.addEventListener("pointermove", onHover);
  button.addEventListener("pointerleave", onLeave);
  button.addEventListener("pointercancel", onLeave);

  return () => {
    if (raf) cancelAnimationFrame(raf);
    for (const animation of animations) animation.cancel();
    viewer.disconnect();
    resizer.disconnect();
    window.removeEventListener("scroll", onScroll, { capture: true });
    window.removeEventListener("resize", onResize);
    reduced.removeEventListener("change", onMotionChange);
    stage.removeEventListener("pointermove", onTorch);
    stage.removeEventListener("pointerleave", onTorchLeave);
    stage.removeEventListener("pointercancel", onTorchLeave);
    button.removeEventListener("pointermove", onHover);
    button.removeEventListener("pointerleave", onLeave);
    button.removeEventListener("pointercancel", onLeave);
  };
}

/* ------------------------------------------------------------------------------------ component */

const linkClass = "inline-flex min-h-9 items-center rounded-sm text-sm text-[var(--sw-muted)] transition-colors hover:text-[var(--sw-text)] focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11";

export function SinkingWordmarkFooter({
  ending = "hills",
  wordmark = "Driftwell",
  brand,
  description = "A calm place for plans, notes and the work that follows them.",
  columns = DEFAULT_COLUMNS,
  social,
  legal,
  colors,
  rise = true,
  className,
}: SinkingWordmarkFooterProps) {
  const id = `sinking-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const chars = Array.from(wordmark.trim());
  const word = chars.join("");
  const [measured, setMeasured] = useState<{ word: string; lettering: Lettering } | null>(null);
  const lettering = measured?.word === word ? measured.lettering : estimate(chars);
  const frame = frameOf(ending, lettering.size);
  const palette = paletteOf(ending, colors);
  const terrain = ending === "hills" ? land(frame) : null;
  const footerRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const latest = useRef<SceneOptions | null>(null);
  const signature = `${word}|${lettering.size}|${lettering.centers.join(",")}`;

  // Measure with the font that is really used, again once web fonts arrive.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    let alive = true;
    const run = () => {
      const next = measure(Array.from(word), getComputedStyle(stage).fontFamily);
      if (alive && next) setMeasured({ word, lettering: next });
    };
    const frameId = requestAnimationFrame(run);
    document.fonts?.ready.then(run, () => {});
    return () => {
      alive = false;
      cancelAnimationFrame(frameId);
    };
  }, [word]);

  useEffect(() => {
    latest.current = { ending, rise, count: chars.length, lettering, frame };
  });

  useEffect(() => {
    const footer = footerRef.current;
    const stage = stageRef.current;
    const button = buttonRef.current;
    const options = latest.current;
    if (!footer || !stage || !button || !options) return;
    return createScene(footer, stage, button, options);
  }, [ending, rise, signature]);

  const toTop = () => {
    const footer = footerRef.current;
    if (!footer) return;
    const behavior: ScrollBehavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    const scroller = scrollerOf(footer);
    if (scroller) scroller.scrollTo({ top: 0, behavior });
    else window.scrollTo({ top: 0, behavior });
  };

  const percent = (value: number, of: number) => `${round((value / of) * 100)}%`;
  const style = {
    "--sw-bg": colors?.background ?? "var(--background)",
    "--sw-text": colors?.text ?? "var(--foreground)",
    "--sw-muted": colors?.text ? mix("var(--sw-text)", 74, "var(--sw-bg)") : "var(--muted-foreground)",
  } as CSSProperties;

  return (
    <footer ref={footerRef} className={cn("@container relative isolate w-full overflow-hidden bg-[var(--sw-bg)] text-[var(--sw-text)]", className)} style={style}>
      {ending === "ground" && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 [mask-image:linear-gradient(90deg,#000,transparent_24%,transparent_76%,#000)]"
          style={{ backgroundImage: `repeating-linear-gradient(45deg, ${mix(palette.accent, 11, "transparent")} 0 1px, transparent 1px 11px)` }}
        />
      )}
      <div className="mx-auto grid w-full max-w-6xl gap-x-10 gap-y-9 px-6 pt-12 pb-6 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)] @3xl:px-10 @3xl:pt-16">
        <div className="flex flex-col items-start gap-3 @3xl:row-span-2">
          <a href="#" className="inline-flex min-h-11 items-center gap-2 rounded-sm text-2xl font-semibold tracking-tight focus-visible:ring-2 focus-visible:ring-ring">
            {brand ?? wordmark}
          </a>
          {description && <p className="max-w-xs text-sm leading-relaxed text-[var(--sw-muted)]">{description}</p>}
          {social && social.length > 0 && (
            <ul className="-ml-2.5 flex flex-wrap">
              {social.map((item, i) => {
                const Icon = SOCIAL_ICONS[i % SOCIAL_ICONS.length];
                return (
                  <li key={`${item.label}-${i}`}>
                    <a href={item.href} aria-label={item.label} className="inline-flex size-11 items-center justify-center rounded-md text-[var(--sw-muted)] transition-colors hover:text-[var(--sw-text)] focus-visible:ring-2 focus-visible:ring-ring">
                      {item.icon ?? <Icon className="size-[18px]" aria-hidden="true" />}
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        {columns.length > 0 && (
          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-6 gap-y-8 @xl:grid-cols-[repeat(var(--columns),minmax(0,1fr))]" style={{ "--columns": Math.min(4, columns.length) } as CSSProperties}>
            {columns.map((column, i) => (
              <div key={`${column.title}-${i}`}>
                <h3 className="mb-1.5 text-sm font-semibold">{column.title}</h3>
                <ul>
                  {column.links.map((link, j) => (
                    <li key={`${link.label}-${j}`}>
                      <a href={link.href} className={linkClass}>
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        )}
        <div className="text-xs text-[var(--sw-muted)] @3xl:col-start-2">{legal ?? `© ${wordmark}. All rights reserved.`}</div>
      </div>

      <div ref={stageRef} className="relative w-full overflow-hidden font-sans tracking-normal" style={{ aspectRatio: `${VIEW} / ${frame.height}` }}>
        {terrain && <Sky id={id} frame={frame} terrain={terrain} palette={palette} />}
        <Layer height={frame.height}>
          <Word id={id} ending={ending} chars={chars} lettering={lettering} frame={frame} palette={palette} />
        </Layer>
        {terrain && (
          <>
            <Slope id={id} frame={frame} slope={terrain.middle} which="middle" palette={palette} />
            <Slope id={id} frame={frame} slope={terrain.near} which="near" palette={palette} />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-70 mix-blend-soft-light [mask-image:linear-gradient(transparent_8%,#000_50%)]"
              style={{ backgroundImage: `url("${paperGrain({ seed: "sinking-footer", opacity: 0.85 })}")` }}
            />
          </>
        )}
        <button
          ref={buttonRef}
          type="button"
          aria-label="Back to top"
          onClick={toTop}
          className="absolute min-h-11 min-w-11 cursor-pointer rounded-lg focus-visible:ring-2 focus-visible:ring-ring"
          style={{
            left: percent(Math.max(8, lettering.left), VIEW),
            width: percent(Math.min(VIEW - 16, lettering.width), VIEW),
            top: percent(frame.base - frame.ascent, frame.height),
            height: percent(frame.ascent, frame.height),
          }}
        />
      </div>
    </footer>
  );
}
