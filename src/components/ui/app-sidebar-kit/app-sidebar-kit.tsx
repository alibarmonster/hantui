"use client";

import {
  Children, createContext, isValidElement, useCallback, useContext, useEffect, useId, useRef, useState, useSyncExternalStore,
  type CSSProperties, type ElementType, type FocusEvent, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent,
  type PointerEvent as ReactPointerEvent, type ReactNode,
} from "react";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { Dialog } from "radix-ui";
import { ChevronDown, ChevronsUpDown, Clock, Link2, Menu, PanelLeft, Plus, Search, SlidersHorizontal, Sparkles, Workflow } from "lucide-react";
import { cn } from "@/lib/utils";
import { duration, ease, spring } from "@/lib/motion";
import {
  SidebarAvatar, SidebarAvatarStack, SidebarBars, SidebarFlow, sidebarFocusClass as focusRing, sidebarLabelClass, sidebarToneClass, useSidebarTip, type SidebarTone,
} from "@/lib/sidebar/data-blocks";

export {
  SidebarAgenda, SidebarAvatar, SidebarAvatarStack, SidebarBars, SidebarCalendar, SidebarFlow, SidebarHeat, SidebarMeter, SidebarPlayer, SidebarSpark,
  SidebarStages, SidebarStatus, SidebarSwitch,
} from "@/lib/sidebar/data-blocks";
export type {
  SidebarAgendaEvent, SidebarAgendaProps, SidebarAvatarProps, SidebarAvatarStackProps, SidebarBarsProps, SidebarCalendarProps, SidebarFlowProps,
  SidebarFlowStep, SidebarHeatProps, SidebarMeterProps, SidebarPlayerProps, SidebarSparkProps, SidebarSparkRow, SidebarStage, SidebarStagesProps,
  SidebarStatusProps, SidebarStatusValue, SidebarSwitchProps, SidebarTone,
} from "@/lib/sidebar/data-blocks";

export type SidebarSurface = "paper" | "cream" | "night";

const TOKENS = ["bg", "card", "fg", "fg2", "muted", "line", "fill", "hover", "track", "thumb", "primary", "on-primary", "green", "chart", "amber", "mark", "red"];
const PALETTES: Record<SidebarSurface, string> = {
  paper: "#f7f8f7 #ffffff #18181a #3a3a3e #626267 #e6e8e6 #e9ebe9 #eff1ef #dcdedc #ffffff #1f2022 #ffffff #3f7054 #668a74 #8a5a14 #bd924f #a83a32",
  cream: "#faf9f5 #ffffff #1b1a17 #3d3b35 #66635b #eae8e1 #ecebe5 #f2f1ec #dedcd4 #ffffff #201f1d #ffffff #3f7054 #668a74 #8a5a14 #bd924f #a83a32",
  night: "#1c1c1e #242426 #f4f4f2 #dcdcda #a6a6ab #343437 #343437 #29292c #434347 #f4f4f2 #f5f3ee #1c1c1e #9fc4aa #9fc4aa #dcae6e #dcae6e #f0958c",
};

/** A surface's CSS variables (a fixed palette, whatever the site theme). Spread them on any element that holds sidebar parts. */
export function sidebarSurfaceStyle(surface: SidebarSurface): CSSProperties {
  const colors = PALETTES[surface].split(" ");
  return {
    ...Object.fromEntries(TOKENS.map((token, i) => [`--sk-${token}`, colors[i]])),
    colorScheme: surface === "night" ? "dark" : "light",
    color: "var(--sk-fg)",
  } as CSSProperties;
}

const [MIN_WIDTH, MAX_WIDTH, RAIL_WIDTH, SNAP_AT] = [240, 360, 64, 200];
const clampWidth = (w: number) => Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(w)));
const bezier = (curve: readonly number[]) => `cubic-bezier(${curve.join(",")})`;
/** Labels leave at once when the rail closes and return after the width has started to move. */
const fade = (collapsed: boolean) => cn("transition-opacity duration-100 motion-reduce:transition-none", collapsed ? "pointer-events-none opacity-0" : "delay-100");

interface Kit {
  collapsed: boolean;
  mobile: boolean;
  activeId: string | undefined;
  reduced: boolean;
  Link: ElementType;
  select: (id: string, event: MouseEvent<HTMLElement>, keepOpen?: boolean) => void;
  expand: () => void;
  focusSearch: () => void;
  showTip: (element: HTMLElement, text: string) => void;
  hideTip: () => void;
}

const KitContext = createContext<Kit>({
  collapsed: false, mobile: false, activeId: undefined, reduced: false, Link: "a",
  select: () => {}, expand: () => {}, focusSearch: () => {}, showTip: () => {}, hideTip: () => {},
});
const ListContext = createContext(false);

function useMedia(query: string) {
  const subscribe = useCallback((notify: () => void) => {
    const media = window.matchMedia(query);
    media.addEventListener("change", notify);
    return () => media.removeEventListener("change", notify);
  }, [query]);
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}

function useControllable<T>(value: T | undefined, initial: T, onChange?: (next: T) => void) {
  const [internal, setInternal] = useState(initial);
  const current = value === undefined ? internal : value;
  const set = useCallback((next: T) => {
    if (value === undefined) setInternal(next);
    onChange?.(next);
  }, [value, onChange]);
  return [current, set] as const;
}

/** Props for tooltips that only exist while the sidebar is a rail. */
function useRailTip(text: string, enabled: boolean) {
  const { showTip, hideTip } = useContext(KitContext);
  return {
    onPointerEnter: (e: ReactPointerEvent<HTMLElement>) => {
      if (enabled && e.pointerType !== "touch") showTip(e.currentTarget, text);
    },
    onPointerLeave: hideTip,
    onFocus: (e: FocusEvent<HTMLElement>) => {
      if (enabled && e.currentTarget.matches(":focus-visible")) showTip(e.currentTarget, text);
    },
    onBlur: hideTip,
  };
}

/** Height that opens and closes with the grid-rows trick. It stops clipping once fully open. */
function Fold({ open, id, children }: { open: boolean; id?: string; children: ReactNode }) {
  const [state, setState] = useState({ open, settled: open });
  if (state.open !== open) setState({ open, settled: false });
  return (
    <div
      id={id}
      inert={!open}
      onTransitionEnd={(e) => {
        if (e.target === e.currentTarget && open) setState({ open, settled: true });
      }}
      className={cn("grid shrink-0 transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none", open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}
    >
      <div className={cn("min-h-0", open && state.settled ? "" : "overflow-clip", open && "motion-reduce:overflow-visible")}>{children}</div>
    </div>
  );
}

/** Content with no icon form: it folds away in the rail without reflowing on the way. */
function Wide({ children, className, full = false }: { children: ReactNode; className?: string; full?: boolean }) {
  const { collapsed } = useContext(KitContext);
  return (
    <div
      data-sk-wide=""
      inert={collapsed}
      className={cn(
        "grid shrink-0 transition-[grid-template-rows,opacity] duration-200 motion-reduce:transition-none",
        collapsed ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100 delay-100",
        className,
      )}
    >
      <div className={cn("min-h-0", collapsed && "overflow-clip")}><div className={cn(collapsed && (full ? "w-[var(--sk-w)]" : "w-[calc(var(--sk-w)-28px)]"))}>{children}</div></div>
    </div>
  );
}

export interface SidebarActionProps {
  /** Accessible name. */
  label: string;
  /** Icon, drawn at 16 px. */
  icon: ReactNode;
  /** Called on press. */
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
  /** Give the button a border and a card fill. @default false */
  framed?: boolean;
  /** Classes for the button. */
  className?: string;
}

/** A small icon button with a 40 px hit area. */
export function SidebarAction({ label, icon, onClick, framed = false, className }: SidebarActionProps) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn(
        "relative inline-flex shrink-0 cursor-pointer items-center justify-center rounded-[10px] after:absolute after:-inset-1 [&_svg]:size-4",
        framed
          ? "size-[34px] border border-[var(--sk-line)] bg-[var(--sk-card)] shadow-[0_1px_2px_rgb(0_0_0/0.05)] hover:bg-[var(--sk-hover)]"
          : "size-8 text-[var(--sk-muted)] hover:bg-[var(--sk-fill)] hover:text-[var(--sk-fg)]",
        focusRing,
        className,
      )}
    >
      <span aria-hidden="true" className="flex">{icon}</span>
    </button>
  );
}

export interface SidebarCover {
  /** Picture or drawing, cropped to a 2.2 : 1 rounded frame. */
  art: ReactNode;
  /** Name under the picture. */
  title: string;
  /** Second line, e.g. a code and a phase. */
  meta?: string;
  /** People on it, drawn as stacked avatars. */
  people?: string[];
}

export interface SidebarHeaderProps {
  /** Product name. */
  name: string;
  /** Mark in a 32 px slot, or false for none (e.g. when a SidebarRail already shows it). @default the first letter in a dark tile */
  logo?: ReactNode;
  /** Small tag after the name, e.g. "Team". */
  tag?: string;
  /** Current workspace, shown as a switcher. */
  workspace?: string;
  /** Called when the workspace switcher is pressed. */
  onWorkspaceClick?: () => void;
  /** Buttons at the right, usually SidebarAction. */
  actions?: ReactNode;
  /** Cover picture with a title, under the name. */
  cover?: SidebarCover;
  /** Give the header its own surface, e.g. a dark band above a light sidebar. */
  surface?: SidebarSurface;
  /** Classes for the name, e.g. "font-serif". */
  nameClassName?: string;
  /** Content inside the header, e.g. a SidebarSearch. */
  children?: ReactNode;
  /** Classes for the header. */
  className?: string;
}

/** Logo, name, workspace switcher and actions. In the rail the logo expands the sidebar. */
export function SidebarHeader({ name, logo, tag, workspace, onWorkspaceClick, actions, cover, surface, nameClassName, children, className }: SidebarHeaderProps) {
  const { collapsed, expand } = useContext(KitContext);
  const tip = useRailTip("Expand sidebar", collapsed);
  const mark = logo ?? (
    <span className="flex size-8 items-center justify-center rounded-[9px] bg-[var(--sk-primary)] text-sm font-bold text-[var(--sk-on-primary)]">{name.slice(0, 1)}</span>
  );
  return (
    <header style={surface ? sidebarSurfaceStyle(surface) : undefined} className={cn("sticky top-0 z-10 shrink-0 bg-[var(--sk-bg)] px-3.5 pt-5 pb-4", className)}>
      <div className="flex h-9 items-center gap-2 pl-0.5">
        {collapsed ? (
          <button type="button" aria-label="Expand sidebar" onClick={expand} {...tip} className={cn("group/logo relative flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-[9px] after:absolute after:-inset-1", focusRing)}>
            <span aria-hidden="true" className="flex group-hover/logo:opacity-0 group-focus-visible/logo:opacity-0">{mark}</span>
            <PanelLeft aria-hidden="true" className="absolute size-[18px] opacity-0 group-hover/logo:opacity-100 group-focus-visible/logo:opacity-100" />
          </button>
        ) : logo === false ? null : (<span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center [&>svg]:size-7">{mark}</span>)}
        <span className={cn("min-w-0 flex-1 truncate pl-0.5 text-[19px] font-semibold tracking-tight", fade(collapsed), nameClassName)}>{name}</span>
        <span inert={collapsed} className={cn("flex shrink-0 items-center gap-2", fade(collapsed))}>
          {tag ? <span className="rounded-md border border-[var(--sk-line)] bg-[var(--sk-card)] px-2 py-0.5 font-mono text-[11px] text-[var(--sk-muted)]">{tag}</span> : null}
          {workspace ? (
            <button type="button" aria-label={`Workspace ${workspace}, switch`} onClick={onWorkspaceClick} className={cn("relative flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-1.5 font-mono text-xs font-medium after:absolute after:-inset-1 hover:bg-[var(--sk-fill)]", focusRing)}>
              {workspace}
              <ChevronsUpDown aria-hidden="true" className="size-3.5 text-[var(--sk-muted)]" />
            </button>
          ) : null}
          {actions}
        </span>
      </div>
      {cover ? (
        <Wide>
          <figure className="pt-3">
            <div className="aspect-[2.2] overflow-hidden rounded-xl bg-[var(--sk-fill)] [&>*]:size-full [&>*]:object-cover">{cover.art}</div>
            <figcaption className="mt-2.5 flex items-center gap-2 px-0.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">{cover.title}</span>
                {cover.meta ? <span className="block truncate text-[13px] text-[var(--sk-muted)]">{cover.meta}</span> : null}
              </span>
              {cover.people ? <SidebarAvatarStack people={cover.people} /> : null}
            </figcaption>
          </figure>
        </Wide>
      ) : null}
      {children ? <div className="mt-3">{children}</div> : null}
    </header>
  );
}

export interface SidebarFooterProps {
  /** The signed-in person. Without a name only the children show. */
  name?: string;
  /** Their role or team. */
  role?: string;
  /** Avatar. @default a drawn face seeded by the name */
  avatar?: ReactNode;
  /** Control at the right of the person, usually SidebarAction. */
  action?: ReactNode;
  /** Teammates, drawn as stacked avatars at the right. */
  people?: string[];
  /** Hairline above the person. @default true */
  divider?: boolean;
  /** Give the footer its own surface. */
  surface?: SidebarSurface;
  /** Content above the person, e.g. a credits meter. */
  children?: ReactNode;
  /** Classes for the footer. */
  className?: string;
}

/** Person, role and menu, pinned to the bottom. */
export function SidebarFooter({ name, role, avatar, action, people, divider = true, surface, children, className }: SidebarFooterProps) {
  const { collapsed } = useContext(KitContext);
  const tip = useRailTip(name ?? "", collapsed && !!name);
  return (
    <footer
      data-sk-footer=""
      style={surface ? sidebarSurfaceStyle(surface) : undefined}
      className={cn("sticky bottom-0 z-10 mt-auto shrink-0 bg-[var(--sk-bg)] px-3.5 pt-2 pb-3 [[data-sk-bottom]~&]:mt-0", className)}
    >
      {children ? <Wide>{children}</Wide> : null}
      {name ? (
        <div className={cn("flex h-[52px] items-center gap-3", divider && "mt-1 h-14 border-t border-[var(--sk-line)] pt-1")}>
          <span {...tip} className="flex shrink-0">{avatar ?? <SidebarAvatar name={name} />}</span>
          <span className={cn("min-w-0 flex-1", fade(collapsed))}>
            <span className="block truncate text-[15px] leading-5 font-medium">{name}</span>
            {role ? <span className="block truncate text-[13px] leading-5 text-[var(--sk-muted)]">{role}</span> : null}
          </span>
          <span inert={collapsed} className={cn("flex shrink-0 items-center gap-2", fade(collapsed))}>
            {people ? <SidebarAvatarStack people={people} /> : null}
            {action}
          </span>
        </div>
      ) : null}
    </footer>
  );
}

export interface SidebarRailItem {
  /** Unique id. */
  id: string;
  /** Accessible name and tooltip. */
  label: string;
  /** Icon, drawn at 18 px. */
  icon: ReactNode;
}

export interface SidebarRailProps {
  /** Buttons of the strip. */
  items: SidebarRailItem[];
  /** Mark at the top. */
  logo?: ReactNode;
  /** Controlled current item. */
  activeId?: string;
  /** First current item when uncontrolled. @default the first item */
  defaultActiveId?: string;
  /** Called when an item is chosen. */
  onSelect?: (id: string) => void;
  /** Content at the bottom, e.g. settings and an avatar. */
  footer?: ReactNode;
  /** Surface of the strip. @default "night" */
  surface?: SidebarSurface;
  /** Accessible name of the group. @default "Sections" */
  label?: string;
}

function RailButton({ item, active, onPress }: { item: SidebarRailItem; active: boolean; onPress: () => void }) {
  const { reduced } = useContext(KitContext);
  const tip = useRailTip(item.label, true);
  return (
    <button
      type="button"
      aria-label={item.label}
      aria-current={active ? "true" : undefined}
      onClick={onPress}
      {...tip}
      className={cn("relative flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-[10px] pointer-coarse:size-11 [&_svg]:size-[18px]", active ? "text-[var(--sk-fg)]" : "text-[var(--sk-muted)] hover:text-[var(--sk-fg)]", focusRing)}
    >
      {active ? <motion.span layoutId="sk-rail" layoutDependency={item.id} transition={reduced ? { duration: 0 } : spring.snappy} aria-hidden="true" className="absolute inset-0 -z-10 rounded-[10px] bg-[var(--sk-fill)]" /> : null}
      <span aria-hidden="true" className="flex">{item.icon}</span>
    </button>
  );
}

/** The narrow dark icon strip. Pass it to SidebarKit's `rail` prop; it is what remains when collapsed. */
export function SidebarRail({ items, logo, activeId, defaultActiveId, onSelect, footer, surface = "night", label = "Sections" }: SidebarRailProps) {
  const { collapsed, expand } = useContext(KitContext);
  const [active, setActive] = useControllable(activeId, defaultActiveId ?? items[0]?.id ?? "", onSelect);
  return (
    <div
      role="group"
      aria-label={label}
      style={sidebarSurfaceStyle(surface)}
      className={cn("isolate flex shrink-0 flex-col items-center gap-1 overflow-y-auto bg-[var(--sk-bg)] py-4 [scrollbar-width:none]", collapsed ? "w-16" : "w-12")}
    >
      {logo ? <span className="mb-4 flex size-8 shrink-0 items-center justify-center [&>svg]:size-7">{logo}</span> : null}
      {items.map((item) => (
        <RailButton key={item.id} item={item} active={item.id === active} onPress={() => { setActive(item.id); if (collapsed) expand(); }} />
      ))}
      {footer ? <div className="mt-auto flex flex-col items-center gap-2 pt-3">{footer}</div> : null}
    </div>
  );
}

export interface SidebarSearchProps {
  /** Placeholder text. @default "Search" */
  placeholder?: string;
  /** Accessible name. @default the placeholder */
  label?: string;
  /** Controlled text. */
  value?: string;
  /** Initial text when uncontrolled. @default "" */
  defaultValue?: string;
  /** Called as the text changes. */
  onValueChange?: (value: string) => void;
  /** Called on Enter. */
  onSubmit?: (value: string) => void;
  /** Shortcut hint. @default "⌘ K" */
  shortcut?: string;
  /** Classes for the wrapper. */
  className?: string;
}

/** Search field with a shortcut hint. In the rail it is a button that expands and focuses it. */
export function SidebarSearch({ placeholder = "Search", label, value, defaultValue = "", onValueChange, onSubmit, shortcut = "⌘ K", className }: SidebarSearchProps) {
  const { collapsed, focusSearch } = useContext(KitContext);
  const [text, setText] = useControllable(value, defaultValue, onValueChange);
  const tip = useRailTip(label ?? placeholder, collapsed);
  return (
    <div className={cn("shrink-0 [[data-sk-column]>&]:px-3.5 [[data-sk-column]>&]:pb-3", className)}>
      <div className="relative flex h-10 items-center gap-2.5 overflow-hidden rounded-[10px] border border-[var(--sk-line)] bg-[var(--sk-card)] pr-2 pl-2 shadow-[0_1px_2px_rgb(0_0_0/0.04)] has-[input:focus-visible]:outline-2 has-[input:focus-visible]:-outline-offset-1 has-[input:focus-visible]:outline-[var(--sk-fg)] pointer-coarse:h-11">
        <Search aria-hidden="true" className="size-[18px] shrink-0 text-[var(--sk-muted)]" />
        <input
          data-sk-search=""
          type="search"
          aria-label={label ?? placeholder}
          placeholder={placeholder}
          value={text}
          tabIndex={collapsed ? -1 : undefined}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") onSubmit?.(text);
            if (e.key === "Escape" && text) {
              e.preventDefault();
              e.stopPropagation();
              setText("");
            }
          }}
          className={cn("h-full min-w-0 flex-1 bg-transparent text-[15px] text-[var(--sk-fg)] outline-none placeholder:text-[var(--sk-muted)] max-md:text-base [&::-webkit-search-cancel-button]:hidden", fade(collapsed))}
        />
        {shortcut ? <kbd className={cn("shrink-0 rounded-md border border-[var(--sk-line)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--sk-muted)]", fade(collapsed))}>{shortcut}</kbd> : null}
        {collapsed ? <button type="button" aria-label={label ?? placeholder} onClick={focusSearch} {...tip} className={cn("absolute inset-0 cursor-pointer rounded-[9px]", focusRing)} /> : null}
      </div>
    </div>
  );
}

export interface SidebarPrimaryProps {
  /** Button text. */
  label: string;
  /** Icon, drawn at 18 px. @default a plus */
  icon?: ReactNode;
  /** Shortcut hint, e.g. "⌘ N". */
  shortcut?: string;
  /** Destination. Without it this is a button. */
  href?: string;
  /** Called on press. */
  onClick?: (event: MouseEvent<HTMLElement>) => void;
  /** Classes for the wrapper. */
  className?: string;
}

/** The one high-contrast button. */
export function SidebarPrimary({ label, icon = <Plus />, shortcut, href, onClick, className }: SidebarPrimaryProps) {
  const { collapsed, Link } = useContext(KitContext);
  const tip = useRailTip(label, collapsed);
  const Tag: ElementType = href ? Link : "button";
  return (
    <div className={cn("shrink-0 [[data-sk-column]>&]:px-3.5 [[data-sk-column]>&]:pb-3", className)}>
      <Tag
        href={href}
        type={href ? undefined : "button"}
        onClick={onClick}
        {...tip}
        className="flex h-11 w-full cursor-pointer items-center gap-3 overflow-hidden rounded-[10px] bg-[var(--sk-primary)] px-[9px] text-[var(--sk-on-primary)] shadow-[0_1px_2px_rgb(0_0_0/0.2)] transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sk-fg)]"
      >
        <span aria-hidden="true" className="flex shrink-0 [&_svg]:size-[18px]">{icon}</span>
        <span className={cn("min-w-0 flex-1 truncate text-left text-[15px] font-medium", fade(collapsed))}>{label}</span>
        {shortcut ? <kbd className={cn("shrink-0 pr-1 font-mono text-xs opacity-80", fade(collapsed))}>{shortcut}</kbd> : null}
      </Tag>
    </div>
  );
}

export interface SidebarTab {
  /** Unique id. */
  id: string;
  /** Tab text. */
  label: string;
  /** Panel shown while the tab is selected, usually SidebarSection elements. */
  content?: ReactNode;
}

export interface SidebarTabsProps {
  /** The tabs, in order. */
  tabs: SidebarTab[];
  /** Controlled selected id. */
  value?: string;
  /** First selected id when uncontrolled. @default the first tab */
  defaultValue?: string;
  /** Called when a tab is selected. */
  onValueChange?: (value: string) => void;
  /** Accessible name of the tab list. @default "Views" */
  label?: string;
  /** Classes for the wrapper. */
  className?: string;
}

/** Segmented tabs whose panel slides in from the side you move towards. */
export function SidebarTabs({ tabs, value, defaultValue, onValueChange, label = "Views", className }: SidebarTabsProps) {
  const { reduced } = useContext(KitContext);
  const [current, setCurrent] = useControllable(value, defaultValue ?? tabs[0]?.id ?? "", onValueChange);
  const index = Math.max(0, tabs.findIndex((t) => t.id === current));
  const [move, setMove] = useState({ index, direction: 1 });
  if (move.index !== index) setMove({ index, direction: index > move.index ? 1 : -1 });
  const id = useId();
  const selected = tabs[index];
  const panels = tabs.some((t) => t.content !== undefined);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, number> = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: tabs.length - 1 };
    if (moves[event.key] === undefined) return;
    event.preventDefault();
    const next = (moves[event.key] + tabs.length) % tabs.length;
    setCurrent(tabs[next].id);
    event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
  };

  return (
    <div className={cn("flex shrink-0 flex-col", className)}>
      <Wide className="px-3.5">
        <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className="mb-2 flex rounded-xl bg-[var(--sk-fill)] p-[3px]">
          {tabs.map((tab) => {
            const on = tab.id === selected?.id;
            return (
              <button
                key={tab.id}
                id={`${id}-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={on}
                aria-controls={on && panels ? `${id}-panel-${tab.id}` : undefined}
                tabIndex={on ? 0 : -1}
                onClick={() => setCurrent(tab.id)}
                className={cn("relative isolate h-[34px] min-w-0 flex-1 cursor-pointer truncate rounded-[9px] px-2 text-sm font-medium after:absolute after:inset-x-0 after:-inset-y-[3px] pointer-coarse:h-10", on ? "text-[var(--sk-fg)]" : "text-[var(--sk-muted)] hover:text-[var(--sk-fg)]", focusRing)}
              >
                {on ? <motion.span layoutId="sk-tab" layoutDependency={current} transition={reduced ? { duration: 0 } : spring.snappy} aria-hidden="true" className="absolute inset-0 -z-10 rounded-[9px] border border-[var(--sk-line)] bg-[var(--sk-card)] shadow-[0_1px_3px_rgb(0_0_0/0.08)]" /> : null}
                {tab.label}
              </button>
            );
          })}
        </div>
      </Wide>
      {panels ? (
        <div className="relative overflow-x-clip">
          <AnimatePresence initial={false} mode="popLayout" custom={move.direction}>
            <motion.div
              key={selected?.id}
              id={`${id}-panel-${selected?.id}`}
              role="tabpanel"
              aria-labelledby={`${id}-tab-${selected?.id}`}
              custom={move.direction}
              variants={{ enter: (d: number) => ({ x: reduced ? 0 : d * 28, opacity: 0 }), rest: { x: 0, opacity: 1 }, leave: (d: number) => ({ x: reduced ? 0 : d * -28, opacity: 0 }) }}
              initial="enter"
              animate="rest"
              exit="leave"
              transition={{ duration: reduced ? 0 : duration.base, ease: ease.out }}
              className="flex w-full flex-col gap-1"
            >
              {selected?.content}
            </motion.div>
          </AnimatePresence>
        </div>
      ) : null}
    </div>
  );
}

export interface SidebarItemAction {
  /** Accessible name. */
  label: string;
  /** Icon, drawn at 16 px. */
  icon: ReactNode;
  /** Called on press. */
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
}

export interface SidebarItemProps {
  /** Id used for the current page. Without it the row never looks active. */
  id?: string;
  /** Row text. */
  label: string;
  /** 18 px icon. Rows with an icon stay in the rail. */
  icon?: ReactNode;
  /** Larger art before the text: an avatar, a thumbnail or a ring. */
  leading?: ReactNode;
  /** Short mono code before the label, e.g. "A1". */
  code?: string;
  /** Second line under the label. Makes the row taller. */
  meta?: string;
  /** Count at the right. */
  count?: number | string;
  /** Tag at the right, e.g. "Beta" or an unread number. */
  badge?: ReactNode;
  /** How the badge is filled. @default "soft" */
  badgeTone?: "soft" | "solid" | "warn";
  /** Mono value at the right, e.g. "$12,400". */
  value?: string;
  /** Second line under the value. */
  valueMeta?: string;
  /** Colour of the value. @default "default" */
  valueTone?: SidebarTone;
  /** Shortcut hint at the right. */
  shortcut?: string;
  /** Content after the row, outside its button: a switch, a status dot, an icon. */
  trailing?: ReactNode;
  /** A second button at the right, e.g. add or play. */
  action?: SidebarItemAction;
  /** Destination. Without it the row is a button. */
  href?: string;
  /** Called when the row is pressed. */
  onClick?: (event: MouseEvent<HTMLElement>) => void;
  /** Set to false for a row that only holds a control, such as a switch. @default true */
  interactive?: boolean;
  /** Classes for the row. */
  className?: string;
}

interface RowProps extends SidebarItemProps {
  tree?: "parent" | "child";
  expanded?: boolean;
  controls?: string;
}

const BADGES = {
  soft: "bg-[var(--sk-fill)] text-[var(--sk-fg2)]",
  solid: "bg-[var(--sk-primary)] text-[var(--sk-on-primary)]",
  warn: "bg-[color-mix(in_srgb,var(--sk-mark)_16%,var(--sk-bg))] text-[var(--sk-amber)]",
} as const;

function Row({ id, label, icon, leading, code, meta, count, badge, badgeTone = "soft", value, valueMeta, valueTone = "default", shortcut, trailing, action, href, onClick, interactive = true, className, tree, expanded, controls }: RowProps) {
  const { collapsed, mobile, activeId, reduced, Link, select } = useContext(KitContext);
  const inList = useContext(ListContext);
  const tip = useRailTip(count !== undefined ? `${label} · ${count}` : label, collapsed);
  const active = id !== undefined && id === activeId;
  const tall = !!meta || !!valueMeta || !!leading;
  const Shell: ElementType = inList && tree !== "parent" ? "li" : "div";
  const Tag: ElementType = !interactive ? "div" : href ? Link : "button";
  const press = (event: MouseEvent<HTMLElement>) => {
    if (id !== undefined) select(id, event, tree === "parent");
    onClick?.(event);
  };
  const quiet = "text-[13px] text-[var(--sk-muted)] tabular-nums";

  return (
    <Shell
      data-sk-row={interactive ? "" : undefined}
      data-active={active || undefined}
      className={cn(
        "relative flex shrink-0 items-center rounded-[10px]",
        tall ? "h-14" : tree === "child" ? (mobile ? "h-11" : "h-[38px] pointer-coarse:h-11") : mobile ? "h-11" : "h-10 pointer-coarse:h-11",
        !icon && collapsed && "hidden",
        className,
      )}
    >
      {active ? <motion.span layoutId="sk-active" layoutDependency={activeId} transition={reduced ? { duration: 0 } : spring.snappy} aria-hidden="true" className="absolute inset-0 -z-10 rounded-[10px] bg-[var(--sk-fill)]" /> : null}
      <Tag
        {...(interactive ? { href, type: href ? undefined : "button", onClick: press, "aria-current": active ? "page" : undefined, "aria-expanded": expanded, "aria-controls": controls, ...tip } : {})}
        className={cn(
          "flex h-full min-w-0 flex-1 items-center overflow-hidden rounded-[10px] text-left",
          tree === "child" ? "gap-2.5 pr-2.5 pl-[46px]" : "gap-3 pr-2.5 pl-[9px]",
          interactive && cn("cursor-pointer", focusRing),
          active || tall ? "text-[var(--sk-fg)]" : "text-[var(--sk-fg2)] hover:text-[var(--sk-fg)]",
        )}
      >
        {icon ? (
          <span aria-hidden="true" className={cn("relative flex shrink-0 items-center justify-center", tree === "child" ? "size-4 [&_svg]:size-4" : "size-[18px] [&>svg]:size-[18px]")}>
            {icon}
            {count !== undefined || badge ? <span className={cn("absolute -top-1 -right-1 size-[7px] rounded-full border border-[var(--sk-bg)] bg-[var(--sk-fg)] transition-opacity motion-reduce:transition-none", collapsed ? "opacity-100 delay-150" : "opacity-0")} /> : null}
          </span>
        ) : null}
        {leading ? <span className="flex shrink-0 items-center">{leading}</span> : null}
        {code ? <span className={cn("shrink-0 font-mono text-[11px] font-semibold", fade(collapsed))}>{code}</span> : null}
        <span className={cn("min-w-0 flex-1", fade(collapsed))}>
          <span className="block truncate text-[15px] leading-5 font-medium">{label}</span>
          {meta ? <span className="block truncate text-[13px] leading-5 text-[var(--sk-muted)]">{meta}</span> : null}
        </span>
        {count !== undefined ? <span className={cn("shrink-0", quiet, fade(collapsed))}>{count}</span> : null}
        {badge !== undefined ? <span className={cn("inline-flex h-[22px] min-w-[22px] shrink-0 items-center justify-center rounded-[7px] px-1.5 text-xs font-medium tabular-nums", BADGES[badgeTone], fade(collapsed))}>{badge}</span> : null}
        {value ? (
          <span className={cn("shrink-0 text-right", fade(collapsed))}>
            <span className={cn("block text-[13px] leading-5 font-medium tabular-nums", sidebarToneClass(valueTone), !valueMeta && "font-mono text-xs")}>{value}</span>
            {valueMeta ? <span className={cn("block leading-5", quiet)}>{valueMeta}</span> : null}
          </span>
        ) : null}
        {shortcut ? <kbd className={cn("shrink-0 font-mono text-[11px] text-[var(--sk-muted)]", fade(collapsed))}>{shortcut}</kbd> : null}
        {tree === "parent" ? <ChevronDown aria-hidden="true" className={cn("size-4 shrink-0 text-[var(--sk-muted)] transition-transform duration-200 motion-reduce:transition-none", !expanded && "-rotate-90", fade(collapsed))} /> : null}
      </Tag>
      {trailing !== undefined ? (
        <span inert={collapsed} className={cn("flex shrink-0 items-center pr-2.5", fade(collapsed))}>{trailing}</span>
      ) : null}
      {action ? (
        <span inert={collapsed} className={cn("flex shrink-0 pr-1", fade(collapsed))}><SidebarAction label={action.label} icon={action.icon} onClick={action.onClick} /></span>
      ) : null}
    </Shell>
  );
}

/** One navigation row: icon, label, count, badge and optional extras. */
export function SidebarItem(props: SidebarItemProps) {
  return <Row {...props} />;
}

export interface SidebarTreeItem {
  /** Id used for the current page. */
  id: string;
  /** Row text. */
  label: string;
  /** 16 px icon. */
  icon?: ReactNode;
  /** Short mono code before the label. */
  code?: string;
  /** Count at the right. */
  count?: number | string;
  /** Shortcut hint at the right. */
  shortcut?: string;
  /** Destination. Without it the row is a button. */
  href?: string;
  /** Called when the row is pressed. */
  onClick?: (event: MouseEvent<HTMLElement>) => void;
}

export interface SidebarTreeProps {
  /** Id of the parent row. */
  id: string;
  /** Text of the parent row. */
  label: string;
  /** 18 px icon of the parent row. */
  icon?: ReactNode;
  /** Count on the parent row. */
  count?: number | string;
  /** Nested rows. */
  items: SidebarTreeItem[];
  /** Controlled open state. */
  open?: boolean;
  /** Initial open state when uncontrolled. @default true */
  defaultOpen?: boolean;
  /** Called when the tree opens or closes. */
  onOpenChange?: (open: boolean) => void;
}

/** A row with nested rows joined by elbow lines. */
export function SidebarTree({ id, label, icon, count, items, open, defaultOpen = true, onOpenChange }: SidebarTreeProps) {
  const { collapsed, activeId } = useContext(KitContext);
  const inList = useContext(ListContext);
  const [isOpen, setOpen] = useControllable(open, defaultOpen, onOpenChange);
  const listId = useId();
  const Shell: ElementType = inList ? "li" : "div";
  const shown = isOpen && !collapsed;
  return (
    <Shell className="flex shrink-0 flex-col">
      {/* The first press on another row only selects; pressing the current one folds it. */}
      <Row id={id} label={label} icon={icon} count={count} tree="parent" expanded={isOpen} controls={listId} onClick={() => setOpen(activeId === id || !isOpen ? !isOpen : true)} />
      <Fold open={shown} id={listId}>
        <ListContext value={true}>
          <ul>
            {items.map((item, i) => {
              const clip = shown ? "[clip-path:inset(0_0_0_0)]" : "[clip-path:inset(0_100%_100%_0)]";
              const line = cn("pointer-events-none absolute left-[18px] border-[var(--sk-track)] transition-[clip-path] duration-300 motion-reduce:transition-none", clip);
              const delay = { transitionDelay: shown ? `${80 + i * 60}ms` : "0ms" };
              return (
                <li key={item.id} className="relative">
                  <span aria-hidden="true" style={delay} className={cn(line, "top-0 h-1/2 w-3.5 rounded-bl-lg border-b border-l")} />
                  {i < items.length - 1 ? <span aria-hidden="true" style={delay} className={cn(line, "top-[calc(50%-8px)] bottom-0 border-l")} /> : null}
                  <ListContext value={false}><Row {...item} tree="child" /></ListContext>
                </li>
              );
            })}
          </ul>
        </ListContext>
      </Fold>
    </Shell>
  );
}

export interface SidebarSectionProps {
  /** Mono capitals heading. */
  label?: string;
  /** Control at the right of the heading, usually SidebarAction. */
  action?: ReactNode;
  /** Status or tag at the right of the heading. */
  status?: ReactNode;
  /** Let the heading open and close the section. @default false */
  collapsible?: boolean;
  /** Controlled open state. */
  open?: boolean;
  /** Initial open state when uncontrolled. @default true */
  defaultOpen?: boolean;
  /** Called when the section opens or closes. */
  onOpenChange?: (open: boolean) => void;
  /** Hairline above the section. @default false */
  divider?: boolean;
  /** Push the section to the bottom of the sidebar. @default false */
  bottom?: boolean;
  /** SidebarItem and SidebarTree rows, or data blocks. */
  children?: ReactNode;
  /** Classes for the section. */
  className?: string;
}

/** A group of rows or blocks with an optional heading. */
export function SidebarSection({ label, action, status, collapsible = false, open, defaultOpen = true, onOpenChange, divider = false, bottom = false, children, className }: SidebarSectionProps) {
  const { collapsed } = useContext(KitContext);
  const [isOpen, setOpen] = useControllable(open, defaultOpen, onOpenChange);
  const id = useId();
  const elements = Children.toArray(children).filter(isValidElement);
  const list = elements.every((child) => child.type === SidebarItem || child.type === SidebarTree);
  // Only rows have an icon form; blocks with an `icon` prop of their own still fold away.
  const hasRailRows = elements.some((child) => (child.type === SidebarItem || child.type === SidebarTree) && !!(child.props as { icon?: ReactNode }).icon);
  const body = list ? (
    <ListContext value={true}><ul className="flex flex-col">{children}</ul></ListContext>
  ) : (<div className="flex flex-col gap-2">{children}</div>);
  const section = (
    <div className={cn("flex shrink-0 flex-col px-3.5", divider && "before:mb-2 before:block before:h-px before:bg-[var(--sk-line)]", label ? "pt-4" : "pt-0.5")}>
      {label ? (
        <div className="relative mb-1 flex h-8 shrink-0 items-center gap-2 pr-0.5 pl-2.5">
          <span aria-hidden="true" className={cn("absolute inset-x-1 top-1/2 h-px bg-[var(--sk-line)] transition-opacity motion-reduce:transition-none", collapsed && !divider ? "opacity-100" : "opacity-0")} />
          {collapsible ? (
            <button type="button" aria-expanded={isOpen} aria-controls={id} tabIndex={collapsed ? -1 : undefined} onClick={() => setOpen(!isOpen)} className={cn("flex h-full min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded-lg pr-1.5", focusRing, fade(collapsed))}>
              <span className={cn("truncate", sidebarLabelClass)}>{label}</span>
              <ChevronDown aria-hidden="true" className={cn("size-4 text-[var(--sk-muted)] transition-transform duration-200 motion-reduce:transition-none", !isOpen && "-rotate-90")} />
            </button>
          ) : (<span className={cn("min-w-0 flex-1 truncate", sidebarLabelClass, fade(collapsed))}>{label}</span>)}
          <span inert={collapsed} className={cn("flex shrink-0 items-center gap-2", fade(collapsed))}>
            {status}
            {action}
          </span>
        </div>
      ) : null}
      {collapsible ? (
        <Fold open={isOpen || collapsed} id={id}>{body}</Fold>
      ) : (
        body
      )}
    </div>
  );
  return (<div data-sk-bottom={bottom ? "" : undefined} className={cn("flex shrink-0 flex-col", bottom && "mt-auto pt-3", className)}>{hasRailRows ? section : <Wide full>{section}</Wide>}</div>);
}

export interface SidebarKitProps {
  /** SidebarHeader, navigation parts, data blocks and SidebarFooter. @default a workflow sidebar */
  children?: ReactNode;
  /** Fixed palette of the sidebar. @default "paper" */
  surface?: SidebarSurface;
  /** Controlled width in pixels, 240 to 360. */
  width?: number;
  /** Initial width when uncontrolled; double-clicking the handle returns to it. @default 292 */
  defaultWidth?: number;
  /** Called when a resize ends. */
  onWidthChange?: (width: number) => void;
  /** Controlled rail state. */
  collapsed?: boolean;
  /** Initial rail state when uncontrolled. @default false */
  defaultCollapsed?: boolean;
  /** Called when the sidebar becomes a rail or expands. */
  onCollapsedChange?: (collapsed: boolean) => void;
  /** Controlled current row. */
  activeId?: string;
  /** First current row when uncontrolled. */
  defaultActiveId?: string;
  /** Called when a row is chosen. */
  onSelect?: (id: string, event: MouseEvent<HTMLElement>) => void;
  /** Show the drag handle. @default true */
  resizable?: boolean;
  /** Edge of the screen the sidebar sits on. @default "left" */
  side?: "left" | "right";
  /** Listen for `[` and Cmd/Ctrl+K on the whole window, not only inside the sidebar. @default false */
  globalShortcut?: boolean;
  /** Link component for rows with href, e.g. Next.js Link. @default "a" */
  linkComponent?: ElementType;
  /** A SidebarRail beside the panel. */
  rail?: ReactNode;
  /** Accessible name of the navigation. @default "Sidebar" */
  label?: string;
  /** Controlled mobile drawer state. */
  open?: boolean;
  /** Initial drawer state when uncontrolled. @default false */
  defaultOpen?: boolean;
  /** Called when the mobile drawer opens or closes. */
  onOpenChange?: (open: boolean) => void;
  /** Show the built-in button that opens the drawer below 768 px. @default true */
  trigger?: boolean;
  /** Keep the drawer inside the positioned parent instead of covering the page. @default false */
  contained?: boolean;
  /** Classes for the sidebar's frame. */
  className?: string;
}

/**
 * The frame of the kit: surface, width, rail, resize handle, shortcuts and the mobile drawer.
 * Parts inside it share one active fill and one hover fill.
 */
export function SidebarKit({
  children, surface = "paper", width, defaultWidth = 292, onWidthChange, collapsed, defaultCollapsed = false, onCollapsedChange,
  activeId, defaultActiveId, onSelect, resizable = true, side = "left", globalShortcut = false, linkComponent = "a", rail,
  label = "Sidebar", open, defaultOpen = false, onOpenChange, trigger = true, contained = false, className,
}: SidebarKitProps) {
  const [rawWidth, setWidth] = useControllable(width, defaultWidth, onWidthChange);
  const openWidth = clampWidth(rawWidth);
  const [isRail, setCollapsed] = useControllable(collapsed, defaultCollapsed, onCollapsedChange);
  const [internalActive, setActive] = useState(defaultActiveId ?? (children === undefined ? "workflows" : undefined));
  const current = activeId ?? internalActive;
  const [drawer, setDrawer] = useControllable(open, defaultOpen, onOpenChange);
  const mobile = useMedia("(max-width: 767.98px)");
  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  const railState = isRail && !mobile;
  const { node: tipNode, show, hide } = useSidebarTip();
  const groupId = useId();
  const frame = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const ghost = useRef<HTMLSpanElement>(null);
  const handle = useRef<HTMLDivElement>(null);
  const wantSearch = useRef(false);
  const drag = useRef<{ x: number; from: number; next: number; rail: boolean } | null>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const hostRef = useCallback((el: HTMLSpanElement | null) => setHost(el?.parentElement ?? null), []);

  const findSearch = () => panel.current?.querySelector<HTMLInputElement>("[data-sk-search]") ?? null;
  const setRail = (next: boolean) => {
    hide();
    // Folded content becomes inert, so hand focus to the handle before it would be lost.
    if (next && document.activeElement?.closest("[data-sk-wide]") && frame.current?.contains(document.activeElement)) handle.current?.focus();
    setCollapsed(next);
  };

  const focusSearch = () => {
    if (mobile && !drawer) {
      wantSearch.current = true;
      setDrawer(true);
    } else if (railState) {
      wantSearch.current = true;
      setRail(false);
    } else findSearch()?.focus();
  };

  useEffect(() => {
    if (!wantSearch.current || railState || mobile) return;
    wantSearch.current = false;
    panel.current?.querySelector<HTMLInputElement>("[data-sk-search]")?.focus();
  }, [railState, mobile]);

  const onShortcut = (event: globalThis.KeyboardEvent | ReactKeyboardEvent) => {
    if (event.defaultPrevented || event.altKey) return;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      focusSearch();
      return;
    }
    const target = event.target as HTMLElement;
    if (event.key !== "[" || event.metaKey || event.ctrlKey || mobile || target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
    event.preventDefault();
    setRail(!isRail);
  };

  const shortcutRef = useRef<((event: globalThis.KeyboardEvent) => void) | null>(null);
  useEffect(() => {
    shortcutRef.current = onShortcut;
  });
  useEffect(() => {
    if (!globalShortcut) return;
    const listen = (event: globalThis.KeyboardEvent) => shortcutRef.current?.(event);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, [globalShortcut]);

  const tipSide = side === "left" ? "side-right" : "side-left";
  const context: Kit = {
    collapsed: railState,
    mobile,
    activeId: current,
    reduced,
    Link: linkComponent,
    select: (id, event, keepOpen) => {
      setActive(id);
      onSelect?.(id, event);
      if (mobile && !keepOpen) setDrawer(false);
    },
    expand: () => setRail(false),
    focusSearch,
    showTip: (element, text) => show(element, text, tipSide),
    hideTip: hide,
  };

  const hideGhost = () => {
    if (ghost.current) ghost.current.style.opacity = "0";
  };

  // The hover fill is one element moved by hand, so following the pointer renders nothing.
  const onPointerOver = (event: ReactPointerEvent<HTMLDivElement>) => {
    const el = ghost.current;
    const row = (event.target as Element).closest<HTMLElement>("[data-sk-row]");
    if (!el || !row || event.pointerType === "touch" || row.dataset.active) return hideGhost();
    const column = event.currentTarget;
    const rect = row.getBoundingClientRect();
    const base = column.getBoundingClientRect();
    el.style.transitionProperty = el.style.opacity === "1" && !reduced ? "transform, opacity" : "opacity";
    el.style.width = `${rect.width}px`;
    el.style.height = `${rect.height}px`;
    el.style.transform = `translate(${rect.left - base.left}px, ${rect.top - base.top + column.scrollTop}px)`;
    el.style.opacity = "1";
  };

  const content = children ?? <DefaultContent />;
  const column = (
    <motion.div
      layoutScroll
      data-sk-column=""
      onPointerOver={onPointerOver}
      onPointerLeave={hideGhost}
      inert={!!rail && railState}
      className={cn(
        "relative flex min-h-0 min-w-0 flex-col overflow-x-hidden overflow-y-auto overscroll-contain [scrollbar-width:thin] motion-reduce:transition-none",
        rail ? (mobile ? "flex-1" : "w-[calc(var(--sk-w)-48px)] shrink-0") : "flex-1",
        rail && railState ? "invisible opacity-0 transition-[opacity,visibility] duration-100" : "transition-opacity duration-200",
      )}
    >
      <span ref={ghost} aria-hidden="true" className="pointer-events-none absolute top-0 left-0 -z-10 rounded-[10px] bg-[var(--sk-hover)] opacity-0 duration-150 ease-out motion-reduce:transition-none!" />
      {/* Beside a rail strip the panel keeps its full layout, since the strip is what collapses. */}
      {rail ? <KitContext value={{ ...context, collapsed: false }}>{content}</KitContext> : content}
    </motion.div>
  );
  const nav = (
    <nav aria-label={label} className={cn("isolate flex min-h-0 min-w-0 flex-1 overflow-hidden bg-[var(--sk-bg)]", side === "left" ? "rounded-r-[20px]" : "flex-row rounded-l-[20px]")}>
      {rail}
      {column}
    </nav>
  );

  const [grow, shrink] = side === "left" ? ["ArrowRight", "ArrowLeft"] : ["ArrowLeft", "ArrowRight"];
  const onHandleKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 40 : 10;
    if (event.key === grow) {
      if (isRail) setRail(false);
      setWidth(isRail ? MIN_WIDTH : clampWidth(openWidth + step));
    } else if (event.key === shrink) {
      if (isRail) return event.preventDefault();
      if (openWidth <= MIN_WIDTH) setRail(true);
      else setWidth(clampWidth(openWidth - step));
    } else if (event.key === "Home") setRail(true);
    else if (event.key === "End") {
      setRail(false);
      setWidth(MAX_WIDTH);
    } else if (event.key === "Enter") setRail(!isRail);
    else return;
    event.preventDefault();
  };

  const onDragStart = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, from: railState ? RAIL_WIDTH : openWidth, next: openWidth, rail: railState };
  };

  const onDragMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    const root = frame.current;
    if (!state || !root) return;
    const raw = state.from + (event.clientX - state.x) * (side === "left" ? 1 : -1);
    const toRail = raw < SNAP_AT;
    if (toRail !== state.rail) {
      state.rail = toRail;
      setRail(toRail);
    }
    // Following the pointer is instant; snapping to or from the rail animates.
    if (toRail) delete root.dataset.dragging;
    else {
      root.dataset.dragging = "";
      state.next = clampWidth(raw);
      root.style.setProperty("--sk-w", `${state.next}px`);
      event.currentTarget.setAttribute("aria-valuenow", String(state.next));
    }
  };

  const onDragEnd = () => {
    const state = drag.current;
    const root = frame.current;
    if (!state || !root) return;
    drag.current = null;
    delete root.dataset.dragging;
    // Put back what React last rendered, so a controlled parent that says no is respected.
    root.style.setProperty("--sk-w", `${openWidth}px`);
    handle.current?.setAttribute("aria-valuenow", String(state.rail ? RAIL_WIDTH : openWidth));
    if (!state.rail && state.next !== openWidth) setWidth(state.next);
  };

  const vars = { ...sidebarSurfaceStyle(surface), "--sk-w": `${openWidth}px` } as CSSProperties;
  const [drawerOpen, slide, layer] = [drawer && mobile, side === "left" ? "-100%" : "100%", contained ? "absolute" : "fixed"];

  return (
    <KitContext value={context}>
      <LayoutGroup id={groupId}>
        <span ref={hostRef} hidden />
        {mobile ? null : (
          <div
            ref={frame}
            data-sk-kit=""
            data-collapsed={railState || undefined}
            onKeyDown={globalShortcut ? undefined : onShortcut}
            style={{ ...vars, gridTemplateColumns: railState ? `${RAIL_WIDTH}px` : "var(--sk-w)", transitionDuration: `${duration.base}s`, transitionTimingFunction: bezier(ease.inOut), transitionDelay: railState ? `${duration.instant}s` : "0s" }}
            className={cn("relative grid h-full min-h-[36rem] shrink-0 grid-rows-[minmax(0,1fr)] transition-[grid-template-columns] data-[dragging]:transition-none! max-md:hidden motion-reduce:transition-none", className)}
          >
            <div ref={panel} className="flex min-h-0 min-w-0">{nav}</div>
            {resizable ? (
              <div
                ref={handle}
                role="separator"
                tabIndex={0}
                aria-label="Resize sidebar"
                aria-orientation="vertical"
                aria-valuenow={railState ? RAIL_WIDTH : openWidth}
                aria-valuemin={RAIL_WIDTH}
                aria-valuemax={MAX_WIDTH}
                onKeyDown={onHandleKey}
                onPointerDown={onDragStart}
                onPointerMove={onDragMove}
                onLostPointerCapture={onDragEnd}
                onDoubleClick={() => {
                  setRail(false);
                  setWidth(clampWidth(defaultWidth));
                }}
                className={cn("group/handle absolute inset-y-0 z-20 flex w-3 cursor-col-resize touch-none items-center justify-center outline-none pointer-coarse:w-10", side === "left" ? "-right-1.5 pointer-coarse:-right-5" : "-left-1.5 pointer-coarse:-left-5")}
              >
                <span aria-hidden="true" className="h-[calc(100%-48px)] w-0.5 rounded-full bg-[var(--sk-fg)] opacity-0 transition-opacity group-hover/handle:opacity-25 group-focus-visible/handle:w-[3px] group-focus-visible/handle:opacity-100 group-active/handle:opacity-40" />
              </div>
            ) : null}
          </div>
        )}
        <Dialog.Root open={drawerOpen} onOpenChange={setDrawer}>
          {trigger ? (
            <Dialog.Trigger asChild>
              <button type="button" aria-label={`Open ${label.toLowerCase()}`} className="m-3 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center self-start rounded-xl border border-border bg-background text-foreground shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden">
                <Menu aria-hidden="true" className="size-5" />
              </button>
            </Dialog.Trigger>
          ) : null}
          <AnimatePresence>
            {drawerOpen ? (
              <Dialog.Portal forceMount container={contained ? host : undefined}>
                <Dialog.Overlay asChild forceMount>
                  <motion.div className={cn(layer, "inset-0 z-50 bg-black/35")} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: duration.base }} />
                </Dialog.Overlay>
                <Dialog.Content
                  asChild
                  forceMount
                  aria-describedby={undefined}
                  onOpenAutoFocus={(event) => {
                    if (!wantSearch.current) return;
                    wantSearch.current = false;
                    event.preventDefault();
                    findSearch()?.focus();
                  }}
                >
                  <motion.div
                    ref={panel}
                    data-sk-drawer=""
                    onKeyDown={globalShortcut ? undefined : onShortcut}
                    style={{ ...vars, width: `min(var(--sk-w), ${contained ? "88%" : "88vw"})` }}
                    className={cn(layer, "inset-y-0 z-50 flex shadow-2xl outline-none", side === "left" ? "left-0 rounded-r-[20px]" : "right-0 rounded-l-[20px]")}
                    initial={reduced ? { opacity: 0 } : { x: slide }}
                    animate={reduced ? { opacity: 1 } : { x: 0 }}
                    exit={reduced ? { opacity: 0 } : { x: slide }}
                    transition={reduced ? { duration: duration.quick } : { duration: duration.slow, ease: ease.drawer }}
                  >
                    <Dialog.Title className="sr-only">{label}</Dialog.Title>
                    {nav}
                  </motion.div>
                </Dialog.Content>
              </Dialog.Portal>
            ) : null}
          </AnimatePresence>
        </Dialog.Root>
        {tipNode}
      </LayoutGroup>
    </KitContext>
  );
}

/** What `<SidebarKit />` shows on its own: a small workflow product. */
function DefaultContent() {
  return (
    <>
      <SidebarHeader name="Lumivo" tag="Team" actions={<SidebarAction framed label="New workflow" icon={<Plus />} />} />
      <SidebarSearch placeholder="Find a workflow" />
      <SidebarSection>
        <SidebarItem id="workflows" icon={<Workflow />} label="Workflows" count={24} />
        <SidebarItem id="assistants" icon={<Sparkles />} label="Assistants" count={6} />
        <SidebarItem id="runs" icon={<Clock />} label="Run log" />
        <SidebarItem id="links" icon={<Link2 />} label="Linked apps" count={9} />
      </SidebarSection>
      <SidebarSection label="Pinned" action={<SidebarAction label="Edit pinned" icon={<SlidersHorizontal />} />}>
        <SidebarFlow
          title="Sort new requests"
          defaultChecked
          meta="132 runs"
          pausedMeta="Paused"
          steps={[{ label: "Forms", icon: <Link2 /> }, { label: "Model A", icon: <Sparkles /> }, { label: "Queue", icon: <Workflow /> }]}
        />
      </SidebarSection>
      <SidebarSection bottom>
        <SidebarBars values={[3, 2, 2, 1, 2, 4, 6, 9, 12, 14, 17, 16, 13, 11, 12, 16, 18, 15, 12, 9, 7, 6, 4, 3]} highlight={12} highlightNote="1 retry" status={{ label: "Healthy" }} footerStart="214 runs" footerEnd="1 retry" />
      </SidebarSection>
      <SidebarFooter name="Dana Wirawan" role="Workspace owner" action={<SidebarAction framed label="Account settings" icon={<SlidersHorizontal />} />} />
    </>
  );
}
