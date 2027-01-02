import { SiteLink } from "@/components/site/site-link";
import type { CategoryId } from "@/content/components";
import { cn } from "@/lib/utils";
import { FitPreview } from "../fit-preview";

export interface WallItem {
  slug: string;
  name: string;
  category: CategoryId;
  description: string;
  variant: string;
}

/** Columns out of 12 for each of the six, in order. */
const SPANS = ["lg:col-span-5", "lg:col-span-4", "lg:col-span-3", "lg:col-span-3", "lg:col-span-5", "lg:col-span-4"];

/** Six components running side by side, pulled up over the edge of the hero's green field. */
export function LandingWall({ items }: { items: WallItem[] }) {
  return (
    <section aria-label="Six components, running" className="mx-auto -mt-36 max-w-[1600px] px-4 sm:px-6 md:-mt-52">
      <ul className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-12">
        {items.map((item, i) => (
          <li key={item.slug} className={cn("group relative min-w-0", SPANS[i])}>
            <FitPreview slug={item.slug} variant={item.variant} category={item.category} className="h-[300px] rounded-xl pointer-coarse:pointer-events-none sm:h-[340px] lg:h-[420px]" />
            <h2 className="mt-3 px-1 text-[17px] leading-snug font-semibold text-foreground">
              <SiteLink href={`/components/${item.slug}`} className="focus-ring rounded-sm underline-offset-4 group-hover:underline pointer-coarse:after:absolute pointer-coarse:after:inset-0 pointer-coarse:after:content-['']">
                {item.name}
              </SiteLink>
            </h2>
            <p className="mt-0.5 max-w-[52ch] px-1 text-[15px] leading-normal text-pretty text-text-secondary">{item.description}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
