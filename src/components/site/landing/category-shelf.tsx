import Link from "next/link";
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
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-7 sm:gap-x-5 md:grid-cols-3 xl:grid-cols-4">
      {categories.map((c) => (
        <li key={c.id} className="group relative min-w-0">
          {/* The whole tile is the link; the preview is there to look at. */}
          <div inert>
            <FitPreview slug={c.preview.slug} variant={c.preview.variant} category={c.id} className="aspect-[4/3] rounded-xl" />
          </div>
          <h3 className="mt-2.5 flex items-baseline justify-between gap-3 px-1 text-[15px] leading-snug font-semibold text-foreground sm:text-[17px]">
            <Link href={`/components?category=${c.id}`} className="focus-ring rounded-sm underline-offset-4 group-hover:underline after:absolute after:inset-0 after:content-['']">
              {c.name}
            </Link>
            <span className="shrink-0 text-[14px] font-normal text-muted-foreground tabular-nums">{c.count}</span>
          </h3>
        </li>
      ))}
    </ul>
  );
}
