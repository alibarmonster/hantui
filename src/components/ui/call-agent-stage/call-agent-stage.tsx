"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { FileText, Mic, MicOff, Pause, PhoneOff, Play, Video, VideoOff, X } from "lucide-react";
import {
  anchorNear,
  computeGapAnchors,
  createNavigator,
  creaturePose,
  dropPoint,
  faceRect,
  layerTiles,
  paintStrips,
  rasterizeCreature,
  stepNavigator,
  type BodySize,
  type CallAgentState,
  type CallCreatureKind,
  type CreatureNavigator,
  type TileBox,
  type TileLayer,
} from "@/lib/call-creatures";
import { observeTheme } from "@/lib/color";
import { createDotBuffer, type DotBuffer } from "@/lib/dot-grid/model";
import { runCanvasLoop, type CanvasLoop } from "@/lib/glyph/canvas-loop";
import { resolveCanvasColors } from "@/lib/glyph/glyph-atlas";
import { cn } from "@/lib/utils";

export type { CallAgentState, CallCreatureKind };

/** One person in the call. */
export interface CallParticipant {
  /** Stable unique identifier. */
  id: string;
  /** Name shown on the tile. */
  name: string;
  /** Portrait image URL, for example one of `/studio/portraits/`. */
  src: string;
  /** The person talking now; the agent listens beside this tile and circles it while noting. @default false */
  speaking?: boolean;
  /** Shows a muted microphone on the tile. @default false */
  muted?: boolean;
}

/** The agent that swims in the call. */
export interface CallAgent {
  /** Name on the tag and in the status line. */
  name: string;
  /** What the agent is doing; it decides how the creature moves. */
  state: CallAgentState;
  /** Which creature stands for the agent. */
  creature: CallCreatureKind;
}

export interface CallAgentStageProps {
  /** People shown as video tiles. @default three illustrated teammates */
  participants?: readonly CallParticipant[];
  /** The agent: name, state and creature. @default { name: "Maris", state: "listening", creature: "fish" } */
  agent?: CallAgent;
  /** Audio level from 0 to 1: pulses the stripes while listening and drives the tail while speaking. @default 0.45 */
  level?: number;
  /** Your own call controls, shown instead of the built-in mic, camera, notes and leave buttons. */
  controls?: ReactNode;
  /** Called when the agent is paused or resumed from its tag. */
  onPauseAgent?: (paused: boolean) => void;
  /** Called when the agent is removed from its tag. */
  onRemoveAgent?: () => void;
  /** Two CSS colors for the creature: the light stripes, then the deep ones. @default ["#ffcf86", "#e8544c"] */
  colors?: [string, string];
  /** Additional classes for the outer element. */
  className?: string;
}

const DEFAULT_PARTICIPANTS: readonly CallParticipant[] = [
  { id: "mara", name: "Mara Lin", src: "/studio/portraits/mara.webp", speaking: true },
  { id: "kenji", name: "Kenji Sato", src: "/studio/portraits/kenji.webp", muted: true },
  { id: "priya", name: "Priya Nair", src: "/studio/portraits/priya.webp" },
];

const DEFAULT_AGENT: CallAgent = { name: "Maris", state: "listening", creature: "fish" };
const DEFAULT_COLORS: [string, string] = ["#ffcf86", "#e8544c"];

const ACTIVITY: Record<CallAgentState, string> = {
  listening: "Listening",
  noting: "Taking notes",
  speaking: "Speaking",
  idle: "Waiting",
  leaving: "Leaving",
};

const NOTE_LINES = [
  "The release moves to Thursday",
  "New onboarding draft is open for comments",
  "The handoff window still needs an owner",
];

/** Where the tiles sit on a wide stage, as [left, top, width] percentages, by number of people. */
const LAYOUTS: Readonly<Record<number, readonly (readonly [number, number, number])[]>> = {
  1: [[32, 22, 36]],
  2: [[6, 10, 34], [60, 50, 34]],
  3: [[8, 9, 28], [66, 32, 28], [13, 63, 28]],
  4: [[5, 6, 28], [61, 9, 28], [9, 62, 28], [65, 59, 28]],
};

/** Per creature: size, half width and half height in its own units, and how far its middle sits behind its origin. */
const SHAPE: Record<CallCreatureKind, { scale: number; halfWidth: number; halfHeight: number; shift: number }> = {
  fish: { scale: 1, halfWidth: 1.22, halfHeight: 0.66, shift: 0.22 },
  ray: { scale: 0.88, halfWidth: 1.05, halfHeight: 0.9, shift: 0.14 },
  moth: { scale: 0.82, halfWidth: 0.9, halfHeight: 1, shift: 0.08 },
};

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

interface Live {
  participants: readonly CallParticipant[];
  creature: CallCreatureKind;
  state: CallAgentState;
  level: number;
  colors: readonly string[];
  held: boolean;
  /** Frozen: the agent is paused or you left the call. */
  frozen: boolean;
}

/**
 * A dark video call where the AI agent is a creature made of dot strips (a fish, a ray or a moth)
 * that swims in the gaps between the people, passes behind and in front of their tiles, and shows
 * what it is doing by how it moves. A name tag rides on its body with Pause and Remove.
 */
export function CallAgentStage({
  participants = DEFAULT_PARTICIPANTS,
  agent = DEFAULT_AGENT,
  level = 0.45,
  controls,
  onPauseAgent,
  onRemoveAgent,
  colors = DEFAULT_COLORS,
  className,
}: CallAgentStageProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tagRef = useRef<HTMLDivElement>(null);
  const tagButtonRef = useRef<HTMLButtonElement>(null);
  const notesRef = useRef<HTMLElement>(null);
  const inviteRef = useRef<HTMLButtonElement>(null);
  const rejoinRef = useRef<HTMLButtonElement>(null);
  const leaveRef = useRef<HTMLButtonElement>(null);
  const tileNodes = useRef(new Map<string, HTMLElement>());
  const loopRef = useRef<CanvasLoop | null>(null);
  const dirtyRef = useRef(true);
  /** Which control should take focus after the one that had it disappeared. */
  const focusNext = useRef<"invite" | "rejoin" | "leave" | null>(null);

  const [paused, setPaused] = useState(false);
  const [removed, setRemoved] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [micOff, setMicOff] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [notesPinned, setNotesPinned] = useState(false);
  const [left, setLeft] = useState(false);
  const [lines, setLines] = useState(0);
  const cardId = useId();

  const isRemoved = removed === agent.name;
  const state: CallAgentState = isRemoved ? "leaving" : agent.state;
  const showCard = open || hovered;
  const showNotes = state === "noting" || notesPinned;
  const speaker = participants.find((p) => p.speaking) ?? participants[0];
  const count = participants.length;
  const layout = LAYOUTS[count];

  const status = left
    ? "You left the call."
    : isRemoved
      ? `${agent.name} was removed from the call.`
      : paused
        ? `${agent.name} is paused.`
        : {
            listening: speaker ? `${agent.name} is listening to ${speaker.name}.` : `${agent.name} is listening.`,
            noting: `${agent.name} is taking notes.`,
            speaking: `${agent.name} is speaking.`,
            idle: `${agent.name} is waiting at the edge.`,
            leaving: `${agent.name} is leaving the call.`,
          }[state];

  const liveRef = useRef<Live>({
    participants,
    creature: agent.creature,
    state,
    level: 0,
    colors,
    held: false,
    frozen: false,
  });

  useEffect(() => {
    liveRef.current = {
      participants,
      creature: agent.creature,
      state,
      level: clamp(Number.isFinite(level) ? level : 0, 0, 1),
      colors,
      held: open || hovered || focused,
      frozen: paused || left,
    };
    dirtyRef.current = true;
    loopRef.current?.wake();
    loopRef.current?.redraw();
  }, [participants, agent.creature, state, level, colors, open, hovered, focused, paused, left]);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!stage || !canvas || !ctx) return;

    let buffer: DotBuffer = createDotBuffer(0, 0);
    let nav: CreatureNavigator | null = null;
    let tiles: TileBox[] = [];
    let notesTarget = { x: 0, y: 0 };
    let inks: string[] = [];
    let inkKey = "";
    let cellWidth = 4;
    let cellHeight = 5;
    /** CSS px per creature unit. */
    let unit = 100;
    let mobile = false;
    let floor = 0;
    let waited = 0;
    let shownLines = 0;
    let tagAt: { x: number; y: number } | null = null;
    const layers = new Map<string, TileLayer>();

    const measure = (width: number, height: number) => {
      const origin = stage.getBoundingClientRect();
      // Bounding boxes include any zoom or scale on an ancestor; the canvas does not.
      const zoom = origin.width / width || 1;
      const boxOf = (el: Element) => {
        const r = el.getBoundingClientRect();
        return { x: (r.left - origin.left) / zoom, y: (r.top - origin.top) / zoom, width: r.width / zoom, height: r.height / zoom };
      };
      tiles = [];
      for (const person of liveRef.current.participants) {
        const el = tileNodes.current.get(person.id);
        if (el) tiles.push({ id: person.id, ...boxOf(el), radius: 16, speaking: person.speaking });
      }
      const strip = notesRef.current;
      const box = strip ? boxOf(strip) : null;
      notesTarget = box && box.width > 0 ? { x: box.x + box.width * 0.4, y: box.y + 24 } : { x: width - 90, y: height - 60 };

      // The wide layout starts at a 672 px container, 2 px of which are the border.
      mobile = width < 670;
      // On a narrow stage the notes sit under the water, so the creature stays above them.
      floor = mobile && box && box.height > 0 ? box.y : height;
      unit = mobile ? clamp(width * 0.3, 84, 140) : clamp(Math.min(width * 0.225, height * 0.39), 110, 240);
      cellWidth = clamp(unit / 38, 2.6, 4.4);
      cellHeight = cellWidth * 1.28;
      const cols = Math.ceil(width / cellWidth);
      const rows = Math.ceil(height / cellHeight);
      if (cols !== buffer.cols || rows !== buffer.rows) buffer = createDotBuffer(cols, rows);

      const key = liveRef.current.colors.join("|");
      if (key !== inkKey) {
        inkKey = key;
        inks = resolveCanvasColors(liveRef.current.colors, stage);
      }
      dirtyRef.current = false;
    };

    const bodySize = (): BodySize => {
      const shape = SHAPE[liveRef.current.creature];
      return { halfWidth: unit * shape.scale * shape.halfWidth, halfHeight: unit * shape.scale * shape.halfHeight };
    };

    /** How many of the creature's dots fall inside a rectangle of the stage. */
    const dotsIn = (rect: { x: number; y: number; width: number; height: number }) => {
      const x0 = Math.max(0, Math.floor(rect.x / cellWidth));
      const x1 = Math.min(buffer.cols, Math.ceil((rect.x + rect.width) / cellWidth));
      const y0 = Math.max(0, Math.floor(rect.y / cellHeight));
      const y1 = Math.min(buffer.rows, Math.ceil((rect.y + rect.height) / cellHeight));
      let total = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = y * buffer.cols + x;
          if (buffer.color[i] && buffer.size[i] > 0.4) total++;
        }
      }
      return total;
    };

    const placeTag = (x: number, y: number, opacity: number, width: number, height: number, ease: number) => {
      const tag = tagRef.current;
      if (!tag) return;
      let tx = x;
      let ty = y;
      // The tag stays on the part you can see: it leaves a tile the body is behind, and any face.
      for (const tile of tiles) {
        const box = (layers.get(tile.id)?.amount ?? 1) > 0.5 ? tile : faceRect(tile);
        if (tx > box.x - 34 && tx < box.x + box.width + 34 && ty > box.y - 16 && ty < box.y + box.height + 16) {
          const exits = [
            { x: box.x - 34, y: ty },
            { x: box.x + box.width + 34, y: ty },
            { x: tx, y: box.y - 16 },
            { x: tx, y: box.y + box.height + 16 },
          ].filter((p) => p.x > 34 && p.x < width - 34 && p.y > 16 && p.y < height - 16);
          const cost = (p: { x: number; y: number }) => Math.hypot(p.x - tx, p.y - ty);
          if (exits.length > 0) ({ x: tx, y: ty } = exits.reduce((a, b) => (cost(b) < cost(a) ? b : a)));
        }
      }
      // Room for the card on both sides.
      tx = clamp(tx, Math.min(106, width / 2), Math.max(width / 2, width - 106));
      ty = clamp(ty, 24, Math.max(24, height - 24));
      tagAt = tagAt && ease < 1 ? { x: tagAt.x + (tx - tagAt.x) * ease, y: tagAt.y + (ty - tagAt.y) * ease } : { x: tx, y: ty };
      tag.style.transform = `translate3d(${tagAt.x.toFixed(1)}px, ${tagAt.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      tag.style.opacity = opacity.toFixed(2);
      tag.style.visibility = opacity > 0.05 ? "visible" : "hidden";
      // The card opens downward unless that would run off the stage or cover a face.
      const covers = (top: number) =>
        tiles.some((tile) => {
          const face = faceRect(tile);
          const at = tagAt ?? { x: tx, y: ty };
          return at.x + 104 > face.x && at.x - 104 < face.x + face.width && top + 108 > face.y && top < face.y + face.height;
        });
      const below = tagAt.y + 22;
      const above = tagAt.y - 130;
      tag.dataset.flip = String(above >= 0 && (below + 108 > height || (covers(below) && !covers(above))));
    };

    const gone = (width: number) =>
      nav !== null &&
      liveRef.current.state === "leaving" &&
      (nav.x < -bodySize().halfWidth * 1.2 || nav.x > width + bodySize().halfWidth * 1.2) &&
      nav.tagOpacity < 0.03 &&
      nav.drops.length === 0;

    const loop = runCanvasLoop({
      host: stage,
      canvas,
      isPaused: () => liveRef.current.frozen || gone(stage.clientWidth),
      resize: ({ width, height }) => {
        measure(width, height);
        tagAt = null;
        if (nav && liveRef.current.state !== "leaving") {
          nav.x = clamp(nav.x, 0, width);
          nav.y = clamp(nav.y, 0, height);
        }
      },
      render: ({ dt: frameDt, still, width, height, dpr }) => {
        if (width < 2 || height < 2) return;
        // About thirty redraws a second.
        let dt = frameDt;
        if (dt > 0) {
          waited += dt;
          if (waited < 0.031) return;
          dt = waited;
          waited = 0;
        }
        if (dirtyRef.current) measure(width, height);
        const live = liveRef.current;
        const body = bodySize();
        const shape = SHAPE[live.creature];
        nav ??= createNavigator(width, height, tiles, body);

        if (still) {
          // Reduced motion: it sits beside whoever speaks.
          const spot = anchorNear(computeGapAnchors(width, floor, tiles, body), tiles.find((t) => t.speaking) ?? tiles[0], width);
          nav.x = spot.x;
          nav.y = spot.y;
          nav.z = mobile ? -1 : 1;
          nav.phase = 0.2;
          nav.heading = spot.heading === 0 ? 0.35 : Math.PI - 0.35;
          if (live.state === "speaking") nav.heading = Math.PI / 2 + (spot.x > width / 2 ? 0.7 : -0.7);
          nav.pitch = 0;
          nav.roll = 0;
          nav.size = 1;
          nav.tagOpacity = live.state === "leaving" ? 0 : 1;
          nav.drops.length = 0;
          if (live.state === "noting") nav.landed = Math.max(nav.landed, NOTE_LINES.length);
        } else if (dt > 0) {
          stepNavigator(nav, dt, {
            state: live.state,
            tiles,
            stageWidth: width,
            stageHeight: floor,
            level: live.level,
            holdStill: live.held,
            mobile,
            body,
            notesTarget,
          });
        }

        const pose = creaturePose(live.creature, {
          phase: nav.phase,
          heading: nav.heading,
          pitch: nav.pitch,
          roll: nav.roll,
          level: live.state === "speaking" ? live.level : live.level * 0.4,
        });
        const scale = unit * shape.scale * nav.size;
        const stats = rasterizeCreature(buffer, pose, {
          cx: (nav.x + shape.shift * scale * Math.cos(nav.heading)) / cellWidth,
          cy: nav.y / cellHeight,
          scale: scale / cellWidth,
          aspect: cellWidth / cellHeight,
          pulsePhase: nav.pulsePhase,
          pulseStrength: live.state === "listening" && !still ? 0.35 + live.level * 0.65 : 0,
          // Under reduced motion a creature that left is simply not there.
          opacity: still && live.state === "leaving" ? 0 : 1,
        });

        const dotsBox = {
          minX: stats.minX * cellWidth,
          maxX: (stats.maxX + 1) * cellWidth,
          minY: stats.minY * cellHeight,
          maxY: (stats.maxY + 1) * cellHeight,
        };
        layerTiles(layers, { tiles, body: dotsBox, dotsIn, z: nav.z, mobile, velocity: { x: nav.vx, y: nav.vy }, dt: still ? 0 : dt });

        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        paintStrips(ctx, buffer, { cellWidth: cellWidth * dpr, cellHeight: cellHeight * dpr, colors: inks });

        // Cut the tiles that are in front out of the creature.
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.globalCompositeOperation = "destination-out";
        ctx.fillStyle = "#000";
        for (const tile of tiles) {
          const amount = layers.get(tile.id)?.amount ?? 1;
          if (amount <= 0) continue;
          ctx.globalAlpha = amount;
          ctx.beginPath();
          ctx.roundRect(tile.x, tile.y, tile.width, tile.height, tile.radius);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";

        // Note dots ride on top, each with a short tail.
        ctx.fillStyle = inks[0] ?? "#ffcf86";
        for (const drop of nav.drops) {
          for (let k = 0; k < 4; k++) {
            const at = dropPoint(drop, drop.age - k * 0.035);
            ctx.globalAlpha = 1 - k * 0.24;
            ctx.beginPath();
            ctx.arc(at.x, at.y, 3.4 - k * 0.6, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;

        const landed = Math.min(NOTE_LINES.length, nav.landed);
        if (landed !== shownLines) {
          shownLines = landed;
          setLines(landed);
        }
        // A small creature wears its tag low, so the head and eye stay visible.
        const tagRow = width < 670 ? stats.tagY + (stats.maxY - stats.tagY) * 0.4 : stats.tagY;
        placeTag(
          stats.drawn ? stats.tagX * cellWidth : nav.x,
          stats.drawn ? tagRow * cellHeight : nav.y,
          nav.tagOpacity,
          width,
          floor,
          dt > 0 ? 1 - Math.exp(-dt * 10) : 1,
        );
      },
    });

    loopRef.current = loop;
    // Token colors follow the theme.
    const unobserve = observeTheme(() => {
      inkKey = "";
      dirtyRef.current = true;
      loop.redraw();
    });
    return () => {
      loopRef.current = null;
      unobserve();
      loop.dispose();
    };
  }, []);

  // A touch outside the tag closes its card.
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!tagRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  useEffect(() => {
    const target = focusNext.current;
    focusNext.current = null;
    if (target === "invite") inviteRef.current?.focus();
    if (target === "rejoin") rejoinRef.current?.focus();
    if (target === "leave") leaveRef.current?.focus();
  }, [isRemoved, left]);

  const togglePause = () => {
    setPaused(!paused);
    onPauseAgent?.(!paused);
  };

  const remove = () => {
    focusNext.current = "invite";
    setRemoved(agent.name);
    setPaused(false);
    setOpen(false);
    setHovered(false);
    setFocused(false);
    onRemoveAgent?.();
  };

  const onTagKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Escape" || !showCard) return;
    event.stopPropagation();
    setOpen(false);
    setHovered(false);
    tagButtonRef.current?.focus();
  };

  const dot = (color: string) => <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />;
  const agentColor = paused || isRemoved ? "#7d8394" : colors[0];
  const roundButton =
    "inline-flex size-11 items-center justify-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-[#ffcf86] motion-reduce:transition-none";
  const textButton =
    "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-[#ffcf86] motion-reduce:transition-none";

  return (
    <section aria-label="Call with an agent" className={cn("@container relative w-full", className)}>
      <div className="relative flex w-full flex-col overflow-hidden rounded-2xl border border-[#23262f] bg-[#0b0c10] text-[#f4f5f7]">
        <header className="relative z-30 flex flex-wrap items-center justify-between gap-2 border-b border-[#1c1f28] px-4 py-3">
          <div className="flex items-baseline gap-2.5">
            <h3 className="text-sm font-medium">Weekly sync</h3>
            <span className="text-xs text-[#9aa0b0]">
              {count} {count === 1 ? "person" : "people"}
              {micOff ? " · your mic is off" : ""}
              {camOff ? " · your camera is off" : ""}
            </span>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full border border-[#262a36] bg-[#12141b] px-3 py-1.5 text-xs">
            {dot(agentColor)}
            <span className="font-medium">{agent.name}</span>
            <span className="text-[#9aa0b0]">{isRemoved ? "Removed" : paused ? "Paused" : ACTIVITY[state]}</span>
          </span>
        </header>

        <div
          ref={stageRef}
          className="relative overflow-hidden p-3 @2xl:h-[38rem] @2xl:p-0"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.045) 1px, transparent 1px)",
            backgroundSize: "76px 76px",
            backgroundPosition: "-1px -1px",
          }}
        >
          <ul
            aria-label="People in the call"
            className={cn(
              "grid grid-cols-2 gap-3",
              layout ? "@2xl:block @2xl:h-full" : "@2xl:grid-cols-3 @2xl:content-center @2xl:gap-6 @2xl:p-8 @2xl:h-full",
            )}
          >
            {participants.map((person, index) => {
              const spot = layout?.[index];
              return (
                <li
                  key={person.id}
                  ref={(node) => {
                    if (!node) return;
                    const nodes = tileNodes.current;
                    nodes.set(person.id, node);
                    return () => {
                      nodes.delete(person.id);
                    };
                  }}
                  className={cn(
                    "relative aspect-[4/3] overflow-hidden rounded-2xl border border-[#262a35] bg-[#15171f] @2xl:aspect-[16/11]",
                    spot && "@2xl:absolute @2xl:top-(--tile-y) @2xl:left-(--tile-x) @2xl:w-(--tile-w)",
                  )}
                  style={
                    {
                      ...(spot ? { "--tile-x": `${spot[0]}%`, "--tile-y": `${spot[1]}%`, "--tile-w": `${spot[2]}%` } : null),
                      boxShadow: person.speaking ? `0 0 0 2px color-mix(in srgb, ${colors[0]} 70%, transparent)` : undefined,
                    } as CSSProperties
                  }
                >
                  {/* Plain img: the component is copied into projects that may not use next/image. */}
                  <img src={person.src} alt="" draggable={false} className="size-full object-cover object-[50%_28%] brightness-90" />
                  <span className="absolute bottom-1 left-1 flex max-w-[calc(100%-0.5rem)] items-center gap-1.5 rounded-md bg-[#0b0c10]/85 px-1.5 py-0.5 text-[11px] font-medium @[40rem]:bottom-2 @[40rem]:left-2 @[40rem]:px-2 @[40rem]:py-1 @[40rem]:text-xs">
                    {person.speaking ? dot(colors[0]) : null}
                    <span className="truncate">{person.name}</span>
                    {person.speaking ? <span className="sr-only">, speaking</span> : null}
                  </span>
                  {person.muted ? (
                    <span className="absolute top-2 right-2 inline-flex size-7 items-center justify-center rounded-full bg-[#0b0c10]/80">
                      <MicOff className="size-3.5" aria-hidden="true" />
                      <span className="sr-only">Muted</span>
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
          {/* Open water below the tiles on narrow stages. */}
          <div aria-hidden="true" className="h-40 @2xl:hidden" />

          <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 size-full" />

          <div
            ref={tagRef}
            data-flip="false"
            inert={left}
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse") setHovered(true);
            }}
            onPointerLeave={() => setHovered(false)}
            onFocus={() => setFocused(true)}
            onBlur={(event) => {
              if (event.currentTarget.contains(event.relatedTarget)) return;
              setFocused(false);
              setOpen(false);
            }}
            onKeyDown={onTagKeyDown}
            className="group/tag invisible absolute top-0 left-0 z-30"
          >
            <button
              ref={tagButtonRef}
              type="button"
              aria-expanded={showCard}
              aria-controls={cardId}
              onClick={() => setOpen((value) => !value)}
              className="group/pill inline-flex min-h-11 min-w-11 items-center justify-center outline-none"
            >
              {/* A small tag with a full-size hit area around it. */}
              <span className="inline-flex h-6 items-center gap-1.5 rounded-md border border-[#4a4f61] bg-[#14161d] px-2 text-xs font-medium whitespace-nowrap shadow-[0_6px_18px_rgba(0,0,0,0.5)] transition-colors group-hover/pill:border-[#6b7289] group-focus-visible/pill:ring-2 group-focus-visible/pill:ring-[#ffcf86] motion-reduce:transition-none">
                {dot(agentColor)}
                {agent.name}
              </span>
              <span className="sr-only">, agent controls</span>
            </button>
            <div
              id={cardId}
              inert={!showCard}
              className={cn(
                "absolute top-full left-1/2 w-52 -translate-x-1/2 transition-opacity duration-150 group-data-[flip=true]/tag:top-auto group-data-[flip=true]/tag:bottom-full motion-reduce:transition-none",
                showCard ? "opacity-100" : "pointer-events-none opacity-0",
              )}
            >
              <div className="rounded-xl border border-[#2d3140] bg-[#12141b] p-3 shadow-[0_16px_40px_rgba(0,0,0,0.6)]">
                <p className="text-xs font-medium">{paused ? "Notes paused" : "Taking notes"}</p>
                <p className="mt-0.5 text-xs text-[#9aa0b0]">{paused ? "Nothing is being recorded" : `${ACTIVITY[state]} now`}</p>
                <div className="mt-2.5 flex gap-1.5">
                  <button type="button" onClick={togglePause} className={cn(textButton, "flex-1 border-[#303545] bg-[#1b1e29] hover:bg-[#252a38]")}>
                    {paused ? <Play className="size-3.5" aria-hidden="true" /> : <Pause className="size-3.5" aria-hidden="true" />}
                    {paused ? "Resume" : "Pause"}
                  </button>
                  <button type="button" onClick={remove} className={cn(textButton, "flex-1 border-[#4a282d] bg-[#2a161a] text-[#ffbab5] hover:bg-[#3b1e24]")}>
                    <X className="size-3.5" aria-hidden="true" />
                    Remove
                  </button>
                </div>
              </div>
            </div>
          </div>

          <aside
            ref={notesRef}
            aria-label="Meeting notes"
            className={cn(
              "relative z-20 rounded-xl border border-[#262a36] bg-[#101219]/95 p-3 @2xl:absolute @2xl:right-4 @2xl:bottom-4 @2xl:w-72",
              !showNotes && "hidden",
            )}
          >
            <p className="text-xs font-medium">Notes by {agent.name}</p>
            <ul className="mt-2 space-y-1.5">
              {NOTE_LINES.map((line, index) => (
                <li key={line} className="relative min-h-4 text-xs leading-4 text-[#c9ceda]">
                  {index < lines ? (
                    line
                  ) : (
                    <span aria-hidden="true" className="absolute top-1.5 left-0 h-1 rounded-full bg-[#2a2f3d]" style={{ width: `${82 - index * 17}%` }} />
                  )}
                </li>
              ))}
            </ul>
          </aside>

          {left ? (
            <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-3 bg-[#0b0c10]/92 p-4 text-center">
              <p className="text-sm font-medium">You left the call</p>
              <button
                ref={rejoinRef}
                type="button"
                onClick={() => {
                  focusNext.current = "leave";
                  setLeft(false);
                }}
                className={cn(textButton, "border-[#303545] bg-[#1b1e29] px-5 hover:bg-[#252a38]")}
              >
                Rejoin
              </button>
            </div>
          ) : null}
        </div>

        <footer className="relative z-30 flex flex-col items-center justify-between gap-3 border-t border-[#1c1f28] px-4 py-3 @2xl:flex-row">
          <div className="flex min-h-11 flex-wrap items-center justify-center gap-3">
            <p role="status" className="flex items-center gap-2 text-xs text-[#b8bdca]">
              {dot(agentColor)}
              {status}
            </p>
            {isRemoved ? (
              <button ref={inviteRef} type="button" onClick={() => setRemoved(null)} className={cn(textButton, "border-[#303545] bg-[#1b1e29] hover:bg-[#252a38]")}>
                Invite back
              </button>
            ) : null}
          </div>

          {controls ?? (
            <div role="group" aria-label="Call controls" className="flex items-center gap-2">
              <div className="flex items-center gap-1 rounded-full border border-[#252936] bg-[#14161d] p-1">
                <button
                  type="button"
                  aria-pressed={micOff}
                  aria-label="Mute microphone"
                  onClick={() => setMicOff((value) => !value)}
                  className={cn(roundButton, micOff ? "bg-[#33191d] text-[#ffbab5]" : "hover:bg-[#22262f]")}
                >
                  {micOff ? <MicOff className="size-4" aria-hidden="true" /> : <Mic className="size-4" aria-hidden="true" />}
                </button>
                <button
                  type="button"
                  aria-pressed={camOff}
                  aria-label="Turn camera off"
                  onClick={() => setCamOff((value) => !value)}
                  className={cn(roundButton, camOff ? "bg-[#33191d] text-[#ffbab5]" : "hover:bg-[#22262f]")}
                >
                  {camOff ? <VideoOff className="size-4" aria-hidden="true" /> : <Video className="size-4" aria-hidden="true" />}
                </button>
                <button
                  type="button"
                  aria-pressed={showNotes}
                  aria-label="Meeting notes"
                  onClick={() => setNotesPinned((value) => !value)}
                  className={cn(roundButton, showNotes ? "bg-[#272c3b]" : "hover:bg-[#22262f]")}
                >
                  <FileText className="size-4" aria-hidden="true" />
                </button>
              </div>
              <button
                ref={leaveRef}
                type="button"
                aria-label="Leave call"
                onClick={() => {
                  focusNext.current = "rejoin";
                  setOpen(false);
                  setHovered(false);
                  setLeft(true);
                }}
                className={cn(roundButton, "bg-[#c93a31] hover:bg-[#d8453b] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0b0c10]")}
              >
                <PhoneOff className="size-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </footer>
      </div>
    </section>
  );
}
