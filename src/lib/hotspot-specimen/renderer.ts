import {
  loadingSweepTarget,
  resolveLensSizePx,
  sampleWingLuminance,
  selectVisibleHotspots,
  WING_MAX_RAD,
  WING_PERIOD_SEC,
  type StageGeometry,
} from "@/lib/hotspot-specimen/geometry";
import type { LensPalette } from "@/lib/hotspot-specimen/palette";
import { printMode, type Gray, type PrintMode } from "@/lib/render-modes";

/** Minimal hotspot data required by the canvas renderer. */
export interface SpecimenLensDescriptor {
  /** Stable unique identifier for this hotspot. */
  id: string;
  /** Horizontal center on the specimen from 0 (left) to 1 (right). */
  x: number;
  /** Vertical center on the specimen from 0 (top) to 1 (bottom). */
  y: number;
  /** Lens square size: fraction of specimen height when <= 1, or CSS pixels when > 1. */
  size?: number;
  /** Print style rendered inside this lens. */
  mode: PrintMode;
  /** Accent color string for the lens palette. */
  color: string;
}

/** Per-lens animated state tracked inside the renderer with zero React re-renders. */
export interface SpecimenLensAnim {
  /** Hotspot identifier. */
  id: string;
  /** Animated normalized horizontal center. */
  cx: number;
  /** Animated normalized vertical center. */
  cy: number;
  /** Smoothed hover/focus magnification factor from 0 to 1. */
  hover: number;
  /** Corner-wipe entrance progress from 0 to 1. */
  reveal: number;
}

/** Frame inputs passed from the component's `runCanvasLoop` callback. */
export interface SpecimenRenderFrame {
  /** Seconds elapsed since previous frame. */
  dt: number;
  /** Total running loop seconds. */
  time: number;
  /** True under reduced motion (draws a calm still frame). */
  still: boolean;
  /** Capped device pixel ratio. */
  dpr: number;
  /** Current stage geometry and specimen bounds. */
  geom: StageGeometry;
  /** Sampled grayscale specimen source, or null while loading. */
  source: Gray | null;
  /** Active hotspot list. */
  hotspots: readonly SpecimenLensDescriptor[];
  /** True while sweeping lenses during inspection loading. */
  loading: boolean;
  /** Currently hovered hotspot id, if any. */
  hoveredId: string | null;
  /** Currently keyboard-focused hotspot id, if any. */
  focusedId: string | null;
  /** Currently expanded hotspot id, if any. */
  activeId: string | null;
  /** Whether the free fourth circular pointer lens is enabled. */
  pointerLensEnabled: boolean;
  /** Whether a fine pointer is currently over the hero. */
  pointerActive: boolean;
  /** Pointer X coordinate in canvas CSS pixels. */
  pointerTargetX: number;
  /** Pointer Y coordinate in canvas CSS pixels. */
  pointerTargetY: number;
  /** Resolved CSS ground color. */
  groundCss: string;
  /** Resolved CSS specimen ink color. */
  inkCss: string;
  /** Precomputed lens palettes keyed by hotspot id. */
  lensPalettes: ReadonlyMap<string, LensPalette>;
  /** Precomputed palette for the circular pointer lens. */
  pointerPalette: LensPalette;
}

const MIN_FRAME_SEC = 1 / 31;
/** Dots are drawn once at this scale and shrunk, so they stay round on dense screens. */
const DOT_TILE_SCALE = 4;
const LENS_STAGGER_SEC = 0.5;
const LENS_WIPE_SEC = 0.42;
const HOVER_GROWTH = 0.12;
const HOVER_ZOOM = 1.6;
const POINTER_RADIUS_PX = 54;
const POINTER_ZOOM = 1.45;
const TAU = Math.PI * 2;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const easeOutCubic = (t: number): number => 1 - (1 - clamp01(t)) ** 3;

interface OverlayDrawJob {
  gx0: number;
  gy0: number;
  gx1: number;
  gy1: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  pal: LensPalette;
  subCols: number;
  subRows: number;
  printed: Uint8Array;
  wipe: number;
}

interface DrawnLensBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  border: string;
  hovered: boolean;
}

/**
 * Stateful 2D canvas renderer for `HotspotSpecimenHero`.
 * Owns reusable typed arrays, differential row-dirty tracking, per-lens `printMode` sampling
 * (including finer 2x2 sub-grid dots for `noise` lenses), and the free circular pointer lens.
 */
export class SpecimenRenderer {
  private lensStates = new Map<string, SpecimenLensAnim>();
  private introClock = 0;
  private loadClock = 0;
  private pointerX = 0;
  private pointerY = 0;
  private pointerAlpha = 0;
  private pointerInitialized = false;

  private gridGray: Gray = { width: 0, height: 0, data: new Float32Array(0) };
  private prevCells = new Uint32Array(0);
  private currCells = new Uint32Array(0);
  private dirtyRows = new Uint8Array(0);
  private prevExtraDirtyRows = new Uint8Array(0);
  private nextExtraDirtyRows = new Uint8Array(0);
  private forceFull = true;
  private owed = 0;

  /** One pixel per cell: where a base dot sits. Scaled up and cut with `dotTile`, so all dots cost a few blits. */
  private mask: HTMLCanvasElement | null = null;
  private layer: HTMLCanvasElement | null = null;
  private dotTile: HTMLCanvasElement | null = null;
  private dotTileKey = "";

  private lensBufCap = 0;
  private lensBuf = new Float32Array(0);
  private fineBufCap = 0;
  private fineBuf = new Float32Array(0);
  private frameColors: string[] = [];

  /** Forces the next render call to repaint every row cleanly. */
  invalidate(): void {
    this.forceFull = true;
  }

  /** Snaps pointer coordinates when entering from outside so the ring never glides in from (0, 0). */
  snapPointer(x: number, y: number): void {
    if (!this.pointerInitialized || this.pointerAlpha <= 0.01) {
      this.pointerX = x;
      this.pointerY = y;
      this.pointerInitialized = true;
    }
  }

  /**
   * Synchronizes animated lens states with a new hotspot array.
   * When hotspots are replaced after a loading sweep, matches previous states by index so lenses
   * jump smoothly from their patrol coordinates to the new target positions.
   */
  syncHotspots(hotspots: readonly SpecimenLensDescriptor[]): void {
    const prevList = Array.from(this.lensStates.values());
    const next = new Map<string, SpecimenLensAnim>();
    hotspots.forEach((item, index) => {
      const byId = this.lensStates.get(item.id);
      const fallback = byId ?? prevList[index];
      next.set(item.id, {
        id: item.id,
        cx: fallback ? fallback.cx : item.x,
        cy: fallback ? fallback.cy : item.y,
        hover: byId ? byId.hover : 0,
        reveal: byId ? byId.reveal : fallback && this.introClock > 0.5 ? 1 : 0,
      });
    });
    this.lensStates = next;
    this.forceFull = true;
  }

  private ensureBuffers(cols: number, rows: number): void {
    const total = cols * rows;
    if (this.gridGray.width !== cols || this.gridGray.height !== rows) {
      this.gridGray = { width: cols, height: rows, data: new Float32Array(total) };
      this.prevCells = new Uint32Array(total);
      this.currCells = new Uint32Array(total);
      this.dirtyRows = new Uint8Array(rows);
      this.prevExtraDirtyRows = new Uint8Array(rows);
      this.nextExtraDirtyRows = new Uint8Array(rows);
      this.forceFull = true;
    }
  }

  private getScratchGray(w: number, h: number, fine: boolean): Gray {
    const need = w * h;
    if (fine) {
      if (need > this.fineBufCap) {
        this.fineBufCap = need;
        this.fineBuf = new Float32Array(need);
      }
      return { width: w, height: h, data: this.fineBuf.subarray(0, need) };
    }
    if (need > this.lensBufCap) {
      this.lensBufCap = need;
      this.lensBuf = new Float32Array(need);
    }
    return { width: w, height: h, data: this.lensBuf.subarray(0, need) };
  }

  /** Stamps every base dot of the frame in one go. Returns false when offscreen canvases aren't available. */
  private paintBaseDots(ctx: CanvasRenderingContext2D, geom: StageGeometry, dpr: number, ink: string): boolean {
    const { cols, rows, cell: pitch } = geom;
    const mask = (this.mask ??= document.createElement("canvas"));
    const layer = (this.layer ??= document.createElement("canvas"));
    const tile = (this.dotTile ??= document.createElement("canvas"));
    const maskCtx = mask.getContext("2d");
    const layerCtx = layer.getContext("2d");
    const tileCtx = tile.getContext("2d");
    if (!maskCtx || !layerCtx || !tileCtx) return false;

    if (mask.width !== cols || mask.height !== rows) {
      mask.width = cols;
      mask.height = rows;
    }
    const image = maskCtx.createImageData(cols, rows);
    const alpha = new Uint32Array(image.data.buffer);
    const cells = this.currCells;
    for (let i = 0; i < alpha.length; i++) {
      if (((cells[i] >> 8) & 0xff) === 1 && ((cells[i] >> 16) & 0x0f) === 1) alpha[i] = 0xff000000;
    }
    maskCtx.putImageData(image, 0, 0);

    const key = `${pitch}:${ink}`;
    if (this.dotTileKey !== key) {
      this.dotTileKey = key;
      const size = pitch * DOT_TILE_SCALE;
      tile.width = size;
      tile.height = size;
      tileCtx.fillStyle = ink;
      tileCtx.beginPath();
      tileCtx.arc(size / 2, size / 2, size * 0.43, 0, TAU);
      tileCtx.fill();
    }
    const dots = layerCtx.createPattern(tile, "repeat");
    if (!dots) return false;
    dots.setTransform(new DOMMatrix().scale(1 / DOT_TILE_SCALE));

    if (layer.width !== ctx.canvas.width || layer.height !== ctx.canvas.height) {
      layer.width = ctx.canvas.width;
      layer.height = ctx.canvas.height;
    }
    layerCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    layerCtx.globalCompositeOperation = "copy";
    layerCtx.imageSmoothingEnabled = false;
    layerCtx.drawImage(mask, 0, 0, cols * pitch, rows * pitch);
    layerCtx.globalCompositeOperation = "source-in";
    layerCtx.fillStyle = dots;
    layerCtx.fillRect(0, 0, cols * pitch, rows * pitch);
    ctx.drawImage(layer, 0, 0, layer.width / dpr, layer.height / dpr);
    return true;
  }

  private markExtraRows(y0: number, y1: number, rows: number): void {
    const lo = Math.max(0, y0);
    const hi = Math.min(rows - 1, y1);
    for (let gy = lo; gy <= hi; gy++) {
      this.nextExtraDirtyRows[gy] = 1;
    }
  }

  /** Renders one frame, and nothing at all while no cell or overlay stroke changed. */
  render(ctx: CanvasRenderingContext2D, input: SpecimenRenderFrame): void {
    // The wings open over seconds, so 30 redraws a second look the same as 60 at half the work.
    this.owed += input.dt;
    if (!input.still && input.dt > 0 && !this.forceFull && this.owed < MIN_FRAME_SEC) return;
    const dt = this.owed;
    this.owed = 0;
    const {
      time,
      still,
      dpr,
      geom,
      source,
      hotspots,
      loading,
      hoveredId,
      focusedId,
      activeId,
      pointerLensEnabled,
      pointerActive,
      pointerTargetX,
      pointerTargetY,
      groundCss,
      inkCss,
      lensPalettes,
      pointerPalette,
    } = input;

    const { cols, rows, cell: pitch, specLeft, specTop, specWidth, specHeight, uMin, uMax } = geom;
    this.ensureBuffers(cols, rows);

    if (still) {
      this.introClock = 10;
    } else {
      this.introClock += dt;
    }
    if (loading && !still) {
      this.loadClock += dt;
    }

    const wingAngle = still ? 0 : Math.sin((time / WING_PERIOD_SEC) * TAU) * WING_MAX_RAD;
    const activeHotspots = selectVisibleHotspots(hotspots, geom);

    const dampHover = still ? 1 : 1 - Math.exp(-12 * dt);
    const dampPos = still ? 1 : 1 - Math.exp(-(loading ? 5.2 : 9.5) * dt);

    activeHotspots.forEach((item, index) => {
      let st = this.lensStates.get(item.id);
      if (!st) {
        st = { id: item.id, cx: item.x, cy: item.y, hover: 0, reveal: still ? 1 : 0 };
        this.lensStates.set(item.id, st);
      }

      st.reveal = still
        ? 1
        : easeOutCubic((this.introClock - index * LENS_STAGGER_SEC) / LENS_WIPE_SEC);

      const isEmphasized = hoveredId === item.id || focusedId === item.id || activeId === item.id;
      const targetHover = isEmphasized && !loading ? 1 : 0;
      st.hover += (targetHover - st.hover) * dampHover;
      if (Math.abs(targetHover - st.hover) < 0.002) st.hover = targetHover;

      const targetPos = loading
        ? loadingSweepTarget(index, this.loadClock, geom.compact)
        : {
            x: clamp(item.x, uMin + 0.07, uMax - 0.07),
            y: clamp(item.y, 0.14, 0.86),
          };
      st.cx += (targetPos.x - st.cx) * dampPos;
      st.cy += (targetPos.y - st.cy) * dampPos;
    });

    // Free circular pointer lens stays over the specimen region and fades out over the footer copy/input.
    const inSpecimenRegion =
      pointerActive &&
      pointerTargetY >= Math.max(0, specTop - 20) &&
      pointerTargetY <= specTop + specHeight + 24;
    const ptrDamp = still ? 1 : 1 - Math.exp(-16 * dt);
    const ptrAlphaTarget = pointerLensEnabled && inSpecimenRegion && !hoveredId ? 1 : 0;
    this.pointerAlpha += (ptrAlphaTarget - this.pointerAlpha) * ptrDamp;
    if (this.pointerAlpha < 0.005) this.pointerAlpha = 0;
    this.pointerX += (pointerTargetX - this.pointerX) * ptrDamp;
    this.pointerY += (pointerTargetY - this.pointerY) * ptrDamp;

    if (!source) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = groundCss;
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      return;
    }

    // 1. Sample fixed-grid luminance through +/-6 deg wing perspective and print base two-tone Bayer dots.
    const uSpan = Math.max(0.01, uMax - uMin);
    const gridData = this.gridGray.data;
    const specBottom = specTop + specHeight;
    const specRight = specLeft + specWidth;

    for (let gy = 0; gy < rows; gy++) {
      const py = (gy + 0.5) * pitch;
      const rowOff = gy * cols;
      if (py < specTop || py > specBottom) {
        gridData.fill(0, rowOff, rowOff + cols);
        continue;
      }
      const v = (py - specTop) / specHeight;
      for (let gx = 0; gx < cols; gx++) {
        const px = (gx + 0.5) * pitch;
        if (px < specLeft || px > specRight) {
          gridData[rowOff + gx] = 0;
          continue;
        }
        const u = uMin + ((px - specLeft) / specWidth) * uSpan;
        gridData[rowOff + gx] = sampleWingLuminance(source, u, v, wingAngle);
      }
    }

    const baseBayer = printMode(this.gridGray, "bayer", { levels: 2, bayerSize: 4 });

    const frameColors = this.frameColors;
    frameColors.length = 0;
    frameColors.push(groundCss, inkCss);

    const curr = this.currCells;
    const total = cols * rows;
    for (let i = 0; i < total; i++) {
      curr[i] = baseBayer[i] ? (1 << 16) | (1 << 8) : 0;
    }

    this.nextExtraDirtyRows.fill(0);
    const fineOverlays: OverlayDrawJob[] = [];
    const drawnLensBoxes: DrawnLensBox[] = [];

    // 2. Apply each spotlight lens (coarse/grid-aligned modes into currCells; finer-dot noise lenses as 2x2 sub-grid overlays).
    activeHotspots.forEach((item, index) => {
      const st = this.lensStates.get(item.id);
      if (!st || st.reveal <= 0.01) return;
      const pal = lensPalettes.get(item.id);
      if (!pal) return;

      const baseSize = resolveLensSizePx(item.size, geom);
      const scaledSize = baseSize * (1 + HOVER_GROWTH * st.hover);
      const centerPx = specLeft + ((st.cx - uMin) / uSpan) * specWidth;
      const centerPy = specTop + st.cy * specHeight;

      const half = scaledSize * 0.5;
      const gx0 = Math.max(0, Math.floor((centerPx - half) / pitch));
      const gy0 = Math.max(0, Math.floor((centerPy - half) / pitch));
      const gx1 = Math.min(cols, Math.ceil((centerPx + half) / pitch));
      const gy1 = Math.min(rows, Math.ceil((centerPy + half) / pitch));
      const lw = gx1 - gx0;
      const lh = gy1 - gy0;
      if (lw <= 0 || lh <= 0) return;

      const zoom = 1 + (HOVER_ZOOM - 1) * st.hover;
      const bgId = frameColors.length;
      frameColors.push(pal.bg);

      if (pal.fineDots) {
        // Finer dots: 2x2 sub-cells per grid cell for crisp tactile grain inside `noise` lenses.
        const subCols = lw * 2;
        const subRows = lh * 2;
        const subPitch = pitch * 0.5;
        const fineGray = this.getScratchGray(subCols, subRows, true);
        const ld = fineGray.data;
        const xStart = gx0 * pitch;
        const yStart = gy0 * pitch;

        for (let sy = 0; sy < subRows; sy++) {
          const py = yStart + (sy + 0.5) * subPitch;
          const zoomedPy = centerPy + (py - centerPy) / zoom;
          const v = (zoomedPy - specTop) / specHeight;
          const lRow = sy * subCols;
          for (let sx = 0; sx < subCols; sx++) {
            const px = xStart + (sx + 0.5) * subPitch;
            const zoomedPx = centerPx + (px - centerPx) / zoom;
            const u = uMin + ((zoomedPx - specLeft) / specWidth) * uSpan;
            ld[lRow + sx] = sampleWingLuminance(source, u, v, wingAngle);
          }
        }

        const printed = printMode(fineGray, item.mode, {
          levels: pal.levels,
          invert: pal.invert,
          contrast: pal.contrast,
          bayerSize: 4,
          seed: `${item.id}:${index}`,
        });

        // Mark base cells with bgId and mark rows dirty so the fine-dot overlay repaints cleanly every time it moves.
        const wipe = st.reveal;
        const maxDiag = lw + lh;
        for (let ly = 0; ly < lh; ly++) {
          const gRow = (gy0 + ly) * cols;
          for (let lx = 0; lx < lw; lx++) {
            if (wipe < 0.999 && (lx + ly) / Math.max(1, maxDiag) > wipe) continue;
            curr[gRow + gx0 + lx] = bgId;
          }
        }
        this.markExtraRows(gy0, gy1 - 1, rows);
        fineOverlays.push({
          gx0,
          gy0,
          gx1,
          gy1,
          x0: xStart,
          y0: yStart,
          x1: gx1 * pitch,
          y1: gy1 * pitch,
          pal,
          subCols,
          subRows,
          printed,
          wipe,
        });
      } else {
        const inkStart = frameColors.length;
        for (let k = 0; k < pal.inks.length; k++) {
          frameColors.push(pal.inks[k]);
        }

        const lensGray = this.getScratchGray(lw, lh, false);
        const ld = lensGray.data;
        for (let ly = 0; ly < lh; ly++) {
          const py = (gy0 + ly + 0.5) * pitch;
          const zoomedPy = centerPy + (py - centerPy) / zoom;
          const v = (zoomedPy - specTop) / specHeight;
          const lRow = ly * lw;
          for (let lx = 0; lx < lw; lx++) {
            const px = (gx0 + lx + 0.5) * pitch;
            const zoomedPx = centerPx + (px - centerPx) / zoom;
            const u = uMin + ((zoomedPx - specLeft) / specWidth) * uSpan;
            ld[lRow + lx] = sampleWingLuminance(source, u, v, wingAngle);
          }
        }

        const printed = printMode(lensGray, item.mode, {
          levels: pal.levels,
          invert: pal.invert,
          contrast: pal.contrast,
          bias: item.mode === "lines" ? -0.14 : 0,
          bayerSize: 4,
          blockSize: 3,
          lineSpacing: 4,
          lineAngle: 28,
          edgeGain: 1.85,
          seed: `${item.id}:${index}`,
        });

        const markCode = pal.mark === "block" ? 3 : pal.mark === "square" ? 2 : 1;
        const wipe = st.reveal;
        const maxDiag = lw + lh;

        for (let ly = 0; ly < lh; ly++) {
          const gRow = (gy0 + ly) * cols;
          const lRow = ly * lw;
          for (let lx = 0; lx < lw; lx++) {
            if (wipe < 0.999 && (lx + ly) / Math.max(1, maxDiag) > wipe) continue;
            const fgId = inkStart + printed[lRow + lx];
            curr[gRow + gx0 + lx] = (markCode << 16) | (fgId << 8) | bgId;
          }
        }
      }

      const hovered = st.hover > 0.05;
      if (hovered) {
        this.markExtraRows(gy0 - 1, gy1, rows);
      }
      drawnLensBoxes.push({
        x0: gx0 * pitch,
        y0: gy0 * pitch,
        x1: gx1 * pitch,
        y1: gy1 * pitch,
        border: pal.border,
        hovered,
      });
    });

    // 3. Apply the free fourth circular pointer lens (magnified edges + hairline ring & ticks).
    let ringRadius = 0;
    if (this.pointerAlpha > 0.01) {
      ringRadius = POINTER_RADIUS_PX * easeOutCubic(this.pointerAlpha);
      const pBgId = frameColors.length;
      frameColors.push(pointerPalette.bg);
      const pInkStart = frameColors.length;
      for (let k = 0; k < pointerPalette.inks.length; k++) {
        frameColors.push(pointerPalette.inks[k]);
      }

      const gx0 = Math.max(0, Math.floor((this.pointerX - ringRadius) / pitch));
      const gy0 = Math.max(0, Math.floor((this.pointerY - ringRadius) / pitch));
      const gx1 = Math.min(cols, Math.ceil((this.pointerX + ringRadius) / pitch));
      const gy1 = Math.min(rows, Math.ceil((this.pointerY + ringRadius) / pitch));
      const lw = gx1 - gx0;
      const lh = gy1 - gy0;
      const r2 = ringRadius * ringRadius;

      if (lw > 0 && lh > 0) {
        const pGray = this.getScratchGray(lw, lh, false);
        const ld = pGray.data;
        for (let ly = 0; ly < lh; ly++) {
          const py = (gy0 + ly + 0.5) * pitch;
          const zoomedPy = this.pointerY + (py - this.pointerY) / POINTER_ZOOM;
          const v = (zoomedPy - specTop) / specHeight;
          const lRow = ly * lw;
          for (let lx = 0; lx < lw; lx++) {
            const px = (gx0 + lx + 0.5) * pitch;
            const zoomedPx = this.pointerX + (px - this.pointerX) / POINTER_ZOOM;
            const u = uMin + ((zoomedPx - specLeft) / specWidth) * uSpan;
            ld[lRow + lx] = sampleWingLuminance(source, u, v, wingAngle);
          }
        }

        const printed = printMode(pGray, "edges", {
          levels: pointerPalette.levels,
          contrast: 1.25,
          edgeGain: 1.9,
          seed: "pointer-lens",
        });

        for (let ly = 0; ly < lh; ly++) {
          const gy = gy0 + ly;
          const dy = (gy + 0.5) * pitch - this.pointerY;
          const gRow = gy * cols;
          const lRow = ly * lw;
          for (let lx = 0; lx < lw; lx++) {
            const gx = gx0 + lx;
            const dx = (gx + 0.5) * pitch - this.pointerX;
            if (dx * dx + dy * dy > r2) continue;
            curr[gRow + gx] = (2 << 16) | ((pInkStart + printed[lRow + lx]) << 8) | pBgId;
          }
        }

        this.markExtraRows(
          Math.floor((this.pointerY - ringRadius - 10) / pitch),
          Math.ceil((this.pointerY + ringRadius + 10) / pitch),
          rows,
        );
      }
    }

    // 4. Skip the frame when no cell and no overlay stroke changed.
    const prev = this.prevCells;
    const dirty = this.dirtyRows;
    let anyDirty = this.forceFull;

    if (this.forceFull) {
      dirty.fill(1);
    } else {
      dirty.fill(0);
      for (let gy = 0; gy < rows; gy++) {
        if (this.prevExtraDirtyRows[gy] || this.nextExtraDirtyRows[gy]) {
          dirty[gy] = 1;
          anyDirty = true;
          continue;
        }
        const start = gy * cols;
        const end = start + cols;
        for (let i = start; i < end; i++) {
          if (curr[i] !== prev[i]) {
            dirty[gy] = 1;
            anyDirty = true;
            break;
          }
        }
      }
    }

    // Swap extra dirty row masks for the next frame.
    this.prevExtraDirtyRows.set(this.nextExtraDirtyRows);

    if (!anyDirty) return;

    // 5. Repaint: ground, lens grounds, all base dots at once, then the marks inside the lenses.
    dirty.fill(1);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const dotR = pitch * 0.43;
    const sqSize = Math.max(1.5, pitch - 0.85);
    const sqOff = (pitch - sqSize) * 0.5;

    ctx.fillStyle = groundCss;
    ctx.fillRect(0, 0, geom.width, geom.height);
    const stamped = this.paintBaseDots(ctx, geom, dpr, inkCss);

    for (let gy = 0; gy < rows; gy++) {
      const rowY = gy * pitch;
      const rowOff = gy * cols;

      // Contiguous lens background runs.
      let gx = 0;
      while (gx < cols) {
        const bgId = curr[rowOff + gx] & 0xff;
        if (bgId === 0) {
          gx++;
          continue;
        }
        let end = gx + 1;
        while (end < cols && (curr[rowOff + end] & 0xff) === bgId) end++;
        ctx.fillStyle = frameColors[bgId] ?? groundCss;
        ctx.fillRect(gx * pitch, rowY, (end - gx) * pitch, pitch);
        gx = end;
      }

      // Color-batched marks for this row.
      for (let colorId = stamped ? 2 : 1; colorId < frameColors.length; colorId++) {
        let started = false;
        for (let x = 0; x < cols; x++) {
          const packed = curr[rowOff + x];
          const fgId = (packed >> 8) & 0xff;
          if (fgId !== colorId) continue;
          const markType = (packed >> 16) & 0x0f;
          if (markType === 0) continue;

          if (!started) {
            ctx.fillStyle = frameColors[colorId];
            ctx.beginPath();
            started = true;
          }
          const cellX = x * pitch;
          if (markType === 3) {
            ctx.rect(cellX, rowY, pitch, pitch);
          } else if (markType === 2) {
            ctx.rect(cellX + sqOff, rowY + sqOff, sqSize, sqSize);
          } else {
            const cx = cellX + pitch * 0.5;
            const cy = rowY + pitch * 0.5;
            ctx.moveTo(cx + dotR, cy);
            ctx.arc(cx, cy, dotR, 0, TAU);
          }
        }
        if (started) ctx.fill();
      }

      prev.set(curr.subarray(rowOff, rowOff + cols), rowOff);
    }

    // 6. Paint finer 2x2 sub-grid dots for `noise` lenses (batched by ink level).
    for (const job of fineOverlays) {
      const subPitch = pitch * 0.5;
      const subR = subPitch * 0.44;
      const cellMaxDiag = Math.max(1, job.gx1 - job.gx0 + (job.gy1 - job.gy0));
      for (let level = 1; level < job.pal.inks.length; level++) {
        ctx.fillStyle = job.pal.inks[level];
        ctx.beginPath();
        let any = false;
        for (let sy = 0; sy < job.subRows; sy++) {
          const ly = sy >> 1;
          const gy = job.gy0 + ly;
          if (!dirty[gy]) continue;
          const py = job.y0 + (sy + 0.5) * subPitch;
          const sRow = sy * job.subCols;
          for (let sx = 0; sx < job.subCols; sx++) {
            const lx = sx >> 1;
            if (job.wipe < 0.999 && (lx + ly) / cellMaxDiag > job.wipe) continue;
            if (job.printed[sRow + sx] !== level) continue;
            const px = job.x0 + (sx + 0.5) * subPitch;
            ctx.moveTo(px + subR, py);
            ctx.arc(px, py, subR, 0, TAU);
            any = true;
          }
        }
        if (any) ctx.fill();
      }
    }

    // 7. Hairline frame on hovered/focused lenses.
    for (const box of drawnLensBoxes) {
      if (!box.hovered) continue;
      ctx.strokeStyle = box.border;
      ctx.lineWidth = 1.25;
      ctx.strokeRect(box.x0 + 0.5, box.y0 + 0.5, box.x1 - box.x0 - 1, box.y1 - box.y0 - 1);
    }

    // 8. Circular magnifier ring and compass ticks for the free pointer lens.
    if (ringRadius > 4) {
      ctx.save();
      ctx.strokeStyle = pointerPalette.border;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(this.pointerX, this.pointerY, ringRadius, 0, TAU);
      ctx.stroke();

      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1;
      const tickIn = ringRadius + 3;
      const tickOut = ringRadius + 8;
      ctx.beginPath();
      ctx.moveTo(this.pointerX - tickOut, this.pointerY);
      ctx.lineTo(this.pointerX - tickIn, this.pointerY);
      ctx.moveTo(this.pointerX + tickIn, this.pointerY);
      ctx.lineTo(this.pointerX + tickOut, this.pointerY);
      ctx.moveTo(this.pointerX, this.pointerY - tickOut);
      ctx.lineTo(this.pointerX, this.pointerY - tickIn);
      ctx.moveTo(this.pointerX, this.pointerY + tickIn);
      ctx.lineTo(this.pointerX, this.pointerY + tickOut);
      ctx.stroke();
      ctx.restore();
    }

    this.forceFull = false;
  }
}

/** Creates a stateful specimen canvas renderer. */
export function createSpecimenRenderer(): SpecimenRenderer {
  return new SpecimenRenderer();
}
