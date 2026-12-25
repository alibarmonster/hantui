import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { createRandom, type Random } from "../src/lib/random";

/**
 * Draws six fictional illustrated people into public/studio/portraits/: a full-color square for
 * each, and a tonal grayscale version for two of them, meant for one-ink halftone. Seeded, so a
 * second run writes the same files: `bun run portraits:images`.
 */
const outDir = path.join(process.cwd(), "public", "studio", "portraits");
const SIZE = 960;
const CX = SIZE / 2;

type Point = readonly [number, number];

interface Person {
  id: string;
  background: [string, string];
  skin: { light: string; base: string; shade: string; deep: string; lip: string; blush: string };
  hair: { base: string; shade: string; light: string };
  cloth: { base: string; shade: string; light: string };
  /** Half width at the temples, cheeks and jaw, and the y of crown, jaw and chin. */
  face: { temple: number; cheek: number; jaw: number; chin: number; top: number; jawY: number; chinY: number };
  /** Three-quarter turn in px: features slide this way and the far cheek narrows. */
  turn: number;
  eye: { iris: string; gap: number; size: number; open: number };
  brow: { thick: number; arch: number };
  nose: { width: number; length: number };
  mouth: { width: number; smile: number; fullness: number; teeth?: boolean };
  age: number;
  freckles?: boolean;
  glasses?: "round" | "square";
  earrings?: string;
  /** Also write a grayscale version. */
  tone?: boolean;
}

const f = (n: number) => n.toFixed(1);

/* ------------------------------------------------------------------ head */

function facePath({ face, turn }: Person) {
  const { temple, cheek, jaw, chin, top, jawY, chinY } = face;
  // The side the head turns toward is foreshortened.
  const left = turn < 0 ? 1 - Math.abs(turn) / 260 : 1;
  const right = turn > 0 ? 1 - turn / 260 : 1;
  const mid = CX + turn * 0.6;
  return [
    `M${f(CX)} ${top}`,
    `C${f(CX + temple * right * 0.62)} ${top} ${f(CX + temple * right)} ${top + 70} ${f(CX + temple * right)} ${top + 180}`,
    `C${f(CX + temple * right)} 420 ${f(CX + cheek * right + 4)} 450 ${f(CX + cheek * right)} 490`,
    `C${f(CX + cheek * right - 4)} 540 ${f(CX + jaw * right + 14)} ${jawY - 30} ${f(CX + jaw * right)} ${jawY}`,
    `C${f(CX + jaw * right - 30)} ${jawY + 42} ${f(mid + chin + 30)} ${chinY} ${f(mid)} ${chinY}`,
    `C${f(mid - chin - 30)} ${chinY} ${f(CX - jaw * left + 30)} ${jawY + 42} ${f(CX - jaw * left)} ${jawY}`,
    `C${f(CX - jaw * left - 14)} ${jawY - 30} ${f(CX - cheek * left + 4)} 540 ${f(CX - cheek * left)} 490`,
    `C${f(CX - cheek * left - 4)} 450 ${f(CX - temple * left)} 420 ${f(CX - temple * left)} ${top + 180}`,
    `C${f(CX - temple * left)} ${top + 70} ${f(CX - temple * left * 0.62)} ${top} ${f(CX)} ${top}Z`,
  ].join(" ");
}

function ear(p: Person, side: -1 | 1) {
  const x = CX + side * (p.face.cheek - 2) - p.turn * 0.35;
  const y = 462;
  return `<path d="M${f(x - side * 14)} ${y - 40} C${f(x + side * 40)} ${y - 62} ${f(x + side * 50)} ${y + 8} ${f(x + side * 22)} ${y + 40} C${f(x + side * 10)} ${y + 58} ${f(x - side * 8)} ${y + 50} ${f(x - side * 16)} ${y + 34}Z" fill="${side < 0 ? p.skin.base : p.skin.shade}"/>
    <path d="M${f(x + side * 2)} ${y - 30} C${f(x + side * 30)} ${y - 36} ${f(x + side * 30)} ${y + 2} ${f(x + side * 8)} ${y + 16} C${f(x + side * 14)} ${y + 22} ${f(x + side * 10)} ${y + 32} ${f(x)} ${y + 28}" fill="none" stroke="${p.skin.deep}" stroke-width="7" stroke-linecap="round" opacity="0.7"/>
    ${p.earrings ? `<circle cx="${f(x + side * 8)}" cy="${y + 66}" r="17" fill="none" stroke="${p.earrings}" stroke-width="7"/>` : ""}`;
}

function eyes(p: Person) {
  const { gap, size, open, iris } = p.eye;
  const y = 438;
  return ([-1, 1] as const)
    .map((side) => {
      const narrow = Math.sign(p.turn) === side ? 1 - Math.abs(p.turn) / 180 : 1;
      const x = CX + p.turn + side * gap;
      const w = size * narrow;
      const h = size * open;
      const outer = x + side * w;
      const inner = x - side * w;
      const shape = `M${f(inner)} ${y + 4} C${f(inner + side * w * 0.45)} ${f(y - h)} ${f(outer - side * w * 0.5)} ${f(y - h * 1.05)} ${f(outer)} ${y - 4} C${f(outer - side * w * 0.5)} ${f(y + h * 0.75)} ${f(inner + side * w * 0.55)} ${f(y + h * 0.82)} ${f(inner)} ${y + 4}Z`;
      const id = `eye${side > 0 ? "r" : "l"}`;
      const ix = x + p.turn * 0.12;
      return `<path d="M${f(x - w * 1.35)} ${y - 8} C${f(x - w * 0.6)} ${f(y - h - 30)} ${f(x + w * 0.8)} ${f(y - h - 30)} ${f(x + w * 1.35)} ${y - 8} C${f(x + w * 0.7)} ${f(y - h - 4)} ${f(x - w * 0.7)} ${f(y - h - 4)} ${f(x - w * 1.35)} ${y - 8}Z" fill="${p.skin.shade}" opacity="0.55"/>
        <clipPath id="${id}"><path d="${shape}"/></clipPath>
        <path d="${shape}" fill="#f6efe8"/>
        <g clip-path="url(#${id})">
          <circle cx="${f(ix)}" cy="${y - 1}" r="${f(size * 0.5)}" fill="${iris}"/>
          <circle cx="${f(ix)}" cy="${y - 1}" r="${f(size * 0.5)}" fill="none" stroke="#1a1216" stroke-width="3" opacity="0.6"/>
          <circle cx="${f(ix)}" cy="${y - 1}" r="${f(size * 0.24)}" fill="#171015"/>
          <path d="M${f(x - w)} ${f(y - h)} h${f(w * 2)} v${f(h * 0.65)} C${f(x + w * 0.3)} ${f(y - h * 0.7)} ${f(x - w * 0.3)} ${f(y - h * 0.7)} ${f(x - w)} ${f(y - h * 0.35)}Z" fill="#3a1f22" opacity="0.28"/>
          <circle cx="${f(ix - size * 0.18)}" cy="${f(y - size * 0.2)}" r="${f(size * 0.13)}" fill="#fff"/>
        </g>
        <path d="M${f(inner)} ${y + 4} C${f(inner + side * w * 0.45)} ${f(y - h)} ${f(outer - side * w * 0.5)} ${f(y - h * 1.05)} ${f(outer + side * 5)} ${y - 6}" fill="none" stroke="#24141a" stroke-width="${p.earrings ? 9 : 7}" stroke-linecap="round"/>
        <path d="M${f(inner + side * 8)} ${y - h * 0.75 - 8} Q${f(x)} ${f(y - h - 20)} ${f(outer)} ${f(y - h * 0.55 - 8)}" fill="none" stroke="${p.skin.deep}" stroke-width="3.5" stroke-linecap="round" opacity="0.55"/>
        <path d="M${f(inner + side * w * 0.5)} ${f(y + h * 0.66 + 3)} Q${f(x + side * w * 0.3)} ${f(y + h * 0.75 + 4)} ${f(outer - side * 4)} ${f(y + 3)}" fill="none" stroke="${p.skin.deep}" stroke-width="3" stroke-linecap="round" opacity="0.6"/>`;
    })
    .join("");
}

function brows(p: Person) {
  const { thick, arch } = p.brow;
  const color = p.age > 60 ? p.hair.shade : p.hair.base;
  return ([-1, 1] as const)
    .map((side) => {
      const x = CX + p.turn + side * p.eye.gap;
      const y = 438 - p.eye.size * p.eye.open - 40;
      const w = p.eye.size * (Math.sign(p.turn) === side ? 1.1 : 1.35);
      const inner = x - side * w;
      const outer = x + side * (w + 8);
      return `<path d="M${f(inner)} ${f(y + 8)} C${f(x - side * w * 0.3)} ${f(y - arch)} ${f(x + side * w * 0.4)} ${f(y - arch - 4)} ${f(outer)} ${f(y + 10)} C${f(x + side * w * 0.3)} ${f(y - arch + thick * 0.8)} ${f(x - side * w * 0.4)} ${f(y - arch + thick * 1.2)} ${f(inner + side * 4)} ${f(y + 8 + thick)}Z" fill="${color}"/>`;
    })
    .join("");
}

function nose(p: Person) {
  const { width, length } = p.nose;
  const x = CX + p.turn * 1.45;
  const root = CX + p.turn * 1.05;
  const tip = 438 + length;
  return `<path d="M${f(root + 10)} 430 C${f(root + 18)} 470 ${f(x + width * 0.5)} ${tip - 42} ${f(x + width)} ${tip - 8} C${f(x + width + 6)} ${tip + 14} ${f(x + width * 0.4)} ${tip + 16} ${f(x + width * 0.25)} ${tip + 8} C${f(x + 8)} ${tip - 20} ${f(x + 2)} ${tip - 60} ${f(root + 10)} 430Z" fill="${p.skin.shade}" opacity="0.85"/>
    <path d="M${f(x - width * 0.7)} ${tip + 8} C${f(x - width * 0.2)} ${tip + 30} ${f(x + width * 0.3)} ${tip + 30} ${f(x + width * 0.9)} ${tip + 6} C${f(x + width * 0.3)} ${tip + 14} ${f(x - width * 0.3)} ${tip + 14} ${f(x - width * 0.7)} ${tip + 8}Z" fill="${p.skin.deep}" opacity="0.6"/>
    <path d="M${f(x - width)} ${tip - 10} C${f(x - width - 12)} ${tip + 10} ${f(x - width * 0.6)} ${tip + 18} ${f(x - width * 0.45)} ${tip + 9}" fill="none" stroke="${p.skin.deep}" stroke-width="5" stroke-linecap="round" opacity="0.75"/>
    <path d="M${f(x + width)} ${tip - 10} C${f(x + width + 12)} ${tip + 10} ${f(x + width * 0.6)} ${tip + 18} ${f(x + width * 0.45)} ${tip + 9}" fill="none" stroke="${p.skin.deep}" stroke-width="5" stroke-linecap="round" opacity="0.75"/>
    <path d="M${f(root - 6)} 446 Q${f(x - 10)} ${tip - 50} ${f(x - 8)} ${tip - 20}" fill="none" stroke="${p.skin.light}" stroke-width="10" stroke-linecap="round" opacity="0.7"/>
    <ellipse cx="${f(x - 7)}" cy="${tip - 9}" rx="9" ry="7" fill="${p.skin.light}" opacity="0.8"/>`;
}

function mouth(p: Person) {
  const { width, smile, fullness, teeth } = p.mouth;
  const x = CX + p.turn * 1.15;
  const y = 438 + p.nose.length + 62;
  const l = x - width;
  const r = x + width;
  const corner = y - smile;
  const upper = `M${f(l)} ${f(corner)} C${f(x - width * 0.55)} ${f(y - fullness * 0.6)} ${f(x - width * 0.22)} ${f(y - fullness - 3)} ${f(x)} ${f(y - fullness * 0.55)} C${f(x + width * 0.22)} ${f(y - fullness - 3)} ${f(x + width * 0.55)} ${f(y - fullness * 0.6)} ${f(r)} ${f(corner)} C${f(x + width * 0.4)} ${f(y + 5)} ${f(x - width * 0.4)} ${f(y + 5)} ${f(l)} ${f(corner)}Z`;
  const gap = teeth ? 17 : 0;
  const lower = `M${f(l + 8)} ${f(corner + 2)} C${f(x - width * 0.4)} ${f(y + 4 + gap)} ${f(x + width * 0.4)} ${f(y + 4 + gap)} ${f(r - 8)} ${f(corner + 2)} C${f(x + width * 0.55)} ${f(y + gap + fullness * 1.5)} ${f(x - width * 0.55)} ${f(y + gap + fullness * 1.5)} ${f(l + 8)} ${f(corner + 2)}Z`;
  const open = `M${f(l + 4)} ${f(corner)} C${f(x - width * 0.4)} ${f(y + 3)} ${f(x + width * 0.4)} ${f(y + 3)} ${f(r - 4)} ${f(corner)} C${f(x + width * 0.5)} ${f(y + gap + 10)} ${f(x - width * 0.5)} ${f(y + gap + 10)} ${f(l + 4)} ${f(corner)}Z`;
  return `${teeth ? `<path d="${open}" fill="#4a1d22"/><clipPath id="mouth"><path d="${open}"/></clipPath><rect x="${f(l)}" y="${f(corner - 10)}" width="${f(width * 2)}" height="${f(smile + 20)}" fill="#f3ece2" clip-path="url(#mouth)"/>` : ""}
    <path d="${lower}" fill="${p.skin.lip}"/>
    <path d="${upper}" fill="${p.skin.lip}"/>
    <path d="${upper}" fill="#3a1016" opacity="0.24"/>
    <path d="M${f(l - 2)} ${f(corner)} C${f(x - width * 0.4)} ${f(y + 5)} ${f(x + width * 0.4)} ${f(y + 5)} ${f(r + 2)} ${f(corner)}" fill="none" stroke="${p.skin.deep}" stroke-width="${teeth ? 3 : 5}" stroke-linecap="round"/>
    <path d="M${f(x - width * 0.3)} ${f(y + gap + fullness * 0.75)} Q${f(x)} ${f(y + gap + fullness * 0.95)} ${f(x + width * 0.22)} ${f(y + gap + fullness * 0.72)}" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity="0.35"/>
    <path d="M${f(x - width * 0.45)} ${f(y + gap + fullness * 1.5 + 9)} Q${f(x)} ${f(y + gap + fullness * 1.5 + 18)} ${f(x + width * 0.45)} ${f(y + gap + fullness * 1.5 + 9)}" fill="none" stroke="${p.skin.shade}" stroke-width="8" stroke-linecap="round" opacity="0.9"/>
    <path d="M${f(l - 8)} ${f(corner - 8)} q-4 9 2 16 M${f(r + 8)} ${f(corner - 8)} q4 9 -2 16" fill="none" stroke="${p.skin.deep}" stroke-width="3.5" stroke-linecap="round" opacity="0.5"/>`;
}

function glasses(p: Person) {
  if (!p.glasses) return "";
  const y = 446;
  const frame = "#2a1d24";
  const lens = ([-1, 1] as const)
    .map((side) => {
      const x = CX + p.turn * 1.1 + side * (p.eye.gap + 4);
      const w = Math.sign(p.turn) === side ? 58 : 66;
      const rx = p.glasses === "round" ? w : 20;
      return `<rect x="${f(x - w)}" y="${y - 54}" width="${w * 2}" height="108" rx="${Math.min(rx, 54)}" fill="#dff1ff" fill-opacity="0.12" stroke="${frame}" stroke-width="9"/>
        <path d="M${f(x - w * 0.55)} ${y - 28} l34 -18 M${f(x - w * 0.62)} ${y - 6} l14 -8" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity="0.5"/>`;
    })
    .join("");
  const mid = CX + p.turn * 1.1;
  return `${lens}<path d="M${f(mid - p.eye.gap + 60)} ${y - 16} Q${f(mid)} ${y - 36} ${f(mid + p.eye.gap - 60)} ${y - 16}" fill="none" stroke="${frame}" stroke-width="8"/>
    <path d="M${f(mid - p.eye.gap - 66)} ${y - 22} L${f(CX - p.face.temple)} ${y - 30} M${f(mid + p.eye.gap + 60)} ${y - 22} L${f(CX + p.face.temple)} ${y - 30}" fill="none" stroke="${frame}" stroke-width="8" stroke-linecap="round"/>`;
}

function wrinkles(p: Person) {
  if (p.age < 38) return "";
  const x = CX + p.turn * 1.15;
  const y = 438 + p.nose.length;
  const strong = p.age > 60 ? 0.6 : 0.3;
  const lines = [
    `M${f(x - p.nose.width - 12)} ${y - 6} C${f(x - 62)} ${y + 24} ${f(x - p.mouth.width - 14)} ${y + 40} ${f(x - p.mouth.width - 16)} ${y + 70}`,
    `M${f(x + p.nose.width + 12)} ${y - 6} C${f(x + 62)} ${y + 24} ${f(x + p.mouth.width + 14)} ${y + 40} ${f(x + p.mouth.width + 16)} ${y + 70}`,
  ];
  if (p.age > 60) {
    for (const side of [-1, 1]) {
      const ex = CX + p.turn + side * (p.eye.gap + p.eye.size + 16);
      lines.push(`M${f(ex)} 434 l${side * 24} -10 M${f(ex + side * 2)} 450 l${side * 24} 4 M${f(ex - side * 74)} 474 q${side * 30} 16 ${side * 62} 0`);
    }
    lines.push(`M${f(x - 74)} 300 q70 -16 144 -2 M${f(x - 52)} 328 q52 -10 108 0`);
  }
  return lines.map((d) => `<path d="${d}" fill="none" stroke="${p.skin.deep}" stroke-width="4" stroke-linecap="round" opacity="${strong}"/>`).join("");
}

/* ------------------------------------------------------------------ hair and clothes */

interface Look {
  /** Behind the neck and shoulders. */
  back?: (p: Person, rnd: Random) => string;
  /** Over the forehead: a filled shape that also casts a shadow on the face. */
  front: string;
  /** Strand strokes clipped to the front shape, and anything on top of it. */
  detail?: (p: Person, rnd: Random) => string;
  /** Facial hair, drawn under the lips. */
  beard?: (p: Person, rnd: Random) => string;
  moustache?: (p: Person) => string;
  clothes: (p: Person) => string;
  ears?: boolean;
}

/** Tapered-looking strands: many thin arcs that follow a direction field. */
function strands(rnd: Random, count: number, from: (t: number) => [Point, Point, Point], color: string, width: number, opacity: number) {
  return Array.from({ length: count }, (_, i) => {
    const t = (i + rnd.range(0, 0.8)) / count;
    const [a, b, c] = from(t);
    return `<path d="M${f(a[0])} ${f(a[1])} Q${f(b[0] + rnd.range(-14, 14))} ${f(b[1] + rnd.range(-14, 14))} ${f(c[0])} ${f(c[1])}" fill="none" stroke="${color}" stroke-width="${f(rnd.range(width * 0.4, width))}" stroke-linecap="round" opacity="${opacity}"/>`;
  }).join("");
}

/** A cloud of overlapping curls inside an ellipse ring. */
function curls(rnd: Random, count: number, cx: number, cy: number, rx: number, ry: number, inner: number, r: number, fill: string, hi: string) {
  return Array.from({ length: count }, () => {
    const a = rnd.range(Math.PI * 0.94, Math.PI * 2.06);
    const d = rnd.range(inner, 1);
    const x = cx + Math.cos(a) * rx * d;
    const y = cy + Math.sin(a) * ry * d;
    const size = rnd.range(r * 0.7, r * 1.25);
    return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(size)}" fill="${fill}"/><path d="M${f(x - size * 0.6)} ${f(y - size * 0.1)} q${f(size * 0.2)} ${f(-size * 0.7)} ${f(size * 0.95)} ${f(-size * 0.45)}" fill="none" stroke="${hi}" stroke-width="5" stroke-linecap="round" opacity="${f(Math.max(0.1, 0.7 - (x - cx + rx) / (rx * 3.2)))}"/>`;
  }).join("");
}

const torso = (p: Person, neck = 110, rise = 0) =>
  `<path d="M70 960 C84 ${820 - rise} 190 ${768 - rise} ${CX - neck} ${740 - rise} C${CX - 40} ${790 - rise} ${CX + 40} ${790 - rise} ${CX + neck} ${740 - rise} C770 ${768 - rise} 876 ${820 - rise} 890 960Z" fill="${p.cloth.base}"/>
  <path d="M${CX + neck} ${740 - rise} C770 ${768 - rise} 876 ${820 - rise} 890 960 L660 960 C690 880 650 800 ${CX + neck - 36} ${762 - rise}Z" fill="${p.cloth.shade}"/>
  <path d="M208 960 C204 900 214 862 240 830 M730 960 C742 900 738 868 716 842" fill="none" stroke="${p.cloth.shade}" stroke-width="13" stroke-linecap="round"/>
  <path d="M112 900 C136 828 208 794 ${CX - neck - 20} ${762 - rise}" fill="none" stroke="${p.cloth.light}" stroke-width="15" stroke-linecap="round" opacity="0.7"/>`;

const LOOKS: Record<string, Look> = {
  // Sleek chin-length bob with a side part, ribbed roll neck.
  mara: {
    back: (p, rnd) => `<path d="M480 168 C290 168 250 330 262 470 C270 560 244 620 258 668 C300 700 372 690 390 640 L580 640 C600 692 672 700 712 668 C724 610 694 560 700 468 C712 320 668 168 480 168Z" fill="url(#hair)"/>
      ${strands(rnd, 26, (t) => [[290 + t * 70, 360], [262 + t * 70, 520], [274 + t * 86, 674]], p.hair.light, 5, 0.3)}`,
    front: "M262 500 C236 290 330 166 488 166 C640 166 724 286 700 512 C678 440 668 372 640 322 C582 306 500 268 462 214 C438 286 370 348 302 366 C290 408 274 446 262 500Z",
    detail: (p, rnd) =>
      `${strands(rnd, 24, (t) => [[462, 196], [300 + t * 90, 220 + t * 40], [262 + t * 60, 500 - t * 140]], p.hair.light, 5, 0.34)}
       ${strands(rnd, 16, (t) => [[466, 196], [620 + t * 50, 226], [650 + t * 56, 370 + t * 90]], p.hair.light, 5, 0.26)}
       <path d="M330 254 C368 208 410 194 446 190" fill="none" stroke="#fff" stroke-width="11" stroke-linecap="round" opacity="0.22"/>`,
    clothes: (p) =>
      `${torso(p, 106, 4)}
       <path d="M370 690 C420 730 540 730 590 690 L596 772 C540 816 420 816 364 772Z" fill="${p.cloth.base}"/>
       <path d="M370 690 C420 730 540 730 590 690 L590 706 C540 746 420 746 370 706Z" fill="${p.cloth.light}"/>
       <path d="M${Array.from({ length: 11 }, (_, i) => `${384 + i * 19} ${724 + Math.sin((i / 10) * Math.PI) * 16} v62`).join(" M")}" fill="none" stroke="${p.cloth.shade}" stroke-width="6" stroke-linecap="round"/>`,
  },
  // Short coily hair with a crisp line-up and a full beard, open overshirt.
  idris: {
    ears: true,
    front: "M304 420 C278 250 350 188 480 188 C612 188 682 252 656 420 C646 380 640 340 626 304 C560 282 400 282 336 304 C322 340 314 380 304 420Z",
    detail: (p, rnd) =>
      Array.from({ length: 420 }, () => {
        const x = rnd.range(296, 664);
        const y = rnd.range(188, 330);
        return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(rnd.range(2.5, 5))}" fill="${x + y * 0.6 < 640 ? p.hair.light : p.hair.shade}" opacity="0.6"/>`;
      }).join(""),
    beard: (p, rnd) =>
      `<path d="M324 456 C332 520 348 556 392 566 C420 548 446 540 494 542 C542 540 570 548 596 566 C626 552 634 520 638 458 C656 520 648 590 612 640 C580 684 540 702 492 702 C440 702 390 684 354 640 C320 596 310 520 324 456Z" fill="url(#hair)"/>
       <path d="M418 626 C446 662 540 662 570 626 C546 640 442 640 418 626Z" fill="${p.skin.shade}" opacity="0.5"/>
       ${Array.from({ length: 230 }, () => {
         const x = rnd.range(352, 620);
         const y = rnd.range(622, 694) - Math.pow((x - 492) / 140, 2) * 42;
         return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(rnd.range(2, 4.4))}" fill="${x < 470 ? p.hair.light : p.hair.shade}" opacity="0.5"/>`;
       }).join("")}`,
    moustache: (p) => `<path d="M426 582 C448 548 476 544 494 556 C512 544 544 548 566 582 C534 566 514 566 494 572 C474 566 456 566 426 582Z" fill="${p.hair.base}"/>`,
    clothes: (p) =>
      `${torso(p, 118)}
       <path d="M362 742 C410 790 550 790 598 742 L566 960 L394 960Z" fill="#e9e2d4"/>
       <path d="M362 742 C410 790 550 790 598 742 C560 812 400 812 362 742Z" fill="#c9bfae"/>
       <path d="M362 738 L300 800 L372 846 L350 872 L440 960 L394 960 C380 880 366 810 362 738Z" fill="${p.cloth.light}"/>
       <path d="M598 738 L660 800 L588 846 L610 872 L520 960 L566 960 C580 880 594 810 598 738Z" fill="${p.cloth.base}" stroke="${p.cloth.shade}" stroke-width="6"/>`,
  },
  // Silver hair swept into a high bun, soft cardigan with a pin.
  noor: {
    ears: true,
    back: (p, rnd) => `<circle cx="548" cy="180" r="94" fill="url(#hair)"/>
      ${strands(rnd, 16, (t) => [[476 + t * 30, 216 - t * 130], [560, 90 + t * 60], [636 - t * 20, 160 + t * 100]], p.hair.shade, 6, 0.55)}`,
    front: "M300 452 C262 270 356 184 480 186 C606 188 696 270 662 452 C650 396 636 356 602 326 C552 302 508 270 492 236 C470 290 414 320 358 326 C326 358 312 396 300 452Z",
    detail: (p, rnd) =>
      `${strands(rnd, 30, (t) => [[322 + t * 30, 420 - t * 130], [320 + t * 90, 230 - t * 30], [480 + t * 90, 190 + t * 6]], p.hair.shade, 5, 0.6)}
       ${strands(rnd, 22, (t) => [[650 - t * 20, 420 - t * 120], [650 - t * 90, 240 - t * 30], [506 - t * 6, 232 - t * 40]], p.hair.light, 5, 0.8)}`,
    clothes: (p) =>
      `${torso(p, 112)}
       <path d="M370 742 C420 780 540 780 590 742 L482 930Z" fill="#f2e9dc"/>
       <path d="M370 742 C420 780 540 780 590 742 L566 784 C520 808 440 808 394 784Z" fill="#d6c8b4"/>
       <path d="M370 740 L482 930 L482 960 L450 960 L344 752Z M590 740 L482 930 L482 960 L514 960 L616 752Z" fill="${p.cloth.light}"/>
       <circle cx="620" cy="860" r="24" fill="#e0b04a"/><circle cx="620" cy="860" r="10" fill="#8a5c1d"/><circle cx="612" cy="852" r="6" fill="#fff3c4"/>`,
  },
  // Loose copper curls, freckles, denim jacket.
  teo: {
    ears: true,
    back: (p, rnd) => curls(rnd, 40, 480, 330, 196, 172, 0.7, 40, p.hair.shade, p.hair.base),
    front: "M322 372 C300 256 378 190 480 190 C584 190 660 256 640 372 C620 330 590 308 556 316 C520 292 486 328 452 308 C420 296 392 334 368 326 C346 328 330 348 322 372Z",
    detail: (p, rnd) => curls(rnd, 54, 480, 336, 160, 132, 0.4, 32, p.hair.base, p.hair.light),
    clothes: (p) =>
      `${torso(p, 100)}
       <path d="M380 742 C420 786 540 786 580 742 L562 960 L398 960Z" fill="#f0ece4"/>
       <path d="M380 742 C420 786 540 786 580 742 C556 808 404 808 380 742Z" fill="#cfc8bd"/>
       <path d="M378 722 L292 784 L366 838 L404 810 L440 960 L398 960 L360 800Z M582 722 L668 784 L594 838 L556 810 L520 960 L562 960 L600 800Z" fill="${p.cloth.light}" stroke="${p.cloth.shade}" stroke-width="6" stroke-linejoin="round"/>
       <path d="M250 872 h108 M606 872 h108 M430 900 v60" stroke="#e8a04c" stroke-width="5" stroke-dasharray="14 9" fill="none"/>
       <circle cx="414" cy="884" r="9" fill="#c98b3c"/>`,
  },
  // Long waves with a middle part, wrap blouse, hoops.
  priya: {
    ears: false,
    back: (p, rnd) => `<path d="M480 168 C300 168 262 300 270 420 C276 500 210 540 244 626 C270 690 196 730 232 822 C276 884 372 866 392 800 L568 800 C590 866 690 884 730 820 C764 728 690 690 716 622 C750 538 684 500 690 418 C698 290 650 168 480 168Z" fill="url(#hair)"/>
      ${strands(rnd, 30, (t) => [[280 + t * 110, 380], [200 + t * 110, 610], [280 + t * 100, 830]], p.hair.light, 6, 0.3)}
      ${strands(rnd, 30, (t) => [[576 + t * 110, 380], [700 + t * 40, 610], [590 + t * 110, 830]], p.hair.light, 6, 0.18)}`,
    front: "M288 556 C252 310 320 174 480 174 C642 174 712 310 674 556 C668 446 654 372 612 328 C550 300 496 252 480 210 C462 268 396 322 344 340 C308 386 296 458 288 556Z",
    detail: (p, rnd) =>
      `${strands(rnd, 26, (t) => [[478, 200], [300 + t * 90, 220 + t * 60], [296 + t * 14, 540 - t * 220]], p.hair.light, 5, 0.36)}
       ${strands(rnd, 26, (t) => [[484, 200], [660 - t * 90, 220 + t * 60], [668 - t * 14, 540 - t * 220]], p.hair.light, 5, 0.22)}
       <path d="M344 268 C376 222 414 206 450 198" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" opacity="0.2"/>`,
    clothes: (p) =>
      `${torso(p, 112)}
       <path d="M368 742 C420 776 540 776 592 742 L480 884Z" fill="url(#skin)"/>
       <path d="M368 742 C420 776 540 776 592 742 L558 784 C520 800 440 800 402 784Z" fill="${p.skin.shade}"/>
       <path d="M362 734 L480 884 L540 960 L462 960 L330 764Z" fill="${p.cloth.light}"/>
       <path d="M598 734 L480 884 L420 960 L496 960 L630 764Z" fill="${p.cloth.base}" stroke="${p.cloth.shade}" stroke-width="6" stroke-linejoin="round"/>
       <path d="M398 780 Q480 850 562 780" fill="none" stroke="#e8b95a" stroke-width="5"/><circle cx="480" cy="818" r="11" fill="#e8b95a"/>`,
  },
  // Bald crown, white side hair and moustache, crew-neck sweater over a collar.
  kenji: {
    ears: true,
    front: "M304 446 C286 392 294 330 326 292 C318 342 336 370 350 396 C332 402 316 420 304 446Z M656 446 C674 392 666 330 634 292 C642 342 624 370 610 396 C628 402 644 420 656 446Z",
    detail: (p, rnd) =>
      `${strands(rnd, 18, (t) => [[310 + t * 20, 430 - t * 30], [300, 350], [324 + t * 6, 300 + t * 30]], p.hair.light, 5, 0.9)}
       ${strands(rnd, 18, (t) => [[650 - t * 20, 430 - t * 30], [660, 350], [636 - t * 6, 300 + t * 30]], p.hair.shade, 5, 0.6)}`,
    moustache: (p) => `<path d="M400 594 C420 548 462 540 482 558 C502 540 546 548 566 594 C540 584 516 582 482 576 C450 582 428 584 400 594Z" fill="${p.hair.base}"/>
      <path d="M416 580 C436 560 458 558 478 566 M550 580 C530 560 508 558 488 566" fill="none" stroke="${p.hair.shade}" stroke-width="4" stroke-linecap="round"/>`,
    clothes: (p) =>
      `${torso(p, 118)}
       <path d="M366 742 C410 792 550 792 594 742 C570 830 390 830 366 742Z" fill="${p.cloth.shade}"/>
       <path d="M370 726 L346 786 L422 814 L470 776 C430 772 394 754 370 726Z M590 726 L614 786 L538 814 L490 776 C530 772 566 754 590 726Z" fill="#eef0ea"/>
       <path d="M350 778 C400 846 560 846 610 778" fill="none" stroke="${p.cloth.light}" stroke-width="22" stroke-linecap="round"/>`,
  },
};

const PEOPLE: Person[] = [
  {
    id: "mara",
    background: ["#f3d9c4", "#e9bfa4"],
    skin: { light: "#ffe0c6", base: "#efbd98", shade: "#d08f72", deep: "#8f4f43", lip: "#b8544f", blush: "#e8716a" },
    hair: { base: "#2b1d24", shade: "#160e14", light: "#8b6470" },
    cloth: { base: "#d99a2b", shade: "#a96f18", light: "#f2bd4d" },
    face: { temple: 170, cheek: 172, jaw: 122, chin: 30, top: 208, jawY: 570, chinY: 662 },
    turn: 18,
    eye: { iris: "#5a3825", gap: 76, size: 33, open: 0.66 },
    brow: { thick: 13, arch: 16 },
    nose: { width: 24, length: 88 },
    mouth: { width: 54, smile: 12, fullness: 19 },
    age: 29,
    earrings: "#e8b95a",
  },
  {
    id: "idris",
    background: ["#bfded4", "#93c2b8"],
    skin: { light: "#b97a55", base: "#8d5435", shade: "#663823", deep: "#361a11", lip: "#7a3a34", blush: "#a1442f" },
    hair: { base: "#1c1412", shade: "#0c0807", light: "#5a453c" },
    cloth: { base: "#27566b", shade: "#173847", light: "#3f7d94" },
    face: { temple: 174, cheek: 176, jaw: 152, chin: 56, top: 214, jawY: 588, chinY: 672 },
    turn: -16,
    eye: { iris: "#3a2114", gap: 78, size: 30, open: 0.62 },
    brow: { thick: 19, arch: 8 },
    nose: { width: 37, length: 90 },
    mouth: { width: 58, smile: 14, fullness: 20, teeth: true },
    age: 42,
    tone: true,
  },
  {
    id: "noor",
    background: ["#d9d3ee", "#b9b0d9"],
    skin: { light: "#eec39b", base: "#d39c74", shade: "#ae7453", deep: "#70402f", lip: "#9e5152", blush: "#c4605a" },
    hair: { base: "#cfc9cb", shade: "#918993", light: "#f6f2f0" },
    cloth: { base: "#7a3b5e", shade: "#52223f", light: "#9d567d" },
    face: { temple: 166, cheek: 170, jaw: 126, chin: 40, top: 214, jawY: 572, chinY: 660 },
    turn: -22,
    eye: { iris: "#46301f", gap: 74, size: 28, open: 0.58 },
    brow: { thick: 10, arch: 14 },
    nose: { width: 26, length: 96 },
    mouth: { width: 50, smile: 14, fullness: 13, teeth: true },
    age: 68,
    glasses: "round",
    earrings: "#d9dbe0",
    tone: true,
  },
  {
    id: "teo",
    background: ["#cfe0f2", "#a7c4e4"],
    skin: { light: "#ffe4d2", base: "#f5c6ad", shade: "#da9984", deep: "#995649", lip: "#c16a64", blush: "#ef7f72" },
    hair: { base: "#b0502a", shade: "#7c3019", light: "#ea9459" },
    cloth: { base: "#41669b", shade: "#2a4671", light: "#5d85b9" },
    face: { temple: 154, cheek: 152, jaw: 112, chin: 34, top: 214, jawY: 598, chinY: 690 },
    turn: 24,
    eye: { iris: "#3f7f72", gap: 68, size: 29, open: 0.68 },
    brow: { thick: 12, arch: 10 },
    nose: { width: 25, length: 108 },
    mouth: { width: 46, smile: 8, fullness: 15 },
    age: 23,
    freckles: true,
  },
  {
    id: "priya",
    background: ["#f6dfae", "#eec272"],
    skin: { light: "#d89a68", base: "#b0704a", shade: "#874b32", deep: "#4f2719", lip: "#96393f", blush: "#bd4a3c" },
    hair: { base: "#24140f", shade: "#120a08", light: "#96603f" },
    cloth: { base: "#2f7254", shade: "#1c4d37", light: "#46916f" },
    face: { temple: 162, cheek: 166, jaw: 130, chin: 46, top: 210, jawY: 574, chinY: 656 },
    turn: -10,
    eye: { iris: "#3b2011", gap: 74, size: 34, open: 0.68 },
    brow: { thick: 16, arch: 15 },
    nose: { width: 28, length: 84 },
    mouth: { width: 58, smile: 18, fullness: 21, teeth: true },
    age: 33,
    earrings: "#e8b95a",
  },
  {
    id: "kenji",
    background: ["#e2e6cf", "#c2cca2"],
    skin: { light: "#f8d3ab", base: "#e2ad83", shade: "#c08360", deep: "#804b37", lip: "#a85f55", blush: "#d9705c" },
    hair: { base: "#e6e3e0", shade: "#a5a0a0", light: "#ffffff" },
    cloth: { base: "#2c3557", shade: "#1a2140", light: "#454f78" },
    face: { temple: 176, cheek: 184, jaw: 150, chin: 54, top: 196, jawY: 582, chinY: 668 },
    turn: 14,
    eye: { iris: "#3a261a", gap: 80, size: 26, open: 0.48 },
    brow: { thick: 17, arch: 14 },
    nose: { width: 34, length: 100 },
    mouth: { width: 52, smile: 12, fullness: 14 },
    age: 72,
    glasses: "square",
  },
];

/* ------------------------------------------------------------------ composition */

function portrait(p: Person, tone: boolean) {
  const look = LOOKS[p.id];
  const rnd = createRandom(`portrait-${p.id}`);
  const face = facePath(p);
  const { skin, hair } = p;
  const [bgTop, bgBottom] = tone ? ["#3c3c3c", "#262626"] : p.background;
  const x = CX + p.turn;
  const neck = p.face.jaw * 0.72;

  const freckles = p.freckles
    ? Array.from({ length: 70 }, () => {
        const side = rnd.chance(0.5) ? -1 : 1;
        return `<circle cx="${f(x + side * rnd.range(10, 118))}" cy="${f(rnd.range(466, 524))}" r="${f(rnd.range(2.2, 4.4))}" fill="${skin.deep}" opacity="0.38"/>`;
      }).join("")
    : "";

  return `<defs>
      <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bgTop}"/><stop offset="1" stop-color="${bgBottom}"/></linearGradient>
      <radialGradient id="halo" cx="0.42" cy="0.4" r="0.5"><stop offset="0" stop-color="#fff" stop-opacity="${tone ? 0.3 : 0.45}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
      <linearGradient id="skin" gradientUnits="userSpaceOnUse" x1="330" y1="240" x2="660" y2="700"><stop offset="0" stop-color="${skin.light}"/><stop offset="0.4" stop-color="${skin.base}"/><stop offset="1" stop-color="${skin.base}"/></linearGradient>
      <linearGradient id="hair" gradientUnits="userSpaceOnUse" x1="320" y1="180" x2="660" y2="700"><stop offset="0" stop-color="${hair.base}"/><stop offset="0.45" stop-color="${hair.base}"/><stop offset="1" stop-color="${hair.shade}"/></linearGradient>
      <filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="16"/></filter>
      <pattern id="hatch" width="11" height="11" patternUnits="userSpaceOnUse" patternTransform="rotate(48)"><rect width="3" height="11" fill="${skin.deep}"/></pattern>
      <clipPath id="face"><path d="${face}"/></clipPath>
      <clipPath id="front"><path d="${look.front}"/></clipPath>
    </defs>
    <rect width="${SIZE}" height="${SIZE}" fill="url(#bg)"/>
    <rect width="${SIZE}" height="${SIZE}" fill="url(#halo)"/>
    ${look.back?.(p, rnd) ?? ""}
    <path d="M${f(CX - neck)} 520 C${f(CX - neck + 4)} 660 ${f(CX - neck - 6)} 710 ${f(CX - neck - 40)} 752 C${CX - 50} 826 ${CX + 50} 826 ${f(CX + neck + 40)} 752 C${f(CX + neck + 6)} 710 ${f(CX + neck - 4)} 660 ${f(CX + neck)} 520Z" fill="${skin.base}"/>
    <path d="M${f(CX - neck)} 560 C${f(CX - 30)} ${p.face.chinY + 76} ${f(CX + 60)} ${p.face.chinY + 66} ${f(CX + neck)} 540 L${f(CX + neck)} 700 L${f(CX + neck + 40)} 752 C${CX + 80} 792 ${CX + 30} 800 ${CX} 800 C${f(CX + neck * 0.7)} 730 ${f(CX + 30)} ${p.face.chinY + 84} ${f(CX - neck)} 620Z" fill="${skin.shade}"/>
    ${look.clothes(p)}
    ${look.ears ? ear(p, -1) + ear(p, 1) : ""}
    <path d="${face}" fill="url(#skin)"/>
    <g clip-path="url(#face)">
      <path d="M${f(x + 118)} 230 C${f(x + 150)} 320 ${f(x + 128)} 390 ${f(x + 148)} 450 C${f(x + 166)} 500 ${f(x + 112)} 528 ${f(x + 108)} 570 C${f(x + 104)} 616 ${f(x + 66)} 650 ${f(x - 6)} ${p.face.chinY + 10} L760 720 L760 200Z" fill="${skin.shade}"/>
      <path d="M${f(x + 150)} 420 C${f(x + 176)} 500 ${f(x + 122)} 540 ${f(x + 96)} 640 L760 700 L760 400Z" fill="url(#hatch)" opacity="0.2"/>
      <ellipse cx="${f(x - 94)}" cy="518" rx="54" ry="34" fill="${skin.blush}" opacity="0.34" filter="url(#soft)"/>
      <ellipse cx="${f(x + 108)}" cy="516" rx="44" ry="30" fill="${skin.blush}" opacity="0.3" filter="url(#soft)"/>
      <ellipse cx="${f(x - 66)}" cy="${p.face.top + 86}" rx="72" ry="44" fill="${skin.light}" opacity="0.6" filter="url(#soft)"/>
      <ellipse cx="${f(x - 104)}" cy="486" rx="38" ry="22" fill="${skin.light}" opacity="0.6" filter="url(#soft)"/>
      <path d="${look.front}" fill="${skin.deep}" opacity="0.32" transform="translate(9 20)"/>
      ${freckles}
    </g>
    ${wrinkles(p)}
    ${eyes(p)}
    ${brows(p)}
    ${nose(p)}
    ${look.beard?.(p, rnd) ?? ""}
    ${mouth(p)}
    ${look.moustache?.(p) ?? ""}
    ${glasses(p)}
    <path d="${look.front}" fill="url(#hair)"/>
    <g clip-path="url(#front)">${p.id === "teo" ? "" : (look.detail?.(p, rnd) ?? "")}</g>
    ${p.id === "teo" ? (look.detail?.(p, rnd) ?? "") : ""}`;
}

/* ------------------------------------------------------------------ main */

async function write(name: string, body: string, tone: boolean) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">${body}</svg>`;
  const file = path.join(outDir, `${name}.webp`);
  const image = sharp(Buffer.from(svg));
  // Lift the midtones so faces of every skin tone keep their shading in a single ink.
  if (tone) image.grayscale().gamma(1, 1.35).linear(1.18, -20);
  await image.webp({ quality: 84 }).toFile(file);
  console.log(`${path.relative(process.cwd(), file).padEnd(44)} ${(fs.statSync(file).size / 1024).toFixed(0)} KB`);
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  for (const person of PEOPLE) {
    await write(person.id, portrait(person, false), false);
    if (person.tone) await write(`${person.id}-tone`, portrait(person, true), true);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
