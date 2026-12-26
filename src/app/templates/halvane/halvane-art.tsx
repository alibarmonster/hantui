import type { ReactNode } from "react";
import type { RailPoster } from "@/components/ui/poster-step-rail/poster-step-rail";
import type { StreetPoster } from "@/components/ui/street-poster-wall/street-poster-wall";

/* Halvane's own artwork, drawn for this template: rail posters on 240 × 320, street sheets on 480 × 640. */

const BG = "var(--psr-bg)";
const ACCENT = "var(--psr-accent)";

function RailArt({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 240 320" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-full">
      {children}
    </svg>
  );
}

function Fern() {
  const leaves = Array.from({ length: 7 }, (_, i) => ({ y: 58 + i * 14, reach: 22 + i * 6 }));
  return (
    <RailArt>
      <circle data-poster-shape="" cx="120" cy="104" r="76" fill={ACCENT} stroke="none" />
      <path d="M120 40V176" />
      {leaves.map(({ y, reach }) => (
        <g key={y} fill="currentColor" stroke="none">
          <path d={`M120 ${y + 12}Q${120 - reach * 0.6} ${y + 8} ${120 - reach} ${y - 8}Q${120 - reach * 0.4} ${y - 8} 120 ${y + 12}Z`} />
          <path d={`M120 ${y + 12}Q${120 + reach * 0.6} ${y + 8} ${120 + reach} ${y - 8}Q${120 + reach * 0.4} ${y - 8} 120 ${y + 12}Z`} />
        </g>
      ))}
      <path d="M92 172H148L141 216H99Z" fill={BG} />
      <path d="M95 188H145M97 200H143" strokeWidth={2} />
    </RailArt>
  );
}

function Tide() {
  return (
    <RailArt>
      <circle data-poster-shape="" cx="150" cy="82" r="50" fill={ACCENT} stroke="none" />
      {[0, 1, 2, 3, 4].map((i) => (
        <path key={i} d={`M0 ${128 + i * 20}Q30 ${108 + i * 20} 60 ${128 + i * 20}T120 ${128 + i * 20}T180 ${128 + i * 20}T240 ${128 + i * 20}V${148 + i * 20}H0Z`} fill={i % 2 ? BG : "currentColor"} />
      ))}
      <path d="M58 118L82 66V118ZM88 118V52L122 118Z" fill={BG} />
      <path d="M46 124H132L118 140H60Z" fill="currentColor" />
    </RailArt>
  );
}

function Radio() {
  return (
    <RailArt>
      <path data-poster-shape="" d="M20 60H190V190H20Z" fill={ACCENT} stroke="none" />
      <path d="M176 92L206 34" />
      <circle cx="207" cy="31" r="4" fill="currentColor" />
      <rect x="40" y="92" width="164" height="112" rx="12" fill={BG} />
      <circle cx="88" cy="148" r="34" fill="currentColor" />
      {[24, 16, 8].map((r) => (
        <circle key={r} cx="88" cy="148" r={r} stroke={BG} strokeWidth={2.4} />
      ))}
      <path d="M140 118H188M140 130H188" strokeWidth={2.4} />
      <path d="M170 112V136" stroke={ACCENT} strokeWidth={5} />
      <circle cx="150" cy="172" r="9" fill={ACCENT} />
      <circle cx="180" cy="172" r="9" fill="currentColor" />
    </RailArt>
  );
}

function Cup() {
  return (
    <RailArt>
      <path data-poster-shape="" d="M120 30A84 84 0 0 1 204 114V196H36V114A84 84 0 0 1 120 30Z" fill={ACCENT} stroke="none" />
      <path d="M96 84Q84 70 96 56T96 30M120 84Q108 70 120 56T120 30M144 84Q132 70 144 56T144 30" />
      <path d="M164 118Q200 114 194 144T156 166" />
      <path d="M66 104H170Q170 178 142 190H94Q66 178 66 104Z" fill={BG} />
      <path d="M68 126Q86 112 104 126T140 126T169 122V104H66Z" fill="currentColor" />
      <path d="M46 204H190" strokeWidth={6} />
    </RailArt>
  );
}

export const RAIL: RailPoster[] = [
  { id: "fern", caption: "Fern, for a plant library", art: <Fern />, background: "#f2b934", accent: "#e2583a" },
  { id: "tide", caption: "Low Water, for a harbor swim", art: <Tide />, background: "#a9c9ee", accent: "#ff7a59" },
  { id: "radio", caption: "Night Shift, for a radio hour", art: <Radio />, background: "#f0a9bd", accent: "#f4efe2" },
  { id: "cup", caption: "Second Cup, for a corner cafe", art: <Cup />, background: "#a8d3b5", accent: "#f2b934" },
];

const RED = "#e2442b";
const BLUE = "#2b4fc7";
const YELLOW = "#f2b934";
const INK = "#171412";

function Sheet({ children, art, dark = false }: { children: ReactNode; art: ReactNode; dark?: boolean }) {
  return (
    <div className="relative size-full overflow-hidden font-sans" style={{ color: dark ? "#f4efe2" : INK }}>
      <svg viewBox="0 0 480 640" aria-hidden="true" className="absolute inset-0 size-full">
        {art}
      </svg>
      <div className="relative flex size-full flex-col justify-between p-9">{children}</div>
    </div>
  );
}

const big = "text-[92px] leading-[0.82] font-black tracking-[-0.05em] uppercase";
const small = "text-[21px] leading-tight font-semibold";

export const STREET: StreetPoster[] = [
  {
    id: "open-press",
    label: "Open press night",
    background: "#f4efe2",
    content: (
      <Sheet
        art={
          <g style={{ mixBlendMode: "multiply" }}>
            <circle cx="190" cy="350" r="130" fill={YELLOW} />
            <circle cx="300" cy="350" r="130" fill={RED} style={{ mixBlendMode: "multiply" }} />
            <circle cx="245" cy="440" r="130" fill={BLUE} style={{ mixBlendMode: "multiply" }} />
          </g>
        }
      >
        <p className={big}>
          Open
          <br />
          press
        </p>
        <p className={small}>Every first Friday, until the ink runs out</p>
      </Sheet>
    ),
  },
  {
    id: "ink-is-wet",
    label: "Careful, the ink is wet",
    background: RED,
    content: (
      <Sheet art={<path d="M330 0H400V230Q400 262 365 262T330 230ZM240 0H290V130Q290 154 265 154T240 130ZM420 0H456V320Q456 338 438 338T420 320Z" fill={INK} />}>
        <p className={small}>Halvane print studio</p>
        <p className={big}>
          The ink
          <br />
          is still
          <br />
          wet
        </p>
      </Sheet>
    ),
  },
  {
    id: "two-colors",
    label: "Two colors is plenty",
    background: BLUE,
    content: (
      <Sheet
        dark
        art={Array.from({ length: 8 }, (_, row) =>
          Array.from({ length: 8 }, (_, column) => <circle key={`${row}-${column}`} cx={42 + column * 57} cy={226 + row * 40} r={4 + ((row * 3 + column * 2) % 8) * 2} fill={YELLOW} />),
        )}
      >
        <p className={big}>
          Two is
          <br />
          plenty
        </p>
        <p className="w-fit bg-[#2b4fc7] pr-4 text-[21px] leading-tight font-semibold">A show of two-color prints</p>
      </Sheet>
    ),
  },
  {
    id: "paper-fair",
    label: "Paper fair",
    background: YELLOW,
    content: (
      <Sheet art={<path d="M60 470L240 190L420 470ZM60 470H420L240 560Z" fill="#f4efe2" stroke={INK} strokeWidth="8" strokeLinejoin="round" />}>
        <p className={big}>
          Paper
          <br />
          fair
        </p>
        <p className={small}>Forty tables, one long afternoon</p>
      </Sheet>
    ),
  },
];
