"use client";

import { useEffect, useRef, useState, type ComponentProps, type CSSProperties, type ReactNode, type RefObject } from "react";
import { cn } from "@/lib/utils";
import { hexToVec3 } from "@/lib/color";
import { contourBandPath, GLSL_CONTOUR } from "@/lib/webgl/contour.glsl";
import { useShaderCanvas } from "@/lib/webgl/use-shader-canvas";

/** A ref to an element the bands should wrap around. */
export type ContourWellAnchor = RefObject<HTMLElement | null>;

export interface ContourWellProps extends ComponentProps<"div"> {
  /** Element, or up to 3 elements, to dig wells around. Without it the well wraps `children`. */
  anchor?: ContourWellAnchor | readonly ContourWellAnchor[];
  /** Content above the bands. Without `anchor` it is centered and the well wraps it. Defaults to one button. */
  children?: ReactNode;
  /** Ground color and band color (hex). Keep them close, and readable under `children`. @default ["#12334a", "#3d8494"] */
  colors?: readonly [string, string];
  /** Number of light rings from the anchor to the edge of a well. @default 11 */
  rings?: number;
  /** Width of the wells, 0.4 to 1.6 times the size picked from the frame. @default 1 */
  depth?: number;
  /** How far the shaft leans, 0 to 0.8: ring centers move down as the rings go deeper. @default 0.6 */
  tilt?: number;
  /** How torn the band edges are, 0 to 2. @default 1 */
  roughness?: number;
  /** A hill at the pointer, a deeper well on hover and focus, and a ring on press. @default true */
  interactive?: boolean;
  /** Seed for the ground and the torn edges. @default 1 */
  seed?: number;
  /** Freeze the bands. @default false */
  paused?: boolean;
}

/* ----------------------------------------------------------------------------------- constants */

const WELLS = 3;
/** Flat ground kept around an anchor, in CSS px, so its focus ring stays clear. */
const GAP = 30;
const NOISE_LEVELS = 6;
/** CSS px per level of the diagonal slope across the whole field. */
const SLOPE_PX = 70;
const HILL_LEVELS = 13;
const HILL_RADIUS = 180;
const PRESS_SECONDS = 1.6;
const PRESS_SPEED = 430;
const STILL_TIME = 6;

/* ----------------------------------------------------------------------------------- the shader */

const FRAGMENT = /* glsl */ `${GLSL_CONTOUR}
uniform vec2 u_size;
uniform vec4 u_wells[${WELLS}];
uniform vec3 u_shape[${WELLS}];
uniform float u_press[${WELLS}];
uniform float u_clock;
uniform float u_phase;
uniform vec2 u_lean;
uniform vec3 u_hill;
uniform float u_rough;
uniform float u_seed;
uniform vec3 u_ground;
uniform vec3 u_band;

float boxDistance(vec2 p, vec2 halfSize, float radius) {
  vec2 q = abs(p) - halfSize + radius;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
}

// The ring a point lies on: its radius r moves the ring center by u_lean * r.
float ringRadius(vec2 p, vec4 well, float radius, float reach) {
  float r = boxDistance(p - well.xy, well.zw, radius);
  for (int i = 0; i < 14; i++) {
    r = boxDistance(p - well.xy - u_lean * clamp(r, 0.0, reach), well.zw, radius);
  }
  return r;
}

void main() {
  vec2 scale = u_resolution / u_size;
  vec2 p = vec2(gl_FragCoord.x, u_resolution.y - gl_FragCoord.y) / scale;
  highp uint seed = uint(u_seed);
  float t = u_clock;

  vec2 wobble = vec2(
    contourValueNoise(p / 130.0 + vec2(t * 0.03, 0.0), seed + 5u),
    contourValueNoise(p / 130.0 - vec2(0.0, t * 0.025), seed + 9u)) - 0.5;
  vec2 q = p + 40.0 * wobble;

  float open = 1.0;
  float total = 0.0;
  float nearest = 1e6;
  float ring = 0.0;
  float tear = contourTear(p, u_seed + 3.0) * 4.0 * u_rough;
  for (int i = 0; i < ${WELLS}; i++) {
    vec3 shape = u_shape[i];
    if (shape.y <= 0.0) continue;
    float r = ringRadius(q, u_wells[i], shape.x, shape.y);
    float g = 1.0 - pow(1.0 - clamp((r - ${GAP}.0) / shape.y, 0.0, 1.0), 1.5);
    open *= g;
    total = max(total, shape.z);
    nearest = min(nearest, r);
    float age = u_press[i];
    if (age >= 0.0) {
      float halfWidth = 26.0 * (1.0 - age / ${PRESS_SECONDS});
      float off = abs(r + tear - ${GAP}.0 - age * ${PRESS_SPEED}.0);
      ring = max(ring, clamp((halfWidth - off) * scale.x + 0.5, 0.0, 1.0));
    }
  }

  vec2 along = vec2(q.x * 0.91 - q.y * 0.41, q.x * 0.41 + q.y * 0.91);
  float n = contourValueNoise(along / vec2(980.0, 190.0) + vec2(t * 0.012, t * 0.006), seed)
    + 0.26 * contourValueNoise(along / vec2(290.0, 150.0) - vec2(t * 0.02, 0.0), seed + 2u);
  // A steady slope lines the outer bands up diagonally; it is far gentler than the wells.
  float level = total * open + ${NOISE_LEVELS}.0 * n * open * open + along.y / ${SLOPE_PX}.0 + u_phase;

  vec2 away = q - u_hill.xy;
  level += ${HILL_LEVELS}.0 * u_hill.z * exp(-dot(away, away) / ${HILL_RADIUS * HILL_RADIUS}.0);

  float ink = contourBands(level, 1.0, p, 5.5 * u_rough * scale.x, u_seed);
  ink = max(ink, ring);
  ink *= clamp((nearest + tear * 0.6 - ${GAP}.0) * scale.x + 0.5, 0.0, 1.0);
  fragColor = vec4(mix(u_ground, u_band, ink), 1.0);
}`;

/* ----------------------------------------------------------------------------- geometry and twin */

interface WellBox {
  /** Center, half size and corner radius, in CSS px inside the background. */
  x: number;
  y: number;
  halfWidth: number;
  halfHeight: number;
  radius: number;
}

interface Scene {
  width: number;
  height: number;
  wells: WellBox[];
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function boxDistance(x: number, y: number, box: WellBox): number {
  const qx = Math.abs(x) - box.halfWidth + box.radius;
  const qy = Math.abs(y) - box.halfHeight + box.radius;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - box.radius;
}

/** Width of each well: the first is the widest, others shrink with their anchor. Twin of `shape.y`. */
function wellReach(scene: Scene, depth: number): number[] {
  const base = clamp(0.42 * Math.max(scene.width, scene.height), 190, 420) * clamp(depth, 0.4, 1.6);
  const main = scene.wells[0]?.halfWidth ?? 1;
  return scene.wells.map((well, i) => (i === 0 ? base : base * 0.6 * clamp(well.halfWidth / main, 0.6, 1.2)));
}

interface FallbackProps {
  scene: Scene;
  reach: number[];
  levels: number;
  lean: readonly [number, number];
  colors: readonly [string, string];
}

/** The still bands as SVG: marching squares over the same wells, without noise or torn edges. */
function FallbackBands({ scene, reach, levels, lean, colors }: FallbackProps) {
  const { width, height, wells } = scene;
  const cols = Math.max(2, Math.ceil(width / 5) + 1);
  const rows = Math.max(2, Math.ceil(height / 5) + 1);
  const values = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const px = (i * width) / (cols - 1);
      const py = (j * height) / (rows - 1);
      let open = 1;
      wells.forEach((well, k) => {
        const soft = { ...well, radius: Math.min(well.radius + 28, well.halfWidth, well.halfHeight) };
        let r = boxDistance(px - well.x, py - well.y, soft);
        for (let step = 0; step < 14; step++) {
          const moved = clamp(r, 0, reach[k]);
          r = boxDistance(px - well.x - lean[0] * moved, py - well.y - lean[1] * moved, soft);
        }
        open *= 1 - Math.pow(1 - clamp((r - GAP) / reach[k], 0, 1), 1.5);
      });
      values[j * cols + i] = levels * open + (px * 0.41 + py * 0.91) / SLOPE_PX;
    }
  }
  return (
    <svg className="absolute inset-0 size-full" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
      <rect width={width} height={height} fill={colors[0]} />
      <path d={contourBandPath({ values, cols, rows, width, height }, 1)} fillRule="evenodd" fill={colors[1]} />
      {wells.map((well, i) => (
        <rect
          key={i}
          x={Math.round(well.x - well.halfWidth - GAP)}
          y={Math.round(well.y - well.halfHeight - GAP)}
          width={Math.round(2 * (well.halfWidth + GAP))}
          height={Math.round(2 * (well.halfHeight + GAP))}
          rx={Math.round(well.radius + GAP)}
          fill={colors[0]}
        />
      ))}
    </svg>
  );
}

/* ------------------------------------------------------------------------------------ the layer */

interface LayerState {
  last: number;
  clock: number;
  phase: number;
  x: number;
  y: number;
  hill: number;
  pointing: boolean;
  /** Which wells are hovered and focused, and how deep each has sunk. */
  hover: number;
  focus: number;
  deep: number[];
  /** Seconds since each well was pressed, negative when idle. */
  press: number[];
}

interface WellLayerProps {
  anchor: ContourWellAnchor | readonly ContourWellAnchor[];
  /** The anchor is a wrapper around `children`: measure the element inside it. */
  wrapped: boolean;
  colors: readonly [string, string];
  rings: number;
  depth: number;
  tilt: number;
  roughness: number;
  interactive: boolean;
  seed: number;
  paused: boolean;
}

const listOf = (anchor: ContourWellAnchor | readonly ContourWellAnchor[]): readonly ContourWellAnchor[] =>
  "current" in anchor ? [anchor] : anchor.slice(0, WELLS);

const measured = (anchor: ContourWellAnchor, wrapped: boolean): Element | null => {
  const element = anchor.current;
  return wrapped && element?.childElementCount === 1 ? element.firstElementChild : element;
};

/** Holds the WebGL context. It is only mounted near the viewport, so unmounting frees it. */
function WellLayer({ anchor, wrapped, colors, rings, depth, tilt, roughness, interactive, seed, paused }: WellLayerProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<Scene>({ width: 1, height: 1, wells: [] });
  // Only ever rendered on the client.
  const [reducedMotion] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)"));
  const state = useRef<LayerState>({
    last: 0,
    clock: 0,
    phase: 0,
    x: 0,
    y: 0,
    hill: 0,
    pointing: false,
    hover: -1,
    focus: -1,
    deep: [0, 0, 0],
    press: [-1, -1, -1],
  });
  const wellData = useRef(new Float32Array(WELLS * 4));
  const shapeData = useRef(new Float32Array(WELLS * 3));
  const pressData = useRef(new Float32Array(WELLS));

  // Phones get fewer, wider rings.
  const narrow = scene.width < 520;
  const levels = 2 * clamp(rings, 2, 30) * (narrow ? 0.6 : 1);
  const lean = clamp(tilt, 0, 0.8);
  // Deeper rings sit lower and a touch to the right.
  const leanX = lean * 0.14;
  const leanY = lean * -0.99;
  const reach = wellReach(scene, depth);

  const { ref, status } = useShaderCanvas<HTMLDivElement>({
    fragmentShader: FRAGMENT,
    paused,
    staticTime: STILL_TIME,
    uniforms: () => {
      const s = state.current;
      const now = performance.now();
      const dt = s.last ? Math.min((now - s.last) / 1000, 0.1) : 0;
      s.last = now;
      const still = paused || reducedMotion.matches;
      if (!still) {
        s.clock += dt;
        s.hill = clamp(s.hill + (s.pointing ? dt / 0.5 : -dt / 1.2), 0, 1);
        for (let i = 0; i < WELLS; i++) {
          const target = s.hover === i || s.focus === i ? 1 : 0;
          s.deep[i] += (target - s.deep[i]) * (1 - Math.exp(-dt * 4));
          if (s.press[i] >= 0) s.press[i] = s.press[i] + dt > PRESS_SECONDS ? -1 : s.press[i] + dt;
        }
        s.phase += dt * (0.16 + 1.5 * Math.max(...s.deep));
      }
      wellData.current.fill(0);
      shapeData.current.fill(0);
      pressData.current.fill(-1);
      scene.wells.forEach((well, i) => {
        wellData.current.set([well.x, well.y, well.halfWidth, well.halfHeight], i * 4);
        // Corners are rounded further than the element's, so the shaft reads as one soft shape.
        shapeData.current.set([Math.min(well.radius + 28, well.halfWidth, well.halfHeight), reach[i], levels * (1 + 0.22 * (still ? 0 : s.deep[i]))], i * 3);
        if (!still) pressData.current[i] = s.press[i];
      });
      return {
        u_size: [scene.width, scene.height],
        u_wells: wellData.current,
        u_shape: shapeData.current,
        u_press: pressData.current,
        u_clock: still ? STILL_TIME : s.clock,
        u_phase: still ? 0 : s.phase,
        u_lean: [leanX, leanY],
        u_hill: [s.x, s.y, still ? 0 : s.hill * s.hill * (3 - 2 * s.hill)],
        u_rough: clamp(roughness, 0, 2),
        u_seed: Math.abs(Math.round(seed)) % 997,
        u_ground: hexToVec3(colors[0]),
        u_band: hexToVec3(colors[1]),
      };
    },
  });

  // Anchors are measured on resize and layout changes only, at most once per frame.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const anchors = listOf(anchor);
    let frame = 0;
    let key = "";
    let alive = true;
    const resize = new ResizeObserver(() => schedule());
    const watched = new Set<Element>();
    const measure = () => {
      frame = 0;
      const frameBox = root.getBoundingClientRect();
      const wells: WellBox[] = [];
      for (const item of anchors) {
        const element = measured(item, wrapped);
        if (!element) continue;
        if (!watched.has(element)) {
          watched.add(element);
          resize.observe(element);
        }
        const box = element.getBoundingClientRect();
        if (box.width === 0 || box.height === 0) continue;
        const radius = Number.parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0;
        const round = (value: number) => Math.round(value * 100) / 100;
        wells.push({
          x: round(box.left - frameBox.left + box.width / 2),
          y: round(box.top - frameBox.top + box.height / 2),
          halfWidth: round(box.width / 2),
          halfHeight: round(box.height / 2),
          radius: round(Math.min(radius, box.width / 2, box.height / 2)),
        });
      }
      const next: Scene = { width: Math.max(1, root.clientWidth), height: Math.max(1, root.clientHeight), wells };
      const signature = JSON.stringify(next);
      if (signature === key) return;
      key = signature;
      setScene(next);
    };
    function schedule() {
      if (alive && !frame) frame = requestAnimationFrame(measure);
    }
    // One level above the component, so an anchor beside a background-only well is noticed too.
    const around = root.parentElement?.parentElement?.parentElement ?? root;
    const mutation = new MutationObserver(schedule);
    mutation.observe(around, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["class", "style", "hidden", "open"] });
    resize.observe(root);
    around.addEventListener("transitionend", schedule);
    around.addEventListener("animationend", schedule);
    window.addEventListener("resize", schedule);
    void document.fonts.ready.then(schedule);
    schedule();
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      resize.disconnect();
      mutation.disconnect();
      around.removeEventListener("transitionend", schedule);
      around.removeEventListener("animationend", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [anchor, wrapped]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !interactive) return;
    const anchors = listOf(anchor);
    const wellAt = (target: EventTarget | null) =>
      target instanceof Node ? anchors.findIndex((item) => measured(item, wrapped)?.contains(target)) : -1;
    const move = (event: PointerEvent) => {
      const box = root.getBoundingClientRect();
      const x = event.clientX - box.left;
      const y = event.clientY - box.top;
      const s = state.current;
      s.hover = wellAt(event.target);
      // Over an anchor the well sinks instead of raising a hill on top of it.
      s.pointing = s.hover < 0 && x >= 0 && y >= 0 && x <= box.width && y <= box.height;
      if (!s.pointing) return;
      // A new hill starts under the pointer; a standing one follows it.
      const follow = s.hill < 0.05 ? 1 : 0.35;
      s.x += (x - s.x) * follow;
      s.y += (y - s.y) * follow;
    };
    const release = (event: PointerEvent) => {
      if (event.pointerType === "mouse") return;
      state.current.pointing = false;
      state.current.hover = -1;
    };
    const leave = () => {
      state.current.pointing = false;
      state.current.hover = -1;
    };
    const focusIn = (event: FocusEvent) => {
      const index = wellAt(event.target);
      // Pointer clicks also focus: only keyboard focus keeps the well deep.
      state.current.focus = index >= 0 && event.target instanceof Element && event.target.matches(":focus-visible") ? index : -1;
    };
    const focusOut = () => {
      state.current.focus = -1;
    };
    const click = (event: MouseEvent) => {
      const index = wellAt(event.target);
      if (index >= 0) state.current.press[index] = 0;
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", move, { passive: true });
    window.addEventListener("pointerup", release, { passive: true });
    window.addEventListener("pointercancel", leave);
    document.documentElement.addEventListener("pointerleave", leave);
    document.addEventListener("focusin", focusIn);
    document.addEventListener("focusout", focusOut);
    document.addEventListener("click", click);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", move);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", leave);
      document.documentElement.removeEventListener("pointerleave", leave);
      document.removeEventListener("focusin", focusIn);
      document.removeEventListener("focusout", focusOut);
      document.removeEventListener("click", click);
    };
  }, [anchor, wrapped, interactive]);

  return (
    <div ref={rootRef} className="absolute inset-0">
      <div ref={ref} className="absolute inset-0" />
      {status === "fallback" && <FallbackBands scene={scene} reach={reach} levels={levels} lean={[leanX, leanY]} colors={colors} />}
    </div>
  );
}

/* -------------------------------------------------------------------------------- the component */

/**
 * A background that knows where your button is: torn bands of color wrap around it like a deep
 * shaft on a map, and the pointer raises a second hill.
 *
 * ```tsx
 * const button = useRef<HTMLButtonElement>(null);
 * <ContourWell anchor={button} className="min-h-[32rem]">
 *   <button ref={button} type="button">Go deeper</button>
 * </ContourWell>
 * ```
 */
export function ContourWell({
  anchor,
  children,
  colors = ["#12334a", "#3d8494"],
  rings = 11,
  depth = 1,
  tilt = 0.6,
  roughness = 1,
  interactive = true,
  seed = 1,
  paused = false,
  className,
  style,
  ...props
}: ContourWellProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const wrapped = anchor === undefined;

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const observer = new IntersectionObserver((entries) => setNear(entries[entries.length - 1].isIntersecting), { rootMargin: "160px" });
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={rootRef}
      className={cn("relative isolate min-h-96 w-full overflow-hidden text-white", wrapped && "grid place-items-center p-6", className)}
      style={{ background: colors[0], "--contour-well-ground": colors[0], ...style } as CSSProperties}
      {...props}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        {near && (
          <WellLayer
            anchor={anchor ?? wrapperRef}
            wrapped={wrapped}
            colors={colors}
            rings={rings}
            depth={depth}
            tilt={tilt}
            roughness={roughness}
            interactive={interactive}
            seed={seed}
            paused={paused}
          />
        )}
      </div>
      {wrapped ? (
        <div ref={wrapperRef} className="relative w-fit max-w-full">
          {children ?? (
            <button
              type="button"
              className="min-h-14 cursor-pointer rounded-xl bg-white px-8 text-base font-medium text-neutral-950 outline-none hover:bg-neutral-100 focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-4 focus-visible:ring-offset-(--contour-well-ground)"
            >
              Go deeper
            </button>
          )}
        </div>
      ) : (
        children
      )}
    </div>
  );
}
