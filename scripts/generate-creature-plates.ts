import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRandom } from "../src/lib/random";

/**
 * Generates six original high-contrast grayscale creature plates into `public/studio/creatures/`:
 * - #302 Dither Mode Plate (portrait 720x960): heron, carp, stag-beetle, sea-serpent
 * - #294 Hotspot Specimen Hero (landscape 960x540, symmetric dorsal): moth, beetle
 *
 * Uses `rsvg-convert` to rasterize procedural vector artwork and `magick -limit memory 256MiB`
 * to write grayscale WebP files capped at 60 kB each. Deterministic and reproducible.
 */

const OUT_DIR = path.join(process.cwd(), "public/studio/creatures");
const MAX_BYTES = 60 * 1024;

const f = (n: number) => n.toFixed(1);
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

function gray(l: number): string {
  const v = Math.round(clamp(l, 0, 1) * 255);
  const h = v.toString(16).padStart(2, "0");
  return `#${h}${h}${h}`;
}

function cubicPoint(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  p3: [number, number],
  t: number,
): { x: number; y: number; tx: number; ty: number } {
  const u = 1 - t;
  const x = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
  const y = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
  const dx =
    3 * u * u * (p1[0] - p0[0]) +
    6 * u * t * (p2[0] - p1[0]) +
    3 * t * t * (p3[0] - p2[0]);
  const dy =
    3 * u * u * (p1[1] - p0[1]) +
    6 * u * t * (p2[1] - p1[1]) +
    3 * t * t * (p3[1] - p2[1]);
  const len = Math.hypot(dx, dy) || 1;
  return { x, y, tx: dx / len, ty: dy / len };
}

/* ========================================================================== */
/*  1. HERON (720 x 960) — Monumental cropped head, dagger bill, S-neck       */
/* ========================================================================== */

function drawHeron(): string {
  const W = 720;
  const H = 960;
  const rnd = createRandom("creature-heron-v3");
  const defs: string[] = [];
  const layers: string[] = [];

  defs.push(`
    <linearGradient id="h-neck-vol" x1="0.1" y1="0.05" x2="0.92" y2="0.9">
      <stop offset="0" stop-color="#f8f8f8"/>
      <stop offset="0.34" stop-color="#aeaeae"/>
      <stop offset="0.68" stop-color="#3c3c3c"/>
      <stop offset="1" stop-color="#0b0b0b"/>
    </linearGradient>
    <linearGradient id="h-beak-top" x1="0" y1="0" x2="1" y2="0.35">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="0.45" stop-color="#dcdcdc"/>
      <stop offset="0.82" stop-color="#7c7c7c"/>
      <stop offset="1" stop-color="#3e3e3e"/>
    </linearGradient>
    <linearGradient id="h-beak-bot" x1="0" y1="0" x2="1" y2="0.3">
      <stop offset="0" stop-color="#bababa"/>
      <stop offset="0.52" stop-color="#545454"/>
      <stop offset="1" stop-color="#141414"/>
    </linearGradient>
    <radialGradient id="h-crown" cx="0.36" cy="0.24" r="0.78">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="0.38" stop-color="#d2d2d2"/>
      <stop offset="0.74" stop-color="#525252"/>
      <stop offset="1" stop-color="#101010"/>
    </radialGradient>
    <linearGradient id="h-wing-base" x1="0" y1="0" x2="1" y2="0.8">
      <stop offset="0" stop-color="#9e9e9e"/>
      <stop offset="0.45" stop-color="#484848"/>
      <stop offset="1" stop-color="#121212"/>
    </linearGradient>
    <radialGradient id="h-iris" cx="0.44" cy="0.42" r="0.58">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="0.58" stop-color="#dadada"/>
      <stop offset="0.86" stop-color="#767676"/>
      <stop offset="1" stop-color="#181818"/>
    </radialGradient>
    <filter id="h-soft" x="-10%" y="-10%" width="120%" height="120%">
      <feGaussianBlur stdDeviation="2.5"/>
    </filter>
  `);

  layers.push(`<rect width="${W}" height="${H}" fill="#000000"/>`);

  // 1. Sleek layered folded wing shoulder & long streaming scapular feathers on lower-right.
  const wingPath = "M 492 566 C 626 562, 712 638, 745 755 L 745 985 L 445 985 Z";
  defs.push(`<clipPath id="h-wing-clip"><path d="${wingPath}"/></clipPath>`);
  const wingPlumes: string[] = [];
  wingPlumes.push(`<path d="${wingPath}" fill="url(#h-wing-base)"/>`);
  for (let i = 0; i < 24; i++) {
    const u = i / 23;
    const x0 = 474 + u * 215;
    const y0 = 568 + u * 180;
    const x1 = x0 + 165 + (i % 3) * 32;
    const y1 = y0 + 295 + (i % 2) * 34;
    const cx = (x0 + x1) * 0.5 + 26;
    const cy = (y0 + y1) * 0.5 - 18;
    const lit = clamp(0.92 - u * 0.34 + (i % 2) * 0.12, 0.34, 0.96);
    wingPlumes.push(`
      <path d="M ${f(x0)} ${f(y0)} Q ${f(cx)} ${f(cy)} ${f(x1)} ${f(y1)}" stroke="#070707" stroke-width="26" fill="none" stroke-linecap="round"/>
      <path d="M ${f(x0)} ${f(y0)} Q ${f(cx)} ${f(cy)} ${f(x1)} ${f(y1)}" stroke="${gray(lit * 0.62)}" stroke-width="19" fill="none" stroke-linecap="round"/>
      <path d="M ${f(x0 - 4)} ${f(y0 - 2)} Q ${f(cx - 4)} ${f(cy - 2)} ${f(x1 - 4)} ${f(y1 - 2)}" stroke="${gray(lit)}" stroke-width="6.2" fill="none" stroke-linecap="round"/>
      <path d="M ${f(x0 - 1)} ${f(y0)} Q ${f(cx - 1)} ${f(cy)} ${f(x1 - 1)} ${f(y1)}" stroke="${gray(clamp(lit + 0.12, 0, 1))}" stroke-width="1.6" fill="none" opacity="0.85"/>
    `);
  }
  // Secondary lower primary flight feathers filling the lower-right edge completely.
  for (let i = 0; i < 10; i++) {
    const u = i / 9;
    const x0 = 528 + u * 188;
    const y0 = 708 + u * 140;
    const x1 = x0 + 96;
    const y1 = y0 + 250;
    const lit = clamp(0.76 - u * 0.24 + (i % 2) * 0.1, 0.28, 0.88);
    wingPlumes.push(`
      <path d="M ${f(x0)} ${f(y0)} Q ${f(x0 + 54)} ${f(y0 + 110)} ${f(x1)} ${f(y1)}" stroke="#060606" stroke-width="24" fill="none" stroke-linecap="round"/>
      <path d="M ${f(x0)} ${f(y0)} Q ${f(x0 + 54)} ${f(y0 + 110)} ${f(x1)} ${f(y1)}" stroke="${gray(lit * 0.58)}" stroke-width="17" fill="none" stroke-linecap="round"/>
      <path d="M ${f(x0 - 3)} ${f(y0 - 2)} Q ${f(x0 + 51)} ${f(y0 + 108)} ${f(x1 - 3)} ${f(y1 - 2)}" stroke="${gray(lit)}" stroke-width="5.2" fill="none" stroke-linecap="round"/>
    `);
  }
  layers.push(`<g clip-path="url(#h-wing-clip)">${wingPlumes.join("")}</g>`);
  layers.push(`<path d="M 522 570 C 626 578, 696 642, 734 738" stroke="#f4f4f4" stroke-width="5" fill="none" stroke-linecap="round" opacity="0.88"/>`);

  // 2. Sculptural occipital crest plumes arcing gracefully into upper-right negative space.
  const plumes: string[] = [];
  const plumeSpecs = [
    { p0: [484, 344] as [number, number], p1: [575, 258] as [number, number], p2: [656, 224] as [number, number], p3: [728, 172] as [number, number], w: 20, hi: 0.98 },
    { p0: [502, 368] as [number, number], p1: [596, 304] as [number, number], p2: [672, 286] as [number, number], p3: [734, 252] as [number, number], w: 16, hi: 0.88 },
    { p0: [466, 330] as [number, number], p1: [538, 218] as [number, number], p2: [612, 162] as [number, number], p3: [684, 108] as [number, number], w: 15, hi: 0.94 },
  ];
  for (const pl of plumeSpecs) {
    const steps = 32;
    const upper: string[] = [];
    const lower: string[] = [];
    const barbs: string[] = [];
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const pt = cubicPoint(pl.p0, pl.p1, pl.p2, pl.p3, t);
      const nx = -pt.ty;
      const ny = pt.tx;
      const taper = Math.sin(t * Math.PI * 0.86 + 0.14) * (1 - t * 0.45);
      const hw = pl.w * taper;
      upper.push(`${s === 0 ? "M" : "L"} ${f(pt.x + nx * hw)} ${f(pt.y + ny * hw)}`);
      lower.unshift(`L ${f(pt.x - nx * hw * 0.78)} ${f(pt.y - ny * hw * 0.78)}`);
      if (s > 3 && s < steps - 1 && s % 2 === 0) {
        barbs.push(`<line x1="${f(pt.x)}" y1="${f(pt.y)}" x2="${f(pt.x + nx * hw * 1.08 - pt.tx * 9)}" y2="${f(pt.y + ny * hw * 1.08 - pt.ty * 9)}" stroke="${gray(pl.hi)}" stroke-width="1.5" opacity="0.78"/>`);
      }
    }
    plumes.push(`
      <path d="${upper.join(" ")} ${lower.join(" ")} Z" fill="${gray(pl.hi * 0.34)}" stroke="${gray(pl.hi * 0.85)}" stroke-width="1.8"/>
      ${barbs.join("")}
      <path d="M ${f(pl.p0[0])} ${f(pl.p0[1])} C ${f(pl.p1[0])} ${f(pl.p1[1])}, ${f(pl.p2[0])} ${f(pl.p2[1])}, ${f(pl.p3[0])} ${f(pl.p3[1])}" stroke="${gray(pl.hi)}" stroke-width="3.2" fill="none" stroke-linecap="round"/>
    `);
  }
  layers.push(`<g>${plumes.join("")}</g>`);

  // 3. Monumental S-neck clipped cleanly.
  const neckSpine: [[number, number], [number, number], [number, number], [number, number]] = [
    [452, 430],
    [592, 548],
    [292, 698],
    [352, 975],
  ];
  const neckContour =
    "M 342 418 C 430 492, 444 562, 316 672 C 216 762, 186 868, 206 978 L 595 978 C 562 858, 558 748, 622 652 C 684 558, 646 432, 506 346 Z";
  defs.push(`<clipPath id="h-neck-clip"><path d="${neckContour}"/></clipPath>`);
  layers.push(`<path d="${neckContour}" fill="url(#h-neck-vol)"/>`);

  const neckLayers: string[] = [];
  neckLayers.push(`
    <!-- Smooth sunlit front-left sculptural chest volume -->
    <path d="M 346 426 C 438 504, 448 576, 326 686 C 234 768, 212 872, 228 978 L 366 978 C 344 868, 372 762, 452 680 C 544 586, 518 484, 416 406 Z" fill="#ececec" opacity="0.78" filter="url(#h-soft)"/>
    <!-- Deep charcoal shadow trough along rear-right curve -->
    <path d="M 502 370 C 622 456, 654 564, 592 666 C 530 768, 524 868, 560 978 L 625 978 L 655 550 Z" fill="#0c0c0c" opacity="0.82" filter="url(#h-soft)"/>
    <!-- Classic dark heron throat stripe -->
    <path d="M 386 462 C 450 532, 448 608, 358 712 C 308 772, 298 872, 318 978" stroke="#101010" stroke-width="32" fill="none" stroke-linecap="round" opacity="0.7" filter="url(#h-soft)"/>
  `);

  // Shingled sculptural neck feathers.
  const rows = 18;
  for (let r = rows; r >= 0; r--) {
    const t = r / rows;
    const pt = cubicPoint(neckSpine[0], neckSpine[1], neckSpine[2], neckSpine[3], t);
    const nx = -pt.ty;
    const ny = pt.tx;
    const halfWidth = 90 + t * 92 + Math.sin(t * Math.PI) * 24;
    const cols = Math.round(6 + t * 4);
    for (let c = 0; c < cols; c++) {
      const stagger = r % 2 === 0 ? 0 : 0.45;
      const u = ((c + stagger) / cols) * 2 - 1;
      if (Math.abs(u) > 1.05) continue;
      const px = pt.x + nx * u * halfWidth * 0.92;
      const py = pt.y + ny * u * halfWidth * 0.92;
      const ang = (Math.atan2(pt.ty, pt.tx) * 180) / Math.PI + u * 12;
      const flen = 58 + t * 46;
      const fwid = 18 + t * 11;

      const throatBand = Math.abs(u + 0.18) < 0.2 && t > 0.14 ? -0.36 : 0;
      const baseLit = clamp(0.78 - u * 0.44 + throatBand + (rnd.next() - 0.5) * 0.06, 0.12, 0.98);
      const bodyTone = clamp(baseLit * 0.7, 0.07, 0.84);
      const rimTone = clamp(baseLit + 0.18, 0.28, 1.0);

      neckLayers.push(`
        <g transform="translate(${f(px)} ${f(py)}) rotate(${f(ang)})">
          <path d="M -2 ${f(-fwid * 0.88)} C ${f(flen * 0.46)} ${f(-fwid * 1.02)}, ${f(flen * 0.9)} ${f(-fwid * 0.48)}, ${f(flen + 5)} 2 C ${f(flen * 0.84)} ${f(fwid * 0.8)}, ${f(flen * 0.38)} ${f(fwid * 1.0)}, -2 ${f(fwid * 0.82)} Z" fill="#060606" opacity="0.62"/>
          <path d="M 0 ${f(-fwid * 0.76)} C ${f(flen * 0.44)} ${f(-fwid * 0.86)}, ${f(flen * 0.86)} ${f(-fwid * 0.38)}, ${f(flen)} 0 C ${f(flen * 0.84)} ${f(fwid * 0.5)}, ${f(flen * 0.42)} ${f(fwid * 0.76)}, 0 ${f(fwid * 0.66)} Z" fill="${gray(bodyTone)}"/>
          <path d="M 2 ${f(-fwid * 0.6)} C ${f(flen * 0.44)} ${f(-fwid * 0.68)}, ${f(flen * 0.84)} ${f(-fwid * 0.24)}, ${f(flen * 0.94)} 0 C ${f(flen * 0.68)} ${f(fwid * 0.04)}, ${f(flen * 0.35)} ${f(-fwid * 0.05)}, 2 ${f(-fwid * 0.16)} Z" fill="${gray(rimTone)}" opacity="0.88"/>
          <line x1="2" y1="0" x2="${f(flen * 0.9)}" y2="0" stroke="${gray(clamp(rimTone + 0.1, 0, 1))}" stroke-width="1.4" opacity="0.8"/>
        </g>
      `);
    }
  }
  // Crisp luminous breast plumes draped neatly INSIDE the neck silhouette!
  for (let i = 0; i < 12; i++) {
    const u = i / 11;
    const sx = 292 + u * 155;
    const sy = 648 + u * 96;
    const len = 195 + (i % 3) * 35;
    const bend = -26 + u * 42;
    const tone = clamp(0.98 - u * 0.28, 0.5, 1.0);
    neckLayers.push(`
      <path d="M ${f(sx)} ${f(sy)} Q ${f(sx + bend * 0.42)} ${f(sy + len * 0.5)} ${f(sx + bend)} ${f(sy + len)}" stroke="#070707" stroke-width="8" fill="none" stroke-linecap="round" opacity="0.68"/>
      <path d="M ${f(sx)} ${f(sy)} Q ${f(sx + bend * 0.42)} ${f(sy + len * 0.5)} ${f(sx + bend)} ${f(sy + len)}" stroke="${gray(tone * 0.78)}" stroke-width="4.8" fill="none" stroke-linecap="round"/>
      <path d="M ${f(sx - 1.2)} ${f(sy)} Q ${f(sx + bend * 0.42 - 1.2)} ${f(sy + len * 0.5)} ${f(sx + bend)} ${f(sy + len)}" stroke="${gray(tone)}" stroke-width="2" fill="none" stroke-linecap="round"/>
    `);
  }
  layers.push(`<g clip-path="url(#h-neck-clip)">${neckLayers.join("")}</g>`);
  // Crisp luminous rim light hugging the S-curve breast edge!
  layers.push(`<path d="M 344 426 C 424 494, 434 562, 314 674 C 220 762, 194 862, 210 966" stroke="#ffffff" stroke-width="4.2" fill="none" stroke-linecap="round" opacity="0.88"/>`);

  // 4. Sculpted Monumental Heron Head & Crown.
  layers.push(`
    <path d="M 282 378 C 304 302, 396 272, 496 300 C 556 318, 588 374, 560 444 C 532 508, 442 518, 364 480 C 314 456, 274 416, 282 378 Z" fill="url(#h-crown)"/>
    <path d="M 304 352 C 354 294, 442 284, 518 318 C 460 314, 384 328, 326 364 Z" fill="#ffffff"/>
    <path d="M 294 374 C 352 332, 434 316, 536 346 C 570 358, 578 394, 550 422 C 498 388, 424 368, 348 390 Z" fill="#0c0c0c"/>
    <path d="M 318 424 C 378 412, 458 412, 520 446 C 482 490, 394 488, 332 450 Z" fill="#ececec"/>
  `);

  const headFeathers: string[] = [];
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * Math.PI * 2;
    const rad = 42 + (i % 3) * 26;
    const hx = 432 + Math.cos(a) * rad * 1.18;
    const hy = 392 + Math.sin(a) * rad * 0.72;
    if (Math.hypot(hx - 384, hy - 376) < 46) continue;
    const inDarkBand = hy > 332 && hy < 394 && hx > 360;
    const lit = inDarkBand ? 0.22 + rnd.next() * 0.16 : 0.76 + rnd.next() * 0.22;
    const ang = -10 + (hy - 392) * 0.25;
    headFeathers.push(`
      <g transform="translate(${f(hx)} ${f(hy)}) rotate(${f(ang)})">
        <path d="M -10 0 Q 8 -5.5 24 0 Q 8 5.5 -10 0 Z" fill="${gray(lit * 0.56)}" stroke="${gray(lit)}" stroke-width="1.3"/>
      </g>
    `);
  }
  layers.push(`<g>${headFeathers.join("")}</g>`);

  // 5. Monumental Razor-Sharp Dagger Bill.
  layers.push(`
    <path d="M -12 332 L 332 414 L 340 448 C 258 446, 134 402, -12 332 Z" fill="url(#h-beak-bot)" stroke="#080808" stroke-width="3"/>
    <path d="M -18 328 C 122 368, 240 392, 348 408 L 342 422 C 234 406, 118 380, -18 328 Z" fill="#040404"/>
    <path d="M -24 322 C 118 326, 246 338, 342 360 L 350 406 C 238 392, 112 364, -24 322 Z" fill="url(#h-beak-top)"/>
    <path d="M -10 326 C 122 330, 244 344, 336 364" stroke="#ffffff" stroke-width="6" fill="none" stroke-linecap="round"/>
    <path d="M 48 360 C 154 404, 250 432, 326 438" stroke="#dcdcdc" stroke-width="2.6" fill="none" opacity="0.82"/>
    <path d="M 218 362 C 248 366, 278 372, 304 378 C 278 382, 246 376, 218 368 Z" fill="#080808"/>
    <path d="M 222 360 C 252 364, 282 370, 306 376" stroke="#ffffff" stroke-width="1.8" fill="none"/>
    <path d="M 312 364 C 336 362, 356 364, 370 370 L 364 390 C 344 392, 324 390, 312 382 Z" fill="#c2c2c2" stroke="#141414" stroke-width="1.8"/>
  `);

  // 6. Piercing Monumental Heron Eye.
  const ex = 388;
  const ey = 376;
  const irisRays: string[] = [];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    irisRays.push(`<line x1="${f(ex + Math.cos(a) * 14)}" y1="${f(ey + Math.sin(a) * 14)}" x2="${f(ex + Math.cos(a) * 26)}" y2="${f(ey + Math.sin(a) * 26)}" stroke="#2c2c2c" stroke-width="1.6" opacity="0.5"/>`);
  }
  layers.push(`
    <ellipse cx="${ex}" cy="${ey}" rx="39" ry="33" fill="#050505"/>
    <ellipse cx="${ex}" cy="${ey}" rx="33" ry="28" fill="none" stroke="#f0f0f0" stroke-width="3.2"/>
    <circle cx="${ex}" cy="${ey}" r="26" fill="url(#h-iris)"/>
    ${irisRays.join("")}
    <circle cx="${ex}" cy="${ey}" r="25.5" fill="none" stroke="#101010" stroke-width="3.5"/>
    <circle cx="${ex - 1}" cy="${ey}" r="13.5" fill="#000000"/>
    <path d="M ${ex - 34} ${ey - 10} C ${ex - 16} ${ey - 34}, ${ex + 20} ${ey - 34}, ${ex + 35} ${ey - 8} C ${ex + 18} ${ey - 20}, ${ex - 14} ${ey - 21}, ${ex - 34} ${ey - 10} Z" fill="#060606"/>
    <ellipse cx="${ex - 8}" cy="${ey - 7}" rx="7" ry="5" fill="#ffffff" transform="rotate(-24 ${ex - 8} ${ey - 7})"/>
    <circle cx="${ex + 8}" cy="${ey + 7}" r="2.8" fill="#eaeaea"/>
  `);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs.join("")}</defs>${layers.join("")}</svg>`;
}

/* ========================================================================== */
/*  2. CARP (720 x 960) — Regal Ukiyo-e Koi with soaring scalloped fins       */
/* ========================================================================== */

function drawCarp(): string {
  const W = 720;
  const H = 960;
  const rnd = createRandom("creature-carp-v3");
  const defs: string[] = [];
  const layers: string[] = [];

  defs.push(`
    <linearGradient id="c-body" x1="0.12" y1="0.08" x2="0.88" y2="0.92">
      <stop offset="0" stop-color="#f6f6f6"/>
      <stop offset="0.38" stop-color="#a2a2a2"/>
      <stop offset="0.72" stop-color="#3c3c3c"/>
      <stop offset="1" stop-color="#0d0d0d"/>
    </linearGradient>
    <linearGradient id="c-head" x1="0.2" y1="0.05" x2="0.85" y2="0.95">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="0.36" stop-color="#cacaca"/>
      <stop offset="0.72" stop-color="#525252"/>
      <stop offset="1" stop-color="#121212"/>
    </linearGradient>
    <radialGradient id="c-eye" cx="0.42" cy="0.4" r="0.58">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="0.58" stop-color="#cccccc"/>
      <stop offset="1" stop-color="#1c1c1c"/>
    </radialGradient>
  `);

  layers.push(`<rect width="${W}" height="${H}" fill="#000000"/>`);

  // Dynamic sweeping Koi curve shifted cleanly so soaring dorsal fin peaks sit inside the frame with electric negative space!
  const spine: [[number, number], [number, number], [number, number], [number, number]] = [
    [164, 382],
    [390, 442],
    [474, 712],
    [192, 995],
  ];

  // 1. Soaring Scalloped Ribbed Dorsal Fin Crest (curved dramatic wave lobes inside the frame, inspired by Ukiyo-e silk fins!).
  const dorsalRays: string[] = [];
  const dOuter: [number, number][] = [];
  const dBase: [number, number][] = [];
  const dCount = 24;
  for (let i = 0; i <= dCount; i++) {
    const u = i / dCount;
    const t = 0.2 + u * 0.64;
    const pt = cubicPoint(spine[0], spine[1], spine[2], spine[3], t);
    const nx = pt.ty;
    const ny = -pt.tx;
    const bodyHalf = 86 + Math.sin(t * Math.PI * 0.92 + 0.2) * 70;
    const bx = pt.x + nx * (bodyHalf - 20);
    const by = pt.y + ny * (bodyHalf - 20);
    // Dramatic soaring multi-crest ribbon silhouette (high leading spire + undulating silk lobes!)
    const spire = Math.pow(Math.sin(u * Math.PI), 0.72);
    const ripple = 1 + 0.24 * Math.sin(u * Math.PI * 5.2);
    const finLen = (52 + spire * 138) * ripple * (1 - u * 0.18);
    const sweep = 0.56 + u * 0.24;
    const ox = bx + (nx * 0.82 + pt.tx * sweep) * finLen;
    const oy = by + (ny * 0.82 + pt.ty * sweep) * finLen;
    dBase.push([bx, by]);
    dOuter.push([ox, oy]);
  }
  for (let i = 0; i < dCount; i++) {
    const [bx, by] = dBase[i];
    const [ox, oy] = dOuter[i];
    const [bx2, by2] = dBase[i + 1];
    const [ox2, oy2] = dOuter[i + 1];
    const mx = (ox + ox2) * 0.5 - (ox - bx) * 0.22;
    const my = (oy + oy2) * 0.5 - (oy - by) * 0.22;
    const web = clamp(0.28 + Math.sin((i / dCount) * Math.PI) * 0.58 + (i % 2) * 0.14, 0.18, 0.94);
    dorsalRays.push(`
      <path d="M ${f(bx)} ${f(by)} L ${f(ox)} ${f(oy)} Q ${f(mx)} ${f(my)} ${f(ox2)} ${f(oy2)} L ${f(bx2)} ${f(by2)} Z" fill="${gray(web)}" opacity="0.92"/>
      <line x1="${f(bx)}" y1="${f(by)}" x2="${f(ox)}" y2="${f(oy)}" stroke="#050505" stroke-width="4.6"/>
      <line x1="${f(bx)}" y1="${f(by)}" x2="${f(ox)}" y2="${f(oy)}" stroke="${gray(0.98 - (i / dCount) * 0.14)}" stroke-width="2.6" stroke-linecap="round"/>
    `);
  }
  // Crisp white leading edge of soaring dorsal fin
  dorsalRays.push(`<line x1="${f(dBase[0][0])}" y1="${f(dBase[0][1])}" x2="${f(dOuter[0][0])}" y2="${f(dOuter[0][1])}" stroke="#ffffff" stroke-width="4.8" stroke-linecap="round"/>`);
  layers.push(`<g>${dorsalRays.join("")}</g>`);

  // 2. Sweeping Long Sickle-Shaped Silk Pectoral Fin (sharp leading edge, deep scalloped trailing tips — NO balloon paddle!).
  const pecRays: string[] = [];
  const pRoot: [number, number] = [242, 542];
  const pCount = 16;
  const pPts: [number, number, number, number][] = [];
  for (let i = 0; i <= pCount; i++) {
    const u = i / pCount;
    // Fan sweeps sharply forward-down-left with a long tapering sickle leading spire!
    const ang = 2.74 - u * 1.18;
    const taper = Math.pow(1 - u, 0.58) * (0.45 + 0.55 * Math.sin(Math.pow(u, 0.45) * Math.PI * 0.92 + 0.14));
    const len = 78 + taper * 235;
    const ox = pRoot[0] + Math.cos(ang) * len;
    const oy = pRoot[1] + Math.sin(ang) * len;
    const cx = pRoot[0] + Math.cos(ang + 0.22) * (len * 0.54);
    const cy = pRoot[1] + Math.sin(ang + 0.22) * (len * 0.54);
    pPts.push([cx, cy, ox, oy]);
  }
  for (let i = 0; i < pCount; i++) {
    const [cx, cy, ox, oy] = pPts[i];
    const [cx2, cy2, ox2, oy2] = pPts[i + 1];
    const mx = (ox + ox2) * 0.5 - (ox - pRoot[0]) * 0.1;
    const my = (oy + oy2) * 0.5 - (oy - pRoot[1]) * 0.1;
    const shade = clamp(0.24 + (1 - i / pCount) * 0.68 + (i % 2) * 0.1, 0.16, 0.96);
    pecRays.push(`
      <path d="M ${f(pRoot[0])} ${f(pRoot[1])} Q ${f(cx)} ${f(cy)} ${f(ox)} ${f(oy)} Q ${f(mx)} ${f(my)} ${f(ox2)} ${f(oy2)} Q ${f(cx2)} ${f(cy2)} ${f(pRoot[0])} ${f(pRoot[1])} Z" fill="${gray(shade)}" opacity="0.92"/>
      <path d="M ${f(pRoot[0])} ${f(pRoot[1])} Q ${f(cx)} ${f(cy)} ${f(ox)} ${f(oy)}" stroke="#060606" stroke-width="4.2" fill="none"/>
      <path d="M ${f(pRoot[0])} ${f(pRoot[1])} Q ${f(cx)} ${f(cy)} ${f(ox)} ${f(oy)}" stroke="${gray(1.0 - (i / pCount) * 0.28)}" stroke-width="2.3" fill="none" stroke-linecap="round"/>
    `);
  }
  pecRays.push(`<path d="M ${f(pRoot[0])} ${f(pRoot[1])} Q ${f(pPts[0][0])} ${f(pPts[0][1])} ${f(pPts[0][2])} ${f(pPts[0][3])}" stroke="#ffffff" stroke-width="5.2" fill="none" stroke-linecap="round"/>`);
  layers.push(`<g>${pecRays.join("")}</g>`);

  // 3. Muscular Koi Body Contour.
  const dorsalEdge: string[] = [];
  const ventralEdge: string[] = [];
  const bSteps = 34;
  for (let s = 0; s <= bSteps; s++) {
    const t = s / bSteps;
    const pt = cubicPoint(spine[0], spine[1], spine[2], spine[3], t);
    const nx = pt.ty;
    const ny = -pt.tx;
    const w = 84 + Math.sin(Math.pow(t, 0.85) * Math.PI * 0.94 + 0.16) * 82;
    dorsalEdge.push(`${s === 0 ? "M" : "L"} ${f(pt.x + nx * w)} ${f(pt.y + ny * w)}`);
    ventralEdge.unshift(`L ${f(pt.x - nx * w * 0.82)} ${f(pt.y - ny * w * 0.82)}`);
  }
  const bodyContour = `${dorsalEdge.join(" ")} ${ventralEdge.join(" ")} Z`;
  defs.push(`<clipPath id="carp-body-clip"><path d="${bodyContour}"/></clipPath>`);
  layers.push(`<path d="${bodyContour}" fill="url(#c-body)"/>`);

  // 4. 150+ Bold Individually Sculpted 3D Carp Scales with crisp Kohaku/Showa contrast patches!
  const scales: string[] = [];
  const rings = 19;
  for (let r = rings; r >= 2; r--) {
    const t = r / rings;
    const pt = cubicPoint(spine[0], spine[1], spine[2], spine[3], t);
    const nx = pt.ty;
    const ny = -pt.tx;
    const bodyW = 84 + Math.sin(Math.pow(t, 0.85) * Math.PI * 0.94 + 0.16) * 82;
    const cols = 7;
    const ang = (Math.atan2(pt.ty, pt.tx) * 180) / Math.PI;
    for (let c = 0; c < cols; c++) {
      const stagger = r % 2 === 0 ? 0 : 0.5;
      const u = ((c + stagger) / cols) * 2 - 1;
      if (Math.abs(u) > 1.02) continue;
      const sx = pt.x + nx * u * bodyW * 0.92;
      const sy = pt.y + ny * u * bodyW * 0.92;
      const foreshorten = Math.max(0.45, Math.cos(u * 1.15));
      const sw = (28 + Math.sin(t * Math.PI) * 10) * foreshorten;
      const sh = 26 + Math.sin(t * Math.PI) * 9;

      // Bold platinum vs sumi koi saddle zones so BOTH ink 1 and ink 2 sweep across the scales upper and lower!
      const koiWave = Math.sin(t * 7.6 - u * 1.4) * 0.44 + Math.cos(t * 4.2 + u * 1.8) * 0.28;
      const inPlatinumSaddle = koiWave > 0.04;
      const light = clamp(
        (inPlatinumSaddle ? 0.86 : 0.44) + u * 0.24 + (rnd.next() - 0.5) * 0.06,
        0.16,
        1.0,
      );
      const fill = clamp(inPlatinumSaddle ? light * 0.94 : light * 0.62, 0.1, 0.96);
      const lip = clamp(light + 0.22, 0.45, 1.0);
      const pocket = clamp(inPlatinumSaddle ? fill * 0.56 : fill * 0.36, 0.04, 0.58);

      scales.push(`
        <g transform="translate(${f(sx)} ${f(sy)}) rotate(${f(ang)})">
          <path d="M ${f(-sh * 0.74)} ${f(-sw)} C ${f(sh * 0.56)} ${f(-sw * 1.08)}, ${f(sh * 1.12)} ${f(-sw * 0.56)}, ${f(sh * 1.12)} 0 C ${f(sh * 1.12)} ${f(sw * 0.56)}, ${f(sh * 0.56)} ${f(sw * 1.08)}, ${f(-sh * 0.74)} ${f(sw)} Z" fill="#050505"/>
          <path d="M ${f(-sh * 0.72)} ${f(-sw * 0.86)} C ${f(sh * 0.44)} ${f(-sw * 0.92)}, ${f(sh * 0.9)} ${f(-sw * 0.46)}, ${f(sh * 0.9)} 0 C ${f(sh * 0.9)} ${f(sw * 0.46)}, ${f(sh * 0.44)} ${f(sw * 0.92)}, ${f(-sh * 0.72)} ${f(sw * 0.86)} Z" fill="${gray(fill)}"/>
          <ellipse cx="${f(-sh * 0.18)}" cy="0" rx="${f(sh * 0.44)}" ry="${f(sw * 0.5)}" fill="${gray(pocket)}" opacity="0.74"/>
          <path d="M ${f(sh * 0.14)} ${f(-sw * 0.74)} C ${f(sh * 0.68)} ${f(-sw * 0.58)}, ${f(sh * 0.84)} ${f(-sw * 0.2)}, ${f(sh * 0.84)} 0 C ${f(sh * 0.84)} ${f(sw * 0.24)}, ${f(sh * 0.66)} ${f(sw * 0.6)}, ${f(sh * 0.14)} ${f(sw * 0.74)}" fill="none" stroke="${gray(lip)}" stroke-width="3.4" stroke-linecap="round"/>
          <line x1="${f(-sh * 0.34)}" y1="0" x2="${f(sh * 0.6)}" y2="0" stroke="${gray(lip)}" stroke-width="1.1" opacity="0.5"/>
        </g>
      `);
    }
  }
  layers.push(`<g clip-path="url(#carp-body-clip)">${scales.join("")}</g>`);

  // 5. Regal Tapered Japanese Koi Head (sculpted pointed carp snout, folded maxillary cheek plates, bony operculum, graceful flowing whiskers!).
  layers.push(`
    <!-- Deep shadow collar behind operculum gill plate -->
    <path d="M 308 308 C 364 374, 368 492, 286 572 C 254 584, 218 566, 188 532 C 248 536, 300 502, 318 438 C 334 382, 320 334, 308 308 Z" fill="#050505"/>
    <!-- Sculpted tapered carp cranium with angular nose bridge & underslung snout -->
    <path d="M 314 308 C 248 268, 152 266, 78 310 C 44 330, 14 364, 18 394 C 24 424, 62 468, 134 516 C 206 558, 284 558, 320 486 C 352 420, 344 342, 314 308 Z" fill="url(#c-head)" stroke="#080808" stroke-width="3.5"/>
    <!-- Sculpted luminous Koi crown blaze & angular brow crest -->
    <path d="M 264 288 C 194 276, 118 290, 56 334 C 98 338, 154 334, 212 322 C 248 314, 276 302, 264 288 Z" fill="#ffffff"/>
    <!-- Angular sculpted maxillary cheek fold (distinctive carp anatomy!) -->
    <path d="M 62 396 C 108 378, 168 386, 224 424 C 194 456, 144 468, 92 450 Z" fill="#1b1b1b" opacity="0.65"/>
    <path d="M 66 392 C 114 374, 174 384, 226 420" stroke="#efefef" stroke-width="3.4" fill="none" stroke-linecap="round"/>
    <!-- Sculpted concentric bony gill cover (operculum) ridges -->
    <path d="M 296 322 C 328 388, 320 476, 260 532" stroke="#ffffff" stroke-width="4.2" fill="none" stroke-linecap="round"/>
    <path d="M 270 332 C 300 392, 292 470, 238 522" stroke="#101010" stroke-width="5.5" fill="none"/>
    <path d="M 248 342 C 276 398, 268 464, 218 512" stroke="#e4e4e4" stroke-width="2.8" fill="none"/>
    <!-- Protruding folded carp lips & underslung mouth -->
    <path d="M 18 378 C 10 404, 28 438, 66 452 C 94 462, 120 448, 132 426 C 98 422, 66 404, 44 376 Z" fill="#0c0c0c" stroke="#ececec" stroke-width="2.6"/>
    <path d="M 16 372 C 38 354, 72 350, 108 364" stroke="#ffffff" stroke-width="5.2" fill="none" stroke-linecap="round"/>
    <path d="M 40 440 C 70 460, 102 460, 128 442" stroke="#d0d0d0" stroke-width="4" fill="none" stroke-linecap="round"/>
    <!-- Nostril rosette -->
    <ellipse cx="96" cy="338" rx="11" ry="6" fill="#0a0a0a" stroke="#f0f0f0" stroke-width="2" transform="rotate(-18 96 338)"/>
    <!-- Graceful long sweeping Ukiyo-e koi barbels curving cleanly out to the left -->
    <path d="M 86 446 C 34 468, 42 528, -4 576" stroke="#060606" stroke-width="11" fill="none" stroke-linecap="round"/>
    <path d="M 86 446 C 34 468, 42 528, -4 576" stroke="#ffffff" stroke-width="5.2" fill="none" stroke-linecap="round"/>
    <path d="M 116 462 C 74 496, 86 552, 48 606" stroke="#060606" stroke-width="8.5" fill="none" stroke-linecap="round"/>
    <path d="M 116 462 C 74 496, 86 552, 48 606" stroke="#dcdcdc" stroke-width="3.8" fill="none" stroke-linecap="round"/>
    <!-- Sculpted overhanging brow & piercing Koi Eye (compact, authentic proportion!) -->
    <path d="M 134 342 C 162 316, 206 318, 228 344" stroke="#ffffff" stroke-width="4.2" fill="none" stroke-linecap="round"/>
    <circle cx="178" cy="364" r="27" fill="#080808"/>
    <circle cx="178" cy="364" r="22.5" fill="none" stroke="#f4f4f4" stroke-width="3"/>
    <circle cx="178" cy="364" r="18" fill="url(#c-eye)"/>
    <circle cx="175" cy="364" r="10.5" fill="#000000"/>
    <ellipse cx="171" cy="358" rx="5.2" ry="3.6" fill="#ffffff" transform="rotate(-28 171 358)"/>
    <circle cx="184" cy="370" r="2.2" fill="#dcdcdc"/>
  `);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs.join("")}</defs>${layers.join("")}</svg>`;
}

/* ========================================================================== */
/*  3. STAG BEETLE (720 x 960) — Monumental cropped close-up mandibles/shell  */
/* ========================================================================== */

function drawStagBeetle(): string {
  const W = 720;
  const H = 960;
  const rnd = createRandom("creature-stag-v3");
  const defs: string[] = [];
  const layers: string[] = [];

  defs.push(`
    <linearGradient id="s-chitin" x1="0.12" y1="0.06" x2="0.88" y2="0.92">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="0.22" stop-color="#b8b8b8"/>
      <stop offset="0.54" stop-color="#424242"/>
      <stop offset="0.84" stop-color="#141414"/>
      <stop offset="1" stop-color="#5a5a5a"/>
    </linearGradient>
    <linearGradient id="s-mandible-l" x1="0" y1="0.1" x2="1" y2="0.85">
      <stop offset="0" stop-color="#f6f6f6"/>
      <stop offset="0.45" stop-color="#bcbcbc"/>
      <stop offset="0.82" stop-color="#767676"/>
      <stop offset="1" stop-color="#4e4e4e"/>
    </linearGradient>
    <linearGradient id="s-mandible-r" x1="1" y1="0.1" x2="0" y2="0.85">
      <stop offset="0" stop-color="#ebebeb"/>
      <stop offset="0.45" stop-color="#aeaeae"/>
      <stop offset="0.82" stop-color="#6c6c6c"/>
      <stop offset="1" stop-color="#464646"/>
    </linearGradient>
    <linearGradient id="s-elytra-l" x1="0" y1="0.1" x2="1" y2="0.6">
      <stop offset="0" stop-color="#f4f4f4"/>
      <stop offset="0.32" stop-color="#9a9a9a"/>
      <stop offset="0.72" stop-color="#2c2c2c"/>
      <stop offset="1" stop-color="#0b0b0b"/>
    </linearGradient>
    <linearGradient id="s-elytra-r" x1="0" y1="0.2" x2="1" y2="0.7">
      <stop offset="0" stop-color="#1e1e1e"/>
      <stop offset="0.32" stop-color="#8c8c8c"/>
      <stop offset="0.68" stop-color="#e8e8e8"/>
      <stop offset="1" stop-color="#282828"/>
    </linearGradient>
    <radialGradient id="s-pronotum" cx="0.3" cy="0.26" r="0.74">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="0.26" stop-color="#c8c8c8"/>
      <stop offset="0.6" stop-color="#464646"/>
      <stop offset="0.88" stop-color="#161616"/>
      <stop offset="1" stop-color="#5a5a5a"/>
    </radialGradient>
  `);

  layers.push(`<rect width="${W}" height="${H}" fill="#000000"/>`);

  const beetle: string[] = [];

  const drawLeg = (
    hip: [number, number],
    knee: [number, number],
    ankle: [number, number],
    claw: [number, number],
    side: -1 | 1,
  ) => {
    const spines: string[] = [];
    for (let i = 1; i <= 5; i++) {
      const t = i / 6;
      const sx = knee[0] + (ankle[0] - knee[0]) * t;
      const sy = knee[1] + (ankle[1] - knee[1]) * t;
      const dx = ankle[0] - knee[0];
      const dy = ankle[1] - knee[1];
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * side;
      const ny = (dx / len) * side;
      spines.push(`<path d="M ${f(sx)} ${f(sy)} L ${f(sx + nx * 18 + dx * 0.06)} ${f(sy + ny * 18 + dy * 0.06)} L ${f(sx + dx * 0.1)} ${f(sy + dy * 0.1)} Z" fill="#e2e2e2" stroke="#0c0c0c" stroke-width="1.6"/>`);
    }
    const midFx = (hip[0] + knee[0]) * 0.5;
    const midFy = (hip[1] + knee[1]) * 0.5 - 12;
    return `
      <path d="M ${f(hip[0])} ${f(hip[1])} Q ${f(midFx)} ${f(midFy)} ${f(knee[0])} ${f(knee[1])}" stroke="#0a0a0a" stroke-width="40" fill="none" stroke-linecap="round"/>
      <path d="M ${f(hip[0])} ${f(hip[1])} Q ${f(midFx)} ${f(midFy)} ${f(knee[0])} ${f(knee[1])}" stroke="#828282" stroke-width="30" fill="none" stroke-linecap="round"/>
      <path d="M ${f(hip[0] - 4)} ${f(hip[1] - 5)} Q ${f(midFx - 4)} ${f(midFy - 5)} ${f(knee[0] - 4)} ${f(knee[1] - 5)}" stroke="#f6f6f6" stroke-width="9" fill="none" stroke-linecap="round"/>
      ${spines.join("")}
      <path d="M ${f(knee[0])} ${f(knee[1])} L ${f(ankle[0])} ${f(ankle[1])}" stroke="#0a0a0a" stroke-width="24" stroke-linecap="round"/>
      <path d="M ${f(knee[0])} ${f(knee[1])} L ${f(ankle[0])} ${f(ankle[1])}" stroke="#9c9c9c" stroke-width="16" stroke-linecap="round"/>
      <path d="M ${f(knee[0] - 2)} ${f(knee[1] - 2)} L ${f(ankle[0] - 2)} ${f(ankle[1] - 2)}" stroke="#ffffff" stroke-width="5.2" stroke-linecap="round"/>
      <path d="M ${f(ankle[0])} ${f(ankle[1])} L ${f(claw[0])} ${f(claw[1])}" stroke="#d0d0d0" stroke-width="9" stroke-dasharray="15 4" stroke-linecap="round"/>
      <circle cx="${f(knee[0])}" cy="${f(knee[1])}" r="13" fill="#242424" stroke="#f2f2f2" stroke-width="2.8"/>
    `;
  };

  beetle.push(drawLeg([240, 575], [104, 488], [16, 360], [-30, 290], -1));
  beetle.push(drawLeg([490, 575], [620, 482], [708, 352], [754, 282], 1));
  beetle.push(drawLeg([220, 725], [76, 708], [-12, 792], [-48, 855], -1));
  beetle.push(drawLeg([510, 725], [648, 704], [734, 788], [770, 850], 1));

  const drawAntenna = (side: -1 | 1) => {
    const cx = 365 + side * 84;
    const elbowX = 365 + side * 176;
    const tipX = 365 + side * 224;
    const club: string[] = [];
    for (let i = 0; i < 5; i++) {
      const ly = 366 - i * 11;
      club.push(`<path d="M ${f(tipX - side * i * 4)} ${f(ly)} L ${f(tipX - side * (24 + i * 5))} ${f(ly - 8)}" stroke="#f2f2f2" stroke-width="4.8" stroke-linecap="round"/>`);
    }
    return `
      <path d="M ${f(cx)} 452 L ${f(elbowX)} 428 L ${f(tipX)} 366" stroke="#0c0c0c" stroke-width="12" fill="none" stroke-linejoin="round" stroke-linecap="round"/>
      <path d="M ${f(cx)} 452 L ${f(elbowX)} 428 L ${f(tipX)} 366" stroke="#dcdcdc" stroke-width="6" fill="none" stroke-linejoin="round" stroke-linecap="round"/>
      ${club.join("")}
    `;
  };
  beetle.push(drawAntenna(-1), drawAntenna(1));

  // Sculpted heavy tapering stag-beetle antler mandibles where every tooth grows seamlessly out of the main horn.
  const drawMandible = (side: -1 | 1) => {
    const x = (dx: number) => 365 + side * dx;
    const gradId = side === -1 ? "s-mandible-l" : "s-mandible-r";
    const clipId = side === -1 ? "s-mand-clip-l" : "s-mand-clip-r";

    // Unified heavy chitinous mandible contour: stout flared base tapering along a sweeping arch,
    // with generously filleted integral teeth (bifurcated apical fork, upper denticle, major curved
    // median antler tine, and basal molar) flowing organically out of the inner wall.
    const bodyPath = [
      `M ${f(x(26))} 432`,
      // Heavy muscular base emerging solidly from the head socket
      `C ${f(x(134))} 420, ${f(x(204))} 348, ${f(x(200))} 246`,
      // Sweeping outer antler arch tapering gracefully to the forked apex
      `C ${f(x(196))} 154, ${f(x(140))} 82, ${f(x(46))} 52`,
      // Upper apical fork tine
      `C ${f(x(34))} 48, ${f(x(30))} 56, ${f(x(44))} 66`,
      `C ${f(x(78))} 86, ${f(x(104))} 98, ${f(x(112))} 108`,
      // Smooth concave fillet into sub-apical inner fork tine
      `C ${f(x(90))} 110, ${f(x(66))} 116, ${f(x(46))} 128`,
      `C ${f(x(66))} 136, ${f(x(96))} 138, ${f(x(126))} 144`,
      // Concave bay into small upper serration denticle
      `C ${f(x(136))} 158, ${f(x(140))} 172, ${f(x(138))} 182`,
      `C ${f(x(126))} 184, ${f(x(116))} 188, ${f(x(108))} 194`,
      `C ${f(x(120))} 200, ${f(x(132))} 204, ${f(x(136))} 214`,
      // Broad muscular root fillet into the signature major curved median antler tooth
      `C ${f(x(132))} 226, ${f(x(118))} 236, ${f(x(98))} 242`,
      `C ${f(x(78))} 246, ${f(x(60))} 246, ${f(x(48))} 242`,
      `C ${f(x(64))} 262, ${f(x(92))} 274, ${f(x(126))} 282`,
      // Thick lower shaft with small basal molar & smooth condyle fillet
      `C ${f(x(122))} 298, ${f(x(114))} 314, ${f(x(104))} 326`,
      `C ${f(x(92))} 330, ${f(x(84))} 334, ${f(x(78))} 340`,
      `C ${f(x(90))} 346, ${f(x(98))} 350, ${f(x(96))} 358`,
      `C ${f(x(84))} 374, ${f(x(64))} 386, ${f(x(40))} 392`,
      `C ${f(x(38))} 406, ${f(x(32))} 418, ${f(x(20))} 424`,
      "Z",
    ].join(" ");

    defs.push(`<clipPath id="${clipId}"><path d="${bodyPath}"/></clipPath>`);

    // Continuous sculpted dorsal specular crest flowing unbroken along the main shaft AND forking
    // organically into the apical tines and major median tooth so every tooth visibly grows from the horn!
    const mainRidgePath = [
      `M ${f(x(62))} 416`,
      `C ${f(x(138))} 392, ${f(x(186))} 328, ${f(x(184))} 246`,
      `C ${f(x(180))} 166, ${f(x(134))} 98, ${f(x(46))} 58`,
      `C ${f(x(116))} 98, ${f(x(162))} 162, ${f(x(160))} 246`,
      `C ${f(x(156))} 320, ${f(x(108))} 374, ${f(x(42))} 398`,
      "Z",
    ].join(" ");

    // Soft outer rim shadow giving cylindrical 3D curvature along the far outer flank (never severing inner teeth!)
    const outerRimShadow = [
      `M ${f(x(102))} 432`,
      `C ${f(x(162))} 404, ${f(x(204))} 338, ${f(x(200))} 246`,
      `C ${f(x(196))} 162, ${f(x(148))} 96, ${f(x(70))} 58`,
      `C ${f(x(136))} 98, ${f(x(186))} 166, ${f(x(188))} 246`,
      `C ${f(x(190))} 332, ${f(x(146))} 392, ${f(x(78))} 422`,
      "Z",
    ].join(" ");

    const hiOpacity = side === -1 ? 0.94 : 0.84;

    return `
      <!-- Muscular mandibular condyle socket anchoring deeply into the head -->
      <path d="M ${f(x(18))} 438 C ${f(x(72))} 424, ${f(x(120))} 404, ${f(x(142))} 374 L ${f(x(108))} 434 Z" fill="#181818"/>
      <!-- Main unified heavy tapering antler mandible with integral curved inner teeth -->
      <path d="${bodyPath}" fill="url(#${gradId})" stroke="#060606" stroke-width="3.6" stroke-linejoin="round"/>
      <g clip-path="url(#${clipId})">
        <!-- Cylindrical dark bevel along outer rim only (keeps tooth roots completely solid & connected!) -->
        <path d="${outerRimShadow}" fill="#1a1a1a" opacity="0.62"/>
        <!-- Gentle recessed shadow pockets ONLY inside the concave bays between teeth, never crossing a root -->
        <path d="M ${f(x(146))} 144 C ${f(x(150))} 162, ${f(x(150))} 180, ${f(x(144))} 196 C ${f(x(134))} 186, ${f(x(134))} 160, ${f(x(130))} 144 Z" fill="#222222" opacity="0.58"/>
        <path d="M ${f(x(142))} 282 C ${f(x(134))} 304, ${f(x(122))} 324, ${f(x(106))} 340 C ${f(x(100))} 324, ${f(x(112))} 300, ${f(x(122))} 280 Z" fill="#222222" opacity="0.56"/>
        <!-- Sculpted underside bevel shadow hugging only the lower face of each integral tooth -->
        <path d="M ${f(x(144))} 266 C ${f(x(110))} 268, ${f(x(78))} 262, ${f(x(50))} 246 L ${f(x(66))} 272 L ${f(x(134))} 288 Z" fill="#1e1e1e" opacity="0.72"/>
        <path d="M ${f(x(134))} 132 C ${f(x(102))} 134, ${f(x(72))} 134, ${f(x(48))} 128 L ${f(x(68))} 142 L ${f(x(130))} 148 Z" fill="#1e1e1e" opacity="0.68"/>
        <!-- Gleaming dorsal ridge & integral tooth branches composited as one unified layer (zero overlap seams!) -->
        <g opacity="${hiOpacity}">
          <path d="${mainRidgePath}" fill="#ffffff"/>
          <path d="M ${f(x(166))} 218 C ${f(x(138))} 232, ${f(x(96))} 248, ${f(x(50))} 243 C ${f(x(84))} 258, ${f(x(126))} 264, ${f(x(164))} 258 Z" fill="#ffffff"/>
          <path d="M ${f(x(148))} 104 C ${f(x(112))} 112, ${f(x(76))} 118, ${f(x(48))} 128 C ${f(x(80))} 128, ${f(x(114))} 126, ${f(x(148))} 128 Z" fill="#ffffff"/>
          <path d="M ${f(x(158))} 176 C ${f(x(136))} 184, ${f(x(120))} 188, ${f(x(110))} 194 C ${f(x(124))} 198, ${f(x(138))} 198, ${f(x(156))} 198 Z" fill="#f0f0f0"/>
          <path d="M ${f(x(128))} 320 C ${f(x(108))} 328, ${f(x(90))} 334, ${f(x(80))} 340 C ${f(x(94))} 344, ${f(x(108))} 344, ${f(x(122))} 342 Z" fill="#eaeaea"/>
        </g>
        <!-- Fine sculptural chitin groove near the muscular jaw base -->
        <path d="M ${f(x(66))} 414 C ${f(x(96))} 398, ${f(x(124))} 374, ${f(x(144))} 344" stroke="#2c2c2c" stroke-width="3" fill="none" stroke-linecap="round" opacity="0.55"/>
      </g>
      <path d="${bodyPath}" fill="none" stroke="#060606" stroke-width="3.2" stroke-linejoin="round"/>
    `;
  };
  beetle.push(drawMandible(-1), drawMandible(1));

  const eyeFacets: string[] = [];
  for (const side of [-1, 1] as const) {
    const ex = 365 + side * 118;
    const ey = 468;
    eyeFacets.push(`<ellipse cx="${ex}" cy="${ey}" rx="27" ry="31" fill="#161616" stroke="#eaeaea" stroke-width="2.8"/>`);
    for (let dy = -20; dy <= 20; dy += 7) {
      for (let dx = -16; dx <= 16; dx += 7) {
        if ((dx * dx) / 360 + (dy * dy) / 520 <= 1) {
          const lit = clamp(0.96 - Math.hypot(dx + 6, dy + 8) / 30, 0.24, 1.0);
          eyeFacets.push(`<circle cx="${f(ex + dx)}" cy="${f(ey + dy)}" r="2.3" fill="${gray(lit)}"/>`);
        }
      }
    }
  }
  beetle.push(`
    ${eyeFacets.join("")}
    <path d="M 244 424 C 282 384, 448 384, 486 424 L 498 506 C 448 538, 282 538, 232 506 Z" fill="url(#s-chitin)" stroke="#080808" stroke-width="3.8"/>
    <path d="M 260 426 C 308 398, 422 398, 470 426" stroke="#ffffff" stroke-width="6.5" fill="none" stroke-linecap="round"/>
    <path d="M 272 446 C 316 426, 414 426, 458 446" stroke="#101010" stroke-width="6.5" fill="none"/>
    <path d="M 284 470 C 324 456, 406 456, 446 470" stroke="#e4e4e4" stroke-width="3.2" fill="none" opacity="0.88"/>
    <line x1="365" y1="404" x2="365" y2="516" stroke="#0e0e0e" stroke-width="4.5"/>
    <line x1="361" y1="406" x2="361" y2="514" stroke="#f6f6f6" stroke-width="2"/>
  `);

  const pits: string[] = [];
  for (let i = 0; i < 120; i++) {
    const px = 212 + rnd.next() * 306;
    const py = 532 + rnd.next() * 176;
    if (((px - 365) / 162) ** 2 + ((py - 618) / 96) ** 2 > 0.86) continue;
    const sideDark = px > 410 ? 0.62 : 0.1;
    pits.push(`<circle cx="${f(px)}" cy="${f(py)}" r="${f(1.5 + rnd.next() * 1.4)}" fill="${gray(sideDark)}" opacity="0.62"/>`);
  }
  beetle.push(`
    <path d="M 216 524 C 282 494, 448 494, 514 524 L 552 612 C 558 678, 526 724, 480 734 L 250 734 C 204 724, 172 678, 178 612 Z" fill="url(#s-pronotum)" stroke="#060606" stroke-width="4.2"/>
    <path d="M 190 612 C 186 668, 212 710, 254 724" stroke="#ffffff" stroke-width="5.6" fill="none" stroke-linecap="round"/>
    <path d="M 540 612 C 544 668, 518 710, 476 724" stroke="#c8c8c8" stroke-width="4.6" fill="none" stroke-linecap="round"/>
    <path d="M 232 548 C 276 522, 338 518, 380 532 C 330 548, 274 584, 244 656 C 218 616, 214 574, 232 548 Z" fill="#ffffff" opacity="0.8"/>
    <path d="M 488 552 C 516 580, 530 618, 518 666 C 502 628, 482 596, 460 568 Z" fill="#ececec" opacity="0.68"/>
    <path d="M 224 726 C 288 738, 442 738, 506 726" stroke="#e4e4e4" stroke-width="3.5" fill="none" opacity="0.72"/>
    <line x1="365" y1="508" x2="365" y2="732" stroke="#080808" stroke-width="5.5"/>
    <line x1="360" y1="510" x2="360" y2="730" stroke="#e8e8e8" stroke-width="2.2"/>
    ${pits.join("")}
  `);

  const ribs: string[] = [];
  for (let i = 1; i <= 7; i++) {
    const off = i * 24;
    const litL = clamp(0.96 - i * 0.08, 0.42, 0.98);
    const litR = clamp(0.46 + i * 0.07, 0.38, 0.94);
    ribs.push(`
      <path d="M ${f(365 - off * 0.85)} 742 C ${f(365 - off * 1.15)} 830, ${f(365 - off * 1.25)} 910, ${f(365 - off * 1.1)} 1020" stroke="#080808" stroke-width="7" fill="none"/>
      <path d="M ${f(365 - off * 0.85 - 2.6)} 742 C ${f(365 - off * 1.15 - 2.6)} 830, ${f(365 - off * 1.25 - 2.6)} 910, ${f(365 - off * 1.1 - 2.6)} 1020" stroke="${gray(litL)}" stroke-width="2.8" fill="none"/>
      <path d="M ${f(365 + off * 0.85)} 742 C ${f(365 + off * 1.15)} 830, ${f(365 + off * 1.25)} 910, ${f(365 + off * 1.1)} 1020" stroke="#080808" stroke-width="7" fill="none"/>
      <path d="M ${f(365 + off * 0.85 - 2.6)} 742 C ${f(365 + off * 1.15 - 2.6)} 830, ${f(365 + off * 1.25 - 2.6)} 910, ${f(365 + off * 1.1 - 2.6)} 1020" stroke="${gray(litR)}" stroke-width="2.6" fill="none"/>
    `);
  }
  beetle.push(`
    <path d="M 365 734 L 212 738 C 164 794, 150 896, 166 1020 L 365 1020 Z" fill="url(#s-elytra-l)" stroke="#060606" stroke-width="3.5"/>
    <path d="M 365 734 L 518 738 C 566 794, 580 896, 564 1020 L 365 1020 Z" fill="url(#s-elytra-r)" stroke="#060606" stroke-width="3.5"/>
    ${ribs.join("")}
    <path d="M 212 758 C 194 824, 192 900, 210 976" stroke="#ffffff" stroke-width="12" fill="none" opacity="0.7" stroke-linecap="round"/>
    <path d="M 484 762 C 504 826, 506 902, 488 976" stroke="#f4f4f4" stroke-width="9" fill="none" opacity="0.6" stroke-linecap="round"/>
    <line x1="365" y1="734" x2="365" y2="1020" stroke="#040404" stroke-width="8.5"/>
    <line x1="360" y1="744" x2="360" y2="1020" stroke="#e8e8e8" stroke-width="2.2"/>
    <path d="M 324 732 L 406 732 L 365 790 Z" fill="#161616" stroke="#f4f4f4" stroke-width="3"/>
    <path d="M 340 738 L 365 776 L 365 738 Z" fill="#b4b4b4" opacity="0.8"/>
  `);

  layers.push(`<g transform="translate(362 620) rotate(-14) scale(1.24) translate(-365 -520)">${beetle.join("")}</g>`);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs.join("")}</defs>${layers.join("")}</svg>`;
}

/* ========================================================================== */
/*  4. SEA SERPENT (720 x 960) — Cohesive flowing abyssal marine leviathan    */
/* ========================================================================== */

function drawSeaSerpent(): string {
  const W = 720;
  const H = 960;
  const rnd = createRandom("creature-serpent-v3");
  const defs: string[] = [];
  const layers: string[] = [];

  defs.push(`
    <linearGradient id="ss-head" x1="0.08" y1="0" x2="0.88" y2="1">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="0.34" stop-color="#b0b0b0"/>
      <stop offset="0.72" stop-color="#3c3c3c"/>
      <stop offset="1" stop-color="#0b0b0b"/>
    </linearGradient>
    <linearGradient id="ss-body" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f2f2f2"/>
      <stop offset="0.38" stop-color="#848484"/>
      <stop offset="0.78" stop-color="#282828"/>
      <stop offset="1" stop-color="#070707"/>
    </linearGradient>
    <radialGradient id="ss-eye" cx="0.44" cy="0.42" r="0.58">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="0.6" stop-color="#dcdcdc"/>
      <stop offset="1" stop-color="#1e1e1e"/>
    </radialGradient>
  `);

  layers.push(`<rect width="${W}" height="${H}" fill="#000000"/>`);

  const backCoil: [[number, number], [number, number], [number, number], [number, number]] = [
    [770, 680],
    [520, 590],
    [130, 700],
    [-60, 940],
  ];
  // Continuous front coil beginning right behind the skull so the dorsal fin sweeps unbroken from crown to tail!
  const frontCoil: [[number, number], [number, number], [number, number], [number, number]] = [
    [320, 360],
    [578, 495],
    [605, 810],
    [260, 1005],
  ];

  const renderScaledCoil = (
    curve: [[number, number], [number, number], [number, number], [number, number]],
    radiusStart: number,
    radiusEnd: number,
    finHeight: number,
    finSide: -1 | 1,
    rings: number,
    clipId: string,
    shadeBias: number,
    crestBoost = 0,
  ) => {
    const out: string[] = [];
    const finSpines: string[] = [];
    const finOuter: [number, number][] = [];
    const finBase: [number, number][] = [];
    const fSteps = Math.round(rings * 1.25);
    for (let i = 0; i <= fSteps; i++) {
      const t = i / fSteps;
      const pt = cubicPoint(curve[0], curve[1], curve[2], curve[3], t);
      const nx = -pt.ty * finSide;
      const ny = pt.tx * finSide;
      const rad = radiusStart + (radiusEnd - radiusStart) * t;
      const bx = pt.x + nx * (rad * 0.86);
      const by = pt.y + ny * (rad * 0.86);
      // Tall sweeping cranial sail crest near t = 0..0.35 tapering into jagged scalloped dorsal spines!
      const sail = crestBoost > 0 ? Math.exp(-(((t - 0.14) / 0.16) ** 2)) * crestBoost : 0;
      const wave = 1 + 0.18 * Math.sin(t * Math.PI * 8);
      const fh = (finHeight * (0.64 + Math.sin(t * Math.PI) * 0.56) + sail) * wave;
      const ox = bx + (nx * 0.86 - pt.tx * 0.44) * fh;
      const oy = by + (ny * 0.86 - pt.ty * 0.44) * fh;
      finBase.push([bx, by]);
      finOuter.push([ox, oy]);
    }
    for (let i = 0; i < fSteps; i++) {
      const [bx, by] = finBase[i];
      const [ox, oy] = finOuter[i];
      const [bx2, by2] = finBase[i + 1];
      const [ox2, oy2] = finOuter[i + 1];
      const mx = (ox + ox2) * 0.5 - (ox - bx) * 0.24;
      const my = (oy + oy2) * 0.5 - (oy - by) * 0.24;
      const u = i / fSteps;
      const tipBoost = crestBoost > 0 && u < 0.45 ? 0.34 : 0;
      const webTone = clamp(0.28 + shadeBias * 0.16 + tipBoost + (i % 2) * 0.14, 0.14, 0.94);
      finSpines.push(`
        <path d="M ${f(bx)} ${f(by)} L ${f(ox)} ${f(oy)} Q ${f(mx)} ${f(my)} ${f(ox2)} ${f(oy2)} L ${f(bx2)} ${f(by2)} Z" fill="${gray(webTone)}" stroke="#060606" stroke-width="1.3"/>
        <line x1="${f(bx)}" y1="${f(by)}" x2="${f(ox)}" y2="${f(oy)}" stroke="#050505" stroke-width="4.6"/>
        <line x1="${f(bx)}" y1="${f(by)}" x2="${f(ox)}" y2="${f(oy)}" stroke="${gray(clamp(0.94 + shadeBias * 0.1, 0.58, 1))}" stroke-width="2.5" stroke-linecap="round"/>
      `);
    }
    out.push(`<g>${finSpines.join("")}</g>`);

    const edgeA: string[] = [];
    const edgeB: string[] = [];
    const steps = 36;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const pt = cubicPoint(curve[0], curve[1], curve[2], curve[3], t);
      const nx = -pt.ty;
      const ny = pt.tx;
      const r = radiusStart + (radiusEnd - radiusStart) * t;
      edgeA.push(`${s === 0 ? "M" : "L"} ${f(pt.x + nx * r)} ${f(pt.y + ny * r)}`);
      edgeB.unshift(`L ${f(pt.x - nx * r)} ${f(pt.y - ny * r)}`);
    }
    const contour = `${edgeA.join(" ")} ${edgeB.join(" ")} Z`;
    defs.push(`<clipPath id="${clipId}"><path d="${contour}"/></clipPath>`);
    out.push(`<path d="${contour}" fill="url(#ss-body)" stroke="#050505" stroke-width="4.5"/>`);

    const scales: string[] = [];
    for (let r = 0; r <= rings; r++) {
      const t = r / rings;
      const pt = cubicPoint(curve[0], curve[1], curve[2], curve[3], t);
      const nx = -pt.ty * finSide;
      const ny = pt.tx * finSide;
      const rad = radiusStart + (radiusEnd - radiusStart) * t;
      const ang = (Math.atan2(pt.ty, pt.tx) * 180) / Math.PI;

      const vx = pt.x - nx * rad * 0.74;
      const vy = pt.y - ny * rad * 0.74;
      scales.push(`
        <g transform="translate(${f(vx)} ${f(vy)}) rotate(${f(ang)})">
          <rect x="-12" y="${f(-rad * 0.34)}" width="24" height="${f(rad * 0.68)}" rx="4" fill="${gray(clamp(0.5 + shadeBias * 0.16, 0.22, 0.78))}" stroke="#060606" stroke-width="2.8"/>
          <line x1="-7" y1="${f(-rad * 0.28)}" x2="-7" y2="${f(rad * 0.28)}" stroke="${gray(clamp(0.9 + shadeBias * 0.1, 0.54, 1))}" stroke-width="2.2"/>
        </g>
      `);

      const cols = 6;
      for (let c = 0; c < cols; c++) {
        const stagger = r % 2 === 0 ? 0 : 0.5;
        const u = -0.34 + ((c + stagger) / cols) * 1.34;
        if (u > 1.02) continue;
        const sx = pt.x + nx * u * rad * 0.9;
        const sy = pt.y + ny * u * rad * 0.9;
        const foreshorten = Math.max(0.45, Math.cos(u * 1.08));
        const sw = rad * 0.28 * foreshorten;
        const sh = rad * 0.28;

        const lit = clamp(0.46 + u * 0.52 + shadeBias * 0.18 + (rnd.next() - 0.5) * 0.08, 0.12, 1.0);
        const fill = clamp(lit * 0.72, 0.07, 0.92);
        const rim = clamp(lit + 0.24, 0.42, 1.0);
        scales.push(`
          <g transform="translate(${f(sx)} ${f(sy)}) rotate(${f(ang)})">
            <path d="M ${f(-sh)} 0 L 0 ${f(-sw)} L ${f(sh * 1.1)} 0 L 0 ${f(sw)} Z" fill="#050505"/>
            <path d="M ${f(-sh * 0.86)} 0 L 0 ${f(-sw * 0.84)} L ${f(sh * 0.9)} 0 L 0 ${f(sw * 0.84)} Z" fill="${gray(fill)}"/>
            <path d="M 0 ${f(-sw * 0.78)} L ${f(sh * 0.86)} 0 L 0 ${f(sw * 0.78)}" fill="none" stroke="${gray(rim)}" stroke-width="2.6" stroke-linejoin="round"/>
            <line x1="${f(-sh * 0.52)}" y1="0" x2="${f(sh * 0.72)}" y2="0" stroke="${gray(rim)}" stroke-width="1.4" opacity="0.72"/>
          </g>
        `);
      }
    }
    out.push(`<g clip-path="url(#${clipId})">${scales.join("")}</g>`);
    return out.join("");
  };

  layers.push(renderScaledCoil(backCoil, 90, 108, 86, -1, 20, "ss-back-clip", -0.14, 0));
  // Front coil with finSide = -1 so the soaring jagged sail-crest flares UP-RIGHT along the outer spine behind the skull!
  layers.push(renderScaledCoil(frontCoil, 84, 126, 98, -1, 23, "ss-front-clip", 0.18, 152));

  // Sweeping backward-arched armored gill-frill spurs flaring dramatically off the lower cheek/jawbone!
  const cheekSpurs: string[] = [];
  const spurs: [number, number, number, number, number, number][] = [
    [356, 466, 444, 488, 520, 456],
    [340, 488, 424, 524, 496, 514],
    [318, 508, 392, 554, 456, 566],
  ];
  for (const [x0, y0, cx, cy, x1, y1] of spurs) {
    cheekSpurs.push(`
      <path d="M ${f(x0)} ${f(y0 - 9)} Q ${f(cx)} ${f(cy - 6)} ${f(x1)} ${f(y1)} Q ${f(cx - 10)} ${f(cy + 14)} ${f(x0 - 8)} ${f(y0 + 12)} Z" fill="#686868" stroke="#060606" stroke-width="3"/>
      <path d="M ${f(x0)} ${f(y0 - 5)} Q ${f(cx)} ${f(cy - 4)} ${f(x1)} ${f(y1)}" stroke="#ffffff" stroke-width="3.2" fill="none" stroke-linecap="round"/>
    `);
  }
  layers.push(`<g>${cheekSpurs.join("")}</g>`);

  // Fierce Sculpted Abyssal Leviathan Skull with plated cranial armor scales, needle fangs & glowing eye!
  const teeth: string[] = [];
  for (let i = 0; i < 8; i++) {
    const u = i / 7;
    const ux = 42 + u * 212;
    const uy = 392 + u * 44;
    const len = 28 + Math.sin(u * Math.PI * 0.85 + 0.2) * 18;
    teeth.push(`
      <path d="M ${f(ux - 5)} ${f(uy)} Q ${f(ux + 4)} ${f(uy + len * 0.6)} ${f(ux + 12)} ${f(uy + len)} Q ${f(ux + 10)} ${f(uy + len * 0.45)} ${f(ux + 10)} ${f(uy + 3)} Z" fill="#ffffff" stroke="#060606" stroke-width="1.8"/>
    `);
    const lx = 66 + u * 188;
    const ly = 516 - u * 26;
    const llen = 22 + Math.sin(u * Math.PI * 0.85 + 0.15) * 16;
    teeth.push(`
      <path d="M ${f(lx - 4)} ${f(ly)} Q ${f(lx + 4)} ${f(ly - llen * 0.6)} ${f(lx + 10)} ${f(ly - llen)} Q ${f(lx + 9)} ${f(ly - llen * 0.4)} ${f(lx + 8)} ${f(ly - 2)} Z" fill="#e6e6e6" stroke="#060606" stroke-width="1.8"/>
    `);
  }
  // Fine overlapping cranial armor scales along upper skull & snout bridge so head integrates organically with neck!
  const headScales: string[] = [];
  const headPlatePts: [number, number, number, number][] = [
    [136, 326, 22, 11], [174, 308, 24, 12], [216, 294, 26, 13], [264, 286, 26, 13], [316, 288, 28, 14],
    [358, 306, 26, 13], [386, 344, 24, 12], [362, 384, 22, 11], [326, 404, 22, 11],
  ];
  for (const [hx, hy, rx, ry] of headPlatePts) {
    headScales.push(`
      <path d="M ${f(hx - rx)} ${f(hy)} Q ${f(hx)} ${f(hy - ry * 1.4)} ${f(hx + rx)} ${f(hy)} Q ${f(hx)} ${f(hy + ry * 0.9)} ${f(hx - rx)} ${f(hy)} Z" fill="#464646" stroke="#0a0a0a" stroke-width="2.2" opacity="0.72"/>
      <path d="M ${f(hx - rx * 0.78)} ${f(hy - 2)} Q ${f(hx)} ${f(hy - ry * 1.15)} ${f(hx + rx * 0.78)} ${f(hy - 2)}" stroke="#ececec" stroke-width="2" fill="none" opacity="0.88"/>
    `);
  }
  layers.push(`
    <path d="M 46 394 L 318 446 L 288 518 L 62 518 Z" fill="#070707"/>
    <path d="M 248 430 L 314 446 L 288 512 L 222 504 Z" fill="#2c2c2c"/>
    ${teeth.join("")}
    <path d="M 38 518 C 122 562, 266 566, 396 516 L 382 472 C 270 508, 154 518, 52 502 Z" fill="url(#ss-head)" stroke="#060606" stroke-width="3.5"/>
    <path d="M 56 528 C 148 554, 260 548, 366 508" stroke="#ffffff" stroke-width="4.4" fill="none" stroke-linecap="round"/>
    <path d="M 118 548 C 206 558, 294 548, 376 518" stroke="#121212" stroke-width="5" fill="none"/>
    <!-- Upper angular armored skull -->
    <path d="M 14 382 C 74 316, 194 268, 336 266 C 414 266, 474 328, 466 420 C 460 482, 408 516, 348 492 L 298 448 C 206 438, 102 422, 14 382 Z" fill="url(#ss-head)" stroke="#060606" stroke-width="4"/>
    ${headScales.join("")}
    <!-- Swept-back twin brow crest spines leading into the dorsal sail -->
    <path d="M 284 268 C 354 214, 424 182, 502 162 C 446 218, 406 262, 368 294 Z" fill="#848484" stroke="#080808" stroke-width="3"/>
    <path d="M 294 264 C 362 214, 428 186, 496 166" stroke="#ffffff" stroke-width="4.5" fill="none" stroke-linecap="round"/>
    <path d="M 34 368 C 106 312, 218 282, 334 284" stroke="#ffffff" stroke-width="6.8" fill="none" stroke-linecap="round"/>
    <path d="M 146 396 C 228 386, 310 398, 366 446 C 324 468, 254 452, 178 424 Z" fill="#161616" opacity="0.76"/>
    <path d="M 154 392 C 234 382, 312 394, 364 438" stroke="#f4f4f4" stroke-width="3.4" fill="none" stroke-linecap="round"/>
    <path d="M 206 330 C 244 294, 308 294, 348 326 C 310 316, 260 318, 222 342 Z" fill="#ffffff" stroke="#0c0c0c" stroke-width="2.2"/>
    <path d="M 402 356 C 428 394, 424 446, 394 480" stroke="#060606" stroke-width="7.5" fill="none" stroke-linecap="round"/>
    <path d="M 408 358 C 432 394, 428 444, 400 476" stroke="#efefef" stroke-width="2.8" fill="none" stroke-linecap="round"/>
    <path d="M 430 366 C 454 402, 450 452, 422 486" stroke="#060606" stroke-width="7" fill="none" stroke-linecap="round"/>
    <path d="M 436 368 C 458 402, 454 450, 428 482" stroke="#dcdcdc" stroke-width="2.6" fill="none" stroke-linecap="round"/>
    <!-- Fierce luminous abyssal eye -->
    <ellipse cx="272" cy="356" rx="40" ry="30" fill="#060606"/>
    <ellipse cx="272" cy="356" rx="34" ry="25" fill="none" stroke="#ffffff" stroke-width="3.2"/>
    <circle cx="272" cy="356" r="23" fill="url(#ss-eye)"/>
    <ellipse cx="270" cy="356" rx="7.5" ry="20" fill="#000000"/>
    <ellipse cx="261" cy="347" rx="7" ry="4.5" fill="#ffffff" transform="rotate(-24 261 347)"/>
    <circle cx="282" cy="364" r="2.6" fill="#e8e8e8"/>
    <path d="M 88 356 Q 112 344 134 352 Q 114 364 88 356 Z" fill="#0a0a0a" stroke="#f0f0f0" stroke-width="2"/>
  `);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs.join("")}</defs>${layers.join("")}</svg>`;
}

/* ========================================================================== */
/*  5. MOTH (960 x 540) — Noble Saturniid Night Moth (original dorsal plate)  */
/* ========================================================================== */

function drawMoth(): string {
  const W = 960;
  const H = 540;
  const cx = W / 2; // 480
  const rnd = createRandom("creature-moth-v7");
  const defs: string[] = [];

  // Noble saturniid forewing: gracefully arched costa, slightly falcate rounded apex, gently scalloped outer termen.
  const fwPath = [
    "M 454 150",
    "C 366 86, 226 42, 92 34",
    "C 52 32, 30 48, 34 78",
    "C 38 102, 50 122, 56 144",
    "C 62 164, 58 184, 72 204",
    "C 84 222, 86 244, 106 264",
    "C 126 284, 146 300, 182 310",
    "C 232 324, 308 322, 376 302",
    "C 416 290, 444 268, 456 244",
    "Z",
  ].join(" ");

  // Broad full rounded hindwing nestled organically under the forewing with soft scalloped trailing lobes.
  const hwPath = [
    "M 454 242",
    "C 356 244, 212 264, 142 308",
    "C 110 328, 102 362, 118 396",
    "C 132 426, 158 438, 178 458",
    "C 198 476, 226 482, 252 496",
    "C 278 510, 308 504, 336 512",
    "C 364 518, 392 496, 412 464",
    "C 434 428, 448 386, 458 332",
    "Z",
  ].join(" ");

  defs.push(`
    <radialGradient id="m-fw-grad" cx="0.52" cy="0.46" r="0.88">
      <stop offset="0" stop-color="#f2f2f2"/>
      <stop offset="0.34" stop-color="#d4d4d4"/>
      <stop offset="0.68" stop-color="#8c8c8c"/>
      <stop offset="1" stop-color="#2c2c2c"/>
    </radialGradient>
    <radialGradient id="m-hw-grad" cx="0.56" cy="0.38" r="0.84">
      <stop offset="0" stop-color="#eaeaea"/>
      <stop offset="0.38" stop-color="#c4c4c4"/>
      <stop offset="0.72" stop-color="#787878"/>
      <stop offset="1" stop-color="#262626"/>
    </radialGradient>
    <radialGradient id="m-aura" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#888888" stop-opacity="0.62"/>
      <stop offset="0.5" stop-color="#585858" stop-opacity="0.42"/>
      <stop offset="0.74" stop-color="#3a3a3a" stop-opacity="0.26"/>
      <stop offset="0.89" stop-color="#222222" stop-opacity="0.14"/>
      <stop offset="1" stop-color="#000000" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="m-thorax" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#0e0e0e"/>
      <stop offset="0.22" stop-color="#a8a8a8"/>
      <stop offset="0.42" stop-color="#202020"/>
      <stop offset="0.5" stop-color="#0c0c0c"/>
      <stop offset="0.58" stop-color="#202020"/>
      <stop offset="0.78" stop-color="#a8a8a8"/>
      <stop offset="1" stop-color="#0e0e0e"/>
    </linearGradient>
    <radialGradient id="m-pupil-matte" cx="0.46" cy="0.46" r="0.54">
      <stop offset="0" stop-color="#1d1d1d"/>
      <stop offset="0.62" stop-color="#0b0b0b"/>
      <stop offset="1" stop-color="#040404"/>
    </radialGradient>
    <filter id="m-soft-xl" x="-28%" y="-28%" width="156%" height="156%">
      <feGaussianBlur stdDeviation="18"/>
    </filter>
    <filter id="m-soft-lg" x="-22%" y="-22%" width="144%" height="144%">
      <feGaussianBlur stdDeviation="10"/>
    </filter>
    <filter id="m-powder" x="-16%" y="-16%" width="132%" height="132%">
      <feGaussianBlur stdDeviation="4.4"/>
    </filter>
    <filter id="m-feather" x="-12%" y="-12%" width="124%" height="124%">
      <feGaussianBlur stdDeviation="2.1"/>
    </filter>
    <clipPath id="m-fw-clip"><path d="${fwPath}"/></clipPath>
    <clipPath id="m-hw-clip"><path d="${hwPath}"/></clipPath>
  `);

  // Noble saturniid concentric ocellus: graceful near-circular rings with finely powdered feathery edges
  // and a pure velvety matte charcoal pupil (ZERO highlight dots, ZERO cartoon wobble!).
  const drawNaturalOcellus = (ox: number, oy: number, rx: number, ry: number, rotDeg: number, seedTag: string): string => {
    const oRnd = createRandom(seedTag);
    const pieces: string[] = [];
    const featheredRing = (rX: number, rY: number, jitter: number, pts = 56): string => {
      const coords: [number, number][] = [];
      for (let i = 0; i < pts; i++) {
        const a = (i / pts) * Math.PI * 2;
        const n =
          1 +
          (oRnd.next() - 0.5) * jitter +
          Math.sin(a * 4 + 0.4) * (jitter * 0.22) +
          Math.cos(a * 7 - 0.5) * (jitter * 0.16);
        coords.push([ox + Math.cos(a) * rX * n, oy + Math.sin(a) * rY * n]);
      }
      let d = `M ${f(coords[0][0])} ${f(coords[0][1])}`;
      for (let i = 0; i < pts; i++) {
        const p1 = coords[i];
        const p2 = coords[(i + 1) % pts];
        const mx = (p1[0] + p2[0]) * 0.5;
        const my = (p1[1] + p2[1]) * 0.5;
        d += ` Q ${f(p1[0])} ${f(p1[1])} ${f(mx)} ${f(my)}`;
      }
      return `${d} Z`;
    };

    // Broad luminous powdery outer halo separating the eye spot decisively from surrounding wing bands
    pieces.push(`<path d="${featheredRing(rx * 1.24, ry * 1.24, 0.05)}" fill="#ffffff" opacity="0.72" filter="url(#m-soft-lg)"/>`);
    // Bold deep-velvet outer charcoal ring with soft feathery edge
    pieces.push(`<path d="${featheredRing(rx * 1.02, ry * 1.02, 0.06)}" fill="#040404" opacity="0.96" filter="url(#m-powder)"/>`);
    pieces.push(`<path d="${featheredRing(rx * 0.97, ry * 0.97, 0.07)}" fill="#060606" opacity="0.98" filter="url(#m-feather)"/>`);
    // Broad luminous powdery-white middle concentric band
    pieces.push(`<path d="${featheredRing(rx * 0.78, ry * 0.78, 0.06)}" fill="#fafafa" opacity="0.98" filter="url(#m-feather)"/>`);
    // Crisp dark velvety inner charcoal ring
    pieces.push(`<path d="${featheredRing(rx * 0.55, ry * 0.55, 0.06)}" fill="#070707" opacity="0.98" filter="url(#m-feather)"/>`);
    // Soft powdery silver-cream inner crescent ring (wider on upper-left arc like natural saturniid scales)
    pieces.push(`<path d="${featheredRing(rx * 0.41, ry * 0.41, 0.07)}" fill="#e6e6e6" opacity="0.94" filter="url(#m-feather)"/>`);
    // Deep matte velvety charcoal core (ZERO white highlight dot!)
    pieces.push(`<path d="${featheredRing(rx * 0.28, ry * 0.28, 0.06)}" fill="url(#m-pupil-matte)" opacity="0.99" filter="url(#m-feather)"/>`);

    // Fine powdery feathered scale dusting around every ring perimeter for silky moth-scale softness
    const dustGroup: string[] = [];
    const dustRings: [number, boolean][] = [
      [1.0, true],
      [0.8, false],
      [0.57, true],
      [0.42, false],
      [0.29, true],
    ];
    for (const [rBase, isDark] of dustRings) {
      const nDots = Math.round(44 + rBase * 32);
      for (let i = 0; i < nDots; i++) {
        const a = (i / nDots) * Math.PI * 2 + (oRnd.next() - 0.5) * 0.1;
        const rad = rBase + (oRnd.next() - 0.5) * 0.065;
        const px = ox + Math.cos(a) * rx * rad;
        const py = oy + Math.sin(a) * ry * rad;
        const deg = (a * 180) / Math.PI + (oRnd.next() - 0.5) * 16;
        const tone = isDark ? 0.03 + oRnd.next() * 0.16 : 0.82 + oRnd.next() * 0.18;
        dustGroup.push(
          `<ellipse cx="${f(px)}" cy="${f(py)}" rx="${f(3.0 + oRnd.next() * 2.6)}" ry="${f(1.2 + oRnd.next() * 0.9)}" fill="${gray(tone)}" opacity="${f(0.45 + oRnd.next() * 0.35)}" transform="rotate(${f(deg)} ${f(px)} ${f(py)})"/>`,
        );
      }
    }
    pieces.push(`<g filter="url(#m-feather)">${dustGroup.join("")}</g>`);
    return `<g transform="rotate(${f(rotDeg)} ${f(ox)} ${f(oy)})">${pieces.join("")}</g>`;
  };

  const half: string[] = [];

  // 1. Broad Feathery Bipectinate Antenna — emerges cleanly from left side of head, sweeping outward with ZERO centerline crossing!
  const antLayers: string[] = [];
  const a0: [number, number] = [466, 114];
  const a1: [number, number] = [434, 72];
  const a2: [number, number] = [382, 42];
  const a3: [number, number] = [322, 34];
  antLayers.push(`
    <path d="M 464 118 C 424 104, 362 72, 318 36 C 358 18, 420 28, 466 100 Z" fill="#828282" opacity="0.62" filter="url(#m-soft-lg)"/>
    <path d="M 464 112 C 424 94, 368 64, 326 36 C 362 24, 420 36, 464 98 Z" fill="#f4f4f4" opacity="0.88" filter="url(#m-powder)"/>
  `);
  for (let i = 2; i <= 42; i++) {
    const t = i / 43;
    const pt = cubicPoint(a0, a1, a2, a3, t);
    const nx = -pt.ty;
    const ny = pt.tx;
    const env = Math.sin(Math.pow(t, 0.7) * Math.PI * 0.94 + 0.05);
    const outerLen = 44 * env;
    const innerLen = Math.min(32 * env, Math.max(4, 474 - pt.x));
    const lit = clamp(0.8 + env * 0.18 + (rnd.next() - 0.5) * 0.06, 0.58, 0.99);
    const ox = Math.min(474, pt.x + nx * outerLen - pt.tx * 10);
    const oy = pt.y + ny * outerLen - pt.ty * 10;
    const ix = Math.min(475, pt.x - nx * innerLen - pt.tx * 7);
    const iy = pt.y - ny * innerLen - pt.ty * 7;
    antLayers.push(
      `<path d="M ${f(pt.x)} ${f(pt.y)} Q ${f((pt.x + ox) * 0.5)} ${f((pt.y + oy) * 0.5 - 2)} ${f(ox)} ${f(oy)}" stroke="${gray(lit)}" stroke-width="2.1" fill="none" opacity="0.88" stroke-linecap="round"/>`,
      `<path d="M ${f(pt.x)} ${f(pt.y)} Q ${f((pt.x + ix) * 0.5)} ${f((pt.y + iy) * 0.5 + 2)} ${f(ix)} ${f(iy)}" stroke="${gray(lit * 0.86)}" stroke-width="1.7" fill="none" opacity="0.8" stroke-linecap="round"/>`,
    );
  }
  antLayers.push(
    `<path d="M ${f(a0[0])} ${f(a0[1])} C ${f(a1[0])} ${f(a1[1])}, ${f(a2[0])} ${f(a2[1])}, ${f(a3[0])} ${f(a3[1])}" stroke="#101010" stroke-width="4.2" fill="none" stroke-linecap="round" opacity="0.88"/>`,
    `<path d="M ${f(a0[0])} ${f(a0[1])} C ${f(a1[0])} ${f(a1[1])}, ${f(a2[0])} ${f(a2[1])}, ${f(a3[0])} ${f(a3[1])}" stroke="#f6f6f6" stroke-width="1.8" fill="none" stroke-linecap="round" opacity="0.9"/>`,
  );
  half.push(`<g>${antLayers.join("")}</g>`);

  // 2. Hindwing (left): rich high-contrast velvety bands, bright median & scalloped submarginal ribbons, feathery ocellus at (296, 358).
  const hwDecor: string[] = [];
  hwDecor.push(`
    <!-- Deep velvety dark shadow along inner abdominal margin -->
    <path d="M 458 242 C 398 246, 340 264, 310 302 C 340 356, 388 396, 452 374 Z" fill="#060606" opacity="0.84" filter="url(#m-soft-lg)"/>
    <!-- Luminous silvery-white median wing panel -->
    <path d="M 422 272 C 330 280, 206 306, 152 368 C 188 430, 274 468, 366 456 C 408 428, 438 376, 448 318 Z" fill="#fafafa" opacity="0.92" filter="url(#m-soft-lg)"/>
    <!-- Inner wavy dark charcoal marbling ribbon curving cleanly around the ocellus -->
    <path d="M 156 312 Q 186 334 176 364 Q 208 380 208 408 Q 242 420 258 442 Q 294 444 324 462 Q 360 450 394 426" stroke="#0d0d0d" stroke-width="20" fill="none" stroke-linecap="round" opacity="0.82" filter="url(#m-powder)"/>
    <!-- Bold deep-black undulating wavy post-median band -->
    <path d="M 134 330 Q 162 350 152 380 Q 184 394 184 420 Q 218 434 232 456 Q 268 458 294 478 Q 330 470 362 484 Q 396 460 422 420" stroke="#040404" stroke-width="28" fill="none" stroke-linecap="round" opacity="0.96" filter="url(#m-powder)"/>
    <!-- Bright luminous scalloped submarginal lace ribbon (prints as lush bright periwinkle border!) -->
    <path d="M 120 348 Q 148 368 140 396 Q 172 410 174 436 Q 210 448 226 470 Q 264 472 290 492 Q 326 486 358 498 Q 392 476 416 438" stroke="#ffffff" stroke-width="24" fill="none" stroke-linecap="round" opacity="0.98" filter="url(#m-feather)"/>
    <!-- Deep velvety dark outer scalloped trim -->
    <path d="M 110 368 Q 134 392 132 418 Q 164 438 178 460 Q 214 474 242 494 Q 280 502 318 510 Q 356 518 394 478" stroke="#080808" stroke-width="14" fill="none" stroke-linecap="round" opacity="0.84" filter="url(#m-powder)"/>
    <!-- Soft luminous pale scalloped outer marginal fringe -->
    <path d="${hwPath}" fill="none" stroke="#f2f2f2" stroke-width="9" opacity="0.84" filter="url(#m-feather)"/>
  `);

  const hwVeins: [number, number][] = [
    [132, 326], [122, 370], [146, 418], [188, 460], [238, 490], [296, 504], [352, 508], [396, 474], [428, 422],
  ];
  for (const [tx, ty] of hwVeins) {
    const mx = 442 + (tx - 442) * 0.46 + (rnd.next() - 0.5) * 10;
    const my = 290 + (ty - 290) * 0.42 + (rnd.next() - 0.5) * 8;
    const endX = 442 + (tx - 442) * 0.82;
    const endY = 290 + (ty - 290) * 0.82;
    hwDecor.push(`
      <path d="M 442 290 Q ${f(mx)} ${f(my)} ${f(endX)} ${f(endY)}" stroke="#0a0a0a" stroke-width="4.2" fill="none" opacity="0.62" stroke-linecap="round" filter="url(#m-feather)"/>
    `);
  }

  // Fine short velvety scale strokes aligned smoothly along the curved hindwing flow
  for (let i = 0; i < 480; i++) {
    const u = rnd.next();
    const ang = 2.02 + u * 1.18 + (rnd.next() - 0.5) * 0.1;
    const dist = 42 + Math.pow(rnd.next(), 0.78) * 296;
    const sx = 446 + Math.cos(ang) * dist;
    const sy = 278 + Math.sin(ang) * dist * 0.78;
    const len = 3.8 + rnd.next() * 4.8;
    const ex = sx + Math.cos(ang) * len;
    const ey = sy + Math.sin(ang) * len * 0.85;
    const tone = 0.06 + rnd.next() * 0.92;
    hwDecor.push(
      `<line x1="${f(sx)}" y1="${f(sy)}" x2="${f(ex)}" y2="${f(ey)}" stroke="${gray(tone)}" stroke-width="${f(0.95 + rnd.next() * 0.85)}" opacity="${f(0.18 + rnd.next() * 0.26)}" stroke-linecap="round"/>`,
    );
  }

  // Natural feathery concentric hindwing ocellus at (296, 358)
  hwDecor.push(drawNaturalOcellus(296, 358, 60, 56, -8, "moth-hw-ocellus-v7"));

  half.push(`
    <path d="${hwPath}" fill="#7c7c7c" opacity="0.58" filter="url(#m-soft-xl)"/>
    <path d="${hwPath}" fill="url(#m-hw-grad)"/>
    <g clip-path="url(#m-hw-clip)">${hwDecor.join("")}</g>
    <!-- Soft cast shadow under the forewing trailing edge for sculptural 3D wing overlap -->
    <path d="M 454 248 C 388 286, 304 318, 162 316 C 142 310, 144 326, 170 334 C 298 338, 392 308, 456 266 Z" fill="#040404" opacity="0.78" filter="url(#m-powder)"/>
  `);

  // 3. Forewing (left): luminous bright discal field, dramatic wavy scalloped fascia, fine scale strokes, noble ocellus at (236, 170).
  const fwDecor: string[] = [];
  fwDecor.push(`
    <!-- Deep velvety dark basal root shadow -->
    <path d="M 454 146 C 394 124, 342 122, 314 154 C 328 214, 384 258, 450 246 Z" fill="#060606" opacity="0.82" filter="url(#m-soft-lg)"/>
    <!-- Luminous silvery-white central discal wing field for rich tonal lift -->
    <path d="M 422 174 C 344 130, 238 92, 144 110 C 136 188, 178 266, 276 290 C 350 288, 414 254, 446 218 Z" fill="#fafafa" opacity="0.9" filter="url(#m-soft-lg)"/>
    <!-- Gleaming costal leading ridge + deep velvety subcostal band -->
    <path d="M 452 146 C 354 84, 214 40, 74 30" stroke="#ffffff" stroke-width="22" fill="none" stroke-linecap="round" opacity="0.95" filter="url(#m-powder)"/>
    <path d="M 446 168 C 348 110, 212 66, 86 56" stroke="#060606" stroke-width="20" fill="none" stroke-linecap="round" opacity="0.9" filter="url(#m-powder)"/>
    <!-- Luminous powdery apical patch -->
    <path d="M 44 42 C 118 46, 184 70, 222 108 C 170 136, 104 136, 56 108 Z" fill="#ffffff" opacity="0.96" filter="url(#m-soft-lg)"/>
    <!-- Inner wavy dark charcoal discal ripple -->
    <path d="M 140 60 Q 160 96 150 130 Q 174 160 168 194 Q 196 220 202 252 Q 238 266 276 282 Q 320 278 364 288" stroke="#0c0c0c" stroke-width="18" fill="none" stroke-linecap="round" opacity="0.76" filter="url(#m-powder)"/>
    <!-- Bold deep-black velvety wavy post-median fascia -->
    <path d="M 106 46 Q 130 86 116 118 Q 144 148 134 184 Q 162 212 162 246 Q 198 266 220 294 Q 268 290 310 304" stroke="#040404" stroke-width="30" fill="none" stroke-linecap="round" opacity="0.96" filter="url(#m-powder)"/>
    <!-- Bright luminous scalloped submarginal lace ribbon (gives the dramatic light wing margin!) -->
    <path d="M 74 56 Q 98 96 86 130 Q 116 160 108 196 Q 138 224 142 258 Q 178 278 206 306" stroke="#ffffff" stroke-width="24" fill="none" stroke-linecap="round" opacity="0.98" filter="url(#m-feather)"/>
    <!-- Deep velvety dark scalloped outer trim -->
    <path d="M 44 72 Q 68 108 62 144 Q 90 174 86 208 Q 116 234 122 266 Q 154 288 184 312" stroke="#080808" stroke-width="14" fill="none" stroke-linecap="round" opacity="0.84" filter="url(#m-powder)"/>
    <!-- Luminous pale scalloped outer wing fringe -->
    <path d="${fwPath}" fill="none" stroke="#f4f4f4" stroke-width="9" opacity="0.84" filter="url(#m-feather)"/>
  `);

  const fwVeins: [number, number][] = [
    [44, 52], [44, 98], [56, 150], [72, 202], [100, 254], [148, 298], [214, 318], [300, 314], [382, 286],
  ];
  for (const [tx, ty] of fwVeins) {
    const c1x = 446 + (tx - 446) * 0.34;
    const c1y = 192 + (ty - 192) * 0.22;
    const c2x = 446 + (tx - 446) * 0.64;
    const c2y = 192 + (ty - 192) * 0.58;
    const endX = 446 + (tx - 446) * 0.8;
    const endY = 192 + (ty - 192) * 0.8;
    fwDecor.push(`
      <path d="M 446 192 C ${f(c1x)} ${f(c1y)}, ${f(c2x)} ${f(c2y)}, ${f(endX)} ${f(endY)}" stroke="#0a0a0a" stroke-width="4.2" fill="none" opacity="0.62" stroke-linecap="round" filter="url(#m-feather)"/>
    `);
  }

  // Fine short velvety scale strokes aligned along curved forewing venation (zero scratchy dashes!)
  for (let i = 0; i < 580; i++) {
    const ang = 2.68 + rnd.next() * 1.04;
    const dist = 36 + Math.pow(rnd.next(), 0.76) * 402;
    const sx = 452 + Math.cos(ang) * dist;
    const sy = 202 + Math.sin(ang) * dist * 0.62;
    const len = 3.8 + rnd.next() * 5.0;
    const ex = sx + Math.cos(ang) * len;
    const ey = sy + Math.sin(ang) * len * 0.66;
    const tone = 0.06 + rnd.next() * 0.92;
    fwDecor.push(
      `<line x1="${f(sx)}" y1="${f(sy)}" x2="${f(ex)}" y2="${f(ey)}" stroke="${gray(tone)}" stroke-width="${f(0.95 + rnd.next() * 0.85)}" opacity="${f(0.18 + rnd.next() * 0.26)}" stroke-linecap="round"/>`,
    );
  }

  // Noble feathery concentric forewing ocellus at (236, 170)
  fwDecor.push(drawNaturalOcellus(236, 170, 68, 64, 10, "moth-fw-ocellus-v7"));

  half.push(`
    <path d="${fwPath}" fill="#888888" opacity="0.62" filter="url(#m-soft-xl)"/>
    <path d="${fwPath}" fill="url(#m-fw-grad)"/>
    <g clip-path="url(#m-fw-clip)">${fwDecor.join("")}</g>
  `);

  // 4. Small Dark Head, Thick Plush Furry Thorax, and Full Tapering Furry Segmented Abdomen.
  const body: string[] = [];
  body.push(`<ellipse cx="${cx}" cy="276" rx="64" ry="182" fill="#040404" opacity="0.82" filter="url(#m-soft-lg)"/>`);

  // Full tapering plush furry abdomen with velvety chevron segments
  const segCount = 9;
  for (let s = 0; s < segCount; s++) {
    const u = s / (segCount - 1);
    const sy = 250 + s * 25;
    const rw = 44 * Math.pow(1 - u * 0.68, 0.86);
    const rh = 17.5 - u * 3.0;
    const lightBand = s % 2 === 1;
    body.push(`
      <ellipse cx="${cx}" cy="${f(sy)}" rx="${f(rw + 5)}" ry="${f(rh + 3)}" fill="#070707" opacity="0.92" filter="url(#m-powder)"/>
      <ellipse cx="${cx}" cy="${f(sy)}" rx="${f(rw)}" ry="${f(rh)}" fill="${lightBand ? "#cccccc" : "#2e2e2e"}" filter="url(#m-feather)"/>
      <path d="M ${f(cx - rw * 0.86)} ${f(sy - 3)} Q ${cx} ${f(sy + 11)} ${f(cx + rw * 0.86)} ${f(sy - 3)}" stroke="${lightBand ? "#ffffff" : "#969696"}" stroke-width="5.2" fill="none" opacity="0.92" stroke-linecap="round" filter="url(#m-feather)"/>
      <ellipse cx="${cx}" cy="${f(sy)}" rx="${f(rw * 0.22)}" ry="${f(rh * 0.68)}" fill="#0b0b0b" opacity="0.64" filter="url(#m-feather)"/>
    `);
    // Soft downy fur hairs sweeping smoothly along both flanks of the abdomen
    const flankFur: string[] = [];
    for (const side of [-1, 1] as const) {
      for (let k = 0; k < 7; k++) {
        const hy = sy - 8 + k * 2.6;
        const hx0 = cx + side * (rw * 0.72);
        const hx1 = hx0 + side * (5 + (1 - u) * 5 + rnd.next() * 3);
        const hy1 = hy + 9 + rnd.next() * 4;
        flankFur.push(
          `<line x1="${f(hx0)}" y1="${f(hy)}" x2="${f(hx1)}" y2="${f(hy1)}" stroke="${gray(lightBand ? 0.76 + rnd.next() * 0.22 : 0.3 + rnd.next() * 0.28)}" stroke-width="1.9" opacity="0.65" stroke-linecap="round"/>`,
        );
      }
    }
    body.push(`<g filter="url(#m-feather)">${flankFur.join("")}</g>`);
  }
  // Soft tapered furry tail tuft
  body.push(`<path d="M ${cx - 14} 452 Q ${cx} 492 ${cx + 14} 452 Z" fill="#9a9a9a" opacity="0.86" filter="url(#m-powder)"/>`);

  // Thick plush furry thorax overlapping the wing roots softly
  body.push(`
    <ellipse cx="${cx}" cy="186" rx="58" ry="76" fill="#080808" opacity="0.94" filter="url(#m-powder)"/>
    <ellipse cx="${cx}" cy="184" rx="52" ry="69" fill="url(#m-thorax)" filter="url(#m-powder)"/>
    <!-- Luminous woolly silvery-white prothoracic collar & plush shoulder patagia -->
    <path d="M ${cx - 46} 136 Q ${cx} 116 ${cx + 46} 136 Q ${cx} 156 ${cx - 46} 136 Z" fill="#f6f6f6" opacity="0.94" filter="url(#m-powder)"/>
    <path d="M ${cx - 50} 146 C ${cx - 66} 186, ${cx - 62} 234, ${cx - 30} 254 C ${cx - 18} 214, ${cx - 22} 174, ${cx - 50} 146 Z" fill="#dcdcdc" opacity="0.92" filter="url(#m-powder)"/>
    <path d="M ${cx + 50} 146 C ${cx + 66} 186, ${cx + 62} 234, ${cx + 30} 254 C ${cx + 18} 214, ${cx + 22} 174, ${cx + 50} 146 Z" fill="#dcdcdc" opacity="0.92" filter="url(#m-powder)"/>
    <!-- Deep velvety dark median thoracic crest -->
    <ellipse cx="${cx}" cy="188" rx="17" ry="50" fill="#080808" opacity="0.94" filter="url(#m-powder)"/>
  `);
  // Hundreds of soft short blurred fur hairs for plush velvety thorax texture (zero scratchy sticks!)
  const thoraxFur: string[] = [];
  for (let i = 0; i < 220; i++) {
    const a = rnd.next() * Math.PI * 2;
    const rad = Math.sqrt(rnd.next());
    const fx = cx + Math.cos(a) * rad * 50;
    const fy = 184 + Math.sin(a) * rad * 62;
    const dirX = (fx - cx) * 0.16 + (rnd.next() - 0.5) * 2.4;
    const dirY = 5.5 + rnd.next() * 6.5;
    const inCenter = Math.abs(fx - cx) < 15;
    const tone = inCenter ? 0.06 + rnd.next() * 0.18 : 0.64 + rnd.next() * 0.34;
    thoraxFur.push(
      `<line x1="${f(fx)}" y1="${f(fy)}" x2="${f(fx + dirX)}" y2="${f(fy + dirY)}" stroke="${gray(tone)}" stroke-width="${f(1.3 + rnd.next() * 1.1)}" opacity="${f(0.36 + rnd.next() * 0.38)}" stroke-linecap="round"/>`,
    );
  }
  body.push(`<g filter="url(#m-feather)">${thoraxFur.join("")}</g>`);

  // Small dark velvety head tucked cleanly between the broad feathery antennae (zero highlight dots!)
  body.push(`
    <ellipse cx="${cx}" cy="116" rx="19" ry="14" fill="#090909" filter="url(#m-feather)"/>
    <ellipse cx="${cx}" cy="118" rx="13" ry="9.5" fill="#1e1e1e" filter="url(#m-feather)"/>
    <ellipse cx="${cx - 14.5}" cy="114" rx="4.2" ry="5.2" fill="#040404"/>
    <ellipse cx="${cx + 14.5}" cy="114" rx="4.2" ry="5.2" fill="#040404"/>
    <path d="M ${cx - 10} 109 Q ${cx} 105 ${cx + 10} 109" stroke="#585858" stroke-width="1.8" fill="none" stroke-linecap="round" opacity="0.68"/>
  `);

  const leftGroup = half.join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>${defs.join("")}</defs>
    <rect width="${W}" height="${H}" fill="#000000"/>
    <ellipse cx="${cx}" cy="270" rx="480" ry="270" fill="url(#m-aura)"/>
    <g>${leftGroup}</g>
    <g transform="translate(${W} 0) scale(-1 1)">${leftGroup}</g>
    <g>${body.join("")}</g>
  </svg>`;
}

/* ========================================================================== */
/*  6. BEETLE (960 x 540) — Jewel Beetle (Buprestidae) in dorsal flight pose  */
/* ========================================================================== */

function drawBeetle(): string {
  const W = 960;
  const H = 540;
  const cx = W / 2; // 480
  const rnd = createRandom("creature-beetle-v7");
  const defs: string[] = [];

  // Sleek acuminate metallic jewel-beetle elytron (bullet-tapered apex), held half-open in flight
  const elPath = [
    "M 442 204",
    "C 390 116, 298 48, 186 30",
    "C 154 24, 130 38, 138 66",
    "C 166 142, 260 222, 384 248",
    "C 424 254, 452 234, 442 204",
    "Z",
  ].join(" ");

  // Broad sweeping membranous coleopteran hindwing (strictly NO eyespots — pure translucent pleated wing)
  const hwPath = [
    "M 442 224",
    "C 334 196, 178 186, 60 222",
    "C 26 234, 16 276, 38 320",
    "C 72 390, 168 462, 282 480",
    "C 354 492, 414 446, 440 380",
    "C 454 342, 452 276, 442 224",
    "Z",
  ].join(" ");

  defs.push(`
    <radialGradient id="b-aura" cx="0.5" cy="0.52" r="0.5">
      <stop offset="0" stop-color="#848484" stop-opacity="0.58"/>
      <stop offset="0.52" stop-color="#525252" stop-opacity="0.38"/>
      <stop offset="0.76" stop-color="#343434" stop-opacity="0.22"/>
      <stop offset="0.9" stop-color="#1e1e1e" stop-opacity="0.12"/>
      <stop offset="1" stop-color="#000000" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="b-wing" cx="0.58" cy="0.34" r="0.88">
      <stop offset="0" stop-color="#2c2c2c"/>
      <stop offset="0.32" stop-color="#b8b8b8"/>
      <stop offset="0.62" stop-color="#dcdcdc"/>
      <stop offset="0.86" stop-color="#606060"/>
      <stop offset="1" stop-color="#181818"/>
    </radialGradient>
    <linearGradient id="b-elytron" x1="0.1" y1="0.04" x2="0.88" y2="0.96">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="0.24" stop-color="#929292"/>
      <stop offset="0.48" stop-color="#141414"/>
      <stop offset="0.72" stop-color="#e8e8e8"/>
      <stop offset="0.9" stop-color="#262626"/>
      <stop offset="1" stop-color="#0b0b0b"/>
    </linearGradient>
    <linearGradient id="b-pronotum" x1="0" y1="0.08" x2="1" y2="0.92">
      <stop offset="0" stop-color="#141414"/>
      <stop offset="0.18" stop-color="#b6b6b6"/>
      <stop offset="0.34" stop-color="#ffffff"/>
      <stop offset="0.5" stop-color="#424242"/>
      <stop offset="0.68" stop-color="#f2f2f2"/>
      <stop offset="0.84" stop-color="#888888"/>
      <stop offset="1" stop-color="#121212"/>
    </linearGradient>
    <linearGradient id="b-abdomen" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#0c0c0c"/>
      <stop offset="0.22" stop-color="#9c9c9c"/>
      <stop offset="0.44" stop-color="#ffffff"/>
      <stop offset="0.56" stop-color="#f4f4f4"/>
      <stop offset="0.78" stop-color="#969696"/>
      <stop offset="1" stop-color="#0c0c0c"/>
    </linearGradient>
    <filter id="b-soft-xl" x="-28%" y="-28%" width="156%" height="156%">
      <feGaussianBlur stdDeviation="16"/>
    </filter>
    <filter id="b-soft-lg" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="10"/>
    </filter>
    <filter id="b-soft" x="-15%" y="-15%" width="130%" height="130%">
      <feGaussianBlur stdDeviation="4.2"/>
    </filter>
    <filter id="b-crisp-soft" x="-10%" y="-10%" width="120%" height="120%">
      <feGaussianBlur stdDeviation="1.6"/>
    </filter>
    <clipPath id="b-hw-clip"><path d="${hwPath}"/></clipPath>
    <clipPath id="b-el-clip"><path d="${elPath}"/></clipPath>
  `);

  // Helper: tapered anatomical vein (thick chitinous root tapering organically to a fine delicate tip!)
  const drawTaperedVein = (
    p0: [number, number],
    p1: [number, number],
    p2: [number, number],
    p3: [number, number],
    wStart: number,
    wEnd: number,
    steps = 20,
  ): string => {
    const leftPts: string[] = [];
    const rightPts: string[] = [];
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const pt = cubicPoint(p0, p1, p2, p3, t);
      const nx = -pt.ty;
      const ny = pt.tx;
      const hw = (wStart + (wEnd - wStart) * Math.pow(t, 0.72)) * 0.5;
      leftPts.push(`${s === 0 ? "M" : "L"} ${f(pt.x + nx * hw)} ${f(pt.y + ny * hw)}`);
      rightPts.unshift(`L ${f(pt.x - nx * hw)} ${f(pt.y - ny * hw)}`);
    }
    const centerD = `M ${f(p0[0])} ${f(p0[1])} C ${f(p1[0])} ${f(p1[1])}, ${f(p2[0])} ${f(p2[1])}, ${f(p3[0])} ${f(p3[1])}`;
    return `
      <path d="${leftPts.join(" ")} ${rightPts.join(" ")} Z" fill="#070707" opacity="0.9"/>
      <path d="${centerD}" stroke="#dcdcdc" stroke-width="${f(Math.max(0.8, wStart * 0.22))}" fill="none" stroke-linecap="round" opacity="0.48"/>
    `;
  };

  const half: string[] = [];

  // 1. Believable sculpted metallic jewel-beetle legs (tapered femora, slender tibiae, delicate tarsi — zero cartoon circle joints!)
  const drawJewelLeg = (
    hip: [number, number],
    knee: [number, number],
    ankle: [number, number],
    tip: [number, number],
    femurW: number,
  ) => {
    const fmx = (hip[0] + knee[0]) * 0.5 - 5;
    const fmy = (hip[1] + knee[1]) * 0.5 - 7;
    const tmx = (knee[0] + ankle[0]) * 0.5 - 4;
    const tmy = (knee[1] + ankle[1]) * 0.5 + 3;
    return `
      <path d="M ${f(hip[0])} ${f(hip[1])} Q ${f(fmx)} ${f(fmy)} ${f(knee[0])} ${f(knee[1])}" stroke="#060606" stroke-width="${f(femurW + 4.5)}" fill="none" stroke-linecap="round"/>
      <path d="M ${f(hip[0])} ${f(hip[1])} Q ${f(fmx)} ${f(fmy)} ${f(knee[0])} ${f(knee[1])}" stroke="#8e8e8e" stroke-width="${f(femurW)}" fill="none" stroke-linecap="round"/>
      <path d="M ${f(hip[0])} ${f(hip[1] - 1.5)} Q ${f(fmx)} ${f(fmy - 1.5)} ${f(knee[0])} ${f(knee[1] - 1.5)}" stroke="#f8f8f8" stroke-width="${f(femurW * 0.34)}" fill="none" stroke-linecap="round"/>
      <path d="M ${f(knee[0])} ${f(knee[1])} Q ${f(tmx)} ${f(tmy)} ${f(ankle[0])} ${f(ankle[1])}" stroke="#060606" stroke-width="${f(femurW * 0.62 + 3.5)}" fill="none" stroke-linecap="round"/>
      <path d="M ${f(knee[0])} ${f(knee[1])} Q ${f(tmx)} ${f(tmy)} ${f(ankle[0])} ${f(ankle[1])}" stroke="#d0d0d0" stroke-width="${f(femurW * 0.48)}" fill="none" stroke-linecap="round"/>
      <path d="M ${f(ankle[0])} ${f(ankle[1])} L ${f(tip[0])} ${f(tip[1])}" stroke="#080808" stroke-width="${f(femurW * 0.44 + 2)}" stroke-linecap="round"/>
      <path d="M ${f(ankle[0])} ${f(ankle[1])} L ${f(tip[0])} ${f(tip[1])}" stroke="#ececec" stroke-width="${f(femurW * 0.32)}" stroke-dasharray="6 2.5" stroke-linecap="round"/>
    `;
  };
  half.push(
    drawJewelLeg([444, 146], [374, 96], [322, 52], [292, 34], 10.5),
    drawJewelLeg([438, 250], [362, 286], [298, 352], [266, 392], 10),
    drawJewelLeg([442, 344], [394, 424], [364, 488], [342, 514], 12),
  );

  // 2. Translucent Pleated Membranous Hindwing (tapered anatomical venation, luminous crystalline cells, NO eyespots)
  const hwDecor: string[] = [];
  hwDecor.push(`
    <!-- Deep smoky medial fold-shadow trough -->
    <path d="M 442 232 C 344 222, 224 248, 134 324 C 182 380, 264 396, 356 374 C 408 356, 442 302, 442 232 Z" fill="#0c0c0c" opacity="0.78" filter="url(#b-soft-xl)"/>
    <!-- Luminous crystalline iridescent apical & anal membrane fields -->
    <path d="M 284 214 C 192 208, 100 236, 46 286 C 72 346, 144 370, 224 338 C 270 314, 290 266, 284 214 Z" fill="#ffffff" opacity="0.9" filter="url(#b-soft-xl)"/>
    <path d="M 368 366 C 290 408, 200 426, 128 410 C 184 466, 280 486, 366 452 C 402 428, 414 388, 368 366 Z" fill="#f4f4f4" opacity="0.88" filter="url(#b-soft-xl)"/>
    <path d="M 402 234 C 340 226, 276 240, 230 272 C 266 304, 328 310, 392 284 Z" fill="#e6e6e6" opacity="0.78" filter="url(#b-soft-lg)"/>
    <!-- Tapered dark smoky radial fold wedge along the leading hinge (organic wing fold, NOT a rectangular bar!) -->
    <path d="M 254 202 C 218 202, 184 208, 152 222 C 182 232, 214 230, 244 218 Z" fill="#101010" opacity="0.84" filter="url(#b-soft)"/>
    <!-- Soft smoky apical pleated rim fading cleanly into outer membrane edge -->
    <path d="M 38 320 C 72 390, 168 462, 282 480 C 354 492, 414 446, 440 380" stroke="#0d0d0d" stroke-width="18" fill="none" opacity="0.74" filter="url(#b-soft-lg)"/>
    <path d="${hwPath}" fill="none" stroke="#ececec" stroke-width="4.5" opacity="0.62" filter="url(#b-crisp-soft)"/>
  `);

  // Subtle curved organic translucent membrane pleats
  const membranePleats = [
    "M 206 236 C 164 252, 114 274, 66 306",
    "M 218 262 C 182 294, 144 330, 102 372",
    "M 264 300 C 228 334, 194 372, 162 418",
    "M 326 330 C 296 368, 268 408, 244 452",
    "M 378 352 C 358 390, 342 426, 330 462",
  ];
  for (const d of membranePleats) {
    hwDecor.push(`<path d="${d}" stroke="#f2f2f2" stroke-width="2.4" fill="none" opacity="0.34" filter="url(#b-crisp-soft)"/>`);
  }

  // Tapered anatomical branching coleopteran veins (thick chitinous root -> crisp delicate branches visible at cell 4!)
  hwDecor.push(
    // Leading costal-subcostal main spar
    drawTaperedVein([444, 228], [344, 200], [220, 194], [86, 222], 10.5, 3.0),
    // Radial vein -> apical fork
    drawTaperedVein([440, 234], [354, 214], [262, 214], [186, 228], 8.2, 3.8),
    drawTaperedVein([186, 228], [134, 236], [84, 248], [38, 272], 3.8, 1.8),
    // Apical fan veins branching from hinge (216, 222) and fork (186, 228)
    drawTaperedVein([216, 222], [170, 252], [122, 280], [56, 322], 4.4, 2.0),
    drawTaperedVein([186, 228], [162, 266], [138, 316], [112, 382], 4.0, 1.8),
    // Medial vein through central folding node (210, 314)
    drawTaperedVein([440, 248], [352, 250], [270, 270], [210, 314], 7.6, 3.6),
    drawTaperedVein([210, 314], [180, 344], [160, 386], [150, 434], 3.6, 1.8),
    // Radiomedial & oblique folding braces
    drawTaperedVein([216, 222], [214, 254], [212, 284], [210, 314], 4.2, 3.0),
    drawTaperedVein([294, 258], [262, 282], [234, 300], [210, 314], 3.8, 2.8),
    // Cubital & anal veins
    drawTaperedVein([438, 268], [366, 296], [302, 340], [212, 470], 6.6, 2.0),
    drawTaperedVein([438, 292], [392, 336], [352, 388], [312, 480], 5.6, 1.8),
    drawTaperedVein([436, 324], [410, 368], [388, 414], [376, 456], 4.8, 1.8),
    // Clean crossvein struts connecting exact junctions
    drawTaperedVein([346, 286], [304, 304], [258, 314], [210, 314], 3.4, 2.4),
    drawTaperedVein([292, 352], [254, 368], [214, 376], [174, 380], 3.2, 2.2),
    drawTaperedVein([358, 396], [322, 410], [286, 416], [248, 414], 3.0, 2.0),
  );

  half.push(`
    <path d="${hwPath}" fill="#7c7c7c" opacity="0.56" filter="url(#b-soft-xl)"/>
    <path d="${hwPath}" fill="url(#b-wing)"/>
    <g clip-path="url(#b-hw-clip)">${hwDecor.join("")}</g>
  `);

  // Crisp cast shadow underneath the half-open elytron separating hard shell from membranous hindwing
  half.push(`
    <path d="M 442 218 C 390 156, 304 100, 188 86 C 180 128, 252 228, 386 264 C 424 270, 452 248, 442 218 Z" fill="#040404" opacity="0.88" filter="url(#b-soft)"/>
  `);

  // 3. Sleek Half-Open Metallic Jewel-Beetle Elytron (acuminate apex, 11 engraved striae, gleaming metallic luster)
  const elDecor: string[] = [];
  elDecor.push(`
    <path d="M 432 210 C 374 132, 288 68, 182 42 C 204 86, 268 158, 372 210 Z" fill="#ffffff" opacity="0.92" filter="url(#b-soft)"/>
    <path d="M 406 236 C 322 204, 236 144, 162 76 C 186 132, 270 208, 386 244 Z" fill="#070707" opacity="0.9" filter="url(#b-soft)"/>
    <path d="M 384 236 C 300 216, 224 162, 166 96 C 188 142, 262 206, 374 240 Z" fill="#eaeaea" opacity="0.68" filter="url(#b-crisp-soft)"/>
  `);
  for (let i = 0; i < 11; i++) {
    const u = i / 10;
    const x0 = 434 - u * 44;
    const y0 = 204 + u * 36;
    const cx1 = 348 - u * 46;
    const cy1 = 128 + u * 62;
    const cx2 = 254 - u * 34;
    const cy2 = 64 + u * 56;
    const x1 = 146 - u * 8;
    const y1 = 34 + u * 40;
    const lit = clamp(0.98 - Math.abs(u - 0.3) * 0.85, 0.4, 0.99);
    elDecor.push(`
      <path d="M ${f(x0)} ${f(y0)} C ${f(cx1)} ${f(cy1)}, ${f(cx2)} ${f(cy2)}, ${f(x1)} ${f(y1)}" stroke="#060606" stroke-width="3.0" fill="none" opacity="0.88"/>
      <path d="M ${f(x0)} ${f(y0 - 1.4)} C ${f(cx1)} ${f(cy1 - 1.4)}, ${f(cx2)} ${f(cy2 - 1.4)}, ${f(x1)} ${f(y1 - 1.4)}" stroke="${gray(lit)}" stroke-width="1.5" fill="none" opacity="0.84"/>
    `);
  }
  for (let i = 0; i < 90; i++) {
    const t = rnd.next();
    const s = rnd.next();
    const px = 158 + t * 264;
    const py = 48 + t * 150 + (s - 0.5) * 72;
    elDecor.push(`<circle cx="${f(px)}" cy="${f(py)}" r="${f(0.8 + rnd.next() * 1.0)}" fill="#0a0a0a" opacity="0.42"/>`);
  }
  elDecor.push(`<path d="M 436 202 C 386 120, 296 52, 184 34" stroke="#ffffff" stroke-width="5.8" fill="none" stroke-linecap="round" opacity="0.96"/>`);

  half.push(`
    <path d="${elPath}" fill="url(#b-elytron)" stroke="#050505" stroke-width="3.4"/>
    <g clip-path="url(#b-el-clip)">${elDecor.join("")}</g>
    <path d="${elPath}" fill="none" stroke="#ececec" stroke-width="2" opacity="0.8"/>
  `);

  // 4. Slender Serrated Filiform Antennae
  const a0: [number, number] = [458, 110];
  const a1: [number, number] = [434, 82];
  const a2: [number, number] = [404, 60];
  const a3: [number, number] = [368, 46];
  const antSegs: string[] = [];
  for (let i = 1; i <= 11; i++) {
    const t = i / 12;
    const pt = cubicPoint(a0, a1, a2, a3, t);
    const nx = -pt.ty;
    const ny = pt.tx;
    antSegs.push(
      `<line x1="${f(pt.x)}" y1="${f(pt.y)}" x2="${f(pt.x + nx * 6.5 - pt.tx * 2)}" y2="${f(pt.y + ny * 6.5 - pt.ty * 2)}" stroke="#ececec" stroke-width="2" stroke-linecap="round"/>`,
    );
  }
  half.push(`
    <path d="M ${f(a0[0])} ${f(a0[1])} C ${f(a1[0])} ${f(a1[1])}, ${f(a2[0])} ${f(a2[1])}, ${f(a3[0])} ${f(a3[1])}" stroke="#0b0b0b" stroke-width="5.6" fill="none" stroke-linecap="round"/>
    <path d="M ${f(a0[0])} ${f(a0[1])} C ${f(a1[0])} ${f(a1[1])}, ${f(a2[0])} ${f(a2[1])}, ${f(a3[0])} ${f(a3[1])}" stroke="#f4f4f4" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    ${antSegs.join("")}
  `);

  // 5. Central Metallic Jewel-Beetle Body (Overlapping Glossy Tergites, Scutellum, Domed Metallic Pronotum, Recessed Head).
  const body: string[] = [];
  body.push(`<ellipse cx="${cx}" cy="284" rx="58" ry="188" fill="#040404" opacity="0.82" filter="url(#b-soft-lg)"/>`);

  // Smoothly curved, overlapping arched metallic abdominal tergites tapering gracefully to a jewel-beetle pygidium
  const abContour = `M ${cx - 48} 248 C ${cx - 52} 330, ${cx - 38} 420, ${cx} 496 C ${cx + 38} 420, ${cx + 52} 330, ${cx + 48} 248 Z`;
  defs.push(`<clipPath id="b-ab-clip"><path d="${abContour}"/></clipPath>`);
  const abTergites: string[] = [];
  abTergites.push(`<path d="${abContour}" fill="url(#b-abdomen)"/>`);
  const segs = 8;
  for (let s = 0; s < segs; s++) {
    const u = s / (segs - 1);
    const sy = 258 + s * 28.5;
    const rw = 52 * Math.pow(1 - u * 0.68, 0.85);
    const arch = 9 - u * 3;
    // Overlapping dark inter-segment fold + crisp luminous posterior tergite lip
    abTergites.push(`
      <path d="M ${f(cx - rw)} ${f(sy + 8)} Q ${cx} ${f(sy + 8 + arch)} ${f(cx + rw)} ${f(sy + 8)}" stroke="#090909" stroke-width="4.4" fill="none" opacity="0.88"/>
      <path d="M ${f(cx - rw * 0.9)} ${f(sy + 4)} Q ${cx} ${f(sy + 4 + arch)} ${f(cx + rw * 0.9)} ${f(sy + 4)}" stroke="#ffffff" stroke-width="2.6" fill="none" opacity="0.86"/>
      <path d="M ${f(cx - rw * 0.86)} ${f(sy - 5)} Q ${cx} ${f(sy - 5 + arch)} ${f(cx + rw * 0.86)} ${f(sy - 5)}" stroke="#242424" stroke-width="3.2" fill="none" opacity="0.34"/>
    `);
  }
  // Subtle lateral pleural specular rims flanking the tapered abdomen
  abTergites.push(`
    <path d="M ${cx - 44} 254 C ${cx - 46} 330, ${cx - 33} 414, ${cx - 4} 486" stroke="#e4e4e4" stroke-width="3.4" fill="none" opacity="0.72" filter="url(#b-crisp-soft)"/>
    <path d="M ${cx + 44} 254 C ${cx + 46} 330, ${cx + 33} 414, ${cx + 4} 486" stroke="#e4e4e4" stroke-width="3.4" fill="none" opacity="0.72" filter="url(#b-crisp-soft)"/>
  `);
  body.push(`
    <g clip-path="url(#b-ab-clip)">${abTergites.join("")}</g>
    <path d="${abContour}" fill="none" stroke="#060606" stroke-width="3.2"/>
  `);

  // Metallic triangular scutellum nestled at the base of the elytra
  body.push(`
    <path d="M ${cx - 28} 222 L ${cx + 28} 222 L ${cx} 262 Z" fill="#0d0d0d" stroke="#050505" stroke-width="2.2"/>
    <path d="M ${cx - 21} 225 L ${cx + 21} 225 L ${cx} 255 Z" fill="url(#b-abdomen)"/>
    <path d="M ${cx - 17} 226 L ${cx + 17} 226" stroke="#f6f6f6" stroke-width="1.8" opacity="0.86"/>
  `);

  // Sculpted domed metallic jewel-beetle pronotum (smooth iridescent dome, subtle median impression, delicate lateral punctation)
  const pronotumPath = `M ${cx - 46} 122 C ${cx - 18} 115, ${cx + 18} 115, ${cx + 46} 122 C ${cx + 64} 142, ${cx + 74} 174, ${cx + 68} 206 C ${cx + 54} 224, ${cx + 28} 230, ${cx} 230 C ${cx - 28} 230, ${cx - 54} 224, ${cx - 68} 206 C ${cx - 74} 174, ${cx - 64} 142, ${cx - 46} 122 Z`;
  defs.push(`<clipPath id="b-pron-clip"><path d="${pronotumPath}"/></clipPath>`);
  const pronotumPits: string[] = [];
  for (let i = 0; i < 64; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const dist = 22 + rnd.next() * 44;
    const px = cx + side * dist;
    const py = 128 + rnd.next() * 88;
    pronotumPits.push(`<circle cx="${f(px)}" cy="${f(py)}" r="1.1" fill="#0c0c0c" opacity="0.42"/>`);
  }
  body.push(`
    <path d="${pronotumPath}" fill="url(#b-pronotum)" stroke="#050505" stroke-width="3.6"/>
    <g clip-path="url(#b-pron-clip)">
      <!-- Curved specular metallic dome bands -->
      <path d="M ${cx - 42} 124 C ${cx - 62} 154, ${cx - 60} 196, ${cx - 38} 222 C ${cx - 20} 192, ${cx - 20} 152, ${cx - 26} 120 Z" fill="#ffffff" opacity="0.72" filter="url(#b-soft)"/>
      <path d="M ${cx + 42} 124 C ${cx + 62} 154, ${cx + 60} 196, ${cx + 38} 222 C ${cx + 20} 192, ${cx + 20} 152, ${cx + 26} 120 Z" fill="#f6f6f6" opacity="0.68" filter="url(#b-soft)"/>
      <!-- Subtle sculpted median longitudinal depression (NOT a harsh splitting bar!) -->
      <path d="M ${cx - 5} 120 C ${cx - 7} 162, ${cx - 6} 200, ${cx} 226 C ${cx + 6} 200, ${cx + 7} 162, ${cx + 5} 120 Z" fill="#181818" opacity="0.48" filter="url(#b-soft)"/>
      <line x1="${cx}" y1="120" x2="${cx}" y2="226" stroke="#f0f0f0" stroke-width="1.2" opacity="0.52"/>
      <!-- Soft posterior metallic rim shadow -->
      <path d="M ${cx - 64} 208 Q ${cx} 234 ${cx + 64} 208" stroke="#0c0c0c" stroke-width="10" fill="none" opacity="0.45" filter="url(#b-soft)"/>
      ${pronotumPits.join("")}
    </g>
    <path d="${pronotumPath}" fill="none" stroke="#e8e8e8" stroke-width="1.8" opacity="0.74"/>
  `);

  // Compact streamlined metallic head recessed smoothly into anterior pronotum margin
  body.push(`
    <path d="M ${cx - 29} 124 C ${cx - 31} 105, ${cx - 21} 92, ${cx} 90 C ${cx + 21} 92, ${cx + 31} 105, ${cx + 29} 124 Z" fill="#323232" stroke="#060606" stroke-width="2.8"/>
    <path d="M ${cx - 17} 98 C ${cx - 8} 92, ${cx + 8} 92, ${cx + 17} 98 C ${cx + 13} 112, ${cx - 13} 112, ${cx - 17} 98 Z" fill="#dcdcdc" opacity="0.84" filter="url(#b-crisp-soft)"/>
    <ellipse cx="${cx - 26}" cy="110" rx="5.2" ry="9.2" fill="#0b0b0b" stroke="#767676" stroke-width="1.2" transform="rotate(-12 ${cx - 26} 110)"/>
    <ellipse cx="${cx + 26}" cy="110" rx="5.2" ry="9.2" fill="#0b0b0b" stroke="#767676" stroke-width="1.2" transform="rotate(12 ${cx + 26} 110)"/>
    <path d="M ${cx - 9} 92 C ${cx - 11} 83, ${cx - 6} 79, ${cx - 2.5} 82 L ${cx - 4.5} 92 Z" fill="#a8a8a8" stroke="#080808" stroke-width="1.6"/>
    <path d="M ${cx + 9} 92 C ${cx + 11} 83, ${cx + 6} 79, ${cx + 2.5} 82 L ${cx + 4.5} 92 Z" fill="#a8a8a8" stroke="#080808" stroke-width="1.6"/>
  `);

  const leftGroup = half.join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>${defs.join("")}</defs>
    <rect width="${W}" height="${H}" fill="#000000"/>
    <ellipse cx="${cx}" cy="268" rx="480" ry="270" fill="url(#b-aura)"/>
    <g>${leftGroup}</g>
    <g transform="translate(${W} 0) scale(-1 1)">${leftGroup}</g>
    <g>${body.join("")}</g>
  </svg>`;
}

/* ========================================================================== */
/*  Pipeline: SVG -> rsvg-convert -> PNG -> magick (<= 256MiB) -> Gray WebP   */
/* ========================================================================== */

interface CreatureSpec {
  id: string;
  width: number;
  height: number;
  draw: () => string;
}

const CREATURES: readonly CreatureSpec[] = [
  { id: "heron", width: 720, height: 960, draw: drawHeron },
  { id: "carp", width: 720, height: 960, draw: drawCarp },
  { id: "stag-beetle", width: 720, height: 960, draw: drawStagBeetle },
  { id: "sea-serpent", width: 720, height: 960, draw: drawSeaSerpent },
  { id: "moth", width: 960, height: 540, draw: drawMoth },
  { id: "beetle", width: 960, height: 540, draw: drawBeetle },
];

function renderCreature(spec: CreatureSpec, tmpDir: string): void {
  const svgPath = path.join(tmpDir, `${spec.id}.svg`);
  const pngPath = path.join(tmpDir, `${spec.id}.png`);
  const outPath = path.join(OUT_DIR, `${spec.id}.webp`);

  fs.writeFileSync(svgPath, spec.draw(), "utf8");
  execFileSync("rsvg-convert", ["-w", String(spec.width), "-h", String(spec.height), "-o", pngPath, svgPath]);

  let quality = 86;
  let size = Infinity;
  while (quality >= 42) {
    execFileSync("magick", [
      "-limit",
      "memory",
      "256MiB",
      "-limit",
      "map",
      "256MiB",
      pngPath,
      "-colorspace",
      "Gray",
      "-strip",
      "-quality",
      String(quality),
      "-define",
      "webp:method=6",
      outPath,
    ]);
    size = fs.statSync(outPath).size;
    if (size <= MAX_BYTES) break;
    quality -= 8;
  }

  fs.rmSync(svgPath, { force: true });
  fs.rmSync(pngPath, { force: true });

  if (size > MAX_BYTES) {
    throw new Error(`${spec.id}.webp exceeded ${MAX_BYTES} bytes (${size} bytes)`);
  }
  console.log(`${spec.id.padEnd(14)} ${spec.width}x${spec.height}  q=${quality}  ${(size / 1024).toFixed(1)} kB`);
}

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "hantui-creatures-"));
  try {
    for (const spec of CREATURES) {
      renderCreature(spec, tmpDir);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main();
