import { RAIL_FRAGMENT, RAIL_VERTEX } from "@/lib/pinched-rail/shader.glsl";

/** Everything one frame of the lens needs. Lengths are CSS px, positions are items. */
export interface RailFrame {
  width: number;
  height: number;
  dpr: number;
  position: number;
  loop: boolean;
  card: number;
  zone: number;
  flare: number;
  split: number;
  land: number;
  landSlot: number;
  cleanSlot: number;
  /** Color behind the covers, channels 0 to 1. */
  background: readonly [number, number, number];
}

export interface RailRenderer {
  /** Uploads the labeled layers followed by the clean ones, all one size. False when that fails. */
  upload(layers: readonly HTMLCanvasElement[]): boolean;
  /** Number of covers in the current texture, 0 before an upload or after a lost context. */
  count(): number;
  draw(frame: RailFrame): void;
  dispose(): void;
}

const UNIFORMS = ["covers", "size", "dpr", "position", "count", "loop", "card", "zone", "flare", "split", "land", "landSlot", "cleanSlot", "texWidth", "background"] as const;

/**
 * The WebGL2 side of Pinched Cover Rail: one full-canvas pass over a texture array of covers.
 * Returns null when WebGL2 is not available, so the caller can keep its flat cards.
 */
export function createRailRenderer(canvas: HTMLCanvasElement, events: { onLost: () => void; onRestored: () => void }): RailRenderer | null {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false });
  if (!gl) return null;

  let program: WebGLProgram | null = null;
  let texture: WebGLTexture | null = null;
  let locations: Partial<Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>> = {};
  let covers = 0;
  let textureWidth = 1;

  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
  };

  const build = () => {
    const vertex = compile(gl.VERTEX_SHADER, RAIL_VERTEX);
    const fragment = compile(gl.FRAGMENT_SHADER, RAIL_FRAGMENT);
    const next = gl.createProgram();
    if (!vertex || !fragment || !next) return false;
    gl.attachShader(next, vertex);
    gl.attachShader(next, fragment);
    gl.linkProgram(next);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(next, gl.LINK_STATUS)) {
      gl.deleteProgram(next);
      return false;
    }
    program = next;
    locations = Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(next, `u_${name}`)]));
    return true;
  };

  if (!build()) return null;

  const onLost = (event: Event) => {
    event.preventDefault();
    program = null;
    texture = null;
    covers = 0;
    events.onLost();
  };
  const onRestored = () => {
    if (build()) events.onRestored();
  };
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);

  return {
    upload(layers) {
      const first = layers[0];
      if (!first || !program || gl.isContextLost() || layers.length > gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS)) return false;
      const { width, height } = first;
      const next = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, next);
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.floor(Math.log2(Math.max(width, height))) + 1, gl.RGBA8, width, height, layers.length);
      try {
        layers.forEach((layer, i) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, width, height, 1, gl.RGBA, gl.UNSIGNED_BYTE, layer));
      } catch {
        // A picture from another origin without CORS headers cannot be uploaded.
        gl.deleteTexture(next);
        return false;
      }
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.deleteTexture(texture);
      texture = next;
      textureWidth = width;
      covers = layers.length / 2;
      return true;
    },
    count: () => covers,
    draw(frame) {
      if (!program || !texture || gl.isContextLost()) return;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
      const at = (name: (typeof UNIFORMS)[number]) => locations[name] ?? null;
      gl.uniform1i(at("covers"), 0);
      gl.uniform2f(at("size"), frame.width, frame.height);
      gl.uniform1f(at("dpr"), frame.dpr);
      gl.uniform1f(at("position"), frame.position);
      gl.uniform1f(at("count"), covers);
      gl.uniform1f(at("loop"), frame.loop ? 1 : 0);
      gl.uniform1f(at("card"), frame.card);
      gl.uniform1f(at("zone"), frame.zone);
      gl.uniform1f(at("flare"), frame.flare);
      gl.uniform1f(at("split"), frame.split);
      gl.uniform1f(at("land"), frame.land);
      gl.uniform1f(at("landSlot"), frame.landSlot);
      gl.uniform1f(at("cleanSlot"), frame.cleanSlot);
      gl.uniform1f(at("texWidth"), textureWidth);
      gl.uniform3f(at("background"), ...frame.background);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      // The context itself stays: the same canvas may be set up again (React remounts effects).
      gl.deleteTexture(texture);
      gl.deleteProgram(program);
      texture = null;
      program = null;
      covers = 0;
    },
  };
}
