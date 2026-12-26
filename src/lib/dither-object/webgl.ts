/**
 * Framework-free WebGL2 stage lifecycle helper for #291 Dithered Object.
 *
 * Manages shader compilation, uniform binding, software-renderer detection, context loss/restore,
 * DPR capping (at 2), offscreen/hidden-tab pausing, automatic rAF sleep when stationary, and
 * explicit GPU context release (`WEBGL_lose_context`) on dispose.
 */

import type { Vec3 } from "@/lib/color";
import { DITHERED_OBJECT_VERTEX_SHADER } from "@/lib/dither-object/shader.glsl";

/** Read-only uniform snapshot produced by the host component for one rendered frame. */
export interface DitheredFrameSnapshot {
  /** Built-in object preset index (0-5). */
  objectId: number;
  /** Turntable yaw angle in radians. */
  yaw: number;
  /** Camera elevation pitch in radians. */
  pitch: number;
  /** Internal mechanism spin clock in seconds. */
  spin: number;
  /** Axial explode factor, 0 to 1. */
  explode: number;
  /** Mechanical fault/wear factor, 0 to 1. */
  wear: number;
  /** Fixed dot grid pitch in CSS pixels. */
  cell: number;
  /** Deterministic seed. */
  seed: number;
  /** Pointer-driven light offset X in [-1, 1]. */
  lightX: number;
  /** Pointer-driven light offset Y in [-1, 1]. */
  lightY: number;
  /** Background color as 0-255 RGB. */
  bgRgb: Vec3;
  /** Number of active inks (1 to 3). */
  inkCount: number;
  /** Primary ink color as 0-255 RGB. */
  ink0: Vec3;
  /** Secondary ink color as 0-255 RGB. */
  ink1: Vec3;
  /** Accent ink color as 0-255 RGB. */
  ink2: Vec3;
  /** Whether animation should request another frame; when false, the loop sleeps. */
  active: boolean;
}

/** Imperative control handle returned by `mountDitheredWebGL`. */
export interface DitheredWebGLController {
  /** Re-checks visibility, reduced motion and motion state; wakes or sleeps the loop. */
  wake: () => void;
  /** Draws one up-to-date frame immediately and wakes the loop if needed. */
  redraw: () => void;
  /** Stops the loop, disconnects observers, removes the canvas and frees the GPU context. */
  dispose: () => void;
}

/** Options passed to `mountDitheredWebGL`. */
export interface MountDitheredWebGLOptions {
  /** Host container element sized by layout. */
  host: HTMLElement;
  /** GLSL ES 3.00 fragment shader source. */
  fragmentShader: string;
  /** Advances kinematic state by `dt` seconds and returns uniforms to draw. */
  onStep: (dt: number, now: number, reducedMotion: boolean, coarsePointer: boolean) => DitheredFrameSnapshot;
  /** Called if WebGL2 is unavailable, software-rendered, failed to compile or lost context. */
  onFallback: () => void;
}

const UNIFORM_NAMES = [
  "u_time",
  "u_resolution",
  "u_object",
  "u_yaw",
  "u_pitch",
  "u_spin",
  "u_explode",
  "u_wear",
  "u_cell",
  "u_dpr",
  "u_seed",
  "u_lightOffset",
  "u_bg",
  "u_inkCount",
  "u_ink0",
  "u_ink1",
  "u_ink2",
] as const;

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
  return null;
}

function linkProgram(gl: WebGL2RenderingContext, fragmentSource: string): WebGLProgram | null {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, DITHERED_OBJECT_VERTEX_SHADER);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = vertex && fragment ? gl.createProgram() : null;
  if (program && vertex && fragment) {
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.detachShader(program, vertex);
    gl.detachShader(program, fragment);
  }
  if (vertex) gl.deleteShader(vertex);
  if (fragment) gl.deleteShader(fragment);
  if (!program) return null;
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
  gl.deleteProgram(program);
  return null;
}

/**
 * Mounts a single-pass WebGL2 canvas inside `host`. Call on mount (only while near the viewport)
 * and call `dispose()` on unmount to release the WebGL context.
 */
export function mountDitheredWebGL({
  host,
  fragmentShader,
  onStep,
  onFallback,
}: MountDitheredWebGLOptions): DitheredWebGLController {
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
    transition: "opacity 240ms ease-out",
  });
  host.appendChild(canvas);

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const coarsePointer = window.matchMedia("(pointer: coarse)");

  let gl: WebGL2RenderingContext | null = null;
  let program: WebGLProgram | null = null;
  const locs: Record<string, WebGLUniformLocation | null> = {};
  let raf = 0;
  let lastFrame = 0;
  let inView = true;
  let pageVisible = document.visibilityState === "visible";
  let needsResize = true;
  let drawn = false;
  let lost = false;
  let disposed = false;

  const build = (): boolean => {
    gl ??= canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power",
    });
    if (!gl) return false;
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer)) return false;

    program = linkProgram(gl, fragmentShader);
    if (!program) return false;
    for (const name of UNIFORM_NAMES) locs[name] = gl.getUniformLocation(program, name);
    needsResize = true;
    return true;
  };

  const resize = () => {
    if (!gl) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(host.clientWidth * dpr));
    const h = Math.max(1, Math.round(host.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    needsResize = false;
  };

  const drawSnapshot = (snap: DitheredFrameSnapshot) => {
    if (!gl || !program || lost || disposed) return;
    if (needsResize) resize();
    const dpr = host.clientWidth > 0 ? Math.max(0.5, canvas.width / host.clientWidth) : 1;

    gl.useProgram(program);
    if (locs.u_time) gl.uniform1f(locs.u_time, snap.spin);
    if (locs.u_resolution) gl.uniform2f(locs.u_resolution, canvas.width, canvas.height);
    if (locs.u_object) gl.uniform1i(locs.u_object, snap.objectId);
    if (locs.u_yaw) gl.uniform1f(locs.u_yaw, snap.yaw);
    if (locs.u_pitch) gl.uniform1f(locs.u_pitch, snap.pitch);
    if (locs.u_spin) gl.uniform1f(locs.u_spin, snap.spin);
    if (locs.u_explode) gl.uniform1f(locs.u_explode, snap.explode);
    if (locs.u_wear) gl.uniform1f(locs.u_wear, snap.wear);
    if (locs.u_cell) gl.uniform1f(locs.u_cell, snap.cell);
    if (locs.u_dpr) gl.uniform1f(locs.u_dpr, dpr);
    if (locs.u_seed) gl.uniform1f(locs.u_seed, snap.seed);
    if (locs.u_lightOffset) gl.uniform2f(locs.u_lightOffset, snap.lightX, snap.lightY);
    if (locs.u_bg) gl.uniform3f(locs.u_bg, snap.bgRgb[0] / 255, snap.bgRgb[1] / 255, snap.bgRgb[2] / 255);
    if (locs.u_inkCount) gl.uniform1i(locs.u_inkCount, snap.inkCount);
    if (locs.u_ink0) gl.uniform3f(locs.u_ink0, snap.ink0[0] / 255, snap.ink0[1] / 255, snap.ink0[2] / 255);
    if (locs.u_ink1) gl.uniform3f(locs.u_ink1, snap.ink1[0] / 255, snap.ink1[1] / 255, snap.ink1[2] / 255);
    if (locs.u_ink2) gl.uniform3f(locs.u_ink2, snap.ink2[0] / 255, snap.ink2[1] / 255, snap.ink2[2] / 255);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!drawn) {
      drawn = true;
      canvas.style.opacity = "1";
    }
  };

  const canAnimate = () => !disposed && !lost && program !== null && inView && pageVisible && !reducedMotion.matches;

  const tick = (now: number) => {
    raf = 0;
    if (!canAnimate()) {
      lastFrame = 0;
      drawSnapshot(onStep(0, now, reducedMotion.matches, coarsePointer.matches));
      return;
    }
    const dt = lastFrame ? Math.min(0.05, (now - lastFrame) / 1000) : 0;
    lastFrame = now;
    const snap = onStep(dt, now, reducedMotion.matches, coarsePointer.matches);
    drawSnapshot(snap);
    if (snap.active) {
      raf = requestAnimationFrame(tick);
    } else {
      lastFrame = 0;
    }
  };

  const wake = () => {
    if (disposed || lost || !program) return;
    if (!canAnimate()) {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      lastFrame = 0;
      drawSnapshot(onStep(0, performance.now(), reducedMotion.matches, coarsePointer.matches));
      return;
    }
    if (!raf) {
      lastFrame = 0;
      raf = requestAnimationFrame(tick);
    }
  };

  const redraw = () => {
    if (disposed || lost || !program) return;
    drawSnapshot(onStep(0, performance.now(), reducedMotion.matches, coarsePointer.matches));
    wake();
  };

  const intersection = new IntersectionObserver(
    ([entry]) => {
      inView = entry?.isIntersecting ?? true;
      wake();
    },
    { rootMargin: "120px" },
  );
  const resizeObserver = new ResizeObserver(() => {
    needsResize = true;
    drawSnapshot(onStep(0, performance.now(), reducedMotion.matches, coarsePointer.matches));
  });
  const onVisibility = () => {
    pageVisible = document.visibilityState === "visible";
    wake();
  };
  const onMotionChange = () => wake();
  const onContextLost = (event: Event) => {
    event.preventDefault();
    lost = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    onFallback();
  };
  const onContextRestored = () => {
    lost = false;
    if (build()) wake();
    else onFallback();
  };

  const start = requestAnimationFrame(() => {
    if (disposed) return;
    if (!build()) {
      onFallback();
      return;
    }
    canvas.addEventListener("webglcontextlost", onContextLost);
    canvas.addEventListener("webglcontextrestored", onContextRestored);
    document.addEventListener("visibilitychange", onVisibility);
    reducedMotion.addEventListener("change", onMotionChange);
    intersection.observe(host);
    resizeObserver.observe(host);
    redraw();
  });

  return {
    wake,
    redraw,
    dispose() {
      disposed = true;
      cancelAnimationFrame(start);
      if (raf) cancelAnimationFrame(raf);
      intersection.disconnect();
      resizeObserver.disconnect();
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      document.removeEventListener("visibilitychange", onVisibility);
      reducedMotion.removeEventListener("change", onMotionChange);
      if (gl) {
        if (program) gl.deleteProgram(program);
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      }
      canvas.remove();
    },
  };
}
