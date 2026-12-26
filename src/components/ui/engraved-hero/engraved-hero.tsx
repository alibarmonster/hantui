"use client";

import { memo, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEventHandler, type ReactNode, type RefObject, type SyntheticEvent } from "react";
import { Menu } from "lucide-react";
import type { CRANE_LEFT_SCENE } from "@/lib/engravings/crane-left";
import type { CRANE_RIGHT_SCENE } from "@/lib/engravings/crane-right";
import type { FOOTBRIDGE_SCENE } from "@/lib/engravings/footbridge";
import type { GREENHOUSE_SCENE } from "@/lib/engravings/greenhouse";
import type { LIGHTHOUSE_SCENE } from "@/lib/engravings/lighthouse";
import type { PAPER_MILL_SCENE } from "@/lib/engravings/paper-mill";
import type { TERRAIN_SCENE } from "@/lib/engravings/terrain";
import type { EngravingPath, EngravingRole, EngravingScene } from "@/lib/hatch";
import { ease } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** How the drawing and the words share the page. */
export type EngravedHeroLayout = "side" | "ground" | "frame" | "reach";

/** The six engravings that come with the hero. */
export type EngravedSceneName = "footbridge" | "lighthouse" | "paper-mill" | "terrain" | "greenhouse" | "cranes";

/** A button or link of the hero. */
export interface EngravedHeroAction {
  /** Visible text. */
  label: string;
  /** Renders a link to this address instead of a button. */
  href?: string;
  /** Called on click. */
  onClick?: MouseEventHandler<HTMLElement>;
}

/** One link of the navigation. */
export interface EngravedHeroLink {
  /** Visible text. */
  label: string;
  /** Where it goes. */
  href: string;
}

/** The navigation row above the hero. */
export interface EngravedHeroNav {
  /** Your name or logo. */
  brand: ReactNode;
  /** Page links. On narrow screens they sit behind a menu button. */
  links?: readonly EngravedHeroLink[];
  /** One small button at the end of the row. */
  action?: EngravedHeroAction;
  /** Accessible name of the navigation. @default "Main" */
  label?: string;
}

export interface EngravedHeroProps {
  /** Where the drawing sits. Each scene has its own natural layout, used when this is left out. */
  layout?: EngravedHeroLayout;
  /** The engraving. `reach` shows a single scene twice, the second one mirrored; `cranes` in other layouts keeps the two arms side by side. @default "footbridge" */
  scene?: EngravedSceneName;
  /** Your own drawing in place of `scene`. It gets the same box, fade and pointer shift. */
  drawing?: ReactNode;
  /** Accessible name of the drawing. Without it the drawing is hidden from assistive technology. */
  drawingLabel?: string;
  /** Flips the drawing left to right (never the text). In `side` it also swaps the two columns. @default false */
  mirrored?: boolean;
  /** The one color of the drawing, for both themes. Each scene brings its own light and dark blue. */
  accent?: string;
  /** Navigation row. Leave it out for none. */
  nav?: EngravedHeroNav;
  /** The headline. */
  title?: ReactNode;
  /** The line under the headline. */
  description?: ReactNode;
  /** Buttons under the text. The first one is filled and sends a pulse through the accent; two look best. */
  actions?: readonly EngravedHeroAction[];
  /** `view` draws the lines in once they are on screen; `none` shows the finished drawing. @default "view" */
  draw?: "view" | "none";
  /** Lets the depth layers shift with a mouse pointer. @default true */
  parallax?: boolean;
  /** Heading element of the headline. @default "h1" */
  as?: "h1" | "h2" | "h3";
  /** Extra classes for the outer section. */
  className?: string;
}

type SceneFile = "footbridge" | "lighthouse" | "paper-mill" | "terrain" | "greenhouse" | "crane-left" | "crane-right";
type Sweep = "right" | "left" | "up";

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface SceneMeta {
  load: () => Promise<EngravingScene>;
  /** The drawing's viewBox, known before it loads so its box can be reserved. */
  size: readonly [width: number, height: number];
  /** The part shown below the text on narrow screens, in viewBox units. */
  crop: Box;
  /** Direction the lines appear in. */
  sweep: Sweep;
}

const SCENE_FILES: Record<SceneFile, SceneMeta> = {
  footbridge: {
    load: () => (import("@/lib/engravings/footbridge") as Promise<{ FOOTBRIDGE_SCENE: typeof FOOTBRIDGE_SCENE }>).then((m) => m.FOOTBRIDGE_SCENE),
    size: [1200, 760],
    crop: { x: 640, y: 60, width: 540, height: 640 },
    sweep: "right",
  },
  lighthouse: {
    load: () => (import("@/lib/engravings/lighthouse") as Promise<{ LIGHTHOUSE_SCENE: typeof LIGHTHOUSE_SCENE }>).then((m) => m.LIGHTHOUSE_SCENE),
    size: [1200, 760],
    crop: { x: 600, y: 14, width: 560, height: 716 },
    sweep: "up",
  },
  "paper-mill": {
    load: () => (import("@/lib/engravings/paper-mill") as Promise<{ PAPER_MILL_SCENE: typeof PAPER_MILL_SCENE }>).then((m) => m.PAPER_MILL_SCENE),
    size: [1400, 520],
    crop: { x: 620, y: 130, width: 720, height: 390 },
    sweep: "right",
  },
  terrain: {
    load: () => (import("@/lib/engravings/terrain") as Promise<{ TERRAIN_SCENE: typeof TERRAIN_SCENE }>).then((m) => m.TERRAIN_SCENE),
    size: [1400, 520],
    crop: { x: 640, y: 0, width: 520, height: 520 },
    sweep: "right",
  },
  greenhouse: {
    load: () => (import("@/lib/engravings/greenhouse") as Promise<{ GREENHOUSE_SCENE: typeof GREENHOUSE_SCENE }>).then((m) => m.GREENHOUSE_SCENE),
    size: [1352, 822],
    crop: { x: 0, y: 0, width: 1352, height: 822 },
    sweep: "up",
  },
  "crane-left": {
    load: () => (import("@/lib/engravings/crane-left") as Promise<{ CRANE_LEFT_SCENE: typeof CRANE_LEFT_SCENE }>).then((m) => m.CRANE_LEFT_SCENE),
    size: [640, 822],
    crop: { x: 50, y: 92, width: 530, height: 460 },
    sweep: "right",
  },
  "crane-right": {
    load: () => (import("@/lib/engravings/crane-right") as Promise<{ CRANE_RIGHT_SCENE: typeof CRANE_RIGHT_SCENE }>).then((m) => m.CRANE_RIGHT_SCENE),
    size: [640, 822],
    crop: { x: 60, y: 100, width: 580, height: 620 },
    sweep: "left",
  },
};

const NATURAL: Record<EngravedSceneName, EngravedHeroLayout> = {
  footbridge: "side",
  lighthouse: "side",
  "paper-mill": "ground",
  terrain: "ground",
  greenhouse: "frame",
  cranes: "reach",
};

const PULSE_EVENT = "engraved-hero-pulse";
const PULSE_EVERY = 4000;
const PUSH = `cubic-bezier(${ease.inOut.join(",")})`;
/** Draw-in, 1.6 s in all: outlines, detail, tone from far to near, then the accent. */
const TIMING = {
  "far-outline": [0, 600],
  "mid-outline": [50, 600],
  "near-outline": [100, 600],
  "far-detail": [300, 550],
  "mid-detail": [350, 550],
  "near-detail": [400, 550],
  "far-tone": [600, 500],
  "mid-tone": [750, 500],
  "near-tone": [900, 500],
  accent: [1050, 550],
} as const;
type Stage = keyof typeof TIMING;

/* Numbers follow DARK_ROLE_OPACITY in @/lib/hatch, written out so the engine stays out of the bundle. */
const ROLE_CLASS: Record<EngravingRole, string> = {
  outline: "dark:[stroke-opacity:calc(var(--o)*0.9)]",
  detail: "dark:[stroke-opacity:calc(var(--o)*0.62)]",
  hatch: "dark:[stroke-opacity:calc(var(--o)*0.36)]",
  shade: "dark:[stroke-opacity:calc(var(--o)*0.1)]",
  accent: "",
};

const ACCENT_CLASS = "text-(--eh-accent) dark:text-(--eh-accent-dark)";

/* ------------------------------------------------------------------ accent pulse paths */

interface Stroke {
  d: string;
  length: number;
  /** True when the path is written right to left. */
  backwards: boolean;
}

const ARITY: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };

/** Splits path data at every move, turning each relative move into an absolute one. */
function splitStrokes(d: string): Stroke[] {
  const strokes: Stroke[] = [];
  const tokens = d.match(/[a-z]|-?(?:\d*\.\d+|\d+)(?:e-?\d+)?/gi) ?? [];
  let x = 0;
  let y = 0;
  let startX = 0;
  let startY = 0;
  let command = "";
  let body = "";
  let length = 0;
  let i = 0;
  const flush = () => {
    if (length > 0) strokes.push({ d: body, length, backwards: startX > x });
    body = "";
    length = 0;
  };
  while (i < tokens.length) {
    if (/[a-z]/i.test(tokens[i])) command = tokens[i++];
    const lower = command.toLowerCase();
    const count = ARITY[lower];
    if (count === undefined) break;
    const relative = command === lower;
    const n = tokens.slice(i, i + count).map(Number);
    if (n.length < count) break;
    i += count;
    let nextX = x;
    let nextY = y;
    if (lower === "z") {
      nextX = startX;
      nextY = startY;
    } else if (lower === "h") {
      nextX = relative ? x + n[0] : n[0];
    } else if (lower === "v") {
      nextY = relative ? y + n[0] : n[0];
    } else {
      nextX = (relative ? x : 0) + n[count - 2];
      nextY = (relative ? y : 0) + n[count - 1];
    }
    if (lower === "m") {
      flush();
      x = startX = nextX;
      y = startY = nextY;
      body = `M${Math.round(x * 100) / 100} ${Math.round(y * 100) / 100}`;
      // Further pairs after a move are lines.
      command = relative ? "l" : "L";
      continue;
    }
    body += `${command}${n.join(" ")}`;
    length += Math.hypot(nextX - x, nextY - y);
    x = nextX;
    y = nextY;
  }
  flush();
  return strokes;
}

function longestStrokes(paths: readonly EngravingPath[]): Stroke[] {
  return paths
    .flatMap((path) => splitStrokes(path.d))
    // Ticks and fittings are too short for a pulse to read.
    .filter((stroke) => stroke.length > 60)
    .sort((a, b) => b.length - a.length)
    .slice(0, 5);
}

/* ------------------------------------------------------------------------- the drawing */

const SVG_PROPS = {
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "round",
  strokeLinejoin: "round",
  focusable: false,
  className: "absolute inset-0 size-full",
} as const;

function Paths({ paths }: { paths: readonly EngravingPath[] }) {
  return paths.map((path, index) => (
    <path
      key={index}
      d={path.d}
      strokeWidth={path.width}
      strokeOpacity={path.opacity}
      style={{ "--o": path.opacity } as CSSProperties}
      className={ROLE_CLASS[path.role]}
    />
  ));
}

/** Wrappers the draw-in moves: an outer clip with a soft edge and an inner counter move. */
function StageBox({ stage, children }: { stage: Stage; children: ReactNode }) {
  return (
    <div data-stage={stage} className="absolute inset-0 overflow-hidden group-data-[draw=pending]/draw:opacity-0">
      <div className="absolute inset-0">
        <div className="absolute inset-0">{children}</div>
      </div>
    </div>
  );
}

const Drawing = memo(function Drawing({ scene, align }: { scene: EngravingScene; align: string }) {
  const viewBox = scene.viewBox.join(" ");
  const preserve = `${align} meet`;
  return (
    <>
      {(["far", "mid", "near"] as const).map((layer) => (
        <div key={layer} data-depth={layer} className="absolute inset-0">
          {(["outline", "detail", "tone"] as const).map((part) => (
            <StageBox key={part} stage={`${layer}-${part}`}>
              <svg {...SVG_PROPS} viewBox={viewBox} preserveAspectRatio={preserve}>
                <Paths paths={scene.groups[layer].filter((p) => (part === "tone" ? p.role === "hatch" || p.role === "shade" : p.role === part || (part === "detail" && p.role === "accent")))} />
              </svg>
            </StageBox>
          ))}
        </div>
      ))}
      <div data-depth="near" className={cn("absolute inset-0", ACCENT_CLASS)}>
        <StageBox stage="accent">
          <svg {...SVG_PROPS} viewBox={viewBox} preserveAspectRatio={preserve}>
            <Paths paths={scene.groups.accent} />
          </svg>
        </StageBox>
        <svg {...SVG_PROPS} viewBox={viewBox} preserveAspectRatio={preserve}>
          {longestStrokes(scene.groups.accent).map((stroke, index) => (
            <g key={index} opacity={1}>
              {[
                { width: 7, alpha: 0.22 },
                { width: 2.6, alpha: 1 },
              ].map((pass) => (
                <path
                  key={pass.width}
                  data-pulse={stroke.backwards ? "backwards" : "forwards"}
                  d={stroke.d}
                  pathLength={100}
                  strokeDasharray="8 300"
                  strokeDashoffset={8}
                  strokeWidth={pass.width}
                  strokeOpacity={pass.alpha}
                  opacity={0}
                />
              ))}
            </g>
          ))}
        </svg>
      </div>
    </>
  );
});

const SWEEP_STYLE: Record<Sweep, { side: "right" | "left" | "top"; mask: string; from: string; back: string }> = {
  right: { side: "right", mask: "to right", from: "translateX(-100%)", back: "translateX(100%)" },
  left: { side: "left", mask: "to left", from: "translateX(100%)", back: "translateX(-100%)" },
  up: { side: "top", mask: "to top", from: "translateY(100%)", back: "translateY(-100%)" },
};

/** Draws every stage in, then calls `done`. Returns a cancel function. */
function drawIn(root: HTMLElement, sweep: Sweep, done: () => void): () => void {
  const { side, mask, from, back } = SWEEP_STYLE[sweep];
  const animations: Animation[] = [];
  const restore: (() => void)[] = [];
  root.querySelectorAll<HTMLElement>("[data-stage]").forEach((outer) => {
    const inner = outer.firstElementChild as HTMLElement;
    const content = inner.firstElementChild as HTMLElement;
    const [delay, time] = TIMING[outer.dataset.stage as Stage];
    // 15% of extra length carries the soft edge past the end of the drawing.
    outer.style[side] = "-15%";
    content.style[side] = "13.0435%";
    outer.style.maskImage = `linear-gradient(${mask}, #000 86.9565%, transparent)`;
    const options: KeyframeAnimationOptions = { delay, duration: time, easing: PUSH, fill: "both" };
    animations.push(outer.animate([{ transform: from }, { transform: "none" }], options));
    animations.push(inner.animate([{ transform: back }, { transform: "none" }], options));
    restore.push(() => {
      outer.style[side] = "";
      content.style[side] = "";
      outer.style.maskImage = "";
    });
  });
  const finish = () => {
    restore.forEach((undo) => undo());
    animations.forEach((animation) => animation.cancel());
  };
  root.dataset.draw = "running";
  let live = true;
  Promise.all(animations.map((animation) => animation.finished)).then(
    () => {
      if (!live) return;
      root.dataset.draw = "done";
      finish();
      done();
    },
    () => {},
  );
  return () => {
    live = false;
    finish();
  };
}

/** Loads one scene when it comes near the screen, draws it in and keeps its accent alive. */
function SceneLayer({ file, align, draw }: { file: SceneFile; align: string; draw: "view" | "none" }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<EngravingScene | null>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    let live = true;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        SCENE_FILES[file].load().then(
          (loaded) => {
            if (live) setScene(loaded);
          },
          // Without its drawing the hero stays clean.
          () => {},
        );
      },
      { rootMargin: "200px" },
    );
    observer.observe(node);
    return () => {
      live = false;
      observer.disconnect();
    };
  }, [file]);

  useEffect(() => {
    const node = ref.current;
    if (!node || !scene) return;
    const host = node.closest("[data-engraved-hero]");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const pulses: Animation[] = [];
    let visible = false;
    let drawn = node.dataset.draw === "done";
    let timer = 0;
    let cancelDraw: (() => void) | undefined;

    const stop = () => {
      window.clearInterval(timer);
      timer = 0;
      pulses.splice(0).forEach((pulse) => pulse.cancel());
    };
    const fire = () => {
      if (!drawn || !visible || document.hidden || reduce.matches) return;
      if (pulses.some((pulse) => pulse.playState === "running")) return;
      pulses.splice(0).forEach((pulse) => pulse.cancel());
      node.querySelectorAll<SVGPathElement>("[data-pulse]").forEach((path) => {
        const forwards = path.dataset.pulse === "forwards";
        // The right arm sends its pulse inward, against the usual direction.
        const along = forwards !== (file === "crane-right");
        pulses.push(
          path.animate(
            [
              { strokeDashoffset: along ? 8 : -100, opacity: 0 },
              { opacity: 1, offset: 0.15 },
              { opacity: 1, offset: 0.8 },
              { strokeDashoffset: along ? -100 : 8, opacity: 0 },
            ],
            { duration: 1400, easing: PUSH },
          ),
        );
      });
    };
    const sync = () => {
      const run = drawn && visible && !document.hidden && !reduce.matches;
      if (run && !timer) {
        timer = window.setInterval(fire, PULSE_EVERY);
      } else if (!run) stop();
    };
    const done = () => {
      drawn = true;
      sync();
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (visible && node.dataset.draw === "pending" && !cancelDraw) cancelDraw = drawIn(node, SCENE_FILES[file].sweep, done);
        sync();
      },
      { threshold: 0.05 },
    );

    if (node.dataset.draw !== "done" && (draw === "none" || reduce.matches)) {
      node.dataset.draw = "done";
      drawn = true;
    }
    observer.observe(node);
    document.addEventListener("visibilitychange", sync);
    reduce.addEventListener("change", sync);
    host?.addEventListener(PULSE_EVENT, fire);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      reduce.removeEventListener("change", sync);
      host?.removeEventListener(PULSE_EVENT, fire);
      stop();
      if (cancelDraw && node.dataset.draw === "running") {
        cancelDraw();
        node.dataset.draw = "pending";
      }
    };
  }, [scene, draw, file]);

  return (
    <div
      ref={ref}
      data-draw="pending"
      className="group/draw absolute inset-0"
      style={
        {
          "--eh-accent": `var(--eh-accent-prop, ${scene?.accentColor ?? "currentColor"})`,
          "--eh-accent-dark": `var(--eh-accent-prop, ${scene?.accentColorDark ?? "currentColor"})`,
        } as CSSProperties
      }
    >
      {scene ? <Drawing scene={scene} align={align} /> : null}
    </div>
  );
}

/* ------------------------------------------------------------------------------ slots */

interface Slot {
  key: string;
  files: readonly SceneFile[];
  flip: boolean;
  align: string;
  /** Classes placing the box, below and above the layout's breakpoint. */
  className: string;
}

/** Side and ground change at 48rem of the hero's own width, frame and reach at 64rem. */
const WIDE: Record<EngravedHeroLayout, { slot: string; inner: string }> = {
  side: { slot: "@[48rem]:absolute @[48rem]:m-0 @[48rem]:aspect-auto @[48rem]:w-auto @[48rem]:max-w-none", inner: "@[48rem]:inset-0 @[48rem]:size-full" },
  ground: { slot: "@[48rem]:absolute @[48rem]:m-0 @[48rem]:aspect-auto @[48rem]:w-auto @[48rem]:max-w-none", inner: "@[48rem]:inset-0 @[48rem]:size-full" },
  frame: { slot: "@[64rem]:absolute @[64rem]:m-0 @[64rem]:aspect-auto @[64rem]:w-auto @[64rem]:max-w-none", inner: "@[64rem]:inset-0 @[64rem]:size-full" },
  reach: { slot: "@[64rem]:absolute @[64rem]:m-0 @[64rem]:aspect-auto @[64rem]:max-w-none", inner: "@[64rem]:inset-0 @[64rem]:size-full" },
};

function slotsFor(scene: EngravedSceneName, layout: EngravedHeroLayout, mirrored: boolean): Slot[] {
  const pair: readonly SceneFile[] = scene === "cranes" ? ["crane-left", "crane-right"] : [scene];
  if (layout === "reach") {
    const [left, right = left] = pair;
    return [
      {
        key: "left",
        files: [mirrored && scene === "cranes" ? right : left],
        flip: mirrored && scene !== "cranes",
        align: "xMinYMid",
        // A single scene would only repeat itself on a narrow screen.
        className: cn("order-first @[64rem]:inset-y-0 @[64rem]:left-0 @[64rem]:w-[47.3%]", scene !== "cranes" && "hidden @[64rem]:block"),
      },
      {
        key: "right",
        files: [mirrored && scene === "cranes" ? left : right],
        flip: scene !== "cranes" && !mirrored,
        align: scene === "cranes" ? "xMaxYMid" : "xMinYMid",
        className: "order-last @[64rem]:inset-y-0 @[64rem]:right-0 @[64rem]:w-[47.3%]",
      },
    ];
  }
  const place = {
    side: mirrored ? "@[48rem]:inset-y-0 @[48rem]:right-[2.8%] @[48rem]:-left-[2.2%]" : "@[48rem]:inset-y-0 @[48rem]:-right-[2.2%] @[48rem]:left-[2.8%]",
    ground: "@[48rem]:inset-x-0 @[48rem]:bottom-0 @[48rem]:h-[61%]",
    frame: "@[64rem]:inset-0",
  }[layout];
  const align = { side: "xMaxYMax", ground: "xMidYMax", frame: "xMidYMid" }[layout];
  return [{ key: "one", files: pair, flip: mirrored, align, className: cn("order-last", place) }];
}

/** The reserved box of one slot: cropped below the text on narrow screens, filled when wide. */
function SlotBox({ slot, layout, draw, label }: { slot: Slot; layout: EngravedHeroLayout; draw: "view" | "none"; label?: string }) {
  const wide = WIDE[layout];
  const single = slot.files.length === 1 ? SCENE_FILES[slot.files[0]] : null;
  const [width, height] = single ? single.size : [1280, 822];
  const crop = single ? single.crop : { x: 0, y: 0, width, height };
  const percent = (value: number) => `${Math.round(value * 10000) / 100}%`;

  return (
    <div
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn("pointer-events-none relative mx-auto aspect-(--eh-ratio) w-full max-w-[30rem] overflow-hidden", wide.slot, slot.className, slot.flip && "-scale-x-100")}
      style={
        {
          "--eh-ratio": `${crop.width} / ${crop.height}`,
          "--eh-l": percent(-crop.x / crop.width),
          "--eh-t": percent(-crop.y / crop.height),
          "--eh-w": percent(width / crop.width),
          "--eh-h": percent(height / crop.height),
        } as CSSProperties
      }
    >
      <div data-flip={slot.flip ? -1 : 1} className={cn("absolute top-(--eh-t) left-(--eh-l) h-(--eh-h) w-(--eh-w)", wide.inner)}>
        {single ? (
          <SceneLayer key={slot.files[0]} file={slot.files[0]} align={slot.align} draw={draw} />
        ) : (
          slot.files.map((file, index) => (
            <div key={file} className={cn("absolute inset-y-0 w-1/2", index === 0 ? "left-0" : "right-0")}>
              <SceneLayer file={file} align={index === 0 ? "xMinYMax" : "xMaxYMax"} draw={draw} />
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------------------- parallax */

const DEPTH: Record<string, number> = { far: 2, mid: 5, near: 9, custom: 5 };

/** Shifts the `data-depth` layers with a mouse pointer. The loop sleeps once they arrive. */
function useDepthShift(ref: RefObject<HTMLElement | null>, enabled: boolean) {
  useEffect(() => {
    const root = ref.current;
    if (!root || !enabled) return;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let x = 0;
    let y = 0;
    let toX = 0;
    let toY = 0;
    const write = () => {
      root.querySelectorAll<HTMLElement>("[data-depth]").forEach((layer) => {
        const reach = DEPTH[layer.dataset.depth ?? ""] ?? 0;
        const flip = Number(layer.closest<HTMLElement>("[data-flip]")?.dataset.flip ?? 1);
        layer.style.transform = `translate3d(${(x * reach * flip).toFixed(2)}px, ${(y * reach * 0.6).toFixed(2)}px, 0)`;
      });
    };
    const tick = () => {
      x += (toX - x) * 0.09;
      y += (toY - y) * 0.09;
      const moving = Math.abs(toX - x) > 0.004 || Math.abs(toY - y) > 0.004;
      if (!moving) {
        x = toX;
        y = toY;
      }
      write();
      frame = moving ? requestAnimationFrame(tick) : 0;
    };
    const aim = (nextX: number, nextY: number) => {
      toX = nextX;
      toY = nextY;
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || !fine.matches || reduce.matches) return;
      const rect = root.getBoundingClientRect();
      aim(((event.clientX - rect.left) / rect.width) * 2 - 1, ((event.clientY - rect.top) / rect.height) * 2 - 1);
    };
    const onLeave = () => aim(0, 0);
    root.addEventListener("pointermove", onMove, { passive: true });
    root.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(frame);
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerleave", onLeave);
      x = 0;
      y = 0;
      write();
    };
  }, [ref, enabled]);
}

/* ------------------------------------------------------------------------- page pieces */

const FOCUS = "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";
const BUTTON = "inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-xl px-5 text-[0.9375rem] font-medium whitespace-nowrap transition-[opacity,background-color] duration-150";
const FILLED =
  "bg-foreground text-background shadow-[inset_0_1px_0_rgb(255_255_255/0.28),inset_0_10px_18px_-10px_rgb(255_255_255/0.32),0_1px_2px_rgb(0_0_0/0.18)] hover:opacity-90 dark:shadow-[inset_0_1px_0_#fff,inset_0_-10px_18px_-10px_rgb(0_0_0/0.28)]";
const OUTLINED = "border border-border bg-background text-foreground hover:bg-muted";

function ActionControl({
  action,
  className,
  onPointerEnter,
  onFocus,
}: {
  action: EngravedHeroAction;
  className: string;
  onPointerEnter?: (event: SyntheticEvent<HTMLElement>) => void;
  onFocus?: (event: SyntheticEvent<HTMLElement>) => void;
}) {
  const shared = { className: cn(BUTTON, FOCUS, className), onClick: action.onClick, onPointerEnter, onFocus };
  return action.href !== undefined ? (
    <a href={action.href} {...shared}>
      {action.label}
    </a>
  ) : (
    <button type="button" {...shared}>
      {action.label}
    </button>
  );
}

function NavRow({ nav }: { nav: EngravedHeroNav }) {
  const links = nav.links ?? [];
  const label = nav.label ?? "Main";
  const closeOnEscape = (event: KeyboardEvent<HTMLDetailsElement>) => {
    if (event.key !== "Escape" || !event.currentTarget.open) return;
    event.currentTarget.open = false;
    event.currentTarget.querySelector("summary")?.focus();
  };
  const link = cn("inline-flex min-h-11 items-center rounded-lg px-3 text-sm text-muted-foreground transition-colors hover:text-foreground", FOCUS);

  return (
    <nav aria-label={label} className="relative z-20 flex min-h-16 items-center gap-3 border-b border-border px-5 @[48rem]:min-h-[4.875rem] @[48rem]:px-16">
      <div className="flex min-w-0 flex-1 items-center text-base font-semibold">{nav.brand}</div>
      {links.length > 0 ? (
        <ul className="hidden items-center gap-1 @[48rem]:flex">
          {links.map((item) => (
            <li key={item.label}>
              <a href={item.href} className={link}>
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-1 items-center justify-end gap-2">
        {nav.action ? <ActionControl action={nav.action} className={cn("px-4 text-sm", FILLED)} /> : null}
        {links.length > 0 ? (
          <details className="@[48rem]:hidden" onKeyDown={closeOnEscape}>
            <summary className={cn("flex size-11 cursor-pointer list-none items-center justify-center rounded-lg border border-border [&::-webkit-details-marker]:hidden", FOCUS)}>
              <Menu aria-hidden className="size-5" />
              <span className="sr-only">Menu</span>
            </summary>
            <ul className="absolute inset-x-0 top-full border-b border-border bg-background px-3 py-2">
              {links.map((item) => (
                <li key={item.label}>
                  <a
                    href={item.href}
                    className={cn(link, "w-full")}
                    onClick={(event) => {
                      const menu = event.currentTarget.closest("details");
                      if (menu) menu.open = false;
                    }}
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </div>
    </nav>
  );
}

const PAGE: Record<EngravedHeroLayout, string> = {
  side: "@[48rem]:min-h-[max(clamp(36rem,100svh,56rem),62cqw)]",
  ground: "@[48rem]:min-h-[max(clamp(36rem,100svh,56rem),58cqw)]",
  frame: "@[64rem]:min-h-[clamp(36rem,65cqw,56rem)]",
  reach: "@[64rem]:min-h-[clamp(36rem,65cqw,56rem)]",
};

const COPY: Record<EngravedHeroLayout, string> = {
  side: "@[48rem]:mx-16 @[48rem]:mt-[clamp(3rem,7cqw,6rem)] @[48rem]:w-[min(31rem,48%)] @[48rem]:items-start @[48rem]:p-0 @[48rem]:text-left",
  ground: "@[48rem]:mx-auto @[48rem]:mt-[clamp(2.5rem,4cqw,3.5rem)] @[48rem]:w-[min(38rem,80%)] @[48rem]:p-0",
  frame: "@[64rem]:mx-auto @[64rem]:my-auto @[64rem]:w-[min(32rem,44%)] @[64rem]:p-0",
  reach: "@[64rem]:mx-auto @[64rem]:my-auto @[64rem]:w-[min(31rem,42%)] @[64rem]:p-0",
};

const DEFAULT_ACTIONS: readonly EngravedHeroAction[] = [
  { label: "Start a survey", href: "#start" },
  { label: "Read the notes", href: "#notes" },
];

export function EngravedHero({
  layout,
  scene = "footbridge",
  drawing,
  drawingLabel,
  mirrored = false,
  accent,
  nav,
  title = "Every trail crossing drawn to scale",
  description = "Map timber spans, cable loads and rocky stream banks from a single shared field notebook.",
  actions = DEFAULT_ACTIONS,
  draw = "view",
  parallax = true,
  as: Heading = "h1",
  className,
}: EngravedHeroProps) {
  const ref = useRef<HTMLElement>(null);
  useDepthShift(ref, parallax);

  const arranged = layout ?? (drawing ? "side" : NATURAL[scene]);
  const custom = drawing !== undefined && drawing !== null;
  const slots = custom ? [] : slotsFor(scene, arranged, mirrored);
  const pulse = (event: SyntheticEvent<HTMLElement>) => {
    event.currentTarget.closest("[data-engraved-hero]")?.dispatchEvent(new Event(PULSE_EVENT));
  };

  return (
    <section
      ref={ref}
      data-engraved-hero=""
      className={cn("@container w-full overflow-hidden bg-background text-foreground", className)}
      style={accent ? ({ "--eh-accent-prop": accent } as CSSProperties) : undefined}
    >
      <div className={cn("relative mx-2 flex flex-col border-x border-border @[48rem]:mx-[3%]", PAGE[arranged])}>
        {nav ? <NavRow nav={nav} /> : null}
        <div className="relative flex flex-1 flex-col overflow-hidden">
          <div className={cn("relative isolate z-10 flex w-full flex-col items-center px-5 pt-10 pb-8 text-center", COPY[arranged], arranged === "side" && mirrored && "@[48rem]:ml-auto")}>
            {/* Keeps the words readable where the drawing comes close. */}
            <span aria-hidden className="pointer-events-none absolute -inset-x-12 -inset-y-10 -z-10 bg-[radial-gradient(closest-side,var(--background)_45%,transparent)]" />
            <Heading className={cn("text-[clamp(2.25rem,3.9cqw,3.5rem)] leading-[1.14] font-light tracking-[-0.03em] text-balance", arranged === "reach" && "@[64rem]:max-w-[30cqw]")}>{title}</Heading>
            <p className={cn("mt-4 max-w-[30rem] text-base leading-relaxed text-pretty text-muted-foreground @[64rem]:text-lg", arranged === "reach" && "@[64rem]:max-w-[18rem] @[80rem]:max-w-[23rem]")}>{description}</p>
            {actions.length > 0 ? (
              <div
                className={cn(
                  "mt-7 flex flex-wrap justify-center gap-3",
                  arranged === "side" && "@[48rem]:justify-start",
                  // Between the two hooks there is only room for one button a row until the page is wide.
                  arranged === "reach" && "@[64rem]:flex-col @[64rem]:items-center @[80rem]:flex-row",
                )}
              >
                {actions.map((action, index) => (
                  <ActionControl
                    key={action.label}
                    action={action}
                    className={index === 0 ? FILLED : OUTLINED}
                    onPointerEnter={index === 0 ? pulse : undefined}
                    onFocus={index === 0 ? pulse : undefined}
                  />
                ))}
              </div>
            ) : null}
          </div>
          {custom ? (
            <div
              role={drawingLabel ? "img" : undefined}
              aria-label={drawingLabel}
              aria-hidden={drawingLabel ? undefined : true}
              className={cn(
                "pointer-events-none relative mx-auto aspect-[1200/760] w-full max-w-[30rem] overflow-hidden",
                WIDE[arranged].slot,
                {
                  side: mirrored ? "@[48rem]:inset-y-0 @[48rem]:right-[2.8%] @[48rem]:left-0" : "@[48rem]:inset-y-0 @[48rem]:right-0 @[48rem]:left-[2.8%]",
                  ground: "@[48rem]:inset-x-0 @[48rem]:bottom-0 @[48rem]:h-[61%]",
                  frame: "@[64rem]:inset-0",
                  reach: "@[64rem]:inset-0",
                }[arranged],
                mirrored && "-scale-x-100",
              )}
            >
              <div data-flip={mirrored ? -1 : 1} className="absolute inset-0 starting:opacity-0 transition-opacity duration-500">
                <div data-depth="custom" className="absolute inset-0">
                  {drawing}
                </div>
              </div>
            </div>
          ) : (
            slots.map((slot, index) => (
              <SlotBox key={`${scene}-${slot.key}`} slot={slot} layout={arranged} draw={draw} label={index === slots.length - 1 ? drawingLabel : undefined} />
            ))
          )}
        </div>
      </div>
    </section>
  );
}
