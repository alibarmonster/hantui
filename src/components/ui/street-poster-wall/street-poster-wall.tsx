"use client";

import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type DragEvent, type KeyboardEvent, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ImagePlus, X } from "lucide-react";
import { createFigure, type Figure } from "@/lib/line-art/figures";
import { GROUND } from "@/lib/line-art/gait";
import { el } from "@/lib/line-art/ink";
import { runSceneLoop } from "@/lib/line-art/loop";
import { duration, ease } from "@/lib/motion";
import { paperGrain } from "@/lib/paper-grain";
import { createRandom } from "@/lib/random";
import { STREET, STREET_TIMES, StreetCone, StreetGround, StreetLamp, StreetSky, StreetWallFinish, type StreetTime } from "@/lib/street/scene";
import { cn } from "@/lib/utils";

export interface StreetPoster {
  /** Stable key, used by `activeId` and `onPosterChange`. */
  id: string;
  /** Short name read out for the panel and its zoomed view. */
  label: string;
  /** Anything React can draw, laid out on a 480 × 640 px sheet and scaled to the panel. It is drawn a second time in the zoomed view. */
  content: ReactNode;
  /** Paper colour behind the content. @default "#f3efe6" */
  background?: string;
}

export interface StreetPosterWallProps {
  /** Three to six posters, pasted left to right. @default a four-poster campaign for Mosaiq */
  posters?: StreetPoster[];
  /** Time of day. Left out, it is day on the light theme and night on the dark one. */
  time?: StreetTime;
  /** How busy the pavement is, from 0 (empty) to 1. At 0.5 someone passes every 8 to 14 seconds. @default 0.5 */
  traffic?: number;
  /** Shift the layers with the pointer and page scroll. Off in narrow containers. @default true */
  parallax?: boolean;
  /** Let people paste their own images on the panels, by drop or file button. Files stay in the browser. @default false */
  editable?: boolean;
  /** Called when an image is pasted. `url` is an object URL, revoked when it is replaced or the wall unmounts. */
  onPosterChange?: (id: string, file: File, url: string) => void;
  /** The zoomed poster, for controlled use. `null` is none. */
  activeId?: string | null;
  /** The zoomed poster on first render, for uncontrolled use. @default null */
  defaultActiveId?: string | null;
  /** Called when a poster is opened or closed. */
  onActiveChange?: (id: string | null) => void;
  /** Seeds who passes by and when. @default "street" */
  seed?: string | number;
  /** Classes for the root element. */
  className?: string;
}

// ---- The default campaign. Each sheet is one 480 × 640 SVG, so its copy stays real text.

const INK = "#2b2e3a";
const n = (value: number) => value.toFixed(1);
const disc = (x: number, y: number, r: number) => `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(r * 2)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-r * 2)} 0`;

function Sheet({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 480 640" className="block size-full font-sans">
      {children}
    </svg>
  );
}

function Mark({ x, y, color }: { x: number; y: number; color: string }) {
  return (
    <g transform={`translate(${x} ${y})`} fill={color}>
      <rect width={13} height={13} rx={2} />
      <rect x={16} width={13} height={13} rx={6.5} opacity={0.6} />
      <rect y={16} width={13} height={13} rx={6.5} opacity={0.6} />
      <rect x={16} y={16} width={13} height={13} rx={2} />
      <text x={38} y={23} fontSize={26} fontWeight={700} letterSpacing={-0.5}>
        mosaiq
      </text>
    </g>
  );
}

/** Small curls scattered over the top knot. */
const CURLS = (() => {
  const random = createRandom("knot");
  return Array.from({ length: 46 }, () => {
    const angle = random.range(0, Math.PI * 2);
    const reach = Math.sqrt(random.next()) * 40;
    const x = 300 + Math.cos(angle) * reach * 1.1;
    const y = 236 + Math.sin(angle) * reach * 0.82;
    const r = random.range(7, 12);
    return `M${n(x + r)} ${n(y)}a${n(r)} ${n(r)} 0 1 1 ${n(-r)} ${n(-r)}`;
  }).join("");
})();

function PortraitSheet() {
  return (
    <Sheet>
      <Mark x={188} y={30} color={INK} />
      <g className="font-serif" fill={INK} fontWeight={700} fontSize={76} textAnchor="middle" letterSpacing={-1.5}>
        <text x={240} y={134}>
          Odd ones
        </text>
        <text x={240} y={204}>
          welcome.
        </text>
      </g>
      <g transform="translate(0 34)" fill="none" strokeLinecap="round" strokeLinejoin="round">
        {/* Jumper, a flat shape that runs off the sheet. */}
        <path d="M34 640C46 558 96 512 186 492C214 522 282 522 312 486C398 500 446 556 462 640Z" fill="#2f7fd6" />
        <path d="M112 640q6-52 30-84M398 640q-4-46-26-76M190 506q52 44 120-6" stroke="#bfe0ff" strokeWidth={7} />
        <path d="M210 448q2 30-18 50M290 442q-4 28 16 44" stroke={INK} strokeWidth={6} />

        <g transform="rotate(-8 250 370)">
          {/* Skin, pulled a little off the line like a second print pass. */}
          <path d="M176 318C170 402 208 470 262 468C318 466 350 404 342 316C330 260 196 258 176 318Z" fill="#f4bd9b" />
          {/* Ears and an earring. */}
          <path d="M168 352q-24-12-22 14q2 24 27 22M336 344q24-14 24 12q-2 24-27 24" stroke={INK} strokeWidth={5} />
          <circle cx={150} cy={406} r={15} fill="#f2b934" />
          <circle cx={150} cy={406} r={15} stroke={INK} strokeWidth={4} />
          {/* Face. */}
          <path d="M168 316C160 402 198 464 254 464C312 462 344 398 336 310" stroke={INK} strokeWidth={6} />
          {/* Cheeks. */}
          <ellipse cx={196} cy={392} rx={19} ry={13} fill="#ee6f7c" opacity={0.6} />
          <ellipse cx={314} cy={384} rx={17} ry={12} fill="#ee6f7c" opacity={0.6} />
          <path d="M188 383h1M199 379h1M209 386h1M303 376h1M314 372h1" stroke="#8a4a32" strokeWidth={5} />
          {/* Eyes, one mid-wink, behind big round frames. */}
          <path d="M188 308q20-15 44-5M274 300q20-12 40 2" stroke={INK} strokeWidth={6} />
          <circle cx={215} cy={347} r={7} fill={INK} />
          <path d="M282 346q12-14 27-1" stroke={INK} strokeWidth={6} />
          <path d="M210 307c26-2 42 17 40 40c-2 24-22 38-43 36c-23-2-37-20-35-41c2-20 16-33 38-35M292 303c23 0 39 16 38 37c-1 22-19 37-39 36c-22-1-36-17-35-39c1-19 15-34 36-34M249 338q7-10 17-2M172 340l-12-6M330 334l12-6" stroke="#d8462f" strokeWidth={7} />
          {/* Nose and a gap-toothed grin. */}
          <path d="M254 352q0 30-14 40q10 10 26 1" stroke={INK} strokeWidth={5} />
          <path d="M208 408q46 16 94-8q-8 46-48 48q-36-1-46-40Z" fill="#8d2f3c" />
          <path d="M217 413q18 5 33 4v13q-16 3-27-4ZM259 416q18-2 33-9l-7 17q-14 8-26 4Z" fill="#fffdf6" />
          <path d="M231 440q22-14 44-2q-18 14-44 2Z" fill="#ee6f7c" />
          <path d="M208 408q46 16 94-8q-8 46-48 48q-36-1-46-40ZM202 403l10 9M308 394l-10 12" stroke={INK} strokeWidth={5} />
          {/* Hair: a swept fringe, a head scarf and a curly knot. */}
          <path d="M163 340C142 252 196 224 254 226C326 224 366 266 342 342C336 306 326 288 308 274C270 306 214 312 180 298C172 308 168 322 163 340Z" fill="#33244d" />
          <path d="M175 276q72-42 160-6" stroke="#f2b934" strokeWidth={17} />
          <path d="M190 268l5 8M222 256l3 9M258 252v9M294 256l-3 9M320 266l-5 8" stroke="#d8462f" strokeWidth={5} />
        </g>
        <circle cx={292} cy={234} r={34} fill="#33244d" />
        <path d={CURLS} stroke="#33244d" strokeWidth={7} />

        {/* A small bird that has made itself at home. */}
        <g transform="translate(396 494)">
          <path d="M-30 4q0-32 28-34q26 0 28 24l22-4l-18 18q-8 24-34 20q-24-4-26-24Z" fill="#f2b934" stroke={INK} strokeWidth={5} />
          <path d="M-30-6l-18 6l18 8" fill="#d8462f" stroke={INK} strokeWidth={4} />
          <circle cx={-12} cy={-12} r={4.5} fill={INK} />
          <path d="M-2 4q16 14 32-4M-6 28v12M10 28v12" stroke={INK} strokeWidth={4.5} />
        </g>
      </g>
    </Sheet>
  );
}

const TILES: readonly (readonly [number, number, string, number])[] = [
  [48, 252, "#f3efe6", 0], [184, 252, "#f0795f", 0], [320, 252, "#f3efe6", 0],
  [48, 388, "#f0795f", 0], [320, 388, "#86c7b0", 0],
  [48, 524, "#86c7b0", 0], [184, 524, "#f3efe6", 0], [320, 524, "#f0795f", -7],
];

function ShapeSheet() {
  return (
    <Sheet>
      <Mark x={40} y={34} color="#ffffff" />
      <g fill="#fff" fontWeight={800} fontSize={80} letterSpacing={-3}>
        <text x={38} y={140}>
          Come as
        </text>
        <text x={38} y={216}>
          you are.
        </text>
      </g>
      {TILES.map(([x, y, fill, turn]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={112} height={112} rx={14} fill={fill} transform={`rotate(${turn} ${x + 56} ${y + 56})`} />
      ))}
      {/* The one that is not a square. */}
      <g transform="translate(240 444) rotate(10)">
        <path d="M0-90C24-92 30-62 54-54C80-46 96-22 80 2C68 22 88 52 62 68C40 82 20 62-4 74C-32 90-70 76-68 46C-66 24-96 8-84-20C-74-44-48-34-38-58C-30-78-20-88 0-90Z" fill="#f2b934" />
        <path d={`${disc(-22, -12, 8)}${disc(24, -12, 8)}`} fill={INK} />
        <path d="M-24 16q24 26 50 0" fill="none" stroke={INK} strokeWidth={8} strokeLinecap="round" />
      </g>
    </Sheet>
  );
}

/** Four ink passes over one lumpy shape, each a little out of register. */
const DOTS = (() => {
  const random = createRandom("misregister");
  const edge = (angle: number) => 176 + Math.sin(angle * 3 + 0.6) * 17 + Math.cos(angle * 5) * 9;
  return ([
    ["#00a6de", -7, -4],
    ["#e8368f", 8, -2],
    ["#ffd400", 1, 7],
    ["#1d1c24", 3, 1],
  ] as const).map(([color, dx, dy], pass) => {
    let d = "";
    const step = pass === 3 ? 41 : 24;
    for (let row = 0; row * step < 400; row++) {
      for (let column = 0; column * step < 400; column++) {
        const x = column * step - 200 + (row % 2) * (step / 2) + random.range(-4, 4);
        const y = row * step - 200 + random.range(-4, 4);
        const room = edge(Math.atan2(y, x)) - Math.hypot(x, y);
        if (room > 0) d += disc(240 + x + dx, 408 + y + dy, Math.min(pass === 3 ? 5 : 8, 2.2 + room / 10) * random.range(0.7, 1.15));
      }
    }
    return { color, d };
  });
})();

function DotsSheet() {
  return (
    <Sheet>
      <g className="font-serif" fill={INK} fontWeight={700} fontSize={62} letterSpacing={-1}>
        <text x={36} y={92}>
          Bring your
        </text>
        <text x={36} y={156}>
          strange idea.
        </text>
      </g>
      <g style={{ isolation: "isolate" }}>
        {DOTS.map((pass) => (
          <path key={pass.color} d={pass.d} fill={pass.color} style={{ mixBlendMode: "multiply" }} />
        ))}
      </g>
      <g fill="#fffdf6" stroke={INK} strokeWidth={6}>
        <circle cx={197} cy={370} r={36} />
        <circle cx={285} cy={358} r={28} />
      </g>
      <path d={`${disc(206, 376, 14)}${disc(280, 352, 11)}`} fill={INK} />
      <path d="M190 452q54 46 114-10" fill="none" stroke={INK} strokeWidth={9} strokeLinecap="round" />
      <Mark x={36} y={590} color={INK} />
    </Sheet>
  );
}

function CardSheet() {
  return (
    <Sheet>
      <g fill={INK} fontWeight={800} fontSize={76} letterSpacing={-2.5}>
        <text x={36} y={96}>
          Open
        </text>
        <text x={36} y={166}>
          studio
        </text>
        <text x={36} y={236}>
          night.
        </text>
      </g>
      <rect x={32} y={270} width={416} height={334} rx={26} fill="#fbf7ec" />
      <circle cx={68} cy={306} r={9} fill="#e0604c" />
      <circle cx={94} cy={306} r={9} fill="#f2b934" />
      <circle cx={120} cy={306} r={9} fill="#5fae7d" />
      <g fill={INK} fontSize={27} fontWeight={600}>
        <text x={60} y={368}>
          Thu 18 June
        </text>
        <text x={60} y={408}>
          6 pm till late
        </text>
        <text x={60} y={448}>
          4 Larkspur Lane
        </text>
      </g>
      <text x={60} y={502} fontSize={21} fill="#1f5aa8" textDecoration="underline">
        hello@example.com
      </text>
      <Mark x={60} y={548} color={INK} />
    </Sheet>
  );
}

const CAMPAIGN: StreetPoster[] = [
  { id: "odd-ones", label: "Odd ones welcome", content: <PortraitSheet />, background: "#f2eee5" },
  { id: "as-you-are", label: "Come as you are", content: <ShapeSheet />, background: "#2456c9" },
  { id: "strange-idea", label: "Bring your strange idea", content: <DotsSheet />, background: "#f3efe6" },
  { id: "open-studio", label: "Open studio night", content: <CardSheet />, background: "#f2b934" },
];

// ---- Passers-by.

/** World units per figure unit. */
const SCALE = 1.85;
const COATS = ["#d9573f", "#2f7f74", "#6a4f9e", "#c98a2b"];
const PARALLAX = { sky: 0.02, lamp: -0.04, people: -0.08 };
/** Below this width the wall swipes and the layers stay put. */
const NARROW = 640;

/** Fills the ink figures from the line-art kit with flat colour, part by part in drawing order. */
function dress(figure: Figure, kind: "cyclist" | "commuter", coat: string) {
  const parts = Array.from(figure.group.children) as SVGElement[];
  const set = (node: Element | undefined, attributes: Record<string, string | number>) => {
    if (node) for (const key in attributes) node.setAttribute(key, String(attributes[key]));
  };
  const limbOf = (node: Element | undefined, color: string, weight: number) => {
    if (!node) return;
    const [inside, ...sides] = Array.from(node.children);
    set(inside, { fill: color });
    for (const side of sides) set(side, { stroke: color, "stroke-width": weight });
  };
  const flat = (node: Element | undefined, color: string) => set(node, { fill: color, stroke: color });
  const skin = "#b9785a";
  const trousers = "#2e3c66";
  if (kind === "cyclist") {
    const [farArm, farLeg, farPedal, rearWheel, frontWheel, frame, tubes, saddle, cranks, , torso, nearLeg, nearPedal, head, , nearArm] = parts;
    limbOf(farArm, "#9d3f33", 2);
    limbOf(farLeg, "#22294a", 2.4);
    limbOf(nearArm, coat, 2);
    limbOf(nearLeg, trousers, 2.4);
    for (const wheel of [rearWheel, frontWheel]) {
      if (!wheel) continue;
      const [tyre, ...spokes] = Array.from(wheel.children);
      set(tyre, { fill: "none", stroke: "#22242c", "stroke-width": 2.6 });
      for (const spoke of spokes) set(spoke, { stroke: "#7c808c" });
      // The only blur in the scene: turning wheels.
      (wheel as SVGElement).style.filter = "blur(0.5px)";
    }
    set(frame, { fill: "none", stroke: "#1f8f8a", "stroke-width": 2.4 });
    set(tubes, { stroke: "#1f8f8a", "stroke-width": 2.4 });
    for (const node of [saddle, cranks, farPedal, nearPedal]) set(node, { stroke: "#22242c" });
    flat(torso, coat);
    flat(head, skin);
    // A rucksack on the rider's back.
    if (nearLeg) figure.group.insertBefore(el("path", { d: "M-11 62Q-12 50 2 53L-6 71Q-14 72 -11 62Z", fill: "#3a3f4d" }), nearLeg);
  } else {
    const [farArm, farLeg, farFoot, bag, handle, torso, nearLeg, nearFoot, scarf, head, hat, nearArm] = parts;
    limbOf(farArm, "#2c5750", 2);
    limbOf(farLeg, "#22294a", 2.4);
    limbOf(nearLeg, trousers, 2.4);
    limbOf(nearArm, coat, 2);
    limbOf(scarf, "#f2b934", 2);
    for (const foot of [farFoot, nearFoot]) set(foot, { stroke: "#22242c", "stroke-width": 3.2 });
    flat(torso, coat);
    flat(bag, "#8a5a3c");
    set(handle, { stroke: "#8a5a3c" });
    flat(head, skin);
    flat(hat, "#3a3f4d");
  }
  figure.group.insertBefore(el("ellipse", { cx: 0, cy: GROUND + 1, rx: kind === "cyclist" ? 36 : 15, ry: 3, fill: "#1b1420", opacity: 0.22 }), figure.group.firstChild);
}

// ---- The wall.

interface Pasted {
  url: string;
  /** The image it is being pasted over, kept until the paste ends. */
  under?: string;
}

const PERCENT_X = 100 / STREET.width;
const PERCENT_Y = 100 / STREET.height;

/** Panels keep a 3 : 4 sheet and sit centred on the boards. */
function layout(count: number) {
  const { x, y, width, height } = STREET.wall;
  const w = Math.min((height * 3) / 4, width / Math.max(1, count));
  const h = (w * 4) / 3;
  const left = x + (width - w * count) / 2;
  return Array.from({ length: count }, (_, i) => ({ x: left + i * w, y: y + (height - h) / 2, w, h }));
}

/** Content on its 480 × 640 sheet, scaled by CSS to whatever box holds it. */
function Scaled({ children }: { children: ReactNode }) {
  return (
    <div className="absolute inset-0 [container-type:size]">
      <div className="absolute top-0 left-0 h-[640px] w-[480px] origin-top-left [transform:scale(tan(atan2(100cqw,480px)))]">{children}</div>
    </div>
  );
}

function Face({ poster, pasted, onPasted }: { poster: StreetPoster; pasted?: Pasted; onPasted?: () => void }) {
  const reduced = useReducedMotion();
  const paste = { duration: reduced ? 0 : 0.7, ease: ease.inOut };
  return (
    <>
      {pasted?.under ? (
        // A background, not an image element: object URLs never go through an image optimiser.
        <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url("${pasted.under}")` }} />
      ) : (
        <Scaled>{poster.content}</Scaled>
      )}
      {pasted ? (
        <>
          <motion.div
            key={pasted.url}
            data-pasted=""
            className="absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: `url("${pasted.url}")` }}
            initial={onPasted ? { clipPath: "inset(0% 0% 100% 0%)" } : false}
            animate={{ clipPath: "inset(0% 0% 0% 0%)" }}
            transition={paste}
            onAnimationComplete={onPasted}
          />
          {onPasted ? (
            // The wet edge that follows the roller down.
            <motion.div key={`${pasted.url}-edge`} aria-hidden="true" className="absolute inset-0 motion-reduce:hidden" initial={{ y: "0%", opacity: 1 }} animate={{ y: "100%", opacity: 0 }} transition={{ ...paste, opacity: { delay: 0.6, duration: duration.instant } }}>
              <div className="h-[3%] -translate-y-1/2 bg-white/60 blur-[2px]" />
            </motion.div>
          ) : null}
        </>
      ) : null}
    </>
  );
}

const RING = "outline-none focus-visible:shadow-[inset_0_0_0_3px_#fff,inset_0_0_0_6px_#15161c,0_0_0_3px_#fff]";

export function StreetPosterWall({
  posters = CAMPAIGN,
  time,
  traffic = 0.5,
  parallax = true,
  editable = false,
  onPosterChange,
  activeId,
  defaultActiveId = null,
  onActiveChange,
  seed = "street",
  className,
}: StreetPosterWallProps) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [internal, setInternal] = useState<string | null>(defaultActiveId);
  const [images, setImages] = useState<Record<string, Pasted>>({});
  const [message, setMessage] = useState("");
  const reduced = useReducedMotion();
  const requested = activeId === undefined ? internal : activeId;
  const activeIndex = posters.findIndex((poster) => poster.id === requested);
  const active = activeIndex < 0 ? null : posters[activeIndex];
  const openId = active?.id ?? null;
  const panels = layout(posters.length);
  const target = activeIndex < 0 ? null : panels[activeIndex];
  const centerX = target ? target.x + target.w / 2 : null;
  const centerY = target ? target.y + target.h / 2 : null;
  const panelW = target?.w ?? null;

  const rootRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const sizerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const skyRef = useRef<SVGSVGElement>(null);
  const coneRef = useRef<SVGSVGElement>(null);
  const lampRef = useRef<SVGSVGElement>(null);
  const peopleRef = useRef<SVGSVGElement>(null);
  const castRef = useRef<SVGGElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const inputs = useRef(new Map<string, HTMLInputElement>());
  const urls = useRef(new Set<string>());
  const previousOpen = useRef<string | null>(null);
  const zoomed = useRef(false);
  const parallaxOn = useRef(parallax);
  const wakeRef = useRef<() => void>(() => {});

  const setActive = useCallback(
    (next: string | null) => {
      if (activeId === undefined) setInternal(next);
      onActiveChange?.(next);
    },
    [activeId, onActiveChange],
  );

  useEffect(() => {
    zoomed.current = openId !== null;
    parallaxOn.current = parallax;
    wakeRef.current();
  }, [openId, parallax]);

  // Focus moves into the zoomed view, and back to the panel it came from.
  useEffect(() => {
    const was = previousOpen.current;
    previousOpen.current = openId;
    if (openId && openId !== was) closeRef.current?.focus({ preventScroll: true });
    else if (!openId && was) {
      const held = document.activeElement === document.body || rootRef.current?.contains(document.activeElement);
      if (held) buttons.current.get(was)?.focus({ preventScroll: true });
    }
  }, [openId]);

  // The camera: one transform on the whole stage. CSS transitions make it safe to interrupt.
  const flown = useRef(false);
  useEffect(() => {
    const scroller = scrollerRef.current;
    const sizer = sizerRef.current;
    const stage = stageRef.current;
    if (!scroller || !sizer || !stage) return;
    const place = (fly: boolean) => {
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      stage.style.transition = fly && !still ? `transform ${duration.slow * 1.5}s cubic-bezier(${ease.inOut.join(",")})` : "none";
      if (still || centerX === null || centerY === null || panelW === null) {
        stage.style.transform = "translate(0px, 0px) scale(1)";
        return;
      }
      const unit = sizer.clientWidth / STREET.width;
      const vw = scroller.clientWidth;
      const vh = scroller.clientHeight;
      const k = Math.min((vw * 0.96) / (panelW * unit), (vh * 0.96) / (((panelW * 4) / 3) * unit));
      const tx = scroller.scrollLeft + vw / 2 - k * centerX * unit;
      const ty = vh / 2 - k * centerY * unit;
      stage.style.transform = `translate(${tx.toFixed(3)}px, ${ty.toFixed(3)}px) scale(${k.toFixed(3)})`;
    };
    place(flown.current);
    flown.current = true;
    let size = `${scroller.clientWidth}x${scroller.clientHeight}`;
    const observer = new ResizeObserver(() => {
      const next = `${scroller.clientWidth}x${scroller.clientHeight}`;
      if (next === size) return;
      size = next;
      place(false);
    });
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [centerX, centerY, panelW]);

  // Passers-by and parallax share one loop, which rests whenever neither is moving.
  useEffect(() => {
    const root = rootRef.current;
    const cast = castRef.current;
    if (!root || !cast) return;
    const random = createRandom(seed);
    const busyness = Math.min(1, Math.max(0, traffic));
    let actor: { figure: Figure; x: number; direction: 1 | -1; factor: number; age: number } | null = null;
    let timer = 0;
    let count = 0;
    let gap = 0;
    let shift = 0;
    let aim = 0;
    let hovering = false;
    let disposed = false;

    const goal = () => (parallaxOn.current && !zoomed.current && root.clientWidth >= NARROW ? aim : 0);
    const write = () => {
      const half = root.clientWidth / 2;
      for (const [node, factor] of [[skyRef.current, PARALLAX.sky], [coneRef.current, PARALLAX.lamp], [lampRef.current, PARALLAX.lamp], [peopleRef.current, PARALLAX.people]] as const) {
        if (node) node.style.transform = `translateX(${(shift * half * factor).toFixed(3)}px)`;
      }
    };
    const pose = () => {
      if (actor) actor.figure.group.setAttribute("transform", `translate(${actor.x.toFixed(3)} ${(STREET.walkway - GROUND * SCALE).toFixed(3)}) scale(${(actor.direction * SCALE).toFixed(3)} ${SCALE.toFixed(3)})`);
    };

    const schedule = (seconds: number) => {
      if (disposed || timer || actor || busyness <= 0 || loop.reduced()) return;
      timer = window.setTimeout(() => {
        timer = 0;
        const kind = count % 3 === 2 ? "commuter" : "cyclist";
        const direction = count === 0 || random.chance(0.6) ? 1 : -1;
        const coat = count === 0 ? COATS[0] : random.pick(COATS);
        const figure = createFigure(cast, kind, { accent: coat });
        dress(figure, kind, coat);
        count += 1;
        gap = random.range(8, 14) / (busyness * 2);
        actor = { figure, x: direction === 1 ? -90 : STREET.width + 90, direction, factor: kind === "cyclist" ? 0.85 : 1.25, age: 0 };
        figure.step(0, actor.factor, 0);
        pose();
        loop.wake();
      }, seconds * 1000);
    };
    const leave = () => {
      actor?.figure.group.remove();
      actor = null;
    };

    const loop = runSceneLoop({
      host: root,
      isPaused: () => Math.abs(goal() - shift) < 0.002 && (!actor || zoomed.current),
      still: () => {
        window.clearTimeout(timer);
        timer = 0;
        leave();
        shift = 0;
        write();
      },
      tick: (dt) => {
        const to = goal();
        shift += (to - shift) * Math.min(1, dt * 7);
        if (Math.abs(to - shift) < 0.002) shift = to;
        write();
        if (!actor || zoomed.current) return;
        actor.age += dt;
        actor.x += actor.direction * actor.figure.step(dt, actor.factor, actor.factor * 0.1) * SCALE;
        pose();
        if (actor.x > STREET.width + 100 || actor.x < -100) {
          const spent = actor.age;
          leave();
          schedule(Math.max(1, gap - spent));
        }
      },
    });

    const clamp = (value: number) => Math.min(1, Math.max(-1, value));
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const rect = root.getBoundingClientRect();
      hovering = true;
      aim = clamp(((event.clientX - rect.left) / rect.width) * 2 - 1);
      loop.wake();
    };
    const onLeave = () => {
      hovering = false;
      aim = 0;
      loop.wake();
    };
    const onScroll = () => {
      if (hovering) return;
      const rect = root.getBoundingClientRect();
      aim = clamp((rect.top + rect.height / 2 - window.innerHeight / 2) / window.innerHeight);
      loop.wake();
    };
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotion = () => {
      if (!reducedMotion.matches) schedule(1.2);
    };
    root.addEventListener("pointermove", onMove);
    root.addEventListener("pointerleave", onLeave);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", loop.wake);
    reducedMotion.addEventListener("change", onMotion);
    wakeRef.current = loop.wake;
    schedule(1.2);

    return () => {
      disposed = true;
      wakeRef.current = () => {};
      window.clearTimeout(timer);
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", loop.wake);
      reducedMotion.removeEventListener("change", onMotion);
      loop.dispose();
      leave();
    };
  }, [seed, traffic]);

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(""), 4000);
    return () => window.clearTimeout(timer);
  }, [message]);

  useEffect(() => {
    const held = urls.current;
    return () => {
      for (const url of held) URL.revokeObjectURL(url);
      held.clear();
    };
  }, []);

  const revoke = (url: string) => {
    URL.revokeObjectURL(url);
    urls.current.delete(url);
  };

  const paste = (poster: StreetPoster, file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setMessage("That file is not an image, so it was not pasted.");
      return;
    }
    const url = URL.createObjectURL(file);
    urls.current.add(url);
    const current = images[poster.id];
    // A paste that never finished leaves its own underlay behind.
    if (current?.under) revoke(current.under);
    setImages((all) => ({ ...all, [poster.id]: { url, under: current?.url } }));
    setMessage(`Pasted ${file.name} on ${poster.label}.`);
    onPosterChange?.(poster.id, file, url);
  };

  const settle = (posterId: string) => {
    const current = images[posterId];
    if (!current?.under) return;
    revoke(current.under);
    setImages((all) => ({ ...all, [posterId]: { url: current.url } }));
  };

  const onDragOver = (event: DragEvent) => {
    if (!editable || !event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  };

  const onDialogKey = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setActive(null);
    } else if (event.key === "Tab") {
      event.preventDefault();
      closeRef.current?.focus({ preventScroll: true });
    }
  };

  const box = (panel: { x: number; y: number; w: number; h: number }): CSSProperties => ({
    left: `${panel.x * PERCENT_X}%`,
    top: `${panel.y * PERCENT_Y}%`,
    width: `${panel.w * PERCENT_X}%`,
    height: `${panel.h * PERCENT_Y}%`,
  });
  const layer = "pointer-events-none absolute inset-0 size-full overflow-visible";
  const viewBox = `0 0 ${STREET.width} ${STREET.height}`;
  // Blended layers leave the zoomed scene: magnified, Chromium can repeat stray tiles of the picture through them.
  const blendFade = cn("transition-[opacity,visibility] duration-[180ms]", openId && "invisible opacity-0");

  return (
    <div ref={rootRef} data-street-poster-wall="" className={cn("@container relative isolate w-full overflow-hidden rounded-2xl", STREET_TIMES[time ?? "auto"], className)}>
      <div className="relative aspect-[1200/750] w-full [container-type:size] @max-[40rem]:aspect-[4/5]">
        <div ref={scrollerRef} data-scroller="" inert={openId !== null} className="absolute inset-0 overflow-hidden @max-[40rem]:snap-x @max-[40rem]:snap-mandatory @max-[40rem]:overflow-x-auto @max-[40rem]:overscroll-x-contain">
          <div ref={sizerRef} className="relative h-full w-full overflow-clip @max-[40rem]:w-[200cqw]">
            {/* Snap points stay outside the stage, so the camera never moves them. */}
            {panels.map((panel, i) => (
              <div key={posters[i].id} aria-hidden="true" className="pointer-events-none absolute top-0 h-px w-px snap-start [scroll-margin-left:2.5cqw]" style={{ left: `${panel.x * PERCENT_X}%` }} />
            ))}
            <div ref={stageRef} className="absolute inset-0 origin-top-left">
              <svg ref={skyRef} viewBox={viewBox} aria-hidden="true" className={layer}>
                <StreetSky id={id} />
              </svg>
              <svg viewBox={viewBox} aria-hidden="true" className={layer}>
                <StreetGround />
              </svg>
              <ul aria-label="Posters on the hoarding">
                {posters.map((poster, i) => (
                  <li
                    key={poster.id}
                    data-poster-id={poster.id}
                    className="group absolute [--lift:0%] hover:[--lift:9%] motion-reduce:hover:[--lift:0%]"
                    style={box(panels[i])}
                    onDragOver={onDragOver}
                    onDrop={(event) => {
                      if (!editable) return;
                      event.preventDefault();
                      paste(poster, event.dataTransfer.files[0]);
                    }}
                  >
                    <div
                      inert
                      className="absolute inset-0 overflow-hidden text-[#15161c] transition-[clip-path,filter] duration-[280ms] ease-out [clip-path:polygon(0_0,100%_0,100%_calc(100%-var(--lift)*0.75),calc(100%-var(--lift))_100%,0_100%)] group-hover:brightness-108"
                      style={{ background: poster.background ?? "#f3efe6" }}
                    >
                      <Face poster={poster} pasted={images[poster.id]} onPasted={() => settle(poster.id)} />
                    </div>
                    {/* The back of the lifted corner. */}
                    <span
                      aria-hidden="true"
                      className="absolute right-0 bottom-0 h-[6.75%] w-[9%] origin-bottom-right scale-0 bg-[#e9e2d2] drop-shadow-md transition-transform duration-[280ms] ease-out [clip-path:polygon(0_0,100%_0,0_100%)] group-hover:scale-100 motion-reduce:hidden"
                    />
                    <button
                      type="button"
                      ref={(node) => {
                        if (node) buttons.current.set(poster.id, node);
                        else buttons.current.delete(poster.id);
                      }}
                      aria-label={`View poster: ${poster.label}`}
                      aria-haspopup="dialog"
                      onClick={() => setActive(poster.id)}
                      className={cn("absolute inset-0 z-20 cursor-zoom-in", RING)}
                    />
                    {editable ? (
                      <>
                        <button
                          type="button"
                          aria-label={`Paste an image on ${poster.label}`}
                          onClick={() => inputs.current.get(poster.id)?.click()}
                          className="absolute bottom-2 left-2 z-20 grid size-11 cursor-pointer place-items-center rounded-full bg-white/95 text-[#15161c] shadow-md ring-1 ring-black/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15161c]"
                        >
                          <ImagePlus aria-hidden="true" className="size-5" />
                        </button>
                        <input
                          type="file"
                          accept="image/*"
                          hidden
                          ref={(node) => {
                            if (node) inputs.current.set(poster.id, node);
                            else inputs.current.delete(poster.id);
                          }}
                          onChange={(event) => {
                            paste(poster, event.currentTarget.files?.[0]);
                            event.currentTarget.value = "";
                          }}
                        />
                      </>
                    ) : null}
                  </li>
                ))}
              </ul>
              <svg viewBox={viewBox} aria-hidden="true" className={cn(layer, "z-10")}>
                <StreetWallFinish seams={panels.flatMap((panel, i) => (i ? [panel.x] : []))} id={id} />
              </svg>
              {/* Paper grain over boards and posters alike. */}
              <div aria-hidden="true" className={cn("pointer-events-none absolute z-10 mix-blend-overlay", blendFade)} style={{ ...box({ x: STREET.wall.x, y: STREET.wall.y, w: STREET.wall.width, h: STREET.wall.height }), backgroundImage: `url("${paperGrain({ seed: "hoarding", opacity: 0.35 })}")` }} />
              <svg ref={coneRef} viewBox={viewBox} aria-hidden="true" className={cn(layer, "z-10 mix-blend-screen", blendFade)}>
                <StreetCone id={id} />
              </svg>
              <svg
                ref={peopleRef}
                viewBox={viewBox}
                aria-hidden="true"
                data-people=""
                className={cn(layer, "z-30 transition-opacity duration-[180ms]", openId && "opacity-0")}
                style={{ color: INK, filter: "brightness(calc(1 - var(--tint-o) * 0.7))", "--la-paper": "#f3efe6" } as CSSProperties}
              >
                <g ref={castRef} />
              </svg>
              <svg ref={lampRef} viewBox={viewBox} aria-hidden="true" className={cn(layer, "z-40")}>
                <StreetLamp id={id} />
              </svg>
            </div>
          </div>
        </div>

        <AnimatePresence>
          {active ? (
            <motion.div
              key="zoom"
              role="dialog"
              aria-label={active.label}
              data-zoom=""
              onKeyDown={onDialogKey}
              className="absolute inset-0 z-50"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: duration.quick } }}
              transition={{ duration: duration.quick, delay: reduced ? 0 : duration.slow * 1.3 }}
            >
              <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => setActive(null)} className="absolute inset-0 cursor-zoom-out bg-black/35 motion-reduce:bg-black/75" />
              <div className="pointer-events-none absolute top-1/2 left-1/2 aspect-[3/4] w-[min(96cqw,72cqh)] -translate-x-1/2 -translate-y-1/2 overflow-hidden text-[#15161c] shadow-2xl" style={{ background: active.background ?? "#f3efe6" }}>
                <Face poster={active} pasted={images[active.id] ? { url: images[active.id].url } : undefined} />
              </div>
              <button
                ref={closeRef}
                type="button"
                aria-label="Close poster"
                onClick={() => setActive(null)}
                className="absolute top-3 right-3 grid size-11 cursor-pointer place-items-center rounded-full bg-white text-[#15161c] shadow-lg ring-1 ring-black/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <p role="status" className={cn("pointer-events-none absolute bottom-3 left-1/2 z-50 w-max max-w-[90%] -translate-x-1/2 rounded-full bg-[#15161c]/90 px-4 py-2 text-center text-sm text-white", !message.startsWith("That") && "sr-only")}>
          {message}
        </p>
      </div>
    </div>
  );
}
