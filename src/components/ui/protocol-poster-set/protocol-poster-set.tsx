"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { duration, ease, spring } from "@/lib/motion";
import { paperGrain } from "@/lib/paper-grain";
import { createRandom } from "@/lib/random";
import { cn } from "@/lib/utils";
import { truncateAddress } from "@/lib/web3/format";

/** Built-in animated artwork identifiers for the twelve protocol posters. */
export type PosterId =
  | "stake" | "oracle" | "wallet" | "block" | "mint" | "nodes"
  | "yield" | "hash" | "signal" | "merge" | "ledger" | "chain";

/** Flat print ground colours available for a poster. Every tone pairs with ink at >= 4.5:1. */
export type PosterTone = "bone" | "cobalt" | "vermilion" | "fog" | "navy" | "pink" | "sky" | "yellow";

type PosterLayout = "top" | "mid" | "mint" | "ledger" | "bottom";

/** Complete data record for one protocol poster. */
export interface ProtocolPosterData {
  /** Which geometric artwork and loop to render. */
  id: PosterId;
  /** Large pixel-edged title shown on the poster. Supports `\n` line breaks. */
  title: string;
  /** Short uppercase subtitle prefixed with `+`. */
  subtitle: string;
  /** Two or three short lines explaining the idea in neutral terms. */
  description: string;
  /** Additional sentence revealed when the poster widens or opens in the reading view. */
  detail: string;
  /** Longer neutral explanation shown inside the reading view dialog. */
  reading: string[];
  /** Short reference code placed in the corner. */
  code: string;
  /** Two-digit poster number shown in the corner. */
  index: string;
  /** Flat print background tone. */
  tone: PosterTone;
  /** Optional footer pair rendered where the artwork leaves open bottom space. */
  footer?: readonly [string, string];
  /** Composition rhythm for title and artwork placement. */
  layout?: PosterLayout;
}

/** Props for rendering a single standalone or grid `ProtocolPoster`. */
export interface ProtocolPosterProps {
  /** Identifier picking the geometric artwork and loop. */
  id: PosterId;
  /** Large pixel-edged display title; defaults to the built-in copy for `id`. */
  title?: string;
  /** Bold `+ SUBTITLE` label; defaults to the built-in copy for `id`. */
  subtitle?: string;
  /** Short neutral explanation; defaults to the built-in copy for `id`. */
  description?: string;
  /** Extra line revealed when widened; defaults to the built-in copy for `id`. */
  detail?: string;
  /** Short corner code; defaults to the built-in code for `id`. */
  code?: string;
  /** Corner index number; defaults to the built-in index for `id`. */
  index?: string;
  /** Flat print background tone; defaults to the built-in tone for `id`. */
  tone?: PosterTone;
  /** Whether the geometric loop runs when visible and reduced motion is off. @default true */
  playing?: boolean;
  /** Shows the extra `detail` line (used by `PosterSet` on hover or focus). @default false */
  expanded?: boolean;
  /** Phase offset in seconds so neighbouring posters start as a wave. @default 0 */
  phaseOffset?: number;
  /** Increment to restart this poster's loop from its opening beat. @default 0 */
  restartKey?: number;
  /** Replaces the 1:4 aspect ratio class, e.g. `aspect-[1/3]` on small screens. @default "aspect-[1/4]" */
  aspectClassName?: string;
  /** Classes merged onto the poster article element. */
  className?: string;
}

/** Props for the twelve-poster `PosterSet` wall and reading dialog. */
export interface PosterSetProps {
  /** Poster records to render; defaults to all twelve built-in protocol posters. */
  posters?: ProtocolPosterData[];
  /** Number of columns once the wall is at least 760px wide. @default 6 */
  columns?: number;
  /** Controlled id of the poster open in the reading view, or `null` when closed. */
  activeId?: PosterId | null;
  /** Initial open poster id when uncontrolled. @default null */
  defaultActiveId?: PosterId | null;
  /** Called whenever a poster is opened, stepped, or closed in the reading view. */
  onActiveChange?: (id: PosterId | null) => void;
  /** Delay in seconds between neighbouring posters' loop phases. @default 0.32 */
  stagger?: number;
  /** Master play switch for every loop in the set. @default true */
  playing?: boolean;
  /** Classes merged onto the root container. */
  className?: string;
}

/* ───────────────────────── palette & math ───────────────────────── */

const TONE_STYLE: Record<PosterTone, { bg: string; ink: string; rule: string }> = {
  bone: { bg: "#f1ede3", ink: "#18181f", rule: "rgba(24,24,31,0.32)" },
  cobalt: { bg: "#2745c9", ink: "#f7f8fc", rule: "rgba(247,248,252,0.38)" },
  vermilion: { bg: "#c63816", ink: "#fff9f2", rule: "rgba(255,249,242,0.4)" },
  fog: { bg: "#d0d7df", ink: "#161a24", rule: "rgba(22,26,36,0.32)" },
  navy: { bg: "#171c31", ink: "#eff1f7", rule: "rgba(239,241,247,0.34)" },
  pink: { bg: "#f29cb9", ink: "#1f1218", rule: "rgba(31,18,24,0.32)" },
  sky: { bg: "#7ad2eb", ink: "#101e29", rule: "rgba(16,30,41,0.32)" },
  yellow: { bg: "#f2cf1f", ink: "#18160c", rule: "rgba(24,22,12,0.32)" },
};

const INK = {
  bone: "#f1ede3", cobalt: "#2745c9", cobaltHi: "#4466eb", cobaltLo: "#182d91",
  vermilion: "#e44c24", vermilionLo: "#9e2b10", navy: "#171c31", navyHi: "#283254",
  pink: "#f29cb9", sky: "#7ad2eb", yellow: "#f2cf1f", green: "#229c52", dark: "#18181f", white: "#faf8f4",
} as const;

const PIXEL_FONT = "[font-family:var(--font-geist-pixel),ui-monospace,monospace]";

/** Loop lengths in seconds (4–6 s each). */
const PERIOD_SEC: Record<PosterId, number> = {
  stake: 5.0, oracle: 5.2, wallet: 4.6, block: 5.0, mint: 5.4, nodes: 4.8,
  yield: 5.0, hash: 5.2, signal: 4.8, merge: 4.6, ledger: 5.0, chain: 5.4,
};

/** Most telling static moment (0..1) for SSR, first frame and reduced motion. */
const STILL_PHASE: Record<PosterId, number> = {
  stake: 0.62, oracle: 0.34, wallet: 0.45, block: 0.32, mint: 0.56, nodes: 0.48,
  yield: 0.64, hash: 0.12, signal: 0.25, merge: 0.42, ledger: 0.55, chain: 0.4,
};

const clamp = (x: number, lo = 0, hi = 1) => (x < lo ? lo : x > hi ? hi : x);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOut = (t: number) => 1 - (1 - clamp(t)) ** 3;
const easeInOut = (t: number) => { const c = clamp(t); return 3 * c * c - 2 * c * c * c; };
const easeBack = (t: number) => { const c = clamp(t); const c1 = 1.70158; return 1 + (c1 + 1) * (c - 1) ** 3 + c1 * (c - 1) ** 2; };
const easeBounce = (t: number) => {
  let c = clamp(t);
  if (c < 1 / 2.75) return 7.5625 * c * c;
  if (c < 2 / 2.75) { c -= 1.5 / 2.75; return 7.5625 * c * c + 0.75; }
  if (c < 2.5 / 2.75) { c -= 2.25 / 2.75; return 7.5625 * c * c + 0.9375; }
  c -= 2.625 / 2.75; return 7.5625 * c * c + 0.984375;
};
const r1 = (v: number) => Math.round(v * 10) / 10;
const r3 = (v: number) => Math.round(v * 1000) / 1000;

/* ───────────────────────── seeded data ───────────────────────── */

const DEFAULT_POSTERS: ProtocolPosterData[] = [
  {
    id: "stake", index: "01", code: "ST-041", tone: "bone", layout: "top", title: "STAKE", subtitle: "VALIDATION",
    description: "Lock tokens with a validator so the network can check each new block.",
    detail: "Misbehaving stakes can be reduced under protocol rules.",
    reading: [
      "Proof-of-stake networks replace heavy energy puzzles with posted collateral. Participants lock tokens with a validator that proposes and checks new blocks.",
      "Because validators have capital on the line, following the rules keeps their stake intact while dishonest voting can trigger automatic penalties called slashing.",
      "Protocols vary widely in lock-up periods, validator counts and exit queues. Always read how a specific network handles withdrawals before participating.",
    ],
  },
  {
    id: "oracle", index: "02", code: "OR-208", tone: "cobalt", layout: "mid", title: "ORACLE", subtitle: "DATA FEEDS",
    description: "Off-chain facts arrive on-chain through signed reports from independent nodes.",
    detail: "Multiple sources are combined before apps read a value.",
    footer: ["ORBIQ", "02"],
    reading: [
      "A blockchain can only verify data stored inside its own ledger. It cannot directly read a weather report, exchange quote or parcel delivery scan.",
      "An oracle network bridges that gap by having separate operators fetch outside observations, sign them and aggregate the median on-chain at regular intervals.",
      "Using several independent sources makes it harder for any single stale feed or faulty endpoint to skew downstream contract logic.",
    ],
  },
  {
    id: "wallet", index: "03", code: "WL-019", tone: "vermilion", layout: "mid", title: "WALLET", subtitle: "KEY CONTROL",
    description: "One key pair signs approvals across every app you connect to.",
    detail: "Your recovery phrase never leaves the device you store it on.",
    footer: ["03", "WL-019"],
    reading: [
      "A crypto wallet does not hold coins inside your browser or phone. It stores cryptographic keys that prove authority over records written on the public ledger.",
      "When you approve an action, the wallet signs a small message locally with your private key so apps receive proof without ever seeing the secret itself.",
      "Backing up the recovery phrase offline matters because nobody else can reset a lost self-custody key.",
    ],
  },
  {
    id: "block", index: "04", code: "BK-774", tone: "fog", layout: "top", title: "NEW\nBLOCK", subtitle: "FINALITY",
    description: "Verified batches seal in order and lock onto the chain below.",
    detail: "Once enough peers confirm a batch, reversing it becomes costly.",
    reading: [
      "Pending transactions wait in a shared queue until a proposer gathers them into a numbered batch called a block.",
      "Other nodes replay the batch against current state rules. When a quorum signs off, the block seals onto the stack beneath it.",
      "Finality describes the point after which changing an accepted block would require breaking the network's consensus assumptions.",
    ],
  },
  {
    id: "mint", index: "05", code: "MN-312", tone: "navy", layout: "mint", title: "MINT", subtitle: "ISSUANCE",
    description: "Create a record with a timestamped origin anyone can inspect.",
    detail: "Each item keeps a permanent ID tied to its issuing address.",
    footer: ["ORBIQ", "05"],
    reading: [
      "Minting writes a brand-new entry into a smart contract's registry rather than transferring something that already existed.",
      "The transaction records the issuing address, block height and metadata pointer, giving readers a verifiable origin trail.",
      "Whether an item represents a ticket, certificate or digital edition, the ledger confirms issuance history even when off-chain files move.",
    ],
  },
  {
    id: "nodes", index: "06", code: "ND-506", tone: "bone", layout: "top", title: "NODE\nSYNC", subtitle: "CONSENSUS",
    description: "Independent machines relay transactions until the whole group agrees.",
    detail: "If one peer drops offline, the rest keep verifying blocks.",
    footer: ["06", "ND-506"],
    reading: [
      "A peer-to-peer network spreads updates by gossip: each node forwards valid messages to its neighbours until the whole graph converges.",
      "Because no single server owns the canonical copy, every node checks signatures and balances independently rather than trusting a neighbour.",
      "Redundant paths keep verification running even during regional outages or individual software restarts.",
    ],
  },
  {
    id: "yield", index: "07", code: "YD-115", tone: "yellow", layout: "top", title: "YIELD", subtitle: "COMPOUNDING",
    description: "Earned units can fold back into the base balance each epoch.",
    detail: "Rates shift with network activity and carry risk of loss.",
    reading: [
      "In protocol mechanics, compounding happens when periodic distributions are added back to the principal amount used to calculate the next cycle.",
      "Instead of growing in a straight line, each interval computes against a slightly larger base when all else stays equal.",
      "This illustration describes arithmetic only, not a guarantee. Protocol payouts fluctuate and smart-contract or market losses can outweigh any accrual.",
    ],
  },
  {
    id: "hash", index: "08", code: "HS-882", tone: "cobalt", layout: "bottom", title: "HASH", subtitle: "FINGERPRINT",
    description: "Any input maps to a fixed string. Flip one bit and every character shifts.",
    detail: "Comparing hashes checks whether data changed in transit.",
    footer: ["08", "HS-882"],
    reading: [
      "A cryptographic hash function compresses an arbitrarily large message into a fixed-length digest.",
      "Good hash functions exhibit an avalanche effect: altering a single bit in the input scrambles roughly half the output bits unpredictably.",
      "Because you cannot reverse a digest back to its input, blockchains use hashes to chain blocks and prove integrity concisely.",
    ],
  },
  {
    id: "signal", index: "09", code: "SG-429", tone: "bone", layout: "top", title: "SIGNAL", subtitle: "STATE READS",
    description: "Query public chain state directly without waiting for a middle layer.",
    detail: "Events stream out in order as each new block settles.",
    reading: [
      "Reading from a public ledger requires no approval key or sign-in token. Anyone can inspect balances, contract flags or emitted event logs.",
      "Applications subscribe to state changes and index historical logs so interfaces update in step with newly confirmed blocks.",
      "Because every client can cross-check against a node directly, displayed records remain independently auditable.",
    ],
  },
  {
    id: "merge", index: "10", code: "MG-603", tone: "sky", layout: "bottom", title: "MERGE", subtitle: "UNIFIED STATE",
    description: "Separate execution lanes settle back into one shared history.",
    detail: "Applications stay composable across one canonical ledger.",
    footer: ["MG-603", "10"],
    reading: [
      "Scaling architectures often process transactions across parallel lanes or rollups before settling final summaries back onto a base layer.",
      "Merging keeps a single canonical ordering so independent apps can reference the same balances and proofs without fragmentation.",
      "Shared settlement reduces duplicate bookkeeping while preserving a unified audit log.",
    ],
  },
  {
    id: "ledger", index: "11", code: "LG-951", tone: "fog", layout: "ledger", title: "LEDGER", subtitle: "APPEND ONLY",
    description: "Entries are written once in sequence and remain readable over time.",
    detail: "Anyone running a node can replay the log from genesis.",
    footer: ["11", "LG-951"],
    reading: [
      "Unlike a mutable spreadsheet cell, an append-only ledger records corrections as new entries rather than erasing earlier rows.",
      "Every update carries an address, sequence number and timestamp, creating a transparent trail of how current balances formed.",
      "Replaying the log from the first block lets any auditor verify totals independently.",
    ],
  },
  {
    id: "chain", index: "12", code: "CH-120", tone: "navy", layout: "bottom", title: "CHAIN", subtitle: "LINKED HISTORY",
    description: "Every block stores the previous hash, locking the sequence together.",
    detail: "Altering an old entry breaks every link that follows it.",
    footer: ["ORBIQ", "12"],
    reading: [
      "Each block header embeds the cryptographic digest of the block immediately before it.",
      "That backward reference turns separate batches into a tamper-evident chain: editing an older row invalidates its hash and disconnects every subsequent block.",
      "Nodes spot mismatches instantly by comparing headers instead of re-reading entire archives from scratch.",
    ],
  },
];

const POSTER_BY_ID = Object.fromEntries(DEFAULT_POSTERS.map((p) => [p.id, p])) as Record<PosterId, ProtocolPosterData>;

const STAKE_COLS: ReadonlyArray<{ x: number; colors: readonly string[] }> = [
  { x: 15, colors: [INK.cobalt, INK.pink, INK.sky, INK.green, INK.vermilion, INK.yellow] },
  { x: 67, colors: [INK.navy, INK.sky, INK.cobalt, INK.pink, INK.yellow, INK.green, INK.vermilion, INK.cobalt, INK.sky] },
  { x: 119, colors: [INK.pink, INK.yellow, INK.vermilion, INK.green, INK.cobalt, INK.sky, INK.pink, INK.navy, INK.green, INK.vermilion, INK.yellow, INK.cobalt, INK.pink] },
];
const WALLET_CARDS = [INK.bone, INK.yellow, INK.pink, INK.sky] as const;
const MINT_COLORS = [
  [INK.cobalt, INK.navyHi, INK.vermilion, INK.green, INK.sky],
  [INK.navyHi, INK.pink, INK.cobalt, INK.navyHi, INK.green],
  [INK.cobalt, INK.sky, "PLUS", INK.cobalt, INK.navyHi],
  [INK.navyHi, INK.cobalt, INK.vermilion, INK.pink, INK.sky],
  [INK.yellow, INK.sky, INK.green, INK.pink, INK.vermilion],
] as const;
const GRAPH_NODES: ReadonlyArray<[number, number, number, string]> = [
  [90, 26, 11, INK.cobalt], [34, 78, 10, INK.vermilion], [146, 72, 12, INK.sky],
  [96, 128, 16, INK.green], [30, 180, 10, INK.pink], [148, 200, 11, INK.yellow],
  [66, 262, 13, INK.vermilion], [126, 322, 10, INK.cobalt], [82, 376, 11, INK.pink],
];
const GRAPH_EDGES: ReadonlyArray<[number, number]> = [
  [0, 1], [0, 2], [0, 3], [1, 3], [2, 3], [1, 4], [3, 4], [3, 5],
  [2, 5], [4, 6], [3, 6], [5, 6], [5, 7], [6, 7], [6, 8], [7, 8],
];
const GRAPH_ROUTE: ReadonlyArray<[number, number]> = [[0, 2], [2, 3], [3, 1], [1, 4], [4, 6], [6, 5], [5, 7], [7, 8]];
const YIELD_BARS: ReadonlyArray<[number, number, number, string, number, string]> = [
  [7, 30, 82, INK.sky, 36, INK.cobalt], [41, 30, 136, INK.vermilion, 46, INK.navy],
  [75, 30, 200, INK.cobalt, 58, INK.pink], [109, 30, 268, INK.navy, 68, INK.bone],
  [143, 30, 326, INK.bone, 78, INK.green],
];
const SIGNAL_RINGS: ReadonlyArray<[number, string]> = [
  [252, INK.navy], [208, INK.green], [164, INK.cobalt], [120, INK.pink], [76, INK.vermilion], [34, INK.yellow],
];

const HEX_CHARS = "0123456789abcdef";
function makeHexRow(seed: string): string {
  const rng = createRandom(seed);
  return Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => HEX_CHARS[rng.int(0, 15)]).join("")).join(" ");
}

const HASH_ROWS_A = Array.from({ length: 18 }, (_, i) => makeHexRow(`orbiq-hash-a-${i}`));
const HASH_ROWS_B = Array.from({ length: 18 }, (_, i) => makeHexRow(`orbiq-hash-b-${i}`));
const LEDGER_PALETTE = [INK.vermilion, INK.cobalt, INK.green, INK.pink, INK.sky, INK.yellow, INK.navy];
const LEDGER_ROWS = Array.from({ length: 18 }, (_, i) => {
  const rng = createRandom(`orbiq-ledger-${i}`);
  const hex = `0x${Array.from({ length: 40 }, () => HEX_CHARS[rng.int(0, 15)]).join("")}`;
  return { label: truncateAddress(hex, { start: 5, end: 3 }), widthPct: rng.int(22, 88), color: LEDGER_PALETTE[i % LEDGER_PALETTE.length] };
});

/* ───────────────────────── shared rAF clock ───────────────────────── */

type ClockListener = (nowMs: number) => void;
const clockListeners = new Set<ClockListener>();
let clockRaf: number | null = null;
let visibilityBound = false;

function clockTick(nowMs: number) {
  clockRaf = null;
  if (document.hidden || clockListeners.size === 0) return;
  for (const listener of clockListeners) listener(nowMs);
  if (clockListeners.size > 0 && !document.hidden) clockRaf = window.requestAnimationFrame(clockTick);
}

function syncClock() {
  const run = clockListeners.size > 0 && !document.hidden;
  if (run && clockRaf === null) clockRaf = window.requestAnimationFrame(clockTick);
  else if (!run && clockRaf !== null) { window.cancelAnimationFrame(clockRaf); clockRaf = null; }
}

function subscribeClock(listener: ClockListener) {
  clockListeners.add(listener);
  if (!visibilityBound && typeof document !== "undefined") { document.addEventListener("visibilitychange", syncClock); visibilityBound = true; }
  syncClock();
}

function unsubscribeClock(listener: ClockListener) {
  clockListeners.delete(listener);
  if (clockListeners.size === 0 && visibilityBound && typeof document !== "undefined") { document.removeEventListener("visibilitychange", syncClock); visibilityBound = false; }
  syncClock();
}

/* ───────────────────────── pure frame writer ───────────────────────── */

interface AnimHandles { el: Map<string, Element>; lastHashStep: number; lastLedgerCycle: number; }
const setAttr = (node: Element | undefined, name: string, value: string) => { if (node && node.getAttribute(name) !== value) node.setAttribute(name, value); };
const setText = (node: Element | undefined, value: string) => { if (node && node.textContent !== value) node.textContent = value; };

function applyPosterFrame(id: PosterId, p: number, handles: AnimHandles, loopCount: number) {
  const q = (k: string) => handles.el.get(k);
  switch (id) {
    case "stake": {
      const pulse = p >= 0.52 && p <= 0.8 ? Math.sin(clamp((p - 0.52) / 0.28) * Math.PI) : 0;
      setAttr(q("pulse-outer"), "r", String(r1(7 + pulse * 13)));
      setAttr(q("pulse-outer"), "opacity", String(r3(pulse > 0.02 ? 1 - pulse * 0.65 : 0)));
      setAttr(q("pulse-inner"), "r", String(r1(5 + pulse * 2.5)));
      setAttr(q("pulse-inner"), "opacity", String(pulse > 0.02 ? 1 : 0));
      STAKE_COLS.forEach(({ x, colors }, ci) => colors.forEach((_, ri) => {
        const ty = 434 - (ri + 1) * 17 - ri * 5;
        const dt = clamp((p - (ri * 0.022 + ci * 0.036)) / 0.16);
        const yOff = p < 0.88 ? (dt < 1 ? (1 - easeBounce(dt)) * -170 : 0) : easeInOut((p - 0.88) / 0.12) * 26;
        const op = p < 0.88 ? easeOut(clamp(dt * 2.5)) : 1 - easeInOut((p - 0.88) / 0.12);
        const sx = ci === 2 && p >= 0.52 && p <= 0.8 ? 1 + 0.09 * Math.sin(clamp((p - 0.52 - ri * 0.012) / 0.18) * Math.PI) : 1;
        const cx = x + 23; const cy = ty + yOff + 8.5;
        const node = q(`pill-${ci}-${ri}`);
        setAttr(node, "opacity", String(r3(op)));
        setAttr(node, "transform", `translate(${r1(cx)} ${r1(cy)}) scale(${r3(sx)} 1) translate(${r1(-cx)} ${r1(-cy + yOff)})`);
      }));
      break;
    }
    case "oracle": {
      const active = Math.floor(p * 12) % 12;
      for (let i = 0; i < 12; i++) {
        const dist = Math.min((i - active + 12) % 12, (active - i + 12) % 12);
        const node = q(`tick-${i}`);
        setAttr(node, "fill", i === active ? INK.yellow : dist === 1 ? INK.sky : INK.bone);
        setAttr(node, "transform", `rotate(${i * 30 - 90} 90 118)${i === active ? " translate(0 -5)" : ""}`);
      }
      let gx = 0; let gy = 0;
      if (p < 0.2) { const t = easeInOut(p / 0.2); gx = lerp(0, -15, t); gy = lerp(0, -4, t); }
      else if (p < 0.42) { const t = easeInOut((p - 0.2) / 0.22); gx = lerp(-15, 16, t); gy = lerp(-4, -2, t); }
      else if (p < 0.64) { const t = easeInOut((p - 0.42) / 0.22); gx = lerp(16, 0, t); gy = lerp(-2, 14, t); }
      else if (p < 0.85) gy = lerp(14, 0, easeInOut((p - 0.64) / 0.21));
      const blink = p >= 0.88 && p <= 0.96 ? Math.max(0.12, Math.abs((p - 0.88) / 0.08 - 0.5) * 2) : 1;
      setAttr(q("lid"), "transform", `translate(90 118) scale(1 ${r3(blink)}) translate(-90 -118)`);
      setAttr(q("iris"), "transform", `translate(${r1(gx)} ${r1(gy)})`);
      setAttr(q("pupil"), "transform", `translate(${r1(gx * 1.22)} ${r1(gy * 1.22)})`);
      break;
    }
    case "wallet": {
      for (let i = 0; i < WALLET_CARDS.length; i++) {
        const t = p - i * 0.035;
        const fan = easeOut(t / 0.26) * (1 - easeInOut((t - 0.58) / 0.26));
        const lift = fan * ((3 - i) * 14 + 4);
        const rot = fan * (i - 1.5) * 2.2;
        setAttr(q(`card-${i}`), "transform", `translate(0 ${r1(-lift)}) rotate(${r1(rot)} 90 ${r1(66 + i * 16 + 86)})`);
      }
      const plusRot = easeInOut(clamp((p - 0.25) / 0.25)) * 90 - easeInOut(clamp((p - 0.65) / 0.25)) * 90;
      setAttr(q("plus"), "transform", `rotate(${r1(plusRot)} 90 272)`);
      break;
    }
    case "block": {
      const s = 23; const apexY = 404 - s * 3 - 6;
      const absorb = p >= 0.44 && p <= 0.68 ? Math.sin(clamp((p - 0.44) / 0.24) * Math.PI) * 5 : 0;
      setAttr(q("row-0"), "transform", `translate(0 ${r1(absorb * 0.3)})`);
      setAttr(q("row-1"), "transform", `translate(0 ${r1(absorb * 0.65)})`);
      setAttr(q("row-2"), "transform", `translate(0 ${r1(absorb)})`);
      let dropY = 88; let op = 1; let landed = false;
      if (p < 0.45) { dropY = lerp(88, apexY - s * 2 - 4, easeInOut(p / 0.45)); }
      else if (p < 0.72) { dropY = lerp(apexY - s * 2 - 4, apexY, easeOut((p - 0.45) / 0.27)); op = 1 - clamp((p - 0.6) / 0.12); landed = true; }
      else { const t = (p - 0.72) / 0.28; dropY = 72 + easeOut(t) * 16; op = easeOut(t); }
      setAttr(q("drop-group"), "transform", `translate(0 ${r1(dropY)})`);
      setAttr(q("drop-group"), "opacity", String(r3(op)));
      setAttr(q("drop-top"), "fill", landed ? INK.white : INK.yellow);
      setAttr(q("drop-left"), "fill", landed ? INK.cobaltHi : INK.vermilion);
      setAttr(q("drop-right"), "fill", landed ? INK.cobaltLo : INK.vermilionLo);
      break;
    }
    case "mint": {
      const cell = 27; const gap = 5; const gx0 = (180 - (5 * cell + 4 * gap)) / 2;
      for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) {
        const cx = gx0 + c * (cell + gap) + cell / 2; const cy = 26 + r * (cell + gap) + cell / 2;
        const node = q(`cell-${r}-${c}`);
        const out = 1 - easeInOut((p - 0.92) / 0.08);
        if (MINT_COLORS[r][c] === "PLUS") {
          const sc = 1 + 0.14 * Math.sin(clamp((p - 0.35) / 0.25) * Math.PI);
          setAttr(node, "transform", `translate(${r1(cx)} ${r1(cy)}) scale(${r3(sc)}) translate(${r1(-cx)} ${r1(-cy)})`);
        } else if (r === 1 && c === 3) {
          const mt = clamp((p - 0.48) / 0.2);
          setAttr(node, "fill", mt > 0.2 ? INK.yellow : INK.navyHi);
          setAttr(node, "transform", `translate(${r1(cx)} ${r1(cy)}) scale(${r3(Math.max(0.01, mt > 0 ? easeBack(mt) * out : 0))}) translate(${r1(-cx)} ${r1(-cy)})`);
        } else {
          const ft = clamp((p - (r + c) * 0.04) / 0.16);
          const sx = ft < 1 ? Math.max(0.06, Math.abs(Math.cos((1 - easeOut(ft)) * Math.PI * 0.5))) : 1;
          setAttr(node, "transform", `translate(${r1(cx)} ${r1(cy)}) scale(${r3(Math.max(0.06, sx * out))} 1) translate(${r1(-cx)} ${r1(-cy)})`);
        }
      }
      break;
    }
    case "nodes": {
      const segCount = GRAPH_ROUTE.length;
      const travel = clamp(p / 0.72) * segCount;
      const agreed = new Set<number>([0]);
      for (let si = 0; si < segCount; si++) if (travel >= si + 0.95) agreed.add(GRAPH_ROUTE[si][1]);
      if (p > 0.72) for (let i = 0; i < GRAPH_NODES.length; i++) agreed.add(i);
      const pulseLine = q("pulse-line"); const pulseDot = q("pulse-dot");
      if (p < 0.72) {
        const si = Math.min(segCount - 1, Math.floor(travel)); const lt = travel - si;
        const [a, b] = GRAPH_ROUTE[si];
        const px = lerp(GRAPH_NODES[a][0], GRAPH_NODES[b][0], lt);
        const py = lerp(GRAPH_NODES[a][1], GRAPH_NODES[b][1], lt);
        setAttr(pulseLine, "x1", String(GRAPH_NODES[a][0])); setAttr(pulseLine, "y1", String(GRAPH_NODES[a][1]));
        setAttr(pulseLine, "x2", String(r1(px))); setAttr(pulseLine, "y2", String(r1(py))); setAttr(pulseLine, "opacity", "1");
        setAttr(pulseDot, "cx", String(r1(px))); setAttr(pulseDot, "cy", String(r1(py))); setAttr(pulseDot, "opacity", "1");
      } else { setAttr(pulseLine, "opacity", "0"); setAttr(pulseDot, "opacity", "0"); }
      const ringFade = 1 - clamp((p - 0.84) / 0.14);
      for (let i = 0; i < GRAPH_NODES.length; i++) {
        const ok = agreed.has(i) && p > 0.08;
        setAttr(q(`nring-${i}`), "opacity", String(r3(ok ? 0.55 * ringFade : 0)));
        setAttr(q(`nfill-${i}`), "fill", ok && p > 0.72 && ringFade > 0.1 ? INK.green : GRAPH_NODES[i][3]);
        setAttr(q(`ndot-${i}`), "opacity", String(r3(ok && ringFade > 0.15 ? 1 : 0)));
      }
      break;
    }
    case "yield": {
      const baseY = 440;
      YIELD_BARS.forEach(([, , h, , capH], i) => {
        let sy = easeOut(clamp((p - i * 0.05) / 0.22));
        let cySc = easeOut(clamp((p - 0.42 - i * 0.045) / 0.18));
        if (p > 0.88) { const rt = easeInOut(clamp((p - 0.88) / 0.12)); sy *= 1 - rt; cySc *= 1 - rt; }
        const barNode = q(`ybar-${i}`); const capNode = q(`ycap-${i}`);
        setAttr(barNode, "transform", `translate(0 ${r1(baseY * (1 - sy))}) scale(1 ${r3(Math.max(0.001, sy))})`);
        setAttr(barNode, "opacity", sy > 0.01 ? "1" : "0");
        setAttr(capNode, "transform", `translate(0 ${r1(baseY - h * sy - 3 - capH * cySc)}) scale(1 ${r3(Math.max(0.001, cySc))})`);
        setAttr(capNode, "opacity", cySc > 0.02 ? "1" : "0");
      });
      break;
    }
    case "hash": {
      const step = Math.floor(p * PERIOD_SEC.hash * 12);
      if (step === handles.lastHashStep) break;
      handles.lastHashStep = step;
      const scrambling = p >= 0.28 && p <= 0.56; const showB = p > 0.56 && p <= 0.88;
      setAttr(q("bit-flag"), "data-flipped", p >= 0.26 && p <= 0.58 ? "1" : "0");
      for (let i = 0; i < 18; i++) {
        const text = scrambling && ((p - 0.28) / 0.1) * 18 >= i ? makeHexRow(`sc-${i}-${step}`) : showB ? HASH_ROWS_B[i] : HASH_ROWS_A[i];
        setText(q(`hrow-${i}`), text);
      }
      break;
    }
    case "signal":
      SIGNAL_RINGS.forEach((_, i) => setAttr(q(`sring-${i}`), "transform", `translate(0 310) scale(${r3(1 + Math.sin(p * Math.PI * 2 - i * 0.55) * 0.055)}) translate(0 -310)`));
      break;
    case "merge": {
      const off = -p * 240;
      setAttr(q("mflow-l"), "stroke-dashoffset", String(r1(off)));
      setAttr(q("mflow-r"), "stroke-dashoffset", String(r1(off - 14)));
      setAttr(q("mflow-m"), "stroke-dashoffset", String(r1(-p * 210)));
      setAttr(q("mcollar-bar"), "transform", `translate(90 299) scale(${r3(1 + 0.24 * Math.sin(p * Math.PI * 4))} 1) translate(-90 -299)`);
      break;
    }
    case "ledger": {
      const visibleCount = 12; const slideT = easeOut(clamp(p / 0.28)); const cycle = loopCount % LEDGER_ROWS.length;
      if (cycle !== handles.lastLedgerCycle) {
        handles.lastLedgerCycle = cycle;
        for (let i = 0; i < visibleCount; i++) {
          const item = LEDGER_ROWS[(LEDGER_ROWS.length - cycle + i) % LEDGER_ROWS.length];
          setText(q(`llabel-${i}`), item.label);
          const bar = q(`lbar-${i}`) as HTMLElement | undefined;
          if (bar) { bar.style.backgroundColor = item.color; bar.style.transform = `scaleX(${(item.widthPct / 100).toFixed(3)})`; }
        }
      }
      const list = q("ledger-list") as HTMLElement | undefined;
      if (list) list.style.transform = `translate3d(0, ${((slideT - 1) * (100 / visibleCount)).toFixed(2)}%, 0)`;
      const topRow = q("lrow-0") as HTMLElement | undefined;
      if (topRow) topRow.style.opacity = slideT.toFixed(2);
      break;
    }
    case "chain": {
      const sway = Math.sin(p * Math.PI * 2) * (1 - clamp((p - 0.72) / 0.28)) * 5.5;
      setAttr(q("chain-rig"), "transform", `rotate(${r3(sway)} 90 38)`);
      const lift = easeInOut((p - 0.88) / 0.12);
      for (let i = 1; i < 3; i++) {
        const caught = easeBounce((p - (i - 1) * 0.05) / 0.22);
        const shift = `translate(0 ${r1(-22 * i * Math.max(1 - caught, lift))})`;
        setAttr(q(`link-${i}`), "transform", shift);
        setAttr(q(`catch-${i}`), "transform", shift);
      }
      break;
    }
  }
}

/* ───────────────────────── artwork JSX ───────────────────────── */

function IsoCube({ cx, cy, s, top, left, right, topRef, leftRef, rightRef }: {
  cx: number; cy: number; s: number; top: string; left: string; right: string;
  topRef?: (el: SVGPolygonElement | null) => void; leftRef?: (el: SVGPolygonElement | null) => void; rightRef?: (el: SVGPolygonElement | null) => void;
}) {
  const dx = s * 0.866; const dy = s * 0.5;
  return (
    <g>
      <polygon ref={topRef} points={`${r1(cx)},${r1(cy - s)} ${r1(cx + dx)},${r1(cy - dy)} ${r1(cx)},${r1(cy)} ${r1(cx - dx)},${r1(cy - dy)}`} fill={top} />
      <polygon ref={leftRef} points={`${r1(cx - dx)},${r1(cy - dy)} ${r1(cx)},${r1(cy)} ${r1(cx)},${r1(cy + s)} ${r1(cx - dx)},${r1(cy + dy)}`} fill={left} />
      <polygon ref={rightRef} points={`${r1(cx + dx)},${r1(cy - dy)} ${r1(cx)},${r1(cy)} ${r1(cx)},${r1(cy + s)} ${r1(cx + dx)},${r1(cy + dy)}`} fill={right} />
    </g>
  );
}

function PosterArt({ id, uid, bind }: { id: PosterId; uid: string; bind: (key: string) => (el: Element | null) => void }) {
  if (id === "hash") {
    return (
      <div aria-hidden="true" className="w-full px-[6.5%] font-mono text-[clamp(8px,var(--u)*0.048,13px)] leading-[1.45] tracking-[-0.025em] tabular-nums select-none">
        {HASH_ROWS_A.map((row, i) => (
          <div
            key={i}
            ref={i === 5 ? bind("bit-flag") : undefined}
            className={cn(
              "truncate rounded-[2px] px-[2.5%] whitespace-nowrap",
              i === 5 && "bg-[#f29cb9] font-bold text-[#1f1218] data-[flipped=1]:outline-2 data-[flipped=1]:outline-[#faf8f4]",
              i === 11 && "bg-[#f2cf1f] font-bold text-[#18160c]",
              i !== 5 && i !== 11 && "text-[#f4f6fc]",
            )}
          >
            <span ref={bind(`hrow-${i}`)}>{row}</span>
          </div>
        ))}
      </div>
    );
  }
  if (id === "ledger") {
    return (
      <div aria-hidden="true" className="w-full px-[6.5%] font-mono select-none">
        <div className="mb-1 flex items-center justify-between text-[clamp(8px,var(--u)*0.04,10.5px)] font-bold tracking-[0.08em] text-[#161a24] uppercase">
          <span>ENTRY</span><span>WEIGHT</span>
        </div>
        <div className="overflow-hidden border-t border-b border-[#161a24]">
          <div ref={bind("ledger-list")} className="will-change-transform">
            {LEDGER_ROWS.slice(0, 12).map((row, i) => (
              <div key={i} ref={bind(`lrow-${i}`)} className="flex h-[clamp(20px,var(--u)*0.13,32px)] items-center gap-[5%] border-t border-[#161a24] first:border-t-0">
                <span ref={bind(`llabel-${i}`)} className="shrink-0 text-[clamp(9px,var(--u)*0.045,11.5px)] font-bold text-[#161a24] tabular-nums">{row.label}</span>
                <span className="flex h-[46%] flex-1 justify-end overflow-hidden">
                  <span ref={bind(`lbar-${i}`)} className="block h-full w-full origin-right" style={{ backgroundColor: row.color, transform: `scaleX(${(row.widthPct / 100).toFixed(3)})` }} />
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }
  switch (id) {
    case "stake": {
      const topY = 434 - STAKE_COLS[2].colors.length * 22 + 5;
      return (
        <svg viewBox="0 0 180 440" preserveAspectRatio="xMidYMax meet" aria-hidden="true" className="block h-full w-full">
          <circle ref={bind("pulse-outer")} cx="142" cy={topY - 20} r="14" fill="none" stroke={INK.vermilion} strokeWidth="2.5" opacity="0" />
          <circle ref={bind("pulse-inner")} cx="142" cy={topY - 20} r="6" fill={INK.vermilion} opacity="0" />
          {STAKE_COLS.map((col, ci) => col.colors.map((color, ri) => (
            <rect key={`${ci}-${ri}`} ref={bind(`pill-${ci}-${ri}`)} x={col.x} y={434 - (ri + 1) * 17 - ri * 5} width="46" height="17" rx="8.5" fill={color} />
          )))}
        </svg>
      );
    }
    case "oracle":
      return (
        <svg viewBox="0 0 180 230" preserveAspectRatio="xMidYMid meet" aria-hidden="true" className="block h-full w-full">
          {Array.from({ length: 12 }, (_, i) => {
            const w = i % 3 === 0 ? 13 : 9; const outer = i % 3 === 0 ? 84 : 78;
            return <rect key={i} ref={bind(`tick-${i}`)} x={r1(90 - w / 2)} y={r1(118 - outer)} width={w} height={outer - 64} rx="1.5" fill={INK.bone} transform={`rotate(${i * 30 - 90} 90 118)`} />;
          })}
          <g ref={bind("lid")}>
            <circle cx="90" cy="118" r="53" fill={INK.bone} />
            <circle ref={bind("iris")} cx="90" cy="118" r="31" fill={INK.vermilion} />
            <g ref={bind("pupil")}>
              <circle cx="90" cy="118" r="16" fill={INK.navy} />
              <circle cx="96" cy="112" r="5" fill={INK.bone} />
            </g>
          </g>
        </svg>
      );
    case "wallet":
      return (
        <svg viewBox="0 0 180 315" preserveAspectRatio="xMidYMid meet" aria-hidden="true" className="block h-full w-full">
          {WALLET_CARDS.map((color, i) => (
            <g key={i} ref={bind(`card-${i}`)}>
              <rect x="24" y={66 + i * 16} width="132" height="86" rx="10" fill={color} />
              <rect x="35" y={76 + i * 16} width="24" height="4" rx="2" fill={INK.navy} opacity="0.28" />
            </g>
          ))}
          <rect x="14" y="116" width="152" height="106" rx="12" fill={INK.navy} />
          <rect x="30" y="140" width="24" height="18" rx="4" fill={INK.yellow} />
          <line x1="38" y1="140" x2="38" y2="158" stroke={INK.navy} strokeWidth="1.2" opacity="0.45" />
          <line x1="30" y1="149" x2="54" y2="149" stroke={INK.navy} strokeWidth="1.2" opacity="0.45" />
          <polygon points="140,138 150,148 140,158 130,148" fill={INK.sky} />
          <polygon points="140,143 145,148 140,153 135,148" fill={INK.navy} />
          {[0, 1, 2, 3].map((k) => <circle key={k} cx={34 + k * 9} cy="196" r="2.8" fill={INK.bone} />)}
          <rect x="76" y="193" width="38" height="6" rx="3" fill={INK.bone} opacity="0.85" />
          <circle cx="90" cy="272" r="26" fill="none" stroke={INK.navy} strokeWidth="3.5" />
          <g ref={bind("plus")}>
            <rect x="87" y="258" width="6" height="28" fill={INK.navy} />
            <rect x="76" y="269" width="28" height="6" fill={INK.navy} />
          </g>
        </svg>
      );
    case "block": {
      const s = 23; const gx = s * 0.866 * 2 + 2;
      return (
        <svg viewBox="0 0 180 440" preserveAspectRatio="xMidYMax meet" aria-hidden="true" className="block h-full w-full">
          <g ref={bind("row-0")}>{[-1, 0, 1].map((i) => <IsoCube key={i} cx={90 + i * gx} cy={404} s={s} top={INK.white} left={INK.cobalt} right={INK.navy} />)}</g>
          <g ref={bind("row-1")}>{[-0.5, 0.5].map((i) => <IsoCube key={i} cx={90 + i * gx} cy={404 - s * 1.5 - 3} s={s} top={INK.white} left={INK.cobalt} right={INK.navy} />)}</g>
          <g ref={bind("row-2")}><IsoCube cx={90} cy={404 - s * 3 - 6} s={s} top={INK.white} left={INK.cobalt} right={INK.navy} /></g>
          <g ref={bind("drop-group")} transform="translate(0 180)">
            <polygon points="90,-45 97,-33 83,-33" fill={INK.cobalt} />
            <IsoCube cx={90} cy={0} s={s} top={INK.yellow} left={INK.vermilion} right={INK.vermilionLo} topRef={bind("drop-top")} leftRef={bind("drop-left")} rightRef={bind("drop-right")} />
          </g>
          <rect x="16" y="434" width="148" height="3" fill={INK.navy} opacity="0.18" />
        </svg>
      );
    }
    case "mint": {
      const cell = 27; const gap = 5; const gx0 = (180 - (5 * cell + 4 * gap)) / 2;
      return (
        <svg viewBox="0 0 180 220" preserveAspectRatio="xMidYMid meet" aria-hidden="true" className="block h-full w-full">
          {MINT_COLORS.map((row, r) => row.map((col, c) => {
            const x = gx0 + c * (cell + gap); const y = 26 + r * (cell + gap);
            if (col === "PLUS") {
              return (
                <g key={`${r}-${c}`} ref={bind(`cell-${r}-${c}`)}>
                  <rect x={x} y={y} width={cell} height={cell} fill={INK.bone} />
                  <rect x={x + cell / 2 - 2} y={y + cell / 2 - 8} width="4" height="16" fill={INK.navy} />
                  <rect x={x + cell / 2 - 8} y={y + cell / 2 - 2} width="16" height="4" fill={INK.navy} />
                </g>
              );
            }
            return <rect key={`${r}-${c}`} ref={bind(`cell-${r}-${c}`)} x={x} y={y} width={cell} height={cell} fill={col} />;
          }))}
        </svg>
      );
    }
    case "nodes":
      return (
        <svg viewBox="0 0 180 404" preserveAspectRatio="xMidYMid meet" aria-hidden="true" className="block h-full w-full">
          {GRAPH_EDGES.map(([a, b], i) => (
            <line key={i} x1={GRAPH_NODES[a][0]} y1={GRAPH_NODES[a][1]} x2={GRAPH_NODES[b][0]} y2={GRAPH_NODES[b][1]} stroke={INK.dark} strokeWidth="1.5" opacity="0.8" />
          ))}
          <line ref={bind("pulse-line")} x1="90" y1="26" x2="90" y2="26" stroke={INK.green} strokeWidth="3.2" opacity="0" />
          <circle ref={bind("pulse-dot")} cx="90" cy="26" r="5" fill={INK.green} opacity="0" />
          {GRAPH_NODES.map(([x, y, rad, color], i) => (
            <g key={i}>
              <circle ref={bind(`nring-${i}`)} cx={x} cy={y} r={rad + 6} fill="none" stroke={INK.green} strokeWidth="2" opacity="0" />
              <circle ref={bind(`nfill-${i}`)} cx={x} cy={y} r={rad} fill={color} />
              <circle ref={bind(`ndot-${i}`)} cx={x} cy={y} r="3.4" fill={INK.bone} opacity="0" />
            </g>
          ))}
        </svg>
      );
    case "yield":
      return (
        <svg viewBox="0 0 180 440" preserveAspectRatio="xMidYMax meet" aria-hidden="true" className="block h-full w-full">
          {YIELD_BARS.map(([x, w, h, col, capH, capCol], i) => (
            <g key={i}>
              <rect ref={bind(`ybar-${i}`)} x={x} y={440 - h} width={w} height={h} fill={col} />
              <rect ref={bind(`ycap-${i}`)} x={x} y="0" width={w} height={capH} fill={capCol} opacity="0" />
            </g>
          ))}
        </svg>
      );
    case "signal": {
      const clipId = `${uid.replace(/[^a-zA-Z0-9_-]/g, "")}-sig`;
      return (
        <svg viewBox="0 0 180 310" preserveAspectRatio="xMinYMax slice" aria-hidden="true" className="block h-full w-full">
          <defs><clipPath id={clipId}><rect x="0" y="0" width="180" height="310" /></clipPath></defs>
          <g clipPath={`url(#${clipId})`}>
            {SIGNAL_RINGS.map(([rad, col], i) => <circle key={i} ref={bind(`sring-${i}`)} cx="0" cy="310" r={rad} fill={col} />)}
          </g>
        </svg>
      );
    }
    case "merge":
      return (
        <svg viewBox="0 0 180 404" preserveAspectRatio="xMidYMin meet" aria-hidden="true" className="block h-full w-full">
          <path d="M 38 0 L 38 145 C 38 232 90 242 90 296" fill="none" stroke={INK.cobalt} strokeWidth="25" />
          <path d="M 142 0 L 142 145 C 142 232 90 242 90 296" fill="none" stroke={INK.vermilion} strokeWidth="25" />
          <rect x="74" y="294" width="32" height="106" fill={INK.navy} />
          <path ref={bind("mflow-l")} d="M 38 0 L 38 145 C 38 232 90 242 90 292" fill="none" stroke={INK.bone} strokeWidth="5" strokeDasharray="16 44" strokeLinecap="round" />
          <path ref={bind("mflow-r")} d="M 142 0 L 142 145 C 142 232 90 242 90 292" fill="none" stroke={INK.yellow} strokeWidth="5" strokeDasharray="16 44" strokeLinecap="round" />
          <line ref={bind("mflow-m")} x1="90" y1="312" x2="90" y2="394" stroke={INK.sky} strokeWidth="5" strokeDasharray="14 28" strokeLinecap="round" />
          <rect x="64" y="292" width="52" height="14" rx="2" fill={INK.navy} />
          <rect ref={bind("mcollar-bar")} x="80" y="296" width="20" height="6" rx="3" fill={INK.yellow} />
        </svg>
      );
    case "chain":
      return (
        <svg viewBox="0 0 180 410" preserveAspectRatio="xMidYMid meet" aria-hidden="true" className="block h-full w-full">
          <g ref={bind("chain-rig")}>
            <rect x="63" y="52" width="54" height="124" rx="27" fill="none" stroke={INK.vermilion} strokeWidth="14" />
            <rect ref={bind("link-1")} x="63" y="152" width="54" height="124" rx="27" fill="none" stroke={INK.sky} strokeWidth="14" />
            <rect ref={bind("link-2")} x="63" y="252" width="54" height="124" rx="27" fill="none" stroke={INK.pink} strokeWidth="14" />
            <path d="M 90 176 A 27 27 0 0 0 117 149" fill="none" stroke={INK.vermilion} strokeWidth="14" />
            <path ref={bind("catch-1")} d="M 63 249 A 27 27 0 0 0 90 276" fill="none" stroke={INK.sky} strokeWidth="14" />
          </g>
        </svg>
      );
  }
}

/* ───────────────────────── shared poster body ───────────────────────── */

function usePosterLoop(id: PosterId, playing: boolean, phaseOffset: number, restartKey: number, rootRef: RefObject<HTMLElement | null>) {
  const handlesRef = useRef<AnimHandles>({ el: new Map(), lastHashStep: -1, lastLedgerCycle: -1 });
  const playingRef = useRef(playing);
  const restartOriginRef = useRef<number | null>(null);
  const prevRestartKeyRef = useRef(restartKey);

  useEffect(() => { playingRef.current = playing; }, [playing]);
  useEffect(() => {
    if (prevRestartKeyRef.current !== restartKey) {
      prevRestartKeyRef.current = restartKey;
      restartOriginRef.current = typeof performance !== "undefined" ? performance.now() : 0;
    }
  }, [restartKey]);

  const bind = useCallback((key: string) => (el: Element | null) => {
    if (el) handlesRef.current.el.set(key, el);
    else handlesRef.current.el.delete(key);
  }, []);

  useEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    const handles = handlesRef.current;
    const periodSec = PERIOD_SEC[id];
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    let originMs: number | null = null;
    let effectiveOffset = phaseOffset;

    const drawStill = () => {
      handles.lastHashStep = -1;
      handles.lastLedgerCycle = -1;
      applyPosterFrame(id, STILL_PHASE[id], handles, 0);
    };
    const tick = (nowMs: number) => {
      if (!playingRef.current || mq.matches || !visible) return;
      if (restartOriginRef.current !== null) { originMs = restartOriginRef.current; restartOriginRef.current = null; effectiveOffset = 0; }
      if (originMs === null) originMs = nowMs;
      const elapsedSec = Math.max(0, (nowMs - originMs) / 1000 + effectiveOffset);
      applyPosterFrame(id, (elapsedSec % periodSec) / periodSec, handles, Math.floor(elapsedSec / periodSec));
    };
    const sync = () => {
      if (playing && visible && !mq.matches) subscribeClock(tick);
      else { unsubscribeClock(tick); if (mq.matches) drawStill(); }
    };

    drawStill();
    const io = new IntersectionObserver((entries) => { visible = entries[entries.length - 1]?.isIntersecting ?? false; sync(); }, { threshold: 0.05 });
    io.observe(node);
    const onMotion = () => sync();
    mq.addEventListener("change", onMotion);
    sync();
    return () => { unsubscribeClock(tick); io.disconnect(); mq.removeEventListener("change", onMotion); };
  }, [id, phaseOffset, playing, rootRef]);

  return bind;
}

function Slot({ useLayout, className, children }: { useLayout: boolean; className?: string; children: ReactNode }) {
  if (!useLayout) return <div className={className}>{children}</div>;
  return <motion.div layout="position" transition={spring.smooth} className={className}>{children}</motion.div>;
}

function PosterFace({ data, playing, expanded, phaseOffset, restartKey, grainUrl, uid, rootRef, useMotionLayout }: {
  data: ProtocolPosterData; playing: boolean; expanded: boolean; phaseOffset: number;
  restartKey: number; grainUrl: string; uid: string; rootRef: RefObject<HTMLElement | null>; useMotionLayout: boolean;
}) {
  const bind = usePosterLoop(data.id, playing, phaseOffset, restartKey, rootRef);
  const style = TONE_STYLE[data.tone];
  const layout = data.layout ?? POSTER_BY_ID[data.id].layout ?? "top";

  const copyBlock = (
    <div className="px-[7%]">
      <h3 className={cn(PIXEL_FONT, "m-0 font-normal tracking-[-0.04em] whitespace-pre-line [text-wrap:initial] text-[clamp(26px,var(--u)*0.175,52px)] leading-[0.96]")}>
        {data.title}
      </h3>
      <p className="mt-[6%] font-sans text-[clamp(10px,var(--u)*0.052,13.5px)] leading-tight font-extrabold tracking-[0.04em] uppercase">+ {data.subtitle}</p>
      <p className="mt-[6%] font-sans text-[clamp(11px,var(--u)*0.056,14.5px)] leading-[1.32] font-normal">{data.description}</p>
      {expanded && <p className="mt-[4%] font-sans text-[clamp(11px,var(--u)*0.051,13.5px)] leading-[1.32] font-medium">{data.detail}</p>}
    </div>
  );

  const metaTop = layout !== "mint" ? (
    <div className="flex shrink-0 items-center justify-between px-[7%] pt-[6%] font-mono text-[clamp(9px,var(--u)*0.045,11.5px)] font-bold tracking-[0.04em] tabular-nums">
      <span>{data.index}</span><span>{data.code}</span>
    </div>
  ) : null;

  const footerBar = data.footer ? (
    <div className="mt-auto shrink-0 px-[7%] pb-[5.5%] pt-[3%]">
      <div className="flex items-center justify-between border-t pt-[5%] font-mono text-[clamp(9px,var(--u)*0.042,11px)] font-bold tracking-[0.05em] tabular-nums" style={{ borderColor: style.rule }}>
        <span>{data.footer[0]}</span><span>{data.footer[1]}</span>
      </div>
    </div>
  ) : null;

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden" style={{ backgroundColor: style.bg, color: style.ink }}>
      {layout === "mint" && (
        <svg viewBox="0 0 180 110" preserveAspectRatio="xMidYMin meet" aria-hidden="true" className="pointer-events-none absolute top-0 right-0 left-0 w-full">
          <circle cx="90" cy="-12" r="76" fill={INK.pink} />
          <circle cx="90" cy="-12" r="38" fill={style.bg} />
        </svg>
      )}
      {metaTop && <Slot useLayout={useMotionLayout}>{metaTop}</Slot>}
      {layout === "top" && (
        <>
          <Slot useLayout={useMotionLayout} className="relative z-10 mt-[9%] shrink-0">{copyBlock}</Slot>
          <Slot useLayout={useMotionLayout} className="relative mt-auto flex min-h-0 flex-1 items-end pt-[4%]"><PosterArt id={data.id} uid={uid} bind={bind} /></Slot>
          {footerBar && <Slot useLayout={useMotionLayout}>{footerBar}</Slot>}
        </>
      )}
      {layout === "mid" && (
        <>
          <Slot useLayout={useMotionLayout} className="relative z-10 mt-[4%] shrink-0 flex-[0_0_40%]"><PosterArt id={data.id} uid={uid} bind={bind} /></Slot>
          <Slot useLayout={useMotionLayout} className="relative z-10 mt-[5%] shrink-0">{copyBlock}</Slot>
          {footerBar && <Slot useLayout={useMotionLayout} className="mt-auto">{footerBar}</Slot>}
        </>
      )}
      {layout === "mint" && (
        <>
          <Slot useLayout={useMotionLayout} className="relative z-10 mt-[42%] shrink-0">
            <div className="mb-[5%] px-[7%] font-mono text-[clamp(9px,var(--u)*0.045,11.5px)] font-bold tracking-[0.04em]">{data.code}</div>
            {copyBlock}
          </Slot>
          <Slot useLayout={useMotionLayout} className="relative mt-auto flex min-h-0 flex-1 items-center py-[4%]"><PosterArt id={data.id} uid={uid} bind={bind} /></Slot>
          {footerBar && <Slot useLayout={useMotionLayout}>{footerBar}</Slot>}
        </>
      )}
      {layout === "ledger" && (
        <>
          <Slot useLayout={useMotionLayout} className="relative z-10 mt-[8%] shrink-0 px-[7%]">
            <h3 className={cn(PIXEL_FONT, "m-0 font-normal tracking-[-0.04em] [text-wrap:initial] text-[clamp(26px,var(--u)*0.17,50px)] leading-[0.96]")}>{data.title}</h3>
          </Slot>
          <Slot useLayout={useMotionLayout} className="relative z-10 my-[6%] flex min-h-0 flex-1 items-center"><PosterArt id={data.id} uid={uid} bind={bind} /></Slot>
          <Slot useLayout={useMotionLayout} className="relative z-10 shrink-0 px-[7%]">
            <p className="font-sans text-[clamp(10px,var(--u)*0.052,13.5px)] leading-tight font-extrabold tracking-[0.04em] uppercase">+ {data.subtitle}</p>
            <p className="mt-[4%] font-sans text-[clamp(11px,var(--u)*0.056,14.5px)] leading-[1.32]">{data.description}</p>
            {expanded && <p className="mt-[3%] font-sans text-[clamp(11px,var(--u)*0.051,13.5px)] leading-[1.32] font-medium">{data.detail}</p>}
          </Slot>
          {footerBar && <Slot useLayout={useMotionLayout}>{footerBar}</Slot>}
        </>
      )}
      {layout === "bottom" && (
        <>
          <Slot useLayout={useMotionLayout} className="relative z-10 mt-[4%] flex min-h-0 flex-1 items-center"><PosterArt id={data.id} uid={uid} bind={bind} /></Slot>
          <Slot useLayout={useMotionLayout} className="relative z-10 shrink-0 pt-[4%]">{copyBlock}</Slot>
          {footerBar && <Slot useLayout={useMotionLayout}>{footerBar}</Slot>}
        </>
      )}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10" style={{ backgroundImage: `url("${grainUrl}")`, mixBlendMode: "soft-light" }} />
    </div>
  );
}

const DIALOG_BUTTON = "grid size-11 cursor-pointer place-items-center rounded-md border border-border bg-background text-foreground transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none";

const posterProps = ({ id, title, subtitle, description, detail, code, index, tone }: ProtocolPosterData): ProtocolPosterProps => ({
  id, title, subtitle, description, detail, code, index, tone,
});

/* ───────────────────────── exported components ───────────────────────── */

/** A single tall protocol poster card that explains one blockchain idea with flat print geometry. */
export function ProtocolPoster({
  id, title, subtitle, description, detail, code, index, tone,
  playing = true, expanded = false, phaseOffset = 0, restartKey = 0, aspectClassName = "aspect-[1/4]", className,
}: ProtocolPosterProps) {
  const rootRef = useRef<HTMLElement>(null);
  const uid = useId();
  const base = POSTER_BY_ID[id];
  const data = useMemo<ProtocolPosterData>(() => ({
    ...base,
    title: title ?? base.title, subtitle: subtitle ?? base.subtitle, description: description ?? base.description,
    detail: detail ?? base.detail, code: code ?? base.code, index: index ?? base.index, tone: tone ?? base.tone,
  }), [base, code, description, detail, index, subtitle, title, tone]);
  const grainUrl = useMemo(() => paperGrain({ seed: `pps-${id}`, opacity: 0.22 }), [id]);

  return (
    <article ref={rootRef} data-poster-id={id} className={cn("relative w-full max-w-[320px] overflow-hidden [--u:100cqw] [container-type:inline-size]", aspectClassName, className)}>
      <PosterFace data={data} playing={playing} expanded={expanded} phaseOffset={phaseOffset} restartKey={restartKey} grainUrl={grainUrl} uid={uid} rootRef={rootRef} useMotionLayout={false} />
    </article>
  );
}

function PosterWallTile({ data, idx, isWide, stagger, playing, restartKey, onEnter, onLeave, onOpen, registerButton }: {
  data: ProtocolPosterData; idx: number; isWide: boolean; stagger: number; playing: boolean; restartKey: number;
  onEnter: (id: PosterId) => void; onLeave: (id: PosterId) => void; onOpen: (id: PosterId) => void;
  registerButton: (id: PosterId, el: HTMLButtonElement | null) => void;
}) {
  const rootRef = useRef<HTMLElement>(null);
  const uid = useId();
  const grainUrl = useMemo(() => paperGrain({ seed: `pps-${data.id}`, opacity: 0.22 }), [data.id]);

  return (
    <motion.article
      ref={rootRef}
      layout
      transition={spring.smooth}
      data-poster-id={data.id}
      data-wide={isWide ? "true" : undefined}
      onPointerEnter={() => onEnter(data.id)}
      onPointerLeave={() => onLeave(data.id)}
      className={cn(
        "relative aspect-[1/3] w-(--u) min-w-0 shrink-0 snap-start overflow-hidden",
        "@min-[760px]/wall:aspect-auto @min-[760px]/wall:w-auto @min-[760px]/wall:shrink @min-[760px]/wall:basis-0",
        isWide && "z-10",
      )}
      style={{ flexGrow: isWide ? 1.6 : 1 } as CSSProperties}
    >
      <PosterFace data={data} playing={playing} expanded={isWide} phaseOffset={idx * stagger} restartKey={restartKey} grainUrl={grainUrl} uid={uid} rootRef={rootRef} useMotionLayout />
      <button
        ref={(el) => registerButton(data.id, el)}
        type="button"
        aria-label={`Read more about ${data.title.replace(/\n/g, " ")}`}
        onClick={() => onOpen(data.id)}
        onFocus={() => onEnter(data.id)}
        onBlur={() => onLeave(data.id)}
        className="absolute inset-0 z-20 cursor-pointer bg-transparent focus-visible:z-30 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[#faf8f4] focus-visible:shadow-[inset_0_0_0_6px_#141210]"
      />
    </motion.article>
  );
}

/**
 * A 6×2 wall of flat-print protocol posters with no gaps. Hover or keyboard focus widens a
 * poster to 1.6× while its row neighbours narrow; clicking opens a reading dialog
 * with Left/Right stepping and Escape focus return.
 */
export function PosterSet({
  posters = DEFAULT_POSTERS, columns = 6, activeId: controlledActiveId, defaultActiveId = null,
  onActiveChange, stagger = 0.32, playing = true, className,
}: PosterSetProps) {
  const [uncontrolledActiveId, setUncontrolledActiveId] = useState<PosterId | null>(defaultActiveId);
  const [wideId, setWideId] = useState<PosterId | null>(null);
  const [restartCounts, setRestartCounts] = useState<Partial<Record<PosterId, number>>>({});
  const openerIdRef = useRef<PosterId | null>(null);
  const buttonsRef = useRef<Map<PosterId, HTMLButtonElement>>(new Map());
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  const isControlled = controlledActiveId !== undefined;
  const activeId = isControlled ? controlledActiveId : uncontrolledActiveId;
  const activeIndex = activeId ? posters.findIndex((p) => p.id === activeId) : -1;
  const activePoster = activeIndex >= 0 ? posters[activeIndex] : null;
  const safeColumns = Math.max(1, Math.min(12, Math.round(columns)));

  const setActive = useCallback((next: PosterId | null) => {
    if (!isControlled) setUncontrolledActiveId(next);
    onActiveChange?.(next);
  }, [isControlled, onActiveChange]);

  const registerButton = useCallback((id: PosterId, el: HTMLButtonElement | null) => {
    if (el) buttonsRef.current.set(id, el);
    else buttonsRef.current.delete(id);
  }, []);

  const handleEnter = useCallback((id: PosterId) => {
    setWideId(id);
    setRestartCounts((prev) => ({ ...prev, [id]: (prev[id] ?? 0) + 1 }));
  }, []);

  const handleLeave = useCallback((id: PosterId) => setWideId((cur) => (cur === id ? null : cur)), []);
  const handleOpen = useCallback((id: PosterId) => { openerIdRef.current = id; setActive(id); }, [setActive]);

  const stepActive = (delta: number) => {
    if (activeIndex < 0) return;
    const next = posters[(activeIndex + delta + posters.length) % posters.length];
    if (openerIdRef.current) openerIdRef.current = next.id;
    setActive(next.id);
  };

  const onDialogKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    stepActive(e.key === "ArrowRight" ? 1 : -1);
  };

  /** A poster opened from the wall gets focus back; otherwise Radix returns it to whatever opened the view. */
  const returnFocus = (e: Event) => {
    const button = openerIdRef.current ? buttonsRef.current.get(openerIdRef.current) : undefined;
    openerIdRef.current = null;
    if (!button) return;
    e.preventDefault();
    button.focus();
  };

  const rows = useMemo(() => {
    const result: ProtocolPosterData[][] = [];
    for (let i = 0; i < posters.length; i += safeColumns) result.push(posters.slice(i, i + safeColumns));
    return result;
  }, [posters, safeColumns]);

  return (
    <MotionConfig reducedMotion="user">
      <div role="region" aria-label="Protocol poster collection" data-poster-set className={cn("@container/wall relative w-full overflow-hidden bg-background text-foreground", className)}>
        <div
          style={{ "--cols": safeColumns } as CSSProperties}
          className="no-scrollbar flex w-full snap-x snap-mandatory overflow-x-auto [--u:min(62cqw,280px)] @min-[760px]/wall:flex-col @min-[760px]/wall:overflow-x-visible @min-[760px]/wall:[--u:calc(100cqw/var(--cols))]"
        >
          {rows.map((row, rowIdx) => (
            <div key={rowIdx} className="flex shrink-0 @min-[760px]/wall:w-full @min-[760px]/wall:[aspect-ratio:var(--cols)/4]">
              {row.map((poster, colIdx) => (
                <PosterWallTile
                  key={poster.id}
                  data={poster}
                  idx={rowIdx * safeColumns + colIdx}
                  isWide={wideId === poster.id}
                  stagger={stagger}
                  playing={playing}
                  restartKey={restartCounts[poster.id] ?? 0}
                  onEnter={handleEnter}
                  onLeave={handleLeave}
                  onOpen={handleOpen}
                  registerButton={registerButton}
                />
              ))}
              {row.length < safeColumns ? (
                <div aria-hidden="true" className="hidden basis-0 @min-[760px]/wall:block" style={{ flexGrow: safeColumns - row.length }} />
              ) : null}
            </div>
          ))}
        </div>

        <Dialog.Root open={activePoster !== null} onOpenChange={(open) => { if (!open) setActive(null); }}>
          <AnimatePresence>
            {activePoster ? (
              <Dialog.Portal forceMount>
                <Dialog.Overlay asChild forceMount>
                  <motion.div
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                    transition={{ duration: duration.quick, ease: ease.out }}
                    className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm"
                  />
                </Dialog.Overlay>
                <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center p-3 sm:p-6">
                  <Dialog.Content
                    asChild
                    forceMount
                    onKeyDown={onDialogKeyDown}
                    onOpenAutoFocus={(e) => { e.preventDefault(); closeBtnRef.current?.focus(); }}
                    onCloseAutoFocus={returnFocus}
                  >
                    <motion.div
                      data-poster-dialog
                      initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }}
                      transition={{ duration: duration.base, ease: ease.out }}
                      className="pointer-events-auto relative max-h-[calc(100dvh-1.5rem)] w-full max-w-3xl overflow-y-auto overscroll-contain rounded-xl border border-border bg-card p-5 text-card-foreground shadow-xl outline-none md:p-8"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <p className="font-mono text-xs font-semibold tracking-wider text-muted-foreground tabular-nums">
                          {activePoster.index} / {String(posters.length).padStart(2, "0")} · {activePoster.code}
                        </p>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button type="button" aria-label="Previous poster" onClick={() => stepActive(-1)} className={DIALOG_BUTTON}>
                            <ChevronLeft className="size-4" aria-hidden="true" />
                          </button>
                          <button type="button" aria-label="Next poster" onClick={() => stepActive(1)} className={DIALOG_BUTTON}>
                            <ChevronRight className="size-4" aria-hidden="true" />
                          </button>
                          <Dialog.Close ref={closeBtnRef} aria-label="Close reading view" className={DIALOG_BUTTON}>
                            <X className="size-4" aria-hidden="true" />
                          </Dialog.Close>
                        </div>
                      </div>
                      <motion.div
                        key={activePoster.id}
                        initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                        transition={{ duration: duration.base, ease: ease.out }}
                        className="mt-5 grid gap-6 sm:grid-cols-[160px_1fr] md:gap-8"
                      >
                        <div aria-hidden="true" className="hidden sm:block">
                          <ProtocolPoster {...posterProps(activePoster)} playing={playing} />
                        </div>
                        <div className="min-w-0">
                          <Dialog.Title className={cn(PIXEL_FONT, "text-4xl font-normal tracking-tight text-foreground sm:text-5xl")}>
                            {activePoster.title.replace(/\n/g, " ")}
                          </Dialog.Title>
                          <p className="mt-2 text-xs font-extrabold tracking-[0.06em] text-text-secondary uppercase">+ {activePoster.subtitle}</p>
                          <Dialog.Description className="mt-4 max-w-[54ch] text-base leading-relaxed font-medium text-foreground">
                            {activePoster.description} {activePoster.detail}
                          </Dialog.Description>
                          <div className="mt-4 space-y-3 border-t border-border pt-4 text-sm leading-relaxed text-text-secondary">
                            {activePoster.reading.map((para) => <p key={para} className="max-w-[60ch]">{para}</p>)}
                          </div>
                        </div>
                      </motion.div>
                    </motion.div>
                  </Dialog.Content>
                </div>
              </Dialog.Portal>
            ) : null}
          </AnimatePresence>
        </Dialog.Root>
      </div>
    </MotionConfig>
  );
}
