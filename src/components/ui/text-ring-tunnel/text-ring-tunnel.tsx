"use client";

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { observeTheme } from "@/lib/color";
import { runCanvasLoop, type CanvasLoop, type CanvasLoopFrame } from "@/lib/glyph/canvas-loop";
import {
  HOLD_TIME,
  MAX_RINGS,
  RING_FONT,
  RING_RADIUS,
  brushStrokes,
  cyclePhase,
  layoutRings,
  outerRadius,
  pillPose,
  ringPoint,
  ringPose,
  ringSpin,
} from "@/lib/text-ring/tunnel";

export interface TextRingPhrase {
  /** The words written along a ring. */
  text: string;
  /** Draws this phrase highlighted in this CSS color (darkened on the light theme). */
  color?: string;
  /** Phrases with the same group are one claim: hovering one lights and joins all of them. Defaults to the text. */
  group?: string;
}

export interface TextRingDrop {
  /** Words on the falling pill. */
  text: string;
  /** Pill color, light enough for dark text. */
  color: string;
}

export interface TextRingTunnelProps {
  /** Phrases that fill the rings, cycled through to cover every ring (160 at most on screen). */
  phrases?: readonly TextRingPhrase[];
  /** Pills that fall into the middle and are swallowed. An empty list keeps the rings on screen all the time. */
  drops?: readonly TextRingDrop[];
  /** Number of text rings, 1 to 8. Narrow screens show at most 5. @default 8 */
  rings?: number;
  /** Clock multiplier for turning, flight and the falling pills. @default 1 */
  speed?: number;
  /** Rings slowly move inward and new ones arrive from outside. @default true */
  flight?: boolean;
  /** Real text shown under the tunnel. */
  caption?: ReactNode;
  /** Group (or groups) drawn highlighted at rest. */
  highlight?: string | readonly string[];
  /** Seed for phrase order, brush marks and pill tilts. @default 1 */
  seed?: number;
  /** Freezes the motion on the current frame. @default false */
  paused?: boolean;
  /** Classes for the root. */
  className?: string;
}

const DEFAULT_PHRASES: readonly TextRingPhrase[] = [
  { text: "Open from 9", group: "hours" },
  { text: "See FAQ" },
  { text: "Updated 2021" },
  { text: "Open from 10", group: "hours" },
  { text: "Page not found" },
  { text: "Ask in store" },
  { text: "Closed Mondays", group: "hours" },
  { text: "Out of date" },
  { text: "Coming soon" },
  { text: "Open daily", group: "hours" },
  { text: "Call to confirm" },
  { text: "Holiday hours vary" },
];

const DEFAULT_DROPS: readonly TextRingDrop[] = [
  { text: "Open from 9", color: "#f2d45c" },
  { text: "Open from 10", color: "#8ed8c4" },
  { text: "Closed Mondays", color: "#a9c2f7" },
  { text: "Open daily", color: "#f4ac95" },
  { text: "See FAQ", color: "#d6c3f4" },
];

const DOT_COLORS = ["#d9a514", "#2fa58c", "#5b7fe0", "#d9694a"];
const DEFAULT_LIT = "#f2d45c";
const COMPACT_BELOW = 520;
/** Where the vanishing point sits, as a share of the stage height. */
const CENTER_Y = 0.42;
const SHIFT = 24;

const RADIUS_CSS = "min(max(62cqw, 62cqh), min(74cqw, 74cqh))";

interface Live {
  clock: number;
  pace: number;
  px: number;
  py: number;
  targetX: number;
  targetY: number;
  active: string | null;
  started: boolean;
}

/**
 * A tunnel made of words. Pills fall into the middle, spin away and come back as rings of small
 * text that turn against each other, so the same claim shows up with a different answer on every
 * ring. Hovering slows the rings to a stop and joins every answer to the phrase under the pointer.
 */
export function TextRingTunnel({
  phrases = DEFAULT_PHRASES,
  drops = DEFAULT_DROPS,
  rings = 8,
  speed = 1,
  flight = true,
  caption,
  highlight,
  seed = 1,
  paused = false,
  className,
}: TextRingTunnelProps) {
  const pathId = `${useId()}-ring`;
  const [compact, setCompact] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const linkRef = useRef<SVGPathElement>(null);
  const ringRefs = useRef<(SVGGElement | null)[]>([]);
  const pillRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const liveRef = useRef<Live>({ clock: 0, pace: 1, px: 0, py: 0, targetX: 0, targetY: 0, active: null, started: false });

  const count = Math.max(1, Math.min(compact ? 5 : MAX_RINGS, Math.round(rings)));
  const layout = useMemo(() => layoutRings(phrases.map((p) => p.text), count, seed), [phrases, count, seed]);
  const lit = useMemo(() => new Set(typeof highlight === "string" ? [highlight] : (highlight ?? [])), [highlight]);
  const spoken = useMemo(() => Array.from(new Set(phrases.map((p) => p.text))), [phrases]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(() => setCompact(stage.clientWidth < COMPACT_BELOW));
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const svg = svgRef.current;
    const link = linkRef.current;
    if (!stage || !canvas || !svg || !link) return;
    const ctx = canvas.getContext("2d");
    const live = liveRef.current;
    // A tunnel that starts paused shows its rings, not the empty first second.
    if (!live.started && paused) live.clock = HOLD_TIME;
    live.started = true;
    let loop: CanvasLoop | null = null;
    let dirty = true;
    const items = Array.from(svg.querySelectorAll<SVGTextElement>("[data-item]"));
    const groupOf = (ring: number, index: number) => {
      const phrase = phrases[layout[ring]?.items[index]?.phrase ?? -1];
      return phrase ? (phrase.group ?? phrase.text) : null;
    };

    const paintBrush = ({ width, height, dpr }: CanvasLoopFrame) => {
      if (!ctx) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(dpr, 0, 0, dpr, (width / 2) * dpr, height * CENTER_Y * dpr);
      ctx.strokeStyle = getComputedStyle(canvas).color;
      ctx.lineCap = "round";
      for (const mark of brushStrokes(outerRadius(width, height), seed)) {
        ctx.globalAlpha = mark.alpha;
        ctx.lineWidth = mark.width;
        ctx.beginPath();
        ctx.moveTo(mark.x1, mark.y1);
        ctx.lineTo(mark.x2, mark.y2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };

    const render = (frame: CanvasLoopFrame) => {
      const { dt, still, height } = frame;
      if (dirty) {
        paintBrush(frame);
        dirty = false;
      }
      const shown = still ? HOLD_TIME : live.clock;
      const reading = live.active !== null && cyclePhase(shown, drops.length > 0).textAlpha(0) > 0.9;
      live.pace += ((reading ? 0 : 1) - live.pace) * Math.min(1, dt * 5);
      if (reading && live.pace < 0.01) live.pace = 0;
      if (!paused) live.clock += dt * speed * live.pace;
      live.px += (live.targetX - live.px) * Math.min(1, dt * 6);
      live.py += (live.targetY - live.py) * Math.min(1, dt * 6);

      const time = still ? HOLD_TIME : live.clock;
      const phase = cyclePhase(time, drops.length > 0);
      const flown = flight && !still ? time * 0.1 : 0;
      const shiftX = still ? 0 : live.px;
      const shiftY = still ? 0 : live.py;
      const unit = (RING_RADIUS * 2) / Math.max(1, svg.clientWidth);
      canvas.style.transform = `translate(${(shiftX / 2).toFixed(1)}px, ${(shiftY / 2).toFixed(1)}px)`;

      const points: ({ x: number; y: number; group: string | null } | null)[][] = [];
      for (let ring = 0; ring < layout.length; ring++) {
        const node = ringRefs.current[ring];
        if (!node) continue;
        const pose = ringPose(ring, layout.length, flown);
        const alpha = pose.opacity * phase.textAlpha(pose.depth);
        const turn = ring * 37 + (still ? 0 : pose.direction * time * ringSpin(ring));
        const near = 1 - Math.min(1, pose.scale);
        const x = shiftX * near * unit;
        const y = shiftY * near * unit;
        node.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${pose.scale.toFixed(4)}) rotate(${turn.toFixed(2)})`);
        node.style.opacity = alpha.toFixed(3);
        node.style.visibility = alpha < 0.02 ? "hidden" : "visible";
        if (live.active === null) continue;
        points[ring] = layout[ring].items.map((item, index) => {
          if (alpha < 0.15) return null;
          const at = ringPoint(item.angle + turn, pose.scale);
          return { x: at.x + x, y: at.y + y, group: groupOf(ring, index) };
        });
      }

      // One line from the phrase under the pointer to the nearest matching phrase on each other ring.
      let joins = "";
      if (live.active !== null) {
        const [ring, index] = live.active.split(":").map(Number);
        const from = points[ring]?.[index];
        if (from) {
          points.forEach((list, other) => {
            if (other === ring) return;
            let best: { x: number; y: number } | null = null;
            let reach = Infinity;
            for (const to of list) {
              if (!to || to.group !== from.group) continue;
              const distance = Math.hypot(to.x - from.x, to.y - from.y);
              if (distance < reach) {
                reach = distance;
                best = to;
              }
            }
            if (best) joins += `M${from.x.toFixed(1)} ${from.y.toFixed(1)}L${best.x.toFixed(1)} ${best.y.toFixed(1)}`;
          });
        }
      }
      link.setAttribute("d", joins);

      for (let i = 0; i < drops.length; i++) {
        const pill = pillRefs.current[i];
        if (!pill) continue;
        const pose = pillPose(i, drops.length, still ? HOLD_TIME : phase.at, height * CENTER_Y + 40, seed);
        pill.style.opacity = String(pose.opacity);
        pill.style.transform = `translate(-50%, -50%) translate(${(pose.x + shiftX).toFixed(1)}px, ${(pose.y + shiftY).toFixed(1)}px) rotate(${pose.rotate}deg) scale(${pose.scale})`;
      }
    };

    const settled = () => Math.abs(live.targetX - live.px) < 0.1 && Math.abs(live.targetY - live.py) < 0.1;
    loop = runCanvasLoop({
      host: stage,
      canvas,
      resize: () => {
        dirty = true;
      },
      render,
      isPaused: () => settled() && (paused || (live.active !== null && live.pace === 0)),
    });
    const unobserve = observeTheme(() => {
      dirty = true;
      loop?.redraw();
    });

    const select = (target: EventTarget | null) => {
      const item = target instanceof Element ? target.closest<SVGElement>("[data-item]") : null;
      const key = item?.dataset.item ?? null;
      if (key === live.active) return;
      live.active = key;
      let group: string | null = null;
      if (key !== null) {
        const [ring, index] = key.split(":").map(Number);
        group = groupOf(ring, index);
      }
      stage.toggleAttribute("data-linking", group !== null);
      for (const node of items) {
        const [ring, index] = (node.dataset.item ?? "").split(":").map(Number);
        node.toggleAttribute("data-lit", group !== null && groupOf(ring, index) === group);
      }
      loop?.wake();
      loop?.redraw();
    };
    const point = (event: PointerEvent) => {
      if (event.pointerType === "mouse") {
        const box = stage.getBoundingClientRect();
        live.targetX = Math.max(-1, Math.min(1, ((event.clientX - box.left) / box.width) * 2 - 1)) * SHIFT;
        live.targetY = Math.max(-1, Math.min(1, ((event.clientY - box.top) / box.height) * 2 - 1)) * SHIFT;
      }
      select(event.target);
      loop?.wake();
    };
    // A touch keeps its phrase lit after the finger lifts; a tap elsewhere clears it.
    const leave = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      live.targetX = 0;
      live.targetY = 0;
      select(null);
      loop?.wake();
    };
    stage.addEventListener("pointermove", point, { passive: true });
    stage.addEventListener("pointerdown", point, { passive: true });
    stage.addEventListener("pointerleave", leave);

    return () => {
      stage.removeEventListener("pointermove", point);
      stage.removeEventListener("pointerdown", point);
      stage.removeEventListener("pointerleave", leave);
      stage.removeAttribute("data-linking");
      for (const node of items) node.removeAttribute("data-lit");
      live.active = null;
      unobserve();
      loop?.dispose();
    };
  }, [layout, phrases, drops, seed, speed, flight, paused]);

  return (
    <div
      className={cn(
        "relative isolate flex min-h-[560px] w-full flex-col justify-end overflow-hidden bg-[#f5f1e8] text-[#2c2833] sm:min-h-[660px] dark:bg-[#161419] dark:text-[#d9d5df]",
        className,
      )}
    >
      <div ref={stageRef} aria-hidden="true" className="group/tunnel absolute inset-0 select-none [container-type:size]">
        <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 size-full text-[#e2dac8] dark:text-[#2c2933]" />

        <div className="absolute inset-0 [mask-image:linear-gradient(to_bottom,#000_66%,transparent_85%)]">
          <svg
            ref={svgRef}
            viewBox={`${-RING_RADIUS} ${-RING_RADIUS} ${RING_RADIUS * 2} ${RING_RADIUS * 2}`}
            className="absolute aspect-square -translate-x-1/2 -translate-y-1/2 overflow-visible"
            style={{ left: "50%", top: `${CENTER_Y * 100}%`, width: `calc(2 * ${RADIUS_CSS})` }}
          >
            <defs>
              <path id={pathId} d={`M0 ${-RING_RADIUS}A${RING_RADIUS} ${RING_RADIUS} 0 1 1 -0.1 ${-RING_RADIUS}`} />
            </defs>
            <path
              ref={linkRef}
              fill="none"
              stroke="currentColor"
              strokeWidth="1"
              strokeOpacity="0.55"
              vectorEffect="non-scaling-stroke"
              className="pointer-events-none"
            />
            {layout.map((ring, ringIndex) => {
              const pose = ringPose(ringIndex, layout.length, 0);
              return (
                <g
                  key={ringIndex}
                  ref={(node) => {
                    ringRefs.current[ringIndex] = node;
                  }}
                  transform={`scale(${pose.scale.toFixed(4)}) rotate(${ringIndex * 37})`}
                  // Text waits for the clock when motion is allowed, and is simply there when it is not.
                  className={drops.length > 0 && !paused ? "motion-safe:opacity-0" : undefined}
                >
                  {ring.items.map((item, index) => {
                    const phrase = phrases[item.phrase];
                    const color = phrase.color ?? (lit.has(phrase.group ?? phrase.text) ? DEFAULT_LIT : undefined);
                    return (
                      <text
                        key={index}
                        data-item={`${ringIndex}:${index}`}
                        textAnchor="middle"
                        dy={RING_FONT * 0.34}
                        fontSize={RING_FONT}
                        style={color ? ({ "--ring-ink": color } as CSSProperties) : undefined}
                        className={cn(
                          "cursor-default transition-opacity duration-200 group-data-[linking]/tunnel:opacity-30 data-[lit]:opacity-100!",
                          color
                            ? "fill-[color-mix(in_oklab,var(--ring-ink)_50%,#1d1508)] dark:fill-[var(--ring-ink)]"
                            : "fill-current opacity-75 data-[lit]:fill-black dark:data-[lit]:fill-white",
                        )}
                      >
                        <textPath href={`#${pathId}`} startOffset={item.offset}>
                          {phrase.text}
                        </textPath>
                      </text>
                    );
                  })}
                  {ring.dots.map((dot, index) => {
                    const fill = DOT_COLORS[dot.variant % DOT_COLORS.length];
                    const shape = dot.variant % 3;
                    return (
                      <g key={index} transform={`rotate(${dot.angle}) translate(0 ${-RING_RADIUS})`} fill={fill}>
                        {shape === 0 ? (
                          <circle r="9" />
                        ) : shape === 1 ? (
                          <rect x="-8" y="-8" width="16" height="16" rx="3" />
                        ) : (
                          <path d="M-11 5a11 11 0 0 1 22 0Z" />
                        )}
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </svg>
        </div>

        <div className="pointer-events-none absolute left-1/2" style={{ top: `${CENTER_Y * 100}%` }}>
          {drops.map((drop, index) => (
            <span
              key={index}
              ref={(node) => {
                pillRefs.current[index] = node;
              }}
              className="absolute top-0 left-0 rounded-full px-3.5 py-1.5 text-sm font-medium whitespace-nowrap text-[#1b1722] opacity-0 motion-reduce:hidden"
              style={{ backgroundColor: drop.color }}
            >
              {drop.text}
            </span>
          ))}
        </div>
      </div>

      <ul className="sr-only">
        {spoken.map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ul>

      {caption ? (
        <div className="relative mx-auto max-w-md px-6 pb-8 text-center text-sm leading-relaxed text-balance sm:pb-10 sm:text-base">
          {caption}
        </div>
      ) : null}
    </div>
  );
}
