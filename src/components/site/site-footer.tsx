import { SiteLink } from "@/components/site/site-link";
import { siteConfig } from "@/config/site";
import { readyComponents } from "@/content/components";
import { GhostWord } from "./ghost-word";
import { GitHubIcon } from "./icons";

const links = [
  { href: "/components", label: "Components" },
  { href: "/docs", label: "Docs" },
  { href: "/templates", label: "Templates" },
  { href: "/changelog", label: "Changelog" },
];

const linkClass =
  "touch-target inline-flex h-10 items-center gap-1.5 rounded-sm text-[16px] text-field-foreground underline-offset-4 outline-none hover:underline focus-visible:shadow-[0_0_0_2px_var(--field),0_0_0_4px_var(--ghost)]";

/** The page closes on the green it opened with: the links that exist, then the name at full size. */
export function SiteFooter() {
  return (
    <footer className="overflow-hidden bg-field text-field-foreground">
      <div className="mx-auto max-w-[1600px] px-4 pt-14 pb-6 sm:px-6 md:pt-20">
        <div className="flex flex-col gap-10 md:flex-row md:items-start md:justify-between">
          <p className="max-w-[24ch] text-[clamp(1.5rem,2.6vw,2rem)] leading-[1.15] font-semibold tracking-[-0.025em] text-balance">
            {readyComponents.length} components, yours to copy, change and ship.
          </p>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-12 gap-y-1 sm:grid-cols-3">
            {links.map((link) => (
              <SiteLink key={link.href} href={link.href} className={linkClass}>
                {link.label}
              </SiteLink>
            ))}
            <a href={siteConfig.github} target="_blank" rel="noreferrer" className={linkClass}>
              <GitHubIcon className="size-4" />
              GitHub
            </a>
          </nav>
        </div>
        <p aria-hidden="true" className="mt-10 pl-[0.2em] text-[clamp(6rem,33vw,34rem)] leading-[0.82] font-semibold tracking-[-0.055em] select-none md:mt-14">
          <GhostWord>{siteConfig.name}</GhostWord>
        </p>
        <p className="mt-8 flex flex-wrap justify-between gap-x-6 gap-y-1 text-[14px] text-field-muted">
          <span>Built by alibar. MIT licensed.</span>
          <span className="tabular-nums">v{siteConfig.version}</span>
        </p>
      </div>
    </footer>
  );
}
