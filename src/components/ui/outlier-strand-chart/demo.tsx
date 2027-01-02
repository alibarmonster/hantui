"use client";

import { useState } from "react";
import { getPlaceholderBrand, PlaceholderLogo } from "@/components/site/placeholder-logos";
import { OutlierStrandChart } from "@/components/ui/outlier-strand-chart/outlier-strand-chart";
import { cn } from "@/lib/utils";

/** Halvane's members as threads: one has stopped running with the rest. */
export function Default() {
  return (
    <section className="@container mx-auto w-full max-w-6xl overflow-hidden rounded-2xl bg-[#1d1943] text-[#f2f0ff]">
      <div className="grid @[52rem]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="flex flex-col justify-center gap-5 px-6 py-10 @[52rem]:px-10">
          <PlaceholderLogo brand={getPlaceholderBrand("Halvane")} className="self-start" />
          <h3 className="font-serif text-4xl leading-[1.08] tracking-tight text-balance @[52rem]:text-5xl">Someone is drifting.</h3>
          <p className="max-w-sm text-sm leading-relaxed text-pretty text-[#f2f0ff]/80">
            Each thread is one studio member, July to December. The red one used to run with the others. Pick a thread to see whose it is and how they have been.
          </p>
          <p className="text-xs text-[#ffd166]">Sample data</p>
        </div>
        <OutlierStrandChart className="rounded-none" />
      </div>
    </section>
  );
}

const STORIES = [
  { title: "Slipping away", body: "Marlo came as usual until September. Then the bookings thinned out.", recovered: false },
  { title: "Back in class", body: "A message from the front desk and one guest pass later, the line climbs home.", recovered: true },
];

/** The same data laid flat: one row sinks, and in the second card it climbs back. */
export function SinkAndReturn() {
  return (
    <div className="mx-auto w-full max-w-4xl">
      <div className="grid gap-4 md:grid-cols-2">
        {STORIES.map((story) => (
          <div key={story.title} className="overflow-hidden rounded-xl bg-[#e4e3fa] text-[#241f57]">
            <OutlierStrandChart layout="rows" recovered={story.recovered} className="rounded-none" />
            <div className="px-5 pt-3 pb-5">
              <h4 className="font-serif text-xl tracking-tight">{story.title}</h4>
              <p className="mt-1 text-sm text-pretty">{story.body}</p>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-center text-xs text-muted-foreground">Sample data</p>
    </div>
  );
}

const CLASSES = ["Mon", "Wed", "Fri", "Sat"];
const TEAM = [
  { id: "ada", name: "Ada Kerr", values: [0.7, 0.74, 0.78, 0.82], score: 0.82 },
  { id: "bo", name: "Bo Lindqvist", values: [0.88, 0.86, 0.87, 0.87], score: 0.87 },
  { id: "cass", name: "Cass Oyelaran", values: [0.81, 0.62, 0.4, 0.33], score: 0.33, note: "Missed three sessions\nPayment card expires soon" },
  { id: "dev", name: "Dev Maran", values: [0.64, 0.66], score: 0.66 },
  { id: "eli", name: "Eli Soto", values: [0.92, 0.9, 0.93, 0.95], score: 0.95 },
];

/** Five members, picked from outside with `activeId`. Dev joined later, so has fewer values. */
export function PickedFromOutside() {
  const [active, setActive] = useState<string | null>("cass");
  return (
    <div className="mx-auto w-full max-w-4xl space-y-3">
      <div className="flex flex-wrap gap-2">
        {TEAM.map((member) => (
          <button
            key={member.id}
            type="button"
            aria-pressed={active === member.id}
            onClick={() => setActive(member.id)}
            className={cn("min-h-11 rounded-full border px-4 text-sm focus-visible:ring-2 focus-visible:ring-ring", active === member.id ? "border-foreground bg-foreground text-background" : "border-border")}
          >
            {member.name}
          </button>
        ))}
      </div>
      <OutlierStrandChart series={TEAM} periods={CLASSES} activeId={active} onActiveChange={setActive} />
      <p className="text-xs text-muted-foreground">Sample data</p>
    </div>
  );
}
