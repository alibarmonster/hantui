"use client";

import { useState } from "react";
import {
  CellMapPoster,
  PosterStrip,
  type CellMapPosterProps,
} from "@/components/ui/cell-map-poster/cell-map-poster";
import { createRandom } from "@/lib/random";
import { cn } from "@/lib/utils";

/** Four aligned Pylonix posters showcasing noise, solar shade, block canopy and bike corridors. */
export function Strip() {
  return <PosterStrip className="w-full max-w-[1360px]" label="Pylonix urban sensor posters (Sample data)" />;
}

/** Standalone poster using all built-in defaults (no props required). */
export function Single() {
  return <CellMapPoster />;
}

function buildCompareCanopy(cols: number, rows: number) {
  const r = createRandom("pylonix-compare-canopy");
  const before = new Float32Array(cols * rows);
  const after = new Float32Array(cols * rows);
  const avenues = [8, 22, 36];
  const cross = [16, 46, 74];

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      let base2016 = 0.08;
      let base2026 = 0.14;
      for (const a of avenues) {
        const d = Math.abs(x - a);
        base2016 += 0.42 * Math.exp(-(d * d) / 2.2);
        base2026 += 0.78 * Math.exp(-(d * d) / 5.4);
      }
      for (const c of cross) {
        const d = Math.abs(y - c);
        base2016 += 0.3 * Math.exp(-(d * d) / 2.2);
        base2026 += 0.62 * Math.exp(-(d * d) / 4.8);
      }
      // New pocket parks planted between 2016 and 2026 along the east corridor.
      const park1 = Math.hypot(x - 31, y - 30);
      const park2 = Math.hypot(x - 15, y - 61);
      if (park1 < 7.5) base2026 = Math.max(base2026, 0.92 - park1 * 0.04);
      if (park2 < 6.5) base2026 = Math.max(base2026, 0.88 - park2 * 0.05);
      // Young park strip in 2016 grows dense by 2026.
      const strip = Math.abs(x - (29 + Math.sin(y * 0.09) * 3));
      if (strip < 2.2) base2016 = Math.max(base2016, 0.54);
      if (strip < 4.2) base2026 = Math.max(base2026, 0.84);

      const jitter = (r.next() - 0.5) * 0.12;
      const idx = y * cols + x;
      before[idx] = Math.max(0, Math.min(1, base2016 + jitter));
      after[idx] = Math.max(0, Math.min(1, base2026 + jitter * 0.9));
    }
  }
  return { before, after };
}

function buildHourlyBike(cols: number, rows: number, hour: number): Float32Array {
  const r = createRandom(`pylonix-hourly-${hour}`);
  const out = new Float32Array(cols * rows);
  const weightMap: Record<number, { north: number; south: number; west: number; east: number; ring: number; hub: number }> = {
    7: { north: 0.92, south: 0.52, west: 0.84, east: 0.72, ring: 0.48, hub: 0.76 },
    8: { north: 1.22, south: 0.82, west: 1.08, east: 1.15, ring: 0.78, hub: 1.15 },
    12: { north: 0.65, south: 0.68, west: 0.62, east: 0.72, ring: 0.96, hub: 0.8 },
    18: { north: 0.86, south: 1.22, west: 0.82, east: 1.16, ring: 0.8, hub: 1.12 },
  };
  const w = weightMap[hour] ?? weightMap[8];
  const segDist = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
    const dx = bx - ax;
    const dy = by - ay;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  };

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      let flow = 0;
      flow = Math.max(flow, w.north * Math.exp(-(segDist(x, y, 21, 0, 21, 46) ** 2) / 4.2));
      flow = Math.max(flow, w.south * Math.exp(-(segDist(x, y, 21, 46, 21, 91) ** 2) / 4.2));
      flow = Math.max(flow, w.west * Math.exp(-(segDist(x, y, 0, 22, 21, 46) ** 2) / 4.0));
      flow = Math.max(flow, w.east * Math.exp(-(segDist(x, y, 21, 46, 43, 56) ** 2) / 4.2));
      const ringD = Math.abs(Math.hypot((x - 21) * 1.15, (y - 46) * 0.62) - 11.5);
      flow = Math.max(flow, w.ring * Math.exp(-(ringD * ringD) / 2.2));
      const hubD = Math.hypot(x - 21, (y - 46) * 0.85);
      flow = Math.max(flow, w.hub * Math.exp(-(hubD * hubD) / 20));
      flow += (r.next() - 0.5) * 0.12;
      out[y * cols + x] = flow >= 0.82 ? 3 : flow >= 0.54 ? 2 : flow >= 0.3 ? 1 : 0;
    }
  }
  return out;
}

const COMPARE_DATA = buildCompareCanopy(44, 92);
const HOUR_OPTIONS = [
  { hour: 7, label: "07:00", stat: 3120, peakNote: "Early residential feeders warm up toward the rail hub." },
  { hour: 8, label: "08:00", stat: 6840, peakNote: "Three protected spines absorb 62% of morning inbound volume." },
  { hour: 12, label: "12:00", stat: 2490, peakNote: "Midday traffic shifts onto the inner ring loop and market errands." },
  { hour: 18, label: "18:00", stat: 6410, peakNote: "Outbound surge concentrates along the south canal and east bridge." },
];
const HOURLY_FIELDS: Record<number, Float32Array> = {
  7: buildHourlyBike(44, 92, 7),
  8: buildHourlyBike(44, 92, 8),
  12: buildHourlyBike(44, 92, 12),
  18: buildHourlyBike(44, 92, 18),
};

/** Compare mode (seeded 2016 vs 2026 cell fields) beside a live hourly bike-corridor poster. */
export function Compare() {
  const [hour, setHour] = useState(8);
  const current = HOUR_OPTIONS.find((item) => item.hour === hour) ?? HOUR_OPTIONS[1];

  const posters: CellMapPosterProps[] = [
    {
      index: "05",
      total: "06",
      category: "CHANGE",
      title: "Compare ten years of canopy",
      description: "Drag the divider or use arrow keys to inspect street tree growth on one grid.",
      tone: "sage",
      badge: "Sample data",
      series: "Pylonix field notes",
      footer: "PYLONIX",
      map: {
        title: "Canopy density, 2016 vs 2026",
        cols: 44,
        rows: 92,
        values: COMPARE_DATA.after,
        scale: {
          type: "sequential",
          colors: ["#1e261f", "#345437", "#5c8c4a", "#a7cc68", "#e2f0a1"],
          min: 0,
          max: 1,
          minLabel: "0% shade",
          maxLabel: "100% shade",
          format: (v) => `${Math.round(v * 100)}%`,
        },
        seed: "compare-canopy",
        summary: "Seeded before-and-after canopy comparison comparing sparse 2016 plantings against mature 2026 street corridors and two new pocket parks.",
        compare: {
          beforeValues: COMPARE_DATA.before,
          beforeLabel: "2016",
          afterLabel: "2026",
          initialSplit: 50,
        },
      },
      stat: {
        label: "NET CANOPY GAIN",
        value: 19,
        prefix: "+",
        suffix: "%",
        unit: "over 10 yrs",
        note: "Two eastside pocket parks lifted local coverage from bare gravel to mature shade.",
      },
      facts: [
        { value: "2016", label: "BASELINE" },
        { value: "2026", label: "LATEST PASS" },
        { value: "2", label: "NEW PARKS" },
      ],
      stepsLabel: "HOW TO READ IT",
      steps: [
        { text: "Slide left to expose matured 2026 corridors" },
        { text: "Slide right to check sparse 2016 baselines" },
        { text: "Focus the handle and press arrow keys for 4% steps", highlight: true },
        { text: "Open the data table for a 12×12 numeric summary" },
      ],
      statementLabel: "LOOK CLOSER",
      statement: (
        <>
          Ten years of planting shows up{" "}
          <span className="font-semibold text-[var(--cmp-accent)]">as one connected ribbon.</span>
        </>
      ),
      sample: {
        label: "SAMPLE REQUEST · CANOPY DIFF",
        code: "GET /v1/canopy/diff?from=2016&to=2026",
      },
      avoidLabel: "STOP DOING THIS",
      avoid: "Comparing two unaligned surveys captured in different leaf seasons",
    },
    {
      index: "06",
      total: "06",
      category: "HOURLY",
      title: "Switch hours without replay",
      description: "Updating the typed array redraws cells in place with zero reveal replay.",
      tone: "charcoal",
      badge: "Sample data",
      series: "Pylonix field notes",
      footer: "PYLONIX",
      map: {
        title: `Commuter bike corridors, ${current.label}`,
        cols: 44,
        rows: 92,
        values: HOURLY_FIELDS[hour],
        scale: {
          type: "categorical",
          categories: [
            { value: 3, label: "Peak", color: "#1c2604" },
            { value: 2, label: "Steady", color: "#5c7a08" },
            { value: 1, label: "Feeder", color: "#b6cf4e" },
            { value: 0, label: "Quiet", color: "#e2e2da" },
          ],
        },
        seed: "hourly-bike",
        summary: `Seeded bike corridor traffic map at ${current.label}.`,
      },
      stat: {
        label: `RIDERS AT ${current.label}`,
        value: current.stat,
        unit: "trips/hr",
        note: current.peakNote,
      },
      facts: [
        { value: current.label, label: "ACTIVE HOUR" },
        { value: "4", label: "FLOW TIERS" },
        { value: "4,048", label: "CELLS" },
      ],
      stepsLabel: "HOW TO READ IT",
      steps: [
        { text: "Pick an hour above to swap the underlying grid" },
        { text: "Click Peak in the legend to isolate busy corridors", highlight: true, match: 3 },
        { text: "Move across cells with mouse or arrow keys" },
        { text: "Press Escape to clear the crosshair and filter" },
      ],
      statementLabel: "WHY IT HELPS",
      statement: (
        <>
          Direction flips twice a day.{" "}
          <span className="font-semibold text-[var(--cmp-accent)]">Counts hide the reversal.</span>
        </>
      ),
      sample: {
        label: "SAMPLE REQUEST · HOUR SLICE",
        code: `GET /v1/bikes?h=${String(hour).padStart(2, "0")}&tier=all`,
      },
      avoidLabel: "STOP DOING THIS",
      avoid: "Sizing bike lanes solely from noon site visits",
    },
  ];

  return (
    <div className="flex w-full max-w-[760px] flex-col gap-4">
      <div
        role="group"
        aria-label="Select hour for bike traffic poster"
        className="flex flex-wrap items-center gap-2"
      >
        <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
          Bike hour:
        </span>
        {HOUR_OPTIONS.map((item) => {
          const active = item.hour === hour;
          return (
            <button
              key={item.hour}
              type="button"
              aria-pressed={active}
              onClick={() => setHour(item.hour)}
              className={cn(
                "min-h-[40px] cursor-pointer rounded-md border px-3 font-mono text-[12px] tabular-nums transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                active
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-background text-foreground hover:bg-muted",
              )}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      <PosterStrip posters={posters} columns={2} label="Comparison and hourly bike posters (Sample data)" />
    </div>
  );
}
