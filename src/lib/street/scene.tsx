/**
 * The small city around a street hoarding, drawn as flat SVG in a 1200 × 750 world. Pure
 * components with no state, so server and client render the same picture. Every layer draws past
 * the frame on all sides, so parallax and a camera move never show an edge.
 *
 * Colours come from CSS variables that the host sets per time of day; see `STREET_TIMES`.
 */

export const STREET = {
  width: 1200,
  height: 750,
  /** The hoarding's face. */
  wall: { x: 30, y: 176, width: 1140, height: 380 },
  /** Where wheels and soles rest. */
  walkway: 618,
  lamp: { x: 1074, foot: 634, lantern: { x: 972, y: 104 } },
} as const;

export type StreetTime = "day" | "dusk" | "night";

/** Classes that set the scene's colours. `auto` follows the theme with CSS alone. */
const DAY =
  "[--sky-a:#a9d3e6] [--sky-b:#eef5ea] [--tint:#1b2a52] [--tint-o:0] [--wash:#ff9a4d] [--wash-o:0] [--lit:#ffd27a] [--lit-o:0] [--glow-o:0] [--star-o:0] [--cloud-o:0.85]";
const DUSK =
  "[--sky-a:#5d5c99] [--sky-b:#f6b28a] [--tint:#4a2a5e] [--tint-o:0.24] [--wash:#ff8a4d] [--wash-o:0.16] [--lit:#ffc766] [--lit-o:0.6] [--glow-o:0.45] [--star-o:0.15] [--cloud-o:0.5]";
const NIGHT =
  "[--sky-a:#0f1630] [--sky-b:#2c3a63] [--tint:#0b1230] [--tint-o:0.55] [--wash:#ff9a4d] [--wash-o:0] [--lit:#ffcf73] [--lit-o:1] [--glow-o:1] [--star-o:1] [--cloud-o:0.12]";
const NIGHT_WHEN_DARK =
  "dark:[--sky-a:#0f1630] dark:[--sky-b:#2c3a63] dark:[--tint:#0b1230] dark:[--tint-o:0.55] dark:[--lit:#ffcf73] dark:[--lit-o:1] dark:[--glow-o:1] dark:[--star-o:1] dark:[--cloud-o:0.12]";

export const STREET_TIMES: Record<StreetTime | "auto", string> = {
  day: DAY,
  dusk: DUSK,
  night: NIGHT,
  auto: `${DAY} ${NIGHT_WHEN_DARK}`,
};

const INK = "#2b2e3a";
const tint = { fill: "var(--tint)", opacity: "var(--tint-o)" } as const;
const wash = { fill: "var(--wash)", opacity: "var(--wash-o)" } as const;
const lit = { fill: "var(--lit)", opacity: "var(--lit-o)" } as const;

/** Picks which windows glow, fixed by position so it never changes between renders. */
const glows = (column: number, row: number, salt: number) => (column * 7 + row * 13 + salt * 5) % 11 < 4;

interface WindowGridProps {
  x: number;
  y: number;
  columns: number;
  rows: number;
  w: number;
  h: number;
  gapX: number;
  gapY: number;
  frame: string;
  glass?: string;
  salt: number;
  /** Rounded window heads. */
  arched?: boolean;
  /** A stone lintel above and a sill below each window. */
  trim?: string;
}

function WindowGrid({ x, y, columns, rows, w, h, gapX, gapY, frame, glass = "#31465c", salt, arched = false, trim }: WindowGridProps) {
  const cells = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const wx = x + column * (w + gapX);
      const wy = y + row * (h + gapY);
      const pane = arched ? `M${wx} ${wy + h}V${wy + w / 2}a${w / 2} ${w / 2} 0 0 1 ${w} 0V${wy + h}Z` : `M${wx} ${wy}h${w}v${h}h${-w}Z`;
      cells.push(
        <g key={`${row}-${column}`}>
          <path d={pane} fill={glass} stroke={frame} strokeWidth={3} />
          <path d={`M${wx + 2} ${wy + h - 3}L${wx + w - 2} ${wy + h * 0.25}V${wy + h - 3}Z`} fill="#fff" opacity={0.1} />
          {glows(column, row, salt) ? <path d={pane} style={lit} /> : null}
          <path d={`M${wx + w / 2} ${wy + 1}v${h - 1}M${wx} ${wy + h * 0.45}h${w}`} stroke={frame} strokeWidth={2} fill="none" />
          {trim ? <path d={`M${wx - 4} ${wy + h + 3}h${w + 8}M${wx - 3} ${wy - (arched ? -2 : 5)}h${arched ? 0 : w + 6}`} stroke={trim} strokeWidth={4} fill="none" /> : null}
        </g>,
      );
    }
  }
  return <>{cells}</>;
}

/** A moulded roof edge: a cap, a shadow line and a row of small blocks. */
function Cornice({ x, y, width, color, shade }: { x: number; y: number; width: number; color: string; shade: string }) {
  return (
    <g>
      <rect x={x - 8} y={y} width={width + 16} height={10} fill={color} />
      <rect x={x - 4} y={y + 10} width={width + 8} height={5} fill={shade} />
      <path d={`M${x} ${y + 19}h${width}`} stroke={color} strokeWidth={7} strokeDasharray="5 7" />
    </g>
  );
}

const STARS: readonly (readonly [number, number, number])[] = [
  [318, 34, 1.6], [372, 92, 1], [420, 22, 1.2], [468, 68, 1.8], [522, 30, 1], [566, 104, 1.3], [612, 18, 1.6], [655, 62, 1],
  [704, 40, 1.4], [758, 96, 1], [792, 26, 1.8], [846, 70, 1.1], [886, 36, 1.3], [300, 132, 1], [736, 140, 1], [492, 142, 1.1],
];

/** The sky and every building. It moves least under parallax. */
export function StreetSky({ id }: { id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="560" gradientUnits="userSpaceOnUse">
          <stop offset="0" style={{ stopColor: "var(--sky-a)" }} />
          <stop offset="0.62" style={{ stopColor: "var(--sky-b)" }} />
        </linearGradient>
      </defs>
      <rect x={-500} y={-300} width={2200} height={950} fill={`url(#${id}-sky)`} />
      <g style={{ opacity: "var(--star-o)" }} fill="#fdf6dd">
        {STARS.map(([x, y, r]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />
        ))}
      </g>
      <g fill="#fff" style={{ opacity: "var(--cloud-o)" }}>
        <path d="M372 86q4-18 24-17q8-20 34-14q20 4 22 19q21-2 24 12Z" />
        <path d="M742 52q3-11 16-10q7-14 24-9q13 3 14 13q14-1 15 6Z" />
      </g>

      {/* Far skyline, hazed into the sky. */}
      <g opacity={0.55}>
        <path d="M300 200V128h34v-14h22v14h18v72ZM468 200V146h40v54ZM708 200V118h16V96h4v22h18v82ZM836 200V150h44v50Z" fill="#7895ad" />
        <path d="M308 138h50M308 150h50M308 162h50M716 132h26M716 146h26M716 160h26M844 162h30M476 158h26" stroke="#dbe8ee" strokeWidth={3} strokeDasharray="6 5" />
      </g>

      {/* A glass block in the middle distance. */}
      <rect x={556} y={104} width={116} height={96} fill="#8fb4bd" />
      <rect x={556} y={98} width={116} height={8} fill="#56707c" />
      <path d="M556 126h116M556 148h116M556 170h116M579 106v94M602 106v94M625 106v94M648 106v94" stroke="#e4f0ee" strokeWidth={2} />
      <path d="M560 196l52-90h24l-52 90Z" fill="#fff" opacity={0.18} />
      <path d="M590 98V72M601 98V86" stroke={INK} strokeWidth={2} />
      <rect x={630} y={86} width={22} height={12} fill="#56707c" />

      {/* A crane, far off. */}
      <path d="M796 200V46M788 200l8-154l8 154M742 52h142M796 34L742 52M796 34l88 18M796 34v18" stroke="#c9803f" strokeWidth={3} fill="none" />
      <path d="M860 52v34" stroke={INK} strokeWidth={1.5} />
      <rect x={852} y={86} width={16} height={9} fill="#c9803f" />
      <rect x={742} y={52} width={22} height={11} fill="#6d6f7a" />

      {/* Left: a tall brick warehouse. */}
      <rect x={-300} y={-60} width={470} height={620} fill="#b4533f" />
      <path d="M-300 70h470M-300 162h470" stroke="#8e3c30" strokeWidth={9} />
      <WindowGrid x={-112} y={-22} columns={5} rows={3} w={36} h={66} gapX={20} gapY={26} frame="#f0dcc4" trim="#e3c7a8" salt={1} />
      <rect x={96} y={49} width={38} height={15} rx={2} fill="#d8d5ce" />
      <path d="M101 53h28M101 58h28" stroke="#8b8b88" strokeWidth={1.5} />

      {/* An ochre walk-up with a water tank. */}
      <path d="M214 40V14M254 40V14M210 14h48M210 14l12-14h24l12 14ZM214 28h40" stroke="#6b4a37" strokeWidth={4} fill="#9b6a4a" />
      <rect x={170} y={52} width={116} height={510} fill="#d99a4e" />
      <Cornice x={170} y={38} width={116} color="#f2dcae" shade="#a86f35" />
      <WindowGrid x={184} y={78} columns={3} rows={3} w={22} h={40} gapX={11} gapY={18} frame="#6a4a2d" trim="#f2dcae" salt={3} />

      {/* A pale block under wraps. */}
      <rect x={286} y={96} width={88} height={466} fill="#dcd8cf" />
      <path d="M286 132h88M286 168h88M308 96v100M330 96v100M352 96v100" stroke="#b9b4aa" strokeWidth={2} />
      <path d="M286 96l88 36M374 96l-88 36M286 132l88 36M374 132l-88 36" stroke="#b9b4aa" strokeWidth={1.2} />

      {/* Right of the gap: a slim rose tower and its glass side. */}
      <rect x={884} y={92} width={44} height={470} fill="#6f9aa6" />
      <path d="M884 118h44M884 144h44M884 170h44M906 92v100" stroke="#cfe2e2" strokeWidth={2} />
      <rect x={928} y={68} width={78} height={494} fill="#d7a397" />
      <rect x={924} y={60} width={86} height={9} fill="#9d6d66" />
      <WindowGrid x={940} y={84} columns={3} rows={4} w={13} h={20} gapX={8} gapY={11} frame="#8f5f59" salt={2} />

      {/* Right: a cream stone corner building. */}
      <rect x={1006} y={-60} width={500} height={620} fill="#e6d3ad" />
      <path d="M1006 -60h30v620h-30Z" fill="#cdb78d" />
      <Cornice x={1036} y={42} width={460} color="#f6e8c9" shade="#b39a6e" />
      <WindowGrid x={1056} y={-48} columns={7} rows={1} w={30} h={76} gapX={22} gapY={0} frame="#8d7650" trim="#f6e8c9" arched salt={4} />
      <WindowGrid x={1056} y={78} columns={7} rows={3} w={30} h={52} gapX={22} gapY={24} frame="#8d7650" trim="#f6e8c9" salt={6} />

      <rect x={-500} y={-300} width={2200} height={865} style={tint} />
      <rect x={-500} y={-300} width={2200} height={865} style={wash} />
      {/* Lit windows again, above the night tint. */}
      <g style={{ opacity: "var(--lit-o)" }} fill="var(--lit)">
        <path d="M-56 -22h36v66h-36ZM56 70h36v66H56ZM0 162h36v36H0ZM217 78h22v40h-22ZM184 136h22v40h-22ZM961 115h13v20h-13ZM940 146h13v20h-13ZM1108 78h30v52h-30ZM1056 154h30v52h-30Z" />
      </g>
      <path d="M-20 -22v66M-56 8h36M74 70v66M56 100h36M228 78v40M217 96h22M195 136v40M184 154h22M1123 78v52M1108 101h30M1071 154v52M1056 177h30" stroke={INK} strokeWidth={2} opacity={0.35} />
    </>
  );
}

const FENCE_X = [30, 41, 52, 63, 74, 85, 96, 107, 118, 129, 140, 151, 162, 173, 184, 195, 206, 217, 228, 239, 250, 261, 272, 283, 294];

/** Boards, pavement, kerb and road. This layer never moves. */
export function StreetGround() {
  const { x, y, width, height } = STREET.wall;
  return (
    <>
      {/* A corrugated fence behind the left end. */}
      <rect x={30} y={156} width={276} height={22} fill="#6c8eab" />
      <path d={FENCE_X.map((fx) => `M${fx + 5} 156v22`).join("")} stroke="#54728d" strokeWidth={4} />

      {/* Ground behind and beside the hoarding. */}
      <rect x={-500} y={y + height} width={2200} height={500} fill="#b9b4ac" />
      <rect x={-500} y={330} width={500 + x} height={y + height - 330} fill="#4d5261" />
      <rect x={x + width} y={330} width={500} height={y + height - 330} fill="#4d5261" />
      <path d={`M-12 ${y + height}V352M2 ${y + height}V352M16 ${y + height}V352M1186 ${y + height}V352M1200 ${y + height}V352M1214 ${y + height}V352M-120 362H30M1170 362H1320`} stroke={INK} strokeWidth={4} />

      {/* The hoarding: posts, boards and a capping rail. */}
      <rect x={x - 6} y={y - 6} width={width + 12} height={height + 8} fill="#8a6a50" />
      <rect x={x} y={y} width={width} height={height} fill="#cdb08a" />
      <path d={Array.from({ length: 11 }, (_, i) => `M${x + (i + 1) * 95} ${y}v${height}`).join("")} stroke="#a88a66" strokeWidth={2} />
      <path d={`M${x} ${y + 92}h${width}M${x} ${y + height - 84}h${width}`} stroke="#b89a74" strokeWidth={6} />

      {/* Pavement: a shadow under the wall, three courses of slabs. */}
      <rect x={-500} y={556} width={2200} height={7} fill="#6f6b68" />
      <path d="M-500 578H1700M-500 604H1700" stroke="#a29d96" strokeWidth={1.5} />
      <path
        d={Array.from({ length: 34 }, (_, i) => {
          const sx = -340 + i * 58;
          return `M${sx} 563l-3 15M${sx + 29} 578l-4 26M${sx + 6} 604l-6 30`;
        }).join("")}
        stroke="#a29d96"
        strokeWidth={1.5}
      />
      <path d="M168 589h26v9h-26ZM900 612h34v12h-34Z" fill="#8f8a85" stroke="#7a7672" strokeWidth={1.5} />
      <path d="M338 626q14 4 30 0M676 570l11 5" stroke="#98938c" strokeWidth={1.5} fill="none" />

      {/* Kerb. */}
      <rect x={-500} y={634} width={2200} height={9} fill="#d8d4cc" />
      <rect x={-500} y={643} width={2200} height={11} fill="#55535a" />
      <path d={Array.from({ length: 22 }, (_, i) => `M${-440 + i * 100} 634v9`).join("")} stroke="#a9a49c" strokeWidth={2} />

      {/* Road, its parking bay and a manhole. */}
      <rect x={-500} y={654} width={2200} height={400} fill="#7d7d85" />
      <rect x={-500} y={654} width={2200} height={8} fill="#6a6a73" />
      <path d="M-500 730H1700M222 662l262 68M560 662l470 68M902 662l330 46M-110 662l250 68" stroke="#ecebe4" strokeWidth={5} fill="none" />
      <ellipse cx={696} cy={671} rx={38} ry={7} fill="#55555e" stroke="#96969c" strokeWidth={2} />
      <path d="M670 671h52M680 667h32M680 675h32" stroke="#96969c" strokeWidth={1.5} />
      <path d="M96 700l18 3l9-4M1036 686l22 2" stroke="#696971" strokeWidth={2} fill="none" />

      <rect x={-500} y={y - 6} width={2200} height={900} style={tint} />
      <rect x={-500} y={y - 6} width={2200} height={900} style={wash} />
    </>
  );
}

const TIES = [31, 126, 221, 316, 411, 506, 601, 696, 791, 886, 981, 1076, 1169];

/** What lies on top of the posters: seams, folds, the cable and its ties, shade and lamp light. */
export function StreetWallFinish({ id, seams }: { id: string; seams: readonly number[] }) {
  const { x, y, width, height } = STREET.wall;
  const cable = TIES.map((tx, i) => (i ? `Q${(tx + TIES[i - 1]) / 2} ${y + 11} ${tx} ${y + 3}` : `M${tx} ${y + 3}`)).join("");
  return (
    <>
      <defs>
        <linearGradient id={`${id}-shade`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1b1420" stopOpacity="0.2" />
          <stop offset="0.12" stopColor="#1b1420" stopOpacity="0" />
          <stop offset="0.8" stopColor="#1b1420" stopOpacity="0" />
          <stop offset="1" stopColor="#1b1420" stopOpacity="0.16" />
        </linearGradient>
        <linearGradient id={`${id}-fold`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.16" />
          <stop offset="0.52" stopColor="#1b1420" stopOpacity="0.12" />
          <stop offset="1" stopColor="#1b1420" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect x={x} y={y} width={width} height={height} fill={`url(#${id}-shade)`} />
      {[140, 472, 790].map((fx) => (
        <rect key={fx} x={fx} y={y} width={26} height={height} fill={`url(#${id}-fold)`} />
      ))}
      <path d={seams.map((sx) => `M${sx} ${y}v${height}`).join("")} stroke="#1b1420" strokeOpacity={0.28} strokeWidth={1.5} />
      <path d={`M${x + 8} ${y + height - 34}q70 -9 150 3M${x + width - 190} ${y + 48}q80 10 172 -6`} stroke="#fff" strokeOpacity={0.14} strokeWidth={2} fill="none" />

      <rect x={x - 6} y={y - 6} width={width + 12} height={height + 8} style={{ fill: "var(--tint)", opacity: "calc(var(--tint-o) * 0.65)" }} />
      <rect x={x} y={y} width={width} height={height} style={wash} />
      {/* Capping rail, cable and ties. */}
      <rect x={x - 10} y={y - 9} width={width + 20} height={9} rx={2} fill="#5d4a3c" />
      <path d={cable} fill="none" stroke={INK} strokeWidth={2} />
      {TIES.map((tx) => (
        <g key={tx}>
          <circle cx={tx} cy={y + 3} r={3.2} fill="#e9e6df" stroke={INK} strokeWidth={1.5} />
          <path d={`M${tx} ${y - 3}v6M${tx + 2} ${y + 4}l4 6`} stroke={INK} strokeWidth={1.3} />
        </g>
      ))}
    </>
  );
}

/** The lamp's light over the wall, seen at dusk and night. It is its own layer so it can screen over the posters. */
export function StreetCone({ id }: { id: string }) {
  const { y, height } = STREET.wall;
  const { lantern } = STREET.lamp;
  return (
    <>
      <defs>
        <linearGradient id={`${id}-cone`} x1="0" y1={lantern.y} x2="0" y2={y + height} gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#ffe3a3" stopOpacity="0.42" />
          <stop offset="1" stopColor="#ffd27a" stopOpacity="0.12" />
        </linearGradient>
      </defs>
      <path
        d={`M${lantern.x - 16} ${lantern.y + 8}L690 ${y + height + 56}H1168L${lantern.x + 18} ${lantern.y + 8}Z`}
        fill={`url(#${id}-cone)`}
        style={{ opacity: "var(--glow-o)", filter: "blur(6px)" }}
      />
    </>
  );
}

/** The lamp post in front of the wall, with its signs. It moves against the sky. */
export function StreetLamp({ id }: { id: string }) {
  const { x, foot, lantern } = STREET.lamp;
  return (
    <>
      <defs>
        <radialGradient id={`${id}-halo`}>
          <stop offset="0" stopColor="#ffe3a3" stopOpacity="0.9" />
          <stop offset="1" stopColor="#ffd27a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx={x + 10} cy={foot} rx={30} ry={6} fill="#1b1420" opacity={0.25} />
      {/* Post, collar, base. */}
      <path d={`M${x - 6} ${foot - 96}L${x - 4} 84h8l2 ${foot - 180}Z`} fill="#3f6262" />
      <path d={`M${x - 2} 90V${foot - 100}`} stroke="#6f9490" strokeWidth={2} />
      <path d={`M${x - 10} ${foot}v-88l3 -10h14l3 10v88Z`} fill="#2f4b4c" />
      <path d={`M${x - 13} ${foot}h26M${x - 10} ${foot - 74}h20M${x - 7} ${foot - 98}h14`} stroke="#22383a" strokeWidth={5} />
      <rect x={x - 3} y={foot - 62} width={7} height={11} rx={1} fill="#6f9490" />
      <rect x={x - 5.5} y={150} width={11} height={44} fill="#e2b04a" />
      <path d={`M${x - 5.5} 158l11 -8M${x - 5.5} 174l11 -8M${x - 5.5} 190l11 -8`} stroke={INK} strokeWidth={4} />
      {/* Arm and lantern. */}
      <path d={`M${x} 92Q${x} 62 ${x - 34} 62H${lantern.x + 26}Q${lantern.x} 62 ${lantern.x} ${lantern.y - 18}`} fill="none" stroke="#3f6262" strokeWidth={7} strokeLinecap="round" />
      <path d={`M${x} 118Q${x - 8} 70 ${x - 56} 62`} fill="none" stroke="#3f6262" strokeWidth={3} />
      <circle cx={x} cy={80} r={6} fill="#2f4b4c" />
      <path d={`M${lantern.x - 14} ${lantern.y - 18}h28l8 20h-44Z`} fill="#2f4b4c" />
      <path d={`M${lantern.x - 18} ${lantern.y + 2}h36l-8 9h-20Z`} fill="#e9f0e6" />
      {/* Signs: a parking plate, a way marker and a taped note. */}
      <rect x={x - 27} y={318} width={24} height={32} rx={3} fill="#f4f1e8" stroke={INK} strokeWidth={2} />
      <circle cx={x - 15} cy={329} r={7} fill="#3a66b7" />
      <path d={`M${x - 21} ${335}l12 -12M${x - 22} 342h14`} stroke="#c94f3d" strokeWidth={2} />
      <path d={`M${x + 4} 366h34l8 8l-8 8h-34Z`} fill="#2f6e5c" />
      <path d={`M${x + 9} 374h24`} stroke="#f4f1e8" strokeWidth={2.5} strokeDasharray="7 3" />
      <rect x={x - 14} y={366} width={20} height={30} rx={2} fill="#d8d5ce" />
      <path d={`M${x - 10} 373h12M${x - 10} 379h9M${x - 10} 385h12`} stroke="#6d6f7a" strokeWidth={1.5} />
      <path d={`M${x - 16} 367h8v5h-8Z`} fill="#e2b04a" />

      <g style={tint}>
        <path d={`M${x - 10} ${foot}v-96l6 -454h8l6 454v96Z`} />
      </g>
      <g style={{ opacity: "var(--glow-o)" }}>
        <circle cx={lantern.x} cy={lantern.y + 8} r={56} fill={`url(#${id}-halo)`} />
        <path d={`M${lantern.x - 18} ${lantern.y + 2}h36l-8 9h-20Z`} fill="#fff1c4" />
      </g>
    </>
  );
}
