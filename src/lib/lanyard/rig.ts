import { GLSL_STUDIO } from "@/lib/webgl/studio.glsl";

/** What the rig looks like this frame. Lengths are CSS px from the canvas's top-left corner, y down. */
export interface RigFrame {
  /** Strap center line from the top down, as x, y pairs. */
  line: Float32Array;
  /** Points used in `line`. */
  count: number;
  /** Where the strap ends and the metal begins. */
  end: [number, number];
  /** Turn of the badge and of the last bit of strap in the plane of the screen, in radians. */
  angle: number;
  lean: number;
  /** Turn of the strap's end around its own length, in radians. */
  twist: number;
  /** Turn of the card around the same axis, including a flip, in radians. */
  card: number;
}

export interface RigStyle {
  /** Strap color, 0–1 per channel. */
  strap: readonly [number, number, number];
  /** Text woven into the strap. */
  text: string;
  /** Strap width in px. */
  width: number;
  /** Top edge of the card below the strap's end, and the card's width, in px. */
  cardTop: number;
  cardWidth: number;
}

const RIBBON_VERTEX = /* glsl */ `#version 300 es
layout(location = 0) in vec2 a_center;
layout(location = 1) in vec2 a_normal;
layout(location = 2) in vec3 a_strip; // side, length so far, 0 at the top to 1 at the end
uniform vec2 u_canvas;
uniform float u_width;
uniform float u_twist;
out vec2 v_at;
out float v_turn;
out vec2 v_across;
void main() {
  // The twist builds up toward the end, where the metal pulls on it.
  float turn = u_twist * a_strip.z * a_strip.z;
  vec2 p = a_center + a_normal * a_strip.x * u_width * 0.5 * cos(turn);
  v_at = vec2(a_strip.x, a_strip.y);
  v_turn = turn;
  v_across = a_normal;
  gl_Position = vec4(p / u_canvas * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}`;

const RIBBON_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
uniform vec3 u_strap;
uniform float u_width;
uniform float u_length;
uniform sampler2D u_print;
uniform float u_printLength;
in vec2 v_at;
in float v_turn;
in vec2 v_across;
out vec4 fragColor;
${GLSL_STUDIO}
void main() {
  float side = v_at.x;
  vec2 cloth = vec2(side * u_width * 0.5, v_at.y);
  // Threads fade out where the screen is too coarse to show them.
  float fine = 1.0 - smoothstep(0.55, 1.25, max(fwidth(cloth.x), fwidth(cloth.y)));
  float over = sin((cloth.y + cloth.x) * 1.65);
  float under = sin((cloth.y - cloth.x) * 1.65);
  vec2 thread = vec2(cos((cloth.y - cloth.x) * 1.65), cos((cloth.y + cloth.x) * 1.65)) * 0.3 * fine;

  // Hems: the edge folds over, with a groove and a line of stitches inside it.
  float fromEdge = u_width * 0.5 * (1.0 - abs(side));
  float hem = 1.0 - smoothstep(3.6, 4.6, fromEdge);
  float groove = exp(-pow((fromEdge - 4.6) / 0.7, 2.0));
  float stitchLine = exp(-pow((fromEdge - 6.4) / 0.62, 2.0));
  float stitch = stitchLine * smoothstep(0.0, 0.12, fract(cloth.y / 6.5)) * (1.0 - smoothstep(0.54, 0.66, fract(cloth.y / 6.5)));
  float cup = side * 0.3 + sign(side) * (1.0 - smoothstep(0.0, 1.8, fromEdge)) * 0.9 + sign(side) * groove * 0.4;

  // The cloth's own frame: across, along (down the strap) and out toward the camera.
  vec3 across = vec3(v_across.x, -v_across.y, 0.0);
  vec3 along = vec3(v_across.y, v_across.x, 0.0);
  float c = cos(v_turn), s = sin(v_turn);
  vec3 outward = vec3(0.0, 0.0, 1.0);
  vec3 a2 = across * c - outward * s;
  vec3 n2 = outward * c + across * s;
  vec3 n = normalize(n2 + a2 * (cup + thread.x) + along * thread.y);

  float ink = texture(u_print, vec2(v_at.y / u_printLength, 0.5 - side * 0.5)).r;
  vec3 dye = u_strap * (0.9 + 0.16 * (over * 0.5 + under * 0.5) * fine);
  dye = mix(dye, mix(dye, vec3(1.0), 0.86), ink * (0.9 + 0.1 * over * fine));
  dye = mix(dye, mix(u_strap, vec3(1.0), 0.55), stitch * 0.85);
  dye *= 1.0 - groove * 0.35;
  dye *= 1.0 - hem * 0.06;

  float cosine = max(n.z, 0.0);
  vec3 col = dye * (0.16 + 0.9 * studioShade(n));
  // Fibers catch the light at a grazing angle.
  col += (0.04 + 0.5 * dye) * pow(1.0 - cosine, 2.5) * studioShade(n) * 0.55;
  col += studio(reflect(vec3(0.0, 0.0, -1.0), n), 0.85) * 0.022;
  // The metal shades the last bit of the strap.
  col *= 1.0 - 0.45 * smoothstep(u_length - 24.0, u_length - 8.0, v_at.y);
  fragColor = vec4(shoulder(col), 1.0);
}`;

const METAL_VERTEX = /* glsl */ `#version 300 es
uniform vec2 u_canvas;
uniform vec2 u_end;
uniform float u_angle;
out vec2 v_p;
void main() {
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  v_p = mix(vec2(-34.0, -22.0), vec2(34.0, 98.0), corner);
  float c = cos(u_angle), s = sin(u_angle);
  vec2 p = u_end + vec2(v_p.x * c - v_p.y * s, v_p.x * s + v_p.y * c);
  gl_Position = vec4(p / u_canvas * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}`;

/* The crimp, eye, swivel and link, ray marched in a box of about 70 by 120 px. Local y points down. */
const METAL_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
uniform float u_lean;
uniform float u_twist;
uniform float u_card;
uniform float u_cardTop;
uniform float u_cardWidth;
uniform float u_width;
uniform float u_pixel;
in vec2 v_p;
out vec4 fragColor;
${GLSL_STUDIO}
vec2 spin(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(p.x * c - p.y * s, p.x * s + p.y * c); }
float box(vec3 p, vec3 b, float r) {
  vec3 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
}
float ring(vec3 p, float halfStraight, float radius, float tube) {
  p.y -= clamp(p.y, -halfStraight, halfStraight);
  return length(vec2(length(p.xy) - radius, p.z)) - tube;
}
float post(vec3 p, float halfHeight, float radius, float r) {
  vec2 q = vec2(length(p.xz), abs(p.y)) - vec2(radius, halfHeight) + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
float blend(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}
float map(vec3 p) {
  // The crimp follows the strap; everything under it hangs with the badge.
  vec3 c = vec3(spin(p.xy, -u_lean), p.z);
  c.xz = spin(c.xz, u_twist);
  float crimp = box(c - vec3(0.0, -4.0, 0.0), vec3(u_width * 0.5 + 2.2, 8.0, 3.5), 2.0);
  // Two pressed lines across it and a dimple at each side.
  float press = min(length(vec2(c.y + 0.4, c.z - 3.6)), length(vec2(c.y + 7.6, c.z - 3.6))) - 0.85;
  press = min(press, length(vec3(abs(c.x) - u_width * 0.5 + 4.0, c.y + 4.0, c.z - 4.1)) - 1.7);
  crimp = max(crimp, -press);
  vec3 h = p;
  h.xz = spin(h.xz, u_twist);
  float d = min(crimp, ring(h - vec3(0.0, 11.5, 0.0), 0.0, 6.2, 2.0));
  float swivel = blend(post(h - vec3(0.0, 22.5, 0.0), 5.0, 4.4, 1.4), post(h - vec3(0.0, 20.0, 0.0), 1.5, 6.0, 1.0), 1.5);
  d = min(d, swivel);
  // The link goes through the slot: one side passes in front of the card, the other behind it.
  vec3 k = p - vec3(0.0, 55.0, 0.0);
  k.xz = spin(k.xz, 0.9 + u_twist * 0.6);
  float link = ring(k, 14.0, 12.4, 2.5);
  vec3 g = k - vec3(12.4, -2.0, 0.0);
  g.y -= clamp(g.y, -9.0, 8.0);
  link = blend(link, length(g) - 3.25, 1.0);
  link = blend(link, length(k - vec3(15.6, -9.0, 0.0)) - 2.6, 2.5);
  return min(d, link);
}
bool behindCard(vec2 p) {
  float w = max(abs(cos(u_card)), 0.02);
  vec2 q = vec2(p.x / w, p.y - u_cardTop);
  if (abs(q.x) > u_cardWidth * 0.5 || q.y < 0.0) return false;
  // The punched slot is open.
  vec2 s = vec2(max(abs(q.x) - 13.0, 0.0), q.y - 18.0);
  return length(s) > 6.0;
}
void main() {
  vec3 o = vec3(v_p, 24.0);
  float t = 0.0;
  float near = 1e3;
  float nearT = 0.0;
  bool hit = false;
  for (int i = 0; i < 48; i++) {
    float d = map(o - vec3(0.0, 0.0, t));
    if (d < near) { near = d; nearT = t; }
    if (d < 0.02) { hit = true; break; }
    t += max(d * 0.9, 0.05);
    if (t > 48.0) break;
  }
  float soft = u_pixel * 0.75;
  float alpha = hit ? 1.0 : 1.0 - smoothstep(0.0, soft, near);
  vec3 at = o - vec3(0.0, 0.0, hit ? t : nearT);
  bool covered = behindCard(v_p);
  if (covered && at.z < 1.5) alpha = 0.0;

  vec3 col = vec3(0.0);
  if (alpha > 0.0) {
    vec2 e = vec2(1.0, -1.0) * 0.06;
    vec3 n = normalize(e.xyy * map(at + e.xyy) + e.yyx * map(at + e.yyx) + e.yxy * map(at + e.yxy) + e.xxx * map(at + e.xxx));
    float ao = clamp(0.35 + 0.65 * smoothstep(0.0, 1.0, map(at + n * 2.6) / 2.6), 0.0, 1.0);
    vec3 view = vec3(n.x, -n.y, n.z);
    vec3 r = reflect(vec3(0.0, 0.0, -1.0), view);
    vec3 polish = studio(r, 0.1) * 0.78 + studio(r, 0.45) * 0.42;
    col = polish * vec3(0.80, 0.82, 0.86) * mix(ao, 1.0, 0.2);
    col += fresnel(0.0, max(view.z, 0.0)) * 0.25 * ao;
    col = shoulder(col);
  }
  // Its shadow on the card, down and to the right of the key light.
  float shadow = 0.0;
  if (covered) {
    float thrown = min(map(vec3(v_p + vec2(-2.2, -3.4), 3.0)), map(vec3(v_p + vec2(-3.4, -5.4), 7.0)) + 0.6);
    shadow = 0.42 * (1.0 - smoothstep(-0.5, 5.0, thrown));
  }
  fragColor = vec4(col * alpha, alpha + shadow * (1.0 - alpha));
}`;

function link(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      if (process.env.NODE_ENV !== "production") console.error(`LanyardRig: shader failed to compile\n${gl.getShaderInfoLog(shader)}`);
      return null;
    }
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  const uniforms = new Map<string, WebGLUniformLocation | null>();
  return {
    program,
    u: (name: string) => {
      if (!uniforms.has(name)) uniforms.set(name, gl.getUniformLocation(program, name));
      return uniforms.get(name) ?? null;
    },
  };
}

/** Draws the brand once, as wide as it repeats, for the shader to weave along the strap. */
function printTexture(gl: WebGL2RenderingContext, text: string, width: number) {
  const scale = 4;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  const texture = gl.createTexture();
  if (!context || !texture) return null;
  const family = getComputedStyle(document.body).fontFamily || "sans-serif";
  const label = text.toUpperCase();
  const style = (target: CanvasRenderingContext2D) => {
    target.font = `700 ${11.5 * scale}px ${family}`;
    target.textBaseline = "middle";
    target.textAlign = "left";
  };
  style(context);
  const spacing = 3 * scale;
  const advance = [...label].map((letter) => context.measureText(letter).width + spacing);
  const length = Math.ceil(advance.reduce((sum, value) => sum + value, 0) + 46 * scale);
  canvas.width = Math.min(length, 2048);
  canvas.height = width * scale;
  style(context);
  context.fillStyle = "#000";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#fff";
  let x = 23 * scale;
  [...label].forEach((letter, i) => {
    context.fillText(letter, x, canvas.height / 2 + scale * 0.4);
    x += advance[i];
  });
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return { texture, length: canvas.width / scale };
}

export interface LanyardRig {
  /** Matches the backing store to the canvas's layout size. */
  resize: () => void;
  draw: (frame: RigFrame) => void;
  destroy: () => void;
}

/**
 * The woven strap and the metal under it, lit by the shared studio: a ribbon mesh with thread-level
 * normals, and ray-marched hardware whose link really passes through the card's slot. Returns null
 * without hardware WebGL2, so the caller can keep a flat drawing instead.
 */
export function createLanyardRig(canvas: HTMLCanvasElement, style: RigStyle): LanyardRig | null {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, depth: false, stencil: false, premultipliedAlpha: true });
  if (!gl) return null;
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer)) return null;
  const ribbon = link(gl, RIBBON_VERTEX, RIBBON_FRAGMENT);
  const metal = link(gl, METAL_VERTEX, METAL_FRAGMENT);
  const print = printTexture(gl, style.text, style.width);
  const buffer = gl.createBuffer();
  const strip = gl.createVertexArray();
  const blank = gl.createVertexArray();
  if (!ribbon || !metal || !print || !buffer || !strip || !blank) return null;

  const stride = 7;
  let data = new Float32Array(0);
  let width = 1;
  let height = 1;
  let dpr = 1;
  gl.bindVertexArray(strip);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  [2, 2, 3].forEach((size, i) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, size, gl.FLOAT, false, stride * 4, i * 8);
  });
  gl.bindVertexArray(null);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const resize = () => {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    width = Math.max(1, canvas.clientWidth);
    height = Math.max(1, canvas.clientHeight);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  };
  resize();

  return {
    resize,
    draw({ line, count, end, angle, lean, twist, card }) {
      if (gl.isContextLost()) return;
      if (data.length < count * 2 * stride) data = new Float32Array(count * 2 * stride);
      let along = 0;
      for (let i = 0; i < count; i++) {
        const before = Math.max(0, i - 1) * 2;
        const after = Math.min(count - 1, i + 1) * 2;
        const tx = line[after] - line[before];
        const ty = line[after + 1] - line[before + 1];
        const size = Math.hypot(tx, ty) || 1;
        if (i) along += Math.hypot(line[i * 2] - line[i * 2 - 2], line[i * 2 + 1] - line[i * 2 - 1]);
        for (let k = 0; k < 2; k++) {
          const o = (i * 2 + k) * stride;
          data[o] = line[i * 2];
          data[o + 1] = line[i * 2 + 1];
          // Perpendicular to the way down: to the right when the strap hangs straight.
          data[o + 2] = ty / size;
          data[o + 3] = -tx / size;
          data[o + 4] = k ? 1 : -1;
          data[o + 5] = along;
          data[o + 6] = i / (count - 1);
        }
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.useProgram(ribbon.program);
      gl.bindVertexArray(strip);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, print.texture);
      gl.uniform1i(ribbon.u("u_print"), 0);
      gl.uniform1f(ribbon.u("u_printLength"), print.length);
      gl.uniform2f(ribbon.u("u_canvas"), width, height);
      gl.uniform1f(ribbon.u("u_width"), style.width);
      gl.uniform1f(ribbon.u("u_length"), along);
      gl.uniform1f(ribbon.u("u_twist"), twist);
      gl.uniform3fv(ribbon.u("u_strap"), style.strap);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, count * 2);

      gl.useProgram(metal.program);
      gl.bindVertexArray(blank);
      gl.uniform2f(metal.u("u_canvas"), width, height);
      gl.uniform2f(metal.u("u_end"), end[0], end[1]);
      gl.uniform1f(metal.u("u_angle"), angle);
      gl.uniform1f(metal.u("u_lean"), lean - angle);
      gl.uniform1f(metal.u("u_twist"), twist);
      gl.uniform1f(metal.u("u_card"), card);
      gl.uniform1f(metal.u("u_cardTop"), style.cardTop);
      gl.uniform1f(metal.u("u_cardWidth"), style.cardWidth);
      gl.uniform1f(metal.u("u_width"), style.width);
      gl.uniform1f(metal.u("u_pixel"), 1 / dpr);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindVertexArray(null);
    },
    destroy() {
      gl.deleteProgram(ribbon.program);
      gl.deleteProgram(metal.program);
      gl.deleteTexture(print.texture);
      gl.deleteBuffer(buffer);
      gl.deleteVertexArray(strip);
      gl.deleteVertexArray(blank);
    },
  };
}
