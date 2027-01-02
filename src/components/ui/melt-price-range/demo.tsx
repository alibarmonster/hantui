"use client";

import { MeltPriceRange } from "@/components/ui/melt-price-range/melt-price-range";

const travel = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${rest}` : `${hours} h`;
};

/** A price filter for cabins: bring the handles close and they melt into one pill. */
export function Default() {
  return (
    <div className="mx-auto flex w-full max-w-[520px] flex-col gap-3">
      <MeltPriceRange label="Price per night" unit="cabins" defaultValue={[70, 190]} />
      <p className="px-1 text-[13px] text-muted-foreground">Sample data. Drag a handle or the band between them, or click a bar.</p>
    </div>
  );
}

/** Travel time without a histogram, with at least half an hour between the two ends. */
export function TravelTime() {
  return (
    <div className="mx-auto flex w-full max-w-[520px] flex-col gap-3">
      <MeltPriceRange label="Travel time" min={15} max={360} step={15} minRange={30} defaultValue={[45, 180]} bins={[]} formatValue={travel} />
      <p className="px-1 text-[13px] text-muted-foreground">Sample data. Push one handle into the other and both move.</p>
    </div>
  );
}
