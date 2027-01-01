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
    <linearGradient id="s-mandible-l" x1="0" y1="0" x2="1" y2="0.8">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="0.32" stop-color="#c6c6c6"/>
      <stop offset="0.68" stop-color="#424242"/>
      <stop offset="1" stop-color="#141414"/>
    </linearGradient>
    <linearGradient id="s-mandible-r" x1="1" y1="0" x2="0" y2="0.85">
      <stop offset="0" stop-color="#f4f4f4"/>
      <stop offset="0.36" stop-color="#aeaeae"/>
      <stop offset="0.72" stop-color="#3c3c3c"/>
      <stop offset="1" stop-color="#141414"/>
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

  // Symmetrically gleaming curved antler mandibles with crisp outer rim lights & bright serrated teeth!
  const drawMandible = (side: -1 | 1) => {
    const x = (dx: number) => 365 + side * dx;
    const gradId = side === -1 ? "s-mandible-l" : "s-mandible-r";
    const teeth: string[] = [];
    const toothCoords: [number, number, number][] = [
      [84, 344, 28],
      [98, 286, 36],
      [94, 230, 26],
      [76, 182, 24],
      [54, 144, 30],
    ];
    for (const [dx, y, len] of toothCoords) {
      teeth.push(`
        <path d="M ${f(x(dx))} ${f(y - 11)} L ${f(x(dx - len))} ${f(y + 2)} L ${f(x(dx + 4))} ${f(y + 14)} Z" fill="#d0d0d0" stroke="#0a0a0a" stroke-width="2.2"/>
        <line x1="${f(x(dx - 2))}" y1="${f(y - 7)}" x2="${f(x(dx - len + 1))}" y2="${f(y + 1)}" stroke="#ffffff" stroke-width="3"/>
      `);
    }
    return `
      <path d="M ${f(x(46))} 420 C ${f(x(124))} 386, ${f(x(174))} 314, ${f(x(170))} 228 C ${f(x(166))} 152, ${f(x(114))} 94, ${f(x(26))} 72 L ${f(x(46))} 104 C ${f(x(96))} 122, ${f(x(122))} 172, ${f(x(118))} 232 C ${f(x(114))} 294, ${f(x(86))} 344, ${f(x(28))} 382 Z" fill="url(#${gradId})" stroke="#080808" stroke-width="3.6"/>
      <path d="M ${f(x(72))} 110 L ${f(x(14))} 120 L ${f(x(54))} 136 Z" fill="#ffffff" stroke="#080808" stroke-width="2.2"/>
      <path d="M ${f(x(26))} 72 L ${f(x(54))} 96 L ${f(x(38))} 106 Z" fill="#ffffff" opacity="0.92"/>
      ${teeth.join("")}
      <path d="M ${f(x(64))} 402 C ${f(x(132))} 368, ${f(x(158))} 302, ${f(x(154))} 228 C ${f(x(150))} 158, ${f(x(106))} 108, ${f(x(38))} 82" stroke="#ffffff" stroke-width="${side === -1 ? 7.2 : 6}" fill="none" stroke-linecap="round"/>
      <path d="M ${f(x(52))} 384 C ${f(x(100))} 348, ${f(x(132))} 290, ${f(x(130))} 228 C ${f(x(128))} 174, ${f(x(98))} 130, ${f(x(52))} 106" stroke="#101010" stroke-width="6.5" fill="none" stroke-linecap="round" opacity="0.88"/>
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
/*  5. MOTH (960 x 540) — High-contrast symmetric Swallowtail Silk Moth       */
/* ========================================================================== */

function drawMoth(): string {
  const W = 960;
  const H = 540;
  const cx = W / 2; // 480 (x = 0.50)
  const rnd = createRandom("creature-moth-v3");
  const defs: string[] = [];

  defs.push(`
    <radialGradient id="m-fw-grad" cx="0.68" cy="0.46" r="0.82">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="0.34" stop-color="#bcbcbc"/>
      <stop offset="0.68" stop-color="#4e4e4e"/>
      <stop offset="1" stop-color="#141414"/>
    </radialGradient>
    <radialGradient id="m-hw-grad" cx="0.74" cy="0.34" r="0.8">
      <stop offset="0" stop-color="#f2f2f2"/>
      <stop offset="0.38" stop-color="#a2a2a2"/>
      <stop offset="0.76" stop-color="#424242"/>
      <stop offset="1" stop-color="#121212"/>
    </radialGradient>
    <radialGradient id="m-ocellus-glow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#030303"/>
      <stop offset="0.34" stop-color="#060606"/>
      <stop offset="0.4" stop-color="#ffffff"/>
      <stop offset="0.64" stop-color="#dcdcdc"/>
      <stop offset="0.74" stop-color="#0e0e0e"/>
      <stop offset="0.88" stop-color="#f2f2f2"/>
      <stop offset="1" stop-color="#121212"/>
    </radialGradient>
    <linearGradient id="m-body-grad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#1c1c1c"/>
      <stop offset="0.28" stop-color="#c4c4c4"/>
      <stop offset="0.5" stop-color="#ffffff"/>
      <stop offset="0.72" stop-color="#c4c4c4"/>
      <stop offset="1" stop-color="#1c1c1c"/>
    </linearGradient>
    <filter id="m-powder" x="-15%" y="-15%" width="130%" height="130%">
      <feGaussianBlur stdDeviation="5"/>
    </filter>
    <filter id="m-fringe" x="-12%" y="-12%" width="124%" height="124%">
      <feGaussianBlur stdDeviation="2.4"/>
    </filter>
    <clipPath id="m-fw-clip">
      <path d="M 454 152 C 360 88, 210 42, 74 38 C 42 37, 32 64, 54 108 C 78 156, 108 214, 146 274 C 176 318, 256 324, 348 308 C 402 298, 444 274, 456 244 Z"/>
    </clipPath>
    <clipPath id="m-hw-clip">
      <path d="M 454 248 C 362 246, 232 262, 164 308 C 126 334, 132 396, 184 436 C 230 470, 274 478, 304 512 C 320 530, 346 524, 348 492 C 350 456, 368 432, 412 414 C 442 402, 458 370, 460 326 Z"/>
    </clipPath>
  `);

  const half: string[] = [];

  // 1. Lush Broad Feathered Pectinate Antenna.
  const antBarbs: string[] = [];
  const a0: [number, number] = [466, 102];
  const a1: [number, number] = [434, 50];
  const a2: [number, number] = [376, 18];
  const a3: [number, number] = [312, 22];
  for (let i = 1; i <= 32; i++) {
    const t = i / 33;
    const pt = cubicPoint(a0, a1, a2, a3, t);
    const nx = -pt.ty;
    const ny = pt.tx;
    const barbLen = 40 * Math.sin(t * Math.PI * 0.94 + 0.06);
    const lit = clamp(0.72 + Math.sin(t * Math.PI) * 0.28, 0.54, 1.0);
    antBarbs.push(`<line x1="${f(pt.x)}" y1="${f(pt.y)}" x2="${f(pt.x + nx * barbLen * 1.1 - pt.tx * 7)}" y2="${f(pt.y + ny * barbLen * 1.1 - pt.ty * 7)}" stroke="${gray(lit)}" stroke-width="2.1" stroke-linecap="round"/>`);
    antBarbs.push(`<line x1="${f(pt.x)}" y1="${f(pt.y)}" x2="${f(pt.x - nx * barbLen * 0.85 - pt.tx * 6)}" y2="${f(pt.y - ny * barbLen * 0.85 - pt.ty * 6)}" stroke="${gray(lit * 0.74)}" stroke-width="1.6" stroke-linecap="round"/>`);
  }
  half.push(`
    <path d="M 464 102 C 420 68, 360 36, 312 22 C 362 4, 424 24, 468 92 Z" fill="#525252" opacity="0.58" filter="url(#m-fringe)"/>
    ${antBarbs.join("")}
    <path d="M ${f(a0[0])} ${f(a0[1])} C ${f(a1[0])} ${f(a1[1])}, ${f(a2[0])} ${f(a2[1])}, ${f(a3[0])} ${f(a3[1])}" stroke="#ffffff" stroke-width="3.6" fill="none" stroke-linecap="round"/>
  `);

  // 2. Hindwing (left) with high-contrast dark velvet bands + bright powdery panels + bold eyespot at (298, 346) = (0.310, 0.641).
  const hwPath =
    "M 454 248 C 362 246, 232 262, 164 308 C 126 334, 132 396, 184 436 C 230 470, 274 478, 304 512 C 320 530, 346 524, 348 492 C 350 456, 368 432, 412 414 C 442 402, 458 370, 460 326 Z";
  const hwDecor: string[] = [];
  hwDecor.push(`
    <!-- Deep velvety inner shadow band -->
    <path d="M 452 256 C 344 268, 212 300, 154 368 C 184 432, 256 468, 344 470 C 390 436, 434 400, 458 346 Z" fill="#0b0b0b" opacity="0.86" filter="url(#m-powder)"/>
    <!-- Luminous pale powdery mid-wing arch -->
    <path d="M 436 286 C 348 298, 252 330, 194 380 C 222 422, 280 442, 340 434 C 384 408, 422 380, 448 336 Z" fill="#f0f0f0" opacity="0.88" filter="url(#m-powder)"/>
    <!-- Scalloped lace submarginal border -->
    <path d="M 148 340 Q 170 362 158 386 Q 186 398 184 422 Q 218 428 228 450 Q 262 452 280 478 Q 308 476 322 508" stroke="#ffffff" stroke-width="7.5" fill="none" stroke-linecap="round"/>
    <path d="M 164 332 Q 184 352 174 378 Q 202 390 202 412 Q 234 418 244 438 Q 276 438 292 464" stroke="#080808" stroke-width="8.5" fill="none" stroke-linecap="round"/>
  `);
  const hwTargets: [number, number][] = [
    [154, 326], [148, 368], [174, 412], [216, 448], [268, 470], [322, 510], [358, 444], [408, 408],
  ];
  for (const [tx, ty] of hwTargets) {
    hwDecor.push(`
      <path d="M 446 286 Q ${f((446 + tx) * 0.52)} ${f((286 + ty) * 0.48)} ${f(tx)} ${f(ty)}" stroke="#090909" stroke-width="4.4" fill="none" opacity="0.9"/>
      <path d="M 446 286 Q ${f((446 + tx) * 0.52)} ${f((286 + ty) * 0.48)} ${f(tx)} ${f(ty)}" stroke="#ececec" stroke-width="1.6" fill="none" opacity="0.78"/>
    `);
  }
  for (let i = 0; i < 110; i++) {
    const sx = 156 + rnd.next() * 290;
    const sy = 262 + rnd.next() * 224;
    const lit = 0.24 + rnd.next() * 0.72;
    hwDecor.push(`<ellipse cx="${f(sx)}" cy="${f(sy)}" rx="5.5" ry="2.2" fill="${gray(lit)}" opacity="0.44" transform="rotate(-24 ${f(sx)} ${f(sy)})"/>`);
  }
  // Bold high-contrast Hindwing Eyespot at (298, 346) = (0.310, 0.641) — pops unmistakably even at coarse blocks!
  const hx = 298;
  const hy = 346;
  hwDecor.push(`
    <circle cx="${hx}" cy="${hy}" r="66" fill="#050505" opacity="0.88" filter="url(#m-powder)"/>
    <circle cx="${hx}" cy="${hy}" r="59" fill="#080808"/>
    <circle cx="${hx}" cy="${hy}" r="51" fill="#ffffff"/>
    <circle cx="${hx}" cy="${hy}" r="36" fill="#101010"/>
    <circle cx="${hx}" cy="${hy}" r="27" fill="#f4f4f4"/>
    <circle cx="${hx}" cy="${hy}" r="18" fill="#030303"/>
    <path d="M ${hx - 11} ${hy - 7} A 13 13 0 0 1 ${hx + 9} ${hy - 9}" stroke="#ffffff" stroke-width="5.2" fill="none" stroke-linecap="round"/>
    <circle cx="${hx + 6}" cy="${hy + 7}" r="3.6" fill="#e8e8e8"/>
  `);
  half.push(`
    <!-- Soft hazy feathered aura matching the delicate dot fade-out into darkness -->
    <path d="${hwPath}" fill="#7c7c7c" opacity="0.52" filter="url(#m-powder)"/>
    <path d="${hwPath}" fill="url(#m-hw-grad)"/>
    <g clip-path="url(#m-hw-clip)">${hwDecor.join("")}</g>
  `);

  // 3. Forewing (left) with luminous costal rib, velvety dark fascia & bold eyespot at (230, 157) = (0.240, 0.291).
  const fwPath =
    "M 454 152 C 360 88, 210 42, 74 38 C 42 37, 32 64, 54 108 C 78 156, 108 214, 146 274 C 176 318, 256 324, 348 308 C 402 298, 444 274, 456 244 Z";
  const fwDecor: string[] = [];
  fwDecor.push(`
    <path d="M 454 152 C 360 92, 214 50, 70 44" stroke="#ffffff" stroke-width="16" fill="none" stroke-linecap="round"/>
    <path d="M 452 168 C 360 110, 224 70, 92 66" stroke="#080808" stroke-width="12" fill="none" filter="url(#m-fringe)"/>
    <!-- Deep velvety dark discal valley -->
    <path d="M 442 182 C 352 142, 218 112, 112 146 C 120 214, 158 266, 216 296 C 298 298, 386 268, 448 232 Z" fill="#0b0b0b" opacity="0.86" filter="url(#m-powder)"/>
    <!-- Luminous bright powdery clouds (pops dramatically in 2-tone Bayer dots!) -->
    <path d="M 56 54 C 122 60, 176 84, 208 116 C 154 130, 102 132, 70 114 Z" fill="#ffffff" opacity="0.96" filter="url(#m-fringe)"/>
    <path d="M 434 214 C 368 262, 294 292, 214 288 C 254 252, 328 224, 414 202 Z" fill="#f0f0f0" opacity="0.82" filter="url(#m-powder)"/>
    <!-- Double scalloped outer lace border -->
    <path d="M 66 98 Q 92 124 84 152 Q 112 174 108 202 Q 138 224 138 252 Q 172 276 208 296" stroke="#ffffff" stroke-width="8" fill="none" stroke-linecap="round"/>
    <path d="M 86 92 Q 108 118 102 146 Q 128 168 126 196 Q 154 218 156 246 Q 186 266 222 284" stroke="#080808" stroke-width="8.5" fill="none" stroke-linecap="round"/>
  `);
  const fwTargets: [number, number][] = [
    [66, 66], [74, 114], [94, 164], [122, 214], [156, 266], [218, 298], [298, 298], [382, 276],
  ];
  for (const [tx, ty] of fwTargets) {
    fwDecor.push(`
      <path d="M 444 196 C ${f(365 + (tx - 365) * 0.35)} ${f(168 + (ty - 168) * 0.25)}, ${f(240 + (tx - 240) * 0.6)} ${f(162 + (ty - 162) * 0.65)}, ${f(tx)} ${f(ty)}" stroke="#090909" stroke-width="5.2" fill="none" opacity="0.9"/>
      <path d="M 444 196 C ${f(365 + (tx - 365) * 0.35)} ${f(168 + (ty - 168) * 0.25)}, ${f(240 + (tx - 240) * 0.6)} ${f(162 + (ty - 162) * 0.65)}, ${f(tx)} ${f(ty)}" stroke="#ececec" stroke-width="1.8" fill="none" opacity="0.82"/>
    `);
  }
  for (let i = 0; i < 150; i++) {
    const sx = 68 + rnd.next() * 370;
    const sy = 56 + rnd.next() * 246;
    const lit = 0.24 + rnd.next() * 0.74;
    fwDecor.push(`<ellipse cx="${f(sx)}" cy="${f(sy)}" rx="6" ry="2.2" fill="${gray(lit)}" opacity="0.46" transform="rotate(-14 ${f(sx)} ${f(sy)})"/>`);
  }
  // Prominent Forewing Eyespot at (230, 157) = (0.240, 0.291)
  const fx = 230;
  const fy = 157;
  fwDecor.push(`
    <circle cx="${fx}" cy="${fy}" r="76" fill="#040404" opacity="0.9" filter="url(#m-powder)"/>
    <circle cx="${fx}" cy="${fy}" r="66" fill="#080808"/>
    <circle cx="${fx}" cy="${fy}" r="58" fill="#ffffff"/>
    <circle cx="${fx}" cy="${fy}" r="43" fill="#121212"/>
    <circle cx="${fx}" cy="${fy}" r="34" fill="#f8f8f8"/>
    <circle cx="${fx}" cy="${fy}" r="24" fill="#030303"/>
    ${Array.from({ length: 20 }, (_, k) => {
      const a = (k / 20) * Math.PI * 2;
      return `<line x1="${f(fx + Math.cos(a) * 35)}" y1="${f(fy + Math.sin(a) * 35)}" x2="${f(fx + Math.cos(a) * 44)}" y2="${f(fy + Math.sin(a) * 44)}" stroke="#323232" stroke-width="1.8" opacity="0.72"/>`;
    }).join("")}
    <path d="M ${fx - 15} ${fy - 9} A 18 18 0 0 1 ${fx + 11} ${fy - 11}" stroke="#ffffff" stroke-width="5.6" fill="none" stroke-linecap="round"/>
    <circle cx="${fx + 8}" cy="${fy + 10}" r="4.4" fill="#ececec"/>
  `);
  half.push(`
    <path d="${fwPath}" fill="#848484" opacity="0.54" filter="url(#m-powder)"/>
    <path d="${fwPath}" fill="url(#m-fw-grad)"/>
    <g clip-path="url(#m-fw-clip)">${fwDecor.join("")}</g>
  `);

  // Central Fuzzy Thorax, Collar & Segmented Abdomen.
  const body: string[] = [];
  body.push(`<ellipse cx="${cx}" cy="295" rx="48" ry="158" fill="#070707" opacity="0.8" filter="url(#m-powder)"/>`);
  for (let s = 0; s < 8; s++) {
    const sy = 250 + s * 25;
    const rw = 35 - s * 3.0;
    const tone = s % 2 === 0 ? 0.92 : 0.3;
    body.push(`
      <ellipse cx="${cx}" cy="${sy}" rx="${f(rw)}" ry="15" fill="#0a0a0a"/>
      <ellipse cx="${cx}" cy="${sy}" rx="${f(rw - 2)}" ry="12" fill="${gray(tone)}"/>
      <path d="M ${f(cx - rw * 0.72)} ${f(sy - 3)} Q ${cx} ${f(sy + 8)} ${f(cx + rw * 0.72)} ${f(sy - 3)}" stroke="#ffffff" stroke-width="2.6" fill="none" opacity="0.86"/>
    `);
  }
  body.push(`
    <ellipse cx="${cx}" cy="184" rx="45" ry="64" fill="url(#m-body-grad)"/>
    <path d="M ${cx - 40} 144 Q ${cx} 122 ${cx + 40} 144 Q ${cx} 158 ${cx - 40} 144 Z" fill="#ffffff"/>
    <path d="M ${cx - 44} 160 C ${cx - 58} 192, ${cx - 52} 234, ${cx - 26} 250 C ${cx - 18} 214, ${cx - 20} 182, ${cx - 44} 160 Z" fill="#e4e4e4" opacity="0.92"/>
    <path d="M ${cx + 44} 160 C ${cx + 58} 192, ${cx + 52} 234, ${cx + 26} 250 C ${cx + 18} 214, ${cx + 20} 182, ${cx + 44} 160 Z" fill="#e4e4e4" opacity="0.92"/>
    <path d="M ${cx} 150 L ${cx - 11} 228 L ${cx} 242 L ${cx + 11} 228 Z" fill="#121212"/>
    ${Array.from({ length: 34 }, (_, i) => {
      const side = i % 2 === 0 ? -1 : 1;
      const y = 144 + Math.floor(i / 2) * 6.5;
      return `<line x1="${f(cx + side * 10)}" y1="${f(y)}" x2="${f(cx + side * 38)}" y2="${f(y + 10)}" stroke="#f6f6f6" stroke-width="1.5" opacity="0.76"/>`;
    }).join("")}
    <ellipse cx="${cx}" cy="114" rx="26" ry="20" fill="#d8d8d8"/>
    <circle cx="${cx - 22}" cy="112" r="10.5" fill="#0d0d0d" stroke="#f2f2f2" stroke-width="2.2"/>
    <circle cx="${cx + 22}" cy="112" r="10.5" fill="#0d0d0d" stroke="#f2f2f2" stroke-width="2.2"/>
    <circle cx="${cx - 24}" cy="109" r="3.4" fill="#ffffff"/>
    <circle cx="${cx + 24}" cy="109" r="3.4" fill="#ffffff"/>
  `);

  const leftGroup = half.join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>${defs.join("")}</defs>
    <rect width="${W}" height="${H}" fill="#000000"/>
    <g>${leftGroup}</g>
    <g transform="translate(${W} 0) scale(-1 1)">${leftGroup}</g>
    <g>${body.join("")}</g>
  </svg>`;
}

/* ========================================================================== */
/*  6. BEETLE (960 x 540) — High-contrast symmetric Flight-Posed Scarab       */
/* ========================================================================== */

function drawBeetle(): string {
  const W = 960;
  const H = 540;
  const cx = W / 2; // 480
  const rnd = createRandom("creature-beetle-v3");
  const defs: string[] = [];

  defs.push(`
    <radialGradient id="b-wing" cx="0.78" cy="0.22" r="0.88">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="0.32" stop-color="#bababa"/>
      <stop offset="0.7" stop-color="#484848"/>
      <stop offset="1" stop-color="#141414"/>
    </radialGradient>
    <radialGradient id="b-elytron" cx="0.36" cy="0.26" r="0.78">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="0.34" stop-color="#acacac"/>
      <stop offset="0.72" stop-color="#303030"/>
      <stop offset="1" stop-color="#0e0e0e"/>
    </radialGradient>
    <radialGradient id="b-pronotum" cx="0.5" cy="0.34" r="0.68">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="0.4" stop-color="#bcbcbc"/>
      <stop offset="0.78" stop-color="#3e3e3e"/>
      <stop offset="1" stop-color="#141414"/>
    </radialGradient>
    <filter id="b-soft" x="-15%" y="-15%" width="130%" height="130%">
      <feGaussianBlur stdDeviation="4.5"/>
    </filter>
    <clipPath id="b-hw-clip">
      <path d="M 442 232 C 338 202, 174 190, 62 234 C 36 244, 34 288, 60 336 C 98 406, 180 472, 290 484 C 358 492, 416 452, 438 386 C 452 346, 452 282, 442 232 Z"/>
    </clipPath>
    <clipPath id="b-el-clip">
      <path d="M 438 228 C 392 142, 304 72, 206 68 C 168 66, 158 108, 182 158 C 214 222, 292 272, 396 278 C 424 280, 442 258, 438 228 Z"/>
    </clipPath>
  `);

  const half: string[] = [];

  const drawAnatLeg = (
    hip: [number, number],
    knee: [number, number],
    ankle: [number, number],
    tip: [number, number],
    w: number,
  ) => {
    const spines: string[] = [];
    for (let i = 1; i <= 3; i++) {
      const t = i / 4;
      const sx = knee[0] + (ankle[0] - knee[0]) * t;
      const sy = knee[1] + (ankle[1] - knee[1]) * t;
      spines.push(`<line x1="${f(sx)}" y1="${f(sy)}" x2="${f(sx - 9)}" y2="${f(sy - 5)}" stroke="#ececec" stroke-width="2.8" stroke-linecap="round"/>`);
    }
    return `
      <path d="M ${f(hip[0])} ${f(hip[1])} Q ${f((hip[0] + knee[0]) * 0.5 - 8)} ${f((hip[1] + knee[1]) * 0.5 - 10)} ${f(knee[0])} ${f(knee[1])}" stroke="#080808" stroke-width="${f(w + 7)}" fill="none" stroke-linecap="round"/>
      <path d="M ${f(hip[0])} ${f(hip[1])} Q ${f((hip[0] + knee[0]) * 0.5 - 8)} ${f((hip[1] + knee[1]) * 0.5 - 10)} ${f(knee[0])} ${f(knee[1])}" stroke="#8c8c8c" stroke-width="${f(w)}" fill="none" stroke-linecap="round"/>
      <path d="M ${f(hip[0])} ${f(hip[1] - 2)} Q ${f((hip[0] + knee[0]) * 0.5 - 8)} ${f((hip[1] + knee[1]) * 0.5 - 12)} ${f(knee[0])} ${f(knee[1] - 2)}" stroke="#ffffff" stroke-width="${f(w * 0.36)}" fill="none" stroke-linecap="round"/>
      ${spines.join("")}
      <path d="M ${f(knee[0])} ${f(knee[1])} Q ${f((knee[0] + ankle[0]) * 0.5 - 6)} ${f((knee[1] + ankle[1]) * 0.5)} ${f(ankle[0])} ${f(ankle[1])}" stroke="#080808" stroke-width="${f(w * 0.8 + 4)}" fill="none" stroke-linecap="round"/>
      <path d="M ${f(knee[0])} ${f(knee[1])} Q ${f((knee[0] + ankle[0]) * 0.5 - 6)} ${f((knee[1] + ankle[1]) * 0.5)} ${f(ankle[0])} ${f(ankle[1])}" stroke="#c8c8c8" stroke-width="${f(w * 0.65)}" fill="none" stroke-linecap="round"/>
      <path d="M ${f(ankle[0])} ${f(ankle[1])} L ${f(tip[0])} ${f(tip[1])}" stroke="#e2e2e2" stroke-width="${f(w * 0.42)}" stroke-dasharray="9 3" stroke-linecap="round"/>
      <circle cx="${f(knee[0])}" cy="${f(knee[1])}" r="${f(w * 0.55)}" fill="#181818" stroke="#f0f0f0" stroke-width="1.8"/>
    `;
  };
  half.push(
    drawAnatLeg([440, 148], [362, 92], [302, 46], [260, 32], 12),
    drawAnatLeg([434, 248], [358, 286], [286, 356], [248, 404], 11),
    drawAnatLeg([438, 356], [386, 438], [354, 496], [326, 522], 13),
  );

  // 2. High-Contrast Membranous Hindwing (gleaming bright translucent wing cells vs deep smoky dark fold troughs + bold costal pterostigma!).
  const hwPath =
    "M 442 232 C 338 202, 174 190, 62 234 C 36 244, 34 288, 60 336 C 98 406, 180 472, 290 484 C 358 492, 416 452, 438 386 C 452 346, 452 282, 442 232 Z";
  const hwDecor: string[] = [];
  hwDecor.push(`
    <!-- Deep smoky fold-shadow basin across center of hindwing -->
    <path d="M 436 240 C 334 224, 206 246, 122 324 C 166 382, 244 402, 340 386 C 400 370, 436 318, 436 240 Z" fill="#0c0c0c" opacity="0.82" filter="url(#b-soft)"/>
    <!-- Luminous gleaming translucent outer-apical and trailing wing-cells (pops vividly in 2-tone Bayer!) -->
    <path d="M 284 224 C 194 222, 110 246, 60 294 C 86 350, 152 372, 228 344 C 272 322, 290 274, 284 224 Z" fill="#ffffff" opacity="0.88" filter="url(#b-soft)"/>
    <path d="M 366 368 C 286 408, 204 428, 140 416 C 198 470, 286 490, 368 456 C 404 434, 412 396, 366 368 Z" fill="#f4f4f4" opacity="0.82" filter="url(#b-soft)"/>
    <!-- Thick armored costal leading spar -->
    <path d="M 442 234 C 344 206, 216 198, 104 222" stroke="#ffffff" stroke-width="13" fill="none" stroke-linecap="round"/>
    <path d="M 442 244 C 344 218, 216 210, 108 234" stroke="#0b0b0b" stroke-width="7" fill="none"/>
    <!-- Subtle smoked marginal wing trim framing the bright trailing cells -->
    <path d="M 60 336 C 98 406, 180 472, 290 484 C 358 492, 416 452, 438 386" stroke="#161616" stroke-width="14" fill="none" opacity="0.78"/>
    <path d="M 60 336 C 98 406, 180 472, 290 484 C 358 492, 416 452, 438 386" stroke="#e8e8e8" stroke-width="3.2" fill="none" opacity="0.88"/>
  `);
  for (let i = 0; i < 28; i++) {
    const u = i / 27;
    const ang = 1.98 + u * 1.56;
    const sx = 326 + Math.cos(ang) * 98;
    const sy = 278 + Math.sin(ang) * 78;
    const ex = 326 + Math.cos(ang) * 285;
    const ey = 278 + Math.sin(ang) * 228;
    hwDecor.push(`<line x1="${f(sx)}" y1="${f(sy)}" x2="${f(ex)}" y2="${f(ey)}" stroke="${i % 2 === 0 ? "#f4f4f4" : "#121212"}" stroke-width="1.4" opacity="0.52"/>`);
  }
  const organicVeins = [
    "M 438 240 C 350 218, 254 222, 182 281 C 134 268, 86 266, 48 286",
    "M 438 250 C 352 252, 262 272, 182 281 C 136 306, 98 338, 76 376",
    "M 182 281 C 154 334, 140 382, 134 428",
    "M 436 268 C 362 292, 294 336, 248 398 C 228 428, 214 454, 204 476",
    "M 436 292 C 388 334, 348 386, 326 446 C 318 464, 314 478, 312 490",
    "M 434 320 C 406 368, 386 416, 378 464",
    "M 318 320 C 266 322, 218 310, 182 281",
    "M 278 364 C 228 378, 178 388, 138 396",
    "M 358 398 C 314 418, 272 426, 232 426",
  ];
  for (const d of organicVeins) {
    hwDecor.push(`
      <path d="${d}" stroke="#070707" stroke-width="6" fill="none" stroke-linecap="round"/>
      <path d="${d}" stroke="#f2f2f2" stroke-width="2.2" fill="none" stroke-linecap="round"/>
    `);
  }
  // Bold high-contrast costal pterostigma wing-node at (182, 281) = (0.190, 0.520) — clear ring even in coarse blocks!
  const px = 182;
  const py = 281;
  hwDecor.push(`
    <ellipse cx="${px}" cy="${py}" rx="54" ry="42" fill="#050505" opacity="0.86" filter="url(#b-soft)" transform="rotate(-18 ${px} ${py})"/>
    <ellipse cx="${px}" cy="${py}" rx="48" ry="38" fill="#070707" transform="rotate(-18 ${px} ${py})"/>
    <ellipse cx="${px}" cy="${py}" rx="39" ry="30" fill="#ffffff" transform="rotate(-18 ${px} ${py})"/>
    <ellipse cx="${px}" cy="${py}" rx="24" ry="18" fill="#080808" transform="rotate(-18 ${px} ${py})"/>
    <ellipse cx="${px - 5}" cy="${py - 4}" rx="9" ry="5.5" fill="#ffffff" transform="rotate(-18 ${px - 5} ${py - 4})"/>
  `);
  half.push(`
    <path d="${hwPath}" fill="#787878" opacity="0.46" filter="url(#b-soft)"/>
    <path d="${hwPath}" fill="url(#b-wing)"/>
    <g clip-path="url(#b-hw-clip)">${hwDecor.join("")}</g>
  `);

  // 3. Sculpted Open Glossy Elytron with strong lacquer contrast.
  const elPath =
    "M 438 228 C 392 142, 304 72, 206 68 C 168 66, 158 108, 182 158 C 214 222, 292 272, 396 278 C 424 280, 442 258, 438 228 Z";
  const elDecor: string[] = [];
  for (let i = 0; i < 6; i++) {
    const off = i * 21;
    elDecor.push(`
      <path d="M ${f(432 - off * 0.24)} ${f(226 + off * 0.56)} C ${f(350 - off * 0.34)} ${f(162 + off * 0.66)}, ${f(262 - off * 0.3)} ${f(108 + off * 0.66)}, ${f(178 + off * 0.2)} ${f(90 + off * 0.7)}" stroke="#080808" stroke-width="5.8" fill="none"/>
      <path d="M ${f(432 - off * 0.24)} ${f(224 + off * 0.56)} C ${f(350 - off * 0.34)} ${f(160 + off * 0.66)}, ${f(262 - off * 0.3)} ${f(106 + off * 0.66)}, ${f(178 + off * 0.2)} ${f(88 + off * 0.7)}" stroke="${gray(0.94 - i * 0.08)}" stroke-width="2.4" fill="none"/>
    `);
  }
  elDecor.push(`
    <path d="M 382 178 C 334 134, 272 98, 212 96 C 234 132, 276 168, 338 198 Z" fill="#e6e6e6" opacity="0.58" filter="url(#b-soft)"/>
    <ellipse cx="238" cy="134" rx="25" ry="14" fill="#080808" stroke="#f6f6f6" stroke-width="2.6" transform="rotate(28 238 134)"/>
    <ellipse cx="304" cy="164" rx="19" ry="11" fill="#0a0a0a" stroke="#ffffff" stroke-width="2.4" transform="rotate(26 304 164)"/>
    <ellipse cx="354" cy="208" rx="26" ry="14" fill="#080808" stroke="#ededed" stroke-width="2.4" transform="rotate(24 354 208)"/>
    <path d="M 428 220 C 378 144, 302 84, 208 78" stroke="#ffffff" stroke-width="6.5" fill="none" stroke-linecap="round"/>
  `);
  for (let i = 0; i < 48; i++) {
    const x = 188 + rnd.next() * 234;
    const y = 86 + rnd.next() * 176;
    elDecor.push(`<circle cx="${f(x)}" cy="${f(y)}" r="1.5" fill="#0c0c0c" opacity="0.5"/>`);
  }
  half.push(`
    <path d="${elPath}" fill="url(#b-elytron)" stroke="#060606" stroke-width="4"/>
    <g clip-path="url(#b-el-clip)">${elDecor.join("")}</g>
    <path d="${elPath}" fill="none" stroke="#f0f0f0" stroke-width="2.4"/>
  `);

  half.push(`
    <path d="M 454 96 C 430 80, 412 64, 394 46" stroke="#f0f0f0" stroke-width="3.8" fill="none" stroke-linecap="round"/>
    <path d="M 402 54 L 384 46 M 398 48 L 380 38 M 394 42 L 378 28" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>
  `);

  // Central Armored Body.
  const body: string[] = [];
  for (let s = 0; s < 7; s++) {
    const sy = 282 + s * 28;
    const rw = 54 - s * 5.2;
    const tone = s % 2 === 0 ? 0.84 : 0.3;
    body.push(`
      <path d="M ${f(cx - rw)} ${f(sy - 10)} Q ${cx} ${f(sy - 18)} ${f(cx + rw)} ${f(sy - 10)} L ${f(cx + rw * 0.92)} ${f(sy + 12)} Q ${cx} ${f(sy + 18)} ${f(cx - rw * 0.92)} ${f(sy + 12)} Z" fill="${gray(tone)}" stroke="#080808" stroke-width="3"/>
      <path d="M ${f(cx - rw * 0.78)} ${f(sy - 6)} Q ${cx} ${f(sy - 12)} ${f(cx + rw * 0.78)} ${f(sy - 6)}" stroke="#ffffff" stroke-width="2.8" fill="none" opacity="0.9"/>
      <circle cx="${f(cx - rw * 0.68)}" cy="${f(sy + 2)}" r="3.4" fill="#0b0b0b" stroke="#e4e4e4" stroke-width="1.3"/>
      <circle cx="${f(cx + rw * 0.68)}" cy="${f(sy + 2)}" r="3.4" fill="#0b0b0b" stroke="#e4e4e4" stroke-width="1.3"/>
    `);
  }
  body.push(`
    <path d="M ${cx - 42} 236 L ${cx + 42} 236 L ${cx} 294 Z" fill="#141414" stroke="#f6f6f6" stroke-width="3"/>
    <path d="M ${cx - 24} 244 L ${cx + 24} 244 L ${cx} 278 Z" fill="#c6c6c6"/>
    <path d="M ${cx - 66} 122 C ${cx - 26} 104, ${cx + 26} 104, ${cx + 66} 122 L ${cx + 78} 196 C ${cx + 72} 234, ${cx + 42} 246, ${cx} 246 C ${cx - 42} 246, ${cx - 72} 234, ${cx - 78} 196 Z" fill="url(#b-pronotum)" stroke="#080808" stroke-width="4"/>
    <path d="M ${cx - 46} 124 C ${cx - 64} 162, ${cx - 64} 204, ${cx - 44} 232 C ${cx - 32} 202, ${cx - 32} 160, ${cx - 34} 120 Z" fill="#121212"/>
    <path d="M ${cx + 46} 124 C ${cx + 64} 162, ${cx + 64} 204, ${cx + 44} 232 C ${cx + 32} 202, ${cx + 32} 160, ${cx + 34} 120 Z" fill="#121212"/>
    <path d="M ${cx - 12} 118 C ${cx - 16} 166, ${cx - 14} 206, ${cx} 240 C ${cx + 14} 206, ${cx + 16} 166, ${cx + 12} 118 Z" fill="#141414"/>
    <path d="M ${cx - 2.5} 118 L ${cx} 238 L ${cx + 2.5} 118 Z" fill="#ffffff"/>
    <path d="M ${cx - 68} 194 C ${cx - 66} 152, ${cx - 58} 130, ${cx - 48} 122" stroke="#ffffff" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M ${cx + 68} 194 C ${cx + 66} 152, ${cx + 58} 130, ${cx + 48} 122" stroke="#ffffff" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M ${cx - 36} 88 L ${cx + 36} 88 L ${cx + 44} 124 L ${cx - 44} 124 Z" fill="#888888" stroke="#080808" stroke-width="3"/>
    <circle cx="${cx - 36}" cy="102" r="11" fill="#0c0c0c" stroke="#f6f6f6" stroke-width="2.2"/>
    <circle cx="${cx + 36}" cy="102" r="11" fill="#0c0c0c" stroke="#f6f6f6" stroke-width="2.2"/>
    <path d="M ${cx - 13} 96 C ${cx - 14} 72, ${cx - 16} 56, ${cx - 36} 30 L ${cx - 18} 28 C ${cx - 8} 44, ${cx - 4} 48, ${cx} 48 C ${cx + 4} 48, ${cx + 8} 44, ${cx + 18} 28 L ${cx + 36} 30 C ${cx + 16} 56, ${cx + 14} 72, ${cx + 13} 96 Z" fill="#e2e2e2" stroke="#080808" stroke-width="3" stroke-linejoin="round"/>
    <path d="M ${cx - 26} 32 Q ${cx} 58 ${cx + 26} 32" stroke="#ffffff" stroke-width="3.8" fill="none" stroke-linecap="round"/>
    <line x1="${cx}" y1="54" x2="${cx}" y2="94" stroke="#ffffff" stroke-width="3.4"/>
  `);

  const leftGroup = half.join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>${defs.join("")}</defs>
    <rect width="${W}" height="${H}" fill="#000000"/>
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
