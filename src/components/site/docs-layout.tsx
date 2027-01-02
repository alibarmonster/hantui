import Image from "next/image";
import { SiteLink } from "@/components/site/site-link";
import { navSections } from "@/content/nav-sections";
import { SidebarNav } from "./sidebar-nav";
import { TableOfContents, TocSelect, type TocItem } from "./toc";

/** Left sidebar + content column shared by /docs and /components/[slug]. */
export function DocsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 sm:px-6 md:grid md:grid-cols-[14.5rem_minmax(0,1fr)] md:gap-8 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-12 2xl:gap-16">
      <div className="hidden md:block">
        <div className="sticky top-16 py-5">
          <div className="-ml-2.5 h-[calc(100dvh-6.5rem)] overflow-y-auto overscroll-contain pr-2 [scrollbar-width:thin]">
            <SidebarNav sections={navSections} />
          </div>
        </div>
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Article column with a sticky "On this page" rail on wide screens, and a select at the top below that. */
export function DocsPage({ toc, children }: { toc: TocItem[]; children: React.ReactNode }) {
  return (
    <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_17rem] xl:gap-10 2xl:gap-16">
      <article className="min-w-0 pt-8 pb-20 sm:pt-12">
        <TocSelect items={toc} className="mb-8 xl:hidden" />
        {children}
      </article>
      <aside className="hidden xl:block">
        <div className="sticky top-16 space-y-8 py-8">
          <div>
            <TableOfContents items={toc} />
          </div>
          <TemplatesCard />
        </div>
      </aside>
    </div>
  );
}

/** A small promo for the templates, in the right rail. */
function TemplatesCard() {
  return (
    <SiteLink href="/templates" className="focus-ring group block rounded-xl">
      <div className="overflow-hidden rounded-xl bg-surface">
        <Image src="/templates/pennant.png" alt="" width={1440} height={900} sizes="17rem" className="w-full transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transition-none" />
      </div>
      <div className="px-1 pt-3">
        <p className="text-[15px] font-semibold text-foreground underline-offset-4 group-hover:underline">Build the whole page</p>
        <p className="mt-1 text-[13px] leading-5 text-muted-foreground">See every component working together in a complete website template.</p>
      </div>
    </SiteLink>
  );
}
