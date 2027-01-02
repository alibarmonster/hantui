import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRandom, type Random } from "../src/lib/random";

/**
 * Paints the three pictures of the #321 Stepped Mask Frame posters into `public/studio/posters/`:
 * a dahlia against a morning sky, a sunrise over soft fields and an evening garden. Vector art is
 * rasterized with `rsvg-convert` and written as WebP, at most 60 kB each. Deterministic.
 */

const OUT_DIR = path.join(process.cwd(), "public/studio/posters");
const MAX_BYTES = 60 * 1024;

const f = (n: number) => n.toFixed(1);

const svg = (width: number, height: number, defs: string, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs>${defs}</defs>${body}</svg>`;

const linear = (id: string, stops: readonly (readonly [number, string, number?])[], vector = "x1='0' y1='0' x2='0' y2='1'") =>
  `<linearGradient id="${id}" ${vector}>${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join("")}</linearGradient>`;

const radial = (id: string, stops: readonly (readonly [number, string, number?])[], extra = "") =>
  `<radialGradient id="${id}" ${extra}>${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join("")}</radialGradient>`;

const blur = (id: string, deviation: number) => `<filter id="${id}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="${deviation}"/></filter>`;

/* ------------------------------------------------------------------------------------- dahlia */

interface Ring {
  count: number;
  length: number;
  width: number;
  turn: number;
  fill: string;
  edge: string;
  vein: string;
}

/** One cupped petal pointing up from the center: a soft point, a lit rim and a center crease. */
function petal(ring: Ring, angle: number, length: number, width: number, cx: number, cy: number): string {
  const w = width / 2;
  const shape =
    `M 0 0 C ${f(w * 0.55)} ${f(-length * 0.14)} ${f(w * 1.12)} ${f(-length * 0.5)} ${f(w * 0.78)} ${f(-length * 0.78)} ` +
    `C ${f(w * 0.58)} ${f(-length * 0.94)} ${f(w * 0.16)} ${f(-length * 0.95)} 0 ${f(-length)} ` +
    `C ${f(-w * 0.16)} ${f(-length * 0.95)} ${f(-w * 0.58)} ${f(-length * 0.94)} ${f(-w * 0.78)} ${f(-length * 0.78)} ` +
    `C ${f(-w * 1.12)} ${f(-length * 0.5)} ${f(-w * 0.55)} ${f(-length * 0.14)} 0 0 Z`;
  return (
    `<g transform="translate(${f(cx)} ${f(cy)}) rotate(${f(angle)})">` +
    `<path d="${shape}" fill="#5c1620" opacity="0.26" transform="translate(3 7)" filter="url(#petal-shade)"/>` +
    `<path d="${shape}" fill="url(#${ring.fill})"/>` +
    `<path d="M 0 0 C ${f(w * 0.55)} ${f(-length * 0.14)} ${f(w * 1.12)} ${f(-length * 0.5)} ${f(w * 0.78)} ${f(-length * 0.78)} C ${f(w * 0.58)} ${f(-length * 0.94)} ${f(w * 0.16)} ${f(-length * 0.95)} 0 ${f(-length)} C ${f(w * 0.04)} ${f(-length * 0.62)} ${f(w * 0.1)} ${f(-length * 0.34)} 0 0 Z" fill="#a31f2a" opacity="0.17"/>` +
    `<path d="M ${f(-w * 0.76)} ${f(-length * 0.76)} C ${f(-w * 0.58)} ${f(-length * 0.94)} ${f(-w * 0.16)} ${f(-length * 0.95)} 0 ${f(-length)} C ${f(w * 0.16)} ${f(-length * 0.95)} ${f(w * 0.58)} ${f(-length * 0.94)} ${f(w * 0.76)} ${f(-length * 0.76)}" fill="none" stroke="${ring.edge}" stroke-width="2.4" stroke-linecap="round" opacity="0.8"/>` +
    `<path d="M 0 ${f(-length * 0.14)} C ${f(w * 0.1)} ${f(-length * 0.4)} ${f(w * 0.04)} ${f(-length * 0.64)} 0 ${f(-length * 0.86)}" fill="none" stroke="${ring.vein}" stroke-width="2.2" stroke-linecap="round" opacity="0.55"/>` +
    `<path d="M ${f(-w * 0.2)} ${f(-length * 0.2)} C ${f(-w * 0.5)} ${f(-length * 0.42)} ${f(-w * 0.52)} ${f(-length * 0.6)} ${f(-w * 0.4)} ${f(-length * 0.72)} M ${f(w * 0.2)} ${f(-length * 0.2)} C ${f(w * 0.5)} ${f(-length * 0.42)} ${f(w * 0.52)} ${f(-length * 0.6)} ${f(w * 0.4)} ${f(-length * 0.72)}" fill="none" stroke="${ring.vein}" stroke-width="1.1" stroke-linecap="round" opacity="0.32"/>` +
    `</g>`
  );
}

function leaf(x: number, y: number, angle: number, length: number, width: number, fill: string): string {
  const shape = `M 0 0 C ${f(length * 0.25)} ${f(-width)} ${f(length * 0.7)} ${f(-width * 0.8)} ${f(length)} 0 C ${f(length * 0.68)} ${f(width * 0.72)} ${f(length * 0.26)} ${f(width * 0.86)} 0 0 Z`;
  let veins = "";
  for (let i = 1; i < 6; i++) {
    const at = (length * i) / 6.4;
    veins += `M ${f(at)} 0 q ${f(length * 0.08)} ${f(-width * 0.18)} ${f(length * 0.15)} ${f(-width * 0.44)} M ${f(at)} 0 q ${f(length * 0.08)} ${f(width * 0.18)} ${f(length * 0.15)} ${f(width * 0.4)} `;
  }
  return (
    `<g transform="translate(${x} ${y}) rotate(${angle})"><path d="${shape}" fill="url(#${fill})"/>` +
    `<path d="M 0 0 Q ${f(length * 0.5)} ${f(-width * 0.12)} ${f(length * 0.96)} 0 ${veins}" fill="none" stroke="#cfe3a4" stroke-width="2" opacity="0.55" stroke-linecap="round"/></g>`
  );
}

function dew(x: number, y: number, r: number): string {
  return (
    `<ellipse cx="${x + r * 0.35}" cy="${y + r * 0.55}" rx="${r}" ry="${r * 0.9}" fill="#6a1c24" opacity="0.28" filter="url(#petal-shade)"/>` +
    `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#drop)"/>` +
    `<circle cx="${x - r * 0.34}" cy="${y - r * 0.36}" r="${r * 0.24}" fill="#ffffff"/>`
  );
}

function drawDahlia(): string {
  const W = 760;
  const H = 900;
  const cx = 384;
  const cy = 372;
  const random = createRandom("poster-dahlia");

  const defs = [
    linear("sky", [[0, "#5f8fa6"], [0.46, "#a9c9cc"], [0.78, "#efe3cc"], [1, "#f6d9bd"]]),
    radial("glow", [[0, "#fff4df", 0.9], [1, "#fff4df", 0]]),
    linear("p1", [[0, "#8a1f2c"], [0.5, "#d9503a"], [1, "#f58a57"]], "x1='0' y1='1' x2='0.25' y2='0'"),
    linear("p2", [[0, "#a82a2d"], [0.5, "#ec6a42"], [1, "#fda668"]], "x1='0' y1='1' x2='0.2' y2='0'"),
    linear("p3", [[0, "#c23d30"], [0.52, "#f7844d"], [1, "#ffc286"]], "x1='0' y1='1' x2='0.1' y2='0'"),
    linear("p4", [[0, "#d4512f"], [0.55, "#fb9b55"], [1, "#ffd7a0"]], "x1='0' y1='1' x2='0' y2='0'"),
    linear("p5", [[0, "#dd6a2d"], [0.6, "#fdb25b"], [1, "#ffe6b4"]], "x1='0' y1='1' x2='0' y2='0'"),
    radial("hollow", [[0, "#6a111e", 0.62], [0.62, "#6a111e", 0.4], [1, "#6a111e", 0]]),
    radial("heart", [[0, "#6d2b14"], [0.6, "#a4461b"], [1, "#e58a2e"]], "cx='0.45' cy='0.4' r='0.6'"),
    radial("drop", [[0, "#ffffff", 0.16], [0.7, "#ffffff", 0.34], [1, "#ffffff", 0.82]], "cx='0.6' cy='0.65' r='0.6'"),
    linear("leaf-a", [[0, "#1f4a34"], [1, "#6f9a55"]], "x1='0' y1='0' x2='1' y2='0'"),
    linear("leaf-b", [[0, "#143326"], [1, "#3f6d46"]], "x1='0' y1='0' x2='1' y2='0'"),
    linear("stem", [[0, "#6f9a55"], [1, "#1f4a34"]], "x1='0' y1='0' x2='1' y2='0'"),
    blur("petal-shade", 4),
    blur("soft", 22),
    blur("far", 9),
  ].join("");

  let body = `<rect width="${W}" height="${H}" fill="url(#sky)"/>`;
  body += `<circle cx="${cx}" cy="${cy}" r="430" fill="url(#glow)"/>`;

  // Far blooms out of focus.
  for (const [x, y, r, color] of [
    [82, 696, 58, "#f29a78"],
    [688, 178, 40, "#f7c3a0"],
    [704, 706, 72, "#e9785c"],
    [40, 300, 26, "#ffe0c2"],
  ] as const) {
    let far = "";
    for (let i = 0; i < 8; i++) far += `<ellipse cx="${x}" cy="${y - r * 0.62}" rx="${r * 0.34}" ry="${r * 0.66}" fill="${color}" transform="rotate(${i * 45} ${x} ${y})"/>`;
    body += `<g filter="url(#far)" opacity="0.62">${far}<circle cx="${x}" cy="${y}" r="${r * 0.26}" fill="#b85a2a"/></g>`;
  }
  for (let i = 0; i < 16; i++) {
    body += `<circle cx="${f(random.range(0, W))}" cy="${f(random.range(0, H * 0.7))}" r="${f(random.range(4, 17))}" fill="#fff7e8" opacity="${f(random.range(0.2, 0.5))}" filter="url(#petal-shade)"/>`;
  }

  // Stem and leaves.
  body += leaf(368, 760, 196, 250, 74, "leaf-b");
  body += leaf(376, 806, -34, 286, 82, "leaf-a");
  body += `<path d="M ${cx - 6} ${cy + 60} C ${cx + 20} 580 ${cx - 40} 720 ${cx - 14} ${H + 20}" fill="none" stroke="url(#stem)" stroke-width="22" stroke-linecap="round"/>`;
  body += `<path d="M ${cx - 12} ${cy + 80} C ${cx + 13} 580 ${cx - 47} 720 ${cx - 21} ${H + 20}" fill="none" stroke="#cfe3a4" stroke-width="3" opacity="0.6"/>`;
  body += leaf(372, 690, 214, 178, 50, "leaf-a");

  // A soft shadow lifts the head off the sky.
  body += `<ellipse cx="${cx + 10}" cy="${cy + 34}" rx="268" ry="256" fill="#3d5f70" opacity="0.28" filter="url(#soft)"/>`;

  const rings: readonly Ring[] = [
    { count: 15, length: 304, width: 128, turn: 4, fill: "p1", edge: "#ffb08a", vein: "#7c1a28" },
    { count: 14, length: 250, width: 116, turn: 17, fill: "p2", edge: "#ffc59a", vein: "#992427" },
    { count: 13, length: 198, width: 100, turn: 2, fill: "p3", edge: "#ffdcb4", vein: "#b0352a" },
    { count: 11, length: 146, width: 82, turn: 22, fill: "p4", edge: "#ffe8c4", vein: "#c4482a" },
    { count: 9, length: 98, width: 62, turn: 8, fill: "p5", edge: "#fff3d6", vein: "#c85d24" },
  ];
  rings.forEach((ring, index) => {
    // Each ring sits in the shade of the one above it.
    if (index > 0) body += `<circle cx="${cx}" cy="${cy + index * 5 + 6}" r="${f(ring.length * 0.9)}" fill="url(#hollow)"/>`;
    // The back petals of a facing flower are a little foreshortened at the top.
    for (let i = 0; i < ring.count; i++) {
      const angle = ring.turn + (360 / ring.count) * i + random.range(-4, 4);
      const up = Math.cos((angle * Math.PI) / 180);
      const length = ring.length * random.range(0.93, 1.05) * (1 - 0.08 * Math.max(0, up));
      body += petal(ring, angle, length, ring.width * random.range(0.9, 1.08), cx, cy + index * 5);
    }
  });

  // Heart: a dome of seed points ringed with stamens.
  const hy = cy + 24;
  body += `<ellipse cx="${cx + 4}" cy="${hy + 10}" rx="58" ry="52" fill="#5c1620" opacity="0.45" filter="url(#petal-shade)"/>`;
  body += `<ellipse cx="${cx}" cy="${hy}" rx="52" ry="46" fill="url(#heart)"/>`;
  for (let i = 0; i < 74; i++) {
    const turn = i * 2.39996;
    const radius = 5.6 * Math.sqrt(i);
    const x = cx + Math.cos(turn) * radius;
    const y = hy + Math.sin(turn) * radius * 0.88;
    body += `<circle cx="${f(x + 1)}" cy="${f(y + 1.6)}" r="${f(3.4 - (i % 3) * 0.4)}" fill="#5a2110" opacity="0.6"/>`;
    body += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(3 - (i % 3) * 0.4)}" fill="${i < 26 ? "#c9b43c" : "#ffd04f"}"/>`;
  }
  for (let i = 0; i < 30; i++) {
    const a = (Math.PI * 2 * i) / 30 + random.range(-0.08, 0.08);
    const r = random.range(60, 82);
    const x = cx + Math.cos(a) * r;
    const y = hy + Math.sin(a) * r * 0.88;
    body += `<path d="M ${f(cx + Math.cos(a) * 42)} ${f(hy + Math.sin(a) * 36)} Q ${f(cx + Math.cos(a + 0.16) * 62)} ${f(hy + Math.sin(a + 0.16) * 55)} ${f(x)} ${f(y)}" fill="none" stroke="#ffd889" stroke-width="2.4" stroke-linecap="round"/>`;
    body += `<circle cx="${f(x)}" cy="${f(y)}" r="4.2" fill="#ffe27a"/><circle cx="${f(x - 1.2)}" cy="${f(y - 1.4)}" r="1.4" fill="#fffbe0"/>`;
  }

  body += dew(244, 330, 11) + dew(262, 356, 5.5) + dew(500, 492, 13) + dew(478, 520, 6) + dew(526, 250, 7) + dew(322, 568, 8);
  return svg(W, H, defs, body);
}

/* ------------------------------------------------------------------------------------ morning */

/** A rolling band of field with a lit top edge. */
function hill(width: number, height: number, base: number, sway: number, phase: number, fill: string, rim: string): string {
  let top = "";
  for (let i = 0; i <= 24; i++) {
    const x = (width * i) / 24;
    const y = base - sway * (Math.sin(i * 0.28 + phase) * 0.7 + Math.sin(i * 0.61 + phase * 2.1) * 0.3);
    top += `${i ? "L" : "M"} ${f(x)} ${f(y)} `;
  }
  return `<path d="${top}L ${width} ${height} L 0 ${height} Z" fill="url(#${fill})"/><path d="${top}" fill="none" stroke="${rim}" stroke-width="3" opacity="0.7"/>`;
}

function cloud(random: Random, x: number, y: number, size: number, color: string, opacity: number): string {
  let puffs = "";
  for (let i = 0; i < 9; i++) {
    puffs += `<ellipse cx="${f(x + (i - 4) * size * 0.34 + random.range(-8, 8))}" cy="${f(y - Math.sin((i / 8) * Math.PI) * size * 0.34 + random.range(-5, 5))}" rx="${f(size * random.range(0.34, 0.52))}" ry="${f(size * random.range(0.2, 0.32))}" fill="${color}"/>`;
  }
  return `<g filter="url(#cloud-soft)" opacity="${opacity}">${puffs}</g>`;
}

function drawMorning(): string {
  const W = 720;
  const H = 1040;
  const random = createRandom("poster-morning");
  const defs = [
    linear("sky", [[0, "#6e8fbf"], [0.38, "#a9bedb"], [0.62, "#e8d3cc"], [0.8, "#f7c79d"], [1, "#f4b183"]]),
    radial("sun", [[0, "#fff6dd"], [0.32, "#ffe3ae", 0.9], [1, "#ffcf99", 0]]),
    linear("h1", [[0, "#c9aab6"], [1, "#b9a0b4"]]),
    linear("h2", [[0, "#a59ab0"], [1, "#807f9d"]]),
    linear("h3", [[0, "#55715f"], [1, "#3a5646"]]),
    linear("h4", [[0, "#3f5e44"], [1, "#223d2e"]]),
    blur("cloud-soft", 11),
    blur("haze", 26),
  ].join("");

  let body = `<rect width="${W}" height="${H}" fill="url(#sky)"/>`;
  body += `<circle cx="536" cy="752" r="330" fill="url(#sun)"/><circle cx="536" cy="752" r="54" fill="#fff4d6"/>`;
  body += cloud(random, 150, 210, 96, "#f3eef0", 0.55);
  body += cloud(random, 560, 372, 74, "#fbe6dc", 0.6);
  body += cloud(random, 112, 560, 120, "#ffe4cf", 0.72);
  body += cloud(random, 610, 640, 80, "#ffd9bd", 0.7);
  body += hill(W, H, 884, 26, 0.4, "h1", "#f6d3c6");
  body += `<ellipse cx="260" cy="918" rx="360" ry="36" fill="#fbdcc2" opacity="0.65" filter="url(#haze)"/>`;
  body += hill(W, H, 916, 24, 2.6, "h2", "#e8c3c0");
  body += `<ellipse cx="520" cy="944" rx="300" ry="30" fill="#f6d2bd" opacity="0.5" filter="url(#haze)"/>`;
  body += hill(W, H, 944, 16, 4.4, "h3", "#dfd3a4");
  body += hill(W, H, 1004, 18, 1.5, "h4", "#b9c47a");

  // Round trees on the near ridges, each with a lit side.
  for (const [x, y, r] of [[70, 905, 16], [96, 914, 11], [420, 916, 13], [636, 898, 18], [668, 910, 12]] as const) {
    body += `<path d="M ${x} ${y + r * 2.1} v ${-r}" stroke="#2c3f36" stroke-width="${f(r * 0.22)}"/><ellipse cx="${x}" cy="${y}" rx="${r}" ry="${f(r * 1.3)}" fill="#45604f"/><ellipse cx="${x + r * 0.28}" cy="${y - r * 0.26}" rx="${f(r * 0.58)}" ry="${f(r * 0.82)}" fill="#7d8f62" opacity="0.75"/>`;
  }
  let blades = "";
  for (let i = 0; i < 300; i++) {
    const x = random.range(0, W);
    const y = random.range(1012, H + 6);
    blades += `M ${f(x)} ${f(y)} q ${f(random.range(-4, 7))} ${f(-random.range(8, 18))} ${f(random.range(-3, 11))} ${f(-random.range(14, 30))} `;
  }
  body += `<path d="${blades}" fill="none" stroke="#8fae6c" stroke-width="1.7" opacity="0.5" stroke-linecap="round"/>`;
  return svg(W, H, defs, body);
}

/* ------------------------------------------------------------------------------------- garden */

interface Bloom {
  x: number;
  y: number;
  r: number;
  petals: number;
  outer: string;
  inner: string;
  heart: string;
}

function blossom(random: Random, bloom: Bloom): string {
  const { x, y, r, petals, outer, inner, heart } = bloom;
  const turn = random.range(0, 360);
  const daisy = petals > 9;
  let out = "";
  const layers = daisy ? ([[1, outer, 0], [0.74, inner, 180 / petals]] as const) : ([[1, outer, 0], [0.68, inner, 180 / petals], [0.4, outer, 0]] as const);
  for (const [scale, color, offset] of layers) {
    for (let i = 0; i < petals; i++) {
      const angle = turn + offset + (360 / petals) * i;
      const l = r * scale * random.range(0.92, 1.06);
      const w = r * scale * (daisy ? 0.18 : 2.6 / petals + 0.14);
      out +=
        `<g transform="rotate(${f(angle)} ${x} ${y})"><path d="M ${x} ${y} C ${f(x + w * 0.7)} ${f(y - l * 0.18)} ${f(x + w * 1.25)} ${f(y - l * 0.86)} ${f(x + w * 0.34)} ${f(y - l)} Q ${x} ${f(y - l * 0.9)} ${f(x - w * 0.34)} ${f(y - l)} C ${f(x - w * 1.25)} ${f(y - l * 0.86)} ${f(x - w * 0.7)} ${f(y - l * 0.18)} ${x} ${y} Z" fill="${color}" stroke="${heart}" stroke-width="1" stroke-opacity="0.45"/>` +
        `<path d="M ${x} ${f(y - l * 0.24)} L ${x} ${f(y - l * 0.7)}" stroke="${heart}" stroke-width="${f(Math.max(0.6, r * 0.022))}" opacity="0.3" stroke-linecap="round"/></g>`;
    }
    out += `<circle cx="${x}" cy="${y}" r="${f(r * scale * 0.5)}" fill="${heart}" opacity="0.14"/>`;
  }
  out += `<circle cx="${x}" cy="${y}" r="${f(r * (daisy ? 0.3 : 0.2))}" fill="${heart}"/>`;
  for (let i = 0; i < 14; i++) {
    const a = i * 2.39996;
    const d = r * (daisy ? 0.25 : 0.17) * Math.sqrt((i + 1) / 14);
    out += `<circle cx="${f(x + Math.cos(a) * d)}" cy="${f(y + Math.sin(a) * d)}" r="${f(Math.max(1, r * 0.035))}" fill="#ffe7a0"/>`;
  }
  return out;
}

/** A closed tulip bud seen from the side. */
function bud(x: number, y: number, r: number, outer: string, inner: string): string {
  return (
    `<path d="M ${x - r * 0.7} ${y - r * 0.8} C ${x - r * 1.05} ${y + r * 0.5} ${x - r * 0.4} ${y + r} ${x} ${y + r} C ${x + r * 0.4} ${y + r} ${x + r * 1.05} ${y + r * 0.5} ${x + r * 0.7} ${y - r * 0.8} L ${x + r * 0.28} ${y - r * 0.25} L ${x} ${y - r} L ${x - r * 0.28} ${y - r * 0.25} Z" fill="${outer}"/>` +
    `<path d="M ${x} ${y - r} C ${x + r * 0.5} ${y - r * 0.2} ${x + r * 0.45} ${y + r * 0.6} ${x} ${y + r} C ${x - r * 0.45} ${y + r * 0.6} ${x - r * 0.5} ${y - r * 0.2} ${x} ${y - r} Z" fill="${inner}" opacity="0.8"/>`
  );
}

function drawGarden(): string {
  const W = 720;
  const H = 900;
  const random = createRandom("poster-garden");
  const defs = [
    linear("sky", [[0, "#2f4f86"], [0.34, "#5f7fb3"], [0.56, "#c3b9d3"], [0.7, "#f7c9a8"], [1, "#ef9f7a"]]),
    radial("moon-glow", [[0, "#fff3d8", 0.75], [1, "#fff3d8", 0]]),
    linear("bank-far", [[0, "#7f8f9f"], [1, "#52707a"]]),
    linear("bank-mid", [[0, "#4f7166"], [1, "#2c4c44"]]),
    linear("bank-near", [[0, "#2b4d3c"], [1, "#10281f"]]),
    blur("cloud-soft", 10),
    blur("far", 2.4),
  ].join("");

  let body = `<rect width="${W}" height="${H}" fill="url(#sky)"/>`;
  body += `<circle cx="500" cy="212" r="190" fill="url(#moon-glow)"/><circle cx="500" cy="212" r="66" fill="#fff0cf"/>`;
  body += `<circle cx="478" cy="196" r="12" fill="#f1ddb4" opacity="0.7"/><circle cx="522" cy="232" r="19" fill="#f1ddb4" opacity="0.6"/>`;
  for (let i = 0; i < 70; i++) {
    body += `<circle cx="${f(random.range(0, W))}" cy="${f(random.range(0, 320))}" r="${f(random.range(0.8, 2.2))}" fill="#fff6e0" opacity="${f(random.range(0.35, 0.95))}"/>`;
  }
  body += cloud(random, 160, 330, 104, "#b9bdda", 0.75);
  body += cloud(random, 566, 420, 120, "#f1cdc3", 0.8);
  body += cloud(random, 240, 512, 90, "#ffd9bd", 0.8);
  body += hill(W, H, 596, 34, 1.1, "bank-far", "#e6c2b4");
  body += hill(W, H, 672, 30, 3.5, "bank-mid", "#b9c79a");

  const colors = [
    ["#f7a0b4", "#ffd0d8", "#9a3b56"],
    ["#fb8f5c", "#ffc18e", "#8c3a1c"],
    ["#f6d36a", "#fff0b0", "#9a6a14"],
    ["#b99ae6", "#ded0fa", "#54398c"],
    ["#f8f1e4", "#ffffff", "#c08a2c"],
  ] as const;

  let far = "";
  for (let i = 0; i < 64; i++) {
    const [outer, inner, heart] = random.pick(colors);
    const x = Math.round(random.range(0, W));
    const y = Math.round(random.range(652, 750));
    far += `<path d="M ${x} ${y} q 4 22 -2 44" stroke="#3f6455" stroke-width="2" fill="none"/>`;
    far += blossom(random, { x, y, r: Math.round(random.range(7, 14)), petals: 6, outer, inner, heart });
  }
  body += `<g filter="url(#far)" opacity="0.85">${far}</g>`;
  body += hill(W, H, 772, 26, 5.2, "bank-near", "#8fb06a");

  let blades = "";
  let tips = "";
  for (let i = 0; i < 340; i++) {
    const x = random.range(-10, W + 10);
    const y = random.range(790, H + 20);
    const lean = random.range(-16, 22);
    const tall = random.range(30, 96);
    const blade = `M ${f(x)} ${f(y)} q ${f(lean * 0.2)} ${f(-tall * 0.6)} ${f(lean)} ${f(-tall)} `;
    if (random.chance(0.3)) tips += blade;
    else blades += blade;
  }
  body += `<path d="${blades}" fill="none" stroke="#4d7a4a" stroke-width="3" stroke-linecap="round"/>`;
  body += `<path d="${tips}" fill="none" stroke="#a9c66e" stroke-width="1.8" stroke-linecap="round" opacity="0.85"/>`;

  const front: readonly (readonly [number, number, number, number, number])[] = [
    [92, 716, 66, 1, 8],
    [236, 810, 42, 0, 6],
    [340, 736, 58, 4, 15],
    [462, 820, 36, 2, 13],
    [578, 722, 76, 0, 8],
    [680, 826, 44, 3, 6],
    [150, 866, 34, 2, 14],
    [396, 872, 34, 1, 7],
    [612, 884, 30, 4, 13],
    [30, 826, 36, 3, 7],
    [290, 884, 26, 3, 12],
    [520, 886, 26, 1, 6],
  ];
  for (const [x, y, r, color, petals] of front) {
    const [outer, inner, heart] = colors[color];
    body += `<path d="M ${x} ${y} C ${x + 14} ${y + 60} ${x - 10} ${y + 110} ${x + 2} ${H + 10}" stroke="#3f6a42" stroke-width="5" fill="none"/>`;
    body += leaf(x + 3, y + r + 34, random.chance(0.5) ? -34 : 214, r * 1.5, r * 0.36, "bank-mid");
    body += `<circle cx="${x + 5}" cy="${y + 8}" r="${r * 0.86}" fill="#0e241c" opacity="0.35" filter="url(#far)"/>`;
    body += blossom(random, { x, y, r, petals, outer, inner, heart });
  }
  for (const [x, y, r, color] of [[182, 706, 25, 0], [432, 690, 22, 1], [500, 760, 19, 3], [292, 798, 20, 2], [666, 700, 18, 1]] as const) {
    const [outer, inner] = colors[color];
    body += `<path d="M ${x} ${y + r} q ${random.int(-14, 14)} 70 ${random.int(-6, 6)} ${H - y}" stroke="#3f6a42" stroke-width="4" fill="none"/>`;
    body += bud(x, y, r, outer, inner);
  }
  for (let i = 0; i < 38; i++) {
    const x = f(random.range(20, W - 20));
    const y = f(random.range(560, 860));
    const r = random.range(1.6, 3.4);
    body += `<circle cx="${x}" cy="${y}" r="${f(r * 3)}" fill="#ffe9a0" opacity="0.16"/><circle cx="${x}" cy="${y}" r="${f(r)}" fill="#fff4bd"/>`;
  }
  return svg(W, H, defs, body);
}

/* -------------------------------------------------------------------------------------- write */

const PLATES = [
  { id: "dahlia", width: 760, height: 900, draw: drawDahlia },
  { id: "morning", width: 720, height: 1040, draw: drawMorning },
  { id: "garden", width: 720, height: 900, draw: drawGarden },
] as const;

const work = fs.mkdtempSync(path.join(os.tmpdir(), "poster-art-"));
fs.mkdirSync(OUT_DIR, { recursive: true });
try {
  for (const plate of PLATES) {
    const svgPath = path.join(work, `${plate.id}.svg`);
    const pngPath = path.join(work, `${plate.id}.png`);
    const outPath = path.join(OUT_DIR, `${plate.id}.webp`);
    fs.writeFileSync(svgPath, plate.draw(), "utf8");
    execFileSync("rsvg-convert", ["-w", String(plate.width), "-h", String(plate.height), "-o", pngPath, svgPath]);
    let quality = 88;
    let size = 0;
    for (; quality >= 40; quality -= 6) {
      execFileSync("magick", ["-limit", "memory", "256MiB", pngPath, "-quality", String(quality), "-define", "webp:method=6", outPath]);
      size = fs.statSync(outPath).size;
      if (size <= MAX_BYTES) break;
    }
    if (size > MAX_BYTES) throw new Error(`${plate.id}.webp is ${size} bytes, over the ${MAX_BYTES} cap`);
    process.stdout.write(`${plate.id}.webp  ${plate.width}x${plate.height}  q=${quality}  ${(size / 1024).toFixed(1)} kB\n`);
  }
} finally {
  fs.rmSync(work, { recursive: true, force: true });
}
