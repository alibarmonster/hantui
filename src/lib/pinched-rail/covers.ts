/**
 * Paints Pinched Cover Rail's cover textures: the picture, the shade under the text and, on one
 * of the two copies, the text itself. The sizes here also drive the DOM labels, so the label that
 * appears on the landed cover sits exactly on top of the painted one. Browser only, except the
 * constants and CSS strings.
 */

/** Label type sizes: a share of the card width, held between two pixel sizes. */
export const COVER_TYPE = {
  title: { min: 12, share: 0.064, max: 21 },
  meta: { min: 10, share: 0.048, max: 15 },
  tag: { min: 9, share: 0.044, max: 13 },
  /** Distance of the labels from the card edges, in card widths. */
  pad: 0.06,
} as const;

/** A type size as CSS, for an ancestor container as wide as the card. */
export const typeCss = (size: keyof Omit<typeof COVER_TYPE, "pad">) => {
  const { min, share, max } = COVER_TYPE[size];
  return `clamp(${min}px, ${Math.round(share * 1000) / 10}cqw, ${max}px)`;
};

/** The shade that keeps white text readable over pale pictures, strongest in the text corner. */
export const COVER_SHADE_CSS = "radial-gradient(80% 68% at 0% 100%, rgb(28 14 70 / 0.68), rgb(28 14 70 / 0.54) 55%, rgb(28 14 70 / 0) 100%)";

/** Draws a cover into a context of the given size. */
export type CoverDraw = (ctx: CanvasRenderingContext2D, width: number, height: number) => void;

export interface CoverLabels {
  title: string;
  meta?: string;
  tag?: string;
}

/** Loads a picture for a texture. Rejects when it cannot be loaded or read. */
export function loadCover(src: string): Promise<CoverDraw> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () =>
      resolve((ctx, width, height) => {
        // Fill the card and crop the overflow, like `object-fit: cover`.
        const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
        const w = image.naturalWidth * scale;
        const h = image.naturalHeight * scale;
        ctx.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
      });
    image.onerror = () => reject(new Error(`Cover could not be loaded: ${src}`));
    image.src = src;
  });
}

function paintLabels(ctx: CanvasRenderingContext2D, width: number, height: number, labels: CoverLabels, card: number, font: string) {
  const unit = width / card;
  const size = (key: keyof Omit<typeof COVER_TYPE, "pad">) => Math.min(COVER_TYPE[key].max, Math.max(COVER_TYPE[key].min, card * COVER_TYPE[key].share)) * unit;
  const pad = width * COVER_TYPE.pad;
  const titleSize = size("title");
  const metaSize = size("meta");
  const metaLine = labels.meta ? metaSize * 1.3 : 0;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.shadowColor = "rgba(13, 12, 36, 0.35)";
  ctx.shadowBlur = 3 * unit;
  ctx.shadowOffsetY = unit;
  ctx.fillStyle = "#ffffff";
  ctx.font = `600 ${titleSize}px ${font}`;
  ctx.fillText(labels.title, pad, height - pad - metaLine - (titleSize * 1.25) / 2, width - pad * 2);
  if (labels.meta) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
    ctx.font = `400 ${metaSize}px ${font}`;
    ctx.fillText(labels.meta, pad, height - pad - metaLine / 2, width - pad * 2);
  }
  ctx.shadowColor = "transparent";
  if (!labels.tag) return;
  const tagSize = size("tag");
  ctx.font = `600 ${tagSize}px ${font}`;
  const tagWidth = ctx.measureText(labels.tag).width + tagSize * 1.5;
  const tagHeight = tagSize * 1.9;
  const left = width - pad - tagWidth;
  ctx.fillStyle = "rgba(255, 255, 255, 0.86)";
  ctx.beginPath();
  ctx.roundRect(left, pad, tagWidth, tagHeight, tagHeight / 2);
  ctx.fill();
  ctx.fillStyle = "#14161c";
  ctx.textAlign = "center";
  ctx.fillText(labels.tag, left + tagWidth / 2, pad + tagHeight / 2);
}

/**
 * One texture layer. `card` is the card's width on screen in CSS px, which fixes the label size
 * in texture pixels. Pass `labels` as null for the clean copy.
 */
export function paintCover(draw: CoverDraw, width: number, height: number, labels: CoverLabels | null, card: number, font: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas is not available");
  ctx.save();
  draw(ctx, width, height);
  ctx.restore();

  ctx.save();
  ctx.translate(0, height);
  ctx.scale(width * 0.8, height * 0.68);
  const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  shade.addColorStop(0, "rgba(28, 14, 70, 0.68)");
  shade.addColorStop(0.55, "rgba(28, 14, 70, 0.54)");
  shade.addColorStop(1, "rgba(28, 14, 70, 0)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, -1, 1, 1);
  ctx.restore();

  if (labels) paintLabels(ctx, width, height, labels, card, font);
  return canvas;
}
