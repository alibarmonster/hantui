"use client";

import { useState } from "react";
import { SiteLink } from "@/components/site/site-link";
import { LayoutGrid, Search } from "lucide-react";
import { usePathname } from "next/navigation";
import type { ComponentEntry } from "@/content/components";
import { docsPages } from "@/content/docs-nav";
import type { NavSection } from "@/content/nav-sections";
import { cn } from "@/lib/utils";

function NavLink({
  href,
  active,
  onNavigate,
  children,
  badge,
}: {
  href: string;
  active: boolean;
  onNavigate?: () => void;
  children: React.ReactNode;
  badge?: React.ReactNode;
}) {
  // Used many times a day, so nothing slides: the current page gets the selected fill and a terracotta bar.
  return (
    <SiteLink
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "focus-ring relative flex h-8 items-center gap-2 rounded-md px-2.5 text-[14px] transition-colors duration-150 pointer-coarse:h-11",
        active ? "bg-selected font-semibold text-foreground" : "text-text-secondary hover:bg-surface-2 hover:text-foreground",
      )}
    >
      {active ? <span aria-hidden="true" className="absolute inset-y-1 left-0 w-[3px] rounded-full bg-primary" /> : null}
      <span className="relative truncate">{children}</span>
      {badge}
    </SiteLink>
  );
}

/** Amber marks "new" only: a 4px badge with dark text and the word, never just the color. */
export function NewBadge({ className }: { className?: string }) {
  return (
    <span className={cn("relative inline-flex h-[18px] shrink-0 items-center rounded-sm bg-highlight px-1.5 text-[11px] leading-none font-semibold text-highlight-foreground", className)}>
      New
    </span>
  );
}

export function SidebarNav({ sections, onNavigate }: { sections: NavSection[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  // The filter also searches descriptions. They load when it is first used; until then names match.
  const [catalog, setCatalog] = useState<ComponentEntry[] | null>(null);
  const loadCatalog = () => {
    if (!catalog) import("@/content/components").then((m) => setCatalog(m.readyComponents), () => {});
  };
  const readyCount = sections.reduce((sum, section) => sum + section.items.length, 0);
  const needle = query.trim().toLowerCase();
  const matches = !needle
    ? []
    : catalog
      ? catalog.filter((c) => `${c.name} ${c.description}`.toLowerCase().includes(needle))
      : sections.flatMap((section) => section.items.filter(([, name]) => name.toLowerCase().includes(needle)).map(([slug, name, isNew]) => ({ slug, name, isNew })));

  return (
    <nav aria-label="Documentation" className="space-y-7 pb-10 text-sm">
      <div className="space-y-2">
        <SiteLink
          href="/components"
          onClick={onNavigate}
          className="focus-ring flex h-9 items-center gap-2 rounded-lg bg-surface-2 px-2.5 text-[13px] pointer-coarse:h-11 font-medium text-foreground transition-colors hover:bg-[color-mix(in_oklab,var(--surface-2)_80%,var(--foreground)_6%)]"
        >
          <LayoutGrid className="size-3.5 text-muted-foreground" aria-hidden="true" />
          Browse all components
        </SiteLink>
        <label className="relative block">
          <span className="sr-only">Filter components</span>
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={query}
            onFocus={loadCatalog}
            onChange={(e) => {
              setQuery(e.target.value);
              loadCatalog();
            }}
            placeholder={`Filter ${readyCount} components…`}
            className="h-9 w-full rounded-lg border border-border bg-background pr-2.5 pl-8 text-[13px] pointer-coarse:h-11 pointer-coarse:text-[16px] text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
          />
        </label>
      </div>

      {needle ? (
        <div>
          <p className="mb-1.5 px-2.5 text-xs font-medium text-foreground" aria-live="polite">
            {matches.length} {matches.length === 1 ? "match" : "matches"}
          </p>
          <ul className="space-y-px">
            {matches.map((item) => {
              const href = `/components/${item.slug}`;
              return (
                <li key={item.slug}>
                  <NavLink href={href} active={pathname === href} onNavigate={onNavigate} badge={item.isNew ? <NewBadge className="ml-auto" /> : null}>
                    {item.name}
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      <div className={cn("space-y-7", needle && "hidden")}>
      <div>
        <p className="mb-1.5 px-2.5 text-xs font-medium text-foreground">Getting started</p>
        <ul className="space-y-px">
          {docsPages.map((page) => (
            <li key={page.href}>
              <NavLink href={page.href} active={pathname === page.href} onNavigate={onNavigate}>
                {page.title}
              </NavLink>
            </li>
          ))}
        </ul>
      </div>

      {sections.map((section) => {
        const ready = section.items.length;
        const planned = section.total - ready;
        return (
          <div key={section.id}>
            {section.group ? (
              <p className="mb-3 px-2.5 text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">
                {section.group}
              </p>
            ) : null}
            <p className="mb-1.5 flex items-center justify-between px-2.5 text-xs font-medium text-foreground">
              {section.name}
              <span className="font-mono text-[11px] font-normal text-muted-foreground tabular-nums">
                {ready}/{section.total}
              </span>
            </p>
            <ul className="space-y-px">
              {section.items.map(([slug, name, isNew]) => {
                const href = `/components/${slug}`;
                return (
                  <li key={slug}>
                    <NavLink href={href} active={pathname === href} onNavigate={onNavigate} badge={isNew ? <NewBadge className="ml-auto" /> : null}>
                      {name}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
            {planned > 0 ? (
              <p className="px-2.5 py-1.5 text-[13px] text-muted-foreground">
                {ready ? `${planned} more coming soon` : `${planned} coming soon`}
              </p>
            ) : null}
          </div>
        );
      })}
      </div>
    </nav>
  );
}
