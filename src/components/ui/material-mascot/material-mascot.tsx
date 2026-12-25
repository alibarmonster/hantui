"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { cubicBezier, motion, useReducedMotion } from "motion/react";
import { createGaze } from "@/lib/gaze";
import { duration, ease, spring } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** Outline of the creature. */
export type MaterialMascotBody = "ghost" | "block" | "peak" | "octo" | "pocong";
/** What the creature is made of. */
export type MaterialMascotMaterial = "jelly" | "matrix" | "sticker";
/** What the creature is doing. */
export type MaterialMascotState = "idle" | "thinking" | "wink" | "notify";

export interface MaterialMascotProps {
  /** Outline (controlled). Changes morph over 450 ms. */
  body?: MaterialMascotBody;
  /** Outline on first render (uncontrolled). @default "ghost" */
  defaultBody?: MaterialMascotBody;
  /** Called when autoplay moves on to the next outline. */
  onBodyChange?: (body: MaterialMascotBody) => void;
  /** Material of the creature. @default "jelly" */
  material?: MaterialMascotMaterial;
  /** Current state (controlled). */
  state?: MaterialMascotState;
  /** State on first render (uncontrolled). @default "idle" */
  defaultState?: MaterialMascotState;
  /** Called when autoplay moves on to the next state. */
  onStateChange?: (state: MaterialMascotState) => void;
  /** Square size in CSS px. Below 48 a simplified drawing is used. @default 160 */
  size?: number;
  /** Base hue in degrees for the jelly, the LEDs and the foil. @default 265 */
  hue?: number;
  /** Eyes follow the pointer, glance around and blink. @default true */
  gaze?: boolean;
  /** Say state changes politely to screen readers. @default false */
  announce?: boolean;
  /** Name of the creature in its accessible label. @default "Assistant" */
  label?: string;
  /** Makes the creature a button that squashes when poked. */
  onPoke?: () => void;
  /** Cycles idle, thinking, idle, notify, then the next outline. A controlled prop only changes if its callback updates it. @default false */
  autoplay?: boolean;
  /** Classes for the root element. */
  className?: string;
}

/* ------------------------------------------------------------------------------------- geometry */

type Segment = [number, number, number, number, number, number];

/** Right half of each outline: the top point's height, then eight cubics running clockwise to the bottom. */
const HALVES: Record<MaterialMascotBody, [number, Segment[]]> = {
  ghost: [14, [[72, 14, 81, 17, 87, 25], [93, 33, 96, 42, 96, 54], [96, 62, 96, 68, 96, 76], [96, 84, 101, 94, 96, 99], [92, 103, 87, 103, 83, 100], [79, 97, 77, 94, 74, 95], [71, 96, 70, 101, 67, 103], [65, 105, 62, 105, 60, 105]]],
  block: [16, [[72, 16, 84, 16, 91, 21], [98, 26, 102, 33, 103, 43], [104, 53, 104, 55, 104, 62], [104, 71, 104, 79, 103, 86], [102, 93, 99, 98, 93, 101], [88, 104, 83, 105, 78, 105.5], [73, 106, 69, 106, 66, 106], [64, 106, 62, 106, 60, 106]]],
  peak: [14, [[65, 14, 69, 17, 72, 22], [76, 28, 80, 35, 84, 42], [89, 50, 93, 58, 97, 66], [101, 74, 106, 82, 108, 89], [110, 96, 108, 101, 101, 103], [95, 104.5, 88, 105, 81, 105], [75, 105, 70, 105, 66, 105], [64, 105, 62, 105, 60, 105]]],
  octo: [16, [[76, 16, 88, 26, 91, 40], [93, 49, 90, 60, 94, 70], [97, 77, 104, 77, 109, 82], [115, 88, 112, 96, 104, 95], [99, 94, 96, 92, 93, 96], [90, 102, 86, 107, 80, 105], [75, 103, 75, 97, 70, 97], [66, 97, 66, 106, 60, 106]]],
  pocong: [13, [[64, 7, 71, 4, 75, 9], [78, 14, 68, 18, 66, 24], [78, 25, 89, 35, 91, 50], [93, 60, 93, 68, 90, 78], [88, 87, 84, 93, 76, 97], [71, 99, 70, 101, 73, 104], [77, 109, 71, 111, 66, 108], [64, 107, 62, 107, 60, 107]]],
};

/** Peel fold (two points and the corner it lifts), three sparkles, and how much cloth detail shows. */
const EXTRAS: Record<MaterialMascotBody, number[]> = {
  ghost: [104, 73, 77, 108, 99, 101, 34, 34, 43, 28, 57, 84, 0],
  block: [111, 76, 81, 112, 102, 104, 33, 34, 42, 28, 57, 86, 0],
  peak: [113, 82, 86, 110, 105, 102, 55, 31, 64, 38, 57, 86, 0],
  octo: [112, 78, 87, 110, 103, 99, 35, 37, 43, 30, 57, 83, 0],
  pocong: [101, 74, 71, 112, 92, 101, 37, 44, 45, 37, 57, 88, 1],
};

function outline(name: MaterialMascotBody): number[] {
  const [top, segments] = HALVES[name];
  const right = [[60, top]];
  for (const s of segments) right.push([s[0], s[1]], [s[2], s[3]], [s[4], s[5]]);
  const left = right.slice(0, -1).reverse().map(([x, y]) => [120 - x, y]);
  return [...right, ...left].flat();
}

/** Outline and extras as one list of numbers, so a morph is a single interpolation. */
const GEOMETRY: Record<MaterialMascotBody, number[]> = {
  ghost: [...outline("ghost"), ...EXTRAS.ghost],
  block: [...outline("block"), ...EXTRAS.block],
  peak: [...outline("peak"), ...EXTRAS.peak],
  octo: [...outline("octo"), ...EXTRAS.octo],
  pocong: [...outline("pocong"), ...EXTRAS.pocong],
};

const OUTLINE_LENGTH = GEOMETRY.ghost.length - EXTRAS.ghost.length;
const BODIES: MaterialMascotBody[] = ["ghost", "block", "peak", "octo", "pocong"];

const round = (n: number) => Math.round(n * 100) / 100;

function pathOf(v: ArrayLike<number>): string {
  let d = `M${round(v[0])} ${round(v[1])}`;
  for (let i = 2; i < OUTLINE_LENGTH; i += 6) {
    d += `C${round(v[i])} ${round(v[i + 1])} ${round(v[i + 2])} ${round(v[i + 3])} ${round(v[i + 4])} ${round(v[i + 5])}`;
  }
  return `${d}Z`;
}

/** The sticker's lifted corner. `lift` is 1 at rest and larger when it peels further. */
function peelOf(v: ArrayLike<number>, lift: number) {
  const [px, py, qx, qy, cx, cy] = Array.from({ length: 6 }, (_, i) => v[OUTLINE_LENGTH + i]);
  const ax = cx + (px - cx) * lift;
  const ay = cy + (py - cy) * lift;
  const bx = cx + (qx - cx) * lift;
  const by = cy + (qy - cy) * lift;
  const kx = round(ax + bx - cx);
  const ky = round(ay + by - cy);
  const farAx = round(ax + (ax - bx) * 6);
  const farAy = round(ay + (ay - by) * 6);
  const farBx = round(bx + (bx - ax) * 6);
  const farBy = round(by + (by - ay) * 6);
  const length = Math.hypot(ax - bx, ay - by) || 1;
  const ux = (ax - bx) / length;
  const uy = (ay - by) / length;
  const mx = (ax + bx) / 2;
  const my = (ay + by) / 2;
  let nx = -uy;
  let ny = ux;
  if (nx * (cx - mx) + ny * (cy - my) > 0) {
    nx = -nx;
    ny = -ny;
  }
  return {
    keep: `M-200 -200L${farAx} -200L${farAx} ${farAy}L${farBx} ${farBy}L-200 ${farBy}Z`,
    flap: `M${round(ax)} ${round(ay)}C${kx} ${ky} ${kx} ${ky} ${round(bx)} ${round(by)}Z`,
    dots: [-1, 0, 1].map((i) => ({ x: round(mx + ux * i * 9 + nx * 7), y: round(my + uy * i * 9 + ny * 7) })),
  };
}

const KNOT = "M51 24Q60 27.5 69 24M58 22Q53 17 55 11M63 21Q60 15 68 10M50 98.5Q60 101.5 70 98.5";
const WRAP = "M33 62C28 42 42 34 60 34S92 42 87 62M87 62C83 75 70 80 58 80Q43 80 33 72M31 78Q58 96 89 74M37 92Q62 82 84 90";
const SPARKLE = "M0 -1Q.18 -.18 1 0Q.18 .18 0 1Q-.18 .18 -1 0Q-.18 -.18 0 -1Z";
const SPARKLE_SIZES = [6.2, 3, 6.5];
const JELLY_BUBBLES: [number, number, number][] = [[50, 79, 1.5], [44, 86, 0.8], [39, 93, 1.7], [66, 85, 1.8], [72, 83, 1.1], [57, 93, 0.7], [81, 79, 1.2], [35, 79, 0.8], [92, 46, 1.5], [88, 36, 0.9], [26, 70, 1]];

/* --------------------------------------------------------------------------------------- drawing */

interface DrawingProps {
  id: string;
  hue: number;
  initial: number[];
}

const EYE_MOTION = "transition-[transform,opacity] duration-200 motion-reduce:transition-none";

/** Glossy or flat capsule eyes for jelly and sticker. Gaze moves `[data-pupil]`; scale and lids sit on wrappers. */
function Eyes({ small, glossy, color }: { small: boolean; glossy: boolean; color: string }) {
  const width = small ? 13 : 10;
  const height = small ? 22 : 17;
  return (
    <>
      <g className={cn(small && "group-data-[face=think]/mm:opacity-0")}>
        {[small ? 47 : 48, small ? 73 : 72].map((x, i) => (
          <g key={x} data-eye="" transform={`translate(${x} 56)`}>
            <rect data-origin="" x="-1" y="-1" width="2" height="2" fill="none" />
            <g data-pupil="">
              <g className={cn(EYE_MOTION, "group-data-[face=wide]/mm:[transform:scale(1.32)]", !small && "group-data-[face=think]/mm:[transform:scale(0.84)]")}>
                <g className={cn("transition-transform duration-100 motion-reduce:transition-none group-data-[blink]/mm:[transform:scaleY(0.12)]", i === 1 && "group-data-[face=wink]/mm:opacity-0")}>
                  <g transform="rotate(-5)">
                    <rect x={-width / 2} y={-height / 2} width={width} height={height} rx={width / 2} fill={color} />
                    {glossy ? <circle cx="-1.3" cy={small ? -5 : -3.9} r={small ? 3 : 2.3} fill="#fff" /> : null}
                    {glossy && !small ? <circle cx="1.8" cy="3.6" r="1" fill="#fff" fillOpacity="0.75" /> : null}
                  </g>
                </g>
              </g>
              {i === 1 ? <rect x={small ? -10 : -8} y={small ? -4 : -2.6} width={small ? 20 : 16} height={small ? 8 : 5.2} rx={small ? 4 : 2.6} fill={color} className="opacity-0 group-data-[face=wink]/mm:opacity-100" /> : null}
            </g>
          </g>
        ))}
      </g>
      {small ? (
        <g className="opacity-0 group-data-[face=think]/mm:opacity-100" fill={color}>
          <circle cx="42" cy="57" r="6" />
          <circle cx="60" cy="57" r="6" />
          <circle cx="78" cy="57" r="6" />
        </g>
      ) : null}
    </>
  );
}

function Outline({ id, initial }: { id: string; initial: number[] }) {
  return (
    <>
      <path id={`${id}-b`} data-outline="" d={pathOf(initial)} />
      <clipPath id={`${id}-c`}>
        <use href={`#${id}-b`} />
      </clipPath>
    </>
  );
}

function Jelly({ id, hue, initial, small }: DrawingProps & { small: boolean }) {
  const shape = `#${id}-b`;
  const hsl = (offset: number, s: number, l: number) => `hsl(${(hue + offset + 360) % 360} ${s}% ${l}%)`;
  return (
    <>
      <defs>
        <Outline id={id} initial={initial} />
        <linearGradient id={`${id}-base`} gradientUnits="userSpaceOnUse" x1="98" y1="14" x2="42" y2="108">
          <stop offset="0" stopColor={hsl(-24, 72, 52)} />
          <stop offset="0.3" stopColor={hsl(-4, 100, 70)} />
          <stop offset="0.62" stopColor={hsl(12, 95, 68)} />
          <stop offset="0.84" stopColor={hsl(30, 100, 71)} />
          <stop offset="1" stopColor={hsl(18, 100, 80)} />
        </linearGradient>
        <radialGradient id={`${id}-soft`} gradientUnits="userSpaceOnUse" cx="46" cy="40" r="42">
          <stop offset="0" stopColor={hsl(5, 100, 84)} stopOpacity="0.75" />
          <stop offset="1" stopColor={hsl(0, 100, 80)} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}-glow`}>
          <stop offset="0" stopColor={hsl(15, 100, 66)} stopOpacity="0.45" />
          <stop offset="1" stopColor={hsl(0, 100, 66)} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-rim`} gradientUnits="userSpaceOnUse" x1="24" y1="14" x2="96" y2="110">
          <stop offset="0" stopColor="#fff" stopOpacity="0.95" />
          <stop offset="0.3" stopColor="#fff" stopOpacity="0.45" />
          <stop offset="0.55" stopColor="#fff" stopOpacity="0.08" />
          <stop offset="0.8" stopColor="#ffd9ff" stopOpacity="0.6" />
          <stop offset="1" stopColor="#ffe6ff" stopOpacity="0.9" />
        </linearGradient>
        <linearGradient id={`${id}-spec`} gradientUnits="userSpaceOnUse" x1="26" y1="20" x2="62" y2="62">
          <stop offset="0" stopColor="#fff" />
          <stop offset="0.55" stopColor="#fff" stopOpacity="0.75" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <filter id={`${id}-f3`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
        <filter id={`${id}-f1`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="0.8" />
        </filter>
      </defs>
      {small ? null : <ellipse cx="60" cy="108" rx="44" ry="10" fill={`url(#${id}-glow)`} className="dark:opacity-60" />}
      <use href={shape} fill={`url(#${id}-base)`} />
      <use href={shape} fill={`url(#${id}-soft)`} />
      <g clipPath={`url(#${id}-c)`}>
        {small ? (
          <use href={shape} transform="translate(5 6)" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="6" />
        ) : (
          <>
            <use href={shape} fill="none" stroke={hsl(-10, 75, 38)} strokeOpacity="0.55" strokeWidth="11" filter={`url(#${id}-f3)`} />
            <g transform="translate(0 -3.5)">
              <use href={shape} fill="none" stroke="#ffd6ff" strokeOpacity="0.75" strokeWidth="3" filter={`url(#${id}-f1)`} />
            </g>
            <g transform="translate(4.5 5.5)">
              <use href={shape} fill="none" stroke={`url(#${id}-spec)`} strokeWidth="4.2" filter={`url(#${id}-f1)`} />
            </g>
            <use href={shape} fill="none" stroke={`url(#${id}-rim)`} strokeWidth="3.6" />
            {JELLY_BUBBLES.map(([x, y, r]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="#fff" fillOpacity="0.18" stroke="#fff" strokeOpacity="0.75" strokeWidth="0.45" />
            ))}
            <g data-detail="" opacity={initial[initial.length - 1]} fill="none" strokeLinecap="round">
              <path d={WRAP} stroke="#fff" strokeOpacity="0.38" strokeWidth="1.8" />
              <path d={KNOT} stroke={hsl(-8, 70, 39)} strokeOpacity="0.7" strokeWidth="1.6" />
            </g>
          </>
        )}
      </g>
      <use href={shape} fill="none" stroke={hsl(0, 65, 48)} strokeOpacity="0.75" strokeWidth={small ? 3 : 0.9} />
      <Eyes small={small} glossy color="#190a38" />
    </>
  );
}

/** Small matrix faces: a few large LEDs, drawn as SVG instead of a canvas. */
const SMALL_LEDS: { face: string; className: string; leds: [number, number, number][] }[] = [
  { face: "eyes", className: "group-data-[face=think]/mm:opacity-0 group-data-[face=wink]/mm:opacity-0", leds: [[46, 50, 1], [46, 64, 1], [74, 50, 1], [74, 64, 1]] },
  { face: "wink", className: "opacity-0 group-data-[face=wink]/mm:opacity-100", leds: [[46, 50, 1], [46, 64, 1], [67, 57, 1], [81, 57, 1]] },
  { face: "think", className: "opacity-0 group-data-[face=think]/mm:opacity-100", leds: [[42, 57, 1], [60, 57, 0.6], [78, 57, 0.38]] },
];
const SMALL_GRID = [-3, -2, -1, 0, 1, 2, 3];

function Matrix({ id, hue, initial, small }: DrawingProps & { small: boolean }) {
  const shape = `#${id}-b`;
  return (
    <>
      <defs>
        <Outline id={id} initial={initial} />
        <linearGradient id={`${id}-m`} gradientUnits="userSpaceOnUse" x1="30" y1="14" x2="86" y2="108">
          <stop offset="0" stopColor="#332b4f" />
          <stop offset="0.35" stopColor="#18122a" />
          <stop offset="0.75" stopColor="#110c20" />
          <stop offset="1" stopColor="#2a1f45" />
        </linearGradient>
        <linearGradient id={`${id}-mr`} gradientUnits="userSpaceOnUse" x1="24" y1="14" x2="96" y2="108">
          <stop offset="0" style={{ stopColor: "var(--mm-rim)" }} />
          <stop offset="0.45" style={{ stopColor: "var(--mm-rim-mid)" }} />
          <stop offset="0.8" style={{ stopColor: "var(--mm-rim-mid)" }} />
          <stop offset="1" style={{ stopColor: "var(--mm-rim)" }} />
        </linearGradient>
      </defs>
      <use href={shape} fill={`url(#${id}-m)`} />
      <g clipPath={`url(#${id}-c)`}>
        {small ? (
          <g fill="#9d8ad6" fillOpacity="0.22">
            {SMALL_GRID.map((i) => SMALL_GRID.map((j) => <circle key={`${i}:${j}`} cx={60 + i * 14} cy={57 + j * 14} r="3.4" />))}
          </g>
        ) : (
          <path data-detail="" opacity={initial[initial.length - 1]} d={`${WRAP}${KNOT}`} fill="none" stroke="#8d7cc0" strokeOpacity="0.45" strokeWidth="1.4" strokeLinecap="round" />
        )}
        <use href={shape} fill="none" stroke={`url(#${id}-mr)`} strokeWidth={small ? 7 : 3.6} />
      </g>
      <use href={shape} fill="none" stroke="#1c1433" strokeWidth="0.8" />
      {small
        ? SMALL_LEDS.map((set) => (
            <g key={set.face} className={set.className}>
              <g className="origin-[60px_57px] transition-transform duration-200 group-data-[blink]/mm:[transform:scaleY(0.2)] group-data-[face=wide]/mm:[transform:scale(1.2)] motion-reduce:transition-none">
                {set.leds.map(([x, y, a]) => (
                  <circle key={`${x}-${y}`} cx={x} cy={y} r="7" fill={`hsl(${hue} 100% 94%)`} fillOpacity={a} />
                ))}
              </g>
            </g>
          ))
        : (
          /* Never seen: gaze needs eyes to move and blink, and the canvas reads them back. */
          <g data-eye="" opacity="0" transform="translate(60 56)">
            <rect data-origin="" x="-1" y="-1" width="2" height="2" />
            <g data-pupil="" />
          </g>
        )}
    </>
  );
}

function Sticker({ id, hue, initial, small }: DrawingProps & { small: boolean }) {
  const shape = `#${id}-b`;
  const peel = peelOf(initial, small ? 1.1 : 1);
  const shift = hue - 265;
  const hsl = (h: number, s: number, l: number) => `hsl(${(h + shift + 360) % 360} ${s}% ${l}%)`;
  const extras = initial.slice(OUTLINE_LENGTH + 6);
  return (
    <>
      <defs>
        <Outline id={id} initial={initial} />
        <clipPath id={`${id}-keep`}>
          <path data-keep="" d={peel.keep} />
        </clipPath>
        <linearGradient id={`${id}-foil`} gradientUnits="userSpaceOnUse" x1="18" y1="24" x2="106" y2="92">
          <stop offset="0" stopColor={hsl(328, 100, 86)} />
          <stop offset="0.2" stopColor={hsl(275, 100, 87)} />
          <stop offset="0.4" stopColor={hsl(227, 100, 89)} />
          <stop offset="0.55" stopColor={hsl(204, 100, 81)} />
          <stop offset="0.7" stopColor={hsl(163, 100, 83)} />
          <stop offset="0.85" stopColor={hsl(47, 100, 86)} />
          <stop offset="1" stopColor={hsl(332, 100, 81)} />
        </linearGradient>
        <linearGradient id={`${id}-low`} gradientUnits="userSpaceOnUse" x1="30" y1="110" x2="60" y2="60">
          <stop offset="0" stopColor={hsl(255, 100, 82)} stopOpacity="0.75" />
          <stop offset="1" stopColor={hsl(255, 100, 82)} stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${id}-back`} gradientUnits="userSpaceOnUse" x1="70" y1="70" x2="102" y2="104">
          <stop offset="0" stopColor="#c3b9e8" />
          <stop offset="0.45" stopColor="#fff" />
          <stop offset="0.75" stopColor="#d9d0f5" />
          <stop offset="1" stopColor="#f4f0ff" />
        </linearGradient>
        <pattern id={`${id}-dots`} width="3.4" height="3.4" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
          <circle cx="1.7" cy="1.7" r="0.75" fill="#fff" />
        </pattern>
      </defs>
      <g clipPath={`url(#${id}-keep)`}>
        {small ? null : <use href={shape} transform="translate(1.5 3.5)" fill="none" stroke="#3b2d6b" strokeOpacity="0.13" strokeWidth="13" />}
        <use href={shape} fill="#cfc8ea" stroke={small ? "#b9aee0" : "#cfc8ea"} strokeWidth="12" strokeLinejoin="round" />
        <use href={shape} fill="#fff" stroke="#fdfcff" strokeWidth={small ? 9 : 10.4} strokeLinejoin="round" />
        <use href={shape} fill={`url(#${id}-foil)`} />
        {small ? null : (
          <g clipPath={`url(#${id}-c)`}>
            <g data-foil="" fill="#fff">
              <g transform="rotate(24 60 60)">
                <rect x="26" y="-30" width="9" height="180" fillOpacity="0.55" />
                <rect x="39" y="-30" width="3" height="180" fillOpacity="0.6" />
                <rect x="62" y="-30" width="14" height="180" fillOpacity="0.35" />
                <rect x="84" y="-30" width="4" height="180" fillOpacity="0.5" />
              </g>
            </g>
            <rect width="120" height="120" fill={`url(#${id}-low)`} />
            <path d="M0 70Q50 100 120 74V120H0Z" fill={`url(#${id}-dots)`} opacity="0.55" />
          </g>
        )}
        <use href={shape} fill="none" stroke="#221a3d" strokeWidth={small ? 4.5 : 1.4} strokeLinejoin="round" />
        {small ? null : (
          <>
            <g data-detail="" opacity={initial[initial.length - 1]} fill="none" stroke="#221a3d" strokeLinecap="round">
              <path d={WRAP} strokeOpacity="0.35" strokeWidth="1.3" />
              <path d={KNOT} strokeWidth="1.5" />
            </g>
            {SPARKLE_SIZES.map((r, i) => (
              <g key={r} data-star={r} transform={`translate(${extras[i * 2]} ${extras[i * 2 + 1]}) scale(${r})`}>
                <path d={SPARKLE} fill="#fff" stroke="#221a3d" strokeWidth={1 / r} strokeLinejoin="round" />
              </g>
            ))}
          </>
        )}
      </g>
      {small ? null : <path data-flap="" d={peel.flap} transform="translate(-1.6 -2)" fill="#2a1d55" fillOpacity="0.2" />}
      <path data-flap="" d={peel.flap} fill={small ? "#f4f0ff" : `url(#${id}-back)`} stroke={small ? "#8f82c4" : "#bdb3e0"} strokeWidth={small ? 3 : 0.8} strokeLinejoin="round" />
      {small ? null : (
        <g data-dots="" opacity="0" fill="#231a45">
          {peel.dots.map((dot, i) => (
            <circle key={i} data-dot="" cx={dot.x} cy={dot.y} r="2.7" />
          ))}
        </g>
      )}
      <Eyes small={small} glossy={false} color="#1d1238" />
    </>
  );
}

/* ------------------------------------------------------------------------------------------ LEDs */

const PITCH = 4;
const COLS = 31;
const ROWS = 30;
const COL_MID = 15;
const ROW_MID = 14;
type Face = "open" | "think" | "wink" | "wide";

/** Lights a block of LEDs; rounded blocks dim their corners. Columns and rows count from the face's centre. */
function block(out: Float32Array, col: number, row: number, w: number, h: number, level: number) {
  for (let i = 0; i < w; i++) {
    for (let j = 0; j < h; j++) {
      const corner = w > 2 && h > 2 && (i === 0 || i === w - 1) && (j === 0 || j === h - 1);
      if (corner && w > 3) continue;
      const x = COL_MID + col - (w >> 1) + i;
      const y = ROW_MID + row - (h >> 1) + j;
      if (x >= 0 && x < COLS && y >= 0 && y < ROWS) out[y * COLS + x] = level * (corner ? 0.55 : 1);
    }
  }
}

function paintFace(out: Float32Array, face: Face, turn: number, shut: boolean, dx: number, dy: number) {
  out.fill(0);
  if (face === "think") {
    for (let i = 0; i < 3; i++) block(out, (i - 1) * 4, 0, 3, 3, i === turn ? 1 : 0.38);
    return;
  }
  const flat = shut ? 1 : 0;
  if (face === "wide") {
    block(out, -4 + dx, dy, 5, flat || 5, 1);
    block(out, 4 + dx, dy, 5, flat || 5, 1);
  } else if (face === "wink") {
    block(out, -4 + dx, dy, 3, flat || 3, 1);
    block(out, 3 + dx, dy, 7, 1, 1);
  } else {
    block(out, -3 + dx, dy, 3, flat || 5, 1);
    block(out, 3 + dx, dy, 3, flat || 5, 1);
  }
}

/* ------------------------------------------------------------------------------------- component */

const STEPS: { state: MaterialMascotState; ms: number }[] = [
  { state: "idle", ms: 1000 },
  { state: "thinking", ms: 2000 },
  { state: "idle", ms: 1000 },
  { state: "notify", ms: 2000 },
];
const STATE_WORDS: Record<MaterialMascotState, string> = { idle: "idle", thinking: "thinking", wink: "winking", notify: "has a notification" };
const WINK_MS = 600;
const BUBBLE_ORBIT = 47;
const BUBBLE_PERIOD = 2.4;
const morphEase = cubicBezier(...ease.inOut);

interface Spring {
  x: number;
  v: number;
}

/** One step of a damped spring. Returns true while it is still moving. */
function advance(s: Spring, target: number, config: { stiffness: number; damping: number }, dt: number): boolean {
  s.v += ((target - s.x) * config.stiffness - s.v * config.damping) * dt;
  s.x += s.v * dt;
  if (Math.abs(target - s.x) > 0.001 || Math.abs(s.v) > 0.01) return true;
  s.x = target;
  s.v = 0;
  return false;
}

interface Controller {
  sync(): void;
  press(down: boolean): void;
  kick(): void;
}

/** A small creature for an assistant: one outline and one face, made of jelly, LEDs or sticker foil. */
export function MaterialMascot({
  body,
  defaultBody = "ghost",
  onBodyChange,
  material = "jelly",
  state,
  defaultState = "idle",
  onStateChange,
  size = 160,
  hue = 265,
  gaze = true,
  announce = false,
  label = "Assistant",
  onPoke,
  autoplay = false,
  className,
}: MaterialMascotProps) {
  const [innerBody, setInnerBody] = useState(defaultBody);
  const [innerState, setInnerState] = useState(defaultState);
  const [step, setStep] = useState(0);
  const currentBody = body ?? innerBody;
  const currentState = state ?? innerState;
  const [initial] = useState(() => GEOMETRY[currentBody]);
  const id = `mm${useId().replace(/[^\w-]/g, "")}`;
  const reduceMotion = useReducedMotion();
  const small = size < 48;

  const rootRef = useRef<HTMLSpanElement>(null);
  const controllerRef = useRef<Controller | null>(null);
  const visibleRef = useRef(false);
  const liveRef = useRef({ body: currentBody, state: currentState, hue });
  const callbacksRef = useRef({ onBodyChange, onStateChange });

  useLayoutEffect(() => {
    liveRef.current = { body: currentBody, state: currentState, hue };
    callbacksRef.current = { onBodyChange, onStateChange };
  });

  useEffect(() => {
    if (!autoplay) return;
    let timer = 0;
    const fire = () => {
      if (!visibleRef.current || document.hidden || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        timer = window.setTimeout(fire, 500);
        return;
      }
      const next = (step + 1) % STEPS.length;
      setStep(next);
      setInnerState(STEPS[next].state);
      callbacksRef.current.onStateChange?.(STEPS[next].state);
      if (next === 0) {
        const nextBody = BODIES[(BODIES.indexOf(liveRef.current.body) + 1) % BODIES.length];
        setInnerBody(nextBody);
        callbacksRef.current.onBodyChange?.(nextBody);
      }
    };
    timer = window.setTimeout(fire, STEPS[step].ms);
    return () => window.clearTimeout(timer);
  }, [autoplay, step]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const blob = root?.querySelector<HTMLElement>("[data-blob]");
    const stage = root?.querySelector<HTMLElement>("[data-stage]");
    if (!root || !blob || !stage) return;

    const path = root.querySelector("[data-outline]");
    const keep = root.querySelector("[data-keep]");
    const flaps = root.querySelectorAll("[data-flap]");
    const dotGroup = root.querySelector("[data-dots]");
    const dots = root.querySelectorAll("[data-dot]");
    const stars = root.querySelectorAll("[data-star]");
    const details = root.querySelectorAll("[data-detail]");
    const foil = root.querySelector("[data-foil]");
    const bubbles = root.querySelectorAll<HTMLElement>("[data-bubble]");
    const badge = root.querySelector("[data-badge]");
    const canvas = root.querySelector("canvas");
    const ctx = canvas?.getContext("2d") ?? null;
    const pupil = root.querySelector<SVGElement>("[data-pupil]");

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const big = size >= 48;
    const sways = big && material === "jelly";

    let shownBody = liveRef.current.body;
    let shownState = liveRef.current.state;
    const from = GEOMETRY[shownBody].slice();
    const now = GEOMETRY[shownBody].slice();
    let morph = 1;
    let d = pathOf(now);
    let clip = canvas ? new Path2D(d) : null;
    let geometryDirty = true;
    let lift = -1;

    const peel: Spring = { x: 1, v: 0 };
    const shrink: Spring = { x: 1, v: 0 };
    const split: Spring = { x: 0, v: 0 };
    const poke: Spring = { x: 0, v: 0 };
    const tilt: Spring = { x: 0, v: 0 };
    let pressed = false;
    let pointer = 0;
    let time = 0;
    let last = 0;
    let raf = 0;
    let inView = false;
    let running = false;
    let face: Face = "open";
    let shut = false;
    let faceTimer = 0;

    const levels = new Float32Array(COLS * ROWS);
    const shown = new Float32Array(COLS * ROWS);

    const targets = () => {
      const thinking = liveRef.current.state === "thinking";
      return {
        peel: thinking ? (big ? 1.5 : 1.35) : big ? 1 : 1.1,
        shrink: thinking && sways ? 0.6 : 1,
        split: thinking && sways ? 1 : 0,
      };
    };

    const writeGeometry = () => {
      if (geometryDirty) {
        d = pathOf(now);
        path?.setAttribute("d", d);
        if (canvas) clip = new Path2D(d);
        const extras = OUTLINE_LENGTH + 6;
        stars.forEach((star, i) => star.setAttribute("transform", `translate(${round(now[extras + i * 2])} ${round(now[extras + i * 2 + 1])}) scale(${star.getAttribute("data-star")})`));
        details.forEach((detail) => detail.setAttribute("opacity", String(round(now[now.length - 1]))));
      }
      if (keep && (geometryDirty || lift !== peel.x)) {
        lift = peel.x;
        const next = peelOf(now, lift);
        keep.setAttribute("d", next.keep);
        flaps.forEach((flap) => flap.setAttribute("d", next.flap));
        dots.forEach((dot, i) => {
          dot.setAttribute("cx", String(next.dots[i].x));
          dot.setAttribute("cy", String(next.dots[i].y));
        });
        dotGroup?.setAttribute("opacity", String(round(Math.min(1, Math.max(0, (lift - 1.1) / 0.3)))));
      }
      geometryDirty = false;
    };

    const drawLeds = (dt: number) => {
      if (!canvas || !ctx || !clip || canvas.width === 0) return;
      const still = reduced.matches;
      const look = pupil?.style.translate.split(" ") ?? [];
      const dx = Math.round((Number.parseFloat(look[0] ?? "") || 0) / 2.5);
      const dy = Math.round((Number.parseFloat(look[1] ?? "") || 0) / 2.5);
      paintFace(levels, face, still ? 0 : Math.floor(time / 0.34) % 3, shut, dx, dy);
      const blend = dt > 0 ? Math.min(1, dt * 22) : 1;
      for (let i = 0; i < levels.length; i++) shown[i] += (levels[i] - shown[i]) * blend;

      const scale = canvas.width / 120;
      const tint = liveRef.current.hue;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.save();
      ctx.clip(clip);

      const dot = (col: number, row: number, r: number) => {
        const x = 60 + (col - COL_MID) * PITCH;
        const y = 56 + (row - ROW_MID) * PITCH;
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, Math.PI * 2);
      };

      ctx.globalAlpha = 0.17;
      ctx.fillStyle = "#9d8ad6";
      ctx.beginPath();
      for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) dot(col, row, 1.25);
      ctx.fill();

      if (!still) {
        // A slow band of slightly brighter LEDs travelling down.
        const scan = ((time * 26) % 190) - 30;
        ctx.globalAlpha = 0.16;
        ctx.beginPath();
        for (let row = 0; row < ROWS; row++) {
          if (Math.abs(56 + (row - ROW_MID) * PITCH - scan) > 7) continue;
          for (let col = 0; col < COLS; col++) dot(col, row, 1.3);
        }
        ctx.fill();
      }

      for (let bucket = 1; bucket <= 5; bucket++) {
        for (let pass = 0; pass < 2; pass++) {
          ctx.globalAlpha = (bucket / 5) * (pass === 0 ? 0.22 : 1);
          ctx.fillStyle = pass === 0 ? `hsl(${tint} 100% 68%)` : `hsl(${tint} 100% 93%)`;
          ctx.beginPath();
          for (let i = 0; i < shown.length; i++) {
            if (Math.ceil(shown[i] * 5 - 0.25) !== bucket) continue;
            dot(i % COLS, Math.floor(i / COLS), pass === 0 ? 3.9 : 1.65);
          }
          ctx.fill();
        }
      }
      ctx.restore();
    };

    const render = (dt: number) => {
      writeGeometry();
      const still = reduced.matches;
      const wobble = still ? 0 : Math.sin(morph * Math.PI * 2) * (1 - morph) * 0.16;
      const sway = sways && !still ? Math.sin(time * 1.7) * 2.6 : 0;
      const breath = sways && !still ? Math.sin(time * 3.4) * 0.014 : 0;
      const lean = material === "sticker" ? -5 + tilt.x * 3 : 0;
      const s = shrink.x;
      blob.style.transform = `translateY(${round(-38 * (1 - s))}%) rotate(${round(sway + lean)}deg) scale(${(s * (1 + wobble + poke.x * 0.7 - breath)).toFixed(4)}, ${(s * (1 - wobble - poke.x + breath)).toFixed(4)})`;
      foil?.setAttribute("transform", `translate(${round(tilt.x * 14)} 0)`);
      const angle = still ? 0.35 : (time / BUBBLE_PERIOD) * Math.PI * 2;
      bubbles.forEach((bubble, i) => {
        const a = angle + i * Math.PI;
        const depth = Math.sin(a);
        const reach = BUBBLE_ORBIT * split.x;
        // The bubble is 16% of the box, so 19.2 viewBox units are its own width.
        bubble.style.transform = `translate(${round((Math.cos(a) * reach * 100) / 19.2)}%, ${round((depth * reach * 0.24 * 100) / 19.2)}%) scale(${round(Math.max(0, split.x) * (1 + depth * 0.14))})`;
        bubble.style.opacity = String(round(Math.min(1, Math.max(0, split.x * 1.6))));
        bubble.style.zIndex = depth > 0 ? "20" : "0";
      });
      drawLeds(dt);
    };

    const tick = (stamp: number) => {
      raf = 0;
      if (!running) return;
      const dt = last ? Math.min(1 / 30, (stamp - last) / 1000) : 1 / 60;
      last = stamp;
      time += dt;
      let moving = false;
      if (morph < 1) {
        morph = Math.min(1, morph + dt / duration.slow);
        const k = morphEase(morph);
        const to = GEOMETRY[shownBody];
        for (let i = 0; i < now.length; i++) now[i] = from[i] + (to[i] - from[i]) * k;
        geometryDirty = true;
        moving = true;
      }
      const goal = targets();
      moving = advance(peel, goal.peel, spring.smooth, dt) || moving;
      moving = advance(shrink, goal.shrink, spring.smooth, dt) || moving;
      moving = advance(split, goal.split, spring.smooth, dt) || moving;
      moving = advance(poke, pressed ? 0.16 : 0, spring.bouncy, dt) || moving;
      moving = advance(tilt, pointer, spring.smooth, dt) || moving;
      render(dt);
      // Jelly sways and the LEDs scan for as long as they are on screen; the rest sleeps once settled.
      if (moving || sways || canvas) raf = requestAnimationFrame(tick);
      else last = 0;
    };

    const wake = () => {
      if (running && !raf) raf = requestAnimationFrame(tick);
    };

    /** Jumps everything to where it is heading, for when nothing may animate. */
    const settle = () => {
      morph = 1;
      const to = GEOMETRY[shownBody];
      for (let i = 0; i < now.length; i++) now[i] = to[i];
      geometryDirty = true;
      const goal = targets();
      peel.x = goal.peel;
      shrink.x = goal.shrink;
      split.x = goal.split;
      poke.x = tilt.x = 0;
      peel.v = shrink.v = split.v = poke.v = tilt.v = 0;
      render(0);
    };

    const eyes =
      gaze && pupil
        ? createGaze({
            host: root,
            eyes: Array.from(root.querySelectorAll<SVGElement>("[data-pupil]"), (element) => ({
              pupil: element,
              origin: element.closest("[data-eye]")?.querySelector("[data-origin]") ?? root,
              group: "face",
            })),
            maxOffset: 2.6,
            seed: id,
            onLid: (_, closed) => {
              shut = closed;
              root.toggleAttribute("data-blink", closed);
              wake();
            },
          })
        : null;

    const setFace = (next: Face) => {
      face = next;
      root.dataset.face = next;
      eyes?.lookAt(next === "wide" && badge ? badge : null);
      if (running) wake();
      else drawLeds(0);
    };

    /** Winks first, then opens wide at the badge. */
    const enterState = () => {
      window.clearTimeout(faceTimer);
      const next = liveRef.current.state;
      if (next === "idle") setFace("open");
      else if (next === "thinking") {
        setFace("think");
        eyes?.blink(undefined, 420);
      } else if (next === "wink") setFace("wink");
      else if (reduced.matches) setFace("wide");
      else {
        setFace("wink");
        faceTimer = window.setTimeout(() => setFace("wide"), WINK_MS);
      }
    };

    const sync = () => {
      const bodyChanged = liveRef.current.body !== shownBody;
      const stateChanged = liveRef.current.state !== shownState;
      if (bodyChanged) {
        for (let i = 0; i < now.length; i++) from[i] = now[i];
        shownBody = liveRef.current.body;
        morph = 0;
      }
      if (stateChanged) {
        shownState = liveRef.current.state;
        enterState();
      }
      if (running) wake();
      else {
        settle();
        if (reduced.matches && (bodyChanged || stateChanged)) stage.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: duration.base * 1000 });
      }
    };

    const update = () => {
      visibleRef.current = inView;
      const run = inView && !document.hidden && !reduced.matches;
      if (run === running) return;
      running = run;
      if (run) wake();
      else {
        cancelAnimationFrame(raf);
        raf = 0;
        last = 0;
        pressed = false;
        settle();
      }
    };

    const onMotionPreference = () => {
      enterState();
      update();
      if (!running) settle();
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!running || event.pointerType === "touch") return;
      const rect = root.getBoundingClientRect();
      pointer = Math.max(-1, Math.min(1, (event.clientX - rect.left - rect.width / 2) / 320));
      wake();
    };

    const resize = new ResizeObserver(() => {
      if (canvas) {
        const pixels = Math.round(root.clientWidth * Math.min(2, window.devicePixelRatio || 1));
        if (pixels !== canvas.width || pixels !== canvas.height) canvas.width = canvas.height = pixels;
      }
      if (running) wake();
      else render(0);
    });
    const intersection = new IntersectionObserver((entries) => {
      inView = entries[entries.length - 1]?.isIntersecting ?? true;
      update();
    });

    controllerRef.current = {
      sync,
      press(down) {
        pressed = down;
        wake();
      },
      kick() {
        if (!running) return;
        poke.v += 2.2;
        wake();
      },
    };

    enterState();
    settle();
    resize.observe(root);
    intersection.observe(root);
    document.addEventListener("visibilitychange", update);
    reduced.addEventListener("change", onMotionPreference);
    if (big && material === "sticker") window.addEventListener("pointermove", onPointerMove, { passive: true });

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      window.clearTimeout(faceTimer);
      resize.disconnect();
      intersection.disconnect();
      document.removeEventListener("visibilitychange", update);
      reduced.removeEventListener("change", onMotionPreference);
      window.removeEventListener("pointermove", onPointerMove);
      eyes?.dispose();
      controllerRef.current = null;
    };
  }, [material, size, gaze, id]);

  useLayoutEffect(() => {
    controllerRef.current?.sync();
  }, [currentBody, currentState, hue]);

  const name = `${label}, ${STATE_WORDS[currentState]}`;
  const notify = currentState === "notify";
  /* The small drawing is cropped tighter so the body fills more of its box. */
  const view = small ? { min: 5, span: 110 } : { min: 0, span: 120 };
  const place = (value: number) => `${((value - view.min) / view.span) * 100}%`;
  const drawing = { id, hue, initial, small };

  const art = (
    <span data-stage="" aria-hidden="true" className="absolute inset-0 isolate block">
      {material === "jelly" && !small
        ? [0, 1].map((i) => (
            <span
              key={i}
              data-bubble=""
              className="pointer-events-none absolute top-[42%] left-[42%] block size-[16%] rounded-full opacity-0"
              style={{
                background: `radial-gradient(circle at 33% 28%, #fff 0 7%, hsl(${hue} 100% 87%) 16%, hsl(${hue + 6} 100% 71%) 46%, hsl(${hue + 28} 85% 65%) 74%, hsl(${hue - 6} 65% 52%) 100%)`,
                boxShadow: `inset 0 0 0 1px hsl(${hue} 70% 52% / 0.55), inset -2px -3px 6px hsl(${hue + 40} 100% 85% / 0.6)`,
              }}
            />
          ))
        : null}
      <span key={`${material}-${small}`} data-blob="" className={cn("absolute inset-0 z-10 block origin-[50%_88%]", !small && "will-change-transform")}>
        <svg viewBox={`${view.min} ${view.min} ${view.span} ${view.span}`} className="absolute inset-0 block size-full overflow-visible" focusable="false">
          {material === "jelly" ? <Jelly {...drawing} /> : material === "matrix" ? <Matrix {...drawing} /> : <Sticker {...drawing} />}
        </svg>
        {material === "matrix" && !small ? <canvas className="pointer-events-none absolute inset-0 size-full" /> : null}
      </span>
      <motion.span
        data-badge=""
        className="pointer-events-none absolute z-30 block -translate-x-1/2 -translate-y-1/2"
        style={{ left: place(97), top: place(26), width: small ? "24%" : "14%", aspectRatio: 1 }}
        initial={false}
        animate={{ scale: notify ? 1 : 0, opacity: notify ? 1 : 0 }}
        transition={reduceMotion ? { duration: 0 } : spring.bouncy}
      >
        {material === "jelly" ? (
          <span className="block size-full rounded-full bg-[radial-gradient(circle_at_35%_30%,#e2f8ff_0_8%,#48b4ff_42%,#2457e6_100%)] shadow-[0_2px_8px_rgb(72_180_255/0.5)]" />
        ) : material === "sticker" ? (
          <svg viewBox="-12 -12 24 24" className="block size-full">
            <circle r="9.6" fill="#1f7ae8" stroke="#fff" strokeWidth="3" />
            <path d="M-4.5 0H4.5M0 -4.5V4.5" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
          </svg>
        ) : (
          <svg viewBox="-8 -8 16 16" className="block size-full drop-shadow-[0_0_3px_#45b8ff]">
            {[-2, -1, 0, 1, 2].map((i) =>
              [-2, -1, 0, 1, 2].map((j) => {
                const ring = Math.abs(i) + Math.abs(j);
                return ring > 2 ? null : <circle key={`${i}:${j}`} cx={i * 3} cy={j * 3} r="1.35" fill={ring < 2 ? "#cdf3ff" : "#2aa7f5"} />;
              }),
            )}
          </svg>
        )}
      </motion.span>
    </span>
  );

  return (
    <span
      ref={rootRef}
      data-state={currentState}
      data-shape={currentBody}
      className={cn(
        "group/mm relative inline-block aspect-square max-w-full shrink-0 align-middle [--mm-rim-mid:#3d3260] [--mm-rim:#8d7cc0] dark:[--mm-rim-mid:#5b4a8c] dark:[--mm-rim:#cbbcff]",
        className,
      )}
      style={{ width: size }}
    >
      {onPoke ? (
        <button
          type="button"
          aria-label={`Poke ${name}`}
          className="absolute inset-0 block cursor-pointer touch-manipulation rounded-3xl outline-none before:absolute before:top-1/2 before:left-1/2 before:size-11 before:-translate-x-1/2 before:-translate-y-1/2 focus-visible:ring-2 focus-visible:ring-ring"
          onPointerDown={() => controllerRef.current?.press(true)}
          onPointerUp={() => controllerRef.current?.press(false)}
          onPointerLeave={() => controllerRef.current?.press(false)}
          onPointerCancel={() => controllerRef.current?.press(false)}
          onClick={() => {
            controllerRef.current?.kick();
            onPoke();
          }}
        >
          {art}
        </button>
      ) : (
        <span role="img" aria-label={name} className="absolute inset-0 block">
          {art}
        </span>
      )}
      <span role="status" className="sr-only">
        {announce ? name : ""}
      </span>
    </span>
  );
}
