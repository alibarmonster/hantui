"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { SiteLink } from "@/components/site/site-link";
import { usePathname } from "next/navigation";
import { Menu, Search } from "lucide-react";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";
import { GitHubIcon } from "./icons";
import { ThemeSwitch } from "./theme-switch";
import { Hint } from "./hint";
import { Kbd } from "./kbd";
import { Logo } from "./logo";

// Both dialogs load the first time they're opened, keeping Radix Dialog and the search index out of every page's initial JS.
const CommandMenu = dynamic(() => import("./command-menu").then((m) => m.CommandMenu), { ssr: false });
const MobileNav = dynamic(() => import("./mobile-nav").then((m) => m.MobileNav), { ssr: false });

const links = [
  { href: "/components", label: "Components" },
  { href: "/docs", label: "Docs" },
  { href: "/templates", label: "Templates" },
  { href: "/changelog", label: "Changelog" },
];

function isEditable(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

const subscribeNoop = () => () => {};

function useIsMac() {
  return useSyncExternalStore(
    subscribeNoop,
    () => /mac|iphone|ipad/i.test(navigator.userAgent),
    () => true,
  );
}

/** Used many times a day, so it doesn't animate: color changes only, and the current page is filled. */
function HeaderLinks() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
      {links.map((link) => {
        const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
        return (
          <SiteLink
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "focus-ring touch-target relative inline-flex h-9 items-center rounded-full px-3.5 text-[15px] font-medium transition-colors duration-150",
              active ? "bg-surface-2 text-foreground" : "text-text-secondary hover:text-foreground",
            )}
          >
            {link.label}
          </SiteLink>
        );
      })}
    </nav>
  );
}

export function SiteHeader() {
  const [searchOpen, setSearchOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  // Mounted on first use and kept mounted afterwards, so closing still animates.
  const [loaded, setLoaded] = useState({ search: false, nav: false });
  const lastFocus = useRef<HTMLElement | null>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const isMac = useIsMac();

  // Focus returns to the search button when it opened the palette (Safari doesn't focus buttons on
  // click), otherwise to wherever focus was when the shortcut was pressed.
  const preloadSearch = () => setLoaded((l) => (l.search ? l : { ...l, search: true }));
  const openSearch = (trigger?: HTMLElement) => {
    lastFocus.current = trigger ?? (document.activeElement as HTMLElement | null);
    setLoaded((l) => (l.search ? l : { ...l, search: true }));
    setSearchOpen(true);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const shortcut = event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey);
      const slash = event.key === "/" && !isEditable(event.target);
      // On the components page "/" goes to the search field that's already there.
      const pageSearch = slash ? document.querySelector<HTMLInputElement>("[data-page-search]") : null;
      if (pageSearch && !searchOpen) {
        event.preventDefault();
        pageSearch.focus();
        pageSearch.select();
      } else if (shortcut || slash) {
        event.preventDefault();
        if (!searchOpen) lastFocus.current = document.activeElement as HTMLElement | null;
        setLoaded((l) => (l.search ? l : { ...l, search: true }));
        setSearchOpen((open) => !open);
      } else if (event.key === "Escape" && searchOpen) {
        // The first open loads the palette; an Escape pressed before it appears would otherwise be lost.
        setSearchOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchOpen]);

  return (
    // Solid, so nothing shows through the navigation. Its border appears once the page scrolls (see .site-header).
    <header className="site-header sticky top-0 z-40 bg-background">
      <div className="mx-auto flex h-16 max-w-[1600px] items-center gap-2 px-4 sm:px-6">
        <button
          ref={menuButton}
          type="button"
          aria-label="Open navigation"
          aria-haspopup="dialog"
          aria-expanded={navOpen}
          onClick={() => {
            setLoaded((l) => (l.nav ? l : { ...l, nav: true }));
            setNavOpen(true);
          }}
          className="focus-ring touch-target -ml-2 inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-md text-foreground transition-colors hover:bg-surface-2 md:hidden"
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>
        {loaded.nav ? <MobileNav open={navOpen} onOpenChange={setNavOpen} returnFocusRef={menuButton} /> : null}
        <SiteLink href="/" className="focus-ring touch-target mr-1 inline-flex h-10 shrink-0 items-center rounded-md" aria-label={`${siteConfig.name} home`}>
          <Logo />
        </SiteLink>
        <SiteLink href="/changelog" className="focus-ring touch-target mr-4 hidden h-10 shrink-0 items-center rounded-sm px-1 text-[13px] text-muted-foreground tabular-nums transition-colors hover:text-foreground min-[400px]:inline-flex">
          v{siteConfig.version}
          <span className="sr-only"> changelog</span>
        </SiteLink>
        <HeaderLinks />

        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={(event) => openSearch(event.currentTarget)}
            // Start loading the palette on intent, so the first open is ready by the click.
            onPointerEnter={preloadSearch}
            onFocus={preloadSearch}
            aria-haspopup="dialog"
            aria-keyshortcuts={isMac ? "Meta+K" : "Control+K"}
            className="focus-ring touch-target group inline-flex size-10 cursor-pointer items-center justify-center gap-2 rounded-full text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground sm:w-56 sm:justify-start sm:bg-surface-2 sm:pr-2.5 sm:pl-3.5"
          >
            <Search className="size-4 shrink-0" aria-hidden="true" />
            <span className="sr-only flex-1 text-left text-[14px] sm:not-sr-only">Quick search</span>
            <span className="hidden items-center gap-0.5 sm:flex" aria-hidden="true">
              <Kbd>{isMac ? "⌘" : "Ctrl"}</Kbd>
              <Kbd>K</Kbd>
            </span>
          </button>
          <Hint label="GitHub repository">
            <a
              href={siteConfig.github}
              target="_blank"
              rel="noreferrer"
              aria-label="GitHub repository"
              className="focus-ring touch-target inline-flex size-10 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground"
            >
              <GitHubIcon className="size-[18px]" />
            </a>
          </Hint>
          <ThemeSwitch />
        </div>
      </div>
      {loaded.search ? <CommandMenu open={searchOpen} onOpenChange={setSearchOpen} returnFocusRef={lastFocus} /> : null}
    </header>
  );
}
