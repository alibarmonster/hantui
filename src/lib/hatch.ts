/**
 * Turns simple 3D scenes into ink engravings: SVG strokes that follow each surface, grouped by
 * depth (`far`, `mid`, `near`) plus the blue `accent`.
 *
 * Tone comes from the number of lines, not from heavy ink. Every surface carries evenly spaced
 * lines, each with its own threshold; a line shows only where the surface is darker than that
 * threshold. Darker areas add a second, crossing family and then a diagonal one.
 *
 * No DOM, React or Node APIs. All randomness is seeded through `@/lib/random`.
 */

import { createRandom, type Random } from "@/lib/random";

/** A 2D point `[x, y]` in viewBox units. */
export type Vec2 = readonly [x: number, y: number];
/** A 3D point or vector `[x, y, z]`, Y up, the camera looking toward negative Z. */
export type Vec3 = readonly [x: number, y: number, z: number];
/** Depth and accent layers of every engraving. */
export type EngravingGroupName = "far" | "mid" | "near" | "accent";
/**
 * What a stroke is, so a component can draw outlines before hatching. `shade` is the extra layer
 * that turns a surface deep dark: it draws in with the hatching and nearly vanishes on a dark page.
 */
export type EngravingRole = "outline" | "detail" | "hatch" | "shade" | "accent";

/** One merged SVG `<path>`. */
export interface EngravingPath {
  /** SVG path data. */
  readonly d: string;
  /** Stroke role, for a staged reveal. */
  readonly role: EngravingRole;
  /** Stroke width in viewBox px. */
  readonly width: number;
  /** Stroke opacity. */
  readonly opacity: number;
  /** Number of drawing segments in `d`. */
  readonly segments: number;
}

/** A finished engraving, ready for inline SVG. */
export interface EngravingScene {
  /** Kebab-case scene name. */
  readonly id: string;
  /** `[x, y, width, height]`. */
  readonly viewBox: readonly [number, number, number, number];
  /** Accent color on light backgrounds. */
  readonly accentColor: string;
  /** Accent color on dark backgrounds. */
  readonly accentColorDark: string;
  /** Paths by layer. */
  readonly groups: Readonly<Record<EngravingGroupName, readonly EngravingPath[]>>;
  /** Totals for budget checks. */
  readonly stats: {
    readonly segments: number;
    readonly paths: number;
    readonly byGroup: Readonly<Record<EngravingGroupName, number>>;
  };
}

/**
 * Opacity multiplier per role for light ink on a dark page. Hatching stays dim so shaded surfaces
 * remain dark, while outlines and details carry the drawing; without it the art reads as a negative.
 */
export const DARK_ROLE_OPACITY: Readonly<Record<EngravingRole, number>> = {
  outline: 0.9,
  detail: 0.62,
  hatch: 0.36,
  shade: 0.1,
  accent: 1,
};

/** Styling for `renderEngravingSvg`. */
export interface RenderSvgOptions {
  /** Ink color. */
  readonly ink?: string;
  /** Accent color; defaults to the scene's. */
  readonly accent?: string;
  /** Background fill; transparent when omitted. */
  readonly background?: string;
  /** SVG width attribute. */
  readonly width?: number;
  /** SVG height attribute. */
  readonly height?: number;
  /** Opacity multiplier per role, e.g. `DARK_ROLE_OPACITY`. */
  readonly roleOpacity?: Readonly<Record<EngravingRole, number>>;
}

/* ---------------------------------------------------------------------------- vector math */

export const add3 = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub3 = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale3 = (v: Vec3, s: number): Vec3 => [v[0] * s, v[1] * s, v[2] * s];
export const dot3 = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross3 = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export function norm3(v: Vec3): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]);
  return l > 1e-9 ? [v[0] / l, v[1] / l, v[2] / l] : [0, 1, 0];
}
export const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/** Van der Corput sequence: spreads line thresholds so tone stays even as lines drop out. */
function spread(i: number): number {
  let n = i + 1;
  let f = 0.5;
  let r = 0;
  while (n > 0) {
    r += f * (n & 1);
    n >>= 1;
    f *= 0.5;
  }
  return r;
}

/* ---------------------------------------------------------------------------- options */

/** A parametric surface, `u` and `v` in `[0, 1]`. */
export type Patch = (u: number, v: number) => Vec3;

/** How a surface is lit, hatched and outlined. */
export interface SurfaceOptions {
  /** Depth layer. */
  readonly group: EngravingGroupName;
  /** A point behind the surface, used to turn normals outward. */
  readonly inside: Vec3;
  /** Mesh resolution along `u`. */
  readonly nu?: number;
  /** Mesh resolution along `v`. */
  readonly nv?: number;
  /** Direction of the first line family. */
  readonly along?: "u" | "v";
  /** Added darkness, negative to keep paper. */
  readonly bias?: number | ((u: number, v: number) => number);
  /** Gap between first-family lines in px. */
  readonly spacing?: number;
  /** `false` keeps the surface as an occluder with outlines only; shade it with `plane`. */
  readonly hatch?: boolean;
  /** Draw the silhouette where the surface turns away. */
  readonly silhouette?: boolean;
  /** Draw these mesh borders: `u0`, `u1`, `v0`, `v1`. */
  readonly edges?: readonly ("u0" | "u1" | "v0" | "v1")[];
}

/** A single stroke through 3D points. */
export interface LineOptions {
  /** Depth layer. */
  readonly group: EngravingGroupName;
  /** Stroke role. */
  readonly role?: EngravingRole;
  /** Width in px. */
  readonly width?: number;
  /** Opacity. */
  readonly opacity?: number;
  /** Ignore the edge fade. */
  readonly keep?: boolean;
}

/** Parallel strokes laid inside a flat polygon, spaced and angled in screen px. */
export interface PlaneOptions {
  /** Depth layer. */
  readonly group: EngravingGroupName;
  /** Stroke direction on screen in degrees, `0` to the right, `90` down. */
  readonly angle: number;
  /** Gap between strokes in px; may vary across the polygon. */
  readonly spacing: number | ((x: number, y: number) => number);
  /** Share of each stroke that is drawn, `1` edge to edge. */
  readonly length?: number;
  /** Which end short strokes hang from: `0` the upper end, `1` the lower. */
  readonly anchor?: 0 | 1;
  /** Stroke role. */
  readonly role?: EngravingRole;
  /** Width in px. */
  readonly width?: number;
  /** Opacity. */
  readonly opacity?: number;
  /** Screen points to leave bare. */
  readonly skip?: (x: number, y: number) => boolean;
}

/** A water plane at `y = 0` with reflections. */
export interface WaterOptions {
  /** Depth layer. */
  readonly group: EngravingGroupName;
  /** Screen y of the first water row. */
  readonly top: number;
  /** Screen y of the last water row. */
  readonly bottom: number;
}

/** Engine setup. */
export interface EngravingEngineOptions {
  /** Scene name. */
  readonly id: string;
  /** ViewBox width. */
  readonly width: number;
  /** ViewBox height. */
  readonly height: number;
  /** Camera position. */
  readonly eye: Vec3;
  /** Focal length in px. */
  readonly focal: number;
  /** Screen x of the camera axis. */
  readonly centerX: number;
  /** Screen y of the horizon. */
  readonly horizonY: number;
  /** Direction toward the sun. */
  readonly sun: Vec3;
  /** Seed for hand jitter. */
  readonly seed: string;
  /** Visibility of the drawing at a screen point, `0` (paper) to `1`. */
  readonly fade?: (x: number, y: number) => number;
}

interface Triangle {
  readonly p: readonly [Vec3, Vec3, Vec3];
  readonly tone: number;
}

interface Stroke {
  readonly group: EngravingGroupName;
  readonly role: EngravingRole;
  readonly points: readonly Vec2[];
  readonly width: number;
  readonly opacity: number;
  /** Round the corners even where they are sharp (leaf strokes). */
  readonly soft?: boolean;
}

const BUFFER_SCALE = 1.5;
const SHADOW_SIZE = 900;

const LAYER_INK: Record<EngravingGroupName, { width: number; opacity: number; spacing: number }> = {
  far: { width: 0.5, opacity: 0.44, spacing: 3.6 },
  mid: { width: 0.5, opacity: 0.66, spacing: 3.2 },
  near: { width: 0.5, opacity: 0.8, spacing: 3 },
  accent: { width: 1.1, opacity: 0.95, spacing: 3 },
};

/* ---------------------------------------------------------------------------- rasterizer */

type Corner = readonly [x: number, y: number, value: number];

/** Calls `plot` for every pixel of a triangle with the interpolated corner value. */
function raster(
  width: number,
  height: number,
  [x0, y0, a]: Corner,
  [x1, y1, b]: Corner,
  [x2, y2, c]: Corner,
  plot: (index: number, value: number) => void,
): void {
  const area = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
  if (Math.abs(area) < 1e-6) return;
  const maxX = Math.min(width - 1, Math.ceil(Math.max(x0, x1, x2)));
  const maxY = Math.min(height - 1, Math.ceil(Math.max(y0, y1, y2)));
  for (let py = Math.max(0, Math.floor(Math.min(y0, y1, y2))); py <= maxY; py++) {
    const cy = py + 0.5;
    for (let px = Math.max(0, Math.floor(Math.min(x0, x1, x2))); px <= maxX; px++) {
      const cx = px + 0.5;
      const w0 = ((x1 - cx) * (y2 - cy) - (y1 - cy) * (x2 - cx)) / area;
      const w1 = ((x2 - cx) * (y0 - cy) - (y2 - cy) * (x0 - cx)) / area;
      const w2 = 1 - w0 - w1;
      if (w0 >= -1e-3 && w1 >= -1e-3 && w2 >= -1e-3) plot(py * width + px, w0 * a + w1 * b + w2 * c);
    }
  }
}

/** Ramer-Douglas-Peucker. */
function simplify(points: readonly Vec2[], eps: number): Vec2[] {
  if (points.length <= 2) return [...points];
  const [ax, ay] = points[0];
  const [bx, by] = points[points.length - 1];
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let worst = 0;
  let split = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i];
    const t = l2 > 0 ? clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1) : 0;
    const d = Math.hypot(px - ax - t * dx, py - ay - t * dy);
    if (d > worst) {
      worst = d;
      split = i;
    }
  }
  if (worst <= eps) return [points[0], points[points.length - 1]];
  return [...simplify(points.slice(0, split + 1), eps).slice(0, -1), ...simplify(points.slice(split), eps)];
}

/** Whether a polyline bends gently everywhere, so it can be drawn as a curve. */
function isSmooth(points: readonly Vec2[]): boolean {
  for (let i = 1; i < points.length - 1; i++) {
    const ax = points[i][0] - points[i - 1][0];
    const ay = points[i][1] - points[i - 1][1];
    const bx = points[i + 1][0] - points[i][0];
    const by = points[i + 1][1] - points[i][1];
    if (ax * bx + ay * by < 0.85 * Math.hypot(ax, ay) * Math.hypot(bx, by)) return false;
  }
  return points.length > 2;
}

/* ---------------------------------------------------------------------------- engine */

/**
 * Register surfaces, lines, cables, foliage and water, then call `build()`. Geometry first fills
 * the shadow map and the depth buffer; strokes are generated afterwards against both.
 */
export class EngravingEngine {
  private readonly opts: EngravingEngineOptions;
  private readonly sun: Vec3;
  private readonly rnd: Random;
  private readonly triangles: Triangle[] = [];
  private readonly jobs: (() => void)[] = [];
  private readonly lateJobs: (() => void)[] = [];
  private readonly strokes: Stroke[] = [];
  private readonly zWidth: number;
  private readonly zHeight: number;
  /** `1 / depth` per pixel, `0` for empty sky. */
  private readonly zBuffer: Float32Array;
  private shadow: (p: Vec3) => number = () => 0;

  constructor(opts: EngravingEngineOptions) {
    this.opts = opts;
    this.sun = norm3(opts.sun);
    this.rnd = createRandom(opts.seed);
    this.zWidth = Math.round(opts.width * BUFFER_SCALE);
    this.zHeight = Math.round(opts.height * BUFFER_SCALE);
    this.zBuffer = new Float32Array(this.zWidth * this.zHeight);
  }

  /** Projects a world point to `[x, y, depth]`, or `null` behind the camera. */
  project(p: Vec3): readonly [number, number, number] | null {
    const { eye, focal, centerX, horizonY } = this.opts;
    const depth = eye[2] - p[2];
    if (depth < 0.5) return null;
    return [centerX + ((p[0] - eye[0]) * focal) / depth, horizonY - ((p[1] - eye[1]) * focal) / depth, depth];
  }

  /** The world point that lands on screen `(x, y)` at a given depth. */
  unproject(x: number, y: number, depth: number): Vec3 {
    const { eye, focal, centerX, horizonY } = this.opts;
    return [eye[0] + ((x - centerX) * depth) / focal, eye[1] + ((horizonY - y) * depth) / focal, eye[2] - depth];
  }

  private fadeAt(x: number, y: number): number {
    return this.opts.fade ? clamp(this.opts.fade(x, y), 0, 1) : 1;
  }

  /** Darkness of a lit point, `0` paper to `1` solid. */
  private tone(p: Vec3, n: Vec3, bias: number): number {
    const facing = Math.max(0, dot3(n, this.sun));
    const lit = facing * (1 - 0.75 * this.shadow(p));
    return clamp(0.86 - lit * 1.02 - n[1] * 0.1 + bias, 0, 1);
  }

  private visible(x: number, y: number, depth: number): boolean {
    const bx = Math.floor(x * BUFFER_SCALE);
    const by = Math.floor(y * BUFFER_SCALE);
    if (bx < 1 || by < 1 || bx >= this.zWidth - 1 || by >= this.zHeight - 1) return false;
    const inv = 1 / Math.max(0.5, depth * 0.992 - 0.06);
    // Edges sit on the border of their own triangles, so a free neighbor counts.
    for (const k of [0, -1, 1, -this.zWidth, this.zWidth]) {
      if (inv >= this.zBuffer[by * this.zWidth + bx + k]) return true;
    }
    return false;
  }

  private push(group: EngravingGroupName, role: EngravingRole, points: readonly Vec2[], width: number, opacity: number): void {
    let length = 0;
    for (let i = 1; i < points.length; i++) {
      length += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    }
    if (length < (role === "hatch" || role === "shade" ? 2.4 : 1.6)) return;
    const points2 = simplify(points, role === "accent" ? 0.3 : 0.55);
    this.strokes.push({ group, role, points: points2, width, opacity });
  }

  /**
   * Walks a polyline in screen steps and emits the runs that pass `keep`. `keep` receives the
   * world point, its screen position and the parameter along the whole polyline.
   */
  private walk(
    points: readonly Vec3[],
    keep: (p: Vec3, x: number, y: number, depth: number, t: number) => boolean,
    emit: (run: Vec2[]) => void,
    step = 2.6,
  ): void {
    let run: Vec2[] = [];
    const flush = () => {
      if (run.length > 1) emit(run);
      run = [];
    };
    for (let s = 0; s < points.length - 1; s++) {
      const a = this.project(points[s]);
      const b = this.project(points[s + 1]);
      if (!a || !b) {
        flush();
        continue;
      }
      const steps = clamp(Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step), 1, 500);
      for (let i = s === 0 ? 0 : 1; i <= steps; i++) {
        const p = lerp3(points[s], points[s + 1], i / steps);
        const q = this.project(p);
        if (q && keep(p, q[0], q[1], q[2], (s + i / steps) / (points.length - 1))) run.push([q[0], q[1]]);
        else flush();
      }
    }
    flush();
  }

  /** A stroke through 3D points, hidden where geometry is in front. */
  line(points: readonly Vec3[], opts: LineOptions): void {
    this.lateJobs.push(() => {
      const ink = LAYER_INK[opts.group];
      const role = opts.role ?? "detail";
      const cut = this.rnd.range(0.08, 0.6);
      const width = opts.width ?? ink.width;
      const opacity = opts.opacity ?? ink.opacity;
      this.walk(
        points,
        (_, x, y, depth) =>
          x > -4 && x < this.opts.width + 4 && this.visible(x, y, depth) && (opts.keep || this.fadeAt(x, y) >= cut),
        (run) => this.push(opts.group, role, run, width, opacity),
        role === "accent" ? 2 : 2.6,
      );
    });
  }

  /** Occluding geometry without any strokes of its own. */
  private triangle(a: Vec3, b: Vec3, c: Vec3, tone: number): void {
    this.triangles.push({ p: [a, b, c], tone });
  }

  /**
   * Shades a flat 3D polygon with parallel strokes. The strokes are laid out on screen, so their
   * spacing and angle stay exact, then mapped back onto the plane for hiding.
   */
  plane(points: readonly Vec3[], opts: PlaneOptions): void {
    this.lateJobs.push(() => {
      const eye = this.opts.eye;
      const normal = cross3(sub3(points[1], points[0]), sub3(points[points.length - 1], points[0]));
      const screen: Vec2[] = [];
      for (const p of points) {
        const q = this.project(p);
        if (!q) return;
        screen.push([q[0], q[1]]);
      }
      // Maps a screen point back onto the polygon's plane.
      const lift = (x: number, y: number): Vec3 => {
        const ray = sub3(this.unproject(x, y, 1), eye);
        const slope = dot3(normal, ray);
        const depth = Math.abs(slope) > 1e-9 ? dot3(normal, sub3(points[0], eye)) / slope : 1;
        return add3(eye, scale3(ray, depth));
      };
      const ink = LAYER_INK[opts.group];
      const role = opts.role ?? "hatch";
      const a = (opts.angle * Math.PI) / 180;
      const dir: Vec2 = [Math.cos(a), Math.sin(a)];
      const across: Vec2 = [-dir[1], dir[0]];
      const offsets = screen.map(([x, y]) => x * across[0] + y * across[1]);
      const last = Math.max(...offsets);
      const spacingAt = opts.spacing;
      let c = Math.min(...offsets) + this.rnd.range(0.4, 1.4);
      while (c < last) {
        const hits: number[] = [];
        for (let i = 0; i < screen.length; i++) {
          const j = (i + 1) % screen.length;
          if (offsets[i] > c === offsets[j] > c) continue;
          const t = (c - offsets[i]) / (offsets[j] - offsets[i]);
          const x = screen[i][0] + (screen[j][0] - screen[i][0]) * t;
          const y = screen[i][1] + (screen[j][1] - screen[i][1]) * t;
          hits.push(x * dir[0] + y * dir[1]);
        }
        hits.sort((m, n) => m - n);
        const at = (s: number): Vec2 => [across[0] * c + dir[0] * s, across[1] * c + dir[1] * s];
        let gap = typeof spacingAt === "number" ? spacingAt : 4;
        for (let h = 0; h + 1 < hits.length; h += 2) {
          let from = hits[h] + 0.5;
          let to = hits[h + 1] - 0.5;
          if (typeof spacingAt === "function") gap = spacingAt(...at((from + to) / 2));
          const share = clamp((opts.length ?? 1) * this.rnd.range(0.82, 1.12), 0, 1);
          if (share < 1) {
            const cut = (to - from) * (1 - share);
            if ((opts.anchor ?? 0) === 0 === dir[1] >= 0) to -= cut;
            else from += cut;
          }
          if (to - from < 2) continue;
          const steps = Math.ceil((to - from) / 1.5);
          const fadeCut = this.rnd.range(0.08, 0.6);
          let run: Vec2[] = [];
          const flush = () => {
            if (run.length > 1) this.push(opts.group, role, [run[0], run[run.length - 1]], opts.width ?? ink.width, opts.opacity ?? ink.opacity);
            run = [];
          };
          for (let k = 0; k <= steps; k++) {
            const [x, y] = at(from + ((to - from) * k) / steps);
            if (!opts.skip?.(x, y) && this.fadeAt(x, y) >= fadeCut && this.visible(x, y, this.project(lift(x, y))?.[2] ?? 1)) {
              run.push([x, y]);
            } else flush();
          }
          flush();
        }
        c += Math.max(0.9, gap) * this.rnd.range(0.88, 1.12);
      }
    });
  }

  /** A lit, hatched, outlined parametric surface. */
  surface(patch: Patch, opts: SurfaceOptions): void {
    const nu = opts.nu ?? 1;
    const nv = opts.nv ?? 1;
    const bias = opts.bias ?? 0;
    const biasAt = typeof bias === "number" ? () => bias : bias;

    const normal = (u: number, v: number): Vec3 => {
      const e = 0.004;
      const du = sub3(patch(Math.min(1, u + e), v), patch(Math.max(0, u - e), v));
      const dv = sub3(patch(u, Math.min(1, v + e)), patch(u, Math.max(0, v - e)));
      const n = norm3(cross3(du, dv));
      return dot3(n, sub3(patch(u, v), opts.inside)) < 0 ? scale3(n, -1) : n;
    };
    const facing = (u: number, v: number): number => dot3(normal(u, v), norm3(sub3(this.opts.eye, patch(u, v))));

    const grid: Vec3[][] = [];
    for (let j = 0; j <= nv; j++) {
      grid.push(Array.from({ length: nu + 1 }, (_, i) => patch(i / nu, j / nv)));
    }
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const u = (i + 0.5) / nu;
        const v = (j + 0.5) / nv;
        const n = normal(u, v);
        const tone = clamp(0.86 - Math.max(0, dot3(n, this.sun)) * 1.02 + biasAt(u, v), 0, 1);
        this.triangle(grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], tone);
        this.triangle(grid[j][i], grid[j + 1][i + 1], grid[j + 1][i], tone);
      }
    }

    const ink = LAYER_INK[opts.group];

    for (const edge of opts.edges ?? []) {
      const n = edge[0] === "u" ? nv : nu;
      const at = edge[1] === "0" ? 0 : 1;
      const points = Array.from({ length: n * 2 + 1 }, (_, k) =>
        edge[0] === "u" ? patch(at, k / (n * 2)) : patch(k / (n * 2), at),
      );
      this.line(points, { group: opts.group, role: "outline", width: ink.width * 1.6, opacity: ink.opacity });
    }

    if (opts.silhouette) {
      // Where the surface turns away from the eye, trace the crossing cell by cell.
      const su = Math.max(8, nu * 2);
      const sv = Math.max(8, nv * 2);
      const value = Array.from({ length: sv + 1 }, (_, j) =>
        Array.from({ length: su + 1 }, (_, i) => facing(i / su, j / sv)),
      );
      for (let j = 0; j < sv; j++) {
        for (let i = 0; i < su; i++) {
          const corners: readonly [number, number][] = [
            [i, j],
            [i + 1, j],
            [i + 1, j + 1],
            [i, j + 1],
          ];
          const hits: Vec3[] = [];
          for (let k = 0; k < 4; k++) {
            const [ai, aj] = corners[k];
            const [bi, bj] = corners[(k + 1) % 4];
            const a = value[aj][ai];
            const b = value[bj][bi];
            if (a > 0 === b > 0) continue;
            const t = a / (a - b);
            hits.push(patch((ai + (bi - ai) * t) / su, (aj + (bj - aj) * t) / sv));
          }
          if (hits.length === 2) {
            this.line(hits, { group: opts.group, role: "outline", width: ink.width * 1.55, opacity: ink.opacity });
          }
        }
      }
    }

    if (opts.hatch === false) return;
    this.jobs.push(() => {
      const first = opts.along ?? "u";
      const second = first === "u" ? "v" : "u";
      const spacing = opts.spacing ?? ink.spacing;
      // Screen size of the surface across each line family.
      const extent = (run: "u" | "v"): number => {
        let best = 0;
        for (const fixed of [0.06, 0.5, 0.94]) {
          let sum = 0;
          let prev: readonly [number, number, number] | null = null;
          for (let k = 0; k <= 8; k++) {
            const q = this.project(run === "u" ? patch(fixed, k / 8) : patch(k / 8, fixed));
            if (q && prev) sum += Math.hypot(q[0] - prev[0], q[1] - prev[1]);
            prev = q;
          }
          best = Math.max(best, sum);
        }
        return best;
      };

      const family = (
        at: (i: number, t: number) => readonly [number, number],
        count: number,
        samples: number,
        floor: number,
        range: number,
        offset: number,
      ) => {
        for (let i = 0; i < count; i++) {
          const threshold = floor + spread(i + offset) * range;
          const points = Array.from({ length: samples + 1 }, (_, k) => {
            const [u, v] = at((i + 0.5 + this.rnd.range(-0.12, 0.12)) / count, k / samples);
            return patch(u, v);
          });
          const jitter: Vec2 = [this.rnd.range(-0.3, 0.3), this.rnd.range(-0.3, 0.3)];
          const width = ink.width * (this.rnd.chance(0.3) ? 1.22 : 1);
          this.walk(
            points,
            (p, x, y, depth, t) => {
              const [u, v] = at((i + 0.5) / count, t);
              if (u < 0 || u > 1 || v < 0 || v > 1) return false;
              if (x < -4 || x > this.opts.width + 4 || !this.visible(x, y, depth)) return false;
              if (facing(u, v) < 0.02) return false;
              return this.tone(p, normal(u, v), biasAt(u, v)) * Math.pow(this.fadeAt(x, y), 0.8) > threshold;
            },
            (run) => {
              this.push(
                opts.group,
                "hatch",
                run.map(([x, y]) => [x + jitter[0], y + jitter[1]] as Vec2),
                width,
                ink.opacity,
              );
            },
            3,
          );
        }
      };

      const curved = nu > 1 || nv > 1;
      const samples = curved ? 24 : 1;
      const across1 = extent(first);
      const across2 = extent(second);
      const count1 = Math.floor(across1 / spacing);
      const uv = (run: "u" | "v", c: number, t: number): readonly [number, number] => (run === "u" ? [t, c] : [c, t]);
      family((c, t) => uv(first, c, t), count1, samples, 0.1, 0.62, 0);
      // Crossing lines cut the first family at a slant, never as a square grid.
      const slant = clamp((0.75 * across1) / Math.max(1, across2), 0.15, 2.5);
      const count2 = Math.floor((across2 * (1 + slant) * 0.8) / (spacing * 1.15));
      family((c, t) => uv(second, c * (1 + slant) - slant * t, t), count2, Math.max(20, samples), 0.56, 0.32, 3);
      family((c, t) => uv(second, c * (1 + slant) - slant * (1 - t), t), count2, Math.max(20, samples), 0.86, 0.14, 5);
    });
  }

  /**
   * A tree crown in pen strokes. `conifer` stacks drooping boughs around a spire; `broadleaf` piles
   * scalloped leaf clumps. Both stay open on the lit upper left and close up toward the lower right.
   */
  foliage(
    center: Vec3,
    radii: Vec3,
    opts: { readonly group: EngravingGroupName; readonly kind: "broadleaf" | "conifer"; readonly seed: string },
  ): void {
    const [rx, ry, rz] = radii;
    const conifer = opts.kind === "conifer";
    // A slim core hides what stands behind the crown.
    const core = (u: number, v: number): Vec3 => {
      const a = u * Math.PI * 2;
      const r = conifer ? (1 - v) * 0.6 : Math.sin(Math.PI * (0.06 + v * 0.88)) * 0.72;
      const y = conifer ? v * 2 - 1 : -Math.cos(Math.PI * (0.06 + v * 0.88)) * 0.78;
      return add3(center, [Math.cos(a) * rx * r, y * ry, Math.sin(a) * rz * r]);
    };
    const nu = 10;
    const nv = 5;
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const a = core(i / nu, j / nv);
        const b = core((i + 1) / nu, j / nv);
        const c = core((i + 1) / nu, (j + 1) / nv);
        const d = core(i / nu, (j + 1) / nv);
        this.triangle(a, b, c, 0.6);
        this.triangle(a, c, d, 0.6);
      }
    }

    this.jobs.push(() => {
      const q = this.project(center);
      if (!q) return;
      const pxr = (rx * this.opts.focal) / q[2];
      const pyr = (ry * this.opts.focal) / q[2];
      const ink = LAYER_INK[opts.group];
      const rnd = createRandom(opts.seed);
      const stroke = (role: EngravingRole, points: readonly Vec2[], width: number) => {
        const [x, y] = points[points.length >> 1];
        if (this.fadeAt(x, y) < rnd.range(0.05, 0.7) || !this.visible(x, y, q[2] - rz)) return;
        this.strokes.push({ group: opts.group, role, points, width, opacity: ink.opacity, soft: true });
      };

      if (conifer) {
        const tiers = Math.max(5, Math.round((pyr * 2) / 7.5));
        for (let t = 0; t < tiers; t++) {
          const h = (t + 0.6) / tiers;
          const y = q[1] - pyr + h * pyr * 2;
          for (const side of [-1, 1] as const) {
            const boughs = side > 0 ? 3 : 2;
            for (let k = 0; k < boughs; k++) {
              const reach = pxr * h * rnd.range(0.75, 1.15);
              const drop = k * rnd.range(2, 3.2) + rnd.range(-1, 1);
              const x0 = q[0] + side * k * 1.2;
              stroke(
                k === 0 ? "outline" : "hatch",
                [
                  [x0, y + drop - 3],
                  [x0 + side * reach * 0.55, y + drop + reach * 0.1],
                  [x0 + side * reach, y + drop + reach * 0.42],
                ],
                ink.width * (side > 0 ? 1.25 : 1),
              );
            }
            // Needle ticks under the shaded boughs.
            const ticks = side > 0 ? Math.round((pxr * h) / 4.5) : Math.round((pxr * h) / 11);
            for (let k = 0; k < ticks; k++) {
              const f = (k + rnd.range(0.2, 0.8)) / ticks;
              const x = q[0] + side * pxr * h * f * 0.85;
              const top = y + pxr * h * f * f * 0.4 + rnd.range(1, 4);
              stroke("hatch", [[x, top], [x - side * 1.6, top + rnd.range(3.5, 6)]], ink.width);
            }
          }
        }
        stroke("outline", [[q[0], q[1] - pyr - 3], [q[0], q[1] - pyr * 0.55]], ink.width * 1.3);
        return;
      }

      const clumps = Math.max(5, Math.min(13, Math.round((pxr * pyr) / 260)));
      for (let c = 0; c < clumps; c++) {
        const a = c * 2.4;
        const d = Math.sqrt((c + 0.4) / clumps);
        const cx = q[0] + Math.cos(a) * d * pxr * 0.68;
        const cy = q[1] + Math.sin(a) * d * pyr * 0.68;
        const r = Math.min(pxr, pyr) * rnd.range(0.32, 0.46);
        // Scalloped crown of the clump.
        const lobes = Math.max(4, Math.round(r / 3.2));
        for (let k = 0; k < lobes; k++) {
          const a0 = Math.PI * (0.85 + (k / lobes) * 1.35);
          const a1 = Math.PI * (0.85 + ((k + 0.95) / lobes) * 1.35);
          const am = (a0 + a1) / 2;
          stroke(
            "outline",
            [
              [cx + Math.cos(a0) * r, cy + Math.sin(a0) * r],
              [cx + Math.cos(am) * r * 1.3, cy + Math.sin(am) * r * 1.3],
              [cx + Math.cos(a1) * r, cy + Math.sin(a1) * r],
            ],
            ink.width,
          );
        }
        // Slanted shading in the lower right of the clump.
        const lower = (cy - q[1]) / pyr + (cx - q[0]) / pxr;
        const gap = lower > 0 ? 2.8 : 4;
        for (let o = -r * 0.1; o < r * 0.95; o += gap) {
          const half = Math.sqrt(Math.max(0, r * r - o * o)) * rnd.range(0.6, 0.95);
          const mx = cx + o * 0.64;
          const my = cy + o * 0.77;
          stroke(
            "hatch",
            [
              [mx - half * 0.77, my + half * 0.64],
              [mx + 1.5, my + 1.5],
              [mx + half * 0.77, my - half * 0.64],
            ],
            ink.width * (o > r * 0.4 ? 1.25 : 1),
          );
        }
      }
    });
  }

  /**
   * Water on the plane `y = 0`: horizontal strokes that gather where the mirrored scene is dark,
   * with short ripples of open paper between them.
   */
  water(opts: WaterOptions): void {
    this.lateJobs.push(() => {
      const { width, height, eye, focal, horizonY } = this.opts;
      // Tone of the mirrored scene, nearest first.
      const tones = new Float32Array(width * height);
      const depths = new Float32Array(width * height);
      for (const t of this.triangles) {
        const q = t.p.map((p) => this.project([p[0], -p[1], p[2]]));
        if (!q[0] || !q[1] || !q[2]) continue;
        const [a, b, c] = [q[0], q[1], q[2]].map(([x, y, depth]) => [x, y, 1 / depth] as const);
        raster(width, height, a, b, c, (index, inv) => {
          if (inv <= depths[index]) return;
          depths[index] = inv;
          // High things reflect more faintly than what stands in the water.
          tones[index] = Math.max(0.42, t.tone) * (1 - Math.min(0.75, t.p[0][1] / 9));
        });
      }

      const ink = LAYER_INK[opts.group];
      let row = 0;
      for (let y = opts.top; y < opts.bottom; y += 2.5 + (row / 40) * 1.2, row++) {
        const near = (y - opts.top) / (opts.bottom - opts.top);
        const waterDepth = (eye[1] * focal) / Math.max(1, y - horizonY);
        let run: Vec2[] = [];
        let limit = this.rnd.range(0.08, 0.52);
        const flush = () => {
          if (run.length > 1) {
            const first = run[0];
            const last = run[run.length - 1];
            this.push(opts.group, "hatch", [first, last], ink.width * (near < 0.3 ? 1.2 : 1), ink.opacity * (1 - near * 0.42));
          }
          run = [];
          limit = this.rnd.range(0.08, 0.52);
        };
        for (let x = 2; x < width; x += 3) {
          const wave = Math.sin(y * 0.9 + x * 0.045) * (1 + near * 5) + Math.sin(y * 2.3 + x * 0.013) * 2;
          const sx = Math.round(clamp(x + wave, 0, width - 1));
          // Ripples stretch reflections downward, more the nearer they are.
          let tone = 0;
          for (let k = -2; k <= 2; k++) {
            const sy = clamp(Math.round(y + k * (2 + near * 9)), 0, height - 1);
            tone += tones[sy * width + sx] / 5;
          }
          const strength = tone * (1.45 - near * 0.6) * this.fadeAt(x, y);
          const open = this.visible(x, y, waterDepth * 0.985);
          if (open && strength > limit) run.push([x, y]);
          else flush();
          if (run.length > 8 + near * 16 && this.rnd.chance(0.1)) flush();
        }
        flush();
        // A few gleams on open water keep the surface flat where nothing reflects.
        const gleams = this.rnd.int(0, 2);
        for (let g = 0; g < gleams; g++) {
          const x = this.rnd.range(0, width);
          const half = this.rnd.range(6, 16 + near * 34);
          if (this.fadeAt(x, y) > this.rnd.range(0.3, 0.9) && this.visible(x - half, y, waterDepth * 0.985) && this.visible(x + half, y, waterDepth * 0.985)) {
            this.push(opts.group, "hatch", [[x - half, y], [x + half, y]], 0.5, 0.34);
          }
        }
      }
    });
  }

  private rasterizeDepth(): void {
    for (const t of this.triangles) {
      const q = t.p.map((p) => this.project(p));
      if (!q[0] || !q[1] || !q[2]) continue;
      const [a, b, c] = [q[0], q[1], q[2]].map(([x, y, depth]) => [x * BUFFER_SCALE, y * BUFFER_SCALE, 1 / depth] as const);
      raster(this.zWidth, this.zHeight, a, b, c, (index, inv) => {
        if (inv > this.zBuffer[index]) this.zBuffer[index] = inv;
      });
    }
  }

  private buildShadowMap(): void {
    const dir = this.sun;
    const right = norm3(cross3([0, 1, 0], dir));
    const up = norm3(cross3(dir, right));
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (const t of this.triangles) {
      for (const p of t.p) {
        const u = dot3(p, right);
        const v = dot3(p, up);
        minU = Math.min(minU, u);
        maxU = Math.max(maxU, u);
        minV = Math.min(minV, v);
        maxV = Math.max(maxV, v);
      }
    }
    const scaleU = (SHADOW_SIZE - 1) / Math.max(1e-3, maxU - minU);
    const scaleV = (SHADOW_SIZE - 1) / Math.max(1e-3, maxV - minV);
    const map = new Float32Array(SHADOW_SIZE * SHADOW_SIZE).fill(-1e9);
    const toMap = (p: Vec3): Corner => [(dot3(p, right) - minU) * scaleU, (dot3(p, up) - minV) * scaleV, dot3(p, dir)];
    for (const t of this.triangles) {
      raster(SHADOW_SIZE, SHADOW_SIZE, toMap(t.p[0]), toMap(t.p[1]), toMap(t.p[2]), (index, d) => {
        if (d > map[index]) map[index] = d;
      });
    }
    this.shadow = (p) => {
      const [u, v, d] = toMap(p);
      const x = Math.floor(u);
      const y = Math.floor(v);
      if (x < 1 || y < 1 || x >= SHADOW_SIZE - 2 || y >= SHADOW_SIZE - 2) return 0;
      let hit = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) if (map[(y + dy) * SHADOW_SIZE + x + dx] > d + 0.3) hit += 1;
      }
      return hit / 9;
    };
  }

  /** Bakes shadows and depth, generates every stroke and merges them into paths. */
  build(): EngravingScene {
    this.buildShadowMap();
    this.rasterizeDepth();
    for (const job of this.jobs) job();
    for (const job of this.lateJobs) job();

    const order: Record<EngravingRole, number> = { outline: 0, detail: 1, hatch: 2, shade: 3, accent: 4 };
    const buckets = new Map<string, Stroke[]>();
    for (const s of this.strokes) {
      const width = Math.round(clamp(s.width, 0.4, 1.4) * 10) / 10;
      const opacity = Math.round(clamp(s.opacity, 0.2, 1) * 8) / 8;
      const key = `${s.group}|${s.role}|${width}|${opacity}`;
      const list = buckets.get(key);
      if (list) list.push(s);
      else buckets.set(key, [s]);
    }

    const groups: Record<EngravingGroupName, EngravingPath[]> = { far: [], mid: [], near: [], accent: [] };
    const byGroup: Record<EngravingGroupName, number> = { far: 0, mid: 0, near: 0, accent: 0 };
    let segments = 0;
    let paths = 0;
    const sorted = [...buckets.entries()].sort((a, b) => order[a[1][0].role] - order[b[1][0].role]);
    for (const [key, list] of sorted) {
      const [, , width, opacity] = key.split("|");
      const { group, role } = list[0];
      // Relative commands in whole tenths: compact, and rounding never drifts.
      let d = "";
      let count = 0;
      let penX = 0;
      let penY = 0;
      for (const stroke of list) {
        const pts = stroke.points.map(([x, y]) => [Math.round(x * 10), Math.round(y * 10)] as const);
        // Later strokes move relative to the pen, which roughly halves the path data.
        d += d ? `m${(pts[0][0] - penX) / 10} ${(pts[0][1] - penY) / 10}` : `M${pts[0][0] / 10} ${pts[0][1] / 10}`;
        [penX, penY] = pts[0];
        for (let i = 1; i < pts.length; i++) {
          const curve = i < pts.length - 1 && (stroke.soft || isSmooth(stroke.points));
          if (curve) {
            // Quadratic through the midpoints keeps curved lines smooth with few points.
            const last = i === pts.length - 2;
            const endX = last ? pts[i + 1][0] : Math.round((pts[i][0] + pts[i + 1][0]) / 2);
            const endY = last ? pts[i + 1][1] : Math.round((pts[i][1] + pts[i + 1][1]) / 2);
            d += `q${(pts[i][0] - penX) / 10} ${(pts[i][1] - penY) / 10} ${(endX - penX) / 10} ${(endY - penY) / 10}`;
            penX = endX;
            penY = endY;
            count += 1;
            if (last) break;
          } else {
            d += `l${(pts[i][0] - penX) / 10} ${(pts[i][1] - penY) / 10}`;
            [penX, penY] = pts[i];
            count += 1;
          }
        }
      }
      d = d.replace(/ -/g, "-").replace(/([ lmq-])0\./g, "$1.");
      groups[group].push({ d, role, width: Number(width), opacity: Number(opacity), segments: count });
      byGroup[group] += count;
      segments += count;
      paths += 1;
    }

    return {
      id: this.opts.id,
      viewBox: [0, 0, this.opts.width, this.opts.height],
      accentColor: "#2a56d6",
      accentColorDark: "#7ea6ff",
      groups,
      stats: { segments, paths, byGroup },
    };
  }
}

/* ---------------------------------------------------------------------------- SVG */

/** Serializes a scene to a standalone SVG string with one `<g data-layer>` per group. */
export function renderEngravingSvg(scene: EngravingScene, opts: RenderSvgOptions = {}): string {
  const [vx, vy, vw, vh] = scene.viewBox;
  const size = `${opts.width ? ` width="${opts.width}"` : ""}${opts.height ? ` height="${opts.height}"` : ""}`;
  const background = opts.background ? `<rect x="${vx}" y="${vy}" width="${vw}" height="${vh}" fill="${opts.background}"/>` : "";
  const body = (["far", "mid", "near", "accent"] as const)
    .map((layer) => {
      const color = layer === "accent" ? (opts.accent ?? scene.accentColor) : (opts.ink ?? "#181a1f");
      const paths = scene.groups[layer]
        .map((p) => {
          const opacity = Math.round(p.opacity * (opts.roleOpacity?.[p.role] ?? 1) * 1000) / 1000;
          return `<path data-role="${p.role}" d="${p.d}" stroke-width="${p.width}" stroke-opacity="${opacity}"/>`;
        })
        .join("");
      return `<g data-layer="${layer}" fill="none" stroke="${color}" stroke-linecap="round" stroke-linejoin="round">${paths}</g>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vx} ${vy} ${vw} ${vh}"${size}>${background}${body}</svg>`;
}
