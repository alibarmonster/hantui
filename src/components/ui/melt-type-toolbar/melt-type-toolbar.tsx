"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { ALargeSmall, Bold, CaseUpper, ListChevronsUpDown, TextAlignCenter, TextAlignEnd, TextAlignStart, Undo2 } from "lucide-react";
import { createMeltSpring, meltTab } from "@/lib/melt";
import { cn } from "@/lib/utils";

export interface MeltToolbarOption {
  /** Unique id inside its panel; this is what `value` holds. */
  id: string;
  /** Accessible name, and the text of the option when it has no `icon` or `content`. */
  label: string;
  /** Icon shown instead of the label. */
  icon?: ReactNode;
  /** Anything else to show instead of the label, such as the label set in its own weight. */
  content?: ReactNode;
}

export interface MeltToolbarPanelContext {
  /** Value of this item. */
  value: string | string[] | boolean | undefined;
  /** Set the value of this item. */
  setValue: (value: string | string[] | boolean) => void;
  /** Close the panel and return focus to its button. */
  close: () => void;
}

export interface MeltToolbarPanel {
  /** "options" picks one, "toggle" presses any number (without `options` the button itself is the toggle), "custom" renders your own. */
  kind: "options" | "toggle" | "custom";
  /** Choices of an options or toggle panel. */
  options?: MeltToolbarOption[];
  /** Side by side or stacked. Defaults to a row when every option has an icon, else a column. */
  layout?: "row" | "column";
  /** Content of a custom panel. */
  render?: (context: MeltToolbarPanelContext) => ReactNode;
}

export interface MeltToolbarItem {
  /** Unique id, and the key in `value`. */
  id: string;
  /** Name of the button, shown as it swells out of the bar. */
  label: string;
  /** Icon in the bar. */
  icon: ReactNode;
  /** Panel that grows out of the bar when the button is pressed. */
  panel?: MeltToolbarPanel;
  /** Called on every press of the button. */
  onPress?: () => void;
}

/** What is set, by item id: an option id, the pressed ids of a toggle panel, or whether a toggle button is on. */
export type MeltToolbarValue = Record<string, string | string[] | boolean>;

export interface MeltTypeToolbarProps {
  /** Buttons of the bar. Defaults to size, weight, alignment, line height, capitals and start over. */
  items?: MeltToolbarItem[];
  /** Controlled settings. */
  value?: MeltToolbarValue;
  /** Settings at first when uncontrolled. */
  defaultValue?: MeltToolbarValue;
  /** Called with all settings when one changes. */
  onValueChange?: (value: MeltToolbarValue) => void;
  /** Controlled id of the item whose panel is open, or null. */
  openId?: string | null;
  /** Called when a panel opens, changes or closes. */
  onOpenChange?: (id: string | null) => void;
  /** Side the names and panels prefer. They use the other one when there is no room. @default "top" */
  placement?: "top" | "bottom";
  /** Text whose selection summons the toolbar, which then floats by it. Its parent should be positioned. */
  selection?: RefObject<HTMLElement | null>;
  /** A bar in the foreground color, or a light bar in the background color. @default "ink" */
  tone?: "ink" | "paper";
  /** Accessible name of the toolbar. @default "Text style" */
  "aria-label"?: string;
  /** Additional classes for the toolbar. */
  className?: string;
}

/* -------------------------------------------------------------------------- the ink (no React) */

/** Corner radius of the bar and of the shapes that grow out of it, in px. */
const BAR_RADIUS = 19;
const TAB_RADIUS = 13;
/** A panel this close to an end of the bar lines up with it. */
const FLUSH = 16;

interface Shown {
  kind: "name" | "panel";
  id: string;
}

const fixed = (v: number) => Math.round(v * 100) / 100;

/** The part of the viewport a node can be seen in: the window, cut down by any ancestor that clips. */
function visibleBounds(node: Element): { top: number; bottom: number } {
  let top = 0;
  let bottom = window.innerHeight;
  for (let parent = node.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
    if (getComputedStyle(parent).overflowY === "visible") continue;
    const box = parent.getBoundingClientRect();
    top = Math.max(top, box.top);
    bottom = Math.min(bottom, box.bottom);
  }
  return { top, bottom };
}

/**
 * The bar and whatever grows out of it, as one path on three springs: where the tab is, how wide and
 * how tall. The loop runs only while they move.
 */
function createToolbarInk(root: () => HTMLElement | null) {
  const options = { overshoot: 0.25, settle: 0.26, rest: 0.1 };
  const x = createMeltSpring(0, options);
  const width = createMeltSpring(0, options);
  const height = createMeltSpring(0, options);
  let frame = 0;
  let last = 0;
  /** 1 grows upward, -1 downward. Only chosen while nothing sticks out, so the outline never jumps. */
  let side = 1;
  let preferred: "top" | "bottom" = "top";
  let shown: Shown | null = null;
  let still = false;
  let observed: HTMLElement | null = null;
  let content: HTMLElement | null = null;

  const resize = new ResizeObserver(() => update());

  const byId = (node: HTMLElement, attribute: string, id: string) => Array.from(node.querySelectorAll<HTMLElement>(`[${attribute}]`)).find((el) => el.getAttribute(attribute) === id) ?? null;

  function draw() {
    const node = observed;
    const bar = node?.querySelector<HTMLElement>('[data-tool="bar"]');
    const ink = node?.querySelector('[data-tool="ink"]');
    const layer = node?.querySelector<HTMLElement>('[data-tool="layer"]');
    if (!bar || !ink || !layer) return;
    const barWidth = bar.offsetWidth;
    const barHeight = bar.offsetHeight;
    const tall = Math.max(0, height.value);
    const d = meltTab(
      { x: 0, y: 0, width: barWidth, height: barHeight },
      { x: x.value, y: side > 0 ? -tall : barHeight, width: width.value, height: tall },
      { radius: BAR_RADIUS, tabRadius: TAB_RADIUS },
    );
    ink.setAttribute("d", d);
    layer.style.clipPath = d ? `path("${d}")` : "none";
    if (content) {
      // The words ride on the outline, at their full size, and the outline uncovers them.
      const left = x.value + width.value / 2 - content.offsetWidth / 2;
      content.style.transform = `translate(${fixed(left)}px, ${fixed(side > 0 ? -content.offsetHeight : barHeight)}px)`;
    }
  }

  function tick(now: number) {
    const dt = last ? Math.min(0.064, (now - last) / 1000) : 1 / 60;
    last = now;
    let moving = x.step(dt);
    moving = width.step(dt) || moving;
    moving = height.step(dt) || moving;
    draw();
    frame = moving ? requestAnimationFrame(tick) : 0;
  }

  function start() {
    if (frame) return;
    last = 0;
    frame = requestAnimationFrame(tick);
  }

  /** Aim the springs at what should show now, measured fresh. */
  function update() {
    const node = observed;
    const bar = node?.querySelector<HTMLElement>('[data-tool="bar"]');
    if (!node || !bar) return;
    const button = shown ? byId(bar, "data-tool-button", shown.id) : null;
    const next = shown ? byId(node, `data-tool-${shown.kind}`, shown.id) : null;
    const sunk = height.value < 1 && height.target === 0;
    if (!shown || !button || !next) {
      if (still) height.jump(0);
      else height.set(0);
    } else {
      content = next;
      const barWidth = bar.offsetWidth;
      if (sunk) {
        const tallest = Math.max(0, ...Array.from(node.querySelectorAll<HTMLElement>("[data-tool-panel], [data-tool-name]"), (el) => el.offsetHeight)) + 8;
        const box = bar.getBoundingClientRect();
        const bounds = visibleBounds(node);
        const above = box.top - bounds.top;
        const below = bounds.bottom - box.bottom;
        const up = preferred === "top" ? above >= tallest || above >= below : !(below >= tallest || below >= above);
        side = up ? 1 : -1;
      }
      const wide = next.offsetWidth;
      const center = button.offsetLeft - bar.scrollLeft + button.offsetWidth / 2;
      let left = center - wide / 2;
      if (wide >= barWidth) left = (barWidth - wide) / 2;
      else if (left < FLUSH) left = 0;
      else if (left + wide > barWidth - FLUSH) left = barWidth - wide;
      if (still) {
        x.jump(left);
        width.jump(wide);
        height.jump(next.offsetHeight);
      } else {
        if (sunk) {
          // Out of the bar under its own button: a little narrow first, then it fills out.
          const narrow = Math.min(wide, Math.max(44, wide * 0.7));
          x.jump(left + (wide - narrow) / 2);
          width.jump(narrow);
        }
        x.set(left);
        width.set(wide);
        height.set(next.offsetHeight);
      }
    }
    draw();
    if (!still) start();
  }

  return {
    /** Grow, move or sink the tab. */
    sync(nextShown: Shown | null, placement: "top" | "bottom", reduced: boolean) {
      const node = root();
      if (!node) return;
      if (node !== observed) {
        resize.disconnect();
        observed = node;
      }
      for (const el of node.querySelectorAll('[data-tool="bar"], [data-tool-panel], [data-tool-name]')) resize.observe(el);
      shown = nextShown;
      preferred = placement;
      still = reduced;
      update();
    },
    /** Measure and aim again, after scrolling or a font arriving. */
    update,
    dispose() {
      cancelAnimationFrame(frame);
      frame = 0;
      resize.disconnect();
    },
  };
}

type ToolbarInk = ReturnType<typeof createToolbarInk>;

/* -------------------------------------------------------------------------- default items */

const DEFAULT_VALUE: MeltToolbarValue = { size: "m", weight: "regular", align: "left", leading: "normal", caps: false };

const ALIGN_ICONS: Record<string, ReactNode> = {
  left: <TextAlignStart />,
  center: <TextAlignCenter />,
  right: <TextAlignEnd />,
};

const SIZES: [id: string, label: string, text: string][] = [
  ["s", "Small", "text-[14px]"],
  ["m", "Medium", "text-[17px]"],
  ["l", "Large", "text-[20px]"],
  ["xl", "Extra large", "text-[23px]"],
];

const defaultItems = (value: MeltToolbarValue, reset: () => void): MeltToolbarItem[] => [
  {
    id: "size",
    label: "Size",
    icon: <ALargeSmall />,
    panel: { kind: "options", layout: "row", options: SIZES.map(([id, label, text]) => ({ id, label, content: <span className={text}>Aa</span> })) },
  },
  {
    id: "weight",
    label: "Weight",
    icon: <Bold />,
    panel: {
      kind: "options",
      options: [
        { id: "light", label: "Light", content: <span className="font-light">Light</span> },
        { id: "regular", label: "Regular" },
        { id: "heavy", label: "Heavy", content: <span className="font-extrabold">Heavy</span> },
      ],
    },
  },
  {
    id: "align",
    label: "Alignment",
    icon: ALIGN_ICONS[String(value.align)] ?? <TextAlignStart />,
    panel: {
      kind: "options",
      options: [
        { id: "left", label: "Align left", icon: <TextAlignStart /> },
        { id: "center", label: "Center", icon: <TextAlignCenter /> },
        { id: "right", label: "Align right", icon: <TextAlignEnd /> },
      ],
    },
  },
  {
    id: "leading",
    label: "Line height",
    icon: <ListChevronsUpDown />,
    panel: {
      kind: "options",
      options: [
        { id: "tight", label: "Tight" },
        { id: "normal", label: "Normal" },
        { id: "loose", label: "Loose" },
      ],
    },
  },
  { id: "caps", label: "All capitals", icon: <CaseUpper />, panel: { kind: "toggle" } },
  { id: "reset", label: "Start over", icon: <Undo2 />, onPress: reset },
];

/* -------------------------------------------------------------------------- panel */

/** Move focus to the chosen option, or the first control, of a panel. */
function focusPanel(panelId: string) {
  const panel = document.getElementById(panelId);
  const target = panel?.querySelector<HTMLElement>('[aria-checked="true"]') ?? panel?.querySelector<HTMLElement>('button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])');
  target?.focus({ preventScroll: true });
}

const prefersStill = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const pressedIds = (value: MeltToolbarValue[string] | undefined) => (Array.isArray(value) ? value : []);
/** A toggle panel without options is no panel: the button itself toggles. */
const hasPanel = (item: MeltToolbarItem) => item.panel !== undefined && (item.panel.kind === "custom" || (item.panel.options?.length ?? 0) > 0);

const TILE = "cursor-pointer outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset [&_svg]:size-[19px] [&_svg]:shrink-0";

const TONES = {
  ink: { text: "text-background", fill: "fill-foreground", hover: "hover:bg-background/10", on: "bg-background/[0.18] hover:bg-background/[0.22]" },
  paper: { text: "text-foreground", fill: "fill-background stroke-border", hover: "hover:bg-foreground/[0.06]", on: "bg-foreground/[0.12] hover:bg-foreground/[0.14]" },
} as const;

interface PanelBodyProps {
  /** Item the panel belongs to. */
  item: MeltToolbarItem;
  /** Value and ways to change it. */
  context: MeltToolbarPanelContext;
  /** Classes of the chosen tone. */
  tone: (typeof TONES)[keyof typeof TONES];
}

/** The choices inside one panel. */
function PanelBody({ item, context, tone }: PanelBodyProps) {
  const panel = item.panel;
  if (!panel) return null;
  if (panel.kind === "custom") {
    return (
      <div role="group" aria-label={item.label} className="p-1.5">
        {panel.render?.(context)}
      </div>
    );
  }
  const options = panel.options ?? [];
  const radio = panel.kind === "options";
  const pressed = pressedIds(context.value);
  const row = (panel.layout ?? (options.every((option) => option.icon) ? "row" : "column")) === "row";
  const checked = options.findIndex((option) => option.id === context.value);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
    const from = buttons.indexOf(event.target as HTMLButtonElement);
    const targets: Record<string, number | undefined> = { ArrowRight: from + 1, ArrowDown: from + 1, ArrowLeft: from - 1, ArrowUp: from - 1, Home: 0, End: buttons.length - 1 };
    const to = targets[event.key];
    if (to === undefined || from < 0) return;
    event.preventDefault();
    event.stopPropagation();
    const next = (to + buttons.length) % buttons.length;
    buttons[next].focus();
    // In a radio group, moving is choosing.
    if (radio) context.setValue(options[next].id);
  };

  return (
    <div role={radio ? "radiogroup" : "group"} aria-label={item.label} onKeyDown={onKeyDown} className={cn("flex p-1.5", row ? "gap-[3px]" : "flex-col gap-px")}>
      {options.map((option, i) => {
        const on = radio ? option.id === context.value : pressed.includes(option.id);
        const words = !option.icon && !option.content;
        return (
          <button
            key={option.id}
            type="button"
            role={radio ? "radio" : undefined}
            aria-checked={radio ? on : undefined}
            aria-pressed={radio ? undefined : on}
            aria-label={words ? undefined : option.label}
            tabIndex={!radio || i === Math.max(0, checked) ? 0 : -1}
            onClick={() => context.setValue(radio ? option.id : on ? pressed.filter((id) => id !== option.id) : [...pressed, option.id])}
            className={cn(
              TILE,
              "flex shrink-0 items-center rounded-[11px] text-sm whitespace-nowrap",
              row ? "h-11 min-w-[50px] justify-center px-2" : "h-10 min-w-[132px] justify-start px-3 pointer-coarse:h-11",
              on ? tone.on : tone.hover,
            )}
          >
            {option.icon ?? option.content ?? option.label}
          </button>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- component */

/** A toolbar with no popovers: names and panels swell out of the bar itself and sink back into it. */
export function MeltTypeToolbar({
  items,
  value,
  defaultValue,
  onValueChange,
  openId,
  onOpenChange,
  placement = "top",
  selection,
  tone = "ink",
  "aria-label": ariaLabel = "Text style",
  className,
}: MeltTypeToolbarProps) {
  const id = useId();
  const [internal, setInternal] = useState<MeltToolbarValue>(() => defaultValue ?? (items ? {} : DEFAULT_VALUE));
  const current = value ?? internal;
  const [internalOpen, setInternalOpen] = useState<string | null>(null);
  const [named, setNamed] = useState<string | null>(null);
  const [tabStop, setTabStop] = useState("");
  /** In selection mode: there is a selection to float by, and on which side of it the bar sits. */
  const [floating, setFloating] = useState<{ shown: boolean; above: boolean }>({ shown: false, above: true });

  const emit = (next: MeltToolbarValue) => {
    if (value === undefined) setInternal(next);
    onValueChange?.(next);
  };
  const list = items ?? defaultItems(current, () => emit(defaultValue ?? DEFAULT_VALUE));

  const wanted = openId !== undefined ? openId : internalOpen;
  const hidden = selection !== undefined && !floating.shown;
  const open = !hidden && list.some((item) => item.id === wanted && hasPanel(item)) ? wanted : null;
  const name = !hidden && open === null && list.some((item) => item.id === named) ? named : null;
  const stop = list.some((item) => item.id === tabStop) ? tabStop : list[0]?.id;
  const side = selection && !floating.above ? "bottom" : placement;
  const colors = TONES[tone];

  const rootRef = useRef<HTMLDivElement>(null);
  const inkRef = useRef<ToolbarInk | null>(null);
  /** The pointer has already seen a name, so the next ones come at once. */
  const warm = useRef(false);
  const showTimer = useRef(0);
  const hideTimer = useRef(0);
  /** Focus should move into the panel once it is open. */
  const enter = useRef<string | null>(null);

  const show = (next: string | null) => {
    if (next === open) return;
    if (openId === undefined) setInternalOpen(next);
    onOpenChange?.(next);
  };
  const buttonOf = (itemId: string) => document.getElementById(`${id}-button-${itemId}`);
  const close = () => {
    if (open === null) return;
    // The name that focus would raise is put away again at once: the panel sinks into the bar.
    buttonOf(open)?.focus({ preventScroll: true });
    setNamed(null);
    show(null);
  };

  // Listeners outlive a render, so they call through here.
  const live = useRef<{ show: typeof show } | null>(null);
  useLayoutEffect(() => {
    live.current = { show };
  });

  useLayoutEffect(() => {
    const ink = createToolbarInk(() => rootRef.current);
    inkRef.current = ink;
    rootRef.current?.setAttribute("data-melted", "");
    // Panels are sized by their words, which change width when the web font arrives.
    let mounted = true;
    void document.fonts?.ready.then(() => mounted && ink.update());
    return () => {
      mounted = false;
      ink.dispose();
      inkRef.current = null;
    };
  }, []);

  const signature = list.map((item) => item.id).join(" ");
  useLayoutEffect(() => {
    inkRef.current?.sync(open !== null ? { kind: "panel", id: open } : name !== null ? { kind: "name", id: name } : null, side, prefersStill());
    if (open !== null && enter.current === open) focusPanel(`${id}-${open}`);
    enter.current = null;
  }, [id, open, name, side, signature]);

  useEffect(
    () => () => {
      window.clearTimeout(showTimer.current);
      window.clearTimeout(hideTimer.current);
    },
    [],
  );

  // A press anywhere else closes the panel; in selection mode the selected text does not count.
  useEffect(() => {
    if (open === null) return;
    const away = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !selection?.current?.contains(target)) live.current?.show(null);
    };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [open, selection]);

  // Selection mode: float by the selected text and follow it. On touch, sit at the bottom, above the keyboard.
  useEffect(() => {
    if (!selection) return;
    let frame = 0;
    let pressing = false;
    let visible = false;
    const place = () => {
      frame = 0;
      const node = rootRef.current;
      const text = selection.current;
      if (!node || !text) return;
      const marked = document.getSelection();
      const ours = marked !== null && !marked.isCollapsed && marked.rangeCount > 0 && text.contains(marked.anchorNode) && text.contains(marked.focusNode);
      if (!ours) {
        // Keep the bar while someone is working in it.
        if (visible && !node.contains(document.activeElement)) {
          visible = false;
          live.current?.show(null);
          setFloating((now) => ({ ...now, shown: false }));
        }
        return;
      }
      const rect = marked.getRangeAt(0).getBoundingClientRect();
      const parent = (node.offsetParent as HTMLElement | null) ?? document.body;
      const frameBox = parent.getBoundingClientRect();
      const width = node.offsetWidth;
      const height = node.offsetHeight;
      const view = window.visualViewport;
      let left: number;
      let top: number;
      let above = true;
      if (window.matchMedia("(pointer: coarse)").matches && view) {
        left = view.offsetLeft + (view.width - width) / 2;
        top = view.offsetTop + view.height - height - 8;
      } else {
        left = Math.max(8, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 8));
        above = rect.top - height - 10 >= visibleBounds(node).top;
        top = above ? rect.top - height - 10 : rect.bottom + 10;
      }
      node.style.transform = `translate(${fixed(left - frameBox.left - parent.clientLeft + parent.scrollLeft)}px, ${fixed(top - frameBox.top - parent.clientTop + parent.scrollTop)}px)`;
      // Appear only once the drag that makes the selection has ended.
      visible = visible || !pressing;
      const shown = visible;
      setFloating((now) => (now.shown === shown && now.above === above ? now : { shown, above }));
    };
    const ask = () => {
      if (!frame) frame = requestAnimationFrame(place);
    };
    const down = (event: PointerEvent) => {
      pressing = !rootRef.current?.contains(event.target as Node);
    };
    const up = () => {
      pressing = false;
      ask();
    };
    const toBar = (event: globalThis.KeyboardEvent) => {
      // Alt+F10 is the usual way from text into its toolbar.
      if (event.altKey && event.key === "F10") {
        event.preventDefault();
        rootRef.current?.querySelector<HTMLElement>('[data-tool-button][tabindex="0"]')?.focus();
      }
    };
    ask();
    document.addEventListener("selectionchange", ask);
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("pointerup", up, true);
    document.addEventListener("pointercancel", up, true);
    document.addEventListener("keydown", toBar);
    document.addEventListener("focusout", ask);
    window.addEventListener("scroll", ask, { capture: true, passive: true });
    window.addEventListener("resize", ask);
    window.visualViewport?.addEventListener("resize", ask);
    window.visualViewport?.addEventListener("scroll", ask);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("selectionchange", ask);
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("pointerup", up, true);
      document.removeEventListener("pointercancel", up, true);
      document.removeEventListener("keydown", toBar);
      document.removeEventListener("focusout", ask);
      window.removeEventListener("scroll", ask, { capture: true });
      window.removeEventListener("resize", ask);
      window.visualViewport?.removeEventListener("resize", ask);
      window.visualViewport?.removeEventListener("scroll", ask);
    };
  }, [selection]);

  /* ---- names */

  const hint = (itemId: string) => {
    window.clearTimeout(showTimer.current);
    window.clearTimeout(hideTimer.current);
    if (warm.current) setNamed(itemId);
    else
      showTimer.current = window.setTimeout(() => {
        warm.current = true;
        setNamed(itemId);
      }, 400);
  };
  const unhint = () => {
    window.clearTimeout(showTimer.current);
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      setNamed(null);
      hideTimer.current = window.setTimeout(() => {
        warm.current = false;
      }, 300);
    }, 120);
  };

  /* ---- presses and keys */

  const press = (item: MeltToolbarItem) => {
    window.clearTimeout(showTimer.current);
    setNamed(null);
    setTabStop(item.id);
    item.onPress?.();
    if (hasPanel(item)) {
      show(open === item.id ? null : item.id);
      return;
    }
    show(null);
    if (item.panel?.kind === "toggle") emit({ ...current, [item.id]: current[item.id] !== true });
  };

  const onBarKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const from = list.findIndex((item) => item.id === event.currentTarget.dataset.toolButton);
    if (from < 0) return;
    const item = list[from];
    if ((event.key === "ArrowUp" || event.key === "ArrowDown") && hasPanel(item)) {
      event.preventDefault();
      if (open === item.id) focusPanel(`${id}-${item.id}`);
      else {
        enter.current = item.id;
        setNamed(null);
        show(item.id);
      }
      return;
    }
    const targets: Record<string, number | undefined> = { ArrowRight: from + 1, ArrowLeft: from - 1, Home: 0, End: list.length - 1 };
    const to = targets[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const next = list[(to + list.length) % list.length];
    setTabStop(next.id);
    buttonOf(next.id)?.focus();
    // An open panel goes along to the next button that has one.
    if (open !== null) show(hasPanel(next) ? next.id : null);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Escape") return;
    if (open !== null) {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (name !== null) {
      event.preventDefault();
      window.clearTimeout(showTimer.current);
      setNamed(null);
    } else if (selection && event.target instanceof HTMLElement) {
      // Out of a floating bar, back to the text.
      event.preventDefault();
      event.target.blur();
    }
  };

  const onFocus = (event: FocusEvent<HTMLButtonElement>, itemId: string) => {
    setTabStop(itemId);
    // A keyboard user reads the name at once.
    if (event.currentTarget.matches(":focus-visible")) {
      window.clearTimeout(hideTimer.current);
      warm.current = true;
      setNamed(itemId);
    }
  };

  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget;
    if (next instanceof Node && event.currentTarget.contains(next)) return;
    setNamed(null);
    warm.current = false;
    // Focus that moved on, not a press on nothing.
    if (next instanceof Node) show(null);
  };

  return (
    <div
      ref={rootRef}
      role="toolbar"
      aria-label={ariaLabel}
      inert={hidden || undefined}
      onKeyDown={onKeyDown}
      onBlur={onBlur}
      onPointerLeave={unhint}
      // In selection mode a press on the bar must not drop the selection.
      onPointerDown={
        selection
          ? (event) => {
              if (!(event.target as Element).closest("input, textarea, select")) event.preventDefault();
            }
          : undefined
      }
      className={cn(
        // Seven buttons fit; more scroll sideways.
        "group/tools w-fit max-w-[min(100%,385px)] select-none",
        colors.text,
        selection ? "absolute top-0 left-0 z-50" : "relative",
        selection && "transition-[opacity,visibility] duration-150",
        hidden && "invisible opacity-0",
        className,
      )}
    >
      <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full overflow-visible drop-shadow-[0_8px_14px_rgb(0_0_0/0.16)]">
        <path data-tool="ink" className={colors.fill} />
      </svg>
      {/* Before the shape is drawn (server render), the bar is a plain rounded box. */}
      <span aria-hidden="true" className={cn("absolute inset-0 rounded-[19px] group-data-melted/tools:hidden", tone === "ink" ? "bg-foreground" : "border bg-background")} />

      <div
        data-tool="bar"
        onScroll={() => inkRef.current?.update()}
        className="relative flex gap-px overflow-x-auto p-1.5 sm:gap-[3px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {list.map((item) => {
          const panel = hasPanel(item);
          const toggle = !panel && item.panel?.kind === "toggle";
          const on = open === item.id || (toggle && current[item.id] === true);
          return (
            <button
              key={item.id}
              type="button"
              id={`${id}-button-${item.id}`}
              data-tool-button={item.id}
              aria-label={item.label}
              aria-expanded={panel ? open === item.id : undefined}
              aria-controls={panel ? `${id}-${item.id}` : undefined}
              aria-pressed={toggle ? on : undefined}
              tabIndex={item.id === stop ? 0 : -1}
              onClick={() => press(item)}
              onPointerEnter={(event) => event.pointerType !== "touch" && hint(item.id)}
              onFocus={(event) => onFocus(event, item.id)}
              onKeyDown={onBarKeyDown}
              className={cn(TILE, "grid h-11 w-[50px] min-w-11 place-items-center rounded-[13px]", on ? colors.on : colors.hover)}
            >
              <span aria-hidden="true" className="grid place-items-center">
                {item.icon}
              </span>
            </button>
          );
        })}
      </div>

      <div data-tool="layer" className="pointer-events-none absolute inset-0">
        {list.map((item) => (
          <span
            key={item.id}
            data-tool-name={item.id}
            aria-hidden="true"
            className={cn(
              "absolute top-0 left-0 flex h-[34px] w-max items-center px-3 text-sm whitespace-nowrap",
              name === item.id ? "opacity-100 transition-opacity delay-75 duration-150" : "invisible opacity-0 transition-[opacity,visibility] duration-75",
            )}
          >
            {item.label}
          </span>
        ))}
        {list.filter(hasPanel).map((item) => (
          <div
            key={item.id}
            id={`${id}-${item.id}`}
            data-tool-panel={item.id}
            className={cn(
              "absolute top-0 left-0 w-max",
              // The outline moves first; the words follow it in.
              open === item.id ? "pointer-events-auto opacity-100 transition-opacity delay-150 duration-150" : "invisible opacity-0 transition-[opacity,visibility] duration-75",
            )}
          >
            <PanelBody item={item} tone={colors} context={{ value: current[item.id], setValue: (next) => emit({ ...current, [item.id]: next }), close }} />
          </div>
        ))}
      </div>
    </div>
  );
}
