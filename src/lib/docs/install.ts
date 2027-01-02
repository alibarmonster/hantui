import { registryUrl } from "../../config/site";
import type { ComponentEntry } from "../../content/components";
import {
  componentFiles,
  EXTRA_TOKENS,
  extractDependencies,
  extractExtraTokens,
  isValuedToken,
  readProjectFile,
  TEXT_TOKENS,
  tokenVar,
  type ExtraToken,
  type TextToken,
} from "./source";

/** Shared lib files that ship inside each registry item that imports them. */
const LIB_FILES: Record<string, string> = {
  "@/lib/motion": "src/lib/motion.ts",
  "@/lib/clipboard": "src/lib/clipboard.ts",
  "@/lib/pricing/types": "src/lib/pricing/types.ts",
  "@/lib/pricing/format": "src/lib/pricing/format.ts",
  "@/lib/pricing/use-billing": "src/lib/pricing/use-billing.ts",
  "@/lib/pricing/billing-toggle": "src/lib/pricing/billing-toggle.tsx",
  "@/lib/pixel-art/sprites": "src/lib/pixel-art/sprites.ts",
  "@/lib/line-art/ink": "src/lib/line-art/ink.ts",
  "@/lib/line-art/gait": "src/lib/line-art/gait.ts",
  "@/lib/line-art/physics": "src/lib/line-art/physics.ts",
  "@/lib/line-art/daynight": "src/lib/line-art/daynight.ts",
  "@/lib/line-art/figures": "src/lib/line-art/figures.ts",
  "@/lib/line-art/loop": "src/lib/line-art/loop.ts",
  "@/lib/street/scene": "src/lib/street/scene.tsx",
  "@/lib/color": "src/lib/color.ts",
  "@/lib/random": "src/lib/random.ts",
  "@/lib/gaze": "src/lib/gaze.ts",
  "@/lib/dot-sphere": "src/lib/dot-sphere.ts",
  "@/lib/specimen-palettes": "src/lib/specimen-palettes.ts",
  "@/lib/iso-line": "src/lib/iso-line.ts",
  "@/lib/torn-paper": "src/lib/torn-paper.ts",
  "@/lib/crayon": "src/lib/crayon.ts",
  "@/lib/light-scenes/common.glsl": "src/lib/light-scenes/common.glsl.ts",
  "@/lib/light-scenes/horizon.glsl": "src/lib/light-scenes/horizon.glsl.ts",
  "@/lib/light-scenes/silk.glsl": "src/lib/light-scenes/silk.glsl.ts",
  "@/lib/light-scenes/lava.glsl": "src/lib/light-scenes/lava.glsl.ts",
  "@/lib/light-scenes/haze.glsl": "src/lib/light-scenes/haze.glsl.ts",
  "@/lib/light-scenes/aurora.glsl": "src/lib/light-scenes/aurora.glsl.ts",
  "@/lib/light-scenes/arc.glsl": "src/lib/light-scenes/arc.glsl.ts",
  "@/lib/light-scenes/brush.glsl": "src/lib/light-scenes/brush.glsl.ts",
  "@/lib/light-scenes/dusk.glsl": "src/lib/light-scenes/dusk.glsl.ts",
  "@/lib/year-landscape/scene": "src/lib/year-landscape/scene.ts",
  "@/lib/text-ring/tunnel": "src/lib/text-ring/tunnel.ts",
  "@/lib/answer-beam/layout": "src/lib/answer-beam/layout.ts",
  "@/lib/coin-bank/art": "src/lib/coin-bank/art.ts",
  "@/lib/facade/scene": "src/lib/facade/scene.ts",
  "@/lib/glass-arc/arcs": "src/lib/glass-arc/arcs.ts",
  "@/lib/guideline-board/timeline": "src/lib/guideline-board/timeline.ts",
  "@/lib/dither-object/shader.glsl": "src/lib/dither-object/shader.glsl.ts",
  "@/lib/dither-object/fallback": "src/lib/dither-object/fallback.ts",
  "@/lib/dither-object/webgl": "src/lib/dither-object/webgl.ts",
  "@/lib/arrow-flock/flock": "src/lib/arrow-flock/flock.ts",
  "@/lib/video-time-block/geometry": "src/lib/video-time-block/geometry.ts",
  "@/lib/video-time-block/scenes": "src/lib/video-time-block/scenes.ts",
  "@/lib/paper-cast/shapes": "src/lib/paper-cast/shapes.ts",
  "@/lib/paper-cast/agent-run": "src/lib/paper-cast/agent-run.ts",
  "@/lib/paper-cast/stack-figure": "src/lib/paper-cast/stack-figure.ts",
  "@/lib/garden/types": "src/lib/garden/types.ts",
  "@/lib/garden/motion": "src/lib/garden/motion.ts",
  "@/lib/garden/wax": "src/lib/garden/wax.ts",
  "@/lib/garden/draw": "src/lib/garden/draw.ts",
  "@/lib/garden/flowers": "src/lib/garden/flowers.ts",
  "@/lib/garden/rain": "src/lib/garden/rain.ts",
  "@/lib/garden/scenes/welcome": "src/lib/garden/scenes/welcome.ts",
  "@/lib/garden/scenes/bouquet": "src/lib/garden/scenes/bouquet.ts",
  "@/lib/garden/scenes/rain": "src/lib/garden/scenes/rain.ts",
  "@/lib/garden/scenes/path": "src/lib/garden/scenes/path.ts",
  "@/lib/garden/scenes/seed": "src/lib/garden/scenes/seed.ts",
  "@/lib/garden/scenes/branch": "src/lib/garden/scenes/branch.ts",
  "@/lib/garden/scenes/bell": "src/lib/garden/scenes/bell.ts",
  "@/lib/garden/scenes/hare": "src/lib/garden/scenes/hare.ts",
  "@/lib/iso-parts/spool": "src/lib/iso-parts/spool.ts",
  "@/lib/iso-parts/connectors": "src/lib/iso-parts/connectors.ts",
  "@/lib/iso-parts/layers": "src/lib/iso-parts/layers.ts",
  "@/lib/hatch": "src/lib/hatch.ts",
  "@/lib/engravings/footbridge": "src/lib/engravings/footbridge.ts",
  "@/lib/engravings/lighthouse": "src/lib/engravings/lighthouse.ts",
  "@/lib/engravings/paper-mill": "src/lib/engravings/paper-mill.ts",
  "@/lib/engravings/terrain": "src/lib/engravings/terrain.ts",
  "@/lib/engravings/greenhouse": "src/lib/engravings/greenhouse.ts",
  "@/lib/engravings/crane-left": "src/lib/engravings/crane-left.ts",
  "@/lib/engravings/crane-right": "src/lib/engravings/crane-right.ts",
  "@/lib/paper-grain": "src/lib/paper-grain.ts",
  "@/lib/sidebar/data-blocks": "src/lib/sidebar/data-blocks.tsx",
  "@/lib/webgl/use-shader-canvas": "src/lib/webgl/use-shader-canvas.ts",
  "@/lib/webgl/noise.glsl": "src/lib/webgl/noise.glsl.ts",
  "@/lib/webgl/halftone.glsl": "src/lib/webgl/halftone.glsl.ts",
  "@/lib/webgl/dot-screen.glsl": "src/lib/webgl/dot-screen.glsl.ts",
  "@/lib/webgl/contour.glsl": "src/lib/webgl/contour.glsl.ts",
  "@/lib/webgl/studio.glsl": "src/lib/webgl/studio.glsl.ts",
  "@/lib/lanyard/rig": "src/lib/lanyard/rig.ts",
  "@/lib/webgl/glass-orb.glsl": "src/lib/webgl/glass-orb.glsl.ts",
  "@/lib/webgl/surface-light": "src/lib/webgl/surface-light.tsx",
  "@/lib/webgl/ping-pong": "src/lib/webgl/ping-pong.ts",
  "@/lib/webgl/use-points-canvas": "src/lib/webgl/use-points-canvas.ts",
  "@/lib/web3/format": "src/lib/web3/format.ts",
  "@/lib/web3/types": "src/lib/web3/types.ts",
  "@/lib/web3/icons": "src/lib/web3/icons.tsx",
  "@/lib/web3/rolling-value": "src/lib/web3/rolling-value.tsx",
  "@/lib/gallery/types": "src/lib/gallery/types.ts",
  "@/lib/gallery/math": "src/lib/gallery/math.ts",
  "@/lib/gallery/renderer": "src/lib/gallery/renderer.ts",
  "@/lib/gallery/use-gallery-renderer": "src/lib/gallery/use-gallery-renderer.ts",
  "@/lib/gallery/use-gallery-input": "src/lib/gallery/use-gallery-input.ts",
  "@/lib/gallery/use-gallery": "src/lib/gallery/use-gallery.ts",
  "@/lib/gallery/gallery-a11y": "src/lib/gallery/gallery-a11y.tsx",
  "@/lib/gallery/gallery-fallback": "src/lib/gallery/gallery-fallback.tsx",
  "@/lib/gallery/gallery-chrome": "src/lib/gallery/gallery-chrome.tsx",
  "@/lib/markets/types": "src/lib/markets/types.ts",
  "@/lib/markets/math": "src/lib/markets/math.ts",
  "@/lib/markets/format": "src/lib/markets/format.ts",
  "@/lib/markets/use-now": "src/lib/markets/use-now.ts",
  "@/lib/markets/avatar": "src/lib/markets/avatar.tsx",
  "@/lib/usage/types": "src/lib/usage/types.ts",
  "@/lib/usage/format": "src/lib/usage/format.ts",
  "@/lib/usage/colors": "src/lib/usage/colors.ts",
  "@/lib/usage/wallet-agent": "src/lib/usage/wallet-agent.ts",
  "@/lib/html-canvas/support": "src/lib/html-canvas/support.ts",
  "@/lib/html-canvas/setup": "src/lib/html-canvas/setup.ts",
  "@/lib/html-canvas/draw-2d": "src/lib/html-canvas/draw-2d.ts",
  "@/lib/html-canvas/texture-webgl": "src/lib/html-canvas/texture-webgl.ts",
  "@/lib/html-canvas/sync-geometry": "src/lib/html-canvas/sync-geometry.ts",
  "@/lib/html-canvas/gl": "src/lib/html-canvas/gl.ts",
  "@/lib/html-canvas/use-html-canvas": "src/lib/html-canvas/use-html-canvas.ts",
  "@/lib/nav/types": "src/lib/nav/types.ts",
  "@/lib/nav/use-scroll-state": "src/lib/nav/use-scroll-state.ts",
  "@/lib/nav/use-menu": "src/lib/nav/use-menu.ts",
  "@/lib/nav/mobile-menu": "src/lib/nav/mobile-menu.tsx",
  "@/lib/glyph/ramp": "src/lib/glyph/ramp.ts",
  "@/lib/glyph/bayer": "src/lib/glyph/bayer.ts",
  "@/lib/glyph/palettes": "src/lib/glyph/palettes.ts",
  "@/lib/glyph/sample-image": "src/lib/glyph/sample-image.ts",
  "@/lib/glyph/glyph-atlas": "src/lib/glyph/glyph-atlas.ts",
  "@/lib/glyph/canvas-loop": "src/lib/glyph/canvas-loop.ts",
  "@/lib/glyph/ascii-life": "src/lib/glyph/ascii-life.ts",
  "@/lib/pixel-art/icons": "src/lib/pixel-art/icons.ts",
  "@/lib/pixel-art/pixel-art": "src/lib/pixel-art/pixel-art.tsx",
  "@/lib/dot-grid": "src/lib/dot-grid/index.ts",
  "@/lib/dot-grid/model": "src/lib/dot-grid/model.ts",
  "@/lib/dot-grid/paint": "src/lib/dot-grid/paint.ts",
  "@/lib/dot-grid/sources": "src/lib/dot-grid/sources.ts",
  "@/lib/dot-grid/text": "src/lib/dot-grid/text.ts",
  "@/lib/dot-pictograms/art": "src/lib/dot-pictograms/art.ts",
  "@/lib/dot-pictograms/objects": "src/lib/dot-pictograms/objects.ts",
  "@/lib/dot-pictograms/hound": "src/lib/dot-pictograms/hound.ts",
  "@/lib/dot-pictograms/icons": "src/lib/dot-pictograms/icons.ts",
  "@/lib/dot-pictograms/render": "src/lib/dot-pictograms/render.ts",
  "@/lib/pixel-trail/trail": "src/lib/pixel-trail/trail.ts",
  "@/lib/swatch-drawer/controller": "src/lib/swatch-drawer/controller.ts",
  "@/lib/swatch-drawer/resident": "src/lib/swatch-drawer/resident.ts",
  "@/lib/iso-solid": "src/lib/iso-solid.ts",
  "@/lib/iso-pulse-blocks/scene": "src/lib/iso-pulse-blocks/scene.ts",
  "@/lib/render-modes": "src/lib/render-modes.ts",
  "@/lib/pixel-flow/palettes": "src/lib/pixel-flow/palettes.ts",
  "@/lib/pixel-flow/field": "src/lib/pixel-flow/field.ts",
  "@/lib/pixel-flow/shader.glsl": "src/lib/pixel-flow/shader.glsl.ts",
  "@/lib/cross-stitch/palettes": "src/lib/cross-stitch/palettes.ts",
  "@/lib/cross-stitch/field": "src/lib/cross-stitch/field.ts",
  "@/lib/cross-stitch/shader.glsl": "src/lib/cross-stitch/shader.glsl.ts",
  "@/lib/voxel-garden/scene": "src/lib/voxel-garden/scene.ts",
  "@/lib/keycaps/scene": "src/lib/keycaps/scene.ts",
  "@/lib/space-scenes/scenes": "src/lib/space-scenes/scenes.ts",
  "@/lib/terminal-window": "src/lib/terminal-window.tsx",
  "@/lib/critters": "src/lib/critters/index.ts",
  "@/lib/critters/stage": "src/lib/critters/stage.ts",
  "@/lib/critters/land": "src/lib/critters/land.ts",
  "@/lib/critters/water": "src/lib/critters/water.ts",
  "@/lib/critters/more": "src/lib/critters/more.ts",
  "@/lib/critters/player": "src/lib/critters/player.ts",
  "@/lib/prism-dots/engine": "src/lib/prism-dots/engine.ts",
  "@/lib/prism-dots/shapes": "src/lib/prism-dots/shapes.ts",
  "@/lib/melt": "src/lib/melt.ts",
  "@/lib/hotspot-specimen/geometry": "src/lib/hotspot-specimen/geometry.ts",
  "@/lib/hotspot-specimen/palette": "src/lib/hotspot-specimen/palette.ts",
  "@/lib/hotspot-specimen/renderer": "src/lib/hotspot-specimen/renderer.ts",
  "@/lib/flight": "src/lib/flight.ts",
  "@/lib/facets/mesh": "src/lib/facets/mesh.ts",
  "@/lib/facets/shapes": "src/lib/facets/shapes.ts",
  "@/lib/night-lamps/scene": "src/lib/night-lamps/scene.ts",
  "@/lib/night-lamps/objects": "src/lib/night-lamps/objects.ts",
  "@/lib/outlier-strands/data": "src/lib/outlier-strands/data.ts",
  "@/lib/outlier-strands/geometry": "src/lib/outlier-strands/geometry.ts",
  "@/lib/outlier-strands/draw": "src/lib/outlier-strands/draw.ts",
  "@/lib/outlier-strands/labels": "src/lib/outlier-strands/labels.ts",
  "@/lib/meadow": "src/lib/meadow/index.ts",
  "@/lib/ghost-flight/scene": "src/lib/ghost-flight/scene.ts",
  "@/lib/ghost-flight/bird": "src/lib/ghost-flight/bird.ts",
  "@/lib/mosaic-bloom/flower": "src/lib/mosaic-bloom/flower.ts",
  "@/lib/mosaic-bloom/engine": "src/lib/mosaic-bloom/engine.ts",
  "@/lib/scanline-harbor/scene": "src/lib/scanline-harbor/scene.ts",
  "@/lib/scanline-harbor/engine": "src/lib/scanline-harbor/engine.ts",
  "@/lib/pinched-rail/covers": "src/lib/pinched-rail/covers.ts",
  "@/lib/pinched-rail/lens": "src/lib/pinched-rail/lens.ts",
  "@/lib/pinched-rail/renderer": "src/lib/pinched-rail/renderer.ts",
  "@/lib/pinched-rail/shader.glsl": "src/lib/pinched-rail/shader.glsl.ts",
  "@/lib/fold-field/field": "src/lib/fold-field/field.ts",
  "@/lib/fold-field/shader.glsl": "src/lib/fold-field/shader.glsl.ts",
  "@/lib/storybook/drawings": "src/lib/storybook/drawings.tsx",
  "@/lib/call-creatures": "src/lib/call-creatures/index.ts",
  "@/lib/call-creatures/types": "src/lib/call-creatures/types.ts",
  "@/lib/call-creatures/anatomy": "src/lib/call-creatures/anatomy.ts",
  "@/lib/call-creatures/raster": "src/lib/call-creatures/raster.ts",
  "@/lib/call-creatures/paths": "src/lib/call-creatures/paths.ts",
  "@/lib/call-creatures/paint": "src/lib/call-creatures/paint.ts",
  "@/lib/bird-sky/sky": "src/lib/bird-sky/sky.ts",
};

const UTILS_PACKAGES = ["clsx", "tailwind-merge"];

export interface InstallInfo {
  /** npm packages the component imports directly or through shipped lib files. */
  packages: string[];
  /** Packages for a manual install, including what `cn()` needs. */
  manualPackages: string[];
  registryDependencies: string[];
  /** Lib files shipped alongside the component, e.g. src/lib/motion.ts. */
  libFiles: string[];
  tokens: ExtraToken[];
}

export async function getInstallInfo(slug: string): Promise<InstallInfo> {
  const packages = new Set<string>();
  const registryDependencies = new Set<string>();
  const libFiles = new Set<string>();
  const tokens = new Set<ExtraToken>();
  let usesUtils = false;

  async function visit(source: string, origin: string) {
    const deps = extractDependencies(source);
    deps.packages.forEach((p) => packages.add(p));
    extractExtraTokens(source).forEach((t) => tokens.add(t));

    for (const spec of deps.local) {
      if (spec === "@/lib/utils") {
        usesUtils = true;
        registryDependencies.add("utils");
        continue;
      }
      const libFile = LIB_FILES[spec];
      if (libFile) {
        if (!libFiles.has(libFile)) {
          libFiles.add(libFile);
          await visit(await readProjectFile(libFile), libFile);
        }
        continue;
      }
      const sibling = spec.match(/^@\/components\/ui\/([\w-]+)\/\1$/);
      if (sibling) {
        registryDependencies.add(registryUrl(sibling[1]));
        continue;
      }
      throw new Error(`Unsupported import "${spec}" in ${origin}. Registry components may only import npm packages, @/lib/utils, the shared lib files (${Object.keys(LIB_FILES).join(", ")}) or other @/components/ui components. Demo-only modules such as @/lib/web3/mock must stay in demos.`);
    }
  }

  const file = componentFiles(slug).component;
  await visit(await readProjectFile(file), file);

  const sortedPackages = [...packages].sort();
  return {
    packages: sortedPackages,
    manualPackages: [...new Set([...sortedPackages, ...(usesUtils ? UTILS_PACKAGES : [])])].sort(),
    registryDependencies: [...registryDependencies].sort(),
    libFiles: [...libFiles].sort(),
    tokens: [...tokens].sort(),
  };
}

export function tokenCssVars(tokens: ExtraToken[]) {
  if (tokens.length === 0) return undefined;
  // Text tokens only map a utility (with its fallback); they never add values to the project's theme.
  const valued = tokens.filter(isValuedToken);
  return {
    theme: Object.fromEntries(tokens.map((t) => [`color-${t}`, tokenVar(t)])),
    ...(valued.length
      ? {
          light: Object.fromEntries(valued.map((t) => [t, EXTRA_TOKENS[t].light])),
          dark: Object.fromEntries(valued.map((t) => [t, EXTRA_TOKENS[t].dark])),
        }
      : {}),
  };
}

/** The same tokens as CSS to paste into globals.css, for the manual install steps. */
export function tokenCssSnippet(tokens: ExtraToken[]) {
  if (tokens.length === 0) return null;
  const valued = tokens.filter(isValuedToken);
  const values = valued.length
    ? [
        ":root {",
        ...valued.map((t) => `  --${t}: ${EXTRA_TOKENS[t].light};`),
        "}",
        "",
        ".dark {",
        ...valued.map((t) => `  --${t}: ${EXTRA_TOKENS[t].dark};`),
        "}",
        "",
      ]
    : [];
  return [...values, "@theme inline {", ...tokens.map((t) => `  --color-${t}: ${tokenVar(t)};`), "}"].join("\n");
}

const listVars = (names: readonly string[]) =>
  new Intl.ListFormat("en", { type: "conjunction" }).format(names.map((n) => `--${n}`));

/** The sentence above that snippet, naming the tokens and what the text tokens fall back to. */
export function tokenStepIntro(tokens: ExtraToken[]) {
  const fallbacks = tokens.filter((t): t is TextToken => !isValuedToken(t));
  const many = (list: readonly unknown[], one: string, more: string) => (list.length > 1 ? more : one);
  const fallbackNote = fallbacks.length
    ? ` (${listVars(fallbacks)} ${many(fallbacks, "falls", "fall")} back to your ${listVars(fallbacks.map((t) => TEXT_TOKENS[t]))} unless you set ${many(fallbacks, "it", "them")})`
    : "";
  return `This component uses ${listVars(tokens)}, which shadcn does not define by default. Add ${many(tokens, "it", "them")} to your global CSS${fallbackNote}:`;
}

export async function buildRegistryItem(entry: ComponentEntry) {
  const info = await getInstallInfo(entry.slug);
  const cssVars = tokenCssVars(info.tokens);
  return {
    name: entry.slug,
    type: "registry:ui",
    title: entry.name,
    description: entry.description,
    categories: [entry.category],
    dependencies: info.packages,
    registryDependencies: info.registryDependencies,
    files: [
      { path: componentFiles(entry.slug).component, type: "registry:ui" },
      ...info.libFiles.map((path) => ({ path, type: "registry:lib" })),
    ],
    ...(cssVars ? { cssVars } : {}),
  };
}
