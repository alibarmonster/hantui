"use client";

import { useState } from "react";
import { DitherYearLandscape, type YearLandscapePoint } from "@/components/ui/dither-year-landscape/dither-year-landscape";
import { placeholderBrands } from "@/components/site/placeholder-logos";
import { cn } from "@/lib/utils";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DATES = ["31 Jan", "28 Feb", "31 Mar", "30 Apr", "18 May", "30 Jun", "31 Jul", "31 Aug", "30 Sep", "9 Oct", "30 Nov", "31 Dec"];

const year = (values: number[], notes: Record<number, string> = {}): YearLandscapePoint[] =>
  values.map((value, i) => ({ label: MONTHS[i], date: DATES[i], value, note: notes[i] }));

const SCENARIOS = {
  "As planned": year([96000, 84000, 66000, 48000, 36800, 62000, 92000, 132000, 172000, 208500, 206000, 194000], {
    4: "Rent and stock fall due",
    9: "Renewals arrive",
  }),
  "Late payments": year([96000, 72000, 46000, 22000, 12400, 24000, 41000, 70000, 104000, 150000, 168000, 182000], {
    4: "Two large invoices slip",
  }),
  "New shop": year([44000, 30000, 26000, 32000, 40000, 55000, 66000, 80000, 92000, 118000, 140000, 170000], {
    2: "Fit-out is paid",
  }),
};

type Scenario = keyof typeof SCENARIOS;

const LAST_YEAR = [70000, 62000, 58000, 60000, 64000, 70000, 82000, 90000, 104000, 120000, 132000, 140000];

function Headline() {
  return (
    <h3 className="font-serif text-3xl leading-tight tracking-tight sm:text-5xl">
      Know your quiet months
      <br />
      before they <em>come</em>.
    </h3>
  );
}

/** Three plans for one shop. The land reshapes when you switch. */
export function Default() {
  const [scenario, setScenario] = useState<Scenario>("As planned");
  const brand = placeholderBrands.find((b) => b.name === "Halvane") ?? placeholderBrands[0];
  return (
    <div className="mx-auto w-full max-w-5xl">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-lg">
          <brand.Mark className="size-5" />
          <span className={brand.wordmark}>{brand.label}</span>
        </span>
        <div role="group" aria-label="Scenario" className="flex flex-wrap gap-1">
          {(Object.keys(SCENARIOS) as Scenario[]).map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={scenario === name}
              onClick={() => setScenario(name)}
              className={cn(
                "h-11 rounded-full px-4 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                scenario === name ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted",
              )}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
      <DitherYearLandscape data={SCENARIOS[scenario]} scale={{ min: 0, max: 225000 }} title={<Headline />} />
      <p className="text-xs text-muted-foreground">Sample data for a planning tool for small shops.</p>
    </div>
  );
}

/** A water line floods the months under it, with last year as a pale hill behind. */
export function WaterLine() {
  return (
    <div className="mx-auto w-full max-w-4xl">
      <DitherYearLandscape
        data={SCENARIOS["Late payments"]}
        compare={LAST_YEAR}
        threshold={45000}
        scale={{ min: 0, max: 225000 }}
        highlights={[{ index: 4, label: "Short of rent" }]}
      />
      <p className="text-xs text-muted-foreground">Sample data. The water marks a cash floor of $45,000.</p>
    </div>
  );
}

/** The night and snow tones. */
export function Tones() {
  return (
    <div className="mx-auto grid w-full max-w-5xl gap-4 md:grid-cols-2">
      <DitherYearLandscape tone="night" />
      <DitherYearLandscape tone="snow" defaultActiveIndex={9} />
    </div>
  );
}
