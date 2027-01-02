/**
 * Paints the beads of a strand chart onto a 2D context: guide arcs, the knot at the root, each
 * strand with a larger bead per period, and the travel of the small beads.
 */

import { arcAt, pointAt, ROOT_GAP, type Strand, type StrandLayout } from "@/lib/outlier-strands/geometry";
import { createRandom } from "@/lib/random";

/** The part of a 2D context this needs. */
export type StrandContext = Pick<
  CanvasRenderingContext2D,
  "save" | "restore" | "beginPath" | "moveTo" | "lineTo" | "arc" | "ellipse" | "rect" | "clip" | "fill" | "stroke" | "setLineDash" | "fillStyle" | "strokeStyle" | "lineWidth" | "globalAlpha"
>;

export interface StrandPaint {
  strand: string;
  alert: string;
}

export interface StrandFrame {
  /** Seconds the chart has been on screen, for the travelling beads. */
  time: number;
  /** False holds the beads where they are. */
  travel: boolean;
  /** Number of periods. */
  steps: number;
  /** Grown share of each strand, by position in `layout.strands`. */
  grown: ArrayLike<number>;
  /** Opacity of each strand. */
  fade: ArrayLike<number>;
  /** Bead size of each strand, 1 at rest. */
  weight: ArrayLike<number>;
  /** The moment of the time marker, 0 to 1. */
  marker: number;
  /** True draws the marker across the plot. */
  showMarker: boolean;
  /** From this moment on the drifting strand is calm again. */
  recoverFrom?: number;
  /** Strand drawn over all others, or -1. */
  front: number;
}

const TAU = Math.PI * 2;
const SPACING = 6.5;
const MOST_BEADS = 60;
/** Seconds a bead takes to travel one period. */
const PERIOD_SECONDS = 6;

const bead = (ctx: StrandContext, x: number, y: number, r: number) => {
  ctx.moveTo(x + r, y);
  ctx.arc(x, y, r, 0, TAU);
};

function guide(ctx: StrandContext, layout: StrandLayout, t: number) {
  ctx.beginPath();
  if (layout.mode === "rows") {
    const x = layout.left + t * layout.rx;
    ctx.moveTo(x, 4);
    ctx.lineTo(x, layout.root.y);
  } else {
    const r = ROOT_GAP + (1 - ROOT_GAP) * t;
    ctx.ellipse(layout.root.x, layout.root.y, layout.rx * r, layout.ry * r, 0, Math.PI * 0.98, Math.PI * 2.02);
  }
  ctx.stroke();
}

function paintStrand(ctx: StrandContext, layout: StrandLayout, strand: Strand, s: number, frame: StrandFrame, colors: StrandPaint) {
  const grown = strand.length * frame.grown[s];
  if (grown <= 0) return;
  const weight = frame.weight[s];
  const narrow = layout.width < 520;
  // The drifting strand is drawn a size up.
  const small = (narrow ? 1.5 : 2) * weight * (strand.alert ? 1.2 : 1);
  const big = (narrow ? 3 : 4.2) * (0.4 + 0.6 * weight) * (strand.alert ? 1.18 : 1);
  const spacing = Math.max(SPACING, strand.length / MOST_BEADS);
  const periods = Math.max(1, frame.steps - 1);
  const speed = strand.length / (strand.times[strand.times.length - 1] || 1) / periods / PERIOD_SECONDS;
  // The drifting strand does not flow: it catches and jumps.
  const clock = strand.alert && frame.recoverFrom === undefined ? Math.floor(frame.time / 0.7) * 0.7 : frame.time;
  const phase = frame.travel ? (clock * speed) % spacing : 0;
  const turn = strand.alert && frame.recoverFrom !== undefined ? arcAt(strand, frame.recoverFrom) : Infinity;

  ctx.globalAlpha = frame.fade[s];
  for (const calm of [false, true]) {
    if (calm && turn === Infinity) break;
    ctx.fillStyle = strand.alert && !calm ? colors.alert : colors.strand;
    ctx.beginPath();
    for (let arc = phase; arc <= grown; arc += spacing) {
      if (arc > turn !== calm) continue;
      const at = pointAt(strand, arc);
      bead(ctx, at.x, at.y, small);
    }
    for (let k = 1; k <= periods; k++) {
      const t = k / periods;
      if (t > strand.times[strand.times.length - 1] + 0.001) break;
      const arc = arcAt(strand, t);
      if (arc > grown + 0.5 || arc > turn !== calm) continue;
      const at = pointAt(strand, arc);
      bead(ctx, at.x, at.y, big);
    }
    ctx.fill();
  }
  // Where the drifting strand has got to.
  if (strand.alert && frame.grown[s] >= 1) {
    const end = pointAt(strand, strand.length);
    ctx.beginPath();
    bead(ctx, end.x, end.y, big);
    ctx.fillStyle = turn === Infinity ? colors.alert : colors.strand;
    ctx.fill();
  }
}

/** The knot of loose beads the fan grows out of, with a few short roots under it. */
function paintRoot(ctx: StrandContext, layout: StrandLayout, colors: StrandPaint, time: number) {
  const random = createRandom("outlier-strand-root");
  const { x, y } = layout.root;
  const spread = Math.min(1, layout.width / 640);
  const shown = Math.min(1, time * 2);
  ctx.globalAlpha = shown;
  ctx.fillStyle = colors.strand;
  ctx.beginPath();
  for (let i = 0; i < 46; i++) {
    const a = random.range(0, TAU);
    const r = Math.sqrt(random.next()) * 24 * spread;
    bead(ctx, x + Math.cos(a) * r * 1.25, y + Math.sin(a) * r * 0.85, random.range(1.4, 3.6) * (0.6 + 0.4 * spread));
  }
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (0.12 + (0.76 * i) / 8) + random.range(-0.1, 0.1);
    const length = random.range(36, 105) * spread;
    const curl = random.range(-0.5, 0.5);
    for (let d = 14; d < length; d += 6.5) {
      const turn = a + (curl * d) / 100;
      bead(ctx, x + Math.cos(turn) * d * 1.5, y + Math.sin(turn) * d * 0.5, 1.5);
    }
  }
  ctx.fill();
}

export function drawStrands(ctx: StrandContext, layout: StrandLayout, frame: StrandFrame, colors: StrandPaint) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(layout.mode === "fan" ? layout.left : layout.left - 6, 0, layout.width - layout.left + 6, layout.height);
  ctx.clip();

  const periods = Math.max(1, frame.steps - 1);
  ctx.strokeStyle = colors.strand;
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.14;
  ctx.setLineDash([2, 5]);
  for (let k = 1; k <= periods; k++) guide(ctx, layout, k / periods);
  if (frame.showMarker) {
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    guide(ctx, layout, frame.marker);
  }
  ctx.setLineDash([]);

  if (layout.mode === "fan" && layout.strands.length) paintRoot(ctx, layout, colors, frame.time);

  const alert = layout.strands.findIndex((strand) => strand.alert);
  layout.strands.forEach((strand, s) => {
    if (s !== alert && s !== frame.front) paintStrand(ctx, layout, strand, s, frame, colors);
  });
  if (alert >= 0 && alert !== frame.front) paintStrand(ctx, layout, layout.strands[alert], alert, frame, colors);
  if (layout.strands[frame.front]) paintStrand(ctx, layout, layout.strands[frame.front], frame.front, frame, colors);
  ctx.restore();
}
