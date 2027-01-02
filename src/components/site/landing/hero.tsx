"use client";

import { useEffect, useRef } from "react";
import Form from "next/form";
import { SiteLink } from "@/components/site/site-link";
import { ArrowRight, Search } from "lucide-react";
import { GhostWord } from "../ghost-word";
import { SiteCopyButton } from "../site-copy-button";

const SUGGESTIONS = ["card", "wallet", "toast", "3D gallery", "loader"];
const fieldFocus = "outline-none focus-visible:shadow-[0_0_0_2px_var(--field),0_0_0_4px_var(--ghost)]";

/**
 * The opening: one sentence on the green field and a search that works, because finding the right
 * component is the first thing anyone does here. "Ghost" keeps its afterimages, and the trail
 * stretches as the pointer crosses the field.
 */
export function LandingHero({
  subhead,
  installCommand,
  release,
}: {
  subhead: string;
  installCommand: string;
  release: { version: string; anchor: string; title: string; added: number } | null;
}) {
  const section = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = section.current;
    if (!el || !window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)").matches) return;
    let frame = 0;
    const lean = (value: number) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => el.style.setProperty("--lean", value.toFixed(3)));
    };
    const onMove = (e: PointerEvent) => lean((e.clientX / window.innerWidth - 0.35) * 1.4);
    const onLeave = () => lean(0);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <section ref={section} className="bg-field text-field-foreground">
      <div className="mx-auto max-w-[1600px] px-4 pt-12 pb-44 sm:px-6 sm:pt-16 md:pb-64">
        <h1 className="max-w-[15ch] text-[clamp(2.75rem,8vw,6rem)] leading-[0.96] font-semibold tracking-[-0.04em]">
          Interfaces with a little <GhostWord>ghost</GhostWord> in them.
        </h1>

        <div className="mt-8 grid gap-x-16 gap-y-8 md:mt-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-start">
          <div className="min-w-0">
            <Form action="/components" prefetch={false} role="search" className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-5 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <input
                name="q"
                type="search"
                required
                aria-label="Search components"
                placeholder="What are you building?"
                autoComplete="off"
                spellCheck={false}
                enterKeyHint="search"
                className="h-16 w-full rounded-full bg-background pr-18 pl-13 sm:pr-36 text-[17px] text-foreground outline-none placeholder:text-muted-foreground focus-visible:shadow-[0_0_0_3px_var(--field),0_0_0_6px_var(--ghost)] dark:bg-surface-2 sm:text-[18px] [&::-webkit-search-cancel-button]:hidden"
              />
              <button
                type="submit"
                className="absolute top-2 right-2 inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-ghost sm:w-auto sm:px-6 text-[16px] font-semibold text-[#2a0719] outline-none transition-[background-color,scale] duration-150 hover:bg-[#ffc8e5] focus-visible:shadow-[0_0_0_2px_var(--background),0_0_0_4px_var(--ring)] active:scale-[0.97]"
              >
                <span className="sr-only sm:not-sr-only">Search</span>
                <ArrowRight className="size-5 sm:hidden" aria-hidden="true" />
              </button>
            </Form>
            <ul aria-label="Suggested searches" className="mt-4 flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <li key={s}>
                  <SiteLink
                    href={`/components?q=${encodeURIComponent(s.toLowerCase())}`}
                    className={`inline-flex h-9 items-center rounded-full border border-field-muted/40 px-4 text-[14px] font-medium transition-colors duration-150 hover:border-field-muted pointer-coarse:h-11 ${fieldFocus}`}
                  >
                    {s}
                  </SiteLink>
                </li>
              ))}
            </ul>
          </div>

          <div className="min-w-0">
            <p className="max-w-[46ch] text-[18px] leading-[1.5] text-pretty">{subhead}</p>
            <div className="mt-4 flex items-center gap-1">
              <code className="min-w-0 truncate font-mono text-[13px] text-field-muted">{installCommand}</code>
              <SiteCopyButton
                value={installCommand}
                variant="ghost"
                size="sm"
                aria-label="Copy install command"
                className="text-field-foreground hover:bg-field-foreground/10 hover:text-field-foreground [&_.text-success]:text-ghost"
              />
            </div>
            {release ? (
              <SiteLink href={`/changelog#${release.anchor}`} className={`group mt-3 inline-block rounded-sm text-[15px] text-field-muted hover:text-field-foreground ${fieldFocus}`}>
                New in {release.version}: {release.added} components{" "}
                <ArrowRight className="inline size-4 align-[-3px] transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
              </SiteLink>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
