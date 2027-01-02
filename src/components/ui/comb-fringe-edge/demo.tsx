"use client";

import { CombFringeEdge } from "@/components/ui/comb-fringe-edge/comb-fringe-edge";

const BUTTON = "inline-flex min-h-11 items-center gap-3 px-4 text-sm font-medium focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-hidden";

/** Two stacked sections for Orbiq, paper above blue, each fringed on both edges. */
export function Default() {
  return (
    <div className="w-full">
      <CombFringeEdge className="bg-muted text-foreground" seed={4}>
        <div className="max-w-xl px-6 py-24 sm:px-10">
          <p className="bg-background inline-block px-2 py-1 text-xs">Counting</p>
          <h3 className="mt-5 text-3xl font-medium tracking-tight text-balance sm:text-4xl">Orbiq counts the shelves while you sleep.</h3>
          <p className="text-muted-foreground mt-4 max-w-sm text-sm leading-6">Totals are ready at six, with every change listed beside the person who made it.</p>
          <a href="#orbiq-count" className={`${BUTTON} bg-foreground text-background focus-visible:ring-ring focus-visible:ring-offset-muted mt-6`}>
            See a morning count <span aria-hidden="true">→</span>
          </a>
        </div>
      </CombFringeEdge>
      <CombFringeEdge className="bg-[#2346c4] text-white" seed={9}>
        <div className="max-w-xl px-6 py-24 sm:px-10">
          <p className="inline-block bg-white/15 px-2 py-1 text-xs">Connections</p>
          <h3 className="mt-5 text-3xl font-medium tracking-tight text-balance sm:text-4xl">Every till writes in one ledger.</h3>
          <p className="mt-4 max-w-sm text-sm leading-6 text-white/90">Tills, scanners and the loading door feed the same page. You choose what Orbiq may read.</p>
          <a href="#orbiq-reads" className={`${BUTTON} mt-6 bg-white text-[#1a2f8a] focus-visible:ring-white focus-visible:ring-offset-[#2346c4]`}>
            See what it reads <span aria-hidden="true">→</span>
          </a>
        </div>
      </CombFringeEdge>
    </div>
  );
}

/** One card with lines on all four edges, mitered at the corners. */
export function Frame() {
  return (
    <div className="mx-auto w-full max-w-md px-2">
      <CombFringeEdge edge="frame" height={48} seed={12} className="bg-card text-card-foreground border">
        <div className="px-14 py-16 text-center @max-[30rem]/comb:px-8 @max-[30rem]/comb:py-10">
          <p className="text-muted-foreground text-xs">Orbiq open house</p>
          <h3 className="mt-3 text-2xl font-medium tracking-tight text-balance">Come and count with us.</h3>
          <p className="text-muted-foreground mt-3 text-sm leading-6">Thursday at six, in the workshop behind the loading door.</p>
          <a href="#orbiq-seat" className={`${BUTTON} bg-foreground text-background focus-visible:ring-ring focus-visible:ring-offset-card mt-6`}>
            Save a seat
          </a>
        </div>
      </CombFringeEdge>
    </div>
  );
}

const SCANS = [0.12, 0.18, 0.34, 0.62, 0.9, 0.74, 0.5, 0.58, 0.82, 0.96, 0.6, 0.28];
const HOURS = ["7", "9", "11", "1", "3", "5"];

/** Each stretch of the edge has its own length, so the fringe doubles as a quiet chart. */
export function QuietChart() {
  return (
    <div className="mx-auto w-full max-w-2xl">
      <CombFringeEdge edge="bottom" values={SCANS} height={128} speed={0.6} seed={2} className="bg-muted text-foreground">
        <div className="px-6 pt-6 pb-40 @max-[30rem]/comb:pb-24">
          <p className="text-muted-foreground text-xs">Sample data</p>
          <h3 className="mt-2 text-xl font-medium tracking-tight">Parcels scanned through the day</h3>
          <p className="text-muted-foreground mt-2 text-sm leading-6">Busiest around 4 pm, quietest before opening.</p>
        </div>
      </CombFringeEdge>
      <div aria-hidden="true" className="text-muted-foreground flex justify-between px-2 pt-2 text-xs tabular-nums">
        {HOURS.map((hour) => (
          <span key={hour}>{hour}:00</span>
        ))}
      </div>
    </div>
  );
}
