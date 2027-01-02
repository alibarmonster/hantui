"use client";

import { memo, Suspense, useDeferredValue, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { SiteLink } from "@/components/site/site-link";
import { useSearchParams } from "next/navigation";
import { ArrowUpRight, LayoutGrid, Rows3, Search, X } from "lucide-react";
import { installTarget, siteConfig } from "@/config/site";
import { categories, getCategory, readyComponents, type CategoryId, type ComponentEntry } from "@/content/components";
import type { Technique } from "@/lib/docs/previews";
import { closestComponents, featuredOrder, searchComponents } from "@/lib/search";
import { cn } from "@/lib/utils";
import { FitPreview } from "./fit-preview";
import { Highlighted } from "./highlighted";
import { NewBadge } from "./sidebar-nav";
import { SiteCopyButton } from "./site-copy-button";

type Sort = "featured" | "newest" | "name";
type View = "grid" | "list";

const SORTS: { id: Sort; label: string }[] = [
  { id: "featured", label: "Featured" },
  { id: "newest", label: "Newest" },
  { id: "name", label: "A to Z" },
];

const TECHNIQUES: { id: Technique; label: string }[] = [
  { id: "webgl", label: "WebGL" },
  { id: "canvas", label: "Canvas" },
  { id: "drag", label: "Draggable" },
  { id: "scroll", label: "Scroll-driven" },
];

const SUGGESTIONS = ["card", "toast", "wallet", "loader", "carousel", "pricing"];

interface Filters {
  q: string;
  category: CategoryId | null;
  sort: Sort;
  tech: Technique[];
  isNew: boolean;
  view: View;
}

function parse(search: string): Filters {
  const params = new URLSearchParams(search);
  const category = params.get("category");
  const sort = params.get("sort");
  const tech = params.get("tech")?.split(",") ?? [];
  return {
    q: params.get("q") ?? "",
    category: categories.find((c) => c.id === category)?.id ?? null,
    sort: SORTS.find((s) => s.id === sort)?.id ?? "featured",
    tech: TECHNIQUES.filter((t) => tech.includes(t.id)).map((t) => t.id),
    // ?category=new is the address the old page used.
    isNew: params.get("new") === "1" || category === "new",
    view: params.get("view") === "list" ? "list" : "grid",
  };
}

function toSearch(f: Filters) {
  const params = new URLSearchParams();
  if (f.q.trim()) params.set("q", f.q.trim());
  if (f.category) params.set("category", f.category);
  if (f.tech.length) params.set("tech", f.tech.join(","));
  if (f.isNew) params.set("new", "1");
  if (f.sort !== "featured") params.set("sort", f.sort);
  if (f.view !== "grid") params.set("view", f.view);
  const text = params.toString().replace(/%2C/g, ",");
  return text ? `?${text}` : "";
}

const URL_EVENT = "gallery:url";
function subscribeToUrl(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  window.addEventListener(URL_EVENT, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(URL_EVENT, onChange);
  };
}
const readSearch = () => window.location.search;
const readServerSearch = () => "";

/** Tells the gallery when a link on the page (the palette, the mobile menu) changes the address. */
function FollowRouter() {
  const params = useSearchParams().toString();
  useEffect(() => {
    window.dispatchEvent(new Event(URL_EVENT));
  }, [params]);
  return null;
}

/** Height of the header and the search field stuck under it. */
const STICKY = 144;

/** Tiles added at a time. */
const PAGE = 24;

const installCommand = (slug: string) => `npx shadcn@latest add ${installTarget(slug)}`;
const versionNumber = (v: string) => v.split(".").reduce((n, part) => n * 1000 + Number(part), 0);

/** A component in the grid: the demo running on its plate, then its name, category and install command. */
const Tile = memo(function Tile({ entry, variant, query }: { entry: ComponentEntry; variant?: string; query: string }) {
  return (
    <li className="group relative min-w-0 [contain-intrinsic-size:auto_360px] [content-visibility:auto]">
      {/* On touch the whole tile is the link, so a draggable demo can't trap the scroll. */}
      <FitPreview slug={entry.slug} variant={variant ?? ""} category={entry.category} className="aspect-[4/3] rounded-xl pointer-coarse:pointer-events-none" />
      <div className="flex items-start gap-3 px-1 pt-3 pb-1">
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-2 text-[16px] leading-snug font-semibold text-foreground">
            <SiteLink
              href={`/components/${entry.slug}`}
              className="focus-ring truncate rounded-sm underline-offset-4 group-hover:underline pointer-coarse:after:absolute pointer-coarse:after:inset-0 pointer-coarse:after:content-['']"
            >
              <Highlighted text={entry.name} query={query} />
            </SiteLink>
            {entry.isNew ? <NewBadge /> : null}
          </h3>
          <p className="truncate text-[14px] text-muted-foreground">{getCategory(entry.category).name}</p>
        </div>
        <SiteCopyButton value={installCommand(entry.slug)} variant="ghost" aria-label={`Copy the install command for ${entry.name}`} title="Copy install command" className="relative z-10 -mt-1 -mr-1" />
      </div>
    </li>
  );
});

/** A component in the list: everything in words, for people who know what they're after. */
const Row = memo(function Row({ entry, tech, query }: { entry: ComponentEntry; tech: Technique[]; query: string }) {
  return (
    <li className="group relative flex items-center gap-4 border-b border-border py-3 [contain-intrinsic-size:auto_68px] [content-visibility:auto] hover:bg-surface">
      <div className="grid min-w-0 flex-1 gap-x-6 gap-y-0.5 px-2 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_11rem] md:items-center">
        <h3 className="flex min-w-0 items-center gap-2 text-[16px] font-semibold text-foreground">
          <SiteLink href={`/components/${entry.slug}`} className="focus-ring truncate rounded-sm underline-offset-4 group-hover:underline after:absolute after:inset-0 after:content-['']">
            <Highlighted text={entry.name} query={query} />
          </SiteLink>
          {entry.isNew ? <NewBadge /> : null}
        </h3>
        <p className="line-clamp-2 text-[14px] leading-normal text-text-secondary md:line-clamp-1">
          <Highlighted text={entry.description} query={query} />
        </p>
        <p className="truncate text-[13px] text-muted-foreground">
          {[getCategory(entry.category).navName ?? getCategory(entry.category).name, ...TECHNIQUES.filter((t) => tech.includes(t.id)).map((t) => t.label)].join(", ")}
        </p>
      </div>
      <SiteCopyButton value={installCommand(entry.slug)} variant="ghost" aria-label={`Copy the install command for ${entry.name}`} title="Copy install command" className="relative z-10" />
    </li>
  );
});

const toggleClass = (on: boolean) =>
  cn(
    "focus-ring inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-[14px] font-medium transition-colors duration-150 pointer-coarse:h-11",
    on ? "border-primary bg-primary text-primary-foreground" : "border-border text-text-secondary hover:border-input hover:text-foreground",
  );

/**
 * The search screen. One field on the green ground that stays in reach as you scroll, categories whose
 * counts follow the query, filters read from the components' own source, and results that run. The
 * whole state is in the address (?q=, category, tech, new, sort, view), so a search can be shared.
 */
export function Gallery({ previews, techniques }: { previews: Record<string, string>; techniques: Record<string, Technique[]> }) {
  const search = useSyncExternalStore(subscribeToUrl, readSearch, readServerSearch);
  const filters = useMemo(() => parse(search), [search]);
  // What's being typed runs ahead of the address, which catches up when typing pauses.
  const [draft, setDraft] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const text = draft ?? filters.q;
  const query = useDeferredValue(text);

  const commit = (next: Partial<Filters>) => {
    window.clearTimeout(timer.current);
    const merged = { ...parse(window.location.search), q: text, ...next };
    // No state of our own: Next adds its own and its router learns the new address.
    window.history.replaceState(null, "", `${window.location.pathname}${toSearch(merged)}`);
    setDraft(null);
    window.dispatchEvent(new Event(URL_EVENT));
  };
  /** New results are read from the first one, wherever the page was scrolled to. */
  const toFirstResult = () => {
    const top = results.current?.getBoundingClientRect().top ?? 0;
    if (top < STICKY) window.scrollTo({ top: window.scrollY + top - STICKY, behavior: "instant" });
  };
  const choose = (next: Partial<Filters>) => {
    commit(next);
    toFirstResult();
  };
  const type = (value: string) => {
    setDraft(value);
    toFirstResult();
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => commit({ q: value }), 300);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);

  // Query first, then the quick filters, then the category: the counts beside each category always
  // say how many results choosing it would give.
  const { list, counts, pool } = useMemo(() => {
    const searching = query.trim() !== "";
    const matched = searchComponents(query).filter(
      (c) => (!filters.isNew || c.isNew) && filters.tech.every((t) => techniques[c.slug]?.includes(t)),
    );
    const byCategory = new Map<CategoryId, number>();
    for (const c of matched) byCategory.set(c.category, (byCategory.get(c.category) ?? 0) + 1);
    const inCategory = filters.category ? matched.filter((c) => c.category === filters.category) : [...matched];
    const rank = (c: ComponentEntry) => featuredOrder.get(c.slug) ?? 0;
    if (filters.sort === "name") inCategory.sort((a, b) => a.name.localeCompare(b.name));
    else if (filters.sort === "newest") inCategory.sort((a, b) => versionNumber(b.version) - versionNumber(a.version) || rank(a) - rank(b));
    else if (!searching) inCategory.sort((a, b) => rank(a) - rank(b));
    return { list: inCategory, counts: byCategory, pool: matched.length };
  }, [query, filters, techniques]);

  // Tiles are added as you reach them, so typing never waits on hundreds of them at once.
  const [page, setPage] = useState({ list, shown: PAGE });
  if (page.list !== list) setPage({ list, shown: PAGE });
  const shown = filters.view === "list" ? list : list.slice(0, page.list === list ? page.shown : PAGE);
  const more = useRef<HTMLDivElement>(null);
  const hasMore = shown.length < list.length;
  useEffect(() => {
    const el = more.current;
    if (!el || !hasMore) return;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setPage((p) => ({ ...p, shown: p.shown + PAGE })), { rootMargin: "1200px 0px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, shown.length]);

  const closest = useMemo(() => (list.length === 0 ? closestComponents(query, 3) : []), [list.length, query]);
  const filtered = filters.category !== null || filters.isNew || filters.tech.length > 0;
  const clearAll = () => {
    choose({ q: "", category: null, isNew: false, tech: [] });
    input.current?.focus();
  };
  const categoryName = filters.category ? getCategory(filters.category).name : null;

  const categoryItem = (id: CategoryId | null, label: string, count: number, kind: "rail" | "chip") => {
    const active = filters.category === id;
    // A category with nothing in it isn't a choice.
    if (count === 0 && id && !active) return null;
    return (
      <li key={id ?? "all"} className={kind === "chip" ? "shrink-0" : undefined}>
        <button
          type="button"
          aria-current={active ? "true" : undefined}
          onClick={() => choose({ category: id })}
          className={
            kind === "chip"
              ? toggleClass(active)
              : cn(
                  "focus-ring flex h-9 w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 text-left text-[14px] transition-colors duration-150 pointer-coarse:h-11",
                  active ? "bg-primary font-semibold text-primary-foreground" : "text-text-secondary hover:bg-surface-2 hover:text-foreground",
                )
          }
        >
          <span className="truncate">{label}</span>
          <span className={cn("text-[13px] font-normal", active ? "text-primary-foreground" : "text-muted-foreground")}>{count}</span>
        </button>
      </li>
    );
  };

  return (
    <>
      <Suspense>
        <FollowRouter />
      </Suspense>

      <div className="bg-field text-field-foreground">
        <div className="mx-auto max-w-[1600px] px-4 pt-7 pb-1 sm:px-6 sm:pt-14 sm:pb-3">
          <h1 className="text-[clamp(1.875rem,5vw,3.75rem)] leading-[1] font-semibold tracking-[-0.035em] text-balance">What are you building?</h1>
          <p className="mt-3 hidden max-w-[60ch] text-[17px] sm:block leading-[1.55] text-field-muted">
            {`Search ${readyComponents.length} components by what they’re called or what they do. Every result is running, so try it right here.`}
          </p>
        </div>
      </div>

      {/* The field stays under the header while the results scroll. */}
      <div className="sticky top-16 z-30 bg-field">
        <form role="search" onSubmit={(e) => { e.preventDefault(); commit({}); input.current?.blur(); }} className="mx-auto max-w-[1600px] px-4 py-3 sm:px-6">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-5 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <input
              ref={input}
              data-page-search=""
              type="search"
              value={text}
              onChange={(e) => type(e.target.value)}
              placeholder="Try “wallet”, “toast” or “3D gallery”"
              aria-label="Search components"
              aria-keyshortcuts="/"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="search"
              className="h-14 w-full rounded-full bg-background pr-16 pl-13 text-[17px] text-foreground outline-none placeholder:text-muted-foreground focus-visible:shadow-[0_0_0_3px_var(--field),0_0_0_6px_var(--ghost)] dark:bg-surface-2 sm:text-[18px] [&::-webkit-search-cancel-button]:hidden"
            />
            {text ? (
              <button
                type="button"
                onClick={() => {
                  choose({ q: "" });
                  input.current?.focus();
                }}
                aria-label="Clear the search"
                className="focus-ring absolute top-1/2 right-2 inline-flex size-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            ) : (
              <kbd aria-hidden="true" className="pointer-events-none absolute top-1/2 right-5 hidden size-7 -translate-y-1/2 place-items-center rounded-md border border-border text-[14px] text-muted-foreground sm:grid">
                /
              </kbd>
            )}
          </div>
        </form>
      </div>

      <div className="bg-field text-field-foreground">
        <ul aria-label="Suggested searches" className="no-scrollbar mx-auto flex max-w-[1600px] gap-2 overflow-x-auto px-4 pt-1 pb-5 sm:px-6 sm:pb-8">
          {SUGGESTIONS.map((s) => (
            <li key={s} className="shrink-0">
              <button
                type="button"
                onClick={() => commit({ q: s })}
                className="inline-flex h-9 cursor-pointer items-center rounded-full border border-field-muted/40 px-4 text-[14px] font-medium text-field-foreground outline-none transition-colors duration-150 hover:border-field-muted focus-visible:shadow-[0_0_0_2px_var(--field),0_0_0_4px_var(--ghost)] pointer-coarse:h-11"
              >
                {s}
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div ref={results} className="mx-auto grid max-w-[1600px] gap-x-10 px-4 pt-6 pb-24 sm:px-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <nav aria-label="Categories" className="hidden lg:block">
          <ul className="no-scrollbar sticky top-[9.5rem] max-h-[calc(100dvh-10rem)] space-y-0.5 overflow-y-auto p-1 pb-6">
            {categoryItem(null, "All components", pool, "rail")}
            {categories.map((c) => categoryItem(c.id, c.name, counts.get(c.id) ?? 0, "rail"))}
          </ul>
        </nav>
        <nav aria-label="Categories" className="-mx-4 mb-4 min-w-0 sm:-mx-6 lg:hidden">
          <ul className="no-scrollbar flex gap-2 overflow-x-auto px-4 py-1 sm:px-6">
            {categoryItem(null, "All", pool, "chip")}
            {categories.map((c) => categoryItem(c.id, c.navName ?? c.name, counts.get(c.id) ?? 0, "chip"))}
          </ul>
        </nav>

        <div className="min-w-0">
          <div className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-3">
            <h2 role="status" className="mr-auto text-[18px] sm:text-[20px] leading-tight font-semibold tracking-[-0.01em] text-foreground">
              {list.length ? `${list.length} ` : "No "}
              {query.trim() ? (list.length === 1 ? "match" : "matches") : list.length === 1 ? "component" : "components"}
              {query.trim() ? <> for &ldquo;{query.trim()}&rdquo;</> : null}
              {categoryName ? ` in ${categoryName}` : null}
            </h2>

            <div role="group" aria-label="Filters" className="no-scrollbar order-last -mx-4 flex basis-[calc(100%+2rem)] gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:basis-full sm:px-0 xl:order-none xl:basis-auto">
              <button type="button" aria-pressed={filters.isNew} onClick={() => choose({ isNew: !filters.isNew })} className={toggleClass(filters.isNew)}>
                New
              </button>
              {TECHNIQUES.map((t) => {
                const on = filters.tech.includes(t.id);
                return (
                  <button key={t.id} type="button" aria-pressed={on} onClick={() => choose({ tech: on ? filters.tech.filter((x) => x !== t.id) : [...filters.tech, t.id] })} className={toggleClass(on)}>
                    {t.label}
                  </button>
                );
              })}
              {filtered ? (
                <button type="button" onClick={() => choose({ category: null, isNew: false, tech: [] })} className="focus-ring h-9 shrink-0 cursor-pointer rounded-full px-2 text-[14px] font-medium text-link underline-offset-4 hover:underline pointer-coarse:h-11">
                  Clear filters
                </button>
              ) : null}
            </div>

            <div className="flex items-center gap-2">
              <label className="sr-only" htmlFor="gallery-sort">
                Sort
              </label>
              <select
                id="gallery-sort"
                value={filters.sort}
                onChange={(e) => choose({ sort: e.target.value as Sort })}
                className="focus-ring h-10 cursor-pointer rounded-full border border-border bg-background px-3 text-[14px] font-medium text-foreground hover:border-input pointer-coarse:h-11"
              >
                {SORTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.id === "featured" && query.trim() ? "Best match" : s.label}
                  </option>
                ))}
              </select>
              <div role="group" aria-label="View" className="flex rounded-full border border-border p-[3px]">
                {(["grid", "list"] as View[]).map((v) => {
                  const Icon = v === "grid" ? LayoutGrid : Rows3;
                  const on = filters.view === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      aria-pressed={on}
                      aria-label={v === "grid" ? "Grid with previews" : "Compact list"}
                      title={v === "grid" ? "Grid with previews" : "Compact list"}
                      onClick={() => choose({ view: v })}
                      className={cn("focus-ring inline-flex h-8 w-9 cursor-pointer items-center justify-center rounded-full transition-colors duration-150 pointer-coarse:h-9 pointer-coarse:w-11", on ? "bg-surface-2 text-foreground" : "text-muted-foreground hover:text-foreground")}
                    >
                      <Icon className="size-4" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {list.length === 0 ? (
            <div>
              <div className="max-w-[60ch]">
                <p className="text-[clamp(1.5rem,3vw,2rem)] leading-[1.15] font-semibold tracking-[-0.025em] text-balance text-foreground">
                  {query.trim() ? <>Nothing haunts &ldquo;{query.trim()}&rdquo;{filtered ? " with these filters" : ""} yet.</> : "No component has all of these at once."}
                </p>
                <p className="mt-3 text-[16px] leading-[1.6] text-text-secondary">
                  {closest.length ? "These come closest. " : ""}
                  {filtered ? "Fewer filters may turn something up, or you can ask for it to be built." : "Try another word, or ask for it to be built."}
                </p>
                <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
                  <button type="button" onClick={clearAll} className="focus-ring inline-flex h-11 cursor-pointer items-center rounded-full bg-primary px-5 text-[15px] font-semibold text-primary-foreground transition-colors hover:bg-primary-hover active:scale-[0.97]">
                    Show all {readyComponents.length}
                  </button>
                  <a href={`${siteConfig.github}/issues/new?template=feature_request.yml`} target="_blank" rel="noreferrer" className="focus-ring inline-flex h-11 items-center gap-1 rounded-sm text-[15px] font-semibold text-link underline-offset-4 hover:underline">
                    Request a component
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  </a>
                </div>
              </div>
              {closest.length ? (
                <ul className="mt-10 grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
                  {closest.map((entry) => (
                    <Tile key={entry.slug} entry={entry} variant={previews[entry.slug]} query="" />
                  ))}
                </ul>
              ) : null}
            </div>
          ) : filters.view === "list" ? (
            <ul className="border-t border-border">
              {list.map((entry) => (
                <Row key={entry.slug} entry={entry} tech={techniques[entry.slug] ?? []} query={query} />
              ))}
            </ul>
          ) : (
            <>
              <ul className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
                {shown.map((entry) => (
                  <Tile key={entry.slug} entry={entry} variant={previews[entry.slug]} query={query} />
                ))}
              </ul>
              {hasMore ? <div ref={more} aria-hidden="true" className="h-px" /> : null}
            </>
          )}
        </div>
      </div>
    </>
  );
}
