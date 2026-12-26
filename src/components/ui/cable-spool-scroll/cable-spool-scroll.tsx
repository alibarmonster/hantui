"use client";

import {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { useScroll } from "motion/react";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import {
  DETAIL_WEIGHT,
  box,
  boxFaceFrame,
  compose,
  createCamera,
  cylinder,
  faceCircle,
  fmt,
  group,
  isoPathProps,
  plate,
  project,
  type IsoPalette,
  type IsoPath,
  type ProjectedPoint,
  type Vec2,
} from "@/lib/iso-line";
import {
  SPOOL_WINDING_COUNT,
  buildSpool,
  type SpoolScene,
} from "@/lib/iso-parts/spool";

/** One stop linked along the unwinding cable. */
export interface CableSpoolStop {
  /** Stable identifier used for anchor links and `onStopChange`. */
  id: string;
  /** Short heading highlighted left to right when the cable reaches this stop. */
  title: string;
  /** Body copy or custom markup rendered beneath the stop title. */
  content: ReactNode;
}

export interface CableSpoolScrollProps
  extends Omit<ComponentProps<"section">, "children" | "onChange"> {
  /** Ordered stops linked by the cable from spool to socket. @default five sample dispatch stops */
  stops?: readonly CableSpoolStop[];
  /** Controlled progress from `0` (top / first stop) to `1` (bottom / plugged in). Omit to follow scroll. */
  progress?: number;
  /** Scrollable container or page section element to track. Defaults to this section against the page scroller. */
  target?: RefObject<HTMLElement | null>;
  /** Stroke and shadow ink color for the spool, cable, clips and socket. Defaults to a theme-aware ink. */
  ink?: string;
  /** Lit body fill color for the spool, cable core and socket housing. Defaults to a theme-aware warm stone fill. */
  body?: string;
  /** Highlight band color drawn left to right behind reached stop titles. Defaults to a theme-aware sunlit citron. */
  highlight?: string;
  /** Screen width of the unwinding cable in CSS pixels (clamped to `4` through `14`). @default 7.5 */
  cableWidth?: number;
  /** Accessible name for the `<nav>` landmark wrapping the stop links. @default "Cable stops" */
  navLabel?: string;
  /** Called only when the active stop changes. */
  onStopChange?: (stopId: string, index: number) => void;
  /** Additional classes merged onto the root section element. */
  className?: string;
}

/* ----------------------------------------------------------------------------------- constants */

const SVG_NS = "http://www.w3.org/2000/svg";

const SPOOL_VB_X = 28;
const SPOOL_VB_Y = 18;
const SPOOL_VB_W = 230;
const SPOOL_VB_H = 248;
const SPOOL_DRUM_RADIUS_UNITS = 71;
const SPOOL_CAM = createCamera({ scale: 1, origin: [140, 140] });

const SOCKET_VB_W = 90;
const SOCKET_VB_H = 76;
const SOCKET_CAM = createCamera({ scale: 1.24, origin: [45, 34] });

const CSS_PALETTE: IsoPalette = {
  body: "var(--cs-body)",
  ink: "var(--cs-ink)",
};

const HIGHLIGHT_TRANSITION: CSSProperties = {
  transitionProperty: "clip-path",
  transitionDuration: `${Math.round(duration.base * 1000)}ms`,
  transitionTimingFunction: `cubic-bezier(${ease.out.join(", ")})`,
};

/** The clip snaps shut around the cable. */
const JAW = "transition-transform duration-200 ease-out motion-reduce:transition-none";

const DEFAULT_STOPS: readonly CableSpoolStop[] = [
  {
    id: "logged",
    title: "Logged at the workshop bench",
    content: (
      <p>
        Each order is checked against its slip, wrapped in kraft paper, and placed on the outbound
        shelf before the afternoon run.
      </p>
    ),
  },
  {
    id: "collected",
    title: "Collected onto the evening van",
    content: (
      <p>
        The carrier scans the label at pickup, locking the manifest and opening live route tracking
        for the night leg.
      </p>
    ),
  },
  {
    id: "sorted",
    title: "Sorted at the regional depot",
    content: (
      <p>
        Overnight belts weigh the parcel, group it by postal district, and load it into the early
        morning cage for your area.
      </p>
    ),
  },
  {
    id: "dispatched",
    title: "Loaded for the morning round",
    content: (
      <p>
        The courier confirms the delivery window before leaving the yard so you know when to expect
        a knock at the door.
      </p>
    ),
  },
  {
    id: "delivered",
    title: "Signed at your doorstep",
    content: (
      <p>
        The parcel rests dry and upright on the step, the route clip latches shut, and the
        confirmation note arrives in your inbox.
      </p>
    ),
  },
];

/* ---------------------------------------------------------------------------- static geometry */

const INITIAL_SPOOL_SCENE: SpoolScene = buildSpool(SPOOL_CAM, {
  hubAngle: 0,
  visibleWindings: SPOOL_WINDING_COUNT,
  includeLooseCable: false,
});

interface SocketArtworkData {
  readonly paths: readonly IsoPath[];
  readonly boreCenter: ProjectedPoint;
  readonly ledCenter: ProjectedPoint;
}

function buildSocketArtwork(): SocketArtworkData {
  const basePlate = group(
    SOCKET_CAM,
    [
      plate(SOCKET_CAM, {
        center: [0, 0, -10],
        size: [56, 40, 5],
        corner: 5,
        cornerStyle: "chamfer",
        holes: [
          { at: [-21, -13], radius: 2.2, padRadius: 3.8 },
          { at: [21, 13], radius: 2.2, padRadius: 3.8 },
          { at: [-21, 13], radius: 2.2, padRadius: 3.8 },
          { at: [21, -13], radius: 2.2, padRadius: 3.8 },
        ],
        order: 0,
      }),
    ],
    { order: 0, anchor: [0, 0, -10], tag: "socket-base" },
  );

  const housing = group(
    SOCKET_CAM,
    [
      box(SOCKET_CAM, {
        center: [0, 0, 1.5],
        size: [38, 28, 18],
        chamfer: 2.6,
        order: 1,
      }),
    ],
    { order: 1, anchor: [0, 0, 1.5], tag: "socket-housing" },
  );

  const topFrame = boxFaceFrame({ center: [0, 0, 1.5], size: [38, 28, 18] }, "+z");
  const jackCollar = group(
    SOCKET_CAM,
    [
      cylinder(SOCKET_CAM, {
        center: [-5.5, 0, 12.2],
        axis: "z",
        radius: 9.0,
        innerRadius: 4.8,
        length: 3.6,
        boreThrough: false,
        boreDepth: 11,
        grooves: [7.0],
        order: 2,
      }),
    ],
    { order: 2, anchor: [-5.5, 0, 12.2], tag: "socket-jack" },
  );

  const ledBezel = group(
    SOCKET_CAM,
    [
      cylinder(SOCKET_CAM, {
        center: [11, -1.5, 11.4],
        axis: "z",
        radius: 4.3,
        length: 1.8,
        order: 3,
      }),
      ...faceCircle(SOCKET_CAM, topFrame, [11, -1.5], 2.7, {
        kind: "body",
        width: DETAIL_WEIGHT,
        lift: 2.0,
        order: 4,
        tag: "socket-led",
      }),
    ],
    { order: 3, anchor: [11, -1.5, 11.4], tag: "socket-led-unit" },
  );

  return {
    paths: compose(basePlate, housing, jackCollar, ledBezel),
    boreCenter: project(SOCKET_CAM, [-5.5, 0, 14]),
    ledCenter: project(SOCKET_CAM, [11, -1.5, 12.6]),
  };
}

const SOCKET_ART = buildSocketArtwork();

const SPOOL_FLANK_REF = project(SPOOL_CAM, [96, -30, -20]);
const SPOOL_UNDER_REF = project(SPOOL_CAM, [56, -56, -86]);

/* -------------------------------------------------------------------------------- pure helpers */

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

/** Picks dark or light ink with >= 4.5:1 contrast for a hex highlight color. */
function contrastInkFor(color: string): string {
  const hex = color.trim();
  let r = 0;
  let g = 0;
  let b = 0;
  if (/^#[\da-f]{3}$/i.test(hex)) {
    r = parseInt(hex[1] + hex[1], 16) / 255;
    g = parseInt(hex[2] + hex[2], 16) / 255;
    b = parseInt(hex[3] + hex[3], 16) / 255;
  } else if (/^#[\da-f]{6}$/i.test(hex)) {
    r = parseInt(hex.slice(1, 3), 16) / 255;
    g = parseInt(hex.slice(3, 5), 16) / 255;
    b = parseInt(hex.slice(5, 7), 16) / 255;
  } else {
    return "#161412";
  }
  const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const lum = 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  return lum > 0.34 ? "#161412" : "#fafaf9";
}

interface CubicSeg {
  readonly p0: Vec2;
  readonly c1: Vec2;
  readonly c2: Vec2;
  readonly p3: Vec2;
}

interface PathSample {
  readonly x: number;
  readonly y: number;
  readonly len: number;
}

interface MeasuredClip {
  readonly cx: number;
  readonly cy: number;
  readonly leaderX: number;
  readonly cardTop: number;
}

interface MeasuredLayout {
  readonly width: number;
  readonly height: number;
  readonly isCompact: boolean;
  readonly spoolScale: number;
  readonly spoolOriginX: number;
  readonly spoolOriginY: number;
  readonly stopsTop: number;
  readonly clips: readonly MeasuredClip[];
  readonly safeMinX: number;
  readonly safeMaxX: number;
  readonly socketLeft: number;
  readonly socketTop: number;
  readonly socketBoreX: number;
  readonly socketBoreY: number;
}

interface BuiltCable {
  readonly d: string;
  readonly totalLen: number;
  readonly clipLens: readonly number[];
  readonly samples: readonly PathSample[];
}

function evalCubic(seg: CubicSeg, t: number): Vec2 {
  const m = 1 - t;
  const m2 = m * m;
  const t2 = t * t;
  return [
    m2 * m * seg.p0[0] + 3 * m2 * t * seg.c1[0] + 3 * m * t2 * seg.c2[0] + t2 * t * seg.p3[0],
    m2 * m * seg.p0[1] + 3 * m2 * t * seg.c1[1] + 3 * m * t2 * seg.c2[1] + t2 * t * seg.p3[1],
  ];
}

function samplePointAt(samples: readonly PathSample[], targetLen: number): Vec2 {
  if (samples.length === 0) return [0, 0];
  const total = samples[samples.length - 1].len;
  const clamped = clamp(targetLen, 0, total);
  let lo = 0;
  let hi = samples.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].len <= clamped) lo = mid;
    else hi = mid;
  }
  const a = samples[lo];
  const b = samples[hi];
  const span = b.len - a.len;
  if (span <= 1e-4) return [b.x, b.y];
  const t = (clamped - a.len) / span;
  return [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t];
}

function toRootPoint(layout: MeasuredLayout, vx: number, vy: number): Vec2 {
  return [
    layout.spoolOriginX + (vx - SPOOL_VB_X) * layout.spoolScale,
    layout.spoolOriginY + (vy - SPOOL_VB_Y) * layout.spoolScale,
  ];
}

/**
 * Builds one continuous C1-smooth cubic Bezier cable path from the spool's active `cableExitPoint`,
 * around the spool rim, under the spool, through every measured stop clip, and straight into the
 * socket jack bore. Slack and fast-scroll swing stay strictly inside `[safeMinX, safeMaxX]`.
 */
function buildCablePath(
  layout: MeasuredLayout,
  spoolScene: SpoolScene,
  progress: number,
  sway: number,
): BuiltCable {
  const anchor = spoolScene.cableExitAnchor;
  const exitPt = toRootPoint(layout, spoolScene.cableExitPoint.x, spoolScene.cableExitPoint.y);
  const tanProj = project(SPOOL_CAM, [anchor[0] + 52, anchor[1] - 6, anchor[2] - 32]);
  const exitNext = toRootPoint(layout, tanProj.x, tanProj.y);
  const exDx = exitNext[0] - exitPt[0];
  const exDy = exitNext[1] - exitPt[1];
  const exLen = Math.hypot(exDx, exDy) || 1;
  const exitTan: Vec2 = [exDx / exLen, exDy / exLen];

  const flankPt = toRootPoint(layout, SPOOL_FLANK_REF.x + 8, SPOOL_FLANK_REF.y + 4);
  const flankTan: Vec2 = [-0.26, 0.966];

  const underPt = toRootPoint(layout, SPOOL_UNDER_REF.x, Math.max(SPOOL_UNDER_REF.y, 266));
  const underTan: Vec2 = [-0.996, 0.085];

  const segs: CubicSeg[] = [];
  const d0 = Math.hypot(flankPt[0] - exitPt[0], flankPt[1] - exitPt[1]);
  segs.push({
    p0: exitPt,
    c1: [exitPt[0] + exitTan[0] * d0 * 0.44, exitPt[1] + exitTan[1] * d0 * 0.44],
    c2: [flankPt[0] - flankTan[0] * d0 * 0.34, flankPt[1] - flankTan[1] * d0 * 0.34],
    p3: flankPt,
  });

  const d1 = Math.hypot(underPt[0] - flankPt[0], underPt[1] - flankPt[1]);
  segs.push({
    p0: flankPt,
    c1: [flankPt[0] + flankTan[0] * d1 * 0.44, flankPt[1] + flankTan[1] * d1 * 0.44],
    c2: [underPt[0] - underTan[0] * d1 * 0.44, underPt[1] - underTan[1] * d1 * 0.44],
    p3: underPt,
  });

  const socketCableEnd: Vec2 = [layout.socketBoreX, layout.socketBoreY - 1];
  const clipSegIndices: number[] = [];

  if (layout.clips.length > 0) {
    const firstClip: Vec2 = [layout.clips[0].cx, layout.clips[0].cy];
    const entryY = Math.min(firstClip[1] - 16, Math.max(underPt[1] + 18, layout.stopsTop - 4));
    const entryPt: Vec2 = [firstClip[0], entryY];
    const spanX = underPt[0] - entryPt[0];
    const bendH = Math.max(20, entryPt[1] - underPt[1]);
    const leadHandleX = clamp(spanX * 0.62, 0, layout.isCompact ? 115 : 72);

    segs.push({
      p0: underPt,
      c1: [
        underPt[0] + underTan[0] * leadHandleX,
        underPt[1] + underTan[1] * Math.min(Math.abs(spanX) * 0.25, 10),
      ],
      c2: [entryPt[0], entryPt[1] - bendH * 0.9],
      p3: entryPt,
    });

    const leadDy = Math.max(8, firstClip[1] - entryPt[1]);
    segs.push({
      p0: entryPt,
      c1: [entryPt[0], entryPt[1] + leadDy * 0.5],
      c2: [firstClip[0], firstClip[1] - leadDy * 0.5],
      p3: firstClip,
    });
    clipSegIndices.push(segs.length - 1);

    const clampSafeX = (x: number) => clamp(x, layout.safeMinX, layout.safeMaxX);
    const clipCount = layout.clips.length;
    for (let i = 0; i < clipCount - 1; i++) {
      const a: Vec2 = [layout.clips[i].cx, layout.clips[i].cy];
      const b: Vec2 = [layout.clips[i + 1].cx, layout.clips[i + 1].cy];
      const dy = Math.max(12, b[1] - a[1]);
      const segFrac = (i + 1) / clipCount;
      const tension = clamp01((progress - segFrac) * 2.4);
      const sagAmount = (layout.isCompact ? 6 : 12.5) * (1 - 0.72 * tension);
      const dir = layout.isCompact ? -1 : i % 2 === 0 ? 1 : -1;
      const segSway = sway * Math.sin(i * 1.8 + 0.7) * (1 - 0.55 * tension);

      const c1x = clampSafeX(a[0] + dir * sagAmount * 0.45 + segSway);
      const c2x = clampSafeX(b[0] + dir * sagAmount * 0.75 + segSway);
      segs.push({
        p0: a,
        c1: [c1x, a[1] + dy * (0.44 + 0.12 * (1 - tension))],
        c2: [c2x, b[1] - dy * (0.36 - 0.08 * (1 - tension))],
        p3: b,
      });
      clipSegIndices.push(segs.length - 1);
    }

    const lastClip: Vec2 = [layout.clips[clipCount - 1].cx, layout.clips[clipCount - 1].cy];
    const tailDy = Math.max(16, socketCableEnd[1] - lastClip[1]);
    const tailTension = clamp01((progress - 0.85) * 6);
    const tailSway = sway * 0.45 * (1 - 0.65 * tailTension);
    segs.push({
      p0: lastClip,
      c1: [clampSafeX(lastClip[0] + tailSway), lastClip[1] + tailDy * 0.48],
      c2: [socketCableEnd[0], socketCableEnd[1] - tailDy * 0.48],
      p3: socketCableEnd,
    });
  } else {
    const spanX = underPt[0] - socketCableEnd[0];
    const leadHandleX = clamp(spanX * 0.6, 0, 90);
    segs.push({
      p0: underPt,
      c1: [underPt[0] + underTan[0] * leadHandleX, underPt[1] + 6],
      c2: [socketCableEnd[0], socketCableEnd[1] - 32],
      p3: socketCableEnd,
    });
  }

  const samples: PathSample[] = [];
  let accLen = 0;
  let prev = segs[0].p0;
  samples.push({ x: prev[0], y: prev[1], len: 0 });
  const segEndLen: number[] = [];

  for (let s = 0; s < segs.length; s++) {
    const seg = segs[s];
    const steps = 20;
    for (let k = 1; k <= steps; k++) {
      const pt = evalCubic(seg, k / steps);
      accLen += Math.hypot(pt[0] - prev[0], pt[1] - prev[1]);
      samples.push({ x: pt[0], y: pt[1], len: accLen });
      prev = pt;
    }
    segEndLen.push(accLen);
  }

  let d = `M${fmt(segs[0].p0[0])} ${fmt(segs[0].p0[1])}`;
  for (let s = 0; s < segs.length; s++) {
    const seg = segs[s];
    d += `C${fmt(seg.c1[0])} ${fmt(seg.c1[1])} ${fmt(seg.c2[0])} ${fmt(seg.c2[1])} ${fmt(seg.p3[0])} ${fmt(seg.p3[1])}`;
  }

  return {
    d,
    totalLen: accLen,
    clipLens: clipSegIndices.map((idx) => segEndLen[idx]),
    samples,
  };
}

/* ----------------------------------------------------------------------- scroll & DOM helpers */

interface ScrollBounds {
  readonly scroller: HTMLElement | null;
  readonly scrollPos: number;
  readonly start: number;
  readonly end: number;
  readonly maxScroll: number;
}

function isScrollableContainer(el: HTMLElement): boolean {
  const style = window.getComputedStyle(el);
  const oy = style.overflowY;
  return oy === "auto" || oy === "scroll" || oy === "overlay";
}

function computeScrollBand(
  elTop: number,
  elH: number,
  viewH: number,
  maxScroll: number,
): { start: number; end: number } {
  let start = clamp(elTop, 0, maxScroll);
  let end = clamp(elTop + elH - viewH, 0, maxScroll);

  if (end - start < 16) {
    start = Math.max(0, elTop - viewH * 0.72);
    end = Math.min(maxScroll, elTop + elH - viewH * 0.28);
  }
  if (end - start < 16) {
    start = 0;
    end = maxScroll;
  }
  return { start, end };
}

function measureScrollBounds(
  rootEl: HTMLElement,
  targetEl: HTMLElement | null,
): ScrollBounds {
  if (targetEl && isScrollableContainer(targetEl)) {
    const viewH = targetEl.clientHeight;
    const maxScroll = Math.max(0, targetEl.scrollHeight - viewH);
    const scrollPos = targetEl.scrollTop;
    if (maxScroll <= 1) {
      return { scroller: targetEl, scrollPos: 0, start: 0, end: 0, maxScroll: 0 };
    }
    if (targetEl === rootEl) {
      return { scroller: targetEl, scrollPos, start: 0, end: maxScroll, maxScroll };
    }
    const sRect = targetEl.getBoundingClientRect();
    const eRect = rootEl.getBoundingClientRect();
    const elTop = eRect.top - sRect.top + scrollPos;
    const elH = eRect.height;
    if (elTop <= 64 && elTop + elH >= targetEl.scrollHeight - 64) {
      return { scroller: targetEl, scrollPos, start: 0, end: maxScroll, maxScroll };
    }
    const { start, end } = computeScrollBand(elTop, elH, viewH, maxScroll);
    return { scroller: targetEl, scrollPos, start, end, maxScroll };
  }

  const measureEl = targetEl ?? rootEl;
  const doc = document.documentElement;
  const viewH = window.innerHeight || doc.clientHeight;
  const maxScroll = Math.max(0, doc.scrollHeight - viewH);
  const scrollPos = window.scrollY;
  if (maxScroll <= 1) {
    return { scroller: null, scrollPos: 0, start: 0, end: 0, maxScroll: 0 };
  }
  const rect = measureEl.getBoundingClientRect();
  const elTop = rect.top + scrollPos;
  const elH = rect.height;
  const { start, end } = computeScrollBand(elTop, elH, viewH, maxScroll);
  return { scroller: null, scrollPos, start, end, maxScroll };
}

function progressFromBounds(bounds: ScrollBounds): number {
  const span = bounds.end - bounds.start;
  if (span <= 1) return 0;
  if (bounds.scrollPos <= bounds.start + 1.5) return 0;
  if (bounds.scrollPos >= bounds.end - 1.5) return 1;
  return clamp01((bounds.scrollPos - bounds.start) / span);
}

/** Updates an SVG `<g>` element's `<path>` children in place without recreating nodes unnecessarily. */
function syncIsoGroup(groupEl: SVGGElement | null, paths: readonly IsoPath[]): void {
  if (!groupEl) return;
  const existing = groupEl.children;
  for (let i = 0; i < paths.length; i++) {
    const attrs = isoPathProps(paths[i], CSS_PALETTE);
    let node = existing[i] as SVGPathElement | undefined;
    if (!node) {
      node = document.createElementNS(SVG_NS, "path");
      groupEl.appendChild(node);
    }
    node.setAttribute("d", attrs.d);
    node.setAttribute("fill", attrs.fill);
    node.setAttribute("stroke", attrs.stroke);
    if (attrs.strokeWidth !== undefined) {
      node.setAttribute("stroke-width", String(attrs.strokeWidth));
    } else {
      node.removeAttribute("stroke-width");
    }
    if (attrs.strokeLinecap) {
      node.setAttribute("stroke-linecap", attrs.strokeLinecap);
    } else {
      node.removeAttribute("stroke-linecap");
    }
    if (attrs.strokeLinejoin) {
      node.setAttribute("stroke-linejoin", attrs.strokeLinejoin);
    } else {
      node.removeAttribute("stroke-linejoin");
    }
    if (attrs.fillRule) {
      node.setAttribute("fill-rule", attrs.fillRule);
    } else {
      node.removeAttribute("fill-rule");
    }
  }
  while (groupEl.children.length > paths.length) {
    groupEl.lastChild?.remove();
  }
}

/* ---------------------------------------------------------------------------- isolated artwork */

function IsoPathList({
  paths,
  ledRef,
}: {
  readonly paths: readonly IsoPath[];
  readonly ledRef?: RefObject<SVGPathElement | null>;
}) {
  return (
    <>
      {paths.map((p, index) => {
        const attrs = isoPathProps(p, CSS_PALETTE);
        const isLed = p.tag === "socket-led";
        return (
          <path
            key={index}
            ref={isLed ? ledRef : undefined}
            d={attrs.d}
            fill={isLed ? "var(--cs-led-off)" : attrs.fill}
            stroke={attrs.stroke}
            strokeWidth={attrs.strokeWidth}
            strokeLinecap={attrs.strokeLinecap}
            strokeLinejoin={attrs.strokeLinejoin}
            fillRule={attrs.fillRule}
          />
        );
      })}
    </>
  );
}

interface SpoolRefs {
  readonly svgRef: RefObject<SVGSVGElement | null>;
  readonly coreRef: RefObject<SVGGElement | null>;
  readonly windingsRef: RefObject<SVGGElement | null>;
  readonly windingFaceRef: RefObject<SVGGElement | null>;
  readonly frontFlangeRef: RefObject<SVGGElement | null>;
  readonly hubRef: RefObject<SVGGElement | null>;
}

/**
 * Memoized spool SVG so parent `currentStop` updates never reconcile over imperatively rotated
 * spool sub-groups. Initial SSR markup matches the exact `buildSpool` geometry at rest.
 */
const SpoolArtwork = memo(function SpoolArtwork({
  svgRef,
  coreRef,
  windingsRef,
  windingFaceRef,
  frontFlangeRef,
  hubRef,
}: SpoolRefs) {
  return (
    <svg
      ref={svgRef}
      viewBox={`${SPOOL_VB_X} ${SPOOL_VB_Y} ${SPOOL_VB_W} ${SPOOL_VB_H}`}
      aria-hidden="true"
      focusable="false"
      className="block h-auto w-[172px] select-none @[640px]:w-[244px]"
    >
      <g data-part="spool-back-flange">
        <IsoPathList paths={INITIAL_SPOOL_SCENE.backFlange.paths} />
      </g>
      <g ref={coreRef} data-part="spool-core">
        <IsoPathList paths={INITIAL_SPOOL_SCENE.core.paths} />
      </g>
      <g ref={windingsRef} data-part="spool-windings">
        {INITIAL_SPOOL_SCENE.windings.map((winding) => {
          const attrs = isoPathProps(winding.paths[0], CSS_PALETTE);
          return (
            <path
              key={winding.id}
              data-winding={winding.index}
              d={attrs.d}
              fill={attrs.fill}
              stroke={attrs.stroke}
              strokeWidth={attrs.strokeWidth}
              strokeLinecap={attrs.strokeLinecap}
              strokeLinejoin={attrs.strokeLinejoin}
              fillRule={attrs.fillRule}
            />
          );
        })}
      </g>
      <g ref={windingFaceRef} data-part="spool-winding-face">
        <IsoPathList paths={INITIAL_SPOOL_SCENE.windingFace.paths} />
      </g>
      <g ref={frontFlangeRef} data-part="spool-front-flange">
        <IsoPathList paths={INITIAL_SPOOL_SCENE.frontFlange.paths} />
      </g>
      <g ref={hubRef} data-part="spool-hub">
        <IsoPathList paths={INITIAL_SPOOL_SCENE.hub.paths} />
      </g>
    </svg>
  );
});

interface OverlayRefs {
  readonly svgRef: RefObject<SVGSVGElement | null>;
  readonly guidePathRef: RefObject<SVGPathElement | null>;
  readonly cableOuterRef: RefObject<SVGPathElement | null>;
  readonly cableCoreRef: RefObject<SVGPathElement | null>;
  readonly cableDetailRef: RefObject<SVGPathElement | null>;
  readonly clipsBackGroupRef: RefObject<SVGGElement | null>;
  readonly clipsFrontGroupRef: RefObject<SVGGElement | null>;
  readonly socketGroupRef: RefObject<SVGGElement | null>;
  readonly socketLedRef: RefObject<SVGPathElement | null>;
  readonly socketGlowRef: RefObject<SVGGElement | null>;
  readonly plugGroupRef: RefObject<SVGGElement | null>;
  readonly plugPinRef: RefObject<SVGGElement | null>;
}

/**
 * Memoized decorative SVG overlay holding the blueprint guide path, clips, isometric socket,
 * three-stroke paid-out cable, and moving stepped plug. All motion runs via direct DOM writes.
 */
const CableOverlay = memo(function CableOverlay({
  stopCount,
  cableWidth,
  svgRef,
  guidePathRef,
  cableOuterRef,
  cableCoreRef,
  cableDetailRef,
  clipsBackGroupRef,
  clipsFrontGroupRef,
  socketGroupRef,
  socketLedRef,
  socketGlowRef,
  plugGroupRef,
  plugPinRef,
}: OverlayRefs & {
  readonly stopCount: number;
  readonly cableWidth: number;
}) {
  const coreWidth = Math.max(2, cableWidth - 3.2);
  const clipIndices = useMemo(() => Array.from({ length: stopCount }, (_, i) => i), [stopCount]);

  return (
    <svg
      ref={svgRef}
      aria-hidden="true"
      focusable="false"
      className="pointer-events-none absolute inset-0 z-[3] h-full w-full overflow-visible opacity-0 transition-opacity duration-200 motion-reduce:transition-none"
    >
      {/* Subtle blueprint route ahead of the plug */}
      <path
        ref={guidePathRef}
        d=""
        fill="none"
        stroke="var(--cs-guide)"
        strokeOpacity={0.22}
        strokeWidth={1.4}
        strokeDasharray="2 6"
        strokeLinecap="round"
      />

      {/* Mounting brackets and dashed leader lines behind the cable */}
      <g ref={clipsBackGroupRef}>
        {clipIndices.map((idx) => (
          <g key={idx} data-clip-back={idx}>
            <line
              data-leader-line
              x1="0"
              y1="0"
              x2="0"
              y2="0"
              stroke="var(--cs-guide)"
              strokeOpacity={0.34}
              strokeWidth={1.2}
              strokeDasharray="2 3"
            />
            <circle
              data-leader-dot
              cx="0"
              cy="0"
              r="2.2"
              fill="var(--cs-body)"
              stroke="var(--cs-ink)"
              strokeWidth={1.2}
            />
            <g data-bracket transform="translate(0 0)">
              <rect
                x="-11"
                y="-8"
                width="22"
                height="16"
                rx="4"
                fill="var(--cs-body)"
                stroke="var(--cs-ink)"
                strokeWidth={1.6}
              />
              <circle cx="-7" cy="0" r="1.4" fill="var(--cs-ink)" />
              <circle cx="7" cy="0" r="1.4" fill="var(--cs-ink)" />
            </g>
          </g>
        ))}
      </g>

      {/* Isometric panel socket at the bottom of the cable rail */}
      <g ref={socketGroupRef} data-plugged="false" transform="translate(0 0)">
        <IsoPathList paths={SOCKET_ART.paths} ledRef={socketLedRef} />
        <g ref={socketGlowRef} opacity={0}>
          <circle
            cx={fmt(SOCKET_ART.ledCenter.x)}
            cy={fmt(SOCKET_ART.ledCenter.y)}
            r="8"
            fill="var(--cs-led-on)"
            opacity={0.32}
          />
          <circle
            cx={fmt(SOCKET_ART.ledCenter.x - 0.8)}
            cy={fmt(SOCKET_ART.ledCenter.y - 0.8)}
            r="1.05"
            fill="#ffffff"
            opacity={0.92}
          />
        </g>
      </g>

      {/* Paid-out cable: three synchronized strokes sharing one path and stroke-dashoffset */}
      <path
        ref={cableOuterRef}
        d=""
        fill="none"
        stroke="var(--cs-ink)"
        strokeWidth={fmt(cableWidth)}
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
      <path
        ref={cableCoreRef}
        d=""
        fill="none"
        stroke="var(--cs-body)"
        strokeWidth={fmt(coreWidth)}
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
      <path
        ref={cableDetailRef}
        d=""
        fill="none"
        stroke="var(--cs-ink)"
        strokeOpacity={0.6}
        strokeWidth={0.95}
        strokeLinecap="butt"
        strokeLinejoin="round"
        transform="translate(0.85, 0.65)"
      />

      {/* Hinged clamp jaws in front of the cable */}
      <g ref={clipsFrontGroupRef}>
        {clipIndices.map((idx) => (
          <g key={idx} data-clip-front={idx} transform="translate(0 0)">
            <circle
              data-clip-halo
              cx="0"
              cy="0"
              r="14.5"
              fill="none"
              stroke="var(--cs-hl)"
              strokeWidth={2.4}
              opacity={0}
            />
            <g data-jaw-left="" className={JAW} style={{ transform: "translateX(-7px) rotate(-28deg)" }}>
              <path
                d="M0 -5.4 L7.5 -5.4 Q9 -5.4 9 -3.4 L9 3.4 Q9 5.4 7.5 5.4 L0 5.4 Z"
                fill="var(--cs-body)"
                stroke="var(--cs-ink)"
                strokeWidth={1.5}
                strokeLinejoin="round"
              />
            </g>
            <g data-jaw-right="" className={JAW} style={{ transform: "translateX(7px) rotate(28deg)" }}>
              <path
                d="M0 -5.4 L-7.5 -5.4 Q-9 -5.4 -9 -3.4 L-9 3.4 Q-9 5.4 -7.5 5.4 L0 5.4 Z"
                fill="var(--cs-body)"
                stroke="var(--cs-ink)"
                strokeWidth={1.5}
                strokeLinejoin="round"
              />
            </g>
            <circle
              data-clip-pip
              cx="0"
              cy="0"
              r="2.6"
              fill="var(--cs-body)"
              stroke="var(--cs-ink)"
              strokeWidth={1.4}
            />
          </g>
        ))}
      </g>

      {/* Stepped industrial plug riding the tip of the unwinding cable */}
      <g ref={plugGroupRef} transform="translate(0 0)">
        <g ref={plugPinRef}>
          <path
            d="M2 -1.8 L10.5 -1.4 L14 0 L10.5 1.4 L2 1.8 Z"
            fill="var(--cs-body)"
            stroke="var(--cs-ink)"
            strokeWidth={1.5}
            strokeLinejoin="round"
          />
          <path
            d="M-1 -3.0 L2.5 -2.6 L2.5 2.6 L-1 3.0 Z"
            fill="var(--cs-body)"
            stroke="var(--cs-ink)"
            strokeWidth={1.5}
            strokeLinejoin="round"
          />
        </g>
        <rect
          x="-12.5"
          y="-5.2"
          width="12"
          height="10.4"
          rx="2.2"
          fill="var(--cs-body)"
          stroke="var(--cs-ink)"
          strokeWidth={1.8}
        />
        <path
          d="M-12 1.8 L-1 1.8 L-1 4.6 Q-1 5.2 -2 5.2 L-11 5.2 Q-12 5.2 -12 4.4 Z"
          fill="var(--cs-ink)"
          opacity={0.92}
        />
        <line x1="-9" y1="-4.6" x2="-9" y2="1.6" stroke="var(--cs-ink)" strokeWidth={1} />
        <line x1="-5.8" y1="-4.6" x2="-5.8" y2="1.6" stroke="var(--cs-ink)" strokeWidth={1} />
        <rect
          x="-15.8"
          y="-4.2"
          width="3.6"
          height="8.4"
          rx="1"
          fill="var(--cs-body)"
          stroke="var(--cs-ink)"
          strokeWidth={1.6}
        />
        <path
          d="M-21 -3.0 L-15.6 -3.8 L-15.6 3.8 L-21 3.0 Z"
          fill="var(--cs-body)"
          stroke="var(--cs-ink)"
          strokeWidth={1.6}
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
});

/* ---------------------------------------------------------------------------- main component */

interface RuntimeState {
  layout: MeasuredLayout | null;
  restingClipFracs: number[];
  restingTotalLen: number;
  targetProgress: number;
  displayProgress: number;
  swayPos: number;
  swayVel: number;
  inView: boolean;
  reducedMotion: boolean;
  lastFrameTime: number;
  rafId: number | null;
  lastSpoolAngle: number;
  lastVisibleWindings: number;
  lastSpoolScene: SpoolScene;
  currentStop: number;
  lastPlugged: boolean;
  clipStates: number[];
}

/**
 * Scroll-linked reading progress rendered as a physical cable paying out from an isometric spool.
 * As you scroll through the section (or a scrollable `target` container, or drive `progress`
 * directly), the spool hub turns proportionally to the length paid out, windings peel away row by
 * row, the hanging cable tightens between stops, clips latch shut, stop titles draw their highlight
 * left to right, and the plug clicks into the bottom socket to illuminate its indicator light.
 */
export function CableSpoolScroll({
  stops = DEFAULT_STOPS,
  progress,
  target,
  ink,
  body,
  highlight,
  cableWidth = 7.5,
  navLabel = "Cable stops",
  onStopChange,
  className,
  style,
  ...props
}: CableSpoolScrollProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const clampedCableWidth = clamp(cableWidth, 4, 14);
  const stopCount = stops.length;
  const initialStop =
    progress !== undefined && stopCount > 0
      ? Math.min(stopCount - 1, Math.floor(clamp01(progress) * stopCount))
      : 0;

  const [currentStop, setCurrentStop] = useState(initialStop);

  const rootRef = useRef<HTMLElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const socketAnchorRef = useRef<HTMLDivElement>(null);

  const spoolSvgRef = useRef<SVGSVGElement>(null);
  const spoolCoreRef = useRef<SVGGElement>(null);
  const spoolWindingsRef = useRef<SVGGElement>(null);
  const spoolWindingFaceRef = useRef<SVGGElement>(null);
  const spoolFrontFlangeRef = useRef<SVGGElement>(null);
  const spoolHubRef = useRef<SVGGElement>(null);

  const overlaySvgRef = useRef<SVGSVGElement>(null);
  const guidePathRef = useRef<SVGPathElement>(null);
  const cableOuterRef = useRef<SVGPathElement>(null);
  const cableCoreRef = useRef<SVGPathElement>(null);
  const cableDetailRef = useRef<SVGPathElement>(null);
  const clipsBackGroupRef = useRef<SVGGElement>(null);
  const clipsFrontGroupRef = useRef<SVGGElement>(null);
  const socketGroupRef = useRef<SVGGElement>(null);
  const socketLedRef = useRef<SVGPathElement>(null);
  const socketGlowRef = useRef<SVGGElement>(null);
  const plugGroupRef = useRef<SVGGElement>(null);
  const plugPinRef = useRef<SVGGElement>(null);

  const latestRef = useRef({
    stops,
    progress,
    target,
    onStopChange,
  });

  useEffect(() => {
    latestRef.current = { stops, progress, target, onStopChange };
  }, [stops, progress, target, onStopChange]);

  const runtimeRef = useRef<RuntimeState>({
    layout: null,
    restingClipFracs: [],
    restingTotalLen: 1,
    targetProgress: progress !== undefined ? clamp01(progress) : 0,
    displayProgress: progress !== undefined ? clamp01(progress) : 0,
    swayPos: 0,
    swayVel: 0,
    inView: true,
    reducedMotion: false,
    lastFrameTime: 0,
    rafId: null,
    lastSpoolAngle: 0,
    lastVisibleWindings: SPOOL_WINDING_COUNT,
    lastSpoolScene: INITIAL_SPOOL_SCENE,
    currentStop: initialStop,
    lastPlugged: false,
    clipStates: [],
  });

  // Subscribe to Motion's shared passive window scroll value for zero-overhead page scroll tracking.
  const { scrollY: windowScrollY } = useScroll();

  const applyFrame = useCallback((p: number, sway: number, reduced: boolean) => {
    const rt = runtimeRef.current;
    const layout = rt.layout;
    if (!layout) return;

    // 1. Update spool rotation and active windings (static resting pose under reduced motion).
    const drumRadiusPx = Math.max(24, SPOOL_DRUM_RADIUS_UNITS * layout.spoolScale);
    const paidOutLenPx = p * rt.restingTotalLen;
    // Clockwise on screen unwinds the cable off the upper-right coil shoulder.
    const nextAngle = reduced ? 0 : -(paidOutLenPx / drumRadiusPx);
    const nextWindings = reduced
      ? SPOOL_WINDING_COUNT
      : Math.max(1, Math.round(SPOOL_WINDING_COUNT - p * (SPOOL_WINDING_COUNT - 1)));

    const windingsChanged = nextWindings !== rt.lastVisibleWindings;
    const angleChanged = Math.abs(nextAngle - rt.lastSpoolAngle) >= 0.032;

    if (windingsChanged || angleChanged) {
      const nextScene = buildSpool(SPOOL_CAM, {
        hubAngle: nextAngle,
        visibleWindings: nextWindings,
        includeLooseCable: false,
      });
      syncIsoGroup(spoolCoreRef.current, nextScene.core.paths);
      syncIsoGroup(spoolWindingFaceRef.current, nextScene.windingFace.paths);
      syncIsoGroup(spoolFrontFlangeRef.current, nextScene.frontFlange.paths);
      syncIsoGroup(spoolHubRef.current, nextScene.hub.paths);

      if (windingsChanged && spoolWindingsRef.current) {
        const children = spoolWindingsRef.current.children;
        for (let i = 0; i < children.length; i++) {
          const el = children[i] as SVGPathElement;
          el.style.display = i < nextWindings ? "" : "none";
        }
      }

      rt.lastSpoolAngle = nextAngle;
      rt.lastVisibleWindings = nextWindings;
      rt.lastSpoolScene = nextScene;
    }

    // 2. Build cable path from the spool's active exit point through every measured clip to socket.
    const cable = buildCablePath(layout, rt.lastSpoolScene, reduced ? 1 : p, reduced ? 0 : sway);
    const totalLen = Math.max(1, cable.totalLen);
    const firstClipLen = cable.clipLens.length > 0 ? cable.clipLens[0] : 0;
    const startLen = cable.clipLens.length > 0 ? Math.min(totalLen, firstClipLen + 34) : 0;
    const virtualLen = startLen + p * Math.max(0, totalLen - startLen);
    const drawnLen = reduced ? totalLen : virtualLen;
    const plugged = reduced ? true : p >= 0.985;

    // 3. Determine active stop from virtual progress (so reduced motion still highlights stops).
    const count = layout.clips.length;
    let nextStop = 0;
    if (count > 0) {
      if (p >= 0.995) {
        nextStop = count - 1;
      } else {
        for (let i = 0; i < count; i++) {
          if (virtualLen >= cable.clipLens[i] - 2) {
            nextStop = i;
          }
        }
      }
    }

    // 4. Write cable path and stroke-dashoffset directly to SVG nodes.
    if (guidePathRef.current) {
      guidePathRef.current.setAttribute("d", cable.d);
      guidePathRef.current.style.opacity = reduced ? "0" : "";
    }
    const cableStrokeLen = Math.max(0, drawnLen - 19);
    const dashArray = fmt(totalLen);
    const dashOffset = fmt(Math.max(0, totalLen - cableStrokeLen));
    for (const pathEl of [cableOuterRef.current, cableCoreRef.current, cableDetailRef.current]) {
      if (!pathEl) continue;
      pathEl.setAttribute("d", cable.d);
      pathEl.setAttribute("stroke-dasharray", dashArray);
      pathEl.setAttribute("stroke-dashoffset", dashOffset);
    }

    // 5. Position the moving plug along the cable tip tangent (seated vertically in socket at end).
    if (plugGroupRef.current) {
      const collar = samplePointAt(cable.samples, drawnLen);
      const rear = samplePointAt(cable.samples, drawnLen - 12);
      const angleDeg = plugged
        ? 90
        : (Math.atan2(collar[1] - rear[1], collar[0] - rear[0]) * 180) / Math.PI;
      plugGroupRef.current.setAttribute(
        "transform",
        `translate(${fmt(collar[0])} ${fmt(collar[1])}) rotate(${fmt(angleDeg)})`,
      );
    }
    if (plugPinRef.current) {
      plugPinRef.current.style.display = plugged ? "none" : "";
    }

    // 6. Toggle socket LED state directly on the SVG nodes.
    if (plugged !== rt.lastPlugged) {
      rt.lastPlugged = plugged;
      socketGroupRef.current?.setAttribute("data-plugged", plugged ? "true" : "false");
      if (socketLedRef.current) {
        socketLedRef.current.setAttribute(
          "fill",
          plugged ? "var(--cs-led-on)" : "var(--cs-led-off)",
        );
      }
      if (socketGlowRef.current) {
        socketGlowRef.current.setAttribute("opacity", plugged ? "1" : "0");
      }
    }

    // 7. Update mechanical clip jaws (open -> latched closed) and active ring directly on SVG.
    if (clipsFrontGroupRef.current) {
      const clipNodes = clipsFrontGroupRef.current.children;
      for (let i = 0; i < clipNodes.length; i++) {
        const closed = i <= nextStop;
        const isCurrent = i === nextStop;
        const code = (closed ? 1 : 0) | (isCurrent ? 2 : 0);
        if (rt.clipStates[i] === code) continue;
        rt.clipStates[i] = code;

        const g = clipNodes[i] as SVGGElement;
        const jawL = g.querySelector<SVGGElement>("[data-jaw-left]");
        const jawR = g.querySelector<SVGGElement>("[data-jaw-right]");
        const pip = g.querySelector("[data-clip-pip]");
        const halo = g.querySelector("[data-clip-halo]");
        const angle = closed ? 0 : 28;
        if (jawL) jawL.style.transform = `translateX(-7px) rotate(${-angle}deg)`;
        if (jawR) jawR.style.transform = `translateX(7px) rotate(${angle}deg)`;
        pip?.setAttribute("fill", closed ? "var(--cs-hl)" : "var(--cs-body)");
        halo?.setAttribute("opacity", isCurrent ? "0.9" : "0");
      }
    }

    // 8. Commit React state ONLY when the current stop changes.
    if (count > 0 && nextStop !== rt.currentStop) {
      rt.currentStop = nextStop;
      setCurrentStop(nextStop);
      const stop = latestRef.current.stops[nextStop];
      if (stop) {
        latestRef.current.onStopChange?.(stop.id, nextStop);
      }
    }
  }, []);

  const wakeLoop = useCallback(() => {
    const rt = runtimeRef.current;
    if (rt.rafId !== null) return;
    if (!rt.inView || (typeof document !== "undefined" && document.visibilityState === "hidden")) {
      return;
    }

    rt.lastFrameTime = performance.now();
    const step = (now: number) => {
      rt.rafId = null;
      if (!rt.inView || document.visibilityState === "hidden") return;

      const dt = Math.min(Math.max((now - rt.lastFrameTime) / 1000, 0.004), 1 / 30);
      rt.lastFrameTime = now;

      if (rt.reducedMotion) {
        rt.displayProgress = rt.targetProgress;
        rt.swayPos = 0;
        rt.swayVel = 0;
        applyFrame(rt.displayProgress, 0, true);
        return;
      }

      const prev = rt.displayProgress;
      const alpha = 1 - Math.exp(-22 * dt);
      rt.displayProgress += (rt.targetProgress - rt.displayProgress) * alpha;

      const velocity = clamp((rt.displayProgress - prev) / dt, -5.5, 5.5);
      const push = velocity * 24;
      const stiffness = 115;
      const damping = 9.5;
      rt.swayVel += (push - stiffness * rt.swayPos - damping * rt.swayVel) * dt;
      rt.swayPos = clamp(rt.swayPos + rt.swayVel * dt, -18, 18);

      const settled =
        Math.abs(rt.targetProgress - rt.displayProgress) < 0.0003 &&
        Math.abs(rt.swayPos) < 0.04 &&
        Math.abs(rt.swayVel) < 0.04;

      if (settled) {
        rt.displayProgress = rt.targetProgress;
        rt.swayPos = 0;
        rt.swayVel = 0;
        applyFrame(rt.displayProgress, 0, false);
        return;
      }

      applyFrame(rt.displayProgress, rt.swayPos, false);
      rt.rafId = window.requestAnimationFrame(step);
    };

    rt.rafId = window.requestAnimationFrame(step);
  }, [applyFrame]);

  const syncScrollProgress = useCallback(() => {
    const rt = runtimeRef.current;
    const controlled = latestRef.current.progress;
    if (controlled !== undefined) {
      rt.targetProgress = clamp01(controlled);
      wakeLoop();
      return;
    }
    const rootEl = rootRef.current;
    if (!rootEl) return;
    const bounds = measureScrollBounds(rootEl, latestRef.current.target?.current ?? null);
    const nextP = progressFromBounds(bounds);
    if (Math.abs(nextP - rt.targetProgress) > 0.0001 || rt.rafId === null) {
      rt.targetProgress = nextP;
      wakeLoop();
    }
  }, [wakeLoop]);

  const measureLayout = useCallback(() => {
    const rootEl = rootRef.current;
    const spoolEl = spoolSvgRef.current;
    const socketEl = socketAnchorRef.current;
    const overlayEl = overlaySvgRef.current;
    if (!rootEl || !spoolEl || !socketEl || !overlayEl) return;

    const rootRect = rootEl.getBoundingClientRect();
    if (rootRect.width <= 0 || rootRect.height <= 0) return;

    const spoolRect = spoolEl.getBoundingClientRect();
    const scaleX = spoolRect.width / SPOOL_VB_W;
    const scaleY = spoolRect.height / SPOOL_VB_H;
    const spoolScale = Math.min(scaleX, scaleY);
    const padX = (spoolRect.width - SPOOL_VB_W * spoolScale) / 2;
    const padY = (spoolRect.height - SPOOL_VB_H * spoolScale) / 2;
    const spoolOriginX = spoolRect.left - rootRect.left + padX;
    const spoolOriginY = spoolRect.top - rootRect.top + padY;

    const anchorNodes = rootEl.querySelectorAll<HTMLElement>("[data-clip-anchor]");
    const cardNodes = rootEl.querySelectorAll<HTMLElement>("[data-stop-card]");

    // The same width the @[640px] container query sees.
    const isCompact = (navRef.current?.clientWidth ?? rootRect.width) < 640;
    const clips: MeasuredClip[] = [];
    let minLeftCardRight = 0;
    let maxRightCardLeft = rootRect.width;
    let firstCardLeft = rootRect.width;
    let stopsTop = spoolOriginY + SPOOL_VB_H * spoolScale + 44;

    anchorNodes.forEach((anchor, i) => {
      const aRect = anchor.getBoundingClientRect();
      const card = cardNodes[i];
      const cRect = card ? card.getBoundingClientRect() : aRect;
      const cx = aRect.left - rootRect.left + aRect.width / 2;
      const cy = aRect.top - rootRect.top + aRect.height / 2;
      const cardLeft = cRect.left - rootRect.left;
      const cardRight = cRect.right - rootRect.left;
      const cardTop = cRect.top - rootRect.top;

      if (i === 0) stopsTop = cardTop;
      if (cardLeft < firstCardLeft) firstCardLeft = cardLeft;

      let leaderX: number;
      if (isCompact) {
        leaderX = cardLeft;
      } else if (i % 2 === 0) {
        leaderX = cardRight;
        if (cardRight > minLeftCardRight) minLeftCardRight = cardRight;
      } else {
        leaderX = cardLeft;
        if (cardLeft < maxRightCardLeft) maxRightCardLeft = cardLeft;
      }

      clips.push({ cx, cy, leaderX, cardTop });
    });

    const safeMinX = isCompact
      ? 10
      : Math.min(rootRect.width / 2 - 4, minLeftCardRight + 13);
    const safeMaxX = isCompact
      ? Math.max(18, firstCardLeft - 14)
      : Math.max(rootRect.width / 2 + 4, maxRightCardLeft - 13);

    const sockRect = socketEl.getBoundingClientRect();
    const socketLeft = sockRect.left - rootRect.left + (sockRect.width - SOCKET_VB_W) / 2;
    const socketTop = sockRect.top - rootRect.top + (sockRect.height - SOCKET_VB_H) / 2;
    const socketBoreX = socketLeft + SOCKET_ART.boreCenter.x;
    const socketBoreY = socketTop + SOCKET_ART.boreCenter.y;

    const layout: MeasuredLayout = {
      width: rootRect.width,
      height: rootRect.height,
      isCompact,
      spoolScale,
      spoolOriginX,
      spoolOriginY,
      stopsTop,
      clips,
      safeMinX,
      safeMaxX,
      socketLeft,
      socketTop,
      socketBoreX,
      socketBoreY,
    };

    const rt = runtimeRef.current;
    rt.layout = layout;
    rt.clipStates = [];
    rt.lastPlugged = !rt.lastPlugged;

    // Position static overlay geometry (viewBox, clip anchors, leader lines, socket).
    overlayEl.setAttribute("viewBox", `0 0 ${fmt(layout.width)} ${fmt(layout.height)}`);
    overlayEl.style.opacity = "1";

    if (clipsBackGroupRef.current) {
      const backs = clipsBackGroupRef.current.children;
      for (let i = 0; i < layout.clips.length && i < backs.length; i++) {
        const clip = layout.clips[i];
        const g = backs[i] as SVGGElement;
        const lineEl = g.querySelector("[data-leader-line]");
        const dotEl = g.querySelector("[data-leader-dot]");
        const bracketEl = g.querySelector("[data-bracket]");
        lineEl?.setAttribute("x1", fmt(clip.cx));
        lineEl?.setAttribute("y1", fmt(clip.cy));
        lineEl?.setAttribute("x2", fmt(clip.leaderX));
        lineEl?.setAttribute("y2", fmt(clip.cy));
        dotEl?.setAttribute("cx", fmt(clip.leaderX));
        dotEl?.setAttribute("cy", fmt(clip.cy));
        bracketEl?.setAttribute("transform", `translate(${fmt(clip.cx)} ${fmt(clip.cy)})`);
      }
    }

    if (clipsFrontGroupRef.current) {
      const fronts = clipsFrontGroupRef.current.children;
      for (let i = 0; i < layout.clips.length && i < fronts.length; i++) {
        const clip = layout.clips[i];
        fronts[i].setAttribute("transform", `translate(${fmt(clip.cx)} ${fmt(clip.cy)})`);
      }
    }

    if (socketGroupRef.current) {
      socketGroupRef.current.setAttribute(
        "transform",
        `translate(${fmt(layout.socketLeft)} ${fmt(layout.socketTop)})`,
      );
    }

    // Measure resting arc-length fractions for accurate click-to-stop scrolling.
    const restCable = buildCablePath(layout, INITIAL_SPOOL_SCENE, 0, 0);
    const firstLen = restCable.clipLens[0] ?? 0;
    const startLen = restCable.clipLens.length > 0 ? Math.min(restCable.totalLen, firstLen + 34) : 0;
    const travelSpan = Math.max(1, restCable.totalLen - startLen);
    rt.restingTotalLen = travelSpan;
    rt.restingClipFracs = restCable.clipLens.map((len, idx) =>
      idx === 0 ? 0 : clamp01((len - startLen) / travelSpan),
    );

    // Sync progress from scroll (or controlled prop) and paint immediately.
    const controlled = latestRef.current.progress;
    const nextP =
      controlled !== undefined
        ? clamp01(controlled)
        : progressFromBounds(measureScrollBounds(rootEl, latestRef.current.target?.current ?? null));
    rt.targetProgress = nextP;
    rt.displayProgress = nextP;
    rt.swayPos = 0;
    rt.swayVel = 0;
    applyFrame(nextP, 0, rt.reducedMotion);
  }, [applyFrame]);

  // Controlled `progress` updates drive the single rAF loop (zero synchronous setState).
  useEffect(() => {
    if (progress === undefined) return;
    const rt = runtimeRef.current;
    rt.targetProgress = clamp01(progress);
    wakeLoop();
  }, [progress, wakeLoop]);

  // Lifecycle: reduced-motion listener, visibility/offscreen pause, resize + fonts.ready re-layout, and scroll listeners.
  useEffect(() => {
    const rootEl = rootRef.current;
    if (!rootEl) return;

    const rt = runtimeRef.current;
    let cancelled = false;
    let measureRafId: number | null = null;

    const scheduleMeasure = () => {
      if (cancelled || measureRafId !== null) return;
      measureRafId = window.requestAnimationFrame(() => {
        measureRafId = null;
        if (!cancelled) measureLayout();
      });
    };

    // 1. Reduced-motion media query (never affects SSR markup/className).
    const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
    rt.reducedMotion = mql.matches;
    const onMotionChange = (event: MediaQueryListEvent) => {
      rt.reducedMotion = event.matches;
      rt.swayPos = 0;
      rt.swayVel = 0;
      applyFrame(rt.targetProgress, 0, rt.reducedMotion);
    };
    mql.addEventListener("change", onMotionChange);

    // 2. Offscreen & hidden-tab pausing.
    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        rt.inView = visible;
        if (visible) {
          syncScrollProgress();
        } else if (rt.rafId !== null) {
          window.cancelAnimationFrame(rt.rafId);
          rt.rafId = null;
        }
      },
      { rootMargin: "120px 0px" },
    );
    intersectionObserver.observe(rootEl);

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        if (rt.rafId !== null) {
          window.cancelAnimationFrame(rt.rafId);
          rt.rafId = null;
        }
      } else if (rt.inView) {
        syncScrollProgress();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    // 3. ResizeObserver + window resize + document.fonts.ready re-layout.
    const resizeObserver = new ResizeObserver(scheduleMeasure);
    resizeObserver.observe(rootEl);
    const targetEl = target?.current ?? null;
    if (targetEl && targetEl !== rootEl) {
      resizeObserver.observe(targetEl);
    }
    window.addEventListener("resize", scheduleMeasure, { passive: true });

    if (document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) scheduleMeasure();
      });
    }

    // 4. Scroll listeners: Motion window `useScroll` + container scroll when `target` is scrollable.
    const unsubscribeWindowScroll = windowScrollY.on("change", () => {
      if (latestRef.current.progress !== undefined) return;
      const currentTarget = latestRef.current.target?.current ?? null;
      if (currentTarget && isScrollableContainer(currentTarget)) return;
      syncScrollProgress();
    });

    const onTargetScroll = () => {
      if (latestRef.current.progress !== undefined) return;
      syncScrollProgress();
    };
    if (targetEl && isScrollableContainer(targetEl)) {
      targetEl.addEventListener("scroll", onTargetScroll, { passive: true });
    }

    // Initial measurement after mount.
    scheduleMeasure();

    return () => {
      cancelled = true;
      if (measureRafId !== null) window.cancelAnimationFrame(measureRafId);
      if (rt.rafId !== null) {
        window.cancelAnimationFrame(rt.rafId);
        rt.rafId = null;
      }
      mql.removeEventListener("change", onMotionChange);
      intersectionObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      resizeObserver.disconnect();
      window.removeEventListener("resize", scheduleMeasure);
      unsubscribeWindowScroll();
      if (targetEl) {
        targetEl.removeEventListener("scroll", onTargetScroll);
      }
    };
  }, [applyFrame, measureLayout, stopCount, syncScrollProgress, target, windowScrollY]);

  const handleStopClick = useCallback(
    (event: MouseEvent<HTMLAnchorElement>, index: number) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
        return;
      }
      event.preventDefault();

      const rootEl = rootRef.current;
      if (!rootEl) return;

      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const behavior: ScrollBehavior = prefersReduced ? "auto" : "smooth";

      if (latestRef.current.progress !== undefined) {
        const stopItem = rootEl.querySelector<HTMLElement>(`[data-stop-item="${index}"]`);
        stopItem?.scrollIntoView({ behavior, block: "nearest" });
        return;
      }

      const rt = runtimeRef.current;
      const bounds = measureScrollBounds(rootEl, latestRef.current.target?.current ?? null);
      const count = latestRef.current.stops.length;

      let targetFrac: number;
      if (index <= 0) {
        targetFrac = 0;
      } else if (index >= count - 1) {
        targetFrac = 1;
      } else {
        const frac = rt.restingClipFracs[index] ?? index / Math.max(1, count - 1);
        // Past the clip, so it still closes when the emptier spool changes the cable's lead-in.
        targetFrac = Math.min(0.98, frac + 30 / rt.restingTotalLen);
      }

      const targetPos = bounds.start + (bounds.end - bounds.start) * targetFrac;
      if (bounds.scroller) {
        bounds.scroller.scrollTo({ top: targetPos, behavior });
      } else {
        window.scrollTo({ top: targetPos, behavior });
      }
    },
    [],
  );

  const rootStyle = useMemo<CSSProperties>(() => {
    const next: Record<string, string | number | undefined> = {
      ...(style as Record<string, string | number | undefined>),
    };
    if (ink) {
      next["--cs-ink"] = ink;
      next["--cs-guide"] = ink;
    }
    if (body) {
      next["--cs-body"] = body;
    }
    if (highlight) {
      next["--cs-hl"] = highlight;
      next["--cs-hl-fg"] = contrastInkFor(highlight);
    }
    return next as CSSProperties;
  }, [style, ink, body, highlight]);

  return (
    <section
      ref={rootRef}
      style={rootStyle}
      className={cn(
        "@container relative w-full overflow-x-clip px-3 py-6 @[640px]:px-6 @[640px]:py-8",
        "[--cs-body:#ebe7df] [--cs-guide:#1c1917] [--cs-hl:#e6f065] [--cs-hl-fg:#1c1917] [--cs-ink:#1c1917] [--cs-led-off:#d6d3d1] [--cs-led-on:#16a34a]",
        "dark:[--cs-body:#c4bdb1] dark:[--cs-guide:#a8a29e] dark:[--cs-hl:#d5e355] dark:[--cs-hl-fg:#161412] dark:[--cs-ink:#151311] dark:[--cs-led-off:#57534e] dark:[--cs-led-on:#4ade80]",
        className,
      )}
      {...props}
    >
      {/* Top stage: isometric six-window cable spool */}
      <div className="relative z-[1] flex justify-center">
        <SpoolArtwork
          svgRef={spoolSvgRef}
          coreRef={spoolCoreRef}
          windingsRef={spoolWindingsRef}
          windingFaceRef={spoolWindingFaceRef}
          frontFlangeRef={spoolFrontFlangeRef}
          hubRef={spoolHubRef}
        />
      </div>

      {/* Measured cable, clips, plug, and bottom socket overlay */}
      <CableOverlay
        stopCount={stopCount}
        cableWidth={clampedCableWidth}
        svgRef={overlaySvgRef}
        guidePathRef={guidePathRef}
        cableOuterRef={cableOuterRef}
        cableCoreRef={cableCoreRef}
        cableDetailRef={cableDetailRef}
        clipsBackGroupRef={clipsBackGroupRef}
        clipsFrontGroupRef={clipsFrontGroupRef}
        socketGroupRef={socketGroupRef}
        socketLedRef={socketLedRef}
        socketGlowRef={socketGlowRef}
        plugGroupRef={plugGroupRef}
        plugPinRef={plugPinRef}
      />

      {/* Accessible stop links in a labelled nav landmark */}
      <nav ref={navRef} aria-label={navLabel} className="relative z-[2] mt-12 @[640px]:mt-14">
        <ol className="flex flex-col gap-5 @[640px]:gap-5">
          {stops.map((stop, index) => {
            const isEven = index % 2 === 0;
            const reached = index <= currentStop;
            const isCurrent = index === currentStop;
            const anchorId = `${uid}-${stop.id}`;

            return (
              <li
                key={stop.id}
                id={anchorId}
                data-stop-item={index}
                className={cn(
                  "relative grid scroll-mt-20 grid-cols-[44px_minmax(0,1fr)] items-start gap-x-2",
                  "@[640px]:grid-cols-[minmax(0,1fr)_88px_minmax(0,1fr)] @[640px]:gap-x-0",
                )}
              >
                {/* Dedicated rail cell pinning the cable clip cleanly clear of text */}
                <span
                  aria-hidden="true"
                  data-clip-anchor={index}
                  className={cn(
                    "pointer-events-none col-start-1 row-start-1 mt-8 size-1 place-self-start justify-self-center",
                    isEven
                      ? "@[640px]:col-start-2 @[640px]:ml-[24px] @[640px]:justify-self-start"
                      : "@[640px]:col-start-2 @[640px]:mr-[24px] @[640px]:justify-self-end",
                  )}
                />

                {/* Stop card */}
                <div
                  data-stop-card={index}
                  className={cn(
                    "col-start-2 row-start-1 min-w-0 rounded-xl border bg-card/95 p-4 text-card-foreground transition-colors duration-200 motion-reduce:transition-none",
                    isEven ? "@[640px]:col-start-1" : "@[640px]:col-start-3",
                    isCurrent
                      ? "border-foreground/75 shadow-xs dark:border-(--cs-hl)/80"
                      : "border-border",
                  )}
                >
                  <a
                    href={`#${anchorId}`}
                    aria-current={isCurrent ? "step" : undefined}
                    onClick={(event) => handleStopClick(event, index)}
                    className={cn(
                      "group -mx-1.5 -mt-1 flex min-h-11 flex-col justify-center rounded-lg px-1.5 py-1.5 text-left outline-none",
                      "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
                    )}
                  >
                    <span className="font-mono text-[11px] font-medium tracking-[0.12em] text-muted-foreground tabular-nums uppercase">
                      {String(index + 1).padStart(2, "0")} / {String(stopCount).padStart(2, "0")}
                    </span>
                    <span className="mt-1 inline-grid self-start text-[15px] leading-[1.38] font-semibold tracking-[-0.015em] text-foreground @[640px]:text-base">
                      <span className="col-start-1 row-start-1">
                        <span className="box-decoration-clone rounded-[3px] px-1.5 py-0.5">
                          {stop.title}
                        </span>
                      </span>
                      <span
                        aria-hidden="true"
                        style={{
                          ...HIGHLIGHT_TRANSITION,
                          clipPath: reached ? "inset(0 0% 0 0)" : "inset(0 100% 0 0)",
                        }}
                        className="pointer-events-none col-start-1 row-start-1 select-none motion-reduce:transition-none"
                      >
                        <span className="box-decoration-clone rounded-[3px] bg-(--cs-hl) px-1.5 py-0.5 text-(--cs-hl-fg)">
                          {stop.title}
                        </span>
                      </span>
                    </span>
                  </a>

                  <div className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                    {stop.content}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Bottom anchor reserving exact space for the isometric socket in the overlay SVG */}
      <div className="relative z-[1] mt-7 grid grid-cols-[44px_minmax(0,1fr)] @[640px]:grid-cols-[minmax(0,1fr)_88px_minmax(0,1fr)]">
        <div
          ref={socketAnchorRef}
          aria-hidden="true"
          className="col-start-1 ml-1 h-[80px] w-[96px] @[640px]:col-start-2 @[640px]:ml-0 @[640px]:justify-self-center"
        />
      </div>
    </section>
  );
}
