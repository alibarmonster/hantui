"use client";

import { useEffect, useRef, useState } from "react";
import { createRandom } from "@/lib/random";
import { WaveformFootnoteCard } from "@/components/ui/waveform-footnote-card/waveform-footnote-card";

interface Palette {
  base: string;
  colors: string[];
  highlights: string[];
}

const WARM_PALETTE: Palette = {
  base: "#140b09",
  colors: ["#120908", "#23120e", "#4b180e", "#872914", "#b8441e", "#d46a3c", "#1d1a1a"],
  highlights: ["#ebb27d", "#f3cfa3", "#dd804e", "#c65028"],
};

const SLATE_PALETTE: Palette = {
  base: "#091116",
  colors: ["#080f14", "#0e232e", "#153d4b", "#1e5e68", "#357e82", "#689a95", "#192026"],
  highlights: ["#a8d5cf", "#cbe6df", "#57989b"],
};

/**
 * Deterministic painterly oil-impasto backdrop rendered once to a canvas (no animation loop,
 * no people, no external images). A matching CSS gradient sits underneath for SSR.
 */
function PainterlyBackdrop({ seed, palette }: { seed: string; palette: Palette }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = 960;
    const h = 720;
    canvas.width = w;
    canvas.height = h;
    const rand = createRandom(seed);

    // Base wash with deep feathered pools so color temperatures vary warmly around the card.
    ctx.fillStyle = palette.base;
    ctx.fillRect(0, 0, w, h);

    // Anchor compositional warmth at top, lower-left, and lower-right; deep shadows on sides.
    const anchors: [number, number, number, string, number][] = [
      [0.52, 0.04, 340, palette.highlights[0], 0.52],
      [0.08, 0.78, 360, palette.colors[4], 0.72],
      [0.88, 0.72, 340, palette.colors[5], 0.58],
      [0.12, 0.24, 300, palette.colors[1], 0.85],
      [0.92, 0.2, 280, palette.colors[6], 0.82],
    ];
    for (const [ax, ay, ar, col, alpha] of anchors) {
      const grad = ctx.createRadialGradient(ax * w, ay * h, ar * 0.05, ax * w, ay * h, ar);
      grad.addColorStop(0, col);
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.globalAlpha = alpha;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(ax * w, ay * h, ar, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < 26; i++) {
      const cx = rand.range(-0.08, 1.08) * w;
      const cy = rand.range(-0.08, 1.08) * h;
      const r = rand.range(120, 320);
      const grad = ctx.createRadialGradient(cx, cy, r * 0.04, cx, cy, r);
      const col = rand.chance(0.18) ? rand.pick(palette.highlights) : rand.pick(palette.colors);
      grad.addColorStop(0, col);
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.globalAlpha = rand.range(0.3, 0.65);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Multi-frequency swirling oil flow field.
    const f1 = rand.range(0.0032, 0.0052);
    const f2 = rand.range(0.0052, 0.0085);
    const f3 = rand.range(0.011, 0.016);
    const p1 = rand.range(0, Math.PI * 2);
    const p2 = rand.range(0, Math.PI * 2);
    const p3 = rand.range(0, Math.PI * 2);

    const flow = (x: number, y: number) =>
      Math.sin(x * f1 + p1) * Math.cos(y * f1 + p2) * 2.1 +
      Math.sin((x + y * 0.85) * f2 + p3) * 0.95 +
      Math.cos((x * 0.7 - y) * f3 - p1) * 0.42;

    /** Draws a flat hog-bristle brush stroke made of several fine parallel strands. */
    const drawBrush = (
      x0: number,
      y0: number,
      steps: number,
      stepLen: number,
      brushWidth: number,
      baseColor: string,
      alpha: number,
      bristles: number,
    ) => {
      const pts: [number, number][] = [[x0, y0]];
      let x = x0;
      let y = y0;
      for (let s = 0; s < steps; s++) {
        const a = flow(x, y);
        x += Math.cos(a) * stepLen;
        y += Math.sin(a) * stepLen;
        pts.push([x, y]);
      }

      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (let b = 0; b < bristles; b++) {
        const offset = ((b / Math.max(1, bristles - 1)) - 0.5) * brushWidth;
        const startIdx = rand.int(0, Math.min(2, Math.floor(pts.length / 4)));
        const endIdx = Math.max(startIdx + 2, pts.length - rand.int(0, Math.min(2, Math.floor(pts.length / 4))));
        ctx.beginPath();
        for (let k = startIdx; k < endIdx; k++) {
          const [px, py] = pts[k];
          const [nx, ny] = pts[Math.min(pts.length - 1, k + 1)];
          const dx = nx - px;
          const dy = ny - py;
          const len = Math.hypot(dx, dy) || 1;
          const ox = (-dy / len) * offset;
          const oy = (dx / len) * offset;
          if (k === startIdx) ctx.moveTo(px + ox, py + oy);
          else ctx.lineTo(px + ox, py + oy);
        }
        ctx.strokeStyle = baseColor;
        ctx.lineWidth = Math.max(1.2, (brushWidth / bristles) * rand.range(1.2, 2.2));
        ctx.globalAlpha = alpha * rand.range(0.55, 1.0);
        ctx.stroke();
      }
    };

    // Broad under-painting impasto gestures.
    for (let i = 0; i < 480; i++) {
      const col = rand.chance(0.14) ? rand.pick(palette.highlights) : rand.pick(palette.colors);
      drawBrush(
        rand.range(-40, w + 40),
        rand.range(-40, h + 40),
        rand.int(7, 15),
        rand.range(9, 17),
        rand.range(16, 38),
        col,
        rand.range(0.16, 0.34),
        4,
      );
    }

    // Mid-weight textured knife & bristle sweeps.
    for (let i = 0; i < 640; i++) {
      const isHi = rand.chance(0.24);
      const col = isHi ? rand.pick(palette.highlights) : rand.pick(palette.colors);
      drawBrush(
        rand.range(-30, w + 30),
        rand.range(-30, h + 30),
        rand.int(5, 12),
        rand.range(7, 13),
        rand.range(6, 18),
        col,
        isHi ? rand.range(0.18, 0.36) : rand.range(0.2, 0.42),
        3,
      );
    }

    // Fine luminous ridge highlights.
    for (let i = 0; i < 420; i++) {
      drawBrush(
        rand.range(0, w),
        rand.range(0, h),
        rand.int(4, 9),
        rand.range(5, 10),
        rand.range(2, 6),
        rand.chance(0.65) ? rand.pick(palette.highlights) : palette.colors[0],
        rand.range(0.2, 0.44),
        2,
      );
    }

    // Fine canvas weave speckles for tactile oil-on-linen finish.
    for (let i = 0; i < 2400; i++) {
      ctx.fillStyle = rand.chance(0.45) ? "rgba(255,235,215,0.06)" : "rgba(0,0,0,0.08)";
      ctx.fillRect(rand.range(0, w), rand.range(0, h), rand.range(1, 2.5), rand.range(1, 2.5));
    }

    // Subtle dark edge vignette to pull focus toward the white card.
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.24, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(8,4,3,0.42)");
    ctx.globalAlpha = 1;
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }, [palette, seed]);

  return (
    <div
      className="relative size-full"
      style={{
        backgroundColor: palette.base,
        backgroundImage: `radial-gradient(circle at 20% 20%, ${palette.colors[3]}, transparent 52%), radial-gradient(circle at 82% 76%, ${palette.colors[4]}, transparent 56%), radial-gradient(circle at 52% 8%, ${palette.highlights[0]}44, transparent 42%)`,
      }}
    >
      <canvas ref={canvasRef} className="size-full object-cover" />
    </div>
  );
}

export function Default() {
  return (
    <div className="flex w-full max-w-2xl flex-col items-center gap-3">
      <WaveformFootnoteCard
        headline="9, 14, 22."
        footnote="Minutes three teams needed to agree. Listen to the last one."
        duration={24}
        defaultRange={[11.6, 16.0]}
        seed="orbiq-agreement-9-14-22"
        background={<PainterlyBackdrop seed="orbiq-sienna-field" palette={WARM_PALETTE} />}
        className="overflow-hidden rounded-[24px]"
      />
      <p className="text-center font-mono text-[11px] tracking-[0.06em] text-muted-foreground uppercase">
        Orbiq · Trim handles, drag the block, or press Space to play
      </p>
    </div>
  );
}

export function Controlled() {
  const [range, setRange] = useState<[number, number]>([8.4, 14.2]);
  const span = (range[1] - range[0]).toFixed(1);

  return (
    <div className="flex w-full max-w-2xl flex-col items-center gap-4">
      <WaveformFootnoteCard
        headline="3, 7, 11."
        footnote="Second pauses before the product team changed the launch date."
        duration={22}
        range={range}
        onRangeChange={setRange}
        accent="#0f766e"
        seed="orbiq-slate-trim"
        background={<PainterlyBackdrop seed="orbiq-slate-field" palette={SLATE_PALETTE} />}
        className="overflow-hidden rounded-[24px]"
      />
      <div className="flex flex-wrap items-center justify-center gap-3 text-sm text-muted-foreground">
        <span className="font-mono text-xs tabular-nums">
          Range: {range[0].toFixed(1)}s – {range[1].toFixed(1)}s ({span}s)
        </span>
        <button
          type="button"
          onClick={() => setRange([8.4, 14.2])}
          className="h-9 cursor-pointer rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          Reset
        </button>
      </div>
    </div>
  );
}

export function BareCard() {
  return <WaveformFootnoteCard className="max-w-lg" />;
}
