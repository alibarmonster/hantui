"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "motion/react";
import { ArrowUpRight } from "lucide-react";
import { duration, ease } from "@/lib/motion";
import { paperGrain } from "@/lib/paper-grain";
import { createRandom } from "@/lib/random";
import { cn } from "@/lib/utils";

/** Built-in illustrated scenes that sit inside the postage stamp window. */
export type PostageWindowSceneName = "wing" | "terminal" | "bloom";

/** Top-left eyebrow link shown above the headline. */
export interface PostageWindowEyebrow {
  /** Small caps label text for the link. */
  label: string;
  /** Destination URL for the link. */
  href: string;
}

/** Rubber postal cancellation stamp stamped on click. */
export interface PostageWindowPostmark {
  /** Upper curved text inside the circular postmark ring. */
  top: string;
  /** Lower curved text inside the circular postmark ring. */
  bottom: string;
  /** Center date line between the two horizontal rules. */
  date: string;
}

/** Three-hue palette override: one bright, one mid and one dark hue. */
export interface PostageWindowPalette {
  /** Bright hue for the stamp paper border, eyebrow link and bright scene accents. */
  bright?: string;
  /** Mid hue for the hero atmospheric glow and mid-tone accents. */
  mid?: string;
  /** Dark hue for the hero ground gradient and dark ink on the stamp. */
  dark?: string;
}

export interface PostageStampProps {
  /** Built-in scene name (`"wing"`, `"terminal"`, `"bloom"`) or custom artwork rendered inside the window. @default "wing" */
  scene?: PostageWindowSceneName | ReactNode;
  /** Small vertical serial number printed along the stamp's right paper margin. @default "NB-4082" */
  serial?: string;
  /** Optional bright, mid and dark color overrides. */
  palette?: PostageWindowPalette;
  /** Copy inside the circular postmark stamped on click. @default { top: "NIMBRA POST", bottom: "AIR MAIL", date: "14 OCT 26" } */
  postmark?: PostageWindowPostmark;
  /** Enable pointer 3D tilt (and scroll-linked tilt on touch devices) plus layered window parallax. @default true */
  tilt?: boolean;
  /** Allow dragging the stamp inside its container and moving it with arrow keys. @default true */
  movable?: boolean;
  /** Allow continuous ambient motion (cloud drift, wing flex, passing jet and spinning medallions). @default true */
  drift?: boolean;
  /** Resting rotation angle of the stamp in degrees. @default -6 */
  rotation?: number;
  /** Controlled postmark state (`true` shows the rubber postmark and cancel lines). */
  postmarked?: boolean;
  /** Initial postmark state when uncontrolled. @default false */
  defaultPostmarked?: boolean;
  /** Called when the user clicks or activates the stamp to postmark it. */
  onPostmarkedChange?: (postmarked: boolean) => void;
  /** Container element used to track pointer tilt and clamp dragging; defaults to the stamp's parent element. */
  boundsRef?: RefObject<HTMLElement | null>;
  /** Classes for the stamp outer wrapper. */
  className?: string;
}

export interface PostageWindowHeroProps extends Omit<ComponentProps<"section">, "children" | "title"> {
  /** Small caps link with a northeast arrow above the headline. Pass `null` to omit it. @default { label: "Start a notebook", href: "#notebook" } */
  eyebrow?: PostageWindowEyebrow | null;
  /** Two-line hero headline. @default "Send yourself / somewhere." */
  title?: ReactNode;
  /** Heading element rendered for `title`. @default "h1" */
  as?: "h1" | "h2" | "h3";
  /** Scene displayed inside the postage stamp window, or custom artwork. @default "wing" */
  scene?: PostageWindowSceneName | ReactNode;
  /** Brand mark and name placed in the bottom-left corner. @default Nimbra lockup */
  brand?: ReactNode;
  /** Short tagline placed in the bottom-right corner. @default "Field notes for the road." */
  tagline?: ReactNode;
  /** Small vertical serial number on the stamp edge. @default "NB-4082" */
  serial?: string;
  /** Optional bright, mid and dark hue overrides for the hero and stamp. */
  palette?: PostageWindowPalette;
  /** Copy inside the round postmark stamped on click. @default { top: "NIMBRA POST", bottom: "AIR MAIL", date: "14 OCT 26" } */
  postmark?: PostageWindowPostmark;
  /** Enable pointer/scroll 3D tilt and multi-layer window parallax. @default true */
  tilt?: boolean;
  /** Allow dragging the stamp across the hero and moving it with arrow keys. @default true */
  movable?: boolean;
  /** Allow ambient motion inside the window (clouds, wing flex, jet, medallions). @default true */
  drift?: boolean;
  /** Expand the stamp window smoothly until its scene fills the hero as the section scrolls. @default false */
  expandOnScroll?: boolean;
  /** Optional scroll container ref when `expandOnScroll` runs inside a scrollable box instead of the window. */
  scrollContainer?: RefObject<HTMLElement | null>;
  /** Controlled postmark state. */
  postmarked?: boolean;
  /** Initial postmark state when uncontrolled. @default false */
  defaultPostmarked?: boolean;
  /** Called when the stamp is postmarked. */
  onPostmarkedChange?: (postmarked: boolean) => void;
  /** Classes for the root `<section>` element. */
  className?: string;
}

/* -------------------------------------------------------------------------- geometry & palettes */

const STAMP_W = 380;
const STAMP_H = 420;
const PERF_R = 8.5;
const CLOUD_TILE = 420;
const MAX_TILT_DEG = 10;
const DRAG_THRESHOLD_PX = 5;
const TOUCH_HOLD_MS = 150;
const KEY_STEP_PX = 20;

const DEFAULT_EYEBROW: PostageWindowEyebrow = { label: "Start a notebook", href: "#notebook" };
const DEFAULT_POSTMARK: PostageWindowPostmark = { top: "NIMBRA POST", bottom: "AIR MAIL", date: "14 OCT 26" };

interface ResolvedPalette {
  groundFrom: string;
  groundMid: string;
  groundTo: string;
  glow: string;
  paperFrom: string;
  paperTo: string;
  accent: string;
  ink: string;
  text: string;
  muted: string;
}

const SCENE_PALETTES: Record<PostageWindowSceneName, ResolvedPalette> = {
  wing: { groundFrom: "#182406", groundMid: "#22330a", groundTo: "#131d05", glow: "#466318", paperFrom: "#e2fa4c", paperTo: "#cbe625", accent: "#d8f238", ink: "#162205", text: "#f5f7ee", muted: "#dce3ca" },
  terminal: { groundFrom: "#10163b", groundMid: "#192259", groundTo: "#0c102d", glow: "#3b4ec7", paperFrom: "#b8edff", paperTo: "#8fdaf7", accent: "#a6e7ff", ink: "#0f1436", text: "#f4f7ff", muted: "#d4defc" },
  bloom: { groundFrom: "#28081d", groundMid: "#3e0e2e", groundTo: "#1e0515", glow: "#782458", paperFrom: "#ffd5c7", paperTo: "#f7b59e", accent: "#ffcab8", ink: "#26071b", text: "#fdf5f2", muted: "#edd4dd" },
};

function builtInScene(scene: PostageWindowSceneName | ReactNode): PostageWindowSceneName | null {
  return scene === "wing" ? "wing" : scene === "terminal" ? "terminal" : scene === "bloom" ? "bloom" : null;
}

function resolvePalette(scene: PostageWindowSceneName | ReactNode, custom?: PostageWindowPalette): ResolvedPalette {
  const key = builtInScene(scene) ?? "wing";
  const base = SCENE_PALETTES[key];
  if (!custom) return base;
  return {
    groundFrom: custom.dark ?? base.groundFrom,
    groundMid: custom.dark ? `color-mix(in srgb, ${custom.dark} 82%, ${custom.mid ?? "#ffffff"} 18%)` : base.groundMid,
    groundTo: custom.dark ? `color-mix(in srgb, ${custom.dark} 88%, #000000 12%)` : base.groundTo,
    glow: custom.mid ?? base.glow,
    paperFrom: custom.bright ?? base.paperFrom,
    paperTo: custom.bright ? `color-mix(in srgb, ${custom.bright} 88%, #000000 12%)` : base.paperTo,
    accent: custom.bright ?? base.accent,
    ink: custom.dark ?? base.ink,
    text: base.text,
    muted: base.muted,
  };
}

/** Exact postage-stamp perforation mask: 9 notches on top/bottom, 10 on left/right (pitch 40, r 8.5). */
const PERFORATION_MASK_URI = (() => {
  const p = ["M 0 0"];
  for (let x = 30; x <= 350; x += 40) p.push(`L ${x - PERF_R} 0 A ${PERF_R} ${PERF_R} 0 0 0 ${x + PERF_R} 0`);
  p.push(`L ${STAMP_W} 0`);
  for (let y = 30; y <= 390; y += 40) p.push(`L ${STAMP_W} ${y - PERF_R} A ${PERF_R} ${PERF_R} 0 0 0 ${STAMP_W} ${y + PERF_R}`);
  p.push(`L ${STAMP_W} ${STAMP_H}`);
  for (let x = 350; x >= 30; x -= 40) p.push(`L ${x + PERF_R} ${STAMP_H} A ${PERF_R} ${PERF_R} 0 0 0 ${x - PERF_R} ${STAMP_H}`);
  p.push(`L 0 ${STAMP_H}`);
  for (let y = 390; y >= 30; y -= 40) p.push(`L 0 ${y + PERF_R} A ${PERF_R} ${PERF_R} 0 0 0 0 ${y - PERF_R}`);
  p.push("Z");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${STAMP_W} ${STAMP_H}" preserveAspectRatio="none"><path fill="#000" d="${p.join(" ")}"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
})();

const round = (value: number) => Math.round(value * 100) / 100;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const HERO_GRAIN = paperGrain({ seed: "postage-window-hero", scale: 1.15, opacity: 0.085 });
const STAMP_GRAIN = paperGrain({ seed: "postage-stamp-paper", scale: 1, opacity: 0.06 });

/* -------------------------------------------------------------------------- vector scenes */

interface SceneSvgProps {
  uid: string;
  accent: string;
  ink: string;
  onLayerRef?: (index: number, node: SVGGElement | null) => void;
  onMotionRef?: (index: number, node: SVGGElement | null) => void;
  preserveAspectRatio?: string;
}

const WING_FAR_CLOUDS = (
  <>
    <path d="M0 224 C16 202 48 198 68 216 C82 198 108 200 122 218 C142 194 182 192 204 218 C220 202 248 202 264 220 C286 196 330 194 356 218 C374 202 402 204 420 224 L420 404 L0 404 Z" fill="#c1cbff" />
    <path d="M0 248 C22 232 52 234 74 248 C98 226 134 228 158 246 C186 228 220 230 246 248 C274 226 314 228 342 248 C368 234 398 234 420 248 L420 404 L0 404 Z" fill="#95a2f0" />
  </>
);
const WING_MID_CLOUDS = (
  <>
    <path d="M0 256 C16 226 52 220 76 244 C92 224 124 222 142 246 C164 216 208 214 234 242 C250 226 278 228 294 248 C316 218 360 218 384 246 C398 234 410 238 420 256 L420 404 L0 404 Z" fill="#ffffff" />
    <path d="M0 282 C20 264 50 264 72 280 C94 256 130 256 154 276 C178 258 212 260 236 280 C262 258 298 260 324 278 C350 262 390 264 420 282 L420 404 L0 404 Z" fill="#cdd6ff" />
    <path d="M0 304 C26 290 58 292 84 306 C112 286 150 288 178 306 C206 288 246 290 274 308 C304 288 344 290 374 306 C392 296 408 296 420 304 L420 404 L0 404 Z" fill="#909ef0" />
  </>
);
const WING_NEAR_CLOUDS = (
  <>
    <path d="M0 314 C20 284 62 280 90 308 C108 292 136 292 152 312 C178 278 230 276 260 310 C278 294 308 296 326 316 C352 284 396 284 420 314 L420 404 L0 404 Z" fill="#ffffff" />
    <path d="M0 338 C28 316 66 318 96 338 C126 316 168 318 198 338 C228 316 270 318 302 340 C334 316 386 316 420 338 L420 404 L0 404 Z" fill="#b7c3ff" />
    <path d="M0 360 C34 340 80 342 116 362 C152 340 202 342 238 362 C276 342 326 344 364 362 C386 350 406 350 420 360 L420 404 L0 404 Z" fill="#6876df" />
  </>
);

const TERMINAL_PIERS = [-14, 36, 86, 222, 272, 322];
const CHECKER_MID: [number, number, number, number][] = [
  [-48, -48, 128, 96], [208, -48, 160, 84], [80, 48, 128, 88], [-48, 136, 128, 88],
  [208, 136, 160, 88], [80, 224, 128, 88], [-48, 312, 128, 92], [208, 312, 160, 92],
];
const PETAL_BACK = [-12, 92, 196, 300];
const PETAL_FRONT = [40, 144, 248];
const PETAL_ALL = [-12, 40, 92, 144, 196, 248, 300];
const PETAL_PATH = "M0 0 C-16 -24 -20 -56 0 -65 C20 -56 16 -24 0 0 Z";
const PETAL_PATH_FRONT = "M0 0 C-17 -24 -21 -56 0 -64 C21 -56 17 -24 0 0 Z";

function GlassEmblem({ accent, ink }: { accent: string; ink: string }) {
  return (
    <g transform="translate(264 20)">
      <rect width="36" height="36" rx="8" fill={accent} />
      <path d="M9.5 23.5 H26.5 C27.8 23.5 28.8 22.4 28.6 21.1 C28.3 19.3 26.8 18 25 18 C24.6 14.3 21.5 11.5 17.7 11.5 C14.5 11.5 11.7 13.6 10.7 16.6 C8.7 16.9 7.2 18.6 7.4 20.8 C7.5 22.3 8.4 23.5 9.5 23.5 Z" fill={ink} />
      <circle cx="17.8" cy="18.2" r="2.2" fill={accent} />
    </g>
  );
}

function WingScene({ uid, accent, ink, onLayerRef, onMotionRef, preserveAspectRatio = "xMidYMid slice" }: SceneSvgProps) {
  return (
    <svg viewBox="0 0 320 356" preserveAspectRatio={preserveAspectRatio} aria-hidden="true" className="block size-full">
      <defs>
        <linearGradient id={`${uid}-w-sky`} x1="0.25" y1="0" x2="0.75" y2="1"><stop offset="0%" stopColor="#313ec8" /><stop offset="46%" stopColor="#5868f2" /><stop offset="84%" stopColor="#8b99ff" /><stop offset="100%" stopColor="#aeb9ff" /></linearGradient>
        <radialGradient id={`${uid}-w-sun`} cx="0.16" cy="0.14" r="0.62"><stop offset="0%" stopColor="#d7e1ff" stopOpacity="0.44" /><stop offset="50%" stopColor="#8b9bff" stopOpacity="0.12" /><stop offset="100%" stopColor="#5868f2" stopOpacity="0" /></radialGradient>
        <linearGradient id={`${uid}-w-ct`} x1="0" y1="0.5" x2="1" y2="0"><stop offset="0%" stopColor="#ffffff" stopOpacity="0" /><stop offset="60%" stopColor="#ffffff" stopOpacity="0.52" /><stop offset="100%" stopColor="#ffffff" stopOpacity="0.92" /></linearGradient>
        <linearGradient id={`${uid}-w-deck`} x1="0.05" y1="0.3" x2="0.95" y2="0.7"><stop offset="0%" stopColor="#ffffff" /><stop offset="62%" stopColor="#f3f6ff" /><stop offset="100%" stopColor="#d7e0ff" /></linearGradient>
        <linearGradient id={`${uid}-w-belly`} x1="0" y1="0" x2="1" y2="0.4"><stop offset="0%" stopColor="#1e2469" /><stop offset="55%" stopColor="#333c96" /><stop offset="100%" stopColor="#5562cc" /></linearGradient>
        <linearGradient id={`${uid}-w-tip`} x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0%" stopColor={accent} /><stop offset="100%" stopColor={`color-mix(in srgb, ${accent} 82%, #1b2908)`} /></linearGradient>
        <linearGradient id={`${uid}-w-top`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#101540" stopOpacity="0.32" /><stop offset="100%" stopColor="#101540" stopOpacity="0" /></linearGradient>
      </defs>
      <g ref={(n) => onLayerRef?.(0, n)}>
        <rect x="-48" y="-48" width="416" height="452" fill={`url(#${uid}-w-sky)`} />
        <rect x="-48" y="-48" width="416" height="452" fill={`url(#${uid}-w-sun)`} />
      </g>
      <g ref={(n) => onLayerRef?.(1, n)}>
        <path d="M-40 76 C 48 64 138 46 228 24 L 229 26.8 C 140 50 50 70 -40 83 Z" fill={`url(#${uid}-w-ct)`} opacity="0.78" />
        <path d="M-28 96 C 42 88 106 76 174 62 L 175 64 C 108 79 44 92 -28 101 Z" fill={`url(#${uid}-w-ct)`} opacity="0.46" />
        <path d="M74 116 C 154 106 238 92 332 72 L 333 73.8 C 239 95 155 110 74 120 Z" fill={`url(#${uid}-w-ct)`} opacity="0.34" />
        <circle cx="231" cy="25" r="2.2" fill="#ffffff" />
        <circle cx="231" cy="25" r="5" fill="#ffffff" opacity="0.22" />
      </g>
      <g ref={(n) => onLayerRef?.(2, n)}>
        <g ref={(n) => onMotionRef?.(0, n)}>
          <g transform="translate(-48 0)">{WING_FAR_CLOUDS}</g>
          <g transform={`translate(${CLOUD_TILE - 48} 0)`}>{WING_FAR_CLOUDS}</g>
        </g>
      </g>
      <g ref={(n) => onLayerRef?.(3, n)}>
        <g ref={(n) => onMotionRef?.(3, n)}>
          <path d="M24 206 L74 194 L66 208 L18 216 Z" fill="#1b2161" />
          <path d="M116 184 L152 176 L146 186 L110 192 Z" fill="#232a78" />
          <path d="M188 168 L214 162 L210 169 L184 174 Z" fill="#2d368e" />
          <path d="M-56 224 L256 154 L264 146 L-56 186 Z" fill={`url(#${uid}-w-belly)`} />
          <path d="M-56 212 L254 150 L256 154 L-56 220 Z" fill="#5e6ad4" opacity="0.55" />
          <path d="M-56 156 L246 138 C255 137.5 262 134 267 127 L286 92 C289 87 294 87 296 92 L281 142 C276 152 268 156 256 158 L-56 206 Z" fill={`url(#${uid}-w-deck)`} />
          <path d="M-56 156 L246 138 C254 137.5 260 135 265 129 L263 134 C258 139 252 142 244 143 L-56 165 Z" fill="#ffffff" />
          <path d="M-56 194 L244 151 L252 157 L-56 206 Z" fill="#c7d2ff" />
          <path d="M254 138 C264 135 270 128 276 114 L290 82 C293 76 300 77 301.5 83 L289 132 C285 147 275 156 260 158 L248 158 C256 154 260 147 254 138 Z" fill={`url(#${uid}-w-tip)`} />
          <path d="M268 128 L290 82 C292 78.5 295 78 297 79.5 L281 128 C277 141 269 149 257 154 L250 154 C260 148 265 140 268 128 Z" fill="#212873" />
          <path d="M278 112 L294.5 105 L292 114 L275 121 Z" fill={ink} />
          <path d="M264 157 L278 167 L272 169 L255 158 Z" fill="#212873" />
          <path d="M-48 184 L246 149" fill="none" stroke="#9aa9f0" strokeWidth="1.5" opacity="0.85" />
          <path d="M-48 171 L190 148" fill="none" stroke="#d1dbff" strokeWidth="1.2" opacity="0.8" />
          <path d="M26 151 L48 190 M104 146 L120 177 M168 143 L180 166 M218 140 L226 157" fill="none" stroke="#a6b4f5" strokeWidth="1.3" opacity="0.78" />
          <circle cx="296" cy="81" r="2.4" fill="#ffffff" opacity="0.95" />
        </g>
      </g>
      <g ref={(n) => onLayerRef?.(4, n)}>
        <g ref={(n) => onMotionRef?.(1, n)}>
          <g transform="translate(-48 0)">{WING_MID_CLOUDS}</g>
          <g transform={`translate(${CLOUD_TILE - 48} 0)`}>{WING_MID_CLOUDS}</g>
        </g>
      </g>
      <g ref={(n) => onLayerRef?.(5, n)}>
        <g ref={(n) => onMotionRef?.(2, n)}>
          <g transform="translate(-48 0)">{WING_NEAR_CLOUDS}</g>
          <g transform={`translate(${CLOUD_TILE - 48} 0)`}>{WING_NEAR_CLOUDS}</g>
        </g>
      </g>
      <rect x="0" y="0" width="320" height="18" fill={`url(#${uid}-w-top)`} />
      <GlassEmblem accent={accent} ink={ink} />
    </svg>
  );
}

function TerminalScene({ uid, accent, ink, onLayerRef, onMotionRef, preserveAspectRatio = "xMidYMid slice" }: SceneSvgProps) {
  return (
    <svg viewBox="0 0 320 356" preserveAspectRatio={preserveAspectRatio} aria-hidden="true" className="block size-full">
      <defs>
        <clipPath id={`${uid}-t-vault`}><path d="M-48 176 Q 58 130 160 160 Q 262 130 368 176 L368 236 L-48 236 Z" /></clipPath>
        <linearGradient id={`${uid}-t-sky`} x1="0.25" y1="0" x2="0.75" y2="1"><stop offset="0%" stopColor="#2b3cc7" /><stop offset="50%" stopColor="#5a6cf2" /><stop offset="100%" stopColor="#aebcff" /></linearGradient>
        <linearGradient id={`${uid}-t-tarmac`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#8b97ea" /><stop offset="100%" stopColor="#6975d2" /></linearGradient>
        <linearGradient id={`${uid}-t-glass`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#232b75" /><stop offset="100%" stopColor="#4c5bc9" /></linearGradient>
        <linearGradient id={`${uid}-t-fgw`} x1="0.1" y1="0" x2="0.9" y2="1"><stop offset="0%" stopColor="#ffffff" /><stop offset="100%" stopColor="#d5e1ff" /></linearGradient>
        <linearGradient id={`${uid}-t-top`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#0e133b" stopOpacity="0.32" /><stop offset="100%" stopColor="#0e133b" stopOpacity="0" /></linearGradient>
      </defs>
      <g ref={(n) => onLayerRef?.(0, n)}>
        <rect x="-48" y="-48" width="416" height="452" fill={`url(#${uid}-t-sky)`} />
        <path d="M-48 112 Q 70 100 190 116 Q 285 128 368 110 L368 128 Q 275 144 182 132 Q 65 118 -48 128 Z" fill="#cad7ff" opacity="0.24" />
        <path d="M-48 148 Q 130 134 368 154 L368 182 L-48 182 Z" fill="#dfe8ff" opacity="0.22" />
      </g>
      <g ref={(n) => onLayerRef?.(1, n)}>
        <g ref={(n) => onMotionRef?.(0, n)} transform="translate(178 44) rotate(-7)">
          <path d="M-120 7.5 L-20 2.5 L-20 5 L-120 11 Z" fill="#ffffff" opacity="0.48" />
          <path d="M-1 -2 L-13 -14 L-6 -14 L12 -2 Z" fill="#c4d3ff" />
          <path d="M-25 -1 L-32 -15 L-24 -15 L-15 -1 Z" fill={accent} />
          <path d="M-25 -1 L-28 -15 L-24 -15 L-19 -1 Z" fill="#212a78" opacity="0.32" />
          <path d="M-27 1 C-21 -3.5 10 -4.2 28 -1.4 C33 -0.5 35 1.1 33.5 2.5 C31 4.2 10 4.5 -25 3.4 Z" fill="#ffffff" />
          <path d="M-25 1.8 C-8 2.4 16 2.4 33 1.7 C30.5 3.8 10 4.5 -25 3.4 Z" fill="#8b99e8" />
          <path d="M25.5 -1.1 L30.2 -0.3 L29.2 1 L25 0.4 Z" fill="#1c2361" />
          <path d="M-14 -0.6 H20" stroke="#28328a" strokeWidth="1.3" strokeDasharray="1.8 1.8" />
          <path d="M7 1.4 L-11 15 L-3 15 L16 2 Z" fill="#eaf1ff" />
          <ellipse cx="4" cy="6.8" rx="4.2" ry="1.8" transform="rotate(-8 4 6.8)" fill="#28328a" />
        </g>
      </g>
      <g ref={(n) => onLayerRef?.(2, n)}>
        <rect x="248" y="168" width="120" height="58" fill="#4655c4" />
        <rect x="248" y="162" width="120" height="6" fill="#e1eaff" />
        <path d="M262 174 H356 M262 184 H356" stroke="#222a72" strokeWidth="2" />
        <line x1="52" y1="42" x2="52" y2="62" stroke="#edf4ff" strokeWidth="1.8" />
        <line x1="64" y1="50" x2="64" y2="62" stroke="#c3d4ff" strokeWidth="1.4" />
        <circle cx="52" cy="41" r="2.8" fill={accent} />
        <path d="M44 68 C44 59 72 59 72 68 Z" fill="#ffffff" />
        <path d="M58 61 C66 61 72 64 72 68 H58 Z" fill="#bac8fa" />
        <path d="M28 73 L36 66 H80 L88 73 Z" fill="#ffffff" />
        <rect x="28" y="73" width="60" height="4.5" fill="#94a5f2" />
        <polygon points="32,77.5 84,77.5 77,99 39,99" fill="#1b2261" />
        <polygon points="38,77.5 49,77.5 45,99 40,99" fill={accent} opacity="0.58" />
        <polygon points="54,77.5 60,77.5 58,99 53,99" fill={accent} opacity="0.28" />
        <path d="M47 77.5 L45 99 M58 77.5 L58 99 M69 77.5 L71 99" stroke="#dfe8ff" strokeWidth="1.5" />
        <polygon points="36,99 80,99 73,108 43,108" fill="#dfe8ff" />
        <polygon points="58,99 80,99 73,108 58,108" fill="#9aaaf2" />
        <polygon points="46,108 70,108 74,226 42,226" fill="#f7f9ff" />
        <polygon points="58,108 70,108 74,226 58,226" fill="#bcc9fa" />
        <polygon points="65,108 70,108 74,226 68,226" fill="#7c8ce0" />
      </g>
      <g ref={(n) => onLayerRef?.(3, n)}>
        <g clipPath={`url(#${uid}-t-vault)`}>
          <rect x="-48" y="140" width="416" height="96" fill={`url(#${uid}-t-glass)`} />
          <polygon points="-4,140 34,140 -6,236 -44,236" fill={accent} opacity="0.22" />
          <polygon points="84,140 124,140 84,236 44,236" fill={accent} opacity="0.26" />
          <polygon points="196,140 232,140 192,236 156,236" fill={accent} opacity="0.24" />
          <polygon points="282,140 314,140 274,236 242,236" fill={accent} opacity="0.18" />
          <path d="M18 140 V236 M66 140 V236 M114 140 V236 M206 140 V236 M254 140 V236 M302 140 V236" stroke="#181f59" strokeWidth="1.3" opacity="0.85" />
          <path d="M-48 182 H368 M-48 206 H368" stroke="#181f59" strokeWidth="2" />
          {TERMINAL_PIERS.map((x) => (
            <g key={x}>
              <polygon points={`${x},140 ${x + 12},140 ${x + 14},236 ${x - 2},236`} fill="#ffffff" />
              <polygon points={`${x + 8},140 ${x + 12},140 ${x + 14},236 ${x + 9},236`} fill="#b4c4fc" />
            </g>
          ))}
          <path d="M-48 174 Q 58 128 160 158 Q 262 128 368 174 L368 190 Q 262 146 160 174 Q 58 146 -48 190 Z" fill="#19205c" opacity="0.58" />
        </g>
        <path d="M-48 174 Q 58 126 160 158 Q 262 126 368 174 L360 184 Q 262 140 160 170 Q 58 140 -40 184 Z" fill="#212970" />
        <path d="M-46 168 Q 58 118 160 150 Q 262 118 366 168 L362 176 Q 262 130 160 160 Q 58 130 -42 176 Z" fill="#b8c7fc" />
        <path d="M-50 162 Q 56 106 160 144 Q 264 106 370 162 L366 169 Q 262 118 160 151 Q 58 118 -46 169 Z" fill="#ffffff" />
        <path d="M124 236 V180 C124 162 196 162 196 180 V236 Z" fill="#eef3ff" />
        <path d="M132 236 V184 C132 170 188 170 188 184 V236 Z" fill="#1b2261" />
        <path d="M132 208 H188 M146 208 V236 M160 208 V236 M174 208 V236" stroke="#7c8de6" strokeWidth="1.8" />
        <circle cx="160" cy="188" r="13" fill="#2f3b9c" />
        <circle cx="160" cy="188" r="9.5" fill={accent} />
        <path d="M155 190.5 H165 C165.8 190.5 166.3 189.8 166.1 189 C165.9 187.9 164.9 187.2 163.8 187.2 C163.5 185 161.7 183.4 159.5 183.4 C157.6 183.4 156 184.6 155.4 186.3 C154.2 186.5 153.4 187.5 153.5 188.8 C153.6 189.8 154.2 190.5 155 190.5 Z" fill={ink} />
      </g>
      <g ref={(n) => onLayerRef?.(4, n)}>
        <rect x="-48" y="236" width="416" height="168" fill={`url(#${uid}-t-tarmac)`} />
        <rect x="-48" y="236" width="416" height="5" fill="#28317e" opacity="0.42" />
        <path d="M-48 254 L368 268" stroke="#ffffff" strokeWidth="3.2" opacity="0.92" />
        <path d="M-48 272 L368 294" stroke="#ffffff" strokeWidth="2" opacity="0.56" />
        <path d="M156 240 L26 398" stroke={accent} strokeWidth="3.4" strokeDasharray="13 9" opacity="0.86" />
        <path d="M-48 314 L368 340 M-48 360 L368 388" stroke="#515cb8" strokeWidth="1.2" opacity="0.45" />
      </g>
      <g ref={(n) => onLayerRef?.(5, n)}>
        <path d="M368 338 L142 346 L112 362 L368 386 Z" fill="#1b2261" opacity="0.54" />
        <path d="M368 326 L168 308 L160 317 L368 352 Z" fill="#252e7d" />
        <path d="M368 294 L174 298 C164 298 158 294 152 286 L132 252 C129 247 123 248 123 253 L140 304 C144 313 153 317 167 318 L368 338 Z" fill={`url(#${uid}-t-fgw)`} />
        <path d="M132 252 C129 247 123 248 123 253 L140 304 C142 309 146 312 152 314 L158 302 C154 298 150 293 147 285 Z" fill={accent} />
        <path d="M130 264 L142 268 L145 276 L133 272 Z" fill={ink} />
        <path d="M364 316 L168 308" stroke="#9aaaf5" strokeWidth="1.5" />
      </g>
      <rect x="0" y="0" width="320" height="18" fill={`url(#${uid}-t-top)`} />
      <GlassEmblem accent={accent} ink={ink} />
    </svg>
  );
}

function BloomScene({ uid, accent, ink, onLayerRef, onMotionRef, preserveAspectRatio = "xMidYMid slice" }: SceneSvgProps) {
  return (
    <svg viewBox="0 0 320 356" preserveAspectRatio={preserveAspectRatio} aria-hidden="true" className="block size-full">
      <defs>
        <linearGradient id={`${uid}-b-cup`} x1="0.1" y1="0" x2="0.9" y2="1"><stop offset="0%" stopColor="#f5ebff" stopOpacity="0.64" /><stop offset="48%" stopColor="#bc94f7" stopOpacity="0.44" /><stop offset="100%" stopColor="#6b3aa8" stopOpacity="0.72" /></linearGradient>
        <linearGradient id={`${uid}-b-water`} x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#e3d2ff" stopOpacity="0.72" /><stop offset="100%" stopColor="#8758cf" stopOpacity="0.58" /></linearGradient>
        <linearGradient id={`${uid}-b-pb`} x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0%" stopColor="#fffcfb" /><stop offset="68%" stopColor="#fff1eb" /><stop offset="100%" stopColor="#ebd8fa" /></linearGradient>
        <linearGradient id={`${uid}-b-pw`} x1="0.1" y1="0" x2="0.9" y2="1"><stop offset="0%" stopColor="#fff7f5" /><stop offset="62%" stopColor="#f4e4ff" /><stop offset="100%" stopColor="#cfaef2" /></linearGradient>
        <linearGradient id={`${uid}-b-leaf`} x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#f5b0c7" /><stop offset="100%" stopColor="#ab5c96" /></linearGradient>
        <linearGradient id={`${uid}-b-tok`} x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#e8daff" /><stop offset="100%" stopColor="#9e74e0" /></linearGradient>
        <linearGradient id={`${uid}-b-top`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#170411" stopOpacity="0.38" /><stop offset="100%" stopColor="#170411" stopOpacity="0" /></linearGradient>
      </defs>
      <g ref={(n) => onLayerRef?.(0, n)}>
        <rect x="-48" y="-48" width="416" height="452" fill="#2b081f" />
        <g fill="#441032">{CHECKER_MID.map(([x, y, w, h]) => <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} />)}</g>
        <g fill="#571741" opacity="0.72"><rect x="80" y="48" width="64" height="44" /><rect x="208" y="136" width="84" height="44" /><rect x="-16" y="224" width="96" height="44" /></g>
      </g>
      <g ref={(n) => onLayerRef?.(1, n)}>
        <ellipse cx="174" cy="310" rx="78" ry="20" fill="#14030e" opacity="0.7" />
        <g transform="translate(22 184)">
          <g ref={(n) => onMotionRef?.(0, n)} transform="rotate(-24)">
            <ellipse cx="-6" cy="5" rx="22" ry="34" fill="#5b3396" />
            <ellipse cx="0" cy="0" rx="22" ry="34" fill={`url(#${uid}-b-tok)`} stroke={accent} strokeWidth="1.6" />
            <ellipse cx="0" cy="0" rx="14" ry="23" fill="none" stroke="#5b3396" strokeWidth="1.5" opacity="0.65" />
            <path d="M-6 4 C-6 -5 2 -10 8 -6 C4 -2 3 3 6 8 C1 10 -6 8 -6 4 Z" fill="#fff4ef" opacity="0.88" />
          </g>
        </g>
      </g>
      <g ref={(n) => onLayerRef?.(2, n)}>
        <ellipse cx="158" cy="190" rx="68" ry="18" fill="#6b399e" fillOpacity="0.34" stroke="#f7ebff" strokeWidth="2" />
        <path d="M161 206 L149 242" stroke="#4d1439" strokeWidth="9" strokeLinecap="round" opacity="0.56" />
        <ellipse cx="158" cy="206" rx="57" ry="13.5" fill={`url(#${uid}-b-water)`} stroke="#f8eeff" strokeOpacity="0.62" strokeWidth="1.3" />
      </g>
      <g ref={(n) => onLayerRef?.(3, n)}>
        <g ref={(n) => onMotionRef?.(3, n)}>
          <path d="M160 208 C163 178 171 150 181 124" fill="none" stroke="#450e33" strokeWidth="10.5" strokeLinecap="round" />
          <path d="M158 207 C161 178 169 150 178 124" fill="none" stroke="#7d2b61" strokeWidth="3" strokeLinecap="round" opacity="0.72" />
          <g transform="translate(157 180)">
            <path d="M0 0 C-18 -26 -54 -38 -84 -20 C-62 4 -26 14 0 0 Z" fill="#66275b" />
            <path d="M0 0 C-18 -26 -54 -38 -84 -20 C-56 -18 -26 -11 0 0 Z" fill={`url(#${uid}-b-leaf)`} />
            <path d="M-2 -1 C-26 -13 -52 -19 -78 -19" fill="none" stroke={accent} strokeWidth="1.5" opacity="0.78" />
          </g>
          <g transform="translate(184 106) rotate(8)">
            <g fill="#9f75de" transform="translate(-1 8)">{PETAL_ALL.map((a) => <path key={`u-${a}`} d={PETAL_PATH} transform={`rotate(${a})`} />)}</g>
            <g>{PETAL_BACK.map((a) => <path key={`b-${a}`} d={PETAL_PATH} fill={`url(#${uid}-b-pw)`} transform={`rotate(${a})`} />)}</g>
            <g>{PETAL_FRONT.map((a) => <path key={`f-${a}`} d={PETAL_PATH_FRONT} fill={`url(#${uid}-b-pb)`} transform={`rotate(${a})`} />)}</g>
            <g stroke="#d8bcf0" strokeWidth="1.2" strokeLinecap="round" opacity="0.72">{PETAL_ALL.map((a) => <path key={`v-${a}`} d="M0 -14 V-44" transform={`rotate(${a})`} />)}</g>
            <ellipse cx="0" cy="2" rx="22" ry="18" fill="#360a27" />
            <ellipse cx="-1.5" cy="0.5" rx="18.5" ry="15" fill="#52123d" />
            <circle cx="-1" cy="1" r="7.5" fill="#ffbe6b" />
            <circle cx="-2.5" cy="-0.5" r="3.8" fill="#ffebd1" />
            <g fill={accent}><circle cx="9" cy="-4" r="2.2" /><circle cx="10" cy="5" r="2.1" /><circle cx="1" cy="10" r="2.1" /><circle cx="-9" cy="6" r="2.2" /><circle cx="-9" cy="-4" r="2.1" /><circle cx="0" cy="-9" r="2" /></g>
          </g>
        </g>
      </g>
      <g ref={(n) => onLayerRef?.(4, n)}>
        <ellipse cx="158" cy="304" rx="64" ry="13" fill="#4f2282" />
        <polygon points="141,246 175,246 222,302 94,302" fill="#9a72e0" />
        <polygon points="141,246 151,246 126,306 94,302" fill="#e5d7ff" />
        <polygon points="151,246 164,246 164,310 126,306" fill="#be9bf2" />
        <polygon points="164,246 171,246 196,307 164,310" fill="#8b61d4" />
        <polygon points="171,246 175,246 222,302 196,307" fill="#4f2282" />
        <path d="M94 302 Q 158 317 222 302" fill="none" stroke="#e8daff" strokeWidth="1.6" opacity="0.7" />
        <ellipse cx="158" cy="246" rx="22" ry="6.5" fill="#522487" />
        <ellipse cx="158" cy="244.5" rx="21" ry="5.5" fill="#e2d2ff" />
        <path d="M90 190 L106 226 C116 240 136 245 158 245 C180 245 200 240 210 226 L226 190 C206 206 110 206 90 190 Z" fill={`url(#${uid}-b-cup)`} />
        <path d="M90 190 C110 208 206 208 226 190" fill="none" stroke="#ffffff" strokeWidth="2.2" opacity="0.92" />
        <path d="M104 202 L117 228 C122 233 128 236 135 238 C128 232 124 226 115 204 Z" fill="#ffffff" opacity="0.76" />
        <path d="M212 203 L201 226 C197 231 192 234 186 237" fill="none" stroke={accent} strokeWidth="2.4" strokeLinecap="round" opacity="0.76" />
      </g>
      <g ref={(n) => onLayerRef?.(5, n)}>
        <g transform="translate(306 118)">
          <g ref={(n) => onMotionRef?.(1, n)} transform="rotate(26)">
            <ellipse cx="-7" cy="6" rx="26" ry="36" fill="#542b8c" />
            <ellipse cx="0" cy="0" rx="26" ry="36" fill={`url(#${uid}-b-tok)`} stroke={accent} strokeWidth="2" />
            <ellipse cx="0" cy="0" rx="18" ry="26" fill="none" stroke="#5b3096" strokeWidth="1.8" opacity="0.62" />
            <circle cx="0" cy="0" r="9.5" fill="none" stroke="#fff6f2" strokeWidth="2.2" opacity="0.92" />
            <path d="M-9.5 0 Q0 -5.5 9.5 0 M0 -9.5 V9.5" fill="none" stroke="#fff6f2" strokeWidth="1.7" opacity="0.86" />
          </g>
        </g>
        <g transform="translate(290 318)">
          <g ref={(n) => onMotionRef?.(2, n)} transform="rotate(-30)">
            <ellipse cx="6" cy="5" rx="34" ry="20" fill="#542b8c" />
            <ellipse cx="0" cy="0" rx="34" ry="20" fill={`url(#${uid}-b-tok)`} stroke={accent} strokeWidth="2" />
            <ellipse cx="0" cy="0" rx="23" ry="13" fill="none" stroke="#5b3096" strokeWidth="1.6" opacity="0.62" />
            <path d="M-12 0 Q0 -7 12 0 Q0 7 -12 0 Z" fill="#fff6f2" opacity="0.88" />
          </g>
        </g>
      </g>
      <rect x="0" y="0" width="320" height="18" fill={`url(#${uid}-b-top)`} />
      <GlassEmblem accent={accent} ink={ink} />
    </svg>
  );
}

function SceneArt({ scene, uid, accent, ink, onLayerRef, onMotionRef, preserveAspectRatio }: SceneSvgProps & { scene: PostageWindowSceneName | ReactNode }) {
  if (scene === "wing") return <WingScene uid={uid} accent={accent} ink={ink} onLayerRef={onLayerRef} onMotionRef={onMotionRef} preserveAspectRatio={preserveAspectRatio} />;
  if (scene === "terminal") return <TerminalScene uid={uid} accent={accent} ink={ink} onLayerRef={onLayerRef} onMotionRef={onMotionRef} preserveAspectRatio={preserveAspectRatio} />;
  if (scene === "bloom") return <BloomScene uid={uid} accent={accent} ink={ink} onLayerRef={onLayerRef} onMotionRef={onMotionRef} preserveAspectRatio={preserveAspectRatio} />;
  return <div className="size-full">{scene}</div>;
}

/* -------------------------------------------------------------------------- rubber postmark */

function PostmarkStamp({ uid, postmark, ink, accent, stampCount, reduceMotion }: { uid: string; postmark: PostageWindowPostmark; ink: string; accent: string; stampCount: number; reduceMotion: boolean }) {
  const angle = round(-16 + createRandom(`postmark:${postmark.top}:${postmark.date}:${stampCount}`).range(-3, 3));
  return (
    <motion.div
      key={stampCount}
      aria-hidden="true"
      data-postmark=""
      className="pointer-events-none absolute right-[-6%] bottom-[7%] z-20 w-[68%]"
      initial={reduceMotion ? { opacity: 0, rotate: angle } : { opacity: 0, scale: 1.4, rotate: angle - 5 }}
      animate={{ opacity: 0.9, scale: 1, rotate: angle }}
      exit={{ opacity: 0, transition: { duration: duration.instant } }}
      transition={reduceMotion ? { duration: duration.instant } : { duration: 0.16, ease: ease.out }}
    >
      <div className="relative aspect-[230/112] w-full">
        <svg viewBox="-56 -56 230 112" className="absolute inset-0 size-full overflow-visible">
          <defs>
            <path id={`${uid}-pm-top`} d="M -30 0 A 30 30 0 1 1 30 0" />
            <path id={`${uid}-pm-bot`} d="M -35.5 0 A 35.5 35.5 0 0 0 35.5 0" />
          </defs>
          <circle cx="0" cy="0" r="45" fill={accent} fillOpacity="0.22" stroke={ink} strokeWidth="2.4" />
          <circle cx="0" cy="0" r="40" fill="none" stroke={ink} strokeWidth="1" strokeDasharray="2.6 2.4" />
          <circle cx="0" cy="0" r="24.5" fill="none" stroke={ink} strokeWidth="1.3" />
          <line x1="-23" y1="-7.5" x2="23" y2="-7.5" stroke={ink} strokeWidth="1.2" />
          <line x1="-23" y1="7.5" x2="23" y2="7.5" stroke={ink} strokeWidth="1.2" />
          <text textAnchor="middle" fontSize="6.7" fontWeight="800" letterSpacing="1.6" fill={ink} className="font-sans uppercase"><textPath href={`#${uid}-pm-top`} startOffset="50%">{postmark.top}</textPath></text>
          <text textAnchor="middle" fontSize="6.7" fontWeight="800" letterSpacing="1.6" fill={ink} className="font-sans uppercase"><textPath href={`#${uid}-pm-bot`} startOffset="50%">{postmark.bottom}</textPath></text>
          <text x="0" y="2.6" textAnchor="middle" fontSize="6.7" fontWeight="700" letterSpacing="0.4" fill={ink} className="font-mono">{postmark.date}</text>
        </svg>
        <motion.div
          className="absolute inset-0"
          initial={reduceMotion ? { clipPath: "inset(0 0% 0 0)" } : { clipPath: "inset(0 100% 0 0)" }}
          animate={{ clipPath: "inset(0 0% 0 0)" }}
          transition={reduceMotion ? { duration: 0 } : { duration: duration.base, delay: 0.06, ease: ease.out }}
        >
          <svg viewBox="-56 -56 230 112" className="size-full overflow-visible">
            <g fill="none" stroke={ink} strokeWidth="2.2" strokeLinecap="round">
              <path d="M48 -15 Q62 -23 76 -15 T104 -15 T132 -15 T160 -15" />
              <path d="M50 -5 Q64 -13 78 -5 T106 -5 T134 -5 T162 -5" />
              <path d="M50 5 Q64 -3 78 5 T106 5 T134 5 T162 5" />
              <path d="M48 15 Q62 7 76 15 T104 15 T132 15 T160 15" />
            </g>
          </svg>
        </motion.div>
      </div>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- stamp */

const DEPTHS: Record<PostageWindowSceneName, readonly number[]> = {
  wing: [2, 5, 9, 15, 19, 24],
  terminal: [2, 6, 10, 15, 19, 24],
  bloom: [2, 8, 13, 18, 21, 24],
};
const BLOOM_SPINS: readonly [number, number, number, number][] = [[-24, 1.05, 0, 4], [26, 0.9, 1.1, 5], [-30, 1.2, 2.2, 4]];

const STAMP_MASK_STYLE: CSSProperties = {
  maskImage: PERFORATION_MASK_URI,
  WebkitMaskImage: PERFORATION_MASK_URI,
  maskSize: "100% 100%",
  WebkitMaskSize: "100% 100%",
  maskRepeat: "no-repeat",
  WebkitMaskRepeat: "no-repeat",
};

function paintSceneLayers(
  sceneName: PostageWindowSceneName,
  layers: (SVGGElement | null)[],
  motions: (SVGGElement | null)[],
  tx: number,
  ty: number,
  t: number,
  activeDrift: boolean,
) {
  const depths = DEPTHS[sceneName];
  for (let i = 0; i < depths.length; i++) {
    layers[i]?.setAttribute("transform", `translate(${round(tx * depths[i])} ${round(ty * depths[i])})`);
  }
  if (sceneName === "wing") {
    motions[0]?.setAttribute("transform", `translate(${-round((t * 10) % CLOUD_TILE)} 0)`);
    motions[1]?.setAttribute("transform", `translate(${-round((t * 18) % CLOUD_TILE)} 0)`);
    motions[2]?.setAttribute("transform", `translate(${-round((t * 28) % CLOUD_TILE)} 0)`);
    motions[3]?.setAttribute("transform", `rotate(${round(Math.sin(t * 1.4) * 1.35)} -20 180)`);
  } else if (sceneName === "terminal") {
    const phase = ((t + 2.2) % 6) / 6;
    const jetX = round(activeDrift ? -120 + phase * 560 : 178);
    const jetY = round(activeDrift ? 64 - phase * 34 : 44);
    motions[0]?.setAttribute("transform", `translate(${jetX} ${jetY}) rotate(-7)`);
  } else if (sceneName === "bloom") {
    motions[3]?.setAttribute("transform", `rotate(${round(Math.sin(t * 1.15) * 2.2)} 160 208)`);
    for (let i = 0; i < BLOOM_SPINS.length; i++) {
      const [baseRot, speed, phase, bob] = BLOOM_SPINS[i];
      motions[i]?.setAttribute(
        "transform",
        activeDrift
          ? `translate(0 ${round(Math.sin(t * speed * 1.4 + phase) * bob)}) rotate(${baseRot}) scale(${round(0.45 + 0.55 * Math.cos(t * speed + phase))} 1)`
          : `rotate(${baseRot})`,
      );
    }
  }
}

/**
 * A perforated postage stamp whose picture is a layered vector window. Tilting shifts each depth
 * layer inside the recessed aperture, clicking stamps a circular postmark with wavy cancel lines,
 * and dragging or pressing arrow keys repositions the stamp inside its container.
 */
export function PostageStamp({
  scene = "wing",
  serial = "NB-4082",
  palette,
  postmark = DEFAULT_POSTMARK,
  tilt = true,
  movable = true,
  drift = true,
  rotation = -6,
  postmarked: postmarkedProp,
  defaultPostmarked = false,
  onPostmarkedChange,
  boundsRef,
  className,
}: PostageStampProps) {
  const uid = useId().replace(/[^\w-]/g, "");
  const reduceMotion = useReducedMotion();
  const colors = resolvePalette(scene, palette);
  const sceneName: PostageWindowSceneName | null = builtInScene(scene);
  const sceneKey = sceneName ?? "custom";

  // Kept per scene: pressing on another stamp brings a clean one, and a cancelled one stays cancelled.
  const [markedScenes, setMarkedScenes] = useState<string[]>(() => (defaultPostmarked ? [sceneKey] : []));
  const isPostmarked = postmarkedProp ?? markedScenes.includes(sceneKey);
  const [stampCount, setStampCount] = useState(() => (defaultPostmarked ? 1 : 0));
  const [announcement, setAnnouncement] = useState("");
  const announcedRef = useRef(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const positionRef = useRef<HTMLDivElement>(null);
  const tiltRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const layersRef = useRef<(SVGGElement | null)[]>([]);
  const motionRef = useRef<(SVGGElement | null)[]>([]);
  const offsetRef = useRef({ x: 0, y: 0 });
  const animRef = useRef({ tx: 0, ty: 0, targetTx: 0, targetTy: 0, curl: 0, curlTarget: 0, thump: 0, thumpVel: 0, elapsed: 0, inView: false, reduced: false });
  const wakeRef = useRef<() => void>(() => {});
  const paintRef = useRef<() => void>(() => {});
  const dragRef = useRef({ id: -1, startX: 0, startY: 0, baseX: 0, baseY: 0, armed: false, moved: false, suppressClick: false, timer: 0, suppressTimer: 0 });

  const handleLayerRef = useCallback((index: number, node: SVGGElement | null) => {
    layersRef.current[index] = node;
  }, []);
  const handleMotionRef = useCallback((index: number, node: SVGGElement | null) => {
    motionRef.current[index] = node;
  }, []);

  // The scene on the stamp right now. During a swap the old one is still there, so the prop would be wrong.
  const shownSceneRef = useRef<PostageWindowSceneName | null>(sceneName);
  const handleSceneRef = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const shown = node.dataset.scene;
    shownSceneRef.current = builtInScene(shown);
    paintRef.current();
    wakeRef.current();
  }, []);

  const paintPosition = useCallback(() => {
    const posNode = positionRef.current;
    if (!posNode) return;
    const { x, y } = offsetRef.current;
    const thump = animRef.current.thump;
    posNode.style.transform = `translate3d(${round(x + thump * 0.5)}px, ${round(y + thump)}px, 0)`;
  }, []);

  const clampOffset = useCallback(
    (nextX: number, nextY: number) => {
      const stamp = rootRef.current;
      const container = boundsRef?.current ?? stamp?.parentElement;
      if (!stamp || !container) return { x: nextX, y: nextY };
      const cRect = container.getBoundingClientRect();
      const sRect = stamp.getBoundingClientRect();
      if (!cRect.width || !cRect.height || !sRect.width || !sRect.height) return { x: nextX, y: nextY };
      // The root never moves (only its child is offset), so its box is the resting place.
      const restLeft = sRect.left;
      const restTop = sRect.top;
      // Room for the corners, which stick out of the box because the stamp sits at an angle.
      const pad = Math.min(sRect.width * 0.07, Math.max(0, (cRect.width - sRect.width) / 4));
      const minX = cRect.left + pad - restLeft;
      const maxX = cRect.right - pad - (restLeft + sRect.width);
      const minY = cRect.top + pad - restTop;
      const maxY = cRect.bottom - pad - (restTop + sRect.height);
      return {
        x: round(minX <= maxX ? clamp(nextX, minX, maxX) : 0),
        y: round(minY <= maxY ? clamp(nextY, minY, maxY) : 0),
      };
    },
    [boundsRef],
  );

  // Single rAF loop per stamp: tilt spring, parallax layers, seamless drift, drag curl & postmark thump.
  useEffect(() => {
    const root = rootRef.current;
    const button = buttonRef.current;
    if (!root) return;

    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const coarse = window.matchMedia("(hover: none), (pointer: coarse)");
    const container = boundsRef?.current ?? root.parentElement ?? root;
    const state = animRef.current;
    state.reduced = media.matches;

    let raf = 0;
    let last = 0;

    const paint = () => {
      const reduced = state.reduced;
      const tx = tilt && !reduced ? state.tx : 0;
      const ty = tilt && !reduced ? state.ty : 0;
      const curl = !reduced ? state.curl : 0;
      paintPosition();
      if (tiltRef.current) {
        tiltRef.current.style.transform = `rotateZ(${rotation}deg) rotateX(${round(-ty * MAX_TILT_DEG + curl * 7)}deg) rotateY(${round(tx * MAX_TILT_DEG - curl * 5)}deg) scale(${round(1 + curl * 0.035)})`;
      }
      if (shadowRef.current) {
        shadowRef.current.style.filter = `drop-shadow(0 ${round(24 + curl * 14)}px ${round(22 + curl * 10)}px rgb(0 0 0 / ${round(0.54 - curl * 0.1)}))`;
      }
      if (shownSceneRef.current) {
        const activeDrift = drift && !reduced;
        paintSceneLayers(shownSceneRef.current, layersRef.current, motionRef.current, tx, ty, activeDrift ? state.elapsed : 0, activeDrift);
      }
    };

    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };

    const tick = (now: number) => {
      raf = 0;
      if (!state.inView || document.hidden) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;

      if (!state.reduced) {
        if (drift) state.elapsed += dt;
        const k = 1 - Math.exp(-10 * dt);
        state.tx += (state.targetTx - state.tx) * k;
        state.ty += (state.targetTy - state.ty) * k;
        state.curl += (state.curlTarget - state.curl) * (1 - Math.exp(-14 * dt));
        if (Math.abs(state.thump) > 0.01 || Math.abs(state.thumpVel) > 0.01) {
          state.thumpVel += (-340 * state.thump - 24 * state.thumpVel) * dt;
          state.thump += state.thumpVel * dt;
        } else {
          state.thump = state.thumpVel = 0;
        }
      } else {
        state.tx = state.ty = state.curl = state.thump = state.thumpVel = 0;
      }

      const settled =
        Math.abs(state.targetTx - state.tx) < 0.002 &&
        Math.abs(state.targetTy - state.ty) < 0.002 &&
        Math.abs(state.curlTarget - state.curl) < 0.002 &&
        Math.abs(state.thump) < 0.02 &&
        Math.abs(state.thumpVel) < 0.02;

      if (settled) {
        state.tx = state.targetTx;
        state.ty = state.targetTy;
        state.curl = state.curlTarget;
        state.thump = state.thumpVel = 0;
      }
      paint();
      if (!state.reduced && (drift || !settled)) raf = requestAnimationFrame(tick);
    };

    const wake = () => {
      if (raf || !state.inView || document.hidden || state.reduced) return;
      last = 0;
      raf = requestAnimationFrame(tick);
    };
    paintRef.current = paint;
    wakeRef.current = wake;

    const onPointerMoveContainer = (event: PointerEvent) => {
      if (!tilt || state.reduced || event.pointerType !== "mouse") return;
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      state.targetTx = clamp(((event.clientX - rect.left) / rect.width - 0.5) * 2, -1, 1);
      state.targetTy = clamp(((event.clientY - rect.top) / rect.height - 0.5) * 2, -1, 1);
      wake();
    };
    const onPointerLeaveContainer = () => {
      if (!tilt) return;
      state.targetTx = state.targetTy = 0;
      wake();
    };
    const onScrollMobile = () => {
      if (!tilt || state.reduced || !coarse.matches) return;
      const rect = root.getBoundingClientRect();
      const norm = clamp(((rect.top + rect.height / 2) / (window.innerHeight || 1) - 0.5) * 2, -1, 1);
      state.targetTy = norm * 0.85;
      state.targetTx = norm * 0.35;
      wake();
    };
    const onReduceChange = () => {
      state.reduced = media.matches;
      stop();
      if (state.reduced) state.tx = state.ty = state.targetTx = state.targetTy = state.curl = state.curlTarget = state.thump = state.thumpVel = 0;
      paint();
      wake();
    };
    const onVisibility = () => (document.hidden ? stop() : wake());
    const io = new IntersectionObserver(([entry]) => {
      state.inView = entry?.isIntersecting ?? true;
      if (state.inView) { paint(); wake(); } else stop();
    }, { threshold: 0.01 });
    io.observe(root);

    const reclamp = () => {
      if (offsetRef.current.x === 0 && offsetRef.current.y === 0) return;
      offsetRef.current = clampOffset(offsetRef.current.x, offsetRef.current.y);
      paintPosition();
    };
    const ro = new ResizeObserver(reclamp);
    ro.observe(container);
    window.addEventListener("resize", reclamp, { passive: true });
    container.addEventListener("pointermove", onPointerMoveContainer, { passive: true });
    container.addEventListener("pointerleave", onPointerLeaveContainer, { passive: true });
    window.addEventListener("scroll", onScrollMobile, { passive: true });
    media.addEventListener("change", onReduceChange);
    document.addEventListener("visibilitychange", onVisibility);

    const onTouchMove = (event: TouchEvent) => {
      if (dragRef.current.armed && movable && event.cancelable) event.preventDefault();
    };
    button?.addEventListener("touchmove", onTouchMove, { passive: false });

    paint();
    if (!document.hidden) wake();

    const dragState = dragRef.current;
    return () => {
      stop();
      window.clearTimeout(dragState.timer);
      window.clearTimeout(dragState.suppressTimer);
      io.disconnect();
      ro.disconnect();
      window.removeEventListener("resize", reclamp);
      container.removeEventListener("pointermove", onPointerMoveContainer);
      container.removeEventListener("pointerleave", onPointerLeaveContainer);
      window.removeEventListener("scroll", onScrollMobile);
      media.removeEventListener("change", onReduceChange);
      document.removeEventListener("visibilitychange", onVisibility);
      button?.removeEventListener("touchmove", onTouchMove);
      wakeRef.current = paintRef.current = () => {};
    };
  }, [boundsRef, clampOffset, drift, movable, paintPosition, rotation, tilt]);

  const triggerPostmark = () => {
    if (postmarkedProp === undefined) setMarkedScenes((marked) => (marked.includes(sceneKey) ? marked : [...marked, sceneKey]));
    onPostmarkedChange?.(true);
    setStampCount((count) => count + 1);
    if (!animRef.current.reduced) {
      animRef.current.thump = 3;
      animRef.current.thumpVel = 18;
      wakeRef.current();
    }
    if (!announcedRef.current) {
      announcedRef.current = true;
      setAnnouncement(`Stamp postmarked: ${postmark.top}, ${postmark.date}.`);
    }
  };

  const endDrag = () => {
    const d = dragRef.current;
    window.clearTimeout(d.timer);
    d.id = -1;
    d.armed = false;
    animRef.current.curlTarget = 0;
    wakeRef.current();
    if (d.moved) {
      d.moved = false;
      window.clearTimeout(d.suppressTimer);
      d.suppressTimer = window.setTimeout(() => { d.suppressClick = false; }, 60);
    }
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!movable || !event.isPrimary || event.button !== 0) return;
    const d = dragRef.current;
    window.clearTimeout(d.timer);
    window.clearTimeout(d.suppressTimer);
    Object.assign(d, { id: event.pointerId, startX: event.clientX, startY: event.clientY, baseX: offsetRef.current.x, baseY: offsetRef.current.y, moved: false, suppressClick: false });
    if (event.pointerType === "touch") {
      d.armed = false;
      d.timer = window.setTimeout(() => {
        if (d.id === event.pointerId) { d.armed = true; animRef.current.curlTarget = 1; wakeRef.current(); }
      }, TOUCH_HOLD_MS);
    } else {
      d.armed = true;
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* synthetic mouse */ }
    }
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (event.pointerId !== d.id) return;
    if (event.pointerType === "mouse" && !(event.buttons & 1)) { endDrag(); return; }
    const dx = event.clientX - d.startX;
    const dy = event.clientY - d.startY;
    const dist = Math.hypot(dx, dy);
    if (!d.armed) {
      if (dist > 8) { window.clearTimeout(d.timer); d.id = -1; }
      return;
    }
    if (!d.moved) {
      if (dist < DRAG_THRESHOLD_PX) return;
      d.moved = true;
      d.suppressClick = true;
      animRef.current.curlTarget = 1;
      wakeRef.current();
      if (event.pointerType === "touch") {
        try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* already released */ }
      }
    }
    offsetRef.current = clampOffset(d.baseX + dx, d.baseY + dy);
    paintPosition();
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.pointerId === dragRef.current.id) endDrag();
  };

  const onButtonClick = () => {
    const d = dragRef.current;
    if (d.suppressClick) {
      window.clearTimeout(d.suppressTimer);
      d.suppressClick = false;
      return;
    }
    triggerPostmark();
  };

  const onButtonKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!movable) return;
    const step = event.shiftKey ? KEY_STEP_PX * 2 : KEY_STEP_PX;
    let dx = 0;
    let dy = 0;
    if (event.key === "ArrowLeft") dx = -step;
    else if (event.key === "ArrowRight") dx = step;
    else if (event.key === "ArrowUp") dy = -step;
    else if (event.key === "ArrowDown") dy = step;
    else return;
    event.preventDefault();
    offsetRef.current = clampOffset(offsetRef.current.x + dx, offsetRef.current.y + dy);
    paintPosition();
  };

  const stampEnter = reduceMotion ? { opacity: 0 } : { opacity: 0, y: -26, scale: 1.07, rotate: -3 };
  const stampAnimate = reduceMotion ? { opacity: 1, transition: { duration: duration.quick } } : { opacity: 1, y: 0, scale: 1, rotate: 0, transition: { duration: duration.base, ease: ease.out } };
  const stampExit = reduceMotion ? { opacity: 0, transition: { duration: duration.quick } } : { opacity: 0, y: -22, x: 18, scale: 1.05, rotate: 5, transition: { duration: 0.2, ease: ease.inOut } };

  return (
    <div ref={rootRef} data-stamp-scene={sceneKey} className={cn("relative aspect-[380/420] w-[64%] max-w-[380px] min-w-[200px] select-none [perspective:950px]", className)}>
      <div ref={positionRef} data-stamp-position="" className="relative size-full will-change-transform">
        <div ref={tiltRef} className="relative size-full [transform-style:preserve-3d] will-change-transform" style={{ transform: `rotateZ(${rotation}deg)` }}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={sceneKey} ref={handleSceneRef} data-scene={sceneKey} initial={stampEnter} animate={stampAnimate} exit={stampExit} className="relative size-full">
              <div ref={shadowRef} className="relative size-full" style={{ filter: "drop-shadow(0 24px 22px rgb(0 0 0 / 0.54))" }}>
                <div className="@container relative size-full" style={{ ...STAMP_MASK_STYLE, backgroundImage: `linear-gradient(142deg, ${colors.paperFrom} 0%, ${colors.paperTo} 100%)` }}>
                  <div aria-hidden="true" className="pointer-events-none absolute inset-0 mix-blend-multiply" style={{ backgroundImage: `url("${STAMP_GRAIN}")`, backgroundRepeat: "repeat" }} />
                  <div className="absolute inset-x-[7.9%] inset-y-[7.6%] overflow-hidden rounded-[3.7%]" style={{ boxShadow: "inset 0 2px 10px rgb(0 0 0 / 0.34), inset 0 0 0 1px rgb(0 0 0 / 0.22)" }}>
                    <SceneArt scene={scene} uid={uid} accent={colors.accent} ink={colors.ink} onLayerRef={handleLayerRef} onMotionRef={handleMotionRef} />
                  </div>
                  {serial ? (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute right-[2.9%] bottom-[11%] font-mono text-[clamp(7.5px,2.4cqi,10px)] leading-none font-bold tracking-[0.14em] uppercase [writing-mode:vertical-rl] rotate-180"
                      style={{ color: colors.ink, opacity: 0.72 }}
                    >
                      {serial}
                    </span>
                  ) : null}
                  <AnimatePresence initial={false}>
                    {isPostmarked ? <PostmarkStamp uid={uid} postmark={postmark} ink={colors.ink} accent={colors.accent} stampCount={stampCount} reduceMotion={Boolean(reduceMotion)} /> : null}
                  </AnimatePresence>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
          <button
            ref={buttonRef}
            type="button"
            aria-label="Postmark the stamp"
            aria-pressed={isPostmarked}
            onClick={onButtonClick}
            onKeyDown={onButtonKeyDown}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onLostPointerCapture={onPointerUp}
            onDragStart={(event) => event.preventDefault()}
            className={cn(
              "absolute inset-0 z-30 min-h-11 min-w-11 touch-pan-y rounded-xl [-webkit-touch-callout:none] focus-visible:outline-2 focus-visible:outline-offset-8 focus-visible:outline-white",
              movable ? "cursor-grab active:cursor-grabbing" : "cursor-pointer",
            )}
          />
        </div>
      </div>
      <span aria-live="polite" className="sr-only">{announcement}</span>
    </div>
  );
}

/* -------------------------------------------------------------------------- hero */

function DefaultBrand({ accent, ink }: { accent: string; ink: string }) {
  return (
    <span className="inline-flex items-center gap-2.5 leading-none">
      <span aria-hidden="true" className="grid size-7 place-items-center rounded-[7px]" style={{ backgroundColor: accent, color: ink }}>
        <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
          <path d="M5.5 16.5 H18.5 C19.6 16.5 20.4 15.6 20.2 14.5 C20 13.1 18.8 12 17.3 12 C17 9 14.5 6.8 11.4 6.8 C8.8 6.8 6.5 8.5 5.7 10.9 C4.1 11.2 2.9 12.6 3.1 14.3 C3.2 15.6 4.2 16.5 5.5 16.5 Z" fill="currentColor" />
          <circle cx="11.5" cy="12.2" r="1.8" fill={accent} />
        </svg>
      </span>
      <span className="text-[22px] font-bold tracking-[-0.03em]">nimbra</span>
    </span>
  );
}

/** Scroll-linked expansion overlay: grows the scene smoothly to fill the hero on scroll without hijacking it. */
function ScrollExpandScene({ uid, scene, accent, ink, progress }: { uid: string; scene: PostageWindowSceneName | ReactNode; accent: string; ink: string; progress: MotionValue<number> }) {
  const insetX = useTransform(progress, [0.06, 0.85], [32, 0]);
  const insetY = useTransform(progress, [0.06, 0.85], [22, 0]);
  const radius = useTransform(progress, [0.06, 0.85], [16, 0]);
  const opacity = useTransform(progress, [0.04, 0.2], [0, 1]);
  // In full before the window reaches the headline, which stays readable even over white shapes.
  const scrimOpacity = useTransform(progress, [0.06, 0.24], [0, 1]);
  const clipPath = useTransform([insetX, insetY, radius], ([x, y, r]: number[]) => `inset(${round(y)}% ${round(x)}% ${round(y)}% ${round(x)}% round ${round(r)}px)`);

  return (
    <motion.div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 overflow-hidden motion-reduce:hidden" style={{ opacity, clipPath }}>
      <SceneArt scene={scene} uid={`${uid}-exp`} accent={accent} ink={ink} preserveAspectRatio="xMidYMid slice" />
      <motion.div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(8_10_24/0.78)_0%,rgb(8_10_24/0.7)_36%,transparent_60%,transparent_72%,rgb(8_10_24/0.82)_92%)]" style={{ opacity: scrimOpacity }} />
    </motion.div>
  );
}

/**
 * A travel-poster hero built around a perforated postage stamp whose picture is a multi-layer
 * parallax window. Tilting shifts each vector layer by depth while clouds drift, the wing flexes,
 * or an airliner crosses; clicking stamps a circular postmark with wavy cancel lines; dragging or
 * pressing arrow keys repositions the stamp inside the hero.
 */
export function PostageWindowHero({
  eyebrow = DEFAULT_EYEBROW,
  title = (<>Send yourself<br />somewhere.</>),
  as: Heading = "h1",
  scene = "wing",
  brand,
  tagline = "Field notes for the road.",
  serial = "NB-4082",
  palette,
  postmark = DEFAULT_POSTMARK,
  tilt = true,
  movable = true,
  drift = true,
  expandOnScroll = false,
  scrollContainer,
  postmarked,
  defaultPostmarked = false,
  onPostmarkedChange,
  className,
  style,
  ...props
}: PostageWindowHeroProps) {
  const uid = useId().replace(/[^\w-]/g, "");
  const reduceMotion = useReducedMotion();
  const rootRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const colors = resolvePalette(scene, palette);

  const { scrollYProgress } = useScroll({ target: rootRef, container: scrollContainer, offset: ["start start", "end end"] });
  const stampScale = useTransform(scrollYProgress, (v) => (reduceMotion ? 1 : 1 + clamp(v / 0.45, 0, 1) * 0.38));
  const stampFade = useTransform(scrollYProgress, (v) => (reduceMotion ? 1 : 1 - clamp((v - 0.16) / 0.18, 0, 1)));

  const stampVisibility = useTransform(stampFade, (v) => (v < 0.05 ? "hidden" : "visible"));

  return (
    <section
      ref={rootRef}
      className={cn("relative w-full overflow-x-clip rounded-3xl", expandOnScroll ? "min-h-[1280px]" : "overflow-hidden", className)}
      style={{ backgroundImage: `linear-gradient(162deg, ${colors.groundFrom} 0%, ${colors.groundMid} 52%, ${colors.groundTo} 100%)`, color: colors.text, ...style }}
      {...props}
    >
      <div
        ref={stageRef}
        className={cn(
          "relative isolate flex w-full flex-col justify-between overflow-hidden rounded-3xl px-5 py-6 sm:px-10 sm:py-9 lg:px-12 lg:py-10",
          expandOnScroll ? "sticky top-0 h-[min(100dvh,640px)] min-h-[540px]" : "min-h-[640px] sm:min-h-[720px]",
        )}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 transition-[background] duration-500 motion-reduce:transition-none"
          style={{ backgroundImage: `radial-gradient(ellipse 68% 58% at 54% 56%, color-mix(in srgb, ${colors.glow} 46%, transparent), transparent 72%)` }}
        />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 mix-blend-overlay" style={{ backgroundImage: `url("${HERO_GRAIN}")`, backgroundRepeat: "repeat" }} />
        {expandOnScroll ? <ScrollExpandScene uid={uid} scene={scene} accent={colors.accent} ink={colors.ink} progress={scrollYProgress} /> : null}

        <header className="relative z-20 max-w-2xl">
          {eyebrow ? (
            <a
              href={eyebrow.href}
              className="group inline-flex min-h-11 items-center gap-1.5 font-sans text-[12px] font-bold tracking-[0.16em] uppercase transition-opacity hover:opacity-85 focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white sm:text-[13px]"
              style={{ color: colors.accent }}
            >
              <span>{eyebrow.label}</span>
              <ArrowUpRight aria-hidden="true" className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transition-none" />
            </a>
          ) : null}
          <Heading className="mt-1 font-sans text-[clamp(2.25rem,5.4vw,4.35rem)] leading-[0.94] font-bold tracking-[-0.04em] [text-wrap:wrap]" style={{ color: colors.text }}>
            {title}
          </Heading>
        </header>

        <motion.div className="relative z-30 my-8 flex flex-1 items-center justify-center sm:my-6" style={expandOnScroll ? { scale: stampScale, opacity: stampFade, visibility: stampVisibility } : undefined}>
          <PostageStamp
            scene={scene}
            serial={serial}
            palette={palette}
            postmark={postmark}
            tilt={tilt}
            movable={movable}
            drift={drift}
            postmarked={postmarked}
            defaultPostmarked={defaultPostmarked}
            onPostmarkedChange={onPostmarkedChange}
            boundsRef={stageRef}
            className={expandOnScroll ? "max-w-[270px]" : undefined}
          />
        </motion.div>

        <footer className="relative z-20 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 pt-2">
          <div className="min-w-0">{brand ?? <DefaultBrand accent={colors.accent} ink={colors.ink} />}</div>
          {tagline ? <p className="text-right text-[13px] font-medium tracking-[-0.01em] sm:text-[14px]" style={{ color: colors.muted }}>{tagline}</p> : null}
        </footer>
      </div>
    </section>
  );
}
