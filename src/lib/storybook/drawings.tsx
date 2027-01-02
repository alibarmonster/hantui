"use client";

import { useId } from "react";
import { motion, type Variants } from "motion/react";
import type { MeadowSceneId } from "@/lib/meadow";
import { duration, ease } from "@/lib/motion";

/**
 * Drawings shared by Storybook Sections: one small hover event per painted scene, the onlooker who
 * stands in the corner of the forest banner, and the little plane that crosses the footer.
 *
 * Scene events are drawn in the scenes' own 1024 x 640 coordinates. They answer to the variant
 * names `rest` and `event`, so any motion ancestor can start them.
 */

const BACK: Variants = {
  rest: { opacity: 0, x: 0, y: 0, transition: { duration: duration.base, ease: ease.out } },
};

function flight(dx: number, dy: number, seconds: number, delay = 0): Variants {
  return {
    ...BACK,
    event: {
      opacity: [0, 1, 1, 0],
      x: [0, dx * 0.34, dx * 0.7, dx],
      y: [0, dy * 0.5, dy * 0.68, dy],
      transition: { duration: seconds, delay, ease: "linear" },
    },
  };
}

const GLIDE = (dx: number): Variants => ({
  ...BACK,
  event: { opacity: 1, x: dx, y: 0, transition: { x: { duration: 3.2, ease: ease.out }, opacity: { duration: duration.slow } } },
});

const LIGHT: Variants = {
  rest: { opacity: 0, transition: { duration: duration.base } },
  event: { opacity: 1, transition: { duration: duration.slow, ease: ease.out } },
};

function Birds() {
  return (
    <>
      {[
        [318, 236, 1, 0],
        [290, 258, 0.72, 0.16],
        [352, 262, 0.6, 0.28],
      ].map(([x, y, k, delay]) => (
        <motion.g key={x} variants={flight(220, -62, 2.8, delay)}>
          <path
            d={`M ${x - 22 * k} ${y - 4 * k} Q ${x - 10 * k} ${y - 16 * k} ${x} ${y} Q ${x + 10 * k} ${y - 16 * k} ${x + 22 * k} ${y - 4 * k}`}
            fill="none"
            stroke="#123a5e"
            strokeWidth={4.5 * k}
            strokeLinecap="round"
          />
        </motion.g>
      ))}
    </>
  );
}

function SailBoat() {
  return (
    <motion.g variants={GLIDE(132)}>
      <path d="M 238 356 h 66 l -12 15 h -42 Z" fill="#c73f31" />
      <path d="M 270 354 V 296" stroke="#5b3a2c" strokeWidth="3" />
      <path d="M 267 299 L 267 350 L 232 350 Z" fill="#fff7e6" />
      <path d="M 274 308 L 274 350 L 300 350 Z" fill="#ffd27d" />
      <path d="M 196 372 h 38 M 206 381 h 58 M 180 362 h 24" stroke="#d9fbff" strokeWidth="3" strokeLinecap="round" />
    </motion.g>
  );
}

const BUTTERFLIES = [
  { x: 690, y: 392, color: "#ffd23f", drift: 54, delay: 0 },
  { x: 782, y: 404, color: "#fff4dc", drift: -46, delay: 0.24 },
  { x: 868, y: 430, color: "#ff8f5c", drift: 40, delay: 0.46 },
  { x: 742, y: 418, color: "#fff4dc", drift: -58, delay: 0.62 },
] as const;

function Butterflies() {
  return (
    <>
      {BUTTERFLIES.map(({ x, y, color, drift, delay }) => (
        <motion.g key={x} variants={flight(drift, -132, 2.6, delay)}>
          <path
            d={`M ${x} ${y} c -20 -20 -22 2 0 0 c 20 -20 22 2 0 0 c -14 4 -10 16 0 0 c 14 4 10 16 0 0 Z`}
            fill={color}
            stroke="#3a2140"
            strokeWidth="1.4"
          />
        </motion.g>
      ))}
    </>
  );
}

function CabinLight({ glow }: { glow: string }) {
  return (
    <motion.g variants={LIGHT}>
      <circle cx="601" cy="595" r="46" fill={`url(#${glow})`} />
      <rect x="592" y="588" width="19" height="15" fill="#ffe08a" />
      <path d="M 601.5 588 v 15 M 592 595.5 h 19" stroke="#8a5426" strokeWidth="1.8" />
      <circle cx="642" cy="532" r="7" fill="#e8f2e6" opacity="0.6" />
      <circle cx="652" cy="514" r="10" fill="#e8f2e6" opacity="0.42" />
      <circle cx="668" cy="493" r="13" fill="#e8f2e6" opacity="0.26" />
    </motion.g>
  );
}

function ShoreLights({ glow }: { glow: string }) {
  return (
    <motion.g variants={LIGHT}>
      <circle cx="210" cy="376" r="44" fill={`url(#${glow})`} />
      <circle cx="535" cy="447" r="58" fill={`url(#${glow})`} />
      <rect x="204" y="369" width="13" height="13" fill="#fff0b8" />
      <rect x="529" y="440" width="12" height="15" rx="3" fill="#fff3c2" />
      <path d="M 204 398 h 14 M 201 412 h 20 M 516 534 h 40 M 508 552 h 30 M 526 568 h 22" stroke="#ffd774" strokeWidth="3.5" strokeLinecap="round" />
    </motion.g>
  );
}

function RowBoat() {
  return (
    <motion.g variants={GLIDE(168)}>
      <path d="M 250 342 L 96 318 M 250 350 L 106 372" stroke="#bff2ee" strokeWidth="4" strokeLinecap="round" opacity="0.6" />
      <path d="M 244 336 C 276 326 312 332 330 346 C 312 360 276 366 244 356 Z" fill="#fff1d6" />
      <path d="M 256 340 C 280 334 304 338 318 346 C 304 354 280 358 256 352 Z" fill="#c9553d" />
      <circle cx="280" cy="346" r="7" fill="#f2b03d" />
      <path d="M 288 346 L 300 316 M 288 346 L 300 376" stroke="#f4d7a1" strokeWidth="3.5" strokeLinecap="round" />
    </motion.g>
  );
}

export interface SceneEventProps {
  /** Scene whose small hover event is drawn: birds, a boat, butterflies or a light in a window. */
  scene: MeadowSceneId;
}

/** The one small thing that happens in a scene while a motion ancestor shows the `event` variant. */
export function SceneEvent({ scene }: SceneEventProps) {
  const glow = `storybook-glow-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <>
      <defs>
        <radialGradient id={glow}>
          <stop offset="0" stopColor="#ffe9a6" stopOpacity="0.95" />
          <stop offset="0.5" stopColor="#ffc25e" stopOpacity="0.4" />
          <stop offset="1" stopColor="#ff9f45" stopOpacity="0" />
        </radialGradient>
      </defs>
      {scene === "meadow" ? <Birds /> : null}
      {scene === "coast" ? <SailBoat /> : null}
      {scene === "flowers" ? <Butterflies /> : null}
      {scene === "forest" ? <CabinLight glow={glow} /> : null}
      {scene === "evening" ? <ShoreLights glow={glow} /> : null}
      {scene === "harbor" ? <RowBoat /> : null}
    </>
  );
}

export interface OnlookerProps {
  /** Extra classes that size and place the drawing. */
  className?: string;
}

/** A small walker seen from behind, in a mustard coat with a pack and a stick, taking in the view. */
export function Onlooker({ className }: OnlookerProps) {
  return (
    <svg viewBox="0 0 132 168" aria-hidden="true" className={className}>
      {/* knoll */}
      <path d="M 0 168 C 14 140 44 132 70 134 C 100 136 122 148 132 162 L 132 168 Z" fill="#0b4a34" />
      <path d="M 14 152 q 4 -12 7 0 q 3 -16 7 0 q 4 -10 6 0 M 100 152 q 3 -12 6 0 q 4 -16 7 0 q 3 -9 6 0" fill="#1f7a4d" />
      {/* walking stick */}
      <path d="M 27 66 L 21 146" stroke="#8a5a34" strokeWidth="4" strokeLinecap="round" />
      {/* legs and boots */}
      <path d="M 53 118 L 52 142 M 76 118 L 79 142" stroke="#20304f" strokeWidth="11" strokeLinecap="round" />
      <path d="M 44 146 h 15 M 73 146 h 15" stroke="#5a2f22" strokeWidth="8" strokeLinecap="round" />
      {/* coat */}
      <path d="M 44 70 C 48 60 80 60 85 70 L 94 124 C 76 131 52 131 36 124 Z" fill="#eaa62c" />
      <path d="M 72 63 C 80 64 83 66 85 70 L 94 124 C 88 127 82 128 76 129 Z" fill="#c9831c" />
      {/* arm reaching to the stick */}
      <path d="M 47 72 C 36 80 30 88 27 96" stroke="#eaa62c" strokeWidth="11" strokeLinecap="round" fill="none" />
      <circle cx="26" cy="97" r="5.5" fill="#c98a63" />
      <path d="M 83 74 C 90 86 92 96 91 106" stroke="#c9831c" strokeWidth="10" strokeLinecap="round" fill="none" />
      {/* pack */}
      <path d="M 51 74 C 55 68 75 68 79 74 L 80 107 C 72 112 58 112 50 107 Z" fill="#1f6f86" />
      <path d="M 52 88 C 60 92 70 92 78 88" stroke="#0f4a5e" strokeWidth="3" fill="none" />
      <rect x="61" y="86" width="8" height="10" rx="2" fill="#f3d59a" />
      {/* scarf, ears, hair */}
      <path d="M 50 62 C 58 70 72 70 80 62 L 78 55 L 52 55 Z" fill="#d6483a" />
      <path d="M 77 66 C 86 72 90 82 86 88 L 80 78 Z" fill="#b8372e" />
      <circle cx="48" cy="44" r="4.5" fill="#c98a63" />
      <circle cx="81" cy="44" r="4.5" fill="#c98a63" />
      <path d="M 48 42 C 46 16 84 16 81 42 C 80 55 74 60 65 60 C 55 60 49 55 48 42 Z" fill="#2a1c28" />
      <circle cx="66" cy="20" r="9" fill="#2a1c28" />
      <path d="M 55 30 C 60 24 70 23 75 28" stroke="#6a4a63" strokeWidth="3" strokeLinecap="round" fill="none" />
    </svg>
  );
}

const PLANE_BODY =
  "M 36 0 C 34 -5 26 -6.5 14 -6.5 L 8 -6.5 L -2 -38 C -3 -41 -12 -41 -13 -38 L -11 -6 L -26 -4.5 L -33 -16 C -34 -18 -40 -18 -40 -15 L -38 -3 C -40 -2 -40 2 -38 3 L -40 15 C -40 18 -34 18 -33 16 L -26 4.5 L -11 6 L -13 38 C -12 41 -3 41 -2 38 L 8 6.5 L 14 6.5 C 26 6.5 34 5 36 0 Z";

/** A little two-seater seen from above, nose to the right, centered on its origin. */
export function PlaneArt() {
  return (
    <>
      <path d={PLANE_BODY} transform="translate(-12 30) scale(0.92)" fill="#01222a" opacity="0.34" />
      <path d={PLANE_BODY} fill="#fdf6e8" />
      <path d="M 14 0 L -26 0 L -38 3 L -40 15 C -40 18 -34 18 -33 16 L -26 4.5 L -11 6 L -13 38 C -12 41 -3 41 -2 38 L 8 6.5 L 14 6.5 C 26 6.5 34 5 36 0 Z" fill="#d9d3c6" opacity="0.7" />
      <path d="M -4.6 -30 L -11.8 -30 L -11.4 -23 L -2.4 -23 Z M -4.6 30 L -11.8 30 L -11.4 23 L -2.4 23 Z" fill="#e4583f" />
      <path d="M -33.4 -14 h -5.6 l 0.6 4 h 7.4 Z M -33.4 14 h -5.6 l 0.6 -4 h 7.4 Z" fill="#e4583f" />
      <path d="M 25 -5 C 30 -4.4 33 -2.6 36 0 C 33 2.6 30 4.4 25 5 Z" fill="#e4583f" />
      <ellipse cx="10" cy="0" rx="7" ry="3.8" fill="#1d4d63" />
      <ellipse cx="38" cy="0" rx="1.8" ry="12" fill="#fdf6e8" opacity="0.6" />
    </>
  );
}
