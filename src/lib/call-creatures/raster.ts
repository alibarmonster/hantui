/**
 * Prints a creature pose into a dot-grid buffer: a depth-tested pass over the body rings and fin
 * grids, soft studio light, our stripe markings, an eye, and a mist of pinpoints around the edge.
 * Color 1 is the light stripe color, color 2 the deep one; the dot size carries the shading.
 */

import type { DotBuffer } from "@/lib/dot-grid/model";
import type {
  CreaturePose,
  CreatureRasterOptions,
  CreatureRasterStats,
  FinMarkStyle,
  SpineSection,
} from "@/lib/call-creatures/types";

const TAU = Math.PI * 2;
const RING_SEGMENTS = 20;

/** Dots at or above this size join their neighbors into a solid strip when painted. */
export const STRIP_SIZE = 0.84;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
/** A soft band of half-width `w` around 0. */
const band = (d: number, w: number) => 1 - smooth(w * 0.65, w * 1.35, Math.abs(d));

interface Scratch {
  depth: Float32Array;
  light: Float32Array;
  mark: Float32Array;
}

let shared: Scratch | null = null;

function getScratch(length: number): Scratch {
  if (!shared || shared.depth.length < length) {
    shared = { depth: new Float32Array(length), light: new Float32Array(length), mark: new Float32Array(length) };
  }
  shared.depth.fill(-1e9);
  return shared;
}

interface Vert {
  sx: number;
  sy: number;
  z: number;
  light: number;
  /** 0 deep color and dim, 1 light color and full. */
  mark: number;
}

/** How high above the creature the camera sits: flat shapes need to be seen from above. */
const ELEVATION = { fish: 0.14, ray: 0.9, moth: 1.08 } as const;

/** Light stripe strength on the body at `u` (nose to tail) and ring angle `theta`. */
function bodyMark(kind: CreaturePose["kind"], u: number, theta: number, pulse: number): number {
  const v = Math.sin(theta);
  if (kind === "fish") {
    const upper = band(v - (0.36 + 0.1 * Math.sin(u * 8 + 0.4) - 0.14 * u), 0.21);
    const lower = band(v - (-0.24 + 0.1 * Math.sin(u * 7 + 2.2)), 0.15) * (1 - smooth(0.72, 0.9, u));
    const ridge = smooth(0.86, 0.97, v);
    const head = (1 - smooth(0.17, 0.22, u)) * smooth(-0.05, 0.25, v);
    const cheek = band(u - 0.16, 0.045) * band(v + 0.15, 0.3);
    const stripes = Math.max(upper, lower, ridge * 0.85) * smooth(0.22, 0.28, u);
    let mark = Math.max(stripes, head * 0.92, cheek * 0.7);
    // Gill line and mouth stay dark so the head reads as a head.
    const gill = band(u - (0.225 - 0.045 * v * v), 0.016) * (1 - smooth(0.6, 0.85, Math.abs(v)));
    const mouth = band(v - (-0.12 - u * 2.2), 0.13) * (1 - smooth(0.075, 0.11, u));
    if (gill > 0.4 || mouth > 0.4) return -0.6;
    mark = mark * 0.92 + 0.14 * smooth(-0.6, -0.95, v);
    return mark + pulse;
  }
  if (kind === "ray") {
    const spine = band(Math.cos(theta), 0.2) * smooth(0, 0.5, v);
    const shoulders = band(Math.sin((u * 2.6 - Math.abs(Math.cos(theta)) * 0.8) * TAU), 0.5) * 0.7;
    return Math.max(spine, shoulders) + pulse;
  }
  // Moth: a pale furry thorax and ringed abdomen.
  const thorax = smooth(0.18, 0.24, u) * (1 - smooth(0.4, 0.46, u));
  const rings = smooth(-0.1, 0.4, Math.sin(u * 13 * Math.PI)) * smooth(0.46, 0.5, u);
  return Math.max(thorax, rings, 1 - smooth(0.06, 0.12, u)) + pulse;
}

/** Markings on a fin or wing: `rn` leading to trailing edge, `cn` root to tip. */
function finMark(style: FinMarkStyle, rn: number, cn: number, pulse: number): number {
  if (style === "tail") {
    const edge = 1 - smooth(0.24, 0.44, rn);
    const rays = band(Math.sin(rn * 3.5 * Math.PI), 0.35) * smooth(0.15, 0.5, cn);
    return Math.max(edge, rays * 0.8, smooth(0.82, 0.95, cn)) * 0.95 + pulse;
  }
  if (style === "fin") {
    const edge = 1 - smooth(0.22, 0.42, rn);
    const rays = band(Math.sin((rn * 3 + cn * 0.2) * Math.PI), 0.38) * smooth(0.2, 0.55, cn);
    return Math.max(edge, rays * 0.65) + pulse;
  }
  if (style === "wing") {
    const edge = 1 - smooth(0.07, 0.15, rn);
    const first = band(rn - (0.34 + 0.08 * cn), 0.085) * (1 - smooth(0.78, 0.92, cn));
    const second = band(rn - (0.64 + 0.05 * Math.sin(cn * 5)), 0.075) * smooth(0.08, 0.2, cn) * (1 - smooth(0.6, 0.75, cn));
    const tip = smooth(0.86, 0.96, cn);
    return Math.max(edge, first, second, tip) + pulse;
  }
  if (style === "fore") {
    const costa = 1 - smooth(0.06, 0.14, rn);
    const outer = band(cn - (0.74 + 0.06 * Math.sin(rn * 10)), 0.065);
    const inner = band(cn - (0.34 + 0.12 * rn), 0.05);
    const spot = 1 - smooth(0.7, 1, Math.hypot((cn - 0.53) / 0.07, (rn - 0.36) / 0.14));
    return Math.max(costa, outer, inner * 0.85, spot) + pulse;
  }
  if (style === "hind") {
    const d = Math.hypot((cn - 0.56) / 0.23, (rn - 0.55) / 0.27);
    if (d < 0.42) return -0.5;
    const ring = band(d - 0.72, 0.24);
    const margin = band(cn - 0.9, 0.07) * smooth(0.2, 0.4, rn);
    return Math.max(ring, margin) + pulse;
  }
  return 0.75 + pulse;
}

function triangle(scratch: Scratch, cols: number, rows: number, a: Vert, b: Vert, c: Vert) {
  const minX = Math.max(0, Math.floor(Math.min(a.sx, b.sx, c.sx)));
  const maxX = Math.min(cols - 1, Math.ceil(Math.max(a.sx, b.sx, c.sx)));
  const minY = Math.max(0, Math.floor(Math.min(a.sy, b.sy, c.sy)));
  const maxY = Math.min(rows - 1, Math.ceil(Math.max(a.sy, b.sy, c.sy)));
  if (minX > maxX || minY > maxY) return;
  const denom = (b.sy - c.sy) * (a.sx - c.sx) + (c.sx - b.sx) * (a.sy - c.sy);
  if (Math.abs(denom) < 1e-5) return;
  const inv = 1 / denom;
  for (let y = minY; y <= maxY; y++) {
    const py = y + 0.5;
    for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5;
      const w0 = ((b.sy - c.sy) * (px - c.sx) + (c.sx - b.sx) * (py - c.sy)) * inv;
      const w1 = ((c.sy - a.sy) * (px - c.sx) + (a.sx - c.sx) * (py - c.sy)) * inv;
      const w2 = 1 - w0 - w1;
      if (w0 < -0.02 || w1 < -0.02 || w2 < -0.02) continue;
      const z = w0 * a.z + w1 * b.z + w2 * c.z;
      const i = y * cols + x;
      if (z <= scratch.depth[i]) continue;
      scratch.depth[i] = z;
      scratch.light[i] = w0 * a.light + w1 * b.light + w2 * c.light;
      scratch.mark[i] = w0 * a.mark + w1 * b.mark + w2 * c.mark;
    }
  }
}

/** Draws `pose` into `out` with its center at (`cx`, `cy`) cells. */
export function rasterizeCreature(out: DotBuffer, pose: CreaturePose, options: CreatureRasterOptions): CreatureRasterStats {
  const { cols, rows } = out;
  const length = cols * rows;
  if (options.clear ?? true) {
    out.color.fill(0);
    out.size.fill(1);
  }
  const scale = Number.isFinite(options.scale) ? options.scale : 0;
  // A cell may be taller than it is wide: rows are then closer in creature units.
  const aspect = options.aspect ?? 1;
  const camera = options.cameraDistance ?? 5;
  const elevation = options.cameraElevation ?? ELEVATION[pose.kind];
  const cosE = Math.cos(elevation);
  const sinE = Math.sin(elevation);
  const opacity = clamp(options.opacity ?? 1, 0, 1);

  const project = (x: number, y: number, z: number) => {
    const vy = y * cosE - z * sinE;
    const vz = y * sinE + z * cosE;
    const persp = camera / Math.max(1, camera - vz);
    return { sx: options.cx + x * persp * scale, sy: options.cy - vy * persp * scale * aspect, z: vz };
  };
  /** Brightness of a surface with this world normal, lit from the upper left front. */
  const lit = (nx: number, ny: number, nz: number, twoSided: boolean) => {
    let vy = ny * cosE - nz * sinE;
    let vz = ny * sinE + nz * cosE;
    let vx = nx;
    if (twoSided && vz < 0) {
      vx = -vx;
      vy = -vy;
      vz = -vz;
    }
    const key = Math.max(0, -0.36 * vx + 0.6 * vy + 0.71 * vz);
    return clamp(0.22 + 0.62 * key + 0.34 * Math.max(0, vz) ** 2, 0, 1);
  };

  const tag = project(pose.tagAnchor.x, pose.tagAnchor.y, pose.tagAnchor.z);
  const empty: CreatureRasterStats = { drawn: 0, minX: 0, maxX: 0, minY: 0, maxY: 0, tagX: tag.sx, tagY: tag.sy };
  if (length === 0 || scale <= 0.1 || opacity <= 0.01) return empty;

  const scratch = getScratch(length);
  const pulsePhase = options.pulsePhase ?? 0;
  const pulseStrength = clamp(options.pulseStrength ?? 0, 0, 1);
  /** A bright wave running down the body while the agent listens. */
  const pulse = (u: number) => (pulseStrength > 0 ? pulseStrength * 0.5 * Math.max(0, Math.sin(TAU * (u * 1.7 - pulsePhase))) ** 3 : 0);

  // Body rings.
  const count = pose.sections.length;
  const rings: Vert[][] = pose.sections.map((s: SpineSection, i) => {
    const prev = pose.sections[Math.max(0, i - 1)];
    const next = pose.sections[Math.min(count - 1, i + 1)];
    const ds = Math.max(0.03, Math.hypot(next.x - prev.x, next.y - prev.y, next.z - prev.z));
    const slopeW = (next.halfWidth - prev.halfWidth) / ds;
    const slopeH = (next.halfHeight - prev.halfHeight) / ds;
    const ring: Vert[] = [];
    for (let j = 0; j < RING_SEGMENTS; j++) {
      const theta = (j / RING_SEGMENTS) * TAU;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);
      const lat = s.halfWidth * cos;
      const up = s.halfHeight * sin;
      let nl = cos / Math.max(0.02, s.halfWidth);
      let nu = sin / Math.max(0.02, s.halfHeight);
      const len = Math.hypot(nl, nu) || 1;
      nl /= len;
      nu /= len;
      const slope = -(slopeW * cos * cos + slopeH * sin * sin);
      let nx = s.rx * nl + s.ux * nu + s.tx * slope;
      let ny = s.ry * nl + s.uy * nu + s.ty * slope;
      let nz = s.rz * nl + s.uz * nu + s.tz * slope;
      const nlen = Math.hypot(nx, ny, nz) || 1;
      nx /= nlen;
      ny /= nlen;
      nz /= nlen;
      const p = project(s.x + s.rx * lat + s.ux * up, s.y + s.ry * lat + s.uy * up, s.z + s.rz * lat + s.uz * up);
      ring.push({ ...p, light: lit(nx, ny, nz, false), mark: bodyMark(pose.kind, s.u, theta, pulse(s.u)) });
    }
    return ring;
  });
  for (let i = 0; i < count - 1; i++) {
    for (let j = 0; j < RING_SEGMENTS; j++) {
      const k = (j + 1) % RING_SEGMENTS;
      triangle(scratch, cols, rows, rings[i][j], rings[i + 1][j], rings[i + 1][k]);
      triangle(scratch, cols, rows, rings[i][j], rings[i + 1][k], rings[i][k]);
    }
  }
  // Close the nose and the tail end.
  for (const end of [0, count - 1]) {
    const s = pose.sections[end];
    const sign = end === 0 ? -1 : 1;
    const p = project(s.x, s.y, s.z);
    const cap: Vert = { ...p, light: lit(s.tx * sign, s.ty * sign, s.tz * sign, false), mark: end === 0 ? 0.8 : 0.3 };
    for (let j = 0; j < RING_SEGMENTS; j++) triangle(scratch, cols, rows, cap, rings[end][j], rings[end][(j + 1) % RING_SEGMENTS]);
  }

  // Fins and wings.
  for (const fin of pose.fins) {
    const { rows: r, cols: c, points } = fin;
    const grid: Vert[] = [];
    for (let i = 0; i < r; i++) {
      for (let j = 0; j < c; j++) {
        const down = (Math.min(r - 1, i + 1) * c + j) * 3;
        const up = (Math.max(0, i - 1) * c + j) * 3;
        const right = (i * c + Math.min(c - 1, j + 1)) * 3;
        const left = (i * c + Math.max(0, j - 1)) * 3;
        const ax = points[down] - points[up];
        const ay = points[down + 1] - points[up + 1];
        const az = points[down + 2] - points[up + 2];
        const bx = points[right] - points[left];
        const by = points[right + 1] - points[left + 1];
        const bz = points[right + 2] - points[left + 2];
        let nx = ay * bz - az * by;
        let ny = az * bx - ax * bz;
        let nz = ax * by - ay * bx;
        const len = Math.hypot(nx, ny, nz);
        if (len > 1e-9) {
          nx /= len;
          ny /= len;
          nz /= len;
        } else {
          nz = 1;
        }
        const at = (i * c + j) * 3;
        const rn = i / (r - 1);
        const cn = j / (c - 1);
        const p = project(points[at], points[at + 1], points[at + 2]);
        grid.push({ ...p, light: (0.3 + 0.7 * lit(nx, ny, nz, true)) * fin.density, mark: finMark(fin.style, rn, cn, pulse(0.4 + cn * 0.6)) });
      }
    }
    for (let i = 0; i < r - 1; i++) {
      for (let j = 0; j < c - 1; j++) {
        const a = i * c + j;
        triangle(scratch, cols, rows, grid[a], grid[a + c], grid[a + c + 1]);
        triangle(scratch, cols, rows, grid[a], grid[a + c + 1], grid[a + 1]);
      }
    }
  }

  // Surface to dots.
  let drawn = 0;
  let minX = cols;
  let maxX = -1;
  let minY = rows;
  let maxY = -1;
  const note = (x: number, y: number) => {
    drawn++;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  };
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      if (scratch.depth[i] <= -1e8) continue;
      const light = scratch.light[i];
      const mark = scratch.mark[i];
      if (mark > 0.5) {
        out.color[i] = 1;
        out.size[i] = (0.62 + 0.55 * light) * opacity;
      } else {
        out.color[i] = 2;
        out.size[i] = (mark < 0 ? 0.28 : 0.4 + 0.46 * light + 0.22 * Math.max(0, mark)) * opacity;
      }
      note(x, y);
    }
  }

  // Eyes: a dark round socket, a bright ring and a glint.
  for (const eye of pose.eyes) {
    const vz = eye.ny * sinE + eye.nz * cosE;
    if (vz < 0.18) continue;
    const p = project(eye.x, eye.y, eye.z);
    const radius = Math.max(1.4, eye.radius * scale);
    const reach = Math.ceil(radius * 2);
    for (let y = Math.floor(p.sy - reach * aspect); y <= p.sy + reach * aspect; y++) {
      for (let x = Math.floor(p.sx - reach); x <= p.sx + reach; x++) {
        if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
        const i = y * cols + x;
        // Hidden when something nearer than the head covers this cell.
        if (!out.color[i] || scratch.depth[i] > p.z + 0.09) continue;
        const d = Math.hypot(x + 0.5 - p.sx, (y + 0.5 - p.sy) / aspect) / radius;
        if (d < 0.5) {
          out.color[i] = 1;
          out.size[i] = 0.74 * opacity;
        } else if (d < 1.12) {
          out.color[i] = 0;
        } else if (d < 1.75) {
          out.color[i] = 1;
          out.size[i] = 0.8 * opacity;
        }
      }
    }
  }

  // A mist of pinpoints fading out around the silhouette.
  if (drawn > 0 && opacity > 0.25) {
    const near = (x: number, y: number) => x >= 0 && y >= 0 && x < cols && y < rows && scratch.depth[y * cols + x] > -1e8;
    const x0 = Math.max(0, minX - 3);
    const x1 = Math.min(cols - 1, maxX + 3);
    const y0 = Math.max(0, minY - 3);
    const y1 = Math.min(rows - 1, maxY + 3);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * cols + x;
        if (scratch.depth[i] > -1e8) continue;
        let size = 0;
        if (near(x - 1, y) || near(x + 1, y) || near(x, y - 1) || near(x, y + 1)) size = 0.34;
        else if (near(x - 2, y) || near(x + 2, y) || near(x - 1, y - 1) || near(x + 1, y + 1) || near(x + 1, y - 1) || near(x - 1, y + 1)) size = 0.22;
        else if (near(x - 3, y) || near(x + 3, y) || near(x, y - 2) || near(x, y + 2)) size = 0.14;
        if (!size) continue;
        out.color[i] = 2;
        out.size[i] = size * opacity;
        note(x, y);
      }
    }
  }

  return { drawn, minX: drawn ? minX : 0, maxX: drawn ? maxX : 0, minY: drawn ? minY : 0, maxY: drawn ? maxY : 0, tagX: tag.sx, tagY: tag.sy };
}
