"use client";

import { useEffect, useRef, useState } from "react";
import { isSoftwareRenderer } from "@/lib/webgl/ping-pong";

/** Numbers, vectors and typed arrays accepted by `usePointsCanvas` uniforms. */
export type PointsUniformValue = number | boolean | readonly number[] | Float32Array;

/**
 * Lifecycle state of the WebGL2 points canvas:
 * - `idle`: before initialization (always the server and first client render value)
 * - `running`: animating on `requestAnimationFrame`
 * - `static`: a single frame is on screen (paused, offscreen, hidden tab or reduced motion)
 * - `fallback`: WebGL2 is unavailable, shaders failed to compile, or the context was lost
 */
export type PointsStatus = "idle" | "running" | "static" | "fallback";

/** Blending equation applied when rasterizing point sprites. */
export type PointsBlendMode = "premultiplied" | "alpha" | "additive";

/** Static per-vertex float attribute buffer uploaded once per geometry build. */
export interface PointsAttribute {
  /** Attribute name declared in the vertex shader (`in vec2/vec3/vec4 ...`). */
  name: string;
  /** Number of float components per vertex (1–4). */
  size: number;
  /** Tightly packed float data of length `count * size`. */
  data: Float32Array;
}

/** Frame context passed to the `uniforms` callback. */
export interface PointsFrameContext {
  /** Accumulated shader clock in seconds (or `staticTime` under reduced motion). */
  time: number;
  /** Frame delta in seconds (`0` on static redraws while asleep). */
  dt: number;
  /** Active backing-store device pixel ratio (capped at `maxDpr`). */
  dpr: number;
  /** Backing-store width in device pixels. */
  width: number;
  /** Backing-store height in device pixels. */
  height: number;
  /** Smoothed pointer position normalized to `[0, 1]` with `y` pointing up. */
  pointer: readonly [number, number];
  /** Smoothed pointer presence from `0` (outside) to `1` (inside host). */
  pointerActive: number;
  /** True when the active WebGL2 driver is a software renderer. */
  software: boolean;
  /** Effective vertex count currently uploaded on the GPU. */
  pointCount: number;
}

/** Options for `usePointsCanvas`. */
export interface UsePointsCanvasOptions {
  /** GLSL ES 3.00 vertex shader source (must start with `#version 300 es`). */
  vertexShader: string;
  /** GLSL ES 3.00 fragment shader source (must start with `#version 300 es`). */
  fragmentShader: string;
  /** Requested point count on desktop hardware GPUs. */
  count: number;
  /** Point cap used on phones and software renderers (`isSoftwareRenderer`). @default 8000 */
  lowPowerCount?: number;
  /** Builds static per-vertex buffers for the active point count. Uploaded once; never per frame. */
  buildAttributes: (count: number) => readonly PointsAttribute[];
  /** Changing this key rebuilds static vertex buffers (e.g. when `seed` changes) without resetting time. */
  geometryKey?: string | number;
  /** Changing this key forces a single redraw even while the loop is asleep (e.g. tone or theme change). */
  redrawKey?: string | number;
  /** Custom uniforms by name, evaluated per draw without recreating the WebGL program. */
  uniforms?: Record<string, PointsUniformValue> | ((ctx: PointsFrameContext) => Record<string, PointsUniformValue>);
  /** RGBA clear color in `[0, 1]`, or a callback resolved per draw. @default [0, 0, 0, 0] */
  clearColor?: readonly [number, number, number, number] | (() => readonly [number, number, number, number]);
  /** Blending mode, or a callback resolved per draw. @default "premultiplied" */
  blend?: PointsBlendMode | (() => PointsBlendMode);
  /** Clock multiplier. @default 1 */
  speed?: number;
  /** Freeze the clock and sleep the animation loop. @default false */
  paused?: boolean;
  /** Highest device pixel ratio used. @default 2 */
  maxDpr?: number;
  /** Track pointer coordinates over the host element. @default false */
  pointer?: boolean;
  /** Clock value in seconds rendered under `prefers-reduced-motion: reduce`. @default 2.2 */
  staticTime?: number;
}

interface UniformSlot {
  location: WebGLUniformLocation;
  type: number;
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
  return null;
}

function linkProgram(gl: WebGL2RenderingContext, vertexSource: string, fragmentSource: string): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = vs && fs ? gl.createProgram() : null;
  if (program && vs && fs) {
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.detachShader(program, vs);
    gl.detachShader(program, fs);
  }
  if (vs) gl.deleteShader(vs);
  if (fs) gl.deleteShader(fs);
  if (!program) return null;
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
  gl.deleteProgram(program);
  return null;
}

function collectUniforms(gl: WebGL2RenderingContext, program: WebGLProgram): Map<string, UniformSlot> {
  const slots = new Map<string, UniformSlot>();
  const total = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < total; i++) {
    const info = gl.getActiveUniform(program, i);
    const location = info && gl.getUniformLocation(program, info.name);
    if (info && location) {
      slots.set(info.name.replace(/\[0\]$/, ""), { location, type: info.type });
    }
  }
  return slots;
}

function setUniform(gl: WebGL2RenderingContext, slot: UniformSlot, value: PointsUniformValue): void {
  const { location, type } = slot;
  const isInt = type === gl.INT || type === gl.BOOL;
  if (typeof value === "boolean" || typeof value === "number") {
    const n = Number(value);
    if (isInt) gl.uniform1i(location, n);
    else gl.uniform1f(location, n);
    return;
  }
  const list = value as number[] | Float32Array;
  if (isInt) gl.uniform1iv(location, Int32Array.from(list));
  else if (type === gl.FLOAT_VEC2) gl.uniform2fv(location, list);
  else if (type === gl.FLOAT_VEC3) gl.uniform3fv(location, list);
  else if (type === gl.FLOAT_VEC4) gl.uniform4fv(location, list);
  else gl.uniform1fv(location, list);
}

function applyBlendMode(gl: WebGL2RenderingContext, mode: PointsBlendMode): void {
  gl.enable(gl.BLEND);
  gl.blendEquation(gl.FUNC_ADD);
  if (mode === "additive") {
    gl.blendFunc(gl.ONE, gl.ONE);
  } else if (mode === "alpha") {
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  } else {
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
}

function detectPhone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(pointer: coarse)").matches ||
    window.matchMedia("(max-width: 640px)").matches
  );
}

/**
 * Reusable WebGL2 `gl.POINTS` canvas hook. Uploads static per-vertex attribute buffers once into a
 * VAO and drives particle motion strictly through uniforms and vertex shader math — zero buffer
 * uploads per frame.
 *
 * Caps point count automatically on phones and software renderers (`isSoftwareRenderer`), caps DPR,
 * pauses offscreen, in hidden tabs, when `paused` is true and under `prefers-reduced-motion`, still
 * redraws on `redrawKey` / `geometryKey` / resize changes while asleep, and recovers cleanly from
 * WebGL context loss.
 */
export function usePointsCanvas<T extends HTMLElement = HTMLDivElement>(options: UsePointsCanvasOptions) {
  const ref = useRef<T>(null);
  const [status, setStatus] = useState<PointsStatus>("idle");
  const latest = useRef(options);
  const syncRef = useRef<() => void>(() => {});
  const rebuildRef = useRef<() => void>(() => {});
  const timeRef = useRef(0);

  const { vertexShader, fragmentShader, geometryKey, count, lowPowerCount } = options;

  // Keep fresh option callbacks and react to pause / redrawKey changes without restarting the loop.
  useEffect(() => {
    latest.current = options;
    syncRef.current();
  });

  // Rebuild static vertex buffers only when seed/geometry or point caps change.
  useEffect(() => {
    rebuildRef.current();
  }, [geometryKey, count, lowPowerCount]);

  useEffect(() => {
    const host = ref.current;
    if (!host) return;

    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    Object.assign(canvas.style, {
      position: "absolute",
      inset: "0",
      width: "100%",
      height: "100%",
      display: "block",
      pointerEvents: "none",
      opacity: "0",
    });
    host.appendChild(canvas);

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const pointerPos: [number, number] = [0.5, 0.5];
    const pointerTarget: [number, number] = [0.5, 0.5];

    let gl: WebGL2RenderingContext | null = null;
    let program: WebGLProgram | null = null;
    let vao: WebGLVertexArrayObject | null = null;
    let buffers: WebGLBuffer[] = [];
    let uniforms = new Map<string, UniformSlot>();
    let reported: PointsStatus = "idle";
    let raf = 0;
    let lastFrame = 0;
    let clock = 0;
    let dpr = 1;
    let pointCount = 0;
    let software = false;
    let pointerActive = 0;
    let pointerActiveTarget = 0;
    let inView = false;
    let pageVisible = document.visibilityState === "visible";
    let needsResize = true;
    let drawn = false;
    let lost = false;
    let lastRedrawKey: string | number | undefined = latest.current.redrawKey;
    let lastStaticTime: number | undefined = latest.current.staticTime;

    const report = (next: PointsStatus) => {
      if (next === reported) return;
      reported = next;
      setStatus(next);
    };

    const deleteGeometry = () => {
      if (!gl) return;
      for (const buf of buffers) gl.deleteBuffer(buf);
      buffers = [];
      if (vao) {
        gl.deleteVertexArray(vao);
        vao = null;
      }
      pointCount = 0;
    };

    const computeCount = (): number => {
      const requested = Math.max(1, Math.floor(latest.current.count));
      const lowCap = Math.max(1, Math.floor(latest.current.lowPowerCount ?? Math.min(requested, 8000)));
      return software || detectPhone() ? Math.min(requested, lowCap) : requested;
    };

    const uploadGeometry = (): boolean => {
      if (!gl || !program || lost) return false;
      deleteGeometry();

      const nextCount = computeCount();
      const attrs = latest.current.buildAttributes(nextCount);
      const nextVao = gl.createVertexArray();
      if (!nextVao) return false;

      gl.bindVertexArray(nextVao);
      const created: WebGLBuffer[] = [];
      for (const attr of attrs) {
        const loc = gl.getAttribLocation(program, attr.name);
        if (loc < 0) continue;
        const buf = gl.createBuffer();
        if (!buf) continue;
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, attr.data, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, attr.size, gl.FLOAT, false, 0, 0);
        created.push(buf);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      gl.bindVertexArray(null);

      vao = nextVao;
      buffers = created;
      pointCount = nextCount;
      return true;
    };

    const build = (): boolean => {
      gl ??= canvas.getContext("webgl2", {
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: true,
        powerPreference: "low-power",
      });
      if (!gl) return false;

      software = isSoftwareRenderer(gl);
      program = linkProgram(gl, vertexShader, fragmentShader);
      if (!program) return false;

      uniforms = collectUniforms(gl, program);
      if (!uploadGeometry()) {
        gl.deleteProgram(program);
        program = null;
        return false;
      }
      needsResize = true;
      return true;
    };

    const resize = () => {
      if (!gl) return;
      const maxDpr = latest.current.maxDpr ?? 2;
      dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      const width = Math.max(1, Math.round(host.clientWidth * dpr));
      const height = Math.max(1, Math.round(host.clientHeight * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
      needsResize = false;
    };

    const draw = (t: number, dt: number) => {
      if (!gl || !program || !vao || lost || pointCount <= 0) return;
      if (needsResize) resize();

      // Compute custom uniforms first so dynamic clearColor/blend callbacks read the same frame state.
      const customOpt = latest.current.uniforms;
      const custom =
        typeof customOpt === "function"
          ? customOpt({
              time: t,
              dt,
              dpr,
              width: canvas.width,
              height: canvas.height,
              pointer: pointerPos,
              pointerActive,
              software,
              pointCount,
            })
          : customOpt;

      const clearOpt = latest.current.clearColor;
      const clear = typeof clearOpt === "function" ? clearOpt() : (clearOpt ?? [0, 0, 0, 0]);
      gl.clearColor(clear[0], clear[1], clear[2], clear[3]);
      gl.clear(gl.COLOR_BUFFER_BIT);

      const blendOpt = latest.current.blend;
      const blendMode = typeof blendOpt === "function" ? blendOpt() : (blendOpt ?? "premultiplied");
      applyBlendMode(gl, blendMode);

      gl.useProgram(program);
      gl.bindVertexArray(vao);

      const applyUniform = (name: string, value: PointsUniformValue) => {
        const slot = uniforms.get(name);
        if (slot && gl) setUniform(gl, slot, value);
      };

      applyUniform("u_time", t);
      applyUniform("u_resolution", [canvas.width, canvas.height]);
      applyUniform("u_dpr", dpr);
      applyUniform("u_pointer", pointerPos);
      applyUniform("u_pointerActive", pointerActive);
      applyUniform("u_pointCount", pointCount);
      if (custom) {
        for (const key in custom) applyUniform(key, custom[key]);
      }

      gl.drawArrays(gl.POINTS, 0, pointCount);
      gl.bindVertexArray(null);

      if (!drawn) {
        drawn = true;
        canvas.style.opacity = "1";
      }
    };

    const still = () => reducedMotion.matches;
    const shouldRun = () =>
      !lost && program !== null && inView && pageVisible && !latest.current.paused && !still();

    const settle = (forceDraw = false) => {
      lastFrame = 0;
      if (lost || !program) return;
      if (!forceDraw && drawn && (!inView || !pageVisible)) {
        report("static");
        return;
      }
      timeRef.current = still() ? (latest.current.staticTime ?? 2.2) : clock;
      draw(timeRef.current, 0);
      report("static");
    };

    const frame = (now: number) => {
      raf = 0;
      if (!shouldRun()) {
        settle();
        return;
      }
      const dt = lastFrame ? Math.min((now - lastFrame) / 1000, 0.1) : 0;
      lastFrame = now;
      clock += dt * (latest.current.speed ?? 1);

      const ease = dt > 0 ? 1 - Math.exp(-dt * 10) : 1;
      pointerPos[0] += (pointerTarget[0] - pointerPos[0]) * ease;
      pointerPos[1] += (pointerTarget[1] - pointerPos[1]) * ease;
      pointerActive += (pointerActiveTarget - pointerActive) * ease;

      draw(clock, dt);
      timeRef.current = clock;
      report("running");
      raf = requestAnimationFrame(frame);
    };

    const update = (forceRedraw = false) => {
      if (shouldRun()) {
        if (!raf) raf = requestAnimationFrame(frame);
        return;
      }
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      if (forceRedraw || !drawn || reported !== "static") {
        settle(forceRedraw);
      }
    };

    const syncFromProps = () => {
      const nextRedrawKey = latest.current.redrawKey;
      const nextStaticTime = latest.current.staticTime;
      const visualsChanged = nextRedrawKey !== lastRedrawKey || nextStaticTime !== lastStaticTime;
      lastRedrawKey = nextRedrawKey;
      lastStaticTime = nextStaticTime;
      update(visualsChanged);
    };

    const rebuildFromProps = () => {
      if (!gl || !program || lost) return;
      if (uploadGeometry()) {
        if (!raf) settle(true);
      }
    };

    const intersection = new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting;
        update();
      },
      { rootMargin: "120px" },
    );

    const resizeObserver = new ResizeObserver(() => {
      needsResize = true;
      if (!raf && inView && pageVisible) settle(true);
    });

    const onVisibility = () => {
      pageVisible = document.visibilityState === "visible";
      update();
    };

    const onReducedChange = () => {
      update(true);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!latest.current.pointer) return;
      const rect = host.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const x = (event.clientX - rect.left) / rect.width;
      const y = 1 - (event.clientY - rect.top) / rect.height;
      pointerTarget[0] = Math.min(1, Math.max(0, x));
      pointerTarget[1] = Math.min(1, Math.max(0, y));
      pointerActiveTarget = 1;
    };

    const onPointerLeave = () => {
      pointerActiveTarget = 0;
    };

    const onContextLost = (event: Event) => {
      event.preventDefault();
      lost = true;
      drawn = false;
      canvas.style.opacity = "0";
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      report("fallback");
    };

    const onContextRestored = () => {
      lost = false;
      if (build()) update(true);
      else report("fallback");
    };

    const start = requestAnimationFrame(() => {
      if (!build()) {
        report("fallback");
        return;
      }
      canvas.addEventListener("webglcontextlost", onContextLost);
      canvas.addEventListener("webglcontextrestored", onContextRestored);
      document.addEventListener("visibilitychange", onVisibility);
      reducedMotion.addEventListener("change", onReducedChange);
      host.addEventListener("pointermove", onPointerMove, { passive: true });
      host.addEventListener("pointerleave", onPointerLeave, { passive: true });
      host.addEventListener("pointercancel", onPointerLeave, { passive: true });
      intersection.observe(host);
      resizeObserver.observe(host);
      syncRef.current = syncFromProps;
      rebuildRef.current = rebuildFromProps;
      // Draw initial static frame immediately if host is already laid out; IntersectionObserver wakes the loop.
      settle(true);
    });

    return () => {
      cancelAnimationFrame(start);
      if (raf) cancelAnimationFrame(raf);
      syncRef.current = () => {};
      rebuildRef.current = () => {};
      intersection.disconnect();
      resizeObserver.disconnect();
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      document.removeEventListener("visibilitychange", onVisibility);
      reducedMotion.removeEventListener("change", onReducedChange);
      host.removeEventListener("pointermove", onPointerMove);
      host.removeEventListener("pointerleave", onPointerLeave);
      host.removeEventListener("pointercancel", onPointerLeave);
      if (gl) {
        deleteGeometry();
        if (program) gl.deleteProgram(program);
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      }
      canvas.remove();
    };
  }, [vertexShader, fragmentShader]);

  return { ref, status, time: timeRef };
}
