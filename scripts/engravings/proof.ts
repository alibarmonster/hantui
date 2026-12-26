import { DARK_ROLE_OPACITY, type EngravingGroupName, type EngravingRole, type EngravingScene } from "../../src/lib/hatch";

/** Hero layouts of the Engraved Hero component. */
export type ProofLayout = "side" | "ground" | "frame" | "reach";

const LAYERS: readonly EngravingGroupName[] = ["far", "mid", "near", "accent"];

/** Drawing area inside the page: below the navigation, between the side hairlines. */
const AREA = { x: 44, y: 78, width: 1352, height: 822 };

interface Slot {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** How the scene sits when its shape differs from the slot. */
  readonly align: string;
}

function slotFor(layout: ProofLayout, index: number): Slot {
  const { x, y, width, height } = AREA;
  if (layout === "side") return { x: 82, y: 900 - 851, width: 1344, height: 851, align: "xMaxYMax" };
  if (layout === "ground") return { x, y: y + height - 502, width, height: 502, align: "xMidYMax" };
  if (layout === "frame") return { x, y, width, height, align: "xMidYMid" };
  return index === 0
    ? { x, y, width: 640, height, align: "xMinYMid" }
    : { x: x + width - 640, y, width: 640, height, align: "xMaxYMid" };
}

/** A 1440x900 hero page around the drawing, in the light or dark theme, to judge a scene in place. */
export function renderHeroProof(scenes: readonly EngravingScene[], layout: ProofLayout, dark: boolean): string {
  const bg = dark ? "#0f1115" : "#ffffff";
  const ink = dark ? "#e5e3dc" : "#181a1f";
  const muted = dark ? "#9a9fa8" : "#646a73";
  const hairline = dark ? "#242730" : "#eceef1";
  const fill = dark ? "#f3f4f6" : "#111317";
  const onFill = dark ? "#111317" : "#ffffff";
  const opacityOf = (role: EngravingRole) => (dark ? DARK_ROLE_OPACITY[role] : 1);

  const drawings = scenes
    .map((scene, index) => {
      const slot = slotFor(layout, scenes.length === 1 && scene.id.endsWith("right") ? 1 : index);
      const layers = LAYERS.map((layer) => {
        const color = layer === "accent" ? (dark ? scene.accentColorDark : scene.accentColor) : ink;
        const paths = scene.groups[layer]
          .map((p) => `<path d="${p.d}" stroke-width="${p.width}" stroke-opacity="${(p.opacity * opacityOf(p.role)).toFixed(3)}"/>`)
          .join("");
        return `<g fill="none" stroke="${color}" stroke-linecap="round" stroke-linejoin="round">${paths}</g>`;
      }).join("");
      return `<svg x="${slot.x}" y="${slot.y}" width="${slot.width}" height="${slot.height}" viewBox="${scene.viewBox.join(" ")}" preserveAspectRatio="${slot.align} meet">${layers}</svg>`;
    })
    .join("");

  const side = layout === "side";
  const cx = side ? 108 : 720;
  const top = side ? 226 : layout === "ground" ? 178 : 384;
  const anchor = side ? "start" : "middle";
  const buttonsX = side ? 108 : 720 - 158;
  const label = (x: number, text: string, color: string) =>
    `<text x="${x}" y="${top + 206}" font-size="15" font-weight="500" fill="${color}" text-anchor="middle">${text}</text>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="900" viewBox="0 0 1440 900">
<defs><clipPath id="area"><rect x="${AREA.x}" y="${AREA.y}" width="${AREA.width}" height="${AREA.height}"/></clipPath></defs>
<rect width="1440" height="900" fill="${bg}"/>
<path d="M44 0V900M1396 0V900M44 78H1396" stroke="${hairline}" fill="none"/>
<g clip-path="url(#area)">${drawings}</g>
<g font-family="Inter, 'Segoe UI', Helvetica, Arial, sans-serif">
<text x="108" y="45" font-size="17" font-weight="600" fill="${ink}">Fernwick</text>
<g text-anchor="${anchor}">
<text x="${cx}" y="${top}" font-size="56" letter-spacing="-1.6" fill="${ink}">Every trail crossing</text>
<text x="${cx}" y="${top + 64}" font-size="56" letter-spacing="-1.6" fill="${ink}">drawn to scale</text>
<text x="${cx}" y="${top + 114}" font-size="18" fill="${muted}">Plan the span, the load and the weather</text>
<text x="${cx}" y="${top + 142}" font-size="18" fill="${muted}">from a single shared field notebook.</text>
</g>
<rect x="${buttonsX}" y="${top + 178}" width="154" height="46" rx="11" fill="${fill}"/>
<rect x="${buttonsX + 168}" y="${top + 178}" width="148" height="46" rx="11" fill="${bg}" stroke="${dark ? "#343844" : "#d7dbe0"}"/>
${label(buttonsX + 77, "Start a survey", onFill)}${label(buttonsX + 242, "Read the notes", ink)}
</g>
</svg>`;
}
