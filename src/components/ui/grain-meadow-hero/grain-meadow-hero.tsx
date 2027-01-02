"use client";

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEventHandler,
  type ReactNode,
} from "react";
import {
  Bell,
  ChevronLeft,
  Cloud,
  Flower2,
  Leaf,
  Menu,
  Plus,
  Search,
  Share,
  SlidersHorizontal,
  Sprout,
  Sun,
  TreePine,
} from "lucide-react";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from "motion/react";
import {
  getMeadowLayers,
  MEADOW_SCENES,
  type MeadowLayer,
  type MeadowSceneId,
  type MeadowTime,
} from "@/lib/meadow";
import { duration, ease, spring } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** One tumbling icon tile displayed inside a headline word. */
export interface TumbleTileItem {
  /** Stable key for the tile. */
  id: string;
  /** Icon drawing shown inside the tile. */
  icon: ReactNode;
  /** Background color of the tile as a CSS color. */
  color: string;
  /** Optional accessible hint if rendered outside a decorative headline slot. */
  label?: string;
}

/** Props for the inline tumbling icon tiles part. */
export interface TumbleTilesProps {
  /** Three overlapping icon tiles that drop in, lift on hover, and spring back after drag. */
  tiles?: readonly TumbleTileItem[];
  /** Extra classes for the inline tile group wrapper. */
  className?: string;
}

/** A button or link rendered in the hero bar or header. */
export interface GrainMeadowAction {
  /** Visible button label. */
  label: string;
  /** Renders an anchor when provided, otherwise a button. */
  href?: string;
  /** Click handler for buttons or links. */
  onClick?: MouseEventHandler<HTMLElement>;
}

/** One navigation link in the top hero bar. */
export interface GrainMeadowLink {
  /** Visible link label. */
  label: string;
  /** Destination href. */
  href: string;
}

/** Navigation bar rendered across the upper painted sky. */
export interface GrainMeadowNav {
  /** Brand mark or wordmark placed at the start of the row. */
  brand: ReactNode;
  /** Page links centered on desktop and collapsed into a menu on narrow screens. */
  links?: readonly GrainMeadowLink[];
  /** Optional primary action placed at the end of the navigation row. */
  action?: GrainMeadowAction;
  /** Accessible name for the navigation landmark. @default "Main" */
  label?: string;
}

/** Props for the Grain Meadow Hero component. */
export interface GrainMeadowHeroProps {
  /** Which of the six painted storybook landscapes to display. @default "meadow" */
  scene?: MeadowSceneId;
  /** Time-of-day color state (`"meadow"` swaps painted morning, noon and evening layers). @default "noon" */
  time?: MeadowTime;
  /** Headline rendered in crisp white over the sky. Defaults to a two-line headline with `TumbleTiles`. */
  title?: ReactNode;
  /** Icon tiles used inside the default headline (or pass `<TumbleTiles />` directly inside `title`). */
  tiles?: readonly TumbleTileItem[];
  /** Optional top navigation bar over the sky. */
  nav?: GrainMeadowNav;
  /** Optional primary action button shown in the nav bar or beneath the headline. */
  action?: GrainMeadowAction;
  /** Product window node standing at the hills and extending past the bottom edge. Defaults to a Fernwick planner window. */
  window?: ReactNode;
  /** Enables pointer-driven depth parallax across the painted layers (2 to 14 px). @default true */
  parallax?: boolean;
  /** Extra classes for the outer hero section. */
  className?: string;
}

/* ---------------------------------------------------------------------------- defaults */

function SeedNetworkIcon() {
  return (
    <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-[62%]" aria-hidden="true">
      <circle cx="8" cy="9" r="2.2" />
      <circle cx="19.5" cy="7.5" r="2.2" />
      <circle cx="14.5" cy="14.5" r="2.6" />
      <circle cx="8.5" cy="19.5" r="2.1" />
      <circle cx="20" cy="19" r="2.2" />
      <path d="M10 10.2 12.6 12.8M17.8 9.2 16.2 12.4M12.6 16.2 10.2 18M16.5 16.2 18.2 17.6" />
    </svg>
  );
}

function SunDomeIcon() {
  return (
    <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-[62%]" aria-hidden="true">
      <circle cx="14" cy="16" r="5.5" />
      <path d="M9.5 17.5c2.4-2.2 6.6-2.2 9 0M14 5.5v2.4M7.2 8.2l1.7 1.7M20.8 8.2l-1.7 1.7M5 15h2.2M20.8 15H23" />
    </svg>
  );
}

function BlossomBuddyIcon() {
  return (
    <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-[62%]" aria-hidden="true">
      <circle cx="14" cy="14.5" r="6.5" />
      <path d="M11.2 8.6C11.8 6.4 13.4 5.6 14 5.6c.6 0 2.2.8 2.8 3" />
      <circle cx="11.6" cy="14" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="16.4" cy="14" r="0.9" fill="currentColor" stroke="none" />
      <path d="M11.8 17.2c1.2 1 3.2 1 4.4 0M5.8 14.5h1.7M20.5 14.5h1.7" />
    </svg>
  );
}

const DEFAULT_TILES: readonly TumbleTileItem[] = [
  { id: "sprout", icon: <SeedNetworkIcon />, color: "#ef7f1a", label: "Sprouts" },
  { id: "sun", icon: <SunDomeIcon />, color: "#2d6be8", label: "Sunlight" },
  { id: "bloom", icon: <BlossomBuddyIcon />, color: "#ec6892", label: "Blossoms" },
];

const TILE_REST_ROTATION = [-5, -18, 9] as const;
const TILE_REST_Y = [2, 5, 1] as const;

/* ---------------------------------------------------------------------------- TumbleTiles */

interface SingleTileProps {
  tile: TumbleTileItem;
  index: number;
  reduceMotion: boolean;
  isFront: boolean;
  onBringFront: (id: string) => void;
}

function SingleTumbleTile({ tile, index, reduceMotion, isFront, onBringFront }: SingleTileProps) {
  const [hovered, setHovered] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [settled, setSettled] = useState(false);
  const restRotate = TILE_REST_ROTATION[index % TILE_REST_ROTATION.length];
  const restY = TILE_REST_Y[index % TILE_REST_Y.length];

  return (
    <motion.span
      data-tumble-tile={tile.id}
      drag={!reduceMotion}
      dragSnapToOrigin
      dragElastic={0.42}
      dragMomentum={false}
      dragTransition={{ bounceStiffness: 340, bounceDamping: 20 }}
      initial={reduceMotion ? { opacity: 1, y: restY, rotate: restRotate } : { opacity: 0, y: -38, rotate: restRotate - 22, scale: 0.8 }}
      animate={{
        opacity: 1,
        y: hovered && !dragging ? restY - 4 : restY,
        rotate: hovered && !dragging ? restRotate * 0.35 : restRotate,
        scale: dragging ? 1.1 : hovered ? 1.09 : 1,
      }}
      transition={
        reduceMotion
          ? { duration: duration.instant }
          : {
              ...spring.bouncy,
              delay: settled || dragging || hovered ? 0 : 0.14 + index * 0.08,
            }
      }
      onAnimationComplete={() => {
        if (!settled) setSettled(true);
      }}
      onHoverStart={() => {
        setHovered(true);
        onBringFront(tile.id);
      }}
      onHoverEnd={() => setHovered(false)}
      onDragStart={() => {
        setDragging(true);
        onBringFront(tile.id);
      }}
      onDragEnd={() => setDragging(false)}
      style={{
        backgroundColor: tile.color,
        zIndex: dragging ? 40 : isFront ? 30 : 10 + index,
      }}
      className={cn(
        "relative inline-flex size-[1.04em] shrink-0 touch-none items-center justify-center rounded-[0.26em] text-white select-none",
        "border border-white/30 shadow-[0_6px_16px_rgba(8,36,68,0.28),inset_0_1px_0_rgba(255,255,255,0.42)]",
        "cursor-grab active:cursor-grabbing",
        index > 0 && "-ml-[0.14em]",
      )}
    >
      <motion.span
        className="inline-flex size-full items-center justify-center"
        animate={
          !reduceMotion && (hovered || dragging)
            ? { rotate: [0, -10, 10, -4, 0], scale: [1, 1.12, 1.06, 1] }
            : { rotate: 0, scale: 1 }
        }
        transition={{ duration: 0.45, ease: ease.out }}
      >
        {tile.icon}
      </motion.span>
    </motion.span>
  );
}

/**
 * Three overlapping tactile icon tiles that sit inline inside a headline as a visual word.
 * Decorative (`aria-hidden`) so assistive technology reads the surrounding sentence uninterrupted.
 */
export function TumbleTiles({ tiles = DEFAULT_TILES, className }: TumbleTilesProps) {
  const reduceMotion = Boolean(useReducedMotion());
  const [frontId, setFrontId] = useState<string | null>(null);
  const list = tiles.slice(0, 4);

  if (list.length === 0) return null;

  return (
    <span
      aria-hidden="true"
      className={cn(
        "mx-[0.18em] inline-flex items-center align-[-0.18em]",
        className,
      )}
    >
      {list.map((tile, index) => (
        <SingleTumbleTile
          key={tile.id}
          tile={tile}
          index={index}
          reduceMotion={reduceMotion}
          isFront={frontId === tile.id}
          onBringFront={setFrontId}
        />
      ))}
    </span>
  );
}

/* ---------------------------------------------------------------------------- default planner window */

interface BedItem {
  id: string;
  name: string;
  swatch: string;
  keeper: string;
  status: string;
  statusBg: string;
  statusText: string;
  soil: string;
  soilBg: string;
  soilText: string;
  sowDate: string;
  notes: string;
  rows: readonly [string, string, string];
}

const DEFAULT_BEDS: readonly BedItem[] = [
  {
    id: "south-meadow",
    name: "South Meadow Border",
    swatch: "#34d399",
    keeper: "Maren Lind",
    status: "Ready to sow",
    statusBg: "#fde8e8",
    statusText: "#9b1c1c",
    soil: "Loam & leaf mold",
    soilBg: "#e3f7d8",
    soilText: "#235c1a",
    sowDate: "April 8",
    notes: "Full sun from nine until dusk; sheltered by the low stone wall.",
    rows: ["Yarrow & chamomile", "Golden poppies", "Sweet alyssum edge"],
  },
  {
    id: "cold-frame",
    name: "Cold Frame Herbs",
    swatch: "#818cf8",
    keeper: "Tomas Solberg",
    status: "Hardening off",
    statusBg: "#e8edff",
    statusText: "#25399c",
    soil: "Sandy compost",
    soilBg: "#e0f4fa",
    soilText: "#0f5268",
    sowDate: "March 24",
    notes: "Vent lid open two inches after ten each clear morning.",
    rows: ["Lemon thyme", "French tarragon", "Flat-leaf parsley"],
  },
  {
    id: "orchard-terrace",
    name: "Orchard Terraces",
    swatch: "#f9a8d4",
    keeper: "Nadia Vermeer",
    status: "Budding",
    statusBg: "#fce7f3",
    statusText: "#8f1d53",
    soil: "Mulched clay",
    soilBg: "#fef3c7",
    soilText: "#7c470b",
    sowDate: "April 15",
    notes: "Underplant the young pear row with clover and calendula.",
    rows: ["White clover cover", "Calendula drift", "Wild chives"],
  },
  {
    id: "pollinator-strip",
    name: "Pollinator Strip",
    swatch: "#fde047",
    keeper: "Bram Albers",
    status: "Seed packets set",
    statusBg: "#fef3c7",
    statusText: "#78440a",
    soil: "Light meadow turf",
    soilBg: "#e3f7d8",
    soilText: "#235c1a",
    sowDate: "April 21",
    notes: "Leave the east strip unmown through late July for native bees.",
    rows: ["Blue borage", "Cosmos mix", "Crimson clover"],
  },
];

const SIDEBAR_ITEMS = [
  { id: "overview", label: "Overview", icon: Sun },
  { id: "beds", label: "Beds", icon: Sprout, active: true },
  { id: "seasons", label: "Seasons", icon: Flower2 },
  { id: "seedlings", label: "Seedlings", icon: Leaf },
  { id: "orchard", label: "Orchard", icon: TreePine },
] as const;

/** Default Fernwick garden planner window rendered in real DOM inside the hero frame. */
function DefaultFernwickWindow() {
  const [selectedId, setSelectedId] = useState<string>(DEFAULT_BEDS[0].id);
  const [shared, setShared] = useState(false);
  const active = DEFAULT_BEDS.find((bed) => bed.id === selectedId) ?? DEFAULT_BEDS[0];

  return (
    <div className="min-w-[38rem] bg-white text-[#141b24]">
      {/* Browser chrome */}
      <div className="flex items-center justify-between border-b border-[#edf0f5] px-4 py-2.5">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="size-2.5 rounded-full bg-[#f46b5d]" />
            <span className="size-2.5 rounded-full bg-[#f5bd4f]" />
            <span className="size-2.5 rounded-full bg-[#57c253]" />
          </div>
          <ChevronLeft className="size-3.5 text-[#64748b]" aria-hidden="true" />
        </div>
        <div className="rounded-md bg-[#f1f3f8] px-10 py-1 text-[11px] font-medium text-[#475569]">
          fernwick.example
        </div>
        <div className="flex items-center gap-3 text-[#64748b]" aria-hidden="true">
          <Cloud className="size-3.5" />
          <Share className="size-3.5" />
          <Plus className="size-3.5" />
        </div>
      </div>

      {/* App workspace */}
      <div className="grid grid-cols-[11rem_1fr]">
        {/* Sidebar */}
        <div className="border-r border-[#edf0f5] bg-[#fafbfd] p-3">
          <div className="mb-4 flex items-center gap-2 px-2 py-1 text-xs font-semibold text-[#141b24]">
            <Leaf className="size-3.5 text-[#1f7a4c]" aria-hidden="true" />
            <span className="font-serif tracking-tight">Fernwick</span>
          </div>
          <ul className="space-y-1 text-xs">
            {SIDEBAR_ITEMS.map((item) => {
              const Icon = item.icon;
              const isCurrent = "active" in item && item.active;
              return (
                <li key={item.id}>
                  <span
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg px-2.5 py-2 font-medium",
                      isCurrent
                        ? "bg-[#ecefff] text-[#2838a8]"
                        : "text-[#525f73]",
                    )}
                  >
                    <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Main planner canvas */}
        <div className="bg-[#f7f8fc]">
          <div className="flex items-center justify-between border-b border-[#edf0f5] bg-white px-5 py-3.5">
            <div>
              <p className="text-sm font-semibold tracking-tight text-[#141b24]">
                Hello Maren
              </p>
              <p className="text-[11px] text-[#525f73]">Good morning · Spring planting</p>
            </div>
            <div className="flex items-center gap-3 text-[#475569]">
              <Sun className="size-4" aria-hidden="true" />
              <Bell className="size-4" aria-hidden="true" />
              <span className="inline-flex items-center gap-2 text-xs font-medium text-[#1e293b]">
                <span className="inline-flex size-6 items-center justify-center rounded-full bg-[#e2e8f0] text-[10px] font-semibold text-[#334155]">
                  ML
                </span>
                <span>Maren L.</span>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-[13.5rem_1fr] gap-4 p-4">
            {/* Left bed selector */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <div className="flex flex-1 items-center gap-2 rounded-lg border border-[#e2e8f0] bg-white px-2.5 py-2 text-xs text-[#64748b]">
                  <Search className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Search beds</span>
                </div>
                <span
                  aria-hidden="true"
                  className="inline-flex size-8 items-center justify-center rounded-lg border border-[#e2e8f0] bg-white text-[#475569]"
                >
                  <SlidersHorizontal className="size-3.5" />
                </span>
              </div>

              <div className="rounded-xl border border-[#eaedf3] bg-white p-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                <p className="mb-2 px-1 text-[11px] font-medium text-[#525f73]">
                  Recent Beds
                </p>
                <div role="group" aria-label="Garden beds" className="space-y-1">
                  {DEFAULT_BEDS.map((bed) => {
                    const isSelected = bed.id === active.id;
                    return (
                      <button
                        key={bed.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => {
                          setSelectedId(bed.id);
                          setShared(false);
                        }}
                        className={cn(
                          "flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-xs transition-colors",
                          "outline-none focus-visible:ring-2 focus-visible:ring-[#2845d6]",
                          isSelected
                            ? "bg-[#eef0fb] font-semibold text-[#141b24]"
                            : "font-medium text-[#475569] hover:bg-[#f4f6fa]",
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className="size-5 shrink-0 rounded-md"
                          style={{ backgroundColor: bed.swatch }}
                        />
                        <span className="truncate">{bed.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right bed detail card */}
            <div className="rounded-xl border border-[#eaedf3] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
                <h2 className="text-sm font-semibold tracking-tight text-[#141b24]">
                  {active.name}
                </h2>
                <button
                  type="button"
                  onClick={() => setShared((prev) => !prev)}
                  className={cn(
                    "inline-flex min-h-10 cursor-pointer items-center rounded-lg px-3.5 text-xs font-medium text-white transition-colors",
                    "outline-none focus-visible:ring-2 focus-visible:ring-[#2845d6] focus-visible:ring-offset-2 focus-visible:ring-offset-white",
                    shared ? "bg-[#157347] hover:bg-[#12623c]" : "bg-[#2845d6] hover:bg-[#1f39ba]",
                  )}
                >
                  {shared ? "Plan link copied" : "Share the plan"}
                </button>
              </div>

              <div className="grid grid-cols-[1fr_9.5rem] gap-4">
                <dl className="space-y-3 text-xs">
                  <div className="grid grid-cols-[5.5rem_1fr] items-center gap-2">
                    <dt className="text-[#525f73]">Keeper</dt>
                    <dd className="font-medium text-[#141b24]">{active.keeper}</dd>
                  </div>
                  <div className="grid grid-cols-[5.5rem_1fr] items-center gap-2">
                    <dt className="text-[#525f73]">Status</dt>
                    <dd>
                      <span
                        className="inline-block rounded-md px-2 py-0.5 text-[11px] font-medium"
                        style={{ backgroundColor: active.statusBg, color: active.statusText }}
                      >
                        {active.status}
                      </span>
                    </dd>
                  </div>
                  <div className="grid grid-cols-[5.5rem_1fr] items-center gap-2">
                    <dt className="text-[#525f73]">Soil bed</dt>
                    <dd>
                      <span
                        className="inline-block rounded-md px-2 py-0.5 text-[11px] font-medium"
                        style={{ backgroundColor: active.soilBg, color: active.soilText }}
                      >
                        {active.soil}
                      </span>
                    </dd>
                  </div>
                  <div className="grid grid-cols-[5.5rem_1fr] items-center gap-2">
                    <dt className="text-[#525f73]">Sow date</dt>
                    <dd className="font-medium text-[#141b24]">{active.sowDate}</dd>
                  </div>
                </dl>

                {/* Bed planting rows preview */}
                <div className="rounded-lg border border-[#edf0f5] bg-[#f8f9fc] p-3">
                  <p className="mb-2 text-[10px] font-semibold tracking-wider text-[#525f73] uppercase">
                    Planting rows
                  </p>
                  <ul className="space-y-1.5 text-[11px] text-[#334155]">
                    {active.rows.map((row) => (
                      <li key={row} className="flex items-center gap-1.5">
                        <span
                          aria-hidden="true"
                          className="size-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: active.swatch }}
                        />
                        <span className="truncate">{row}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2.5 text-[10px] leading-relaxed text-[#525f73]">
                    {active.notes}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------------- nav bar */

const SKY_FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0c6ca8]";

function SkyAction({ action, className }: { action: GrainMeadowAction; className?: string }) {
  const classes = cn(
    "inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-white px-4 text-sm font-semibold text-[#0d5e94] shadow-[0_2px_10px_rgba(7,46,84,0.16)] transition-colors hover:bg-[#f4faff]",
    SKY_FOCUS,
    className,
  );
  return action.href !== undefined ? (
    <a href={action.href} onClick={action.onClick} className={classes}>
      {action.label}
    </a>
  ) : (
    <button type="button" onClick={action.onClick} className={classes}>
      {action.label}
    </button>
  );
}

function HeroNavBar({ nav, trailingAction }: { nav: GrainMeadowNav; trailingAction?: GrainMeadowAction }) {
  const links = nav.links ?? [];
  const cta = nav.action ?? trailingAction;
  const closeOnEscape = (event: KeyboardEvent<HTMLDetailsElement>) => {
    if (event.key !== "Escape" || !event.currentTarget.open) return;
    event.currentTarget.open = false;
    event.currentTarget.querySelector("summary")?.focus();
  };

  return (
    <nav
      aria-label={nav.label ?? "Main"}
      className="relative z-30 mx-auto flex min-h-16 w-full max-w-[78rem] items-center justify-between gap-3 px-4 pt-3 @[48rem]:min-h-[4.5rem] @[48rem]:px-10 @[48rem]:pt-4"
    >
      <div className="flex min-w-0 flex-1 items-center text-base font-semibold text-white [text-shadow:0_1px_10px_rgba(7,44,78,0.22)]">
        {nav.brand}
      </div>

      {links.length > 0 ? (
        <ul className="hidden items-center gap-1 @[48rem]:flex">
          {links.map((item) => (
            <li key={item.label}>
              <a
                href={item.href}
                className={cn(
                  "inline-flex min-h-11 items-center rounded-lg px-3.5 text-sm font-medium text-white/95 transition-colors hover:bg-white/12 hover:text-white [text-shadow:0_1px_3px_rgba(7,44,78,0.4),0_1px_14px_rgba(7,44,78,0.55)]",
                  SKY_FOCUS,
                )}
              >
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="flex flex-1 items-center justify-end gap-2">
        {cta ? <SkyAction action={cta} /> : null}
        {links.length > 0 ? (
          <details className="relative @[48rem]:hidden" onKeyDown={closeOnEscape}>
            <summary
              className={cn(
                "flex size-11 cursor-pointer list-none items-center justify-center rounded-lg border border-white/40 bg-white/16 text-white backdrop-blur-sm [&::-webkit-details-marker]:hidden",
                SKY_FOCUS,
              )}
            >
              <Menu className="size-5" aria-hidden="true" />
              <span className="sr-only">Menu</span>
            </summary>
            <ul className="absolute right-0 top-full mt-2 min-w-44 rounded-xl border border-[#e2e8f0] bg-white p-1.5 text-[#141b24] shadow-lg">
              {links.map((item) => (
                <li key={item.label}>
                  <a
                    href={item.href}
                    className="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-[#1e293b] outline-none hover:bg-[#f1f5f9] focus-visible:ring-2 focus-visible:ring-[#2845d6]"
                    onClick={(event) => {
                      const details = event.currentTarget.closest("details");
                      if (details) details.open = false;
                    }}
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </div>
    </nav>
  );
}

/* ---------------------------------------------------------------------------- scene atmosphere */

/** Subtle lighting wash applied when changing `time` on scenes that do not have separate time-of-day WebP sets. */
const FALLBACK_TIME_WASH: Record<MeadowTime, string | null> = {
  noon: null,
  morning: "linear-gradient(to bottom, rgba(214, 245, 240, 0.14) 0%, rgba(255, 236, 188, 0.12) 60%, rgba(240, 224, 178, 0.08) 100%)",
  evening: "linear-gradient(to bottom, rgba(24, 30, 82, 0.28) 0%, rgba(164, 78, 96, 0.18) 54%, rgba(226, 128, 48, 0.16) 100%)",
};

/* ---------------------------------------------------------------------------- GrainMeadowHero */

/**
 * Painted storybook hero with layered gouache landscapes, cloud drift, meadow wind band, pointer
 * parallax, tumbling draggable headline tiles, and a product window slot that tips upright on scroll.
 */
export function GrainMeadowHero({
  scene = "meadow",
  time = "noon",
  title,
  tiles,
  nav,
  action,
  window: windowSlot,
  parallax = true,
  className,
}: GrainMeadowHeroProps) {
  const heroRef = useRef<HTMLElement>(null);
  const reduceMotion = Boolean(useReducedMotion());
  const [introDone, setIntroDone] = useState(false);

  const sceneMeta = MEADOW_SCENES[scene] ?? MEADOW_SCENES.meadow;
  const layers: readonly MeadowLayer[] = getMeadowLayers(scene, time);
  const hasDedicatedTime = Boolean(sceneMeta.times?.[time]);
  const fallbackWash = hasDedicatedTime ? null : FALLBACK_TIME_WASH[time];
  const layerGroupKey = hasDedicatedTime ? `${scene}-${time}` : scene;

  // Product window tips up smoothly from 6 deg to flat 0 deg on scroll.
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ["start end", "center center"],
  });
  const rawRotateX = useTransform(scrollYProgress, [0, 0.72, 1], [6, 1.5, 0]);

  // Single rAF loop driving pointer parallax (2-14 px), 90 s cloud drift, and 8 s meadow wind band.
  // Pauses automatically when offscreen, when tab is hidden, or under prefers-reduced-motion.
  useEffect(() => {
    const root = heroRef.current;
    if (!root) return;

    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    let visible = true;
    let frame = 0;
    let lastTs = 0;
    let elapsed = 0;
    let curX = 0;
    let curY = 0;
    let targetX = 0;
    let targetY = 0;

    const resetTransforms = () => {
      root.querySelectorAll<HTMLElement>("[data-meadow-parallax]").forEach((el) => {
        el.style.transform = "translate3d(0px, 0px, 0)";
      });
      root.querySelectorAll<HTMLElement>("[data-meadow-cloud]").forEach((el) => {
        el.style.transform = "translate3d(0%, 0%, 0) scale(1, 1)";
      });
      root.querySelectorAll<HTMLElement>("[data-meadow-wind]").forEach((wind) => {
        wind.style.opacity = "0";
        wind.style.transform = "translate3d(-120%, 0, 0)";
      });
    };

    const tick = (ts: number) => {
      frame = 0;
      if (!visible || document.hidden || reduceQuery.matches) return;

      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0;
      lastTs = ts;
      elapsed += dt;

      // Smooth damped pointer interpolation
      const damp = 1 - Math.exp(-dt * 7.5);
      curX += (targetX - curX) * damp;
      curY += (targetY - curY) * damp;

      // 1. Pointer parallax across depth layers (2 px far -> 14 px near)
      if (parallax) {
        root.querySelectorAll<HTMLElement>("[data-meadow-parallax]").forEach((el) => {
          const depth = Number(el.dataset.meadowParallax ?? 0);
          const reach = 2 + depth * 12;
          const dx = (curX * reach).toFixed(2);
          const dy = (curY * reach * 0.55).toFixed(2);
          el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
        });
      }

      // 2. Cloud crosses the sky over 90 s with a subtle organic shape change
      const cloudPhase = (elapsed % 90) / 90;
      const cloudX = Math.sin(cloudPhase * Math.PI * 2) * 14;
      const cloudY = Math.sin(cloudPhase * Math.PI * 4) * 1.1;
      const cloudSx = 1 + Math.sin(cloudPhase * Math.PI * 6) * 0.032;
      const cloudSy = 1 - Math.sin(cloudPhase * Math.PI * 6) * 0.02;
      root.querySelectorAll<HTMLElement>("[data-meadow-cloud]").forEach((el) => {
        el.style.transform = `translate3d(${cloudX.toFixed(2)}%, ${cloudY.toFixed(2)}%, 0) scale(${cloudSx.toFixed(4)}, ${cloudSy.toFixed(4)})`;
      });

      // 3. Wind band sweeps through the meadow field every 8 s (~2.6 s gust duration)
      const winds = root.querySelectorAll<HTMLElement>("[data-meadow-wind]");
      if (winds.length > 0) {
        const cycle = elapsed % 8;
        const gustDuration = 2.6;
        if (cycle < gustDuration) {
          const p = cycle / gustDuration;
          const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
          const travel = -45 + eased * 185;
          const alpha = Math.sin(p * Math.PI) * 0.42;
          const transform = `translate3d(${travel.toFixed(2)}%, 0, 0) skewX(-18deg)`;
          const opacity = alpha.toFixed(3);
          winds.forEach((wind) => {
            wind.style.transform = transform;
            wind.style.opacity = opacity;
          });
        } else {
          winds.forEach((wind) => {
            wind.style.opacity = "0";
          });
        }
      }

      frame = requestAnimationFrame(tick);
    };

    const sync = () => {
      if (reduceQuery.matches) {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        lastTs = 0;
        resetTransforms();
        return;
      }
      if (visible && !document.hidden) {
        if (!frame) {
          lastTs = 0;
          frame = requestAnimationFrame(tick);
        }
      } else if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
        lastTs = 0;
      }
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        sync();
      },
      { threshold: 0.02 },
    );
    observer.observe(root);

    const onPointerMove = (event: PointerEvent) => {
      if (!parallax || event.pointerType !== "mouse" || !finePointer.matches || reduceQuery.matches) return;
      const rect = root.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      targetX = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width) * 2 - 1));
      targetY = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height) * 2 - 1));
    };

    const onPointerLeave = () => {
      targetX = 0;
      targetY = 0;
    };

    root.addEventListener("pointermove", onPointerMove, { passive: true });
    root.addEventListener("pointerleave", onPointerLeave);
    document.addEventListener("visibilitychange", sync);
    reduceQuery.addEventListener("change", sync);
    sync();

    return () => {
      if (frame) cancelAnimationFrame(frame);
      observer.disconnect();
      root.removeEventListener("pointermove", onPointerMove);
      root.removeEventListener("pointerleave", onPointerLeave);
      document.removeEventListener("visibilitychange", sync);
      reduceQuery.removeEventListener("change", sync);
      resetTransforms();
    };
  }, [parallax]);

  const navUsesAction = Boolean(nav && !nav.action && action);
  const showStandaloneAction = Boolean(action && !navUsesAction);
  const resolvedWindow = windowSlot === undefined ? <DefaultFernwickWindow /> : windowSlot;

  const headlineContent =
    title !== undefined ? (
      title
    ) : (
      <>
        <span className="block">Be there when</span>
        <span className="block">
          <TumbleTiles tiles={tiles} />
          <span>it blooms.</span>
        </span>
      </>
    );

  return (
    <section
      ref={heroRef}
      data-scene={scene}
      data-time={time}
      style={{ backgroundColor: sceneMeta.backdrop }}
      className={cn(
        "relative isolate flex min-h-[37rem] w-full flex-col overflow-hidden @container @[48rem]:min-h-[43rem] @[64rem]:min-h-[48rem]",
        className,
      )}
    >
      {/* Painted layered landscape backdrop */}
      <div
        role="img"
        aria-label={sceneMeta.alt}
        className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      >
        <AnimatePresence mode="sync" initial={false}>
          <motion.div
            key={layerGroupKey}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? duration.quick : duration.slow, ease: ease.out }}
            className="absolute inset-0"
          >
            {layers.map((layer, layerIndex) => {
              const riseOffset = Math.round(12 + layer.depth * 36);
              const introDelay = Number((layer.depth * 0.16).toFixed(2));
              const isCloud = layer.role === "cloud";
              const isField = layer.role === "field";
              const isLast = layerIndex === layers.length - 1;
              const skipRise = reduceMotion || introDone;
              return (
                <div
                  key={layer.src}
                  data-meadow-parallax={layer.depth}
                  className="absolute -inset-4 will-change-transform"
                >
                  <motion.div
                    initial={skipRise ? { opacity: 1, y: 0 } : { opacity: 0, y: riseOffset }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={
                      skipRise
                        ? { duration: duration.instant }
                        : { duration: 0.62, delay: introDelay, ease: ease.out }
                    }
                    onAnimationComplete={
                      isLast && !introDone ? () => setIntroDone(true) : undefined
                    }
                    className="absolute inset-0"
                  >
                    <div
                      data-meadow-cloud={isCloud ? "true" : undefined}
                      className={cn("absolute inset-0 will-change-transform", isCloud && "[container-type:size]")}
                    >
                      <picture className="contents">
                        <img
                          src={layer.src}
                          alt=""
                          aria-hidden="true"
                          draggable={false}
                          width={sceneMeta.width}
                          height={sceneMeta.height}
                          decoding="async"
                          // A drifting cloud covers the hero uncropped: cropping it to the box would show a straight cut.
                          className={
                            isCloud
                              ? "absolute top-1/2 left-1/2 aspect-[8/5] h-auto w-[max(100cqw,160cqh)] max-w-none -translate-x-1/2 -translate-y-1/2"
                              : "size-full object-cover object-[50%_46%] @[48rem]:object-center"
                          }
                        />
                      </picture>
                    </div>

                    {/* Subtle sunlit wind band sweeping across the field layer every 8 s */}
                    {isField ? (
                      <div
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 h-[44%] overflow-hidden @[48rem]:h-[38%]"
                      >
                        <div
                          data-meadow-wind="true"
                          style={{
                            opacity: 0,
                            background:
                              "linear-gradient(90deg, rgba(255,252,226,0) 0%, rgba(255,250,214,0.68) 48%, rgba(255,252,226,0) 100%)",
                          }}
                          className="h-full w-[42%] will-change-transform"
                        />
                      </div>
                    ) : null}
                  </motion.div>
                </div>
              );
            })}
          </motion.div>
        </AnimatePresence>

        {/* Optional subtle atmospheric wash for time-of-day on non-meadow scenes */}
        <AnimatePresence mode="sync" initial={false}>
          {fallbackWash ? (
            <motion.div
              key={`wash-${time}`}
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: duration.slow, ease: ease.out }}
              style={{ background: fallbackWash }}
              className="absolute inset-0"
            />
          ) : null}
        </AnimatePresence>

        {/* Soft top-sky contrast band ensuring >= 4.5:1 white text contrast across every scene */}
        {sceneMeta.skyScrim ? (
          <div
            aria-hidden="true"
            style={{ background: sceneMeta.skyScrim }}
            className="absolute inset-x-0 top-0 h-[56%]"
          />
        ) : null}
      </div>

      {/* Top navigation */}
      {nav ? <HeroNavBar nav={nav} trailingAction={navUsesAction ? action : undefined} /> : null}

      {/* Sky headline zone (takes ~55% height on narrow mobile screens so text stays over sky) */}
      <div
        className={cn(
          "relative z-20 mx-auto flex w-full max-w-[54rem] flex-col items-center px-5 text-center",
          nav
            ? "pt-[clamp(3.25rem,11cqw,5.75rem)] pb-[clamp(2.5rem,7cqw,3.75rem)]"
            : "pt-[clamp(4.5rem,14cqw,7.25rem)] pb-[clamp(2.5rem,7cqw,3.75rem)]",
        )}
      >
        <h1 className="max-w-[16ch] text-[clamp(2rem,5.2cqw,3.75rem)] font-bold leading-[1.08] tracking-[-0.03em] text-white [text-shadow:0_1px_3px_rgba(7,46,84,0.35),0_2px_22px_rgba(7,46,84,0.5)]">
          {headlineContent}
        </h1>

        {showStandaloneAction && action ? (
          <div className="mt-5">
            <SkyAction action={action} />
          </div>
        ) : null}
      </div>

      {/* Product window standing at the hills and running cleanly out of the bottom edge */}
      {resolvedWindow !== null ? (
        <div
          style={{ perspective: "1400px" }}
          className="relative z-10 mx-auto mt-auto w-full max-w-[64rem] px-3 @[48rem]:px-10"
        >
          <motion.div
            initial={reduceMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 54 }}
            animate={{ opacity: 1, y: 0 }}
            transition={
              reduceMotion
                ? { duration: duration.instant }
                : { duration: 0.68, delay: 0.24, ease: ease.out }
            }
            style={{ rotateX: reduceMotion ? 0 : rawRotateX, transformOrigin: "50% 100%" }}
            className={cn(
              "rounded-t-[1.25rem] border-x border-t border-white/55 bg-white/30 p-2 pb-0 shadow-[0_24px_60px_rgba(8,36,72,0.22)] backdrop-blur-md",
              "@[48rem]:rounded-t-[1.5rem] @[48rem]:p-3 @[48rem]:pb-0",
            )}
          >
            <div className="overflow-hidden rounded-t-[0.9rem] border-x border-t border-white/80 bg-white shadow-[0_2px_12px_rgba(15,23,42,0.06)] @[48rem]:rounded-t-[1.05rem]">
              {resolvedWindow}
            </div>
          </motion.div>
        </div>
      ) : null}
    </section>
  );
}
