"use client";

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type RefObject } from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { Box, CornerDownLeft, FileText, LayoutGrid, Search } from "lucide-react";
import { installTarget } from "@/config/site";
import { categories, getCategory, readyComponents, type ComponentEntry } from "@/content/components";
import { docsPages } from "@/content/docs-nav";
import { featuredOrder, searchComponents } from "@/lib/search";
import { cn } from "@/lib/utils";
import { FitPreview } from "./fit-preview";
import { Highlighted } from "./highlighted";
import { Kbd } from "./kbd";
import { NewBadge } from "./sidebar-nav";
import { SiteCopyButton } from "./site-copy-button";

type Group = "Components" | "Categories" | "Docs";
/** Results come in these groups, components first. */
const GROUPS: Group[] = ["Components", "Categories", "Docs"];

interface CommandItem {
  id: string;
  title: string;
  /** Shown under the title. */
  subtitle: string;
  /** Extra words that match but aren't shown. */
  keywords: string;
  href: string;
  group: Group;
  isNew?: boolean;
  /** The component, for its preview. */
  entry?: ComponentEntry;
}

const componentItems = new Map<string, CommandItem>(
  readyComponents.map((c) => [
    c.slug,
    { id: c.slug, title: c.name, subtitle: getCategory(c.category).name, keywords: "", href: `/components/${c.slug}`, group: "Components", isNew: c.isNew, entry: c },
  ]),
);
/** Before typing, the catalog opens on its best pieces, like the components page. */
const featuredItems = [...componentItems.values()].sort((a, b) => (featuredOrder.get(a.id) ?? 0) - (featuredOrder.get(b.id) ?? 0));

const otherItems: CommandItem[] = [
  ...categories.map((category) => {
    const count = readyComponents.filter((c) => c.category === category.id).length;
    return {
      id: `category:${category.id}`,
      title: category.name,
      subtitle: `${count} component${count === 1 ? "" : "s"}`,
      keywords: `category ${category.description}`,
      href: `/components?category=${category.id}`,
      group: "Categories" as const,
    };
  }),
  ...docsPages.map((page) => ({
    id: page.href,
    title: page.title,
    subtitle: page.description,
    keywords: "docs",
    href: page.href,
    group: "Docs" as const,
  })),
];

const ICONS: Record<Group, typeof Box> = { Components: Box, Categories: LayoutGrid, Docs: FileText };

function scoreItem(query: string, item: CommandItem) {
  const title = item.title.toLowerCase();
  if (title === query) return 100;
  if (title.startsWith(query)) return 80;
  if (title.split(/[\s-]+/).some((word) => word.startsWith(query))) return 60;
  if (title.includes(query)) return 50;
  return `${item.subtitle} ${item.keywords}`.toLowerCase().includes(query) ? 10 : 0;
}

/** Which demo each component previews with, fetched once, the first time the palette opens. */
let previewsRequest: Promise<Record<string, string>> | null = null;
function loadPreviews() {
  previewsRequest ??= fetch("/previews.json")
    .then((r) => (r.ok ? (r.json() as Promise<Record<string, string>>) : {}))
    .catch(() => {
      previewsRequest = null;
      return {};
    });
  return previewsRequest;
}

const WIDE = "(min-width: 1024px)";
function subscribeWide(onChange: () => void) {
  const mq = window.matchMedia(WIDE);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/** The highlighted component, running, next to the list. Follows the highlight once it rests. */
function PreviewPane({ entry }: { entry: ComponentEntry | undefined }) {
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [shown, setShown] = useState(entry);
  useEffect(() => {
    let live = true;
    void loadPreviews().then((p) => live && setPreviews(p));
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => setShown(entry), 110);
    return () => window.clearTimeout(timer);
  }, [entry]);

  if (!shown) {
    return <div className="grid w-[25rem] shrink-0 place-items-center border-l border-border p-8 text-center text-[15px] text-muted-foreground">Highlight a component to see it run.</div>;
  }
  const command = `npx shadcn@latest add ${installTarget(shown.slug)}`;
  return (
    <div className="flex w-[25rem] shrink-0 flex-col border-l border-border p-4">
      {/* Only to look at: the keyboard stays in the field. */}
      <div inert>
        {previews[shown.slug] ? (
          <FitPreview key={shown.slug} slug={shown.slug} variant={previews[shown.slug]} category={shown.category} eager className="aspect-[4/3] rounded-xl" />
        ) : (
          <div className="aspect-[4/3] rounded-xl bg-surface" />
        )}
      </div>
      <p className="mt-4 text-[18px] leading-tight font-semibold tracking-[-0.015em] text-foreground">{shown.name}</p>
      <p className="mt-1.5 line-clamp-3 text-[14px] leading-normal text-text-secondary">{shown.description}</p>
      <div className="mt-auto flex items-center gap-2 rounded-full bg-surface-2 py-1 pr-1 pl-4">
        <code className="min-w-0 flex-1 truncate font-mono text-[12px] text-foreground">{command}</code>
        <SiteCopyButton value={command} variant="ghost" size="sm" aria-label={`Copy the install command for ${shown.name}`} className="rounded-full" />
      </div>
    </div>
  );
}

export function CommandMenu({
  open,
  onOpenChange,
  returnFocusRef,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Element to refocus on close (whatever had focus when the palette opened). */
  returnFocusRef?: RefObject<HTMLElement | null>;
}) {
  const router = useRouter();
  const listId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  // Each open starts fresh, however the palette was closed (Escape, ⌘K again, a result).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setQuery("");
      setActiveIndex(0);
    }
  }

  const wide = useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE).matches, () => false);

  // Grouped in a fixed order; within a group, the best match first. Keyboard order follows the list.
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const found = q ? searchComponents(q).map((c) => componentItems.get(c.slug)!) : featuredItems;
    const others = q
      ? otherItems
          .map((item) => ({ item, score: scoreItem(q, item) }))
          .filter((r) => r.score > 0)
          .sort((a, b) => b.score - a.score)
          .map((r) => r.item)
      : otherItems;
    return GROUPS.map((name) => ({ name, items: name === "Components" ? found : others.filter((item) => item.group === name) })).filter((g) => g.items.length);
  }, [query]);
  const results = useMemo(() => groups.flatMap((g) => g.items), [groups]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${activeIndex}"]`)?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  function select(item: CommandItem | undefined) {
    if (!item) return;
    onOpenChange(false);
    router.push(item.href);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (results.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((i) => (i + 1) % results.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((i) => (i - 1 + results.length) % results.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      select(results[activeIndex]);
    }
  }

  let index = -1;

  return (
    // Opens and closes instantly: search is used many times a day.
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[#04140d]/45" />
        <div className="pointer-events-none fixed inset-0 z-50 flex items-start justify-center px-4 pt-[min(14vh,7rem)]">
          <Dialog.Content
            aria-describedby={undefined}
            // No Dialog.Trigger: put focus back where it was before the palette opened.
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              returnFocusRef?.current?.focus();
            }}
            className="pointer-events-auto w-full max-w-[34rem] overflow-hidden rounded-2xl bg-popover shadow-xl lg:max-w-[60rem] dark:border dark:border-border outline-none"
          >
            <Dialog.Title className="sr-only">Search documentation</Dialog.Title>
            <div className="flex h-16 items-center gap-3 border-b border-border px-5">
              <Search className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <input
                autoFocus
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={onKeyDown}
                role="combobox"
                aria-expanded="true"
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={results.length ? `${listId}-${activeIndex}` : undefined}
                aria-label="Search components and docs"
                placeholder="Search components and docs…"
                spellCheck={false}
                className="h-full min-w-0 flex-1 bg-transparent text-[18px] text-foreground outline-none placeholder:text-muted-foreground"
              />
              <Kbd>Esc</Kbd>
            </div>

            <div className="flex lg:h-[min(60vh,30rem)]">
            <div
              ref={listRef}
              id={listId}
              role="listbox"
              aria-label="Results"
              className="max-h-[min(56vh,26rem)] min-w-0 flex-1 overflow-y-auto overscroll-contain p-2 lg:max-h-none"
            >
              {results.length === 0 ? (
                <p className="px-3 py-10 text-center text-sm text-muted-foreground">
                  Nothing matches “{query.trim()}”. Try a shorter word.
                </p>
              ) : (
                groups.map((group) => (
                  <div key={group.name} role="group" aria-label={group.name} className="pb-1">
                    <p aria-hidden="true" className="px-3 pt-2.5 pb-1.5 text-[13px] text-muted-foreground">
                      {group.name}
                    </p>
                    {group.items.map((item) => {
                      index += 1;
                      const itemIndex = index;
                      const active = itemIndex === activeIndex;
                      const Icon = ICONS[item.group];
                      return (
                        <div
                          key={item.id}
                          id={`${listId}-${itemIndex}`}
                          role="option"
                          aria-selected={active}
                          data-index={itemIndex}
                          onPointerMove={() => !active && setActiveIndex(itemIndex)}
                          onClick={() => select(item)}
                          // Search is used many times a day, so the active row switches instantly.
                          className={cn("flex h-13 cursor-pointer items-center gap-3 rounded-lg px-3", active && "bg-surface-2")}
                        >
                          {item.entry ? null : <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
                          <span className="relative min-w-0 flex-1">
                            <span className="flex min-w-0 items-center gap-2">
                              <span className="truncate text-[15px] font-medium text-foreground">
                                <Highlighted text={item.title} query={query} />
                              </span>
                              {item.isNew ? <NewBadge className="shrink-0" /> : null}
                            </span>
                            <span className="block truncate text-[13px] text-muted-foreground">{item.subtitle}</span>
                          </span>
                          <CornerDownLeft
                            aria-hidden="true"
                            className={cn(
                              "size-3.5 shrink-0 text-muted-foreground",
                              active ? "opacity-100" : "opacity-0",
                            )}
                          />
                        </div>
                      );
                    })}
                  </div>
                ))
              )}
            </div>
              {wide ? <PreviewPane entry={results[activeIndex]?.entry} /> : null}
            </div>

            <div className="hidden items-center gap-4 border-t border-border px-5 py-3 text-[13px] text-muted-foreground sm:flex">
              <span className="flex items-center gap-1.5">
                <Kbd>↑</Kbd>
                <Kbd>↓</Kbd>
                to navigate
              </span>
              <span className="flex items-center gap-1.5">
                <Kbd>↵</Kbd>
                to open
              </span>
              <span className="ml-auto tabular-nums">
                {results.length} result{results.length === 1 ? "" : "s"}
              </span>
            </div>
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
