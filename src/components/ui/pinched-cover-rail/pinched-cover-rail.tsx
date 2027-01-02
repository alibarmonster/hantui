"use client";

import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type FocusEvent, type MouseEvent, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Dialog } from "radix-ui";
import { cssColorToRgb, observeTheme } from "@/lib/color";
import { useGalleryInput, type UseGalleryInputOptions } from "@/lib/gallery/use-gallery-input";
import { runCanvasLoop } from "@/lib/glyph/canvas-loop";
import { duration, overlayVariants, spring } from "@/lib/motion";
import { COVER_SHADE_CSS, loadCover, paintCover, typeCss, type CoverDraw } from "@/lib/pinched-rail/covers";
import { CARD_CSS, RAIL, cardWidth, coverScale, edgeness, offsetFrom, stageRatio } from "@/lib/pinched-rail/lens";
import { createRailRenderer, type RailRenderer } from "@/lib/pinched-rail/renderer";
import { cn } from "@/lib/utils";

/** What every cover says, whatever its picture comes from. */
export interface PinchedCoverDetails {
  /** Unique, stable key. */
  id: string;
  /** Name on the cover, also the slide's label. */
  title: string;
  /** Second line on the cover, for example its size. */
  meta?: string;
  /** Small pill in the top corner, for example the file format. */
  tag?: string;
  /** The line under the rail once this cover has arrived; also its description. */
  caption: string;
}

/** A cover made from a picture file. */
export interface PinchedCoverImage extends PinchedCoverDetails {
  /** Picture URL, ideally 16:9. Another origin needs CORS headers, or the rail stays flat. */
  src: string;
  /** Not used with `src`. */
  render?: never;
}

/** A cover drawn in code. */
export interface PinchedCoverDrawing extends PinchedCoverDetails {
  /** Not used with `render`. */
  src?: never;
  /** Draws the picture into a 16:9 context of the given size. Keep it pure; it runs again on resize. */
  render: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
}

export type PinchedCover = PinchedCoverImage | PinchedCoverDrawing;

/** A button that acts on the cover in the middle. Its text never moves. */
export interface PinchedCoverAction {
  /** Button text. */
  label: string;
  /** Icon before the text. */
  icon?: ReactNode;
  /** Runs with the middle cover. */
  onSelect: (item: PinchedCover, index: number) => void;
}

export interface PinchedCoverRailProps {
  /** The covers, in order. With three or more the rail loops. */
  items: PinchedCover[];
  /** Controlled position: the index of the middle cover. */
  index?: number;
  /** Starting index when uncontrolled. @default 0 */
  defaultIndex?: number;
  /** Called once a new cover has arrived in the middle. */
  onIndexChange?: (index: number) => void;
  /** How much taller a picture gets at the very edge, 1 (flat) to 2. @default 1.7 */
  flare?: number;
  /** How far red and blue separate inside the lens, 0 to 1. @default 0.8 */
  split?: number;
  /** Width of the bending zone at rest, as a share of the rail on each side; speed adds up to 0.12. @default 0.18 */
  zone?: number;
  /** Move on by itself. Stops on hover, keyboard focus, with the pause button and under reduced motion. @default true */
  autoplay?: boolean;
  /** Rest time on each cover while autoplaying, in ms. @default 2000 */
  interval?: number;
  /** Main button under the rail, acting on the middle cover. */
  primaryAction?: PinchedCoverAction;
  /** Quieter button under the main one. */
  secondaryAction?: PinchedCoverAction;
  /** Additional classes. A background class here also colors the canvas. */
  className?: string;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const wrapIndex = (value: number, count: number) => (count > 0 ? ((Math.round(value) % count) + count) % count : 0);

/** Where a DOM slide sits. Percentages are of the card itself, so the server needs no measurements. */
function slideTransform(offset: number, land: number, stretch: number): string {
  const scale = coverScale(offset, land);
  const x = Math.round((-50 + offset * RAIL.pitch * 100) * 100) / 100;
  return `translate(${x}%, -50%) scale(${Math.round(scale * 10000) / 10000}, ${Math.round(scale * stretch * 10000) / 10000})`;
}

/** The first painted background behind the canvas, as shader channels. */
function backgroundBehind(element: Element): [number, number, number] {
  for (let node: Element | null = element; node; node = node.parentElement) {
    const color = getComputedStyle(node).backgroundColor;
    if (color === "transparent" || color === "rgba(0, 0, 0, 0)") continue;
    const [r, g, b] = cssColorToRgb(color, node);
    return [r / 255, g / 255, b / 255];
  }
  return [1, 1, 1];
}

/** The gallery input with `bind` on its own, so it can go straight to a `ref` (as `useGallery` does). */
function useRailInput(options: UseGalleryInputOptions) {
  const input = useGalleryInput(options);
  return { bind: input.bind, input };
}

function Art({ item, className }: { /** Cover to show. */ item: PinchedCover; /** Extra classes. */ className?: string }) {
  const { render } = item;
  const paint = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      const ctx = canvas?.getContext("2d");
      if (ctx && canvas) render?.(ctx, canvas.width, canvas.height);
    },
    [render],
  );
  if (item.src === undefined) return <canvas ref={paint} width={1280} height={720} aria-hidden="true" className={cn("size-full", className)} />;
  // A background keeps the component portable; the picture is decoration, the title names it.
  return <div aria-hidden="true" className={cn("size-full bg-muted bg-cover bg-center", className)} style={{ backgroundImage: `url(${JSON.stringify(item.src)})` }} />;
}

const ROUND_BUTTON =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-background text-foreground shadow-sm outline-none transition-[transform,background-color,opacity] hover:bg-muted active:scale-[0.96] disabled:pointer-events-none disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-ring";

/**
 * A rail of 16:9 covers behind a lens: flat and true in the middle, pulled tall, softened and
 * split into color at both edges, more so the faster it moves. One WebGL pass draws the covers;
 * the slides, labels, caption and buttons are real DOM. Without WebGL it is a rail of flat cards.
 */
export function PinchedCoverRail({
  items,
  index,
  defaultIndex = 0,
  onIndexChange,
  flare = 1.7,
  split = 0.8,
  zone = 0.18,
  autoplay = true,
  interval = 2000,
  primaryAction,
  secondaryAction,
  className,
}: PinchedCoverRailProps) {
  const count = items.length;
  const loop = count >= 3;
  const reducedMotion = useReducedMotion();
  const id = useId();
  const [start] = useState(() => (loop ? wrapIndex(index ?? defaultIndex, count) : clamp(Math.round(index ?? defaultIndex), 0, Math.max(0, count - 1))));
  const [arrived, setArrived] = useState(start);
  const [moving, setMoving] = useState(false);
  const [focused, setFocused] = useState(false);
  const [textureWidth, setTextureWidth] = useState(0);
  const [restored, setRestored] = useState(0);
  const [large, setLarge] = useState<{ index: number; theme: string | undefined } | null>(null);
  const shown = clamp(arrived, 0, Math.max(0, count - 1));

  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const coverButtonRef = useRef<HTMLButtonElement>(null);
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);
  const rendererRef = useRef<RailRenderer | null>(null);
  const invalidateRef = useRef<() => void>(() => {});
  const sceneRef = useRef({ items, index, flare, split, zone, loop, onIndexChange });
  const reportedRef = useRef(start);

  const openLarge = useCallback((at: number) => {
    setLarge({ index: at, theme: rootRef.current?.closest("[data-theme]")?.getAttribute("data-theme") ?? undefined });
  }, []);

  const { bind, input } = useRailInput({
    count,
    loop,
    startIndex: start,
    // One cover of drag per cover pitch, so the grabbed point stays under the finger in the middle.
    dragDistance: (width) => cardWidth(width) * RAIL.pitch,
    invalidate: () => invalidateRef.current(),
    onSelect: openLarge,
  });
  const { update, position, dragging, activeIndex, canAutoplay, next, previous, goTo, hold, togglePause, userPaused } = input;

  useEffect(() => {
    sceneRef.current = { items, index, flare, split, zone, loop, onIndexChange };
    invalidateRef.current();
  }, [items, index, flare, split, zone, loop, onIndexChange]);

  /* The render loop: physics, the landing grow, the slides and the canvas, once per frame. */
  const empty = count === 0;
  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const stage = canvas?.parentElement;
    if (!root || !stage || !canvas) return;

    let sleeping = false;
    let background = backgroundBehind(root);
    let last = position();
    let speed = 0;
    let boost = 0;
    let land = 1;
    let landSpeed = 0;
    let landSlot = Math.round(last);
    let wasSettled = true;
    let resizeTimer = 0;

    const renderer = createRailRenderer(canvas, {
      onLost: () => {
        root.dataset.gl = "off";
        invalidateRef.current();
      },
      onRestored: () => setRestored((value) => value + 1),
    });
    rendererRef.current = renderer;

    const loopHandle = runCanvasLoop({
      host: stage,
      canvas,
      isPaused: () => sleeping,
      resize: ({ width, dpr }) => {
        window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(() => {
          const wanted = cardWidth(width) * (1 + RAIL.grow) * dpr;
          setTextureWidth(clamp(Math.round(wanted / 64) * 64, 384, 1024));
        }, 120);
      },
      render: ({ dt, still, width, height, dpr }) => {
        const scene = sceneRef.current;
        const total = scene.items.length;
        const moved = update(dt);
        const at = position();
        const settled = !dragging() && !moved && Math.abs(at - Math.round(at)) < 0.002;

        if (dt > 0) {
          const measured = Math.abs(at - last) / dt;
          speed += (measured - speed) * (1 - Math.exp(-dt / (measured > speed ? 0.07 : 0.2)));
        }
        last = at;
        boost = still ? 0 : Math.min(1, speed / RAIL.fullSpeed) * RAIL.zoneBoost;

        // The cover that has just arrived grows on a spring; leaving, it shrinks back quickly.
        if (settled && Math.round(at) !== landSlot) {
          landSlot = Math.round(at);
          land = 0;
          landSpeed = 0;
        }
        if (still) {
          land = settled ? 1 : 0;
          landSpeed = 0;
        } else if (settled) {
          for (let left = dt; left > 0; left -= 1 / 120) {
            const step = Math.min(left, 1 / 120);
            landSpeed += (-spring.smooth.stiffness * (land - 1) - spring.smooth.damping * landSpeed) * step;
            land += landSpeed * step;
          }
        } else {
          land *= Math.exp(-dt / 0.12);
          landSpeed = 0;
        }

        if (settled !== wasSettled) {
          wasSettled = settled;
          setMoving(!settled);
        }
        if (settled) {
          const now = scene.loop ? wrapIndex(at, total) : clamp(Math.round(at), 0, Math.max(0, total - 1));
          if (now !== reportedRef.current) {
            reportedRef.current = now;
            setArrived(now);
            if (now !== scene.index) scene.onIndexChange?.(now);
          }
        }

        const ready = renderer !== null && renderer.count() === total && total > 0;
        root.dataset.gl = ready ? "ready" : "off";
        const card = cardWidth(width);
        const middle = scene.loop ? wrapIndex(landSlot, total) : landSlot;
        for (let i = 0; i < total; i++) {
          const slide = slideRefs.current[i];
          if (!slide) continue;
          const offset = offsetFrom(i, at, total, scene.loop);
          const x = offset * card * RAIL.pitch;
          // Without WebGL the edges can only stretch a little.
          const stretch = ready || still ? 1 : 1 + 0.14 * edgeness(x, width, scene.zone + boost);
          slide.style.transform = slideTransform(offset, i === middle ? land : 0, stretch);
          slide.style.visibility = Math.abs(x) - card > width / 2 ? "hidden" : "";
          slide.dataset.front = String(settled && i === middle);
        }

        if (ready) {
          renderer.draw({
            width,
            height,
            dpr,
            position: at,
            loop: scene.loop,
            card,
            zone: scene.zone + boost,
            flare: still ? 1 : clamp(scene.flare, 1, 2),
            split: still ? 0 : clamp(scene.split, 0, 1),
            land,
            landSlot,
            cleanSlot: settled ? landSlot : -100000,
            background,
          });
        }
        sleeping = settled && boost < 0.001 && (still || (Math.abs(land - 1) < 0.001 && Math.abs(landSpeed) < 0.01));
        if (sleeping) speed = 0;
      },
    });

    invalidateRef.current = () => {
      sleeping = false;
      loopHandle.wake();
      loopHandle.redraw();
    };

    const repaint = () => {
      background = backgroundBehind(root);
      invalidateRef.current();
    };
    const stopTheme = observeTheme(repaint);
    // A theme switched on a wrapper, not on <html>.
    const themed = root.closest("[data-theme]");
    const themeObserver = new MutationObserver(repaint);
    if (themed) themeObserver.observe(themed, { attributes: true, attributeFilter: ["data-theme", "class"] });
    const visibility = new IntersectionObserver((entries) => hold("offscreen", !(entries[entries.length - 1]?.isIntersecting ?? true)));
    visibility.observe(stage);

    return () => {
      invalidateRef.current = () => {};
      window.clearTimeout(resizeTimer);
      stopTheme();
      themeObserver.disconnect();
      visibility.disconnect();
      loopHandle.dispose();
      renderer?.dispose();
      rendererRef.current = null;
    };
  }, [empty, update, position, dragging, hold]);

  /* Textures: painted again when the covers, their size or the GPU context change. */
  const signature = items.map((item) => [item.id, item.src ?? "", item.title, item.meta ?? "", item.tag ?? ""].join("\u0001")).join("\u0002");
  useEffect(() => {
    const root = rootRef.current;
    const stage = canvasRef.current?.parentElement;
    const renderer = rendererRef.current;
    if (!root || !stage || !renderer || !textureWidth) return;
    let cancelled = false;
    const covers = sceneRef.current.items;

    const paint = async () => {
      const draws: CoverDraw[] = await Promise.all(covers.map((item) => (item.src === undefined ? Promise.resolve(item.render) : loadCover(item.src))));
      await document.fonts.ready;
      if (cancelled) return;
      const card = cardWidth(stage.clientWidth);
      const font = getComputedStyle(root).fontFamily;
      const height = Math.round(textureWidth * RAIL.aspect);
      const labeled = covers.map((item, i) => paintCover(draws[i], textureWidth, height, item, card, font));
      const clean = draws.map((draw) => paintCover(draw, textureWidth, height, null, card, font));
      renderer.upload([...labeled, ...clean]);
      invalidateRef.current();
    };
    // A picture that will not load, or a drawing that throws, leaves the flat cards in place.
    paint().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [signature, textureWidth, restored]);

  /* A controlled index, including putting the rail back when the parent keeps its value. */
  useEffect(() => {
    if (index === undefined || count === 0) return;
    const wanted = loop ? wrapIndex(index, count) : clamp(Math.round(index), 0, count - 1);
    if (wanted !== activeIndex()) goTo(wanted);
  }, [index, arrived, count, loop, activeIndex, goTo]);

  /* Fewer covers than before: stay inside the list. */
  useEffect(() => {
    if (!loop && count > 0 && position() > count - 1) goTo(count - 1, { instant: true });
    invalidateRef.current();
  }, [count, loop, position, goTo]);

  /* Autoplay counts from the moment a cover arrives. */
  useEffect(() => {
    if (!autoplay || count < 2 || moving || userPaused) return;
    let timer = 0;
    const wait = () => {
      timer = window.setTimeout(
        () => {
          if (!canAutoplay()) wait();
          else if (!loop && activeIndex() >= count - 1) goTo(0);
          else next();
        },
        Math.max(1000, interval),
      );
    };
    wait();
    return () => window.clearTimeout(timer);
  }, [autoplay, interval, count, loop, moving, arrived, userPaused, canAutoplay, activeIndex, goTo, next]);

  useEffect(() => {
    hold("open", large !== null);
  }, [large, hold]);

  /* A tap beside the middle cover brings that neighbor in. The gallery swallows the click after a drag. */
  const onStageClick = (event: MouseEvent<HTMLDivElement>) => {
    // The middle cover has its own button, which also answers the keyboard (no pointer position).
    if (event.target instanceof Element && event.target.closest("button")) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const from = event.clientX - rect.left - rect.width / 2;
    if (Math.abs(from) <= (cardWidth(rect.width) * (1 + RAIL.grow)) / 2) return;
    if (from < 0) previous();
    else next();
  };

  const onFocus = (event: FocusEvent<HTMLDivElement>) => {
    // Only keyboard focus stops the rail: a tapped button should not freeze it.
    if (!event.target.matches(":focus-visible")) return;
    hold("focus", true);
    setFocused(true);
  };
  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (event.currentTarget.contains(event.relatedTarget)) return;
    hold("focus", false);
    setFocused(false);
  };

  const current = items[shown];
  const viewing = large ? items[large.index] : undefined;
  const captionId = `${id}-caption`;
  const ratio = stageRatio(clamp(flare, 1, 2), clamp(split, 0, 1));
  const radius: CSSProperties = { borderRadius: `${RAIL.radius * 100}cqw` };
  const act = (action: PinchedCoverAction, at: number) => {
    const item = items[at];
    if (item) action.onSelect(item, at);
  };

  return (
    <div
      ref={rootRef}
      role="region"
      aria-roledescription="carousel"
      aria-label="Cover rail"
      data-gl="off"
      onFocus={onFocus}
      onBlur={onBlur}
      className={cn("group/rail @container relative w-full overflow-hidden bg-background text-foreground", className)}
    >
      {current ? (
        <>
          <div
            ref={bind}
            onClick={onStageClick}
            style={{ height: `calc(${CARD_CSS} * ${ratio})` }}
            className="relative w-full cursor-grab touch-pan-y select-none group-data-[gl=off]/rail:[mask-image:linear-gradient(90deg,transparent,#000_12%,#000_88%,transparent)] active:cursor-grabbing"
          >
            <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 size-full group-data-[gl=off]/rail:invisible" />
            {items.map((item, i) => (
              <div
                key={item.id}
                ref={(element) => {
                  slideRefs.current[i] = element;
                }}
                role="group"
                aria-roledescription="slide"
                aria-label={`${i + 1} of ${count}: ${item.title}`}
                inert={i !== shown}
                data-front={i === start}
                className="group/slide @container absolute top-1/2 left-1/2 aspect-video"
                style={{ width: CARD_CSS, transform: slideTransform(offsetFrom(i, start, count, loop), i === start ? 1 : 0, 1) }}
              >
                <div className="relative size-full overflow-hidden group-data-[gl=ready]/rail:opacity-0" style={radius}>
                  <Art item={item} />
                  <div aria-hidden="true" className="absolute inset-0" style={{ background: COVER_SHADE_CSS }} />
                </div>
                <div className="pointer-events-none absolute inset-0 text-white [text-shadow:0_1px_3px_rgb(13_12_36/0.35)] group-data-[gl=ready]/rail:opacity-0 group-data-[gl=ready]/rail:group-data-[front=true]/slide:opacity-100">
                  <div className="absolute right-[6cqw] bottom-[6cqw] left-[6cqw]">
                    <p className="truncate leading-[1.25] font-semibold" style={{ fontSize: typeCss("title") }}>
                      {item.title}
                    </p>
                    {item.meta ? (
                      <p className="truncate leading-[1.3] text-white/90" style={{ fontSize: typeCss("meta") }}>
                        {item.meta}
                      </p>
                    ) : null}
                  </div>
                  {item.tag ? (
                    <span
                      className="absolute top-[6cqw] right-[6cqw] inline-flex h-[1.9em] items-center rounded-full bg-white/85 px-[0.75em] font-semibold text-[#14161c] [text-shadow:none]"
                      style={{ fontSize: typeCss("tag") }}
                    >
                      {item.tag}
                    </span>
                  ) : null}
                </div>
              </div>
            ))}
            <button
              ref={coverButtonRef}
              type="button"
              aria-haspopup="dialog"
              aria-label={`Open ${current.title} large`}
              aria-describedby={captionId}
              onClick={() => openLarge(activeIndex())}
              className="absolute top-1/2 left-1/2 aspect-video -translate-1/2 cursor-zoom-in rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              style={{ width: `calc(${CARD_CSS} * ${1 + RAIL.grow})` }}
            />
          </div>

          <div className="mx-auto flex w-full max-w-md items-center gap-2 px-4 pt-2">
            <button type="button" aria-label="Previous cover" disabled={count < 2 || (!loop && shown === 0)} onClick={previous} className={ROUND_BUTTON}>
              <ChevronLeft aria-hidden="true" className="size-5" />
            </button>
            <p
              id={captionId}
              aria-live={autoplay && !userPaused && !focused ? "off" : "polite"}
              className={cn("min-h-10 min-w-0 flex-1 content-center text-center text-sm leading-5 text-balance text-muted-foreground transition-opacity ease-out", moving && "opacity-0")}
              style={{ transitionDuration: `${moving ? duration.quick : duration.slow}s` }}
            >
              {current.caption}
            </p>
            <button type="button" aria-label="Next cover" disabled={count < 2 || (!loop && shown === count - 1)} onClick={next} className={ROUND_BUTTON}>
              <ChevronRight aria-hidden="true" className="size-5" />
            </button>
          </div>

          {autoplay && count > 1 ? (
            <div className="flex justify-center motion-reduce:hidden">
              <button
                type="button"
                aria-label={userPaused ? "Start automatic movement" : "Pause automatic movement"}
                onClick={togglePause}
                className="inline-flex size-11 items-center justify-center rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                {userPaused ? <Play aria-hidden="true" className="size-4" /> : <Pause aria-hidden="true" className="size-4" />}
              </button>
            </div>
          ) : null}

          {primaryAction || secondaryAction ? (
            <div className="mx-auto flex w-full max-w-md flex-col gap-1 px-4 pt-3 pb-2">
              {primaryAction ? (
                <button
                  type="button"
                  onClick={() => act(primaryAction, activeIndex())}
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-foreground px-5 text-sm font-medium text-background outline-none transition-transform active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  {primaryAction.icon}
                  {primaryAction.label}
                </button>
              ) : null}
              {secondaryAction ? (
                <button
                  type="button"
                  onClick={() => act(secondaryAction, activeIndex())}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full px-5 text-sm font-medium text-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {secondaryAction.icon}
                  {secondaryAction.label}
                </button>
              ) : null}
            </div>
          ) : null}
        </>
      ) : (
        <p className="px-4 py-12 text-center text-sm text-muted-foreground">No covers yet.</p>
      )}

      <Dialog.Root open={viewing !== undefined} onOpenChange={(open) => !open && setLarge(null)}>
        <AnimatePresence>
          {large && viewing ? (
            <Dialog.Portal forceMount>
              <div data-theme={large.theme} className="pointer-events-none fixed inset-0 z-50 grid place-items-center p-3 text-foreground">
                <Dialog.Overlay asChild forceMount>
                  <motion.div
                    className="absolute inset-0 bg-background/90 backdrop-blur-sm"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, pointerEvents: "none" }}
                    transition={{ duration: duration.base }}
                  />
                </Dialog.Overlay>
                <Dialog.Content
                  asChild
                  forceMount
                  onCloseAutoFocus={(event) => {
                    event.preventDefault();
                    coverButtonRef.current?.focus({ preventScroll: true });
                  }}
                >
                  <motion.div
                    variants={overlayVariants(reducedMotion)}
                    initial="hidden"
                    animate="visible"
                    exit="exit"
                    className="pointer-events-auto relative max-h-full w-full max-w-3xl overflow-y-auto rounded-2xl border border-border bg-background p-3 shadow-2xl outline-none"
                  >
                    <div className="aspect-video w-full overflow-hidden rounded-xl bg-muted">
                      <Art item={viewing} />
                    </div>
                    <div className="flex items-start gap-3 px-1 pt-3">
                      <div className="min-w-0 flex-1">
                        <Dialog.Title className="text-base font-semibold">{viewing.title}</Dialog.Title>
                        <Dialog.Description className="text-sm text-muted-foreground">{viewing.caption}</Dialog.Description>
                        {viewing.meta || viewing.tag ? <p className="mt-1 text-xs text-muted-foreground">{[viewing.meta, viewing.tag].filter(Boolean).join(" · ")}</p> : null}
                      </div>
                      <Dialog.Close aria-label="Close" className={ROUND_BUTTON}>
                        <X aria-hidden="true" className="size-5" />
                      </Dialog.Close>
                    </div>
                    {primaryAction ? (
                      <button
                        type="button"
                        onClick={() => act(primaryAction, large.index)}
                        className="mt-3 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-foreground px-5 text-sm font-medium text-background outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                      >
                        {primaryAction.icon}
                        {primaryAction.label}
                      </button>
                    ) : null}
                  </motion.div>
                </Dialog.Content>
              </div>
            </Dialog.Portal>
          ) : null}
        </AnimatePresence>
      </Dialog.Root>
    </div>
  );
}
