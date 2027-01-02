"use client";

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { useMotionValue } from "motion/react";
import { cssColorToRgb } from "@/lib/color";
import { createLanyardRig, type LanyardRig } from "@/lib/lanyard/rig";
import { pointerWind } from "@/lib/line-art/physics";
import { duration } from "@/lib/motion";
import { createRandom } from "@/lib/random";
import { cn } from "@/lib/utils";
import { SurfaceLight } from "@/lib/webgl/surface-light";

export interface LanyardBadgeProps {
  /** Name printed on the front. @default "Mara Lindqvist" */
  name?: string;
  /** Role printed under the name. @default "Speaker" */
  role?: string;
  /** Company or event name, printed on the card and along the strap. @default "Corvane" */
  brand?: string;
  /** Front layout: a dot pattern with a name strip, or a one-ink halftone portrait. @default "pattern" */
  front?: "pattern" | "portrait";
  /** Image URL for the portrait front. A tonal grayscale picture with a dark background works best. */
  portrait?: string;
  /** Card color. Text on it is white, so keep it dark enough to read. @default "#3341c4" */
  color?: string;
  /** Strap color. @default the card color */
  strapColor?: string;
  /** Replaces the default schedule on the back of the card. */
  back?: ReactNode;
  /** Controlled side: `true` shows the back. */
  flipped?: boolean;
  /** Side shown first when uncontrolled. @default false */
  defaultFlipped?: boolean;
  /** Called when a click, tap or key press asks to turn the card. */
  onFlippedChange?: (flipped: boolean) => void;
  /** Length of the strap down to the metal ring, in px (80 to 320). @default 150 */
  strapLength?: number;
  /** Classes for the root element. */
  className?: string;
}

/* ------------------------------------------------------------------ geometry */

const CARD_W = 240;
const CARD_H = 336;
/** From the end of the strap down to the top edge of the card. */
const HARDWARE = 62;
/** From the end of the strap down to the badge's center of mass. */
const ARM = HARDWARE + 150;
/** Strap drawn above the anchor so the drop never shows its end. */
const OVERHANG = 90;
const STRAP_W = 40;

/** Room for the swing on both sides of the component; the root clips there too. */
const BLEED = 40;
/** Curve points per rope segment in the strap's mesh. */
const SMOOTH = 5;
/** The card is 4 px of laminate: two printed faces and the core between them. */
const LAYERS = [-1.5, -0.75, 0, 0.75, 1.5];

const CARD_SHAPE = `path(evenodd, "M14 0H226A14 14 0 0 1 240 14V322A14 14 0 0 1 226 336H14A14 14 0 0 1 0 322V14A14 14 0 0 1 14 0Z M107 12H133A6 6 0 0 1 133 24H107A6 6 0 0 1 107 12Z")`;

/* ------------------------------------------------------------------ physics */

const STEP = 1 / 120;
const GRAVITY = 3600;
const ROPE = 8;
const MASS = ROPE;
const INVERSE_MASS = [0, 1, 1, 1, 1, 1, 1, 1 / 3, 1 / 8];
const MAX_STRETCH = 1.06;

interface Sim {
  length: number;
  /** Positions relative to the anchor, now and one step ago. Index 8 is the badge. */
  x: Float64Array;
  y: Float64Array;
  px: Float64Array;
  py: Float64Array;
  /** The entrance: the whole rig on a vertical spring. */
  drop: number;
  dropBefore: number;
  dropSpeed: number;
  twist: number;
  /** Forward and back tilt from being pulled up or dropped, in degrees. */
  pitch: number;
  /** The flip: 0 shows the front, 180 the back, on its own spring. */
  turn: number;
  turnSpeed: number;
  turnTo: number;
  /** Where the end of the strap is being pulled while the badge is held. */
  hold: { x: number; y: number } | null;
}

function restY(length: number, i: number) {
  return i === MASS ? length + ARM : (length * i) / (ROPE - 1);
}

function settle(sim: Sim) {
  for (let i = 0; i <= MASS; i++) {
    sim.x[i] = sim.px[i] = 0;
    sim.y[i] = sim.py[i] = restY(sim.length, i);
  }
  sim.drop = sim.dropBefore = sim.dropSpeed = sim.twist = sim.pitch = sim.turnSpeed = 0;
  sim.turn = sim.turnTo;
}

function createSim(length: number, entrance: boolean, turn: number): Sim {
  const zero = () => new Float64Array(MASS + 1);
  const sim: Sim = { length, x: zero(), y: zero(), px: zero(), py: zero(), drop: 0, dropBefore: 0, dropSpeed: 0, twist: 0, pitch: 0, turn, turnSpeed: 0, turnTo: turn, hold: null };
  settle(sim);
  if (entrance) {
    sim.drop = sim.dropBefore = -(length + HARDWARE + CARD_H + 40);
    // Lands a little off plumb, so it swings.
    sim.x[MASS] = sim.px[MASS] = 16;
  }
  return sim;
}

function join(sim: Sim, a: number, b: number, rest: number, wa: number, wb: number) {
  const dx = sim.x[b] - sim.x[a];
  const dy = sim.y[b] - sim.y[a];
  const d = Math.hypot(dx, dy) || 1;
  const k = (d - rest) / d / (wa + wb || 1);
  sim.x[a] += dx * k * wa;
  sim.y[a] += dy * k * wa;
  sim.x[b] -= dx * k * wb;
  sim.y[b] -= dy * k * wb;
}

/** One fixed step of Verlet points with distance constraints. Returns the largest movement. */
function advance(sim: Sim, wind: number) {
  const { x, y, px, py, hold, length } = sim;
  const segment = length / (ROPE - 1);
  const keep = Math.exp(-(hold ? 5 : 2) * STEP);
  for (let i = 1; i <= MASS; i++) {
    const vx = Math.max(-14, Math.min(14, (x[i] - px[i]) * keep));
    const vy = Math.max(-14, Math.min(14, (y[i] - py[i]) * keep));
    px[i] = x[i];
    py[i] = y[i];
    x[i] += vx + (i === MASS ? wind * 320 * STEP * STEP : 0);
    y[i] += vy + GRAVITY * STEP * STEP;
  }
  const end = ROPE - 1;
  if (hold) {
    x[end] += (hold.x - x[end]) * 0.25;
    y[end] += (hold.y - y[end]) * 0.25;
  }
  for (let n = 0; n < 32; n++) {
    for (let i = 1; i < ROPE; i++) join(sim, i - 1, i, segment, INVERSE_MASS[i - 1], hold && i === end ? 0 : INVERSE_MASS[i]);
    join(sim, end, MASS, ARM, hold ? 0 : INVERSE_MASS[end], INVERSE_MASS[MASS]);
  }
  for (let i = 1; i < ROPE; i++) {
    const dx = x[i] - x[i - 1];
    const dy = y[i] - y[i - 1];
    const d = Math.hypot(dx, dy);
    if (d > segment * MAX_STRETCH) {
      x[i] = x[i - 1] + (dx / d) * segment * MAX_STRETCH;
      y[i] = y[i - 1] + (dy / d) * segment * MAX_STRETCH;
    }
  }
  join(sim, end, MASS, ARM, 0, 1);

  sim.dropBefore = sim.drop;
  sim.dropSpeed += (-62 * sim.drop - 10.4 * sim.dropSpeed) * STEP;
  sim.drop += sim.dropSpeed * STEP;
  const target = Math.max(-34, Math.min(34, ((x[MASS] - px[MASS]) / STEP) * 0.06));
  sim.twist += (target - sim.twist) * 8 * STEP;
  const pitch = Math.max(-14, Math.min(14, ((y[MASS] - py[MASS]) / STEP + sim.dropSpeed * 0.3) * -0.02));
  sim.pitch += (pitch - sim.pitch) * 9 * STEP;
  sim.turnSpeed += ((sim.turnTo - sim.turn) * 110 - sim.turnSpeed * 13) * STEP;
  sim.turn += sim.turnSpeed * STEP;

  let moved = Math.abs(sim.drop - sim.dropBefore);
  for (let i = 1; i <= MASS; i++) moved = Math.max(moved, Math.abs(x[i] - px[i]), Math.abs(y[i] - py[i]));
  return moved;
}

function isStill(sim: Sim, moved: number) {
  if (sim.hold || moved > 0.025 || Math.abs(sim.drop) > 0.4 || Math.abs(sim.twist) > 0.2 || Math.abs(sim.pitch) > 0.2) return false;
  if (Math.abs(sim.turnTo - sim.turn) > 0.15 || Math.abs(sim.turnSpeed) > 1) return false;
  return sim.x.every((value) => Math.abs(value) < 0.6);
}

/* ------------------------------------------------------------------ artwork */

function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="currentColor">
      <path d="M12 1 21.5 6.5v5.2L12 6.4 6.6 9.5v7.9l-4.1-2.4V6.5z" />
      <path d="M12 10.2 16.6 12.8v4.8L12 20.3 9.4 18.8v-5.9zM21.5 13.4v3.6L12 23l-3.2-1.9z" />
    </svg>
  );
}

/** Cubes drawn only in dots, each face gridded along its own edges. */
function DotCubes({ seed }: { seed: string }) {
  const id = useId();
  const cubes = useMemo(() => {
    const random = createRandom(seed);
    const r = 66;
    const w = r * 0.866;
    const spots = [
      [w * 3, 124],
      [w, 124],
      [w * 2, 124 + r * 1.5],
      [0, 124 + r * 1.5],
      [w * 4, 124 + r * 1.5],
    ];
    return spots.map(([cx, cy], index) => {
      const faces = [
        `M${cx} ${cy}L${cx - w} ${cy - r / 2}L${cx} ${cy - r}L${cx + w} ${cy - r / 2}Z`,
        `M${cx} ${cy}L${cx - w} ${cy - r / 2}V${cy + r / 2}L${cx} ${cy + r}Z`,
        `M${cx} ${cy}L${cx + w} ${cy - r / 2}V${cy + r / 2}L${cx} ${cy + r}Z`,
      ];
      const hidden = index > 1 ? random.int(0, 2) : -1;
      return faces.map((d, side) => ({ d, side, opacity: side === hidden ? 0 : random.pick([0.3, 0.5, 0.75]) }));
    });
  }, [seed]);
  const grids = ["matrix(.866 .5 -.866 .5 0 0)", "matrix(.866 .5 0 1 0 0)", "matrix(.866 -.5 0 1 0 0)"];
  return (
    <svg viewBox={`0 0 ${CARD_W} ${CARD_H}`} width={CARD_W} height={CARD_H} aria-hidden="true" className="absolute inset-0">
      <defs>
        {grids.map((transform, i) => (
          <pattern key={transform} id={`${id}-${i}`} width="8.25" height="8.25" patternUnits="userSpaceOnUse" patternTransform={transform}>
            <circle cx="4" cy="4" r="1.35" fill="#fff" />
          </pattern>
        ))}
      </defs>
      {cubes.flat().map((face) => (
        <path key={face.d} d={face.d} fill={`url(#${id}-${face.side})`} opacity={face.opacity} />
      ))}
    </svg>
  );
}

const PORTRAIT_H = 272;
const CELL = 3.2;

/**
 * One-ink halftone, drawn once on a canvas at the screen's pixel ratio. That keeps the dots crisp
 * and takes any card color and image, which a pre-made picture can't.
 */
function Halftone({ src, color }: { src: string; color: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [painted, setPainted] = useState<string | null>(null);
  const key = `${src}|${color}`;

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const image = new Image();
    image.onload = () => {
      const columns = Math.ceil(CARD_W / CELL);
      const rows = Math.ceil(PORTRAIT_H / CELL);
      const sample = document.createElement("canvas");
      sample.width = columns;
      sample.height = rows;
      const reader = sample.getContext("2d", { willReadFrequently: true });
      if (!reader || !image.naturalWidth) return;
      const scale = Math.max(CARD_W / image.naturalWidth, PORTRAIT_H / image.naturalHeight) * 1.16;
      const w = (image.naturalWidth * scale) / CELL;
      const h = (image.naturalHeight * scale) / CELL;
      reader.drawImage(image, (columns - w) / 2, -34 / CELL, w, h);
      let data: Uint8ClampedArray;
      try {
        data = reader.getImageData(0, 0, columns, rows).data;
      } catch {
        // A cross-origin image without CORS can't be read; the tinted image stays.
        return;
      }
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = CARD_W * dpr;
      canvas.height = PORTRAIT_H * dpr;
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.fillStyle = `color-mix(in srgb, ${color} 14%, #fff8ee)`;
      const light = new Float32Array(columns * rows);
      for (let i = 0; i < light.length; i++) {
        light[i] = ((data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11) / 255) * (data[i * 4 + 3] / 255);
      }
      const at = (column: number, row: number) => light[Math.min(rows - 1, Math.max(0, row)) * columns + Math.min(columns - 1, Math.max(0, column))];
      context.beginPath();
      for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
          let around = 0;
          for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) around += at(column + dx, row + dy);
          // Local contrast, so eyes and mouths survive the coarse grid.
          const sharp = at(column, row) + (at(column, row) - around / 25) * 0.9;
          const tone = Math.min(1, Math.max(0, (sharp - 0.14) / 0.68));
          const radius = CELL * 0.68 * Math.pow(tone, 0.9);
          if (radius < 0.35) continue;
          const x = (column + 0.5) * CELL;
          const y = (row + 0.5) * CELL;
          context.moveTo(x + radius, y);
          context.arc(x, y, radius, 0, Math.PI * 2);
        }
      }
      context.fill();
      setPainted(`${src}|${color}`);
    };
    image.src = src;
    return () => {
      image.onload = null;
    };
  }, [src, color]);

  return (
    <div aria-hidden="true" className="absolute inset-x-0 top-0" style={{ height: PORTRAIT_H }}>
      {painted === key ? null : (
        // eslint-disable-next-line @next/next/no-img-element -- plain img keeps the component framework-agnostic
        <img src={src} alt="" draggable={false} className="absolute inset-0 size-full object-cover object-top mix-blend-luminosity" />
      )}
      <canvas ref={canvasRef} className={cn("absolute inset-0 size-full", painted !== key && "opacity-0")} />
    </div>
  );
}

const SCHEDULE = [
  ["09:30", "Doors and coffee"],
  ["11:00", "Main stage"],
  ["14:00", "Working sessions"],
  ["18:30", "Rooftop supper"],
];

function Schedule({ seed, brand }: { seed: string; brand: string }) {
  const { cells, number } = useMemo(() => {
    const random = createRandom(seed);
    // Decoration only: no finder squares or timing lines, so nothing can scan it.
    const cells = Array.from({ length: 16 * 5 }, (_, i) => ({ x: (i % 16) * 12, y: Math.floor(i / 16) * 12, kind: random.int(0, 3) }));
    return { cells, number: String(random.int(100, 999)).padStart(4, "0") };
  }, [seed]);
  return (
    <div className="flex size-full flex-col px-5 pt-11 pb-4">
      <p className="flex items-baseline justify-between gap-3">
        <span className="font-serif text-[26px] leading-none">Today</span>
        <span className="truncate text-[12px] font-semibold">{brand}</span>
      </p>
      <ul className="mt-3 text-[12.5px]">
        {SCHEDULE.map(([time, label]) => (
          <li key={time} className="flex gap-3 border-t border-white/20 py-[7px]">
            <span className="w-10 shrink-0 tabular-nums">{time}</span>
            <span>{label}</span>
          </li>
        ))}
      </ul>
      <svg viewBox="-2 -2 196 64" aria-hidden="true" className="mt-auto w-full rounded-md bg-[#f4f1ea] p-2" fill="#17151c">
        {cells.map((c) =>
          c.kind === 0 ? null : c.kind === 1 ? (
            <rect key={`${c.x}-${c.y}`} x={c.x + 1} y={c.y + 1} width="10" height="10" rx="2" />
          ) : (
            <circle key={`${c.x}-${c.y}`} cx={c.x + 6} cy={c.y + 6} r={c.kind === 2 ? 4.5 : 2} />
          ),
        )}
      </svg>
      <p className="mt-2 flex justify-between gap-2 font-mono text-[10px] tracking-[0.08em] uppercase">
        <span>Sample pass</span>
        <span className="shrink-0 tabular-nums">No. {number}</span>
      </p>
    </div>
  );
}

/** The ring, swivel and snap hook. The gate is drawn separately so it can pass behind the card. */
function Hardware({ layer }: { layer: "behind" | "front" }) {
  const id = useId();
  const metal = `url(#${id})`;
  return (
    <svg viewBox="-30 -12 60 108" width="60" height="108" aria-hidden="true" className="pointer-events-none absolute -top-3 -left-[30px] overflow-visible" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="-20" y1="0" x2="20" y2="14">
          <stop offset="0" stopColor="#6f747d" />
          <stop offset="0.28" stopColor="#f7f8fa" />
          <stop offset="0.52" stopColor="#a3a9b2" />
          <stop offset="0.72" stopColor="#e4e7eb" />
          <stop offset="1" stopColor="#5d626b" />
        </linearGradient>
      </defs>
      {layer === "behind" ? (
        <>
          <path d="M5 58C13 68 14 80 6 85C3 87-1 87-3 85" stroke="#4c5058" strokeWidth="5.5" />
          <path d="M5 58C13 68 14 80 6 85C3 87-1 87-3 85" stroke={metal} strokeWidth="3.5" />
        </>
      ) : (
        <>
          <path d="M-19 0H19C23 0 23 4 21 9C17 23 9 29 0 29S-17 23-21 9C-23 4-23 0-19 0Z" stroke="#4c5058" strokeWidth="7" />
          <path d="M-19 0H19C23 0 23 4 21 9C17 23 9 29 0 29S-17 23-21 9C-23 4-23 0-19 0Z" stroke={metal} strokeWidth="5" />
          <path d="M-15-1H14" stroke="#fff" strokeWidth="1.2" opacity="0.8" />
          <circle cx="0" cy="33" r="6.5" stroke="#4c5058" strokeWidth="5.5" />
          <circle cx="0" cy="33" r="6.5" stroke={metal} strokeWidth="3.5" />
          <rect x="-9" y="39" width="18" height="9" rx="3" fill={metal} stroke="#4c5058" />
          <path d="M-6 47H6L10 57C11 62 7 66 2 65L-7 63C-11 61-11 57-9 54Z" fill={metal} stroke="#4c5058" />
          <path d="M-6 59C-12 68-12 80-5 84C-2 86 2 86 4 83" stroke="#4c5058" strokeWidth="8" />
          <path d="M-6 59C-12 68-12 80-5 84C-2 86 2 86 4 83" stroke={metal} strokeWidth="6" />
          <path d="M-9 66C-11 73-9 79-5 82" stroke="#fff" strokeWidth="1.3" opacity="0.85" />
          <circle cx="0" cy="55" r="3" fill="#e9ebee" stroke="#5d626b" />
        </>
      )}
    </svg>
  );
}

/** The punched slot's rim: lit below, shaded above. */
function SlotEdge() {
  return (
    <svg viewBox={`0 0 ${CARD_W} 36`} width={CARD_W} height="36" aria-hidden="true" className="pointer-events-none absolute top-0 left-0" fill="none">
      <rect x="100.5" y="11.5" width="39" height="13" rx="6.5" stroke="#000" strokeOpacity="0.35" strokeWidth="1.2" />
      <path d="M103 23.5Q105 25.6 108 25.6H132Q135 25.6 137 23.5" stroke="#fff" strokeOpacity="0.6" />
    </svg>
  );
}

/* ------------------------------------------------------------------ component */

export function LanyardBadge({
  name = "Mara Lindqvist",
  role = "Speaker",
  brand = "Corvane",
  front = "pattern",
  portrait,
  color = "#3341c4",
  strapColor,
  back,
  flipped: flippedProp,
  defaultFlipped = false,
  onFlippedChange,
  strapLength = 150,
  className,
}: LanyardBadgeProps) {
  const id = useId();
  const length = Math.min(320, Math.max(80, strapLength));
  const strap = strapColor ?? color;
  const [flippedState, setFlippedState] = useState(defaultFlipped);
  const flipped = flippedProp ?? flippedState;
  // Only for the first render: the physics loop turns the card from then on.
  const [firstTurn] = useState(flipped ? "rotateY(180deg)" : undefined);
  const showPortrait = front === "portrait" && Boolean(portrait);

  const rootRef = useRef<HTMLDivElement>(null);
  const rigRef = useRef<HTMLDivElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const foldRef = useRef<SVGGElement>(null);
  const badgeRef = useRef<HTMLDivElement>(null);
  const twistRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const spinRef = useRef<HTMLDivElement>(null);
  const glassRef = useRef<HTMLCanvasElement>(null);
  const flatRefs = useRef<(Element | null)[]>([]);
  // How the card faces the studio, for the light on its two sides.
  const frontX = useMotionValue(0);
  const frontY = useMotionValue(flipped ? 180 : 0);
  const backX = useMotionValue(0);
  const backY = useMotionValue(flipped ? 0 : -180);
  const simRef = useRef<Sim | null>(null);
  const wakeRef = useRef<() => void>(() => {});
  const reducedRef = useRef(false);
  const press = useRef({ id: -1, x: 0, y: 0, moved: false, dragging: false, armed: false, grabX: 0, grabY: 0, timer: 0 });
  const kickSide = useRef(1);
  const lastFlipped = useRef(flipped);
  const startTurn = useRef(flipped ? 180 : 0);

  useEffect(() => {
    const root = rootRef.current;
    const rig = rigRef.current;
    const path = pathRef.current;
    const fold = foldRef.current;
    const badge = badgeRef.current;
    const twist = twistRef.current;
    const card = cardRef.current;
    const spin = spinRef.current;
    const glass = glassRef.current;
    if (!root || !rig || !path || !fold || !badge || !twist || !card || !spin || !glass) return;

    if (!simRef.current) simRef.current = createSim(length, true, startTurn.current);
    else if (simRef.current.length !== length) simRef.current = createSim(length, false, simRef.current.turnTo);
    const sim = simRef.current;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const wind = pointerWind(root, 0.02);
    let raf = 0;
    let last = 0;
    let owed = 0;
    let quiet = 0;
    let visible = false;
    const xs = new Float64Array(MASS + 1);
    const ys = new Float64Array(MASS + 1);
    const line = new Float32Array((2 + (ROPE - 2) * SMOOTH) * 2);

    // The lit strap and metal. Without WebGL2 the drawn ones below stay.
    const [red, green, blue] = cssColorToRgb(strap, root);
    const lit: LanyardRig | null = createLanyardRig(glass, { strap: [red / 255, green / 255, blue / 255], text: brand, width: STRAP_W, cardTop: HARDWARE, cardWidth: CARD_W });
    glass.style.opacity = lit ? "1" : "0";
    flatRefs.current.forEach((element) => element instanceof Element && ((element as HTMLElement | SVGElement).style.display = lit ? "none" : ""));

    const paint = (alpha: number) => {
      for (let i = 0; i <= MASS; i++) {
        xs[i] = sim.px[i] + (sim.x[i] - sim.px[i]) * alpha;
        ys[i] = sim.py[i] + (sim.y[i] - sim.py[i]) * alpha;
      }
      const end = ROPE - 1;
      let d = `M0 ${-OVERHANG}L0 0`;
      for (let i = 1; i < end; i++) d += `Q${xs[i].toFixed(2)} ${ys[i].toFixed(2)} ${((xs[i] + xs[i + 1]) / 2).toFixed(2)} ${((ys[i] + ys[i + 1]) / 2).toFixed(2)}`;
      d += `L${xs[end].toFixed(2)} ${ys[end].toFixed(2)}`;
      path.setAttribute("d", d);
      const at = `${xs[end].toFixed(2)}px, ${ys[end].toFixed(2)}px`;
      const lean = Math.atan2(-(xs[end] - xs[end - 1]), ys[end] - ys[end - 1]);
      fold.setAttribute("transform", `translate(${xs[end].toFixed(2)} ${ys[end].toFixed(2)}) rotate(${((lean * 180) / Math.PI).toFixed(2)})`);
      const angle = Math.atan2(-(xs[MASS] - xs[end]), ys[MASS] - ys[end]);
      badge.style.transform = `translate3d(${at}, 0) rotate(${angle.toFixed(4)}rad)`;
      twist.style.transform = `perspective(900px) rotateX(${sim.pitch.toFixed(2)}deg) rotateY(${sim.twist.toFixed(2)}deg)`;
      const turn = media.matches ? 0 : sim.turn;
      spin.style.transform = `rotateY(${turn.toFixed(2)}deg)`;
      const drop = sim.dropBefore + (sim.drop - sim.dropBefore) * alpha;
      rig.style.transform = `translate3d(0, ${drop.toFixed(2)}px, 0)`;

      // Swinging turns the card under the lights too, so the reflection slides with it.
      const swing = angle * 26;
      frontX.set(sim.pitch + Math.abs(swing) * 0.3);
      frontY.set(sim.twist + turn + swing);
      backX.set(sim.pitch + Math.abs(swing) * 0.3);
      backY.set(sim.twist + turn - 180 + swing);

      if (!lit) return;
      const ox = glass.clientWidth / 2;
      let count = 0;
      const point = (px: number, py: number) => {
        line[count * 2] = ox + px;
        line[count * 2 + 1] = py + drop;
        count++;
      };
      point(0, -OVERHANG);
      let fromX = 0;
      let fromY = 0;
      for (let i = 1; i < end; i++) {
        const toX = (xs[i] + xs[i + 1]) / 2;
        const toY = (ys[i] + ys[i + 1]) / 2;
        for (let k = 0; k < SMOOTH; k++) {
          const t = k / SMOOTH;
          const a = (1 - t) * (1 - t);
          const b = 2 * (1 - t) * t;
          point(a * fromX + b * xs[i] + t * t * toX, a * fromY + b * ys[i] + t * t * toY);
        }
        fromX = toX;
        fromY = toY;
      }
      point(xs[end], ys[end]);
      lit.draw({ line, count, end: [ox + xs[end], ys[end] + drop], angle, lean, twist: (sim.twist * Math.PI) / 180, card: ((sim.twist + turn) * Math.PI) / 180 });
    };

    const tick = (now: number) => {
      raf = 0;
      owed += last ? Math.min(0.05, (now - last) / 1000) : STEP * 2;
      last = now;
      let moved = Infinity;
      while (owed >= STEP) {
        moved = advance(sim, wind.read(STEP));
        owed -= STEP;
      }
      if (moved !== Infinity) quiet = isStill(sim, moved) ? quiet + 1 : 0;
      if (quiet > 5) {
        settle(sim);
        paint(1);
        return;
      }
      paint(owed / STEP);
      raf = requestAnimationFrame(tick);
    };

    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };
    const wake = () => {
      if (raf || !visible || document.hidden || media.matches) return;
      last = 0;
      owed = 0;
      quiet = 0;
      raf = requestAnimationFrame(tick);
    };
    wakeRef.current = wake;
    const sizes = new ResizeObserver(() => {
      lit?.resize();
      if (!raf) paint(1);
    });
    sizes.observe(glass);

    const sync = () => {
      reducedRef.current = media.matches;
      stop();
      if (media.matches) {
        sim.hold = null;
        press.current.dragging = false;
        settle(sim);
      }
      paint(1);
      wake();
    };

    const io = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
      if (visible) wake();
      else stop();
    });
    io.observe(root);
    const onVisibility = () => (document.hidden ? stop() : wake());
    document.addEventListener("visibilitychange", onVisibility);
    media.addEventListener("change", sync);
    root.addEventListener("pointermove", wake, { passive: true });
    // Once a hold or a sideways move has claimed the badge, the page must not scroll under it.
    const onTouchMove = (event: TouchEvent) => {
      if (press.current.armed && !media.matches && event.cancelable) event.preventDefault();
    };
    card.addEventListener("touchmove", onTouchMove, { passive: false });
    const state = press.current;
    sync();
    rig.style.opacity = "1";

    return () => {
      stop();
      window.clearTimeout(state.timer);
      wind.dispose();
      sizes.disconnect();
      lit?.destroy();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      media.removeEventListener("change", sync);
      root.removeEventListener("pointermove", wake);
      card.removeEventListener("touchmove", onTouchMove);
      wakeRef.current = () => {};
    };
  }, [length, strap, brand, frontX, frontY, backX, backY]);

  /** Gives the badge a shove, in px per step. */
  const shove = (vx: number, lift = 0) => {
    const sim = simRef.current;
    if (!sim || reducedRef.current) return;
    sim.px[MASS] -= vx;
    sim.dropSpeed += lift;
    wakeRef.current();
  };

  useEffect(() => {
    if (lastFlipped.current === flipped) return;
    lastFlipped.current = flipped;
    if (simRef.current) simRef.current.turnTo = flipped ? 180 : 0;
    kickSide.current *= -1;
    shove(kickSide.current * 1.6, 90);
  });

  const flip = () => {
    setFlippedState(!flipped);
    onFlippedChange?.(!flipped);
  };

  /* ------------------------------------------------------------ pointer */

  const local = (event: PointerEvent) => {
    const rect = rootRef.current?.getBoundingClientRect();
    return rect ? { x: event.clientX - rect.left - rect.width / 2, y: event.clientY - rect.top } : { x: 0, y: 0 };
  };

  const release = () => {
    const p = press.current;
    window.clearTimeout(p.timer);
    p.id = -1;
    p.armed = false;
    if (!p.dragging) return;
    p.dragging = false;
    if (simRef.current) simRef.current.hold = null;
    wakeRef.current();
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || event.button !== 0 || (event.target as HTMLElement).closest("a, button, input, select, textarea")) return;
    const p = press.current;
    const sim = simRef.current;
    const at = local(event);
    window.clearTimeout(p.timer);
    Object.assign(p, {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      moved: false,
      dragging: false,
      armed: event.pointerType !== "touch",
      grabX: at.x - (sim?.x[ROPE - 1] ?? 0),
      grabY: at.y - (sim?.y[ROPE - 1] ?? 0),
    });
    if (event.pointerType === "touch") p.timer = window.setTimeout(() => (p.armed = true), 120);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const p = press.current;
    if (event.pointerId !== p.id) return;
    if (event.pointerType === "mouse" && !(event.buttons & 1)) return release();
    const dx = event.clientX - p.x;
    const dy = event.clientY - p.y;
    if (!p.moved && Math.hypot(dx, dy) < 6) return;
    p.moved = true;
    if (!p.armed) {
      // A touch that sets off downward or upward belongs to the page.
      if (Math.abs(dx) <= Math.abs(dy)) return;
      p.armed = true;
    }
    const sim = simRef.current;
    if (!sim || reducedRef.current) return;
    p.dragging = true;
    const at = local(event);
    const x = at.x - p.grabX;
    const y = Math.max(8, at.y - p.grabY);
    const reach = Math.min(1, (sim.length * MAX_STRETCH) / (Math.hypot(x, y) || 1));
    sim.hold = { x: x * reach, y: y * reach };
    wakeRef.current();
  };

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const p = press.current;
    if (event.pointerId !== p.id) return;
    const tapped = !p.moved;
    release();
    if (tapped) flip();
  };

  const onPointerGone = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerId === press.current.id) release();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const nudge = { ArrowLeft: [-2.6, 0], ArrowRight: [2.6, 0], ArrowUp: [0, -200], ArrowDown: [0, 200] }[event.key];
    if (!nudge) return;
    event.preventDefault();
    shove(nudge[0], nudge[1]);
  };

  /* ------------------------------------------------------------ markup */

  const face = "absolute inset-0 overflow-hidden [backface-visibility:hidden] motion-reduce:transition-opacity";
  const faceStyle: CSSProperties = { clipPath: CARD_SHAPE, transitionDuration: `${duration.base}s` };
  const href = `#${id}-strap`;
  const end = length + 2;

  return (
    <div
      ref={rootRef}
      className={cn("relative w-full overflow-x-clip select-none [clip-path:inset(0_-40px_-200px_-40px)]", className)}
      style={{ height: length + HARDWARE + CARD_H + 28 }}
    >
      <div ref={rigRef} className="absolute top-0 left-1/2 h-0 w-0 opacity-0 motion-reduce:opacity-100">
        <svg
          ref={(element) => {
            flatRefs.current[0] = element;
          }}
          width="1"
          height="1"
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 overflow-visible"
          fill="none"
        >
          <defs>
            <path ref={pathRef} id={`${id}-strap`} d={`M0 ${-OVERHANG}L0 ${length}`} />
          </defs>
          <use href={href} stroke="#000" strokeOpacity="0.28" strokeWidth={STRAP_W + 2} />
          <use href={href} stroke={strap} strokeWidth={STRAP_W} />
          <use href={href} stroke="#fff" strokeOpacity="0.5" strokeWidth={STRAP_W - 8} strokeDasharray="4 3" />
          <use href={href} stroke={strap} strokeWidth={STRAP_W - 10.5} />
          <use href={href} stroke="#fff" strokeOpacity="0.1" strokeWidth={STRAP_W} strokeDasharray="1.2 2.3" />
          <use href={href} stroke="#000" strokeOpacity="0.14" strokeWidth={STRAP_W} strokeDasharray="1 2.5" strokeDashoffset="1.6" />
          <use href={href} stroke="#fff" strokeOpacity="0.07" strokeWidth="13" />
          <text fill="#fff" fillOpacity="0.72" fontSize="10" fontWeight="700" letterSpacing="3.5" dy="3.6">
            <textPath href={href} startOffset={OVERHANG % 40}>
              {`${brand.toUpperCase()}   ·   `.repeat(5)}
            </textPath>
          </text>
          <g ref={foldRef} transform={`translate(0 ${length})`}>
            <path d="M-21-30H21V1Q21 5 17 5H-17Q-21 5-21 1Z" fill={strap} />
            <path d="M-21-30H21V1Q21 5 17 5H-17Q-21 5-21 1Z" fill="#000" fillOpacity="0.16" />
            <path d="M-21-30H21" stroke="#000" strokeOpacity="0.45" strokeWidth="1.5" />
            <path d="M-16-24H16V-7H-16ZM-16-24 16-7M16-24-16-7" stroke="#fff" strokeOpacity="0.55" strokeWidth="1.2" strokeDasharray="3.5 2" />
          </g>
        </svg>

        <div ref={badgeRef} className="absolute top-0 left-0 h-0 w-0 will-change-transform" style={{ transform: `translate3d(0, ${end - 2}px, 0)` }}>
          <span
            ref={(element) => {
              flatRefs.current[1] = element;
            }}
          >
            <Hardware layer="behind" />
          </span>
          <div
            ref={cardRef}
            className="absolute cursor-grab touch-pan-y [-webkit-touch-callout:none] active:cursor-grabbing"
            style={{ left: -CARD_W / 2, top: HARDWARE, width: CARD_W, height: CARD_H }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerGone}
            onLostPointerCapture={onPointerGone}
            onContextMenu={release}
            onDragStart={(event) => event.preventDefault()}
          >
            <div ref={twistRef} className="size-full [transform-style:preserve-3d]">
              <div ref={spinRef} className="relative size-full [transform-style:preserve-3d]" style={{ transform: firstTurn }}>
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[14px] shadow-[0_28px_40px_-20px_rgb(0_0_0/0.5),0_3px_10px_rgb(0_0_0/0.18)] " />
                {/* The card's core, seen along its edges and through the slot when it turns. */}
                {LAYERS.map((z) => (
                  <div key={z} aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ clipPath: CARD_SHAPE, transform: `translateZ(${z}px)`, background: `color-mix(in srgb, ${color} 34%, ${Math.abs(z) > 1 ? "#f6f7fa" : "#d5d8df"})` }} />
                ))}
                <div
                  aria-hidden={flipped || undefined}
                  inert={flipped}
                  className={cn(face, "text-white [transform:translateZ(2px)] motion-reduce:[transform:none]", flipped && "motion-reduce:opacity-0")}
                  style={{ ...faceStyle, background: color }}
                >
                  {showPortrait && portrait ? <Halftone src={portrait} color={color} /> : <DotCubes seed={`${name}|${brand}`} />}
                  {showPortrait ? (
                    <>
                      <div className="absolute inset-x-0 bottom-16 flex min-h-24 flex-col justify-end px-5 pb-3.5" style={{ background: `linear-gradient(transparent, color-mix(in srgb, ${color} 88%, transparent) 46%, ${color})` }}>
                        <p className="font-serif text-[25px] leading-[1.05] tracking-[-0.01em] break-words">{name}</p>
                        <p className="mt-1.5 text-[12px] font-medium">{role}</p>
                      </div>
                      <div className="absolute inset-x-0 bottom-0 flex h-16 items-center gap-2 bg-[#f4f1ea] px-5 text-[#17151c]">
                        <span style={{ color }}>
                          <BrandMark className="size-7" />
                        </span>
                        <span className="truncate text-[27px] font-bold tracking-[-0.04em]">{brand}</span>
                      </div>
                    </>
                  ) : (
                    <>
                      <BrandMark className="absolute top-6 left-5 size-8" />
                      <div className="absolute inset-x-0 bottom-0 flex min-h-[96px] flex-col justify-center bg-[#f4f1ea] px-5 py-3 text-[#17151c]">
                        <p className="font-serif text-[25px] leading-[1.05] tracking-[-0.01em] break-words">{name}</p>
                        <p className="mt-1.5 text-[12.5px] text-[#514c59]">
                          {role} · {brand}
                        </p>
                      </div>
                    </>
                  )}
                  <SurfaceLight rotateX={frontX} rotateY={frontY} radius={14} />
                  <SlotEdge />
                </div>
                <div
                  aria-hidden={!flipped || undefined}
                  inert={!flipped}
                  className={cn(face, "text-white [transform:rotateY(180deg)_translateZ(2px)] motion-reduce:[transform:none]", !flipped && "motion-reduce:opacity-0")}
                  style={{ ...faceStyle, background: `color-mix(in srgb, ${color} 52%, #121016)` }}
                >
                  {back ?? <Schedule seed={`${name}|${brand}`} brand={brand} />}
                  <SurfaceLight rotateX={backX} rotateY={backY} radius={14} />
                  <SlotEdge />
                </div>
              </div>
            </div>
            <button
              type="button"
              aria-label={`Flip badge, ${name}`}
              aria-pressed={flipped}
              onClick={flip}
              onKeyDown={onKeyDown}
              className="pointer-events-none absolute inset-0 rounded-[14px] outline-offset-4 outline-foreground focus-visible:outline-2"
            />
          </div>
          <span
            ref={(element) => {
              flatRefs.current[2] = element;
            }}
          >
            <Hardware layer="front" />
          </span>
        </div>
      </div>
      {/* Above the card, so the link can pass through its slot; what runs behind the card isn't drawn. */}
      <canvas ref={glassRef} aria-hidden="true" className="pointer-events-none absolute top-0 opacity-0" style={{ left: -BLEED, width: `calc(100% + ${BLEED * 2}px)`, height: Math.round(length * MAX_STRETCH) + HARDWARE + 70 }} />
    </div>
  );
}
