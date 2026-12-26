import type { ComponentDocs } from "@/lib/docs/types";

export const docs: ComponentDocs = {
  usage: `import { DitheredObject, DitheredCollage } from "@/components/ui/dithered-object/dithered-object";

<DitheredObject
  object="bearing"
  inks={["#1d2220", "#6491a6", "#de7b4f"]}
  background="#f0ece0"
  className="max-w-sm rounded-2xl"
/>`,
  a11y: [
    "When interactive is true, DitheredObject exposes role=\"slider\" with aria-valuemin, aria-valuemax, aria-valuenow and aria-valuetext so keyboard users can turn the object in 15-degree steps with Arrow keys (45 degrees with PageUp/PageDown, reset with Home).",
    "When interactive is false, DitheredObject renders with role=\"img\" and its descriptive label, keeping the internal canvas strictly aria-hidden.",
    "Touch drags use touch-action: pan-y and only capture horizontal drags, so vertical page scrolling is never blocked on mobile.",
    "Under prefers-reduced-motion, auto-rotation, internal part motion, collage parallax and the 2-second log timer pause on a still three-quarter view while dragging and arrow keys keep working.",
    "In DitheredCollage, the headline, description and monospace log are real DOM text, and the log intentionally omits aria-live so periodic entries never interrupt screen readers.",
  ],
  notes: [
    "Single-pass WebGL2 fragment shader in src/lib/dither-object/shader.glsl.ts ray-marches five built-in 3D machine parts (bearing with kinematically accurate rolling balls, 12:8 spur gear pair, handwheel valve, helical coil, threaded bulb) plus a custom SDF hook at dot-grid resolution (at most 48 steps) and dithers via GLSL_BAYER from src/lib/webgl/noise.glsl.ts.",
    "Dots are drawn as separate crisp squares with uniform gaps on a screen-locked grid that stays fixed while the 3D object turns underneath. Pass one ink for mono or up to three inks for part-separated print layers.",
    "Like LightSceneGradient, the WebGL2 context is mounted only while the element is within 160 px of the viewport and is explicitly released via WEBGL_lose_context on unmount, so pages with many objects never exhaust GPU contexts.",
    "Without WebGL2, on software renderers, or when a JavaScript customSdf function is passed without customGlsl, the TypeScript twin ray-marcher in src/lib/dither-object/fallback.ts renders crisp still frames on a 2D canvas well under 100 ms per frame.",
    "Drag momentum decays smoothly after release and returns to the 20-second turntable rotation after 3 seconds of inactivity. Loops pause offscreen and in hidden tabs and sleep when stationary.",
  ],
};
