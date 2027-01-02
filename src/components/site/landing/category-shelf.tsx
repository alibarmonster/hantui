import { SiteLink } from "@/components/site/site-link";
import { ArrowRight } from "lucide-react";
import type { CategoryId } from "@/content/components";
import { FitPreview } from "../fit-preview";

export interface ShelfCategory {
  id: CategoryId;
  name: string;
  count: number;
  /** The component that stands for the category. */
  preview: { slug: string; variant: string };
}

/** Every category as a tile with one of its components running, so you can find yours by looking. */
export function CategoryShelf({ categories }: { categories: ShelfCategory[] }) {
  const total = categories.reduce((sum, c) => sum + c.count, 0);
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-7 sm:gap-x-5 md:grid-cols-3 xl:grid-cols-4">
      {categories.map((c) => (
        <li key={c.id} className="group relative min-w-0">
          {/* The whole tile is the link; the preview is there to look at. */}
          <div inert>
            <FitPreview slug={c.preview.slug} variant={c.preview.variant} category={c.id} className="aspect-[4/3] rounded-xl" />
          </div>
          <h3 className="mt-2.5 flex items-baseline justify-between gap-3 px-1 text-[15px] leading-snug font-semibold text-foreground sm:text-[17px]">
            <SiteLink href={`/components?category=${c.id}`} className="focus-ring rounded-sm underline-offset-4 group-hover:underline after:absolute after:inset-0 after:content-['']">
              {c.name}
            </SiteLink>
            <span className="shrink-0 text-[14px] font-normal text-muted-foreground">{c.count}</span>
          </h3>
        </li>
      ))}
      {/* 22 categories leave two places in the last row at every width. */}
      <li className="relative col-span-2 flex flex-col">
        <SiteLink
          href="/components"
          className="focus-ring group flex min-h-40 flex-1 flex-col justify-between rounded-xl bg-field p-5 text-field-foreground sm:p-7"
        >
          <span className="max-w-[12ch] text-[clamp(1.75rem,3.2vw,3rem)] leading-[1] font-semibold tracking-[-0.035em]">See all {total} at once.</span>
          <span className="inline-flex items-center gap-1.5 text-[16px] font-semibold text-ghost">
            Search the library
            <ArrowRight className="size-4 transition-transform duration-150 group-hover:translate-x-1" aria-hidden="true" />
          </span>
        </SiteLink>
      </li>
    </ul>
  );
}
