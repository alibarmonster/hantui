"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from "react";
import { AlertCircle, Building2, Check, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { observeTheme } from "@/lib/color";
import { createDotGrid, type DotGrid } from "@/lib/dot-grid";
import {
  BIRD_MASK,
  FLIGHT_BOUNDS,
  FLIGHT_STEPS,
  birdMask,
  birdPose,
  type BirdAnchors,
  type BirdHeadPose,
} from "@/lib/flight";
import { runCanvasLoop, type CanvasLoop } from "@/lib/glyph/canvas-loop";
import { hashSeed } from "@/lib/random";
import { cn } from "@/lib/utils";

/** Lifecycle state of the sign-in flow. */
export type DotBirdSignInState = "idle" | "pending" | "success" | "error";

/** Values passed to `onSubmit` when the built-in form is submitted. */
export interface DotBirdSignInValues {
  /** Email address entered by the user. */
  email: string;
  /** Password entered by the user. Never stored or transmitted by this component. */
  password: string;
  /** Whether the remember-me checkbox is checked. */
  remember: boolean;
}

/** Validation or submission error displayed in the form. */
export interface DotBirdSignInError {
  /** Field the error applies to, used to link `aria-describedby` and move focus. */
  field?: "email" | "password" | "form";
  /** Human-readable error message. */
  message: string;
}

/** A single text link inside the sign-in card. */
export interface DotBirdSignInLink {
  /** Visible link label. */
  label: string;
  /** Link destination URL. */
  href: string;
}

/** Optional sign-up link rendered at the top of the card. */
export interface DotBirdSignInSignUpLink extends DotBirdSignInLink {
  /** Short lead-in text before the link, e.g. `"New here?"`. */
  prompt?: string;
}

/** Links shown in the built-in form card. */
export interface DotBirdSignInLinks {
  /** Top-right sign-up prompt and link. */
  signUp?: DotBirdSignInSignUpLink;
  /** Forgot-password link aligned beside "Remember me". */
  forgot?: DotBirdSignInLink;
  /** Small legal or helper links below the submit button. */
  footer?: readonly DotBirdSignInLink[];
}

/** Customizable labels, placeholders and messages for the built-in form. */
export interface DotBirdSignInTexts {
  /** Heading at the top of the card. @default "Good to see you" */
  cardTitle?: string;
  /** Supporting line below the card heading. @default "Two fields and you are inside." */
  cardSubtitle?: string;
  /** Neutral single-sign-on button text. @default "Continue with your work account" */
  accountButton?: string;
  /** Divider text between the work-account button and the email form. @default "or" */
  divider?: string;
  /** Label for the email input. @default "Email" */
  emailLabel?: string;
  /** Placeholder for the email input. @default "you@example.com" */
  emailPlaceholder?: string;
  /** Label for the password input. @default "Password" */
  passwordLabel?: string;
  /** Placeholder for the password input. @default "Enter your password" */
  passwordPlaceholder?: string;
  /** Accessible label for revealing the password. @default "Show password" */
  showPassword?: string;
  /** Accessible label for concealing the password. @default "Hide password" */
  hidePassword?: string;
  /** Label for the remember-me checkbox. @default "Remember me" */
  rememberLabel?: string;
  /** Submit button label while idle or after an error. @default "Sign in" */
  submitLabel?: string;
  /** Submit button label while `state="pending"`. @default "Signing in..." */
  pendingLabel?: string;
  /** Status message displayed when `state="success"`. @default "You are signed in." */
  successMessage?: string;
  /** Error shown when the email field is empty or malformed. @default "Enter a valid email address." */
  emailRequired?: string;
  /** Error shown when the password field is empty. @default "Enter your password." */
  passwordRequired?: string;
}

/** Palette overrides for the sky, dot grid and form card. */
export interface DotBirdSignInColors {
  /** Base sky background color. @default "#1646b6" */
  sky?: string;
  /** Lighter horizon glow mixed into the sky gradient. @default "#3b76e8" */
  skyGlow?: string;
  /** Brightest dot color (bird outline and bright stripes). @default "#ffffff" */
  dot?: string;
  /** Secondary dot color (finer stripes and cloud highlights). @default "#9cc4ff" */
  dotMuted?: string;
  /** Form card surface background. @default "#f7f9fc" */
  card?: string;
  /** Primary text color inside the form card. @default "#0f172a" */
  cardInk?: string;
  /** Primary submit button background. @default "#0f172a" */
  accent?: string;
  /** Primary submit button label color. @default "#f8fafc" */
  accentInk?: string;
}

/** Props of `DotBirdSignIn`. Other attributes go to the outer section. */
export interface DotBirdSignInProps extends Omit<ComponentProps<"section">, "children" | "onSubmit" | "title" | "ref"> {
  /** Main display headline in the lower left of the sky panel. @default "Come in," */
  title?: string;
  /** Second line of the headline rendered in italics. @default "it is windy out." */
  emphasis?: string;
  /** Short supporting copy under the display headline. @default "Hang your coat anywhere. Everything is where you left it yesterday." */
  description?: string;
  /** Brand mark or wordmark rendered at the top left of the sky and top of the card. */
  brand?: ReactNode;
  /** Called with `{ email, password, remember }` on submit. Never stores or sends data on its own. */
  onSubmit?: (values: DotBirdSignInValues) => void | Promise<unknown>;
  /** Called when the neutral work-account button is clicked. */
  onAccount?: () => void | Promise<unknown>;
  /** Controlled state of the sign-in flow. */
  state?: DotBirdSignInState;
  /** Initial state when uncontrolled. @default "idle" */
  defaultState?: DotBirdSignInState;
  /** Called whenever the state changes. */
  onStateChange?: (state: DotBirdSignInState) => void;
  /** External error shown in the form, linked with `aria-describedby` and focused automatically. */
  error?: DotBirdSignInError | null;
  /** Optional sign-up, forgot-password and legal links. */
  links?: DotBirdSignInLinks;
  /** Text overrides for every label, placeholder and status line in the built-in form. */
  texts?: DotBirdSignInTexts;
  /** Show thin corner registration brackets and three numbered tags tracking beak, wing and tail. @default true */
  annotations?: boolean;
  /** Custom palette for the sky, dot grid and form card. */
  colors?: DotBirdSignInColors;
  /** Seed for the drifting dotted clouds and scatter patterns. @default 1 */
  seed?: string | number;
  /** Replaces the entire built-in form inside the card. */
  children?: ReactNode;
  /** Additional classes for the outer section. */
  className?: string;
}

/* -------------------------------------------------------------------------- defaults & helpers */

const DEFAULT_COLORS: Required<DotBirdSignInColors> = {
  sky: "#1646b6",
  skyGlow: "#3b76e8",
  dot: "#ffffff",
  dotMuted: "#a4c8ff",
  card: "#f7f9fc",
  cardInk: "#0f172a",
  accent: "#0f172a",
  accentInk: "#f8fafc",
};

const DEFAULT_TEXTS: Required<DotBirdSignInTexts> = {
  cardTitle: "Good to see you",
  cardSubtitle: "Two fields and you are inside.",
  accountButton: "Continue with your work account",
  divider: "or",
  emailLabel: "Email",
  emailPlaceholder: "you@example.com",
  passwordLabel: "Password",
  passwordPlaceholder: "Enter your password",
  showPassword: "Show password",
  hidePassword: "Hide password",
  rememberLabel: "Remember me",
  submitLabel: "Sign in",
  pendingLabel: "Signing in...",
  successMessage: "You are signed in.",
  emailRequired: "Enter a valid email address.",
  passwordRequired: "Enter your password.",
};

const DEFAULT_LINKS: DotBirdSignInLinks = {
  signUp: { prompt: "New here?", label: "Sign up", href: "#sign-up" },
  forgot: { label: "Forgot password?", href: "#forgot" },
  footer: [
    { label: "Terms of Service", href: "#terms" },
    { label: "Privacy Policy", href: "#privacy" },
  ],
};

/** Most dots drawn at once; clouds give way to the bird. */
const MAX_MARKS = 6000;
/** Widest bird box in cells, so a very large screen stays within `MAX_MARKS`. */
const MAX_FIT = 112;
/** Share of the bird box the bird covers at its widest. */
const BIRD_COVER = 0.43;
/** The container width (52rem) at which the sky and the card sit side by side. */
const WIDE_WIDTH = 832;
const BAND_HEIGHT = 220;
const DOT_SHARE = 0.86;
const STEP_INTERVAL = 1 / 20; // 20 fps stepped dot animation
const IDLE_BEAT_SECONDS = 4.0;
const PENDING_BEAT_SECONDS = 1.65;
const RING_CYCLE_SECONDS = 9.0;
const RING_DURATION_SECONDS = 1.25;
const HEAD_BLEND_SECONDS = 0.28;
const CLOUD_SPEED_PX = 9;
const STILL_STEP = 2;
const CLIMB = -40;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
const clamp01 = (v: number) => clamp(v, 0, 1);

/** Seeded value noise in [0, 1] that repeats every `period` lattice steps across. */
function cloudNoise(x: number, y: number, period: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const hash = (a: number, b: number) => {
    let h = Math.imul(a % period, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1) ^ seed;
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
  };

  const a = hash(ix, iy);
  const b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1);
  const d = hash(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/** Deterministic per-cell scatter angle/magnitude for pulse ring disturbance. */
function cellHash(i: number, seed: number): number {
  let h = Math.imul(i + 1, 0x2c1b3c6d) ^ seed;
  h = Math.imul(h ^ (h >>> 15), 0x7feb352d);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/** A box in CSS px, measured from the top left of the section. */
interface Area {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Where everything sits for one size of the section. */
interface Stage {
  /** Dot pitch in CSS px. */
  cell: number;
  cols: number;
  rows: number;
  /** True when the sky and the card sit side by side. */
  wide: boolean;
  /** Width of the visible sky in CSS px. */
  skyWidth: number;
  /** Side of the square bird box in cells. */
  fit: number;
  /** Center of the bird box in cells. */
  cx: number;
  cy: number;
  /** Top and bottom of the free sky, between the brand and the headline, in CSS px. */
  top: number;
  bottom: number;
}

/** Fits the grid and the bird into the sky that the card, brand and headline leave free. */
function layoutStage(width: number, height: number, brand: Area | null, headline: Area | null): Stage {
  const safeW = Math.max(60, width);
  const safeH = Math.max(60, height);
  const wide = safeW >= WIDE_WIDTH;
  const skyWidth = wide ? safeW - Math.min(400, safeW * 0.44) : safeW;
  const skyHeight = wide ? safeH : Math.min(safeH, BAND_HEIGHT);

  const top = wide ? (brand?.bottom ?? 56) + 4 : 4;
  const bottom = wide ? Math.max(top + 200, (headline?.top ?? safeH - 200) - 2) : skyHeight - 4;
  const fitPx = wide ? Math.min(skyWidth * 0.82, (bottom - top) * 0.94) : Math.min(skyHeight - 28, safeW * 0.5);
  // About 96 cells across the bird box on wide screens, so the bird is 64 dots or more across.
  const cell = wide ? clamp(Math.floor(fitPx / 96), 4, 8) : clamp(Math.floor(fitPx / 52), 3, 6);
  const fit = clamp(Math.floor(fitPx / cell), 24, MAX_FIT);
  const centerX = wide ? skyWidth * 0.5 : safeW - fitPx * 0.5 - 12;
  const centerY = wide ? (top + bottom) / 2 : fitPx * 0.5 + 6;

  return {
    cell,
    cols: Math.ceil(safeW / cell),
    rows: Math.ceil(skyHeight / cell),
    wide,
    skyWidth,
    fit,
    cx: centerX / cell,
    cy: centerY / cell,
    top,
    bottom,
  };
}

/** 0 where clouds must stay away (brand, headline, card), 1 beside them, 2 in open sky. */
function paintClearing(stage: Stage, keepOut: readonly Area[]): Uint8Array {
  const { cols, rows, cell, skyWidth } = stage;
  const out = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    const y = (r + 0.5) * cell;
    for (let c = 0; c < cols; c++) {
      const x = (c + 0.5) * cell;
      let near = Infinity;
      for (const area of keepOut) {
        const dx = Math.max(0, area.left - x, x - area.right);
        const dy = Math.max(0, area.top - y, y - area.bottom);
        near = Math.min(near, Math.hypot(dx, dy));
      }
      if (x > skyWidth || near < 18) continue;
      out[r * cols + c] = near < 56 ? 1 : 2;
    }
  }
  return out;
}

/**
 * The cloud layer for one stage: 0 empty, 1 faint, 2 bright. Long thin streaks that repeat across
 * the width, so drifting is only a column offset. Big skies get fewer streaks, not more dots.
 */
function paintClouds(stage: Stage, clearing: Uint8Array, seed: number): Uint8Array {
  const { cols, rows, cell, fit } = stage;
  const density = new Float32Array(cols * rows);
  const span = cols * cell;
  const streaks = Math.max(2, Math.round(span / 150));
  const banks = Math.max(2, Math.round(span / 430));
  // How many open cells fall in each hundredth of density.
  const spread = new Uint32Array(101);
  for (let r = 0; r < rows; r++) {
    const y = r * cell;
    const share = r / rows;
    // Heavier along the top edge and near the horizon, open around the bird.
    const lift = Math.max(0, 0.22 - share) * 0.55 + Math.max(0, share - 0.7) * 0.4;
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const u = c / cols;
      const streak = cloudNoise(u * streaks, y / 13, streaks, seed);
      const wisp = cloudNoise(u * streaks * 4, y / 8, streaks * 4, seed ^ 0x2545f491);
      const bank = cloudNoise(u * banks, y / 78, banks, seed ^ 0x517cc1b7);
      density[i] = streak * 0.46 + wisp * 0.14 + bank * 0.4 + lift;
      if (clearing[i]) spread[Math.round(clamp01(density[i]) * 100)]++;
    }
  }

  // Raise the edge of the streaks until they fit in what the bird leaves over. The faint fringe
  // skips every other column, so about a third of the cells counted here stay empty.
  const budget = (MAX_MARKS - Math.round(BIRD_COVER * fit * fit)) * 1.5;
  let edge = 100;
  let count = 0;
  while (edge > 63 && count + spread[edge] <= budget) count += spread[edge--];
  const low = (edge + 1) / 100;

  const out = new Uint8Array(cols * rows);
  for (let i = 0; i < out.length; i++) {
    const r = Math.floor(i / cols);
    const c = i - r * cols;
    if (density[i] > low + 0.07) out[i] = 2;
    else if (density[i] > low) out[i] = c & 1 ? 0 : 1;
    // A sparse weave of single dots between the streaks.
    else if (density[i] > 0.5 && (c & 3) === 0 && (r & 3) === 0) out[i] = 1;
  }
  return out;
}

/** The palette in the order the mask classes and clouds use it (color number 1 is the first). */
function birdPalette(dot: string, muted: string, ink: string): readonly string[] {
  const fade = (color: string, share: number) => `color-mix(in srgb, ${color} ${share}%, transparent)`;
  return [
    dot, // 1: outline
    fade(dot, 88), // 2: dense stripe
    fade(muted, 76), // 3: fine stripe
    fade(muted, 66), // 4: far wing
    fade(muted, 34), // 5: bright cloud
    fade(muted, 19), // 6: faint cloud
    ink, // 7: outline and dense stripe over the pale card
    fade(ink, 58), // 8: the rest of the bird over the card
  ];
}

interface LiveState {
  state: DotBirdSignInState;
  head: BirdHeadPose;
  annotations: boolean;
  palette: readonly string[];
  seedNum: number;
}

/* -------------------------------------------------------------------------- component */

/** Neutral mark that stands in until you pass your own brand. */
function DefaultMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className={className} fill="currentColor">
      <path d="M2 11.5 9 9l3-6.5L13.5 9 18 10.5l-5 1.8L8.5 17l-.8-4.4z" />
    </svg>
  );
}

/**
 * A split sign-in screen backed by a deep blue sky of drifting square dots where an articulated
 * bird beats its wings, turns its head away while you type a password, peeks when you reveal it,
 * breaks into dots on error and flies across the card on success.
 */
export function DotBirdSignIn({
  title = "Come in,",
  emphasis = "it is windy out.",
  description = "Hang your coat anywhere. Everything is where you left it yesterday.",
  brand,
  onSubmit,
  onAccount,
  state,
  defaultState = "idle",
  onStateChange,
  error,
  links = DEFAULT_LINKS,
  texts,
  annotations = true,
  colors,
  seed = 1,
  children,
  className,
  style,
  onClick,
  ...props
}: DotBirdSignInProps) {
  const mergedColors: Required<DotBirdSignInColors> = {
    sky: colors?.sky ?? DEFAULT_COLORS.sky,
    skyGlow: colors?.skyGlow ?? DEFAULT_COLORS.skyGlow,
    dot: colors?.dot ?? DEFAULT_COLORS.dot,
    dotMuted: colors?.dotMuted ?? DEFAULT_COLORS.dotMuted,
    card: colors?.card ?? DEFAULT_COLORS.card,
    cardInk: colors?.cardInk ?? DEFAULT_COLORS.cardInk,
    accent: colors?.accent ?? DEFAULT_COLORS.accent,
    accentInk: colors?.accentInk ?? DEFAULT_COLORS.accentInk,
  };

  const t: Required<DotBirdSignInTexts> = { ...DEFAULT_TEXTS, ...texts };

  const uid = useId();
  const emailId = `${uid}-email`;
  const passwordId = `${uid}-password`;
  const rememberId = `${uid}-remember`;
  const emailErrorId = `${uid}-email-error`;
  const passwordErrorId = `${uid}-password-error`;
  const formErrorId = `${uid}-form-error`;
  const statusId = `${uid}-status`;

  const [ownState, setOwnState] = useState<DotBirdSignInState>(defaultState);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<"none" | "email" | "password">("none");
  const [localError, setLocalError] = useState<DotBirdSignInError | null>(null);

  const currentState: DotBirdSignInState = state ?? ownState;
  // The form's own checks still show while a controlled `error` is empty.
  const activeError: DotBirdSignInError | null = error ?? (currentState === "error" ? localError : null);
  const errorField = activeError?.field;
  const errorMessage = activeError?.message;
  const hasCustomForm = children !== undefined && children !== null;

  // Derive the bird's reactive head pose purely from form interaction state.
  const targetHead: BirdHeadPose =
    focusedField === "password"
      ? showPassword
        ? "peek"
        : "away"
      : showPassword && password.length > 0
        ? "peek"
        : focusedField === "email"
          ? "right"
          : "forward";

  const rootRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const formAlertRef = useRef<HTMLDivElement>(null);

  // Annotation overlay refs (updated directly from the canvas loop with zero React re-renders).
  const brandRef = useRef<HTMLDivElement>(null);
  const headlineRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<SVGPathElement>(null);
  const leaderRef = useRef<SVGPathElement>(null);
  const tagBeakRef = useRef<HTMLSpanElement>(null);
  const tagWingRef = useRef<HTMLSpanElement>(null);
  const tagTailRef = useRef<HTMLSpanElement>(null);

  const attemptRef = useRef(0);
  const mountedRef = useRef(true);
  const pulseTriggerRef = useRef<(clientX?: number, clientY?: number) => void>(() => {});
  const errorScatterRef = useRef<() => void>(() => {});
  const redrawRef = useRef<() => void>(() => {});
  const prevStateRef = useRef<DotBirdSignInState>(currentState);

  const seedNum = hashSeed(seed);

  const liveRef = useRef<LiveState>({
    state: currentState,
    head: targetHead,
    annotations,
    palette: birdPalette(mergedColors.dot, mergedColors.dotMuted, mergedColors.sky),
    seedNum,
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      attemptRef.current = -1;
    };
  }, []);

  // Keep live ref synced with props/state and trigger error scatter when entering error state.
  useEffect(() => {
    liveRef.current = {
      state: currentState,
      head: targetHead,
      annotations,
      palette: birdPalette(mergedColors.dot, mergedColors.dotMuted, mergedColors.sky),
      seedNum,
    };
    if (currentState === "error" && prevStateRef.current !== "error") {
      errorScatterRef.current();
    }
    prevStateRef.current = currentState;
    redrawRef.current();
  }, [currentState, targetHead, annotations, mergedColors.dot, mergedColors.dotMuted, mergedColors.sky, seedNum, title, emphasis, description]);

  // Focus the offending field (or alert box) whenever an error appears.
  useEffect(() => {
    if (errorMessage === undefined) return;
    if (errorField === "email") {
      emailRef.current?.focus();
    } else if (errorField === "password") {
      passwordRef.current?.focus();
    } else {
      formAlertRef.current?.focus();
    }
  }, [errorField, errorMessage]);

  // Single rAF canvas loop driving the drifting clouds, 24-step dot bird, pulse ring and tracked tags.
  useEffect(() => {
    const host = rootRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;

    let grid: DotGrid | null = null;
    let loop: CanvasLoop | null = null;
    let stage = layoutStage(host.clientWidth || 960, host.clientHeight || 640, null, null);
    let clouds: Uint8Array = new Uint8Array(0);
    let clearing: Uint8Array = new Uint8Array(0);
    let cloudSeed = liveRef.current.seedNum;

    let beatStep = STILL_STEP;
    let stepAccum = 0;
    let cloudTime = 0;
    let ringClock = 0;
    let ringActive = false;
    let ringAge = 0;
    let ringOriginX = stage.cx;
    let ringOriginY = stage.cy;

    // Smooth head transition state.
    let headFrom: BirdHeadPose = liveRef.current.head;
    let headTo: BirdHeadPose = liveRef.current.head;
    let headT = 1;

    // Success fly-out progress (0 = centered, 1 = flown past right edge).
    let flyOut = liveRef.current.state === "success" ? 1 : 0;

    // The measuring frame eases after the wings instead of jumping with them.
    let frameBox: Area | null = null;

    /** A child's box in the section's own px, also when an ancestor is scaled. */
    const measure = (element: HTMLElement | null): Area | null => {
      if (!element) return null;
      const base = host.getBoundingClientRect();
      const rect = element.getBoundingClientRect();
      if (!rect.width || !rect.height || !base.width) return null;
      const scale = base.width / (host.offsetWidth || base.width);
      return {
        left: (rect.left - base.left) / scale,
        top: (rect.top - base.top) / scale,
        right: (rect.right - base.left) / scale,
        bottom: (rect.bottom - base.top) / scale,
      };
    };

    const arrange = (width: number, height: number) => {
      const brandArea = measure(brandRef.current);
      const headlineArea = measure(headlineRef.current);
      stage = layoutStage(width, height, brandArea, headlineArea);
      cloudSeed = liveRef.current.seedNum;
      clearing = paintClearing(stage, [brandArea, headlineArea].filter((area): area is Area => area !== null));
      clouds = paintClouds(stage, clearing, cloudSeed);
      frameBox = null;
      if (!grid || grid.cols !== stage.cols || grid.rows !== stage.rows) {
        grid = createDotGrid(canvas, {
          cols: stage.cols,
          rows: stage.rows,
          cell: stage.cell,
          colors: liveRef.current.palette,
          mark: "square",
          dot: DOT_SHARE,
        });
      }
      // A new canvas size always needs a full repaint.
      grid.place({ x: 0, y: 0, cell: stage.cell });
      grid.invalidate();
    };

    const updateAnnotations = (bird: Area, left: number, top: number, side: number, anchors: BirdAnchors, show: boolean) => {
      const visible = show && stage.wide && flyOut < 0.08;
      const frame = frameRef.current;
      const leaders = leaderRef.current;
      const tags = [tagBeakRef.current, tagWingRef.current, tagTailRef.current];
      const opacity = visible ? "1" : "0";
      if (frame) frame.style.opacity = opacity;
      if (leaders) leaders.style.opacity = opacity;
      for (const tag of tags) if (tag) tag.style.opacity = opacity;
      if (!visible) return;

      const pad = 14;
      const limit = { left: 40, top: stage.top + 8, right: stage.skyWidth - 40, bottom: stage.bottom - 14 };
      const goal = {
        left: Math.max(limit.left, bird.left - pad),
        top: Math.max(limit.top, bird.top - pad),
        right: Math.min(limit.right, bird.right + pad),
        bottom: Math.min(limit.bottom, bird.bottom + pad),
      };
      const box: Area = frameBox
        ? {
            left: frameBox.left + (goal.left - frameBox.left) * 0.3,
            top: frameBox.top + (goal.top - frameBox.top) * 0.3,
            right: frameBox.right + (goal.right - frameBox.right) * 0.3,
            bottom: frameBox.bottom + (goal.bottom - frameBox.bottom) * 0.3,
          }
        : goal;
      frameBox = box;

      const n = (v: number) => v.toFixed(1);
      const arm = 12;
      const dot = (x: number, y: number) => `M${n(x - 2)} ${n(y - 2)}h4v4h-4z`;
      const base = Math.min(stage.bottom - 2, box.bottom + 12);
      const side2 = Math.min(stage.skyWidth - 16, box.right + 14);
      const middle = (box.left + box.right) / 2;
      frame?.setAttribute(
        "d",
        `M${n(box.left)} ${n(box.top + arm)}v${-arm}h${arm}` +
          `M${n(box.right - arm)} ${n(box.top)}h${arm}v${arm}` +
          `M${n(box.right)} ${n(box.bottom - arm)}v${arm}h${-arm}` +
          `M${n(box.left + arm)} ${n(box.bottom)}h${-arm}v${-arm}` +
          `M${n(box.left + 8)} ${n(base)}H${n(box.right - 8)}${dot(middle, base)}` +
          `M${n(side2)} ${n(box.top + 8)}V${n(box.bottom - 8)}`,
      );

      const at = (p: { x: number; y: number }) => ({
        x: left + (p.x / FLIGHT_BOUNDS) * side,
        y: top + (p.y / FLIGHT_BOUNDS) * side,
      });
      // With the beak turned back over the shoulder, the line stops at the back of the head.
      const beak = at(anchors.beak.x < anchors.eye.x ? { x: anchors.eye.x + 5, y: anchors.eye.y } : anchors.beak);
      const marks = [
        { point: beak, x: side2 + 8, y: beak.y - 34 },
        { point: at(anchors.wingTip), x: box.left - 32, y: at(anchors.wingTip).y + 30 },
        { point: at(anchors.tail), x: box.left - 32, y: at(anchors.tail).y - 6 },
      ];
      let lines = "";
      marks.forEach((mark, index) => {
        const x = clamp(mark.x, 8, stage.skyWidth - 30);
        const y = clamp(mark.y, stage.top + 4, Math.max(stage.top + 4, box.bottom - 26));
        const tag = tags[index];
        if (tag) tag.style.transform = `translate3d(${n(x)}px, ${n(y)}px, 0)`;
        lines += `M${n(x + 11)} ${n(y + 9)}V${n(mark.point.y)}H${n(mark.point.x)}${dot(mark.point.x, mark.point.y)}`;
      });
      leaders?.setAttribute("d", lines);
    };

    const paintFrame = (still: boolean, dpr: number) => {
      if (!grid) return;
      const live = liveRef.current;
      grid.setColors(live.palette);
      if (live.seedNum !== cloudSeed) {
        cloudSeed = live.seedNum;
        clouds = paintClouds(stage, clearing, cloudSeed);
      }

      const { cols, rows, cell, fit } = stage;
      const easeFly = flyOut * flyOut * (3 - 2 * flyOut);
      const stepToDraw = still ? STILL_STEP : beatStep;
      const pose = birdPose(stepToDraw, {
        head: headTo,
        headBlend: headT < 1 ? { from: headFrom, to: headTo, t: headT } : undefined,
        tilt: CLIMB - easeFly * 6,
      });
      const mask = birdMask(pose, fit, fit);

      // On success the bird leaves across the card, rising a little.
      const startC = Math.round(stage.cx - fit / 2 + easeFly * cols);
      const startR = Math.round(stage.cy - fit / 2 - easeFly * rows * 0.12);

      const driftCols = still ? 0 : Math.floor((cloudTime * CLOUD_SPEED_PX) / cell) % cols;
      const ringProgress = ringActive ? clamp01(ringAge / RING_DURATION_SECONDS) : -1;
      const ringRadius = ringProgress >= 0 ? ringProgress * (fit * 0.86) : -1;
      const ringBand = Math.max(2.4, fit * 0.05);
      const ringFade = ringProgress >= 0 ? Math.sin(ringProgress * Math.PI) : 0;
      const wake = ringBand * 6;

      const colorArr = grid.color;
      const sizeArr = grid.size;
      const targetArr = grid.target;
      const dxArr = grid.dx;
      const dyArr = grid.dy;
      const seedN = live.seedNum;

      let birdMarks = 0;
      for (let i = 0; i < mask.length; i++) if (mask[i] !== BIRD_MASK.empty) birdMarks++;
      let cloudBudget = MAX_MARKS - birdMarks;

      let minC = cols;
      let maxC = 0;
      let minR = rows;
      let maxR = 0;

      const put = (i: number, color: number, size: number) => {
        colorArr[i] = color;
        sizeArr[i] = size;
        targetArr[i] = size;
      };

      for (let r = 0; r < rows; r++) {
        const mr = r - startR;
        const inBirdRow = mr >= 0 && mr < fit;
        const rowOff = r * cols;

        for (let c = 0; c < cols; c++) {
          const i = rowOff + c;
          const mc = c - startC;
          const birdVal = inBirdRow && mc >= 0 && mc < fit ? mask[mr * fit + mc] : BIRD_MASK.empty;
          dxArr[i] = 0;
          dyArr[i] = 0;

          let onRing = 0;
          let behind = 0;
          if (ringRadius >= 0) {
            const dist = Math.hypot(c - ringOriginX, r - ringOriginY);
            const gap = Math.abs(dist - ringRadius);
            if (gap < ringBand) onRing = (1 - gap / ringBand) * ringFade;
            if (dist < ringRadius && ringRadius - dist < wake) behind = (1 - (ringRadius - dist) / wake) * ringFade;
          }

          if (birdVal !== BIRD_MASK.empty) {
            if (c < minC) minC = c;
            if (c > maxC) maxC = c;
            if (r < minR) minR = r;
            if (r > maxR) maxR = r;

            // The ring shakes the bird apart; behind it the dots are still fine and loose.
            const disturbed = Math.max(onRing, behind);
            if (disturbed > 0.06) {
              const rnd = cellHash(i, seedN);
              if (rnd < disturbed * 0.7) {
                const angle = rnd * 40;
                const push = disturbed * cell * 2.6 * (0.4 + rnd);
                dxArr[i] = Math.cos(angle) * push;
                dyArr[i] = Math.sin(angle) * push;
                put(i, rnd < disturbed * 0.3 ? 4 : 2, 0.5);
                continue;
              }
            }

            // Crossing the pale card on the way out, the white bird turns into sky ink.
            if (stage.wide && (c + 0.5) * cell > stage.skyWidth + 14) {
              const solid = birdVal === BIRD_MASK.edge || birdVal === BIRD_MASK.stripeLight;
              if (birdVal === BIRD_MASK.eye) put(i, 0, 0);
              else put(i, solid ? 7 : 8, solid ? 0.96 : 0.72);
              continue;
            }

            if (birdVal === BIRD_MASK.edge) put(i, 1, 1);
            else if (birdVal === BIRD_MASK.stripeLight) put(i, 2, 0.94);
            else if (birdVal === BIRD_MASK.stripeFine) put(i, 3, 0.74);
            else if (birdVal === BIRD_MASK.shadow) put(i, 4, 0.66);
            else if (birdVal === BIRD_MASK.seam) put(i, 1, 0.74);
            else put(i, 0, 0); // the eye is a hole to the sky
            continue;
          }

          if (onRing > 0.3 && c * cell < stage.skyWidth && cellHash(i, seedN ^ 0x9e3779b9) < onRing * 0.62) {
            put(i, onRing > 0.68 ? 2 : 3, 0.24 + 0.46 * onRing);
            continue;
          }

          const room = clearing[i];
          const cloud = room ? clouds[rowOff + ((c + driftCols) % cols)] : 0;
          if (cloud && cloudBudget > 0 && (room === 2 || cloud === 2)) {
            cloudBudget--;
            // Uneven sizes soften the ends of the streaks.
            const soft = 0.75 + cellHash(i, seedN) * 0.35;
            if (cloud === 2 && room === 2) put(i, 5, 0.8 * soft);
            else put(i, 6, 0.6 * soft);
          } else {
            put(i, 0, 0);
          }
        }
      }

      grid.draw({ dpr });
      updateAnnotations(
        { left: minC * cell, top: minR * cell, right: (maxC + 1) * cell, bottom: (maxR + 1) * cell },
        startC * cell,
        startR * cell,
        fit * cell,
        pose.anchors,
        live.annotations && maxC >= minC,
      );
    };

    const ring = (x: number, y: number) => {
      ringOriginX = x;
      ringOriginY = y;
      ringActive = true;
      ringAge = 0;
      ringClock = 0;
    };

    pulseTriggerRef.current = (clientX, clientY) => {
      if (!grid) return;
      if (clientX !== undefined && clientY !== undefined) {
        const rect = host.getBoundingClientRect();
        const scale = rect.width / (host.offsetWidth || rect.width || 1) || 1;
        const x = (clientX - rect.left) / scale / stage.cell;
        const y = (clientY - rect.top) / scale / stage.cell;
        if (Math.hypot(x - stage.cx, y - stage.cy) > stage.fit * 0.58) return;
        ring(x, y);
      } else {
        ring(stage.cx, stage.cy);
      }
      loop?.wake();
    };

    errorScatterRef.current = () => {
      if (!grid) return;
      ring(stage.cx, stage.cy);
      grid.scatter({
        from: { x: stage.cx, y: stage.cy },
        distance: 9,
        duration: 0.9,
        seed: liveRef.current.seedNum,
        returns: true,
      });
      loop?.wake();
    };

    loop = runCanvasLoop({
      host,
      canvas,
      maxDpr: 2,
      resize: (frame) => {
        arrange(frame.width, frame.height);
        ringOriginX = stage.cx;
        ringOriginY = stage.cy;
      },
      render: (frame) => {
        const live = liveRef.current;

        // Track head pose changes smoothly.
        if (live.head !== headTo) {
          headFrom = headT >= 0.5 ? headTo : headFrom;
          headTo = live.head;
          headT = frame.still ? 1 : 0;
        }

        if (frame.still) {
          flyOut = 0;
          headT = 1;
          ringActive = false;
          grid?.finish();
          paintFrame(true, frame.dpr);
          return;
        }

        const dt = frame.dt;
        if (dt > 0) {
          cloudTime += dt;
          if (headT < 1) headT = Math.min(1, headT + dt / HEAD_BLEND_SECONDS);

          // Beat faster during pending or success fly-out.
          const beatPeriod =
            live.state === "pending" || live.state === "success" ? PENDING_BEAT_SECONDS : IDLE_BEAT_SECONDS;
          beatStep = (beatStep + (dt / beatPeriod) * FLIGHT_STEPS) % FLIGHT_STEPS;

          // Success fly-out / interruptible return when state switches back.
          const flyGoal = live.state === "success" ? 1 : 0;
          const flySpeed = flyGoal > flyOut ? 0.72 : 1.8;
          if (flyOut < flyGoal) flyOut = Math.min(flyGoal, flyOut + dt * flySpeed);
          else if (flyOut > flyGoal) flyOut = Math.max(flyGoal, flyOut - dt * flySpeed);

          // Periodic pulse ring every ~9 seconds in idle flight.
          if (live.state === "idle") {
            ringClock += dt;
            if (!ringActive && ringClock >= RING_CYCLE_SECONDS) ring(stage.cx, stage.cy);
          }

          if (ringActive) {
            ringAge += dt;
            if (ringAge >= RING_DURATION_SECONDS) {
              ringActive = false;
              ringAge = 0;
            }
          }

          grid?.step(dt);
          stepAccum += dt;
          if (stepAccum < STEP_INTERVAL && !grid?.busy) return;
          stepAccum = stepAccum % STEP_INTERVAL;
        }

        paintFrame(false, frame.dpr);
      },
    });

    const stopTheme = observeTheme(() => {
      grid?.refresh();
      loop?.redraw();
    });

    /** Lays out again for text that moved without the section changing size. */
    const relayout = () => {
      arrange(host.clientWidth || 960, host.clientHeight || 640);
      loop?.redraw();
      loop?.wake();
    };
    redrawRef.current = relayout;
    let disposed = false;
    void document.fonts?.ready.then(() => {
      if (!disposed) relayout();
    });

    return () => {
      disposed = true;
      stopTheme();
      loop?.dispose();
      pulseTriggerRef.current = () => {};
      errorScatterRef.current = () => {};
      redrawRef.current = () => {};
      grid = null;
    };
  }, []);

  function commitState(next: DotBirdSignInState) {
    if (state === undefined) setOwnState(next);
    onStateChange?.(next);
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (currentState === "pending" || currentState === "success") return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !EMAIL_PATTERN.test(trimmedEmail)) {
      const nextErr: DotBirdSignInError = { field: "email", message: t.emailRequired };
      setLocalError(nextErr);
      commitState("error");
      errorScatterRef.current();
      emailRef.current?.focus();
      return;
    }

    if (!password) {
      const nextErr: DotBirdSignInError = { field: "password", message: t.passwordRequired };
      setLocalError(nextErr);
      commitState("error");
      errorScatterRef.current();
      passwordRef.current?.focus();
      return;
    }

    setLocalError(null);
    const run = ++attemptRef.current;
    const result = onSubmit?.({ email: trimmedEmail, password, remember });
    if (result && typeof result.then === "function") {
      commitState("pending");
      result.then(
        () => {
          if (!mountedRef.current || run !== attemptRef.current) return;
          setLocalError(null);
          commitState("success");
        },
        (reason: unknown) => {
          if (!mountedRef.current || run !== attemptRef.current) return;
          const message =
            reason instanceof Error && reason.message ? reason.message : "Could not sign in. Please try again.";
          setLocalError({ field: "form", message });
          commitState("error");
        },
      );
      return;
    }

    // Synchronous or absent onSubmit settles cleanly to success.
    commitState("success");
  }

  function handleAccountPress() {
    if (currentState === "pending" || currentState === "success") return;
    setLocalError(null);
    const run = ++attemptRef.current;
    const result = onAccount?.();
    if (result && typeof result.then === "function") {
      commitState("pending");
      result.then(
        () => {
          if (!mountedRef.current || run !== attemptRef.current) return;
          setLocalError(null);
          commitState("success");
        },
        (reason: unknown) => {
          if (!mountedRef.current || run !== attemptRef.current) return;
          const message =
            reason instanceof Error && reason.message ? reason.message : "Work account sign-in failed. Please try again.";
          setLocalError({ field: "form", message });
          commitState("error");
        },
      );
    }
  }

  const emailHasError = activeError?.field === "email";
  const passwordHasError = activeError?.field === "password";
  const formHasError = activeError !== null && !emailHasError && !passwordHasError;
  const isPending = currentState === "pending";
  const isSuccess = currentState === "success";
  const footerLinks = links.footer ?? [];

  const tagClass =
    "absolute top-0 left-0 rounded-[3px] bg-white px-1 py-0.5 font-mono text-[10px] leading-3.5 font-semibold tracking-wider text-[#123691] opacity-0 transition-opacity duration-200 motion-reduce:transition-none";
  const cardFocusRing = "focus-visible:ring-2 focus-visible:ring-[#1646b6] focus-visible:ring-offset-2 focus-visible:ring-offset-(--bird-card)";

  return (
    <section
      ref={rootRef}
      data-state={currentState}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || !(event.target instanceof Element)) return;
        if (event.target.closest("a,button,input,select,textarea,label,[data-bird-card]")) return;
        pulseTriggerRef.current(event.clientX, event.clientY);
      }}
      className={cn(
        "@container relative isolate w-full overflow-hidden rounded-2xl",
        className,
      )}
      style={
        {
          backgroundColor: mergedColors.sky,
          backgroundImage: `radial-gradient(80% 62% at 34% 40%, ${mergedColors.skyGlow} 0%, ${mergedColors.sky} 72%, color-mix(in srgb, ${mergedColors.sky} 72%, #000) 100%)`,
          color: "#f8fbff",
          "--bird-card": mergedColors.card,
          "--bird-card-ink": mergedColors.cardInk,
          "--bird-accent": mergedColors.accent,
          "--bird-accent-ink": mergedColors.accentInk,
          ...style,
        } as CSSProperties
      }
      {...props}
    >
      {/* The container cannot query itself, so the layout that depends on its width sits one level in. */}
      <div className="relative flex min-h-[40rem] w-full flex-col @[52rem]:min-h-[42rem] @[52rem]:flex-row">
        {/* Animated square-dot sky and articulated bird (strictly decorative; rises above card on success fly-out) */}
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className={cn("pointer-events-none absolute inset-0 size-full", isSuccess ? "z-20" : "-z-10")}
        />

        {/* Corner brackets, measuring lines and numbered tags (updated via refs, never React state) */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 hidden overflow-hidden @[52rem]:block">
          <svg className="absolute inset-0 size-full" fill="none" strokeWidth="1">
            <path ref={frameRef} stroke="#ffffff" strokeOpacity="0.5" opacity="0" />
            <path ref={leaderRef} stroke="#ffffff" strokeOpacity="0.42" opacity="0" />
          </svg>
          <span ref={tagBeakRef} className={tagClass}>
            01
          </span>
          <span ref={tagWingRef} className={tagClass}>
            02
          </span>
          <span ref={tagTailRef} className={tagClass}>
            03
          </span>
        </div>

        {/* Form card FIRST in DOM order so keyboard Tab enters the sign-in form immediately */}
        <div
          data-bird-card=""
          className={cn(
            "order-2 z-10 flex w-full shrink-0 flex-col p-3 @[52rem]:order-2 @[52rem]:w-[min(25rem,44%)] @[52rem]:p-4",
            "transition-[opacity,transform] duration-500 motion-reduce:transition-none",
            isSuccess && "opacity-92 @[52rem]:translate-x-1 @[52rem]:opacity-85",
          )}
        >
          <div
            className="flex flex-1 flex-col justify-between rounded-xl px-5 py-5 shadow-lg ring-1 ring-black/8 @[52rem]:px-7 @[52rem]:py-6"
            style={{ backgroundColor: mergedColors.card, color: mergedColors.cardInk }}
          >
            {hasCustomForm ? (
              children
            ) : (
              <>
                <div>
                  {links.signUp ? (
                    <div className="mb-4 flex items-center justify-end gap-1.5 text-xs text-[#475569]">
                      {links.signUp.prompt ? <span>{links.signUp.prompt}</span> : null}
                      <a
                        href={links.signUp.href}
                        className={cn(
                          "inline-flex min-h-10 items-center rounded px-1 font-semibold text-[#0f172a] underline-offset-4 hover:underline",
                          cardFocusRing,
                        )}
                      >
                        {links.signUp.label}
                      </a>
                    </div>
                  ) : null}

                  <div className="flex flex-col items-center text-center">
                    <div
                      aria-hidden="true"
                      className="mb-3 inline-flex h-10 min-w-10 max-w-full items-center justify-center rounded-xl border border-black/8 bg-white px-3 text-sm font-semibold text-[#143fa3] shadow-2xs"
                    >
                      {brand ?? <DefaultMark className="size-5" />}
                    </div>
                    <h2 className="text-xl font-semibold tracking-tight text-balance">{t.cardTitle}</h2>
                    <p className="mt-1 text-xs leading-relaxed text-[#475569]">{t.cardSubtitle}</p>
                  </div>

                  {/* Neutral work-account button */}
                  <div className="mt-5">
                    <button
                      type="button"
                      disabled={isPending || isSuccess}
                      onClick={handleAccountPress}
                      className={cn(
                        "inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-black/12 bg-white px-4 text-sm font-medium text-[#0f172a] shadow-2xs transition-transform duration-150 hover:bg-[#f1f5f9] active:scale-[0.99] disabled:cursor-default disabled:opacity-60 motion-reduce:transition-none",
                        cardFocusRing,
                      )}
                    >
                      <Building2 aria-hidden="true" className="size-4 text-[#334155]" />
                      <span>{t.accountButton}</span>
                    </button>
                  </div>

                  <div className="my-4 flex items-center gap-3 text-xs text-[#475569]" aria-hidden="true">
                    <span className="h-px flex-1 bg-black/10" />
                    <span>{t.divider}</span>
                    <span className="h-px flex-1 bg-black/10" />
                  </div>

                  {/* Form-level error banner */}
                  {formHasError && activeError ? (
                    <div
                      ref={formAlertRef}
                      id={formErrorId}
                      role="alert"
                      tabIndex={-1}
                      className="mb-4 flex items-start gap-2 rounded-lg border border-[#b91c1c]/25 bg-[#fef2f2] px-3 py-2.5 text-xs font-medium text-[#991b1b] focus-visible:ring-2 focus-visible:ring-[#b91c1c]"
                    >
                      <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                      <span>{activeError.message}</span>
                    </div>
                  ) : null}

                  {/* Success confirmation banner */}
                  {isSuccess ? (
                    <div
                      id={statusId}
                      role="status"
                      aria-live="polite"
                      className="mb-4 flex items-center gap-2 rounded-lg border border-[#15803d]/25 bg-[#f0fdf4] px-3 py-2.5 text-xs font-medium text-[#166534]"
                    >
                      <Check aria-hidden="true" className="size-4 shrink-0" />
                      <span>{t.successMessage}</span>
                    </div>
                  ) : null}

                  <form noValidate onSubmit={handleFormSubmit} className="space-y-3.5">
                    <div>
                      <label htmlFor={emailId} className="mb-1.5 block text-xs font-medium text-[#334155]">
                        {t.emailLabel}
                      </label>
                      <div className="relative">
                        <Mail
                          aria-hidden="true"
                          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#64748b]"
                        />
                        <input
                          ref={emailRef}
                          id={emailId}
                          name="email"
                          type="email"
                          inputMode="email"
                          autoComplete="email"
                          value={email}
                          disabled={isPending || isSuccess}
                          placeholder={t.emailPlaceholder}
                          aria-invalid={emailHasError || undefined}
                          aria-describedby={emailHasError ? emailErrorId : formHasError ? formErrorId : undefined}
                          onFocus={() => setFocusedField("email")}
                          onBlur={() => setFocusedField((prev) => (prev === "email" ? "none" : prev))}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            if (localError?.field === "email") {
                              setLocalError(null);
                              if (state === undefined && currentState === "error") commitState("idle");
                            }
                          }}
                          className={cn(
                            "min-h-11 w-full rounded-lg border bg-white py-2 pr-3 pl-9 text-sm text-[#0f172a] placeholder:text-[#526074] transition-colors disabled:opacity-60",
                            emailHasError ? "border-[#b91c1c]" : "border-black/14 hover:border-black/25",
                            cardFocusRing,
                          )}
                        />
                      </div>
                      {emailHasError && activeError ? (
                        <p id={emailErrorId} role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-[#b91c1c]">
                          <AlertCircle aria-hidden="true" className="size-3.5 shrink-0" />
                          <span>{activeError.message}</span>
                        </p>
                      ) : null}
                    </div>

                    <div>
                      <label htmlFor={passwordId} className="mb-1.5 block text-xs font-medium text-[#334155]">
                        {t.passwordLabel}
                      </label>
                      <div className="relative">
                        <Lock
                          aria-hidden="true"
                          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#64748b]"
                        />
                        <input
                          ref={passwordRef}
                          id={passwordId}
                          name="password"
                          type={showPassword ? "text" : "password"}
                          autoComplete="current-password"
                          value={password}
                          disabled={isPending || isSuccess}
                          placeholder={t.passwordPlaceholder}
                          aria-invalid={passwordHasError || undefined}
                          aria-describedby={passwordHasError ? passwordErrorId : formHasError ? formErrorId : undefined}
                          onFocus={() => setFocusedField("password")}
                          onBlur={() => setFocusedField((prev) => (prev === "password" ? "none" : prev))}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            if (localError?.field === "password") {
                              setLocalError(null);
                              if (state === undefined && currentState === "error") commitState("idle");
                            }
                          }}
                          className={cn(
                            "min-h-11 w-full rounded-lg border bg-white py-2 pr-12 pl-9 text-sm text-[#0f172a] placeholder:text-[#526074] transition-colors disabled:opacity-60",
                            passwordHasError ? "border-[#b91c1c]" : "border-black/14 hover:border-black/25",
                            cardFocusRing,
                          )}
                        />
                        <button
                          type="button"
                          aria-label={showPassword ? t.hidePassword : t.showPassword}
                          aria-pressed={showPassword}
                          disabled={isPending || isSuccess}
                          onClick={() => setShowPassword((prev) => !prev)}
                          className={cn(
                            "absolute top-1/2 right-0.5 inline-flex size-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[#475569] hover:text-[#0f172a] disabled:cursor-default disabled:opacity-50",
                            cardFocusRing,
                          )}
                        >
                          {showPassword ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
                        </button>
                      </div>
                      {passwordHasError && activeError ? (
                        <p id={passwordErrorId} role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-[#b91c1c]">
                          <AlertCircle aria-hidden="true" className="size-3.5 shrink-0" />
                          <span>{activeError.message}</span>
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <label
                        htmlFor={rememberId}
                        className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs text-[#334155] select-none"
                      >
                        <input
                          id={rememberId}
                          name="remember"
                          type="checkbox"
                          checked={remember}
                          disabled={isPending || isSuccess}
                          onChange={(e) => setRemember(e.target.checked)}
                          className={cn(
                            "size-4 cursor-pointer rounded border border-black/25 accent-[#1646b6]",
                            cardFocusRing,
                          )}
                        />
                        <span>{t.rememberLabel}</span>
                      </label>

                      {links.forgot ? (
                        <a
                          href={links.forgot.href}
                          className={cn(
                            "inline-flex min-h-11 items-center rounded px-1 text-xs font-medium text-[#143fa3] underline-offset-4 hover:underline",
                            cardFocusRing,
                          )}
                        >
                          {links.forgot.label}
                        </a>
                      ) : null}
                    </div>

                    <button
                      type="submit"
                      disabled={isPending || isSuccess}
                      aria-busy={isPending || undefined}
                      className={cn(
                        "inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-lg px-4 text-sm font-medium shadow-xs transition-transform duration-150 active:scale-[0.99] disabled:cursor-default disabled:opacity-75 motion-reduce:transition-none",
                        cardFocusRing,
                      )}
                      style={{ backgroundColor: mergedColors.accent, color: mergedColors.accentInk }}
                    >
                      {isPending ? t.pendingLabel : isSuccess ? t.successMessage : t.submitLabel}
                    </button>
                  </form>
                </div>

                {footerLinks.length > 0 ? (
                  <p className="mt-5 text-center text-[11px] leading-relaxed text-[#475569]">
                    By continuing, you agree to our{" "}
                    {footerLinks.map((item, index) => (
                      <span key={item.label}>
                        {index > 0 ? (index === footerLinks.length - 1 ? " and " : ", ") : null}
                        <a
                          href={item.href}
                          className={cn(
                            "inline-flex min-h-10 items-center rounded px-0.5 font-medium text-[#0f172a] underline underline-offset-2",
                            cardFocusRing,
                          )}
                        >
                          {item.label}
                        </a>
                      </span>
                    ))}
                    .
                  </p>
                ) : null}
              </>
            )}
          </div>
        </div>

        {/* Sky panel with brand & display headline (visually first/left, second in DOM for form-first tab order) */}
        <div className="order-1 relative flex h-[220px] shrink-0 flex-col justify-between p-5 @[52rem]:order-1 @[52rem]:h-auto @[52rem]:flex-1 @[52rem]:p-8">
          <div ref={brandRef} className="flex items-center gap-2 self-start text-sm font-semibold text-white">
            {brand ?? <DefaultMark className="size-5" />}
          </div>

          <div
            ref={headlineRef}
            className="w-fit max-w-[26rem] rounded-xl bg-gradient-to-t from-[#0d2a7a]/70 via-[#0d2a7a]/35 to-transparent p-1 @[52rem]:bg-none @[52rem]:p-0">
            <h1 className="text-[clamp(1.65rem,4.6cqw,3rem)] leading-[1.06] font-medium tracking-[-0.025em] text-white text-balance">
              <span className="block">{title}</span>
              {emphasis ? <em className="block font-serif font-normal italic text-white/95">{emphasis}</em> : null}
            </h1>
            {description ? (
              <p className="mt-2.5 hidden max-w-[36ch] text-xs leading-relaxed text-[#e8f1ff] @[52rem]:block">
                {description}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
